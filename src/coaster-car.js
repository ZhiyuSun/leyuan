import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { finish } from './finishes.js';

const V = T.Vector3, PI = Math.PI;
const black = 0x101318, rubber = 0x20252b, steel = 0x89949d, silver = 0xc9d3d8;
const red = 0xb52616, wine = 0x5e1010, amber = 0xffae24, ivory = 0xf3eee0;

// Batch each finish in the coordinate system of its joint. The player always
// sits at (0,1.54,0) in car space, facing along -Z.
function panels(group, materials) {
  const batches = new Map();
  function add(style, color, geometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    g.deleteAttribute('uv');
    if (!g.hasAttribute('color')) {
      const c = new T.Color(color);
      const colors = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i);
      g.setAttribute('color', new T.BufferAttribute(colors, 3));
    }
    g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
    if (!batches.has(style)) batches.set(style, []);
    batches.get(style).push(g);
  }
  function box(style, color, x, y, z, w, h, d, r = 0, ...angles) {
    add(style, color, r ? new RoundedBoxGeometry(w,h,d,1,r) : new T.BoxGeometry(w,h,d), x,y,z,...angles);
  }
  function rod(style, color, from, to, r, sides = 12) {
    const a = new V(...from), b = new V(...to), center = a.clone().lerp(b,.5);
    const q = new T.Quaternion().setFromUnitVectors(new V(0,1,0), b.clone().sub(a).normalize());
    add(style, color, new T.CylinderGeometry(r,r,a.distanceTo(b),sides).applyQuaternion(q), ...center);
  }
  function tube(style, color, points, r, n = 18, sides = 10) {
    const curve = new T.CatmullRomCurve3(points.map(p => new V(...p)));
    add(style, color, new T.TubeGeometry(curve,n,r,sides));
  }
  function bake() {
    for (const [style, pieces] of batches) {
      const mesh = new T.Mesh(mergeGeometries(pieces), materials[style]);
      mesh.name = group.name + ' ' + style;
      group.add(mesh);
    }
  }
  return { add, box, rod, tube, bake };
}

