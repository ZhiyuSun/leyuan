// The eye is mounted above a carriage. Height and velocity here are the
// carriage's, relative to the loading dock. The seat has a separate pivot.
export const clamp=(v,min=0,max=1)=>Math.min(max,Math.max(min,v));
export function ease(x){x=clamp(x);return x*x*(3-2*x)}
export const HEIGHTS=[30,60,100,300,600,1000];
export const TOWER_TOP=HEIGHTS[HEIGHTS.length-1];
const G=9.81;
const after={lock:'lift',tilt:'hold',slip:'hang',hang:'drop',drop:'brake',rebound:'drop',bounce:'dock',dock:'finish',return:'menu'};

function plunge(from,to,fraction){
  const fall=(from-to)*fraction, stop=from-to-fall;
  const v=Math.sqrt(2*G*fall);
  return {from,to,stop,v,free:v/G,braking:2*stop/v};
}

export class Motion {
  constructor(top=TOWER_TOP,automatic=top>=300){
    this.top=top;this.automatic=automatic;this.high=top>=300;
    this.phase='menu';this.t=this.height=this.speed=this.peak=this.elapsed=this.lap=0;
    this.auto=false;this.delay=Infinity;
    this.liftTime=this.high?(top===1000?34:top===600?29:21):8.4+top*.14;
    this.pull=this.high?4.2:1.95;
    this.tiltTime=2.8;
    this.flyAt=2.25+this.liftTime+this.tiltTime+.45;
    this.tiltAngle=top===1000?63:top===600?56:top===300?48:top===100?26:top===60?15:8;
    this.slipTime=.96;
    this.jolt=0;this.gap=0;
    this.firstStop=this.high?6:1;
    this.primary=plunge(top,this.firstStop,this.high?.73:.68);
    // At the first stop a pneumatic launch hands over to a ballistic climb.
    // Solve for the powered portion so both velocity and position match.
    this.kick=top===1000?179:top===600?102:57;
    this.thrust=24;
    this.launchV=Math.sqrt(2*this.kick/(1/this.thrust+1/G));
    this.powered=this.launchV/this.thrust;
    this.reboundTime=this.powered+this.launchV/G;
    this.secondary=plunge(this.firstStop+this.kick,1,.715);
    this.hop=Math.min(.126*top,10.5);
    this.bounceTime=Math.PI*Math.sqrt(2*this.hop/7.2);
  }
  get track(){return this.lap?this.secondary:this.primary}
  get maxV(){return this.primary.v}
  get brakeTime(){return this.track.braking}
  get tilt(){
    if(this.phase==='tilt')return ease(this.t/this.tiltTime);
    if(this.phase==='return')return 1-ease(this.t/2.8);
    if(['hold','slip','hang'].includes(this.phase))return 1;
    if(this.phase==='rebound')return .64*ease(this.t/this.reboundTime);
    if(this.phase==='drop'||this.phase==='brake'){
      const s=this.track;
      return (this.lap?.64:1)*ease((this.height-s.to)/(s.stop*1.22));
    }
    return 0;
  }
  transition(phase){
    if(phase==='drop'&&this.phase==='rebound')this.lap=1;
    this.t=0;this.phase=phase;
    if(phase==='hold'&&this.automatic)this.release(true);
    this.sample();
  }
  start(){this.transition('lock')}
  release(random=false){
    if(this.phase!=='hold')return;
    if(random){
      if(this.auto)return;
      this.auto=true;
      this.jolt=this.high?1.65:0;
      this.gap=this.high?1.25+Math.random()*1.45:0;
      this.delay=this.t+(this.high?.95+Math.random()*3.35:3+Math.random()*5);
    }else{
      this.jolt=0;
      this.transition('drop');
    }
  }
  lower(){
    if(this.phase!=='hold')return;
    this.auto=false;this.transition('return');
  }
  get duration(){
    switch(this.phase){
      case 'lock':return 2.25;
      case 'lift':return this.liftTime;
      case 'tilt':return this.tiltTime;
      case 'hold':return this.delay;
      case 'slip':return this.slipTime;
      case 'hang':return this.gap;
      case 'drop':return this.track.free;
      case 'brake':return this.brakeTime;
      case 'rebound':return this.reboundTime;
      case 'bounce':return this.bounceTime;
      case 'dock':return 2.6;
      case 'return':return this.liftTime*.75;
      default:return Infinity;
    }
  }
  next(){
    if(this.phase==='lift')return 'tilt';
    if(this.phase==='hold')return this.jolt?'slip':'drop';
    if(this.phase==='brake')return this.high&&!this.lap?'rebound':'bounce';
    return after[this.phase];
  }
  step(dt){
    while(dt>0&&this.phase!=='menu'&&this.phase!=='finish'){
      const len=this.duration, part=Math.min(dt,Math.max(0,len-this.t));
      this.elapsed+=part;this.t+=part;dt-=part;
      if(this.t+1e-10<len){this.sample();break}
      if(this.phase==='drop')this.peak=Math.max(this.peak,this.track.v);
      if(this.phase==='hang')this.primary=plunge(this.top-this.jolt,this.firstStop,.73);
      this.transition(this.next());
    }
  }
  sample(){
    const s=this.t;
    let y=0,v=0;
    switch(this.phase){
      case 'lift':
      case 'return':{
        const up=this.phase==='lift',len=this.duration;
        const accel=this.pull,cruise=this.top/(len-accel);
        const r=Math.min(s,len-s);
        if(r<accel){
          v=cruise*r/accel;
          y=.5*v*r;
          if(s>len*.5)y=this.top-y;
        }else{y=(s-.5*accel)*cruise;v=cruise}
        if(!up){y=this.top-y;v=-v}
        break;
      }
      case 'tilt':
      case 'hold':y=this.top;break;
      case 'slip':{
        // A short drop immediately caught by the secondary latch.
        const u=s/this.slipTime;
        y=this.top-this.jolt*ease(u);
        v=-this.jolt*6*u*(1-u)/this.slipTime;break;
      }
      case 'hang':y=this.top-this.jolt;break;
      case 'drop':y=this.track.from-.5*G*s*s;v=-G*s;break;
      case 'brake':{
        const k=1-s/this.brakeTime;
        y=this.track.to+this.track.stop*k*k;v=-this.track.v*k;break;
      }
      case 'rebound':{
        if(s<this.powered){
          v=this.thrust*s;y=this.firstStop+.5*v*s;
        }else{
          const r=this.reboundTime-s;
          v=G*r;y=this.secondary.from-.5*v*r;
        }
        break;
      }
      case 'bounce':{
        const rate=2*Math.PI/this.bounceTime;
        y=1+.5*this.hop*(1-Math.cos(rate*s));v=.5*this.hop*rate*Math.sin(rate*s);break;
      }
      case 'dock':{
        const u=clamp(s/1.5);y=1-ease(u);v=-4*u*(1-u);break;
      }
    }
    this.speed=v;this.height=y;this.peak=Math.max(this.peak,-v);
  }
}
