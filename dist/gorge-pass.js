import * as T from './vendor/three.module.js';
import {Batch,frame} from './snow-city-craft.js';

const {PI,sin,cos,abs}=Math;
const bronze=0xa37948,gilt=0xe2b868,iron=0x363736,ebony=0x432b21,
  lacquer=0x9f3826,verdigris=0x34645b,clay=0x51626b;
const base={side:T.DoubleSide,vertexColors:true};

// A woven sun and paired peaks. The same crest is readable on either face.
function standard(clock){
  let map;
  if(typeof document!=='undefined'){
    const c=document.createElement('canvas');c.width=384;c.height=896;
    const g=c.getContext('2d');
    const dye=g.createLinearGradient(0,0,0,896);
    dye.addColorStop(0,'#70251c');dye.addColorStop(.32,'#bb3e26');
    dye.addColorStop(.69,'#aa321e');dye.addColorStop(1,'#58201d');
    g.fillStyle=dye;g.fillRect(0,0,384,896);
    const path=(points,color,width)=>{
      g.beginPath();for(const v of points)g.lineTo(...v);
      if(width){g.lineWidth=width;g.strokeStyle=color;g.stroke();}
      else {g.fillStyle=color;g.fill();}
    };
    const gold='#ecc07a';
    for(const d of [11,23,36]){
      g.strokeStyle=gold;g.lineWidth=d===23?7:2;
      g.strokeRect(d,d,384-2*d,896-2*d);
    }
    for(const s of [-1,1]){
      g.save();g.translate(192,0);g.scale(s,1);
      path([[0,95],[133,222],[133,496],[0,637]],gold,7);
      path([[0,107],[124,225],[124,493],[0,622]],gold,2);
      path([[0,257],[62,369],[88,330],[114,416],[58,389],[0,319]],gold);
      path([[0,339],[44,400],[62,427],[33,407],[0,405]],gold);
      for(let j=0;j<3;j++)path([[0,437+25*j],[60,437+25*j],[72,425+25*j],[92,425+25*j]],gold,6);
      for(let i=0;i<3;i++)path([[0,701+i*39],[95,642+i*39],[0,680+i*39]],gold);
      g.restore();
    }
    g.beginPath();g.arc(192,214,31,0,2*PI);g.fillStyle=gold;g.fill();
    map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  }else map=new T.Texture();
  const m=new T.MeshStandardMaterial({...base,map,roughness:.89});
  m.onBeforeCompile=s=>{
    s.uniforms.clothClock=clock;
    s.vertexShader='uniform float clothClock;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float loose=1.-uv.y;
      float gust=2.3*clothClock+position.z*.83+position.x*.31-4.6*loose;
      transformed.x+=loose*(.21+.14*sin(1.21*gust));
      transformed.z+=loose*(.32*sin(gust)+.093*cos(3.*gust+uv.x*5.));
      transformed.y+=loose*.075*cos(gust*1.1+uv.x*2.);
    `);
    s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      float fibre=sin(113.*vMapUv.x)*sin(vMapUv.y*347.);
      float fold=.79+.16*sin(18.*vMapUv.x+vMapUv.y)+.053*fibre;
      float loss=.009+.013*abs(sin(57.*vMapUv.x)-cos(126.*vMapUv.x));
      if(vMapUv.y<loss)discard;
      diffuseColor.rgb*=fold;
    `);
  };
  return m;
}

function aged(map,gain,amount){
  const m=new T.MeshStandardMaterial({...base,map,roughness:.74,bumpMap:map,bumpScale:amount});
  m.onBeforeCompile=s=>{
    s.uniforms.ageGain={value:gain};
    s.fragmentShader='uniform float ageGain;\n'+s.fragmentShader.replace('#include <map_fragment>',`
      vec3 chip=texture2D(map,vMapUv).rgb;
      diffuseColor.rgb*=.32+ageGain*chip;
    `);
  };
  return m;
}

