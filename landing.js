// CrackR landing screen: a short looping cartoon of a safe being cracked, and the button that leads to the menu.
// The cartoon is drawn by the page itself. drawHeist(t) poses everything for one moment, t seconds into the loop, so
// any frame can be drawn on its own. The answers in it teach the game: each is rarer than the last, then the safe opens.
// Its prompt is the tutorial's (polish.js), which is deliberately not in a vault.
const REEL=12, REEL_STILL=8.2, SCENE_W=600;
const REEL_ANSWERS=[['Pepperoni',0],['Pineapple',2],['Artichoke',4]];
const reel={t:0,paused:null,last:0,frame:0};

/* ---- Artwork, in a scene 600 wide with the floor at 462 ---- */
const FLOOR=462, TRIP=254, SPOT=185, KNOB={x:424,y:309};
const limb=(id,w,fill,stripes)=>'<g id="'+id+'" fill="none" stroke-linecap="round"><path stroke="var(--ink)" stroke-width="'+(w+12)+'"/><path stroke="'+fill+'" stroke-width="'+w+'"/>'
  +(stripes?'<path stroke="var(--night)" stroke-width="'+w+'" stroke-linecap="butt" stroke-dasharray="9 11"/>':'')+'</g>';
const bar=(x,y)=>'<path d="M'+x+' '+(y+22)+'l8-22h34l8 22z" fill="var(--loot)" stroke="var(--ink)" stroke-width="5" stroke-linejoin="round"/>';
const sack='<path d="M-14 -62Q-48 -44 -44 -14Q-42 0 -24 0H24Q42 0 44 -14Q48 -44 14 -62Z" fill="#c9965b" stroke="var(--ink)" stroke-width="7" stroke-linejoin="round"/><path d="M-14 -62L-22 -78Q0 -70 22 -78L14 -62Z" fill="#c9965b" stroke="var(--ink)" stroke-width="7" stroke-linejoin="round"/><path d="M-15 -62H15" stroke="var(--alarm)" stroke-width="8" stroke-linecap="round"/><text y="-17" font-size="36" text-anchor="middle" fill="var(--ink)">$</text>';
/* ---- The bank around the safe. It carries on past both edges, so any width of screen is filled. ---- */
const VIEW='0 -60 600 560';
const column=x=>'<g transform="translate('+x+')"><rect x="-32" y="20" width="64" height="420" fill="#4a52a3" stroke="var(--ink)" stroke-width="6"/><path d="M-14 44V418M2 44V418M18 44V418" stroke="#363d85" stroke-width="6" stroke-linecap="round"/><path d="M-24 44V418" stroke="#6a73c4" stroke-width="5" stroke-linecap="round"/>'
  +'<path d="M-46 -4H46L34 26H-34Z M-34 414H34L46 442V462H-46V442Z" fill="#5a63b8" stroke="var(--ink)" stroke-width="6" stroke-linejoin="round"/></g>';
const teller=(x,n)=>'<g transform="translate('+x+')"><path d="M-92 330V150A92 92 0 0 1 92 150V330Z" fill="#141743" stroke="var(--ink)" stroke-width="7"/><path d="M-62 326V92M-31 326V66M0 326V58M31 326V66M62 326V92" stroke="#c9973a" stroke-width="7"/><path d="M-92 330V150A92 92 0 0 1 92 150V330Z" fill="none" stroke="#c9973a" stroke-width="6"/>'
  +'<rect x="-66" y="176" width="132" height="40" rx="9" fill="var(--paper-2)" stroke="var(--ink)" stroke-width="6"/><text y="205" font-size="24" text-anchor="middle" fill="var(--ink)">TELLER '+n+'</text></g>';
const sideBay=(x,n)=>'<g transform="translate('+x+')">'+teller(-160,n)+teller(140,n+1)
  +'<rect x="-330" y="326" width="640" height="26" rx="6" fill="#a8703f" stroke="var(--ink)" stroke-width="6"/><rect x="-316" y="352" width="612" height="110" fill="#74452a" stroke="var(--ink)" stroke-width="6"/><path d="M-290 374H-170V440H-290ZM-140 374H-20V440H-140ZM10 374H130V440H10ZM160 374H280V440H160Z" fill="none" stroke="#5a331f" stroke-width="7"/></g>';
