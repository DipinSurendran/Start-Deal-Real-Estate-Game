'use strict';

const VEHICLE_MODELS={
  moto:{category:'Motorcycle',name:'Kera M125',price:78000,tank:10,kmpl:48,maintenance:230,top:94,accel:2.9,brake:5.3,steer:2.4,width:.23,length:.59,roof:.09,wear:5,depreciation:.014},
  hatch:{category:'Hatchback',name:'Mistral City',price:320000,tank:35,kmpl:21,maintenance:650,top:121,accel:2.1,brake:4.8,steer:2.05,width:.36,length:.72,roof:.17,wear:6,depreciation:.016},
  sedan:{category:'Sedan',name:'Mistral Meridian',price:560000,tank:43,kmpl:18,maintenance:950,top:146,accel:2.4,brake:4.9,steer:1.8,width:.39,length:.86,roof:.15,wear:7,depreciation:.017},
  compact:{category:'Compact SUV',name:'Kera Ridge',price:780000,tank:48,kmpl:16,maintenance:1250,top:153,accel:2.35,brake:4.75,steer:1.75,width:.41,length:.86,roof:.20,wear:8,depreciation:.017},
  premium:{category:'Premium SUV',name:'Kera Crest',price:1490000,tank:65,kmpl:12,maintenance:2400,top:171,accel:2.65,brake:4.9,steer:1.51,width:.46,length:1.00,roof:.23,wear:10,depreciation:.019},
  luxury:{category:'Luxury car',name:'Aster Royale',price:2330000,tank:68,kmpl:11,maintenance:3800,top:196,accel:3.1,brake:5.3,steer:1.59,width:.43,length:1.04,roof:.15,wear:12,depreciation:.021},
  sport:{category:'Sports car',name:'Aster Arrow',price:3150000,tank:58,kmpl:9,maintenance:5400,top:228,accel:3.8,brake:6.1,steer:1.9,width:.44,length:.94,roof:.105,wear:14,depreciation:.023},
  pickup:{category:'Commercial pickup truck',name:'Kera Haul',price:690000,tank:57,kmpl:14,maintenance:1150,top:116,accel:1.9,brake:4.4,steer:1.44,width:.46,length:1.06,roof:.205,wear:8,depreciation:.015}
};
const VEHICLE_COLORS={red:'Sunset red',trim:'Pearl white',teal:'Lagoon teal',ink:'Graphite',blue:'Ocean blue'};
const SHOWROOM={name:'Palm Bay Motor House',x:28.30,y:3.88,building:{left:27.12,right:31.83,top:2.26,bottom:3.43}};
const VEHICLE_BAYS=[
  {x:26.9,y:6.76},{x:27.95,y:6.76},{x:29.03,y:7.26},{x:30.18,y:7.26},
  {x:31.32,y:7.26},{x:26.85,y:8.68},{x:27.98,y:8.68},{x:29.15,y:8.68}
];
const FUEL_STATIONS=[
  {name:'Palm Bay Auto Service',x:28.12,y:6.78},
  {name:'Spice Exchange Fuel',x:64.92,y:34.94},
  {name:'Countryside Fuel Stop',x:40.8,y:68.95}
];
const FUEL_PRICE=108;
const fuelPump=station=>({x:station.x-.64,y:station.y-.30});
const VEHICLE_MONTH_FIELDS=['vehiclePurchases','vehicleSales','vehicleFees','vehicleFuel','vehicleService','vehicleWear'];
const VEHICLE_REPORT_FIELDS=[...VEHICLE_MONTH_FIELDS,'vehicleMaintenance','vehicleDepreciation','vehicleAssetValue'];
const ODOMETER_PER_UNIT=.065;
const KMH_PER_UNIT_SPEED=21;
const limit=(value,min,max)=>Math.max(min,Math.min(max,value));

