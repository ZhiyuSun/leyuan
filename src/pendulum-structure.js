import * as T from 'three';
import {finish} from './finishes.js';

const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const {sin,cos,PI}=Math,tau=2*PI,sides=[-1,1];
const up=V(0,1),yaw=a=>new T.Quaternion().setFromAxisAngle(up,a);
const polar=(a,r,y)=>V(r*sin(a),y,r*cos(a));
const petrol=0x094451,teal=0x107277,jade=0x19a199,navy=0x193140,dark=0x0e2028;
const alloy=0xc2d3d4,zinc=0x78909a,slate=0x445563,gold=0xf2a127;
const warm=0xffda80,white=0xfff2d7,ice=0x7cf6ec;
const paint=finish(new T.MeshPhongMaterial({vertexColors:true,shininess:28,specular:0x414646}),'enamel');
const metal=finish(new T.MeshPhongMaterial({vertexColors:true,shininess:53,specular:0x888b8c}),'steel');
const glow=new T.MeshBasicMaterial({vertexColors:true});
const cube=new T.BoxGeometry();
const pipe=new T.CylinderGeometry(1,1,1,8,1,true);
const nut=new T.CylinderGeometry(1,1,1,6);
const sleeve=new T.CylinderGeometry(1,1,1,16);
const drum=new T.CylinderGeometry(1,1,1,36);
const deckHeight=2.28,deckRadius=9.6;

// Bake the fittings directly into the local coordinates of each moving
// assembly. Only the fixed structure may write to the park's static shadow map.
function fabrication(group,fixed=false){
  const batches=new Map();
  const point=V(),normal=V();
  function add(geometry,color,position,size,q,material=paint){
    if(!batches.has(material))batches.set(material,{xyz:[],normal:[],tint:[],index:[]});
    const b=batches.get(material),base=b.xyz.length/3,c=new T.Color(color);
    const p=geometry.attributes.position,n=geometry.attributes.normal;
    for(let i=0;i<p.count;i++){
      point.fromBufferAttribute(p,i).multiply(size);
      normal.fromBufferAttribute(n,i).divide(size).normalize();
      if(q){point.applyQuaternion(q);normal.applyQuaternion(q)}
      point.add(position);
      b.xyz.push(point.x,point.y,point.z);
      b.normal.push(normal.x,normal.y,normal.z);
      b.tint.push(c.r,c.g,c.b);
    }
    for(const i of geometry.index.array)b.index.push(i+base);
  }
  const box=(c,x,y,z,w,h,d,m,q)=>add(cube,c,V(x,y,z),V(w,h,d),q,m);
  function rod(c,a,b,r,m,profile=pipe){
    const dir=b.clone().sub(a),len=dir.length();
    const q=new T.Quaternion().setFromUnitVectors(up,dir.normalize());
    add(profile,c,a.clone().lerp(b,.5),V(r,len,r),q,m);
  }
  const disk=(c,y,r,h,m)=>add(drum,c,V(0,y),V(r,h,r),null,m);
  function rim(c,y,r,section,m){
    const hoop=new T.TorusGeometry(r,section,8,120).rotateX(PI/2);
    add(hoop,c,V(0,y),V(1,1,1),null,m);
  }
  function flush(){
    for(const [m,b] of batches){
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(b.xyz,3));
      g.setAttribute('normal',new T.Float32BufferAttribute(b.normal,3));
      g.setAttribute('color',new T.Float32BufferAttribute(b.tint,3));
      g.setIndex(b.index);
      const mesh=new T.Mesh(g,m);
      mesh.castShadow=fixed&&m!==glow;
      mesh.receiveShadow=m!==glow;
      group.add(mesh);
    }
    batches.clear();
  }
  return {add,box,rod,disk,rim,flush};
}

