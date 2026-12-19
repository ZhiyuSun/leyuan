import * as THREE from 'three';

const TAU = Math.PI * 2;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const up = V(0, 1, 0);

const ivory = 0xfff4e6, cherry = 0x7f2318;
const beam = 0x45545e, rim = 0xffd571, bulb = 0xfff6bf, ocean = 0x166f97;
const colors = [0xd74b32, 0xe1d5bd, 0x3a5b65, 0xd9bc81, 0xd75838];
export const WHEEL={x:-224,z:-251,hub:124.3,radius:120,count:40,deck:-9.5};
export const cabinOutline=[[-1.95,-1.6],[1.95,-1.6],[2.36,-.48],[2.36,1.07],[1.45,1.72],[-1.45,1.72],[-2.36,1.07],[-2.36,-.48]];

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

function wheelBase(group){
  const {hub,deck}=WHEEL;
  const steel=new Parts(),lights=new Parts();
  // A forked mast on the landward side leaves the two vertical paths clear.
  // Only the axle crosses the wheel, with all cabins on the seaward face.
  for(const s of [-1,1]){
    const base=V(s*36,-3.5,14),top=V(0,hub,7);
    steel.rod(beam,base,V(base.x,.6,14),7.6,22,true);
    steel.rod(ivory,V(base.x,.6,14),V(base.x,3.5,14),7.1,22,true,.74);
    lights.rod(rim,V(base.x,2.66,14),V(base.x,3,14),6.19,22,true);
    steel.rod(ivory,base,top,3.64,16,false,.39);
    lights.rod(bulb,base.clone().add(V(0,0,3.71)),top.clone().add(V(0,0,1.55)),.246);
    const stay=V(s*49,-3.5,14);
    steel.rod(beam,stay,V(stay.x,1.8,14),3.5,16,true);
    steel.rod(0xb99070,stay,top,1.26,10,false,.61);
    for(const f of [.21,.37,.53,.68,.8]){
      steel.rod(ivory,base.clone().lerp(top,f),stay.clone().lerp(top,f+.1),.58);
    }
  }
  steel.rod(ocean,V(0,hub,-4.2),V(0,hub,11.2),4.71,32,true);
  // A boardwalk on piles reaches the western seafront, behind the rim.
  steel.block(beam,0,-1.82,deck+4,23,5.78,13);
  steel.block(ivory,0,1.08,deck+4,23.4,.23,13.4);
  lights.block(rim,0,.83,deck-2.56,23,.12,.2);
  const first=deck+10.61,last=48,mid=(first+last)/2,len=last-first;
  steel.block(0x676567,0,.17,mid,8.34,1.65,len);
  for(let i=0;i<92;i++)steel.block(i%2?0xc29d74:0xb89a79,0,1.069,first+(i+.5)*len/92,8,.176,len/92-.007);
  for(const s of [-1,1]){
    for(let i=0;i<=22;i++){
      const x=s*3.93,z=first+i*len/22;
      steel.block(beam,x,1.62,z,.101,1.34,.101);
      if(i%4===0){
        steel.rod(beam,V(x,-3.8,z),V(x,1,z),.41,9);
        steel.rod(ocean,V(x,1,z),V(x,3.1,z),.124,8);
        lights.light(bulb,V(x,3.35,z),.33);
      }
    }
    for(const y of [1.62,2.19])steel.block(beam,s*3.93,y,mid,.115,.073,len);
    lights.block(bulb,s*3.93,2.26,mid,.125,.047,len);
  }
  steel.insert(group);
  lights.insert(group,true);
}

