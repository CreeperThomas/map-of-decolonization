# 交接说明 · Map of Decolonization 前端

更新：2026-12-01。本文写给接手前端的人（作者本人或 Codex）。
项目计划见 [documentation/PROJECT_PLAN.md](documentation/PROJECT_PLAN.md)，分工和排期见 [documentation/ACTION_PLAN.md](documentation/ACTION_PLAN.md)。

## 1. 现在做到哪了

- 第一轮设计探索做完了。八套风格里，作者选了一个方向，合并成 **Atlas Plate**（`Code/themes/plate/`）。说明见 [Code/COMPARISON.md](Code/COMPARISON.md)。
- 两幕的交互已经能跑通，用的是虚构的 Demo data，包括：世界视图点击飞入区域、点标记开卡、关卡后留在局部视角、返回世界、时间轴播放和拖动、切换幕次、“Is it over?” 倒带到 1960、两幕图例、定居殖民纹理，以及手机上的底部卡片。
- 还没有接入任何真实资料：第一幕的 10 帧地图、14 张事件卡、第二幕贸易数据都还是演示数据。

## 2. ⚠️ 需要先对齐的一件事：第二幕

`ACTION_PLAN.md` 里的“第二幕展示方案（已确认）”和现在的前端不一致：

| | 已确认方案 | 当前前端 |
|---|---|---|
| 数据 | IMF IMTS 货物出口占比，来自 `outputs/act2-trade-20261201/第二幕贸易数据.xlsx` | 演示值，`statusFor()` 用哈希生成 |
| 年份 | 1960–2025 逐年 | 关键帧 1960 / 1975 / 1991 / Present |
| 叙事 | 倒带到 1960 后聚焦加纳（31.24%）→ 2025 年加纳约 0.95% → 拉远到全球，标出伯利兹 38.89% → 停在 2025 年，开放时间轴 | 倒带到 1960 后继续自动播放 |
| 图例 | 固定色阶（文档写的是“固定色阶”；之前一版实现用的是分档），明确区分无数据和 0% | 连续墨水色阶，加 0% 和 No data |
| 交互 | 点击国家，查看该年的占比 | 没有 |

12 月 1 日晚，曾有另一个进程把 IMF 数据接进了共用引擎：加了 `data/trade-data.js`、`ACT2_KEYFRAMES` 和 `TRADE_BANDS`，还有加纳聚焦和国家信息框。20:36 这些改动又被撤回，引擎回到演示版。原因不明。接手时请先确认：第二幕是按已确认方案重做，还是先保留演示版。如果重做，配色应沿用 Atlas Plate 的单色墨水语言（见第 5 节）。

## 3. 目录

```
Map of Decolonization/
├── HANDOFF.md                本文
├── documentation/            提案、计划、分工、事件卡写作表（EVENT_CARD_WRITING_PLAN.md）
├── outputs/act2-trade-…/     第二幕贸易数据工作簿（作者负责）
├── Code/                     前端（静态网站，无需构建）
│   ├── index.html            预览入口（只剩一套风格时自动简化）
│   ├── proto.html            地图页本体：proto.html?theme=plate&act=1|2&year=1960&region=<id>&fly=1
│   ├── shared/core.js        引擎：状态、镜头、标记、卡片、时间轴、图例、倒带
│   ├── shared/core.css       结构样式和手机布局的默认值
│   ├── shared/demo-data.js   ⚠️ 全部演示数据：关键帧、Power A–E、1960 归属、区域、事件、第二幕占比
│   ├── shared/themes.js      风格注册表（现在只有 plate）
│   ├── shared/THEME_API.md   风格接口、DOM 结构和交互约定
│   ├── themes/plate/         选定风格：theme.js、theme.css、textures.js（纸纹）
│   ├── themes/_archive/      未选中但保留的风格：atlas、gazetteer、theatre、lantern（不加载，可取材）
│   ├── data/world.topo.json  底图：Natural Earth 50m，按 ADM0_A3 合并，241 个单元，去掉南极洲
│   ├── vendor/               d3、topojson-client、自托管字体（不依赖外网）
│   ├── tests/flow.mjs        端到端测试
│   └── COMPARISON.md         风格来源、已知问题、AI 协助记录
├── MapRefer/                 原始地图包和参考史料（不进 git，见第 8 节）
└── Reading/                  课程阅读 PDF（不进 git，版权材料）
```

