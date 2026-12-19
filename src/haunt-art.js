import * as T from 'three';

const {sin,cos,PI,pow,exp}=Math, tau=PI*2;
const v=(...p)=>new T.Vector3(...p);
const cube=new T.BoxGeometry(), bead=new T.SphereGeometry(1,12,8);
const pipe=new T.CylinderGeometry(1,1,1,18);
const gold=0xd4a563, patina=0x85613d, walnut=0x804431, ebony=0x2e1917;
const material=(specular,shininess,extra)=>new T.MeshPhongMaterial({
  vertexColors:true,side:T.DoubleSide,specular,shininess,...extra
});
const metal=material(0xebc996,43), matte=material(0x241914,18);
const glow=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
let wood,hide,linen;
function joint(parent,x=0,y=0,z=0){
  const child=new T.Group();child.position.set(x,y,z);parent.add(child);return child;
}
function canvas(w,h,draw){
  const c=document.createElement('canvas');c.width=w;c.height=h;
  let seed=101;
  draw(c.getContext('2d'),()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296));
  const tex=new T.CanvasTexture(c);
  tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
  return tex;
}
function finishes(){
  if(wood)return;
  const make=(type)=>{
    const map=canvas(256,256,(g,rnd)=>{
      g.fillStyle=type==='hide'?'#dddddd':'#f2ede4';g.fillRect(0,0,256,256);
      for(let i=0;i<180;i++){
        g.fillStyle='#2d16090b';g.beginPath();g.ellipse(rnd()*256,rnd()*256,3+rnd()*13,3+rnd()*21,rnd()*6.3,0,tau);g.fill();
      }
      if(type==='wood')for(let i=0;i<500;i++){
        const y=rnd()*256,l=rnd()*11;
        g.strokeStyle=rnd()<.81?'#31140331':'#fffcea42';
        g.lineWidth=rnd()+.25;g.beginPath();g.moveTo(0,y);
        g.bezierCurveTo(81,y-l,192,y+l,256,y);g.stroke();
      }
      if(type==='linen')for(let i=0;i<256;i+=2){
        g.fillStyle='#23181119';g.fillRect(i,0,1,256);g.fillRect(0,i,256,1);
      }
      for(let i=0;i<28000;i++){
        g.fillStyle=rnd()<.5?'#2b170b2a':'#ffffff58';g.fillRect(rnd()*256,rnd()*256,1.4,1.4);
      }
    });
    map.wrapS=map.wrapT=T.RepeatWrapping;
    return material(type==='linen'?0x100e0f:0x544238,type==='wood'?39:13,{map,bumpMap:map,bumpScale:.003});
  };
  wood=make('wood');hide=make('hide');linen=make('linen');
}

// Build static decorations into a single indexed mesh per surface finish.
// Moving pieces (head, hand, platter) keep their own local coordinate systems.
function parts(parent){
  const bins=new Map(),pose=new T.Object3D(),p=v(),n=v(),normal=new T.Matrix3(),tint=new T.Color();
  function add(geo,mat,c,x=0,y=0,z=0,w=1,h=w,d=w,rx=0,ry=0,rz=0){
    if(!bins.has(mat))bins.set(mat,{position:[],normal:[],color:[],uv:[],index:[]});
    const bin=bins.get(mat),base=bin.position.length/3;
    pose.position.set(x,y,z);pose.scale.set(w,h,d);pose.rotation.set(rx,ry,rz);pose.updateMatrix();
    normal.getNormalMatrix(pose.matrix);
    const a=geo.attributes;
    for(let i=0;i<a.position.count;i++){
      p.fromBufferAttribute(a.position,i).applyMatrix4(pose.matrix);
      n.fromBufferAttribute(a.normal,i).applyNormalMatrix(normal);
      tint.set(c);
      if(a.color)tint.multiply({r:a.color.getX(i),g:a.color.getY(i),b:a.color.getZ(i)});
      bin.position.push(p.x,p.y,p.z);bin.normal.push(n.x,n.y,n.z);
      bin.color.push(tint.r,tint.g,tint.b);
      bin.uv.push(a.uv.getX(i),a.uv.getY(i));
    }
    for(const i of geo.index.array)bin.index.push(base+i);
  }
  function tube(mat,c,r,points,sides=6,steps=points.length*2){
    const curve=new T.CatmullRomCurve3(points.map(a=>v(...a)));
    add(new T.TubeGeometry(curve,steps,r,sides),mat,c);
  }
  function finish(){
    for(const [mat,b] of bins){
      const geo=new T.BufferGeometry();
      for(const key of ['position','normal','uv','color'])
        geo.setAttribute(key,new T.Float32BufferAttribute(b[key],key==='uv'?2:3));
      geo.setIndex(b.index);
      parent.add(new T.Mesh(geo,mat));
    }
  }
  return {add,tube,finish,box:(...args)=>add(cube,...args),oval:(...args)=>add(bead,...args),
    cyl:(mat,c,x,y,z,r,h)=>add(pipe,mat,c,x,y,z,r,h,r)};
}

