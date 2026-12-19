import * as T from 'three';
import {makeReflection} from './reflections.js';

const waterY=-2.6;

// Sky, sea and distant mountains share a display-space palette. Convert to
// linear for the render target so that bloom and grading see consistent light.
export function horizon(scene,random,renderer){
  const bytes=new Uint8Array(256*256*2);
  for(let i=0;i<256*256;i++)bytes[2*i]=random()*255;
  for(let i=0;i<256*256;i++)bytes[2*i+1]=bytes[2*((i+11393)&65535)];
  const map=new T.DataTexture(bytes,256,256,T.RGFormat);
  map.magFilter=T.LinearFilter;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.generateMipmaps=map.needsUpdate=true;
  const reflection=makeReflection(scene,renderer,waterY);
  const uniforms={storm:{value:0},flash:{value:0},grain:{value:map},clock:{value:0}};
  const common=`
    varying vec3 world;
    uniform sampler2D grain;
    uniform float clock,storm,flash;
    float noise(vec2 p){
      vec2 f=fract(p);
      return texture2D(grain,(floor(p)+f*f*(3.-2.*f)+.5)/256.).r;
    }
    float fbm(vec2 uv) {
      float s=noise(uv)*.51;
      s+=noise(uv*2.1+95.)*.26;
      s+=noise(uv*4.4-21.)*.13;
      s+=noise(uv*9.2)*.065;
      s+=noise(uv*18.5)*.035;
      return s;
    }
    vec3 sunDir=normalize(vec3(.125,.061,-1.));
    // The water mesh ends a few kilometres offshore. Blend both shaders
    // into the same haze, with a broken cloud deck under high viewpoints.
    vec3 offshoreHaze(vec3 d){
      float light=exp(-3.1*length(d.xz-sunDir.xz));
      vec3 mist=mix(vec3(.58,.64,.685),vec3(1.,.784,.59),light);
      return mix(mist,vec3(.34,.415,.485),storm);
    }
    float dither(){return fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))))-.5;}
  `;
  const output=`
      gl_FragColor=sRGBTransferEOTF(vec4(clamp(c+dither()/255.,0.,1.),1.));
      #include <colorspace_fragment>
    }
  `;
  const vertexShader=`
    varying vec3 world;
    void main(){
      vec4 w=modelMatrix*vec4(position,1.);
      world=w.xyz;
      gl_Position=projectionMatrix*viewMatrix*w;
    }`;
  const sky=new T.Mesh(new T.SphereGeometry(4680,40,24),new T.ShaderMaterial({
    uniforms,vertexShader,side:T.BackSide,depthWrite:false,
    fragmentShader:common+`
    float bank(vec2 p){
      mat2 spin=mat2(1.69,1.18,-1.18,1.69);
      float mass=0.;
      float weight=.405;
      for(int i=0;i<7;i++){
        mass+=weight*noise(p);
        weight*=.608;
        p=spin*p+vec2(21.7,-43.15);
      }
      return mass;
    }
    void main(){
      vec3 d=normalize(world-cameraPosition);
      float h=max(d.y,0.);
      float ds=length(d-sunDir);
      float halo=exp(-ds*3.25);
      vec3 horizon=mix(vec3(.934,.749,.577),vec3(1.,.686,.331),halo);
      vec3 c=mix(horizon,vec3(.416,.65,.836),smoothstep(.012,.37,h));
      c=mix(c,vec3(.157,.362,.577),smoothstep(.21,.77,h));

      // A thin veil sits above thicker billows. Offset the density sample
      // towards the light for sunlit rims and soft self-shadow on the base.
      float tm=clock*.008;
      vec2 p=d.xz/(h+.476);
      vec2 q=p*3.85+vec2(tm,46.);
      float veil=fbm(p*vec2(4.21,16.25)+vec2(73.-tm,.2*tm));
      float f=bank(q);
      float litSide=bank(q+.126*(sunDir.xz/(sunDir.y+.476)-p));
      float low=1.-smoothstep(.12,.51,h);
      float cloudCover=smoothstep(.449,.598,f)*smoothstep(.033,.214,h);
      float sunlight=clamp(.55+3.47*(f-litSide)-1.86*(f-.542),.0,1.);
      vec3 shade=mix(vec3(.422,.472,.548),vec3(.797,.49,.326),.52*low+.37*halo);
      vec3 rim=mix(vec3(.974,.811,.675),vec3(1.,.597,.221),low*.64+halo*.35);
      vec3 clouds=mix(shade,rim,sunlight);
      clouds+=.061*(veil-.45)+.203*exp(-abs(.536-f)*26.)*sunlight*vec3(1.,.566,.19);
      c=mix(c,vec3(1.,.826,.687),.318*smoothstep(.46,.75,veil));
      c=mix(c,clouds,.93*cloudCover);
      c=mix(c,vec3(1.,.735,.36),halo*(.68-.21*cloudCover));
      c+=vec3(.316,.186,.093)*exp(-ds*7.);
      c+=vec3(.156,.113,.186)*exp(-ds*18.);
      c=mix(c,vec3(1.,1.,.92),1.-smoothstep(.026,.028,ds));

      vec3 overcast=mix(vec3(.411,.494,.56),vec3(.105,.179,.244),smoothstep(.0,.69,h));
      overcast+=vec3(.21,.25,.281)*(f-.45)+.155*(veil-.5);
      overcast+=vec3(.188,.18,.159)*halo;
      c=mix(c,overcast,storm);

      // Keep a pass in the distant ranges directly under the setting sun.
      if(d.y<.16){
        float a=atan(d.x,-d.z);
        float bay=smoothstep(.006,.42,abs(a-.125));
        for (int j=0;j<3;j++){
          float i=float(j);
          float ridge=(.088-.019*i)*(.18+bay)*(.24+.95*fbm(vec2(a*8.+34.*i,i*17.)));
          ridge+=.013*noise(vec2(a*2.,i*4.))-.014-.013*i;
          vec3 m=mix(vec3(.835,.735,.657),vec3(.403,.511,.59),i*.39+bay*.17);
          m=mix(m,vec3(1.,.774,.525),.89*halo);
          m=mix(m,vec3(.27,.35,.418)-.048*i,storm);
          c=mix(c,m,1.-smoothstep(ridge-.0007,ridge+.001,d.y));
        }
      }
      float distanceHaze=smoothstep(.041,.18,-d.y*1000./max(100.,cameraPosition.y))*smoothstep(180.,650.,cameraPosition.y);
      c=mix(c,offshoreHaze(d),distanceHaze);
      c+=flash*vec3(.27,.34,.41)*(.65+f);
    `+output
  }));
  sky.renderOrder=2;
  scene.add(sky);
  const sea=new T.Mesh(new T.PlaneGeometry(6400,6400),new T.ShaderMaterial({
    uniforms:{...uniforms,...reflection.uniforms},vertexShader,
    fragmentShader:common+`
    uniform mat4 mirrorMatrix;
    uniform sampler2D mirror;
    uniform float mirrorAmount;
    void main(){
      vec3 d=normalize(world-cameraPosition);
      vec2 p=world.xz;
      float range=length(p);
      float slope=max(0.,-d.y);
      float fresnel=.026+.974*pow(1.-slope,5.);
      float offshore=smoothstep(260.,1840.,range);

      // Three crossing bands of wind waves. Mipmap filtering naturally
      // removes subpixel ripples as the carriage climbs above the bay.
      vec2 swell=texture2D(grain,(p*vec2(.078,.205)+clock*vec2(.041,.179))/256.).rg-.5;
      vec2 chop=texture2D(grain,((p+vec2(.29,-.13)*p.yx)*vec2(.214,.84)-clock*vec2(.072,.391))/256.).rg-.5;
      vec2 cap=texture2D(grain,(p*vec2(.53,2.14)+clock*vec2(.26,.81))/256.).rg-.5;
      vec2 ripple=(swell*.42+chop*.72+cap*.64)*(1.+.38*storm);
      float channels=fbm(p*vec2(.005,.008)+swell*.18);
      float depth=smoothstep(.174,.814,channels);
      vec3 water=mix(vec3(.119,.295,.358),vec3(.208,.456,.47),depth);
      water=mix(water,vec3(.321,.462,.545),offshore);
      vec3 sky=mix(vec3(.495,.637,.713),vec3(.965,.738,.54),1.-smoothstep(.0,.42,slope));
      float heading=length(d.xz-sunDir.xz);
      sky=mix(sky,vec3(.437,.572,.647),smoothstep(.2,1.37,heading)*.77);
      vec3 c=mix(water,sky,.08+.87*fresnel);
      vec3 night=mix(vec3(.058,.139,.194),vec3(.151,.275,.313),depth);
      night=mix(night,vec3(.327,.436,.51),fresnel);
      c=mix(c,night,storm);
      c+=ripple.y*(.044+.106*fresnel);

      // Broad golden reflection under the sun, broken into sparkling crests.
      vec2 delta=vec2(d.x-sunDir.x,slope-sunDir.y)+ripple*vec2(.128,.389);
      float glint=exp(-dot(delta*vec2(27.,8.),delta*vec2(27.,8.)));
      float gold=exp(-heading*6.-abs(slope-sunDir.y)*3.6);
      c+=vec3(.73,.456,.19)*(gold+.99*glint)*(1.-storm)*smoothstep(.0,.25,-d.z);

      if(mirrorAmount>0.){
        vec4 projected=mirrorMatrix*vec4(world,1.);
        vec2 uv=projected.xy/projected.w*.5+.5;
        uv+=ripple*vec2(.011,.052)*(.53+.73*fresnel);
        vec4 layer=texture2D(mirror,uv);
        float edge=min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y));
        float visibility=mirrorAmount*smoothstep(.0,.046,edge)*step(0.,projected.w);
        vec3 reflection=sRGBTransferOETF(vec4(layer.rgb/max(layer.a,.01),1.)).rgb;
        reflection=reflection*.84+water*.105+ripple.y*.073;
        c=mix(c,reflection,visibility*layer.a*(.282+.69*fresnel));
      }
      vec3 mist=mix(vec3(.857,.721,.603),vec3(.347,.414,.474),storm);
      c=mix(c,mist,smoothstep(855.,2390.,range)*.78);
      float distanceHaze=smoothstep(1980.,2900.,range)*smoothstep(180.,650.,cameraPosition.y);
      c=mix(c,offshoreHaze(d),distanceHaze);
      c+=flash*vec3(.105,.148,.174);
    `+output
  }));
  sea.rotation.x=-Math.PI/2;
  sea.position.y=waterY;
  sea.renderOrder=1;
  scene.add(sea);

  // Real altitude, including over the headlands. An opening above the
  // harbour keeps the downward view of the rails and the city clear.
  const cloudDeck=new T.Mesh(new T.PlaneGeometry(9800,9800),new T.ShaderMaterial({
    uniforms,vertexShader,transparent:true,depthWrite:false,
    fragmentShader:common+`
    void main(){
      vec3 d=normalize(world-cameraPosition);
      float r=length(world.xz);
      float weight=smoothstep(712.,813.,cameraPosition.y)*smoothstep(235.,550.,r)*(1.-smoothstep(2200.,4740.,r));
      vec2 uv=world.xz*vec2(.0042,.0063)+vec2(43.-clock*.012,15.);
      float f=fbm(uv);
      float rim=fbm(uv+.12*sunDir.xz);
      float tint=clamp(.27+.74*(f-.35)+3.*(f-rim),0.,1.);
      vec3 c=mix(vec3(.54,.593,.676),vec3(1.,.937,.854),tint);
      c=mix(c,offshoreHaze(d),.65*smoothstep(850.,3400.,r));
      gl_FragColor=sRGBTransferEOTF(vec4(c+dither()/255.,weight*smoothstep(.247,.55,f)));
      #include <colorspace_fragment>
    }`
  }));
  cloudDeck.rotation.x=-Math.PI/2;
  cloudDeck.position.y=700;cloudDeck.renderOrder=2;
  scene.add(cloudDeck);
  return (time,cam,{level=0,flash=0}={})=>{
    uniforms.storm.value=level;
    uniforms.flash.value=flash;
    uniforms.clock.value=time;
    sky.position.copy(cam.position);
    cloudDeck.visible=cam.position.y>712;
    reflection.update(time,cam);
  };
}
