/* Wordsmith app: navigation, home, game state, board, Claude opponent, moves, daily board, input, boot. */
/* ---------- tabs & navigation ---------- */
let tab='play',screen='home';
const TITLES={play:'Wordsmith',daily:'Daily',stats:'Stats'};
function showTab(t){tab=t;['play','daily','stats'].forEach(k=>{$('tab-'+k).hidden=k!==t});$('tabbar').querySelectorAll('button').forEach(b=>b.setAttribute('aria-selected',b.dataset.tab===t));scrollTo(0,0);navScroll()}
$('tabbar').onclick=e=>{const b=e.target.closest('[data-tab]');if(b)showTab(b.dataset.tab)};
$('streak').onclick=()=>{if(screen==='game')return;showTab('daily')};
$('rowDaily').onclick=()=>showTab('daily');
function navScroll(){const y=scrollY>30;$('nav').classList.toggle('solid',screen==='game'||y);const t=$('navTitle');if(screen==='home'){t.textContent=TITLES[tab];t.classList.toggle('on',y)}}
addEventListener('scroll',navScroll,{passive:true});

/* ---------- home ---------- */
let diff=LS.get('diff','balanced');
$('diff').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.d===diff));
$('diff').onclick=e=>{const b=e.target.closest('button');if(!b)return;diff=b.dataset.d;LS.set('diff',diff);$('diff').querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x===b))};
function renderHero(){
  const fill={'3,1':'P','3,2':'L','3,3':'A','3,4':'Y','0,2':'W','1,2':'O','2,2':'R','4,2':'D','4,4':'E','5,4':'S','6,4':'T','2,4':'K','1,4':'E','6,5':'O','6,6':'P'};
  let h='';for(let r=0;r<8;r++)for(let c=0;c<8;c++){const i=(r+7)*15+(c+7);const p=S.PREM[i];const l=fill[r+','+c];h+=`<div class="cell ${p}${i===112?' star':''}">${l?tileHTML(l):(p&&i!==112?LAB[p]:'')}</div>`}
  $('heroGrid').innerHTML=h;
}
function renderHome(){
  renderStats();
  const t=today(),n=dayNo(t),d=new Date(),done=me.lastDaily===t;
  $('cal').innerHTML=`<span>${d.toLocaleDateString(undefined,{weekday:'short'})}</span><b>${d.getDate()}</b>`;
  $('dailyTitle').textContent=`Daily board #${n}`;
  $('dailySub').textContent=done?`You scored ${me.dailyScore} of ${me.dailyMax}. A new board arrives tomorrow.`:curStreak()?`Keep your ${curStreak()}-day streak going. One rack, one shot.`:'One rack, one shot. How close can you get to the best play?';
  $('playDaily').textContent=done?'See your result':'Play today';
  $('rowDailyT').textContent=`Daily board #${n}`;$('rowDailyS').textContent=done?`Done: ${me.dailyScore} points`:'Same board for everyone, one shot';
  $('bigStreak').textContent=curStreak();$('bestStreak').textContent=me.maxStreak?`Best: ${me.maxStreak}`:'';
  let w='';for(let k=6;k>=0;k--){const x=new Date();x.setDate(x.getDate()-k);const ds=dstr(x),on=me.dailyHist&&me.dailyHist[ds]!=null;w+=`<div>${x.toLocaleDateString(undefined,{weekday:'narrow'})}<i class="${on?'on':''} ${k===0?'today':''}">${x.getDate()}</i></div>`}
  $('week').innerHTML=w;
  const sv=LS.get('game',null);
  if(sv&&!sv.over&&(sv.mode==='claude'||sv.mode==='local')){$('contWrap').hidden=false;$('contTitle').textContent=sv.mode==='claude'?`vs Claude, ${sv.diff}`:'Pass and play';
    $('contSub').textContent=sv.players.map(p=>`${p.name} ${p.score}`).join(' · ')}else $('contWrap').hidden=true;
}

/* ---------- game state ---------- */
let st=null,tray=[],pending=[],selected=null,cursor=null,hint=null,busy=false,tid=0,previewSeq=0,lastValid=null;
const viewer=()=>{if(!st)return -1;return st.mode==='local'?st.turn:0};
const myTurn=()=>st&&!st.over&&!busy&&st.turn===viewer()&&(st.mode!=='local'||st.reveal)&&!(st.mode==='daily'&&st.done);
function draw(rack,bag){while(rack.length<7&&bag.length)rack.push(bag.pop())}
function newGame(mode,opts={}){
  const bag=S.newBag();
  const players=mode==='claude'?[{name:me.nick||'You',score:0,rack:[]},{name:'Claude',score:0,rack:[],claude:true}]:opts.names.map(n=>({name:n,score:0,rack:[]}));
  players.forEach(p=>draw(p.rack,bag));
  st={mode,diff,board:'.'.repeat(225),bag,players,turn:0,log:[],passes:0,last:[],over:false,hints:3,reveal:mode!=='local',best:{}};
  tray=[];pending=[];cursor=null;openGame();preview();
  if(mode==='claude')say(pickLine('hello'));
}
function gameTitle(){return st.mode==='claude'?`vs Claude · ${st.diff[0].toUpperCase()+st.diff.slice(1)}`:st.mode==='local'?'Pass and play':`Daily #${dayNo(st.date)}`}
function openGame(){screen='game';$('tabs').hidden=true;$('game').hidden=false;$('back').hidden=false;document.body.classList.add('ingame');$('navTitle').textContent=gameTitle();$('navTitle').classList.add('on');scrollTo(0,0);navScroll();buildGrid();setZoom(false,null,false);syncTray(true);render();save()}
function goHome(){
  setZoom(false,null,false);screen='home';hint=null;cursor=null;$('game').hidden=true;$('tabs').hidden=false;$('back').hidden=true;document.body.classList.remove('ingame');save();renderHome();showTab(tab)}
$('back').onclick=goHome;
function save(){if(st&&st.mode!=='daily')LS.set('game',st)}

