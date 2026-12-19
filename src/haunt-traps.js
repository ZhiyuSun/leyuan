import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {ease} from './motion.js';
import {GRAMOPHONE,routeAt} from './haunt-motion.js';

const {sin,cos,exp,PI}=Math;
const v=(...p)=>new T.Vector3(...p);
const steel=0x514940,gold=0xc7944e,black=0x161418,ivory=0xbda77f,deep=0x0d090b;
const dull=new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,shininess:15,specular:0x151310});
const metal=new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,shininess:45,specular:0x9a8b78});
const glow=new T.MeshBasicMaterial({vertexColors:true});
const sphere=new T.SphereGeometry(1,16,12),cube=new T.BoxGeometry();
const pin=new T.CylinderGeometry(1,1,1,12),zAxis=v(0,0,1),up=v(0,1,0);

function joint(p,x=0,y=0,z=0){
  const g=new T.Group();p.add(g);g.position.set(x,y,z);return g;
}

// Small parts share geometry buffers within each moving joint. Darken
// creases at build time so the torch still reveals the shape at arm's length.
function kit(parent){
  const batches=new Map(),transform=new T.Object3D(),col=new T.Color();
  function add(shape,c,x,y,z,w,h,d,rx=0,ry=0,rz=0,mat=dull){
    const g=shape.clone(),p=g.attributes.position;
    transform.position.set(x,y,z);transform.scale.set(w,h,d);
    if(rx.isQuaternion)transform.quaternion.copy(rx);
    else transform.rotation.set(rx,ry,rz);
    transform.updateMatrix();g.applyMatrix4(transform.matrix);
    col.set(c);
    const colors=[];
    for(let i=0;i<p.count;i++){
      const a=p.getX(i),b=p.getY(i),k=p.getZ(i);
      const shade=.83+.11*sin(71*a+43*b)*cos(23*k)+.06*cos(318*b-75*k);
      colors.push(col.r*shade,col.g*shade,col.b*shade);
    }
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    if(!batches.has(mat))batches.set(mat,[]);
    batches.get(mat).push(g);
  }
  const oval=(c,x,y,z,w,h=w,d=w,...rest)=>add(sphere,c,x,y,z,w,h,d,...rest);
  const box=(...args)=>add(cube,...args);
  const ring=(c,x,y,z,r,s,rx=0,ry=0,rz=0,mat=metal)=>add(
    new T.TorusGeometry(r,s,6,32),c,x,y,z,1,1,1,rx,ry,rz,mat);
  function rod(c,start,end,r,r2=r,mat=metal){
    const a=v(...start),b=v(...end),m=a.clone().lerp(b,.5),t=b.sub(a);
    add(r2===r?pin:new T.CylinderGeometry(r2/r,1,1,12),c,m.x,m.y,m.z,r,t.length(),r,
      new T.Quaternion().setFromUnitVectors(up,t.normalize()),0,0,mat);
  }
  function tube(c,points,r,mat=dull){
    const curve=new T.CatmullRomCurve3(points.map(p=>v(...p)));
    add(new T.TubeGeometry(curve,points.length*3,r,6),c,0,0,0,1,1,1,0,0,0,mat);
  }
  function bake(){
    for(const [mat,list] of batches){
      parent.add(new T.Mesh(mergeGeometries(list),mat));
    }
  }
  return {add,oval,rod,box,tube,ring,bake};
}
// Cut sockets and the temporal hollows into one continuous skull surface.
// The mandible swings independently around the two brass hinge pins.
function skull(parent){
  const g=joint(parent),jaw=joint(g,0,-.054,.005),a=kit(g),b=kit(jaw);
  const bone=0xb1a083;
  const geo=new T.SphereGeometry(1,76,56),p=geo.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),h=p.getY(i),z=p.getZ(i),r=Math.abs(x);
    const hollow=(u,w,y,v)=>exp(-(((r-u)/w)**2+((h-y)/v)**2));
    const relief=.21*hollow(.41,.49,.02,.16)-.56*hollow(.39,.28,-.19,.22)
      +.19*hollow(.6,.19,-.43,.16)+.084*hollow(.15,.21,-.52,.26)
      -.24*hollow(.76,.16,-.19,.36);
    p.setXYZ(i,x*(1-.24*ease((-h-.36)/.31)),h,z+relief*ease(z/.55));
  }
  geo.computeVertexNormals();
  a.add(geo,bone,0,.036,0,.141,.152,.156);
  a.oval(0x937f69,0,-.075,.093,.083,.049,.056);
  a.oval(deep,0,-.117,.087,.077,.038,.049);
  for(const sign of [-1,1]){
    const k=sign;
    a.oval(0x302721,k*.057,.004,.118,.055,.048,.028,0,0,k*.19);
    a.oval(deep,k*.057,.005,.123,.045,.038,.033,0,0,k*.19);
    a.oval(0xb22b0c,k*.053,.003,.155,.009,.009,.004,0,0,0,glow);
    a.oval(0xffb566,k*.053,.004,.159,.0034,.004,.003,0,0,0,glow);
    a.tube(bone,[[k*.018,.034,.157],[k*.058,.049,.153],[k*.097,.052,.108],[k*.114,.021,.071]],.012);
    a.oval(bone,k*.092,-.04,.091,.032,.022,.041,.18,0,k*.35);
    a.oval(deep,k*.011,-.057,.152,.011,.023,.006,-.23,0,k*.29);
    a.rod(gold,[k*.114,-.054,.005],[k*.142,-.054,.005],.014);
    b.tube(bone,[[k*.114,0,0],[k*.103,-.057,.019],[k*.066,-.09,.086],[k*.034,-.101,.132],[0,-.101,.138]],.016);
    b.rod(steel,[k*.114,0,0],[k*.106,-.057,.012],.009);
    for(let i=0;i<6;i++){
      const x=k*(i+.5)*.014,z=.147-.075*(i/5)**2;
      const len=.013+.002*sin(i*32+k)+(i===2?.011:0);
      const c=i===4&&k===1?gold:i%2?bone:0xdecca3;
      a.oval(c,x,-.111,z,.007,len,.009,.05,.23*k,.17*sin(i*4));
      b.oval(c,x*.9,-.078,z-.006,.0058,len*.87,.007,0,.27*k,.13*i*k);
    }
  }
  b.oval(bone,0,-.10,.12,.059,.023,.026);
  a.rod(0x52151a,[0,.106,0],[0,.211,-.019],.144,.16,dull);
  for(const y of [.115,.131,.206])a.ring(gold,0,y,-.015,.151,.004,PI/2);
  a.oval(black,0,.108,.12,.144,.012,.095,.19);
  a.ring(gold,0,.173,.147,.027,.003);
  a.oval(gold,0,.173,.146,.016,.02,.004);
  for(const k of [-1,1])a.oval(gold,k*.15,.138,-.004,.008);
  a.bake();b.bake();
  return {g,jaw};
}