const rays=[30,60,90,120,150].map(a=>'M300 -84L'+(300+250*Math.cos(a*Math.PI/180)).toFixed()+' '+(-84-250*Math.sin(a*Math.PI/180)).toFixed()).join('');
const HALL='<svg class="l-layer" viewBox="'+VIEW+'" aria-hidden="true"><defs>'
  +'<pattern id="l-boxes" x="-68" y="6" width="54" height="42" patternUnits="userSpaceOnUse"><rect width="54" height="42" fill="#1d2158"/><rect x="3" y="3" width="48" height="36" rx="5" fill="#343b86"/><path d="M8 8H46" stroke="#4a52a3" stroke-width="3" stroke-linecap="round"/><circle cx="27" cy="24" r="5" fill="#1d2158"/><path d="M27 24V31" stroke="#1d2158" stroke-width="4" stroke-linecap="round"/></pattern>'
  +'<pattern id="l-tiles" x="0" y="462" width="120" height="38" patternUnits="userSpaceOnUse"><rect width="120" height="38" fill="#2b306f"/><path d="M0 0H60L40 38H-20ZM120 0H180L160 38H100Z" fill="#3b428c"/></pattern></defs>'
  // Above: a moonlit fanlight window in a dark upper wall, seen on tall screens.
  +'<rect x="-3000" y="-1500" width="6600" height="1500" fill="#1b1e4b"/>'
  +[-790,0,790].map(x=>'<g transform="translate('+x+')"><path d="M50 -84A250 250 0 0 1 550 -84Z" fill="#3a47a0" stroke="var(--ink)" stroke-width="12"/><circle cx="140" cy="-150" r="30" fill="var(--paper)" opacity=".85"/><path d="'+rays+'M190 -84A110 110 0 0 1 410 -84" stroke="var(--ink)" stroke-width="7" fill="none"/></g>').join('')
  +'<rect x="-3000" y="0" width="6600" height="462" fill="#232763"/><rect x="-70" y="0" width="740" height="426" fill="url(#l-boxes)"/><rect x="-70" y="420" width="740" height="42" fill="#4a52a3" stroke="var(--ink)" stroke-width="6"/>'
  +sideBay(-490,1)+sideBay(1090,3)+sideBay(-1280,5)+sideBay(1880,7)+[-1675,-885,-95,695,1485,2275].map(column).join('')
  // The name over the hall.
  +'<rect x="-3000" y="-66" width="6600" height="62" fill="#4a52a3" stroke="var(--ink)" stroke-width="7"/><path d="M-3000 -14H3600" stroke="#6a73c4" stroke-width="9" stroke-dasharray="16 14"/>'
  +[-790,0,790].map(x=>'<text x="'+(300+x)+'" y="-27" font-size="35" letter-spacing="5" text-anchor="middle" fill="var(--loot)" stroke="var(--ink)" stroke-width="7" paint-order="stroke">FIRST BANK OF LOOT</text>').join('')
  +'<rect x="-3000" y="462" width="6600" height="40" fill="url(#l-tiles)"/><path d="M-3000 462H3600M-3000 502H3600" stroke="var(--ink)" stroke-width="7"/><ellipse cx="424" cy="466" rx="176" ry="11" fill="var(--ink)" opacity=".55"/></svg>';
