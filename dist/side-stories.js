import { SPRING_MAP as valley, VERMILION_MAP as palace } from './ferry-maps.js';
import { QIYUN_MAP as wharf } from './qiyun-map.js';
import { ZHAOXUAN_MAP as temple } from './zhaoxuan-map.js';
import { MINGSHA_MAP as pass } from './mingsha-map.js';

export const SIDE_TITLE = '蝶过春山';
export const SIDE_PROLOGUE = Object.freeze([
  '黄蝶飞远了。孟星魂撑着铁索站起来，才迈了一步，膝头便是一软。一根竹杖横过来，稳稳托住了他的胳膊。',
  '路过的明照禅师俯身听他开口。孟星魂喉间全是血，发不出声，只好拿剑鞘在桥板上敲了两下，指向身后。',
  '风把铁索吹得哗哗作响。禅师等了一会儿。桥头亭里，冷燕用尽最后一点力气，拿飞轮在石栏上也敲了两下。',
  '那天，明照在桥上救下了两个人。听潮悬寺山下的十二户药农凑齐药材，禅师守了他们七夜，终于解了尸毒。',
  '醒来的第一晚，孟星魂隔着屏风敲了两下。那头立刻回了两下。',
  '「冷燕。」',
  '「在。往后想知道我在不在，回头看一眼就是了。」'
]);
const chapter = (map, details) => Object.freeze({
  id: map.id, mapId: map.id, name: map.name, image: map.image, campaign: SIDE_TITLE,
  objectiveType: 'journey', reviveName: '冷燕', weaponKey: 'sword', enemyCount: 4,
  failureText: '孟星魂倒下了。与冷燕并肩作战，她倒下时可在身旁救治。', ...details
});
export const SIDE_MISSIONS = Object.freeze([
  chapter(temple, {
    subtitle: '桥头两声', stage: 1, playerHp: 2000, weapon: '修罗剑', weaponId: 15, next: pass.id,
    description: '炼铁狱一战后，行脚高僧明照在铁索桥上救下孟星魂和冷燕，带回听潮悬寺解了尸毒。一个月后，两人下山道谢，替他们凑药的十二户药农却都被押上了船。',
    objective: '夺回钟楼，鸣钟召船，查出药农的下落',
    successText: '杜九船上的押运簿写着「药农十二人，押往赤沙龙关」。夹页里是一张新印的生死帖。冷燕把它翻过来，认出了画上那根歪歪扭扭的竹杖。有人拿一瓶解药，悬赏明照禅师的头。'
  }),
  chapter(pass, {
    subtitle: '一瓶换一命', stage: 2, playerHp: 2400, weapon: '龙吟剑', weaponId: 33, next: wharf.id,
    description: '龙关也有人中了尸毒。守将沈衡锁死水闸，截下药船，把生死帖塞进病家手里。囚车里，药农鲁七攥着女儿的发带，反复问着一句话。「那和尚，当真值一瓶药？」',
    objective: '救出十二名药农，击败沈衡，开闸放行',
    successText: '鲁七松开刀，跪在水里哭了。他女儿阿篱也中了毒。冷燕从他手里抽走生死帖，换上一张药方。鲁七摸着纸上的水印说，这种纸，只有千灯水坞的陆家印坊才做。'
  }),
  chapter(wharf, {
    subtitle: '借他一方印', stage: 3, playerHp: 2600, weapon: '焰魔剑', weaponId: 24, next: valley.id,
    description: '赶到千灯水坞时，生死帖已经装满了十二篓，天一亮就要发往沿河各埠。冷燕把明照的药方铺在灯下，问孟星魂敢不敢陪她干一回印书的营生。',
    objective: '过桥夺下印坊，改印药方，放出十二盏船灯',
    successText: '头一盏回灯里夹着一截发带。阿篱退了热，已经能自己扎头发了。随后又漂来十一盏，写的都是同一句话。「方已收到，药在何处？」鲁七说，十二船药离关时，运单都在悬泉书谷留了底。'
  }),
  chapter(valley, {
    subtitle: '纸上十二船', stage: 4, playerHp: 2800, weapon: '碧血剑', weaponId: 6, next: palace.id,
    description: '十二船救命药，沿河十一处渡口竟一包也没收到。孟星魂与冷燕赶到悬泉书谷。隔着断开的索桥，北阁的窗子一扇接一扇亮了起来。有人在烧运单。',
    objective: '放下双扇桥，引泉灭火，从北阁药匣取回运单',
    successText: '十二张运单，终点全被改成了皇城内库。末页还有掌库使裴度川的亲笔批示。「药留库中，待价而沽。散方僧人，借病家之手除之。」冷燕收好纸，窗外传来两声轻叩。明照来了。'
  }),
  chapter(palace, {
    subtitle: '并肩过桥', stage: 5, playerHp: 3000, weapon: '龙吟剑', weaponId: 33,
    description: '五更，明照带着求药的百姓等在宫门外。裴度川的亲卫正捧着内库药簿走过金水桥。只要两面的登闻鼓都响了，御前便须开门听诉。冷燕伸出手，在孟星魂的剑鞘上轻轻敲了两下。',
    objective: '击响双鼓，夺回内库药簿，在丹陛前核对船号，开库救人',
    successText: '运单与药簿上的船号一一相合。裴度川被押下丹陛，当夜，十二船药尽数出库。开春时，两人又走到那座铁索桥。孟星魂的剑鞘刚碰了一下桥板，便被一只手按住。「说好了的，回头看。」他回过头。冷燕就站在他身边。这一次，他们一起走过了桥。'
  })
]);

export const sideMission = id => SIDE_MISSIONS.find(m => m.id === id);
