import { rangedWeapon, sampleRanged, paintRanged, paintFlights } from './ranged-light.js';
import { stanceWeapon, sampleStance, paintStance } from './stance-light.js';
import { glint, embers, flash, mote, reflection, seal, shards, plume } from './light-brush.js';
import { forgeWeapon, sampleForge, paintForge } from './forge-light.js';
import { shortWeapon, sampleShort, paintShort } from './short-light.js';
import { isBladePose, sampleBlade, paintBlade } from './blade-light.js';
// A single translucent batch for brush strokes. All paths are in metres in the
// caster's X/right, Y/up, Z/forward frame. The middle of each brush stroke
// stays sharp; the broad luminous skirts share its silhouette and depth test.
import { attackMatrix, nativeEffectBounds } from './native-effect-contacts.js';
import { SNOW_POSE, SNOW_FADE_FRAME, snowTravel } from './sword-snow.js';
import { PhoenixSpirit } from './phoenix-spirit.js';
import { isSpearPose, sampleSpear, paintSpear } from './spear-light.js';
import { SkillAuras } from './skill-aura.js';
import { RAGE_BURST } from './rage-burst.js';
import * as THREE from './vendor/three.module.js';
import { effectNodeMatrix, resolveWeaponSockets } from './native-effect-transforms.js';

