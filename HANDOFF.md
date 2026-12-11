# 交接说明 · Map of Decolonization 前端

更新：2026-12-10。本文写给接手前端的人（作者本人或 Codex）。
项目计划见 [documentation/PROJECT_PLAN.md](documentation/PROJECT_PLAN.md)，分工和排期见 [documentation/ACTION_PLAN.md](documentation/ACTION_PLAN.md)。

## 1. 现在做到哪了

- 第一轮设计探索做完了。八套风格里，作者选了一个方向，合并成 **Atlas Plate**（`Code/themes/plate/`）。说明见 [Code/COMPARISON.md](Code/COMPARISON.md)。
- 第一次观看的节奏、名称和局部动画见 1.2 节（2026-12-02 下午）。
- 第一幕视觉复核见 1.4 节。原四项的设计记录与待核事项见 1.3 节。图例预览、区域点击和切年动画的接手复测见 1.6 节。两幕排错、性能和奥斯曼行政图层（Ottoman Administration）见 1.8 节。
- 两幕的交互已经能跑通，用的是虚构的 Demo data，包括：世界视图点击飞入区域、点标记开卡、关卡后留在局部视角、返回世界、时间轴播放和拖动、切换幕次、“Is it over?” 倒带到 1960、两幕图例、定居殖民纹理，以及手机上的底部卡片。
- 第一幕十个关键帧都已接入**来源核对版**（页面标为 `Source preview`）：1763、1826 用 Cliopatria v0.2.2，1914–1991 用 CShapes 2.1，Present 用 Natural Earth 5.1.1。每帧只显示来源本身给出的边界、名称、状态和归属，逐项待核清单在 `Code/data/act1/review/<year>.json`。见下面 1.1 节。
- 界面减负（字体、故事卡、属地卡、两幕图例、去掉 SOURCE PREVIEW 印章）见 1.13 节。
- 第二幕已接入作者的 IMF 贸易数据（1960–2025 逐年）和故事模式（引言、六张卡、结尾，正文逐字取自作者稿）。见 1.12 节，验收清单见 [documentation/ACT2_REVIEW_2026-12-10.md](documentation/ACT2_REVIEW_2026-12-10.md)。加 `?history=0` 仍是原来的演示层。

## 1.1 早上看这里：第一幕十帧来源核对版（2026-12-02 夜间，AI 协助）

**启动**（在项目根目录）：

```bash
python3 Code/tools/serve.py
```

- 逐帧查看：http://127.0.0.1:5173/proto.html?theme=plate&year=1763 ，拖动或点击时间轴、方向键或 Play。年份下方是“Map date 快照日期 · 来源”。单独打开某年：把 `year=` 换成 1826、1914、1923、1945、1950、1960、1975、1991，或 2025（Present）。
- 两组切帧动画：http://127.0.0.1:5173/proto.html?theme=plate&year=1950&lab=1 （或任何页面按 L 键）打开 Lab 面板，点 “Preview 1763 ⇄ 1826”、“Preview 1950 ⇄ 1960”、“Preview 1975 ⇄ 1991”，或欧洲视图的 “Preview Europe 1945 ⇄ 1950” / “Preview Europe 1975 ⇄ 1991”，A→B→A 循环，再点一次停止。勾 “Slow ×3” 看慢放。切换时日期行显示两端快照日期（如 `1950-12-31 → 1960-12-31`）。镜头不动；同一 id、同一几何的单位在原轮廓内渐变填色；分裂、合并、改形的单位局部淡出再淡入；不同来源之间（1826→1914、1991→Present）整幅快照淡化。不补中间帧。地名和图例随新图层一起出现。拖动时间轴和系统“减少动态效果”时直接切换，最新选中的年份优先。
- 旧的宗主国旗帜实验（`shared/flag-experiment.js` / `.css`）已在 2026-12-02 移除。同日傍晚按作者新要求改做本土淡化旗帜，代码在 `shared/history-flags.js`，见 1.3 节。`act1-frames.json` 里没有旗帜数据。
- 重新生成数据（只读 `MapRefer/`，不改原始文件）：在 `Code/` 下运行 `node tools/act1/build-cshapes.mjs`（约 14 s，自动核对 1960 基准未变）、`node --max-old-space-size=8192 tools/act1/build-cliopatria.mjs`、`node tools/act1/build-present.mjs`。

**十帧核对表**（条目数取自 `Code/data/act1/review/<year>.json`）：

| 显示年份 | 实际快照 | 来源 | 现在能看 | 需要作者核定 |
|---|---|---|---|---|
| 1763 | 1763（只到年） | Cliopatria v0.2.2，129 单位 | 是 | 来源没有状态和统治者字段：所有殖民地状态、管理方颜色都是构建脚本按规则推定的（25 条 continuity-mapping、21 条 status-inference）。约 48% 陆地没有记录。48 条 change-within-year（含 7 个 1763 年起止的帝国聚合记录），无法判断在《巴黎条约》前后。荷兰本土记录最大块在苏里南；地图标签点已另定在 [5.3, 52.2]（`labelPoints`，待核）。 |
| 1826 | 1826（只到年） | Cliopatria v0.2.2，150 单位 | 是 | 推定的殖民地状态；Oman 作为第七个管理方；葡萄牙本土记录含莫桑比克、安哥拉等，全部画成本土深色（标签已移到最大块即葡萄牙本土）；丹麦本土记录含冰岛、法国本土记录含法属圭亚那等；Prussia 只有 594 km²；约 42% 陆地无记录；现代式名称。 |
| 1914 | 1914-12-31 | CShapes 2.1，151 单位 | 是 | CShapes 每个代码只有一个跨时期名称（84 条 cross-period-name，如 Ghana、“Russia (Soviet Union)”）；1914 年内的一战变化（14 条）；阿拉伯半岛大部无记录；格陵兰在所有 CShapes 帧都没有记录。 |
| 1923 | 1923-12-31 | CShapes 2.1，169 单位 | 是 | Danzig 的 ruledby 是 0（不是 GW 代码），暂记为占位管理方 gw-0，名称和颜色待定；委任统治是否单独表现；海地记为美国占领；沙特区域无记录。 |
| 1945 | 1945-12-31 | CShapes 2.1，169 单位 | 是 | 每个占领区只能记一个统治者（德、朝分区）；德国 gw-255 已被战后继承国取代；印尼记为独立；1945 年内变化 14 条，台湾 1945-08-14 记录结束、快照日没有该单位。 |
| 1950 | 1950-12-31 | CShapes 2.1，171 单位 | 是 | 埃及（加沙）、约旦（西岸）因占领成为“管理方”；西藏并入；混合名称。 |
| 1960 | 1960-12-31 | CShapes 2.1，164 单位（基准，数值未改） | 是 | 1960 年内 21 个单位变化，12-31 快照全部显示为独立后；加沙、西岸；索马里。 |
| 1975 | 1975-12-31 | CShapes 2.1，160 单位 | 是 | 西撒哈拉按来源分给摩洛哥和毛里塔尼亚；东帝汶 12-31 仍是葡属；罗得西亚记为独立；1975 年内变化 11 条。 |
| 1991 | 1991-12-31 | CShapes 2.1，172 单位 | 是 | 苏联解体在年底；只剩法国、美国两个管理方，香港等不是 CShapes 单位；1991 年内变化 17 条。 |
| Present | 无具体日期（Natural Earth 5.1.1，2022 年发布），界面写 “release 2022 · no as-of date” | Natural Earth 5.1.1，241 单位 | 是 | 这**不是**联合国非自治领土名单，确认名单还没有进仓库；11 个单位状态未核（斜线纹）；海外省并入法国；直布罗陀只有点、不在图中；id 与 CShapes 帧不完全连续。 |

**全帧共同需要作者决定的事**

1. **配色规则（作者 2026-12-02 已定）。** 只有 12 个帝国有自己的颜色：英国、法国、西班牙、葡萄牙、荷兰、比利时、德国、意大利、丹麦、美国、日本、俄国/苏联。它们的本土在每一帧都画深色（只要该帧有对应的本土单位），殖民地画同色系的浅色。其他管理方（澳大利亚、南非、新西兰、埃及、约旦、阿曼、奥斯曼/土耳其、中国、芬兰、Danzig 的 gw-0 占位等）的殖民地共用一个中性色 “Other administrator”（Atlas Plate 的 buff #ddd0b1），本土不上色；领土卡里仍写来源里的管理方名字，并注明 “shown as Other administrator”。
2. **配色。** 西班牙用 gamboge 黄、葡萄牙用 viridian 青绿（应作者要求两者互换）；德国用炭黑（殖民地中灰 #8b8a86，本土 #3d3c3a）；俄国按时期变色：1922-12-30 至 1991-12-26 为苏联红（殖民地 #de8681，本土 #c04c4c），之前（Russian Empire）和之后（Russia）为 raw umber 灰褐。英、法、比、荷沿用 Atlas Plate 原色，其余由脚本挑选，任意两个殖民地色、任意两个本土色的 CIEDE2000 色差都 ≥ 10。色值和规则都在 `Code/data/act1-frames.json` 的 `powers` 里（`core`、`homes`、`periods`）。图例里的名称按时期显示（Russian Empire / Soviet Union / Russia；Germany、Italy 等用简称），属于文案，需要核定。
   - **本土对应待核：** Cliopatria 帧里 Kingdom of Prussia 算德国本土，Kingdom of Sardinia 算意大利，Tokugawa Shogunate 算日本，Russian Empire 算俄国。1945–1975 的 CShapes 帧没有统一的德国单位（只有 gw-260 联邦德国、gw-265 民主德国），所以这几帧德国本土不上色；gw-260 只从 1990-10-03（统一）起算作德国本土。如果要让西德/东德也显示德国色，在 `homes` 里改。
