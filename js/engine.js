/* Wordsmith engine: rules, scoring, dictionary trie and move generation.
   shared() runs on the page; workerMain() runs inside a Web Worker built from both functions' source.
   Also loads in Node for tests: const {shared,workerMain}=require("./js/engine.js"). */
/* ===== shared rules: used on the page and inside the move-finding worker ===== */
function shared(){
  const N=15,BINGO=40;
  const VAL={A:1,B:3,C:3,D:2,E:1,F:4,G:3,H:4,I:1,J:8,K:5,L:1,M:3,N:1,O:1,P:3,Q:10,R:1,S:1,T:1,U:2,V:5,W:4,X:8,Y:4,Z:10};
  const DIST={A:9,B:2,C:2,D:4,E:12,F:2,G:3,H:3,I:7,J:1,K:1,L:4,M:2,N:6,O:7,P:2,Q:1,R:6,S:5,T:7,U:4,V:2,W:2,X:1,Y:2,Z:1,'?':2};
  const PREM=new Array(225).fill('');
  const Q={DL:[[0,7],[1,2],[4,6],[3,7],[6,6]],TL:[[0,0],[2,6],[5,5]],DW:[[1,5],[3,3],[7,7]],TW:[[0,3]]};
  for(const k in Q)for(const [a,b] of Q[k])for(const [r,c] of [[a,b],[b,a]])for(const [x,y] of [[r,c],[r,14-c],[14-r,c],[14-r,14-c]])PREM[x*15+y]=k;
  function rng(seed){let a=seed>>>0;return()=>{a=a+0x6D2B79F5>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296}}
  function shuffle(a,r=Math.random){for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
  function newBag(r){const b=[];for(const l in DIST)for(let i=0;i<DIST[l];i++)b.push(l);return shuffle(b,r)}
  function analyze(bd,pl){
    if(!pl.length)return{ok:false,err:''};
    const map=new Map();
    for(const p of pl){if(bd[p.i]!=='.'||map.has(p.i))return{ok:false,err:'That square is taken'};map.set(p.i,p)}
    const at=i=>{const p=map.get(i);if(p)return{l:p.l,b:p.b,n:true};const ch=bd[i];return ch==='.'?null:{l:ch.toUpperCase(),b:ch>='a'&&ch<='z',n:false}};
    const rs=new Set(pl.map(p=>p.i/15|0)),cs=new Set(pl.map(p=>p.i%15));
    let dir;
    if(pl.length===1){const i=pl[0].i,c=i%15;dir=((c>0&&bd[i-1]!=='.')||(c<14&&bd[i+1]!=='.'))?'h':'v'}
    else if(rs.size===1)dir='h';else if(cs.size===1)dir='v';else return{ok:false,err:'Keep your tiles in one straight line'};
    const s=dir==='h'?1:15,ix=pl.map(p=>p.i).sort((a,b)=>a-b);
    for(let i=ix[0];i<=ix[ix.length-1];i+=s)if(!at(i))return{ok:false,err:'Fill the gap between your tiles'};
    const word=(i,d)=>{const st=d==='h'?1:15,prev=j=>d==='h'?j%15>0:j>=15,next=j=>d==='h'?j%15<14:j<210;let j=i;while(prev(j)&&at(j-st))j-=st;const cells=[j];while(next(j)&&at(j+st)){j+=st;cells.push(j)}return cells};
    const empty=bd.every(c=>c==='.');
    const words=[],main=word(ix[0],dir);if(main.length>1)words.push(main);
    const od=dir==='h'?'v':'h';
    for(const p of pl){const w=word(p.i,od);if(w.length>1)words.push(w)}
    if(!words.length)return{ok:false,err:empty?'Words need at least two letters':'Connect to the tiles on the board'};
    if(empty){if(!map.has(112))return{ok:false,err:'The first word must cover the centre star'}}
    else if(!words.some(w=>w.some(i=>!map.has(i))))return{ok:false,err:'Connect to the tiles on the board'};
    let total=0;
    const out=words.map(cells=>{let sc=0,wm=1;for(const i of cells){const t=at(i);let v=t.b?0:VAL[t.l];if(t.n){const p=PREM[i];if(p==='DL')v*=2;else if(p==='TL')v*=3;else if(p==='DW')wm*=2;else if(p==='TW')wm*=3}sc+=v}sc*=wm;total+=sc;return{w:cells.map(i=>at(i).l).join(''),score:sc,cells}});
    const bingo=pl.length===7;if(bingo)total+=BINGO;
    return{ok:true,words:out,score:total,bingo,dir};
  }
  return{N,BINGO,VAL,DIST,PREM,rng,shuffle,newBag,analyze};
}

/* ===== worker: dictionary trie + move generator ===== */
function workerMain(S){
  let Lt=new Uint8Array(1<<19),F=new Int32Array(1<<19),Sb=new Int32Array(1<<19),Tm=new Uint8Array(1<<19),n=1;
  function grow(){const m=Lt.length*2,g=(A,C)=>{const x=new C(m);x.set(A);return x};Lt=g(Lt,Uint8Array);F=g(F,Int32Array);Sb=g(Sb,Int32Array);Tm=g(Tm,Uint8Array)}
  function child(node,c){for(let k=F[node];k;k=Sb[k])if(Lt[k]===c)return k;return 0}
  function load(text){
    for(const raw of text.split('\n')){const r0=raw.trim(),cm=r0.length>1&&r0===r0.toUpperCase(),w=r0.toUpperCase();if(w.length<2)continue;let node=0;
      for(let j=0;j<w.length;j++){const c=w.charCodeAt(j)-65;if(c<0||c>25){node=-1;break}let k=child(node,c);if(!k){if(n>=Lt.length)grow();k=n++;Lt[k]=c;Sb[k]=F[node];F[node]=k}node=k}
      if(node>0)Tm[node]|=cm?3:1}
  }
  function isWord(w){let node=0;for(let j=0;j<w.length;j++){node=child(node,w.charCodeAt(j)-65);if(!node)return false}return Tm[node]>0}
  function walk(node,codes){for(const c of codes){node=child(node,c);if(!node)return 0}return node}
  function gen(bstr,rack,limit,need=1){
    const bd=bstr.split(''),cnt=new Array(27).fill(0);
    for(const l of rack)cnt[l==='?'?26:l.charCodeAt(0)-65]++;
    const empty=bd.every(x=>x==='.'),seen=new Set(),out=[];
    for(const tr of [false,true]){
      const idx=(r,c)=>tr?c*15+r:r*15+c;
      const at=(r,c)=>{const ch=bd[idx(r,c)];return ch==='.'?-1:ch.toUpperCase().charCodeAt(0)-65};
      const cc=new Int32Array(225),anc=new Uint8Array(225);
      for(let r=0;r<15;r++)for(let c=0;c<15;c++){
        if(at(r,c)>=0)continue;
        const up=[],dn=[];
        for(let x=r-1;x>=0&&at(x,c)>=0;x--)up.unshift(at(x,c));
        for(let x=r+1;x<15&&at(x,c)>=0;x++)dn.push(at(x,c));
        if(!up.length&&!dn.length)cc[r*15+c]=0x3ffffff;
        else{let m=0;const u=walk(0,up);if(u||!up.length)for(let L=0;L<26;L++){const k=child(up.length?u:0,L);if(k){const e=walk(k,dn);if(e&&(Tm[e]&need))m|=1<<L}}cc[r*15+c]=m}
        if(empty?(r===7&&c===7):((r>0&&at(r-1,c)>=0)||(r<14&&at(r+1,c)>=0)||(c>0&&at(r,c-1)>=0)||(c<14&&at(r,c+1)>=0)))anc[r*15+c]=1;
      }
      for(let r=0;r<15;r++){
        const ext=(col,node,placed,ac)=>{
          if(out.length>=limit)return;
          if(col<15&&at(r,col)>=0){const k=child(node,at(r,col));if(k)ext(col+1,k,placed,ac);return}
          if((Tm[node]&need)&&placed.length&&col>ac)rec(placed);
          if(col>=15)return;
          const m=cc[r*15+col];
          for(let k=F[node];k;k=Sb[k]){const L=Lt[k];if(!(m>>L&1))continue;
            if(cnt[L]>0){cnt[L]--;placed.push({i:idx(r,col),l:String.fromCharCode(65+L),b:false});ext(col+1,k,placed,ac);placed.pop();cnt[L]++}
            else if(cnt[26]>0){cnt[26]--;placed.push({i:idx(r,col),l:String.fromCharCode(65+L),b:true});ext(col+1,k,placed,ac);placed.pop();cnt[26]++}}
        };
        const left=(ac,node,lim,lp)=>{
          const placed=lp.map((x,j)=>({i:idx(r,ac-lp.length+j),l:x.l,b:x.b}));
          ext(ac,node,placed,ac);
          if(lim>0)for(let k=F[node];k;k=Sb[k]){const L=Lt[k],l=String.fromCharCode(65+L);
            if(cnt[L]>0){cnt[L]--;lp.push({l,b:false});left(ac,k,lim-1,lp);lp.pop();cnt[L]++}
            else if(cnt[26]>0){cnt[26]--;lp.push({l,b:true});left(ac,k,lim-1,lp);lp.pop();cnt[26]++}}
        };
        for(let c=0;c<15;c++){
          if(!anc[r*15+c])continue;
          if(c>0&&at(r,c-1)>=0){let s=c-1;while(s>0&&at(r,s-1)>=0)s--;let node=0;for(let x=s;x<c&&(node||x===s);x++){node=child(node,at(r,x));if(!node)break}if(node)ext(c,node,[],c)}
          else{let lim=0;for(let x=c-1;x>=0&&at(r,x)<0&&!anc[r*15+x];x--)lim++;left(c,0,Math.min(lim,7),[])}
        }
      }
    }
    function rec(placed){
      const pl=placed.map(p=>({...p})).sort((a,b)=>a.i-b.i);
      const key=pl.map(p=>p.i+p.l+(p.b?'*':'')).join(',');
      if(seen.has(key))return;seen.add(key);
      const res=S.analyze(bd,pl);if(!res.ok)return;
      out.push({pl,score:res.score,word:res.words[0].w,words:res.words.map(w=>w.w),key});
    }
    out.sort((a,b)=>b.score-a.score||(a.key<b.key?-1:1));
    return out;
  }
  function daily(seed){
    for(let t=0;t<30;t++){
      const r=S.rng(seed+t*7919),bag=S.newBag(r),bd=new Array(225).fill('.'),racks=[[],[]];
      const draw=x=>{while(x.length<7&&bag.length)x.push(bag.pop())};draw(racks[0]);draw(racks[1]);
      for(let m=0;m<6;m++){const rk=racks[m%2],ms=gen(bd.join(''),rk,20000,2);if(!ms.length)continue;
        const pick=ms.filter(x=>x.pl.length<=5&&!x.pl.some(p=>p.b));const mv=pick[Math.floor(r()*Math.min(3,pick.length))]||ms[0];
        for(const p of mv.pl){bd[p.i]=p.b?p.l.toLowerCase():p.l;rk.splice(rk.indexOf(p.b?'?':p.l),1)}draw(rk)}
      const rack=[];while(rack.length<7&&bag.length)rack.push(bag.pop());
      const v=rack.filter(l=>'AEIOU'.includes(l)).length;
      if(v<2||v>4)continue;
      const best=gen(bd.join(''),rack,80000,2)[0];
      if(best)return{board:bd.join(''),rack,best};
    }
  }
  let words=null;
  onmessage=e=>{const d=e.data;let res;
    try{
      if(d.type==='load'){load(d.text);res=true}
      else if(d.type==='check')res=d.words.map(isWord);
      else if(d.type==='gen')res=gen(d.board,d.rack,d.limit||80000,d.common?2:1).slice(0,d.top||400);
      else if(d.type==='daily')res=daily(d.seed);
      postMessage({id:d.id,res});
    }catch(err){postMessage({id:d.id,err:String(err)})}
  };
}
if(typeof module!=='undefined'&&module.exports)module.exports={shared,workerMain};
