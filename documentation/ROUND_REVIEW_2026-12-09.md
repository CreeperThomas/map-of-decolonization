# 本轮改动挑选清单（2026-12-09，AI 协助）

本轮改动都还在工作区，没有提交、合并或推送。逐项看过后，告诉我哪些保留、哪些撤回或另改。更细的记录在 HANDOFF 1.8、1.9 节。

## 预览入口

- 公网（作者 Mac mini，Tailscale Funnel）：https://thomass-mac-mini.tail00df1d.ts.net:8443/proto.html?theme=plate
- 本机：http://127.0.0.1:5173/proto.html?theme=plate
- Lab 预览：在网址后加 `&lab=1`，或者在页面上按 L。奥斯曼草稿和候选轮廓只在 Lab 里显示。
- 直达某年或某区域：网址后加 `&year=1914`、`&region=north-africa`；进第二幕加 `&act=2`。
- 手机效果：用手机打开公网地址，或者在桌面浏览器开发者工具里切到 390×844。

截图在共享目录：

- 本轮界面改动：`review-screenshots/2026-12-09-round/`
- 奥斯曼图层：`review-screenshots/2026-12-09-ottoman/`（附 README）

## A. 你自行决定的交互（重点挑）

| # | 改了什么 | 在哪里看 | 怎么操作 | 截图 |
| --- | --- | --- | --- | --- |
| A1 | **桌面卡片上移**：所选领土有 40% 以上会被右下角卡片盖住时，卡片改放到 Act 按钮下方，顶边贴在按钮下 10 px | 第一幕区域视图 | `&year=1960&region=southeast-asia`，点巴布亚新几内亚 | `review-screenshots/2026-12-09-round/01-desktop-card-raised-png-1960.png` |
| A2 | **手机第二幕打开图例时移镜头**：把本区编号标记移到区域横幅和图例之间，放不下才缩小；收起图例回到原画面，期间拖动或缩放过就不回 | 手机，第二幕区域 | `&act=2&year=1975&region=west-africa`（或 `east-africa`），点 Legend，再点 Hide legend | `review-screenshots/2026-12-09-round/06-phone-act2-west-africa-legend-closed.png`、`…-legend-open.png`；`east-africa` 同名两张 |
| A3 | **切年晕染**：同时晕染上限从 80 块降到 40 块，其余直接淡入；只有最大的 12 块保留模糊边，小块改用共享渐变边；变化轮廓的光晕合成一组。同源切帧从 14–23 fps 提到 31–43 fps | 第一幕任意同源相邻两年 | 停在 1763，按 → 到 1826；或 1914 → 1923 | `review-screenshots/2026-12-09-round/04-desktop-spread-mid-1763-1826.png`、`04-desktop-spread-mid-1914-1923.png`（转场中途） |
| A4 | **手机关卡保留缩放**：开卡前后捏合缩放过，关卡回到读者自己的画面，不再弹回区域默认取景 | 手机，第二幕区域 | 进 West Africa，捏合放大，点标记开卡，再关卡 | 无 |
| A5 | **收尾或倒带中按 Act II**：跳到 1960 并继续播放（原来会落到 Present 或 1991）。按 Act I 则停在收尾当时的位置 | 第一幕自动播放末尾 | 按 Play，等到 “Is it over?” 或倒带时按 Act II | 无 |
| A6 | **飞行中点别的区域**：镜头改飞新点的领土所在区域，再开它的卡 | 第一幕世界视图 | 点阿尔及利亚，飞行途中马上点印度 | 无 |
| A7 | **区域内 Tab 和方向键只停画面内的领土**；第二幕不在本区的标记不进 Tab 顺序 | 区域视图，用键盘 | `&region=north-africa`，按 Tab，再按方向键 | 无 |
| A8 | **第二幕进入只属第一幕的区域**（North Africa、Central Africa 等）：按区域画框判断哪些国名和标记算本区。北非因此也算进以色列、约旦等，但在桌面上被地名避让规则藏掉了 | 第二幕 | `&act=2&year=1975&region=north-africa` | `review-screenshots/2026-12-09-round/05-desktop-act2-north-africa.png` |
| A9 | **All Africa 总览提示**：改为 “Choose a mark, or any land, to fly into that part of the atlas.” 成员区域的标记可以用 Tab 选中 | 第二幕 All Africa | `&act=2&year=1975&region=africa` | `review-screenshots/2026-12-09-round/05-desktop-act2-all-africa.png` |
| A10 | **名单分隔符**：从 `, ` 改为 ` · `，因为有些来源名称自带逗号 | 第一幕图例名单 | 悬停或点按 1914 的 United Kingdom 图例键 | `review-screenshots/2026-12-09-round/03-desktop-legend-list-1914-uk.png`、`03-phone-legend-list-1914-uk.png` |
| A11 | **手机 Russia & Central Asia 取景**：放大到约 2.63 倍（原约 1.59），北缘会露出一点空纸 | 手机 | `&year=1914&region=russia-central-asia` | `review-screenshots/2026-12-09-round/07-phone-russia-central-asia-frame.png` |
| A12 | **区域菜单长名称换行**：不再截断。菜单宽度随名称变化，“World” 很窄 | 两端 | 手机选 East Africa & Indian Ocean | `review-screenshots/2026-12-09-round/08-phone-region-menu-long-name.png` |
| A13 | **名单打开时按 Show changes**：先收起名单，让变化轮廓露出来 | 第一幕 | 1960 固定 France 名单，再按 Show changes | 无 |
| A14 | **手机名单首条**：名单接上奥斯曼一节时，隐藏 “No separately administered…” 一行，图层说明移到条目下面，首屏能看到第一条 | 手机 Lab | `&year=1914&region=west-asia&lab=1`，点 Ottoman Empire 图例键 | `review-screenshots/2026-12-09-ottoman/1914-phone-lab-west-asia.png` |

