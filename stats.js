// CrackR visitor stats: anonymous daily totals of how far players get, shown on stats.html.
// This browser remembers which steps it has already reported for a day, so each is counted once. What it sends is the
// day and the names of the steps, never an id. The server adds one to each total (supabase/migrations).
const SEEN_KEY='crackr.seen';
const seen={get(){try{return JSON.parse(localStorage.getItem(SEEN_KEY))}catch(e){return null}},
  set(v){try{localStorage.setItem(SEEN_KEY,JSON.stringify(v));return true}catch(e){return false}}};
// Only the real site counts. Browsers that ask not to be tracked, automated ones, and any opted out on stats.html do not.
function statsOn(){try{return accountsOn()&&location.hostname==='crackr.io'&&!navigator.webdriver&&!navigator.globalPrivacyControl&&!localStorage.getItem('crackr.nostats')}catch(e){return false}}
function count(day,events){
  if(!statsOn())return;
  const was=seen.get(),done=was?.[day]||[];
  // Someone who played before stats existed has a save, so is not new.
  if(!was&&store.get().heists===undefined)events=[...events,'new'];
  const fresh=events.filter(e=>!done.includes(e));if(!fresh.length)return;
  const keep={[day]:[...done,...fresh]};
  // Yesterday's list still matters to a heist that runs past midnight.
  for(const d in was)if(+d!==day&&+d>=day-1)keep[d]=was[d];
  // Without storage every page load would look like a new visitor, so nothing is sent.
  if(seen.set(keep))rpc('count',{day,events:fresh}).catch(()=>{})}

// Runs after every redraw and works out which steps today's player has reached.
function countPlay(){
  if(S.phase==='intro')return count(dayNo(),['visit']);
  if(!S.scored)return S.phase==='answer'?count(dayNo(),['visit','practice']):undefined;
  count(S.day,['visit','start',...S.locks.filter(l=>l.status).map((_,k)=>'lock'+(k+1))])}
const countShare=()=>count(dayNo(),['visit','share']);

// Which answer players open each lock with, so that rarity can come from real play (tools/rarity.js). Only the first turn
// counts, because later ones must be rarer than the last. The answer is one from the list, never the typed text, and
// it and the prompt are sent as short fingerprints of their names, so the server never holds any wording.
const answerId=s=>{let h=0x811c9dc5;for(const c of norm(s))h=Math.imul(h^c.charCodeAt(0),0x01000193);return(h>>>0).toString(16).padStart(8,'0')};
function countAnswer(L,l){
  // Practice is replayed knowing the list, and the stethoscope gives an answer away.
  if(!statsOn()||!S.scored||l.ans.length!==1||l.hint!==undefined)return;
  rpc('count_answer',{day:S.day,prompt:answerId(L.q),answer:answerId(L.names[l.ans[0]])}).catch(()=>{})}
