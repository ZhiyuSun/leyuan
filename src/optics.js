import * as T from 'three';

// Work in linear light. The sRGB attachment keeps enough precision in the
// deep shadows without requiring a floating point framebuffer on mobile.
export function lens(renderer){
  const depth=new T.DepthTexture(1,1,T.UnsignedIntType);
  const frame=new T.WebGLRenderTarget(1,1,{
    depthTexture:depth,colorSpace:T.SRGBColorSpace,samples:Math.min(4,renderer.capabilities.maxSamples)
  });
  const soft=new T.WebGLRenderTarget(1,1,{depthBuffer:false});
  const smear=new T.WebGLRenderTarget(1,1,{depthBuffer:false});
  const pixel={value:new T.Vector2()}, step={value:new T.Vector2()};
  const plane=new T.PlaneGeometry(2,2);
  const camera2d=new T.OrthographicCamera(-1,1,1,-1,0,1);
  function pass(uniforms,code){
    const material=new T.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,
      vertexShader:`varying vec2 vUv;
        void main(){vUv=uv; gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader:`varying vec2 vUv;
        uniform sampler2D source;
        uniform vec2 pixel;`+code
    });
    const screen=new T.Mesh(plane,material);
    screen.frustumCulled=false;
    return target=>{
      renderer.setRenderTarget(target);
      renderer.render(screen,camera2d);
    };
  }
  const source={value:frame.texture};
  const bright=pass({source,pixel},`
    vec3 highlights(vec2 p){
      vec3 c=texture2D(source,p).rgb;
      return c*smoothstep(.52,.96,dot(c,vec3(.28,.6,.12)));
    }
    void main(){
      vec2 a=pixel*vec2(.8,1.25), b=pixel*vec2(-1.25,.8);
      gl_FragColor=vec4(.25*(highlights(vUv-a)+highlights(vUv+a)+highlights(vUv-b)+highlights(vUv+b)),1.);
    }
  `);
  const glowSource={value:null};
  const blur=pass({source:glowSource,stepSize:step},`
    uniform vec2 stepSize;
    void main(){
      vec3 c=texture2D(source,vUv).rgb*.227;
      for(int i=-1;i<=1;i+=2){
        vec2 delta=stepSize*float(i);
        c+=texture2D(source,vUv+delta*1.385).rgb*.3162;
        c+=texture2D(source,vUv+delta*3.231).rgb*.0703;
      }
      gl_FragColor=vec4(c,1.);
    }
  `);
  const u={source,pixel,glow:{value:soft.texture},depthMap:{value:depth},rain:{value:0},
    axis:{value:new T.Vector3()},clip:{value:new T.Vector2()}};
  const composite=pass(u,`
    uniform sampler2D depthMap,glow;
    uniform vec3 axis;
    uniform vec2 clip;
    uniform float rain;
    float zAt(vec2 p){
      float raw=texture2D(depthMap,p).r;
      return clip.x/(1.-raw*(1.-clip.y));
    }
    // Opposite depth samples cancel out sloping planar surfaces. Ignore
    // large discontinuities, so the passenger never shades distant streets.
    float contact(float z,vec2 offset){
      vec2 dz=vec2(z-zAt(vUv+offset),z-zAt(vUv-offset))/z;
      float k=length(offset);
      vec2 w=1.-smoothstep(vec2(k*3.5),vec2(k*11.),abs(dz));
      return clamp(dot(w,dz)/k-.27,0.,1.);
    }
    void main(){
      vec3 c=texture2D(source,vUv).rgb;
      float z=zAt(vUv);
      vec2 delta=(axis.xy+(vUv-.5)*axis.z)/max(z,.25);
      float stretch=length(delta);
      if(stretch>.0006 && z>1.6){
        // Shutter displacement for movement in camera space.
        delta*=min(1.,.026/stretch);
        for(int i=-3;i<=3;i++){
          if(i!=0)c+=texture2D(source,vUv+delta*float(i)/6.).rgb;
        }
        c/=7.;
      }
      vec2 s=pixel*(2.4+3.*(1.-smoothstep(.4,12.,z)));
      float shade=contact(z,vec2(s.x,0.))+contact(z,vec2(0.,s.y))
                 +contact(z,s*1.31)+contact(z,vec2(-s.x,s.y)*1.31);
      c*=1.-.089*shade*(1.-.92*smoothstep(310.,890.,z));
      vec3 halo=texture2D(glow,vUv).rgb;
      c+=halo*vec3(.51,.38,.23)*(1.-c);
      float mist=smoothstep(610.,1780.,z)*(1.-smoothstep(3200.,4600.,z));
      c=mix(c,vec3(.073,.115,.162),mist*rain*.69);
      // Warm highlights, neutral shadow detail and a cooler storm.
      float luma=dot(c,vec3(.2126,.7152,.0722));
      c=mix(vec3(luma),c,.76+rain*.039);
      c*=mix(vec3(1.06,1.021,.995),vec3(.97,1.048,1.12),rain);
      c=linearToOutputTexel(vec4(c,1.)).rgb;
      c+=c*(1.-c)*(.405*c-.17);
      vec2 r=(vUv-.5);
      c*=1.-.38*dot(r,r);
      float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))))-.5;
      gl_FragColor=vec4(c+noise*.006,1.);
    }
  `);
  const size=new T.Vector2();
  return (scene,camera,weather,velocity,direction)=>{
    renderer.getDrawingBufferSize(size);
    const w=size.x,h=size.y;
    if(frame.width!==w||frame.height!==h){
      frame.setSize(w,h);
      soft.setSize(Math.ceil(w/4),Math.ceil(h/4));
      smear.setSize(soft.width,soft.height);
      pixel.value.set(1/w,1/h);
    }
    renderer.setRenderTarget(frame);
    renderer.render(scene,camera);
    u.clip.value.set(camera.near,camera.near/camera.far);
    u.rain.value=weather.level;
    const v=u.axis.value.set(0,1,0);
    if(direction)v.copy(direction);
    v.transformDirection(camera.matrixWorldInverse);
    const m=camera.projectionMatrix.elements;
    v.set(v.x*m[0]*.5,v.y*m[5]*.5,v.z).multiplyScalar(velocity*.010);
    bright(soft);
    step.value.set(1.45/soft.width,0);glowSource.value=soft.texture;blur(smear);
    step.value.set(0,1.45/soft.height);glowSource.value=smear.texture;blur(soft);
    composite(null);
  };
}
