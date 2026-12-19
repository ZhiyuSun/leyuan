import * as T from 'three';
import {clamp,ease} from './motion.js';
import {makeWheel,WHEEL} from './rides.js';
import {makeLanterns} from './wheel-lanterns.js';
import {makeCabin,makeWheelStation} from './wheel-cabin.js';

const {radius,hub,count}=WHEEL;
const TAU=2*Math.PI, EYE=1.65;
const HALF=45,RAMP=4,BOARD=4,DWELL=8,DOCK=4;
const SUMMIT=BOARD+HALF,RESTART=SUMMIT+DWELL,RETURN=RESTART+HALF;
const RATE=Math.PI/(HALF-RAMP);
const phases=[
  ['boarding',0],['ascent',BOARD],['panorama',SUMMIT],['descent',RESTART],
  ['arrival',RETURN],['finish',RETURN+DOCK]
];

// Smoothly ramp the angular velocity, integrating the two shoulders exactly.
// Each half of the orbit ends at rest at an integer multiple of pi.
function motion(t){
  const descent=t>=RESTART;
  const u=clamp(t-(descent?RESTART:BOARD),0,HALF);
  const edge=Math.min(u,HALF-u);
  const s=clamp(edge/RAMP);
  const travel=edge<RAMP?RAMP*s**3*(1-s*.5):edge-RAMP*.5;
  const angle=(descent?Math.PI:0)+(u>HALF*.5?Math.PI-RATE*travel:RATE*travel);
  const omega=RATE*ease(s);
  const alpha=RATE*6*s*(1-s)/RAMP*(u>HALF*.5?-1:1);
  return {angle,omega,alpha};
}

export class WheelMotion {
  constructor(){
    this.phase='menu';this.elapsed=this.t=this.peak=this.sceneryTime=0;
    this.linger=false;
    this.top=hub+radius-EYE;
    this.duration=RETURN+DOCK;
    this.dwell=DWELL;
    this.maxV=radius*RATE;
    this.cabins=count;
    this.sample();
  }
  start(){
    this.elapsed=this.sceneryTime=0;this.linger=false;
    this.step(0);
  }
  toggleStay(){
    if(this.phase!=='panorama')return;
    this.linger=!this.linger;
    if(!this.linger){
      // Both ends of the dwell have zero angular velocity.
      this.elapsed=RESTART;
      this.step(0);
    }
  }
  step(dt){
    this.sceneryTime+=dt;
    if(!this.linger)this.elapsed=clamp(this.elapsed+dt,0,this.duration);
    for(const [phase,start] of phases){
      if(this.elapsed<start)break;
      this.phase=phase;this.t=(phase==='panorama'?this.sceneryTime:this.elapsed)-start;
    }
    this.sample();
  }
  sample(){
    const {angle,omega,alpha}=motion(this.elapsed);
    this.angle=angle;this.omega=omega;this.speed=radius*omega;
    this.peak=this.elapsed>=BOARD+RAMP?this.maxV:this.speed;
    this.height=hub-radius*Math.cos(angle)-EYE;
    this.door=1-ease((this.elapsed-.55)/2.2)+ease((this.elapsed-RETURN-.75)/2.2);

    // The pivot accelerates horizontally at departure and as it rounds the
    // rim. Active levelling opposes all but 9% of the hanger deflection.
    const lateral=radius*(alpha*Math.cos(angle)-omega**2*Math.sin(angle));
    const gravity=9.81+radius*(alpha*Math.sin(angle)+omega**2*Math.cos(angle));
    const settle=t=>t<0?0:.013*Math.sin(2.41*t)*Math.exp(-.74*t);
    this.rock=(-.091*Math.atan2(lateral,gravity)+settle(this.sceneryTime-SUMMIT)-settle(this.elapsed-RETURN))
      *(1-ease((this.elapsed-RETURN)/.75));
  }
}

