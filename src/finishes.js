import * as T from 'three';

// One seamless, mipmapped swatch for all close-up materials. Channels hold
// diagonal twill, fine stippling and the dark / bright sides of water beads.
function swatch(){
  const n=256, data=new Uint8Array(n*n*4);
  let seed=390;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const phase=Math.PI*2/n;
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const k=4*(x+y*n);
    data[k]=126+54*Math.sin(phase*(x*27+y*33))+32*Math.sin(phase*(x*49-y*11))+74*(rand()-.5);
    data[k+1]=rand()*255;
  }
  for(let i=0;i<285;i++){
    const x=rand()*n, y=rand()*n, r=1.1+rand()**4*5.5;
    for(let j=Math.floor(y-r);j<y+r;j++)for(let k=Math.floor(x-r);k<x+r;k++){
      const a=(k-x)/r,b=(j-y)/r,len=a*a+b*b;
      if(len>1)continue;
      const p=4*((k&255)+(j&255)*n);
      data[p+2]=196*Math.min(1,.34+len)*Math.min(1,(1-len)*5);
      data[p+3]=Math.min(255,370*Math.exp(-((a+.28)**2+(b-.38)**2)*12)+
        104*Math.exp(-((a-.28)**2+(b+.55)**2)*7));
    }
  }
  const tex=new T.DataTexture(data,n,n);
  tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.generateMipmaps=tex.needsUpdate=true;
  return tex;
}
const grain={value:swatch()};
const weather={value:0};
export function wetness(level){weather.value=level}

const common=`
  vec3 eye=normalize(vViewPosition);
  float grazing=1.-max(0.,dot(eye,normal));
  vec3 glossDir=transformDirectionByInverseViewMatrix(reflect(-eye,normal),viewMatrix);
  vec3 sunColor=mix(vec3(1.,.69,.41),vec3(.51,.72,1.),rainLevel);
  float skylight=smoothstep(-.18,.56,glossDir.y);
  float shine=exp(-11.*abs(glossDir.y-.11));
  vec2 surface=part.xz+part.y*vec2(-.42,.74);
`;
const effects={
  textile:`
    float thread=texture2D(detailTile,surface*7.1).r;
    float dye=texture2D(detailTile,surface*1.4).g;
    outgoingLight*=.985+(thread-.5)*1.03+(dye-.5)*.107;
    outgoingLight+=vec3(.044,.072,.104)*pow(grazing,2.6);
  `,
  upholstery:`
    vec4 tile=texture2D(detailTile,surface*6.6);
    vec4 drops=texture2D(detailTile,surface*5.95+swatchOffset);
    float rough=tile.g-.5;
    bool grip=part.y>-.324 && part.z<-.256;
    float rim=grazing*grazing;
    if(grip){
      // Interlocking diamond knurling on the elastomer sleeve.
      vec2 uv=surface*232.;
      vec2 cell=fract(vec2(uv.x+uv.y,uv.x-uv.y))-.5;
      float dots=(1.-smoothstep(.16,.45,length(cell)))*(1.-smoothstep(.24,.65,length(fwidth(uv))));
      outgoingLight*=1.06+.63*rough-.43*dots;
      outgoingLight+=(.019+.02*rough)*skylight*sunColor;
      outgoingLight+=vec3(.11,.15,.22)*rim;
    }else{
      float baseDist=min(distance(part.xz,vec2(.304,-.278)),distance(part.xz,vec2(.325,-.432)));
      float contact=smoothstep(.029,.057,baseDist);
      float softbox=pow(skylight,3.)*.033+shine*.092;
      outgoingLight*=1.04+.37*rough;
      outgoingLight+=sunColor*(softbox+rim*.206)*(.88+.7*rough);
      outgoingLight*=.47+.53*contact;
    }
    outgoingLight*=1.-drops.b*rainLevel*.82;
    outgoingLight+=rainLevel*drops.a*(.26+.77*skylight)*sunColor;
  `,
  chrome:`
    float streak=texture2D(detailTile,surface*vec2(14.,1.9)).g;
    vec3 ground=mix(vec3(.185,.151,.13),vec3(.046,.065,.14),rainLevel);
    vec3 env=mix(ground,vec3(.29,.5,.86),skylight);
    env+=sunColor*(shine*1.2+pow(abs(glossDir.x),24.)*.74);
    env*=.19+.81*smoothstep(.08,.18,abs(glossDir.x+.33*glossDir.z));
    env+=vec3(.83,.9,1.)*exp(-15.*abs(abs(glossDir.z-.17*glossDir.x)-.65));
    outgoingLight=outgoingLight*.24+env*(.66+.28*streak)+sunColor*grazing*.19;
  `,
  steel:`
    float brushed=texture2D(detailTile,part.xz*4.+part.y*vec2(.04,.12)).g;
    float band=.25+skylight*.41+shine*.82;
    outgoingLight=outgoingLight*(.73+.21*brushed)+sunColor*band*(.11+.15*grazing);
  `,
  enamel:`
    float rough=texture2D(detailTile,surface*.85).g;
    outgoingLight*=.94+rough*.13;
    outgoingLight+=sunColor*(shine*.065+.068*grazing*grazing);
  `
};

// Object space keeps the weave attached as the rider's knees and harness
// move. Only the view-dependent highlights use the world-space direction.
export function finish(material,style){
  material.customProgramCacheKey=()=>style;
  material.onBeforeCompile=shader=>{
    shader.uniforms.detailTile=grain;
    shader.uniforms.rainLevel=weather;
    const varyings='varying vec3 part; varying vec2 swatchOffset;\n';
    shader.vertexShader=varyings+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      swatchOffset=sign(determinant(mat3(modelMatrix)))*vec2(.37,.19);
      #ifdef USE_INSTANCING
        part=(instanceMatrix*vec4(position,1.)).xyz;
      #else
        part=position;
      #endif
    `);
    shader.fragmentShader=varyings+`
      uniform sampler2D detailTile;
      uniform float rainLevel;
    `+shader.fragmentShader.replace('#include <opaque_fragment>',common+effects[style]+'\n#include <opaque_fragment>');
  };
  return material;
}
