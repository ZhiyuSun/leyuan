import {Vector3} from 'three';
import {clamp, ease} from './motion.js';

const G=9.81, pi=Math.PI, rad=pi/180, spacing=.2;

// Lay out the centreline in metres. X is east along the platform, -Z is out to sea.
function layout(){
  const knots=[new Vector3(42,5,-62)], marks={};
  let length=0;
  function mark(name){marks[name]=length}
  function piece(n,curve){
    for(let i=1;i<=n;i++){
      const point=new Vector3(...curve(i/n));
      length+=point.distanceTo(knots.at(-1));knots.push(point);
    }
  }
  function line(x,y,z){
    const a=knots.at(-1);
    piece(Math.ceil(a.distanceTo(new Vector3(x,y,z))/.1),t=>[a.x+t*(x-a.x),a.y+t*(y-a.y),a.z+t*(z-a.z)]);
  }
  line(63,5,-62);
  piece(500,t=>[63+21*Math.sin(t*pi/2),5,-83+21*Math.cos(t*pi/2)]);
  mark('lift');
  // Vertical profile with tangent arcs, in the plane of the chain.
  function arc(a,b,r){
    const start=knots.at(-1);
    piece(650,t=>{
      const theta=(a+t*(b-a))*rad;
      return [84,start.y+r*(Math.cos(a*rad)-Math.cos(theta)),start.z-r*(Math.sin(theta)-Math.sin(a*rad))];
    });
  }
  function slope(y,angle){const p=knots.at(-1);line(84,y,p.z-(y-p.y)/Math.tan(angle*rad))}
  // The climb and backwards-facing part of the plunge share a vertical
  // plane. The 104° tangent points back under the crest before the pullout.
  const roof=180, descent=-104, floor=1.8;
  arc(0,68,28);
  slope(roof-19*(1-Math.cos(68*rad)),68);
  arc(68,0,-19);
  mark('crest');
  // Open the radius as the train gains speed. Approximate the centre of
  // mass 4.5 m behind the nose while designing this part of the vertical
  // profile. The speed solver below then samples all six cars exactly.
  const summit=knots.at(-1),da=-descent*rad/1200;
  let drop=0,advance=0;
  piece(1200,t=>{
    const a=-descent*rad*t-da/2;
    const speedHead=3.3**2/G+2*drop-9*Math.sin(a);
    const radius=Math.max(15,speedHead/(.74+Math.cos(a)));
    drop+=radius*Math.sin(a)*da;
    advance+=radius*Math.cos(a)*da;
    return [84,roof-drop,summit.z-advance];
  });
  mark('under');
  slope(floor+101*(1-Math.cos(descent*rad)),descent);
  arc(descent,0,101);
  mark('valley');
  // Pass below traffic on the outbound leg. The same deck will be
  // visible from overhead, through the roll, on the way back to the park.
  line(84,floor,-325);mark('bridgeLow');
  const z=-353;
  line(84,floor,z);
  mark('loop');
  // Teardrop loop, integrating R(a) = 54 + 28 cos(a) + 9 cos²(a).
  // The sideways displacement separates the two near-vertical passes.
  const loop=t=>{
    const a=t*2*pi;
    const c=Math.cos(a),s=Math.sin(a);
    const h=54*(1-c)+14*s*s+3*(1-c**3);
    const advance=54*s+14*(a+s*c)+9*(s-s**3/3);
    return [84-14*t**3*(10-15*t+6*t*t),floor+h,z-advance];
  };
  piece(2100,t=>loop(t/2));mark('loopTop');
  piece(2100,t=>loop(.5+t/2));mark('loopEnd');
  const turnZ=-481;
  line(70,floor,turnZ);
  mark('wall');
  // A pair of clothoid transitions spreads the bank over the approach
  // to the far-side horseshoe and gives the centre a near-vertical wall.
  const N=2100,turn=[],r=.12;
  let x=0,along=0;
  for(let i=0;i<N;i++){
    const u=(i+.5)/N;
    const blend=u<r?u*u/(2*r):u>1-r?1-r-(1-u)**2/(2*r):u-r/2;
    const angle=pi*blend/(1-r);
    x+=Math.sin(angle);along-=Math.cos(angle);
    turn.push([x,along]);
  }
  const scale=107/x;
  piece(N,t=>{
    const [dx,dz]=turn[Math.round(t*N)-1];
    return [70-dx*scale,floor+8*Math.sin(t*pi)**2,turnZ+dz*scale];
  });
  mark('hills');
  const hill=t=>[-37,floor+53*Math.sin(pi*t)**2,turnZ+312*t];
  piece(1600,t=>hill(t/2));mark('air');
  piece(1600,t=>hill(.5+t/2));
  mark('splash');
  piece(720,t=>[-37,floor+(5-floor)*ease(t),-169+66*t]);
  mark('bend');
  piece(800,t=>[4-41*Math.cos(pi*t/2),5,-103+41*Math.sin(pi*t/2)]);
  mark('straight');
  line(42,5,-62);
  marks.brake=length-43;

  return {knots,length,marks};
}

