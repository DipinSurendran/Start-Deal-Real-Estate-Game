'use strict';

const CITY_SIZE=102;
const CITY_DISTRICTS=[
  {id:'downtown',name:'Downtown City',landmark:'Palm Bay Skyline',x:41,y:4,w:25,h:27,color:'#b5b6a1'},
  {id:'luxury',name:'Luxury Residential Zone',landmark:'Coconut Court',x:71,y:4,w:27,h:27,color:'#aebc83'},
  {id:'residential',name:'Residential Development Zone',landmark:'New Palm Grove',x:3,y:37,w:29,h:27,color:'#a8bd8a'},
  {id:'commercial',name:'Commercial District',landmark:'Spice Exchange',x:41,y:36,w:25,h:29,color:'#c9ba91'},
  {id:'farm',name:'Farm and Countryside Zone',landmark:'Paddy Country',x:3,y:70,w:29,h:29,color:'#89aa65'},
  {id:'industrial',name:'Industrial and Logistics Zone',landmark:'Palm Bay Freight Yard',x:71,y:37,w:27,h:27,color:'#aeb19b'},
  {id:'waterfront',name:'Waterfront and Tourism Zone',landmark:'Lagoon Promenade',x:71,y:70,w:27,h:29,color:'#9ebbb0'}
];
const CATEGORY_SPECS={
  land:{name:'Residential land',price:380000,rent:12500,maintenance:350,area:8,space:0,build:680000,mode:'rent',shift:.037},
  house:{name:'Independent houses',price:1250000,rent:14500,maintenance:1400,area:9,space:1050,mode:'rent',shift:.031},
  villa:{name:'Luxury villas',price:3800000,rent:36000,maintenance:4400,area:17,space:2400,mode:'rent',shift:.043},
  apartment:{name:'Apartment units',price:1050000,rent:10500,maintenance:1100,area:30,space:850,mode:'rent',shift:.032},
  shop:{name:'Commercial shops',price:785000,rent:12500,maintenance:900,area:4,space:480,mode:'rent',shift:.048},
  office:{name:'Office spaces',price:2050000,rent:23500,maintenance:2350,area:12,space:1200,mode:'rent',shift:.052},
  commercialLand:{name:'Commercial land',price:940000,rent:0,maintenance:550,area:11,space:0,mode:'none',shift:.052},
  farmhouse:{name:'Farmhouses',price:1850000,rent:24500,maintenance:2900,area:42,space:1370,mode:'farm',shift:.039},
  agricultural:{name:'Agricultural land',price:540000,rent:12600,maintenance:1200,area:68,space:0,mode:'farm',shift:.052},
  industrialLand:{name:'Industrial land',price:1150000,rent:0,maintenance:850,area:22,space:0,mode:'none',shift:.058},
  warehouse:{name:'Warehouses',price:2300000,rent:30200,maintenance:2900,area:29,space:4400,mode:'rent',shift:.047},
  hotel:{name:'Hotels and resorts',price:7250000,rent:118000,maintenance:41000,area:55,space:8500,mode:'hotel',shift:.067},
  waterfront:{name:'Waterfront properties',price:3100000,rent:33000,maintenance:4800,area:16,space:1950,mode:'rent',shift:.054}
};
const CITY_BRIDGES=[16,32,66,96];
const CITY_ROADS=[
  ...[32,66,96].map(y=>({x:0,y,w:102,h:2.2})),
  {x:32,y:34,w:2,h:68},{x:66,y:0,w:2,h:102},{x:98,y:0,w:2,h:102},
  {x:39,y:0,w:1.7,h:102},{x:0,y:36,w:1.7,h:66},
  {x:34,y:16,w:6,h:2}
];
const CITY_PARCELS=[];
const CITY_VISUALS=[];
const CITY_WATER_BOXES=[];
for(let i=0;i<=CITY_BRIDGES.length;i++){
  const top=i?CITY_BRIDGES[i-1]+2.05:0;
  const bottom=CITY_BRIDGES[i]??CITY_SIZE;
  CITY_WATER_BOXES.push({left:34.05,right:38.95,top,bottom});
}
function makeCityCatalog(original){
  const legacy=original.map(l=>({...l,category:'land',district:'old',parcel:l.id,landArea:8,space:0,
    initialPrice:l.price,maintenance:0,mode:'rent',legacy:true}));
  const catalog=[...legacy];
  const counts={};
  function districtAssets(zone,groups){
    const district=CITY_DISTRICTS.find(d=>d.id===zone);
    let slot=0;
    for(const [category,parcels,units] of groups)for(let building=0;building<parcels;building++){
      const spec=CATEGORY_SPECS[category],col=slot%5,row=Math.floor(slot/5);
      const x=district.x+col*4.75+(col>=3?.45:0),y=district.y+row*4.15+(row>=3?.20:0);
      const parcel=catalog.length;
      const number=(counts[category]??0)+1;
      const title={
        apartment:'Skyline Residences',office:'Trade Centre',land:'New Palm Grove Plot',
        house:'Palm Grove Home',villa:'Coconut Court Villa',shop:'Spice Exchange Shop',
        commercialLand:'Market Development Site',farmhouse:'Paddy Country Farmhouse',
        agricultural:'Paddy Country Field',industrialLand:'Freight Yard Site',warehouse:'Logistics Warehouse',
        hotel:'Lagoon Retreat Resort',waterfront:'Lagoon Waterfront Home'
      }[category]+' '+(category==='apartment'?building+1:number);
      CITY_PARCELS.push({id:parcel,name:title,category,district:zone,x,y});
      const street={x:district.x-.18,y:y+3.32,w:district.w+.18,h:.72,local:true};
      if(col===0)CITY_ROADS.push(street);
      for(let unit=0;unit<units;unit++){
        const floor=Math.floor(unit/2)+1,unitNumber=floor*100+unit%2+1;
        const price=Math.round(spec.price*(1+building*.062+(units>1?floor*.08+unit%2*.025:0))/1000)*1000;
        const rent=Math.round(spec.rent*(units>1?1+floor*.07:1+building*.031)/100)*100;
        catalog.push({
          id:catalog.length,parcel,category,district:zone,x,y,
          name:units>1?title+' · Unit '+unitNumber:title,unit:units>1?unitNumber:null,floor:units>1?floor:null,
          price,initialPrice:price,rent,maintenance:spec.maintenance,landArea:spec.area,
          space:spec.space,mode:spec.mode,shift:spec.shift,build:spec.build??0,prebuilt:spec.space>0,
          risk:(category==='land'||category==='commercialLand'||category==='industrialLand')&&building%9===7
        });
      }
      counts[category]=number+units-1;
      slot++;
    }
  }
  districtAssets('downtown',[['apartment',5,6],['office',6,1]]);
  districtAssets('luxury',[['villa',12,1]]);
  districtAssets('residential',[['land',16,1],['house',15,1]]);
  districtAssets('commercial',[['shop',15,1],['office',4,1],['commercialLand',8,1]]);
  districtAssets('farm',[['farmhouse',8,1],['agricultural',12,1]]);
  districtAssets('industrial',[['industrialLand',6,1],['warehouse',6,1]]);
  districtAssets('waterfront',[['hotel',5,1],['waterfront',8,1]]);
  for(const district of CITY_DISTRICTS){
    CITY_VISUALS.push({district:district.id,x:district.x+.6,y:district.y-.62});
  }
  return catalog;
}
function districtName(id){return CITY_DISTRICTS.find(d=>d.id===id)?.name??'Original Palm Bay'}
function buildCityParcelIndex(lots){return new Map(lots.filter(l=>l.id===l.parcel).map(l=>[l.id,l]))}
function landSize(lot){
  if(lot.category==='apartment')return lot.landArea+' cents (shared site)';
  return lot.landArea>=100?(lot.landArea/100).toFixed(2)+' acres':lot.landArea+' cents';
}
function assetStatus(lot){
  return lot.finish?'Under construction':lot.owned?(lot.rented?(lot.mode==='rent'?
    (lot.occupied===false?'Vacant · listed':'Tenant in place'):'Operating'):'Owned · '+(lot.built?'unoccupied':'undeveloped')):'For sale';
}
function canActivate(lot){return lot.mode==='farm'||lot.mode==='hotel'||(lot.mode==='rent'&&lot.built)}

