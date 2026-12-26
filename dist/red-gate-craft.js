import * as T from './vendor/three.module.js';

export const V=(x,y,z)=>new T.Vector3(x,y,z);
export const TAU=Math.PI*2;
const {sin,cos}=Math;

// Build in metres. Batch the small parts of the bazaars by their finish,
// keeping just the sliding mechanisms in independent local coordinates.
export class Surface {
  constructor(name,material){
    this.name=name; this.material=material;
    this.softNormals=[];this.pos=[];this.colors=[];this.tex=[];this.indices=[];this.color=new T.Color();
  }
  face(a,b,c,d,color,u=1,v=1,offsetU=0,offsetV=0,shade=1){
    const i=this.pos.length/3;
    this.color.set(color);
    const {r,g,b:blue}=this.color;
    this.pos.push(a.x,a.y,a.z,b.x,b.y,b.z,c.x,c.y,c.z,d.x,d.y,d.z);
    this.colors.push(r*shade,g*shade,blue*shade,r*shade,g*shade,blue*shade,r,g,blue,r,g,blue);
    this.tex.push(offsetU,offsetV,offsetU+u,offsetV,offsetU+u,offsetV+v,offsetU,offsetV+v);
    this.indices.push(i,i+1,i+2,i,i+2,i+3);
  }
  box(x,y,z,w,h,d,color,yaw=0,shade=.86){
    const point=(u,v,l)=>V(x+cos(yaw)*u+sin(yaw)*l,y+v,z-sin(yaw)*u+cos(yaw)*l);
    const a=point(-w/2,-h/2,d/2),b=point(w/2,-h/2,d/2),c=point(w/2,-h/2,-d/2),e=point(-w/2,-h/2,-d/2);
    const up=p=>V(p.x,p.y+h,p.z);
    const A=up(a),B=up(b),C=up(c),E=up(e);
    this.face(a,b,B,A,color,w,h,x,z,shade);
    this.face(b,c,C,B,color,d,h,z,x,shade);
    this.face(c,e,E,C,color,w,h,x,z,shade);
    this.face(e,a,A,E,color,d,h,z,x,shade);
    this.face(A,B,C,E,color,w,d,x,z);
    this.face(e,c,b,a,color,w,d,x,z);
  }
  beam(a,b,r,s,color,n=6,caps=false){
    const axis=b.clone().sub(a),length=axis.length();
    axis.normalize();
    const side=axis.clone().cross(Math.abs(axis.y)<.96?V(0,1,0):V(0,0,1)).normalize();
    const up=axis.clone().cross(side);
    const edge=(p,r,t)=>p.clone().addScaledVector(side,r*cos(t)).addScaledVector(up,r*sin(t));
    let p=edge(a,r,0),q=edge(b,s,0);
    for(let i=1;i<=n;i++){
      const t=TAU*i/n,aa=edge(a,r,t),bb=edge(b,s,t);
      this.face(p,aa,bb,q,color,TAU*r/n,length,(i-1)*TAU*r/n,0,.93);
      if(caps)this.face(q,bb,b,b,color);
      p=aa;q=bb;
    }
  }
  surface(x,y,z,profile,n,color,smooth=false){
    let h=0;
    for(let j=1;j<profile.length;j++){
      const [p,r]=profile[j-1],[q,s,paint=color]=profile[j];
      const point=(i,H,R)=>V(x+R*sin(TAU*i/n),y+H,z+R*cos(TAU*i/n));
      const dh=Math.hypot(q-p,r-s);
      if(smooth){
        const slope=i=>{
          const [a,b]=profile[Math.max(0,i-1)],[c,d]=profile[Math.min(profile.length-1,i+1)];
          return (b-d)/(c-a);
        };
        this.softNormals.push([this.pos.length/3,n,slope(j-1),slope(j)]);
      }
      for(let i=0;i<n;i++)this.face(point(i,p,r),point(i+1,p,r),point(i+1,q,s),point(i,q,s),paint,
        TAU*Math.max(r,s)/n,dh,i*TAU*Math.max(r,s)/n,h,.92);
      h+=dh;
    }
  }
  finish(parent,cast=true,receive=true){
    if(!this.pos.length)return;
    const g=new T.BufferGeometry();
    for(const [key,array,n] of [['position',this.pos,3],['color',this.colors,3],['uv',this.tex,2]])g.setAttribute(key,new T.Float32BufferAttribute(array,n));
    g.setIndex(this.indices);g.computeVertexNormals();g.computeBoundingSphere();
    for(const [start,n,lo,hi] of this.softNormals){
      for(let j=0;j<n;j++)for(let k=0;k<4;k++){
        const t=(j+(k===1||k===2?1:0))*TAU/n;
        const normal=V(sin(t),k<=1?lo:hi,cos(t)).normalize();
        g.attributes.normal.setXYZ(start+j*4+k,normal.x,normal.y,normal.z);
      }
    }
    this.pos=this.colors=this.tex=this.indices=null;
    const mesh=new T.Mesh(g,this.material);
    mesh.name='赤沙龙关 · '+this.name;mesh.castShadow=cast;mesh.receiveShadow=receive;
    parent.add(mesh);return mesh;
  }
}