// A laser is a bright core in a soft red glow. Its ends sit in small wall boxes.
const laser=(x1,y1,x2,y2)=>'<path d="M'+x1+' '+y1+'L'+x2+' '+y2+'" stroke="var(--alarm)" stroke-width="15" opacity=".28"/><path d="M'+x1+' '+y1+'L'+x2+' '+y2+'" stroke="var(--alarm)" stroke-width="6"/><path d="M'+x1+' '+y1+'L'+x2+' '+y2+'" stroke="#ffd9d2" stroke-width="2"/>';
const emitter=(x,y)=>'<rect x="'+(x-13)+'" y="'+(y-13)+'" width="26" height="26" rx="6" fill="#8f9bd1" stroke="var(--ink)" stroke-width="5"/><circle class="l-led" cx="'+x+'" cy="'+y+'" r="5"/>';
const WEB=[[8,196,232,440],[246,212,30,440],[-240,30,-40,440],[-60,90,-420,440],[-640,40,-330,440],[-900,60,-1160,440],[-1300,40,-1010,440],[650,120,880,440],[900,40,720,440],[1010,40,1330,440],[1420,70,1140,440],[1560,40,1830,440]];
const camera=(id,x,y)=>'<g transform="translate('+x+' '+y+')"><g id="'+id+'"><path class="l-cone" d="M44 -7L520 -92V92L44 7Z" fill="url(#l-look)"/><rect x="-34" y="-18" width="66" height="36" rx="8" fill="var(--silver)" stroke="var(--ink)" stroke-width="6"/><path d="M-22 -7H14" stroke="#fff" stroke-width="5" stroke-linecap="round"/><path d="M32 -12H46V12H32Z" fill="var(--ink)" stroke="var(--ink)" stroke-width="5" stroke-linejoin="round"/><circle class="l-led" cx="-20" cy="7" r="5"/></g><path d="M0 -40V-4" stroke="var(--ink)" stroke-width="14"/><circle r="8" fill="#8f9bd1" stroke="var(--ink)" stroke-width="5"/></g>';
const SECURITY='<svg class="l-layer" viewBox="'+VIEW+'" aria-hidden="true"><defs><linearGradient id="l-look" gradientUnits="userSpaceOnUse" x1="44" x2="520"><stop stop-color="#ffc93c" stop-opacity=".6"/><stop offset="1" stop-color="#ffc93c" stop-opacity="0"/></linearGradient></defs>'
  +'<g id="l-web" fill="none">'+WEB.map(w=>laser(...w)).join('')+'</g>'+WEB.map(([a,b,c,d])=>emitter(a,b)+emitter(c,d)).join('')+camera('l-cam1',58,34)+camera('l-cam2',790,40)+camera('l-cam3',-300,40)+'</svg>';

const SCENE_BACK='<svg class="l-layer" viewBox="'+VIEW+'" aria-hidden="true">'
  +'<path d="M286 52V126M562 52V126" stroke="var(--ink)" stroke-width="10"/>'
  +'<rect x="284" y="436" width="54" height="26" rx="6" fill="var(--ink)"/><rect x="510" y="436" width="54" height="26" rx="6" fill="var(--ink)"/>'
  +'<rect x="268" y="120" width="312" height="326" rx="26" fill="#6b77b8" stroke="var(--ink)" stroke-width="8"/><path d="M288 134H556" stroke="#a9b4e6" stroke-width="6" stroke-linecap="round"/>'
  +'<rect x="296" y="148" width="256" height="270" rx="14" fill="#3a2a10" stroke="var(--ink)" stroke-width="7"/><rect id="l-glow" x="300" y="152" width="248" height="262" rx="11" fill="var(--loot)"/>'
  +'<g id="l-hoard">'+bar(326,253)+bar(380,253)+bar(353,229)+'<path d="M452 236l16-20h34l16 20-33 39z" fill="var(--diamond)" stroke="var(--ink)" stroke-width="5" stroke-linejoin="round"/><path d="M452 236h66M474 236l11 36 11-36" fill="none" stroke="var(--ink)" stroke-width="4" stroke-linejoin="round"/>'
  +'<path d="M299 278H549" stroke="var(--ink)" stroke-width="9"/><g transform="translate(362 412)">'+sack+'</g><g transform="translate(424 412) scale(.8)">'+sack+'</g>'+bar(468,390)+bar(490,368)+'</g>'
  +'<rect x="262" y="34" width="324" height="62" rx="14" fill="var(--paper)" stroke="var(--ink)" stroke-width="7"/><text x="424" y="75" font-size="30" text-anchor="middle" fill="var(--ink)">Name a pizza topping</text></svg>';
