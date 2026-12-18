import * as T from 'three';
import {batch} from './park.js';

const box=new T.BoxGeometry(), pipe=new T.CylinderGeometry(1,1,1,12);
const red=0x9c493c, scarlet=0xca6848, iron=0x3b464c;
const z=-325, span=162, road=18;
function bridge(scene){
  const b=batch(scene), {add,bar,bulb}=b;
  add(box,iron,0,road-1,z,1000,2,17);
  for(const f of [-1,1]){
    const X=span*f;
    add(box,0x706e69,X,0,z,22,7,39);
    add(box,0xbfb5a9,X,4,z,17,3,34);
    add(box,0x383f42,X,-1.56,z,22.22,1.6,39.2);
    for(const y of [8,15,43,65]){
      add(box,red,X,y,z,6,4,27);
      add(box,scarlet,X,y+1.83,z,6.3,.36,27);
    }
    for(const j of [-1,1]){
      const Z=z+12.4*j;
      add(box,red,X,39,Z,6,71,5);
      add(box,scarlet,X,40,Z+2.55*j,2.6,67,.2);
      add(box,iron,X,74.8,Z,7,2.4,6);
      bulb(X,76.4,Z,.92,0xff462d);
      add(box,iron,X,5,Z,9,6,9);
      for(let i=0;i<4;i++)add(box,scarlet,X,11+i*16,Z,6.6,.8,5.5);
      add(box,red,X,34,Z,4,25,3);
    }
    for(let i=0;i<=4;i++){
      const x=f*(219+i*60);
      add(box,iron,x,7,z,4.5,18.4,10); add(box,red,x,12.5,z,5,5,14.3);
      add(box,0x817c74,x,-1,z,10,4.2,18);
    }
    add(box,0xf5b076,0,road+.05,z+f*.4,1000,.08,.21);
    add(box,red,0,road+.25,z+f*8.35,1000,1.8,.52);
    add(box,red,0,road-2,z+f*8.35,1000,.7,.52);
    for(let i=-493;i<500;i+=9.5){
      add(box,0xffe1b1,i,road+.16,z+f*4.3,4.9,.07,.19);
      if(i<489){
        bar(i,road-1.9,z+f*8.35,i+4.75,road+.45,z+f*8.35,.17,red);
        bar(i+4.75,road+.45,z+f*8.35,i+9.5,road-1.9,z+f*8.35,.17,red);
      }
      bulb(i,road+1.26,z+f*8.35,.51);
    }
    for(let i=-488;i<500;i+=27){
      bar(i,road,z+f*8,i,road+5,z+f*8,.19,iron);
      bar(i,road+5,z+f*8,i,road+5.8,z+f*6,.18,iron);
      bulb(i,road+5.8,z+f*6,.51,0xfff6a3);
    }
    // Surveyed parabolic spans meet over the two pylons.
    for(const [lo,hi,kind] of [[-370,-span,-1],[-span,span,0],[span,370,1]]){
      const count=kind?21:34;
      const at=u=>{
        const r=kind===0?u*2-1:kind<0?u:1-u;
        return [lo+(hi-lo)*u,kind?19+54*r*r:25+48*r*r,z+f*(8.5+3.9*r*r)];
      };
      for(let i=0;i<count;i++){
        const p=at(i/count);bar(...p,...at((i+1)/count),.56,scarlet);
        if(i>0)bar(...p,p[0],road,p[2]>z?z+8.3:z-8.3,.19,iron);
        bulb(...p,.56,0xffc979);
      }
    }
    for(let i=0;i<=18;i++){
      const t=i*Math.PI/36;
      const h=18-i*.38,x=f*(500+50*Math.sin(t)),Z=z+50*(1-Math.cos(t));
      add(box,iron,x,h-1,Z,5.04,2,17,-f*t);
      if(i%3===0)add(pipe,0x656887,x,(h-4)*.5,Z,3.3,h+2,3.3);
    }
    const q=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),.205);
    add(box,iron,f*550,4.5,-232,16,2,58,q);
    add(box,0x5e627b,f*550,0,-247,12,12,4);
  }
  b.finish();
  const cars=new T.InstancedMesh(box,new T.MeshLambertMaterial(),112);
  const lights=new T.InstancedMesh(box,new T.MeshBasicMaterial(),112);
  const shades=[0xe3dbd2,0x46515d,0xaa8467,0xac5448,0xafc0cd];
  const o=new T.Object3D();
  for(let i=0;i<112;i++){
    cars.setColorAt(i,new T.Color(shades[i%5]));
    lights.setColorAt(i,new T.Color(i%2?0xfffbc0:0xff705f));
  }
  scene.add(cars,lights);
  cars.frustumCulled=lights.frustumCulled=false;
  return t=>{
    for(let i=0;i<112;i++){
      const f=i%2?1:-1, k=i%4>1;
      const x=f*((i*79.8528+t*(k?18:14)+12)%974-487);
      const Z=z+f*(k?2.3:6.25),len=!k&&i%7===0?8:4;
      o.scale.set(len,len>5?2.45:1.6,1.89);
      o.position.set(x,road+o.scale.y/2,Z);o.updateMatrix();cars.setMatrixAt(i,o.matrix);
      o.scale.set(.31,.48,1.8);o.position.set(x+len*.5,road+.65,Z);o.updateMatrix();lights.setMatrixAt(i,o.matrix);
    }
    cars.instanceMatrix.needsUpdate=lights.instanceMatrix.needsUpdate=true;
  };
}

