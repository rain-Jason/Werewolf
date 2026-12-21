---
name: werewolf-rules
description: >-
  Code-verified reference of all Werewolf role abilities, 9-step night/day
  resolution mechanics, board-specific rules (Awaken series, Masquerade,
  Fengsheng), Awaken Hidden Wolf mimic branches, 35-bucket recap order, and
  unconfirmed edge cases. Use this skill whenever adding, modifying, or
  verifying role logic, death causes, immunity, win conditions, or panel/recap
  ordering in tracker.js or presets.js.
---

# 狼人杀全角色规则与联动参考（源码核对最终版）

> 本文档已逐行对照 `js/*.js` / `presets.js` / `assigner.js` / `index.html` 校准。核心架构不变量与模块地图见根目录 `AGENTS.md`。

---

## 一、经典与扩展神职

- **预言家**：自动判定 `seerVerdict(seat)`（狼→查杀，非狼→金水；未模仿且未带刀的觉醒隐狼→金水），不可连验（`lastSeerChecked` 置灰）。查验结论在选号当下即固化到 `seerTonight` / `seerTonightVerdict`，换天转存 `lastSeerCheckedVerdict`，**同夜或后续石像鬼转化不会改写已验出的金水**。
- **灯影预言家**：`lampVerdict()` = `seerVerdict()` 取反（验狼出金水、验好人出查杀）；**阵营计入平民**（`campOf` 返回 `'villager'`）；不可连验且禁验自己；复盘同时记录显示结论与括号内真实结论。
- **魔镜少女**：自动查验具体身份，走 `checkRoleOf(seat)`（隐狼模仿后显示模仿身份；**单/多转化者均显示真实底牌**，不显示「转化者」）。选号当下固化 `lastMirrorChecked` + `lastMirrorCheckedRole`，跨天及后续转化均不改写；不可连查且禁查自己。
- **女巫**：同夜双药互斥（点解药自动清 `#tracker-poison` 的 `data-val`，选毒药自动取消解药按钮）。解药状态存 `gameState.witchHealActive` 防止整页重绘丢失。同守（守卫或隐狼·守卫）同救 = **奶穿**（`milk`，出局且可开枪，女巫面板 `#milk-warn` 实时告警；注：幸运儿守护礼物 + 解药也会触发 `guarded && healed` 判 `milk`，但 `#milk-warn` 文案仅对守卫/隐狼守卫显示）。
- **守卫**：不可连守同一人（可空守）；**只挡狼刀、不挡毒**（`knifeImmune`）。
- **猎人 / 普通狼王**：`shooterSeats()` 汇总猎人、普通狼王（排除白狼王与觉醒狼王）及被觉醒狼王亲传的队友。出局且 `SHOOTABLE_CAUSES.includes(deathCauseOf(s))` 时在 `#shoot-panels-box` 生成枪面板；允许连环枪（`gun` 可开枪）。**出局当天未选开枪目标，换天 `advanceDay()` 自动置 `shotUsed[s] = true`，次日面板消失**。
- **愚者**（原白痴已合并）：仅白天出局按钮被勾且死因为空或 `'exile'` 时，在 `#fool-box` 弹出确认框（`foolFlipSurvive` / `foolDeclineFlip`）。翻牌免死后置 `foolFlipped` + `foolLostVote`，从 `getEligibleVoters()` 剔除并置灰投票复选框（`updateDaytimeLinks` 重建投票行后必须补调 `updateVoteRowsForFool()`），但仍作为可被投目标；`applyExileResult` 对 `foolFlipDay === day` 加守卫防止同日票型重选回出局；再次被放逐照常出局。
- **骑士**：白天发言阶段一次性自动决斗（按 `effectiveRoleOf(target)` 判 `isWolfRole`）：决斗狼→目标 `duel` 出局，提示跳过放逐投票（**白天放逐区故意保留不隐藏**）；决斗好人→骑士 `duel` 出局，提示投票照常。
- **摄梦人**：
  - 梦游者进 `nightImmune`（免疫刀/毒），禁选自己；
  - 摄梦人夜间出局（`autoNightDeaths ∪ manualNightDeaths`）→ 当晚梦游者陪葬（`dream`，不可开枪）；
  - 连续两晚成为梦游者 → 梦游出局（`dream`）。
  - **与隐狼·摄梦人双向互通**：以梦游者为准，`prevDreams = [lastDreamed, hiddenWolfLastDream]`、`curDreams = [dream, hwDream]`，连续两晚被任意一方梦中即出局，`updateDreamHint()` 与 `updateHwDreamHint()` 均互通警告。
