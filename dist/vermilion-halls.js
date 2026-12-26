import * as T from './vendor/three.module.js';
import {Batch,frame} from './snow-city-craft.js';

const V=(x,y,z)=>new T.Vector3(x,y,z);
const {PI,sin,cos,abs,ceil}=Math,both=[-1,1];
const gold=0xefbd61,amber=0xc58532,lapis=0x183247,teal=0x1d6564,jade=0x478f83,
  vermilion=0xbe3320,red=0x982219,ox=0x651c16,black=0x311715,
  snow=0xfff7e4,marble=0xd8d3c9,ash=0x85888c;

function tint(map,roughness,formula,extra=''){
  const mat=new T.MeshStandardMaterial({map,vertexColors:true,roughness,side:T.DoubleSide});
  mat.onBeforeCompile=s=>{
    s.vertexShader='varying vec3 hallPoint;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nhallPoint=position;');
    s.fragmentShader='varying vec3 hallPoint;\n'+s.fragmentShader.replace('#include <map_fragment>',formula)
      .replace('#include <opaque_fragment>',extra+'\n#include <opaque_fragment>');
  };
  return mat;
}

// In roof space u is the distance along the ridge, v runs down the slope.
// The glazed ribs and the flared overlap between two courses fade separately
// when foreshortening would reduce a row of tiles to less than one pixel.
function glazedTiles(map){
  const m=tint(map,.54,`
    vec2 q=vMapUv*vec2(1.84,2.71);
    vec2 vis=1.-smoothstep(vec2(.26),vec2(.81),max(abs(dFdx(q)),abs(dFdy(q))));
    float u=2.*fract(q.x)-1.;
    float cap=sqrt(max(0.,1.-u*u*3.96));
    float belly=1.-smoothstep(.035,.14,fract(q.y));
    vec3 tile=texture2D(map,vec2(q.x/6.,.866*fract(-q.y/14.)+.092)).rgb;
    float roll=mix(.39,cap,vis.x);
    float joinery=mix(.084,belly,vis.y);
    float sun=.5-.5*sin(q.x*6.2831853);
    float patina=texture2D(map,vec2(vMapUv.x*.037,vMapUv.y*.089)).r;
    float form=.38+.78*roll-.25*joinery+.23*(sun-.5)*vis.x;
    float height=.046*roll+.011*joinery+.034*tile.r;
    diffuseColor.rgb*=vec3(1.,.84,.62)*form*(.61+tile.r*2.76+patina*4.2);
  `, 'outgoingLight+=.044*diffuseColor.rgb;');
  const tintShader=m.onBeforeCompile;
  m.onBeforeCompile=s=>{
    tintShader(s);
    s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_maps>',`
      vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
      vec3 ax=cross(dy,normal),ay=cross(normal,dx);
      float det=dot(dx,ax);
      vec3 tilt=sign(det)*(dFdx(height)*ax+dFdy(height)*ay)/max(abs(det),1.e-8);
      normal=normalize(normal-tilt*inversesqrt(1.+dot(tilt,tilt)));
    `);
  };
  return m;
}

function join(model,b,art,tick){
  const plaster=tint(art.grain,.74,`
    float coarse=texture2D(map,vMapUv).r,fine=texture2D(map,vMapUv*4.1).g;
    vec2 local=vec2(hallPoint.x+hallPoint.z,hallPoint.y);
    vec2 block=local/vec2(1.56,.69);
    block.x+=.5*mod(floor(block.y),2.);
    vec2 edge=.5-abs(fract(block)-.5);
    vec2 seam=1.-smoothstep(vec2(.0),max(vec2(.027),fwidth(block)),edge);
    float wear=texture2D(map,local*.065).g;
    float weather=texture2D(map,local*vec2(.21,.048)).g;
    float shade=.88+.12*smoothstep(.13,.61,wear);
    float lip=fract(hallPoint.y/3.);
    float terrace=mix(1.,.53+.43*smoothstep(.0,.21,lip)*(1.-smoothstep(.78,.98,lip)),step(hallPoint.z,-65.5));
    float paint=smoothstep(1.25,2.74,hallPoint.y)*(1.-smoothstep(10.74,11.5,hallPoint.y));
    float wall=mix(.65,1.,paint);
    float slabs=(1.-.13*max(seam.x,seam.y)*clamp(1.-fwidth(block.y),0.,1.));
    diffuseColor.rgb*=(.29+.34*coarse+.57*fine+.47*weather)*shade*terrace*wall*slabs;

  `);
  const timber=tint(art.wood,.49,`
    vec3 knots=texture2D(map,vMapUv).rgb;
    float stain=texture2D(map,vec2((hallPoint.x+hallPoint.z)*.42,hallPoint.y*.14)).g;
    float fade=.42+.56*smoothstep(.03,.4,vMapUv.y)*(1.-smoothstep(.72,1.,vMapUv.y));
    diffuseColor.rgb*=(.44+2.26*knots.r+1.83*stain)*fade;
  `,'outgoingLight+=vec3(.061,.032,.016)*diffuseColor.rgb;');
  const gilt=tint(art.relief,.45,`
    float chip=texture2D(map,vMapUv).r;
    float border=.56+.44*smoothstep(.0,.1,min(vMapUv.y,1.-vMapUv.y));
    diffuseColor.rgb*=(.51+chip*3.86)*border;
  `,'outgoingLight+=diffuseColor.rgb*.062;');
  const carving=tint(art.dragons,.56,`
    vec3 stone=texture2D(map,vMapUv).rgb;
    diffuseColor.rgb*=stone*vec3(2.95,2.78,2.49);
  `,'outgoingLight+=diffuseColor.rgb*.16;');
  const screen=tint(art.paper,.64,`
    vec2 reveal=smoothstep(vec2(.0),vec2(.31,.45),1.-abs(vMapUv-1.));
    float light=.12+.56*reveal.x*reveal.y*(1.-.51*smoothstep(.6,1.88,vMapUv.y));
    diffuseColor.rgb*=texture2D(map,vMapUv).rgb*light;
  `,'outgoingLight+=diffuseColor.rgb*vec3(.66,.81,.49);');
  const silk=tint(art.dragons,.84,`
    vec2 q=vMapUv;
    float d=length(vec2(q.x-.5,(q.y-.6)*3.14));
    vec3 crest=texture2D(map,vec2(q.x,(q.y-.6)*3.14+.5)).rgb;
    vec2 edge=abs(q-.5);
    float seam=max(edge.x,edge.y*3.14-1.07);
    float cord=smoothstep(.423,.43,seam)*(1.-smoothstep(.461,.467,seam));
    vec3 embroidery=vec3(.91,.53,.139);
    vec3 dyed=vec3(.79,.019,.008)*(.81+.19*sin(q.x*15.7));
    float thread=1.-smoothstep(.004,.016,abs(seam-.387));
    vec3 brocade=mix(dyed,embroidery,max(thread*.67,cord));
    vec3 design=mix(vec3(.079,.014,.007),embroidery,smoothstep(.022,.27,crest.r));
    diffuseColor.rgb=mix(brocade,design,1.-smoothstep(.369,.384,d));
    diffuseColor.rgb=mix(diffuseColor.rgb,embroidery,1.-smoothstep(.009,.021,abs(d-.367)));
  `,'outgoingLight+=diffuseColor.rgb*vec3(.39,.45,.41);');
  const dye=silk.onBeforeCompile;
  silk.onBeforeCompile=s=>{
    dye(s);s.uniforms.silkTime=tick;
    s.vertexShader='uniform float silkTime;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float bend=pow(1.-uv.y,1.45);
      float wind=position.z*.58+silkTime*2.87+position.y*1.42;
      vec3 outward=abs(position.z)>60.?vec3(0.,0.,-sign(position.z)):vec3(-sign(position.x),0.,0.);
      vec3 drift=vec3(outward.z,0.,-outward.x);
      transformed+=bend*(outward*(.47+.39*cos(wind))+.37*drift*sin(wind+3.*uv.x)+vec3(0.,.127*sin(wind*1.21),0.));
    `);
  };
  const finishes={tiles:['琉璃',glazedTiles(art.roof)],wall:['丹墀',plaster],wood:['朱漆',timber],
    trim:['和玺',gilt],seal:['御道',carving],window:['槅扇',screen],silk:['龙旌',silk]};
  for(const [id,[name,mat]] of Object.entries(finishes)){
    // The map_fragment source differs even between variants sharing tint().
    mat.customProgramCacheKey=()=> 'vermilion-'+id;
    const mesh=b[id].mesh('承天玉阙 · '+name,mat);
    mesh.castShadow=!b.low&&['tiles','wall','wood'].includes(id);
    mesh.receiveShadow=!b.low;
    model.add(mesh);
  }
}

