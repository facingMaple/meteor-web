export const DEFAULT_CHARACTER_APPEARANCE = 'liuxi-one';
export const resolveCharacterAppearance = id => id === 'doujie-clipping' ? 'doubao' : id;
// 新外观在对应条目选一个 movementStyle。共用模型编号不代表共用身法。
export const MOVEMENT_STYLES = Object.freeze({
  light:'轻灵', grace:'飘逸', swift:'迅捷', strong:'刚劲', classic:'经典'
});
export const NATIVE_APPEARANCES=Object.freeze({
  liuruyan:Object.freeze({id:'liuruyan',label:'琉如烟-NEW',characterId:0,movementStyle:'grace',assetPath:'./assets/enhanced/liuruyan/',assetRevision:'liuruyan-d39795b9a8c7',fitRevision:'ba38a1dcaa20'}),
  liumu:Object.freeze({id:'liumu',label:'琉暮-NEW',characterId:0,movementStyle:'light',assetPath:'./assets/enhanced/liumu/',assetRevision:'liumu-dbabb2a92dd0',fitRevision:'a1111def5f11'}),
  liuxingling:Object.freeze({id:'liuxingling',label:'琉星苓-NEW',characterId:0,movementStyle:'grace',assetPath:'./assets/enhanced/liuxingling/',assetRevision:'liuxingling-23126b5af095',fitRevision:'eab80f7230eb'}),
  liutaojian:Object.freeze({id:'liutaojian',label:'琉桃笺',characterId:0,movementStyle:'grace',assetPath:'./assets/enhanced/liutaojian/',assetRevision:'liutaojian-aa6145f07d3a'}),
  'liuxi-one':Object.freeze({id:'liuxi-one',label:'琉汐-NEW',characterId:0,movementStyle:'light',assetPath:'./assets/enhanced/liuxi-one/',assetRevision:'liuxi-one-70b59de83e1c',fitRevision:'e9ba8b55f27b'}),
  'liuchao-new':Object.freeze({id:'liuchao-new',label:'琉潮-新',characterId:0,movementStyle:'light',assetPath:'./assets/enhanced/liuchao-new/',assetRevision:'liuchao-new-v1'}),
  original:Object.freeze({id:'original',label:'原版人物',characterId:null}),
  hutao:Object.freeze({id:'hutao',label:'YS-胡桃 · 模型适配',characterId:0,movementStyle:'swift',assetPath:'./assets/enhanced/hutao/'}),
  'doujie-new':Object.freeze({id:'doujie-new',label:'豆姐-NEW',characterId:0,movementStyle:'light',assetPath:'./assets/enhanced/doujie-new/',assetRevision:'doujie-new-4f835c3dfc3e',fitRevision:'8b14320bc2fa'}),
  doubao:Object.freeze({id:'doubao',label:'豆包',characterId:0,movementStyle:'light',assetPath:'./assets/enhanced/doubao/',assetRevision:'doubao-ee2d365fdb30'}),
  ganyu:Object.freeze({id:'ganyu',label:'甘雨 · 模型适配',characterId:0,movementStyle:'grace',assetPath:'./assets/enhanced/ganyu/'}),
  yaemiko:Object.freeze({id:'yaemiko',label:'八重神子 · 模型适配',characterId:0,movementStyle:'grace',assetPath:'./assets/enhanced/yaemiko/'}),
  shogun:Object.freeze({id:'shogun',label:'雷电将军 · 模型适配',characterId:0,movementStyle:'strong',assetPath:'./assets/enhanced/shogun/'}),
  lumine:Object.freeze({id:'lumine',label:'荧 · 模型适配',characterId:0,movementStyle:'light',assetPath:'./assets/enhanced/lumine/'}),
  aether:Object.freeze({id:'aether',label:'空 · 模型适配',characterId:0,movementStyle:'swift',assetPath:'./assets/enhanced/aether/'}),
  furina:Object.freeze({id:'furina',label:'芙宁娜 · 模型适配',characterId:0,movementStyle:'grace',assetPath:'./assets/enhanced/furina/'}),
  keqing:Object.freeze({id:'keqing',label:'刻晴 · 模型适配',characterId:0,movementStyle:'swift',assetPath:'./assets/enhanced/keqing/'}),
  ningguang:Object.freeze({id:'ningguang',label:'凝光 · 纱中幽兰',characterId:0,movementStyle:'grace',assetPath:'./assets/enhanced/ningguang/'}),
  'lengyan-new':Object.freeze({id:'lengyan-new',label:'冷燕-NEW',characterId:0,movementStyle:'light',assetPath:'./assets/enhanced/lengyan-new/',assetRevision:'lengyan-new-5f8713067dbb',fitRevision:'9e808d9c9d6e'}),
  'xinghun-new':Object.freeze({id:'xinghun-new',label:'孟星魂-NEW',characterId:0,movementStyle:'strong',assetPath:'./assets/enhanced/xinghun-new/',assetRevision:'xinghun-new-36f1c86bcb5a',fitRevision:'469861c7027e'}),
  wukong:Object.freeze({id:'wukong',label:'悟空',characterId:0,movementStyle:'strong',assetPath:'./assets/enhanced/wukong/',assetRevision:'wukong-5d7ce89dfbe1'})
});
export const NATIVE_CHARACTERS=Object.freeze([{"id":0,"name":"孟星魂","portrait":null,"replacement":"xinghun-new"},{"id":1,"name":"冷燕","portrait":null,"replacement":"lengyan-new"},{"id":2,"name":"铁胡子","portrait":"./assets/original/characters/portraits/p2.jpg"},{"id":3,"name":"破空","portrait":"./assets/original/characters/portraits/p3.jpg"},{"id":4,"name":"夜猫子","portrait":"./assets/original/characters/portraits/p4.jpg"},{"id":5,"name":"冯浩","portrait":"./assets/original/characters/portraits/p5.jpg"},{"id":6,"name":"孙剑","portrait":"./assets/original/characters/portraits/p6.jpg"},{"id":7,"name":"萧安","portrait":"./assets/original/characters/portraits/p7.jpg"},{"id":8,"name":"子与","portrait":"./assets/original/characters/portraits/p8.jpg"},{"id":9,"name":"王强","portrait":"./assets/original/characters/portraits/p9.jpg"},{"id":10,"name":"无名","portrait":"./assets/original/characters/portraits/p10.jpg"},{"id":11,"name":"叶翔","portrait":"./assets/original/characters/portraits/p11.jpg"},{"id":12,"name":"小何","portrait":"./assets/original/characters/portraits/p12.jpg"},{"id":13,"name":"凤凰","portrait":"./assets/original/characters/portraits/p13.jpg"},{"id":14,"name":"石群","portrait":"./assets/original/characters/portraits/p14.jpg"},{"id":15,"name":"屠城","portrait":"./assets/original/characters/portraits/p15.jpg"},{"id":16,"name":"范璇","portrait":"./assets/original/characters/portraits/p16.jpg"},{"id":17,"name":"高寄萍","portrait":"./assets/original/characters/portraits/p17.jpg"},{"id":18,"name":"孙玉伯","portrait":"./assets/original/characters/portraits/p18.jpg"},{"id":19,"name":"律香川","portrait":"./assets/original/characters/portraits/p19.jpg"},{"id":20,"name":"天纱侍女","portrait":null,"sourceModelId":46}]);

