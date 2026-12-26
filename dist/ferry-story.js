import * as T from './vendor/three.module.js';
import { NativeMissionHost } from './native-mission-host.js';
import { sideMission } from './side-stories.js';

// In world metres. Only the two encounters have opponents. Interactions
// require a living companion, grounded feet and the marked destination.
const scene = [
  {
    entrance: 39,
    guards: [
      ['守钟人', 8, 7, 510, -3, 14], ['伪装香客', 2, 8, 450, 5, 0],
      ['渡口暗哨', 10, 5, 580, 5, -25], ['船头杜九', 4, 17, 930, -3, -38]
    ],
    steps: [
      { text: '击败钟楼前的守卫', encounter: 0, lines: [
        [1, '这十二个人，昨天才领了修渠的工钱。'], [0, '给活人报丧。谁这么急着让他们消失？']] },
      { text: '走到钟下，鸣钟引船', at: [0, -10], lines: [
        [1, '钟槌上刻着两道短痕。渡口的船在等信号。']] },
      { text: '沿栈道前往渡口，击败杜九和暗哨', encounter: 1, lines: [
        [0, '雾里有船过来了。冷燕，跟紧我。']] },
      { text: '走到渡船旁，搜查夹板', at: [0, -46], lines: [
        [1, '船舱是空的。可你听，脚底下有东西在响。']] },
      { text: '查明去向', lines: [
        [1, '十二个手印，一张货单。赤沙龙关，沈衡收。'], [0, '带上账本。我们赶在报丧帖之前到。']] }
    ]
  },
  {
    entrance: 34,
    guards: [
      ['驼市刀客', 2, 8, 720, -4, 13], ['押车使', 8, 16, 870, 6, 6],
      ['闸口护卫', 10, 13, 840, -5, -19], ['关将沈衡', 4, 26, 1500, 2, -29]
    ],
    steps: [
      { text: '击败驼市的两名押运人', encounter: 0, lines: [
        [0, '水车往城外走，空桶却往城里运。'], [1, '那辆囚车里有人在敲。两短一长，是河工的求救声！']] },
      { text: '靠近东侧囚车，解救河工', at: [10, 8], lines: [
        [1, '我来开锁。孟星魂，帮我挡着点。']] },
      { text: '前往北关，击败沈衡和护卫', encounter: 1, lines: [
        [1, '是沈衡逼他们封了水渠，才好高价卖水。'], [0, '难怪他要十二个死人。你们先走，闸门交给我们。']] },
      { text: '靠近西北水闸，放水入城', at: [-10, -32], lines: [
        [1, '绞盘卡住了。你拉左边，我拉右边。']] },
      { text: '清流入城', lines: [
        [0, '这回，总算能把那张报丧帖烧了。'], [1, '等等。上头的名字，得还给人家。']] }
    ]
  },
  {
    entrance: 43,
    guards: [
      ['巡埠刀客', 2, 8, 660, -4, 21], ['守闸铁卫', 8, 7, 690, 6, 14],
      ['纵火客', 10, 13, 760, 2, -22], ['坊主陆沉舟', 4, 17, 1420, -4, -34]
    ],
    steps: [
      { text: '击败南埠守闸人', encounter: 0, lines: [
        [1, '鲁七说，阿篱画的小船，篷下总藏着一颗星。'], [0, '看河对岸。那家纸坊门口挂的就是船灯。']] },
      { text: '靠近西侧水车，扳动绞盘', at: [-11, 11], lines: [
        [0, '桥闸的铁索缠在水车上。冷燕，搭把手。']] },
      { text: '穿过桥闸，到达北岸', at: [0, -9], lines: [
        [1, '闸开了！纸坊那边有火把，快！']] },
      { text: '击败坊主陆沉舟和纵火客', encounter: 1, lines: [
        [0, '沈衡刚死，印帖的人就急着灭口了。']] },
      { text: '前往东侧纸坊，取出印版', at: [14, -31], lines: [
        [1, '印床下还有一层。这里有十二张盖过手印的纸。']] },
      { text: '到北埠放出十二盏船灯', at: [0, -49], lines: [
        [0, '是河工们写给家里的信。一个字也没送出去。'], [1, '借阿篱的船，送它们回家。']] },
      { text: '灯火归家', finalView: {depth:10, pitch:.59, distance:15}, lines: [
        [0, '十一、十二。都齐了。'], [1, '孟星魂，你看下游。有人在岸上提灯接他们。']] }
    ]
  },
  {
    entrance: 45,
    guards: [
      ['守桥暗哨', 10, 5, 660, -5, 23], ['截路刀客', 2, 8, 800, 6, 17],
      ['焚书人', 8, 7, 930, 2, -26], ['典簿蒋修', 4, 17, 1420, -6, -40]
    ],
    steps: [
      { text: '击退南崖守桥人', encounter: 0, lines: [
        [1, '鲁七断了半截拇指。谁替他按的这个手印？'], [0, '把信收好。有人在对岸烧东西。']] },
      { text: '到东侧卷索机放下双扇桥', at: [10, 15], lines: [
        [0, '桥索没断。右手那只铜轮还转得动。']] },
      { text: '沿索桥前往北崖', at: [0, -14], lines: [
        [1, '是纸灰！他们在烧库里的底册。']] },
      { text: '截住焚书人和典簿蒋修', encounter: 1, lines: [
        [0, '我拦住他们。冷燕，看看水往哪儿走。']] },
      { text: '到西崖转动分水轮，引水灭火', at: [-16, -27], lines: [
        [1, '瀑布旁有条旧水槽，直通藏书楼。']] },
      { text: '到北阁开匣，核对账印', at: [0, -51], lines: [
        [0, '火灭了。把匣子抬出来，别让墨洇开。']] },
      { text: '底册现形', finalView: {depth:5, pitch:.27, distance:7.4}, lines: [
        [1, '这十二个手印，连掌纹上的缺口都一模一样。'], [0, '掌库使裴度川的官印。走，赶在他上朝之前。']] }
    ]
  },
  {
    entrance: 51,
    guards: [
      ['封门校尉', 8, 7, 950, -6, 29], ['禁军刀卫', 2, 8, 800, 7, 19],
      ['掌库亲卫', 4, 17, 950, -4, -25], ['掌库使裴度川', 10, 26, 1650, 4, -44]
    ],
    steps: [
      { text: '突破午门封锁', encounter: 0, lines: [
        [1, '裴度川说没有活口，谁也不许敲鼓。'], [0, '那就让他听听门外有多少人。']] },
      { text: '到东鼓台击鼓', at: [16, 16], lines: [
        [1, '东边一声，让门外的人听见。']] },
      { text: '到西鼓台应鼓', at: [-16, 16], lines: [
        [0, '鲁七应了。西边再敲一声，叫殿里也听见。']] },
      { text: '穿过金水桥，到北岸接应', at: [0, -13], lines: [
        [1, '看，桥那头的人怀里揣着渡船的账！']] },
      { text: '击败裴度川与亲卫，夺回暗账', encounter: 1, lines: [
        [0, '裴度川，这本账你还欠十二个人。']] },
      { text: '在丹陛前呈上双账与鲁七的信', at: [0, -59], lines: [
        [1, '拿上暗账。两边的数，咱们当面算。']] },
      { text: '十二声应名', finalView: {depth:5, pitch:.055, distance:7.6}, lines: [
        [1, '他们要我把信也留下。我说，这封信得还给阿篱。'], [0, '你听，他们开始点名了。']] }
    ]
  }
];

