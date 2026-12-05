'use strict';
const AUDIO_PREFS_KEY='start-deal-audio-v1';
function readAudioPrefs(){
  const defaults={volume:55,effects:true,ambient:true,muted:true};
  try{
    const stored=JSON.parse(localStorage.getItem(AUDIO_PREFS_KEY));
    if(!stored)return defaults;
    return {
      volume:Number.isFinite(stored.volume)?Math.max(0,Math.min(100,stored.volume)):defaults.volume,
      effects:typeof stored.effects==='boolean'?stored.effects:defaults.effects,
      ambient:typeof stored.ambient==='boolean'?stored.ambient:defaults.ambient,
      muted:typeof stored.muted==='boolean'?stored.muted:defaults.muted
    };
  }catch{return defaults}
}
const audioPrefs=readAudioPrefs();
let audioContext,masterBus,effectsBus,ambientBus,cityBed;
let cueEnd=0,nextTraffic=0,buttonAt=-Infinity;
const activeCues=new Set();
const gameAudio={
  button:[[275,.045,.025]],
  engineStart:[[58,.17,.06],[84,.11,.04]],vehicleDoor:[[93,.07,.075]],
  vehicleBrake:[[174,.09,.038],[114,.12,.029]],horn:[[427,.23,.085],[339,.12,.05]],
  vehiclePurchase:[[321,.105,.062],[445,.15,.059],[588,.12,.044]],refill:[[398,.08,.056],[501,.10,.055]],
  month:[[294,.08,.07],[392,.09,.065]],
  rent:[[440,.07,.105],[587,.08,.085],[698,.12,.06]],
  cash:[[540,.08,.10],[720,.08,.07]],
  growth:[[370,.095,.095],[494,.12,.07]],
  purchase:[[220,.09,.11],[330,.10,.06]],
  sale:[[330,.08,.10],[440,.12,.075]],
  construction:[[247,.07,.09],[370,.09,.085],[494,.13,.06]],
  achievement:[[330,.11,.10],[415,.10,.085],[494,.12,.08],[660,.18,.07]],
  loss:[[277,.09,.05],[233,.14,.045]]
};
function primeAudio(){
  if(document.hidden||audioPrefs.muted||audioPrefs.volume===0||(!audioPrefs.effects&&!audioPrefs.ambient))return;
  try{
    if(!audioContext){
      const Audio=window.AudioContext||window.webkitAudioContext;
      if(!Audio)return;
      audioContext=new Audio();
      masterBus=audioContext.createGain();
      effectsBus=audioContext.createGain();
      ambientBus=audioContext.createGain();
      effectsBus.connect(masterBus);
      ambientBus.connect(masterBus);
      masterBus.connect(audioContext.destination);
    }
    syncAudio();
  }catch{/* Audio is optional when a browser cannot start an output device. */}
}
function audioLevel(bus,value){
  const now=audioContext.currentTime;
  bus.gain.cancelScheduledValues(now);
  bus.gain.setTargetAtTime(value,now,.025);
}
function clearCues(){
  for(const source of activeCues){
    try{source.stop()}catch{/* The source may already have ended. */}
  }
  activeCues.clear();
  cueEnd=0;
}
function syncAudio(){
  if(!audioContext)return;
  const audible=started&&!document.hidden&&gameplayFocused&&!audioPrefs.muted&&audioPrefs.volume>0;
  audioLevel(masterBus,audible?audioPrefs.volume/100:0);
  if(!audible||!audioPrefs.effects)clearCues();
  audioLevel(effectsBus,audioPrefs.effects?1:0);
  audioLevel(ambientBus,audible&&audioPrefs.ambient&&!dialogOpen?.13:0);
  if(audible&&(audioPrefs.effects||audioPrefs.ambient)){
    if(audioContext.state==='suspended'||audioContext.state==='interrupted')audioContext.resume().catch(()=>{});
    if(audioPrefs.ambient&&!dialogOpen&&!cityBed)startCityBed();
  }else if(audioContext.state==='running')audioContext.suspend().catch(()=>{});
}
function startCityBed(){
  try{
    const length=audioContext.sampleRate*2;
    const buffer=audioContext.createBuffer(1,length,audioContext.sampleRate);
    const samples=buffer.getChannelData(0);
    // A dedicated deterministic noise generator keeps sound independent of market prices.
    let seed=713,smoothed=0;
    for(let i=0;i<length;i++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      smoothed=smoothed*.88+(seed/2147483648-1)*.12;
      samples[i]=smoothed*.15;
    }
    const filter=audioContext.createBiquadFilter();
    filter.type='lowpass';
    filter.frequency.value=440;
    const source=audioContext.createBufferSource();
    source.buffer=buffer;
    source.loop=true;
    source.connect(filter);
    filter.connect(ambientBus);
    source.start();
    cityBed=source;
  }catch{/* The settlement and HUD remain available without the ambient bed. */}
}
function tone(frequency,duration,level,at,bus,endFrequency=frequency){
  const oscillator=audioContext.createOscillator();
  const envelope=audioContext.createGain();
  oscillator.type='sine';
  oscillator.frequency.setValueAtTime(frequency,at);
  oscillator.frequency.linearRampToValueAtTime(endFrequency,at+duration);
  envelope.gain.setValueAtTime(.0001,at);
  envelope.gain.linearRampToValueAtTime(level,at+Math.min(duration*.35,.05));
  envelope.gain.exponentialRampToValueAtTime(.0001,at+duration);
  oscillator.connect(envelope);
  envelope.connect(bus);
  if(bus===effectsBus)activeCues.add(oscillator);
  oscillator.onended=()=>{activeCues.delete(oscillator);oscillator.disconnect();envelope.disconnect()};
  oscillator.start(at);
  oscillator.stop(at+duration+.01);
}
function playCue(...keys){
  if(audioContext?.state!=='running'||!started||document.hidden||!gameplayFocused||
     audioPrefs.muted||!audioPrefs.effects||audioPrefs.volume===0)return;
  const now=audioContext.currentTime;
  const button=keys[0]==='button';
  if(button&&(now<buttonAt+.12||now<cueEnd))return;
  if(button)buttonAt=now;
  const end=now+1.2;
  let at=Math.max(now,cueEnd);
  for(const key of new Set(keys)){
    for(const [frequency,duration,level] of gameAudio[key]){
      if(at+duration>end)return;
      try{tone(frequency,duration,level,at,effectsBus)}catch{return}
      at+=duration+.018;
      cueEnd=at;
    }
  }
}
function updateCityAudio(){
  if(audioContext?.state!=='running'||!started||dialogOpen||document.hidden||
     !gameplayFocused||audioPrefs.muted||!audioPrefs.ambient||audioPrefs.volume===0)return;
  const now=audioContext.currentTime;
  if(now<nextTraffic)return;
  nextTraffic=now+15;
  try{tone(85,1.35,.073,now,ambientBus,52)}catch{/* Optional passing-vehicle sound. */}
}
function persistAudioPrefs(){
  try{localStorage.setItem(AUDIO_PREFS_KEY,JSON.stringify(audioPrefs))}catch{/* Keep preferences for this page. */}
  syncAudio();
}
function audioGesture(event){
  if(!event.isTrusted||(!started&&event.target?.id!=='play'))return;
  primeAudio();
}
document.addEventListener('click',audioGesture,true);
document.addEventListener('keydown',audioGesture,true);
document.addEventListener('click',event=>{
  if(event.isTrusted&&event.target?.closest?.('button'))playCue('button');
});
