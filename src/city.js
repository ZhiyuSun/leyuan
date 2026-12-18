import * as T from 'three';

// Each island is drawn in shore coordinates. Two of the four islands face
// the opposite bank, so their x coordinates and their road markings mirror.
const TAU=Math.PI*2, step=60, slab=0x596773, lamp=0xffdc9b;
const taupe=[0xddceba,0xb3b8ba,0x89979c,0xc4c8c9,0xebe0c3];
const vegetation=[0x365c44,0x687c49,0x507855,0x354f48];
const walls=[
  ['#384d5c','#7e98ab','#a4b5ba','#253849'],
  ['#615e5c','#a6998c','#d0c5ae','#373b40'],
  ['#345059','#69929b','#9db2b0','#253b48'],
  ['#474e52','#aeada4','#dfd6bd','#333841'],
  ['#33404c','#626f7f','#8999aa','#242f3b']
];

// The far shores run on different bearings. Work in local street coordinates
// until the last step so buildings, seawalls and pavement share the same turn.
function bend(x,z){
  if(z>-420)return [x,z,0];
  const [angle,pivot]=x>0?[.225,210]:[-.094,-76];
  const c=Math.cos(angle),s=Math.sin(angle);
  return [pivot+c*(x-pivot)+s*(z+450),-450-s*(x-pivot)+c*(z+450),angle];
}

function surface(width,height){
  const canvas=document.createElement('canvas');
  canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext('2d');
  const tex=new T.CanvasTexture(canvas);
  tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=2;
  return {ctx,tex};
}
function windows(style,rand){
  // One wrap covers 24 bays by 48 floors. Different towers sample different
  // pieces of the sheet. Mipmapping keeps distant window grids from aliasing.
  const {ctx,tex}=surface(384,768);
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  const [base,panel,mullion,dark]=walls[style];
  const hotel=style===3, west=style===1;
  ctx.fillStyle=hotel?mullion:base;ctx.fillRect(0,0,384,768);
  // Shared floors and contiguous offices read at a distance, individual
  // lights, curtains and thin transoms resolve as the carriage passes by.
  const floors=Array.from({length:48},(_,j)=>.13+.06*Math.cos(j*.87));
  const glare=ctx.createLinearGradient(0,0,95,32);
  glare.addColorStop(0,'#ffdaa500');glare.addColorStop(.5,'#fbd9ae4a');
  glare.addColorStop(1,'#ffdaa500');
  for(let i=0;i<24;i++){
    const x=16*i;
    const frame=hotel?3:west?2:1;
    const glassW=16-frame-(hotel?2:0),glassH=hotel?10:west?11:14;
    if(i%4===0||west){
      ctx.fillStyle=mullion;ctx.fillRect(x,0,west?2:1,768);
      ctx.fillStyle='#17202d60';ctx.fillRect(x+frame,0,1,768);
    }
    for(let j=0;j<48;j++){
      const score=rand(), shade=rand();
      const blind=score<.18+.08*Math.cos(j*.87)?shade:rand();
      const on=score<floors[j];
      floors[j]=.1+(on?.2:0)+.065*Math.cos(j*.87);
      const a=x+frame,b=j*16+1;
      ctx.fillStyle=on?(shade<.47?'#eed3a4':'#f5b773'):shade<.37?dark:base;
      ctx.fillRect(a,b,glassW,glassH);
      ctx.fillStyle=on?'#fff4d5':panel;
      ctx.fillRect(a,b,glassW,on?3:blind<.48?2:6);
      if(blind>.67){
        ctx.fillStyle=on?'#5e433781':'#a9b6b93d';
        ctx.fillRect(a,b,glassW*.54,glassH);
      }
      ctx.fillStyle='#111a2a7d';ctx.fillRect(a+glassW*.55,b,1,glassH);
      ctx.fillRect(a,b+glassH-1,glassW,1);
      if(hotel||style===4){
        ctx.fillStyle=panel;ctx.fillRect(x,b+glassH,16,2);
        ctx.fillStyle=dark;ctx.fillRect(x,b+glassH+2,16,1);
      }
    }
    ctx.fillStyle=glare;ctx.fillRect(x,0,16,768);
  }
  return tex;
}

