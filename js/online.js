/* Wordsmith online: identity, cloud stats, access checks, leaderboards and online multiplayer games. */
/* ---------- identity, stats, leaderboard ---------- */
let db=null,uid=LS.get('uid',null);
if(!uid){uid='local-'+Math.random().toString(36).slice(2,10);LS.set('uid',uid)}
const ME0={nick:'',games:0,cGames:0,cWins:0,high:0,bestWord:'',bestPts:0,streak:0,maxStreak:0,lastDaily:'',dailyScore:0,dailyPct:0,dailyMax:0,dailyMove:null,dailyVer:0,dailyHist:{}};
let me={...ME0,...LS.get('me',{})};
let saving=Promise.resolve();
const RUDE_SUB=['fuck','fuk','fck','fvck','phuck','kunt','shit','cunt','nigg','nigr','niga','bitch','whore','slut','penis','vagina','pussy','porn','faggot','retard','kike','wank','twat','jizz','nazi','hitler','kkk','rapist','molest','asshole','dildo','boob','bollock','bastard','motherf','cocksuck','blowjob','handjob','skank','tranny','dyke','paki','wetback','beaner','gook','raghead','towelhead','incest','pedophil','paedo','buttsex','horny','orgasm','sperm','semen','clit','anus'];
const RUDE_WORD=['ass','arse','cock','dick','cum','tit','tits','anal','sex','spic','chink','fag','fags','rape','pedo','homo','coon','piss','hoe','hoes','sexy','prick','wtf','stfu','milf','dilf','thot','kys'];
function rudeName(v){const n=String(v||'').toLowerCase().replace(/[0@4]/g,m=>({'0':'o','@':'a','4':'a'})[m]).replace(/[1!|]/g,'i').replace(/3/g,'e').replace(/[5$]/g,'s').replace(/7/g,'t');
  const flat=n.replace(/[^a-z]/g,'');if(RUDE_SUB.some(w=>flat.includes(w)))return true;
  const toks=n.split(/[^a-z]+/).filter(Boolean);return toks.some(t=>RUDE_WORD.includes(t))||RUDE_WORD.includes(flat)}
const showName=(v,fb='Player')=>v&&!rudeName(v)?v:fb;
function setNick(v,input){v=String(v||'').trim().replace(/\s+/g,' ').slice(0,16);
  if(rudeName(v)){toast('Please pick a different name. Everyone on the leaderboard can see it.',3600);if(input)input.value=me.nick||'';return false}
  me.nick=v;saveMe();return true}
let canWrite=null;
// The store reports a refused write as invalid_argument (there is no permission-denied code). Our bodies are well-formed,
// so unless the platform told us this viewer may write, treat invalid_argument as "no write access" for this visit.
const errCode=e=>(e&&e.code)||'unknown';
const isDenied=e=>(errCode(e)==='invalid_argument'&&canWrite!==true)||errCode(e)==='not_granted'||errCode(e)==='revoked'||/permi|denied|forbid|not allowed|unauthori|403|read.?only/i.test(String((e&&e.message)||''));
async function dbSet(path,data){
  try{return await db.doc(path).set(data)}
  catch(e){if(errCode(e)!=='unavailable'&&errCode(e)!=='unknown')throw e;await new Promise(r=>setTimeout(r,400+Math.random()*600));return db.doc(path).set(data)}
}
const errNote=e=>` (${errCode(e)}${e&&e.message?': '+String(e.message).slice(0,80):''})`;
function noWrite(){canWrite=false;renderAccess()}
function renderAccess(){const off=canWrite===false;
  $('onlineFoot').textContent=off?'Online games need edit access to this page, and yours is view or comment only. Playing Claude, the daily board and pass and play all work.':'Online games and leaderboards need everyone signed in to Claude on this page.';
  $('lbFoot').textContent=off?'Your stats are saved on this device only. Ask the page\u2019s owner for edit access to appear on the leaderboard.':'Your name, scores and streak are visible to everyone who can open this page.';
  ['createOnline','joinOnlineRow'].forEach(id=>$(id).classList.toggle('dim',off))}
