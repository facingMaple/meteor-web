import * as T from './vendor/three.module.js';
import {Batch,frame} from './snow-city-craft.js';
const {PI,cos,sin}=Math,tau=2*PI;
const V=(...p)=>new T.Vector3(...p);

// Four tree silhouettes share one mipmapped cutout. Draw the limbs first,
// then individual sprays of leaves with a dark underside and sunlit tips.
// This texture is a regular material.map, owned by the loaded level.
function groveAtlas(low){
  const size=low?128:192,width=size*4,pixels=new Uint8Array(width*size*4);
  let seed=557;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(let kind=0;kind<4;kind++){
    const pine=kind===3;
    function dab(cx,cy,r,value){
      cx*=size/256;cy*=size/256;r*=size/256;
      const endX=Math.min(size-3,cx+r),endY=Math.min(size-3,cy+r),rr=1/(r*r);
      for(let y=Math.max(0,Math.floor(cy-r));y<=endY;y++){
        for(let x=Math.max(2,Math.floor(cx-r));x<=endX;x++){
          const d=((x-cx)**2+(y-cy)**2)*rr;
          if(d>1.19||value>16&&d>.52+rand()*.69)continue;
          const i=(y*width+kind*size+x)*4;
          const b=Math.min(255,value*(.76+.46*rand())*(1.+.32*(y-cy)/r));
          pixels[i]=Math.max(pixels[i],b);
          pixels[i+1]=Math.max(pixels[i+1],b*.91+5);
          pixels[i+2]=Math.max(pixels[i+2],b*.69+11);
          pixels[i+3]=255;
        }
      }
    }
    const trunk=y=>128+(pine?2:7)*sin(y*.027+kind);
    for(let y=0;y<215;y++)dab(trunk(y),y,4-y*.014,13);
    for(let j=0;j<110;j++){
      const angle=j*2.4,spread=Math.sqrt((j+rand())/110),dy=sin(angle)*spread;
      const y=(pine?132:149)+(pine?92:78)*dy;
      const x=trunk(y)+cos(angle)*spread*(pine?82-90*dy:[92,75,97][kind]-14*dy);
      const foot=Math.max(34,y-(pine?6:55)-rand()*29),start=trunk(foot);
      if(j%3===0)for(let k=0;k<64;k++){
        const f=k/64;
        dab(start+(x-start)*f,foot+(y-foot)*f*f,2.13-f,14);
      }
      const radius=(pine?9:16)*(.71+rand()*.62);
      const exposure=(.19+.68*(y-47)/195+.36*rand())*(1.-spread*.22);
      for(let k=0;k<19;k++){
        const a=rand()*tau,d=radius*Math.sqrt(rand());
        dab(x+cos(a)*d*(pine?1.7:1),y+sin(a)*d,2.1+rand()*4.9,
          exposure*(154+86*sin(a)+32*rand()));
      }
    }
  }
  const texture=new T.DataTexture(pixels,width,size);
  texture.generateMipmaps=true;texture.minFilter=T.LinearMipmapLinearFilter;
  texture.magFilter=T.LinearFilter;texture.needsUpdate=true;
  return texture;
}

// Vary the heights, palette and canopy density over whole stands, rather
// than randomly changing the foliage at every trunk. The cards lean over
// one another so the roofs also look down onto a canopy.
function groves(group,low,rand){
  const batch=new Batch();
  const colors=[0x263d36,0x484f2d,0x856730,0xb76621,0x934721,0x5b2618];
  for(let i=0;i<(low?1050:2230);i++){
    const a=i*2.4,depth=rand(),x=cos(a),z=sin(a);
    const r=(80+depth*67)/Math.max(Math.abs(x),Math.abs(z));
    const stand=sin(11*a+depth*9)+.63*cos(23*a-depth*6)+.86*rand();
    const pine=stand<-.25,kind=pine?3:Math.floor(rand()*3);
    const color=colors[Math.max(0,Math.min(5,Math.floor(1.24+stand*1.97)))];
    const h=8+rand()*9+3*cos(a*9)+depth*4,w=(4.7+rand()*4.5)*(pine?.66:1.);
    const turn=a+rand()*.9;
    for(let j=0;j<(low?2:3);j++){
      const P=frame(x*r-7,-.56,z*r+3,turn+j*(low?PI/2:tau/3));
      const tilt=w*(j===2?.98:.39);
      const u=kind*.25;
      batch.patch(P(-w,0,0),P(w,0,0),P(w,h,tilt),P(-w,h,tilt),color,u+.001,0,u+.249,1);
    }
  }
  const material=new T.MeshBasicMaterial({map:groveAtlas(low),vertexColors:true,side:T.DoubleSide,alphaTest:.35});
  const forest=batch.mesh('皇天城 · 暮林',material);
  forest.userData.distant=true;group.add(forest);
}