// Reusable roof plans. Equipment, grate shadows and conduits share the
// existing roof triangles, including the shallow chamfers on corner lots.
const planSize=192, atlasWidth=planSize*4, atlasHeight=atlasWidth+64;
function roofAtlas(){
  const {ctx,tex}=surface(atlasWidth,atlasHeight);
  let seed=992;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const rect=(color,...bounds)=>{ctx.fillStyle=color;ctx.fillRect(...bounds)};
  const disc=(color,x,z,r)=>{
    ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,z,r,0,TAU);ctx.fill();
  };
  for(let n=0;n<16;n++){
    ctx.save();ctx.translate(n%4*planSize,Math.floor(n/4)*planSize);
    rect(n%3?'#d1cebd':'#bec5cb',0,0,192,192);
    for(let i=0;i<12;i++)for(let j=0;j<12;j++){
      rect(rand()>.5?'#ffffff28':'#1625360f',16*i+1,16*j+1,15,15);
    }
    for(let j=0;j<1250;j++)rect('#1a24381e',rand()*188,rand()*188,3,1);
    for(const [inset,width,color] of [[10,10,'#16213649'],[5,4,'#646b6d'],[3,4,'#fffbee']]){
      ctx.lineWidth=width;ctx.strokeStyle=color;ctx.strokeRect(inset,inset,192-inset*2,192-inset*2);
    }
    // Raised cable trays and the shaded northeast side of a lift housing.
    rect('#19203547',91,23,6,146);rect('#ece7d4',90,22,3,146);
    rect('#19203547',31,110,125,5);rect('#ece7d4',30,109,125,2);
    rect('#1a202f4a',71,85,67,66);
    if(n%2===0){
      const y=n%4?22:132;
      rect('#18203082',30,y+5,138,40);
      for(let i=0;i<9;i++)for(let j=0;j<2;j++){
        const x=27+i*15;
        rect('#293f50',x,y+j*19,14,18);
        rect('#5d737f',x,y+j*19,14,7);
      }
    }
    const x=n%3?21:146,z=n%4?75:32;
    for(let j=0;j<3;j++){
      const y=z+j*30;
      rect('#0c182691',x+5,y+6,28,29);
      rect('#f8f5e7',x,y,27,28);
      disc('#374048',x+13,y+13,11);
      disc('#626769',x+13,y+13,8);
      disc('#252d33',x+13,y+13,4);
    }
    if(n%2){
      for(let i=0;i<4;i++){
        const r=36+i*31;
        rect('#2b313b79',r,34,29,23);
        rect('#edeee8',r-4,28,29,22);
        for(let j=0;j<4;j++)rect('#646e76',r-2,31+j*4,24,3);
      }
    }
    ctx.restore();
  }
  // The lower strip belongs to the seawall, with panel joints and fenders.
  rect('#e5e3db',0,atlasWidth,atlasWidth,64);
  for(let x=0;x<atlasWidth;x+=16){
    rect('#222a3875',x,atlasWidth,1,64);
    if(x%64===0)rect('#2a323d',x,atlasWidth,5,59);
  }
  rect('#101b3345',0,atlasWidth,atlasWidth,14);
  rect('#151f3674',0,atlasWidth+44,atlasWidth,20);
  return tex;
}