function accessAlert(){alertBox('Online play isn\u2019t available',`Your access to this page is view or comment only, so it can\u2019t save shared games. Ask the person who shared it to invite you as an Editor, then reload. You can still play Claude, the daily board and pass and play.`,[{t:'OK'}])}
function saveMe(){LS.set('me',me);if(!db||canWrite===false)return;const data={...me,updated:Date.now()};saving=saving.then(()=>dbSet('players/'+uid,data)).catch(e=>{if(isDenied(e))noWrite();else console.warn('Stats not saved',e)})}
async function initCloud(){
  const c=window.claude;if(!c||!c.use)return;
  try{const user=await c.use('user');if(user&&user.id){const id=await user.id();if(id)uid=id}
    if(user&&user.can){const r=await user.can('data.write');if(r===false)canWrite=false;else if(r===true)canWrite=true}}catch{}
  try{db=await c.use('db')}catch{db=null}
  if(!db)return;
  renderAccess();
  try{const snap=await Promise.race([db.doc('players/'+uid).get(),new Promise((_,j)=>setTimeout(()=>j('t'),10000))]);
    if(snap.exists){const d=snap.data();me={...ME0,...d,dailyHist:{...(d.dailyHist||{})}};LS.set('me',me)}
    else if(me.games||me.lastDaily||me.nick)saveMe();
  }catch{}
  renderHome();loadLB();
  if(pendingJoin&&screen==='home'){joinSheet(pendingJoin);pendingJoin=null}
}
let pendingJoin=null;
const curStreak=()=>(me.lastDaily===today()||me.lastDaily===yesterday())?me.streak:0;
function renderStats(){
  $('streakN').textContent=curStreak();
  const wr=me.cGames?Math.round(me.cWins/me.cGames*100)+'%':'–';
  const st=[[me.games,'Games played'],[wr,`Win rate vs Claude${me.cGames?` (${me.cWins} of ${me.cGames})`:''}`],[me.high||'–','Best game score'],[me.bestWord||'–',me.bestWord?`Best word, ${me.bestPts} points`:'Best word'],[curStreak(),'Day streak'],[me.maxStreak,'Longest streak']];
  $('stats').innerHTML=st.map(([v,l])=>`<div class="stat"><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join('');
  if(document.activeElement!==$('nick'))$('nick').value=me.nick||'';
}
$('nick').addEventListener('change',()=>{if(setNick($('nick').value,$('nick')))loadLB()});
let lbTab='daily';
$('lbTabs').onclick=e=>{const b=e.target.closest('button');if(!b)return;lbTab=b.dataset.t;$('lbTabs').querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x===b));loadLB()};
const lbRow=(i,name,sub,v,mine)=>`<div class="rowi lbrow ${mine?'me':''}"><span class="rank">${i}</span><span class="in"><span class="t">${esc(name)}${sub?`<small>${esc(sub)}</small>`:''}</span><b>${esc(v)}</b></span></div>`;
const lbMsg=t=>`<div class="rowi"><span class="in"><span class="t" style="color:var(--label2)">${esc(t)}</span></span></div>`;
async function fetchLB(kind){
  const snap=await Promise.race([kind==='daily'?db.collection('players').where('lastDaily','==',today()).get():db.collection('players').get(),new Promise((_,j)=>setTimeout(()=>j('t'),10000))]);
  let rows=snap.docs.map(d=>({id:d.id,...d.data()}));
  if(kind==='daily')rows=rows.sort((a,b)=>b.dailyScore-a.dailyScore).map(r=>({...r,v:r.dailyScore,sub:r.dailyMax?Math.min(100,Math.round(r.dailyScore/r.dailyMax*100))+'% of the best play':''}));
  else if(kind==='high')rows=rows.filter(r=>r.high).sort((a,b)=>b.high-a.high).map(r=>({...r,v:r.high,sub:r.bestWord?`Best word ${r.bestWord}`:''}));
  else rows=rows.map(r=>({...r,s:(r.lastDaily===today()||r.lastDaily===yesterday())?r.streak:0})).filter(r=>r.s).sort((a,b)=>b.s-a.s).map(r=>({...r,v:r.s,sub:'days'}));
  return rows.slice(0,10);
}
async function loadLB(){
  const targets=[[$('lb'),lbTab],[$('lbDaily'),'daily']];
  for(const [el,kind] of targets){
    if(!db){el.innerHTML=lbMsg('Leaderboards appear when you\u2019re signed in to Claude.');continue}
    el.innerHTML=lbMsg('Loading…');
    try{const rows=await fetchLB(kind);el.innerHTML=rows.length?rows.map((r,i)=>lbRow(i+1,showName(r.nick),r.sub,r.v,r.id===uid)).join(''):lbMsg(kind==='daily'?'Nobody has played today\u2019s board yet. Be first.':'No scores yet.')}
    catch{el.innerHTML=lbMsg('The leaderboard couldn\u2019t load right now.')}
  }
}


/* ---------- online multiplayer ---------- */
const CODECH='ABCDEFGHJKLMNPQRSTUVWXYZ';
function needDb(then){
  if(!db){alertBox('Sign in needed','Online games need you to be signed in to Claude on this page.',[{t:'OK'}]);return false}
  if(canWrite===false){accessAlert();return false}
  if(!me.nick){sheet('Pick a name',`<p>Friends will see this name in the game.</p><div class="group"><label class="rowi"><span class="in"><span class="t">Name</span><input type="text" id="askNick" maxlength="16" placeholder="Your name"></span></label></div><div style="height:14px"></div><button class="btn" id="okNick">Continue</button>`);
    $('okNick').onclick=()=>{const v=$('askNick').value.trim();if(!v)return;if(!setNick(v,$('askNick')))return;closeSheet(true);renderStats();then&&then()};return false}
  return true;
}
let cleaned=false;
async function cleanupGames(){
  if(cleaned||!db||canWrite===false)return;cleaned=true;
  const cut=Date.now()-21*864e5;
  try{const snap=await db.collection('games').where('created','<',cut).limit(25).get();
    for(const d of snap.docs){const g=d.data()||{};if((g.updated||g.created||0)<cut&&g.code&&g.code!==(st&&st.code))await db.doc('games/'+g.code).delete().catch(()=>{})}
  }catch{}
}
async function createOnline(){
  if(!needDb(createOnline))return;
  const code=Array.from({length:4},()=>CODECH[Math.floor(Math.random()*CODECH.length)]).join('');
  const g={mode:'online',code,status:'lobby',host:uid,players:[{uid,name:me.nick,score:0,rack:[]}],board:'.'.repeat(225),bag:[],turn:0,log:[],passes:0,last:[],over:false,hints:0,best:{},created:Date.now(),updated:Date.now(),v:1};
  try{await dbSet('games/'+code,g)}catch(e){if(isDenied(e)){noWrite();accessAlert()}else alertBox('Could not create the game','Please try again in a moment.'+errNote(e),[{t:'OK'}]);return}
  subscribe(code);cleanupGames();
}
$('createOnline').onclick=createOnline;
function joinSheet(pre=''){
  if(!needDb(()=>joinSheet(pre)))return;
  sheet('Join a game',`<p>Enter the 4-letter code your friend shared.</p><div class="group"><label class="rowi"><span class="in"><span class="t">Code</span><input type="text" id="joinCode" maxlength="4" autocomplete="off" autocapitalize="characters" placeholder="ABCD" value="${esc(pre)}" style="text-transform:uppercase;letter-spacing:.2em;font-weight:600"></span></label></div><div style="height:14px"></div><button class="btn" id="joinGo">Join game</button>`);
  const go=()=>{const c=$('joinCode').value.trim().toUpperCase();if(c.length!==4){toast('Enter the 4-letter code');return}closeSheet(true);joinOnline(c)};
  $('joinGo').onclick=go;$('joinCode').onkeydown=e=>{if(e.key==='Enter')go()};
}
$('joinOnlineRow').onclick=()=>joinSheet();
async function joinOnline(code){
  if(!needDb(()=>joinOnline(code)))return;
  try{
    const snap=await db.doc('games/'+code).get();
    if(!snap.exists){toast('No game with that code');return}
    const g=JSON.parse(JSON.stringify(snap.data()));
    if(!g.players.some(p=>p.uid===uid)){
      if(g.status!=='lobby')toast('That game has already started. You can watch.');
      else if(g.players.length>=4){toast('That game is full');return}
      else{g.players.push({uid,name:me.nick,score:0,rack:[]});g.v=(g.v||0)+1;g.updated=Date.now();await dbSet('games/'+code,g)}
    }
    subscribe(code);
  }catch(e){if(isDenied(e)){noWrite();accessAlert()}else alertBox('Could not join','Check the code and try again.'+errNote(e),[{t:'OK'}])}
}
function subscribe(code){
  if(unsub)unsub();let first=true;
  unsub=db.doc('games/'+code).onSnapshot(s=>{
    if(!s.exists)return;const g=JSON.parse(JSON.stringify(s.data()));
    (g.players||[]).forEach((p,i)=>{p.name=showName(p.name,'Player '+(i+1))});
    if(!first&&st&&st.mode==='online'&&(g.v||0)<(st.v||0))return;
    const prevLast=st&&st.mode==='online'?st.last.join():null,wasOver=st&&st.mode==='online'&&st.over;
    st={...g,mode:'online',best:g.best||{}};
    if(first){first=false;tray=[];pending=[];openGame();try{location.hash='join-'+code}catch{}}
    else{syncTray(false);if(st.turn!==viewer())pending=[];const ch=prevLast!==st.last.join();render(ch?st.last:[]);if(ch&&st.last.length)clack(st.last.length);$('navTitle').textContent=gameTitle()}
    preview();save();
    if(st.over&&!wasOver){recordStats('online:'+st.code);setTimeout(showEnd,600)}
  },e=>toast('Lost connection to the game'+errNote(e)+'. Reopen it from Home.',5000));
}
function pushOnline(){
  if(!st||st.mode!=='online'||!db)return;
  st.v=(st.v||0)+1;
  dbSet('games/'+st.code,{...st,updated:Date.now()}).catch(e=>{if(isDenied(e)){noWrite();accessAlert()}else toast('Your move could not be saved'+errNote(e),5000)});
}
function renderLobby(){
  const el=$('lobby');
  if(!st||st.mode!=='online'){el.hidden=true;return}
  el.hidden=false;
  const host=st.host===uid,invite=`Play Wordsmith with me! Open the Wordsmith page, tap "Join with a code" and enter ${st.code}`;
  if(st.status==='lobby'){
    el.innerHTML=`<h3>Game code</h3><div class="code">${esc(st.code)}</div><p style="color:var(--label2);font-size:15px;margin:4px 0 12px">${st.players.length} of 4 players: ${esc(st.players.map(p=>p.name).join(', '))}. ${host?'Start when everyone has joined.':'Waiting for the host to start.'}</p><button class="btn tinted" id="inv">Copy invite</button>${host?`<div style="height:10px"></div><button class="btn" id="start" ${st.players.length<2?'disabled':''}>Start game</button>`:''}`;
    $('inv').onclick=e=>copyText(invite,e.target);
    if(host)$('start').onclick=()=>{const bag=S.newBag();S.shuffle(st.players);st.players.forEach(p=>{p.rack=[];draw(p.rack,bag)});st.bag=bag;st.status='playing';st.turn=0;pushOnline();syncTray(true);render();preview()};
  }else{
    const w=st.players[st.turn];
    el.innerHTML=`<div style="display:flex;align-items:center;gap:10px"><div style="flex:1"><h3 style="margin:0">Online game ${esc(st.code)}</h3><b>${st.over?'Game over':st.turn===viewer()?'Your turn':esc(w.name)+'\u2019s turn'}</b></div><button class="btn tinted sm" id="inv">Invite</button></div>`;
    $('inv').onclick=e=>copyText(invite,e.target);
  }
}
