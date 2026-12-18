/* Wordsmith effects: tile sounds, chimes, haptics, confetti, fireworks and score celebrations. */
/* ---------- sound & haptic feel ---------- */
let ac=null,soundOn=LS.get('sound',true);
function clack(n=1,pitch=1){if(!soundOn)return;try{ac=ac||new (window.AudioContext||window.webkitAudioContext)();
  for(let k=0;k<n;k++){const t=ac.currentTime+k*.07,len=.06,buf=ac.createBuffer(1,ac.sampleRate*len,ac.sampleRate),d=buf.getChannelData(0);
    for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/d.length,6);
    const s=ac.createBufferSource();s.buffer=buf;const f=ac.createBiquadFilter();f.type='bandpass';f.frequency.value=1800*pitch;f.Q.value=1.4;const g=ac.createGain();g.gain.value=.9;s.connect(f).connect(g).connect(ac.destination);s.start(t)}}catch{}}
function chime(){if(!soundOn)return;try{ac=ac||new AudioContext();[523,659,784,1047].forEach((fr,k)=>{const o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime+k*.09;o.frequency.value=fr;o.type='triangle';g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.18,t+.02);g.gain.exponentialRampToValueAtTime(.0001,t+.5);o.connect(g).connect(ac.destination);o.start(t);o.stop(t+.55)})}catch{}}


const CEL=[{min:0,label:'Nice',cls:'t1'},{min:15,label:'Great!',cls:'t2'},{min:25,label:'Excellent!',cls:'t3'},{min:40,label:'Spectacular!',cls:'t4'}];
const RM=matchMedia('(prefers-reduced-motion: reduce)');
let fx=null;
function fxCanvas(){if(fx)return fx;const c=document.createElement('canvas');c.className='fx';document.body.appendChild(c);const g=c.getContext('2d');fx={c,g,ps:[],run:false};
  const size=()=>{const d=devicePixelRatio||1;c.width=innerWidth*d;c.height=innerHeight*d;g.setTransform(d,0,0,d,0,0)};size();addEventListener('resize',size);return fx}
const PAL={t1:['#34c759','#ffcc00','#ffffff','#5ac8fa'],t2:['#34c759','#30d158','#ffcc00','#ffffff','#5ac8fa','#ff9500'],t3:['#ff3b30','#ff9500','#ffcc00','#34c759','#007aff','#af52de','#ff2d55'],t4:['#ffd60a','#ffcc00','#fff3b0','#ff9f0a','#ffffff','#e5b80b']};
function spawn(x,y,n,o){const f=fxCanvas();for(let k=0;k<n;k++){const a=(o.dir??-Math.PI/2)+(Math.random()-.5)*(o.spread??Math.PI*2),v=(o.speed??8)*(.45+Math.random()*.75);
  f.ps.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,g:o.g??.28,dr:o.drag??.985,r:Math.random()*6.3,vr:(Math.random()-.5)*.4,w:o.size?o.size*(0.6+Math.random()*.8):5+Math.random()*6,
    sh:o.shape||(['rect','rect','circ','strip'][k%4]),c:o.colors[k%o.colors.length],life:o.life??(90+Math.random()*60),t:0,tw:o.twinkle})}
  if(!f.run){f.run=true;requestAnimationFrame(fxLoop)}}
function fxLoop(){const f=fx,g=f.g;g.clearRect(0,0,innerWidth,innerHeight);
  f.ps=f.ps.filter(p=>p.t<p.life&&p.y<innerHeight+40);
  for(const p of f.ps){p.t++;p.vx*=p.dr;p.vy=p.vy*p.dr+p.g;p.x+=p.vx;p.y+=p.vy;p.r+=p.vr;
    const fade=Math.min(1,(p.life-p.t)/25);g.globalAlpha=p.tw?fade*(.55+.45*Math.sin(p.t*.6)):fade;g.fillStyle=p.c;g.save();g.translate(p.x,p.y);g.rotate(p.r);
    if(p.sh==='circ'){g.beginPath();g.arc(0,0,p.w/2.4,0,7);g.fill()}
    else if(p.sh==='strip'){g.scale(1,Math.cos(p.t*.2+p.r));g.fillRect(-p.w/2,-1.6,p.w*1.4,3.2)}
    else if(p.sh==='spark'){g.beginPath();g.arc(0,0,p.w/3,0,7);g.fill()}
    else if(p.sh==='star'){g.beginPath();for(let j=0;j<10;j++){const rr=j%2?p.w*.22:p.w*.55,aa=j*Math.PI/5;g.lineTo(Math.cos(aa)*rr,Math.sin(aa)*rr)}g.fill()}
    else{g.scale(Math.cos(p.t*.15+p.r),1);g.fillRect(-p.w/2,-p.w*.35,p.w,p.w*.7)}
    g.restore()}
  g.globalAlpha=1;if(f.ps.length)requestAnimationFrame(fxLoop);else{f.run=false;g.clearRect(0,0,innerWidth,innerHeight)}}
