import {V,TAU,Surface} from './red-gate-craft.js';

const {PI,sin,cos}=Math;
const oak=0xc58246,walnut=0x88512d,iron=0x4e4641,brass=0xefa94a,sand=0xf3c78d,azure=0x167883;
const dyes=[0xb72818,0xd9741f,0x176673,0x97333c,0x31516b,0xbf491b];

// The prisoner wagon has a separate jamb, so the lock, vertical bars
// and top rail all travel with the same door when the captives are freed.
function wagon(b,model,block){
  const {wood,bronze,silk}=b,x=13.8,z=8;
  const f=new Surface('囚笼移门',wood.material);
  const lock=new Surface('门栓和铁栏',bronze.material);
  wood.box(x,1.12,z,2.78,.36,4.81,oak);
  wood.box(x,3.87,z,2.92,.21,4.98,walnut);
  for(const sign of [-1,1]){
    wood.box(x+sign*.77,.82,z+.6,.18,.23,6.4,oak);
    bronze.box(x+sign*.81,.82,z+3.77,.25,.28,.24,iron);
    for(const side of [-1,1]){
      const a=x+sign*1.46,c=z+side*1.62;
      const p=(t,r,l)=>V(a+sign*l,.82+r*cos(t),c+r*sin(t));
      for(let i=0;i<16;i++){
        const t=TAU*i/16;
        wood.beam(p(t,.68,.02),p(t+TAU/16,.68,.02),.116,.116,oak,6);
        bronze.beam(p(t,.788,.02),p(t+TAU/16,.788,.02),.043,.043,iron,5);
        if(i%2===0)wood.beam(p(t,.1,.04),p(t,.68,.04),.088,.05,oak,5);
      }
      wood.beam(p(0,0,-1.43),p(0,0,.24),.188,.18,oak,10,true);
      bronze.beam(p(0,0,.235),p(0,0,.33),.147,.147,iron,8,true);
      wood.box(x+sign*1.23,2.57,z+side*2.19,.25,2.65,.24,oak);
      for(const h of [1.46,3.54,3.81])bronze.box(x+sign*1.23,h,z+side*2.19,.27,.15,.31,iron);
    }
    for(let i=-4;i<=4;i++)bronze.box(x+.246*i,2.49,z+sign*2.22,.072,2.56,.071,iron);
    for(let i=-8;i<=8;i++)if(sign===1||Math.abs(i)>3)bronze.box(x+sign*1.25,2.55,z+i*.25,.068,2.56,.074,iron);
    for(const h of [1.54,3.42]){
      wood.box(x+sign*1.25,h,z+1.52,.185,.19,1.57,oak);
      wood.box(x+sign*1.25,h,z-1.52,.185,.19,1.57,oak);
      wood.box(x,h,z+sign*2.23,2.52,.19,.19,oak);
    }
    for(const k of [-1,1])wood.box(x+sign*1.26,2.48,z+k*.91,.17,2.47,.14,oak);
    f.box(x-1.4,2.5,z+sign*.86,.09,2.46,.12,oak);
    f.box(x-1.4,2.5+sign*1.12,z,.11,.17,1.83,oak);
    silk.face(V(x-1.41,3.27,z+sign*1.54-.57),V(x-1.41,3.27,z+sign*1.54+.57),
      V(x-1.41,4.04,z+sign*1.54+.57),V(x-1.41,4.04,z+sign*1.54-.57),0xae2920);
  }
  for(let i=-3;i<=3;i++)lock.box(x-1.4,2.51,z+i*.224,.067,2.18,.061,iron);
  lock.box(x-1.44,2.31,z,.115,.16,1.79,brass);
  lock.box(x-1.52,2.12,z+.62,.16,.29,.25,brass);
  const panels=[f.finish(model),lock.finish(model)];
  // The covered compartment stays opaque until the rescue. Draw the
  // tied canopy up to its top rail as the cage door slides aside.
  const curtain=new Surface('囚车毡帘',b.shade.material);
  const straps=new Surface('囚车束绳',wood.material);
  for(const s of [-1,1]){
    for(const longitudinal of [false,true]){
      const p=(u,v)=>{
        const t=2*u-1;
        const sag=sin(u*TAU*8+.42*v)*.062;
        return longitudinal?V(x+s*(1.11+sag),1.26+2.46*v,z+t*2.14)
          :V(x+t*1.18,1.26+2.46*v,z+s*(2.09+sag));
      };
      for(let j=0;j<24;j++){
        const u=j/24,v=(j+1)/24;
        curtain.face(p(u,0),p(v,0),p(v,1),p(u,1),j%3?0x6d4430:0x8a6344,1/24,1,u);
      }
    }
    const rope=(y,offset)=>V(x+s*1.195,y,z+offset);
    for(const dz of [-1,1]){
      straps.beam(rope(1.34,-2.13*dz),rope(3.6,2.13*dz),.045,.045,0xfcd49e);
      straps.beam(rope(1.27,.89*dz),rope(3.67,.89*dz),.052,.052,0xddaa77);
    }
  }
  const covers=[curtain.finish(model),straps.finish(model)];
  block(x,2,z,3.12,4,4.93,'囚车');
  block(x,.74,z+3.08,1.8,.32,1.48,'辕木');
  return t=>{
    for(const panel of panels)panel.position.z=1.98*t;
    for(const piece of covers){
      piece.scale.y=1-.935*t;
      piece.position.y=3.72*(1-piece.scale.y);
    }
  };
}

