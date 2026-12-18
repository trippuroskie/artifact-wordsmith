/* Wordsmith stats: the player's name, games, best word, daily results and streak, kept on this device. */
const ME0={nick:'',games:0,cGames:0,cWins:0,high:0,bestWord:'',bestPts:0,streak:0,maxStreak:0,lastDaily:'',dailyScore:0,dailyPct:0,dailyMax:0,dailyMove:null,dailyVer:0,dailyHist:{}};
let me={...ME0,...LS.get('me',{})};
function saveMe(){LS.set('me',me)}
function setNick(v){me.nick=String(v||'').trim().replace(/\s+/g,' ').slice(0,16);saveMe()}
const curStreak=()=>(me.lastDaily===today()||me.lastDaily===yesterday())?me.streak:0;
function renderStats(){
  $('streakN').textContent=curStreak();
  const wr=me.cGames?Math.round(me.cWins/me.cGames*100)+'%':'–';
  const st=[[me.games,'Games played'],[wr,`Win rate vs Claude${me.cGames?` (${me.cWins} of ${me.cGames})`:''}`],[me.high||'–','Best game score'],[me.bestWord||'–',me.bestWord?`Best word, ${me.bestPts} points`:'Best word'],[curStreak(),'Day streak'],[me.maxStreak,'Longest streak']];
  $('stats').innerHTML=st.map(([v,l])=>`<div class="stat"><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join('');
  if(document.activeElement!==$('nick'))$('nick').value=me.nick||'';
}
$('nick').addEventListener('change',()=>setNick($('nick').value));
