# 狼人杀身份分配器与法官记录器 — 项目指南

纯前端（HTML/CSS/原生 JS，无构建步骤）的狼人杀发牌与法官上帝视角记录工具，支持多种标准及进阶板子（含觉醒系列、假面舞会、风声谍影等）。

## 文件地图

| 文件 | 行数 | 职责 |
|---|---|---|
| `index.html` | ~107 | 页面骨架、身份勾选区（`👼 神职` `role-god` / `🐺 大狼` `role-wolf`）、静态容器（`#game-status-box`、`#shoot-panels-box`、`#fool-box` 等） |
| `style.css` | ~133 | 全局样式、配色（`.role-god` 蓝 / `.role-wolf` 红）、号码盘与提示样式 |
| `presets.js` | ~113 | 板子预设（含 `desc`、角色列表、可选 `winMode` 覆写） |
| `assigner.js` | ~104 | 预设切换、重复身份 `data-count` 展开、洗牌发牌，唯一开局入口调用 `initTracker(n, playerMap, winMode)` |
| `tracker.js` | ~5050 | **核心引擎**：`gameState` 状态机、夜间/白天面板渲染、自动倒牌与联动结算、投票/PK、胜负判定、完整复盘 |
| `smoke-test.js` | ~4350 | jsdom 自动化回归测试（48 个场景、900+ 断言），每次改动后必跑 |

## 运行测试与调试

```powershell
# PowerShell 运行全量回归测试（需 jsdom；路径含中文，smoke-test.js 内部用 path.join(__dirname, 'index.html')）
$env:NODE_PATH = "C:\Users\Rain_Jason\.workbuddy\binaries\node\workspace\node_modules"
node smoke-test.js
```

- 如本机没有上述 `NODE_PATH`，可在项目外或临时目录 `npm install jsdom` 后指向其 `node_modules`（项目不提交 `node_modules/`）。
- PowerShell 控制台若中文乱码，可管道到 `Out-File -Encoding utf8` 查看。
- 每次运行为**随机座次**，通过数在 ~896–906 间微幅波动属正常，但**失败数必须为 0**；重大改动建议连续跑 3 轮随机座次验证。

## 核心架构不变量（改代码前必看）

### 1. 身份识别与阵营口径（严禁混用）
- **狼阵营判定**：一律用 `isWolfRole(role)`，**不要**用 `role.includes('狼')`（石像鬼、恶灵骑士、假面不含“狼”字）。
- **座位查找**：凡可能被其他角色名包含的身份，必须用精确匹配 `findSeat(name, true)`（如 `守卫` / `预言家` / `摄梦人` / `骑士` / `狼王` / `狼美人` / `愚者`）。
- **不入狼刀序列的狼**：觉醒隐狼、石像鬼、假面、转化者在初始化时剔除出 `wolfSeats`；其它狼全出局（换天进 `deadHistory`）后由对应 `sync*Armed()` / `syncHiddenWolfAwake()` / `syncFengshengKnife()` 自动并入。
- **四套身份/阵营函数各司其职**：
  - `roleTextOf(seat)`：原始底牌（模仿取目标、阵营底层）。
  - `effectiveRoleOf(seat)`：对外呈现身份（隐狼模仿后显示模仿身份；转化者显示「转化者」；用于查杀/骑士决斗/商人弹死）。
  - `checkRoleOf(seat)`：魔镜少女与隐狼·查验专用（隐狼显示模仿身份；**转化者显示真实底牌**，不显示「转化者」）。
  - `campOf(seat)`：胜负与计数阵营，返回 `'wolf' | 'god' | 'villager'`（灯影预言家算 `villager`；转化者算 `wolf`；孤独少女未转化算 `villager`、被转化算 `wolf`）。
  - 特化口径：熊咆哮用 `bearSeesAsWolf(seat)`（隐狼模仿好人不咆哮）；舞者共舞用 `masqueradeCampOf(seat)`（两阵营 `'wolf' | 'good'`，受面具翻转）。

