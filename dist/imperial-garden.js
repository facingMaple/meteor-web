import * as T from './vendor/three.module.js';
import {Batch} from './snow-city-craft.js';
import {foliageMaterial} from './autumn-canopy.js';

const {sin,cos,PI}=Math,tau=2*PI;
const v=(...args)=>new T.Vector3(...args);
const offset=(p,a,r,h)=>v(p.x+r*cos(a),p.y+h,p.z+r*sin(a));
const colors=[
  [0x813322,0xd34819,0xf06b19,0xff9e2d,0xbe3311],
  [0x947021,0xc89722,0xf3c945,0xffdc5c,0xeea314],
  [0x373f22,0x667330,0x96a03d,0x839342,0x80792c]
];

// The contact set contains separate trunks and forked limbs. Keep their
// endpoints, even on low quality, so the branches remain usable footholds.
function treeForms(nodes){
  const trees=[],forks=[];
  for(const {geometry:g} of nodes){
    if(!g.groups.some(b=>b.materialIndex===38))continue;
    const p=g.attributes.position,stem=g.boundingBox.min.y<1,n=stem?19:18;
    for(let i=0;i<p.count;i+=n){
      const center=(...ids)=>{
        const b=new T.Box3();
        for(const id of ids)b.expandByPoint(v().fromBufferAttribute(p,i+id));
        return b.getCenter(v());
      };
      if(stem){
        const rings=new Map();
        for(let j=0;j<n;j++){
          const y=Math.round(100*p.getY(i+j));
          if(!rings.has(y))rings.set(y,[]);
          rings.get(y).push(j);
        }
        const trunk=[...rings.entries()].sort(([a],[b])=>a-b).map(([,ids])=>center(...ids));
        trees.push({p:trunk[0],trunk,tips:[trunk[3]]});
      }else{
        // Each limb has three triangular sections with duplicated hard edges.
        forks.push([center(0,3,7),center(1,2,5),center(12,13,14)]);
      }
    }
  }
  for(const [a,b,c] of forks){
    let owner,dist=Infinity;
    for(const tree of trees){
      const d=tree.p.distanceToSquared(a);
      if(d<dist){dist=d;owner=tree;}
    }
    owner.tips.push(c);
    (owner.arms??=[]).push([a,b,c]);
  }
  return trees;
}

