import * as T from 'three';
import {finish as coat} from './finishes.js';
import {TOWER_TOP} from './motion.js';

// Distances are in metres, measured from the loading floor. The open side of
// the U faces the water. No bracing runs across the passenger's line of sight.
const front = -1.93, rear = 2.45, rail = 2.95, height = TOWER_TOP+10;
const white = 0xe6ecf3, red = 0xdf3034, orange = 0xff9130, steel = 0x7b92ad;
const navy = 0x263450, dark = 0x121f37, alloy = 0xcfe3ed, amber = 0xffcc54;
const V = T.Vector3;
const vertical = new V(0,1,0);
const steelSection = new T.BoxGeometry();
const roundSection = new T.CylinderGeometry(1,1,1,10);

// Batch by finish. Only the contact hardware and the lamps close to the
// camera need full detail. Those batches reuse the same geometry every 10 m.
function parts(parent) {
  const frame = new T.Object3D(), groups = new Map();
  const metal = new T.MeshPhongMaterial({ shininess:40, specular:0x718094 });
  const paint = new T.MeshPhongMaterial({ shininess:17, specular:0x31292b });
  const light = new T.MeshBasicMaterial();
  coat(metal,'steel');coat(paint,'enamel');
  function add(shape, material, color, x,y,z, w,h,d, rotation) {
    const key = shape.uuid + material.uuid;
    if (!groups.has(key)) groups.set(key, { shape, material, instances:[] });
    frame.position.set(x,y,z);
    if (rotation) frame.quaternion.copy(rotation);
    else frame.quaternion.identity();
    frame.scale.set(w,h,d);
    frame.updateMatrix();
    groups.get(key).instances.push([frame.matrix.clone(),new T.Color(color)]);
  }
  const box = (c,x,y,z,w,h,d,material=paint,q)=>add(steelSection,material,c,x,y,z,w,h,d,q);
  function brace(c,from,to,w,d=w,material=paint) {
    const a=new V(...from), b=new V(...to), delta=b.clone().sub(a);
    const mid=a.lerp(b,.5), length=delta.length();
    const q=new T.Quaternion().setFromUnitVectors(vertical,delta.normalize());
    box(c,mid.x,mid.y,mid.z,w,length,d,material,q);
  }
  function tube(c,x,y,z,r,h,material=metal) {
    add(roundSection,material,c,x,y,z,r,h,r);
  }
  function finish() {
    for(const { shape,material,instances } of groups.values()) {
      const batch=new T.InstancedMesh(shape,material,instances.length);
      instances.forEach(([matrix,tint],index)=>{
        batch.setMatrixAt(index,matrix);
        batch.setColorAt(index,tint);
      });
      batch.computeBoundingSphere();
      parent.add(batch);
    }
    groups.clear();
  }
  return { box, brace, tube, metal, paint, light, finish };
}

// Inward-facing LED plates are pitched towards the approaching seat. All the
// segments use the same lamp material as the running lights on the rails.
function elevationPlate(p,side,y) {
  const pose=new T.Quaternion().setFromEuler(new T.Euler(-.99,-side*.28,0,'YXZ'));
  const size=y>=1000?.88:.76;
  const origin=new V(side*(rail-.93),y-(y>=300?1.74:0),front-.36);
  const face=(c,x,v,z,w,h,d,material)=>{
    const pos=new V(x,v,z).multiplyScalar(size).applyQuaternion(pose).add(origin);
    p.box(c,pos.x,pos.y,pos.z,w*size,h*size,d*size,material,pose);
  };
  const {paint,light,metal}=p;
  p.brace(navy,[side*rail,origin.y-.45,front],[origin.x,origin.y-.055,origin.z-.03],.068);
  p.brace(steel,[side*rail,origin.y-.07,front],[origin.x,origin.y-.055,origin.z-.03],.051);
  face(steel,0,0,-.032,1.18,.54,.117,metal);
  face(dark,0,0,.017,1.14,.50,.052,paint);
  face(amber,0,-.219,.047,1.08,.021,.012,light);
  face(amber,0,.219,.047,1.08,.021,.012,light);
  const glyphs=['abcdef','bc','abged','abcgd','fgbc','afgcd','afegcd','abc','abcdefg','abfgcd'];
  const segments=[
    [0,.146],[.086,.073],[.086,-.073],[0,-.146],
    [-.086,-.073],[-.086,.073],[0,0]
  ];
  const digits=String(y);
  for (let n=0;n<digits.length;n++) {
    const x=digits.length===4?-.524+n*.24:.159-(digits.length-1-n)*.246;
    for(const seg of glyphs[Number(digits[n])]) {
      const [dx,dy]=segments[seg.charCodeAt(0)-97];
      face(0xfff4bb,x+dx,dy,.053,dx?.034:.145,dx?.116:.034,.012,light);
    }
  }
  for(const x of [.323,.39,.457]) face(amber,x,-.083,.053,.024,.153,.012,light);
  face(amber,.39,-.019,.053,.157,.025,.012,light);
}

