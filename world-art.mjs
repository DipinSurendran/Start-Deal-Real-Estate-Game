// Original geometry. Each recipe becomes a shared Babylon mesh template.
function rings(rows, sides=8) {
  const positions=[],indices=[],uvs=[];
  for(let row=0;row<rows.length;row++){
    const [y,rx,rz,offset=0]=rows[row];
    for(let i=0;i<sides;i++){
      const angle=i*2*Math.PI/sides;
      positions.push(Math.cos(angle)*rx,y,offset+Math.sin(angle)*rz);
      uvs.push(i/sides,row/(rows.length-1));
    }
  }
  for(let j=0;j<rows.length-1;j++)for(let i=0;i<sides;i++){
    const a=j*sides+i,b=j*sides+(i+1)%sides;
    indices.push(a,b,a+sides,b,b+sides,a+sides);
  }
  for(let i=1;i<sides-1;i++){
    const top=(rows.length-1)*sides;
    indices.push(0,i+1,i,top,top+i,top+i+1);
  }
  return {positions,indices,uvs};
}
const recipes={
  torso:()=>rings([[-.5,.36,.40],[-.26,.39,.43],[.16,.48,.47],[.36,.49,.42],[.50,.25,.31]]),
  limb:()=>rings([[-.5,.31,.32],[-.37,.39,.40],[.06,.49,.46],[.34,.48,.45],[.5,.37,.38]],7),
  pelvis:()=>rings([[-.5,.42,.43],[-.20,.50,.48],[.20,.49,.49],[.50,.43,.44]],8),
  head:()=>rings([[-.5,.19,.21,.08],[-.36,.34,.34,.07],[-.10,.46,.44,.035],[.16,.50,.48],[.37,.41,.42,-.022],[.5,.16,.22,-.035]],10),
  hair:()=>rings([[-.5,.46,.45,-.07],[-.23,.50,.49,-.04],[.20,.45,.44,-.04],[.5,.25,.27,-.045]],9),
  shoe:()=>rings([[-.5,.45,.48,.07],[-.08,.49,.5,.07],[.24,.45,.44,.035],[.5,.35,.34,-.09]],8),
  tyre:()=>rings([[-.5,.36,.36],[-.4,.48,.48],[.4,.48,.48],[.5,.36,.36]],12),
  underbody:()=>vehicleHull([[-.5,.36,-.29,.04],[-.42,.48,-.42,.30],[.30,.49,-.42,.31],[.48,.43,-.29,.20],[.5,.36,-.23,.11]]),
  greenhouse:()=>vehicleHull([[-.5,.44,-.48,-.4],[-.28,.48,-.49,.23],[.19,.47,-.49,.48],[.5,.40,-.49,-.43]]),
  gable:()=>polyhedron([-.5,0,-.5,.5,0,-.5,0,.50,-.5,-.5,0,.5,.5,0,.5,0,.50,.5],
    [0,1,2,3,5,4,0,4,1,0,3,4,0,5,3,0,2,5,1,5,2,1,4,5]),
  frond:()=>frond(),
};
function polyhedron(positions,indices){
  return {positions,indices,uvs:positions.flatMap((x,i)=>i%3===0?[x+.5,positions[i+2]+.5]:[])};
}
function vehicleHull(stations){
  const positions=[],indices=[];
  for(const [z,w,low,high] of stations){
    const shoulder=low+Math.min(.12,(high-low)*.55);
    positions.push(-w*.80,low,z,w*.80,low,z,w,shoulder,z,w*.9,high,z,-w*.9,high,z,-w,shoulder,z);
  }
  for(let j=0;j<stations.length-1;j++)for(let i=0;i<6;i++){
    const a=j*6+i,b=j*6+(i+1)%6;
    indices.push(a,a+6,b,b,a+6,b+6);
  }
  const end=(stations.length-1)*6;
  for(let i=1;i<5;i++)indices.push(0,i,i+1,end,end+i+1,end+i);
  return polyhedron(positions,indices);
}
function frond(){
  const positions=[],indices=[],uvs=[];
  const profile=[[0,.015,.04],[.19,.12,.13],[.40,.18,.16],[.65,.15,.08],[.84,.09,-.08],[1,0,-.24]];
  for(const [x,w,y] of profile){
    positions.push(x,y-.035,-w,x,y+.03,0,x,y-.035,w);
    uvs.push(x,0,x,.5,x,1);
  }
  for(let row=0;row<profile.length-1;row++)for(let edge=0;edge<2;edge++){
    const a=row*3+edge;
    indices.push(a,a+3,a+1,a+1,a+3,a+4);
  }
  return {positions,indices,uvs};
}
export function makeWorldGeometry(B, scene, type, name){
  const factory=recipes[type];
  if(!factory)return null;
  const data=factory(),mesh=new B.Mesh(name,scene);
  const vertexData=new B.VertexData();
  Object.assign(vertexData,data,{normals:[]});
  B.VertexData.ComputeNormals(data.positions,data.indices,vertexData.normals);
  vertexData.applyToMesh(mesh);
  return mesh;
}
export const residentStyles=[
  {top:'teal',bottom:'charcoalCloth',skin:'deepSkin',hair:'blackHair',height:1.01,width:.95,pace:1.05,style:1},
  {top:'pink',bottom:'sandCloth',skin:'warmSkin',hair:'blackHair',height:.93,width:.89,pace:.92,style:2},
  {top:'blue',bottom:'charcoalCloth',skin:'skin',hair:'brownHair',height:1.10,width:1.08,pace:.95,style:0},
  {top:'ochre',bottom:'sandCloth',skin:'deepSkin',hair:'brownHair',height:.96,width:1.04,pace:1.12,style:1},
  {top:'plaster',bottom:'charcoalCloth',skin:'warmSkin',hair:'blackHair',height:1.05,width:.92,pace:1.01,style:2},
];
