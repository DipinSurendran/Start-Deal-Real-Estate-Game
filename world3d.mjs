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
  blue:'#6588a0', pink:'#bd8494', ochre:'#c39b58', foam:'#c2d6c8'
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

  function material(color) {
    if (!materials.has(color)) {
      const mat = new B.StandardMaterial(color, scene);
      mat.diffuseColor = rgb(colors[color]);
      mat.specularColor = color === 'water' ? rgb('#47666c') : rgb('#171c19');
      mat.specularPower = color === 'water' ? 32 : 12;
      mat.freeze();
      materials.set(color, mat);
    }
    return materials.get(color);
  }
  function geometry(type, name) {
    if (type === 'ball') return B.MeshBuilder.CreateSphere(name, { diameter:1, segments:6 }, scene);
    if (type === 'pole') return B.MeshBuilder.CreateCylinder(name, { height:1, diameterTop:.65, diameterBottom:1, tessellation:6 }, scene);
    return B.MeshBuilder.CreateBox(name, { size:1 }, scene);
  }
  function solid(parent, type, color, x, y, z, sx, sy, sz, yaw=0, tilt=0) {
    const key=type+'/'+color;
    if(!shared.has(key)){
      const source=geometry(type,'shared:'+color);
      source.material=material(color);
      source.isVisible=false;
      source.isPickable=false;
      source.receiveShadows=true;
      shared.set(key,source);
    }
    const mesh=shared.get(key).createInstance(color);
    mesh.parent = parent;
    mesh.position.set(x,y,z);
    mesh.scaling.set(sx,sy,sz);
    mesh.rotation.set(0,yaw,tilt);
    mesh.isPickable = false;
    mesh.receiveShadows = true;
    return mesh;
  }
  function paint(type,color,x,y,z,sx,sy,sz,yaw=0,tilt=0,casts=false) {
    const key = type+'/'+color+'/'+casts;
    if (!batches.has(key)) batches.set(key,{type,color,casts,transforms:[]});
    batches.get(key).transforms.push(B.Matrix.Compose(v(sx,sy,sz),
      B.Quaternion.RotationYawPitchRoll(yaw,0,tilt),v(x,y,z)));
  }
  const strip = (x,z,w,d,color,y=.015) => paint('box',color,x+w/2,y,z+d/2,w,.026,d);
  const box = (color,x,y,z,w,h,d,shadow=false) => paint('box',color,x,y,z,w,h,d,0,0,shadow);

  box('grass',17,-.16,17,44,.26,44);
  strip(2,2,13,13,'verge');
  strip(18,18,13,13,'verge');
  strip(25,3,6,4,'park');
  strip(25,25,6,6,'park');
  // The outskirts rise above the level city blocks and frame the canal.
  for(const [x,z,w,h,d] of [[4,-3,8,1.35,4],[15,-4,11,1.7,5],[29,-3,9,1.95,4],[9,36,12,1.3,3.3],[25,36,12,1.6,4]]){
    paint('ball','park',x,-.15,z,w,h,d,0,0,true);
  }
  for(const [x,z] of [[25.5,3.5],[30.6,3.8],[25.8,6.6],[30.7,6.6],[26,29],[28.6,30.5],[29.4,26.2]]){
    paint('ball','frond',x,.19,z,.62,.44,.53);
    paint('ball','leafLight',x+.18,.21,z+.13,.39,.37,.43);
  }
  strip(world.map.canal,-4,6,43,'water',-.005);
  strip(world.map.canal-.64,-4,.64,43,'pavement',.027);
  for (let i=0;i<45;i++) {
    const x=world.map.canal+.45+(i%4)*1.15;
    box('ripple',x,.011,i*.87-3,.62+(i%3)*.16,.006,.024);
  }
  const roadLength=world.map.canal, roadWidth=world.map.roadWidth;
  for (const n of world.map.roads) {
    strip(n-.24,0,roadWidth+.48,roadLength,'pavement',.041);
    strip(0,n-.24,roadLength,roadWidth+.48,'pavement',.042);
    strip(n,0,roadWidth,roadLength,'road',.057);
    strip(0,n,roadLength,roadWidth,'road',.059);
    for (let k=0;k<roadLength;k+=1.36) {
      if(world.map.roads.some(q=>k>=q-.5&&k<=q+roadWidth+.12))continue;
      box('stripe',n+roadWidth/2,.078,k,.028,.005,.44);
      box('stripe',k,.078,n+roadWidth/2,.44,.005,.028);
    }
  }
  for(const x of [8,16,24]) {
    for(let i=0;i<5;i++)box('stripe',x+.22+i*.34,.076,x+2.32,.16,.006,.46);
  }

  function house(draw,x,z,w,d,variant,floors=1,shop=false) {
    const h=floors*(shop?.67:.64);
    draw('box','concrete',x+w/2,.12,z+d/2,w,.16,d);
    draw('box',variant===1?'plaster':'wall',x+w/2,.2+h/2,z+d/2,w*.95,h,d*.95,0,0,true);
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
        draw('box','trim',x+w/2,y-.12,z+d*1.01,w*.96,.14,.035);
      }
    }
    draw('box','door',x+w*.235,.39,z+d*.99,Math.min(.32,w*.28),.41,.05);
    const eave=h+.23;
    if(variant===1||floors>2||shop){
      draw('box','roof',x+w/2,eave,z+d/2,w*1.03,.13,d*1.03,0,0,true);
      if(shop)draw('box','red',x+w/2,.71,z+d*.98,w,.075,.21);
      if(floors>2)draw('box','concrete',x+w*.66,eave+.17,z+d*.47,w*.32,.31,d*.32);
    }else{
      const angle=.39, span=w*.53;
      draw('box','tile',x+w*.25,eave+Math.sin(angle)*span*.55,z+d/2,span,.105,d*1.04,0,angle,true);
      draw('box','tile',x+w*.75,eave+Math.sin(angle)*span*.55,z+d/2,span,.105,d*1.04,0,-angle,true);
      draw('box','tile',x+w/2,eave+Math.sin(angle)*span*.98,z+d/2,.1,.09,d*1.055);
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
    paint('pole','trunk',x,height*.5,z,.16,height,.16,.3,-.1,true);
    for(let j=0;j<6;j++){
      const a=j*Math.PI/3;
      paint('ball',j%2?'frond':'leafLight',x+Math.cos(a)*.39,height+.03,z+Math.sin(a)*.39,.95,.14,.28,-a,-.18,true);
    }
    paint('ball','frond',x,height,z,.35,.39,.34);
  }
  for(const [i,item] of world.scenery.entries()){
    const {x,y:z,kind}=item;
    if(kind==='palm')palm(x,z,1.45+(i%5)*.14);
    else if(kind==='tree'){
      paint('pole','trunk',x,.48,z,.19,.96,.2,0,0,true);
      paint('ball','leaf',x,1.07,z,1.09,.96,1.02,0,0,true);
      paint('ball','leafLight',x+.19,1.31,z-.1,.72,.66,.76,0,0,true);
    }else{
      box('dark',x,.63,z,.05,1.26,.05);
      box('light',x+.1,1.23,z,.22,.068,.105);
    }
  }
  for(const {type,color,casts,transforms} of batches.values()){
    const source=geometry(type,'batch:'+color);
    source.material=material(color);
    source.isPickable=false;
    source.receiveShadows=true;
    const matrices=new Float32Array(transforms.length*16);
    transforms.forEach((matrix,i)=>matrix.copyToArray(matrices,i*16));
    source.thinInstanceSetBuffer('matrix',matrices,16,true);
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
  function syncPlots(lots,month){
    let changed=false;
    for(const lot of lots){
      const stage=lot.built?'villa':lot.finish?(lot.finish-month>1?'foundation':'structure'):'land';
      const key=stage+'/'+lot.owned;
      let display=plots.get(lot.id);
      if(display?.key===key)continue;
      changed=true;
      if(display){
        for(const mesh of display.root.getChildMeshes()){shadow?.removeShadowCaster(mesh,false);casters.delete(mesh)}
        display.texture?.dispose();
        display.signMaterial?.dispose();
        display.root.dispose();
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
      if(stage==='villa')house(draw,x+.25,z+.26,2.4,1.99,lot.id%3);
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
      texture.drawText(lot.owned?stage==='villa'?'VILLA':stage==='land'?'OWNED':'BUILDING':'FOR SALE',
        null,54,'bold 39px sans-serif',lot.owned?'#ffffff':'#20251d',lot.owned?'#263a34':'#f1c96b',true);
      signMaterial.diffuseTexture=texture;
      signMaterial.emissiveTexture=texture;
      signMaterial.emissiveColor=rgb('#c9c9c9');
      signMaterial.disableLighting=true;
      sign.material=signMaterial;
      plots.set(lot.id,{root,key,sign,texture,signMaterial});
    }
    if(changed)shadow?.getShadowMap().resetRefreshCounter();
  }

  function character(name,color,main=false) {
    const root=new B.TransformNode(name,scene);
    const part=(type,c,x,y,z,sx,sy,sz,parent=root)=>solid(parent,type,c,x,y,z,sx,sy,sz);
    part('box',color,0,.24,0,.15,.18,.095);
    part('ball','skin',0,.39,.012,.105,.115,.095);
    part('ball','ink',0,.427,-.009,.111,.056,.103);
    if(main){
      part('box','trim',0,.28,.051,.025,.022,.01);
      part('box','light',0,.57,0,.10,.08,.035).billboardMode=B.Mesh.BILLBOARDMODE_Y;
    }
    const limbs=[];
    for(const side of [-1,1]){
      const leg=new B.TransformNode('leg',scene);
      leg.parent=root;leg.position.set(side*.048,.15,0);
      part('box','ink',0,-.071,0,.061,.147,.063,leg);
      part('box','dark',0,-.14,.018,.068,.034,.086,leg);
      const arm=new B.TransformNode('arm',scene);
      arm.parent=root;arm.position.set(side*.101,.30,0);
      part('box',color,0,-.032,0,.047,.072,.062,arm);
      part('box','skin',0,-.086,0,.039,.066,.052,arm);
      limbs.push({leg,arm,side});
    }
    return {root,limbs};
  }
  const avatar=character('player','shirt',true);
  const contact=B.MeshBuilder.CreateDisc('player contact shadow',{radius:.15,tessellation:12,sideOrientation:B.Mesh.DOUBLESIDE},scene);
  const contactMaterial=new B.StandardMaterial('contact shadow',scene);
  contactMaterial.disableLighting=true;
  contactMaterial.emissiveColor=rgb('#25372f');
  contactMaterial.alpha=.3;
  contact.material=contactMaterial;
  contact.rotation.x=Math.PI/2;
  contact.scaling.y=.73;
  contact.isPickable=false;
  const walkers=world.walkers.map((_,i)=>character('pedestrian '+i,['ochre','pink','blue','teal','red'][i%5]));
  const cars=world.vehicles.map((_,i)=>{
    const root=new B.TransformNode('traffic '+i,scene);
    solid(root,'box',['ochre','trim','teal','red'][i%4],0,.14,0,.37,.17,.64);
    solid(root,'box','glass',0,.248,-.036,.30,.114,.30);
    for(const x of [-.16,.16])for(const z of [-.19,.19])solid(root,'ball','ink',x,.081,z,.11,.13,.13);
    for(const x of [-.103,.103])solid(root,'box','light',x,.15,.322,.063,.041,.013);
    return root;
  });
  const cursor=solid(null,'pole','gold',0,.09,0,.27,.026,.27);
  cursor.setEnabled(false);
  setQuality(quality);

  function pointActor(actor,x,z,angle,swing){
    actor.root.position.set(x,.073,z);
    actor.root.rotation.y=angle;
    for(const {leg,arm,side} of actor.limbs){
      leg.rotation.x=side*swing;
      arm.rotation.x=-side*swing*.65;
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
  let heading=0,lastX=NaN,lastZ=NaN,revision;
  function render(frame){
    if(revision!==frame.revision){syncPlots(frame.lots,frame.month);revision=frame.revision}
    const {player,dt,time}=frame;
    const dx=player.x-lastX,dz=player.y-lastZ;
    if(player.walk&&Math.hypot(dx,dz)>.001)heading=Math.atan2(dx,dz);
    lastX=player.x;lastZ=player.y;
    pointActor(avatar,lastX,lastZ,heading,Math.sin(player.stride)*player.walk*.55);
    contact.position.set(lastX,.081,lastZ);
    const position=v(lastX,.58,lastZ);
    B.Vector3.LerpToRef(center,position,B.Vector3.DistanceSquared(center,position)>16?1:1-Math.exp(-dt*9),center);
    camera.target.copyFrom(center);
    for(const [i,walker] of walkers.entries()){
      const p=world.sampleRoute(world.walkers[i],time);
      pointActor(walker,p.x,p.y,Math.atan2(p.dx,p.dy),Math.sin(time*world.walkers[i].speed*5)*.42);
    }
    for(const [i,car] of cars.entries()){
      const p=world.sampleRoute(world.vehicles[i],time);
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