// Four raked steel legs, anchored well outside the rotating seats. Service
// platforms, motor casings and both bearing housings stay on these towers.
function towers(p){
  const {box,rod}=p;
  const leg=new T.CylinderGeometry(.78,1,1,24,1,true);
  for(const side of sides){
    const x=10.86*side;
    const bearing=V(x,42,0);
    for(const end of sides){
      const X=15.28*side,Z=18.18*end;
      const foot=V(X,1.14,Z);
      const along=(t,dx=0,dz=0)=>foot.clone().lerp(bearing,t).add(V(dx*side,0,dz*end));
      box(0x898a82,X,.42,Z,3.96,.84,4.25);
      box(0xbbb8ad,X,.939,Z,3.49,.21,3.78);
      box(navy,X,1.113,Z,3.2,.172,3.43);
      for(const u of sides)for(const v of [-1.3,-.54,.54,1.3]){
        rod(zinc,V(X+1.32*u,1.184,Z+v),V(X+1.32*u,1.36,Z+v),.104,metal,nut);
      }
      rod(teal,foot,bearing,1.036,paint,leg);
      rod(petrol,along(-.007),along(.048),1.209,paint,sleeve);
      rod(gold,along(.043),along(.049),1.247,paint,sleeve);
      for(const t of [.079,.265,.464,.687,.876]){
        const r=1.153-.213*t;
        rod(navy,along(t-.005),along(t+.005),r,paint,sleeve);
        rod(zinc,along(t-.002),along(t+.002),r+.017,metal,sleeve);
      }
      // Inset linear luminaires and a continuous cable conduit up the legs.
      for(const u of sides){
        rod(petrol,along(.053,u*1.028),along(.93,u*.835),.112);
        for(let i=0;i<14;i++){
          const t=.058+i*.061;
          rod(i%4===0?warm:ice,along(t,u*(1.134-t*.203)),along(t+.057,u*(1.122-t*.203)),.049,glow);
        }
      }
      rod(zinc,along(.057,.53,.96),along(.954,.53,.694),.078,metal);
      if(end===1){
        // Access ladder on the rear legs.
        for(const d of sides)rod(zinc,along(.054,.35*d,1.29),along(.93,.35*d,1.04),.045,metal);
        for(let j=0;j<104;j++){
          const t=.057+j*.00842,z=1.309-t*.285;
          rod(alloy,along(t,-.35,z),along(t,.35,z),.03,metal);
          if(j%8===0)rod(slate,along(t,0,.65),along(t,0,z),.065);
        }
      }
      const marker=along(.214,0,-1.065);
      const slope=new T.Quaternion().setFromUnitVectors(up,bearing.clone().sub(foot).normalize());
      const panel=(c,y,z,w,h,d)=>{
        const center=V(0,y,-z*end).applyQuaternion(slope).add(marker);
        p.add(cube,c,center,V(w,h,d),slope);
      };
      panel(navy,0,0,.97,1.92,.25);
      for(let i=-2;i<=2;i++)panel(i%2?gold:alloy,i*.334,.122,.86,.25,.039);
    }
    // Tie the two legs together with a Warren truss.
    for(const h of [16.85,18.14]){
      const X=side*(15.28-4.42*(h-1.14)/40.86);
      rod(h<18?petrol:teal,V(X,h,-11.23),V(X,h,11.23),h<18?.333:.207,paint,sleeve);
    }
    for(let i=0;i<12;i++){
      const z=-10.8+i*1.8;
      rod(zinc,V(13.58*side,16.85,z),V(13.44*side,18.14,z+.9),.102,metal);
      rod(zinc,V(13.44*side,18.14,z+.9),V(13.58*side,16.85,z+1.8),.102,metal);
    }
    box(warm,13.21*side,16.87,0,.062,.092,20.87,glow);
    box(petrol,11.84*side,39.31,0,6.43,.58,7.15);
    box(zinc,11.84*side,39.66,0,6.56,.132,7.19,metal);
    for(const d of sides){
      const z=3.51*d;
      for(let j=0;j<6;j++)box(zinc,side*(8.74+j*1.24),40.35,z,.07,1.38,.07,metal);
      for(const y of [40.38,41.01])box(gold,11.84*side,y,z,6.36,.064,.067);
      rod(petrol,V(side*11.18,37.71,d*2.02),V(side*14.43,39.19,d*3),.184);
      box(white,11.84*side,39.31,z+d*.09,5.85,.09,.061,glow);
    }
    for(const y of [40.38,41.01])box(gold,14.94*side,y,0,.067,.064,7.05);
    for(const [c,a,b,r,m] of [
      [navy,9.1,12.74,2.49],[alloy,9.0,9.27,2.58,metal],[teal,12.61,13.34,2.23],
      [zinc,13.32,13.57,2.17,metal],[petrol,13.52,13.74,1.92],
      [warm,13.74,13.78,1.74,glow],[navy,13.77,13.88,1.63],
      [zinc,13.88,14.04,1.14,metal],[gold,14.03,14.17,.78]
    ])rod(c,V(side*a,42),V(side*b,42),r,m,drum);
    for(let i=0;i<20;i++){
      const a=tau*i/20;
      const at=t=>V(side*t,42+1.99*cos(a),1.99*sin(a));
      rod(alloy,at(13.56),at(13.71),.107,metal,nut);
    }
    for(const d of sides){
      const z=2.27*d;
      rod(slate,V(10.43*side,41.61,z),V(13.1*side,41.61,z),.736,metal,sleeve);
      for(let j=0;j<8;j++){
        const x=side*(11.51+.194*j);
        rod(petrol,V(x,41.61,z),V(x+side*.091,41.61,z),.811,paint,sleeve);
      }
      rod(zinc,V(13*side,41.61,z),V(13.31*side,41.61,z),.79,metal,sleeve);
    }
    box(navy,x,44.51,0,1.39,.27,1.14);
    rod(0xff4626,V(x,44.63),V(x,45.04),.216,glow,sleeve);
  }
}