// The front of the door is the same dial as in the game, with a lamp for each answer.
function doorFront(){
  const p=a=>{const r=a*Math.PI/180;return(132+59*Math.sin(r)).toFixed(1)+' '+(165-59*Math.cos(r)).toFixed(1)};
  let arcs='',spokes='';
  for(let k=0;k<5;k++)arcs+='<path d="M'+p(-133+k*54)+'A59 59 0 0 1 '+p(-83+k*54)+'" stroke="'+TCOL[k]+'" stroke-width="11" fill="none" stroke-linecap="round"/>';
  for(let k=0;k<3;k++)spokes+='<rect x="128" y="126" width="8" height="78" rx="4" fill="var(--ink)" transform="rotate('+k*60+' 132 165)"/>';
  return'<svg viewBox="0 0 264 278" aria-hidden="true"><rect x="3" y="3" width="258" height="272" rx="16" fill="#a9b4e6" stroke="var(--ink)" stroke-width="7"/><rect x="17" y="17" width="230" height="244" rx="9" fill="none" stroke="#7f8ac6" stroke-width="5"/>'
    +[0,1,2].map(k=>'<circle id="l-lamp'+k+'" cx="'+(82+k*50)+'" cy="50" r="15" stroke="var(--ink)" stroke-width="6"/>').join('')
    +'<circle cx="132" cy="165" r="74" fill="var(--steel)" stroke="var(--ink)" stroke-width="7"/><circle cx="132" cy="165" r="48" fill="var(--night-2)" stroke="var(--ink)" stroke-width="5"/>'+arcs
    +'<g id="l-knob">'+spokes+'<circle cx="132" cy="165" r="19" fill="var(--loot)" stroke="var(--ink)" stroke-width="6"/></g>'
    +'<path id="l-needle" d="M132 85l10 24h-20z" fill="var(--alarm)" stroke="var(--ink)" stroke-width="5" stroke-linejoin="round"/></svg>'}
const DOOR_BACK='<svg viewBox="0 0 264 278" aria-hidden="true"><rect x="3" y="3" width="258" height="272" rx="16" fill="#6b77b8" stroke="var(--ink)" stroke-width="7"/><rect x="40" y="36" width="184" height="206" rx="10" fill="#8f9bd1" stroke="var(--ink)" stroke-width="6"/><path d="M66 90H198M66 139H198M66 188H198" stroke="var(--ink)" stroke-width="12" stroke-linecap="round"/></svg>';
const SCENE_FRONT='<svg class="l-layer" viewBox="'+VIEW+'" aria-hidden="true">'
  +'<g id="l-trip" fill="none">'+laser(-3000,TRIP,118,TRIP)+'</g>'+emitter(126,TRIP)+'<g id="l-thief"><g id="l-sackback">'+sack+'</g>'+limb('l-arm2',17,'var(--paper)',true)
  +limb('l-leg2',20,'#3d4596')+limb('l-leg1',20,'#3d4596')
  +'<clipPath id="l-torso"><path d="M-43 -66Q-52 -152 -18 -160H22Q52 -152 45 -66Q0 -50 -43 -66Z"/></clipPath><g id="l-body">'
  +'<g clip-path="url(#l-torso)"><rect x="-60" y="-170" width="120" height="120" fill="var(--paper)"/><path d="M-60 -140Q0 -128 60 -140M-60 -115Q0 -103 60 -115M-60 -90Q0 -78 60 -90M-60 -66Q0 -54 60 -66" stroke="var(--night)" stroke-width="12" fill="none"/></g>'
  +'<path d="M-43 -66Q-52 -152 -18 -160H22Q52 -152 45 -66Q0 -50 -43 -66Z" fill="none" stroke="var(--ink)" stroke-width="7"/>'
  +'<g id="l-head"><circle cx="6" cy="-198" r="47" fill="#ffd0a3" stroke="var(--ink)" stroke-width="7"/><path d="M-40 -211Q10 -199 53 -211L52 -184Q10 -174 -40 -186Z" fill="var(--ink)"/>'
  +'<g id="l-eyes"><ellipse cx="17" cy="-196" rx="9" ry="11" fill="#fff"/><ellipse cx="41" cy="-197" rx="8" ry="10" fill="#fff"/><circle cx="20" cy="-195" r="4.5" fill="var(--ink)"/><circle cx="44" cy="-196" r="4.5" fill="var(--ink)"/></g><path id="l-lids" d="M8 -196H26M33 -197H49" stroke="#fff" stroke-width="4" stroke-linecap="round"/>'
  +'<ellipse cx="54" cy="-180" rx="10" ry="8" fill="#ffb98a" stroke="var(--ink)" stroke-width="5"/><path id="l-grin" d="M12 -172Q32 -174 46 -168Q36 -150 22 -156Q14 -160 12 -172Z" fill="#fff" stroke="var(--ink)" stroke-width="5" stroke-linejoin="round"/><path id="l-hush" d="M26 -164Q34 -168 41 -163" fill="none" stroke="var(--ink)" stroke-width="5" stroke-linecap="round"/>'
  +'<path d="M-42 -212Q-42 -256 6 -258Q54 -256 55 -212Q8 -198 -42 -212Z" fill="var(--alarm)" stroke="var(--ink)" stroke-width="7" stroke-linejoin="round"/><path d="M-44 -217Q8 -201 57 -217" fill="none" stroke="var(--ink)" stroke-width="18" stroke-linecap="round"/><path d="M-44 -217Q8 -201 57 -217" fill="none" stroke="#ff8a7f" stroke-width="7" stroke-linecap="round"/>'
  +'<ellipse cx="-14" cy="-186" rx="10" ry="13" fill="#ffd0a3" stroke="var(--ink)" stroke-width="6"/></g></g>'
  +'<g id="l-tube" fill="none" stroke-linecap="round"><path stroke="var(--ink)" stroke-width="13"/><path stroke="var(--go)" stroke-width="5"/><circle r="15" fill="var(--silver)" stroke="var(--ink)" stroke-width="6"/></g>'
  +limb('l-arm1',17,'var(--paper)',true)+'<g fill="var(--loot)" stroke="var(--ink)" stroke-width="6"><circle id="l-hand1" r="15"/><circle id="l-hand2" r="15"/></g></g>'
  +'<g id="l-sack">'+sack+'</g><g id="l-coins">'+'<g><circle r="13" fill="var(--loot)" stroke="var(--ink)" stroke-width="5"/><text y="6" font-size="17" text-anchor="middle" fill="var(--ink)">$</text></g>'.repeat(16)+'</g>'
  +'<g id="l-say"><path d="M34 86H226Q244 86 244 104V160Q244 178 226 178H206L198 202L172 178H34Q16 178 16 160V104Q16 86 34 86Z" fill="#fff" stroke="var(--ink)" stroke-width="7" stroke-linejoin="round"/><text id="l-word" x="130" y="124" font-size="33" text-anchor="middle" fill="var(--ink)"></text>'
  +'<rect id="l-chip" x="75" y="136" width="110" height="30" rx="15" stroke="var(--ink)" stroke-width="4"/><text id="l-tier" x="130" y="158" font-size="20" text-anchor="middle" fill="var(--ink)"></text></g></svg>';

