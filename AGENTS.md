# 狼人杀身份分配器与法官记录器 — 项目指南

纯前端（HTML/CSS/原生 JS，无构建步骤）的狼人杀发牌与法官上帝视角记录工具，支持 1–12 人标准及进阶板子（觉醒系列、假面舞会、风声谍影等）。

## 文件地图与模块定位

| 文件 | 行数 | 核心职责 |
|---|---|---|
| `index.html` | 107 | 左侧配置区（23 个静态 `.god-cb` + 动态 `#custom-roles-container`）、右侧外层静态容器（`#game-status-box`、`#tracker-night`、`#tracker-day-death`、`#fool-box`、`#history-log`） |
| `style.css` | 133 | 布局、配色（神职蓝 `.role-god` / 大狼红 `.role-wolf`）、号码盘、PK 面板与结算闪烁样式 |
| `presets.js` | 113 | `gamePresets`（共 22 个预设，下标 `0..21`；仅 `[21]` 风声谍影显式带 `winMode: "屠城"`） |
| `assigner.js` | 104 | 预设载入（`handlePresetChange` 动态生成预设专属角色并写 `data-count`）、洗牌发牌（`generateRoles`，唯一新局入口调 `initTracker(n, playerMap, presetWinMode)`） |
| `tracker.js` | 5069 | **核心引擎**：`gameState` 状态机、面板渲染、自动倒牌与联动结算、投票/PK、胜负判定、35 桶完整复盘 |
| `smoke-test.js` | 4369 | jsdom 自动化回归测试（50 个 `scenarios.push` 块，每次随机发牌跑 ~900–914 条断言），改动必跑 |

### `tracker.js` 快速行号索引（直接按行读取，免全文件搜索）
- **L1–116**：死因常量（`CAUSE_TEXT` / `SHOOTABLE_CAUSES`）、身份与查验判定函数（`roleTextOf` / `isWolfRole` / `effectiveRoleOf` / `checkRoleOf` / `seerVerdict` / `lampVerdict` / `graveCampLabel`）
- **L118–408**：`initTracker()` 与 `gameState` 完整字段定义
- **L410–550**：存活/投票资格计算、号码盘单向 `data-val` 输出辅助 `padAttr`、动态输入区快照还原（`snapshotInputRegions`）
- **L562–1191**：`renderTrackerUI(freshStart)` 主渲染（含内嵌常驻槽 `#lucky-slot`、`#bear-panel`、`#white-cat-panel`、`#hw-white-cat-panel`、`#shoot-panels-box`、`#badge-flow-box`、`#pufferfish-panel`、`#hw-pufferfish-panel`）
- **L1194–1489**：白猫、河豚、隐狼·河豚局部刷新与翻牌/撤回逻辑
- **L1500–2099**：死亡盘（`toggleDeathBtn` / `clearDeathBtns`）、`updateDaytimeLinks`、警长竞选与放逐投票/平票 PK、`applyExileResult` / `clearAutoExileResult`
- **L2101–2760**：`advanceDay()` 完整复盘（35 桶组装）与换天状态重置
- **L2762–3248**：号码盘生成器（`createNumPad*`）、统一点击分发 `selectBtn()`、女巫解药 `toggleWitchHeal()`
- **L3250–3627**：奇迹商人/幸运儿（`updateLuckySlot`）、**夜晚自动倒牌核心 `recalcAutoNightDeaths()`**、摄梦提示
- **L3629–3884**：翻牌开枪（`shooterSeats` / `buildShootPanels` / `resolveShot`）、胜负结算（`winMode` / `currentDeadSet` / `campOf` / `evaluateGame`）
- **L3886–4308**：觉醒隐狼带刀与模仿体系（`applyMimic` / `buildMimicSkillUI`）、风声谍影（卡刀 `syncFengshengKnife`、白猫、隐狼白猫、熊 `bearRoars`、孤独少女）
- **L4310–5051**：骑士决斗、愚者免死、通用白天出局 `markDayDeath`、石像鬼/假面/舞者、觉醒石像鬼/风声多选转化、白狼王自爆、觉醒骑士决斗、狼美人殉情、觉醒狼美人替代（`syncAwakenBeautyDay`）、自定义技能行

