import { FramePacer, LOBBY_FPS } from './frame-pacing.js';

// All coordinates use the cover painting's 1536 × 864 space, including on portrait screens.
const art = document.querySelector('.moon-art');
const canvas = document.querySelector('.moon-wind');
const ctx = canvas.getContext('2d');
const {sin, cos, PI} = Math;

function glow(x, y, rx, ry, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(rx, ry);
  const light = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  light.addColorStop(0, color);
  // Fade the same RGB to zero alpha. Transparent black leaves a dark ring on paper.
  light.addColorStop(1, color.slice(0,7)+'00');
  ctx.fillStyle = light;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

// Cover the painted tails at eye level, leaving the fringe and the moon intact.
function skyUnderSilk() {
  const patch = document.createElement('canvas');
  patch.width = 326;
  patch.height = 190;
  const paper = patch.getContext('2d');
  paper.translate(-1210,-192);
  const sky = new Path2D('M1210 269 Q1250 284 1306 236 Q1346 215 1404 228 Q1440 239 1440 270 Q1470 277 1538 244 V353 L1490 365 L1466 322 L1405 280 Q1340 254 1307 270 Q1250 301 1212 275Z');
  const wash = paper.createRadialGradient(1069,305,291,1069,305,422);
  wash.addColorStop(0, '#e6e3df');
  wash.addColorStop(.026, '#c1bdb9');
  wash.addColorStop(.38, '#d7d3d0');
  wash.addColorStop(1, '#e6e2de');
  paper.lineJoin = 'round';
  paper.fillStyle = paper.strokeStyle = wash;
  paper.fill(sky);
  // Feather the wash without touching the face or the wings.
  paper.clip(new Path2D('M1212 270L1240 192H1536V382H1420L1390 286H1238L1212 275Z'));
  for (let i=1; i<=14; i++) {
    paper.lineWidth = i*2;
    paper.globalAlpha = .22*(1-i/15);
    paper.stroke(sky);
  }
  // Pick up the ink grain from the cloud just above the moving silk.
  paper.globalCompositeOperation = 'source-atop';
  paper.globalAlpha = .23;
  paper.drawImage(art,1362,36,174,190,1362,192,174,190);
  return patch;
}
// Pivot only the loose ends of the painted locks. The windows finish in solid
// ink or empty moonlight, clear of the faces, collars and hair ties.
const looseLocks = [
  [949,117, .056, 0,   new Path2D('M935 96H1018V129L977 125L946 121Z')],
  [992,160, .067, .65, new Path2D('M992 144H1042V194L1002 192L987 173Z')],
  [871,184, .038, 1.4, new Path2D('M850 174L881 178L890 224L889 239H850Z')],
  [1101,240,.072, .9,  new Path2D('M1063 222H1104L1101 247L1085 259H1063Z')],
  [1088,305,.048, 1.8, new Path2D('M1072 304L1103 301L1101 324L1094 372H1074L1069 336Z')],
  [1220,226,.051, 2.6, new Path2D('M1209 219L1242 212V267L1211 265Z')]
];
let hairInk, sky;
function hair(t,wind) {
  if (!hairInk) {
    hairInk = document.createElement('canvas');
    hairInk.width = 416;
    hairInk.height = 300;
    const ink = hairInk.getContext('2d');
    ink.filter = getComputedStyle(art).filter;
    ink.drawImage(art,838,86,416,300,0,0,416,300);
  }
  for (const [x,y,swing,lag,region] of looseLocks) {
    const angle = swing*wind*(sin(2.34*t-lag)+.26*sin(3.7*t-2*lag));
    ctx.save();
    ctx.clip(region);
    ctx.translate(x,y);
    ctx.rotate(angle);
    ctx.drawImage(hairInk,838-x,86-y);
    ctx.restore();
  }
}

const hairTies = new Path2D('M1178 184Q1182 185 1184 190M1114 212Q1128 210 1133 191');
// The far ribbon is behind the head. Its tail and loose fibre are visible
// only through the moonlit gap between the jaw, collar and shoulder.
const collarGap = new Path2D('M1171 307L1176 298Q1187 304 1193 305H1230V366H1220L1206 354Q1199 337 1181 329Q1179 326 1183 315Z');
function ribbons(t,wind) {
  ctx.drawImage(sky ??= skyUnderSilk(),1210,192);
  const short = wind*(sin(2.26*t+.34*sin(.8*t))+.22*sin(4.1*t));
  const curl = wind*(sin(2.26*t-.95)+.4*sin(3.33*t+.8));
  const long = wind*(sin(1.68*t-.6)+.29*sin(2.84*t));
  const tail = wind*(sin(1.68*t-1.8)+.38*sin(3.47*t-.9));
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const band = points => {
    silk(points,'#373432de','#1e1c1c94','#e5d0ae84');
    ctx.strokeStyle = '#332c2791';
    ctx.lineWidth = .8;
  };
  ctx.save();
  ctx.clip(collarGap);
  band([[1185,193,1.2],[1162,260,2.5],[1163,305,2],
    [1187+2*short,317,1.5],[1189+3*short,328,2.6],
    [1203+4*curl,333,1.8],[1208+5*curl,342-2*short,.1]]);
  ctx.beginPath();
  ctx.moveTo(1188+2.5*short,322.5);
  ctx.quadraticCurveTo(1188+3*short,332,1204+4*curl,339-2*short);
  ctx.stroke();
  ctx.restore();

  // The near ribbon lies over the hair.
  band([[1125,205,1.7],[1117,229,2.8],[1090+2*long,268,1.2],
    [1073+4*long,298,3.7],[1097+7*long,334,2.3],[1095+8*tail,355,.5],
    [1077+7*tail,382,3.6],[1084+10*tail,406-3*long,2],[1098+7*tail,410-6*long,.1]]);
  ctx.beginPath();
  ctx.moveTo(1086+7.5*tail,368.5);
  ctx.quadraticCurveTo(1061+7*tail,401,1092+7*tail,412-6*long);
  ctx.stroke();
  ctx.strokeStyle = '#d9c7ab91';
  ctx.lineWidth = 1;
  ctx.stroke(hairTies);
  ctx.restore();
}

// Draw both edges of a tapered ink stroke through the folds, with fine split fibres.
function silk(points, fill, shade, light) {
  const edge = (side, reverse=false) => {
    const path = [];
    for (let i=0; i<points.length; i++) {
      const a=points[i-1] || points[i], b=points[i+1] || points[i];
      const [x,y,w] = points[i];
      const dx=b[0]-a[0], dy=b[1]-a[1];
      const offset=(side+(Math.abs(side)===1?0:.34*sin(i*4+side)))*w/Math.hypot(dx,dy);
      path.push([x-dy*offset,y+dx*offset]);
    }
    if (reverse) path.reverse();
    ctx.lineTo(...path[0]);
    for (let i=1; i<path.length-1; i++) {
      const [x,y] = path[i], [nx,ny] = path[i+1];
      ctx.quadraticCurveTo(x,y,(x+nx)/2,(y+ny)/2);
    }
    ctx.lineTo(...path.at(-1));
  };
  ctx.beginPath();
  edge(1);
  edge(-1,true);
  ctx.fillStyle=fill;
  ctx.fill();
  for (const side of [-1.22,-.46,.26,.95]) {
    ctx.beginPath();
    edge(side);
    ctx.strokeStyle = side===-.46 ? light : shade;
    ctx.lineWidth = side===.26 ? .6 : .94;
    ctx.stroke();
  }
}

// The loose lock disappears behind the belt. Keep the shoulder and belt above it.
const lockWindow = new Path2D('M1117 418 L1134 440 L1148 461 L1150 477 L1150 493 L1165 495 L1167 504 L1161 524 L1143 537 H1072 V456 L1086 451 L1082 423Z');
function backLock(t,wind) {
  ctx.save();
  ctx.clip(lockWindow);
  ctx.fillStyle='#e6e3df';
  ctx.fillRect(1072,421,96,111);
  const bend = wind*(9*sin(2.38*t-.8)+2*sin(4*t));
  const lift = wind*8*sin(2.38*t-1.8);
  silk([[1123,422,3],[1120,440,5],[1093+bend,467,6],[1102+bend,502+lift,5],
    [1142,501+lift,4],[1169,523,1]],'#403d3bee','#302d2be3','#ede6de62');
  silk([[1123,425,.3],[1095+bend,441,1.1],[1101+bend,478,.55],[1110,514+lift,2],
    [1142,513+lift,1.4],[1165,518,.2]],'#44403cbd','#38343195','#ede6de48');
  silk([[1119,437,1],[1106+bend,450,1.4],[1083+bend*.4,476,.9],[1086+bend,498+lift,.75],
    [1115,507+lift,.1]],'#4c4845cc','#463d3785','#f6ebdc51');
  ctx.restore();
}

// The painted sash crosses the robe and then the open space between the two figures.
const lowerFolds = new Path2D('M975 519 Q963 562 966 585 L955 609 Q905 620 864 666 Q905 646 933 637 L891 698 Q930 658 965 624 Q990 604 983 573 L977 522Z');
const outerFold = new Path2D('M975 519 Q998 580 1060 594 L1097 604 L1119 581 L1113 575 Q1023 571 975 519Z');
function waistSash(t,wind) {
  const robe=ctx.createLinearGradient(957,523,952,687);
  robe.addColorStop(0,'#272524');
  robe.addColorStop(.54,'#2d2a2a');
  robe.addColorStop(.8,'#403d3c');
  robe.addColorStop(1,'#676361');
  const hem=ctx.createLinearGradient(1024,579,1060,564);
  hem.addColorStop(0,'#322f2e');
  hem.addColorStop(.56,'#4c4846');
  hem.addColorStop(.69,'#77736f');
  hem.addColorStop(.73,'#5c5753');
  hem.addColorStop(.76,'#d9d6d2');
  hem.addColorStop(.85,'#e5e2de');
  ctx.save();
  ctx.lineJoin='round';
  for (const [path, wash] of [[lowerFolds,robe],[outerFold,hem]]) {
    ctx.fillStyle=ctx.strokeStyle=wash;
    ctx.fill(path);
    ctx.globalAlpha=.52;
    ctx.lineWidth=4;
    ctx.stroke(path);
    ctx.globalAlpha=1;
  }
  ctx.restore();
  // A few dry brush marks continue the edge of the robe behind the folds.
  silk([[1038,552,.2],[1048,568,1],[1053,584,1.4],[1068,607,.1]],'#484541aa','#403a3466','#e9e4da99');
  const drift = p => wind*(sin(2.34*t-p)+.27*sin(3.7*t-p*1.4));
  const a=drift(.5), b=drift(1.5), c=drift(2.7);
  const pale=ctx.createLinearGradient(977,519,955,648);
  pale.addColorStop(0,'#655f5a');
  pale.addColorStop(.65,'#bcb6b1');
  pale.addColorStop(1,'#9c9690');
  const cloth = points => silk(points,pale,'#393430aa','#eee7db89');
  cloth([[975,519,.7],[992,546,4],[1023,567+7*a,6],[1062,587+15*b,9],[1088,580+17*c,2],[1114,585+21*c,.3]]);
  cloth([[975,519,.8],[969+4*a,550,4],[981+8*b,583,6],[973+9*b,611,7],[941+13*b,644,4],[893+17*c,694+6*b,.1]]);
  cloth([[974,523,1],[973+4*a,569,1.5],[981+10*b,611,5],[919,630-10*c,5],[868+9*c,662-14*c,.1]]);
}

// Cache a feathered strip of neighbouring cloud over the painted shooting star.
function cloudUnderMeteor() {
  const patch = document.createElement('canvas');
  patch.width = 156;
  patch.height = 96;
  const paper = patch.getContext('2d');
  paper.filter = getComputedStyle(art).filter;
  paper.drawImage(art,576,223,156,96,0,0,156,96);
  paper.globalAlpha = .5;
  paper.drawImage(art,576,261,156,96,0,0,156,96);
  paper.filter = 'none';
  paper.globalAlpha = 1;
  paper.globalCompositeOperation = 'destination-in';
  paper.translate(78,48);
  paper.rotate(-.434);
  paper.scale(79,15);
  const mask = paper.createRadialGradient(0,0,.74,0,0,1);
  mask.addColorStop(0,'black');
  mask.addColorStop(1,'transparent');
  paper.fillStyle = mask;
  paper.fillRect(-3,-7,6,14);
  return patch;
}

let meteorCloud;
function meteor(t) {
  ctx.drawImage(meteorCloud ??= cloudUnderMeteor(),576,242);
  const u = ((t+.16)%6.4)/1.42;
  if (u<=0 || u>=1) return;
  ctx.save();
  ctx.translate(752,245);
  ctx.rotate(-.434);
  const distance = 268*u;
  const tail = Math.min(distance,138);
  ctx.translate(-distance,0);
  ctx.globalAlpha = Math.min(1,u*5,(1-u)*3.4);
  glow(0,0,23,15,'#d9edff9a');
  glow(0,0,8,5,'#ffffff');
  glow(tail*.45,0,tail*.53,4,'#fffffdb5');
  const streak = ctx.createLinearGradient(0,0,tail,0);
  streak.addColorStop(0,'#ffffff');
  streak.addColorStop(1,'#ffffff00');
  ctx.fillStyle = streak;
  ctx.beginPath();
  ctx.moveTo(-2,-1.9);
  ctx.lineTo(tail,0);
  ctx.lineTo(-2,1.9);
  ctx.fill();
  ctx.restore();
}

// A short loop pivots below the belt. The brush tip trails its metal collar.
const tasselOutline = new Path2D('M44 45 C48 60 50 86 50 97 Q51 105 55 106 Q53 111 60 126 Q67 157 64 171 C54 184 30 197 30 222 Q42 219 43 225 Q39 243 13 268 L26 270 Q57 248 78 210 Q103 201 96 151 Q93 134 73 118 Q64 106 67 99 C70 84 55 55 44 45Z');
let tasselInk;
function waistTassel(t, wind) {
  if (!tasselInk) {
    tasselInk = document.createElement('canvas');
    tasselInk.width = 104;
    tasselInk.height = 272;
    const ink = tasselInk.getContext('2d');
    ink.clip(tasselOutline);
    ink.filter = getComputedStyle(art).filter;
    ink.drawImage(art,1220,530,104,272,0,0,104,272);
  }
  ctx.save();
  ctx.translate(1220,530);
  const paper = ctx.createLinearGradient(0,56,0,266);
  paper.addColorStop(0,'#e4e0dd');
  paper.addColorStop(.55,'#e2dfdc');
  paper.addColorStop(.83,'#e6e2de');
  paper.addColorStop(1,'#d6d2cf');
  ctx.fillStyle = paper;
  ctx.fill(tasselOutline);
  const phase = 2.38*t+.27*sin(1.38*t);
  const loop = wind*(.072+.064*sin(phase));
  const silk = wind*(.159+.139*sin(phase-.86)+.025*sin(1.7*phase));
  ctx.translate(44,45);
  ctx.rotate(-loop);
  ctx.drawImage(tasselInk,0,45,104,77,-44,0,104,77);
  ctx.translate(21,75);
  ctx.rotate(loop-silk);
  ctx.drawImage(tasselInk,0,118,104,154,-65,-2,104,154);
  ctx.restore();
}

const leaf = new Path2D('M-10 1 Q-2 -5 10 0 Q1 4 -10 1');
function breeze(t, wind) {
  // Layered banks of mist pass the lower brushwork, below the silhouettes.
  for (let i=0; i<6; i++) {
    const u = (t*.044 + i/6)%1;
    glow(390+1300*u, 727+37*sin(i*2.7+t*.58), 240, 32+16*wind, '#f2f0ec59');
  }
  // Leaves drift out of the trees on the far bank. A turn reveals the narrow edge.
  for (let i=0; i<11; i++) {
    const u = (t*(.073 + .008*(i%5)) + i*.618)%1;
    const spin = i*4.7 + 2.9*t;
    const x = 468 + 1150*u + 18*sin(t*1.3+i);
    const y = 332 + (i*137)%340 + 40*u + 34*wind*sin(spin*.56);
    const size = .44 + .24*(i%4);
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(.08 + .65*cos(spin*.56) + .24*sin(spin));
    ctx.scale(size, size*cos(spin));
    ctx.globalAlpha = .78*sin(PI*u);
    ctx.fillStyle = i%3 ? '#9a6941' : '#9c3722';
    ctx.fill(leaf);
    ctx.restore();
  }
}

function flash(x, y, strength) {
  ctx.save();
  ctx.translate(x,y);
  ctx.globalAlpha = strength;
  glow(0,0,32,32,'#c4e9ffbc');
  ctx.rotate(-.46);
  glow(0,0,51,2,'#ffffff');
  glow(0,0,2,21,'#ffffff');
  glow(0,0,6,6,'#ffffff');
  ctx.restore();
}

const glint = document.querySelector('#edition-glint');
const sweep = document.querySelector('#edition-sweep');
const spark = document.querySelector('#edition-flash');
const swordCycle = 7.8;
const landing = 2.8;
const bladeTravel = u => u*(.65+.35*u);

function ease(start,end,t) {
  const u = Math.max(0,Math.min(1,(t-start)/(end-start)));
  return u*u*(3-2*u);
}

// The inscription answers the painted sword in its own 520 × 74 viewBox.
function editionSword(beat) {
  const u = (beat-.45)/1.5;
  if (u<=0 || u>=1) {
    if (glint.getAttribute('opacity')!=='0') glint.setAttribute('opacity',0);
    return;
  }
  const x = 79+440*bladeTravel(u);
  const y = 63.5-.006*(x-79)-.019*Math.max(0,x-339);
  sweep.setAttribute('cx',x);
  spark.setAttribute('transform',`translate(${x} ${y}) rotate(-.8)`);
  glint.setAttribute('opacity',sin(PI*u)**.7);
}

// The four inlaid wings on the guard, in the painting's perspective.
const guardWings = new Path2D(
  'M771 597C739 577 734 535 772 523C747 539 789 552 771 597Z '+
  'M771 597Q746 557 712 575Q705 579 699 574Q705 585 715 584Q721 601 771 597Z '+
  'M772 597Q735 625 748 657Q748 648 756 645Q773 637 772 597Z '+
  'M772 597C800 611 839 654 806 679Q818 663 792 654Q766 646 772 597Z'
);

function guardLight(beat) {
  // As the silk fades, a band of light runs from the wing tips into the jewel.
  const gather = ease(.04,.55,beat);
  const light = ease(0,.19,beat)*(1-ease(.45,.98,beat));
  ctx.save();
  ctx.globalAlpha = light;
  glow(772,597,64,73,'#a8edff94');
  const sheen = ctx.createRadialGradient(772,597,0,772,597,110);
  const radius = .77*(1-gather);
  sheen.addColorStop(Math.max(0,radius-.45),'#a5dfef44');
  sheen.addColorStop(radius,'#fffee6');
  sheen.addColorStop(radius+.22,'#aff2ff55');
  ctx.fillStyle = sheen;
  ctx.fill(guardWings);
  for (const [x,y] of [[771,523],[700,575],[748,657],[806,679]]) {
    glow(x+(772-x)*gather,y+(597-y)*gather,10,10,'#fffce8');
  }
  ctx.restore();
  flash(772,597,sin(PI*beat)**3);
}

function sword(beat) {
  editionSword(beat-2.2);
  if (beat<0 || beat>2.6) return;
  if (beat<1) guardLight(beat);
  // From the butterfly guard (772,597) to the tip (373,796).
  if (beat>.45 && beat<1.95) {
    const u = (beat-.45)/1.5;
    const travel = bladeTravel(u);
    ctx.save();
    ctx.translate(772,597);
    ctx.rotate(Math.atan2(199,-399));
    ctx.globalAlpha = sin(PI*u)**.7;
    ctx.beginPath();
    ctx.moveTo(46,-10);
    ctx.lineTo(46,10);
    ctx.lineTo(446,0);
    ctx.clip();
    glow(46+400*travel,0,176,16,'#f7fcff');
    glow(46+400*travel,7*(1-travel),118,3,'#ffffff');
    ctx.restore();
    flash(729-356*travel,610+186*travel,sin(PI*u));
  }
  if (beat>1.6) flash(1321,331,.66*sin(PI*(beat-1.6))**3);
}

const flight = document.querySelector('.moon-flight');
const butterfly = flight.querySelector('#sword-butterfly');
const veil = flight.querySelector('#wing-veil');
const leftWing = flight.querySelector('#wing-left');
const rightWing = flight.querySelector('#wing-right');
let flightScale = 1;

function swordButterfly(t) {
  const beat = t-landing;
  if (beat>=.44) {
    if (butterfly.getAttribute('opacity')!=='0') {
      butterfly.setAttribute('opacity',0);
      veil.setAttribute('r',170);
    }
    return;
  }
  // Rise from the lower blade, then settle precisely on the guard at (772,597).
  const appear = ease(0,.55,t);
  const travel = ease(.2,landing,t);
  const arc = sin(PI*travel);
  const x = 562+210*travel;
  const y = 695-98*travel-arc*(21+10*sin(5*t))+5*sin(7*t)*(1-travel);
  const turn = ease(landing-.8,landing,t);
  const open = ease(landing-.28,landing+.12,t);
  const tilt = (22+22*arc+9*sin(4*t))*(1-turn)+64*turn;
  const size = flightScale*(.46+.54*appear)*(1-open)+open;
  // Reveal the luminous inlay from the outside in, just ahead of the glint.
  if (beat>=0) veil.setAttribute('r',170*(1-ease(-.05,.44,beat)));
  butterfly.setAttribute('opacity',appear*(1-ease(.1,.44,beat)));
  butterfly.setAttribute('transform',`translate(${x} ${y}) rotate(${tilt}) scale(${size})`);

  // Stop flapping before contact. Each wing's two tips (35,-24) and (19,28)
  // map to (771,522)/(700,575) and (807,679)/(748,657) after the 64° turn.
  const flap = 15*t+1.2*sin(3*t);
  const fold = (.5-.5*cos(flap))**1.4*(1-turn);
  const spread = 1-.77*fold;
  const lift = -.28*fold;
  const blend = (a,b) => a+(b-a)*open;
  leftWing.setAttribute('transform',`matrix(${blend(-spread,-2.181)} ${blend(lift,.297)} ${-.354*open} ${blend(1,1.765)} 0 0)`);
  rightWing.setAttribute('transform',`matrix(${blend(spread,2.462)} ${blend(lift,.888)} ${-.120*open} ${blend(1,1.107)} 0 0)`);
}

const motion = matchMedia('(prefers-reduced-motion: reduce)');
const lobby = document.querySelector('#lobby');
const loading = document.querySelector('#load-screen');
const pacer = new FramePacer(LOBBY_FPS);
let frame, last, time = 0;
function tick(now) {
  frame = requestAnimationFrame(tick);
  if (!pacer.shouldRender(now)) return;
  const delta = last === null ? 0 : now-last;
  last = now;
  time += Math.min(delta,80)/1000;
  const wind = .71 + .23*sin(1.17*time) + .11*sin(.49*time);
  ctx.clearRect(0,0,1536,864);
  meteor(time);
  hair(time,wind);
  ribbons(time,wind);
  backLock(time,wind);
  waistSash(time,wind);
  waistTassel(time,wind);
  breeze(time,wind);
  const phase = time%swordCycle;
  swordButterfly(phase);
  sword(phase-landing);
}

function sync() {
  cancelAnimationFrame(frame);
  const home = lobby.dataset.page==='home' && !lobby.classList.contains('hidden');
  if (!home || !art.naturalWidth) {
    glint.setAttribute('opacity',0);
    flight.setAttribute('opacity',0);
    if (canvas.width) canvas.width = canvas.height = 0;
    return;
  }
  if (document.hidden) return;
  const coverWidth = art.clientWidth;
  const width = Math.min(1536, Math.round(coverWidth*devicePixelRatio));
  if (!width) return;
  // Keep the wing markings legible on phones without moving the flight path.
  flightScale = Math.min(1.45,Math.max(1,580/coverWidth));
  const resized = canvas.width!==width;
  if (resized) {
    canvas.width = width;
    canvas.height = Math.round(width*9/16);
    ctx.setTransform(width/1536,0,0,canvas.height/864,0,0);
  }
  // The original painting has a strand across the face. Keep the correction
  // visible on the first frame and when the user prefers a still cover.
  if (motion.matches || resized) {
    ctx.clearRect(0,0,1536,864);
    ribbons(0,0);
  }
  if (motion.matches) {
    glint.setAttribute('opacity',0);
    flight.setAttribute('opacity',0);
    return;
  }
  if (document.querySelector('dialog[open]') || !loading.classList.contains('hidden')) return;
  swordButterfly(time%swordCycle);
  flight.setAttribute('opacity',1);
  pacer.reset();
  last = null;
  frame = requestAnimationFrame(tick);
}

if (ctx) {
  const changes = new MutationObserver(sync);
  changes.observe(lobby, {attributeFilter:['data-page','class']});
  changes.observe(loading, {attributeFilter:['class']});
  for (const dialog of document.querySelectorAll('dialog')) changes.observe(dialog, {attributeFilter:['open']});
  new ResizeObserver(sync).observe(art);
  art.addEventListener('load',sync);
  motion.addEventListener('change',sync);
  document.addEventListener('visibilitychange',sync);
  sync();
}
