'use strict';

function value(l){return Math.round(l.price+(l.built?l.build*1.28:l.finish?l.build*.8:0))}

function propertyValue(data=state){return data.lots.reduce((sum,lot)=>sum+(lot.owned?value(lot):0),0)}
function worth(data=state){
  // There are no loans, payables or other liabilities in the current economy.
  return data.cash+propertyValue(data)+fleetValue(data);
}
function openingBalances(data){
  return {cash:data.cash,worth:worth(data),verification:0,saleFees:0,investment:0,saleProceeds:0,developmentAdjustment:0,...Object.fromEntries(VEHICLE_MONTH_FIELDS.map(key=>[key,0]))};
}
function initFinance(data){
  data.finance??={history:[],achievements:[],opening:openingBalances(data)};
  return data;
}

function newLot(plot){return {...plot,owned:false,checked:false,built:plot.prebuilt===true,finish:0,rented:false,occupied:false,invested:0,actualIncome:0,actualExpense:0}}
function newGame(){
  return {worldVersion:3,cash:2500000,month:1,vehicles:[],nextVehicleId:1,lots:lots0.map(newLot),
          actions:{inspect:0,buy:0,build:0,rent:0},monthElapsed:0};
}
const ledgerFields=['previousCash','cash','rent','expenses','verification','saleFees','investment','saleProceeds',
  'operatingResult','cashChange','appreciation','developmentAdjustment','propertyValue','previousWorth','worth','worthChange','completed'];
const openingFields=['cash','worth','verification','saleFees','investment','saleProceeds','developmentAdjustment'];
function numericFields(source,fields){
  if(!source||!fields.every(key=>Number.isFinite(source[key])))throw Error('Invalid save');
  return Object.fromEntries(fields.map(key=>[key,source[key]]));
}
function optionalLedger(row,fields){
  return Object.fromEntries(fields.map(key=>[key,Number.isFinite(row?.[key])?row[key]:0]));
}
function decodeGame(data){
  if(!Number.isFinite(data?.cash)||!Number.isSafeInteger(data.month)||data.month<1||
     !Array.isArray(data.lots)||![9,lots0.length].includes(data.lots.length)||!data.actions||(data.worldVersion!==undefined&&![2,3].includes(data.worldVersion)))throw Error('Invalid save');
  const game={
    worldVersion:3,...decodeFleet(data),cash:data.cash,month:data.month,
    monthElapsed:Number.isFinite(data.monthElapsed)?Math.max(0,Math.min(MONTH_MS-1,data.monthElapsed)):0,
    actions:numericFields(data.actions,Object.keys(newGame().actions)),
    // Plot names, descriptions and coordinates come only from the game's trusted map.
    lots:lots0.map((plot,i)=>{
      const saved=data.lots[i];
      if(!saved&&data.lots.length===9&&i>=9)return newLot(plot);
      const {price,finish}=numericFields(saved,['price','finish']);
      if(saved.id!==plot.id||!Number.isSafeInteger(finish)||finish<0||price<100000)throw Error('Invalid save');
      const built=plot.prebuilt===true||saved.built===true;
      const positive=(value,fallback=0)=>Number.isFinite(value)&&value>=0?value:fallback;
      return {...plot,price,finish,owned:saved.owned===true,checked:saved.checked===true,built,
        rented:saved.rented===true,occupied:saved.occupied===undefined?saved.rented===true:saved.occupied===true,
        invested:positive(saved.invested,saved.owned?price+(built||finish?plot.build:0):0),
        investedEstimate:saved.investedEstimate===true||(saved.owned===true&&saved.invested===undefined),
        actualIncome:positive(saved.actualIncome),actualExpense:positive(saved.actualExpense)};
    })
  };
  if(data.finance){
    if(!Array.isArray(data.finance.history)||!Array.isArray(data.finance.achievements))throw Error('Invalid save');
    game.finance={
      opening:{...numericFields(data.finance.opening,openingFields),...optionalLedger(data.finance.opening,VEHICLE_MONTH_FIELDS)},
      achievements:data.finance.achievements.filter(value=>[5000000,10000000,50000000,100000000].includes(value)),
      history:data.finance.history.map(row=>{
        if(!Number.isSafeInteger(row?.month)||row.month<1||row.month>=game.month)throw Error('Invalid save');
        const growthPercent=row.growthPercent;
        if(growthPercent!==null&&!Number.isFinite(growthPercent))throw Error('Invalid save');
        const extra={};
        for(const field of ['maintenance','farmIncome','hotelIncome','vacancies',...VEHICLE_REPORT_FIELDS])extra[field]=Number.isFinite(row[field])?row[field]:0;
        return {month:row.month,...numericFields(row,ledgerFields),...extra,growthPercent};
      })
    };
  }
  return initFinance(game);
}
function readGame(){
  const raw=localStorage.getItem(SAVE_KEY);
  return raw===null?initFinance(newGame()):decodeGame(JSON.parse(raw));
}