/* ---------- board rendering ---------- */
const cells=[];
const LAB0={TW:'3W',DW:'2W',TL:'3L',DL:'2L'};
const LAB={TW:'<b class="bl">3W</b>',DW:'<b class="bl">2W</b>',TL:'<b class="bl">3L</b>',DL:'<b class="bl">2L</b>'};
const BINFO={DL:['Double letter','The tile you place here scores 2\u00d7 its points.'],TL:['Triple letter','The tile you place here scores 3\u00d7 its points.'],DW:['Double word','Any word you make through this square scores 2\u00d7.'],TW:['Triple word','Any word you make through this square scores 3\u00d7.']};
let bpopT;function hideBonus(){clearTimeout(bpopT);document.querySelectorAll('.bpop').forEach(x=>x.remove())}
function showBonus(i){
  hideBonus();const k=S.PREM[i];if(!k)return;const star=i===112,[t,d]=BINFO[k];
  const el=document.createElement('div');el.className='bpop';el.dataset.k=k;el.setAttribute('role','status');
  el.innerHTML=`<span class="bpi ${k}">${star?'<svg class="bi" viewBox="0 0 24 24"><path d="M12 2l2.6 7.2H22l-6 4.5 2.3 7.3L12 16.6 5.7 21l2.3-7.3-6-4.5h7.4z"/></svg>':'<b class="bl">'+LAB0[k]+'</b>'}</span><span><b>${star?'Start square \u00b7 '+t:t}</b><small>${star?'The first word must cover this square. '+d:d}</small><small class="fine">Bonuses count only on the turn a tile is placed.</small></span>`;
  document.body.appendChild(el);
  const r=cells[i].getBoundingClientRect(),w=el.offsetWidth,h=el.offsetHeight,vw=innerWidth;
  let x=Math.min(Math.max(8,r.left+r.width/2-w/2),vw-w-8),y=r.top-h-8,below=false;if(y<8){y=r.bottom+8;below=true}
  el.style.left=x+'px';el.style.top=y+'px';el.style.setProperty('--ax',(r.left+r.width/2-x)+'px');el.classList.toggle('below',below);
  bpopT=setTimeout(hideBonus,3200);
}
addEventListener('pointerdown',e=>{if(!e.target.closest('.bpop,#grid'))hideBonus()},true);addEventListener('scroll',hideBonus,true);
const NAMES={TW:'triple word',DW:'double word',TL:'triple letter',DL:'double letter'};
function buildGrid(){
  if(cells.length)return;let h='';
  for(let i=0;i<225;i++){const p=S.PREM[i];h+=`<div class="cell ${p}${i===112?' star':''}" data-i="${i}" role="gridcell" aria-label="${coord(i)}${p?' '+NAMES[p]:''}"></div>`}
  $('grid').innerHTML=h;$('grid').querySelectorAll('.cell').forEach(c=>cells.push(c));
}
function renderBoard(dropIdx=[]){
  const bd=st.board,pm=new Map(pending.map(p=>[p.i,p])),path=cursorPath(),hm=new Map((hint||[]).map(p=>[p.i,p])),bad=lastValid&&lastValid.bad;
  for(let i=0;i<225;i++){
    const c=cells[i],ch=bd[i];let h='';
    if(ch!=='.'){const l=ch.toUpperCase();h=tileHTML(l,ch!==l,(st.last.includes(i)?'last ':'')+(dropIdx.includes(i)?'drop':''))}
    else if(pm.has(i)){const p=pm.get(i),t=tray.find(x=>x.id===p.id);h=tileHTML(t.as||t.l,t.l==='?',`pend ${bad?'bad':''} ${p.fresh?'drop':''}`,`data-tid="${t.id}"`);p.fresh=false}
    else if(hm.has(i)){const p=hm.get(i);h=tileHTML(p.l,p.b,'ghost')}
    else{const p=S.PREM[i];h=p&&i!==112?LAB[p]:''}
    if(c._h!==h){c.innerHTML=h;c._h=h}
    c.classList.toggle('cur',!!(cursor&&cursor.i===i&&!pm.has(i)));c.classList.toggle('full',ch!=='.');
    c.classList.toggle('path',path.has(i));
    if(cursor&&cursor.i===i)c.dataset.arrow=cursor.d==='h'?'→':'↓';
  }
  if(zoomed){followCursor();drawMap()}
}
function occ(i){return st.board[i]!=='.'||pending.some(p=>p.i===i)}
// The empty squares the remaining rack tiles would fill, in the cursor's direction
// The next n empty squares from the cursor in its direction, the cursor's own square first if empty.
// The cursor can sit on a letter already on the board, to start a word from it.
function emptyAhead(n){
  const out=[];if(!cursor)return out;const s=cursor.d==='h'?1:15;let j=cursor.i;
  for(;;){if(!occ(j)){out.push(j);if(out.length>=n)break}const nx=j+s;if((cursor.d==='h'&&nx%15===0)||nx>=225)break;j=nx}
  return out}
const cursorTarget=()=>{const a=emptyAhead(1);return a.length?a[0]:-1};
function cursorPath(){
  if(!cursor||!myTurn())return new Set();
  return new Set(emptyAhead(tray.length-pending.length).filter(j=>j!==cursor.i))}
// On an empty square: across if it touches a letter to its left or right, down if above or below.
// On a letter: the other way from the word it is part of, since the squares along that word are taken.
function autoDir(i,prev){const c=i%15,
  h=(c>0&&occ(i-1))||(c<14&&occ(i+1)),v=(i>=15&&occ(i-15))||(i<210&&occ(i+15));
  if(occ(i))return h&&!v?'v':v&&!h?'h':prev||'h';
  return h&&!v?'h':v&&!h?'v':prev||'h'}
function setDir(d){if(!cursor)return;cursor.d=d;renderBoard();if(!pending.length)preview()}

