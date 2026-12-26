import * as T from './vendor/three.module.js';
import {Batch,frame} from './snow-city-craft.js';

const {PI,cos,sin,abs}=Math,TAU=2*PI,side=[-1,1];
const gilt=0xe3ad58, bronze=0xa67137, verdigris=0x436868, ink=0x2b3336, cinnabar=0x923424;
const vector=(x,y,z)=>new T.Vector3(x,y,z);

// Use world coordinates for the oxide and water stains so the joints shared
// by the different courses of stone and their bronze clasps weather together.
function surface(map,type,grain,low){
  const metal=type==='bronze',roof=type==='roof';
  const mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,map,
    roughness:metal?.45:roof?.62:.81,metalness:metal?.29:0,
    ...(!low&&map?{bumpMap:map,bumpScale:metal?.026:.097}:{})});
  mat.customProgramCacheKey=()=> 'rim-'+type;
  mat.onBeforeCompile=s=>{
    const decl='varying vec3 rimCoord;\n';
    s.uniforms.rimWear={value:grain};
    s.vertexShader=decl+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nrimCoord=position;');
    s.fragmentShader=decl+'uniform sampler2D rimWear;\n'+s.fragmentShader.replace('#include <map_fragment>',`
      vec2 stoneCoord=vec2(rimCoord.x+.62*rimCoord.z,rimCoord.y-.57*rimCoord.z);
      float patina=texture2D(rimWear,stoneCoord*.38).r;
      float runnels=texture2D(rimWear,stoneCoord*vec2(.21,.045)).r;
      float detail=patina*.53+runnels*.47;
      vec3 base=texture2D(map,vMapUv).rgb;
      float coat=smoothstep(.18,.52,detail);
      float fleck=${low?'patina':'texture2D(rimWear,stoneCoord*1.63).b'};
      float stain=smoothstep(.08,.41,fleck*.36+detail*.64);
      ${metal?`
        diffuseColor.rgb*=.44+detail*.88+.38*base.r+.81*fleck;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.044,.111,.104),.82*(1.-stain));
      `:`
        diffuseColor.rgb*=mix(base,vec3(dot(base,vec3(.25,.66,.09))),.37)*(.91+detail*.89);
        diffuseColor.rgb*=mix(vec3(.52,.64,.63),vec3(1.18,1.14,1.04),coat)*(.75+.61*fleck);
      `}
      diffuseColor.rgb*=.44+.56*smoothstep(-15.,.4,rimCoord.y);
    `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor+.42*(detail-.21)+.21*(fleck-.31),.23,.94);`);
    if(metal)s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
      float rimLight=pow(1.-max(0.,dot(normal,normalize(vViewPosition))),3.);
      outgoingLight+=rimLight*(.05+.23*stain)*vec3(.81,.84,.72);
      #include <opaque_fragment>
    `);
  };
  return mat;
}

function windsilk(clock,grain){
  const mat=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,roughness:.88});
  mat.onBeforeCompile=s=>{
    s.uniforms.rimTime=clock;s.uniforms.wornSilk={value:grain};
    const decl='varying vec2 silk;\n';
    s.vertexShader=decl+'uniform float rimTime;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      silk=uv;
      float phase=position.y*1.3+position.x*.28+rimTime*1.94;
      transformed.xz+=vec2(.58+.38*sin(phase),.37*cos(phase+uv.x*5.))*uv.y;
      transformed.y+=uv.y*.16*sin(phase+uv.x*8.);
    `);
    s.fragmentShader=decl+'uniform sampler2D wornSilk;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 p=vec2(abs(silk.x-.5),(silk.y-.37)*3.9);
      float hem=min(.5-p.x,min(silk.y,1.-silk.y)*3.9);
      float stroke=min(abs(hem-.044),abs(hem-.083));
      float rune=abs(length(p)-.313);
      float a=atan(p.y,max(.0001,p.x));
      rune=min(rune,abs(length(p)-.225-.041*cos(6.*a)));
      rune=min(rune,abs(.42*p.x+abs(p.y)*.19-.055));
      if(p.y>.4 && p.y<1.95) {
        rune=min(rune,abs(.089-p.x-.058*fract((p.y-.4)*3.)));
        rune=min(rune,abs(.32-p.x-.089*fract((p.y-.36)*1.5)));
      }
      float aa=max(.003,fwidth(silk.x));
      float thread=1.-smoothstep(.009,.01+aa,min(stroke,rune*.67));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.82,.425,.086),thread);
      float nap=texture2D(wornSilk,silk*vec2(1.,3.93)).g;
      diffuseColor.rgb*=.63+nap*.89+.16*cos(20.*silk.x+silk.y*6.);
      diffuseColor.rgb*=.86+.14*cos(176.*silk.x)*(1.-smoothstep(.001,.012,aa));
    `);
  };
  return mat;
}

