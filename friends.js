// CrackR friends: invite links and comparing today's heist.
// Friends belong to saved accounts (account.js). Results shared here go to friends only, whether or not the player
// joined the public board (board.js), and the server works out the loot itself.
// Players go by the board's word aliases. A name you type for a friend is only ever shown to you.
// Before you finish today's heist you see only what your friends stole. Their answers arrive once you are done.
const friends={data:null,key:'',open:null,invite:null,from:null,msg:'',busy:false,confirm:false};
const pending={get(){try{return localStorage.getItem('crackr.invite')}catch(e){return null}},
  set(v){try{v?localStorage.setItem('crackr.invite',v):localStorage.removeItem('crackr.invite')}catch(e){}}};
const nameOf=f=>f.label||(f.alias?alias(...f.alias):'A friend');
// A player who never joined the board keeps a friends alias in the save as "a.b". It must not go in save.board, which posts heists publicly.
function ensureAlias(){const s=store.get();if(boardId()||s.alias)return;s.alias=bd.offer.join('.');store.set(s)}
// Positions of the answers given in the last scored heist, in the vault's fixed order. Kept in this browser until shared.
function keepAnswers(){try{localStorage.setItem('crackr.answers',JSON.stringify({day:S.day,run:runNow(),answers:ident().map(k=>S.locks[S.order.indexOf(k)].ans)}))}catch(e){}}
function answersFor(r){try{const a=JSON.parse(localStorage.getItem('crackr.answers'));return a&&a.day===r.day&&a.run===r.run?a.answers:null}catch(e){return null}}


const friendDay=()=>playedToday()?store.get().lastDay:dayNo();
// Whose friends and which day are on screen. When either changes (sign in, sign out, midnight), start afresh. Finishing a heist reloads.
const viewKey=()=>(link.get()?.code||'')+'/'+friendDay();
function checkView(){const key=viewKey(),done=!!savedRun();if(friends.key===key&&friends.done===done)return;
  if(friends.key!==key)Object.assign(friends,{data:null,open:null,invite:null,confirm:false});
  Object.assign(friends,{key,done});loadFriends()}
async function loadFriends(){
  const L=link.get(),key=viewKey();if(!accountsOn()||!L)return;
  try{let d=await rpc('friends',{code:L.code,day:friendDay()});
    const ran=savedRun();
    if(!d.me&&ran&&(d.friends.length||L.invited)&&viewKey()===key)d=await rpc('share',{code:L.code,day:ran.day,run:ran.run,vault:ran.v,answers:answersFor(ran)});
    if(viewKey()!==key)return;
    friends.data=d}
  catch(e){if(!friends.data&&$('friendsbox'))friends.msg='Could not load your friends. They will be back when you reconnect.'}
  drawFriends()}
async function loadInvite(){const token=pending.get();if(!token)return;
  try{friends.from=await rpc('invite_from',{token});if(!friends.from){pending.set(null);friends.msg='That invite link no longer works. Ask your friend for a new one.'}}catch(e){}
  drawFriends()}

async function friendAct(fn){if(friends.busy)return;friends.busy=true;friends.msg='';drawFriends();
  try{await fn()}catch(e){friends.msg='Could not reach the server. Please try again.'}
  friends.busy=false;drawFriends()}
// Friends need an account, and an alias the server has seen.
async function ready(){
  ensureAlias();
  if(link.get())await sync();else{await createAccount();if(link.get())S.newCode=true}
  const L=link.get();if(!L)throw new Error('No account');
  return L.code}
const acceptInvite=()=>friendAct(async()=>{
  const code=await ready(),r=await rpc('befriend',{code,token:pending.get()}),who=nameOf(r);
  friends.msg={ok:'You and '+who+' are now friends.',already:'You and '+who+' are already friends.',self:'That is your own invite link. Send it to a friend.',
    gone:'That invite link no longer works. Ask your friend for a new one.',full:'One of you already has 50 friends, which is the most allowed.'}[r.status];
  pending.set(null);friends.from=null;await loadFriends()});
