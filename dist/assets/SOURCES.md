# 素材与格式来源

更新：2026-10-23。当前构建优先读取用户提供的本地《流星蝴蝶剑.net》客户端 `lxhdj_`。源目录只读，没有执行客户端。

## 当前运行素材

原游戏：昱泉国际 / Interserv，《流星蝴蝶剑.net》。模型、地图、人物、动作、脚本、图像和声音的权利归各自原权利人。

- `original/manifest.json`：地图 GMB / DES / COB、地图脚本、Level / PScriptLib、UI、音频、EF 定义和贴图；3,036 个主清单条目。
- `original/characters/manifest.json`：20 套人物 SKC / BNC / AMB / POS、原人物传记图和贴图、Common 原动作。
- `original/characters/meteor-res-data.json`：完整 Meteor.res，保留偏移、物品、动作和数值字段。
- `original/weapon-models/manifest.json`：59 个物品、71 个模型，含原型号与左右手变体；w6_5 源文件缺失。
- `original/scene-models/manifest.json`：114 种模型记录均有原文件（双刺前缀别名解析为实际 r/l 型号）；3 张缺失贴图显式记录。
- `native/combat/`：原 POS / ACT 文件和动作证据。

清单保留原文件路径、尺寸与 SHA-256。BMP / TGA 转为浏览器 PNG 时保留原文件和转换记录。提供的目录包含松散文件与 PAK，优先级及差异见提取报告；没有声称它等同于认证的纯净官方发行版。

## 格式与动作交叉核对