function face(batch,P,x,y,z,w,h,tint,u=1,v=1){
  batch.quad(P(x-w/2,y,z),P(x+w/2,y,z),P(x+w/2,y+h,z),P(x-w/2,y+h,z),tint,u,v);
}

// Hip roofs are built as four curved fans. For a lower, truncated eave
// the inner perimeter vanishes into the belt of the storey above.
function roof(b,P,w,d,h,rise,{cut=0,detail=1,tone=0xe7a539}={}){
  const span=w-d,hero=detail===2,easy=detail===0;
  const rows=easy?2:b.low?4:6;
  const curl=easy?.56:hero?2.12:1.29;
  const ridge=h+rise;
  for(let side=0;side<4;side++){
    const dir=side<2?1:-1,across=side%2===0;
    const point=(u,v,delta=0)=>{
      const r=v*d,s=span+r;
      const z=h+rise*Math.max(0,1-v)**1.68+curl*abs(u)**5*v**3;
      return across?P(dir*s*u,z+delta,dir*r):P(dir*s,z+delta,-dir*r*u);
    };
    const width=across?w:d,deep=hero?.78:.48;
    const n=easy?6:Math.max(8,ceil(width/(b.low?2.85:1.57))*2);
    for(let i=0;i<n;i++){
      const a=2*i/n-1,c=2*(i+1)/n-1;
      for(let j=0;j<rows;j++){
        const p=cut+(1-cut)*j/rows,q=cut+(1-cut)*(j+1)/rows;
        b.tiles.patch(point(a,p),point(c,p),point(c,q),point(a,q),tone,a*width,p*d,c*width,q*d);
      }
      const band=(lo,hi,color)=>b.trim.quad(point(a,1,lo),point(c,1,lo),point(c,1,hi),point(a,1,hi),color,2,.33);
      band(-deep,-.17,teal);band(-.17,.047,gold);
      if(!easy){
        band(-deep-.088,-deep,amber);
        b.trim.quad(point(a,1,-deep),point(c,1,-deep),point(c,.66,-deep-1.76),point(a,.66,-deep-1.76),ox);
      }
    }
    if(easy)continue;
    if(across && side===0 && (hero||w>58)){
      // Rows of glazed end caps give the eave a broken, gilded silhouette.
      const half=ceil(width/.549);
      for(let j=-half;j<half;j++){
        const a=(j+.5)/half;
        const cap=(du,dy,dz)=>point(a+du/width,1+dz/d,dy);
        if(!b.low||j%2===0){
          const n=b.low?4:6;
          for(let i=0;i<n;i++){
            const A=PI*2*i/n,B=PI*2*(i+1)/n;
            b.trim.quad(cap(.205*cos(A),.205*sin(A)-.013,.11),cap(.205*cos(B),.205*sin(B)-.013,.11),
              cap(.117*cos(B),.117*sin(B)-.013,.16),cap(.117*cos(A),.117*sin(A)-.013,.16),i<n/2?gold:amber);
          }
        }
        if(!b.low&&hero){
          // Real raised ridges on the main palace break up reflected light at
          // grazing angles where the compressed tile pattern can no longer resolve.
          for(let k=0;k<rows;k++){
            const v=cut+(1-cut)*k/rows,t=cut+(1-cut)*(k+1)/rows;
            for(const edge of both){
              const u=a+edge*.161/width;
              b.trim.quad(point(a,v,.15),point(a,t,.15),point(u,t,.022),point(u,v,.022),edge<0?0xeca938:0x91521c);
            }
          }
        }
        if(!b.low&&j%2===0){
          b.trim.quad(point(a-.118/width,1,-deep),point(a+.118/width,1,-deep),
            point(a+.118/width,.66,-deep-1.77),point(a-.118/width,.66,-deep-1.77),0x9a552f);
        }
      }
    }
    const run=hero?13:6;
    for(let j=0;j<run;j++){
      const a=cut+(1-cut)*j/run,c=cut+(1-cut)*(j+1)/run;
      const r=hero?.251:.165;
      b.trim.pole(point(1,a,.089),point(1,c,.089),r,r,amber,5);
      if(hero&&!b.low&&j>=run-7){
        const root=point(1,a,.22),head=point(1,a+.014,.66);
        b.trim.pole(root,head,.17,.115,gold,5);
        b.trim.pole(head,point(1,a+.008,.97),.128,.019,gold,4);
      }
    }
    const tip=point(1,1,.04);
    b.trim.pole(tip,point(1,1.035,hero?1.1:.65),hero?.39:.22,.067,gold,6);
    if(!b.low){
      const bell=point(.94,.987,-1.56);
      b.trim.pole(point(.94,.987,-.52),bell,.029,.029,amber,4);
      b.trim.pole(bell,point(.94,.987,-1.92),.122,.19,gold,6);
    }
  }
  if(cut>0)return;
  if(span<.2){
    b.trim.pole(P(0,ridge,0),P(0,ridge+2.52,0),.59,.057,gold,8);
    return;
  }
  b.trim.box(P,0,ridge-.13,0,span*2+.44,hero?1.02:.67,.73,amber,1.63);
  if(hero)for(const s of both){
    b.trim.box(P,0,ridge+.18,s*.37,span*2+.45,.12,.11,gold);
    for(let j=-Math.floor(span);j<=Math.floor(span);j++)b.trim.box(P,j,ridge+.32,s*.375,.14,.38,.13,0x844313);
  }
  if(!easy){
    b.trim.box(P,0,ridge+(hero?.83:.46),0,span*2+.76,.22,.83,gold);
    for(const s of both){
      const k=hero?1:.59;
      const at=(a,y,z=0)=>P(s*(span+k*a),ridge+k*y,z);
      b.trim.pole(at(-.36,.44),at(.14,2.02),.84*k,.5*k,amber,8);
      b.trim.pole(at(.14,2.02),at(-.58,3.16),.57*k,.113*k,gold,6);
      b.trim.pole(at(-.58,3.16),at(-1.26,2.92),.21*k,.023*k,gold,5);
      for(const t of both)b.trim.pole(at(.31,1.44,.27*t),at(.94,2.16,.64*t),.251*k,.044*k,gold,5);
    }
  }
}

