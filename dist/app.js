import { SPRING_MAP, VERMILION_MAP } from './ferry-maps.js';
import { t, initLocale, uiText } from './locale.js?v=cloth-8613cfa4d729-missions1-story-rage1-lite1-jinhua-end1-fps1-external1-app-room1-touch-layout1-lobby1-butterfly1-comet1-duelskins1-flowers1-credits1-petals2-duelpace1';
import { BATTLE_FPS_OPTIONS, DEFAULT_BATTLE_FPS, battleFrameLimit } from './frame-pacing.js';
import { mobileGraphics, mobileTextureQuality, setMobileTextureQuality, desktopLiteGraphics, setDesktopLiteGraphics, pictureQuality } from './mobile-resources.js';
import { mountTouchLayout } from './touch-layout.js?v=matched-keys-v1';
import { mountTouchControls } from './touch-controls.js?v=flowers-v1';
import {selectedWeapon,nativeWeaponFamily,isSuchouStyle} from './weapon-selections.js';
import { SULFUR_MAP } from './sulfur-map.js';
import { MINGSHA_MAP } from './mingsha-map.js';
import {sceneryImage, SceneryCarousel, FEATURED_MAPS, GORGE_MAP, JINHUA_MAP, FEIPENG_MAP, IMPERIAL_MAP, LAST_STAND_MAP, IRON_PRISON_MAP} from './menu-scenery.js';
import { NetworkLobby } from './network-lobby.js';
import { NETWORK_MODES, NETWORK_MAP } from './network-rules.js';
let networkLobby;
import { loadBindings, keyLabel } from './keybindings.js';
import { mountKeySettings } from './keybinding-settings.js?v=dialog-revive-1';
import {MOUSE_SENSITIVITY,mouseSensitivity} from './mouse-settings.js';
import { RAGE_BURST } from './rage-burst.js';
let keyStorage; try { keyStorage=window.localStorage; } catch {}
let keyBindings=loadBindings(keyStorage), disposeKeySettings=null;
const keyHint=action=>keyBindings[action].map(keyLabel).join(' / ');
function withBattleKeys(hint, locked = false) {
  return `${hint} · ${keyHint('guard')} 格挡 · ${keyHint('lock')} ${locked ? '解除锁定' : '锁敌'}`;
}
function refreshKeyGuide(){
  const guide=document.querySelector('.key-guide');if(!guide)return;
  guide.replaceChildren();
  const items=[[[...['forward','left','back','right'].map(action=>keyLabel(keyBindings[action][0]))].join(' '),'移动'],[keyHint('attack'),'出招'],[keyHint('guard'),'防御'],[keyHint('burst'),'爆气'],[keyHint('jump'),'跃起'],[keyHint('lock'),'锁定'],[keyHint('switch'),'换兵器'],[keyHint('drop'),'丢副兵器'],['Esc','暂停']];
  for(const [keys,label] of items){const span=document.createElement('span'),kbd=document.createElement('kbd');kbd.textContent=keys;span.append(kbd,' '+label);guide.append(span);}
}
refreshKeyGuide();
import { DEFAULT_CHARACTER_APPEARANCE, NATIVE_CHARACTERS, SELECTABLE_ORIGINALS, NATIVE_APPEARANCES, resolveCharacterAppearance } from './character-catalog.js';
import { FEATURED_APPEARANCES, appearanceDetails, appearanceCharacterName, appearanceCharacterSeal, battleCharacterSelection, savedBattleCharacterSelection, hasFighterCard } from './character-appearances.js';
import { NATIVE_MISSIONS, getNativeMission } from './native-missions.js';
import { SIDE_TITLE, SIDE_PROLOGUE, SIDE_MISSIONS, sideMission } from './side-stories.js';
const missionById = id => sideMission(id) || getNativeMission(id);
const allMissions = [...NATIVE_MISSIONS, ...SIDE_MISSIONS];
import { NATIVE_WEAPON_MENU, QIANKUN_MODE_NAMES } from './native-weapon-menu.js';
import { DEFAULT_NATIVE_WEAPON_APPEARANCES, NATIVE_WEAPON_APPEARANCES, nativeWeaponAppearance, nativeWeaponAppearanceName, normalizeNativeWeaponAppearances } from './native-weapon-appearances.js';
import { renderNativeMoveGuide } from './native-move-guide.js';
import { SNOW_CITY_MAP } from './snow-city-map.js';
import { QIYUN_MAP } from './qiyun-map.js';
import { ZHAOXUAN_MAP } from './zhaoxuan-map.js';
import { DEFAULT_TRAINING_DIFFICULTY, DEFAULT_TRAINING_MAP, trainingLoadout, TRAINING_RAGE_DEFAULT_VERSION, trainingInfiniteRagePreference, TRAINING_ENEMY_COUNT, TRAINING_OPPONENTS, trainingEnemyCount, trainingOpponentSelection, trainingOpponentWeapons, trainingOpponentWeaponAppearances } from './training-settings.js';
import { battleMusic } from './battle-music.js';
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const icon = name => `<svg aria-hidden="true"><use href="#i-${name}"/></svg>`;
const maps={sifang:{name:'四方阵',english:'THE FOUR SQUARES',poem:'方寸之间，自有天地。'},cave:{name:'钟乳洞',english:'LIMESTONE CAVERN',poem:'一轮星转，万壑潮生。',detail:'天枢水宫 · 神鸟镇潭',available:true},forge:IRON_PRISON_MAP};
maps[SNOW_CITY_MAP.id] = SNOW_CITY_MAP;
maps[MINGSHA_MAP.id] = MINGSHA_MAP;
maps[QIYUN_MAP.id] = QIYUN_MAP;
maps[ZHAOXUAN_MAP.id] = ZHAOXUAN_MAP;
maps[SPRING_MAP.id] = SPRING_MAP;
maps[VERMILION_MAP.id] = VERMILION_MAP;
for(const mission of NATIVE_MISSIONS)maps[mission.mapId]??={name:mission.name,english:'ORIGINAL MISSION · '+mission.id.toUpperCase(),poem:'原版单机任务'};
maps[SULFUR_MAP.id] = SULFUR_MAP;
maps.sn01 = maps.cave;
maps[GORGE_MAP.id] = GORGE_MAP;
maps[JINHUA_MAP.id] = JINHUA_MAP;
maps[FEIPENG_MAP.id] = FEIPENG_MAP;
maps[IMPERIAL_MAP.id] = IMPERIAL_MAP;
maps[LAST_STAND_MAP.id] = LAST_STAND_MAP;
maps[IRON_PRISON_MAP.id] = IRON_PRISON_MAP;
const BAGUA_DETAIL='山巅演武 · 太极石阵';
const FEATURED_MAP_IDS=FEATURED_MAPS.map(map=>map.id);
// 清单（original-manifest.js）是异步读的：先给置顶战场一份兜底文案，清单就绪后会被覆盖，
// 这样默认战场在首页/演武一打开就能选中，不至于点不动。
for(const [id,info] of Object.entries({
  'sn06bg':{name:'云海晨光 · 玄玉八卦台',english:'ORIGINAL MAP · TAICHI STONE RING',poem:'一阴一阳，阵在其中。',detail:BAGUA_DETAIL,available:true,variant:true},
}))maps[id]??=info;
const weapons=NATIVE_WEAPON_MENU;
let prefs={mouseSensitivity:MOUSE_SENSITIVITY.defaultValue,showFps:false,frameLimit:DEFAULT_BATTLE_FPS,weapon:'sword',map:DEFAULT_TRAINING_MAP,character:0,characterAppearance:DEFAULT_CHARACTER_APPEARANCE,characterSelected:false,swordAppearanceSelected:false,swordStyle:'original',spearStyle:'original',weaponAppearances:{...DEFAULT_NATIVE_WEAPON_APPEARANCES},mission:NATIVE_MISSIONS[0].id,missionWeapon:'',completedMissions:[],difficulty:DEFAULT_TRAINING_DIFFICULTY,enemyCount:TRAINING_ENEMY_COUNT.defaultValue,enemyOpponents:[],enemyWeapons:{},enemyWeaponAppearances:{},trainingMusic:'',infiniteRage:true,muted:true,quality:mobileGraphics?'low':'high',showMobileQuality:true,best:0};
let hasSavedWeaponAppearances=false;
try{const p=JSON.parse(localStorage.getItem('meteor-web-original-v2')||'{}');hasSavedWeaponAppearances=!!p.weaponAppearances&&typeof p.weaponAppearances==='object';for(const k of ['mouseSensitivity','showFps','frameLimit','weapon','character','characterAppearance','characterSelected','swordAppearanceSelected','swordStyle','spearStyle','weaponAppearances','mission','missionWeapon','completedMissions','enemyCount','enemyOpponents','enemyWeapons','enemyWeaponAppearances','trainingMusic','infiniteRage','muted','quality','showMobileQuality','best'])if(p[k]!==undefined)prefs[k]=p[k];prefs.difficulty=p.trainingDifficulty??DEFAULT_TRAINING_DIFFICULTY;prefs.infiniteRage=trainingInfiniteRagePreference(p);}catch{}

if(typeof prefs.weapon !== 'string' || !Object.hasOwn(weapons,prefs.weapon))prefs.weapon='sword';if(!['normal','hard'].includes(prefs.difficulty))prefs.difficulty=DEFAULT_TRAINING_DIFFICULTY;
prefs.quality = pictureQuality(prefs.quality);
prefs.frameLimit = battleFrameLimit(prefs.frameLimit);
prefs.showMobileQuality = prefs.showMobileQuality !== false;
const savedPlayer = savedBattleCharacterSelection(prefs);
const migratedPlayer = prefs.characterAppearance !== savedPlayer.characterAppearance;
if (prefs.characterAppearance === 'original' && NATIVE_CHARACTERS[prefs.character]?.replacement === savedPlayer.characterAppearance) prefs.characterSelected = true;
Object.assign(prefs, savedPlayer);
prefs.weaponAppearances=normalizeNativeWeaponAppearances(hasSavedWeaponAppearances?prefs.weaponAppearances:null,{sword:prefs.swordStyle,spear:prefs.spearStyle});
prefs.swordStyle=prefs.weaponAppearances.sword;prefs.spearStyle=prefs.weaponAppearances.spear;
prefs.infiniteRage=prefs.infiniteRage===true;
prefs.mouseSensitivity=mouseSensitivity(prefs.mouseSensitivity);
prefs.enemyCount = trainingEnemyCount(prefs.enemyCount);
const savedOpponents = trainingOpponentSelection(prefs.enemyOpponents, prefs.enemyCount).map(option => option.key);
const migratedOpponents = Array.isArray(prefs.enemyOpponents) && prefs.enemyOpponents.some((key, i) => key !== savedOpponents[i]);
prefs.enemyOpponents = savedOpponents;
prefs.enemyWeapons = trainingOpponentWeapons(prefs.enemyWeapons, prefs.enemyOpponents);
prefs.enemyWeaponAppearances = trainingOpponentWeaponAppearances(prefs.enemyWeaponAppearances, prefs.enemyOpponents, prefs.enemyWeapons);
if(typeof prefs.missionWeapon!=='string'||!Object.hasOwn(weapons,prefs.missionWeapon))prefs.missionWeapon='';
const appearanceURL = new URL(location.href);
const linkedAppearance = resolveCharacterAppearance(appearanceURL.searchParams.get('appearance'));
if (linkedAppearance !== null) {
  if (Object.hasOwn(NATIVE_APPEARANCES, linkedAppearance)) {
    Object.assign(prefs, battleCharacterSelection({ character: 0, characterAppearance: linkedAppearance }), { characterSelected: true });
  }
  appearanceURL.searchParams.delete('appearance');
  history.replaceState(null, '', appearanceURL.pathname + appearanceURL.search + appearanceURL.hash);
}
const save=()=>{prefs.swordStyle=prefs.weaponAppearances.sword;prefs.spearStyle=prefs.weaponAppearances.spear;try{const {map,difficulty,...savedPrefs}=prefs; localStorage.setItem('meteor-web-original-v2',JSON.stringify({...savedPrefs,trainingDifficulty:difficulty,trainingRageDefault:TRAINING_RAGE_DEFAULT_VERSION}));}catch{}};
if(!missionById(prefs.mission))prefs.mission=NATIVE_MISSIONS[0].id;
prefs.completedMissions=allMissions.filter(m=>Array.isArray(prefs.completedMissions)&&prefs.completedMissions.includes(m.id)).map(m=>m.id);
let currentMode='training',currentMissionId=prefs.mission,currentLowBandwidth=false;
let matchMapLabel='', latestHud=null;
let dialogueTimer=null,dialogueQueue=[];
let loadingMatch=false,characterSelectionBusy=false;
let game,running=false,paused=false,ended=false,modalKind='',toastTimer,announcementTimer,lockHintTimer,hitTimer,damageTimer,lastCombo=0,lastHp=100;
let modelViewer=null;
let touchControls;
let nativeCombat=null,menuSnapshots,gamePromise;
function displayScenery(id){
  if (!gallery.open) return;
  const currentDot=$$('.scenery-dot').find(button=>button.dataset.scenery===id);
  currentDot?.scrollIntoView({block:'nearest',inline:'nearest'});
  const selected=canonicalMap(prefs.map),image=sceneryImage(id);
  if(image)$('#lobby').style.setProperty('--selected-map-image',`url("${image}")`);else $('#lobby').style.removeProperty('--selected-map-image');
  const info=maps[id]||maps[prefs.map];$('#menu-map-name').textContent=info.name;$('#menu-map-poem').textContent=info.poem||'';
  $('#menu-map-state').textContent=id===selected?'当前战场':'江湖巡游';
  $$('.scenery-dot').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.scenery===id)));
}
// Reorder existing nodes, keeping the selected button and its listeners.
for(const [parent,key] of [['.arena-grid','map'],['.scenery-dots','scenery']]){
  const container=$(parent);
  const pins=FEATURED_MAP_IDS.map(id=>container?.querySelector('[data-'+key+'="'+id+'"]')).filter(Boolean);
  container?.prepend(...pins);
}
// Loading the landscape gallery is optional. The home painting never starts a map download.
const gallery=$('#moon-gallery');
const scenery=new SceneryCarousel({show:displayScenery,active:()=>gallery.open&&!running&&!document.hidden});
function syncScenery(){
  scenery.stop();
  if(gallery.open&&!running&&!loadingMatch&&!document.hidden)scenery.start(canonicalMap(prefs.map));
}
$('[data-gallery]').addEventListener('click',()=>{ gallery.showModal(); syncScenery(); });
gallery.addEventListener('close',()=>scenery.stop());
gallery.addEventListener('click',event=>{if(event.target===gallery){
  const box=gallery.getBoundingClientRect();
  if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)gallery.close();
}});

const modes=$$('.moon-modes > :is(button,a)');
const defaultMode=$('.moon-modes > .moon-mode.active');
function highlightMode(index){
  $('.moon-modes').style.setProperty('--row',index);
  modes.forEach((button,i)=>button.classList.toggle('active',i===index));
}
modes.forEach((button,i)=>{
  button.addEventListener('mouseenter',()=>{if(matchMedia('(hover: hover)').matches)highlightMode(i)});
  button.addEventListener('focus',()=>highlightMode(i));
});
const extraLinks=$('.moon-more');
document.addEventListener('click',event=>{
  if (extraLinks.open && !event.target.closest('.moon-more summary')) extraLinks.open=false;
});
document.addEventListener('keydown',event=>{
  if(event.defaultPrevented || $('.desktop-download.is-open'))return;
  if(extraLinks.open&&event.key==='Escape'){event.preventDefault();extraLinks.open=false;extraLinks.querySelector('summary').focus();return;}
  if(running||loadingMatch||lobbyPage!=='home'||modal.open||gallery.open||extraLinks.open||event.defaultPrevented)return;
  if(!['ArrowUp','ArrowDown'].includes(event.key)||event.altKey||event.ctrlKey||event.metaKey)return;
  event.preventDefault();
  const index=modes.findIndex(button=>button.classList.contains('active'));
  modes[(index+(event.key==='ArrowDown'?1:-1)+modes.length)%modes.length].focus();
});
const portraitAppearances = new Set(FEATURED_APPEARANCES.filter(hasFighterCard));
const fighterPortrait = id => {
  const revision = NATIVE_APPEARANCES[id]?.assetRevision;
  return `./assets/menu/fighter-cards/${id}.webp${revision ? `?v=${revision}` : ''}`;
};
function fighterPhotoHTML(id, name) {
  const caption = name ? `<span class="fighter-name">${name}</span>` : '';
  return `<span class="fighter-photo" data-portrait="${id}"><img src="${fighterPortrait(id)}" alt="" loading="lazy" draggable="false"></span>${caption}`;
}
function fighterChoicesHTML(choices, getAppearance, render) {
  const photos = [], regular = [];
  for (const choice of choices) {
    const photo = portraitAppearances.has(getAppearance(choice));
    (photo ? photos : regular).push(render(choice, photo));
  }
  const gallery = photos.length ? `<div class="fighter-gallery">${photos.join('')}</div>` : '';
  return gallery + regular.join('');
}
// Locally generated portraits are optional. Keep selection usable without them.
document.addEventListener('error', event => {
  const image = event.target;
  if (image.id === 'character-preview') {
    image.hidden = true;
    delete image.parentElement.dataset.portrait;
  } else if (image.matches?.('.fighter-photo > img')) {
    const frame = image.parentElement;
    frame.textContent = appearanceCharacterSeal(0, frame.dataset.portrait);
  }
}, true);
function updateLoadoutPreview(player = trainingLoadout(prefs)) {
  const portrait = $('#character-preview');
  const id = player.characterAppearance;
  const photo = portraitAppearances.has(id);
  const source = photo ? fighterPortrait(id) : id === 'original' ? NATIVE_CHARACTERS[player.character]?.portrait : null;
  const frame = portrait.parentElement;
  delete frame.dataset.portrait;
  frame.removeAttribute('title');
  if (source && lobbyPage === 'prep') {
    portrait.alt = appearanceCharacterName(player.character, id);
    if (photo) {
      frame.dataset.portrait = id;
      frame.title = portrait.alt;
    }
    if (portrait.getAttribute('src') !== source || portrait.hidden) portrait.src = source;
    portrait.hidden = false;
  } else {
    portrait.hidden = true;
    portrait.removeAttribute('src');
  }
}

function applyWeaponAppearancePreferences(instance, loadout){
  for(const [weapon,appearance] of Object.entries(loadout.weaponAppearances))instance.setWeaponAppearance(weapon,appearance);
}

function releaseMenuSnapshots() {
  modelViewer?.dispose();
  modelViewer = null;
  scenery.stop();
  menuSnapshots?.clear();
}

