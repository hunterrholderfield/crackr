// CrackR's menu: what opens when the player presses "Begin Cracking...".
// Three kinds of screen sit outside a heist: the landing (phase 'intro'), this menu (phase 'menu') and the rooms
// (phase 'room'), which show one thing each: a pack, old vaults, the item shop, friends and so on.
const browsing=()=>S.phase==='intro'||S.phase==='menu'||S.phase==='room';
// Safe to redraw at any time: no lock is being cracked.
const idle=()=>browsing()||S.phase==='end';

function go(to){clearInterval(tick);document.querySelectorAll('.fx').forEach(e=>e.remove());S={...fresh(),...to};setLocks();friends.msg='';render();scrollTo(0,0);
  replay($('card'),'deal');const t=document.querySelector('#card h2');if(t){t.tabIndex=-1;t.focus({preventScroll:true})}}
const home=()=>go({phase:'intro'});
const openMenu=()=>go({phase:'menu'});
function openRoom(room,pack){go({phase:'room',room,roomPack:pack});
  if(room==='friends')loadFriends();
  if(room==='pack'&&!packs.vaults[pack])return openPack(pack)}
// After a run, a pack's player goes back to that pack to pick the next vault.
const leaveHeist=()=>S.pack?openRoom('pack',S.pack):openMenu();
// First-time players see how to play before their first clock starts.
function firstLesson(play){if(prefs.get().seenHelp||store.get().heists)play();else openHelp(play)}

/* ---- Pictures ---- */
const icon=(body,box='0 0 48 48')=>'<svg viewBox="'+box+'" aria-hidden="true" fill="none" stroke="var(--ink)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">'+body+'</svg>';
const ICONS={
  sports:icon('<circle cx="24" cy="24" r="18" fill="#e08a4f"/><path d="M24 6v36M6 24h36M11 11c8 7 8 19 0 26M37 11c-8 7-8 19 0 26"/>'),
  movies:icon('<rect x="6" y="20" width="36" height="22" rx="3" fill="#fff"/><path d="M6 20 40 9l2 7-29 4z" fill="#ff5a4e"/><path d="m16 17-2-5M26 14l-2-5"/><path d="m21 26 8 5-8 5z" fill="var(--loot)"/>'),
  music:icon('<path d="M18 34V11l20-5v23" /><path d="M18 17l20-5V6l-20 5z" fill="#ff9ecb"/><ellipse cx="13" cy="35" rx="6" ry="5" fill="#ff9ecb"/><ellipse cx="33" cy="30" rx="6" ry="5" fill="#ff9ecb"/>'),
  geography:icon('<circle cx="24" cy="24" r="18" fill="#6fe3ff"/><path d="M10 14c6-2 11 0 10 5s-7 3-6 9-5 1-7-1M29 7c-3 5 1 8 6 7M41 26c-7-4-13-1-12 4s5 4 5 8" fill="#3ddc97"/>'),
  other:icon('<rect x="6" y="8" width="36" height="32" rx="5" fill="var(--steel)"/><circle cx="24" cy="24" r="9" fill="var(--loot)"/><path d="M24 15v18M15 24h18"/>')};
const packIcon=id=>'<span class="picon">'+(ICONS[id]||ICONS.other)+'</span>';
const vaultDoor=open=>{const bolts=[0,60,120,180,240,300].map(a=>'<circle cx="60" cy="16" r="4" fill="var(--ink)" transform="rotate('+a+' 60 60)"/>').join('');
  return'<svg class="vaultdoor" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="55" fill="'+(open?'var(--go)':'var(--steel)')+'" stroke="var(--ink)" stroke-width="5"/>'+bolts
    +'<circle cx="60" cy="60" r="33" fill="var(--night-2)" stroke="var(--ink)" stroke-width="4"/>'
    +(open?'<path d="m44 61 11 11 21-24" fill="none" stroke="var(--go)" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>'
      :'<g class="wheel"><path d="M60 32v56M36 46l48 28M84 46 36 74" stroke="var(--paper)" stroke-width="6" stroke-linecap="round"/><circle cx="60" cy="60" r="11" fill="var(--loot)" stroke="var(--ink)" stroke-width="4"/></g>')+'</svg>'};

/* ---- The menu ---- */
function untilMidnight(){const n=new Date(),m=Math.max(1,Math.ceil((new Date(n.getFullYear(),n.getMonth(),n.getDate()+1)-n)/6e4)),h=Math.floor(m/60);
  return h?h+'h '+m%60+'m':m+'m'}
function dailyPick(){const s=store.get(),done=playedToday(),paid=s.lastPay,going=!done&&keptRun();
  return'<section class="pick daily'+(done?' done':'')+'">'+vaultDoor(done)+'<div class="words"><p class="eyebrow">Today\'s heist</p>'
    +(done?'<h3>'+(paid===undefined?'Vault cracked':'You took '+money(paid))+'</h3><p class="note">The next vault opens in '+untilMidnight()+'.</p>'
      :'<h3>Vault '+(todayVault()+1)+'</h3><p class="note">'+(going?'You are on lock '+(going.i+1)+' of 7.':'Seven locks, one try. Your loot goes in the bank.')+'</p>')+'</div>'
    +'<div class="wide">'+(done?'<div class="row"><button data-room="result">See my result</button><button class="plain" data-v="'+todayVault()+'">Practice it again</button></div>'
      :'<button class="go big" id="b-start">'+(going?'Carry on cracking':'Start today\'s heist')+'</button>')+streakPanel(s,dayNo())+'</div></section>'}
