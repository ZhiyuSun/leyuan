import * as T from 'three';
import {BASE} from './pendulum-motion.js';
import {buildHotel,byHotel} from './hotel-exterior.js';
import {horizon} from './horizon.js';
import {plazaMaterial,deckMaterial,makeGarden,makeFountain,stallWindow} from './grounds.js';
import {finish as surfaceFinish} from './finishes.js';

const pi=Math.PI, tau=pi*2, {sin,cos}=Math;
const ivory=0xece4ce, navy=0x334151, red=0xb43e36, honey=0xcf9639, pink=0xbe6f68, aqua=0x40797b;
const palette=[red,aqua,honey,pink,0x665f79,0x6c895f];
const lit=new T.MeshLambertMaterial(), light=new T.MeshBasicMaterial({fog:false});
const steel=surfaceFinish(new T.MeshPhongMaterial({shininess:42,specular:0xabb2b7}),'enamel');
const polished=surfaceFinish(new T.MeshPhongMaterial({shininess:62,specular:0xcecec8}),'chrome');
const box=new T.BoxGeometry(), orb=new T.SphereGeometry(1,12,8), dot=new T.IcosahedronGeometry(1,0);
const distant=new T.IcosahedronGeometry(1,0);
const axis=new T.Vector3(0,1,0);
const tube=new T.CylinderGeometry(1,1,1,8), cone=new T.ConeGeometry(1,1,16), drum=new T.CylinderGeometry(1,1,1,32);
const glowMap = (()=>{
  const c=document.createElement('canvas'); c.width=c.height=64;
  const ctx=c.getContext('2d'),g=ctx.createRadialGradient(32,32,0,32,32,32);
  g.addColorStop(0,'#ffffffff');g.addColorStop(.18,'#ffffffb4');g.addColorStop(.55,'#ffffff35');g.addColorStop(1,'#ffffff00');
  ctx.fillStyle=g;ctx.fillRect(0,0,64,64);
  return new T.CanvasTexture(c);
})();
const shadow=new T.MeshBasicMaterial({map:glowMap,transparent:true,opacity:.58,depthWrite:false});
const shadowPlane=new T.PlaneGeometry().rotateX(-pi/2);

// Static park parts are instanced by shape and shader, including all the
// little bulbs and the trees along the paths.
export function batch(parent) {
  const store=new Map(), temp=new T.Object3D();
  function add(geo,color,x,y,z,w,h=w,d=w,rotation=0,mat=lit){
    const id=geo.uuid+mat.uuid;
    if(!store.has(id)) store.set(id,{geo,mat,items:[]});
    temp.position.set(x,y,z);
    if (typeof rotation==='number') temp.rotation.set(0,rotation,0);
    else temp.quaternion.copy(rotation);
    temp.scale.set(w,h,d);temp.updateMatrix();
    store.get(id).items.push([temp.matrix.clone(),new T.Color(color)]);
  }
  function bar(x,y,z,X,Y,Z,r,c,mat=lit){
    const v=new T.Vector3(X-x,Y-y,Z-z);
    add(tube,c,(X+x)*.5,(Y+y)*.5,(Z+z)*.5,r,v.length(),r,new T.Quaternion().setFromUnitVectors(axis,v.normalize()),mat);
  }
  const bulb=(x,y,z,r,c=0xffed88)=>add(dot,c,x,y,z,r,r,r,0,light);
  const ao=(x,z,w,d=w)=>add(shadowPlane,0x231d19,x,.026,z,w,1,d,0,shadow);
  function finish(){
    for(const {geo,mat,items} of store.values()){
      const inst=new T.InstancedMesh(geo,mat,items.length);
      items.forEach(([matrix,color],i)=>{inst.setMatrixAt(i,matrix);inst.setColorAt(i,color)});
      inst.castShadow=mat!==light&&mat!==shadow;
      inst.receiveShadow=Boolean(mat.isMeshLambertMaterial||mat.isMeshPhongMaterial);
      parent.add(inst);
    }
    store.clear();
  }
  return {add,bar,bulb,ao,finish};
}

