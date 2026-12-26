import * as T from './vendor/three.module.js';
import {Batch,frame} from './snow-city-craft.js';

const {abs,sin,cos,PI}=Math;
const red=0x922f1d,oak=0x754539,ink=0x312328,iron=0x302932,verdigris=0x264144,
      rope=0x604233,brass=0xb07a3f,light=0xffbd70;
const local=frame(-65,0,-48,-PI/6);

// The crossing is high above the mission path. All coordinates below are
// metres in the bridge frame, with the old valley road passing underneath.
export function dressHeights(model,assets,low,clock){
  const batch=()=>new Batch();
  const timber=batch(),ironwork=batch(),lanterns=batch(),tiles=batch(),rock=batch(),cloth=batch();
  const group=new T.Group();group.name='一线天 · 飞梁与悬寺';
  let seed=1538;
  function random(){return (seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;}
  const sides=[-1,1];
  function rod(a,b,r,color,n=low?3:5){
    ironwork.pole(a,b,r,r,color,n);
  }

  // Vertical lamellae and a broken perimeter at the foot of the belvedere.
  // V coordinates depend on height rather than fragment count, so the long
  // vertical strata meet at the same scale across adjacent pieces.
  function spur(x,z,top,r,d,bottom,lean){
    const n=low?8:13;
    const flutes=Array.from({length:n},()=>.8+random()*.42);
    let row;
    for(const [t,w] of [[0,1.2],[.24,1.14],[.29,1.02],[.67,.97],[.82,1.05],[.96,.93],[1,.81]]){
      const next=[];
      for(let j=0;j<n;j++){
        const a=j*2*PI/n,rate=flutes[j]*w*(.92+random()*.14);
        // The path widens below the overhanging rock. Tuck the foot of
        // the outcrop into that bank rather than end it above the road.
        const foot=bottom>0&&top<30?Math.sign(x)*7*(1-t)**3:0;
        next.push(local(x+lean*(1-t)+foot+rate*r*cos(a),bottom+(top-bottom)*t+random()*(t===1 ? .24 : 1.12),z+rate*d*sin(a)));
      }
      if(row)for(let j=0;j<n;j++){
        const k=(j+1)%n,a=row[j],b=row[k],c=next[k],e=next[j];
        const shade=t<.3?0x86746b:t>.95?0xe4cdb2:0xbdb2a1;
        rock.patch(a,b,c,e,shade,j*r*PI/(4*n),a.y/9,(j+1)*r*PI/(4*n),e.y/9);
      }
      row=next;
    }
    for(let j=0;j<n;j++){
      const mid=local(x,top,z);
      rock.quad(mid,row[j],row[(j+1)%n],mid,0x8f905c,0);
    }
  }
  for(const s of sides){
    const x=s<0?-15.45:17.9;
    spur(x,0,25.32,4.4,5.4,5.9,s*2.8);
    spur(x+s*1.8,4.1,23.27,3.98,2.45,5.5,s*2.3);
    spur(x+s*1.1,-3.7,21.44,3.46,2.12,5.8,s*1.72);
  }
  spur(-36,-1.4,43.25,9.86,9.26,-3,2);
  spur(-31.2,5.7,41.56,4.9,4.27,2,3);
  spur(-43.2,-6.26,41.9,5.98,5.48,1,-3);

  // Low, bowed roof planes with upturned corners, ridge beads and a dark
  // soffit. The gallery and the high monastery share the same timber joints.
  function pavilion(cx,z,base,size,levels){
    const up=(x,h,d)=>local(cx+x*size,base+h*size,z+d*size);
    timber.box(up,0,-.4,0,9,.44,9,oak,1.8);
    for(let l=0;l<levels;l++){
      const y=3.85*l,w=3.56-.32*l,edge=w+1.46;
      const finish=l===levels-1;
      const height=finish?4.25:1.96;
      const dark=finish?0x728184:0x627075;
      timber.box(up,0,y,0,2*w-.15,3.18,2*w-.15,ink,3);
      for(let face=0;face<4;face++){
        const a=face*PI/2;
        const p=(x,h,d)=>up(x*cos(a)+d*sin(a),y+h,d*cos(a)-x*sin(a));
        const bays=low?2:4;
        for(let j=0;j<bays;j++){
          const x=w*(j*2/bays-1),x2=x+2*w/bays;
          timber.box(p,x,0,w,.29,3.05,.29,red);
          timber.box(p,x,2.35,w+.17,.6,.35,.7,verdigris);
          if(!low)timber.box(p,x,2.7,w+.31,1.1,.35,1.12,red);
          const window=(u,h)=>p(u,h,w+.01);
          lanterns.quad(window(x+.23,.81),window(x2-.23,.81),window(x2-.23,2.31),window(x+.23,2.31),l%2?0xeb853e:light);
          if(!low)timber.box(p,(x+x2)*.5,.81,w+.03,.08,1.5,.08,red);
        }
        timber.box(p,0,2.62,w+.24,w*2+.87,.29,.58,red);
        if(!low)timber.box(p,0,1.01,w+.14,2*w,.11,.12,ink);
        const span=(u,t,offset=0)=>{
          const reach=edge*(1-t)+(finish ? .11 : w-.35)*t;
          return p(u*reach,3.04+t*t*height+1.03*abs(u)**4*(1-t)+offset,reach);
        };
        const cols=low?6:12,rows=low?3:6;
        for(let j=0;j<cols;j++){
          const u=2*j/cols-1,v=2*(j+1)/cols-1;
          for(let k=0;k<rows;k++){
            const a=k/rows,b=(k+1)/rows;
            tiles.patch(span(u,a),span(v,a),span(v,b),span(u,b),dark,u*edge/1.8,a*1.53,v*edge/1.8,b*1.53);
            if(!j){
              rod(span(u,a,.08),span(u,b,.08),.11*size,verdigris);
              if(!low)rod(span(u,a,.17),span(u,b,.17),.044*size,brass,4);
            }
          }
          timber.quad(span(u,0),span(v,0),span(v,0,-.3),span(u,0,-.3),verdigris);
          rod(span(u,0,-.27),span(v,0,-.27),.053*size,brass,4);
        }
        rod(span(-1,0),p(-edge-.47,4.62,edge+.47),.1*size,brass);
        const corner=span(-1,0,-.14),end=span(-1,0,-.88);
        rod(corner,end,.035*size,ink);
        lanterns.pole(end,span(-1,0,-1.36),.16*size,.22*size,0xf77d31,6);
      }
    }
    const y=3.85*(levels-1)+7.29;
    ironwork.pole(up(0,y,0),up(0,y+2.8,0),.19*size,.008,brass,6);
    for(let i=0;i<4;i++){
      const r=(.49-i*.087)*size;
      ironwork.pole(up(0,y+.46*i,0),up(0,y+.46*i+.26,0),r,.1*size,brass,6);
    }
  }
  // The outer shrine is framed over the east shoulder when locking on
  // from the western gate. All three columns are beyond the playable rock.
  spur(47.7,100.65,16.5,7.38,7.93,-4,1);
  spur(43.3,98.5,15.16,4.9,5.24,-2,2);
  spur(53.7,98.2,16.5,5.11,4.54,-3,-1);
  pavilion(47.7,100.65,16.84,.76,2);
  pavilion(54.6,98.2,16.77,.52,1);
  pavilion(-36,-1.4,43.7,1.36,4);
  pavilion(-43.2,-6.26,42.32,.64,1);

  // Follow the inward curve of each cliff with a cantilevered timber path.
  // One end climbs to a hanging prayer hall. Braces fan into the rock face.
  function gallery(path){
    for(let i=0;i<path.length-1;i++){
      const [x,y,z]=path[i],[xx,yy,zz]=path[i+1];
      const dx=xx-x,dz=zz-z,length=Math.hypot(dx,dz);
      const pt=(f,d,h)=>local(x+f*dx+d*dz/length,y+f*(yy-y)+h,z+f*dz-d*dx/length);
      for(const sign of sides){
        const side=(f,h)=>pt(f,sign*1.12,h);
        timber.quad(side(0,0),side(1,0),side(1,-.33),side(0,-.33),oak,length*.4,.19);
        rod(side(0,.9),side(1,.9),.069,red);
        if(!low)rod(side(0,.53),side(1,.53),.042,brass);
        for(const f of (low?[0]:[0,.5]))rod(side(f,-.41),side(f,1.11),.092,oak);
      }
      timber.quad(pt(0,-1.25,0),pt(0,1.25,0),pt(1,1.25,0),pt(1,-1.25,0),oak,1,length/3);
      timber.quad(pt(0,-1.25,-.32),pt(0,1.25,-.32),pt(1,1.25,-.32),pt(1,-1.25,-.32),ink,1,length/3);
      rod(pt(0,-1.55,-.38),pt(0,1.55,-.38),.19,ink);
      const direction=Math.sign(x*dz);
      rod(pt(0,-direction*1.14,-.38),pt(0,direction*5,-5.5),.2,oak);
      rod(pt(0,-direction*1.14,-.38),pt(0,direction*4,-.38),.23,oak);
    }
  }
  gallery([[-13,25.9,0],[-10.15,26.5,-5],[-10.7,27.9,-9],[-11.8,29.2,-14],[-11.8,30,-19],[-11.6,30.32,-23],[-12.8,30.32,-26]]);
  gallery([[15,25.9,0],[13.55,25.9,-5],[14.41,25.66,-9],[15.4,25.1,-13],[16.5,24.4,-18],[17.1,24.4,-23],[20,24.4,-29]]);
  timber.box(local,-13.69,29.8,-21.3,7.1,.56,8,ink,2);
  for(let i=0;i<4;i++){
    const z=-24.1+i*1.9;
    rod(local(-10.51,29.82,z),local(-16.4,23.6,z),.26,red,5);
    rod(local(-10.51,29.82,z),local(-17,29.82,z),.26,ink,5);
  }
  pavilion(-13.68,-21.3,30.38,.83,2);

  // Anchored plank bridge. The hand line and load-bearing main cable
  // follow different curves, so each suspended tie has a distinct length.
  const left=-11.43,right=14.25,width=1.23;
  const xAt=t=>left+(right-left)*t;
  const deck=t=>20.82+5.14*(2*t-1)**2;
  const cable=t=>22.79+8.62*(2*t-1)**2;
  const n=low?36:66;
  for(let j=0;j<n;j++){
    const a=(j+.051)/n,b=(j+.949)/n;
    const edge=width+.08+random()*.18;
    const p=(t,d,h=0)=>local(xAt(t),deck(t)+h,d);
    const top=[p(a,edge),p(b,edge),p(b,-edge),p(a,-edge)];
    const bottom=[p(a,edge,-.15),p(b,edge,-.15),p(b,-edge,-.15),p(a,-edge,-.15)];
    timber.quad(...top,j%3===0?0x985e43:0x7b4b33);
    timber.quad(...bottom,j%4===0?0x62351e:0x492915);
    for(let k=0;k<4;k++){
      const l=(k+1)%4;
      timber.quad(top[k],top[l],bottom[l],bottom[k],0x50311c);
    }
  }
  for(const side of sides){
    const on=(t,y)=>local(xAt(t),y,side*width);
    const spans=low?18:32;
    for(let j=0;j<spans;j++){
      const a=j/spans,b=(j+1)/spans;
      rod(on(a,deck(a)-.21),on(b,deck(b)-.21),.148,ink);
      rod(on(a,deck(a)+1.09),on(b,deck(b)+1.09),.058,rope);
      rod(on(a,cable(a)),on(b,cable(b)),.116,iron);
      if(!low)rod(on(a,deck(a)+.51),on(b,deck(b)+.51),.041,rope,3);
      if(j%2===0||low){
        rod(on(a,deck(a)-.27),on(a,cable(a)),.058,rope);
        if(side===1)rod(local(xAt(a),deck(a)-.27,-1.61),local(xAt(a),deck(a)-.27,1.61),.103,ink);
      }
    }
    const x=side===-1?left:right,anchor=x+side*3.09;
    timber.box(local,anchor,25.39,0,6.43,.57,5.38,oak,2.4);
    for(const s of sides){
      const mast=(y,dx=0)=>local(x+dx*side,y,s*1.49);
      timber.pole(mast(24.72),mast(32.46),.29,.224,red,8);
      rod(mast(25.22),mast(19.2,4.75),.28,oak);
      rod(mast(25.22),mast(25.22,7.1),.28,ink);
      rod(mast(31.43),mast(25.95,5.76),.119,iron);
      ironwork.pole(mast(32.44),mast(33.4),.32,.01,brass);
      for(const y of [26.09,30.96,31.79])rod(mast(y),mast(y+.24),.32,brass,7);
      const hang=(y)=>local(x,y,s*2.26);
      rod(hang(31.39),hang(30.48),.044,iron);
      lanterns.pole(hang(30.49),hang(29.58),.34,.36,0xff8834,8);
      rod(hang(29.58),hang(29.47),.29,brass);
      rod(hang(29.47),hang(28.95),.057,red);
    }
    timber.box(local,x,31.22,0,.46,.46,5.66,ink);
    timber.box(local,x,30.03,0,.29,.26,3.31,red);
    for(const f of [.09,.19,.31,.43]){
      const t=side<0?f:1-f;
      const x=xAt(t),y=cable(t),drop=1.17+random()*.86;
      const point=(u,v)=>local(x+u*.52+v*.33,y-v*drop,1.39+.097*sin(v*5+u));
      const rows=low?3:6;
      for(let j=0;j<rows;j++){
        const a=j/rows,b=(j+1)/rows;
        cloth.patch(point(0,a),point(1,a),point(1,b),point(0,b),j===rows-1?0xeea942:0xc43219,0,a,1,b);
      }
    }
  }
  const base={side:T.DoubleSide,vertexColors:true};
  const surface=(map,gain)=>{
    const m=new T.MeshLambertMaterial({...base,map});
    m.onBeforeCompile=s=>{
      s.uniforms.ridgeGain={value:gain};
      s.fragmentShader='uniform float ridgeGain;\n'+s.fragmentShader.replace('#include <map_fragment>',
        'diffuseColor.rgb*=vec3(.28)+texture2D(map,vMapUv).rgb*ridgeGain;');
    };
    return m;
  };
  const pennant=new T.MeshLambertMaterial(base);
  pennant.onBeforeCompile=s=>{
    s.uniforms.bridgeTime=clock;
    s.vertexShader='uniform float bridgeTime;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float breeze=position.z*.75+bridgeTime*3.1-uv.y*4.2;
      transformed.z+=uv.y*(.16*sin(breeze)+.24);
      transformed.x+=uv.y*.24*cos(breeze+.74);
    `);
  };
  for(const [b,name,m] of [
    [rock,'桥头 · 断岩',surface(assets.schist,1.04)],
    [timber,'山寺 · 悬廊',surface(assets.wood,3.62)],
    [tiles,'山寺 · 飞檐',surface(assets.roof,3.08)],
    [ironwork,'悬桥 · 锚索',new T.MeshLambertMaterial(base)],
    [lanterns,'悬桥 · 灯窗',new T.MeshBasicMaterial({...base,map:assets.paper,color:0xf9c891,toneMapped:false})],
    [cloth,'悬桥 · 祈愿幡',pennant]
  ]){
    const mesh=b.mesh(name,m);mesh.receiveShadow=!low&&m.isMeshLambertMaterial;
    group.add(mesh);
  }
  model.add(group);
}