/* ---------- zoom ---------- */
// On a phone the squares are 20 to 27px, smaller than a fingertip: Apple asks for 44pt tap targets.
// So on a touch screen the first tap on the board zooms it in until squares are 44px, centred on that square.
// The board then scrolls under your finger, keeps the next square in view as tiles go down,
// and zooms back out when the turn ends. The map in the corner shows where you are and zooms out when tapped.
const ZOOM_PX=44,ZOOM_MS=260,MAP_PX=58,bsc=$('bscroll'),touchUI=matchMedia('(pointer: coarse)');
let zoomed=false,zf=1,zoomT=0,mapRaf=0,zoomW=0;
function baseCell(){const w=cells.length?cells[0].offsetWidth:0;return w?w/(zoomed?zf:1):0}
function zoomWanted(){const c=baseCell();return c?Math.min(2.4,ZOOM_PX/c):1}
const canZoom=()=>touchUI.matches&&screen==='game'&&zoomWanted()>=1.25;
function setZoom(on,i,animate=true){
  if(on&&!canZoom())on=false;
  if(!on&&!zoomed)return;
  const g=$('grid'),z0=zoomed?zf:1,x0=bsc.scrollLeft,y0=bsc.scrollTop;
  if(on)zf=zoomWanted();
  zoomed=on;const z1=on?zf:1;
  $('bw').classList.toggle('zoomed',on);$('bw').style.setProperty('--z',z1);
  let x1=0,y1=0;
  if(on&&i!=null){const c=cells[i];x1=c.offsetLeft+c.offsetWidth/2-bsc.clientWidth/2;y1=c.offsetTop+c.offsetHeight/2-bsc.clientHeight/2}
  bsc.scrollLeft=x1;bsc.scrollTop=y1;x1=bsc.scrollLeft;y1=bsc.scrollTop;zoomW=bsc.clientWidth;
  // The board is laid out at its new size at once; a transform makes it start as it looked and ease into place
  clearTimeout(zoomT);g.style.transition='none';
  if(animate&&!RM.matches&&z0!==z1){
    g.style.transformOrigin='0 0';g.style.transform=`translate(${x1-x0}px,${y1-y0}px) scale(${z0/z1})`;
    g.getBoundingClientRect();
    g.style.transition=`transform ${ZOOM_MS}ms cubic-bezier(.2,.8,.2,1)`;g.style.transform='';
    zoomT=setTimeout(()=>{g.style.transition='';g.style.transformOrigin='';drawMap()},ZOOM_MS+40);
  }else{g.style.transform='';g.style.transformOrigin='';g.style.transition=''}
  $('zoomCtl').hidden=!on;placeCtl();drawMap();
}
// The square the next tile goes on, or the cursor's own
function zoomFocus(){const t=cursorTarget();return cells[t>=0?t:cursor.i]}
// Keep that square in view with a square of room around it
function followCursor(){
  if(!zoomed||!cursor)return;
  const c=zoomFocus(),w=c.offsetWidth,l=c.offsetLeft,t=c.offsetTop,W=bsc.clientWidth,H=bsc.clientHeight;
  let x=bsc.scrollLeft,y=bsc.scrollTop;
  if(l-w<x)x=l-w;else if(l+2*w>x+W)x=l+2*w-W;
  if(t-w<y)y=t-w;else if(t+2*w>y+H)y=t+2*w-H;
  if(Math.abs(x-bsc.scrollLeft)>.5||Math.abs(y-bsc.scrollTop)>.5)bsc.scrollTo({left:x,top:y,behavior:RM.matches?'auto':'smooth'});
  placeCtl();
}
// The map sits top right, or top left when the cursor is under it
function placeCtl(){
  if(!zoomed)return;let left=false;
  if(cursor){const c=zoomFocus(),x=c.offsetLeft-bsc.scrollLeft,y=c.offsetTop-bsc.scrollTop,r=MAP_PX+16;left=y<r&&x+c.offsetWidth>bsc.clientWidth-r}
  $('zoomCtl').classList.toggle('left',left);
}
// The whole board in miniature, with the part in view outlined
function drawMap(){
  if(!zoomed||!st)return;cancelAnimationFrame(mapRaf);
  mapRaf=requestAnimationFrame(()=>{
    const cv=$('zoomMap'),d=devicePixelRatio||1,n=Math.round(MAP_PX*d);if(cv.width!==n)cv.width=cv.height=n;
    const g=cv.getContext('2d'),cs=getComputedStyle($('bw')),v=k=>cs.getPropertyValue(k).trim(),s=n/15,pm=new Set(pending.map(p=>p.i));
    const col={TW:v('--tw'),DW:v('--dw'),TL:v('--tl'),DL:v('--dl')},tile=v('--edge'),acc=v('--accent');
    g.fillStyle=v('--board');g.fillRect(0,0,n,n);
    // Bonus squares faint, so the words stand out; tiles in the darker colour of a tile's edge
    for(let i=0;i<225;i++){const t=st.board[i]!=='.'||pm.has(i),k=S.PREM[i];if(!t&&!k)continue;
      g.globalAlpha=t?1:.45;g.fillStyle=st.board[i]!=='.'?tile:pm.has(i)?acc:col[k];g.fillRect((i%15)*s+d*.5,(i/15|0)*s+d*.5,s-d,s-d)}
    g.globalAlpha=1;
    const W=bsc.scrollWidth,H=bsc.scrollHeight,x=bsc.scrollLeft/W*n,y=bsc.scrollTop/H*n,w=bsc.clientWidth/W*n,h=bsc.clientHeight/H*n;
    g.fillStyle='rgba(10,132,255,.16)';g.fillRect(x,y,w,h);g.lineWidth=2*d;g.strokeStyle='#0a84ff';g.strokeRect(x+d,y+d,w-2*d,h-2*d);
  });
}
bsc.addEventListener('scroll',()=>{drawMap();placeCtl()},{passive:true});
$('zoomCtl').onclick=()=>setZoom(false);
addEventListener('resize',()=>{if(zoomed&&bsc.clientWidth!==zoomW)setZoom(false,null,false)});
function syncTray(force){
  const v=viewer();const rack=v>=0&&st.players[v]?st.players[v].rack:[];
  const cur=tray.map(t=>t.l).sort().join(''),want=[...rack].sort().join('');
  if(!force&&cur===want)return;
  const pool=[...tray],nt=[];
  for(const l of rack){const k=pool.findIndex(t=>t.l===l);if(k>=0&&!force)nt.push(pool.splice(k,1)[0]);else nt.push({id:'t'+(tid++),l})}
  tray=nt.map(t=>({...t,as:undefined}));pending=[];selected=null;
}
function renderRack(){
  const free=tray.filter(t=>!pending.some(p=>p.id===t.id));
  let h='';for(let k=0;k<7;k++){const t=free[k];h+=`<div class="slot" data-slot="${k}">${t?tileHTML(t.l,false,selected===t.id?'sel':'',`data-tid="${t.id}" tabindex="0" role="button" aria-label="Tile ${t.l==='?'?'blank':t.l}"`):''}</div>`}
  if(st.mode==='local'&&!st.reveal&&!st.over)h+=`<button class="cover" id="reveal">${esc(st.players[st.turn].name)}\u2019s turn<small>Tap to show your tiles</small></button>`;
  $('rack').innerHTML=h;
  const rv=$('reveal');if(rv)rv.onclick=()=>{st.reveal=true;render();preview()};
}
function render(dropIdx){renderBoard(dropIdx);renderRack();renderSide();renderButtons()}
function renderButtons(){
  const can=myTurn(),daily=st.mode==='daily';
  $('aPlay').disabled=!can||!pending.length;$('playLbl').textContent=daily?'Lock in':'Play';
  $('aSwap').hidden=$('aPass').hidden=daily;
  $('aSwap').disabled=!can||st.bag.length<7;$('aPass').disabled=!can;
  $('aRecall').disabled=!pending.length;
}
/* ---------- tile bag ---------- */
function bagChip(){const n=st.bag.length,cls=n===0?'empty':n<=7?'low':'';
  return `<div class="bagchip ${cls}" id="bagChip" role="status" aria-label="${n?n+' tiles left in the bag':'The bag is empty'}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 8h10l1.6 11.2a1.5 1.5 0 0 1-1.5 1.8H6.9a1.5 1.5 0 0 1-1.5-1.8z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8" fill="none" stroke="currentColor" stroke-width="1.8"/></svg><b>${n}</b><small>${n===0?'empty':'left'}</small></div>`}
function renderSide(){
  const v=viewer();
  if(st.mode==='daily')$('scores').innerHTML=`<div class="pl"><div class="av" style="background:var(--red)"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#fff" stroke-width="2"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16"/></svg></div><div><div class="sc" style="font-size:17px">Daily board #${dayNo(st.date)}</div><div class="nm">${st.done?`You scored ${me.dailyScore} of ${st.max}`:'Find the best play you can. One submission.'}</div></div></div>`;
  else $('scores').innerHTML=st.players.map((p,i)=>`<div class="pl ${i===st.turn&&!st.over?'on':''}">${avatar(p.claude?CLAUDE:COLORS[i],p.name,p.claude?claudeAv:'')}<div><div class="nm">${esc(p.name)}</div><div class="sc">${p.score}</div></div></div>`).join('')+bagChip();
  $('bagN').textContent=st.mode==='daily'?'Your play':`Moves · ${st.bag.length} tiles in the bag`;
  $('log').innerHTML=st.log.slice().reverse().map(e=>`<li><span>${esc(st.players[e.p]?.name||'')}</span><span style="color:var(--label2)">${esc(e.w)}</span><b>${e.pts}</b></li>`).join('')||`<li style="color:var(--label2)">${st.mode==='daily'?'Tip: tap a square, then type to place tiles fast.':'No moves yet. The first word must cover the star.'}</li>`;
  $('chatWrap').hidden=st.mode!=='claude';
}

