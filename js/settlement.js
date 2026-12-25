// ==================== 夜间 9 步自动倒牌、翻牌开枪、胜负结算与白天出局 ====================

// ==================== 夜间死亡自动联动（100% 读取 gameState 单一数据源） ====================
function recalcAutoNightDeaths() {
    if (!gameState.autoNightDeaths) gameState.autoNightDeaths = new Set();
    if (!gameState.manualNightDeaths) gameState.manualNightDeaths = new Set();
    let next = new Set();
    let cause = {};

    const healed = !!gameState.witchHealActive && !isNightSkillDisabled(gameState.witchSeat);
    const wolf = isNightmareWolfBlocked() ? null : toSeatNum(gameState.wolfTonight);
    const poison = isNightSkillDisabled(gameState.witchSeat) ? null : gameState.poisonTonight;
    const guard = isNightSkillDisabled(gameState.guardSeat) ? null : toSeatNum(gameState.guardTonight);
    const merchant = isNightSkillDisabled(gameState.merchantSeat) ? null : gameState.merchantTargetTonight;
    const dream = isNightSkillDisabled(gameState.dreamerSeat) ? null : gameState.dreamTonight;
    const hwDream = gameState.hiddenWolfDream;
    const hwKnife = gameState.hwKnifeTonight, hwPoison = gameState.hwPoisonTonight;
    const hwGuard = gameState.hwGuardTonight;
    const luckyVal = isNightSkillDisabled(gameState.luckySeat) ? null : gameState.luckyTargetTonight;
    const luckyPoison = (gameState.luckySkill === '毒药') ? luckyVal : null;
    const luckyGuard = (gameState.luckySkill === '守护') ? luckyVal : null;

    // 梦游者 / 梦语者免疫一切夜间伤害；觉醒守卫的「觉醒守护」是绝对守护：不会以任何方式出局（对毒也有效）
    // 隐狼模仿摄梦人后，其梦游者（hwDream）同样免疫夜间伤害。
    const agDisabled = gameState.awakenGuardPhase !== 'day' && isNightSkillDisabled(gameState.awakenGuardSeat);
    const absImmune = s => s !== null && !agDisabled && gameState.awakenGuardUsed
        && gameState.awakenGuardTarget != null && s === gameState.awakenGuardTarget;
    const adDisabled = isNightSkillDisabled(gameState.awakenDreamerSeat);
    const nightImmune = s => s !== null && (s === dream || s === hwDream || (!adDisabled && s === gameState.awakenDreamed) || absImmune(s));
    // 【规则】所有「守护类」能力都【只挡狼刀】，挡不了女巫的毒 ——
    // 普通守卫 / 觉醒隐狼模仿的守卫 / 幸运儿拿到的守护礼物，被守者挨了毒照样出局。
    // 舞者参舞当夜共舞三人免疫狼刀（同样只挡狼刀，不挡毒）。
    const danceDisabled = isNightSkillDisabled(gameState.dancerSeat);
    const danceImmuneList = (!danceDisabled && gameState.dancerIncluded && gameState.dancerDanceSeats) || [];
    const knifeImmune = s => s !== null && (s === guard || s === hwGuard || s === luckyGuard
        || danceImmuneList.includes(s));
    // 舞者 / 假面 / 猎魔人免疫女巫的毒药（及隐狼·毒、幸运儿·毒等一切毒药机制）
    const poisonImmune = s => s !== null && (s === gameState.dancerSeat || s === gameState.masqueradeSeat || s === gameState.demonHunterSeat);
    const hurt = (seat, c) => {
        if (seat === null || nightImmune(seat)) return;
        if (isUntargetable(seat)) return;   // 白猫翻牌「额外存活」期间不能被任何技能指定
        if (c === 'knife' && knifeImmune(seat)) return;
        if (c === 'poison' && poisonImmune(seat)) return;
        next.add(seat);
        if (!cause[seat]) cause[seat] = c;
    };

    // 恶灵骑士反弹：被【毒】时自己免死，改为下毒者出局
    const reflectPoison = (seat, poisoner) => {
        if (seat === null) return;
        if (seat === gameState.evilKnightSeat) {
            if (poisoner !== null && poisoner !== undefined) {
                next.add(poisoner);
                cause[poisoner] = 'reflect';
            }
            return;                       // 恶灵骑士免死
        }
        hurt(seat, 'poison');
    };

    // 狼刀：守卫守护或女巫解药各自都能救下，但【同守同救 = 奶穿】，依然出局
    if (wolf !== null && !nightImmune(wolf) && !isUntargetable(wolf)) {
        let guarded = knifeImmune(wolf);
        if (guarded && healed) {
            next.add(wolf);
            cause[wolf] = 'milk';        // 奶穿：根源仍是狼刀，可翻牌开枪
        } else if (!guarded && !healed) {
            next.add(wolf);
            cause[wolf] = 'knife';
        }
    }
    reflectPoison(poison, gameState.witchSeat);
    hurt(hwKnife, 'knife');
    reflectPoison(hwPoison, gameState.hiddenWolfSeat);
    reflectPoison(luckyPoison, gameState.luckySeat);

    // 恶灵骑士反弹：被【查验】（预言家 / 灯影 / 魔镜）时，改为查验者出局
    if (gameState.evilKnightSeat) {
        let checkers = [
            { target: gameState.seerTonight, seat: gameState.seerSeat },
            { target: gameState.lampTonight, seat: gameState.lampSeat },
            { target: gameState.mirrorTonight, seat: gameState.mirrorSeat }
        ];
        checkers.forEach(c => {
            if (c.target === gameState.evilKnightSeat && c.seat && !absImmune(c.seat)) {
                next.add(c.seat);
                cause[c.seat] = 'reflect';
            }
        });
    }

    // 奇迹商人把礼物给了狼人 -> 当夜被弹死
    if (merchant !== null && isWolfRole(effectiveRoleOf(merchant))) {
        next.add(gameState.merchantSeat);
        cause[gameState.merchantSeat] = 'merchant';
    }

    // ===== 摄梦人联动（支持隐狼模仿摄梦人的双梦游者） =====
    // 【规则1】摄梦人夜间出局 -> 当晚梦游者一并出局（不受免疫保护，这不是"伤害"而是陪葬）
    //         隐狼模仿摄梦人后，隐狼出局 -> 隐狼的梦游者一并出局。
    let nightDead = new Set(next);
    (gameState.manualNightDeaths || []).forEach(s => nightDead.add(s));
    if (gameState.dreamerSeat && dream !== null && nightDead.has(gameState.dreamerSeat)) {
        next.add(dream);
        cause[dream] = 'dream';
    }
    if (gameState.hiddenWolfSeat && gameState.hiddenWolfMimicRole
        && gameState.hiddenWolfMimicRole.includes('摄梦人')
        && hwDream !== null && nightDead.has(gameState.hiddenWolfSeat)) {
        next.add(hwDream);
        cause[hwDream] = 'dream';
    }
    // 【规则2】连续两晚成为梦游者 -> 梦游出局（以梦游者为准：隐狼和摄梦人的梦游者互通）
    //         某玩家本晚被梦（dream 或 hwDream），且上一晚也被梦（lastDreamed 或 hiddenWolfLastDream）→ 出局
    const prevDreams = [gameState.lastDreamed, gameState.hiddenWolfLastDream].filter(x => x != null);
    const curDreams = [dream, hwDream].filter(x => x != null);
    curDreams.forEach(dm => {
        if (prevDreams.includes(dm)) {
            next.add(dm);
            if (!cause[dm]) cause[dm] = 'dream';
        }
    });

    // ===== 狼美人：自己夜里出局 -> 恋人殉情（被骑士决斗扎死则技能失效） =====
    nightDead = new Set(next);
    (gameState.manualNightDeaths || []).forEach(s => nightDead.add(s));
    if (gameState.beautySeat && gameState.beautyCharmed
        && nightDead.has(gameState.beautySeat)
        && cause[gameState.beautySeat] !== 'duel'      // 被骑士扎死：技能失效
        && deathCauseOf(gameState.beautySeat) !== 'duel') {
        next.add(gameState.beautyCharmed);
        cause[gameState.beautyCharmed] = 'lover';
    }

    // ===== 觉醒狼美人：第一次出局由被魅惑者【替代】出局，自己存活 =====
    // 注意：这里【不】固化 awakenBeautySaved，只把"当前状态"改成恋人替代。
    // 法官当天怎么改都能自动跟随；跨天时由 advanceDay 固化，保证幻象一生只生效一次。
    // 【不能用 awakenBeautySpent() 当条件】——换天前 saved 一直是 false，这里必须能反复重算；
    // 而 voided 只是"这一次替代被盾吃掉"的记录，重算时必须照旧走一遍（否则狼刀会把她真的砍死）。
    if (gameState.awakenBeautySeat && gameState.awakenBeautyCharmed
        && gameState.awakenBeautyIllusionUsed && !gameState.awakenBeautySaved
        && nightDead.has(gameState.awakenBeautySeat)) {
        next.delete(gameState.awakenBeautySeat);
        delete cause[gameState.awakenBeautySeat];
        // 若是法官手勾的倒牌，要先从「手动」集合里摘掉，否则 setNightDeath 会提前 return 撤不掉
        if (gameState.manualNightDeaths) gameState.manualNightDeaths.delete(gameState.awakenBeautySeat);
        setNightDeath(gameState.awakenBeautySeat, false);
        if (isAbsolutelyImmune(gameState.awakenBeautyCharmed)) {
            // 【规则】被魅惑者正被觉醒守护 -> 替代被盾吃掉：谁都没出局，但幻象就此耗尽。
            // 之后她再出局就按正常出局算（白天放逐照样能投出她）。
            gameState.awakenBeautyVoided = true;
        } else {
            next.add(gameState.awakenBeautyCharmed);
            cause[gameState.awakenBeautyCharmed] = 'replace';
        }
    }

    // ===== 猎魔人（第2夜起）：狩猎狼→狼出局；狩猎好人→猎魔人自己出局 =====
    const dhTarget = (gameState.demonHunterSeat && !gameState.deadHistory.has(gameState.demonHunterSeat)
        && gameState.day >= 2 && !isNightSkillDisabled(gameState.demonHunterSeat))
        ? toSeatNum(gameState.demonHunterTonight) : null;
    if (dhTarget !== null) {
        if (campOf(dhTarget) === 'wolf') {
            hurt(dhTarget, 'hunt');
        } else {
            hurt(gameState.demonHunterSeat, 'huntBackfire');
        }
    }

    // ===== 觉醒摄梦人：第二夜起可将梦语者「梦语出局」 =====
    // 这是摄梦人的主动技能（不是夜间伤害），但会被觉醒守卫的绝对守护挡下（任何方式都不出局）。
    if (!adDisabled && gameState.awakenDreamed != null && gameState.awakenDreamKill) {
        next.add(gameState.awakenDreamed);
        if (!cause[gameState.awakenDreamed]) cause[gameState.awakenDreamed] = 'dreamword';
    }

    // ===== 舞者：三人共舞阵营判定（第二夜起；按面具改变后的阵营） =====
    // 三人同阵营 -> 无事发生；不同阵营 -> 人数少的一方死亡。
    // 这是舞者的主动技能，会被觉醒守卫的绝对守护挡下（排在其后）。
    if (!danceDisabled && gameState.dancerSeat && !gameState.deadHistory.has(gameState.dancerSeat)
        && (gameState.dancerDanceSeats || []).length === 3) {
        const trio = gameState.dancerDanceSeats;
        const camps = trio.map(s => masqueradeCampOf(s));
        const wolfCount = camps.filter(c => c === 'wolf').length;
        const goodCount = camps.filter(c => c === 'good').length;
        if (wolfCount > 0 && goodCount > 0) {
            // 不同阵营：人数少的一方死亡
            const minority = (wolfCount < goodCount) ? 'wolf' : 'good';
            trio.forEach(s => {
                if (masqueradeCampOf(s) === minority) {
                    next.add(s);
                    if (!cause[s]) cause[s] = 'dance';
                }
            });
        }
        // 同阵营（wolfCount 或 goodCount 为 0，即 3:0）-> 无事发生
    }

    // ===== 觉醒守卫：被守护者不会以任何方式出局（连陪葬 / 梦游也挡） =====
    if (!agDisabled && gameState.awakenGuardUsed && gameState.awakenGuardTarget != null) {
        next.delete(gameState.awakenGuardTarget);
        delete cause[gameState.awakenGuardTarget];
    }

    // 增量同步：只增删本次变化的部分，不动法官手动勾选项
    gameState.autoNightDeaths.forEach(s => { if (!next.has(s)) setNightDeath(s, false); });
    next.forEach(s => setNightDeath(s, true));
    gameState.autoNightDeaths = next;
    gameState.nightCause = cause;

    // 同守同救 = 奶穿，给法官一个明确警告
    let mw = document.getElementById('milk-warn');
    if (mw) {
        mw.innerHTML = (wolf !== null && (wolf === guard || wolf === hwGuard) && healed)
            ? `<span style="color:#e74c3c; font-weight:bold;">⚠️ ${wolf}号 同时被守卫守护和女巫解药 → 奶穿，依然出局</span>`
            : '';
    }

    updateDaytimeLinks();
    renderGameStatus();
    // 死因变了，翻牌开枪面板要跟着重建（夜里刀了猎人才会出现枪）
    refreshShootPanels();
    refreshPufferfishPanel();   // 河豚被狼刀 -> 技能框实时提示「翻牌出局」
    // 白猫：夜间倒牌名单里出现了它 -> 立即翻牌免死（显示翻牌框）；被救回则撤销
    // 注意：只处理「夜晚翻牌」的白猫；白天放逐翻牌（phase=day）不在此处撤销。
    // 用 refreshWhiteCatPanel 局部刷新，避免整页 renderTrackerUI 触发 recalc 递归。
    if (gameState.whiteCatSeat) {
        const wc = gameState.whiteCatSeat;
        if (gameState.tonightDeaths.has(wc)) {
            if (flipWhiteCat(wc, 'night')) refreshWhiteCatPanel();
        } else if (gameState.whiteCatPendingOut && gameState.whiteCatFlipPhase === 'night'
            && !gameState.deadHistory.has(wc)) {
            unflipWhiteCat();
            refreshWhiteCatPanel();
        }
    }
    // 隐狼模仿白猫：夜间倒牌 -> 立即翻牌免死；被救回则撤销
    if (hwIsWhiteCat()) {
        const hw = gameState.hiddenWolfSeat;
        if (gameState.tonightDeaths.has(hw)) {
            if (flipHwWhiteCat(hw, 'night')) refreshHwWhiteCatPanel();
        } else if (gameState.hiddenWolfWhiteCatPendingOut && gameState.hiddenWolfWhiteCatFlipPhase === 'night'
            && !gameState.deadHistory.has(hw)) {
            unflipHwWhiteCat();
            refreshHwWhiteCatPanel();
        }
    }
}

