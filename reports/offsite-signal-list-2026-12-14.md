# 站外信号清单（GCC 建筑照明）— 2026-12-14

适用对象：yakeenlighting.com（双语 EN/AR，Cloudflare Pages 静态站，298 页）
目标：不是"发外链"，而是三件事——**实体对齐**、**进入规格/招标链条**、**被 AI 答案引用**。

---

## 0. 先看数据，再决定投入

近 28 天 Search Console：458 查询 / 2,930 展示 / **4 点击**。

- CTR ≈ 0.14%。这个数字说明瓶颈**不在缺外链**，而在「有展示、没点击」——标题与描述在结果页不吸引人，且多数展示落在第 2–3 页（`lighting-calculations-dialux` 平均位次 12.3、`what-is-architectural-lighting` 20.2）。
- 结论：站外信号是**中期资产**，不要用它代替「把已排名的 5 页往前推」和「改写 title/description」。本清单按"每周 1 小时能推进"的节奏设计，不占用站内优化时间。

**判断标准**（任何一个平台，只回答这三个问题）：
1. 它是否被采购方/设计师/招标方真实使用？
2. 落地页能否链回我们某个具体页面（而不是首页）？
3. 三个月后能否验证"有流量/有询盘/有引用"？——不能验证的，不做。

---

## 1. P0：实体一致性（1–2 天，一次性）

AI 与搜索引擎判断"这家公司是否真实存在"，靠的是**同一组信息在多处一致**。这一步不产生外链，但决定其他所有动作的可信度。

| 动作 | 具体要求 | 状态 |
|---|---|---|
| N.A.P. 统一 | 公司名（英文全称 / 中文全称 / 阿拉伯语写法）、地址、电话（含国家码）、邮箱、WhatsApp 号，在 10 处以上完全一致 | 待做 |
| Google Business Profile | 只有存在**可验证的实际地址**才建；无地址则不建（违规会导致整个 profile 被停用，比没有更糟） | 视条件 |
| LinkedIn 公司页 | 简介 150 字 EN + AR；行业选 "Architectural & Structural Lighting"；关联 2 位工程师个人页（作者实体 Alan Ma） | 待做 |
| Bing Places | 与 GBP 同步。IndexNow 已在提交，Bing 目前是最快收录我们新页的引擎 | 待做 |
| 统一作者实体 | 站内 `Reviewed by Alan Ma` 的 About 页，需与 LinkedIn 个人页互相指向 | 部分完成 |

> 不建议：Wikipedia / Wikidata。缺独立第三方来源的条目会被删，且会留下"曾试图自建词条"的记录。

---

## 2. P1：规格与 BIM 平台（真正影响"被指定"，优先级最高）

GCC 的照明订单来自**设计师的规格书**，不是来自搜索。这类平台的价值是"进入 specifier 的默认清单"，附带高质量品牌页。

| 平台 | 类型 | 通常需要提交 | 站内落地页 |
|---|---|---|---|
| **ProTenders** | GCC 项目情报 + 供应商档案 | 公司简介、产品目录、项目类型、证书清单（仓库内已有 `protenders/product-catalog.txt` 与 3 张封面图，可直接复用） | `/architectural-lighting-supplier` |
| **Archiproducts** | 设计产品目录（欧洲 + 中东设计师使用） | 品牌页 + 6 条产品线各 1 个产品卡、10 张高清图、技术 PDF | `/products/custom-chandeliers/` 等 6 条产品线 |
| **Archello** | 建筑项目 + 产品 | 品牌页 + 3 个项目档案（可用现有 anonymised 案例，标注 representative） | `/projects/hotel-lobby-lighting/` 等 |
| **BIMobject / BIM&CO** | BIM 族库（specifier 直接下载族） | Revit 族（我们已在交付包内提供）+ IES + 参数表 | `/specification/index` |
| NBS Source | 英国规格体系 | 产品数据表 | 优先级低（GCC 项目少用） |

**一次性打包材料**（做一次，五个平台复用）：
- 公司简介 EN 400 字 / AR 350 字（定位：供应商 + 工程支持，不写"制造商"）
- 6 条产品线各 1 段 80 字说明 + 1 张主图 + 1 份 PDF
- 证书清单（SASO IECEE / G-Mark / SASO 2902 / ECAS）——只列已持有的，不写客户名
- 3 个项目档案链接（villa / hotel / mosque）

**验收标准**：BIMobject 上架 ≥ 1 个族可下载；ProTenders 档案完成度 100%；Archello 品牌页有 1 次外部浏览记录。

---

## 3. P2：行业活动与媒体（不做展位，做名录与投稿）

