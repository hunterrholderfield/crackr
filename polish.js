// CrackR sound, animation and the how-to-play screen.
// index.html calls polish() after every redraw. It compares the game with the last redraw to see what just
// happened, then plays the matching sound and animation. Nothing here changes the game or the score.

// Kept apart from the save, so it stays with this device and never goes to an account.
const prefs={get(){try{return JSON.parse(localStorage.getItem('crackr.prefs'))||{}}catch(e){return{}}},
  set(v){try{localStorage.setItem('crackr.prefs',JSON.stringify({...prefs.get(),...v}))}catch(e){}}};
const calm=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;

/* ---- Sound: made in the browser, so there are no audio files ---- */
let audio=null,volume=null,muted=!!prefs.get().muted;
// Browsers only allow sound after a tap or key press.
function wakeAudio(){if(muted)return;
  try{if(!audio){audio=new(window.AudioContext||window.webkitAudioContext)();volume=audio.createGain();volume.gain.value=.5;volume.connect(audio.destination)}
    if(audio.state!=='running')audio.resume().catch(()=>{})}catch(e){}}
for(const e of['pointerdown','pointerup','keydown'])addEventListener(e,wakeAudio,true);
function envelope(at,len,vol){const g=audio.createGain();g.gain.setValueAtTime(vol,at);g.gain.exponentialRampToValueAtTime(.0001,at+len);g.connect(volume);return g}
function tone(freq,delay,len,{type='triangle',vol=.3,to=freq}={}){const at=audio.currentTime+delay,o=audio.createOscillator();
  o.type=type;o.frequency.setValueAtTime(freq,at);o.frequency.exponentialRampToValueAtTime(to,at+len);o.connect(envelope(at,len,vol));o.start(at);o.stop(at+len)}
function hiss(freq,delay,len,vol=.4){const at=audio.currentTime+delay,n=Math.ceil(audio.sampleRate*len),buf=audio.createBuffer(1,n,audio.sampleRate),d=buf.getChannelData(0);
  for(let i=0;i<n;i++)d[i]=Math.random()*2-1;
  const s=audio.createBufferSource(),f=audio.createBiquadFilter();s.buffer=buf;f.type='bandpass';f.frequency.value=freq;s.connect(f);f.connect(envelope(at,len,vol));s.start(at)}
const SCALE=[523,659,784,1047,1319];
const SOUNDS={
  deal(){hiss(900,0,.18,.3)},
  // The dial ratchets round, then a chime climbs one note higher for each tier.
  turn(tier){for(let i=0;i<6;i++)hiss(2600,i*.05+i*i*.006,.03,.7);for(let i=0;i<=tier;i++)tone(SCALE[i],.45+i*.08,.3)},
  // A heavy bolt, then coins.
  open(){tone(110,0,.25,{vol:.5,to:55});hiss(300,0,.12,.6);for(let i=0;i<5;i++)tone(1568+i%2*526,.25+i*.09,.16,{type:'sine',vol:.2})},
  alarm(){for(let i=0;i<4;i++)tone(i%2?620:880,i*.24,.24,{type:'square',vol:.12})},
  miss(){tone(220,0,.35,{type:'sawtooth',vol:.16,to:80});hiss(200,.05,.15,.5)},
  tool(){tone(1319,0,.12);tone(1760,.1,.25)},
  buy(){hiss(3000,0,.05,.5);tone(1568,.08,.4,{type:'sine'});tone(2093,.14,.5,{type:'sine'})},
  tick(){hiss(1800,0,.03,.8)},
  end(){[0,1,2,3].forEach(i=>tone(SCALE[i],i*.13,.28));for(const f of[523,659,784,1047])tone(f,.56,.9,{vol:.16})}};
function sound(name,arg){if(muted||!audio||audio.state!=='running'||document.hidden)return;SOUNDS[name](arg)}
function setMuted(v){muted=v;prefs.set({muted});if(!muted){wakeAudio();if(audio&&audio.state!=='running')audio.resume().then(()=>sound('tool'),()=>{});else sound('tool')}drawSoundButton()}
function drawSoundButton(){const b=$('b-sound');b.setAttribute('aria-pressed',!muted);b.title=muted?'Sound is off':'Sound is on'}
// The clock ticks once a second near the end.
let lastTick=0;
function clockTick(left){const s=Math.ceil(left/1000);if(s!==lastTick&&s>0&&s<=5)sound('tick');lastTick=s}