## 运行测试

```powershell
$env:NODE_PATH = "C:\Users\Rain_Jason\.workbuddy\binaries\node\workspace\node_modules"
node smoke-test.js --quiet              # 日常快检（单轮 ~10s，仅打印失败项与汇总）
node smoke-test.js --rounds=3 --quiet   # 阶段收尾连跑 3 轮随机座次（总计 ~30s）
```

- 无上述 `NODE_PATH` 时可在项目外或临时目录安装 `jsdom` 后指向其 `node_modules`（仓库不提交 `node_modules/`）。
- 每次随机洗牌，通过数在 **898–910** 间微幅波动属正常，**失败数必须为 0**；改核心联动建议串行跑 3 轮。

## 核心架构不变量（改代码前必看）

### 1. 身份识别、板子门控与阵营口径
- **狼阵营判定**：一律用 `isWolfRole(r)`（显式包含 `石像鬼`、`恶灵骑士`、`觉醒石像鬼`、`转化者`、`假面`），严禁用 `r.includes('狼')`。
- **精确座位查找**：易被包含命中的角色必须用 `findSeat(name, true)`（`守卫`、`预言家`、`摄梦人`、`骑士`、`愚者`、`石像鬼`、`白狼王`、`狼美人` 等）；普狼生成名为 `狼1`、`狼2`（非 `狼人`）。
- **静态 vs 预设动态身份**：`舞者`、`假面`、`熊`、`河豚`、`白猫`、`孤独少女` 不在 `index.html` 静态复选框中，仅由 `presets.js` 经 `handlePresetChange()` 动态生成到 `#custom-roles-container`。
- **风声板子门控**：`isFengshengBoard()` 判据为 `awakenGargoyleSeats.length >= 2`。**孤独少女、熊、白猫、河豚面板及河豚禁自投均受 `isFengshengBoard()` 门控**。
- **初始不入 `wolfSeats` 的狼**：觉醒隐狼、石像鬼、假面、转化者初始不进 `wolfSeats`；其余狼全进 `deadHistory` 后由对应 `sync*Armed()` / `syncHiddenWolfAwake()` / `syncFengshengKnife()` 并入。
- **四套身份/阵营口径**：
  - `roleTextOf(seat)`：原始底牌。
  - `effectiveRoleOf(seat)`：对外呈现身份（隐狼模仿后返回模仿身份；单/多转化者返回 `'转化者'`；用于查杀/决斗/商人弹死）。
  - `checkRoleOf(seat)`：魔镜少女与隐狼·查验专用（隐狼返回模仿身份；**转化者返回真实底牌**）。
  - `campOf(seat)`：胜负计数阵营 `'wolf' | 'god' | 'villager'`（灯影算 `villager`；转化者算 `wolf`；孤独少女未转化算 `villager`、被转化算 `wolf`）。特化口径：熊咆哮用 `bearSeesAsWolf(seat)`；舞者共舞用 `masqueradeCampOf(seat)`（`'wolf' | 'good'`，受面具翻转）。

### 2. 死因与免疫分层
- **死因优先级**：`deathCauseOf(seat)` 按 `dayCause > deathCause > nightCause > 'manual'` 读取。
- **开枪判定唯一白名单**：`canShoot(seat)` 只查 `SHOOTABLE_CAUSES`（7 种：`knife`、`exile`、`duel`、`manual`、`gun`、`milk`、`blast`）；其余 10 种死因（`poison`、`dream`、`dreamword`、`merchant`、`selfBlast`、`reflect`、`lover`、`replace`、`dance`、`pufferfish`）均不可开枪（注：代码未引用 `NO_GUN_CAUSES` 常量）。
- **免疫四层（严禁混用）**：
  1. `isAbsolutelyImmune`（觉醒守卫）：**先结算死亡、再结算盾**；只保被守护者本人，不保决斗他的骑士；白天可在放逐框勾选记录但不出局。
  2. `nightImmune`（真/隐狼摄梦人的梦游者、觉醒摄梦人的梦语者、觉醒守护）：免疫刀与毒。
  3. `knifeImmune`（守卫、隐狼·守卫、幸运儿守护礼物、舞者参舞三人）：**只挡狼刀、不挡毒**；守卫/隐狼守卫 + 女巫解药 = **奶穿**（`milk`，可开枪）。
  4. `poisonImmune`（舞者、假面）：免疫一切毒药。
