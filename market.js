'use strict';

function propertyUnits(lot){
  return state.lots.filter(unit=>unit.parcel===lot.parcel);
}
function assetPrice(lot){return lot.owned?lot.invested:lot.initialPrice}
function inspectAsset(lot){
  const near=nearest();
  if(!started||!ownsSession||!near||near.parcel!==lot.parcel)return;
  const units=propertyUnits(lot);
  const multi=units.length>1;
  const status=assetStatus(lot);
  const incomeLabel=lot.mode==='rent'?'Potential monthly rent':lot.mode==='farm'?'Estimated farm revenue':lot.mode==='hotel'?'Estimated hospitality revenue':'Potential monthly income';
  const constructionCost=lot.build>0&&!lot.built;
  const purchaser=lot.owned?'Capital invested':'Original asking price';
  const category=CATEGORY_SPECS[lot.category];
  open('<div class="eyebrow">'+districtName(lot.district)+'</div><h2>'+lot.name+'</h2>'+
    '<p>'+category.name+' · '+status+(lot.desc?' · '+lot.desc:'')+'</p>'+
    (multi?'<div class="market-filters"><label for="floorSelect">Floor</label><select id="floorSelect"></select><label for="unitSelect">Unit</label><select id="unitSelect"></select></div>':'')+
    '<div class="data">'+field('Market value',fmt(value(lot)))+field(purchaser,fmt(assetPrice(lot))+(lot.investedEstimate?' (est.)':''))+
    field('Land area',landSize(lot))+field('Built-up area',lot.space?lot.space.toLocaleString('en-IN')+' sq ft':lot.built?'1,250 sq ft':'—')+
    field(incomeLabel,fmt(lot.mode==='rent'&&!lot.built?0:lot.rent))+
    field('Monthly maintenance',fmt(lot.maintenance))+
    field('Monthly market movement',lot.legacy?'−3% to +6%':'±'+Math.round(lot.shift*100)+'%')+
    field('Risk and checks',lot.risk?(lot.checked?'Land-use restriction verified':'Possible land-use restriction'):(lot.checked?'Documents verified':'Documents unchecked'))+
    (constructionCost?field('Construction cost',fmt(lot.build)):'')+
    (lot.finish?field('Construction due',monthLabel(lot.finish)):'')+
    '</div><div class="actions">'+
    (!lot.checked?action('check','Verify documents · ₹5,000',state.cash<5000,true):'')+
    (!lot.owned?action('buy','Buy property · '+fmt(value(lot)),state.cash<value(lot)):'')+
    (lot.owned&&constructionCost&&!lot.finish?action('build','Start villa construction · '+fmt(lot.build),state.cash<lot.build||lot.risk):'')+
    (lot.owned&&canActivate(lot)&&!lot.rented?action('rent',lot.mode==='farm'?'Start farm operations':lot.mode==='hotel'?'Open the property for guests':'Find tenant · '+fmt(lot.rent)+'/month'):'')+
    (lot.owned&&lot.rented&&!lot.legacy?action('stopAsset',lot.mode==='rent'?'Stop listing for rent':'Pause operations',false,true):'')+
    (lot.owned?action('sell','Sell property · '+fmt(Math.round(value(lot)*.97)),!!lot.finish,true):'')+'</div>');
  if(multi){
    $('floorSelect').innerHTML=[...new Set(units.map(u=>u.floor))].map(f=>'<option value="'+f+'" '+(f===lot.floor?'selected':'')+'>Floor '+f+'</option>').join('');
    $('unitSelect').innerHTML=units.filter(u=>u.floor===lot.floor).map(u=>'<option value="'+u.id+'" '+(u.id===lot.id?'selected':'')+'>Unit '+u.unit+' · '+(u.owned?'Owned':'For sale')+'</option>').join('');
    $('floorSelect').onchange=e=>{inspectAsset(units.find(u=>u.floor===Number(e.target.value)));$('floorSelect').focus()};
    $('unitSelect').onchange=e=>{inspectAsset(state.lots[Number(e.target.value)]);$('unitSelect').focus()};
  }
  const bind=(id,fn)=>{if($(id))$(id).onclick=()=>{
    if(!ownsSession||nearest()?.parcel!==lot.parcel)return;
    fn();
  }};
  const opening=state.finance.opening;
  bind('check',()=>{
    if(lot.checked||state.cash<5000)return;
    state.cash-=5000;opening.verification+=5000;lot.checked=true;updateHUD();
    if(ownsSession)inspectAsset(lot);
  });
  bind('buy',()=>{
    const price=value(lot);
    if(lot.owned||state.cash<price)return;
    state.cash-=price;opening.investment+=price;lot.invested=price;lot.investedEstimate=false;
    lot.owned=true;state.actions.buy++;updateHUD();
    if(multi&&ownsSession)inspectAsset(lot);else close();
    if(ownsSession){toast('Purchased '+lot.name);playCue('purchase')}
  });
  bind('build',()=>{
    if(!lot.owned||!constructionCost||lot.finish||lot.built||lot.risk||state.cash<lot.build)return;
    const before=value(lot);
    state.cash-=lot.build;opening.investment+=lot.build;lot.invested+=lot.build;lot.finish=state.month+2;
    opening.developmentAdjustment+=value(lot)-before-lot.build;
    state.actions.build++;updateHUD();close();
    if(ownsSession)toast('Construction started · '+monthLabel(lot.finish));
  });
  bind('rent',()=>{
    if(!lot.owned||!canActivate(lot)||lot.rented)return;
    lot.rented=true;lot.occupied=true;state.actions.rent++;updateHUD();
    if(multi&&ownsSession)inspectAsset(lot);else close();
    if(ownsSession)toast(lot.mode==='rent'?'Listed for rent': 'Operations started');
  });
  bind('stopAsset',()=>{
    if(!lot.owned||!lot.rented)return;
    lot.rented=lot.occupied=false;updateHUD();
    if(ownsSession)inspectAsset(lot);
  });
  bind('sell',()=>{
    if(!lot.owned||lot.finish)return;
    const gross=value(lot),proceeds=Math.round(gross*.97);
    opening.saleProceeds+=gross;opening.saleFees+=gross-proceeds;
    state.cash+=proceeds;lot.owned=lot.rented=lot.occupied=false;lot.invested=0;lot.investedEstimate=false;
    lot.actualIncome=lot.actualExpense=0;updateHUD();
    if(multi&&ownsSession)inspectAsset(lot);else close();
    if(ownsSession){toast('Sale completed · '+fmt(proceeds));showCashEffect(proceeds,'Sale proceeds');playCue('sale','cash')}
  });
}
function cityMapMarkup(selected){
  const roads=CITY_ROADS.map(r=>'<rect x="'+r.x+'" y="'+r.y+'" width="'+r.w+'" height="'+r.h+'" fill="#667474"/>').join('');
  const districts=CITY_DISTRICTS.map((d,i)=>'<g><rect x="'+(d.x-2)+'" y="'+(d.y-2)+'" width="'+(d.w+2)+'" height="'+(d.h+2)+'" rx="2" fill="'+d.color+'"/><text x="'+(d.x+10)+'" y="'+(d.y+10)+'" fill="#17242a" font-size="4">'+(i+1)+'</text></g>').join('');
  const marker=(x,y,color)=>'<circle cx="'+x+'" cy="'+y+'" r="1.55" fill="'+color+'" stroke="#17242a" stroke-width=".5"/>';
  return '<svg class="city-map" viewBox="0 0 102 102" role="img" aria-label="Palm Bay map. You are marked in white. The selected parcel is red.">'+
    '<rect width="102" height="102" fill="#789967"/>'+districts+
    '<rect x="34" width="5" height="102" fill="#527f94"/>'+roads+
    marker(SHOWROOM.x,SHOWROOM.y,'#f4bf56')+FUEL_STATIONS.map(f=>marker(f.x,f.y,'#81d5dd')).join('')+
    marker(player.x,player.y,'white')+(selected?marker(selected.x+1.35,selected.y+2.83,'#d71920'):'')+'</svg>';
}
function showCityMap(selected=null){
  open('<h2>City map</h2>'+cityMapMarkup(selected)+
    '<p>White: your position · Gold: dealership · Blue: fuel'+(selected?' · Red: '+selected.name:'')+'</p>'+
    '<ol class="market-legend" id="districtRoutes">'+CITY_DISTRICTS.map(d=>'<li><button type="button" class="secondary" data-district="'+d.id+'">'+d.name+'</button> · '+d.landmark+'</li>').join('')+'</ol>'+
    '<div class="actions">'+(selected?action('routeSelected','Navigate to property'):'')+action('discover','Property market',false,true)+'</div>');
  $('districtRoutes').onclick=e=>{
    const id=e.target.closest('button[data-district]')?.dataset.district;
    const entrance=CITY_VISUALS.find(marker=>marker.district===id);
    if(entrance){close();navigateWorld({x:entrance.x,y:entrance.y})}
  };
  if(selected)$('routeSelected').onclick=()=>{close();navigateWorld({id:selected.id,routeOnly:true})};
  $('discover').onclick=showMarket;
}
function itemOptions(items){return items.map(([id,name])=>'<option value="'+id+'">'+name+'</option>').join('')}
function showMarket(){
  if(!started||!ownsSession)return;
  open('<h2>Property market</h2><div class="market-filters">'+
    '<label for="marketSearch">Property name</label><input id="marketSearch" type="search" placeholder="Search by name">'+
    '<label for="marketCategory">Category</label><select id="marketCategory"><option value="">All categories</option>'+
    itemOptions(Object.entries(CATEGORY_SPECS).map(([key,spec])=>[key,spec.name]))+'</select>'+
    '<label for="marketDistrict">District</label><select id="marketDistrict"><option value="">All districts</option>'+
    itemOptions([['old','Original Palm Bay'],...CITY_DISTRICTS.map(d=>[d.id,d.name])])+'</select>'+
    '<label for="marketMin">From (₹)</label><input id="marketMin" type="number" min="0" inputmode="numeric">'+
    '<label for="marketMax">Up to (₹)</label><input id="marketMax" type="number" min="0" inputmode="numeric">'+
    '<label for="marketOwnership">Availability</label><select id="marketOwnership"><option value="">All properties</option><option value="sale">For sale</option><option value="owned">My properties</option><option value="vacant">Owned and vacant</option></select>'+
    '<label for="marketSort">Sort by</label><select id="marketSort"><option value="price">Lowest price</option><option value="high">Highest price</option><option value="income">Estimated income</option></select></div>'+
    '<p id="marketCount" role="status"></p><ul id="marketResults" class="market-results"></ul>'+
    '<div class="actions">'+action('marketMore','Show more',false,true)+action('marketMap','City map',false,true)+action('marketFinance','Finance',false,true)+'</div>');
  let limit=18;
  function refresh(){
    const search=$('marketSearch').value.trim().toLowerCase(),category=$('marketCategory').value,district=$('marketDistrict').value;
    const min=Number($('marketMin').value)||0,max=Number($('marketMax').value)||Infinity,ownership=$('marketOwnership').value;
    const sort=$('marketSort').value;
    const income=l=>l.mode==='rent'&&!l.built?0:l.rent;
    const items=state.lots.filter(l=>l.name.toLowerCase().includes(search)&&(!category||l.category===category)&&
      (!district||l.district===district)&&value(l)>=min&&value(l)<=max&&(!ownership||
        (ownership==='sale'?!l.owned:ownership==='owned'?l.owned:l.owned&&(!l.rented||l.occupied===false))));
    items.sort(sort==='income'?(a,b)=>income(b)-income(a):sort==='high'?(a,b)=>value(b)-value(a):(a,b)=>value(a)-value(b));
    $('marketCount').textContent=items.length+' properties';
    $('marketResults').innerHTML=items.slice(0,limit).map(l=>'<li><b>'+l.name+'</b><div>'+
      fmt(value(l))+' · '+districtName(l.district)+' · '+assetStatus(l)+'</div>'+
      '<button type="button" class="secondary" data-parcel="'+l.id+'" aria-label="Locate '+l.name+'">Locate</button></li>').join('');
    $('marketMore').hidden=items.length<=limit;
  }
  const refilter=()=>{limit=18;refresh()};
  for(const id of ['marketSearch','marketMin','marketMax'])$(id).oninput=refilter;
  for(const id of ['marketCategory','marketDistrict','marketOwnership','marketSort'])$(id).onchange=refilter;
  $('marketResults').onclick=e=>{const id=e.target.closest('button[data-parcel]')?.dataset.parcel;if(id!==undefined)showCityMap(state.lots[Number(id)])};
  $('marketMore').onclick=()=>{limit+=18;refresh()};
  $('marketMap').onclick=()=>showCityMap();
  $('marketFinance').onclick=showFinance;
  refresh();
}
function showPortfolio(){
  const owned=state.lots.filter(l=>l.owned);
  const grouped=new Map();
  for(const property of owned){
    if(!grouped.has(property.category))grouped.set(property.category,[]);
    grouped.get(property.category).push(property);
  }
  open('<h2>My properties</h2>'+(!owned.length?'<p>No properties owned yet.</p>':'<div class="data">'+
    field('Invested capital',fmt(owned.reduce((sum,l)=>sum+l.invested,0)))+field('Current asset value',fmt(propertyValue()))+
    '</div>'+[...grouped].map(([type,items])=>'<h3>'+CATEGORY_SPECS[type].name+'</h3><ul class="market-results">'+items.map(l=>
      '<li><b>'+l.name+'</b><div>'+assetStatus(l)+'</div><div>Invested '+fmt(l.invested)+(l.investedEstimate?' (est.)':'')+
      ' · Asset value and net worth contribution '+fmt(value(l))+'</div><div>Last month: income '+fmt(l.actualIncome)+
      ' · expenses '+fmt(l.actualExpense)+' · ongoing maintenance '+fmt(l.maintenance)+'</div></li>').join('')+'</ul>').join(''))+
    '<div class="actions">'+action('portfolioMarket','Property market')+action('portfolioFinance','Finance',false,true)+'</div>');
  $('portfolioMarket').onclick=showMarket;
  $('portfolioFinance').onclick=showFinance;
}