// 摄梦人面板下方的动态提示
function updateDreamHint() {
    let box = document.getElementById('dream-hint');
    if (!box) return;
    const dream = gameState.dreamTonight;
    // 连梦判定（与隐狼摄梦人互通）：本晚梦游者若等于上一晚任何一方梦过的人 -> 出局
    const prevDreams = [gameState.lastDreamed, gameState.hiddenWolfLastDream].filter(x => x != null);
    let txt = '';
    if (dream === null || dream === undefined) {
        if (gameState.lastDreamed) {
            txt = `<span style="color:#7f8c8d;">昨夜梦游者为 ${gameState.lastDreamed}号</span>`;
        }
    } else if (prevDreams.includes(dream)) {
        txt = `<span style="color:#e74c3c; font-weight:bold;">⚠️ ${dream}号 昨夜已梦游，今夜再摄 → 梦游出局</span>`;
    } else {
        txt = `<span style="color:#8e44ad;">今夜梦游者：${dream}号（免疫夜间伤害）</span>`;
        if (gameState.lastDreamed) {
            txt += `<span style="color:#7f8c8d;">｜昨夜 ${gameState.lastDreamed}号 已解除</span>`;
        }
    }
    box.innerHTML = txt;
}

// 觉醒隐狼 · 模仿摄梦人：面板下方的动态提示（连梦判定同样以梦游者为准）
function updateHwDreamHint() {
    let box = document.getElementById('hw-dream-hint');
    if (!box) return;
    const dream = gameState.hiddenWolfDream;
    // 连梦判定：本晚的梦游者若等于上一晚任何一方（隐狼/摄梦人）梦过的人 -> 出局
    const prevDreams = [gameState.lastDreamed, gameState.hiddenWolfLastDream].filter(x => x != null);
    let txt = '';
    if (dream === null || dream === undefined) {
        if (gameState.hiddenWolfLastDream) {
            txt = `<span style="color:#7f8c8d;">昨夜梦游者为 ${gameState.hiddenWolfLastDream}号</span>`;
        }
    } else if (prevDreams.includes(dream)) {
        txt = `<span style="color:#e74c3c; font-weight:bold;">⚠️ ${dream}号 昨夜已梦游，今夜再摄 → 梦游出局</span>`;
    } else {
        txt = `<span style="color:#8e44ad;">今夜梦游者：${dream}号（免疫夜间伤害）</span>`;
        if (gameState.hiddenWolfLastDream) {
            txt += `<span style="color:#7f8c8d;">｜昨夜 ${gameState.hiddenWolfLastDream}号 已解除</span>`;
        }
    }
    box.innerHTML = txt;
}

