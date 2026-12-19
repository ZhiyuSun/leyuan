import * as T from 'three';
import {finish} from './finishes.js';

const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const up=V(0,1,0), sides=[-1,1];
const scarlet=0xd73526, oxblood=0x8e241c, navy=0x233645, iron=0x435463, dark=0x13212d;
const zinc=0x8799a6, alloy=0xc8d5da, amber=0xf5a42c, cream=0xede3cb;
const enamel=finish(new T.MeshPhongMaterial({shininess:22,specular:0x453333}),'enamel');
const steel=finish(new T.MeshPhongMaterial({shininess:48,specular:0x929ba3}),'steel');
const lamps=new T.MeshBasicMaterial();
const cube=new T.BoxGeometry(), pipe=new T.CylinderGeometry(1,1,1,10,1,true);
const cap=new T.CylinderGeometry(1,1,1,8), nut=new T.CylinderGeometry(1,1,1,6);
const pose=f=>new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(f.tangent,f.normal,f.side));

// One instanced draw per section and finish. Separate the station from the
// outdoor batches so the entire loading area can be culled during the run.
function parts(parent){
  const batches=new Map(), model=new T.Object3D();
  function part(shape,c,pos,size,q,mat=enamel){
    const key=shape.uuid+mat.uuid;
    if(!batches.has(key))batches.set(key,{shape,mat,items:[]});
    model.position.copy(pos);
    if(q)model.quaternion.copy(q);else model.quaternion.identity();
    model.scale.copy(size);
    model.updateMatrix();
    batches.get(key).items.push([model.matrix.clone(),new T.Color(c)]);
  }
  const box=(c,pos,w,h,d,q,mat)=>part(cube,c,pos,V(w,h,d),q,mat);
  function rod(c,a,b,r,mat,shape=pipe){
    const dir=b.clone().sub(a), length=dir.length();
    part(shape,c,a.clone().lerp(b,.5),V(r,length,r),
      new T.Quaternion().setFromUnitVectors(up,dir.normalize()),mat);
  }
  function flush(){
    for(const {shape,mat,items} of batches.values()){
      const m=new T.InstancedMesh(shape,mat,items.length);
      items.forEach(([transform,tint],i)=>{m.setMatrixAt(i,transform);m.setColorAt(i,tint)});
      m.receiveShadow=mat!==lamps;
      m.castShadow=mat!==lamps&&!mat.transparent;
      m.computeBoundingSphere();
      parent.add(m);
    }
    batches.clear();
  }
  return {part,box,rod,flush};
}