// A continuous western skyline sits behind the real outer wall. The nearby
// towers have parallax from the upper terraces; only the hills are at infinity.
function skyline(group,low){
  const wood=new Batch(),tiles=new Batch(),lamps=new Batch();
  let seed=207;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  function tower(x,z,foot,r,n,turn){
    const P=frame(x,foot,z,turn);
    const sides=n>2?8:4;
    const vertex=(i,h,r)=>P(r*cos(i*tau/sides),h,r*sin(i*tau/sides));
    const h=r*(n>2?.63:.55);
    let y=0;
    for(let j=0;j<n;j++){
      const radius=r*(1.-.37*j/n),wall=radius*.61;
      for(let i=0;i<sides;i++){
        const a=(k,t,d)=>vertex(i+k,y+t*h,d*radius);
        const wrap=(k,l,sz,t)=>wood.quad(a(0,k,sz),a(1,k,sz),a(1,l,sz),a(0,l,sz),t);
        wrap(j===0?-1.1:0,.75,.61,0x522d2a);
        wrap(.13,.22,.68,0xb77842);
        wrap(.65,.77,.73,0x522f29);
        wood.pole(a(0,.18,.67),a(0,.81,.67),.023*r,.025*r,0x8f3e2e,4);
        if(n>1||rand()>.62){
          const point=(k,t)=>a(0,t,.625).lerp(a(1,t,.625),k);
          for(let q=0;q<(low?1:3);q++){
            const t=.21+q*.219;
            lamps.quad(point(t,.28),point(t+.139,.28),point(t+.139,.58),point(t,.58),rand()>.32?0xf9ac53:0xc58655);
          }
        }
        const lip=(q,t,d)=>a(0,t,d).lerp(a(1,t,d),q);
        const courses=low?2:4;
        let prev;
        for(let k=0;k<=courses;k++){
          const f=k/courses,curve=(2*f-1)**4;
          const top=lip(f,.62+.24*curve,1+.093*curve);
          const under=lip(f,.56+.24*curve,1+.093*curve);
          const shoulder=lip(f,.73+.09*curve,.79);
          const ridge=lip(f,j<n-1?1.1:1.47,j<n-1?.49:.075);
          if(prev){
            tiles.quad(prev[0],top,shoulder,prev[1],0x293848);
            tiles.quad(prev[1],shoulder,ridge,prev[2],0x384653);
            wood.quad(prev[3],under,top,prev[0],0xc3914d);
          }
          prev=[top,shoulder,ridge,under];
        }
        if(n>2){
          wood.pole(a(0,.83,1.08),a(0,1.04,1.16),.17,.02,0xc28a46,4);
          if(!low)wood.pole(a(0,.85,1.085),a(0,1.02,.54),.105,.06,0xbe9757,4);
        }
      }
      y+=h;
    }
    if(n>1){
      wood.pole(P(0,y,0),P(0,y+h*1.26,0),r*.092,.016,0x75512c,7);
      for(let i=0;i<4;i++)wood.pole(P(0,y+(.4+.16*i)*h,0),P(0,y+(.49+.16*i)*h,0),r*(.157-i*.023),.05,0xf6bd65,8);
    }
  }
  for(const [x,z,r,n] of [[-152,-124,11,5],[-125,85,9,3],[72,-120,9,6],[127,96,8,7],[27,125,10,4],[97,-18,8,5],[-11,-147,11,4],[-162,7,10,7]]){
    tower(x,z,6,r,n,.38);
  }
  for(let i=0;i<(low?29:66);i++){
    const a=i*2.4,d=125+rand()*91;
    tower(-5+cos(a)*d,sin(a)*d,4+rand()*9,7+rand()*11,rand()>.77?2:1,PI/4);
  }
  // Broad, layered tree lines hide the base of the distant roofs and the
  // end of the contact plane, including the view from the highest roof.
  const field=frame(0,0,0,0);
  wood.box(field,0,-5,0,490,4.6,490,0x353e2a);
  groves(group,low,rand);
  const mat=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true});
  for(const [name,set] of [['浮屠',wood],['远阙',tiles],['万家灯火',lamps]]){
    const m=set.mesh('皇天城 · '+name,set===lamps?new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}):mat);
    m.userData.distant=true;group.add(m);
  }
}