const nativeToModel = new THREE.Matrix4().makeRotationX(-Math.PI/2);
const TAU = 2*Math.PI, {sin,cos} = Math;
const clamp = x => Math.max(0,Math.min(1,x));
const ease = x => 1 - (1-clamp(x))**3;
const pulse = u => u<0 || u>1 ? 0 : Math.min(1,u*10) * (1-u*u);
const noise = i => { const n=sin(i*137.51+19.13)*4157.71; return n-Math.floor(n); };
const ember=0xff4819, gold=0xffac31, jade=0x11e8c3, ice=0x56bcff, violet=0x9564ff, red=0xff1336;
const swordArts = new Map([[267,.37],[268,.66],[275,.49],[276,.31],[277,.35]]);
const swordCuts = new Map([
  [260,ice],[261,jade],[262,jade],[263,0x64eaff],[264,0xffcc71],
  [266,0xff8054],[269,gold],[270,ice],[272,0x91edff],[273,jade],[274,0x9ebaff]
]);
const swordBasics = new Set([...swordCuts.keys(),265,271,340,341,342]);
const swordLights = new Set([...swordBasics,...swordArts.keys(),SNOW_POSE,368,369,560,561]);
const replacements = new Set([...swordLights,325,326,327,328,367,566,567]);
function brushMaterial(){
  return new THREE.ShaderMaterial({
    transparent:true, depthTest:true, depthWrite:false, side:THREE.DoubleSide,
    forceSinglePass:true, toneMapped:false, blending:THREE.AdditiveBlending,
    vertexShader:`
      attribute vec4 brush;
      varying vec4 ink;
      varying vec2 st;
      void main(){
        st=uv; ink=brush;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      // Tapered ink marks. Mirror a single cheek across the nose.
      float stripe(vec2 p,vec2 a,vec2 b,float width){
        vec2 d=b-a;
        float u=clamp(dot(p-a,d)/dot(d,d),0.,1.);
        float r=width*(1.-.94*u*u);
        return 1.-smoothstep(r*.24,r+.014,length(p-a-d*u));
      }
      vec3 jian(float x,float y){
        float edge=.168-.063*y-.117*smoothstep(.78,.975,y);
        float blade=max(x-edge,max(.295-y,y-.975)*3.);
        float guard=max(x-.64,abs(y-.286-.051*x*x*2.)*4.-.083);
        float grip=max(x-.082,abs(y-.189)*3.-.29);
        float pommel=x+abs(y-.081)*3.-.15;
        float d=min(min(blade,guard),min(grip,pommel));
        float body=1.-smoothstep(-.018,.029,d);
        float spine=exp(-x*30.)*step(.3,y);
        float halo=exp(-max(0.,d)*5.);
        return vec3(body,spine,halo)*smoothstep(.0,.04,y)*(1.-smoothstep(.96,1.,y));
      }
      varying vec4 ink;
      varying vec2 st;
      void main(){
        if(st.y < -102.) {
          // Hollow, iridescent scales. Only the lower lip catches full light.
          vec2 p=vec2(st.x,st.y+104.);
          float x=abs(p.x),v=p.y+.51-.87*x*x;
          float lip=exp(-16.*abs(v));
          float rim=exp(-29.*abs(v-.22))*.61;
          float glaze=exp(-4.*abs(v))*(.5+.5*cos(9.*p.y+3.*x));
          gl_FragColor=vec4(mix(ink.rgb,vec3(.93,1.,1.),.82*lip),
            ink.a*(lip+rim+.49*glaze)*(1.-smoothstep(.53,.96,x)));
        } else if(st.y < -98.) {
          // Gilded thunder pattern: eight open cloud scrolls, no opaque disk.
          vec2 p=vec2(st.x,st.y+100.);
          float r=length(p),a=atan(p.y,p.x+.0001);
          float phase=fract(1.27324*a+.5)-.5;
          float q=abs(phase);
          float arch=.51+.21*cos(phase*5.86);
          float lip=exp(-76.*abs(r-arch))*(1.-smoothstep(.32,.47,q));
          float dash=exp(-65.*abs(r-.77))*(1.-smoothstep(.14,.36,q));
          float notch=exp(-56.*abs(r-.89+q*.91))*(1.-smoothstep(.12,.23,q));
          float d=length(vec2(q-.22,r-.55));
          float curl=exp(-58.*abs(d-.082))*smoothstep(.11,.2,q);
          float halo=exp(-15.*abs(r-arch))*(.43+.57*cos(8.*a));
          float light=lip+.65*dash+notch+curl;
          gl_FragColor=vec4(mix(ink.rgb,vec3(1.,.91,.57),min(1.,light*.78)),
            ink.a*(light+.38*max(0.,halo)));
        } else if(st.y < -90.) {
          // Longitudinal strips. Thin translucent wakes break into foam or
          // cinders, with an unbroken polished edge at the weapon path.
          bool hot=st.y < -94.;
          float s=st.y+(hot?96.:92.),x=st.x;
          float curl=sin(16.*s+3.*x)+.4*sin(34.*s-5.*x);
          float turbulence=.5+.5*sin(47.*x+7.*curl+7.*s);
          float k=x+.13*curl*(1.-s);
          float edge=exp(-abs(x)*18.);
          float ridge=exp(-abs(k-.24*sin(s*9.))*9.);
          float skirt=exp(-abs(k)*3.3)*(.46+.67*turbulence);
          float cuts=exp(-16.*abs(abs(x)-.42-.17*curl))*(.35+.65*turbulence);
          float light=.77*edge+.29*ridge+.78*skirt+.36*cuts;
          vec3 gleam=hot?vec3(1.,.68,.22):vec3(.76,1.,1.);
          gl_FragColor=vec4(mix(ink.rgb,gleam,.64*edge+.26*ridge),
            ink.a*light*(1.-smoothstep(.64,1.,abs(x))));
        } else if(st.y < -86.) {
          // Six prismatic arms, each with two pairs of angled splinters.
          vec2 p=vec2(st.x,st.y+88.);
          float r=length(p),q=mod(atan(p.y,p.x+.0001)+.523599,1.047198)-.523599;
          vec2 v=vec2(abs(sin(q)),cos(q))*r;
          float arms=exp(-39.*v.x)*(1.-smoothstep(.65,.98,v.y));
          float forks=exp(-45.*min(abs(v.y-.34-v.x),abs(v.y-.56-v.x)))*
            (1.-smoothstep(.13,.24,v.x));
          float core=exp(-7.*r)+.5*exp(-47.*abs(v.y-.21));
          gl_FragColor=vec4(mix(ink.rgb,vec3(.92,1.,1.),min(1.,arms+core)),
            ink.a*(arms+forks+core+.19*exp(-2.*r*r))*(1.-smoothstep(.83,1.,r)));
        } else if(st.y < -82.) {
          // Curved feather with separate barbs, broken vanes and a gold shaft.
          float x=st.x,y=st.y+84.;
          float rib=y-.22*x*x+.13;
          float w=max(.01,pow(max(0.,1.-x*x),.81)*(.56-.23*x));
          float h=abs(rib)/w;
          float barb=fract(13.*x-8.6*abs(rib)+.37*sin(8.*x));
          float vane=(1.-smoothstep(.72,1.,h))*(.32+.59*barb);
          float quill=exp(-32.*abs(rib));
          float rim=exp(-13.*abs(h-.81));
          gl_FragColor=vec4(mix(ink.rgb,vec3(1.,.95,.69),quill),
            ink.a*(vane+quill+.46*rim)*(1.-smoothstep(.78,1.,abs(x))));
        } else if(st.y < -78.) {
          // 万劫千秋 — an open solar corona with sweeping tongues of fire,
          // four pointed flares, and a broken inner rim of burnished gold.
          vec2 p=vec2(st.x,st.y+80.);
          float a=atan(p.y,p.x+.0001),r=length(p);
          float spiral=a+1.47*r;
          float wave=sin(13.*spiral+2.3*sin(6.*a+4.*r));
          float grain=.5+.5*sin(67.*spiral+4.*wave+sin(17.*a));
          float ray=pow(max(0.,cos(4.*a)),34.);
          float d=r-.535;
          float gold=exp(-90.*abs(d))+.61*exp(-114.*abs(d+.052));
          float flare=exp(-abs(d)*(12.-8.*ray))*(.55+.41*wave+.48*grain+1.35*ray);
          float lengthScale=.17+.08*wave+.09*grain+.26*ray;
          float fire=(1.-smoothstep(.0,lengthScale,max(.0,d)))*smoothstep(-.09,.015,d);
          float bars=step(.42,fract(a*12.7324))*exp(-48.*abs(d+.107));
          vec3 color=mix(ink.rgb,vec3(1.,.28,.014),min(1.,flare*.71+.51*fire));
          gl_FragColor=vec4(mix(color,vec3(1.,.97,.68),min(1.,gold+.7*bars+.44*ray)),
            ink.a*(gold+.53*bars+.84*flare+.64*fire)*smoothstep(.26,.42,r)*(1.-smoothstep(.84,1.,r)));
        } else if(st.y < -74.) {
          // 千刀万刮 — two hooked slivers of ice with fractured trailing edges.
          vec2 p=vec2(st.x,st.y+76.);
          float r=length(p),a=atan(p.y,p.x+.0001);
          float q=fract(a*.31831+.56*r*r);
          float blade=r-.89+.36*q*q;
          float glints=.56+.44*sin(59.*r+4.*sin(7.*a));
          float width=.26*q*(1.-.51*glints);
          float edge=exp(-61.*abs(blade));
          float facet=smoothstep(-.027,.0,blade+width)*(1.-smoothstep(-.01,.033,blade));
          float trail=exp(-abs(blade+.24*q)*14.);
          float taper=smoothstep(.0,.13,q)*(1.-smoothstep(.66,1.,q));
          gl_FragColor=vec4(mix(ink.rgb,vec3(.78,1.,1.),min(1.,edge+.26*facet)),
            ink.a*taper*(1.37*edge+.85*facet+.57*trail*glints+.39*exp(-abs(blade)*8.)));
        } else if(st.y < -70.) {
          // Split gunpowder shock front, with a hot ring fading into ash.
          vec2 p=vec2(st.x,st.y+72.);
          float a=atan(p.y,p.x+.00001),r=length(p);
          float flame=sin(17.*a+4.*r)+.54*cos(31.*a-2.*r)+.26*cos(73.*a);
          float d=r-.61+.036*flame;
          float ring=exp(-85.*abs(d))+.31*exp(-13.*abs(d));
          float soot=sin(45.*r+flame*4.)*.42+.58;
          float jets=exp(-11.*abs(d-.12*flame))*(.37+soot*.56);
          float gaps=.31+.69*smoothstep(-.73,.31,sin(4.*a+.4*flame));
          gl_FragColor=vec4(mix(ink.rgb,vec3(1.,.87,.32),ring*.51),
            ink.a*(ring+jets)*gaps*(1.-smoothstep(.85,1.,r)));
        } else if(st.y < -66.) {
          // Six folded steel points. Offset the interior bevel to make
          // the pinwheel read even when viewed edge-on during a blink.
          vec2 p=vec2(st.x,st.y+68.);
          float r=length(p),q=atan(p.y,p.x+.00001)*.95493;
          float w=fract(q+.66*r)-.5;
          float leaf=abs(w)*1.53+r;
          float cuts=smoothstep(.14,.3,r)*(1.-smoothstep(.93,1.,leaf));
          float edge=exp(-abs(leaf-.905)*41.)+exp(-abs(r-.174)*58.);
          float metal=(.17+.59*step(.0,w))*(1.-r*.53);
          gl_FragColor=vec4(mix(ink.rgb,vec3(.91,.79,1.),edge*.61),
            ink.a*(metal*cuts+.94*edge*smoothstep(.11,.17,r)));
        } else if(st.y < -62.) {
          // Five split petals, soft veins and ten stamens.
          vec2 p=vec2(st.x,st.y+64.);
          float r=length(p),q=atan(p.y,p.x+.00001)*.795775;
          float h=abs(fract(q+.5)-.5);
          float d=r-.88+.56*pow(2.*h,3.)+.14*exp(-h*26.);
          float petal=1.-smoothstep(-.06,.03,d);
          float vein=exp(-abs(fract(6.*h)-.5)*8.);
          float stamen=exp(-52.*length(vec2(r-.26,h-.14)));
          float light=petal*(.23+.34*vein+.28*r)+.82*exp(-39.*abs(d));
          gl_FragColor=vec4(mix(ink.rgb,vec3(1.,.89,.47),min(1.,exp(-14.*r*r)+stamen)),
            ink.a*(light+1.2*stamen+exp(-39.*r*r)));
        } else if(st.y < -58.) {
          // Serrated jade halo. The large swept fins and the perforated
          // inner ring revolve as one piece around an open centre.
          vec2 p=vec2(st.x,st.y+60.);
          float r=length(p),a=atan(p.y,p.x+.0001);
          float v=fract(a*1.432394+.88*r*r);
          float k=r+.44*v;
          float fin=smoothstep(.52,.61,r)*(1.-smoothstep(.94,1.,k))*smoothstep(0.,.06,v);
          float edge=exp(-63.*abs(r-.57))+.65*exp(-78.*abs(r-.44));
          float highlights=exp(-58.*abs(k-.96))*step(.58,r);
          float rim=exp(-13.*abs(r-.56));
          float teeth=step(.62,fract(8.594367*a))*exp(-48.*abs(r-.49));
          vec3 hue=mix(ink.rgb,vec3(.93,1.,.88),min(1.,highlights+.7*edge));
          gl_FragColor=vec4(hue,ink.a*(.75*fin+highlights+edge+.44*rim+.69*teeth));
        } else if(st.y < -54.) {
          // Twin eclipses. Offset the two horns, then tear out the rim
          // with rolling tongues of light rather than a hard circular edge.
          vec2 p=vec2(st.x,st.y+56.);
          float a=atan(p.y,p.x+.0001),r=length(p);
          float spiral=a+2.8*r+.14*sin(6.*a+5.*r);
          float fire=.5+.5*cos(35.*spiral+3.*sin(9.*spiral));
          float v=sin(a+.54*r);
          float d=r-.65+.095*cos(a*2.);
          float feather=exp(-abs(d)*(6.+13.*fire));
          float edge=exp(-abs(d)*83.);
          float tail=exp(-14.*abs(d-.083*sin(3.*a+6.*r)));
          float alpha=(edge+feather*(.36+.92*fire)+.48*tail)*smoothstep(.02,.89,abs(v));
          vec3 rgb=mix(ink.rgb,vec3(1.,.31,.024),smoothstep(-.08,.08,v));
          gl_FragColor=vec4(mix(rgb,vec3(1.,.94,.79),.78*edge),ink.a*alpha*(1.-smoothstep(.88,1.,r)));
        } else if(st.y < -50.) {
          // Crystal flakes, half polished and half in shadow.
          vec2 p=vec2(st.x,st.y+52.);
          float edge=abs(p.x)+abs(p.y);
          float ridge=exp(-abs(p.x+.14*p.y)*13.);
          gl_FragColor=vec4(mix(ink.rgb,vec3(1.,.96,.76),ridge*.82),
            ink.a*(1.-smoothstep(.8,1.,edge))*(.34+.46*step(.0,p.x+.14*p.y)+.45*ridge));
        } else if(st.y < -46.) {
          // Flame mantle. A split crest, ember filaments and torn gaps.
          float h=st.y+48.,x=st.x;
          float q=x+.17*h*sin(h*8.+x*5.)+.09*h*sin(h*15.-x*4.);
          float fine=.5+.5*sin(42.*q+4.*sin(12.*q+h*6.));
          float plume=.5+.5*cos(16.*q+2.*sin(7.*q-4.*h));
          float d=abs(q)+h*(.7-.31*plume-.16*fine);
          float glow=(1.-smoothstep(.13,.94,d))*(.26+.45*plume+.32*fine);
          float tip=smoothstep(0.,.1,h)*(1.-smoothstep(.36+.53*plume,1.,h));
          gl_FragColor=vec4(mix(ink.rgb,vec3(1.,.81,.29),exp(-5.*d)),ink.a*glow*tip*(1.-smoothstep(.66,1.,abs(x))));
        } else if(st.y < -42.) {
          vec2 p=vec2(abs(st.x),st.y+44.);
          float x=p.x,y=p.y;
          float brow=stripe(p,vec2(.14,.18),vec2(.73,.48),.081);
          float eye=stripe(p,vec2(.23,.106),vec2(.48,.24),.061);
          float cheek=stripe(p,vec2(.73,.17),vec2(.4,-.24),.073)
             +stripe(p,vec2(.79,-.06),vec2(.46,-.43),.057);
          float crown=stripe(p,vec2(.0,.22),vec2(.0,.82),.067)
             +stripe(p,vec2(.0,.67),vec2(.38,.74),.049)
             +stripe(p,vec2(.0,.5),vec2(.29,.54),.047)
             +stripe(p,vec2(.0,.35),vec2(.17,.36),.041);
          float nose=stripe(p,vec2(.03,-.19),vec2(.19,-.12),.062)
             +stripe(p,vec2(.12,.13),vec2(.18,-.14),.043);
          float jaw=stripe(p,vec2(.28,-.31),vec2(.22,-.71),.063)
             +stripe(p,vec2(.43,-.41),vec2(.0,-.83),.044);
          float fur=exp(-3.9*dot(p,p))*(.45+.27*sin(26.*y+12.*x*x));
          float ears=stripe(p,vec2(.41,.52),vec2(.82,.71),.105)
            +stripe(p,vec2(.82,.71),vec2(.72,.22),.061);
          float muzzle=exp(-36.*abs(length((p-vec2(.19,-.15))*vec2(1.,1.17))-.175))
            *(1.-smoothstep(-.21,-.08,y));
          float mane=stripe(p,vec2(.59,.28),vec2(.97,.39),.06)
            +stripe(p,vec2(.58,.16),vec2(.99,.03),.075)
            +stripe(p,vec2(.62,.01),vec2(.9,-.29),.057)
            +stripe(p,vec2(.5,-.24),vec2(.69,-.56),.06);
          float whisker=stripe(p,vec2(.23,-.22),vec2(.85,-.16),.018)
            +stripe(p,vec2(.2,-.24),vec2(.76,-.41),.014);
          float pupil=exp(-length((p-vec2(.32,.16))*vec2(17.,29.)));
          eye+=pupil;
          float marks=.76*brow+cheek+.9*crown+nose+.96*jaw+.76*ears+.65*mane+.92*muzzle+whisker;
          gl_FragColor=vec4(mix(ink.rgb,vec3(1.,1.,.86),eye),
            ink.a*(marks+1.65*eye+fur));
        } else if(st.y < -38.) {
          // Fractures in the stone. Rays split at different radii and
          // cool to red on the way out from the white-hot impact point.
          vec2 p=vec2(st.x,st.y+40.);
          float r=length(p);
          float a=atan(p.y,p.x+.00001)*1.90986;
          float seed=fract(sin(floor(a)*71.73)*148.49);
          float split=.07*sin(37.*r+seed*7.)+.044*sin(63.*r+3.*a);
          float g=fract(a)-.5+split;
          float cut=min(abs(g),abs(g-max(0.,r-.36)*.69));
          float crack=exp(-cut*(14.+72.*r))*(1.-smoothstep(.43+.28*seed,.6+.39*seed,r));
          float coal=exp(-r*4.)*(.47+.23*sin(23.*a+8.*r));
          gl_FragColor=vec4(mix(ink.rgb,vec3(1.,.92,.54),crack),
             ink.a*(crack+coal)*(1.-smoothstep(.84,1.,r)));
        } else if(st.y < -34.) {
          // 湖探月. Break a crescent reflection into horizontal ripples.
          vec2 p=vec2(st.x,st.y+36.);
          float r=length(p);
          float shimmer=sin(46.*p.y+sin(14.*p.x)+.4*cos(32.*p.x+16.*p.y));
          p.x+=.032*shimmer+.015*sin(87.*p.y);
          float d=max(length(p)-.69,.648-length(p-vec2(.105,.19)));
          float crescent=1.-smoothstep(-.02,.014,d);
          float reflection=crescent*(.63+.3*shimmer)+.32*exp(-24.*abs(d));
          float pool=pow(max(0.,1.-r*r),2.)*(.38+.13*shimmer);
          gl_FragColor=vec4(mix(ink.rgb,vec3(.94,1.,.9),crescent*.74),
            ink.a*(pool+reflection)*(1.-smoothstep(.73,1.,r)));
        } else if(st.y < -30.) {
          // One incandescent spine, sheared flecks and a translucent wake.
          float s=st.y+32., v=st.x;
          float d=abs(v);
          float curl=v+.10*sin(14.*s+3.*v)+.053*sin(27.*s+6.*v);
          float grain=.5+.5*sin(41.*curl+5.*sin(7.*s+2.*v));
          float wisps=smoothstep(.33,.98,grain)*(.45+.55*sin(31.*s+43.*v));
          float steam=exp(-2.85*d)*(.58+.97*wisps);
          float edge=exp(-abs(curl)*12.);
          float core=exp(-d*34.);
          vec3 c=mix(ink.rgb,vec3(1.,.83,.45),edge*.49);
          gl_FragColor=vec4(mix(c,vec3(1.,.99,.94),core),
            ink.a*(steam+.39*edge+.98*core)*(1.-smoothstep(.45,1.,d)));
        } else if(st.y < -26.) {
          // A faceted petal. Local X points out from the calyx.
          float x=.5+.5*st.x,y=abs(st.y+28.);
          float w=pow(max(0.,sin(3.14159*x)),.78)*(.43+.57*x);
          float k=y/max(.01,w);
          float vein=exp(-10.*y), rim=exp(-abs(k-.86)*13.);
          vec3 hue=mix(ink.rgb,vec3(1.,.91,.68),.54*vein+.32*rim);
          gl_FragColor=vec4(hue,ink.a*(1.-smoothstep(.77,1.,k))*(.43+.46*vein+.62*rim)*smoothstep(0.,.13,w));
        } else if(st.y < -22.) {
          // Two interlocking lobes and eight broken gold seals. Transparent
          // gaps reveal the stone and the fighter's footwork beneath.
          vec2 p=vec2(st.x,st.y+24.);
          float r=length(p),d=length(vec2(p.x,abs(p.y)-.32));
          float seam=p.y>=0.?max(p.x,.32-d):min(p.x,d-.32);
          float dotMask=1.-smoothstep(.063,.087,d);
          float lobe=smoothstep(-.018,.018,seam);
          vec3 hue=mix(ink.rgb,vec3(1.,.56,.12),mix(lobe,1.-lobe,dotMask));
          float lip=exp(-55.*abs(r-.64));
          float wave=exp(-21.*abs(seam))*(1.-smoothstep(.60,.64,r));
          float angle=atan(p.y,p.x+.00001)*1.27324;
          float sector=floor(angle+.5),x=abs(fract(angle+.5)-.5);
          float line=floor((r-.728)*14.);
          float bit=mod(floor(mod(sector+8.,8.)/exp2(line)),2.);
          float seal=(1.-smoothstep(.21,.36,abs(fract((r-.728)*14.)-.5)))
            *(1.-smoothstep(.32,.38,x))*step(0.,line)*step(line,2.)
            *mix(smoothstep(.025,.06,x),1.,bit);
          float mask=(.24+.39*r+dotMask*.87)*(1.-smoothstep(.61,.64,r))+lip+wave;
          gl_FragColor=vec4(mix(hue,vec3(1.,.79,.37),seal),
            ink.a*(mask+seal*.91+.35*exp(-95.*abs(r-.98))));
        } else if(st.y < -18.) {
          // 旋风. The hot lip cools into irregular tongues of amber mist.
          float u=st.y+20., v=st.x;
          float curl=sin(20.*u+3.*v+sin(31.*u))*.13;
          float wave=.5+.5*sin(43.*u+v*6.+2.*sin(22.*u-3.*v));
          float eddy=.5+.5*sin(96.*u+v*11.+wave*4.);
          float d=v-.18+curl*v;
          float flame=.22+.36*wave+.17*eddy;
          float mask=smoothstep(-.18,.0,d)*(1.-smoothstep(.04,flame,d));
          float rim=exp(-abs(d)*28.);
          vec3 rgb=mix(ink.rgb,vec3(1.,.19,.018),smoothstep(0.,.29,d));
          gl_FragColor=vec4(mix(rgb,vec3(1.,.98,.71),rim),
            ink.a*(mask*(.46+.32*wave+.18*eddy)+rim*.81));
        } else if(st.y < -14.) {
          // A fractured fan of light, biased upwards from the point of impact.
          vec2 p=vec2(st.x,st.y+16.);
          float r=length(p);
          float angle=atan(p.y,p.x+.0001);
          float sector=angle*3.82+.27*sin(angle*7.);
          float shard=abs(fract(sector)-.5);
          float reach=.48+.47*fract(sin(floor(sector)*71.73)*148.49);
          float burst=(1.-smoothstep(.04,.36,shard+.23*r))*(1.-smoothstep(.12,reach,r));
          float flare=exp(-6.*r*r);
          float light=(.96*burst+.47*flare)*smoothstep(-.13,.08,p.y);
          gl_FragColor=vec4(mix(ink.rgb,vec3(1.,.94,.63),flare),ink.a*light);
        } else if(st.y < -10.) {
          // A cool, feathered mist behind the individual sparks.
          vec2 p=vec2(st.x,st.y+12.);
          float cloud=.5+.5*sin(9.*p.x+2.*cos(7.*p.y))*cos(8.*p.y-1.2*sin(5.*p.x));
          gl_FragColor=vec4(ink.rgb,ink.a*(.23+.38*cloud)*pow(max(0.,1.-dot(p,p)),3.));
        } else if(st.y < -6.) {
          vec2 q=abs(vec2(st.x,st.y+8.));
          float r2=dot(q,q);
          float halo=exp(-5.*r2)*(1.-smoothstep(.45,1.,r2));
          float spark=exp(-6.*(q.x+q.y)-88.*q.x*q.y);
          float core=exp(-73.*r2);
          gl_FragColor=vec4(mix(ink.rgb,vec3(1.,.97,.79),core),
            ink.a*(.36*halo+.88*spark+.68*core));
        } else if(st.y < -3.5) {
          // A forged single edge. Sparse temper lines follow the length of
          // the cut, dissolving towards the inner curve of the blade.
          float d=st.x, q=st.y+5.;
          float curl=d+.064*sin(14.*q+3.*d)+.032*sin(q*31.+d*9.);
          float grain=.5+.5*cos(51.*curl+4.*sin(q*12.));
          float chip=fract(11.*q+2.*curl+.26*sin(33.*q));
          float back=.52+.16*sin(q*17.)+.17*chip+.12*grain;
          float cut=1.-smoothstep(back-.16,back,d);
          float temper=exp(-abs(curl-.27)*16.);
          float body=(.59+.3*grain)*exp(-d*1.4)+.31*temper;
          float shine=exp(-d*11.);
          float fleck=step(.8,chip)*step(.87,grain)*(1.-smoothstep(.7,1.,d));
          vec3 tint=mix(ink.rgb*.46,ink.rgb,smoothstep(.19,.85,q));
          gl_FragColor=vec4(mix(tint,vec3(1.,.98,.81),shine),
            ink.a*((body+.56*shine)*cut+.22*fleck));
        } else if(st.y < -1.5) {
          // A luminous double-edged jian silhouette.
          float x=abs(st.x), y=st.y+3.;
          vec3 mask=jian(x,y);
          float body=mask.x,spine=mask.y,halo=mask.z;
          vec3 hue=mix(ink.rgb,vec3(1.,.99,.86),.36*body+.62*spine);
          gl_FragColor=vec4(hue,ink.a*(.24*halo+.76*body));
        } else if(st.y>30.) {
          // Hammer pressure. A moving wake in the floor plane, with wide
          // quiet sectors between the streaks of dust. No vertical lip.
          float a=st.y-32., u=st.x;
          float gust=sin(7.*a+.7*sin(13.*a))+sin(17.*a-2.*u)*.54;
          float w=sin(33.*a+3.*sin(14.*a)+6.*u);
          float d=u-.69-.071*gust-.042*w;
          float gap=smoothstep(-.49,.83,gust+.32*w);
          float mist=exp(-11.*d*d)*(.13+.07*w);
          float tip=exp(-27.*abs(d))*(.33+.13*w);
          float wake=exp(-23.*abs(d+.23+.082*sin(21.*a)))*.18;
          float dust=sin(81.*a+3.*sin(17.*a)+3.*u);
          float wisps=pow(max(0.,dust),7.)*.18*exp(-9.*(d+.16)*(d+.16));
          float mask=smoothstep(.0,.34,u)*(1.-smoothstep(.83,1.,u));
          vec3 tint=mix(ink.rgb,vec3(1.,.94,.79),.3+.57*gap);
          gl_FragColor=vec4(tint,ink.a*mask*(mist*(.18+gap)+gap*(tip+wake+wisps)));
        } else if(st.y>1.5) {
          float u=st.x;
          float billow=.5+.5*sin(23.*st.y+5.*sin(11.*st.y)+u*6.);
          float d=abs(u-.72);
          float crest=exp(-d*24.);
          float spray=exp(-d*5.)*(.24+.42*billow);
          float lip=exp(-abs(u-.9)*47.);
          float wake=exp(-abs(u-.34-.075*billow)*19.);
          float a=crest+spray+lip*.76+wake*.27;
          vec3 fire=mix(ink.rgb,vec3(1.,.83,.27),.45*billow+.4*lip);
          gl_FragColor=vec4(mix(fire,vec3(1.,.98,.78),crest),
            ink.a*min(1.,a)*smoothstep(0.,.21,u)*(1.-smoothstep(.91,1.,u)));
        } else if(ink.a<0.) {
          // Negative gain encodes a soft light pool or lens glint.
          float r2=dot(st,st);
          gl_FragColor=vec4(ink.rgb, -ink.a*pow(max(0.,1.-r2),3.));
        } else {
          float d=abs(st.x);
          float core=exp(-d*26.);
          float filaments=pow(.5+.5*cos(89.*st.x+6.*sin(st.y*7.)+st.y*12.),5.);
          float halo=exp(-d*4.)*(1.-smoothstep(.6,1.,d));
          float rim=exp(-abs(d-.23-.04*sin(st.y*19.))*57.);
          float a=core*.94+halo*(.48+.38*filaments)+.23*rim;
          gl_FragColor=vec4(mix(ink.rgb, vec3(1.,.98,.90), core*.87), min(1.,ink.a*a));
        }
      }`
  });
}

