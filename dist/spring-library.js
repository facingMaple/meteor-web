import * as T from './vendor/three.module.js';
import {Batch,frame} from './snow-city-craft.js';

const {PI,cos,sin}=Math,tau=2*PI,both=[-1,1],V=(x,y,z)=>new T.Vector3(x,y,z);
const ink=0x2c1d20,lacquer=0x862d1e,copper=0xb97c42,gold=0xf5c371,jade=0x206562,cedar=0xb87148;

// The hanging scrolls, loose pages and the plaque share one atlas. The
// shorter sheets on the drying lines carry closely spaced vertical type.
function manuscript(low){
  if(typeof document==='undefined'||!document.createElement)return null;
  const canvas=document.createElement('canvas'),n=low?512:1024;
  canvas.width=canvas.height=n;
  const c=canvas.getContext?.('2d');
  if(!c)return null;
  c.scale(n/1024,n/1024);
  const texts=['悬泉书谷','飞瀑落千卷','清风读万山','云开石有纹','听涧水无声'];
  for(let i=0;i<8;i++){
    const x=i*128,dark=i===0||i===3||i===4;
    c.fillStyle=dark?'#14413e':i>4?'#edded0':'#ead4a6';
    c.fillRect(x,0,128,1024);
    for(let j=0;j<7400;j++){
      c.fillStyle=j%3===0?'#1805000b':'#ffffff0b';
      c.fillRect(x+(j*7)%128,(j*497)%1024,j%7,2);
    }
    c.strokeStyle=dark?'#d3ae60':'#895039';
    c.lineWidth=3;c.strokeRect(x+6,12,116,1000);
    c.lineWidth=1;c.strokeRect(x+11,26,106,972);
    if(i<5){
      c.fillStyle=dark?'#ffe696':'#31271e';c.textAlign='center';c.textBaseline='middle';
      c.font='bold 94px "STKaiti","Kaiti SC","KaiTi","Songti SC",serif';
      const label=texts[i];
      c.save();c.translate(x+64,495);c.scale(1,i?1.23:1.56);
      Array.from(label).forEach((ch,j)=>c.fillText(ch,0,(j-(label.length-1)*.5)*124));
      c.restore();
    }else{
      c.fillStyle='#554233';c.font='19px "Songti SC",serif';c.textAlign='center';
      const lines=['听泉山中群峰出云海长风吹飞瀑遥遥青松入画','晚照入层楼烟水千重回首故人灯火依然在','春来一叶落纸上故乡一水万里寄平安'];
      for(let k=0;k<4;k++){
        const line=lines[(k+i)%3];
        for(let j=0;j<35-(i+k)%7;j++)c.fillText(line[j%line.length],x+96-22*k,62+24*j);
      }
    }
    c.fillStyle='#b6321d';c.fillRect(x+27,896,30,54);
    c.strokeStyle='#ecc3a0';c.lineWidth=2;c.strokeRect(x+32,902,20,41);
    c.fillStyle='#f1d2b5';c.font='16px serif';c.fillText('泉',x+42,920);c.fillText('谷',x+42,936);
  }
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=low?2:6;
  return texture;
}

function sheet(b,p,x,y,z,w,h,index,bend){
  const rows=b.low?5:11;
  const q=(s,t)=>p(x+s*w/2,y-t*h,z+bend*t*(.35+sin(t*5+s*.24)));
  const uv=t=>.996-.992*t;
  for(let i=0;i<rows;i++){
    const a=i/rows,c=(i+1)/rows;
    b.silk.patch(q(-1,c),q(1,c),q(1,a),q(-1,a),0xffffff,(index+.02)/8,uv(c),(index+.98)/8,uv(a));
  }
  if(h>4)b.trim.pole(p(x-w*.57,y,z),p(x+w*.57,y,z),.087,.087,gold,6);
}