// Sweep all three tubes through the actual banked frames used for the car.
// The polished running band is part of the rail, sharing its edge positions
// and normals. There is no separate coplanar decal to flicker at speed.
function rails(group,route,p){
  const n=Math.ceil(route.length/.72);
  const frames=Array.from({length:n},(_,i)=>route.at(i*route.length/n));
  function sweep(material,color,profiles){
    const positions=[],normals=[],indices=[];
    for(const [height,lateral,radius,start,end,segments] of profiles){
      const base=positions.length/3;
      for(let i=0;i<n;i++){
        const f=frames[i];
        for(let k=0;k<=segments;k++){
          const a=start+(end-start)*k/segments,y=Math.cos(a),z=Math.sin(a);
          const point=f.offset(height+radius*y,lateral+radius*z);
          const normal=f.normal.clone().multiplyScalar(y).addScaledVector(f.side,z);
          positions.push(point.x,point.y,point.z);
          normals.push(normal.x,normal.y,normal.z);
          if(k===segments)continue;
          const j=base+i*(segments+1)+k,b=base+(i+1)%n*(segments+1)+k;
          indices.push(j,j+1,b,b,j+1,b+1);
        }
      }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
    g.setIndex(indices);
    const m=new T.Mesh(g,material);
    m.material.color.setHex(color);
    m.castShadow=m.receiveShadow=true;
    group.add(m);
  }
  const tau=Math.PI*2, band=.46;
  sweep(finish(new T.MeshPhongMaterial({shininess:30,specular:0x442222}),'enamel'),scarlet,[
    [-.51,0,.225,0,tau,8],...sides.map(d=>[0,d*.58,.076,band,tau-band,8])
  ]);
  sweep(finish(new T.MeshPhongMaterial({shininess:72,specular:0xdde6e9}),'steel'),alloy,
    sides.map(d=>[0,d*.58,.076,-band,band,2]));

  // A folded steel saddle under each pair of running rails.
  const section=new T.Shape();
  section.moveTo(-.65,-.06);
  for(const [z,y] of [[-.65,-.19],[-.19,-.51],[.19,-.51],[.65,-.19],[.65,-.06],[.52,-.06],[.14,-.28],[-.14,-.28],[-.52,-.06]]){
    section.lineTo(z,y);
  }
  const saddle=new T.ExtrudeGeometry(section,{depth:.144,bevelEnabled:false}).translate(0,0,-.072).rotateY(Math.PI/2);
  const ties=Math.round(route.length/1.04);
  for(let i=0;i<ties;i++){
    const f=route.at(i*route.length/ties),q=pose(f);
    p.part(saddle,scarlet,f.point,V(1,1,1),q);
    if(i%3===0)for(const d of sides){
      p.part(nut,zinc,f.offset(-.132,d*.423),V(.034,.068,.034),q,steel);
    }
    if(i%9===0){
      p.rod(oxblood,f.offset(-.51,0).addScaledVector(f.tangent,-.08),
        f.offset(-.51,0).addScaledVector(f.tangent,.08),.27,enamel,cap);
    }
  }
}

// The stair treads stay horizontal, even on the steep part of the lift.
// Handrails and the anti-rollback dogs follow the pitch of the steelwork.
function drive(group,route){
  const p=parts(group),{lift,crest,brake}=route.marks;
  const start=lift-1,end=crest+.35, span=end-start;
  // The chain wraps at the two sprockets. Its alternating links move
  // with the train on the lift, while the ladder and guide rails stay put.
  const pitch=.235, links=Math.ceil(span/pitch);
  const chain=new T.InstancedMesh(cube,steel,links*3);
  chain.instanceMatrix.setUsage(T.DynamicDrawUsage);
  chain.receiveShadow=true;
  const matrix=new T.Matrix4(),sideSize=V(.28,.084,.025),pinSize=V(.083,.074,.216);
  const colors=[zinc,iron,amber,alloy].map(hex=>new T.Color(hex));
  let previous=-1;
  function moveChain(distance){
    const shift=distance/pitch, index=Math.floor(shift);
    for(let i=0;i<links;i++){
      const f=route.at(start+(i+shift-index)*pitch);
      const k=i*3, odd=(i-index)&1;
      matrix.makeBasis(f.tangent,f.normal,f.side).scale(sideSize);
      chain.setMatrixAt(k,matrix.setPosition(f.offset(.046,odd?.071:.094)));
      chain.setMatrixAt(k+1,matrix.setPosition(f.offset(.046,odd?-.071:-.094)));
      matrix.makeBasis(f.tangent,f.normal,f.side).scale(pinSize);
      chain.setMatrixAt(k+2,matrix.setPosition(f.offset(.05,0)));
      if(index!==previous){
        chain.setColorAt(k,colors[odd]);chain.setColorAt(k+1,colors[odd]);
        chain.setColorAt(k+2,colors[(i-index)%5===0?2:3]);
      }
    }
    chain.instanceMatrix.needsUpdate=true;
    if(index!==previous)chain.instanceColor.needsUpdate=true;
    previous=index;
  }
  moveChain(0);
  group.add(chain);
  const steps=Math.ceil(span/.315), walkway=-1.49;
  for(let i=0;i<steps;i++){
    const f=route.at(start+(i+.5)*span/steps);
    const dir=f.tangent.clone().setY(0),depth=dir.length()*span/steps+.026;
    const level=new T.Quaternion().setFromUnitVectors(V(1,0,0),dir.normalize());
    const tread=f.offset(0,walkway);
    p.box(zinc,tread,depth,.057,.76,level,steel);
    p.box(i%8===0?amber:iron,tread.clone().addScaledVector(dir,-depth*.43).addScaledVector(up,.024),
      .029,.018,.76,level);
  }
  const bays=Math.ceil(span/1.55);
  for(let i=0;i<=bays;i++){
    const a=route.at(start+i*span/bays),q=pose(a);
    const post=a.offset(0,-1.88);
    p.rod(iron,a.offset(-.52,0),a.offset(-.1,-1.91),.068,steel);
    p.rod(zinc,post.clone().addScaledVector(up,-.12),post.clone().addScaledVector(up,1.12),.032,steel);
    if(i===bays-10){
      const hinge=post.clone().addScaledVector(up,1.11);
      const bracket=hinge.clone().addScaledVector(a.normal,.46);
      p.rod(zinc,hinge,bracket,.038,steel);
      const plate=bracket.clone().addScaledVector(a.tangent,-.068);
      p.box(iron,plate,.073,.596,1.17,q);
      const sign=placard(1.13,.551,(ctx,w)=>{
        ctx.fillStyle='#ffbc39';ctx.fillRect(0,0,w,192);
        ctx.fillStyle='#1a2730';
        ctx.font='bold 68px "PingFang SC", sans-serif';ctx.fillText('全程坐稳',w/2,78);
        ctx.font='bold 39px Arial, sans-serif';ctx.fillText('STAY SEATED',w/2,142);
        for(const x of [18,w-18])for(const y of [18,174]){
          ctx.beginPath();ctx.arc(x,y,5,0,2*Math.PI);ctx.fill();
        }
      });
      if(sign){
        sign.position.copy(plate).addScaledVector(a.tangent,-.041);
        sign.quaternion.copy(q).multiply(new T.Quaternion().setFromAxisAngle(up,-Math.PI/2));
        group.add(sign);
      }
    }
    if(i%5===0){
      p.box(navy,a.offset(.03,1.055),.28,.18,.19,q);
      p.rod(iron,a.offset(-.44,0),a.offset(-.02,1.055),.044);
      p.box(0xffba4a,a.offset(.116,1.055),.19,.057,.129,q,lamps);
    }
    if(i===bays)break;
    const b=route.at(start+(i+1)*span/bays);
    const middle=route.at(start+(i+.5)*span/bays);
    p.box(navy,middle.offset(-.178,0),span/bays+.025,.277,.226,pose(middle));
    for(const y of [.53,1.12])p.rod(y>1?amber:zinc,post.clone().addScaledVector(up,y),
      b.offset(0,-1.88).addScaledVector(up,y),.033,steel);
    for(const z of [-1.83,-1.16])p.rod(iron,a.offset(-.075,z),b.offset(-.075,z),.071);
    for(const d of sides)p.rod(iron,a.offset(-.035,.096*d),b.offset(-.035,.096*d),.048);
  }
  // Rubber dispatch tyres ahead of the chain and pairs of magnetic fins on
  // the return straight give a clear scale reference near the platform.
  const axle=V(1,0,0);
  for(let s=-16;s<lift-1.75;s+=1.42){
    const f=route.at(s),q=pose(f).multiply(new T.Quaternion().setFromAxisAngle(axle,Math.PI/2));
    p.part(cap,dark,f.offset(-.129,0),V(.231,.25,.231),q);
    p.part(cap,iron,f.offset(-.129,0),V(.142,.275,.142),q,steel);
    p.part(nut,alloy,f.offset(-.129,0),V(.067,.32,.067),q,steel);
    p.box(navy,f.offset(-.24,0),.27,.19,.46,pose(f));
  }
  for(let s=brake+.5;s<route.length-17;s+=1.25){
    const f=route.at(s),q=pose(f);
    p.box(iron,f.offset(-.267,0),.77,.152,.431,q);
    for(const d of sides){
      p.box(navy,f.offset(-.12,.149*d),1.13,.21,.102,q);
      p.box(zinc,f.offset(.025,.149*d),1.09,.14,.042,q,steel);
      p.box(amber,f.offset(-.044,.219*d),.95,.077,.041,q);
    }
  }
  p.flush();
  return moveChain;
}

// Reserve the swept envelope of the passengers, the track and the stairs.
// A point/segment test also catches braces crossing a DIFFERENT pass of the
// route (particularly the approach and exit at the foot of the loop).
function clearance(route){
  const obstacles=[];
  for(let s=0;s<route.length;s+=.58){
    const f=route.at(s);
    obstacles.push([f.point,.84],[f.offset(1.19,0),1.53]);
    if(s>=route.marks.lift-1&&s<route.marks.crest+.5)obstacles.push([f.offset(.47,-1.5),.91]);
  }
  const axis=V(),v=V();
  return (a,b,r)=>{
    axis.subVectors(b,a);
    const lengthSq=axis.lengthSq();
    for(const [pos,radius] of obstacles){
      v.subVectors(pos,a);
      const t=Math.max(0,Math.min(1,v.dot(axis)/lengthSq));
      if(v.addScaledVector(axis,-t).lengthSq()<(radius+r)**2)return false;
    }
    return true;
  };
}

function piers(route,p){
  const free=clearance(route);
  function footing(anchor,base,r){
    const sea=base.y<0,bottom=sea?-3.3:-.1;
    p.box(0x8b8982,V(base.x,(bottom+base.y)/2,base.z),r*4.5,base.y-bottom,r*4.5);
    p.box(iron,base,r*3.64,.17,r*3.64);
    p.rod(navy,base,anchor,r);
    const sleeve=(t,len,radius,c,mat)=>{
      const a=base.clone().lerp(anchor,t);
      const unit=anchor.clone().sub(base).normalize();
      p.rod(c,a,a.clone().addScaledVector(unit,len),radius,mat,cap);
    };
    sleeve(0,.42,r*1.31,iron);
    if(sea)sleeve(.012,.126,r*1.36,amber);
    const count=Math.floor(base.distanceTo(anchor)/9.5);
    for(let i=1;i<=count;i++)sleeve(i/(count+1),.16,r*1.14,zinc,steel);
  }
  // The steep drop and upper arch span two bays per bent, leaving the
  // middle of the loop open when seen from the bay or the front row.
  for(let s=10,spacing;s<route.length-17;s+=spacing){
    const f=route.at(s),top=f.offset(-1.53,0),q=pose(f);
    spacing=top.y>65||(f.tangent.y<-.92&&s<route.marks.valley)?23:11.5;
    if(Math.abs(s-route.marks.loopTop)<27)continue;
    const r=Math.min(.45,.235+.0035*top.y);
    const lateral=f.side.clone().setY(0).normalize();
    const wide=Math.min(11,1.8+top.y*.134);
    const straddle=f.normal.y<.5;
    const legs=[];
    // An inverted section needs a crosshead above it and splayed legs
    // outside the vehicle envelope. Low spans use a simpler single pier.
    for(const d of sides){
      for(const span of straddle?[3.3,5,7.5]:[0,3.3]){
        const anchor=top.clone().addScaledVector(lateral,d*span);
        if(span&&!free(top,anchor,r))continue;
        const base=anchor.clone().addScaledVector(lateral,top.y<9&&!span?0:d*wide);
        base.y=(Math.abs(base.x)>106||base.z<-74||base.z>138)?-1.24:.44;
        // Span the roadway and cables on the roll. On the outbound
        // crossing short piers can still stand beneath the bridge.
        if(top.y>12&&Math.min(base.z,anchor.z,top.z)<-312&&Math.max(base.z,anchor.z,top.z)>-338)continue;
        if(base.y>=anchor.y||!free(anchor,base,r*1.18))continue;
        legs.push({anchor,base});
        if(span)p.rod(navy,top,anchor,r,enamel,cap);
        footing(anchor,base,r);
        break;
      }
      if(legs.length&&top.y<9&&!straddle)break;
    }
    if(!legs.length)continue;
    p.box(oxblood,f.offset(-.684,0),1.16,.156,.67,q);
    p.rod(iron,f.offset(-.7,0),f.offset(-1.65,0),r*1.08,enamel,cap);
    p.box(navy,top,.89,.44,.9,q);
    if(legs.length===2&&top.y>14&&f.normal.y>0){
      const [a,b]=legs;
      const mid=leg=>leg.anchor.clone().lerp(leg.base,.55);
      const l=mid(a),h=mid(b);
      if(free(l,h,.2))p.rod(iron,l,h,.194);
      if(free(a.base,h,.16))p.rod(iron,a.base,h,.148);
      if(free(b.base,l,.16))p.rod(iron,b.base,l,.148);
    }
  }
}

// Backlit enamel fascia. All lettering is drawn once at build time.
function placard(w,h,draw){
  if(typeof document==='undefined')return null;
  const canvas=document.createElement('canvas');
  canvas.height=192;
  const width=canvas.width=Math.round(192*w/h);
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#0e202e';ctx.fillRect(0,0,width,192);
  ctx.textBaseline='middle';ctx.textAlign='center';
  draw(ctx,width);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map}));
}

