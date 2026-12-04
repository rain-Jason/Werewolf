---
name: werewolf-debugging
description: >-
  Runbook for running smoke-test.js, diagnosing UI/state/settlement bugs in
  tracker.js, preserving test assertion keywords when editing copy, and adding
  new roles or regression tests. Use this skill whenever debugging bugs,
  investigating test failures, changing UI text, or modifying tracker.js /
  smoke-test.js.
---

# 狼人杀项目调试与测试指南

## 一、运行回归测试

```powershell
# PowerShell 标准命令（在项目根目录执行）
$env:NODE_PATH = "C:\Users\Rain_Jason\.workbuddy\binaries\node\workspace\node_modules"
node smoke-test.js
```

### 环境与运行注意
- **依赖**：`smoke-test.js` 依赖 `jsdom`。若上述 `NODE_PATH` 不存在，请在临时目录或项目外安装 `jsdom` 并指向其 `node_modules`，不要把 `node_modules/` 提交进仓库。
- **中文路径与输出**：`smoke-test.js` 内部用 `path.join(__dirname, 'index.html')`，不要手工拼接路径。PowerShell 终端若中文乱码，可用 `node smoke-test.js | Out-File -Encoding utf8 test.log` 后检索。
- **随机座次波动**：每次测试随机发牌，总断言数在 **896–906** 之间微幅波动属正常（部分条件性断言随座次分布触发），但**失败数必须严格为 0**。修改核心联动后建议串行跑 3 轮确认无偶发失败。
- **避免循环信号中断**：不要在一个长 Bash `for` 循环里跑太多次（曾出现约 5 次后被 SIGTERM 中断导致误报失败），请单次或小批串行执行。
- **临时探针脚本**：复杂 bug 可写临时 jsdom 探针脚本快速复现，**定位修完后务必删除探针文件**，不要留在仓库中。

---

## 二、修改 UI 文案前必查的断言关键字红线

`smoke-test.js` 通过 `textContent.includes(...)` 校验关键面板与复盘文案，改动文案前先在 `smoke-test.js` 里 `grep` 确认：

| 区域 | 必须保留的关键字 / 规则 |
|---|---|
| 灯影预言家面板 | 标题须含 **`相反`** |
| 枪击面板 `#shoot-panels-box` | 须含 **`不能翻牌开枪`** |
| 摄梦人提示 `#dream-hint` | 须含 **`梦游出局`** 及 `${dream}号` |
| 觉醒隐狼模仿面板 | 须含 **`狼刀`** / **`猎人`** / **`无额外技能`** |
| 骑士结果提示 | 须含 **`出局`** |
| 觉醒守护白天复盘 | 须含 **`受守护未出局`** |
| 狼美人提示 `#beauty-result-box` | 固定为小灰字 12px **`恋人出局时殉情，被决斗失效`**（**不可含号码**） |
| 静态提示字号 | `.action-group small` 与 `[id$="-result-box"] span` 统一 `font-size:12px` |
| 熊面板与复盘 | 咆哮格式 `熊咆哮了！（存活熊：… ｜ 其中…在咆哮）`（`其中` 前必须有 `｜`） |
| 幸运儿面板 `#lucky-slot` | 空槽必须常驻 DOM；标题与 `持有礼物【xxx】` 合并在同一行，**不显示真实身份** |
| 复盘卡片标题 | 用户可见标题为 **`完整复盘`**（不要改回「完整战报」） |

---

## 三、高频 Bug 根因与排查清单

遇到以下症状时，直接按对应根因定位：

1. **点某个技能后，前面录好的狼刀/投票/警上/解药全没了**
   - 检查是否触发了整页 `renderTrackerUI()`。
   - `.num-pad` 由 `snapshotNumPads/restoreNumPads` 保护，投票与自定义行由 `snapshotInputRegions/restoreInputRegions` 保护（注意 `<select>` 必须按值存、走 `add*Row()` + `setSelectValue()` 还原，绝不能存 `innerHTML`）。
   - 非 `.num-pad` 独立按钮（如女巫解药 `btn-witch-heal`）必须在 `gameState` 中存状态并在渲染时还原。

2. **重新开一局残留上一局号码盘或开局就有人“死亡”**
   - 唯一新局入口是 `initTracker()` → 必须调 `renderTrackerUI(true)`（`freshStart=true` 跳过快照还原），且开局前清空旧 DOM 残留。
   - 换天 `advanceDay()` 必须在调用 `renderTrackerUI()` **之前**清掉号码盘 `data-val`、四个投票列表、`custom-skill-list`、`.cb-up/.cb-down`。

3. **Maximum call stack size exceeded（递归栈溢出）**
   - `renderTrackerUI()` 末尾调 `recalcAutoNightDeaths()`；因此 `recalcAutoNightDeaths()` 内部**严禁**调用 `renderTrackerUI()`，只能调局部刷新函数（如 `refreshWhiteCatPanel()`、`refreshPufferfishPanel()`、`refreshShootPanels()`）。

