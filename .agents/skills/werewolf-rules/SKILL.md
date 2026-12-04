---
name: werewolf-rules
description: >-
  Complete reference of current, final-truth Werewolf role abilities, night/day
  resolution mechanics, board-specific rules (Awaken series, Masquerade,
  Fengsheng), Awaken Hidden Wolf mimic branches, and unconfirmed edge cases.
  Use this skill whenever adding, modifying, or verifying role logic, death
  causes, immunity, win conditions, or panel/recap ordering in tracker.js or
  presets.js.
---

# 狼人杀全角色规则与联动参考（当前最终生效版）

> 本文档只记录**当前代码已生效的最终规则**（已去除历史中间态）。核心架构不变量与免疫/死因总纲见根目录 `AGENTS.md`。

---

## 一、经典与扩展神职

- **预言家**：自动判定（`seerVerdict`：狼→查杀，非狼→金水），不可连续两晚验同一人（`lastSeerChecked` 置灰）。本夜查验结果立即固化在 `seerTonight` / `seerTonightVerdict`，换天转存 `lastSeerCheckedVerdict`，**不受同夜或后续石像鬼转化影响**。
- **灯影预言家**：`lampVerdict()` = `seerVerdict()` 取反（验狼出金水、验好人出查杀）；**阵营算平民**（`campOf` 返回 `villager`）；不可连验；复盘同时记显示结论与真实结论。
- **魔镜少女**：自动查验真实底牌，用 `checkRoleOf(seat)`（隐狼模仿后显示模仿身份；**转化者显示真实底牌**而非「转化者」）；选号时立即固化 `lastMirrorCheckedRole`（不受后续转化影响）；不可连查。
- **女巫**：每晚最多一瓶药（**双药互斥**，用解药自动清毒药，下毒自动取消解药）。解药状态用 `gameState.witchHealActive` 持久化以防整页重绘丢失。与守卫/隐狼守卫同目标 = **奶穿**（`milk`，出局且可开枪）。
- **守卫**：不可连守同一人；**只挡狼刀、不挡毒**（`knifeImmune`）。
- **猎人 / 狼王**：出局且死因在 `SHOOTABLE_CAUSES` 中可翻牌开枪；允许连环枪（`gun` 可开枪）；白狼王不含在翻牌开枪中。**出局当天未开枪，换天后技能框自动消失**（`shotUsed` 置 true）。
- **愚者**（已与「白痴」合并）：仅被**投票放逐**（死因为空或 `exile`）时弹窗确认翻牌免死；翻牌后丧失投票权（`getEligibleVoters()` 剔除），但仍可被投，再次被放逐照常出局。`applyExileResult` 对翻牌当天加守卫防止被重新预选。
- **骑士**：白天自动决斗（`effectiveRoleOf` 判阵营）：决斗狼→狼出局，文案提示跳过放逐投票（**白天放逐区故意保留不隐藏**）；决斗好人→骑士出局，**放逐投票照常进行**。
- **摄梦人**：
  - 梦游者进入 `nightImmune`（免疫刀/毒）；
  - 摄梦人夜间出局（含手动勾选倒牌）→ 当晚梦游者陪葬（死因 `dream`，不可开枪）；
  - 连续两晚梦同一人 → 梦游出局（`dream`）。
  - 与隐狼模仿摄梦人**互通**：以「梦游者」为准，`prevDreams = [lastDreamed, hiddenWolfLastDream]`，连续两晚被任意一方梦中即出局，且真摄梦人提示框 `updateDreamHint` 与隐狼提示框 `updateHwDreamHint` 均互通提示。
- **守墓人**：被动技能，**只公布前一天被投票放逐者（`!dayCause || dayCause === 'exile'`）的阵营**（`graveCampLabel`：狼人/好人，转化者算狼），不报具体身份。**延迟一天播报**：当天放逐存入 `gravePendingDeaths`，换天后转入 `graveLastDayDeaths`，第二天夜晚面板显示并写入第二天复盘。
- **奇迹商人 & 幸运儿**：
  - 幸运儿不是可选身份，由商人选人后在独立常驻槽 `#lucky-slot` 动态生成（**商人死后幸运儿面板仍保留**）。
  - 商人**一局只能赐予一次**（当天可改/点空，换天固化 `merchantGiftUsed=true` 锁盘）。
  - 赐予狼人：**不弹 alert、不生成幸运儿面板**，商人当夜被弹死（`merchant`，不可开枪）。
  - 幸运儿标题与礼物合并一行：`🍀 [X号 幸运儿] 持有礼物【xxx】（一次性）`，**不显示真实身份**。
  - 礼物范围：查验不能验自己（自动判定 `seerVerdict`）；**守护与毒药可以对自己用**；**守护礼物只挡刀、不挡毒**（`knifeImmune`）。

