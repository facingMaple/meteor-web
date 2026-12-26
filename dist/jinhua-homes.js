import * as T from './vendor/three.module.js';
import {Batch,frame} from './snow-city-craft.js';

const {PI,cos,sin,abs,max,min,hypot}=Math, sides=[-1,1];
const ink=0x37231e, pine=0x804534, red=0x992d21, teal=0x2c4545, brass=0xc69952,
  dark=0x30373a, ash=0x7d7b72, chalk=0xe1d5ba;
function local(p,x,z,a){
  const c=cos(a),s=sin(a);
  return (u,y,w)=>p(x+u*c+w*s,y,z+w*c-u*s);
}

const plaques=['烟雨坊','八咏里','婺江坊','通远门','双溪里','清风坊','永宁里','凝晖坊','庆安里','承平门','德馨里','听荷坊',
  '万春堂','松风茶肆','同顺布庄','雨花楼','云锦坊','长源钱庄','金华酒家','余香斋','北山药铺','溪山客栈','白鹭书坊','永盛行'];
// One atlas for the whole district. A cell is 512 x 128 for calligraphy,
// or 512 x 512 for a screen or door. Leave a gutter at each edge.
function joinery(low){
  if(typeof document==='undefined')return new T.Texture();
  const canvas=document.createElement('canvas'),k=low?.5:1;
  canvas.width=canvas.height=2048*k;
  const g=canvas.getContext('2d');g.scale(k,k);
  function gradient(x,y,x1,y1,...tones){
    const c=g.createLinearGradient(x,y,x1,y1);
    tones.forEach((t,i)=>c.addColorStop(i/(tones.length-1),t));return c;
  }
  function rect(color,x,y,w,h){g.fillStyle=color;g.fillRect(x,y,w,h);}
  function box(color,n,x,y,w,h){g.strokeStyle=color;g.lineWidth=n;g.strokeRect(x,y,w,h);}
  function circle(x,y,r,color,width=0){
    g.beginPath();g.arc(x,y,r,0,2*PI);
    if(width){g.strokeStyle=color;g.lineWidth=width;g.stroke();}
    else {g.fillStyle=color;g.fill();}
  }
  function region(x,y,w,h){
    g.save();g.translate(x,y);g.beginPath();g.rect(0,0,w,h);g.clip();
  }
  plaques.forEach((str,i)=>{
    region(i%4*512,Math.floor(i/4)*128,512,128);
    rect(gradient(0,0,0,128,'#100e10',i%3===0?'#5f271b':i%3===1?'#1f3a38':'#42221d','#110c0a'),0,0,512,128);
    for(let j=0;j<80;j++)rect('rgba(239,176,94,.055)',210+254*sin(j*11.78),j*1.61,195*cos(j*2.3),1);
    box('#694324',8,6,6,500,116);box('#d1a86b',2,8,8,496,112);box('#9f773d',1.5,14,14,484,100);
    for(const x of [14,476])for(const y of [14,92]){
      box('#d1a565',2,x,y,22,22);box('#d1a565',2,x+5,y+5,12,12);
    }
    g.textBaseline='middle';g.textAlign='center';g.shadowColor='#000';g.shadowOffsetY=3;g.shadowBlur=4;
    g.font='bold 95px "Kaiti SC","STKaiti","KaiTi","Songti SC",serif';
    g.fillStyle=gradient(0,18,0,116,'#fffbd1','#f4c677','#b58441');
    [...str].forEach((ch,j)=>g.fillText(ch,256+((str.length-1)/2-j)*105,67));
    g.restore();
  });
  for(let i=0;i<4;i++){
    region(i*512,768,512,512);
    rect(gradient(0,0,0,512,'#6b3216','#ffe9a8','#ffc370','#8c421b'),0,0,512,512);
    for(const x of [95,229,383]){
      const glow=g.createRadialGradient(x,335,22,x,335,187);
      glow.addColorStop(0,'rgba(255,247,190,.67)');glow.addColorStop(1,'rgba(255,200,111,0)');
      rect(glow,0,0,512,512);
    }
    for(let j=0;j<550;j++)rect('rgba(103,47,23,.038)',243+260*sin(j*11.96),j,190*sin(j*7.2),1.3);
    const wood='#371d14';
    g.shadowColor='#6d3616';g.shadowBlur=8;g.shadowOffsetY=3;
    for(let j=0;j<4;j++){
      const x=128*j;
      box(wood,12,x+2,2,124,508);box(wood,5,x+13,19,102,474);
      for(let l=0;l<3;l++){
        g.save();g.translate(x+64,96+160*l);
        if(i===1||i===3){g.scale(.63,1.17);g.rotate(PI/4);}
        box(wood,7,-32,-49,64,98);
        if(i%2===0)box(wood,4,-22,-37,44,74);
        if(i===1)box(wood,4,-22,-39,44,78);
        g.restore();
        if(i%2===0){
          rect(wood,x+61,16+160*l,6,32);rect(wood,x+61,144+160*l,6,32);
          rect(wood,x+10,94+160*l,25,5);rect(wood,x+93,94+160*l,27,5);
        }
      }
    }
    box('#291a15',30,0,0,512,512);box('#69391d',3,5,5,502,502);
    g.restore();
  }
  // Twin lacquered doors, ring knockers and bronze fittings.
  for(let j=0;j<2;j++){
    region(512*j,1280,512,512);
    rect(gradient(0,0,0,512,'#25150d',j?'#922712':'#6e3622','#341b12'),0,0,512,512);
    for(let a=0;a<450;a++)rect('rgba(21,8,4,.094)',a*1.23,180+180*cos(a*8.2),2,274);
    for(const x of [0,256]){
      for(let i=0;i<5;i++)rect('#31140b',x+51*i,0,2,512);
      box('#28170f',15,x+6,8,244,496);box('#88552a',2,x+17,17,222,478);
      for(const y of [48,373,466]){
        rect('#1c1714',x+4,y,248,17);rect('#735535',x+7,y,240,2);
        for(let l=0;l<5;l++)circle(x+24+l*51,y+8,4,'#b28241');
      }
      const m=x?311:201;
      circle(m,231,35,'#24180f');circle(m,231,32,'#71542e');circle(m,231,25,'#37230e');
      for(let l=0;l<8;l++)circle(m+28*cos(l*.785),231+28*sin(l*.785),3,'#dfb765');
      circle(m,257,21,'#281306',10);circle(m,255,21,'#c48c48',5);circle(m,227,10,'#e0af54');
    }
    g.restore();
  }
  for(let i=0;i<2;i++){
    region(i*512+1024,1280,512,512);
    rect('#221c18',0,0,512,512);
    for(let a=-480;a<1024;a+=54){
      g.fillStyle='#674630';g.beginPath();g.moveTo(a,0);g.lineTo(a+9,0);g.lineTo(a+521,512);g.lineTo(a+512,512);g.fill();
      g.beginPath();g.moveTo(a,0);g.lineTo(a+9,0);g.lineTo(a-503,512);g.lineTo(a-512,512);g.fill();
    }
    for(const [r,color] of [[123,'#a07948'],[114,'#231913'],[100,'#765538'],[96,'#2c2320']])circle(256,256,r,color);
    for(let j=0;j<6;j++)circle(256+46*cos(j*PI/3),256+46*sin(j*PI/3),38,'#ad854d',6);
    circle(256,256,21,'#b28749');
    box('#211b15',46,0,0,512,512);box('#966c37',6,16,16,480,480);g.restore();
  }
  // The final row is reserved for coloured hanging shop pennants.
  [...'药茶布酒绣庄酒香药客书行'].forEach((ch,i)=>{
    region(i*160,1792,160,256);
    rect(gradient(0,0,160,0,...[
      ['#421d13','#9c3323','#642617'],['#1c312f','#28605b','#193835'],['#332029','#502337','#2a1723']
    ][i%3]),0,0,160,256);
    for(let j=0;j<80;j++)rect('rgba(0,0,0,.07)',2*j,0,1,256);
    box('#dbac6b',4,12,10,136,236);box('#d69b58',2,18,16,124,224);
    for(const y of [50,205]){
      rect('#dda264',32,y-1,96,2);
      g.save();g.translate(80,y);g.rotate(PI/4);rect('#edc58e',-10,-10,20,20);g.restore();
    }
    g.font='bold 112px "Kaiti SC","STKaiti","KaiTi","Songti SC",serif';
    g.fillStyle='#ffe7a8';g.textBaseline='middle';g.textAlign='center';g.fillText(ch,80,129);
    g.restore();
  });
  const tex=new T.CanvasTexture(canvas);
  tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=low?2:6;
  return tex;
}