// The same wall buffer contains towers of different heights, including
// bevelled and tapered sections. A warm key light catches western edges.
function meshData(parent,map){
  const p=[],uv=[],colors=[],idx=[];
  function vertex(x,y,z,u,v,c){
    const [X,Z]=bend(x,z);
    p.push(X,y,Z);uv.push(u,v);colors.push(c.r,c.g,c.b);
  }
  function side(ax,az,bx,bz,cx,cz,dx,dz,y,h,u,v,bays,floors,c1,c2){
    const i=p.length/3;
    vertex(ax,y,az,u,v,c1);vertex(bx,y,bz,u+bays,v,c1);
    vertex(cx,y+h,cz,u+bays,v+floors,c2);vertex(dx,y+h,dz,u,v+floors,c2);
    idx.push(i,i+2,i+1,i,i+3,i+2);
  }
  function roof(x,y,z,ring,c){
    const n=p.length/3;
    const type=Math.abs(Math.floor(x*32.4+z*78.3+y*61.5))%16;
    const u=(type%4+.5)*planSize/atlasWidth;
    const v=1-(Math.floor(type/4)+.5)*planSize/atlasHeight;
    const sx=(planSize*.5-2)/atlasWidth/Math.max(...ring.map(p=>p[0]-x));
    const sz=(planSize*.5-2)/atlasHeight/Math.max(...ring.map(p=>p[1]-z));
    vertex(x,y,z,u,v,c);
    for(const [xx,zz] of ring)vertex(xx,y,zz,u+(xx-x)*sx,v-(zz-z)*sz,c);
    for(let i=0;i<ring.length;i++)idx.push(n,n+1+(i+1)%ring.length,n+1+i);
  }
  function finish(){
    if(!idx.length)return;
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(p,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geometry.setIndex(idx);
    parent.add(new T.Mesh(geometry,new T.MeshBasicMaterial({map,vertexColors:true})));
  }
  return {side,roof,finish};
}

export function makeCity(scene){
  let seed=10027;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const pick=a=>a[Math.floor(rand()*a.length)];
  const root=new T.Group();root.name='Bay districts';scene.add(root);
  const tile=walls.map((_,i)=>meshData(root,windows(i,rand)));
  const solid=meshData(root,roofAtlas());
  const boxes=[],leaves=[],beacons=[],cars=[];
  const temp=new T.Object3D();
  function part(list,x,y,z,w,h,d,col,rotation=0){
    const [X,Z,r]=bend(x,z);
    temp.position.set(X,y,Z);temp.scale.set(w,h,d);
    temp.rotation.set(0,rotation+r,0);temp.updateMatrix();
    list.push([temp.matrix.clone(),new T.Color(col)]);
  }
  function instanced(list,geometry,material){
    const m=new T.InstancedMesh(geometry,material,list.length);
    for(let i=0;i<list.length;i++){
      m.setMatrixAt(i,list[i][0]);m.setColorAt(i,list[i][1]);
    }
    root.add(m);
  }
  const box=(x,y,z,w,h,d,c,rot=0)=>part(boxes,x,y,z,w,h,d,c,rot);
  const light=(x,y,z,w,h,d,c=lamp)=>part(beacons,x,y,z,w,h,d,c);
  // A separate stream for pavement wear, paving joints and small fittings.
  // Changing this level of detail must not move streets or buildings.
  let detailSeed=492;
  const detail=()=>((detailSeed=Math.imul(1664525,detailSeed)+1013904223>>>0)/4294967296);

  function buildingFace(x,z,y,w,d,h,style,cut=0,taper=1){
    const ring=(r)=>{
      const a=w*r/2,b=d*r/2,c=cut*r;
      return (cut>0?
        [[-a+c,-b],[a-c,-b],[a,-b+c],[a,b-c],[a-c,b],[-a+c,b],[-a,b-c],[-a,-b+c]]:
        [[-a,-b],[a,-b],[a,b],[-a,b]]).map(([u,v])=>[x+u,z+v]);
    };
    const base=ring(1), top=ring(taper);
    const tint=.87+rand()*.25;
    for(let i=0;i<base.length;i++){
      const j=(i+1)%base.length;
      const [ax,az]=base[i],[bx,bz]=base[j], [cx,cz]=top[j],[dx,dz]=top[i];
      const len=Math.hypot(bx-ax,bz-az);
      const glare=Math.max(0,(az-bz)*.78/len+(bx-ax)*.61/len);
      const color=new T.Color().setRGB(.78+glare*1.08,.88+glare*.53,1.06+glare*.09);
      color.multiplyScalar(tint);
      tile[style].side(ax,az,bx,bz,cx,cz,dx,dz,y,h,
        Math.floor(rand()*24)/24,Math.floor(rand()*48)/48,
        Math.max(1,Math.round(len/2.7))/24, Math.max(1,Math.round(h/3.4))/48,
        color.clone().multiplyScalar(y>15?.88:.42),color);
    }
    solid.roof(x,y+h,z,top,new T.Color(pick(taupe)).multiplyScalar(1.18));
  }
  function tower(x,z,w,d,h,feature=false,far=false){
    const panel=pick(taupe);
    let style=pick([0,0,1,2,3,3,4]);
    const cut=rand()<.32?Math.min(w,d)*.185:0;
    if(feature){
      // A stepped hotel with a lantern, inset observation deck and mast.
      style=x<0?0:2;
      let y=0;
      for(const [ratio,portion] of [[1,.14],[.81,.52],[.65,.14],[.49,.078]]){
        const a=ratio*w,b=ratio*d;
        buildingFace(x,z,y,a,b,h*portion,style,Math.min(a,b)*.17,.935);
        for(const f of [-1,1]){
          box(x+f*a*.306,y+h*portion*.5,z,.88,h*portion,b*.982,0xe3c4a1);
        }
        y+=h*portion;
        light(x,y,z,.87*a,.95,.88*b);
      }
      box(x,y+4,z,8,8,8,0x324456);
      light(x,y+8,z,9,2,9,0xffbb64);
      const m=h-y-9;
      box(x,y+9+.5*m,z,.9,m,.9,0xffd3bb);
      light(x,h,z,1.9,2,1.9,0xff684e);
      return;
    }
    if(h>58&&rand()<.62){
      const base=Math.round(h*.17);
      buildingFace(x,z,0,w,d,base,(style+2)%5,cut);
      const tubeH=h-base;
      const slim=rand()<.6?.8:.98;
      buildingFace(x,z,base,w*.82,d*.78,tubeH,style,cut*.75,slim);
      w*=.82*slim;d*=.78*slim;
      light(x,h-1,z,w*1.015,.68,d*1.02);
    }else{
      buildingFace(x,z,0,w,d,h,style,cut);
    }
    if(far&&h<70)return;
    if(!far&&h>54&&w>20&&d>20&&Math.floor(x+z)%3===0){
      // Sky-facing landing pads become readable as the seat tips forward.
      const radius=Math.min(w,d)*.35;
      box(x,h+.28,z,2.2*radius,.56,2.2*radius,0x384e55);
      for(let k=0;k<20;k++){
        const a=k*TAU/20;
        box(x+radius*Math.sin(a),h+.68,z+radius*Math.cos(a),.32*radius,.25,.52,0xffc466,a);
        if(k%5===0)light(x+radius*Math.sin(a),h+.98,z+radius*Math.cos(a),.8,.5,.8,0xff795f);
      }
      for(const f of [-1,1])box(x+f*.33*radius,h+.69,z,.95,.26,1.06*radius,0xfffbea);
      box(x,h+.69,z,.7*radius,.25,.92,0xfffbea);
    }else if(h>55&&rand()<.38){
      box(x,h+2.4,z,.53*w,4.8,.6*d,panel);
      box(x,h+5,z,.55*w,.7,.62*d,slab);
      if(h>87)light(x,h+5.6,z,.56*w,.5,.62*d,0xffb669);
    }else if(!far&&w>19&&rand()<.24){
      // Enclosed sky pool with a sun deck.
      box(x,h+.2,z,w*.67,.4,d*.55,0xffe6bf);
      box(x,h+.52,z,w*.61,.34,d*.45,0x428e9c);
      for(let i=-1;i<=1;i++)box(x+w*i*.18,h+.3,z+d*.36,2,.6,1,0xffd1b5);
    }else{
      box(x-w*.13,h+1.1,z+d*.13,.31*w,2.2,.28*d,panel);
      if(!far&&w>18)box(x+w*.2,h+.8,z-d*.22,.17*w,1.6,.15*d,slab);
    }
    if(h>68&&detail()<.63){
      const X=x+w*.32,Z=z+d*.24;
      const mast=5+detail()*12;
      box(X,h+mast/2,Z,.42,mast,.42,0x879096);
      light(X,h+mast,Z,.91,.8,.91,0xff795a);
      box(X,h+mast*.72,Z,1.8,1.5,.45,0xc3c2b3);
    }
  }

  function island(sign,far){
    // u runs inland from the bay. v is the world z coordinate.
    const nx=9,nz=far?6:13;
    const u0=far?(sign<0?88:226):130,v0=far?-804:sign<0?-192:-172;
    const u1=u0+nx*step,v1=v0+nz*step;
    const xMin=u0-18,zMin=far?v0-14:-206,xMax=u1+18,zMax=v1+14;
    const w=xMax-xMin,h=zMax-zMin;
    const profile=far?
      [[xMin+132,zMin],[xMax-20,zMin],[xMax,v0+68],[xMax-11,v1-66],
       [xMax-53,zMax-7],[u0+100,zMax],[xMin+4,v1-4],[xMin,v1-80],
       [xMin+75,v1-174],[xMin+86,v1-265]]:
      [[xMin+16,zMin+15],[xMin+97,zMin],[u1-19,zMin],[xMax,zMin+61],
       [xMax,v0+234],[xMax-21,v0+285],[xMax,v0+355],[xMax,v1-97],
       [u1-40,v1+4],[u0+135,zMax],[xMin+63,v1-40],[xMin+27,v1-72],
       [xMin+9,v1-172],[xMin+16,v1-247],[xMin,v1-346],[xMin,v0+37]];
    const scale=far?1.25:2;
    const {ctx,tex}=surface(Math.ceil(w*scale),Math.ceil(h*scale));
    ctx.scale(scale,scale);ctx.translate(-xMin,-zMin);
    ctx.fillStyle=far?'#7c8876':'#758064';ctx.fillRect(xMin,zMin,w,h);
    const shade=[],lamps=[];
    function line(c,size,...pts){
      ctx.beginPath();ctx.moveTo(...pts[0]);
      for(let j=1;j<pts.length;j++)ctx.lineTo(...pts[j]);
      ctx.strokeStyle=c;ctx.lineWidth=size;ctx.stroke();
    }
    function road(a,b,main=false){
      const surface=main?'#464a4f':'#55585a';
      line('#ada9a0',16,a,b);line('#e4d6c0',13,a,b);line('#393e44',12,a,b);
      line(surface,10.6,a,b);
      ctx.setLineDash(main?[]:[3.5,4.5]);line(main?'#e4af62':'#c4b692',main?.53:.41,a,b);
      ctx.setLineDash([]);
      for(const f of [-1,1]){
        const m=a[0]===b[0]?f*4.95:0,n=m===0?f*4.95:0;
        line('#abab9f',.33,[a[0]+m,a[1]+n],[b[0]+m,b[1]+n]);
      }
    }
    for(let i=0;i<=nx;i++){
      const u=u0+i*step;
      const extend=!far&&u===550;
      road([u,extend?zMin:v0],[u,v1],i%3===1);
    }
    for(let j=0;j<=nz;j++){
      const v=v0+j*step;road([u0,v],[u1,v],j%4===0);
    }
    if(!far){
      for(const z of [-12,32])road([xMin,z],[u0,z]);
    }
    const contour=profile.map(([u,z])=>{
      const [X,Z]=bend(sign*u,z);
      return new T.Vector2(X,Z);
    });
    const faces=T.ShapeUtils.triangulateShape(contour,[]);
    const shore=new T.BufferGeometry();
    shore.setAttribute('position',new T.Float32BufferAttribute(contour.flatMap(({x,y})=>[x,0,y]),3));
    shore.setAttribute('uv',new T.Float32BufferAttribute(profile.flatMap(([u,z])=>[(u-xMin)/w,1-(z-zMin)/h]),2));
    shore.setIndex(faces.flatMap(([a,b,c])=>[a,c,b]));
    root.add(new T.Mesh(shore,new T.MeshBasicMaterial({map:tex})));
    const lower=new T.Color(0x313940),upper=new T.Color(0xabaaa0);
    for(let i=0;i<profile.length;i++){
      const [u,z]=profile[i],[U,Z]=profile[(i+1)%profile.length];
      const x=sign*u,X=sign*U,len=Math.hypot(x-X,z-Z);
      const pts=sign>0?[x,z,X,Z]:[X,Z,x,z];
      solid.side(...pts,pts[2],pts[3],pts[0],pts[1],-3.4,3.4,.002,.002,
        Math.min(.996,len/160),60/atlasHeight,lower,upper);
      if(!far){
        // Leave a cutout in the parapet for the suspension bridge approach.
        if(z===zMin&&Z===zMin){
          for(const [a,b] of [[u,543],[557,U]]){
            box(sign*(a+b)/2,.26,z,b-a,.5,.72,0xb7b5aa);
          }
        }else if(Math.min(u,U)>xMin+17||Math.min(z,Z)>60||Math.max(z,Z)<-30){
          const a=Math.atan2(z-Z,X-x);
          box((X+x)*.5,.27,(z+Z)*.5,len,.54,1.18,0xc7bfae,a);
        }
      }
    }
    const shape=new Path2D();
    for(const [u,z] of profile)shape.lineTo(u,z);
    shape.closePath();
    ctx.strokeStyle='#918b80';ctx.lineWidth=11;ctx.stroke(shape);
    ctx.strokeStyle='#c9bfaf';ctx.lineWidth=8;ctx.stroke(shape);
    ctx.strokeStyle='#7e7669';ctx.lineWidth=3;ctx.stroke(shape);
    if(!far)road([550,zMin],[550,v0]);

    function tree(u,z,size){
      const r=size*.36;
      ctx.fillStyle='#1d283872';ctx.beginPath();
      ctx.ellipse(u+sign*.38*size,z+.27*size,r*1.75,r,.58*sign,0,TAU);ctx.fill();
      part(leaves,u*sign,size*.55,z,r*2,r*2.4,r*2,pick(vegetation),rand()*3);
    }
    function shadow(u,z,dx,dz,height){
      // Project onto the street map instead of rendering a second shadow pass.
      const x=u-sign*dx*.5, y=z+dz*.5;
      const a=sign*height*.62,b=height*.48;
      const path=new Path2D();
      path.moveTo(x,y);path.lineTo(x+a,y+b);
      path.lineTo(x+sign*dx+a,y+b);path.lineTo(x+sign*dx+a,y+b-dz);
      path.lineTo(x+sign*dx,y-dz);path.lineTo(x,y-dz);path.closePath();
      shade.push(path);
    }
    function greenSpace(u,v,i,j){
      const design=sign>0?(i+2*j)%4:(i+j)%3;
      const white='#fff5da';
      if(sign>0&&design===2){
        // Paired clay courts with white lines and dark nets.
        ctx.fillStyle='#2d615a';ctx.fillRect(u-20,v-18,40,36);
        for(const f of [-1,1]){
          const a=u+f*9.3;
          ctx.fillStyle='#b36a53';ctx.fillRect(a-8.4,v-16,16.8,32);
          ctx.strokeStyle=white;ctx.lineWidth=.48;
          ctx.strokeRect(a-6.2,v-12,12.4,24);
          ctx.strokeRect(a-4.8,v-6.6,9.6,13.2);
          line(white,.46,[a,v-6.6],[a,v+6.6]);
          if(!far){
            box(a,.51,v,14,1.02,.18,0x223458);
            box(a,1.04,v,14,.13,.26,0xffefbb);
          }
        }
        for(let k=-1;k<=1;k++)tree(u+16*k,v+19,4.2+rand()*1.8);
      }else if(sign>0&&design===0){
        // Oval track and a small green football pitch.
        ctx.fillStyle='#3d6b51';ctx.fillRect(u-16,v-20,32,40);
        for(let k=0;k<5;k++){
          ctx.fillStyle=k%2?'#c38f6e':'#a8584a';
          ctx.beginPath();ctx.ellipse(u,v,15-k*.84,20-k*.84,0,0,TAU);ctx.fill();
        }
        ctx.fillStyle='#648554';
        ctx.beginPath();ctx.ellipse(u,v,10.7,15.8,0,0,TAU);ctx.fill();
        ctx.lineWidth=.6;ctx.strokeStyle=white;ctx.strokeRect(u-6.8,v-10.4,13.6,20.8);
        ctx.beginPath();ctx.arc(u,v,3,0,TAU);ctx.stroke();
        line(white,.49,[u-6.8,v],[u+6.8,v]);
        for(let k=0;k<5;k++)tree(u+18,v-14+7*k,4.7+rand()*2);
      }else if(sign<0&&design===1){
        line('#eeb88d',3,[u-21,v+21],[u+21,v-21]);
        line('#ffd395',3,[u+21,v+21],[u-21,v-21]);
        ctx.beginPath();ctx.arc(u,v,10,0,TAU);
        ctx.fillStyle='#53898e';ctx.fill();ctx.lineWidth=1.8;ctx.strokeStyle='#cbb8a2';ctx.stroke();
        for(let t=0;t<10;t++){
          const a=t*TAU/10;
          tree(u+17*Math.cos(a),v+17*Math.sin(a),5+rand()*5);
        }
      }else{
        // Winding path around an irregular pond and a grove of shade trees.
        ctx.fillStyle=pick(['#587448','#899467','#4c6b58']);ctx.fillRect(u-22,v-22,44,44);
        ctx.beginPath();ctx.moveTo(u-22,v+16);
        ctx.bezierCurveTo(u+9,v+21,u+8,v+3,u+18,v-22);
        ctx.lineWidth=3;ctx.strokeStyle='#c8bc9f';ctx.stroke();
        ctx.fillStyle='#406b7a';
        for(let k=0;k<4;k++){
          ctx.beginPath();ctx.arc(u-12+3*k,v+1-4*k,5+rand()*2,0,TAU);ctx.fill();
        }
        for(let k=0;k<8;k++)tree(u+18-rand()*7,v+4+rand()*13,4+rand()*6);
        for(let k=0;k<6;k++)tree(u-17+rand()*9,v-19+rand()*7,4+rand()*6);
      }
    }
    function block(u,v,i,j){
      // Clip out a few whole lots to give the shore a changing silhouette.
      if(far&&(i===0&&j<4||i===1&&j<2||i===8&&j===5))return;
      if(!far&&(j===12&&i<2||j===11&&i===0||j===12&&i===8))return;
      const feature=!far&&((sign<0&&i===1&&j===0)||(sign>0&&i===2&&j===1));
      const garden=!feature&&((!far&&i===0&&(j===1||j===(sign>0?4:5)))||rand()<.1);
      ctx.fillStyle=garden?'#536e4e':pick(['#988e7e','#97948e','#9a897e','#a8a9a1']);
      ctx.fillRect(u-21,v-21,42,42);
      // Offset zebra stripes on the approach to each intersection.
      ctx.fillStyle='#ddd7ca';
      for(let k=0;k<6;k++){
        ctx.fillRect(u-35+k*1.83,v-21.5,.92,2.3);
        ctx.fillRect(u-21.5,v-35+k*1.83,2.3,.92);
      }
      if(garden)return greenSpace(u,v,i,j);
      if(!far&&detail()<.57){
        // Paint parked cars on the road texture, leaving moving cars in 3D.
        ctx.save();ctx.translate(u,v);ctx.rotate(Math.floor(detail()*4)*TAU/4);
        ctx.fillStyle='#626365';ctx.fillRect(-17,16,34,6);
        const paint=['#dcdcd4','#bb6e53','#4a5961','#29323c','#978577'];
        for(let n=0;n<11;n++){
          const x=n*3-16;
          ctx.fillStyle='#ffffff77';ctx.fillRect(x,16.5,.36,5);
          if(detail()<.35)continue;
          ctx.fillStyle='#212634';ctx.fillRect(x+1.2,17.7,2,4.3);
          ctx.fillStyle=paint[Math.floor(detail()*paint.length)];ctx.fillRect(x+.7,17,2,4.3);
          ctx.fillStyle='#283644';ctx.fillRect(x+.7,18.1,2,.8);
        }
        ctx.restore();
      }
      const inland=Math.hypot(i-2.1,j-2.0),midtown=Math.hypot(i-5,j-8.9);
      let tall=far?33+95*Math.exp(-.4*Math.hypot(i-3,j-4)):
        24+102*Math.exp(-.37*inland)+73*Math.exp(-.35*midtown);
      if(!far&&i===0)tall=31;
      if(far&&i<=1)tall=32;
      function plot(a,b,dx,dz,height,spire=false){
        shadow(a,b,dx,dz,height);shadow(a,b,dx,dz,7);
        tower(a*sign,b,dx,dz,height,spire,far);
      }
      if(feature){
        plot(u,v,35,32,sign>0?218:192,true);
      }else if(rand()<.32){
        for(const f of [-1,1]){
          const a=rand()*6-3,m=13+rand()*4,n=24+rand()*8,height=13+rand()*tall*.65;
          if((i+j)%2)plot(u+f*10,v+a,m,n,height);
          else plot(u+a,v+f*10,n,m,height);
        }
      }else{
        const a=rand()*6-3,b=rand()*6-3;
        const height=17+rand()*tall;
        plot(u+a,v+b,21+rand()*12,18+rand()*15,height);
      }
      if(!far){
        for(let k=0;k<3;k++)tree(u-15+k*14,v-20,4+rand()*3.8);
        light(sign*(u+20),3.4,v+20,.95,.9,.95);lamps.push([u+20,v+20]);
        box(sign*(u+20),1.6,v+20,.2,3.2,.2,slab);
      }
    }
    for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){
      block(u0+(i+.5)*step,v0+(j+.5)*step,i,j);
    }
    // Cast after all plots have been drawn, so shadows continue across lots.
    ctx.fillStyle='#17243760';
    for(const path of shade)ctx.fill(path);
    for(let i=0;i<6000;i++){
      ctx.fillStyle=i%2?'#fcf4d311':'#141d2b13';
      ctx.fillRect(xMin+w*detail(),zMin+h*detail(),1+detail()*2,detail()*4);
    }
    for(const [x,z] of lamps){
      const g=ctx.createRadialGradient(x,z,0,x,z,9);
      g.addColorStop(0,'#ffce818a');g.addColorStop(.48,'#fac38032');g.addColorStop(1,'#fcb97000');
      ctx.fillStyle=g;ctx.fillRect(x-9,z-9,18,18);
    }
    if(!far){
      // Floating docks in the lee of the quay, outside the ferry channel
      // and clear of the two bridge ramps.
      for(const c of (sign>0?[254,432]:[299])){
        const quay=0x847669;
        box(sign*c,-1.67,zMin-13,3.1,1.4,29,quay);
        box(sign*c,-1.67,zMin-26,59,1.4,2.7,quay);
        for(let k=-3;k<=3;k++){
          const x=sign*(c+k*9.5);
          box(x,-1.78,zMin-32,1.7,1.3,13,quay);
          if(k%3===0)light(x,-.72,zMin-38,.75,.7,.75);
          if(k===3||detail()<.28)continue;
          const X=x+sign*4.75,Z=zMin-33;
          box(X,-1.9,Z,3.6,1.7,9.4,0xebebda);
          box(X,-.68,Z+.85,2.9,.83,4.7,0x425769);
          box(X,-.19,Z+.85,3.1,.22,4.1,0xece6d8);
          if(k%2)box(X,3.72,Z,.18,8.6,.18,0xe3e0d2);
        }
      }
      // Tree-lined riverside promenades and small town-to-park crossings.
      for(let j=0;j<32;j++){
        const z=-141+j*9.6;
        if(Math.min(Math.abs(z-32),Math.abs(z+12))>9)tree(121,z,4+rand()*3);
      }
      for(const z of [-12,32]){
        const cx=109*sign;
        box(cx,-.51,z,32,1,7.5,slab);box(cx,.1,z,32,.19,7.2,0xa19887);
        for(const f of [-1,1]){
          for(let j=0;j<=8;j++)box((93+4*j)*sign,.62,z+3.49*f,.25,1.1,.26,0xf7c692);
          light(cx,1.15,z+3.49*f,32,.17,.3);
        }
      }
      const paint=[0xe6bc6f,0xb85345,0xf4f4ec,0x71849d,0xa7b8c2,0x414a54];
      for(let i=0;i<7;i++)for(const dir of [-1,1]){
        const u=u0+(1+i)*step+dir*2.9;
        const v=v0+(1+i)*step-dir*2.9;
        for(let k=0;k<5;k++){
          const north=k%2===0;
          const length=north?nz*step-18:nx*step-18;
          cars.push({x:sign*(north?u:u0+9),z:north?v0+9:v,
            dx:north?0:sign,dz:north?1:0,length,speed:(8+i*.8)*dir,
            offset:(k/5+rand()*.1)*length,color:pick(paint)});
        }
      }
    }
  }
  for(const f of [-1,1]){island(f,false);island(f,true)}
  for(const mesh of [...tile,solid])mesh.finish();
  const diffuse=new T.MeshLambertMaterial();
  instanced(boxes,new T.BoxGeometry(),diffuse);
  instanced(beacons,new T.BoxGeometry(),new T.MeshBasicMaterial());
  const crown=new T.IcosahedronGeometry(.5,0);
  const p=crown.attributes.position, canopy=[];
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const shade=.83+.84*y-.24*z-.17*x;
    canopy.push(shade,shade,.85*shade);
    p.setXYZ(i,x*(.85+y*.2),y,z*(.9-y*.18));
  }
  crown.setAttribute('color',new T.Float32BufferAttribute(canopy,3));
  instanced(leaves,crown,new T.MeshLambertMaterial({vertexColors:true}));

  const traffic=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),cars.length*3);
  traffic.instanceMatrix.setUsage(T.DynamicDrawUsage);
  traffic.frustumCulled=false;root.add(traffic);
  const headlight=new T.Color(0xfff5ba),tail=new T.Color(0xff6148);
  const carParts=[0,2.2,-2.2];
  cars.forEach(({color},i)=>{
    traffic.setColorAt(i*3,new T.Color(color));
    traffic.setColorAt(i*3+1,headlight);traffic.setColorAt(i*3+2,tail);
  });
  temp.rotation.set(0,0,0);
  function update(t){
    for(let i=0;i<cars.length;i++){
      const {x,z,length,speed,offset,dx,dz}=cars[i];
      const u=((offset+t*speed)%length+length)%length;
      for(let j=0;j<3;j++){
        const pos=u+carParts[j]*Math.sign(speed);
        temp.position.set(x+dx*pos,.91,z+dz*pos);
        const long=j===0?4.2:.57;
        temp.scale.set(dx===0?1.97:long,j===0?1.7:.83,dz===0?1.97:long);
        temp.updateMatrix();traffic.setMatrixAt(i*3+j,temp.matrix);
      }
    }
    traffic.instanceMatrix.needsUpdate=true;
  }
  update(0);
  headlands(root,rand);
  return update;
}