function selectMenuWeapon(name) {
  if (running || !Object.hasOwn(weapons, name)) return;
  prefs.weapon = name;
  save();
  updateSelection();
}

const desktopClient = window.meteorDesktop;
// A newer download does not change the version currently running.
const installedVersion = desktopClient?.isDesktop && desktopClient.info?.version;
const gameVersion = 'v' + (/^\d+\.\d+\.\d+$/.test(installedVersion) ? installedVersion : $('meta[name="game-version"]').content);
for (const label of $$('[data-game-version]')) label.textContent = gameVersion;
const updateButton = desktopClient?.isDesktop && typeof desktopClient.checkForUpdates === 'function'
  ? `<button type="button" class="desktop-check-update" data-check-update>
       <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 10a8.2 8.2 0 0 0-14-4L3 9m0-5v5h5M4 14a8.2 8.2 0 0 0 14 4l3-3m0 5v-5h-5"/></svg>
       <span data-en="Check for updates">检查更新</span>
     </button>` : '';
if (desktopClient?.isDesktop) {
  $('.moon-footer .home-version').insertAdjacentHTML('afterend', `
    <span class="desktop-updates">
      ${updateButton}
      <a href="https://linfengya.cn/files/devlog" target="_blank" rel="noopener noreferrer" data-en="Update history">更新记录</a>
    </span>`);
}

async function checkDesktopUpdates(button) {
  if (button.disabled) return;
  button.disabled = true;
  try {
    // The desktop bridge owns the progress, result and download dialog.
    await desktopClient.checkForUpdates();
  } catch {
    toast('检查更新失败，请稍后重试');
  } finally {
    button.disabled = false;
  }
}

const debuggerKey = 'meteor-game-debugger-v1';
const debuggerRequested = new URLSearchParams(location.search).get('debugger') === 'true';
const showDeveloperSettings = desktopClient?.isDesktop
  ? desktopClient.info.hasGameDebugger
  : ['localhost','127.0.0.1','[::1]'].includes(location.hostname);
function savedDebuggerMode() {
  if (!showDeveloperSettings) return false;
  if (desktopClient?.isDesktop) return desktopClient.info.gameDebugger === true;
  try { return localStorage.getItem(debuggerKey) === '1'; } catch { return false; }
}
let debuggerEnabled = debuggerRequested || savedDebuggerMode();
let updatingDebugger = false;

async function debuggerInstaller() {
  const tools = new URL('./debugger/tools.js?v=developer-shots-1', import.meta.url);
  const { installDebugger } = await import(tools.href);
  if (!installDebugger) throw new Error('缺少游戏调试模块');
  return installDebugger;
}
function attachDebugger(instance, installDebugger) {
  if (!debuggerEnabled || instance.disposed || instance.debugTools) return;
  installDebugger(instance, {
    active: () => debuggerEnabled && running && !loadingMatch && currentMode !== 'network' && !modal.open,
    pauseKeyAvailable: () => !Object.values(keyBindings).some(keys=>keys.includes('KeyP')),
    pause(value, keepMouse) { paused = value; instance.pause(value, {keepMouse}); },
    toast
  });
}

function developerSettingsHTML() {
  return `<form id="developer-settings" class="developer-settings">
    <p>仅限自由演武和单机任务。开启状态保存在本机，重启后仍然有效。</p>
    ${debuggerEnabled
      ? '<div class="developer-actions"><strong>已开启</strong><button class="secondary-button" type="submit">关闭开发者模式</button></div>'
      : '<label for="developer-command">开发者指令</label><div class="developer-actions"><input id="developer-command" name="command" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" required maxlength="48" placeholder="请输入指令" aria-describedby="developer-feedback"><button class="primary-button" type="submit">开启</button></div>'}
    <p id="developer-feedback" role="status"></p>
    ${debuggerEnabled ? '<p class="developer-keys"><kbd>L</kbd> 招式演示　<kbd>O</kbd> 自由飞行　<kbd>H</kbd> 飞行时选择镜头预设</p>' : ''}
  </form>`;
}

document.addEventListener('submit', async event => {
  const form = event.target;
  if (form.id !== 'developer-settings') return;
  event.preventDefault();
  if (!showDeveloperSettings || updatingDebugger) return;
  const field = form.elements.namedItem('command');
  const feedback = form.querySelector('[role=status]');
  const enable = !!field;
  if (enable && field.value.trim() !== 'debugger') {
    feedback.textContent = '指令不正确，请重新输入。';
    field.addEventListener('input', () => { feedback.textContent = ''; }, {once:true});
    field.select();
    return;
  }
  updatingDebugger = true;
  const button = form.querySelector('button');
  button.disabled = true;
  let errorText = '调试工具加载失败，请检查客户端文件是否完整。';
  try {
    const install = enable ? await debuggerInstaller() : null;
    errorText = '无法保存设置，请检查本机存储权限。';
    if (desktopClient?.isDesktop) {
      if (!await desktopClient.setGameDebugger(enable)) throw new Error('写入失败');
    } else if (enable) localStorage.setItem(debuggerKey,'1');
    else localStorage.removeItem(debuggerKey);
    debuggerEnabled = enable;
    if (enable && game) attachDebugger(game,install);
    if (!enable) {
      game?.debugTools?.uninstall();
      if (debuggerRequested) {
        const url = new URL(location.href);
        url.searchParams.delete('debugger');
        history.replaceState(history.state,'',url);
      }
    }
    if (settingsTab==='developer' && (modalKind==='settings' || !running && lobbyPage==='settings')) openModal('settings');
  } catch (error) {
    feedback.textContent = errorText;
    console.info(errorText, error.message);
  } finally {
    updatingDebugger = false;
    button.disabled = false;
  }
});

function needsGraphicsReload() {
  return mobileGraphics ? mobileTextureQuality !== prefs.quality : desktopLiteGraphics !== (prefs.quality === 'ultra-low');
}

async function ensureGame() {
  // A map, character or equipment preview may still hold the previous tier.
  // Only rebuild at a preview/match boundary, never while playing the round.
  if (needsGraphicsReload() && !game && gamePromise) await gamePromise;
  if (needsGraphicsReload()) {
    menuSnapshots?.clear();
    menuSnapshots = null;
    game?.dispose({ discardGraphics: !mobileGraphics });
    game = gamePromise = null;
    if (mobileGraphics) setMobileTextureQuality(prefs.quality);
    else {
      // WebGL context attributes (including MSAA) are fixed on first use.
      // A new renderer on the old canvas would silently reuse the old context.
      const canvas = $('#world');
      const next = canvas.cloneNode(false);
      next.removeAttribute('width');
      next.removeAttribute('height');
      canvas.replaceWith(next);
      setDesktopLiteGraphics(prefs.quality === 'ultra-low');
    }
  }
  gamePromise ||= import('./engine.js').then(async ({ MeteorGame }) => {
    if (loadingMatch) updateMatchLoad('正在准备资源清单和战斗数据…', 1);
    const instance = new MeteorGame($('#world'), { onUpdate: updateHUD, onEvent: handleEvent, onEnd: handleEnd, deferWorld: true });
    instance.translate=t;
    try {
      await instance.ready;
      if (debuggerEnabled) {
        try {
          attachDebugger(instance, await debuggerInstaller());
        } catch (error) {
          console.info('本地调试工具不可用，继续正常游戏。', error.message);
        }
      }
      instance.setKeyBindings(keyBindings);
      instance.setMouseSensitivity(prefs.mouseSensitivity);
      instance.setFrameLimit(prefs.frameLimit);
      instance.frameOverlay.setVisible(false);
      instance.setMuted(prefs.muted);
      instance.setQuality(prefs.quality);
      nativeCombat = instance.combatData;
      game = instance;
      return instance;
    } catch (error) {
      instance.dispose();
      throw error;
    }
  }).catch(error => { gamePromise = null; throw error; });
  return gamePromise;
}

let guideWeapon='sword',lobbyPage='home',settingsTab='picture';
const characterSelectionLocked = () => running && currentMode !== 'training';

let originalManifest=null;
const readyAppearances=new Set(['original']);
function markAppearanceUnavailable(id){
  readyAppearances.delete(id);const option=$('#character-appearance')?.querySelector(`option[value="${id}"]`);
  if(option){option.disabled=true;option.textContent=appearanceDetails(id).title+' · 载入失败，刷新重试';}
}
let appearanceChecks, mapListPromise, weaponDetailsPromise;
function checkAppearanceOptions() {
  appearanceChecks ||= Promise.all(Object.entries(NATIVE_APPEARANCES).filter(([, descriptor]) => descriptor.assetPath).map(async ([id, descriptor]) => {
    try {
      const response = await fetch(new URL('manifest.json', new URL(descriptor.assetPath, import.meta.url)));
      if (!response.ok) return;
      const manifest = await response.json();
      if (manifest.characterId === descriptor.characterId && (manifest.appearance === undefined || manifest.appearance === id) &&
        manifest.complete !== false && manifest.completeness?.faceGeometry !== false) readyAppearances.add(id);
      refreshCharacterOptions();
    } catch (error) { console.warn('人物清单读取失败', error); }
  }));
  return appearanceChecks;
}

// Variants reuse a retail scene; the manifest states what was actually changed
// so a card never advertises a texture rework the map does not ship.
const variantDetail = map => map.materialPreset === 'bagua' ? BAGUA_DETAIL : map.variantPresentation?.label || '原版场景 · 复用原图';

function loadMapList() {
  mapListPromise ||= import('./original-manifest.js').then(({ loadOriginalManifest }) => loadOriginalManifest()).then(data => {
    originalManifest = data;
    for (const map of data.maps || []) maps[map.id] = map.variantOf
      ? { name: map.name || map.id.toUpperCase(), english: map.variantPresentation?.english || 'ORIGINAL MAP · ' + map.id.toUpperCase(), poem: map.variantPresentation?.poem || '故地重游，原样重逢。', detail: variantDetail(map), available: map.available !== false, variant: true }
      : { name: map.name || map.id.toUpperCase(), english: 'ORIGINAL MAP · ' + map.id.toUpperCase(), poem: '故地重游，原样重逢。', available: map.available !== false };
    maps[SNOW_CITY_MAP.id] = SNOW_CITY_MAP;
    maps[MINGSHA_MAP.id] = MINGSHA_MAP;
    maps[SULFUR_MAP.id] = SULFUR_MAP;
    maps.sn01 = maps.cave;
    maps[GORGE_MAP.id] = GORGE_MAP;
    maps[JINHUA_MAP.id] = JINHUA_MAP;
    maps[FEIPENG_MAP.id] = FEIPENG_MAP;
    maps[IMPERIAL_MAP.id] = IMPERIAL_MAP;
    maps[LAST_STAND_MAP.id] = LAST_STAND_MAP;
    maps[IRON_PRISON_MAP.id] = IRON_PRISON_MAP;
    renderArenaMaps();
    renderTrainingMusic();
    updateSelection();
    if (!running && lobbyPage === 'prep') syncMusic();
    if (modal.open && modalKind === 'maps') renderMapOptions();
  }).catch(error => { mapListPromise = null; throw error; });
  return mapListPromise;
}

function loadWeaponDetails() {
  weaponDetailsPromise ||= import('./native-combat.js').then(m => m.loadNativeCombat()).then(data => {
    nativeCombat = data;
    if (modal.open && modalKind === 'weapons') renderDialog('weapons', weaponsHTML());
  }).catch(error => { weaponDetailsPromise = null; console.warn('原版招式表暂未加载', error); });
}