- **守墓人**：被动面板置顶于守卫前。**只记录被投票放逐者**（`!dayCause[d] || dayCause[d] === 'exile'`，自爆/枪击/决斗/殉情/替代均排除），且**只报阵营**（`graveCampLabel`：狼人/好人，转化者算狼）。**延迟一天播报**：当日放逐先存 `gravePendingDeaths`，换天后赋给 `graveLastDayDeaths`，次夜面板显示并记入次日复盘。
- **奇迹商人 & 幸运儿**：
  - 幸运儿非可选身份，槽位 `#lucky-slot` 在 `#tracker-night` 内**独立于商人面板常驻渲染**（商人死后未用完的礼物面板仍在）。
  - 商人禁选自己，**一局只能赐予一次**（当天可改目标/换礼物/点【空】，换天固化 `merchantGiftUsed = true` 后整盘含【空】锁死）。
  - 赐予狼人（`isWolfRole(effectiveRoleOf(luckySeat))`）：**不弹 `alert`、不生成幸运儿面板**，商人当夜被弹死（`merchant`）。
  - 幸运儿面板标题单行整合：`🍀 [X号 幸运儿] 👁️ 持有礼物【查验】（一次性）`，**不显示真实身份**。
  - 礼物规则：查验禁验自己（自动 `seerVerdict`）；**守护与毒药可对自己用**；守护礼物进 `knifeImmune`（**只挡刀、不挡毒**）；毒药若毒恶灵骑士同样触发 `reflectPoison` 反弹幸运儿。

---

## 二、大狼与觉醒系列

- **石像鬼**：初始不入 `wolfSeats`，其余狼全进 `deadHistory` 后 `syncGargoyleArmed()` 自动带刀并入 `wolfSeats`；每晚侦查具体身份（`autoRoleLabel`，转化者显示「转化者」红字）；面板置顶于守卫前。
- **白狼王**：白天自爆带走一人（自身 `selfBlast` 无枪；目标 `blast` **可翻牌开枪**）。点其它号码直接换目标（先 `unmarkDayDeath` 旧目标），点【空】調 `undoWhiteWolfBlast()` 撤销；若白狼王已在 `tonightDeaths` 或 `todayExilePicks` 中且未自爆，面板变为「已出局，无法自爆」。复盘凭 `whiteWolfBlastDay === day` 仅报当天。
- **狼美人**（普通）：每晚魅惑一人（禁选自己，不可连魅同一人 `beautyLastCharmed`）；**可以自刀**；恋人跨天持续有效（不重新魅惑时仍保持上一任 `beautyCharmed`，但复盘凭 `beautyCharmDay === day` 只在重新魅惑当晚输出）。出局时恋人殉情（夜间走 `recalcAutoNightDeaths`，白天走 `syncBeautyLoverDay`，死因 `lover`），**自身死因为 `duel` 时技能失效**。`#beauty-result-box` 固定小灰字 `恋人出局时殉情，被决斗失效`。
- **恶灵骑士**：无面板，自动反弹（死因 `reflect`）：
  - 被毒（女巫毒 / 隐狼毒 / 幸运儿毒）→ 自身免死，下毒者出局；
  - 被查验（`tracker-seer` / `tracker-lamp` / `tracker-mirror`）→ 查验者出局（若查验者受觉醒守护 `absImmune` 则免死）。同夜被多人查/毒则多人同时反弹出局。
