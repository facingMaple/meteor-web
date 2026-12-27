import * as THREE from './vendor/three.module.js';
import { DEFAULT_CHARACTER_APPEARANCE, clothProfiles, loadNativeCharacter } from './native-character.js';
import { resolveCharacterAppearance } from './character-catalog.js';
import { WORKSHOP_APPEARANCES, appearanceDetails } from './character-appearances.js';
import { loadNativeCombat, NativePoseTimeline, summarizeNativeMove } from './native-combat.js';
import { loadGmc, loadGmb } from './gmc-loader.js';
import { nativeStrideSpeed } from './native-movement-profile.js';
import { NATIVE_AIR_PHYSICS } from './native-traversal.js';

const $ = selector => document.querySelector(selector);
const canvas = $('#compare-world'), stage = canvas.parentElement;
const params = new URL(location.href).searchParams;
const requestedAppearance = resolveCharacterAppearance(params.get('appearance'));
const initialAppearance = WORKSHOP_APPEARANCES.includes(requestedAppearance) ? requestedAppearance : DEFAULT_CHARACTER_APPEARANCE;
const compareCloth = appearance => params.get('cloth') === '1' && Object.hasOwn(clothProfiles,appearance);
const referenceAppearance = appearance => compareCloth(appearance) ? appearance : appearance === 'hutao' ? 'liuxi-one' : 'hutao';
const initialAngle = appearance => compareCloth(appearance) ? 1.12 : .1;
$('#compare-appearance').replaceChildren(...WORKSHOP_APPEARANCES.map(id => { const option = document.createElement('option'); option.value = id; option.textContent = appearanceDetails(id).title; return option; }));
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const state = { appearance: initialAppearance, complete: true, motion: 'idle', playing: false, physics:true, cloth:true, time: 0, angle: initialAngle(initialAppearance), pitch: .1, distance: 6.2, focus: 1.45, view: 'full', ready: false };
const definitions = { idle: { label: '站姿', ids: [6] }, run: { label: '跑步', ids: [144] }, attack: { label: '出招', ids: [262, 263, 264] }, jump: { label: '跳跃', ids: [151, 152, 180] }, guard: { label: '防御', ids: [16] } };
let slowMotion=false, slowButton;
if (params.get('cloth') === '1') {
  definitions.turn = { label: '回身', en: 'Turn', ids: [0, 141] };
  definitions.walk = { label: '走路', en: 'Walk', ids: [140] };
  for (const name of ['walk','turn']) {
    const button = document.createElement('button');
    button.dataset.motion = name;
    button.hidden = true;
    label(button, definitions[name].label, definitions[name].en);
    $('#motion-controls').insertBefore(button, name === 'walk' ? $('[data-motion="run"]') : null);
  }
  slowButton = document.createElement('button');
  slowButton.className = 'subtle';
  slowButton.hidden = true;
  slowButton.setAttribute('aria-pressed','false');
  label(slowButton, '半速慢放', 'Slow motion');
  slowButton.addEventListener('click', () => {
    slowMotion = !slowMotion;
    slowButton.setAttribute('aria-pressed',String(slowMotion));
    label(slowButton, ...(slowMotion ? ['恢复原速','Normal speed'] : ['半速慢放','Slow motion']));
  });
  $('#play-toggle').before(slowButton);
}
let renderer, camera, actors = [], scenes = [], workshopWeapons = [], motions, raf, pointer = null, lastFrame = performance.now(), lastLabel = 0, width = 1, height = 1, disposed = false;