function renderTrainingMusic() {
  const select = $('#training-music');
  select.options.length = 1;
  for (const { id, url, name: trackName, mapNames } of originalManifest?.sounds?.music ?? []) {
    if (!id || !url) continue;
    const name = id.startsWith('qiyetingxue-') ? `七夜听雪 · ${id.slice('qiyetingxue-'.length).toUpperCase()}` : (({menu:'大厅主题', ending:'结局 · Ending', theend:'片尾 · TheEnd'})[id] || `原版配乐 · ${id.toUpperCase()}`);
    select.add(new Option(trackName ? `${mapNames?.join('／') || '宿仇4'} · ${trackName.replace(/^宿仇4 · /, '')}` : name, id));
  }
  select.value = [...select.options].some(option => option.value === prefs.trainingMusic) ? prefs.trainingMusic : '';
  select.disabled = select.options.length === 1;
}
const music=new Audio();music.loop=true;music.volume=.18;music.preload='none';let musicTrack='';
const confirmationSound=new Audio(new URL('./assets/original/sounds/effects/ok.wav',import.meta.url).href);
confirmationSound.preload='auto';confirmationSound.volume=.5;
function playConfirmation(){
  if(prefs.muted||document.hidden)return;
  try{confirmationSound.currentTime=0;confirmationSound.play().catch(()=>{});}catch{}
}
function syncMusic(){
  confirmationSound.muted=!!prefs.muted;
  if(prefs.muted||document.hidden)confirmationSound.pause();
  const catalog = (running ? game?.manifest?.sounds?.music : null) || originalManifest?.sounds?.music;
  const useTrainingMusic = running ? currentMode === 'training' : lobbyPage === 'prep';
  const selectedTrack = useTrainingMusic && prefs.trainingMusic ? catalog?.find(track => track.id === prefs.trainingMusic)?.url : null;
  const mission = currentMode === 'story' ? missionById(currentMissionId) : null;
  const track = selectedTrack || (running ? battleMusic(game?.currentMap?.id, catalog, mission?.music) : 'sounds/music/menu.mp3');
  if (!track) { music.pause(); return; }
  if (musicTrack !== track) { musicTrack = track; music.src = './assets/original/' + track; }
  if (prefs.muted || document.hidden) music.pause();
  else music.play().catch(() => {});
}
let priorFocus=null;
const modal=$('#modal');
modal.addEventListener('close', () => {
  if (modal.open) return;
  modelViewer?.dispose();
  modelViewer = null;
  modal.classList.remove('model-viewer-dialog');
  delete modal.dataset.kind;
  modal.removeAttribute('aria-labelledby');
  modal.removeAttribute('aria-describedby');
  syncScenery();
});
scenery.setPaused(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
if(scenery.paused){const control=$('[data-scenery-action="pause"]');control.setAttribute('aria-pressed','true');control.setAttribute('aria-label','播放背景轮换');control.textContent='▶';}
const toast=(text,duration=2800)=>{clearTimeout(toastTimer);$('#toast').textContent=text;$('#toast').classList.add('show');toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),duration);};
const announce=(text,ms=2300)=>{clearTimeout(announcementTimer);$('#game-announcement').textContent=text;$('#game-announcement').style.opacity=1;announcementTimer=setTimeout(()=>$('#game-announcement').style.opacity=0,ms);};
// 锁定相关提示只走战况栏下方的小字，不进画面中央的大字公告。
const showLockHint=(text,ms=1800)=>{const hint=$('#lock-hint');if(!hint)return;clearTimeout(lockHintTimer);if(hint.textContent!==text)hint.textContent=text;hint.classList.add('show');lockHintTimer=setTimeout(()=>hint.classList.remove('show'),ms);};
function clearDialogue(){clearTimeout(dialogueTimer);dialogueTimer=null;dialogueQueue=[];$('#mission-dialogue').classList.add('hidden');}
function clearCombatFeedback(){reviveHint.hidden=true;clearTimeout(hitTimer);clearTimeout(announcementTimer);clearTimeout(lockHintTimer);$('#hit-feedback').textContent='';$('#hit-feedback').style.opacity=0;$('#game-announcement').textContent='';$('#game-announcement').style.opacity=0;const lockHint=$('#lock-hint');if(lockHint){lockHint.textContent='';lockHint.classList.remove('show');}$('#combo-feedback').textContent='';$('#combo-feedback').dataset.command='';clearTimeout(damageTimer);$('#game-hud').classList.remove('damage-flash');$('#enemy-status').classList.add('hidden');$('#pickup-hint').classList.add('hidden');$('#musket-reticle').classList.add('hidden');}
function nextDialogue(){
  if(!running){clearDialogue();return;}
  if(paused){dialogueTimer=setTimeout(nextDialogue,250);return;}
  const line=dialogueQueue.shift();if(!line){dialogueTimer=null;$('#mission-dialogue').classList.add('hidden');return;}
  $('#dialogue-speaker').textContent=line.speaker||'';$('#dialogue-text').textContent=line.text||'';$('#mission-dialogue').classList.remove('hidden');
  dialogueTimer=setTimeout(nextDialogue,Math.max(2000,Math.min(10000,(Number(line.duration)||4)*1000)));
}
function showDialogue(line){
  dialogueQueue.push(line);
  if (!dialogueTimer && !(desktopClient?.isDesktop && loadingMatch)) nextDialogue();
}
let matchLoadStartedAt = null, matchLoadTimer, matchLoadGeneration = 0;
function renderMatchLoadStep() {
  const progress = $('#load-progress');
  const step = Math.min(progress.value + 1, progress.max);
  const elapsed = matchLoadStartedAt === null ? 0 : Math.floor((performance.now() - matchLoadStartedAt) / 1000);
  $('#load-step').textContent = `第 ${step} / ${progress.max} 步 (加载已耗时 ${elapsed} 秒)`;
}
function updateMatchLoad(text, completedSteps) {
  $('#load-status').textContent = text;
  $('#load-progress').value = completedSteps;
  renderMatchLoadStep();
}
function matchLoading(active) {
  if (active !== loadingMatch) {
    loadingMatch = active;
    $('#load-screen').classList.toggle('hidden', !active);
    if (active) {
      matchLoadStartedAt = performance.now();
      renderMatchLoadStep();
      matchLoadTimer = setInterval(renderMatchLoadStep, 1000);
    } else {
      clearInterval(matchLoadTimer);
      matchLoadStartedAt = null;
    }
  }
  for (const button of [$('#start-game'), $('#start-low-bandwidth')]) button.disabled = active || characterSelectionBusy;
}
function renderArenaMaps(){
  const grid=$('.arena-grid');if(!grid||!originalManifest)return;
  grid.querySelectorAll('[data-generated-map]').forEach(node=>node.remove());
  for(const map of originalManifest.maps||[]){
    // 置顶卡片和经典四方阵在首页清单加载前即可选择。
    if(['sn06',...FEATURED_MAP_IDS].includes(map.id))continue;
    const button=document.createElement('button');button.className='arena-card arena-card-extra';button.dataset.map=map.id;button.dataset.generatedMap='true';button.disabled=map.available===false;button.setAttribute('aria-pressed','false');
    const number=document.createElement('span');number.className='arena-number';number.textContent=map.id.toUpperCase();
    const label=document.createElement('span');label.className='arena-label';const title=document.createElement('strong');title.textContent=map.name||map.id.toUpperCase();const detail=document.createElement('small');detail.textContent=map.available===false?'原文件数据异常 · 暂不可用':map.sourceGame==='suchou4'?'宿仇4 · 原包场景':map.variantOf?variantDetail(map):map.community?'社区地图 · 非原版场景':map.name?'原版战场':'原版战场 · 名称待核实';label.append(title,detail);
    button.append(number,label);grid.append(button);
  }
}
const canonicalMap=id=>({sifang:'sn06',cave:'sn01',forge:'sn10'}[id]||id);
function updateEnemyCount() {
  const input = $('#training-enemy-count');
  const label = `${prefs.enemyCount} 名`;
  input.value = prefs.enemyCount;
  input.setAttribute('aria-valuetext', label);
  $('#training-enemy-value').value = label;
  updateTrainingOpponents();
}
let opponentTab='featured',opponentQuery='';
const opponentOptionsByKey=new Map([...TRAINING_OPPONENTS.featured,...TRAINING_OPPONENTS.original].map(option=>[option.key,option]));
const trainingOpponentName=option=>appearanceCharacterName(option.character,option.characterAppearance);
function renderTrainingOpponents() {
  for (const [group, options] of Object.entries(TRAINING_OPPONENTS)) {
    const count = $(`[data-opponent-count="${group}"]`);
    if (count) count.textContent = String(options.length);
  }
  for (const tab of $$('[data-opponent-tab]')) tab.setAttribute('aria-pressed', String(tab.dataset.opponentTab === opponentTab));
  const grid = $('#training-opponent-grid');
  if (!grid) return;
  const query = opponentQuery.trim().toLowerCase();
  const visible = (TRAINING_OPPONENTS[opponentTab] || []).filter(option => !query || [trainingOpponentName(option),t(trainingOpponentName(option))].some(name=>name.toLowerCase().includes(query)));
  grid.innerHTML = visible.length
    ? fighterChoicesHTML(visible, option => option.characterAppearance, (option, photo) => {
      const {character, characterAppearance: id, key} = option;
      const name = trainingOpponentName(option);
      return `<button type="button" class="opponent-card${photo ? ' fighter-card' : ''}" data-opponent-key="${key}" data-appearance="${id}" aria-pressed="false" aria-label="${name}">
        ${photo ? fighterPhotoHTML(id, name) : `<span class="opponent-seal" aria-hidden="true">${appearanceCharacterSeal(character, id)}</span><span class="opponent-name">${name}</span>`}
        <span class="opponent-check" aria-hidden="true">✓</span>
      </button>`;
    })
    : '<p class="opponent-empty">未找到匹配的对手</p>';
  updateTrainingOpponents();
}
function opponentAppearanceOptionsHTML(weapon, chosen) {
  if (!weapon || !Object.hasOwn(weapons, weapon)) return '<option value="original">默认皮肤</option>';
  return NATIVE_WEAPON_APPEARANCES[weapon].map(option =>
    `<option value="${option.id}"${chosen === option.id ? ' selected' : ''}>${option.name}</option>`).join('');
}
function trainingOpponentRosterHTML(keys) {
  if (!keys.length) return `<p class="opponent-roster-empty">${prefs.enemyCount ? '尚未指定对手，空余名额将随机抽取。' : '敌人数为 0，本轮独自演武。'}</p>`;
  return keys.map(key => {
    const option = opponentOptionsByKey.get(key);
    if (!option) return '';
    const name = trainingOpponentName(option), chosen = prefs.enemyWeapons[key] || '';
    const chosenAppearance = chosen ? (prefs.enemyWeaponAppearances[key] || 'original') : 'original';
    const choices = '<option value="">默认兵器</option>' + Object.entries(weapons).map(([id, item]) => `<option value="${id}"${chosen === id ? ' selected' : ''}>${item.name}</option>`).join('');
    return `<div class="opponent-slot" data-opponent-slot="${key}">
      ${portraitAppearances.has(option.characterAppearance) ? fighterPhotoHTML(option.characterAppearance) : `<span class="opponent-slot-seal" aria-hidden="true">${appearanceCharacterSeal(option.character, option.characterAppearance)}</span>`}
      <div class="opponent-slot-head"><span class="opponent-slot-name">${name}</span><button type="button" class="opponent-remove" data-remove-opponent="${key}" aria-label="移除对手 ${name}">×</button></div>
      <div class="opponent-slot-loadout">
        <select class="opponent-weapon-select" data-opponent-weapon="${key}" aria-label="为 ${name} 选择兵器">${choices}</select>
        <select class="opponent-appearance-select" data-opponent-appearance="${key}" aria-label="为 ${name} 的${chosen ? weapons[chosen].name : '兵器'}选择皮肤"${chosen ? '' : ' disabled'}>${opponentAppearanceOptionsHTML(chosen, chosenAppearance)}</select>
      </div>
    </div>`;
  }).join('');
}
function pruneTrainingOpponentLoadout() {
  prefs.enemyWeapons = trainingOpponentWeapons(prefs.enemyWeapons, prefs.enemyOpponents);
  prefs.enemyWeaponAppearances = trainingOpponentWeaponAppearances(prefs.enemyWeaponAppearances, prefs.enemyOpponents, prefs.enemyWeapons);
}
function updateTrainingOpponents() {
  const selectedKeys = prefs.enemyOpponents.slice(0, prefs.enemyCount);
  const selected = new Set(selectedKeys);
  const remaining = prefs.enemyCount - selected.size;
  $('#training-opponent-summary').textContent = !prefs.enemyCount ? '独自演武 · 无对手' : selected.size ? `已选 ${selected.size} 名 · 随机 ${remaining} 名` : `全部随机 · ${remaining} 名`;
  const counter = $('#training-opponent-counter');
  if (counter) counter.textContent = `${selected.size} / ${prefs.enemyCount}`;
  const roster = $('#training-opponent-roster');
  if (roster) roster.innerHTML = trainingOpponentRosterHTML(selectedKeys);
  for (const card of $$('#training-opponent-grid .opponent-card')) {
    const key = card.dataset.opponentKey;
    const available = readyAppearances.has(card.dataset.appearance);
    const checked = selected.has(key);
    card.classList.toggle('selected', checked);
    card.setAttribute('aria-pressed', String(checked));
    card.disabled = !checked && (prefs.enemyCount === 0 || !available || remaining === 0);
    const reason = prefs.enemyCount === 0 ? '敌人数为 0' : !available ? '人物资源未就绪' : card.disabled ? '对手名额已满' : '';
    const name = portraitAppearances.has(card.dataset.appearance) ? trainingOpponentName(opponentOptionsByKey.get(key)) : '';
    card.title = [name, reason].filter(Boolean).join(' · ');
  }
}
// Appearance tiers describe visual effects only. No combat or save data depends on them.
const skinGrades = ['凡品', '精品', '珍品', '绝品'];
function skinArtwork({id, animated, festive}) {
  if (id.startsWith('butterfly-fbx-liuli-')) return [4, 'moon'];
  if (id.startsWith('meteor-')) return [4, 'meteor'];
  if (id.startsWith('butterfly-fbx-')) return [3, 'butterfly'];
  if (id === 'phoenix') return [2, 'feather'];
  if (animated) return [2, 'frost'];
  return [1, festive ? 'festive' : 'steel'];
}

function appearanceButton(option) {
  const [tier, motif] = skinArtwork(option);
  const crest = `<svg class="skin-crest" viewBox="0 0 64 64" aria-hidden="true"><use href="#skin-${motif}"/></svg>`;
  const foil = tier >= 3 ? `
    <svg class="skin-silk" viewBox="0 0 320 80" preserveAspectRatio="none"><use href="#skin-silk"/></svg>
    <svg class="skin-stars" viewBox="0 0 80 68"><use href="#skin-stars"/></svg>` : '';
  return `<button class="sword-style-card" type="button" data-weapon-appearance="${option.id}"
    data-tier="${tier}" data-motif="${motif}" title="${option.detail || ''}" aria-pressed="false">
    <span class="skin-foil" aria-hidden="true">${crest}${foil}</span>
    <span class="skin-layout">
      ${crest}
      <span class="skin-grade"><span>${skinGrades[tier-1]}</span><span class="skin-pips" aria-hidden="true">${'<i></i>'.repeat(tier)}</span></span>
      <strong>${option.name}</strong>
    </span>
    <span class="sword-style-status">${icon('check')}<span>已选</span></span>
  </button>`;
}

function updateWeaponAppearanceOptions(weapon, appearance){
  const group = $('#weapon-appearance-options');
  if (group.dataset.appearanceWeapon !== weapon) {
    group.dataset.appearanceWeapon = weapon;
    $('#weapon-appearance-heading').textContent = `${weapons[weapon].name}外观`;
    let collection;
    group.innerHTML = NATIVE_WEAPON_APPEARANCES[weapon].map(option => {
      const heading = option.collection && option.collection !== collection
        ? `<h4 class="weapon-appearance-group">${option.collection === 'festive' ? '圣诞动态' : '模型合集'}</h4>` : '';
      collection = option.collection;
      return heading + appearanceButton(option);
    }).join('');
  }
  for (const button of group.querySelectorAll('[data-weapon-appearance]')) {
    const selected = button.dataset.weaponAppearance === appearance;
    button.classList.toggle('selected', selected);
    button.setAttribute('aria-pressed', String(selected));
  }
}
function chooseWeaponAppearance(weapon, appearance){
  if (running || !nativeWeaponAppearance(weapon, appearance)) return;
  if (weapon === 'sword') prefs.swordAppearanceSelected = true;
  prefs.weaponAppearances[weapon] = appearance;
  save();
  updateSelection();
}
function trainingWeaponsHTML() {
  const equipped = selectedWeapon(game?.hero);
  const secondary = game?.weaponItems?.get(game.hero?.weapon2Id);
  const options = Object.entries(weapons).map(([id, weapon]) =>
    `<button type="button" class="weapon-option${equipped === id ? ' selected' : ''}" data-training-weapon="${id}" aria-pressed="${equipped === id}"${equipped === id ? ' autofocus' : ''}><span class="weapon-glyph" aria-hidden="true">${weapon.glyph}</span><strong>${weapon.name}</strong><span class="training-weapon-state">${equipped === id ? '已装备' : '装备'}</span></button>`);
  if (secondary?.available) options.unshift(`<button type="button" class="weapon-option" data-training-secondary="${secondary.itemId}"><span class="weapon-glyph" aria-hidden="true">副</span><strong>${secondary.name}</strong><span class="training-weapon-state">切换</span></button>`);
  return '<h2 class="modal-title" id="training-weapons-title">演武换兵器</h2>'
    + `<div class="weapon-options training-weapon-list" role="group" aria-labelledby="training-weapons-title">${options.join('')}</div><p id="training-equip-status" role="status"></p>`;
}
async function selectTrainingWeapon(selection) {
  if (modalKind !== 'training-weapons' || !running || currentMode !== 'training') return;
  const option = typeof selection === 'number' ? game.weaponItems.get(selection) : weapons[selection];
  if (!option?.name) return;
  const status = $('#training-equip-status');
  const buttons = $$('[data-training-weapon], [data-training-secondary]');
  const focused = document.activeElement;
  buttons.forEach(button => { button.disabled = true; });
  status.textContent = `正在换上${option.name}…`;
  try {
    if (!await game.selectTrainingWeapon(selection)) {
      status.textContent = '兵器读取失败，请重试';
      return;
    }
    if (running && currentMode === 'training') {
      prefs.weapon = selectedWeapon(game.hero); save();
      if (modalKind === 'training-weapons') closeModal();
    }
  } finally {
    buttons.forEach(button => { button.disabled = false; });
    if (modalKind === 'training-weapons') focused?.focus?.({ preventScroll: true });
  }
}
function syncRageSwitch(input, enabled) {
  input.checked = enabled;
  uiText($('#' + input.id + '-status'), enabled ? '已开启' : '已关闭');
}
function updateSelection(){
  const loadout = trainingLoadout(prefs);
  const { weapon, weaponAppearances } = loadout;
  const skin = nativeWeaponAppearanceName(weapon, weaponAppearances[weapon]);
  updateEnemyCount();
  syncRageSwitch($('#infinite-rage'), prefs.infiniteRage);
  $$('.arena-card').forEach(el=>{const selected=canonicalMap(el.dataset.map)===canonicalMap(loadout.map);el.classList.toggle('selected',selected);el.setAttribute('aria-pressed',String(selected));});
  $$('[data-weapon]').forEach(el=>{const selected=el.dataset.weapon===weapon;el.classList.toggle('selected',selected);el.setAttribute('aria-pressed',String(selected));});
  updateWeaponAppearanceOptions(weapon, weaponAppearances[weapon]);
  $('#sword-wardrobe-current').textContent='演武装备 · '+skin;
  $('#difficulty-label').textContent=prefs.difficulty==='hard'?'江湖高手':'江湖新手';
  if(gallery.open)displayScenery(canonicalMap(loadout.map));
  $('#scene-name').textContent=maps[loadout.map].name;$('#scene-english').textContent=maps[loadout.map].english;$('#scene-poem').textContent=maps[loadout.map].poem;
  $('#start-game small').textContent=maps[loadout.map]?.detail||'原版场景 · 招式演武';
  $$('.sound-toggle').forEach(el=>{el.innerHTML=icon(prefs.muted?'muted':'volume');el.setAttribute('aria-label',prefs.muted?'开启音效':'关闭音效');el.title=prefs.muted?'开启音效':'关闭音效';});
  if(!running)uiText($('#hud-weapon'),weapons[weapon].name);
  const name=appearanceCharacterName(loadout.character,loadout.characterAppearance),descriptor=NATIVE_APPEARANCES[loadout.characterAppearance];
  const missionPlayer = $('#mission-player-name');
  if (missionPlayer) missionPlayer.textContent = sideMission(currentMissionId) && !prefs.characterSelected ? '孟星魂' : appearanceCharacterName(prefs.character,prefs.characterAppearance);
  const appearanceApplies=descriptor?.characterId===loadout.character;
  $('#character-label').textContent=name+(appearanceApplies&&descriptor.assetPath?' · 模型外观':'');
  $('#appearance-label').textContent=appearanceApplies?appearanceDetails(loadout.characterAppearance).shortLabel:'原版';$('#appearance-toggle').disabled=loadout.character!==0||characterSelectionLocked();
  $('#appearance-toggle').title='依次切换'+FEATURED_APPEARANCES.map(id=>appearanceDetails(id).shortLabel).join('、');
  $('#player-name').textContent=name;$('.player-seal').textContent=appearanceCharacterSeal(loadout.character,loadout.characterAppearance);
  $('#home-loadout').textContent=name+' · '+weapons[weapon].name;$('#prep-summary').textContent=name+' / '+skin+' / '+maps[loadout.map].name;
  $('#hero-character-name').textContent=name;$('#hero-character-seal').textContent=appearanceCharacterSeal(loadout.character,loadout.characterAppearance);$('.hero-character').setAttribute('aria-label',`选择人物，当前${name}`);
  updateLoadoutPreview(loadout);
  const appearanceSelect=$('#character-appearance');if(appearanceSelect){appearanceSelect.value=loadout.characterAppearance;appearanceSelect.disabled=loadout.character!==0||$('#appearance-toggle').disabled;}
}
const header=(en,title,desc='')=>`<div class="modal-kicker">${en}</div><h2 class="modal-title">${title}</h2>${desc?`<p class="modal-desc">${desc}</p>`:''}`;
function guideHTML(){return header('THE WAY OF THE WARRIOR','武学招式','方向接攻击，步法接刀锋。选一柄兵器，查看出招指令。')+`<div class="combo-legend"><p><kbd>A</kbd> 是攻击记号：按 <kbd>${keyHint('attack')}</kbd>。</p><p><span>↑ ↓ ← →</span> 对应 <kbd>${['forward','back','left','right'].map(keyHint).join('；')}</kbd>。连续按顺序输入，重复方向先松开再按。<br>跳跃：<kbd>${keyHint('jump')}</kbd>，点按小跳、按住大跳。空中招式需离地后输入，连段需衔接前一招。火铳普通射击先按攻击举枪，瞄准后再按攻击射击。防御或跳跃收枪，怒气招式可直接输入指令。<br>爆气：<kbd>${keyHint('burst')}</kbd>，消耗 ${RAGE_BURST.cost} 点怒气，震退近身敌人。命中未格挡的敌人会将其震倒。站立受击时也能释放。</p></div><div class="combo-weapon-filter" role="group" aria-label="查看兵器招式">${Object.keys(weapons).map(weapon=>`<button type="button" data-guide-weapon="${weapon}" aria-pressed="${guideWeapon===weapon}" aria-controls="guide-move-panel"${guideWeapon===weapon?' class="selected"':''}>${weapons[weapon].name}</button>`).join('')}</div><div id="guide-move-panel" aria-labelledby="guide-weapon-heading">${renderNativeMoveGuide(guideWeapon)}</div><details class="guide-controls"><summary>移动、防御与其他操作</summary><div class="controls-grid">${[[['forward','left','back','right'].map(keyHint).join('；'),'移动'],['移动鼠标（进入游戏后锁定）','转动视角'],[keyHint('attack'),'攻击（招式中的 A）'],[keyHint('guard'),'防御'],[keyHint('crouch'),'蹲下'],[keyHint('jump'),'跳跃'],[keyHint('lock'),'解除 / 重新锁定；近战起手自动选取前方对手'],[keyHint('switch'),'切换兵器'],['走近物品','自动拾取'],[keyHint('drop'),'丢弃副兵器'],['Esc','暂停 / 返回对战']].map(([k,v])=>`<div class="control-row"><span>${v}</span><kbd>${k}</kbd></div>`).join('')}</div><p class="modal-note">按住 ${keyHint('crouch')}，快速按两次同一方向（两次之间松开），可向前、后、左、右翻滚。触屏按住「蹲」，朝同一方向连推两次摇杆即可翻滚。<br>触屏按顺序输入方向和「攻」。重复方向时，先让摇杆回中。「跃」点按小跳，按住大跳，「爆」为爆气；起跳后可施展空中招式。上方兵器按钮只切换查看内容；实际换兵器请按 ${keyHint('switch')}。</p></details><div class="modal-actions"><button class="primary-button" data-do="${running?'resume':'play'}"><span>${running?'重返对决':'前往演武整装'}</span>${icon('arrow')}</button></div>`;}
function weaponsHTML(){const w=weapons[prefs.weapon];const moves=nativeCombat?.moves?.[prefs.weapon]||[];return header('THE ARMORY','兵器谱','兵无常势，水无常形。选一柄趁手兵器，再入江湖。')+`<div class="weapon-options">${Object.entries(weapons).map(([key,v])=>`<button class="weapon-option ${key===prefs.weapon?'selected':''}" data-weapon="${key}" aria-pressed="${key===prefs.weapon}"><span class="weapon-glyph">${v.glyph}</span><strong>${v.name}</strong><small>${v.motto}<br>${(isSuchouStyle(key)?'宿仇 · ':'原版 · ')+v.sourceName}</small></button>`).join('')}</div><p class="modal-desc" id="weapon-description">${w.desc}</p>${moves.length?`<div class="native-moves">${moves.map(move=>`<div><strong>${move.name||'第'+move.id+'式'}</strong><span>${move.frameCount} 帧 · ${move.duration.toFixed(2)} 秒</span></div>`).join('')}</div>`:''}<p class="modal-note">当前随身兵器：${w.name}。演武中按 ${keyHint('switch')} 打开兵器列表；单机任务按 ${keyHint('switch')} 切换原随身兵器。按 ${keyHint('attack')} 连击或投掷。</p><div class="modal-actions"><button class="primary-button" data-do="play"><span>返回战前整装</span>${icon('arrow')}</button></div>`;}

