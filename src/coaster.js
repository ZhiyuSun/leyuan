import * as T from 'three';
import {clamp,ease} from './motion.js';
import {buildTrack} from './coaster-track.js';
import {makeFrontCar} from './coaster-car.js';
import {makeTrain} from './rides.js';

const lockTime=2.2, unloadTime=2.25;
const radians=Math.PI/180;

export class CoasterMotion {
  constructor(route){
    this.route=route;
    this.top=route.top;this.maxV=route.maxV;
    this.duration=lockTime+route.duration+unloadTime;
    this.phase='menu';
    this.elapsed=this.t=this.peak=this.speed=this.distance=0;
    this.pose=route.at(0);
    const m=route.marks;
    const when=s=>lockTime+route.timeAt(s);
    this.stages=[
      ['lock',0],['dispatch',lockTime],['chain',when(m.lift)],['crest',when(m.crest-8)],
      ['dive',when(m.crest+7)],['loop',when(m.loop)],['turn',when(m.loopEnd)],
      ['airtime',when(m.air-34)],['run',when(m.air+23)],['turn',when(m.bend)],
      ['brake',when(m.brake)],['dock',when(route.length-13.95)],['finish',this.duration]
    ];
  }
  get height(){return this.pose.point.y}
  get load(){return this.pose.load}
  get lateral(){return this.pose.lateral}
  get lock(){
    return ease((this.elapsed-.14)/1.04)*(1-ease((this.elapsed-this.duration+1.89)/1.13));
  }
  start(){this.elapsed=this.peak=0;this.step(0)}
  step(dt){
    this.elapsed=Math.min(this.elapsed+dt,this.duration);
    const {distance,speed}=this.route.travel(this.elapsed-lockTime);
    this.distance=distance;this.speed=speed;this.pose=this.route.at(distance);
    this.peak=distance>this.route.marks.loop?this.route.maxV:Math.max(this.peak,speed);
    for(const [phase,at] of this.stages){
      if(at>this.elapsed)break;
      this.phase=phase;this.t=this.elapsed-at;
    }
  }
}

export function makeCoaster(scene,route){
  const track=new T.Group();
  track.name='Tidal';
  const updateTrack=buildTrack(track,route);
  const car=makeFrontCar(),train=makeTrain(route);
  scene.add(track,car.group,train.group);
  const basis=new T.Matrix4(),localGaze=new T.Quaternion(),euler=new T.Euler();
  const direction=new T.Vector3(),back=new T.Vector3();
  function update(time,sim,camera,comfort,look,menuTime){
    const aboard=sim instanceof CoasterMotion && sim.phase!=='menu';
    car.group.visible=aboard;
    const s=aboard?sim.distance:route.travel((time+43)%(route.duration+5)).distance;
    train.update(s,aboard);
    updateTrack(s,aboard?sim.phase:'menu',sim.t);
    if(!(sim instanceof CoasterMotion))return;
    const narrow=clamp((1.32-camera.aspect)/.8);
    if(!aboard){
      // Frame the loop against the open water. The menu is a live view.
      const pan=comfort?0:Math.sin(menuTime*.095)*3;
      camera.position.set(-39+pan,52+(comfort?0:Math.cos(menuTime*.16)*.55),-432);
      camera.lookAt(77,55,-383-narrow*14);
      const {pitch,yaw}=look(0);
      camera.quaternion.multiply(localGaze.setFromEuler(euler.set(-pitch,yaw,0,'YXZ')));
      camera.fov=65+narrow*15;
      return;
    }
    const {pose:f,distance,speed,lock,load,lateral}=sim;
    const fast=speed/route.maxV;
    // Local -Z is the front axle direction. Neither look gestures nor the
    // horizon are allowed to reorient the chassis through the inversion.
    basis.makeBasis(f.side,f.normal,back.copy(f.tangent).negate());
    car.group.position.copy(f.point);
    car.group.quaternion.setFromRotationMatrix(basis);
    car.update({time,lock,speed,load,comfort});
    // Look a short distance into the next bend, keeping the horizon and
    // freely controlled head motion independent of the restraint.
    direction.copy(route.at(distance+5+fast*6).point).sub(f.point).normalize();
    const down=-Math.asin(clamp(direction.dot(f.normal),-.48,.48));
    const turn=-Math.asin(clamp(direction.dot(f.side),-.42,.42));
    const extra=comfort?0:1;
    const pitchBias=extra*(down*.62+.048*Math.sin((1-lock)*Math.PI));
    const {pitch,yaw}=look(9.5*radians+pitchBias);
    const shake=extra*(.001+fast*.0032);
    const vibration=Math.sin(time*37)+.42*Math.sin(time*57+distance*.64);
    const sway=extra*(-lateral*.036+.004*Math.sin(time*1.67));
    const heave=extra*clamp((1-load)*.018,-.052,.022)+shake*vibration;
    camera.position.copy(f.offset(1.54+heave,sway));
    euler.set(-pitch+shake*.53*vibration,yaw+extra*turn*.51,extra*lateral*.031+shake*Math.sin(time*25),'YXZ');
    camera.quaternion.copy(car.group.quaternion).multiply(localGaze.setFromEuler(euler));
    camera.fov=69+narrow*11+extra*fast*fast*10;
  }
  return update;
}
