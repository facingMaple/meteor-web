import * as T from './vendor/three.module.js';
import {Batch,frame} from './snow-city-craft.js';

const {sin,cos,PI,abs}=Math;
const ebony=0x43251f,red=0xa04027,teak=0x743624,iron=0x343436,brass=0xaf7638,gold=0xe3b064;
const jade=0x31625a,tile=0x495059;

function plaque(){
  if(typeof document==='undefined')return new T.Texture();
  const canvas=document.createElement('canvas');
  canvas.width=1024;canvas.height=284;
  const c=canvas.getContext('2d');
  const wash=c.createLinearGradient(0,0,0,284);
  wash.addColorStop(0,'#190f0b');wash.addColorStop(.47,'#47261c');wash.addColorStop(1,'#1d110f');
  c.fillStyle=wash;c.fillRect(0,0,1024,284);
  c.strokeStyle='#d0a05b';
  for(const d of [11,23]){
    c.lineWidth=d===11?6:2;
    c.strokeRect(d,d,1024-2*d,284-2*d);
  }
  for(const x of [40,984])for(const y of [40,244]){
    c.save();c.translate(x,y);c.rotate(PI/4);
    c.strokeRect(-14,-14,28,28);c.restore();
  }
  c.fillStyle='#ffe19b';c.shadowColor='#130800';c.shadowBlur=5;c.shadowOffsetY=6;
  c.font='bold 208px "Kaiti SC","STKaiti","KaiTi","Songti SC",serif';
  c.textAlign='center';c.textBaseline='middle';
  [...'一线天'].forEach((v,i)=>c.fillText(v,808-296*i,145));
  const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
  return tex;
}

function cloth(map,clock){
  const material=new T.MeshStandardMaterial({map,roughness:.88,side:T.DoubleSide,vertexColors:true});
  material.onBeforeCompile=s=>{
    s.uniforms.gorgeTime=clock;
    s.vertexShader='uniform float gorgeTime;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float freeEdge=color.b>.5?uv.x:1.-uv.y;
      float wave=gorgeTime*2.6+position.x*.87+position.y*.51;
      transformed.z+=freeEdge*(.31*sin(wave)+.17*sin(wave*1.76+.5));
      transformed.y+=freeEdge*.082*sin(wave*1.5+uv.x*5.);
    `);
    // Use just the brocade border and diamond from the old winter fabric.
    s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
      vec2 silk=vMapUv;
      float band=min(silk.y,1.-silk.y)*.53;
      vec3 dye=texture2D(map,vec2(silk.x,1.-band)).rgb;
      float ragged=sin(silk.x*57.)+.41*sin(silk.x*77.)+.17*cos(silk.x*154.);
      if(silk.y<.009+.008*ragged)discard;
      diffuseColor.rgb*=dye*(.85+.16*cos(silk.x*21.)+.064*ragged);
    `);
  };
  return material;
}