/* ---------- Claude ---------- */
const LINES={
  hello:['Good luck. I have a soft spot for triple word squares.','Ready when you are. Your tiles first.','Let\u2019s play. Be gentle with the Q.'],
  big:['That one felt good.','Oh, I like that square.','Sorry, not sorry.','I\u2019ll take those points, thank you.'],
  mid:['Steady points.','Setting something up.','A modest move, with plans.','Your turn.'],
  swap:['I\u2019m trading these in. Don\u2019t read into it.','New tiles, new me.'],
  youBig:['Okay, that was impressive.','Wow. Noted.','Well played. I felt that.'],
  win:['Good game! Rematch?','That was close-ish. Again?'],lose:['You got me. Well played.','I demand a rematch.']};
const pickLine=k=>LINES[k][Math.floor(Math.random()*LINES[k].length)];
const CHEV_DN='<span class="more" aria-hidden="true"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M7 10l5 5 5-5"/></svg></span>';
function say(t,thinking){
  const b=$('bubble'),old=b.querySelector('.bub');
  if(!thinking&&t&&st){st.chat=st.chat||[];st.chat.push({t,at:Date.now(),n:st.log.length});if(st.chat.length>60)st.chat.splice(0,st.chat.length-60)}
  const n=st&&st.chat?st.chat.length:0;
  b.innerHTML=`${avatar(CLAUDE,'C',claudeAv)}<div class="bubs">${old?old.outerHTML.replace('class="bub','class="bub out'):''}<div class="bub in">${thinking?'<span class="dots" aria-label="Claude is thinking"><span></span><span></span><span></span></span>':`<span class="tx">${esc(t)}</span>`}</div></div>${n>1?CHEV_DN:''}`;
  setTimeout(()=>{const o=b.querySelector('.bub.out');o&&o.remove()},400);
}
function chatHistory(){
  const list=(st&&st.chat)||[];
  const fmt=ms=>new Date(ms).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});
  let h='<div class="hist">',lastN=-1;
  if(!list.length)h+='<p class="hempty">No messages yet.</p>';
  list.forEach((m,k)=>{
    if(m.n!==lastN&&k){const moves=st.log.slice(lastN<0?0:lastN,m.n);moves.forEach(e=>{h+=`<div class="hmove">${esc(st.players[e.p]?.name||'')} \u00b7 ${esc(e.w)}${e.pts?` \u00b7 ${e.pts}`:''}</div>`})}
    lastN=m.n;
    h+=`<div class="hrow">${avatar(CLAUDE,'C',claudeAv)}<div><div class="hbub">${esc(m.t)}</div><div class="htime">${fmt(m.at)}</div></div></div>`;
  });
  sheet('Claude',h+'</div>');
  const sb=document.querySelector('.sheet');if(sb)sb.scrollTop=sb.scrollHeight;
}
$('bubble').onclick=()=>{if(st&&st.mode==='claude')chatHistory()};
let sampleP=null,sampleOff=false;
const getSample=()=>{if(sampleOff)return Promise.resolve(null);if(!sampleP)sampleP=Promise.resolve(window.claude?.use?.('sample')).catch(()=>null);return sampleP};
function leave(rack){let v=0;const c={};for(const l of rack)c[l]=(c[l]||0)+1;for(const l in c)if(c[l]>1)v-=(c[l]-1)*3;if(c['?'])v+=20*c['?'];if(c.S)v+=7;const vw=rack.filter(l=>'AEIOU'.includes(l)).length,cn=rack.length-vw-(c['?']||0);v-=Math.abs(vw-cn)*1.5;if(c.Q&&!c.U)v-=7;return v}
function leftAfter(rack,pl){const r=[...rack];for(const p of pl){const k=r.indexOf(p.b?'?':p.l);if(k>=0)r.splice(k,1)}return r}
async function claudeTurn(){
  const ci=st.turn,cp=st.players[ci];busy=true;say('',true);renderButtons();
  const t0=Date.now();
  let moves=[];try{moves=await call('gen',{board:st.board,rack:cp.rack,top:300,common:true})}catch{}
  if(!st||st.players[ci]!==cp)return;
  const scored=moves.map(m=>({...m,lv:leave(leftAfter(cp.rack,m.pl))}));
  let cands;
  if(st.diff==='ruthless')cands=scored.slice(0,40).sort((a,b)=>(b.score+b.lv)-(a.score+a.lv)).slice(0,8);
  else if(st.diff==='balanced')cands=scored.slice(0,60).sort((a,b)=>(b.score+b.lv*.5)-(a.score+a.lv*.5)).slice(2,14);
  else{const lo=Math.floor(scored.length*.35),hi=Math.max(lo+8,Math.floor(scored.length*.7));cands=scored.slice(lo,hi).filter((_,i)=>i%Math.max(1,Math.floor((hi-lo)/10))===0).slice(0,10)}
  if(!cands.length)cands=scored.slice(0,8);
  let pick=cands[0],line=null;
  const sample=await getSample();
  if(sample&&cands.length){
    const list=cands.map((m,i)=>`${i}: ${m.word} at ${coord(m.pl[0].i)} ${m.pl.length>1&&m.pl[1].i-m.pl[0].i<15?'across':'down'}, ${m.score} pts, keeps ${leftAfter(cp.rack,m.pl).join('')||'nothing'}${m.words.length>1?', also forms '+m.words.slice(1).join(' '):''}`).join('\n');
    const lastMv=st.log.length?st.log[st.log.length-1]:null;
    const prompt=`You are Claude, playing a friendly crossword tile word game (bonus squares, 7-tile racks) against a human named ${st.players[0].name}. Level: ${st.diff} (casual = relaxed and kind, balanced = competitive, ruthless = maximise winning). Score: you ${cp.score}, them ${st.players[0].score}. Tiles left in bag: ${st.bag.length}. Your rack: ${cp.rack.join(' ').replace(/\?/g,'blank')}.
Their last move: ${lastMv?`${lastMv.w} for ${lastMv.pts}`:'none, you go first'}.
These legal moves were verified by the game engine:
${list}
Pick one, weighing points against the tiles you keep, in keeping with your level. Then write one short, playful table-talk line (max 14 words) about your move or the game. No emoji, no quotes.
Reply as JSON: {"pick": <index>, "say": "<line>"}`;
    try{
      const r=await Promise.race([sample.json(prompt,{modelTier:'quick'}),new Promise((_,j)=>setTimeout(()=>j({code:'timeout'}),15000))]);
      const k=Number(r&&r.pick);if(Number.isInteger(k)&&cands[k])pick=cands[k];
      if(r&&typeof r.say==='string'&&r.say.trim())line=r.say.trim().slice(0,140);
    }catch(e){if(e&&e.code==='not_granted')sampleOff=true}
  }
  await new Promise(r=>setTimeout(r,Math.max(0,900-(Date.now()-t0))));
  if(!st||st.players[ci]!==cp)return;
  busy=false;
  if(pick){const res=S.analyze(st.board.split(''),pick.pl);applyPlay(ci,pick.pl,res);say(line||pickLine(res.score>=30?'big':'mid'))}
  else if(st.bag.length>=7){const out=cp.rack.filter(l=>!'?S'.includes(l));doSwap(ci,out.length?out:cp.rack.slice());say(line||pickLine('swap'))}
  else{doPass(ci);say('I\u2019ve got nothing. Pass.')}
}

