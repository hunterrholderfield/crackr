// CrackR's shareable result: a spoiler-free text, and a picture drawn in the browser.
// A run is written as seven locks in the vault's fixed order, so everyone's result for a day lines up.
// Each lock is how it ended (w won, k saved by a skeleton key, a alarm, m missed) and the tier, 0 to 4, of each
// good answer: "w024 a1 m k03 w4 w12 w0". The server reads the same format (supabase/migrations/), so change both together.
const RUN_CODE={won:'w',key:'k',alarm:'a',miss:'m'};
const runNow=()=>ident().map(k=>{const i=S.order.indexOf(k),l=S.locks[i];return RUN_CODE[l.status]+l.ans.map(a=>LOCKS[i].tier(a)).join('')}).join(' ');
const parseRun=run=>run.split(' ').map(t=>{const tiers=[...t.slice(1)].map(Number);return{end:t[0],tiers,best:tiers[tiers.length-1]}});
const lockLoot=l=>l.end==='m'?0:TIERS[l.best].v*MULT[l.tiers.length]*(l.end==='a'?.5:1);
const runLoot=run=>parseRun(run).reduce((t,l)=>t+lockLoot(l),0);

const TITLES=[[1400000,'Perfect Heist'],[1150000,'Phantom'],[900000,'Mastermind'],[650000,'Cat Burglar'],[400000,'Safecracker'],[200000,'Lookout'],[75000,'Pickpocket'],[0,'Butterfingers']];
const titleFor=loot=>TITLES.find(t=>loot>=t[0])[1];
const TOOL_ICON={key:'🗝️',pick:'🪛',scope:'🩺',watch:'⏱️'};

// What gets shared: {day, scored, pack, v, run, tools, streak}. The day's scored heist is kept in the save as
// "day|run|tools" so it can still be shared after leaving the end screen.
const usedTools=()=>Object.keys(TOOL_ICON).filter(id=>S.used[id]);
const packRun=()=>[S.day,runNow(),usedTools().join()].join('|');
function savedRun(){const s=store.get();if(typeof s.lastRun!=='string'||!playedToday())return null;
  const[day,run,tools]=s.lastRun.split('|');if(+day!==s.lastDay)return null;
  return{day:+day,scored:true,v:+day%SETS.length,run,tools:tools?tools.split(','):[],streak:streakLen(s)}}
const shownRun=()=>S.phase==='end'?{day:S.day,scored:S.scored,pack:S.pack?vaultName():'',v:S.v,run:runNow(),tools:usedTools(),streak:S.scored?streakNow(store.get(),S.day):0}:savedRun();

const TIER_ICON=['🔘','🟤','⚪','🟡','💎'],TURN_ICON=['','1️⃣','2️⃣','3️⃣'];
const tierRow=run=>parseRun(run).map(l=>l.end==='m'?'❌':TIER_ICON[l.best]).join('');
const turnRow=run=>parseRun(run).map(l=>l.end==='m'?'➖':l.end==='a'?'🚨':l.end==='k'?'🗝️':TURN_ICON[l.tiers.length]).join('');
const runName=r=>r.pack||(r.scored?'day '+(r.day+1):'practice, vault '+(r.v+1));
function shareText(r=shownRun()){const loot=runLoot(r.run);
  return'CrackR '+runName(r)+'\n💰 '+money(loot)+', '+titleFor(loot)+(r.streak>1?'\n🔥 '+r.streak+' day streak':'')
    +'\n'+tierRow(r.run)+'\n'+turnRow(r.run)+(r.tools.length?'\nTools: '+r.tools.map(t=>TOOL_ICON[t]).join(' '):'')+'\nhttps://crackr.io'}

