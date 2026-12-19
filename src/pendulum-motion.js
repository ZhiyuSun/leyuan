import {Vector3} from 'three';
import {clamp,ease} from './motion.js';

const G=9.81, DEG=Math.PI/180, LENGTH=39, PIVOT=42;
const START=3.6, RAMP=3.65, DOCK=3.5, RADIUS=6;
export const SEAT=new Vector3(0,.82,-RADIUS);
export const BASE=new Vector3(-63,0,43);
const X=new Vector3(1,0,0), Y=new Vector3(0,1,0);
const peaks=[18,-46,75,-101,127,-157,170,-116,69,-36,12].map(a=>a*DEG);

// Total mechanical energy per unit mass changes under drive or braking
// near the bottom. Outside the powered arc, gravity alone turns the arm.
function crossing(from,to){
  const span=Math.min(1.25,Math.abs(from)*.9,Math.abs(to)*.9);
  const direction=Math.sign(to-from), n=1440;
  const boost=ease((Math.min(Math.abs(from),Math.abs(to))/DEG-65)/85);
  const step=(to-from)/n, times=[0], velocities=[0];
  for(let k=1;k<=n;k++){
    const a=from+step*k;
    const work=(Math.cos(from)-Math.cos(to))*ease((direction*a+span)/(2*span));
    // A powered pass through the bottom. Deliver work on the way down
    // and recover it before the next peak, matching free motion at both ends.
    const drive=.85*boost*ease(1-Math.abs(a)/Math.min(1.95,Math.abs(from),Math.abs(to)));
    const energy=G*LENGTH*(Math.cos(a)-Math.cos(from)+work+drive);
    velocities.push(k===n?0:direction*Math.sqrt(2*energy)/LENGTH);
    times.push(times[k-1]+2*step/(velocities[k-1]+velocities[k]));
  }
  return {
    length:times[n],
    at(t){
      let i=0,j=n;
      while(j-i>1){
        const m=(i+j)>>1;
        if(times[m]>t)j=m;else i=m;
      }
      const dt=t-times[i];
      const omega=velocities[i]+(velocities[j]-velocities[i])*dt/(times[j]-times[i]);
      return {angle:from+i*step+dt*(velocities[i]+omega)/2,omega};
    }
  };
}

// Match the free pendulum's acceleration at the first and last reversals.
// At the station, position, speed and acceleration all return to zero.
function ramp(angle,t,direction){
  const u=clamp(t/RAMP);
  const k=G*Math.sin(angle)*RAMP*RAMP/(2*LENGTH*angle);
  return {
    angle:angle*u**3*(10-15*u+6*u*u-k*(1-u)**2),
    omega:direction*angle/RAMP*u*u*(1-u)*(30*(1-u)-k*(3-5*u))
  };
}

const passes=peaks.slice(1).map((target,i)=>crossing(peaks[i],target));
const turns=[START+RAMP];
for(const pass of passes)turns.push(turns.at(-1)+pass.length);
const stop=turns.at(-1)+RAMP, duration=stop+DOCK;
const stages=[['lock',0],['launch',START],['swing',turns[0]]];
for(let i=3;i<=7;i++){
  stages.push(['apex',turns[i]-1.05],[i===7?'brake':'swing',turns[i]+1.05]);
}
stages.push(['dock',stop],['finish',duration]);

function swing(t){
  if(t<turns[0])return ramp(peaks[0],t-START,1);
  for(let i=0;i<passes.length;i++){
    if(t<turns[i+1])return passes[i].at(t-turns[i]);
  }
  return ramp(peaks.at(-1),stop-t,-1);
}

// Three turns of the gondola, with matched docking orientation and
// smooth acceleration over the first and last eight seconds.
function yawAt(t){
  const span=stop-START, x=clamp(t-START,0,span), ramp=8;
  const lead=u=>ramp*(u**3-.5*u**4);
  const travel=x<ramp?lead(x/ramp):x>span-ramp?span-ramp-lead((span-x)/ramp):x-ramp/2;
  // Start the spin sooner so the view sweeps from the park to the bay.
  const f=travel/(span-ramp);
  return 6*Math.PI*f+1.42*Math.sin(Math.PI*f)**2;
}
function eye(t){
  const {angle,omega}=swing(t),spin=yawAt(t);
  const position=SEAT.clone().applyAxisAngle(Y,spin);
  position.y-=LENGTH;
  position.applyAxisAngle(X,angle).add(BASE);
  position.y+=PIVOT;
  return {position,angle,omega,spin};
}

// Finite differences at fixed time offsets capture both rotations, including
// offset-seat and Coriolis terms, independent of browser frame rate.
export function pendulumPose(t){
  const frame=eye(t),h=1/120;
  const before=eye(t-h).position,after=eye(t+h).position;
  const velocity=after.clone().sub(before).multiplyScalar(.5/h);
  const force=before.add(after).addScaledVector(frame.position,-2).multiplyScalar(1/(h*h*G));
  force.y+=1;
  force.applyAxisAngle(X,-frame.angle).applyAxisAngle(Y,-frame.spin);
  return {...frame,height:frame.position.y,speed:velocity.length(),tangent:velocity.normalize(),
    load:force.y,lateral:force.x,fore:-force.z};
}

function limits(){
  let top=0,speed=0,peakAt=0;
  for(let t=START;t<=stop;t+=1/80){
    const pose=pendulumPose(t);
    top=Math.max(top,pose.height);
    if(pose.speed>speed){speed=pose.speed;peakAt=t}
  }
  return {top,speed,peakAt};
}
const stats=limits();

export class PendulumMotion {
  constructor(){
    this.duration=duration;
    this.top=stats.top;
    this.maxV=stats.speed;
    this.maxAngle=Math.max(...peaks)/DEG;
    this.turns=turns;
    this.phase='menu';this.elapsed=this.t=this.peak=0;
    this.sample();
  }
  get lock(){return ease((this.elapsed-.14)/1.04)*(1-ease((this.elapsed-stop-1.6)/1.25))}
  get platform(){return ease((this.elapsed-1.4)/1.84)*(1-ease((this.elapsed-stop)/1.55))}
  start(){this.elapsed=this.peak=0;this.step(0)}
  sample(){
    const {angle,spin,omega,height,speed,load,lateral,fore}=this.pose=pendulumPose(this.elapsed);
    Object.assign(this,{angle,spin,omega,height,speed,load,lateral,fore});
    this.peak=this.elapsed>=stats.peakAt?this.maxV:Math.max(this.peak,speed);
  }
  step(dt){
    this.elapsed=Math.min(duration,this.elapsed+dt);
    for(const [phase,t] of stages){
      if(this.elapsed<t)break;
      this.phase=phase;this.t=this.elapsed-t;
    }
    this.sample();
  }
}