function stationSigns(station){
  function sign(x,y,z,w,h,draw){
    const plane=placard(w,h,draw);
    if(!plane)return;
    plane.rotation.y=-Math.PI/2;
    plane.position.set(x,y,z);
    station.add(plane);
  }
  sign(6.892,3.47,0,5.1,.87,(ctx,w)=>{
    // Breaking wave cut out of the disc next to the wordmark.
    ctx.fillStyle='#ffab34';
    ctx.beginPath();ctx.arc(125,94,69,0,2*Math.PI);ctx.fill();
    for(let i=0;i<3;i++){
      ctx.beginPath();ctx.moveTo(23,123+i*19);
      ctx.bezierCurveTo(85,136+i*19,108,30+i*19,172,93+i*19);
      ctx.bezierCurveTo(147,81+i*19,138,124+i*19,220,105+i*19);
      ctx.lineWidth=21;ctx.strokeStyle='#0e202e';ctx.stroke();
      ctx.lineWidth=9;ctx.strokeStyle='#63c6d6';ctx.stroke();
    }
    ctx.fillStyle='#fff5da';ctx.font='italic 900 141px Arial, sans-serif';
    ctx.fillText('TIDAL',417,106);
    ctx.fillStyle='#ffb846';ctx.fillRect(646,39,6,114);
    ctx.fillStyle='#fff5da';ctx.font='800 78px "PingFang SC",sans-serif';
    ctx.fillText('海啸过山车',878,103);
  });
  for(const d of sides)sign(6.91,2.48,d*3.69,1.66,.43,(ctx,w)=>{
    ctx.fillStyle='#ffb749';ctx.font='bold 107px "PingFang SC", sans-serif';
    ctx.fillText(d<0?'← 出口  EXIT':'入口  ENTRY →',w*.5,102,w*.9);
  });
  sign(-16.82,3.74,0,4.05,.505,(ctx,w)=>{
    ctx.fillStyle='#fff1ca';ctx.font='bold 111px "PingFang SC", sans-serif';
    ctx.fillText('请保持就座',w*.25,102);
    ctx.fillStyle='#ffb749';ctx.font='bold 85px Arial, sans-serif';
    ctx.fillText('STAY SEATED',w*.725,101);
  });
}