// The vertical piston clears the desk before the neck shoots out.
function bellhop(scene){
  const base=joint(scene,-2.16,0,-7.41),torso=joint(base),coat=kit(torso);
  const neck=joint(torso,0,.37,.04),shaft=joint(neck),head=skull(neck);
  base.rotation.y=.46;
  head.g.scale.setScalar(1.23);
  coat.rod(0x59161c,[0,-.18,0],[0,.234,0],.186,.26,dull);
  coat.oval(0x59161c,0,.229,0,.303,.121,.212);
  coat.rod(black,[0,.24,0],[0,.369,0],.153,.11,dull);
  coat.ring(gold,0,.349,0,.126,.008,PI/2);
  for(const k of [-1,1]){
    coat.oval(gold,.255*k,.289,0,.106,.035,.165,0,0,-k*.16);
    for(let i=0;i<4;i++)coat.oval(gold,k*.062,.036+.065*i,.22+.011*i,.014,.013,.008,0,0,0,metal);
    coat.rod(0x51161b,[k*.246,.239,0],[k*.335,.013,.092],.1,.069,dull);
    coat.rod(black,[k*.335,.013,.092],[k*.32,.042,.358],.075,.06,dull);
    coat.ring(gold,k*.32,.04,.334,.064,.008);
    for(let i=0;i<4;i++){
      const x=k*(.28+i*.026);
      coat.tube(ivory,[[x,.043,.347],[x,.017,.449],[x,-.044,.471],[x,-.073,.45]],.012);
    }
  }
  for(let i=0;i<3;i++){
    const k=kit(shaft);
    k.rod(i===1?gold:steel,[0,i*.17,0],[0,i*.17+.18,0],.092-i*.019);
    k.ring(gold,0,i*.17+.17,0,.09-i*.019,.011,PI/2);k.bake();
  }
  coat.bake();
  return (t,soft)=>{
    base.visible=t>7.55&&t<9.68;
    if(!base.visible)return;
    const up=ease((t-7.6)/(soft?.59:.31))*(1-ease((t-9.03)/.62));
    const reach=ease((t-7.88)/(soft?.62:.31))*(1-ease((t-8.78)/.48));
    const lunge=reach*(soft?.18:1),bounce=recoil(t-8.19)*lunge;
    base.position.z=-7.56+.15*ease((t-7.86)/.18)*(1-ease((t-8.9)/.18));
    torso.position.y=-.14+1.31*up+.12*lunge;
    torso.rotation.x=.56*lunge;
    neck.rotation.x=lunge*1.02+.088*bounce;
    shaft.scale.y=.36+1.99*lunge;
    head.g.position.y=.65*shaft.scale.y;
    head.g.rotation.set(.08-1.65*lunge+.13*bounce,-.045,-.27*reach);
    head.jaw.rotation.x=reach*(.95+.13*sin(35*t));
  };
}
function recoil(dt){return dt<0?0:sin(dt*25)*exp(-dt*4)}
export function makeTraps(scene){
  const mechanisms=[bellhop(scene),grabber(scene,-1),grabber(scene,1),ceiling(scene),flock(scene),press(scene)];
  return (t,comfort,menu)=>{
    for(const update of mechanisms)update(menu?0:t,comfort);
  };
}

