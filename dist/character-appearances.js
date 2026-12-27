import { DEFAULT_CHARACTER_APPEARANCE, NATIVE_APPEARANCES, NATIVE_CHARACTERS, resolveCharacterAppearance, resolveCharacterModel } from './character-catalog.js';

// Shared presentation for the lobby, HUD and workshop. Native story identities
// and character IDs remain in the original character data.
const details = Object.freeze({
  liuruyan: { name: '琉如烟-NEW', seal: '烟', shortLabel: '琉如烟-NEW', title: '琉如烟-NEW', kind: 'scan', note: '茶棕长发、棕色眼眸，桃粉长裙缀着金边与云纹。面部使用独立贴图，双手随武器调整握姿，十二片裙摆随抬腿和转身避让。' },
  liumu: { name: '琉暮-NEW', seal: '暮', shortLabel: '琉暮-NEW', title: '琉暮-NEW', kind: 'scan', note: '紫色短发、猫咪短袖与白色百褶裙。高清版使用四张 4K 贴图。由琉暮-紫发短发短袖短裙.fbx 的 A-pose 适配原生 30 骨，短袖随上臂转动，裙摆随腿部避让。' },
  liuxingling: { name: '琉星苓-NEW', seal: '苓', shortLabel: '琉星苓-NEW', title: '琉星苓-NEW', kind: 'scan', note: '浅紫缎面上衣、金属腰扣与深紫伞裙。高清版使用四张 4K 贴图，保留原生动作和裙摆避让。' },
  'liuxi-one': { name: '琉汐-NEW', seal: '汐', shortLabel: '琉汐-NEW', title: '琉汐-NEW', kind: 'pmx', note: '原创角色琉汐，搭配粉色卷发、海纹吊带、短裤和凉鞋，沿用《流星》动作。' },
  'liuchao-new': { name: '琉潮-新', seal: '潮', shortLabel: '琉潮-新', title: '琉潮-新', kind: 'blend', note: '保留琉潮原版的鼻形和唇形，搭配橙色短发、蓝眼睛和 Robin 蓝白向日葵礼裙。' },
  liuxuanche: { name: '琉玄澈-新', seal: '澈', shortLabel: '琉玄澈-新', title: '琉玄澈-新', kind: 'scan', fighterCard: true, note: '银簪半束长发，深蓝长袍上绘着月下远山。' },
  liuhengzhi: { name: '琉珩之-新', seal: '珩', shortLabel: '琉珩之-新', title: '琉珩之-新', kind: 'scan', fighterCard: true, note: '墨绿长袍内衬青衫，广袖上绣着金色星纹，腰间系一枚圆形金扣。' },
  cizhaoyiseng: { name: '慈照医僧-新', seal: '慈', shortLabel: '慈照医僧-新', title: '慈照医僧-新', kind: 'scan', fighterCard: true, note: '木念珠垂在金边红袈裟上，腰间挂着葫芦和一束草药。' },
  original: { name: '原版人物', shortLabel: '原版', title: '原版人物', kind: 'original' },
  hutao: { name: 'YS-胡桃', seal: '胡', shortLabel: 'YS-胡桃', title: 'YS-胡桃 · 模型适配', kind: 'pmx', note: '采用本地完整「胡桃喵1.0.pmx」及配套贴图。资料署名 miHoYo／观海，目录署名摸鱼大水怪。适配原版骨架；发尾已加入独立弹簧骨骼、惯性和基础身体碰撞；衣摆与表情尚未接入原模型物理和控制。' },
  'doujie-new': { name: '豆姐-NEW', seal: '豆', shortLabel: '豆姐-NEW', title: '豆姐-NEW', kind: 'scan', note: '棕色短发，红围巾搭配米色针织衫、百褶短裙和黑色短靴。双手随武器调整握姿，裙摆随跑跳和转身摆动。' },
  doubao: { name: '豆包-新', seal: '豆', shortLabel: '豆包-新', title: '豆包-新', kind: 'blend', note: '项目自制角色，由完整豆姐 FBX 修复。重新蒙皮，分离裙摆并补齐腿部衔接，独立裙摆骨骼配合腿部避让；保留原有脸型、短发与原衣装。' },
  ganyu: { name: '甘雨', seal: '甘', shortLabel: '甘雨', title: '甘雨 · 模型适配', kind: 'pmx', note: '保留原模型身高、躯干与四肢比例，网格与贴图未经压缩，沿用《流星》动作；长发与呆毛为轻量跟随。模型提供：miHoYo；模型改造：观海（BiliBili：观海子）。裙摆、流苏与表情尚未接入物理与控制。' },
  yaemiko: { name: '八重神子', seal: '八', shortLabel: '八重神子', title: '八重神子 · 模型适配', kind: 'pmx', note: '保留原模型身材比例、完整网格及原2K贴图，适配《流星》动作和武器；长发与发绳轻微跟随，可查看原模型姿态。模型提供：miHoYo；模型改造：观海（BiliBili：观海子）。袖摆、衣裙与表情尚未接入物理和控制。' },
  shogun: { name: '雷电将军', seal: '雷', shortLabel: '雷电将军', title: '雷电将军 · 模型适配', kind: 'pmx', note: '保留原模型身高、躯干与四肢比例，网格与贴图未经压缩，沿用《流星》动作；辫子与左右长发为轻量跟随。模型提供：miHoYo；模型改造：观海（BiliBili：观海子）。裙摆、袖摆与表情尚未接入物理与控制。' },
  lumine: { name: '荧', seal: '荧', shortLabel: '荧', title: '荧 · 模型适配', kind: 'pmx', note: '保留原模型身高、躯干与四肢比例，网格与贴图未经压缩，沿用《流星》动作；双马尾为轻量跟随。模型提供：miHoYo；模型改造：观海（BiliBili：观海子）。裙摆、飘带与表情尚未接入物理与控制。' },
  aether: { name: '空', seal: '空', shortLabel: '空', title: '空 · 模型适配', kind: 'pmx', note: '保留原模型身高、躯干与四肢比例，网格与贴图未经压缩，沿用《流星》动作；辫发为轻量跟随。模型提供：miHoYo；模型改造：观海（BiliBili：观海子）。披风、围巾与表情尚未接入物理与控制。' },
  furina: { name: '芙宁娜', seal: '芙', shortLabel: '芙宁娜', title: '芙宁娜 · 模型适配', kind: 'pmx', note: '保留原模型身高、躯干与四肢比例，网格与贴图未经压缩，沿用《流星》动作；长发与卷发为轻量跟随。模型提供：miHoYo；模型改造：观海（BiliBili：观海子）。多层裙摆、礼帽与表情尚未接入物理与控制。' },
  keqing: { name: '刻晴', seal: '刻', shortLabel: '刻晴', title: '刻晴 · 模型适配', kind: 'pmx', note: '保留原模型身高、躯干与四肢比例，网格与贴图未经压缩，沿用《流星》动作；左右长发与辫子为轻量跟随。模型提供：miHoYo；模型改造：观海（BiliBili：观海子）。裙摆、飘带与表情尚未接入物理与控制。' },
  ningguang: { name: '凝光', seal: '凝', shortLabel: '纱中幽兰', title: '凝光 · 纱中幽兰', kind: 'pmx', note: '由可编辑 .blend 直接导入，保留原模型身高、躯干与四肢比例，网格与贴图未经压缩，沿用《流星》动作；头发在原模型中为刚性，没有独立弹簧链。原模型版权归 miHoYo；本包未附署名或配布说明。裙摆与流苏尚未接入物理。' },
  'lengyan-new': { name: '冷燕-NEW', seal: '冷', shortLabel: '冷燕-NEW', title: '冷燕-NEW', kind: 'scan', note: '选用冷燕小号蝴蝶领带版。面部使用原始 8K 贴图并提高五官网格密度，沿用原生 30 骨动作适配。' },
  'xinghun-new': { name: '孟星魂-NEW', seal: '孟', shortLabel: '孟星魂-NEW', title: '孟星魂-NEW', kind: 'scan', note: '身体和衣服取自 星魂.fbx，头部和绿发取自 孟星魂的脸.glb。保留原模型的眉眼、鼻唇和发型，使用独立头部贴图。融入《流星》原生 30 骨动作，头发随头部整体运动。' },
  wukong: { name: '悟空-新', seal: '悟', shortLabel: '悟空-新', title: '悟空-新', kind: 'scan', note: '由本地 悟空.fbx 静态扫描件适配：199 万面减到 4.7 万面，4K 颜色 / 2K 法线 / 1K 粗糙度从高模烘焙；按 Q 版比例实测关节（裆 0.39 H、膝 0.245 H、颈 0.83 H）后拟合《流星》原生 30 骨，沿用原版动作与武器挂点。眼睛是独立凸起几何，但眼睑、眉毛与嘴仍是贴图；金箍、虎口袖与虎皮裙为刚性，随邻近骨骼运动，没有布料或弹簧解算。' }
});

