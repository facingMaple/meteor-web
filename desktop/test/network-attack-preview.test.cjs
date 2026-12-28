'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

async function guest(t, rtt) {
  const { Group, Scene } = await import('../../dist/vendor/three.module.js');
  const { NetworkGame } = await import('../../dist/network-game.js');
  const { NATIVE_WEAPONS } = await import('../../dist/native-combat.js');
  const strike = NATIVE_WEAPONS.sword.basic[0];
  const poses = new Map([6, strike].map(id => [id, {
    id, source: id === strike ? 1 : 0, start: 0, end: 60, valid: true,
    phases: [], drags: [], cancels: [], attacks: id === strike ? [{ start: 5, end: 20 }] : []
  }]));
  const character = {
    frame: 0, source: 0, writes: 0,
    capturePose() { return { source: this.source, frame: this.frame }; },
    setPoseFrame(source, frame) { this.writes++; Object.assign(this, { source, frame }); },
    setPoseBlend(from, to) { this.setPoseFrame(to.source, to.frame); }
  };
  const hero = { networkId: 'g', root: new Group(), weapon: 'sword', grounded: true, character,
    combat: { data: { poses }, timeline: { pose: poses.get(6) },
      play(id) { this.timeline.pose = poses.get(id); this.busy = id === strike; } } };
  const game = {
    hero, enemies: [], scene: new Scene(), cameraAngle: 0, pause() {}, _hud() {}, _updatePresentation() {},
    _predictGroundMovement() {}, _groundPose: () => 6, _selectPlayerAttack: () => ({ poseId: strike })
  };
  let tick = -60;
  const client = { host: false, playerId: 'g', streamActive: false, relayRtt: rtt, send: () => 1, now: () => tick / 60 + 1 };
  const session = new NetworkGame(game, client, { players: [{ id: 'g' }] });
  session.play();
  t.after(() => session.dispose());
  const attack = { pose: strike, actionBusy: true, serial: 2, source: 1, frame: 0, inputAck: 1 };
  function draw(state = {}) {
    character.writes = 0;
    if (tick === 0) game.action('attack');
    if (tick % 2 === 0) session.receive({
      sequence: tick / 2 + 31, time: client.now(), players: [{
        id: 'g', grounded: true, moveTime: client.now(), position: [0, 0, 0], angle: 0, hp: 100, maxHp: 100,
        actionBusy: false, pose: 6, serial: 1, source: 0, frame: 20, inputAck: 0, ...state
      }]
    });
    game._updatePresentation(1 / 60);
    tick++;
  }
  while (tick < 0) draw();
  return { session, hero, character, attack, draw };
}

for (const delay of [6, 18]) {
  test('Guest never replays the wind-up through a host blend at ' + delay / 60 * 1000 + ' ms RTT', async t => {
    const { session, hero, character, attack, draw } = await guest(t, delay / 60);
    let previous = 0, joined = false;
    for (let i = 0; i < 50; i++) {
      const age = i - delay;
      draw(age < 0 ? {} : { ...attack, frame: Math.max(0, (age - 6) / 2),
        blend: age < 6 ? { from: { source: 0, frame: 20 }, to: { source: 1, frame: 0 },
          weight: (age + 1) / 6, duration: .1 } : null });
      assert.equal(character.writes, 1, 'one skinning pass at tick ' + i);
      assert.equal(character.source, 1, 'no return to idle');
      assert.ok(character.frame > previous, 'no rewind or hold at tick ' + i);
      previous = character.frame;
      const host = hero.combat.timeline;
      if (host.pose.id === attack.pose && host.frame === 0 && character.frame > 0) joined = true;
      if (host.pose.id !== attack.pose || host.frame < 5) assert.ok(character.frame < 5);
      else assert.equal(character.frame, host.frame);
      assert.equal(hero.hp, 100);
    }
    assert.ok(joined);
    assert.equal(session.localMovement.attack, null);
  });
}

test('Guest yields immediately to rejection, interruption, death or replacement of the accepted strike', async t => {
  for (const state of [{ reject: true }, { reactionPhase: 'hit', actionBusy: true }, { dead: true }, { grounded: false }, { replace: true }]) {
    const { session, hero, character, attack, draw } = await guest(t, .1);
    for (let i = 0; i < 14; i++) draw(i >= 6 && !state.reject ? attack : {});
    assert.ok(session.localMovement.attack);
    const next = state.replace ? { ...attack, serial: 3 } : { inputAck: 1, serial: 3, ...state };
    for (let i = 0; i < 14 && hero.networkSerial !== 3; i++) draw(next);
    assert.equal(hero.networkSerial, 3);
    assert.equal(session.localMovement.attack, null);
    assert.equal(character.source, next.source ?? 0);
    if (state.replace) assert.equal(character.frame, 0);
  }
});

test('Suspending guest input restores the host pose without replaying an abandoned preview', async t => {
  const { session, character, draw } = await guest(t, .1);
  draw();
  assert.equal(character.source, 1);
  session.inputSuspended = true;
  draw();
  assert.equal(session.localMovement.attack, null);
  assert.equal(character.source, 0);
  session.inputSuspended = false;
  draw();
  assert.equal(character.source, 0);
});

test('No acknowledgement or a stalled confirmed wind-up cannot leave a permanent preview', async t => {
  for (const confirmed of [false, true]) {
    const { session, character, attack, draw } = await guest(t, 5);
    for (let i = 0; i < 30; i++) draw(confirmed && i >= 4 ? attack : {});
    assert.equal(session.localMovement.attack, null);
    assert.equal(character.source, confirmed ? 1 : 0);
    if (confirmed) assert.equal(character.frame, 0);
  }
});

test('确认后的起手动作缓慢推进时不会在固定超时点倒播',async t=>{
  const { session, hero, character, attack, draw } = await guest(t, .1);
  let last = 0;
  for(let i=0;i<42;i++){
    draw(i<6?{}:{...attack,frame:(i-6)*.21});
    assert.ok(character.frame>=last,'frame '+i);
    if(hero.combat.timeline.pose.id===attack.pose&&hero.combat.timeline.frame<5)
      assert.ok(character.frame<5);
    last=character.frame;
  }
  assert.equal(session.localMovement.attack,null);
  assert.equal(character.frame,hero.combat.timeline.frame);
});