3. **小单位阈值。** CShapes < 10,000 km²、Cliopatria < 3,000 km²、Natural Earth < 2,500 km² 或 tiny-countries 点。同一地方在换来源时可能由点变成面（如塞浦路斯、黎巴嫩）。
4. **文件大小。** 七个 CShapes 帧各 4.0–4.4 MB，超过 3 MB 目标。原因是 1960 基准本身未简化，新帧和基准保持同一精度，切帧时边界才不会跳。要缩小只能连 1960 一起统一简化，需要作者同意。1960 基准里独立单位没有 `administeringPower` 键，新帧写 `null`，前端两种都按独立处理。
5. 显示规则：状态为 disputed / indeterminate 的单位画灰色加虚线边，不按来源写的管理方上色；状态未核（unknown）画灰色斜线纹；来源没有记录的陆地画中性底色。

**今晚的测试**（在 `Code/` 下运行，截图写到 `--out` 目录）：`node tests/flow.mjs --out <dir>` desktop 27/27、phone 28/28、desktop-entry 27/27、phone-entry 31/31；`node tests/historical-map.mjs --out <dir>` 桌面、手机 PASS；`node tests/act1-frames.mjs --out <dir>` 桌面、手机各 165/165。（2026-12-02 移除旗帜后重跑，全部通过。）

**主会话复核**（2026-12-02 晨）：三套测试重新跑过，全部通过。逐张看了十帧的桌面和手机截图、两组切帧的中间帧（两个方向）、领土卡、小岛点选、Source pending 模拟帧、第二幕往返；页面没有脚本报错。1960 基准与夜间开工前的备份逐项比对：164 个单位的几何、名称、状态、管理方、标签全部一致，只新增了 `geomKey`、`homeOf`、`sourceRecord` 三个注记字段。`build-cshapes.mjs --check` 也确认 1960 可以从原始 zip 一模一样地重建。截图里另外看到两点：一是美国、澳大利亚、俄国（1914、1945）的本土深色块在世界视图里很抢眼，见上面第 1 条；二是 1960 帧的海名带一层较重的衬底，和其他年份样式不同，原因是 1960 是 Demo 场景年，主题给海名加了衬底（`is-scene-year`）。

**还没解决、可以复现的问题**

- 手机世界视图：地图只占约 255 px 高（现在居中，上下都有空纸）。地名之间不再互相叠印（之前隐藏状态的文字被量成 0 宽，造成 “Norwayedenssia” 这类叠字）；放不下的名字按第 6 节的规则显示为点，放大后展开，所以手机世界视图上能直接读到的地名每帧约 9–23 个。如果作者希望保留叠印、不转成点，需要另定规则。
- Present 世界视图里汤加、库克群岛、皮特凯恩的点在图例下面，只能用 “Find a territory” 选。
- 靠得很近的小单位（西岸/以色列/加沙，圣马丁/荷属圣马丁/安圭拉）点击时会弹出 “Several territories here” 选择框，不会直接猜。
- 换来源的第一帧（1826→1914）首次渲染约 100 ms；CShapes 文件无 gzip（python http.server），冷加载约 90 ms/帧，之后十帧都留在缓存里。

## 1.2 第一次看的人能读懂（2026-12-02 下午，AI 协助）

只改了前端展示和动画。原始历史文件（十帧 geojson 和 review 清单）的 sha256 与开工前一致，`build-cshapes.mjs --check` 通过。

- **入口和节奏：**
  - 分享链接 `/?theme=plate` 直接跳到 `proto.html`，没有调试控件。调试用的 hub 改为 `/?dev=1&theme=plate`。
  - 不带年份时，第一幕从 1763 世界视图开始，第二幕从 1960 开始。带年份的深链接照旧可用。
  - 每帧都完整停留，包括第一帧：关键年（1763、1914、1960、1991）停 6 s，其他年份停 4 s，切换约 1 s。第一幕的停留从图层真正画好之后才开始计时；如果下载一直不动，最多等 15 s。
  - 打开领土卡会暂停播放；关卡后不会自动继续，再按 Play 从当前年份接着放。方向键在页面任何地方都能逐帧走。
  - 参数在 `core.js` 的 `cfg.timing`（`hold`、`keyHold`、`keyYears`、`transition`、`readyCap`），原来的 `playStep` 已删除。
- **配色和图例：**
  - 图例写明 Homeland（深色）和 Territory（浅色）。Occupied 用占领方浅色加稀疏斜线；Disputed、Status unverified、No record 各有自己的样式。
  - 海色变化减弱了。每次切帧，变化过的单位描一圈洋红边，约 1.8 s 后淡去。
  - 第二幕在本土上描出原宗主国颜色的细边，并在国名旁加小色块；图例另起一栏，注明 “not a trade value”。
  - 外层页面原来笼统写 “All data is demo data”，现在分开说明：第一幕是来源核对版，第二幕是虚构的演示贸易数据。
- **名称：**
  - gw-365 的地图标签、图例、Find a territory、领土卡标题和无障碍名称统一按时期显示：1914 Russian Empire，1923–1975 Soviet Union，1991 和 Present Russia。来源原名 “Russia (Soviet Union)” 只出现在卡片的来源一行。
  - 地名换名时交叉淡入。
- **局部动画：**
  - 状态或边界变了的单位描边。分裂、合并或改形、且前后几何都可靠的单位，切帧时会留一下旧轮廓的虚线（1975→1991 能看到苏联旧外框）。日期行写两端快照日期，例如 “1950-12-31 → 1960-12-31”，不会把十年里的变化都说成发生在 1960 年。
  - 德国：
    - 1945 年按来源只有两个占领单位，标为 “Germany (occ.)”，没有画来源里没有的分区。
    - 1950–1975 年西德、东德画纸色加炭黑细边，图例写 “Germany (outlined)”。
    - 1991 年统一的德国画炭黑本土色；卡片写 “Map date 1991-12-31 · unified from 1990-10-03”，快照日期和统一日期分开。
  - 手机上欧洲视图的镜头收得更近。
- **手机：** 图例默认收起，右下角一个按钮展开；时间轴和年份一直可见。
- **定居殖民纹理：** 两幕都显示，只标 PROJECT_PLAN 点名的美国、加拿大、澳大利亚、新西兰，并且只标来源状态为独立的帧。

**需要作者核定**（都在 `Code/data/act1-frames.json` 里，标 `review:true`）：

1. 俄国的时期名和日期：Russian Empire 到 1917-11-06，Soviet Union 从 1922-12-30 到 1991-12-26，之后为 Russia。CShapes 的 gw-365 记录是 1914-04-17 至 1917-12-05，Russia 记录从 1991-12-21 开始，和这些日期不完全对齐。
2. 德国：
   - 1945 年的两个占领单位叫 “Germany (occupied, western/eastern part)”，简称 “Germany (occ.)”。
   - 来源把整个西部记为美国统治（ruledby 2），所以西部画美国浅色，东部画苏联浅色。要不要改成中性的占领色，由作者定。
   - 西德、东德只描炭黑边、不填色的规则（1949-09-21 / 1949-10-05 至 1990-10-02）。
   - gw-260 从 1990-10-03 起显示为 “Germany”，来源名 German Federal Republic 留在卡片里。
   - 简称 FRG、GDR。
3. 时期显示名：Kingdom of Sardinia（1763、1826，到 1861-03-16）、Italy（1914 起）、Ottoman Empire（到 1922-10-31）、Turkey（1923-10-29 起）已按 1.6 节处理，详情卡保留来源原名。只剩 1914、1923 的 “Germany (Prussia)” 没有时期显示名，由作者定。
4. 本土对应：Kingdom of Prussia 算德国，Kingdom of Sardinia 算意大利，Tokugawa Shogunate 算日本。荷兰共和国的标签点定在 [5.3, 52.2]。
5. 第二幕 Power A–E 对应的颜色：A 英国、B 法国、C 葡萄牙、D 比利时、E 荷兰和西班牙。演示数据里殖民地没有写原宗主国，所以西非等地区视图里的前殖民地没有色块；要等作者给出对应关系或真实数据，才能补上。
6. 定居殖民：四国从哪一年开始标，由作者定。1914、1923 的自治领时期，CShapes 已记为独立，所以现在也画了斜线。Present 的新西兰单位包含托克劳。南非、罗得西亚、以色列、法属阿尔及利亚等都没有标，等作者决定。1763 年完全没有标记。
7. 手机欧洲镜头 `narrowRegionBBox.europe = [-10.5, 36, 24.5, 58.5]`：会裁掉北欧北部和东欧，需要拖动才能看到。
8. 描边约 1.8 s 后淡去，这个时长够不够读，由作者定。

**仍可复现的小问题：**

- 手机欧洲视图里，东德（以及 1945 年的东部占领区）有时只显示成一个点，名字被 Poland 挤掉。
- 桌面 1950 年，西德的标签写全名，东德的标签写简称 GDR，因为是按空间自动选的。
- 从 Present 倒带进入第二幕后，地址栏里还是原来的 `year=2025`。地址栏本来就不随播放更新。

## 1.3 视觉四项（2026-12-02 傍晚，AI 协助）

本节记录 Claude 交接时的视觉方案。后续复核见 1.4 节。

前端展示和动画为主；`data/act1-frames.json` 只动了意大利配色和一个苏联标签点。三套浏览器测试全过。

