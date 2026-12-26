import * as T from './vendor/three.module.js';
import {Batch,frame} from './snow-city-craft.js';

const {PI,sin,cos,abs}=Math;
const both=[-1,1],oak=0x603127,pillar=0x9e3827,ink=0x261e22,verdigris=0x245451,
  tile=0x42505b,bronze=0xca8e47,gold=0xf3c374,stone=0x899399,pale=0xc4bcaa;
const solid={vertexColors:true,side:T.DoubleSide};

// Rebuild continuous courses across the contact surfaces. The north and west
// walks slope down at their ends, with a second passage under the ramp.
function masonry(nodes,assets){
  const pos=[],c=[],v=new T.Vector3(),tone=new T.Color();
  for(const o of nodes){
    if(!/^(Object(15|44|70)|Plane05|Cylinder01|Box(01|98|146|155|162))$/.test(o.name))continue;
    const g=o.geometry;
    tone.setHex(o.name==='Object44'?0x9da4a3:o.name.startsWith('Box')?0xb5b6af:0xa5aaaa);
    for(const i of g.index.array){
      v.fromBufferAttribute(g.attributes.position,i);
      pos.push(v.x,v.y,v.z);c.push(tone.r,tone.g,tone.b);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.computeVertexNormals();
  const m=new T.MeshStandardMaterial({...solid,map:assets.brick,roughness:.78});
  m.customProgramCacheKey=()=>'jinhua-battered-wall';
  m.onBeforeCompile=s=>{
    s.uniforms.weathering={value:assets.grain};s.uniforms.slate={value:assets.slate};
    const decl='varying vec3 fortSite;\n';
    s.vertexShader=decl+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nfortSite=position;');
    s.fragmentShader=decl+'uniform sampler2D weathering,slate;\n'+s.fragmentShader
      .replace('#include <map_fragment>','')
      .replace('#include <normal_fragment_begin>',`
        #include <normal_fragment_begin>
        vec3 N=inverseTransformDirection(normal,viewMatrix);
        vec3 P=fortSite;
        vec2 course=vec2(dot(P.xz,normalize(vec2(N.z,-N.x)+vec2(.00001))),P.y);
        float tread=smoothstep(.62,.83,abs(N.y));
        vec2 plane=mix(course,P.xz,tread);
        vec3 brick=texture2D(map,plane/vec2(11.,8.6)).rgb;
        vec3 slab=texture2D(slate,plane*.126).rgb;
        float patina=texture2D(weathering,plane*.087).r;
        float scratches=texture2D(weathering,plane*.61).g;
        float runoff=texture2D(weathering,plane*vec2(.213,.022)).r;
        float damp=1.-smoothstep(.07,1.7,P.y-.43*patina);
        float rim=1.-smoothstep(.015,.046,abs(fract(.0829*P.y)-.95));
        float moss=clamp(.23+.89*damp+.73*runoff-.7*patina,0.,1.);
        vec3 surface=mix(brick.rrr*vec3(1.05,1.19,1.32),slab*.89,tread);
        vec3 wash=mix(vec3(1.),vec3(.55,.67,.49),.69*moss);
        diffuseColor.rgb*=wash*(.44+patina+.65*scratches+.51*runoff)*(.83+.18*rim)*surface;
        float lift=mix(.194*brick.r+.031*rim,.076*slab.r,tread)+.025*scratches;
        roughnessFactor=.81-.27*tread-.16*damp;
      `)
      .replace('#include <normal_fragment_maps>',`
        vec3 a=dFdx(-vViewPosition),b=dFdy(-vViewPosition);
        vec3 da=cross(b,normal),db=cross(normal,a);
        float det=dot(a,da);
        normal=normalize(max(abs(det),1.e-8)*normal-sign(det)*(dFdx(lift)*da+dFdy(lift)*db));
      `);
  };
  const mesh=new T.Mesh(g,m);mesh.name='婺垣 · 青砖马道';mesh.castShadow=mesh.receiveShadow=true;
  return mesh;
}

function tinted(map,bump,roughness=.67){
  const m=new T.MeshStandardMaterial({...solid,map,bumpMap:map,bumpScale:bump,roughness});
  m.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',
      'diffuseColor.rgb*=.47+2.61*texture2D(map,vMapUv).rgb;');
  };
  return m;
}

