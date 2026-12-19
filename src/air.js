import * as T from 'three';
import {Motion,TOWER_TOP} from './motion.js';
import {flight} from './flight.js';

// A soft bank of billowing cloudlets. Each wisp has a real position so
// the two banks split and pass above the seat when it climbs through them.
function mist(rand) {
  const size=256,pixels=new Uint8Array(size*size*4);
  const a=Float32Array.from({length:256*256},rand);
  function noise(x,y){
    let u=x|0,v=y|0;
    x-=u;y-=v;
    x=x*x*(3-2*x);y=y*y*(3-2*y);
    const j=v*256+u;
    return (a[j]*(1-x)+a[j+1]*x)*(1-y)+(a[j+256]*(1-x)+a[j+257]*x)*y;
  }
  for(let i=0;i<size;i++)for(let j=0;j<size;j++){
    const k=(i*size+j)*4,x=j/size,y=i/size;
    const f=noise(x*4,y*4)*.43+noise(8*x,8*y)*.26+noise(17*x,17*y)*.15+
        noise(34*x,34*y)*.09+noise(71*x,71*y)*.055+noise(138*x,138*y)*.025;
    const r=2*Math.hypot(x-.5,y-.5);
    const s=Math.min(1,Math.max(0,(1-r)*2.55+2.42*f-1.37));
    const shade=Math.min(1,Math.max(0,.26+.55*f+.95*(y-.5)));
    pixels[k]=148+107*shade;
    pixels[k+1]=151+100*shade;
    pixels[k+2]=156+93*shade;
    pixels[k+3]=Math.min(1,Math.max(0,(1-r)*3.4))*225*s*s*(3-2*s);
  }
  const tex=new T.DataTexture(pixels,size,size);
  tex.colorSpace=T.SRGBColorSpace;tex.generateMipmaps=true;
  tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;tex.needsUpdate=true;
  return tex;
}
export function makeAir(scene) {
  const fly=flight(scene);
  let seed=471;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const tex=mist(rand),clouds=[];
  function bank(x,y,z,w,count,opacity){
    for(let n=0;n<count;n++){
      const radius=w*(.38+.64*rand());
      const sprite=new T.Sprite(new T.SpriteMaterial({map:tex,transparent:true,depthWrite:false,fog:false}));
      const X=x+(rand()-.5)*w*1.3,Y=y+(rand()-.5)*w*.17,Z=z+(rand()-.5)*w*.68;
      sprite.position.set(X,Y,Z);
      sprite.material.rotation=rand()*.46-.23;
      sprite.renderOrder=3;
      scene.add(sprite);
      clouds.push({sprite,X,Z,Y,radius,opacity:opacity*(.48+.48*rand())});
    }
  }
  for(const f of [-1,1]){
    bank(183*f,234,-72,151,8,.73);
    bank(127*f,400,68,114,8,.66);
    bank(293*f,426,-254,208,8,.91);
    bank(359*f,320,287,235,6,.63);
    bank(76*f,475,-48,57,4,.52);
    bank(47*f,183,-47,55,4,.48);
    bank(568*f,328,-790,356,7,.71);
  }
  bank(-27,363,-134,111,8,.68);
  bank(25,370,-14,51,5,.49);
  bank(4,370,-8,24,6,.37);
  // A break in the high deck frames the bay through the centre of the ring.
  for(const f of [-1,1]){
    bank(217*f,725,-112,188,7,.83);
    bank(334*f,733,-396,284,6,.87);
    bank(385*f,691,280,255,6,.72);
    bank(62*f,760,-53,58,4,.61);
  }
  bank(6,736,-280,181,8,.89);
  bank(-17,751,-16,42,6,.55);
  bank(7,747,-5,18,4,.43);
  // Thin water droplets blurred along the vertical axis by relative speed.
  const count=380,coords=new Float32Array(count*6),origins=[];
  for(let i=0;i<count;i++){
    const theta=rand()*Math.PI*2,r=1.4+rand()*7;
    origins.push([r*Math.cos(theta),r*Math.sin(theta),rand()*30,.3+rand()]);
  }
  const geometry=new T.BufferGeometry(),pos=new T.BufferAttribute(coords,3);
  geometry.setAttribute('position',pos);
  const shimmer=new Float32Array(count*6);
  for(let i=0;i<count;i++){
    const k=.28+.7*rand();
    shimmer.set([.96*k,.98*k,k,.04,.06,.08],6*i);
  }
  geometry.setAttribute('color',new T.BufferAttribute(shimmer,3));
  const spray=new T.LineSegments(geometry,new T.LineBasicMaterial({
    transparent:true,vertexColors:true,depthWrite:false,blending:T.AdditiveBlending
  }));
  spray.frustumCulled=false;spray.renderOrder=5;scene.add(spray);
  let prior=0,travel=0;
  return (t,cam,m,comfort,{level,flash})=>{
    travel=(travel+Math.max(0,t-prior)*13.2*level)%30;
    prior=t;
    fly(m);
    const alt=cam.position.y;
    const scale=m instanceof Motion&&m.phase!=='menu'?Math.min(1,Math.max(0,(alt-50)/95)):0;
    for(const {sprite,X,Y,Z,radius,opacity} of clouds){
      const x=X+Math.sin(t*.026+Y*.13)*Math.min(23,radius*.36);
      sprite.position.x=x;
      const r=Math.hypot(x,Z),d=Math.hypot(r,Y-alt);
      if(!scale||(Y>600&&m.top!==TOWER_TOP)){sprite.visible=false;continue}
      sprite.visible=scale>0&&d>radius*.08;
      if(!sprite.visible)continue;
      sprite.scale.set(radius,radius*(.42+.55*Math.abs(Y-alt)/d),1);
      sprite.material.color.setRGB(1-level*.72+flash,1-level*.63+flash,1-level*.51+flash);
      sprite.material.opacity=opacity*scale*Math.min(1,d/(radius*.52));
    }
    const v=Math.abs(m.speed+level*13.2);
    spray.visible=!comfort&&(level>.08)&&alt>3;
    if(!spray.visible)return;
    spray.material.opacity=level*Math.min(.34,.12+v/370);
    for(let i=0;i<count;i++){
      const [x,z,h,s]=origins[i],y=alt-((alt+h+travel)%30)+3;
      pos.setXYZ(i*2,x,y,z);pos.setXYZ(i*2+1,x-.036*level,y+s*v*.008,z);
    }
    pos.needsUpdate=true;
  };
}
