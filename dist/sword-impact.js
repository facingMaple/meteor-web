import { Vector3 } from './vendor/three.module.js';
import { IMPACT_FEEDBACK_ADAPTER } from './native-impact-feedback.js';
import { applySwordClashPose } from './sword-impact-pose.js';
import { SwordImpactVfx } from './sword-impact-vfx.js';

const up = new Vector3(0,1,0);
export const nativeSword = actor => actor?.weapon === 'sword' && !actor.weaponProfile;

// Leave held guard intact. Only the next cut from the same attack sequence
// can exploit a break; other combatants still encounter a raised guard.
export class SwordGuards {
  chains = new Map();
  contact(attacker, target, state, guarded, now) {
    for (const [defender, mark] of this.chains) if (now >= mark.until) this.chains.delete(defender);
    const chain = this.chains.get(target);
    this.chains.delete(target);
    if (!guarded || !nativeSword(attacker) || !Number.isInteger(state.serial)) return null;
    const {poseId, serial} = state;
    if (poseId === 262) {
      this.chains.set(target, {attacker, next:263, serial:serial+1, until:now+1});
    } else if (chain?.attacker === attacker && chain.next === poseId && chain.serial === serial) {
      if (poseId === 264) return 'finish';
      this.chains.set(target, {attacker, next:264, serial:serial+1, until:now+52/60});
      return 'break';
    }
    return null;
  }
  forget(actor) {
    for (const [target, chain] of this.chains) {
      if (actor === target || actor === chain.attacker) this.chains.delete(target);
    }
  }
}

const limit = IMPACT_FEEDBACK_ADAPTER.maxEffects;
const valid = actor => actor && !actor.dead && !actor.disposed && !actor.scriptRemoved && actor.root.visible;
const life = {guard:.22, break:.62, hit:.22, finish:.22, land:.7};
const impulse = {guard:.044, break:.067, hit:.026, finish:.073, land:.04};

