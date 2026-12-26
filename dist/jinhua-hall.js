import * as T from './vendor/three.module.js';
import {Batch,frame} from './snow-city-craft.js';

const {PI,cos,sin}=Math,red=0x8f2a1c,brass=0xc6954b,teal=0x215758,dark=0x362021,oak=0x703521;
const base={side:T.DoubleSide,vertexColors:true};
function painted(map,c,roughness=.66){
  const m=new T.MeshStandardMaterial({...base,map,roughness,bumpMap:map,bumpScale:.043});
  m.onBeforeCompile=s=>{
    s.uniforms.colorGain={value:c};
    s.fragmentShader='uniform float colorGain;\n'+s.fragmentShader.replace('#include <map_fragment>',
      'diffuseColor.rgb*=.37+colorGain*texture2D(map,vMapUv).rgb;');
  };
  return m;
}
function plaque(){
  if(typeof document==='undefined')return new T.Texture();
  const c=document.createElement('canvas');c.width=1024;c.height=288;
  const g=c.getContext('2d');g.fillStyle='#142422';g.fillRect(0,0,1024,288);
  g.strokeStyle='#c6894d';
  for(const i of [11,25,32]){g.lineWidth=i===11?8:2;g.strokeRect(i,i,c.width-2*i,c.height-2*i);}
  for(let x of [59,965])for(let y of [57,231]){
    g.save();g.translate(x,y);g.rotate(PI/4);g.strokeRect(-14,-14,28,28);g.restore();
  }
  g.font='bold 185px "Kaiti SC","STKaiti","KaiTi",serif';g.fillStyle='#ffde98';
  g.shadowBlur=8;g.shadowColor='#e79032';g.textBaseline='middle';g.textAlign='center';
  [...'堂華金'].forEach((v,i)=>g.fillText(v,228+284*i,150));
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t;
}
// The hall is a single twelve-metre tall interior. Both doorways remain
// open, including the passage between the upper and lower sets of eaves.
export function buildHall(parent,assets,low){
  const root=new T.Group();root.name='金华城 · 金華堂';
  const origin=frame(-40.56,0,-11.52,-PI/4);
  const join=new Batch(),roof=new Batch(),trim=new Batch(),silk=new Batch(),sign=new Batch(),plinth=new Batch(),lanterns=new Batch();
  const lights=[];
  function lantern(p,x,y,z,r,drop){
    const pole=(a,b,w,d,c)=>trim.pole(p(x,y+a,z),p(x,y+b,z),w,d,c,6);
    pole(r,drop+r,.027,.025,dark);
    pole(r*.9,r*1.17,r*.56,r*.48,brass);pole(-r*1.17,-r*.9,r*.48,r*.56,brass);
    pole(-r*2.03,-r*1.1,r*.14,r*.08,red);
    const n=low?4:7,w=t=>r*(.57+.43*sin(t*PI)**.68);
    for(let j=0;j<n;j++)lanterns.pole(p(x,y+r*(2*j/n-1),z),p(x,y+r*(2*(j+1)/n-1),z),w(j/n),w((j+1)/n),0xffffff,low?7:12,[j/n,(j+1)/n]);
    lights.push(p(x,y,z));
  }
  function wall(p,width,y,h,bays,door){
    const dx=2*width/bays;
    for(let k=0;k<=bays;k++){
      const x=-width+k*dx;
      join.pole(p(x,y,0),p(x,y+h,0),.31,.285,red,low?6:10);
      plinth.box(p,x,y-.04,0,.73,.42,.73,0x92918a,1);
      for(const t of [.38,h-.66]){
        trim.pole(p(x,y+t,0),p(x,y+t+.107,0),.323,.323,brass,8);
      }
      for(let i=0;i<3;i++){
        join.box(p,x,y+h-.72+i*.235,.17+i*.146,.76+i*.44,.207,.87+i*.35,i===1?teal:oak,1);
        trim.box(p,x,y+h-.61+i*.235,.17+i*.146,.64+i*.44,.046,.903+i*.35,brass);
      }
      if(k===bays)continue;
      const a=x+dx*.5;
      if(!door||k!==Math.floor(bays/2)){
        plinth.box(p,a,y,0,dx-.21,.51,.41,0x8e8a80,3);
        join.box(p,a,y+.51,0,dx-.21,.72,.32,oak,4);
        silk.box(p,a,y+1.24,0,dx-.25,h-1.86,.11,0xffc988,1.89);
        for(let i=1;i<=(low?5:9);i++){
          const l=x+i*dx/(low?6:10);
          join.box(p,l,y+1.18,0,.102,h-1.7,.225,i%2?dark:oak,2.4);
          if(!low&&i%2===0){
            for(const s of [-1,1])trim.box(p,l+s*.27,y+1.79,0,.072,h-3.02,.17,oak);
          }
        }
        for(const t of [1.21,1.81,h-1.18,h-.63])join.box(p,a,y+t,0,dx-.21,.117,.24,dark,3);
        if(!low)for(const t of [1.83,h-1.13])trim.box(p,a,y+t,0,dx-.21,.026,.248,brass);
      }
    }
    join.box(p,0,y+h-.64,0,width*2+.65,.65,.62,teal,3);
    trim.box(p,0,y+h-.55,0,width*2+.68,.048,.65,brass);
    if(door){
      sign.quad(p(-2.42,4.09,.385),p(2.42,4.09,.385),p(2.42,5.45,.385),p(-2.42,5.45,.385));
      for(const s of [-1,1])lantern(p,s*3.94,3.76,1.08,.48,.68);
    }
    for(const s of [-1,1])lantern(p,s*(width-.88),y+h-1.56,1,.46,.96);
  }
  for(let i=0;i<4;i++){
    const side=i%2,a=i*PI/2;
    const edge=(d)=>(x,y,z)=>origin(x*cos(a)+(z+d)*sin(a),y,-x*sin(a)+(z+d)*cos(a));
    wall(edge(side?22.56:16.34),side?16.34:22.56,0,5.31,side?6:7,!side);
    wall(edge(side?22.08:9.36),side?9.36:22.08,7.83,4.53,side?4:9,false);
  }
  // Sloped lower gallery, overhanging gables, fluted tile rolls, gilded
  // endcaps and upward-curving corner ridges. Local +z faces the long side.
  function wing(p,wide,wHigh,d,dHigh,y,top,curl){
    const along=(t,k)=>p((wide+(wHigh-wide)*t)*k,y+(top-y)*(.78*t+.22*t*t)+curl*Math.abs(k)**9*(1-t)**2,d+(dHigh-d)*t);
    const ribs=Math.ceil(2*wide/(low?.82:.43)),levels=low?3:6;
    for(let i=0;i<=ribs;i++){
      const k=i*2/ribs-1;
      const end=i===0||i===ribs;
      for(let j=0;j<levels;j++){
        const a=j/levels,b=(j+1)/levels,pos=along(a,k),high=along(b,k);
        if(i<ribs){
          const k2=k+2/ribs;
          roof.quad(pos,along(a,k2),along(b,k2),high,0x424b55,.29,1.5/levels);
        }
        if(!low||end||i%2===0){
          const r=end?.16:.057;
          roof.pole(pos,high,r,r,end?0x69746e:0x65717a,end?6:4);
        }
      }
      if(i===ribs)continue;
      const k2=k+2/ribs;
      for(let j=0;j<3;j++){
        const l=along(0,k),r=along(0,k2);
        l.y-=j*.117;r.y-=j*.117;
        trim.pole(l,r,j===0?.11:.077,j===0?.11:.077,j===1?brass:j===2?red:0x313b41,5);
      }
    }
  }
  for(let s of [-1,1]){
    const p=(x,y,z)=>origin(x*s,y,z*s);
    wing(p,24.92,22.23,17.64,9.41,5,8.14,.79);
    wing((x,y,z)=>p(z,y,-x),17.64,9.41,24.92,22.23,5,8.14,.79);
    wing(p,24.85,22.45,11.61,0,12.14,16.14,1.31);
    const end=(x,y,z)=>p(z,y,-x);
    wing(end,11.61,5.74,24.85,22.45,12.14,13.9,1.31);
    for(const f of [-1,1]){
      join.quad(p(22.45,13.9,5.74*f),p(22.45,13.9,0),p(22.45,16.14,0),p(22.45,13.9,5.74*f),teal);
      trim.pole(p(22.5,13.9,5.74*f),p(22.5,16.14,0),.126,.171,brass);
      for(let i=1;i<5;i++){
        const k=.78*i;
        trim.pole(p(22.86,13.99,k*f),p(22.86,16.11-k*.38,k*f),.061,.061,brass);
      }
    }
    for(let i=0;i<9;i++){
      const q=t=>p(21.37+t*.19,16.26+.029*t*t,0);
      trim.pole(q(i),q(i+1),.264-i*.018,.264-(i+1)*.018,brass);
    }
    for(let i=0;i<3;i++)lantern(p,0,9.43-i*1.75,5,.67,i?.42:2.44);
  }
  roof.box(origin,0,16.05,0,45.45,.42,.66,0x4f5e65,3);
  trim.box(origin,0,16.38,0,45.8,.096,.69,brass);
  join.box(origin,0,12.25,0,44.88,.16,19.12,oak,4);
  for(let i=-5;i<=5;i++)join.box(origin,i*4,11.92,0,.35,.34,19.05,red,1.7);
  for(let i=-4;i<=4;i++)join.box(origin,0,11.77,i*2,44.72,.16,.22,teal,1.7);
  // Each cord terminates on a socket at the ridge of the north wall and
  // a short finial on the opposing row of shops, clear of the navigable lane.
  const world=frame(0,0,0,0);
  for(const x of [22.1,31.5,41.3]){
    const point=t=>world(x,6.2-.99*sin(t*PI),-13.15+t*17.81);
    for(const t of [0,1]){
      const z=point(t).z;
      join.pole(world(x,4.73,z),world(x,6.36,z),.125,.085,oak,8);
      trim.pole(world(x,6.13,z),world(x,6.45,z),.15,.035,brass,8);
    }
    for(let k=0;k<20;k++)trim.pole(point(k/20),point((k+1)/20),.03,.03,dark,5);
    for(let k=0;k<6;k++){
      const t=(k+1)/7,p=point(t);lantern(world,p.x,p.y-.67,p.z,.35,.33);
    }
  }
  const gauze=new T.MeshBasicMaterial({side:T.DoubleSide,toneMapped:false});
  gauze.onBeforeCompile=s=>{
    s.vertexShader='varying vec2 cordUV;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ncordUV=uv;');
    s.fragmentShader='varying vec2 cordUV;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      float core=pow(max(0.,sin(cordUV.y*3.14159)),1.7);
      float rib=smoothstep(0.,.073,min(cordUV.x,1.-cordUV.x));
      diffuseColor.rgb=mix(vec3(.49,.022,.008),vec3(1.85,.319,.053),core)
          *(.61+.39*rib)*(.94+.06*sin(cordUV.y*131.));
      diffuseColor.rgb+=vec3(.34,.137,.029)*pow(core,6.);
    `);
  };
  const lit=new T.MeshBasicMaterial({...base,map:assets.paper,color:0xe6a355});
  const mats=[[join,'朱漆榫梁',painted(assets.wood,3.9)],[plinth,'石础',painted(assets.brick,2.7)],
    [roof,'重檐青瓦',painted(assets.roof,4.4)],[trim,'鎏金鸱吻',new T.MeshStandardMaterial({...base,roughness:.43,metalness:.26})],
    [lanterns,'千灯',gauze],[silk,'暖阁',lit],[sign,'堂匾',new T.MeshBasicMaterial({...base,map:plaque()})]];
  for(const [batch,name,material] of mats){
    const m=batch.mesh(name,material);m.castShadow=!material.isMeshBasicMaterial||batch===silk;m.receiveShadow=true;root.add(m);
  }
  parent.add(root);return lights;
}
