// CrackR friends: invite links and comparing today's heist.
// Friends belong to saved accounts (account.js). Results and names come from the server, which checks the scores.
// Before you finish today's heist you see only what your friends stole. Their answers arrive once you are done.
const friends={data:null,key:'',open:null,invite:null,from:null,msg:'',busy:false,confirm:false};
const pending={get(){try{return localStorage.getItem('crackr.invite')}catch(e){return null}},
  set(v){try{v?localStorage.setItem('crackr.invite',v):localStorage.removeItem('crackr.invite')}catch(e){}}};
const nameOf=f=>f.name||'A friend';

// Whose friends and which day are on screen. When either changes (sign in, sign out, midnight), start afresh.
const viewKey=()=>(link.get()?.code||'')+'/'+dayNo();
function checkView(){const key=viewKey();if(friends.key===key)return;
  Object.assign(friends,{key,data:null,open:null,invite:null,confirm:false});loadFriends()}
async function loadFriends(){
  const L=link.get(),key=viewKey();if(!accountsOn()||!L)return;
  try{const d=await rpc('friends',{code:L.code,day:dayNo()});
    if(viewKey()!==key)return;
    friends.data=d}
  catch(e){if(!friends.data)friends.msg='Could not load your friends. They will be back when you reconnect.'}
  drawFriends()}
async function loadInvite(){const token=pending.get();if(!token)return;
  try{friends.from=await rpc('invite_from',{token});if(!friends.from){pending.set(null);friends.msg='That invite link no longer works. Ask your friend for a new one.'}}catch(e){}
  drawFriends()}

async function friendAct(fn){if(friends.busy)return;friends.busy=true;friends.msg='';drawFriends();
  try{await fn()}catch(e){friends.msg='Could not reach the server. Please try again.'}
  friends.busy=false;drawFriends()}
// Friends need an account and a name, so both sides know who they are looking at.
async function ready(name){
  if(!link.get())await createAccount();
  const L=link.get();if(!L)throw new Error('No account');
  if(name)await savePlayerName(name);
  return L.code}
const acceptInvite=name=>friendAct(async()=>{
  const code=await ready(name),r=await rpc('befriend',{code,token:pending.get()}),who=r.name||'your friend';
  friends.msg={ok:'You and '+who+' are now friends.',already:'You and '+who+' are already friends.',self:'That is your own invite link. Send it to a friend.',
    gone:'That invite link no longer works. Ask your friend for a new one.',full:'One of you already has 50 friends, which is the most allowed.'}[r.status];
  pending.set(null);friends.from=null;await loadFriends()});
const makeInvite=name=>friendAct(async()=>{const code=await ready(name);
  friends.invite=location.origin+location.pathname+'?friend='+await rpc('invite',{code});await loadFriends()});
const newInvite=()=>friendAct(async()=>{
  friends.invite=location.origin+location.pathname+'?friend='+await rpc('invite',{code:link.get().code,replace:true});friends.msg='New link made. The old one no longer works.'});
const removeFriend=id=>friendAct(async()=>{await rpc('unfriend',{code:link.get().code,friend:id});friends.open=null;friends.confirm=false;await loadFriends()});

/* ---- Drawing. Only these two boxes are redrawn, so a half-typed safe code elsewhere is left alone. ---- */
const inviteCard=()=>'<div id="invitebox">'+inviteHtml()+'</div>';
function friendsPanel(){if(!accountsOn())return'';checkView();return'<div class="shop" id="friendsbox">'+friendsHtml()+'</div>'}
function drawFriends(){checkView();if(!S||(S.phase!=='intro'&&S.phase!=='end'))return;
  for(const[id,html]of[['invitebox',inviteHtml],['friendsbox',friendsHtml]]){const e=$(id);if(!e)continue;
    const typed=e.querySelector('input[name=who]')?.value,had=e.contains(document.activeElement)&&document.activeElement.id;
    e.innerHTML=html();const i=e.querySelector('input[name=who]');if(i&&typed)i.value=typed;
    if(had&&$(had))$(had).focus({preventScroll:true})}
  wireFriends()}
const nameField=id=>friends.data?.name?'':'<input type="text" name="who" id="'+id+'" aria-label="Your name" placeholder="Your name" maxlength="16" required spellcheck="false">';
function inviteHtml(){if(!friends.from||!accountsOn())return'';
  return'<div class="invite"><p><b>'+esc(nameOf(friends.from))+'</b> wants to compare heists with you.</p><form id="f-accept" autocomplete="off">'+nameField('who-accept')
    +'<button class="go"'+(friends.busy?' disabled':'')+'>Accept</button></form>'
    +(link.get()?'':'<p class="note">This also saves your progress under a private safe code, shown further down.</p>')
    +'<div class="row"><button class="plain tool" id="b-noinvite">No thanks</button></div></div>'}