function banner(b,P,x,y,z,w){
  const height=w*3.14;
  b.trim.pole(P(x-w*.61,y,z),P(x+w*.61,y,z),.084,.084,gold);
  const at=(u,v)=>P(x+w*(u-.5),y-(1-v)*height,z+.128*sin(u*PI*5));
  const n=b.low?4:9;
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){
    const u=i/n,v=j/n,a=u+1/n,c=v+1/n;
    b.silk.patch(at(u,v),at(a,v),at(a,c),at(u,c),0xffffff,u,v,a,c);
  }
}

// Interlocking arms project out past the capitals. Smaller intermediate
// brackets follow the same load path between column centres.
function bracket(b,P,x,y,z,s,hero){
  const block=(dx,h,off,w,r,d,tone)=>b.trim.box(P,x+dx*s,y+h*s,z+off*s,w*s,r*s,d*s,tone);
  block(0,0,0,.89,.35,.97,lapis);
  block(0,.31,.19,1.63,.38,1.3,teal);
  block(0,.68,.43,.46,.35,2.1,jade);
  block(0,.87,.94,2.16,.37,.66,teal);
  if(!b.low||hero)for(const hand of both){
    block(.71*hand,.68,.39,.41,.5,.67,amber);
    block(.84*hand,1.19,.91,.48,.3,1.62,jade);
    if(hero)b.trim.pole(P(x+hand*.24*s,y+.21*s,z),P(x+hand*1.49*s,y+1.53*s,z+1.39*s),.23*s,.18*s,teal,5);
  }
}

