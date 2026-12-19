import * as T from 'three';
import {clamp,ease} from './motion.js';
import {BASE,SEAT,PendulumMotion} from './pendulum-motion.js';
import {makePendulumStructure} from './pendulum-structure.js';
import {makePendulumSeats} from './pendulum-seats.js';

const deg=Math.PI/180;

export function makePendulum(scene){
  const {group,arm,ring,setPlatform}=makePendulumStructure();
  group.position.copy(BASE);
  scene.add(group);
  const seats=makePendulumSeats(ring);
  const display=new PendulumMotion();
  const gaze=new T.Quaternion(),head=new T.Euler(0,0,0,'YXZ');
  return (time,sim,camera,comfort,look,menuTime)=>{
    const selected=sim instanceof PendulumMotion;
    const aboard=selected&&sim.phase!=='menu';
    const m=aboard?sim:display;
    if(!aboard){
      // The parked-camera view uses the very same mechanism and passengers.
      display.elapsed=0;
      display.step(((comfort?0:time)+34)%(display.duration+4));
    }
    const {angle,spin,speed,load,lateral,fore,lock,elapsed}=m;
    arm.rotation.x=angle;
    ring.rotation.y=spin;
    setPlatform(m.platform);
    seats({aboard,time,elapsed,lock,speed,load,lateral,fore,angle,spin,comfort});
    if(!selected)return;
    const narrow=clamp((1.32-camera.aspect)/.86);
    if(!aboard){
      const pan=comfort?0:Math.sin(menuTime*.107)*3.1;
      camera.position.set(-8+pan,22,118);
      camera.lookAt(-53-8*narrow,36,38);
      const {pitch,yaw}=look(0);
      camera.quaternion.multiply(gaze.setFromEuler(head.set(-pitch,yaw,0)));
      camera.fov=60+narrow*29;
      return;
    }
    const fast=clamp(speed/m.maxV);
    const extra=comfort?0:1;
    const pressure=clamp(load-1,-1.6,3);
    const rumble=extra*fast*fast*(Math.sin(time*28)+.38*Math.sin(time*53));
    // The eye stays in the seat's local space through both independent axes.
    // A little compression at the bottom and lift at the peaks convey load.
    camera.position.copy(SEAT);
    camera.position.x-=extra*.043*lateral;
    camera.position.y+=extra*(-pressure*.021+.002*Math.sin(time*1.65))+.003*rumble;
    camera.position.z+=extra*.041*fore;
    ring.localToWorld(camera.position);
    ring.getWorldQuaternion(camera.quaternion);
    const high=ease((m.height-20)/36);
    const inverted=ease((Math.abs(angle)/deg-102)/62);
    const tilt=extra*(4*ease((m.elapsed-1)/1.4)*(1-ease((m.elapsed-4)/2))+5*high-3*fast)
      -(comfort?39:62)*inverted;
    const {pitch,yaw}=look((19+tilt)*deg);
    // Counter some roll when looking across the disc. Never force the
    // horizon upright or swap axes when the swing passes the horizontal.
    const counter=Math.sin(angle)*Math.sin(spin+yaw);
    const roll=-counter*(comfort?.32:.12)+extra*lateral*.048+.002*rumble;
    head.set(-pitch+extra*.036*fore+.0018*rumble,yaw,roll);
    camera.quaternion.multiply(gaze.setFromEuler(head));
    camera.fov=71+narrow*11+extra*fast*fast*14;
  };
}