const makeInvite=()=>friendAct(async()=>{const code=await ready();
  friends.invite=location.origin+location.pathname+'?friend='+await rpc('invite',{code});
  // From now on results are shared even with no friends yet, so whoever accepts sees today's heist at once.
  await locked(()=>link.set({...link.get(),invited:true}));await loadFriends()});
const newInvite=()=>friendAct(async()=>{
  friends.invite=location.origin+location.pathname+'?friend='+await rpc('invite',{code:link.get().code,replace:true});friends.msg='New link made. The old one no longer works.'});
const removeFriend=id=>friendAct(async()=>{await rpc('unfriend',{code:link.get().code,friend:id});friends.open=null;friends.confirm=false;await loadFriends()});

const labelFriend=label=>friendAct(async()=>{await rpc('label',{code:link.get().code,friend:friends.open,label});await loadFriends()});

/* ---- Drawing. Only these two boxes are redrawn, so a half-typed safe code elsewhere is left alone. ---- */
const inviteCard=()=>'<div id="invitebox">'+inviteHtml()+'</div>';
function friendsPanel(){if(!accountsOn())return'';checkView();return'<div class="shop" id="friendsbox">'+friendsHtml()+'</div>'}
function drawFriends(){checkView();if(!S||!idle())return;
  for(const[id,html]of[['invitebox',inviteHtml],['friendsbox',friendsHtml]]){const e=$(id);if(!e)continue;
    const typed=$('friend-label')?.value,had=e.contains(document.activeElement)&&document.activeElement.id;
    e.innerHTML=html();const i=$('friend-label');if(i&&typed!==undefined&&had==='friend-label')i.value=typed;
    if(had&&$(had))$(had).focus({preventScroll:true})}
  wireFriends()}
const madeCode=()=>S.newCode&&link.get()?newCode('Friends need a saved account, so we made you one.'):'';
// Where the friends panel is not on screen, news about an invite shows here instead.
function inviteHtml(){if(!accountsOn())return'';
  if(!friends.from)return friends.msg&&S.phase!=='room'?'<div class="invite"><p role="status">'+esc(friends.msg)+'</p>'+madeCode()+'</div>':'';
  return'<div class="invite"><p><b>'+esc(nameOf(friends.from))+'</b> wants to compare heists with you.</p><div class="row"><button class="go" id="b-accept"'+(friends.busy?' disabled':'')+'>Accept</button><button class="plain" id="b-noinvite">No thanks</button></div>'
    +(link.get()?'':'<p class="note">This also saves your progress under a private safe code, shown under My account.</p>')+'</div>'}
const myAlias=()=>{const b=boardId(),a=store.get().alias;return b?alias(b.a,b.b):a?alias(...a.split('.')):'A friend'};
function friendsHtml(){
  const d=friends.data,off=friends.busy?' disabled':'';let h='<p class="eyebrow">Friends</p>';
  if(d&&d.friends.length){
    const you={you:true,loot:d.me?d.me.loot:null},all=[...d.friends,you].sort((a,b)=>(b.loot??-1)-(a.loot??-1));
    for(const f of all){const loot='<b>'+(f.loot==null?'Not yet':money(f.loot))+'</b>';
      if(f.you){h+='<div class="friend you"><b>You</b>'+loot+'<span class="note">Friends see you as '+esc(myAlias())+'</span></div>';continue}
      const open=friends.open===f.id,tie=f.won===f.lost;
      h+='<button class="friend" id="fr-'+f.id+'" data-friend="'+f.id+'" aria-expanded="'+open+'"><b>'+esc(nameOf(f))+'</b>'+loot
        +'<span class="note">'+(f.won+f.lost?(tie?'You are level at ':f.won>f.lost?'You lead ':'You trail ')+f.won+' to '+f.lost:'No wins either way yet')+'</span></button>';
      if(open)h+=duel(d.me,f)}}
  else h+='<p class="note">Send a friend your link to compare every day\'s heist, lock by lock.</p>';
  if(friends.invite)h+='<p class="share">'+esc(friends.invite)+'</p><div class="row"><button id="b-sendinvite">'+(navigator.share?'Send link':'Copy link')+'</button><button class="plain" id="b-newinvite"'+off+'>Replace link</button></div><p class="note">Anyone with this link can become your friend. Replace it to stop the old one working.</p>'+madeCode();
  else h+='<button id="b-invite"'+off+'>Invite a friend</button>';
  return h+(friends.msg?'<p class="note" role="status">'+esc(friends.msg)+'</p>':'')}
