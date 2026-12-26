import * as T from './vendor/three.module.js';
import {Batch,frame,spikedGates} from './snow-city-craft.js';

const V=(...a)=>new T.Vector3(...a);
const {sin,cos,PI}=Math;
const gild=0xdca451,bronze=0x986232,ebony=0x381e1b,iron=0x444451,vermilion=0xa03922,jade=0x226060;
const metal=()=>new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,metalness:.31,roughness:.49});
function wood(map){
  const mat=new T.MeshStandardMaterial({map,vertexColors:true,roughness:.81,side:T.DoubleSide});
  mat.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
      vec3 fibres=texture2D(map,vMapUv).rgb;
      diffuseColor.rgb*=.42+fibres*2.46;
    `);
  };
  return mat;
}
function install(group,batch,name,material){
  const mesh=batch.mesh(name,material);
  mesh.castShadow=mesh.receiveShadow=true;
  group.add(mesh);
  return mesh;
}
function paint(w,h,draw){
  if(typeof document==='undefined')return new T.Texture();
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
  draw(canvas.getContext('2d'),w,h);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return map;
}
function tablet(text){
  return paint(1024,320,(c,w,h)=>{
    const ink=c.createLinearGradient(0,0,0,h);
    ink.addColorStop(0,'#321d18');ink.addColorStop(.4,'#54271e');ink.addColorStop(1,'#211718');
    c.fillStyle=ink;c.fillRect(0,0,w,h);
    c.strokeStyle='#dda55d';
    for(const r of [14,29]){
      c.lineWidth=r===14?7:3;c.strokeRect(r,r,w-r*2,h-r*2);
    }
    for(const x of [52,w-52])for(const y of [52,h-52]){
      c.beginPath();c.moveTo(x,y-21);c.lineTo(x+21,y);c.lineTo(x,y+21);c.lineTo(x-21,y);c.closePath();c.stroke();
    }
    c.textAlign='center';c.textBaseline='middle';
    c.font='bold '+(text.length===3?207:179)+'px "Kaiti SC","KaiTi","STKaiti","Songti SC",serif';
    c.fillStyle='#ffdc8a';c.shadowColor='#160700';c.shadowBlur=6;c.shadowOffsetY=5;
    [...text].forEach((letter,i)=>c.fillText(letter,68+(w-136)*(1-(i+.5)/text.length),h*.53));
  });
}
function brocade(){
  return paint(384,1024,(c,w,h)=>{
    c.fillStyle='#fff7ec';c.fillRect(0,0,w,h);
    for(let i=0;i<84;i++){
      c.fillStyle=i%2?'#00000012':'#00000006';
      c.fillRect(i*4.6,0,2,h);
    }
    c.strokeStyle='#ffffff';c.fillStyle='#44342f';
    for(const x of [0,w-47])c.fillRect(x,0,47,h);
    for(const x of [10,36,62,w-10,w-36,w-62]){
      c.lineWidth=x===62||x===w-62?7:4;c.beginPath();c.moveTo(x,0);c.lineTo(x,h);c.stroke();
    }
    for(const y of [146,512,878]){
      c.save();c.translate(w/2,y);c.scale(.68,1);c.rotate(PI/4);
      for(const r of [116,100,61,41]){
        c.fillRect(-r,-r,r*2,r*2);c.strokeRect(-r,-r,r*2,r*2);c.rotate(PI/4);
      }
      c.restore();
    }
  });
}

// Each positive pose still belongs to the original movable object. Adorn
// the two individual leaves so their hinges stay on the authored tracks.
function shutters(props,timber,brass,low){
  const leaves=new Map();
  for(const o of props.instances.values()){
    if(o.model.name!=='sn03door1')continue;
    for(const part of o.model.children){
      const b=part.geometry.boundingBox,sign=b.max.x>1?1:-1;
      if(!leaves.has(sign)){
        const planks=new Batch(),pins=new Batch(),p=frame(0,0,0,0);
        const center=sign*17.48;
        planks.box(p,center,0,-2.38,34.94,120,4.1,ebony,20);
        for(const side of [-1,1]){
          for(let j=0;j<5;j++)planks.box(p,sign*(j+.5)*7,0,side*2.38-2.3,6.8,120,1.04,j%2?0xa84327:0x93321a,18);
          for(const x of [1.25,33.65])planks.box(p,sign*x,0,side*2.87-2.3,2.3,120,1.8,0x62231d,18);
          for(const y of [2,25,48,71,94,116]){
            pins.box(p,center,y-1.8,side*3.34-2.3,34.8,3.6,1.53,iron);
            for(let j=0;j<4;j++){
              const x=sign*(j+.5)*8.74;
              pins.pole(p(x,y,side*4-2.3),p(x,y,side*5.54-2.3),1.2,.16,gild,low?5:9);
            }
          }
          const x=sign*6.4;
          pins.pole(p(x,54,side*3-2.3),p(x,54,side*5-2.3),4.2,2.28,bronze,8);
          const ring=i=>p(x+3.1*cos(i*PI/8),51+3.1*sin(i*PI/8),side*5.32-2.3);
          for(let j=0;j<16;j++)pins.pole(ring(j),ring(j+1),.52,.52,gild,6);
        }
        const leaf=new T.Group();
        install(leaf,planks,'朱漆门扇',timber);
        install(leaf,pins,'门钉与铜环',brass);
        leaves.set(sign,leaf);
      }
      const linked=leaves.get(sign).clone();
      linked.matrixAutoUpdate=false;linked.matrix=part.matrix;
      o.root.add(linked);
    }
    o.model.visible=false;
  }
}

function treasure(props,timber,brass){
  const coffer=new T.Group(),planks=new Batch(),straps=new Batch(),p=frame(0,0,0,0);
  for(let j=0;j<5;j++)planks.box(p,0,j*3.78,0,28.6,3.67,17.35,j>2?0xad4824:0x7b3928,12);
  for(const x of [-12.2,12.2]){
    straps.box(p,x,0,0,2.1,19.4,17.86,bronze);
    for(const z of [-1,1])for(const y of [2,10.7,16.8])
      straps.pole(p(x,y,z*8.9),p(x,y,z*9.56),.68,.1,gild);
  }
  for(const y of [0,11.1,18.3])straps.box(p,0,y,0,29.2,.93,18,iron);
  for(const z of [-1,1]){
    straps.box(p,0,8.7,z*9,4.4,6,.53,gild);
    straps.pole(p(0,11,z*9.2),p(0,11,z*9.9),1.9,1.3,bronze,8);
  }
  install(coffer,planks,'漆木宝箱',timber);install(coffer,straps,'铜包角与锁扣',brass);
  for(const o of props.instances.values()){
    if(o.model.name!=='case1'||o.model.children.length!==1)continue;
    const box=coffer.clone();box.matrixAutoUpdate=false;box.matrix=o.model.children[0].matrix;
    o.model.visible=false;o.root.add(box);
  }
}

export function buildPass(model,props,assets,clock,low){
  spikedGates(props,{wood:assets.oak},low,false);
  const timber=wood(assets.oak),brass=metal();
  shutters(props,timber,brass,low);treasure(props,timber,brass);
  const group=new T.Group();group.name='鸣沙 · 关楼与驿站';
  const stone=new Batch(),beams=new Batch(),details=new Batch(),paper=new Batch(),cloth=new Batch();
  const boards=new Map(),lamps=[];
  function title(p,x,y,z,w,h,text){
    if(!boards.has(text))boards.set(text,new Batch());
    beams.box(p,x,y-.09,z,w+.18,h+.18,.23,ebony,3);
    const l=x-w/2,r=x+w/2,d=z+.124;
    boards.get(text).quad(p(l,y,d),p(r,y,d),p(r,y+h,d),p(l,y+h,d),0xffffff);
  }
  function lamp(p,x,y,z,r){
    lamps.push(p(x,y,z));
    const v=(h,dx=0,dz=0)=>p(x+r*dx,y+h*r,z+r*dz);
    details.pole(v(1.3),v(2.45),.04,.04,ebony);
    for(let j=0;j<6;j++){
      const a=2*j/6-1,b=a+1/3;
      const radius=t=>r*(1.06-.49*t*t);
      paper.pole(v(a*1.28),v(b*1.28),radius(a),radius(b),[0xc6350e,0xff6818,0xffad3b,0xffad3b,0xff6818,0xc6350e][j],10,[j/6,(j+1)/6]);
    }
    for(const h of [-1.36,-1.13,1.1,1.36])details.pole(v(h-.09),v(h+.09),r*.69,r*.69,bronze,10);
    details.pole(v(-1.31),v(-2.37),.05,.092,vermilion);
    if(!low)for(let i=0;i<8;i++){
      const a=PI*i/4;
      for(const s of [-1,1])details.pole(v(s*1.18,.62*cos(a),.62*sin(a)),v(0,1.1*cos(a),1.1*sin(a)),.012,.012,bronze,4);
    }
  }
  function flag(p,x,y,z,w,h,color){
    beams.pole(p(x-w*.61,y,z),p(x+w*.61,y,z),.052,.052,bronze);
    const at=(u,v)=>p(x+(u-.5)*w,y-v*h-.09*sin(PI*u),z+.052*sin(23*u+v)+.09*v*cos(v*4));
    const n=low?6:12;
    for(let i=0;i<n;i++)for(let j=0;j<n;j++){
      const a=i/n,b=(i+1)/n,c=j/n,d=(j+1)/n;
      cloth.patch(at(a,d),at(b,d),at(b,c),at(a,c),color,a,1-d,b,1-c);
    }
  }

  const p=frame(-229.44,0,-170.48,0);
  for(const s of [-1,1]){
    // Recess the buttresses into the existing earthen walls. The inner
    // edge never extends into the usable channel under the lifted door.
    for(let row=0;row<21;row++){
      const off=.055*row;
      const y=-9.98+row*.603;
      const d=3.78-off;
      for(let j=0;j<2;j++){
        const width=(j===(row%2)?1.76:.91);
        const shift=j===0?0:(row%2 ? .91 : 1.76);
        stone.box(p,s*(3.7+shift+width*.5),y,-.82-off*.66,width-.014,.59,d,
          [0xbc854e,0xaa7544,0xb7875a,0x986846][(row*3+j)%4],2.32);
      }
    }
    stone.box(p,s*5.05,2.63,-1.39,2.94,.48,3.89,0x9e663f,2);
    for(let j=0;j<3;j++)stone.box(p,s*(4.28+j*.93),-9.98,-.21,.89,.9,1.68,0x77472e,1);
    const x=s*3.27;
    beams.box(p,x,-9.9,.04,.85,15.65,.78,0x733319,2.4);
    for(const y of [-9.2,-6.77,-4.24,.07,3.21,4.9]){
      details.box(p,x,y,.04,.96,.22,.91,iron);
      details.box(p,x,y+.21,.04,.98,.048,.94,gild);
    }
    beams.pole(p(x,-.49,.47),p(s*1.37,1.42,.47),.15,.15,0x713117,8);
    beams.box(p,s*4.46,3.21,-.24,3.28,.26,1.57,0x58251c,2.3);
    lamp(p,s*5.42,1.79,.52,.58);
    flag(p,s*4.24,3.18,.44,1.17,6.75,vermilion);
    for(const x of [5.25,1.63]){
      beams.pole(p(s*x,.73,-6.64),p(s*x,7.48,-6.64),.275,.225,vermilion,10);
      for(const y of [1.16,5.91,6.67])details.pole(p(s*x,y,-6.64),p(s*x,y+.16,-6.64),.32,.32,gild,10);
    }
    lamp(p,s*5.22,5.64,-5.43,.61);
    for(const j of [0,1]){
      const mast=s*(7.44+2.13*j);
      beams.pole(p(mast,.66,-3.54),p(mast,10.43-j*1.7,-3.54),.129,.085,0x703921,8);
      details.pole(p(mast,10.41-j*1.7,-3.54),p(mast,11.26-j*1.7,-3.54),.18,.004,gild);
      flag(p,mast,10.08-j*1.7,-3.45,1.49,5.6-j*.79,j?jade:vermilion);
    }
  }
  for(const y of [-4.22,3.02,5.46,5.91]){
    beams.box(p,0,y,.03,7.66,.39,1.27,0x642316,2.1);
    details.box(p,0,y+.26,.691,7.64,.053,.096,gild);
  }
  beams.box(p,0,5.92,-.67,8.34,.33,3.06,jade,2.13);
  for(let j=-15;j<=15;j++)details.pole(p(.268*j,6.18,-2.2),p(.268*j,6.27,.98),.134,.139,0x324945,7);
  title(p,0,3.23,.68,5.06,2.23,'鸣沙关');
  beams.box(p,0,6.73,-6.72,13.26,.53,2.29,0x762e1f,3);
  for(let j=-12;j<=12;j++){
    const x=j*.528;
    beams.box(p,x,6.48,-6.49,.23,.42,2.56,j%2?jade:vermilion,1);
    details.box(p,x,6.58,-5.19,.167,.19,.074,gild);
  }
  for(const x of [-5.76,5.76])beams.box(p,x,6.93,-5.89,.29,.25,1.42,ebony,2);
  // The two inns share the same facade in different native transforms.
  for(const q of [frame(-244.62,0,-137.03,PI/2-.0307),frame(175.09,.12,-26.88,-.002)]){
    title(q,0,-2.58,-1.89,6.16,2.61,'鸣沙客栈');
    beams.box(q,0,-3.02,.26,10.1,.33,1.55,ebony,2.48);
    details.box(q,0,-2.77,1.04,10.1,.062,.085,gild);
    for(let j=-9;j<=9;j++)beams.box(q,j*.52,-2.65,-.55,.22,.2,3.46,0x853520,1.63);
    for(const s of [-1,1]){
      beams.box(q,4.51*s,-9.54,.19,.38,6.84,.38,0x643121,2.03);
      for(const y of [-8.93,-4.32,-3.61])details.box(q,s*4.51,y,.19,.43,.115,.43,bronze);
      lamp(q,3.63*s,-4.11,.98,.51);
      flag(q,2.14*s,-3.04,1.03,1.64,4.42,s>0?jade:vermilion);
      beams.box(q,s*12.63,-.72,.14,15.27,.24,.44,0x633421,3.02);
      for(let j=0;j<15;j++)beams.box(q,s*(5.51+j),-.88,.41,.17,.19,.84,0x7b3821,1);
      lamp(q,s*9.93,-2.07,.75,.47);
      lamp(q,s*17.24,-2.07,.75,.47);
    }
  }
  install(group,stone,'关隘砂岩扶壁',new T.MeshStandardMaterial({
    map:assets.rock,vertexColors:true,roughness:1,color:new T.Color(1.97,1.89,1.85)
  }));
  install(group,beams,'胡桃木梁柱',timber);
  install(group,details,'铜花与包铁',brass);
  for(const [text,b] of boards)install(group,b,text,new T.MeshBasicMaterial({map:tablet(text)}));
  const lanterns=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false});
  lanterns.onBeforeCompile=shader=>{
    shader.vertexShader='varying float silkV;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n silkV=uv.y;');
    shader.fragmentShader='varying float silkV;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      float lampLight=1.-smoothstep(.03,.58,abs(silkV-.5));
      float fold=1.-.27*smoothstep(.37,.5,abs(fract(silkV*15.)-.5));
      diffuseColor.rgb=mix(vec3(.63,.029,.006),vec3(1.,.44,.073),lampLight)*fold;
    `);
  };
  install(group,paper,'绢灯',lanterns);
  const mat=new T.MeshStandardMaterial({map:brocade(),vertexColors:true,side:T.DoubleSide,roughness:.91});
  mat.onBeforeCompile=shader=>{
    shader.uniforms.windTime=clock;
    shader.vertexShader='uniform float windTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float gust=sin(windTime*2.26+position.x*.67+position.y*1.82);
      transformed.x+=gust*.22*(1.-uv.y);
      transformed.z+=(.16*cos(windTime*2.64+position.y*1.4)+.09*gust)*(1.-uv.y);
    `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      float dye=texture2D(map,vMapUv).r;
      diffuseColor.rgb=mix(vec3(.98,.57,.17),diffuseColor.rgb,smoothstep(.18,.45,dye))*(.83+.21*dye);
    `);
  };
  install(group,cloth,'关城织锦风幡',mat);
  const points=new T.BufferGeometry().setFromPoints(lamps);
  const halos=new T.Points(points,new T.ShaderMaterial({
    blending:T.AdditiveBlending,transparent:true,depthWrite:false,
    vertexShader:`varying float alpha;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        alpha=smoothstep(1.,4.,-p.z)*(1.-smoothstep(40.,104.,-p.z));
        p.z+=.72;
        gl_Position=projectionMatrix*p;
        gl_PointSize=clamp(3200./max(.1,-p.z),1.,320.);
      }`,
    fragmentShader:`varying float alpha;
      void main(){
        float glow=pow(max(0.,1.-2.*length(gl_PointCoord-.5)),3.);
        gl_FragColor=vec4(1.,.32,.062,glow*alpha*.58);
      }`
  }));
  halos.name='古道灯晕';group.add(halos);
  group.add(hearths(model,clock,low));
  model.add(group);
}