function surfaces(assets,clock,low){
  const shared={vertexColors:true,side:T.DoubleSide};
  function finish(key,map,code,roughness,metalness=0){
    const m=new T.MeshStandardMaterial({...shared,map,roughness,metalness});
    m.customProgramCacheKey=()=>'wuzhou-'+key;
    m.onBeforeCompile=s=>{
      s.uniforms.wallAge={value:assets.grain};
      s.vertexShader='varying vec3 townPos;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ntownPos=position;');
      s.fragmentShader='varying vec3 townPos;uniform sampler2D wallAge;\n'+s.fragmentShader
        .replace('#include <map_fragment>','')
        .replace('#include <normal_fragment_begin>',`
          #include <normal_fragment_begin>
          vec3 N=inverseTransformDirection(normal,viewMatrix);
          vec3 H=townPos;
          vec2 proj=abs(N.y)>.69?H.xz:vec2(dot(H.xz,vec2(N.z,-N.x)),H.y);
          float aged=texture2D(wallAge,.15*proj).r;
          float pores=texture2D(wallAge,proj*1.16).g;
          float h=0.;
          ${code}
        `)
        .replace('#include <normal_fragment_maps>',`
          vec3 aa=dFdx(-vViewPosition),bb=dFdy(-vViewPosition);
          vec3 cc=cross(bb,normal),dd=cross(normal,aa);
          float det=dot(aa,cc);
          normal=normalize(max(1.e-8,abs(det))*normal-sign(det)*(dFdx(h)*cc+dFdy(h)*dd));
        `);
    };
    return m;
  }
  const wood=finish('fir',assets.wood,`
    float grain=texture2D(map,proj.yx*vec2(.18,.27)).g;
    diffuseColor.rgb*=(.66+grain*2.1+pores*.21+aged*.18)*(.56+.44*smoothstep(.0,1.35,H.y));
    h=grain*.023+.002*pores;
  `,.49);
  const wall=finish('wall',assets.brick,`
    vec3 bricks=texture2D(map,proj*.202).rgb;
    float plinth=1.-smoothstep(.76,.81,H.y+.048*pores);
    float damp=1.-smoothstep(.56,2.14,H.y+.8*aged);
    float eave=smoothstep(3.8,5.03,H.y+.12*aged);
    float drip=texture2D(wallAge,proj*vec2(1.09,.167)).g;
    vec3 lime=diffuseColor.rgb*(.73+.23*aged+.15*pores+.16*drip);
    diffuseColor.rgb=mix(lime*mix(vec3(1.),vec3(.49,.45,.35),damp),bricks*.8,plinth)*(.98-.51*eave);
    h=.02*aged+.009*pores+.006*drip+.092*plinth*bricks.g;
  `,.76);
  const stone=finish('stone',assets.slate,`
    vec3 mineral=texture2D(map,proj*.314).rgb;
    diffuseColor.rgb*=.58+.76*mineral.g+.28*aged+.15*pores;
    h=.056*mineral.g+.007*pores;
  `,.58);
  const tile=finish('tile',assets.roof,`
    vec3 glaze=texture2D(map,vMapUv).rgb;
    float wetness=texture2D(wallAge,H.xz*.129).g;
    vec3 inkBlue=vec3(.019,.026,.031)+glaze*vec3(.91,1.11,1.19);
    diffuseColor.rgb*=inkBlue*(.74+.59*wetness+.24*pores);
    h=.134*glaze.g+.004*pores;
    roughnessFactor=.23+.26*wetness;
  `,.43,.14);
  const silk=new T.MeshBasicMaterial({...shared,map:joinery(low),toneMapped:false});
  silk.onBeforeCompile=s=>{
    s.uniforms.flame=clock;
    s.vertexShader='uniform float flame;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      if(uv.y<.124){
        float weight=clamp(1.-8.36*uv.y,0.,1.);
        float breeze=sin(position.x*.66+position.z*.61+flame*1.93+position.y*2.);
        transformed+=weight*weight*vec3(.15*breeze,.024*abs(breeze),.09*breeze);
      }
    `);
    s.fragmentShader='uniform float flame;\n'+s.fragmentShader.replace('#include <map_fragment>',`
      vec2 panelUV=vMapUv;
      // Keep the single painted character legible on the reverse of a flag.
      if(!gl_FrontFacing&&panelUV.y<.124){
        float centre=(floor(panelUV.x*12.8)+.5)/12.8;
        panelUV.x=2.*centre-panelUV.x;
      }
      diffuseColor*=texture2D(map,panelUV);
      float lit=step(.38,vMapUv.y)*step(vMapUv.y,.625);
      diffuseColor.rgb*=1.+lit*.06*sin(flame*1.4+vMapUv.x*6.);
    `);
  };
  const lamp=new T.MeshBasicMaterial({...shared,toneMapped:false});
  lamp.onBeforeCompile=s=>{
    s.uniforms.flame=clock;
    s.vertexShader='varying vec2 rib;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nrib=uv;');
    s.fragmentShader='varying vec2 rib;uniform float flame;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float fire=1.-smoothstep(.015,.54,abs(rib.y-.5));
      float ribs=.77+.23*smoothstep(.02,.12,fract(rib.y*17.));
      float seam=.72+.28*smoothstep(.01,.067,min(rib.x,1.-rib.x));
      diffuseColor.rgb*=mix(vec3(.42,.09,.072),vec3(1.45,.67,.35),fire)*ribs*seam*(.94+.05*sin(flame*1.7));
    `);
  };
  return {wood,stone,tile,wall,silk,lamp};
}