- **`recalcAutoNightDeaths()` 精确 9 步顺序**：
  刀/毒与毒反弹 → 恶灵骑士查验反弹 → 商人赐狼弹死 → 摄梦人陪葬与连梦出局 → 狼美人殉情 → 觉醒狼美人替代（被盾抵消置 `voided`） → 觉醒摄梦人梦语出局 → 舞者共舞少数方死亡 → **觉醒守卫最终剔除**。增量同步区分 `autoNightDeaths` 与 `manualNightDeaths`，绝不覆盖法官手勾项。

### 3. 渲染、快照与状态同步铁律
- **严禁循环递归**：`renderTrackerUI()` 末尾会调 `recalcAutoNightDeaths()`，故 `recalcAutoNightDeaths()` 内**严禁**再调 `renderTrackerUI()`，只能调局部刷新函数。
- **单一数据源与输入区快照**：**所有角色技能与号码盘均以 `gameState` 为唯一数据源**（`renderTrackerUI` 单向从 `gameState` 渲染选中态与 `data-val`，已彻底废除 `snapshotNumPads`/`padVal`/`getVal`）；仅动态增删的投票行/警上勾选/自定义技能行使用 `snapshotInputRegions`（`<select>` 按值存，禁存 `innerHTML`；仅 `initTracker()` 传 `freshStart=true` 跳过快照，`advanceDay()` 换天前主动清空这 5 个列表容器）。
- **出局变动全入口联动**：改动出局名单的入口（`toggleDeathBtn`、`clearDeathBtns`、`applyExileResult`、`markDayDeath`、`resolveShot`、`recalcAutoNightDeaths`）必须同步刷新结算、枪面板、愚者/白猫/狼美人/觉醒狼美人/白天技能盘。
- **多目标白天出局**：`applyExileResult()` 会先 `clearAutoExileResult()`（仅保留 `dayCause==='gun'`），一次标记多人必须用 `markDayDeath(seat, cause)` 或直接写 `todayExilePicks` + `dayCause`。
- **文本读取与样式断言**：禁用 `innerText`（用 `textContent` / `option.text`）；静态小灰字内联样式须写紧凑无空格 `color:#7f8c8d; font-size:12px;`（`smoke-test.js` 精确匹配 `'font-size:12px'`）。

## UI 红线与勿动约定

- 原 6 神职（预言家/女巫/守卫/猎人/愚者/骑士）无色；扩展神职蓝 `.role-god`，大狼红 `.role-wolf`。
- 静态提示统一 12px 小灰字，优先 1 行、最多 2 行。
- **统一交互铁律（如无必要勿增实体）**：
  - 单选号码盘常驻显示，支持「点他号直换、再次点击已选号或点【空】取消」；
  - 多选盘（舞者、风声双石像鬼）支持「点已选取消、满额 FIFO 自动替换、点【清空】重置」；
  - 无目标开关技能（女巫解药、觉醒摄梦人梦语出局、河豚/隐狼河豚翻牌）统一用**单按钮 `.selected` 高亮切换态**；
  - 一次性技能当天可改、跨天置灰锁定，**严禁点选后隐藏盘面再额外生出独立的「撤回/撤销」按钮**。
- **勿擅自改**：`gamePresets[16]`（10人局 `desc: "觉醒骑士"`）保持原名不动；骑士决斗成功仍保留白天放逐区；觉醒骑士戳中狼后决斗盘保持可点不置灰。

## 按需加载的 Workspace Skills

- **查核角色规则、板子联动、复盘分桶或未确认边界** → 读取 `.agents/skills/werewolf-rules/SKILL.md`
- **运行/编写 `smoke-test.js`、排查 bug、核对文案/DOM 断言红线** → 读取 `.agents/skills/werewolf-debugging/SKILL.md`
