import * as THREE from './vendor/three.module.js';
import { NativeScriptVM, NativeScriptError, parsePst, normalizePstPath, createPstIncludeResolver } from './native-script.js';
import { getNativeMission } from './native-missions.js';
import { clearNativeScriptItems, NATIVE_SCRIPT_ITEM_PROVENANCE } from './native-items.js';
import { validNativeWeatherSetting, NATIVE_WEATHER_PROVENANCE } from './native-weather.js';
import { findNativeEnemy, findNativeVisibleEnemy, nativeEnemies, NATIVE_AWARENESS } from './native-awareness.js';
import { NATIVE_NPC_COMBAT_PROVENANCE } from './native-npc-combat.js';
import {nativeSameTeam} from './native-teams.js';
import { SceneHazards } from './native-scene-hazards.js';
import { NativeMissionTreasure } from './native-mission-treasure.js';

const ORIGINAL_ROOT = new URL('./assets/original/', import.meta.url);
const SCALE = .08;
// Meteor 9.07.16: 004f2c6f passes 80 to the 3D team query (004f3e90).
const REVIVE_RANGE = 80 * SCALE;
const PERFORM_TICK = .33; // 00504be8 (NPC), 004bfff2 (player)
const SEARCH_SECONDS = 2.5; // Web timing for autonomous pursuit, independent of PST timers.
const position = point => new THREE.Vector3(point[0] * SCALE, point[2] * SCALE, -point[1] * SCALE);
const plain = value => typeof value === 'string' ? value.replace(/^"|"$/g, '') : value;
const alive = actor => !!actor && !actor.dead && !actor.disposed && !actor.scriptRemoved && actor.hp > 0;