function rotatingRim(rotor,cabins){
  const metal=new Parts(),lights=new Parts();
  const pos=(n,r,z)=>V(r*Math.cos(n*TAU/cabins),r*Math.sin(n*TAU/cabins),z);
  const outer=WHEEL.radius,inner=outer-5.21;
  for(let i=0;i<cabins;i++){
    // A bearing projects past the truss. All cables, including the crossing
    // tension stays, end behind the back window of each capsule.
    metal.rod(beam,pos(i,outer,WHEEL.deck-1),pos(i,outer,2.73),.47,10,true);
    metal.rod(ivory,pos(i,outer-4,0),pos(i,outer,WHEEL.deck+1.25),.28);
    metal.rod(0xe7b896,pos(i,inner,0),pos(i,outer,0),.25);
    for(const side of [-1,1]){
      const z=side*2.15;
      for(const sign of [-1,1]){
        metal.rod(ivory,pos(i,outer,z),pos(i+.5*sign,inner,0),.216);
        metal.rod(0xffd8a8,pos(i+sign*2.5,4.6,side*3.2),pos(i+.5,inner,0),.097,4);
      }
      for(let j=0;j<3;j++){
        const k=i+j/3;
        metal.rod(ivory,pos(k,outer,z),pos(k+1/3,outer,z),.39,8);
        lights.rod(side===1?0xffb991:bulb,pos(k,outer,z*1.19),pos(k+1/3,outer,z*1.19),.25);
        lights.light(j===0?0xffbcbf:bulb,pos(k,outer,z*1.33),j===0?.95:.59);
      }
      const axial=z=>V(0,0,z*side);
      if(i===0){
        metal.rod(beam,axial(3),axial(4.8),6.56,40,true);
        lights.rod(rim,axial(4.8),axial(5.08),6.2,40,true);
        metal.rod(ocean,axial(5.08),axial(5.2),5.76,40,true);
        lights.rod(bulb,axial(5.2),axial(5.38),2,32,true);
      }
      lights.rod(bulb,pos(i,5.25,side*5.29),pos(i+1,5.25,side*5.29),.131);
    }
    for(let j=0;j<3;j++){
      const k=i+j/3;
      metal.rod(0xcf956f,pos(k,inner,0),pos(k+1/3,inner,0),.46);
      lights.rod(rim,pos(k,inner-.46,0),pos(k+1/3,inner-.46,0),.25);
    }
    if(i%2===0)lights.rod(0xffd8a8,pos(i+.5,6,0),pos(i+.5,inner,0),.103,5);
  }
  metal.insert(rotor);lights.insert(rotor,true);
}

