export const DEFAULT_CHARACTER_APPEARANCE = 'liuxi-one';
export const resolveCharacterAppearance = id => id === 'doujie-clipping' ? 'doubao' : id;
export const NATIVE_APPEARANCES=Object.freeze({
  liuruyan:Object.freeze({id:'liuruyan',label:'琉如烟-NEW',characterId:0,assetPath:'./assets/enhanced/liuruyan/',assetRevision:'liuruyan-d39795b9a8c7',fitRevision:'ba38a1dcaa20'}),
  liumu:Object.freeze({id:'liumu',label:'琉暮-NEW',characterId:0,assetPath:'./assets/enhanced/liumu/',assetRevision:'liumu-dbabb2a92dd0',fitRevision:'a1111def5f11'}),
  liuxingling:Object.freeze({id:'liuxingling',label:'琉星苓-NEW',characterId:0,assetPath:'./assets/enhanced/liuxingling/',assetRevision:'liuxingling-79cd7b3b3807',fitRevision:'eab80f7230eb'}),
  'liuxi-one':Object.freeze({id:'liuxi-one',label:'琉汐-NEW',characterId:0,assetPath:'./assets/enhanced/liuxi-one/',assetRevision:'liuxi-one-b4887394f986',fitRevision:'e9ba8b55f27b'}),
  'liuchao-new':Object.freeze({id:'liuchao-new',label:'琉潮-新',characterId:0,assetPath:'./assets/enhanced/liuchao-new/',assetRevision:'liuchao-new-61dd6f77bd24',fitRevision:'9b7b8a6142d3'}),
  liuxuanche:Object.freeze({id:'liuxuanche',label:'琉玄澈-新',characterId:0,assetPath:'./assets/enhanced/liuxuanche/',assetRevision:'liuxuanche-06a6d092ed75',fitRevision:'b7baa584cc06'}),
  liuhengzhi:Object.freeze({id:'liuhengzhi',label:'琉珩之-新',characterId:0,assetPath:'./assets/enhanced/liuhengzhi/',assetRevision:'liuhengzhi-854f9ae652d0',fitRevision:'28964dd5b7ed'}),
  cizhaoyiseng:Object.freeze({id:'cizhaoyiseng',label:'慈照医僧-新',characterId:0,assetPath:'./assets/enhanced/cizhaoyiseng/',assetRevision:'cizhaoyiseng-6364c09c6495',fitRevision:'735478f85d0a'}),
  original:Object.freeze({id:'original',label:'原版人物',characterId:null}),
  hutao:Object.freeze({id:'hutao',label:'YS-胡桃 · 模型适配',characterId:0,assetPath:'./assets/enhanced/hutao/'}),
  'doujie-new':Object.freeze({id:'doujie-new',label:'豆姐-NEW',characterId:0,assetPath:'./assets/enhanced/doujie-new/',assetRevision:'doujie-new-4f835c3dfc3e',fitRevision:'8b14320bc2fa'}),
  doubao:Object.freeze({id:'doubao',label:'豆包-新',characterId:0,assetPath:'./assets/enhanced/doubao/',assetRevision:'doubao-ab9fca26bb0a'}),
  ganyu:Object.freeze({id:'ganyu',label:'甘雨 · 模型适配',characterId:0,assetPath:'./assets/enhanced/ganyu/'}),
  yaemiko:Object.freeze({id:'yaemiko',label:'八重神子 · 模型适配',characterId:0,assetPath:'./assets/enhanced/yaemiko/'}),
  shogun:Object.freeze({id:'shogun',label:'雷电将军 · 模型适配',characterId:0,assetPath:'./assets/enhanced/shogun/'}),
  lumine:Object.freeze({id:'lumine',label:'荧 · 模型适配',characterId:0,assetPath:'./assets/enhanced/lumine/'}),
  aether:Object.freeze({id:'aether',label:'空 · 模型适配',characterId:0,assetPath:'./assets/enhanced/aether/'}),
  furina:Object.freeze({id:'furina',label:'芙宁娜 · 模型适配',characterId:0,assetPath:'./assets/enhanced/furina/'}),
  keqing:Object.freeze({id:'keqing',label:'刻晴 · 模型适配',characterId:0,assetPath:'./assets/enhanced/keqing/'}),
  ningguang:Object.freeze({id:'ningguang',label:'凝光 · 纱中幽兰',characterId:0,assetPath:'./assets/enhanced/ningguang/'}),
  'lengyan-new':Object.freeze({id:'lengyan-new',label:'冷燕-NEW',characterId:0,assetPath:'./assets/enhanced/lengyan-new/',assetRevision:'lengyan-new-0488e9ff4af3',fitRevision:'9e808d9c9d6e'}),
  'xinghun-new':Object.freeze({id:'xinghun-new',label:'孟星魂-NEW',characterId:0,assetPath:'./assets/enhanced/xinghun-new/',assetRevision:'xinghun-new-744ca6d885a6',fitRevision:'469861c7027e'}),
  wukong:Object.freeze({id:'wukong',label:'悟空-新',characterId:0,assetPath:'./assets/enhanced/wukong/',assetRevision:'wukong-6544e036f213',fitRevision:'ccdb7700047f'})
});
export const NATIVE_CHARACTERS=Object.freeze([{"id":0,"name":"孟星魂","portrait":null,"replacement":"xinghun-new"},{"id":1,"name":"冷燕","portrait":null,"replacement":"lengyan-new"},{"id":2,"name":"铁胡子","portrait":"./assets/original/characters/portraits/p2.jpg"},{"id":3,"name":"夜猫子","portrait":"./assets/original/characters/portraits/p3.jpg"},{"id":4,"name":"破空","portrait":"./assets/original/characters/portraits/p4.jpg"},{"id":5,"name":"冯浩","portrait":"./assets/original/characters/portraits/p5.jpg"},{"id":6,"name":"孙剑","portrait":"./assets/original/characters/portraits/p6.jpg"},{"id":7,"name":"萧安","portrait":"./assets/original/characters/portraits/p7.jpg"},{"id":8,"name":"子与","portrait":"./assets/original/characters/portraits/p8.jpg"},{"id":9,"name":"王强","portrait":"./assets/original/characters/portraits/p9.jpg"},{"id":10,"name":"无名","portrait":"./assets/original/characters/portraits/p10.jpg"},{"id":11,"name":"叶翔","portrait":"./assets/original/characters/portraits/p11.jpg"},{"id":12,"name":"小何","portrait":"./assets/original/characters/portraits/p12.jpg"},{"id":13,"name":"凤凰","portrait":"./assets/original/characters/portraits/p13.jpg"},{"id":14,"name":"石群","portrait":"./assets/original/characters/portraits/p14.jpg"},{"id":15,"name":"屠城","portrait":"./assets/original/characters/portraits/p15.jpg"},{"id":16,"name":"范璇","portrait":"./assets/original/characters/portraits/p16.jpg"},{"id":17,"name":"高寄萍","portrait":"./assets/original/characters/portraits/p17.jpg"},{"id":18,"name":"孙玉伯","portrait":"./assets/original/characters/portraits/p18.jpg"},{"id":19,"name":"律香川","portrait":"./assets/original/characters/portraits/p19.jpg"},{"id":20,"name":"天纱侍女","portrait":null,"sourceModelId":46}]);