// A hinged shutter opens before the articulated grabber can get through.
// Solve each pair of arm bones from the demanded position of the wrist.
function grabber(scene,side){
  const root=joint(scene,side*1.447,1.64,-17.9);
  root.rotation.y=-side*PI/2;
  const surround=kit(root);
  surround.box(deep,0,0,-.032,.78,.8,.052);
  for(const sign of [-1,1]){
    surround.box(steel,sign*.39,0,-.013,.035,.86,.084);
    surround.box(steel,0,sign*.406,-.013,.78,.044,.084);
  }
  surround.bake();
  const lid=joint(root,0,.39,.021),panel=kit(lid);
  panel.box(0x4e2c20,0,-.39,0,.726,.78,.052);
  for(const i of [-1,1])panel.box(gold,.322*i,-.39,.033,.018,.76,.012);
  for(let j=0;j<7;j++){
    panel.box(black,0,-.153-.08*j,.031,.48,.047,.014);
    panel.box(steel,0,-.127-.08*j,.055,.51,.019,.049);
  }
  panel.bake();
  const arm=joint(root),fore=joint(root);
  for(const bone of [arm,fore]){
    const parts=kit(bone);
    parts.rod(steel,[0,0,0],[0,0,.96],.062,.044);
    parts.oval(black,0,0,0,.09);
    for(let i=0;i<2;i++){
      const x=.056*(2*i-1);
      parts.rod(i?0x857569:ivory,[x,0,0],[x*.61,0,1],.046,.023,dull);
      parts.tube(black,[[x,0,.02],[x*2,.043,.3],[x*1.91,.04,.56],[x,0,.91]],.016);
    }
    for(const z of [.12,.19,.82,.89])parts.ring(gold,0,0,z,.09,.011);
    parts.bake();
  }
  const hand=joint(root),palm=kit(hand),fingers=[];
  palm.oval(0x473828,0,0,.108,.115,.055,.128);
  for(let j=-2;j<=2;j++){
    const thumb=j===-2,d=j-.44;
    const x=d*.062*side,len=thumb?.155:.219-.015*d*d;
    palm.rod(ivory,[0,0,.04],[x,-.012,.189],.034,.022,dull);
    const base=joint(hand,x,-.01,.19),knuckle=joint(base,0,0,len*.61);
    const proximal=kit(base),nail=kit(knuckle);
    proximal.oval(0x968267,0,0,0,.037,.032,.044);
    proximal.rod(ivory,[0,0,0],[0,0,len*.62],.024,.017,dull);
    nail.oval(0xa69171,0,0,0,.028,.024,.03);
    nail.rod(ivory,[0,0,0],[0,-.016,len*.45],.019,.013,dull);
    nail.rod(0x49352b,[0,-.016,len*.418],[0,-.074,len*.73],.019,.001);
    proximal.bake();nail.bake();
    fingers.push({base,knuckle,d,thumb});
  }
  palm.bake();
  const elbow=v(),wrist=v(),dir=v();
  return (t,soft)=>{
    const d=t-(side>0?19.88:20.21);
    const open=ease(d/(soft?.6:.23))*(1-ease((d-1.81)/.31));
    const strike=ease((d-.13)/(soft?.74:.39))*(1-ease((d-1.26)/.58));
    lid.rotation.x=-open*(1.57+.09*recoil(d-.24));
    fore.visible=arm.visible=hand.visible=strike>.001;
    if(!hand.visible)return;
    const full=soft?.46:1,dist=strike*full;
    elbow.set(side*.582*dist,-side*.31*dist,.64*dist);
    wrist.set(side*1.57*dist,side*.09*dist+.045*sin(d*11)*dist,dist*(1.058+.063*sin(d*7)));
    arm.quaternion.setFromUnitVectors(zAxis,dir.copy(elbow).normalize());
    arm.scale.z=elbow.length();
    fore.position.copy(elbow);
    fore.scale.z=dir.subVectors(wrist,elbow).length();
    fore.quaternion.setFromUnitVectors(zAxis,dir.normalize());
    hand.position.copy(wrist);
    hand.rotation.set(.094*sin(8*d),side*1.1,side*.7-.4*sin(5*d),'YXZ');
    hand.scale.setScalar(ease(strike*3));
    for(const {base,knuckle,d:i,thumb} of fingers){
      const curl=.5+.5*cos(7*d-i*.14);
      base.rotation.set((thumb?-.9:.31*sin(i*4))-.49+curl*1.08,side*i*(.39-.13*curl),0);
      knuckle.rotation.x=.22+.91*curl;
    }
  };
}