function swingArm(arm){
  const p=fabrication(arm),{rod,box,disk}=p;
  rod(slate,V(-9.48),V(9.48),1.08,metal,drum);
  for(const side of sides){
    const axle=t=>V(t*side);
    for(const [a,b,r,c,m] of [[8.43,9.01,1.82,petrol],[8.29,8.51,1.51,alloy,metal],
      [7.98,8.32,1.38,teal],[2.19,7.79,1.174,petrol],[2.01,2.43,1.69,zinc,metal],
      [1.79,2.08,1.88,gold],[0,1.83,2.02,teal]]){
      rod(c,axle(a),axle(b),r,m,drum);
    }
    for(let i=0;i<12;i++){
      const a=i*tau/12;
      rod(zinc,V(side*2.4,1.43*cos(a),1.43*sin(a)),V(side*2.57,1.43*cos(a),1.43*sin(a)),.106,metal,nut);
    }
    // Twin tapered chords carry the load into the slewing bearing.
    const at=(t,x=0,z=0)=>V(side*(1.46-.73*t+x),-1.12-34.46*t,z);
    rod(teal,at(0),at(1),.532,paint,sleeve);
    for(const d of sides)rod(alloy,at(0,-.036,d*.445),at(1,-.036,d*.445),.171,metal);
    for(let i=0;i<9;i++){
      const a=i/9,b=(i+1)/9;
      rod(navy,at(a-.002),at(a+.008),.601,paint,sleeve);
      rod(warm,at(a+.009,.507),at(b-.006,.507),.078,glow);
      const d=i%2?1:-1;
      const dest=at(b,0,-.145*d);dest.x*=-1;
      rod(i%2?jade:petrol,at(a,0,-.145*d),dest,.181);
      for(const z of [-.612,.612])rod(ice,at(a+.016,-.06,z),at(b-.016,-.06,z),.051,glow);
    }
    rod(petrol,V(side*4.8,-.75),at(.195),.335,paint,sleeve);
    rod(slate,at(.82),V(1.52*side,-36.88),.278,metal,sleeve);
  }
  box(teal,0,-1.56,0,3.33,1.63,1.69);
  box(petrol,0,-34.33,0,1.79,2.94,1.07);
  for(const [y,r,h,c,m] of [
    [-35.38,1.27,.58,zinc,metal],[-35.83,1.48,.44,navy],
    [-36.87,1.57,1.68,teal],[-37.74,1.798,.24,petrol],
    [-37.94,1.774,.14,warm,glow],[-38.12,1.68,.24,slate,metal],
    [-38.33,1.295,.25,navy]
  ])disk(c,y,r,h,m);
  for(let i=0;i<24;i++){
    const a=tau*i/24;
    p.add(cube,i%3?petrol:alloy,polar(a,1.574,-36.86),V(.166,1.378,.144),yaw(a));
  }
  p.flush();
}

