import assert from 'node:assert/strict';
import {Motion,HEIGHTS} from './src/motion.js';
import {readFile} from 'node:fs/promises';

let n=0;
for(const top of HEIGHTS){
  for(const dt of [1/120,1/60,.12]){
    for(const mode of ['manual','random','return','auto','abort-auto']){
      const m=new Motion(top,mode==='auto'||mode==='abort-auto');
      const visited=[];
      m.start();
      let decision=false,holdTime=0,releaseAt=null,firstFall=null;
      for(let i=0;i<105/dt;i++){
        if(m.phase!==visited.at(-1))visited.push(m.phase);
        assert(m.height>=-1e-8&&m.height<=top+.00001);
        assert(Number.isFinite(m.speed)&&m.speed>=-m.maxV-.0001);
        assert(Number.isFinite(m.tilt)&&m.tilt>=0&&m.tilt<=1);
        if(m.phase==='hold'){
          assert.equal(m.height,top);assert.equal(m.speed,0);
          if(m.auto&&releaseAt===null)releaseAt=m.elapsed-m.t;
          holdTime+=dt;
          if((m.t>1||mode==='abort-auto')&&!decision){
            decision=true;
            if(mode==='return'||mode==='abort-auto')m.lower();
            else if(mode!=='auto'){
              releaseAt=m.elapsed;
              m.release(mode==='random');
            }
          }
        }
        if(m.phase==='drop'&&firstFall===null)firstFall=m.elapsed-m.t;
        const y=m.height,v=m.speed,lean=m.tilt;
        if(m.phase==='finish'||m.phase==='menu')break;
        m.step(dt);
        assert(Math.abs(m.height-y-dt*v)<13.5*dt*dt);
        assert(Math.abs(m.speed-v)<27*dt);
        assert(Math.abs(m.tilt-lean)<2.5*dt);
      }
      const backedOut=mode==='return'||mode==='abort-auto';
      assert.equal(m.height,0); assert.equal(m.speed,0);
      assert.equal(m.phase,backedOut?'menu':'finish');
      for(const s of ['lock','lift','tilt','hold',...(backedOut?['return']:['drop','brake','bounce','dock'])])assert(visited.includes(s));
      if(backedOut){assert(!visited.includes('drop'));assert(!visited.includes('slip'))}
      else{
        assert.equal(m.peak,m.maxV);
        assert.equal(visited.filter(p=>p==='drop').length,m.high?2:1);
        assert.equal(visited.includes('rebound'),m.high);
        const random=mode==='random'||mode==='auto';
        assert.equal(visited.includes('slip'),random&&m.high);
        if(random)assert(firstFall-releaseAt>=3&&firstFall-releaseAt<=8);
        else assert(Math.abs(firstFall-releaseAt)<.0001);
      }
      assert(holdTime>0);n++;
    }
  }
}
console.log(n+' trajectories passed');

const html=await readFile(new URL('src/view.html',import.meta.url),'utf8');
const ids=Array.from(html.matchAll(/\bid="([^"]+)"/g),m=>m[1]);
assert.equal(new Set(ids).size,ids.length,'Duplicate DOM id in view.html');
assert.deepEqual(Array.from(html.matchAll(/data-height="(\d+)"/g),m=>Number(m[1])),HEIGHTS);
for(const [,id] of html.matchAll(/href="#([^"]+)"/g))assert(ids.includes(id),'Missing SVG reference '+id);
console.log('Height options, DOM and icon references passed');
