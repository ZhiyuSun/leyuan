import {clamp,ease} from './motion.js';
export const STEP_RATE=8.42;
export const GRAMOPHONE=[2.37,-32];

export const chapters=[
  [0,'lobby','前厅'],[15,'hall','客房长廊'],[35,'music','唱片室'],
  [54,'room','307 号房'],[72,'exit','升降梯'],[80,'finish','离开旅馆']
];

// Integrate a smooth start and stop at each place the visitor hesitates.
// Absolute time keeps footsteps, lights and doors in sync after long frames.
function walk(time,start,end,length){
  const dt=end-start,u=clamp(time-start,0,dt),r=Math.min(.95,dt/3);
  const ramp=t=>t*t*t/(r*r)*(1-t/(2*r));
  const distance=u<r?ramp(u):u>dt-r?dt-r-ramp(dt-u):u-r/2;
  return length*distance/(dt-r);
}
export function routeAt(t){
  const z=walk(t,.6,6.8,4.45)+walk(t,8.3,20,10.65)+walk(t,21,27.4,5.55)
    +walk(t,28.6,32,3.4)+walk(t,33.55,42.4,6.5)+walk(t,47.8,51.7,2.45);
  const x=-.72*(ease((t-1)/5)-ease((t-8)/5))+.64*(ease((t-36)/6)-ease((t-48)/4))
    +walk(t,50.45,59.8,9.55)+walk(t,60.9,66.5,5.15)+walk(t,70.45,77.7,7.2);
  const yaw=.55*(ease((t-2.5)/4)-ease((t-8)/3))
    -.84*(ease((t-36.8)/5)-ease((t-48)/4)) - Math.PI/2*ease((t-48.3)/4.2);
  return {x,z:-z,yaw};
}

export class HauntMotion {
  constructor(){
    this.phase='menu';
    this.duration=80;
    this.t=this.elapsed=this.speed=this.distance=0;
    this.pose=routeAt(0);
  }
  start(){this.step(0)}
  step(dt){
    const t=this.elapsed=Math.min(this.duration,this.elapsed+dt);
    let i=chapters.length-1;
    while(chapters[i][0]>t)i--;
    const [begin,phase,title]=chapters[i];
    this.phase=phase;this.t=t-begin;this.title=title;
    const p=routeAt(t),d=Math.hypot(p.x-this.pose.x,p.z-this.pose.z);
    this.distance+=d;this.speed=dt?d/dt:0;this.pose=p;
  }
}
