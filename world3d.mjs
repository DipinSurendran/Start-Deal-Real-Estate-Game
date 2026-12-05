import {makeWorldGeometry,residentStyles} from './world-art.mjs';

// Babylon is loaded on demand. The existing 2D canvas remains usable offline.
const ENGINE_URL = 'https://cdn.jsdelivr.net/npm/babylonjs@8.0.0/babylon.js';
let engineSource;

export function loadBabylon() {
  if (globalThis.BABYLON?.Engine?.Version === '8.0.0') return Promise.resolve(globalThis.BABYLON);
  if (!engineSource) {
    engineSource = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = ENGINE_URL;
      script.async = true;
      script.crossOrigin = 'anonymous';
      const timeout = setTimeout(() => finish(new Error('3D engine download timed out')), 12000);
      function finish(error) {
        clearTimeout(timeout);
        script.onload = script.onerror = null;
        if (error) {
          script.remove();
          engineSource = null;
          reject(error);
        } else {
          resolve(globalThis.BABYLON);
        }
      }
      script.onload = () => finish(globalThis.BABYLON?.Engine?.Version === '8.0.0' ? null : new Error('3D engine unavailable'));
      script.onerror = () => finish(new Error('3D engine unavailable'));
      document.head.append(script);
    });
  }
  return engineSource;
}

export function movementVector(alpha, right, down) {
  const cosine = Math.cos(alpha), sine = Math.sin(alpha);
  return { x: -right * sine + down * cosine, y: right * cosine + down * sine };
}

const colors = {
  grass:'#94ae73', park:'#839e62', verge:'#a9b882', pavement:'#d2c5aa',
  road:'#555d5c', stripe:'#d9d1ad', water:'#507f86', ripple:'#83afb0',
  wall:'#ece0c8', plaster:'#f4ead8', tile:'#a34f3c', roof:'#637774',
  glass:'#466e78', trim:'#fff0d8', dark:'#3d4b40', door:'#694c3f',
  trunk:'#876245', frond:'#377550', leaf:'#527e49', leafLight:'#71945a',
  soil:'#bb9e79', concrete:'#b2afa0', steel:'#d2b16c', gold:'#e4c17a',
  owned:'#77966e', vacant:'#b4c48a', ink:'#263747', skin:'#b98963',
  shirt:'#d71920', light:'#fff4ce', red:'#a95a4e', teal:'#547f82',
  blue:'#6588a0', pink:'#bd8494', ochre:'#c39b58', foam:'#c2d6c8', deepSkin:'#926344', warmSkin:'#cf9874',
  blackHair:'#25201d', brownHair:'#412d24', charcoalCloth:'#35464a', sandCloth:'#a4977c',
  laterite:'#a9795c', kerb:'#b7b2a2',
  hub:'#b7b9aa', tail:'#ba4340', fern:'#436844', foliage:'#5d864d', cement:'#969c91',
  shopfront:'#679093', glazing:'#35545f'
};

