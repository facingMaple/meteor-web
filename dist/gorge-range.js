// The silhouettes are designed in map metres. The first shelf follows the
// playable edge. Pine spires beyond it stand outside the traversable floor.
import * as T from './vendor/three.module.js';

const {sin,cos,PI}=Math;
const contour=(x,z)=>{
  const side=Math.abs(x+5);
  // Behind the west and east spawn terraces leave a notch to the cloud sea.
  const court=T.MathUtils.smoothstep(side,70,104)*T.MathUtils.smoothstep(z,-46,14);
  const ridges=sin(x*.37+z*.21)+.47*sin(x*.747-z*.59)+.87*cos(x*.098-z*.25);
  return 38+5.1*ridges-court*(25+3.65*ridges);
};

// Truncate only the continuous upper enclosure. Compress the shoulders
// instead of punching holes through roofs and freestanding stone arches.
export function rimCut(name,x,y,z){
  if(name!=='Box06')return -1;
  const side=T.MathUtils.smoothstep(Math.abs(x+5),64,98)*T.MathUtils.smoothstep(z,-42,15);
  const edge=1.34*sin(x*.47+z*.58)+.59*cos(x*.8-z*.51);
  const bank=T.MathUtils.smoothstep(z,32,38);
  return y-(44-30.3*side+1.03*sin(x*.182+z*.143)+edge*bank);
}
export function ridgeHeight(x,y,z){
  if(y<16)return y;
  const blend=T.MathUtils.smoothstep(Math.abs(x+5),71,102)*T.MathUtils.smoothstep(z,-46,14);
  const max=Math.max(20,contour(x,z));
  return y-blend*Math.max(0,46-max)*Math.min(1,(y-16)/30);
}

export function raiseRange(group,stone,low){
  const positions=[],index=[];
  let seed=5011;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  function peak(x,z,y,base,w,d,tilt){
    const n=low?8:13;
    const rings=low?[0,.36,.65,.89,1]:[0,.31,.38,.62,.68,.83,.94,.976,1];
    const flutes=Array.from({length:n},()=>[.64+.62*rand(),rand()-.5]);
    const root=positions.length/3,a=rand()*PI,taper=.17+.27*rand();
    for(const t of rings){
      const scale=(1.18-t*taper)*(t===1?.62:t>.95?.78:1.);
      for(let i=0;i<n;i++){
        const theta=(i+flutes[i][1]*.68)*PI*2/n+a;
        const radius=scale*flutes[i][0]*(.83+.29*rand());
        const j=positions.length/3,next=i===n-1?j-n+1:j+1;
        positions.push(x+cos(theta)*radius*w+t*tilt,base+(y-base)*(t+.057*flutes[i][1])+(rand()-.5)*.64,z+sin(theta)*radius*d+.09*w*sin(3.2*t));
        if(j>=root+n)index.push(j-n,j,next,next,next-n,j-n);
      }
    }
    const j=positions.length/3-n;
    for(let i=1;i<n-1;i++)index.push(j,j+i+1,j+i);
  }
  // Concentrate the skyline at the shoulders of the passes. Clear the
  // lines from the two starting ramparts to the cable crossing.
  const sites=[
    [-141,13,38,11,9],[-150,40,26,12,10],[-161,64,49,13,15],[-156,-19,60,19,17],
    [-122,-32,48,13,12],[-135,-68,63,15,17],[-121,-111,76,19,22],
    [-86,60,16,9,8],[-67,52,16,13,11],[-45,62,18,14,12],[-9,72,43,21,20],
    [-25,-202,44,16,9],[2,-214,60,14,10],[71,-166,63,13,16],[-78,-166,69,15,11],
    [-163,98,37,17,10],[-107,108,55,17,13],[84,109,61,18,11],
    [86,66,32,8,12],[60,53,43,11,11],[43,73,63,15,12],[147,44,46,14,15],
    [132,11,31,11,10],[133,-41,58,13,19],[88,-74,45,9,11],[105,-97,69,14,18]
  ];
  for(const [x,z,y,w,d] of sites){
    peak(x,z,y,-27,w,d,(rand()-.5)*w*.6);
    for(let i=0;i<(low?3:6);i++){
      const a=i*2.4;
      peak(x+.76*w*cos(a),z+.73*d*sin(a),y*(.52+.47*rand()),-10,
        (.19+.31*rand())*w,(.22+.28*rand())*d,(rand()-.5)*w*.24);
    }
  }
  // Fracture the plain cliff tops at the bends without building a solid
  // skyline. Spires lean into the mountain, away from the playable path.
  for(const [x,z,w,h] of [[-113,6,3,15],[-121,14,3,18],[-129,29,3,15],[-138,48,2.5,13],
    [-96.4,30,1.95,12.49],[-96,42,3.5,9],[-96,52,4,11],[-99,63,3.5,24],[-104,80,3,25],
    [108,12,3,17],[116,21,3,15],[122,34,2.5,16],[81.5,38,2.15,13],[76,37,4,20]]){
    for(let j=-2;j<=2;j++)peak(x+(rand()-.5)*w,z+j*w*.58,h+rand()*4.6,-3,w*.54,w*.7,(rand()-.5)*w*.6);
  }
  // Stagger the outcrops so the cut edge of the enclosure reads as a
  // broken crest. Their foot stays back from the stone steps.
  for(const [x,z,h,w] of [
    [-98.4,34.1,14.2,1.67],[-99,37,13.6,1.92],[-100.6,39,13.1,1.01],
    [-100.3,44,13.8,2.57],[-101.1,47.5,15.9,2.34],[-101.6,50,13.3,1.52],[-104,53,15,2.2],
    [81.4,35,15,2.6],[83,42,16.9,2.75],[86,48.5,14.1,2.66],[87.5,51.5,15.2,2.85]
  ]){
    peak(x,z,h,-2,w,w*1.23,0);
    peak(x+Math.sign(x)*w*.5,z+w*.56,h-1,-1,w*.49,w*.94,-.6);
  }
  const geom=new T.BufferGeometry();
  geom.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geom.setIndex(index);geom.computeVertexNormals();
  const range=new T.Mesh(geom,stone);
  range.name='一线天 · 云屏群峰';
  range.receiveShadow=true;group.add(range);
}
