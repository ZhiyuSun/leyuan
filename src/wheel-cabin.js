import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {finish} from './finishes.js';
import {cabinOutline as ring,WHEEL} from './rides.js';

const TAU=2*Math.PI, UP=new T.Vector3(0,1,0);
const cream=0xe0daca, teal=0x16454d, dark=0x162631, ink=0x0a151e;
const chrome=0xd1d0bf, brass=0xd8943a, coral=0x9a301c, lamp=0xffe4ae;
const mats={};
for(const type of ['enamel','chrome','textile','steel']){
  mats[type]=finish(new T.MeshPhongMaterial({vertexColors:true,shininess:47,specular:0x383635}),type);
}
mats.light=new T.MeshBasicMaterial({vertexColors:true});

// Only the entrance panel moves. Batch each set of rigid parts once in its
// own reference frame, keeping materials common to the door and the cabin.
function kit(parent){
  const sets=new Map(),frame=new T.Matrix4();
  function origin(x=0,z=0,angle=0){
    frame.makeRotationY(angle).setPosition(x,0,z);
  }
  function add(type,color,g,x,y,z){
    if(!sets.has(type))sets.set(type,[]);
    const part=g.index?g.toNonIndexed():g;
    part.translate(x,y,z).applyMatrix4(frame);
    part.deleteAttribute('uv');
    const n=part.attributes.position.count;
    const paint=new T.Color(color),rgb=new Float32Array(n*3);
    for(let i=0;i<n;i++)paint.toArray(rgb,i*3);
    part.setAttribute('color',new T.BufferAttribute(rgb,3));
    sets.get(type).push(part);
  }
  function box(color,x,y,z,w,h,d,r=0,type='enamel'){
    add(type,color,r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d),x,y,z);
  }
  function rod(color,a,b,r,type='steel',sides=12){
    const A=new T.Vector3(...a),B=new T.Vector3(...b);
    const mid=A.clone().lerp(B,.5);
    const q=new T.Quaternion().setFromUnitVectors(UP,B.clone().sub(A).normalize());
    add(type,color,new T.CylinderGeometry(r,r,A.distanceTo(B),sides).applyQuaternion(q),mid.x,mid.y,mid.z);
  }
  function bolt(x,y,z,r=.008){
    rod(dark,[x,y,z],[x,y,z+.0015],r*1.3);
    rod(chrome,[x,y,z+.0015],[x,y,z+.005],r,'chrome',6);
  }
  function bake(){
    for(const [type,geometry] of sets){
      const mesh=new T.Mesh(mergeGeometries(geometry),mats[type]);
      parent.add(mesh);
    }
  }
  return {add,origin,box,rod,bolt,bake};
}

function sign(parent,x,y,z,w,h,paint,angle=0){
  if(typeof document==='undefined')return;
  const canvas=document.createElement('canvas');
  canvas.width=1024;canvas.height=Math.round(1024*h/w);
  const ctx=canvas.getContext('2d');
  const H=canvas.height;
  const print=(words,color,size,left,top,align='left')=>{
    ctx.textAlign=align;ctx.textBaseline='middle';
    ctx.font='bold '+(size*H)+'px "Avenir Next", "PingFang SC", sans-serif';
    ctx.fillStyle=color;ctx.fillText(words,1024*left,top*H);
  };
  paint(ctx,H,print);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}));
  mesh.position.set(x,y,z);mesh.rotation.y=angle;mesh.renderOrder=7;
  parent.add(mesh);
}

// Lightweight interior reflections. Intersect a ray reflected at the pane
// with the opposite wall or ceiling, where the grab rail, window posts and
// warm ceiling strip leave a faint double image. No cubemap render per frame.
function glass(){
  return new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:`
      varying vec3 toEye;
      varying vec2 point,coord;
      void main(){
        vec4 v=modelViewMatrix*vec4(position,1.);
        toEye=(-v.xyz)*mat3(modelViewMatrix);
        point=position.xy;coord=uv;
        gl_Position=projectionMatrix*v;
      }
    `,
    fragmentShader:`
      varying vec3 toEye;
      varying vec2 point,coord;
      void main(){
        vec3 v=normalize(toEye);
        float incidence=abs(v.z),f=pow(1.-incidence,3.);
        vec2 ray=-v.xy/max(incidence,.05);
        vec2 p=point+1.74*ray;
        float edge=min(min(coord.x,1.-coord.x),min(coord.y,1.-coord.y));
        float rail=1.-smoothstep(.014,.051,abs(p.y+.49));
        float post=1.-smoothstep(.018,.074,abs(abs(p.x)-.78));
        float strip=1.-smoothstep(.01,.044,abs(p.y-.705));
        float warm=strip*(1.-smoothstep(.65,.81,abs(p.x)));
        float metal=(post*.4+rail)*(1.-smoothstep(.67,.82,abs(p.y)));
        float streaks=sin(point.x*61.+point.y*2.)+sin(point.x*164.-point.y*2.);
        float border=1.-smoothstep(0.,.033,edge);
        float dust=fract(52.982*fract(dot(floor(point*768.),vec2(.06711,.005837))));
        float speck=smoothstep(.985,1.,dust);
        float a=.019+.136*f+border*.13+metal*.027+warm*.034+speck*.023+streaks*.0015;
        vec3 tint=mix(vec3(.046,.154,.179),vec3(.24,.37,.405),f);
        tint+=warm*vec3(.73,.44,.19)+metal*.186+speck*.37;
        tint*=1.-border*.58;
        gl_FragColor=vec4(tint,a);
        #include <colorspace_fragment>
      }
    `
  });
}