function friendsHtml(){
  const d=friends.data,off=friends.busy?' disabled':'';let h='<p class="eyebrow">Friends</p>';
  if(d&&d.friends.length){
    const you={you:true,loot:d.me?d.me.loot:null},all=[...d.friends,you].sort((a,b)=>(b.loot??-1)-(a.loot??-1));
    for(const f of all){const loot='<b>'+(f.loot==null?'Not yet':money(f.loot))+'</b>';
      if(f.you){h+='<div class="friend you"><b>You</b>'+loot+'</div>';continue}
      const open=friends.open===f.id,tie=f.won===f.lost;
      h+='<button class="friend" id="fr-'+f.id+'" data-friend="'+f.id+'" aria-expanded="'+open+'"><b>'+esc(nameOf(f))+'</b>'+loot
        +'<span class="note">'+(f.won+f.lost?(tie?'You are level at ':f.won>f.lost?'You lead ':'You trail ')+f.won+' to '+f.lost:'No days compared yet')+'</span></button>';
      if(open)h+=duel(d.me,f)}}
  else h+='<p class="note">Send a friend your link to compare every day\'s heist, lock by lock.</p>';
  if(friends.invite)h+='<p class="share">'+esc(friends.invite)+'</p><div class="row"><button id="b-sendinvite">'+(navigator.share?'Send link':'Copy link')+'</button><button class="plain" id="b-newinvite"'+off+'>Replace link</button></div><p class="note">Anyone with this link can become your friend. Replace it to stop the old one working.</p>';
  else h+='<form id="f-invite" autocomplete="off">'+nameField('who-invite')+'<button'+off+'>Invite a friend</button></form>';
  return h+(friends.msg?'<p class="note" role="status">'+esc(friends.msg)+'</p>':'')}
// Lock by lock against one friend, in the vault's own order.
function duel(me,f){
  let h='';
  if(f.loot==null)h='<p class="note">'+esc(nameOf(f))+' has not finished today\'s heist.</p>';
  else if(!me||!f.locks)h='<p class="note">Finish today\'s heist to see their answers.</p>';
  else if(me.vault!==f.vault||!SETS[me.vault])h='<p class="note">You two had different vaults today, so only the totals compare.</p>';
  else{const said=(k,l)=>(l.ans||[]).map(i=>SETS[me.vault][k].names[i]).filter(Boolean).map(esc).join(', ')||'no answer';
    h='<table class="duel"><thead><tr><th>Lock</th><th>You</th><th>'+esc(nameOf(f))+'</th></tr></thead><tbody>'
    +me.locks.map((m,k)=>{const t=f.locks[k];
      return'<tr class="score"><td>'+esc(SETS[me.vault][k].q.replace(/^Name an? /,''))+'</td><td'+(m.pay>t.pay?' class="won"':'')+'>'+money(m.pay)+'</td><td'+(t.pay>m.pay?' class="won"':'')+'>'+money(t.pay)+'</td></tr>'
        +'<tr class="said"><td colspan="3" class="note">You: '+said(k,m)+'<br>'+esc(nameOf(f))+': '+said(k,t)+'</td></tr>'}).join('')+'</tbody></table>'}
  return h+'<div class="row"><button class="plain tool" id="b-unfriend">'+(friends.confirm?'Tap again to remove '+esc(nameOf(f)):'Remove friend')+'</button></div>'}

function wireFriends(){const on=(id,fn)=>{const e=$(id);if(e)e.onclick=fn};
  const form=(id,fn)=>{const f=$(id);if(f)f.onsubmit=e=>{e.preventDefault();const i=f.querySelector('input[name=who]'),n=i?i.value.trim():'';if(!i||n)fn(n)}};
  form('f-accept',acceptInvite);form('f-invite',makeInvite);on('b-newinvite',newInvite);
  on('b-noinvite',()=>{pending.set(null);friends.from=null;drawFriends()});
  on('b-sendinvite',async()=>{const b=$('b-sendinvite'),url=friends.invite;
    try{if(navigator.share)await navigator.share({title:'CrackR',text:'Think you can crack the vault better than me?',url});
      else{await navigator.clipboard.writeText(url);b.textContent='Copied'}}
    catch(e){if(e.name!=='AbortError')b.textContent='Select the link above to copy'}});
  document.querySelectorAll('[data-friend]').forEach(b=>b.onclick=()=>{friends.open=friends.open===b.dataset.friend?null:b.dataset.friend;friends.confirm=false;drawFriends()});
  on('b-unfriend',()=>{if(friends.confirm)removeFriend(friends.open);else{friends.confirm=true;drawFriends()}})}
function initFriends(){if(!accountsOn())return;
  const u=new URL(location.href),t=u.searchParams.get('friend');
  if(t){pending.set(t);u.searchParams.delete('friend');history.replaceState(null,'',u)}
  loadInvite();document.addEventListener('visibilitychange',()=>{if(!document.hidden)loadFriends()})}