## 4. 运行与测试

```bash
python3 -m http.server 5173 --bind 127.0.0.1 --directory Code
```

然后打开 http://127.0.0.1:5173/ 。

测试第一次运行前先装依赖。Playwright 用本机的 Google Chrome，不用另外下载浏览器：

```bash
cd Code && npm install
```

```bash
cd Code && node tests/flow.mjs --out /tmp/flow-out
```

- 测试覆盖桌面 1440×900 和手机 390×844，每种 26 项检查：点地面飞入、点标记开卡、卡片不挡标记、关卡后留在局部视角、返回世界、全程年份不变、在世界视图点事件点能飞入、第二幕图例，并估计飞行帧率。
- 截图写进 `--out` 指定的目录。
- 不加参数时测试注册表里的全部风格。要通过公网地址测试，加 `--base <url>`。如果本机 DNS 还没更新，加 `CHROME_ARGS="--host-resolver-rules=MAP <host> <ip>"`。
- 当前结果：plate 在桌面和手机上各 26/26，飞行约 50 fps。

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
| 第一幕各帧归属 | 只有一张 `ADMIN_1960`，所有年份都显示这一层 | 每个关键帧一张“国家 id → 管理方”的表，或者每帧一套 GeoJSON。1763、1826 的边界和现代国界对不上，需要每帧一套几何，`core.js` 的 `buildMap` 和 `applyColors` 要支持按帧切换图层，并在帧之间淡化 |
| 管理方 | 虚构的 Power A–E | 真实宗主国名单和配色。配色在 `themes/plate/theme.js` 的 palette 里 |
| 事件 | 29 个虚构事件（`EVENTS`） | 14 张主卡，字段沿用 `id, regionId, title, short, date, place, lon, lat, kind, body[], source`。写作表见 `documentation/EVENT_CARD_WRITING_PLAN.md` |
| 第二幕 | 演示值 | 见第 2 节 |
| 定居殖民 | `SETTLER` 里的 4 国 | 作者确认范围 |
| 文案 | 界面上的提示语 | 引言、操作说明、署名和出处入口，现在都还没做 |

## 7. 已知问题和引擎改进清单

已知问题：
- 手机上的世界视图里，地区名很小、挤在一起。作者要求暂时不减少地图上的文字，所以没有隐藏。
- 手机画面裁掉了阿拉斯加尖端、夏威夷和斐济，拖动地图可以看到。
- 卡片有时会盖住被点亮区域的一部分。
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
- 不纳入版本库的内容：`Code/node_modules/`（`npm install` 可以恢复）、`Reading/`（课程 PDF 有版权，其中一份来自 Anna's Archive，不要放进可能公开的仓库）、`MapRefer/`（66 MB 第三方原始数据，含一个 47 MB 的 zip；需要时可以单独决定是否纳入）、Excel 锁文件 `~$*.xlsx`、`.DS_Store`。
- 前端里的 `data/world.topo.json` 是从 `MapRefer/map-sources/natural-earth-50m` 生成的，命令是 mapshaper：dissolve2 ADM0_A3，simplify 14%，去掉南极洲。

## 9. 公网预览

- 现在有一个临时的 Cloudflare 快速隧道：https://directly-mike-img-limousines.trycloudflare.com/ 。这台 Mac、本地服务和隧道都开着时才能访问，重启后地址会变。
- 注意：`~/.cloudflared/config.yml` 是另一个隧道的配置，会让快速隧道返回 404。所以这次是用一份空配置单独启动的，命令是 `cloudflared tunnel --config <空文件> --url http://127.0.0.1:5173`。
- 要固定链接，可以改用 GitHub Pages，只发布 `Code/` 里的静态文件。

## 10. AI 协助记录

前端的引擎、风格、预览入口和测试都由 AI 协助编写。详情和提交时的标注口径见 `Code/COMPARISON.md` 末尾。史实、数据和文案由作者负责。