function palm(b,rand,x,z,height,low){
  const {wood,fronds}=b;
  const drift=(rand()-.5)*2.08;
  const axis=t=>V(x+drift*t*t,t*height,z+1.21*sin(t*PI));
  for(let k=0;k<28;k++)wood.beam(axis(k/28),axis((k+1)/28),.39-.16*k/28,.34-.144*k/28,k%2?0x83674c:0x614735,7);
  const start=axis(1),layers=low?18:32;
  for(let i=0;i<layers;i++){
    const angle=i*2.3999633,reach=(2.86+rand()*1.68)*height/10;
    const lifted=i/layers,vertical=4.49*lifted-2.85;
    const color=[0x546627,0xa2b952,0x418750,0x3c683b,0x779a3f,0x94a342][i%6];
    const p=(t,s)=>{
      const side=s*(.16+.51*sin(t*PI))*(1-t*t);
      const out=reach*t*(1-lifted*.34);
      return V(start.x+sin(angle)*out+cos(angle)*side,
        start.y+reach*(1.64*t-1.65*t*t)+vertical*t-.39*Math.abs(side),start.z+cos(angle)*out-sin(angle)*side);
    };
    for(let j=0;j<5;j++){
      const t=j/5,u=(j+1)/5;
      for(const s of [-1,1])fronds.face(p(t,0),p(u,0),p(u,s),p(t,s),color,.2,.5*s,t,.5);
    }
  }
}

