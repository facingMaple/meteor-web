import test from 'node:test';
import assert from 'node:assert/strict';
import {drawBattleRadar,radarPoint,RADAR_RANGE} from '../dist/battle-radar.js';

test('雷达以玩家为中心并随视角保持正前方和左右一致',()=>{
  const player={x:31,z:-18};
  const radius=60;
  for(const yaw of [0,Math.PI/2,Math.PI,-Math.PI/2]){
    const front={x:player.x-Math.sin(yaw)*12,z:player.z-Math.cos(yaw)*12};
    const right={x:player.x+Math.cos(yaw)*12,z:player.z-Math.sin(yaw)*12};
    const upper=radarPoint(player,front,yaw,radius);
    const side=radarPoint(player,right,yaw,radius);
    assert.ok(Math.abs(upper.x)<1e-9&&Math.abs(upper.y+30)<1e-9);
    assert.ok(Math.abs(side.x-30)<1e-9&&Math.abs(side.y)<1e-9);
  }
});

test('远处敌友不贴边堆叠，任务目标保留正确的边缘方向',()=>{
  const player={x:0,z:0};
  const far={x:RADAR_RANGE*2,z:-RADAR_RANGE*2};
  assert.equal(radarPoint(player,far,0,60),null);
  const goal=radarPoint(player,far,0,60,true);
  assert.equal(goal.offscreen,true);
  assert.ok(Math.abs(Math.hypot(goal.x,goal.y)-60)<1e-9);
  assert.ok(goal.x>0&&goal.y<0);
});

test('远端复活点与任务目标随视角转向且十字标识不被圆形边缘裁切', () => {
  const points = [], bars = [];
  const ctx = new Proxy({
    translate(x, y) { points.push([x, y]); },
    fillRect(...args) { bars.push(args); }
  }, { get(target, key) { return target[key] ?? (() => {}); } });
  const canvas = { width: 150, height: 150, getContext: () => ctx };
  const position = { x: 30, z: 20 };
  const objective = { position: { x: 30, z: -100 }, revive: { position: { x: -90, z: 20 } } };
  drawBattleRadar(canvas, { position, mission: { objective } }, Math.PI / 2);
  const [, goal, revive] = points;
  assert.ok(goal[0] > 0 && Math.abs(goal[1]) < 1e-8);
  assert.ok(revive[1] < 0 && Math.abs(revive[0]) < 1e-8);
  assert.ok(Math.hypot(...revive) + 9 <= canvas.width / 2);
  assert.deepEqual(bars, [[-7, -2, 14, 4], [-2, -7, 4, 14]]);
});