// Sweep an elliptical cross-section up the body. Angles start on the back
// seam. A callback can sculpt the surface, alter its color or fray a hem.
function shape(rows,segments,form){
  const xyz=[],uv=[],index=[],color=[];
  for(let j=0;j<rows.length;j++){
    const [y,rx,rz=rx,z=0]=rows[j];
    for(let i=0;i<=segments;i++){
      const a=tau*i/segments-PI,b=j/(rows.length-1);
      const point=v(rx*sin(a),y,z+rz*cos(a));
      const c=form?.(point,a,b,j)??1;
      xyz.push(point.x,point.y,point.z);color.push(c,c,c);
      uv.push(i/segments,b);
      if(j&&i){
        const k=j*(segments+1)+i;
        index.push(k-segments-2,k-segments-1,k,k-segments-2,k,k-1);
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setIndex(index);
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setAttribute('color',new T.Float32BufferAttribute(color,3));
  geo.computeVertexNormals();
  return geo;
}

function portrait(){
  const face=canvas(768,512,(g,rnd)=>{
    g.fillStyle='#cfc6b5';g.fillRect(0,0,768,512);
    function bruise(x,y,w,h,c){
      g.save();g.translate(x,y);g.scale(w,h);
      const grad=g.createRadialGradient(0,0,0,0,0,1);
      grad.addColorStop(0,c);grad.addColorStop(1,c.slice(0,7)+'00');
      g.fillStyle=grad;g.fillRect(-1,-1,2,2);g.restore();
    }
    g.translate(384,256);
    for(let i=0;i<680;i++)bruise(rnd()*320-160,rnd()*500-245,3+rnd()*13,4+rnd()*19,rnd()<.5?'#2f1f1026':'#eeeacf38');
    for(const s of [-1,1]){
      bruise(s*58,23,62,77,'#392d3be8');
      bruise(s*54,5,49,49,'#16121aff');
      bruise(s*48,7,37,29,'#050506ff');
      bruise(s*89,84,43,72,'#392a2559');
      bruise(s*14,56,8,6,'#422c2bfa');
      for(let k=0;k<14;k++){
        const x=s*(28+42*rnd());
        bruise(x,18,2+3*rnd(),50+94*rnd(),'#15111f66');
      }
      g.fillStyle='#080710';g.beginPath();
      g.ellipse(s*49,5,26,14,-s*.12,0,tau);g.fill();
      bruise(s*42,5,4,6,'#d1c6aeff');
    }
    bruise(0,94,51,31,'#47232aea');bruise(0,95,46,14,'#180f19fa');
    g.fillStyle='#170e14';g.beginPath();g.moveTo(-39,83);g.bezierCurveTo(-20,92,13,96,39,83);
    g.bezierCurveTo(28,101,-18,111,-39,83);g.fill();
    for(let i=0;i<21;i++){
      let x=rnd()*306-153,y=rnd()*390-187;
      if(Math.abs(y)<65&&Math.abs(x)<90)continue;
      g.strokeStyle='#1a112164';g.lineWidth=.5+rnd();g.beginPath();g.moveTo(x,y);
      for(let j=0;j<8;j++){x+=rnd()*20-10;y+=rnd()*10;g.lineTo(x,y)}
      g.stroke();
    }
    for(let i=0;i<12500;i++){
      g.fillStyle=rnd()<.5?'#1a131226':'#fff9eb3a';g.fillRect(rnd()*326-163,rnd()*430-215,1.4,1.2);
    }
  });
  const rings=Array.from({length:55},(_,i)=>{
    const a=i*PI/54-PI/2,h=sin(a),s=cos(a);
    return [.119*h,.081*s*(h<0?1+.28*h:1),.096*s,.022-.032*h];
  });
  const geo=shape(rings,88,(p,a)=>{
    if(Math.abs(a)>1.6)return;
    const x=Math.abs(p.x),y=p.y;
    const bump=(X,Y,w,h)=>exp(-(((x-X)/w)**2+((y-Y)/h)**2));
    p.z+=.015*bump(0,-.019,.008,.034)+.014*bump(0,-.032,.011,.011)
      +.007*bump(.032,.017,.023,.01)-.014*bump(.032,-.004,.019,.013)
      +.006*bump(.045,-.023,.015,.011)-.007*bump(.045,-.051,.022,.025)
      +.004*bump(0,-.052,.024,.012)+.009*bump(0,-.09,.023,.021);
  });
  return [geo,material(0x393940,32,{map:face})];
}

export function apparition(){
  finishes();
  const group=new T.Group(),body=joint(group,0,1.04,0),head=joint(body,0,.552,.008);
  const hair=joint(head),stat=parts(body),mask=parts(head),strands=parts(hair);
  const ivory=0xccc3b2,pale=0xbab4ac,brown=0x221b1b;
  const [face,skin]=portrait();
  mask.add(face,skin,0xffffff);
  const streaks=canvas(128,128,(g,rnd)=>{
    g.fillStyle='#c8bfb6';g.fillRect(0,0,128,128);
    for(let i=0;i<150;i++){
      g.fillStyle=rnd()<.5?'#2c131287':'#fff4e059';
      g.fillRect(rnd()*128,0,.5+rnd(),128);
    }
  });
  const locks=material(0x211d20,29,{map:streaks,bumpMap:streaks,bumpScale:.00017});
  mask.oval(locks,0x211b19,0,.049,0,.088,.089,.107);
  // Tapered locks run over the crown, part at the temples and hang
  // loosely around the face. Fine wisps break up the outer silhouette.
  for(let i=0;i<102;i++){
    const s=i%2?1:-1,u=Math.min(i,81)/81;
    const a=s*(.58+2.54*(i>81?(i-82)/20:u));
    const len=.31+.2*u+.069*sin(i*17),r=i>81?.0014:.006+.009*(.5+.5*cos(i*41));
    const x=sin(a),z=cos(a),rows=[];
    for(let j=0;j<=17;j++){
      const t=j/17,q=Math.min(t*1.65,1),d=Math.max(0,(t-.6)*2.5);
      const w=Math.max(.0002,r*(q**.88)*(1-.64*d));
      const y=-len*(1-q)+.143*sin(d*PI/2);
      rows.push([y,w,w]);
    }
    const lock=shape(rows,5,(p,angle,t)=>{
      const d=Math.max(0,(t-.6)*2.5),arch=cos(d*PI/2),fall=Math.max(0,1-t/.6);
      p.x+=x*(.102+.043*fall)*arch+.015*sin(i+fall*8)*fall;
      p.z+=(z*.139+.018)*arch+.024*cos(i+8*fall)*fall-.004;
      if(i<8){p.x-=s*.011*arch;p.z+=.034*arch}
      if(z<.4)p.z-=fall*.16;
      else p.z+=.096*fall;
      return .75+.25*cos(3*angle)+.15*sin(i*53);
    });
    strands.add(lock,locks,i%3?brown:0x382b26);
  }
  strands.finish();mask.finish();
  stat.oval(matte,pale,0,.45,0,.054,.098,.055);
  const fold=(p,a,t)=>{
    const pleats=sin(a*17+.75*sin(a*9)+t*2.4)+.5*sin(a*31-t*3);
    const f=1+(.079-.051*t)*pleats;
    p.x*=f;p.z*=f;
    if(!t)p.y+=.037*sin(a*13)*sin(a*4)+.018*cos(a*25);
    return (.81+.14*pleats)*(.24+.76*Math.min(1,t*4));
  };
  stat.add(shape([[-.98,.34,.295],[-.91,.346,.29],[-.75,.31,.26],[-.53,.26,.217],
    [-.27,.193,.162],[-.13,.175,.14],[.014,.13,.105]],96,fold),linen,ivory);
  stat.add(shape([[-.05,.163,.128],[.018,.131,.104],[.09,.133,.114],[.21,.168,.126,.019],
    [.28,.18,.124,.012],[.34,.186,.092],[.365,.13,.079],[.4,.051]],60,
  (p,a,t)=>.86+.11*sin(27*a+t*2)),linen,ivory);
  stat.cyl(linen,0x59403b,0,.024,0,.134,.039);
  for(let i=0;i<6;i++)stat.oval(metal,patina,0,.070+i*.044,.116+.029*sin(i*.53),.005);
  for(let i=0;i<3;i++){
    const collar=shape([[.292+i*.026,.166-i*.04,.144-i*.025],[.315+i*.026,.154-i*.04,.13-i*.025],[.399,.05,.051]],72,
      (p,a,t)=>{p.y+=.008*cos(a*21)+.032*Math.abs(sin(a));return .82+.18*sin(a*27)});
    stat.add(collar,linen,0xe2dbcb);
  }
  stat.oval(metal,gold,0,.349,.106,.015,.022,.006);
  stat.oval(matte,0x34241b,0,.349,.11,.011,.017,.005);
  stat.finish();
  const arms=[];
  for(const s of [-1,1]){
    const arm=joint(body,s*.174,.307,0),elbow=joint(arm,0,-.294,0),hand=joint(elbow,0,-.245,0);
    const sleeve=parts(arm),cuff=parts(elbow),fingers=parts(hand);
    sleeve.add(shape([[-.313,.043],[-.254,.047],[-.152,.061],[-.074,.076],[-.016,.082],[.03,.073],[.061,.048],[.075,.004]],
      28,(p,a,t)=>.82+.17*cos(12*a+t)),linen,ivory);
    cuff.add(shape([[-.253,.037],[-.22,.032],[-.19,.033],[-.076,.05],[-.019,.052],[.03,.04],[.044,.002]],24),linen,ivory);
    for(const y of [-.26,-.227])cuff.cyl(linen,0xa39781,0,y,0,.038,.009);
    fingers.oval(matte,pale,0,-.041,0,.036,.069,.019);
    for(let j=0;j<4;j++){
      const x=s*(j-1.5)*.017,l=[.067,.078,.073,.058][j],bend=.014+.011*cos(j*3);
      fingers.tube(matte,pale,.0077,[[x,-.069,0],[x*1.34,-.093,.004],
        [x*1.78,-.089-l*.68,bend],[x*2,-.089-l,bend*1.9]],7,7);
      fingers.oval(matte,0x706760,x*2,-.089-l,bend*1.9,.0065,.01,.007);
    }
    fingers.tube(matte,pale,.009,[[-s*.024,-.036,0],[-s*.049,-.069,.012],[-s*.053,-.095,.036]]);
    sleeve.finish();cuff.finish();fingers.finish();arms.push({arm,elbow,hand,s});
  }
  const animate=(time,reach=0)=>{
    const t=reach,wave=sin(time*1.73);
    body.rotation.x=.037*t;
    body.rotation.z=.028*sin(time*1.12);
    head.rotation.set(.58-.63*t+.018*wave,-.44*(1-t)+.04*sin(time*2.1),-.11+.56*t,'YXZ');
    hair.rotation.set(-head.rotation.x*.37,0,-head.rotation.z*.47);
    for(const {arm,elbow,hand,s} of arms){
      const r=t*(s===1?1:.21);
      arm.rotation.set(-1.45*r+.05*wave,0,s*(.19-.26*r));
      elbow.rotation.x=-.11-.34*r;
      hand.rotation.set(.21+.28*r,s*(1.24-1.39*r),s*.16);
    }
  };
  animate(0);
  return {group,animate};
}

function plaque(p,texture,w,h,x,y,z,pitch=0){
  const m=new T.MeshPhongMaterial({map:texture,specular:0x363332,shininess:32});
  const mesh=new T.Mesh(new T.PlaneGeometry(w,h),m);
  mesh.position.set(x,y,z);mesh.rotation.x=pitch;p.add(mesh);
}
function badge(title,subtitle=''){
  return canvas(512,192,g=>{
    g.fillStyle='#35221a';g.fillRect(0,0,512,192);
    g.strokeStyle='#c29650';g.lineWidth=5;g.strokeRect(6,6,500,180);
    g.lineWidth=2;g.strokeRect(14,14,484,164);g.fillStyle='#f5d69c';
    g.textAlign='center';g.textBaseline='middle';
    g.font='bold 84px Georgia,serif';g.fillText(title,256,subtitle?73:96,430);
    if(subtitle){
      g.font='bold 38px Georgia,serif';g.fillText(subtitle,256,140,406);
    }
  });
}

export function gramophone(){
  finishes();
  const group=new T.Group(),platter=joint(group,-.044,.193,.02);
  const stat=parts(group),disc=parts(platter);
  for(const x of [-.194,.194])for(const z of [-.158,.158]){
    stat.oval(wood,ebony,x,.024,z,.029,.024,.029);
    stat.cyl(metal,patina,x,.033,z,.029,.009);
    stat.cyl(wood,walnut,x,.103,z,.027,.126);
    for(const y of [.069,.135])stat.cyl(metal,patina,x,y,z,.031,.008);
  }
  stat.box(wood,walnut,0,.106,0,.415,.115,.31);
  for(const [y,w,h,c] of [[.039,.468,.022,ebony],[.055,.449,.012,walnut],[.147,.45,.011,walnut],[.161,.472,.018,ebony]]){
    stat.box(wood,c,0,y,0,w,h,w-.07);
    stat.box(metal,patina,0,y+h*.5,0,w-.005,.003,w-.075);
  }
  for(let i=-7;i<=7;i++){
    stat.box(matte,0x1e120e,i*.019,.106,.156,.009,.057,.002);
    stat.oval(metal,patina,i*.019,.132,.158,.0027);
  }
  plaque(group,badge('No. 307'),.093,.036,0,.105,.159);
  // Steel crank at the right, platter and pickup arm on the sound box.
  stat.tube(metal,gold,.005,[[.204,.098,0],[.263,.098,0],[.264,.053,.061],[.275,.049,.063]],8);
  stat.oval(wood,walnut,.302,.049,.063,.035,.013,.013);
  stat.cyl(matte,0x130e0e,-.044,.179,.02,.153,.015);
  stat.cyl(metal,patina,-.044,.186,.02,.154,.004);
  disc.cyl(matte,0x141117,0,-.002,0,.153,.006);
  for(let k=0;k<13;k++)disc.add(new T.TorusGeometry(.054+k*.0076,.00054,3,52),matte,0x353337,0,.001,0,1,1,1,-PI/2);
  disc.cyl(matte,0x812519,0,.0012,0,.049,.001);
  disc.cyl(metal,gold,0,.0018,0,.046,.001);
  disc.cyl(matte,0x742b20,0,.0024,0,.044,.001);
  disc.box(metal,gold,0,.003,0,.045,.001,.003);
  disc.box(metal,gold,0,.003,-.018,.028,.001,.011);
  disc.cyl(metal,gold,0,.009,0,.003,.014);
  disc.finish();
  stat.cyl(metal,patina,.171,.214,-.128,.034,.083);
  stat.tube(metal,gold,.012,[[.171,.244,-.128],[.172,.245,.04],[.136,.224,.082],[.084,.222,.08]],10,14);
  stat.add(pipe,metal,patina,.077,.222,.08,.034,.016,.034,0,0,PI/2);
  stat.tube(metal,gold,.0025,[[.074,.198,.08],[.068,.193,.08]]);

  // A swept, fluted brass bell. The aperture tilts toward the guest while
  // the throat curves back into the hollow support at the rear of the box.
  const throat=v(.119,.422,-.112),axis=v(-.5,.488,.718).normalize();
  const horn=joint(group,...throat);
  horn.quaternion.setFromUnitVectors(v(0,1,0),axis);
  const brass=parts(horn),len=.34,rows=[];
  function radius(t,a){
    return (.028+.04*t+.208*pow(t,3.4))*(1+.039*cos(a*12));
  }
  for(let i=0;i<=20;i++)rows.push([i/20*len,1]);
  brass.add(shape(rows,96,(p,a,t)=>{
    const r=radius(t,a);
    p.x*=r;p.z*=r;
    p.y+=.009*cos(12*a)*pow(t,8);
    return (.24+.76*t)*(.94+.14*cos(12*a)+.045*cos(47*a-5*t));
  }),metal,0xc48a45);
  for(let i=0;i<12;i++){
    const a=i*tau/12,rib=[];
    for(let j=0;j<=10;j++){
      const t=j/10,r=radius(t,a);
      rib.push([r*sin(a),t*len+.009*pow(t,8),r*cos(a)]);
    }
    brass.tube(metal,patina,.002,rib,5,22);
  }
  const edge=[];
  for(let i=0;i<=96;i++){
    const a=i*tau/96,r=radius(1,a);
    edge.push([sin(a)*r,len+.009*cos(12*a),cos(a)*r]);
  }
  brass.tube(metal,gold,.0048,edge,8,144);
  brass.cyl(matte,0x231011,0,0,0,.028,.004);
  for(let i=0;i<3;i++)brass.cyl(metal,gold,0,.01+i*.014,0,.032+i*.002,.006);
  brass.finish();
  stat.tube(metal,patina,.027,[[.171,.246,-.128],[.173,.352,-.132],[.149,.388,-.14],throat.toArray()],12,19);
  stat.finish();
  return {group,animate(time){platter.rotation.y=-time*tau*78/60}};
}

function registry(group,stat){
  const page=canvas(768,448,(g,rnd)=>{
    g.fillStyle='#d9bd8e';g.fillRect(0,0,768,448);
    const seam=g.createLinearGradient(0,0,768,0);
    for(const [x,a] of [[0,.6],[.04,0],[.42,0],[.5,.75],[.56,0],[.965,0],[1,.5]])seam.addColorStop(x,'rgba(68,32,8,'+a+')');
    g.fillStyle=seam;g.fillRect(0,0,768,448);
    for(let i=0;i<9000;i++){
      g.fillStyle=rnd()<.5?'#fffde824':'#5726072f';g.fillRect(rnd()*768,rnd()*448,rnd()*3,rnd()*3);
    }
    for(let n=0;n<2;n++){
      const x=n*384+24;
      g.fillStyle='#433228';g.font='bold 19px Georgia,serif';g.textAlign='center';
      g.fillText(n?'D E P A R T U R E S':'A R R I V A L S',x+167,42);
      g.strokeStyle='#814627';g.strokeRect(x,58,334,357);
      for(const a of [64,232,279])g.fillRect(x+a,58,1,357);
      g.textAlign='left';g.font='italic 14px Georgia,serif';
      for(let j=0;j<17;j++){
        const y=79+j*21;
        g.fillStyle='#844a3c';g.fillRect(x,y,334,1);
        if(j>14-n||j%5===3)continue;
        g.fillStyle='#2d3240';g.fillText('07 / '+(15+j),x+8,y-5);
        g.fillText(j===14?'307':String(203+j),x+245,y-5);
        g.strokeStyle='#312631';g.beginPath();
        for(const left of [78,286]){
          const len=left===78?71:23;
          g.moveTo(x+left,y-3);
          for(let k=0;k<len;k++)g.lineTo(x+left+k*2+rnd()*8,y-8+rnd()*9+sin(k*1.2)*4);
        }
        g.stroke();
      }
    }
    g.strokeStyle='#78412238';g.lineWidth=4;g.beginPath();g.arc(556,120,56,0,tau);g.stroke();
  });
  stat.box(wood,0x511f19,-.17,1.018,.093,.52,.032,.308);
  stat.box(matte,0xcbb086,-.17,1.04,.093,.509,.021,.3);
  plaque(group,page,.509,.3,-.17,1.051,.093,-PI/2);
  stat.tube(matte,0x241d1a,.006,[[.122,1.007,.01],[.22,1.007,.139]]);
  stat.oval(metal,gold,.12,1.007,.009,.006);
}
function pigeonholes(group,stat){
  // A free-standing credenza under the keys, visible from the lobby aisle.
  stat.box(wood,0x572f20,0,.449,-1.137,2.647,.898,.323);
  stat.box(wood,ebony,0,.056,-1.137,2.715,.112,.35);
  stat.box(wood,walnut,0,.9,-1.137,2.749,.061,.35);
  stat.box(wood,ebony,0,1.698,-1.267,2.76,1.56,.063);
  for(const x of [-1.311,1.311]){
    stat.box(wood,walnut,x,1.661,-1.152,.116,1.582,.28);
    for(const i of [-1,0,1])stat.box(wood,0xc78956,x+i*.026,1.706,-1.014,.008,1.315,.008);
  }
  for(const y of [.959,1.452,1.923,2.408]){
    stat.box(wood,walnut,0,y,-1.132,2.55,.066,.258);
    stat.box(metal,patina,0,y-.017,-.998,2.55,.004,.01);
  }
  stat.box(wood,walnut,0,2.465,-1.15,2.798,.11,.302);
  stat.box(metal,patina,0,2.45,-.994,2.715,.008,.011);
  for(let i=-4;i<=4;i++)stat.box(wood,walnut,i*.25,1.684,-1.145,.02,1.45,.186);
  const labels=canvas(1280,288,g=>{
    for(let i=0;i<30;i++){
      const x=i%10*128,y=192-96*Math.floor(i/10),room=101+Math.floor(i/10)*100+i%10;
      g.fillStyle=room===307?'#7c2815':'#c4a270';g.fillRect(x,y,128,96);
      g.strokeStyle=room===307?'#efce87':'#4d2c17';g.lineWidth=4;g.strokeRect(x+5,y+5,118,86);
      g.fillStyle=room===307?'#f7dc97':'#261612';g.font='bold 53px Georgia,serif';
      g.textAlign='center';g.fillText(String(room),x+64,y+64);
    }
  });
  const labelMat=material(0x473a24,21,{map:labels});
  const ring=new T.TorusGeometry(.016,.003,5,14);
  for(let i=0;i<30;i++){
    const row=Math.floor(i/10),col=i%10,x=(col-4.5)*.25,y=[1.243,1.726,2.2][row];
    const plate=new T.PlaneGeometry(.097,.073);
    const {uv}=plate.attributes;
    for(let j=0;j<4;j++)uv.setXY(j,(col+uv.getX(j))/10,(row+uv.getY(j))/3);
    stat.add(plate,labelMat,0xffffff,x,y+.111,-1.186);
    stat.box(wood,0x6d4127,x,y+.107,-1.212,.124,.095,.047);
    stat.add(pipe,metal,patina,x,y,-1.166,.005,.129,.005,PI/2);
    stat.oval(metal,gold,x,y,-1.108,.008);
    if(i===26)continue; // Nobody has returned the key to room 307.
    const z=-1.125,offset=.016*sin(i*52);
    stat.add(ring,metal,gold,x,y-.013,z);
    stat.add(pipe,metal,gold,x+offset*.5,y-.076,z,.004,.101,.004,0,0,offset*10);
    stat.box(metal,patina,x+offset+.009,y-.113,z,.019,.017,.006);
    stat.box(metal,0xb68239,x-.024,y-.06,z+.009,.029,.084,.005,0,.5*sin(i*31),-.48);
  }
}

export function concierge(){
  finishes();
  const group=new T.Group(),stat=parts(group);
  stat.box(wood,walnut,0,.47,0,2.89,.897,.693);
  for(let i=-2;i<=2;i++){
    const x=.56*i;
    stat.box(wood,ebony,x,.49,.353,.511,.654,.015);
    stat.box(wood,0x9b5533,x,.49,.365,.471,.611,.014);
    stat.box(wood,0x673021,x,.49,.374,.424,.564,.01);
    for(const a of [-1,1]){
      stat.box(metal,patina,x+a*.225,.49,.379,.004,.576,.008);
      stat.box(metal,patina,x,.49+a*.287,.379,.455,.004,.008);
    }
  }
  for(const [y,w,h,d,c] of [[.055,2.968,.11,.765,ebony],[.123,2.944,.033,.735,walnut],
    [.851,2.925,.049,.727,walnut],[.904,2.967,.057,.765,ebony],[.966,3,.068,.798,walnut]]){
    stat.box(wood,c,0,y,0,w,h,d);
  }
  stat.box(metal,gold,0,.945,.399,2.96,.007,.003);
  for(const i of [-2,-1,0,1,2,3]){
    const x=.56*(i-.5);
    stat.cyl(wood,0x713726,x,.49,.351,.036,.7);
    for(const y of [.154,.828])stat.cyl(metal,patina,x,y,.351,.045,.023);
  }
  plaque(group,badge('雾 港 旅 馆','R E C E P T I O N'),.42,.158,0,.536,.382);
  pigeonholes(group,stat);
  registry(group,stat);
  // Worn brass service bell and turned metal base with a silk lamp shade.
  const bellX=.59,bellZ=.19;
  stat.cyl(wood,ebony,bellX,1.01,bellZ,.086,.02);
  stat.cyl(metal,patina,bellX,1.022,bellZ,.079,.009);
  stat.add(shape([[.031,.072],[.036,.071],[.059,.069],[.081,.057],[.093,.038],[.098,.008]],28),
    metal,0xddb374,bellX,1,bellZ);
  stat.cyl(metal,patina,bellX,1.108,bellZ,.005,.024);
  stat.cyl(metal,gold,bellX,1.12,bellZ,.019,.006);

  const x=-1.02;
  stat.add(shape([[0,.112],[.017,.112],[.024,.079],[.031,.077],[.035,.048],[.07,.023],
    [.085,.025],[.092,.012],[.252,.012],[.292,.029],[.319,.023]],26),metal,patina,x,1,0);
  for(const y of [.011,.031,.094,.247])stat.cyl(metal,gold,x,1+y,0,y<.012?.113:y<.032?.079:.021,.006);
  stat.add(shape([[.314,.199],[.325,.19],[.496,.113],[.512,.105]],84,(p,a,t)=>{
    const f=cos(a*28);
    p.x*=1+.031*f;p.z*=1+.031*f;
    return (.88+.11*f)*(t===0||t===1?.56:1);
  }),glow,0xffc77d,x,1,0);
  for(const [y,r] of [[.314,.201],[.511,.107]])
    stat.add(new T.TorusGeometry(r,.0045,6,48),metal,patina,x,1+y,0,1,1,1,PI/2);
  stat.oval(glow,0xffe3a4,x,1.394,0,.047,.068,.047);
  stat.cyl(metal,patina,x,1.447,0,.005,.187);
  stat.oval(metal,gold,x,1.538,0,.017,.024,.017);
  stat.tube(matte,0x261d18,.004,[[x,1.01,0],[-.797,1.004,-.15],[-.848,1.005,-.362],[-.847,.96,-.414],[-.93,.404,-.422]]);
  stat.finish();
  return group;
}

export function suitcase(){
  finishes();
  const group=new T.Group(),stat=parts(group);
  stat.box(hide,0x975130,0,.217,0,.667,.421,.213);
  for(const s of [-1,1]){
    stat.box(hide,0x56301f,0,.217,.087*s,.677,.43,.015);
    for(const k of [-1,1]){
      const x=.308*k,y=.215+s*.187;
      stat.box(hide,0x572d20,x,y,0,.065,.056,.232);
      stat.box(metal,patina,x,y,.117,.041,.038,.006);
      for(const j of [-1,1])stat.oval(metal,gold,x+j*.013,y,.123,.003);
    }
    const a=s*.203;
    stat.box(hide,0x592e1c,a,.217,0,.045,.441,.229);
    stat.box(metal,gold,a,.314,.119,.049,.056,.008);
    stat.box(hide,0x6e3826,a,.314,.124,.03,.041,.007);
    stat.box(metal,patina,a,.438,0,.061,.012,.073);
    stat.box(metal,gold,s*.079,.438,0,.037,.011,.037);
  }
  stat.tube(hide,ebony,.012,[[-.081,.437,0],[-.068,.483,0],[0,.493,0],[.068,.483,0],[.081,.437,0]]);
  stat.finish();
  plaque(group,badge('307'),.094,.039,.078,.243,.109);
  return group;
}
