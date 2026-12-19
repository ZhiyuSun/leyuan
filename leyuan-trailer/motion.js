import {DUR,shotAt} from './timeline.js';
const $=s=>document.querySelector(s);
const letters=s=>[...s].map(c=>'<b>'+c+'</b>').join('');
const chevron='<svg viewBox="0 0 28 28" aria-hidden="true"><path d="m3 4 11 9L25 4M3 14l11 9 11-9"/></svg>';
$('#titles').innerHTML=`
  <div id="veil"></div>
  <div id="hook"><div>`+letters('飞机怎么在我脚下')+`</div></div>
  <div id="ride">
    <div id="detail">`+chevron.replace('<svg','<svg id="mark"')+`<span></span></div>
    <div id="name"></div>
  </div>
  <div id="end">
    <div id="big">`+letters('胆小鬼乐园')+`</div>
    <div id="tag"><span>B站 Toy</span>`+chevron+`<span>再来一趟？</span></div>
  </div>`;
const hook=$('#hook'),ride=$('#ride'),end=$('#end'),veil=$('#veil'),name=$('#name');
const max1=x=>Math.min(1,Math.max(0,x));
const smooth=x=>max1(x)**2*(3-2*max1(x));
const arrive=x=>1-(1-max1(x))**4;
const rise=x=>1-Math.exp(-8*max1(x))*Math.cos(max1(x)*8);
const transform=(el,tr,op=1)=>{el.style.transform=tr;el.style.opacity=max1(op)};
const enter=(el,on)=>{el.style.visibility=on?'visible':'hidden'};
const specs=[
  [2.20,4.44,'高空跳楼机','<em>1,000</em>米',0],
  [7.53,10.14,'海啸过山车','<em>104°</em>俯冲',-90],
  [17.03,19.41,'深空大摆锤','<em>170°</em>倒挂',180],
  [22.03,24.06,'雾港鬼屋','<em>307</em>号房',-90],
  [28.55,30.49,'星愿摩天轮','<em>243</em>米',180],
];
function titles(t){
  const first=t<2.17, last=t>=32.46;
  enter(hook,first);enter(end,last);
  const cue=specs.find(([a,b])=>a<=t&&t<b);
  enter(ride,!!cue);
  const full=smooth((t-32.25)/.81);
  let shade=0;
  if(first){
    const exit=smooth((t-1.9)/.24);
    shade=.66*(1-exit);
    [...hook.querySelectorAll('b')].forEach((item,i)=>{
      const f=t+.12-i*.014;
      transform(item,`translateY(`+((1-arrive(f/.34))*.145+exit*.36)+`em)`,(.81+.19*smooth(f/.13))*(1-exit));
    });
  }
  if(cue){
    const [a,b,n,d,angle]=cue;
    if(n!==name.textContent){
      name.textContent=n;$('#detail span').innerHTML=d;
    }
    const p=t-a,fall=smooth((t-b+.21)/.21);
    const h=arrive(p/.385),k=arrive((p-.085)/.35);
    shade=(n==='雾港鬼屋'?.29:.62)*smooth(p/.29)*(1-fall);
    transform(ride,`translate(`+(-4.3*(1-h))+`vw,`+(.46*(1-h)+1.6*fall)+`vw)`,smooth(p/.155)*(1-fall));
    transform($('#detail'),`translateY(`+(.94*(1-k))+`vw)`,smooth((p-.055)/.149));
    const bob=.16*Math.sin((p-.22)*Math.PI*4)*smooth((p-.19)/.26);
    transform($('#mark'),`rotate(`+angle+`deg) translateY(`+bob+`vw)`);
  }
  if(last){
    [...end.querySelectorAll('b')].forEach((item,i)=>{
      const f=t-32.47-i*.053,r=rise(f/.62);
      transform(item,`translateY(`+((1-r)*.59)+`em) scale(`+(.87+.13*r)+`)`,smooth(f/.186));
    });
    const g=smooth((t-32.93)/.44);
    transform($('#tag'),`translateY(`+(1.18*(1-g))+`vw)`,g);
    transform($('#tag svg'),`translateY(`+(.06*Math.sin((t-33.01)*Math.PI*2))+`em)`);
  }
  veil.style.opacity=Math.max(full,shade);
}
window.DUR=DUR;
window.RENDER_CONTEXT=true;
window.render=(t,{frameTime=t}={})=>{
  const shot=shotAt(frameTime);
  const u=shot.start+(shot.end-shot.start)*max1((t-shot.t0)/(shot.t1-shot.t0));
  window.capture=window.take(shot.ride,u);
  document.body.dataset.ride=shot.ride;
  document.body.dataset.shot=shot.id;
  titles(frameTime);
};
window.render(0);
await document.fonts.ready;
window.READY=true;