export function buildGardens(parent,nodes,assets,clock,low){
  let seed=771041;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const bark=new Batch(),leaf=new Batch(),drift=new Batch(),grass=new Batch(),fall=[];
  const trees=treeForms(nodes);
  function tuft(q,a,r,c,pine){
    const tilt=.21+rand()*1.29;
    const w=v(cos(a)*r,.14,sin(a)*r);
    const h=v(-sin(a)*cos(tilt)*r,sin(tilt)*r*.83,cos(a)*cos(tilt)*r);
    const pt=(i,j)=>q.clone().addScaledVector(w,i).addScaledVector(h,j);
    const u=pine?.003:.503;
    leaf.patch(pt(-1,-1),pt(1,-1),pt(1,1),pt(-1,1),c,u,.003,u+.494,.997);
  }
  for(const [i,tree] of trees.entries()){
    const {p,trunk,tips,arms=[]}=tree;
    const type=[2,1,0,2,1,0,1,0,2,1,0,0,1,0][i%14];
    const pigment=()=>colors[type][Math.floor(5*rand())];
    // The root buttresses stop at grade and share the trunk's centre.
    const widths=[.76,.66,.475,.271];
    for(let k=0;k<3;k++)bark.pole(trunk[k],trunk[k+1],widths[k],widths[k+1],0xbda391,low?8:13);
    for(let k=0;k<9;k++){
      const a=tau*k/9;
      const q=offset(p,a,.73+rand()*.46,.27),e=offset(p,a+.15,1.32+rand()*.9,-.042);
      bark.pole(offset(p,a,.44,1.36+rand()),q,.21,.26,0xa78762,5);
      bark.pole(q,e,.267,.067,0x89796a,5);
    }
    for(const [a,b,c] of arms){
      bark.pole(a,b,.265,.178,0xb0967d,6);
      bark.pole(b,c,.182,.107,0xc8a081,5);
    }
    for(const q of tips){
      for(let j=0;j<(low?4:8);j++){
        const a=j*2.4+rand()*.66,elbow=offset(q,a,.91+rand()*.86,.52+rand()*.94);
        const tip=offset(elbow,a+.34,.78+rand()*1.13,.13+rand()*1.16);
        bark.pole(q,elbow,.127,.062,0xb59b88,5);
        bark.pole(elbow,tip,.073,.015,0xb0967d,4);
        for(let l=0;l<(low?3:6);l++){
          const b=a+2.37*l,m=offset(l%3?tip:elbow,b,rand()*1.08,.85*rand()-.39);
          if(!low&&l%3===1)bark.pole(elbow,m,.031,.007,0x927c4d,3);
          const r=(low?2.07:1.48)*(.69+rand()*.63);
          tuft(m,b,r,pigment(),type===2);
          if(l%2===0)tuft(m,b+1.14,r,pigment(),type===2);
        }
      }
    }
    for(let k=0;k<(low?62:235);k++){
      const a=rand()*tau,r=.85+6.3*rand()**1.38,t=rand()*tau;
      const q=offset(p,a,r,.014+rand()*.019),w=.042+rand()*.088;
      drift.quad(offset(q,t,-w,0),offset(q,t-.96,w*.66,.014),offset(q,t,w,.01),offset(q,t+1.2,w*.79,0),pigment());
    }
    for(let k=0;k<(low?12:40);k++)fall.push(p.x+rand()*11-5.5,rand()*13,p.z+rand()*11-5.5,type);
  }

  // Stratify grass on the actual lawn triangles. The palace paving, stairs
  // and the long covered walk are all excluded from this scattering pass.
  const tri=new T.Triangle();
  for(const {geometry:g} of nodes)for(const {start,count,materialIndex} of g.groups){
    if(materialIndex!==15)continue;
    const pos=g.attributes.position,idx=g.index.array;
    for(let i=start;i<start+count;i+=3){
      tri.setFromAttributeAndIndices(pos,idx[i],idx[i+1],idx[i+2]);
      const n=Math.floor(tri.getArea()*(low?.19:.7)+rand());
      for(let j=0;j<n;j++){
        const a=Math.sqrt(rand()),b=rand(),p=tri.a.clone().multiplyScalar(1-a).addScaledVector(tri.b,a*(1-b)).addScaledVector(tri.c,a*b);
        if(p.x<-73||p.x>56||p.z<-56||p.z>61)continue;
        const shade=sin(.17*p.z+.21*p.x)+sin(.89*p.x)+cos(.47*p.z);
        if(shade<-.61)continue;
        const col=shade>.73?0xb7a356:0x848445;
        for(let t=0;t<(low?3:6);t++){
          const dir=rand()*tau,c=offset(p,dir,.55*rand(),-.018),h=(.11+.29*rand())*(.84+shade*.12);
          const w=.013+.027*rand();
          const tip=offset(c,dir+.56,h*.52,h);
          grass.quad(offset(c,dir-1.57,w,0),offset(c,dir+1.57,w,0),tip,tip,t%2?col:0x847242);
          if(t===2&&rand()>.74){
            for(let k=0;k<4;k++){
              const u=dir+k*1.57;
              grass.quad(tip,offset(tip,u-.7,.047,.031),offset(tip,u,.104,.062),
                offset(tip,u+.7,.047,.057),k%2?0xffbe46:0xf5e9ad);
            }
          }
        }
      }
    }
  }
  const wood=new T.MeshStandardMaterial({map:assets.bark,bumpMap:assets.bark,bumpScale:.043,vertexColors:true,side:T.DoubleSide,roughness:.88});
  const field=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  const crown=foliageMaterial(clock,assets.leaves);
  for(const [batch,mat,name,shadow] of [[bark,wood,'古木',true],[leaf,crown,'丹枫与银杏',true],[grass,field,'秋草',false],[drift,field,'庭下落叶',false]]){
    const m=batch.mesh('皇天城 · '+name,mat);
    m.castShadow=shadow;m.receiveShadow=true;parent.add(m);
  }
  const fg=new T.BufferGeometry();
  fg.setAttribute('position',new T.Float32BufferAttribute(fall.filter((_,i)=>i%4!==3),3));
  fg.setAttribute('kind',new T.Float32BufferAttribute(fall.filter((_,i)=>i%4===3),1));
  const leaves=new T.Points(fg,new T.ShaderMaterial({
    uniforms:{clock},side:T.DoubleSide,transparent:true,depthWrite:false,
    vertexShader:`uniform float clock;attribute float kind;varying float spin,fade;varying vec3 tint;
      void main(){
        vec3 q=position;
        spin=clock*1.8+q.x*14.31+q.z;
        q.y=mod(q.y-clock*(.61+.17*sin(q.x*15.)),13.);
        q.x+=.92*sin(spin*.57)+.57*cos(spin*.19)-.28*(13.-q.y);
        q.z+=.58*sin(spin*.45+q.y);
        vec4 p=modelViewMatrix*vec4(q,1.);
        fade=smoothstep(.35,2.,-p.z)*smoothstep(.1,1.,min(q.y,13.-q.y));
        tint=kind<.5?vec3(.87,.22,.035):kind<1.5?vec3(.99,.72,.14):vec3(.66,.61,.21);
        gl_Position=projectionMatrix*p;
        gl_PointSize=clamp(85./max(.1,-p.z),1.,24.);
      }`,
    fragmentShader:`varying float spin,fade;varying vec3 tint;
      void main(){
        vec2 p=gl_PointCoord-.5;
        float a=cos(spin),b=sin(spin),u=p.x*a+p.y*b,v=-p.x*b+p.y*a;
        float edge=1.-smoothstep(.31,.45,abs(u)+abs(v)*(2.21+.66*sin(spin*1.4))+.038*sin(u*42.));
        gl_FragColor=vec4(tint*(.84+.18*sin(spin*2.)),fade*edge);
      }`
  }));
  leaves.name='皇天城 · 风卷金叶';parent.add(leaves);
  return trees.map(t=>t.p);
}