function firework(x,y,colors){spawn(x,y,46,{colors,speed:7.5,spread:Math.PI*2,g:.09,drag:.965,shape:'spark',size:6,life:70,twinkle:true});spawn(x,y,10,{colors,speed:3,g:.06,drag:.97,shape:'star',size:12,life:80})}
function celebrate(res,pl){
  const pts=res.score,tier=res.bingo?CEL[3]:[...CEL].reverse().find(t=>pts>=t.min),cls=tier.cls,cols=PAL[cls];
  const rs=pl.map(t=>cells[t.i].getBoundingClientRect()),cx=rs.reduce((a,r)=>a+r.left+r.width/2,0)/rs.length,cy=rs.reduce((a,r)=>a+r.top+r.height/2,0)/rs.length;
  const br=$('grid').getBoundingClientRect(),bx=br.left+br.width/2,by=br.top+br.height*.42;
  const b=document.createElement('div');b.className='cel '+cls;b.setAttribute('role','status');
  b.innerHTML=`<span class="cl">${res.bingo?'Bingo! All 7 tiles':tier.label}</span><span class="cp">+${pts}</span><span class="cw">${esc(res.words[0].w)}</span>`;
  b.style.left=bx+'px';b.style.top=by+'px';document.body.appendChild(b);setTimeout(()=>b.remove(),cls==='t4'?2600:cls==='t3'?2200:1800);
  if(cls!=='t1')clack(2,1.3);if(cls==='t3'||cls==='t4')chime();if(cls==='t4')setTimeout(chime,420);
  if(navigator.vibrate)try{navigator.vibrate(cls==='t4'?[20,40,20,40,30]:cls==='t3'?[20,30,20]:15)}catch{}
  if(RM.matches)return;
  if(cls==='t1'){spawn(cx,cy,26,{colors:cols,speed:6,spread:Math.PI*1.1,size:6})}
  else if(cls==='t2'){spawn(cx,cy,60,{colors:cols,speed:9,spread:Math.PI*1.3});setTimeout(()=>spawn(cx,cy,30,{colors:cols,speed:6,spread:Math.PI*2,shape:'star',size:11}),120)}
  else if(cls==='t3'){spawn(cx,cy,70,{colors:cols,speed:11,spread:Math.PI*1.4});
    spawn(-10,innerHeight*.75,55,{colors:cols,dir:-Math.PI/3,spread:.6,speed:17});spawn(innerWidth+10,innerHeight*.75,55,{colors:cols,dir:-Math.PI*2/3,spread:.6,speed:17})}
  else{$('bw').classList.add('quake');setTimeout(()=>$('bw').classList.remove('quake'),500);
    spawn(cx,cy,80,{colors:cols,speed:12,spread:Math.PI*2,shape:'star',size:12});
    const pts5=[[.2,.25],[.8,.22],[.5,.15],[.3,.45],[.72,.42],[.5,.3]];pts5.forEach(([fx_,fy],k)=>setTimeout(()=>firework(innerWidth*fx_,innerHeight*fy,k%2?PAL.t3:cols),200+k*260));
    for(let k=0;k<4;k++)setTimeout(()=>spawn(Math.random()*innerWidth,-20,40,{colors:[...cols,...PAL.t3],dir:Math.PI/2,spread:1.2,speed:3,g:.12,drag:.99,life:220}),k*300)}
}
function confetti(){const cs=['#ff3b30','#ff9500','#ffcc00','#34c759','#007aff','#af52de'];for(let i=0;i<70;i++){const c=document.createElement('div');c.className='conf';c.style.left=Math.random()*100+'vw';c.style.top='-20px';c.style.background=cs[i%cs.length];c.style.setProperty('--dx',(Math.random()*200-100)+'px');c.style.animationDelay=Math.random()*.5+'s';document.body.appendChild(c);setTimeout(()=>c.remove(),2300)}}
