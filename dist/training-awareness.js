import { NATIVE_AWARENESS, nativeCanDiscover, nativeEnemies } from './native-awareness.js';

// 宿仇4 的 g2-11-2、g7-42 丢失目标后延迟降警戒，g5-51-1 有离岗返回。
// 演武没有剧情巡逻点。下列时间、范围和返程路线是针对自由演武的调整。
const SEARCH_TIME = 2.5, NO_PROGRESS = 3, POST_RANGE = 24;
const SCAN_RANGE = NATIVE_AWARENESS.retainDistance;
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function resetTrainingAwareness(actor, now) {
  const home = actor.root.position.clone();
  actor.awarenessTarget = null;
  actor.trainingAwareness = {
    phase: 'idle', home, yaw: actor.root.rotation.y, trail: [home],
    scanAt: now + 1.3 + (actor.slot || 0) * .42,
    lastHitAt: -Infinity, acquireRange: Infinity,
  };
}

// Follow a bounded trail of places this particular NPC actually stood on.
// Avoid a straight trip through a corner or a direct warp to its spawn.
function rememberStep(state, actor) {
  const path = state.trail, point = actor.root.position;
  if (!actor.grounded || flat(point, path.at(-1)) < 1.6) return;
  const loop = path.findIndex(p => p.distanceToSquared(point) < 1);
  if (loop >= 0) path.length = loop + 1;
  else {
    if (path.length >= 40) path.splice(1, 1);
    path.push(point.clone());
  }
}

function withdraw(actor, now, range) {
  const state = actor.trainingAwareness;
  actor.awarenessTarget = null;
  state.phase = 'return';
  state.lastSeen = null;
  state.acquireRange = range;
  state.waypoint = null;
  state.returnAt = now;
}

export function forgetTrainingHero(enemies, now) {
  for (const actor of enemies || []) {
    if (actor.trainingAwareness?.lastSeen) withdraw(actor, now, SCAN_RANGE);
    if (actor.trainingAwareness) actor.trainingAwareness.lastHitAt = -Infinity;
  }
}

function returnToPost(actor, now, role) {
  const state = actor.trainingAwareness, point = actor.root.position, path = state.trail;
  while (path.length > 1 && flat(point, path.at(-1)) < .8) path.pop();
  const goal = path.at(-1), distance = flat(point, goal);
  if (goal !== state.waypoint || distance < state.remaining - .25) {
    state.waypoint = goal;
    state.remaining = distance;
    state.returnAt = now;
  }
  if (distance > .5 && now - state.returnAt < 1.6) {
    role.moveTarget = goal;
    return;
  }
  // A gate may have closed or a fighter may have been knocked off a platform.
  // Stand guard here if retracing the route is impossible.
  if (!actor.grounded) return;
  if (distance > .5) state.home.copy(point);
  state.trail = [state.home];
  state.phase = 'idle';
  state.scanAt = now + 1.5;
  role.lookYaw = state.yaw;
}

function search(actor, now, role) {
  const state = actor.trainingAwareness, point = actor.root.position;
  if (state.phase !== 'search') {
    state.phase = 'search';
    state.searchYaw = actor.root.rotation.y;
    state.remaining = Infinity;
  }
  const distance = flat(point, state.lastSeen);
  if (distance < state.remaining - .2) {
    state.remaining = distance;
    state.movedAt = now;
  }
  // Keep the identity briefly for recognition. Neither steering nor attack
  // selection may use its live transform while the sight line is broken.
  role.target = actor.awarenessTarget;
  if (distance > .75 && now - state.movedAt < .5) role.moveTarget = state.lastSeen;
  else role.lookYaw = state.searchYaw + Math.sin((now - state.seenAt) * 4) * 1.1;
}