function landscaping(scene,rand){
  const canvas=document.createElement('canvas');
  const W=canvas.width=canvas.height=2048,ctx=canvas.getContext('2d');
  ctx.scale(W/212,W/212); ctx.translate(106,74);
  ctx.fillStyle='#60794a';ctx.fillRect(-106,-74,212,212);
  for(let i=0;i<8200;i++){
    ctx.fillStyle=rand()<.5?'#26432826':'#b0bd6826';
    ctx.fillRect(rand()*212-106,rand()*212-74,rand()*.6+.1,rand()*.6+.1);
  }
  ctx.lineCap='round';ctx.lineJoin='round';
  function path(w,...list){
    ctx.beginPath();
    for(let i=0;i<list.length;i+=2)ctx.lineTo(list[i],list[i+1]);
    for(const [width,c] of [[w+1.2,'#4b4947'],[w+.75,'#c8c4b9'],[w,'#816450'],[w-.72,'#b6ab98']]){
      ctx.lineWidth=width;ctx.strokeStyle=c;ctx.stroke();
    }
  }
  path(8,-93,-67,-93,102,93,102,93,-67,-93,-67);
  for(const z of [32,-12,-34,-74]) path(7,-94,z,94,z);
  for(const x of [-62,-24,25,62])path(5.6,x,101,x,-66);
  path(9,0,-66,0,104);
  path(5,-87,-54,0,10,79,-52);
  for(const [x,z,r] of [[0,0,12],[0,-23,10],[0,-79,12],[-32,-47,12],[-64,-13,15],[43,-51,22],[32,-17,12],[-39,23,13],[0,47,16]]) {
    for(const [rr,c] of [[r+.4,'#dbd4c2'],[r,'#866957'],[r-1,'#d7cdbb'],[r-1.45,'#a18167'],[r-3,'#c0b5a1']]){
      ctx.fillStyle=c;ctx.beginPath(); ctx.arc(x,z,rr,0,tau);ctx.fill();
    }
    for(let i=0;i<28;i++){
      const t=i*tau/28;
      ctx.beginPath();ctx.fillStyle='#ffe6b1';ctx.arc(x+sin(t)*(r-.5),z+cos(t)*(r-.5),.24,0,tau);ctx.fill();
    }
  }
  // A promenade and a flower garden behind the main plaza are especially
  // visible when the carriage hangs over the tower.
  path(5,-93,101,-84,121,0,121,84,121,93,101);
  for(const f of [-1,1]){
    path(4,37*f,103,42*f,120,66*f,104);
    ctx.beginPath();ctx.ellipse(f*46,112,11,4.7,f*-.21,0,tau);
    ctx.fillStyle='#ffdfaa';ctx.fill();ctx.strokeStyle='#356a81';ctx.lineWidth=1.2;ctx.stroke();
    ctx.beginPath();ctx.ellipse(f*46,112,9.4,3.3,f*-.21,0,tau);
    ctx.fillStyle='#4abee0';ctx.fill();
  }
  const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
  const m=new T.Mesh(new T.PlaneGeometry(212,212),plazaMaterial(tex));
  m.rotation.x=-pi/2;m.position.set(0,0,32);m.receiveShadow=true;
  scene.add(m);
}