// The contact bands give the two ends of each wall cap, even at an
// oblique junction. Pair the ridge edges, then trace the centre line.
function wallLengths(geo){
  const {index,attributes:{position}}=geo, spans=[];
  for(const g of geo.groups){
    if(g.materialIndex!==15)continue;
    for(let i=g.start;i<g.start+g.count;i+=3){
      const q=[];
      for(let k=i;k<i+3;k++){
        const p=new T.Vector3().fromBufferAttribute(position,index.getX(k));
        if(p.y>5.27)q.push(p);
      }
      if(q.length!==2||q[0].distanceTo(q[1])<2)continue;
      let [a,b]=q;
      const pair=spans.find(([u,v])=>u.distanceTo(a)<.5&&v.distanceTo(b)<.5||v.distanceTo(a)<.5&&u.distanceTo(b)<.5);
      if(!pair)spans.push([a,b]);
      else{
        if(pair[0].distanceTo(a)>.5)[a,b]=[b,a];
        pair[0].lerp(a,.5);pair[1].lerp(b,.5);
      }
    }
  }
  return spans;
}

// Recover the local eave direction and footprint from ground contacts.
// The north-west street lies on a diagonal, so world bounds are unsafe.
function foundation(geo){
  const pts=[],v=geo.attributes.position;
  for(let i=0;i<v.count;i++)if(v.getY(i)<.5)pts.push([v.getX(i),v.getZ(i)]);
  let best;
  for(const angle of [0,PI/4,-PI/4,PI/2]){
    const c=cos(angle),s=sin(angle);
    const u=pts.map(([x,z])=>x*c-z*s),w=pts.map(([x,z])=>x*s+z*c);
    const x=(min(...u)+max(...u))/2,z=(min(...w)+max(...w))/2;
    const len=max(...u)-min(...u),depth=max(...w)-min(...w);
    if(!best||depth<best.depth)best={x:x*c+z*s,z:z*c-x*s,len,depth,angle};
  }
  return best;
}

