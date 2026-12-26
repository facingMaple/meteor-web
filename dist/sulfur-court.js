import * as T from './vendor/three.module.js';
import {Batch,frame} from './snow-city-craft.js';

const {PI,sin,cos,abs}=Math;
const ink=0x302228, lacquer=0xb53a1e, dark=0x50201a, ochre=0x9f562b;
const jade=0x355254, gilt=0xf2be62, bronze=0xad6b35, iron=0x302630;

// Lantern-paper light behind the bronze fretwork. Its intensity changes
// gently, independent of distance and of the stronger pulses on the lava.
function sunWheel(clock){
  const m=new T.ShaderMaterial({
    side:T.DoubleSide,uniforms:{clock},toneMapped:false,
    vertexShader:`
      varying vec2 q;
      void main(){
        q=uv*2.-1.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 q;
      uniform float clock;
      void main(){
        float r=length(q);
        if(r>1.) discard;
        float angle=atan(q.y,q.x);
        float width=max(fwidth(r),.004);
        float swirl=cos(9.*angle-6.5*r);
        float tongues=smoothstep(.24,.37,r)*(1.-smoothstep(.57,.84,r+.138*swirl));
        float disc=1.-smoothstep(.328,.328+width,r);
        float cutout=max(disc,tongues*(1.-smoothstep(-.24,.04,swirl)));
        cutout=max(cutout,1.-smoothstep(.025,.025+width,abs(r-.84)));
        cutout=max(cutout,1.-smoothstep(.018,.018+width,abs(r-.409)));
        vec3 alloy=mix(vec3(.074,.013,.008),vec3(.51,.19,.026),r*.71+.14*swirl);
        vec3 light=mix(vec3(1.,.149,.012),vec3(1.,.728,.21),disc*(1.-r));
        light*=.94+.06*sin(clock*2.47+r*2.);
        gl_FragColor=vec4(mix(alloy,light,cutout),1.);
        #include <colorspace_fragment>
      }`
  });
  return m;
}

function prayerSilk(assets,clock){
  const m=new T.MeshLambertMaterial({map:assets.banner,side:T.DoubleSide,vertexColors:true});
  m.onBeforeCompile=s=>{
    s.uniforms.emberWind=clock;
    s.vertexShader='uniform float emberWind;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float f=1.-uv.y;
      float gust=2.05*emberWind+position.x*.34-position.z*.21-5.38*f;
      transformed.x+=f*(.32+.26*sin(gust));
      transformed.z+=f*(.25*cos(gust+.65)+.091*cos(gust*1.54+uv.x*5.));
      transformed.y+=f*.087*sin(gust*1.28+uv.x*1.7);
    `);
    s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
      vec2 q=vMapUv;
      // Mirror the top woven diamond only, never the lettering.
      vec3 trim=texture2D(map,vec2(q.x,.999-.52*min(q.y,1.-q.y))).rgb;
      float crease=sin(q.x*17.7+q.y*3.1);
      diffuseColor.rgb*=trim*(.96+.243*crease);
    `);
  };
  return m;
}