function makeBeacon() {
  const group = new T.Group();
  group.name = '无名渡 · 任务引路灯';
  const metal = new T.MeshBasicMaterial({ color: 0xffdf88, toneMapped: false, side: T.DoubleSide });
  const ring = new T.Mesh(new T.RingGeometry(1.48, 1.53, 64), metal);
  ring.rotation.x = -Math.PI / 2;
  const light = new T.Mesh(new T.CylinderGeometry(1.48, 1.48, 2.6, 32, 1, true), new T.ShaderMaterial({
    transparent: true, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: 'varying float h; void main(){h=uv.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying float h; void main(){gl_FragColor=vec4(1.,.66,.19,.34*pow(1.-h,3.));}'
  }));
  light.position.y = 1.3;
  const seal = new T.Mesh(new T.TorusGeometry(.32, .045, 6, 4), metal);
  group.add(light, ring, seal);
  return {
    group,
    update(time) { seal.position.y = 3.1 + .14 * Math.sin(time * 3); seal.rotation.y = time * 1.5; },
    dispose() { group.removeFromParent(); for (const item of group.children) item.geometry.dispose(); metal.dispose(); light.material.dispose(); }
  };
}

// One bronze strike, with inharmonic partials and a longer low tail.
// The shared gain follows the same mute/pause controls as weapon sounds.
function toll(game) {
  const { audio, master } = game;
  if (!audio || !master || game.muted) return [];
  return [[113,.34,4.8],[224,.21,3.8],[296,.14,2.6],[455,.1,1.8],[759,.08,.95],[1219,.04,.5]].map(([hz, level, seconds]) => {
    const source = audio.createOscillator(), gain = audio.createGain(), now = audio.currentTime;
    source.frequency.value = hz;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(level, now + .008);
    gain.gain.exponentialRampToValueAtTime(.0001, now + seconds);
    source.connect(gain).connect(master);
    source.onended = () => { source.disconnect(); gain.disconnect(); };
    source.start(now); source.stop(now + seconds);
    return source;
  });
}