---

## 二、大狼与觉醒系列

- **石像鬼**：初始不入 `wolfSeats`，其它狼全出局（进 `deadHistory`）后 `syncGargoyleArmed()` 自动带刀；夜间侦查显示具体身份（`autoRoleLabel` 红/绿）；面板置顶于守卫前。
- **白狼王**：白天自爆带走一人（`selfBlast` 不可开枪；被带走者 `blast` **可以翻牌开枪**）；点【空】取消；换人时先 `unmarkDayDeath(旧目标)`；自爆复盘带 `whiteWolfBlastDay` 仅报当天；白狼王已出局时面板禁点。
- **狼美人**（普通）：每晚魅惑一人，**不可连续两晚魅惑同一人**（`beautyLastCharmed`）；**可以自刀**；恋人跨天仍有效；出局时恋人殉情（夜间走 `recalcAutoNightDeaths`，白天走 `syncBeautyLoverDay`），**被骑士决斗扎死（`duel`）时技能失效**。面板静态提示固定为小灰字「恋人出局时殉情，被决斗失效」（不带号码）。
- **恶灵骑士**：无被动面板，自动结算。被毒→下毒者出局自己免死；被预言家/灯影/魔镜查验→查验者出局（死因 `reflect`，不可开枪）。同验同毒允许同时反弹多人；查验类选择立即触发 `recalcAutoNightDeaths`。
- **觉醒狼王**：初始 2 爪（`awakenWolfKingClaws=2`），可亲传 1 爪给存活狼队友（当天可点空收回，跨天 `awakenWolfKingGrantDay` 锁定并隐藏亲传盘）。未亲传时出局开两爪面板，已亲传剩一爪。**被毒走自己不能用爪击，但已传给队友的爪仍有效**。当天未爪击换天清零。
- **觉醒狼美人**：
  - **不能自刀**（狼刀盘排除 `awakenBeautySeat`）。
  - **隔一晚发动一次**（`awakenBeautyLockedTonight()` 锁盘一天，锁盘期间保留【空】作为反悔口子；锁盘不影响已魅惑恋人的替代）。
  - **魅惑仅当晚有效**：换天时若未固化 `saved`，自动清空 `awakenBeautyCharmed = null`。
  - **一次性替代机制**：第一次出局由被魅惑者替代（死因 `replace`），本人存活；当天内可改/换人（换人时转移替代），**换天时固化 `awakenBeautySaved = true` 后永久失效**（整盘含【空】锁死，任何入口不可重置）。
  - **同框再次点击**：当天若同一出局框内已有替代，再点她本人则撤回替代改记她本人出局；不同框（夜被替代、白天放逐）则两边都留。
  - **替代落点被觉醒守护抵消**：置 `awakenBeautyVoided = true`（一层伤害耗尽幻象，双方均不出局），她本人白天可正常被投出；换天固化 `saved` + `blockedByGuard`；撤销决斗可恢复 `voided = false`。
- **觉醒骑士**：
  - 决斗好人→双方同死 + `awakenKnightStopped = true`（号码全灰但保留【空】可撤销）+ 继续白天。
  - 决斗狼人（含被觉醒守护保住的狼、含被觉醒狼美人幻象替代或被盾抵消的情况）→ **一律算戳中狼，入夜**；决斗盘**不置灰**（允许继续戳）。
  - **觉醒盾结算顺序**：**先结算死亡、再结算盾**（绝不对被守护目标提前 return；盾只保被守护者，不保决斗他的骑士）。
  - **复盘与撤销**：`awakenKnightDayDuels` 逐条记录本白天全部决斗；条数 ≥ 2 时加汇总行「以最后一次为准：入夜/继续白天」（`night = !!last.isWolf`）。点【空】回滚最后一次出局并**整体清空 `awakenKnightDueled` 与 `stopped`**（保证永不灰死），更早决斗记录保留。跨天不自动解锁整局已决斗目标。