function lamp(b,p,x,y,z,r){
  const at=(h,d=0)=>p(x,y-h*r,z+d*r);
  b.trim.pole(at(0),at(1),.044,.04,ink,4);
  b.trim.pole(at(1),at(1.27),r*.94,r*1.12,copper,6);
  b.glass.pole(at(1.27),at(3.18),r,r*.91,0xffb456,6);
  b.trim.pole(at(3.18),at(3.42),r,r*.67,ink,6);
  b.trim.pole(at(3.42),at(4.84),r*.076,r*.183,0xbd3114,4);
  if(!b.low)for(const s of both)b.trim.pole(at(1.23,.81*s),at(3.19,.75*s),.023,.023,ink,4);
}

// Each ridge is shared by two slopes. Its height at the corner and the
// sprung eave use the same function so that no light leaks through the hips.
function tiledRoof(b,p,y,w,d,rise,order){
  const {roof,trim,timber,low}=b;
  const spine=w-d,lift=Math.min(2.31,rise*.47),rows=low?4:7;
  const r=(x,y0,z)=>p(x,y+y0,z);
  for(const s of both){
    const ridge=t=>r(s*(spine+d*t),rise*(1-t)**1.89+lift*t**3+.04,s*d*t);
    for(const k of both){
      const v=t=>{const a=ridge(t);return k===1?a:r(s*(spine+d*t),rise*(1-t)**1.89+lift*t**3+.04,-s*d*t);};
      for(let j=0;j<rows;j++)trim.pole(v(j/rows),v((j+1)/rows),.142,.15,0x5f7771,5);
      const tip=v(1),elbow=r(s*(w+.44),lift+.74,s*k*(d+.48)),horn=r(s*(w+.81),lift+1.99,s*k*(d+.85));
      trim.pole(tip,elbow,.24,.2,ink,6);
      trim.pole(elbow,horn,.204,.018,gold,6);
      if(order!==0){
        trim.pole(elbow,elbow.clone().add(V(0,-1.66,0)),.018,.018,copper,4);
        trim.pole(elbow.clone().add(V(0,-1.56,0)),elbow.clone().add(V(0,-1.91,0)),.095,.243,gold,6);
      }
    }
    for(const front of [false,true]){
      const count=low?8:front?22:12,half=front?w:d;
      function point(u,t,drop=0){
        const h=rise*(1-t)**1.89+lift*t**3*Math.abs(u)**4.5-drop;
        return front?r(s*u*(spine+d*t),h,s*d*t):r(s*(spine+d*t),h,-s*u*d*t);
      }
      for(let i=0;i<count;i++){
        const a=i*2/count-1,c=(i+1)*2/count-1;
        for(let k=0;k<rows;k++){
          const t=k/rows,v=(k+1)/rows;
          roof.patch(point(a,t),point(c,t),point(c,v),point(a,v),0xafd7cc,a*half/3,1-t,c*half/3,1-v);
        }
        for(const [t,v,color] of [[0,.12,0x2c4043],[.12,.176,gold],[.176,.39,ink]]){
          trim.quad(point(a,1,t),point(c,1,t),point(c,1,v),point(a,1,v),color);
        }
        timber.quad(point(a,1,.39),point(c,1,.39),point(c,.28,.52),point(a,.28,.52),0x915240,1,3);
        if(!low)trim.pole(point(a,.78,.39),point(a,1,.41),.074,.109,copper,4);
      }
    }
  }
  if(spine>.1){
    trim.pole(r(-spine-.19,rise,0),r(spine+.19,rise,0),.29,.29,0x47676c,8);
    for(const s of both){
      trim.pole(r(spine*s,rise,0),r((spine+.61)*s,rise+.74,0),.47,.21,jade,7);
      trim.pole(r((spine+.61)*s,rise+.74,0),r((spine+.86)*s,rise+1.43,0),.2,.024,gold,6);
    }
  }
}