// The second figure wears a stitched sack. Sculpt the folds directly on
// the surface so the stitches and cheek shadows follow the turning head.
function effigy(parent){
  const g=joint(parent,0,-.04,.079),mask=kit(g);
  const geo=new T.SphereGeometry(1,84,56),p=geo.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i),angle=Math.atan2(z,x);
    const fold=1+.026*sin(19*angle+2*y)+.019*cos(31*angle-y);
    const sockets=exp(-(((Math.abs(x)-.41)/.27)**2+((y-.13)/.19)**2));
    const nose=exp(-((x/.13)**2+((y+.08)/.24)**2));
    p.setXYZ(i,x*fold*(1-.31*ease(-y)),y,z*fold+ease(z/.55)*(.135*nose-.29*sockets));
  }
  geo.computeVertexNormals();
  mask.add(geo,0x887355,0,0,0,.135,.173,.142);
  for(const k of [-1,1]){
    mask.oval(0x3a2a1c,.054*k,.022,.112,.047,.029,.017,0,.3*k,.32*k);
    mask.oval(deep,.054*k,.022,.121,.04,.021,.018,0,.3*k,.32*k);
    mask.oval(0xeec99e,.052*k,.019,.14,.005,.005,.003,0,0,0,glow);
    for(let i=0;i<6;i++){
      const x=k*(.023+.009*i);
      mask.tube(0x28201b,[[x,.017,.14-.003*i],[x+.002,-.017,.143-.003*i],[x,-.032-.013*sin(i*4),.143-.004*i]],.0015);
    }
  }
  const mouth=[];
  for(let i=-9;i<=9;i++){
    const x=i*.01,y=-.07+.00058*i*i,z=.137-.00051*i*i;
    mouth.push([x,y,z]);
    const d=.018+.006*sin(i*15);
    mask.tube(0x281907,[[x-.003,y+d,z-.021],[x-.004,y+d,z+.006],
      [x+.002,y,z+.011],[x+.005,y-d,z],[x+.004,y-d-.002,z-.026]],.0023);
  }
  mask.tube(deep,mouth,.006);
  const seam=[];
  for(let i=0;i<=12;i++){
    const y=.055+.009*i,z=.145*Math.sqrt(1-(y/.177)**2);
    seam.push([-.034+y*.42,y,z]);
    mask.rod(0x3a2813,[-.048+y*.42,y,z-.004],[-.02+y*.42,y,z],.0023,.0023,dull);
  }
  mask.tube(0x221608,seam,.0028);
  mask.bake();return g;
}