- **觉醒守卫**：
  - **每天一次，夜/昼二选一互斥**（`awakenGuardPhase: 'night' | 'day' | null`）：发动所在阶段可改/点空撤销，另一阶段整盘含【空】锁死；不可连续两天守同一人（`awakenGuardLastTarget`）。
  - 夜间面板位于**狼刀之前**；复盘区分「夜晚守护 / 白天守护」。
  - 被守护者 `isAbsolutelyImmune`：夜晚免疫一切，白天可在放逐框勾选记录但不出局。
- **觉醒石像鬼**（单石像鬼 11 人板）：
  - 首夜选狼队相邻好人转化为「转化者」（`campOf` 归 `wolf`、`effectiveRoleOf` 返回「转化者」）；当天可撤回，跨天锁定，复盘只报首夜。
  - 其余狼全出局前转化者保留原技能；全出局后 `syncConvertedArmed()` 并入狼队带刀（**无独立爪击框，不给双刀，无独立转化者说明框**）。
  - 转化者出局后隐藏觉醒石像鬼技能框。面板位于预言家与觉醒摄梦人之后。
- **觉醒摄梦人**：每晚必选梦语者（不可连梦同一人，梦语者进 `nightImmune`）。选号后在 `#awaken-dream-result` 自动显示「有/无行动」（静态按 `campOf !== 'villager'` 判定）；第二夜起可点选「梦语出局」（`selected` 高亮，死因 `dreamword` 不可开枪）。

---

## 三、假面舞会（11 人板：舞者 + 假面）

- **舞者**：第二夜起一排多选 3 人共舞（`#tracker-dancer`，满 3 人 FIFO 替换）。
  - 三人按面具翻转后的两阵营（`masqueradeCampOf`：`'wolf' | 'good'`）判定：同阵营无事，不同阵营**人数少的一方出局**（死因 `dance`，不可开枪）。
  - 选自己 = 参舞，当夜三人进 `knifeImmune`（只挡狼刀、不挡毒）。
  - **每人整局只能共舞一次**（`dancerDancedBefore` 跨夜持久置灰）；剩余未共舞存活人数 < 3 时技能失效不渲染号码盘。
  - 舞者与假面均在 `poisonImmune` 中（**免疫女巫毒药**）。
- **假面**：`isWolfRole` 归狼，初始不入 `wolfSeats`，三普狼全出局后 `syncMasqueradeArmed()` 自动带刀。舞者后单独行动：选人询问是否进舞池（`#masquerade-ask-result` 自动答复）；可发一张面具（可空过）翻转目标在共舞中的阵营。

---

## 四、风声谍影（11 人板：双觉醒石像鬼 + 觉醒隐狼 + 熊 + 白猫 + 孤独少女 + 河豚）

- **板子判定**：`isFengshengBoard()` = `awakenGargoyleSeats.length >= 2`；预设显式指定 `winMode: "屠城"`。
- **行动框顺序**：孤独少女 → 摄梦人 → 狼队 → 觉醒隐狼 → 预言家 → 魔镜少女 → 女巫 → 觉醒石像鬼 → 熊 → 夜晚倒牌 → 白猫。
- **双觉醒石像鬼 & 卡刀**：
  - 单个多选盘 `#tracker-fengsheng-gargoyle` 直接点选 2 名转化目标（按石像鬼座次升序绑定），候选为两石像鬼相邻座位（排除石像鬼自己，**允许包含相邻的觉醒隐狼**）。
  - `syncFengshengKnife()` 卡刀逻辑：石像鬼存活→石像鬼带刀；石像鬼全死且仅剩 1 名孤狼（用 `Set` 去重防止被转化隐狼重复计数）→ 该孤狼带刀；多名互不见面狼并存→`wolfSeats` 为空（卡刀提示）。