function rail({trim,timber,low},p,x,y,z,w){
  for(const h of [.19,1.14])timber.box(p,x,y+h,z,w,.13,.18,0xdb8151,3.5);
  const n=Math.ceil(w/(low?1.38:.76));
  for(let i=0;i<=n;i++){
    const a=x+w*(i/n-.5),post=i%3===0||i===n,r=post?.178:.078;
    trim.box(p,a,y,z,r,post?1.44:1.24,r,post?lacquer:ink);
    if(post)trim.box(p,a,y+1.38,z,.217,.133,.217,gold);
  }
}

function shelf(b,p,x,y,z,w,h,id){
  const {glass,trim,low}=b;
  const rect=(batch,x0,y0,w0,h0,d,c)=>batch.quad(p(x0-w0/2,y0,d),p(x0+w0/2,y0,d),p(x0+w0/2,y0+h0,d),p(x0-w0/2,y0+h0,d),c);
  if(id%3===0){
    const colors=[0x844d31,0xb89653,0xc9b48d,0x976b42,0x7a9082,0xb48748];
    const n=low?4:6;
    for(let j=0;j<n;j++){
      const base=y+h*j/n;
      for(let i=0;i<n;i++){
        const k=(j*5+i*7+id)%13;
        rect(trim,x+w*((i+.5)/n-.5),base,w/n*.89,h/n*(.49+.036*k),z,colors[k%6]);
      }
      rect(trim,x,base,w,.083,z+.013,copper);
    }
  }else{
    rect(glass,x,y,w,h,z,[0xffaf61,0xffce85,0xec8a43,0xdead75,0xeeab5f][id%5]);
    for(const a of [-.33,-.17,0,.17,.33])rect(trim,x+w*a,y,.077,h,z+.045,ink);
    for(const a of [.04,.21,.76,.95])rect(trim,x,y+a*h,w,.069,z+.05,ink);
  }
  for(const s of both)trim.box(p,x+s*w*.5,y,z+.072,.138,h,.16,0x713a29);
  trim.box(p,x,y-.13,z+.08,w+.22,.18,.23,copper);
}

function level(b,p,y,w,d,h,bays,id){
  const {timber,trim,low}=b,span=2*w/bays;
  timber.box(p,0,y,0,w*2,h,d*2,0xb4643c,4.5);
  timber.box(p,0,y-.39,0,w*2+2.78,.46,d*2+2.85,0xeda564,4);
  trim.box(p,0,y-.39,0,w*2+2.87,.091,d*2+2.96,copper);
  for(let i=0;i<=bays;i++){
    const x=span*i-w;
    if(i<bays)shelf(b,p,x+span*.5,y+.84,d+.035,span-.43,h-1.8,1+id+i);
    timber.pole(p(x,y,d+1.02),p(x,y+h+.38,d+1.02),.212,.186,0xe7854a,8);
    for(const [v,r,c] of [[.07,.61,ink],[.45,.5,gold],[h-.59,.53,copper],[h-.37,.92,jade],[h-.09,1.19,lacquer]]){
      trim.box(p,x,y+v,d+1.02,r,.218,r,c);
    }
    if(!low)for(const s of both)trim.pole(p(x,y+h-.91,d+1.02),p(x+1.04*s,y+h+.02,d+1.38),.126,.17,cedar,4);
    if(i%2===0)lamp(b,p,x,y+h-.19,d+1.72,id===0?.49:.337);
  }
  for(const s of both){
    const face=(u,v,k)=>p(s*(w+k),v,-u*s);
    const count=Math.round(d*.6),bay=2*d/count;
    for(let j=0;j<count;j++)shelf(b,face,-d+bay*(j+.5),y+.82,.066,bay-.45,h-1.72,id+j+2);
    rail(b,face,0,y,1.28,2*d+2.64);
    timber.pole(face(0,y,1),face(0,y+h+.23,1),.24,.21,0xda8049,7);
  }
  trim.box(p,0,y+h-.4,d+1.02,2*w+2.1,.52,.53,jade);
  trim.box(p,0,y+h-.12,d+1.02,2*w+2.35,.08,.57,gold);
  rail(b,p,0,y,d+1.27,2*w+2.72);
}

