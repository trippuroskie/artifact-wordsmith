/* Wordsmith core: shared helpers, dates, the worker and dictionary, themes, sheets/alerts/banners, settings. */
const S=shared();
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/* Saved data. Reads and writes go through an in-memory copy, so the game still works for the visit when the
   claude.ai frame blocks this browser's storage. Keys in SYNCED also carry a save time, and save.js copies
   them to the player's Claude account. */
const SYNCED=['me','game','scene','sound','diff','recorded'];
const LS=(()=>{
  const mem={};let ok=true,stamps={};
  const raw=k=>{try{return localStorage.getItem('tw.'+k)}catch{ok=false;return null}};
  const put=(k,v)=>{try{localStorage.setItem('tw.'+k,v);if(localStorage.getItem('tw.'+k)!==v)ok=false}catch{ok=false}};
  put('probe','1');
  try{stamps=JSON.parse(raw('stamps')||'{}')||{}}catch{}
  const L={
    get(k,d){if(!(k in mem))mem[k]=raw(k);const v=mem[k];if(v==null)return d;try{return JSON.parse(v)}catch{return d}},
    // t is given only when the value came from the account, so it is not sent back there
    set(k,v,t){const j=JSON.stringify(v===undefined?null:v);mem[k]=j;put(k,j);
      if(SYNCED.includes(k)){stamps[k]=t||Date.now();put('stamps',JSON.stringify(stamps));if(!t&&L.onSet)L.onSet(k)}},
    has:k=>L.get(k,undefined)!==undefined,
    stamp:k=>stamps[k]||0,
    ok:()=>ok,
    onSet:null};
  return L})();
const coord=i=>'ABCDEFGHIJKLMNO'[i%15]+(1+(i/15|0));
const COLORS=['#ff9500','#007aff','#34c759','#af52de'];
const CLAUDE='#d97757';
const claudeAv='<svg viewBox="0 0 24 24" width="18" height="18" fill="#fff"><path d="M12 2l1.6 6.2L19 5l-3.2 5.4L22 12l-6.2 1.6L19 19l-5.4-3.2L12 22l-1.6-6.2L5 19l3.2-5.4L2 12l6.2-1.6L5 5l5.4 3.2z"/></svg>';
const avatar=(c,t,svg)=>`<div class="av" style="background:${c}">${svg||esc((t||'?')[0].toUpperCase())}</div>`;
const CHEV='<svg class="chev" viewBox="0 0 8 14" fill="none" stroke="currentColor" stroke-width="2"><path d="m1 1 6 6-6 6"/></svg>';

