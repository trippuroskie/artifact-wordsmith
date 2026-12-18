// Browser smoke test. Serves the game locally and plays it in Chromium with a simulated claude.ai runtime
// (shared database, user identity and Claude's move picker).
// Needs Playwright with Chromium (npm i -D playwright && npx playwright install chromium).
// Run: node tests/smoke.test.js
const http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert');
const {chromium}=require('playwright');
const ROOT=path.join(__dirname,'..');
const TYPES={'.html':'text/html','.js':'text/javascript','.css':'text/css','.txt':'text/plain','.jpg':'image/jpeg'};
const WORDS=new Set(fs.readFileSync(path.join(ROOT,'words.txt'),'utf8').split('\n').map(s=>s.trim().toLowerCase()).filter(Boolean));

// ---- simulated claude.ai runtime ----
const store=new Map();
function fakeRuntime({uid,can,deny}){
  const call=(op,...a)=>window.__store(op,...a);
  let flaky=!!window.__flaky;
  const den=()=>{if(deny)throw {code:'invalid_argument',message:'write rejected'};if(flaky){flaky=false;throw {code:'unavailable',message:'try again'}}};
  const mk=(id,d)=>({id,exists:d!=null,data:()=>d==null?undefined:JSON.parse(JSON.stringify(d)),metadata:{fromCache:false}});
  const doc=p=>({get:async()=>mk(p.split('/').pop(),await call('get',p)),set:async d=>{den();await call('set',p,JSON.parse(JSON.stringify(d)))},delete:async()=>{den();await call('del',p)},
    onSnapshot(fn){let last;const t=setInterval(async()=>{const d=await call('get',p),j=JSON.stringify(d);if(j!==last){last=j;fn(mk(p.split('/').pop(),d))}},120);return()=>clearInterval(t)}});
  const coll=(p,fs=[],lim=1e9)=>({where:(k,op,v)=>coll(p,[...fs,[k,op,v]],lim),limit:n=>coll(p,fs,n),orderBy:()=>coll(p,fs,lim),
    get:async()=>({docs:(await call('list',p)).filter(([,d])=>fs.every(([k,op,v])=>op==='=='?d[k]===v:op==='<'?d[k]<v:true)).slice(0,lim).map(([id,d])=>mk(id,d))})});
  window.claude={use:async n=>{await new Promise(r=>setTimeout(r,50));
    if(n==='db')return{doc,collection:p=>coll(p)};
    if(n==='user')return{id:async()=>uid,can:async()=>can};
    if(n==='sample'){const f=async()=>({text:''});f.json=async()=>({pick:1,say:'Your move.'});return f}
    return null}};
}

let base;const errors=[];
async function open(b,uid,o={}){
  const ctx=await b.newContext({viewport:o.vp||{width:390,height:844}});
  await ctx.exposeFunction('__store',(op,p,d)=>{if(op==='get')return store.get(p)??null;if(op==='set'){store.set(p,d);return true}if(op==='del'){store.delete(p);return true}
    if(op==='list')return [...store].filter(([k])=>k.startsWith(p+'/')&&k.split('/').length===p.split('/').length+1).map(([k,v])=>[k.split('/').pop(),v])});
  if(o.flaky)await ctx.addInitScript(()=>{window.__flaky=true});
  if(!o.noClaude)await ctx.addInitScript(fakeRuntime,{uid,can:o.can===undefined?true:o.can,deny:!!o.deny});
  const p=await ctx.newPage();p.on('pageerror',e=>errors.push(`${uid}: ${e.message}`));
  await p.goto(base+'/index.html');await p.waitForTimeout(1200);return p;
}
const rack=async p=>(await p.$$eval('#rack .tile b',x=>x.map(e=>e.textContent))).map(s=>s.toLowerCase());
function find(rk,good,len=3){for(let a=0;a<rk.length;a++)for(let c=0;c<rk.length;c++)for(let d=0;d<(len===3?rk.length:1);d++){
  const ks=len===3?[a,c,d]:[a,c];if(new Set(ks).size<ks.length)continue;const w=ks.map(k=>rk[k]).join('');if(!w.includes('?')&&WORDS.has(w)===good)return w}return null}
