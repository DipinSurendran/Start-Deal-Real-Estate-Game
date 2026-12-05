'use strict';

let motorAudio=null;
function silenceVehicleAudio(){
  if(!motorAudio)return;
  audioLevel(motorAudio.level,0);
}
function updateVehicleAudio(motion,throttle){
  if(audioContext?.state!=='running'||!started||dialogOpen||document.hidden||!gameplayFocused||
     audioPrefs.muted||!audioPrefs.effects||motion.car.fuel<=0){
    silenceVehicleAudio();
    return;
  }
  if(!motorAudio){
    const motor=audioContext.createOscillator(),rolling=audioContext.createOscillator();
    const blend=audioContext.createGain(),filter=audioContext.createBiquadFilter(),level=audioContext.createGain();
    level.gain.value=0;
    motor.type='triangle';rolling.type='sawtooth';blend.gain.value=.15;
    filter.type='lowpass';filter.frequency.value=160;
    motor.connect(filter);rolling.connect(blend);blend.connect(filter);
    filter.connect(level);level.connect(effectsBus);
    motor.start();rolling.start();
    motorAudio={motor,rolling,filter,level};
  }
  const now=audioContext.currentTime,speed=Math.abs(motion.speed);
  const rpm=36+speed*11+throttle*24;
  motorAudio.motor.frequency.setTargetAtTime(rpm,now,.055);
  motorAudio.rolling.frequency.setTargetAtTime(22+speed*8,now,.07);
  motorAudio.filter.frequency.setTargetAtTime(98+speed*26,now,.08);
  audioLevel(motorAudio.level,.027+Math.min(.021,speed*.0028)+throttle*.012);
}
