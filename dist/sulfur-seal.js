import * as T from './vendor/three.module.js';

// R = hammered brass, G = live enamel, B = obsidian. A single linear
// mask serves all three sizes. No decal mesh hovering above sloping rock.
function sealMap(low){
  if(typeof document==='undefined')return new T.Texture();
  const c=document.createElement('canvas');
  c.width=c.height=low?768:2048;
  const g=c.getContext('2d'),tau=2*Math.PI;
  g.scale(c.width/1024,c.height/1024);g.translate(512,512);
  const bronze='#f00',ember='#0f0',stone='#00f',dark='#000';
  const circle=(r,width,tint)=>{
    g.beginPath();g.arc(0,0,r,0,tau);
    if(width){g.lineWidth=width;g.strokeStyle=tint;g.stroke();}
    else {g.fillStyle=tint;g.fill();}
  };
  const fill=(d,color)=>{g.fillStyle=color;g.fill(new Path2D(d));};
  circle(502,0,stone);
  for(const r of [490,474,419,400,384,301,285,217,198,81,63])circle(r,r===400||r===217?9:4,bronze);
  circle(462,3,ember);circle(206,2,ember);
  for(let j=0;j<24;j++){
    g.save();g.rotate(tau*j/24);
    // Chiselled fret, dovetails, paired teeth and inset glass studs.
    fill('M-53 -432L-53 -452L5 -452L5 -445L-45 -445L-45 -438L18 -438L18 -452L52 -452L52 -431L46 -431L46 -445L26 -445L26 -431Z',bronze);
    fill('M-33 -374L0 -357L33 -374L0 -313Z',bronze);
    fill('M-21 -364L0 -351L21 -364L0 -329Z',stone);
    fill('M-9 -372L0 -381L9 -372L0 -364Z',ember);
    if(j%3===0){
      fill('M-27 -489L0 -504L27 -489L27 -413L0 -392L-27 -413Z',dark);
      fill('M-21 -487L0 -497L21 -487L21 -418L0 -401L-21 -418Z',bronze);
      fill('M-14 -480L0 -490L14 -480L14 -426L0 -410L-14 -426Z',stone);
      fill('M-7 -455L0 -476L7 -455L0 -421Z',ember);
    }
    g.restore();
  }
  for(let i=0;i<3;i++){
    g.save();g.rotate(tau*i/3);
    // Three swept wings around the furnace eye, with individual flight
    // feathers breaking through the inner narrow lines.
    fill('M-33 -87Q-125 -123 -157 -235Q-109 -154 -41 -162Q105 -199 184 -213Q115 -205 65 -153L25 -99L-4 -116Z',bronze);
    for(let j=0;j<4;j++){
      fill('M-33 -194Q-7 -259 132 -252Q52 -242 13 -202L0 -190Z',j===1?ember:bronze);
      g.rotate(.23);
    }
    g.restore();
  }
  circle(54,0,bronze);circle(43,0,dark);circle(28,0,ember);
  const map=new T.CanvasTexture(c);
  map.anisotropy=low?2:8;
  return map;
}

export function engrave(group,assets,low){
  const plate=group.getObjectByName('金乌 · 玄武岩台地').material;
  const symbol=sealMap(low),before=plate.onBeforeCompile;
  plate.onBeforeCompile=(s,r)=>{
    before.call(plate,s,r);
    s.uniforms.motif={value:symbol};
    s.uniforms.paving={value:assets.slate};
    s.fragmentShader='uniform sampler2D motif,paving;\n'+s.fragmentShader
      .replace('// SOLAR_BRASS',`
        vec2 ground=cinderSite.xz;
        vec2 sunDial=(ground-vec2(7.,-5.))/17.;
        vec2 westDial=(ground-vec2(-40.28,-41.29))/5.56;
        vec2 northDial=(ground-vec2(17.3,-48.5))/7.56;
        vec2 dial=length(westDial)<1.05?westDial:length(northDial)<1.05?northDial:sunDial;
        float slope=abs(normalize(cinderNormal).y);
        float mask=(1.-smoothstep(.967,.995,length(dial)))*smoothstep(.56,.9,slope);
        vec3 image=texture2D(motif,dial*.5+.5).rgb*mask;
        vec3 blueStone=texture2D(paving,ground*.126).rgb;
        float patina=texture2D(variationTex,ground*.46).g;
        float smoothMetal=smoothstep(.008,.108,blueStone.g+.08*patina);
        float carving=mask*clamp((1.-image.b)*.35+image.r,0.,1.);
        vec3 aged=mix(vec3(.238,.092,.029),vec3(.945,.584,.192),smoothstep(.09,.78,patina+.51*blueStone.r));
        vec3 baseStone=blueStone*vec3(.72,.79,.89)*(.63+patina*.67);
        diffuseColor.rgb=mix(diffuseColor.rgb,baseStone,mask*.81);
        diffuseColor.rgb=mix(diffuseColor.rgb,aged,image.r*smoothMetal);
        roughnessFactor=mix(roughnessFactor,.43-.13*patina,carving);
        metalnessFactor+=image.r*smoothMetal*.49;
      `)
      .replace('// SOLAR_INLAY',`
        float wave=.75+.25*sin(heatTime*1.52+dot(dial,vec2(1.6,2.7)));
        outgoingLight+=vec3(1.1,.219,.018)*image.g*(.41+.73*smoothMetal)*wave;
        outgoingLight+=vec3(.241,.085,.021)*image.r*smoothMetal;
      `);
  };
  return symbol;
}