function ceiling(scene){
  const frame=joint(scene,0,3.51,-23.02),metalwork=kit(frame);
  metalwork.box(black,0,0,0,1.07,.085,.95);
  for(const side of [-1,1]){
    metalwork.box(steel,.51*side,-.03,0,.069,.09,.99);
    metalwork.box(steel,0,-.03,.47*side,1,.09,.058);
  }
  metalwork.bake();
  const leaves=[-1,1].map(k=>{
    const leaf=joint(frame,k*.48,-.05,0),p=kit(leaf);
    p.box(0x483629,-k*.239,0,0,.478,.032,.864);
    for(let i=-1;i<=1;i++)p.box(steel,-k*.24,-.02,.29*i,.48,.022,.064);
    p.bake();return leaf;
  });
  const pivot=joint(frame),doll=joint(pivot),body=kit(doll);
  const head=effigy(doll),pendants=joint(head),rags=kit(pendants);
  head.scale.setScalar(1.37);
  body.oval(0x5f5146,0,.62,0,.337,.45,.221);
  body.rod(0x564b45,[0,.14,0],[0,1.24,0],.18,.099,dull);
  for(let j=0;j<26;j++){
    const h=.245+j*.036,rad=.342*Math.sqrt(Math.max(.13,1-((h-.62)/.462)**2));
    body.add(pin,j%3?0x837663:0x695c4b,0,h,0,rad,.098,rad*.7,-.24*cos(j),0,.19*sin(j*1.65));
  }
  for(const k of [-1,1]){
    body.rod(0x5c5142,[k*.205,.48,.028],[k*.064,1.32,.016],.14,.057,dull);
    for(let i=0;i<4;i++){
      body.ring(steel,k*.07,1.12+.078*i,0,.067,.013,PI/2);
    }
    for(let j=0;j<27;j++){
      const x=k*(.093+.023*cos(j*4)),z=.09*cos(j*3);
      const length=.2+.16*sin(j*74)**2;
      rags.tube(j%3?0x211714:0x403127,[[x,.023,z],[x*1.26,.13,z+.025],[x*1.45,.21,z+.083],
        [x*1.34+.045*sin(6*j),length+.18,z+.17]],.002+j%4*.0017);
    }
  }
  const binding=[];
  for(let i=0;i<84;i++){
    const a=i*.304,y=.37+i*.0064;
    const r=.363*Math.sqrt(1-((y-.62)/.508)**2);
    const point=[r*cos(a),y,r*.74*sin(a)];
    binding.push(point);
    body.ring(steel,...point,.049,.008,i%2?0:PI/2,-a,0,dull);
  }
  body.tube(black,binding,.01);
  body.bake();rags.bake();
  const cords=[-1,1].map(k=>{
    const line=joint(pivot,k*.071,0,0),cable=kit(line);
    cable.rod(steel,[0,-1,0],[0,0,0],.012);
    cable.bake();return line;
  });
  return (t,soft)=>{
    const open=ease((t-28.13)/.26)*(1-ease((t-30.77)/.37));
    leaves.forEach((leaf,i)=>leaf.rotation.z=(2*i-1)*1.54*open);
    const send=ease((t-28.36)/(soft?1.03:.58))*(1-ease((t-29.96)/.68));
    pivot.visible=send>0;
    if(!pivot.visible)return;
    const swing=send*(soft?.13:1),kick=recoil(t-28.94);
    const drop=send*(soft?1.23:2.02)+.176*kick*swing;
    doll.position.y=.72*(1-send)-drop;
    pivot.rotation.set(-.15*swing*sin(3.5*(t-28.42)),0,.14*swing*sin(4.73*(t-28.68)));
    cords.forEach(c=>c.scale.y=Math.max(.001,drop-1.28));
    head.rotation.set(-.12+.24*kick*swing,.28*cos(t*4.2),PI+.17*sin(6*t));
    pendants.rotation.x=.37*swing*sin(6*t);
  };
}

