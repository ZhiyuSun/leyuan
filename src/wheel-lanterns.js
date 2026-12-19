import * as T from 'three';
import {WHEEL} from './rides.js';

// Warm light near the setting sun stays bright. Away from the horizon,
// darker twilight makes the paper lanterns stand out above the city.
function evening(){
  const mesh=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    transparent:true,depthTest:false,depthWrite:false,
    vertexShader:`
      varying vec3 ray;
      void main(){
        vec2 lens=vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
        ray=(vec4(position.xy/lens,-1.,0.)*viewMatrix).xyz;
        gl_Position=vec4(position.xy,0.,1.);
      }
    `,
    fragmentShader:`
      varying vec3 ray;
      void main(){
        vec3 d=normalize(ray);
        float sun=length(d-normalize(vec3(.125,.061,-1.)));
        float close=exp(-sun*4.);
        float sky=smoothstep(-.28,.45,d.y);
        float high=smoothstep(.09,.69,d.y);
        float blush=exp(-abs(d.y-.09)*7.);
        vec3 color=mix(vec3(.014,.013,.051),vec3(.229,.057,.151),sky);
        color=mix(color,vec3(.023,.015,.081),high);
        color+=blush*vec3(.16,.03,.005)+close*vec3(.7,.223,.041);
        gl_FragColor=vec4(color,(.49+.24*high)*(1.-close*.87)*smoothstep(.015,.139,sun));
        #include <colorspace_fragment>
      }
    `
  }));
  mesh.frustumCulled=false;mesh.renderOrder=4;
  return mesh;
}

// Share one set of individual trajectories between the faceted shades and
// their soft camera-facing glow. All positions are in metres, not screen UVs.
const animated=`
  attribute vec4 anchor;
  attribute vec3 drift;
  varying vec2 coords;
  varying float phase,heat,level;
  uniform float clock;
  vec4 centre(){
    phase=drift.y;
    float t=clock-52.;
    // Keep launching lanterns during an extended stop. Retire and replace
    // each one well outside the view of the sunset, fading both ends.
    float cycle=max(0.,floor((anchor.y+drift.x*t-106.)/258.));
    float age=t-cycle*258./drift.x;
    vec3 c=anchor.xyz+vec3(.62,drift.x,-.23)*age;
    c.x+=1.61*sin(t*.28+phase);
    c.y+=.49*sin(t*.57+phase);
    c.z+=1.34*sin(t*.31+phase);
    heat=drift.z;
    level=smoothstep(1.,16.,c.y)*(.92+.044*sin(clock*3.6+phase)+.033*sin(clock*6.14+phase));
    level*=1.-smoothstep(331.,363.,c.y);
    if(cycle>0.)level*=smoothstep(107.,150.,c.y);
    coords=uv;
    return modelViewMatrix*vec4(c,1.);
  }
`;

function lanternField(parent,clock){
  const anchors=[],drift=[];
  let seed=6584;
  const rand=()=>((seed=Math.imul(seed,16807)>>>0)/4294967296);
  function place(x,y,z,size,speed){
    anchors.push(x,y,-z,size);
    drift.push(speed,rand()*Math.PI*2,rand());
  }
  // A handful of close lanterns rise alongside the cabin during the hold.
  place(-8.7,240,19,2.01,2.08);place(15.8,244,26,2.32,2.34);
  place(-4,228,23,1.61,1.94);place(6,235,32,1.33,1.84);
  for(let i=0;i<405;i++){
    const distance=25+rand()**.84*132;
    const high=i<245;
    const x=(rand()-.5)*(high?326:423)+27;
    const height=high?165+rand()*147:38+rand()*128;
    // Sail over the bridge deck by the time they reach its pylons.
    if(height<94&&distance>39&&distance<98)continue;
    place(x,height,distance,.92+rand()**2*1.43,high?1.76+rand()*1.2:1.06+rand()*.88);
  }
  const start=new T.InstancedBufferAttribute(new Float32Array(anchors),4);
  const offset=new T.InstancedBufferAttribute(new Float32Array(drift),3);
  function add(geometry,vertex,fragment,halo=false){
    const g=new T.InstancedBufferGeometry();
    g.index=geometry.index;g.attributes=geometry.attributes;
    g.setAttribute('anchor',start);g.setAttribute('drift',offset);
    g.instanceCount=start.count;
    const m=new T.ShaderMaterial({
      uniforms:{clock},transparent:true,depthWrite:!halo,
      side:halo?T.FrontSide:T.DoubleSide,forceSinglePass:true,
      blending:halo?T.AdditiveBlending:T.NormalBlending,
      vertexShader:animated+vertex,
      fragmentShader:`varying vec2 coords;varying float phase,heat,level;
      void main(){
        if(level<.025)discard;
        `+fragment+`
        #include <colorspace_fragment>
      }`
    });
    const mesh=new T.Mesh(g,m);
    mesh.frustumCulled=false;
    mesh.renderOrder=halo?8:7;
    parent.add(mesh);
  }
  // Narrow bamboo base, broad paper crown. The top is sealed and the lower
  // rim open so that lanterns seen from above and below have distinct shapes.
  const profile=[[.22,-.49],[.254,-.47],[.319,-.11],[.363,.29],[.345,.42],[.26,.46],[.001,.486]];
  add(new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),12),`
    void main(){
      vec4 p=centre();
      float a=.123*sin(clock*.83+phase)+.07;
      vec3 v=position;
      v.xy=mat2(cos(a),sin(a),-sin(a),cos(a))*v.xy;
      p.xyz+=mat3(modelViewMatrix)*v*anchor.w;
      gl_Position=projectionMatrix*p;
      coords.y=position.y+.5;
    }`,`
      float y=coords.y;
      float rib=pow(.5+.5*cos(coords.x*75.398),7.);
      float stripe=.5+.5*sin(coords.x*6.283+phase);
      float glow=exp(-abs(y-.254)*3.94);
      vec3 paper=mix(vec3(1.,.085,.04),vec3(1.,.434,.067),heat);
      vec3 c=mix(paper,vec3(1.,.96,.478),glow);
      c*=1.05-.16*rib-.095*stripe;
      c*=1.-.41*smoothstep(.84,.986,y);
      c=mix(vec3(.39,.118,.032),c,smoothstep(.014,.087,y));
      gl_FragColor=vec4(c*(.74+.33*level),min(1.,level*1.16));`);
  add(new T.PlaneGeometry(1,1),`
    void main(){
      vec4 p=centre();
      p.y-=anchor.w*.15;
      p.xy+=position.xy*anchor.w*4.49;
      p.z+=anchor.w*.37;
      gl_Position=projectionMatrix*p;
    }`,`
      float r=length(coords-.5)*2.;
      float strength=.67*exp(-r*7.43)*(1.-smoothstep(.65,1.,r));
      gl_FragColor=vec4(1.,.34+heat*.19,.067,strength*level);`,true);
}

