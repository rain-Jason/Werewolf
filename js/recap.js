// ==================== 35 桶完整复盘与换天状态重置 ====================

function advanceDay() {
    let logText = `<div class="history-card"><h4>🌙 第 ${gameState.day} 天完整复盘</h4>`;

    // ===== 战报分桶：按【面板从上到下的顺序】组装，结算顺序保持不变 =====
    // 结算逻辑（死亡入库 / 胜负判定 / 状态固化）必须按原顺序执行，
    // 但打印顺序跟着界面走：法官在面板上从上往下记，战报就照着复现。
    // 夜晚面板顺序：商人(+幸运儿)→石像鬼→守墓人→守卫→摄梦人→觉守(夜)→狼刀
    //   →觉狼王→觉狼美人→狼美人→隐狼→预言家→女巫→灯影→魔镜→夜晚倒牌→夜晚结算
    // 白天面板顺序：特殊技能→警长竞选→骑士→觉骑→白狼王→觉守(昼)→翻牌开枪
    //   →警徽→放逐票型→愚者→白天出局→白天结算
    const _sec = {};
    const S = (k, h) => { (_sec[k] = _sec[k] || ''); _sec[k] += h; };

    let guardVal = gameState.guardTonight;
    if (guardVal !== null && guardVal !== undefined) {
        S('guard', `<strong>[守卫]</strong> ${gameState.guardSeat}号 守了 ${guardVal}号<br>`);
        gameState.lastGuarded = (guardVal !== '无') ? parseInt(guardVal) : null;
    }
    let wolfVal = gameState.wolfTonight;
    if (wolfVal !== null && wolfVal !== undefined) {
        S('knife', `<strong>[狼刀]</strong> 刀了 ${wolfVal}号<br>`);
    }

    if (gameState.seerTonight != null) {
        let seerVal = gameState.seerTonight;
        let res = gameState.seerTonightVerdict || seerVerdict(seerVal);
        S('seer', `<strong>[预言家]</strong> 验 ${seerVal}号 -> <span style="color:${res==='查杀'?'red':'green'}">${res}</span><br>`);
        gameState.lastSeerChecked = seerVal;
        gameState.lastSeerCheckedVerdict = res;   // 跨天固化：后续转化该目标也不得改写
    }
    // 换天：本夜查验状态转成「昨夜」，清空本夜固化值（新一夜重新查验）
    gameState.seerTonight = null;
    gameState.seerTonightVerdict = null;
    if (gameState.witchHealActive) {
        S('witch', `<strong>[女巫]</strong> 使用解药<br>`);
        gameState.witchHealUsed = true;
    }
    if (gameState.poisonTonight != null) {
        S('witch', `<strong>[女巫]</strong> 毒了 ${gameState.poisonTonight}号<br>`);
        gameState.witchPoisonUsed = true;
    }

    // ===== 奇迹商人 / 幸运儿 =====
    if (gameState.merchantTargetTonight != null) {
        let target = gameState.merchantTargetTonight;
        let giftVal = gameState.merchantPendingGift || '';
        // 礼物选择每天重置，避免沿用昨夜的选项
        gameState.merchantPendingGift = null;
        S('merchant', `<strong>[奇迹商人]</strong> ${gameState.merchantSeat}号 赐予 ${target}号 【${giftVal || '未选择礼物'}】<br>`);
        gameState.merchantLastTarget = target;
        // 被选中者即刻成为幸运儿，礼物将在后续夜晚一次性使用
        gameState.luckySeat = target;
        if (giftVal) {
            gameState.luckySkill = giftVal;
            gameState.luckyUsed = false;
        }
        // 奇迹商人一局只能赐予一次：换天即锁死，之后不能再给
        gameState.merchantGiftUsed = true;
        let targetObj = gameState.playerMap.find(p => p.seat === target);
        if (targetObj && isWolfRole(effectiveRoleOf(target))) {
            S('merchant', `💥 <strong>[奇迹商人]</strong> 礼物赐予了狼人，${gameState.merchantSeat}号 当夜被弹死<br>`);
        }
    }
    if (gameState.luckyTargetTonight != null && gameState.luckySkill && !gameState.luckyUsed) {
        let luckyVal = gameState.luckyTargetTonight;
        let extra = '';
        if (gameState.luckySkill === '查验') {
            let lv = gameState.luckyTonightVerdict || seerVerdict(luckyVal);
            extra = ` -> <span style="color:${lv === '查杀' ? 'red' : 'green'}">${lv}</span>`;
        }
        S('merchant', `<strong>[幸运儿]</strong> ${gameState.luckySeat}号 对 ${luckyVal}号 使用【${gameState.luckySkill}】${extra}<br>`);
        gameState.luckyUsed = true;
    }

    // ===== 灯影预言家（结论与真实相反） =====
    if (gameState.lampTonight != null) {
        let lSeat = gameState.lampTonight;
        let lv = gameState.lampTonightVerdict || lampVerdict(lSeat);
        S('lamp', `<strong>[灯影预言家]</strong> ${gameState.lampSeat}号 查验 ${lSeat}号 -> `
                 + `<span style="color:${lv === '查杀' ? 'red' : 'green'}">${lv}</span>`
                 + `<span style="font-size:12px; color:#7f8c8d;">（真实: ${seerVerdict(lSeat)}）</span><br>`);
        gameState.lastLampChecked = lSeat;
    }

    // ===== 魔镜少女（上帝视角自动标注身份） =====
    if (gameState.mirrorTonight != null) {
        let mSeat = gameState.mirrorTonight;
        let mRole = gameState.mirrorTonightRole || checkRoleOf(mSeat);   // 优先用固化值
        S('mirror', `<strong>[魔镜少女]</strong> ${gameState.mirrorSeat}号 查验 ${mSeat}号 -> 【${mRole}】<br>`);
        gameState.lastMirrorChecked = mSeat;
        gameState.lastMirrorCheckedRole = mRole;   // 固化：后续转化该目标也不得改写
    }

    // ===== 觉醒隐狼 =====
    if (gameState.hiddenWolfSeat && !gameState.deadHistory.has(gameState.hiddenWolfSeat)) {
        S('hiddenWolf', `<strong>[觉醒隐狼]</strong> ${gameState.hiddenWolfSeat}号 ${gameState.hiddenWolfAwake ? '🔪 夜间带刀' : '🌫️ 无刀（查验免疫）'}`);
        if (gameState.hiddenWolfMimic) {
            S('hiddenWolf', `｜已模仿 ${gameState.hiddenWolfMimic}号 = 【${gameState.hiddenWolfMimicRole}】`);
        }
        S('hiddenWolf', `<br>`);

        if (gameState.hwKnifeTonight != null) {
            S('hiddenWolf', `<strong>[隐狼·额外狼刀]</strong> ${gameState.hiddenWolfSeat}号 额外刀了 ${gameState.hwKnifeTonight}号<br>`);
            gameState.hiddenWolfExtraKnifeUsed = true;
        }
        if (gameState.hwMirrorTonight != null) {
            let hwMirror = gameState.hwMirrorTonight;
            let hwRole = gameState.hwMirrorTonightRole || checkRoleOf(hwMirror);
            S('hiddenWolf', `<strong>[隐狼·查验]</strong> ${gameState.hiddenWolfSeat}号 查验 ${hwMirror}号 -> 【${hwRole}】<br>`);
            gameState.hiddenWolfLastMirror = hwMirror;
        }
        // 隐狼·预言家查验（金水/查杀）
        if (gameState.hiddenWolfSeerTonight != null) {
            let hwSeer = gameState.hiddenWolfSeerTonight;
            let res = gameState.hiddenWolfSeerTonightVerdict || seerVerdict(hwSeer);
            S('hiddenWolf', `<strong>[隐狼·预言家]</strong> ${gameState.hiddenWolfSeat}号 验 ${hwSeer}号 -> <span style="color:${res==='查杀'?'red':'green'}">${res}</span><br>`);
            gameState.hiddenWolfLastSeer = hwSeer;
        }
        if (gameState.hwPoisonTonight != null) {
            S('hiddenWolf', `<strong>[隐狼·毒药]</strong> ${gameState.hiddenWolfSeat}号 毒了 ${gameState.hwPoisonTonight}号<br>`);
            gameState.hiddenWolfPoisonUsed = true;
        }
        if (gameState.hwGuardTonight != null) {
            S('hiddenWolf', `<strong>[隐狼·守护]</strong> ${gameState.hiddenWolfSeat}号 守护了 ${gameState.hwGuardTonight}号<br>`);
            gameState.hiddenWolfLastGuard = gameState.hwGuardTonight;
        }
    }

    // ===== 翻牌开枪结算：猎人 / 狼王（隐狼·猎人沿用旧流程在下方处理）=====
    // 连环枪按因果顺序排序：先开枪者（非枪击死因）在前，被枪带走后再开枪者（死因=gun）在后，
    // 否则战报会按座次把「猎人开枪」排在「狼王开枪」前面，因果倒置。
    const shooterOrder = shooterSeats().sort((a, b) => {
        const aGun = (gameState.dayCause && gameState.dayCause[a] === 'gun') ? 1 : 0;
        const bGun = (gameState.dayCause && gameState.dayCause[b] === 'gun') ? 1 : 0;
        return aGun - bGun || a - b;
    });
    shooterOrder.forEach(s => {
        if (!isOut(s) || gameState.shotUsed[s]) return;
        if (!canShoot(s)) {
            S('gun', `🔫 <strong>[翻牌]</strong> ${s}号 ${roleTextOf(s)} ${CAUSE_TEXT[deathCauseOf(s)]}，不能开枪<br>`);
            gameState.shotUsed[s] = true;   // 非正常死亡，本局不再提示
            return;
        }
        let shot = gameState.shotTarget[s];
        if (shot) {
            gameState.shotUsed[s] = true;
            // 觉醒狼王有两次狼王爪：还有剩余就清掉 shotUsed，让枪面板再次出现
            if (s === gameState.awakenWolfKingSeat && gameState.awakenWolfKingClaws > 1) {
                gameState.awakenWolfKingClaws -= 1;
                gameState.shotUsed[s] = false;
            }
            S('gun', `🔫 <strong>[翻牌开枪]</strong> ${s}号 ${roleTextOf(s)} 出局开枪带走 ${shot}号<br>`);
        }
        // 未选目标：不结算，面板保留到下一天，避免法官漏点导致枪被吞
    });

    let nightDeaths = Array.from(gameState.tonightDeaths);
    S('nightDeaths', `<strong>[夜晚倒牌]</strong> ${nightDeaths.length > 0 ? nightDeaths.join(', ') + ' 号' : '平安夜'}<br>`);
    nightDeaths.forEach(d => {
        // 白猫：任何原因出局都翻牌，暂缓入库（额外存活到下次放逐投票结束）
        if (flipWhiteCat(d, 'night')) {
            S('nightDeaths', `<span style="font-size:12px; color:#8e44ad;">　└ ${d}号 白猫翻牌，额外存活至下次放逐投票结束后</span><br>`);
            return;
        }
        // 白猫已在勾选时提前翻牌（pending），此处不入库（额外存活），仍补记翻牌战报
        if (d === gameState.whiteCatSeat && gameState.whiteCatPendingOut) {
            S('nightDeaths', `<span style="font-size:12px; color:#8e44ad;">　└ ${d}号 白猫翻牌，额外存活至下次放逐投票结束后</span><br>`);
            return;
        }
        // 隐狼模仿白猫：独立翻牌，额外存活
        if (flipHwWhiteCat(d, 'night')) {
            S('nightDeaths', `<span style="font-size:12px; color:#8e44ad;">　└ ${d}号 隐狼·白猫翻牌，额外存活至下次放逐投票结束后</span><br>`);
            return;
        }
        if (d === gameState.hiddenWolfSeat && gameState.hiddenWolfWhiteCatPendingOut) {
            S('nightDeaths', `<span style="font-size:12px; color:#8e44ad;">　└ ${d}号 隐狼·白猫翻牌，额外存活至下次放逐投票结束后</span><br>`);
            return;
        }
        gameState.deadHistory.add(d);
        // 记录死因，决定后续能否翻牌开枪
        gameState.deathCause[d] = (gameState.nightCause && gameState.nightCause[d]) || 'manual';
        if (gameState.deathCause[d] !== 'manual') {
            S('nightDeaths', `<span style="font-size:12px; color:#7f8c8d;">　└ ${d}号 ${CAUSE_TEXT[gameState.deathCause[d]]}</span><br>`);
        }
        // 河豚被狼刀 -> 翻牌出局（被动死亡，不发动带走技能）
        // 仅当死因确为狼刀才报「翻牌出局」；毒/枪等其它方式出局不算翻牌
        if (d === gameState.pufferfishSeat && gameState.deathCause[d] === 'knife') {
            S('nightDeaths', `<span style="font-size:12px; color:#d35400;">　└ ${d}号 河豚被刀，翻牌出局（技能未发动）</span><br>`);
        }
    });

    // 摄梦人：记录本夜梦游者，供"连续两晚"判定；摄梦人出局则梦游状态失效
    if (gameState.dreamerSeat) {
        if (gameState.dreamTonight != null) {
            S('dreamer', `<strong>[摄梦人]</strong> ${gameState.dreamerSeat}号 选择 ${gameState.dreamTonight}号 为梦游者<br>`);
            gameState.lastDreamed = gameState.deadHistory.has(gameState.dreamerSeat)
                ? null : gameState.dreamTonight;
        } else {
            gameState.lastDreamed = null;
        }
    }
    // 觉醒隐狼 · 模仿摄梦人：同样记录隐狼本夜梦游者（供连续两晚判定）
    if (gameState.hiddenWolfSeat && gameState.hiddenWolfMimicRole
        && gameState.hiddenWolfMimicRole.includes('摄梦人')) {
        if (gameState.hiddenWolfDream != null) {
            S('dreamer', `<strong>[隐狼·摄梦人]</strong> ${gameState.hiddenWolfSeat}号 选择 ${gameState.hiddenWolfDream}号 为梦游者<br>`);
            gameState.hiddenWolfLastDream = gameState.deadHistory.has(gameState.hiddenWolfSeat)
                ? null : gameState.hiddenWolfDream;
        } else {
            gameState.hiddenWolfLastDream = null;
        }
    }

    // 舞者：记录本夜共舞三人（第二夜起）；同阵营无事 / 不同阵营人数少的一方死亡
    if (gameState.dancerSeat && !gameState.deadHistory.has(gameState.dancerSeat)) {
        const trio = gameState.dancerDanceSeats || [];
        if (trio.length === 3) {
            const camps = trio.map(s => masqueradeCampOf(s));
            const wolfCount = camps.filter(c => c === 'wolf').length;
            const goodCount = camps.filter(c => c === 'good').length;
            const includeOn = trio.includes(gameState.dancerSeat);
            let outcome;
            if (wolfCount > 0 && goodCount > 0) {
                const minority = (wolfCount < goodCount) ? '狼' : '好人';
                outcome = `三人不同阵营，${minority}一方（人数少）死亡`;
            } else {
                outcome = '三人同阵营，无事发生';
            }
            S('dancer', `💃 <strong>[舞者]</strong> ${gameState.dancerSeat}号 起舞 ${trio.join('、')}号 → ${outcome}${includeOn ? '（舞者参舞，三人免疫狼刀）' : ''}<br>`);
        }
    }

    // 假面：记录本夜面具目标（若有）；三普狼全出局后带刀
    if (gameState.masqueradeSeat && !gameState.deadHistory.has(gameState.masqueradeSeat)) {
        if (gameState.masqueradeMaskTarget != null) {
            const masked = gameState.masqueradeMaskTarget;
            const inPool = (gameState.dancerDanceSeats || []).includes(masked);
            S('masquerade', `🎭 <strong>[假面]</strong> ${gameState.masqueradeSeat}号 给 ${masked}号 发面具${inPool ? '（改变其共舞阵营）' : '（未参舞，无事发生）'}<br>`);
        }
        if (gameState.masqueradeArmed) {
            S('masquerade', `🎭 <strong>[假面]</strong> ${gameState.masqueradeSeat}号 三普狼全出局，已带刀<br>`);
        }
    }

    // 血月封印当晚复盘记录
    if (isBloodMoonSealedTonight()) {
        S('bloodMoonSeal', `🌑 <strong>[血月封印]</strong> 本夜所有好人技能被封印失效<br>`);
    }

    // 梦魇恐惧复盘记录
    if (gameState.nightmareSeat && !gameState.deadHistory.has(gameState.nightmareSeat) && gameState.nightmareTonight != null) {
        const nmT = gameState.nightmareTonight;
        const nmDesc = campOf(nmT) === 'wolf' ? '（恐惧到狼人，今夜狼队无法刀人）' : '（当夜技能失效）';
        S('nightmare', `😱 <strong>[梦魇]</strong> ${gameState.nightmareSeat}号 恐惧 ${nmT}号${nmDesc}<br>`);
    }

    // 猎魔人狩猎复盘记录（第2夜起）
    if (gameState.demonHunterSeat && !gameState.deadHistory.has(gameState.demonHunterSeat)
        && gameState.day >= 2 && gameState.demonHunterTonight != null) {
        const dhT = gameState.demonHunterTonight;
        const dhRes = isNightSkillDisabled(gameState.demonHunterSeat)
            ? '（被封印/恐惧，技能失效）'
            : (campOf(dhT) === 'wolf' ? `（狼人 → ${dhT}号出局）` : `（好人 → 猎魔人 ${gameState.demonHunterSeat}号反噬出局）`);
        S('demonHunter', `🏹 <strong>[猎魔人]</strong> ${gameState.demonHunterSeat}号 狩猎 ${dhT}号${dhRes}<br>`);
    }

    // 夜晚结算：倒牌入库后立刻判定一次胜负
    // 若血月使徒处于「最后1狼被放逐额外存活」阶段（前一天触发），先看这一夜狼刀是否已屠边；
    // 若狼未胜，天亮后血月使徒正式出局，再判定好人是否获胜。
    let nightResult = evaluateGame(new Set(gameState.deadHistory));
    if (!nightResult.winner && gameState.bloodMoonSeat && gameState.bloodMoonPendingOut
        && gameState.bloodMoonOutDay != null && gameState.bloodMoonOutDay < gameState.day) {
        gameState.deadHistory.add(gameState.bloodMoonSeat);
        gameState.deathCause[gameState.bloodMoonSeat] = 'exile';
        gameState.bloodMoonPendingOut = false;
        S('nightDeaths', `<span style="font-size:12px; color:#8e44ad;">　└ 🌑 ${gameState.bloodMoonSeat}号 血月使徒额外存活期结束，天亮后正式出局</span><br>`);
        nightResult = evaluateGame(new Set(gameState.deadHistory));
    }
    if (nightResult.winner) {
        S('nightResult', `🏆 <strong>[夜晚结算]</strong> <span style="color:${nightResult.winner === '好人' ? 'green' : 'red'}">${nightResult.winner}胜利</span>：${nightResult.reason}<br>`);
    }

    // ===== 风声谍影：熊天亮后咆哮判定 =====
    // 天亮时（夜晚死亡已确定、白天放逐前），熊两边最近存活者中有狼 -> 咆哮。
    // 隐狼模仿熊后双熊取或；战报一行格式与技能框一致。
    if (isFengshengBoard() && gameState.bearSeat) {
        const aliveBears = [];
        if (!gameState.deadHistory.has(gameState.bearSeat)) aliveBears.push(gameState.bearSeat);
        if (hwIsBear() && !gameState.deadHistory.has(gameState.hiddenWolfSeat)) aliveBears.push(gameState.hiddenWolfSeat);
        const roaringBears = aliveBears.filter(b => bearRoarsAt(b) === true);
        const roaring = roaringBears.length > 0;
        const label = aliveBears.length > 0
            ? (roaring
                ? `熊咆哮了！（存活熊：${aliveBears.join(',')} ｜ 其中${roaringBears.join('、')}在咆哮）`
                : `熊没有咆哮（存活熊：${aliveBears.join(',')}）`)
            : '熊没有咆哮（存活熊：无）';
        S('bear', `<strong>[熊]</strong> ${label}<br>`);
    }

    // ===== 风声谍影：孤独少女暗恋（一次性，只报首夜选定当天） =====
    if (isFengshengBoard() && gameState.lonelyGirlSeat && gameState.lonelyGirlCrush != null
        && gameState.lonelyGirlCrushDay === gameState.day) {
        S('lonelyGirl', `💘 <strong>[孤独少女]</strong> ${gameState.lonelyGirlSeat}号 暗恋 ${gameState.lonelyGirlCrush}号（胜负跟随对方；未转化算民、被转化算狼）<br>`);
    }

    document.querySelectorAll('#custom-skill-list .custom-row').forEach(row => {
        let init = row.querySelector('.initiator').value;
        let skill = row.querySelector('.skill-name').value || "发动技能";
        let target = row.querySelector('.target').value;
        S('custom', `<strong>[特殊技能]</strong> ${init} ➜ [${skill}] ➜ ${target}<br>`);
    });

    let sheriffSelect = document.getElementById('select-sheriff-winner');
    if (sheriffSelect) {
        let sVal = sheriffSelect.value;
        let upArr = Array.from(document.querySelectorAll('.cb-up:checked')).map(cb => cb.value);
        let downArr = Array.from(document.querySelectorAll('.cb-down:checked')).map(cb => cb.value);

        if (upArr.length > 0) S('sheriff', `<strong>[警上竞选]</strong> 上警: ${upArr.join(', ')} | 退水: ${downArr.length > 0 ? downArr.join(', ') : '无'}<br>`);

        S('sheriff', summarizeVotes('vote-sheriff-list', '竞选票型', getSheriffVoters()));
        let sNormalTally = tallyVotes('vote-sheriff-list', false);
        let sNormalTop = topTied(sNormalTally);
        if (tallyTotal(sNormalTally) > 0 && sNormalTop.leaders.length > 1) {
            S('sheriff', `⚔️ <strong>[警长竞选平票]</strong> ${sNormalTop.leaders.join('、')}号进入PK轮<br>`);
            S('sheriff', summarizeVotes('sheriff-pk-list', '警长竞选PK票型', getSheriffPkVoters(sNormalTop.leaders)));
        }

        if (sVal === 'postpone') {
            gameState.sheriffDay = gameState.day + 1;
            // 【核心修复】：保存当前未退水的候选人到明天！
            gameState.pendingSheriffCandidates = getSheriffCandidates();
            S('sheriff', `⏭️ <strong>[竞选结果]</strong> 因自爆，推迟至明天继续<br>`);
        } else if (sVal === 'swallow') {
            gameState.badgeLost = true;
            gameState.pendingSheriffCandidates = []; // 吞警徽直接清空
            S('sheriff', `💥 <strong>[竞选结果]</strong> 狼人自爆吞警徽/流失<br>`);
        } else {
            if (gameState.sheriff) S('sheriff', `🏅 <strong>[警长当选]</strong> ${gameState.sheriff}号玩家<br>`);
            gameState.pendingSheriffCandidates = []; // 选出警长也清空
        }
    }

    if (gameState.badgeHandoverTarget) {
        S('badge', `🏅 <strong>[警徽移交]</strong> 移交至 ${gameState.badgeHandoverTarget}号<br>`);
        gameState.sheriff = parseInt(gameState.badgeHandoverTarget);
        gameState.badgeHandoverTarget = null;
    } else if (gameState.badgeLost && !sheriffSelect) {
        S('badge', `💥 <strong>[警徽状态]</strong> 警徽被撕/流失<br>`);
    }

    // ===== 觉醒隐狼 · 模仿猎人：出局枪击 =====
    let hwHunterShot = gameState.shotTarget && gameState.shotTarget['hw'];
    if (hwHunterShot && !gameState.hiddenWolfHunterShot) {
        gameState.hiddenWolfHunterShot = true;
        S('gun', `🔫 <strong>[隐狼·猎人]</strong> ${gameState.hiddenWolfSeat}号 出局开枪带走 ${hwHunterShot}号<br>`);
        applyExileResult(hwHunterShot);
    }

    // ===== 骑士白天决斗 =====
    if (gameState.knightDuelTarget != null && gameState.knightDuelWon !== null && !gameState.knightDuelUsed) {
        gameState.knightDuelUsed = true;
        let t = gameState.knightDuelTarget;
        if (gameState.knightDuelWon) {
            S('knight', `⚔️ <strong>[骑士决斗]</strong> ${gameState.knightSeat}号 决斗 ${t}号 → 决斗成功，${t}号（狼）出局，本日跳过放逐投票<br>`);
        } else {
            S('knight', `⚔️ <strong>[骑士决斗]</strong> ${gameState.knightSeat}号 决斗 ${t}号 → 对方为好人，${gameState.knightSeat}号骑士出局，投票照常<br>`);
        }
    }

    let eWeighted = !!(gameState.sheriff && !gameState.badgeLost);
    S('exile', summarizeVotes('vote-exile-list', '白天放逐票型', getEligibleVoters()));
    if (eWeighted && document.querySelectorAll('#vote-exile-list .vote-row').length > 0) {
        S('exile', `<span style="color:#7f8c8d; font-size:12px;">（警长 ${gameState.sheriff}号 票计 1.5 票）</span><br>`);
    }
    let eTally = tallyVotes('vote-exile-list', eWeighted);
    let eTop = topTied(eTally);
    if (tallyTotal(eTally) > 0 && eTop.leaders.length > 1) {
        S('exile', `⚔️ <strong>[放逐平票PK]</strong> ${eTop.leaders.join('、')}号进入PK轮<br>`);
        let pkVoters = (gameState.exilePkCandidates && gameState.exilePkCandidates.length) ? getExilePkVoters(gameState.exilePkCandidates) : getEligibleVoters();
        S('exile', summarizeVotes('exile-pk-list', '放逐PK票型', pkVoters));
        let ePkTally = tallyVotes('exile-pk-list', eWeighted);
        let ePkTop = topTied(ePkTally);
        if (tallyTotal(ePkTally) > 0) {
            S('exile', ePkTop.leaders.length === 1
                ? `⚔️ <strong>[PK结果]</strong> ${ePkTop.leaders[0]}号被放逐<br>`
                : `💥 <strong>[PK结果]</strong> 再次平票（${ePkTop.leaders.join('、')}号），本轮无人出局<br>`);
        }
    }

    // 愚者翻牌免死：不入死亡名单，但要记进战报
    if (gameState.foolFlippedToday) {
        S('fool', `🃏 <strong>[愚者翻牌]</strong> ${gameState.foolSeat}号 被投票放逐 → 翻牌免死，可继续发言但丧失投票权<br>`);
    }

    let dayDeaths = Array.from(document.querySelectorAll('#tracker-day-death .btn-multi.selected')).map(b => parseInt(b.textContent));
    // 觉醒守护：被守护者可以被放逐（票型照记），但受守护不会真的出局
    let guardedOut = dayDeaths.filter(d => isAbsolutelyImmune(d));
    let realDeaths = dayDeaths.filter(d => !isAbsolutelyImmune(d));
    // 守墓人：只记「被投票放逐」者。自爆带走 / 枪击 / 决斗 / 殉情 / 替代 等都不算放逐。
    // 无 dayCause 的情况 = 由投票最高票自动预选出的放逐，同样计入。
    // 当天放逐者先存入 pending，下一晚才报告（守墓人第二天夜晚才得知阵营）。
    gameState.gravePendingDeaths = realDeaths.filter(d => {
        let c = gameState.dayCause && gameState.dayCause[d];
        return !c || c === 'exile';
    });
    S('dayDeaths', `<strong>[白天出局]</strong> ${realDeaths.length > 0 ? realDeaths.join(', ') + ' 号' : '无人出局'}<br>`);
    if (guardedOut.length) {
        // 放逐 / 决斗 / 自爆带走…只要被守护者上了出局名单，这里统一说明"先死亡、后盾"的结果
        S('dayDeaths', `🛡️ <strong>[觉醒守护]</strong> ${guardedOut.join('、')}号 本次出局被绝对守护抵消，受守护未出局<br>`);
    }
    realDeaths.forEach(d => {
        // 白猫：任何原因出局都翻牌，暂缓入库（额外存活到下次放逐投票结束）
        if (flipWhiteCat(d, 'day')) {
            S('dayDeaths', `<span style="font-size:12px; color:#8e44ad;">　└ ${d}号 白猫翻牌，额外存活至下次放逐投票结束后</span><br>`);
            return;
        }
        // 白猫已在勾选时提前翻牌（pending），此处不入库（额外存活），仍补记翻牌战报
        if (d === gameState.whiteCatSeat && gameState.whiteCatPendingOut) {
            S('dayDeaths', `<span style="font-size:12px; color:#8e44ad;">　└ ${d}号 白猫翻牌，额外存活至下次放逐投票结束后</span><br>`);
            return;
        }
        // 隐狼模仿白猫：独立翻牌
        if (flipHwWhiteCat(d, 'day')) {
            S('dayDeaths', `<span style="font-size:12px; color:#8e44ad;">　└ ${d}号 隐狼·白猫翻牌，额外存活至下次放逐投票结束后</span><br>`);
            return;
        }
        if (d === gameState.hiddenWolfSeat && gameState.hiddenWolfWhiteCatPendingOut) {
            S('dayDeaths', `<span style="font-size:12px; color:#8e44ad;">　└ ${d}号 隐狼·白猫翻牌，额外存活至下次放逐投票结束后</span><br>`);
            return;
        }
        // 血月使徒：作为最后一名被放逐出局的狼人，额外存活至下一个白天天亮后才出局
        if (d === gameState.bloodMoonSeat && (gameState.bloodMoonPendingOut || checkBloodMoonLastWolfExile(d))) {
            S('dayDeaths', `<span style="font-size:12px; color:#8e44ad;">　└ 🌑 ${d}号 血月使徒作为最后1狼被放逐，额外存活至下一个白天天亮后出局</span><br>`);
            return;
        }
        gameState.deadHistory.add(d);
        gameState.deathCause[d] = (gameState.dayCause && gameState.dayCause[d]) || 'exile';
    });

    // 白天结算：若夜晚尚未分出胜负，白天出局入库后再判定一次胜负（避免夜晚已胜时复盘重复播报）
    if (!nightResult.winner) {
        let dayResult = evaluateGame(new Set(gameState.deadHistory));
        if (dayResult.winner) {
            S('dayResult', `🏆 <strong>[白天结算]</strong> <span style="color:${dayResult.winner === '好人' ? 'green' : 'red'}">${dayResult.winner}胜利</span>：${dayResult.reason}<br>`);
        }
    }

    // ===== 风声谍影：河豚翻牌带走投票者（一次性，只报翻牌当天） =====
    if (isFengshengBoard() && gameState.pufferfishSeat && gameState.pufferfishFlipped
        && gameState.pufferfishFlipDay === gameState.day) {
        const killed = gameState.pufferfishKilledSeats || [];
        S('pufferfish', `🐡 <strong>[河豚翻牌]</strong> ${gameState.pufferfishSeat}号 翻牌，带走投票者 ${killed.length > 0 ? killed.join('、') + '号' : '（无）'}<br>`);
    }
    // ===== 风声谍影：隐狼模仿河豚翻牌带走投票者（一次性，只报翻牌当天） =====
    if (isFengshengBoard() && hwIsPufferfish() && gameState.hiddenWolfPufferfishFlipped
        && gameState.hiddenWolfPufferfishFlipDay === gameState.day) {
        const killed = gameState.hiddenWolfPufferfishKilledSeats || [];
        S('pufferfish', `🐡 <strong>[隐狼·河豚翻牌]</strong> ${gameState.hiddenWolfSeat}号 翻牌，带走投票者 ${killed.length > 0 ? killed.join('、') + '号' : '（无）'}<br>`);
    }

    // ===== 风声谍影：白猫「额外存活」期结束判定 =====
    // 白猫翻牌后存活到「下一次放逐投票结束」：
    //   · 夜晚翻牌（phase=night）-> 当天白天放逐结束即退场；
    //   · 白天被放逐翻牌（phase=day）-> 明天白天放逐结束才退场。
    if (isFengshengBoard() && gameState.whiteCatSeat && gameState.whiteCatPendingOut) {
        const phase = gameState.whiteCatFlipPhase;
        const sameDay = gameState.whiteCatOutDay === gameState.day;
        // 夜晚翻牌：本天放逐结束就退场；白天翻牌：要等下一次 advanceDay（outDay < day）
        const shouldCommit = (phase === 'night' && sameDay) || (phase === 'day' && !sameDay);
        if (shouldCommit) {
            commitWhiteCatOut();
            S('dayDeaths', `<span style="font-size:12px; color:#8e44ad;">　└ ${gameState.whiteCatSeat}号 白猫额外存活期结束，正式退场</span><br>`);
        }
    }
    // 隐狼模仿白猫：额外存活期结束判定（独立）
    if (isFengshengBoard() && gameState.hiddenWolfSeat && gameState.hiddenWolfWhiteCatPendingOut) {
        const phase = gameState.hiddenWolfWhiteCatFlipPhase;
        const sameDay = gameState.hiddenWolfWhiteCatOutDay === gameState.day;
        const shouldCommit = (phase === 'night' && sameDay) || (phase === 'day' && !sameDay);
        if (shouldCommit) {
            commitHwWhiteCatOut();
            S('dayDeaths', `<span style="font-size:12px; color:#8e44ad;">　└ ${gameState.hiddenWolfSeat}号 隐狼·白猫额外存活期结束，正式退场</span><br>`);
        }
    }

    // ===== 其余身份的战报（按面板顺序进各自的桶；一次性事件只报发生当天） =====
    if (gameState.gargoyleSeat && gameState.gargoyleScouted) {
        S('gargoyle', `🗿 <strong>[石像鬼]</strong> ${gameState.gargoyleSeat}号 侦查 ${gameState.gargoyleScouted}号 = ${roleTextOf(gameState.gargoyleScouted)}<br>`);
    }
    // 觉醒石像鬼：转化是一次性事件，只在转化当天（首夜）报一次，之后不再逐日重复
    if (gameState.awakenGargoyleSeat && gameState.convertedSeat != null
        && gameState.awakenGargoyleConvertedDay === gameState.day) {
        S('gargoyle', `🗿 <strong>[觉醒石像鬼]</strong> ${gameState.awakenGargoyleSeat}号 将 ${gameState.convertedSeat}号（原${gameState.convertedOriginalRole}）转化为狼阵营<br>`);
    }
    // 觉醒摄梦人：报本夜的梦语者（是否行动按阵营自动判定 / 是否梦语出局）
    if (gameState.awakenDreamerSeat && gameState.awakenDreamed != null) {
        const actTxt = campOf(gameState.awakenDreamed) !== 'villager' ? '有行动' : '无行动';
        const killTxt = gameState.awakenDreamKill ? '，梦语出局' : '';
        S('awakenDreamer', `🌙 <strong>[觉醒摄梦人]</strong> ${gameState.awakenDreamerSeat}号 梦语 ${gameState.awakenDreamed}号（${actTxt}${killTxt}）<br>`);
    }
    if (gameState.graveSeat && (gameState.graveLastDayDeaths || []).length) {
        const graveInfo = gameState.graveLastDayDeaths
            .map(s => `${s}号(${campOf(s) === 'wolf' ? '狼人' : '好人'})`).join('、');
        S('grave', `🪦 <strong>[守墓人]</strong> 获知被放逐者 ${graveInfo} 的阵营<br>`);
    }
    // 狼美人：魅惑是每晚的动作 —— 只报「发动魅惑」的那一晚，别之后每天重复
    if (gameState.beautySeat && gameState.beautyCharmed && gameState.beautyCharmDay === gameState.day) {
        S('beauty', `💃 <strong>[狼美人]</strong> ${gameState.beautySeat}号 魅惑 ${gameState.beautyCharmed}号<br>`);
    }
    // 觉醒狼美人：跨天时才把「替代」固化下来 —— 当天之内法官可以随便改，
    // 换天之后就锁成"幻象已用尽"，之后再出局按正常出局算（一生只替代一次）。
    let beautyReplacedNow = awakenBeautyReplacementActive();
    // 只要替代的落点此刻正被绝对守护，这次替代就【没真正落地】（换天结算时会被盾排除掉），
    // 不论法官是先戳后守、还是先守后戳，口径都要一致。
    let beautyBlockedNow = !!gameState.awakenBeautyVoided
        || (beautyReplacedNow && isAbsolutelyImmune(gameState.awakenBeautyCharmed));
    if (beautyReplacedNow || gameState.awakenBeautyVoided) {
        gameState.awakenBeautySaved = true;
        gameState.awakenBeautySavedDay = gameState.day;   // 替代落地发生在今天：战报报今天这一次
    }
    if (beautyBlockedNow) gameState.awakenBeautyBlockedByGuard = true;
    gameState.awakenBeautyVoided = false;   // 当天内的临时标记：固化完就收起来
    // 战报只报「发动魅惑的那一晚」+「替代落地的这一天」，之后的日子不再逐日重复
    if (gameState.awakenBeautySeat && gameState.awakenBeautyCharmed
        && (gameState.awakenBeautyLastDay === gameState.day || gameState.awakenBeautySavedDay === gameState.day)) {
        let abWhy = '';
        if (gameState.awakenBeautySaved) {
            abWhy = gameState.awakenBeautyBlockedByGuard
                ? '（挽歌幻象本应由她代出局，但被觉醒守护抵消，未出局）'
                : '（已替代出局）';
        }
        S('awakenBeauty', `🎭 <strong>[觉醒狼美人]</strong> 挽歌幻象魅惑 ${gameState.awakenBeautyCharmed}号${abWhy}<br>`);
    }
    // 亲传是一次性事件：只报发动当天（awakenWolfKingGrantDay 记了发动的那一天）
    if (gameState.awakenWolfKingSeat && gameState.awakenWolfKingGranted
        && gameState.awakenWolfKingGrantDay === gameState.day) {
        S('awakenWK', `👑 <strong>[觉醒狼王]</strong> 亲传一次狼王爪给 ${gameState.awakenWolfKingGranted}号<br>`);
    }
    let wkShots = (gameState.awakenWolfKingShots || []).filter(s => s);
    if (wkShots.length) {
        S('awakenWK', `👑 <strong>[觉醒狼王爪击]</strong> ${gameState.awakenWolfKingSeat}号 出局爪击带走 ${wkShots.join('、')}号<br>`);
        // 爪击已结算，两次狼王爪一并消耗掉
        gameState.awakenWolfKingClaws = 0;
        gameState.awakenWolfKingShots = [];
    }
    // 觉醒守卫：战报分开写清是「夜晚守护」还是「白天守护」（一天只发动一次，夜/昼二选一），
    // 且跟面板走 —— 夜晚发动进夜晚段落、白天发动进白天段落
    if (gameState.awakenGuardSeat && gameState.awakenGuardUsed && gameState.awakenGuardTarget) {
        const agPhase = (gameState.awakenGuardPhase === 'day') ? '白天守护' : '夜晚守护';
        S(gameState.awakenGuardPhase === 'day' ? 'agDay' : 'agNight',
            `🛡️ <strong>[觉醒守卫]</strong> ${agPhase} ${gameState.awakenGuardTarget}号（不会以任何方式出局）<br>`);
    }
    // 自爆是一次性事件：只报发动当天（whiteWolfBlastDay 记了发动的那一天）
    if (gameState.whiteWolfSeat && gameState.whiteWolfBlastUsed && gameState.whiteWolfBlastTarget
        && gameState.whiteWolfBlastDay === gameState.day) {
        S('whiteWolf', `💥 <strong>[白狼王自爆]</strong> ${gameState.whiteWolfSeat}号 自爆带走 ${gameState.whiteWolfBlastTarget}号<br>`);
    }
    // 血月使徒自爆：只报发动当天
    if (gameState.bloodMoonSeat && gameState.bloodMoonBlastDay === gameState.day) {
        S('bloodMoon', `🌑 <strong>[血月使徒自爆]</strong> ${gameState.bloodMoonSeat}号 自爆，下一夜所有好人技能被封印<br>`);
    }
    // 觉醒骑士：一个白天可能戳好几次 —— 战报要把【每一次决斗】都汇报出来；
    // 「入夜 / 继续白天」只看最后一次戳（前面的结果会被后续操作覆盖，只作为过程记录）。
    // 【规则】戳到狼就是入夜，不管这次出局最后落在狼本人、被魅惑者、还是被盾抵消掉。
    let akDuels = gameState.awakenKnightDayDuels || [];
    if (akDuels.length) {
        akDuels.forEach(d => {
            let outcome = d.isWolf
                ? (d.replaceBy ? `狼人被挽歌幻象替代，${d.replaceBy}号代其出局，入夜`
                    : d.voided ? '挽歌幻象的替代被觉醒守护抵消（双方均未出局），仍算戳中狼，入夜'
                    : d.targetShielded ? '狼人的出局被觉醒守护抵消，未出局，入夜'
                    : '狼人出局，入夜')
                : (d.knightGuarded
                    ? (d.targetShielded ? '双方均被绝对守护，未出局，继续白天'
                        : '对方出局；觉醒骑士受绝对守护未出局，继续白天')
                    : (d.targetShielded ? '对方被觉醒守护抵消未出局；觉醒骑士牺牲出局，继续白天'
                        : '双方同时出局，继续白天'));
            S('awakenKnight', `⚔️ <strong>[觉醒骑士决斗]</strong> ${gameState.awakenKnightSeat}号 决斗 ${d.target}号（${d.role}）→ ${outcome}<br>`);
        });
        if (akDuels.length > 1) {
            let last = akDuels[akDuels.length - 1];
            let night = !!last.isWolf;   // 戳到狼就入夜（被幻象顶掉 / 被盾抵消 / 狼自己被盾保住，都算）
            S('awakenKnight', `⚔️ <strong>[觉醒骑士]</strong> 本白天共决斗 ${akDuels.length} 次 → 以最后一次为准：${night ? '入夜' : '继续白天'}<br>`);
        }
    }

    // ===== 按面板从上到下的顺序把各桶拼接成完整战报 =====
    ['bloodMoonSeal', 'nightmare', 'merchant', 'gargoyle', 'grave', 'guard', 'dreamer', 'dancer', 'masquerade', 'agNight', 'knife',
     'awakenWK', 'awakenBeauty', 'beauty', 'hiddenWolf', 'seer', 'witch', 'demonHunter', 'lamp', 'mirror',
     'lonelyGirl', 'bear', 'awakenDreamer', 'nightDeaths', 'nightResult',
     'custom', 'sheriff', 'knight', 'awakenKnight', 'whiteWolf', 'bloodMoon', 'agDay', 'gun',
     'badge', 'exile', 'pufferfish', 'fool', 'dayDeaths', 'dayResult']
        .forEach(k => { if (_sec[k]) logText += _sec[k]; });

    logText += `</div>`;
    document.getElementById('history-log').insertAdjacentHTML('afterbegin', logText);

    gameState.day++;
    // 换天才清空当日死亡勾选项，保证同一天内局部重绘不丢数据
    gameState.tonightDeaths.clear();
    if (gameState.todayExilePicks) gameState.todayExilePicks.clear();
    if (gameState.autoExilePicks) gameState.autoExilePicks.clear();
    if (gameState.autoNightDeaths) gameState.autoNightDeaths.clear();
    if (gameState.manualNightDeaths) gameState.manualNightDeaths.clear();
    gameState.nightCause = {};
    gameState.dayCause = {};
    // 出局枪手（猎人/狼王）当天未开枪 -> 换天后标记已结算，技能框第二天消失
    shooterSeats().forEach(s => {
        if (gameState.deadHistory.has(s) && !gameState.shotUsed[s] && !gameState.shotTarget[s]) {
            gameState.shotUsed[s] = true;
        }
    });
    // 觉醒隐狼·猎人：出局当天未开枪 -> 换天后技能框消失
    if (gameState.hiddenWolfSeat && gameState.deadHistory.has(gameState.hiddenWolfSeat)
        && gameState.hiddenWolfMimicRole && gameState.hiddenWolfMimicRole.includes('猎人')
        && !gameState.hiddenWolfHunterShot) {
        gameState.hiddenWolfHunterShot = true;
    }
    // 觉醒狼王：出局当天未爪击 -> 换天后爪击框消失
    if (gameState.awakenWolfKingSeat && gameState.deadHistory.has(gameState.awakenWolfKingSeat)
        && gameState.awakenWolfKingClaws > 0 && !(gameState.awakenWolfKingShots || []).filter(s => s).length) {
        gameState.awakenWolfKingClaws = 0;
    }
    gameState.shotTarget = {};
    gameState.foolFlippedToday = false;
    gameState.witchHealActive = false;   // 本夜解药状态换天清空
    // 守墓人：本白天的放逐者，换天后转成「上一个白天」的，供下一晚报告阵营
    gameState.graveLastDayDeaths = gameState.gravePendingDeaths;
    // 觉醒守卫：每天都能发动一次，换天刷新；记下本轮守护过的人（不可连守同一人）
    gameState.awakenGuardLastTarget = gameState.awakenGuardTarget;
    gameState.awakenGuardUsed = false;
    gameState.awakenGuardTarget = null;
    gameState.awakenGuardPhase = null;   // 新的一天：夜/昼二选一重新开始
    // 进入新的一夜：侦查 / 决斗提示清空；狼美人记下昨夜恋人（不可连续两晚魅惑同一人）
    gameState.gargoyleScouted = null;
    gameState.awakenKnightLastDuel = null;
    gameState.awakenKnightDayDuels = [];   // 本白天决斗序列，战报已结算完毕
    gameState.awakenKnightNotice = '';
    gameState.beautyLastCharmed = gameState.beautyCharmed;   // 不可连续两晚魅惑同一人
    // 觉醒狼美人：挽歌幻象的魅惑只当晚有效 —— 过夜就取消。
    // 所以第二天她即使出局，也没人替她出局；要等隔一晚之后重新魅惑才有新恋人。
    // 只有真的替代出局过（saved）才保留魅惑记录，供面板说明「X号已代其出局」。
    if (!gameState.awakenBeautySaved) gameState.awakenBeautyCharmed = null;
    // 觉醒摄梦人：换天记下昨夜梦语者（不可连梦），并清空本夜的状态
    gameState.awakenDreamedLast = gameState.awakenDreamed;
    gameState.awakenDreamed = null;
    gameState.awakenDreamKill = false;
    // 舞者 / 假面：换天清空本夜共舞、面具、询问状态（每晚重新选择）
    // 本夜共舞的三人 -> 记入「已共舞过」，之后不可再次共舞
    if (gameState.dancerDanceSeats && gameState.dancerDanceSeats.length) {
        gameState.dancerDanceSeats.forEach(s => (gameState.dancerDancedBefore || (gameState.dancerDancedBefore = new Set())).add(s));
    }
    gameState.dancerDanceSeats = [];
    gameState.dancerIncluded = false;
    gameState.masqueradeMaskTarget = null;
    gameState.masqueradeAskTarget = null;
    gameState.masqueradeAskShown = false;
    // 换天：清空所有本夜技能选择状态（gameState 单一数据源归零）
    gameState.nightmareLastTarget = gameState.nightmareTonight;
    gameState.nightmareTonight = null;
    gameState.demonHunterTonight = null;
    gameState.wolfTonight = null;
    gameState.guardTonight = null;
    gameState.poisonTonight = null;
    gameState.merchantTargetTonight = null;
    gameState.luckyTargetTonight = null;
    gameState.luckyTonightVerdict = null;
    gameState.lampTonight = null;
    gameState.lampTonightVerdict = null;
    gameState.mirrorTonight = null;
    gameState.mirrorTonightRole = null;
    gameState.beautyTonight = null;
    gameState.dreamTonight = null;
    gameState.hwKnifeTonight = null;
    gameState.hwMirrorTonight = null;
    gameState.hwMirrorTonightRole = null;
    gameState.hiddenWolfSeerTonight = null;
    gameState.hiddenWolfSeerTonightVerdict = null;
    gameState.hwPoisonTonight = null;
    gameState.hwGuardTonight = null;
    gameState.hiddenWolfDream = null;
    // 换天：投票行 / 自定义技能行 / 警上退水勾选 清空
    ['vote-sheriff-list', 'sheriff-pk-list', 'vote-exile-list', 'exile-pk-list', 'custom-skill-list']
        .forEach(id => { let el = document.getElementById(id); if (el) el.innerHTML = ''; });
    document.querySelectorAll('.cb-up, .cb-down').forEach(cb => { cb.checked = false; });
    renderTrackerUI();
}