/* ---------- applying moves ---------- */
function applyPlay(pi,pl,res){
  const bd=st.board.split(''),p=st.players[pi];
  for(const t of pl){bd[t.i]=t.b?t.l.toLowerCase():t.l;const k=p.rack.indexOf(t.b?'?':t.l);if(k>=0)p.rack.splice(k,1)}
  st.board=bd.join('');p.score+=res.score;draw(p.rack,st.bag);
  const w=res.words[0].w;st.log.push({p:pi,w:w+(res.bingo?' (all 7)':''),pts:res.score});
  if(!st.best[pi]||res.score>st.best[pi].pts)st.best[pi]={w,pts:res.score};
  st.passes=0;st.last=pl.map(t=>t.i);
  const isHuman=!p.claude&&st.mode==='claude';
  if(isHuman&&res.score>me.bestPts){me.bestPts=res.score;me.bestWord=w;saveMe()}
  const mine=!p.claude;
  clack(pl.length);if(res.bingo&&!mine){chime();confetti()}
  if(!p.rack.length&&!st.bag.length)endGame(pi);else nextTurn();
  finishTurn(st.last,cells[pl[0].i],mine?null:res.score);
  if(mine)celebrate(res,pl);
}
function finishTurn(drop,el,pts){
  setZoom(false);pending=[];hint=null;cursor=null;typed.length=0;syncTray(true);render(drop);preview();
  if(el&&pts!=null)popScore('+'+pts,el);
  save();
  if(!st.over&&st.mode==='claude'&&st.players[st.turn].claude)setTimeout(claudeTurn,250);
}
function nextTurn(){st.turn=(st.turn+1)%st.players.length;if(st.mode==='local')st.reveal=false}
function doPass(pi){st.log.push({p:pi,w:'passed',pts:0});st.passes++;afterScoreless()}
function doForfeit(pi){st.log.push({p:pi,w:'lost turn',pts:0});st.passes++;afterScoreless()}
const MAX_BAD=2;let strikes={k:'',n:0};
function turnKey(){return st?st.log.length+':'+st.turn+':'+st.mode:''}
function badUsed(){return strikes.k===turnKey()?strikes.n:0}
function doSwap(pi,letters){const p=st.players[pi];for(const l of letters){const k=p.rack.indexOf(l);if(k>=0)p.rack.splice(k,1)}draw(p.rack,st.bag);st.bag.push(...letters);S.shuffle(st.bag);st.log.push({p:pi,w:`swapped ${letters.length}`,pts:0});st.passes++;afterScoreless()}
function afterScoreless(){clack(1,.7);st.last=[];if(st.passes>=st.players.length*2)endGame(-1);else nextTurn();finishTurn([],null,null)}
function endGame(outIdx){
  st.over=true;let bonus=0;
  st.players.forEach((p,i)=>{const s=p.rack.reduce((a,l)=>a+(l==='?'?0:S.VAL[l]),0);if(i!==outIdx){p.score-=s;bonus+=s}});
  if(outIdx>=0)st.players[outIdx].score+=bonus;
  if(st.mode==='claude')recordStats('claude:'+Date.now());
  setTimeout(showEnd,700);
}
function recordStats(key){
  const v=viewer();if(v<0)return;const done=LS.get('recorded',[]);if(done.includes(key))return;
  me.games++;const mine=st.players[v].score;if(mine>me.high)me.high=mine;
  if(st.mode==='claude'){me.cGames++;if(mine>st.players[1].score)me.cWins++}
  saveMe();LS.set('recorded',[...done.slice(-40),key]);
}
function showEnd(){
  if(!st||!st.over||screen!=='game')return;
  const ps=st.players.map((p,i)=>({...p,i})).sort((a,b)=>b.score-a.score),top=ps[0],v=viewer();
  const tie=ps[1]&&ps[1].score===top.score;
  const title=tie?'It\u2019s a tie':top.claude?'Claude wins':(top.i===v&&st.mode!=='local')?'You win!':`${top.name} wins!`;
  if(st.mode==='claude')say(pickLine(top.claude?'win':'lose'));
  if(!top.claude&&!tie&&(top.i===v||st.mode==='local'))confetti();
  const text=shareGame();
  sheet(title,`<div class="group">${ps.map(p=>`<div class="rowi"><span style="display:flex">${avatar(p.claude?CLAUDE:COLORS[p.i],p.name,p.claude?claudeAv:'')}</span><span class="in"><span class="t">${esc(p.name)}${st.best[p.i]?`<small>Best word ${esc(st.best[p.i].w)}, ${st.best[p.i].pts}</small>`:''}</span><b style="font-size:22px">${p.score}</b></span></div>`).join('')}</div><div class="share" id="shareTxt"></div><button class="btn" id="copyEnd">Copy result</button><button class="btn tinted" id="again">${st.mode==='online'?'Back to home':'Play again'}</button><button class="btn gray" data-close>Look at the board</button>`);
  $('shareTxt').textContent=text;
  $('copyEnd').onclick=e=>copyText(text,e.target);
  $('again').onclick=()=>{closeSheet(true);if(st.mode==='claude')newGame('claude');else if(st.mode==='local')newGame('local',{names:st.players.map(p=>p.name)});else goHome()};
}
function shareGame(){
  const v=viewer(),p=st.players;
  if(st.mode==='claude'){const y=p[0].score,c=p[1].score,b=st.best[0];return `Wordsmith vs Claude (${st.diff})\n${y>c?'\uD83C\uDFC6 I beat Claude':y<c?'Claude beat me':'Tied with Claude'} ${y}\u2013${c}${b?`\nBest word: ${b.w} for ${b.pts}`:''}${curStreak()?`\n\uD83D\uDD25 ${curStreak()}-day daily streak`:''}`}
  const ps=p.map((x,i)=>({...x,i})).sort((a,b)=>b.score-a.score);
  return `Wordsmith table game\n${ps.map((x,k)=>`${['\uD83E\uDD47','\uD83E\uDD48','\uD83E\uDD49','4.'][k]} ${x.name} ${x.score}`).join('\n')}${st.best[v]?`\nMy best word: ${st.best[v].w} for ${st.best[v].pts}`:''}`;
}