// 勾选 / 取消某个夜间倒牌座位（手动勾选过的不会被自动逻辑清掉）
function setNightDeath(seat, on) {
    // 觉醒守卫的觉醒守护：被守护者不会以任何方式出局
    if (isAbsolutelyImmune(seat)) return;
    if (gameState.manualNightDeaths.has(seat)) return;
    let btn = document.getElementById('btn-death-night-' + seat);
    if (!btn || btn.disabled) return;
    if (on) {
        btn.classList.add('selected');
        gameState.tonightDeaths.add(seat);
    } else {
        btn.classList.remove('selected');
        gameState.tonightDeaths.delete(seat);
    }
}

// ==================== 翻牌开枪（猎人 / 狼王 / 隐狼·猎人） ====================
// 只有"正常死亡"才能开枪：被女巫毒死、梦游出局、被枪带走都不能翻牌
function deathCauseOf(seat) {
    // 当日的死因优先级最高：决斗 / 枪击 / 放逐都发生在白天
    if (gameState.dayCause && gameState.dayCause[seat]) return gameState.dayCause[seat];
    if (gameState.deathCause && gameState.deathCause[seat]) return gameState.deathCause[seat];
    if (gameState.nightCause && gameState.nightCause[seat]) return gameState.nightCause[seat];
    return 'manual';
}