function stall(b,block,rand,x,z,w,d,side,index,low){
  const {wood,silk,bronze,shade,glazed}=b;
  const front=x-side*w*.5,depth=d*.5;
  const main=dyes[index%6],alt=dyes[(index+2)%6];
  for(const s of [-1,1]){
    const xx=x+s*side*w*.5,h=s>0?5.76:4.49;
    for(const k of [-1,1]){
      const zz=z+k*depth;
      wood.beam(V(xx,0,zz),V(xx,h+.47,zz),.128,.097,oak);
      bronze.beam(V(xx,h+.16,zz),V(xx,h+.29,zz),.139,.139,brass);
      bronze.beam(V(xx,h+.44,zz),V(xx,h+.81,zz),.15,.015,brass);
      wood.beam(V(front,4.34,zz),V(x+side*w*.5,5.68,zz),.073,.083,oak);
      wood.beam(V(xx,3.05,zz),V(xx,h-.28,zz-k*1.4),.087,.055,oak);
    }
    wood.beam(V(xx,h-.08,z-depth-.31),V(xx,h-.08,z+depth+.31),.143,.122,oak);
  }
  const edge=(s,t)=>V(front+side*(w*s-.11),4.52+1.27*s-.61*sin(s*PI)+.13*cos(t*TAU*3),z-d*.5+t*d);
  for(let i=0;i<8;i++){
    for(let j=0;j<12;j++){
      const s=i/8,u=(i+1)/8,t=j/12,v=(j+1)/12;
      shade.face(edge(s,t),edge(u,t),edge(u,v),edge(s,v),j%4<2?main:alt,.125,1/12,s,t);
    }
  }
  for(let i=0;i<6;i++){
    const a=edge(0,i/6),c=edge(0,(i+1)/6),h=i%2?1.07:.87;
    silk.face(a.clone().add(V(0,-h,0)),c.clone().add(V(0,-h,0)),c,a,i%2?alt:main);
    const p=a.clone().add(V(-side*.1,-.81,0));
    bronze.beam(a,p,.02,.019,brass,4);
    bronze.surface(p.x,p.y,p.z,[[-.34,.046],[-.29,.154],[-.24,.142],[-.1,.111],[0,.018]],6,brass);
  }
  const tx=front+side*1.25;
  wood.box(tx,.62,z,1.66,1.24,d-.54,oak);
  wood.box(tx,1.23,z,1.81,.16,d-.51,walnut);
  for(let i=-1;i<=1;i++){
    const zz=z+i*(d-.75)*.31;
    silk.face(V(front+side*.34,.42,zz-.79),V(front+side*.34,.42,zz+.79),
      V(front+side*.34,1.34,zz+.79),V(front+side*.34,1.34,zz-.79),i?main:alt);
    if(i===1){
      for(let j=0;j<(low?3:6);j++){
        const scale=.32+.36*rand(),r=scale*.37;
        glazed.surface(tx+(j%2-.5)*.65,1.31,zz+Math.floor(j/2)*.52-.47,
          [[0,r*.6],[scale*.56,r],[scale*.82,r*.87],[scale*.91,r*.43],[scale,r*.5]],8,j%2?azure:sand);
      }
    }else{
      wood.surface(tx,1.31,zz,[[0,.43],[.29,.68],[.39,.67]],9,oak);
      bronze.surface(tx,1.31,zz,[[.29,.69],[.33,.69]],9,brass);
      const spice=index%2?(i?0xb53111:0xf4a816):(i?0xe67916:0x9c562c);
      glazed.surface(tx,1.31,zz,[[.38,.664],[.69,.399],[.97,.015]],9,spice);
    }
    const back=x+side*(w/2-.44);
    silk.face(V(back,.6,zz-.95),V(back,.6,zz+.95),V(back,5.4,zz+.95),V(back,5.4,zz-.95),dyes[(index+3+i)%6]);
  }
  const roof=block(x,2.31,z,w+.15,4.62,d+.12,'商棚');
  // Match collision height to the pitch of the shade above the stall.
  const pos=roof.geometry.attributes.position;
  for(let i=0;i<pos.count;i++)if(pos.getY(i)>0)pos.setY(i,pos.getY(i)+side*(pos.getX(i)-x)*1.27/w);
  roof.geometry.computeBoundingBox();roof.geometry.computeVertexNormals();
}

function ribbons(b,phase,z,height){
  const {silk,bronze,wood}=b;
  const edge=t=>V(58*(t-.5),height+3.6*(t*2-1)**2+sin(t*PI*3+phase)*.27,z+(t-.5)*5);
  for(const s of [-1,1]){
    const p=edge(s<0?0:1);
    wood.beam(V(p.x,4.79,p.z),p,.126,.106,oak);
    bronze.beam(p,p.clone().add(V(0,.55,0)),.153,.009,brass);
  }
  for(let i=0;i<32;i++){
    const u=i/32,v=(i+1)/32;
    wood.beam(edge(u),edge(v),.025,.025,oak,4);
    if((phase===4&&i>=11&&i<21)||(phase===1&&i>=13&&i<19))continue;
    const a=edge(u+.005),c=edge(v-.005),h=1.14+.47*cos(i*3);
    silk.face(a.clone().add(V(0,-h,0)),c.clone().add(V(0,-h,0)),c,a,dyes[(phase+i)%6]);
    if(i%2===0){
      const p=edge(u);
      bronze.beam(p,V(p.x,p.y-1.8,p.z),.017,.013,brass,4);
      bronze.surface(p.x,p.y-1.8,p.z,[[-.44,.041],[-.37,.176],[-.28,.144],[-.13,.118],[0,.021]],7,brass);
    }
  }
}