- **地名固定居中：** 名字一律正中放在标签点上，不再上下挪 13 / -10 px。放不下就变成点。大单位只能换到最大那块领土的中心这一个固定点。（`layoutLabels`、`altLabelPoints`）
- **扩张晕染：** 同来源切帧时，最多 80 个变化单位改成遮罩从旧边界（或标签点）向外晕开，不再淡入。颜色变了的单位，新色从标签点铺开。变化描边改成新底色的深色光边，叠一条亮芯（`#history-glow`）。（`spreadPlan` / `spreadShape` / `spreadWash`，常数 `SPREAD`）
- **本土淡化国旗：** `shared/history-flags.js`，12 个帝国按时期画简化旗帜，每条 `review:true` 待核。旗帜放在本土最大那块领土的中心，透明度 .3、正片叠底、羽化边缘。每面旗按帧日期取当时的旗：英国 1801 前旧米字旗；法国 1830 前波旁白旗；西班牙 1785 前勃艮第十字、1931–39 共和三色；葡萄牙 1830 前白底、1910 前蓝白；德国 1871 前普鲁士黑白、1871–1918 黑白红、魏玛 1919–1933 黑红金（魏玛宪法第 3 条的国旗；黑白红只是带黑红金角的商船旗）、1933–1990 不画；意大利 1848 前萨伏依红底白十字、1946 前带萨伏依盾的三色旗；美国 1826 年 24 星、1912–59 年 48 星；日本 1870 前不画；苏联 1922–1991 红旗加镰刀锤子，放在西侧（`at`），不正片叠底。`?flags=0` 可以关掉。
- **苏联标签与意大利配色：** 苏联时期名字固定在国土正中（`labelPoints.gw-365`，[90, 56]，`review:true`）。意大利底色改为绿色（作者要求），与其他底色 CIEDE2000 ≥ 10。
- **第一幕区域聚焦：** Atlas Plate 原有的聚光（暗幕、区域形开口、光边）现在第一幕也显示，盖在历史底色之上。暗幕加深到 .5，落地后光边发暖光，区域外的地名降到 45%。

**接手时待定 / 待核：**
- 魏玛德国（1919–1933）现在用黑红金。作者曾说“魏玛不能用现在的国旗”；若仍希望和今天区分，可改成黑白红商船旗或这几年不画，改 `history-flags.js` 里 `gw-255` 的时期表即可。
- 所有旗帜都是简化画法（盾徽、星数、苏联徽记都只是示意），每条 `review:true`，正式发布前要逐面核对。
- 帝俄时期（1917 前）旗帜仍放在国土中心，会和 “Russian Empire” 地名叠在一起；苏联已移到西侧。如要一致，可给沙俄条目也加 `at`。
- 晕染动画只在同来源相邻帧之间用（例如 1950→1960）；跨来源（1826→1914、1991→Present）仍是整幅淡化。
- 曾试过用 Condenser 工坊的外部执行器分担这轮工作：只有旗帜初稿（job 4）可用，后来已大幅重写；其余几单因执行器进程被系统中止而失败，没有采用。

## 1.4 第一幕视觉复核（2026-12-02，AI 协助）

- 地名按投影后的主要陆块居中。小岛保留点位和引线，避免在大地图上叠字。原来源锚点继续用于历史记录与地域匹配。
- 本土旗帜按当年领土的各陆块铺满，旗帜图案只在对应轮廓内显示。淡化处理便于读取上层地名。美国和苏联切换为可随地图缩放的本地 SVG。其余仍为简化水印，1923 年苏联旗按作者要求沿用 1945 帧的 1936–1955 版图稿。所有时期匹配待作者核对。素材链接见 `Code/data/flags/README.md`。
- 区域菜单可聚焦整个非洲或北、西、中、东、南五区，沿用东亚、东南亚、南亚、西亚、俄罗斯及中亚的分组。历史层中的领土可开卡。没有历史记录的底图陆地可在世界视图聚焦区域（在区域内点击不再移动镜头，见 1.6 节）。区域聚焦、领土选中和转场变化的边线使用深蓝灰。
- 第一幕关键帧停 3.5 秒，其他帧停 2.3 秒。播放头在两帧间连续前进，长时间跨度给转场预留更多时间。同源变化沿用晕染，跨来源沿用淡入淡出。拖动与键盘仍逐帧选择。
- 本地 Chrome 复测：主流程和历史地图测试通过，十帧套件桌面、手机各 171 项通过。复核了 1826、1914、1945 旗帜、加拿大地名、非洲总览和缺记录陆地的截图及交互。

## 1.5 图例高亮与属地核查

- 悬停有名称的管理方显示本土及当帧来源登记的关联领土。点击可固定名单，手机点按可开关，换帧时名单和轮廓跟到新快照（见 1.6 节）。点击地图进入区域，区域内看详情保持镜头。第一幕移除了区域暗幕。
- 时间轴的 `Show changes` 在暂停时重现同一来源的相邻快照差异。换帧自动动画先简短勾边，随后晕染。
- [第一幕属地关联核查](documentation/ACT1_TERRITORY_AUDIT.md) 记录十帧的 533 条关联、萨丁和奥斯曼的图例处理，以及苏联本体和占领记录的展示口径。

## 1.6 接手复测：图例预览、区域点击、切年动画（2026-12-02 夜，AI 协助）

在 Codex 的实现上补齐缺项，没有改原始历史文件（`Code/data/act1/*.geojson`、`review/*.json`），20 个原始数据文件的 sha256 与开工前一致。改动都在工作区，未提交。

**改了什么**
- **区域点击。** 选中国家另画一层细蓝灰轮廓（#294d5b，1.6px），压在邻国边线之上，争议单位也有；悬停改为更浅更细的线，与选中区分。在区域内连续点国家、点没有记录的陆地，镜头都不动；点海面会关卡并清掉轮廓。从 `Find a territory` 选一个不在画面里的领土（如在西非选日本）时才飞过去。系统设了减少动态效果时，镜头直接跳到位。
- **图例预览。** 固定或悬停中的名单在换年时跟到新快照（例如 1914 → 1923 的英国多出 Mandate 一组），该管理方在新帧没有条目才清掉。指针停着不动时，重建的图例不会换成别的管理方；第二次点击关掉后，轻微移动鼠标不会重新打开。Escape 在页面任何位置都能关掉固定名单。手机名单自带 × 关闭，打开名单时图例收成一条，世界地图仍可见。名单打开时，开卡国家的轮廓改为更粗的深墨色（#13232a，2.8px），与管理方轮廓区分。小屏桌面（高 ≤ 780 或宽 ≤ 1200）名单面板缩小，地图提示移到其右侧。
- **萨丁、奥斯曼、苏联。** 详情卡与图例用同一套措辞：“Mapped imperial extent of Ottoman Empire”、“Union territory of Soviet Union (as mapped)”。读屏文字只在当帧确有属地时才念 “territory (light)”。1914 年奥斯曼加了仅用于显示的地名点 [33.5, 39.4]（安纳托利亚中部，标为待核）；`labelPoints` 规则现在优先于计算出的陆块中心，所以苏联 1923–1991 的 [90, 56] 和荷兰共和国 [5.3, 52.2] 也开始生效。
- **切年动画。** 变化轮廓约在转场的 0.16 处最清楚，新色约从 0.28 开始晕开，旧形状稍后才淡出。旗帜图稿和本土轮廓都没变的旗帜在同源切换时保持不动；变了的旗帜只做一次线性交叉淡化，不再闪一下。手机上转场时两张快照日期缩成一行小字，不再折行压住 Act 切换（Present 一侧写 “Natural Earth”，完整名称在 title 里）。年份框在转场期间不再跳宽。
- **Show changes。** 按下或拖动时间轴就清掉固定的变化轮廓，即使停在同一年。深链接直接打开 1914 或 Present 时，按钮先读取上一帧，确认跨来源后直接禁用，不再先显示可比较。
- **测试。** `tests/act1-frames.mjs` 原来因为重复声明 `const preview` 根本加载不了，已修好。新增检查包括：1914 英国四类名单、1914 → 1923 名单跟随、1763 萨丁与奥斯曼、1945 苏联的 Occupation、1960 Show changes 开关与拖动清除、非洲区域内连续三次真实点击镜头不变、Western Sahara 选中轮廓、离屏选择飞到日本、详情卡措辞。
- **核查表。** [ACT1_TERRITORY_AUDIT.md](documentation/ACT1_TERRITORY_AUDIT.md) 新增两张待核表：一张是奥斯曼相关单位（按帧和单位列出来源记录年代、候选关系，另加 1763 克里米亚汗国、1826 塞尔维亚，均未断言）；另一张是 1914 帧里读起来像后来国名的来源名称。另注明 `act1-frames.json` 的奥斯曼本土映射取代了 `review/1763.json`、`review/1826.json` 里 “no homeland wash” 的旧说法。

**测试结果（本机 Chrome，`Code/` 下运行）**
- `node tests/flow.mjs`：desktop 27/27、phone 28/28、desktop-entry 27/27、phone-entry 31/31，全部通过。
- `node tests/historical-map.mjs`：desktop、phone 通过。
- `node tests/act1-frames.mjs`：desktop 203/203、phone 198/198，全部通过。
- 自查（桌面 1440×900、手机 390×844）：1914 英国名单为 Homeland / Colony（含 India）/ Protectorate（含 Egypt、Afghanistan 等）/ Occupation（German Togoland），43 个单位描线，镜头不变；1763、1826 萨丁和 1763 奥斯曼名单为空并显示 “No separately administered territories…”；1945 苏联为 Union territory (as mapped) + Occupation（东德、朝鲜）；1960 Show changes 描出 41 条，再点清除；西非、东非、整个非洲连续开卡镜头不变，每次只有一条选中轮廓，关卡后清零。

**截图（临时目录，重启可能被清）**
- 套件输出：`/private/tmp/claude-501/-Users-thomas-NAS-shared----Map-of-Decolonization/ce9a20b3-4a01-46c2-b15b-575fe27bf87d/scratchpad/wf3/final/`（`act1/`、`flow/`、`hm/`）
- 自查截图：`/private/tmp/claude-501/-Users-thomas-NAS-shared----Map-of-Decolonization/ce9a20b3-4a01-46c2-b15b-575fe27bf87d/scratchpad/wf3/own/`（`desktop|phone-1914-uk.png`、`-1763-sardinia.png`、`-1763-ottoman.png`、`-1945-ussr.png`、`-1960-show-changes.png`、`-1950-1960-mid.png`、`-1991-present-key-mid.png`、`-1960-<region>-cards.png`）

