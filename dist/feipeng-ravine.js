import * as T from './vendor/three.module.js';
import {Batch,frame} from './snow-city-craft.js';

const V=(x,y,z)=>new T.Vector3(x,y,z);
const {sin,cos,PI}=Math;
const faces=new Set([24,26,28,31,36]);
const portals=/^Box212(36|41|45|47|48|51|56|58)$/;
const stone=0xb4c2c8,brass=0xd19a52,iron=0x514743,gilt=0xebc47c;

// The two side halls are caves, even at their highest points. Bake the reach
// of their sconces into a single attribute instead of adding 28 point lights.
// Long faces get intermediate samples, but the playable planes never move.
function cavern(nodes,lights,low){
  const points=[],heat=[],normals=[],normal=V();
  let seed=0x74e91;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  function point(p){
    points.push(p.x,p.y,p.z);
    normals.push(normal.x,normal.y,normal.z);
    let glow=0;
    for(const lamp of lights){
      const d=p.distanceToSquared(lamp);
      if(d<196)glow+=Math.max(0,1/(1+d*.133)-.037);
    }
    heat.push(glow);
  }
  const limit=low?49:16;
  function face(a,b,c){
    const x=a.distanceToSquared(b),y=b.distanceToSquared(c),z=c.distanceToSquared(a);
    if(Math.max(x,y,z)>limit){
      if(y>x&&y>=z){const m=b.clone().lerp(c,.5);face(b,m,a);face(m,c,a);}
      else if(z>x){const m=c.clone().lerp(a,.5);face(c,m,b);face(m,a,b);}
      else{const m=a.clone().lerp(b,.5);face(a,m,c);face(m,b,c);}
    }else{point(a);point(b);point(c);}
  }
  function fragment(a,b,c){
    T.Triangle.getNormal(a,b,c,normal);
    point(a);point(b);point(c);
  }
  // Split bedding protruding from the vault. The underside is skewed in
  // the direction of the grain. Keep the player-height walls unobstructed.
  function outcrop(p,width,depth,height){
    const n=low?5:7,rim=[],foot=[];
    const turn=.31+rand()*.32,shift=.13+rand()*.31;
    for(let i=0;i<n;i++){
      const a=(i+rand()*.37)*PI*2/n;
      const x=width*cos(a)*(.72+rand()*.32),z=depth*sin(a);
      const u=x*cos(turn)+z*sin(turn),v=z*cos(turn)-x*sin(turn);
      const scale=.61+rand()*.29;
      rim.push(V(p.x+u,p.y+.08,p.z+v));
      foot.push(V(p.x+u*scale+shift,p.y-height*(.65+rand()*.33)+x*.058,p.z+v*scale));
    }
    const tip=V(p.x+shift,p.y-height,p.z);
    for(let i=0;i<n;i++){
      const j=(i+1)%n;
      fragment(rim[i],rim[j],foot[i]);
      fragment(foot[i],rim[j],foot[j]);
      fragment(foot[i],foot[j],tip);
    }
  }
  for(const m of nodes){
    if(!/^(Box15|Object05|Cylinder02|Box44|Object29|Object79|Box21321)$/.test(m.name))continue;
    const g=m.geometry;
    const read=i=>V().fromBufferAttribute(g.attributes.position,g.index?g.index.getX(i):i);
    for(const {start,count,materialIndex:id} of g.groups){
      if(!faces.has(id)&&!(m.name==='Box21321'&&id===10))continue;
      for(let i=start;i<start+count;i+=3){
        const a=read(i),b=read(i+1),c=read(i+2);
        T.Triangle.getNormal(a,b,c,normal);
        if(normal.lengthSq()>.1)face(a,b,c);
        if(normal.y<-.99&&id===24&&a.z>-36&&a.y>-4.15){
          const amount=Math.floor(new T.Triangle(a,b,c).getArea()/(low?133:65)+rand());
          for(let k=0;k<amount;k++){
            const u=Math.sqrt(rand()),v=rand()*u;
            const center=a.clone().multiplyScalar(1-u).addScaledVector(b,u-v).addScaledVector(c,v);
            const width=1+rand()*2.7,height=.47+rand()*.93;
            outcrop(center,width,width*(.35+rand()*.31),height);
            if(!low)outcrop(center.add(V(.3,0,.61)),width*.65,width*.26,height*1.36);
          }
        }
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  g.setAttribute('heat',new T.Float32BufferAttribute(heat,1));
  g.computeBoundingBox();
  return g;
}

function stoneSurface(assets,clock,low){
  const mat=new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.83});
  mat.userData.skipLamp=true;
  if(low)mat.defines.FP_SPARSE=1;
  mat.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{
      fpCliff:{value:assets.schist},fpShale:{value:assets.shale},
      fpPath:{value:assets.paving},fpGrit:{value:assets.grain},fpTime:clock
    });
    const vary='varying vec3 fpSite; varying float fpHeat;\n';
    s.vertexShader=vary+'attribute float heat;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nfpSite=position;fpHeat=heat;');
    s.fragmentShader=vary+'uniform sampler2D fpCliff,fpShale,fpPath,fpGrit;uniform float fpTime;\n'+s.fragmentShader
      .replace('#include <normal_fragment_begin>',/* glsl */`
        #include <normal_fragment_begin>
        vec3 fp=fpSite;
        vec3 nRock=inverseTransformDirection(normal,viewMatrix);
        vec3 wRock=pow(abs(nRock),vec3(4.));
        wRock/=max(dot(wRock,vec3(1.)),.001);
        vec3 qRock=fp*vec3(.074,.092,.074);
        qRock.y+=.09*sin(.18*fp.x+.105*fp.z)+.018*sin(fp.z*.77+fp.x*.41);
        qRock.xz+=.018*sin(fp.y*.61+fp.zx*.48);
        vec3 stoneFace=texture2D(fpCliff,qRock.zy).rgb*wRock.x
          + texture2D(fpCliff,qRock.xz).rgb*wRock.y
          + texture2D(fpCliff,qRock.xy).rgb*wRock.z;
        vec2 planeRock=abs(nRock.y)>.7?fp.xz:vec2(abs(nRock.x)>.7?fp.z:fp.x,fp.y);
        vec3 bedding=texture2D(fpShale,planeRock*.138+.027*sin(planeRock.yx*.68)).rgb;
        float gritRock=texture2D(fpGrit,planeRock*.43).r;
        float footway=smoothstep(.7,.94,nRock.y);
        float stream=1.-smoothstep(-22.34,-21.76,fp.y);
        float damp=1.-smoothstep(-22.2,-19.6,fp.y-bedding.g*2.);
        float roof=1.-smoothstep(-.98,-.55,nRock.y);
        vec3 flagstone=texture2D(fpPath,fp.xz*.112).rgb;
        vec3 slateFace=mix(stoneFace*(.75+.45*gritRock),bedding,.32);
        vec3 rockColor=mix(slateFace,flagstone,footway*(.86-.65*stream));
        rockColor*=mix(vec3(.77,.86,.96),vec3(.34,.47,.55),damp);
        rockColor*=1.-.46*roof;
        float wetHeight=rockColor.g*.068+gritRock*.009;
        #ifndef FP_SPARSE
          vec2 ripples=fp.xz*vec2(.095,.15);
          float rippleA=texture2D(fpGrit,ripples+vec2(.017,-.035)*fpTime).g;
          float rippleB=texture2D(fpGrit,ripples.yx*1.46+vec2(.03,.016)*fpTime).g;
          float wave=rippleA*rippleB;
          wetHeight+=stream*wave*.036;
          rockColor+=vec3(.034,.19,.21)*smoothstep(.035,.59,wave)*stream;
        #endif
        diffuseColor.rgb=rockColor;
        roughnessFactor=mix(.86,.30,damp);
        float warmth=fpHeat*(.95+.048*sin(fpTime*8.+fp.x)+.024*sin(fpTime*15.));
        totalEmissiveRadiance+=rockColor*(vec3(.095,.155,.22)+vec3(4.2,1.51,.29)*warmth);
        totalEmissiveRadiance+=vec3(.008,.077,.11)*stream;
      `)
      .replace('#include <normal_fragment_maps>',/* glsl */`
        #ifndef FP_SPARSE
          vec3 fpDx=dFdx(-vViewPosition),fpDy=dFdy(-vViewPosition);
          vec3 fpR=cross(fpDy,normal),fpS=cross(normal,fpDx);
          float fpDet=dot(fpDx,fpR);
          normal=normalize(max(abs(fpDet),1e-8)*normal-sign(fpDet)*(dFdx(wetHeight)*fpR+dFdy(wetHeight)*fpS));
        #endif
      `)
      .replace('#include <opaque_fragment>',/* glsl */`
        // A thin layer hugging the channel; integrate only the end of
        // the sightline in the mist so the near field stays readable.
        float haze=1.-smoothstep(-22.5,-17.7,fp.y);
        float drift=texture2D(fpGrit,fp.xz*.022+vec2(.006,-.009)*fpTime).r;
        float spread=smoothstep(3.,39.,length(vViewPosition));
        outgoingLight=mix(outgoingLight,vec3(.096,.247,.297),haze*spread*(.17+drift*.22));
        #include <opaque_fragment>
      `);
  };
  return mat;
}