function turntable(ring){
  const p=fabrication(ring),{rim,disk,rod,add}=p;
  disk(petrol,.104,1.735,1.023);
  disk(alloy,.36,1.945,.212,metal);
  disk(teal,-.351,2.034,.183);
  disk(warm,-.449,1.843,.041,glow);
  disk(navy,-.483,1.763,.048);
  rim(teal,-.137,5.45,.157);
  rim(zinc,.46,5.34,.081,metal);
  rim(navy,-.197,3.884,.105);
  rim(ice,-.263,5.392,.036,glow);
  for(let i=0;i<40;i++){
    const a=tau*i/40;
    // Steel lugs meet the seat carrier at the two attachment points.
    add(cube,petrol,polar(a,5.45,-.076),V(.618,.227,.343),yaw(a));
    rod(slate,polar(a,5.433,-.11),polar(a,5.34,.46),.082,metal);
    rod(zinc,polar(a,3.87,-.19),polar(a,5.38,.412),.068,metal);
    rod(i%5?white:warm,polar(a,4.921,-.224),polar(a,5.319,-.224),.056,glow);
    if(i%2===0){
      rod(teal,polar(a,1.43,.05),polar(a,5.47,-.133),.152,paint,sleeve);
      rod(petrol,polar(a,1.7,.396),polar(a,3.92,-.171),.107);
      rod(gold,polar(a,1.836,.361),polar(a,1.836,.525),.073,metal,nut);
    }else{
      for(const d of sides)rod(teal,polar(a+d*PI/20,3.85,-.16),polar(a,5.46,-.134),.112);
    }
  }
  p.flush();
}

// Mipmapped wear, expansion joints, grip strips and recessed fasteners keep
// the deck readable from eye level without thousands of individual meshes.
function print(w,h,draw){
  if(typeof document==='undefined')return null;
  const page=document.createElement('canvas');
  page.width=w;page.height=h;
  draw(page.getContext('2d'),w,h);
  const map=new T.CanvasTexture(page);
  map.anisotropy=8;map.colorSpace=T.SRGBColorSpace;
  return map;
}

function wear(ctx,w,h){
  let seed=34;
  const next=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(let i=0;i<67000;i++){
    ctx.fillStyle=i%2?'#f4ffff17':'#161c2718';
    ctx.fillRect(next()*w,next()*h,1+next()*4,1+next());
  }
}

function deckPrint(ctx,w){
  const r=w/2;
  ctx.translate(r,r);
  ctx.fillStyle='#374851';ctx.fillRect(-r,-r,w,w);
  const band=(color,radius,width)=>{
    ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();
    ctx.arc(0,0,radius,0,tau);ctx.stroke();
  };
  band('#162f39',437,38);band('#1f7774',324,178);
  band('#b5b9ae',375,4);band('#143948',300,9);
  band('#889899',740,488);
  for(let i=0;i<40;i++){
    ctx.save();ctx.rotate(-i*tau/40);
    ctx.fillStyle=i%2?'#cdd8d127':'#242d3615';
    ctx.beginPath();ctx.arc(0,0,r-4,-PI/2-PI/40,-PI/2+PI/40);
    ctx.arc(0,0,493,-PI/2+PI/40,-PI/2-PI/40,true);ctx.fill();
    ctx.rotate(PI/40);
    ctx.fillStyle='#1e3340';ctx.fillRect(-1.6,-r,3.2,r-491);
    ctx.fillStyle='#dbe8e285';ctx.fillRect(2,-r,1.5,r-494);
    for(const y of [514,632,762,885,965])for(const x of [-9,9]){
      ctx.fillStyle='#293b40';ctx.beginPath();ctx.arc(x,-y,3.8,0,tau);ctx.fill();
      ctx.fillStyle='#c6d1cc';ctx.fillRect(x-2,-y-3,4,2);
    }
    ctx.restore();
  }
  // Alternating rows of raised tread, with a shadow on the lower edge.
  ctx.save();ctx.rotate(PI/4);
  for(let y=-928;y<928;y+=9)for(let x=-928;x<928;x+=12){
    if(x*x+y*y>919**2||x*x+y*y<520**2)continue;
    const u=x+(y%2?6:0);
    ctx.fillStyle='#30434d79';ctx.fillRect(u,y,6,2.5);
    ctx.fillStyle='#dfeae691';ctx.fillRect(u,y-1,6,1);
  }
  ctx.restore();
  band('#d9d7ba',792,5);band('#ffb83e',824,41);band('#143743',968,76);band('#e9aa39',1013,18);
  for(let i=0;i<200;i++){
    ctx.save();ctx.rotate(i*tau/200);
    ctx.fillStyle='#152931';ctx.transform(1,0,-.39,1,-321,0);
    ctx.fillRect(-6,-843,12,38);ctx.restore();
  }
  ctx.font='bold 55px Arial';ctx.textAlign='center';ctx.textBaseline='middle';
  for(let i=0;i<40;i++){
    ctx.save();ctx.rotate(-i*tau/40);
    ctx.fillStyle='#fff4cf';ctx.fillText(String(i+1).padStart(2,'0'),0,-968);
    ctx.fillStyle='#f0c061';ctx.beginPath();ctx.moveTo(-19,-905);ctx.lineTo(19,-905);ctx.lineTo(0,-876);ctx.fill();
    ctx.restore();
  }
  ctx.translate(-r,-r);wear(ctx,w,w);
}