**待作者核定**
1. 奥斯曼相关单位（阿尔及尔、突尼斯、的黎波里 Karamanli、摩尔达维亚、瓦拉几亚、克里米亚汗国、穆罕默德·阿里的埃及、塞尔维亚）要不要进奥斯曼名单，以及关系、日期和来源。逐条见核查表。
2. 1914 帧的来源名称里有后来的国名（Ghana、Zambia、Zimbabwe (Rhodesia)、Sri Lanka (Ceylon)、Swaziland (Eswatini)、Mali、Benin、Niger、Cote D'Ivoire），要不要加时期显示名，1923–1960 是否同样处理。
3. 1914 奥斯曼地名点 [33.5, 39.4]；`labelPoints` 优先之后，苏联与荷兰共和国的地名位置也变了。世界视图里巴尔干的几个名字更常显示成点。
4. 交互口径：区域内点海面关卡；区域内点无记录陆地不再飞；名单打开时开卡国家用深墨粗线；手机名单打开时图例收到 17vh。
5. 苏联加盟共和国是否另做可选图层（需先定边界与分类口径），以及德国 (Prussia) 的时期显示名。

**已知限制**
- 手机区域视图开卡时，底部卡片盖住南部非洲（纳米比亚、南非、莱索托），镜头按要求不动，只能手动拖。要不要让卡片可收起，由作者定。
- 桌面 1024×700 时，名单面板仍盖住部分西非。1440×900 的西非区域视图里，名单也会盖住冈比亚、塞拉利昂的轮廓。
- 手机世界视图里 “Ottoman Empire” 只显示为本土点，西亚区域视图里有名字。
- 自动播放每帧停留实际比设定长 150–220 ms，个别年份播放头跳约 0.6%，在 “约 3.5 / 2.3 秒” 的范围内，没有改。

## 1.7 四组政体的属地与旗帜复核（2026-12-08，AI 协助）