function canShoot(seat) {
    return SHOOTABLE_CAUSES.includes(deathCauseOf(seat));
}

// 本局所有具备"出局翻牌开枪"能力的座位
function shooterSeats() {
    let list = [];
    if (gameState.hunterSeat) list.push(gameState.hunterSeat);
    (gameState.wolfKingSeats || []).forEach(s => { if (!list.includes(s)) list.push(s); });
    // 觉醒狼王亲传出去的那次狼王爪：被亲传的狼队友同样可以开枪
    if (gameState.awakenWolfKingGranted && !list.includes(gameState.awakenWolfKingGranted)) {
        list.push(gameState.awakenWolfKingGranted);
    }
    return list;
}

// 已出局：历史死亡 + 本夜倒牌 + 白天已勾选的放逐（放逐后同样要翻牌开枪）
function isOut(seat) {
    return currentDeadSet().has(seat);
}

// 生成所有待结算的翻牌开枪面板
function buildShootPanels() {
    let html = '';

    shooterSeats().forEach(s => {
        if (!isOut(s) || gameState.shotUsed[s]) return;
        if (!canShoot(s)) {
            html += `
            <div class="action-group" style="border-left-color:#95a5a6; background:#f4f6f7; margin-top:15px;">
                <span class="action-title">🔫 [${s}号 ${roleTextOf(s)}] ${CAUSE_TEXT[deathCauseOf(s)]}</span>
                <div style="font-size:12px; color:#7f8c8d; margin-top:4px;">
                    ❌ 被毒死/梦游出局 不能翻牌开枪（被枪带走可连环开枪）
                </div>
            </div>`;
            return;
        }
        const sTarget = (gameState.shotTarget && gameState.shotTarget[s]) || null;
        html += `
        <div class="action-group" style="border-left-color:#d35400; background:#fff8f2; margin-top:15px;">
            <span class="action-title">🔫 [${s}号 ${roleTextOf(s)}] 出局翻牌开枪带走:</span>
            <div id="tracker-shot-${s}" class="num-pad"${padAttr(sTarget)}>${createNumPad('shot' + s, s, null, sTarget)}</div>
            <small style="color:#7f8c8d; font-size:12px;">选定号码后自动勾选出局，留空=不开枪；被枪带走者仍可连环开枪</small>
        </div>`;
    });

    // 觉醒隐狼模仿猎人：同样受死因限制
    const hw = gameState.hiddenWolfSeat;
    if (hw && isOut(hw) && gameState.hiddenWolfMimicRole
        && gameState.hiddenWolfMimicRole.includes('猎人') && !gameState.hiddenWolfHunterShot) {
        if (!canShoot(hw)) {
            html += `
            <div class="action-group" style="border-left-color:#95a5a6; background:#f4f6f7; margin-top:15px;">
                <span class="action-title">🔫 [${hw}号 觉醒隐狼·猎人] ${CAUSE_TEXT[deathCauseOf(hw)]}</span>
                <div style="font-size:12px; color:#7f8c8d; margin-top:4px;">❌ 非正常死亡，不能翻牌开枪。</div>
            </div>`;
        } else {
            const hwTarget = (gameState.shotTarget && gameState.shotTarget['hw']) || null;
            html += `
            <div class="action-group" style="border-left-color:#d35400; margin-top:15px; background:#fff8f2;">
                <span class="action-title">🔫 [${hw}号 觉醒隐狼·猎人] 出局枪击带走:</span>
                <div id="tracker-hw-hunter" class="num-pad"${padAttr(hwTarget)}>${createNumPad('hwHunter', hw, null, hwTarget)}</div>
                <small style="color:#7f8c8d; font-size:12px;">选定号码后自动勾选出局，留空=不开枪</small>
            </div>`;
        }
    }

    // 觉醒狼王：未亲传则保留两次爪击，出局时可一次带走两名玩家
    const awk = gameState.awakenWolfKingSeat;
    if (awk && isOut(awk) && canShoot(awk) && gameState.awakenWolfKingClaws > 0) {
        let shots = gameState.awakenWolfKingShots || [];
        let pads = '';
        for (let i = 0; i < gameState.awakenWolfKingClaws; i++) {
            pads += `
            <div style="margin-bottom:6px;">
                <span style="font-size:13px; font-weight:bold;">爪击目标 ${i + 1}:</span>
                <div id="tracker-awaken-wk-shot-${i}" class="num-pad"${padAttr(shots[i] || null)}>${createNumPadSelected('awakenWKShot' + i, awk, shots[i])}</div>
            </div>`;
        }
        html += `
        <div class="action-group" style="border-left-color:#d35400; background:#fff8f2; margin-top:15px;">
            <span class="action-title">👑 [${awk}号 觉醒狼王] 出局爪击（可带走 ${gameState.awakenWolfKingClaws} 名）:</span>
            ${pads}
            <small style="color:#7f8c8d; font-size:12px;">未亲传狼王爪时，可一次带走两名玩家</small>
        </div>`;
    }
    return html;
}

