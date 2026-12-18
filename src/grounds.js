import * as T from 'three';

// Do not let procedural surface variation change the park layout.
function randomSequence(seed){
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}

function swatch(n,data){
  const tex=new T.DataTexture(data,n,n);
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.magFilter=T.LinearFilter;
  tex.minFilter=T.LinearMipmapLinearFilter;
  tex.anisotropy=4;
  tex.needsUpdate=tex.generateMipmaps=true;
  return tex;
}

// A 6.4 m repeat of staggered 800 x 400 mm slabs. The channels hold
// albedo, the gloss mask and turf noise, with mipmaps for the high view.
export function plazaMaterial(map){
  const rnd=randomSequence(311),n=1024;
  const data=new Uint8Array(n*n*4);
  const tint=Array.from({length:128},()=>.843+.286*rnd());
  const grain=Array.from({length:128*128},()=>rnd()-.5);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=(x+y*n)*4;
    const px=x+(y&64),u=px&127,v=y&63;
    const f=grain[(x>>3)+128*(y>>3)];
    const edge=Math.min(u,127-u,v,63-v)+.52*(rnd()-.5);
    const mortar=edge<1.09;
    const bevel=edge<2.43?(u>125||v>61?.64:1.21):1;
    const light=tint[(px>>7)%8+8*(y>>6)]*bevel;
    const speck=rnd()-.5;
    data[i]=Math.min(255,169*((mortar?.37:light)+speck*.265+f*.075));
    data[i+1]=mortar?0:Math.min(255,124*(light+speck*.8+f*.47));
    data[i+2]=130+f*75+speck*134;
    data[i+3]=255;
  }
  const detail=swatch(n,data);
  const mat=new T.MeshPhongMaterial({map,specular:0x706357,shininess:24});
  mat.onBeforeCompile=shader=>{
    shader.uniforms.paving={value:detail};
    shader.fragmentShader='uniform sampler2D paving;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        #include <map_fragment>
        vec3 pave=texture2D(paving,vMapUv*33.125).rgb;
        float stone=smoothstep(-.06,.08,diffuseColor.r-diffuseColor.g);
        diffuseColor.rgb*=mix(pave.b*1.96,pave.r*1.55,stone);
      `)
      .replace('#include <specularmap_fragment>','float specularStrength=pave.g*stone;');
  };
  return mat;
}

// Formed anti-slip plate, 40 mm diamond pitch. The relief is encoded in
// the texture so it can fade to a solid surface during the lift.
export function deckMaterial(){
  const rnd=randomSequence(415);
  const n=256,data=new Uint8Array(n*n*4);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=(x+y*n)*4;
    const dx=(x&31)-16,dy=(y&31)-16;
    const parity=(x^y)&32?1:-1;
    const a=dx+dy*parity,b=dx-dy*parity;
    const ridge=a*a/293+b*b/27;
    const edge=(x<2||y<2)?.56:x===2||y===2?1.33:1;
    const shade=(ridge<1?1.12+b*.133:ridge<1.47?.68:1)*edge;
    data[i]=data[i+1]=data[i+2]=Math.min(255,138*shade+26*(rnd()-.5));
    data[i+3]=255;
  }
  const map=swatch(n,data);map.repeat.set(24,24);
  return new T.MeshPhongMaterial({map,specular:0x929ea5,shininess:30});
}

// Layered, sloping foliage cards retain ragged silhouettes at eye level and
// a dense canopy from directly above. The close branches have a curved,
// broken contour instead of exposing a straight edge at grazing angles.
export function makeGarden({add,bar,ao}){
  const rnd=randomSequence(892),tau=2*Math.PI;
  const mapCanvas=document.createElement('canvas');
  mapCanvas.width=mapCanvas.height=512;
  const ctx=mapCanvas.getContext('2d');
  for(let cluster=0;cluster<115;cluster++){
    const t=rnd()*tau,r=Math.sqrt(rnd())*174;
    const x=256+r*Math.cos(t),y=256+r*Math.sin(t);
    const level=.53+(1-y/512)*.47+rnd()*.27;
    const radius=rnd()*33+26;
    for(let i=0;i<126;i++){
      const a=rnd()*tau,b=Math.sqrt(rnd())*radius;
      const leafX=x+Math.cos(a)*b,leafY=y+Math.sin(a)*b;
      const value=level*(.52+.52*rnd()+(y-leafY)*.005);
      ctx.fillStyle='rgb('+Math.floor(194*value)+','+Math.floor(209*value)+','+Math.floor(149*value)+')';
      ctx.beginPath();
      ctx.ellipse(leafX,leafY,4+rnd()*8,2+rnd()*3.7,a+.31,0,tau);
      ctx.fill();
    }
  }
  const map=new T.CanvasTexture(mapCanvas);
  map.colorSpace=T.SRGBColorSpace;
  const leaves=new T.MeshLambertMaterial({map,alphaTest:.35,alphaToCoverage:true,side:T.DoubleSide});
  const patch=new T.PlaneGeometry(),cluster=new T.PlaneGeometry(1,1,5,5);
  const points=cluster.attributes.position;
  for(let i=0;i<points.count;i++){
    const x=points.getX(i),y=points.getY(i);
    points.setZ(i,.092-.74*(x*x+y*y)+.119*(rnd()-.5));
  }
  cluster.computeVertexNormals();
  const rotation=new T.Quaternion(),angles=new T.Euler();
  function crown(x,y,z,t,tilt,w,h,col){
    rotation.setFromEuler(angles.set(-tilt,t,.56*(rnd()-.5),'YXZ'));
    const close=x*x+z*z<21*21;
    if(x*x+z*z<13*13){
      // Keep edge-on leaves near the gate from collapsing to a thin line.
      const toward=Math.atan2(-x,-z);
      if(Math.abs(Math.cos(t-toward))<.45)t=toward+Math.sign(Math.sin(t-toward))*.93;
      tilt=Math.min(1.04,tilt);
    }
    add(close?cluster:patch,col,x,y,z,w,h,close?w:1,rotation,leaves);
  }
  const bark=0x534433;
  function tree(x,z,h,col,turn,levels){
    const near=Math.hypot(x,z)<38;
    const radius=near?.028:.042;
    bar(x,0,z,x,h*.77,z,radius*h,bark);
    ao(x,z,1.23*h);ao(x,z,.52*h);
    for(let i=0;i<3;i++){
      const a=turn+tau*i/3,ux=h*Math.sin(a),uz=h*Math.cos(a);
      const y=h*(.47+levels[i]*.22);
      if(near)bar(x,h*.31,z,x+.22*ux,y,z+.22*uz,.018*h,bark);
      crown(x+.16*ux,y,z+.16*uz,a,.19,.83*h,.68*h,col);
      if(near){
        crown(x+.28*ux,y-.025*h,z+.28*uz,a+.36,.37,.51*h,.5*h,col);
        crown(x+.17*ux,y+.17*h,z+.17*uz,a-.61,.84,.57*h,.58*h,col);
        if(Math.abs(x)<11&&Math.abs(z)<17){
          for(let j=0;j<6;j++){
            const b=a+.33*j-.83;
            crown(x+.358*h*Math.sin(b),y+h*(.42*rnd()-.102),z+.358*h*Math.cos(b),
              b,.42+rnd()*.38,h*.344,h*.296,col);
          }
        }
      }
    }
    crown(x,h*.82,z,turn+.81,.48,h*.84,h*.89,col);
    crown(x,h*.87,z,turn-.73,1.33,h*.82,h*.81,col);
    if(near)crown(x,h*.92,z,turn+2.1,.61,h*.79,h*.67,col);
  }
  function hedge(x,z){
    for(let j=-2;j<=2;j++){
      const t=rnd()*tau;
      for(let i=0;i<3;i++)crown(x+.26*Math.sin(t+i*2.1),.56,z+.68*j+.21*Math.cos(t+i*2.1),
        t+i*2.1,.3,1.64,1.14,0x718957);
      crown(x,.84,z+j*.69,t,1.25,1.64,1.29,0x88a460);
    }
  }
  return {tree,hedge};
}

// The repeating water texture follows the centreline of a ballistic jet.
// The thinner, fast-moving highlights break into spray near the basin.
export function makeFountain(scene){
  const rnd=randomSequence(163),n=128,rgba=new Uint8Array(n*n*4);
  for(let y=0;y<n;y++){
    let thread=.64+rnd()*.36;
    for(let x=0;x<n;x++){
      const i=(x+y*n)*4;
      rgba[i]=164;rgba[i+1]=209;rgba[i+2]=224;
      rgba[i+3]=(40+215*rnd())*thread;
    }
  }
  const map=swatch(n,rgba);map.repeat.set(3,1);
  const glass=new T.MeshPhongMaterial({map,transparent:true,depthWrite:false,specular:0xfdffff,
    emissive:0x596a7d,shininess:17});
  const curve=new T.CatmullRomCurve3(Array.from({length:21},(_,i)=>{
    const u=i/20;
    return new T.Vector3(0,2+4.4*u-5.94*u*u,.65+3.4*u);
  }));
  const stream=new T.TubeGeometry(curve,21,.046,6,false);
  const jets=new T.InstancedMesh(stream,glass,12);
  jets.position.z=-23;
  const m=new T.Matrix4();
  for(let j=0;j<12;j++)jets.setMatrixAt(j,m.makeRotationY(j*Math.PI/6));
  scene.add(jets);
  const drops=new T.BufferGeometry(),data=[];
  for(let j=0;j<12;j++){
    const t=j*Math.PI/6;
    for(let i=0;i<68;i++){
      const spray=rnd()-.5;
      data.push(t+.093*spray,1+.153*(rnd()-.5),rnd());
    }
  }
  drops.setAttribute('position',new T.Float32BufferAttribute(data,3));
  const time={value:0};
  const water=new T.ShaderMaterial({
    uniforms:{time},
    vertexShader:`
      varying float alpha;
      uniform float time;
      void main(){
        float t=position.x;
        float u=fract(position.z+time*.83);
        float r=.65+(2.4+position.y)*u;
        float h=2.+4.4*u*position.y-5.94*u*u;
        vec4 p=modelViewMatrix*vec4(r*sin(t),h,r*cos(t),1.);
        alpha=smoothstep(.4,.59,h)*smoothstep(.03,.63,u);
        gl_Position=projectionMatrix*p;
        gl_PointSize=clamp(31./max(1.,-p.z),1.,3.5);
      }`,
    fragmentShader:`
      varying float alpha;
      void main(){
        gl_FragColor=vec4(.88,.93,1.,alpha*(1.-smoothstep(.1,.5,length(gl_PointCoord-.5))));
      }`,
    transparent:true,depthWrite:false
  });
  const spray=new T.Points(drops,water);
  spray.position.z=-23;scene.add(spray);
  drops.boundingSphere=new T.Sphere(new T.Vector3(0,1,0),5);
  return (t,camera)=>{
    time.value=t;
    map.offset.x=-t*.83*3;
    spray.visible=camera.position.y<65;
  };
}

// A recessed snack counter seen through the trees. The panes and shelving
// share a texture, while the counter, canopy and posts cast real shadows.
export function stallWindow(title,trim){
  const c=document.createElement('canvas');
  c.width=768;c.height=512;
  const ctx=c.getContext('2d');
  function rect(x,y,w,h,color){
    ctx.fillStyle=color;
    ctx.fillRect(x,y,w,h);
  }
  const rnd=randomSequence(96+title.length);
  rect(0,0,768,512,'#47372d');
  const wall=ctx.createLinearGradient(0,90,0,355);
  wall.addColorStop(0,'#47332a');
  wall.addColorStop(.52,'#8c7050');
  wall.addColorStop(1,'#4e3b2d');
  rect(34,93,700,256,wall);
  for(let i=0;i<22;i++){
    const x=i*35;
    rect(x,352,35,160,'#432b20');
    rect(x+2,354,32,158,i%2?'#8c5b3d':'#936343');
    rect(x+2,354,1.8,158,'#c98a5d');
  }
  for(const x of [64,462]){
    for(const y of [178,240,302]){
      rect(x,y,238,10,'#49352b');
      rect(x,y-2,238,4,'#dfb874');
      for(let j=0;j<10;j++){
        const tint=['#f4e0b9','#8c3d2a','#a96d33','#352f29','#948974'][Math.floor(rnd()*5)];
        const h=20+rnd()*23;
        rect(x+8+23*j,y-h-2,16,h,tint);
        rect(x+7+23*j,y-h-2,18,4,'#c99a57');
        rect(x+10+23*j,y-19,12,8,'#cdba8a');
      }
    }
    for(const dx of [68,174]){
      const g=ctx.createRadialGradient(x+dx,134,3,x+dx,134,88);
      g.addColorStop(0,'#fff6b9f9');g.addColorStop(1,'#ffad4900');
      rect(x+dx-90,48,180,180,g);
      rect(x+dx-2,87,4,44,'#372c25');
      rect(x+dx-20,124,40,8,'#342d25');
      rect(x+dx-15,132,30,7,'#ffe394');
    }
  }
  rect(309,128,144,167,'#b29566');
  rect(315,134,132,155,'#24302b');
  for(let i=0;i<8;i++){
    rect(324,148+16*i,53+25*rnd(),3,'#e4d8ac');
    rect(417,148+16*i,17,3,'#e4d8ac');
  }
  rect(0,338,768,13,'#ae8b63');
  rect(0,351,768,29,'#39210fa6');
  rect(16,4,736,90,trim);
  rect(13,91,742,6,'#baa586');
  ctx.fillStyle='#fff4d6';ctx.font='600 57px sans-serif';ctx.textAlign='center';
  ctx.fillText(title,384,68);
  for(const x of [0,738]){
    rect(x,0,30,512,'#433227');rect(x+1,0,4,512,'#88684c');
  }
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return new T.MeshLambertMaterial({map,emissiveMap:map,emissive:0x6e5338});
}