function advanceEconomy(game, random=Math.random){
  const closed=game.month;
  const opening=game.finance.opening;
  game.month++;
  let rent=0,appreciation=0,completed=0,maintenance=0,farmIncome=0,hotelIncome=0,vacancies=0;
  let developmentAdjustment=opening.developmentAdjustment;
  for(const lot of game.lots){
    const beforePrice=lot.price;
    const market=random(),rate=lot.legacy ? .97+market*.09 : 1+(market*2-1)*lot.shift;
    lot.price=Math.max(100000,Math.round(lot.price*rate/1000)*1000);
    if(lot.owned)appreciation+=lot.price-beforePrice;
    if(lot.finish&&lot.finish<=game.month){
      const before=value(lot);
      lot.finish=0;
      lot.built=true;
      completed++;
      if(lot.owned)developmentAdjustment+=value(lot)-before;
    }
    lot.actualIncome=lot.actualExpense=0;
    if(!lot.owned)continue;
    lot.actualExpense=lot.maintenance;
    maintenance+=lot.actualExpense;
    if(!lot.rented||(!lot.legacy&&!canActivate(lot)))continue;
    if(lot.mode==='rent'){
      lot.occupied=lot.legacy||market>.10;
      if(lot.occupied){lot.actualIncome=lot.rent;rent+=lot.rent}else vacancies++;
    }else if(lot.mode==='farm'){
      lot.actualIncome=Math.round(lot.rent*(.22+market*1.18));
      farmIncome+=lot.actualIncome;
    }else if(lot.mode==='hotel'){
      lot.actualIncome=Math.round(lot.rent*(.12+market*1.42));
      hotelIncome+=lot.actualIncome;
    }
  }
  const income=rent+farmIncome+hotelIncome;
  const vehicle=settleVehicleMonth(game);
  game.cash+=income-maintenance-vehicle.maintenance;
  const expenses=opening.verification+opening.saleFees+maintenance+vehicle.maintenance+opening.vehicleFuel+opening.vehicleService;
  const currentWorth=worth(game);
  const report={
    month:closed,previousCash:opening.cash,cash:game.cash,rent,expenses,
    verification:opening.verification,saleFees:opening.saleFees,
    investment:opening.investment,saleProceeds:opening.saleProceeds,
    maintenance,farmIncome,hotelIncome,vacancies,...optionalLedger(opening,VEHICLE_MONTH_FIELDS),
    vehicleMaintenance:vehicle.maintenance,vehicleDepreciation:vehicle.depreciation,vehicleAssetValue:fleetValue(game),
    operatingResult:income-expenses,cashChange:game.cash-opening.cash,
    appreciation,developmentAdjustment,propertyValue:propertyValue(game),
    previousWorth:opening.worth,worth:currentWorth,worthChange:currentWorth-opening.worth,
    growthPercent:opening.worth?(currentWorth-opening.worth)/opening.worth*100:null,completed
  };
  game.finance.history.push(report);
  game.finance.opening=openingBalances(game);
  return report;
}