function supports(b,p,w,d,deck){
  b.stone.box(p,0,-8,-d*.39,w*1.82,8+deck-.5,d*1.57,0xb5ae9b,3.8);
  const n=Math.ceil(2*w/4);
  for(let j=0;j<=n;j++){
    const x=w*(2*j/n-1),z=d+.91;
    b.timber.pole(p(x,-8,z),p(x,deck,z),.43,.33,0xa56c46,7);
    b.stone.box(p,x,-7,z,1.13,3.86,1.13,0xb5b0a3,2.2);
    b.timber.pole(p(x,deck-4,z),p(x,deck-.53,.26*d),.169,.19,0xaa734c,5);
    if(j>0)b.timber.pole(p(x,deck-.68,z),p(x-2*w/n,deck-4,z),.177,.151,0xb57849,6);
    if(j<n)b.timber.pole(p(x,deck-.68,z),p(x+2*w/n,deck-4,z),.177,.151,0xcc8e5e,6);
  }
}

function pavilion(b,x,y,z,yaw,w,d,n,id){
  const p=frame(x,y,z,yaw),h=5.43;
  supports(b,p,w,d,0);
  for(let j=0;j<n;j++){
    const t=j*7.49,a=w-.87*j,c=d-.48*j;
    level(b,p,t,a,c,h,Math.ceil(a*.53),id+j);
    tiledRoof(b,p,t+h+.25,a+2.83,c+2.83,j===n-1?4.51:3.16,j===n-1?1:0);
    for(const s of both)sheet(b,p,(a-.76)*s,t+h+.045,c+1.57,1.06,h-.37,(id%2)*2+(s>0?1:2),.18);
  }
}

// A twelve-spoke moon window sits between the outer doors and the highest
// gallery. Each radial pair braces one join of its smaller inner ring.
function moonWindow(b,p){
  const {trim,glass}=b;
  const P=(a,r,d)=>p(cos(a)*r,7.8+sin(a)*r,8.04+d);
  for(let i=0;i<48;i++){
    const a=i*tau/48,c=a+tau/48;
    glass.quad(P(a,.02,0),P(c,.02,0),P(c,5.01,0),P(a,5.01,0),i%4===1?0xffdb91:0xf6b15f);
    for(const [r,s,d,tone] of [[.11,1.49,.46,jade],[1.42,1.56,.49,gold],[3.92,4.11,.14,ink],[4.56,5.24,.21,ink],[4.83,4.94,.25,gold],[5.14,5.21,.27,copper]]){
      trim.quad(P(a,r,d),P(c,r,d),P(c,s,d),P(a,s,d),tone);
    }
    if(i%4!==0)continue;
    trim.pole(P(a,1.41,.28),P(a,4.92,.28),.12,.103,ink,5);
    trim.pole(P(a,4.87,.26),P(a,4.87,.52),.18,.122,gold,7);
    for(const s of both){
      trim.pole(P(a,3.44,.22),P(a+s*tau/24,4.02,.22),.095,.095,copper,4);
      trim.pole(P(a,2.62,.22),P(a+s*tau/24,1.6,.22),.095,.095,ink,4);
    }
  }
  for(let i=0;i<4;i++){
    const a=i*PI*.5;
    glass.quad(P(0,0,.55),P(a,1.19,.55),P(a+PI*.25,.34,.55),P(a+PI*.5,1.19,.55),0xffdd8b);
  }
}