export const FEATURED_APPEARANCES = Object.freeze(Object.keys(NATIVE_APPEARANCES).filter(id => NATIVE_APPEARANCES[id].assetPath));
export const WORKSHOP_APPEARANCES = FEATURED_APPEARANCES;

// A new fighter can have a rendered card without a replacement suffix.
export function hasFighterCard(id) {
  const {name, fighterCard} = appearanceDetails(id);
  return fighterCard ?? /-(?:新|NEW)$/.test(name);
}

export function battleCharacterSelection(selection) {
  const { character } = selection || {};
  const characterAppearance = resolveCharacterAppearance(selection?.characterAppearance);
  if (characterAppearance === 'original' && Number.isInteger(character) && NATIVE_CHARACTERS[character]) {
    return resolveCharacterModel(character, characterAppearance);
  }
  if (FEATURED_APPEARANCES.includes(characterAppearance)) {
    return { character: NATIVE_APPEARANCES[characterAppearance].characterId, characterAppearance };
  }
  return { character: 0, characterAppearance: DEFAULT_CHARACTER_APPEARANCE };
}

export function savedBattleCharacterSelection(selection) {
  // Early profiles auto-saved Meng, but Leng could only be selected manually.
  const legacyLeng = selection?.character === 1 && selection.characterAppearance === 'original';
  if (selection?.characterSelected !== true && !legacyLeng) {
    return battleCharacterSelection();
  }
  return battleCharacterSelection(selection);
}

export function appearanceDetails(id) {
  id = resolveCharacterAppearance(id);
  return details[id] || { name: NATIVE_APPEARANCES[id]?.label || '人物', shortLabel: NATIVE_APPEARANCES[id]?.label || '人物', title: NATIVE_APPEARANCES[id]?.label || '人物外观', kind: 'pmx', note: '本地模型与原版动作适配。' };
}
export function appearanceCharacterName(characterId, appearance) {
  const model = resolveCharacterModel(Number(characterId), appearance);
  appearance = model.characterAppearance;
  const descriptor = NATIVE_APPEARANCES[appearance];
  return descriptor?.characterId === model.character ? appearanceDetails(appearance).name : NATIVE_CHARACTERS.find(character => character.id === Number(characterId))?.name || '江湖人物';
}
export function appearanceCharacterSeal(characterId, appearance) {
  const model = resolveCharacterModel(Number(characterId), appearance);
  const descriptor = NATIVE_APPEARANCES[model.characterAppearance];
  return (descriptor?.characterId === model.character && appearanceDetails(model.characterAppearance).seal) ||
    Array.from(appearanceCharacterName(characterId, appearance))[0];
}
