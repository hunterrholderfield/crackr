// Reorders the answer lists in vaults.js by how often players really give each answer.
//   node tools/rarity.js totals.json           shows what would change
//   node tools/rarity.js totals.json --write   changes vaults.js
// totals.json is the result of `select crackr.answer_totals();`, see "Rarity from real answers" in the README.
const fs=require('fs'),path=require('path'),vm=require('vm');
const ROOT=path.join(__dirname,'..'),VAULT_FILE=path.join(ROOT,'vaults.js');
const TIER=['Tin','Copper','Silver','Gold','Diamond'];

// A list is left alone until this many players have opened it with a good answer.
const MIN_PLAYERS=100;
// How far an answer may drift from the current order. Smaller trusts the order more, larger trusts the counts more.
// In simulated games 0.1 did not make a good list worse with few players, and clearly improved a poor one from about 300.
const DRIFT=0.1;

// Puts a list's positions in their new order, most given first. counts[i] is how many players opened with answer i.
// The current order sets the popularity we expect, falling as 1, 1/2, 1/3... Each answer then moves to the popularity
// that best fits both that and its count, so one or two odd answers to a rare entry barely move it.
function reorder(counts){
  const players=counts.reduce((t,n)=>t+n,0),fall=counts.reduce((t,_,i)=>t+1/(i+1),0);
  // The best fit is where DRIFT*(count-players*e^x) equals x-expected. The left side falls as x grows, so halve the gap.
  const fit=counts.map((n,i)=>{const expected=-Math.log((i+1)*fall);let lo=expected-20,hi=expected+20;
    for(let k=0;k<50;k++){const x=(lo+hi)/2;if(DRIFT*(n-players*Math.exp(x))>x-expected)lo=x;else hi=x}return lo});
  return counts.map((_,i)=>i).sort((a,b)=>fit[b]-fit[a]||a-b)}

// The game's own matching, so that ids here and in the browser can never disagree.
function loadGame(source){
  const html=fs.readFileSync(path.join(ROOT,'index.html'),'utf8'),stats=fs.readFileSync(path.join(ROOT,'stats.js'),'utf8');
  const part=(text,from,to)=>{const a=text.indexOf(from),b=text.indexOf(to,a);if(a<0||b<0)throw new Error('Could not find "'+from+'" in the game');return text.slice(a,b)};
  return vm.runInNewContext(source+'\n'+part(html,'const norm=','const SETS=')+'\n'+part(stats,'const answerId=','\n')+'\n({VAULTS,build,norm,answerId})')}

// Each list with its counts. totals is {promptId:{answerId:players}}.
function tally(game,totals){
  return game.VAULTS.flatMap((v,k)=>v.map(l=>{
    const L=game.build(l),counts=L.names.map(()=>0),ids=new Map();let lost=0;
    // An answer that was renamed still counts while its old name is kept as an alias.
    for(const[key,i]of L.keys)ids.set(game.answerId(key),i);
    for(const[id,n]of Object.entries(totals[game.answerId(l.q)]||{})){const i=ids.get(id);if(i===undefined)lost+=n;else counts[i]+=n}
    return{vault:k+1,l,L,counts,players:counts.reduce((t,n)=>t+n,0),lost}}))}

const LITERAL=/'(?:[^'\\]|\\.)*'/g;
// Rewrites only the order inside each list, so the rest of the file stays as it was.
function rewrite(source,orders){let k=0;
  const out=source.replace(/(\{q:'(?:[^'\\]|\\.)*',(?:team:true,)?a:\[)((?:'(?:[^'\\]|\\.)*',?)+)(\]\})/g,(all,head,list,tail)=>{
    const order=orders[k++],items=list.match(LITERAL);
    if(order&&order.length!==items.length)throw new Error('List '+k+' does not match vaults.js');
    return order?head+order.map(i=>items[i]).join(',')+tail:all});
  if(k!==orders.length)throw new Error('Found '+k+' lists in vaults.js, expected '+orders.length);
  return out}

function main([file,flag]){
  if(!file)throw new Error('Usage: node tools/rarity.js totals.json [--write]');
  const source=fs.readFileSync(VAULT_FILE,'utf8'),rows=tally(loadGame(source),JSON.parse(fs.readFileSync(file,'utf8'))||{});
  const orders=rows.map(({vault,l,L,counts,players,lost})=>{
    if(lost)console.log('Vault '+vault+', '+l.q+': '+lost+' answers match nothing on the list now');
    if(players<MIN_PLAYERS)return null;
    const order=reorder(counts);if(order.every((x,i)=>x===i))return null;
    console.log('\nVault '+vault+', '+l.q+' ('+players+' players)');
    order.forEach((was,now)=>{if(L.tier(was)!==L.tier(now))console.log('  '+L.names[was]+': '+TIER[L.tier(was)]+' to '+TIER[L.tier(now)]+', first answer of '+counts[was])});
    return order});
  console.log('\n'+rows.filter(r=>r.players>=MIN_PLAYERS).length+' of '+rows.length+' lists have '+MIN_PLAYERS+' players or more. '+orders.filter(Boolean).length+' change order.');
  if(flag==='--write'&&orders.some(Boolean)){fs.writeFileSync(VAULT_FILE,rewrite(source,orders));console.log('vaults.js updated.')}}

module.exports={reorder,loadGame,tally,rewrite};
if(require.main===module)try{main(process.argv.slice(2))}catch(e){console.error(e.message);process.exit(1)}