function resourcesHTML(){return header('THE METEOR ARCHIVE','流星典藏','优先读取本地客户端的原始素材，流星资源网提供格式资料与缺失资源补充。')+`<div class="resource-list"><a class="resource-link" href="./assets/original/manifest.json" target="_blank" rel="noopener noreferrer"><span>本</span><div><strong>本地客户端原素材</strong><small>20 位人物 · 23 份地图 · 原始招式与配乐</small></div><span>↗</span></a><a class="resource-link" href="https://www.lxres.com/" target="_blank" rel="noopener noreferrer"><span>源</span><div><strong>流星资源网</strong><small>原版客户端 · 单机任务 · 人物兵器 · 地图资源</small></div><span>↗</span></a><a class="resource-link" href="https://www.lxres.com/LiuXingBiJi/1566.html" target="_blank" rel="noopener noreferrer"><span>图</span><div><strong>地图 GMC 结构笔记</strong><small>原生地图格式的 Web 解析依据</small></div><span>↗</span></a><a class="resource-link" href="./assets/SOURCES.md" target="_blank" rel="noopener noreferrer"><span>记</span><div><strong>本项目素材来源清单</strong><small>已使用的地图、贴图与转换记录</small></div><span>↗</span></a></div><p class="modal-note">这是《流星蝴蝶剑.net》的非官方 Web 实验重构。读取本地原版模型、骨骼、动画与招式表，在浏览器运行；剧情脚本与联网协议仍在逐项移植。原游戏与社区素材的权利归各自权利人所有。</p>`;}
function contactIdButton(label, number){
  return `<button type="button" class="contact-id" title="复制${label}">
    <strong><span>${label}</span><span role="status"></span></strong>
    <span class="contact-number">${number}</span>
    <svg aria-hidden="true"><use href="#i-copy"/></svg>
  </button>`;
}

function mountContactCopy(ids){
  let resetTimer, request=0;
  ids.addEventListener('click',async event=>{
    const button=event.target.closest('.contact-id');
    if(!button)return;
    const current=++request;
    const number=button.querySelector('.contact-number');
    let copied=false;
    try{
      await navigator.clipboard.writeText(number.textContent);
      copied=true;
    }catch{
      if(current!==request||!button.isConnected||!modal.open)return;
      // On plain HTTP the Clipboard API can be unavailable. Leave the digits selected if copying fails.
      window.getSelection()?.selectAllChildren(number);
      if(!navigator.clipboard?.writeText){
        try{copied=document.execCommand('copy');}catch{}
        if(copied)window.getSelection()?.removeAllRanges();
      }
    }
    if(current!==request||!button.isConnected||!modal.open)return;
    const reset=()=>{
      for(const row of ids.children){
        row.classList.remove('is-copied');
        row.querySelector('[role=status]').textContent='';
        row.querySelector('use').setAttribute('href','#i-copy');
      }
    };
    clearTimeout(resetTimer);
    reset();
    if(copied){
      button.classList.add('is-copied');
      button.querySelector('use').setAttribute('href','#i-check');
    }
    uiText(button.querySelector('[role=status]'),copied?'已复制':'手动复制');
    resetTimer=setTimeout(reset,copied?1800:3500);
  });
}

const contactGroups = {
  qq: { label:'QQ群', number:'1139417548', image:'./assets/qq-group.jpg', scan:'QQ扫码进群' },
  douyin: { label:'抖音群', number:'639386069126', image:'./assets/douyin-group.jpg', scan:'抖音扫码进群', account:'489163' }
};

function groupTabsHTML(){
  return `<aside class="contact-channel">
    <div class="group-tabs" role="tablist" aria-label="选择群聊">
      ${Object.entries(contactGroups).map(([key, group]) => `<button type="button" role="tab" id="group-tab-${key}"
        aria-controls="group-panel-${key}" data-group="${key}" aria-selected="${key === 'qq'}" tabindex="${key === 'qq' ? 0 : -1}">${group.label}</button>`).join('')}
    </div>
    ${Object.keys(contactGroups).map(key => `<div class="group-panel" role="tabpanel" id="group-panel-${key}" aria-labelledby="group-tab-${key}" hidden></div>`).join('')}
  </aside>`;
}

function groupPanelHTML(key){
  const {label, number, image, scan, account} = contactGroups[key];
  return `<figure>
    <button class="qr-zoom" data-group="${key}" type="button" aria-label="放大${label}二维码">
      <img src="${image}" alt="流星续剑录·江湖遗梦 2027 ${label}二维码">
    </button>
    <figcaption>${key === 'douyin' ? '<svg class="douyin-icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.83 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"/></svg>' : ''}${scan}</figcaption>
  </figure>
  <div class="contact-ids">
    ${contactIdButton(label+'号',number)}
    ${account ? contactIdButton('抖音号',account) : ''}
  </div>`;
}

function mountGroupTabs(){
  const tabs = [...modal.querySelectorAll('.group-tabs [role=tab]')];
  function select(active){
    for (const tab of tabs) {
      const selected = tab === active;
      tab.setAttribute('aria-selected',String(selected));
      tab.tabIndex = selected ? 0 : -1;
      const panel = document.getElementById(tab.getAttribute('aria-controls'));
      panel.hidden = !selected;
      // Only create the image when its tab is first shown in this dialog.
      if (selected && !panel.hasChildNodes()) {
        panel.innerHTML = groupPanelHTML(tab.dataset.group);
        mountContactCopy(panel.querySelector('.contact-ids'));
      }
    }
  }
  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => select(tab));
    tab.addEventListener('keydown', event => {
      const last = tabs.length - 1;
      const next = {ArrowLeft:(index+last)%tabs.length, ArrowRight:(index+1)%tabs.length, Home:0, End:last}[event.key];
      if (next === undefined) return;
      event.preventDefault();
      select(tabs[next]);
      tabs[next].focus();
    });
  });
  select(tabs[0]);
}

