// CrackR vault pack store: extra vaults bought once with real money.
// What is for sale, and the vaults themselves, come from the server (supabase/migrations). A pack belongs to a
// safe-code account, so it follows the player to every device. With nothing on sale, nothing is shown.
const packs={list:[],vaults:{},open:null,code:undefined,msg:'',bad:false,busy:false};
const packById=id=>packs.list.find(p=>p.id===id);
const myCode=()=>link.get()?.code??null;
function packSay(msg,bad=false){packs.msg=msg;packs.bad=bad}

async function loadStore(){
  if(!accountsOn())return;
  const code=myCode();
  if(code!==packs.code){packs.code=code;packs.vaults={};packs.open=null}
  try{const list=await rpc('store',{code});
    if(code===myCode()){packs.list=list;refresh()}}
  catch(e){/* The store just stays as it was; the game does not need it. */}}

async function packAct(fn){if(packs.busy)return;packs.busy=true;packSay('Working…');refresh();
  try{await fn()}catch(e){packSay('Could not reach the store. Please try again.',true)}
  packs.busy=false;refresh()}
const buyPack=id=>packAct(async()=>{
  const r=await rpc('checkout',{code:myCode(),product:id});
  if(!r){packSay('That pack is not for sale right now.',true);await loadStore();return}
  try{localStorage.setItem('crackr.buying',id)}catch(e){}
  packSay('Opening the payment page…');location.href=r.url});
const openPack=id=>packAct(async()=>{
  const v=packs.vaults[id]||(await rpc('pack',{code:myCode(),product:id}))?.map(x=>x.map(build));
  if(!v){packSay('This account does not have that pack.',true);await loadStore();return}
  v.flat().forEach(l=>l.names.forEach(n=>KNOWN.add(norm(n))));
  packs.vaults[id]=v;packs.open=id;packSay('')});

// Best haul for each pack vault, kept in this browser.
const packBest={get(){try{return JSON.parse(localStorage.getItem('crackr.packs'))||{}}catch(e){return{}}},
  add(id,k,n){const b=packBest.get();b[id]={...b[id],[k]:Math.max(b[id]?.[k]||0,n)};try{localStorage.setItem('crackr.packs',JSON.stringify(b))}catch(e){}}};

function packPanel(){
  if(!packs.list.length&&!packs.msg)return'';
  const code=myCode(),off=packs.busy?' disabled':'';
  let h='<div class="shop"><p class="eyebrow">Vault packs</p><p class="note">Extra vaults, bought once and yours to replay. The daily heist is always free, and packs add nothing to your bank. Prices are in US dollars. See the <a href="terms.html">terms</a>, including <a href="terms.html#refunds">refunds within 14 days</a>.</p>'
    +(code||packs.list.every(p=>p.owned)?'':'<p class="note">To buy one, first press "Save my progress" below. Packs belong to your safe code.</p>');
  for(const p of packs.list){const n=p.count+' vault'+(p.count===1?'':'s'),open=p.owned&&packs.open===p.id&&packs.vaults[p.id];
    h+='<div class="item"><div><b>'+esc(p.name)+'</b><br><span class="note">'+esc(p.blurb)+' '+n+'. '+(p.owned?'Yours to keep.':esc(p.price)+'.')+'</span></div>'
      +(open?'':'<button data-'+(p.owned?'open':'buy')+'="'+esc(p.id)+'"'+(p.owned||code?off:' disabled')+' aria-label="'+(p.owned?'Open ':'Buy ')+esc(p.name)+'">'+(p.owned?'Open':'Buy')+'</button>')+'</div>';
    if(open){const best=packBest.get()[p.id]||{};
      h+='<div class="vrow">'+packs.vaults[p.id].map((_,k)=>'<button class="plain" data-pv="'+k+'" aria-label="'+esc(p.name)+' vault '+(k+1)+(best[k]!==undefined?', best '+money(best[k]):'')+'">'+(k+1)+(best[k]!==undefined?'✓':'')+'</button>').join('')+'</div>'
        +(Object.keys(best).length?'<p class="note">Your best: '+Object.keys(best).map(k=>'vault '+(+k+1)+', '+money(best[k])).join('; ')+'.</p>':'')}}
  return h+(packs.msg?'<p class="note" role="status">'+(packs.bad?'⚠️ ':'')+esc(packs.msg)+'</p>':'')+'</div>'}
function wireStore(){
  // Signing in or out changes what this browser owns.
  if(accountsOn()&&packs.code!==undefined&&packs.code!==myCode())loadStore();
  document.querySelectorAll('[data-buy]').forEach(b=>b.onclick=()=>buyPack(b.dataset.buy));
  document.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>openPack(b.dataset.open));
  document.querySelectorAll('[data-pv]').forEach(b=>b.onclick=()=>startPack(packs.open,+b.dataset.pv))}

// Back from paying: Stripe tells the server separately, usually within seconds, so look a few times.
async function afterPaying(){
  history.replaceState(null,'',location.pathname);
  let id=null;try{id=localStorage.getItem('crackr.buying')}catch(e){}
  const got=()=>packs.list.some(p=>p.owned&&(!id||p.id===id));
  packSay('Thank you! Unlocking your pack…');refresh();
  for(let i=0;i<10;i++){await loadStore();
    if(got()){packSay('Your pack is unlocked. Have fun!');refresh();return}
    await new Promise(r=>setTimeout(r,2000))}
  packSay('Your payment is still being confirmed. Your pack will appear here once it is; try reloading in a few minutes.');refresh()}
function initStore(){if(new URLSearchParams(location.search).has('paid'))afterPaying();else loadStore();
  addEventListener('pageshow',e=>{if(e.persisted&&packs.busy){packs.busy=false;packSay('');loadStore();refresh()}})}
