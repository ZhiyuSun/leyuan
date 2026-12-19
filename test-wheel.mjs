import assert from 'node:assert/strict';
import {PerspectiveCamera,Raycaster,Scene,Vector3,Matrix4} from 'three';
import {WheelMotion,makeWheelRide} from './src/wheel.js';

const scene=new Scene(), camera=new PerspectiveCamera(),draw=makeWheelRide(scene);
const wheel=scene.getObjectByName('Bay Wheel');
const cabins=wheel.children.filter(m=>m.isInstancedMesh);
assert(cabins.length>0);
const look=pitch=>({pitch,yaw:0});
const motion=new WheelMotion();
draw(0,motion,camera,false,look,0);
assert.equal(motion.phase,'menu');
assert.equal(motion.cabins,40);
assert(Math.abs(motion.top-242.65)<1e-6);
assert(Math.abs(motion.maxV-9.195)<.01);
assert(cabins.every(m=>m.count===motion.cabins));
motion.start();
draw(0,motion,camera,false,look,0);
const cabin=scene.getObjectByName('Bay Wheel • 07');
const door=scene.getObjectByName('Bay Wheel • sliding door');
const home=camera.position.clone(),open=door.position.x;
const matrix=new Matrix4(),adjacent=new Vector3();
assert(Math.abs(open)>1&&cabin.visible&&cabins.every(m=>m.count===motion.cabins-1));

for(const dt of [1/120,1/60,.12]){
  motion.start();
  const phases=new Set([motion.phase]);
  let peak=0,maxHeight=0;
  for(let i=0;i<=Math.ceil(motion.duration/dt)&&motion.phase!=='finish';i++){
    const {angle,omega,speed,door:previousDoor}=motion;
    motion.step(dt);
    const {height,phase,door:opening}=motion;
    phases.add(phase);
    peak=Math.max(peak,motion.speed);
    maxHeight=Math.max(maxHeight,height);
    assert(motion.angle>=angle-1e-12&&motion.angle<=2*Math.PI);
    assert(Math.abs(motion.angle-angle-(omega+motion.omega)*dt/2)<.001*dt**2);
    assert(Math.abs(motion.speed-speed)<3.45*dt);
    assert(Math.abs(motion.rock)<.06);
    assert(opening>=0&&opening<=1&&Math.abs(previousDoor-opening)<dt);
    if(opening>0)assert(motion.speed===0&&motion.rock===0,'Cabin moving while the door is open');
    if(phase==='panorama')assert(opening===0&&motion.speed===0&&height===motion.top);
    draw(motion.elapsed,motion,camera,true,look,0);
    assert.equal(door.position.x,open*opening);
    assert(Math.abs(camera.position.y-height)<1e-7);
    assert.equal(cabin.rotation.z,0);
    // The player replaces one exterior pod. Its two neighbours stay one
    // chord away all the way around the rim, including while held at the top.
    for(const index of [0,cabins[0].count-1]){
      cabins[0].getMatrixAt(index,matrix);
      adjacent.setFromMatrixPosition(matrix);
      assert(Math.abs(adjacent.distanceTo(cabin.position)-2*120*Math.sin(Math.PI/motion.cabins))<2e-5);
    }
  }
  assert.deepEqual([...phases],['boarding','ascent','panorama','descent','arrival','finish']);
  assert.equal(peak,motion.maxV);
  assert.equal(maxHeight,motion.top);
  assert.equal(motion.elapsed,motion.duration);
  assert.equal(motion.angle,2*Math.PI);
  assert.equal(motion.door,1);
  assert(camera.position.distanceTo(home)<1e-6);
}
motion.start();
assert(motion.elapsed===0&&motion.peak===0&&motion.angle===0);
motion.step(6);
draw(6,motion,camera,false,look,0);
assert(Math.abs(cabin.rotation.z)>.02);
motion.step(43);
assert.equal(motion.phase,'panorama');
const probe=new Raycaster();
for(const aspect of [16/9,390/844]){
  camera.aspect=aspect;
  for(const t of [0,12,19,29,43,52,62,80,95,103]){
    motion.start();motion.step(t);
    draw(t,motion,camera,false,look,0);
    scene.updateMatrixWorld();camera.updateMatrixWorld();camera.updateProjectionMatrix();
    // The windscreen can tint the view, but no opaque wheel hardware
    // should pass through the central field at any point on the orbit.
    for(const x of [-.55,0,.55])for(const y of [-.46,0,.46]){
      probe.setFromCamera({x,y},camera);
      assert(!probe.intersectObject(wheel).some(hit=>!hit.object.material.transparent),'Blocked view at '+[t,aspect,x,y]);
    }
  }
}
motion.start();motion.step(51);
motion.toggleStay();motion.step(220);
assert.equal(motion.phase,'panorama');
assert(motion.linger&&motion.speed===0&&motion.t===222&&motion.door===0);
assert.equal(motion.sceneryTime,271);
motion.toggleStay();
assert.equal(motion.phase,'descent');
assert.equal(motion.sceneryTime,271);
motion.step(100);
assert.equal(motion.phase,'finish');
motion.start();motion.step(49);
assert(!motion.linger&&motion.sceneryTime===49);
motion.step(motion.dwell);
assert.equal(motion.phase,'descent');
motion.step(100);
assert.equal(motion.phase,'finish');
draw(0,{phase:'menu'},camera,false,look,0);
assert(!cabin.visible&&cabins.every(m=>m.count===motion.cabins));
console.log('Bay Wheel orbit, hanging cabin, door interlock, replay and ride switching passed');
