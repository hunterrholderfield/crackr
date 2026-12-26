// CrackR streaks and saved accounts.
// The game keeps its save in this browser (see `store` in index.html). With an account, the same save is
// also kept on the server under a private safe code, and every device using that code shares it.
// The key is a publishable one, meant to be public. Leave the url empty to run without accounts: the account panel is hidden and nothing is sent anywhere.
const ACCOUNT_API={url:'https://kvzrjplwzexesndgwoow.supabase.co',key:'sb_publishable_j6FPvkbksrZL0fSLWNJIRA_ny8BUeWk'};

/* ---- Streaks: finished daily heists on consecutive days ---- */
const streakLen=s=>s.lastDay===undefined?0:(s.streak||1);
// Still running if the last heist was today or yesterday.
const streakNow=(s,today)=>s.lastDay>=today-1?streakLen(s):0;
function markStreak(s,day){
  if(s.lastDay===undefined||day>s.lastDay)s.streak=s.lastDay===day-1?streakLen(s)+1:1;
  s.bestStreak=Math.max(s.bestStreak||0,s.streak||1)}
function streakPanel(s,today){const n=streakNow(s,today),best=Math.max(s.bestStreak||0,streakLen(s));
  if(!best)return'';
  const days=k=>k+' day'+(k===1?'':'s');
  return'<p class="note">'+(n?'🔥 Streak: <b>'+days(n)+'</b>. '+(s.lastDay>=today?'':'Finish today\'s heist to keep it. '):'Your streak has ended. Finish today\'s heist to start a new one. ')+'Best: '+days(best)+'.</p>'}