## B. 修复的问题（行为改正，一般不需要挑）

| # | 问题 | 怎么验证 | 截图 |
| --- | --- | --- | --- |
| B1 | 点地名文字或手机点按开卡时，关闭钮出现红色焦点框；点过图例键再按方向键也出现框。现在指针操作不画框，键盘操作照常画 | `&year=1914&region=north-africa`，点 “Egypt” 字样 | `review-screenshots/2026-12-09-round/02-desktop-label-click-no-focus-ring.png` |
| B2 | 鼠标开卡后换年，方向键改成在屏外领土间移动，年份卡住 | 西非 1914 点马里，连按 → | 无 |
| B3 | 图例名单无法用键盘滚动；换年闪没；关掉的名单在键盘换年后又弹出；Escape 要按两次 | 固定一个名单，按 Tab 进入、换年、按 Escape | 无 |
| B4 | 第二幕在第一幕区域里没有国名，没有可点的标记 | 同 A8 | 同 A8 |
| B5 | 每次换年卡 700–850 ms（第二轮期间自己引入的 `:has()` 选择器），已降到 12–103 ms | 快速连按方向键 | 无 |
| B6 | 手机 Lab：点地图关名单时，同一下误触刚展开的 Lab 按钮 | 手机 Lab 打开奥斯曼名单后点海面 | 无 |

## C. 奥斯曼行政图层（只在 Lab 显示）