### 2. 死因与免疫分层
- **死因优先级**：`deathCauseOf(seat)` 按 `dayCause > deathCause > nightCause > 'manual'` 读取。
- **可开枪死因（`SHOOTABLE_CAUSES`）**：`knife`、`milk`（奶穿）、`exile`、`duel`、`gun`（允许连环枪）、`blast`（被白狼王带走）、`manual`。
- **不可开枪死因（`NO_GUN_CAUSES`）**：`poison`、`dream`、`dreamword`、`merchant`、`selfBlast`、`reflect`、`lover`、`replace`、`dance`、`pufferfish`。
- **免疫四层（严禁合并为一锅）**：
  1. `isAbsolutelyImmune(seat)`（觉醒守卫）：**先结算死亡、再结算盾**；只保被守护者本人，不保决斗他的骑士；白天可在放逐框勾选记录但不出局。
  2. `nightImmune(seat)`（摄梦人梦游者、觉醒摄梦人梦语者、觉醒守护）：免疫刀与毒。
  3. `knifeImmune(seat)`（守卫、隐狼·守卫、幸运儿守护礼物、舞者参舞三人）：**只挡狼刀、不挡毒**；守卫/隐狼守卫 + 女巫解药 = **奶穿**（`milk`，可开枪）。
  4. `poisonImmune(seat)`（舞者、假面）：免疫女巫毒药。
- **夜晚自动倒牌结算顺序**（`recalcAutoNightDeaths`）：伤害与免疫 → 恶灵骑士反弹 → 摄梦人陪葬 → 狼美人殉情 → 觉醒狼美人替代 → 觉醒守卫剔除。增量同步区分 `autoNightDeaths` 与 `manualNightDeaths`，**不覆盖法官手动勾选**。

### 3. 渲染、快照与状态同步铁律
- **优先局部刷新**：同天内尽量局部刷新面板（`refreshShootPanels`、`refreshFoolPanel`、`refreshWhiteCatPanel`、`refreshBearPanel`、`refreshPufferfishPanel`、`refreshHwPufferfishPanel`、`refreshDaySkillPads`、`updateLuckySlot`），避免无谓整页重绘。
- **严禁循环递归**：`renderTrackerUI()` 末尾会调 `recalcAutoNightDeaths()`，因此 `recalcAutoNightDeaths()` 内部**禁止**再调 `renderTrackerUI()`（否则栈溢出）。
- **快照与新局逃逸口**：`renderTrackerUI(freshStart)` 默认在重绘前快照号码盘与输入区（`snapshotNumPads` / `snapshotInputRegions`）并在画完后还原；**只有 `initTracker()` 传 `freshStart=true` 跳过快照**。`advanceDay()` 换天前必须先清空 DOM 残留再重绘。非 `.num-pad` 控件（如 `btn-witch-heal`）需用 `gameState` 字段（`witchHealActive`）持久化跨重绘状态。
- **出局名单变动联动**：任何改动出局名单的入口（`toggleDeathBtn`、`clearDeathBtns`、`applyExileResult`、`markDayDeath`、`resolveShot`、`recalcAutoNightDeaths`）必须同步刷新结算面板、枪面板、愚者/白猫/狼美人/觉醒狼美人/白狼王等联动状态。
- **多目标标记**：`applyExileResult()` 会先 `clearAutoExileResult()`（跳过 `dayCause==='gun'`），一次标记多人（自爆、觉醒骑士、河豚带走等）须用 `markDayDeath(seat, cause)` 或直接写 `todayExilePicks` + `dayCause`，不要连续调 `applyExileResult()`。
- **复盘分桶与防重复**：`advanceDay()` 用 `S(bucket, html)` 按面板顺序拼接「完整复盘」；一次性事件必须带 `*Day === gameState.day` 时间戳，避免后续天数重复输出。
- **文本读取**：一律用 `textContent` / `option.text`，禁止 `innerText`（jsdom 不支持）。

## UI 与交互约定

- **身份配色**：原 6 神职（预言家/女巫/守卫/猎人/愚者/骑士）无色；新增神职蓝 `.role-god`，大狼红 `.role-wolf`。
- **提示文案**：静态提示统一小灰字 `color:#7f8c8d; font-size:12px;`；面板说明**优先 1 行、最多 2 行**；具体查验结果保持 14px 黑/彩色字。
- **防误触与退路**：一次性技能在**当天内可改/点【空】反悔，跨天（`advanceDay`）后固化锁定**；号码盘不应陷入“全灰且无【空】退路”的死锁（已永久用尽的技能除外）。
- **勿擅自改动**：`presets.js` 中第 16 项 `desc` 保持「觉醒骑士」不动；骑士决斗成功仍保留白天放逐投票区；觉醒骑士戳中狼后决斗盘保持可点不置灰。

## 按需加载的专业知识（Skills）

遇到以下场景时，请激活对应的 Workspace Skill 获取完整细节：
- **修改角色技能、结算联动、板子规则或查核未确认边界** → 读取 `.agents/skills/werewolf-rules/SKILL.md`
- **调试 bug、排查测试失败、修改面板文案或新增回归用例** → 读取 `.agents/skills/werewolf-debugging/SKILL.md`
