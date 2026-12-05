'use strict';

let driving=null,vehicleDestination=null,doorPulse=null;
let nextDrivePaint=0,lastImpact=-Infinity,lastBrake=-Infinity;
let showroomPreview=null;
const touchDrive={};
let vehicleTrees;
const nearDistance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function nearFacility(point=player){
  return FUEL_STATIONS.find(station=>nearDistance(station,point)<2.1);
}
function vehicleContext(){
  const parked=state.vehicles.find(car=>nearDistance(car,player)<1.14);
  if(parked)return {type:'enter',name:VEHICLE_MODELS[parked.model].name,hint:'Enter vehicle',car:parked};
  if(nearDistance(SHOWROOM,player)<1.7)return {type:'showroom',name:SHOWROOM.name,hint:'Browse vehicles'};
  const station=nearFacility();
  if(station)return {type:'station',name:station.name,hint:'Fuel and service',station};
  return null;
}
function interactVehicle(context){
  if(!context)return false;
  if(context.type==='enter')enterVehicle(context.car);
  if(context.type==='showroom')showShowroom();
  if(context.type==='station')showService();
  return true;
}
function parkBay(except=null){
  return VEHICLE_BAYS.find(bay=>!state.vehicles.some(vehicle=>vehicle!==except&&nearDistance(bay,vehicle)<vehicleRadius(vehicle)+.48)&&
    !obstacles().some(box=>insideBox(bay.x,bay.y,box)));
}
function clearTouchDrive(){
  for(const name of Object.keys(touchDrive))delete touchDrive[name];
  for(const button of $('driveHud').querySelectorAll('.pressed'))button.classList.remove('pressed');
}
function enterVehicle(car){
  if(!started||dialogOpen||driving||!state.vehicles.includes(car)||nearDistance(car,player)>=1.14)return;
  resetInput();
  driving={car,speed:0,steer:0,wheel:0,braking:false};
  vehicleDestination=null;
  doorPulse={id:car.id,until:worldTime+.53};
  player.x=car.x;player.y=car.y;
  document.body.classList.add('driving');
  $('driveHud').hidden=false;
  nextDrivePaint=0;
  paintDrive();
  showNear();
  playCue('vehicleDoor','engineStart');
}
function safeExit(car){
  const r=vehicleRadius(car)+.31;
  const side={x:Math.cos(car.heading),y:-Math.sin(car.heading)};
  const forward={x:Math.sin(car.heading),y:Math.cos(car.heading)};
  for(const offset of [1,-1,1.38,-1.38,2,-2]){
    for(const direction of [side,forward]){
      const exit={x:car.x+direction.x*r*offset,y:car.y+direction.y*r*offset};
      if(!clearSegment(car,exit,obstacles())||state.vehicles.some(v=>nearDistance(v,exit)<vehicleRadius(v)+.15))continue;
      if(traffic.some(path=>nearDistance(followLoop(path,worldTime),exit)<.48))continue;
      return exit;
    }
  }
  return null;
}
function stopVehicleMode(){
  driving=null;vehicleDestination=null;clearTouchDrive();
  document.body.classList.remove('driving');
  $('driveHud').hidden=true;
  silenceVehicleAudio();
}
function leaveVehicle(){
  if(!driving||dialogOpen)return;
  if(Math.abs(driving.speed)*KMH_PER_UNIT_SPEED>7){toast('Brake before exiting.');return}
  const car=driving.car,exit=safeExit(car);
  if(!exit){toast('No safe space to exit here. Move the vehicle or use Garage recovery.');return}
  doorPulse={id:car.id,until:worldTime+.53};
  stopVehicleMode();resetInput();player.x=exit.x;player.y=exit.y;
  updateHUD();
  if(ownsSession){playCue('vehicleDoor');toast('Vehicle parked.')}
}
function roadAt(point){
  const old=point.x<34&&point.y<34&&map.roads.some(r=>
    (point.x>=r-.13&&point.x<=r+map.roadWidth+.13)||(point.y>=r-.13&&point.y<=r+map.roadWidth+.13));
  return old||CITY_ROADS.some(r=>point.x>=r.x-.12&&point.x<=r.x+r.w+.12&&point.y>=r.y-.12&&point.y<=r.y+r.h+.12);
}
function canDrive(car,x,y,heading=car.heading){
  const radius=vehicleRadius(car);
  const extent=VEHICLE_MODELS[car.model].length*.28;
  const clearance=VEHICLE_MODELS[car.model].width*.5+.058;
  if(x<radius||y<radius||x>CITY_SIZE-radius||y>CITY_SIZE-radius)return false;
  const boxes=obstacles();
  const body=[0,-extent,extent].map(at=>({x:x+Math.sin(heading)*at,y:y+Math.cos(heading)*at}));
  function hits(box){
    return body.some(p=>p.x+clearance>box.left&&p.x-clearance<box.right&&p.y+clearance>box.top&&p.y-clearance<box.bottom);
  }
  if(boxes.some(hits))return false;
  vehicleTrees??=[
    ...FUEL_STATIONS.map(fuelPump),
    ...scenery.filter(item=>item.kind==='tree'||item.kind==='palm'||item.kind==='lamp'),
    ...CITY_DISTRICTS.flatMap(d=>[0,3,6].map(i=>({x:d.x+.45+i*3.46,y:d.y-.42}))),
    ...Array.from({length:5},(_,i)=>({x:43+i*4.5,y:94}))
  ];
  if(vehicleTrees.some(tree=>body.some(p=>nearDistance(tree,p)<clearance+.115)))return false;
  if(state.vehicles.some(other=>other!==car&&body.some(p=>nearDistance(other,p)<vehicleRadius(other)*.66+clearance)))return false;
  if(traffic.some(path=>body.some(p=>nearDistance(followLoop(path,worldTime),p)<.29+clearance)))return false;
  return true;
}
function control(name,...codes){
  return touchDrive[name]!==undefined||codes.some(key=>keys[key]);
}
function paintDrive(){
  if(!driving)return;
  const {car,speed}=driving,spec=VEHICLE_MODELS[car.model];
  $('driveSpeed').textContent=Math.round(Math.abs(speed)*KMH_PER_UNIT_SPEED)+' km/h'+(speed<-.08?' · R':'');
  $('driveFuel').textContent=car.fuel.toFixed(1)+' / '+spec.tank+' L';
  $('driveService').hidden=!nearFacility(car)||Math.abs(speed)>.18;
  $('driveWaypoint').hidden=!vehicleDestination;
  if(vehicleDestination){
    const bearing=Math.atan2(vehicleDestination.x-car.x,vehicleDestination.y-car.y)-car.heading;
    const angle=Math.atan2(Math.sin(bearing),Math.cos(bearing));
    const arrow=Math.abs(angle)<.45?'↑':Math.abs(angle)>2.6?'↓':angle>0?'→':'←';
    $('driveWaypoint').textContent=arrow+' '+vehicleDestination.label+' · '+Math.round(nearDistance(car,vehicleDestination)*65)+' m';
  }
}
function stepVehicle(dt){
  if(!driving)return;
  const {car}=driving;
  const steer=(control('right','d','arrowright')?1:0)-(control('left','a','arrowleft')?1:0);
  const throttle=control('throttle','w','arrowup')?1:0;
  const brake=control('brake','s','arrowdown')?1:0;
  if(brake&&!driving.braking&&Math.abs(driving.speed)>1.25&&worldTime-lastBrake>.7){
    lastBrake=worldTime;playCue('vehicleBrake');
  }
  const result=driveTick(car,driving,{steer,throttle,brake,handbrake:control('handbrake',' ')},dt,canDrive,roadAt(car));
  if(result.gain)state.finance.opening.vehicleWear+=result.gain;
  if(result.impact&&worldTime-lastImpact>1.1){
    lastImpact=worldTime;playCue('vehicleBrake');toast('Impact · vehicle condition reduced');
  }
  player.x=car.x;player.y=car.y;
  if(vehicleDestination&&!target)target={x:vehicleDestination.x,y:vehicleDestination.y};
  if(vehicleDestination&&nearDistance(car,vehicleDestination)<2){vehicleDestination=null;clearRoute();toast('Destination reached. Park and exit to inspect.')}
  if(worldTime>=nextDrivePaint){
    nextDrivePaint=worldTime+.17;
    paintDrive();counter('worth',worth());
  }
  updateVehicleAudio(driving,throttle);
}
function chooseVehicleDestination(goal,lot){
  vehicleDestination={x:goal.x,y:goal.y,label:lot?.name??goal.label??'Waypoint'};
  route=[];
  target=goal;
  paintDrive();
  toast('Waypoint set. Follow the marker.');
}
function goVehiclePoint(point,label){
  close();
  if(driving){chooseVehicleDestination({...point,label});return}
  navigateWorld({...point,label,routeOnly:true});
}
function showShowroom(model='hatch',color='red'){
  if(!ownsSession||driving||nearDistance(SHOWROOM,player)>=1.7)return;
  const spec=VEHICLE_MODELS[model],existing=state.vehicles.some(car=>car.model===model);
  showroomPreview={model,color};
  open('<div class="eyebrow">VEHICLE DEALERSHIP</div><h2>'+SHOWROOM.name+'</h2>'+
    '<div class="market-filters"><label for="carModel">Model</label><select id="carModel">'+
    Object.entries(VEHICLE_MODELS).map(([id,item])=>'<option value="'+id+'" '+(id===model?'selected':'')+'>'+item.category+' · '+item.name+'</option>').join('')+
    '</select><label for="carColor">Exterior</label><select id="carColor">'+Object.entries(VEHICLE_COLORS).map(([key,name])=>'<option value="'+key+'" '+(key===color?'selected':'')+'>'+name+'</option>').join('')+'</select></div>'+
    '<div class="data">'+field('Purchase price',fmt(spec.price))+field('Fuel efficiency',spec.kmpl+' km/L')+
    field('Tank',spec.tank+' L')+field('Top speed',spec.top+' km/h')+
    field('Acceleration',spec.accel>=3?'Sport':spec.accel>=2.2?'Responsive':'Steady')+
    field('Monthly maintenance',fmt(spec.maintenance))+field('Immediate resale',fmt(Math.round(spec.price*.95)))+
    field('Monthly depreciation',Math.round(spec.depreciation*1000)/10+'%')+'</div>'+
    '<div class="actions">'+action('buyCar',existing?'Already in garage':'Purchase · '+fmt(spec.price),existing||state.cash<spec.price)+
    action('garageFromShop','My vehicles',false,true)+'</div>');
  $('carModel').onchange=e=>{showShowroom(e.target.value,color);$('carModel').focus()};
  $('carColor').onchange=e=>{showShowroom(model,e.target.value);$('carColor').focus()};
  $('buyCar').onclick=()=>{
    if(!ownsSession||nearDistance(SHOWROOM,player)>=1.7)return;
    const car=purchaseVehicle(state,model,color,parkBay());
    if(!car){toast('Vehicle unavailable or all showroom bays occupied.');return}
    updateHUD();
    if(ownsSession){showGarage(car.id);playCue('vehiclePurchase');toast('Vehicle purchased. Collect it from the parking bay.')}
  };
  $('garageFromShop').onclick=()=>showGarage();
}
function showGarage(id=state.vehicles[0]?.id){
  if(!ownsSession)return;
  const car=state.vehicles.find(vehicle=>vehicle.id===id),spec=car?VEHICLE_MODELS[car.model]:null;
  const stations=FUEL_STATIONS.map((station,i)=>'<button type="button" class="secondary" data-fuel="'+i+'">'+station.name+'</button>').join('');
  open('<h2>My vehicles</h2>'+
    (car?'<label for="garageVehicle">Vehicle</label><select id="garageVehicle">'+state.vehicles.map(v=>'<option value="'+v.id+'" '+(v.id===car.id?'selected':'')+'>'+VEHICLE_MODELS[v.model].name+' · #'+v.id+'</option>').join('')+'</select>'+
    '<div class="data">'+field('Category',spec.category)+field('Colour',VEHICLE_COLORS[car.color])+field('Purchase price',fmt(car.purchasePrice))+
    field('Current value',fmt(carValue(car)))+field('Resale proceeds',fmt(resalePrice(car)))+
    field('Condition',car.condition.toFixed(1)+'%')+field('Fuel',car.fuel.toFixed(1)+' / '+spec.tank+' L')+field('Odometer',car.odometer.toFixed(1)+' km')+
    field('Monthly maintenance',fmt(spec.maintenance))+'</div><div class="actions">'+
    action('locateVehicle','Navigate to vehicle',driving?.car===car)+action('recoverVehicle','Recover to showroom parking',false,true)+
    action('resellVehicle','Sell · '+fmt(resalePrice(car)),driving?.car===car,true)+'</div>':'<p>No vehicles owned yet.</p>')+
    '<h3>Destinations</h3><div class="actions" id="garageDestinations">'+action('locateShowroom',SHOWROOM.name,false,true)+stations+
    action('driveMap','Property market',false,true)+'</div>');
  $('locateShowroom').onclick=()=>goVehiclePoint(SHOWROOM,SHOWROOM.name);
  $('driveMap').onclick=showMarket;
  $('garageDestinations').onclick=e=>{
    const index=e.target.closest('[data-fuel]')?.dataset.fuel;
    if(index!==undefined)goVehiclePoint(FUEL_STATIONS[Number(index)],FUEL_STATIONS[Number(index)].name);
  };
  if(!car)return;
  $('garageVehicle').onchange=e=>{showGarage(Number(e.target.value));$('garageVehicle').focus()};
  $('locateVehicle').onclick=()=>{
    const foot=safeExit(car)??{x:car.x,y:car.y};
    goVehiclePoint(foot,spec.name);
  };
  $('recoverVehicle').onclick=()=>{
    if(!ownsSession||!state.vehicles.includes(car)||!confirm('Recover this vehicle to the showroom parking area?'))return;
    const bay=parkBay(car);
    if(!bay){toast('All showroom bays are occupied.');return}
    if(driving?.car===car){
      const exit=safeExit(car)??{x:SHOWROOM.x,y:SHOWROOM.y};
      stopVehicleMode();resetInput();player.x=exit.x;player.y=exit.y;
    }
    car.x=bay.x;car.y=bay.y;car.heading=Math.PI;
    updateHUD();
    if(ownsSession){showGarage(car.id);toast('Vehicle recovered to showroom parking.')}
  };
  $('resellVehicle').onclick=()=>{
    if(!ownsSession||driving?.car===car||!confirm('Sell '+spec.name+' for '+fmt(resalePrice(car))+'?'))return;
    const received=sellVehicle(state,car);
    if(!received)return;
    updateHUD();
    if(ownsSession){showGarage();showCashEffect(received,'Vehicle resale');playCue('sale','cash')}
  };
}
function showService(){
  if(!ownsSession)return;
  const car=driving?.car??state.vehicles.find(v=>nearDistance(v,player)<1.6&&nearFacility(v));
  const station=car?nearFacility(car):nearFacility();
  if(!station||driving&&Math.abs(driving.speed)>.18)return;
  const spec=car&&VEHICLE_MODELS[car.model];
  const refill=car?Math.max(1,Math.round((spec.tank-car.fuel)*FUEL_PRICE)):0;
  const repair=car?Math.max(1,Math.round((100-car.condition)*spec.wear*6)):0;
  open('<h2>'+station.name+'</h2>'+(car?'<p>'+spec.name+'</p><div class="data">'+field('Fuel',car.fuel.toFixed(1)+' L')+field('Condition',car.condition.toFixed(1)+'%')+
    '</div><div class="actions">'+action('refillCar','Refuel · '+fmt(refill),spec.tank-car.fuel<.01||state.cash<refill)+
    action('repairCar','Repair · '+fmt(repair),100-car.condition<.01||state.cash<repair,true)+'</div>':'<p>Bring an owned vehicle to the service bay.</p>'));
  if(!car)return;
  for(const [id,service] of [['refillCar','fuel'],['repairCar','repair']]){
    $(id).onclick=()=>{
      if(!ownsSession||!nearFacility(car))return;
      const bill=serviceVehicle(state,car,service);
      if(!bill)return;
      updateHUD();
      if(ownsSession){showService();paintDrive();playCue(service==='fuel'?'refill':'vehiclePurchase');toast('Paid '+fmt(bill))}
    };
  }
}
function bindDriveControls(){
  for(const button of $('driveHud').querySelectorAll('[data-drive]')){
    const controlName=button.dataset.drive;
    button.addEventListener('pointerdown',event=>{
      if(!driving||dialogOpen||event.button!==0)return;
      event.preventDefault();
      button.setPointerCapture?.(event.pointerId);
      touchDrive[controlName]=event.pointerId;
      button.classList.add('pressed');
    });
    const release=event=>{
      if(touchDrive[controlName]===event.pointerId)delete touchDrive[controlName];
      button.classList.remove('pressed');
    };
    for(const name of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(name,release);
  }
  $('driveHorn').onclick=()=>{if(driving&&!dialogOpen)playCue('horn')};
  $('driveExit').onclick=leaveVehicle;
  $('driveService').onclick=showService;
  $('driveGarage').onclick=()=>showGarage(driving?.car.id);
}