展位成本与我们的阶段不匹配；但**展商/演讲者/媒体名录**是低成本的高权重信号。

| 渠道 | 现实动作 | 成本 | 备注 |
|---|---|---|---|
| Light Middle East（迪拜） | 申请 speaker / 提交技术议题（如"SASO 2902 AMD2 对定制线性灯的影响"） | 低 | 议题需有数据支撑，正好用站内已发布内容 |
| Light + Building（法兰克福） | 只做官网 exhibitor 目录关注 + 媒体登记 | 低 | 参展暂不现实 |
| Big 5 Global / The Hotel Show / INDEX（迪拜） | 观众登记 + 展后采购商名录 | 低 | 用于获取项目线索，不是外链 |
| Saudi Build / Saudi Infrastructure Expo（利雅得） | 同上 | 低 | 沙特项目线索的主要来源 |
| Design Middle East / Commercial Interior Design / Middle East Consultant | 投稿 1 篇技术文（不是软文）：如"酒店灯光验收为什么在入住后失败" | 低 | 被引用的概率高于目录页 |
| IES / CIBSE SLL | 会员或分会活动 | 中 | 只在需要"设计方信任"时投入 |

**验收标准**：≥ 1 篇投稿上线且带 dofollow 或品牌提及；≥ 1 个 speaker 提案被接受。

---

## 4. P3：官方与招标（多数短期不可用，作为情报源）

| 渠道 | 现实判断 |
|---|---|
| Etimad（沙特政府招标平台） | 需沙特本地实体与资质。短期不作为投标渠道，**只作为需求情报源**（看哪些项目在招照明分包） |
| SASO / MOIAT / ESMA 供应商注册 | 已在做，继续。证书编号是投标资格而非外链 |
| Dubai / Riyadh Chamber 会员 | 需当地实体，通常做不到 |
| CCPIT（贸促会） | 可用于境外展会补贴与商协会对接，成本低，可尝试 |

---

## 5. P4：内容型信号（被 AI 引用的最短路径）

AI 答案引用的是**可核验的结构化事实**，不是营销页。

- ✅ 已具备：SASO/SABER 检查清单 PDF（`/assets/downloads/gcc-lighting-compliance-checklist.pdf`，双语，全站 140 篇文章均有下载入口）——这是最可能被引用/被转发的资产，值得单独做一次外部分发（行业群、LinkedIn、展会二维码）。
- ✅ 已具备：DIALux 维护系数、模型清单等**可引用的具体数值**（本次新增）。
- 待做：把"维护系数 0.70 / 0.60"、"每个变体独立列型号"这类结论做成一张 1 页图卡（EN/AR），便于被截图引用。
- 不做：Quora/Reddit 灌水、论坛签名、批量目录提交。

---

## 6. 明确不做

1. 通用目录批量提交（500 个免费目录）——无价值，且与"工程供应商"定位冲突。
2. 购买链接 / 客座文章农场 / PBN。
3. 编造客户名、评价、项目数量——这条是硬约束，任何平台的公司简介都不得出现未经验证的客户或数字。
4. 用外链掩盖站内问题：目前 4 次点击/2,930 展示，先修 CTR 与排名。

---

## 7. 本周可执行的 5 件事（按顺序）

1. **统一 N.A.P.**：列出当前在用的公司名/电话/邮箱/地址写法，定一版标准写法，回写站内 footer、About、联系页。（半天）
2. **建 LinkedIn 公司页 + 关联 Alan Ma 个人页**，简介用站内 About 的英文段改写（不新增未经证实的数字）。（半天）
3. **ProTenders 档案**：用仓库内 `protenders/product-catalog.txt` 直接提交，落地页指 `/architectural-lighting-supplier`。（1 小时）
4. **BIMobject 上架 1 个族**（定制线性灯最容易过审），落地页指 `/specification/index`。（半天）
5. **写 1 篇投稿提纲**（酒店灯光验收 / SASO AMD2 影响二选一），800 字，投 Design Middle East 或 Commercial Interior Design。（半天）

---

## 8. 三个月后如何判断有效

| 指标 | 当前 | 目标 |
|---|---|---|
| 站外引用域（referring domains） | 未统计 | +5 个真实行业域 |
| 来自站外的自然流量 | — | 每月 ≥ 30 会话 |
| BIM 族下载量 | 0 | ≥ 10 / 月 |
| GSC 点击 | 4 / 28 天 | ≥ 40 / 28 天（主要靠站内 CTR 与排名，不靠外链） |

> 说明：第 4 行的目标主要由站内工作达成；外链的作用是让前 3 行从 0 变成"可验证"，从而支撑第 4 行的转化质量。