export function makeWheelStation(wheel){
  const parent=new T.Group();
  parent.position.z=WHEEL.deck+.67;parent.rotation.y=Math.PI;
  wheel.add(parent);
  const {box,rod,bake,origin}=kit(parent);
  // Brass-edged, nonslip boarding deck and two queue lanes.
  for(let i=0;i<22;i++){
    box(i%2?0x827569:0x786d62,0,1.207,-1.35-i*.21,10,.03,.206);
  }
  for(const side of [-1,1]){
    box(brass,side*.87,1.228,-3.62,.043,.008,4.55);
    for(let i=0;i<4;i++){
      const x=side*(1.08+i*.09),z=-1.89-i*1.22;
      rod(dark,[x,1.196,z],[x,1.31,z],.123);
      rod(chrome,[x,1.29,z],[x,2.24,z],.041,'chrome');
      rod(teal,[x,2.16,z],[x,2.29,z],.069);
      rod(brass,[x,2.26,z],[x,2.31,z],.07);
      if(i<3){
        for(const y of [1.69,2.21]){
          rod(teal,[x,y,z],[x+.045*side,y-.055,z-.61],.019);
          rod(teal,[x+.045*side,y-.055,z-.61],[x+.09*side,y,z-1.22],.019);
        }
      }
    }
    for(let k=0;k<6;k++){
      const x=(1.45+k*1.18)*side;
      rod(teal,[x,1.2,-5.64],[x,2.41,-5.64],.044);
    }
    for(const y of [1.52,2.38])rod(y>2?brass:teal,[1.45*side,y,-5.64],[7.36*side,y,-5.64],.043);
  }

  for(let k=0;k<15;k++){
    box(k%2?dark:brass,(k-7)*.117,1.226,-1.38,.118,.009,.13);
  }
  // Leave the space below the wheel's drive clear for the moving axle.
  const approach=9;
  origin(0,-approach);
  for(const side of [-1,1]){
    const x=2.73*side;
    box(teal,x,2.68,-4.52,.156,2.96,.156);
    box(brass,x,1.63,-4.52,.174,.35,.174);
    box(teal,x,1.4,-4.52,.272,.37,.27);
  }
  box(dark,0,4.29,-4.52,5.78,.75,.28,.05);
  box(teal,0,4.28,-4.37,5.63,.62,.06,.026);
  for(const y of [3.99,4.56])box(brass,0,y,-4.32,5.53,.028,.015);
  for(let j=-12;j<=12;j++){
    rod(0xffdd8a,[j*.216,3.87,-4.52],[j*.216,3.94,-4.52],.043,'light');
  }
  sign(parent,0,4.28,-4.328-approach,5.15,.52,(ctx,H,print)=>{
    print('星 愿 摩 天 轮','#fff5c9',.65,.5,.55,'center');
    print('WISH  WHEEL','#fed18e',.32,.025,.54);
    print('观 景 站   01','#fed18e',.32,.975,.54,'right');
  });
  bake();
}

function rail(parts,w,y){
  const {rod}=parts;
  rod(chrome,[-w/2+.035,y,.099],[w/2-.035,y,.099],.021,'chrome',22);
  for(const d of [-1,1]){
    const x=d*(w*.5-.06);
    rod(chrome,[x,y,.012],[x,y,.099],.019,'chrome');
    rod(dark,[x,y,.025],[x,y,.053],.036);
    rod(0x8e6946,[x-.016,y,.099],[x+.016,y,.099],.025,'steel',16);
  }
}