export function createPalmBay3D(B, engine, canvas, world, input, { mobile = false, quality = 'balanced' } = {}) {
  const scene = new B.Scene(engine);
  const v = (x, y, z) => new B.Vector3(x, y, z);
  const rgb = hex => B.Color3.FromHexString(hex);
  scene.clearColor = B.Color4.FromHexString('#b6d6d6ff');
  scene.ambientColor = rgb('#536763');
  scene.fogMode = B.Scene.FOGMODE_LINEAR;
  scene.fogColor = rgb('#b6d6d6');
  scene.fogStart = 25;
  scene.fogEnd = 53;
  scene.skipPointerMovePicking = true;
  const sky = new B.HemisphericLight('tropical sky', v(0, 1, 0), scene);
  sky.intensity = .65;
  sky.groundColor = rgb('#8b9484');
  const sun = new B.DirectionalLight('morning sun', v(-.64, -1, -.38), scene);
  sun.position = v(31, 24, 26);
  sun.shadowFrustumSize=43;
  sun.intensity = .79;
  sun.diffuse = rgb('#fff2d4');
  const camera = new B.ArcRotateCamera('third-person orbit', -1.9, 1.06, 6.7, v(7.7, .6, 8.8), scene);
  scene.activeCamera = camera;
  camera.minZ = .1;
  camera.maxZ = 75;
  camera.fov = .84;
  const center = camera.target.clone();
  const softwareRenderer=/swiftshader|llvmpipe|software/i.test(engine.getGlInfo().renderer);
  const lightQuality = { balanced: mobile||softwareRenderer ? 0 : 512, low: 0, high: 1024 };
  const batches = new Map(), materials = new Map(), shared = new Map(), casters = new Set();
  let shadow, disposed = false;
  let resolution=1,cap=1,lastFrame=0,frameCount=0,frameSum=0;

  const surfacePatterns={road:5,grass:6,verge:6,park:6,soil:8,water:3,tile:5,pavement:5};
  function surface(color){
    const texture=new B.DynamicTexture('procedural '+color,{width:64,height:64},scene,true);
    const context=texture.getContext(),pixels=context.createImageData(64,64);
    const strength=surfacePatterns[color];
    let seed=7919;
    for(let i=0;i<4096;i++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const y=i>>6,x=i&63;
      const wave=color==='water'?Math.sin(y*.46+x*.10)*2:0;
      const grain=242+(seed%13-6)*strength/4+wave;
      pixels.data.set([grain,grain,grain,255],i*4);
    }
    context.putImageData(pixels,0,0);
    texture.update();
    texture.uScale=texture.vScale=color==='water'?4:7;
    texture.anisotropicFilteringLevel=2;
    return texture;
  }
  function treatment(color){
    if(['grass','verge','park'].includes(color))return 'grass';
    if(['frond','leafLight'].includes(color))return 'frond';
    return surfacePatterns[color]?color:'plain';
  }
  function material(kind) {
    if(!materials.has(kind)){
      const mat=new B.StandardMaterial('surface:'+kind,scene);
      mat.diffuseColor=B.Color3.White();
      mat.specularColor=kind==='water'?rgb('#47666c'):rgb('#171c19');
      mat.specularPower=kind==='water'?32:12;
      if(surfacePatterns[kind])mat.diffuseTexture=surface(kind);
      if(kind==='frond')mat.backFaceCulling=false;
      mat.freeze();
      materials.set(kind,mat);
    }
    return materials.get(kind);
  }
  const tint=color=>B.Color4.FromHexString(colors[color]+'ff');
  function geometry(type, name) {
    const original=makeWorldGeometry(B,scene,type,name);
    if(original)return original;
    if (type === 'ball') return B.MeshBuilder.CreateSphere(name, { diameter:1, segments:6 }, scene);
    if (type === 'pole') return B.MeshBuilder.CreateCylinder(name, { height:1, diameterTop:.65, diameterBottom:1, tessellation:6 }, scene);
    return B.MeshBuilder.CreateBox(name, { size:1 }, scene);
  }
  function solid(parent, type, color, x, y, z, sx, sy, sz, yaw=0, tilt=0) {
    const kind=treatment(color),key=type+'/'+kind;
    if(!shared.has(key)){
      const source=geometry(type,'shared:'+kind);
      source.material=material(kind);
      source.registerInstancedBuffer('instanceColor',4);
      source.isVisible=false;
      source.isPickable=false;
      source.receiveShadows=true;
      shared.set(key,source);
    }
    const mesh=shared.get(key).createInstance(color);
    mesh.instancedBuffers.instanceColor=tint(color);
    mesh.parent = parent;
    mesh.position.set(x,y,z);
    mesh.scaling.set(sx,sy,sz);
    mesh.rotation.set(0,yaw,tilt);
    mesh.isPickable = false;
    mesh.receiveShadows = true;
    return mesh;
  }
  function paint(type,color,x,y,z,sx,sy,sz,yaw=0,tilt=0,casts=false) {
    const kind=treatment(color),key=type+'/'+kind+'/'+casts;
    if(!batches.has(key))batches.set(key,{type,kind,casts,parts:[]});
    const transform=B.Matrix.Compose(v(sx,sy,sz),B.Quaternion.RotationYawPitchRoll(yaw,0,tilt),v(x,y,z));
    batches.get(key).parts.push({transform,color});
  }
  const strip = (x,z,w,d,color,y=.015) => paint('box',color,x+w/2,y,z+d/2,w,.026,d);
  const box = (color,x,y,z,w,h,d,shadow=false) => paint('box',color,x,y,z,w,h,d,0,0,shadow);

  const extent=world.extent??34;
  box('grass',extent/2,-.202,extent/2,extent+7,.326,extent+7);
  box('grass',17,-.16,17,42,.26,42);
  strip(2,2,13,13,'verge');
  strip(18,18,13,13,'verge');
  strip(25,3,6,4,'park');
  strip(25,25,6,6,'park');
  // The outskirts rise above the level city blocks and frame the canal.
  for(const [x,z,w,h,d] of [[4,-3,8,1.35,4],[15,-4,11,1.7,5],[29,-3,9,1.95,4]]){
    paint('ball','park',x,-.15,z,w,h,d,0,0,true);
  }
  for(const [x,z] of [[25.5,3.5],[30.6,3.8],[25.8,6.6],[30.7,6.6],[26,29],[28.6,30.5],[29.4,26.2]]){
    paint('ball','frond',x,.19,z,.62,.44,.53);
    paint('ball','leafLight',x+.18,.21,z+.13,.39,.37,.43);
  }
  strip(world.map.canal,-4,5,extent+8,'water',-.005);
  strip(world.map.canal-.64,-4,.64,extent+8,'pavement',.027);
  for (let i=0;i<extent;i+=2) {
    const x=world.map.canal+.45+(i%6)*.64;
    box('ripple',x,.011,i,.62+(i%3)*.16,.006,.024);
  }
  const roadLength=world.map.canal, roadWidth=world.map.roadWidth;
  for(let i=0;i<14;i++){
    const x=world.map.canal-.54,z=2+2.2*i;
    box('laterite',x,.18,z,.17,.32,.17);
    if(i<13)box('laterite',x,.25,z+1.1,.092,.055,2.18);
  }
  for (const n of world.map.roads) {
    strip(n-.24,0,roadWidth+.48,roadLength,'pavement',.041);
    strip(0,n-.24,roadLength,roadWidth+.48,'pavement',.042);
    strip(n,0,roadWidth,roadLength,'road',.057);
    strip(0,n,roadLength,roadWidth,'road',.059);
    for(let i=1;i<world.map.roads.length;i++){
      const start=world.map.roads[i-1]+roadWidth+.23,end=world.map.roads[i]-.23;
      const center=(start+end)*.5,length=end-start;
      for(const side of [-.09,roadWidth+.09]){
        box('kerb',n+side,.064,center,.074,.042,length);
        box('kerb',center,.065,n+side,length,.042,.074);
      }
    }
    for (let k=0;k<roadLength;k+=1.36) {
      if(world.map.roads.some(q=>k>=q-.5&&k<=q+roadWidth+.12))continue;
      box('stripe',n+roadWidth/2,.078,k,.028,.005,.44);
      box('stripe',k,.078,n+roadWidth/2,.44,.005,.028);
    }
  }
  for(const x of [8,16,24]) {
    for(let i=0;i<5;i++)box('stripe',x+.22+i*.34,.076,x+2.32,.16,.006,.46);
    box('stripe',x+1.48,.075,x+2.70,.75,.008,.045);
  }
  // Landscaped corners use existing verge space, keeping walkable plot approaches clear.
  for(const [x,z] of [[4,4],[12,4.1],[4,12],[20,4],[4,20],[19.7,28.1],[26,4],[25.8,11.1],[26.2,20],[26,27]]){
    box('laterite',x,.065,z,.83,.09,.38);
    for(let i=0;i<3;i++){
      paint('ball',i%2?'foliage':'fern',x+(i-1)*.23,.19+i*.025,z,.35,.36,.30);
    }
  }

  function house(draw,x,z,w,d,variant,floors=1,shop=false) {
    const h=floors*(shop?.67:.64);
    draw('box','concrete',x+w/2,.12,z+d/2,w,.16,d);
    const shell=variant===1?'plaster':'wall';
    draw('box',shell,x+w/2,.2+h/2,z+d/2,w*.95,h,d*.95,0,0,true);
    draw('box',floors>2?'cement':'laterite',x+w*.087,.2+h/2,z+d*.5,w*.09,h*.95,d*.965);
    for(let storey=0;storey<floors;storey++){
      const y=.47+storey*(shop?.67:.64);
      const columns=shop?2:Math.max(2,Math.round(w/.7));
      for(let j=0;j<columns;j++){
        const along=(j+.5)/columns;
        if(!storey&&!shop&&j===0)continue;
        draw('box','trim',x+w*along,y,z+d*.98,w/(columns*1.62),.415,.05);
        draw('box','glass',x+w*along,y,z+d,.86*w/(columns*1.62),.32,.027);
        draw('box','trim',x+w*along,y,z+d*.02,w/(columns*1.62),.40,.05);
        draw('box','glass',x+w*along,y,z,.86*w/(columns*1.62),.30,.027);
        draw('box','trim',x+w*along,y-.16,z,.96*w/(columns*1.62),.055,.075);
      }
      for(const fraction of [.31,.7]){
        draw('box','glass',x+w*.984,y,z+d*fraction,.032,.28,d*.19);
        draw('box','glass',x+w*.016,y,z+d*fraction,.032,.28,d*.19);
      }
      if(storey>0){
        draw('box','concrete',x+w/2,y-.22,z+d*.91,w,.075,d*.22);
        draw('box','glass',x+w/2,y-.11,z+d*1.02,w*.79,.15,.024);
        draw('box','trim',x+w/2,y-.031,z+d*1.028,w*.84,.027,.042);
      }
    }
    if(shop){
      draw('box','shopfront',x+w*.50,.42,z+d*.998,w*.81,.44,.047);
      for(const fraction of [.13,.55,.87])draw('box','dark',x+w*fraction,.43,z+d*1.019,.027,.47,.033);
      draw('box','dark',x+w*.5,.67,z+d*1.011,w*.85,.105,.036);
      draw('box','light',x+w*.27,.67,z+d*1.028,w*.28,.019,.015);
    }else{
      draw('box','trim',x+w*.235,.397,z+d*.988,Math.min(.38,w*.31),.46,.056);
      draw('box','door',x+w*.235,.39,z+d*1.002,Math.min(.30,w*.24),.41,.035);
      draw('box','hub',x+w*.269,.395,z+d*1.017,.043,.014,.014);
      draw('box','concrete',x+w*.235,.082,z+d*1.012,.48,.065,.25);
    }
    const eave=h+.23;
    if(variant===1||floors>2||shop){
      draw('box','roof',x+w/2,eave,z+d/2,w*1.03,.13,d*1.03,0,0,true);
      if(shop){
        for(let i=0;i<5;i++)draw('box',i%2?'trim':'red',x+w*(i+.5)/5,.62,z+d*1.056,w/5,.04,.25);
      }else{
        draw('box','concrete',x+w*.5,eave+.07,z+d*.47,w*.89,.075,d*.91);
      }
      if(floors>2)draw('box','concrete',x+w*.66,eave+.17,z+d*.47,w*.32,.31,d*.32);
    }else{
      const angle=.39, span=w*.53;
      draw('gable',shell,x+w*.5,eave-.025,z+d*.5,w*.95,w*.41,d*.96);
      draw('box','dark',x+w*.5,eave-.027,z+d*.5,w*1.045,.031,d*1.046);
      draw('box','tile',x+w*.25,eave+Math.sin(angle)*span*.55,z+d/2,span,.105,d*1.04,0,angle,true);
      draw('box','tile',x+w*.75,eave+Math.sin(angle)*span*.55,z+d/2,span,.105,d*1.04,0,-angle,true);
      draw('box','tile',x+w/2,eave+Math.sin(angle)*span*.98,z+d/2,.1,.09,d*1.055);
      draw('box','tile',x+w*.25,.625,z+d*.94,w*.57,.065,d*.25);
    }
    if(!shop&&floors<3){
      for(const f of [.12,.84])draw('box','trim',x+w*f,.38,z+d*.94,.075,.46,.07);
    }
  }
  for(const [i,b] of world.fixed.entries()){
    if(b.kind==='shop')house(paint,b.x,b.y,1.16,2.14,1,2,true);
    else house(paint,b.x,b.y,2.62,2.13,b.s,i===4||i===8?4:b.s===1?2:1);
  }
  function palm(x,z,height){
    paint('pole','trunk',x+.035,height*.28,z,.17,height*.58,.17,0,-.08,true);
    paint('pole','trunk',x+.112,height*.76,z,.123,height*.51,.123,0,-.13,true);
    for(let j=0;j<7;j++){
      const angle=j*2*Math.PI/7+(x%1)*.64;
      const length=.74+(j%3)*.12;
      paint('frond',j%2?'frond':'leafLight',x+.159,height+.024,z,length,.72+(j%2)*.27,.54,angle,-.055,true);
    }
    paint('ball','frond',x+.15,height-.08,z,.24,.27,.24);
  }
  for(const [i,item] of world.scenery.entries()){
    const {x,y:z,kind}=item;
    if(kind==='palm')palm(x,z,1.45+(i%5)*.14);
    else if(kind==='tree'){
      paint('pole','trunk',x,.48,z,.19,.96,.2,0,0,true);
      paint('ball','leaf',x,1.07,z,1.09,.96,1.02,0,0,true);
      paint('ball','leafLight',x+.19,1.31,z-.1,.72,.66,.76,0,0,true);
      paint('ball','foliage',x-.39,1.19,z+.18,.66,.56,.67,0,0,true);
    }else{
      box('dark',x,.63,z,.05,1.26,.05);
      box('light',x+.1,1.23,z,.22,.068,.105);
    }
  }
  for(const district of world.districts??[]){
    const land=district.id==='farm'?'park':district.id==='industrial'?'verge':'grass';
    strip(district.x-.45,district.y-.48,district.w,district.h,land,-.018);
    for(let i=0;i<7;i++){
      const x=district.x+.45+i*3.46,y=district.y-.42;
      if(i%3===0)palm(x,y,1.35+i*.13);
      else {
        box('concrete',x,.08,y,.39,.12,.35);
        paint('ball','leaf',x,.30,y,.47,.45,.48);
      }
    }
  }
  // Broad river crossings link the original city to new neighbourhoods.
  for(const road of world.roads??[]){
    strip(road.x,road.y,road.w,road.h,road.local?'pavement':'road',.057);
    if(road.local)continue;
    const horizontal=road.w>road.h,length=horizontal?road.w:road.h;
    for(let at=2;at<length-1;at+=2.7){
      const x=road.x+(horizontal?at:road.w*.5),z=road.y+(horizontal?road.h*.5:at);
      box('stripe',x,.077,z,horizontal?.58:.034,.004,horizontal?.034:.58);
    }
  }
  for(const y of [16,32,66,96])for(const side of [.11,1.92]){
    box('concrete',36.5,.184,y+side,5.1,.18,.092);
    for(const x of [34.1,35.2,36.3,37.4,38.8])box('dark',x,.25,y+side,.074,.31,.074);
  }
  // The southwest estate has crop belts and a tree-lined country approach.
  for(let i=0;i<9;i++){
    strip(43+i*2.25,72,1.6,19,i%2?'park':'verge',-.016);
    if(i%2===0)palm(43+i*2.25,94,1.96);
  }
  for(const {x,y,kind} of world.landmarks??[]){
    box('concrete',x,.102,y,1.1,.18,1.04);
    if(kind==='lighthouse'||kind==='silo'){
      paint('pole',kind==='silo'?'cement':'trim',x,.92,y,.70,1.65,.70,0,0,true);
      paint('ball',kind==='silo'?'roof':'red',x,1.75,y,.65,.48,.65,0,0,true);
      if(kind==='lighthouse')paint('ball','light',x,1.63,y,.71,.22,.71);
    }else if(kind==='gate'||kind==='arcade'||kind==='gantry'){
      for(const side of [-1,1])box(kind==='gantry'?'steel':'laterite',x+side*.44,.72,y,.14,1.22,.22,true);
      box(kind==='arcade'?'tile':'dark',x,1.33,y,1.12,.17,.56,true);
    }else{
      paint('pole',kind==='spire'?'glazing':'laterite',x,.68,y,.43,1.14,.43,0,0,true);
      paint('ball',kind==='spire'?'hub':'foliage',x,1.46,y,.60,.58,.60,0,0,true);
    }
  }
  if(world.showroom){
    const b=world.showroom.building,w=b.right-b.left,d=b.bottom-b.top,cx=(b.left+b.right)/2,cz=(b.top+b.bottom)/2;
    box('pavement',cx,.067,b.bottom+.43,w+.34,.043,.91);
    box('concrete',cx,.097,cz,w,.19,d);
    box('concrete',cx,.63,b.top+.09,w,1.10,.17,true);
    box('roof',cx,1.28,cz,w+.21,.16,d+.28,true);
    for(const x of [b.left+.11,cx,b.right-.11]){
      box('trim',x,.65,b.bottom-.03,.10,1.14,.10,true);
      box('dark',x,.64,b.top+.03,.12,1.10,.10);
    }
    for(const s of [-1,1]){
      const x=cx+s*(w*.5-.09);
      box('shopfront',x,.69,cz,.07,.76,d*.77);
      box('dark',x,1.002,cz,.082,.055,d*.82);
    }
    box('red',cx,1.12,b.bottom+.035,w,.22,.12);
    for(const bay of world.bays){
      box('pavement',bay.x,.060,bay.y,.91,.034,.98);
      for(const side of [-1,1])box('stripe',bay.x+side*.39,.088,bay.y,.025,.006,.88);
    }
    for(const station of world.fuelStations){
      const pump=world.fuelPump(station);
      box('concrete',pump.x,.085,pump.y,.61,.08,.44);
      box('red',pump.x,.37,pump.y,.19,.57,.22);
      box('ink',pump.x,.48,pump.y+.124,.12,.10,.014);
      box('light',pump.x,.62,pump.y+.125,.12,.047,.02);
      box('dark',pump.x-.16,.33,pump.y,.026,.29,.028);
    }
  }
  for(const {type,kind,casts,parts} of batches.values()){
    const source=geometry(type,'batch:'+kind);
    source.material=material(kind);
    source.isPickable=false;
    source.receiveShadows=true;
    const matrices=new Float32Array(parts.length*16),tints=new Float32Array(parts.length*4);
    parts.forEach(({transform,color},i)=>{
      transform.copyToArray(matrices,i*16);
      const ink=tint(color);
      tints.set([ink.r,ink.g,ink.b,1],i*4);
    });
    source.thinInstanceSetBuffer('matrix',matrices,16,true);
    source.thinInstanceSetBuffer('color',tints,4,true);
    if(casts)casters.add(source);
  }
  batches.clear();

  function setQuality(choice) {
    quality=choice;
    cap=Math.min(globalThis.devicePixelRatio||1,choice==='low'?.78:choice==='high'?1.5:mobile?1:1.25);
    resolution=cap;
    frameCount=frameSum=lastFrame=0;
    engine.setHardwareScalingLevel(1/resolution);
    if(shadow)shadow.dispose();
    const size=lightQuality[choice];
    if(size){
      shadow=new B.ShadowGenerator(size,sun);
      shadow.usePercentageCloserFiltering=engine.webGLVersion>1&&choice==='high';
      shadow.usePoissonSampling=!shadow.usePercentageCloserFiltering;
      shadow.bias=.001;
      shadow.normalBias=.02;
      shadow.getShadowMap().refreshRate=B.RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
      for(const mesh of casters)shadow.addShadowCaster(mesh,false);
    }else shadow=null;
    engine.resize();
  }
  const plots=new Map();
  function releasePlot(display){
    for(const mesh of display.root.getChildMeshes()){shadow?.removeShadowCaster(mesh,false);casters.delete(mesh)}
    display.texture?.dispose();
    display.signMaterial?.dispose();
    display.root.dispose();
  }
  function syncPlots(lots,month,player){
    let changed=false;
    for(const lot of lots){
      if(lot.id!==lot.parcel)continue;
      const range=Math.hypot(lot.x-player.x,lot.y-player.y),prior=plots.get(lot.id);
      if(range>(prior?29:24)){
        if(prior){releasePlot(prior);plots.delete(lot.id);changed=true}
        continue;
      }
      const stage=lot.built?'villa':lot.finish?(lot.finish-month>1?'foundation':'structure'):'land';
      const detailed=lot.legacy||range<(prior?.detailed?16:13);
      const key=stage+'/'+lot.owned+'/'+detailed;
      let display=plots.get(lot.id);
      if(display?.key===key)continue;
      changed=true;
      if(display){
        releasePlot(display);
      }
      const x=lot.x,z=lot.y;
      const root=new B.TransformNode('plot:'+lot.id,scene);
      const draw=(type,color,px,py,pz,sx,sy,sz,yaw=0,tilt=0,casts=false)=>{
        const mesh=solid(root,type,color,px,py,pz,sx,sy,sz,yaw,tilt);
        if(casts){casters.add(mesh);shadow?.addShadowCaster(mesh,false)}
        return mesh;
      };
      draw('box',lot.owned?'owned':'vacant',x+1.625,.026,z+1.625,3.25,.055,3.25);
      for(const j of [.08,3.17]){
        draw('box','trim',x+j,.06,z+1.625,.035,.09,3.25);
        draw('box','trim',x+1.625,.06,z+j,3.25,.09,.035);
      }
      draw('box','pavement',x+1.38,.057,z+2.72,.5,.02,1.03);
      if(stage==='villa'){
        const floors={apartment:4,office:4,hotel:3,villa:2,waterfront:2}[lot.category]??1;
        if(!detailed){
          const tall=floors*.64;
          draw('box','concrete',x+1.44,.15,z+1.25,2.6,.21,2.11);
          draw('box',lot.category==='warehouse'?'cement':'wall',x+1.44,.24+tall/2,z+1.25,2.48,tall,2.02,0,0,true);
          draw('box','roof',x+1.44,.25+tall,z+1.25,2.61,.13,2.16);
          for(let level=0;level<floors;level++){
            draw('box','glass',x+1.44,.55+level*.64,z+2.28,1.88,.24,.036);
            draw('box','trim',x+1.44,.405+level*.64,z+2.30,2.09,.052,.15);
          }
        }else if(lot.category==='warehouse'){
          draw('box','concrete',x+1.38,.16,z+1.35,2.72,.24,2.45);
          draw('box','cement',x+1.38,.65,z+1.3,2.48,.91,2.22,0,0,true);
          draw('gable','roof',x+1.38,1.105,z+1.3,2.62,.43,2.39,0,0,true);
          for(const offset of [.75,1.93])draw('box','dark',x+offset,.53,z+2.43,.68,.68,.07);
        }else{
          house(draw,x+.25,z+.26,2.4,1.99,lot.category==='farmhouse'?0:lot.id%3,floors,lot.category==='shop');
        }
        if(detailed&&['villa','waterfront','hotel'].includes(lot.category)){
          for(const offset of [.10,3.12])draw('box','laterite',x+offset,.17,z+1.50,.09,.31,3);
          draw('box','pavement',x+2.52,.061,z+2.70,1.13,.046,.63);
        }
      }else if(lot.category==='agricultural'){
        for(let row=0;row<5;row++){
          draw('box','soil',x+1.45,.067,z+.45+row*.43,2.55,.048,.27);
          draw('box',row%2?'foliage':'park',x+1.45,.106,z+.45+row*.43,2.46,.07,.14);
        }
      }
      else if(stage!=='land'){
        draw('box','soil',x+1.44,.07,z+1.32,2.56,.12,2.16);
        draw('box','concrete',x+1.44,.19,z+1.32,2.25,.17,1.85);
        const high=stage==='structure'?1:.3;
        for(const px of [x+.42,x+2.47])for(const pz of [z+.49,z+2.07]){
          draw('box','concrete',px,.25+high/2,pz,.13,high,.13,0,0,true);
        }
        if(stage==='structure'){
          draw('box','steel',x+2.59,1.05,z+.57,.084,1.9,.09);
          draw('box','steel',x+1.59,1.98,z+.57,2.15,.07,.08);
        }
      }
      draw('box','dark',x+1.35,.33,z+2.83,.055,.66,.055);
      const sign=B.MeshBuilder.CreatePlane('property sign '+lot.id,{width:.98,height:.32,sideOrientation:B.Mesh.DOUBLESIDE},scene);
      sign.parent=root;
      sign.position.set(x+1.35,.8,z+2.83);
      sign.billboardMode=B.Mesh.BILLBOARDMODE_Y;
      sign.metadata={plotId:lot.id};
      const signMaterial=new B.StandardMaterial('plot sign '+lot.id,scene);
      const texture=new B.DynamicTexture('sign text '+lot.id,{width:256,height:84},scene,false);
      texture.drawText(lot.category==='apartment'?'APARTMENTS':lot.owned?stage==='villa'?'OWNED':stage==='land'?'OWNED':'BUILDING':'FOR SALE',
        null,54,'bold 39px sans-serif',lot.owned?'#ffffff':'#20251d',lot.owned?'#263a34':'#f1c96b',true);
      signMaterial.diffuseTexture=texture;
      signMaterial.emissiveTexture=texture;
      signMaterial.emissiveColor=rgb('#c9c9c9');
      signMaterial.disableLighting=true;
      sign.material=signMaterial;
      plots.set(lot.id,{root,key,detailed,sign,texture,signMaterial});
    }
    for(const marker of world.markers??[]){
      const key='district:'+marker.district;
      const current=plots.get(key),distance=Math.hypot(marker.x-player.x,marker.y-player.y);
      if(current&&distance>34){releasePlot(current);plots.delete(key);continue}
      if(current||distance>27)continue;
      const location=world.districts.find(d=>d.id===marker.district);
      const root=new B.TransformNode(key,scene);
      const board=B.MeshBuilder.CreatePlane(key,{width:3.85,height:1.26,sideOrientation:B.Mesh.DOUBLESIDE},scene);
      board.parent=root;board.position.set(marker.x,1.50,marker.y);
      board.billboardMode=B.Mesh.BILLBOARDMODE_Y;board.isPickable=false;
      solid(root,'pole','dark',marker.x,.67,marker.y,.10,1.32,.10);
      const texture=new B.DynamicTexture(key,{width:512,height:160},scene,false);
      texture.drawText(location.name,null,66,'bold 27px sans-serif','#ffffff','#263a34',true,false);
      texture.drawText(location.landmark,null,117,'25px sans-serif','#e6cd97',null,true,true);
      const signMaterial=new B.StandardMaterial(key,scene);
      signMaterial.diffuseTexture=texture;signMaterial.emissiveTexture=texture;
      signMaterial.emissiveColor=rgb('#d4d4d4');signMaterial.disableLighting=true;
      board.material=signMaterial;
      plots.set(key,{root,texture,signMaterial});
    }
    if(changed)shadow?.getShadowMap().resetRefreshCounter();
  }

  function character(name,style,main=false) {
    const root=new B.TransformNode(name,scene);
    const core=new B.TransformNode('body',scene);
    core.parent=root;
    core.scaling.set(style.width,style.height,1);
    const part=(type,color,x,y,z,sx,sy,sz,parent=core)=>solid(parent,type,color,x,y,z,sx,sy,sz);
    const joint=(name,parent,x,y,z)=>{
      const node=new B.TransformNode(name,scene);
      node.parent=parent;
      node.position.set(x,y,z);
      return node;
    };
    part('pelvis',style.bottom,0,.267,0,.153,.085,.11);
    const torso=joint('upper body',core,0,.285,0);
    part('torso',style.top,0,.094,0,.173,.177,.112,torso);
    part('limb',style.skin,0,.187,0,.052,.055,.049,torso);
    part('head',style.skin,0,.244,.002,.087,.108,.092,torso);
    part('hair',style.hair,0,.279,-.008,.091,style.style===2?.063:.047,.093,torso);
    for(const side of [-1,1])part('ball',style.skin,side*.040,.243,0,.017,.024,.022,torso);
    part('ball',style.skin,0,.239,.044,.024,.027,.023,torso);
    for(const side of [-1,1]){
      part('box','blackHair',side*.016,.254,.047,.010,.007,.005,torso);
      if(style.style===2)part('ball',style.hair,side*.032,.227,-.034,.027,.078,.044,torso);
    }
    part('box','brownHair',0,.219,.043,.014,.004,.004,torso);
    if(main||style.style===0){
      for(const side of [-1,1])part('box',main?'trim':style.top,side*.023,.165,.049,.021,.032,.008,torso);
    }
    if(main){
      part('box','trim',-.045,.133,.050,.021,.015,.007,torso);
      const marker=part('ball','light',0,.65,0,.05,.05,.05);
      marker.billboardMode=B.Mesh.BILLBOARDMODE_Y;
    }
    const limbs=[];
    for(const side of [-1,1]){
      const hip=joint('hip',core,side*.043,.266,0);
      part('limb',style.bottom,0,-.065,0,.082,.145,.087,hip);
      const knee=joint('knee',hip,0,-.128,0);
      part('limb',style.bottom,0,-.055,0,.066,.13,.068,knee);
      const ankle=joint('ankle',knee,0,-.116,0);
      part('shoe','dark',0,.006,.026,.063,.046,.112,ankle);
      part('shoe','hub',0,-.014,.026,.064,.009,.115,ankle);
      const shoulder=joint('shoulder',torso,side*.077,.137,0);
      part('limb',style.top,0,-.034,0,.065,.081,.066,shoulder);
      part('limb',style.skin,0,-.066,0,.046,.062,.052,shoulder);
      const elbow=joint('elbow',shoulder,0,-.090,0);
      part('limb',style.skin,0,-.039,0,.048,.093,.048,elbow);
      part('shoe',style.skin,0,-.087,.001,.044,.057,.036,elbow);
      limbs.push({hip,knee,ankle,shoulder,elbow,side});
    }
    return {root,core,torso,limbs,heading:0,weight:0,style};
  }
  const avatar=character('player',{top:'shirt',bottom:'charcoalCloth',skin:'skin',hair:'blackHair',height:1.04,width:1.07,pace:1,style:0},true);
  const contact=B.MeshBuilder.CreateDisc('player contact shadow',{radius:.15,tessellation:12,sideOrientation:B.Mesh.DOUBLESIDE},scene);
  const contactMaterial=new B.StandardMaterial('contact shadow',scene);
  contactMaterial.disableLighting=true;
  contactMaterial.emissiveColor=rgb('#25372f');
  contactMaterial.alpha=.3;
  contact.material=contactMaterial;
  contact.rotation.x=Math.PI/2;
  contact.scaling.y=.73;
  contact.isPickable=false;
  const walkers=world.walkers.map((_,i)=>character('pedestrian '+i,residentStyles[i%residentStyles.length]));
  const cars=world.vehicles.map((_,i)=>{
    const root=new B.TransformNode('traffic '+i,scene);
    const color=['ochre','trim','teal','red'][i%4];
    const larger=i>=5;
    const length=larger?1.27:[.80,.69,.84,.73][i%4],width=larger?.43:[.36,.33,.39,.34][i%4];
    const tall=i%3===2||larger;
    solid(root,'underbody',color,0,.137,0,width,.229,length);
    solid(root,'greenhouse','glazing',0,.254,-length*.071,width*.77,tall?.184:.139,length*.60);
    solid(root,'underbody',color,0,tall?.327:.303,-length*.092,width*.70,.055,length*(tall?.39:.29));
    solid(root,'box','dark',0,.11,length*.490,width*.63,.037,.018);
    if(i===5){
      solid(root,'box','teal',0,.31,-length*.15,width*.86,.29,length*.64);
      for(const side of [-1,1])solid(root,'box','glazing',side*width*.428,.344,-length*.11,.022,.11,length*.57);
    }
    if(i>=6)solid(root,'box','trim',0,.30,-length*.20,width*.91,.35,length*.58);
    for(const side of [-1,1]){
      for(const at of [-.31,.30]){
        const x=side*width*.43,z=length*at;
        solid(root,'tyre','ink',x,.074,z,.156,.087,.156,0,Math.PI/2);
        solid(root,'pole','hub',x+side*.039,.074,z,.089,.024,.089,0,Math.PI/2);
      }
      solid(root,'box','light',side*width*.33,.154,length*.479,.061,.042,.016);
      solid(root,'box','tail',side*width*.35,.155,-length*.480,.061,.043,.017);
      solid(root,'ball','dark',side*width*.455,.235,length*.076,.103,.038,.060);
    }
    return root;
  });
  function facilitySign(label,x,y,z,width){
    const board=B.MeshBuilder.CreatePlane(label,{width,height:.27,sideOrientation:B.Mesh.DOUBLESIDE},scene);
    board.position.set(x,y,z);
    board.isPickable=false;
    board.billboardMode=B.Mesh.BILLBOARDMODE_Y;
    const material=new B.StandardMaterial(label,scene);
    const texture=new B.DynamicTexture(label,{width:512,height:96},scene,false);
    texture.drawText(label.toUpperCase(),null,62,'bold 35px sans-serif','#fff','#23343c',true);
    material.diffuseTexture=texture;material.emissiveTexture=texture;
    material.disableLighting=true;material.emissiveColor=rgb('#d9d9d9');
    board.material=material;
  }

  function ownedModel(model,color,name){
    const spec=world.vehicleModels[model],root=new B.TransformNode(name,scene);
    const {width:w,length:l,roof}=spec;
    const wheels=[],signals=[];
    const bike=model==='moto';
    let door=null;
    const part=(type,c,x,y,z,sx,sy,sz,parent=root)=>solid(parent,type,c,x,y,z,sx,sy,sz);
    if(bike){
      part('underbody',color,0,.20,.035,w,.17,l*.72);
      part('ball',color,0,.255,.06,w*.87,.12,l*.38);
      part('shoe','ink',0,.274,-.083,w*.84,.06,l*.45);
      part('pole','dark',0,.218,l*.32,.034,.20,.031);
      part('box','hub',0,.334,l*.29,w*1.26,.02,.026);
      part('ball','light',0,.264,l*.4,.094,.075,.061);
      part('ball','tail',0,.215,-l*.45,.09,.041,.035);
    }else{
      const flat=model==='sport'||model==='luxury';
      part('underbody',color,0,.137,0,w,.228,l);
      part('greenhouse','glazing',0,.236+roof*.14,-l*.067,w*.77,roof,l*(model==='pickup'?.46:.61));
      part('underbody',color,0,.265+roof*.36,-l*.075,w*.70,.053,l*(model==='pickup'?.26:.31));
      part('box','dark',0,.102,l*.498,w*.70,.045,.021);
      part('box','dark',0,.117,-l*.498,w*.77,.042,.020);
      if(model==='pickup'){
        part('box','dark',0,.222,-l*.316,w*.76,.029,l*.30);
        for(const side of [-1,1])part('box',color,side*w*.422,.25,-l*.315,.043,.074,l*.31);
      }
      for(const side of [-1,1]){
        part('box','hub',side*w*.465,.188,-.018,.009,.016,.054);
        part('ball','dark',side*w*.46,.242,l*.11,.095,.036,.063);
        part('box','light',side*w*.326,.155,l*.477,w*.23,flat?.026:.048,.028);
        part('box','tail',side*w*.346,.153,-l*.477,w*.24,flat?.027:.044,.026);
        const a=part('box','gold',side*w*.408,.159,l*.492,w*.115,.025,.028);
        const b=part('box','gold',side*w*.41,.159,-l*.490,w*.10,.022,.026);
        a.setEnabled(false);b.setEnabled(false);signals.push({side,a,b});
      }
      door=new B.TransformNode('door hinge',scene);
      door.parent=root;door.position.set(-w*.457,.178,l*.118);
      part('box',color,0,0,-l*.115,.018,.083,l*.215,door);
      part('box','hub',-.013,.017,-l*.179,.016,.012,.035,door);
    }
    const wheelWidth=bike?.048:.083;
    for(const ax of [-1,1])for(const s of bike?[0]:[-1,1]){
      const pivot=new B.TransformNode('steering axle',scene);
      pivot.parent=root;pivot.position.set(s*w*.435,.078,laneAxle(ax,l));
      const roll=new B.TransformNode('wheel rolling',scene);roll.parent=pivot;
      const tyre=part('tyre','ink',0,0,0,bike?.168:.158,wheelWidth,.163,roll);
      tyre.rotation.z=Math.PI/2;
      const hub=part('pole','hub',(s||1)*wheelWidth*.50,0,0,.086,.019,.086,roll);
      hub.rotation.z=Math.PI/2;
      part('box','dark',(s||1)*wheelWidth*.62,0,0,.01,.057,.015,roll);
      wheels.push({pivot,roll,front:ax===1});
    }
    return {root,wheels,door,signals};
  }
  function laneAxle(sign,length){return length*(sign>0?.31:-.30)}
  const ownerMeshes=new Map();
  let preview,previewKey='';
  if(world.showroom){
    const b=world.showroom.building,depth=(b.top+b.bottom)/2+.1;
    for(const [index,model,color] of [[0,'sport','red'],[2,'hatch','trim']]){
      const display=ownedModel(model,color,'showroom '+model);
      display.root.position.set(b.left+.78+1.54*index,.181,depth);
      display.root.rotation.y=-.43;
    }
    facilitySign(world.showroom.name,(b.left+b.right)/2,1.17,b.bottom+.11,3.56);
    for(const f of world.fuelStations){const pump=world.fuelPump(f);facilitySign(f.name,pump.x,.84,pump.y,1.94)}
  }
  function showFleet(frame){
    if(world.showroom&&Math.hypot(world.showroom.x-frame.player.x,world.showroom.y-frame.player.y)<30){
      const choice=frame.showroomPreview??{model:'premium',color:'teal'};
      const key=choice.model+'/'+choice.color;
      if(previewKey!==key){
        preview?.root.dispose();
        preview=ownedModel(choice.model,choice.color,'showroom display');
        const b=world.showroom.building;
        preview.root.position.set(b.left+2.32,.181,(b.top+b.bottom)/2+.1);
        preview.root.rotation.y=-.43;
        previewKey=key;
      }
    }
    const active=frame.driving?.car?.id;
    const visible=new Set();
    for(const v of frame.vehicles??[]){
      if(v.id!==active&&Math.hypot(v.x-frame.player.x,v.y-frame.player.y)>25)continue;
      visible.add(v.id);
      let mesh=ownerMeshes.get(v.id);
      if(!mesh){mesh=ownedModel(v.model,v.color,'owned vehicle '+v.id);ownerMeshes.set(v.id,mesh)}
      mesh.root.position.set(v.x,.073,v.y);
      mesh.root.rotation.y=v.heading;
      const motion=v.id===active?frame.driving:null;
      for(const w of mesh.wheels){
        if(w.front)w.pivot.rotation.y=(motion?.steer??0)*.34;
        if(motion)w.roll.rotation.x=motion.wheel;
      }
      if(mesh.door){
        const remaining=frame.doorPulse?.id===v.id?frame.doorPulse.until-frame.time:0;
        mesh.door.rotation.y=remaining>0?-Math.sin(Math.PI*Math.min(1,remaining/.53))*.82:0;
      }
      for(const signal of mesh.signals){
        const on=motion&&motion.steer===signal.side&&Math.abs(motion.speed)<2.2&&Math.floor(frame.time*3)%2===0;
        signal.a.setEnabled(Boolean(on));signal.b.setEnabled(Boolean(on));
      }
    }
    for(const [id,mesh] of ownerMeshes){
      if(visible.has(id))continue;
      mesh.root.dispose();ownerMeshes.delete(id);
    }
  }
  const cursor=solid(null,'pole','gold',0,.09,0,.27,.026,.27);
  cursor.setEnabled(false);
  setQuality(quality);

  function pointActor(actor,x,z,angle,motion,phase,time,dt,running=false){
    const {root,core,torso,limbs,style}=actor;
    const blend=1-Math.exp(-dt*11);
    const turn=Math.atan2(Math.sin(angle-actor.heading),Math.cos(angle-actor.heading));
    actor.heading+=turn*(1-Math.exp(-dt*14));
    actor.weight+=(motion-actor.weight)*blend;
    const weight=actor.weight, sway=Math.sin(phase), lift=Math.abs(sway);
    const idle=Math.sin(time*2.6+style.style*2);
    root.position.set(x,.088,z);
    root.rotation.y=actor.heading;
    core.position.set(Math.cos(phase)*.011*weight,.012*lift*weight+idle*.004*(1-weight),0);
    torso.rotation.set((running?.20:.08)*weight + idle*.016*(1-weight),sway*.12*weight,.045*sway*weight+idle*.018*(1-weight));
    for(const {hip,knee,ankle,shoulder,elbow,side} of limbs){
      const cycle=phase+(side===1?Math.PI:0), swing=Math.sin(cycle);
      const bend=Math.max(0,Math.cos(cycle));
      hip.rotation.x=(swing*(running?.68:.47)-bend*.12)*weight;
      knee.rotation.x=bend*(running?1.07:.77)*weight;
      ankle.rotation.x=(-hip.rotation.x-knee.rotation.x)*.50;
      shoulder.rotation.x=(-swing*(running?.56:.39)-.05)*weight;
      shoulder.rotation.z=side*(.12+.035*weight);
      elbow.rotation.x=-.15-.31*Math.max(0,-swing)*weight;
    }
  }

  const gestures=new Map();
  let drag=false;
  const pointerDown=e=>{
    if(!input.active()||e.button!==0)return;
    if(!gestures.size)drag=false;
    gestures.set(e.pointerId,{x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY});
    if(gestures.size>1)drag=true;
    canvas.setPointerCapture?.(e.pointerId);
  };
  function pinchDistance(){
    const [a,b]=gestures.values();
    return b?Math.hypot(a.x-b.x,a.y-b.y):0;
  }
  function zoomBy(factor){camera.radius=Math.max(2.9,Math.min(13,camera.radius*factor))}
  const pointerMove=e=>{
    const old=gestures.get(e.pointerId);
    if(!old||!input.active())return;
    const prev=pinchDistance();
    const dx=e.clientX-old.x,dy=e.clientY-old.y;
    old.x=e.clientX;old.y=e.clientY;
    if(prev>0){
      const next=pinchDistance();
      if(next>0)zoomBy(prev/next);
      return;
    }
    if(Math.hypot(old.x-old.startX,old.y-old.startY)>5)drag=true;
    if(drag){
      camera.alpha-=dx*.006;
      camera.beta=Math.max(.51,Math.min(1.28,camera.beta-dy*.005));
    }
  };
  function pick(clientX,clientY){
    const rect=canvas.getBoundingClientRect();
    const x=clientX-rect.left,y=clientY-rect.top;
    const ray=scene.createPickingRay(x,y,B.Matrix.Identity(),camera);
    const hit=scene.pickWithRay(ray,mesh=>mesh.metadata?.plotId!==undefined);
    if(hit?.hit)return {id:hit.pickedMesh.metadata.plotId};
    const distance=ray.intersectsPlane(new B.Plane(0,1,0,-.06));
    if(distance===null)return null;
    const point=ray.origin.add(ray.direction.scale(distance));
    return {x:point.x,y:point.z};
  }
  const pointerUp=e=>{
    if(!gestures.delete(e.pointerId)||drag||!input.active())return;
    const selected=pick(e.clientX,e.clientY);
    if(selected)input.navigate(selected);
  };
  const cancel=e=>{gestures.delete(e.pointerId);if(!gestures.size)drag=false};
  const wheel=e=>{if(input.active()){e.preventDefault();zoomBy(Math.exp(e.deltaY*.001))}};
  const handlers={pointerdown:pointerDown,pointermove:pointerMove,pointerup:pointerUp,pointercancel:cancel,lostpointercapture:cancel,wheel};
  for(const [name,handler] of Object.entries(handlers))canvas.addEventListener(name,handler,{passive:false});

  function adaptResolution(now){
    const elapsed=now-lastFrame;
    lastFrame=now;
    if(quality!=='balanced'||elapsed<=0||elapsed>600){frameCount=frameSum=0;return}
    frameCount++;
    frameSum+=elapsed;
    if(frameCount<12||frameSum<1600)return;
    const fps=1000*frameCount/frameSum;
    frameCount=frameSum=0;
    const next=fps<28?Math.max(.64,resolution*.85):fps>49?Math.min(cap,resolution*1.1):resolution;
    if(Math.abs(next-resolution)<.025)return;
    resolution=next;
    engine.setHardwareScalingLevel(1/resolution);
    engine.resize();
  }
  let heading=0,lastX=NaN,lastZ=NaN,revision,streamX=Infinity,streamZ=Infinity,followingCar=null,lastCarHeading=0,footZoom=6.7;
  function render(frame){
    if(revision!==frame.revision||Math.hypot(frame.player.x-streamX,frame.player.y-streamZ)>2){
      syncPlots(frame.lots,frame.month,frame.player);
      revision=frame.revision;streamX=frame.player.x;streamZ=frame.player.y;
    }
    const {player,dt,time}=frame;
    const dx=player.x-lastX,dz=player.y-lastZ;
    if(player.walk&&Math.hypot(dx,dz)>.001)heading=Math.atan2(dx,dz);
    lastX=player.x;lastZ=player.y;
    const vehicle=frame.driving?.car;
    avatar.root.setEnabled(!vehicle);
    contact.setEnabled(!vehicle);
    if(!vehicle){
      pointActor(avatar,lastX,lastZ,heading,player.walk,player.stride,time,dt,player.running);
      contact.position.set(lastX,.081,lastZ);
      if(followingCar!==null){camera.radius=footZoom;followingCar=null}
    }else{
      if(followingCar!==vehicle.id){
        footZoom=camera.radius;
        camera.radius=Math.max(5.5,Math.min(camera.radius,7.5));
        camera.alpha=-Math.PI/2-vehicle.heading;
        followingCar=vehicle.id;lastCarHeading=vehicle.heading;
      }
      const turn=Math.atan2(Math.sin(vehicle.heading-lastCarHeading),Math.cos(vehicle.heading-lastCarHeading));
      camera.alpha-=turn*(1-Math.exp(-dt*8));
      lastCarHeading+=turn*(1-Math.exp(-dt*8));
    }
    showFleet(frame);
    const position=v(lastX,vehicle ? .42 : .58,lastZ);
    B.Vector3.LerpToRef(center,position,B.Vector3.DistanceSquared(center,position)>16?1:1-Math.exp(-dt*9),center);
    camera.target.copyFrom(center);
    const crowdRange=14+camera.radius*.55;
    for(const [i,walker] of walkers.entries()){
      const p=world.sampleRoute(world.walkers[i],time);
      const nearby=(p.x-lastX)**2+(p.y-lastZ)**2<crowdRange**2;
      if(walker.root.isEnabled()!==nearby)walker.root.setEnabled(nearby);
      if(!nearby)continue;
      pointActor(walker,p.x,p.y,Math.atan2(p.dx,p.dy),.62,time*world.walkers[i].speed*6.7*walker.style.pace+i*1.12,time,dt);
    }
    for(const [i,car] of cars.entries()){
      const p=world.sampleRoute(world.vehicles[i],time);
      const nearby=(p.x-lastX)**2+(p.y-lastZ)**2<(crowdRange+4)**2;
      if(car.isEnabled()!==nearby)car.setEnabled(nearby);
      if(!nearby)continue;
      car.position.set(p.x,.063,p.y);
      car.rotation.y=Math.atan2(p.dx,p.dy);
    }
    cursor.setEnabled(Boolean(frame.target));
    if(frame.target)cursor.position.set(frame.target.x,.092,frame.target.y);
    engine.beginFrame();
    try{scene.render()}
    finally{engine.endFrame()}
    adaptResolution(performance.now());
  }
  return {
    scene,camera,render,setQuality,zoomBy,pick,
    rotate:delta=>{camera.alpha+=delta},
    movement:(x,y)=>movementVector(camera.alpha,x,y),
    resize:()=>engine.resize(),
    fps:()=>engine.getFps(),
    dispose(){
      if(disposed)return;
      disposed=true;
      for(const [name,handler] of Object.entries(handlers))canvas.removeEventListener(name,handler);
      scene.dispose();
    }
  };
}