/* ---- What just happened ---- */
let was=null;
const look=()=>({phase:S.phase,i:S.i,total:total(),turns:S.locks[S.i].ans.length,used:Object.keys(S.used).length});
function moment(a,b,status){
  if(a.phase!=='answer'&&b.phase==='answer'&&(a.i!==b.i||!b.turns))return'deal';
  if(a.phase!==b.phase){
    if(b.phase==='decide')return'turn';
    if(b.phase==='alarm')return'alarm';
    if(b.phase==='jam')return'miss';
    if(b.phase==='end')return'end';
    if(b.phase==='resolved'){
      if(status==='won'||status==='key')return b.turns>a.turns?'turnopen':'open';
      if(status==='alarm')return a.phase==='alarm'?'':'alarm';
      return a.phase==='jam'?'':'miss'}}
  return b.used>a.used?'tool':''}
function polish(){
  const now=look(),l=S.locks[S.i],first=!was,what=first?'':moment(was,now,l.status);
  $('b-help').disabled=S.phase==='answer'; // The clock is running, and help must not hide it or pause it.
  spinDial();
  const cracked=S.phase==='resolved'&&(l.status==='won'||l.status==='key');
  if(cracked)openDoor(what==='turnopen'?.7:0);
  if(!first)countLoot(was.total,now.total,what==='turnopen'?900:200);
  if(what==='deal'){sound('deal');replay($('card'),'deal')}
  if(what==='turn'||what==='turnopen'){sound('turn',LOCKS[S.i].tier(l.ans[l.ans.length-1]));
    const row=document.querySelectorAll('.ladder li')[l.ans.length-1];if(row)row.classList.add('fresh')}
  if(what==='open'||what==='turnopen')setTimeout(()=>{sound('open');coinsToLoot(l.pay)},what==='turnopen'?700:0);
  if(what==='alarm'){sound('alarm');siren()}
  if(what==='miss'||what==='tool'||(what==='end'&&now.total))sound(what);
  if(what==='end'&&now.total)coinRain();
  if(what&&S.phase==='resolved')$('pips').children[S.i].classList.add('pop');
  was=now}

/* ---- Animations ---- */
function replay(el,cls){el.classList.remove(cls);void el.offsetWidth;el.classList.add(cls);el.addEventListener('animationend',()=>el.classList.remove(cls),{once:true})}
// Each redraw makes a new dial, so start it where the old one stood and let it turn from there.
const stood={};
function spinDial(){for(const id of['knob','needle']){const el=$(id);if(!el)continue;
  const to=el.style.transform,from=stood[id];stood[id]=to;
  if(from&&from!==to){el.style.transition='none';el.style.transform=from;el.getBoundingClientRect();el.style.transition='';el.style.transform=to}}}
const HOARD='<svg class="hoard" viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="95" fill="var(--ink)"/><circle cx="100" cy="100" r="80" fill="#3a2a10"/>'
  +[[62,128],[104,128],[83,106],[125,106],[104,84]].map(([x,y])=>'<path d="M'+x+' '+(y+20)+'l7-20h26l7 20z" fill="var(--loot)" stroke="var(--ink)" stroke-width="4" stroke-linejoin="round"/>').join('')+'</svg>';
function openDoor(wait){const d=document.querySelector('.dial');if(!d)return;
  d.firstElementChild.classList.add('door');d.insertAdjacentHTML('afterbegin',HOARD);d.style.setProperty('--wait',wait+'s');d.classList.add('open')}
let counting=0;
function countLoot(from,to,delay){if(from===to)return;cancelAnimationFrame(counting);if(calm()||document.hidden||to<from)return;
  const el=$('total'),t0=performance.now()+delay;el.textContent=money(from);
  const step=t=>{const p=Math.min(1,Math.max(0,(t-t0)/700));el.textContent=money(p<1?Math.round((from+(to-from)*p)/500)*500:to);if(p<1)counting=requestAnimationFrame(step)};
  counting=requestAnimationFrame(step)}