export function park(scene,renderer){
  let seed=829;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const pick=a=>a[Math.floor(rand()*a.length)];
  const sky=horizon(scene,rand,renderer);
  scene.fog=new T.Fog(0xffdaa9,105,1330);
  scene.add(new T.HemisphereLight(0xd7e6f5,0xada292,1.95));
  const sunset=new T.DirectionalLight(0xffdeb0,2.05);
  sunset.position.set(21,42,-87);
  // Keep the single static depth map smaller on touch-first devices.
  const shadowSize=matchMedia('(pointer: coarse)').matches?2048:3072;
  sunset.castShadow=true;sunset.shadow.mapSize.set(shadowSize,shadowSize);
  const sc=sunset.shadow.camera;
  Object.assign(sc,{left:-90,right:90,bottom:-80,top:80,near:.5,far:232});
  sunset.shadow.normalBias=.07;sunset.shadow.bias=-.00024;sunset.shadow.radius=2.3;sc.updateProjectionMatrix();
  scene.add(sunset);
  const fill=new T.DirectionalLight(0xffedda,.57);fill.position.set(25,12,28);scene.add(fill);
  landscaping(scene,rand);
  const parts=batch(scene);
  buildHotel(parts);
  const {add,bar,bulb,ao,finish}=parts;
  add(box,0x6e665b,0,-2.15,32,211.96,4.25,211.96);
  ao(40,-53,80,35);
  const garden=makeGarden({add,bar,ao});
  const swingPlaza=(x,z)=>Math.abs(x-BASE.x)<22&&Math.abs(z-BASE.z)<31;
  function tree(x,z,h=3+rand()*4){
    const green=pick([0x88a370,0x94af7a,0xa9b079,0xa0b679,0xa9ac76,0x739773]);
    const rotation=rand()*4, variations=[rand(),rand(),rand()];
    if(swingPlaza(x,z)||byHotel(x,z)||(z < -57 && x > -32 && x < 90)) return;
    if(Math.hypot(x+51,z+50.8)<9.7+h*.37||Math.hypot(x+12,z+53)<6+h*.37)return;
    garden.tree(x,z,h,green,rotation,variations);
  }
  for(let i=0;i<330;i++){
    const x=rand()*189-94,z=rand()*166-65;
    if(Math.abs(x)<7 || Math.abs(z+34)<4 || Math.abs(z+12)<4 || (z<-32&&x>5&&x<82) || (Math.abs(x+31)<12&&Math.abs(z+47)<13) || (z<10&&Math.abs(x)<19&&z>-35)) continue;
    tree(x,z,3.4+rand()*5.7);
  }
  for(let i=0;i<76;i++){
    tree(rand()*200-100,42+rand()*45,4+rand()*9);
    if(i%2) tree(-100+rand()*200,-71+rand()*3,2.1+rand()*3);
  }
  for(let i=0;i<22;i++) for(const f of [-1,1]){
    const z=7-i*3.45;
    if(Math.abs(z+12)<3||Math.abs(z+34)<3) continue;
    tree((6.35+rand()*1.4)*f,z,2+rand()*2.1);
    garden.hedge(f*5.8,z);
    add(box,0x776557,f*5.84,.18,z,1.81,.35,3.44);
    add(box,0xb9ae95,f*5.84,.357,z,1.91,.092,3.44);
    for(let j=0;j<8;j++){
      const col=pick([0xe8b442,ivory,0xd34335,0xe18584]);
      const x=(5.08+rand()*.44)*f,y=.92+rand()*.21,Z=z+rand()*2.8-1.4;
      bar(x,.54,Z,x,y,Z,.012,0x55683e);
      for(let i=0;i<5;i++) add(dot,col,x+.052*cos(i*tau/5),y,Z+.052*sin(i*tau/5),.054,.032,.049);
      add(dot,honey,x,y+.022,Z,.04);
    }
  }
  const iron=0x313638,brass=0xb38956;
  function lamp(x,z,h=3.5){
    const near=Math.hypot(x,z)<32;
    add(tube,iron,x,h/2,z,.049,h,.049,0,steel);
    add(tube,iron,x,.34,z,.119,.68,.119,0,steel);
    add(tube,iron,x,h+.018,z,.21,.075,.21,0,steel);
    add(tube,0xffe6ae,x,h+.293,z,.175,.48,.175,0,light);
    add(cone,iron,x,h+.637,z,.285,.223,.285,0,steel);
    if(near){
      ao(x,z,.9);
      for(const [y,r,d,c] of [[.082,.176,.164,iron],[.628,.136,.106,iron],[.689,.129,.025,brass],
        [h-.081,.09,.145,iron],[h+.064,.194,.03,brass],[h+.536,.269,.048,iron],[h+.771,.044,.104,brass]])
        add(tube,c,x,y,z,r,d,r,0,steel);
      for(let i=0;i<4;i++){
        const a=i*pi/2+pi*.25;
        add(tube,iron,x+.18*cos(a),h+.29,z+.18*sin(a),.015,.49,.015);
      }
    }
  }
  for(let i=0;i<19;i++){
    for(const f of [-1,1]) {lamp(f*4.85,7-i*5.1);if(i!==9)lamp(-90+i*10,f*11-23); }
  }
  function string(x,y,z,X,Y,Z,n){
    let prev=[x,y,z];
    for(let i=1;i<=n;i++){
      const u=i/n;
      const p=[x+(X-x)*u,y+(Y-y)*u-.91*4*u*(1-u),z+(Z-z)*u];
      bar(...prev,...p,.012,iron);
      add(tube,iron,p[0],p[1]-.034,p[2],.027,.069,.027);
      if(Math.abs(p[2])<20)add(orb,0xffe4bd,p[0],p[1]-.111,p[2],.042,.057,.042,0,light);
      else bulb(p[0],p[1]-.111,p[2],.053,i%3?0xffe6b6:0xffc684);
      prev=p;
    }
  }
  for(const f of [-1,1])for(let i=0;i<6;i++){
    string(f*4.85,3.451,7-i*10.2,f*4.85,3.451,7-(i+1)*10.2,15);
  }
  const frontPanel=new T.PlaneGeometry();
  const coffee=stallWindow('海 湾 咖 啡','#243e37');
  const gelato=stallWindow('手 工 冰 淇 淋','#763633');
  function shop(x,z,col,size=1){
    if(swingPlaza(x,z))return;
    const h=3.6*size;
    const close=Math.hypot(x,z)<32;
    ao(x,z,10*size,9*size);
    add(box,ivory,x,h*.5,z,5*size,h,4*size);
    add(box,col,x,h*.234,z,5.18*size,.44*h,4.25*size);
    for(const j of [-1,1]){
      if(close){
        const facade=x<0?coffee:gelato;
        add(frontPanel,0xffffff,x,h*.45,z+2.142*j*size,5.21*size,h*.9,1,j<0?pi:0,facade);
        add(frontPanel,0xffffff,x+2.607*j*size,h*.45,z,4.26*size,h*.9,1,j*pi/2,facade);
        add(box,0x906849,x+2.67*j*size,1.058*size,z,.39*size,.11,4.32*size);
        add(box,0x664735,x+2.68*j*size,3.239*size,z,.142*size,.26,5.19*size);
        for(const k of [-1,1])
          add(box,0x543b2d,x+2.637*j*size,h*.455,z+2.16*k*size,.139,h*.91,.139);
      }else add(box,navy,x,h*.551,z+2*j*size,4.15*size,1.79*size,.22*size);
      add(box,0x82563a,x,1.059*size,z+2.15*j*size,5.26*size,.117*size,.49*size);
      for(let k=-3;k<=3;k++)bulb(x+k*.62*size,3.12*size,z+2.58*j*size,.048*size);
    }
    for(let k=-4;k<=4;k++){
      const c=k%2?ivory:col;
      add(box,c,x+k*.68*size,h-.12*size,z,.681*size,.37*size,5.52*size);
      for(const j of [-1,1]) add(box,c,x+k*.68*size,h-.346*size,z+2.69*size*j,.678*size,.158*size,.081*size);
    }
    add(box,0x69675f,x,h+.159*size,z,5.9*size,.19*size,5.43*size);
    add(box,0x999687,x-.79*size,h+.466*size,z,.87*size,.49*size,1.33*size);
  }
  for(let i=0;i<10;i++){
    const x=i*18-81;
    shop(x,17,pick(palette),1.2);shop(x,38,pick(palette));
    if(x<-36||x>16)shop(x,-25,pick(palette));
  }
  for(const f of [-1,1]){
    shop(f*11.5,-6,f===-1?red:aqua,1.09);
    shop(f*13,-18,f===1?pink:honey);shop(f*12,-27,f===1?red:aqua);
    shop(f*35,-6,pick(palette));shop(f*48,-18,pick(palette),1.4);
  }
  // Striped fabric roofs with scalloped valances and ornamental finials.
  const sector=new T.CylinderGeometry(.16,1,1,3,1,true,-pi/16,pi/8+.001);
  function tent(x,z,r,c,base){
    ao(x,z,r*3,r*2.7);
    add(drum,ivory,x,base*.5,z,r*.81,base,r*.81);
    add(drum,c,x,base-.23,z,r,.52,r);
    for(let j=0;j<16;j++){
      const a=j*tau/16, cc=j%2?c:ivory;
      add(sector,cc,x,base+r*.43,z,r,r*.86,r,a);
      add(orb,cc,x+sin(a)*r*.975,base-.12,z+cos(a)*r*.975,r*.195,.53,.15,a);
      add(tube,c,x+sin(a)*r*.803,base*.5,z+cos(a)*r*.803,.123,base,.123);
      bulb(x+sin(a)*r*.995,base-.42,z+cos(a)*r*.995,.135);
    }
    add(cone,c,x,base+r*.982,z,r*.16,.34*r,r*.16);
    const top=base+1.11*r;
    add(tube,ivory,x,top+1,z,.062,2.15,.062);
    add(box,c,x+.68,top+1.71,z,1.36,.78,.052);bulb(x,top+2.08,z,.15);
  }
  tent(-31,-47,8,0x4770a9,6.4);
  tent(-12,-53,6,red,5);tent(-51,-50.8,9.7,red,6);
  tent(-53,-35,6,honey,3.5);tent(-72,-36,9,aqua,5);
  tent(26,-22,7.4,red,4.5);tent(54,-4,9,0x966cf4,4);tent(-31,10,7.2,aqua,5);
  tent(25,20,8,pink,5);tent(76,-21,8,red,5);tent(12,52,9,honey,5);

  // Stepped stone basin, brass spouts and moving water.
  const fountain=makeFountain(scene);
  const pond=new T.MeshPhongMaterial({shininess:34,specular:0xffe8bb});
  for(const [r,h,col] of [[5.48,.14,0x7b766f],[5.21,.37,0x958a77],[5.26,.426,0xcac1a9],
    [.94,.61,0x847c6d],[.73,.85,0xc6bcaa],[.49,1.65,0x7b7562]])
    add(drum,col,0,h*.5,-23,r,h,r);
  add(drum,0x437d81,0,.43,-23,4.91,.053,4.91,0,pond);
  add(drum,0xb1a38d,0,1.77,-23,1.09,.26,1.09);
  add(drum,brass,0,1.92,-23,1.16,.06,1.16,0,steel);
  for(let i=0;i<48;i++){
    const t=i*tau/48;
    add(box,i%3?0xbbb19d:0xa99e88,5.075*sin(t),.47,-23+5.075*cos(t),.661,.116,.43,t);
    if(i%4===0){
      add(tube,brass,.65*sin(t),1.97,-23+.65*cos(t),.083,.14,.083,0,steel);
      add(orb,0xc8dadf,4.05*sin(t),.464,-23+4.05*cos(t),.24,.062,.29,t);
    }
  }
  pier(scene,rand);
  // Little clusters of visitors, with cast shadows, split up along the paths.
  for(let i=0;i<278;i++){
    let z=rand()*102-66,x=(rand()-.5)*7.5;
    if(i%3){x=rand()*147-74;z=pick([32,-12,-34])+rand()*5-2.5}
    if((Math.abs(x)<6&&z>=-17&&z<0)||Math.hypot(x,z)<6||Math.hypot(x,z+23)<5.5)continue;
    const h=1.42+rand()*.4, shirt=pick([...palette,ivory,navy]),skin=pick([0xf7996c,0xffcc97,0xd68864]);
    const hair=pick([navy,0x6e455b,0x623741,honey]);
    if(Math.hypot(x,z)<20||swingPlaza(x,z))continue;
    add(tube,shirt,x,.63*h,z,.186,h*.382,.131);
    for(const k of [-.096,.096])add(tube,navy,x+k,.234*h,z,.078,.472*h,.084);
    add(distant,skin,x,.894*h,z,.116,.144,.128);
    add(distant,hair,x,.951*h,z,.126,.105,.136);
    ao(x,z,1.14);
    if(i%16===0)for(let j=-1;j<=1;j++){
      bar(x,.66*h,z,x+j*.39,2.72-.25*Math.abs(j),z,.012,ivory);
      add(orb,pick(palette),x+j*.42,3.11-.25*Math.abs(j),z,.26,.358,.26);
    }
  }

  for(let i=-9;i<=9;i++){
    const x=10.3*i;
    if(i%3!==0)tree(x,129,6.2+rand()*3);
    if(i%4===0)shop(x,114,pick(palette),1.5);
    lamp(x,124);
    if(i<9)string(x,3.68,124,x+10.3,3.68,124,10);
  }
  tent(0,91,9.5,red,7);tent(-65,83,12,0x736de4,9);tent(63,74,10,aqua,6);
  for(const f of [-1,1]){
    add(box,0x6695af,f*52.75,0,137,105.5,.7,.83);
    for(let i=0;i<14;i++)tree(f*(88+rand()*6),i*3+80,4.5+rand()*3);
  }

  // Boarding platform and the tower just behind the passenger.
  const deck=new T.CylinderGeometry(1,1,1,120);
  add(deck,iron,0,.15,2.3,5.6,.3,5.6);
  add(deck,0xb7babb,0,.31,2.3,5.38,.06,5.38,0,deckMaterial());
  for(let j=0;j<60;j++){
    const a=j*tau/60;
    add(box,j%2?0xe2a743:iron,5.18*sin(a),.351,2.3+5.18*cos(a),.541,.034,.32,a);
    add(tube,0x585757,4.94*sin(a),.345,2.3+4.94*cos(a),.034,.012,.034,0,steel);
    add(tube,0xbfc3c3,4.94*sin(a),.354,2.3+4.94*cos(a),.022,.012,.022,0,steel);
  }
  const chrome=0xa4a8aa;
  for(const f of [-1,1]){
    for(let j=0;j<5;j++){
      const x=f*(1.2+.75*j);
      const base=j===4?0:.34;
      add(drum,chrome,x,(base+1.63)*.5,-2,.032,1.63-base,.032,0,polished);
      add(drum,iron,x,base+.026,-2,.098,.052,.098,0,steel);
      add(drum,chrome,x,base+.085,-2,.05,.098,.05,0,polished);
      add(orb,chrome,x,1.63,-2,.032,.022,.032,0,polished);
      add(drum,iron,x,1.46,-2,.034,.105,.034);
      add(drum,0xe6a340,x,1.46,-2,.035,.077,.035);
      for(const h of [.64,1.02,1.55]){
        add(drum,iron,x,h,-2,.042,.081,.042,0,steel);
        bar(x,h,-1.971,x,h,-1.949,.016,chrome,steel);
        bar(x,h,-1.948,x,h,-1.946,.008,iron,steel);
      }
    }
    for(const h of [.64,1.02,1.55])bar(f*1.2,h,-2,f*4.2,h,-2,h===1.55?.028:.018,chrome,polished);
  }
  finish();
  // Five individual gores of fabric per colour. Thin lines attach the basket.
  const floats=[];
  function balloon(x,y,z,r,col){
    const g=new T.Group(), b=batch(g);scene.add(g);
    const a=new T.SphereGeometry(1,5,14,-pi/12,tau/12,0,pi*.85),v=a.attributes.position;
    for(let i=0;i<v.count;i++){
      // Pinch each fabric panel at its seams, with a narrower hot-air throat.
      const l=v.getY(i),u=a.attributes.uv.getX(i);
      const bulge=1-.047*(2*u-1)**2;
      v.setXYZ(i,v.getX(i)*bulge,l<0?l*1.46:l,v.getZ(i)*bulge);
    }
    a.computeVertexNormals();
    for(let i=0;i<12;i++){
      b.add(a,i%2?col:ivory,0,0,0,1,1,1,i*tau/12);
      if(i%3===0)b.bar(sin(i*tau/12)*.42,-1.26,cos(i*tau/12)*.42,0,-1.96,0,.012,navy);
    }
    b.add(tube,navy,0,-1.32,0,.455,.13,.455);
    b.add(box,0x91465a,0,-1.89,0,.48,.36,.48);b.add(box,honey,0,-1.72,0,.5,.052,.5);
    b.finish();
    g.position.set(x,y,z);g.scale.setScalar(r);
    floats.push({g,x,y,z});
  }
  balloon(70,62,-102,7.3,red);balloon(50,53,-128,4.7,honey);
  balloon(-108,80,-121,5.6,aqua);balloon(-154,74,-19,10,red);
  balloon(128,48,33,6.7,aqua);balloon(106,148,-114,8,red);
  balloon(-145,191,-158,11.8,honey);balloon(105,329,-84,11,red);balloon(-245,415,83,12.5,aqua);
  return function update(t,camera,weather){
    scene.fog.near=105+camera.position.y*.72;
    scene.fog.far=1330+camera.position.y*.63;
    sky(t,camera,weather);fountain(t,camera);
    floats.forEach(({g,y,x},i)=>{
      g.position.y=y+1.75*sin(t*.26+i*3);
      g.position.x=x+3.6*sin(t*.112+i);
      g.rotation.y=i+t*.042;
      g.rotation.z=.058*cos(t*.32+i);
    });
  };
}

