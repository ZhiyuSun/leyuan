import * as T from 'three';

// The mirror sees only waterfront geometry. A wider lens leaves a margin for
// ripples as well as head movement between consecutive reflection updates.
const mirrorLayer=5;
export function makeReflection(scene,renderer,waterY){
  const target=new T.WebGLRenderTarget(640,400);
  const camera=new T.PerspectiveCamera();
  camera.layers.set(mirrorLayer);
  const matrix=new T.Matrix4(), direction=new T.Vector3(), clipPlane=new T.Plane();
  const clip=new T.Vector4(), corner=new T.Vector4(), clear=new T.Color();
  const lastRotation=new T.Quaternion();
  const uniforms={
    mirror:{value:target.texture}, mirrorMatrix:{value:matrix}, mirrorAmount:{value:0}
  };
  let ready=false, lastTime=-Infinity;

  function prepare(){
    scene.traverse(o=>{if(o.isLight)o.layers.enable(mirrorLayer)});
    for(const name of ['Bay districts','Pier','Bay traffic','Tidal piers']){
      scene.getObjectByName(name)?.traverse(o=>{
        if(!o.isMesh || o.material.transparent) return;
        // The facade meshes include the seawalls. Skip thousands of tiny
        // rooftop fittings, leaves and cars which are invisible from below.
        if(name==='Bay districts' && o.isInstancedMesh) return;
        o.layers.enable(mirrorLayer);
      });
    }
    ready=true;
  }

  function update(time,eye){
    const y=eye.position.y;
    const amount=T.MathUtils.smoothstep(y,2,8)*(1-T.MathUtils.smoothstep(y,131,255));
    uniforms.mirrorAmount.value=renderer?amount:0;
    if(!amount||!renderer)return;
    if(!ready)prepare();
    // Projective lookup tracks the water between updates. Re-render sooner
    // on a fast drop, or as the player's gaze sweeps into another direction.
    if(Math.abs(time-lastTime)<.1 && Math.abs(camera.position.y+y-2*waterY)<2.6 &&
      Math.abs(eye.quaternion.dot(lastRotation))>.9993 && camera.aspect===eye.aspect)return;
    lastTime=time;
    lastRotation.copy(eye.quaternion);
    camera.aspect=eye.aspect;
    camera.fov=eye.fov+9;
    camera.near=.5;
    camera.far=eye.far;
    camera.updateProjectionMatrix();
    camera.position.copy(eye.position);
    camera.position.y=2*waterY-y;
    eye.getWorldDirection(direction);
    direction.y*=-1;
    camera.up.set(0,1,0).applyQuaternion(eye.quaternion);
    camera.up.y*=-1;
    camera.lookAt(direction.add(camera.position));
    camera.updateMatrixWorld();

    // Rotate the near clipping plane onto the waterline. Without this step
    // the submerged bottom surfaces of the piers occlude their reflections.
    clipPlane.setComponents(0,1,0,-waterY).applyMatrix4(camera.matrixWorldInverse);
    clip.set(...clipPlane.normal,clipPlane.constant);
    corner.set(Math.sign(clip.x),Math.sign(clip.y),1,1).applyMatrix4(camera.projectionMatrixInverse);
    const span=corner.dot(clip);
    if(span<=0){
      uniforms.mirrorAmount.value=0;
      lastTime=-Infinity;
      return;
    }
    clip.multiplyScalar(2/span);
    const p=camera.projectionMatrix.elements;
    p[2]=clip.x;p[6]=clip.y;p[10]=clip.z+1;p[14]=clip.w;
    matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);

    const prior=renderer.getRenderTarget(),alpha=renderer.getClearAlpha();
    const shadows=renderer.shadowMap.enabled;
    renderer.getClearColor(clear);
    try{
      renderer.shadowMap.enabled=false;
      renderer.setRenderTarget(target);
      renderer.setClearColor(0x000000,0);
      if(!renderer.autoClear) renderer.clear();
      renderer.render(scene,camera);
    }finally{
      renderer.setClearColor(clear,alpha);
      renderer.setRenderTarget(prior);
      renderer.shadowMap.enabled=shadows;
    }
  }
  return {uniforms,update};
}
