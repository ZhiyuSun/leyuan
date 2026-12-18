import assert from 'node:assert/strict';
import {makeRoute} from './src/coaster-route.js';
import {CoasterMotion} from './src/coaster.js';

const route=makeRoute(), {length,marks,at,travel,timeAt}=route;
assert(Number.isFinite(length)&&length>0&&Number.isFinite(route.duration)&&route.duration>0);
const station=at(0), axes=['tangent','side','normal'];
for(const key of ['point',...axes]){
  assert(at(length)[key].distanceTo(station[key])<1e-6);
  assert(at(-2)[key].distanceTo(at(length-2)[key])<1e-6);
}
assert(at(marks.loopTop).normal.y<-.95,'The rider must be upside down at the top of the loop');
assert(at(marks.loopEnd).normal.y>.9);
assert(at(marks.crest).point.y-at(marks.valley).point.y>50);

const ds=.25;
for(let s=0;s<length;s+=ds){
  const f=at(s), before=at(s-ds), after=at(s+ds);
  for(const axis of axes){
    assert(Math.abs(f[axis].length()-1)<1e-6);
    assert(before[axis].angleTo(f[axis])<.05,'Frame discontinuity at '+s+' m');
  }
  assert(f.side.clone().cross(f.tangent).distanceTo(f.normal)<1e-6);
  const step=f.point.clone().sub(before.point);
  assert(step.dot(f.tangent)>.94*ds&&step.length()<1.01*ds);
  const {distance,speed}=travel(timeAt(s));
  assert(Math.abs(distance-s)<.06,'Time/distance mismatch at '+s+' m');

  // Reconstruct the force felt in the seat from the local change of direction.
  const g=after.tangent.clone().sub(before.tangent).multiplyScalar(speed**2/(2*ds*9.81));
  g.y+=1;
  assert(Math.abs(g.dot(f.normal)-f.load)<.05&&Math.abs(g.dot(f.side)-f.lateral)<.05);
  assert(f.load>-.8&&f.load<5&&Math.abs(f.lateral)<.8,'Unexpected load at '+s+' m');
}

for(const dt of [1/120,1/60,.12]){
  const m=new CoasterMotion(route), visited=new Set();
  m.start();
  assert.equal(m.phase,'lock');
  let peak=0;
  for(let i=0;i<=Math.ceil(m.duration/dt)&&m.phase!=='finish';i++){
    const {speed,distance}=m;
    m.step(dt);
    visited.add(m.phase);
    peak=Math.max(peak,m.speed);
    assert(m.distance>=distance&&m.distance<=length&&m.speed>=0);
    assert(Math.abs(m.speed-speed)<11*dt,'Speed discontinuity at '+m.elapsed+' s');
    assert(Math.abs(m.distance-distance-(speed+m.speed)*dt/2)<2*dt*dt);
    assert(m.lock>=0&&m.lock<=1);
    if(m.speed>0)assert.equal(m.lock,1);
    if(m.phase==='brake')assert(m.speed<=speed);
  }
  for(const phase of ['chain','dive','loop','brake','dock'])assert(visited.has(phase),phase);
  assert.equal(m.phase,'finish');
  assert(peak>30&&Math.abs(m.peak-peak)<.2);
  assert.equal(m.distance,length);
  assert.equal(m.speed,0);
  assert.equal(m.lock,0);
  assert(m.pose.point.distanceTo(station.point)<1e-6);
  m.start();
  assert.equal(m.distance,0);
  assert.equal(m.peak,0);
}
console.log('Coaster frames, loads and three complete rides passed');