function fleetValue(game){return (game.vehicles??[]).reduce((total,vehicle)=>total+carValue(vehicle),0)}
function carValue(vehicle){
  const spec=VEHICLE_MODELS[vehicle.model];
  return Math.round(spec.price*Math.max(.30,Math.pow(1-spec.depreciation,vehicle.age))*(.56+.44*vehicle.condition/100));
}
function resalePrice(vehicle){return Math.round(carValue(vehicle)*.95)}
function vehicleRadius(vehicle){
  const spec=VEHICLE_MODELS[vehicle.model];
  return Math.hypot(spec.length,spec.width)/2+.035;
}
function decodeFleet(data){
  if(data.vehicles===undefined){
    if(data.worldVersion===3)throw new Error('Invalid vehicle save');
    return {vehicles:[],nextVehicleId:1};
  }
  if(!Array.isArray(data.vehicles)||data.vehicles.length>VEHICLE_BAYS.length||
      !Number.isSafeInteger(data.nextVehicleId)||data.nextVehicleId<1)throw new Error('Invalid vehicle save');
  const ids=new Set(),models=new Set();
  const vehicles=data.vehicles.map(vehicle=>{
    if(!vehicle||!Object.hasOwn(VEHICLE_MODELS,vehicle.model)||!Object.hasOwn(VEHICLE_COLORS,vehicle.color)||
      !Number.isSafeInteger(vehicle.id)||vehicle.id<1||vehicle.id>=data.nextVehicleId||
      ids.has(vehicle.id)||models.has(vehicle.model))throw new Error('Invalid vehicle save');
    ids.add(vehicle.id);models.add(vehicle.model);
    const spec=VEHICLE_MODELS[vehicle.model];
    for(const key of ['x','y','heading','fuel','condition','age','odometer','purchasePrice']){
      if(!Number.isFinite(vehicle[key]))throw new Error('Invalid vehicle save');
    }
    if(vehicle.x<0||vehicle.x>CITY_SIZE||vehicle.y<0||vehicle.y>CITY_SIZE||vehicle.fuel<0||vehicle.fuel>spec.tank||
        vehicle.condition<0||vehicle.condition>100||!Number.isSafeInteger(vehicle.age)||vehicle.age<0||
        vehicle.odometer<0||vehicle.purchasePrice!==spec.price)throw new Error('Invalid vehicle save');
    return {
      id:vehicle.id,model:vehicle.model,color:vehicle.color,purchasePrice:vehicle.purchasePrice,age:vehicle.age,
      condition:vehicle.condition,fuel:vehicle.fuel,odometer:vehicle.odometer,x:vehicle.x,y:vehicle.y,heading:vehicle.heading
    };
  });
  return {vehicles,nextVehicleId:data.nextVehicleId};
}
function settleVehicleMonth(game){
  const before=fleetValue(game);
  let maintenance=0;
  for(const vehicle of game.vehicles??[]){
    vehicle.age++;
    maintenance+=VEHICLE_MODELS[vehicle.model].maintenance;
  }
  return {maintenance,depreciation:fleetValue(game)-before};
}
function purchaseVehicle(game,model,color,bay){
  const spec=VEHICLE_MODELS[model];
  if(!Object.hasOwn(VEHICLE_MODELS,model)||!Object.hasOwn(VEHICLE_COLORS,color)||!bay||
    game.cash<spec.price||game.vehicles.some(vehicle=>vehicle.model===model))return null;
  const vehicle={id:game.nextVehicleId++,model,color,purchasePrice:spec.price,age:0,condition:100,
    fuel:spec.tank,odometer:0,x:bay.x,y:bay.y,heading:Math.PI};
  game.vehicles.push(vehicle);
  game.cash-=spec.price;
  game.finance.opening.investment+=spec.price;
  game.finance.opening.vehiclePurchases+=spec.price;
  return vehicle;
}
function sellVehicle(game,vehicle){
  const index=game.vehicles.indexOf(vehicle);
  if(index<0)return 0;
  const current=carValue(vehicle),cash=resalePrice(vehicle),fee=current-cash;
  game.vehicles.splice(index,1);
  game.cash+=cash;
  const ledger=game.finance.opening;
  ledger.saleProceeds+=current;
  ledger.saleFees+=fee;
  ledger.vehicleFees+=fee;
  ledger.vehicleSales+=cash;
  return cash;
}
function serviceVehicle(game,vehicle,service){
  if(!game.vehicles.includes(vehicle))return 0;
  const spec=VEHICLE_MODELS[vehicle.model];
  const fuel=service==='fuel';
  const needed=fuel?spec.tank-vehicle.fuel:100-vehicle.condition;
  if(needed<.01)return 0;
  const bill=Math.max(1,Math.round(needed*(fuel?FUEL_PRICE:spec.wear*6)));
  if(game.cash<bill)return 0;
  const before=carValue(vehicle);
  game.cash-=bill;
  const ledger=game.finance.opening;
  if(fuel){vehicle.fuel=spec.tank;ledger.vehicleFuel+=bill}
  else{
    vehicle.condition=100;ledger.vehicleService+=bill;
    ledger.vehicleWear+=carValue(vehicle)-before;
  }
  return bill;
}
function driveTick(vehicle,motion,controls,dt,canMove,onRoad){
  const spec=VEHICLE_MODELS[vehicle.model];
  const top=spec.top/KMH_PER_UNIT_SPEED*(onRoad?1:.48)*(.64+.36*vehicle.condition/100);
  const reverseTop=Math.min(1.35,top*.24);
  let speed=motion.speed;
  const accelerating=vehicle.fuel>0&&controls.throttle>0;
  if(controls.handbrake)speed=Math.sign(speed)*Math.max(0,Math.abs(speed)-spec.brake*1.8*dt);
  else if(controls.brake>0&&speed>.07)speed=Math.max(0,speed-spec.brake*controls.brake*dt);
  else if(controls.brake>0&&vehicle.fuel>0)speed=Math.max(-reverseTop,speed-spec.accel*.62*controls.brake*dt);
  else if(accelerating)speed=Math.min(top,speed+spec.accel*controls.throttle*dt);
  else speed=Math.sign(speed)*Math.max(0,Math.abs(speed)-dt*(onRoad?.58:1.13));
  if(speed>top)speed=Math.max(top,speed-dt*2);
  const turn=Math.min(1,Math.abs(speed)*.67)*spec.steer*(1-.47*Math.min(1,Math.abs(speed)/top));
  const heading=vehicle.heading+controls.steer*turn*Math.sign(speed)*dt*(controls.handbrake?1.38:1);
  let x=vehicle.x+Math.sin(heading)*speed*dt,y=vehicle.y+Math.cos(heading)*speed*dt;
  const before=carValue(vehicle);
  let impact=false;
  if(Math.abs(speed)>0&&!canMove(vehicle,x,y,heading)){
    impact=Math.abs(speed)>.9;
    if(impact)vehicle.condition=Math.max(10,vehicle.condition-Math.min(4,Math.abs(speed)*.32));
    x=vehicle.x;y=vehicle.y;speed=0;
  }
  const distance=Math.hypot(x-vehicle.x,y-vehicle.y),km=distance*ODOMETER_PER_UNIT;
  vehicle.x=x;vehicle.y=y;vehicle.heading=Math.atan2(Math.sin(heading),Math.cos(heading));
  vehicle.odometer+=km;
  vehicle.fuel=Math.max(0,vehicle.fuel-km/spec.kmpl*(onRoad?1:1.22));
  vehicle.condition=Math.max(10,vehicle.condition-km*spec.wear*.006);
  motion.speed=speed;
  motion.steer=controls.steer;
  motion.braking=Boolean(controls.brake||controls.handbrake);
  motion.wheel=(motion.wheel+Math.sign(speed)*distance/.074)%(Math.PI*2);
  return {impact,gain:carValue(vehicle)-before};
}
