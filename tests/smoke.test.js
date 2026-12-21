// Browser smoke test. Serves the game locally and plays it in Chromium with a simulated claude.ai runtime
// (Claude's move picker).
// Needs Playwright with Chromium (npm i -D playwright && npx playwright install chromium).
// Run: node tests/smoke.test.js
const http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert');
const {chromium}=require('playwright');
const ROOT=path.join(__dirname,'..');
const TYPES={'.html':'text/html','.js':'text/javascript','.css':'text/css','.txt':'text/plain','.jpg':'image/jpeg'};
const WORDS=new Set(fs.readFileSync(path.join(ROOT,'words.txt'),'utf8').split('\n').map(s=>s.trim().toLowerCase()).filter(Boolean));

// ---- simulated claude.ai runtime: only Claude's move picker; records every capability the page asks for ----
function fakeRuntime(){
  window.__used=[];
  window.claude={use:async n=>{window.__used.push(n);await new Promise(r=>setTimeout(r,50));
    if(n==='sample'){const f=async()=>({text:''});f.json=async()=>({pick:1,say:'Your move.'});return f}
    // A private account store, when the test gives one (see open's o.db)
    if(n==='db'&&window.__dbGet)return {doc:path=>({path,
      get:async()=>{const v=await window.__dbGet(path);return {id:path.split('/').pop(),exists:v!=null,data:()=>v??undefined,metadata:{fromCache:false,hasPendingWrites:false}}},
      set:async body=>{const r=await window.__dbSet(path,JSON.parse(JSON.stringify(body)));if(r&&r.err)throw {code:r.err,message:r.err}}})};
    if(n==='user'&&window.__dbGet)return {id:async()=>'u_test',can:async()=>window.__canWrite===undefined?true:window.__canWrite,isOwner:async()=>true};
    return null}};
}
// A stand-in for the claude.ai database: a Map shared by browser contexts, like one account on several devices
function account(o={}){const m=new Map();m.refuse=!!o.refuse;m.canWrite=o.canWrite;return m}

let base;const errors=[];
async function open(b,uid,o={}){
  const ctx=await b.newContext({viewport:o.vp||{width:390,height:844},...(o.touch?{hasTouch:true,isMobile:true}:{})});
  if(o.db){const m=o.db;
    await ctx.exposeFunction('__dbGet',path=>m.has(path)?m.get(path):null);
    await ctx.exposeFunction('__dbSet',(path,body)=>{if(m.refuse)return {err:'invalid_argument'};m.set(path,body);return null});
    if(m.canWrite!==undefined)await ctx.addInitScript(v=>{window.__canWrite=v},m.canWrite)}
  if(o.noStorage)await ctx.addInitScript(()=>{for(const k of['localStorage','sessionStorage'])Object.defineProperty(window,k,{get(){throw new DOMException('blocked','SecurityError')}})});
  if(!o.noClaude)await ctx.addInitScript(fakeRuntime);
  const p=await ctx.newPage();p.on('pageerror',e=>errors.push(`${uid}: ${e.message}`));
  await p.goto(base+'/index.html');await p.waitForTimeout(1200);return p;
}
// Rack letters, lowercase; a blank tile shows no letter and comes back as '?', which the word finders skip.
const rack=async p=>(await p.$$eval('#rack .tile b',x=>x.map(e=>e.textContent))).map(s=>/^[a-z]$/i.test(s.trim())?s.trim().toLowerCase():'?');
function find(rk,good,len=3){for(let a=0;a<rk.length;a++)for(let c=0;c<rk.length;c++)for(let d=0;d<(len===3?rk.length:1);d++){
  const ks=len===3?[a,c,d]:[a,c];if(new Set(ks).size<ks.length)continue;const w=ks.map(k=>rk[k]).join('');if(!w.includes('?')&&WORDS.has(w)===good)return w}return null}