// 局部刷新翻牌开枪面板（buildShootPanels 已直接从 gameState.shotTarget 渲染选中态与 data-val）
function refreshShootPanels() {
    let box = document.getElementById('shoot-panels-box');
    if (box) box.innerHTML = buildShootPanels();
}

// 选定枪击目标：自动勾选出局，并标记死因为「被枪带走」（不能再开枪）
function resolveShot(shooter, val) {
    let prev = gameState.shotTarget[shooter];
    if (prev) {
        let pb = document.getElementById('btn-death-day-' + prev);
        if (pb && gameState.autoExilePicks && gameState.autoExilePicks.has(prev)) {
            pb.classList.remove('selected');
            gameState.autoExilePicks.delete(prev);
            if (gameState.todayExilePicks) gameState.todayExilePicks.delete(prev);
        }
        delete gameState.shotTarget[shooter];
        delete gameState.dayCause[prev];
    }
    if (val === '无' || val === null) { renderGameStatus(); return; }

    let target = parseInt(val);
    gameState.shotTarget[shooter] = target;
    gameState.dayCause[target] = 'gun';
    applyExileResult(target);
    renderGameStatus();
    // 允许连环枪：被带走的人若也能翻牌，要立刻给他生成枪面板
    refreshShootPanels();
}

// ==================== 胜负结算（屠边 / 屠城） ====================
// 优先用预设指定的胜负模式（风声谍影=屠城）；否则 9 人及以上默认屠边，8 人及以下默认屠城。
function winMode() {
    if (gameState.winModeOverride === '屠边' || gameState.winModeOverride === '屠城') {
        return gameState.winModeOverride;
    }
    return gameState.players >= 9 ? '屠边' : '屠城';
}