function contactHTML(){
  return `<h2 class="modal-title">江湖传言</h2>
    <section class="contact-panel">
      <div class="contact-letter">
        <div class="contact-copy">
          <p class="letter-opening"><span translate="no">流星续剑录·江湖遗梦 2027</span> <span>聊寄怀旧 纯出热爱</span></p>
          <p><span class="letter-author"><span>网友「疯疯」</span> <span>网友「华少」</span> <span>网友「撒西不理」</span></span><br>
            <span>闲暇之余，边学边做，</span><span>纯属兴趣爱好。</span><br>
            <span>网页点开即玩</span> <span class="letter-desktop">兼供 Windows 与 macOS 桌面版</span></p>
          <p><span>今尚为半成品 完善开发未竟</span><br><span>入群可先观进度</span> <span>知其可玩 再定去留</span></p>
          <p><span>群内惟谈体验 反馈 怀旧</span> <span>无广告 不推销</span><br><span>欢迎老玩家重温 新朋友建言</span></p>
        </div>
        <span class="contact-seal" aria-hidden="true" translate="no">江湖<br>传言</span>
      </div>
      ${groupTabsHTML()}
    </section>`;
}
function guestbookHTML(){
  return header('MESSAGES FROM THE JIANGHU','江湖留言','留下你的只言片语，来去皆可匿名。')+`
    <div class="guestbook-layout">
      <form id="guestbook-form" class="guestbook-form"><label for="guestbook-message">写给江湖</label><textarea id="guestbook-message" name="message" maxlength="300" rows="3" required placeholder="最多 300 字，文明交流"></textarea><div class="guestbook-form-footer"><small>留言经管理员审核后公开显示为「匿名侠客」。</small><button class="primary-button" type="submit">落笔留言 →</button></div><p id="guestbook-status" class="guestbook-status" role="status" aria-live="polite"></p></form>
      ${groupTabsHTML()}
      <section class="guestbook-list" aria-label="近期江湖留言"><h3>近来留言 <span id="guestbook-count"></span></h3><div id="guestbook-messages" aria-live="polite"><p class="modal-note">正在听取江湖消息…</p></div></section>
    </div>`;
}
function guestbookEscape(value){return String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));}
function guestbookTime(value) {
  if (!value) return '';
  const utc = /(?:Z|[+-]\d\d:\d\d)$/.test(value) ? value : value + 'Z';
  const date = new Date(utc);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone:'Asia/Shanghai', year:'numeric', month:'2-digit', day:'2-digit',
    hour:'2-digit', minute:'2-digit', hour12:false
  }).format(date);
}
function guestbookReply(value, repliedAt) {
  if (!value) return '';
  const time = guestbookTime(repliedAt);
  return `<div class="guestbook-reply"><strong>管理员回复</strong><p>${guestbookEscape(value)}</p>${time ? `<time class="guestbook-reply-time" datetime="${guestbookEscape(repliedAt)}">${guestbookEscape(time)}</time>` : ''}</div>`;
}
function guestbookVisitor() {
  const name = 'meteor-guestbook-visitor';
  let id;
  try {
    id = localStorage.getItem(name);
    if (!/^[a-f0-9]{32}$/.test(id || '')) {
      const bytes = new Uint8Array(16);
      crypto.getRandomValues(bytes);
      id = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
      localStorage.setItem(name, id);
    }
  } catch {
    return null;
  }
  return id;
}
async function loadGuestbook() {
  const box = $('#guestbook-messages');
  if (!box) return;
  try {
    const response = await fetch('/api/messages', {headers:{Accept:'application/json'}});
    if (!response.ok) throw new Error('留言暂不可用');
    const data = await response.json();
    $('#guestbook-count').textContent = data.messages.length ? `· ${data.messages.length} 条` : '';
    box.innerHTML = data.messages.length ? data.messages.map(item => `
      <article class="guestbook-message">
        <div><strong>匿名侠客</strong><time>${guestbookEscape(new Date(item.created_at+'Z').toLocaleString('zh-CN',{hour12:false}))}</time></div>
        <p>${guestbookEscape(item.message)}</p>
        ${guestbookReply(item.reply, item.reply_at)}
        <div class="guestbook-actions"><button class="guestbook-like" type="button" data-guestbook-like="${Number(item.id)}" aria-label="点赞，${Number(item.likes)||0} 人点赞"><span class="guestbook-like-icon" aria-hidden="true">♡</span><span data-like-count>${Number(item.likes)||0}</span></button><span class="like-status" role="status"></span></div>
        <div class="guestbook-comments">${(item.comments||[]).map(comment=>`<div class="guestbook-comment"><div class="guestbook-reply-meta"><strong>匿名侠客</strong>${guestbookTime(comment.created_at)?`<time datetime="${guestbookEscape(comment.created_at)}">${guestbookEscape(guestbookTime(comment.created_at))}</time>`: ''}</div><p>${guestbookEscape(comment.message)}</p>${guestbookReply(comment.reply, comment.reply_at)}</div>`).join('')}</div>
        <details class="guestbook-comment-entry"><summary>写评论 <span aria-hidden="true">＋</span></summary><form class="guestbook-comment-form" data-guestbook-comment="${Number(item.id)}"><label><span class="guestbook-sr-only">评论内容</span><textarea name="message" maxlength="300" required placeholder="写下你的想法…"></textarea></label><button type="submit">提交评论</button><span role="status" aria-live="polite"></span></form></details>
      </article>`).join('') : '<p class="modal-note">还没有留言，写下第一句吧。</p>';
  } catch(error) {
    box.innerHTML = '<p class="modal-note">留言加载失败，请稍后重试。</p>';
  }
}
function mountGuestbookInteractions() {
  const box = $('#guestbook-messages');
  box.addEventListener('click', async event => {
    const button = event.target.closest('[data-guestbook-like]');
    if (!button) return;
    const status = button.parentElement.querySelector('.like-status');
    const visitor = guestbookVisitor();
    if (!visitor) { uiText(status,'浏览器无法保存点赞标识'); return; }
    status.textContent = '';
    button.disabled = true;
    try {
      const response = await fetch('/api/messages/'+button.dataset.guestbookLike+'/like', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({visitor})});
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || '点赞失败');
      button.classList.add('is-liked');
      button.querySelector('.guestbook-like-icon').textContent = '♥';
      button.querySelector('[data-like-count]').textContent = data.likes;
      button.setAttribute('aria-label', '已点赞，' + data.likes + ' 人点赞');
      button.setAttribute('aria-pressed', 'true');
    } catch(error) { uiText(status, error.message || '点赞失败'); }
    finally { button.disabled = false; }
  });
  box.addEventListener('submit', async event => {
    const form = event.target.closest('[data-guestbook-comment]');
    if (!form) return;
    event.preventDefault();
    const button = form.querySelector('button'), status = form.querySelector('[role=status]');
    button.disabled = true;
    try {
      const response = await fetch('/api/messages', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({parent_id:Number(form.dataset.guestbookComment),message:form.elements.message.value.trim()})});
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || '评论提交失败');
      form.elements.message.value = '';
      status.textContent = '已提交，审核通过后显示。';
    } catch(error) { status.textContent = error.message; }
    finally { button.disabled = false; }
  });
}
async function submitGuestbook(event){event.preventDefault();const form=event.currentTarget,field=$('#guestbook-message'),status=$('#guestbook-status'),button=form.querySelector('[type=submit]'),message=field.value.trim();if(!message)return;button.disabled=true;status.textContent='正在送往江湖…';try{const response=await fetch('/api/messages',{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify({message})});const result=await response.json();if(!response.ok)throw new Error(result.error||'提交失败，请稍后再试');field.value='';status.textContent='已提交，审核通过后将显示。';await loadGuestbook();}catch(error){status.textContent=error.message||'网络不通，留言没有送出。';}finally{button.disabled=false;}}
function setMouseSensitivity(value){
  prefs.mouseSensitivity=mouseSensitivity(value);game?.setMouseSensitivity(prefs.mouseSensitivity);
  const slider=$('#mouse-sensitivity'),output=$('#mouse-sensitivity-value');
  if(slider){slider.value=String(prefs.mouseSensitivity);slider.setAttribute('aria-valuetext',prefs.mouseSensitivity.toFixed(2)+'倍');}
  if(output)output.textContent=prefs.mouseSensitivity.toFixed(2)+'×';
  save();
}
const rotationHint = `<div class="rotation-hint" role="status">${icon('rotate')}请将手机旋转至横屏，视野更开阔</div>`;
function mobileQualityHTML(){
  return `<form id="mobile-quality-form">
    <h2 class="modal-title" id="quality-title">选择画质</h2>
    <p id="quality-help">检测到您正在使用手机访问，为了您的体验，请选择画质模型。${interruptedMode ? '上次加载中断，建议先用流畅画质重试。' : '可随时在「设置 · 画面」中调整。'}</p>
    ${rotationHint}
    <div class="quality-options" role="radiogroup" aria-labelledby="quality-title">
      ${[['low','流畅','内存占用更低','推荐大多数手机'],['high','高清','人物与场景更清晰','适合高配置手机']].map(([value,name,detail,hint])=>`
        <label>
          <input type="radio" name="quality" value="${value}" ${prefs.quality===value?'checked autofocus':''}>
          <span><strong>${name}</strong><small>${detail}<br>${hint}</small></span>
        </label>`).join('')}
    </div>
    <div class="quality-actions">
      <label><input type="checkbox" name="skip">下次不再提示</label>
      <button type="submit" class="primary-button">进入大厅 ${icon('arrow')}</button>
    </div>
  </form>`;
}
function setPictureQuality(value){
  prefs.quality = pictureQuality(value);
  game?.setQuality(prefs.quality);
  const help = $('#desktop-quality-help');
  if (help) uiText(help, desktopQualityHelp());
  save();
}
function desktopQualityHelp() {
  if (running && needsGraphicsReload()) return '分辨率立即调整。贴图、场景细节和抗锯齿从下局生效。';
  if (prefs.quality === 'ultra-low') return '适合低配电脑。战场画面最高 720p，精简贴图、远景和特效，界面保持清晰。';
  return '根据帧率自动调整渲染倍率；流畅优先降低像素密度';
}
const touchLayoutDialog = $('#touch-layout');
const touchLayout = mountTouchLayout($('#game-hud .touch-controls'), touchLayoutDialog, keyStorage);
const touchLayoutButton = label => `<button type="button" class="secondary-button" data-touch-layout aria-haspopup="dialog">${label}</button>`;
function settingsHTML(){
  const tabs={picture:'画面',sound:'声音',controls:'操作与键位',interface:'界面与提示'};
  if(showDeveloperSettings)tabs.developer='开发者模式';
  const row=(title,desc,control)=>`<div class="settings-row"><label>${title}<small>${desc}</small></label>${control}</div>`;
  const touchRow = `<div class="settings-row touch-settings">
    <label>触屏按键布局<small>星蝶和花蝶各有四款皮肤。按键的位置、大小和不透明度可自定义，横竖屏布局分别保存在本机。</small></label>
    ${touchLayoutButton('自定义布局')}
  </div>`;
  const mouseRow=`<div class="settings-row mouse-sensitivity-row"><label for="mouse-sensitivity">鼠标灵敏度<small id="mouse-sensitivity-help">同时调整水平、垂直视角和火铳瞄准速度，即时保存。</small></label><div class="mouse-sensitivity-control"><div class="mouse-sensitivity-slider"><input id="mouse-sensitivity" type="range" min="${MOUSE_SENSITIVITY.min}" max="${MOUSE_SENSITIVITY.max}" step="${MOUSE_SENSITIVITY.step}" value="${prefs.mouseSensitivity}" aria-describedby="mouse-sensitivity-help" aria-valuetext="${prefs.mouseSensitivity.toFixed(2)}倍"><output id="mouse-sensitivity-value" for="mouse-sensitivity">${prefs.mouseSensitivity.toFixed(2)}×</output></div><button class="secondary-button" data-reset-mouse>恢复默认</button></div></div>`;
  const mobilePicture = `<div class="settings-row mobile-picture">
    <label for="quality">游戏画质<small>高清提高人物和场景清晰度，占用更多内存。${running?'渲染倍率立即调整，贴图下局生效。':''}</small></label>
    <select id="quality" class="setting-select"><option value="low" ${prefs.quality==='low'?'selected':''}>流畅</option><option value="high" ${prefs.quality==='high'?'selected':''}>高清</option></select>
  </div><label class="settings-row quality-prompt-toggle">进入大厅前选择画质<input id="show-mobile-quality" type="checkbox" ${prefs.showMobileQuality?'checked':''}></label>`;
  const desktopPicture = `<div class="settings-row">
    <label for="quality">画面品质<small id="desktop-quality-help">${desktopQualityHelp()}</small></label>
    <select id="quality" class="setting-select" aria-label="画面品质" aria-describedby="desktop-quality-help">
      <option value="high" ${prefs.quality==='high'?'selected':''}>精致画面</option>
      <option value="low" ${prefs.quality==='low'?'selected':''}>流畅优先</option>
      <option value="ultra-low" ${prefs.quality==='ultra-low'?'selected':''}>极致流畅</option>
    </select>
  </div>`;
  const frameLimitRow = `<div class="settings-row">
    <label for="frame-limit">战斗帧率上限<small id="frame-limit-help">大厅上限为 30 FPS。实际帧率取决于屏幕刷新率和设备性能。</small></label>
    <select id="frame-limit" class="setting-select" aria-label="战斗帧率上限" aria-describedby="frame-limit-help">
      ${BATTLE_FPS_OPTIONS.map(fps => `<option value="${fps}" ${prefs.frameLimit === fps ? 'selected' : ''}>${fps ? fps + ' FPS' : '不限制'}</option>`).join('')}
    </select>
  </div>`;
  const contents={picture:(mobileGraphics?mobilePicture:desktopPicture)+frameLimitRow,sound:row('音乐与音效','立即切换背景音乐与战斗音效',`<button class="secondary-button" data-do="sound" aria-label="音乐与音效" aria-pressed="${!prefs.muted}">${prefs.muted?'开启声音':'关闭声音'}</button>`),controls:touchRow+mouseRow+row('自定义按键','按移动、战斗和视角配置；支持保存与恢复默认','<button class="secondary-button" data-open="keys">设置按键</button>')+'<p>进入游戏后点击画面锁定鼠标，移动鼠标转动视角。Esc 打开暂停菜单。倒地落地后按移动方向键翻滚起身，无需下蹲或双击。</p>',interface:row('实时帧率','排查性能时开启；显示 FPS、帧耗时与渲染倍率',`<input id="show-fps" aria-label="实时帧率" type="checkbox" ${prefs.showFps?'checked':''}>`)};
  if(showDeveloperSettings)contents.developer=developerSettingsHTML();
  const version = `<span class="settings-version"><span data-en="Current version">当前版本</span> <b data-game-version translate="no">${gameVersion}</b></span>`;
  return header('JIANGHU / SETTINGS','游戏设置',version+updateButton+'<span>画面、声音与界面设置即时保存到本机。</span>')+`<div class="settings-layout"><nav class="settings-tabs" aria-label="设置分类">${Object.entries(tabs).map(([id,name])=>`<button data-settings-tab="${id}" aria-pressed="${settingsTab===id}">${name}</button>`).join('')}</nav><section class="settings-content"><h3>${tabs[settingsTab]}</h3>${contents[settingsTab]}<p class="modal-note" ${settingsTab==='developer'?'hidden':''}>战前整装可选择角色、兵器和演武选项。单机任务可在暂停菜单中开启无限怒气。${running?'关闭后返回暂停菜单。':''}</p></section></div>`;
}
function pauseHTML() {
  const layoutShortcut = touchLayoutButton('触屏按键布局');
  if(networkLobby?.session)return header('MULTIPLAYER','联机对战','打开菜单不会暂停其他玩家的战斗。')+'<div class="pause-actions"><button class="primary-button" data-do="resume">继续对战</button>'+layoutShortcut+'<button class="secondary-button" data-open="guide">查看招式</button><button class="secondary-button" data-open="settings">游戏设置</button><button class="secondary-button" data-do="lobby">退出房间</button></div>';
  const storyRage = currentMode === 'story' ? `
    <label class="rage-debug-toggle" for="story-infinite-rage">
      <span class="rage-debug-copy">
        <strong id="story-infinite-rage-title">无限怒气</strong>
        <span id="story-infinite-rage-description">仅本局生效，施招和爆气不消耗怒气。</span>
      </span>
      <span class="rage-debug-control">
        <input type="checkbox" role="switch" id="story-infinite-rage" aria-labelledby="story-infinite-rage-title" aria-describedby="story-infinite-rage-description">
        <span id="story-infinite-rage-status" aria-hidden="true"></span>
      </span>
    </label>` : '';
  return `<div class="pause-title">${header('A MOMENT OF STILLNESS','且歇片刻')}</div>
    <div class="pause-actions">
      ${storyRage}
      <button class="primary-button" data-do="resume"><span>继续对决</span>${icon('arrow')}</button>
      ${layoutShortcut}
      <button class="secondary-button" data-open="guide">查看招式</button>
      <button class="secondary-button" data-open="settings">游戏设置</button>
      <button class="secondary-button" data-do="restart">重新论剑</button>
      <button class="secondary-button" data-do="prepare">重新整装</button>
      <button class="secondary-button" data-do="lobby">返回江湖首页</button>
    </div>`;
}
const missionStageNumber = new Intl.NumberFormat('zh-CN-u-nu-hanidec');
// Keep the shared map catalogue and the original mission scripts unchanged.
const missionMapName = ({ name }) => name.endsWith('-新') ? name : name + '-新';
function missionEffectiveWeapon(mission) {
  if (prefs.missionWeapon && Object.hasOwn(weapons, prefs.missionWeapon)) return prefs.missionWeapon;
  if (mission?.weaponKey && Object.hasOwn(weapons, mission.weaponKey)) return mission.weaponKey;
  return 'sword';
}
function missionWeaponOptionsHTML(mission) {
  const override = prefs.missionWeapon && Object.hasOwn(weapons, prefs.missionWeapon) ? prefs.missionWeapon : '';
  return `<option value=""${override ? '' : ' selected'}>${mission.campaign ? '外传' : '关卡原版'} · ${mission.weapon}</option>`
    + Object.entries(weapons).map(([id, item]) => `<option value="${id}"${override === id ? ' selected' : ''}>${item.name} · ${item.motto}</option>`).join('');
}
function missionAppearanceOptionsHTML(weapon) {
  const chosen = prefs.weaponAppearances[weapon] || 'original';
  return (NATIVE_WEAPON_APPEARANCES[weapon] || []).map(option => `<option value="${option.id}"${chosen === option.id ? ' selected' : ''}>${option.name}</option>`).join('');
}
function refreshMissionLoadout() {
  const mission = missionById(currentMissionId) || NATIVE_MISSIONS[0];
  const weapon = missionEffectiveWeapon(mission);
  const select = $('#mission-appearance-select');
  if (select) {
    select.dataset.weapon = weapon;
    select.innerHTML = missionAppearanceOptionsHTML(weapon);
    select.setAttribute('aria-label', `${weapons[weapon].name}皮肤`);
  }
  const label = $('#mission-appearance-label');
  if (label) label.textContent = `${weapons[weapon].name}皮肤`;
}
function missionHTML() {
  const chosen = missionById(currentMissionId) || NATIVE_MISSIONS[0];
  const side = !!chosen.campaign;
  const cards = (side ? SIDE_MISSIONS : NATIVE_MISSIONS).map(mission => {
    const selected = mission.id === chosen.id, completed = prefs.completedMissions.includes(mission.id);
    return `<button class="mission-card ${selected ? 'mission-selected' : ''}" data-select-mission="${mission.id}" aria-pressed="${selected}">
      <img src="./assets/menu/thumbs/${mission.mapId}.webp" alt="" decoding="async">
      <small>关卡${missionStageNumber.format(mission.stage)}${completed ? ' · 已完成' : ''}</small><strong>${missionMapName(mission)}</strong>
    </button>`;
  }).join('');
  return `<h2 class="modal-title">单机任务</h2>
    <nav class="campaigns" aria-label="选择篇章">
      <button data-campaign="main" aria-pressed="${!side}">正传</button>
      <button data-campaign="ferry" aria-pressed="${side}">外传 · ${SIDE_TITLE}</button>
    </nav>
    <div class="mission-layout">
      <div class="mission-list" aria-label="关卡列表">${cards}</div>
      <section class="mission-detail">${missionDetailHTML(chosen)}</section>
    </div>`;
}
function missionDetailHTML(chosen) {
  const side = !!chosen.campaign;
  const playerName = side && !prefs.characterSelected ? '孟星魂' : appearanceCharacterName(prefs.character, prefs.characterAppearance);
  const effectiveWeapon = missionEffectiveWeapon(chosen);
  return `${side ? `<details class="bridge-prologue">
          <summary>序章 · 铁索桥</summary>
          <div>${SIDE_PROLOGUE.map(line => `<p>${line}</p>`).join('')}</div>
        </details>` : ''}
        <h3>${missionMapName(chosen)}${side ? `<small> · ${chosen.subtitle}</small>` : ''}</h3>
        <p>${chosen.description}</p>
        <p class="mission-objective">${chosen.objective}</p>
        <dl>
          <dt>起始气血</dt><dd>${chosen.playerHp}</dd>
          <dt>起始兵器</dt><dd>${chosen.weapon}</dd>
          <dt>出战人物</dt><dd class="mission-player"><span id="mission-player-name">${playerName}</span>
            <button type="button" class="secondary-button" data-open="characters">选择人物</button>
          </dd>
          <dt>出战兵器</dt><dd class="mission-loadout-field">
            <select id="mission-weapon-select" class="setting-select" aria-label="出战兵器">${missionWeaponOptionsHTML(chosen)}</select>
          </dd>
          <dt id="mission-appearance-label">${weapons[effectiveWeapon].name}皮肤</dt><dd class="mission-loadout-field">
            <select id="mission-appearance-select" class="setting-select" data-weapon="${effectiveWeapon}" aria-label="${weapons[effectiveWeapon].name}皮肤">${missionAppearanceOptionsHTML(effectiveWeapon)}</select>
          </dd>
        </dl>
        <p class="modal-note">${side ? '孟星魂与冷燕同行。走入金色光圈触发剧情，冷燕倒下后可在她身旁救治。' : '剧情身份仍是孟星魂。敌人与关卡流程由关卡决定，出战兵器与兵器皮肤可自由选择。'}</p>
        <div class="page-dock"><button class="primary-button" data-do="story" data-mission="${chosen.id}">开始任务 →</button></div>`;
}
function charactersHTML(){
  const player = (running ? currentMode === 'training' : lobbyPage === 'prep') ? trainingLoadout(prefs) : prefs;
  const choices = ['xinghun-new','lengyan-new',...FEATURED_APPEARANCES.filter(id=>!['xinghun-new','lengyan-new'].includes(id))];
  const featured = fighterChoicesHTML(choices, id => id, (id, photo) => {
    const name = appearanceDetails(id).name;
    const selected = player.character === 0 && player.characterAppearance === id;
    const available = readyAppearances.has(id);
    return `<button class="featured-character featured-${id}${selected ? ' selected' : ''}${photo ? ' fighter-card' : ''}"
        data-pick-appearance="${id}" aria-pressed="${selected}" ${photo ? `aria-label="${name}" title="${name}"` : ''} ${characterSelectionBusy || !available ? 'disabled' : ''}>
      ${photo ? fighterPhotoHTML(id, name) : `<span class="featured-seal" aria-hidden="true">${appearanceCharacterSeal(0,id)}</span>
        <span class="featured-copy"><strong>${name}</strong><small>${available ? '模型外观' : '资源未就绪'}</small></span>`}
      <span class="featured-check" aria-hidden="true">✓</span>
    </button>`;
  });
  return header('CHOOSE YOUR FIGHTER','选择人物','先选一位人物，再执剑入江湖。')+`<div class="character-section-label">精选人物 <span>FEATURED</span></div><div class="featured-characters">${featured}</div><div class="character-section-label">更多原版人物 <span>ORIGINAL CAST</span></div><div class="character-grid">${SELECTABLE_ORIGINALS.map(c=>`<button class="character-option ${c.id===player.character&&player.characterAppearance==='original'?'selected':''}" data-pick-character="${c.id}" aria-pressed="${c.id===player.character&&player.characterAppearance==='original'}" ${characterSelectionBusy?'disabled':''}>${c.portrait?`<img src="${c.portrait}" alt="" loading="lazy">`:`<span class="featured-seal" aria-hidden="true">纱</span>`}<span>${c.name}</span></button>`).join('')}</div><p class="modal-note" id="character-pick-status" role="status">${characterSelectionBusy?'正在载入人物…':'单机任务使用所选人物出战，剧情身份仍是孟星魂。'}</p>`;
}
function refreshCharacterOptions(){
  if(!modal.open||modalKind!=='characters')return;
  for(const button of $$('[data-pick-appearance]')){const id=button.dataset.pickAppearance,ready=readyAppearances.has(id);button.disabled=characterSelectionBusy||!ready;const small=button.querySelector('small');if(small)small.textContent=ready?({original:'原版人物',hd:'高清试版',hutao:'模型外观'}[id]||'人物外观'):'资源未就绪';}

}
async function selectCharacter(id,appearance){
  if(characterSelectionBusy||characterSelectionLocked()||!Number.isInteger(id)||!NATIVE_CHARACTERS[id]||!Object.hasOwn(NATIVE_APPEARANCES,appearance)||!readyAppearances.has(appearance))return;
  ({character:id, characterAppearance:appearance}=battleCharacterSelection({character:id, characterAppearance:appearance}));
  characterSelectionBusy=true;$('#start-game').disabled=true;
  for(const button of $$('[data-pick-character], [data-pick-appearance]'))button.disabled=true;
  const status=$('#character-pick-status');if(status)status.textContent='正在载入人物…';
  try{
    if (running) await game.setCharacter(id, appearance);
    prefs.character=id;prefs.characterAppearance=appearance;prefs.characterSelected=true;save();updateSelection();
    if(modal.open&&modalKind==='characters')closeModal();
  }catch(error){
    console.error(error);
    if(appearance!=='original')markAppearanceUnavailable(appearance);
    updateSelection();toast('人物未能载入，已保留当前人物');
  }finally{
    characterSelectionBusy=false;matchLoading(loadingMatch);
    if(modal.open&&modalKind==='characters')openModal('characters');
  }
}
function mapsHTML() {
  return header('CHOOSE YOUR BATTLEGROUND', '选择战场', '选一处江湖，再执剑入场。')
    + `<div class="map-toolbar">
      <div class="group-tabs" role="group" aria-label="地图分类">
        <button type="button" data-map-filter="new">新地图 <span></span></button>
        <button type="button" data-map-filter="classic">经典地图 <span></span></button>
      </div>
      <input id="map-search" type="search" class="setting-select map-search" aria-label="搜索战场" placeholder="搜索战场名称或编号">
    </div>
    <div class="original-map-grid"></div>
    <p id="map-empty" role="status" hidden>未找到匹配的战场</p>`;
}
function renderMapOptions() {
  const originalMaps = originalManifest?.maps || [];
  const christmas = originalMaps.find(map => map.id === 'sn21' && map.available !== false);
  const classic = [...(christmas ? [christmas] : []),
    ...originalMaps.filter(map => !FEATURED_MAP_IDS.includes(map.id) && map !== christmas)];
  const selected = canonicalMap(prefs.map);
  function card(map, group) {
    const image = sceneryImage(map.id);
    const number = map.id === SULFUR_MAP.id ? '炎硫' : map.id === MINGSHA_MAP.id ? '龙关' : map.id === SNOW_CITY_MAP.id ? '雪城' : map.id === QIYUN_MAP.id ? '水坞' : map.id === ZHAOXUAN_MAP.id ? '悬寺' : map.id === SPRING_MAP.id ? '书谷' : map.id === VERMILION_MAP.id ? '玉阙' : map.id.toUpperCase();
    const art = image ? `<img class="map-card-image" src="${image}" alt="" loading="lazy">`
      : `<span class="map-card-placeholder" aria-hidden="true">${number}</span>`;
    const detail = map.detail || maps[map.id]?.detail || (map.available === false ? '原文件数据异常'
      : map.sourceGame === 'suchou4' ? '宿仇4 · 原包场景与配乐'
      : map.variantOf ? variantDetail(map)
      : map.community ? '社区地图 · 天空取自金华城'
      : map.name ? '原版场景' : '名称待核实');
    return `<button class="original-map-option ${map.id === selected ? 'selected' : ''}" data-map="${map.id}"
      data-map-group="${group}" aria-pressed="${map.id === selected}" ${map.available === false ? 'disabled' : ''}>
      ${art}<small>${number}</small><strong>${map.name || '未命名地图'}</strong><span>${detail}</span>
    </button>`;
  }
  $('.original-map-grid').innerHTML = FEATURED_MAPS.map(map => card(map, 'new')).join('')
    + classic.map(map => card(map, 'classic')).join('');
  filterMapOptions();
}
function filterMapOptions(requestedGroup) {
  const grid = $('.original-map-grid');
  const query = $('#map-search').value.trim().toLowerCase();
  const matches = { new: new Set(), classic: new Set() };
  let active = $('[data-map-filter][aria-pressed=true]')?.dataset.mapFilter
    || grid.querySelector('.selected')?.dataset.mapGroup || 'new';
  for (const button of grid.children) {
    const { map: id, mapGroup } = button.dataset;
    const aliases = id === MINGSHA_MAP.id ? '大漠寻宝 大沙寻宝' : '';
    if (query && ![id, button.textContent, maps[id]?.name, t(maps[id]?.name), aliases].join(' ').toLowerCase().includes(query)) continue;
    matches[mapGroup].add(button);
    // 精确编号优先，例如搜索 sn06 时先显示四方阵，仍可切回新地图查看 sn06bg。
    if (id === query) active = mapGroup;
  }
  if (requestedGroup) active = requestedGroup;
  if (!matches[active].size) active = Object.keys(matches).find(key => matches[key].size) || active;
  for (const filter of $$('[data-map-filter]')) {
    const key = filter.dataset.mapFilter;
    filter.querySelector('span').textContent = matches[key].size;
    filter.setAttribute('aria-pressed', String(active === key));
    filter.disabled = !matches[key].size;
  }
  for (const button of grid.children) button.hidden = !matches[active].has(button);
  grid.hidden = !matches[active].size;
  $('#map-empty').hidden = !grid.hidden;
  grid.scrollTop = 0;
  if (!query) grid.querySelector('.selected:not([hidden])')?.scrollIntoView({block:'nearest'});
}
function selectMap(id) {
  if (running || loadingMatch || !Object.hasOwn(maps, id) || maps[id].available === false) return;
  prefs.map = id;
  if (modal.open) { modal.close(); modalKind = ''; priorFocus?.focus?.(); }
  updateSelection();
  syncScenery();
}

