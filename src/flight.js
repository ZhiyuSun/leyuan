import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {TOWER_TOP} from './motion.js';

// Aircraft axes: +X toward the nose, +Z starboard. Station profiles let
// the tail rise and the underside taper independently of the upper deck.
function airliner(){
  const parts=[],navy=0x153352,ice=0xe8eff5,silver=0x90a5ae,red=0xcf3223;
  const pos=(geo,tint,x=0,y=0,z=0)=>{
    const g=geo.index?geo.toNonIndexed():geo;
    g.translate(x,y,z);g.deleteAttribute('uv');
    g.computeVertexNormals();
    const col=new T.Color(tint),t=new Float32Array(g.getAttribute('position').count*3);
    for(let i=0;i<t.length;i+=3)col.toArray(t,i);
    g.setAttribute('color',new T.BufferAttribute(t,3));
    parts.push(g);
  };
  const hull=(stations,c,y=0,z=0)=>{
    const points=[];
    for(let i=0;i<stations.length-1;i++){
      const a=stations[i],b=stations[i+1];
      const at=([x,r,lift=0],k)=>[x,lift+Math.cos(k*Math.PI/16)*r,Math.sin(k*Math.PI/16)*r];
      for(let k=0;k<32;k++)points.push(...at(a,k),...at(a,k+1),...at(b,k),
        ...at(a,k+1),...at(b,k+1),...at(b,k));
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(points,3));
    pos(g,c,0,y,z);
  };
  const panel=(color,...corners)=>{
    const p=[];
    for(let k=2;k<corners.length;k++)p.push(...corners[0],...corners[k-1],...corners[k]);
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(p,3));
    pos(g,color);
  };
  hull([[-33,.05,2.08],[-29,1.28,1.83],[-23,2.32,.82],[-16,3],[20,3],[25,2.87],
    [27,2.53,-.21],[30,1.76,-.64],[32,1.06,-.81],[32.62,.34,-.87],[32.66,0,-.87]],ice);
  for(const s of [-1,1]){
    // Swept wings with camber, leading edge, flaps and upturned tips.
    let prev;
    for(const [span,x,h,c] of [[2,7,-.62,14.8],[10,2,.17,10.1],[21,-4.6,1.16,6.1],[31,-11.1,2.68,2.34],[33,-13.5,4.9,1.24]]){
      const row=[[x,h,span*s],[x-c*.26,h+c*.067,span*s],[x-c*.79,h+.08,span*s],[x-c,h,span*s]];
      if(prev)for(let k=0;k<3;k++){
        panel(span===33?red:[0xbccbd5,ice,0xc4cbd2][k],prev[k],row[k],row[k+1],prev[k+1]);
      }
      prev=row;
    }
    panel(navy,[-31,1.67,1*s],[-22,1.88,1*s],[-30.6,3.19,12*s],[-33,3.2,12*s]);
    panel(red,[-31,1.68,s],[-32.94,3.25,12*s],[-31.1,3.25,12*s],[-28,1.98,1.5*s]);
    pos(new T.BoxGeometry(5.42,.73,.68),silver,3.43,-.45,11*s);
    hull([[.55,.73],[2,1.09],[3.55,1.69],[6.65,1.72],[7.56,1.5]],navy,-1.75,s*11);
    hull([[7.39,1.55],[7.9,1.6],[8.08,1.45]],ice,-1.75,s*11);
    hull([[8.08,1.46],[8.08,0]],0x17232d,-1.75,s*11);
    for(let x=-18;x<=22;x+=.86){
      pos(new T.BoxGeometry(.42,.34,.105),navy,x,.96,s*2.83);
    }
    panel(navy,[25,1.78,2.29*s],[27,1.36,2.25*s],[29,1.15,.1*s],
      [28.2,1.96,.12*s],[26.42,2.08,1.45*s]);
    panel(red,[-28,2.52,.74*s],[-14,3,1.54*s],[-20,3,.42*s]);
  }
  panel(navy,[-32,2,0],[-20,2,0],[-29,12.28,0],[-32,12.57,0]);
  panel(red,[-32,2.02,.04],[-24,3,.04],[-31,10,.04]);
  const plane=new T.Mesh(mergeGeometries(parts),new T.MeshPhongMaterial({
    vertexColors:true,side:T.DoubleSide,specular:0x596576,shininess:38}));
  plane.rotation.set(-.18,.087,.012);
  return plane;
}

export function flight(scene){
  let jet;
  return m=>{
    const active=m.top===TOWER_TOP&&Math.abs(m.elapsed-m.flyAt)<9;
    if(!active){if(jet)jet.visible=false;return}
    if(!jet){jet=airliner();scene.add(jet)}
    jet.visible=true;
    const x=(m.elapsed-m.flyAt)*91;
    jet.position.set(x,879+.012*x,-49-.087*x);
  };
}