// A bounded A* grid links open spaces and bridges. Exact collision checks remain authoritative.
function gridRoute(start,goal,boxes,clear){
  const size=CITY_SIZE+1,total=size*size;
  const point=id=>({x:id%size,y:Math.floor(id/size)});
  const idAt=(x,y)=>y*size+x;
  const distances=new Float64Array(total).fill(Infinity);
  const parents=new Int32Array(total).fill(-1);
  const closed=new Uint8Array(total);
  const heap=[];
  const heuristic=p=>Math.hypot(p.x-goal.x,p.y-goal.y);
  function insert(id,priority){
    let k=heap.length;
    heap.push({id,priority});
    while(k&&heap[(k-1)>>1].priority>priority){heap[k]=heap[(k-1)>>1];k=(k-1)>>1}
    heap[k]={id,priority};
  }
  function next(){
    const first=heap[0],last=heap.pop();
    if(heap.length){
      let k=0;
      while(k*2+1<heap.length){
        let child=k*2+1;
        if(heap[child+1]&&heap[child+1].priority<heap[child].priority)child++;
        if(heap[child].priority>=last.priority)break;
        heap[k]=heap[child];k=child;
      }
      heap[k]=last;
    }
    return first.id;
  }
  const visible=(a,b)=>clear(a,b,boxes);
  for(let x=Math.floor(start.x)-1;x<=Math.ceil(start.x)+1;x++)for(let y=Math.floor(start.y)-1;y<=Math.ceil(start.y)+1;y++){
    if(x<1||y<1||x>=CITY_SIZE||y>=CITY_SIZE||!visible(start,{x,y}))continue;
    const id=idAt(x,y);distances[id]=Math.hypot(x-start.x,y-start.y);insert(id,distances[id]+heuristic({x,y}));
  }
  const directions=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]];
  while(heap.length){
    const id=next(),p=point(id);
    if(closed[id])continue;
    closed[id]=1;
    if(heuristic(p)<2.8&&visible(p,goal)){
      const raw=[goal];
      for(let at=id;at!==-1;at=parents[at])raw.push(point(at));
      raw.reverse();
      const route=[];
      let from=start,i=0;
      while(i<raw.length){
        let nextIndex=raw.length-1;
        while(nextIndex>i&&!visible(from,raw[nextIndex]))nextIndex--;
        from=raw[nextIndex];route.push(from);i=nextIndex+1;
      }
      return route;
    }
    for(const [dx,dy] of directions){
      const x=p.x+dx,y=p.y+dy;
      if(x<1||y<1||x>=CITY_SIZE||y>=CITY_SIZE)continue;
      const to=idAt(x,y),g=distances[id]+(dx&&dy?Math.SQRT2:1);
      if(closed[to]||g>=distances[to]||!visible(p,{x,y}))continue;
      distances[to]=g;parents[to]=id;insert(to,g+heuristic({x,y}));
    }
  }
  return [];
}

const CITY_LANDMARKS=[
  {kind:'spire',x:49,y:2.1},
  {kind:'gate',x:80,y:2.1},
  {kind:'garden',x:19,y:35.45},
  {kind:'arcade',x:51,y:34.95},
  {kind:'silo',x:22,y:68.85},
  {kind:'gantry',x:81,y:35.55},
  {kind:'lighthouse',x:83,y:68.95}
];