export class SwordImpacts {
  constructor(scene, shaftPoints) {
    this.scene = scene;
    this.shaftPoints = shaftPoints;
    this.active = [];
    this.falls = new Map();
  }
  prepare() {
    this.vfx ??= new SwordImpactVfx(this.scene,limit);
    return this.vfx.batches.map(batch => batch.mesh);
  }
  add(effect) {
    if (this.active.length >= limit) this.active.shift();
    this.active.push({...effect, age:0, fresh:true});
  }
  emit({attacker, target, poseId, point, direction, guarded, broken, knockdown, finisher, local, reacted}) {
    const stage = poseId >= 262 && poseId <= 264 ? poseId - 261 : 0;
    const kind = guarded ? (broken ? 'break' : 'guard') : knockdown || finisher ? 'finish' : 'hit';
    const cut = direction.clone().setY(0).normalize().addScaledVector(up,stage === 2 ? .8 : -.52).normalize();
    const bind = stage > 0 && (guarded || stage === 3 && knockdown) && reacted && nativeSword(target);
    this.add({attacker, target, poseId, point:point.clone(), cut, kind, stage, local, bind, broken, hit:!guarded});
    if (reacted && knockdown && valid(target)) {
      this.falls.set(target, {local, age:0, serial:target.combat?.serial});
    }
    const profile = IMPACT_FEEDBACK_ADAPTER[guarded ? 'guard' : knockdown ? 'knockdown' : finisher ? 'finisher' : 'hit'];
    return {hitstop:profile.hitstop, kind};
  }
  falling(actor, segment) {
    const fall = this.falls.get(actor);
    return fall && fall.serial === segment.serial && actor.combat.reactionPhase === 'hit';
  }
  update(dt, onLand) {
    for (let i=this.active.length-1; i>=0; i--) {
      const e = this.active[i];
      if (!e.fresh) e.age += dt;
      e.fresh = false;
      if (e.age >= life[e.kind]) this.active.splice(i,1);
    }
    // A wall, airborne reaction or recovery can alter or cancel the fall.
    // Follow the live chest and the supporting floor instead of a fixed delay.
    for (const [actor, fall] of this.falls) {
      fall.age += dt;
      const phase = actor.networkReactionPhase ?? actor.combat?.reactionPhase;
      if (!valid(actor) || fall.age > 2 || (phase !== 'hit' && phase !== 'down') ||
          (phase === 'hit' && !actor.networkReactionPhase && actor.combat.serial !== fall.serial)) {
        this.falls.delete(actor);
        continue;
      }
      const bones = actor.character?.mesh?.skeleton?.bones, root = actor.root.position;
      if (!actor.grounded) continue;
      const chest = bones?.[11]?.getWorldPosition(new Vector3());
      if (phase !== 'down' && (!chest || chest.y - root.y > .30)) continue;
      const point = chest || root.clone();
      if (bones?.[1]) point.lerp(bones[1].getWorldPosition(new Vector3()),.3);
      point.y = root.y + .035;
      this.falls.delete(actor);
      this.add({kind:'land', point, local:fall.local});
      onLand(point);
    }
  }
  render(game, render) {
    if (!this.active.length) {
      if (this.vfx?.visible) this.vfx.draw([],game.camera);
      return render();
    }
    const {camera, meteorSwordVfx:meteor} = game;
    const position = camera.position.clone(), rotation = camera.quaternion.clone();
    const restore = [], bound = new Set(), faded = new Set();
    let kick = 0, strongest;
    try {
      for (let i=this.active.length-1; i>=0; i--) {
        const e = this.active[i], {attacker, target, stage, age, hit, broken} = e;
        // A different blow or a weapon change must not restart a prior bind.
        if (e.bind && (bound.has(attacker) || bound.has(target) || !valid(attacker) || !valid(target) ||
            !nativeSword(attacker) || !nativeSword(target) || attacker.combat?.reacting ||
            (!hit && (target.networkReactionPhase ?? target.combat?.reactionPhase) === 'hit') ||
            (age > .18 && target.combat?.currentMove))) e.bind = false;
        if (e.bind) {
          const pose = applySwordClashPose({attacker, defender:target, stage, age, hit, broken,
            point:e.point, shaftPoints:this.shaftPoints, meteor});
          if (!pose) e.bind = false;
          else {
            restore.push(pose.restore);
            bound.add(attacker); bound.add(target);
            if (!e.placed) {
              e.point.copy(pose.point);
              e.cut.copy(pose.cut);
              e.placed = true;
            }
          }
        }
        // Keep the sword trail, but make the crossing visible inside its bright arc.
        if (stage && age < .27 && nativeSword(attacker) && !faded.has(attacker)) {
          const effect = game.rageVfx?.actors?.get(attacker);
          if (effect?.id === 'pos'+e.poseId) {
            faded.add(attacker);
            const scale = 1 - (hit ? .61 : .84) * Math.min(1,(.27-age)/.18);
            effect.group.traverseVisible(node => {
              const m = node.material;
              if (!m?.transparent) return;
              const saved = m.opacity;
              restore.push(() => { m.opacity = saved; });
              m.opacity *= scale;
            });
          }
        }
        if (e.local && age < .18 && !game.debugTools?.flying) {
          const value = impulse[e.kind] * Math.exp(-age*15) * Math.cos((age*60-.87)*.91);
          if (Math.abs(value)>Math.abs(kick)) { kick=value; strongest=e; }
        }
      }
      if (strongest?.kind === 'land') camera.position.y -= kick;
      else if (strongest) {
        camera.position.addScaledVector(strongest.cut,kick*.82).addScaledVector(up,kick*.34);
        camera.translateZ(-kick);
        camera.rotateZ(kick*(strongest.broken ? -.07 : .057));
      }
      this.vfx ??= new SwordImpactVfx(this.scene,limit);
      this.vfx.draw(this.active,camera);
      return render();
    } finally {
      camera.position.copy(position);
      camera.quaternion.copy(rotation);
      camera.updateMatrixWorld(true);
      for (let i=restore.length-1; i>=0; i--) restore[i]();
    }
  }
  forget(actor) {
    this.falls.delete(actor);
    for (const e of this.active) if (e.attacker === actor || e.target === actor) e.bind = false;
  }
  clear() {
    this.falls.clear();
    this.active.length = 0;
    this.vfx?.draw([]);
  }
  dispose() {
    this.clear();
    this.vfx?.dispose();
    this.vfx = null;
  }
}