function station(group,route){
  const room=new T.Group();
  room.name='Tidal • loading platform';
  room.position.copy(route.at(0).point);
  group.add(room);
  const p=parts(room);
  const block=(c,x,y,z,w,h,d,mat,q)=>p.box(c,V(x,y,z),w,h,d,q,mat);
  const glass=new T.MeshPhongMaterial({transparent:true,opacity:.37,depthWrite:false,
    specular:0xadcbd1,shininess:65});
  const stripe=new T.Quaternion().setFromAxisAngle(up,-Math.PI*.25);
  const signal=new T.InstancedMesh(cap,lamps,12);
  const lampPlacement=new T.Object3D();
  const face=new T.Quaternion().setFromAxisAngle(V(0,0,1),Math.PI/2);
  let signalCount=0;
  const panel=0xa69c8a, white=0xfff0ca;
  // Closed service level below the platform, with a recess for the bogies.
  block(0x766e65,-4.5,-3.07,0,24.7,3.88,10.38);
  block(dark,-4.5,-1.06,0,25,.14,10.6);
  for(let x=-16;x<8;x+=3){
    block(iron,x,-.865,0,.33,.42,2.1);
    block(navy,x,-.69,0,.55,.17,.66);
  }

  for(const d of sides){
    block(panel,-4.5,-.36,d*3.19,25,1.28,4.44);
    block(zinc,-4.5,.211,d*.974,25,.18,.109,steel);
    block(amber,-4.5,.29,d*1.148,25,.023,.249);
    block(cream,-4.5,.286,d*1.375,25,.011,.059);
    block(navy,-4.5,.06,d*.954,25,.075,.086);
    for(let i=0;i<25;i++){
      const x=-16.5+i;
      block(panel,x,.274,d*3.42,.993,.019,3.97);
      block(white,x,.064,d*.907,.64,.038,.021,lamps);
      for(const dx of [-.375,-.125,.125,.375])block(dark,x+dx,.304,d*1.146,.064,.008,.235,enamel,stripe);
    }
    // Steel columns, knee braces, truss chords and cable trays.
    for(let i=0;i<=5;i++){
      const x=-16.75+i*4.9;
      block(navy,x,2.56,d*5.07,.24,4.56,.28);
      block(iron,x,.55,d*5.07,.43,.54,.51);
      block(amber,x,.83,d*5.07,.45,.07,.53);
      p.rod(iron,V(x,3,d*5.07),V(x,4.74,d*3.43),.098);
      block(navy,x,4.65,d*2.6,.22,.25,5.25);
      for(let j=0;j<5;j++){
        p.rod(zinc,V(x,4.74,d*j),V(x,5.17,d*(j+.5)),.045,steel);
        p.rod(zinc,V(x,5.17,d*(j+.5)),V(x,4.74,d*(j+1)),.045,steel);
      }
      if(i===5)continue;
      const mid=x+2.45;
      block(iron,mid,1.04,d*5.194,4.85,1.50,.076);
      block(0x476a78,mid,2.77,d*5.179,4.85,2.04,.055,glass);
      for(let k=1;k<4;k++)block(navy,x+k*1.225,2.8,d*5.163,.063,2.11,.12);
      for(const h of [1.77,3.8])block(navy,mid,h,d*5.17,4.85,.12,.17);
      block(iron,mid,4.26,d*5.15,4.85,.87,.078);
      for(let j=0;j<5;j++)block(navy,mid,4+j*.14,d*5.064,4.77,.066,.15);
      for(const z of [1.18,3.94]){
        block(navy,mid,4.48,d*z,3.9,.13,.235);
        block(white,mid,4.408,d*z,3.76,.034,.167,lamps);
        for(const dx of [-1.65,1.65])block(zinc,mid+dx,4.84,d*z,.044,.65,.044);
      }
    }
    block(scarlet,-4.5,5.13,d*5.434,25.35,.35,.15);
    block(navy,-4.5,5.11,d*2.69,25.36,.09,.16);
    for(let i=0;i<3;i++)p.rod(iron,V(-17,4.47,d*(2.14+i*.13)),V(8,4.47,d*(2.14+i*.13)),.052,steel);

    // Six train rows with double swing gates. The yellow handrails stop
    // short of each joint so the gates read separately while riding past.
    const rail=d*1.515;
    for(let i=0;i<=6;i++){
      const x=1.125-i*2.25;
      block(navy,x,.927,rail,.116,1.27,.127);
      block(zinc,x,.364,rail,.2,.152,.196,steel);
      block(amber,x,1.553,rail,.142,.071,.155);
      p.rod(zinc,V(x,1.501,rail),V(x,1.501,d*3.41),.037,steel);
      p.rod(zinc,V(x,.289,d*3.41),V(x,1.506,d*3.41),.037,steel);
      if(i===6)continue;
      for(const h of sides){
        const mid=x-1.125+h*.554;
        block(iron,mid,.952,rail,1.057,.752,.042);
        for(const y of [.49,1.411])block(zinc,mid,y,rail,1.076,.065,.078,steel);
        block(zinc,mid-h*.50,.949,rail,.059,.89,.073,steel);
        block(amber,mid,1.281,rail,1.04,.066,.058);
        for(let j=0;j<7;j++)block(dark,mid,.721+.059*j,rail,.734,.024,.05);
      }
    }
    for(const [start,end] of [[-16.8,-12.38],[1.125,7.8]]){
      for(const y of [.746,1.42])p.rod(y>1?amber:zinc,V(start,y,rail),V(end,y,rail),.044,steel);
      for(let i=0;i<=9;i++)p.rod(zinc,V(start+i*(end-start)/9,.289,rail),V(start+i*(end-start)/9,1.418,rail),.028,steel);
      block(iron,(start+end)/2,.395,rail,end-start,.19,.081);
    }
    for(const x of [-16.75,7.76]){
      for(const y of [.72,1.4])p.rod(zinc,V(x,y,rail),V(x,y,d*5.08),.043,steel);
      block(navy,x,1.04,d*1.54,.14,1.51,.15);
    }
  }

  block(0x727a7a,-4.5,5.26,0,25.4,.169,10.95);
  for(let i=-13;i<=13;i++)block(0x4f5a5f,-4.5,5.19,i*.404,25.4,.146,.067);
  // Suspended headboard and a second, approach-facing marker on the return.
  block(navy,7.05,3.47,0,.292,1.01,5.29);
  block(amber,6.88,2.991,0,.06,.041,5.23,lamps);
  block(scarlet,-16.64,3.74,0,.34,.55,10.68);
  for(const d of sides){
    block(navy,7.04,3.27,d*2.51,.189,2.79,.19);
    block(iron,7.02,2.48,d*3.69,.19,.51,1.76);
    block(navy,7.04,3.43,d*4.43,.12,2.02,.12);
    for(const x of [-16.75,7.76]){
      const z=d*1.535;
      block(dark,x,2.019,z,.275,.726,.341);
      for(let i=0;i<3;i++){
        const y=1.802+.22*i;
        p.part(cap,iron,V(x-.15,y,z),V(.112,.06,.112),face,steel);
        lampPlacement.position.set(x-.189,y,z);
        lampPlacement.quaternion.copy(face);
        lampPlacement.scale.set(.085,.023,.085);
        lampPlacement.updateMatrix();
        signal.setMatrixAt(signalCount++,lampPlacement.matrix);
        block(iron,x-.206,y+.101,z,.168,.021,.21);
      }
    }
  }
  stationSigns(room);
  room.add(signal);
  // Dispatch booth: a recessed glazed corner, a button console, instrument
  // vents and a shallow canopy with its own task lighting.
  block(navy,4.53,.739,3.69,2.98,.91,2.7);
  block(zinc,4.53,1.23,3.69,3.09,.094,2.79,steel);
  block(0x436e80,3.095,2.04,3.69,.048,1.57,2.66,glass);
  block(0x436e80,4.53,2.04,2.39,2.89,1.57,.048,glass);
  block(iron,4.53,2.04,4.99,2.89,1.57,.048);
  block(iron,5.965,2.04,3.69,.048,1.57,2.66);
  for(const x of [3.095,4.53,5.965])block(navy,x,2.01,2.39,.091,1.64,.091);
  for(const z of [3.69,4.99])block(navy,3.095,2.01,z,.091,1.64,.091);
  block(scarlet,4.53,2.91,3.69,3.25,.241,2.97);
  block(white,4.53,2.774,2.48,2.85,.046,.083,lamps);
  block(dark,4.48,1.501,2.79,.85,.514,.14);
  block(0x69bcce,4.48,1.51,2.708,.769,.418,.032,lamps);
  for(let i=0;i<6;i++)block(navy,4.384,1.345+i*.063,2.68,.51,.029,.031);
  for(let i=0;i<4;i++){
    const x=3.42+i*.245;
    p.part(cap,[oxblood,amber,0x57dc92,cream][i],V(x,1.304,2.47),V(.054,.093,.054));
  }
  for(let i=0;i<3;i++){
    const x=3.4+i*.944;
    block(navy,x,1.338,-4.495,.926,2.109,.738);
    block(zinc,x,1.379,-4.097,.892,1.94,.076,steel);
    block(dark,x-.262,1.45,-4.035,.053,.241,.093);
    for(let k=0;k<6;k++)block(iron,x,.657+k*.06,-4.045,.61,.023,.044);
    block(amber,x,1.99,-4.051,.41,.147,.019);
  }
  p.flush();
  let last=-1;
  const on=[0x65ffb0,0xffbc31,0xff3932],off=[0x18362a,0x48351f,0x481c1a];
  return indication=>{
    if(indication===last)return;
    for(let i=0;i<signalCount;i++){
      const bulb=i%3;
      const target=i%6<3?0:indication;
      signal.setColorAt(i,new T.Color((bulb===target?on:off)[bulb]));
    }
    signal.instanceColor.needsUpdate=true;
    last=indication;
  };
}