export function raiseGates(model,assets,low,clock){
  const group=new T.Group();group.name='一线天 · 双关城楼';
  const timber=new Batch(),trim=new Batch(),tiles=new Batch(),silk=new Batch();
  const windows=new Batch(),lanterns=new Batch(),signs=new Batch();
  function hang(p,x,y,z,r){
    const pt=(h,a=0,radius=0)=>p(x+r*radius*cos(a),y+r*h,z+r*radius*sin(a));
    trim.pole(pt(1.32),pt(2.6),.034,.034,iron);
    for(let i=0;i<6;i++){
      const a=i*PI/6-PI/2,b=a+PI/6;
      const radius=t=>.49+.51*cos(t),h=t=>sin(t)*1.33;
      lanterns.pole(pt(h(a)),pt(h(b)),r*radius(a),r*radius(b),[0xeb4a15,0xff7923,0xffab44,0xffb74a,0xff7623,0xe54a11][i],low?8:14);
      if(!low)for(let k=0;k<6;k++){
        trim.pole(pt(h(a),k*PI/3,radius(a)),pt(h(b),k*PI/3,radius(b)),r*.023,r*.023,brass,4);
      }
    }
    for(const s of [-1,1])trim.pole(pt(1.29*s),pt(1.5*s),r*.57,r*.51,brass,8);
    trim.pole(pt(-1.5),pt(-1.98),r*.051,r*.051,gold,5);
    trim.pole(pt(-1.98),pt(-2.55),r*.11,r*.16,red,6);
  }
  function flag(p,x,y,z,w,h,battle){
    const cols=low?5:13,rows=low?6:14;
    const pt=(u,v)=>p(x+w*u,y-h*(1-v)-(battle ? .26*u : 0),
      z+.089*sin(u*18+v*2)-(battle ? .07*u : .046)*(1-v));
    for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
      const a=i/cols,b=(i+1)/cols,c=j/rows,d=(j+1)/rows;
      silk.patch(pt(a,c),pt(b,c),pt(b,d),pt(a,d),battle?0xffdfdd:0xf3ce9a,a,c,b,d);
    }
  }
  function portico(p){
    // Face the existing gate pillars at z=66.394 without protruding
    // into the route of a player sliding along the front wall.
    const z=10.08;
    for(const s of [-1,1]){
      const x=s*8.47;
      timber.box(p,x,0,z,1.36,17.42,.59,teak,3);
      for(const y of [.2,1.68,8,14.9,15.35]){
        trim.box(p,x,y,z+.04,1.43,.32,.64,brass);
        trim.pole(p(x,y+.16,z+.37),p(x,y+.16,z+.52),.107,.052,gold,8);
      }
      for(const dx of [-.55,.55])trim.box(p,x+dx,.24,z+.318,.068,15.8,.042,gold);
      const post=s*12.63;
      timber.box(p,post,20.08,10.69,.24,.24,1.81,ebony,1);
      trim.pole(p(post-2.03,20,11.5),p(post+2.03,20,11.5),.102,.102,brass);
      flag(p,post-1.76,19.97,11.5,3.52,14.5,false);
      timber.box(p,x,15.82,11.11,.34,.39,2.41,teak,1.3);
      hang(p,x,14,12.01,.81);
      hang(p,x,18.67,12.14,.72);
      timber.box(p,x,20.47,11.11,.31,.29,2.41,teak,1.3);
    }
    timber.box(p,0,16.04,z,18.4,1.48,.7,teak,3);
    for(const y of [16.14,17.27])trim.box(p,0,y,z+.38,18.4,.11,.13,brass);
    timber.box(p,0,17.79,z,11.5,3.59,.64,ebony,4);
    signs.quad(p(-5.52,18,z+.34),p(5.52,18,z+.34),p(5.52,21.17,z+.34),p(-5.52,21.17,z+.34));
    for(const y of [22.28,23.49]){
      timber.box(p,0,y,0,32.2,.41,20.26,ebony,4);
      trim.box(p,0,y+.39,0,32.32,.094,20.42,brass);
    }
    for(let i=-9;i<=9;i++){
      timber.box(p,i*1.62,22.72,10.25,.52,.77,.81,red,1);
      trim.box(p,i*1.62,23.28,10.24,.76,.17,.91,jade);
    }
  }
  // The gable ends meet a lower hipped apron. Both slopes and the ridge
  // lift towards their tips. The tile rows follow the curve of the eave.
  function pavilion(cx,cz){
    const local=frame(cx,23.87,cz,PI);
    timber.box(local,0,-.03,0,26,.61,14,ebony,3);
    timber.box(local,0,.54,0,21.8,5.47,9.77,teak,3);
    const ridge=x=>local(x,11.26+.63*(x/10.84)**6,0);
    for(let i=-10;i<10;i++){
      const a=i*1.09,b=a+1.09;
      trim.pole(ridge(a),ridge(b),.33,.33,jade,8);
    }
    for(const s of [-1,1]){
      const tip=ridge(s*10.89);
      const horn=local(11.43*s,13.08,0);
      trim.pole(tip,horn,.54,.22,brass,7);
      trim.pole(horn,local(11.15*s,13.64,0),.24,.017,gold,7);
    }
    for(let i=0;i<4;i++){
      const front=i%2===0;
      const p=frame(cx,23.87,cz,PI+i*PI/2);
      const w=front?11:4.96,d=front?4.94:10.94;
      const count=front?6:3;
      for(let k=0;k<=count;k++){
        const x=w*(2*k/count-1);
        timber.pole(p(x,.32,d),p(x,5.32,d),.31,.28,red,8);
        for(const y of [.5,1.01,4.44])trim.pole(p(x,y,d),p(x,y+.24,d),.35,.34,brass,8);
        for(let j=0;j<3;j++){
          timber.box(p,x,4.51+j*.34,d+.38*j,.97+j*.48,.36,.96+.31*j,j===1?jade:red,1.3);
          trim.box(p,x,4.73+j*.34,d+.38*j,.98+j*.48,.069,.98+.31*j,brass);
        }
        if(k===count)continue;
        const a=x+.28,b=x+2*w/count-.28;
        windows.quad(p(a,1.47,d+.02),p(b,1.47,d+.02),p(b,4.24,d+.02),p(a,4.24,d+.02),0xffbf78);
        if(front&&k%2===0)hang(p,x+1.6,3.66,d+2.04,.58);
      }
      for(const h of [1.18,4.23,5.45]){
        timber.box(p,0,h,d,2*w+.88,.31,.59,ebony,3);
        trim.box(p,0,h+.25,d+.32,2*w+.88,.09,.13,brass);
      }
      const span=(u,t,dy=0)=>{
        const length=15.54-5.69*Math.min(t*2,1),depth=9.49*(1-t);
        const y=5.24+6*t*t+1.68*(1-t)*abs(u)**5+dy;
        return front?p(u*length,y,depth):p(u*depth,y,length);
      };
      if(!front){
        const face=(x,h)=>p(x,h,9.84);
        const top=x=>11.24-10.32*abs(x)/9.49+6*(x/9.49)**2;
        for(let k=-8;k<8;k++){
          const a=k*4.745/8,b=(k+1)*4.745/8;
          timber.quad(face(a,6.58),face(b,6.58),face(b,top(b)),face(a,top(a)),teak);
          if(k%2===0)trim.pole(face(a,6.62),face(a,top(a)),.096,.096,ebony,5);
        }
        trim.pole(face(-4.74,6.78),face(4.74,6.78),.24,.24,jade,6);
        trim.pole(face(0,8.39),p(0,8.39,10.21),.91,.7,brass,8);
      }
      const rows=low?6:10,cols=front?(low?24:52):(low?12:28);
      for(let a=0;a<cols;a++){
        const l=a*2/cols-1,r=(a+1)*2/cols-1;
        for(let b=0;b<(front?rows:rows/2);b++){
          const t=b/rows,h=(b+1)/rows;
          const w=v=>front?15.54-5.69*Math.min(v*2,1):9.49*(1-v);
          tiles.quad(span(l,t),span(r,t),span(r,h),span(l,h),0xece8dc);
          tiles.uv.splice(-8,8,l*w(t)/3,t*4,r*w(t)/3,t*4,r*w(h)/3,h*4,l*w(h)/3,h*4);
          if(!low&&a%2===0)trim.pole(span(l,t,.028),span(l,h,.028),.083,.083,tile,4);
          if(a===0||a===cols-1){
            const u=a===0?l:r;
            trim.pole(span(u,t,.1),span(u,h,.1),.21,.21,jade,6);
            trim.pole(span(u,t,.28),span(u,h,.28),.057,.057,brass,5);
          }
        }
        const a0=span(l,0),b0=span(r,0);
        trim.quad(a0,b0,span(r,0,-.39),span(l,0,-.39),jade);
        trim.pole(span(l,0,-.34),span(r,0,-.34),.068,.068,brass,5);
        const q=span((l+r)*.5,0,-.11);
        trim.pole(q,q.clone().add(p(0,0,.137).sub(p(0,0,0))),.129,.106,a%4?tile:brass,6);
      }
    }
  }
  for(const [name,cx] of [['Btf16',-122.68],['Btf18',109.31]]){
    const tower=model.getObjectByName(name);
    if(tower)tower.visible=false;
    const p=frame(cx,0,76.73,PI);
    portico(p);pavilion(cx,76.73);
    for(const s of [-1,1]){
      const x=14.5*s;
      timber.pole(p(x,23.87,8.68),p(x,35.74,8.68),.14,.1,ebony,8);
      trim.pole(p(x,35.74,8.68),p(x,36.7,8.68),.3,.012,gold);
      flag(p,x,35.45,8.68,5.25*s,3.11,true);
    }
  }
  function install(batch,name,m,cast=true){
    const mesh=batch.mesh(name,m);mesh.castShadow=cast;mesh.receiveShadow=m.isMeshStandardMaterial;
    group.add(mesh);
  }
  const base={vertexColors:true,side:T.DoubleSide};
  function surface(map,gain){
    const mat=new T.MeshStandardMaterial({...base,map,roughness:.74});
    mat.onBeforeCompile=s=>{
      s.uniforms.gateGain={value:gain};
      s.fragmentShader='uniform float gateGain;\n'+s.fragmentShader.replace('#include <map_fragment>',`
        diffuseColor.rgb*=.38+texture2D(map,vMapUv).rgb*gateGain;
      `);
    };
    return mat;
  }
  install(timber,'关楼 · 柱梁与斗拱',surface(assets.wood,3.76));
  install(tiles,'关楼 · 灰瓦',new T.MeshStandardMaterial({...base,map:assets.roof,roughness:.51}));
  install(trim,'关楼 · 铜饰与滴水',new T.MeshStandardMaterial({...base,roughness:.52,metalness:.25}));
  install(lanterns,'关楼 · 风灯',new T.MeshBasicMaterial({...base,toneMapped:false}),false);
  install(windows,'关楼 · 窗棂',new T.MeshBasicMaterial({...base,map:assets.paper}),false);
  install(silk,'关楼 · 旌旗',cloth(assets.banner,clock),false);
  install(signs,'关楼 · 一线天匾',new T.MeshBasicMaterial({map:plaque(),side:T.DoubleSide}),false);
  model.add(group);
}