async function type(p,w,at=111){await p.click(`#grid .cell[data-i="${at}"]`);for(const ch of w)await p.keyboard.press(ch);await p.waitForTimeout(250)}
const moves=p=>p.$$eval('#log li',l=>l.filter(x=>x.querySelector('b')).length);

let passed=0;async function test(name,fn){await fn();passed++;console.log('ok -',name)}

(async()=>{
  const srv=http.createServer((q,r)=>{const f=path.join(ROOT,decodeURIComponent(q.url.split('?')[0]));
    if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}
    r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r)}).listen(0);
  base='http://localhost:'+srv.address().port;
  const b=await chromium.launch();
  try{
    await test('a real word plays, celebrates, and Claude answers',async()=>{
      const p=await open(b,'solo-1');await p.click('#playClaude');await p.waitForTimeout(400);
      const w=find(await rack(p),true);await type(p,w);
      assert(!/word list/i.test(await p.textContent('#preview')),'preview must not check words before Play');
      await p.click('#aPlay');await p.waitForSelector('.cel',{timeout:3000});
      await p.waitForFunction(()=>[...document.querySelectorAll('#log li')].filter(x=>x.querySelector('b')).length>=2&&!document.querySelector('.dots'),null,{timeout:20000})});

    await test('two bad words lose the turn',async()=>{
      const p=await open(b,'solo-2');await p.click('#playClaude');await p.waitForTimeout(400);
      if(await moves(p))await p.waitForFunction(()=>!document.querySelector('.dots'),null,{timeout:20000});
      const start=await moves(p),rk=await rack(p),at=(await p.$$eval('#grid .tile',x=>x.length))?null:111;
      if(at===null)return console.log('   (skipped: Claude opened, board not empty)');
      const bad=[];for(let a=0;a<7;a++)for(let c=0;c<7;c++)for(let d=0;d<7;d++){if(new Set([a,c,d]).size<3)continue;const w=rk[a]+rk[c]+rk[d];if(!w.includes('?')&&!WORDS.has(w)&&!bad.includes(w))bad.push(w)}
      await type(p,bad[0]);await p.click('#aPlay');await p.waitForTimeout(400);
      assert(/1 try left/.test(await p.textContent('#preview')),'first bad word warns');assert.strictEqual(await p.$$eval('#grid .tile.bad',x=>x.length),3);
      await p.click('#aRecall');await type(p,bad[1]);await p.click('#aPlay');
      await p.waitForFunction(()=>/lost turn/.test(document.querySelector('#log').textContent),null,{timeout:5000});
      assert.strictEqual(await moves(p),start+1,'turn ended without a score')});

    await test('bonus squares explain themselves',async()=>{
      const p=await open(b,'solo-3');await p.click('#playClaude');await p.waitForTimeout(300);
      await p.click('#grid .cell[data-i="3"]');assert(/Triple word/.test(await p.textContent('.bpop')));
      await p.click('#grid .cell[data-i="112"]');assert(/Start square/.test(await p.textContent('.bpop')))});

    await test('Claude messages do not move the board, and history opens',async()=>{
      const p=await open(b,'solo-4');await p.click('#playClaude');await p.waitForTimeout(400);
      const top=()=>p.$eval('#bw',e=>Math.round(e.getBoundingClientRect().top)),t0=await top();
      for(const m of ['Hi.','A much longer message that wraps onto a second line and then a third line, which must be clamped and never push the board down.']){await p.evaluate(m=>say(m),m);await p.waitForTimeout(450);assert.strictEqual(await top(),t0)}
      await p.click('#bubble');await p.waitForSelector('.hbub');assert((await p.$$('.hbub')).length>=3)});

    await test('online game: create, join, move syncs, old games cleaned up, rude names refused',async()=>{
      const D=864e5,now=Date.now();
      store.set('games/OLDX',{code:'OLDX',created:now-30*D,players:[]});store.set('games/LIVE',{code:'LIVE',created:now-30*D,updated:now,players:[]});
      const h=await open(b,'host-1'),g=await open(b,'guest-2');
      await h.click('#createOnline');await h.waitForTimeout(200);await h.fill('#askNick','b1tch');await h.click('#okNick');await h.waitForTimeout(200);
      assert(await h.$('#askNick'),'rude name refused');await h.fill('#askNick','Alex');await h.click('#okNick');
      await h.waitForSelector('#lobby .code');const code=await h.textContent('#lobby .code');await h.waitForTimeout(600);
      assert(!store.has('games/OLDX')&&store.has('games/LIVE'),'stale game removed, active game kept');
      await g.click('#joinOnlineRow');await g.waitForTimeout(200);await g.fill('#askNick','Sam');await g.click('#okNick');await g.waitForTimeout(200);
      await g.fill('#joinCode',code);await g.click('#joinGo');await g.waitForSelector('#game:not([hidden])');
      await h.waitForFunction(()=>!document.querySelector('#start').disabled,null,{timeout:5000});await h.click('#start');await h.waitForTimeout(700);
      const first=(await h.evaluate(()=>document.querySelector('.pl.on .nm').textContent)).includes('you')?h:g,second=first===h?g:h;
      await type(first,find(await rack(first),true,2),112);await first.click('#aPlay');
      await second.waitForFunction(()=>document.querySelectorAll('#grid .tile').length>=2,null,{timeout:6000})});

    await test('visitors without save access get a clear message and write nothing',async()=>{
      const v=await open(b,'viewer-3',{can:false});
      assert(/edit access/.test(await v.textContent('#onlineFoot')));
      await v.click('#createOnline');await v.waitForTimeout(250);if(await v.$('#askNick')){await v.fill('#askNick','Vic');await v.click('#okNick');await v.waitForTimeout(200)}
      if(!(await v.$('.alert'))){await v.click('#createOnline');await v.waitForTimeout(250)}
      assert(/isn.t available/.test(await v.textContent('.alert h4')));assert(!store.has('players/viewer-3'))});

    await test('refused saves are handled even when access is unknown',async()=>{
      const d=await open(b,'denied-4',{can:null,deny:true});
      await d.click('#createOnline');await d.waitForTimeout(200);if(await d.$('#askNick')){await d.fill('#askNick','Dee');await d.click('#okNick');await d.waitForTimeout(250)}
      if(!(await d.$('.alert'))){await d.click('#createOnline');await d.waitForTimeout(300)}
      assert(/isn.t available/.test(await d.textContent('.alert h4')))});

    await test('a temporary store error is retried once',async()=>{
      const f=await open(b,'flaky-7',{flaky:true});
      await f.click('#createOnline');await f.waitForTimeout(200);if(await f.$('#askNick')){await f.fill('#askNick','Flo');await f.click('#okNick')}
      await f.waitForSelector('#lobby .code',{timeout:5000});assert(!(await f.$('.alert')),'no error shown')});

    await test('rude leaderboard names show as Player',async()=>{
      store.set('players/rude-9',{nick:'fuck you',high:999,games:3});
      const p=await open(b,'lb-5');await p.click('.tabbar button:nth-child(3)');await p.click('#lbTabs [data-t=high]');await p.waitForTimeout(500);
      const names=await p.$$eval('#lb .lbrow .t',x=>x.map(e=>e.textContent));assert(names.some(n=>n.startsWith('Player'))&&!names.some(n=>/fuck/i.test(n)))});

    await test('works without the claude.ai runtime (desktop)',async()=>{
      const p=await open(b,'local-6',{noClaude:true,vp:{width:1280,height:900}});await p.click('#playClaude');await p.waitForTimeout(400);
      if(!(await p.$$eval('#grid .tile',x=>x.length))){await type(p,find(await rack(p),true));await p.click('#aPlay')}
      await p.waitForFunction(()=>[...document.querySelectorAll('#log li')].filter(x=>x.querySelector('b')).length>=2,null,{timeout:20000})});

    assert.deepStrictEqual(errors,[],'page errors');
    console.log(`\n${passed} passed`);
  }catch(e){console.error('FAIL -',e.message);if(errors.length)console.error(errors);process.exitCode=1}
  finally{await b.close();srv.close()}
})();