function gallery(b,P,w,z,y,h,n,hero=false){
  const dx=2*w/n,top=y+h,s=hero?1.33:.8;
  b.wood.box(P,0,top-2.42*s,z,w*2+1.7,1.15*s,.68,lapis,2.86);
  b.trim.box(P,0,top-.93*s,z+1.19*s,w*2+2.92,.44*s,1.1,teal,1.55);
  for(const v of [-2.42,-1.37,-.59])b.trim.box(P,0,top+v*s,z+(v< -1?.415:1.73)*s,w*2+1.9,.107*s,.14,gold);
  for(let i=0;i<=n;i++){
    const x=dx*i-w,r=hero?.62:.345;
    const post=(a,d,q,u,c)=>b.wood.pole(P(x,y+a,z),P(x,y+a+d,z),q*r,u*r,c,b.low?7:11);
    post(0,h-2.1*s,1,.89,vermilion);
    post(0,.33*s,1.58,1.41,marble);
    post(.33*s,.28*s,1.21,1.04,amber);
    post(h-2.69*s,.25*s,1.04,1.08,gold);
    if(hero||!b.low||i%2===0)bracket(b,P,x,top-2.39*s,z,s,hero);
    if(i===n)continue;
    const cx=x+dx*.5;
    face(b.window,P,cx,y+1.45*s,z-2.24,dx-.51,h-4.34*s,i%3===1?0xc68d68:0x985230,2,2);
    for(const j of [-1,0,1]){
      b.wood.box(P,cx+j*dx*.343,y,z-2.15,.14*s,h-2.16*s,.18,ox);
      if(hero)b.trim.box(P,cx+j*dx*.343,y+.6,z-2.04,.065,1.15,.094,gold);
    }
    for(const hh of [1.39*s,h-2.94*s])b.wood.box(P,cx,y+hh,z-2.11,dx-.17,.176*s,.3,vermilion);
    const t=top-1.82*s;
    face(b.trim,P,cx,t-.38*s,z+.371,dx-1.12,.77*s,jade);
    if(hero||!b.low){
      for(const k of both){
        const a=P(cx,t+.39*s*k,z+.43),c=P(cx,t-.39*s*k,z+.43);
        const end=P(cx+dx*.215*k,t,z+.43);
        b.trim.pole(a,end,.057,.057,gold,4);
        b.trim.pole(end,c,.057,.057,gold,4);
      }
    }
    if(hero)bracket(b,P,cx,top-1.68*s,z,.86,false);
  }
}