// Solid bodies, rolled lips and wall plates share one bronze draw. Locate
// each socket by the centroid at the contact mesh's rim (four orientations).
function sconce(g,metal,fire,lights,low){
  const {min,max}=g.boundingBox;
  const p=g.attributes.position,base=V();
  let count=0;
  for(let i=0;i<p.count;i++)if(p.getY(i)>max.y-.2){
    base.x+=p.getX(i);base.z+=p.getZ(i);count++;
  }
  if(!count)return;
  base.multiplyScalar(1/count);base.y=max.y;
  const alongX=max.x-min.x>max.z-min.z;
  const yaw=alongX?(base.x>(min.x+max.x)/2?PI/2:-PI/2):(base.z>(min.z+max.z)/2?0:PI);
  brazier(base,yaw,metal,fire,lights,low);
}

function brazier(base,yaw,metal,fire,lights,low){
  const at=frame(base.x,base.y,base.z,yaw);
  metal.box(at,0,-1.18,-1.24,.56,1.17,.19,iron);
  metal.pole(at(0,-.9,-1.2),at(0,-.38,0),.12,.09,brass);
  metal.pole(at(0,-.5,0),at(0,0,0),.14,.4,0x94562a,low?6:10);
  metal.pole(at(0,-.095,0),at(0,.018,0),.41,.42,gilt,low?6:10);
  if(!low)for(let i=0;i<5;i++){
    const a=PI*2*i/5;
    metal.pole(at(.29*cos(a),-.21,.29*sin(a)),at(.44*cos(a),.18,.44*sin(a)),.067,.004,brass,4);
  }
  for(const angle of [yaw,yaw+PI/2]){
    const plane=frame(base.x,base.y,base.z,angle);
    fire.quad(plane(-.62,-.09,0),plane(.62,-.09,0),plane(.62,1.58,0),plane(-.62,1.58,0));
  }
  lights.push(at(0,.4,0));
}