// This bridges original PST callbacks to the browser engine. Script order, NPC
// configuration, dialogue, waypoints and object callbacks come from source files.
// Adapter timing, perception and the original rule checks are identified
// in provenance; unsupported API commands never silently claim success.
export class NativeMissionHost {
  static async create(game, options = {}) {
    const host = new NativeMissionHost(game, options); await host.initialize(); return host;
  }
  constructor(game, { mapId = game.currentMap?.id, sources = null, fetcher = globalThis.fetch,
    compatibility = true, onEvent = null, scriptCadence = .05, random = Math.random,
    playerWeaponId = null } = {}) {
    this.game = game; this.mapId = mapId; this.manifest = game.manifest;
    // 任务页自选的出战兵器：只替换玩家起始主兵器，关卡 NPC、气血与流程仍读原脚本。
    this.playerWeaponId = Number.isFinite(Number(playerWeaponId)) && Number(playerWeaponId) > 0 ? Number(playerWeaponId) : null;
    // Window.fetch requires Window as its receiver in some browsers. Keep that
    // receiver when storing the native function on this host (or injecting it).
    this.fetcher = (...args) => Reflect.apply(fetcher, globalThis, args);
    this.onEvent = onEvent || (event => game.onEvent?.(event)); this.compatibility = compatibility;
    this.sourceCache = new Map(sources instanceof Map ? [...sources].map(([f, s]) => [normalizePstPath(f), s]) : Object.entries(sources || {}).map(([f, s]) => [normalizePstPath(f), s]));
    this.sourceIndex = new Map((this.manifest.scripts || []).map(record => [normalizePstPath(record.source.path), record]));
    this.sourcePromises = new Map(); this.programCache = new Map(); this.actors = new Map(); this.npcVms = new Map();
    this.sceneItems = new Map(); this.sceneNames = new Map(); this.targets = new Map(); this.pending = new Set();
    this.nextScriptId = 1; this.clock = 0; this.accumulator = 0; this.idleAccumulator = 0;
    this.random = random; this.randomSeries = new Map();
    this.mission = getNativeMission(mapId);
    this.vipName = this.mission?.vipName || null;
    // sn05 BackGuard interleaves Perform and ChangeBehavior. Use the
    // original stack here without retiming unrelated story introductions.
    this.stackedPerform = mapId === 'sn05';
    this.scriptCadence = scriptCadence; this.started = false; this.disposed = false;
    this.disabledCallbacks = new Set(); this.diagnosticKeys = new Set(); this.diagnostics = []; this.stdout = []; this.dialogues = [];
    this.compatibilityUsed = []; this.nativeCallCount = 0; this.npcScripts = new Map(); this.scriptResult = 0; this.gateWinner = 0;
    this.raycaster = new THREE.Raycaster();
    this.provenance = {
      scripts: 'Original Level/*.pst, scene PST and PScriptLib includes; source bytes preserved.',
      configuration: 'NPC Model/Weapon/Team/View/Spawn/HP and player Spawn/HP/Weapon read from original globals.',
      navigation: 'Original Level/*.wp positions and links; browser Dijkstra projects waypoints onto collision floors, and requests original takeoff when a nearby goal is elevated and NPC Jump>0. Original navigation/decision timing remains unverified.',
      perception: `${NATIVE_AWARENESS.provenance} Native units×0.08; eye points, collision rays and nearest selection are Web adapters. Full AI decisions/timing remain unverified.`,
      timing: this.stackedPerform ? 'sn05: guard and pause use two 0.33s ticks per unit. Rendering and retreat steering use the Web clock.' :
        'PST pause/guard numeric durations are treated as seconds; dialogue display duration is a browser reading aid.',
      performAttack: 'NPC Perform attack is a browser single-attack intent, kept until the normal engine target/range/line-of-sight checks accept an attack. Original exact Perform timing remains unverified; PlayerPerform attack remains unsupported.',
      rule10: '004aef70 routes Rule 10 to 004ec0a0. A nonempty opposing team must be entirely defeated.',
      sceneClock: 'Misc gettime is integer milliseconds from the host clock, matching sn09 Def.h step1000; native exact clock scheduling remains unverified.',
      rand: 'PST rand(first,last) uses both endpoints (jug.pst drops 01–04 and sn07 traps 0–6). Browser random sequence differs from the original.',
      randomSeries: 'Original sn09 four inclusive floor rings are shuffled without repetition using Web Fisher-Yates; original PRNG sequence remains unverified.',
      vip: '004c33e0 resolves vip within the caller team and enemyvip across teams. Campaign leaders are selected by mission identity.',
      timeout: 'Story RoundTime minutes impose a host timeout fallback; native exact timeout event ordering remains unverified.'
    };
    this.provenance.scriptItems = NATIVE_SCRIPT_ITEM_PROVENANCE;
    this.provenance.combatDecisions = NATIVE_NPC_COMBAT_PROVENANCE;
    this.provenance.weather = NATIVE_WEATHER_PROVENANCE;
    this.sceneSettings = {};
  }
  emit(event) { this.onEvent(event); }
  diagnostic(code, message, detail = {}) {
    const key = `${code}:${detail.file || ''}:${detail.api || ''}:${message}`;
    if (this.diagnosticKeys.has(key)) return;
    this.diagnosticKeys.add(key); const event = { type: 'mission-diagnostic', code, text: message, ...detail };
    this.diagnostics.push(event); this.emit(event); this.publishState();
  }
  unsupported(api, args, context) {
    this.diagnostic('UNSUPPORTED_NATIVE', `原脚本 API 尚未接入：${api}`, { api, arguments: args, file: context?.location?.file });
    throw new NativeScriptError(`Mission host does not implement ${api}`, context?.location, 'UNKNOWN_NATIVE');
  }
  async readSource(file) {
    file = normalizePstPath(file);
    if (this.sourceCache.has(file)) return this.sourceCache.get(file);
    if (!this.sourcePromises.has(file)) this.sourcePromises.set(file, (async () => {
      const record = this.sourceIndex.get(file);
      if (!record) throw new Error(`Original PST source ${file} is not in the imported manifest`);
      const response = await this.fetcher(new URL(record.utf8, ORIGINAL_ROOT));
      if (!response.ok) throw new Error(`Original PST ${file}: ${response.status}`);
      const source = await response.text(); this.sourceCache.set(file, source); return source;
    })());
    return this.sourcePromises.get(file);
  }
  async prepare(file, ancestry = []) {
    file = normalizePstPath(file);
    if (ancestry.includes(file)) throw new Error(`PST include cycle ${[...ancestry, file].join(' -> ')}`);
    if (this.programCache.has(file)) return this.programCache.get(file);
    const program = parsePst(await this.readSource(file), { file });
    for (const node of program.body) if (node.type === 'Include') await this.prepare(normalizePstPath(node.name, file), [...ancestry, file]);
    this.programCache.set(file, program); return program;
  }
  async makeVm(file, actorId = null) {
    file = normalizePstPath(file); const program = await this.prepare(file);
    const vm = new NativeScriptVM({ natives: this.natives(actorId), onEvent: event => {
      if (event.type === 'native-call') this.nativeCallCount++;
      else if (event.type === 'unknown-native') this.diagnostic('UNKNOWN_NATIVE', `原脚本调用未实现的 ${event.name}`, { api: event.name, file: event.location?.file, location: event.location });
    } }).load(program, { file, resolveInclude: createPstIncludeResolver(this.sourceCache) });
    vm.contextFile = file; vm.contextActorId = actorId; return vm;
  }
  call(vm, name, args = [], fatal = false) {
    if (!vm?.hasFunction(name)) return undefined;
    const key = `${vm.contextFile}:${name}`; if (this.disabledCallbacks.has(key)) return undefined;
    try { return vm.call(name, args); }
    catch (error) {
      this.diagnostic(error.code || 'SCRIPT_ERROR', error.message, { file: vm.contextFile, callback: name });
      this.disabledCallbacks.add(key); if (fatal) throw error; return undefined;
    }
  }
  bindScene(map) {
    const des = map.metadata.files.find(file => file.parsed?.format === 'DES')?.parsed;
    for (const [index, object] of (des?.objects || []).entries()) {
      const instance = this.game.getSceneObject?.(object.name) || map.sceneObjects?.get(object.name.toLowerCase()) || null;
      const record = { id: index + 1, name: object.name, source: object, instance, pose: instance?.pose ?? 0, state: instance?.state ?? 0,
        attributes: instance?.attributes || { active: 1, collision: object.properties.blockplayer === 'no' ? 0 : 1, interactive: 0 },
        scriptClass: plain(object.properties.name || ''), position: position(object.position || [0, 0, 0]) };
      this.sceneItems.set(record.id, record); this.sceneNames.set(object.name.toLowerCase(), record);
    }
    // These invisible blockers belong to the matching visible barricades.
    // Keep movement on the blocker and dispatch damage to the PST owner.
    this.gateTargets = new Map();
    if (this.mapId !== 'sn03' && this.mapId !== 'sn04') return;
    const suffix = this.mapId === 'sn03' ? '01' : '';
    for (const side of ['A', 'B']) {
      const box = this.sceneItem(`D_${side}Pd02Box${suffix}`)?.instance;
      const gate = this.sceneItem(`D_${side}Pdoor${suffix}`)?.instance;
      if (box && gate) this.gateTargets.set(box, gate);
    }
  }
  startScene() {
    this.call(this.sceneVm, 'Scene_OnLoad', [], true);
    this.call(this.sceneVm, 'Scene_OnInit', [], true);
    if (this.mapId === 'sn03') this.hazards = new SceneHazards(this.sceneItems.values());
  }
  async initialize() {
    const map = this.game.currentMap;
    if (!map || map.id !== this.mapId) throw new Error('Mission host requires its actual original map to be loaded first');
    this.map = map; this.points = new Map((map.points || map.metadata.waypoints?.points || []).map(point => [point.id, {
      ...point, position: point.position?.isVector3 ? point.position.clone() : position(point.position)
    }]));
    for (const point of this.points.values()) {
      const floor = this.game._ground?.(point.position.x, point.position.z, point.position.y + 3);
      point.navigationPosition = floor ? new THREE.Vector3(point.position.x, floor.point.y + .015, point.position.z) : point.position;
    }
    this.bindScene(map);
    this.levelVm = await this.makeVm(`level/${this.mapId}_.pst`);
    this.sceneVm = await this.makeVm(`${this.mapId}/${this.mapId}.pst`);
    this.level = this.levelVm.snapshot(); this.rule = this.level.Rule; this.roundTime = this.level.RoundTime;
    if (this.mission?.objectiveType === 'deliver') this.treasure = new NativeMissionTreasure(this);
    return this;
  }
  async start() {
    if (this.started || this.disposed) return this;
    const hero = this.game.hero;
    if (!hero) throw new Error('Mission player is absent');
    // A selected character model may share its display name with a story NPC.
    hero.name = '孟星魂';
    hero.scriptId = 0; hero.scriptControlled = false; hero.scriptActionAt = 0; hero.team = this.level.PlayerTeam ?? 1;
    hero.maxHp = hero.hp = this.level.PlayerHP ?? 1000; hero.hpSourceVerified = true;
    hero.scriptConfig = { ...this.level, sourceFile: `Level/${this.mapId}_.pst`, scriptId: 0 };
    hero.weaponId = this.playerWeaponId ?? this.level.PlayerWeapon; hero.weapon2Id = this.level.PlayerWeapon2;
    const playerSpawn = this.points.get(this.level.PlayerSpawn);
    if (!playerSpawn) throw new Error(`Original player waypoint ${this.level.PlayerSpawn} is absent`);
    if (this.game.placeScriptPlayer) await this.game.placeScriptPlayer({ ...hero.scriptConfig, spawn: playerSpawn, hp: hero.maxHp, weaponId: hero.weaponId, weapon2Id: hero.weapon2Id });
    else {
      this.game._placeFighter?.(hero, { name: `WP${playerSpawn.id}`, position: playerSpawn.position });
      hero.maxHp = hero.hp = this.level.PlayerHP ?? 1000;
    }
    if (this.disposed) return this;
    this.actors.set(0, hero); this.started = true;
    this.startScene();
    this.call(this.levelVm, 'OnInit', [0], true); this.call(this.levelVm, 'OnStart', [], true);
    await this.flushPending();
    if (this.disposed) return this;
    this.call(this.levelVm, 'OnUpdate'); this.processPerformances(0); this.updateControls(); this.publishState();
    return this;
  }
  async flushPending() { while (this.pending.size) await Promise.all([...this.pending]); }
  addNpc(script) {
    const file = normalizePstPath(`level/${String(script).replace(/\.pst$/i, '')}.pst`), scriptId = this.nextScriptId++;
    // AddNPC returns its source ID synchronously, but asset IO is asynchronous.
    // Preserve request order for brain startup draws and OnInit/OnStart; model
    // download completion must not reorder the mission's logical actors.
    const task = (this.npcInstantiationTail||Promise.resolve()).then(()=>this.disposed || this.completed ? null : this.instantiateNpc(file,scriptId)).catch(error => {
      if (!this.disposed) this.diagnostic('NPC_LOAD_FAILED', `原角色载入失败：${script}`, { file, message: error.message });
      throw error;
    }); this.npcInstantiationTail=task.catch(()=>{}); this.pending.add(task);
    task.finally(() => this.pending.delete(task)).catch(() => {}); return scriptId;
  }
  async instantiateNpc(file, scriptId) {
    const vm = await this.makeVm(file, scriptId); if (this.disposed || this.completed) return;
    const raw = vm.snapshot(), spawn = this.points.get(raw.Spawn);
    if (!spawn) throw new Error(`${file}: original NPC Spawn waypoint ${raw.Spawn} is absent`);
    const config = { scriptId, sourceFile: file, name: raw.Name, modelId: raw.Model, weaponId: raw.Weapon,
      weapon2Id: raw.Weapon2, team: raw.Team, hp: raw.HP, spawn, spawnIndex: raw.Spawn,
      nativeGlobals: raw, view: raw.View, think: raw.Think };
    if (typeof this.game.createScriptActor !== 'function') throw new Error('Engine createScriptActor bridge is absent');
    let actor;
    try { actor = await this.game.createScriptActor(config); }
    catch (error) { if (this.disposed) return; throw error; }
    if (this.disposed || this.completed) {
      if (this.game.removeScriptActor) this.game.removeScriptActor(actor);
      else {
        actor.disposed = true; this.game._disposeNameplate?.(actor); actor.character?.dispose(); actor.root?.removeFromParent();
        this.game.enemies = this.game.enemies?.filter(existing => existing !== actor) || [];
      }
      return;
    }
    Object.assign(actor, { scriptId, name: raw.Name, modelId: raw.Model, weaponId: raw.Weapon, weapon2Id: raw.Weapon2,
      team: raw.Team, hp: raw.HP, maxHp: raw.HP, hpSourceVerified: true, scriptControlled: true, scriptConfig: raw,
      scriptIntent: { mode: 'wait', waypointIds: [], cursor: 0, targetId: null, source: file },
      scriptQueue: [], scriptPerform: null, scriptAttackRequested: false, missionVm: vm });
    this.actors.set(scriptId, actor); this.npcVms.set(scriptId, vm); this.npcScripts.set(scriptId, file);
    if (Array.isArray(this.game.enemies) && !this.game.enemies.includes(actor)) this.game.enemies.push(actor);
    this.call(vm, 'OnInit', [scriptId], true); this.call(vm, 'OnStart', [], true);
    this.emit({ type: 'mission-npc', scriptId, name: raw.Name, config, source: file }); return actor;
  }
  actor(id, includeDead = true) { const actor = this.actors.get(Number(id)); return actor && !actor.scriptRemoved && !actor.disposed && (includeDead || alive(actor)) ? actor : null; }
  findActor(name, includeDead = false, requester = this.actor(0)) {
    if (name === 'flag') return this.treasure?.carrier || null;
    // 004fc270 passes the caller's team to 004c33e0. A follower can
    // belong to either camp, even within the same mission.
    if (name === 'vip' || name === 'enemyvip') {
      if (!this.vipName || ![1, 2].includes(requester?.team)) return null;
      const sameSide = nativeSameTeam(requester, this.actor(0));
      name = (name === 'vip') === sameSide ? 'player' : this.vipName;
    }
    if (name === 'player') return includeDead || alive(this.actors.get(0)) ? this.actors.get(0) : null;
    return [...this.actors.values()].find(actor => actor.name === name && !actor.scriptRemoved && !actor.disposed && (includeDead || alive(actor))) || null;
  }
  isReviveAlly(actor) {
    return !!this.mission?.reviveName && actor?.name === this.mission.reviveName &&
      this.actor(actor.scriptId) === actor && nativeSameTeam(this.actor(0), actor);
  }
  reviveTarget() {
    if (!this.mission?.reviveName || this.completed || this.disposed) return null;
    const ally = this.findActor(this.mission.reviveName, true);
    return ally?.dead && this.isReviveAlly(ally) ? ally : null;
  }
  inReviveRange(ally) {
    return this.actor(0).root.position.distanceToSquared(ally.root.position) <= REVIVE_RANGE ** 2;
  }
  beginRevive() {
    const ally = this.reviveTarget(), player = this.actor(0, false);
    if (!ally || !player || this.revive || this.game.paused || !this.game.running) return false;
    if (!this.inReviveRange(ally)) {
      this.emit({ type: 'info', text: '请靠近倒下的冷燕' });
      return false;
    }
    const move = this.game.beginScriptRevive(ally);
    if (!move) {
      this.emit({ type: 'info', text: '请先站稳再救治' });
      return false;
    }
    this.revive = { ally, move, hp: player.hp };
    this.publishState();
    return true;
  }
  updateRevive() {
    // State 10 (004ce010) resolves on animation completion. A hit replacing
    // the cast must never finish it from a timer, even after hit recovery.
    const { ally, move, hp } = this.revive, player = this.actor(0);
    const intact = alive(player) && player.hp >= hp && !player.scriptInputBlocked &&
      player.grounded && player.combat.currentMove === move && this.reviveTarget() === ally;
    if (intact && !player.combat.timeline.finished) return;
    const success = intact && player.combat.timeline.pose.id === move.endPose && this.inReviveRange(ally);
    this.revive = null;
    // The single-player respawn lookup (004c3940) uses the NPC's own
    // Spawn waypoint. Keep its script VM and resume its original OnStart AI.
    this.game.finishScriptRevive(ally, move, success ? this.points.get(ally.scriptConfig.Spawn) : null);
    if (success) {
      ally.scriptPath = null;
      this.call(this.npcVms.get(ally.scriptId), 'OnStart');
    }
    this.emit({ type: 'info', text: success ? '冷燕已获救' : '救治中断' });
  }
  sceneItem(id) { return typeof id === 'string' ? this.sceneNames.get(id.toLowerCase()) || null : this.sceneItems.get(Number(id)) || null; }
  getSceneItem(id, field, ...args) {
    const item = this.sceneItem(id); if (!item) return -1;
    const instance = this.game.getSceneObject?.(item.name) || item.instance;
    if (field === 'index') return item.id;
    if (field === 'pose') return instance?.pose ?? item.pose;
    if (field === 'state') return instance?.state ?? item.state;
    if (field === 'attribute') return (instance?.attributes || item.attributes)[args[0]] ?? 0;
    if (field === 'name') return item.scriptClass;
    return this.unsupported(`GetSceneItem:${field}`, [id, ...args]);
  }
  setSceneItem(id, field, ...args) {
    const item = this.sceneItem(id); if (!item) return 0;
    const instance = this.game.getSceneObject?.(item.name) || item.instance;
    if (field === 'name') { item.scriptClass = args[0]; return 1; }
    if (field === 'pose') {
      item.pose = Number(args[0]); if (instance) instance.pose = item.pose;
      this.game.playScenePose?.(item.name, item.pose, !!args[1]); return 1;
    }
    if (field === 'attribute') {
      const [attribute, value] = args; item.attributes[attribute] = value;
      if (instance) instance.attributes = Object.assign(instance.attributes || {}, { [attribute]: value });
      if (attribute === 'active') this.game.setSceneActive?.(item.name, !!value);
      else if (attribute === 'collision') this.game.setSceneCollision?.(item.name, !!value);
      this.emit({ type: 'scene-property', objectName: item.name, attribute, value }); return 1;
    }
    return this.unsupported(`SetSceneItem:${field}`, [id, ...args]);
  }
  sceneItemAttack(id, attackerId, damage) {
    const item = this.sceneItem(id); if (!item) return false;
    if (!Number.isFinite(damage) || damage < 0) throw new Error('Scene damage must be supplied by the engine damage resolver');
    const callback = `${item.name}_OnAttack`; if (!this.sceneVm.hasFunction(callback)) return false;
    this.call(this.sceneVm, callback, [item.id, attackerId, Math.trunc(damage)]); return true;
  }
  sceneItemIdle(id) {
    const item = this.sceneItem(id); if (!item) return false;
    const callback = `${item.name}_OnIdle`; if (!this.sceneVm.hasFunction(callback)) return false;
    this.call(this.sceneVm, callback, [item.id]); return true;
  }
  visibleEnemy(actor) {
    return findNativeEnemy(actor, [...this.actors.values()], (observer, target) => this.lineOfSight(observer, target));
  }
  autonomousEnemy(actor, intent) {
    // GetEnemy may remember a nearby opponent. Only a fresh sighting gives
    // autonomous movement and combat permission to use their live position.
    const enemy = findNativeVisibleEnemy(actor, this.actors.values(), (observer, target) => this.lineOfSight(observer, target));
    if (enemy) {
      actor.awarenessTarget = enemy;
      // Resume from the guard's new position without advancing the patrol cursor.
      if (!intent.lastSeen && intent.mode === 'patrol') actor.scriptPath = null;
      const sighting = intent.lastSeen ||= { position: new THREE.Vector3() };
      sighting.id = enemy.scriptId;
      sighting.position.copy(enemy.root.position);
      sighting.until = this.clock + SEARCH_SECONDS;
    } else if (intent.lastSeen && (this.clock >= intent.lastSeen.until || !nativeEnemies(actor, this.actor(intent.lastSeen.id)))) {
      intent.lastSeen = null;
      actor.awarenessTarget = null;
    }
    return enemy;
  }
  lineOfSight(actor, target) {
    if (this.game.hasScriptLineOfSight) return this.game.hasScriptLineOfSight(actor, target);
    const from = actor.root.position.clone().add(new THREE.Vector3(0, 1.35, 0));
    const to = target.root.position.clone().add(new THREE.Vector3(0, 1.35, 0)), ray = to.sub(from), distance = ray.length();
    if (distance < .5) return true;
    this.raycaster.set(from, ray.normalize()); this.raycaster.far = Math.max(0, distance - .35);
    return !this.raycaster.intersectObjects(this.map.colliders || [], false).some(hit => hit.distance > .25);
  }
  changeBehavior(id, mode, ...args) {
    const actor = this.actor(id, false); if (!actor) return 0;
    if (!['idle', 'wait', 'patrol', 'follow', 'attacktarget', 'aggress', 'run', 'kill', 'dodge'].includes(mode)) return this.unsupported(`ChangeBehavior:${mode}`, [id, ...args]);
    if (this.stackedPerform) {
      if (mode === 'dodge') {
        // 004f93de pushes dodge above the pending guard. Later Perform
        // calls (turn, pause, speak) must finish before the retreat starts.
        this.enqueue(id, 'dodge', actor.scriptIntent);
      } else if (mode === 'kill' || mode === 'follow') {
        // The new pursuit must not wait behind the old BackGuard stack.
        this.stopPerformance(actor);
      }
    }
    const ref = args[0], symbolic = typeof ref === 'string' && !/^[-+]?\d+$/.test(ref);
    actor.scriptIntent = { mode, waypointIds: mode === 'patrol' ? args.map(Number) : [], cursor: 0,
      targetId: ['follow', 'kill', 'dodge'].includes(mode) ? symbolic ? this.findActor(ref, false, actor)?.scriptId ?? -1 : Number(ref) : null,
      targetRef: ['follow', 'kill'].includes(mode) ? args[0] : null,
      targetSlot: mode === 'attacktarget' ? Number(args[0]) : null,
      target: mode === 'attacktarget' && this.targets.has(Number(args[0])) ? { ...this.targets.get(Number(args[0])) } : null,
      source: this.npcScripts.get(actor.scriptId) };
    actor.awarenessTarget = null; actor.npcCombat?.reset(); actor.scriptPath = null; return 1;
  }
  stopPerformance(actor) {
    actor.scriptActionAt = 0;
    actor.scriptQueue = []; actor.scriptPerform = null; actor.scriptAttackRequested = false; actor.guard = false;
  }
  enqueue(id, action, ...args) {
    const actor = this.actor(id, false); if (!actor) return 0;
    actor.scriptQueue ||= [];
    if (this.stackedPerform && actor.scriptPerform) {
      actor.scriptQueue.push({ resume: actor.scriptPerform });
      actor.scriptPerform = null;
      actor.guard = false;
    }
    actor.scriptQueue.push({ action: String(action).trim(), args }); return 1;
  }
  dialogue(id, text) {
    const speaker = this.actor(id)?.name || (Number(id) === 0 ? '孟星魂' : '原角色');
    return this.recordDialogue(Number(id), speaker, text, this.npcScripts.get(Number(id)) || this.levelVm.contextFile);
  }
  // Off-stage voices share the HUD queue without joining combat or the targeting roster.
  recordDialogue(scriptId, speaker, text, source) {
    const content = String(text);
    // sn05's opening lines are six ticks apart. A longer minimum would
    // leave the introductory subtitles queued well into combat.
    const duration = this.stackedPerform && scriptId === 0 ? 2 : Math.max(2.4, Math.min(8, content.length * .13));
    const event = { type: 'dialogue', scriptId, speaker, text: content, duration, source };
    this.dialogues.push(event); if (this.dialogues.length > 1000) this.dialogues.shift(); this.emit(event); return 1;
  }
  processPerformances(dt) {
    for (const actor of this.actors.values()) {
      if (!alive(actor)) { actor.scriptQueue = []; actor.scriptPerform = null; actor.scriptAttackRequested = false; continue; }
      if (actor.scriptPerform) {
        actor.scriptPerform.remaining -= dt;
        if (actor.scriptPerform.remaining > 0) continue;
        if (actor.scriptPerform.action === 'dodge') {
          // 00504560 checks every 0.4s until clear of the player or a
          // 1-in-8 roll ends the retreat. 005abb10 is 250 squared.
          const threat = this.actor(actor.scriptIntent.targetId, false);
          if (threat && actor.root.position.distanceToSquared(threat.root.position) <= (250 * SCALE) ** 2 && this.random() >= 1/8) {
            actor.scriptPerform.remaining += .4;
            continue;
          }
          actor.scriptIntent = actor.scriptPerform.previous;
          actor.scriptPath = null;
        }
        // The tick after the last decrement pops the wait (004c06a0).
        if (this.stackedPerform) actor.scriptActionAt = this.clock + actor.scriptPerform.remaining + PERFORM_TICK;
        actor.scriptPerform = null; actor.guard = false;
      }
      if (this.stackedPerform && actor.scriptActionAt > this.clock) continue;
      let count = 0;
      while (actor.scriptQueue?.length && count++ < (this.stackedPerform ? 1 : 64)) {
        if (this.stackedPerform) {
          actor.scriptActionAt = Math.max(actor.scriptActionAt ?? this.clock, this.clock - dt) + PERFORM_TICK;
        }
        const { action, args, resume } = this.stackedPerform ? actor.scriptQueue.pop() : actor.scriptQueue.shift();
        if (resume) { actor.scriptPerform = resume; actor.guard = resume.action === 'guard'; break; }
        if (action === 'dodge' && this.stackedPerform) {
          actor.scriptPerform = { action, previous: args[0], remaining: .4 };
          break;
        }
        if (action === 'say') this.dialogue(actor.scriptId, args[0]);
        else if (action === 'faceto') { const target = this.actor(args[0]); if (target) this.game._face?.(actor, target.root.position, 1); }
        else if (action === 'pause' || action === 'guard') {
          // 004f955a and 004f9583 both reach 004f9668 (double count).
          // PlayerPerform uses 004f9853. Each tick is 0.33s.
          const unit = this.stackedPerform ? 2 * PERFORM_TICK : 1;
          actor.scriptPerform = { action, mode: action, remaining: Math.max(0, Number(args[0]) || 0) * unit }; actor.guard = action === 'guard';
          if (actor.scriptPerform.remaining > 0) break; actor.scriptPerform = null;
        } else if (action === 'aggress') { actor.scriptAggressive = true; }
        else if (action === 'attack' && actor.scriptId !== 0) { actor.scriptAggressive = true; actor.scriptAttackRequested = true; }
        else if (action === 'crouch') { actor.scriptCrouched = Number(args[0]) === (this.stackedPerform ? 1 : 0); }
        else if (action === 'use') {
          const itemId = Number(args[0]);
          const applied = this.game.useScriptItem?.(actor, itemId);
          if (!applied) this.diagnostic('UNSUPPORTED_ITEM_EFFECT', `原物品效果尚未接入：${itemId}`, { api: 'Perform:use', itemId, scriptId: actor.scriptId });
        }
        else if (action === 'block' && actor.scriptId === 0) { actor.scriptInputBlocked = Number(args[0]) === (this.stackedPerform ? 1 : 0); }
        else if (this.compatibility && this.mapId === 'sn15' && args.length === 0 && ['﹒﹒﹒无名﹒﹒﹒', '﹒﹒﹒﹒﹒﹒'].includes(action)) {
          // Two original sn15 ally lines omit the "say" argument. Keep the
          // source intact and record this narrow, visible compatibility map.
          if (!this.compatibilityUsed.some(entry => entry.from === 'Perform:missing-say')) {
            const entry = { from: 'Perform:missing-say', to: 'Perform:say', file: this.levelVm.contextFile };
            this.compatibilityUsed.push(entry); this.emit({ type: 'mission-compatibility', text: '原脚本对白兼容：补齐两处缺失的 say', ...entry });
          }
          this.dialogue(actor.scriptId, action);
        }
        else {
          this.diagnostic('UNSUPPORTED_PERFORM', `原角色动作尚未接入：${action}`, { api: 'Perform', arguments: args, scriptId: actor.scriptId });
        }
      }
    }
  }
  closestWaypoint(point,{visible=false}={}) {
    const origin={root:{position:point}},clear=waypoint=>this.lineOfSight(origin,{root:{position:waypoint.navigationPosition}});
    const cached=visible&&this.waypointConnections?.get(point);
    if(cached&&Number.isFinite(this.clock)&&this.clock-cached.time<.2&&cached.origin.distanceToSquared(point)<1&&
      (!cached.waypoint||clear(cached.waypoint)))return cached.waypoint;
    let nearest = null, distance = Infinity;
    for (const waypoint of this.points.values()) { const current = waypoint.navigationPosition.distanceToSquared(point); if (current < distance) { nearest = waypoint; distance = current; } }
    if(!visible||!nearest)return nearest;
    const remember=waypoint=>{if(Number.isFinite(this.clock)){this.waypointConnections||=new WeakMap();this.waypointConnections.set(point,{origin:point.clone(),waypoint,time:this.clock});}return waypoint;};
    if(clear(nearest))return remember(nearest);
    // Euclidean proximity can select a point across a cave wall. Only pay for
    // the alternative search when the nearest connection is actually blocked.
    return remember([...this.points.values()].filter(waypoint=>waypoint!==nearest)
      .sort((a,b)=>a.navigationPosition.distanceToSquared(point)-b.navigationPosition.distanceToSquared(point)).find(clear)||null);
  }
  route(fromId, toId) {
    if (!this.points.has(fromId) || !this.points.has(toId)) return [];
    const distances = new Map([[fromId, 0]]), previous = new Map(), open = new Set([fromId]);
    while (open.size) {
      const current = [...open].reduce((a, b) => distances.get(a) < distances.get(b) ? a : b); open.delete(current);
      if (current === toId) break;
      for (const link of this.points.get(current).links || []) {
        if (!this.points.has(link.target)) continue;
        const candidate = distances.get(current) + link.distance;
        if (candidate < (distances.get(link.target) ?? Infinity)) { distances.set(link.target, candidate); previous.set(link.target, current); open.add(link.target); }
      }
    }
    if (!distances.has(toId)) return [];
    const result = [toId]; while (result[0] !== fromId) result.unshift(previous.get(result[0])); return result;
  }
  moveViaWaypoint(actor, goalId) {
    const goal = this.points.get(goalId); if (!goal) return null;
    if(actor.scriptPath?.goal===goalId&&actor.scriptPath.cursor>=actor.scriptPath.ids.length&&
      !this.lineOfSight(actor,{root:{position:goal.navigationPosition}}))actor.scriptPath=null;
    if (!actor.scriptPath || actor.scriptPath.goal !== goalId) actor.scriptPath = {
      goal: goalId, ids: this.route(this.closestWaypoint(actor.root.position,{visible:true})?.id, goalId), cursor: 0
    };
    const path = actor.scriptPath;
    if(!path.ids.length)return null;
    while (path.cursor < path.ids.length) {
      const point = this.points.get(path.ids[path.cursor]);
      if (actor.root.position.distanceTo(point.navigationPosition) > Math.max(.65, (point.size || 40) * SCALE * .25)) return point.navigationPosition;
      path.cursor++;
    }
    return goal.navigationPosition;
  }
  targetPosition(target) {
    if (target?.kind === 'char') return this.actor(target.id)?.root.position || null;
    if (target?.kind === 'waypoint') return this.points.get(target.id)?.navigationPosition || null;
    if (target?.kind === 'sceneitem') return this.sceneItem(target.id)?.position || null;
    return null;
  }
  updateControls() {
    for (const actor of this.actors.values()) {
      if (actor.scriptId === 0) continue;
      if (!alive(actor)) {
        if (actor.scriptIntent) actor.scriptIntent.lastSeen = null;
        actor.awarenessTarget = null; actor.scriptControl = null; continue;
      }
      const intent = actor.scriptIntent ||= { mode: 'wait' };
      const autonomous = intent.mode === 'wait' || intent.mode === 'patrol' || intent.mode === 'aggress';
      const enemy = autonomous ? this.autonomousEnemy(actor, intent) : this.visibleEnemy(actor);
      let moveTarget = null, attackTarget = enemy, canAttack = !!enemy;
      if (intent.mode === 'idle') { attackTarget = null; canAttack = false; }
      // 00503970(wait)→004fdf00→00503e00 enters enemy pursuit after
      // discovery. Waiting is not a permanent ban on moving toward an enemy.
      else if (autonomous) {
        moveTarget = enemy?.root.position || intent.lastSeen?.position || null;
        if (!moveTarget && intent.mode === 'patrol' && intent.waypointIds.length) {
          const goalId = intent.waypointIds[intent.cursor % intent.waypointIds.length], goal = this.points.get(goalId);
          if (goal && actor.root.position.distanceTo(goal.navigationPosition) < Math.max(.75, goal.size * SCALE * .25)) { intent.cursor = (intent.cursor + 1) % intent.waypointIds.length; actor.scriptPath = null; }
          moveTarget = this.moveViaWaypoint(actor, intent.waypointIds[intent.cursor % intent.waypointIds.length]);
        }
      } else if (intent.mode === 'follow' || intent.mode === 'kill') {
        const ref = intent.targetRef ?? intent.targetId;
        const target = typeof ref === 'string' && !/^[-+]?\d+$/.test(ref) ? this.findActor(ref, false, actor) : this.actor(ref, false);
        if (target && target !== actor) {
          if (!nativeSameTeam(target,actor)) { attackTarget = target; canAttack = true; }
          moveTarget = this.lineOfSight(actor, target) ? target.root.position :
            this.moveViaWaypoint(actor,this.closestWaypoint(target.root.position,{visible:true})?.id);
        } else if (ref === 'flag' && !target && this.treasure) {
          moveTarget = this.moveViaWaypoint(actor, this.closestWaypoint(this.treasure.position)?.id);
        }
      } else if (intent.mode === 'attacktarget') {
        // SetTarget slots are also reused for Distance queries. Capture the
        // target when ChangeBehavior executes: sn15 phase7 immediately reuses
        // slot0 for the VIP himself, which must not cancel his run to WP116.
        const target = intent.target || this.targets.get(intent.targetSlot), point = this.targetPosition(target);
        moveTarget = point ? this.moveViaWaypoint(actor, this.closestWaypoint(point)?.id) : null;
        attackTarget = null; canAttack = false;
      } else if (intent.mode === 'dodge' || intent.mode === 'run') {
        const target = this.actor(intent.targetId, false) || enemy;
        if (target) {
          // Host retreat steering uses ordinary collision and movement. The
          // original dodge command's full tactical weighting is unverified.
          const direction = actor.root.position.clone().sub(target.root.position); direction.y = 0;
          if (direction.lengthSq() < .01) direction.set(0, 0, 1);
          moveTarget = actor.root.position.clone().add(direction.normalize().multiplyScalar(6));
        }
      } else if (actor.scriptAggressive) moveTarget = enemy?.root.position || null;
      const retreating = actor.scriptPerform?.action === 'dodge';
      if (retreating) canAttack = false;
      // Between two commands on the stack a waiting NPC must not get a free attack.
      const paused = !retreating && (!!actor.scriptPerform || (this.stackedPerform && !!actor.scriptQueue?.length));
      const guard = actor.scriptPerform?.action === 'guard';
      actor.scriptControl = { mode: intent.mode, moveTarget: paused ? null : moveTarget, attackTarget,
        canAttack: !paused && canAttack, attackRequested: !!actor.scriptAttackRequested, paused, guard, speedScale: 1, enemyId: enemy?.scriptId ?? -1 };
      if (guard) actor.guard = true;
    }
  }
  update(dt) {
    if (!this.started || this.disposed || this.completed || this.game.paused) return;
    this.clock += Math.max(0, dt); this.accumulator += dt; this.idleAccumulator += dt;
    this.treasure?.update();
    this.processPerformances(dt);
    // Give the PST its final death dialogue even on frames between script ticks.
    if (this.accumulator >= this.scriptCadence || this.combatVictory()) {
      this.accumulator %= this.scriptCadence;
      this.call(this.levelVm, 'OnUpdate');
      for (const [id, vm] of this.npcVms) if (alive(this.actor(id))) this.call(vm, 'OnUpdate');
      this.call(this.sceneVm, 'Scene_OnUpdate');
      this.call(this.sceneVm, 'Scene_OnIdle');
    }
    if (this.idleAccumulator >= .1) {
      this.idleAccumulator %= .1;
      for (const item of this.sceneItems.values()) this.sceneItemIdle(item.id);
    }
    this.processPerformances(0);
    if (this.revive && !this.completed) this.updateRevive();
    this.updateControls(); this.checkCompletion(); this.publishState();
  }
  combatVictory() {
    if (this.rule === 4) {
      const leader = this.findActor('enemyvip', true);
      // An escaped leader has been removed by the PST. Only a death counts.
      return !!leader && !alive(leader);
    }
    // 004ec0a0 counts the current team. A requested AddNPC is already a
    // member in the original synchronous host, a future script timer isn't.
    if ((this.rule !== 5 && this.rule !== 10) || this.pending.size) return false;
    let hasEnemy = false;
    for (const actor of this.actors.values()) {
      if (actor.team !== 2 || actor.scriptRemoved || actor.disposed) continue;
      if (alive(actor)) return false;
      hasEnemy = true;
    }
    return hasEnemy;
  }
  checkCompletion() {
    if (this.completed) return;
    // 004af090 consults the active rule before the level's GameOver result.
    // In particular, a gate can fall during the scripted death countdown.
    if (this.roundTime > 0 && this.clock >= this.roundTime * 60) {
      return this.finish(false, 'round-timeout', this.provenance.timeout);
    }
    const player = this.actor(0);
    if (this.treasure) {
      const team = this.treasure.deliveredTeam;
      if (team) {
        const win = team === player.team;
        return this.finish(win, win ? 'treasure-delivered' : 'enemy-treasure-delivered', this.mission.completion);
      }
    }
    if (this.gateWinner) {
      return this.finish(this.gateWinner === player.team, 'script-gate-destroyed', this.mission.completion);
    }
    // sn03, sn04 and sn09 use GetAnyChar to keep the player available
    // until GetGameTime() > deathTime + 2, including during the final dialogue.
    if (!alive(player) && !this.mission?.scriptedDeath) {
      return this.finish(false, 'player-death', 'Player defeated in a combat mission.');
    }
    if (this.combatVictory()) {
      const reason = this.rule === 4 ? 'vip-defeated' : 'hostile-npcs-defeated';
      return this.finish(true, reason, this.rule === 10 ? this.provenance.rule10 : this.mission.completion);
    }
    if (this.scriptResult) {
      this.finish(this.scriptResult > 0, 'script-GameOver', 'Original PST calls GameOver.');
    }
  }
  finish(win, reason, provenance) {
    if (this.completed) return;
    this.revive = null;
    this.completed = { win, reason, provenance };
    // Only the player's lethal hit belongs in the result, even if an ally
    // fell to another attacker during the same simulation step.
    const defeatedBy = reason === 'player-death' && this.actor(0)?.defeatedBy;
    if (defeatedBy) this.completed.defeatedBy = defeatedBy;
    this.publishState();
    this.emit({ type: 'mission-complete', win, reason, provenance, mapId: this.mapId });
    if (this.game.finishStory) this.game.finishStory(this.completed);
    else this.game._finish?.(win);
  }
  publishState() {
    const targetName = this.mission?.protectName || this.mission?.vipName;
    const target = targetName ? [...this.actors.values()].find(actor => actor.name === targetName) : null;
    const gate = this.mission?.targetObject ? this.sceneItem(this.mission.targetObject) : null;
    const objective = this.mission ? { type: this.mission.objectiveType, text: this.mission.objective,
      targetName: target?.name || (gate ? '敌方城门' : null),
      targetHp: target?.hp ?? (gate ? Math.max(0, this.sceneVm.getGlobal('g_iBPdoorHP')) : null),
      targetMaxHp: target?.maxHp ?? (gate ? this.sceneVm.getGlobal('g_iPdoorMaxHP') : null),
      position: target ? { x: target.root.position.x, z: target.root.position.z } : gate ? { x: gate.position.x, z: gate.position.z } : null,
      escaped: !!target?.scriptRemoved } : null;
    if (gate && objective.targetHp === 0) {
      objective.text = this.sceneVm.getGlobal('g_iBPdoorState') === 5 ? '敌方城门正在倒塌' : '再击一下敌方城门';
    }
    const ally = this.reviveTarget();
    if (ally) {
      const { x, z } = ally.root.position, move = this.revive?.move;
      const frame = this.actor(0).combat.timeline.frame;
      objective.revive = { name: ally.name, position: { x, z }, near: this.inReviveRange(ally),
        active: !!move, progress: move ? Math.min(1, Math.max(0, (frame - move.firstFrame) / (move.lastFrame - move.firstFrame))) : 0 };
    }
    if (objective && this.treasure) {
      const carrying = this.treasure.carrier === this.actor(0);
      if (carrying) {
        objective.text = this.sceneVm.getGlobal('g_iBPdoorState') < 5 ?
          '携信物击破右侧拒马，再回到机关开门' : '击打开关，连续双击前进冲过右侧石门';
      } else if (this.treasure.carrier?.team === 2) {
        objective.text = '拦截' + this.treasure.carrier.name + '，夺回通关信物';
      }
      const point = carrying ? this.treasure.destination.getCenter(new THREE.Vector3()) : this.treasure.position;
      objective.position = { x: point.x, z: point.z };
      objective.carrier = this.treasure.carrier?.name || null;
    }
    this.game.missionState = { mapId: this.mapId, mode: 'story', rule: this.rule, roundTime: this.roundTime,
      elapsed: this.clock, remaining: this.roundTime > 0 ? Math.max(0, this.roundTime * 60 - this.clock) : null,
      phase: this.completed ? 'complete' : this.started ? 'running' : 'loading', result: this.completed || null,
      npcCount: Math.max(0, this.actors.size - 1), diagnostics: this.diagnostics.length,
      nativeCalls: this.nativeCallCount, compatibilityUsed: this.compatibilityUsed, provenance: this.provenance, objective };
  }
  natives(actorId = 0) {
    const host = this;
    const api = {
      AddNPC: name => host.addNpc(name),
      GetChar: name => host.findActor(name, false, host.actor(actorId ?? 0))?.scriptId ?? -1,
      GetAnyChar: name => host.findActor(name, true, host.actor(actorId ?? 0))?.scriptId ?? -1,
      GetSelf: address => host.actor(address)?.scriptId ?? -1,
      GetHP: id => host.actor(id)?.hp ?? 0,
      GetMaxHP: id => {
        const actor = host.actor(id);
        // 004f8e0a reads the original NPC configuration even after Cure.
        return host.isReviveAlly(actor) ? actor.scriptConfig.HP : actor?.maxHp ?? 0;
      },
      GetTeam: id => host.actor(id)?.team ?? -1,
      GetEnemy: id => host.visibleEnemy(host.actor(id))?.scriptId ?? -1,
      GetGameTime: () => Math.floor(host.clock),
      rand(...args) {
        const [first, last] = args;
        if (args.length !== 2 || !Number.isSafeInteger(first) || !Number.isSafeInteger(last) || last < first) {
          return host.unsupported('rand', args, this);
        }
        const range = last - first + 1;
        return first + Math.max(0, Math.min(range - 1, Math.floor(host.random() * range)));
      },
      ChangeBehavior: (...args) => host.changeBehavior(...args),
      Perform: (...args) => host.enqueue(...args),
      PlayerPerform: (...args) => {
        // Two sn10 source calls have an extra actor argument and omit say.
        if (host.compatibility && host.mapId === 'sn10' && typeof args[0] === 'number') {
          args.shift();
          if (args[0] === '﹒﹒﹒﹒﹒﹒') args.unshift('say');
          if (!host.compatibilityUsed.some(entry => entry.from === 'PlayerPerform:extra-actor')) {
            host.compatibilityUsed.push({ from: 'PlayerPerform:extra-actor', to: 'PlayerPerform', file: host.levelVm.contextFile });
          }
        }
        return host.enqueue(0, ...args);
      },
      Say: (...args) => host.dialogue(...args),
      IsPerforming: id => Number(!!host.actor(id)?.scriptPerform || !!host.actor(id)?.scriptQueue?.length),
      StopPerform: id => { const actor = host.actor(id); if (actor) host.stopPerformance(actor); return Number(!!actor); },
      SetTarget: (slot, kind, id) => { host.targets.set(Number(slot), { kind, id: Number(id) }); return 1; },
      Distance: (a, b) => { const first = host.targetPosition(host.targets.get(Number(a))), second = host.targetPosition(host.targets.get(Number(b))); return first && second ? Math.trunc(first.distanceTo(second) / SCALE) : -1; },
      MakeString: function (unused, prefix, number) { this.setArg(0, String(prefix) + String(number).padStart(2, '0')); },
      GetSceneItem: (...args) => host.getSceneItem(...args),
      SetSceneItem: (...args) => host.setSceneItem(...args),
      CreateEffect: (target, effect) => {
        const item = host.sceneItem(target);
        host.game._soundDefinition?.(String(effect), { position: item?.instance?.root?.position ?? item?.position });
        if (host.game.playNativeEffect) host.game.playNativeEffect(item?.name || target, effect);
        else host.emit({ type: 'native-effect', target: item?.name || target, effect, visualPending: true });
        return 1;
      },
      NetEvent: enabled => { host.netEventEnabled = !!enabled; return 1; },
      Output: (...args) => { host.stdout.push(args); if (host.stdout.length > 1000) host.stdout.shift(); host.emit({ type: 'script-output', arguments: args }); },
      Print: (...args) => api.Output(...args),
      GameOver: result => { host.scriptResult = Number(result); return 1; },
      GameCallBack: (command, team) => {
        if (host.mapId !== 'sn04' || command !== 'end' || ![1, 2].includes(Number(team))) return host.unsupported('GameCallBack', [command, team]);
        host.gateWinner = Number(team); return 1;
      },
      SetScene: (name, ...values) => {
        if (!validNativeWeatherSetting(name, values)) return host.unsupported('SetScene', [name, ...values]);
        host.sceneSettings[name] = [...values]; host.game.setNativeScene?.(name, ...values); return 1;
      },
      Misc: (command, ...args) => {
        if (command === 'gettime') return Math.floor(host.clock * 1000);
        if (command === 'randomseries') {
          const [slot, first, last] = args.map(Number);
          if (![slot, first, last].every(Number.isInteger) || last < first || last - first > 10000) return host.unsupported('Misc:randomseries', args);
          const series = Array.from({ length: last - first + 1 }, (_, index) => first + index);
          for (let index = series.length - 1; index > 0; index--) {
            const chosen = Math.min(index, Math.max(0, Math.floor(host.random() * (index + 1))));
            [series[index], series[chosen]] = [series[chosen], series[index]];
          }
          host.randomSeries.set(slot, series); return 1;
        }
        if (command === 'getseries') {
          const [slot, index] = args.map(Number), value = host.randomSeries.get(slot)?.[index];
          return Number.isInteger(value) ? value : host.unsupported('Misc:getseries', args);
        }
        return host.unsupported(`Misc:${command}`, args);
      },
      UpdateAIAttrib: (id, name, value) => {
        const actor = host.actor(id); if (!actor) return 0;
        if (name === undefined) Object.assign(actor.scriptConfig, host.npcVms.get(Number(id))?.snapshot());
        else actor.scriptConfig[name] = value;
        return 1;
      },
      RemoveNPC: id => {
        const actor = host.actor(id); if (!actor || actor.scriptId === 0) return 0;
        actor.scriptRemoved = true; actor.scriptQueue = []; actor.scriptPerform = null; actor.scriptAttackRequested = false;
        if (host.game.removeScriptActor) host.game.removeScriptActor(actor);
        else { actor.root?.removeFromParent(); actor.character?.dispose(); actor.disposed = true; }
        return 1;
      }
    };
    if (this.compatibility) for (const [from, to] of [['Perofrm', 'Perform'], ['Distanve', 'Distance'], ['InitBBoxs', 'InitBBoxes']]) {
      api[from] = function (...args) {
        if (!host.compatibilityUsed.some(entry => entry.from === from)) {
          const entry = { from, to, location: this.location }; host.compatibilityUsed.push(entry);
          host.emit({ type: 'mission-compatibility', text: `原脚本兼容映射 ${from} → ${to}`, ...entry });
        }
        return to === 'InitBBoxes' ? this.vm.call(to, args) : api[to](...args);
      };
    }
    for (const name of ['Rand', 'GetLeader']) api[name] = function (...args) { return host.unsupported(name, args, this); };
    return api;
  }
  dispose() {
    this.revive = null;
    this.treasure?.dispose();
    this.game.clearNativeScene?.(); this.sceneSettings = {};
    this.disposed = true; this.started = false;
    for (const actor of this.actors.values()) { clearNativeScriptItems(actor); actor.awarenessTarget = null; actor.scriptControlled = false; actor.scriptControl = null; actor.scriptIntent = null; actor.scriptPerform = null; actor.scriptQueue = []; actor.scriptAttackRequested = false; actor.scriptCrouched = false; }
    this.actors.clear(); this.npcVms.clear(); this.targets.clear(); this.randomSeries.clear(); this.sourceCache.clear(); this.programCache.clear();
  }
}