/* ---- The picture ---- */
const css=v=>v.startsWith('var(')?getComputedStyle(document.documentElement).getPropertyValue(v.slice(4,-1)).trim():v;
function drawCard(r){
  const W=1200,H=630,c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');
  const col=n=>css('var(--'+n+')'),ink=col('ink');
  const disc=(x,y,rad,fill,line)=>{g.beginPath();g.arc(x,y,rad,0,7);g.fillStyle=fill;g.fill();if(line){g.lineWidth=line;g.strokeStyle=ink;g.stroke()}};
  const text=(s,x,y,size,fill,align='left',font='"Lilita One"')=>{g.font=size+'px '+font+',"Arial Rounded MT Bold",sans-serif';g.textAlign=align;g.fillStyle=fill;g.fillText(s,x,y);return g.measureText(s).width};
  g.fillStyle=col('night');g.fillRect(0,0,W,H);
  disc(140,60,230,col('night-2'));disc(1090,560,300,col('night-2'));
  // Wordmark with its hard shadow
  const mark=(dx,a,b)=>{const w=text('Crack',60+dx,118+dx,92,a);text('R',60+dx+w,118+dx,92,b)};
  mark(6,ink,ink);mark(0,col('loot'),col('alarm'));
  text(runName(r).replace(/^./,x=>x.toUpperCase()),W-60,86,40,col('paper'),'right');
  if(r.streak>1)text(r.streak+' day streak',W-60,132,32,col('loot'),'right');
  // Paper card
  const box=(x,y,w,h,rad,fill)=>{g.beginPath();g.roundRect(x,y,w,h,rad);g.fillStyle=fill;g.fill()};
  box(72,172,W-120,380,32,ink);box(60,160,W-120,380,32,ink);box(67,167,W-134,366,26,col('paper'));
  const loot=runLoot(r.run);
  text(money(loot),W/2,278,112,ink,'center');
  text(titleFor(loot),W/2,328,40,'#5a5f8f','center');
  // One dial per lock: its colour is the best tier, the dots below are the turns taken
  parseRun(r.run).forEach((l,i)=>{const x=W/2+(i-3)*142,y=415,miss=l.end==='m';
    disc(x,y,52,miss?'#d9cfae':css(TCOL[l.best]),7);disc(x,y,30,miss?'#d9cfae':col('night-2'),5);
    g.lineCap='round';g.lineWidth=8;
    if(miss){g.strokeStyle='#c22b20';g.beginPath();g.moveTo(x-15,y-15);g.lineTo(x+15,y+15);g.moveTo(x+15,y-15);g.lineTo(x-15,y+15);g.stroke()}
    else{g.save();g.translate(x,y);g.rotate((-135+l.best*54+27)*Math.PI/180);g.strokeStyle=col('paper');g.beginPath();g.moveTo(0,0);g.lineTo(0,-20);g.stroke();g.restore()}
    if(l.end==='a')text('ALARM',x,506,28,'#c22b20','center');
    else if(miss)text('MISS',x,506,28,'#5a5f8f','center');
    else for(let k=0;k<l.tiers.length;k++)disc(x+(k-(l.tiers.length-1)/2)*26,496,9,l.end==='k'?col('loot'):col('go'),4)});
  text('Can you out-crack me?',60,602,36,col('paper'));text('crackr.io',W-60,602,44,col('loot'),'right');
  return c}
// The picture is made ahead of the tap: phones only open the share sheet straight from a tap.
const pic={id:'',blob:null,url:''};
async function makePic(r){const id=JSON.stringify(r);if(pic.id===id)return;
  if(pic.url)URL.revokeObjectURL(pic.url);Object.assign(pic,{id,blob:null,url:''});
  try{await document.fonts.load('40px "Lilita One"')}catch(e){}
  const blob=await new Promise(ok=>drawCard(r).toBlob(ok,'image/png'));
  if(pic.id===id&&blob){pic.blob=blob;pic.url=URL.createObjectURL(blob);showPic()}}
const picFile=()=>new File([pic.blob],'crackr-result.png',{type:'image/png'});
const canSharePic=()=>!!(pic.blob&&navigator.canShare&&navigator.canShare({files:[picFile()]}));
function showPic(){const i=$('share-pic'),b=$('b-pic');if(!i||!pic.url)return;
  i.src=pic.url;i.hidden=false;b.disabled=false;b.textContent=canSharePic()?'Share my result':'Save picture'}

function sharePanel(){const r=shownRun();if(!r)return'';
  return'<img id="share-pic" class="sharepic" width="1200" height="630" alt="Picture of your result: '+money(runLoot(r.run))+'" hidden>'
    +'<pre class="share" id="share" hidden>'+esc(shareText(r))+'</pre><button id="b-pic" disabled>Save picture</button><button class="quiet" id="b-copy">Copy as text</button>'}
function wireShare(){const b=$('b-copy');if(!b)return;const r=shownRun();
  b.onclick=()=>{countShare();navigator.clipboard.writeText(shareText(r)).then(()=>b.textContent='Copied',()=>{$('share').hidden=false;b.textContent='Select the text above to copy'})};
  $('b-pic').onclick=()=>{countShare();
    if(canSharePic()){navigator.share({files:[picFile()],text:shareText(r)}).catch(()=>{});return}
    const a=document.createElement('a');a.href=pic.url;a.download='crackr-result.png';a.click()};
  showPicFor(r)}
function showPicFor(r){if(pic.id===JSON.stringify(r))showPic();else makePic(r)}