// 当前已出局的人：历史死亡 + 本夜倒牌 + 白天已勾选的出局
function currentDeadSet() {
    let dead = new Set(gameState.deadHistory);
    if (gameState.tonightDeaths) gameState.tonightDeaths.forEach(s => dead.add(s));
    document.querySelectorAll('#tracker-day-death .btn-multi.selected').forEach(b => {
        let n = parseInt(b.textContent);
        // 被觉醒守护的玩家可以记录放逐票型，但不算出局
        if (!isNaN(n) && !isAbsolutelyImmune(n)) dead.add(n);
    });
    // 白猫翻牌「额外存活」期间不算真正出局（存活到下次放逐投票结束）
    if (gameState.whiteCatSeat && gameState.whiteCatPendingOut) {
        dead.delete(gameState.whiteCatSeat);
    }
    // 隐狼模仿白猫：额外存活期同样不算真正出局
    if (hwIsWhiteCat() && gameState.hiddenWolfWhiteCatPendingOut) {
        dead.delete(gameState.hiddenWolfSeat);
    }
    // 血月使徒作为最后1狼被放逐：额外存活至下一个白天天亮后才出局
    if (gameState.bloodMoonSeat && gameState.bloodMoonPendingOut) {
        dead.delete(gameState.bloodMoonSeat);
    }
    return dead;
}

