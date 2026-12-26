import * as T from './vendor/three.module.js';
import {Batch,frame} from './snow-city-craft.js';

const {sin,cos,PI}=Math,TAU=PI*2;
const half=PI/18;
const steel=0x56616a,black=0x2e333a,blue=0x465961,red=0xa6422b;
const bronze=0xb16b34,gold=0xe6aa5f,ash=0xa9abb1,verdigris=0x59847e;
const sides=[-1,1];

// The backs of the lintels and rails would face sealed masonry. Keep the
// exposed returns on deep sections, and lay the thin straps flush.
class Trim extends Batch{
  box(p,x,y,z,w,h,d,color,scale=1){
    const l=x-w*.5,r=x+w*.5,f=z+d*.5,b=z-d*.5,t=y+h;
    this.quad(p(l,y,f),p(r,y,f),p(r,t,f),p(l,t,f),color,w/scale,h/scale);
    if(d<.25)return;
    if(w<5){
      this.quad(p(l,y,b),p(l,y,f),p(l,t,f),p(l,t,b),color,d/scale,h/scale);
      this.quad(p(r,y,f),p(r,y,b),p(r,t,b),p(r,t,f),color,d/scale,h/scale);
    }
    if(h<3){
      this.quad(p(l,t,f),p(r,t,f),p(r,t,b),p(l,t,b),color,w/scale,d/scale);
      this.quad(p(l,y,b),p(r,y,b),p(r,y,f),p(l,y,f),color,w/scale,d/scale);
    }
  }
  stud(p,x,y,z,r,c){
    const a=p(x-r,y,z),b=p(x,y-r,z),d=p(x+r,y,z),e=p(x,y+r,z);
    const f=p(x,y-r*.33,z+r*.69),g=p(x,y+r*.33,z+r*.69);
    this.quad(a,b,f,g,c);this.quad(b,d,g,f,c);this.quad(a,g,d,e,c);
  }
}

