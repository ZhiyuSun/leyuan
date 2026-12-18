import * as THREE from 'three';

const TAU = Math.PI * 2;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const up = V(0, 1, 0);

const ivory = 0xfff4e6, red = 0xb73826, cherry = 0x7f2318, gold = 0xf59d2b;
const beam = 0x45545e, rim = 0xffd571, bulb = 0xfff6bf, ocean = 0x166f97;
const colors = [0xd74b32, 0xe1d5bd, 0x3a5b65, 0xd9bc81, 0xd75838];

// Batch static parts by lighting, baking their local transforms and paint into
// indexed vertex buffers. Shared prototype meshes stay off the scene graph.
const box = new THREE.BoxGeometry();
const jewel = new THREE.OctahedronGeometry();
const rounded = new THREE.SphereGeometry(1, 8, 6);
const rods = new Map();
function rodShape(sides, open, ratio) {
  const key = sides + ':' + open + ':' + ratio;
  if (!rods.has(key)) rods.set(key, new THREE.CylinderGeometry(ratio, 1, 1, sides, 1, open));
  return rods.get(key);
}

class Parts {
  positions = [];
  normals = [];
  rgb = [];
  indices = [];
  add(geometry, color, position, scale, rotation) {
    const vertex = new THREE.Vector3(), normal = new THREE.Vector3();
    const {position: p, normal: n} = geometry.attributes;
    const base = this.positions.length / 3;
    const paint = new THREE.Color(color);
    for (let i = 0; i < p.count; i++) {
      vertex.fromBufferAttribute(p, i).multiply(scale);
      normal.fromBufferAttribute(n, i).divide(scale).normalize();
      if (rotation) {
        vertex.applyQuaternion(rotation);
        normal.applyQuaternion(rotation);
      }
      vertex.add(position);
      this.positions.push(vertex.x, vertex.y, vertex.z);
      this.normals.push(normal.x, normal.y, normal.z);
      this.rgb.push(paint.r, paint.g, paint.b);
    }
    if (geometry.index) {
      for (const i of geometry.index.array) this.indices.push(base + i);
    } else {
      for (let i = 0; i < p.count; i++) this.indices.push(base + i);
    }
  }
  block(c, x, y, z, w, h, d) {
    this.add(box, c, V(x, y, z), V(w, h, d));
  }
  rod(c, a, b, r, sides = 6, cap = false, ratio = 1) {
    const axis = b.clone().sub(a);
    const q = new THREE.Quaternion().setFromUnitVectors(up, axis.clone().normalize());
    this.add(rodShape(sides, !cap, ratio), c, a.clone().lerp(b, 0.5), V(r, axis.length(), r), q);
  }
  light(c, center, radius) {
    this.add(jewel, c, center, V(radius, radius, radius));
  }
  insert(group, lit = false, count = 0) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.rgb, 3));
    geo.setIndex(this.indices);
    const material = lit
      ? new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })
      : new THREE.MeshLambertMaterial({ vertexColors: true });
    const result = count ? new THREE.InstancedMesh(geo, material, count) : new THREE.Mesh(geo, material);
    result.castShadow = !lit;
    result.receiveShadow = !lit;
    if (count) {
      result.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      result.frustumCulled = false;
    }
    group.add(result);
    return result;
  }
}

function wheelBase(group) {
  const steel = new Parts(), trim = new Parts();
  steel.block(beam, 0, 0.53, 0, 19.8, 1.06, 11.6);
  steel.block(ivory, 0, 1.08, 0, 20.2, 0.23, 12);
  steel.block(red, 0, 0.8, 0, 20, 0.18, 11.85);
  for (let i = 0; i < 6; i++) {
    steel.block(0xffd4ad, 0, 1.01 - i * .18, 6.12 + i * .31, 5.6, .18, .32);
  }
  for (const s of [-1, 1]) {
    for (const d of [-1, 1]) {
      const p = V(7.8 * s, 1, 4.6 * d), hub = V(0, 23, 2.5 * d);
      steel.block(cherry, p.x, 1.9, p.z, 2.2, 2.2, 2.2);
      steel.block(gold, p.x, 2.78, p.z, 2.27, .3, 2.27);
      steel.rod(ivory, p, hub, .81, 10, false, .60);
      const glow = V(.22 * s, 0, d * .53);
      trim.rod(rim, p.clone().add(glow), hub.clone().add(glow), .121);
      for (const level of [.2, .44, .68, .85]) {
        const q = p.clone().lerp(hub, level);
        const h = hub.clone().sub(p).normalize().multiplyScalar(.22);
        steel.rod(red, q.clone().sub(h), q.clone().add(h), .85 * (1 - .37 * level), 10, true);
      }
    }
    steel.rod(ivory, V(-6.1, 6.15, s * 4.1), V(6.1, 6.15, s * 4.1), .36);
    for (let i = 0; i < 7; i++) {
      steel.block(beam, s * (3.1 + i), 1.81, 5.69, .09, 1.23, .09);
    }
    for (const y of [1.66, 2.42]) {
      steel.block(red, 6.1 * s, y, 5.69, 6.1, .12, .13);
    }
  }
  steel.rod(ocean, V(0, 23, -3.25), V(0, 23, 3.25), 1.7, 32, true);
  steel.insert(group);
  trim.insert(group, true);
}