function balustrade(b,P,x0,x1,z,h,n){
  const span=(x1-x0)/n;
  b.wall.box(P,(x1+x0)*.5,h+.25,z,x1-x0,.61,.19,marble);
  b.wall.box(P,(x1+x0)*.5,h+.91,z,x1-x0,.15,.21,snow);
  for(let i=0;i<=n;i++){
    const x=x0+i*span;
    b.wall.box(P,x,h,z,.336,1.28,.34,snow);
    b.wall.pole(P(x,h+1.29,z),P(x,h+1.67,z),.24,.066,marble,b.low?4:7);
    if(!b.low&&i<n){
      face(b.trim,P,x+.5*span,h+.32,z+.117,span-.54,.47,marble);
      for(const t of [.27,.73])b.wall.box(P,x+t*span,h+.84,z,.123,.17,.143,snow);
    }
  }
}

function terrace(b,P){
  for(let tier=0;tier<3;tier++){
    const y=3*tier,z=39-4.5*tier,w=44-2.3*tier;
    b.wall.box(P,0,y-.23,-5,w*2,3.23,2*(z+.5),marble,3.23);
    b.wall.box(P,0,y+2.67,-5,w*2+.84,.33,2*(z+1),snow,2);
    face(b.trim,P,0,y+.15,z-4.43,2*w,2.51,snow,ceil(w/1.72),1);
    for(const t of both){
      balustrade(b,P,t*11.66,t*w,z-4.3,y+3,13-tier);
      for(let i=0;i<15;i++){
        b.wall.box(P,7.58*t,y+i*.2,z-.15-i*.3,7.13,.2,.34,i%3===0?marble:snow,2);
      }
      for(const edge of [3.96,11.24]){
        const at=(v,h)=>P(t*edge,y+h+3*v,z-4.5*v);
        b.wall.pole(at(0,.063),at(1,.063),.47,.47,snow,5);
        b.wall.pole(at(0,1.16),at(1,1.16),.107,.107,snow,6);
        for(let j=0;j<4;j++)b.wall.pole(at(j/4,.1),at(j/4,1.34),.173,.175,snow,6);
      }
    }
    const ramp=(x,k,h=0)=>P(x,y+3*k+h,z-4.5*k);
    b.wall.quad(ramp(-4,0),ramp(4,0),ramp(4,1),ramp(-4,1),marble,1.6,2.1);
    for(const s of both)b.trim.pole(ramp(3.49*s,0,.08),ramp(3.49*s,1,.08),.075,.075,amber,6);
    b.seal.quad(ramp(-2.68,0,.03),ramp(2.68,0,.03),ramp(2.68,1,.03),ramp(-2.68,1,.03),snow);
  }
}

