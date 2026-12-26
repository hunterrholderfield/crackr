// CrackR vault pack store: extra vaults bought once with real money.
// What is for sale, and the vaults themselves, come from the server (supabase/migrations). A pack belongs to a
// safe-code account, so it follows the player to every device. With nothing on sale, nothing is shown.
const packs={list:[],vaults:{},loaded:false,failed:false,code:undefined,msg:'',bad:false,busy:false};
const packById=id=>packs.list.find(p=>p.id===id);
const myCode=()=>link.get()?.code??null;
function packSay(msg,bad=false){packs.msg=msg;packs.bad=bad}

async function loadStore(){
  if(!accountsOn())return;
  const code=myCode();
  if(code!==packs.code){packs.code=code;packs.vaults={};packs.list=[];packs.loaded=false}
  packs.failed=false;
  try{const list=await rpc('store',{code});
    if(code===myCode()){packs.list=list;packs.loaded=true;refresh()}}
  catch(e){/* The game does not need the store. The menu offers another try. */packs.failed=true;refresh()}}

async function packAct(fn){if(packs.busy)return;packs.busy=true;packSay('Working…');refresh();
  try{await fn()}catch(e){packSay('Could not reach the store. Please try again.',true)}
  packs.busy=false;refresh()}
// A pack belongs to a safe code. A player without one gets it here, and sees it before going on to pay.
const buyPack=id=>packAct(async()=>{
  if(!myCode()){const name=packById(id).name;await createAccount();if(!myCode())throw new Error('No account');
    S.paying={id,name};packSay('');return}
  const r=await rpc('checkout',{code:myCode(),product:id});
  if(!r){packSay('That pack is not for sale right now.',true);await loadStore();return}
  try{localStorage.setItem('crackr.buying',id)}catch(e){}
  packSay('Opening the payment page…');location.href=r.url});
const openPack=id=>packAct(async()=>{
  const v=packs.vaults[id]||(await rpc('pack',{code:myCode(),product:id}))?.map(x=>x.map(build));
  if(!v){packSay('This account does not have that pack.',true);await loadStore();return}
  v.flat().forEach(l=>l.names.forEach(n=>KNOWN.add(norm(n))));
  packs.vaults[id]=v;packSay('')});

// Best haul for each pack vault, kept in this browser.
const packBest={get(){try{return JSON.parse(localStorage.getItem('crackr.packs'))||{}}catch(e){return{}}},
  add(id,k,n){const b=packBest.get();b[id]={...b[id],[k]:Math.max(b[id]?.[k]||0,n)};try{localStorage.setItem('crackr.packs',JSON.stringify(b))}catch(e){}}};

function packPanel(){
  if(!packs.list.length&&!packs.msg)return'';
  const code=myCode(),off=packs.busy?' disabled':'';
  let h='<div class="shop"><p class="eyebrow">Vault packs</p><p class="note">Extra vaults, bought once and yours to replay. The daily heist is always free, and packs add nothing to your bank. Prices are in US dollars. See the <a href="terms.html">terms</a>, including <a href="terms.html#refunds">refunds within 14 days</a>.</p>'
    +(packs.msg?'<p class="note" role="status">'+(packs.bad?'⚠️ ':'')+esc(packs.msg)+'</p>':'');
  if(S.paying&&code)h+=newCode(esc(S.paying.name)+' will belong to this code.')+'<button class="go" data-buy="'+esc(S.paying.id)+'"'+off+'>Continue to payment</button>';
  for(const p of packs.list){const n=p.count+' vault'+(p.count===1?'':'s');
    h+='<div class="item"><span class="art">'+packIcon(p.id)+'</span><div><b>'+esc(p.name)+'</b><br><span class="note">'+esc(p.blurb)+' '+n+'.'+(p.owned?' Yours to keep.':'')+'</span></div>'
      +'<button data-'+(p.owned?'open':'buy')+'="'+esc(p.id)+'"'+off+' aria-label="'+(p.owned?'Open '+esc(p.name):'Buy '+esc(p.name)+' for '+esc(p.price))+'">'+(p.owned?'Open':'Buy, '+esc(p.price))+'</button></div>'}
  return h+'</div>'}
function wireStore(){
  // Signing in or out changes what this browser owns.
  if(accountsOn()&&packs.code!==undefined&&packs.code!==myCode())loadStore();
  document.querySelectorAll('[data-buy]').forEach(b=>b.onclick=()=>buyPack(b.dataset.buy))}

// Back from paying: Stripe tells the server separately, usually within seconds, so look a few times.
async function afterPaying(){
  history.replaceState(null,'',location.pathname);
  let id=null;try{id=localStorage.getItem('crackr.buying')}catch(e){}
  const got=()=>packs.list.some(p=>p.owned&&(!id||p.id===id));
  packSay('Thank you! Unlocking your pack…');if(idle())openRoom('store');
  for(let i=0;i<10;i++){await loadStore();
    if(got()){if(id&&S.phase==='room'&&S.room==='store')await openRoom('pack',id);
      packSay('Your pack is unlocked. Have fun!');
      if(S.phase==='room'&&S.room==='pack'&&packs.vaults[id]){packSay('');S.unlocked=true;coinRain()}
      refresh();return}
    await new Promise(r=>setTimeout(r,2000))}
  packSay('Your payment is still being confirmed. Your pack will appear here once it is; try reloading in a few minutes.');refresh()}
function initStore(){if(new URLSearchParams(location.search).has('paid'))afterPaying();else loadStore();
  addEventListener('pageshow',e=>{if(e.persisted&&packs.busy){packs.busy=false;packSay('');loadStore();refresh()}})}
