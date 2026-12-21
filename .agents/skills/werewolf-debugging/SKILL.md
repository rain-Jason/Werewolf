---
name: werewolf-debugging
description: >-
  Code-verified runbook for running smoke-test.js, using its test harness
  helpers, preserving exact DOM/style/copy assertions, diagnosing state/UI
  bugs in tracker.js, and adding new roles or regression tests. Use this skill
  whenever debugging bugs, investigating test failures, editing UI text or
  styles, or modifying tracker.js / smoke-test.js.
---

# 狼人杀项目调试与回归测试指南（源码核对版）

## 一、运行回归测试

```powershell
$env:NODE_PATH = "C:\Users\Rain_Jason\.workbuddy\binaries\node\workspace\node_modules"
node smoke-test.js --quiet              # 日常单轮快检（~10s，内存预编译 + 3 槽 JSDOM 池复用）
node smoke-test.js --rounds=3 --quiet   # 核心联动改动后单进程连跑 3 轮（~30s）
node smoke-test.js                      # 完整逐条打印全部 ✅ 明细
```

- **规模与通过标准**：`smoke-test.js` 自动按 `index.html` 的 `<script src="...">` 顺序加载全部模块（含 `js/*.js`），共 **50 个** `scenarios.push` 块（编号至 `[场景48]`，含 `[场景8b]` 及两个同名 `[场景36]`）。每次随机洗牌发牌，执行约 **905–914 条** `check()`，**`fail` 必须严格为 0**。改核心联动建议跑 `--rounds=3 --quiet`（约 18s）验证随机座次稳定性。
- **中文编码与进程注意**：`smoke-test.js` 用 `path.join(__dirname, 'index.html')` 加载页面；PowerShell 乱码时可设 `[Console]::OutputEncoding = [System.Text.Encoding]::UTF8` 或重定向至 UTF-8 文件。避免单条命令做超长循环以防进程超时被中断误报。临时探针脚本用完必删。

---

## 二、`smoke-test.js` 测试框架与 Helper 速查（L8–85）

写新测试或排查失败时，直接使用顶部现成工具并避开以下陷阱：

| Helper | 签名与行为 | 关键陷阱（必看） |
|---|---|---|
| `boot()` | `async () => { dom, w, d }`，启动 jsdom 并等待预设与脚本就绪；自动 stub `w.alert`（打印日志）和 `w.confirm`（恒返 `true`） | 场景结束记得 `ctx.dom.window.close()` 释放内存 |
| `gsOf(ctx)` | `ctx.w.eval('gameState')`（因 `gameState` 是顶层 `let` 而非 `window` 属性） | **每次重调 `w.generateRoles()` 后 `gameState` 引用会被整体替换，必须重新 `gs = gsOf(ctx)`** |
| `usePreset(ctx, kw)` | 在 `#presetDropdown` 找**第一个** `textContent.includes(kw)` 的项，调 `handlePresetChange()` + `generateRoles()` | 重名 `desc`（`猎杀潜狼` 6/9人、`狼王摄梦人` 9/11人、`灯影预言家` 9/11人）只传名字会命中人数少的那项，需传 `'11人局 - (灯影预言家)'` 区分 |
| `useCustom(ctx, wolfN, vilN, gods)` | 设狼/民数量，勾选 `.god-cb[value="..."]`，调 `generateRoles()` | ① **不能直接用于 6 个预设专属身份**（`舞者`/`假面`/`熊`/`白猫`/`河豚`/`孤独少女` 不在 `index.html` 静态复选框中，须用 `usePreset`）；② **不会自动清空 `#presetDropdown.value` 和 `data-count`**，同一 `ctx` 先 `usePreset` 再 `useCustom` 会残留 `winMode`（如屠城）或重复张数！ |
| `pickPad(d, padId, num)` | 在 `#${padId}` 下找 `b.textContent === String(num)` 点击（若 `disabled` 则抛诊断错误），返回 `data-val` | ① 单选盘点击**已选中**的号码会直接取消选择（变 `'无'`），同夜重验同一人须先 `pickPad(..., '空')`；② 重置按钮文案：单选盘 `'空'`、多选盘（舞者/风声石像鬼）`'清空'`、死亡盘 `'平安'` |
| `check(name, cond, extra)` | 断言记录（失败打印 `❌` 与 `extra`，**不抛异常中断当前场景**） | 若前一步 DOM 操作抛错，则直接进外层 `catch` 报 `💥 场景异常` |