function marquee(rotor) {
  const paint = new Parts(), lights = new Parts();
  for (const side of [-1, 1]) {
    const axial = (z) => V(0, 0, z * side);
    paint.rod(cherry, axial(2.9), axial(3.55), 3.22, 40, true);
    lights.rod(rim, axial(3.55), axial(3.68), 3.08, 40, true);
    paint.rod(red, axial(3.68), axial(3.76), 2.82, 40, true);
    paint.rod(ocean, axial(3.76), axial(3.80), 2.32, 40, true);
    paint.rod(beam,axial(3.8),axial(3.97),2.1,40,true);
    paint.rod(ivory,axial(3.97),axial(4.12),1.62,40,true);
    paint.rod(cherry,axial(4.12),axial(4.24),1.21,40,true);
    paint.rod(beam,axial(4.24),axial(4.39),.56,24,true);
    for(let j=0;j<16;j++){
      const a=j*TAU/16;
      const flange=z=>V(1.39*Math.sin(a),1.39*Math.cos(a),z*side);
      paint.rod(beam,flange(4.12),flange(4.24),.103,6,true);
    }
    for (let i = 0; i < 30; i++) {
      const a = TAU * i / 30;
      lights.light(bulb, V(2.59 * Math.sin(a), 2.59 * Math.cos(a), side * 3.79), .137);
    }
  }
  paint.insert(rotor);
  lights.insert(rotor, true);
}

function rotatingRim(rotor, cabins) {
  const metal = new Parts(), bulbs = new Parts();
  const pos = (n, r, z) => V(r * Math.cos(n * TAU / cabins), r * Math.sin(n * TAU / cabins), z);
  for (let i = 0; i < cabins; i++) {
    metal.rod(red, pos(i, 18.7, -1.97), pos(i, 18.7, 1.97), .191, 8, true);
    metal.rod(ivory, pos(i, 17.15, -1.61), pos(i, 17.15, 1.61), .122);
    for (const side of [-1, 1]) {
      const z = 1.6 * side;
      metal.rod(ivory, pos(i, 1.25, z), pos(i, 18.68, z), .123);
      metal.rod(0xffca95, pos(i + 4, 1.5, z), pos(i + .5, 17.1, z), .055, 4);
      metal.rod(0xffca95, pos(i - 3, 1.5, z), pos(i + .5, 17.1, z), .055, 4);
      metal.rod(red, pos(i, 18.68, z), pos(i + .5, 17.1, z), .119);
      metal.rod(red, pos(i + .5, 17.1, z), pos(i + 1, 18.68, z), .119);
      for (let j = 0; j < 4; j++) {
        const k = i + j / 4;
        metal.rod(ivory, pos(k, 18.68, z), pos(k + .25, 18.68, z), .235, 8);
        metal.rod(0xfa5145, pos(k, 17.1, z), pos(k + .25, 17.1, z), .165, 6);
        bulbs.rod(rim, pos(k, 17.1, z * 1.102), pos(k + .25, 17.1, z * 1.102), .073);
        bulbs.light(bulb, pos(k, 18.68, z * 1.153), .205);
        bulbs.light(0xffd873, pos(k + .125, 18.68, z * 1.153), .15);
      }
      bulbs.rod(i % 2 ? 0xffdb5f : bulb, pos(i, 4.1, z * 1.071), pos(i, 16.9, z * 1.071), .051);
      bulbs.light(bulb, pos(i, 18.68, z * 1.242), .33);
    }
  }
  metal.insert(rotor);
  bulbs.insert(rotor, true);
}