function resize() {
  width = stage.clientWidth; height = stage.clientHeight;
  renderer.setSize(width, height, false); camera.aspect = width / 2 / height; camera.updateProjectionMatrix();
}
function setMotion(name) {
  if (!motions?.[name]) return;
  actors.forEach(actor=>actor.setSourceRestPose?.(false)); updateSourceRestControl();
  state.motion = name; state.time = 0;
  document.querySelectorAll('[data-motion]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.motion === name)));
  refreshMotion();
}
function setView(view) {
  const sourceProportions=actors[1]?.sourceRestAvailable;
  state.view = view; state.distance = view === 'face' ? (sourceProportions ? 1.5 : 1.25) : 6.2; state.focus = view === 'face' ? (sourceProportions ? 2.85 : 2.68) : 1.45; state.pitch = view === 'face' ? .015 : .1; state.angle = initialAngle(state.appearance);
  document.querySelectorAll('[data-view]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.view === view)));
  render();
}
function setPlaying(value) {
  if(value&&actors[1]?.sourceRestPose){actors[1].setSourceRestPose(false);updateSourceRestControl();renderPose();}
  state.playing = value; $('#play-toggle').setAttribute('aria-pressed', String(value)); $('#play-toggle').textContent = value ? '暂停动作' : '播放动作';
}
function label(node, text, english) {
  if (english) node.dataset.en = english;
  else delete node.dataset.en;
  node.textContent = text;
}
function updateSourceRestControl(){
  const available=!!actors[1]?.sourceRestAvailable,active=!!actors[1]?.sourceRestPose,button=$('#source-rest');
  const paired = compareCloth(state.appearance);
  button.hidden=!available||paired;button.setAttribute('aria-pressed',String(active));button.textContent=active?'返回动作预览':'原模型姿态';
  $('#hair-physics').hidden=!actors.some(actor=>actor.secondaryMotionStatus?.available);
  $('#hair-physics').disabled=active;$('#hair-physics').textContent=active?'头发物理：暂停':state.physics?'头发物理：开':'头发物理：关';
  const cloth = $('#cloth-physics'), status = actors[1]?.clothPhysicsStatus;
  cloth.hidden = !status?.available;
  cloth.disabled = active;
  cloth.setAttribute('aria-pressed', String(!!status?.enabled));
  const caption = active ? ['布料物理 · 暂停','Cloth physics paused'] : status?.enabled ? ['布料物理 · 开','Cloth physics on'] : ['布料物理 · 关','Cloth physics off'];
  label(cloth, ...caption);
  if (paired) {
    label($('#reference-state'), '布料物理 · 关', 'Cloth physics off');
    label($('#variant-state'), ...(status?.available ? caption : ['布料物理不可用','Cloth physics unavailable']));
  } else {
    label($('#reference-state'), '精选人物');
    label($('#variant-state'), '精选人物');
  }
  for (const [index, selector] of ['#reference-stats', '#variant-stats'].entries()) {
    const actor=actors[index];
    if (!actor) continue;
    const ribbon=actor.clothPhysicsStatus.enabled && actor.mesh.getObjectByName('cloth-streamers');
    const count=actor.mesh.geometry.index.count+(ribbon ? ribbon.geometry.index.count : 0);
    $(selector).textContent = `${(count/3).toLocaleString()} 三角面`;
  }
  $('#motion-frame').disabled=active;if(workshopWeapons[1])workshopWeapons[1].visible=!active;
}
// Rotate the actor itself so angular momentum survives the stop. Scrubbing
// and dragging the camera must never be sources of angular velocity.
function renderTurn(motion, time) {
  const [{pose: idle}, {pose: step}] = motion.parts;
  const half = motion.duration / 2, phase = time % half;
  const t = phase - .38, smooth = THREE.MathUtils.smoothstep;
  const amount = smooth(t, .07, .7);
  const yaw = initialAngle(state.appearance) + 1.27 * (1 - 2 * amount) * (time < half ? 1 : -1);
  const weight = smooth(t, 0, .2) * (1 - smooth(t, .57, .82));
  const from = {source: idle.source, frame: idle.start + phase / half * (idle.end - idle.start)};
  const to = {source: step.source, frame: step.start + 11 + t * 33};
  for (const actor of actors) {
    actor.group.position.set(0,0,0);
    actor.group.rotation.y = yaw;
    if (weight > 0) actor.setPoseBlend(from, to, weight);
    else actor.setPoseFrame(from.source, from.frame);
  }
}
// Track a moving world-space root with the camera. An in-place running pose
// has no horizontal airflow, and uniform playback of pose 180 lifts both
// feet off the ground again during recovery.
function renderStride(motion, time) {
  const {pose} = motion.parts[0], run = state.motion === 'run';
  const entry = (pose.loopStart - pose.start)/30, stride = (pose.loopEnd - pose.loopStart)/30;
  const exit = entry + (run ? 3 : 1) * stride;
  const u = time - entry;
  const frame = u<0 ? pose.start + time*30 : time<exit ? pose.loopStart+(u%stride)*30 : pose.loopEnd+(time-exit)*30;
  // Integral of trapezoidal speed, with a continuous position over repeated
  // cycles, including the planted intervals before and after the stride.
  const ramp = t => Math.max(0,t)**2/(2*entry);
  const distance = ramp(time)-ramp(time-entry)-ramp(time-exit)+ramp(time-exit-entry);
  const z = nativeStrideSpeed(0,pose.id)*(Math.floor(state.time/motion.duration)*exit+distance);
  for (const actor of actors) {
    actor.group.position.set(0,0,z);
    actor.group.rotation.y=0;
    actor.setPoseFrame(pose.source,Math.min(pose.end,frame));
  }
}
function renderJump(motion, time) {
  const [{pose: start},{pose: air},{pose: land}]=motion.parts;
  const idle=motions.turn.parts[0].pose;
  const {jumpVelocity,gravity}=NATIVE_AIR_PHYSICS;
  const t=time-.32, duration=2*jumpVelocity/gravity, elapsed=t-duration;
  const lift=Math.max(0,t*(jumpVelocity-.5*gravity*t));
  const smooth=THREE.MathUtils.smoothstep;
  const poseAt=(pose,frame)=>({source:pose.source,frame:pose.start+frame});
  const ready=poseAt(idle,time*30);
  let from, to, amount;
  if (t<.37) {
    from=ready;to=poseAt(start,Math.max(0,Math.min(start.end-start.start,3+t*30)));
    amount=smooth(t,-.26,-.1);
  } else if (elapsed<0) {
    from=poseAt(air,(air.end-air.start)*smooth(t,.37,duration-.085));
    to=poseAt(land,0);amount=smooth(elapsed,-.085,0);
  } else {
    from=poseAt(land,Math.min(1.5,elapsed*30));to=ready;
    amount=smooth(elapsed,.05,.39);
  }
  for(const actor of actors){
    actor.group.position.set(0,lift,0);
    actor.group.rotation.y=0;
    if(amount>0&&amount<1)actor.setPoseBlend(from,to,amount);
    else { const pose=amount?to:from;actor.setPoseFrame(pose.source,pose.frame); }
  }
}
function renderAction(motion, time) {
  let remaining = time, part = motion.parts.at(-1);
  for (const candidate of motion.parts) { part = candidate; if (remaining <= candidate.duration) break; remaining -= candidate.duration; }
  const timeline = new NativePoseTimeline(part.pose); const frame = timeline.advance(Math.min(remaining, part.duration));
  // The same browser physical jump is applied to both actors. Suppressed native
  // scene translation remains aligned with the collision-root jump fix.
  const lift = state.motion === 'jump' ? Math.max(0, 12 * time - 17 * time * time) : 0;
  for (const actor of actors) { actor.group.position.set(0,lift,0); actor.group.rotation.y = 0; actor.setPoseFrame(frame.source, frame.frame); }
}
function renderPose(updateLabel = true) {
  if (!state.ready) return;
  const motion = motions[state.motion], time = state.time % motion.duration;
  if (state.motion === 'turn') renderTurn(motion, time);
  else if (compareCloth(state.appearance) && (state.motion === 'walk' || state.motion === 'run')) renderStride(motion, time);
  else if (compareCloth(state.appearance) && state.motion === 'jump') renderJump(motion, time);
  else renderAction(motion, time);
  if (!updateLabel) return;
  const fraction = time / motion.duration;
  $('#motion-frame').value = String(Math.round(fraction * 1000)); $('#progress-label').textContent = `${Math.round(fraction * 100)}%`;
  const progress = `${Math.round(fraction * 100)}%`;
  const def=definitions[state.motion];
  label($('#frame-label'), actors[1]?.sourceRestPose ? '原模型姿态' : `同步：${def.label} · ${progress}`, def.en ? `${def.en} · ${progress}` : undefined);
}
function refreshMotion() {
  if(!state.ready)return;
  actors.forEach(actor=>actor.resetSecondaryMotion());
  // A seek must rebuild recent motion, including the ribbon trail; freezing
  // immediately after reset would hide both tails on a paused frame.
  if(compareCloth(state.appearance)){
    const end=state.time,steps=Math.min(15,Math.floor(end*30));
    for(let i=steps;i>=0;i--){
      state.time=end-i/30;
      renderPose(i===0);
      for(const actor of actors)actor.updateSecondaryMotion(1/30,{groundY:actor.group.position.y>0?undefined:0,freezeEyes:true});
    }
  }else renderPose();
  render();
}
function render() {
  if (!renderer || !camera || !actors.length) return;
  const {y:lift,z}=actors[0].group.position;
  const jumping = compareCloth(state.appearance) && state.motion === 'jump' && state.view === 'full';
  const focus = new THREE.Vector3(0, state.focus + lift + (jumping ? .2 : 0), z);
  // Narrow side-by-side panes need more distance to keep the whole face in
  // frame. Both subjects still use exactly the same camera and zoom factor.
  const distance = state.distance * (jumping ? 1.2 : 1) * Math.max(1, (state.view === 'face' ? .7 : .35) / camera.aspect);
  camera.position.set(Math.sin(state.angle) * distance, focus.y + Math.sin(state.pitch) * distance, z+Math.cos(state.angle) * distance); camera.lookAt(focus);
  renderer.setScissorTest(true);
  for (let side = 0; side < scenes.length; side++) {
    scenes[side].userData.platform.position.z=z;
    const left = side === 0 ? 0 : Math.floor(width / 2), paneWidth = side === 0 ? Math.floor(width / 2) : width - left;
    renderer.setViewport(left, 0, paneWidth, height); renderer.setScissor(left, 0, paneWidth, height); renderer.render(scenes[side], camera);
  }
}
function frame(now) {
  if (disposed) return;
  const rate = slowMotion && compareCloth(state.appearance) ? .5 : 1;
  const dt = Math.min(.05, Math.max(0, (now - lastFrame) / 1000))*rate; lastFrame = now;
  if (state.ready && state.playing && !document.hidden) { state.time += dt; const updateLabel = now - lastLabel > 65; renderPose(updateLabel); if (updateLabel) lastLabel = now; }
  if(state.ready&&!document.hidden&&(state.playing||!compareCloth(state.appearance)))actors.forEach(actor=>actor.updateSecondaryMotion(dt,{groundY:actor.group.position.y>0?undefined:0,freezeEyes:!state.playing}));
  render(); raf = requestAnimationFrame(frame);
}
function studio(actor) {
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0xd9d6ce);
  scene.add(new THREE.HemisphereLight(0xdfe9e4, 0x7b7462, 2));
  const key = new THREE.DirectionalLight(0xffebcd, 2.3); key.position.set(-3, 5, 5); scene.add(key);
  const fill = new THREE.DirectionalLight(0xb8d3df, .65); fill.position.set(4, 2, 2); scene.add(fill);
  const rim = new THREE.DirectionalLight(0xc5e1d1, 1.1); rim.position.set(1, 3, -4); scene.add(rim);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(8, 96), new THREE.MeshBasicMaterial({ color: 0xc9c6bd, toneMapped: false })); floor.rotation.x = -Math.PI / 2; floor.position.y = -.035; scene.add(floor);
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.05, 1.055, 96), new THREE.MeshBasicMaterial({ color: 0x776b59, transparent: true, opacity: .38, side: THREE.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.position.y = -.025; scene.add(ring);
  scene.add(actor.group);
  // The floor used to sit at a fixed -0.035, which left models whose sole rests
  // on zero (imported characters) hovering centimetres above it. Fit the floor
  // to the actor instead so every appearance stands on the same plane.
  const bounds = new THREE.Box3().setFromObject(actor.group);
  const ground = Number.isFinite(bounds.min.y) ? bounds.min.y : 0;
  floor.position.y = ground - 0.002;
  ring.position.y = ground - 0.001;
  const platform = new THREE.Group();
  platform.add(floor,ring);
  scene.add(platform);
  scene.userData.platform=platform;
  return scene;
}
async function sword() {
  const root = new URL('./assets/original/weapon-models/', import.meta.url), manifest = await fetch(new URL('manifest.json', root)).then(response => { if (!response.ok) throw new Error('原版武器清单未能读取'); return response.json(); });
  const item = manifest.models.find(model => model.modelId.toLowerCase() === 'w0_0'); if (!item) throw new Error('原版长剑缺失');
  const textureMap = {}, textureAlphaMap = {};
  for (const texture of item.textures) { const path = texture.url || texture.frames?.[0]?.url; if (path) textureMap[texture.reference.toLowerCase()] = new URL(path, root).href; if (texture.alphaMask) textureAlphaMap[texture.reference.toLowerCase()] = new URL(texture.alphaMask, root).href; }
  const url = new URL(item.modelUrl, root), loader = item.format === 'GMB' ? loadGmb : loadGmc;
  const model = await loader(url.href, { scale: 1, groundZ: 0, textureMap, textureAlphaMap, texturePath: new URL('textures/', url).href, unlit: true });
  for (const actor of actors) { const clone = model.clone(true); clone.rotation.x = Math.PI / 2; actor.getAttachment('d_wpnR').add(clone); actor.registerVisualAttachment?.(clone,'d_wpnR',undefined,'w0_0'); workshopWeapons.push(clone); }
}
function syncHairPhysics() {
  for (const actor of actors) {
    // An actor may have been switched from a model with the global switch off.
    if (actor.clothPhysicsStatus.available) {
      actor.setSecondaryMotionEnabled(true);
      actor.setHairPhysicsEnabled(state.physics);
    } else {
      actor.setHairPhysicsEnabled(true);
      actor.setSecondaryMotionEnabled(state.physics);
    }
  }
}
function updateVariantLabels() {
  const details = appearanceDetails(state.appearance);
  const reference = appearanceDetails(referenceAppearance(state.appearance));
  const paired = compareCloth(state.appearance);
  if (slowButton) {
    slowButton.hidden = $('[data-motion="turn"]').hidden = $('[data-motion="walk"]').hidden = !paired;
    motions.jump.duration=paired ? motions.turn.parts[0].duration : motions.jump.originalDuration;
    motions.run.duration=motions.run.originalDuration+(paired ? 2*(motions.run.parts[0].pose.loopEnd-motions.run.parts[0].pose.loopStart)/30 : 0);
  }
  if (!paired && (state.motion === 'turn'||state.motion === 'walk')) setMotion('idle');
  if (paired) {
    actors.forEach(actor => actor.setSourceRestPose(false));
    actors[0].setClothPhysicsEnabled(false);
  }
  syncHairPhysics();
  if (actors[1].clothPhysicsStatus?.available) actors[1].setClothPhysicsEnabled(state.cloth);
  $('#compare-appearance').value = state.appearance;
  updateSourceRestControl();
  $('#compare-name').textContent = details.name;
  $('#reference-title').textContent = reference.title;
  $('#variant-title').textContent = details.title;
  $('#apply-appearance').textContent = state.complete ? '使用此外观进入游戏 ↗' : '模型不完整，暂不可启用';
  $('#apply-appearance').disabled = !state.complete;
  if (paired) label($('#compare-description'), '左侧关闭布料物理，右侧可开关对比。试试半速观察跑动、回身和落地。', 'Cloth physics is off on the left. Toggle it on the right and compare running, turning and landing at half speed.');
  else label($('#compare-description'), `左侧为${reference.name}，右侧为${details.name}。两侧共用视角、灯光和动作进度。`);
  $('#appearance-note').textContent = state.complete ? details.note : actors[1]?.appearanceStatus.reason || '当前模型尚不完整，仅供工坊预览。';
  document.title = `${details.name} · 人物外观对照 · 流星续剑录·江湖遗梦 2027`;
  const url = new URL(location.href); url.searchParams.set('appearance', state.appearance); history.replaceState(null, '', url.pathname + url.search + url.hash);
}
$('#compare-appearance').value = initialAppearance;
$('#compare-appearance').addEventListener('change', async event => {
  if (!state.ready) return;
  const requested = event.target.value, select = event.target; select.disabled = true; $('#apply-appearance').disabled = true;
  try {
    const status = await actors[1].setAppearance(requested, { allowIncomplete: true });
    if (!status.available) throw new Error(status.reason || '外观无法载入');
    const reference = await actors[0].setAppearance(referenceAppearance(requested));
    if (!reference.available) throw new Error(reference.reason || '对照人物无法载入');
    state.appearance = requested; state.complete = status.complete !== false;
    updateVariantLabels(); refreshMotion();
  } catch (error) {
    await Promise.all([actors[0].setAppearance(referenceAppearance(state.appearance)), actors[1].setAppearance(state.appearance, { allowIncomplete: true })]);
    updateVariantLabels(); $('#appearance-note').textContent = error.message + '。已恢复此前外观，可稍后重试。';
  }
  finally { select.disabled = false; $('#apply-appearance').disabled = !state.complete || actors[1].appearance !== state.appearance; }
});
document.querySelectorAll('[data-motion]').forEach(button => button.addEventListener('click', () => setMotion(button.dataset.motion)));
document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => setView(button.dataset.view)));
$('#reset-view').addEventListener('click', () => setView(state.view));
$('#play-toggle').addEventListener('click', () => setPlaying(!state.playing));
$('#source-rest').addEventListener('click',()=>{const value=!actors[1]?.sourceRestPose;if(value){setPlaying(false);setMotion('idle');}actors[1]?.setSourceRestPose(value);updateSourceRestControl();renderPose();render();});
$('#hair-physics').addEventListener('click',()=>{
  state.physics = !state.physics;
  syncHairPhysics();
  $('#hair-physics').setAttribute('aria-pressed', String(state.physics));
  updateSourceRestControl();
});
$('#cloth-physics').addEventListener('click',()=>{
  state.cloth = !actors[1].clothPhysicsStatus.enabled;
  actors[1].setClothPhysicsEnabled(state.cloth);
  updateSourceRestControl();
  if(compareCloth(state.appearance)&&!state.playing)refreshMotion();
  else render();
});
$('#motion-frame').addEventListener('input', event => { if (!state.ready) return; setPlaying(false); state.time = Number(event.target.value) / 1000 * motions[state.motion].duration; if (Number(event.target.value) === 1000) state.time -= 1e-6; refreshMotion(); });
canvas.addEventListener('pointerdown', event => { if (event.button !== 0) return; pointer = { id: event.pointerId, x: event.clientX, y: event.clientY }; canvas.setPointerCapture(event.pointerId); canvas.focus(); });
canvas.addEventListener('pointermove', event => { if (!pointer || pointer.id !== event.pointerId) return; state.angle -= (event.clientX - pointer.x) * .006; state.pitch = THREE.MathUtils.clamp(state.pitch + (event.clientY - pointer.y) * .004, -.25, .7); pointer.x = event.clientX; pointer.y = event.clientY; render(); });
for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(name, () => { pointer = null; });
canvas.addEventListener('wheel', event => { event.preventDefault(); state.distance = THREE.MathUtils.clamp(state.distance + event.deltaY * .004, state.view === 'face' ? .8 : 2.7, 10); render(); }, { passive: false });
canvas.addEventListener('keydown', event => { if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(event.key)) return; event.preventDefault(); if (event.key === ' ') setPlaying(!state.playing); else if (event.key === 'ArrowLeft') state.angle -= .1; else if (event.key === 'ArrowRight') state.angle += .1; else state.pitch = THREE.MathUtils.clamp(state.pitch + (event.key === 'ArrowUp' ? -.06 : .06), -.25, .7); render(); });
$('#apply-appearance').addEventListener('click', () => { if (!state.complete) return; try { const prefs = JSON.parse(localStorage.getItem('meteor-web-original-v2') || '{}'); prefs.character = 0; prefs.characterAppearance = state.appearance; prefs.characterSelected = true; localStorage.setItem('meteor-web-original-v2', JSON.stringify(prefs)); } catch { /* the game also receives the explicit appearance query */ } location.href = './index.html?appearance='+encodeURIComponent(state.appearance); });
window.addEventListener('resize', () => { if (renderer) { resize(); render(); } });
window.addEventListener('pagehide', () => { disposed = true; cancelAnimationFrame(raf); actors.forEach(actor => actor.dispose()); renderer?.dispose(); });