/* ---------- pending tiles & preview ---------- */
function placeTile(id,i){
  if(!myTurn()||st.board[i]!=='.')return;
  const ex=pending.find(p=>p.i===i);if(ex&&ex.id!==id){pending=pending.filter(p=>p!==ex);const et=tray.find(x=>x.id===ex.id);if(et&&et.l==='?')et.as=undefined}
  pending=pending.filter(p=>p.id!==id);
  const t=tray.find(x=>x.id===id);if(!t)return;
  const finish=()=>{pending.push({id,i,fresh:true});selected=null;hint=null;clack(1,1.1);render();preview()};
  if(t.l==='?'&&!t.as)askBlank(l=>{t.as=l;finish()});else finish();
}
function recall(id){const p=pending.find(x=>x.id===id);if(!p)return;pending=pending.filter(x=>x!==p);const t=tray.find(x=>x.id===id);if(t&&t.l==='?')t.as=undefined;render();preview()}
function recallAll(){pending=[];typed.length=0;tray.forEach(t=>{if(t.l==='?')t.as=undefined});cursor=null;render();preview()}
function askBlank(cb){
  sheet('Choose a letter',`<p>The blank tile stands for any letter and scores zero.</p><div class="letters">${'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(l=>`<button data-l="${l}" aria-label="${l}">${tileHTML(l,true)}</button>`).join('')}</div>`);
  $('sbody').querySelectorAll('[data-l]').forEach(b=>b.onclick=()=>{closeSheet(true);cb(b.dataset.l)});
}
const plOf=()=>pending.map(p=>{const t=tray.find(x=>x.id===p.id);return{i:p.i,l:t.as||t.l,b:t.l==='?'}});
async function preview(){
  const el=$('preview'),seq=++previewSeq;lastValid=null;
  if(!st||!pending.length){
    const mine=st&&!st.done&&!st.over&&st.reveal!==false&&myTurn();
    if(mine&&cursor&&cursorTarget()>=0){
      // One button: the arrow points the way your tiles will go, and turns when tapped
      let bt=el.querySelector('.dirbtn');
      if(!bt||!el.classList.contains('dirbar')){el.className='preview matcard dirbar';el.innerHTML=`<button class="dirbtn" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h15M13 6l6 6-6 6"/></svg></button>`;bt=el.firstChild}
      bt.classList.toggle('down',cursor.d==='v');bt.setAttribute('aria-label',cursor.d==='h'?'Across. Tap to go down':'Down. Tap to go across')}
    else{el.className='preview matcard tip';el.textContent=mine?'Tap a square, then tap your tiles':''}
    renderButtons();return}
  const res=S.analyze(st.board.split(''),plOf());
  if(!res.ok){el.className='preview matcard err';el.textContent=res.err;renderBoard();renderButtons();return}
  const u=st.mode==='daily'?0:badUsed(),lf=MAX_BAD-u;el.className='preview matcard';el.innerHTML=`<span>${esc(res.words.map(w=>w.w).join(', '))}</span><span class="pts">${res.score}</span>${u?`<span class="tries">${lf} ${lf===1?'try':'tries'} left</span>`:''}`;
  renderBoard();
  renderButtons();
}

/* ---------- actions ---------- */
function shake(id){$(id).classList.add('shake');setTimeout(()=>$(id).classList.remove('shake'),600)}
async function play(){
  if(!myTurn()||!pending.length)return;
  const pl=plOf(),res=S.analyze(st.board.split(''),pl);
  if(!res.ok){toast(res.err);shake('rack');return}
  const ok=await call('check',{words:res.words.map(w=>w.w)});
  const bad=res.words.filter((w,k)=>!ok[k]).map(w=>w.w);
  if(bad.length){lastValid={bad:true};renderBoard();shake('grid');const el=$('preview'),list=bad.join(', ');
    if(st.mode==='daily'){el.className='preview matcard err';el.textContent=`Not in the word list: ${list}`;toast(`Not in the word list: ${list}`);return}
    const n=badUsed()+1;strikes={k:turnKey(),n};
    if(n>=MAX_BAD){el.className='preview matcard err';el.textContent=`Not in the word list: ${list}`;busy=true;
      toast(`${list} isn\u2019t in the word list. That\u2019s ${MAX_BAD} bad words, so you lose this turn.`,3600);
      setTimeout(()=>{busy=false;if(!myTurn())return;pending=[];typed.length=0;tray.forEach(t=>{if(t.l==='?')t.as=undefined});cursor=null;lastValid=null;doForfeit(st.turn)},1100);return}
    const left=MAX_BAD-n;el.className='preview matcard err';el.textContent=`Not in the word list: ${list} \u00b7 ${left} ${left===1?'try':'tries'} left`;
    toast(`${list} isn\u2019t in the word list. ${left===1?'One more bad word':left+' more bad words'} and you lose your turn.`,3200);return}
  if(st.mode==='daily')return confirmDaily(pl,res);
  if(st.mode==='claude'&&res.score>=40)setTimeout(()=>say(pickLine('youBig')),300);
  applyPlay(st.turn,pl,res);
}
$('aPlay').onclick=play;
$('aRecall').onclick=recallAll;
$('aShuffle').onclick=()=>{const free=tray.filter(t=>!pending.some(p=>p.id===t.id)),placed=tray.filter(t=>pending.some(p=>p.id===t.id));tray=[...S.shuffle(free),...placed];clack(3,.9);renderRack()};
$('aPass').onclick=()=>{if(!myTurn())return;alertBox('Pass this turn?',`You score nothing. ${st.players.length*2} scoreless turns in a row end the game.`,[{t:'Cancel'},{t:'Pass',fn:()=>{recallAll();doPass(st.turn)}}])};
$('aSwap').onclick=()=>{
  if(!myTurn())return;recallAll();const sel=new Set();
  sheet('Swap tiles',`<p>Pick tiles to put back in the bag. You\u2019ll skip this turn.</p><div class="letters" id="swapT"></div><div style="height:14px"></div><button class="btn" id="okSwap">Swap</button>`);
  const drawSw=()=>{$('swapT').innerHTML=tray.map(t=>`<button data-id="${t.id}" aria-pressed="${sel.has(t.id)}" aria-label="${t.l==='?'?'blank':t.l}">${tileHTML(t.l,false,sel.has(t.id)?'sel':'')}</button>`).join('');$('okSwap').disabled=!sel.size;$('okSwap').textContent=sel.size?`Swap ${sel.size} tile${sel.size>1?'s':''}`:'Choose tiles'};
  $('swapT').onclick=e=>{const b=e.target.closest('[data-id]');if(!b)return;sel.has(b.dataset.id)?sel.delete(b.dataset.id):sel.add(b.dataset.id);drawSw()};
  $('okSwap').onclick=()=>{const ls=tray.filter(t=>sel.has(t.id)).map(t=>t.l);closeSheet(true);doSwap(st.turn,ls)};drawSw();
};