// Preserve standard lighting, distance fog, shadows and renderer tone mapping
// when adding the textile, stone and running water patterns.
function finish(map,options={},fragment='',uniforms={},move=''){
  const m=new T.MeshStandardMaterial({map,vertexColors:true,side:T.DoubleSide,roughness:.88,...options});
  if(!fragment&&!move)return m;
  m.customProgramCacheKey=()=>m.name;
  m.onBeforeCompile=s=>{
    Object.assign(s.uniforms,uniforms);
    const shared='varying vec3 gatePos;uniform float windTime;\n';
    s.vertexShader=shared+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n'+move+'\ngatePos=transformed;');
    s.fragmentShader=shared+Object.keys(uniforms).filter(k=>k!=='windTime').map(k=>'uniform '+(typeof uniforms[k].value==='number'?'float':'sampler2D')+' '+k+';\n').join('')+
      s.fragmentShader.replace('#include <map_fragment>', '').replace('#include <color_fragment>','#include <color_fragment>\n'+fragment)
      .replace('#include <opaque_fragment>',`
        float luma=dot(outgoingLight,vec3(.299,.587,.114));
        outgoingLight=mix(outgoingLight,vec3(luma),.21);
        outgoingLight*=mix(vec3(.78,.923,1.18),vec3(1.,1.,1.),smoothstep(.018,.37,luma));
        #include <opaque_fragment>
      `);
  };
  return m;
}
// Ground contact is computed from the same footprints as movement. It
// remains readable when shadow maps are disabled on mobile devices.
export function contactAtlas(assets,colliders){
  const w=512,h=640,data=new Uint8Array(w*h);
  data.fill(255);
  for(const {geometry} of colliders){
    const {min,max}=geometry.boundingBox;
    if(max.y<.25)continue;
    const spread=Math.min(6,1.5+max.y*.4);
    const startX=Math.max(0,Math.floor((min.x+32-spread)*8));
    const endX=Math.min(w,Math.ceil((max.x+32+spread)*8));
    const startZ=Math.max(0,Math.floor((min.z+38-spread)*8));
    const endZ=Math.min(h,Math.ceil((max.z+38+spread)*8));
    for(let j=startZ;j<endZ;j++)for(let i=startX;i<endX;i++){
      const x=(i+.5)/8-32,z=(j+.5)/8-38;
      const d=Math.hypot(Math.max(0,min.x-x,x-max.x),Math.max(0,min.z-z,z-max.z));
      const darkness=.61*Math.pow(Math.max(0,1-d/spread),3);
      data[j*w+i]*=1-darkness;
    }
  }
  const texture=new T.DataTexture(data,w,h,T.RedFormat);
  texture.magFilter=texture.minFilter=T.LinearFilter;
  texture.needsUpdate=true;assets.occlusion=texture;
  return texture;
}