// Lock by lock against one friend, in the vault's own order.
function duel(me,f){
  let h='';
  if(f.loot==null)h='<p class="note">'+esc(nameOf(f))+' has not finished today\'s heist.</p>';
  else if(!me||!f.run)h='<p class="note">Finish today\'s heist to see their answers.</p>';
  else if(me.vault!==f.vault||!SETS[me.vault])h='<p class="note">You two had different vaults today, so only the totals compare.</p>';
  else{const A=parseRun(me.run),B=parseRun(f.run);
    const said=(k,p,l)=>p.answers?p.answers[k].map(i=>SETS[me.vault][k].names[i]).filter(Boolean).map(esc).join(', ')||'no answer':l.tiers.map(t=>TIERS[t].n).join(', ')||'no answer';
    h='<table class="duel"><thead><tr><th>Lock</th><th>You</th><th>Them</th></tr></thead><tbody>'
    +A.map((m,k)=>{const t=B[k],x=lockLoot(m),y=lockLoot(t);
      return'<tr class="score"><td>'+esc(SETS[me.vault][k].q.replace(/^Name an? /,'').replace(/^./,c=>c.toUpperCase()))+'</td><td'+(x>y?' class="won"':'')+'>'+money(x)+'</td><td'+(y>x?' class="won"':'')+'>'+money(y)+'</td></tr>'
        +'<tr class="said"><td colspan="3" class="note">You: '+said(k,me,m)+'<br>Them: '+said(k,f,t)+'</td></tr>'}).join('')+'</tbody></table>'}
  return h+'<form id="f-label" autocomplete="off"><input type="text" id="friend-label" aria-label="Your name for this friend" placeholder="Your name for them" maxlength="20" value="'+esc(f.label||'')+'" spellcheck="false"><button class="plain tool">Save</button></form><p class="note">Only you see this name.</p>'
    +'<div class="row"><button class="plain tool" id="b-unfriend">'+(friends.confirm?'Tap again to remove '+esc(nameOf(f)):'Remove friend')+'</button></div>'}

function wireFriends(){const on=(id,fn)=>{const e=$(id);if(e)e.onclick=fn};
  const f=$('f-label');if(f)f.onsubmit=e=>{e.preventDefault();labelFriend($('friend-label').value)};
  on('b-codecopy',copyCode);on('b-accept',acceptInvite);on('b-invite',makeInvite);on('b-newinvite',newInvite);
  on('b-noinvite',()=>{pending.set(null);friends.from=null;drawFriends()});
  on('b-sendinvite',async()=>{const b=$('b-sendinvite'),url=friends.invite;
    try{if(navigator.share)await navigator.share({title:'CrackR',text:'Think you can crack the vault better than me?',url});
      else{await navigator.clipboard.writeText(url);b.textContent='Copied'}}
    catch(e){if(e.name!=='AbortError')b.textContent='Select the link above to copy'}});
  document.querySelectorAll('[data-friend]').forEach(b=>b.onclick=()=>{friends.open=friends.open===b.dataset.friend?null:b.dataset.friend;friends.confirm=false;drawFriends()});
  on('b-unfriend',()=>{if(friends.confirm)removeFriend(friends.open);else{friends.confirm=true;drawFriends()}})}
function initFriends(){if(!accountsOn())return;
  // Offer the board the name friends already know.
  if(/^\d+\.\d+$/.test(store.get().alias||''))bd.offer=store.get().alias.split('.').map(Number);
  const u=new URL(location.href),t=u.searchParams.get('friend');
  if(t){pending.set(t);u.searchParams.delete('friend');history.replaceState(null,'',u)}
  loadInvite();document.addEventListener('visibilitychange',()=>{if(!document.hidden)loadFriends()})}