/* ---------- daily ---------- */
const DVER=2;
async function openDaily(){
  const t=today();toast('Setting up today\u2019s board…',1500);
  let d;try{d=await call('daily',{seed:hash('tilewright-'+t)})}catch{}
  if(!d){toast('Could not build today\u2019s board');return}
  st={mode:'daily',date:t,board:d.board,bag:[],players:[{name:me.nick||'You',score:0,rack:d.rack.slice()}],turn:0,log:[],passes:0,last:[],over:false,hints:0,reveal:true,best:{},max:d.best.score,bestMove:d.best,done:me.lastDaily===t};
  if(st.done&&me.dailyVer===DVER&&me.dailyMove){const bd=st.board.split('');for(const p of me.dailyMove)if(bd[p.i]==='.')bd[p.i]=p.b?p.l.toLowerCase():p.l;st.board=bd.join('');st.last=me.dailyMove.map(p=>p.i);st.log=[{p:0,w:'your play',pts:me.dailyScore}]}
  tray=[];pending=[];openGame();preview();
  if(st.done)setTimeout(showDaily,300);
}
function confirmDaily(pl,res){
  alertBox(`Lock in ${res.words[0].w}?`,`This play scores ${res.score} points. You get one submission per day.`,[{t:'Keep looking'},{t:'Lock it in',fn:()=>{
    const t=st.date;if(me.lastDaily===t)return;
    me.streak=(me.lastDaily===yesterday())?me.streak+1:1;me.maxStreak=Math.max(me.maxStreak,me.streak);
    me.lastDaily=t;me.dailyScore=res.score;me.dailyMax=st.max;me.dailyPct=Math.min(100,Math.round(res.score/st.max*100));me.dailyMove=pl;me.dailyVer=DVER;
    me.dailyHist={...me.dailyHist,[t]:res.score};const ks=Object.keys(me.dailyHist).sort();while(ks.length>60)delete me.dailyHist[ks.shift()];
    saveMe();
    const bd=st.board.split('');for(const p of pl)bd[p.i]=p.b?p.l.toLowerCase():p.l;st.board=bd.join('');st.last=pl.map(p=>p.i);st.done=true;st.players[0].score=res.score;st.log=[{p:0,w:res.words[0].w,pts:res.score}];
    setZoom(false);pending=[];syncTray(true);render(st.last);preview();clack(pl.length);celebrate(res,pl);
    if(res.score>=st.max){chime();confetti()}
    renderStats();setTimeout(showDaily,1700);
  }}]);
}
const squares=pct=>{const full=Math.floor(pct/20),half=pct%20>=10&&full<5?1:0;return '\uD83D\uDFE9'.repeat(full)+'\uD83D\uDFE8'.repeat(half)+'\u2B1C'.repeat(5-full-half)};
function dailyShare(){const pct=Math.min(100,Math.round(me.dailyScore/me.dailyMax*100));return `Wordsmith Daily #${dayNo(me.lastDaily)}\n${squares(pct)} ${me.dailyScore}/${me.dailyMax} (${pct}%)${pct>=100?' \uD83C\uDFC6':''}${curStreak()?`\n\uD83D\uDD25 ${curStreak()}-day streak`:''}`}
function showDaily(){
  const b=st.bestMove,pct=Math.min(100,Math.round(me.dailyScore/me.dailyMax*100));
  const verdict=me.dailyScore>b.score?'You beat the best common-word play!':pct>=100?'Perfect. You found the top play.':pct>=80?'Superb. Nearly the best play.':pct>=55?'Solid play.':pct>=30?'Not bad. The board had more in it.':'Tough rack. Tomorrow\u2019s yours.';
  const txt=dailyShare();
  sheet(`Daily #${dayNo(me.lastDaily)}`,`<h3 style="font-size:22px;margin-bottom:4px">${esc(verdict)}</h3><p>You scored <b style="color:var(--label)">${me.dailyScore}</b> of a possible ${me.dailyMax}. The top play was ${esc(b.word)} at ${coord(b.pl[0].i)}.</p><div class="meter"><div style="width:${pct}%"></div></div><div class="share" id="shareTxt"></div><button class="btn" id="copyD">Copy result</button><button class="btn tinted" id="showBest">Show the top play</button>`);
  $('shareTxt').textContent=txt;$('copyD').onclick=e=>copyText(txt,e.target);
  $('showBest').onclick=()=>{closeSheet(true);setZoom(false);hint=b.pl.filter(p=>st.board[p.i]==='.');renderBoard();toast(`${b.word}: ${b.score} points`,3500)};
}

/* ---------- setup sheets ---------- */
$('playLocal').onclick=()=>{
  let n=2;const def=[me.nick||'Player 1','Player 2','Player 3','Player 4'];
  sheet('Pass and play',`<div class="seg" id="npl"><button data-n="2" aria-pressed="true">2 players</button><button data-n="3" aria-pressed="false">3</button><button data-n="4" aria-pressed="false">4</button></div><div class="group" id="names" style="margin:14px 0"></div><button class="btn" id="goLocal">Start game</button>`);
  const drawN=()=>{$('names').innerHTML=Array.from({length:n},(_,k)=>`<label class="rowi"><span class="ico" style="background:${COLORS[k]}">${k+1}</span><span class="in"><input type="text" id="pn${k}" value="${esc(def[k])}" maxlength="14" style="text-align:left;color:var(--label)" aria-label="Player ${k+1} name"></span></label>`).join('')};
  $('npl').onclick=e=>{const b=e.target.closest('button');if(!b)return;for(let k=0;k<4;k++){const el=$('pn'+k);if(el)def[k]=el.value}n=+b.dataset.n;$('npl').querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x===b));drawN()};drawN();
  $('goLocal').onclick=()=>{const names=Array.from({length:n},(_,k)=>$('pn'+k).value.trim()||`Player ${k+1}`);closeSheet(true);newGame('local',{names})};
};
$('playClaude').onclick=()=>newGame('claude');
$('playDaily').onclick=openDaily;
$('contBtn').onclick=()=>{const sv=LS.get('game',null);if(!sv||(sv.mode!=='claude'&&sv.mode!=='local'))return;st=sv;tray=[];pending=[];openGame();preview();if(st.mode==='claude'){say(pickLine('mid'));if(st.players[st.turn].claude&&!st.over)setTimeout(claudeTurn,400)}};
$('shareStats').onclick=e=>copyText(`My Wordsmith stats\n\uD83D\uDD25 ${curStreak()}-day streak (best ${me.maxStreak})\n\uD83C\uDFC6 ${me.cWins} wins vs Claude in ${me.cGames} games\n\u2B50 Best game ${me.high}${me.bestWord?` · best word ${me.bestWord} (${me.bestPts})`:''}`,e.target);