十帧结果及来源见 [第一幕属地关联核查](documentation/ACT1_TERRITORY_AUDIT.md#四组政体逐帧复核2026-12-08)。普鲁士／德国旗仅 1914 帧显示，萨丁／意大利仅 1914、1923、1950（联合国索马里托管领）帧显示，俄罗斯／苏联旗显示至 1975 帧。奥斯曼原先没有旗帜图稿。绘制仍按原方式铺满合格本土陆块。旗帜规则在 `Code/shared/history-flags.js`，十帧对应浏览器断言在 `Code/tests/act1-frames.mjs`。

作者审定重点包括意大利管理下的多德卡尼斯和天津意租界、奥斯曼的宗主关系与自治辖区、苏联占领区的时期名称和 Present 帧的克里米亚几何。原始地理图层与管理状态可直接对照核查表。

## 1.8 两幕排错与奥斯曼行政图层（2026-12-09，AI 协助）

以当前 Atlas Plate 为准，在工作区原有改动上继续，没有提交。原始历史文件（`Code/data/act1/*.geojson`、`review/*.json`）和 `MapRefer/` 没有改，20 个原始数据文件的 sha256 与开工前一致。`Code/shared/history-flags.js` 沿用 1.7 节审过的旗帜显示年份，这一轮没有改。历史旗帜参考图（`documentation/FLAG_REFERENCES.*`、`Code/data/flags/`）由另一会话整理，等作者审定后再接入。

**修好的问题（桌面 1440×900、手机 390×844 都复现过，修后复测）**
- **焦点框。**
  - 用鼠标开卡后再换年，焦点不再跳到领土上。原来方向键会改成在屏外领土之间移动，年份卡住。
  - 点地名文字或手机点按开卡，关闭钮不再出现红框。原因是 Chrome 把 label 触发的程序聚焦当成键盘聚焦。现在 `core.js` 的 `bindFocusMode` 会区分指针和键盘，点按后的焦点不画框，键盘操作照常有框。
  - 鼠标点过图例键再按方向键，也不再出现框。
- **镜头和选中。**
  - 飞行途中点另一区域的领土，镜头会改飞那个区域，不会出现卡片说的是屏外国家的情况。
  - 区域视图里，Tab 和方向键只停在画面内的领土上。第二幕不在本区的标记不进 Tab 顺序。
  - 手机第二幕开卡前或开卡后捏合缩放，关卡后都保留读者自己的视角。
- **图例名单。**
  - 固定名单可以用 Tab 进入并滚动。
  - 换年后焦点回到原图例键；固定名单换年时不再闪没半秒。用鼠标关掉的名单，键盘换年后不会再弹出。名单里按一次 Escape 就关闭，并清掉轮廓。
  - 名单打开时按 Show changes，会先收起名单，让变化轮廓露出来。
  - 名单分隔符改为 ` · `，因为有些来源名称自带逗号。
- **导航和面板。**
  - 第二幕的区域划分和第一幕不同。在第二幕点击本区国家，镜头不再乱飞。
  - 从第一幕的 North Africa、Central Africa 等区域切到第二幕时，区域菜单有对应选项，国名和本区标记能显示和点开。All Africa 的提示不再说 “No demo events”。
  - 区域菜单的长名称换行显示，不再截断。
  - 桌面开卡时，如果右下角卡片会盖住所选领土 40% 以上，卡片改放到 Act 按钮下方（顶边贴在按钮下 10 px）。
  - 手机从第一幕带着图例切到第二幕区域时，图例自动收起。
  - 手机 Russia & Central Asia 的取景从 k=1.59 放大到 2.63。
- **时间轴和幕次。**
  - 在 “Is it over?” 收尾或倒带途中按 Act II，会跳到 1960 并继续播放。原来会落在 Present 或 1991。
- **性能**（实测场景：桌面无头 Chrome，十帧预载后 setYear，数 rAF 直到 settled，各 3 次取中位数）。
  - **变快的原因：**
    - 小块晕染改用共享渐变，不再用模糊滤镜。
    - 只给最大的 12 块晕染保留模糊。
    - 同时晕染的单位上限从 80 降到 40。
    - 变化轮廓的光晕合并到一组。
    - 晕染遮罩框收紧到单位边界加 12 px。
  - **同源切帧帧率，修前 → 第一轮 → 第二轮：**
    - 1763→1826：13.9 → 33.4 → 40.4 fps。
    - 1914→1923：18.1 → 27.4 → 31.0 fps。
    - 1975→1991：33.2 → 41.6 fps。
    - 1960→1975：22.9 → 42.8 fps。
  - **新出现又修掉的卡顿：** 第二轮期间新加的 `:has()` 选择器让每次 setYear 卡 700–850 ms。改成根节点上的 class 之后，降到 12–103 ms；连续 15 次换年约 1.2 s。
- **测试。**
  - `tests/act1-frames.mjs` 新增第 13、14 节，覆盖上面每一项，并加了奥斯曼图层的 46 项检查。
  - `tests/flow.mjs` 新增 7b 步，检查第二幕标记的焦点框、Escape 回到标记、北非国名。

**奥斯曼行政图层（Ottoman Administration）**
- **数据：** `Code/data/act1-ottoman.json`，新文件，按帧列出 33 条（1763 年 12 条、1826 年 12 条、1914 年 9 条）。
  - 每条记录：关系类型、线型（实线＝有证据的直接管辖，虚线＝自治或宗主）、可信度、快照日期、帧内 featureId、几何来源与状态、引用、草稿说明和待核问题。
  - **全部 `approved: false`。** 说明文字都是 AI 依据调研引文写的草稿，正文由作者提供。
- **代码：** `Code/shared/ottoman-admin.js`，独立 SVG 组 `g.history-ottoman-admin`。
  - 层次在晕染、旗帜和管理方轮廓之上，选中轮廓和地名之下。
  - 线色为茄紫加奶白衬边，和蓝灰、胭脂红两种已有线条区分。
  - 几何运行时按 id 从帧文件读取，不复制、不改原始几何。
- **触发：** 1763、1826（`clio-ottoman-empire`）和 1914（`gw-640`）的 Ottoman Empire 图例键。桌面悬停和键盘聚焦，手机点按。
  - 现有名单下方会多出 “Ottoman Administration” 一节，逐条写出类型（附实线或虚线小样）、快照日期、来源，并标 “Pending author review”。
  - 边界未定的条目写 “Boundary under review — no outline drawn”。
  - 换年、换幕、移开、Escape 或点别处都会清空，没有残留。其他帧和其他图例键不受影响。
- **正式页面：** 只列出、只画 `approved: true` 且几何状态为 `approved` 的条目。现在没有这样的条目，所以正式页面上不显示奥斯曼行政一节，也不画新线（见下面 1.9 节）。
- **Lab**（`?lab=1` 或按 L，勾选 “Draw Ottoman candidates”）：画出有出处的候选轮廓，并标 “Lab candidate · pending author review”。
  - **1763：** 帝国本体用实线，阿尔及尔、突尼斯、的黎波里（Karamanli）、摩尔达维亚、瓦拉几亚、克里米亚、拉古萨用虚线。
  - **1826：** 帝国本体用实线，阿尔及尔、突尼斯、的黎波里、摩尔达维亚、瓦拉几亚、穆罕默德·阿里的埃及用虚线。
  - **1914 也门：** 只画萨那和亚丁两个位置点，并标 “location only, not a boundary”。
    - 1914 年 CShapes 把也门州和安纳托利亚、汉志、伊拉克并在同一个 `gw-640` 面里。没有同期的独立也门州边界可用。
    - CShapes 1923 年的 `gw-678` 不是同期边界，没有拿来代用。
    - historical-basemaps 1914 年的 “British Protectorate” 面把亚丁保护地和阿曼内陆、特鲁西尔海岸并成一块，不能当亚丁保护地轮廓用。
  - **1826 塞尔维亚：** 关系有证据，但帧内轮廓已包含 1833 年才划入的 nahiya 和尼什，所以不画，留待核定。
- **数据核对：** 独立核对过一遍。每个 featureId 都在对应帧文件里，快照日期一致。只来自搜索摘要、没打开原文的说法（卡塔尔驻军、纳季德 1914 年 5 月协定、汉志 1908 年任命等）已在说明里注明，或列为待核。

**测试结果（本机 Chrome，`Code/` 下运行，2026-12-09 最终代码）**
- `node tests/flow.mjs`：ALL PASS（desktop 27/27、phone 28/28、desktop-entry 30/30、phone-entry 34/34）。
- `node tests/historical-map.mjs`：desktop、phone 都通过。
- `node tests/act1-frames.mjs`：desktop 265/265、phone 249/249，全部通过。

**截图（临时目录，重启可能被清）**
- 套件输出：`/private/tmp/claude-501/-Users-thomas-NAS-shared----Map-of-Decolonization/ce9a20b3-4a01-46c2-b15b-575fe27bf87d/scratchpad/wf4/final/`（`flow/`、`hm/`、`act1/`）
- 奥斯曼图层：`/private/tmp/claude-501/-Users-thomas-NAS-shared----Map-of-Decolonization/ce9a20b3-4a01-46c2-b15b-575fe27bf87d/scratchpad/wf4/wf5-otto/shots/`（`desktop|phone`-`prod|lab`-`1763|1826|1914`，加 `-scrolled`、`-west-asia`、`-europe`）
- 排错过程截图：同目录上一级的 `click-focus/`、`v1-*`、`v2-*`、`wf5-fix/`、`wf5-v-*`。

**待作者决定的地图问题**
1. **1914 也门州：**
   - 哪些地区算直接管辖？
   - 要不要画州界？画的话，只能等作者给出或认可边界（1906 年英国陆军部地图只给出亚丁一侧的边）。
2. **1914 达安协定（1911）下的宰德高地：**
   - 归为 autonomous-province，还是有特殊法律地位的直接管辖？
   - 协定日期是 10 月 9 日还是 18 日？1913 年批准是否成立？
   - 现在只写文字、不画线。
3. **1914 阿西尔和伊德里西：**
   - 属于也门州，还是单独的桑贾克？1910 年分出的说法只有一个三手来源。
   - 伊德里西控制的低地在 1914-12-31 怎么分类？
4. **1914 亚丁定居点和亚丁保护地：**
   - 要不要进奥斯曼图层？用点还是面？
   - 能否在 Lab 里描 1906 年陆军部的边界？
   - 1914 年英土协定的批准日期是 6 月 3 日还是 6 日？
   - 贝达在线的哪一侧？
   - 蓝线（1913）和紫线（1914）是条约线，不是行政界，要不要画？
5. **1914 其他单位：**
   - 汉志用实线还是虚线（谢里夫自治）？需要学术来源。
   - 纳季德和哈萨要不要纳入，算名义宗主还是非奥斯曼？
   - 科威特现在标 “Not Ottoman · British protection”，引文只支持 1913 年的 “autonomous kaza”。保留，还是改为 “Relation uncertain”？
   - 卡塔尔怎么归类？驻军 1915 年 8 月撤离的说法还没有打开原文核对。
6. **1763、1826 帝国本体：**
   - 实线覆盖整个面，还是挖掉黑山、马穆鲁克伊拉克和汉志这些自治区？
   - 穆哈一段与也门来源冲突，泽拉和柏培拉一段没有核对过，是否隐藏？
   - 1826 年的汉志、克里特和摩里亚算埃及管理还是奥斯曼？
7. **北非三摄政（1763、1826）：**
   - 归为 autonomous-province 还是名义宗主？
   - 突尼斯的措辞怎么写？
   - 费赞没有单位，要不要加注？
8. **摩尔达维亚、瓦拉几亚：**
   - 1763 年缺学术引文（如 Panaite）。
   - 霍京和多瑙河沿岸的 raya（布勒伊拉、久尔久、图尔努）怎么处理？
   - 如果引用阿克曼协定（1826 年 10 月），快照措辞怎么写？
9. **克里米亚（1763）、拉古萨（1763）、埃及（1826）、塞尔维亚（1826）：**
   - 前两个要不要纳入？
   - 埃及要不要裁掉马萨瓦（1865 年才归埃及）？
   - 塞尔维亚需要 1815–1833 年间的带日期边界才能画。
10. **审定方式：** 每条说明的定稿正文，以及哪些条目可以上正式页面。改法是把该条 `approved` 设为 `true`，并把 `geometry.status` 设为 `approved`。
11. **这一轮的界面口径：**
    - 桌面卡片上移的规则。
    - 晕染上限 40 块、只给最大 12 块保留模糊，效果是否还合要求。
    - 名单分隔符改为 ` · `。
    - 收尾或倒带途中按 Act II 跳到 1960。
    - 第二幕在只属第一幕的区域里，按画框判定哪些标记和国名算本区，北非因此也算进以色列、约旦等。
    - 手机 Russia & Central Asia 的取景是允许北缘露空纸，还是收紧到约 40–110°E。
    - 手机第二幕区域里手动打开图例会盖住标记，是否要让镜头上移。

**未修完（已复现，留作后续）**
- 每次 setYear 前，首访一帧仍有约 50–135 ms 的同步计算（标签测量、旗帜轮廓、landCenter）。快速拖动时间轴会落后指针，旗帜交叉淡化也拖慢同源切帧（1914→1923 约 31 fps）。这些要改 `history-flags.js`，等旗帜参考图接入时一起做。
- 海色 `@property` 继承过渡会让整页每帧重算样式。实测没有拉低帧率，没改。
- 手机名单接上奥斯曼一节后，首条被推到首屏以下。已在 1.9 节修好。
- 用鼠标开卡再关卡后焦点回到 body，第一次 Tab 从页首开始。

## 1.9 按作者审阅意见调整（2026-12-09 晚，AI 协助）

作者要求：
- 奥斯曼轮廓先别批量上线。
- 正式页先隐藏待审草稿。
- 亚丁只作英国管辖的对照点。
- 也门省界等找到同期图源再画。
- 旗帜等作者看完对照图再换，所以 `history-flags.js` 这一轮没动。

**改了什么**
- **正式页隐藏草稿。** `ottoman-admin.js` 的 `visibleBlock()` 在正式页只保留作者批准的条目。现在没有已批准条目，所以：
  - 图例键下不再出现 “Ottoman Administration” 一节；
  - 读屏文字里也不提这一层；
  - 地图上不画任何新线。

  Lab 里照旧显示全部草稿。
- **亚丁。**
  - `aden-settlement` 改为英国管辖的对照点：地图标签为 “Aden (British)”，注 “reference point only, not a boundary”，关系写 “British administration (Bombay Presidency) · reference point, not Ottoman”。
  - `aden-protectorate` 加了 `display: false`，条目和引文留在 catalog 里备查，界面上不显示。
  - `yemen-vilayet-direct` 的几何说明补了一句：等找到同期图源再画省界。
- **手机名单首条。** 名单接上奥斯曼一节时：
  - 隐藏帧来源自带的 “No separately administered…” 一行；
  - 图层的图例说明、快照和来源移到条目下面，因为每条自己已写明类型、快照日期和来源。

  这样首屏能看到第一条的名称、类型、快照和来源。
- **第二幕图例挡标记（手机）。**
  - 在第二幕区域里打开图例时，镜头会把本区编号标记移到区域横幅和图例之间的空白里；放不下时才缩小（`core.js` 的 `fitMarksAboveLegend`）。
  - 收起图例后，镜头回到打开前的画面；如果读者期间拖动或缩放过，就不回。
  - 实测 West Africa、East Africa、Caribbean、Southeast Asia 都不再被遮挡。

**测试**
- `tests/act1-frames.mjs` 新增或改写了几项检查：
  - 正式页 1914 和 1763 不显示草稿，也没有读屏文字；
  - 触发、Escape、移开、换年等检查改在 Lab 里跑；
  - 1914 Lab 不显示亚丁保护地，亚丁标为英国对照点；
  - 手机首条在名单首屏内。
- `tests/flow.mjs` 新增 7c 步：手机第二幕三个区域打开图例时不遮挡标记，收起后回到原画面。
- 结果：flow ALL PASS（phone-entry 40/40）；historical-map 桌面和手机都通过；act1-frames desktop 268/268、phone 253/253。

**审阅截图**
- 22 张，存在共享目录 `review-screenshots/2026-12-09-ottoman/`，附 README。
- 内容：1763、1826、1914 三帧的桌面和手机截图，分正式页和 Lab；另有北非三摄政（`*-lab-north-africa`）、1914 也门（`1914-*-lab-west-asia`）和欧洲（`*-lab-europe`）的特写。
- 这个目录没有加进 git，要不要纳入由作者定。

**收尾补充（2026-12-09 午）**
- **北非三摄政 Lab 预览**（1763、1826）：
  - 阿尔及尔、突尼斯、的黎波里的关系改为 `suzerainty-nominal`，说明为 “Local self-government · Nominal Ottoman suzerainty”（作者确认的措辞）。
  - 三者保留来源本身的填色，触发奥斯曼图例键时各自用虚线勾出。
  - 的黎波里加了 `geometryPending`：Lab 地图上在该面 31°N 以南部分标 “Saharan extent of the Cliopatria shape · pending review”，名单和 Lab 列表里也有同样提示。这只是标注，不是边界。
  - 正式页仍只显示已批准内容。
- **测试：**
  - `act1-frames.mjs` 新增北非措辞和待审标注检查。
  - 结果：flow ALL PASS；historical-map 桌面和手机都通过；act1-frames desktop 270/270、phone 255/255。
- **本轮逐项挑改动的清单、预览入口和待讨论事项**：见 [documentation/ROUND_REVIEW_2026-12-09.md](documentation/ROUND_REVIEW_2026-12-09.md)。界面改动截图在 `review-screenshots/2026-12-09-round/`。

## 1.10 宗主国与属地配色（2026-12-09，AI 协助）

按作者新规则，1763 和 1826 只有当帧有海外属地的管理方本土有主色和旗帜。其余本土用中性色，图例仍可查看所对应的政体。已有 1826 美国定居殖民斜线用灰色。所有已有明确管理方的殖民地、保护国、委任或托管领和现存属地用对应管理方的浅色，水印只画在本土。战时占领和待核关系继续用各自样式。

- 1763 的法国使用有纹样的波旁王室海用旗示意。1763 与 1826 的普鲁士图例改为 Kingdom of Prussia。
- 1826 俄属美洲和太平洋据点从 Cliopatria 的同一条俄罗斯帝国记录中，按原有离散面分开显示。没有描新边界。这组面使用俄方属地色，俄旗留在本土。1763 的殖民活动与 1826 的行政属地按作者新的海外口径区分。
- 澳大利亚的图稿使用 1908 年后蓝船旗，新西兰使用 1902 年确认的图式，南非用当年的旗制，1826 年阿曼用红色船旗示意。登记见 `Code/data/flags/README.md`。Present 的 dependency 分类仍沿用来源，并按实际管理方配色。

## 1.11 奥匈与奥斯曼的 1914 行政图层（2026-12-09，AI 协助）

1914 帧新增 Austria-Hungary 图例项，悬停、聚焦或点按显示两个条目。波黑标为 Annexed territory · Joint administration，实线取自奥地利科学院 HistoGIS 的 1910 冠领图层（波黑对象的有效期覆盖当前快照）。天津奥租界标为 Concession，以原领事馆位置画点。东亚视图在名单中优先显示天津，欧洲优先显示波黑。出处可在条目内展开。奥匈本土在 1914 帧使用灰紫色、细墨黑边界和 1869–1918 年商船旗水印。波黑以同一灰紫色描线，并用 HistoGIS 轮廓从水印层中扣除。天津租界用同色圆点显示。

Ottoman Empire 图例现在在正式页显示 1914 年萨那行政中心点。也门省界仍待同期图源，亚丁和早期北非候选仍由 Lab 承载。手机正式页用较短的可滚动名单，地图点位标签也相应缩短。

资料在 `Code/data/act1-habsburg.json` 和 `Code/data/act1-ottoman.json`，复用 `Code/shared/ottoman-admin.js` 的图例预览。原始 CShapes 和 Cliopatria 文件仍可独立核对。来源与边界口径见 [第一幕属地关联核查](documentation/ACT1_TERRITORY_AUDIT.md)。

## 1.12 第二幕：作者的贸易数据与故事模式（2026-12-10，AI 协助）

- **数据**：`Code/tools/act2/build_trade.py` 从 `outputs/act2-trade-20261201/第二幕贸易数据.xlsx` 的 `IMF逐年数据` 页生成 `Code/data/act2-trade.json`，共 124 国，覆盖 1960–2025。
  - 字段：每国 66 年的占比、分档串（0–5，n 无数据，x 未计入），以及原宗主国。
  - 和 `Trading Data.xlsx` 的 2025、2004 两页对过，124 国完全一致。
  - 2008 只有逐年页有。以逐年页为展示源，待作者确认。
- **故事**：`Code/data/act2-story.json` 存正文，作者原文逐字，未改；外加前端的镜头、图钉、标签和阅读时长。
  - `Code/shared/act2.js` 有两个类：`TradeLayer` 负责配色、悬停读数、2025 年 17 个非自治领土标记和区域条目；`Act2Story` 继承第一幕的 `Story`，负责开场、逐年走动、六张卡和结尾。
  - 进入第二幕 1960 的世界视图时自动开始，Esc 跳过。结束后停在 2025，交还地图。
- **引擎和风格的改动**：
  - `core.js` 只加了接入点：加载两份 JSON，第二幕时间轴用 1960 / 1975 / 1991 / 2008 / 2025（1975 和 1991 是次级刻度），按年重新着色；切回第一幕时年份对齐到第一幕的帧。
  - `theme.js` 加了分档色、“未计入”点纸纹、按年更新的线纹和新图例。主题接口新增钩子 `onColors(act, year, ctx)`。
- **键盘**：第二幕故事继承第一幕的 `Story`，空格、Enter、Esc 的处理都跟第一幕一样。
  - 引言或结尾面板关上后，焦点回到故事层，按住 Enter 也不会连翻卡片。
  - 现在的 main 上，故事一开始焦点落在 Skip，按空格会结束故事。合并 `claude/act1-polish-1763-1945` 之后这个问题就没了，因为那个分支改了 `Story.lock()`。
- **测试**：`node Code/tests/act2.mjs --out <dir>`（36/36），截图放在 `review-screenshots/act2/`。
- **与 `claude/act1-polish-1763-1945` 试合并（2026-12-10，临时副本，没动任何分支）**：
  - `core.js` 和 `theme.css` 自动合并，没有冲突；Act II 故事和那个分支新的 `story.js` 也能配合。
  - 六套测试全过：act2 36/36，act1-frames 288/288 和 273/273，flow、story、story-robust、historical-map。
  - act1-frames 里有两处检查原先按演示版第二幕写，已经改了（工作区里也改了，和那个分支自动合并）：中非的演示标记改用 `&trade=0` 打开；读国名时只取名字，不含色块提示。
  - flow、story、historical-map 全过。`flow.mjs` 改了两处：收尾后接第二幕故事；区域标签只取国名。
  - act1-frames 的 1914 水印检查失败，之后超时。上一次提交上一样，是旧问题，未处理。
- **原稿拼写**：作者批准后改了两轮。一是九处拼写，例如引文标题 “Uranium in Niger”、“Three Killed in Riots”，以及 Britain、Granting；二是十处括号前补空格和 Niger 卡的一处逗号连句。清单见验收文件，其余文字未动。现用全文见 `documentation/ACT2_TEXT_2026-12-10.md`。
- **待作者处理**：验收清单里的展示决定，以及数据源确认。

## 1.13 界面减负：字体、故事卡、属地卡与两幕图例（2026-12-10，AI 协助）

按作者看完公网版后的意见（文本框太小、图例太复杂、右下角卡片信息太多、删掉 SOURCE PREVIEW）改了界面。作者的正文和数据都没动；手机布局没动。

- **随屏幕放大**：桌面面板按 1440×900 排版，屏幕更大时按 `--ui`（宽/1440 与高/900 取小，1–1.4）用 CSS `zoom` 整体放大。`--ui` 在 `theme.js` 的 `uiScale()` 里算，镜头留白按同一比例放大。`historical-map.js` 里写回面板的量（`--history-acts-top`、`--history-high-top`、日期行宽）都除以 `uiScale()`。
- **字体**：要读的字（故事卡、引言/结尾、图例、属地卡、悬停提示、提示条、地图上的国名）都用 Times New Roman（`--f-read`）；标题牌、大年份、海洋和区域名这些地图装饰保留原来的雕版字体。
- **故事卡**：宽 500、正文 17.5px、左边距屏宽 7%、顶在标题牌下面。镜头按卡的右边缘留白：`Story.cardRight()` 用布局偏移量（`offsetLeft + offsetWidth`）乘 `--ui` 计算，不受滑入动画影响；`boxTransform`（`story.js`）和 `worldBeside`（`act2.js`）都改用它。故事进行时，区域菜单和 Back 隐藏，Skip 移到幕次按钮下方。
- **属地卡**（右下角）：只显示地图日期、名称、关系和宗主国或属地。
  - 殖民地、保护国、委任统治地显示 “Colonial power · X”；属地显示 “Governed by”；被占领地显示 “Occupied by”。
  - 本土显示 “Colonial power” 和 “Rules N territories”，下一行最多列 8 个名字，再加 “… +N more”。只有属地、没有殖民地的本土（多为今天的地图）显示 “Homeland”。
  - 打了定居殖民斜线的地方，卡片附一段解释，分两种：定居殖民国家（美、加、澳、新）和定居殖民地（法属阿尔及利亚）。正文是作者的原文（2026-12-10），逐字使用，存在 `Code/data/act1-frames.json` 的 `settlerCopy` 里；之前的 AI 草稿已经换掉。上方的小标题是 AI 拟的。
  - 已删除：来源行、Record/gwcode、“display name for review”、“colour mapping … for review”、“Source review version · not yet checked by the author”，以及与上一帧的变化说明。时间轴上的 “Show changes” 仍在地图上标出变化。
- **第一幕图例**：每个政体只用一个色块（第二轮起是实心浅色方块），图例上方加一行 “Each power: homeland dark, its territories pale”。去掉 Homeland ▭ Territory 表头和 “No record in this source” 行（无记录的灰色陆地悬停时会显示）。“Occupied (hatched)” 改为 “Occupied”。字号加大。来源行移到右下角。
- **第二轮（同日，作者截图意见）**：
  - 图例色块改成实心方块（`swatch(..., 'is-square')`，16×16，无本土边框）。
  - 某一帧里没有属地的政体不进图例（`keysPower()`）；1914 年的奥匈和奥斯曼靠行政条目保留（`ottoman.heldBy()`；`refresh()` 在条目载入或 Lab 切换后重建图例）。
  - 浮窗删掉 “No separately administered…”。
  - 图例聚光：`showPowerPreview` 在 `.history-power-overlay` 里铺一张 even-odd 暗幕（`.history-spotlight`），挖掉本土和属地的形状，不接收指针事件。锁定后换区域也不清除（只清除未锁定的悬停）。
  - 1914 年波黑单独画成 `.history-joint-unit`（`history-flags.js`）：奥匈属地浅色加墨线。
  - 第二幕结尾按钮写 “Explore the map freely”。
  - 聚光时，无关属地的地图国名加 `.is-unlit`（`markSpotLabels()`，标签重建后会重新标记）。
  - **引导模式**（`core.js`：`setupGuided` / `guidedBlock` / `endGuided` / `skipToFree`）：
    - 普通链接第一次打开时，`is-guided` 挡住时间轴拖动、刻度、←/→ 和幕次切换，只弹提示；Play 不受影响。
    - `.mod-free-skip` 在引导期间替换 “Show changes”。
    - `Act2Story.finish` 调用 `endGuided()`。不写任何记录，每次刷新都重新开始引导（作者要求）。
    - `?guided=1` 强制开启，`?guided=0` 关闭；带 year、region、act 或 `intro=0` 的链接（测试用）默认不开启。
    - 另外，`.story-skip` 只在 `.is-story` 期间显示。
  - **Sources & Credits**：`shared/credits.js` 在标题牌里加按钮，弹出对话框（Esc 关闭，Tab 不跑出对话框，关闭后焦点回到原处）。内容读 `data/credits.json`，是作者的 citation 原文，逐字照搬；网址自动变成链接，链接文字不改。之前搁置的 Sources 面板就此完成。
  - **自由模式的故事标记**（`core.js`）：
    - `act1Events()` 把第一幕有 `origin` 的卡片做成标记：区域取包含该点的最小第一幕区域，`year` 等于卡片的 `into`。第二幕的标记带上 `year`。
    - `eventsFor()` 按幕、年份筛选；引导模式下为空。`refreshEvents()` 在 year、act 事件和 `endGuided` 时重建标记（`buildMarkers()`）。
    - `.layer-markers` 在 `data-history` 下不再隐藏，`.is-story` 期间隐藏。
    - `historical-map.js` 的小点点击捕获（`bindDotClicks`）放过 `.marker`。
  - **Story cards**（`shared/story-index.js`）：标题牌按钮加列表对话框。有地点的卡片跳到对应年份（第二幕取不早于卡片年份的第一帧），飞过去后调用 `openCard`；没有地点的卡片在列表的阅读视图里显示。
  - 第一幕开场副标题改为 “The Era Before Decolonization”，原为 “The Era Before First Colonization”。措辞是作者提的（2026-12-10）。
  - **公网**：
    - 部署在 Cloudflare Pages，项目 `map-of-decolonization`（`https://map-of-decolonization.pages.dev`），用 `sh Code/tools/build-public.sh` 打包，再用 `npx wrangler pages deploy Code/dist --project-name map-of-decolonization --branch main` 上传。
    - 公开版设了 `window.MOD_PUBLIC`：没有 Lab，`index.html` 只负责跳转，没有 `?dev=1` 设计页。
    - 已绑定 `map.protofield.org`，还差 DNS：CNAME `map` → `map-of-decolonization.pages.dev`。
  - **iPad 竖屏**：`setUiScale` 在非手机且高 > 宽×1.05 时加 `.is-portrait`。故事卡片放到底部（`bottom: 112px`，最多 40%）。`Story.besideCard()` 在竖屏时把镜头留白放在卡片上方，第二幕的 `worldBeside` 也一样；提示条移到 `top: 232px`。
  - 引言标签的延时计时器在 `clearTags()` 里取消，修好了标签残留到下一张卡上的问题。
- **Find a territory**：桌面版移到左上角区域菜单下方（`.history-find`，`placePicker()`）；手机版仍在折叠图例的最上面。
- **第二幕图例**：保留分档、No data、未计入（措辞改为 “Before its first full year of independence”）、Settler-colonial state；UN 非自治领土一行只在 2025 年显示。删除 “Not in scope” 行和前宗主国配色：图例的宗主国色块、本土色带、国名旁的小方块和虚线旧帝国边界。数据来源移到右下角。
- **清理**：标题牌不再显示 SOURCE PREVIEW 印章。年份牌只显示一次日期，并写成 “31 December 1914”；只有年份的帧（1763、1826）和 Present 不另写日期。右下角改成来源署名，带链接：第一幕 “Map: CShapes 2.1 (GW) · CC BY-NC-SA 4.0”，第二幕 “Data: IMF IMTS · goods exports, 1960–2025”。提示条改为 “Select a territory to see who ruled it.”
- **测试**：`historical-map.mjs` 按新卡片、新图例和署名改写了断言。
- **待作者**：上面这些界面措辞，以及定居殖民说明第二段的时态（只指出，未改）。作者批准后已把 “patterns remains” 改为 “patterns remain”。清单见 [documentation/UI_REVIEW_2026-12-10.md](documentation/UI_REVIEW_2026-12-10.md)。

## 2. 第二幕数据源与时间轴

作者已指定 [Trading Data.xlsx](outputs/act2-trade-20261201/Trading%20Data.xlsx) 作为第二幕的展示数据源。工作簿的 `Citation` 页将 IMF IMTS 列为出口额和世界出口总额的来源，并列出 1960 年加纳的档案核对来源。前端使用作者表中已经算好的出口占比，按实际年份读取。

| | 已确认方案 | 当前前端 |
|---|---|---|
| 数据 | `Trading Data.xlsx` 中作者已提供并核定的货物出口占比 | 已接入：`第二幕贸易数据.xlsx` 逐年页（与 Trading Data 的 2025、2004 一致），见 1.12 |
| 年份 | 主节点 1960 / 2008 / 2025，次级刻度 1975 / 1991，见工作簿 `Map Timeline` | 已按此实现，故事中逐年走动 |
| 叙事 | 倒带到 1960 后聚焦加纳，经过 2008 比较节点，2025 拉远到全球 | 已实现：加纳 → 1514 号决议 → 非洲法郎 → 2008 → 尼日尔 → 17 个领土 → 结尾 |
| 图例 | 固定色阶（文档写的是“固定色阶”；之前一版实现用的是分档），明确区分无数据和 0% | 工作簿五档（Very low – Very high），No data 与“未计入”分开；数据里没有核实 0%，该档自动隐藏 |
| 交互 | 点击国家，查看该年的占比 | 悬停显示当年占比和分档名 |

工作簿现有中间数据页是 `2004`，2008 的数值待作者提供。`1975` 和 `1991` 页的已保存数值目前与 `2025` 页一致，暂作视觉刻度。缺少已核定数值的年份使用无数据状态。接入时沿用 Atlas Plate 的单色墨水语言（见第 5 节）。

## 3. 目录

```
Map of Decolonization/
├── HANDOFF.md                本文
├── documentation/            提案、计划、分工、事件卡写作表（EVENT_CARD_WRITING_PLAN.md）
├── outputs/act2-trade-…/     第二幕贸易数据工作簿（作者负责）
├── Code/                     前端（静态网站，无需构建）
│   ├── index.html            分享入口：直接跳到 proto.html（保留查询参数）；加 ?dev=1 打开调试 hub
│   ├── proto.html            地图页本体：proto.html?theme=plate&act=1|2&year=1960&region=<id>&fly=1
│   ├── shared/core.js        引擎：状态、镜头、标记、卡片、时间轴、播放节奏、图例、倒带
│   ├── shared/historical-map.js  第一幕历史图层：逐帧加载、配色、时期名称、切帧动画、领土卡、Lab 面板
│   ├── shared/core.css       结构样式和手机布局的默认值
│   ├── shared/demo-data.js   ⚠️ 全部演示数据：关键帧、Power A–E、1960 归属、区域、事件、第二幕占比
│   ├── shared/themes.js      风格注册表（现在只有 plate）
│   ├── shared/THEME_API.md   风格接口、DOM 结构和交互约定
│   ├── themes/plate/         选定风格：theme.js、theme.css、textures.js（纸纹）
│   ├── themes/_archive/      未选中但保留的风格：atlas、gazetteer、theatre、lantern（不加载，可取材）
│   ├── data/world.topo.json  底图：Natural Earth 50m，按 ADM0_A3 合并，241 个单元，去掉南极洲
│   ├── data/act1-frames.json 第一幕登记：十帧文件、12 个帝国配色、时期名称、显示名、定居殖民、标签点（review:true 的待核）
│   ├── data/act1/            十帧来源核对图层（生成文件，不要手改）和 review/<year>.json 待核清单
│   ├── tools/serve.py        本地预览服务器（不缓存）
│   ├── tools/act1/           从 MapRefer/ 生成十帧的脚本
│   ├── tools/act2/           从第二幕工作簿生成 act2-trade.json
│   ├── data/act2-trade.json  第二幕逐年占比（生成文件，不要手改）
│   ├── data/act2-story.json  第二幕故事：作者正文（逐字）和前端镜头设置
│   ├── shared/act2.js        第二幕：贸易配色、悬停、领土标记、故事模式
│   ├── vendor/               d3、topojson-client、自托管字体（不依赖外网）
│   ├── tests/flow.mjs        端到端测试（演示层流程 + 分享入口和播放节奏）
│   ├── tests/historical-map.mjs、tests/act1-frames.mjs  第一幕历史图层测试
│   ├── tests/act2.mjs        第二幕：数据配色、图例、故事逐字比对、两幕交接
│   └── COMPARISON.md         风格来源、已知问题、AI 协助记录
├── MapRefer/                 原始地图包和参考史料（不进 git，见第 8 节）
└── Reading/                  课程阅读 PDF（不进 git，版权材料）
```

## 4. 运行与测试

当前验收范围（作者决定）：预览、开发和验收以桌面版为准。手机预览关闭。

```bash
python3 Code/tools/serve.py
```

然后打开 http://127.0.0.1:5173/ 。`serve.py` 和 `python3 -m http.server` 一样，只是每个响应都带 `Cache-Control: no-cache`。不用它的话，浏览器会继续用缓存里的旧 `core.js` / `core.css`，新旧代码混在一起：地图上满是大黑点、地名叠在一起，或者退回旧的 Demo 图。如果某台浏览器之前用旧服务器打开过，先强制刷新一次（Mac：Cmd+Shift+R）。

测试第一次运行前先装依赖。Playwright 用本机的 Google Chrome，不用另外下载浏览器：

```bash
cd Code && npm install
```

```bash
cd Code && node tests/flow.mjs --out /tmp/flow-out
```

- 测试覆盖桌面 1440×900 和手机 390×844。演示层流程每种 27–28 项：点地面飞入、点标记开卡、卡片不挡标记、关卡后留在局部视角、返回世界、全程年份不变、在世界视图点事件点能飞入、第二幕图例，并估计飞行帧率。
- 截图写进 `--out` 指定的目录。
- 不加参数时测试注册表里的全部风格。要通过公网地址测试，加 `--base <url>`。如果本机 DNS 还没更新，加 `CHROME_ARGS="--host-resolver-rules=MAP <host> <ip>"`。
- `flow.mjs` 的前两组用 `&history=0` 打开，测演示层引擎流程；后两组（desktop-entry、phone-entry）从分享入口打开，测 1763 开场、每帧停留时长、领土卡暂停、方向键、拖动、手机图例和倒带进第二幕。
- 第一幕历史图层另有两份测试：`node tests/historical-map.mjs --out <dir>`（合成图层、键盘焦点、加载失败）和 `node tests/act1-frames.mjs --out <dir>`（十帧、切帧、拖动、小岛点击、手机遮挡、第二幕往返、减少动态效果）。

## 5. 架构要点

- **引擎和风格分开。** 状态、镜头、点击逻辑、卡片定位都在 `core.js`。风格只负责配色、纹理、字体和动效节奏，接口写在 `THEME_API.md`。
- **Atlas Plate 包装了几个引擎方法。** 它用自己的版本替换了 `regionTransform`（落位取景）、`positionCard`（卡片选边）、`ensureCardRoom`（手机卡片位置）和 `setHover`。改引擎里这几个方法时，要同时检查 `themes/plate/theme.js` 里的包装是否还对得上。
- **海色随年份变化**：在 theme.js 里，按真实年份做 Lab 插值，1763 是 #d4ddd3，1960 约 #7c99a5，2025 是 #5f8496，通过 CSS 变量在 0.8 s 内过渡。这依赖 CSS `@property`，旧浏览器会直接跳色。
- **选中区域的聚光**（取自 Lantern）：地图空间里有一层深褐色罩子，中间挖出区域形状的洞。飞行进行到约 80% 时，区域外沿描出洋红光边，标记依次出现。
- **配色语言**：第一幕用五色水彩，独立地区是纸色。第二幕用单色墨水色阶，占比 25% 以上叠线纹；0% 是纸色加虚线轮廓，No data 用交叉线，定居殖民用洋红斜线，两幕通用。
- **区域**：在 `demo-data.js` 的 `REGIONS` 里，用 Natural Earth 的 SUBREGION 分组，`include` 和 `exclude` 做例外。最近的调整：拆出 Russia & Central Asia（含蒙古）和 East Asia（含越南）。`bbox` 决定落位时的镜头框。

## 6. 接入真实资料要改哪里

| 资料 | 现在 | 要改成 |
|---|---|---|
| 第一幕各帧归属 | 十帧都有来源核对版（见 1.1 节），逐项待核清单在 `Code/data/act1/review/` | 作者核定几何、当时名称、政治状态和管理方；改数据请改 `Code/tools/act1/*.mjs` 的规则表后重新生成，不要手改生成文件 |
| 管理方 | 演示图沿用 Power A–E。历史图层按目录的管理方 ID 上色 | 在 `Code/data/act1-frames.json` 的 `powers` 登记管理方，前端保持跨帧颜色一致 |
| 事件 | 29 个虚构事件（`EVENTS`） | 14 张主卡，字段沿用 `id, regionId, title, short, date, place, lon, lat, kind, body[], source`。写作表见 `documentation/EVENT_CARD_WRITING_PLAN.md` |
| 第二幕 | 演示值 | 见第 2 节 |
| 定居殖民 | `SETTLER` 里的 4 国 | 作者确认范围 |
| 文案 | 界面上的提示语 | 引言、操作说明、署名和出处入口，现在都还没做 |

### 第一幕历史图层格式

把核定的图层存到 `Code/data/`，并在 `Code/data/act1-frames.json` 的 `frames` 中用显示年份指向相对文件名，例如 `"1960": "act1/1960.geojson"`。`powers` 接收 `{id, name, color?}`，每帧沿用相同 ID。

`1960` 当前指向 `act1/1960-cshapes-review.geojson`。这张核对图按 CShapes 原始记录的起止日期截取 1960-12-31，保留 164 个来源单位的几何、名称和状态，按原始管理方代码着色。预览中的地名、边界和状态遵循该来源，待作者核定和补充。GeoJSON 增加了展示字段和来源信息，数据沿用原许可。 [ETH CShapes 2.1](https://icr.ethz.ch/data/cshapes/beta.html) · [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)

- GeoJSON 根节点是 `FeatureCollection`，包含 `snapshotDate` 和 `source: {label, url?}`。每帧显示实际快照日期及来源。
- 每个 `Polygon` 或 `MultiPolygon` 的 `properties` 包含唯一的 `id`、当时的英文 `name`、`status` 和 `administeringPower`。独立地区填 `status: "independent"`，待核定地区填 `status: "unknown"`。有管理方时使用 `powers` 里的 ID。
- 可选 `statusLabel` 提供状态的完整显示名，`label: [lon, lat]` 指定标签锚点，`regionId` 对应前端已有的区域镜头，`source: {label, url?}` 标明领土自己的来源，`settler: true` 显示纹理。
- 所有领土都可从图例下的 `Find a territory` 选到。地图上重叠的文字会用点位表示，放大后可显示更多地名。
- 2026-12-02 起的扩展字段：根节点 `snapshotPrecision`（`day` / `year`）、可选 `snapshotLabel`（界面用它代替裸年份，如 Present）、`source.file` / `source.version`、`coverage.note`；单位上 `homeOf`（宗主国本土）、`geomKey`（来源几何记录的身份）、`sourceRecord`（来源记录的简短描述）、`small`、`review`。`act1-frames.json` 的 `frames` 可写文件名、`{file}` 或 `{pending: "原因"}`；登记为 pending 或没有登记的第一幕年份显示 “Source pending”，不显示演示颜色。

## 7. 已知问题和引擎改进清单

已知问题：
- 手机上的世界视图里，地区名很小、挤在一起。作者要求暂时不减少地图上的文字，所以没有隐藏。
- 手机画面裁掉了阿拉斯加尖端、夏威夷和斐济，拖动地图可以看到。
- 卡片有时会盖住被点亮区域的一部分；手机非洲区域开卡时盖住南部非洲（见 1.6 节）。
- 在手机的加勒比视图里，标记名和 “Caribbean Sea” 重叠。
- 1960 年以后，浅色海名靠底下的衬底才能保持足够对比度。

几个风格的实现都提到希望引擎提供的钩子：
- 落位取景钩子；
- 能看到其他标记和面板的卡片选边钩子；
- 手机卡片停靠钩子；
- 飞行进度回调，现在是用定时器在 80% 处触发；
- 悬停钩子；
- 由引擎直接给出合并后的区域外轮廓；
- `setAct` 改年份时补发 `year` 事件；
- 用 `?region=` 直接落位时，也触发飞行开始和结束的回调。

## 8. Git

- 仓库在项目根目录，于 2026-12-01 初始化。还没有远端，也没有推送。
- 提交沿革：`0c445d1` 是第一轮原型，`4b4a6bc` 接入第一幕十帧，`0b5e57f` 是 1.3 节的视觉调整。2026-12-09 按作者要求，将 Claude 分支及已验收的桌面预览更新快进合并到本地 `main`。审阅截图留在共享目录。提交前先用 `git status` 看一遍。
- 提交署名用 `Thomas Liu <93780481+CreeperThomas@users.noreply.github.com>`。
- 不纳入版本库的内容：`Code/node_modules/`（`npm install` 可以恢复）、`Reading/`（课程 PDF 有版权，其中一份来自 Anna's Archive，不要放进可能公开的仓库）、`MapRefer/`（66 MB 第三方原始数据，含一个 47 MB 的 zip；需要时可以单独决定是否纳入）、Excel 锁文件 `~$*.xlsx`、`.DS_Store`。
- 前端里的 `data/world.topo.json` 是从 `MapRefer/map-sources/natural-earth-50m` 生成的，命令是 mapshaper：dissolve2 ADM0_A3，simplify 14%，去掉南极洲。

## 9. 公网预览

- 当前预览（2026-12-02）：https://thomass-mac-mini.tail00df1d.ts.net:8443/proto.html?theme=plate ，由作者 Mac mini 上的 Tailscale Funnel 转发到本机 `serve.py`（5173）。这台机器关机或 `serve.py` 停了就打不开；接手人换机器时用下面的 Cloudflare 办法或 GitHub Pages。

- 之前的临时 Cloudflare 快速隧道（`directly-mike-img-limousines.trycloudflare.com`）已经停了，链接现在打不开（530）。快速隧道每次启动地址都会变。
- 要重新开：先运行 `python3 Code/tools/serve.py`，再另开一个终端运行下面的命令，终端里会打出新的 `https://….trycloudflare.com` 地址。`~/.cloudflared/config.yml` 是另一个隧道的配置，会让快速隧道返回 404，所以要用一份空配置启动：

```bash
: > /tmp/empty-cloudflared.yml && cloudflared tunnel --config /tmp/empty-cloudflared.yml --no-autoupdate --url http://127.0.0.1:5173
```

- 要固定链接，可以改用 GitHub Pages，只发布 `Code/` 里的静态文件。

## 10. AI 协助记录

前端的引擎、风格、预览入口和测试都由 AI 协助编写。详情和提交时的标注口径见 `Code/COMPARISON.md` 末尾。史实、数据和文案由作者负责。
