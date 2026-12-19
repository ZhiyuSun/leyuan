import * as T from 'three';

export const HOTEL=new T.Vector3(44,0,53);
export const byHotel=(x,z)=>Math.abs(x-HOTEL.x)<13&&Math.abs(z-HOTEL.z)<10;

// The landmark uses the park's existing static batches and sunset shadows.
export function buildHotel({add,bar,bulb,ao}){
  const wall=0x805349,roof=0x33404a,cream=0xc7b294,glass=0x222d34;
  const cube=new T.BoxGeometry(),peak=new T.CylinderGeometry(.65,1,1,4).rotateY(Math.PI/4);
  const cone=new T.ConeGeometry(1,1,8);
  const {x:X,z:Z}=HOTEL;
  const piece=(c,x,y,z,w,h,d,shape=cube)=>add(shape,c,X+x,y,Z+z,w,h,d);
  piece(0x776757,0,.04,0,24,.14,17);
  piece(0x806654,0,.06,-9,4,.12,9);
  ao(X,Z,36,29);
  for(const side of [-1,0,1]){
    const x=side*8.6,w=side?5.12:12,h=side?12.9:10.9,d=side?14:11;
    piece(wall,x,h/2,0,w,h,d);
    piece(roof,x,h+1.6,0,w*.78,3.22,d*.76,peak);
    piece(roof,x,h+3.2,0,w*.76,.28,d*.72);
    piece(cream,x,h-.2,0,w+.5,.38,d+.5);
    for(const a of [-1,1]){
      const z=a*(d/2+.06);
      for(let row=0;row<3;row++){
        const y=2.04+row*3.34;
        piece(cream,x,y-1.48,z,w+.24,.24,.26);
        for(let j=side?-1:-2;j<=(side?1:2);j++){
          const p=x+j*(side?1.48:2.42);
          piece(cream,p,y,z,1.18,2.31,.24);
          piece((j+side+row)%4?glass:0xf0b25b,p,y,z+a*.14,.93,2.08,.117);
          piece(cream,p,y,z+a*.22,.072,2.11,.045);
          piece(cream,p,y+.26,z+a*.22,1,.085,.045);
        }
      }
      if(side){
        for(const f of [-1,1])piece(cream,x+2.44*f,h/2,z,.29,h,.34);
        piece(roof,x,h+2.52,z,2.45,4.51,2.47,cone);
        bar(X+x,h+4,Z+z,X+x,h+5.81,Z+z,.062,0x38302d);bulb(X+x,h+5.81,Z+z,.13);
      }
    }
  }
  for(const a of [-1,1]){
    piece(0x512824,0,3.63,6.86*a,7.22,.54,3.56);
    piece(0x312629,0,1.8,5.81*a,3.61,3.61,.33);
    for(const i of [-1,1])piece(cream,i*3.32,1.82,8.13*a,.32,3.65,.32);
    for(let i=-6;i<=6;i++)bulb(X+i*.54,3.65,Z+a*8.68,.091,0xffc979);
  }
}