function flame(clock){
  return new T.ShaderMaterial({
    side:T.DoubleSide,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    forceSinglePass:true,uniforms:{time:clock},
    vertexShader:`varying vec2 coord;varying float phase;
      void main(){coord=uv;phase=floor(position.y+1.-uv.y*1.67)*2.36;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 coord;varying float phase;uniform float time;
      void main(){
        float t=time*6.+phase;
        float h=coord.y*(1.12+.09*sin(1.37*t));
        float x=coord.x-.5+.092*h*sin(h*9.-t)+.035*sin(h*16.-t*1.7);
        float v=length(vec2(x*2.9,(h-.3)*1.51))+.39*h;
        float alpha=(1.-smoothstep(.12,.99,v))*smoothstep(0.,.12,h);
        vec3 c=mix(vec3(1.,.21,.024),vec3(1.,.93,.43),1.-smoothstep(.15,.62,v));
        gl_FragColor=vec4(c,alpha);
      }`
  });
}

// The four stone borders leave three open flights to the audience hall.
// Extract their top edges at both changes of pitch, ordered left to right.
function stairs(g,slabs,metal){
  const {position}=g.attributes;
  const rows=[[],[],[]];
  for(let i=0;i<position.count;i++){
    const p=V().fromBufferAttribute(position,i);
    const row=p.z<-76?2:p.z<-64?1:0;
    if(p.y<[-20.1,-13.62,-5.94][row])continue;
    const found=rows[row].find(v=>Math.abs(v.x-p.x)<.25);
    if(!found)rows[row].push(p);
    else if(found.y<p.y)found.copy(p);
  }
  for(const line of rows)line.sort((a,b)=>a.x-b.x);
  for(let i=1;i<rows.length;i++){
    for(let j=1;j<7;j+=2){
      flight(rows[i-1][j],rows[i-1][j+1],rows[i][j],rows[i][j+1],slabs,metal);
    }
  }
}

