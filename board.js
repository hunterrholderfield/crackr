// CrackR's daily top heists board. Posting is the player's choice the first time; after that each day's heist posts itself.
// Players go by an alias made of two words from these lists, so nothing typed by a player is ever shown to others.
// The server stores word positions: 40 words each, never reorder them.
const ALIAS_A=['Velvet','Midnight','Sneaky','Silent','Golden','Slippery','Lucky','Crimson','Dapper','Shady','Nimble','Foggy','Rusty','Turbo','Fancy','Grumpy','Cosmic','Jolly','Mellow','Dizzy','Electric','Frosty','Gentle','Hasty','Invisible','Jazzy','Clever','Lazy','Mighty','Noble','Peppery','Quiet','Royal','Salty','Tiptoe','Unlikely','Wobbly','Zesty','Sleepy','Plucky'];
const ALIAS_B=['Badger','Raccoon','Magpie','Fox','Otter','Ferret','Weasel','Moose','Gecko','Walrus','Pigeon','Lynx','Mongoose','Possum','Octopus','Penguin','Heron','Hamster','Panther','Koala','Lemur','Mole','Newt','Owl','Puffin','Quokka','Raven','Stoat','Tapir','Turtle','Viper','Wombat','Yak','Zebra','Beaver','Crab','Dingo','Falcon','Goose','Hedgehog'];
const alias=(a,b)=>(ALIAS_A[a]||'Unknown')+' '+(ALIAS_B[b]||'Burglar');
const roll=()=>[Math.floor(Math.random()*40),Math.floor(Math.random()*40)];
// Joined players carry "id.a.b" in their save, so an account keeps one identity on every device.
// The random id is private: it is what lets this player, and nobody else, change their entry.
function boardId(){const m=/^([0-9a-f]{32})\.(\d+)\.(\d+)$/.exec(store.get().board||'');return m&&{id:m[1],a:+m[2],b:+m[3]}}
function newId(){return[...crypto.getRandomValues(new Uint8Array(16))].map(x=>x.toString(16).padStart(2,'0')).join('')}

const bd={back:0,key:'',data:null,at:0,busy:false,failed:false,msg:'',offer:roll()};
const boardDay=()=>(playedToday()?store.get().lastDay:dayNo())-bd.back;
const boardKey=()=>boardDay()+'/'+(boardId()||{id:''}).id;
async function boardCall(fn){if(bd.busy)return;const key=boardKey();bd.busy=true;bd.failed=false;drawBoard();
  try{const data=await fn();if(key.split('/')[0]===String(boardDay()))Object.assign(bd,{data,key:boardKey(),at:Date.now()})}
  catch(e){bd.failed=true}
  bd.busy=false;drawBoard();
  if(!bd.failed)loadBoard()}
function postHeist(){const r=savedRun();if(!r||bd.back)return;let me=boardId();
  if(!me){const[a,b]=bd.offer,s=store.get();me={id:newId(),a,b};s.board=[me.id,a,b].join('.');store.set(s)}
  return boardCall(()=>rpc('post',{day:r.day,player:me.id,run:r.run,a:me.a,b:me.b}))}
// Fetches the board when what we have is for another day or player, or over a minute old. Posts a joined player's heist if it is missing.
function loadBoard(){if(!accountsOn()||!$('board')||bd.busy||bd.failed)return;
  const me=boardId();
  if(bd.key!==boardKey()||Date.now()-bd.at>60000)boardCall(()=>rpc('board',{day:boardDay(),player:me?me.id:null}));
  else if(me&&!bd.back&&savedRun()&&!bd.data.me)postHeist()}
function newAlias(){bd.offer=roll();const me=boardId();
  if(me){const s=store.get();s.board=[me.id,...bd.offer].join('.');store.set(s);
    if(savedRun()&&!bd.back)return postHeist()}
  drawBoard()}

const place=n=>n+(n%100>10&&n%100<14?'th':['th','st','nd','rd'][n%10]||'th');
function boardBody(){const me=boardId(),d=bd.key===boardKey()?bd.data:null,ran=bd.back?null:savedRun();
  let h='<div class="boardhead"><p class="eyebrow">Top heists, day '+(boardDay()+1)+'</p>'
    +(boardDay()>0||bd.back?'<button class="plain tool" id="b-day">'+(bd.back?'See today':'See yesterday')+'</button>':'')+'</div>';
  const key='<p class="key">'+TIERS.map((t,i)=>'<span>'+TIER_ICON[i]+' '+t.n+'</span>').join('')+'<span>❌ Miss</span></p>';
  const line=(x,n)=>'<tr'+(x.me?' class="me"':'')+'><td>'+n+'</td><td><b>'+alias(x.a,x.b)+'</b>'+(x.me?' (you)':'')+'<br><span class="tiles" aria-hidden="true">'+tierRow(x.run)+'</span></td><td>'+money(x.loot)+'</td></tr>';
  if(d){
    if(d.top.length){h+='<table class="board"><thead><tr><th>#</th><th>Crew</th><th>Loot</th></tr></thead><tbody>'+d.top.map((x,i)=>line(x,i+1)).join('')
        +(d.me&&d.me.rank>d.top.length?line({...d.me,me:true},d.me.rank):'')+'</tbody></table>'+key}
    else h+='<p class="note">'+(bd.back?'Nobody posted a heist that day.':'No heists posted yet today. The top spot is open.')+'</p>';
    if(d.me)h+='<p>You placed <b>'+place(d.me.rank)+'</b> of '+d.total.toLocaleString('en-US')+'.</p>';
  }else if(!bd.failed)h+='<p class="note">Loading the board…</p>';
  if(bd.failed)h+='<p class="note" role="status">⚠️ Could not reach the board.</p><button class="plain" id="b-retry">Try again</button>';
  else if(d&&ran&&!d.me&&!me)h+='<p>Post today\'s '+money(runLoot(ran.run))+' as <b>'+alias(...bd.offer)+'</b>?</p><p class="note">Others see your alias, loot and lock colors. Later heists post on their own.</p>'
    +'<div class="row"><button class="go" id="b-post">Post my heist</button><button class="plain" id="b-alias">Another alias</button></div>';
  else if(d&&me)h+='<p class="note">You go by '+alias(me.a,me.b)+'.</p><button class="plain tool" id="b-alias"'+(bd.busy?' disabled':'')+'>Change alias</button>';
  return h}
// The board redraws only itself, so a slow reply never disturbs the rest of the page.
function drawBoard(){const e=$('board');if(!e)return;const had=document.activeElement&&e.contains(document.activeElement)?document.activeElement.id:'';
  e.innerHTML=boardBody();
  const on=(id,fn)=>{const x=$(id);if(x)x.onclick=fn};
  on('b-post',postHeist);on('b-alias',newAlias);
  on('b-retry',()=>{bd.failed=false;loadBoard()});
  on('b-day',()=>{if(bd.busy)return;bd.back=bd.back?0:1;bd.failed=false;drawBoard();loadBoard()});
  if(had&&$(had))$(had).focus({preventScroll:true})}
const boardPanel=()=>accountsOn()?'<div class="shop" id="board"></div>':'';
function wireBoard(){if(!$('board'))return;drawBoard();loadBoard()}