function hatch(parent,material){
  const panel=new T.Group();
  parent.add(panel);
  const parts=kit(panel),{box,bolt,rod}=parts;
  box(teal,0,.27,0,1.575,.54,.058,.022);
  box(dark,0,.508,.029,1.565,.047,.036,.012);
  box(cream,0,.432,.029,1.536,.115,.017,.008);
  box(brass,0,.368,.039,1.53,.012,.012);
  box(dark,0,.046,.031,1.56,.073,.04);
  for(let i=0;i<32;i++){
    box(ink,(i-15.5)*.035,.19,.032,.012,.109,.01,.004);
  }
  for(const x of [-.763,.763]){
    box(teal,x,1.21,0,.052,1.446,.063,.01);
    box(brass,x*.986,1.2,.034,.009,1.402,.008);
    for(const y of [.14,.485,.86,1.785])bolt(x,y,.033);
  }
  box(teal,0,1.91,0,1.57,.094,.085,.012);
  box(dark,0,1.852,0,1.55,.035,.048);
  for(const s of [-1,1]){
    box(ink,.732*s,1.18,.002,.025,1.35,.04);
    for(let i=0;i<2;i++)bolt(s*(.728-.258*i),.433,.04,.006);
  }
  rail(parts,1.6,.784);
  const pane=new T.Mesh(new T.PlaneGeometry(1.463,1.35),material);
  pane.position.set(0,1.181,0);
  pane.renderOrder=6;
  panel.add(pane);
  sign(panel,.06,.431,.043,.65,.088,(ctx,H,print)=>{
    print('请 勿 倚 靠 车 门','#71301d',.66,.063,.54);
    print('DO NOT LEAN','#303631',.3,.95,.55,'right');
  });
  sign(panel,-.496,.69,.006,.367,.091,(ctx,H,print)=>{
    ctx.strokeStyle='#f1dfaa';ctx.lineWidth=6;
    for(const r of [.32,.4]){
      ctx.beginPath();ctx.arc(H*.49,H*.5,H*r,0,TAU);ctx.stroke();
    }
    for(let i=0;i<12;i++){
      const a=i*TAU/12;
      ctx.beginPath();ctx.moveTo(H*.49,H*.5);ctx.lineTo(H*(.49+.31*Math.sin(a)),H*(.5+.31*Math.cos(a)));ctx.stroke();
    }
    print('WISH WHEEL','#ffefc4',.41,.29,.54);
  });
  // A horizontal lock bolt enters the strike plate at the jamb.
  rod(chrome,[-.798,.59,.042],[-.638,.59,.042],.015,'chrome');
  box(dark,-.704,.59,.05,.095,.078,.027,.01);
  parts.bake();
  return panel;
}

function windows(group,parts,material){
  const {origin,box,rod,bolt}=parts;
  for(let i=0;i<8;i++){
    const [x,z]=ring[i],[X,Z]=ring[(i+1)%8];
    const a=Math.atan2(z-Z,X-x),w=Math.hypot(X-x,Z-z);
    const cx=(x+X)/2,cz=(z+Z)/2;
    origin(cx,cz,a);
    box(teal,0,1.96,0,w+.03,.157,.095,.017);
    box(dark,0,1.887,.018,w,.043,.088);
    box(cream,0,1.946,.05,w,.061,.042,.009);
    box(brass,0,1.898,.058,w,.013,.022);
    box(lamp,0,1.981,.083,w-.102,.013,.02,0,'light');
    // A continuous, low-sill windscreen covers the sea side. Its full-height
    // frame and moving door are on the boarding side behind the passenger.
    if(i!==4){
      const front=i===0||i===1||i===7;
      const sill=front?.162:.53;
      const pane=new T.Mesh(new T.PlaneGeometry(w,1.92-sill),material);
      pane.position.set(cx,(1.92+sill)/2,cz);
      pane.rotation.y=a;pane.renderOrder=6;group.add(pane);
      box(teal,0,sill*.5,0,w+.01,sill,.07);
      box(cream,0,sill-.068,.036,w,.061,.023);
      box(brass,0,sill-.037,.032,w,.017,.03);
      box(ink,0,sill,.016,w,.036,.047);
      box(dark,0,.041,.038,w,.041,.047);
      if(!front)rail(parts,w,.832);
    }else{
      for(const s of [-1,1]){
        const l=(w-1.6)/2,x=s*(.8+l*.5);
        box(teal,x,.926,0,l,1.95,.06);
        box(cream,x,1.19,.041,l-.052,1.27,.05,.017);
        box(dark,x,1.194,.067,l-.124,1.17,.04,.017);
        for(let j=0;j<9;j++)box(brass,x,.78+j*.103,.089,l-.18,.017,.021);
      }
    }
    // Twin extrusions and a strip of rubber form the corner mullion.
    const end=-w/2;
    box(ink,end,1.182,0,.086,1.44,.07,.018);
    box(teal,end,1.004,.016,.068,1.989,.085,.009);
    box(cream,end,1.073,.059,.048,1.795,.018,.008);
    box(brass,end+.019,1.067,.066,.009,1.779,.014);
    for(const y of [.232,.54,1.83])bolt(end,y,.07,.007);
    if(i%2){
      rod(chrome,[0,.36,.115],[0,1.724,.115],.016,'chrome');
      for(const y of [.36,1.724]){
        rod(chrome,[0,y,.013],[0,y,.115],.016,'chrome');
      }
    }
  }
  origin();
}