function censers(b,P){
  for(const side of both){
    const Q=(x,h,z)=>P(x+side*17,h,z+36);
    // Cast bronze censer with three feet and a pair of upturned handles.
    b.wall.box(Q,0,-.08,0,4.09,.39,4.09,marble,2);
    b.wall.box(Q,0,.31,0,3.53,.17,3.53,snow);
    for(let j=0;j<3;j++){
      const a=j*PI*2/3+.34;
      b.trim.pole(Q(1.02*sin(a),.48,1.02*cos(a)),Q(1.25*sin(a),1.55,1.25*cos(a)),.166,.287,teal,7);
    }
    for(const [h,k,r,t,color] of [[1.19,1.71,.67,1.48,teal],[1.71,2.24,1.48,1.37,0x285452],
      [2.24,2.39,1.37,1.55,gold],[2.39,2.58,1.51,1.39,lapis],[2.58,3,1.39,.66,teal],[3,3.12,.66,.73,amber],[3.12,3.76,.47,.04,gold]]){
      b.trim.pole(Q(0,h,0),Q(0,k,0),r,t,color,b.low?8:14);
    }
    for(const u of both){
      b.trim.pole(Q(u*1.28,1.87,0),Q(u*1.96,2.25,0),.194,.12,teal,6);
      b.trim.pole(Q(u*1.96,2.25,0),Q(u*1.86,3.12,0),.14,.19,teal,6);
      b.trim.pole(Q(u*1.86,3.12,0),Q(u*2.12,3.28,0),.19,.04,gold,6);
    }
  }
}

function throne(b){
  const P=frame(0,0,-105,0);
  terrace(b,P);censers(b,P);
  b.wall.box(P,0,9,0,64,11,24,red,5);
  gallery(b,P,31.9,14.4,9,11,11,true);
  roof(b,P,37.6,19.9,20,10.4,{cut:.51,detail:2});
  b.wood.box(P,0,18,0,62,8.7,22.6,ox,3.35);
  gallery(b,P,30.8,13.61,19.29,7.67,11);
  roof(b,P,35.6,17.2,26.97,9.12,{detail:2,tone:0xf0b544});

  // The upper beam frames a carved disk. The double spiral gilt posts
  // and the long silk streamers flank the open bay of the throne room.
  b.wood.box(P,0,9,12.57,5.62,7.56,.33,black);
  b.trim.box(P,0,19.72,16.42,5.67,5.68,.43,gold);
  b.seal.box(P,0,19.9,16.69,5.3,5.31,.15,snow);
  for(const s of both){
    for(const u of [2.9,8.7]){
      const point=(t,p)=>P(s*(u+.658*cos(12.1*t+p)),10.13+6.12*t,14.4+.659*sin(12.1*t+p));
      const steps=b.low?20:38;
      for(let i=0;i<steps;i++)for(const p of [0,PI]){
        b.trim.pole(point(i/steps,p),point((i+1)/steps,p),.061,.067,gold,4);
      }
    }
    banner(b,P,s*17.4,16.55,15.3,2.37);
    banner(b,P,s*29,16.55,15.3,2.37);
  }
}