// Orient each balcony to the cap edge of its own wall. The two pass roads
// turn in opposite directions; world-aligned boxes otherwise cut the stairs.
export function guardPosts(model,assets,low,clock){
  const group=new T.Group();group.name='一线天 · 烽燧';
  const silk=standard(clock),stone=aged(assets.grain,2.38,.036),timber=aged(assets.wood,3.7,.022);
  const tileMat=new T.MeshStandardMaterial({...base,map:assets.roof,roughness:.56});
  const copper=aged(assets.grain,2.17,.014);copper.roughness=.55;copper.metalness=.27;
  const lamp=new T.MeshBasicMaterial({...base,toneMapped:false}),lattice=new T.MeshBasicMaterial({...base,map:assets.paper});
  // The core shines through painted silk. Map each panel from the
  // upper shade to the lower rim to avoid hard bands in close-up.
  lamp.onBeforeCompile=s=>{
    s.uniforms.fibre={value:assets.grain};
    s.uniforms.lampTime=clock;
    s.vertexShader='varying vec2 panel;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\npanel=uv;');
    s.fragmentShader='varying vec2 panel;uniform sampler2D fibre;uniform float lampTime;\n'+s.fragmentShader.replace('#include <color_fragment>', `
      vec2 q=panel-.5;
      float glow=exp(-q.y*q.y*10.-q.x*q.x*.72);
      vec3 tint=mix(vec3(.57,.086,.013),vec3(1.38,.785,.238),glow);
      float line=smoothstep(.32,.49,abs(q.x));
      float silk=texture2D(fibre,panel*vec2(.29,.68)).g;
      diffuseColor.rgb=tint*(.91+.16*silk-.27*line+.038*sin(lampTime*3.2));
    `);
  };
  const glows=[];
  for(const pair of [[71,76,77],[78,79,80]]){
    const stonework=new Batch(),posts=new Batch(),trim=new Batch(),tiles=new Batch(),
      paper=new Batch(),windows=new Batch(),cloth=new Batch();
    function lantern(p,x,y,z,r,suspended=false){
      const at=(h,k=0,b=0)=>p(x+r*b*cos(k),y+r*h,z+r*b*sin(k));
      const span=(a,b,s,t,c)=>trim.pole(at(a),at(b),s*r,t*r,c,8);
      if(suspended)span(1.44,2.32,.071,.071,iron);
      else span(1.50,1.96,.18,.001,gilt);
      span(1.27,1.52,.48,.19,gilt);span(.91,1.32,1.13,.46,verdigris);
      span(.81,.94,1.13,1.13,bronze);
      const shape=[[.81,.8],[.43,1],[-.46,.99],[-.89,.71]];
      for(let j=0;j<3;j++){
        const [a,s]=shape[j],[b,t]=shape[j+1];
        paper.pole(at(a),at(b),r*s,r*t,0xffffff,8,[(.81-a)/1.7,(.81-b)/1.7]);
        if(!low)for(let k=0;k<8;k++)
          trim.pole(at(a,k*PI/4,s),at(b,k*PI/4,t),r*.042,r*.042,iron,4);
      }
      span(-.88,-1.07,.83,.72,bronze);span(-1.07,-1.35,.72,.22,iron);
      if(suspended){
        span(-1.35,-1.67,.08,.08,gilt);span(-1.67,-2.44,.12,.21,lacquer);
      }else span(-1.35,-1.57,.22,.43,bronze);
      glows.push(at(.03));
    }
    function banner(p,x,cap){
      const at=(u,h,z=0)=>p(x+u,cap+h,z-.445);
      const a=low?5:8,b=low?9:14;
      trim.pole(at(0,-.05),at(0,6.25),.104,.061,ebony,8);
      for(const y of [0,.19,5.96,6.21])trim.pole(at(0,y),at(0,y+.11),.146,.129,bronze);
      trim.pole(at(0,6.31),at(0,7.04),.17,.009,gilt,7);
      trim.pole(at(-1.16,5.99),at(1.16,5.99),.072,.072,iron,6);
      for(const s of [-1,1]){
        trim.pole(at(s*1.14,5.99),at(s*1.27,5.99),.095,.056,gilt);
        trim.pole(at(0,6.31),at(s*1.02,5.99),.021,.021,bronze,4);
      }
      const point=(u,v)=>at((u-.5)*1.86,5.98-(1-v)*(4.82-.49*abs(u-.5)*2),
        .12+v*.04+.08*sin(u*18+v)*(.25+.75*(1-v)));
      for(let i=0;i<a;i++)for(let j=0;j<b;j++){
        const l=i/a,h=(i+1)/a,bottom=j/b,top=(j+1)/b;
        cloth.patch(point(l,bottom),point(h,bottom),point(h,top),point(l,top),0xfff1e3,l,bottom,h,top);
      }
    }
    function tower(p,x,side,high){
      const level=high?18.8:16.85;
      // Stone sits back inside the cliff. Only corbels and the cantilevered
      // galleries project over the battlements, above head and jump height.
      const center=x+side*3.8,front=x+side*.84;
      stonework.box(p,center,-1,-.45,5.3,level,6.7,0x818783,2.85);
      for(let j=0;j<3;j++)stonework.box(p,center-side*j*.46,level-2.6+j*.72,-.45,
        5.66+j*.79,.74,7.04+j*.34,j===1?0x5c6466:0x94998d,2.4);
      for(const z of [-3.46,-.45,2.56]){
        // Carry each brace through the stone corbel and into the cliff.
        posts.box(p,front+side*2.24,level-3.83,z,3.94,.47,.54,ebony,1.92);
        trim.box(p,front+side*.48,level-3.86,z,.26,.53,.61,bronze);
        posts.pole(p(front+side*.89,level-3.58,z),p(x-side*2.64,level-.49,z),.34,.26,ebony,6);
        posts.box(p,x,level-.71,z,7.31,.6,.49,lacquer,2);
      }
      const local=(u,h,v)=>p(x+u,level+h,v-.45);
      posts.box(local,0,-.23,0,7.56,.45,7.56,ebony,3.2);
      trim.box(local,0,.19,0,7.58,.093,7.58,bronze);
      posts.box(local,0,.27,0,4.68,4.48,4.68,ebony,2.4);
      for(let s=0;s<4;s++){
        const a=s*PI/2;
        const f=(u,h,v)=>local(cos(a)*u+sin(a)*v,h,cos(a)*v-sin(a)*u);
        // Each face owns its left column. Adjacent frames share a corner.
        posts.pole(f(-2.69,.25,2.69),f(-2.69,4.65,2.69),.276,.231,lacquer,8);
        for(const y of [.28,.59,3.47])trim.pole(f(-2.69,y,2.69),f(-2.69,y+.18,2.69),.302,.307,bronze,7);
        windows.quad(f(-2.27,1.31,2.36),f(2.27,1.31,2.36),f(2.27,3.52,2.36),f(-2.27,3.52,2.36),0xffc98b);
        for(const y of [.55,1.22,3.5,4.31])posts.box(f,0,y,2.79,5.67,.18,.28,y<2?lacquer:ebony,2);
        for(let k=-3;k<=3;k++)posts.box(f,k*.71,.3,2.79,.113,1.01,.14,ebony,1);
        for(let j=0;j<3;j++){
          posts.box(f,-2.69,3.6+j*.31,2.73+.22*j,.86+.38*j,.29,.82+j*.23,j===1?verdigris:lacquer,1);
          trim.box(f,-2.69,3.81+j*.31,2.73+.22*j,.95+.38*j,.072,.88+j*.23,bronze);
        }
        if(s%2===0){
          posts.box(f,0,4.42,3.05,.17,.16,1.74,ebony,1);
          lantern(f,0,3.03,3.8,.62,true);
        }
        // Four flared slopes share the same hip line. The stone drip strip
        // and edge ribs sample that curve rather than approximating a cone.
        const roof=(u,v,h=0)=>f(u*(4.95-4.93*v),4.47+4.06*v*v+.97*(1-v)*abs(u)**4+h,4.95-4.93*v);
        const cols=low?8:18,rows=low?4:7;
        for(let i=0;i<cols;i++){
          const l=2*i/cols-1,r=2*(i+1)/cols-1;
          for(let j=0;j<rows;j++){
            const t=j/rows,b=(j+1)/rows;
            tiles.quad(roof(l,t),roof(r,t),roof(r,b),roof(l,b),0xa0c2c3);
            tiles.uv.splice(-8,8,1.62*l*(1-t),t*2,1.62*r*(1-t),t*2,1.62*r*(1-b),b*2,1.62*l*(1-b),b*2);
            if(i===0)trim.pole(roof(l,t,.066),roof(l,b,.066),.18,.16,verdigris,5);
            else if(!low&&i%3===0)trim.pole(roof(l,t,.03),roof(l,b,.03),.056,.044,clay,4);
          }
          trim.quad(roof(l,0),roof(r,0),roof(r,0,-.29),roof(l,0,-.29),verdigris);
          trim.quad(roof(l,0,-.255),roof(r,0,-.255),roof(r,0,-.337),roof(l,0,-.337),bronze);
          posts.quad(roof(l,0,-.33),roof(r,0,-.33),f(r*2.6,4.43,2.6),f(l*2.6,4.43,2.6),ebony);
        }
        const corner=f(-5.26,6.1,5.26);
        trim.pole(roof(-1,0),corner,.21,.099,verdigris);
        trim.pole(corner,f(-5.15,6.4,5.15),.1,.009,gilt);
      }
      trim.pole(local(0,8.36,0),local(0,8.81,0),.59,.28,bronze,8);
      trim.pole(local(0,8.8,0),local(0,9.91,0),.28,.012,gilt,8);
    }
    for(const n of pair){
      const pos=model.getObjectByName('Object'+n).geometry.attributes.position;
      const caps=[];
      for(let j=0;j<pos.count;j++)if(pos.getY(j)>10.4)caps.push(new T.Vector3().fromBufferAttribute(pos,j));
      const o=caps[0],axis=caps[1].clone().sub(o).normalize();
      const p=frame(o.x,0,o.z,Math.atan2(-axis.z,axis.x));
      // Cap stones follow the actual nine raised merlons. The moulding is
      // segmented and recessed, so the sight gaps stay clear of a flat strip.
      const pitch=caps[1].distanceTo(o);
      for(let k=2;k<=14;k++){
        const x=(k+.5)*pitch,y=k%2?9.06:o.y;
        const color=[0x838985,0x959b90,0x828c88][k%3];
        stonework.box(p,x,y-.18,-.44,pitch-.023,.163,1.04,0x495657,1.4);
        stonework.box(p,x,y-.027,-.44,pitch-.013,.068,1.146,color,1.2);
        if(k%2===0&&!low)for(const sign of [-1,1]){
          const at=d=>p(x,o.y-.68,-.44+sign*d);
          trim.pole(at(.408),at(.504),.264,.241,bronze,8);
          trim.pole(at(.504),at(.526),.241,.128,gilt,8);
          trim.pole(at(.526),at(.58),.128,.001,iron,8);
        }
      }
      for(const k of [4,12])banner(p,(k+.5)*pitch,o.y);
      for(const k of [6,10]){
        const x=(k+.5)*pitch;
        trim.pole(p(x,o.y,-.445),p(x,o.y+.11,-.445),.47,.37,verdigris,8);
        trim.pole(p(x,o.y+.11,-.445),p(x,o.y+.97,-.445),.17,.11,iron,8);
        lantern(p,x,o.y+1.29,-.445,.397);
      }
      if(n===71||n===76||n===77||n===79)tower(p,34.05,1,n===79);
      if(n===78||n===79||n===80||n===76)tower(p,6.65,-1,n===76);
    }
    if(pair[0]===71)for(const z of [11.4,23.5])for(const x of [-8.65,-.13]){
      const p=frame(x,9.41,z,0);
      trim.pole(p(0,0,0),p(0,.91,0),.24,.135,bronze);
      lantern(p,0,1.28,0,.39);
    }
    for(const [batch,name,material,shadow] of [
      [stonework,'烽燧 · 岩座与压顶石',stone,true],[posts,'烽燧 · 悬廊斗拱',timber,true],
      [tiles,'烽燧 · 青瓦攒尖',tileMat,true],[trim,'烽燧 · 风铎铜饰',copper,false],
      [paper,'烽燧 · 风灯',lamp,false],[windows,'烽燧 · 木窗',lattice,false],
      [cloth,'烽燧 · 日照山河旗',silk,false]
    ]){
      const mesh=batch.mesh(name,material);
      mesh.castShadow=shadow;mesh.receiveShadow=material.isMeshStandardMaterial;
      group.add(mesh);
    }
  }
  const flares=new T.Points(new T.BufferGeometry().setFromPoints(glows),new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`varying float strength;void main(){
      vec4 p=modelViewMatrix*vec4(position,1.);strength=smoothstep(.9,4.,-p.z);
      p.z+=.42;gl_Position=projectionMatrix*p;gl_PointSize=clamp(2400./max(.1,-p.z),1.,240.);
    }`,
    fragmentShader:`varying float strength;void main(){
      float d=length(gl_PointCoord-.5)*2.;
      gl_FragColor=vec4(1.,.413,.081,.67*strength*pow(max(0.,1.-d),3.));}`
  }));
  group.add(flares);model.add(group);
}