// The side passages used to show a separate set of decorative meshes.
// Derive both edges of every flight from the four walkable corners so a
// turn, a tapered landing or a partly submerged step cannot leave a hole.
function galleryStairs(g,slabs,metal){
  const points=Array.from({length:g.attributes.position.count},(_,i)=>
    V().fromBufferAttribute(g.attributes.position,i)).sort((a,b)=>a.y-b.y);
  const a=points[0],d=points.at(-1);
  const b=points.filter(p=>p.y<a.y+.24).sort((p,q)=>a.distanceToSquared(q)-a.distanceToSquared(p))[0];
  const c=points.filter(p=>p.y>d.y-.24).sort((p,q)=>d.distanceToSquared(q)-d.distanceToSquared(p))[0];
  const [hiL,hiR]=a.distanceToSquared(c)<a.distanceToSquared(d)?[c,d]:[d,c];
  flight(a,b,hiL,hiR,slabs,metal);
}
function flight(a,b,hiL,hiR,slabs,metal){
  const steps=Math.round((hiL.y+hiR.y-a.y-b.y)/.488);
  const edge=(l,h,u)=>l.clone().lerp(h,u);
  const raised=(v,dy)=>v.clone().add(V(0,dy,0));
  const pair=u=>[edge(a,hiL,u),edge(b,hiR,u)];
  let [l,r]=pair(0);
  const width=l.distanceTo(r);
  for(let i=0;i<steps;i++){
    const [topL,topR]=pair((i+1)/steps);
    const [yL,yR]=pair((i+.54)/steps);
    const L=V(l.x,yL.y,l.z),R=V(r.x,yR.y,r.z);
    const U=V(topL.x,L.y,topL.z),W=V(topR.x,R.y,topR.z);
    slabs.quad(raised(l,-.018),raised(r,-.018),R,L,0x8999a3,width/4,.06);
    slabs.patch(L,R,W,U,i%2?0xabb7c2:0xc3cbd6,0,i*.12,width/4,(i+1)*.12);
    slabs.quad(L,U,raised(U,-.34),raised(L,-.34),0x819199,1,.07);
    slabs.quad(R,W,raised(W,-.34),raised(R,-.34),0x819199,1,.07);
    if(i%4===0){
      const v=raised(L,.009),w=raised(R,.009);
      metal.quad(v,w,edge(w,W,.14),edge(v,U,.14),brass);
    }
    l=U;r=W;
  }
  slabs.quad(l,r,raised(hiR,.018),raised(hiL,.018),0x879ca5,width/4,.07);
  for(const [u,v] of [[a,hiL],[b,hiR]]){
    slabs.pole(raised(u,.025),raised(v,.025),.17,.17,0xabb6c5,6);
    metal.pole(raised(u,.174),raised(v,.174),.024,.024,brass,4);
  }
}

// Incised fan of feathers, mirrored across a gilt central quill.
function wings(m,p,y,z,span){
  for(const side of [-1,1]){
    for(let j=0;j<4;j++){
      const x=side*span*(1-.147*j),rise=span*(.28-.113*j);
      const start=side*span*(.024+j*.015),bottom=y-span*j*.043;
      m.quad(p(start,bottom,z),p(x*.7,y+rise*.6,z),p(x,y+rise,z),
        p(x*.62,y+rise*.62-span*.072,z),j%2?brass:gilt);
    }
  }
  m.quad(p(-span*.06,y,z),p(0,y-span*.24,z),p(span*.06,y,z),p(0,y+span*.095,z),gilt);
}

function portal(box,slabs,metal,timber){
  const mid=box.getCenter(V()),size=box.getSize(V());
  const p=frame(mid.x,box.min.y,mid.z,PI/2),w=size.z,h=size.y,d=size.x;
  for(const s of [-1,1]){
    const x=s*(w/2-.25);
    slabs.box(p,x,0,0,.5,h-.48,d,stone,3.9);
    slabs.box(p,x,-.06,0,.66,.77,d+.32,0x899ca7,3);
    for(const y of [.69,h-1.07,h-.62])metal.box(p,x,y,0,.59,.11,d+.14,brass);
    for(const f of [-1,1]){
      const z=f*(d/2+.025);
      metal.box(p,x,.8,z,.089,h-1.76,.055,iron);
      metal.box(p,x,h-1.08,z,.45,.47,.087,0x766148);
      metal.pole(p(x,h-.846,z),p(x,h-.846,z+f*.113),.18,.087,gilt,8);
    }
  }
  slabs.box(p,0,h-.5,0,w+.59,.33,d+.22,stone,5);
  timber.box(p,0,h-.2,0,w+.93,.31,d+.43,0x926450,3.8);
  metal.box(p,0,h-.26,0,w+.98,.082,d+.46,brass);
  for(const f of [-1,1]){
    timber.box(p,0,h-.59,f*(d/2+.2),2.4,.57,.16,0x633f33,2.8);
    wings(metal,p,h-.315,f*(d/2+.29),.94);
  }
}