function mainHall(b){
  const p=frame(0,0,-72,0),{trim,timber}=b;
  supports(b,p,12.21,6.47,0);
  timber.box(p,0,0,0,24.1,14.25,12.86,0xb76c40,4.33);
  timber.box(p,0,-.62,1.73,26.14,.62,20.54,0xc28649,2.61);
  for(const s of both){
    for(const x of [6.1,9.03,12]){
      timber.pole(p(s*x,.12,7.31),p(s*x,14.28,7.31),.48,.43,0xde8153,9);
      trim.box(p,s*x,0,7.31,1.13,.58,1.13,ink);
      trim.box(p,s*x,.58,7.31,.93,.19,.93,gold);
      for(let j=0;j<3;j++)trim.box(p,s*x,12.96+j*.45,7.42,1.25+.47*j,.42,1.31+.38*j,j===1?copper:jade);
    }
    for(let i=0;i<3;i++)for(let j=0;j<2;j++){
      shelf(b,p,s*(7.53+3*j),.95+4.02*i,6.51,2.31,3.32,i*3);
    }
    sheet(b,p,s*9.1,13.11,9.13,2.02,11.88,s===1?1:2,.33);
    sheet(b,p,s*12,13.09,8.94,1.61,8.96,s===1?3:4,.31);
    for(const h of [1.69,13.69])trim.box(p,s*9.1,h,7.41,6.33,.36,1.39,copper);
    for(const x of [11.74,6.12])lamp(b,p,s*x,13.82,8.05,.64);
    rail(b,p,s*7.86,0,11.87,10.39);
    for(let k=0;k<3;k++){
      const face=(u,v,d)=>p(s*(12.13+d),v,-s*u);
      shelf(b,face,0,.79+k*4.15,.045,10.58,3.73,k+5);
    }
  }
  trim.box(p,0,13.37,7.32,28,.82,1.44,jade);
  trim.box(p,0,13.99,7.32,28.31,.09,1.57,gold);
  moonWindow(b,p);
  tiledRoof(b,p,14.58,16.26,10.35,5.5,1);
  for(let i=0;i<3;i++){
    const y=18.2+7.72*i,w=8.53-i*1.73,d=5.97-i*1.02;
    level(b,p,y,w,d,5.52,5-i,i+2);
    tiledRoof(b,p,y+5.77,w+3.4,d+3.4,i===2?5.65:3.96,1);
    if(i===0)sheet(b,p,0,y+5.41,d+1.82,1.58,5.3,0,0);
  }
  trim.pole(p(0,44.88,0),p(0,52.43,0),.74,.043,gold,9);
  for(let i=0;i<7;i++)trim.pole(p(0,45.33+i*.665,0),p(0,45.62+i*.665,0),1.4-i*.163,.43,i%2?copper:jade,9);
}

// Drying lines arc from one outer gallery to the next, far above a jump.
function sutras(b,from,to,sag,count){
  const a=V(...from),c=V(...to),n=c.clone().sub(a);
  const yaw=Math.atan2(-n.z,n.x),w=n.length()/count;
  function line(u){
    const p=a.clone().lerp(c,u);
    p.y-=4*sag*u*(1-u);
    return p;
  }
  for(const end of [a,c])b.timber.pole(end.clone().setY(-7.61),end.clone().add(V(0,.5,0)),.227,.123,0xedb978,7);
  for(let i=0;i<count;i++){
    const t=(i+.5)/count,m=line(t);
    b.trim.pole(line(i/count),m,.032,.032,cedar,4);
    b.trim.pole(m,line((i+1)/count),.032,.032,cedar,4);
    const p=frame(m.x,m.y,m.z,yaw+sin(i*2.3)*.11);
    if(i%9===0)lamp(b,p,0,0,0,.29);
    else{
      const long=i%7===3;
      const h=long?3.67:1.3+.82*(.5+.5*sin(i*2.64));
      sheet(b,p,0,0,0,Math.min(w*.8,long?.98:1.05),h,long?3+i%2:5+i%3,long?.39:.2);
    }
  }
}

