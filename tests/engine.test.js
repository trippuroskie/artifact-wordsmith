// Engine tests: dictionary, move generation, scoring and the daily board.
// Run: node tests/engine.test.js
const fs=require('fs'),path=require('path'),assert=require('assert');
const {shared,workerMain}=require('../js/engine.js');
const S=shared();
let last;globalThis.postMessage=m=>{last=m};workerMain(S);
const send=d=>{globalThis.onmessage({data:{id:1,...d}});if(last.err)throw new Error(last.err);return last.res};
const lines=fs.readFileSync(path.join(__dirname,'..','words.txt'),'utf8').split('\n').map(s=>s.trim()).filter(Boolean);
const all=new Set(lines.map(w=>w.toUpperCase())),common=new Set(lines.filter(w=>w===w.toUpperCase()));
let passed=0;const test=(name,fn)=>{fn();passed++;console.log('ok -',name)};

send({type:'load',text:lines.join('\n')});

test(`all ${all.size} words are accepted`,()=>{const W=[...all];
  for(let i=0;i<W.length;i+=5000){const ok=send({type:'check',words:W.slice(i,i+5000)});ok.forEach((v,k)=>assert(v,'rejected '+W[i+k]))}});

test('word checks match the list exactly (random and near-miss probes)',()=>{const W=[...all],A='ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const rnd=n=>Array.from({length:n},()=>A[Math.random()*26|0]).join('');const probes=[];
  for(let i=0;i<10000;i++){const w=W[Math.random()*W.length|0];probes.push(rnd(2+(Math.random()*6|0)),w.slice(0,-1),w+'S',w.slice(1))}
  const ps=probes.filter(p=>p.length>=2),res=send({type:'check',words:ps});ps.forEach((p,k)=>assert.strictEqual(res[k],all.has(p),p))});

test('everyday words are valid, nonsense is not',()=>{
  assert.deepStrictEqual(send({type:'check',words:['EW','OK','QI','ZA','EMOJI','SELFIE','CAT','QUIXOTIC']}),Array(8).fill(true));
  assert.deepStrictEqual(send({type:'check',words:['XQZ','CATT','ZZ','EWW','OKK']}),Array(5).fill(false))});

test('generated moves are legal, correctly scored, and common-only when asked',()=>{
  for(let g=0;g<4;g++){const bd=new Array(225).fill('.'),bag=S.newBag(),racks=[[],[]];let pass=0;
    const draw=r=>{while(r.length<7&&bag.length)r.push(bag.pop())};draw(racks[0]);draw(racks[1]);
    for(let turn=0;turn<30&&pass<4;turn++){const rk=racks[turn%2],cm=g%2===0;
      const ms=send({type:'gen',board:bd.join(''),rack:rk,common:cm,top:300});
      for(const m of ms){const r=S.analyze(bd,m.pl);assert(r.ok,'illegal move '+m.word);assert.strictEqual(r.score,m.score,'score '+m.word);
        for(const w of r.words){assert(all.has(w.w),'not a word '+w.w);if(cm)assert(common.has(w.w),'not common '+w.w)}
        const rc=[...rk];for(const p of m.pl){const k=rc.indexOf(p.b?'?':p.l);assert(k>=0,'tile not in rack');rc.splice(k,1)}}
      if(!ms.length){pass++;continue}pass=0;const m=ms[Math.random()*Math.min(5,ms.length)|0];
      for(const p of m.pl){bd[p.i]=p.b?p.l.toLowerCase():p.l;rk.splice(rk.indexOf(p.b?'?':p.l),1)}draw(rk);if(!rk.length&&!bag.length)break}}});

test('hand-scored plays',()=>{const E=new Array(225).fill('.'),P=i=>S.PREM[i];
  assert.strictEqual(S.analyze(E,[{i:112,l:'C',b:false},{i:113,l:'A',b:false},{i:114,l:'T',b:false}]).score,(3+1+1)*2);
  const b2=E.slice();b2[112]='C';b2[113]='A';b2[114]='T';
  assert.strictEqual(S.analyze(b2,[{i:115,l:'S',b:false}]).score,3+1+1+(P(115)==='DL'?2:P(115)==='TL'?3:1));
  assert(S.analyze(b2,[{i:100,l:'X',b:false},{i:130,l:'Y',b:false}]).err,'gap should be an error');
  assert(S.analyze(E,[{i:0,l:'A',b:false},{i:1,l:'T',b:false}]).err,'first move must cover the centre');
  assert.strictEqual(S.analyze(E,[{i:112,l:'Q',b:true},{i:113,l:'I',b:false}]).score,(0+(P(113)==='DL'?2:1))*2)});

test('daily board is deterministic',()=>{const a=send({type:'daily',seed:12345}),b=send({type:'daily',seed:12345});
  assert.strictEqual(JSON.stringify(a),JSON.stringify(b));assert(a.best&&a.best.score>0&&a.rack.length===7)});

console.log(`\n${passed} passed`);