function tower(b,x,z,yaw,height,levels,scale=1){
  const F=frame(x,0,z,yaw),P=(x,h,z)=>F(x*scale,h*scale,z*scale);
  const h=height/scale;
  b.wall.box(P,0,-6,0,17.9,h+6,17.9,red,3.41);
  for(const [y,w,color] of [[0,18.54,ash],[h-.57,18.95,marble],[h,18.56,snow]])b.wall.box(P,0,y,0,w,.53,w,color);
  for(let i=0;i<levels;i++){
    const r=7.98-i*.94,floor=h+.51+i*6.7;
    b.wood.box(P,0,floor,0,r*2,7.29,2*(r-2.34),ox,3);
    b.wood.box(P,0,floor+.11,0,r*1.38,6.1,2*r-.62,red,2);
    // End walls are closed separately so neither set of screens is hidden.
    for(const a of both){
      const Q=(x,y,z)=>P(x*a,y,z*a);
      face(b.window,Q,0,floor+1.14,r-.24,r*1.42,3.33,0xcb9864,5,2);
      const end=(x,y,z)=>P(z*a,y,-x*a);
      face(b.window,end,0,floor+1.24,r+.015,r*1.24,3.1,0xa86744,5,2);
      for(let j=-2;j<=2;j++){
        const u=j*.489*r;
        b.wood.pole(Q(u,floor,r),Q(u,floor+5.61,r),.29,.267,vermilion,7);
        if(abs(j)<2)b.wood.pole(end(u,floor,r+.27),end(u,floor+5.61,r+.27),.29,.267,vermilion,7);
        if(a===1&&!b.low)bracket(b,P,u,floor+4.83,r,.69,false);
      }
      for(const Q of [(x,y,z)=>P(x*a,y,z*a),end]){
        b.trim.box(Q,0,floor+4.54,r,2*r+.62,1.21,.79,teal);
        b.trim.box(Q,0,floor+4.55,r,2*r+.7,.095,.91,gold);
      }
    }
    const last=i===levels-1;
    roof(b,P,r+2.7,r+2.14,floor+6.02,last?6.28:4.42,{cut:last?0:.53,tone:i===0?0xd79035:0xebaf47});
  }
}

function wings(b,s){
  const P=frame(s*37,0,0,-s*PI/2);
  b.wall.box(P,0,-6,0,129,6.48,16,ash,3);
  b.wall.box(P,0,.45,0,129,.49,16.14,marble,4);
  b.wood.box(P,0,.93,-1.46,129,6.1,8.15,red,4);
  gallery(b,P,63,5,.92,6.76,26);
  roof(b,P,65,8.17,7.71,3.47,{tone:0xc89140});
  for(const j of [-1,1]){
    tower(b,43*s,j*49,-s*PI/2,7,2,.97);
    const Q=frame(s*48,6.85,j*28,-s*PI/2+j*s*.19);
    b.wall.box(Q,0,-6.87,0,23,11.48,9,red,4);
    roof(b,Q,14.55,6.58,5.24,4.11,{detail:0});
    for(const t of [-1,1])banner(b,P,j*25+t*7,6.47,5.84,1.47);
  }
  tower(b,47*s,0,-s*PI/2,9.2,3,1.13);
  // Wall and piers close the water channel where it runs under the galleries.
  b.wall.box(P,0,-6,7.37,18,6.69,1.46,0x515464,2.74);
  for(let j=-1;j<=1;j++){
    const u=j*5.15;
    b.wood.box(P,u,-5.96,8.11,4.61,4.53,.08,0x170e0b);
    for(let k=-2;k<=2;k++)b.trim.box(P,u+k*.79,-5.9,8.18,.146,4.59,.135,black);
  }
}

