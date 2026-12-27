import * as T from './vendor/three.module.js';
import { NativeMissionHost } from './native-mission-host.js';
import { SIDE_TITLE, sideMission } from './side-stories.js';

// In world metres. Only the two encounters have opponents. Interactions
// require a living companion, grounded feet and the marked destination.
// These voices come from the temple, the wagon and the palace gates.
const monk = '明照禅师', grower = '鲁七';
const scene = [
  {
    entrance: 39,
    guards: [
      ['封钟刀客', 8, 7, 510, -3, 14], ['伪装香客', 2, 8, 450, 5, 0],
      ['渡口暗哨', 10, 5, 580, 5, -25], ['船头杜九', 4, 17, 930, -3, -38]
    ],
    steps: [
      { text: '击退封锁钟楼的刀客', encounter: 0, lines: [
        [monk, '那晚贫僧走过铁索桥，听见两声，停了脚。'],
        [1, '你都站不稳了，还拿剑鞘敲桥。'],
        [0, '我怕他只救了我。']] },
      { text: '去钟下敲两声，召回渡船', at: [0, -10], lines: [
        [1, '我在亭子里回了两声。你听见没有？'], [0, '听见了。所以我才敢闭眼。']] },
      { text: '追到渡口，截住船头杜九和暗哨', encounter: 1, lines: [
        [monk, '渡船回来了。替你们凑药的十二位施主，就是从这里被押走的。']] },
      { text: '到船边，搜查甲板下的暗格', at: [0, -46], lines: [
        [1, '那只药篓我认得。鲁七来探病时，给咱们捎过一篓子梨。']] },
      { text: '船上有帖', lines: [
        [0, '十二个人，都押去了赤沙龙关。下面还夹着一张生死帖。'],
        [1, '「持明照首级，换尸毒解药一瓶。」他们要杀救我们的人！']] }
    ]
  },
  {
    entrance: 34,
    guards: [
      ['驼市刀客', 2, 8, 720, -4, 13], ['押车使', 8, 16, 870, 6, 6],
      ['闸口护卫', 10, 13, 840, -5, -19], ['关将沈衡', 4, 26, 1500, 2, -29]
    ],
    steps: [
      { text: '拦住驼市的押车人', encounter: 0, lines: [
        [grower, '我闺女等不到明天了！让我去找那个和尚！'],
        [1, '鲁七，是我，冷燕！把刀放下，咱们有药方。']] },
      { text: '到东侧囚车，救出药农', at: [10, 8], lines: [
        [0, '鲁七，你送上山的药，救了我们两个人。你再仔细看看。']] },
      { text: '赶到北关，击败沈衡与护卫', encounter: 1, lines: [
        [grower, '你们都活着？沈衡说，寺里那药吃死了人……'],
        [1, '他把你们的船扣在哪儿了？'], [grower, '药全运走了！他关了水闸，不许咱们回去。']] },
      { text: '到西北角开闸，放药农回乡', at: [-10, -32], lines: [
        [0, '冷燕，扳住那头。等水漫上来，他们就能开船了。']] },
      { text: '一纸药方', lines: [
        [1, '把这张方子带给阿篱。寺里怎么救的我，你就怎么救她。'],
        [grower, '可还有那么多人……'], [0, '印生死帖的地方，也能印药方。']] }
    ]
  },
  {
    entrance: 43,
    guards: [
      ['巡埠刀客', 2, 8, 660, -4, 21], ['守闸铁卫', 8, 7, 690, 6, 14],
      ['纵火客', 10, 13, 760, 2, -22], ['印坊主陆沉舟', 4, 17, 1420, -4, -34]
    ],
    steps: [
      { text: '击退封锁南埠的守卫', encounter: 0, lines: [
        [1, '十二个渡口，一处一篓生死帖。明照师父能躲到哪儿去？'],
        [0, '不用躲。今晚把十二篓都换了。']] },
      { text: '到西侧水车扳动绞盘', at: [-11, 11], lines: [
        [1, '说好了，过了桥你磨墨，我来印。']] },
      { text: '穿过桥闸，赶到北岸', at: [0, -9], lines: [
        [0, '那我可得先把印坊保住。瞧，屋后有火把。']] },
      { text: '拦下陆沉舟和纵火客', encounter: 1, lines: [
        [1, '他们要烧印坊！护住东边那间屋子。']] },
      { text: '到东侧印坊，换下生死帖印版', at: [14, -31], lines: [
        [0, '印版还烫手。墨也没干，正好借来一用。']] },
      { text: '到北埠，把药方装上十二盏船灯', at: [0, -49], lines: [
        [1, '写上我俩的名字。让他们知道，中了尸毒也能活。'],
        [0, '把我的写在你旁边。']] },
      { text: '一灯一方', finalView: {depth:10, pitch:.59, distance:15}, lines: [
        [1, '头一盏回灯来了。那截发带……是阿篱的！'],
        [0, '其余十一盏都在问，抓药得去哪儿？'], [1, '去悬泉书谷查运单。那十二船药，总得有个去处。']] }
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
        [0, '药出龙关要留两联。一联跟船，一联送进北阁。'],
        [1, '这一联要是烧了，十二船药就真没了。']] },
      { text: '到东侧卷索机放下双扇桥', at: [10, 15], lines: [
        [1, '还记得上回过铁索桥，你叫我别跟着你。'], [0, '这回我等你。']] },
      { text: '沿索桥前往北崖', at: [0, -14], lines: [
        [1, '好。等我数到三。'], [0, '你都跑出去了！']] },
      { text: '截住焚书人和典簿蒋修', encounter: 1, lines: [
        [1, '当心火！北阁檐下有条引水槽。']] },
      { text: '转动西崖分水轮，引泉灭火', at: [-16, -27], lines: [
        [0, '水槽接着西崖那架轮子。去把水引来！']] },
      { text: '去北阁开药匣，取回运单', at: [0, -51], lines: [
        [1, '火灭了。匣子上刻的黄蝶，和师父药袋上的一模一样。']] },
      { text: '去向分明', finalView: {depth:5, pitch:.27, distance:7.4}, lines: [
        [0, '十二张运单，全改送皇城内库。裴度川盖的印。'],
        [1, '他要等药价涨上去。难怪容不下一个白送药方的和尚。'],
        [monk, '两位，明早贫僧去宫门讨药。可愿陪我走一程？']] }
    ]
  },
  {
    entrance: 51,
    guards: [
      ['封门校尉', 8, 7, 950, -6, 29], ['禁军刀卫', 2, 8, 800, 7, 19],
      ['掌库亲卫', 4, 17, 950, -4, -25], ['掌库使裴度川', 10, 26, 1650, 4, -44]
    ],
    steps: [
      { text: '护住宫门外的求药人，突破封锁', encounter: 0, lines: [
        [monk, '药农已经到齐。两面登闻鼓一响，我们便能递状子。'],
        [1, '师父，当初你听见的那两声，这回让整座皇城听听。']] },
      { text: '到东鼓台击第一声鼓', at: [16, 16], lines: [
        [0, '东边我先来，西边那声留给你。']] },
      { text: '去西鼓台，与冷燕击鼓相应', at: [-16, 16], lines: [
        [1, '听清了，孟星魂。这声是我回你的。']] },
      { text: '过金水桥，赶到北岸', at: [0, -13], lines: [
        [0, '裴度川往殿前去了。那亲卫手里拿的是内库药簿！']] },
      { text: '击败裴度川和亲卫，夺下药簿', encounter: 1, lines: [
        [1, '你去截住药簿。这个拿人命做买卖的，交给我。']] },
      { text: '在丹陛前呈上运单和内库药簿', at: [0, -59], lines: [
        [0, '从子字号到亥字号，船号都在。请他们当众念出来。']] },
      { text: '开库放药', finalView: {depth:5, pitch:.055, distance:7.6}, lines: [
        [grower, '开库了！师父，十二条船一条都没少！'],
        [monk, '山里的桃花快开了。两位这回，往哪儿去？'],
        [0, '冷燕，你想去哪儿？'], [1, '陪我回那座桥吧。咱们还没一道走完呢。']] }
    ]
  }
];

function makeBeacon() {
  const group = new T.Group();
  group.name = SIDE_TITLE + ' · 任务引路灯';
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
    this.provenance = { story: SIDE_TITLE + ' · 自创外传', combatDecisions: this.provenance.combatDecisions };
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
      const [speaker, text] = this.lines.shift();
      if (typeof speaker === 'string') this.recordDialogue(null, speaker, text, this.provenance.story);
      else this.dialogue(speaker, text);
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
