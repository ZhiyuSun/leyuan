import assert from 'node:assert/strict';
import {PerspectiveCamera,Scene,Vector3} from 'three';
import {PendulumMotion} from './src/pendulum-motion.js';
import {makePendulum} from './src/pendulum.js';

const scene=new Scene(),camera=new PerspectiveCamera(),draw=makePendulum(scene);
const floor=scene.getObjectByName('Retractable boarding floor'),dock=floor.position.y;
const rider=scene.getObjectByName('ORBIT rider'),eye=new Vector3();
const x=new Vector3(1,0,0),y=new Vector3(0,1,0);
for(const dt of [1/120,1/60,.12]){
  const m=new PendulumMotion(),visited=new Set(),home=m.pose.position;
  assert(Number.isFinite(m.duration)&&m.duration>0);
  m.start();
  assert.equal(m.phase,'lock');
  let before,peak=0,high=0,left=0,right=0;
  for(let i=0;i<=Math.ceil(m.duration/dt)&&m.phase!=='finish';i++){
    const p=m.pose,deck=floor.position.y,lock=m.lock;
    m.step(dt);
    visited.add(m.phase);
    // Comfort mode removes head movement, leaving just the two mechanical axes.
    draw(m.elapsed,m,camera,true,pitch=>({pitch,yaw:0}),0);
    rider.getWorldPosition(eye);
    assert(eye.distanceTo(m.pose.position)<1e-6&&camera.position.distanceTo(eye)<1e-6,'Seat mismatch at '+m.elapsed);
    assert(m.height===m.pose.position.y&&m.speed>=0);
    assert(m.spin>=p.spin&&m.spin-p.spin<.4*dt);
    assert(Math.abs(m.angle-p.angle-.5*(p.omega+m.omega)*dt)<.05*dt*dt);
    assert(Math.abs(m.speed-p.speed)<16*dt);
    assert(Math.abs(m.pose.position.distanceTo(p.position)-.5*(m.speed+p.speed)*dt)<4*dt*dt);
    assert(m.load> -1.1&&m.load<7&&Math.abs(m.fore)<1&&Math.abs(m.lateral)<1);
    if(before){
      // Compare seat-frame loads against world-space acceleration over this frame step.
      const g=before.clone().add(m.pose.position).addScaledVector(p.position,-2).multiplyScalar(1/(dt*dt*9.81));
      g.y+=1;
      const force=new Vector3(p.lateral,p.load,-p.fore).applyAxisAngle(y,p.spin).applyAxisAngle(x,p.angle);
      assert(g.distanceTo(force)<.07,'Load mismatch at '+m.elapsed);
    }
    before=p.position;
    assert(m.lock>=0&&m.lock<=1&&Math.abs(m.lock-lock)<2*dt);
    assert(m.platform>=0&&m.platform<=1&&Math.abs(floor.position.y-deck)<2*dt);
    if(m.lock<1)assert(m.platform===0&&floor.position.y===dock);
    if(m.speed>.001)assert(m.platform===1&&floor.position.y<dock-1);
    peak=Math.max(peak,m.speed);high=Math.max(high,m.height);
    left=Math.min(left,m.angle);right=Math.max(right,m.angle);
  }
  for(const phase of ['launch','swing','apex','brake','dock','finish'])assert(visited.has(phase),phase);
  assert(Math.abs(left+157*Math.PI/180)<.01&&Math.abs(right-170*Math.PI/180)<.01);
  assert(high>80&&peak>46&&Math.abs(m.peak-peak)<.1&&Math.abs(high-m.top)<.1);
  assert(Math.abs(m.spin-6*Math.PI)<1e-8);
  assert(m.angle===0&&m.speed===0&&m.pose.position.distanceTo(home)<1e-6);
  assert(m.lock===0&&m.platform===0&&floor.position.y===dock);
  m.start();
  assert(m.spin===0&&m.peak===0&&m.elapsed===0);
}
console.log('Pendulum motion, seat loads and boarding sequence passed at three frame rates');