function gondolas(group, count) {
  const body = new Parts(), glass = new Parts(), lights = new Parts();
  const at = (y) => V(0, y, 0);
  body.rod(0xffffff, at(-2.97), at(-2.24), .84, 10, true, 1.35);
  body.rod(0xffffff, at(-1.19), at(-.83), 1.26, 10, true, .59);
  body.rod(0xffffff, at(-2.27), at(-2.08), 1.18, 10, true);
  glass.rod(0x214170, at(-2.1), at(-1.19), 1.065, 10);
  glass.rod(0x4499c9, at(-1.56), at(-1.24), 1.072, 10);
  glass.rod(ivory, at(-1.25), at(-1.14), 1.26, 10, true);
  glass.rod(beam, at(-3.04), at(-2.95), .79, 10, true);
  lights.rod(bulb, at(-2.35), at(-2.23), 1.15, 10);
  for (let i = 0; i < 10; i++) {
    const a = i * TAU / 10;
    const x = 1.06 * Math.sin(a), z = 1.06 * Math.cos(a);
    glass.rod(ivory, V(x, -2.08, z), V(x, -1.21, z), .049, 4);
  }
  for (const s of [-1, 1]) {
    glass.rod(beam, V(.52 * s, -.96, .05), V(0, 0, .05), .08);
  }
  const pods = body.insert(group, false, count);
  for (let i = 0; i < count; i++) pods.setColorAt(i, new THREE.Color(colors[i % colors.length]));
  return [pods, glass.insert(group, false, count), lights.insert(group, true, count)];
}

export function makeWheel() {
  const group = new THREE.Group(), rotor = new THREE.Group();
  group.add(rotor);
  rotor.position.y = 23;
  const count = 20;
  wheelBase(group);
  rotatingRim(rotor, count);
  marquee(rotor);
  const cars = gondolas(group, count);
  const matrix = new THREE.Matrix4();
  function update(seconds) {
    rotor.rotation.z = seconds * TAU / 94;
    for (let i = 0; i < count; i++) {
      const a = rotor.rotation.z + TAU * i / count;
      matrix.makeTranslation(18.7 * Math.cos(a), 23 + 18.7 * Math.sin(a), 0);
      for (const mesh of cars) mesh.setMatrixAt(i, matrix);
    }
    for (const mesh of cars) mesh.instanceMatrix.needsUpdate = true;
  }
  update(0);
  return {group, update};
}

// Outside the ride, the same train runs along the full circuit. On board,
// the detailed first row replaces the leading car of this exterior model.
export function makeTrain(route) {
  const group = new THREE.Group();
  const body = new Parts();
  body.block(0x943726, 0, .51, 0, 1.64, .59, 1.64);
  body.block(cherry, 0, .62, 0, 1.69, .21, 1.67);
  body.block(0xc33821, .62, .95, 0, .4, .33, 1.64);
  for (const d of [-1, 1]) {
    body.block(beam, -.22, 1.11, d * .46, .35, .91, .73);
    body.block(d > 0 ? 0x1fb5da : 0xfb6e55, .14, 1.21, d * .46, .38, .66, .56);
    body.add(rounded, 0xffb788, V(.14, 1.69, d * .46), V(.22, .23, .22));
    body.add(rounded, 0x422545, V(.104, 1.83, d * .46), V(.237, .146, .239));
    body.rod(0xffb788, V(.14, 1.36, d * .68), V(.28, 1.94, d * .99), .07, 6, true);
    body.rod(ivory, V(.35, 1.28, d * .14), V(.35, 1.28, d * .78), .067);
    body.block(beam, 0, .19, d * .58, 1.18, .25, .26);
  }
  const cars = body.insert(group, false, 6), matrix = new THREE.Matrix4();
  cars.castShadow = false;
  function update(distance, aboard) {
    cars.count = aboard ? 5 : 6;
    for (let i = 0; i < cars.count; i++) {
      const f = route.at(distance - 2.25 * (i + Number(aboard)));
      matrix.makeBasis(f.tangent, f.normal, f.side).setPosition(f.point);
      cars.setMatrixAt(i, matrix);
    }
    cars.instanceMatrix.needsUpdate = true;
  }
  return {group,update};
}