function canal(b,rand){
  const {water,plaster,glazed,fronds}=b;
  // A shallow, ankle-level aqueduct. The same flat support continues from
  // the street through the water so a crossing never traps fighters.
  const reach=z=>-13.5-4.89*Math.min(1,Math.max(0,(z+33)*.115));
  for(let i=0;i<38;i++){
    const z=i*2-35;
    const p=(u,v,y)=>V(reach(v)+u,y,v);
    b.stone.face(p(-2.18,z+2,.013),p(2.18,z+2,.013),p(2.18,z,.013),p(-2.18,z,.013),0x9f8769,4.36,2,0,-z-2);
    water.face(p(-2.18,z+2,.034),p(2.18,z+2,.034),p(2.18,z,.034),p(-2.18,z,.034),0x2a887a,4.36,2,0,-z-2);
    for(const s of [-1,1]){
      const a=p(s*2.26,z,.081),c=p(s*2.26,z+2,.081);
      const d=a.distanceTo(c),angle=Math.atan2(c.x-a.x,c.z-a.z),m=a.lerp(c,.5);
      plaster.box(m.x,m.y,m.z,.41,.18,d-.014,sand,angle);
      glazed.box(m.x,m.y+.089,m.z,.22,.034,d-.05,azure,angle);
      if(i%3===0&&i>4)for(let j=0;j<16;j++){
        const point=V(m.x+s*.22,.043,m.z+rand()*1.63-.81);
        const tip=point.clone().add(V(rand()*.47-.218,.17+rand()*.42,rand()*.39-.228));
        fronds.face(point,tip,tip.clone().add(V(.011,0,.02)),point.clone().add(V(.076,0,.081)),j%2?0x5d7834:0x8a922e);
      }
    }
  }
  for(const z of [-15,1,21,34]){
    for(let i=0;i<7;i++)plaster.box(-18.38,.076,z-1.64+i*.55,5.62,.155,.532,0xdcac77);
  }
}

export function bazaar(b,model,block,low,rand){
  canal(b,rand);
  const stalls=[[15.8,25],[16.64,-4],[17.41,-18],[-13.61,29],[-13.61,13],[-13.61,-6],[-24.75,8],[-24.75,-9],[25,12],[25,-2]];
  for(const [i,[x,z]]of stalls.entries())stall(b,block,rand,x,z,4.84,7.24,Math.sign(x),i,low);
  const palms=[[-13.7,36,12],[-22.6,22,11],[-14.41,20,8.4],[-22.8,16,12.7],[-14.6,6,9.7],[-22.01,-1,9],
    [-14.3,-18,11],[-22.6,-23,13],[13.4,32,11],[16.7,15.1,9.43],[14.23,.86,10.8],[14.7,-10,8.18],
    [17.4,-27,12.8],[23.4,-24,8.64],[22.3,33,13.4]];
  for(const [x,z,h] of palms){
    palm(b,rand,x,z,h,low);
    block(x,h*.38,z,.87,h*.76,.87,'椰枣树');
    for(let i=0;i<6;i++){
      const a=i*TAU/6;
      b.rock.surface(x+.45*cos(a),0,z+.45*sin(a),[[0,.26],[.11+rand()*.18,.195],[.39,.03]],5,0xd98347);
    }
  }
  for(const [phase,z,h] of [[0,31,9.42],[1,17,10.6],[4,-8,9.23]])ribbons(b,phase,z,h);
  // Banded water barrels standing against the shuttered booths.
  for(const [x,z] of [[17.3,19.4],[21.8,1.6],[-13.6,23.9],[-12.7,-.3],[16.3,-12.8]]){
    for(const s of [-1,1]){
      const px=x+s*.63;
      b.wood.surface(px,0,z,[[0,.49],[.54,.61],[1,.61],[1.41,.5],[1.41,.011]],13,oak);
      for(const [y,r] of [[.14,.54],[.57,.63],[1.22,.572],[1.39,.518]])
        b.bronze.surface(px,y,z,[[0,r],[.076,r]],13,iron);
    }
    block(x,.74,z,2.45,1.48,1.19,'水桶');
  }
  return wagon(b,model,block);
}