// Two breaking bow waves and a broader turbulent trail behind the propeller.
// Coordinates are local to the hull so the froth tracks heading and scale.
function wake(){
  const geometry=new T.PlaneGeometry(88,40).rotateX(-Math.PI/2).translate(-28,.105,0);
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetUnits:-2,
    uniforms:{clock:{value:0},foamTint:{value:new T.Color(0xddebee)}},
    vertexShader:`
      varying vec2 local;
      void main(){
        local=position.xz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform float clock;
      uniform vec3 foamTint;
      varying vec2 local;
      float hash(vec2 v){
        vec3 h=fract(v.xyx*vec3(.1031,.1099,.1387));
        h+=dot(h,h.yzx+19.19);
        return fract((h.x+h.y)*h.z);
      }
      float turbulence(vec2 p){
        vec2 q=floor(p), r=fract(p);
        r=r*r*(3.-2.*r);
        return mix(mix(hash(q),hash(q+vec2(1.,0.)),r.x),
                   mix(hash(q+vec2(0.,1.)),hash(q+1.),r.x),r.y);
      }
      void main(){
        float aft=16.-local.x;
        float z=abs(local.y);
        vec2 stream=vec2(aft-clock*1.92,local.y);
        float f=turbulence(stream*.48)*.6+turbulence(stream*1.41+clock*.22)*.4;
        float width=1.16*sqrt(aft)+.047*aft+(f-.5)*(.57+.022*aft);
        float crest=(width-z)/(.61+.042*aft);
        float lines=exp(-crest*crest)*(1.-smoothstep(12.,60.,aft));
        float fan=z/(3.4+.064*aft);
        float prop=exp(-fan*fan)*smoothstep(19.,32.,aft)*(1.-smoothstep(26.,74.,aft));
        float fade=smoothstep(.0,2.,aft)*(.25+.75*smoothstep(.05,.88,f));
        float alpha=(.49*lines+.54*prop)*fade;
        gl_FragColor=vec4(foamTint,alpha);
        #include <colorspace_fragment>
      }`
  });
  return new T.Mesh(geometry,material);
}

function ferry(scene,size,heading){
  const g=new T.Group(),b=batch(g);
  const {add,bulb,bar}=b;
  const hull=new T.CylinderGeometry(1,.88,1,36);
  const ivory=0xe0ddcf;
  add(hull,0x9f3827,0,.16,0,15.8,1.1,4.78);
  add(hull,0x213441,0,1.19,0,16,1.28,4.9);
  add(hull,ivory,0,1.84,0,16,.17,4.9);
  for(let n=0;n<3;n++){
    const width=3.95-.3*n;
    add(box,ivory,-n*1.1,2.5+n*1.92,0,22-n*5,1.9,width*2);
    add(box,ivory,-n*1.1,3.49+n*1.92,0,22.8-n*5,.18,width*2+.53);
    for(const k of [-1,1]){
      add(box,0x213d49,-n*1.1,2.75+n*1.92,width*k,21.75-n*5,1,.11);
      for(let i=0;i<12-n*3;i++){
        const x=-10+n*1.39+i*1.75;
        add(box,ivory,x-.61,2.75+n*1.92,(width+.07)*k,.11,1,.072);
        if((i+n)%3!==0)bulb(x,2.82+n*1.92,(width+.03)*k,.255,0xffebbb);
      }
      if(n===0)for(let i=0;i<11;i++){
        const x=i*2-10;
        add(pipe,ivory,x,3.93,(width+.18)*k,.05,.79,.05);
        if(i===0)bar(x,4.3,(width+.18)*k,-x,4.3,(width+.18)*k,.067,ivory);
      }
    }
  }
  add(pipe,red,-5,8,0,1.19,2.78,1.19);
  add(pipe,iron,-5,9.6,0,1.27,.57,1.27);
  add(pipe,ivory,1.8,9,0,.1,5,.1);bulb(1.8,11.5,0,.27);
  add(box,ivory,1.8,10,0,.21,.16,3.91);
  add(box,0x213d49,3.8,6.42,0,.11,1.03,6.36);
  for(const k of [-1,1]){
    bar(1.8,10,0,.59,7.1,2.3*k,.052,ivory);
    bulb(1.8,10,1.94*k,.18,k<0?0xff5931:0x69f6b0);
  }
  b.finish();
  const foam=wake();g.add(foam);
  g.rotation.y=heading;g.scale.setScalar(size);scene.add(g);
  return {hull:g,uniforms:foam.material.uniforms};
}

export function bay(scene){
  const group=new T.Group();
  group.name='Bay traffic';scene.add(group);
  const cars=bridge(group);
  const ships=[ferry(group,1,0),ferry(group,1.3,Math.PI)];
  const [{hull:a},{hull:b}]=ships;
  const white=new T.Color(0xe6f8fa);
  return t=>{
    cars(t);
    for(const {uniforms} of ships){
      uniforms.clock.value=t;
      uniforms.foamTint.value.copy(white).lerp(scene.fog.color,.69);
    }
    a.position.set(18-32*Math.cos(.047*t+1),-2.56,-177+16*Math.sin(.047*t+1));
    a.rotation.y=Math.atan2(-16*Math.cos(.047*t+1),32*Math.sin(.047*t+1));
    b.position.set(-166+94*Math.cos(.023*t+.7),-2.57,-256+23*Math.sin(.023*t+.7));
    b.rotation.y=Math.atan2(-23*Math.cos(.023*t+.7),-94*Math.sin(.023*t+.7));
  };
}
