# 设计方向：Atlas Plate（第一轮后选定）

预览：`Code/index.html`。启动方法：在项目根目录运行 `python3 -m http.server 5173 --bind 127.0.0.1 --directory Code`，然后打开 http://127.0.0.1:5173/ 。
风格代码在 `themes/plate/`，引擎接口见 `shared/THEME_API.md`。

## 来源

| 来自 | 内容 |
|---|---|
| 1 Atlas of Realms（底） | Equal Earth 投影；国界层级（帝国之间粗墨线，帝国内部虚线，第二幕标出前宗主国边界）；约 1.4 s 的镜头；落位取景；卡片选边；手机底部弹层 |
| 2 Gazetteer | 字体（Old Standard TT / IM Fell English / Libre Caslon）；第一幕水彩色；第二幕单色墨水色阶，占比 25% 以上叠线纹；0% 用虚线轮廓，No data 用交叉线；定居殖民用洋红斜线；细墨线经纬网；纸面面板；洋红编号标记 |
| 5 Lantern | 选中区域时的聚光：区外压一层深褐色罩子，罩子跟着镜头移动；飞行最后约 20% 时，区域外沿描出洋红光边，标记依次出现 |

## 新做的部分

- **海色随年份变化**：1763 是 2 的浅灰绿（#d4ddd3），Present 是 1 的深蓝（#5f8496），1960 约为 #7c99a5。两幕里同一年份的海色相同。海名的颜色会跟着深浅切换。
- **去掉的东西**：地形肌理、山影、罗盘、角花、标签绶带。
- **统一节奏**：字号分 5 级；动效时长统一为悬停 150 ms、卡片 250 ms、飞行 1.4 s、海色 0.8 s。
- **按要求没做**：不减少同时出现的文字；“Demo data · every year…”那行字留在原位。

## 地区调整（`shared/demo-data.js`）

- 原来的 Russia, Central & East Asia 拆成两个区域：
  - **Russia & Central Asia**：俄罗斯、中亚五国、蒙古。
  - **East Asia**：中国、日本、朝鲜半岛、台湾、港澳、越南。
- 越南移出 Southeast Asia。

## 归档与删除

- **已删除**：Field Archive、Dot Matrix、Strategic Room（第一轮另删了 South Up）。
- **已归档**：`themes/_archive/` 下的 atlas、gazetteer、theatre、lantern。它们不在入口里加载，代码保留，可以随时恢复。

## 测试

运行 `node tests/flow.mjs`，桌面和手机各通过 26 项，飞行时约 50 fps。

## 已知问题

- 手机上的世界视图里，地区名很小，而且挤在一起（按要求没有隐藏文字）。
- 手机画面裁掉了阿拉斯加尖端、夏威夷和斐济；拖动地图可以看到。
- 1960 年以后，浅色海名靠底下的衬底才能保持足够对比度。
- 卡片有时会盖住被点亮区域的一部分。
- 在手机的加勒比视图里，标记名和 “Caribbean Sea” 重叠。
- 海色的 0.8 s 渐变依赖 CSS `@property`，旧浏览器会直接跳到新颜色。

## AI 协助记录（供提交时标注）

本目录下的前端代码都由 AI 协助编写，包括引擎、风格（第一轮共做了 8 套，选定后合并为 Atlas Plate）、预览入口和测试脚本。地图几何取自 Natural Earth 50m（公有领域）。事件、Power A–E 和第一幕的归属都是虚构的演示数据。
