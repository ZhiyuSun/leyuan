import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {finish} from './finishes.js';

const PI = Math.PI, V = THREE.Vector3;
const navy = 0x15202a, rubber = 0x23272c, chrome = 0xbcd6e5, cream = 0xece6dc;
const coral = 0xbc3925, red = 0x711514, yellow = 0xeaaa31;

// Stack elliptical cross sections along Y. Each row is [y, radiusX, radiusZ,
// centreZ, colour]. A fractional exponent gives the sneaker its rounded edges.
function rings(rows, exponent = 1, n = 20) {
  const positions = [], indices = [], colors = [];
  const shape = v => Math.sign(v) * Math.abs(v) ** exponent;
  for (const [r, [y, w, h, z, tint]] of rows.entries()) {
    const c = new THREE.Color(tint);
    for (let i = 0; i < n; i++) {
      const a = 2 * PI * i / n;
      positions.push(w * shape(Math.cos(a)), y, z + h * shape(Math.sin(a)));
      colors.push(c.r, c.g, c.b);
      if (!r) continue;
      const k = (r - 1) * n;
      const p = k + i, q = k + (i + 1) % n;
      indices.push(p, p + n, q, p + n, q + n, q);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

// Bake each rigid part into a mesh per finish, leaving just the two knee
// joints and the restraint hinge to animate. Distances are in metres.
function parts(parent, material) {
  const geometries = [];
  function add(geometry, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    g.deleteAttribute('uv');
    if (!g.hasAttribute('color')) {
      const c = new THREE.Color(color);
      const colors = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i);
      g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    }
    g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
    geometries.push(g);
  }
  function box(color, x, y, z, w, h, d, r, ...rot) {
    add(new RoundedBoxGeometry(w, h, d, 2, r), color, x, y, z, ...rot);
  }
  function rod(color, a, b, radius, sides = 12) {
    const start = new V(...a), end = new V(...b);
    const mid = start.clone().lerp(end, .5);
    const q = new THREE.Quaternion().setFromUnitVectors(new V(0, 1, 0), end.clone().sub(start).normalize());
    add(new THREE.CylinderGeometry(radius, radius, start.distanceTo(end), sides)
      .applyQuaternion(q), color, mid.x, mid.y, mid.z);
  }
  function tube(color, r, points, segments = 20, sides = 10) {
    const path = new THREE.CatmullRomCurve3(points.map(p => new V(...p)));
    add(new THREE.TubeGeometry(path, segments, r, sides, false), color);
  }
  return {
    box, rod, tube, add,
    bake() {
      const geometry = mergeGeometries(geometries);
      parent.add(new THREE.Mesh(geometry, material));
      return geometry;
    }
  };
}

function sneaker(parent, material) {
  const ankle = new THREE.Group();
  ankle.position.y = -.447;
  parent.add(ankle);
  const { add, tube, box, bake } = parts(ankle, material);
  // Longitudinal profiles, from the heel to the slightly raised toe.
  const foot = (profile, color) => add(rings(profile.map(([z, w, bottom, top, tint]) =>
    [z, w, (top - bottom) / 2, (bottom + top) / 2, tint ?? color]), .66), null, 0, 0, 0, -PI / 2);
  const sole = [[-.070,.001,.004],[-.066,.034,.003],[-.045,.054,0],[.04,.053,0],
    [.117,.061,0],[.164,.06,.003],[.198,.047,.009],[.212,.028,.016],[.216,.001,.02]];
  foot(sole.map(([z,w,h]) => [z,w,h-.091,h-.068]), red);
  foot(sole.map(([z,w,h]) => [z,w+.001,h-.085,h-.052]), cream);
  foot([
    [-.065,.001,-.04,-.035],[-.062,.032,-.063,.018],[-.044,.051,-.067,.046],
    [-.02,.054,-.066,.054],[.023,.054,-.067,.05],[.05,.052,-.067,.042],
    [.08,.053,-.067,.024],[.114,.058,-.065,.005],[.137,.058,-.062,-.004],
    [.165,.057,-.06,-.011],[.19,.048,-.055,-.013],[.204,.034,-.05,-.018],
    [.21,.001,-.036,-.032]
  ], coral);
  // Rubber toe guard and padded ankle collar.
  foot([
    [.145,.059,-.06,-.005],[.153,.060,-.061,-.006],[.175,.057,-.06,-.009],
    [.198,.046,-.054,-.012],[.212,.029,-.048,-.019],[.216,.001,-.033,-.031]
  ], cream);
  add(new THREE.TorusGeometry(.048,.009,8,22).scale(1,1.14,1), red, 0,.044,.002,PI/2);
  box(red, 0,.029,-.065,.061,.018,.101,.009,-.5);
  for (const s of [-1,1]) {
    tube(cream,.007,[[s*.05,-.032,-.015],[s*.052,-.012,-.034],[s*.05,.013,-.055]],7);
    tube(yellow,.004,[[s*.05,-.032,.004],[s*.054,.015,-.035]],4);
  }
  // Thread each pair through metal eyelets on either side of the tongue.
  for (const dir of [-1,1]){
    for(let i=0;i<=5;i++){
      const z=-.052-.016*i, y=.04-.0086*i;
      add(new THREE.TorusGeometry(.004,.0016,6,10),chrome,dir*.035,y,z,-PI/2-.52,0,-dir*.35);
      if(i<5)tube(cream,.0029,[[dir*.035,y,z],[dir*.022,y+.006,z-.003],
        [0,y+.008+.002*dir,z-.008],[-dir*.022,y-.0005,z-.013],[-dir*.035,y-.0086,z-.016]],9,6);
    }
    tube(cream,.0026,[[0,.052,-.053],[dir*.032,.061,-.039],[dir*.044,.051,-.053],
      [dir*.023,.055,-.058],[0,.052,-.053],[dir*.032,.043,-.078],[dir*.04,.018,-.092]],15,6);
    tube(red,.0019,[[dir*.046,-.012,-.143],[dir*.03,-.006,-.144],[0,-.004,-.144]],8,5);
  }
  bake();
  return ankle;
}

function leg(parent, material) {
  const thigh = parts(parent,material);
  const blue = 0x304760, mid = 0x455f74, light = 0x687d90, shade = 0x202c3e;
  const hip = [.13,-.654,.036];
  const profile = [
    [-.13,.11,.114,-.004,shade],[.03,.112,.107,0,shade],[.18,.1,.099,.003,blue],
    [.25,.091,.087,.004,mid],[.284,.089,.085,.004,blue],[.296,.091,.084,.005,mid],
    [.315,.084,.08,.003,blue],[.329,.087,.083,.005,mid],[.35,.081,.079,.004,mid],
    [.397,.08,.079,.003,light],[.428,.079,.078,0,light],[.458,.069,.068,-.004,mid],
    [.481,.047,.049,-.008,blue],[.496,.022,.022,-.013,blue],[.499,0,0,-.015,blue]
  ];
  thigh.add(rings(profile,.91),null,...hip,-PI/2,-.067);
  for (const s of [1,-1]) {
    const seam = angle => profile.slice(1,-2).map(([d,w,h,offset]) => {
      const x = s*w*Math.cos(angle)**.91;
      return [hip[0] + x*.998 + d*.067,hip[1] + h*Math.sin(angle)**.91 + offset,
        hip[2] + x*.067 - d*.998];
    });
    thigh.tube(shade,.0025,seam(PI*.2),32,6);
    thigh.tube(0x798898,.0016,seam(PI*.22),32,6);
    const piping=new THREE.CatmullRomCurve3(seam(PI*.245).map(p=>new V(...p)));
    for(let j=0;j<60;j++)
      thigh.rod(0xb29768,piping.getPointAt(j/60).toArray(),piping.getPointAt((j+.63)/60).toArray(),.00085,5);
  }
  thigh.bake();
  const knee = new THREE.Group();
  knee.position.set(.158,-.655,-.374);
  parent.add(knee);
  const calf = parts(knee,material);
  calf.add(rings([
    [-.45,.038,.036,0,cream],[-.389,.038,.036,0,cream],
    [-.388,.038,.036,0,coral],[-.382,.038,.036,0,coral],
    [-.38,.038,.036,0,cream],[-.377,.039,.037,0,cream],
    [-.376,.039,.037,0,red],[-.37,.039,.037,0,red],[-.369,.039,.037,0,cream],
    [-.315,.039,.037,0,cream]
  ]));
  calf.add(rings([
    [-.355,.038,.037,0,shade],[-.354,.061,.06,0,shade],[-.35,.062,.061,0,light],
    [-.318,.064,.062,0,light],[-.313,.063,.061,0,mid],[-.311,.057,.056,0,shade],
    [-.29,.059,.06,.002,mid],[-.273,.061,.059,.003,blue],[-.258,.059,.056,.002,shade],
    [-.231,.063,.063,.005,mid],[-.19,.067,.068,.007,mid],[-.136,.072,.075,.008,blue],
    [-.089,.074,.073,.004,blue],[-.074,.077,.074,.003,mid],[-.065,.074,.071,.002,blue],
    [-.027,.077,.074,.002,blue],[.005,.075,.076,0,mid],[.036,.064,.065,0,mid],
    [.062,.036,.039,0,mid],[.072,.002,.002,0,mid]
  ]));
  calf.tube(shade,.002,[[.062,-.312,0],[.06,-.255,0],[.068,-.19,0],[.076,-.074,0],[.077,-.016,0]]);
  calf.bake();
  const shoe = sneaker(knee,material);
  return {knee,shoe};
}

function harness(parent, paint, metal) {
  const seat = parts(parent,paint);
  seat.box(navy,.322,-.581,-.067,.094,.42,.4,.046);
  seat.box(red,.365,-.59,-.079,.056,.36,.333,.028);
  seat.box(navy,.58,-.827,.116,.51,.108,.176,.02);
  seat.box(0x314768,.34,-.47,.155,.111,.606,.205,.05);
  seat.rod(navy,[.246,-.204,.103],[.397,-.204,.103],.099);
  seat.rod(chrome,[.241,-.204,.103],[.247,-.204,.103],.064,20);
  seat.rod(rubber,[.238,-.204,.103],[.244,-.204,.103],.031,6);
  seat.bake();

  const hinge = new THREE.Group();
  const bar = new THREE.Group();
  parent.add(hinge);
  hinge.position.set(.313,-.204,.103);
  hinge.add(bar);
  bar.position.copy(hinge.position).multiplyScalar(-1);
  const pad = parts(bar,paint), rail = parts(bar,metal);
  // Separate hinges, so opening the side restraints leaves the lap belt
  // clear of the player's eyes even as they look straight down.
  pad.box(red,.31,-.326,.041,.119,.361,.195,.051,-.36);
  pad.box(red,.306,-.441,-.213,.15,.13,.526,.055,.07);
  pad.box(coral,.305,-.426,-.205,.146,.136,.528,.06,.07);
  // Welt and stitched seam on the side of the upholstered restraint.
  for (const s of [-1,1]) {
    const x=.305+s*.071;
    pad.rod(red,[x,-.413,-.422],[x,-.443,.01],.0035);
    const seam=z=>[.305+s*.070,-.393-(z+.205)*.07,z];
    for(let j=0;j<53;j++){
      const z=-.414+.008*j;
      pad.rod(0xe88151,seam(z),seam(z+.005),.0011,5);
    }
  }
  pad.box(navy,.312,-.362,-.143,.103,.025,.161,.012,.07);
  for (const z of [-.19,-.151,-.112]) {
    pad.box(yellow,.312,-.347-(z+.143)*.07,z,.067,.005,.017,.002,.07,-.27);
  }

  rail.tube(chrome,.018,[[.304,-.423,-.277],[.304,-.282,-.29],[.309,-.236,-.327],
    [.317,-.231,-.381],[.325,-.265,-.431],[.325,-.417,-.431]],36,32);
  for (const z of [-.278,-.432]) {
    const x = z < -.3 ? .325 : .304, lift=z<-.3?.014:0;
    pad.rod(navy,[x,-.398+lift,z],[x,-.352+lift,z],.039,40);
    rail.rod(chrome,[x,-.358+lift,z],[x,-.346+lift,z],.035,40);
    pad.rod(rubber,[x,-.347+lift,z],[x,-.343+lift,z],.024,36);
    rail.add(new THREE.TorusGeometry(.0204,.0025,8,28),chrome,x,-.343+lift,z,PI/2);
    for(let j=0;j<6;j++){
      const a=j*PI/3, X=x+.029*Math.cos(a), Z=z+.029*Math.sin(a);
      rail.rod(chrome,[X,-.346+lift,Z],[X,-.344+lift,Z],.0041,12);
      pad.rod(navy,[X,-.344+lift,Z],[X,-.3436+lift,Z],.0021,6);
    }
  }
  const arch = [[.304,-.295,-.286],[.307,-.246,-.308],[.31,-.229,-.346],
    [.317,-.229,-.381],[.324,-.251,-.421],[.325,-.289,-.434]];
  pad.tube(rubber,.026,arch,38,28);
  const arc = new THREE.CatmullRomCurve3(arch.map(p=>new V(...p)));
  for (let i = 1; i <= 11; i++) {
    pad.rod(i === 1 || i === 11 ? coral : 0x34383d,arc.getPointAt(i/12-.008).toArray(),
      arc.getPointAt(i/12+.008).toArray(),.027,28);
  }
  for(const u of [0,1]){
    const axis=arc.getTangentAt(u),p=arc.getPointAt(u);
    rail.rod(chrome,p.toArray(),p.addScaledVector(axis,u?.005:-.005).toArray(),.025,28);
  }
  rail.bake();
  pad.bake();
  return hinge;
}

export function makeRider() {
  const group = new THREE.Group();
  group.name = 'Rider';
  const cloth = new THREE.MeshLambertMaterial({ vertexColors:true });
  const paint = new THREE.MeshPhongMaterial({ vertexColors:true, shininess:26, specular:0x2e2030 });
  const metal = new THREE.MeshPhongMaterial({ vertexColors:true, shininess:62, specular:0xe5cfae });
  finish(cloth,'textile');finish(paint,'upholstery');finish(metal,'chrome');
  const belt = parts(group,paint);
  belt.box(navy,0,-.817,-.11,.71,.124,.51,.055);
  belt.box(0x30476a,0,-.762,-.112,.629,.086,.488,.041);
  belt.box(navy,0,-.516,-.076,.63,.06,.139,.024);
  belt.box(coral,0,-.497,-.076,.54,.058,.129,.024);
  belt.box(navy,0,-.485,-.076,.134,.074,.143,.019);
  belt.rod(chrome,[0,-.453,-.076],[0,-.446,-.076],.053,24);
  belt.rod(navy,[0,-.447,-.076],[0,-.443,-.076],.047,24);
  const badge=new THREE.Shape();
  for (let i=0;i<10;i++) {
    const a=PI*i/5, r=i%2===0?.041:.02;
    badge[i?'lineTo':'moveTo'](Math.sin(a)*r,Math.cos(a)*r);
  }
  belt.add(new THREE.ExtrudeGeometry(badge,{depth:.003,bevelEnabled:false}),yellow,0,-.443,-.076,-PI/2);
  belt.bake();
  const sides = [-1,1].map(s => {
    const half = new THREE.Group();
    half.scale.x = s;
    group.add(half);
    const side = new THREE.Group();
    side.position.x=.028;
    half.add(side);
    return {s, ...leg(half,cloth), hinge:harness(side,paint,metal)};
  });

  function update({time = 0, lock = 1, weight = 0, wind = 0} = {}) {
    for (const {s, knee, shoe, hinge} of sides) {
      const rhythm = time * 2.63 + s * .94;
      const wave = Math.sin(rhythm) * .047 + Math.sin(time * 1.04 + s) * .038;
      const flutter = Math.sin(time * 14 + s) * .018 * wind;
      knee.rotation.set(.81 + wave + weight * .395 + flutter,-.106 + s*.027,0,'YXZ');
      shoe.rotation.set(-.43 + .045 * Math.sin(rhythm * .8) + weight*.08,-.064,0);
      hinge.rotation.x = (1 - lock) * 2.29;
    }
  }
  update();
  return {group,update};
}