function pavement(ctx,w,h){
  ctx.fillStyle='#858783';ctx.fillRect(0,0,w,h);
  for(let i=0;i<10;i++)for(let j=0;j<12;j++){
    const x=i*w/10,y=j*h/12;
    ctx.fillStyle='#464e51';ctx.fillRect(x,y,w/10-1,h/12-1);
    ctx.fillStyle=['#9c9c91','#92948d','#9b998f','#929692'][(13*i+3*j)%4];
    ctx.fillRect(x+2,y+2,w/10-3,h/12-3);
  }
  ctx.save();ctx.translate(w/2,h/2);
  ctx.strokeStyle='#3e5352';ctx.lineWidth=29;
  ctx.beginPath();ctx.arc(0,0,418,0,tau);ctx.stroke();
  ctx.lineWidth=5;ctx.strokeStyle='#ffc866';ctx.stroke();
  ctx.setLineDash([34,18]);ctx.strokeRect(-336,-825,672,1650);
  ctx.restore();wear(ctx,w,h);
}

function identity(ctx,w,h){
  const g=ctx.createLinearGradient(0,0,0,h);
  g.addColorStop(0,'#104650');g.addColorStop(1,'#09222e');
  ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  ctx.save();ctx.translate(172,143);ctx.rotate(-.43);
  ctx.fillStyle='#1eb7ac';ctx.beginPath();ctx.arc(0,0,92,0,tau);ctx.fill();
  ctx.lineWidth=12;ctx.strokeStyle='#ffbf4c';ctx.beginPath();
  ctx.ellipse(0,0,144,44,0,0,tau);ctx.stroke();
  ctx.fillStyle='#fff0bd';ctx.beginPath();ctx.arc(135,14,14,0,tau);ctx.fill();
  ctx.restore();ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillStyle='#fff4db';ctx.font='900 202px Arial, sans-serif';ctx.fillText('ORBIT',657,156,642);
  ctx.fillStyle='#ffbc37';ctx.fillRect(1025,48,5,194);
  ctx.fillStyle='#fff4db';ctx.font='bold 110px "PingFang SC", sans-serif';ctx.fillText('深空大摆锤',1365,121,557);
  ctx.font='bold 42px Arial';ctx.fillStyle='#85d7cd';ctx.fillText('G I A N T   P E N D U L U M',1365,217,538);
}

