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


## 栖云古庭原创战场（2026-11-10）

`enhanced/maps/qiyun/` 的场景模型由本项目的 `scripts/blender/build_qiyun_courtyard.py` 在本机 Blender 中程序建模，包含石板庭院、山门、亭台、树木、植被、岩壁和远山。石材颜色贴图通过内置 image_gen 生成，最终提示词保存在 `work/qiyun-courtyard/stone-texture-prompt.txt`。运行模型按材质合批，并独立制作地面、台阶和建筑碰撞。天空、雾、水流与风由 `dist/qiyun-courtyard.js` 实现。可编辑 Blender 工程、GLB、预览和验收记录保存在 `work/qiyun-courtyard/`。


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

### 《宿仇4》演武地图（2026-12-04）

「大漠寻宝」与「失落山谷」来自用户本地提供的《宿仇4》V4.38安装程序，离线按安装目录偏移解包并校验 CRC32。分别注册为 `suchou-sn04`、`suchou-sn15`，保留原版地图槽位。主地图 GMB 保持原字节；DES/WP 及地图引用的 cmodel、FMC/POS 使用原包数据。贴图无损转为 WebP，保留原始透明通道及 JPEG 的同名 BMP 遮罩。GMC 火焰道具只转换材质序号与 vt 字段以适配读取器。

对应循环 BGM 共 13 个不同文件，按原包 `Level/sn04_.pst`、`Level/sn15_.pst` 的声音事件核对，音频保持原字节，默认分别为 music32、music36。地图的 `provenance.json` 包含场景来源哈希和音乐调用证据。`scripts/import-suchou-maps.py` 可重建运行资源；不运行宿仇剧情脚本，不覆盖原版任务。地图卡片缩略图是运行时菜单素材，验收截图仅保存在忽略目录 `assets/model-previews/`。

### 照玄禅寺（原创战场，2026-12-06）

独立原创布局与建筑模型：三进院落、山门、天王殿、大雄宝殿、藏经阁、钟鼓楼、侧院池桥与双侧回廊。可行走区域296×344米；所有建筑、雕像、屋顶、碰撞和山体均由项目脚本重新制作，没有拼接或覆盖宿仇原地图。脚本：`scripts/blender/build_zhaoxuan_temple.py`，编辑源文件保存于忽略目录 `assets/source/zhaoxuan-temple/照玄禅寺.blend`。

使用用户提供《宿仇4》原包中的衡阳砖石、屋瓦、木构及山谷岩壁、树叶等13张材质，具体来源、源文件SHA256与运行贴图SHA256保存在地图的`texture-sources.json`。莲纹石刻为本项目使用内置imagegen创作的第14张贴图；原始PNG及完整提示词保存在上述忽略的源目录，生产贴图为`lotus.webp`。地面UV、几何纹饰、雕刻和匾额均为地图原创设计。地图纹理保持早期武侠场景的绘制风格。

运行文件位于`dist/assets/enhanced/maps/zhaoxuan/`；其中`preview.webp`是战场选择所需的正式素材。检查截图、贴图接触表只保存在被Git忽略的`assets/model-previews/zhaoxuan-temple/`，work目录不新增预览图片。BGM复用已导入的原版S1，支持现有的音乐自选与静音设置。

### 炎硫岛-新（sn14）

沿用项目中已有的 sn14 地形、碰撞、机关、出生点与关卡脚本。重制的外圈山石、镇火塔、铁索和旗幡由 `dist/sulfur-rim.js` 生成。 `dist/sulfur-island.js` 负责天空、岩面、熔岩和光照。

`dist/assets/enhanced/maps/sulfur/` 下的四张 WebP 由本项目用 imagegen 创作。caldera 和 ridge 用于远景，basalt 和 current 用于岩石及熔岩。地图选择与大厅轮播使用重制战场的实机画面，存放于 `assets/menu/maps/sn14.webp` 和 `assets/menu/thumbs/sn14.webp`。

### 一线天（sn03）

关卡沿用项目内的任务、机关时序、碰撞和路点。原场景静态网格在加载后隐藏。地表与关台使用地形和台阶的接触面重新生成，独立的崖峰、双关楼、悬寺、吊桥、松枫、瀑布与雾气由 `dist/gorge*.js` 绘制。水晶、兵器等互动拾取物仍使用项目共用的资源。

`dist/assets/enhanced/maps/gorge/` 内的 dawn、schist 和 shale 为本项目制作的天空、片岩与地表贴图。另复用项目中八卦台、栖云古庭、照玄禅寺与炽雪城的远景、石材、瓦木和织物。大厅与战场卡片共用游戏内场景渲染的 `dist/assets/menu/maps/sn03.webp`。