// Free practice runs only the map machinery. No level script, story actors,
// victory logic or changes to the practice container/loot system.
export class TrainingMachines extends NativeMissionHost {
  async initialize() {
    this.bindScene(this.game.currentMap);
    this.sceneVm = await this.makeVm(`${this.mapId}/${this.mapId}.pst`);
    this.machines = [...this.sceneItems.values()].filter(item =>
      /^D_(?:[AB](?:Pdoor|Door|button)|ston)\d*$/i.test(item.name));
    if (this.mapId === 'sn09') {
      this.floors = [...this.sceneItems.values()].filter(item => /^D_sn09f\d+$/i.test(item.name));
    }
    return this;
  }
  canHit(target) {
    return this.machines.some(item => item.instance === target) && this.sceneVm.hasFunction(`${target.name}_OnAttack`);
  }
  natives() {
    return { ...super.natives(),
      SetScene: () => 1,
      GetTeam: () => 0, // Both sides can be practised without a siege team.
      GameCallBack: (command, team) => {
        if (this.mapId !== 'sn04' || command !== 'end') return 0;
        this.setSceneItem(team === 1 ? 'D_BPd02Box' : 'D_APd02Box', 'attribute', 'active', 0);
        return 1;
      }
    };
  }
  update(dt) {
    if (this.floors) {
      if (this.disposed || this.game.paused) return;
      this.clock += Math.max(0, dt);
      this.accumulator += dt;
      if (this.accumulator < this.scriptCadence) return;
      this.accumulator %= this.scriptCadence;
      // Match story cadence. The scene PST owns the four rings, shuffle,
      // effects and drop timing. No level script or story actors run here.
      this.call(this.sceneVm, 'Scene_OnIdle');
      if (this.sceneVm.getGlobal('g_iActiveCount') <= this.sceneVm.getGlobal('g_iMaxFloor')) return;
      // The counter advances when the last animation starts, not when it ends.
      if (!this.floors.every(({ instance }) => instance?.pose === 1 && instance.state === 3)) return;
      this.floorResetAt ??= this.clock + 5;
      if (this.clock >= this.floorResetAt) {
        this.floorResetAt = null;
        this.stdout.length = 0;
        this.call(this.sceneVm, 'Scene_OnInit');
      }
      return;
    }
    this.clock += dt;
    this.idleAccumulator += dt;
    if (this.idleAccumulator < .1) return;
    this.idleAccumulator %= .1;
    for (const item of this.machines) this.sceneItemIdle(item.id);
  }
}
