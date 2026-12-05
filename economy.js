'use strict';

function value(l){return Math.round(l.price+(l.built?l.build*1.28:l.finish?l.build*.8:0))}

function propertyValue(data=state){return data.lots.reduce((sum,lot)=>sum+(lot.owned?value(lot):0),0)}
function worth(data=state){
  // There are no loans, payables or other liabilities in the current economy.
  return data.cash+propertyValue(data);
}
function openingBalances(data){
  return {cash:data.cash,worth:worth(data),verification:0,saleFees:0,investment:0,saleProceeds:0,developmentAdjustment:0};
}
function initFinance(data){
  data.finance??={history:[],achievements:[],opening:openingBalances(data)};
  return data;
}

function newGame(){
  return {cash:2500000,month:1,lots:lots0.map(x=>({...x,owned:false,checked:false,built:false,finish:0,rented:false})),
          actions:{inspect:0,buy:0,build:0,rent:0},monthElapsed:0};
}
const ledgerFields=['previousCash','cash','rent','expenses','verification','saleFees','investment','saleProceeds',
  'operatingResult','cashChange','appreciation','developmentAdjustment','propertyValue','previousWorth','worth','worthChange','completed'];
const openingFields=['cash','worth','verification','saleFees','investment','saleProceeds','developmentAdjustment'];
function numericFields(source,fields){
  if(!source||!fields.every(key=>Number.isFinite(source[key])))throw Error('Invalid save');
  return Object.fromEntries(fields.map(key=>[key,source[key]]));
}
function decodeGame(data){
  if(!Number.isFinite(data?.cash)||!Number.isSafeInteger(data.month)||data.month<1||
     !Array.isArray(data.lots)||data.lots.length!==lots0.length||!data.actions)throw Error('Invalid save');
  const game={
    cash:data.cash,month:data.month,
    monthElapsed:Number.isFinite(data.monthElapsed)?Math.max(0,Math.min(MONTH_MS-1,data.monthElapsed)):0,
    actions:numericFields(data.actions,Object.keys(newGame().actions)),
    // Plot names, descriptions and coordinates come only from the game's trusted map.
    lots:lots0.map((plot,i)=>{
      const saved=data.lots[i];
      const {price,finish}=numericFields(saved,['price','finish']);
      if(saved.id!==plot.id||!Number.isSafeInteger(finish)||finish<0||price<100000)throw Error('Invalid save');
      return {...plot,price,finish,owned:saved.owned===true,checked:saved.checked===true,
        built:saved.built===true,rented:saved.rented===true};
    })
  };
  if(data.finance){
    if(!Array.isArray(data.finance.history)||!Array.isArray(data.finance.achievements))throw Error('Invalid save');
    game.finance={
      opening:numericFields(data.finance.opening,openingFields),
      achievements:data.finance.achievements.filter(value=>[5000000,10000000,50000000,100000000].includes(value)),
      history:data.finance.history.map(row=>{
        if(!Number.isSafeInteger(row?.month)||row.month<1||row.month>=game.month)throw Error('Invalid save');
        const growthPercent=row.growthPercent;
        if(growthPercent!==null&&!Number.isFinite(growthPercent))throw Error('Invalid save');
        return {month:row.month,...numericFields(row,ledgerFields),growthPercent};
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
  let rent=0,appreciation=0,completed=0;
  let developmentAdjustment=opening.developmentAdjustment;
  for(const lot of game.lots){
    const beforePrice=lot.price;
    lot.price=Math.max(100000,Math.round(lot.price*(.97+random()*.09)/1000)*1000);
    if(lot.owned)appreciation+=lot.price-beforePrice;
    if(lot.finish&&lot.finish<=game.month){
      const before=value(lot);
      lot.finish=0;
      lot.built=true;
      completed++;
      if(lot.owned)developmentAdjustment+=value(lot)-before;
    }
    if(lot.owned&&lot.rented)rent+=lot.rent;
  }
  game.cash+=rent;
  const expenses=opening.verification+opening.saleFees;
  const currentWorth=worth(game);
  const report={
    month:closed,previousCash:opening.cash,cash:game.cash,rent,expenses,
    verification:opening.verification,saleFees:opening.saleFees,
    investment:opening.investment,saleProceeds:opening.saleProceeds,
    operatingResult:rent-expenses,cashChange:game.cash-opening.cash,
    appreciation,developmentAdjustment,propertyValue:propertyValue(game),
    previousWorth:opening.worth,worth:currentWorth,worthChange:currentWorth-opening.worth,
    growthPercent:opening.worth?(currentWorth-opening.worth)/opening.worth*100:null,completed
  };
  game.finance.history.push(report);
  game.finance.opening=openingBalances(game);
  return report;
}