// A struck drumhead loses tension during the transient. Use the engine
// master so mute, pause and teardown work exactly as for the temple bell.
function strikeDrum(game, west) {
  const { audio, master } = game;
  if (!audio || !master || game.muted) return [];
  const now = audio.currentTime;
  return [1, 1.59, 2.14, 5.38].map((ratio, i) => {
    const source = audio.createOscillator(), gain = audio.createGain();
    const hz = (west ? 76 : 87) * ratio;
    source.frequency.setValueAtTime(hz * 1.8, now);
    source.frequency.exponentialRampToValueAtTime(hz, now + .09);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(.56 / (i + 1), now + .004);
    gain.gain.exponentialRampToValueAtTime(.0001, now + 2.36 / (i + 1));
    source.connect(gain).connect(master);
    source.onended = () => { source.disconnect(); gain.disconnect(); };
    source.start(now); source.stop(now + 2.4);
    return source;
  });
}

// Shared combat, sight, rescue and HUD contracts, with an independent
// scenario clock. These chapters have no retail PST or DES files.
export class FerryStory extends NativeMissionHost {
  constructor(game, options) {
    super(game, options);
    this.map = game.currentMap;
    this.mission = sideMission(this.mapId);
    this.chapter = scene[this.mission.stage - 1];
    this.provenance = { story: '无名渡 · 自创外传', combatDecisions: this.provenance.combatDecisions };
    this.points = new Map();
    this.step = 0;
    this.rule = 'journey';
    this.roundTime = 0;
  }
  async start() {
    if (this.started || this.disposed) return this;
    const { game, mission, chapter } = this, hero = game.hero;
    const at = (x, z) => ({ position: new T.Vector3(x, 0, z) });
    hero.name = '孟星魂';
    await game.placeScriptPlayer({ spawn: at(0, chapter.entrance), PlayerSpawnDir: 180,
      PlayerHP: mission.playerHp, weaponId: this.playerWeaponId ?? mission.weaponId, weapon2Id: 0 });
    if (this.disposed) return this;
    this.actors.set(0, hero);
    this.npcScripts.set(0, mission.name);
    const cast = [['冷燕', 1, 13, 1800, 3, chapter.entrance + 1], ...chapter.guards];
    for (const [index, [name, modelId, weaponId, hp, x, z]] of cast.entries()) {
      const scriptId = index + 1, ally = index === 0, boss = index === cast.length - 1;
      const spawn = at(x, z);
      this.points.set(scriptId, spawn);
      const actor = await game.createScriptActor({
        name, modelId, weaponId, weapon2Id: 0, scriptId, team: ally ? 1 : 2, hp, spawn,
        spawnIndex: scriptId, facing: ally ? 180 : 0,
        nativeGlobals: { Spawn: scriptId, HP: hp, View: ally ? 165 : boss ? 162 : 186, Think: ally ? 90 : boss ? 84 : 61,
          Attack1: 34, Attack2: 25, Attack3: boss ? 24 : 15, Guard: 14, Jump: 10, Burst: 20 }
      });
      if (this.disposed) { game.removeScriptActor(actor); return this; }
      this.actors.set(scriptId, actor);
      this.npcScripts.set(scriptId, mission.name);
      this.changeBehavior(scriptId, 'wait');
    }
    this.beacon = makeBeacon();
    this.map.model.add(this.beacon.group);
    this.started = true;
    this.enter(0);
    this.updateControls();
    this.publishState();
    return this;
  }
  enter(step) {
    this.step = step;
    const { at, lines, finalView } = this.chapter.steps[step];
    this.map.setStoryStage(step);
    if (finalView) {
      // Frame the final objective beyond the player. Stop the easing on
      // the first change of orbit or zoom by the player, including touch.
      const g = this.game, start = this.clock;
      const yaw = g.cameraAngle, pitch = g.cameraPitch, distance = g.cameraDistance;
      const turn = Math.atan2(g.hero.root.position.x, finalView.depth) - yaw;
      const arc = Math.atan2(Math.sin(turn), Math.cos(turn));
      let lastYaw = yaw, lastPitch = pitch, lastDistance = distance;
      this.frameFinale = () => {
        if (g.cameraAngle !== lastYaw || g.cameraPitch !== lastPitch ||
            g.cameraDistance !== lastDistance || g.hero.musketAim) return false;
        const t = T.MathUtils.smoothstep(this.clock - start, .12, 1.86);
        g.cameraAngle = lastYaw = yaw + arc * t;
        g.cameraPitch = lastPitch = T.MathUtils.lerp(pitch, finalView.pitch, t);
        g.cameraDistance = lastDistance = T.MathUtils.lerp(distance, finalView.distance, t);
        return t < 1;
      };
    }
    this.beacon.group.visible = !!at;
    if (at) {
      const [x,z] = at;
      const surface = this.game._ground(x,z,2);
      this.beacon.group.position.set(x, (surface?.point.y ?? 0) + .07, z);
    }
    if (step === 2) {
      // One breather between encounters. Never revive a fallen fighter here.
      for (const actor of [this.actor(0, false), this.actor(1, false)]) {
        if (actor) actor.hp = Math.min(actor.maxHp, actor.hp + Math.round(actor.maxHp * .6));
      }
      this.emit({type:'info', text:'稍事休整 · 孟星魂与冷燕恢复气血'});
    }
    if (this.mission.stage === 5 && (step === 2 || step === 3)) {
      this.drums ??= [];
      this.drums.push(...strikeDrum(this.game, step === 3));
    } else if (this.mission.stage === 1 && step === 2) {
      this.bell = toll(this.game);
      this.secondStrike = this.clock + 1.08;
    }
    else if (step > 0 && this.chapter.steps[step - 1].at) this.game._soundDefinition('getitem', { position: this.game.hero.root.position });
    // A fight may end inside the next marker. Keep its clue in the
    // dialogue queue, even if the next trigger fires on the very next tick.
    this.lines ??= [];
    this.lines.push(...lines);
    this.nextLine = Math.max(this.nextLine ?? 0, this.clock + (step === 0 ? .75 : .12));
  }
  remaining() {
    const { encounter } = this.chapter.steps[this.step];
    if (encounter == null) return [];
    const first = 2 + 2 * encounter;
    return [this.actor(first, false), this.actor(first + 1, false)].filter(Boolean);
  }
  updateControls() {
    super.updateControls();
    const ally = this.actor(1, false), player = this.actor(0, false);
    if (!ally || !player) return;
    const control = ally.scriptControl;
    const gap = ally.root.position.distanceTo(player.root.position);
    if (control.attackTarget && gap < 16) control.moveTarget = control.attackTarget.root.position;
    else if (gap < 2.7) control.moveTarget = null;
    else {
      control.attackTarget = null;
      control.canAttack = false;
      control.speedScale = gap > 9 ? 1.55 : 1.18;
      // Use the centre lane when a gate or building interrupts sight.
      control.moveTarget = this.map.crossingTarget || this.lineOfSight(ally, player) ? player.root.position
        : new T.Vector3(0, 0, Math.abs(ally.root.position.x) > 1 ? ally.root.position.z : player.root.position.z);
    }
    if (control.moveTarget && this.map.crossingTarget) {
      control.moveTarget = this.map.crossingTarget(ally.root.position, control.moveTarget);
    }
  }
  update(dt) {
    if (!this.started || this.disposed || this.completed || this.game.paused) return;
    this.clock += dt;
    if (this.frameFinale && !this.frameFinale()) this.frameFinale = null;
    if (!this.actor(0, false)) return this.finish(false, 'player-death', this.provenance.story);
    if (this.revive) {
      // Rejoin at the place of rescue, including the far side of the bell gate.
      this.points.get(1).position.copy(this.revive.ally.root.position);
      this.updateRevive();
    }
    if (this.clock >= this.secondStrike) {
      this.secondStrike = Infinity;
      this.bell.push(...toll(this.game));
    }
    this.updateControls();
    this.beacon.update(this.clock);
    const { at, encounter } = this.chapter.steps[this.step];
    if (this.lines.length && this.clock >= this.nextLine && !this.reviveTarget()) {
      this.dialogue(...this.lines.shift());
      this.nextLine = this.clock + this.dialogues.at(-1).duration + .15;
    }
    if (encounter != null && !this.remaining().length) this.enter(this.step + 1);
    else if (at && !this.reviveTarget()) {
      const player = this.game.hero, p = player.root.position;
      if (player.grounded && p.distanceToSquared(this.beacon.group.position) < 3.1 ** 2) this.enter(this.step + 1);
    } else if (this.step === this.chapter.steps.length - 1 && !this.lines.length && this.clock >= this.nextLine) {
      return this.finish(true, 'journey-complete', this.provenance.story);
    }
    this.publishState();
  }
  publishState() {
    super.publishState();
    const state = this.game.missionState, objective = state.objective;
    const { at, text } = this.chapter.steps[this.step];
    const enemies = this.remaining();
    const target = at ? this.beacon.group.position : enemies[0]?.root.position;
    state.step = this.step;
    objective.text = text;
    if (objective.revive && at) objective.text = '先到冷燕身边救治她';
    else if (target) {
      objective.position = { x: target.x, z: target.z };
      objective.text += enemies.length ? ' · 剩余 ' + enemies.length + ' 人'
        : ' · ' + Math.ceil(this.game.hero.root.position.distanceTo(target)) + ' 米';
    }
  }
  dispose() {
    if (this.disposed) return;
    this.beacon?.dispose();
    for (const source of [...(this.bell || []), ...(this.drums || [])]) source.stop();
    this.map.setStoryStage(0);
    super.dispose();
  }
}