function meridian(b){
  const P=frame(0,0,74,PI);
  b.wall.box(P,0,-6,0,111,17.86,22,red,4.22);
  b.wall.box(P,0,0,0,111.3,1.19,22.36,ash,2.44);
  b.wall.box(P,0,11.32,0,111.6,.67,22.79,marble);
  for(const y of [1.13,11.16]){
    b.trim.box(P,0,y,11.17,110,.18,.59,amber);
    b.wall.box(P,0,y-.21,11.13,110,.18,.39,ash);
  }
  balustrade(b,P,-37.8,37.8,10.97,11.97,31);
  for(const x of [-15,0,15]){
    const r=x===0?4.78:3.64,h=x===0?5.19:4.23;
    const point=(a,d,depth)=>P(x+cos(a)*d,h+sin(a)*d,depth);
    const n=b.low?12:28;
    for(let i=0;i<n;i++){
      const a=i*PI/n,c=(i+1)*PI/n;
      b.wall.quad(point(a,r,11.46),point(c,r,11.46),point(c,r+.62,11.46),point(a,r+.62,11.46),i%2?marble:snow);
      b.wood.quad(point(a,r,11.461),point(c,r,11.461),point(c,r-.36,11.28),point(a,r-.36,11.28),black);
      b.wood.quad(point(a,r-.36,11.28),point(c,r-.36,11.28),P(x,h,11.28),P(x,h,11.28),ox);
    }
    face(b.wood,P,x,0,11.24,r*2,h,ox,4,3);
    for(const s of both){
      b.wall.box(P,x+s*(r+.31),0,11.24,.62,h,.44,marble);
      b.wood.box(P,x+s*(r-.18),0,11.37,.36,h,.19,black);
      const len=r-.39;
      const pin=(k,m)=>P(s*1.09+m*cos(k*PI/6),2.04+m*sin(k*PI/6),11.42);
      for(let k=0;k<12;k++){
        b.trim.pole(pin(k,.302),pin(k+1,.302),.067,.067,gold,5);
      }
      b.trim.box(P,s*1.09,2.27,11.41,.26,.31,.27,amber);
      b.wood.box(P,x+s*len/2,0,11.28,len-.063,h+.34,.09,red,3);
      for(let i=0;i<7;i++)for(let j=0;j<6;j++){
        const y=.68+i*h/7;
        if(!b.low||j%2===0)face(b.trim,P,x+s*(j+.5)*len/6,y,11.357,.111,.13,gold);
      }
    }
  }
  const G=frame(0,12,74,PI);
  b.wood.box(G,0,0,0,46,8.11,10,ox,3);
  gallery(b,G,22.91,7.32,0,8,9);
  roof(b,G,26.4,10.32,8.12,6.62,{detail:2});
  for(const s of both){
    tower(b,35.4*s,76,PI,11.93,1,.9);
    banner(b,P,8.25*s,10.82,11.89,3.03);
    banner(b,P,23.9*s,10.82,11.89,3.03);
  }
}

function skyline(b){
  for(const s of both){
    b.wall.box(V,s*82,-7,0,42,16,206,red);
    for(let j=-3;j<=3;j++){
      const z=29*j+s*3,h=13.4+6.32*cos(5.46*j+s);
      const Q=frame((71+sin(j)*7)*s,0,z,-s*PI/2);
      b.wood.box(Q,0,0,0,28,h+1,17.54,ox,4.52);
      roof(b,Q,17.42,10.76,h+1.03,6.42,{detail:0});
      if(j%2===0)roof(b,Q,17.92,11.66,h-3.68,5.11,{detail:0,cut:.56});
    }
    for(let j=-2;j<=2;j++){
      const Q=frame(j*33,0,s*141,s>0?PI:0);
      const h=20+7*cos(1.3*j+s);
      b.wall.box(Q,0,-7,0,34,h+7.39,21,ox,8);
      roof(b,Q,21.14,13,h,7.83,{detail:0});
    }
    tower(b,56*s,-85,-s*.57,13,3,1.24);
  }
}

export function buildHalls(model,assets,tick,low){
  const b={low,tiles:new Batch(),wall:new Batch(),wood:new Batch(),trim:new Batch(),
    window:new Batch(),seal:new Batch(),silk:new Batch()};
  // Low aprons close the recesses around the ceremonial steps without
  // extending the central playable paving over the canal.
  b.wall.box(V,0,-1.05,-74,128,1,16.4,ash,3.3);
  b.wall.box(V,0,-1.05,66,128,1,12.4,ash,3.3);
  throne(b);
  for(const side of both)wings(b,side);
  meridian(b);
  skyline(b);
  join(model,b,assets,tick);
  return {};
}