// 阵营归属按【真实身份】判定（觉醒隐狼即使模仿了平民，阵营仍是狼）
// 灯影预言家虽然能查验，但阵营属于平民，屠边时按平民计。
// 转化者单独处理：原身份可能是好人，但阵营已归狼。
// 风声谍影特化：多转化者。
// 孤独少女：阵营取决于【自身是否被转化】，与暗恋对象无关——
//   · 没被转化 → 算「民」（占民坑位，屠城/屠民需她出局）
//   · 被转化   → 算「狼/转化者」（可带刀屠城）
// 她的「胜利条件」跟随暗恋对象（暗恋好人→好人胜，暗恋狼阵营→狼胜），但这是个人胜负，不影响阵营计数。
function campOf(seat) {
    // 孤独少女：被转化则算狼（转化者），否则算民
    if (seat === gameState.lonelyGirlSeat) {
        const lgConverted = (gameState.fengshengConverted && gameState.fengshengConverted[seat] !== undefined)
            || seat === gameState.convertedSeat;
        return lgConverted ? 'wolf' : 'villager';
    }
    if (seat === gameState.convertedSeat) return 'wolf';
    // 风声谍影：多转化者
    if (gameState.fengshengConverted && gameState.fengshengConverted[seat] !== undefined) {
        return 'wolf';
    }
    let r = roleTextOf(seat);
    if (isWolfRole(r)) return 'wolf';
    if (r === '平民' || r.includes('灯影')) return 'villager';
    return 'god';
}