// All the bays face the centre. Use the same tangential plane for the
// weathering on their dressed stone, cast iron bosses and timber framing.
function finish(type,assets,low){
  const mask=type==='mask',metal=type==='iron',stone=type==='brick';
  const m=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,
    map:metal?assets.grain:assets[type],roughness:(metal||mask)?.52:.79,metalness:(metal||mask)?.24:0});
  m.customProgramCacheKey=()=>'iron-bay-'+type+(low?'-lite':'');
  m.onBeforeCompile=s=>{
    const decl='varying vec3 baySurface;\n';
    s.uniforms.wallGrain={value:assets.grain};
    s.vertexShader=decl+'attribute float sector;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float a=sector*.34906585;
      vec2 xz=position.xz-vec2(.003,-.04);
      baySurface=vec3(dot(xz,vec2(cos(a),-sin(a))),position.y,sector);
    `);
    s.fragmentShader=decl+'uniform sampler2D wallGrain;\n'+s.fragmentShader
      .replace('#include <map_fragment>',`
        float bay=baySurface.z;
        float x=abs(baySurface.x);
        float y=baySurface.y;
        vec2 uvWall=vec2(baySurface.x+13.*bay,y);
        float runoff=texture2D(wallGrain,uvWall*vec2(.179,.037)).r;
        float grain=texture2D(wallGrain,uvWall*.73).g;
        float uneven=.37*runoff+.63*grain;
        float oxide=smoothstep(.22,.51,uneven);
        float ember=0.;
        ${metal?`
          float wear=oxide;
          diffuseColor.rgb*=.32+1.55*uneven;
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.024,.078,.076),.49*(1.-wear));
          float emboss=.024*grain;
        `:mask?`
          vec3 sealColor=texture2D(map,vMapUv).rgb;
          diffuseColor.rgb=sealColor*(1.01+.72*oxide);
          float emboss=.084*sealColor.r+.009*grain;
          ember=smoothstep(.31,.62,sealColor.r-1.54*sealColor.g);
        `:`
          vec3 albedo=texture2D(map,vMapUv).rgb;
          ${stone?`
            // Desaturate the old moss in the shade; the lower courses are
            // blackened with smoke, the higher ones pick up the moonlight.
            albedo=mix(albedo,vec3(dot(albedo,vec3(.45,.39,.16))),.91);
            albedo*=vec3(.94,1.,1.13)*(.58+.86*runoff+.74*grain);
            albedo*=.56+.44*smoothstep(1.,13.,y+runoff*3.);
          `: 'albedo*=.68+.95*uneven;'}
          diffuseColor.rgb*=albedo;
          float emboss=.108*albedo.r+.021*grain;
        `}
        float keystone=max(abs(y-6.4)-3.,0.);
        vec2 d=vec2(max(x-2.8,0.),keystone);
        float chamber=mod(floor(bay+.5)+18.,18.);
        float burn=1.-.88*mod(chamber,2.);
        if(mod(chamber,4.)>1.5&&chamber!=14.)burn*=.37;
        float fire=burn/(1.+dot(d,d)*.31);
        float lava=1.-smoothstep(-4.,11.,y+runoff);
        float gallery=max(0.,1.-abs(y-49.8)*.19)+max(0.,1.-abs(y-71.)*.16);
        float bounce=1.22*fire+1.37*lava+gallery*.116;
        float ambient=.61+.39*smoothstep(.42,1.85,6.95-x);
        float recess=1.-smoothstep(.0,3.4,min(abs(y-13.48),abs(y-24.81)));
        ambient*=1.-.32*recess;
        float flue=1.-smoothstep(.0,5.,x+.69*grain);
        ambient*=1.-.43*flue*(1.-smoothstep(.0,7.2,abs(y-10.62+runoff)));
        diffuseColor.rgb*=ambient;
      `)
      .replace('#include <normal_fragment_maps>',low?'':`
        vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
        vec3 a=cross(dy,normal),b=cross(normal,dx);
        float det=dot(a,dx);
        normal=normalize(max(abs(det),1.e-8)*normal-sign(det)*(a*dFdx(emboss)+b*dFdy(emboss)));
        roughnessFactor=clamp(roughnessFactor+.39*(.31-uneven),.35,.9);
      `)
      .replace('#include <opaque_fragment>',`
        float cool=smoothstep(25.,70.,y);
        outgoingLight*=mix(vec3(.94,.98,1.),vec3(.67,.91,1.23),cool);
        outgoingLight+=(diffuseColor.rgb+vec3(.024))*vec3(.93,.214,.059)*bounce;
        outgoingLight+=vec3(.073,.16,.23)*diffuseColor.rgb*(.29+1.36*cool);
        outgoingLight+=vec3(1.38,.27,.026)*ember;
        ${metal?`
          float f=1.-clamp(dot(normalize(vViewPosition),normal),0.,1.);
          outgoingLight+=f*f*f*mix(vec3(.19,.061,.018),vec3(.063,.112,.16),smoothstep(5.,28.,y));
        `:''}
        #include <opaque_fragment>
      `);
  };
  return m;
}

// Recessed furnace beds and backlit cell windows share a single draw.
// The moving coals stay behind the real grilles and never cross the camera.
function firelight(assets,clock){
  const m=new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true,map:assets.grain});
  m.onBeforeCompile=s=>{
    s.uniforms.kilnTime=clock;
    s.fragmentShader='uniform float kilnTime;\n'+s.fragmentShader.replace('#include <map_fragment>',`
      vec2 st=vMapUv;
      bool windowCell=st.x>1.5;
      if(windowCell)st.x-=2.;
      float bed=step(.9,vColor.r);
      float t=kilnTime*.12*bed;
      float openCell=step(vColor.r+.005,vColor.b);
      float intensity=.29+.71*smoothstep(.011,.22,vColor.g);
      float a=texture2D(map,st*vec2(1.36,.71)-vec2(0.,t)).r;
      float b=texture2D(map,st*vec2(3.82,1.67)+vec2(a*.12,-t*.76)).g;
      float heat=.65*a+.35*b;
      vec2 q=abs(st-.5)*2.;
      float edge=1.-smoothstep(.58,1.04,max(q.x,q.y));
      float hot=smoothstep(.13,.79,heat+.7*(.61-st.y));
      vec3 c=mix(vec3(.145,.023,.007),vec3(2.14,.758,.153),hot);
      c+=vec3(.96,.58,.17)*smoothstep(.82,.99,hot);
      c*=intensity*(.73+.27*edge);
      float ash=smoothstep(.08,.57,heat+st.y*.35);
      c*=mix(.48,1.,ash);
      vec3 lamp=diffuseColor.rgb*(.94+heat*1.59);
      float smelt=1.-smoothstep(.0,.53,st.y);
      lamp+=vec3(.23,.051,.013)*(1.-openCell)*smelt*ash;
      lamp*=.65+.35*smoothstep(.11,.53,heat);
      if(windowCell){
        // Mip-safe wooden lattice in each gallery window.
        vec2 aa=min(fwidth(st),vec2(.055));
        vec2 line=abs(fract(st*vec2(4.,3.)+.5)-.5)/vec2(4.,3.);
        vec2 pane=smoothstep(vec2(.012),vec2(.023)+aa,line);
        lamp*=.067+.933*pane.x*pane.y;
      }
      diffuseColor.rgb=mix(lamp,c,bed)*(.18+.82*edge);
    `);
  };
  return m;
}

// An arched aperture, with individual voussoirs, an inset iron grate and
// actual depth between the grate and the hot chamber beyond.
function portal(b,p,base,rise,r,color,small){
  const {brick,iron,light,low}=b;
  const crown=base+rise;
  const n=low?8:14;
  const pt=(a,s,d)=>p(s*cos(a),crown+s*sin(a),d);
  const lit=(color>>>16)===255;
  const back=(x,y)=>p(x,y,-.62);
  light.patch(back(-r,base),back(r,base),back(r,crown),back(-r,crown),color,0,0,1,rise/(rise+r));
  const tile=small?.39:.67;
  for(let i=0;i<n;i++){
    const a=i*PI/n,e=a+PI/n,c=i===n/2?gold:i%3?ash:0x838992;
    const l=pt(a,r,-.62),u=pt(e,r,-.62);
    light.quad(l,u,back(r*cos(e),crown),back(r*cos(a),crown),color);
    const coords=light.uv;
    for(let j=0;j<4;j++){
      const t=j===0||j===3?a:e;
      coords[coords.length-8+2*j]=.5+cos(t)*.5;
      coords[coords.length-7+2*j]=(rise+(j<2?r*sin(t):0))/(rise+r);
    }
    const w=r+tile,d=.026-(i%3)*.014;
    brick.quad(pt(a,r,d),pt(a,w,d),pt(e-.005,w,d),pt(e-.005,r,d),c,.14,.14);
    brick.quad(pt(a,r,-.65),pt(a,r,d),pt(e,r,d),pt(e,r,-.65),ash,.12,.18);
    brick.quad(pt(a,w,d),pt(a,w,-.65),pt(e,w,-.65),pt(e,w,d),c,.1,.19);
    iron.quad(pt(a,r-.1,.042),pt(a,r+.034,.042),pt(e,r+.034,.042),pt(e,r-.1,.042),i%4?bronze:gold);
  }
  for(const s of sides){
    brick.box(p,s*(r+tile*.5),base,-.30,tile,rise,.66,0xacaca9,3.7);
    iron.box(p,s*r,base,.017,.137,rise,.089,bronze);
    iron.box(p,s*(r+.24),crown-.28,-.105,tile+.23,.26,.43,steel);
  }
  const count=small?3:lit?4:6;
  for(let i=-count;i<=count;i++){
    const x=i*r/(count+.76),h=rise+Math.sqrt(r*r-x*x);
    const rail=small?.094:.158;
    iron.box(p,x,base,-.27,rail,h,.23,black);
    if(!low)iron.box(p,x,base+rise*.52,-.13,rail+.056,.19,.124,bronze);
  }
  for(const y of [base,base+rise*.52,crown-.15])iron.box(p,0,y,-.135,r*2,.153,.172,steel);
  iron.box(p,0,base-.31,-.074,r*2+tile*2+.18,.31,.41,steel);
  iron.box(p,0,base-.06,.089,r*2+tile*2+.28,.062,.13,bronze);
}

// The antique bronze ring catches the light from both ends of the shaft.
function knocker(b,p,y,k){
  const {iron,mask,low}=b,n=low?20:32;
  const at=(x,h,d)=>p(x*k,y+h*k,d);
  function ring(cy,r,width,d,tone){
    const pt=(i,w,z)=>at((r+w)*cos(i*TAU/n),cy+(r+w)*sin(i*TAU/n),d+z);
    for(let i=0;i<n;i++){
      iron.quad(pt(i,-width,0),pt(i,0,.082),pt(i+1,0,.082),pt(i+1,-width,0),tone);
      iron.quad(pt(i,0,.082),pt(i,width,0),pt(i+1,width,0),pt(i+1,0,.082),i%5?bronze:gold);
    }
  }
  iron.pole(at(0,0,-.42),at(0,0,-.21),2.45*k,2.27*k,black,n);
  // Give the same foundry die as the floor a shallow convex profile.
  // Its rim is riveted to the door and the bronze ring projects in front.
  const steps=low?2:4;
  for(let i=0;i<n;i++){
    const l=TAU*i/n,r=TAU*(i+1)/n;
    const point=(a,t)=>at(cos(a)*t*2.29,sin(a)*t*2.29,-.205+.304*(1.-t*t));
    for(let j=0;j<steps;j++){
      const s=j/steps,t=(j+1)/steps;
      mask.quad(point(l,s),point(l,t),point(r,t),point(r,s));
      const uv=mask.uv;
      let index=uv.length-8;
      for(const [a,d] of [[l,s],[l,t],[r,t],[r,s]]){
        uv[index++]=.5+.493*cos(a)*d;
        uv[index++]=.5+.493*sin(a)*d;
      }
    }
    if(i%3===0)iron.stud(p,cos(l)*2.37*k,y+sin(l)*2.37*k,-.235,.104,bronze);
  }
  ring(0,2.31,.079,-.189,bronze);
  ring(-1.42,.608,.086,.119,0xc49051);
}

// Repeated brackets and a curved tile profile for the watch galleries.
function gallery(b,p,y,high,i){
  const {iron,wood,roof,light,low}=b;
  const w=6.95,base=y+1.42,top=y+(high?7.16:6.21);
  const reach=high?2.63:1.79;
  iron.box(p,0,y,-.14,w*2,.55,.65,black);
  wood.box(p,0,y+.51,.062,w*2,.38,.72,red,3.5);
  iron.box(p,0,y+.84,.16,w*2,.105,.72,bronze);
  const bays=high?5:4;
  const step=12.32/bays;
  for(let j=0;j<bays;j++){
    const x=(j-(bays-1)*.5)*step,r=step*.46;
    const y0=base+.42,y1=top-.9;
    const seq=(i*3+j*j+5*j)%13;
    const tone=seq<4?0x161b23:seq<6?0x403128:seq<10?0xa26236:0xdb8d44;
    light.patch(p(x-r,y0,-.5),p(x+r,y0,-.5),p(x+r,y1,-.5),p(x-r,y1,-.5),tone,2,0,3,1);
  }
  for(const x of [-6.32,-3.2,0,3.2,6.32]){
    wood.pole(p(x,y+.96,.02),p(x,top,.02),.23,.182,red,low?5:8,[0,2]);
    iron.box(p,x,y+.94,.055,.64,.43,.71,blue);
    iron.box(p,x,y+1.32,.04,.67,.12,.66,bronze);
    wood.box(p,x,top-.84,.064,.76,.28,.56,0xcc6947,2);
    wood.box(p,x,top-.53,reach*.29,.478,.31,reach*.83,red,2);
    iron.box(p,x,top-.22,.19,1.41,.19,.81,bronze);
    if(!low)wood.pole(p(x,top-1.55,.145),p(x,top-.38,reach*.74),.155,.15,red,5);
  }
  for(const h of [base+.36,top-.97,top-.042])wood.box(p,0,h,-.208,2*w,.21,.42,0x9f4631,3.8);
  iron.box(p,0,base-.07,.56,w*2,.193,.21,steel);
  iron.box(p,0,base+.69,.56,w*2,.17,.21,bronze);
  const rails=low?9:17;
  for(let j=0;j<rails;j++)iron.box(p,(j+.5-rails*.5)*13.31/rails,base,.55,.1,.7,.143,black);
  // The flare increases at the ends of each short roof. Its underside and
  // tiled cap stay separate so the wood remains visible from the floor.
  const n=low?4:10,tiers=low?2:3;
  const lip=(u,f,dy=0)=>{
    const lift=(high?1.72:1.01)*(u**4)*(.35+.65*f);
    return p(u*(w-.17*f),top+.25+1.36*(1-f)**2+lift+dy,-.58+f*(reach+.58));
  };
  for(let j=0;j<n;j++){
    const a=2*j/n-1,e=2*(j+1)/n-1;
    for(let t=0;t<tiers;t++){
      const s=t/tiers,f=(t+1)/tiers;
      roof.patch(lip(a,s),lip(e,s),lip(e,f),lip(a,f),0xd2dee8,(a+1)*1.9,s,(e+1)*1.9,f);
      wood.patch(lip(a,s,-.225),lip(e,s,-.225),lip(e,f,-.225),lip(a,f,-.225),red,(a+1)*1.6,s,(e+1)*1.6,f);
    }
    iron.quad(lip(a,1,-.23),lip(e,1,-.23),lip(e,1),lip(a,1),steel);
    iron.quad(lip(a,1,-.26),lip(e,1,-.26),lip(e,1,-.2),lip(a,1,-.2),gold);
  }
  if(high)for(const s of sides){
    const edge=lip(s,1,.08);
    const point=(x,h,z)=>edge.clone().add(p(s*x,h,z).sub(p(0,0,0)));
    iron.pole(edge,point(-.14,.72,.54),.21,.12,bronze,6);
    iron.pole(point(-.14,.72,.54),point(-.49,1.31,.59),.14,.018,gold,6);
  }
}

function bay(b,p,i){
  const {brick,iron,low}=b;
  const lit=i%2===0;
  // An unbroken inner liner behind every opening. The ribs and grilles
  // come forward to the physical plane, not into the space of the walkways.
  brick.patch(p(-7.22,-6,-.79),p(7.22,-6,-.79),p(7.22,89.43,-.79),p(-7.22,89.43,-.79),0xd4dce1,i*.26,0,i*.26+1.37,9.3);
  for(const y of [.28,13.6,24.8,42,60.2,78.6]){
    brick.box(p,0,y,-.405,13.98,.91,.817,0xafb5bd,6);
    iron.box(p,0,y+.22,-.088,13.95,.35,.37,black);
    iron.box(p,0,y+.49,.074,13.9,.064,.099,bronze);
  }
  const coals=i%4===0||i===14?0xff9134:0xff2a12;
  const gate=lit?coals:i%3===2?0x673423:0x251b19;
  portal(b,p,1.08,5.92,lit?3.34:2.61,gate,false);
  const small=(x,y,d)=>p(x,25.76+y,d);
  for(const s of sides){
    const cell=(i*3+s+9)%7;
    const lamp=cell<2?0x191d25:cell<4?0x4a3024:cell<6?0x955232:0x8c6b47;
    portal(b,(x,y,d)=>small(x+s*3.08,y,d),.64,6.45,1.53,lamp,true);
  }
  if(i%3===1)knocker(b,p,19.65,i%2?1.8:1.6);
  else if(i%3===2){
    iron.box(p,0,14.73,-.45,7.12,9.91,.32,black);
    for(const sign of sides){
      iron.box(p,sign*3.56,14.73,-.27,.22,9.91,.36,bronze);
      iron.box(p,sign*.18,14.73,-.18,.28,9.91,.23,steel);
      for(let j=0;j<5;j++){
        const y=15.43+j*2.1;
        iron.box(p,sign*1.87,y,-.14,3.1,.22,.14,steel);
        for(let d=0;d<3;d++)iron.stud(p,sign*(.62+1.24*d),y+.11,-.056,.172,gold);
      }
    }
  }
  else {
    iron.box(p,0,14.58,-.573,4.66,10.23,.41,black);
    for(const s of sides){
      iron.box(p,s*2.11,14.61,-.282,.125,10.16,.32,bronze);
      for(let j=0;j<3;j++){
        const y=16.22+3.3*j;
        iron.quad(p(0,y-1.5,-.21),p(s*1.43,y,-.21),p(0,y+1.5,-.21),p(s*.35,y,-.156),verdigris);
        iron.quad(p(0,y-1.51,-.197),p(s*1.49,y,-.197),p(s*1.33,y,-.186),p(0,y-1.35,-.192),gold);
      }
    }
  }
  for(const s of sides){
    const x=s*5.03;
    iron.box(p,x,.84,-.46,.57,23.96,.81,black);
    iron.box(p,x,.91,-.039,.19,23.81,.16,steel);
    for(const y of [2.79,8.51,15.61,22.47]){
      iron.box(p,x,y,-.16,.96,.56,.55,blue);
      iron.stud(p,x,y+.28,.125,.19,bronze);
    }
    if(!low)for(const y of [11.87,16.31,21.66,27.57,37.73,68.5,74.7]){
      iron.stud(p,s*5.8,y,-.753,.31,bronze);
    }
  }
  gallery(b,p,44.16,false,i);
  if(!low)gallery(b,p,53.37,false,i+1);
  portal(b,p,61.66,8.37,3.85,i%4===1?0xb67544:i%3===2?0x4d3a31:0x516b87,false);
  gallery(b,p,81.14,true,i);
}

function pier(b,p){
  const {iron,brick}=b;
  brick.box(p,0,.04,-.77,1.75,84.9,1.57,ash,6);
  iron.box(p,0,.1,-.056,1.11,84.25,.41,steel);
  for(const s of sides)iron.box(p,s*.43,.11,.162,.095,84.11,.104,bronze);
  for(const y of [.27,13.6,24.8,42,60.2,78.6]){
    brick.box(p,0,y-.36,-.44,2.49,1.66,1.21,0xc1c8d1,3);
    iron.box(p,0,y+.094,-.095,2.58,.71,.665,blue);
    iron.box(p,0,y+.04,.011,2.67,.073,.64,bronze);
    iron.box(p,0,y+.79,.011,2.67,.071,.64,bronze);
    for(const x of [-.82,0,.82])iron.stud(p,x,y+.47,.24,.154,gold);
  }
}

export function buildIronWall(parent,nodes,assets,clock,low){
  const source=nodes.find(n=>n.name==='wall');
  source.geometry.computeBoundingBox();
  // The bottom ring is a regular 18-gon. Derive its centre and radius
  // from the contact points, ignoring the projecting bosses at the crown.
  const verts=source.geometry.attributes.position;
  const base=new T.Box3(),v=new T.Vector3(),bottom=source.geometry.boundingBox.min.y;
  for(let i=0;i<verts.count;i++)if(verts.getY(i)<bottom+.06)base.expandByPoint(v.fromBufferAttribute(verts,i));
  const c=base.getCenter(v),radius=(base.max.x-base.min.x)*.5;
  const local=(a,r)=>frame(c.x+sin(a)*r,0,c.z+cos(a)*r,a+PI);
  const b={brick:new Trim(),iron:new Trim(),wood:new Trim(),roof:new Batch(),mask:new Batch(),light:new Batch(),low};
  const solids=[b.brick,b.iron,b.wood,b.roof,b.mask];
  for(const batch of solids)batch.ends=[];
  for(let i=0;i<18;i++){
    const a=2*i*half;
    bay(b,local(a,radius*cos(half)),i);
    pier(b,local(a+half,radius));
    for(const batch of solids)batch.ends.push(batch.pos.length/3);
  }
  for(const [id,name]of [['brick','玄石炉膛'],['iron','铜兽衔环'],['wood','守狱廊楼'],['roof','重檐青瓦'],['mask','饕餮火印'],['light','炉门与格窗']]){
    const mat=id==='light'?firelight(assets,clock):finish(id,assets,low);
    const mesh=b[id].mesh('炼铁狱 · '+name,mat);
    if(id!=='light'){
      const ends=b[id].ends,sector=new Uint8Array(mesh.geometry.attributes.position.count);
      ends.forEach((end,i)=>sector.fill(i,ends[i-1]||0,end));
      mesh.geometry.setAttribute('sector',new T.BufferAttribute(sector,1));
    }
    mesh.receiveShadow=id!=='light';
    parent.add(mesh);
  }
}