async function openModelViewer() {
  if (running || loadingMatch || characterSelectionBusy || modal.open) return;
  scenery.stop();
  priorFocus = document.activeElement;
  const loadout = trainingLoadout(prefs);
  const selection = battleCharacterSelection(loadout);
  const { weapon } = loadout, weaponAppearance = loadout.weaponAppearances[weapon];
  const key = [selection.character, selection.characterAppearance, weapon, weaponAppearance].join(':');
  const content = renderDialog('model-viewer', `
    <h2 class="modal-title" id="viewer-title">人物与武器预览</h2>
    <p class="viewer-loadout" id="viewer-loadout"></p>
    <div class="viewer-switch" role="group" aria-label="预览视角">
      <button type="button" data-preview-mode="character" aria-pressed="true" disabled>人物持武器</button>
      <button type="button" data-preview-mode="weapon" aria-pressed="false" disabled>武器特写</button>
    </div>
    <div class="viewer-stage">
      <canvas id="model-viewer-canvas" width="720" height="540" tabindex="-1" aria-busy="true" aria-label="人物持武器的三维预览" aria-describedby="viewer-hint"></canvas>
      <div class="viewer-feedback" id="viewer-feedback" role="status">
        <span class="viewer-spinner" aria-hidden="true"></span>
        <strong id="viewer-status">正在加载人物和武器…</strong>
        <small id="viewer-wait">首次预览可能需要几秒，请稍候。</small>
      </div>
    </div>
    <p class="viewer-hint" id="viewer-hint">拖拽或方向键旋转 · 滚轮或加减键缩放 · 双击复位</p>
    <div class="viewer-actions" aria-label="预览操作" role="group">
      <button type="button" data-view-action="left" aria-label="向左旋转" disabled>↶</button>
      <button type="button" data-view-action="right" aria-label="向右旋转" disabled>↷</button>
      <button type="button" data-view-action="out" aria-label="缩小模型" disabled>−</button>
      <button type="button" data-view-action="in" aria-label="放大模型" disabled>＋</button>
      <button type="button" data-view-action="reset" disabled>复位</button>
    </div>`);
  $('#viewer-loadout').textContent = [
    appearanceCharacterName(selection.character, selection.characterAppearance),
    nativeWeaponAppearanceName(weapon, weaponAppearance)
  ].join(' · ');
  modal.showModal();

  const canvas = $('#model-viewer-canvas');
  const feedback = $('#viewer-feedback'), status = $('#viewer-status'), wait = $('#viewer-wait');
  const spinner = feedback.querySelector('.viewer-spinner');
  const modes = content.querySelectorAll('[data-preview-mode]');
  const controls = content.querySelectorAll('[data-view-action]');
  const active = () => canvas.isConnected && modal.open && !running && !loadingMatch && modalKind === 'model-viewer';
  function updateFeedback(message, loading) {
    canvas.setAttribute('aria-busy', String(loading));
    canvas.tabIndex = message ? -1 : 0;
    status.textContent = message;
    spinner.hidden = !loading;
    wait.hidden = !loading;
    feedback.hidden = !message;
    for (const button of controls) button.disabled = Boolean(message);
  }
  function showError(error) {
    if (active()) {
      modelViewer?.dispose();
      modelViewer = null;
      updateFeedback('预览暂不可用，请关闭后重试。', false);
    }
    console.warn(error);
  }
  canvas.addEventListener('dblclick', () => modelViewer?.adjust('reset'));

  try {
    const [engine, { MenuSnapshots }, { mountModelViewer }] = await Promise.all([
      ensureGame(), import('./menu-snapshots.js'), import('./model-viewer.js')
    ]);
    if (!active()) return;
    applyWeaponAppearancePreferences(engine, loadout);
    await engine.setWeapon(weapon);
    if (!active()) return;
    await engine.setCharacter(selection.character, selection.characterAppearance);
    if (!active()) return;
    menuSnapshots ||= new MenuSnapshots(engine);
    const appearance = nativeWeaponAppearance(weapon, weaponAppearance);
    const animated = (appearance?.animated || appearance?.collection === 'festive')
      && !matchMedia('(prefers-reduced-motion: reduce)').matches;

    function showView(kind) {
      modelViewer?.dispose();
      for (const button of modes) button.setAttribute('aria-pressed', String(button.dataset.previewMode === kind));
      canvas.setAttribute('aria-label', kind === 'character' ? '人物持武器的三维预览' : '武器特写的三维预览');
      updateFeedback('正在绘制预览…', true);
      const viewer = mountModelViewer({
        canvas, kind, active, animated,
        async draw(view) {
          if (animated) engine.collectionWeapons?.update(performance.now() / 1000);
          const frame = kind === 'character'
            ? await menuSnapshots.character(key, view, canvas)
            : await menuSnapshots.weapon(key, view, canvas);
          if (!active() || modelViewer !== viewer) return;
          if (!frame) throw new Error('模型预览未生成图像');
          if (!feedback.hidden) updateFeedback('', false);
        },
        onError(error) {
          if (modelViewer === viewer) showError(error);
        }
      });
      modelViewer = viewer;
    }
    for (const button of modes) {
      button.disabled = false;
      button.addEventListener('click', () => {
        if (!active() || button.getAttribute('aria-pressed') === 'true' && modelViewer) return;
        showView(button.dataset.previewMode);
      });
    }
    showView('character');
  } catch (error) {
    showError(error);
  }
}
const pageKinds=new Set(['network','mission','guide','resources','settings']);
function showLobbyPage(page){
  if(running)return;
  if(page!=='network'&&networkLobby?.scan)networkLobby.resetList();
  disposeKeySettings?.();disposeKeySettings=null;
  if(modal.open)modal.close();modalKind='';lobbyPage=page;$('#lobby').dataset.page=page;
  $('#home-page').hidden=page!=='home';$('#prep-page').hidden=page!=='prep';$('#page-content').hidden=['home','prep'].includes(page);
  $$('[data-route], .side-nav [data-open]').forEach(button=>{const active=(button.dataset.route||button.dataset.open)===page;if(active)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');});
  $('#active-room').hidden=!networkLobby?.client;
  if (page === 'prep') loadMapList().catch(error => console.warn(error));
  updateLoadoutPreview();
  window.scrollTo(0,0);syncScenery();syncMusic();
}
const networkHTML = () => `
  <div class="duel-masthead">
    <h2 class="modal-title">江湖会武</h2>
    <p class="duel-notice" role="note"><strong>测试中</strong><span>联机功能暂不稳定，打斗时可能出现卡顿，正在排查修复。</span></p>
  </div>
  <div id="network-lobby"></div>`;
const trainingAudioHTML = () => `
  <h2 class="modal-title" id="training-audio-title">开启音效？</h2>
  <p class="modal-desc" id="training-audio-description">当前为静音。开启后可听到背景音乐和战斗音效。</p>
  <div class="modal-actions">
    <button class="secondary-button" type="button" data-training-audio="muted" autofocus>静音进入游戏</button>
    <button class="primary-button" type="button" data-training-audio="enabled">开启声音并进入</button>
  </div>`;
// Keep the heading and controls within reach as the dialog body scrolls.
function renderDialog(kind, markup) {
  if (touchLayoutDialog.open) touchLayoutDialog.close();
  const content = $('#modal-content');
  const keepPosition = modal.open && modal.dataset.kind === kind;
  modalKind = kind;
  modal.dataset.kind = kind;
  modal.classList.toggle('model-viewer-dialog', kind === 'model-viewer');
  modal.removeAttribute('aria-describedby');
  content.innerHTML = markup;
  const title = content.querySelector('h2');
  title.id ||= 'dialog-title';
  modal.querySelector('.ink-head h2').replaceWith(title);
  modal.setAttribute('aria-labelledby', title.id);
  if (!keepPosition) content.scrollTop = 0;
  return content;
}

function openModal(kind){
  touchControls?.reset();
  disposeKeySettings?.();disposeKeySettings=null;
  if(kind==='guide')guideWeapon=weapons[selectedWeapon(game?.hero)]?selectedWeapon(game.hero):prefs.weapon;
  const renderers={contact:contactHTML,'match-failed':matchFailureHTML,'mobile-quality':mobileQualityHTML,guide:guideHTML,weapons:weaponsHTML,'training-weapons':trainingWeaponsHTML,'training-audio':trainingAudioHTML,characters:charactersHTML,mission:missionHTML,maps:mapsHTML,network:networkHTML,resources:resourcesHTML,settings:settingsHTML,guestbook:guestbookHTML,keys:()=>header('SETTINGS / CONTROLS','自定义按键','保存键位后生效；关闭返回设置。')+'<div id="key-settings"></div>',pause:pauseHTML};
  if(!running&&!ended&&pageKinds.has(kind)){
    showLobbyPage(kind);$('#page-content').innerHTML='<button class="game-back" data-route="home" aria-label="返回游戏大厅">← 返回大厅</button>'+(renderers[kind]||guideHTML)();
    if(kind==='network')networkLobby.mount($('#network-lobby'));
    if(kind==='mission')$('#page-content .mission-selected').scrollIntoView({block:'nearest',inline:'nearest'});
    $('#page-content').focus({preventScroll:true});return;
  }
  if(!modal.open)priorFocus=document.activeElement;
  if(running&&!paused){paused=true;game?.pause(true);}
  renderDialog(kind, (renderers[kind]||guideHTML)());
  if (kind === 'pause') {
    const summary=document.createElement('div');
    summary.className='pause-summary';
    const labels = [matchMapLabel];
    if(latestHud){
      const {weapon,weaponName,weaponAppearance,weapon2Name,weaponMode} = latestHud;
      const skin = weaponAppearance && weaponAppearance!=='original' ? nativeWeaponAppearanceName(weapon,weaponAppearance) : '';
      const primary = [weapons[weapon]?.name,weaponName,weaponStance(weapon,weaponMode),skin].filter(Boolean);
      labels.push([...new Set(primary)].join(' · ') + ' / 副兵器：' + (weapon2Name || '空'));
    }
    for(const label of labels){
      if(!label)continue;
      const line=document.createElement('div');
      uiText(line,label);
      summary.append(line);
    }
    $('#modal .pause-actions').before(summary);
    networkLobby?.client?.voice?.mount(summary);
    const storyRage = $('#story-infinite-rage');
    if (storyRage) {
      syncRageSwitch(storyRage, game.infiniteRage);
      storyRage.addEventListener('change', () => {
        if (currentMode !== 'story' || !running || !paused) return;
        game.setInfiniteRage(storyRage.checked);
        syncRageSwitch(storyRage, game.infiniteRage);
      });
    }
  }
  if (kind === 'mobile-quality') {
    modal.setAttribute('aria-describedby','quality-help');
    $('#mobile-quality-form').addEventListener('submit',event=>{
      event.preventDefault();
      const fields = event.currentTarget.elements;
      prefs.showMobileQuality = !fields.skip.checked;
      setPictureQuality(fields.quality.value);
      closeModal();
    });
  }
  if (kind === 'training-audio') {
    modal.setAttribute('aria-describedby', 'training-audio-description');
  }
  if(kind==='guestbook'){mountGuestbookInteractions();loadGuestbook();$('#guestbook-form').addEventListener('submit',submitGuestbook);}
  if(kind==='network')networkLobby.mount($('#network-lobby'));
  if(kind==='keys')disposeKeySettings=mountKeySettings($('#key-settings'),{bindings:keyBindings,storage:keyStorage,onSave:next=>{keyBindings=next;game?.setKeyBindings(next);refreshKeyGuide();}});
  if(!modal.open)modal.showModal();
  if(kind==='mission')$('#modal .mission-selected').scrollIntoView({block:'nearest',inline:'nearest'});
  if(kind==='contact'||kind==='guestbook')mountGroupTabs();
  if (kind === 'training-weapons') {
    const selected = $('[data-training-weapon][autofocus]') || $('[data-training-weapon]');
    selected?.focus({ preventScroll: true });
    selected?.scrollIntoView({ block: 'nearest' });
  }
  if (kind === 'characters') checkAppearanceOptions();
  if (kind === 'maps') {
    renderMapOptions();
    if (!originalManifest) loadMapList().catch(error => console.warn(error));
  }
  if (kind === 'weapons' && !nativeCombat) loadWeaponDetails();
}
function closeModal(){
  const previous=modalKind;disposeKeySettings?.();disposeKeySettings=null;if(modal.open)modal.close();modalKind='';
  if(ended){returnLobby();return;}
  if(running&&paused&&previous!=='pause'&&previous!=='training-weapons'){openModal('pause');return;}
  if(running&&paused){paused=false;const released=game?.pause(false);if(released)toast('已解除剧情锁定 · 可自由行动');}
  priorFocus?.focus?.();if(running&&!paused&&!matchMedia('(pointer:coarse)').matches)game?.requestMouseLock();
}
// A killed Android renderer never reaches catch/finally. Record only the mode
// in this tab until the first frame, so a reload can explain the interruption.
const startingKey = 'meteor-starting-match';
function markStarting(mode) {
  if (!mobileGraphics) return;
  try {
    if (mode) sessionStorage.setItem(startingKey, mode);
    else sessionStorage.removeItem(startingKey);
  } catch {}
}
function matchFailureMessage(error, fallback) {
  if (error?.code === 'TRAINING_OPPONENT_LOAD') return error.message;
  if (/creating WebGL context/i.test(error?.message)) return '无法启动 WebGL 2，请使用支持硬件加速的新版浏览器';
  if (error?.code === 'GRAPHICS_LOST' || /out of memory|allocation failed|无法分配贴图画布/i.test(error?.message))
    return '图形资源不足或已中断，请关闭其他标签页后重试';
  return fallback;
}

function matchFailureHTML(){
  return `<h2 class="modal-title" id="failure-title">对局加载失败</h2>
    <p class="modal-desc" id="failure-stage"></p>
    <div id="failure-reason"></div>
    <div class="failure-actions">
      <button type="button" class="primary-button" id="retry-match" autofocus>重新加载</button>
      <button type="button" class="secondary-button" id="retry-light" hidden>轻量演武</button>
      <button type="button" class="secondary-button" id="failure-close">返回大厅</button>
    </div>`;
}

function showMatchFailure(error, mapName){
  const mode = currentMode, mission = currentMissionId, light = currentLowBandwidth;
  const stage = `${mapName} · ${$('#load-step').textContent} · ${$('#load-status').textContent}`;
  const detail = error?.code === 'TRAINING_OPPONENT_LOAD' ? error.cause?.message : error?.message;
  const summary = matchFailureMessage(error);
  const reason = [summary, detail].filter(Boolean).join(' · ') || error?.name || '未知错误';
  const reload = $('#load-progress').value === 0;
  returnLobby();
  openModal('match-failed');
  modal.setAttribute('aria-describedby','failure-stage failure-reason');
  $('#failure-stage').textContent = stage;
  $('#failure-reason').textContent = reason.slice(0,320);
  $('#failure-close').onclick = closeModal;
  const retry = useLight => {
    closeModal();
    startMatch(mode, mission, undefined, undefined, useLight);
  };
  // A failed dynamic import may remain rejected in this document's module map.
  if (reload) {
    $('#retry-match').textContent = '刷新页面';
    $('#retry-match').onclick = () => location.reload();
  } else {
    $('#retry-match').onclick = () => retry(light);
    if (mode === 'training' && !light && $('#load-progress').value >= 2) {
      $('#retry-light').hidden = false;
      $('#retry-light').onclick = () => retry(true);
    }
  }
}

async function startMatch(mode = 'training', missionId = currentMissionId, isCurrent = () => true, roomSelection, lowBandwidth = false) {
  if (loadingMatch || characterSelectionBusy) return;
  const generation = ++matchLoadGeneration, originalIsCurrent = isCurrent;
  isCurrent = () => generation === matchLoadGeneration && originalIsCurrent();
  window.gameAnalytics?.send('start_clicked', {mode});
  currentMode = mode === 'network' ? 'network' : mode === 'story' ? 'story' : 'training';
  currentLowBandwidth = currentMode === 'training' && lowBandwidth;
  const mission = currentMode === 'story' ? missionById(missionId) : null;
  if (currentMode === 'story' && !mission) { toast('这段原版任务尚未开放'); return; }
  // Confirm in the click's user gesture, before loading the engine or scene.
  playConfirmation();
  if (mission) { currentMissionId = mission.id; prefs.mission = mission.id; save(); }
  const loadout = currentMode === 'training' ? trainingLoadout(prefs)
    : currentMode === 'network' ? { ...roomSelection, weaponAppearances: normalizeNativeWeaponAppearances(roomSelection?.weaponAppearances) }
    : prefs;
  const map = mission?.mapId ?? (currentMode === 'network' ? NETWORK_MAP : loadout.map);
  const mapName = mission ? missionMapName(mission) : maps[map]?.name || map;
  const selection = mission?.campaign && !prefs.characterSelected
    ? {character:0, characterAppearance:'original'}
    : battleCharacterSelection(loadout);
  const missionWeapon = currentMode === 'story' && prefs.missionWeapon && Object.hasOwn(weapons, prefs.missionWeapon) ? prefs.missionWeapon : '';
  const weapon = currentMode === 'story' ? missionWeapon : loadout.weapon || 'sword';
  const canLock = !matchMedia('(pointer:coarse)').matches;
  if (canLock && !needsGraphicsReload() && navigator.userActivation?.isActive) game?.requestMouseLock();
  if (modal.open) modal.close();
  $('#load-title').textContent = `正在准备「${mapName}」`;
  updateMatchLoad('正在启动游戏引擎…', 0);
  matchLoading(true);
  markStarting(currentMode);
  releaseMenuSnapshots();
  try {
    if (currentMode !== 'network' && networkLobby?.client) await networkLobby.leave(false);
    if (!isCurrent()) return;
    const instance = await ensureGame();
    if (!isCurrent()) return;
    const canvas = instance.canvas;
    if (canLock && navigator.userActivation?.isActive) instance.requestMouseLock();
    instance.frameMeter?.reset();
    applyWeaponAppearancePreferences(instance, loadout);
    instance.setInfiniteRage(currentMode === 'training' && prefs.infiniteRage);
    if (!isCurrent()) return;
    $('#page-content').replaceChildren();
    ended = false; paused = false; running = true; lastCombo = 0; lastHp = mission?.playerHp ?? 1000;
    clearDialogue();
    clearCombatFeedback();
    $('#lobby').classList.add('hidden');
    $('#game-hud').classList.remove('hidden');
    touchLayout.apply();
    document.body.classList.add('playing');
    matchMapLabel = mapName + (currentMode === 'network' ? ' · 联机对战' : mission?.campaign ? ' · ' + SIDE_TITLE : mission ? ' · 单机任务' : ' · 演武');
    latestHud = null;
    $('#hud-map').hidden = currentMode !== 'network';
    uiText($('#hud-map'), matchMapLabel);
    uiText($('#battle-hint-text'), withBattleKeys('原版招式演武 · 按 ' + keyHint('attack') + ' 出招'));
    updateMatchLoad(`正在载入${mapName}与出战人物…`, 2);
    // Restarts reuse a running renderer. Hold its normal RAF loop until the
    // first draw is ready so loading time can never become simulation debt.
    const warmDesktop = desktopClient?.isDesktop;
    if (warmDesktop) instance.menuIdle = true;
    await instance.start({ map, weapon, difficulty: currentMode === 'training' ? prefs.difficulty : undefined, ...selection, mode: currentMode,
      lowBandwidth: currentLowBandwidth, enemyCount: prefs.enemyCount, enemyOpponents: prefs.enemyOpponents, enemyWeapons: prefs.enemyWeapons, enemyWeaponAppearances: prefs.enemyWeaponAppearances });
    if (!isCurrent()) return;
    if (warmDesktop) {
      instance.setQuality(prefs.quality);
      updateMatchLoad('正在启用战斗界面和操作…', 7);
      await instance.prepareDesktopFrame(isCurrent);
      if (!isCurrent()) return;
    }
    instance.menuIdle = false;
    instance.frameOverlay.setVisible(prefs.showFps);
    // The first render uploads the scene textures. Keep the load screen and
    // interruption marker until the game's already scheduled frame has run.
    if (mobileGraphics) {
      await new Promise(requestAnimationFrame);
      if (!isCurrent()) return;
    }
    if (instance.renderer.getContext().isContextLost()) throw Object.assign(new Error('WebGL context lost'), {code:'GRAPHICS_LOST'});
    // 以实际生效的血量为准，演武已改为 3000
    lastHp = instance.hero?.maxHp ?? lastHp;
    window.gameAnalytics?.send('match_entered', {mode:currentMode});
    instance.setMuted(prefs.muted);
    if (!warmDesktop) {
      updateMatchLoad('正在启用战斗界面和操作…', 7);
      instance.setQuality(prefs.quality);
    }
    if (dialogueQueue.length && !dialogueTimer) nextDialogue();
    syncMusic();
    announce(currentMode === 'network' ? '联机战场载入中' : mission?.campaign ? SIDE_TITLE + ' · ' + mapName : mission ? mapName + ' · 单机任务' : '演武 · 开始', 2200);
    canvas.setAttribute('tabindex', '-1');
    canvas.focus();
    if (canLock && document.pointerLockElement !== canvas) uiText($('#battle-hint-text'), withBattleKeys('点击战场锁定鼠标 · 按 ' + keyHint('attack') + ' 出招'));
    updateMatchLoad('战场已就绪', $('#load-progress').max);
  } catch (error) {
    if (!isCurrent()) return;
    window.gameAnalytics?.send('load_failed', {mode:currentMode,kind:'match'});
    if (currentMode === 'network') throw new Error(matchFailureMessage(error, error?.message), {cause:error});
    console.error(error);
    showMatchFailure(error, mapName);
  } finally {
    if (generation !== matchLoadGeneration) return;
    markStarting(null);
    if (!isCurrent() && running) returnLobby();
    matchLoading(false);
    if (!running) syncScenery();
  }
}

$('#cancel-match-load').addEventListener('click', () => {
  if (!loadingMatch) return;
  ++matchLoadGeneration;
  markStarting(null);
  returnLobby();
  matchLoading(false);
  syncScenery();
});

function returnLobby() {
  if (touchLayoutDialog.open) touchLayoutDialog.close();
  touchControls?.reset();
  if (networkLobby?.client) { networkLobby.leave(); return; }
  running = false; paused = false; ended = false; latestHud = null;
  if (game) { game.menuIdle = true; game.frameOverlay.setVisible(false); game.exitToMenu(); }
  if (modal.open) modal.close();
  clearDialogue();
  clearCombatFeedback();
  $('#lobby').classList.remove('hidden');
  $('#game-hud').classList.add('hidden');
  $('#player-name').removeAttribute('translate');
  $('#enemy-name').removeAttribute('translate');
  document.body.classList.remove('playing');
  showLobbyPage('home');
  defaultMode.focus();
}

function weaponStance(weapon,mode){
  return weapon && nativeWeaponFamily(weapon)==='qiankun' ? QIANKUN_MODE_NAMES[mode] : '';
}

// A separate action beside the map keeps automatic pickup and the touch controls available.
const reviveHint = $('#revive-hint');
reviveHint.addEventListener('click', () => {
  if (!running || paused || loadingMatch || reviveHint.hidden || reviveHint.disabled) return;
  game.action('revive');
  $('#world').focus({preventScroll:true});
});
function updateReviveHint(revive) {
  if (revive && reviveHint.hidden && currentMissionId === 'sn13') {
    announce('冷燕倒下了 · 仍可追击王强', 3500);
  }
  if (reviveHint.hidden !== !revive) reviveHint.hidden = !revive;
  if (!revive) return;
  const progress = Math.round(revive.progress * 100) + '%';
  const label = revive.active ? '救治中 · ' + progress
    : revive.near ? '救治' + revive.name + ' · ' + keyHint('revive')
    : '靠近倒下的' + revive.name + ' · ' + keyHint('revive') + ' 救治';
  reviveHint.disabled = !revive.near || revive.active;
  reviveHint.style.setProperty('--progress', revive.active ? progress : '0%');
  uiText(reviveHint, '＋ ' + label);
}

function updateHUD(s){if(!running)return;
  const avatarId=game?.hero?.modelId??prefs.character,avatarAppearance=s.characterAppearance?.appearance||'original';
  const playerName=$('#player-name');
  const multiplayer=!!networkLobby?.session;
  if(playerName.translate===multiplayer)playerName.translate=!multiplayer;
  if(multiplayer){
    if(playerName.textContent!==game.hero.name)playerName.textContent=game.hero.name;
  }else uiText(playerName,appearanceCharacterName(avatarId,avatarAppearance));
  const seal=appearanceCharacterSeal(avatarId,avatarAppearance);
  if($('.player-seal').textContent!==seal)$('.player-seal').textContent=seal;
  $('#musket-reticle').classList.toggle('hidden',!s.musketAim);
  const pickup=$('#pickup-hint');pickup.classList.toggle('hidden',!s.pickup);if(s.pickup){pickup.disabled=!!s.pickup.full;uiText(pickup,s.pickup.full?s.pickup.name+' · '+(s.pickup.fullReason==='full-weapons'?'双兵器已满，按 '+keyHint('drop')+' 丢弃副兵器':s.pickup.fullReason==='full-rage'?'怒气已满':'气血已满'):'靠近自动拾取 '+s.pickup.name+' · '+(s.pickup.description||('气血 +'+s.pickup.heal)));}
  $('#hp-bar').style.width=Math.max(0,Math.min(100,s.hp/s.maxHp*100))+'%';uiText($('#hp-label'),`${Math.ceil(s.hp)} / ${s.maxHp}`);if($('#stamina-bar'))$('#stamina-bar').style.width=Math.max(0,Math.min(100,s.stamina||0))+'%';$('#rage-bar').style.width=Math.max(0,Math.min(100,s.rage))+'%';$('#rage-mode-label').hidden=!s.infiniteRage;
  const rules=currentMode==='network'?networkLobby?.session?.rules:null;if(rules){const title=NETWORK_MODES[rules.mode]+' · '+(rules.mode==='leader'?rules.scoreLimit+'杀获胜':'全灭对方获胜');uiText($('#hud-map'),title);}
  const time = Math.max(0, Math.ceil(rules ? rules.timeLimit - s.time : s.mission?.remaining ?? s.time));
  uiText($('#timer'),String(Math.floor(time/60)).padStart(2,'0')+':'+String(time%60).padStart(2,'0'));uiText($('#kills'),currentMode==='network'?s.kills??0:s.hits??s.kills??0);const counterLabel=$('#battle-counter-label');if(counterLabel)uiText(counterLabel,currentMode==='network'?'击败':'命中');uiText($('#deaths'),s.deaths);
  // Keep weapon swaps and Qiankun stance visible. Save cosmetic details for pause.
  latestHud = s;
  const weaponName = s.weaponName || weapons[s.weapon]?.name || '';
  const stance = weaponStance(s.weapon,s.weaponMode);
  const equipped = stance ? weaponName+' · '+stance : weaponName;
  uiText($('#hud-weapon'),equipped);
  const secondary = $('#hud-secondary');
  const hideSecondary = !s.weapon2Name;
  if(secondary.hidden!==hideSecondary)secondary.hidden=hideSecondary;
  uiText(secondary,s.weapon2Name || '');
  $('#enemy-status').classList.toggle('hidden',!s.enemy);if(s.enemy){
    const enemyLabel=$('#enemy-name');
    if(enemyLabel.translate===multiplayer)enemyLabel.translate=!multiplayer;
    const prefix=s.locked?'已锁定':'附近';
    if(multiplayer){
      const text=t(prefix)+' · '+s.enemy.name;
      if(enemyLabel.textContent!==text)enemyLabel.textContent=text;
    }else uiText(enemyLabel,prefix+' · '+s.enemy.name);
    $('#enemy-bar').style.width=Math.max(0,s.enemy.hp/s.enemy.maxHp*100)+'%';uiText($('#enemy-hp'),Math.ceil(s.enemy.hp)+' / '+s.enemy.maxHp+' · '+({hit:'受击',guard:'格挡',down:'倒地',recover:'起身'}[s.enemy.reaction]||(Number.isFinite(s.enemy.distance)?'距离 '+Math.round(s.enemy.distance):'')));}
  const objective = currentMode === 'story' ? s.mission?.objective : null;
  updateReviveHint(objective?.revive);
  $('#mission-goal').classList.toggle('hidden', currentMode !== 'story');
  if (currentMode === 'story') {
    const mission = missionById(currentMissionId);
    let goal = objective?.text || mission.objective;
    if (mission.objectiveType === 'eliminate') goal += ' · 剩余 ' + (s.enemies?.length ?? 0) + ' 人';
    else if (objective?.targetHp != null) {
      const name = objective.targetName || mission.protectName || mission.vipName;
      goal += ' · ' + (mission.id === 'sn13' ? '' : name + ' ') + Math.ceil(objective.targetHp) + ' / ' + objective.targetMaxHp;
    }
    uiText($('#mission-goal'), goal);
  }
  const statusText=(s.statuses||[]).map(item=>item.name+(item.period?' · 每'+item.period+'秒气血 '+item.value:item.statKey===10?' · 隐身':item.statKey===5?' · 移速 '+item.value+'%':' · '+({1:'气血上限',3:'攻击',4:'防御'}[item.statKey]||'属性')+' +'+item.value)+(item.remaining>0?' · '+Math.ceil(item.remaining)+'秒':'')).join('；');uiText($('#player-status'),statusText);$('#player-status').classList.toggle('hidden',!statusText);
  const comboFeedback=$('#combo-feedback'),comboText=s.moveName||(s.combo>1?`${s.combo} 连击`:'');lastCombo=s.combo;
  uiText(comboFeedback,comboText);
  comboFeedback.classList.toggle('named-move',!!s.moveName);if(!s.moveName)comboFeedback.dataset.command='';
  const burstReady = s.grounded && s.moveName !== '爆气' && !['down', 'recover'].includes(s.playerReaction) &&
    (s.rage >= RAGE_BURST.cost || s.infiniteRage);
  let hint;
  if (s.inputBlocked) hint = '剧情进行中 · 对话后恢复操作';
  else if (s.playerReaction === 'hit') hint = burstReady
    ? '受击中 · 按 '+keyHint('burst')+' 爆气解围'
    : '受击中 · 按住 '+keyHint('guard')+' 防御，恢复后接招';
  else if (s.queuedMoveName) hint = '已接招：'+s.queuedMoveName;
  else if (s.hp <= 0) hint = currentMode === 'story' ? '任务结束' : '胜败乃兵家常事 · 正在重返战场';
  else {
    const action = s.infiniteRage && currentMode === 'training' ? '无限怒气调试中 · 暂停后查看各兵器招式'
      : burstReady ? '按 '+keyHint('burst')+' 爆气震倒近身敌人'
      : s.locked ? '镜头跟随锁定目标 · 战斗镜头固定方向'
      : s.weapon === 'dart' ? '七星飞镖 · '+keyHint('attack')+' 投掷 · 暂停后可查看招式'
      : (game?.mouseLook?.locked ? '移动鼠标转视角 · ' : '点击画面锁定鼠标 · ')+keyHint('attack')+' 出招';
    hint = withBattleKeys(action, s.locked);
  }
  uiText($('#battle-hint-text'), hint);
  if(s.hp<lastHp){
    const hud=$('#game-hud');
    clearTimeout(damageTimer);
    hud.classList.add('damage-flash');
    damageTimer=setTimeout(()=>hud.classList.remove('damage-flash'),180);
  }
  lastHp=s.hp;
  drawMinimap(s);
}
function drawMinimap(s) {
  const c = $('#minimap'), ctx = c.getContext('2d'), w = c.width;
  ctx.clearRect(0, 0, w, w); ctx.save(); ctx.translate(w / 2, w / 2);
  ctx.strokeStyle = '#a6916050'; ctx.lineWidth = 1; ctx.strokeRect(-49, -49, 98, 98);
  ctx.beginPath(); ctx.moveTo(-65, 0); ctx.lineTo(65, 0); ctx.moveTo(0, -65); ctx.lineTo(0, 65); ctx.stroke();
  ctx.font = '8px sans-serif'; ctx.fillStyle = '#d9bf8d'; ctx.textAlign = 'center'; ctx.fillText(t('北'), 0, -61);
  const bounds = s.mapBounds;
  const scale = bounds ? 110 / Math.max(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ, 1) : 2.2;
  const cx = bounds ? (bounds.minX + bounds.maxX) / 2 : 0, cz = bounds ? (bounds.minZ + bounds.maxZ) / 2 : 0;
  const clamp = value => Math.max(-57, Math.min(57, value * scale));
  const project = point => [clamp(point.x - cx), clamp(point.z - cz)];
  for (const [actors, color] of [[s.enemies, '#ce6650'], [s.allies, '#83bdb3']]) {
    ctx.fillStyle = color;
    for (const actor of actors || []) {
      ctx.beginPath(); ctx.arc(...project(actor), 3, 0, Math.PI * 2); ctx.fill();
    }
  }
  const objective = s.mission?.objective;
  if (objective?.position) {
    const [x, z] = project(objective.position);
    ctx.strokeStyle = '#f0cc78'; ctx.lineWidth = 2; ctx.strokeRect(x - 4, z - 4, 8, 8);
  }
  if (objective?.revive?.position) {
    const [x, z] = project(objective.revive.position);
    // Leave enough room for the cross at the clipped edge of the round radar.
    const inset = Math.min(1, 64 / Math.hypot(x, z));
    ctx.save(); ctx.translate(x * inset, z * inset);
    ctx.fillStyle = '#13322d'; ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#99ffdf'; ctx.fillRect(-7, -2, 14, 4); ctx.fillRect(-2, -7, 4, 14);
    ctx.restore();
  }
  if (s.position) {
    const [x, z] = project(s.position);
    ctx.fillStyle = '#e4d8a9'; ctx.beginPath(); ctx.moveTo(x, z - 5); ctx.lineTo(x - 4, z + 4); ctx.lineTo(x + 4, z + 4); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}
function handleEvent(e){if(e.type==='training-weapon-picker'){if(running&&!paused&&!loadingMatch&&currentMode==='training')openModal('training-weapons');return;}if(e.type==='pointer-unlock'){if(game?.debugTools?.flying)return;if(running&&!paused&&!loadingMatch)openModal('pause');return;}if(e.type==='pointer-error'){toast(e.text);return;}if(e.type==='load'){if(loadingMatch&&Number.isInteger(e.completedSteps))updateMatchLoad(e.text,e.completedSteps);return;}if(!running)return;if(e.type==='lock'){showLockHint(e.text||'');return;}if(e.type==='dialogue'){showDialogue(e);return;}if(e.type==='move'){const feedback=$('#combo-feedback');feedback.textContent=e.text||'';feedback.classList.add('named-move');feedback.dataset.command=e.command||'';return;}if(['mission-diagnostic','mission-compatibility'].includes(e.type)){console.warn(e.text,e);return;}if(e.type==='hit'){
  // Incoming damage has its HP/HUD response; this displays the player's blow.
  if(!e.attackerHero)return;
  clearTimeout(hitTimer);const feedback=$('#hit-feedback');
  feedback.textContent=e.swordBreak?'破防':e.guarded?'被格挡':(e.knockdown?'击倒 · ':e.guardBypassed?'破防 · ':'')+(Number.isFinite(e.amount)?Math.round(e.amount):'命中');
  feedback.dataset.kind=e.guarded?'guard':e.knockdown?'knockdown':'hit';feedback.style.opacity=1;
  hitTimer=setTimeout(()=>feedback.style.opacity=0,420);
}else if(e.text)announce(e.text,e.type==='kill'?1600:2000);}
function resultMessage(mission, r) {
  if (!mission) return r.win ? '剑锋所指，皆为坦途。' : '整装，再出发。';
  if (r.win) return mission.successText || '守卫已击败。可以返回任务列表，选择下一场挑战。';
  if (r.reason === 'round-timeout') return '任务时限已到。';
  if (r.reason === 'enemy-treasure-delivered') return '敌方已将通关信物送达。下次在他们抵达终点前夺回信物。';
  if (r.reason === 'script-gate-destroyed') return '己方城门已被攻破。';
  const attacker = r.mission?.result?.defeatedBy;
  if (mission.id === 'sn13' && r.reason === 'player-death' && attacker) {
    return '你被「' + guestbookEscape(attacker) + '」击倒，气血耗尽。';
  }
  return mission.failureText || '孟星魂倒下了。重整兵器，再试一次。';
}
function handleEnd(r){
  window.gameAnalytics?.send('match_finished', {mode:currentMode,result:r.win?'win':'loss'});
  clearDialogue();clearCombatFeedback();running=false;ended=true;paused=true;game?.pause(true);
  const mission=currentMode==='story'?missionById(currentMissionId):null;
  if(mission&&r.win&&!prefs.completedMissions.includes(mission.id))prefs.completedMissions.push(mission.id);
  prefs.best=Math.max(Number(prefs.best)||0,r.kills||0);save();
  const title=mission?missionMapName(mission)+' · '+(r.win?'任务完成':'任务失败'):(r.win?'一剑定江湖':'胜负，留待来日');
  const message = resultMessage(mission, r);
  const next = r.win && mission?.next && sideMission(mission.next);
  const toPrologue = r.win && mission?.id === 'sn10';
  const onward = toPrologue
    ? `<button class="primary-button" data-continue-side>续入外传 · ${SIDE_TITLE}${icon('arrow')}</button>`
    : next ? `<button class="primary-button" data-do="story" data-mission="${next.id}">下一关 · ${missionMapName(next)}${icon('arrow')}</button>` : '';
  renderDialog('result', `<span class="result-seal">${r.win?'此战 · 胜':'再战 · 江湖'}</span>${header(mission?.campaign?SIDE_TITLE:mission?'THE ORIGINAL STORY':'THE DUEL IS OVER',title,message)}<div class="results-grid"><div><strong>${Number(r.kills)||0}</strong><span>击败对手</span></div><div><strong>${Number(r.deaths)||0}</strong><span>倒下次数</span></div><div><strong>${Math.round(Number(r.damage)||0)}</strong><span>造成伤害</span></div></div><div class="modal-actions">${onward}<button class="${onward ? 'secondary-button' : 'primary-button'}" data-do="restart"><span>再战一场</span>${icon('arrow')}</button>${mission?'<button class="secondary-button" data-open="mission">任务列表</button>':''}<button class="secondary-button" data-do="lobby">返回江湖</button></div>`);if(!modal.open)modal.showModal();
}
function toggleSound(){prefs.muted=!prefs.muted;game?.setMuted(prefs.muted);syncMusic();save();updateSelection();if(modalKind==='settings'||!running&&lobbyPage==='settings')openModal('settings');}
document.addEventListener('click',e=>{
  if(characterSelectionBusy||loadingMatch)return;
  const checkButton = e.target.closest('[data-check-update]');
  if (checkButton && updateButton) { checkDesktopUpdates(checkButton); return; }
  if (e.target.closest('[data-model-view]')) { openModelViewer(); return; }
  const viewAction = e.target.closest('[data-view-action]');
  if (viewAction) { modelViewer?.adjust(viewAction.dataset.viewAction); return; }
  const sceneryButton=e.target.closest('[data-scenery]');if(sceneryButton){scenery.choose(sceneryButton.dataset.scenery);return;}const sceneryAction=e.target.closest('[data-scenery-action]');if(sceneryAction){const action=sceneryAction.dataset.sceneryAction;if(action==='pause'){scenery.setPaused(!scenery.paused);sceneryAction.setAttribute('aria-pressed',String(scenery.paused));sceneryAction.setAttribute('aria-label',scenery.paused?'播放背景轮换':'暂停背景轮换');sceneryAction.textContent=scenery.paused?'▶':'Ⅱ';}else scenery.step(action==='previous'?-1:1);return;}
  const route=e.target.closest('[data-route]');if(route){e.preventDefault();if(route.dataset.route==='prep')playConfirmation();showLobbyPage(route.dataset.route);if(route.hasAttribute('data-loadout'))$('.hero-character').focus({preventScroll:true});return;}
  if(e.target.closest('[data-touch-layout]')){touchControls.reset();touchLayout.open();return;}
  if(e.target.closest('[data-reset-mouse]')){setMouseSensitivity(MOUSE_SENSITIVITY.defaultValue);return;}
  const settingsChoice=e.target.closest('[data-settings-tab]');if(settingsChoice){settingsTab=settingsChoice.dataset.settingsTab;openModal('settings');return;}
  if (e.target.closest('[data-continue-side]')) {
    currentMissionId = SIDE_MISSIONS[0].id;
    openModal('mission');
    const prologue = $('#modal .bridge-prologue');
    prologue.open = true;
    prologue.querySelector('summary').focus();
    return;
  }
  const campaign = e.target.closest('[data-campaign]');
  if (campaign) {
    const list = campaign.dataset.campaign === 'ferry' ? SIDE_MISSIONS : NATIVE_MISSIONS;
    if (!list.some(m => m.id === currentMissionId)) {
      currentMissionId = (list.find(m => m.id === prefs.mission) || list[0]).id;
      openModal('mission');
    }
    return;
  }
  const missionChoice = e.target.closest('[data-select-mission]');
  if (missionChoice) {
    currentMissionId = missionChoice.dataset.selectMission;
    const layout = missionChoice.closest('.mission-layout');
    for (const card of layout.querySelectorAll('.mission-card')) {
      const selected = card === missionChoice;
      card.classList.toggle('mission-selected', selected);
      card.setAttribute('aria-pressed', String(selected));
    }
    layout.querySelector('.mission-detail').innerHTML = missionDetailHTML(missionById(currentMissionId));
    missionChoice.scrollIntoView({block:'nearest',inline:'nearest'});
    return;
  }
  const sound=e.target.closest('.sound-toggle');if(sound){toggleSound();return;}
  const trainingAudio=e.target.closest('[data-training-audio]');
  if (trainingAudio && modalKind === 'training-audio') {
    closeModal();
    if (trainingAudio.dataset.trainingAudio === 'enabled' && prefs.muted) toggleSound();
    startMatch();
    return;
  }
  const guideChoice=e.target.closest('[data-guide-weapon]');if(guideChoice&&(modalKind==='guide'||!running&&lobbyPage==='guide')&&weapons[guideChoice.dataset.guideWeapon]){guideWeapon=guideChoice.dataset.guideWeapon;$$('[data-guide-weapon]').forEach(button=>{const selected=button.dataset.guideWeapon===guideWeapon;button.classList.toggle('selected',selected);button.setAttribute('aria-pressed',String(selected));});$('#guide-move-panel').innerHTML=renderNativeMoveGuide(guideWeapon);return;}
  const filter = e.target.closest('[data-map-filter]');
  if (filter) { filterMapOptions(filter.dataset.mapFilter); return; }
  const map=e.target.closest('[data-map]');if(map&&!running){selectMap(map.dataset.map);return;}
  const weaponAppearance=e.target.closest('[data-weapon-appearance]');if(weaponAppearance){chooseWeaponAppearance(prefs.weapon,weaponAppearance.dataset.weaponAppearance);return;}
  const trainingSecondary=e.target.closest('[data-training-secondary]');if(trainingSecondary){selectTrainingWeapon(Number(trainingSecondary.dataset.trainingSecondary));return;}
  const trainingWeapon=e.target.closest('[data-training-weapon]');if(trainingWeapon){selectTrainingWeapon(trainingWeapon.dataset.trainingWeapon);return;}
  const weapon=e.target.closest('[data-weapon]');if(weapon){selectMenuWeapon(weapon.dataset.weapon);if(modal.open&&modalKind==='weapons')openModal('weapons');return;}
  const character=e.target.closest('[data-pick-character], [data-pick-appearance]');if(character){const appearance=character.dataset.pickAppearance||'original',id=character.dataset.pickCharacter===undefined?0:Number(character.dataset.pickCharacter);selectCharacter(id,appearance);return;}
  const nav=e.target.closest('[data-panel]');if(nav){if(['network','mission'].includes(nav.dataset.panel))playConfirmation();if(nav.dataset.panel==='home'){if(modal.open)closeModal();}else openModal(nav.dataset.panel);return;}
  const opener=e.target.closest('[data-open]');if(opener){if(['network','mission'].includes(opener.dataset.open))playConfirmation();openModal(opener.dataset.open);return;}
  const action=e.target.closest('[data-do]');if(action){switch(action.dataset.do){case'play':if(running)closeModal();else showLobbyPage('prep');break;case'restart':startMatch(currentMode, undefined, undefined, undefined, currentLowBandwidth);break;case'story':startMatch('story',action.dataset.mission||currentMissionId);break;case'resume':closeModal();break;case'prepare':returnLobby();showLobbyPage('prep');break;case'lobby':returnLobby();break;case'sound':toggleSound();break;}}
});
$('#start-game').addEventListener('click', () => {
  if (prefs.muted) openModal('training-audio');
  else startMatch();
});
$('#training-music').addEventListener('change', event => {
  prefs.trainingMusic = event.currentTarget.value;
  save();
  syncMusic();
});
$('#training-enemy-count').addEventListener('input', event => {
  prefs.enemyCount = trainingEnemyCount(event.currentTarget.valueAsNumber);
  updateEnemyCount();
});
$('#training-enemy-count').addEventListener('change', () => {
  prefs.enemyOpponents = prefs.enemyOpponents.slice(0, prefs.enemyCount);
  pruneTrainingOpponentLoadout();
  updateTrainingOpponents();
  save();
});
$('#training-opponents').addEventListener('toggle', event => {
  if (event.currentTarget.open) checkAppearanceOptions().then(() => renderTrainingOpponents());
});
$('#training-opponents').addEventListener('click', event => {
  const tab = event.target.closest('[data-opponent-tab]');
  if (tab) { opponentTab = tab.dataset.opponentTab === 'original' ? 'original' : 'featured'; renderTrainingOpponents(); return; }
  const remove = event.target.closest('[data-remove-opponent]');
  if (remove) {
    prefs.enemyOpponents = trainingOpponentSelection(prefs.enemyOpponents.filter(key => key !== remove.dataset.removeOpponent), prefs.enemyCount).map(option => option.key);
    pruneTrainingOpponentLoadout();
    updateTrainingOpponents(); save(); return;
  }
  const card = event.target.closest('[data-opponent-key]');
  if (card) {
    const key = card.dataset.opponentKey;
    const selection = prefs.enemyOpponents.filter(item => item !== key);
    if (!card.classList.contains('selected')) selection.push(key);
    prefs.enemyOpponents = trainingOpponentSelection(selection, prefs.enemyCount).map(option => option.key);
    pruneTrainingOpponentLoadout();
    updateTrainingOpponents(); save();
  }
});
$('#training-opponents').addEventListener('change', event => {
  const weaponSelect = event.target.closest('[data-opponent-weapon]');
  if (weaponSelect) {
    const key = weaponSelect.dataset.opponentWeapon;
    if (weaponSelect.value && Object.hasOwn(weapons, weaponSelect.value) && prefs.enemyOpponents.includes(key)) prefs.enemyWeapons[key] = weaponSelect.value;
    else delete prefs.enemyWeapons[key];
    // 换兵器后旧皮肤通常不再属于新兵器，回到原版皮肤并重绘皮肤下拉。
    delete prefs.enemyWeaponAppearances[key];
    pruneTrainingOpponentLoadout();
    updateTrainingOpponents();
    save();
    return;
  }
  const appearanceSelect = event.target.closest('[data-opponent-appearance]');
  if (!appearanceSelect) return;
  const key = appearanceSelect.dataset.opponentAppearance, weapon = prefs.enemyWeapons[key];
  if (weapon && prefs.enemyOpponents.includes(key) && appearanceSelect.value !== 'original' && nativeWeaponAppearance(weapon, appearanceSelect.value)) prefs.enemyWeaponAppearances[key] = appearanceSelect.value;
  else delete prefs.enemyWeaponAppearances[key];
  pruneTrainingOpponentLoadout();
  appearanceSelect.value = prefs.enemyWeaponAppearances[key] || 'original';
  save();
});
$('#training-opponent-search').addEventListener('input', event => {
  opponentQuery = event.currentTarget.value;
  renderTrainingOpponents();
});
$('#start-low-bandwidth').addEventListener('click', () => startMatch('training', undefined, undefined, undefined, true));$('#close-modal').addEventListener('click',closeModal);$('#pause-button').addEventListener('click',()=>openModal('pause'));
modal.addEventListener('cancel',e=>{e.preventDefault();closeModal();});modal.addEventListener('click',e=>{if(e.target===modal){const r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeModal();}});
document.addEventListener('keydown',e=>{if(e.key!=='Escape'||e.defaultPrevented||touchLayoutDialog.open||modal.open||gallery.open||loadingMatch)return;if(running){e.preventDefault();openModal('pause');}else if(lobbyPage!=='home'){e.preventDefault();showLobbyPage('home');}});
document.addEventListener('input',e=>{
  if(e.target.id==='mouse-sensitivity'){setMouseSensitivity(e.target.valueAsNumber);return;}
  if(e.target.id==='map-search')filterMapOptions();
});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&running&&!paused&&!loadingMatch)openModal('pause');syncMusic();});
window.addEventListener('blur',()=>{if(running&&!paused&&!loadingMatch)openModal('pause');});
document.addEventListener('change',e=>{
  if(e.target.id==='frame-limit'){
    prefs.frameLimit = battleFrameLimit(e.target.value);
    game?.setFrameLimit(prefs.frameLimit);
    save();
    return;
  }
  if(e.target.id==='show-fps'){prefs.showFps=e.target.checked;game?.frameOverlay?.setVisible(running && prefs.showFps);save();return;}
  if(e.target.id==='infinite-rage'){prefs.infiniteRage=e.target.checked;game?.setInfiniteRage(currentMode==='training'&&prefs.infiniteRage);save();updateSelection();return;}if(e.target.id==='quality'){setPictureQuality(e.target.value);return;}if(e.target.id==='show-mobile-quality'){prefs.showMobileQuality=e.target.checked;save();return;}if(e.target.id==='character-appearance'){selectCharacter(0,e.target.value);return;}if(e.target.id==='mission-weapon-select'){const value=e.target.value;prefs.missionWeapon=Object.hasOwn(weapons,value)?value:'';save();refreshMissionLoadout();return;}if(e.target.id==='mission-appearance-select'){const weapon=e.target.dataset.weapon;if(Object.hasOwn(weapons,weapon))chooseWeaponAppearance(weapon,e.target.value);return;}if(e.target.id==='difficulty'){prefs.difficulty=e.target.value;save();updateSelection();}});