// The original two cookfires are stone circles under the spits. Seed one
// batch of coals, short flames and drifting sparks from their mesh bounds.
function hearths(model,clock,low){
  const origins=[],seeds=[];
  for(const mesh of model.children){
    if(!/^huoduiA0[12]$/.test(mesh.name))continue;
    const b=mesh.geometry.boundingBox,c=b.getCenter(V());
    for(let j=0;j<(low?30:76);j++){
      const a=j*2.4,r=.75*Math.sqrt((j*.618)%1);
      origins.push(c.x+cos(a)*r,b.max.y-.16,c.z+sin(a)*r);
      seeds.push((j*.718)%1,r,j%5===0?1:0);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(origins,3));
  g.setAttribute('seed',new T.Float32BufferAttribute(seeds,3));
  const fire=new T.Points(g,new T.ShaderMaterial({
    uniforms:{clock},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`attribute vec3 seed;
      uniform float clock;
      varying vec3 tone;
      void main(){
        float t=fract(clock*(1.24+.39*seed.x-.94*seed.z)+seed.x);
        vec3 point=position;
        point.y+=t*(.84-.69*seed.y+seed.z*1.91);
        point.x+=t*(.19+.2*sin(clock*6.+seed.x*51.)+seed.z*.86);
        vec4 v=modelViewMatrix*vec4(point,1.);
        float radius=mix(.61*(1.-.52*t),.063,seed.z);
        gl_PointSize=clamp(986.*radius/max(1.,-v.z),1.,134.);
        gl_Position=projectionMatrix*v;
        tone=vec3(1.,.16+.45*(1.-t),.039)*(.91-.45*t)*(1.-smoothstep(51.,151.,-v.z));
      }`,
    fragmentShader:`varying vec3 tone;
      void main(){
        float f=max(0.,1.-length(2.*gl_PointCoord-1.));
        gl_FragColor=vec4(tone,f*f);
      }`
  }));
  fire.name='驿道 · 炊火';return fire;
}