export function buildJinhuaHomes(parent,nodes,assets,clock,low){
  const mats=surfaces(assets,clock,low),lights=[];
  const bins=Array.from({length:3},()=>Object.fromEntries(Object.keys(mats).map(k=>[k,new Batch()])));
  let wood,stone,wall,tile,silk,lamp;
  function district(x,z){
    ({wood,stone,wall,tile,silk,lamp}=bins[z>88?2:x<-34?1:0]);
  }
  function print(p,x,y,z,w,h,c,u,v,du,dv){
    silk.patch(p(x-w/2,y,z),p(x+w/2,y,z),p(x+w/2,y+h,z),p(x-w/2,y+h,z),c,
      (u+4)/2048,1-(v+dv-4)/2048,(u+du-4)/2048,1-(v+4)/2048);
  }
  function sign(p,x,y,z,id,w){
    wood.box(p,x,y,z,w+.16,w*.25+.14,.115,ink);
    print(p,x,y+.07,z+.069,w,w*.25,0xfff5de,id%4*512,Math.floor(id/4)*128,512,128);
  }
  function light(p,x,y,z,r){
    const pt=h=>p(x,y+r*h,z),n=low?6:10;
    lights.push(pt(0));
    wood.box(p,x,y+r*1.74,z*.47,.088,.09,z*1.27,ink);
    wood.pole(pt(1.1),pt(1.87),.018,.021,ink,4);
    const curve=low?[[-1,.57],[0,1],[1,.57]]:[[-1,.54],[-.68,.88],[0,1],[.68,.88],[1,.54]];
    for(let k=1;k<curve.length;k++){
      const [u,a]=curve[k-1],[v,b]=curve[k];
      lamp.pole(pt(u),pt(v),a*r,b*r,0xff8c58,n,[.5+.5*u,.5+.5*v]);
    }
    for(const d of sides)wood.pole(pt(d),pt(d*1.14),r*.59,r*.56,brass,n);
    if(!low){
      wood.pole(pt(-1.13),pt(-1.64),.025,.024,brass,4);
      wood.pole(pt(-1.55),pt(-2.1),.04,.089,0xb73520,5);
    }
  }

  // Paired tiled slopes with a shallow central sag, swept corners and
  // a raised roll along the ridge. The running surface follows the deck.
  function cover(p,width,depth,eave,peak,hip=.38,gate=false){
    const a=width/2,b=depth/2;
    const cuts=low?[-1,-.69,.69,1]:[-1,-.86,-.64,0,.64,.86,1];
    const lift=(u,t)=>(gate?.32:.189)*Math.pow(abs(u),6)*(1-.6*t);
    const q=(u,t,d,offset=0)=>p(u*(a-hip*min(1,2*t)),
      eave+(peak-eave)*(.77*t+.23*t*t)+lift(u,t)+offset,d*b*(1-t));
    for(const d of sides){
      for(let j=1;j<cuts.length;j++){
        const u=cuts[j-1]*d,v=cuts[j]*d;
        for(let k=0;k<2;k++){
          const lo=k/2,hi=lo+.5;
          tile.patch(q(u,lo,d),q(v,lo,d),q(v,hi,d),q(u,hi,d),0xffffff,
            .01+(u+1)*a/2.6,.018+.95*lo,.01+(v+1)*a/2.6,.018+.95*hi);
        }
        wood.quad(q(u,0,d,-.205),q(v,0,d,-.205),q(v,0,d),q(u,0,d),dark);
        wood.quad(q(u,0,d,-.205),q(u,.44,d,-.2),q(v,.44,d,-.2),q(v,0,d,-.205),ink);
        if(!low||gate){
          const trim=(i,h)=>q(i,0,d,h).addScaledVector(p(0,0,d).sub(p(0,0,0)),.009);
          wood.quad(trim(u,-.14),trim(v,-.14),trim(v,-.107),trim(u,-.107),brass);
        }
      }
      for(const side of sides){
        const u=side*(a-hip);
        for(let k=0;k<2;k++){
          const t=k*.5;
          const f=q(side,t,d),g=q(side,t+.5,d);
          const base=p(u,eave-.16,d*b*(1-t)),toe=p(u,eave-.16,d*b*(.5-t));
          const face=k===0?p(u,eave,d*b):f;
          wall.quad(base,toe,g,face,chalk);
          wood.pole(f,g,.079,.085,dark,low?4:6);
        }
      }
      // Hipped end caps return all the way to the side eaves. This is
      // also a landing strip on the twelve walkable gate roofs.
      const outer=q(d,0,-d),inner=q(d,0,d),lo=q(d,.5,-d),hi=q(d,.5,d);
      tile.patch(inner,outer,lo,hi,0xffffff,.01,.018,.01+depth/2.6,hip>.5?.51:.13);
      const shift=new T.Vector3(0,-.19,0),a0=inner.clone().add(shift),b0=outer.clone().add(shift);
      wood.quad(a0,b0,outer,inner,dark);
      wood.quad(a0,p(d*(a-hip),eave-.16,d*b),p(d*(a-hip),eave-.16,-d*b),b0,ink);
    }
    stone.box(p,0,peak-.09,0,width-2*hip+.18,.22,.27,dark);
    for(const d of sides){
      const x=(a-hip)*d;
      stone.pole(p(x-.62*d,peak+.08,0),p(x+.27*d,peak+.32,0),.125,.067,dark,5);
      if(!low||gate)wood.pole(p(x+.27*d,peak+.32,0),p(x+.41*d,peak+.48,0),.083,.024,brass,5);
    }
  }
  function arch(p,id){
    for(const d of sides){
      const x=d*3.92;
      stone.box(p,x,-.13,0,1.2,2.14,1.52,ash);
      stone.box(p,x,1.9,0,1.34,.21,1.68,dark);
      stone.box(p,x,.03,0,1.33,.33,1.69,dark);
      wood.pole(p(x,2,0),p(x,8.34,0),.54,.45,red,low?8:14);
      for(const y of [2.12,2.44,5.97,6.33])wood.pole(p(x,y,0),p(x,y+.106,0),.565,.565,brass,8);
      wood.box(p,x,6.57,0,1.56,.38,1.48,ink);
      wood.box(p,x,6.93,0,1.94,.26,1.62,red);
      for(const s of sides){
        wood.box(p,x,7.88,s*.64,1.32,.36,.51,teal);
        wood.pole(p(x,7.21,s*.5),p(x+d*.81,8.49,s*1.53),.173,.21,red,5);
        // Tapered corbels leave the clear span at the height of the lintel.
        wood.pole(p(x,6.42,s*.47),p(x-d*1.14,7.08,s*.47),.16,.124,teal,5);
        if(!low){
          const side=local(p,x,.773*s,s===1?0:PI);
          stone.box(side,0,.56,0,.81,1.137,.067,dark);
          print(side,0,.611,.039,.738,1.02,0xd8b887,1024,1280,512,512);
          wood.pole(p(x,6.65,s*.476),p(x-d*.67,7.15,s*.476),.068,.052,brass,6);
        }
      }
    }
    wood.box(p,0,7.15,0,10.04,1.58,1.31,teal);
    for(const [y,w,h,c] of [[7.03,10.15,.23,ink],[7.25,10.68,.08,brass],[8.44,10.35,.26,red],[8.71,10.6,.25,ink],[8.96,9.87,.23,teal]]){
      wood.box(p,0,y,0,w,h,1.71,c);
    }
    for(const d of sides){
      const t=local(p,0,d*.89,d>0?0:PI);
      for(const s of sides){
        for(const y of [7.37,8.25])wood.box(t,s*3.59,y,-.18,2.73,.041,.038,brass);
        if(!low)for(let j=0;j<5;j++){
          const u=s*(2.48+.537*j);
          wood.pole(t(u,8.61,0),t(u,8.98,1.04),.064,.102,red,4);
        }
        light(t,s*3.74,6.12,.73,.549);
      }
      sign(t,0,7.08,.012,id,4.37);
    }
    cover(p,11.22,4.74,9.07,10.87,1.08,true);
  }

  function fence(a,b){
    const length=hypot(b.x-a.x,b.z-a.z),h=(a.y+b.y)/2;
    const p=frame((a.x+b.x)/2,0,(a.z+b.z)/2,Math.atan2(a.z-b.z,b.x-a.x));
    const w=length+.057;
    wall.box(p,0,-.12,0,w,h-.08,.475,0xe9ddc6);
    stone.box(p,0,.72,0,w+.04,.121,.64,ash);
    wood.box(p,0,h-.755,0,w+.12,.182,1.16,dark);
    stone.box(p,0,h-.07,0,w+.08,.121,.22,ash);
    const n=max(1,Math.round(length/7.85));
    for(let j=0;j<=n;j++){
      const x=length*(j/n-.5);
      stone.box(p,x,.05,0,.36,h-.76,.59,ash);
      stone.box(p,x,h-.94,0,.65,.24,.79,dark);
    }
    for(const d of sides){
      const q=local(p,0,0,d>0?0:PI),x=w*.5+.09;
      tile.patch(q(-x,h-.59,.73),q(x,h-.59,.73),q(x,h,0),q(-x,h,0),0xffffff,0,.02,w/2.5,.237);
      for(let j=0;j<n;j++){
        const x=length*((j+.5)/n-.5);
        if(j%2!==0)continue;
        stone.box(q,x,1.68,.244,2.31,2.1,.119,dark);
        print(q,x,1.795,.311,2.11,1.87,0xf5e9dc,1024,1280,512,512);
      }
    }
  }
  // Keep the shop fronts in the plane of the collider. The bay rhythm
  // varies with the length of each facade rather than stretching one image.
  function frontage(p,len,h,id,shop){
    const count=shop?max(3,2*Math.round((len/4.13-1)/2)+1):2,bay=len/count;
    const door=shop&&id%5!==0?Math.floor(count/2):-1;
    wood.box(p,0,h-.6,.062,len+.18,.37,.27,ink);
    stone.box(p,0,.62,.043,len,.168,.19,dark);
    for(let j=0;j<=count;j++){
      const u=bay*j-len/2;
      wood.box(p,u,.42,.033,.222,h-.61,.231,j===door||j===door+1?pine:ink);
      if(!low||shop)stone.box(p,u,.01,.038,.34,.51,.318,ash);
      if(!low)wood.box(p,u,h-.58,.013,.47,.273,.52,pine);
      if(j===count)continue;
      const x=u+.5*bay;
      if(j===door){
        const w=min(3.49,bay-.21);
        wood.box(p,x,.03,.112,w+.196,h-1.23,.145,ink);
        print(p,x,.117,.19,w,h-1.44,0xffffff,id%2*512,1280,512,512);
        stone.box(p,x,.017,.18,w+.14,.142,.53,ash);
        sign(p,x,h-1.49,.243,12+id%12,min(bay-.19,3.58));
        for(const d of sides)light(p,x+d*bay*.5,h-1.255,.727,.389);
        if(id%3===1||id===1478||id===1459){
          const signX=x+(id%2?1:-1)*1.47*bay;
          const t=local(p,signX,1.16,PI/2),y=h-.64;
          wood.box(p,signX,y,.98,.087,.109,2.08,ink);
          wood.pole(p(signX,y-1.05,.18),p(signX,y,1.03),.052,.055,pine,5);
          wood.pole(p(signX,y+.05,1.95),p(signX,y+.05,2.17),.086,.041,brass,6);
          const glyph=id%12*160,n=low?2:6,height=min(1.9,y-2.81);
          for(let k=0;k<n;k++){
            const a=k/n,b=(k+1)/n;
            const corner=(x,v)=>t(x*.279*height,y-height+height*v,.028*sin(v*6.2));
            silk.patch(corner(-1,a),corner(1,a),corner(1,b),corner(-1,b),0xffffff,
              (glyph+4)/2048,(4+248*a)/2048,(glyph+156)/2048,(4+248*b)/2048);
          }
        }
        continue;
      }
      const end=!shop&&id%3===1;
      const width=end?2.1:bay*.755,height=end?1.98:h*.449,y=end?1.65:1.31;
      const tone=[0xffd78c,0xd2ae88,0x735947,0xffefd6,0xe2c2ac][(id+j)%5];
      wood.box(p,x,y-.11,.046,width+.224,height+.218,.117,ink);
      print(p,x,y,.11,width,height,end?0xe9d3ae:tone,end?1024:(id+j)%4*512,end?1280:768,512,512);
      wood.box(p,x,y-.18,.151,width+.393,.171,.287,pine);
      if(!low){
        wood.box(p,x,y+height,.121,width+.345,.163,.24,ink);
        wood.box(p,x,y,.104,.072,height,.119,ink);
      }
    }
  }

  function home(p,len,depth,eave,peak,id,hip,doubled=false){
    wall.box(p,0,-.15,0,len,eave+.152,depth,[chalk,0xeadcbb,0xdddacd,0xd0c8b9][id%4]);
    for(const d of sides){
      const front=local(p,0,d*depth/2,d===1?0:PI);
      frontage(front,len,eave,id+(d<0?3:0),true);
      const end=local(p,d*len/2,0,d*PI/2);
      if(doubled){
        for(const s of sides)frontage(local(end,s*depth/4,0,0),depth/2,eave,id+2,false);
      }else frontage(end,depth,eave,id+2,false);
    }
    const width=len+(hip>1?1.625:1.712);
    if(doubled){
      for(const d of sides)cover(local(p,0,d*depth/4,0),width,depth/2+1.82,eave,peak,hip);
    }else cover(p,width,depth+1.79,eave,peak,hip);
  }

  // A three-sided inn on the southern bank. Leave the internal court
  // and its narrow entrance clear between the two returning wings.
  function inn(){
    const x=-70.37;
    for(const d of sides){
      const center=x+8.56*d,p=frame(center,0,127.56,PI/2);
      wall.box(p,0,-.12,0,19.75,5.76,7.19,chalk);
      cover(frame(center,0,124.21,PI/2),32.67,10.15,5.44,8.91,3.029);
      frontage(frame(center,0,137.44,0),7.19,5.44,19,false);
      frontage(frame(x+12.15*d,0,122.94,d*PI/2),28.93,5.44,d>0?14:19,true);
      frontage(frame(x+4.96*d,0,126.03,-d*PI/2),16.56,5.44,d>0?15:19,true);
      wall.box(frame(x+3.57*d,0,135.3,0),0,-.11,0,2.82,5.97,1.76,chalk);
    }
    const p=frame(x,0,113.08,0);
    wall.box(p,0,-.125,0,24.32,5.81,9.28,chalk);
    cover(frame(x,0,113.77,0),19.38,11.87,5.46,8.56,.52);
    cover(frame(x,0,135.3,0),14.67,4.16,5.7,7.32,.44);
    frontage(frame(x,0,108.43,PI),24.32,5.45,17,true);
    frontage(frame(x,0,117.72,0),9.85,5.45,21,true);
    for(const d of sides){
      const t=frame(x,0,135.32+d*.91,d===1?0:PI);
      wood.box(t,0,4.35,-.72,9.94,1.45,1.41,pine);
      sign(t,0,4.46,.021,21,4.15);
      for(const s of sides)light(t,3.21*s,4.03,.52,.467);
    }
  }

  const roofs=new Map(nodes.map(n=>[n.name,n.geometry]));
  for(const node of nodes){
    if(node.name==='Object132'||node.name==='Object90'){
      // Two ledges have an independent contact strip above the tiles.
      const b=node.geometry.boundingBox,v=b.getSize(new T.Vector3());
      const {x,z}=b.getCenter(new T.Vector3());
      district(x,z);
      const p=frame(x,0,z,v.x>v.z?0:PI/2);
      stone.box(p,0,b.min.y,0,max(v.x,v.z),v.y,min(v.x,v.z),dark);
      wood.box(p,0,b.max.y-.062,0,max(v.x,v.z)+.08,.059,min(v.x,v.z)+.06,brass);
      continue;
    }
    if(!/^ian\d+$/.test(node.name))continue;
    const id=Number(node.name.slice(3)),geo=node.geometry;
    if(id!==1335&&(id<1459||id>1645))continue;
    const box=geo.boundingBox,{x,z}=box.getCenter(new T.Vector3());
    district(x,z);
    if(id===1335){inn();continue;}
    if(id===1493||id>=1634&&id<=1644){
      const w=box.getSize(new T.Vector3());
      arch(frame(x,0,z,w.x>w.z?0:PI/2),id===1493?0:id-1633);
    }else if(geo.groups.some(g=>g.materialIndex===23)){
      for(const [a,b] of wallLengths(geo))fence(a,b);
    }else{
      const f=foundation(geo);
      const peak=id===1535?roofs.get('Object124').boundingBox.max.y:box.max.y;
      const tall=peak>8;
      home(frame(f.x,0,f.z,f.angle),f.len,f.depth,id===1475?4.69:tall?5.38:5.45,
        peak,id,tall||id===1475?1.21:.36,f.depth>12);
    }
  }

  const group=new T.Group();group.name='金华城 · 婺州坊巷';
  const label={wood:'朱木梁柱',stone:'石基铜饰',wall:'粉墙宅院',silk:'花窗匾额',lamp:'绢灯',tile:'青瓦飞檐'};
  bins.forEach((byMaterial,i)=>{
    for(const [key,batch] of Object.entries(byMaterial)){
      if(!batch.pos.length)continue;
      const mesh=batch.mesh(['东市','北街','南巷'][i]+' · '+label[key],mats[key]);
      mesh.receiveShadow=mesh.castShadow=key!=='lamp'&&key!=='silk';
      group.add(mesh);
    }
  });
  parent.add(group);
  return lights;
}
