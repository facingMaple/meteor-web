// Shared shell, workshop and project notice.
export const strings={
 '流星续剑录·江湖遗梦 2027':'流星续剑录·江湖遗梦 2027',
 '流星续剑录·江湖遗梦 2027首页':'流星续剑录·江湖遗梦 2027 home',
 '界面语言':'Language','游戏模式':'Game modes','江湖传言':'Community','免责声明':'Disclaimer',
 '武学指南':'Combat Guide','更多':'More','江湖图鉴':'Landscapes','人物工坊 ↗':'Workshop ↗','项目源码 ↗':'Source Code ↗','码云镜像 ↗':'Gitee Mirror ↗',
 '流星典藏 · 资源鸣谢':'Archive & Credits','江湖留言':'Guestbook','桌面版下载':'Desktop Download','管理员回复':'Moderator reply',
 '当前战场':'Selected arena','江湖巡游':'Scenic tour','切换人物、兵器与外观':'Change fighter, weapon and appearance',
 '人物工坊 · 外观对照':'Workshop · Appearance Comparison',
 '外观对照':'Appearance comparison','人物工坊':'Workshop','返回游戏':'Back to game',
 '精选人物三维对照':'3D fighter comparison','精选人物共用视角、灯光和动作进度。':'Both fighters share a camera, lighting and animation timeline.',
 '使用此外观进入游戏':'Use this appearance','使用此外观进入游戏 ↗':'Use this appearance ↗',
 '人物三维模型对照。拖动同步旋转，滚轮缩放；方向键微调视角，空格暂停或播放。':'Compare models. Drag to rotate, scroll to zoom, use the arrow keys to adjust the camera and Space to play or pause.',
 '正在准备人物对照':'Preparing comparison','读取模型、原版骨骼与人物材质…':'Loading models, skeletons and materials…',
 '拖动同步旋转 · 滚轮缩放':'Drag to rotate both · Scroll to zoom','相同动作 · 相同帧':'Same motion and frame',
 '人物资源载入中':'Loading fighter…','共同对照控制':'Shared controls','右侧外观':'Right model','动作':'Motion',
 '站姿':'Idle','跑步':'Run','出招':'Attack','跳跃':'Jump','防御':'Guard','取景':'View','全身':'Full body','脸部':'Face',
 '复位视角':'Reset camera','原模型姿态':'Rest pose','返回动作预览':'Back to animation',
 '头发物理：开':'Hair physics on','头发物理：关':'Hair physics off','头发物理：暂停':'Hair physics paused',
 '播放动作':'Play','暂停动作':'Pause','动作进度':'Timeline','两侧共同动作进度':'Shared animation progress',
 '保留原版骨架与武器挂点':'Original skeleton and weapon sockets','相同灯光与曝光':'Matched lighting and exposure','可编辑 Blender 源文件':'Editable Blender files',
 '查看精选人物在原版动作中的外观。':'Preview featured models in the original animations.',
 '模型不完整，暂不可启用':'Model incomplete','当前模型尚不完整，仅供工坊预览。':'This model is incomplete and available only for preview.',
 '人物工坊暂未准备好':'Workshop unavailable','。已恢复此前外观，可稍后重试。':'. Previous appearance restored. Please try again later.',
 '免责声明 · 流星续剑录·江湖遗梦 2027':'Disclaimer · 流星续剑录·江湖遗梦 2027',
 '← 返回游戏首页':'← Back to home','返回游戏首页':'Back to home','项目说明':'Project information',
 '本网站是个人维护的非商业学习项目，非官方项目，不代表或隶属于《流星蝴蝶剑.net》权利方。':'This unofficial, noncommercial learning project is maintained independently. It does not represent and is not affiliated with the rights holders of Meteor Butterfly Sword.net.',
 '项目性质':'About this project',
 '本网站是个人维护的非官方实验项目，用于自用及学习人工智能辅助编程、网页开发和部署技术，不代表或隶属于《流星蝴蝶剑.net》权利方。':'This independent, unofficial experiment is for personal use and for learning AI-assisted programming, web development and deployment. It does not represent and is not affiliated with the rights holders of Meteor Butterfly Sword.net.',
 '内容与素材权利':'Content and asset rights',
 '项目代码公开不意味着原版地图、人物、动作、音乐、音效或第三方模型、贴图等素材获得开放授权。相关内容的权利及使用范围以各自权利人和原授权为准，本站不主张拥有这些素材的权利。':'Publishing the source code does not grant an open license to the original maps, characters, animations, music, sound effects, third-party models, textures or other assets. Their respective owners and original licenses determine permitted uses. This site claims no rights to those assets.',
 '实验性质与联系':'Limitations and contact',
 '网站功能属于技术实验，可能与原作存在差异。如权利人认为内容侵害合法权益，可通过':'Features are experimental and may differ from the original. Rights holders who believe their rights have been infringed can contact the maintainer via',
 '项目主页':'GitHub','、':' or ','码云主页':'Gitee','或邮箱':'or by email at',
 '联系维护者并说明具体内容与权属，维护者将核查处理。':'and identify the content and the rights they hold. The maintainer will review the report and take appropriate action.',
 '个人非商业学习项目 · 非官方':'Independent noncommercial learning project · Unofficial',
 '同伴':'Ally','剧情':'Story','对手':'Rival','人物外观对照':'Appearance comparison'
};
export function dynamic(text,t){
  // Keep the game name intact when a workshop title includes a localized fighter.
  const suffix=' · 流星续剑录·江湖遗梦 2027';
  if(text.endsWith(suffix))return t(text.slice(0,-suffix.length))+suffix;
  let m;
  if((m=/^同步：(.+) · (\d+%)$/.exec(text)))return t(m[1])+' · '+m[2];
  if((m=/^([\d,]+) 三角面$/.exec(text)))return m[1]+' triangles';
  if((m=/^左侧为(.+)，右侧为(.+)。两侧共用视角、灯光和动作进度。$/.exec(text)))return t(m[1])+' on the left, '+t(m[2])+' on the right. Both share a camera, lighting and animation timeline.';
  if((m=/^展示(.+)背景$/.exec(text)))return 'Show '+t(m[1]);
}