### 常用交互驱动写法（测试内无全局投票封装，直接调 `w.*`）
- **放逐投票**：`w.addExileVoteRow()` → 取 `#vote-exile-list .vote-row` → 设 `.vote-target.value = seat + '号'` → 勾 `.voter-cb[value="${v}"]` → 调 `w.autoCalculateExilePk()`。
- **平票 PK 投票**：先产出平票使 `gs.exilePkCandidates` 非空 → `w.addExilePkVoteRow()` → 操作 `#exile-pk-list .vote-row` → `w.autoCalculateExilePk()`。
- **警长竞选**：勾 `.cb-up` 并派发 `change`（或调 `w.onSheriffUpChange()`）→ `w.addSheriffVoteRow()`。
- **自定义技能行**：`w.addCustomSkillRow()` → `.target.value = "${seat}号(${role})"`（注意括号前**无空格**）。
- **重复身份造局**（如双狼王）：先 `useCustom`，再对 checkbox 调 `setAttribute('data-count', '2')`，再调 `w.generateRoles()` 并重取 `gs = gsOf(ctx)`。

---

## 三、修改 UI 文案 / 样式 / DOM 前必查的断言红线

### 1. 内联样式精确匹配（多一个空格都会挂！）
- **场景 31 全页扫描**：所有 `.action-group small` 的 `style` 属性必须包含无空格子串 **`font-size:12px`**；所有 `[id$="-result-box"] span` 默认提示必须含 **`font-size:12px`**；`#beauty-result-box span` 必须同时含 **`color:#7f8c8d`** 与 **`font-size:12px`**。
- `autoRoleLabel` / `trueRoleLabel` 配色必须为狼 **`#e74c3c`**、好人 **`#27ae60`**。

### 2. 严禁恢复的已废弃 DOM ID（测试显式断言 `=== null`）
- `.god-cb[value="幸运儿"]`、`#seer-res-good`、`#seer-res-bad`、`#mirror-result-input`、`#lucky-res-good`、`#knight-res-win`、`#knight-res-lose`、`#awaken-beauty-note`、`#tracker-converted-claw`、`#awaken-dream-act`。

### 3. 面板与复盘高频断言子串
- **局势与通用**：`#game-status-box` 含 `存活` / `游戏结束` / `狼人胜利` / `好人胜利` / `神职全部出局` / `平民全部出局` / `好人全部出局`（屠城模式下严禁含 `屠边`）；复盘 `[夜晚倒牌]` 格式为 `${seat} 号`（数字与 `号` 间有空格）。
- **查验与商人/守墓**：灯影标题含 `相反`；幸运儿 `.action-title` 单行同含 `幸运儿` 与 `持有礼物【查验】`（禁含真实身份）；商人跨天含 `礼物已赐予`；守墓人含 `被放逐者阵营` 与 `= 好人` / `(好人)` / `(狼人)`。
- **枪击 / 奶穿 / 愚者 / 骑士**：`#shoot-panels-box` 无枪态含 `不能翻牌开枪`（禁含旧文案 `被枪带走均无枪`）；`#milk-warn` 含 `奶穿`；`#fool-box` 含 `是否为「投票放逐」` / `已翻牌免死`；`#knight-notice` 含 `出局`。
- **摄梦 / 觉摄 / 觉石像鬼**：`#dream-hint` 与 `#hw-dream-hint` 含 `${seat}号` 与 `梦游出局`（`#tracker-night` 禁含旧静态小字 `梦游者免疫夜间伤害`）；`#awaken-dream-result` 匹配 `/有行动|无行动/`，尾注含 `不可连续两晚梦语` 与 `免疫夜间伤害`；觉醒石像鬼（单/风声双）选完后盘面常驻，**严禁出现 `撤回转化`**。
- **狼美 / 觉狼美 / 觉守 / 觉骑**：`#beauty-result-box` 精确等于 `恋人出局时殉情，被决斗失效`（禁含座位号）；觉狼美含 `昨晚已发动，今夜不可再发` / `挽歌幻象已用尽` / `${seat}号已代其出局` / `被觉醒守护抵消、未出局`（面板禁含 `被魅惑` 或 `↩`）；觉守含 `今日已在夜晚发动，白天不可再用` / `夜晚守护` / `白天守护` / `受守护未出局`；觉骑 `#awaken-knight-notice` 与复盘含 `入夜` / `继续白天` / `仍算戳中狼` / `本白天共决斗 2 次` / `以最后一次为准：入夜`（严禁出现 `不入夜` / `未真的戳中狼` / `可再决斗`）。
- **假面舞会 & 风声谍影**：假面含 `已进入舞池` / `未进入舞池`；舞者不足 3 人含 `技能失效`；熊含 `熊咆哮了` / `熊没有咆哮` / `存活熊`，且有 `其中` 时前面必有 `｜ 其中`；白猫含 `白猫翻牌` / `正式退场` / `隐狼·白猫`；河豚含 `已翻牌` / `翻牌出局` / `隐狼·河豚`（翻牌后为单按钮 `.selected` 态，**严禁出现 `撤回翻牌`**；非狼刀死因严禁含 `被狼刀，翻牌出局`）；隐狼面板含 `无刀` / `带刀` / `第二夜` / `无额外技能` / `无技能`（模仿当天 `#tracker-mimic` 常驻，**严禁出现 `撤销`**）。