export function atelier(assets,windTime,low){
  const {rock,grain,timber,slab}=assets;
  const bump=(t,k)=>low?{}:{bumpMap:t,bumpScale:k};
  const material={
    plaster:finish(grain,{...bump(grain,.032)},`
      vec3 chalk=texture2D(map,vMapUv*.27).rgb;
      float grit=texture2D(map,vMapUv*1.88).r;
      float age=texture2D(map,vMapUv.yx*.119).r;
      float wear=smoothstep(.86,1.29,age+grit*.25+dFdx(age));
      diffuseColor.rgb*=(mix(vec3(.5),chalk,1.26)+.29*grit)*(.71+.53*age);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.53,.36,.19),wear);
      diffuseColor.rgb*=.68+.32*smoothstep(-.08,1.65,gatePos.y-grit*.36);
    `),
    stone:finish(slab,{...bump(slab,.08)},`
      vec3 ash=texture2D(map,vMapUv*.19).rgb;
      diffuseColor.rgb*=.19+ash*4.;
    `),
    wood:finish(timber,{...bump(timber,.04)},`
      vec3 fibre=texture2D(map,vMapUv*.48).rgb;
      diffuseColor.rgb*=.25+fibre*7.;
    `),
    bronze:finish(grain,{metalness:.38,roughness:.33},`
      diffuseColor.rgb*=.7+texture2D(map,vMapUv*.84).r*.83;
    `),
    glazed:finish(grain,{roughness:.36,metalness:.095,...bump(grain,.008)},`
      vec2 grid=vMapUv*vec2(6.,8.);
      grid.x+=floor(grid.y)*.5;
      vec2 dist=abs(fract(grid)-.5);
      float joint=smoothstep(.38,.495,max(dist.x,dist.y));
      float flecks=texture2D(map,vMapUv*.53).r;
      float tile=fract(sin(dot(floor(grid),vec2(14.04,24.59)))*2503.);
      float detail=1.-smoothstep(.3,1.,length(fwidth(grid)));
      float ash=texture2D(map,gatePos.xy*.084+gatePos.z*.011).r;
      float patina=smoothstep(.52,.94,ash+.14*tile);
      diffuseColor.rgb*=max(.22,(.52+flecks*.65)+detail*((tile-.5)*.67-.42*joint));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.13,.215,.2),patina*.5);
      diffuseColor.rgb+=detail*step(.967,tile)*vec3(.27,.12,.027);
    `),
    rock:finish(rock,{...bump(rock,.14)},`
      vec3 sampleRock=texture2D(map,vMapUv*vec2(.065,.118)).rgb;
      float h=gatePos.y*.87+sampleRock.x*.56+gatePos.x*.11;
      vec3 fine=texture2D(map,vMapUv*.34).rgb;
      float stratum=smoothstep(.45,.51,sin(h*.44));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.48,.147,.068),.53+.23*stratum);
      diffuseColor.rgb*=.61+.85*fine;
      diffuseColor.rgb*=(.17+sampleRock*vec3(2.6,2.85,3.5))*(.9+.12*cos(h*4.)+.06*sin(h*19.));
    `),
    ground:finish(grain,{...bump(grain,.036)},`
      vec2 at=gatePos.xz;
      float dust=texture2D(map,at*.073).r;
      float dirt=texture2D(map,at*.196+.23).r;
      float fleck=texture2D(map,at*1.3).r;
      float grooves=sin(at.x*9.+sin(at.y*1.3+dirt*2.)+sin(at.x*2.5-at.y*.45));
      vec3 sand=vec3(.67,.381,.164)*(.34+.69*dust+.46*dirt+.38*fleck+.038*grooves);
      vec3 paving=texture2D(pavingMap,at*.129+vec2(.071,.18)).rgb;
      vec3 road=vec3(.53,.39,.28)*(.087+paving*3.72+dirt*.38);
      float wheel=abs(abs(at.x-.68*sin(at.y*.125))-1.23);
      float track=(1.-smoothstep(.02,.15,wheel))*.24;
      float base=abs(at.x)+sin(at.y*.27)*.56;
      float worn=smoothstep(.20,.82,.58*(dust+dirt)+.125*(base-6.)+track);
      vec3 roadTint=mix(road,sand,worn);
      roadTint*=1.-track*worn*.84;
      roadTint*=.62+.38*smoothstep(0.,2.,min(30.-abs(at.x),min(at.y+38.,42.-at.y)));
      float shade=texture2D(occlusionMap,(at+vec2(32.,38.))/vec2(64.,80.)).r;
      float wear=texture2D(pebbles,at*.13).r;
      float mineral=texture2D(pebbles,at*.46).r;
      float edge=abs(base-6.27)*.2;
      float gritMix=smoothstep(.14,.9,wear+dirt*.9-edge);
      vec3 shale=vec3(.67,.42,.21)*(.42*wear+mineral*.85);
      roadTint=mix(roadTint,shale,gritMix*.8);
      roadTint*=.7+.61*mineral;
      diffuseColor.rgb*=roadTint*shade;
    `,{pavingMap:{value:slab},pebbles:{value:rock},occlusionMap:assets.contact}),
    silk:finish(grain,{roughness:.72},`
      vec2 cloth=vMapUv;
      float edge=min(cloth.x,1.-cloth.x);
      float end=min(cloth.y,1.-cloth.y);
      float border=min(edge,end*1.65);
      vec2 repeatDia=abs(fract(cloth*vec2(3.,4.))-.5);
      float diamonds=repeatDia.x+repeatDia.y;
      float pattern=step(.35,diamonds)-step(.46,diamonds)+1.-step(.09,diamonds);
      pattern+=.75*(1.-step(.021,abs(max(repeatDia.x,repeatDia.y)-.182)));
      pattern*=1.-smoothstep(.071,.283,length(fwidth(cloth*vec2(3.,4.))));
      float hem=1.-smoothstep(.032,.046,border)+step(.061,border)-step(.078,border);
      vec3 deep=vec3(.029,.089,.095);
      vec3 thread=vec3(.96,.58,.18);
      diffuseColor.rgb=mix(diffuseColor.rgb,deep,.74*(1.-step(.09,border)));
      diffuseColor.rgb=mix(diffuseColor.rgb,thread,max(.72*hem,.28*pattern));
      diffuseColor.rgb*=.46+.83*texture2D(map,cloth*1.5).r;
    `,{windTime},`
      float hem=1.-uv.y;
      transformed.x+=.15*sin(position.z*1.9+position.x+windTime*2.4)*hem;
      transformed.z+=.23*sin(windTime*1.84+position.y*1.73+position.x*.85)*hem;
    `),
    shade:finish(grain,{},`
      float strand=abs(fract(vMapUv.x*12.)-.5);
      float trim=step(.456,strand)+.48*step(.352,strand);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.93,.52,.19),trim*.37);
      diffuseColor.rgb*=.52+.76*texture2D(map,vMapUv*1.4).r;
    `,{windTime},`
      transformed.y+=.094*sin(windTime*2.+position.x*2.+position.z*1.4)*sin(uv.x*3.14159);
    `),
    fronds:finish(grain,{},`
      float teeth=sin(vMapUv.x*243.+abs(vMapUv.y-.5)*13.);
      if(teeth<-.773&&abs(vMapUv.y-.5)>.052)discard;
      diffuseColor.rgb*=(.43+.86*texture2D(map,vMapUv).r)*(.65+.59*vMapUv.x);
    `,{windTime},`
      transformed.y+=.18*sin(position.x*1.5+windTime*1.5)*uv.x;
    `),
    water:finish(grain,{roughness:.42,metalness:.075},`
      float front=mix(-36.,44.,charge)-gatePos.z+.29*sin(gatePos.x*7.5+windTime*3.);
      if(front<0.&&gatePos.y<.05)discard;
      float n=texture2D(map,vMapUv*vec2(.51,.24)+windTime*vec2(.048,-.17)).r;
      float swell=texture2D(map,vMapUv*vec2(.42,.72)-windTime*vec2(.081,.24)).r;
      float current=texture2D(map,vMapUv*vec2(2.4,.51)-vec2(.07,-1.25)*windTime).r;
      float falls=smoothstep(.079,.31,gatePos.y);
      float eddy=texture2D(map,vMapUv*vec2(.38,2.23)-vec2(.079,-.34)*windTime).r;
      float fleck=texture2D(map,vMapUv*vec2(2.6,.16)+vec2(.029,1.)*windTime).r;
      float grain=.33*(n+swell+eddy);
      float streaks=.43*current+.36*fleck+.21*grain;
      float foam=(1.-falls)*(1.-smoothstep(1.,2.,abs(gatePos.z+33.55)+n+.28*eddy));
      diffuseColor.rgb*=.18+.62*n+.46*swell;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.13,.28,.24),.61);
      diffuseColor.rgb+=vec3(.58,.84,.9)*smoothstep(.61,.93,grain+.27*fwidth(eddy));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.82,.88,.88),falls*smoothstep(.33,.76,streaks)+foam*.78);
      diffuseColor.rgb+=vec3(.78,.89,.91)*smoothstep(.68,.87,eddy+foam*.19);
      vec3 toEye=normalize(cameraPosition-gatePos);
      float glint=pow(1.-abs(toEye.y),4.);
      diffuseColor.rgb+=vec3(.31,.47,.66)*glint*(1.-falls)*(.46+.68*sin(current*8.+gatePos.z*4.+n*6.+swell*4.));
      diffuseColor.rgb+=vec3(.87,.95,.99)*smoothstep(.76,.86,streaks+foam*.05);
      diffuseColor.rgb+=vec3(.65,.67,.67)*(1.-smoothstep(.05,.82,abs(front)))*current;
      diffuseColor.rgb*=.69+.38*smoothstep(.05,.66,abs(2.17-abs(gatePos.x+18.39)));
    `,{windTime,charge:assets.charge})
  };
  const layers={};
  for(const [key,m] of Object.entries(material)){
    m.name='redgate-'+key;
    layers[key]=new Surface(key,m);
  }
  return layers;
}