function pennant(clock){
  const m=new T.MeshStandardMaterial({...solid,roughness:.81});
  m.onBeforeCompile=s=>{
    s.uniforms.flagTime=clock;
    const decl='varying vec2 flagUv;\n';
    s.vertexShader=decl+'uniform float flagTime;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      flagUv=uv;
      float fold=flagTime*2.+position.x*.37+position.z*.41-uv.y*7.;
      transformed.xz+=vec2(.55+.23*sin(fold),.31*cos(fold*1.22))*uv.y;
      transformed.y+=uv.y*(.21*sin(fold)+.23*abs(uv.x-.5));
    `);
    s.fragmentShader=decl+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 q=abs(flagUv-.5);
      float d=min(.5-q.x,3.*(.5-q.y));
      float diamond=abs(q.x+2.4*q.y-.263);
      float thread=min(min(abs(d-.048),abs(d-.091)),min(diamond,abs(diamond-.081)));
      float edge=max(.002,fwidth(thread));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.96,.54,.145),1.-smoothstep(.009,.014+edge,thread));
      diffuseColor.rgb*=.83+.17*cos(flagUv.x*29.);
    `);
  };
  return m;
}

function brocade(){
  const m=new T.MeshBasicMaterial({...solid,toneMapped:false});
  m.onBeforeCompile=s=>{
    const decl='varying vec2 lampshade;\n';
    s.vertexShader=decl+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nlampshade=uv;');
    s.fragmentShader=decl+s.fragmentShader.replace('#include <color_fragment>',`
      float heat=pow(max(0.,sin(lampshade.y*3.14159)),2.1);
      float rib=smoothstep(.007,.071,min(lampshade.x,1.-lampshade.x));
      diffuseColor.rgb=mix(vec3(.61,.032,.005),vec3(1.4,.451,.077),heat)*(.73+.27*rib);
      diffuseColor.rgb*=.944+.056*cos(lampshade.y*138.);
    `);
  };
  return m;
}

function plaques(){
  if(typeof document==='undefined')return new T.Texture();
  const c=document.createElement('canvas');c.width=768;c.height=768;
  const g=c.getContext('2d');
  ['金華門','婺州門','八詠樓'].forEach((label,i)=>{
    g.save();g.translate(0,i*256);
    g.fillStyle='#1d2020';g.fillRect(0,0,768,256);
    g.fillStyle='#292322';g.fillRect(18,18,732,220);
    g.strokeStyle='#d5a860';g.lineWidth=5;g.strokeRect(10,10,748,236);
    g.lineWidth=2;g.strokeRect(19,19,730,218);
    for(const x of [31,737])for(const y of [31,225]){
      g.save();g.translate(x,y);g.rotate(PI/4);g.strokeRect(-13,-13,26,26);g.restore();
    }
    g.textAlign='center';g.textBaseline='middle';g.fillStyle='#ffda88';
    g.font='bold 174px "Kaiti SC","STKaiti","KaiTi","Songti SC",serif';
    g.shadowColor='#000';g.shadowBlur=6;g.shadowOffsetY=5;
    [...label].forEach((ch,j)=>g.fillText(ch,384+(1-j)*208,131));
    g.restore();
  });
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t;
}