| # | 内容 | 怎么看 | 截图 |
| --- | --- | --- | --- |
| C1 | **正式页隐藏全部待审草稿**：Ottoman 图例键只显示来源自带的名单，不画新线 | 不带 `lab=1`，悬停或点按 Ottoman Empire 图例键 | `review-screenshots/2026-12-09-ottoman/1763-desktop-main-page-world.png` 等，以及 `*-main-page-north-africa.png` |
| C2 | **北非三摄政**（1763、1826）：阿尔及尔、突尼斯、的黎波里保留各自的填色，触发奥斯曼图例键时各自用虚线勾出。说明为 “Local self-government · Nominal Ottoman suzerainty”。的黎波里伸进撒哈拉的部分在地图上标 “Saharan extent of the Cliopatria shape · pending review”，名单里也有同样提示 | `&year=1763&region=north-africa&lab=1`（或 1826），悬停或点按 Ottoman Empire 图例键 | `review-screenshots/2026-12-09-ottoman/1763-desktop-lab-north-africa.png`、`1826-desktop-lab-north-africa.png`、`1763-phone-lab-north-africa.png`、`1826-phone-lab-north-africa.png` |
| C3 | **1914 也门**：萨那只画位置点。“Aden (British)” 只作英国管辖的对照点。亚丁保护地条目不显示。没有画省界 | `&year=1914&region=west-asia&lab=1` | `review-screenshots/2026-12-09-ottoman/1914-desktop-lab-west-asia.png`、`1914-phone-lab-west-asia.png` |
| C4 | 摩尔达维亚、瓦拉几亚、克里米亚、拉古萨、1826 年埃及的虚线候选；帝国本体用实线 | `&region=europe&lab=1`，或世界视图 | `review-screenshots/2026-12-09-ottoman/*-lab-europe.png`、`*-lab-world.png` |

C2、C3 的截图来自本轮最终代码。C4 和 world 视图那几张拍于改措辞之前，名单里北非三摄政的说明还是旧的 “Autonomous province”，线条和位置没有变化。

## D. 待讨论（留到下一轮）

1. **历史旗帜**：仍沿用 HANDOFF 1.7 节审定的显示年份。对照图在 `documentation/FLAG_REFERENCES.md`、`FLAG_REFERENCES.csv` 和 `Code/data/flags/`，由另一会话整理，等你看完再换。
2. **待核的奥斯曼边界和分类**：33 条都是 `approved: false`，逐条问题见 HANDOFF 1.8 “待作者决定的地图问题” 和 `documentation/ACT1_TERRITORY_AUDIT.md` 末表。重点：
   - 的黎波里撒哈拉部分取多大；
   - 也门省界等同期图源；
   - 宰德高地、阿西尔、汉志、纳季德、科威特、卡塔尔怎么分类；
   - 1763、1826 帝国本体要不要挖掉自治区，穆哈、泽拉和柏培拉几段要不要隐藏；
   - 摩尔达维亚和瓦拉几亚的引文，克里米亚、拉古萨是否纳入，埃及的马萨瓦，塞尔维亚 1815–1833 年间的边界；
   - 每条说明的定稿正文。批准方式是把该条 `approved` 设为 `true`，`geometry.status` 设为 `approved`。
3. **第二幕真实数据**：事件、贸易份额和 Power A–E 仍是演示数据，要等真实资料再接入。
4. **快速拖动时间轴的卡顿**：首访一帧前仍有约 50–135 ms 的同步计算（标签测量、旗帜轮廓）；旗帜交叉淡化拖慢同源切帧（1914→1923 约 31 fps）。这部分要改 `history-flags.js`，建议和旗帜换图一起做。另外，海色过渡每帧重算整页样式，实测没有拉低帧率。
5. **手机 Lab 北非视图**：奥斯曼名单和 Lab 面板盖住大半个马格里布，要在地图上看三摄政的虚线，得先收起名单或拖动地图。正式页不受影响。
6. **手机第二幕手动打开图例**：现在用移镜头解决（A2）。也可以改成缩短图例，或者保持不动。
7. **用鼠标开卡后关卡，焦点回到 body**：第一次按 Tab 从页首开始。
8. **截图目录 `review-screenshots/` 要不要纳入 git**：目前没有纳入。

## 测试结果（2026-12-09，本机 Chrome，在 `Code/` 下运行，最终代码）

- `node tests/flow.mjs`：ALL PASS（desktop 27/27、phone 28/28、desktop-entry 30/30、phone-entry 40/40）
- `node tests/historical-map.mjs`：desktop、phone 都通过
- `node tests/act1-frames.mjs`：desktop 270/270、phone 255/255，全部通过
- 原始历史文件（`Code/data/act1/*.geojson`、`review/*.json`）与开工前的 sha256 一致；`MapRefer/` 没有改动。