function screen(box,slabs,metal,timber){
  const mid=box.getCenter(V()),size=box.getSize(V());
  const p=frame(mid.x,box.min.y,box.min.z,PI),w=size.x,h=size.y,bay=w/4;
  // A recessed four-bay grate with a separate gilded feather above each leaf.
  slabs.box(p,0,0,-1.4,w,h,.34,0x323c48,5);
  for(let j=0;j<4;j++){
    const x=(j-1.5)*bay;
    timber.box(p,x,0,-.87,bay-.2,h,.46,0x7a5144,4);
    for(let i=-3;i<=3;i++){
      const u=x+i*bay/8;
      timber.box(p,u,.3,-.48,.18,h-.59,.42,0xb88562,3);
      for(let k=1;k<6;k++)if(k!==3)metal.box(p,u,k*h/6,-.22,.28,.18,.15,brass);
    }
    timber.box(p,x,h*.49,-.21,bay*.68,1.53,.32,0x644132,4);
    for(const y of [h*.49,h*.49+1.45])metal.box(p,x,y,-.047,bay*.71,.083,.096,brass);
    wings(metal,p,h*.49+.722,.02,bay*.293);
  }
  for(let j=-2;j<=2;j++){
    const x=j*(w-.54)/4;
    timber.box(p,x,0,-.58,.55,h,1.16,0x986444,4);
    for(const y of [.46,4.22,6.52,h-.77])metal.box(p,x,y,-.535,.61,.18,1.16,brass);
  }
  for(let j=0;j<=6;j++){
    const y=(h-.36)*j/6;
    if(j===3)continue;
    timber.box(p,0,y,-.19,w,.36,.36,0x895e49,3.7);
  }
}

export function buildFeipengRavine(parent,nodes,assets,clock,low){
  const lights=[],slabs=new Batch(),metal=new Batch(),timber=new Batch(),fire=new Batch();
  for(const m of nodes){
    const g=m.geometry;
    if(!g.boundingBox)g.computeBoundingBox();
    if(g.groups.some(group=>group.materialIndex===73))sconce(g,metal,fire,lights,low);
    else if(portals.test(m.name))portal(g.boundingBox,slabs,metal,timber);
    else if(m.name==='Box07'||m.name==='Box21274')screen(g.boundingBox,slabs,metal,timber);
    else if(m.name==='Box21321')stairs(g,slabs,metal);
    else if(/^visi(1[45789]|2[015-9]|3[01289]|40)$/.test(m.name))galleryStairs(g,slabs,metal);
  }
  for(const d of [-1,1])for(const [y,z] of [[-15.2,-60.6],[-10.4,-69.7],[-6.1,-77.6]]){
    brazier(V(10+d*10.7,y,z),-d*PI/2,metal,fire,lights,low);
  }
  const cave=cavern(nodes,lights,low);
  if(cave.attributes.position.count){
    const mesh=new T.Mesh(cave,stoneSurface(assets,clock,low));
    mesh.name='伏龙涧 · 断层与暗河';
    mesh.receiveShadow=true;
    parent.add(mesh);
  }
  const surface=(map,props={})=>new T.MeshStandardMaterial({
    map,side:T.DoubleSide,vertexColors:true,roughness:.8,...props
  });
  for(const [batch,name,material] of [
    [slabs,'青岩阶道',surface(assets.slate,{bumpMap:low?null:assets.slate,bumpScale:.065})],
    [metal,'鎏金翼纹与灯盏',surface(null,{roughness:.39,metalness:.43})],
    [timber,'侧厅乌木栅',surface(assets.wood)],
    [fire,'长明火',flame(clock)]
  ]){
    if(!batch.index.length)continue;
    const mesh=batch.mesh('伏龙涧 · '+name,material);
    mesh.receiveShadow=batch!==fire;
    parent.add(mesh);
  }
  return lights;
}