export function buildRim(parent,assets,clock,low){
  const jade=new Batch(),stone=new Batch(),brick=new Batch(),iron=new Batch(),timber=new Batch(),roof=new Batch(),silk=new Batch();
  const N=low?8:12;
  function chime(p,u,y,z,h){
    if(low)return;
    const at=v=>p(u,y-v,z);
    iron.pole(at(0),at(h),.021,.021,bronze,4);
    iron.pole(at(h-.45),at(h-.25),.047,.165,gilt);
    jade.pole(at(h-.25),at(h+.018),.175,.06,0xffca57);
    iron.pole(at(h),at(h+.33),.085,.33,bronze);
    iron.pole(at(h+.31),at(h+.37),.34,.35,gilt);
    iron.pole(at(h+.33),at(h+.59),.072,.057,verdigris,4);
    timber.pole(at(h+.51),at(h+1.35),.044,.116,cinnabar,5);
  }
  function spindle(p,y,r,h,c,next=r,n=N){
    iron.pole(p(0,y,0),p(0,y+h,0),r,next,c,n);
  }
  function banner(p,x,y,z,w,h){
    const u=low?5:10,v=low?8:16;
    function edge(a,t){
      const folds=sin(19*a+t*5)*.104+cos(a*8-t*2)*.145;
      return p(x+w*(a-.5)+t*t*.57,y-t*(h-abs(.5-a)*w*.95),z+folds*(.58+.42*t));
    }
    for(let i=0;i<u;i++)for(let j=0;j<v;j++){
      const a=i/u,b=(i+1)/u,c=j/v,d=(j+1)/v;
      silk.patch(edge(a,c),edge(b,c),edge(b,d),edge(a,d),cinnabar,a,c,b,d);
    }
    iron.pole(p(x-w*.71,y,z),p(x+w*.71,y,z),.087,.087,bronze,6);
  }
  // A hollow moulding cut into eight planes, with bevels on each change of section.
  function pier(p,w,levels){
    const n=low&&w<1?4:8;
    const scale=n===4?1.23:1;
    for(let k=1;k<levels.length;k++){
      const [y0,r0]=levels[k-1],[y1,r1,tint]=levels[k];
      const ring=(i,r,y)=>p(w*r*scale*cos((i+.5)*TAU/n),y,w*r*scale*sin((i+.5)*TAU/n));
      for(let i=0;i<n;i++){
        const a=ring(i,r0,y0),b=ring(i+1,r0,y0),c=ring(i+1,r1,y1),d=ring(i,r1,y1);
        stone.quad(a,b,c,d,tint,a.distanceTo(b)/3.72,a.distanceTo(d)/3.72);
      }
    }
  }
  // Each corner of the eave rises independently along the curved hip.
  function canopy(p,y,w,height,upper){
    const count=low?8:14,rows=low?3:5;
    for(let k=0;k<4;k++){
      const q=frame(0,0,0,k*PI/2);
      const at=(u,v,drop=0)=>{
        const span=w*(1-v*(1-upper)),rise=height*(.58*v+.42*v*v);
        const a=q(u*span,y+rise+.155*w*u**4*(1-v)**2-drop,span);
        return p(a.x,a.y,a.z);
      };
      for(let i=0;i<count;i++){
        const a=i*2/count-1,b=(i+1)*2/count-1;
        for(let j=0;j<rows;j++){
          const c=j/rows,d=(j+1)/rows;
          roof.patch(at(a,c),at(b,c),at(b,d),at(a,d),0xb8c8c9,a*w/4,c,b*w/4,d);
          timber.quad(at(a,c,.3),at(a,d,.3),at(b,d,.3),at(b,c,.3),0x967659);
          if(!i)iron.pole(at(a,c,-.12),at(a,d,-.12),.22,.205,bronze,6);
        }
        iron.quad(at(a,0),at(b,0),at(b,0,.095),at(a,0,.095),gilt);
        timber.quad(at(a,0,.095),at(b,0,.095),at(b,0,.31),at(a,0,.31),0xb15f31);
        if(!low&&i%2===0)timber.pole(at(a*.91,0,.36),at(a*.91,.46,.86),.091,.13,0xa7835c,5);
      }
      const lifted=at(-1,0),tip=at(-1,-.11,-.36);
      iron.pole(lifted,tip,.32,.14,gilt);
      iron.pole(tip,tip.clone().add(vector(0,.8,0)),.16,.02,bronze);
      const bell=lifted.clone().add(vector(0,-1.04,0));
      iron.pole(lifted,bell,.032,.032,bronze,4);
      iron.pole(bell,bell.clone().add(vector(0,-.53,0)),.075,.26,gilt,6);
    }
  }
  function arch(q,cy,z,r,t,depth,from,to,color,n){
    if(low)n=Math.ceil(n*.6);
    const at=(a,rad,dz)=>q(cos(a)*rad,cy+sin(a)*rad,z+dz);
    for(let i=0;i<n;i++){
      const a=from+(to-from)*i/n,b=from+(to-from)*(i+1)/n;
      iron.quad(at(a,r,0),at(b,r,0),at(b,r+t,0),at(a,r+t,0),color);
      iron.quad(at(a,r+t,0),at(b,r+t,0),at(b,r+t,-depth),at(a,r+t,-depth),verdigris);
      iron.quad(at(a,r,0),at(b,r,0),at(b,r,-depth),at(a,r,-depth),bronze);
    }
  }
  // The four colossal taotie masks project from the inner corners over the court.
  // Local z=0 is the bite; the first link of each suspension chain fits here.
  function guardian(q){
    const span=(x,y,z,r,s)=>q(x*r,y*s,z);
    const profile=[[-11,6,8.6],[-6,5.82,7.67],[-3.4,4.99,6.1],[-2.7,4.74,5.61],[-2.3,3.27,3.4],[-1,2.77,2.8],[-.69,1.83,1.53]];
    for(let i=1;i<profile.length;i++){
      const point=(n,a)=>{
        const [z,w,h]=profile[n];
        return span(cos(a),sin(a)+.35,z,w,h);
      };
      for(let k=0;k<16;k++){
        const a=TAU*k/16,b=TAU*(k+1)/16;
        const corners=[point(i,a),point(i,b),point(i-1,b),point(i-1,a)];
        if(i===3)iron.quad(...corners,bronze);
        else stone.quad(...corners,i>4?0x949c95:0x728682,.67,1.37);
      }
    }
    arch(q,1.86,-3.71,6.75,.72,.57,-.41,PI+.41,bronze,28);
    arch(q,1.86,-3.58,7.48,.15,.55,-.41,PI+.41,gilt,28);
    arch(q,0,.11,1.46,.55,.91,0,TAU,gilt,20);
    arch(q,0,.19,1.58,.16,.094,0,TAU,bronze,20);
    // Openwork crest below the two horns and gilt scales along its edge.
    arch(q,5.85,-1.43,1.03,.19,1.95,0,TAU,gilt,16);
    iron.pole(q(0,5.85,-2.72),q(0,5.85,-1.42),1.18,.92,verdigris,12);
    iron.pole(q(0,5.85,-1.42),q(0,5.85,-1.14),.96,.08,verdigris,12);
    for(let k=0;k<8;k++){
      const a=k*PI*.25;
      const dot=(r,t,d)=>q(r*cos(a+t),5.85+r*sin(a+t),d);
      iron.quad(dot(.14,0,-1.1),dot(.58,-.25,-1.17),dot(.94,0,-1.29),dot(.58,.25,-1.17),gilt);
    }
    iron.pole(q(0,0,-1.84),q(0,0,-1.74),1.65,.02,ink,12);
    for(const s of side){
      const l=(x,y,z)=>q(s*x,y,z);
      const horn=(points,c,n=6)=>{
        if(low)n=4;
        for(let i=1;i<points.length;i++){
          const a=points[i-1],b=points[i];
          iron.pole(l(...a),l(...b),a[3],b[3],c,n);
        }
      };
      // Brow ridges, inlaid eyes, flaring horns, whiskers and filed teeth.
      horn([[.1,3.57,-1.4,.34],[2.9,5.61,-1.98,.86],[5.33,5.4,-2.3,.52],[6.27,6.84,-2.1,.02]],bronze);
      horn([[1.25,3.09,-1.74,.25],[2.74,3.68,-1.33,.76],[4.5,4.39,-1.89,.08]],ink,8);
      jade.quad(l(1.37,3.16,-.71),l(2.41,3.22,-.45),l(3.98,4.17,-.82),l(2.62,3.95,-.42),0xffaa38);
      iron.pole(l(2.69,3.32,-.37),l(2.69,3.94,-.37),.066,.143,ink);
      horn([[1.27,3.14,-.62,.06],[2.57,3.86,-.42,.123],[4.02,4.12,-.8,.025]],gilt);
      horn([[1.2,3.03,-.69,.08],[2.39,3.15,-.45,.104],[4.04,4.18,-.8,.021]],bronze);
      if(!low){
        horn([[.61,4.42,-1.14,.22],[3.22,6.37,-1.91,.34],[4.86,6.23,-2.13,.02]],gilt);
        horn([[.47,4.21,-1.18,.139],[3.19,5.87,-1.15,.125],[5.34,5.81,-1.62,.03]],gilt);
        for(let i=0;i<3;i++){
          horn([[.47+i*.31,3.21,-.83,.162],[.57+i*.29,2.88,-.61,.16],[.56+i*.26,2.41,-.42,.02]],bronze);
        }
      }
      horn([[1.24,4.2,-2.1,.51],[2.33,7.43,-2.69,.65],[4.7,8.82,-2.37,.35],[4.3,11.48,-2.9,.022]],verdigris);
      horn([[.62,2.4,-.88,.19],[1.24,1.8,-.64,.36],[2,2.18,-.81,.25],[2.18,2.8,-1.2,.07]],gilt);
      horn([[1.68,.37,-.51,.66],[2.34,-.1,.1,.42],[1.93,-1.43,.71,.02]],0xe2cc95);
      chime(q,s*6.03,.01,-2.46,2.85);
      for(let i=0;i<(low?2:3);i++){
        horn([[2.43,1.67-i*.57,-1.41,.36],[4.7,2.82-i*1.1,-2.01,.59],
          [6.45,.24-i*1.4,-2.48,.32],[6.1,-1.1-i*1.4,-2.19,.02]],i===0?bronze:verdigris);
        horn([[.6+i*.53,-1.21,-1.16,.59],[1.35+i*.68,-2.83,-1.75,.49],[.51+i*1.4,-5.91+i*.86,-2.32,.01]],i===0?bronze:verdigris);
      }
    }
  }
  const anchors=[[-27.7,22.5,-26.8],[28.4,21.7,-26.8],[28.4,22.5,29.2],[-27.7,22.5,29.2]];
  for(const [x,y,z] of anchors){
    const sx=Math.sign(x),sz=Math.sign(z);
    const capX=sx<0?(sz<0?-31.7:-31.58):32.16,capZ=sz<0?-30.79:(sx<0?32.95:33.39);
    const cx=capX+sx*4.03,cz=capZ+sz*4.03;
    const p=frame(cx,0,cz,0),angle=Math.atan2(-sx,-sz);
    // The plane at each of these L corners belongs to the locomotion hull.
    // Keep the first courses vertical and outside the two walkable corridors.
    for(let axis=0;axis<2;axis++){
      const q=axis?frame(capX,0,cz,-sx*PI/2):frame(cx,0,capZ,sz>0?PI:0);
      brick.box(q,0,-20,-.74,8.1,35.82,1.36,0xadbabd,6.82);
      for(const s of side){
        const u=s*3.48;
        stone.box(q,u,-17,-.33,1.14,33,.69,0x869597,3.1);
        for(const h of low?[.02,14.83]:[.02,2.21,11.56,14.83]){
          iron.box(q,u,h,-.29,1.21,.24,.74,verdigris);
          iron.box(q,u,h+.18,-.29,1.23,.041,.77,gilt);
        }
        if(!low){
          stone.box(q,u,2.5,.02,.69,9,.08,0xa9ada6,2.91);
          iron.box(q,u,2.62,.074,.12,8.76,.027,bronze);
        }
      }
      for(const h of [-2.4,1.44,12.38]){
        stone.box(q,0,h,-.23,7.89,.51,.61,0xb1beb2,3.48);
        iron.box(q,0,h+.44,-.2,7.91,.098,.63,bronze);
      }
      // Stepped, recessed stone cartouche with a sun disc held in the fork.
      const seal=(u,v,d)=>q(u,v,d+.17);
      arch(seal,6.85,.095,1.84,.17,.32,0,TAU,bronze,24);
      if(!low)arch(seal,6.85,.04,1.61,.054,.19,0,TAU,gilt,24);
      for(let k=0;k<8;k++){
        const a=k*PI*.25;
        const pt=(r,t,d)=>seal(r*cos(a+t),6.85+r*sin(a+t),d);
        iron.quad(pt(.3,0,.14),pt(1.27,-.26,.08),pt(1.57,0,.12),pt(1.27,.26,.08),k%2?verdigris:bronze);
      }
      if(!low)for(const s of side)for(const h of [1,-1]){
        const at=(u,v,d)=>seal(s*u,6.85+h*v,d);
        iron.pole(at(0,2.06,.055),at(1.03,3.38,.05),.071,.15,bronze,5);
        iron.pole(at(1.03,3.38,.05),at(0,4.36,.06),.15,.018,gilt,5);
      }
      banner(q,0,15.17,.88,2.06,5.48);
      for(const s of side)timber.pole(q(s*1.28,15.13,-.59),q(s*1.28,15.13,.94),.119,.18,0x92402f);
    }
    pier(p,4.3,[[15.3,.95],[16.1,1.34,0x869594],[16.77,1.34,0xc5c9ba],[17.31,1.19,0x829396],
      [30.42,1.13,0x798b8d],[31.12,1.27,0xb7bbab],[31.68,1.24,0x93a29f]]);
    // Flared crown bridges the square shaft to the octagonal capital.
    spindle(p,15.72,5.74,.89,verdigris,6.44,8);
    spindle(p,15.89,5.91,.17,gilt,6.02,8);
    spindle(p,16.61,6.44,.18,bronze,6.31,8);
    spindle(p,16.79,6.31,.46,verdigris,5.18,8);
    spindle(p,17.25,5.18,.41,verdigris,5.02,8);
    spindle(p,31.43,5.61,.29,verdigris,6.16,8);
    guardian(frame(x,y,z,angle));
    // Double tier, with open bays and a shadowed underside behind each corner.
    for(let level=0;level<2;level++){
      const h=31.7+6.06*level,r=level?2.43:3.91;
      for(let k=0;k<4;k++){
        const base=frame(cx,h,cz,k*PI/2);
        const q=(u,v,d)=>base(u,v,r+d);
        timber.pole(q(-r,-.05,0),q(-r,3.51,0),.42,.315,0xbc5537,8);
        for(const t of [0,2.31,2.66]){
          iron.pole(q(-r,t,0),q(-r,t+.12,0),.45,.45,bronze,8);
        }
        timber.box(q,0,2.68,0,2*r+1.34,.42,.62,0xbf613b,3.3);
        iron.box(q,0,3.05,.11,2*r+1.5,.09,.68,gilt);
        if(!low)for(const s of side){
          timber.pole(q(s*r,1.67,0),q(s*(r-1.44),2.92,0),.17,.214,0xc98c4b,5);
          timber.pole(q(s*r,2.08,0),q(s*r,3,1.49),.16,.235,0xb57142,5);
        }
      }
      canopy(p,h+3.62,level?5.68:7.52,level?4.83:3.05,level?.071:.37);
    }
    spindle(p,45.81,.46,.83,verdigris,.62);
    spindle(p,46.55,.65,.46,gilt,.36);
    spindle(p,46.98,.25,2.61,bronze,.035);
    // Side pennants beyond the perimeter drop into the open air.
    for(const s of side){
      const q=frame(cx,0,cz,angle);
      timber.pole(q(s*4.3,24.1,-.75),q(s*13.59,24.1,-.75),.206,.126,0xba7746);
      timber.pole(q(s*4.3,20.6,-.75),q(s*9.12,24.1,-.75),.25,.16,0xba7746);
      banner(q,s*11.22,24.01,-.75,3.13,13.94);
      chime(q,s*13.46,24.13,-.75,3.15);
      if(!low)banner(q,s*8.84,24,-.76,.91,10.34);
    }
  }
  // A shallow, openwork edge marks the square collision perimeter. Nothing
  // bridges two active tiles, either at foot level or underneath the board.
  for(const [cx,cz,angle] of [[.2,-38.33,0],[.2,40.86,PI],[-39.46,1.07,PI/2],[39.64,1.29,-PI/2]]){
    const q=frame(cx,0,cz,angle);
    brick.box(q,0,-20,-2.53,79.99,19.4,3.62,0x899997,6.41);
    stone.box(q,0,-1.4,-1.65,65,.97,1.81,0x6a7d85,3.6);
    iron.box(q,0,-.77,-1.1,65,.14,.8,bronze);
    if(!low)for(let j=0;j<8;j++){
      const u=j*8-28;
      // Deep buttresses are visible through gaps only as the outer ring falls.
      stone.box(q,u,-19.95,-1.38,1.38,18.74,1.37,0x9ea3a3,3.9);
      iron.box(q,u,-3.32,-1.36,1.47,.47,1.44,bronze,3.1);
      iron.box(q,u,-6.1,-1.36,1.47,.47,1.44,verdigris,3.1);
      stone.box(q,u,-19.9,-.74,.66,16,.11,0x8c9697,3.9);
      for(const s of side)iron.pole(q(u+s*.26,-3.25,-.63),q(u+s*2.05,-1.08,-.85),.112,.157,bronze);
    }
    const bays=low?6:12,bayWidth=63.36/bays;
    for(let i=0;i<=bays;i++){
      const u=(i-bays*.5)*bayWidth;
      const p=(x,y,z)=>q(u+x,y,z-.58);
      if(low) pier(p,.56,[[-1.17,1],[.34,.88,0xb9c2c0],[1.48,.7,0xa6b1b4],[1.93,.03,0xe0ddca]]);
      else pier(p,.56,[[-1.17,.66],[-.12,1.13,0xa3afab],[.21,1.13,0xd0cbb9],[.41,.74,0x9dabae],
        [1.34,.66,0xa6b1b4],[1.53,1,0xc4ccc3],[1.72,1,0x869a9e],[1.95,.03,0xe0ddca]]);
      spindle(p,1.52,.58,.088,bronze,.6,8);
      if(i<bays){
        for(const h of [.39,1.17]){
          stone.box(p,bayWidth*.5,h,0,bayWidth-.49,.23,.32,0xc0c5bc,3.33);
          iron.box(p,bayWidth*.5,h+.211,0,bayWidth-.49,.04,.335,bronze);
        }
        for(const t of low?[2.64,5.28,7.92]:[1.38,3.9])stone.box(p,t,.61,0,.2,.58,.24,0x8b9896);
        if(!low)for(const s of side){
          iron.pole(p(2.64,.64,.1),p(2.64+s*.76,.94,.1),.04,.066,bronze,4);
          iron.pole(p(2.64+s*.76,.94,.1),p(2.64,1.16,.1),.066,.038,bronze,4);
        }
      }
      if(i===bays/6||i===bays*5/6){
        timber.pole(p(0,1.22,-.44),p(0,8.63,-.44),.129,.086,0xac503d);
        iron.pole(p(0,8.48,-.44),p(0,9.49,-.44),.285,.01,gilt);
        timber.pole(p(0,8.29,-.46),p(0,8.29,.47),.081,.082,0xae6f4c);
        banner(p,0,8.29,.39,1.39,5.13);
      }
    }
  }
  // der01's raised circular skylight. Spokes on the diagonals lead to the
  // four tower crowns, keeping the cardinal directions clear for the sky.
  const wheel=frame(.16,40.24,.7,0);
  spindle(wheel,0,12.36,.82,verdigris,12.03,64);
  spindle(wheel,.82,12.03,1.05,bronze,12.03,64);
  spindle(wheel,1.87,12.03,.96,verdigris,12.78,64);
  for(const r of [12.36,13.93,15.55]){
    for(let i=0;i<72;i++){
      const a=i*TAU/72,b=(i+1)*TAU/72,point=(v,d,y)=>wheel(d*cos(v),y,d*sin(v));
      iron.quad(point(a,r,0),point(b,r,0),point(b,r+.21,0),point(a,r+.21,0),gilt);
      iron.quad(point(a,r+.21,0),point(b,r+.21,0),point(b,r+.21,.42),point(a,r+.21,.42),verdigris);
      if(r<13){
        const d=i%3===0?15.62:13.94;
        iron.quad(point(a,r,.14),point(a+.043,r,.14),point(a+.028,d,.14),point(a+.014,d,.14),bronze);
      }
    }
  }
  for(let i=0;i<4;i++){
    const q=frame(.16,40.24,.7,(i+.5)*PI/2);
    for(const s of side){
      const runs=low?7:15;
      for(let k=0;k<runs;k++){
        const t=k/runs,next=(k+1)/runs;
        const c=v=>q(s*(1.83+v*.54),-.18-sin(v*PI)*4.3,14+v*34);
        iron.pole(c(t),c(next),.117,.117,k%3?verdigris:bronze,5);
      }
    }
  }
  const enamel=jade.mesh('天阙 · 琉璃睛',new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false}));
  parent.add(enamel);
  for(const [batch,name,key] of [[stone,'抱鼓石','slate'],[brick,'城垣','brick'],[iron,'青铜铺首','bronze'],
    [timber,'梁架','wood'],[roof,'重檐','roof'],[silk,'赤练','silk']]){
    const map=(key==='bronze'?assets.metal:assets[key])||assets.grain;
    const mat=key==='silk'?windsilk(clock,assets.grain):surface(map,key,assets.grain,low);
    const mesh=batch.mesh('天阙 · '+name,mat);
    mesh.castShadow=mesh.receiveShadow=true;
    if(key==='silk')mesh.castShadow=false;
    parent.add(mesh);
  }
}