// The wall batter, recessed door leaves, arch rings and roof ridge are defined
// in a separate local frame for each of the two diagonally opposed gates.
export function buildJinhuaFort(parent,nodes,assets,clock,low){
  const group=new T.Group();group.name='金华城 · 婺州双关';parent.add(group);
  group.add(masonry(nodes,assets));
  const wood=new Batch(),metal=new Batch(),ashlar=new Batch(),glaze=new Batch(),lamps=new Batch(),
    flags=new Batch(),windows=new Batch(),boards=new Batch(),lights=[];
  const beam=(p,x,y,z,w,h,d,c=oak)=>wood.box(p,x,y,z,w,h,d,c,2.7);
  const trim=(p,x,y,z,w,h,d,c=bronze)=>metal.box(p,x,y,z,w,h,d,c);
  const rock=(p,x,y,z,w,h,d,c=stone)=>ashlar.box(p,x,y,z,w,h,d,c,8.4);
  function plaque(p,x,y,z,w,k){
    const h=w/6;
    beam(p,x,y-h-.09,z-.142,w+.22,h*2+.18,.23,ink);
    boards.patch(p(x-w/2,y-h,z),p(x+w/2,y-h,z),p(x+w/2,y+h,z),p(x-w/2,y+h,z),0xffffff,0,(2-k)/3,1,(3-k)/3);
  }
  function light(p,x,top,z,r=.49){
    const y=top-2*r;
    const part=(a,b,w,d,c)=>metal.pole(p(x,y+a*r,z),p(x,y+b*r,z),r*w,r*d,c,low?5:8);
    lights.push(p(x,y,z));
    part(1.25,2.05,.075,.065,ink);part(-2.16,-1.22,.071,.152,pillar);
    for(const s of both)part(s*1.02,s*1.26,.61,.49,bronze);
    const n=low?3:6,f=t=>r*(.53+.5*sin(t*PI)**.73);
    for(let j=0;j<n;j++){
      const a=j/n,b=(j+1)/n;
      lamps.pole(p(x,y+(a*2-1)*r*1.08,z),p(x,y+(b*2-1)*r*1.08,z),f(a),f(b),0xffffff,low?6:10,[a,b]);
    }
  }
  function flag(p,x,top,z,w,h,c){
    beam(p,x,top,z,w+.45,.145,.148,ink);
    const n=low?4:8;
    for(let j=0;j<n;j++){
      const a=j/n,b=(j+1)/n;
      flags.patch(p(x-w/2,top-h*a,z),p(x+w/2,top-h*a,z),p(x+w/2,top-h*b,z),p(x-w/2,top-h*b,z),c,0,a,1,b);
    }
  }
  function roof(p,w,d,y,h,ridge,up,near=false,hallFloor=0){
    const n=near&&!low?7:3;
    for(const s of both){
      // The lower eaves end at a rectangular loft rather than a roof ridge.
      const point=(u,t,o,side)=>{
        const corner=abs(u)**5,skirt=corner*(1-t);
        const x=w+(ridge-w)*t+(hallFloor?.77:0)*skirt;
        const z=d*(1-t)+(hallFloor?.99:0)*skirt+(hallFloor===1?3*t:0);
        const curve=hallFloor===1?.87:.56;
        const rise=y+h*(curve+(1-curve)*t)*t+up*skirt+o;
        return p(s*x*(side?1:u),rise,s*z*(side?u:1));
      };
      const surface=(u,t,o=0)=>point(u,t,o,false);
      const flank=(u,t,o=0)=>point(u,t,o,true);
      for(const f of [surface,flank]){
        const size=f===surface?w:d,count=near?Math.ceil(size*(low?1.25:3.8)):10;
        for(let i=0;i<count;i++){
          const a=i*2/count-1,b=(i+1)*2/count-1;
          for(let j=0;j<n;j++){
            const t=j/n,q=(j+1)/n;
            glaze.patch(f(a,t),f(b,t),f(b,q),f(a,q),tile,a*size*.33,t*d*.42,b*size*.33,q*d*.42);
            if(near&&!low&&i%2===0)glaze.pole(f(a,t,.012),f(a,q,.012),.069,.055,0x65717a,4);
          }
          glaze.quad(f(a,0),f(b,0),f(b,0,-.24),f(a,0,-.24),verdigris);
          metal.quad(f(a,0,-.24),f(b,0,-.24),f(b,0,-.32),f(a,0,-.32),gold);
          wood.quad(f(a,0,-.32),f(b,0,-.32),f(b,.59,-.4-h*.46),f(a,.59,-.4-h*.46),ink);
        }
      }
      for(const side of both){
        for(let j=0;j<n;j++){
          const t=j/n,q=(j+1)/n;
          glaze.pole(surface(side,t,.101),surface(side,q,.101),.171,.164,verdigris,6);
          if(near)metal.pole(surface(side,t,.27),surface(side,q,.27),.035,.04,bronze,4);
        }
        const tip=surface(side,0,.08);
        metal.pole(tip,tip.clone().add(p(s*side*.38,.63,s*.18).sub(p(0,0,0))),.19,.023,gold,5);
        if(near&&!low)for(const t of [.095,.18,.265]){
          metal.pole(surface(side,t,.23),surface(side,t,.46),.114,.078,bronze,5);
          metal.pole(surface(side,t,.41),surface(side,t-.022,.57),.1,.046,gold,5);
        }
      }
      if(hallFloor!==1)metal.pole(p(s*(ridge-.42),y+h+.21,0),p(s*(ridge+.49),y+h+1.1,0),.28,.081,bronze,6);
    }
    if(hallFloor===1)return;
    beam(p,0,y+h-.075,0,ridge*2+.5,.43,.42,verdigris);
    trim(p,0,y+h+.35,0,ridge*2+.6,.085,.45,gold);
  }
  function gallery(p,w,base,z,h,bays,detailed=false){
    const step=w*2/bays;
    beam(p,0,base,z-.166,w*2,h,.33,oak);
    beam(p,0,base+h-.47,z+.03,w*2+.1,.47,.45,verdigris);
    trim(p,0,base+h-.09,z+.28,w*2+.2,.082,.082);
    for(let i=0;i<=bays;i++){
      const x=-w+i*step;
      beam(p,x,base,z+.14,.29,h,.31,pillar);
      if(detailed){
        trim(p,x,base+.14,z+.16,.33,.16,.32);
        beam(p,x,base+h-.67,z+.32,.66,.24,.5,oak);
        beam(p,x,base+h-.45,z+.53,1.01,.27,.61,verdigris);
      }
      if(i===bays)break;
      const a=x+.29,b=x+step-.29,y=base+.24*h,u=base+h-.69;
      windows.quad(p(a,y,z+.016),p(b,y,z+.016),p(b,u,z+.016),p(a,u,z+.016),i%3?0xffcf87:0xffaa5d);
      const k=detailed&&!low?4:2;
      for(let j=1;j<k;j++)beam(p,a+(b-a)*j/k,y,z+.071,.079,u-y,.113,ink);
      if(detailed){
        for(const yy of [y-.15,u-.43])beam(p,x+step*.5,yy,z+.1,step,.112,.15,ink);
        if(!low)for(const j of [.26,.74]){
          const ax=x+step*j;
          for(const sign of both){
            beam(p,ax+sign*step*.109,y+.41,z+.099,.055,u-y-.84,.086,oak);
            beam(p,ax,sign===1?u-.43:y+.41,z+.099,step*.232,.062,.086,oak);
          }
        }
      }
    }
  }
  const opposite=p=>(x,y,z)=>p(-x,y,-z);
  // Long wings of the riverside guild hall lie on the diagonal axis of
  // the old street. The roof profiles are also reachable by wall-jumping.
  const hall=frame(-80.69,0,22.49,-PI*.25-.0084),front=opposite(hall);
  const wing=(x,y,z)=>hall(x,y,z+1.69);
  for(const s of both){
    const center=s*17.6;
    const q=(x,y,z)=>wing(x+center,y,z);
    gallery(opposite(q),6.98,.03,3.95,5.53,5,true);
    roof(q,8.18,5.38,5.6,3.45,7.02,.36,true);
    const endWall=(x,y,z)=>wing(s*(24.62+z),y,-x*s);
    gallery(endWall,3.97,.02,0,5.65,3,true);
    for(const end of both)light(q,end*5.9,5.52,-4.85,.43);
    beam(q,0,5.31,0,14.55,.42,8.18,ink);
    beam(q,0,.02,0,14.15,5.48,7.79,oak);
  }
  gallery(wing,24.5,.015,3.98,5.5,18,true);
  // Rear lean-to continues under the lower eaves, exactly up to the
  // projecting edge that can be reached by jumping from either annex.
  glaze.patch(hall(-10.97,5.62,7.07),hall(10.97,5.62,7.07),
    hall(10.97,7.21,4.02),hall(-10.97,7.21,4.02),tile,0,0,7.3,1.2);
  beam(hall,0,5.31,7.01,21.94,.32,.154,verdigris);
  trim(hall,0,5.3,7.02,21.97,.071,.18);
  beam(hall,0,5.26,6.14,21.23,.21,1.72,ink);
  beam(hall,0,.02,.77,18,6.73,9.09,oak);
  beam(hall,0,4.91,1.98,22.6,1.58,6.61,ink);
  rock(front,0,-.06,3.72,18.44,.83,.51);
  for(const s of both){
    const q=(x,y,z)=>front(x+s*5.88,y,z);
    gallery(q,3.06,.68,3.81,5.31,2,true);
    beam(front,s*3,.07,4.12,.76,6.63,.73,pillar);
    rock(front,s*3,0,4.12,.93,.65,.86,pale);
    trim(front,s*3,.66,4.12,.88,.14,.85);
    light(front,s*4.53,6.39,5.08,.61);
    for(let j=0;j<6;j++){
      const x=s*(.23+j*.449);
      beam(front,x,.23,3.91,.441,5.92,.21,j%2?0x7a2d23:0x752a22);
      if(!low)for(let k=0;k<5;k++)
        metal.pole(front(x,1.1+k*.74,4.01),front(x,1.1+k*.74,4.13),.082,.062,gold,6);
    }
    for(const x of [9.47,12.41,25]){
      const p=x>10?x>20?4.58:4.42:3.98;
      const z=x>10?-1.69+p:p;
      wood.pole(front(x*s,.51,z),front(x*s,x>10?5.65:7.31,z),.39,.335,pillar,10);
      metal.pole(front(x*s,.45,z),front(x*s,.65,z),.483,.477,bronze,10);
      rock(front,x*s,0,z,1.02,.46,1.02,pale);
    }
    beam(hall,9.79*s,0,1.69,1.61,5.32,7.81,oak);
    beam(hall,9.66*s,5.3,1.68,1.22,2.52,6.83,ink);
    const side=(x,y,z)=>hall(s*(9+z),y,-s*x);
    gallery(side,3.78,.01,0,6.35,3);
  }
  beam(front,0,5.21,4.06,17.9,1.16,.59,verdigris);
  beam(front,0,6.24,4.27,19.5,.27,.58,oak);
  plaque(front,0,5.82,4.61,4.47,2);
  roof(hall,10.99,5.78,7.06,3.03,8.32,.96,true,1);
  for(const fn of [hall,front]){
    gallery(fn,8.34,10.03,3.01,3.29,6,true);
    const side=(x,y,z)=>fn(z+8.35,y,-x);
    gallery(side,3,10.03,0,3.31,2,true);
    for(const x of [-7,-3,3,7])light(fn,x,12.96,4.26,.391);
  }
  beam(hall,0,9.82,0,17.54,.5,6.52,ink);
  beam(hall,0,12.97,0,18.66,.34,7.25,ink);
  roof(hall,9.62,4.73,13.16,3.32,7.59,.94,true,2);

  function watch(p,y,main){
    const w=main?10.35:6.24;
    rock(p,0,y-.44,0,2*w+2.1,1.27,10.12);
    beam(p,0,y+.81,0,2*w,5.32,8,ink);
    for(const fn of [p,opposite(p)]){
      gallery(fn,w,y+.78,4.01,5.27,main?7:4);
      const side=(x,y,z)=>fn(w+z,y,-x);
      gallery(side,3.98,y+.78,0,5.27,3);
      if(main)for(const s of both)light(fn,s*(w-.79),y+5.68,4.92,.68);
    }
    roof(p,w+2.65,6.51,y+6.07,4.2,w-2.4,1.77);
    if(main){
      beam(p,0,y+9.37,0,13.68,4.58,5.68,oak);
      for(const fn of [p,opposite(p)])gallery(fn,6.84,y+9.52,2.92,4.31,5);
      roof(p,9.47,4.95,y+13.88,3.99,4.09,1.69);
    }
  }
  // Stone voussoirs follow the changing depth of each splayed opening.
  function gate(west){
    const p=west?frame(-151.3,15.9,-75.4,PI/4):frame(9.79,0,85.88,-PI*3/4);
    const z0=west?4.13:6.78,x0=west?.14:-.38,bottom=west?-.12:-.58;
    const radius=8.56,h=15.88;
    const face=(x,y,z)=>p(x+x0,y,z0-y*.106+z);
    const n=low?17:31;
    for(let j=0;j<n;j++){
      const a=(j+.026)*PI/n,b=(j+.974)*PI/n;
      const f=(angle,r,z)=>face(r*cos(angle),h+r*sin(angle),z);
      const w=j===(n-1)/2?2.06:1.58,r=radius+w,d=.72;
      ashlar.quad(f(a,radius,d),f(a,r,d),f(b,r,d),f(b,radius,d),j%2?0xadadab:0xc1b9a8);
      ashlar.quad(f(a,radius,d),f(b,radius,d),f(b,radius,-.21),f(a,radius,-.21),stone);
      ashlar.quad(f(a,r,d),f(b,r,d),f(b,r,-.24),f(a,r,-.24),pale);
      metal.quad(f(a,radius,d+.02),f(a,radius+.14,d+.02),f(b,radius+.14,d+.02),f(b,radius,d+.02),bronze);
    }
    // Doors are set into the contact plane, behind the deep stone reveal.
    for(const s of both){
      for(let i=0;i<9;i++){
        const x=(i+.5)*1.04;
        const edge=h+Math.sqrt(Math.max(0,radius*radius-(x-.55)**2));
        beam(p,s*x,bottom,-.178,1.03,edge-bottom+.22,.38,i%3?0x813320:0x743021);
        if(i<8)for(const dy of [2.9,7.8,12.7,17.6]){
          if(dy>=edge-.42)continue;
          metal.pole(p(s*x,dy,.19),p(s*x,dy,.42),.168,.113,gold,low?5:8);
        }
      }
      for(const y of [2.9,7.8,12.7,17.6])trim(p,s*4.29,y-.252,.098,8.48,.51,.22,ink);
      trim(p,s*.216,.1,.039,.326,23.98,.136,bronze);
      for(let i=0;i<13;i++){
        const y=h*i/13;
        rock(face,9.35*s,y,.28,1.6,h/13-.036,.93,i%2?pale:stone);
      }
      rock(face,s*9.36,h-.34,.47,2.09,.71,1.38,pale);
      rock(face,s*9.36,0,.44,2.18,1.63,1.31,stone);
      beam(face,s*11.28,1.64,.37,.79,h+10.65,.94,pillar);
      beam(face,s*9.46,14.5,.92,.27,.32,2.47,ink);
      light(face,s*9.46,14.53,2.07,.94);
      flag(face,s*11.67,west?23.8:25.4,1.12,2.66,13.65,0x932f21);
    }
    const deck=west?28.23:29.2;
    beam(face,0,deck-.66,.41,25.52,1.08,2.52,verdigris);
    plaque(face,0,deck-1.64,1.78,7.55,west?1:0);
    roof(face,13.06,3.31,deck+.5,2.37,10.6,1.22,west);
    watch((x,y,z)=>face(x,y,z-1.86),west?32.2:48.03,true);
  }
  gate(true);gate(false);

  function rampart(x,z,bearing,len,count,raised,beacon){
    const path=frame(x,0,z,bearing);
    const p=(x,y,z)=>path(x,y,z-.11*y);
    const high=48;
    for(const y of [raised?20:1.12,34.87,46.7]){
      rock(p,0,y,-.04,len,.6,.91,stone);
      rock(p,0,y+.6,.084,len,.11,.97,pale);
    }
    rock(p,0,47.82,-.59,len,1.39,2.81,stone);
    const n=Math.round(len/4.53),step=len/n;
    for(let j=0;j<n;j++){
      const u=step*(j+.5)-len*.5;
      rock(p,u,49.21,-.39,step*.59,1.55,1.22,0x929b9e);
      if(!low)rock(p,u,50.76,-.39,step*.64,.16,1.46,pale);
    }
    for(let i=0;i<count;i++){
      const u=len*((i+.5)/count-.5);
      const y=raised?21:.16;
      rock(p,u,y,.03,2.45,46.66-y,1.26,0x738089);
      rock(p,u,43.64,.45,3.36,3.12,1.32,stone);
      beam(p,u,38.64,1.31,.2,.27,1.72,ink);
      flag(p,u,38.69,1.98,3.84,14.56,i%3===2?0x274d4a:0x9d3222);
      if(!raised){
        beam(p,u,11.12,1.03,.27,.24,2.63,ink);
        light(p,u,11.12,2.22,.83);
      }
    }
    for(const v of beacon){
      const q=(x,y,z)=>path(x+v,high+y,z-.11*high);
      watch(q,0,false);
    }
  }
  rampart(-54.66,204.2,PI,208.06,6,false,[-69,43]);
  rampart(129.22,-6.57,-PI/2,152.91,5,false,[-58,40]);
  rampart(73.12,69.8,PI,112.11,3,false,[-24]);
  rampart(-5.91,148.22,-PI/2,112.18,3,false,[19]);
  rampart(-158.64,72,PI/2,264.74,7,true,[-77,42]);
  rampart(-3.18,-82.99,0,264.91,7,true,[-75,67]);

  const textured=new T.MeshBasicMaterial({...solid,map:assets.paper,toneMapped:false});
  for(const [batch,name,mat,cast] of [
    [ashlar,'雉堞与石拱',tinted(assets.brick,.046),true],
    [glaze,'歇山重檐',tinted(assets.roof,.026,.54),true],
    [wood,'廊柱与朱门',tinted(assets.wood,.013),true],
    [metal,'鎏金脊兽',new T.MeshStandardMaterial({...solid,metalness:.28,roughness:.39}),false],
    [lamps,'绢灯',brocade(),false],
    [windows,'窗纱',textured,false],
    [boards,'金华门额',new T.MeshBasicMaterial({...solid,map:plaques(),toneMapped:false}),false],
    [flags,'风中旌幡',pennant(clock),false]
  ]){
    const mesh=batch.mesh('婺垣 · '+name,mat);mesh.castShadow=cast;mesh.receiveShadow=true;group.add(mesh);
  }
  return lights;
}