/* ---------- pointer: drag, tap, keyboard ---------- */
let drag=null;const typed=[];
document.addEventListener('pointerdown',e=>{
  if(screen!=='game'||e.button>0||isOpen())return;
  const t=e.target.closest('#rack [data-tid], #grid [data-tid]');if(!t)return;
  if(!myTurn()&&!t.closest('#rack'))return;
  drag={id:t.dataset.tid,x:e.clientX,y:e.clientY,el:t,moved:false,clone:null,fromBoard:!!t.closest('#grid')};e.preventDefault();
});
document.addEventListener('pointermove',e=>{
  if(!drag)return;
  if(!drag.moved&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6)return;
  if(!drag.moved){drag.moved=true;const r=drag.el.getBoundingClientRect(),w=Math.max(r.width,44);const c=drag.el.cloneNode(true);c.classList.add('dragclone');c.classList.remove('sel','pend','drop');c.style.width=w+'px';c.style.setProperty('--cell',w+'px');document.body.appendChild(c);drag.clone=c;drag.el.classList.add('dragging')}
  drag.clone.style.left=e.clientX+'px';drag.clone.style.top=e.clientY+'px';
  if(zoomed){const r=bsc.getBoundingClientRect(),x=e.clientX,y=e.clientY,m=30;
    if(x>r.left&&x<r.right&&y>r.top&&y<r.bottom)bsc.scrollBy(x<r.left+m?-8:x>r.right-m?8:0,y<r.top+m?-8:y>r.bottom-m?8:0)}
  document.querySelectorAll('.cell.over').forEach(x=>x.classList.remove('over'));
  const u=document.elementFromPoint(e.clientX,e.clientY),c=u&&u.closest('#grid .cell');if(c&&myTurn())c.classList.add('over');
});
document.addEventListener('pointerup',e=>{
  if(!drag)return;const d=drag;drag=null;
  document.querySelectorAll('.cell.over').forEach(x=>x.classList.remove('over'));
  if(d.clone)d.clone.remove();d.el.classList.remove('dragging');
  if(!d.moved){tapTile(d.id,d.fromBoard);return}
  const u=document.elementFromPoint(e.clientX,e.clientY),cell=u&&u.closest('#grid .cell[data-i]'),rk=u&&u.closest('#rack');
  if(cell&&myTurn()){placeTile(d.id,+cell.dataset.i);return}
  if(rk){
    if(d.fromBoard){recall(d.id);return}
    const sl=u.closest('[data-slot]'),free=tray.filter(t=>!pending.some(p=>p.id===t.id));
    const from=free.findIndex(t=>t.id===d.id);const to=Math.min(sl?+sl.dataset.slot:free.length-1,free.length-1);
    if(from>=0){const [m]=free.splice(from,1);free.splice(to,0,m);tray=[...free,...tray.filter(t=>pending.some(p=>p.id===t.id))];clack(1,.8);renderRack()}
    return;
  }
  render();
});
document.addEventListener('pointercancel',()=>{if(drag){if(drag.clone)drag.clone.remove();drag.el.classList.remove('dragging');drag=null}});
function tapTile(id,fromBoard){
  if(fromBoard){const p=pending.find(x=>x.id===id);if(p&&cursor)cursor.i=p.i;recall(id);return}
  selected=selected===id?null:id;
  const i=selected&&cursor&&myTurn()?cursorTarget():-1;
  if(i>=0){cursor.i=i;advance();placeTile(id,i);return}
  renderRack();
}
$('grid').addEventListener('click',e=>{
  const c=e.target.closest('.cell');if(!c||e.target.closest('[data-tid]'))return;
  const i=+c.dataset.i,empty=st.board[i]==='.'&&!pending.some(p=>p.i===i);
  // Zoomed out on a touch screen, a tap zooms in on that square and puts the cursor there, but places nothing:
  // at this size a finger can land on the square next door
  const zin=!zoomed&&myTurn()&&canZoom();if(zin)setZoom(true,i);
  if(empty&&S.PREM[i]&&!(selected&&myTurn())){if(zin)setTimeout(()=>{if(zoomed)showBonus(i)},RM.matches?0:ZOOM_MS);else showBonus(i)}else hideBonus();
  if(!myTurn())return;
  if(selected&&st.board[i]==='.'&&!zin){placeTile(selected,i);return}
  if(cursor&&cursor.i===i&&!zin)cursor.d=cursor.d==='h'?'v':'h';else cursor={i,d:autoDir(i,cursor&&cursor.d)};
  renderBoard();if(!pending.length)preview();
});
$('preview').addEventListener('click',e=>{if(e.target.closest('.dirbtn')&&cursor)setDir(cursor.d==='h'?'v':'h')});
function advance(){if(!cursor)return;const s=cursor.d==='h'?1:15;let j=cursor.i;
  for(;;){const nx=j+s;if(cursor.d==='h'&&nx%15===0)return;if(nx>=225)return;j=nx;if(st.board[j]==='.'&&!pending.some(p=>p.i===j))break}cursor.i=j}
document.addEventListener('keydown',e=>{
  if(isOpen()){if(e.key==='Escape')closeSheet();return}
  if(screen!=='game'||e.target.matches('input,textarea'))return;
  const k=e.key;
  if(k==='Enter'&&!e.target.closest('button')){e.preventDefault();play();return}
  if(k==='Escape'){recallAll();return}
  if(k===' '&&!e.target.closest('button,[role=button]')){e.preventDefault();$('aShuffle').click();return}
  if(k==='Backspace'&&typed.length){e.preventDefault();const id=typed.pop(),p=pending.find(x=>x.id===id);if(p){cursor={i:p.i,d:cursor?cursor.d:'h'};recall(id)}return}
  if(/^[a-zA-Z]$/.test(k)&&cursor&&myTurn()){
    const L=k.toUpperCase(),free=tray.filter(t=>!pending.some(p=>p.id===t.id));
    let t=free.find(x=>x.l===L);if(!t){t=free.find(x=>x.l==='?');if(t)t.as=L}
    if(!t){toast(`No ${L} on your rack`,1200);return}
    const i=cursorTarget();if(i<0)return;
    cursor.i=i;typed.push(t.id);advance();placeTile(t.id,i);
  }
});
$('rack').addEventListener('keydown',e=>{const t=e.target.closest('[data-tid]');if(t&&(e.key==='Enter'||e.key===' ')){e.preventDefault();e.stopPropagation();tapTile(t.dataset.tid,false)}});

/* ---------- boot ---------- */
renderHero();renderHome();navScroll();
// Progress saved to the account on another device, or before this browser's copy was cleared
cloudStart(keys=>{
  if(keys.includes('me'))me={...ME0,...LS.get('me',{})};
  if(keys.includes('scene'))setScene(LS.get('scene','walnut'),false);
  if(keys.includes('sound'))soundOn=LS.get('sound',true);
  if(keys.includes('diff')){diff=LS.get('diff','balanced');$('diff').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.d===diff))}
  if(screen==='home'){renderHero();renderHome();renderStats()}
});
const hot=window.claude&&window.claude.hot;
function start(data){
  if(data&&data.screen==='game'&&data.game&&(data.game.mode==='claude'||data.game.mode==='local')){st=data.game;tray=[];pending=[];openGame();preview();if(st.mode==='claude'){say(pickLine('mid'));if(st.players[st.turn].claude&&!st.over)setTimeout(claudeTurn,400)}}
}
try{hot&&hot.snapshot&&hot.snapshot(()=>({screen,game:st&&st.mode!=='daily'?st:null}))}catch{}
if(hot&&hot.ready)hot.ready(start);else start(hot&&hot.data||{});