function evaluateGame(dead) {
    let wolf = 0, god = 0, villager = 0;
    gameState.playerMap.forEach(p => {
        if (dead.has(p.seat)) return;
        let c = campOf(p.seat);
        if (c === 'wolf') wolf++;
        else if (c === 'villager') villager++;
        else god++;
    });

    // 狼人全部出局 -> 好人胜（优先判定）
    if (wolf === 0) return { winner: '好人', reason: '狼人全部出局', wolf, god, villager };
    if (winMode() === '屠城') {
        if (god + villager === 0) return { winner: '狼人', reason: '好人全部出局（屠城）', wolf, god, villager };
    } else {
        if (god === 0) return { winner: '狼人', reason: '神职全部出局（屠边）', wolf, god, villager };
        if (villager === 0) return { winner: '狼人', reason: '平民全部出局（屠边）', wolf, god, villager };
    }
    return { winner: null, wolf, god, villager };
}

function renderGameStatus() {
    let box = document.getElementById('game-status-box');
    if (!box || !gameState.playerMap) return;

    let dead = currentDeadSet();
    let r = evaluateGame(dead);
    let mode = winMode();
    let end = !!r.winner;

    let html = `
    <div class="action-group status-panel${end ? ' status-end' : ''}" style="border-left-color:${end ? '#c0392b' : '#34495e'};">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;">
            <span class="action-title">📊 局势结算（${gameState.players}人局 · ${mode}）</span>
            <span style="font-size:12px; color:#7f8c8d;">
                存活 🐺 狼 <b style="color:#e74c3c;">${r.wolf}</b>
                ｜ 👼 神 <b style="color:#2980b9;">${r.god}</b>
                ｜ 🧑 民 <b style="color:#27ae60;">${r.villager}</b>
                ｜ 💀 已出局 ${dead.size}
            </span>
        </div>`;

    if (end) {
        let color = r.winner === '好人' ? '#27ae60' : '#c0392b';
        html += `
        <div style="margin-top:8px; padding:10px; border-radius:6px; background:${color}; color:#fff; text-align:center;">
            <div style="font-size:16px; font-weight:bold;">🏆 游戏结束：${r.winner}胜利</div>
            <div style="font-size:12px; margin-top:3px;">${r.reason}</div>
        </div>`;
        gameState.gameOver = true;
        gameState.gameResult = r;
    } else {
        gameState.gameOver = false;
        gameState.gameResult = null;
        html += `
        <div style="font-size:12px; color:#7f8c8d; margin-top:6px;">
            ${mode === '屠边'
                ? '狼人全部出局 → 好人胜；神职全部出局 或 平民全部出局 → 狼人胜'
                : '狼人全部出局 → 好人胜；好人全部出局 → 狼人胜'}
        </div>`;
    }
    html += `</div>`;
    box.innerHTML = html;
}

// ==================== 白天出局的通用标记（支持一次标记多人） ====================
// applyExileResult 每次都会先清空自动结果，不能连着调两次，所以单独抽出来
function markDayDeath(seat, cause) {
    if (seat === null || seat === undefined) return;
    if (isAbsolutelyImmune(seat)) return;   // 觉醒守护：不会以任何方式出局
    if (!gameState.dayCause) gameState.dayCause = {};
    if (cause) gameState.dayCause[seat] = cause;
    let btn = document.getElementById('btn-death-day-' + seat);
    if (btn && !btn.disabled) btn.classList.add('selected');
    if (!gameState.todayExilePicks) gameState.todayExilePicks = new Set();
    gameState.todayExilePicks.add(seat);
    syncAwakenBeautyDay();   // 觉醒狼美人首次白天出局 -> 由被魅惑者替代
}

function unmarkDayDeath(seat) {
    if (seat === null || seat === undefined) return;
    let btn = document.getElementById('btn-death-day-' + seat);
    if (btn) btn.classList.remove('selected');
    if (gameState.todayExilePicks) gameState.todayExilePicks.delete(seat);
    if (gameState.dayCause) delete gameState.dayCause[seat];
}

// 觉醒守卫的绝对守护：被守护者不会以任何方式出局
function isAbsolutelyImmune(seat) {
    return !!(gameState.awakenGuardUsed && gameState.awakenGuardTarget != null
        && seat === gameState.awakenGuardTarget);
}