/* ---- One moment of the cartoon ---- */
const part=(t,a,b)=>Math.min(1,Math.max(0,(t-a)/(b-a)));
const ease=p=>p*p*(3-2*p), spring=p=>p<=0?0:p>=1?1:1+Math.pow(2,-9*p)*Math.sin((p*9-.75)*2.1);
const mix=(a,b,p)=>a+(b-a)*p;
function drawHeist(t){
  const stage=$('stage');if(!stage)return;
  const set=(id,k,v)=>$(id).setAttribute(k,v),show=(id,on)=>set(id,'visibility',on?'visible':'hidden');
  const path=(id,d)=>{for(const p of $(id).querySelectorAll('path'))p.setAttribute('d',d)};
  // He comes from beyond the left edge of the screen, however wide that is, and leaves the same way.
  const away=SCENE_W/2-innerWidth/2*SCENE_W/stage.clientWidth-130;
  const came=part(t,0,1.6),gone=part(t,9.9,11.5),walking=(came<1&&t>0)||(gone>0&&gone<1),back=t>=9.6;
  const x=back?mix(SPOT,away,gone*gone*.4+gone*.6):mix(away,SPOT,1-(1-came)*(1-came));
  const stride=t*13,step=walking?Math.sin(stride):0,cheer=part(t,6.9,7.1)*(1-part(t,9.3,9.5));
  const hop=cheer*Math.abs(Math.sin((t-6.9)*7))*26,bob=walking?Math.abs(Math.cos(stride))*7:Math.sin(t*3)*1.5;
  // He creeps in under the laser and stands up once he is past it.
  const crouch=back?0:1-ease(part(t,1.35,1.6));
  set('l-thief','transform','translate('+x.toFixed(1)+' '+(FLOOR-4-hop).toFixed(1)+')'+(back?' scale(-1 1)':crouch?' scale('+(1+crouch*.1).toFixed(3)+' '+(1-crouch*.29).toFixed(3)+')':''));

  // Turning the dial: one turn for each answer, each the other way from the last.
  let turn=0,lit=0,said=-1,grip=0;
  REEL_ANSWERS.forEach((_,k)=>{const at=2+k*1.4,p=ease(part(t,at+.3,at+.95));turn+=(k%2?-1:1)*150*p;grip+=(k%2?-1:1)*p*(1-part(t,at+1,at+1.35));if(t>=at+.95)lit=k+1;if(t>=at&&t<at+1.35)said=k});
  const open=ease(part(t,6.3,7.05))*(1-Math.pow(part(t,10.5,11),2)),shut=t>11;
  if(shut)lit=0;
  set('l-knob','transform','rotate('+(turn*(1-part(t,10.5,11))).toFixed(1)+' 132 165)');
  for(let k=0;k<3;k++)set('l-lamp'+k,'fill',k<lit?TCOL[REEL_ANSWERS[k][1]]:'var(--night)');
  $('l-door').style.transform='perspective(190cqw) rotateY('+(open*104).toFixed(1)+'deg)';
  set('l-glow','opacity',(open*(.7+.12*Math.sin(t*5))).toFixed(2));show('l-hoard',open>0);
  // Cracking the safe shuts the security down. It fades back in for the next round.
  const guard=Math.max(1-part(t,6.5,6.9),part(t,11.4,11.9)),off=ease(1-guard);
  set('l-web','opacity',(guard*(.72+.1*Math.sin(t*Math.PI))).toFixed(2));set('l-trip','opacity',guard.toFixed(2));
  // The cameras sweep back and forth, never quite as far as him, and droop once they lose power.
  const pan=Math.sin(t*Math.PI/3);
  set('l-cam1','transform','rotate('+mix(100+pan*24,52,off).toFixed(1)+')');set('l-cam2','transform','rotate('+mix(125-pan*28,60,off).toFixed(1)+')');set('l-cam3','transform','rotate('+mix(75+pan*30,58,off).toFixed(1)+')');
  $('stage').style.setProperty('--guard',guard.toFixed(2));
  $('l-beam').style.opacity=open.toFixed(2);

  // Arms and legs, measured from the point between his feet.
  const listen=ease(part(t,1.6,1.9))*(1-part(t,6.2,6.45)),hold=1-cheer;
  const a=(180-grip*28)*Math.PI/180;
  const reach=[KNOB.x+66*Math.cos(a)-SPOT,KNOB.y+66*Math.sin(a)-FLOOR+4];
  let h1=[mix(48,reach[0],listen),mix(-92+step*8,reach[1],listen)],h2=[-52,-88-step*8];
  h1=[mix(h1[0],74,cheer),mix(h1[1],-222+Math.sin(t*16)*8,cheer)];h2=[mix(h2[0],-70,cheer),mix(h2[1],-218-Math.sin(t*16)*8,cheer)];
  if(back)h2=[-30,-122];
  const lift=-bob;
  path('l-arm1','M22 '+(-134+lift)+'Q'+(mix(22,h1[0],.5)).toFixed(1)+' '+(mix(-134,h1[1],.5)+26*hold).toFixed(1)+' '+h1[0].toFixed(1)+' '+h1[1].toFixed(1));
  path('l-arm2','M-22 '+(-134+lift)+'Q'+(h2[0]-8).toFixed(1)+' '+(mix(-134,h2[1],.5)).toFixed(1)+' '+h2[0].toFixed(1)+' '+h2[1].toFixed(1));
  set('l-hand1','cx',h1[0]);set('l-hand1','cy',h1[1]);set('l-hand2','cx',h2[0]);set('l-hand2','cy',h2[1]);
  const kick=hop*.5;
  for(const[id,side]of[['l-leg1',1],['l-leg2',-1]]){const s=step*side,fx=side*20+s*26,fy=-8-(walking?Math.max(0,Math.cos(stride)*side)*12:0)+kick*.3;
    path(id,'M'+side*16+' '+(-68+lift)+'L'+fx.toFixed(1)+' '+fy.toFixed(1)+'h15')}
  set('l-body','transform','translate(0 '+lift.toFixed(1)+')');
  set('l-head','transform','rotate('+(listen*7-cheer*8+(walking?step*2:0)).toFixed(1)+' 0 -160)');
  const happy=cheer>.5||back,blink=(t>1.2&&t<1.32)||(t>9.1&&t<9.2)||(said>=0&&t-2-said*1.4>.3&&t-2-said*1.4<.95);
  show('l-eyes',!blink);show('l-lids',blink);show('l-grin',happy);show('l-hush',!happy);
  show('l-tube',listen>.5);
  if(listen>.5){path('l-tube','M-12 '+(-176+lift)+'Q34 -96 78 -118T'+(316-SPOT)+' -196');const c=$('l-tube').lastChild;c.setAttribute('cx',316-SPOT);c.setAttribute('cy',-196)}

  // The sack fills on the floor, then goes over his shoulder.
  const full=part(t,7.7,9.1),size=mix(.62,1.12,full)+(full>0&&full<1?Math.sin(t*22)*.035:0),up=ease(part(t,9.4,9.8));
  show('l-sack',up<1);show('l-sackback',up===1);
  set('l-sack','transform','translate('+(mix(x-108,x+38,up)).toFixed(1)+' '+(FLOOR-4-up*78-Math.sin(up*Math.PI)*70).toFixed(1)+') scale('+size.toFixed(3)+')');
  set('l-sackback','transform','translate(-50 '+(-82+lift).toFixed(1)+') scale(-1.12 1.12)');
  [...$('l-coins').children].forEach((c,k)=>{const p=part(t,7.1+k*.09,7.8+k*.09);c.setAttribute('visibility',p>0&&p<1?'visible':'hidden');
    if(p>0&&p<1){const sx=KNOB.x-60+k*37%120,sy=250+k*53%130,ex=SPOT-108,ey=FLOOR-70;
      c.setAttribute('transform','translate('+mix(sx,ex,p).toFixed(1)+' '+(mix(sy,ey,p)-Math.sin(p*Math.PI)*(150+k*29%70)).toFixed(1)+') rotate('+Math.round(p*-360)+')')}});

  show('l-say',said>=0);
  if(said>=0){const[word,tier]=REEL_ANSWERS[said],s=spring(part(t,2+said*1.4,2.4+said*1.4));
    if($('l-word').textContent!==word){$('l-word').textContent=word;$('l-tier').textContent=TIERS[tier].n;set('l-chip','fill',TCOL[tier])}
    set('l-say','transform','translate(198 202) scale('+Math.max(.01,s).toFixed(3)+') translate(-198 -202)')}}