function cranes(clock){
  const pos=[],data=[],idx=[];
  for(let i=0;i<15;i++){
    const k=pos.length/3;
    // Silhouette in bird-local space. Shoulder and wrist flex independently.
    for(const s of [-1,1]){
      const j=pos.length/3;
      for(const [x,y,z] of [[0,0,.38],[0,0,-.29],[.87,.11,.44],[.91,.11,-.083],[1.94,0,-.16],[1.74,0,-.27]]){
        pos.push(s*x,y,z);data.push(i);
      }
      idx.push(j,j+1,j+2,j+1,j+3,j+2,j+2,j+3,j+4,j+3,j+5,j+4);
    }
    pos.push(-.17,0,-.74,.17,0,-.74,0,.09,1.22);data.push(i,i,i);
    idx.push(k+12,k+13,k+14);
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('bird',new T.Float32BufferAttribute(data,1));g.setIndex(idx);
  const m=new T.Mesh(g,new T.ShaderMaterial({
    uniforms:{clock},side:T.DoubleSide,
    vertexShader:`attribute float bird;uniform float clock;
      void main(){
        vec3 p=position;float phase=clock*3.3+bird*4.;
        p.y+=abs(p.x)*(.16+.34*sin(phase)-.18*max(0.,abs(p.x)-.8)*cos(phase));
        float a=.87+clock*.067+bird*.048+floor(bird/8.)*2.76;
        float r=96.+sin(bird*8.)*12.+p.x;
        vec3 q=vec3(cos(a)*r-sin(a)*p.z,52.+sin(bird*5.)*4.2+p.y+2.*cos(a*3.),sin(a)*r+cos(a)*p.z);
        gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);
      }`,
    fragmentShader:`void main(){gl_FragColor=vec4(.24,.21,.219,1.);}`
  }));
  m.name='皇天城 · 归雁';m.frustumCulled=false;return m;
}

export function buildHorizon(group,assets,clock,low){
  skyline(group,low);
  const sky=new T.Mesh(new T.SphereGeometry(490,40,20),new T.ShaderMaterial({
    uniforms:{clock,clouds:{value:assets.clouds},vapor:{value:assets.grain},peaks:{value:assets.peaks}},
    side:T.BackSide,depthWrite:false,
    vertexShader:`varying vec3 dir;void main(){
      dir=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*dir,1.);
      gl_Position.z=gl_Position.w*.999999;
    }`,
    fragmentShader:`varying vec3 dir;uniform float clock;uniform sampler2D clouds,vapor,peaks;
      vec3 pano(sampler2D sky,vec2 uv){
        vec2 uv2=vec2(fract(uv.x),clamp(uv.y,.002,.998));
        vec3 c=texture2D(sky,uv2).rgb;
        if(uv2.x<.043)c=mix(texture2D(sky,vec2(1.-uv2.x,uv2.y)).rgb,c,smoothstep(0.,.043,uv2.x));
        return c;
      }
      void main(){
        vec3 ray=normalize(dir);float alt=asin(clamp(ray.y,-1.,1.));
        vec2 L=normalize(vec2(-.89,-.46)),az=ray.xz/max(.001,length(ray.xz));
        float toward=dot(az,L),across=dot(az,vec2(-L.y,L.x));
        float theta=atan(across,toward)*.15915494;
        float wind=texture2D(vapor,ray.xz*1.73+clock*vec2(.0015,-.0007)).r;
        vec3 peaksCol=pano(peaks,vec2(.66+theta,.344+alt*.83));
        vec3 skyCol=pano(clouds,vec2(.434+theta+.00024*clock,.089+alt*.84+.022*wind));
        float light=max(0.,dot(ray,normalize(vec3(-.89,.446,-.46))));
        vec3 mist=mix(vec3(.39,.39,.49),vec3(1.,.513,.218),smoothstep(-.34,1.,toward));
        vec3 ridge=peaksCol*vec3(1.01,.7,.67)*.74+mist*.28;
        vec3 col=mix(ridge,skyCol,smoothstep(.044,.31,alt));
        col=mix(col,vec3(.028,.075,.161),smoothstep(.74,1.47,alt));
        col+=vec3(.64,.29,.068)*pow(light,32.)+vec3(1.,.69,.32)*pow(light,690.);
        col=mix(mist*.68,col,smoothstep(-.22,.064,alt));
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`
  }));
  sky.name='皇天城 · 暮霞金阙';sky.frustumCulled=false;group.add(sky,cranes(clock));
}