function gondolas(group, count) {
  const body=new Parts(),trim=new Parts(),glass=new Parts(),lights=new Parts();
  // Extrude the same octagon as the interior. Each band is eight quads,
  // so all forty neighbouring cabins can share a detailed silhouette.
  function band(parts,color,base,top,r1,r2=r1){
    const paint=new THREE.Color(color);
    for(let i=0;i<8;i++){
      const [x,z]=cabinOutline[i],[X,Z]=cabinOutline[(i+1)%8];
      const a=V(x*r1,base,z*r1),b=V(x*r2,top,z*r2),c=V(X*r2,top,Z*r2),d=V(X*r1,base,Z*r1);
      const n=b.clone().sub(a).cross(c.clone().sub(a)).normalize();
      const j=parts.positions.length/3;
      for(const v of [a,b,c,d]){
        parts.positions.push(v.x,v.y,v.z);
        parts.normals.push(n.x,n.y,n.z);
        parts.rgb.push(paint.r,paint.g,paint.b);
      }
      parts.indices.push(j,j+1,j+2,j+2,j+3,j);
    }
  }
  band(trim,beam,-3.04,-3.035,.001,.83);
  band(trim,beam,-3.035,-2.97,.83,.86);
  band(body,0xffffff,-2.97,-2.76,.86,1);
  band(body,0xffffff,-2.76,-2.63,1);
  band(lights,bulb,-2.63,-2.51,1);
  band(body,0xffffff,-2.51,-2.46,1);
  band(trim,ivory,-2.46,-2.41,1,.98);
  band(glass,0x38516a,-2.41,-1.11,.98);
  band(trim,ivory,-1.11,-1.05,.98,1.04);
  band(body,0xffffff,-1.05,-.96,1.04);
  band(body,0xffffff,-.96,-.77,1.04,.72);
  band(trim,beam,-.77,-.768,.72,.001);
  for(const [x,z] of cabinOutline){
    trim.rod(beam,V(x*.98,-2.42,z*.98),V(x*.98,-1.09,z*.98),.066);
    trim.rod(ivory,V(x*1.008,-2.42,z*1.008),V(x*1.008,-1.09,z*1.008),.043);
  }
  for(const s of [-1,1]){
    trim.rod(beam,V(0,0,s*.46),V(0,0,s*.53),.26,12,true);
    for(const side of [-1,1]){
      trim.rod(beam,V(.48*side,-.8,s*.44),V(0,0,s*.48),.062);
      trim.block(beam,.48*side,-.74,s*.44,.23,.11,.17);
    }
  }
  const pods = body.insert(group, false, count);
  for (let i = 0; i < count; i++) pods.setColorAt(i, new THREE.Color(colors[i % colors.length]));
  const windows=glass.insert(group,false,count);
  windows.material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 viewRay=normalize(vViewPosition);
      vec3 ray=transformDirectionByInverseViewMatrix(reflect(-viewRay,normal),viewMatrix);
      vec3 reflection=mix(vec3(.036,.055,.06),vec3(.23,.39,.52),smoothstep(-.07,.33,ray.y));
      reflection+=vec3(.46,.33,.17)*exp(-12.*abs(ray.y-.073));
      outgoingLight=.31*outgoingLight+reflection*(.57+.33*pow(1.-abs(dot(viewRay,normal)),2.));
      #include <opaque_fragment>
    `);
  };
  return [pods,trim.insert(group,false,count),windows,lights.insert(group,true,count)];
}

// Light the outer arc with small, depth-tested champagne and blush bulbs.
// The soft aureole remains visible even when the glass pods are subpixel.
function wheelLights(rotor){
  const count=WHEEL.count*3,points=[],tones=[];
  for(let i=0;i<count;i++){
    const a=i*TAU/count;
    points.push(Math.cos(a)*WHEEL.radius,Math.sin(a)*WHEEL.radius,3.14);
    tones.push(i%3?0:1);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  geo.setAttribute('rose',new THREE.Float32BufferAttribute(tones,1));
  const strip=new THREE.Points(geo,new THREE.ShaderMaterial({
    transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,
    vertexShader:`
      attribute float rose;varying float tint;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*p;
        gl_PointSize=clamp((9.+rose*9.)*215.*projectionMatrix[1][1]/max(-p.z,1.),1.,44.);
        tint=rose;
      }`,
    fragmentShader:`
      varying float tint;
      void main(){
        vec2 p=gl_PointCoord*2.-1.;
        float d=length(p);
        float h=exp(-d*5.)+.91*exp(-d*d*59.);
        gl_FragColor=vec4(1.,.65-tint*.34,.24+tint*.14,h);
        #include <colorspace_fragment>
      }`
  }));
  strip.renderOrder=6;
  rotor.add(strip);
}

export function makeWheel() {
  const group = new THREE.Group(), rotor = new THREE.Group();
  const {hub,radius,count}=WHEEL;
  group.name='Bay Wheel';
  group.position.set(WHEEL.x,0,WHEEL.z);
  group.add(rotor);
  rotor.position.y = hub;
  wheelBase(group);
  rotatingRim(rotor, count);
  wheelLights(rotor);
  const cars = gondolas(group, count);
  const matrix = new THREE.Matrix4();
  function update(angle,aboard) {
    rotor.rotation.z = angle - Math.PI/2;
    // The final instance at six o'clock is replaced by the interior cabin.
    const visible=count-Number(!!aboard);
    for (let i = 0; i < visible; i++) {
      const a = angle + TAU * (i+1) / count;
      matrix.makeTranslation(radius * Math.sin(a), hub - radius * Math.cos(a), WHEEL.deck);
      for (const mesh of cars) mesh.setMatrixAt(i, matrix);
    }
    for (const mesh of cars) {mesh.count=visible;mesh.instanceMatrix.needsUpdate=true}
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
