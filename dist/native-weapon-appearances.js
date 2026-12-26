// Appearance-only variants use separate model IDs from the equipped weapon record.
export const DEFAULT_NATIVE_WEAPON_APPEARANCES = Object.freeze({
  sword: 'original', blade: 'original', spear: 'original', dagger: 'original',
  dart: 'original', dual: 'original', 'dual-sword': 'original', taidao:'original', 'snow-cloud':'original', 'feng-an':'original', hammer: 'original', musket: 'original',
  wheel: 'original', qiankun: 'original', knuckle: 'original', ninja: 'original'
});

const entries = {
  sword: [
    { id: 'original', name: '原版长剑', glyph: '剑', detail: '霜魄 · 寒气流转 · 冰晶拖尾', animated: true },
    { id: 'butterfly-fbx-sword', name: '蝴蝶剑', glyph: '蝶', detail: '蓝紫流光 · 动态飞蝶', animated: true, modelIds: ['collection-butterfly-sword'] },
    // 流星系独立的燃焰与流星，不挂蝶群。
    { id: 'meteor-jinyao-sword', name: '流星剑-烬曜', glyph: '烬', detail: '金橙燃焰 · 成组流星 · 剑穗', animated: true, modelIds: ['collection-meteor-jinyao-sword'] },
    // 绯曦使用绯红燃焰与流星；两种配色各自使用独立材质。
    { id: 'meteor-feixi-sword', name: '流星剑-绯曦', glyph: '绯', detail: '绯红燃焰 · 成组流星 · 剑穗', animated: true, modelIds: ['collection-meteor-feixi-sword'] },
    { id: 'fairy-wand', name: '仙女棒', glyph: '星', detail: '原版圣诞外观 · 璀璨长剑', festive: true, modelIds: ['w0_4'] },
  ],
  blade: [
    { id: 'original', name: '原版大刀', glyph: '刀', detail: '霜魄 · 寒气流转 · 冰晶拖尾', animated: true },
    { id: 'butterfly-fbx-blade', name: '蝴蝶巨剑', glyph: '蝶', detail: '蓝紫流光 · 动态飞蝶', animated: true, modelIds: ['collection-butterfly-blade'] },
    { id: 'butterfly-fbx-liuli-blade', name: '碎光琉璃蝶巨剑', glyph: '璃', detail: '游鱼逐浪 · 琉璃水光 · 振翅蝶影', animated: true, modelIds: ['collection-butterfly-liuli-blade'] },
    { id: 'back-scratcher', name: '抓扒子', glyph: '扒', detail: '原版圣诞外观 · 趣味大刀', festive: true, modelIds: ['w5_4'] }
  ],
  spear: [
    { id: 'original', name: '原版长枪', glyph: '枪', detail: '霜魄 · 寒气流转 · 冰晶拖尾', animated: true },
    { id: 'butterfly-fbx-spear', name: '蝴蝶枪', glyph: '蝶', detail: '蓝紫流光 · 动态飞蝶', animated: true, modelIds: ['collection-butterfly-spear'] },
    { id: 'butterfly-fbx-liuli-spear', name: '碎光琉璃蝶枪', glyph: '璃', detail: '游鱼逐浪 · 琉璃水光 · 振翅蝶影', animated: true, modelIds: ['collection-butterfly-liuli-spear'] },
    { id: 'butterfly-fbx-staff', name: '蝴蝶棍', glyph: '棍', detail: '金箍缠纹 · 动态飞蝶', animated: true, modelIds: ['collection-butterfly-staff'] },
    { id: 'phoenix', name: '霜翎凤鸣枪', glyph: '凤', detail: '冰蓝双尖 · 银金凤翼' },
    { id: 'snow-shovel', name: '雪地铲', glyph: '铲', detail: '原版圣诞外观 · 雪地长兵', festive: true, modelIds: ['w7_4'] },
  ],
  dagger: [
    { id: 'original', name: '原版匕首', glyph: '匕', detail: '霜魄 · 寒气流转 · 冰晶拖尾', animated: true },
    { id: 'butterfly-fbx-dagger', name: '蝴蝶匕首', glyph: '蝶', detail: '蓝紫流光 · 动态飞蝶', animated: true, modelIds: ['collection-butterfly-dagger'] },
    { id: 'butterfly-fbx-liuli-dagger', name: '碎光琉璃匕首-孤舟映月', glyph: '璃', detail: '游鱼逐浪 · 琉璃水光 · 振翅蝶影', animated: true, modelIds: ['collection-butterfly-liuli-dagger'] },
    { id: 'candy-cane', name: '拐杖糖', glyph: '糖', detail: '原版圣诞外观 · 糖果匕首', festive: true, modelIds: ['w1_4'] },
  ],
  dart: [
    { id: 'original', name: '原版飞镖', glyph: '镖', detail: '霜魄 · 寒气流转 · 冰晶拖尾', animated: true },
    { id: 'snowball', name: '雪球', glyph: '雪', detail: '原版圣诞外观 · 银白飞镖', festive: true, modelIds: ['w3_4'] },
    { id: 'bell', name: '铃铛', glyph: '铃', detail: '原版圣诞外观 · 清脆飞镖', festive: true, modelIds: ['w3_5'] },
    // 镖是单件：投掷时投出的那枚也是同一个模型克隆，蝶形刃面随飞行自转。
    { id: 'butterfly-fbx-dart', name: '蝴蝶镖', glyph: '蝶', detail: '蝶翼镖身 · 旋舞带光 · 动态飞蝶', animated: true, modelIds: ['collection-butterfly-dart'] }
  ],
  dual: [
    { id: 'original', name: '原版双刺', glyph: '刺', detail: '霜魄 · 寒气流转 · 冰晶拖尾', animated: true },
    // 双手各一把：id 以 l 结尾的挂左手，其余挂右手（engine 按字符判断）。
    { id: 'butterfly-fbx-dual', name: '蝴蝶双刺', glyph: '蝶', detail: '蓝紫流光 · 动态飞蝶', animated: true, modelIds: ['collection-butterfly-dual-r', 'collection-butterfly-dual-l'] },
    { id: 'butterfly-fbx-liuli-dual', name: '碎光琉璃双刺·鲲游碎月', glyph: '璃', detail: '游鱼逐浪 · 琉璃水光 · 振翅蝶影', animated: true, modelIds: ['collection-butterfly-liuli-dual-r', 'collection-butterfly-liuli-dual-l'] },
    { id: 'star', name: '星星', glyph: '星', detail: '原版圣诞外观 · 双手星刃', festive: true, modelIds: ['w8_4r', 'w8_4l'] },
  ],
  'dual-sword': [
    { id: 'original', name: '宿仇双剑', glyph: '双', detail: '原始双剑模型 · 专属动作与连段' },
    // 双手各一把：id 以 l 结尾的挂左手（engine 按字符判断）。动作与连段仍是宿仇双剑的。
    { id: 'butterfly-fbx-dual-sword', name: '蝴蝶双剑', glyph: '蝶', detail: '银蓝蝶翼护手 · 动态飞蝶', animated: true, modelIds: ['collection-butterfly-dual-sword-r', 'collection-butterfly-dual-sword-l'] },
    { id: 'butterfly-fbx-liuli-dual-sword', name: '碎光琉璃双剑 · 星河鹊桥', glyph: '璃', detail: '游鱼逐浪 · 琉璃水光 · 振翅蝶影', animated: true, modelIds: ['collection-butterfly-liuli-dual-sword-r', 'collection-butterfly-liuli-dual-sword-l'] }
  ],
  hammer: [
    { id: 'original', name: '原版重锤', glyph: '锤', detail: '霜魄 · 寒气流转 · 冰晶拖尾', animated: true },
    { id: 'butterfly-fbx-hammer', name: '蝴蝶大锤', glyph: '蝶', detail: '蓝紫流光 · 动态飞蝶', animated: true, modelIds: ['collection-butterfly-hammer'] },
    { id: 'butterfly-fbx-liuli-hammer', name: '碎光琉璃重锤·天青听雨', glyph: '璃', detail: '游鱼逐浪 · 琉璃水光 · 振翅蝶影', animated: true, modelIds: ['collection-butterfly-liuli-hammer'] },
    { id: 'lollipop', name: '棒棒糖', glyph: '糖', detail: '原版圣诞外观 · 糖果重锤', festive: true, modelIds: ['w4_4'] }
  ],
  musket: [
    { id: 'original', name: '原版火铳', glyph: '铳', detail: '霜魄 · 寒气流转 · 冰晶拖尾', animated: true },
    { id: 'firecracker', name: '拉炮', glyph: '炮', detail: '原版圣诞外观 · 喜庆火铳', festive: true, modelIds: ['w2_4'] }
  ],
  wheel: [
    { id: 'original', name: '原版飞轮', glyph: '轮', detail: '霜魄 · 寒气流转 · 冰晶拖尾', animated: true },
    // 模型名末尾的 l 会被识别成左手，飞轮显式标记右手。
    { id: 'butterfly-fbx-wheel', name: '蝴蝶飞轮', glyph: '蝶', detail: '蝶翼回旋 · 蓝紫光尾 · 动态飞蝶', animated: true, modelIds: ['collection-butterfly-wheel-r'] },
    { id: 'saucer', name: '飞碟', glyph: '碟', detail: '原版圣诞外观 · 回旋飞碟', festive: true, modelIds: ['w6_4'] }
  ],
  qiankun: [
    { id: 'original', name: '原版乾坤刀', glyph: '乾', detail: '霜魄 · 寒气流转 · 冰晶拖尾', animated: true },
    // 乾坤刀是刀＋鞘两件：id 以 r / l 结尾，engine 按字符决定挂哪只手，
    // 收放鞘时再由 bindQiankunGrip 把握把坐标按原 DES 挂点对到鞘口。
    { id: 'butterfly-fbx-qiankun', name: '蝴蝶乾坤刀', glyph: '蝶', detail: '蝶翼护手 · 刀鞘通电 · 动态飞蝶', animated: true, modelIds: ['collection-butterfly-qiankun-r', 'collection-butterfly-qiankun-l'] },
    { id: 'butterfly-fbx-liuli-qiankun', name: '碎光琉璃蝶乾坤刀', glyph: '璃', detail: '游鱼逐浪 · 琉璃水光 · 振翅蝶影', animated: true, modelIds: ['collection-butterfly-liuli-qiankun-r', 'collection-butterfly-liuli-qiankun-l'] },
  ],
  knuckle: [
    { id: 'original', name: '原版指虎', glyph: '虎', detail: '霜魄 · 寒气流转 · 冰晶拖尾', animated: true },
    // 双手各一只：id 以 l 结尾的挂左手（engine 按字符判断），
    // 源件就是左右两片镜像的蝶翼铁爪，不用运行时再镜像。
    { id: 'butterfly-fbx-knuckle', name: '蝴蝶指虎', glyph: '蝶', detail: '蝶翼铁爪 · 三刃带光 · 动态飞蝶', animated: true, modelIds: ['collection-butterfly-knuckle-r', 'collection-butterfly-knuckle-l'] },
    { id: 'butterfly-fbx-liuli-knuckle', name: '碎光琉璃指虎-千峰惊雷', glyph: '璃', detail: '游鱼逐浪 · 琉璃水光 · 振翅蝶影', animated: true, modelIds: ['collection-butterfly-liuli-knuckle-r', 'collection-butterfly-liuli-knuckle-l'] }
  ],
  taidao: [
    { id: 'original', name: '武雄太刀', glyph: '太', detail: '宿仇原模型 · 专属刀法' },
    { id: 'butterfly-fbx-taidao', name: '蝴蝶妖刀', glyph: '蝶', detail: '弧刃流光 · 动态飞蝶', animated: true, modelIds: ['collection-butterfly-taidao'] }
  ],
  'snow-cloud':[{id:'original',name:'锦衣卫雪云刀',glyph:'雪',detail:'宿仇原模型 · 专属三式'}],
  'feng-an':[{id:'original',name:'凤黯流手里剑',glyph:'凤',detail:'宿仇原模型 · 拳脚与兵器混合'}],
  ninja: [
    { id: 'original', name: '原版忍刀', glyph: '忍', detail: '霜魄 · 寒气流转 · 冰晶拖尾', animated: true },
    { id: 'butterfly-fbx-ninja', name: '蝴蝶妖刀', glyph: '蝶', detail: '弧刃流光 · 动态飞蝶', animated: true, modelIds: ['collection-butterfly-ninja'] }
  ]
};

export const NATIVE_WEAPON_APPEARANCES = Object.freeze(Object.fromEntries(
  Object.entries(entries).map(([weapon, options]) => {
    const appearances = options;
    return [weapon, Object.freeze(appearances.map(option => Object.freeze(option)))];
  })
));

export function nativeWeaponAppearance(weapon, id) {
  return NATIVE_WEAPON_APPEARANCES[weapon]?.find(option => option.id === id) || null;
}

export function nativeWeaponAppearanceName(weapon, id) {
  return nativeWeaponAppearance(weapon, id)?.name || NATIVE_WEAPON_APPEARANCES[weapon]?.[0]?.name || '原版外观';
}

export function normalizeNativeWeaponAppearances(value, legacy = {}) {
  const normalized = { ...DEFAULT_NATIVE_WEAPON_APPEARANCES };
  for (const [weapon, options] of Object.entries(NATIVE_WEAPON_APPEARANCES)) {
    const selected = value?.[weapon] ?? (weapon === 'sword' ? legacy.sword : weapon === 'spear' ? legacy.spear : null);
    if (options.some(option => option.id === selected)) normalized[weapon] = selected;
  }
  return normalized;
}