// A pair of gulls circles the pier. The nearer pass coincides with the
// calls at the summit. A morph target folds the wing tips on each downbeat.
function gulls(scene){
  const vertices=[],folded=[],colors=[];
  function face(tint,...points){
    const c=new T.Color(tint);
    for(const [x,y,z,f=y] of points){
      vertices.push(x,y,z);folded.push(x,f,z);colors.push(c.r,c.g,c.b);
    }
  }
  for(const side of [-1,1]){
    const beak=[.34,.038,0],head=[.22,.084,0],tail=[-.3,.04,.076*side];
    const chest=[.163,-.052,0],hip=[-.127,-.041,0],shoulder=[.055,.055,.066*side];
    face(0xeea654,beak,head,[.211,.016,.031*side]);
    face(0xe2dfd9,head,chest,shoulder);
    face(0xe2dfd9,shoulder,chest,hip);
    face(0xbdbfc0,shoulder,hip,tail);
    face(0xaeb6bf,tail,hip,[-.3,.04,0]);
    const wrist=[.062,.193,.316*side,-.086],trailing=[-.116,.162,.354*side,-.145];
    const leading=[-.056,.176,.536*side,-.251],edge=[-.157,.149,.56*side,-.281];
    face(0xf7f7ed,shoulder,wrist,hip);
    face(0xd6dce0,hip,wrist,trailing);
    face(0xd6dce0,wrist,leading,trailing);
    face(0xc1c7d1,trailing,edge,leading);
    face(0x27303c,leading,edge,[-.196,.13,.714*side,-.33]);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.morphAttributes.position=[new T.Float32BufferAttribute(folded,3)];
  geo.computeVertexNormals();
  const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  const pair=[new T.Mesh(geo,mat),new T.Mesh(geo,mat)];
  scene.add(...pair);
  return (t,aboard,rideTime)=>pair.forEach((bird,i)=>{
    bird.visible=aboard;
    if(!aboard)return;
    const a=TAU*(t-SUMMIT-3.45-.57*i)/37.32,radius=37-3*i;
    const low=ease((rideTime-RESTART)/24)*(1-ease((rideTime-92)/12));
    bird.position.set(WHEEL.x-1-80*low+radius*Math.sin(a),244-167*low+.31*i+1.7*Math.sin(3*a+i),WHEEL.z-58-11*low+radius*Math.cos(a));
    bird.rotation.set(-.59+.31*Math.sin(2*a+i),a,.13*Math.cos(3*a+i),'YZX');
    bird.morphTargetInfluences[0]=.35+.33*Math.sin(16*t+i)*ease(1.8*Math.cos(6*a));
  });
}

export function makeWheelRide(scene){
  const wheel=makeWheel();
  const fly=gulls(scene),evening=makeLanterns(scene);
  scene.add(wheel.group);
  makeWheelStation(wheel.group);
  const head=new T.Euler(0,0,0,'YXZ'),gaze=new T.Quaternion();
  let cabin;
  return (time,sim,camera,comfort,look,menuTime)=>{
    const selected=sim instanceof WheelMotion;
    const aboard=selected&&sim.phase!=='menu';
    const rock=aboard&&!comfort?sim.rock:0;
    fly(sim.sceneryTime,aboard,sim.elapsed);
    evening(selected,aboard?sim.sceneryTime:48+8*Math.sin(menuTime*.078));
    wheel.update(aboard?sim.angle:time*TAU/94,aboard);
    if(cabin)cabin.group.visible=aboard;
    if(!selected)return;
    const narrow=clamp((1.32-camera.aspect)/.86);
    if(!aboard){
      const pan=comfort?0:Math.sin(menuTime*.092)*6;
      camera.position.set(-418+pan,198,-84+23*narrow);
      camera.lookAt(WHEEL.x-17+17*narrow,127,WHEEL.z);
      const {pitch,yaw}=look(0);
      camera.quaternion.multiply(gaze.setFromEuler(head.set(-pitch,yaw,0)));
      camera.fov=64+narrow*23;
      return;
    }
    cabin??=makeCabin(wheel.group);
    cabin.group.position.set(radius*Math.sin(sim.angle),hub-radius*Math.cos(sim.angle),WHEEL.deck);
    cabin.group.rotation.z=rock;
    cabin.update(sim.door);

    // The rider stands against the curved sea-facing window, with the rim,
    // access door and support masts all behind the eye.
    camera.position.set(0,-EYE,-.9);
    cabin.group.localToWorld(camera.position);
    cabin.group.getWorldQuaternion(camera.quaternion);
    const {pitch,yaw}=look(.052+.207*ease(sim.height/sim.top));
    camera.quaternion.multiply(gaze.setFromEuler(head.set(-pitch,yaw-(.267+.157*(1-ease(sim.height/86))),0)));
    camera.fov=68+narrow*13;
  };
}