// Narrow access platforms stay on the outside. The railings are just over
// one metre high to give the player another familiar measure of scale.
function landing(p,side,y) {
  const {box,brace,metal,light}=p;
  const cx=side*(rail+1.05), edge=side*(rail+1.95);
  box(navy,cx,y-.116,.2,1.91,.21,4.61);
  box(steel,cx,y,.2,1.89,.044,4.55,metal);
  for(let i=0;i<28;i++)box(navy,cx,y+.024,-1.94+i*.155,1.76,.006,.034);
  for(const dx of [-.69,0,.69])box(alloy,cx+dx,y+.035,.2,.034,.025,4.46,metal);
  for(const z of [-1.92,2.28]) {
    brace(navy,[side*rail,y-1.81,z],[edge,y-.13,z],.114);
    box(orange,cx,y-.043,z<0?-2.134:2.535,1.94,.14,.074);
    for(let i=0;i<3;i++) box(steel,side*(rail+.18+i*.88),y+.57,z,.051,1.13,.051,metal);
    for(const dy of [.55,1.12]) box(orange,cx,y+dy,z,1.88,.053,.053);
    box(0xff7448,edge,y+1.18,z,.105,.093,.087,light);
  }
  for(const z of [-.52,.88]) box(steel,edge,y+.57,z,.056,1.13,.056,metal);
  for(const dy of [.55,1.12]) box(orange,edge,y+dy,.18,.055,.053,4.24);
  box(white,cx,y+.48,1.69,1.04,.96,.52);
  box(navy,cx,y+.49,1.412,.91,.82,.06);
  for(let i=0;i<4;i++) box(steel,cx,y+.28+i*.105,1.363,.63,.04,.044);
  box(amber,cx+.24,y+.796,1.366,.11,.031,.031,light);
}

export function makeTower(scene) {
  const root=new T.Group();
  root.name='Drop tower • twin guide tracks';
  scene.add(root);
  const p=parts(root), {box,brace,tube,metal,light}=p;
  for(const side of [-1,1]) {
    const x=side*rail;
    // Recessed shoe track, a polished inner running edge and a thin cable.
    // Break long edges at expansion joints to limit clipping artefacts
    // when the seat looks almost parallel to the guide rail.
    for(let base=0;base<height;base+=40){
      const length=Math.min(40,height-base),centre=base+length*.5;
      box(navy,x,centre,front,.239,length,.237);
      box(dark,x-side*.119,centre,front,.085,length,.191);
      box(steel,x-side*.166,centre,front,.035,length,.125,metal);
      box(orange,x-side*.102,centre,front+.174,.025,length,.017);
      tube(alloy,x-side*.192,centre,front,.046,length);
      tube(steel,x,centre,front+.319,.023,length);
      box(white,x,centre,rear,.301,length,.332);
      box(red,x-side*.158,centre,rear,.038,length,.171);
      tube(navy,x*.86,centre,rear-.25,.046,length);
    }
    for(const z of [front,rear]) {
      box(navy,x,.56,z,.56,1.12,.52);
      box(orange,x,1.1,z,.48,.14,.46);
      box(steel,x,.185,z,.72,.37,.71,metal);
    }
    for(let y=0;y<height;y+=10) {
      const finish=y%20?white:red;
      // Red and white bands read as individual spans in peripheral vision.
      box(finish,x,y+5,front+.139,.239,9.8,.056);
      box(finish,x+side*.14,y+5,front,.057,9.8,.253);
      brace(steel,[x,y+.12,rear],[x,y+5,front+.109],.082);
      brace(steel,[x,y+5,front+.109],[x,y+9.88,rear],.082);
      box(navy,x,y+5,front+.14,.246,.219,.161);
      box(white,x,y+10,(front+rear)*.5,.15,.177,rear-front);
      box(navy,x,y+10,front,.365,.358,.412);
      box(orange,x,y+10.101,front,.377,.056,.442);
      box(amber,x,y+9.975,front+.222,.349,.091,.033,light);
      box(amber,x-side*.2,y+9.975,front,.035,.091,.373,light);
      box(navy,x,y+10,rear,.397,.357,.423);
    }
    box(red,x,height+.28,front,.412,.56,.447);
    tube(0xff7040,x,height+.63,front,.113,.18,light);
  }
  for(let y=0;y<height;y+=10) {
    const side=y%20?1:-1;
    box(white,0,y+10,rear,rail*2,.186,.174);
    brace(steel,[side*rail,y,rear],[-side*rail,y+10,rear],.135);
  }
  for(let y=50;y<=TOWER_TOP;y+=50) {
    const side=y%100? -1:1;
    elevationPlate(p,side,y);
    landing(p,-side,y-5);
  }
  p.finish();

  // Local hardware repeats on the same grid as the long spans. Move its
  // entire batch only at a joint, keeping vertices stationary in world space.
  const details=new T.Group();
  root.add(details);
  const d=parts(details);
  for(let y=-40;y<=40;y+=10) {
    for(const side of [-1,1]) {
      const x=side*rail;
      for(let j=-4;j<=4;j++) {
        d.box(dark,x-side*.223,y+j,front+.059,.055,.21,.082);
        d.box(steel,x-side*.252,y+j,front+.059,.014,.118,.06,d.metal);
      }
      for(const dx of [-.119,.119]) {
        for(const dz of [-.131,.131]) d.tube(alloy,x+dx,y+.184,front+dz,.028,.036);
      }
      for(const dy of [-.41,.41]) {
        d.box(steel,x,y+dy,front+.184,.255,.126,.072,d.metal);
        d.box(white,x,y+dy,front+.229,.131,.067,.017,d.light);
      }
      d.box(orange,x,y,front+.42,.133,.237,.54);
      for(let j=1;j<10;j++){
        const mid=j===5;
        d.box(mid?amber:alloy,x-side*.07,y+j,front+.173,mid?.17:.065,mid?.071:.034,.023,mid?d.light:d.metal);
      }
      d.box(red,x,y+5,front+.27,.207,.167,.137);
      d.box(0xff7842,x,y+5,front+.351,.155,.095,.044,d.light);
    }
  }
  d.finish();
  return function updateTower(time,camera,sim,isMenu) {
    root.visible=!isMenu;
    if (!root.visible) return;
    details.position.y=Math.max(40,Math.min(height-50,Math.floor(camera.position.y/10)*10));
  };
}