export class SkillLight {
  constructor(scene,groundHeight=null){
    this.phoenix=new PhoenixSpirit(scene);
    this.groundHeight=groundHeight;
    this.auras=new SkillAuras(scene);
    this.geometry=new THREE.BufferGeometry();
    const cap=16384;
    this.xyz=new THREE.BufferAttribute(new Float32Array(cap*3),3).setUsage(THREE.DynamicDrawUsage);
    this.uv=new THREE.BufferAttribute(new Float32Array(cap*2),2).setUsage(THREE.DynamicDrawUsage);
    this.ink=new THREE.BufferAttribute(new Float32Array(cap*4),4).setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('position',this.xyz);
    this.geometry.setAttribute('uv',this.uv);
    this.geometry.setAttribute('brush',this.ink);
    this.indices=new THREE.BufferAttribute(new Uint16Array(cap*3),1).setUsage(THREE.DynamicDrawUsage);
    this.geometry.setIndex(this.indices);
    this.mesh=new THREE.Mesh(this.geometry,brushMaterial());
    this.mesh.name='招式光绘'; this.mesh.frustumCulled=false; this.mesh.renderOrder=4;
    this.light=new THREE.PointLight(0xffffff,0,6,2);
    this.light.name='招式映光'; this.light.castShadow=false;
    this.world=new THREE.Matrix4(); this.inverse=new THREE.Matrix4();
    this.socket=new THREE.Matrix4();this.eye=new THREE.Vector3(); this.origin=new THREE.Vector3(); this.focus=new THREE.Vector3();
    this.point=new THREE.Vector3();this.side=new THREE.Vector3();this.tangent=new THREE.Vector3();
    this.sweep=[];
    this.path=Array.from({length:65},()=>new THREE.Vector3());
    this.setQuality('high');this.clear();scene.add(this.mesh,this.light);
  }
  setQuality(quality){this.low=quality==='low';this.light.visible=!this.low;}
  clear(){
    this.auras.clear();this.phoenix.clear();
    this.count=0;this.n=0;this.peak=0;this.light.intensity=0;
    this.geometry.setDrawRange(0,0);this.mesh.visible=false;
  }
  dispose(){this.clear();this.auras.dispose();this.phoenix.dispose();this.mesh.removeFromParent();this.light.removeFromParent();this.geometry.dispose();this.mesh.material.dispose();}
  setup(effect,pose){
    const spear=isSpearPose(pose?.id,effect.actor);
    const blade=isBladePose(pose?.id,effect.actor);
    const short=shortWeapon(effect,pose),forge=forgeWeapon(effect,pose);
    const ranged=rangedWeapon(effect,pose);
    const stance=stanceWeapon(effect,pose);
    if(!ranged&&!stance&&!forge&&!short&&!blade&&!spear&&!replacements.has(pose?.id))return;
    if(!ranged&&!forge&&!short&&effect.id!=='pos'+(pose.id===567?489:pose.id))return;
    effect.brushPose=pose;
    effect.brushTransform=new THREE.Matrix4();
    effect.brushHits=[];
    effect.tipPath=[];
    effect.swordLight=swordLights.has(pose.id);
    // Keep the original graph and its attack anchors intact for both visual
    // attachment and gameplay. Replaced meshes are never submitted to WebGL.
    effect.spearLight=spear;
    effect.bladeLight=blade;
    effect.shortLight=short;
    effect.forgeLight=forge;
    effect.rangedLight=ranged;
    if(pose.id===554)effect.groundHeight=this.groundHeight;
    effect.stanceLight=stance;
    effect.replaced=!!ranged||!!stance||!!forge||!!short||blade||spear||replacements.has(pose.id);
  }
  sample(effect,state){
    // The animation clock can change speed independently of the effect clock.
    if(effect?.brushPose?.id===560){
      effect.waveFrame=state.blend||state.pose?.id!==560 ? undefined : state.frame;
    }
    if(!effect?.brushPose||!state.pose||state.blend)return;
    if(effect.brushPose.id!==state.pose.id){
      // EF0 follow-ups share their predecessor's running attack graph.
      // Only the hand tracks and attack windows restart at the POS link.
      if(effect.brushPose.link!==state.pose.id)return;
      const linked=effect.stanceLight==='qiankun'?[522,524,487]:effect.forgeLight?[373,487]:[];
      if(!linked.includes(state.pose.id))return;
      effect.brushPose=state.pose;effect.brushHits=[];effect.limbs=null;effect.lastLimbSample=null;
    }
    effect.actor.root.updateWorldMatrix(true,false);
    effect.brushTransform.copy(effect.actor.root.matrixWorld);
    if(effect.brushPose.id===368){
      const m=effect.actor.character.getVisualAttachmentMatrix?.('bau_Head',this.socket);
      if(m){
        effect.phoenixHead??=new THREE.Vector3();
        effect.phoenixHead.setFromMatrixPosition(m).applyMatrix4(this.inverse.copy(effect.brushTransform).invert());
      }
    }
    const id=effect.brushPose.id;
    if(effect.rangedLight){
      this.sampleHits(effect,state);
      return sampleRanged(effect,state,this.socket);
    }
    if(effect.stanceLight){
      sampleStance(effect,state,this.socket);
      return this.sampleHits(effect,state);
    }
    if(effect.forgeLight){
      sampleForge(effect,state,this.socket);
      return this.sampleHits(effect,state);
    }
    if(effect.shortLight){
      sampleShort(effect,state,this.socket);
      return this.sampleHits(effect,state);
    }
    if(effect.bladeLight){
      sampleBlade(effect,state,this.socket);
      return this.sampleHits(effect,state);
    }
    if(effect.spearLight){
      sampleSpear(effect,state,this.socket);
      return this.sampleHits(effect,state);
    }
    if(effect.replaced&&!swordArts.has(id)&&!swordBasics.has(id))return;
    // All three air attacks hold the first frame of their follow-up
    // until ground contact. Don't release the ripple during that hold.
    if(id>=340&&id<=342){
      if(state.frame>state.pose.start)effect.landedAt??=effect.time;
      return;
    }
    const trackCut=swordCuts.has(id)||swordArts.has(id)||id===271;
    // Track the actual blade across simulation ticks, even on a slow display.
    // Skip dedicated skin effects and never bridge a teleport or a new cast.
    const model=effect.actor.weaponModel;
    if(id===269||id===274){
      // 烛举焰残 strikes with the left heel. 燕双飞 alternates feet;
      // don't join the two paths or follow the inactive sword.
      effect.footPaths??=[[],[]];
      effect.brushPose.attacks.forEach(({start,bones},i)=>{
        const path=effect.footPaths[i];
        if(state.frame<start-4||state.frame>start+6||(path.length&&effect.time-path.at(-1).time<1/90))return;
        const foot=bones.find(b=>b.endsWith(' Foot'))?.replaceAll(' ','_');
        const m=foot&&effect.actor.character.getVisualAttachmentMatrix?.(foot,this.socket);
        if(!m)return;
        const point=new THREE.Vector3().setFromMatrixPosition(m);
        if(path.length&&point.distanceToSquared(path.at(-1).point)>9)path.length=0;
        path.push({point,time:effect.time});
      });
    }else if(model&&trackCut){
      const sockets=resolveWeaponSockets(effect.manifest,model.name,effect.actor);
      const end=sockets?.d_wpnre||sockets?.d_wpnle;
      const path=effect.tipPath;
      if(end?.position&&(!path.length||effect.time-path.at(-1).time>=1/90)){
        model.updateWorldMatrix(true,false);
        const point=new THREE.Vector3(...end.position).applyMatrix4(nativeToModel).applyMatrix4(model.matrixWorld);
        if(path.length&&point.distanceToSquared(path.at(-1).point)>9)path.length=0;
        while(path.length&&effect.time-path[0].time>(trackCut ? .72 : .17))path.shift();
        path.push({point,time:effect.time});
      }
    }
    this.sampleHits(effect,state);
  }
  sampleHits(effect,state){
    effect.brushPose.attacks?.forEach(({start},i)=>{
      if(effect.brushHits[i]!=null)return;
      const range=state.frameIntervals?.find(r=>r.from<=start&&r.to>=start&&r.to>r.from);
      if(range)effect.brushHits[i]=effect.time-(range.to-start)/(range.to-range.from)*((range.timeTo-range.timeFrom)||0);
      else if(effect.replaced&&!state.frameIntervals?.length&&state.frame>=start)
        effect.brushHits[i]=effect.time-(state.frame-start)/(effect.actor.combat?.fps||30);
    });
  }
  update(effects,camera,flights){
    this.clear();
    let casters=0;
    for(const e of effects)if((e.brushPose?.id===368||e.brushPose?.id===369)&&e.live)casters++;
    // Draw the player's casts first so the crowd budget always protects them.
    for(const hero of [true,false])for(const e of effects){
      if(!e.brushPose||!!e.actor.hero!==hero||(e.actor.dead&&!e.persistAfterDeath)||e.actor.disposed||e.actor.scriptRemoved)continue;
      if(e.live){e.actor.root.updateWorldMatrix(true,false);e.brushTransform.copy(e.actor.root.matrixWorld);}
      this.world.copy(e.pierceTransform??e.brushTransform);
      this.inverse.copy(this.world).invert();
      this.origin.setFromMatrixPosition(this.world);
      if(camera)camera.getWorldPosition(this.eye);
      else this.eye.copy(this.origin).addScalar(6);
      const distance=this.eye.distanceTo(this.origin);
      if(!hero&&distance>55)continue;
      this.eye.applyMatrix4(this.inverse);
      this.detail=!this.low&&distance<22&&(hero||effects.length<5);
      this.gain=hero ? 1 : (effects.length>4 ? .52 : .76);
      // An incoming blade is a warning. Keep its silhouette at full strength
      // for the defender even when distant decorative particles are culled.
      if(e.swordLight && (e.brushPose.id===560 || e.brushPose.id===561))this.gain=1;
      // Released shock waves complete their travel. A cancelled wind-up or
      // charge fades in place without leaving its aura behind.
      if(!e.live&&e.replaced&&!e.finishingCuts&&!e.persistAfterDeath&&!e.releaseTail&&![326,328,367,563,566].includes(e.brushPose.id)){
        this.gain*=clamp(1-(e.time-e.retiredAt)/.18);
        if(!this.gain)continue;
      }
      this.auras.add(e,this.world,this.eye,this.gain,this.detail);
      if(e.brushPose.id===368&&e.live)this.phoenix.add(e,this.world,camera,this.gain,casters);
      this.paint(e,e.time,camera,casters);
    }
    if(flights&&camera)paintFlights(this,flights,camera);
    this.auras.flush();
    if(!this.n)return;
    for(const attr of [this.xyz,this.uv,this.ink,this.indices]){
      attr.clearUpdateRanges();
      attr.addUpdateRange(0,attr===this.indices?this.n:this.count*attr.itemSize);
      attr.needsUpdate=true;
    }
    this.mesh.visible=true;this.geometry.setDrawRange(0,this.n);
  }
  vertex(x,y,z,u,v,color,a){
    const p=this.point.set(x,y,z).applyMatrix4(this.world), i=this.count++;
    this.xyz.setXYZ(i,p.x,p.y,p.z);this.uv.setXY(i,u,v);
    this.ink.setXYZW(i,(color>>16)/255,((color>>8)&255)/255,(color&255)/255,a*this.gain);
  }
  join(){
    const i=this.count-4,idx=this.indices.array;
    idx[this.n++]=i;idx[this.n++]=i+1;idx[this.n++]=i+2;
    idx[this.n++]=i+2;idx[this.n++]=i+1;idx[this.n++]=i+3;
  }
  // Camera-facing sweeping strokes. Width varies along a curve like a brush
  // lifting off the page. The path is resampled in 3D, not a screen overlay.
  line(color,gain,width,steps,curve,channel=0){
    if(gain<=.005||!Number.isFinite(gain))return;
    const n=this.detail?steps:Math.max(1,Math.ceil(steps*.62));
    if(this.count+2*(n+1)>this.xyz.count)return;
    for(let i=0;i<=n;i++)curve(this.path[i],i/n);
    for(let i=0;i<=n;i++){
      const t=i/n,p=this.path[i],taper=n===1?1:Math.max(0,sin(Math.PI*t));
      this.tangent.subVectors(this.path[Math.min(n,i+1)],this.path[Math.max(0,i-1)]);
      const side=this.side.subVectors(this.eye,p).cross(this.tangent).normalize().multiplyScalar(width*(.08+.92*Math.sqrt(taper)));
      const a=gain*(n===1?1:Math.min(1,taper*4));
      this.vertex(p.x-side.x,p.y-side.y,p.z-side.z,-1,t-channel,color,a);
      this.vertex(p.x+side.x,p.y+side.y,p.z+side.z,1,t-channel,color,a);
      if(i)this.join();
    }
  }
  pool(x,y,z,r,c,a){
    if(a<.005||this.count+4>this.xyz.count)return;
    for(const v of [-1,1])for(const u of [-1,1])this.vertex(x+u*r,y,z+v*r,u,v,c,-a);
    this.join();
  }
  // Broad soft haze around a luminous point, plus two tapered glints.
  flare(x,y,z,c,a,r){
    if(a<.01||this.count+4>this.xyz.count)return;
    const side=this.side.set(this.eye.z-z,0,x-this.eye.x).normalize().multiplyScalar(r);
    const up=this.tangent.set(this.eye.x-x,this.eye.y-y,this.eye.z-z).cross(side).normalize().multiplyScalar(r);
    for(const v of [-1,1])for(const u of [-1,1])
      this.vertex(x+u*side.x+v*up.x,y+v*up.y,z+u*side.z+v*up.z,u,v,c,-a*.48);
    this.join();
    if(!this.detail)return;
    this.line(c,a,.112*r,8,(p,s)=>p.set(x+(2*s-1)*r,y,z));
    this.line(c,a,.054*r,8,(p,s)=>p.set(x,y+(s-.5)*r,z));
  }
  glow(x,y,z,c,a,r=2.6){
    this.pool(x,.052,z,r,c,a*.32);
    const power=this.gain*a;
    if(!this.low&&power>this.peak){
      this.peak=power; this.light.position.set(x,y,z).applyMatrix4(this.world);
      this.light.color.setHex(c);this.light.intensity=power*6.5;
    }
  }
  anchor(e,name){
    const node=e.names.get(name.toLowerCase());
    if(!node||e.time<node.source.keys[0][0]||e.time>node.source.keys.at(-1)[0])return null;
    const m=effectNodeMatrix(e,node);
    return m?this.focus.setFromMatrixPosition(m).applyMatrix4(this.inverse):null;
  }
  // A pair of brush strokes with a hairline racing ahead of the wave.
  ring(x,y,z,r,c,a,phase=0,tilt=0,width=.22){
    for(let i=0;i<2;i++){
      const base=phase+Math.PI*i;
      this.line(c,a,width,32,(p,t)=>{
        const v=base+t*3.47,rad=r+.045*sin(6*v+phase);
        p.set(x+rad*cos(v),y+tilt*sin(v)+.04*sin(3*v+phase),z+rad*sin(v));
      });
      if(this.detail)this.line(c,a*.75,.052,21,(p,t)=>{
        const v=base-.8+t*2.2,rad=r+.12+.13*t;
        p.set(x+rad*cos(v),y+.04+tilt*sin(v),z+rad*sin(v));
      });
    }
  }
  sparks(x,y,z,t,c,gain,range=2,count=26){
    for(let i=0;i<(this.detail?count:count/2);i++){
      const u=t-noise(i+47)*.16;
      if(u<0||u>1)continue;
      const angle=i*2.4,r=range*(.5+.6*noise(i)),h=.42+1.6*noise(i+12);
      this.line(i%4?c:0xffebbd,gain*(1-u),.022+.04*noise(i+33),3,(p,s)=>{
        const v=clamp(u+s*(.02+.09*noise(i+10))),d=r*(1-(1-v)**2);
        p.set(x+cos(angle)*d,y+v*(h*2.8-3.3*v),z+sin(angle)*d);
      });
    }
  }
  // Share a coarse fan of floor probes between concentric waves. Each ray
  // stops probing once it reaches a ledge. No physics or collision is changed.
  waveLimits(e,x,y,z,r){
    if(!this.groundHeight)return null;
    const limits=e.waveLimits??=new Float32Array(this.detail?16:8).fill(Infinity);
    const last=e.probedRadius||0;
    if(r+1<last)return limits;
    const probe=r+2.4;
    e.probedRadius=probe;
    for(let i=0;i<limits.length;i++){
      if(Number.isFinite(limits[i]))continue;
      const a=TAU*i/limits.length;
      const w=this.point.set(x+probe*cos(a),y,z+probe*sin(a)).applyMatrix4(this.world);
      const floor=this.groundHeight(w.x,w.z,w.y+1);
      // A dropped frame may skip most of the wave. Never use the first
      // unsupported sample itself as the edge of the floor.
      if(!Number.isFinite(floor)||floor<w.y-1.3)limits[i]=(last+probe)*.5;
    }
    return limits;
  }
  // A rolling annulus in world space. The leading edge stays close to the
  // floor, the crest kicks up, and the long inner wake trails behind it.
  shockwave(e,x,y,z,r,phase,gain,height,color){
    if(r<.35||gain<=.01)return;
    const steps=this.detail?96:48;
    if(this.count+6*(steps+1)>this.xyz.count)return;
    const limits=this.waveLimits(e,x,y,z,r);
    const width=Math.min(r*.68,1.42+height*.96+.064*r);
    const wave=(v,u)=>{
      const ripple=sin(9*v+phase)*.4+cos(17*v-phase)*.22+sin(31*v)*.17;
      const spray=noise(Math.round(v/TAU*steps)%steps);
      const crest=.62+.28*ripple+.42*spray;
      const rad=r+width*(u-1+.055*ripple);
      const rise=u===.72 ? height*crest : (u===0 ? .05 : 0);
      let alpha=gain;
      if(limits){
        const f=v/TAU*limits.length,i=Math.floor(f),w=f-i;
        const a=clamp((limits[i%limits.length]-rad)/2.4);
        const b=clamp((limits[(i+1)%limits.length]-rad)/2.4);
        alpha*=a+(b-a)*w;
      }
      this.vertex(x+rad*cos(v),y+rise,z+rad*sin(v),u,2+v+phase,color,alpha);
    };
    for(const [inner,outer] of [[0,.72],[.72,.89],[.89,1]]){
      for(let i=0;i<=steps;i++){
        const v=i*TAU/steps;
        wave(v,inner);wave(v,outer);
        if(i)this.join();
      }
    }
  }
  // A low wash and isolated puffs lifted by its passage. Use the same
  // floor probes for the dust and the motes so neither crosses a ledge.
  pressure(e,x,y,z,r,progress,gain,color,seed=0,upright=false){
    const steps=this.detail?80:40;
    if(!(gain>.005&&r>.25)||this.count+2*(steps+1)>this.xyz.count)return;
    // The paired drum blows travel in front of the head, off the floor.
    const limits=upright?null:this.waveLimits(e,x,y,z,r);
    const fade=(turn,d)=>{
      if(!limits)return 1;
      const f=turn*limits.length,i=Math.floor(f),w=f-i;
      return (1-w)*clamp((limits[i%limits.length]-d)/2.4)+w*clamp((limits[(i+1)%limits.length]-d)/2.4);
    };
    const width=Math.min(r*.77,1.36+.105*r);
    const phase=seed*2.4+.24*progress;
    for(let i=0;i<=steps;i++){
      const turn=i/steps,q=TAU*turn;
      const ripple=.07*sin(9*q+phase)+.09*sin(5*q-phase);
      const a=gain*fade(turn,r);
      for(let j=0;j<=1;j++){
        const d=r+width*(j-1+ripple);
        const py=upright?y+d*sin(q):y+.025*j;
        const pz=upright?z+(1-j)*width*.37:z+d*sin(q);
        this.vertex(x+d*cos(q),py,pz,j,32+q+phase,color,a);
      }
      if(i)this.join();
    }
    const count=this.detail?44:20;
    for(let i=0;i<count;i++){
      const k=i+seed*53,turn=(i+.65*noise(k+3))/count,q=turn*TAU;
      const age=clamp((progress-.24*noise(k))*1.48);
      const d=r-width*(.08+.64*noise(k+9));
      const a=gain*fade(turn,r)*sin(3.14159*age);
      if(a<.016)continue;
      const height=.045+(.11+.47*noise(k+13))*4*age*(1-age);
      const px=x+d*cos(q),pz=upright?z+height:z+d*sin(q);
      const h=y+(upright?d*sin(q):height);
      if(i%3===0)glint(this,px,h,pz,color,.68*a,.49+noise(k+31)*.85,.46,12);
      else glint(this,px,h,pz,i%2?0xffefbf:color,a*(.23+.63*noise(k+76)),.08+.15*noise(k+4),1.34);
    }
  }
  // Each return to minimum radius in AttackWave begins a new pulse. Spread
  // the fast initial expansion across the outward stroke so it stays legible
  // at low frame rates. The contact graph continues to use the unmodified keys.
  hammerPulses(e,t){
    const node=e.names.get('attackwave');
    const v=this.anchor(e,'AttackWave');
    if(!v||!node)return;
    const {keys,dimensions}=node.source;
    for(let i=0;i+2<keys.length;i+=3){
      const start=keys[i][0],end=keys[i+2][0];
      if(t<start || t>(keys[i+3]?.[0]??end))continue;
      if(!e.live&&e.retiredAt<start)return;
      const u=clamp((t-start)/(end-start));
      const scale=keys[i][8]+(keys[i+2][8]-keys[i][8])*(1-(1-u)**1.45);
      const r=dimensions[0]*.08*scale;
      const a=clamp(u*4.6)*clamp((1-u)*2.65);
      this.pressure(e,v.x,v.y+.075,v.z,r,u,a*.89,i%2?0xff974f:0xffc66b,i/3);
      // Each successive stroke rolls up a different section of the dust.
      // Leave gaps between the gusts so the pressure front stays transparent.
      const n=this.detail?13:6;
      for(let j=0;j<n;j++){
        const q=TAU*j/n+i*1.37,d=r*(.73+.16*noise(j+2*i));
        const x=cos(q),z=sin(q);
        const p=new THREE.Vector3(v.x+x*d,v.y+.1,v.z+z*d);
        const k=sin(Math.PI*u)*(.53+.47*cos(3*q+u*4));
        plume(this,p,-x*1.14,.48+.93*noise(i+j),-z*1.14,.75,
          j%2?0xffb142:0xff6a30,k*1.29,q-u*7);
      }
      return;
    }
  }
  hammerSlam(e,t){
    for(const name of ['attackwave01','attackwave02']){
      const node=e.names.get(name),v=this.anchor(e,name);
      if(!node||!v)continue;
      const {keys,dimensions}=node.source;
      const start=keys[0][0];
      if(!e.live&&e.retiredAt<start)continue;
      // Freeze the strike point before the caster drops away from its
      // airborne pose. Both cylinder centres use the same lower anchor.
      if(!e.impactCenter){
        const p=e.impactCenter=v.clone().applyMatrix4(this.world);
        const floor=this.groundHeight?.(p.x,p.z,p.y+1.5);
        if(Number.isFinite(floor)&&floor>p.y-1.5)p.y=floor;
      }
      v.copy(e.impactCenter).applyMatrix4(this.inverse);
      const u=clamp((t-start)/(keys.at(-1)[0]-start));
      const r=dimensions[0]*.08*node.key[8];
      const first=name==='attackwave01';
      const a=clamp(u*24)*(1-u*u);
      this.pressure(e,v.x,v.y+.08,v.z,r,u,a*(first?1:.81),first?0xff9150:0xade5ff,first?3:7);
      if(first){
        glint(this,v.x,v.y+.25,v.z,gold,a*1.25,3.4,.42,12);
        embers(this,v.x,v.y+.14,v.z,gold,u,3.3,26);
        // The afterglow stays down at the impact centre even when the
        // airborne hammer recoils. The two soft pressure bands stay open.
        seal(this,v,Math.min(5.4,r),.41,Math.PI/2,ember,a*.82,100);
        shards(this,v,u,3.84,gold,34);
      }
    }
  }
  // An expanding pressure front with a slower after-ring and travelling plumes.
  blast(x,z,u,r,c){
    if(u<=0||u>=1)return;
    const a=pulse(u),d=r*ease(u*1.18);
    this.glow(x,.85,z,c,a*1.15,d+.75);
    // 爆气: the outer front stays red. Short jets break out from the
    // travelling rim in staggered pairs instead of a wall across the player.
    for(let i=0;i<(this.detail?14:8);i++){
      const q=i*2.4,h=1.45+1.32*noise(i+6),v=(u-.06*noise(i))/.64;
      const p=new THREE.Vector3(x+.67*d*cos(q),.12,z+.67*d*sin(q));
      plume(this,p,.32*d*cos(q),h*(1-v*.46),.32*d*sin(q),.71,
        i%3?red:ember,.96*pulse(v),i+u*12);
    }
    embers(this,x,.56,z,red,u,r*.81,35);
    this.ring(x,.16,z,d,c,1.4*a,u*3,.06,.42);
    this.ring(x,.1+u*.72,z,d*(.68+.3*u),c,a,-u*4,.18,.15);
    for(let i=0;i<(this.detail?11:6);i++){
      const angle=i*2.4+u, height=.4+noise(i)*1.5;
      this.line(c,a,.12,13,(p,s)=>{
        const v=angle+.65*s,rad=d*(.54+s*.55);
        p.set(x+cos(v)*rad,.09+height*s*s*a,z+sin(v)*rad);
      });
    }
    this.flare(x,.22,z,c,a*(1-u),2.5);
    for(let i=0;i<7;i++){
      const angle=TAU*i/7+u*.24;
      this.line(c,a,.115,12,(p,s)=>{
        const v=angle+.16*noise(i+Math.floor(s*10));
        p.set(x+d*s*cos(v),.076,z+d*s*sin(v));
      });
    }
    this.sparks(x,.23,z,u,c,1.3,r*1.16,44);
  }
  // The two original cylinders set the formation's radius and lifetime.
  // Individual blades share the brush batch and face out along the ring.
  swordFormation(e,t){
    const inner=e.names.get('cylinder_11')?.source;
    const outer=e.names.get('cylinder_12')?.source;
    if(!inner||!outer)return;
    const start=inner.keys[0][0],end=outer.keys.at(-1)[0];
    if(t<=start||t>=end||(!e.live&&e.retiredAt<start))return;
    const fade=clamp((end-t)/.55),rise=clamp((t-start)/.63);
    const a=rise*rise*(3-2*rise)*fade*fade*(3-2*fade);
    const phase=(t-start)*1.23,r=inner.dimensions[0]*.08+.19*rise;
    const amber=0xffbe6c,peach=0xff866c;
    this.glow(0,.72,0,peach,.45*a,2.9);
    this.ring(0,.085,0,r-.22,peach,a,-phase,0,.13);
    this.ring(0,.088,0,r+.23,amber,1.19*a,phase,0,.19);
    // Feather sparks follow the sword formation. A second, counter-turning
    // current draws them towards the five floating blades just before firing.
    for(let i=0;i<(this.detail?25:10);i++){
      const u=(noise(i)+t*.79)%1,q=i*2.4-phase-u*1.87;
      const v=clamp((t-1.47)/.54),d=(r+.54+.56*sin(4*u+i))*(1-.79*v*u);
      const h=.18+(1.97+2.65*v)*u,x=d*cos(q),z=d*sin(q);
      const light=a*pulse(u)*(.72+.91*flash(u,.47,.18));
      mote(this,x,h,z,i%3?0xff8041:0xff426b,light,.38+.52*noise(i+7),
        q+u*3.8,.85*sin(i+u*4));
      if(i%3===0)glint(this,x,h,z,amber,.81*light,.74,.46,12);
    }
    const count=12;
    for(let i=0;i<count;i++){
      const angle=i*TAU/count+phase,dx=cos(angle),dz=sin(angle);
      const light=.81+.19*cos(3*angle+t*2);
      const h=(i%2?1.12:1.44)*(.69+.31*rise),y=.12+.052*sin(t*4+i*TAU/3);
      if(this.count+4>this.xyz.count)return;
      // Turn slightly toward the viewer so the edge-on swords stay legible.
      let sx=-dz,sz=dx;
      const viewLength=Math.hypot(this.eye.x,this.eye.z)||1;
      const facing=(sx*this.eye.z-sz*this.eye.x)/viewLength;
      // A continuous tangent bias keeps the guard from flipping at the sides.
      sx=.56*facing*sx+this.eye.z/viewLength;
      sz=.56*facing*sz-this.eye.x/viewLength;
      const w=.396/(Math.hypot(sx,sz)||1);
      for(const v of [0,1])for(const u of [-1,1]){
        const radius=r+.16*v;
        this.vertex(dx*radius+sx*w*u,y+v*h,dz*radius+sz*w*u,u,v-3,
          i%2?peach:amber,a*light);
      }
      this.join();
      this.line(amber,.96*a,.075,4,(p,s)=>{
        const d=r-.35+.66*s;
        p.set(d*dx,.104,d*dz);
      });
      // A travelling ignition runs up the twelve physical sword glyphs.
      const lit=.5+.5*cos(angle*3-10*t);
      this.flare(dx*(r+.16),y+h,dz*(r+.16),amber,a*lit*.94,.48);
      if(this.detail){
        this.flare(dx*r,y+h*.29,dz*r,amber,.38*a*light,.34);
        this.line(peach,.68*a,.062,12,(p,s)=>{
          const v=angle-s*.43;
          p.set(r*cos(v),y+.22*h-.13*s,r*sin(v));
        });
      }
    }
  }
  // Project the same oriented volume used for contact onto the caster's
  // right and forward axes, including scale and rotation inherited from EF.
  waveBounds(e,node){
    const matrix=attackMatrix(e,node);
    const bounds=nativeEffectBounds(node.source);
    if(!matrix||!bounds)return null;
    const local=this.socket.multiplyMatrices(this.inverse,matrix);
    const {center,half}=bounds;
    center.applyMatrix4(local);
    const m=local.elements;
    const span=axis=>Math.abs(m[axis])*half.x+Math.abs(m[axis+4])*half.y+Math.abs(m[axis+8])*half.z;
    const depth=span(2);
    return {center,depth,width:span(0),front:center.z+depth};
  }
  // 血残气丧 has two independent PLANE contacts. The EF tracks outlive
  // their POS attack frames, so neither clock alone defines a live blade.
  twinSwordWave(e,t){
    if(!e.live||!Number.isFinite(e.waveFrame))return;
    for(let i=0;i<2;i++){
      const hit=e.brushPose.attacks[i],node=e.names.get('attackwave0'+(i+1));
      if(!hit?.bones.includes('effect')||!node)continue;
      const keys=node.source.keys;
      if(t<keys[0][0]||t>keys.at(-1)[0]||e.waveFrame<hit.start||e.waveFrame>hit.end+1)continue;
      const bounds=this.waveBounds(e,node);
      if(!bounds)continue;
      const {center,depth,width,front}=bounds;
      const color=i?0x06baff:0xff3212,light=i?0x8bfffe:0xffbc43;
      const u=clamp((e.waveFrame-hit.start)/(hit.end+1-hit.start));
      const gain=.95+.22*sin(Math.PI*u);
      const tilt=(i?1:-1)*width*.31;
      const thickness=Math.min(.74,Math.max(.25,depth*.78));
      // The bright apex touches the forward support plane. Both tips
      // reach the lateral limits. Fine traces trail inside that envelope.
      const point=(p,q,lag)=>p.set(center.x+width*q,center.y+tilt*q+(i?1:-1)*.22*q*q,
        front-depth*(1.12*q*q+lag*(1-.52*q*q)));
      this.line(color,1.34*gain,thickness,48,(p,s)=>point(p,2*s-1,0));
      this.line(light,.99*gain,thickness*.21,48,(p,s)=>point(p,2*s-1,.086));
      // A hot ribbon on the first plane and a breaking cold crest on
      // the second. Both remain behind the measured leading edge.
      this.line(color,.83*gain,thickness*1.78,44,(p,s)=>point(p,2*s-1,.39),i?92:96);
      for(let j=0;j<(this.detail?19:8);j++){
        const v=(u+noise(j+31))%1,q=(noise(j+6)*2-1)*.84;
        const p=point(this.focus,q,.36);
        const lag=v*Math.min(3.1,front*.76);
        mote(this,p.x,p.y+.55*(.5-v),p.z-lag-.5,j%3?color:light,pulse(v)*.88,
          .18+.27*noise(j+13),q+(i?-1:1)*u,.6+q,i?88:84);
      }
      // A trailing fan gives the wave depth from either side. The bright
      // edge remains on the real plane and nothing leads the damaging tip.
      const wake=Math.min(4.6,Math.max(0,front-.25));
      for(let k=1;k<=3;k++){
        const lag=k/3;
        this.line(k===1?light:color,gain*(.51-.38*lag),thickness*(1-.22*lag),30,(p,s)=>{
          const q=(2*s-1)*(1-.16*lag);
          point(p,q,0);
          p.z-=wake*lag*(.52+.48*q*q);
          p.y+=(i?-1:1)*lag*(.22-.33*q);
        });
      }
      for(const sign of [-1,1]){
        this.line(light,.78*gain,.105,18,(p,s)=>{
          point(p,sign*(.89-.48*s*s),0);
          p.z-=wake*s;
          p.y+=sign*.19*sin(s*Math.PI);
        });
      }
      if(this.detail){
        for(let k=0;k<14;k++){
          const q=noise(k+19)*1.88-.94;
          const lag=.48+noise(k+4)*1.08;
          this.line(k%3?color:light,.88*gain,thickness*.13,8,(p,s)=>
            point(p,q*(1-.13*s),.08+s*lag));
        }
      }
      this.glow(center.x,center.y,front,color,.81*gain,Math.min(3.1,width));
      this.flare(center.x,center.y,front,light,.84*gain,thickness*2.12);
    }
  }
  // 凤凰雏: three silk crescents follow the attack volumes. Keep the
  // centre clear so the footwork reads against the rising, wider arcs.
  phoenixDance(e,t){
    if(!e.live)return;
    const spin=t-.07;
    if(spin>0&&spin<1)this.ring(0,.11,0,.74+.51*spin,0xffac86,.39*sin(Math.PI*spin),-spin*7,.08,.14);
    for(let i=0;i<3;i++){
      const node=e.names.get('attackslash0'+(i+1));
      if(!node)continue;
      const keys=node.source.keys,start=keys[0][0],end=keys.at(-1)[0];
      if(t<start||t>=end)continue;
      const matrix=effectNodeMatrix(e,node);
      if(!matrix)continue;
      const local=this.socket.multiplyMatrices(this.inverse,matrix);
      const u=(t-start)/(end-start),a=Math.sqrt(sin(u*Math.PI));
      const radius=node.source.dimensions[0];
      const edge=(p,s,r)=>{
        const angle=(i%2?-1:1)*((s-.5)*3.7+(u-.5)*2.4)-i*1.26;
        const v=p.set(radius*r*cos(angle),radius*r*sin(angle),0).applyMatrix4(local);
        v.y+=.13*sin(s*4+u*3);
        return v;
      };
      const color=[0xff653f,0xf33972,0xff9d36][i];
      this.line(color,.88*a,.43,40,(p,s)=>edge(p,s,.94));
      this.line(0xffdda5,.98*a,.113,40,(p,s)=>edge(p,s,1));
      // Only ornament the outer edge: no central flash over the footwork.
      for(let j=0;j<(this.detail?8:4);j++){
        const v=(noise(j+7)+u)%1;
        const vtx=edge(this.focus,(j+.5)/(this.detail?8:4),1.03+.13*v);
        mote(this,vtx.x,vtx.y+v*.44,vtx.z,color,a*pulse(v)*.91,
          .19+.27*noise(j+15),j+2.82*u,sin(j+2*u));
      }
      // Fold the inner edge out of the plane so the crescent remains
      // readable when seen from a rival's low, nearly edge-on camera.
      this.line(color,.49*a,.28,32,(p,s)=>{
        edge(p,s,.83);
        p.y+=(i===1?-1:1)*.29*sin(Math.PI*s);
      });
      if(this.detail){
        this.line(color,.45*a,.056,36,(p,s)=>edge(p,s,.78+.12*s));
        for(let j=0;j<6;j++)this.line(0xffbe94,.68*a,.042,5,(p,s)=>
          edge(p,.1+j*.132+.079*s,1.05+.19*noise(j+5*i)+.12*u));
      }
    }
  }
  snowSword(e,t){
    if(!e.live)return;
    const f=t*30, frost=0x87cbff,white=0xe2f7ff;
    // Fine edge and broad translucent wash follow the same moving cut.
    const silk=(a,w,path)=>{
      this.line(frost,.49*a,w,38,path);
      this.line(white,.91*a,w*.19,38,path);
    };
    // Draw the opening glint at the real grip.
    if(f<20){
      const m=e.actor.character.getVisualAttachmentMatrix?.('d_wpnR',this.socket);
      const p=m?this.focus.setFromMatrixPosition(m).applyMatrix4(this.inverse):this.focus.set(-.65,1.5,.5);
      const u=f/20,a=sin(Math.PI*u);
      this.flare(p.x,p.y,p.z,white,a*.92,.96);
      this.line(white,a,.048,12,(v,s)=>v.set(p.x+3.5*(s-.5),p.y,p.z));
      this.sparks(p.x,p.y,p.z,u,frost,.55,1.4,18);
    }
    // Frost condenses in the wind-up. The shattered flakes stay on the
    // travel path while the fighter returns, and fully melt before recovery.
    if(f<SNOW_FADE_FRAME){
      const u=f/SNOW_FADE_FRAME;
      const travel=snowTravel(f);
      const n=this.detail?39:16;
      for(let i=0;i<n;i++){
        const v=(u*1.94+noise(i+24))%1,q=i*2.4+v*1.72;
        const r=(.69+noise(i+31))*(f<19?1.32:2.45);
        const z=f<19?r*sin(q):noise(i+12)*7.6-travel;
        const a=pulse(v)*clamp(f/8)*clamp((SNOW_FADE_FRAME-f)/12);
        mote(this,r*cos(q),.16+3.66*(1-v),z,i%3?frost:white,a*1.17,
          .16+.29*noise(i+36),q+v*4,.7*sin(q),88);
      }
      const breakUp=(f-47)/23;
      if(breakUp>0)shards(this,new THREE.Vector3(0,.24,5.2),breakUp,5.1,frost,49);
    }
    // Flash step, with a tapering trace back toward the take-off point.
    if(f>=19&&f<35){
      const u=(f-19)/16,a=pulse(u),d=snowTravel(f);
      this.flare(0,1.42,0,white,.7*a,1.94);
      this.pool(0,.075,-d,2.7,frost,.54*a);
      for(const side of [-1,1]){
        silk(a*.64,.42,(p,s)=>{
          const phi=s*3.61+u*3.6;
          p.set(side*sin(phi)*(.4+s),.14+3.9*s,cos(phi)-d*(1-s));
        });
      }
      this.glow(0,.46,0,frost,a,2.85);
      for(let i=0;i<(this.detail?13:6);i++){
        const angle=i*2.4+u*4;
        this.line(i%3?frost:white,a*(.43+.42*noise(i)),.08+.18*noise(i+7),18,(p,s)=>{
          const r=(.4+noise(i+14))*(1-.55*s);
          p.set(r*cos(angle+s*1.4),1.37+r*sin(angle+s*1.4),.63-s*(d+.91));
        });
      }
      this.sparks(0,.44,-d,u,white,.87,2.4);
    }
    // Returning stroke sweeps up into a vertical hoop, then breaks open.
    if(f>=30&&f<46){
      const u=(f-30)/16,a=sin(Math.PI*u)**.6;
      for(let i=0;i<2;i++)silk(a*(i?.58:1),.58,(p,s)=>{
        const v=2.1+u*6.3-s*(1.16+u*3.36)+i*2.87;
        const r=1.78+.84*sin(u*Math.PI)+.17*i+.41*s;
        p.set(cos(v)*r+.6*(1-u),2.1+sin(v)*r,.65+1.17*cos(v)+s*2.8);
      });
      this.ring(0,.1,1,1.1+1.9*u,frost,.54*a,u*4,.19,.21);
      this.sparks(0,.27,1.2,u,white,.65,3.4);
    }
    // Crossed domes crest on frames 49–52, then shatter into snow.
    if(f>=46&&f<66){
      const u=(f-46)/20,a=clamp((f-46)/3)*clamp((57-f)/5);
      const z=this.anchor(e,'AttackSnow')?.z??5.2;
      this.pool(0,.08,z,6.5,frost,.32*pulse(u));
      this.glow(0,.84,z,white,.78*a,5.2);
      this.ring(0,.12,z,2.6+2.35*ease(u*2),white,.76*pulse(u),u*4,0,.22);
      if(a>0)for(let i=0;i<(this.detail?6:4);i++){
        // Tilt each sweep about its own chord. The crests pass one
        // another rather than all converging on a single bright pole.
        const side=i%2?1:-1,phi=side*(.38+.39*Math.floor(i/2))+.54*u;
        const radius=4.95-.17*i;
        const tilt=[.94,.82,-.48,-.59,.72,-.93][i];
        const delay=.39*i,head=clamp((f-46-delay)/3.8),tail=clamp((f-50-delay)/6);
        const arc=(p,s,offset)=>{
          const v=Math.PI*(tail+(head-tail)*s);
          const rise=sin(v),lateral=side*cos(v)*radius;
          const twist=rise*radius*sin(tilt)+offset+.38*sin(2*v+i)*rise;
          p.set(lateral*cos(phi)-twist*sin(phi),.16+rise*(radius*cos(tilt)+.72+.54*offset),
            z+lateral*sin(phi)+twist*cos(phi));
        };
        silk(a,.88,(p,s)=>arc(p,s,0));
        if(this.detail)for(let j=1;j<=4;j++)
          this.line(white,.41*a,.04+.043*noise(i+j),32,(p,s)=>arc(p,s,.089*j+.12*sin(8*s+i+j)));
      }
      this.sparks(0,1.4,z,u,white,.95,5.1,50);
    }
    if(f>=54&&f<SNOW_FADE_FRAME){
      const u=(f-54)/(SNOW_FADE_FRAME-54);
      this.glow(0,.44,0,0xff244b,.64*pulse(u),2.1);
      this.sparks(0,.32,0,u,0xff657b,.47,1.1,12);
    }
  }
  phoenixWave(e,t,camera,casters){
    const box=e.names.get('attackwavebox');
    if(!box)return;
    const keys=box.source.keys,start=keys[0][0],end=keys.at(-1)[0];
    if(t>end+.15||(!e.live&&e.retiredAt<start))return;
    const bounds=this.waveBounds(e,box);
    if(!bounds)return;
    const {center,depth,width,front}=bounds;
    const a=clamp(.42+(t-start)*24)*clamp(1-(t-end)/.15);
    const progress=clamp((t-start)/(end-start));
    const height=center.y-.61;
    if(e.live)this.phoenix.add(e,this.world,camera,this.gain,casters,{front,height,start,end});
    if(t<start)return;
    for(let i=0;i<2;i++){
      const sign=i?-1:1,c=i?0xff785b:0xffb74f;
      // Preserve the near sweep of each attack plane as the tail of its
      // own crescent. The two bright centres share the box's leading edge.
      const node=e.names.get('attackwave0'+(i+1));
      const plane=node&&effectNodeMatrix(e,node);
      const rear=plane?this.focus.setFromMatrixPosition(plane).applyMatrix4(this.inverse).z:front-depth;
      const reach=Math.max(0,front-rear);
      const tilt=sign*(1.38+1.54*progress);
      for(let j=0;j<(this.detail?4:2);j++){
        const offset=[0,.32,.86,1.49][j];
        this.line(j===1?0xffefc2:c,a*[1.35,1.04,.71,.46][j],[.78,.17,.38,.1][j],48,(p,s)=>{
          const q=2*s-1;
          p.set(center.x+q*width,height+q*tilt+.09*j,
            front-q*q*reach*.32-offset*(1-q*q));
        });
      }
      // Streamers bow back along the two cuts and break into loose feathers.
      this.line(c,.78*a,1.22,48,(p,s)=>{
        const q=s*2-1;
        p.set(center.x+q*width,height+q*tilt,front-q*q*reach*.32-.62);
      },96);
      for(let k=0;k<(this.detail?18:7);k++){
        const v=(progress*1.9+noise(k+i*24))%1,q=noise(k+13+i*19)*1.82-.91;
        mote(this,center.x+width*q*(1-.26*v),height+q*tilt+.64*v*sin(k),
          front-.7-reach*(.32*q*q+v*.54),k%4?c:gold,a*pulse(v)*1.27,
          .31+.53*noise(k+7),sign*(.34+v*2.6),1.16*sin(q*4+v));
      }
      // Breaking streaks follow each blade back toward the moving plane.
      // Stagger the fragments so they never form a solid wall across the view.
      const trails=this.detail?19:8;
      for(let k=0;k<trails;k++){
        const seed=i*trails+k, q=noise(seed+21)*2-1;
        const travel=(progress*2+noise(seed+47))%1;
        const fade=a*(1-travel)*(.44+.68*noise(seed));
        this.line(c,fade,.075+.11*noise(seed+6),8,(p,s)=>{
          const f=travel+(.12+.33*noise(seed+8))*s*(1-travel);
          const d=reach*(.32*q*q+f*(1-.32*q*q));
          p.set(center.x+width*q*(1-.58*f),height+q*tilt*(1-f)+.29*sin(4*f+seed),front-d);
        });
      }
      if(plane&&t<=node.source.keys.at(-1)[0]){
        const v=this.focus;
        this.line(c,a*.59*(1-progress),.32,28,(p,s)=>{
          const q=2*s-1;
          p.set(v.x+q*width*.68,v.y+q*tilt*.73,rear-.92*q*q);
        });
      }
    }
    this.glow(center.x,height,front,ember,a,3.2);
    this.flare(center.x,height,front,gold,a,2.36);
    this.sparks(0,1.25,1,t*1.65,gold,1,2.8);
  }
  // Only free motes trace the field in the air. Their paths taper
  // towards the hammer and separate again just before the drop.
  updraft(clock,r,a){
    if(!(a>.005))return;
    for(let i=0;i<(this.detail?37:16);i++){
      const u=(noise(i+71)+clock*(.57+.4*noise(i+36)))%1;
      const q=i*2.4+u*1.83+clock*.65;
      const d=r*(.68+.25*noise(i+9))*(1-.48*u*u);
      const x=d*cos(q),y=.08+u*r*(.85+.6*noise(i+17)),z=d*sin(q);
      const k=a*sin(Math.PI*u)*(.54+.42*sin(13*clock+i));
      glint(this,x,y,z,i%4?0xffcf82:0x97ebff,k,.08+.17*noise(i+12),1.72);
      if(i%5===0)glint(this,x,y,z,i%2?gold:0x84ceff,k*.77,.69,1.56,12);
    }
  }
  charge(t,c){
    const a=pulse(t);
    if(!a)return;
    this.glow(0,1,.48,c,a*.65);
    for(let i=0;i<6;i++)this.line(c,a*.91,.12,19,(p,s)=>{
      const v=i*TAU/6+3*t+2*s,d=(1-s)*(2.2-t);
      p.set(cos(v)*d,.1+1.46*s,sin(v)*d+.55);
    });
  }
  // Slice the measured tip track by attack window. A late render may see
  // several strokes together, but no line connects two separate cuts.
  swordCut(e,u,start,life,c,path=e.tipPath){
    const a=pulse(u), autumn=e.brushPose.id===276;
    const points=this.sweep;
    points.length=0;
    for(const sample of path){
      if(sample.time<start-(e.footPaths ? .12 : .036)||sample.time>start+life*.58)continue;
      if(!points.length||points.at(-1).distanceToSquared(sample.point)>.018)points.push(sample.point);
    }
    const n=points.length;
    if(n<3)return false;
    // Quadratic B-spline across measured samples. The original poses advance
    // in discrete frames and straight joins would make a polygon at speed.
    // Reflect the leading tip, then leave a tapered silk wash along the
    // sampled edge. Kicks use their own heel paths, never the held blade.
    const tip=this.focus.copy(points[n-1]).applyMatrix4(this.inverse);
    reflection(this,tip,c,u,e.footPaths ? .84 : 1.02);
    for(let j=0;j<2;j++){
      const offset=.077*j+.096*u;
      this.line(j===1?0xffed9b:c,a*(j===0?1.14:.73),j===0 ? .59 : .072,Math.min(52,n*4),(p,s)=>{
        const at=s*n, k=Math.min(n-1,Math.floor(at)),f=at-k;
        const left=.5*(1-f)**2,right=.5*f*f;
        p.copy(points[k]).multiplyScalar(1-left-right)
          .addScaledVector(points[Math.max(k-1,0)],left)
          .addScaledVector(points[Math.min(k+1,n-1)],right).applyMatrix4(this.inverse);
        p.set(p.x*(1+offset),p.y+offset*(autumn?1:-1),p.z*(1+offset));
      },j?0:(autumn||c===gold||c===0xff8054?96:92));
    }
    return true;
  }
  leaves(u,seed,c,autumn){
    const count=this.detail?19:8;
    for(let k=0;k<count;k++){
      const m=k+seed*13, age=u-.18*noise(m+7);
      if(age<0||age>=1)continue;
      const angle=k*2.4+seed+age*2.8;
      const reach=.6+noise(m)*1.55, height=.62+noise(31+m)*1.49;
      this.line(k%3?c:0xffdf72,1.42*pulse(age),.103+.084*noise(m+4),6,(p,s)=>{
        const v=age+.127*s,theta=angle+.28*s,r=.84+reach*v;
        p.set(r*cos(theta),.43+height*v+.58*sin(v*Math.PI)+.069*sin(s*Math.PI),
          (autumn?1.65:0)+r*sin(theta)*(autumn ? .48:1));
      });
    }
  }
  swordArt(e,t){
    const id=e.brushPose.id;
    // Light gathers at the hand before the first thrust.
    if(e.live&&(id===275||id===277)&&!e.brushHits.length){
      const c=id===275?gold:ice;
      this.charge((t-(id===275?0:.35))/(id===275 ? .45:.57),c);
    }
    const life=swordArts.get(id);
    const tip=e.tipPath.at(-1)?.point;
    if(tip&&e.live&&!e.brushHits.length){
      const delay=(e.brushPose.attacks[0].start-e.brushPose.start)/30;
      const v=this.focus.copy(tip).applyMatrix4(this.inverse);
      reflection(this,v,id===275||id===276?gold:id===277?ice:jade,t/delay,1.38);
    }
    if(id===277&&e.brushHits[0]!=null){
      // The rain continues between thrusts, while individual needles fire
      // only when their own attack window is crossed.
      const rain=pulse((t-e.brushHits[0])/1.75);
      for(let j=0;j<(this.detail?36:16);j++){
        const v=(t*2.6+noise(j*13))%1;
        const x=noise(j+41)*4.2-2.1,h=4.1-v*4.35;
        this.line(0x75cfff,rain*pulse(v)*1.18,.063,3,(p,s)=>
          p.set(x-.08*s,h-.78*s,.31+noise(j+8)*3.15+.44*s));
      }
    }
    e.brushHits.forEach((when,i)=>{
      const u=(t-when)/life,a=pulse(u);
      if(!a)return;
      if(id===267||id===268){
        // 残泉回春 → 风残草尽. Two spring cuts feed the airborne whirl.
        const spin=id===268,c=spin?0x58ff8a:jade;
        this.swordCut(e,u,when,life,c);
        if(spin){
          for(let j=0;j<3;j++){
            const base=j*TAU/3+u*5;
            this.line(j===0?gold:jade,a,j===0 ? .093:.34,36,(p,s)=>{
              const theta=base+s*3.58,r=1.15+u*1.22+s*.38;
              p.set(cos(theta)*r,.14+1.84*s+.41*sin(theta),sin(theta)*r);
            });
          }
          this.leaves(u,i,c,false);
        }else{
          this.ring(0,.15,0,.68+1.14*ease(u),c,a*.76,t*4,.09);
          this.sparks(0,.18,0,u,c,.9,1.88,15);
        }
        const n=this.detail?13:6;
        for(let k=0;k<n;k++){
          const q=k*2.4+u*3.17,d=(spin?2.1:1.53)*ease(u*2)*(.53+.58*noise(k));
          mote(this,d*cos(q),.13+u*(spin?2.31:1.12)*noise(k+7),d*sin(q),
            k%4?c:gold,a,.13+.19*noise(k+19),q+u*2,1.3*sin(q));
        }
        this.glow(0,1,0,c,a*.67,2.45);
      }else if(id===275){
        // 忌夏日. Sun disk at the point of the extended blade.
        const z=1.42+1.84*ease(u*2),y=1.84;
        seal(this,new THREE.Vector3(0,y,z),1.53*ease(u*4),u*2.16,.22,ember,a*.86,80);
        this.glow(0,y,z,ember,a,2.32);
        for(let k=0;k<12;k++){
          const theta=k*TAU/12+.68*u;
          this.line(k%2?gold:ember,a,.083,7,(p,s)=>{
            const r=.32+(.55+.31*noise(k))*s+.47*u;
            p.set(r*cos(theta),y+r*sin(theta),z-.45*s);
          });
        }
        this.flare(0,y,z,gold,a*1.28,1.21);
        this.line(gold,a*1.35,.36,12,(p,s)=>p.set(.11,y-.21*s,z+.61-s*2.32));
        for(let j=0;j<3;j++){
          this.line(j===1?gold:ember,a*1.14,j===1 ? .12:.26,26,(p,s)=>{
            const theta=j*TAU/3+u*4+s*2.81,r=(.42+.52*u)*(.78+.3*s);
            p.set(cos(theta)*r,y+sin(theta)*r,z-.47+.53*s);
          });
        }
        this.sparks(.1,y,z,u,gold,1,1.51,22);
      }else if(id===276){
        // 忌秋风. Six alternating rising strokes, amber and russet.
        const sign=i%2?-1:1;
        this.swordCut(e,u,when,life,ember);
        this.line(gold,a,.189,24,(p,s)=>{
          const q=s*2-1;
          p.set(sign*1.72*q,1.95+q*1.17+u*.43,2.35-1.47*q*q+.36*u);
        });
        this.leaves(u,i,ember,true);
        for(let k=0;k<5;k++)mote(this,sign*(k*.56-1.12),.89+k*.46+.75*u,1.96+sin(k),
          k%2?ember:gold,a,.35,sign*(.74+u*2.55),k+u);
        this.glow(.47*sign,1.4,1.64,ember,.45*a);
      }else{
        // 忌冬雨. Each actual thrust launches a short burst of ice needles.
        const y=[2,2.08,1.94,1.46,1.7][i]??1.8, z=1.66+1.56*ease(u*2);
        mote(this,.12,y,z,ice,a,1.06*ease(u*3),i+u*.93,.16,88);
        this.flare(.12,y,z,ice,a,1.02);
        this.glow(.12,y,z,ice,.67*a,2);
        this.sparks(.12,y,z,u,ice,.94,1.09,12);
        const count=this.detail?8:5;
        for(let j=0;j<count;j++){
          const theta=j*2.4+i, reach=j ? .52+noise(i*9+j)*.64:0;
          const x=.12+reach*cos(theta),dy=reach*sin(theta);
          this.line(j%2?0xbdfaff:ice,a*(j ? .95:1.55),j ? .12:.37,9,(p,s)=>{
            const r=.43+.58*s;
            p.set(x*r,y+dy*r+.5*(1-s)-u*.4,z-2.13+s*3.04-.65*reach);
          });
        }
      }
    });
  }
  swordBasic(e,t){
    const id=e.brushPose.id;
    if(id===340||id===341){
      if(e.landedAt==null)return;
      const u=(t-e.landedAt)/.24,sign=id===340?1:-1;
      if(u>=1)return;
      this.ring(0,.08,0,.28+.64*ease(u),id===340?ice:jade,.66*pulse(u),sign*u*2,.036,.13);
      return;
    }
    if(id===265||id===342){
      // Fold the air cut into a point, then release one ripple on landing.
      const falling=id===342, u=falling ? (e.landedAt==null ? 0 : (t-e.landedAt)/.38) : clamp(t/.26);
      const a=falling?clamp(1-3*u):sin(u*1.57);
      if(a>0)for(const side of [-1,1])this.line(ice,.83*a,.15,23,(p,s)=>{
        const v=falling?s:s*u;
        p.set(side*(1-v)*(.13+.53*sin(v*Math.PI)),2.53-2.46*v,.36+.37*v);
      });
      if(falling&&u>0&&u<1){
        shards(this,new THREE.Vector3(0,.15,.73),u,1.94,ice,19);
        this.ring(0,.1,.73,1.52*ease(u),jade,.95*pulse(u),2*u,.04,.21);
        this.sparks(0,.13,.73,u,ice,.73,1.2,12);
      }
      return;
    }
    e.brushHits.forEach((when,i)=>{
      const life=id===274 ? .26 : .32,u=(t-when)/life,a=pulse(u);
      if(!a)return;
      if(id===271){
        const z=1.55+1.08*ease(u);
        this.line(ice,a,.22,11,(p,s)=>p.set(0,1.18+.12*s,z-1.34+1.34*s));
        for(const sign of [-1,1])this.line(jade,.78*a,.076,17,(p,s)=>{
          const r=.26*(1-s),angle=s*5+u*4;
          p.set(sign*r*cos(angle),1.3+sign*r*sin(angle),z-1.47*(1-s));
        });
        const point=new THREE.Vector3(0,1.3,z);
        shards(this,point,u,1.03,ice,16);
        seal(this,point,.85*ease(u*4),-5*u,.22,jade,a*.88,76);
        reflection(this,point,ice,u,1.04);
        return;
      }
      const c=i?ice:swordCuts.get(id);
      // Measured tip path stays fixed in world space as the player steps
      // forward. A short arc covers missing sockets and sparse network poses.
      if(this.swordCut(e,u,when,life,c,e.footPaths?.[i]))return;
      const sign=(id+i)%2?1:-1;
      for(let j=0;j<(this.detail?2:1);j++)this.line(j?0xffedbc:c,a,j ? .056 : .25,22,(p,s)=>{
        const theta=sign*(2.65*s-1.52+.57*u),r=1.67+.16*s-.12*j;
        p.set(sin(theta)*r,1.33+sign*(.55-s)+.13*u,cos(theta)*r);
      });
    });
  }
  paint(e,t,camera,casters){
    if(e.forgeLight&&paintForge(this,e,t))return;
    if(e.shortLight)return paintShort(this,e,t);
    if(e.bladeLight)return paintBlade(this,e,t);
    if(e.spearLight)return paintSpear(this,e,t);
    if(e.rangedLight)return paintRanged(this,e,t);
    if(e.stanceLight)return paintStance(this,e,t);
    if(swordBasics.has(e.brushPose.id))return this.swordBasic(e,t);
    if(swordArts.has(e.brushPose.id))return this.swordArt(e,t);
    // POS links each own an independent EF clock. A retired wind-up can
    // finish fading, but may never fire a new impact after interruption.
    const fired=start=>e.live||e.retiredAt>=start;
    const id=e.brushPose.id;
    switch(id){
      case 367: // 爆气
        this.blast(0,0,t/RAGE_BURST.effectTime,RAGE_BURST.radius,red);
        break;
      case 368: this.swordFormation(e,t);break;
      case 369: this.phoenixWave(e,t,camera,casters);break;
      case SNOW_POSE: this.snowSword(e,t);break;
      case 560: this.twinSwordWave(e,t);break;
      case 561: this.phoenixDance(e,t);break;
      case 325: // 俯爆压头灯
        this.hammerPulses(e,t);
        if(t>1.8&&fired(1.8))this.updraft(t,2.4+1.2*clamp((t-3.04)/2.26),clamp((t-1.8)*3)*.86);
        break;
      case 326:
        if(t<1.1)this.updraft(t+5.3,3.6,.86*clamp((1.1-t)*3));
        this.hammerSlam(e,t);
        break;
      case 327: // Air rushes past the descending wielder.
        this.updraft(t+6.4,1.55,pulse(t/.63));
        break;
      case 328:
        if(t<.83)this.pressure(e,0,.08,0,8.8*(1-(1-t/.83)**2),t/.83,pulse(t/.83),gold,5);
        this.glow(0,.53,0,ember,.84*pulse(t/.44),3.2);
        embers(this,0,.14,0,gold,t/1.46,3.75,29);
        break;
      case 567: { // 金钟罩 rises from a scattering of gold dust.
        const a=pulse(t/1.13);
        this.updraft(t,2.08*ease(t*3.6),a);
        this.glow(0,.84,0,gold,.4*a,2.24);
        break;
      }
      case 566: // 焚雷震八方
        for(let i=0;i<3;i++){
          const name='attackball0'+(i+1),ball=e.names.get(name);
          const center=this.anchor(e,name);
          if(!ball||!center)continue;
          const keys=ball.source.keys,start=keys[0][0];
          if(!fired(start))continue;
          const u=(t-start)/(keys.at(-1)[0]-start);
          const radius=ball.source.dimensions[0]*.08*ball.key[8];
          this.pressure(e,center.x,.09,center.z,radius,u,.88*pulse(u),i===1?0xffcf82:0xff8847,i);
        }
        break;
    }
  }
}