export function observeTrainingEnemy(game, actor) {
  const { hero, matchElapsed: now } = game;
  if (!actor.trainingAwareness) resetTrainingAwareness(actor, now);
  const state = actor.trainingAwareness, point = actor.root.position;
  const role = { target: null, visible: false, wasAware: state.phase === 'chase' };
  const eligible = nativeEnemies(actor, hero);
  if (state.lastSeen) rememberStep(state, actor);
  const gap = point.distanceTo(hero.root.position);
  const hit = now - state.lastHitAt < 1;
  const active = !!state.lastSeen;
  if (state.phase === 'idle' && gap > NATIVE_AWARENESS.defaultView * .08) state.acquireRange = Infinity;
  const range = state.phase === 'return' ? 3.2 : state.acquireRange;
  // Running or attacking close behind a sentry gets its attention. All
  // cues, including being hit, still require View, visibility and clear LOS.
  const noisy = hero.combat?.attacking || hero.motionVelocity?.lengthSq() > 16 || Math.abs(hero.vy) > 3;
  const nearby = hit ? Infinity : active ? SCAN_RANGE : noisy ? 11 : NATIVE_AWARENESS.nearby;
  const seen = eligible && (active || hit || gap <= range) &&
    nativeCanDiscover(actor, hero, (a, b) => game.hasScriptLineOfSight(a, b), nearby);
  if (seen) {
    if (!active) {
      state.lastSeen = hero.root.position.clone();
      state.limit = Math.max(POST_RANGE, flat(state.home, hero.root.position) + 4);
      state.bestGap = Infinity;
    }
    // A supporting swordsman holds a ring up to 6 units out. A gunner can
    // stand still even farther away. Neither is stuck trying to close in.
    const ranged = actor.npcCombat?.data?.profiles?.[actor.weapon]?.ranged;
    const holding = ranged ? gap <= (actor.weaponReach || 0) + 2 :
      gap <= NATIVE_AWARENESS.nearby && Math.abs(point.y - hero.root.position.y) < 3;
    if (holding || hit || gap < state.bestGap - .75 || state.phase === 'search' && now - state.seenAt > .3) {
      state.bestGap = gap;
      state.progressAt = now;
    }
    const escaped = gap > 4.8 && (flat(state.home, hero.root.position) > state.limit ||
      (state.bestGap <= NATIVE_AWARENESS.nearby && gap >= 14));
    const stalled = now - state.progressAt > NO_PROGRESS;
    if (!hit && (escaped || stalled)) {
      // A narrower re-entry radius prevents immediate re-lock across open ground.
      withdraw(actor, now, stalled ? Math.min(12, gap * .7) : 12);
    } else {
      state.phase = 'chase';
      state.lastSeen.copy(hero.root.position);
      state.seenAt = now;
      role.target = actor.awarenessTarget = hero;
      role.visible = true;
      return role;
    }
  } else if (active) {
    if (eligible && now - state.seenAt < SEARCH_TIME) {
      search(actor, now, role);
      return role;
    }
    withdraw(actor, now, SCAN_RANGE);
  }
  if (state.phase === 'return') returnToPost(actor, now, role);
  else if (now >= state.scanAt || state.acquireRange < Infinity) {
    // Stagger the turns. The sweep angle never depends on the player's bearing.
    const phase = Math.max(0, now - state.scanAt);
    role.lookYaw = state.yaw + (gap <= SCAN_RANGE ? 2.1 * Math.sin(phase * 1.25) : 0);
  }
  return role;
}

// Probe only intentional ground travel, never an attack, knockback or jump.
// The second point catches downhill routes into a hell volume even when the
// floor itself is continuous. Cache briefly while heading stays the same.
export function safeTrainingStep(game, actor, direction) {
  if (!actor.grounded || actor.combat.busy || !direction.lengthSq()) return true;
  const state = actor.trainingAwareness, now = game.matchElapsed;
  if (now < state.probeUntil && direction.dot(state.heading) > .96) return state.safe;
  state.probeUntil = now + .065;
  (state.heading ??= direction.clone()).copy(direction);
  let from = actor.root.position;
  for (let i = 0; i < 2; i++) {
    const floor = game._ground(from.x + direction.x * .65, from.z + direction.z * .65,
      from.y + game.hostPhysics.step);
    if (!floor || floor.point.y < from.y - .8 || game.currentMap.environment?.sweep(from, floor.point)) {
      return state.safe = false;
    }
    from = floor.point;
  }
  return state.safe = true;
}