// Keep the PST model numbers stable. Both replacements were bound to p0.
export const SELECTABLE_ORIGINALS = Object.freeze(NATIVE_CHARACTERS.filter(actor => !actor.replacement));

export function resolveCharacterModel(character, appearance = 'original') {
  const replacement = NATIVE_CHARACTERS[character]?.replacement;
  if (replacement && (appearance === 'original' || appearance === replacement)) return { character: NATIVE_APPEARANCES[replacement].characterId, characterAppearance: replacement };
  return { character, characterAppearance: resolveCharacterAppearance(appearance) };
}

// Keep the original roster identical to the imported data. Replacements and
// costumes carry their own preset even when they share the same native rig.
const originalStyles = Object.freeze({
  2:'strong', 3:'swift', 4:'swift', 5:'classic', 6:'strong', 7:'classic', 8:'swift',
  9:'strong', 10:'classic', 11:'swift', 12:'swift', 13:'light', 14:'strong',
  15:'strong', 16:'classic', 17:'grace', 18:'classic', 19:'swift', 20:'grace'
});

export function characterMovementStyle(character, appearance='original') {
  const model = resolveCharacterModel(character,appearance);
  return model.characterAppearance==='original' ? originalStyles[model.character]
    : NATIVE_APPEARANCES[model.characterAppearance]?.movementStyle;
}