function layer(ms){const d=document.createElement('div');d.className='fx';d.setAttribute('aria-hidden','true');document.body.append(d);setTimeout(()=>d.remove(),ms);return d}
function siren(){if(!calm())layer(1300).innerHTML='<div class="siren"></div>'}
function coin(box,frames,opts){const c=document.createElement('span');c.className='coin';c.textContent='$';box.append(c);c.animate(frames,{fill:'both',...opts})}
function coinsToLoot(pay){const d=document.querySelector('.dial');if(calm()||!d||!pay)return;
  const a=d.getBoundingClientRect(),b=$('total').getBoundingClientRect(),n=Math.min(16,4+Math.round(pay/12500)),box=layer(1600);
  const x=a.left+a.width/2-11,y=a.top+a.height/2-11,tx=b.right-40,ty=b.top+b.height/2-11;
  for(let i=0;i<n;i++){const mx=x+(Math.random()-.5)*160,my=y-40-Math.random()*70;
    coin(box,[{transform:`translate(${x}px,${y}px) scale(.4)`},{transform:`translate(${mx}px,${my}px) rotate(180deg)`,offset:.4,easing:'ease-in'},{transform:`translate(${tx}px,${ty}px) rotate(360deg) scale(.6)`,opacity:1,offset:.98},{transform:`translate(${tx}px,${ty}px) scale(.6)`,opacity:0}],{duration:800,delay:i*35,easing:'ease-out'})}}
function coinRain(){if(calm())return;const box=layer(3600);
  for(let i=0;i<36;i++){const x=Math.random()*innerWidth;
    coin(box,[{transform:`translate(${x}px,-40px)`},{transform:`translate(${x+(Math.random()-.5)*80}px,${innerHeight+40}px) rotate(${360+Math.random()*540}deg)`}],{duration:1400+Math.random()*900,delay:Math.random()*1100,easing:'cubic-bezier(.4,0,.9,.7)'})}}

/* ---- How to play ---- */
const chip=t=>'<span class="chip t'+t+'">'+TIERS[t].n+'</span>';
const STEPS=[
  ()=>['Every lock is a question','<span class="ask">Name a pizza topping</span><span class="typed">Mushroom</span><div class="timer"><i style="width:70%"></i></div>',
    'Type one answer that fits before the '+SECS+' seconds run out. A vault has seven locks, and a new vault opens every day.'],
  ()=>['Rarer answers pay more','<ol class="ladder">'+TIERS.map((t,i)=>'<li>'+chip(i)+'<span class="pay">'+money(t.v)+'</span></li>').join('')+'</ol>',
    'Common answers are Tin. The ones almost nobody thinks of are Diamond.'],
  ()=>['Bank it, or turn again','<ol class="ladder">'+[['Pepperoni',0],['Pineapple',2],['Artichoke',4]].map(([n,t],i)=>'<li><span>'+n+'</span><span class="pay">'+money(TIERS[t].v)+' x '+MULT[i+1]+'</span></li>').join('')+'</ol>',
    'After a good answer you can take the loot, or turn the lock again with another one, up to three turns. A rarer answer lifts the whole lock to its value times the turn. A more common one still adds half its value, so it never costs you.'],
  ()=>['Don\'t trip the alarm','<ol class="ladder"><li><span>Pineapple</span>'+chip(2)+'</li><li class="wrong"><span>Shoelace</span><b>Not a topping!</b></li></ol>',
    'An answer that is not on the list, or one you already used, is a miss. Miss, and you keep only half of what the lock held. Miss on your first turn and it pays nothing.']];
// With `then`, finishing or skipping goes straight on to it: the lesson came up because a new player pressed play.
let step=0,after=null;
function openHelp(then){step=0;after=typeof then==='function'?then:null;drawHelp();$('help').showModal()}
function drawHelp(){const d=$('help'),[title,show,text]=STEPS[step](),last=step===STEPS.length-1,canStart=browsing()&&!playedToday();
  d.innerHTML='<div class="step" tabindex="-1" autofocus><p class="eyebrow">How to play, '+(step+1)+' of '+STEPS.length+'</p><h2 id="help-title">'+title+'</h2><div class="show">'+show+'</div><p>'+text+'</p></div>'
    +'<div class="dots" aria-hidden="true">'+STEPS.map((_,i)=>'<i class="'+(i===step?'on':'')+'"></i>').join('')+'</div>'
    +'<div class="row"><button class="plain" type="button" id="h-back">'+(step?'Back':'Skip')+'</button><button class="go" type="button" id="h-next">'+(!last?'Next':after?'Start cracking':canStart?'Start today\'s heist':'Got it')+'</button></div>';
  const finish=()=>{const then=after;d.close();if(then)then()};
  $('h-back').onclick=()=>{if(step){step--;drawHelp()}else finish()};
  $('h-next').onclick=()=>{if(!last){step++;drawHelp()}else if(after)finish();else{d.close();if(canStart)startHeist(todayVault())}};
  if(d.open)d.firstElementChild.focus()}

function initPolish(){
  drawSoundButton();$('b-sound').onclick=()=>setMuted(!muted);$('b-help').onclick=openHelp;
  $('help').addEventListener('close',()=>prefs.set({seenHelp:true}))}