/* ---- Playing it ---- */
function playReel(now){
  if(!$('stage')||reel.paused){reel.frame=0;return}
  // A hidden tab sends no frames; cap the gap so the cartoon carries on from where it was.
  reel.t=(reel.t+Math.min(.1,(now-reel.last)/1000))%REEL;reel.last=now;
  drawHeist(reel.t);reel.frame=requestAnimationFrame(playReel)}
function startReel(){cancelAnimationFrame(reel.frame);reel.last=performance.now();drawHeist(reel.t);
  if(!reel.paused)reel.frame=requestAnimationFrame(playReel);
  const b=$('b-reel');b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+(reel.paused?'M8 5l11 7-11 7z':'M8 6v12M16 6v12')+'"/></svg>';b.setAttribute('aria-label',b.title=reel.paused?'Play the cartoon':'Pause the cartoon')}
function landingCard(){
  return'<button type="button" id="b-reel"></button>'
    +'<div id="stage" role="img" aria-label="Cartoon: in a bank guarded by lasers and cameras, a masked burglar creeps under a laser and listens at a safe that asks for a pizza topping. Pepperoni, pineapple and artichoke, each rarer than the last, turn the dial, and the safe swings open full of gold.">'
    +HALL+SECURITY+'<div id="l-beam"></div>'+SCENE_BACK+'<div id="l-door"><div>'+doorFront()+'</div><div class="l-inside">'+DOOR_BACK+'</div></div>'+SCENE_FRONT+'</div>'
    +'<div class="l-start"><h2>Name what nobody else would</h2><p>Seven locks a day. The rarer your answer, the bigger the loot.</p><button class="go" id="b-begin">Begin Cracking...</button>'+inviteCard()+'</div>'}
function wireLanding(){
  if(!$('stage'))return;
  // People who ask their device for less motion get a still, and can press play.
  if(reel.paused===null){reel.paused=calm();if(reel.paused)reel.t=REEL_STILL}
  $('b-begin').onclick=openMenu;
  $('b-reel').onclick=()=>{reel.paused=!reel.paused;startReel()};
  startReel()}
addEventListener('resize',()=>{if(reel.paused)drawHeist(reel.t)});
