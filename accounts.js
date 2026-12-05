'use strict';
const CLOUD_SCHEMA=1;
const SUPABASE_URL='https://ctwjextosdifgjfhegui.supabase.co';
const SUPABASE_KEY='sb_publishable_GPNKCxLpUxga6bkh_YRTNQ_viKL9Uq0';
const CLOUD_FIELDS='game_state,schema_version,updated_at';
const CLOUD_PERIOD=20_000;
let cloudClient,cloudClientPromise,playerAccount,cloudPlay,conflictOffer;
let sessionGeneration=0;
let accountStatus='';
const accountKey=id=>SAVE_KEY+':account:'+id;
const online=()=>navigator.onLine!==false;

function loadAccountClient(){
  if(!cloudClientPromise){
    cloudClientPromise=import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm')
      .then(async ({createClient})=>{
        cloudClient=createClient(SUPABASE_URL,SUPABASE_KEY,{
          auth:{flowType:'pkce',persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}
        });
        cloudClient.auth.onAuthStateChange((_event,session)=>setPlayerAccount(session?.user??null));
        const callback=new URL(location.href);
        if(callback.searchParams.has('code')||callback.searchParams.has('error')||callback.hash.includes('error=')){
          const {data,error}=await cloudClient.auth.getSession();
          if(error||!data?.session)showSaveStatus('Google sign-in could not finish. You can try again or play as a guest.');
        }
        return cloudClient;
      }).catch(error=>{cloudClientPromise=null;throw error});
  }
  return cloudClientPromise;
}
function setPlayerAccount(user){
  if(cloudPlay&&user?.id!==cloudPlay.id){
    if(ownsSession)save();
    leaveSession();
  }
  if(playerAccount?.id!==user?.id)clearConflict();
  playerAccount=user;
  const name=user?.user_metadata?.full_name||user?.email||'Google player';
  $('playerName').textContent=user?String(name).slice(0,120):'Guest Mode';
  $('playAccount').hidden=!user;
  $('welcomeSignOut').hidden=!user;
  $('googleLogin').hidden=Boolean(user);
  renderCloudStatus();
}
function renderCloudStatus(status=accountStatus){
  accountStatus=status;
  const indicator=$('cloudStatus');
  indicator.textContent=status;
  indicator.hidden=!cloudPlay||!status;
  const detail=$('profileCloudStatus');
  if(detail)detail.textContent=cloudPlay?(status||'Ready to sync'):'Guest save · This browser';
}
function clearConflict(){
  conflictOffer=null;
  $('saveConflict').hidden=true;
}
async function signInGoogle(){
  if(playerAccount)return;
  const button=$('googleLogin');
  button.disabled=true;
  if(started)toast('Opening Google sign-in…');
  else showSaveStatus('Opening Google sign-in…');
  try{
    if(ownsSession&&!save())return;
    const api=await loadAccountClient();
    const redirectTo=new URL('/',location.href).href;
    const {error}=await api.auth.signInWithOAuth({provider:'google',options:{redirectTo}});
    if(error)throw error;
  }catch{
    const message='Google sign-in could not start. Check your connection and try again.';
    if(started)toast(message);
    else showSaveStatus(message);
  }finally{button.disabled=false}
}
async function signOutPlayer(){
  if(!playerAccount||!cloudClient)return;
  if(ownsSession&&!save())return;
  if(cloudPlay)await syncCloud(cloudPlay);
  leaveSession();
  try{
    const {error}=await cloudClient.auth.signOut({scope:'local'});
    if(error)throw error;
    setPlayerAccount(null);
    showSaveStatus('Signed out. Saved progress was kept.');
  }catch{
    showSaveStatus('Sign-out could not finish. Try again when connected.');
  }
}