// The far ridge sits in front of the finite sea mesh. Its scalloped
// shoreline stays visible from altitude, with a low pass under the sunset.
function headlands(root,rand){
  const {sin,cos,hypot}=Math;
  const positions=[],indices=[],colors=[],uv=[];
  function vertex(x,y,z,color){
    positions.push(x,y,z);colors.push(color.r,color.g,color.b);
    uv.push((x+.26*y)/169,(z+.55*y)/169);
  }
  function stitch(first,n,inward=false){
    for(let i=0;i<n;i++){
      const a=first+i,b=first+(i+1)%n;
      if(inward)indices.push(a,b,a-n,b,b-n,a-n);
      else indices.push(a,a-n,b,b,a-n,b-n);
    }
  }
  const N=360;
  for(let layer=0;layer<5;layer++){
    const start=positions.length/3;
    for(let j=0;j<N;j++){
      const a=j*TAU/N;
      const pass=Math.min(1,Math.abs(sin((a-.125)*.5))*5.4);
      const bluff=.51+.17*cos(a*11)+.18*sin(23*a)+.08*sin(43*a)+.06*cos(95*a);
      const beach=2350+90*cos(9*a)+78*sin(19*a)+94*sin(a*5)+38*cos(a*32);
      const stamp=rand()*16;
      const edge=3200/Math.max(Math.abs(sin(a)),Math.abs(cos(a)));
      const height=9+pass*bluff*219;
      // At the top of the ride the square outer edge of the ocean would
      // peek out behind a low ridge. Let the valley run further out to sea.
      const r=layer===4?Math.max(beach+418,edge*(1-height/685))+stamp:
        beach+[0,41,116,245][layer]+stamp;
      const y=[-8,.8,height*.33,height*.76,height][layer];
      const color=new T.Color([0x89989e,0x79909e,0x7c8e97,0x778794,0x8a969b][layer]);
      color.lerp(new T.Color(0xffbd84),.96*(1-pass)).multiplyScalar(1.04+bluff*.12);
      vertex(sin(a)*r,y,-cos(a)*r,color);
    }
    if(layer)stitch(start,N);
  }

  function ridge(x,z,w,d,h,bearing=0){
    const n=w<110?18:34;
    const phase=rand()*TAU,skew=.18*rand()-.09;
    const far=Math.min(1,Math.max(0,(hypot(x,z)-390)/1350));
    const glow=Math.max(0,1-Math.abs(x+.125*z)/(185+Math.max(-z,0)*.65));
    const haze=new T.Color(0x8e9ca2).lerp(new T.Color(0xeeb888),glow);
    const scale=[1.09,1.035,.986,.81,.58,.32,.14];
    for(let layer=0;layer<scale.length;layer++){
      const start=positions.length/3;
      for(let i=0;i<n;i++){
        const a=TAU*i/n;
        const footprint=1+.11*sin(a*3+phase)+.092*cos(a*5-phase)+.055*sin(a*9+phase);
        const t=scale[layer],r=footprint*t;
        const X=w*(cos(a)*r+skew*(1-t)),Z=d*(sin(a)*r-.16*(1-t));
        const u=x+cos(bearing)*X-sin(bearing)*Z,v=z+sin(bearing)*X+cos(bearing)*Z;
        const crown=.8+.14*sin(a*2+phase)+.14*cos(a*5-phase)+.22*rand();
        const y=layer===0?-6:layer===1?-.82:layer===2?1.13:
          1.13+(1-t)*h*crown;
        const base=[0x324b59,0xbfa887,0x676e66,0x3e584e,0x536858,0x677567,0x797d75];
        const color=new T.Color(base[layer]);
        const light=.87-.33*cos(a+bearing)-.12*sin(a+bearing)+rand()*.37;
        color.multiplyScalar(light);
        color.lerp(new T.Color(0x708393),far*.74);
        color.lerp(haze,far*(.83-.2*Math.max(0,y/h))+.092*glow);
        vertex(u,y,v,color);
      }
      if(layer)stitch(start,n,true);
    }
    const center=positions.length/3;
    const c=new T.Color(0x828579).lerp(haze,far*.76);
    vertex(x+skew*w*cos(bearing)+.16*d*sin(bearing),h,z+skew*w*sin(bearing)-.16*d*cos(bearing),c);
    for(let j=0;j<n;j++)indices.push(center,center-n+(j+1)%n,center-n+j);
  }
  // A broken volcanic chain across the outer bay. Keep the central channel
  // open, and carry the two city peninsulas into larger land masses.
  const terrain=[
    [-1130,-1191,580,260,170,.12],[-488,-1373,330,155,112,-.54],
    [-121,-1522,190,84,55,.09],[32,-1577,96,37,24,-.13],
    [685,-1393,365,166,145,-.33],[1312,-1210,466,173,180,.58],
    [456,-1091,204,91,56,-.35],[335,-1040,91,49,27,-.45],
    [-356,-1005,342,106,115,.13],[-189,-911,142,52,52,-.19],
    [-808,-777,147,94,78,.43],[932,-870,218,127,122,-.77],
    [-1023,-448,288,109,83,.9],[-846,53,349,159,146,1.58],
    [1114,-310,303,169,133,.47],[841,-148,93,132,57,.55],
    [915,201,409,155,193,-1.3],[817,486,192,89,83,-1.09],
    [-1156,516,398,197,142,-.88],[-708,802,248,143,126,-.51],
    [-263,892,516,239,132,.12],[448,821,443,215,169,-.03],
    [-37,529,110,84,43,-.3],[-31,344,45,113,37,.52],
    [36,275,57,43,24,.82],[-56,209,35,51,17,-.83],
    [86,377,33,51,24,-.27],[8,179,26,13,8,.32],
    [-79,-716,42,87,33,.13],[-59,-609,31,27,14,-.03],
    [192,-841,49,63,28,.56],[190,-762,24,28,13,.04]
  ];
  for(const args of terrain)ridge(...args);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  // Broad woodland patches with finer rock and canopy texture. The coarsest
  // mip levels average out across the distant silhouettes.
  const {ctx,tex}=surface(512,512);
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  ctx.fillStyle='#ecece9';ctx.fillRect(0,0,512,512);
  for(let i=0;i<15600;i++){
    const x=rand()*512,z=rand()*512,w=i<400?rand()*38+14:rand()*6+1;
    ctx.fillStyle=rand()<.45?'#3442461b':'#fcfff941';
    ctx.fillRect(x,z,w,w*.83);
  }
  // Atmospheric perspective is baked per vertex because most ridges lie
  // beyond the scene's linear fog limit. This keeps successive ridges legible.
  const coast=new T.Mesh(geometry,new T.MeshBasicMaterial({vertexColors:true,map:tex,fog:false}));
  // Fade the fine texture well before the final ridge. In backlight the
  // intervening air takes on some of the warm colour of the solar disc.
  coast.material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 ridgePoint;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\n ridgePoint=position;');
    shader.fragmentShader='varying vec3 ridgePoint;\n'+shader.fragmentShader.replace(
      '#include <opaque_fragment>',`
        vec3 ray=ridgePoint-cameraPosition;
        float haze=smoothstep(310.,1540.,length(ray));
        float golden=smoothstep(.38,1.,dot(normalize(ray),normalize(vec3(.125,.061,-1.))));
        vec3 tint=mix(vec3(.31,.42,.51),vec3(.85,.57,.365),golden);
        outgoingLight=mix(outgoingLight,tint*diffuse,haze*.49);
        #include <opaque_fragment>
      `);
  };
  coast.name='Headlands';root.add(coast);
}
