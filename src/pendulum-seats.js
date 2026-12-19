import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {finish} from './finishes.js';
import {SEAT} from './pendulum-motion.js';

const {sin,cos,PI}=Math, V=T.Vector3, sides=[-1,1];
const shell=0x094653, teal=0x087879, edge=0x45c4b7, ink=0x0e171d, rubber=0x242f35;
const alloy=0x92a4ac, steel=0xcad6dc, orange=0xff841f, gold=0xffb548, bone=0xe5dfd1;

// A batch is one rigid part, authored in metres about the seated eye. Its
// geometry is shared by every instance, including moving restraints and knees.
function batch(){
  const pieces=[];
  function add(c,g,x=0,y=0,z=0,rx=0,ry=0,rz=0){
    if(g.index)g=g.toNonIndexed();
    g.deleteAttribute('uv');
    if(!g.hasAttribute('color')){
      const rgb=new T.Color(c), a=new Float32Array(g.attributes.position.count*3);
      for(let i=0;i<a.length;i+=3)rgb.toArray(a,i);
      g.setAttribute('color',new T.BufferAttribute(a,3));
    }
    pieces.push(g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z));
  }
  function box(c,x,y,z,w,h,d,r=0,...rot){
    add(c,r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d),x,y,z,...rot);
  }
  function rod(c,a,b,r,n=8,end=r){
    const u=new V(...a),v=new V(...b);
    const axis=v.clone().sub(u).normalize();
    const q=new T.Quaternion().setFromUnitVectors(new V(0,1,0),axis);
    add(c,new T.CylinderGeometry(end,r,u.distanceTo(v),n).applyQuaternion(q),...u.lerp(v,.5));
  }
  function ball(c,x,y,z,w,h,d,rx=0,rz=0,n=10){
    add(c,new T.SphereGeometry(1,n,n/2).scale(w,h,d),x,y,z,rx,0,rz);
  }
  function tube(c,r,points,steps=16,n=10){
    const curve=new T.CatmullRomCurve3(points.map(p=>new V(...p)));
    add(c,new T.TubeGeometry(curve,steps,r,n));
  }
  return {add,box,rod,ball,tube,bake:()=>mergeGeometries(pieces)};
}