/* ---------- dates ---------- */
const dstr=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const today=()=>dstr(new Date());
const yesterday=()=>{const d=new Date();d.setDate(d.getDate()-1);return dstr(d)};
const dayNo=s=>{const [y,m,d]=s.split('-').map(Number);return Math.round((new Date(y,m-1,d)-new Date(2026,11,1))/864e5)+1};
const hash=s=>{let h=2166136261;for(const c of s){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return h>>>0};

/* ---------- worker & dictionary ---------- */
const worker=new Worker(URL.createObjectURL(new Blob([`const S=(${shared})();(${workerMain})(S);`],{type:'text/javascript'})));
let rid=0;const waits=new Map();
worker.onmessage=e=>{const w=waits.get(e.data.id);if(!w)return;waits.delete(e.data.id);e.data.err?w.rej(new Error(e.data.err)):w.res(e.data.res)};
const rawCall=(type,data)=>new Promise((res,rej)=>{const id=++rid;waits.set(id,{res,rej});worker.postMessage({id,type,...data})});
const bar=$('load');
const dict=(async()=>{
  const r=await fetch('words.txt');if(!r.ok)throw new Error('no words');
  const total=+r.headers.get('content-length')||1700000;const rd=r.body.getReader();let got=0;const parts=[];
  for(;;){const {done,value}=await rd.read();if(done)break;parts.push(value);got+=value.length;bar.style.width=Math.min(90,got/total*90)+'%'}
  const text=new TextDecoder().decode(await new Blob(parts).arrayBuffer());
  await rawCall('load',{text});bar.style.width='100%';setTimeout(()=>bar.style.opacity=0,300);return true;
})();
dict.catch(()=>toast('The word list could not load. Reload to try again.',6000));
const call=async(t,d)=>{await dict;return rawCall(t,d)};

/* ---------- themes ---------- */
const SCENES=[['walnut','Walnut'],['midnight','Midnight'],['marble','Marble'],['matcha','Tea house'],['seaside','Seaside'],['diner','Diner']];
let scene=LS.get('scene','walnut');
// Dark-mode devices used to start on Midnight, and that was saved as if chosen: move them to Walnut once.
if(!LS.get('sceneV',0)){LS.set('sceneV',1);if(scene==='midnight'){scene='walnut';LS.set('scene',scene)}}
// Saves only when the player picks a theme, so loading the page never overwrites a choice made on another device
const setScene=(s,save=true)=>{scene=s;document.documentElement.dataset.scene=s;if(save)LS.set('scene',s)};
setScene(scene,false);

/* ---------- sheets, alerts, banners ---------- */
const X='<svg viewBox="0 0 12 12" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M1 1l10 10M11 1 1 11"/></svg>';
let onClose=null;
function sheet(title,html,close){
  $('layer').innerHTML=`<div class="scrim" id="scrim"><div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="grab"></div><div class="shead"><h2>${esc(title)}</h2><button class="x" data-close aria-label="Close">${X}</button></div><div id="sbody">${html}</div></div></div>`;
  onClose=close||null;const f=$('sbody').querySelector('input,button');f&&f.focus({preventScroll:true});
}
function alertBox(title,msg,buttons){
  $('layer').innerHTML=`<div class="scrim center" id="scrim"><div class="alert" role="alertdialog" aria-modal="true"><h4>${esc(title)}</h4><p>${esc(msg)}</p><div class="ab">${buttons.map((b,i)=>`<button data-ab="${i}" style="${b.red?'color:var(--red)':''}">${esc(b.t)}</button>`).join('')}</div></div></div>`;
  onClose=null;$('layer').querySelectorAll('[data-ab]').forEach(b=>b.onclick=()=>{closeSheet(true);const fn=buttons[+b.dataset.ab].fn;fn&&fn()});
  $('layer').querySelector('[data-ab]:last-child').focus();
}
const isOpen=()=>!!$('scrim');
function closeSheet(silent){$('layer').innerHTML='';const c=onClose;onClose=null;if(!silent&&c)c()}
$('layer').addEventListener('click',e=>{if(e.target.closest('[data-close]')||e.target.id==='scrim')closeSheet()});
let toastT;function toast(t,ms=2600){let b=document.querySelector('.banner');if(!b){b=document.createElement('div');b.className='banner';b.setAttribute('role','status');document.body.appendChild(b)}b.textContent=t;clearTimeout(toastT);toastT=setTimeout(()=>b.remove(),ms)}
function copyText(t,btn){const done=()=>{if(btn){const o=btn.textContent;btn.textContent='Copied';setTimeout(()=>btn.textContent=o,1600)}toast('Copied. Paste it into a text or chat.')};
  const fallback=()=>{const ta=document.createElement('textarea');ta.value=t;document.body.appendChild(ta);ta.select();try{document.execCommand('copy');done()}catch{toast('Select the text and copy it')}ta.remove()};
  try{navigator.clipboard.writeText(t).then(done,fallback)}catch{fallback()}}
function popScore(txt,el){const r=el.getBoundingClientRect();const p=document.createElement('div');p.className='popn';p.textContent=txt;p.style.left=(r.left+r.width/2-30)+'px';p.style.top=(r.top-10)+'px';document.body.appendChild(p);setTimeout(()=>p.remove(),1300)}
function tileHTML(l,blank,cls='',attrs=''){return `<div class="tile ${blank?'blank ':''}${cls}" ${attrs}><b>${l==='?'?'':esc(l)}</b>${blank||l==='?'?'':`<i>${S.VAL[l]}</i>`}</div>`}

/* ---------- settings sheet ---------- */
const REPO_URL='https://github.com/trippuroskie/artifact-wordsmith';
const GH_ICON='<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/></svg>';
$('btnSettings').onclick=()=>{
  sheet('Settings',`<div class="sechead" style="margin-top:4px">Table theme</div><div class="themes">${SCENES.map(([k,n])=>`<button class="sw" data-scene="${k}" aria-pressed="${k===scene}"><div class="pv"><div><i style="background:var(--tw)"></i><i style="background:var(--dw)"></i><i style="background:var(--tl)"></i><i style="background:var(--dl)"></i><i style="background:linear-gradient(160deg,var(--tile1),var(--tile2));box-shadow:0 1px 0 var(--edge)"></i><i style="background:var(--cell)"></i></div></div>${n}</button>`).join('')}</div>
  <div class="sechead">General</div><div class="group"><label class="rowi"><span class="in"><span class="t">Sounds</span><input type="checkbox" class="switch" id="sSound" ${soundOn?'checked':''}></span></label><label class="rowi"><span class="in"><span class="t">Name</span><input type="text" id="sNick" maxlength="16" placeholder="Add a name" value="${esc(me.nick)}"></span></label></div>
  <div class="secfoot">Your name appears in your games and in what you share, and is saved with your progress.</div>
  <div class="sechead">About</div><div class="group"><a class="rowi ghrow" href="${REPO_URL}" target="_blank" rel="noopener noreferrer"><span class="ico" style="background:#24292f">${GH_ICON}</span><span class="in"><span class="t">Source code<small>Open source on GitHub, MIT License</small></span><svg class="ext" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg></span></a></div>`);
  $('sbody').querySelectorAll('.sw').forEach(b=>b.onclick=()=>{setScene(b.dataset.scene);$('sbody').querySelectorAll('.sw').forEach(x=>x.setAttribute('aria-pressed',x===b))});
  $('sSound').onchange=e=>{soundOn=e.target.checked;LS.set('sound',soundOn);clack()};
  $('sNick').onchange=e=>{setNick(e.target.value);renderHome()};
};