function landing(group,p){
  const slab=new T.Mesh(new T.PlaneGeometry(38.4,46.08).rotateX(-PI/2),
    new T.MeshLambertMaterial({map:print(1536,1844,pavement)}));
  slab.position.y=.045;slab.receiveShadow=true;group.add(slab);
  const deck=new T.Group();
  deck.name='Retractable boarding floor';group.add(deck);
  const top=new T.Mesh(new T.CircleGeometry(deckRadius,160).rotateX(-PI/2),
    finish(new T.MeshPhongMaterial({map:print(2048,2048,deckPrint),shininess:18,specular:0x454b4a}),'steel'));
  top.receiveShadow=true;deck.add(top);
  const frame=fabrication(deck);
  frame.add(new T.CylinderGeometry(1,1,1,160),navy,V(0,-.14),V(deckRadius,.267,deckRadius));
  frame.rim(gold,-.075,deckRadius,.049);
  for(const d of sides)frame.box(zinc,d*9.557,-.031,0,.238,.078,1.94,metal);
  for(let i=0;i<80;i++){
    const a=tau*i/80;
    frame.add(cube,i%5?warm:white,polar(a,9.601,-.195),V(.526,.047,.022),yaw(a),glow);
  }
  frame.flush();
  p.add(new T.CylinderGeometry(1,1,1,144),slate,V(0,.1),V(9.9,.149,9.9));
  const skirt=new T.Mesh(new T.CylinderGeometry(9.28,9.28,1,120,1,true).translate(0,.5,0),
    new T.MeshPhongMaterial({color:0x213841,shininess:19}));
  skirt.position.y=.152;skirt.receiveShadow=true;group.add(skirt);
  const pistons=new T.Group();group.add(pistons);
  pistons.position.y=.141;
  const hydraulics=fabrication(pistons);
  for(let i=0;i<48;i++){
    const a=i*tau/48;
    hydraulics.add(sleeve,zinc,polar(a,9.369,.5),V(.117,1,.117),yaw(a),metal);
  }
  hydraulics.flush();
  return open=>{
    deck.position.y=deckHeight-1.81*T.MathUtils.clamp(open,0,1);
    pistons.scale.y=skirt.scale.y=deck.position.y-.394;
  };
}