const cracked=p=>Object.keys(packBest.get()[p.id]||{}).length;
function packsPick(){
  if(!accountsOn())return'';
  const mine=packs.list.filter(p=>p.owned),more=packs.list.length-mine.length;let h='';
  if(mine.length)h='<div class="packs">'+mine.map(p=>'<button class="pack" data-pack="'+esc(p.id)+'">'+packIcon(p.id)+'<b>'+esc(p.name)+'</b><span>'+(cracked(p)?cracked(p)+' of '+p.count+' cracked':p.count+' vaults')+'</span></button>').join('')+'</div>'
    +(more?'<button class="plain" data-room="store">Get more packs</button>':'');
  else if(packs.failed&&!packs.list.length)h='<p class="note">Could not load your packs.</p><button class="plain" id="b-packretry">Try again</button>';
  else if(!packs.loaded)h='<p class="note">Looking for your packs…</p>';
  else if(packs.list.length)h='<div class="teaser" aria-hidden="true">'+packs.list.map(p=>packIcon(p.id)).join('')+'</div>'
    +'<p class="note">You have no packs yet. Each one is a set of extra vaults on one theme, yours to replay.</p>'
    +'<div class="row"><button data-room="store">See the packs</button>'+(myCode()?'':'<button class="plain" data-room="account">I already have one</button>')+'</div>';
  else return'';
  return'<section class="pick"><h3>Your packs</h3>'+h+'</section>'}
const oldVaults=()=>SETS.map((_,k)=>k).filter(k=>k!==todayVault()&&canPractice(k));
function menuCard(){
  const old=oldVaults().length,bank=store.get().bank||0;
  const link=(room,name,sub)=>'<button data-room="'+room+'"><b>'+name+'</b><span>'+sub+'</span></button>';
  return inviteCard()+'<h2>Pick a vault</h2>'+dailyPick()+packsPick()
    +(old?'<section class="pick slim"><div><h3>Old vaults</h3><p class="note">Practice any daily vault you missed.</p></div><button class="plain" data-room="practice">Open</button></section>':'')
    +'<nav class="rooms" aria-label="More">'+link('shop','Item shop',money(bank)+' to spend')
    +(accountsOn()?link('board','Top heists','Today\'s leaders')+link('friends','Friends','Compare heists')+link('account','My account',myCode()?'Progress saved':'Save progress'):'')+'</nav>'}

/* ---- Rooms ---- */
const doors=(n,attr,label,best)=>'<div class="doors">'+n.map(k=>'<button '+attr+'="'+k+'" aria-label="'+esc(label)+' '+(k+1)+(best[k]!==undefined?', best '+money(best[k]):'')+'"'+(best[k]!==undefined?' class="cracked"':'')+'><b>'+(k+1)+'</b><span>'+(best[k]!==undefined?money(best[k]):'Play')+'</span></button>').join('')+'</div>';
function packRoom(){const p=packById(S.roomPack),status=packs.msg?'<p class="note" role="status">'+(packs.bad?'⚠️ ':'')+esc(packs.msg)+'</p>':'';
  if(!p?.owned)return'<h2>Pack not found</h2><p>This pack is not on the account you are using. Sign in with the safe code you bought it with.</p><button data-room="account">My account</button>';
  const v=packs.vaults[p.id];
  return'<div class="packhead">'+packIcon(p.id)+'<div><h2>'+esc(p.name)+'</h2><p class="note">'+esc(p.blurb)+'</p></div></div>'
    +(S.unlocked&&v?'<div class="unlocked" role="status"><h3>'+esc(p.name)+' unlocked!</h3><p>'+p.count+' new vaults, yours to keep.</p><button data-pv="0">Play vault 1</button></div>':'')
    +(v?'<p>Pick a vault. Replay them as often as you like.</p>'+doors(v.map((_,k)=>k),'data-pv',p.name+' vault',packBest.get()[p.id]||{})
      :packs.busy?'':'<button id="b-packopen">Try again</button>')+status
    +'<p class="note">Packs are for fun and add nothing to your bank.</p>'}
const ROOMS={
  pack:packRoom,
  practice:()=>'<h2>Old vaults</h2><p class="note">Practice adds nothing to your bank and cannot use tools. Each daily vault opens here once its day is over.</p>'+doors(oldVaults(),'data-v','Practice vault',{}),
  result:()=>'<h2>Today\'s result</h2>'+sharePanel()+'<button class="plain" data-room="board">See the top heists</button>',
  shop:()=>'<h2>Item shop</h2>'+shop(),
  board:()=>'<h2>Top heists</h2>'+boardPanel(),
  friends:()=>'<h2>Friends</h2>'+friendsPanel(),
  // Buying needs an account, so offer one on the same page.
  store:()=>'<h2>Vault packs</h2>'+(packPanel()||'<p>No packs are for sale right now.</p>')+(myCode()?'':accountPanel()),
  account:()=>'<h2>My account</h2>'+accountPanel()};
const roomCard=()=>'<button class="plain back" id="b-back">‹ Back to vaults</button>'+(ROOMS[S.room]||ROOMS.shop)();

function wireMenu(){const c=$('card'),on=(id,fn)=>{const e=$(id);if(e)e.onclick=fn},each=(sel,fn)=>c.querySelectorAll(sel).forEach(b=>b.onclick=()=>fn(b.dataset));
  on('b-back',openMenu);on('b-home',leaveHeist);on('b-packretry',loadStore);on('b-packopen',()=>openPack(S.roomPack));
  on('b-start',()=>firstLesson(()=>startHeist(todayVault())));
  each('[data-v]',d=>firstLesson(()=>startHeist(+d.v)));
  each('[data-pv]',d=>{const id=S.roomPack;firstLesson(()=>startPack(id,+d.pv))});
  each('[data-room]',d=>openRoom(d.room));
  each('[data-pack],[data-open]',d=>openRoom('pack',d.pack||d.open))}