- [流星资源网](https://www.lxres.com/)，原资源缺失时的补充来源。
- [GMC 地图结构](https://www.lxres.com/LiuXingBiJi/1566.html)，漠之北。
- [DES 地图结构](https://www.lxres.com/LiuXingBiJi/1569.html)。
- [兵器招式表](https://www.lxres.com/LiuXingBiJi/1559.html)。
- [Pose 动作资料](https://www.lxres.com/LiuXingBiJi/1758.html)。
- [AMB 格式读取器](https://github.com/IceRiverr/Meteor/blob/master/Tools/AmbToTxt/compile_amb.cpp)：仅核对固定宽度 dummy 父骨骼字段，没有复制实现代码。该仓库许可未确认，使用自行编写的解析器。

格式资料与 EXE 证据分别记录。攻击帧、骨骼、位移、ACT 连接读取本地原文件；气血、伤害和基础怒气增量由本地 EXE 反编译核实。完整输入识别、AI、物理和网络协议仍待还原。

## 研究阶段素材

最初研究下载过唐家笑三少的「超清官方原味四方阵」与太阳依然和谐的「好贱」社区剑模型。改用本地原版后，当前引擎不再使用这两套资源；研究记录保留在本地 `assets/source/`，无需发布。

## 运行库

[Three.js r170](https://github.com/mrdoob/three.js/tree/r170)，MIT 许可。许可文件：`../vendor/LICENSE-three.txt`。


## 本地人物工坊（2026-10-28）

- `enhanced/hutao/`：用户提供的完整「胡桃喵1.0.pmx」转换，源目录标注摸鱼大水怪，PMX内嵌说明署名模型提供 miHoYo、模型改造观海。保留完整模型造型，本地适配《流星》骨架。来源与完整说明见本地 `work/hutao-pmx-quality/source-audit.json`。
- 先前 `HuTaoMod4K` GIMI包不包含脸部几何，且UV与此PMX不同；未与PMX拼接，不作为当前可玩角色素材。

胡桃模型内嵌说明要求非商业、不可二次配布。本次转换仅供用户本机使用，未上传或更新线上站点。原MMD物理、表情、sphere/toon着色与《流星》动作的材质及骨架适配有差异。


## 豆包（2026-12-06）

`enhanced/doubao/` 采用用户提供的项目自制豆姐 FBX 修复版。保留原脸型、头发、衣装和内嵌 4K 贴图及后脑局部补色；重新绑定蒙皮以改善腋下拉伸，将扫描粘连的裙摆与腿部分离、补齐隐藏腿部，并增加 12 个显示用裙摆骨骼及局部碰撞避让。原游戏 30 骨战斗逻辑和武器挂点保留。裙面重建为连续单层规则网格，保留蓝色腰扣；布料使用干净象牙色与几何褶皱，移除扫描粘连、破洞和重复内壁。裙摆跟随抬腿方向，显示骨骼对过深的收腿做限幅，改善跳跃顶穿与整片掀起；原战斗骨骼及跳跃轨迹保持不变。同步布料变形后的表面与阴影法线，以改善后侧黑斑。可编辑源文件为 `assets/source/doubao/豆包.blend`。旧组合版资源及「豆姐（穿模）」独立运行包已移出游戏，后者的保存选择迁移到当前豆包。

## 2026-11-06 关卡扩展复用

决死阵 sn09 与飞鹏堡 sn15 复用本地原地图 GMB/DES/WP、cmodel/FMC、Level/NPC PST、人物与兵器资源，没有下载或生成替代模型。脚本道具身份与数值来自已导出的 Meteor.res type2/id4、id14。两关配乐选用本地原 s1.mp3 / s2.mp3，具体曲目对应关系为 Web 选择，未声称由 EXE 恢复。

## 霜翎凤鸣枪外观（2026-11-06）

依据用户提供的双尖冰晶凤翼长枪概念图制作，运行模型为 `dist/phoenix-spear.js` 中的三维几何与程序纹理。图中背面、厚度、凤羽与挂饰连接按游戏模型需要推测；未直接使用画面背景或将概念图贴在平面上。外观沿用原版 W7_0 的握持方向与长度，原版模型继续承担攻击范围计算。参考图、几何导出、实际模型预览及 Blender 工程保存在 `work/phoenix-spear/`。


## 共用石灰岩贴图（2026-11-10）

`enhanced/maps/qiyun/limestone.webp` 最初为「栖云古庭」制作，由本项目通过内置 image_gen 生成，最终提示词保存在 `work/qiyun-courtyard/stone-texture-prompt.txt`。旧图的几何、专属素材与预览已移除。「四方阵-八卦」「一线天」「赤沙龙关」等战场仍使用这张石灰岩贴图，因此保留原文件与路径。


## 怒气技能视觉层（2026-11-06）

2026-11-10 修正：乾坤刀末击的SLASH01–06及SLASH_L01–06均沿用原EF键和`LIGHTa00.bmp`转换贴图，按可绘制节点末键延长视觉播放，防止POS动画先结束而漏掉刀光。普通挥砍和怒招拖尾读取原POS Drag时间窗/颜色/时长与原武器DES端点，使用Web柔边光带绘制。亮度、拖尾采样/渐隐、完成后的挂点快照属于显示适配；本轮未新增或替换原纹理，也未改变攻击碰撞、伤害和怒气规则。原粒子发射、DONUT及完整材质通道仍未完全恢复。

`original/rage-vfx/` 来自用户本地客户端的 PonEF V1.00 定义、`ETexture.pak` 和 `TexturePatch.pak`。`scripts/import-rage-vfx.py` 按当前可用怒气招式与自动衔接动作导出 54 组定义、236 个带贴图的形状节点、49 项贴图/序列引用；BMP/TGA 无损转 PNG，保留原尺寸与透明度。每个 EF 及纹理归档成员的 SHA-256 保存在清单中。武器特效挂点取原版 DES，与外观皮肤独立。

Web 视觉播放器读取原关键帧位置、旋转、缩放、透明度，使用基本形状表现蓄力光、旋风、光刃与冲击波。插值、形状网格构建、亮度上限与 IFL 30fps 播放是明确的 Web 适配；原版粒子发射、DONUT、完整材质通道语义及特效专属远程碰撞仍未完全恢复。不会将视觉形状直接作为攻击范围。恢复记录在 `work/rage-vfx/2026-11-06_逆向-怒气特效-report.md`。

## 武器外观合集（2026-11-19）


## 蝴蝶系 FBX 兵器皮肤（2026-12-01）

`weapon-skins/collection/butterfly/` 下除剑、枪外，还有用户提供的五件 FBX 自制兵器：`蝴蝶巨剑.fbx`（大刀）、`蝴蝶匕首.fbx`（匕首）、`蝴蝶双刺.fbx`（双刺，左右手各一把）、`蝴蝶大锤.fbx`（重锤），以及与剑、枪同源的贴图。生成方为用户的 Blender 模型，权利归用户；本仓库只做游戏内适配。

转换脚本 `scripts/blender/fbx_to_gmb.py`（Blender 无头）做四件事：烘焙 FBX 轴变换、焊点 + 塌陷减面、按 `(顶点, 法线, UV)` 去重、按 `GMDL V1.00` 写二进制；`--dissolve` 必须保持 0（有限溶解会跨 UV 接缝合并面，贴图退化成放射条纹），`--part`/`--center` 用于把成对兵器拆成单把并让握把回到原点。四张 PBR 贴图（色/法线/粗糙度/金属度）在清单 `pbr.metal` 里分别登记——早期版本拿粗糙度顶替金属度，整把刀会被当成金属、被环境光洗白。

导入后的面数、贴图与光效参数属于本仓库的 Web 适配，不是原模型数值；原模型的面数在清单 `sourceSha256` 对应的 FBX 里。双刺的左右手是源文件里两片独立的蝶翼（各自居中后分别挂 `d_wpnR` / `d_wpnL`），不是镜像复制出来的。

2026-12-03 追加「蝴蝶棍」（长枪外观）：源件 `金箍棒.fbx`（77.8 MB、482,100 顶点 / 964,226 三角面、1.1998 单位长、`material` 单网格、4K PBR 四张图、无骨骼）与前六件同源，`scale 45.81 / offset -22.96` 复现原版长枪 `w7_0` 的轮廓（装配后 z -22.96..32.00，对照原版 -23.44..32.80），塌陷减面到 36,000 面（2.25 MB）。它与蝴蝶枪共用 `butterfly/manifest.json`、`butterfly/` 目录与长枪的挂载分支；因为整根都是杆，光效的刃光段与杆身螺旋一起铺满全长，`wings` 推到模型之外把翼膜呼吸光关掉。

2026-12-03 追加「蝴蝶双剑」（宿仇双剑外观）：源件 `蝴蝶双剑.fbx`（132.8 MB、996,270 顶点 / 1,992,527 三角面）是单网格里**两把并排的独立长剑**（各 0.2313 宽 × 1.1428 长），用 `--part 0/1` 拆壳后分别塌陷到 42,000 面，右手 `-r` / 左手 `-l`，与双刺同样不是镜像复制。它与双刺的区别是**不能居中**：双刺是掌心一片对称蝶翼，长剑居中会把握把挪到刃中间，因此 `--center on` 后再用 `--offset 4.67`（`scale 9.6`）把握把推回挂点原点，装配后 z -0.82..10.16，对照原版 `w8_6r` 从手往前伸的 +10.02。四张 PBR 贴图与其它皮肤不共用，单独登记为 `collection-butterfly-dual-sword-*`。动作、连段、射程仍由宿仇流派包提供，这里只换网格。

### 《宿仇4》演武地图和曲库

「失落山谷」原先来自用户提供的《宿仇4》V4.38。重建后已移除 `original/maps/suchou-sn15/` 下的旧场景、道具和专属贴图，战场标识 `suchou-sn15` 由「悬泉书谷」沿用。

曲库保留此前导入的 13 个不同文件，来自原包 `Level/sn04_.pst` 和 `Level/sn15_.pst` 引用的音频。「悬泉书谷」与「赤沙龙关」的演武默认曲目分别为 music36 和 music32。

### 外传《蝶过春山》

第一关「听潮悬寺」由 `dist/tide-temple.js` 构建，第二关「赤沙龙关」由 `dist/red-gate.js` 构建。两处战场都使用新建的程序化场景和碰撞，沿用 `zhaoxuan`、`suchou-sn04` 两个存档标识。原照玄禅寺的几何、专属贴图与旧预览，以及原大漠寻宝的地图包和鸣沙古城的场景素材已移除。

第三关「千灯水坞」沿用 `qiyun` 存档标识。南北两埠、水车、桥闸、印坊和十二盏船灯由 `dist/lantern-wharf.js`、`dist/lantern-water.js`、`dist/lantern-houses.js` 和 `dist/lantern-mill.js` 从头构建。场景复用 `enhanced/maps/` 下的 `feipeng/moon.webp`、`bagua/slate.webp`、`gorge/schist.webp`、`snowcity/paper.webp` 及 `zhaoxuan/` 共用纹理。实机封面为 `menu/maps/qiyun.webp`，大厅缩略图为 `menu/thumbs/qiyun.webp`。

第四关「悬泉书谷」由 `dist/spring-valley.js`、`dist/spring-cliffs.js` 和 `dist/spring-library.js` 从头搭建峡谷、飞瀑和藏书楼。两岸由卷索机控制的双扇桥连接。选图封面 `menu/maps/suchou-sn15.webp` 已替换为新场景实机画面。

第五关「承天玉阙」使用新标识 `yunque`。布局借鉴「紫禁城」的中轴和宫阙，`dist/vermilion-court.js` 和 `dist/vermilion-halls.js` 重新构建午门、金水桥、鼓台和丹陛。实机封面为 `menu/maps/yunque.webp`。原「紫禁城」`sn38` 和正传「皇天城」`sn05` 均保留。

`dist/ferry-maps.js` 登记第四、五关的战场名称与封面，`dist/ferry-courts.js` 提供共用场景逻辑。两关使用项目内已有的共享贴图，包括 `enhanced/maps/gorge/` 的岩层、`zhaoxuan/` 的瓦木和 `karst/dragons.webp` 的双龙纹样。

`dist/side-stories.js` 与 `dist/ferry-story.js` 收录本项目自创的关卡剧情与对白。序章从原版结局黄蝶飞离铁索桥后续写，明照禅师救下孟星魂和冷燕。药农失踪、生死帖、药方灯和内库扣药案为自创后续，未更改正传剧情。

`dist/assets/enhanced/maps/zhaoxuan/` 保留其他战场共用的 13 张纹理。其中砖石、屋瓦、木构和植被等 12 张来自用户提供的《宿仇4》原包，莲纹石刻 `lotus.webp` 由项目使用内置 imagegen 创作。来源和哈希见同目录 `texture-sources.json`。

### 炎硫岛-新（sn14）

单机第一关和自由演武共用 sn14。原场景 GMB 与该图的 47 项专属贴图已移除。`original/maps/sn14/terrain.bin` 保存游戏坐标、碰撞面、落岩浆判定体和地形定位数据。关卡脚本、敌人、道具和路点继续使用项目内的数据。

`dist/sulfur-terrain.js` 重建岩岸和台地，`sulfur-seal.js` 绘制金乌纹，`sulfur-court.js`、`sulfur-vault.js` 和 `sulfur-magma.js` 分别生成镇火宫、锁剑台和动态熔岩。`sulfur-island.js` 负责场景装配与光照。复用项目内制作的 `enhanced/maps/sulfur/` 远景、熔岩和玄武岩贴图，以及其他重制关卡共用的石材、木纹和织物。选图界面和缩略图使用新版场景的游戏内渲染画面。

### 钟乳洞（sn01）

第二关和自由演武共用天枢水宫。洞壁、石幔、神鸟、吊桥、天井、星盘和浑天仪由 `karst*.js` 在加载时生成。龙纹使用 `enhanced/maps/karst/dragons.webp`，岩石、木材和植被材质由项目地图共用。

已移除旧场景 GMB、其压缩副本和最后四张专用贴图。`original/maps/sn01/terrain.bin` 只记录 29 个接触网格的位置、索引和分组，不提供场景外观。保留 81 个路点、出生点、剧情脚本和可破坏物数据。

演武对手从两座桥、祭坛及两侧下层通道的路点出场。任务中的三名守卫继续按关卡脚本出场。大厅和战场卡片使用游戏场景实拍的 `menu/maps/sn01.webp`。

### 一线天（sn03）

关卡沿用项目内的任务、机关时序、碰撞和路点。原场景 GMB 和旧贴图已移除。`original/maps/sn03/terrain.bin` 记录碰撞面、重建所需的定位点和分组。地表与关台使用地形和台阶的接触面重新生成，独立的崖峰、双关楼、悬寺、吊桥、松枫、瀑布与雾气由 `dist/gorge*.js` 绘制。水晶、兵器等互动拾取物仍使用项目共用的资源。

`dist/assets/enhanced/maps/gorge/` 内的 dawn、schist 和 shale 为本项目制作的天空、片岩与地表贴图。另复用项目中八卦台、栖云古庭、照玄禅寺与炽雪城的远景、石材、瓦木和织物。大厅与战场卡片共用游戏内场景渲染的 `dist/assets/menu/maps/sn03.webp`。

### 炽雪城（sn04）

单机第五关和自由演武共用 sn04。原场景 GMB 和 44 份专属视觉素材已移除。`original/maps/sn04/terrain.bin` 保存 85 个碰撞节点和 7 个地形定位节点，加载后只用于碰撞、表面重建和定位。攻城目标、路点、出生点、可破坏道具与物品掉落沿用项目里的关卡数据。

`dist/snow-fort.js`、`dist/snow-homes.js` 与 `dist/snow-plum.js` 生成双阙、角楼、长街商铺和雪梅。`dist/snow-city*.js` 负责路面、城墙、灯光、风雪和可交互的城门与摊位。雪山、铺地、窗纸与织物来自 `enhanced/maps/snowcity/`，瓦木和石材复用项目内照玄禅寺、栖云古庭与八卦台的材质。大厅、单机和演武共用新版场景渲染的 `menu/maps/sn04.webp`。

### 金华城（sn13）

单机第四关与自由演武共用新版金华城。原场景 GMB、51 份地图专属纹理文件和 4 张仅用于两段旧桥的贴图已移除。`original/maps/sn13/terrain.bin` 仅保存 212 个碰撞节点的位置、索引和分区标记。任务脚本、冷燕与捕头的胜负判定、出生点、路点、两段桥的独立受击轨道和物品数据继续由关卡系统读取。紫禁城取用独立的天空 PNG，来源记录中的旧路径仅用于追溯。

`dist/jinhua*.js` 构建双溪桥、婺江水道、城关、金華堂、八咏楼与商街。38 个树位来自树干的接触点，枝叶与风动共用 `dist/autumn-canopy.js`。石板街在高清档使用低分辨率的镜面相机采样，流畅档使用远景和灯光分布。瓦木、石料、树皮、绢纸取自项目内照玄禅寺、八卦台、栖云古庭和炽雪城的材质。

天空使用内置 imagegen 生成的原创全景图 `enhanced/maps/jinhua/sunset.webp`，画面为浙中雨后夕阳、金边云层和薄雾中的远山。战场、剧情与大厅共用游戏内渲染的 `menu/maps/sn13.webp`。

### 飞鹏堡（sn15）

单机第六关与自由演武共用月夜堡城。旧场景 GMB、两份压缩副本及 113 份专属素材已移除。`original/maps/sn15/terrain.bin` 保存 181 个接触网格的坐标、索引与分区，包含因重名漏掉的南门平台与外门。剧情使用原任务的 30 号路点，演武从校场 D_user03 开局。地道石阶、主殿、门楼、灯光与金鹏纹样由 `dist/feipeng*.js` 构建。桌椅、箱缸复用动作和碰撞，其他战场仍需的共享文件保留。

瓦木、砖石、绢纸与岩层取自项目内照玄禅寺、八卦台、炽雪城、栖云古庭及一线天。月夜群峰远景 `enhanced/maps/feipeng/moon.webp` 由内置 imagegen 原创生成。选图与轮播使用本关实时渲染的 `menu/maps/sn15.webp`。

### 皇天城（sn05）

单机第七关与自由演武共用新版皇天城。旧场景 GMB、压缩副本和 48 份专属纹理已移除。三扇槅扇保留门板接触面，两份独占旧贴图也已移除。`original/maps/sn05/terrain.bin` 保存 171 个碰撞网格和 37 个重建定位网格的位置、索引与分组。任务脚本、机关门和可破坏道具的动作轨道、147 个路点和 16 个出生点由原有关卡系统读取。

`dist/imperial*.js` 构建重檐宫阙、藻井、朱廊、御道、庭树和城外楼塔。瓦木、石料、树叶、窗纸与龙纹复用照玄禅寺、栖云古庭、八卦台、炽雪城与钟乳洞的项目材质。暮云和远山复用金华城与一线天的天空素材。大厅轮播与演武选图共用游戏内渲染的 `menu/maps/sn05.webp`。

### 决死阵（sn09）

单机第八关与自由演武共用「云巅悬台 · 百机石阵」。场景与活动石板的旧 GMB、场景压缩副本、34 份地图专属素材和机关贴图已删除。地图的 `terrain.bin` 保存 7 个静态接触网格，`scene-models/models/sn09f01/terrain.bin` 保存活动石板的局部坐标和三角形索引。保留任务、路点、碰撞和刚体动作数据。100 个石板实例直接跟随各自的碰撞矩阵，警示使用同一段动作帧。

单机与演武都使用 `sn09.pst` 的分圈触发规则，沿用项目的无重复随机序列实现。演武独有的循环在最后一块落完约 5 秒后调用场景初始化。出生点失效时，演武角色在中央悬台分散回场。单机仍使用原任务的存活和失败判定。

`dist/laststand*.js` 构建双龙悬台、锁链、云层、四角石阙及机关石板。石料、砖瓦和木纹复用玄玉八卦台、栖云古庭与照玄禅寺的项目材质。`enhanced/maps/laststand/` 中的群峰云海、双龙日盘与兽面浮雕由内置 imagegen 原创生成。选图和轮播使用游戏内渲染的 `menu/maps/sn09.webp`。

### 炼铁狱（sn10）

单机第九关与自由演武共用「十二悬桥 · 熔金镇狱」。旧场景 GMB、两份压缩副本及 36 份独占贴图和序列文件已删除。`original/maps/sn10/terrain.bin` 保存 24 个接触网格。任务、巡逻路点、碰撞和道具脚本沿用原关卡。剧情从 38 号路点开始，演武在第五条桥上从 D_user10 沿桥前移 5.5 米，避开头顶交叉桥梁。

`dist/iron-*.js` 构建玄铁悬桥、炉墙、巡炉道、天井和铸盘。桥面逐三角形匹配接触网格。岩石、熔流、木料与砖瓦复用炎硫岛、栖云古庭、玄玉八卦台和照玄禅寺的项目材质。`enhanced/maps/iron/taotie.webp` 为内置 imagegen 原创饕餮浮雕。大厅和战场卡片使用游戏引擎渲染的 `menu/maps/sn10.webp` 与对应缩略图。