$('#appearance-toggle').addEventListener('click',()=>{const appearances=FEATURED_APPEARANCES.filter(id=>readyAppearances.has(id));selectCharacter(0,appearances[(appearances.indexOf(trainingLoadout(prefs).characterAppearance)+1)%appearances.length]);});

$('#difficulty-toggle').addEventListener('click',()=>{prefs.difficulty=prefs.difficulty==='normal'?'hard':'normal';save();updateSelection();toast(prefs.difficulty==='hard'?'已切换：江湖高手':'已切换：江湖新手');});
$('#fullscreen').addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();else toast('当前浏览器不支持全屏，可使用浏览器全屏模式');}catch{toast('当前浏览器暂不允许全屏');}});
$('#pickup-hint').addEventListener('click',()=>{game?.action('pickup');$('#world').focus();});
touchControls = mountTouchControls($('.touch-controls'), {
  enabled: () => running && !paused && !loadingMatch,
  action: (name, active) => game?.action(name, active)
});

networkLobby=new NetworkLobby({getGame:()=>game,getSelection:()=>({...battleCharacterSelection(prefs),weapon:prefs.weapon,weaponAppearances:prefs.weaponAppearances}),onStart:(isCurrent,selection)=>startMatch('network',undefined,isCurrent,selection),onNotice:text=>toast(text),onResult:()=>{window.gameAnalytics?.send('match_finished',{mode:'network',result:'ended'});openModal('network');},onStop:text=>{returnLobby();toast(text);}});
window.addEventListener('meteor:locale',()=>{
  if(opponentQuery)renderTrainingOpponents();
  for(const actor of game?.enemies||[])game._paintNameplate(actor);
  if($('#map-search')?.value)filterMapOptions();
});
initLocale();
window.gameAnalytics?.send('game_loaded', {duration_ms:window.gameAnalytics.elapsed(),webgl:window.gameAnalytics.webgl});
renderTrainingOpponents();
updateSelection();
if (migratedPlayer || migratedOpponents || Object.hasOwn(NATIVE_APPEARANCES, linkedAppearance)) save();
syncScenery();
syncMusic();