function cacheCloud(context){
  localStorage.setItem(accountKey(context.id),JSON.stringify(context.record));
}
function readAccountCache(id){
  const raw=localStorage.getItem(accountKey(id));
  if(!raw)return null;
  const record=JSON.parse(raw);
  record.game=decodeGame(record.game);
  if(typeof record.dirty!=='boolean'||(record.basis!==null&&typeof record.basis!=='string')||
     (record.pending!==null&&typeof record.pending!=='string'))throw Error('Invalid account cache');
  return record;
}
function checkCloudRow(row){
  if(row===null)return null;
  if(row.schema_version!==CLOUD_SCHEMA||typeof row.updated_at!=='string'||!Number.isFinite(Date.parse(row.updated_at))){
    throw Error('Incompatible cloud save');
  }
  return {game:decodeGame(row.game_state),basis:row.updated_at,writeId:row.game_state._cloudWriteId};
}
function saveQuery(context){
  return context.api.from('player_saves');
}
async function readCloud(context){
  const {data,error}=await saveQuery(context).select(CLOUD_FIELDS).eq('user_id',context.id)
    .abortSignal(AbortSignal.timeout(10000)).maybeSingle();
  if(error)throw error;
  return checkCloudRow(data);
}
function showCloudConflict(context,remote){
  conflictOffer={id:context.id,basis:remote?.basis??null};
  $('conflictSummary').textContent='This browser: '+monthLabel(context.record.game.month)+' · '+fmt(context.record.game.cash)+
    (remote?' cash. Cloud: '+monthLabel(remote.game.month)+' · '+fmt(remote.game.cash)+' cash.':' cash. The previous cloud save is missing.');
  $('chooseCloud').hidden=!remote;
  $('saveConflict').hidden=false;
  showSaveStatus('Both saves were kept. Choose which progress to continue.');
}
function hasGuestProgress(game){
  return game.month>1||game.monthElapsed>0||game.cash!==2500000||Object.values(game.actions).some(Boolean);
}
async function prepareCloud(context,resolution){
  const local=readAccountCache(context.id);
  context.record=local;
  let remote;
  try{remote=await readCloud(context)}catch(error){
    if(error.message==='Incompatible cloud save'||error.message==='Invalid save')throw error;
    if(!local||resolution)throw Error('Connect to the internet to load this account. You can still play as a guest.');
    renderCloudStatus(online()?'Sync Failed':'Offline');
    return local.game;
  }
  if(!sameCloudSession(context))return null;
  const revision=remote?.basis??null;
  if(local?.dirty&&local.basis!==revision&&(!local.pending||remote?.writeId!==local.pending)){
    const canResolve=resolution&&conflictOffer?.id===context.id&&conflictOffer.basis===revision;
    if(!canResolve){showCloudConflict(context,remote);return null}
    if(resolution==='local'){
      context.record={...local,basis:revision,pending:null};
      cacheCloud(context);
      return local.game;
    }
  }else if(local?.dirty){
    context.record={...local,basis:revision,pending:null};
    cacheCloud(context);
    return local.game;
  }
  if(remote){
    context.record={game:remote.game,basis:revision,pending:null,dirty:false};
  }else{
    let game=local?.game??initFinance(newGame());
    if(!local){
      let guest;
      try{guest=readGame()}catch{/* The unchanged guest slot remains available. */}
      if(guest&&hasGuestProgress(guest)&&confirm('Copy the progress from Guest Mode into this Google account? Your guest save will stay on this device.')){
        game=guest;
      }
    }
    context.record={game,basis:null,pending:null,dirty:true};
  }
  cacheCloud(context);
  renderCloudStatus(context.record.dirty?'Saving':'Saved to Cloud');
  return context.record.game;
}
function sameCloudSession(context){
  return cloudPlay===context&&playerAccount?.id===context.id;
}
function scheduleCloud(context,urgent=false,delay=null){
  if(!sameCloudSession(context)||!ownsSession||!context.record.dirty)return;
  if(delay===null&&urgent&&context.retrying)return;
  if(!online()){
    renderCloudStatus('Offline');
    return;
  }
  if(context.inFlight)return;
  if(context.timer!==null&&!urgent&&delay===null)return;
  clearTimeout(context.timer);
  context.timer=setTimeout(()=>{
    context.timer=null;
    void syncCloud(context);
  },delay??(urgent?750:CLOUD_PERIOD));

}
async function syncCloud(context){
  if(!sameCloudSession(context)||!ownsSession||!context.record.dirty)return;
  if(context.inFlight)return context.inFlight;
  if(!online()){renderCloudStatus('Offline');return}
  clearTimeout(context.timer);
  context.timer=null;
  context.inFlight=Promise.resolve().then(async()=>{
    try{
      if(context.record.pending){
        // A timed-out write may have reached the database. Read back its ID first.
        const observed=await readCloud(context);
        if(!sameCloudSession(context)||!ownsSession)return;
        if(observed?.writeId===context.record.pending)context.record.basis=observed.basis;
        else if((observed?.basis??null)!==context.record.basis){
          leaveSession();
          showCloudConflict(context,observed);
          return;
        }
      }
      if(!sameCloudSession(context)||!ownsSession)return;
      const basis=context.record.basis;
      const writeId=crypto.randomUUID();
      const stateAtWrite=JSON.stringify(context.record.game);
      const payload={game_state:{...JSON.parse(stateAtWrite),_cloudWriteId:writeId},schema_version:CLOUD_SCHEMA,
        updated_at:new Date(Math.max(Date.now(),basis?Date.parse(basis)+1:0)).toISOString()};
      context.record.pending=writeId;
      cacheCloud(context);
      renderCloudStatus('Saving');
      const query=basis===null
        ?saveQuery(context).upsert({user_id:context.id,...payload},{onConflict:'user_id',ignoreDuplicates:true})
        :saveQuery(context).update(payload).eq('user_id',context.id).eq('updated_at',basis);
      const {data,error}=await query.select(CLOUD_FIELDS).abortSignal(AbortSignal.timeout(10000)).maybeSingle();
      if(!sameCloudSession(context)||!ownsSession)return;
      if(error&&error.code!=='23505')throw error;
      if(!data){
        const remote=await readCloud(context);
        if(!sameCloudSession(context)||!ownsSession)return;
        leaveSession();
        showCloudConflict(context,remote);
        return;
      }
      const saved=checkCloudRow(data);
      context.record.basis=saved.basis;
      context.record.pending=null;
      context.record.dirty=JSON.stringify(context.record.game)!==stateAtWrite;
      cacheCloud(context);
      context.retrying=false;
      renderCloudStatus('Saved to Cloud');
    }catch{
      if(sameCloudSession(context)&&ownsSession){
        context.retrying=true;
        renderCloudStatus(online()?'Sync Failed':'Offline');
      }
    }finally{
      context.inFlight=null;
      if(sameCloudSession(context)&&ownsSession&&context.record.dirty){
        scheduleCloud(context,false,context.retrying?30000:CLOUD_PERIOD);
      }
    }
  });
  return context.inFlight;
}