// A word the rack can play. A random rack can have none (all consonants): then give the player a known rack.
async function anyWord(p){const rk=await rack(p),w=find(rk,true,3)||find(rk,true,2);if(w)return w;
  await p.evaluate(()=>{st.players[st.turn].rack=['C','A','T','S','R','E','N'];syncTray(true);render()});return 'cat'}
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
      const w=await anyWord(p);await type(p,w);
      assert(!/word list/i.test(await p.textContent('#preview')),'preview must not check words before Play');
      await p.click('#aPlay');await p.waitForSelector('.cel',{timeout:3000});
      await p.waitForFunction(()=>[...document.querySelectorAll('#log li')].filter(x=>x.querySelector('b')).length>=2&&!document.querySelector('.dots'),null,{timeout:20000})});

    await test('tap a square, pick a direction, then tap tiles to place them',async()=>{
      const p=await open(b,'tap-1');await p.click('#playClaude');await p.waitForTimeout(400);
      if(await moves(p))await p.waitForFunction(()=>!document.querySelector('.dots'),null,{timeout:20000});
      if(await p.$$eval('#grid .tile',x=>x.length))return console.log('   (skipped: Claude opened, board not empty)');
      assert(/Tap a square/.test(await p.textContent('#preview')),'tip shows on your turn');
      const cur=()=>p.$eval('#grid .cell.cur',c=>[+c.dataset.i,c.dataset.arrow]);
      await p.click('#grid .cell[data-i="111"]');
      assert.deepStrictEqual(await cur(),[111,'→']);
      assert(!await p.$eval('#bw',e=>e.classList.contains('zoomed')),'a mouse does not zoom the board');assert(await p.$('#preview.dirbar'),'direction choice shows');
      assert(await p.$('#grid .cell[data-i="112"].path'),'across path is outlined');
      assert(!/Tap your tiles/.test(await p.textContent('#preview')),'no words beside the arrow');
      await p.click('#preview .dirbtn');
      assert.deepStrictEqual(await cur(),[111,'↓']);assert(await p.$('#grid .cell[data-i="126"].path')&&!await p.$('#grid .cell[data-i="112"].path'),'path follows direction');
      const ids=await p.$$eval('#rack [data-tid]',x=>x.filter(e=>!/blank/.test(e.getAttribute('aria-label'))).map(e=>e.dataset.tid));
      for(const id of ids.slice(0,3))await p.click(`#rack [data-tid="${id}"]`);
      const at=await p.$$eval('#grid .tile.pend',x=>x.map(e=>[+e.closest('.cell').dataset.i,e.dataset.tid]).sort((a,b)=>a[0]-b[0]));
      assert.deepStrictEqual(at,[[111,ids[0]],[126,ids[1]],[141,ids[2]]],'tiles go down in the order tapped');
      assert.deepStrictEqual(await cur(),[156,'↓'],'cursor moves on');
      await p.click(`#grid .cell[data-i="126"] .tile`);
      assert.deepStrictEqual(await cur(),[126,'↓'],'taking a tile back puts the cursor there');
      await p.click(`#rack [data-tid="${ids[3]}"]`);
      assert.strictEqual(await p.$eval('#grid .cell[data-i="126"] .tile',e=>e.dataset.tid),ids[3]);
      await p.click('#aRecall');await p.click(`#rack [data-tid="${ids[0]}"]`);await p.click('#grid .cell[data-i="111"]');
      await p.click('#grid .cell[data-i="110"]');assert.deepStrictEqual(await cur(),[110,'→'],'next to a letter across → across');
      await p.click('#grid .cell[data-i="96"]');assert.deepStrictEqual(await cur(),[96,'↓'],'above a letter → down')});

    await test('on a touch screen the board zooms in to big squares, follows the tiles and zooms out after the move',async()=>{
      const p=await open(b,'zoom-1',{touch:true});await p.tap('#playClaude');await p.waitForTimeout(400);
      await p.evaluate(()=>{st.players[st.turn].rack=['C','A','T','S','R','E','N'];syncTray(true);render()});
      const zoomed=()=>p.$eval('#bw',e=>e.classList.contains('zoomed'));
      const size=()=>p.$eval('#grid .cell[data-i="112"]',c=>c.getBoundingClientRect().width);
      const inView=i=>p.evaluate(i=>{const c=document.querySelector(`#grid .cell[data-i="${i}"]`).getBoundingClientRect(),v=document.getElementById('bscroll').getBoundingClientRect();
        return c.left>=v.left-1&&c.right<=v.right+1&&c.top>=v.top-1&&c.bottom<=v.bottom+1},i);
      const pend=()=>p.$$eval('#grid .tile.pend',x=>x.map(e=>+e.closest('.cell').dataset.i).sort((a,b)=>a-b));
      const tapTile=async l=>{await p.tap(`#rack [data-tid="${await p.$eval(`#rack [aria-label="Tile ${l}"]`,e=>e.dataset.tid)}"]`);await p.waitForTimeout(150)};
      const small=await size();assert(small<30,`squares start small (${small}px)`);
      await p.tap('#grid .cell[data-i="112"]');await p.waitForTimeout(400);
      assert(await zoomed(),'the first tap zooms in');const big=await size();assert(big>=42&&big<=48,`zoomed squares are about 44px (${big}px)`);
      assert(await p.$('#grid .cell[data-i="112"].cur')&&await inView(112),'the tapped square has the cursor and is in view');
      assert(await p.isVisible('#zoomCtl'),'the map shows');
      await p.tap('#zoomCtl');await p.waitForTimeout(400);
      assert(!await zoomed()&&Math.abs(await size()-small)<.5,'the map zooms back out');
      // With a tile picked first, the zooming tap places nothing: a finger can land on the square next door
      await p.keyboard.press('Escape');await tapTile('C');
      await p.tap('#grid .cell[data-i="112"]');await p.waitForTimeout(400);
      assert(await zoomed(),'zooms in');assert.deepStrictEqual(await pend(),[],'nothing placed by the zooming tap');
      await p.tap('#grid .cell[data-i="112"]');await p.waitForTimeout(200);assert.deepStrictEqual(await pend(),[112],'the next tap places it');
      // Scrolled away, the board brings the next square back into view as tiles go down
      await p.evaluate(()=>document.getElementById('bscroll').scrollTo(0,0));await p.waitForTimeout(200);
      for(const l of 'ATS')await tapTile(l);await p.waitForTimeout(500);
      assert.deepStrictEqual(await pend(),[112,113,114,115],'CATS goes across');
      assert(await inView(116),'the next square is in view');
      await p.tap('#aPlay');await p.waitForSelector('#bw:not(.zoomed)',{timeout:3000});await p.waitForTimeout(400);
      assert(Math.abs(await size()-small)<.5,'the board is back to full view after the move');
      await p.waitForFunction(()=>!document.querySelector('.dots'),null,{timeout:20000});
      await p.context().close()});

    await test('a word can start from a letter already on the board',async()=>{
      // A saved game with CAT across the centre (squares 111 to 113) and a known rack
      const board='.'.repeat(111)+'CAT'+'.'.repeat(111);
      const game={mode:'claude',diff:'casual',board,bag:'EEIOUNRSTL'.split(''),players:[{name:'You',score:5,rack:'RONSEDI'.split('')},{name:'Claude',score:0,rack:'AEIOURS'.split(''),claude:true}],
        turn:0,log:[{p:1,w:'CAT',pts:5}],passes:0,last:[111,112,113],over:false,hints:3,reveal:true,best:{}};
      const ctx=await b.newContext({viewport:{width:390,height:844}});await ctx.addInitScript(fakeRuntime);
      await ctx.addInitScript(g=>{if(!sessionStorage.x){sessionStorage.x=1;localStorage.setItem('tw.game',JSON.stringify(g))}},game);
      const p=await ctx.newPage();p.on('pageerror',e=>errors.push('letter: '+e.message));await p.goto(base+'/index.html');await p.waitForTimeout(800);
      await p.click('#contBtn');await p.waitForTimeout(300);
      const cur=()=>p.$eval('#grid .cell.cur',c=>[+c.dataset.i,c.dataset.arrow,c.classList.contains('full')]);
      await p.click('#grid .cell[data-i="112"]');
      assert.deepStrictEqual(await cur(),[112,'↓',true],'a letter in an across word starts down');
      assert(await p.$('#preview.dirbar'),'direction choice shows');assert(await p.$('#grid .cell[data-i="127"].path'),'path starts after the letter');
      const tid=l=>p.$eval(`#rack [aria-label="Tile ${l}"]`,e=>e.dataset.tid);
      await p.click(`#rack [data-tid="${await tid('N')}"]`);await p.click(`#rack [data-tid="${await tid('D')}"]`);
      const at=await p.$$eval('#grid .tile.pend',x=>x.map(e=>[+e.closest('.cell').dataset.i,e.textContent.trim()[0]]).sort((a,b)=>a[0]-b[0]));
      assert.deepStrictEqual(at,[[127,'N'],[142,'D']],'AND goes down from the A');
      await p.click('#aRecall');await p.click('#grid .cell[data-i="113"]');assert.deepStrictEqual(await cur(),[113,'↓',true]);
      await p.click('#grid .cell[data-i="113"]');assert.deepStrictEqual(await cur(),[113,'→',true],'tapping the letter again flips direction');
      await p.click(`#rack [data-tid="${await tid('S')}"]`);
      assert.deepStrictEqual(await p.$$eval('#grid .tile.pend',x=>x.map(e=>+e.closest('.cell').dataset.i)),[114],'CATS: the S goes after the T');
      await ctx.close()});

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
      const log=await p.$$eval('#log li',l=>l.map(x=>x.textContent));assert(log.some(t=>/^You.*lost turn0$/.test(t)),'your turn ended with no score: '+log.join(' | '))});

    await test('bonus squares explain themselves',async()=>{
      const p=await open(b,'solo-3');await p.click('#playClaude');await p.waitForTimeout(300);
      await p.click('#grid .cell[data-i="3"]');assert(/Triple word/.test(await p.textContent('.bpop')));
      await p.click('#grid .cell[data-i="112"]');assert(/Start square/.test(await p.textContent('.bpop')))});

    await test('tiles-left counter shows only the number',async()=>{
      const p=await open(b,'bag-8');await p.click('#playClaude');await p.waitForTimeout(500);
      const n=+(await p.textContent('#bagChip b'));assert(n>0&&n<=86,'bag count '+n);
      assert.strictEqual(await p.evaluate(()=>document.getElementById('bagChip').tagName),'DIV','not tappable');
      await p.click('#bagChip');await p.waitForTimeout(300);assert(!(await p.$('.sheet')),'no letter breakdown')});

    await test('Claude messages do not move the board, and history opens',async()=>{
      const p=await open(b,'solo-4');await p.click('#playClaude');await p.waitForTimeout(400);
      const top=()=>p.$eval('#bw',e=>Math.round(e.getBoundingClientRect().top)),t0=await top();
      for(const m of ['Hi.','A much longer message that wraps onto a second line and then a third line, which must be clamped and never push the board down.']){await p.evaluate(m=>say(m),m);await p.waitForTimeout(450);assert.strictEqual(await top(),t0)}
      await p.click('#bubble');await p.waitForSelector('.hbub');assert((await p.$$('.hbub')).length>=3)});

    await test('pass and play hands the turn over with tiles hidden',async()=>{
      const p=await open(b,'local-1');await p.click('#playLocal');await p.waitForSelector('#goLocal');
      await p.fill('#pn0','Ana');await p.fill('#pn1','Ben');await p.click('#goLocal');await p.waitForTimeout(300);
      assert(/Ana.s turn/.test(await p.textContent('#reveal')),'first player cover');await p.click('#reveal');await p.waitForTimeout(200);
      await type(p,await anyWord(p));await p.click('#aPlay');await p.waitForSelector('.cel',{timeout:3000});await p.waitForTimeout(400);
      assert(/Ben.s turn/.test(await p.textContent('#reveal')),'tiles hidden for the next player')});

    await test('no online games or leaderboards, and nothing saved where others can read it',async()=>{
      const acct=account();const p=await open(b,'solo-5',{db:acct});
      assert(!(await p.$('#createOnline'))&&!(await p.$('#joinOnlineRow')),'no online rows');
      await p.click('.tabbar button:nth-child(3)');assert(!(await p.$('#lb'))&&!(await p.$('#lbTabs')),'no leaderboard');
      await p.click('.tabbar button:nth-child(2)');assert(!(await p.$('#lbDaily')),'no daily leaderboard');
      await p.click('.tabbar button:nth-child(1)');await p.click('#playClaude');await p.waitForTimeout(400);
      await type(p,await anyWord(p));await p.click('#aPlay');await p.waitForTimeout(1500);
      await p.waitForTimeout(800);
      assert(acct.size>0,'progress was saved to the account');
      for(const k of acct.keys())assert(k.startsWith('data/users/u_test/'),'saved outside the player\'s private area: '+k)});

    await test('progress is saved to the account and comes back in a fresh browser',async()=>{
      const acct=account();
      const p=await open(b,'acct-1',{db:acct});
      await p.click('.tabbar button:nth-child(3)');await p.fill('#nick','Tess');await p.press('#nick','Tab');
      assert(/Claude account/.test(await p.textContent('#saveNote')),'says progress goes to the account: '+await p.textContent('#saveNote'));
      await p.click('.tabbar button:nth-child(1)');await p.click('#playClaude');await p.waitForTimeout(400);
      if(!await moves(p)){await type(p,await anyWord(p));await p.click('#aPlay')}
      await p.waitForFunction(()=>[...document.querySelectorAll('#log li')].filter(x=>x.querySelector('b')).length>=1&&!document.querySelector('.dots'),null,{timeout:20000});
      await p.click('#back');await p.waitForTimeout(800);
      assert.strictEqual(acct.get('data/users/u_test/me').v.nick,'Tess');assert(acct.get('data/users/u_test/game').v.board,'game saved');
      await p.context().close();
      const q=await open(b,'acct-2',{db:acct});await q.waitForTimeout(600);  // a new browser: nothing saved locally
      assert(!await q.$eval('#contWrap',e=>e.hidden),'game in progress is offered');
      await q.click('.tabbar button:nth-child(3)');assert.strictEqual(await q.inputValue('#nick'),'Tess');
      await q.click('.tabbar button:nth-child(1)');await q.click('#contBtn');await q.waitForTimeout(300);
      assert(await q.$$eval('#grid .tile',x=>x.length)>0,'the saved board comes back');await q.context().close()});

    await test('a player who may not save to the account keeps progress in the browser',async()=>{
      const acct=account({refuse:true,canWrite:null});const p=await open(b,'acct-3',{db:acct});
      await p.click('.tabbar button:nth-child(3)');await p.fill('#nick','Viewer');await p.press('#nick','Tab');await p.waitForTimeout(800);
      assert.strictEqual(acct.size,0);assert(/this browser only/.test(await p.textContent('#saveNote')),await p.textContent('#saveNote'));
      await p.reload();await p.waitForTimeout(800);await p.click('.tabbar button:nth-child(3)');assert.strictEqual(await p.inputValue('#nick'),'Viewer');
      await p.context().close()});

    await test('blocked browser storage: the game still works and says it cannot save',async()=>{
      const p=await open(b,'nostore',{noStorage:true});
      await p.click('#playClaude');await p.waitForTimeout(400);
      if(!await moves(p)){await type(p,await anyWord(p));await p.click('#aPlay')}
      await p.waitForFunction(()=>[...document.querySelectorAll('#log li')].filter(x=>x.querySelector('b')).length>=1&&!document.querySelector('.dots'),null,{timeout:20000});
      await p.click('#back');await p.waitForTimeout(300);
      assert(!await p.$eval('#contWrap',e=>e.hidden),'continue is offered for the visit');
      await p.click('.tabbar button:nth-child(3)');assert(/not letting the game save/.test(await p.textContent('#saveNote')));await p.context().close()});

    await test('daily board locks in, saves on this device, and shares',async()=>{
      const p=await open(b,'daily-6');await p.click('.tabbar button:nth-child(2)');await p.click('#playDaily');
      await p.waitForFunction(()=>typeof st!=='undefined'&&st&&st.mode==='daily'&&st.bestMove,null,{timeout:15000});
      const pl=await p.evaluate(()=>st.bestMove.pl);
      for(const t of pl){await p.click(`#grid .cell[data-i="${t.i}"]`);await p.keyboard.press(t.b?' ':t.l.toLowerCase())}
      if(pl.some(t=>t.b))return console.log('   (skipped: best play uses a blank)');
      await p.click('#aPlay');await p.waitForSelector('.alert');await p.click('.alert [data-ab]:last-child');await p.waitForSelector('.cel',{timeout:3000});
      const me=await p.evaluate(()=>JSON.parse(localStorage.getItem('tw.me')));assert.strictEqual(me.dailyPct,100);assert.strictEqual(me.streak,1);
      await p.waitForSelector('.sheet',{timeout:4000});assert(/Wordsmith Daily #\d+/.test(await p.evaluate(()=>dailyShare())),'share text')});

    await test('walnut is the default theme, even in dark mode',async()=>{
      const sceneWith=async init=>{const ctx=await b.newContext({colorScheme:'dark'});await ctx.addInitScript(fakeRuntime);
        if(init)await ctx.addInitScript(init);const p=await ctx.newPage();p.on('pageerror',e=>errors.push('theme: '+e.message));
        await p.goto(base+'/index.html');await p.waitForTimeout(600);const s=await p.evaluate(()=>document.documentElement.dataset.scene);await ctx.close();return s};
      assert.strictEqual(await sceneWith(),'walnut','new player');
      assert.strictEqual(await sceneWith(()=>{if(!sessionStorage.x){sessionStorage.x=1;localStorage.setItem('tw.scene','"midnight"')}}),'walnut','old automatic midnight moves to walnut');
      assert.strictEqual(await sceneWith(()=>{if(!sessionStorage.x){sessionStorage.x=1;localStorage.setItem('tw.scene','"midnight"');localStorage.setItem('tw.sceneV','1')}}),'midnight','a midnight picked since stays');
      assert.strictEqual(await sceneWith(()=>{if(!sessionStorage.x){sessionStorage.x=1;localStorage.setItem('tw.scene','"marble"')}}),'marble','a chosen theme stays')});

    await test('works without the claude.ai runtime (desktop)',async()=>{
      const p=await open(b,'local-6',{noClaude:true,vp:{width:1280,height:900}});await p.click('#playClaude');await p.waitForTimeout(400);
      if(!(await p.$$eval('#grid .tile',x=>x.length))){await type(p,await anyWord(p));await p.click('#aPlay')}
      await p.waitForFunction(()=>[...document.querySelectorAll('#log li')].filter(x=>x.querySelector('b')).length>=2,null,{timeout:20000})});

    assert.deepStrictEqual(errors,[],'page errors');
    console.log(`\n${passed} passed`);
  }catch(e){console.error('FAIL -',e.message);if(errors.length)console.error(errors);process.exitCode=1}
  finally{await b.close();srv.close()}
})();