function station(group,p){
  const {box,rod}=p;
  const logo=new T.MeshBasicMaterial({map:print(1728,288,identity)});
  function nameplate(x,y,z,width,direction){
    const sign=new T.Mesh(new T.PlaneGeometry(width,width/6),logo);
    sign.position.set(x,y,z);sign.rotation.y=direction;group.add(sign);
  }
  for(const d of sides){
    // Low perimeter screens leave the full swept volume of the shoes clear.
    const z=20.93*d;
    box(petrol,0,3.16,z,9.97,1.898,.413);
    box(zinc,0,4.154,z,10.19,.145,.636,metal);
    box(gold,0,2.169,z,10.19,.106,.528);
    nameplate(0,3.16,z-d*.218,9.76,d<0?0:PI);
    nameplate(0,3.16,z+d*.218,9.76,d<0?PI:0);
    for(const side of sides){
      const x=4.7*side;
      box(navy,x,1.145,z,.379,2.22,.42);
      box(zinc,x,.301,z,.687,.538,.683,metal);
      box(warm,x,2.216,z,.145,3.39,.49,glow);
      for(let i=0;i<7;i++){
        const Z=(10.74+i*1.51)*d;
        box(dark,side*6.27,.069,Z,.69,.054,1.475);
        box(zinc,side*6.27,.089,Z,.618,.031,1.427,metal);
        for(let j=0;j<11;j++)box(navy,side*6.27,.109,Z-.613+j*.123,.462,.014,.065);
        box(warm,side*5.842,.11,Z,.085,.048,1.208,glow);
      }
    }
    for(let i=-12;i<=12;i++){
      const x=1.53*i;
      box(teal,x,.962,d*22.33,.104,1.834,.122);
      for(let j=1;j<=7&&i<12;j++)box(slate,x+j*.191,.969,d*22.33,.028,1.58,.035,metal);
      if(i%3===0)box(ice,x,1.91,d*22.33,.157,.118,.147,glow);
    }
    for(const h of [.234,1.74])box(petrol,0,h,d*22.33,36.78,.127,.118);
    // Side access gates line up with the foot of each staircase.
    for(let i=-12;i<=12;i++)if(Math.abs(i)!==5)box(teal,d*18.57,.925,i*1.86,.104,1.781,.115);
    for(const h of [.226,1.01,1.728]){
      box(slate,d*18.57,h,0,.083,.093,14.89,metal);
      for(const u of sides)box(slate,d*18.57,h,u*16.74,.083,.093,11.16,metal);
    }
    for(const u of sides){
      for(const Z of [7.44,11.16]){
        box(petrol,d*18.57,1.52,u*Z,.24,3.001,.232);
        box(gold,d*18.57,1.13,u*Z,.275,.184,.266);
      }
      box(navy,d*18.57,3.048,u*9.3,.67,.318,4.157);
      box(white,d*18.57,2.88,u*9.3,.307,.04,3.191,glow);
    }
    // Raised side access decks stay outboard of the seat circle.
    box(0x7c7f78,d*13.56,1.09,0,7.42,2.11,6.74);
    box(petrol,d*13.501,2.127,0,7.61,.237,6.87);
    box(zinc,d*13.51,2.257,0,7.65,.046,6.919,metal);
    box(gold,d*9.866,2.289,0,.178,.021,6.87);
    for(const side of sides){
      for(let i=0;i<13;i++){
        box(i%2?zinc:slate,d*11.28,2.242-i*.17,side*(3.61+i*.32),2.70,.113,.333,metal);
        box(gold,d*11.28,2.304-i*.17,side*(3.73+i*.32),2.61,.017,.043);
      }
      for(const x of [10.036,12.48]){
        rod(petrol,V(d*x,2.17,side*3.49),V(d*x,.056,side*7.535),.105);
        rod(alloy,V(d*x,3.411,side*3.49),V(d*x,1.295,side*7.535),.051,metal);
        for(let i=0;i<=4;i++)box(zinc,d*x,2.757-i*.53,side*(3.49+i*1.01),.076,1.328,.074,metal);
      }
      box(teal,d*9.867,2.914,side*2.153,.116,1.27,2.41);
      box(warm,d*9.867,3.583,side*2.153,.148,.064,2.423,glow);
    }
    for(let i=0;i<12;i++)box(zinc,d*9.93,2.883,-.925+i*.168,.045,1.062,.043,metal);
    for(const y of [2.426,3.443])box(gold,d*9.93,y,0,.093,.086,1.986);
    box(petrol,d*14.916,3.779,0,3.476,3.008,5.246);
    box(0x223e49,d*14.916,4.133,0,3.504,1.46,5.282,metal);
    for(const h of [3.39,4.881])box(zinc,d*14.916,h,0,3.604,.067,5.388,metal);
    for(const h of [4.616,4.717,4.818])box(navy,d*14.916,h,0,3.643,.043,5.419);
    box(slate,d*13.072,3.179,0,.247,.408,1.969);
    for(let i=0;i<7;i++)box(i%3?dark:ice,d*12.944,3.21,-.735+.245*i,.028,.169,.132,i%3?paint:glow);
    for(const side of sides){
      for(const k of [-2,-1,0,1,2])box(teal,d*14.916+side*1.751,4.132,k*1.291,.072,1.57,.084);
      box(zinc,d*14.916,4.132,side*2.647,.076,1.57,.072);
    }
    box(alloy,d*14.916,5.334,0,4.091,.13,5.792,metal);
    box(navy,d*14.916,5.786,0,4.006,.826,5.665);
    box(ice,d*14.916,5.232,0,4.205,.061,5.864,glow);
    nameplate(d*12.899,5.786,0,4.59,-d*PI/2);
    nameplate(d*16.931,5.786,0,4.59,d*PI/2);
  }
}

export function makePendulumStructure(){
  const group=new T.Group(),arm=new T.Group(),ring=new T.Group();
  group.name='Orbit';arm.name='Orbit • pendulum';ring.name='Orbit • slewing ring';
  arm.position.set(0,42,0);ring.position.set(0,-39,0);
  group.add(arm);arm.add(ring);
  const fixed=fabrication(group,true);
  towers(fixed);
  station(group,fixed);
  const setPlatform=landing(group,fixed);
  fixed.flush();
  swingArm(arm);
  turntable(ring);
  setPlatform(0);
  return {group,arm,ring,setPlatform};
}
