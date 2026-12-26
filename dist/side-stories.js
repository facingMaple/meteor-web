import { SPRING_MAP as valley, VERMILION_MAP as palace } from './ferry-maps.js';
import { QIYUN_MAP as wharf } from './qiyun-map.js';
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
    stage: 2, playerHp: 2400, weapon: '龙吟剑', weaponId: 33, next: wharf.id,
    description: '赤沙龙关断水三月，市上一碗水抵一两银。追着那本渡船暗账，两人在驼市听见了车厢里的凿石声。',
    objective: '解救囚车中的河工，击败沈衡，重开水闸',
    successText: '水头冲过集市，卖水的木牌一块块漂走。冷燕把十二个人的名字从报丧帖上剪下来，一张张还了回去。最后一张的背面，留着一个孩子画的小船。'
  }),
  chapter(wharf, {
    stage: 3, playerHp: 2600, weapon: '焰魔剑', weaponId: 24, next: valley.id,
    description: '河工鲁七一眼认出了纸背的小船。女儿阿篱在千灯水坞学印书，画船总把星星藏在篷下。报丧帖出自她的纸坊，今夜却有人要烧掉印版。',
    objective: '转动水车开桥，夺回印版，替十二户人家送出平安信',
    successText: '天亮前，十二盏船灯顺水进了下游的渔村。鲁七家的门开得最早。阿篱举起灯，认出了父亲缺了半截的拇指印。她把船篷底下那颗星，添到了天上。'
  }),
  chapter(valley, {
    stage: 4, playerHp: 2800, weapon: '碧血剑', weaponId: 6, next: palace.id,
    description: '阿篱把父亲的平安信翻到背面。纸上透出一行反字，竟是鲁七领讫抚恤银的收条。领银的拇指印，偏偏是完整的。沿着纸坊的水路，两人追到悬泉书谷。',
    objective: '放下索桥，截住焚书人，改引飞泉，找出抚恤底册',
    successText: '册尾夹着一页呈文。十二户的抚恤银还没出库，就折成了修渠的工钱。经手人是掌库使裴度川。明早，他要带着这本假账上殿请功。'
  }),
  chapter(palace, {
    stage: 5, playerHp: 3000, weapon: '龙吟剑', weaponId: 33,
    description: '五更，承天门前。十二户人家捧着船灯，在宫墙外等候。裴度川的亲卫昨夜截走了听潮悬寺的渡船暗账。冷燕袖中只剩一本底册，还有鲁七那封少了半枚指印的信。',
    objective: '敲响东西两面登闻鼓，过金水桥夺回暗账，在丹陛前对证',
    successText: '两本账在御阶前摊开。船上是十二个活人，库里却有十二份死人的收条。冷燕把鲁七的信压在第一张上。宫门再开时，唱名的内侍才念出「鲁七」，门外便有人高声应道「在！」'
  })
]);

export const sideMission = id => SIDE_MISSIONS.find(m => m.id === id);