export function makeRoute(){
  const {knots,length,marks:m}=layout();
  const count=Math.round(length/spacing), ds=length/count;
  const wrap=i=>(i%count+count)%count;
  const table=fn=>Array.from({length:count},(_,i)=>fn(i));
  // Resample by arc length before rounding the joins into curvature transitions.
  let j=0,total=0;
  const raw=table(i=>{
    let d=knots[j].distanceTo(knots[j+1]);
    while(total+d<i*ds){total+=d;j++;d=knots[j].distanceTo(knots[j+1])}
    return knots[j].clone().lerp(knots[j+1],(i*ds-total)/d);
  });
  const p=table(i=>{
    const v=new Vector3();let weight=0;
    for(let k=-42;k<=42;k++){
      const w=Math.exp(-.5*(k*ds/2.65)**2);
      v.addScaledVector(raw[wrap(i+k)],w);weight+=w;
    }
    return v.multiplyScalar(1/weight);
  });
  const tangent=table(i=>p[wrap(i+1)].clone().sub(p[wrap(i-1)]).normalize());
  const curvature=table(i=>tangent[wrap(i+1)].clone().sub(tangent[wrap(i-1)]).multiplyScalar(.5/ds));
  const top=Math.max(...p.map(v=>v.y));
  // Gravity acts on the whole train: the nose hangs over the edge while the
  // last few cars are still on the incline. Resistance includes speed² drag.
  const massY=table(i=>{
    let y=0;
    for(let car=0;car<6;car++)y+=p[wrap(i-Math.round(2.25*car/ds))].y;
    return y/6;
  });
  const v=[0],time=[0];
  for(let i=1;i<=count;i++){
    const s=i*ds,remain=length-s;
    let q;
    if(s<m.crest+5.6){
      const chain=6.5+6.3*ease((s-m.lift)/44)-9.5*ease((s-m.crest+38)/42);
      q=Math.min(3.3*s,chain*chain);
    }else{
      const drag=s<m.loopEnd?.00074:s<m.hills?.00185:.00119;
      q=v[i-1]**2*(1-drag*ds)+2*G*(massY[i-1]-massY[i%count])-.24*ds;
      if(remain<165)q=Math.min(q,17**2+10.8*(remain-43));
      if(remain<=43)q=Math.min(17**2,3.2**2+9.6*Math.max(0,remain-13.95));
      if(remain<4.3)q=Math.min(q,2.4*remain);
    }
    v[i]=Math.sqrt(Math.max(q,0));
    time[i]=time[i-1]+2*ds/(v[i-1]+v[i]);
  }
  const baseSide=table(i=>{
    const s=i*ds;
    // Through both verticals use a fixed transverse reference. A world-up
    // lookAt would flip the rider twice and erase the actual inversion.
    if(s>=m.crest-6&&s<=m.loopEnd+6)return new Vector3(1,0,0).projectOnPlane(tangent[i]).normalize();
    return tangent[i].clone().cross(new Vector3(0,1,0)).normalize();
  });
  const force=table(i=>curvature[i].clone().multiplyScalar(v[i]**2/G).add(new Vector3(0,1,0)));
  const bank=table(i=>{
    const s=i*ds;
    if(s>=m.lift&&s<=m.loopEnd)return 0;
    const up=baseSide[i].clone().cross(tangent[i]);
    return clamp(Math.atan2(force[i].dot(baseSide[i]),Math.max(.2,force[i].dot(up))),-1.27,1.27);
  });
  const side=table(i=>{
    let angle=0;
    for(let k=-65;k<=65;k++)angle+=bank[wrap(i+k)]*(66-Math.abs(k));
    const roll=2*pi*ease((i*ds-m.air+57)/114);
    return baseSide[i].clone().applyAxisAngle(tangent[i],angle/(66*66)+roll);
  });

  function at(distance){
    const u=distance/ds,i=wrap(Math.floor(u)),j=wrap(i+1),f=u-Math.floor(u);
    const point=p[i].clone().lerp(p[j],f),dir=tangent[i].clone().lerp(tangent[j],f).normalize();
    const right=side[i].clone().lerp(side[j],f).projectOnPlane(dir).normalize();
    const normal=right.clone().cross(dir);
    const g=force[i].clone().lerp(force[j],f);
    return {point,tangent:dir,side:right,normal,load:g.dot(normal),lateral:g.dot(right),
      offset:(y=0,x=0)=>point.clone().addScaledVector(normal,y).addScaledVector(right,x)};
  }
  function travel(seconds){
    if(seconds<=0)return {distance:0,speed:0};
    if(seconds>=time[count])return {distance:length,speed:0};
    let a=0,b=count;
    while(a+1<b){
      const mid=(a+b)>>1;
      if(time[mid]>seconds)b=mid;else a=mid;
    }
    const dt=seconds-time[a],speed=v[a]+(v[b]-v[a])*dt/(time[b]-time[a]);
    return {distance:a*ds+(v[a]+speed)*dt/2,speed};
  }
  function timeAt(s){
    const u=clamp(s/length)*count,i=Math.min(count-1,Math.floor(u));
    return time[i]+(time[i+1]-time[i])*(u-i);
  }
  return {at,travel,timeAt,marks:m,length,top,maxV:Math.max(...v),duration:time[count]};
}