// Paired nozzle banks sweep outwards just ahead of the front row. Each
// droplet keeps its launch velocity under gravity. Derive its age from
// train time so the fountains stop in place when a ride is paused.
function splashdown(group,route,p){
  const origins=[],velocities=[];
  let state=219;
  const random=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
  const {splash}=route.marks;
  for(let i=-10;i<=13;i++){
    const s=splash+2.65*i,{point}=route.at(s);
    for(const side of sides){
      const base=V(point.x+5.8*side,-2.52,point.z);
      p.rod(navy,base,base.clone().addScaledVector(up,.32),.24,enamel,cap);
      p.rod(alloy,base.clone().addScaledVector(up,.27),base.clone().addScaledVector(up,.42),.19,steel,cap);
      const centre=route.timeAt(s);
      for(let k=0;k<460;k++){
        const launch=random()*2.34;
        const sway=-2.55+3.3*T.MathUtils.smoothstep(launch,0,1.35);
        const velocity=12.1+2.5*random()+.55*Math.sin(base.z*.32);
        origins.push(base.x,base.y+.42,base.z,centre-2.05+launch);
        velocities.push(side*(sway+1.8*(random()-.5)),velocity,3.2*(random()-.5),random());
      }
    }
  }
  // Small streaks follow the jet's projected velocity. The wider,
  // translucent billboards behind them form the fine suspended mist.
  const g=new T.InstancedBufferGeometry();
  g.setIndex([0,1,2,0,2,3]);
  g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));
  g.setAttribute('origin',new T.InstancedBufferAttribute(new Float32Array(origins),4));
  g.setAttribute('jet',new T.InstancedBufferAttribute(new Float32Array(velocities),4));
  const clock={value:0},center=route.timeAt(splash);
  const drops=new T.Mesh(g,new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{clock},
    vertexShader:`
      uniform float clock;
      attribute vec4 jet,origin;
      varying vec4 foam;
      varying vec2 uvDrop;
      void main(){
        float t=clock-origin.w;
        if(t<0. || t>2.4){
          gl_Position=vec4(0.,0.,2.,1.);
          return;
        }
        vec3 p=origin.xyz+jet.xyz*t-vec3(0.,4.905*t*t,0.);
        vec4 view=modelViewMatrix*vec4(p,1.);
        vec3 vel=mat3(modelViewMatrix)*(jet.xyz-vec3(0.,9.81*t,0.));
        vec2 drift=vel.xy+view.xy*vel.z/max(.1,-view.z);
        vec2 axis=drift/max(.001,length(drift));
        float mist=step(.75,jet.w);
        float width=mix(.022+.055*(1.-smoothstep(.2,1.5,t)),.35+.14*t,mist);
        float stretch=width+length(drift)*.023;
        view.xy+=axis*position.y*stretch+vec2(axis.y,-axis.x)*position.x*width;
        gl_Position=projectionMatrix*view;
        float a=smoothstep(0.,.06,t)*(1.-smoothstep(1.72,2.4,t))*smoothstep(.35,2.,-view.z);
        vec3 tint=mix(vec3(.32,.58,.72),vec3(1.,.975,.87),jet.w*.52+.48*smoothstep(.1,1.,t));
        foam=vec4(tint,a*mix(.74,.065,mist));
        uvDrop=position.xy;
      }`,
    fragmentShader:`
      varying vec4 foam;
      varying vec2 uvDrop;
      void main(){
        gl_FragColor=vec4(foam.rgb,foam.a*(1.-smoothstep(.0,1.,dot(uvDrop,uvDrop))));
      }`
  }));
  drops.name='Tidal spray';
  drops.frustumCulled=false;
  drops.visible=false;
  group.add(drops);
  return distance=>{
    clock.value=route.timeAt(distance);
    drops.visible=Math.abs(clock.value-center)<3.85;
  };
}

export function buildTrack(group,route){
  const p=parts(group);
  rails(group,route,p);
  const spray=splashdown(group,route,p);
  p.flush();
  const supports=new T.Group();
  supports.name='Tidal piers';
  group.add(supports);
  const columns=parts(supports);
  piers(route,columns);
  columns.flush();
  const moveChain=drive(group,route);
  const lights=station(group,route);
  return (distance,phase,t)=>{
    spray(distance);
    lights(phase==='lock'?(t<1.18?2:t<1.92?1:0):phase==='dock'||phase==='finish'?2:0);
    if(distance>route.marks.lift-33&&distance<route.marks.crest+10)moveChain(distance);
  };
}
