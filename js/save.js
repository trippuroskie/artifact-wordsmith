/* Wordsmith saves: copies the player's progress to their Claude account, where only they can read it.
   Browser storage alone can be blocked or cleared inside claude.ai, so it is only a local copy.
   Saving to the account needs a signed-in player who may save on this artifact: its owner, an Editor or a
   Contributor. Everyone else (Viewers, Commenters, visitors on the public link) keeps the browser copy only. */
let saveWhere=LS.ok()?'device':'none';  // 'account' | 'device' | 'none'
const cloud={ref:null,dead:false,busy:{},want:{},tm:{}};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));

function setSaveWhere(w){saveWhere=w;const el=$('saveNote');if(el)el.textContent=SAVE_NOTE[w]}
const SAVE_NOTE={
  account:'Your stats, streak and games are saved to your Claude account, so they follow you to other devices. Only you can see them.',
  device:'Your stats, streak and games are saved in this browser only.',
  none:'This browser is not letting the game save, so your progress lasts only until you close it.'};

async function cloudStart(onLoad){
  setSaveWhere(saveWhere);
  if(!window.claude||!claude.use)return;
  let db=null,user=null;
  try{[db,user]=await Promise.all([claude.use('db'),claude.use('user')])}catch{}
  if(!db||!user)return;
  let uid=null,canWrite=null;
  try{uid=await user.id()}catch{}
  try{canWrite=await user.can('data.write')}catch{}
  if(!uid||canWrite===false)return;
  cloud.ref=k=>db.doc(`data/users/${uid}/${k}`);
  const timeout=new Promise(r=>setTimeout(()=>r(null),10000));
  const snaps=await Promise.all(SYNCED.map(k=>Promise.race([cloud.ref(k).get(),timeout]).catch(()=>null)));
  const changed=[];
  SYNCED.forEach((k,n)=>{
    const s=snaps[n];if(!s)return;
    const mine=LS.stamp(k),has=LS.has(k);
    if(s.exists){const d=s.data()||{},t=+d.t||0;
      if(t>mine){if(k==='game'&&screen==='game')return;LS.set(k,d.v,t);changed.push(k)}  // keep a game already being played
      else if(has&&mine>t)queue(k)}
    else if(has&&!s.metadata.fromCache)queue(k)});
  LS.onSet=queue;
  if(canWrite)setSaveWhere('account');
  if(changed.length)onLoad(changed);
}
function queue(k){
  if(cloud.dead||!cloud.ref)return;
  cloud.want[k]=true;clearTimeout(cloud.tm[k]);cloud.tm[k]=setTimeout(()=>flush(k),300)}
async function flush(k){
  if(cloud.busy[k]||!cloud.want[k]||cloud.dead)return;
  cloud.want[k]=false;cloud.busy[k]=true;
  const body={v:LS.get(k,null),t:LS.stamp(k)||Date.now()};
  try{
    try{await cloud.ref(k).set(body)}
    catch(e){if(e&&e.code==='unavailable'){await sleep(400+Math.random()*800);await cloud.ref(k).set(body)}else throw e}
    if(saveWhere!=='account')setSaveWhere('account');
  }catch(e){
    const c=e&&e.code;
    // Refused (this viewer may not save here) or the store is gone: stop trying for this visit
    if(c==='invalid_argument'||c==='not_granted'||c==='revoked'||c==='capability_disabled'||c==='capability_removed'){cloud.dead=true;setSaveWhere(LS.ok()?'device':'none')}
    else cloud.want[k]=true;  // try again with the next save
  }
  cloud.busy[k]=false;
  if(cloud.want[k]&&!cloud.dead)queue(k);
}
// Send anything still waiting when the player leaves or switches away
addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')for(const k in cloud.tm){clearTimeout(cloud.tm[k]);flush(k)}});