// Floating lotus lamps mark the boarding side. Their paper petals close
// around the candle while a wider, broken pool of light rides the swell.
function lotusField(parent,clock){
  const points=[],colors=[],seeds=[];
  function tri(seed,tint,a,b,c){
    const color=new T.Color(tint);
    for(const v of [a,b,c]){
      points.push(...v);
      colors.push(color.r,color.g,color.b);seeds.push(seed);
    }
  }
  const ripples=[];
  for(let i=0;i<68;i++){
    const x=2.29*(i-33)+.55*Math.sin(i*2.61);
    const z=Math.abs(x+5)<12?-8.6+1.15*Math.sin(i*3.912):-11.41+2.9*Math.sin(i*3.912)+1.47*Math.cos(i*1.51);
    const size=.64+.21*Math.sin(i*5.747);
    const p=(a,y,r)=>[x+size*r*Math.sin(a),-2.535+y*size,z+size*r*Math.cos(a)];
    ripples.push([x,-2.536,z,size]);
    for(let j=0;j<8;j++){
      const a=j*Math.PI/4;
      for(let row=0;row<2;row++){
        const b=a+row*.397,r=row?.48:.72,h=row?.57:.36;
        const base=p(b,0,.21),l=p(b-.358,.19,r*.74),m=p(b,.26,r*.79);
        const right=p(b+.358,.19,r*.74),tip=p(b,h,r);
        const c=row?0xffb04a:i%3?0xff6b63:0xffbd6a;
        tri(i,c,base,l,m);tri(i,c,base,m,right);
        tri(i,row?0xffd878:0xff927b,m,l,tip);tri(i,c,m,tip,right);
      }
      tri(i,0xffefad,p(a,.19,.2),p(a+.786,.19,.2),p(0,.77,0));
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setAttribute('seed',new T.Float32BufferAttribute(seeds,1));
  const flowers=new T.Mesh(g,new T.ShaderMaterial({
    transparent:true,side:T.DoubleSide,forceSinglePass:true,uniforms:{clock},vertexColors:true,
    vertexShader:`
      varying vec3 c;
      attribute float seed;
      uniform float clock;
      void main(){
        vec3 p=position;
        p.y+=.026*sin(seed*1.85+clock*1.91);
        p.x+=.07*cos(seed+clock*.842);
        c=color*(1.+.09*sin(seed+clock*6.335));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }
    `,
    fragmentShader:`
      varying vec3 c;
      void main(){
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }
    `
  }));
  flowers.renderOrder=7;parent.add(flowers);
  const water=new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.ShaderMaterial({
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,uniforms:{clock},
    vertexShader:`
      varying vec2 xy;
      void main(){
        xy=uv-.5;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:`
      uniform float clock;
      varying vec2 xy;
      void main(){
        float f=sin(173.*xy.y+clock*3.+sin(21.*xy.x))+sin(xy.y*241.-clock*2.);
        float w=exp(-length(xy)*8.)*(.59+.19*f);
        gl_FragColor=vec4(1.,.35,.078,w);
        #include <colorspace_fragment>
      }
    `}),ripples.length);
  const m=new T.Matrix4();
  ripples.forEach(([x,y,z,r],i)=>water.setMatrixAt(i,m.makeRotationX(-Math.PI/2)
    .scale(new T.Vector3(r*3.2,r*7.7,1)).setPosition(x,y,z+.38)));
  water.renderOrder=6;parent.add(water);
}

export function makeLanterns(parent){
  const set=new T.Group(),clock={value:0};
  parent.add(set);
  set.position.set(WHEEL.x,0,WHEEL.z+WHEEL.deck);
  set.add(evening());
  lanternField(set,clock);
  lotusField(set,clock);
  return (enabled,t)=>{
    set.visible=enabled;
    if(enabled)clock.value=t;
  };
}