- **觉醒狼王**：初始 `awakenWolfKingClaws = 2`。紧随狼刀后可亲传 1 爪给存活狼队友（`#tracker-awaken-wk`）：**当天常驻盘可直接点另一队友换人、再次点击已选号或点【空】收回**；跨天后 `awakenWKGrantLocked()` 锁定并隐藏亲传面板。未亲传出局渲染双爪盘（`tracker-awaken-wk-shot-0/1`），已亲传渲染单爪。被毒出局自身无爪击，但**已亲传队友仍保留开枪权**。出局当天未爪击，换天 `claws` 归零。
- **觉醒狼美人**：
  - **不可自刀**：狼刀盘 `createNumPad('wolf', gameState.awakenBeautySeat)` 排除她本人。
  - **隔一晚冷却**：`awakenBeautyLockedTonight()`（`day - lastDay === 1`）锁住全部号码，但保留【空】（点【空】清空 `lastDay` 可作为法官反悔口子）。锁盘不影响当晚替代结算。
  - **魅惑仅当晚有效**：换天时若 `!awakenBeautySaved`，清空 `awakenBeautyCharmed = null`。
  - **首次出局替代与跨天永久失效**：当天内无论夜刀/毒/手勾倒牌或白天放逐/枪击/决斗/自爆，首次出局均由恋人替代（`replace`），且当天可点其它号码直接转移替代或点【空】撤回；**同框内第二次点她本人则撤回替代改记她本人出局**（跨框则两边都留）。`advanceDay()` 固化 `awakenBeautySaved = true` 后**永久失效**（`awakenBeautySpent()` 为真，整盘含【空】锁死）。
  - **恋人正受觉醒守护**：替代被盾吃掉，置 `awakenBeautyVoided = true`（谁都不死，但幻象当天即耗尽，她本人白天可被正常放逐投出），换天固化 `saved` + `awakenBeautyBlockedByGuard`。
- **觉醒骑士**：
  - 每人每局最多被决斗一次（`awakenKnightDueled`），禁选自己与昨夜死者。
  - **戳到狼人**（含被挽歌幻象替代、替代被盾抵消、或狼本人受觉醒守护未死）→ **一律算戳中狼，入夜**；决斗盘**保持可点不置灰**。
  - **戳到好人** → 先对目标和骑士分别调 `markDayDeath(..., 'duel')`（**先结算死亡、再结算觉醒盾**：盾只保被守护者本人，绝不连带保护骑士），置 `awakenKnightStopped = true`（号码全灰，**保留【空】**），继续白天。
  - **复盘与点【空】解锁**：`awakenKnightDayDuels` 逐条输出本白天全部决斗（同一目标重戳原地覆盖），≥ 2 条时追加汇总行「以最后一次为准：入夜/继续白天」（`night = !!last.isWolf`）。点【空】回滚最后一次决斗（含恢复 `voided` 幻象）并**整体清空 `awakenKnightDueled` 与 `stopped`**，保证换天后或误触后永不锁死。
- **觉醒守卫**：
  - **每日一次，夜/昼二选一互斥**（`awakenGuardPhase`）：夜间框排在狼刀前（1.55 段），白天框排在白狼王后（4.57 段）；一侧选号后另一侧整盘含【空】锁死；不可连续两天守同一人（`awakenGuardLastTarget`）。
  - `isAbsolutelyImmune` 在 `recalcAutoNightDeaths` 最末尾剔除（连陪葬/梦游/梦语/共舞都挡），白天允许勾选放逐框记录票型但不入 `realDeaths` / `currentDeadSet`。
- **觉醒石像鬼**（非风声单石像鬼板）：始终在 `wolfSeats` 中参与狼刀；面板排在觉醒摄梦人之后（1.9 段），首夜常驻候选盘 `#tracker-awaken-gargoyle` 从 `convertedCandidates()`（全体狼阵营环状相邻好人）中选 1 名转化者（**当天可点他号直换、再次点击已选号或点【空】取消，无独立撤回按钮；跨天整盘置灰锁死**，转化者入 `deadHistory` 后面板消失）。其余狼全死前转化者保留原技能（无独立转化者面板），其余狼全死后 `syncConvertedArmed()` 并入 `wolfSeats` 带刀。
- **觉醒摄梦人**：每晚必选梦语者（禁自己、禁连梦 `awakenDreamedLast`；梦语者入 `nightImmune`）。选号后 `#awaken-dream-result` 自动按 `campOf(target) !== 'villager'` 显示「有行动」（神/狼，红）或「无行动」（民，绿）。第二夜起可切换 `toggleAwakenDreamKill()` 将梦语者「梦语出局」（`dreamword`，可被觉醒守护挡下）。

