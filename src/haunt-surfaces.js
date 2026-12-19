import * as T from 'three';

// Surfaces in the hotel share a scale in metres, including the raised seams
// and the grain. All patterns are painted locally once, on first entry.
export function hotelSurfaces(){
  let seed=173;
  const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  function paint(w,h,draw,wear=0){
    const c=document.createElement('canvas'); c.width=w;c.height=h;
    const g=c.getContext('2d');draw(g,w,h);
    if(wear){
      for(let s=4;s<=128;s*=2){
        const f=document.createElement('canvas'); f.width=w/s;f.height=h/s;
        const a=f.getContext('2d');
        for(let y=0;y<f.height;y++)for(let x=0;x<f.width;x++){
          a.fillStyle=rand()<.32?'#fff4c9':'#190e08';a.globalAlpha=rand()*.25;
          a.fillRect(x,y,1,1);
        }
        g.globalAlpha=wear;g.drawImage(f,0,0,w,h);
      }
      const image=g.getImageData(0,0,w,h),d=image.data;
      for(let i=0;i<d.length;i+=4){
        const n=(rand()-.5)*wear*52;
        d[i]+=n;d[i+1]+=n;d[i+2]+=n;
      }
      g.putImageData(image,0,0);
    }
    const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;
    tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=4;
    return tex;
  }
  function tex(draw,shine,bump,wear=.85){
    const map=paint(512,512,draw,wear);
    return new T.MeshPhongMaterial({map,bumpMap:map,bumpScale:bump,
      shininess:shine,specular:shine>30?0x696359:0x181513});
  }
  const tile=tex((g,w,h)=>{
    g.fillStyle='#201b1c';g.fillRect(0,0,w,h);
    for(let j=0;j<4;j++)for(let i=0;i<4;i++){
      const x=i*128,y=j*128;
      g.fillStyle=(i+j)%2?'#303438':'#b0a487';g.fillRect(x,y,126,126);
      g.strokeStyle='#ffffff44';g.strokeRect(x+1,y+1,124,124);
      for(let k=0;k<6;k++){
        g.strokeStyle=rand()<.5?'#d5dce417':'#1c141616';g.beginPath();
        let p=rand()*67;g.moveTo(x+p,y);
        for(let l=1;l<13;l++){p+=rand()*11-1;g.lineTo(x+p,y+l*9)}
        g.stroke();
      }
    }
  },61,.013,.51);
  const paper=tex((g,w,h)=>{
    g.fillStyle='#647068';g.fillRect(0,0,w,h);
    for(let x=0;x<w;x+=16){g.fillStyle='#ffe8a71b';g.fillRect(x,0,2,h)}
    for(let x=0;x<=w;x+=64)for(let y=-64;y<=h;y+=128){
      g.save();g.translate(x,y+(x%128===0?0:64));g.strokeStyle='#adb08b';g.fillStyle='#303e38';
      for(const a of [-1,1])for(const b of [-1,1]){
        g.save();g.scale(a,b);g.beginPath();g.moveTo(0,0);
        g.bezierCurveTo(5,-34,38,-7,7,-39);g.quadraticCurveTo(10,-17,0,-49);
        g.bezierCurveTo(40,-25,25,5,11,-4);g.fill();g.stroke();
        g.beginPath();g.arc(20,-12,5,0,6.28);g.stroke();g.restore();
      }
      g.fillStyle='#a4966e';g.fillRect(-3,-4,6,8);g.restore();
    }
    for(let i=0;i<160;i++){
      const x=rand()*512,y=rand()*490;
      g.fillStyle='#271a0d2a';g.fillRect(x,y,rand()*3,rand()*92);
    }
  },12,.008);
  const wood=tex((g,w,h)=>{
    g.fillStyle='#75412e';g.fillRect(0,0,w,h);
    for(let i=0;i<940;i++){
      const x=rand()*512,delta=rand()*20;
      g.strokeStyle=rand()<.6?'#18090049':'#f6ae770f';g.beginPath();g.moveTo(x,0);
      g.bezierCurveTo(x+delta,116,x-delta,298,x,h);g.stroke();
    }
  },45,.006,.48);
  const rug=tex((g,w,h)=>{
    g.fillStyle='#7e2425';g.fillRect(0,0,w,h);
    for(const x of [5,14,47,56,64,448,456,465,498,507]){
      g.fillStyle='#c3975b';g.fillRect(x,0,3,h);
    }
    for(let y=0;y<h;y+=32)for(let x=32;x<w;x+=32){
      if(x===64||x===448||x>64&&x<448&&((x+y)%64===0))continue;
      const edge=x===32||x===480;
      g.save();g.translate(x,y);g.rotate(Math.PI/4);
      g.strokeStyle=edge?'#d9a972':'#ac6843';g.lineWidth=edge?4:2;
      g.strokeRect(-8,-8,16,16);g.fillStyle='#391b14';g.fillRect(-4,-4,8,8);g.restore();
    }
  },4,.008);
  const pane=paint(256,512,(g,w,h)=>{
    const sky=g.createLinearGradient(0,0,0,h);
    sky.addColorStop(0,'#193049');sky.addColorStop(.67,'#829eaa');sky.addColorStop(1,'#112133');
    g.fillStyle=sky;g.fillRect(0,0,w,h);
    for(let i=0;i<34;i++){
      const x=rand()*w,y=h*(.62+rand()*.19);
      g.fillStyle='#253644';g.fillRect(x,y,26,h);
      for(let j=0;j<8;j++){g.fillStyle='#d0ae7a80';g.fillRect(x+rand()*22,y+rand()*91,2,2)}
    }
    for(let i=0;i<2600;i++){
      const x=rand()*w,y=rand()*h;
      g.fillStyle='#dae5ef75';g.fillRect(x,y,rand()*2,rand()**6*31+1);
      g.fillStyle='#12254066';g.fillRect(x,y+2,2,2);
    }
  },.43);
  const shade=paint(128,128,g=>{
    const glow=g.createRadialGradient(64,64,0,64,64,64);
    glow.addColorStop(0,'#fff');glow.addColorStop(.24,'#ffffff91');glow.addColorStop(.6,'#ffffff30');glow.addColorStop(1,'#ffffff00');
    g.fillStyle=glow;g.fillRect(0,0,128,128);
  });
  const beam=paint(256,256,(g,w,h)=>{
    const glow=g.createRadialGradient(128,128,0,128,128,128);
    for(const [r,c] of [[0,'#fffbee'],[.40,'#f6f3e7'],[.46,'#fffceb'],[.54,'#aaaa9e'],[.58,'#b9b7ae'],[.82,'#797c75'],[1,'#11131a']])glow.addColorStop(r,c);
    g.fillStyle=glow;g.fillRect(0,0,w,h);
  });
  function sign(top,line=''){
    return paint(512,256,(g,w,h)=>{
      g.fillStyle='#241914';g.fillRect(0,0,w,h);
      g.strokeStyle='#c19248';g.lineWidth=6;g.strokeRect(8,8,w-16,h-16);g.lineWidth=2;g.strokeRect(18,18,w-36,h-36);
      g.textAlign='center';g.textBaseline='middle';g.fillStyle='#ffda8b';
      g.font='bold 118px Georgia, serif';g.fillText(top,256,line?98:130,433);
      if(line){g.font='bold 37px Georgia, serif';g.fillText(line,256,193,423)}
    },.35);
  }
  function painting(i){
    return paint(384,512,(g,w,h)=>{
      const gradient=g.createRadialGradient(184,182,15,197,206,245);
      gradient.addColorStop(0,i%2?'#c9955a':'#77949a');gradient.addColorStop(1,'#130f11');
      g.fillStyle=gradient;g.fillRect(0,0,w,h);
      if(i%3===1){
        for(let l=0;l<4;l++)for(let x=0;x<w;x+=2){
          const y=272+Math.sin(.025*x+l)*21+Math.sin(.064*x)*12+l*43;
          g.fillStyle=['#596368','#414553','#2a2e32','#15161b'][l];g.fillRect(x,y,3,h);
        }
        g.fillStyle='#1a1819';g.fillRect(123,189,137,111);g.fillRect(109,160,47,140);g.fillRect(212,126,49,174);
        for(let j=0;j<15;j++){g.fillStyle='#e1a857';g.fillRect(121+rand()*122,196+rand()*69,5,9)}
      }else{
        const oval=(x,y,a,b,c)=>{g.beginPath();g.ellipse(x,y,a,b,0,0,6.29);g.fillStyle=c;g.fill()};
        g.translate(i%2?384:0,0);g.scale(i%2?-1:1,1);
        oval(187,467,151,154,'#101016');oval(188,213,92,133,'#100d0b');
        oval(202,211,64,94,'#52372a');oval(228,201,42,76,'#966f4f');
        oval(222,213,23,13,'#211518');oval(226,212,4,2,'#efd299');
        oval(174,170,47,86,'#171213');oval(240,256,17,4,'#35181a');
      }
      g.fillStyle='#bb894027';for(let j=0;j<3000;j++)g.fillRect(rand()*w,rand()*h,rand()*5,rand()*11);
    },1);
  }
  return {tile,paper,wood,rug,pane,shade,beam,paint,sign,painting,rand};
}
