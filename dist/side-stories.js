import { ZHAOXUAN_MAP as temple } from './zhaoxuan-map.js';
import { MINGSHA_MAP as pass } from './mingsha-map.js';

export const SIDE_TITLE = '无名渡';
const chapter = (map, details) => Object.freeze({
  id: map.id, mapId: map.id, name: map.name, image: map.image, campaign: SIDE_TITLE,
  objectiveType: 'journey', reviveName: '冷燕', weaponKey: 'sword', enemyCount: 4,
  failureText: '孟星魂倒下了。与冷燕并肩作战，她倒下时可在身旁救治。', ...details
});
export const SIDE_MISSIONS = Object.freeze([
  chapter(temple, {
    stage: 1, playerHp: 2000, weapon: '修罗剑', weaponId: 15, next: pass.id,
    description: '冷燕收到一封报丧帖。十二名河工今夜溺亡，落款却是明日。两人循着帖上的钟印，赶到海边的听潮悬寺。',
    objective: '夺下钟楼，鸣钟引船，到渡口查验船货',
    successText: '空船的夹板下压着第二本账。十二个「亡者」全都按了手印，收货人是赤沙龙关守将沈衡。冷燕折起报丧帖，买了两匹快马。'
  }),
  chapter(pass, {
    stage: 2, playerHp: 2400, weapon: '龙吟剑', weaponId: 33,
    description: '赤沙龙关断水三月，市上一碗水抵一两银。追着那本渡船暗账，两人在驼市听见了车厢里的凿石声。',
    objective: '解救囚车中的河工，击败沈衡，重开水闸',
    successText: '水头冲过集市，卖水的木牌一块块漂走。冷燕把十二个人的名字从报丧帖上剪下来，一张张还了回去。最后一张的背面，留着一个孩子画的小船。'
  })
]);

export const sideMission = id => SIDE_MISSIONS.find(m => m.id === id);