---

## 三、假面舞会（11 人板：舞者 + 假面）

- **舞者**：第二夜起一排多选盘 `#tracker-dancer` 点选 3 人（满 3 人再点新号按 FIFO 挤掉最早选的；重置按钮文案为 **`清空`**）。
  - 阵营按 `masqueradeCampOf(s)`（`'wolf' | 'good'`，当夜在舞池内且被假面发面具者阵营翻转）判定：3:0 同阵营无事；2:1 不同阵营则**人数少（1 人）的一方出局**（`dance`，可被觉醒守护挡下）。
  - 选舞者自己 = 参舞（`dancerIncluded`），当夜舞池三人进 `knifeImmune`（只挡狼刀、不挡毒）。
  - 换天时本夜舞池三人并入 `dancerDancedBefore` 永久置灰（每人整局限共舞一次）；`dancerAvailableSeats().length < 3` 时显示「可共舞人数不足三人，技能失效」。
  - 舞者与假面均在 `poisonImmune` 中（免疫一切毒药）。
- **假面**：初始不入 `wolfSeats`，其余狼全进 `deadHistory` 后 `syncMasqueradeArmed()` 并入带刀。舞者后行动：询问一名非己玩家是否进舞池（`#masquerade-ask-result` 自动答复）；可对一名非己玩家发面具（可空过），触发重算与重绘。

---

## 四、风声谍影（11 人屠城板：`isFengshengBoard()` 特化）

- **触发条件**：`awakenGargoyleSeats.length >= 2`（预设 `[21]` 显式 `winMode: "屠城"`）。**孤独少女、熊、白猫、河豚面板及河豚禁自投均要求 `isFengshengBoard()` 为真**。
- **夜间面板顺序**：孤独少女 → 摄梦人 → 狼队 → 觉醒隐狼 → 预言家 → 魔镜少女 → 女巫 → 觉醒石像鬼 → 熊 → 夜晚死亡 → 白猫（+ 隐狼白猫）。
- **双觉醒石像鬼 & 卡刀**：
  - 合并为常驻多选盘 `#tracker-fengsheng-gargoyle`（重置按钮为 **`清空`**），最多选 2 个目标（**点已选取消、满 2 人再点新号按 FIFO 自动替换最早选的目标、跨天整盘置灰锁死，无独立撤回按钮**），按石像鬼座次升序映射到 `fengshengConverted` / `fengshengConvertedBy`；候选仅取**两只觉醒石像鬼**的环状相邻好人，且**允许相邻的觉醒隐狼进入候选**。
  - `syncFengshengKnife()`：有存活石像鬼→石像鬼开刀；石像鬼全死且 `Set([hiddenWolfSeat, ...convertedSeats])` 存活仅 1 人→该孤狼开刀；≥ 2 名不见面狼并存→`wolfSeats = []`（面板红字提示「卡刀」）。