// The northern ledges lie beyond the lava. Build directly in world metres,
// so these meshes never become waypoints, blockers or dynamic scene props.
export function buildCourt(parent,assets,clock,low){
  const group=new T.Group();
  group.name='炎硫 · 金乌镇火宫';
  const rock=new Batch(),stone=new Batch(),timber=new Batch(),metal=new Batch();
  const tile=new Batch(),windows=new Batch(),lamps=new Batch(),silk=new Batch(),wheel=new Batch();
  let seed=3426;
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const rod=(a,b,r,color,n=low?4:6)=>metal.pole(a,b,r,r,color,n);

  // Jagged feet descend into the lake, below its lowest displaced level.
  function pedestal(p,x,z,h,w,d){
    const count=low?8:13;
    const ribs=Array.from({length:count},(_,i)=>[(i+.21*random())*2*PI/count,.8+.4*random()]);
    let prior;
    for(const [y,r,tint] of [[-27,1.28,0x4c343a],[-15,1.24,0xb66947],[h-6,1.05,0x9a887e],
      [h-4.4,.91,0x776863],[h-1.2,1,0xbaa193],[h,.78,0x967664]]){
      const band=ribs.map(([a,v])=>{
        const r0=r*v*(.96+.11*random());
        return p(x+w*r0*cos(a),y-.83*random(),z+d*r0*sin(a));
      });
      for(let i=0;i<count;i++){
        const j=(i+1)%count;
        if(prior)rock.patch(prior[i],prior[j],band[j],band[i],tint,
          i*w/count,prior[i].y*.13,(i+1)*w/count,band[i].y*.13);
        if(y===h)rock.quad(band[j],band[i],p(x,h,z),p(x,h,z),0x9f8978,0);
      }
      prior=band;
    }
  }

  function platform(p,w,d){
    pedestal(p,0,0,-.89,w*1.09,d*1.16);
    for(let i=-1;i<=1;i+=2){
      pedestal(p,i*w*.79,d*.57,-1.96,w*.43,d*.6);
      pedestal(p,i*w*.38,d*.87,-4.28,w*.29,d*.38);
    }
    stone.box(p,0,-6,0,w*1.86,5.38,d*1.86,0x968885,5.2);
    for(let i=0;i<3;i++){
      stone.box(p,0,-1.18+i*.37,0,w*1.94+.48*i,.38,d*1.94+.49*i,i===1?0x665355:0xb3aba0,4);
    }
    stone.box(p,0,-.1,0,w*2,.1,d*2,0xb8ad94,4);
    const n=Math.round(w/2.35);
    for(const sign of [-1,1]){
      const z=d-.14;
      for(let i=0;i<n;i++){
        const x=sign*(w-.22-i*(w-2.63)/(n-1));
        stone.box(p,x,-.02,z,.35,1.18,.35,0xd9c4a6,1.3);
        metal.box(p,x,1.16,z,.48,.129,.48,bronze);
        if(!low)metal.pole(p(x,1.28,z),p(x,1.58,z),.23,.039,gilt,5);
      }
      for(const y of [.44,.97])timber.box(p,sign*(w+2.14)/2,y,z,w-2.61,.126,.156,lacquer,2.64);
    }
    // The stairs lead down to the outer incense platform, not to the arena.
    for(let i=0;i<7;i++)stone.box(p,0,-1.87,d+.3+i*.39,4.8,1.84-.247*i,.41,0xb9a596,2.8);
    stone.box(p,0,-3,d+1.42,5.45,1.19,3.13,0x9b8774,4.3);
    for(const sign of [-1,1]){
      stone.box(p,sign*1.92,-7.1,d+1.83,.84,4.23,1.1,0x948681,2.7);
      rod(p(sign*1.92,-3,d+2.6),p(sign*1.92,-7,d-1.53),.37,dark);
    }
  }

  function lantern(p,x,y,z,r){
    const at=h=>p(x,y+h*r,z);
    rod(at(.97),at(2.27),r*.097,bronze,4);
    const bands=[[1.18,.61],[.95,.89],[.38,1],[-.38,1],[-.95,.89],[-1.18,.61]];
    for(let i=1;i<bands.length;i++){
      const [top,a]=bands[i-1],[bottom,b]=bands[i];
      lamps.pole(at(top),at(bottom),r*a,r*b,
        [0,0xb7260c,0xff6419,0xffba43,0xff5c16,0xb7270c][i],low?6:9);
    }
    for(const side of [-1,1])metal.pole(at(side*1.16),at(side*1.4),r*.77,r*.64,gilt);
    metal.pole(at(-1.4),at(-2.59),r*.08,r*.21,lacquer,4);
  }

  // Curved hip roofs. Four trapezoids share a single set of corner curves;
  // the upper roof ends at a straight ridge with paired upswept finials.
  function roof(p,y,w,d,rise,topW,topD,primary){
    const segments=low?4:primary?9:6;
    const last=topD===0;
    for(let side=0;side<4;side++){
      const long=side%2===0,sign=side<2?1:-1;
      const outer=long?w:d,inner=long?topW:topD;
      const point=(u,t,h=0)=>{
        const x=w+(topW-w)*t,z=d+(topD-d)*t;
        const flare=(1-t)*(1-t)*Math.pow(abs(u),4.3)*Math.min(d*.238,1.72);
        const level=y+h+rise*(.31*t+.69*t*t)+flare;
        return long?p(sign*u*x,level,sign*z):p(sign*x,level,-sign*u*z);
      };
      const n=Math.max(6,Math.ceil(outer*(low?.98:1.85)));
      for(let i=0;i<n;i++){
        const a=-1+2*i/n,b=-1+2*(i+1)/n;
        // Black ceramic courses with projecting bronze drips.
        for(let j=0;j<segments;j++){
          const t=j/segments,k=(j+1)/segments;
          const a0=point(a,t),a1=point(a,k),b0=point(b,t),b1=point(b,k);
          const v0=(outer+(inner-outer)*t)*.225,v1=(outer+(inner-outer)*k)*.225;
          tile.quad(a0,b0,b1,a1,0xb8d6de);
          tile.uv.splice(-8,8,a*v0,t*1.42,b*v0,t*1.42,b*v1,k*1.42,a*v1,k*1.42);
          if(!i){
            rod(point(a,t,.086),point(a,k,.086),primary?.139:.092,jade);
            if(!low&&primary)rod(point(a,t,.198),point(a,k,.198),.042,gilt,4);
          }else if(primary&&!low&&i%3===0)rod(point(a,t,.036),point(a,k,.036),.053,0x38505e,4);
        }
        timber.quad(point(a,0),point(b,0),point(b,0,-.25),point(a,0,-.25),jade);
        metal.quad(point(a,0,-.215),point(b,0,-.215),point(b,0,-.313),point(a,0,-.313),gilt);
        timber.quad(point(a,0,-.313),point(b,0,-.313),point(b,.53,-rise*.395-.41),point(a,.53,-rise*.395-.41),ink);
        if(!low&&primary)rod(point(a,0,-.32),point(a,.53,-rise*.395-.41),.066,ochre,4);
      }
      const riseAtTip=point(-1,0),toward=point(-1,.187);
      const wing=riseAtTip.clone().sub(toward).setY(0).normalize();
      const tip=(distance,lift)=>riseAtTip.clone().addScaledVector(wing,distance).add(new T.Vector3(0,lift,0));
      metal.pole(tip(0,0),tip(.46,.41),.225,.157,bronze);
      metal.pole(tip(.46,.41),tip(.65,1.16),.156,.006,gilt);
      if(primary){
        const chain=tip(.1,-.18),bell=tip(.1,-.87);
        rod(chain,bell,.037,bronze,4);
        metal.pole(bell,tip(.1,-1.29),.104,.245,gilt,6);
      }
    }
    if(last){
      rod(p(-topW,y+rise,0),p(topW,y+rise,0),.203,jade,6);
      rod(p(-topW,y+rise+.182,0),p(topW,y+rise+.182,0),.066,gilt,4);
      for(const s of [-1,1]){
        const at=(x,h)=>p((topW+x)*s,y+rise+h,0);
        metal.pole(at(-.74,.15),at(.11,.47),.224,.293,bronze);
        metal.pole(at(.11,.47),at(.17,1.4),.293,.013,gilt);
        if(!low)metal.pole(at(.21,.35),at(.69,.87),.181,.008,gilt);
      }
    }
  }

  function hall(p,y,w,d,h,primary){
    timber.box(p,0,y,0,w*2-.38,h,d*2-.38,ink,3.72);
    for(let side=0;side<4;side++){
      const long=side%2===0,s=side<2?1:-1;
      const span=long?w:d,depth=long?d:w;
      const f=(x,a,z)=>long?p(s*x,y+a,s*z):p(s*z,y+a,-s*x);
      const n=primary?(long?6:4):long?4:2;
      for(let i=0;i<=n;i++){
        const x=span*(2*i/n-1);
        const point=h=>f(x,h,depth);
        timber.pole(point(0),point(h-.12),.245,.187,lacquer,low?5:8);
        metal.pole(point(.08),point(.33),.297,.275,bronze);
        if(!low)for(const b of [.5,h-1.49])metal.pole(point(b),point(b+.108),.25,.25,gilt);
        if(i<n){
          const left=x+.183,right=x+2*span/n-.183;
          const at=(u,v)=>f(u,v,depth-.104);
          windows.patch(at(left,.97),at(right,.97),at(right,h-1.23),at(left,h-1.23),
            (i+side)%3===0?0xffb766:0xffe5a4,0,.13,.86,.92);
          if(!low)timber.box(f,(left+right)/2,.95,depth-.053,.101,h-2.14,.11,dark,1.7);
        }
        // Three progressively wider bracket courses carry the rafters.
        const courses=low?2:3;
        for(let j=0;j<courses;j++){
          const b=h-1.19+.281*j;
          timber.box(f,x,b,depth+.216+j*.21,.73+j*.46,.272,.71+j*.42,j===1?jade:lacquer,2);
          if(!low&&primary)metal.box(f,x,b+.225,depth+.57+j*.428,.73+j*.46,.043,.052,bronze);
        }
      }
      for(const [b,c,ht] of [[.64,dark,.28],[h-1.38,ochre,.18],[h-.57,jade,.29]]){
        timber.box(f,0,b,depth+.013,span*2+.53,ht,.32,c,3.16);
      }
      if(long&&primary)for(const k of [-1,1]){
        timber.box(f,k*(w-.33),h-.86,depth+1.14,.16,.21,2.4,ochre,1.18);
        lantern(f,k*(w-.33),h-1.86,depth+2.24,.484);
      }
    }
  }

  function emblem(p){
    const at=(u,v)=>p(u,2.92+v,6.27);
    const r=2.04;
    timber.box(p,0,.25,6.02,4.94,5.17,.41,dark,1.74);
    wheel.quad(at(-r,-r),at(r,-r),at(r,r),at(-r,r),0xffffff);
    const sectors=low?18:36;
    for(let i=0;i<sectors;i++){
      const edge=(a,d)=>at(cos(a)*d,sin(a)*d);
      const theta=2*PI*i/sectors;
      rod(edge(theta,r),edge(theta+2*PI/sectors,r),.114,gilt);
      if(!(i%(sectors/9)))metal.pole(edge(theta,r),edge(theta+.111,r+.38),.168,.004,bronze);
    }
  }

  function flag(p,x,y,z,w,h){
    const n=low?4:8,m=low?6:12;
    const at=(u,t)=>p(x+w*(u-.5),y-t*h+.45*t*abs(2*u-1),z+.109*sin(15.8*u-.61*t));
    rod(p(x-w*.64,y,z),p(x+w*.64,y,z),.073,gilt);
    for(let i=0;i<n;i++)for(let j=0;j<m;j++){
      const a=i/n,b=(i+1)/n,s=j/m,t=(j+1)/m;
      silk.patch(at(a,t),at(b,t),at(b,s),at(a,s),0xffead1,a,1-t,b,1-s);
    }
  }

  function palace(p){
    platform(p,11.45,7.97);
    hall(p,0,9.43,5.65,5.96,true);
    roof(p,6,12.71,8.42,2.18,6.7,3.61,true);
    hall(p,8.12,6.59,3.49,3.86,false);
    roof(p,12,9.54,6.21,3.43,4.11,0,true);
    emblem(p);
    for(const s of [-1,1]){
      const x=s*7.55;
      rod(p(x,1,7.7),p(x,1,8.68),.095,bronze);
      flag(p,x,1,8.64,2.21,6.12);
    }
  }

  function spire(p,tiers){
    platform(p,5.82,5.31);
    for(let i=0;i<tiers;i++){
      const y=i*5.23,r=4.23-.45*i;
      hall(p,y,r,r,3.74,false);
      const last=i===tiers-1;
      roof(p,y+3.75,r+1.95,r+1.95,last?3.84:1.48,last?.21:r-.34,last?0:r-.34,false);
    }
    const top=tiers*5.23+2.24;
    metal.pole(p(0,top,0),p(0,top+3.43,0),.32,.017,bronze);
    for(let i=0;i<4;i++)metal.pole(p(0,top+i*.57,0),p(0,top+.28+i*.57,0),.72-.109*i,.13,gilt);
  }

  function chain(a,b){
    const sag=a.distanceTo(b)*.27;
    const at=t=>{
      const v=a.clone().lerp(b,t);v.y-=4*t*(1-t)*sag;return v;
    };
    for(let i=0;i<24;i++){
      const p=at(i/24);
      rod(p,at((i+1)/24),.137,iron,5);
      if(i>0&&i%3===0){
        const f=frame(p.x,p.y,p.z,Math.atan2(a.z-b.z,b.x-a.x));
        flag(f,0,0,0,1.11,1.52+2*random());
      }
    }
  }
  for(const [x,y,z,angle,tx,ty,tz,levels] of [
    [-53,2.3,-92,.219,-74,6.2,-107,3],
    [50,8.03,-91,-.49,68,15,-111,3]
  ]){
    const p=frame(x,y,z,angle),q=frame(tx,ty,tz,angle);
    palace(p);
    spire(q,levels);
    const sign=Math.sign(tx-x);
    chain(p(sign*9.43,4.83,5.65),q(sign*3.5,8.45,3.86));
  }

  const base={side:T.DoubleSide,vertexColors:true};
  function aged(map,gain,ambient,roughness){
    const m=new T.MeshStandardMaterial({...base,map,roughness});
    m.onBeforeCompile=s=>{
      s.uniforms.courtWash={value:new T.Vector2(gain,ambient)};
      s.fragmentShader='uniform vec2 courtWash;\n'+s.fragmentShader.replace('#include <map_fragment>',`
        vec3 pigment=texture2D(map,vMapUv).rgb;
        diffuseColor.rgb*=courtWash.y+courtWash.x*pigment;
      `);
    };
    return m;
  }
  const copper=aged(assets.grain,.97,.61,.49);copper.metalness=.246;
  for(const [batch,name,material] of [
    [rock,'玄武岩崖',aged(assets.basalt,1.86,.15,.89)],
    [stone,'须弥石座',aged(assets.brick,1.42,.098,.78)],
    [timber,'朱漆斗拱',aged(assets.wood,3.1,.47,.73)],
    [tile,'乌瓦飞檐',aged(assets.roof,1.75,.034,.58)],
    [metal,'鎏金鸱吻',copper],
    [windows,'暖阁',new T.MeshBasicMaterial({...base,map:assets.paper,toneMapped:false})],
    [lamps,'朱灯',new T.MeshBasicMaterial({...base,toneMapped:false})],
    [wheel,'金乌火轮',sunWheel(clock)],
    [silk,'镇火幡',prayerSilk(assets,clock)]
  ]){
    const mesh=batch.mesh('镇火宫 · '+name,material);
    mesh.receiveShadow=!low&&material.isMeshStandardMaterial;
    group.add(mesh);
  }
  parent.add(group);
}