- **熊**：独立容器 `#bear-panel` 实时刷新。沿环状找左右最近存活者（`bearNearestAlive(seat)`），用 `bearSeesAsWolf()` 判定（隐狼模仿好人不咆哮，转化者算狼）。双熊（真熊 + 隐狼熊）**取或**；格式一行：`熊咆哮了！（存活熊：2,11 ｜ 其中2在咆哮）` / `熊没有咆哮（存活熊：无）`。熊已出局也宣布「没有咆哮」。
- **白猫**：独立容器 `#white-cat-panel` 局部刷新。任何原因出局勾选的当下立即 `flipWhiteCat(seat, phase)` 翻牌免死（不入 `deadHistory`，进入 `isUntargetable` 不能被技能指定，但**保留倒牌按钮以便取消勾选撤回**，且仍可投票）：夜晚翻牌→当天放逐结束后 `commitWhiteCatOut()` 退场；白天放逐翻牌→次日放逐结束后退场；退场后技能框立即消失。
- **孤独少女**：首夜常驻号码盘可改选暗恋对象，跨天锁定。遵循 **3×2 正交规则**：
  - **局内阵营（`campOf`）与查验结果**：完全取决于**自身是否被转化**（未转化→民/金水，被转化→狼/查杀）。
  - **个人胜利条件**：跟随暗恋对象阵营（目前在面板与复盘文案说明）。
- **河豚**：
  - **只有河豚（及模仿河豚的隐狼）不能投自己**（非通用规则），`refreshSelfVoteRestriction()` 与愚者禁投 `||` 合并。
  - 放逐投票后可主动翻牌（`pufferfishFlip()`），带走第一轮 + PK 轮（若河豚在 PK 台）所有投河豚的玩家（死因 `pufferfish`，写 `todayExilePicks` 不放 `autoExilePicks`）；**河豚票多仍照常出局**。
  - 当天内可 `pufferfishUnflip()` 撤回（仅删 `dayCause==='pufferfish'`），跨天锁死消失。
  - 狼刀河豚：**仅在被刀当晚**（`nightCause[pf]==='knife'`）实时提示翻牌出局，次日消失；其它死因不误报。
- **觉醒隐狼（模仿全分支）**：
  - 初始不入 `wolfSeats`，其它狼全出局自动带刀；未模仿不带刀时预言家验出金水。
  - 切换/撤销模仿时 `resetMimicState()` 清空全部模仿残留字段，并局部刷新 `refreshHiddenWolfBox` / `refreshBearPanel` / `refreshHwPufferfishPanel`。
  - **生效时机**：白天/被动技能（熊 / 河豚 / 白猫）**当天即生效**；夜晚主动技能（预言家 / 魔镜 / 女巫毒 / 守卫 / 摄梦人 / 额外狼刀）**第二夜起生效**。
  - **各分支要点**：狼人=带刀后额外一次性狼刀；预言家=不可连查；魔镜=查真实底牌；女巫=一瓶毒药；守卫=只挡刀不挡毒；摄梦人=可连续摄梦、与真摄梦人互通；熊=双熊取或；河豚=独立 `#hw-pufferfish-panel` 带走投隐狼者；白猫=独立 `#hw-white-cat-panel` 独立翻牌；平民/觉醒石像鬼/孤独少女=获得身份、无额外技能。

---

## 五、胜负判定与复盘顺序

- **胜负模式（`winMode()`）**：优先用预设 `winModeOverride`（如风声谍影=`屠城`），否则 `players >= 9 ? '屠边' : '屠城'`。实时按 `currentDeadSet()` 结算（排除 pending 白猫/隐狼白猫、排除觉醒守护免疫者），狼全灭优先判好人胜。
- **复盘分桶顺序**：
  - 夜：`merchant → gargoyle → grave → guard → dreamer → agNight → knife → awakenWK → awakenBeauty → beauty → hiddenWolf → seer → witch → lamp → mirror → bear → awakenDreamer → nightDeaths → nightResult`（及 `lonelyGirl` 等）
  - 白天：`custom → sheriff → knight → awakenKnight → whiteWolf → agDay → gun → badge → exile → pufferfish → fool → dayDeaths → dayResult`
  - 连环枪按因果排序（非 `gun` 死因在前，`gun` 死因在后）。

---

## 六、待确认项（未经用户拍板，切勿擅自修改）

1. 恶灵骑士反弹目前未覆盖「觉醒隐狼模仿魔镜少女」（`tracker-hw-mirror`）的查验。
2. 觉醒隐狼模仿石像鬼/恶灵骑士时落入无额外技能分支（不要简单把 `buildMimicSkillUI` 的 `includes('狼')` 改为 `isWolfRole()`，避免误给额外狼刀）。
3. 孤独少女的个人胜负目前仅文案说明，未改全局胜负判定器。
4. `presets.js` 第 16 项 `desc` 保持「觉醒骑士」不动（用户明确指示）。