// Profiles run either up the leg or from heel to toe. Per-ring dyes give
// folded denim a darker underside and soften the transition to a worn knee.
function profile(rows,power=.87,n=18){
  const xyz=[],rgb=[],indices=[];
  const shape=x=>Math.sign(x)*Math.abs(x)**power;
  rows.forEach(([y,w,d,z,tint],j)=>{
    const c=new T.Color(tint);
    for(let i=0;i<n;i++){
      const a=2*PI*i/n;
      xyz.push(w*shape(cos(a)),y,z+d*shape(sin(a)));
      rgb.push(c.r,c.g,c.b);
      if(!j)continue;
      const k=(j-1)*n, p=k+i, q=k+(i+1)%n;
      indices.push(p,p+n,q,q,p+n,q+n);
    }
  });
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

function seat(close){
  const p=batch();
  // Carrier ears attach to the lower and upper circular girders behind the seat.
  const r=close?1:0;
  p.box(shell,0,-.823,-.078,.718,.138,.526,.061*r);
  p.box(ink,0,-.758,-.08,.62,.085,.47,.039*r);
  p.box(shell,0,-.344,.257,.668,1.05,.148,.073*r,-.11);
  p.box(rubber,0,-.325,.155,.532,.943,.114,.052*r,-.11);
  p.box(ink,0,-.014,.154,.318,.267,.095,.043*r,-.11);
  p.box(teal,0,.139,.228,.543,.066,.147,.03*r,-.11);
  p.box(gold,0,.139,.151,.206,.016,.01);
  for(const s of sides){
    p.box(alloy,s*.234,-.878,.215,.083,.093,.711,0,.08);
    p.rod(shell,[s*.233,-.772,.202],[s*.233,-.356,.666],.046);
    p.rod(alloy,[s*.233,-.357,.662],[s*.233,-.118,.219],.028);
    p.box(teal,s*.332,-.579,-.014,.11,.43,.385,.052*r,-.11);
    p.box(ink,s*.293,-.459,.094,.117,.588,.154,.052*r,-.1);
    p.rod(ink,[s*.235,-.192,.112],[s*.389,-.192,.112],.097,close?14:6);
    if(close)p.rod(alloy,[s*.388,-.192,.112],[s*.404,-.192,.112],.07,12);
    p.rod(orange,[s*.387,-.192,.112],[s*.41,-.192,.112],.04,6);
  }
  p.box(ink,0,-.504,-.138,.586,.054,.097,.024*r,.18);
  return p.bake();
}

const pivot=new V(0,-.192,.112);
function restraint(close){
  const p=batch();
  for(const s of sides){
    const points=list=>list.map(([x,y,z])=>[s*x,y,z]);
    p.tube(shell,.069,points([[.307,-.192,.112],[.285,-.123,-.006],
      [.242,-.172,-.126],[.233,-.272,-.168],[.282,-.411,-.227]]),close?14:5,close?12:5);
    p.box(teal,s*.318,-.425,-.253,.149,.137,.514,close?.061:0,.086);
    p.box(shell,s*.316,-.473,-.248,.151,.097,.493,close?.046:0,.086);
    p.box(orange,s*.318,-.377,-.481,.106,.02,.018,0,.086);
    p.tube(steel,close?.015:.02,points([[.304,-.37,-.249],[.298,-.275,-.276],[.303,-.228,-.311],
      [.321,-.226,-.403],[.333,-.253,-.439],[.333,-.347,-.447]]),close?18:6,close?8:5);
  }
  return p.bake().translate(...pivot.clone().negate());
}

function restraintTrim(){
  const leather=batch(),metal=batch();
  for(const s of sides){
    const trim=[[.282,-.131,.026],[.218,-.107,-.064],[.18,-.178,-.127],
      [.17,-.263,-.169],[.219,-.396,-.227]];
    leather.tube(ink,.008,trim.map(([x,y,z])=>[s*x,y,z]),22);
    for(const x of [.245,.391]){
      const seam=z=>[s*x,-.416-.086*(z+.25),z];
      leather.rod(shell,seam(-.45),seam(-.056),.004);
      for(let i=0;i<42;i++){
        const z=-.449+i*.009;
        leather.rod(edge,seam(z),seam(z+.005),.0043,6);
      }
    }
    for(const [x,z,y] of [[.304,-.249,-.358],[.333,-.447,-.341]]){
      function disc(c,r,a,b,p,n=24){
        p.rod(c,[s*x,y+a,z],[s*x,y+b,z],r,n);
      }
      disc(ink,.045,-.01,.008,leather);
      disc(alloy,.039,.008,.016,metal);
      disc(rubber,.026,.016,.021,leather);
      metal.add(steel,new T.TorusGeometry(.021,.0025,6,24),s*x,y+.021,z,PI/2);
      for(let i=0;i<6;i++){
        const a=i*PI/3, X=s*x+.032*cos(a),Z=z+.032*sin(a);
        metal.rod(steel,[X,y+.016,Z],[X,y+.019,Z],.004);
        leather.rod(ink,[X,y+.019,Z],[X,y+.0195,Z],.002,6);
      }
    }
    const grip=new T.CatmullRomCurve3([[.298,-.262,-.279],[.303,-.228,-.311],[.321,-.226,-.403],
      [.333,-.26,-.441]].map(([x,y,z])=>new V(s*x,y,z)));
    leather.add(rubber,new T.TubeGeometry(grip,34,.027,20));
    for(let i=0;i<13;i++) {
      const f=(i+.5)/13;
      const ends=i===0||i===12;
      leather.rod(ends?orange:0x384348,grip.getPointAt(f-.009).toArray(),
        grip.getPointAt(f+.009).toArray(),ends?.029:.0279,20);
    }
    const pipe=[[.304,-.37,-.249],[.298,-.275,-.276],[.303,-.228,-.311],
      [.321,-.226,-.403],[.333,-.253,-.439],[.333,-.347,-.447]];
    metal.tube(steel,.0194,pipe.map(([x,y,z])=>[s*x,y,z]),26,18);
    // Reflective caution stripes in a recessed insert.
    leather.box(ink,s*.318,-.365,-.144,.107,.014,.104,.006,.086);
    for(let i=0;i<3;i++){
      leather.box(i===0?gold:orange,s*.318,-.358+i*.002,-.116-i*.026,.067,.003,.013,0,.086,-.28*s);
    }
  }
  return [leather,metal].map(p=>p.bake().translate(...pivot.clone().negate()));
}

// An engraved two-digit serial and the orbital mark on each buckle.
function label(number,near){
  const glyph=['abcdef','bc','abdeg','abcdg','bcfg','acdfg','acdefg','abc','abcdefg','abcdfg'];
  const strokes=[[0,1,1],[.5,.5,0],[.5,-.5,0],[0,-1,1],[-.5,-.5,0],[-.5,.5,0],[0,0,1]];
  const tag=batch();
  tag.box(alloy,0,0,0,.198,.08,.037,near?.016:0);
  tag.box(ink,0,0,.019,.18,.064,.009,near?.004:0);
  tag.box(teal,0,0,.024,.004,.046,.002);
  tag.add(gold,new T.RingGeometry(.02,.026,near?22:9).scale(1.21,.5,1),-.044,0,.025,0,0,.56);
  tag.add(steel,new T.CircleGeometry(.011,12),-.044,0,.026);
  const serial=String(number).padStart(2,'0');
  for(let d=0;d<2;d++){
    for(const letter of glyph[serial[d]]){
      const [x,y,h]=strokes[letter.charCodeAt(0)-97];
      tag.add(bone,new T.PlaneGeometry(h?.021:.005,h?.005:.019),.026+d*.035+x*.021,y*.019,.025);
    }
  }
  return tag.bake();
}
function plates(frames){
  const p=batch();
  for(let i=0;i<frames.length;i++){
    const g=label(i+1,i<2||i===frames.length-1).rotateX(-1.19).translate(0,-.476,-.135);
    p.add(null,g.applyMatrix4(frames[i]));
  }
  return p.bake();
}

function armrestTags(){
  const p=batch();
  for(const s of sides){
    const tag=label(1,true).scale(.65,.65,.68).rotateY(-s*PI/2).rotateZ(-s*.45);
    p.add(null,tag,s*.25,-.396,-.369);
    for(const z of [-.445,-.293]){
      p.rod(alloy,[s*.253,-.39,z],[s*.238,-.39,z],.006,12);
      p.rod(ink,[s*.238,-.39,z],[s*.237,-.39,z],.003,6);
    }
  }
  return p.bake().translate(...pivot.clone().negate());
}

const blue=0x354a5e, shade=0x1b2836, worn=0x53697b;
function thigh(){
  const p=batch();
  const rows=[[-.126,.107,.104,-.005,shade],[.052,.114,.117,.003,shade],
    [.174,.102,.103,.002,blue],[.22,.099,.102,0,blue],[.236,.098,.097,0,shade],
    [.247,.099,.099,.003,blue],[.297,.09,.093,.004,blue],[.309,.087,.084,.003,shade],
    [.326,.09,.088,.005,blue],[.346,.081,.084,.006,blue],[.387,.084,.082,.001,worn],
    [.433,.079,.076,-.005,worn],[.467,.065,.063,-.01,worn],[.494,.038,.041,-.017,blue],
    [.506,.001,.002,-.018,shade]];
  p.add(null,profile(rows),.131,-.642,.008,-PI/2+.081,-.068);
  for(const s of sides){
    const thread=rows.slice(1,-2).map(([z,w,d,y])=>{
      const x=s*w*cos(.71)**.87;
      const h=y+d*sin(.71)**.87;
      return [.131+.998*x+.068*z,-.642+h+.081*z,.008+.068*x-.995*z+.081*h];
    });
    p.tube(shade,.0033,thread,30,7);
    const seam=new T.CatmullRomCurve3(thread.map(v=>new V(...v)));
    for(let j=0;j<49;j++){
      const stitch=t=>seam.getPointAt(t).add(new V(0,.0029,0)).toArray();
      p.rod(0xb69460,stitch(j/49),stitch((j+.64)/49),.001,5);
    }
  }
  return p.bake();
}

function calf(){
  const p=batch();
  p.add(null,profile([[-.448,.04,.037,0,bone],[-.398,.041,.038,0,bone],
    [-.396,.041,.038,0,shell],[-.388,.041,.038,0,teal],[-.387,.041,.038,0,bone],
    [-.381,.041,.038,0,bone],[-.38,.041,.038,0,orange],[-.376,.041,.038,0,orange],
    [-.375,.041,.038,0,bone],[-.32,.042,.04,0,bone]]));
  p.add(null,profile([[-.357,.047,.047,0,shade],[-.355,.063,.062,0,blue],
    [-.351,.064,.064,0,worn],[-.321,.064,.065,.006,blue],[-.317,.061,.062,.007,shade],
    [-.314,.06,.058,.006,shade],[-.299,.061,.061,.002,blue],[-.265,.058,.061,.001,blue],
    [-.248,.063,.066,.004,shade],[-.217,.065,.062,.003,blue],[-.156,.07,.072,.005,blue],
    [-.11,.072,.075,.004,blue],[-.074,.074,.075,0,shade],[-.059,.079,.078,.002,blue],
    [-.039,.076,.077,.004,worn],[.005,.074,.076,.004,blue],[.045,.052,.051,.002,shade],
    [.059,.001,.001,0,shade]]));
  p.tube(shade,.002,[[.062,-.32,0],[.059,-.27,0],[.067,-.18,0],[.076,-.074,.003],[.075,-.014,.004]]);
  return p.bake();
}

function trainer(){
  const p=batch();
  // Build the sole, suede upper and rubber toe cap along the length of the foot.
  const foot=(c,rows)=>p.add(null,profile(rows.map(([z,w,b,t])=>[z,w,(t-b)/2,(b+t)/2,c]),.67),0,0,0,-PI/2);
  const sole=[[-.071,.001,.007],[-.066,.044,.003],[-.039,.054,0],[.07,.055,0],[.135,.064,.001],
    [.161,.063,.003],[.187,.054,.009],[.208,.036,.015],[.22,.002,.024]];
  foot(ink,sole.map(([z,w,h])=>[z,w,h-.092,h-.063]));
  foot(bone,sole.map(([z,w,h])=>[z,w+.001,h-.085,h-.047]));
  foot(0xb7afa0,[[-.068,.001,-.04,.013],[-.059,.042,-.056,.047],[-.019,.053,-.063,.057],
    [.026,.054,-.063,.056],[.059,.054,-.062,.041],[.103,.06,-.059,.019],
    [.148,.06,-.053,.002],[.178,.052,-.045,-.004],[.199,.036,-.039,-.019],[.21,.001,-.032,-.028]]);
  foot(shell,[[.139,.061,-.059,-.001],[.16,.061,-.058,-.005],[.18,.056,-.05,-.009],
    [.2,.04,-.046,-.014],[.213,.022,-.038,-.022],[.218,.001,-.032,-.029]]);
  p.add(teal,new T.TorusGeometry(.048,.01,8,22).scale(1,1.14,1),0,.044,.002,PI/2);
  p.box(shell,0,.029,-.069,.056,.02,.106,.009,-.467);
  p.box(orange,0,.055,-.043,.034,.004,.019,.002,-.467);
  for(const s of sides){
    p.tube(teal,.007,[[s*.046,-.043,.044],[s*.054,-.021,-.002],[s*.049,.019,-.041]],9);
    p.tube(orange,.004,[[s*.052,-.042,-.013],[s*.054,-.022,-.036],[s*.047,.009,-.061]],9);
    for(let i=0;i<6;i++){
      const z=-.053-i*.016, y=.046-i*.008;
      p.add(steel,new T.TorusGeometry(.004,.0015,5,10),s*.034,y,z,-PI/2-.47,0,-s*.29);
      if(i<5)p.tube(bone,.0028,[[s*.034,y,z],[s*.021,y+.005,z-.002],
        [0,y+.007+s*.002,z-.008],[-s*.022,y-.002,z-.014],[-s*.034,y-.008,z-.016]],8,6);
    }
    p.tube(bone,.0028,[[0,.054,-.055],[s*.028,.065,-.038],[s*.043,.058,-.05],
      [s*.025,.054,-.055],[0,.055,-.054],[s*.021,.052,-.078],[s*.042,.01,-.098]],14,6);
  }
  return p.bake();
}

// Seated companions face along -Z like the rider. Hands rest on the lap,
// clear of the overhead restraint as it swings into the locked position.
function companion(variant,close=false){
  const p=batch();
  const [skin,hair,jacket]=[
    [0xde9f74,0x211d1b,0xa84426],[0xf0bc9a,0x432d21,0x285577],[0xb17a55,0x1c1816,0xb48139]
  ][variant];
  p.add(null,profile([[-.708,.16,.117,.038,shade],[-.56,.161,.108,.023,jacket],
    [-.396,.177,.127,.026,jacket],[-.285,.184,.116,.028,jacket],
    [-.245,.134,.089,.02,jacket],[-.233,.058,.064,.026,ink]],.82,close?18:8));
  p.rod(skin,[0,-.246,.02],[0,-.087,.012],.061);
  const h=variant===1?-.047:-.022;
  const n=close?16:8;
  p.ball(skin,0,h,-.013,.086,.113,.108,0,0,n);
  p.ball(skin,0,h-.054,-.045,.071,.078,.073,0,0,n);
  if(close)p.ball(skin,0,h-.023,-.117,.015,.029,.021,.23,0,n);
  p.ball(hair,0,h+.039,.021,.095,.105,.105,-.22,0,n);
  p.ball(hair,.011,h+.079,-.047,.081,.054,.068,-.23,.18,n);
  if(variant===1)p.ball(hair,0,h+.086,.085,.063,.057,.053);
  if(close)p.ball(0x924e3d,0,h-.071,-.115,.022,.004,.004);
  for(const s of sides){
    if(close){
      p.ball(skin,.085*s,h-.019,-.002,.016,.032,.022);
      p.ball(hair,.079*s,h+.014,-.011,.013,.047,.057,.42);
      p.ball(ink,.035*s,h+.002,-.115,.033,.022,.008,0,0,n);
      p.tube(ink,.004,[[.017*s,h+.006,-.12],[.058*s,h+.006,-.114],
        [.087*s,h+.004,-.074],[.089*s,h,-.004]],9,6);
      p.ball(hair,.035*s,h+.029,-.111,.024,.004,.006,0,-s*.08);
      p.tube(0x20222b,.005,[[s*.135,-.262,-.039],[s*.102,-.352,-.083],[s*.07,-.461,-.092]]);
    }
    if(close)p.ball(jacket,.158*s,-.319,.004,.062,.075,.075);
    p.rod(jacket,[s*.165,-.314,0],[s*.153,-.458,-.124],.057,8,.046);
    p.rod(jacket,[s*.153,-.458,-.124],[s*.125,-.465,-.275],.047,8,.035);
    p.ball(skin,s*.125,-.479,-.316,.032,.036,.062,-.21,0,close?10:6);
    p.rod(blue,[s*.12,-.635,.049],[s*.15,-.646,-.38],.103,8,.077);
    p.ball(blue,s*.15,-.646,-.38,.079,.08,.08,0,0,8);
  }
  return p.bake();
}

function distantLeg(){
  const p=batch();
  p.rod(blue,[0,0,0],[0,-.36,0],.075,8,.055);
  p.rod(bone,[0,-.36,0],[0,-.436,0],.04);
  p.ball(ink,0,-.457,-.061,.061,.06,.141,-.39,0,8);
  p.ball(bone,0,-.495,-.06,.064,.024,.145,-.39,0,8);
  return p.bake();
}

function instances(parent,name,geometry,material,frames,moving=false){
  const mesh=new T.InstancedMesh(geometry,material,frames.length);
  mesh.name=name;
  frames.forEach((f,i)=>mesh.setMatrixAt(i,f));
  if(moving){
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.boundingSphere=new T.Sphere(new V(),7.5);
  }
  parent.add(mesh);
  return mesh;
}

export function makePendulumSeats(ring){
  const cloth=finish(new T.MeshLambertMaterial({vertexColors:true}),'textile');
  const upholstery=finish(new T.MeshPhongMaterial({vertexColors:true,specular:0x314040,shininess:28}),'upholstery');
  const metal=finish(new T.MeshPhongMaterial({vertexColors:true,specular:0xe3e8ed,shininess:74}),'chrome');
  const paint=finish(new T.MeshPhongMaterial({vertexColors:true,specular:0x525858,shininess:42}),'enamel');
  const count=40, yaw=i=>i*PI*2/count;
  const frames=Array.from({length:count},(_,i)=>new T.Matrix4().makeRotationY(yaw(i))
    .multiply(new T.Matrix4().makeTranslation(SEAT)));
  const near=[frames[0],frames[1],frames[count-1]],far=frames.slice(2,-1);
  instances(ring,'ORBIT seats',seat(false),paint,far);
  instances(ring,'ORBIT seat row',seat(true),paint,near);
  const tags=new T.Mesh(plates(frames),paint);
  tags.name='ORBIT seat numbers';
  ring.add(tags);
  const bars=instances(ring,'ORBIT restraints',restraint(false),upholstery,far,true);
  const detail=instances(ring,'ORBIT restraints close',restraint(true),upholstery,near,true);
  const trim=restraintTrim().map((g,i)=>instances(ring,'ORBIT trim',g,i?metal:upholstery,near,true));
  const serial=instances(ring,'ORBIT 01',armrestTags(),paint,[frames[0]],true);

  const player=new T.Group();
  player.name='ORBIT rider';
  player.position.copy(SEAT);
  ring.add(player);
  const upper=thigh(),lower=calf(),shoe=trainer();
  const legs=sides.map(s=>{
    const half=new T.Group();
    half.scale.x=s;
    player.add(half);
    const knee=new T.Mesh(lower,cloth), ankle=new T.Mesh(shoe,cloth);
    knee.position.set(.16,-.613,-.411);
    ankle.position.y=-.442;
    knee.add(ankle);
    half.add(new T.Mesh(upper,cloth),knee);
    return {knee,ankle,s,bend:.55,roll:0,velocity:0,sway:0};
  });

  const guests=frames.map((_,i)=>i).filter(i=>i>0&&i%5!==2&&i%7!==3);
  const remote=guests.filter(i=>i!==1&&i!==count-1);
  for(let k=0;k<3;k++){
    const subset=remote.filter(i=>i%3===k).map(i=>frames[i]);
    instances(ring,'ORBIT passengers',companion(k),cloth,subset);
  }
  for(const i of [1,count-1])instances(ring,'ORBIT neighbours',companion(i===1?0:1,true),cloth,[frames[i]]);
  const riders=guests.flatMap(i=>sides.map(s=>({s,i,frame:frames[i].clone()
    .multiply(new T.Matrix4().makeTranslation(.15*s,-.646,-.38))})));
  const feet=instances(ring,'ORBIT dangling legs',distantLeg(),cloth,riders.map(r=>r.frame),true);
  const m=new T.Matrix4(),rot=new T.Matrix4(),joint=new T.Matrix4();
  let previousLock=-1,previousTime,wasAboard=false;

  function update({aboard=false,time=0,lock=1,speed=0,load=1,lateral=0,angle=0,spin=0,fore=0,comfort=false}={}){
    if(lock!==previousLock){
      joint.makeRotationX((1-lock)*2.06).setPosition(pivot);
      far.forEach((f,i)=>bars.setMatrixAt(i,m.multiplyMatrices(f,joint)));
      near.forEach((f,i)=>{
        m.multiplyMatrices(f,joint);
        detail.setMatrixAt(i,m);
        if(i===0)serial.setMatrixAt(0,m);
        for(const mesh of trim)mesh.setMatrixAt(i,m);
      });
      for(const mesh of [bars,detail,serial,...trim])mesh.instanceMatrix.needsUpdate=true;
      previousLock=lock;
    }
    player.visible=aboard;
    serial.visible=aboard;
    for(const mesh of trim)mesh.visible=aboard;
    const intensity=comfort?.32:1, wind=Math.min(speed/33,1);
    const lift=.18*(1-load);
    for(let n=0;n<riders.length;n++){
      const {s,i,frame}=riders[n];
      const swing=sin(angle)*cos(spin+yaw(i));
      const bend=.52+intensity*(lift-.16*swing+.073*sin(2.2*time+i+s*.85));
      rot.makeRotationX(bend);
      feet.setMatrixAt(n,m.multiplyMatrices(frame,rot));
    }
    feet.instanceMatrix.needsUpdate=true;

    // Damped knee and ankle motion lags the apparent force in seat space.
    // Small substeps keep the spring stable across slower display refreshes.
    const dt=time-previousTime;
    if(aboard)for(const leg of legs){
      const {s,knee,ankle}=leg, wave=time*2.6+s*.95;
      const bend=T.MathUtils.clamp(.54+intensity*(lift-.27*fore-.09*sin(angle)*cos(spin)
        +.055*sin(wave)+.035*cos(1.3*time+s)+.025*wind*sin(10*time+s)),.16,1.09);
      const roll=intensity*T.MathUtils.clamp(-.26*lateral-.06*sin(angle)*sin(spin),-.17,.17);
      if(!wasAboard||dt<0||dt>.25){
        leg.bend=bend;leg.roll=roll;leg.velocity=leg.sway=0;
      }else if(dt>0){
        const ticks=Math.ceil(dt*90), h=dt/ticks;
        for(let j=0;j<ticks;j++){
          leg.velocity+=(49*(bend-leg.bend)-6.4*leg.velocity)*h;
          leg.sway+=(36*(roll-leg.roll)-6*leg.sway)*h;
          leg.bend+=h*leg.velocity;
          leg.roll+=h*leg.sway;
        }
      }
      knee.rotation.set(leg.bend,-.079+s*.021,s*leg.roll,'ZXY');
      ankle.rotation.set(-.18-.36*leg.bend+intensity*.058*sin(wave*.78)-.054*leg.velocity,-.059,0);
    }
    previousTime=time;
    wasAboard=aboard;
  }
  update();
  return update;
}
