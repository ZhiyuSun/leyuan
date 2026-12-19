import assert from 'node:assert/strict';
import {Scene,Vector3,Sphere} from 'three';
import {makeTraps} from './src/haunt-traps.js';
import {HauntMotion,chapters,routeAt} from './src/haunt-motion.js';

for(const dt of [1/120,1/30,.12]){
  const sim=new HauntMotion(),seen=new Set();
  assert.equal(sim.phase,'menu');
  sim.start();
  while(sim.phase!=='finish'){
    seen.add(sim.phase);
    assert(sim.elapsed<81&&sim.speed<1.7);
    const {x,z,yaw}=sim.pose;
    assert(Number.isFinite(yaw)&&x>=-1&&x<23);
    if(z<-10&&z>=-26)assert(Math.abs(x)<1.05);
    if(z<-26)assert(sim.elapsed>33.8);
    if(x>5)assert(Math.abs(z+33)<1);
    if(x>21)assert(sim.elapsed>73.36&&sim.elapsed<81);
    if(x>1&&x<3.4&&z<-30)assert(z< -32.7,'Walking into the gramophone');
    sim.step(dt);
  }
  assert.equal(sim.elapsed,80);
  assert.equal(sim.speed,0);
  assert.deepEqual([...seen,'finish'],chapters.map(c=>c[1]));
  assert(sim.distance>54&&sim.distance<57);
}
console.log('Hotel walk, door clearances and automatic exit passed');

// Sample moving parts near the walking path. A milder visit leaves a
// wider gap, even if the player keeps the torch perfectly still.
const traps=new Scene(),update=makeTraps(traps);
const eye=new Vector3(),vertex=new Vector3(),bound=new Sphere();
function clearance(mild){
  let nearest=Infinity;
  for(const [from,to] of [[7.5,9.8],[19.7,22.5],[28.1,32],[47.1,51.8],[57.6,62.3]]){
    for(let t=from;t<to;t+=1/30){
      const {x,z}=routeAt(t);
      eye.set(x,1.59,z);
      update(t,mild,false);
      traps.updateMatrixWorld();
      traps.traverseVisible(o=>{
        if(!o.geometry)return;
        const g=o.geometry;
        if(!g.boundingSphere)g.computeBoundingSphere();
        bound.copy(g.boundingSphere).applyMatrix4(o.matrixWorld);
        if(bound.distanceToPoint(eye)>Math.min(.8,nearest))return;
        const points=g.attributes.position;
        for(let i=0;i<points.count;i++){
          vertex.fromBufferAttribute(points,i).applyMatrix4(o.matrixWorld);
          nearest=Math.min(nearest,eye.distanceTo(vertex));
        }
      });
    }
  }
  return nearest;
}
const normal=clearance(false),mild=clearance(true);
assert(normal>.25&&normal<.45&&mild>normal+.1&&Number.isFinite(mild));
console.log('Normal and reduced scare clearances passed',normal.toFixed(2),mild.toFixed(2));