---

## 四、高频 Bug 根因速查

1. **点某技能后前面录的状态丢失**：所有角色技能与号码盘必须写入 `gameState` 并由渲染函数单向输出（严禁只改 DOM 不存 `gameState`，已废除 `snapshotNumPads`/`padVal`/`getVal`）；动态投票/自定义行由 `snapshotInputRegions` 保护（`<select>` 必须走 `add*Row()` + `setSelectValue()` 按值还原，禁存 `innerHTML`）。
2. **开新局残留上一局操作或换天未清**：`initTracker()` 重置完整 `gameState`、清空投票/自定义行并调 `renderTrackerUI(true)`；`advanceDay()` 换天必须将所有 `*Tonight` 字段归 `null` 并清空 4 个投票列表、`custom-skill-list`、`.cb-up/.cb-down`。
3. **递归栈溢出**：`renderTrackerUI()` 末尾调 `recalcAutoNightDeaths()`，故 `recalcAutoNightDeaths()` 内严禁调 `renderTrackerUI()`（改用 `refresh*Panel()`）。
4. **出局联动漏触发**：检查全部出局改动口（`toggleDeathBtn`、`clearDeathBtns`、`applyExileResult`、`markDayDeath`、`resolveShot`、`recalcAutoNightDeaths`），尤其别漏投票自动结算出口 `applyExileResult()`。
5. **多人出局互相冲掉**：`applyExileResult()` 会清 `autoExilePicks`（仅留 `dayCause==='gun'`）；同时标多人必须用 `markDayDeath(seat, cause)` 或直接写 `todayExilePicks` + `dayCause`。
6. **风声角色在自定义局不显示面板**：检查 `isFengshengBoard()`（需 `awakenGargoyleSeats.length >= 2`）门控。
7. **随机座次偶发挂 1 条断言**：常见于测试直接取 `playerMap[0]` 或 `.querySelector('.btn-num')` 撞上技能本人/狼人/觉醒狼美人（禁自刀）；应显式 `.find()` 过滤掉冲突座位。

---

## 五、场景分布索引（定位失败场景行号）

- **场景 1–10（L88–530）**：隐狼基础模仿、商人/幸运儿、骑士、预女猎守、配色、隐狼猎人枪、枪面板跨天消失（`8b`）、预言家/魔镜自动判定
- **场景 11–17（L531–1006）**：夜间自动倒牌、猎人/狼王开枪、摄梦人、屠边/屠城、奶穿与连环枪、灯影预言家、愚者免死
- **场景 18–35（L1007–3089）**：石像鬼/守墓人、白狼王/恶灵骑士、狼美人/觉狼美/觉守/觉狼王/觉骑深度边界、重绘快照（`25`）、新局清空（`27`）、12px 样式扫描（`31`）、复盘顺序与防重复（`35`）
- **场景 36a（L3090–3306）**：单觉醒石像鬼转化、觉醒摄梦人、女巫双药互斥
- **场景 36b–38（L3307–3494）**：假面舞会（舞者共舞、假面询问/面具、参舞免刀、毒免与共舞一次限制）
- **场景 39–48（L3495–4342）**：风声谍影（双石像鬼、孤独少女、熊、白猫、河豚）与觉醒隐狼扩展模仿全联动