- **熊**：`#bear-panel` 局部刷新。`bearNearestAlive(seat)` 沿环状跳过 `currentDeadSet()` 找左右最近存活者，用 `bearSeesAsWolf(x)`（隐狼模仿好人视为好人、模仿狼视为狼；转化者算狼；未转化孤独少女算民）。真熊与隐狼熊**取或**，熊死后仍输出「熊没有咆哮」，单行格式：`熊咆哮了！（存活熊：2,11 ｜ 其中2在咆哮）`。
- **白猫**：`#white-cat-panel` 局部刷新。夜/昼出局勾选或狼刀算出的当下立即 `flipWhiteCat(seat, phase)` 置 `whiteCatPendingOut = true`（不入 `deadHistory`、`currentDeadSet` 剔除、`getDaytimeAlivePlayers` 保留投票权、`isUntargetable` 让所有技能盘置灰，但 `createDeathNumPad` **保留选中态倒牌按钮以便取消撤回**）：`phase === 'night'` 当天 `advanceDay` 放逐后 `commitWhiteCatOut()` 退场；`phase === 'day'` 次日 `advanceDay` 退场；退场后面板立即清空。
- **孤独少女**：首夜 `#tracker-lonely-girl` 常驻可改选（禁选自己），`day !== 1` 跨天锁定。`campOf` 与查验结果**仅取决于自身是否被转化**（未转化→民/金水，被转化→狼/查杀）；个人胜负跟随暗恋对象（文案说明）。
- **河豚**：`#pufferfish-panel` 随投票实时刷新。仅河豚（及模仿河豚的隐狼）在放逐/PK 投票行中禁投自己。有投河豚票时采用**单按钮切换态**（未翻牌点按钮调 `pufferfishFlip()` 带走第一轮 + PK 轮全部投河豚者，写 `todayExilePicks` + `dayCause='pufferfish'`，**不撤回河豚自身高票放逐**；翻牌后同一按钮变为 `.selected` 高亮 `🐡 已翻牌，带走 ...（点此取消）`，当天再点即调 `pufferfishUnflip()` 撤回，无独立撤回按钮），跨天面板消失。狼刀河豚仅在当晚（`nightCause[pf] === 'knife'`）显示「被狼刀，翻牌出局（技能未发动）」，换天消失；毒/枪等其它死因直接隐藏不报翻牌。
- **觉醒隐狼（12 种模仿分支）**：
  - **模仿当天 `#tracker-mimic` 号码盘常驻**（点他号直换、再次点击已选号或点【空】取消，无独立「撤销」按钮），跨天后锁定模仿目标；切换/撤销调 `resetMimicState()` 清理残留，并立即局部刷新 `refreshHiddenWolfBox` / `refreshBearPanel` / `refreshHwPufferfishPanel` / `refreshHwWhiteCatPanel`。
  - 白天/被动类（`熊`、`河豚`、`白猫`）模仿**当天即生效**；夜晚主动类（`狼`、`预言家`、`魔镜少女`、`女巫`、`守卫`、`摄梦人`、`猎人`）**第二夜起生效**；`觉醒石像鬼`、`孤独少女`、`平民` 无额外技能。
  - 隐狼·河豚（`#hw-pufferfish-panel`）独立带走投隐狼者；隐狼·白猫（`#hw-white-cat-panel`）独立翻牌额外存活（注：这两个副面板本身只判 `hwIs*()`，但河豚禁自投与河豚复盘受 `isFengshengBoard()` 门控）。

---

## 五、完整复盘 35 桶精确拼接顺序（`js/recap.js` `advanceDay`）

- **夜段（22 桶）**：`merchant → gargoyle → grave → guard → dreamer → dancer → masquerade → agNight → knife → awakenWK → awakenBeauty → beauty → hiddenWolf → seer → witch → lamp → mirror → lonelyGirl → bear → awakenDreamer → nightDeaths → nightResult`
- **昼段（13 桶）**：`custom → sheriff → knight → awakenKnight → whiteWolf → agDay → gun → badge → exile → pufferfish → fool → dayDeaths → dayResult`
- 连环枪在 `gun` 桶内按因果排序（死因非 `'gun'` 在前，死因 `'gun'` 在后）。

---

## 六、已知代码现状与未拍板边界（勿擅自改动）

1. **恶灵骑士查验反弹范围**：当前仅监听 `tracker-seer` / `tracker-lamp` / `tracker-mirror`（未含 `tracker-hw-mirror`、`tracker-hw-seer`、`tracker-lucky`）。
2. **觉醒隐狼模仿特殊狼**：`buildMimicSkillUI` 用 `role.includes('狼')` 判额外狼刀，模仿 `石像鬼` / `恶灵骑士` / `假面` 会落入末尾无额外技能分支（勿擅改 `isWolfRole`，否则误给额外刀）。
3. **风声双觉醒石像鬼复盘**：`advanceDay()` L2567 的 `[觉醒石像鬼]` 复盘行仅判单石像鬼 `convertedSeat != null`，风声双转化 `fengshengConverted` 当前未写复盘行。
4. **个人胜负**：孤独少女个人胜负仅面板与复盘文案提示，全局 `evaluateGame()` 仍按阵营判胜负。
5. **预设命名**：`gamePresets[16]`（10人局 `desc: "觉醒骑士"`）按用户要求保持不动。