/* ---- Merging two devices' saves ---- */
const isObj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const canon=v=>isObj(v)?'{'+Object.keys(v).filter(k=>v[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+canon(v[k])).join()+'}':JSON.stringify(v)??'null';
const same=(a,b)=>canon(a)===canon(b);
// `base` is the last save both sides agreed on. Numbers such as the bank, keys and item counts add up the
// changes made on each side, lists of owned things are joined, and anything else takes this device's value if it changed here.
function mergeFields(base,mine,theirs){const out={};
  for(const k of new Set([...Object.keys(theirs),...Object.keys(mine)])){const b=base[k],m=mine[k],t=theirs[k];
    let v;
    if(same(m,b))v=t;else if(same(t,b))v=m;
    else if(typeof m==='number'&&typeof t==='number')v=Math.max(0,t+m-(typeof b==='number'?b:0));
    else if(isObj(m)&&isObj(t))v=mergeFields(isObj(b)?b:{},m,t);
    else if(Array.isArray(m)&&Array.isArray(t))v=[...t,...m.filter(x=>!t.some(y=>same(x,y)))];
    else v=m;
    if(v!==undefined)out[k]=v}
  return out}
function mergeSaves(base,mine,theirs){
  // The same day's heist finished on both devices pays once: the one already on the server counts.
  if(mine.lastDay!==undefined&&mine.lastDay===theirs.lastDay&&mine.lastDay!==base.lastDay){
    mine={...mine,bank:(mine.bank||0)-(mine.lastPay||0),heists:(mine.heists||0)-1,lastPay:theirs.lastPay,lastRun:theirs.lastRun}}
  const out=mergeFields(base,mine,theirs);
  for(const k of['best','bestStreak'])if(k in out)out[k]=Math.max(mine[k]||0,theirs[k]||0);
  if(mine.lastDay!==undefined&&theirs.lastDay!==undefined){
    // Each streak is a run of days. Join the two runs when they touch or overlap.
    const[early,late]=mine.lastDay<theirs.lastDay?[mine,theirs]:[theirs,mine];
    const first=s=>s.lastDay-streakLen(s)+1;
    out.lastDay=late.lastDay;out.lastPay=late.lastPay;out.lastRun=late.lastRun;
    out.streak=late.lastDay-(early.lastDay>=first(late)-1?Math.min(first(early),first(late)):first(late))+1;
    out.bestStreak=Math.max(out.bestStreak||0,out.streak,streakLen(early))}
  return out}

/* ---- Talking to the server ---- */
const accountsOn=()=>!!ACCOUNT_API.url;
// link = {code, rev, base, sent}: the account this browser uses and the last save the server confirmed.
// It also has invited:true once this browser has made a friend link (friends.js).
const link={get(){try{return JSON.parse(localStorage.getItem('crackr.link'))}catch(e){return null}},
  set(v){try{v?localStorage.setItem('crackr.link',JSON.stringify(v)):localStorage.removeItem('crackr.link')}catch(e){}}};
const acct={msg:'',bad:false,busy:false,confirm:null,timer:null};
async function rpc(name,args){
  const r=await fetch(ACCOUNT_API.url+'/rest/v1/rpc/crackr_'+name,{method:'POST',headers:{'Content-Type':'application/json',apikey:ACCOUNT_API.key},body:JSON.stringify(args)});
  if(!r.ok)throw new Error('Server said '+r.status);
  return r.json()}
// One sync at a time, across tabs too.
const locked=fn=>navigator.locks?navigator.locks.request('crackr-sync',fn):fn();

// Sends this device's changes and takes in the other devices' changes. Resolves true when both sides match.
async function syncOnce(){
  for(let tries=0;tries<5;tries++){
    const L=link.get();if(!L)return false;
    const mine=store.get(),dirty=!same(mine,L.base);
    if(dirty)link.set({...L,sent:mine});
    const res=dirty?await rpc('put',{code:L.code,base_rev:L.rev,save:mine}):await rpc('load',{code:L.code});
    if(!res)throw new Error('No account has this code any more');
    if(res.ok)link.set({...L,rev:res.rev,base:mine,sent:null});
    else if(res.rev!==L.rev){
      // If an earlier send did arrive but its reply was lost, the server already has those changes.
      const base=L.sent&&same(res.save,L.sent)?L.sent:L.base;
      const now=store.get();store.put(mergeSaves(base,now,res.save));
      link.set({...L,rev:res.rev,base:res.save,sent:null})}
    if(same(store.get(),link.get().base))return true}
  return false}
async function sync(){
  if(!accountsOn()||!link.get())return false;
  const before=canon(store.get()),was=acct.msg;let ok=false;
  try{ok=await locked(syncOnce);say(ok?'Saved to your account.':'Not saved yet. Will try again.',!ok)}
  catch(e){say('Could not reach your account. Progress is safe in this browser and will be sent later.',true)}
  if(canon(store.get())!==before||acct.msg!==was)refresh();
  return ok}
function queueSync(){if(!accountsOn()||!link.get())return;clearTimeout(acct.timer);acct.timer=setTimeout(sync,400)}
function say(msg,bad=false){acct.msg=msg;acct.bad=bad}
// Never redraw in the middle of a lock: it would wipe a half-typed answer.
// The landing shows nothing from the save, and redrawing it would restart its animation.
function refresh(){if(S&&idle()&&S.phase!=='intro')render()}

/* ---- Account panel ---- */
async function act(fn){if(acct.busy)return;acct.busy=true;say('Working…');refresh();
  try{await fn()}catch(e){say('Could not reach the server. Please try again.',true)}
  acct.busy=false;refresh()}
const createAccount=()=>act(async()=>{await locked(async()=>{if(link.get())return;const save=store.get(),r=await rpc('create',{save});link.set({code:r.code,rev:r.rev,base:save,sent:null})});
  say('Account made. Write this code down: it is the only way back in.');queueSync()});
const openAccount=code=>act(async()=>{const r=await rpc('load',{code});
  if(!r){say('No account has that code. Check it and try again.',true);return}
  const mine=store.get();
  if((mine.heists||0)>0&&!same(mine,r.save)){acct.confirm={code,...r};say('');return}
  useAccount({code,...r})});
function useAccount(r){acct.confirm=null;link.set({code:fmtCode(r.code),rev:r.rev,base:r.save,sent:null});store.put(r.save);say('Signed in. Your progress is loaded.')}
// Signing out clears this browser, so it asks first and shows the code once more. S.signingOut lasts until the player leaves the screen.
const signOut=()=>act(async()=>{if(!await locked(syncOnce)){say('Your latest progress is not saved yet, so you are still signed in. Try again in a moment.',true);return}
  clearTimeout(acct.timer);link.set(null);store.put({});S.signingOut=false;say('Signed out.')});
const fmtCode=c=>(c.toUpperCase().replace(/[^A-Z0-9]/g,'').match(/.{1,4}/g)||[]).join('-');

function accountPanel(){
  if(!accountsOn())return'';
  const L=link.get(),off=acct.busy?' disabled':'',note=acct.msg?'<p class="note" role="status">'+(acct.bad?'⚠️ ':'')+esc(acct.msg)+'</p>':'';
  let h='<div class="shop"><p class="eyebrow">Your account</p>';
  if(L&&S.signingOut)h+='<h3>Have you saved your code?</h3><p>Signing out clears your bank, items and packs from this browser. This code is the only way to get them back:</p><p><b class="code">'+esc(L.code)+'</b></p>'
    +'<button id="b-codecopy">Copy code</button><div class="row"><button class="plain" id="b-staysigned">Stay signed in</button><button class="risk" id="b-reallyout"'+off+'>Sign out</button></div>';
  else if(L)h+='<p>Safe code <b class="code">'+esc(L.code)+'</b></p><p class="note">Enter this code on another device to share your bank, items and streak. Keep it private: anyone with it can use your account, and a lost code cannot be recovered.</p>'
    +'<div class="row"><button class="plain" id="b-codecopy">Copy code</button><button class="plain" id="b-signout"'+off+'>Sign out</button></div>';
  else if(acct.confirm){const m=store.get(),t=acct.confirm.save;
    h+='<p>This browser has '+money(m.bank||0)+' from '+(m.heists||0)+' heist'+(m.heists===1?'':'s')+'. The account has '+money(t.bank||0)+' from '+(t.heists||0)+'. Signing in replaces what is in this browser.</p>'
    +'<div class="row"><button id="b-replace">Replace and sign in</button><button class="plain" id="b-cancel">Cancel</button></div>'}
  else h+='<p class="note">Keep your bank, items and streak on every device. No email needed.</p><button id="b-create"'+off+'>Save my progress</button>'
    +'<form id="codeform" autocomplete="off"><input type="text" id="code" aria-label="Safe code" placeholder="Have a code? Enter it" autocapitalize="characters" spellcheck="false"><button class="plain"'+off+'>Sign in</button></form>';
  return h+note+'</div>'}
function copyCode(){const b=$('b-codecopy');navigator.clipboard.writeText(link.get().code).then(()=>b.textContent='Copied',()=>b.textContent='Select the code above to copy')}
// Shown where something else, such as an invite or a purchase, has just made the account.
const newCode=why=>'<div class="saved"><p><b>Your new safe code</b></p><p><b class="code">'+esc(link.get().code)+'</b></p><p class="note">'+why+' Write it down and keep it to yourself: it is the only way back to your bank, items and packs.</p><button class="plain" id="b-codecopy">Copy code</button></div>';
function wireAccount(){const on=(id,fn)=>{const e=$(id);if(e)e.onclick=fn};
  on('b-create',createAccount);on('b-signout',()=>{S.signingOut=true;say('');refresh()});on('b-staysigned',()=>{S.signingOut=false;refresh()});on('b-reallyout',signOut);
  on('b-replace',()=>{useAccount(acct.confirm);refresh()});on('b-cancel',()=>{acct.confirm=null;say('');refresh()});
  on('b-codecopy',copyCode);
  const f=$('codeform');if(f)f.onsubmit=e=>{e.preventDefault();const c=$('code').value;if(c.trim())openAccount(c)}}
// Pick up other devices' progress on load, on return to the tab, and when the connection comes back.
function initAccount(){if(!accountsOn())return;sync();
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()});addEventListener('online',sync)}