function interior(parts,group,glassMaterial){
  const {box,add,rod,bolt}=parts;
  // Two short upholstered benches leave the glass observation floor clear.
  for(const s of [-1,1]){
    parts.origin(1.235*s,.264);
    box(ink,s*.908,.218,0,.323,.392,1.14,.036);
    box(0x6c291a,s*.864,.422,0,.433,.086,1.149,.035);
    box(0xc28c57,s*.861,.456,0,.436,.015,1.157,.006);
    box(0x943a23,s*.86,.491,0,.435,.079,1.152,.039,'textile');
    for(let i=-3;i<=3;i++){
      box(coral,s*1.034,.671,i*.15,.063,.343,.142,.023,'textile');
    }
    box(cream,s*.659,.264,0,.024,.08,1.005,.005);
  }
  parts.origin();
  const lid=new T.Shape(ring.map(p=>new T.Vector2(...p)));
  add('enamel',cream,new T.ShapeGeometry(lid).rotateX(Math.PI/2),0,2.024,0);
  const floorShape=new T.Shape(ring.map(([x,z])=>new T.Vector2(x,-z)));
  const opening=new T.Path();opening.absarc(0,.39,.981,0,TAU,true);
  floorShape.holes.push(opening);
  add('steel',dark,new T.ShapeGeometry(floorShape,36).rotateX(-Math.PI/2),0,.01,0);
  for(let j=0;j<3;j++){
    const floor=new T.TorusGeometry(.973+j*.021,.012,8,96).rotateX(Math.PI/2);
    add(j===1?'chrome':'enamel',j===1?chrome:ink,floor,0,.02,-.39);
  }
  for(let i=0;i<24;i++){
    const a=TAU*i/24,x=1.05*Math.cos(a),z=-.39+1.05*Math.sin(a);
    rod(ink,[x,.01,z],[x,.013,z],.013);
    rod(chrome,[x,.013,z],[x,.016,z],.008,'chrome',6);
  }
  const pane=new T.Mesh(new T.CircleGeometry(.98,96),glassMaterial);
  pane.rotation.x=-Math.PI/2;pane.position.set(0,.01,-.39);
  pane.renderOrder=6;group.add(pane);
  for(const x of [-.5,0,.5]){
    box(teal,x,1.996,0,.192,.041,1.34,.019);
    box(lamp,x,1.972,0,.102,.005,1.227,0,'light');
  }
  // Inset communication panel with speaker and an illuminated call button.
  parts.origin(.581,.78);
  box(cream,.531,.259,.864,.258,.433,.044,.016);
  box(dark,.531,.271,.837,.227,.376,.015,.006);
  for(let i=0;i<6;i++)box(ink,.531,.375-i*.015,.824,.157,.006,.005);
  for(const x of [.446,.616])bolt(x,.109,.832);
  rod(brass,[.531,.197,.826],[.531,.197,.814],.061,'steel',28);
  rod(coral,[.531,.197,.812],[.531,.197,.796],.045,'enamel',28);
  parts.origin();
  sign(group,1.112,.257,1.607,.18,.036,(ctx,H,print)=>print('紧 急 呼 叫','#ffe2bc',.66,.5,.5,'center'),Math.PI);
}

export function makeCabin(parent){
  const group=new T.Group(),interiorRoot=new T.Group();
  group.name='Bay Wheel • 07';
  parent.add(group);group.add(interiorRoot);
  interiorRoot.position.y=-2.98;
  const parts=kit(interiorRoot),material=glass();
  windows(interiorRoot,parts,material);
  interior(parts,interiorRoot,material);
  const door=hatch(interiorRoot,material);
  door.rotation.y=Math.PI;
  door.name='Bay Wheel • sliding door';
  parts.origin(0,.78,Math.PI);
  parts.box(dark,0,1.963,-.841,.59,.132,.043,.017);
  sign(interiorRoot,.04,1.963,1.598,.44,.094,(ctx,H,print)=>{
    print('07','#ffcf79',.81,.035,.56);
    print('星 愿 摩 天 轮','#fff0d7',.44,.97,.55,'right');
  },Math.PI);
  const status=new T.Mesh(new T.SphereGeometry(.013,14,10),new T.MeshBasicMaterial());
  status.position.set(-.231,1.967,1.597);
  interiorRoot.add(status);
  parts.bake();
  return {group,update(open){
    door.position.set(-open*1.413,0,1.77+.08*Math.min(1,open*14));
    status.material.color.setHex(open>0?0xff9f31:0x8dffbc);
  }};
}
