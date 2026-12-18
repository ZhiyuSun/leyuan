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
  arc(0,57,20);
  slope(69-13*(1-Math.cos(57*rad)),57);
  arc(57,0,-13);
  mark('crest');
  arc(0,-76,-13);
  slope(4+43*(1-Math.cos(76*rad)),-76);
  arc(-76,0,43);
  mark('valley');
  const z=knots.at(-1).z-6;
  line(84,4,z);
  mark('loop');
  // Teardrop loop. The broad entry carries the highest speed. The lateral
  // shift separates entry and exit, with zero cross-slope at both ends.
  const loop=t=>{
    const a=t*2*pi;
    // Integrate the local radius R(a) = 24 + 10 cos(a) + 2.5 cos²(a).
    const c=Math.cos(a),s=Math.sin(a);
    const h=24*(1-c)+5*s*s+2.5*(1-c**3)/3;
    const advance=24*s+5*(a+s*c)+2.5*(s-s**3/3);
    return [84-13*t**3*(10-15*t+6*t*t),4+h,z-advance];
  };
  piece(950,t=>loop(t/2));mark('loopTop');
  piece(950,t=>loop(.5+t/2));mark('loopEnd');
  const turnZ=z-10*pi-6;
  line(71,4,turnZ);
  piece(1900,t=>[17+54*Math.cos(pi*t),4+25*Math.sin(pi*t)**2,turnZ-54*Math.sin(pi*t)]);
  mark('hills');
  piece(1400,t=>[-37,4+21*Math.sin(pi*t)**2+t*t*(3-2*t),turnZ+(-103-turnZ)*t]);
  mark('bend');
  piece(800,t=>[4-41*Math.cos(pi*t/2),5,-103+41*Math.sin(pi*t/2)]);
  mark('straight');
  line(42,5,-62);
  marks.brake=length-43;
  marks.air=(marks.hills+marks.bend)/2;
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
      q=Math.min(3.3*s,(6.5-1.65*ease((s-m.lift+13)/13)-1.55*ease((s-m.crest+9)/14))**2);
    }else{
      const drag=s<m.loopEnd?.00074:.0023;
      q=v[i-1]**2*(1-drag*ds)+2*G*(massY[i-1]-massY[i%count])-.24*ds;
      if(remain<98)q=Math.min(q,17**2+5.4*(remain-43));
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
    if(s>=m.loop-6&&s<=m.loopEnd+6)return new Vector3(1,0,0).projectOnPlane(tangent[i]).normalize();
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
    return baseSide[i].clone().applyAxisAngle(tangent[i],angle/(66*66));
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
