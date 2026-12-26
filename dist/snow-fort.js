import * as T from './vendor/three.module.js';
import {Batch,frame} from './snow-city-craft.js';

const {sin,cos,abs,PI}=Math;
const red=0x9d3322,iron=0x282934,teal=0x245054,oak=0x61372c,ebony=0x341f1f,
      bronze=0xc58b4e,brass=0xf3c47b,ice=0xe2eeff,rock=0x86939e;
const base={vertexColors:true,side:T.DoubleSide};

function inscription(){
  if(typeof document==='undefined')return new T.Texture();
  const c=document.createElement('canvas');c.width=1024;c.height=304;
  const g=c.getContext('2d'),wash=g.createLinearGradient(0,0,20,304);
  wash.addColorStop(0,'#201819');wash.addColorStop(.55,'#432324');wash.addColorStop(1,'#180e13');
  g.fillStyle=wash;g.fillRect(0,0,1024,304);
  g.strokeStyle='#b68b50';
  for(const d of [12,25]){g.lineWidth=d===12?6:3;g.strokeRect(d,d,1024-2*d,304-2*d);}
  for(const x of [41,983])for(const y of [42,262]){
    g.save();g.translate(x,y);g.rotate(PI/4);g.strokeRect(-14,-14,28,28);g.restore();
  }
  g.font='bold 213px "Kaiti SC","STKaiti","KaiTi","Songti SC",serif';
  g.textAlign='center';g.textBaseline='middle';g.fillStyle='#ffdfa0';
  g.shadowColor='#0f0b0c';g.shadowOffsetY=7;g.shadowBlur=4;
  [...'城雪炽'].forEach((letter,i)=>g.fillText(letter,212+300*i,156));
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;return tex;
}

function pigment(map,gain,bump){
  const m=new T.MeshStandardMaterial({...base,map,roughness:.76,bumpMap:map,bumpScale:bump});
  m.onBeforeCompile=s=>{
    s.uniforms.inkGain={value:gain};
    s.fragmentShader='uniform float inkGain;\n'+s.fragmentShader.replace('#include <map_fragment>',
      'diffuseColor.rgb*=.43+inkGain*texture2D(map,vMapUv).rgb;');
  };
  return m;
}

