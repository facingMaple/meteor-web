// 踏雪归锋. Reference timestamps are relative to the first frame, at 30 fps.
// The new clip uses its own scene-motion track and the game's existing rig.
import { Quaternion } from './vendor/three.module.js';
import { AUTHORED_MOVES, NATIVE_MOVE_CATALOG } from './native-move-catalog.js';

export const SNOW_POSE=691;
const move=AUTHORED_MOVES.find(m=>m.poseId===SNOW_POSE);
export const SNOW_FADE_FRAME=71;
const last=SNOW_FADE_FRAME+15; // half a second to stand up at 30 fps
const clips=new WeakMap();
const smooth=x=>x*x*(3-2*x);
const phase=(f,a,b)=>smooth(Math.max(0,Math.min(1,(f-a)/(b-a))));
export const snowTravel=f=>7.6*(phase(f,19,28)-phase(f,32,43));

// Retiming a whole movement preserves intermediate wrist and foot poses.
// Only ease at the ends of the gesture, never stop at each sampled key.
function motionKeys(){
  const keys=[[0,6,0]];
  for(let i=1;i<=10;i++)keys.push([19*i/10,560,i]);
  keys.push([20,560,11],[21,560,12],[24,275,13],[28,275,16],[31,561,8],
    [34,561,12],[37,264,6],[40,264,10],[41,264,11],[42,264,12],[43,264,13]);
  for(let i=14;i<=28;i++)keys.push([44+i-14,264,i]);
  keys.push([59,6,0]);
  return keys;
}
function motionTime(f){
  if(f<19)return 19*phase(f,0,19);
  if(f<44)return f;
  // Settle into the low cut, then lift through the entire recovery to stance.
  if(f<65)return 44+2*(f-44)/21;
  const u=(f-65)/(last-65);
  return 46+13*smooth(u)+2*u*(1-u)**2;
}
function motionClip(common,poses,parse){
  if(clips.has(common))return clips.get(common);
  const {stride,boneCount,dummyCount,view:src}=common;
  const bytes=new Uint8Array(21+stride*(last+1)),out=new DataView(bytes.buffer);
  bytes.set(common.bytes.subarray(0,21));out.setUint32(13,last+1,true);
  const qa=new Quaternion(),qb=new Quaternion();
  const read=(q,o)=>q.set(src.getFloat32(o+4,true),src.getFloat32(o+8,true),src.getFloat32(o+12,true),src.getFloat32(o,true)).normalize();
  const frames=motionKeys().map(([time,id,offset])=>[time,common.frameOffset(poses.get(id).start+offset)]);
  for(let f=0,k=1;f<=last;f++){
    const time=motionTime(f);
    while(time>frames[k][0])k++;
    const [start,a]=frames[k-1],[end,b]=frames[k];
    const u=(time-start)/(end-start),dst=21+stride*f;
    const origin=u<.5?a:b;
    bytes.set(common.bytes.subarray(origin,origin+stride),dst);
    out.setUint32(dst+4,f,true);
    const scalar=o=>out.setFloat32(dst+o,src.getFloat32(a+o,true)*(1-u)+src.getFloat32(b+o,true)*u,true);
    const rotate=o=>{
      const q=read(qa,a+o).slerp(read(qb,b+o),u);
      out.setFloat32(dst+o,q.w,true);out.setFloat32(dst+o+4,q.x,true);
      out.setFloat32(dst+o+8,q.y,true);out.setFloat32(dst+o+12,q.z,true);
    };
    for(const o of [8,12,16])scalar(o);
    for(let i=0;i<boneCount;i++)rotate(20+16*i);
    for(let i=0;i<dummyCount;i++){
      const pos=20+16*boneCount+i*33+5;
      for(const o of [pos,pos+4,pos+8])scalar(o);
      rotate(pos+12);
    }
    // d_base is the first dummy. Leave collision resolution to the host.
    const base=dst+20+16*boneCount+5;
    out.setFloat32(base,0,true);out.setFloat32(base+4,-snowTravel(f)/.08,true);out.setFloat32(base+8,0,true);
  }
  const clip=parse(bytes.buffer);clips.set(common,clip);return clip;
}

// Each contact and its corresponding visual share one frame range and anchor.
const strikes=[
  {name:'AttackRush',start:20,end:28,z:.75,width:2.6,length:3.1,damage:.42},
  {name:'AttackReturn',start:32,end:42,z:1.1,width:5.5,length:3.8,damage:.52},
  {name:'AttackSnow',start:48,end:54,z:5.2,width:10,length:9.6,damage:1.1}
];
const audio=[[2,'sfpowup0'],[20,'sfhijump'],[21,'w06fir03'],[32,'w00fir03'],[39,'w09fir03'],
  [48,'sfwave'],[50,'sfboom01'],[55,'sftdown']];
const key=(time,z)=>[time,0,-z/.08,18,0,0,0,1,...Array(20).fill(1)];
export const snowEffect={nodes:[
  ...strikes.map(s=>({type:'BOX',name:s.name,dimensions:[s.width/.08,s.length/.08,38],
    flags:[0,0,0,1],bindings:['Character','Character'],hidden:true,
    keys:[key(s.start/30,s.z),key((s.end+1)/30,s.z)]})),
  ...audio.map(([f,sound],i)=>({type:'AUDIO',name:'Audio_'+i,bindings:['',''],sound:sound+'.wav',keys:[[f/30],[last/30]]}))
]};
export function snowSwordCombat(base,character){
  if(!character.registerCombatClip||!base.poses.has(560))return base;
  const source=character.registerCombatClip((common,parse)=>motionClip(common,base.poses,parse));
  const template=base.poses.get(560).attacks[0];
  const attacks=strikes.map(({start,end,damage},i)=>({
    ...template,bone:'effect',bones:['effect'],start,end,damageScale:damage,
    targetmove:i===2?3:.22,defensemove:i===2?3:.2,
    ...(i===2?{targetpose:103,targetposefront:103,targetposeback:106,targetposeleft:105,targetposeright:104}:{})
  }));
  const record={...base.moveRecords.get(560),id:SNOW_POSE,name:move.name};
  const pose={id:SNOW_POSE,source,label:move.name,valid:true,start:0,end:last,entryFrame:0,blendTime:.1,
    phases:[{type:'action',start:0,end:last,speed:1}],attacks,resource:record,
    drags:[{start:19,end:43,time:.115,color:[156,219,255],bones:[],line:0}],
    cancels:[{start:last-1,end:last,time:.12,bones:[],line:0}],
    raw:{type:'pose',id:SNOW_POSE,label:move.name,fields:{source,start:0,end:last,effectid:'pos691',effecttype:0},blocks:[]}};
  const poses=new Map(base.poses).set(SNOW_POSE,pose);
  return {...base,poses,getPose:id=>poses.get(Number(id)),moveRecords:new Map(base.moveRecords).set(SNOW_POSE,record),
    moveCatalog:[...(base.moveCatalog||NATIVE_MOVE_CATALOG),move]};
}