// Elliptical sections [x, y, z, half-width, half-height, colour], ordered
// back along +Z or upwards along +Y. Fractional powers flatten the flanks.
function shell(rows, vertical = false, power = .8, n = 20) {
  const pos = [], indices = [], rgb = [];
  const edge = t => Math.sign(t) * Math.abs(t) ** power;
  rows.forEach(([x,y,z,w,h,tint], j) => {
    const c = new T.Color(tint);
    for (let i = 0; i < n; ++i) {
      const a = 2 * PI * i / n, d = h * edge(Math.sin(a));
      pos.push(x + w * edge(Math.cos(a)), y + (vertical ? 0 : d), z + (vertical ? -d : 0));
      rgb.push(c.r,c.g,c.b);
      if (!j) continue;
      const k = (j-1)*n, l = k+i, r = k+(i+1)%n;
      indices.push(l,r,l+n, r,r+n,l+n);
    }
  });
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(pos,3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(rgb,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function nose(p) {
  // The two painted stripes follow the changing curvature of the fairing.
  // Sample their boundaries directly to keep the edges crisp at grazing angles.
  const shape = [
    [-1.30,.57,.56,.002],[-1.286,.593,.63,.067],[-1.252,.628,.676,.108],
    [-1.204,.637,.71,.137],[-1.15,.628,.742,.16],[-1.10,.587,.76,.198],
    [-1.06,.546,.774,.214],[-1.014,.504,.784,.21],[-.972,.461,.788,.188],
    [-.937,.427,.79,.135],[-.921,.406,.792,.07],[-.916,.39,.79,.002]
  ];
  const cross = [.0,.11,.22,.32,.38,.4,.45,.47,.55,.68,.76,.86,.915,.96,.984,.998,1];
  const pos = [], rgb = [], indices = [];
  const u = [...cross.slice(1).reverse().map(x => -x), ...cross];
  const point = ([z,y,w,h], x, top) => [
    w*x, y + (top ? 1 : -1)*h*Math.max(0,1-Math.abs(x)**3.7)**.38, z + x*x*.046
  ];
  for (const top of [true,false]) {
    const offset = pos.length/3;
    shape.forEach((row,j) => {
      for (let i = 0; i < u.length; i++) {
        const x = u[i];
        pos.push(...point(row,x,top));
        const c = new T.Color(top ? (j<8 ? red : j<9 ? 0x932018 : wine) : wine);
        rgb.push(c.r,c.g,c.b);
        if (!i || !j) continue;
        const b = offset + u.length*j + i, a = b-u.length;
        if (top) indices.push(a-1,b-1,b,a-1,b,a);
        else indices.push(a-1,b,b-1,a-1,a,b);
      }
    });
  }
  const geom = new T.BufferGeometry();
  geom.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geom.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  p.add('paint',null,geom);
  for (const s of [-1,1]) {
    for (const [from,to,tint] of [[.4,.45,ivory],[.47,.48,amber]]) {
      const band = [], faces = [];
      shape.slice(0,10).forEach((row,j) => {
        for (const x of [from,to]) {
          const [a,b,c] = point(row,x*s,true);
          band.push(a,b+.0012,c);
        }
        const i = j*2;
        if (j) faces.push(...(s>0 ? [i-2,i,i+1,i-2,i+1,i-1] : [i-2,i+1,i,i-2,i-1,i+1]));
      });
      const ribbon = new T.BufferGeometry();
      ribbon.setAttribute('position',new T.Float32BufferAttribute(band,3));
      ribbon.setIndex(faces);
      ribbon.computeVertexNormals();
      p.add('paint',tint,ribbon);
    }
    // Shaped external fenders and a rubber gasket along the cockpit lip.
    p.add('paint',null,shell([
      [.54*s,.552,-1.253,.002,.01,wine],[.605*s,.589,-1.21,.08,.12,red],
      [.644*s,.605,-1.1,.105,.175,red],[.661*s,.598,-.88,.122,.188,red],
      [.679*s,.582,-.65,.127,.204,red],[.688*s,.574,-.36,.127,.25,red],
      [.686*s,.573,-.15,.134,.278,red],[.681*s,.571,.2,.128,.295,red],
      [.625*s,.565,.45,.102,.236,wine],[.616*s,.557,.536,.01,.015,wine]
    ],false,.63));
    p.tube('pad',black,[[.54*s,.72,-1.07],[.56*s,.731,-.947],[.562*s,.738,-.81],
      [.568*s,.761,-.55],[.565*s,.822,-.04],[.565*s,.82,.34]],.012);
    p.tube('metal',steel,[[.553*s,.734,-1.05],[.567*s,.75,-.88],[.575*s,.752,-.68],
      [.586*s,.797,-.34],[.58*s,.845,.13]],.004);
    // Recessed louvres on either side of the plate.
    p.box('pad',wine,.454*s,.709,-1.018,.168,.089,.04,.018,-.84,0,-s*.1);
    p.box('pad',black,.454*s,.718,-1.01,.152,.076,.024,.01,-.84,0,-s*.1);
    for (let k=0; k<4; k++) {
      p.box('metal',0x28313b,.454*s,.715+.01*k,-.983-.011*k,.137,.006,.012,.002,-.52,0,-s*.1);
    }
  }
}

function badge(parent, materials) {
  // Raised metal type on a recessed plaque, drawn in physical units so the
  // logo remains sharp at arbitrary render resolutions without a font asset.
  const plate = new T.Group();
  plate.name = 'TIDAL / 01';
  plate.position.set(0,.751,-1.032);
  plate.rotation.x = -.84;
  parent.add(plate);
  const p = panels(plate,materials);
  p.box('pad',black,0,0,-.012,.456,.118,.052,.025);
  p.box('metal',steel,0,0,.011,.435,.097,.014,.007);
  p.box('pad',0x151a20,0,0,.018,.427,.089,.008,.004);
  for (const s of [-1,1]) {
    p.rod('metal',silver,[s*.195,0,.022],[s*.195,0,.024],.007,16);
    p.rod('pad',black,[s*.195,0,.024],[s*.195,0,.0245],.003,6);
    p.box('lamp',0xffffff,.237*s,.006,-.007,.013,.052,.012,.005);
    p.box('pad',rubber,.237*s,.006,-.026,.025,.067,.032,.012);
  }
  function stroke(x0,y0,x1,y1,c=ivory,w=.006) {
    p.box('type',c,(x0+x1)*.5,(y0+y1)*.5,.023,Math.hypot(x1-x0,y1-y0)+.001,w,.0015,
      0,0,0,Math.atan2(y1-y0,x1-x0));
  }
  const glyphs = {
    T:[[0,1,1,1],[.5,1,.5,0]],
    I:[[0,1,0,0]],
    D:[[0,0,0,1],[0,1,.71,1],[.71,1,1,.77],[1,.77,1,.23],[1,.23,.71,0],[.71,0,0,0]],
    A:[[0,0,.47,1],[.5,1,1,0],[.19,.34,.8,.34]],
    L:[[0,1,0,0],[0,0,1,0]],
    0:[[.2,1,.8,1],[.8,1,1,.8],[1,.8,1,.2],[1,.2,.8,0],[.8,0,.2,0],
      [.2,0,0,.2],[0,.2,0,.8],[0,.8,.2,1]],
    1:[[0,.8,.36,1],[.36,1,.36,0]]
  };
  for (const [letter,x] of [['T',-.119],['I',-.081],['D',-.065],['A',-.029],
    ['L',.012],['0',.089],['1',.13]]) {
    for (const [a,b,c,d] of glyphs[letter]) {
      stroke(x+.027*a+.005*b,.032*(b-.5),x+.027*c+.005*d,.032*(d-.5));
    }
  }
  stroke(.059,-.019,.075,.019,amber,.004);
  for (let i=0; i<3; i++) {
    const y = -.012+i*.012;
    p.tube('type',amber,[[-.17,y-.003,.023],[-.157,y+.004,.023],[-.145,y,.023],[-.133,y+.005,.023]],.003,10,6);
  }
  p.bake();
}

function chassis(p) {
  p.box('pad',black,0,.252,-.343,1.506,.137,1.823,.06);
  p.box('pad',rubber,0,.321,-.53,1.12,.012,.825);
  for (let i=-6;i<=6;i++) p.box('metal',0x50545a,.077*i,.328,-.558,.014,.005,.716);
  p.box('paint',wine,0,.552,.068,.86,.464,.79,.112);
  p.box('pad',black,0,.711,-.018,.733,.152,.707,.068);
  p.box('pad',rubber,0,1.177,.272,.633,1.042,.173,.077,-.108);
  for (const s of [-1,1]) {
    p.box('pad',rubber,s*.352,.76,.006,.163,.232,.672,.069);
    p.box('paint',red,s*.317,1.195,.214,.141,.994,.199,.065,-.141);
    p.rod('metal',steel,[s*.247,1.32,.15],[s*.428,1.32,.15],.082,24);
    p.rod('metal',silver,[s*.425,1.32,.15],[s*.443,1.32,.15],.057,8);
    p.rod('pad',black,[s*.443,1.32,.15],[s*.446,1.32,.15],.025,6);
    p.tube('paint',wine,[[s*.42,.59,-.333],[s*.43,.91,.05],[s*.399,1.32,.15]],.047);
    // Reinforcing sill with domed bolts down each side.
    p.box('pad',black,s*.571,.49,-.337,.111,.351,1.255,.046);
    for (const z of [-.8,-.63,-.46,-.29,-.12,.05]) {
      p.rod('metal',steel,[s*.522,.617,z],[s*.51,.617,z],.014,12);
      p.rod('pad',black,[s*.51,.617,z],[s*.509,.617,z],.006,6);
    }
    // The running wheels sit on the 76 mm radius steel tubes.
    for (const z of [-.815,.282]) {
      p.rod('pad',black,[s*.531,.16,z],[s*.629,.16,z],.084,20);
      p.rod('metal',steel,[s*.515,.16,z],[s*.645,.16,z],.045,12);
      p.box('metal',0x373e46,s*.668,.179,z,.041,.114,.142,.012);
      p.rod('metal',silver,[s*.686,.16,z],[s*.698,.16,z],.027,6);
    }
  }
}

function rider(p) {
  p.add('cloth',null,shell([
    [0,.748,.036,.161,.121,black],[0,.877,.038,.186,.147,0x17202a],
    [0,1.006,.047,.155,.125,0x223042],[0,1.118,.059,.165,.138,0x283747],
    [0,1.245,.076,.21,.152,0x253241],[0,1.315,.075,.204,.135,0x303d48],
    [0,1.358,.085,.133,.09,black],[0,1.37,.09,.001,.001,black]
  ],true));
  p.box('cloth',black,0,1.09,-.082,.018,.26,.011,.005,-.02);
  p.box('cloth',steel,0,1.09,-.088,.004,.25,.003);
  p.box('cloth',black,0,.983,-.129,.405,.03,.073,.012,.26);
  p.box('cloth',steel,0,1.008,-.116,.113,.035,.085,.012,.26);
  p.box('cloth',black,0,1.025,-.11,.102,.013,.076,.006,.26);
  p.box('cloth',red,0,1.033,-.109,.068,.012,.047,.005,.26);
  for (let k=-1;k<=1;k++) p.box('cloth',wine,0,1.039-k*.002,-.108+k*.009,.047,.002,.003,0,.26);
  for (const s of [-1,1]) {
    // Seat belts and a two-tone woven edge on the shoulder webbing.
    p.box('cloth',black,.104*s,1.154,-.07,.058,.445,.026,.012,-.084,0,-s*.222);
    p.box('cloth',0xb39354,.124*s,1.157,-.084,.003,.416,.002,0,-.084,0,-s*.222);
    p.box('cloth',steel,.081*s,1.034,-.102,.063,.033,.016,.005,-.084,0,-s*.222);
    const denim = 0x314761, fold = 0x19283a, worn = 0x485d76;
    const leg = (rows, vertical) => p.add('cloth',null,shell(rows.map(
      ([x,y,z,w,h,c]) => [x*s,y,z,w,h,c]),vertical));
    leg([
      [.188,.939,-.602,.009,.009,denim],[.188,.94,-.593,.045,.048,denim],
      [.186,.947,-.567,.072,.076,worn],[.184,.949,-.53,.083,.089,worn],
      [.181,.944,-.497,.086,.096,worn],[.178,.938,-.464,.086,.095,denim],
      [.175,.932,-.448,.085,.089,fold],[.173,.929,-.434,.088,.094,denim],
      [.164,.907,-.357,.092,.099,denim],[.154,.892,-.3,.099,.105,denim],
      [.15,.883,-.269,.1,.102,fold],[.149,.886,-.252,.101,.111,denim],
      [.144,.863,-.203,.106,.115,denim],[.126,.849,-.089,.113,.123,fold],
      [.115,.84,.051,.112,.11,fold],[.111,.828,.127,.077,.063,black]
    ],false);
    leg([
      [.223,.454,-.669,.067,.06,fold],[.223,.472,-.666,.072,.075,denim],
      [.222,.491,-.657,.069,.073,fold],[.221,.507,-.65,.078,.075,denim],
      [.216,.547,-.64,.068,.067,fold],[.209,.622,-.613,.074,.074,denim],
      [.208,.7,-.59,.081,.082,denim],[.2,.792,-.557,.083,.079,denim],
      [.199,.831,-.546,.08,.079,fold],[.194,.858,-.536,.081,.084,denim],
      [.186,.916,-.527,.082,.076,denim],[.186,.951,-.527,.076,.064,denim]
    ],true);
    const seam = [[.234,.918,-.12],[.231,.947,-.284],[.248,.984,-.43],
      [.253,1.004,-.531],[.247,.969,-.583],[.248,.897,-.595]];
    p.tube('cloth',fold,seam.map(([x,y,z])=>[x*s,y,z]),.0031);
    p.tube('cloth',0x967f60,seam.map(([x,y,z])=>[x*s,y+.0025,z]),.001);
    p.box('cloth',0xd4cbbc,.223*s,.348,-.728,.151,.039,.319,.018);
    p.box('cloth',black,.223*s,.39,-.725,.149,.075,.301,.036);
    p.box('cloth',0xc9bda7,.223*s,.383,-.835,.145,.052,.096,.024);
    p.box('cloth',rubber,.223*s,.438,-.679,.147,.091,.171,.044);
    for(let j=0;j<4;j++) p.rod('cloth',ivory,
      [s*.19,.471-j*.013,-.72-j*.02],[s*.256,.47-j*.013,-.727-j*.02],.0035,8);
  }
}

function harness(p) {
  for (const s of [-1,1]) {
    const side = pts => pts.map(([x,y,z]) => [s*x,y,z]);
    const loop = [[.322,1.32,.15],[.315,1.405,.092],[.277,1.431,-.008],
      [.247,1.378,-.119],[.234,1.266,-.192],[.259,1.152,-.228],[.298,1.054,-.282],
      [.323,1.031,-.373],[.337,1.043,-.504]];
    p.tube('pad',rubber,side(loop),.064,36,16);
    p.tube('pad',black,side(loop.map(([x,y,z]) => [x-.043,y+.045,z-.013])),.006,32,8);
    p.tube('paint',red,side(loop.map(([x,y,z]) => [x+.031,y+.054,z-.011])),.007,32,8);
    const welt = new T.CatmullRomCurve3(side([[.188,1.343,-.143],[.174,1.27,-.18],
      [.195,1.15,-.222],[.235,1.06,-.279],[.26,1.035,-.368],[.276,1.048,-.5]])
      .map(v=>new V(...v)));
    p.add('pad',black,new T.TubeGeometry(welt,32,.004,8));
    for (let j=0;j<45;j++) {
      const a=welt.getPointAt(j/45), b=welt.getPointAt((j+.64)/45);
      a.x-=s*.0035; b.x-=s*.0035;
      p.rod('pad',0x99734b,a.toArray(),b.toArray(),.0011,5);
    }
    // Bent handle with a continuous steel core and a knurled sleeve.
    const grip = [[.304,1.063,-.308],[.308,1.136,-.337],[.315,1.21,-.378],
      [.324,1.241,-.416],[.34,1.251,-.494],[.35,1.23,-.542],[.354,1.182,-.558],
      [.347,1.067,-.536],[.338,1.029,-.498]];
    p.tube('chrome',silver,side(grip),.019,30,14);
    const handle = t => [s*(.318+t*.033),1.23+.023*Math.sin(PI*t),-.389-.15*t];
    const segment = (style,c,a,b,width) => p.tube(style,c,
      [handle(a),handle(.5*(a+b)),handle(b)],width,Math.max(2,Math.ceil(16*(b-a))),16);
    segment('pad',black,0,1,.026);
    for (const t of [.03,.97]) {
      segment('metal',silver,t-.023,t+.023,.028);
      segment('paint',amber,t-.011,t+.011,.0286);
    }
    for(let i=0;i<=8;i++) segment('pad',rubber,.111+i*.095,.127+i*.095,.0272);
    for(const [x,y,z] of [[.304,1.118,-.332],[.344,1.083,-.527]]) {
      const bolt = (style,c,h,r,dy,sides=16) =>
        p.rod(style,c,[s*x,y+dy,z],[s*x,y+dy+h,z],r,sides);
      bolt('pad',black,.019,.042,-.015);
      bolt('metal',steel,.012,.037,.003);
      bolt('chrome',silver,.004,.027,.015);
      // Weld bead at the foot of each tube and four countersunk bolts.
      p.add('metal',steel,new T.TorusGeometry(.021,.0026,6,24),s*x,y+.019,z,PI/2);
      for (let i=0;i<4;i++) {
        const a=i*PI/2+PI/4, px=s*x+.031*Math.cos(a), pz=z+.031*Math.sin(a);
        p.rod('metal',silver,[px,y+.015,pz],[px,y+.018,pz],.004,8);
        p.rod('pad',black,[px,y+.018,pz],[px,y+.019,pz],.002,6);
      }
    }
    p.box('paint',amber,s*.269,1.132,-.287,.065,.049,.009,.004,-.46,0,-s*.4);
    for(const y of [1.123,1.136]) {
      p.box('pad',black,s*.269,y,-.292,.037,.005,.005,0,-.46,0,-s*.4);
    }
  }
}

export function makeFrontCar() {
  const group = new T.Group();
  group.name = 'Tidal front car';
  const phong = (style, shine, specular) =>
    finish(new T.MeshPhongMaterial({vertexColors:true,shininess:shine,specular}),style);
  const materials = {
    paint:phong('enamel',92,0x898888),
    pad:phong('upholstery',28,0x292d31),
    chrome:phong('chrome',104,0xb9b9b9),
    metal:phong('steel',46,0x767676),
    cloth:finish(new T.MeshLambertMaterial({vertexColors:true}),'textile'),
    type:new T.MeshLambertMaterial({vertexColors:true}),
    lamp:new T.MeshBasicMaterial({color:amber})
  };
  const frame = panels(group,materials);
  nose(frame);
  chassis(frame);
  frame.bake();
  badge(group,materials);

  const body = new T.Group();
  body.name = 'Rider';
  group.add(body);
  const clothes = panels(body,materials);
  rider(clothes);
  clothes.bake();

  const hinge = new T.Group(), restraint = new T.Group();
  hinge.position.set(0,1.32,.15);
  restraint.name = 'Restraint';
  restraint.position.copy(hinge.position).negate();
  group.add(hinge);
  hinge.add(restraint);
  const bars = panels(restraint,materials);
  harness(bars);
  bars.bake();

  function update({time=0, lock=0, speed=0, load=1, comfort=false} = {}) {
    const latch = T.MathUtils.clamp(lock,0,1);
    hinge.rotation.x = (1-latch)*1.96;
    materials.lamp.color.setHex(latch>.995 ? 0x6ff1bc : amber);
    const response = comfort ? .22 : 1;
    const pressure = T.MathUtils.clamp(load-1,-1.5,3);
    const rumble = Math.min(1,speed/45)*(Math.sin(time*42)+.4*Math.sin(time*63));
    body.position.y = response*(.002*Math.sin(time*2.3)-.004*pressure+.0016*rumble);
    body.rotation.x = response*(.005*pressure+.002*rumble);
  }
  update();
  return {group,update};
}