// The water pass only mirrors the parts of the park beyond the sea wall.
function pier(scene,rand){
  const pier=new T.Group();
  pier.name='Pier';scene.add(pier);
  const {add,bar,bulb,finish}=batch(pier);
  add(box,0x827366,-1,-.56,-98,6,.64,51);
  for(let i=0;i<102;i++)add(box,i%3?0x9f8d75:0x84755f,-1,-.195,-i*.5-73,6,.098,.47);
  for(const k of [-4,2]){
    for(let i=0;i<18;i++){
      const z=-3*i-73;
      add(tube,0x394743,k,-.91,z,.15,3.6,.15);
      if(!(i%3)){
        add(tube,navy,k,1.15,z,.075,1.33,.075);
        bulb(k,1.95,z,.22);
      }
    }
    for(const y of [.31,.84])add(box,0x5e5350,k,y,-98,.105,.105,50);
  }
  add(drum,0x626466,-1,-1.36,-124,8,3.5,8);
  add(drum,0xb1a69a,-1,.48,-124,8.14,.25,8.14);
  const stripe=new T.CylinderGeometry(.936,1,1,32);
  for(let i=0;i<7;i++){
    const r=3.73*.936**i;
    add(stripe,i%2?0xb33c35:0xe8e3d7,-1,i*2.58+1.89,-124,r,2.58,r);
    const angle=.61*sin(i*1.45);
    add(box,0x393f45,-1+r*sin(angle),1.86+2.58*i,-124+r*cos(angle),.52,1.1,.16,angle);
  }
  add(drum,navy,-1,18.9,-124,3.57,.57,3.57);
  add(drum,0xfff8cd,-1,20.65,-124,2.13,2.88,2.13,0,light);
  add(cone,0x993f36,-1,23.26,-124,2.86,2.46,2.86);
  add(tube,navy,-1,24.47,-124,.091,2.07,.091);
  bulb(-1,25.5,-124,.27);
  for(let i=0;i<16;i++){
    const a=i*tau/16,next=(i+1)*tau/16;
    add(tube,navy,-1+2.16*sin(a),20.7,-124+2.16*cos(a),.087,3,.087);
    add(tube,navy,-1+3.38*sin(a),19.79,-124+3.38*cos(a),.053,1.24,.053);
    for(const y of [19.82,20.4])bar(-1+3.38*sin(a),y,-124+3.38*cos(a),
      -1+3.38*sin(next),y,-124+3.38*cos(next),.054,navy);
  }
  const sail=new T.BufferGeometry();
  sail.setAttribute('position',new T.Float32BufferAttribute([0,0,0, 4,.2,0, 0,8,0, -.38,0,0,-.4,6.5,0,-3.2,.3,0],3));
  sail.computeVertexNormals();
  const fabric=new T.MeshLambertMaterial({side:T.DoubleSide});
  for(let i=0;i<31;i++){
    const a=rand()*tau,r=148+rand()*100,x=sin(a)*r,z=cos(a)*r,k=rand()*.69+.62;
    if(z>-95||Math.abs(x)>107||Math.abs(x)<10)continue;
    const yaw=rand()-.5;
    add(orb,navy,x,-2.3,z,4*k,k,1.2*k,yaw);
    add(tube,navy,x,4*k-1.9,z,.062*k,8.7*k,.062*k);
    add(sail,i%3?ivory:red,x,-1.52,z,k,k,k,yaw,fabric);
  }
  finish();
}