function lampSilk(){
  const mat=new T.MeshBasicMaterial({...base,toneMapped:false});
  mat.onBeforeCompile=s=>{
    s.vertexShader='varying vec2 silk;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nsilk=uv;');
    s.fragmentShader='varying vec2 silk;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      float bulb=pow(max(0.,sin(3.14159*silk.y)),2.4);
      float ribs=smoothstep(.006,.081,min(silk.x,1.-silk.x));
      vec3 fire=mix(vec3(.51,.019,.007),vec3(1.4,.345,.039),bulb);
      diffuseColor.rgb=fire*(.55+.45*ribs)*(.932+.068*sin(166.*silk.y));
      diffuseColor.rgb+=vec3(.4,.261,.084)*pow(bulb,5.);
    `);
  };
  return mat;
}

// Two hip-and-gable gatehouses and the taller beacon towers use the same
// brackets. All dimensions are in the frame of the wall, in world metres.
export function fortress(parent,assets,clock,low){
  const wood=new Batch(),trim=new Batch(),snow=new Batch(),tiles=new Batch(),lamps=new Batch(),
    panes=new Batch(),signs=new Batch(),masonry=new Batch(),banners=new Batch(),icicles=new Batch();
  const lights=[],sides=[-1,1];
  const beam=(p,x,y,z,w,h,d,c=oak)=>wood.box(p,x,y,z,w,h,d,c,2.19);
  const metal=(p,x,y,z,w,h,d,c=bronze)=>trim.box(p,x,y,z,w,h,d,c);
  const rim=(p,x,y,z,w,d,h=.095)=>snow.box(p,x,y,z,w,h,d,ice,2.6);
  function lantern(p,x,y,z,r=.37,drop=.51){
    lights.push(p(x,y,z));
    const part=(h,k,a,b,c)=>trim.pole(p(x,y+h,z),p(x,y+k,z),r*a,r*b,c,8);
    part(r,r+drop,.059,.049,ebony);
    part(-2.23*r,-r,.092,.131,red);
    part(-1.78*r,-1.64*r,.12,.12,brass);
    for(const side of sides){
      part(side*r,side*r*1.25,.73,.54,bronze);
      part(side*r*1.22,side*r*1.3,.57,.57,ebony);
    }
    const n=low?4:7;
    const radius=t=>r*(.56+.49*sin(PI*t)**.68);
    for(let k=0;k<n;k++){
      const a=k/n,b=(k+1)/n;
      lamps.pole(p(x,y+(a*2-1)*r,z),p(x,y+(b*2-1)*r,z),radius(a),radius(b),0xffffff,low?7:12,[a,b]);
    }
  }
  function arm(p,x,y,z,r){
    beam(p,x,y+r*2.19,z-.61,.14,.16,1.46,ebony);
    wood.pole(p(x,y+r*2.19-.55,z-1.08),p(x,y+r*2.19,z-.29),.073,.074,oak);
    rim(p,x,y+r*2.19+.16,z-.61,.14,1.46,.044);
    lantern(p,x,y,z,r,r*1.23);
  }
  function eaves(p,w,d,y,rise,hero){
    const nx=hero?(low?18:34):(low?8:14),ny=hero&&!low?8:4;
    const crown=w-d,crest=y+rise,up=hero?.98:1.34;
    for(const s of sides){
      const top=(u,t,dy=0)=>p(s*u*(w-d*t),y+rise*t*t+up*abs(u)**5*(1-t)+dy,s*d*(1-t));
      const hip=(u,t,dy=0)=>p(s*(w-d*t),y+rise*t*t+up*abs(u)**5*(1-t)+dy,s*u*d*(1-t));
      for(const surface of [top,hip]){
        const n=surface===top?nx:Math.ceil(nx*d/w);
        for(let i=0;i<n;i++){
          const a=i*2/n-1,b=(i+1)*2/n-1;
          for(let j=0;j<ny;j++){
            const l=j/ny,r=(j+1)/ny;
            const quad=(q,h,c)=>q.patch(surface(a,l,h),surface(b,l,h),surface(b,r,h),surface(a,r,h),c,
              a*w*.45,d*l*.48,b*w*.45,d*r*.48);
            quad(tiles,-.116,0x314450);
            quad(snow,0,i%3?0xdce9f7:0xd5e6f6);
            if(hero&&!low&&i>0)tiles.pole(surface(a,l,-.02),surface(a,r,-.02),.053,.038,0x728594,5);
          }
          const line=(h,k,c)=>trim.quad(surface(a,0,h),surface(b,0,h),surface(b,0,k),surface(a,0,k),c);
          line(-.14,-.37,teal);line(-.34,-.41,bronze);
          snow.quad(surface(a,0),surface(b,0),surface(b,0,-.143),surface(a,0,-.143),ice);
          wood.quad(surface(a,0,-.395),surface(b,0,-.395),surface(b,.54,-.45),surface(a,.54,-.45),ebony);
          if(hero&&!low){
            const mid=(a+b)*.5;
            const q=surface(mid,0,-.255);
            trim.pole(q,surface(mid,-.023,-.255),.102,.09,brass,7);
            const v=surface(a,0,-.05);
            icicles.pole(v,v.clone().setY(v.y-.33-.42*(.5+.5*cos(i*31.74))),.045,.001,0xcbe6fb,5);
          }
        }
      }
      for(const t of sides){
        for(let j=0;j<ny;j++){
          const a=j/ny,b=(j+1)/ny;
          tiles.pole(top(t,a,.064),top(t,b,.064),.152,.153,teal,6);
          snow.pole(top(t,a,.169),top(t,b,.169),.099,.104,ice,5);
        }
        const tip=p(s*t*(w+.33),y+up+.66,s*(d+.23));
        trim.pole(top(t,0,.07),tip,.16,.025,bronze,7);
        const v=top(t,.01,-.34);
        trim.pole(v,v.clone().setY(v.y-.44),.019,.025,brass,4);
        trim.pole(v.clone().setY(v.y-.64),v.clone().setY(v.y-.37),.158,.072,bronze,7);
      }
    }
    beam(p,0,crest-.25,0,2*crown+.66,.44,.45,teal);
    rim(p,0,crest+.19,0,2*crown+.7,.5,.134);
    for(const s of sides){
      const at=(x,dy)=>p(s*(crown+x),crest+dy,0);
      trim.pole(at(-.37,.17),at(.33,.49),.23,.17,bronze,7);
      trim.pole(at(.33,.49),at(.52,1.03),.17,.012,brass,6);
    }
  }
  function bracket(p,x,y,z,size=1){
    for(let j=0;j<3;j++){
      const a=y+j*.28*size,b=z+.34*j*size;
      beam(p,x,a,b,(.81+.57*j)*size,.265*size,(.55+.35*j)*size,j===1?teal:red);
      metal(p,x,a+.26*size,b,(.82+.57*j)*size,.049*size,(.56+.35*j)*size);
    }
  }
  function pennon(p,x,y,z,w,length){
    beam(p,x,y,z,w+.47,.094,.128);
    for(let i=0;i<6;i++)for(let k=0;k<12;k++){
      const a=i/6,b=(i+1)/6,l=k/12,h=(k+1)/12;
      const q=(u,v)=>p(x+w*(u-.5),y-length*v+.25*v*abs(2*u-1),z+.072*sin(u*12)*v);
      banners.patch(q(a,h),q(b,h),q(b,l),q(a,l),0xffffff,a,1-h,b,1-l);
    }
  }
  function watch(x,z,a,level,w,d,height){
    const p=frame(x,level,z,a);
    beam(p,0,0,0,w*2,height,d*2,ebony);
    for(let i=0;i<4;i++){
      const f=(u,h,v)=>i===0?p(u,h,v):i===1?p(-u,h,-v):i===2?p(v,h,-u):p(-v,h,u);
      const span=i<2?w:d,front=i<2?d:w;
      const bays=Math.ceil(span*.66);
      for(let j=0;j<=bays;j++){
        const u=span*(2*j/bays-1);
        wood.pole(f(u,0,front),f(u,height,front),.262,.221,red,8);
        bracket(f,u,height-1.43,front,.85);
        if(j===bays)break;
        const l=u+.193,r=u+2*span/bays-.193;
        panes.quad(f(l,1.45,front+.03),f(r,1.45,front+.03),f(r,height-1.5,front+.03),f(l,height-1.5,front+.03),0xffcf8b);
      }
      for(const h of [1.18,height-1.56])beam(f,0,h,front,2*span+.5,.24,.4,red);
      if(!low&&i<2)for(const s of sides)arm(f,s*(span-.85),height-2.65,front+1.3,.48);
    }
    eaves(p,w+2.05,d+1.93,height,3.68,false);
  }
  function court(p){
    for(const s of sides){
      const f=(u,y,v)=>p(u*s,y,v*s);
      for(const side of sides){
        for(const x of [3.85,8.97]){
          const a=x*side;
          wood.pole(f(a,.19,.548),f(a,10.46,.548),.34,.3,red,low?8:12);
          for(const h of [.28,.71,3.31,8.42,9.26])trim.pole(f(a,h,.548),f(a,h+.136,.548),.354,.352,bronze,8);
          bracket(f,a,9.38,.82,1.19);
        }
        pennon(f,side*6.52,8.88,.86,2.09,6.86);
        arm(f,side*4.66,7.33,1.97,.715);
        arm(f,side*8.11,7.36,1.9,.55);
      }
      for(const y of [8.97,10.06]){
        beam(f,0,y,.7,19.21,.45,.46,red);
        metal(f,0,y+.37,.97,19.29,.082,.091);
      }
      beam(f,0,10.49,1.76,20.19,.31,.57,teal);
      for(let k=-3;k<=3;k++)bracket(f,k*2.56,9.67,1.3,.9);
      beam(f,0,8.81,1.12,5.92,1.72,.24,ebony);
      signs.quad(f(-2.88,8.87,1.246),f(2.88,8.87,1.246),f(2.88,10.51,1.246),f(-2.88,10.51,1.246));
    }
    beam(p,0,10.61,0,18.9,.32,4.4,ebony);
    eaves(p,10.75,3.13,10.94,2.88,true);
    for(const s of sides){
      const x=s*25.23;
      for(const h of [.1,1.06,6.68])beam(p,x,h,0,32.2,h<1?.26:.19,1.04,ebony);
      beam(p,x,7.08,0,32.23,.32,1.52,teal);rim(p,x,7.4,0,32.38,1.55);
      for(let k=0;k<8;k++){
        const u=s*(11.09+4.01*k);
        beam(p,u,.09,0,.23,7.1,1.031,red);rim(p,u,7.49,0,.38,1.61);
        for(const side of sides){
          const f=(u,y,v)=>p(u*side,y,v*side);
          if(k%2===0)arm(f,side*u,5.07,1.52,.45);
        }
      }
      for(let j=0;j<(low?47:105);j++){
        const u=s*(9.35+j*31.83/(low?47:105));
        tiles.pole(p(u,7.34,-.89),p(u,7.78,0),.122,.104,teal);
        tiles.pole(p(u,7.78,0),p(u,7.34,.89),.104,.122,teal);
      }
      for(const side of sides){
        snow.quad(p(s*9.33,7.42,.92*side),p(s*41.37,7.42,.92*side),p(s*41.37,7.87,0),p(s*9.33,7.87,0),ice,10,1);
      }
    }
  }
  // Continuous parapets with real breaks between individual merlons.
  function battlements(p,length){
    const n=Math.ceil(length/3.17);
    for(let i=0;i<n;i++){
      const x=length*((i+.5)/n-.5);
      masonry.box(p,x,31.93,0,1.91,1.44,1.04,rock,2.4);
      rim(p,x,33.37,0,2.04,1.16,.17);
    }
    for(const h of [12.47,24.5,31.3]){
      masonry.box(p,0,h,0,length,.47,1.19,rock,4);
      rim(p,0,h+.47,.01,length,1.27);
    }
    for(let i=1;i<n;i+=7){
      const x=length*(i/n-.5);
      pennon(p,x,24.65,.84,2.65,8.1);
    }
  }
  for(const side of sides){
    court(frame(side<0?-42:49.3,0,-.26,PI/2));
    const x=side<0?-87.4:96.11;
    watch(x,-.45,PI/2,31.95,8.52,4.91,5.24);
    watch(3.88,side*50.24,0,31.95,11.84,5.15,5.69);
    for(const s of sides){
      watch(x,-.26+s*50.05,0,31.93,4.49,4.3,4.92);
      battlements(frame(4.1+side*51.06,0,s*52.73,s<0?0:PI),69);
      battlements(frame(side<0?-86:94.68,0,s*27.73,-side*PI/2),36.6);
    }
  }
  // Stone lanterns replace the four sculptural collision volumes on the
  // market face. Neither the treads nor the through passage are narrowed.
  for(const s of sides)for(const k of sides){
    const p=frame(s<0?-40.46:47.62,0,k*3.623-.25,s<0?PI/2:-PI/2);
    const block=(y,w,h,d)=>masonry.box(p,0,y,0,w,h,d,0x97a3b1,1.51);
    block(-.07,1.34,.37,1.92);block(.3,1.26,2.31,1.78);block(2.61,1.41,.25,1.88);
    for(const y of [.31,1.26,2.41])metal(p,0,y,0,1.31,.079,1.82);
    rim(p,0,2.86,0,1.42,1.9);
    for(const side of sides)for(const back of sides){
      wood.pole(p(.42*side,2.89,.5*back),p(.37*side,3.93,.45*back),.069,.052,red);
    }
    const point=p(0,3.41,0);lights.push(point);
    lamps.pole(p(0,2.97,0),p(0,3.85,0),.412,.368,0xffffff,8,[.03,.97]);
    trim.pole(p(0,3.9,0),p(0,4.31,0),1.05,.23,teal,8);
    snow.pole(p(0,3.98,0),p(0,4.39,0),1.048,.23,ice,8);
    trim.pole(p(0,4.37,0),p(0,4.65,0),.146,.019,brass);
  }

  // The high outer portals are a separate scale from the gates on the
  // playable street. Scarf joints carry the tiled canopies over the arch.
  for(const s of sides)for(const end of [false,true]){
    const p=end?frame(s<0?-82.08:90.64,0,-.38,-s*PI/2):frame(3.92,0,s*45.99,s<0?0:PI);
    const h=end?23.6:25.9,span=end?7:6.42;
    for(const k of sides){
      const x=k*(span+.87);
      beam(p,x,0,.18,1.23,h,.65,red);
      for(const y of [.3,2.83,13.67,h-2.3])metal(p,x,y,.24,1.31,.25,.71);
      arm(p,x,8.48,1.83,.93);
      if(!end)pennon(p,k*12.36,21.4,.64,3.08,16);
      for(let j=0;j<4;j++){
        masonry.box(p,k*(span+.21),j*h/4,.29,.38,h/4-.045,.46,0x87929d,1.8);
      }
    }
    beam(p,0,h-.34,.28,span*2+3.2,.67,.64,red);
    beam(p,0,h+.3,.42,span*2+2,.39,.95,teal);
    for(let j=-3;j<=3;j++)bracket(p,j*2.5,h+.41,.39,1.45);
    beam(p,0,h+1.52,1.82,19.5,.46,1.08);
    eaves(p,10.48,3.28,h+2.06,2.46,false);
    signs.quad(p(-4.1,h-.76,1.94),p(4.1,h-.76,1.94),p(4.1,h+1.63,1.94),p(-4.1,h+1.63,1.94));
    beam(p,0,h-.81,1.83,8.52,2.53,.2,ebony);
  }

  // Lantern garlands are suspended between the gable ends, above the
  // widest part of the trading street. Cable and lamp share each joint.
  for(const x of [-23.76,-8.53,16.74]){
    const y=x< -20?6.85:7.05;
    const front=x< -20?-26.45:-11.69;
    const back=x< -20?11.41:x<0?10.38:11.38;
    const point=t=>new T.Vector3(x+.18*sin(PI*t),y-5.29*t*(1-t),front+(back-front)*t);
    const n=x< -20?14:10;
    for(let j=0;j<n;j++){
      const a=point(j/n),b=point((j+1)/n);
      trim.pole(a,b,.023,.023,ebony,4);
      if(j===0)continue;
      const size=j%2?.215:.291;
      lantern(frame(a.x,a.y,a.z,0),0,-size-.15,0,size,.16);
    }
  }
  const silk=new T.MeshStandardMaterial({...base,map:assets.banner,roughness:.93});
  silk.onBeforeCompile=s=>{
    s.uniforms.seconds=clock;
    s.vertexShader='uniform float seconds;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float t=1.-uv.y;
      vec2 gust=vec2(.63,.31)*sin(3.6*t+seconds*1.85-position.x*.72-position.z*.26);
      transformed.xz+=t*t*(gust+.11*sin(uv.x*13.2+seconds));
    `);
  };
  function finish(){
    const group=new T.Group();group.name='炽雪城 · 双阙与角楼';parent.add(group);
    for(const [b,name,m,cast] of [
      [wood,'丹梁',pigment(assets.wood,3.54,.014),true],
      [trim,'鎏金斗拱',new T.MeshStandardMaterial({...base,metalness:.39,roughness:.43}),false],
      [snow,'重檐覆雪',pigment(assets.grain,1.72,.013),true],
      [tiles,'青瓦',pigment(assets.roof,2.25,.017),false],
      [lamps,'垂灯',lampSilk(),false],
      [icicles,'冰挂',new T.MeshStandardMaterial({...base,roughness:.17}),false],
      [panes,'城楼灯火',new T.MeshBasicMaterial({...base,map:assets.paper,toneMapped:false}),false],
      [banners,'风雪旌旗',silk,true],
      [signs,'炽雪匾额',new T.MeshBasicMaterial({...base,map:inscription(),toneMapped:false}),false],
      [masonry,'雉堞',pigment(assets.brick,2.28,.054),true]
    ]){
      const o=b.mesh(name,m);o.castShadow=cast;o.receiveShadow=true;group.add(o);
    }
  }
  return {lantern,arm,lights,finish};
}