let interruptedMode;
if (mobileGraphics) {
  $('#lobby').insertAdjacentHTML('afterbegin',rotationHint);
  $('#load-screen').insertAdjacentHTML('beforeend',rotationHint);
  try { interruptedMode = sessionStorage.getItem(startingKey); } catch {}
  if (interruptedMode) {
    markStarting(null);
    prefs.quality = 'low';
  }
  if (prefs.showMobileQuality || interruptedMode) openModal('mobile-quality');
}
window.addEventListener('pagehide', () => { if(networkLobby?.client?.voice)networkLobby.leave(false); scenery.stop(); menuSnapshots?.clear(); });
document.addEventListener('visibilitychange', syncScenery);
window.addEventListener('pageshow', event => { if (event.persisted && !running) syncScenery(); });


// Keep the enlarged QR above the contact dialog and return focus on close.
document.addEventListener('click', event => {
  const trigger = event.target.closest('.qr-zoom');
  if (!trigger) return;
  const viewer = document.createElement('dialog');
  viewer.className = 'qr-viewer';
  viewer.setAttribute('aria-labelledby', 'qr-title');
  const key = trigger.dataset.group;
  const {label, number, image, scan} = contactGroups[key];
  viewer.innerHTML = `<header class="ink-head"><h2 class="modal-title" id="qr-title">${scan}</h2>
    <button class="icon-button" type="button" aria-label="关闭大图" autofocus>${icon('close')}</button></header>
    <figure><div class="qr-code" data-group="${key}"><img src="${image}" alt="${label}二维码大图"></div>
      <figcaption><strong translate="no">流星续剑录·江湖遗梦 2027</strong><span>${label}号</span> ${number}</figcaption>
    </figure>`;
  const close = viewer.querySelector('.icon-button');
  close.before(modal.querySelector('.locale-switch').cloneNode(true));
  close.onclick = () => viewer.close();
  document.body.append(viewer);
  viewer.addEventListener('click', e => { if (e.target === viewer) viewer.close(); });
  viewer.addEventListener('close', () => { viewer.remove(); trigger.focus(); }, {once:true});
  viewer.showModal();
});

// Commit a trial desktop patch only after the lobby module finishes initialization.
desktopClient?.reportReady?.();