// The flock follows individual diverging paths. Broad and narrow wings
// use the same curled membrane geometry mirrored at the shoulder.
function flock(scene){
  const root=joint(scene,GRAMOPHONE[0]-.121,1.59,GRAMOPHONE[1]+.105);
  root.rotation.y=-.84;
  const animal=new T.Group(),body=kit(animal),wing=new T.Group(),ribs=kit(wing);
  body.oval(0x261f20,0,0,0,.026,.032,.075);
  body.oval(0x332222,0,.016,.048,.03,.031,.036);
  for(const k of [-1,1]){
    body.rod(0x382329,[k*.014,.026,.045],[k*.029,.086,.043],.016,.001,dull);
    body.oval(0xf87931,k*.012,.02,.077,.0032,.0032,.003,0,0,0,glow);
  }
  body.bake();
  const palm=[.124,.049,.052],tips=[[.279,.015,.071],[.242,-.032,-.031],[.164,-.052,-.085],
    [.086,-.044,-.106],[0,-.01,-.073],[0,.016,.042]];
  const membrane=new T.BufferGeometry(),points=[...palm],index=[];
  let k=1;
  for(let j=0;j<tips.length;j++){
    const start=v(...tips[j]),end=v(...tips[(j+1)%tips.length]);
    if(j<4)ribs.rod(0x26191d,palm,tips[j],.005,.001,dull);
    for(let i=0;i<8;i++){
      const p=start.clone().lerp(end,i/8).lerp(v(...palm),.15*sin(i*PI/8));
      points.push(...p.toArray());index.push(0,k,k===48?1:k+1);k++;
    }
  }
  ribs.tube(0x2e1f21,[[.008,.012,.037],[.08,.073,.055],palm,[.221,.045,.074],tips[0]],.006);
  ribs.bake();
  membrane.setAttribute('position',new T.Float32BufferAttribute(points,3));membrane.setIndex(index);membrane.computeVertexNormals();
  wing.add(new T.Mesh(membrane,new T.MeshPhongMaterial({color:0x58302e,side:T.DoubleSide,specular:0x201119})));
  const bats=Array.from({length:34},(_,i)=>{
    const bat=animal.clone(),left=wing.clone(),right=wing.clone();
    bat.add(left,right);left.scale.x=-1;root.add(bat);
    return {bat,left,right,i};
  });
  return (t,soft)=>{
    root.visible=t>47.1&&t<51.8;
    if(!root.visible)return;
    // Maintain clearance even as the visitor rounds the corner and the
    // horn is no longer directly ahead. Split around the moving eye line.
    const eye=routeAt(t),dx=eye.x-root.position.x,dz=eye.z-root.position.z;
    const ex=dx*cos(.84)+dz*sin(.84),ez=dz*cos(.84)-dx*sin(.84);
    for(const {bat,left,right,i} of bats){
      const u=(t-47.13-.048*i)*(soft?.59:1);
      bat.visible=u>0&&u<1.62&&(!soft||i%3===0);
      if(!bat.visible)continue;
      const beat=u*35+i*13,k=i%2?1:-1;
      const sign=soft||i%3===0?1:-1;
      const y=(soft?1.17:.31+.68*cos(i*14)**2)*u*sign;
      const x=k*(.76+1.13*sin(2.51*i+1)**2)*u;
      bat.position.set(x+.11*u*sin(u*10+i),y+.037*sin(beat)+.135*sin(u*9+i)*u,(3.8+sin(i*31))*u);
      const gap=Math.hypot(bat.position.x-ex,bat.position.z-ez);
      bat.position.y+=sign*.54*ease((.87-gap)/.65);
      bat.scale.setScalar((.81+.36*cos(i*27)**2)*ease(u/.14));
      bat.rotation.set(-.17,-x*.41,.39*sin(8*u+i));
      left.rotation.z=-.17-.94*sin(beat);
      right.rotation.z=.17+.94*sin(beat);
    }
  };
}

