# 第一幕属地关联核查

2026-12-02。检查了当前十帧的 1,676 条地图单位记录及其 533 条管理方关联。同一地区在不同年份分别计数。核查范围是数据出处、快照日期与页面如何展示这些关联。逐地史实、版图和名称的发布审定由作者完成。

| 帧 | 地图单位 | 管理方关联 | 殖民地 | 保护国 | 委任统治 | 属地 | 占领 | 未核或有争议 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1763 | 129 | 14 | 14 | 0 | 0 | 0 | 0 | 0 |
| 1826 | 150 | 16 | 16 | 0 | 0 | 0 | 0 | 0 |
| 1914 | 151 | 95 | 70 | 22 | 0 | 0 | 3 | 0 |
| 1923 | 169 | 103 | 71 | 17 | 14 | 0 | 1 | 0 |
| 1945 | 169 | 101 | 65 | 18 | 11 | 0 | 7 | 0 |
| 1950 | 171 | 90 | 63 | 14 | 10 | 0 | 3 | 0 |
| 1960 | 164 | 54 | 38 | 9 | 5 | 0 | 2 | 0 |
| 1975 | 160 | 13 | 11 | 2 | 0 | 0 | 0 | 0 |
| 1991 | 172 | 7 | 7 | 0 | 0 | 0 | 0 | 0 |
| Present | 241 | 40 | 0 | 0 | 0 | 28 | 0 | 12 |
| **合计** | **1,676** | **533** | **355** | **82** | **40** | **28** | **16** | **12** |

## 核对结果