4. **出局后枪面板 / 愚者弹窗 / 白猫翻牌 / 狼美人殉情 / 觉醒狼美人替代 / 白狼王禁点没触发**
   - 检查改动出局名单的全部入口是否漏调联动：`toggleDeathBtn`、`clearDeathBtns`、`applyExileResult`、`markDayDeath`、`resolveShot`、`recalcAutoNightDeaths`。
   - 特别注意：**只改 `toggleDeathBtn` 会漏掉投票自动结算路径 `applyExileResult()`**。

5. **连环枪 / 多人同时出局时，前一个人的出局被清掉了**
   - `applyExileResult()` 开头会调 `clearAutoExileResult()`（只跳过 `dayCause==='gun'`）。
   - 一次标记多人（自爆、觉醒骑士、河豚带走等）必须用 `markDayDeath(seat, cause)` 或直接写 `todayExilePicks` + `dayCause`，禁止连调 `applyExileResult()`。

6. **某个角色抢了另一个角色的座位（如觉醒守卫抢守卫、觉醒摄梦人抢摄梦人、灯影抢预言家）**
   - 检查 `initTracker()` 是否用了模糊 `findSeat(name)` 而非精确匹配 `findSeat(name, true)`。

7. **一次性技能点错后无法撤销，或换天后盘全灰锁死**
   - 一次性消耗标记（如 `awakenBeautySaved`、`merchantGiftUsed`）必须挂在 **`advanceDay()` 跨天结算**，不要挂在点击瞬间。
   - 任何号码盘在未永久用尽前，必须保留【空】作为恢复退路。

8. **白猫/隐狼白猫翻牌后倒牌按钮消失、无法取消勾选**
   - `isUntargetable(seat)` 用于技能号码盘跳过目标，但 `createDeathNumPad` 必须对 pending 白猫/隐狼白猫放行，保留选中态按钮以便取消。

9. **局部刷新分支不生效**
   - 检查 `selectBtn` 等局部刷新守卫是否依赖了重构时已被删掉的旧 DOM id。
   - 检查是否有 `innerText`（在 jsdom 中为 `undefined`，必须全用 `textContent` / `option.text`）。

---

## 四、新增角色或修改技能的接入检查清单

新增一个角色或重要技能时，逐项核对：

1. **角色定义与配色**：`index.html` 加复选框（神职 `.role-god` / 大狼 `.role-wolf`），`presets.js` 视需要加预设；不含“狼”字的狼阵营角色加入 `isWolfRole()`。
2. **座位识别**：`initTracker()` 中精确匹配 `findSeat(name, true)`；不入狼刀序列的特殊狼从初始 `wolfSeats` 剔除。
3. **状态初始化与换天重置**：在 `gameState` 字面量声明字段；在 `advanceDay()` 明确区分「每日清空」「跨天固化」「跨夜持久」三类字段；一次性复盘事件配 `*Day` 时间戳。
4. **免疫与死因**：新增死因写入 `CAUSE_TEXT` 及 `SHOOTABLE_CAUSES` / `NO_GUN_CAUSES`；按四层免疫模型归位，不混入 `nightImmune`。
5. **渲染与局部刷新**：面板提示 ≤ 1 行且为 12px 小灰字；重绘后不丢的状态写入 `gameState`；可局部刷新则抽独立容器 + `refresh*Panel()`。
6. **复盘与测试**：接入 `advanceDay()` 分桶 `S(bucket, html)`；在 `smoke-test.js` 补全场景并连续跑 3 轮随机座次全绿。

---

## 五、编写与维护 `smoke-test.js` 的铁律

- **不要依赖预设内容写死人数或角色数**：预设可能随用户调整变化，需要特定组合时用 `useCustom`（重复身份设 `data-count`）。
- **取狼座位用 `gs.wolfSeats` / `isWolfRole()`**：`generateRoles` 生成的普狼名为 `狼1`、`狼2`，不是 `狼人`；验证“别的狼可自刀”时要排除 `awakenBeautySeat`。
- **不要用 `querySelector('.btn-num')` 测按钮是否可点**：1 号位随机可能恰好是技能本人而天然置灰，应定位具体非本人座位。
- **多步联动测试检查前置状态**：确认前一步的守护/免疫/死亡不会意外吃掉下一步的前置条件；测阵营胜负前确认不会先触发另一侧的屠边条件。
- **点【空】按钮的文本是 `空`**，不是 `无`；自定义技能行 `<option value>` 为 `N号(角色)`（无空格）。
- **改行为后反搜旧断言**：行为变更（如可开枪、入夜文案、面板隐藏时机）后，全局搜索 `smoke-test.js` 同步更新过时断言。