// A pair of toothed iron gates running on cross rails. The carriages hit
// their stops once, recoil, then ram forward on the longitudinal track.
function press(scene){
  const g=joint(scene,12.03,0,-33);g.rotation.y=-PI/2;
  const frame=kit(g),sides=[];
  for(const y of [.046,3.27]){
    frame.box(black,0,y,.57,3.34,.05,1.48);
    for(const z of [-.082,1.18])frame.box(steel,0,y+.028,z,3.34,.03,.026);
  }
  for(const s of [-1,1]){
    const cart=joint(g),rail=kit(cart);
    for(const z of [-.14,1.19])frame.box(steel,1.484*s,1.68,z,.165,3.35,.131);
    for(let j=0;j<6;j++){
      const x=(.016+.211*j)*s;
      rail.box(steel,x,1.64,0,.076,3.1,.095);
      for(const y of [.37,1.22,2.14,2.91]){
        rail.oval(gold,x,y,.102,.022);
      }
    }
    for(const y of [.37,1.22,2.14,2.91]){
      rail.box(0x4a311e,s*.571,y,.048,1.184,.147,.062);
      rail.box(gold,s*.571,y-.052,.089,1.184,.012,.016);
    }
    for(let j=0;j<10;j++){
      const y=.21+.304*j+(s===1?.143:0);
      rail.rod(0x938273,[0,y,.043],[-s*.448,y+.058,.148],.076,.0016);
      rail.box(gold,0,y,.03,.105,.14,.18);
      rail.oval(steel,0,y,.127,.031);
      for(const x of [.231,.632,1.05]){
        rail.rod(0x847365,[s*x,y,.04],[s*x*.93,y+.07,.413],.061,.0018);
      }
    }
    rail.bake();sides.push({cart,s});
  }
  frame.bake();
  return (t,soft)=>{
    for(const {cart,s} of sides){
      const bias=s>0?.14:0;
      const first=ease((t-57.65-bias)/(soft?1.54:.69));
      const last=ease((t-59.37-bias*.32)/(soft?.79:.29));
      const ram=ease((t-60.13)/(soft?.96:.46));
      const open=ease((t-60.85)/.95);
      const closure=(first*.723+last*.527)*(soft?.53:1);
      const bounce=soft?0:.038*recoil(t-58.34-bias)+.02*recoil(t-59.68);
      cart.position.set(s*(1.524-(closure+bounce)*(1-open)),0,
        (soft?.08:1.16)*ram*(1-open)+.044*recoil(t-60.59));
    }
  };
}