- **1763 与 1826**。30 条关联都匹配到 Cliopatria 原始单位及时间范围。项目用 `MemberOf` 归类 17 条，按名称归类 10 条，将公司归给所属管理方 3 条。表中的 “殖民地” 是项目的展示分类，原文件提供的是政体、聚合与成员字段。逐条规则可在两帧的 [1763 核查清单](../Code/data/act1/review/1763.json) 和 [1826 核查清单](../Code/data/act1/review/1826.json) 中查看。[Cliopatria 源项目](https://github.com/Seshat-Global-History-Databank/cliopatria)
- **1914 至 1991**。463 条关联全部和原始 CShapes 2.1 DBF 的 `gwcode`、记录起止日期、`status` 和 `ruledby` 匹配，记录范围覆盖各帧快照日期。其中 1923 年的 Danzig 是 `mandate`，原始 `ruledby` 为 0，管理身份留在来源的未指定状态。数据中的名称也可能是后来的通称，1914 年的 Ghana 就值得单独核对时期名称。[CShapes 项目](https://icr.ethz.ch/data/cshapes/)
- **Present**。40 条关联全部匹配 Natural Earth 原始行政单位与主权标识。图例悬停按现有状态列出有明确代码的属地，10 条未核和 2 条争议关联继续用原来的未核或争议状态。例子包括 Aruba、Greenland、Falkland Islands 和 British Indian Ocean Territory。此帧的来源是 Natural Earth 发布版本，和时间轴的位置是两个字段。[Present 核查清单](../Code/data/act1/review/present.json)

## 三个重点

- **萨丁王国**。1763 和 1826 有萨丁王国政体轮廓，两帧均没有管理方关联归给它。此前图例显示为 Italy，已改为 Kingdom of Sardinia。自 1914 帧起，原始 CShapes 连续代码下的 Italy/Sardinia 在地图和图例显示为 Italy，详情仍带来源名。意大利王国建立于 1861 年 3 月 17 日。[意大利众议院](https://www.camera.it/application/xmanager/projects/leg17/attachments/pubblicazione/pdfs/000/000/778/Montecitorio_ingl_def.pdf#page=6)
- **奥斯曼帝国**。1763、1826、1914 加入图例，悬停显示来源当期绘制的帝国范围。现有十帧没有其他单位的管理方为 `gw-640`。查过 Cliopatria 的两帧原始属性，Regency of Algiers、Beylik of Tunis、Karamanli Dynasty、Moldavia、Wallachia 和 1826 年的 Muhammad Ali Dynasty 均是独立记录，`MemberOf` 没有指向奥斯曼。如果作者要纳入宗主权、朝贡或自治关系，需要逐项核定关系类型及有效日期。1923 帧的来源名 Turkey (Ottoman Empire) 在界面显示为 Turkey，详情保留原名。[土耳其大国民议会](https://www.tbmm.gov.tr/history) 2026-12-02 起，`act1-frames.json` 在 `gw-640.homes` 中登记了 `clio-ottoman-empire` 和 `gw-640`（至 1922-10-31），页面因此绘制奥斯曼本土色块和图例行；这条映射取代 [1763 核查清单](../Code/data/act1/review/1763.json) 与 [1826 核查清单](../Code/data/act1/review/1826.json) 中 “homeOf is not set in this frame, so no homeland wash is drawn” 的说明（核查清单是原始审查层，不改动）。
- **苏联**。1923–1975 的苏联本体按 CShapes 单个单位展示。图例写 `Union territory (as mapped)`，1945 年另有两个来源编码为 `occupied` 的外部单位，列在 `Occupation` 之下。两种状态都可高亮，列表分别标明。未来如果有作者核定的加盟共和国边界和专题说明，可以加入可选图层。波罗的海的纳入涉及承认争议，发布时应保留来源口径。[CShapes 项目](https://icr.ethz.ch/data/cshapes/) · [1940 年美国国务院声明](https://history.state.gov/historicaldocuments/frus1940v01/d412)

## 待作者核定：奥斯曼相关单位

下列单位在 Cliopatria 原始层中均为 `status: independent`，没有 `administeringPower`，`MemberOf` 也不指向奥斯曼。页面目前不把它们列进奥斯曼的属地名单。“候选关系” 只是待核方向，不是结论；每行都需要作者确认关系类型、有效日期和引用来源后再加入。

| 帧 | 单位（项目 id） | 来源记录范围 | 候选关系（待核） | 待确认 |
| --- | --- | --- | --- | --- |
| 1763 | Regency of Algiers (`clio-regency-of-algiers`) | 1706–1791 | 名义宗主 / 自治省 | 关系、日期、来源 |
| 1763 | Beylik of Tunis (`clio-beylik-of-tunis`) | 1706–1793 | 名义宗主 / 自治省 | 关系、日期、来源 |
| 1763 | Karamanli Dynasty (`clio-karamanli-dynasty`) | 1713–1793 | 名义宗主 / 自治省 | 关系、日期、来源 |
| 1763 | Principality of Moldavia (`clio-principality-of-moldavia`) | 1713–1768 | 附庸 / 朝贡 | 关系、日期、来源 |
| 1763 | Principality of Wallachia (`clio-principality-of-wallachia`) | 1741–1771 | 附庸 / 朝贡 | 关系、日期、来源 |
| 1763 | Crimean Khanate (`clio-crimean-khanate`) | 1738–1768 | 附庸（候选，未断言） | 是否纳入、关系、日期、来源 |
| 1826 | Regency of Algiers (`clio-regency-of-algiers`) | 1792–1829 | 名义宗主 / 自治省 | 关系、日期、来源 |
| 1826 | Beylik of Tunis (`clio-beylik-of-tunis`) | 1794–1884 | 名义宗主 / 自治省 | 关系、日期、来源 |
| 1826 | Karamanli Dynasty (`clio-karamanli-dynasty`) | 1794–1835 | 名义宗主 / 自治省 | 关系、日期、来源 |
| 1826 | Muhammad Ali Dynasty (`clio-muhammad-ali-dynasty`) | 1822–1833 | 自治省（埃及） | 关系、日期、来源 |
| 1826 | Principality of Moldavia (`clio-principality-of-moldavia`) | 1814–1827 | 附庸 / 朝贡 | 关系、日期、来源 |
| 1826 | Principality of Wallachia (`clio-principality-of-wallachia`) | 1815–1827 | 附庸 / 朝贡 | 关系、日期、来源 |
| 1826 | Principality of Serbia (`clio-principality-of-serbia`) | 1815–1848 | 自治公国（候选，未断言） | 是否纳入、关系、日期、来源 |

## 待作者核定：1914 时期名称

CShapes 2.1 在 1914 帧给出的名称有些是后来的国名，现在原样出现在地图标签、详情卡和图例属地名单里。项目没有替换这些名称；如需时期名称，请作者逐项确认后按 `gw-365` 的方式写进 `displayNames`（`review: true`）。

| 项目 id | 来源名（1914 帧） | 来源记录 | 待确认的时期名称 |
| --- | --- | --- | --- |
| `gw-452` | Ghana | gwcode 452 · 1898-06-14→1956-03-05 · colony · ruledby 200 | 是否显示为 Gold Coast |
| `gw-551` | Zambia | gwcode 551 · 1911-08-18→1953-07-31 · colony · ruledby 200 | 是否显示为 Northern Rhodesia |
| `gw-552` | Zimbabwe (Rhodesia) | gwcode 552 · 1900-01-29→1953-07-31 · colony · ruledby 200 | 是否显示为 Southern Rhodesia |
| `gw-780` | Sri Lanka (Ceylon) | gwcode 780 · 1886-01-01→1948-02-03 · colony · ruledby 200 | 是否显示为 Ceylon |
| `gw-572` | Swaziland (Eswatini) | gwcode 572 · 1902-08-07→1968-09-05 · colony · ruledby 200 | 是否显示为 Swaziland |
| `gw-432` | Mali | gwcode 432 · 1913-04-23→1919-02-28 · colony · ruledby 220 | 当期法属单位名称 |
| `gw-434` | Benin | gwcode 434 · 1898-06-14→1960-07-31 · colony · ruledby 220 | 是否显示为 Dahomey |
| `gw-436` | Niger | gwcode 436 · 1905-01-01→1926-12-27 · colony · ruledby 220 | 当期法属单位名称 |
| `gw-437` | Cote D'Ivoire | gwcode 437 · 1902-03-20→1932-09-04 · colony · ruledby 220 | 拼写与当期名称 |

同类问题也可能出现在 1923–1960 帧，作者确认规则后可以按同一方式批量处理。

## 待作者核定：显示用标签点（2026-12-02 修复）

| 项目 id | 帧 | 处理 | 待确认 |
| --- | --- | --- | --- |
| `gw-640` | 1914（`to: 1922-10-31`） | CShapes 单位的陆地中心落在叙利亚、紧挨塞浦路斯圆点，地图上始终写不下 "Ottoman Empire"。`labelPoints` 把名称放到安纳托利亚中部 [33.5, 39.4]，只改名称和本土圆点的位置，几何、状态与来源 label 不变。世界视图里希腊、保加利亚等巴尔干名称因此更常收成圆点。 | 位置是否可接受 |

`labelPoints` 规则现在优先于陆地中心（此前陆地中心优先，`gw-365` 1923–1991 的 [90, 56] 规则实际未生效；现在苏联名称按作者 2026-12-02 的说明写在 [90, 56]）。

## 四组政体逐帧复核（2026-12-08）

以下按时间轴的十个快照核对普鲁士／德国、萨丁／意大利、俄罗斯／苏联和奥斯曼／土耳其。1763–1991 按各帧快照日核对。Present 用 Natural Earth 5.1.1 的 2022 发布版本，来源未注明统一的地图时点。逐帧核的是管理关系与已发现的来源缺口，供作者审定。旗帜栏只列这四组政体。按 2026-12-09 作者调整的规则，1914 前的本土旗和填色取决于当帧是否有海外属地。

| 帧 | 普鲁士／德国 | 萨丁／意大利 | 俄罗斯／苏联 | 奥斯曼／土耳其 | 显示的旗帜 |
| --- | --- | --- | --- | --- | --- |
| 1763 | 普鲁士在这一帧没有仍管理的海外殖民地。勃兰登堡–普鲁士在西非的据点已于 18 世纪初转手。 | 萨丁王国没有可核实的殖民属地。萨丁岛是王国构成领土。 | 西伯利亚已有沙俄的陆上殖民。此时阿留申一带也有俄商殖民活动，长期驻地及俄美公司的统治是后来的发展。图源把西伯利亚殖民范围随本土画入。 | 克里米亚汗国、摩尔达维亚和瓦拉几亚在奥斯曼宗主权下。阿尔及尔、突尼斯和的黎波里保有很高的地方自治，仍与奥斯曼帝国相联系。图源各自编码为独立单位，图例漏掉关系。 | 无 |
| 1826 | 普鲁士没有海外殖民地。 | 萨丁王国没有可核实的殖民属地。 | 俄属美洲已建立。地图把锡特卡和科迪亚克并入俄罗斯帝国单一单位，图例因而没有俄属美洲一项。图层未单列加州俄美公司据点罗斯堡。 | 摩尔达维亚与瓦拉几亚仍在奥斯曼宗主权下。北非三摄政领与帝国的关系仍在延续。埃及由奥斯曼任命的穆罕默德·阿里掌权且高度自治。塞尔维亚已有事实上的地方自治，苏丹正式确认自治在 1830 年。图例没有这些单列政体的关系。 | 俄罗斯帝国 |
| 1914 | 地图列喀麦隆、德属东非、德属西南非，作为年底仍有德国管理的殖民地基本成立。喀麦隆轮廓不显示战时局部失控。多哥和德属新几内亚在源数据已归占领状态。 | 地图列厄立特里亚、意属索马里、利比亚，三项都成立。遗漏意大利管理下的多德卡尼斯群岛和天津意租界，分别涉及军事占领／后续割让及租界。 | 地图列布哈拉、希瓦，保护国类型正确，应与直接统治区区分。俄帝国本土多边形已含部分中亚征服地区。 | 埃及和塞浦路斯到年底分别显示为英国保护国与英国殖民地，符合 1914 年 11–12 月的变化。帝国在阿拉伯诸省仍有不同层级的统治。麦加、麦地那、萨那、耶路撒冷、巴格达都落在同一个奥斯曼源多边形内，属地名单因而没有单列这些辖区。 | 德意志帝国、意大利王国、俄罗斯帝国 |
| 1923 | 德国已依《凡尔赛条约》第 119 条放弃海外属地。 | 非洲三项仍成立。多德卡尼斯仍由意大利管理，年底《洛桑条约》已签署、尚未生效。天津意租界仍存。 | 来源无单列属地。格鲁吉亚已被苏维埃化并经外高加索联邦加入苏联。图源将布哈拉、花剌子模人民苏维埃共和国所在地画入苏联，掩盖了 1924 年中亚划界前的政体关系。 | 年底政体已是土耳其共和国。《洛桑条约》领土条款处理原帝国领土权利，条约于 1924 年生效。 | 意大利王国、苏联 |
| 1945 | 年底战败后的德国处于盟国占领下，无在管殖民地。 | 非洲三处旧殖民地年底均已脱离意大利实际管理，1947 年和约正式放弃权利。多德卡尼斯年底由英国军事管理，1947 年按和约割让希腊。 | 地图列德国苏占区、朝鲜北部为 `occupied`，关系类型成立，源名称用了后来才建立的政体名。1940 年并入苏联的波罗的海三国在本体范围内，吞并的国际承认有争议。 | 无单列殖民管理关系。 | 苏联 |
| 1950 | 无殖民地。 | 地图唯一属地为原意属索马里，意大利确为管理方。应准确称为联合国托管领，来源使用较宽的 `mandate` 分类。 | 无单列外部殖民属地。波罗的海三国仍在苏联本体轮廓内。 | 无单列殖民管理关系。 | 意大利共和国、苏联 |
| 1960 | 无殖民地。 | 7 月 1 日索马里托管结束，年底无在管殖民地。 | 无单列外部殖民属地。波罗的海三国仍在苏联本体轮廓内。 | 无单列殖民管理关系。 | 苏联 |
| 1975 | 无殖民地。 | 无殖民地。 | 无单列外部殖民属地。波罗的海三国仍在苏联本体轮廓内。 | 1974 年后塞浦路斯北部的土耳其军事控制与当地行政关系宜单列讨论，不能沿用奥斯曼属地分类。 | 苏联 |
| 1991 | 无殖民地。 | 无殖民地。 | 12 月 31 日苏联已解体。俄罗斯联邦无单列在管殖民地；这一帧也已单列波罗的海三国。 | 北塞浦路斯 1983 年单方面宣布成立。安理会第 541 号决议认定该宣布在法律上无效。 | 无 |
| Present | 无殖民地。 | 无在管殖民地。 | 来源无单列俄罗斯殖民属地。源轮廓把克里米亚画入俄罗斯，与联大第 68/262 号决议所确认的乌克兰领土完整不符。2022 年的占领及宣称吞并也应按各自法律地位核对。 | 来源把北塞浦路斯画为单独单位。其实际控制与国际法地位需要一同说明。 | 无 |

### 要复核的边界、名称和关系

- 1826 年源文件的独立普鲁士几何只覆盖瑞士纳沙泰尔一带。纳沙泰尔当时兼为瑞士的州和普鲁士国王的公国。普鲁士大部分疆域随德意志邦联聚合层展示，不能用这块小多边形代表全境。维也纳会议确定的波森归普鲁士、热那亚归萨丁是欧洲领土变动，核查表以兼并归类。 [瑞士历史辞典：纳沙泰尔](https://hls-dhs-dss.ch/fr/articles/008923/2020-06-15/) · [《维也纳会议总议定书》第 2 条及第 86 条](https://worldjpn.net/documents/texts/docs/18150609.T1E.html)
- 1914 年 CShapes 的 `Tanzania (Tanganyika)` 多边形包含今天的基加利和基特加，图上该名称无法覆盖德属东非中卢旺达和布隆迪的范围。1914 年底的多哥已由英法两方占领，图源用单一英国管理方简化。 [德国联邦档案馆殖民地档案](https://www.bundesarchiv.de/en/research-our-records/research-by-topic/sources-on-colonial-history/geographical-access-to-colonial-history-holdings/) · [英国国家档案馆](https://www.nationalarchives.gov.uk/explore-the-collection/the-collection-blog/from-our-volunteers/cataloguing-west-african-records/)
- 1914、1923 年罗得岛落在源文件的希腊几何内，意大利当时实际管理。1945 年的同一点仍落在希腊几何内，当时为英国军管。天津意租界可作为小型管辖区单列，避免把其管理状态延伸到整个天津或中国。 [希腊议会基金会：意大利占领](https://foundation.parliament.gr/en/italian-occupation-1912-1943) · [英国军管](https://foundation.parliament.gr/en/british-administration-1945-1947) · [《洛桑条约》第 15 条](https://www.mfa.gov.tr/lausanne-peace-treaty-part-i_-political-clauses.en.mfa) · [《对意和约》第 14、23、24 条](https://treaties.un.org/doc/publication/unts/volume%2049/v49.pdf) · [天津意租界研究](https://doi.org/10.1080/1354571X.2010.501975)
- 1945 年来源使用 `German Democratic Republic` 和 `Korea, People's Republic of` 表示苏联占领区。应按当时的占领区核定地图标签，而非把战后建国的名字沿用到 1945。 [美国国务院：德国占领区](https://history.state.gov/historicaldocuments/frus1945v03/d380) · [美国国务院：北纬 38 度线与朝鲜占领](https://history.state.gov/historicaldocuments/frus1945v02/d233)
- 奥斯曼两帧的早期属地表可据宗主关系、自治与直接行政分开标注。1914 年也门省是学界从殖民治理角度直接研究的案例，具体范围与 1911 年协议下的地方权限仍需作者核定。 [克里米亚与 1774 年条约](https://ppu.gov.ua/en/press-center/kiuchuk-kaynardzhiyskyy-myrnyy-dohovir-21-lypnia-1774-roku-250-rokiv-z-chasu-pidpysannia/) · [摩尔达维亚与瓦拉几亚研究](https://www.academia.edu/9773900/Wallachia_and_Moldavia_according_to_the_Ottoman_Juridical_and_Political_View_1774_1829) · [牛津《奥斯曼马格里布》](https://academic.oup.com/edited-volume/61663/chapter-abstract/553467012) · [剑桥《埃及史》](https://www.cambridge.org/core/books/abs/cambridge-history-of-egypt/era-of-muhammad-ali-pasha-18051848/68D161C75F9EB1BC63E28C3148AD5DBD) · [奥斯曼也门研究](https://dome.mit.edu/bitstream/handle/1721.3/177972/MITEJMES_Vol_3_Spring2003.pdf#page=7)
- 要在 Present 帧核定克里米亚、乌克兰其他被占地区和北塞浦路斯的图例与边界表达，应以联合国文件及有明确时点的几何为依据。 [联大第 68/262 号决议](https://digitallibrary.un.org/record/767565?ln=en) · [联大第 ES-11/4 号决议](https://mandates.un.org/mandate/A/RES/ES-11/4) · [安理会历年塞浦路斯决议](https://main.un.org/securitycouncil/en/content/repertoire/europe) · [安理会第 541 号决议](https://digitallibrary.un.org/record/58970)

### 旗帜展示依据

- 普鲁士／德国仅 1914 显示。萨丁／意大利显示 1914、1923；1950 保留是因为仍承担索马里的实际行政，法律地位是联合国托管，而非意大利主权。 [德国历史博物馆：勃兰登堡–普鲁士西非据点](https://www.dhm.de/archiv/ausstellungen/namibia/stadtspaziergang/mohrenstrasse.htm) · [都灵国家档案馆：萨丁王国](https://archiviodistatotorino.cultura.gov.it/dbadd/fd_tree.php?id=270066) · [《凡尔赛条约》第 119 条](https://history.state.gov/historicaldocuments/frus1919Parisv13/ch13subch1) · [联合国索马里托管协议](https://digitallibrary.un.org/record/670420?ln=en) · [联合国托管结束文件](https://digitallibrary.un.org/record/827891/files/A_4402-EN.pdf#page=1)
- 俄罗斯帝国保留 1826、1914。1763 已有西伯利亚陆上殖民，按更新后的海外属地规则改用中性本土色。1826 有俄属美洲和太平洋据点，前端用 Cliopatria 原有离散面单独着属地色，旗帜画在本土。1914 另有两个受保护政体。1923–1975 沿用苏联旗。旗帜说明的是帝国统治讨论仍有依据，各加盟共和国的殖民分类继续供作者审定。苏占区依然使用占领分类。1991 年底及 Present 的俄罗斯联邦旗撤下。 [美国国会图书馆：西伯利亚的殖民扩张](https://www.loc.gov/collections/meeting-of-frontiers/articles-and-essays/colonization/russian-acquisition-and-migration/) · [俄属美洲](https://www.loc.gov/collections/meeting-of-frontiers/articles-and-essays/alaska/russian-colonization/) · [1825 年英俄边界条约](https://history.state.gov/historicaldocuments/frus1890/d293) · [布哈拉与希瓦保护国研究](https://journals.rudn.ru/russian-history/article/view/27272) · [格鲁吉亚国家档案馆：1921 年占领](https://archive.gov.ge/en/pavilioni/sakartvelos-okupatsiis-100-tslistavi-1) · [中亚 1924 年重划前的政体研究](https://pahar.in/pahar/Books%20and%20Articles/Central%20Asia/2003%20Establishment%20of%20National%20Republics%20in%20Soviet%20Central%20Asia%20by%20Haugen%20s.pdf#page=10) · [1940 年波罗的海声明](https://history.state.gov/historicaldocuments/frus1940v01/d412) · [联合国：1991 年俄联邦继承苏联席位](https://ask.un.org/faq/378083)
- 1763、1826 年的奥斯曼仍无合适的国家旗水印，1914 年使用已接入的晚期红底白星月旗。现有地理图层和管理方字段可用来对照每处差异。

## 奥斯曼行政图层（Ottoman Administration）待核（2026-12-09）

逐条关系、引用和待核问题都在 `Code/data/act1-ottoman.json`：1763 年 12 条、1826 年 12 条、1914 年 9 条，全部 `approved: false`。上面 “待作者核定：奥斯曼相关单位” 表里的单位都已收录，并补了 1763 年的拉古萨、黑山、马穆鲁克伊拉克、汉志和卡西姆伊玛目国，1826 年的也门伊玛目国，以及 1914 年阿拉伯半岛各单位。

| 帧 | 单位 | 候选关系 / 线型 | 几何 | 缺口 |
| --- | --- | --- | --- | --- |
| 1914-12-31 | 也门州直辖部分（萨那、荷台达、塔伊兹） | 直接管辖 / 实线 | 无：并在 `gw-640` 里，没有同期州界 | 直辖范围；是否画州界；不用 1923 年的 `gw-678` 代替 |
| 1914-12-31 | 伊玛目叶海亚的宰德高地（达安协定，1911） | 自治 / 虚线 | 无：协定按 kaza 划定，没有边界线 | 分类；协定日期是 10 月 9 日还是 18 日；1913 年是否批准 |
| 1914-12-31 | 阿西尔、伊德里西低地 | 不确定 | 无 | 1910 年是否从也门分出 |
| 1914-12-31 | 亚丁定居点（隶属孟买管区） | 非奥斯曼 | 只有位置点 | 是否进图层 |
| 1914-12-31 | 亚丁保护地 | 非奥斯曼 | 无：historical-basemaps 的面混入阿曼和特鲁西尔海岸 | 能否描 1906 年英国陆军部地图；1914 年英土协定的批准日期 |
| 1914-12-31 | 汉志 / 麦加谢里夫国 | 直接管辖（probable）/ 实线 | 并在 `gw-640` 里 | 实线还是虚线；需要学术来源 |
| 1914-12-31 | 纳季德和哈萨、科威特、卡塔尔 | 名义宗主 / 非奥斯曼 / 不确定 | 无 | 是否纳入；Goldberg 1984 和 1915 年撤军说法只来自搜索摘要，原文没有打开 |
| 1763、1826 | 帝国本体（`clio-ottoman-empire`） | 直接管辖（mapped extent）/ 实线 | 帧内面，Lab 候选 | 自治区要不要挖掉；穆哈一段与也门来源冲突；泽拉和柏培拉一段没有核对 |
| 1763、1826 | 阿尔及尔、突尼斯、的黎波里（Karamanli） | 自治省 / 虚线 | 帧内面，Lab 候选 | 自治省还是名义宗主；费赞没有单位 |
| 1763、1826 | 摩尔达维亚、瓦拉几亚 | 附庸朝贡 / 虚线 | 帧内面，Lab 候选 | 1763 年缺学术引文；多瑙河沿岸 raya 和霍京怎么处理 |
| 1763 | 克里米亚汗国、拉古萨 | 附庸朝贡 / 虚线 | 帧内面，Lab 候选 | 是否纳入 |
| 1826 | 穆罕默德·阿里的埃及 | 自治省 / 虚线 | 帧内面，Lab 候选 | 马萨瓦 1865 年才归埃及；汉志、克里特、摩里亚是否算埃及 |
| 1826 | 塞尔维亚公国 | 自治 / 虚线 | 不画：帧内轮廓已含 1833 年才划入的地区和尼什 | 需要 1815–1833 年间的带日期边界 |
| 1763、1826 | 黑山、马穆鲁克伊拉克、汉志 | 自治或不确定 | 无独立单位 | 地位，以及从帝国面中切出所需的边界来源 |
## 1914 年正式页新增行政条目（2026-12-09）

- **波斯尼亚和黑塞哥维那**。用 HistoGIS 的 1910 年冠领资料（对象 9953，有效期 1909-02-27 至 1918-10-31）作独立显示轮廓。沿用下载的坐标，只调整线环方向以适配 D3。分类是兼并领土、奥匈共同管理。数据署名 Anna Piechl、Peter Paul Marckhgott-Sanabria、HistoGIS（奥地利科学院 ACDH-CH）与 OpenStreetMap contributors，CC BY 4.0。 [时期轮廓](https://histogis.acdh.oeaw.ac.at/shapes/shape/detail/9953) · [授权信息](https://europeanpeoplesatlas.org/sources/) · [共同管理研究](https://tile.loc.gov/storage-services/master/gdc/gdcebookspublic/20/20/03/64/42/2020036442.pdf#page=47)
- **天津奥租界**。使用 1911 年租界地图确认关系，点位仅取原领事馆坐标，地图显示类型为 Concession。 [1911 年图，Falser 图 62](https://www.austriaca.at/0xc1aa5576_0x003d9f67.pdf#page=102) · [原领事馆坐标，© OpenStreetMap contributors](https://www.openstreetmap.org/node/5172772825)
- **萨那**。正式图层仅启用这个行政中心点。也门州境仍待同期图源，其余奥斯曼候选可在 Lab 查阅。 [奥斯曼也门研究](https://dome.mit.edu/bitstream/handle/1721.3/177972/MITEJMES_Vol_3_Spring2003.pdf#page=7)

