import { observeTrainingEnemy } from './training-awareness.js';
import { nativeRageMaximum } from './native-items.js';

// 宿仇4 Level/g3-30、31、32 的协防思路与攻势权重。轮换、距离和时间是
// 本地演武的适配值，保留每人的发现判定、招式表、怒气开销和 ACT 接招。
const COVER = { Guard: 0, Attack1: 30, Attack2: 35, Attack3: 35 };
const CHARGED = { Guard: 0, Attack1: 0, Attack2: 50, Attack3: 50 };

// Resolve this step before any NPC starts an attack. Never share a teammate's
// target or let a cached target on the other side of a wall reserve a turn.
export function prepareTrainingTactics(game) {
  const { enemies, hero, matchElapsed: now } = game;
  if (game.mode !== 'training' || game.networkCombat || game.missionHost ||
      enemies.length < 2 || hero.dead || !hero.hp) {
    game.trainingTactics = null;
    return;
  }
  if (game.trainingTactics?.roster !== enemies) {
    game.trainingTactics = { roster: enemies, members: new Map(), readyAt: 0 };
  }
  const squad = game.trainingTactics, roles = new Map(), nearby = [];
  for (const actor of enemies) {
    if (!actor.npcCombat || actor.scriptControlled || actor.playerControl ||
        actor.dead || actor.disposed || actor.scriptRemoved || actor.hp <= 0) {
      squad.members.delete(actor);
      continue;
    }
    const role = observeTrainingEnemy(game, actor);
    roles.set(actor, role);
    if (!role.target || !role.visible) {
      squad.members.delete(actor);
      continue;
    }
    const profile = actor.npcCombat.data.profiles[actor.weapon];
    const distance = actor.root.position.distanceTo(hero.root.position);
    // Include the approach from the outer ring, but not distant spectators.
    const range = profile && profile.maximumDistance * .08 * (profile.ranged ? 1 : Math.sqrt(3));
    if (!profile || distance > Math.max(7, range)) {
      squad.members.delete(actor);
      continue;
    }
    let member = squad.members.get(actor);
    if (!member) {
      member = { actor, lastTurn: now - 1, recoverUntil: 0 };
      squad.members.set(actor, member);
    }
    if (actor.hp < member.hp) member.recoverUntil = now + .85;
    member.hp = actor.hp;
    member.distance = distance;
    member.charged = actor.rage > 0 && actor.rage >= nativeRageMaximum(actor);
    nearby.push(member);
  }
  if (nearby.length < 2) {
    squad.lead = null;
    squad.readyAt = now;
    return roles;
  }

  // A started move owns its whole animation, including automatic follow-ups.
  // Bound *new* input only. A rejected command must not stall the next fighter.
  const active = nearby.find(m => m.actor.combat.busy && !m.actor.combat.reacting);
  if (active && squad.lead !== active) {
    squad.lead = active;
    active.lastTurn = now;
  }
  if (active) {
    squad.readyAt = now + (game.difficulty === 'hard' ? .24 : .38);
    squad.started = true;
  } else {
    const ready = nearby.filter(m => now >= m.recoverUntil && !m.actor.combat.reacting && !m.actor.hitstop);
    if (squad.started || !ready.includes(squad.lead) || now - squad.lead.lastTurn >= 1.25) {
      squad.lead = null;
      squad.started = false;
    }
    if (!squad.lead && ready.length) {
      // Waiting time eventually outweighs both distance and a full meter.
      const score = m => now - m.lastTurn + (m.charged ? 1.25 : 0) - Math.min(m.distance, 7) * .12;
      squad.lead = ready.reduce((a, b) => score(a) >= score(b) ? a : b);
      squad.lead.lastTurn = now;
    }
  }
  const covering = nearby.some(m => now < m.recoverUntil);
  for (const member of nearby) {
    const role = roles.get(member.actor);
    role.support = member !== squad.lead;
    role.brace = role.support && (member.recoverUntil > now || member.distance < 3.2);
    role.hold = role.support || (active ? now - member.lastTurn >= 1.25 : now < squad.readyAt);
    if (!role.hold) role.weights = member.charged ? CHARGED : covering ? COVER : undefined;
  }
  return roles;
}