try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.NeutralToneMapping ?? THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  camera = new THREE.PerspectiveCamera(36, 1, .05, 100); resize();
  const [reference, enhanced, combat] = await Promise.all([loadNativeCharacter(0, { inPlace: true, appearance: referenceAppearance(initialAppearance) }), loadNativeCharacter(0, { inPlace: true, appearance: initialAppearance }), loadNativeCombat()]);
  actors = [reference, enhanced]; if (reference.appearance !== referenceAppearance(initialAppearance)) throw new Error(reference.appearanceStatus.reason || '对照人物无法载入'); await enhanced.setAppearance(initialAppearance, { allowIncomplete: true }); state.complete = enhanced.appearanceStatus.complete !== false; if (enhanced.appearance !== initialAppearance) throw new Error(enhanced.appearanceStatus.reason || '所选外观尚未能载入');
  scenes = actors.map(studio); await sword();
  motions = Object.fromEntries(Object.entries(definitions).map(([key, value]) => { const parts = value.ids.map(id => { const pose = combat.poses.get(id); if (!pose?.valid) throw new Error(`原版动作 ${id} 不可用`); return { pose, duration: summarizeNativeMove(pose).duration }; }); return [key, { parts, duration: parts.reduce((sum, part) => sum + part.duration, 0) }]; }));
  // A left and right turn each span one idle cycle, with a blended step.
  if (motions.turn) {
    motions.turn.duration = 2 * motions.turn.parts[0].duration;
    motions.jump.originalDuration=motions.jump.duration;
    motions.run.originalDuration=motions.run.duration;
  }
  updateVariantLabels();
  state.ready = true; $('#compare-loading').hidden = true; $('#compare-appearance').disabled = false; $('#apply-appearance').disabled = !state.complete;
  setMotion(compareCloth(initialAppearance) ? 'walk' : 'idle');
  setPlaying(compareCloth(initialAppearance) && !reducedMotion);
  if (reducedMotion) $('#play-toggle').title = '已尊重系统减少动态效果设置，点击后播放';
  raf = requestAnimationFrame(frame);
} catch (error) {
  console.error(error); const loading = $('#compare-loading'); loading.replaceChildren(); const title = document.createElement('strong'); title.textContent = '人物工坊暂未准备好'; const description = document.createElement('p'); description.textContent = error.message; const retry = document.createElement('button'); retry.className = 'primary'; retry.textContent = '重新载入'; retry.addEventListener('click', () => location.reload()); loading.append(title, description, retry);
}