// Keep the PST model numbers stable. Both replacements were bound to p0.
export const SELECTABLE_ORIGINALS = Object.freeze(NATIVE_CHARACTERS.filter(actor => !actor.replacement));

// Enhanced appearances share p0, including Leng Yan. Use the displayed
// appearance first; only original meshes use the native roster number.
const femaleOriginals = new Set([1, 13, 17, 20]); // 冷燕、凤凰、高寄萍、天纱侍女
const femaleAppearances = new Set([
  'liuruyan', 'liumu', 'liuxingling', 'liuxi-one', 'liuchao-new',
  'hutao', 'doujie-new', 'doubao', 'ganyu', 'yaemiko', 'shogun', 'lumine',
  'furina', 'keqing', 'ningguang', 'lengyan-new'
]);
export function isFemaleCharacter(character, appearance = 'original') {
  return appearance === 'original'
    ? femaleOriginals.has(character)
    : femaleAppearances.has(resolveCharacterAppearance(appearance));
}

// The new run and jump are authored for P0. Phoenix, Gao Jiping and the
// Tiansha maid retain their own motion sets regardless of the equipped weapon.
export function usesEnhancedLocomotion(character, appearance) {
  return character === 0 && isFemaleCharacter(character, appearance);
}

export function resolveCharacterModel(character, appearance = 'original') {
  const replacement = NATIVE_CHARACTERS[character]?.replacement;
  if (replacement && (appearance === 'original' || appearance === replacement)) return { character: NATIVE_APPEARANCES[replacement].characterId, characterAppearance: replacement };
  return { character, characterAppearance: resolveCharacterAppearance(appearance) };
}