function gallery(b,x,z,yaw,l,h){
  const p=frame(x,h,z,yaw);
  b.timber.box(p,0,-.38,0,l,.39,3.46,0xe6b78a,2.31);
  rail(b,p,0,0,1.62,l);
  const count=Math.ceil(l/4);
  for(let i=0;i<=count;i++){
    const a=l*(i/count-.5);
    b.timber.pole(p(a,-7-h,1.27),p(a,4.17,1.27),.238,.181,0xaa7943,6);
    b.timber.pole(p(a,-4.33,1.27),p(a,-.47,-1.77),.17,.178,0xecaa68,5);
    if(i%2===1)lamp(b,p,a,4.17,1.69,.29);
  }
  b.trim.box(p,0,3.92,1.27,l,.44,.57,jade);
  tiledRoof(b,p,4.29,l*.5+.78,2.81,1.89,0);
}

export function buildLibrary(model,assets,tick,low){
  const b={low};
  for(const k of ['timber','stone','roof','trim','glass','silk'])b[k]=new Batch();
  mainHall(b);
  for(const s of both)pavilion(b,19.63*s,.44,-70.1,-s*.147,6.21,4.57,2,s+2);
  pavilion(b,33.74,0,-30.12,-PI/2,8.36,5.14,2,6);
  gallery(b,27.46,-19.14,-PI/2,14.24,0);
  gallery(b,27.51,-41.79,-PI/2,14.1,0);
  pavilion(b,-33.32,2.12,-43.06,PI/2,6.69,5.03,1,1);
  pavilion(b,-32.16,.71,27.11,PI/2,9.28,5.94,2,2);
  gallery(b,-26.91,41.15,PI/2,18.14,.71);
  pavilion(b,32.65,1.82,40.41,-PI/2,7.51,5.57,1,3);
  gallery(b,27.92,29.71,-PI/2,17.13,1.82);
  pavilion(b,-9.61,0,67.82,PI,9.47,6.21,2,5);
  gallery(b,9.3,62.33,PI,24.7,0);
  sutras(b,[-25.41,15.8,35.91],[26.74,18.83,29.17],4.05,32);
  sutras(b,[-28.48,19.28,-42.21],[26.52,15.53,-28.14],4.44,36);
  const standard=(map,k,roughness)=>{
    const m=new T.MeshStandardMaterial({map,side:T.DoubleSide,vertexColors:true,roughness});
    m.color.setScalar(k);
    return m;
  };
  const glass=new T.MeshBasicMaterial({map:assets.paper,side:T.DoubleSide,vertexColors:true,toneMapped:false});
  glass.color.setScalar(1.68);
  const silk=standard(manuscript(low),1.11,.94);
  silk.emissive.setHex(0x241a11);
  silk.onBeforeCompile=shader=>{
    shader.uniforms.gust=tick;
    // Ink faces the reader on either side of each drying line. Mirror
    // within the current strip only, not across the whole text atlas.
    if(silk.map)shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      vec2 folio=vMapUv;
      if(!gl_FrontFacing)folio.x=(2.*floor(folio.x*8.)+1.)*.125-folio.x;
      diffuseColor*=texture2D(map,folio);
    `);
    shader.vertexShader='uniform float gust;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float phase=gust*1.07+position.x*.36+position.z*.23;
      float curl=sin(phase+position.y*1.18)+.38*sin(phase*2.14+position.y*2.23);
      transformed.z+=(.19+.35*curl)*(1.-uv.y);
      transformed.x+=.16*sin(phase*1.54)*(1.-uv.y);
    `);
  };
  for(const [key,name,material] of [
    ['timber','檐柱',standard(assets.wood,2.78,.63)],
    ['stone','础台',standard(assets.brick,1.3,.89)],
    ['roof','叠瓦',standard(assets.roof,2.36,.41)],
    ['trim','斗拱',standard(null,1,.53)],
    ['glass','琉光',glass],['silk','晒经',silk]
  ]){
    const obj=b[key].mesh('悬泉书谷 · '+name,material);
    obj.castShadow=!low&&(key==='roof'||key==='timber');
    obj.receiveShadow=!low&&key!=='glass';
    model.add(obj);
  }
}
