// ==================== 主面板渲染、号码盘生成器、点击总分发与基础技能 ====================

function renderTrackerUI(freshStart) {
    // 所有技能号码盘均直接从 gameState 渲染，仅动态增删的投票行/警上勾选/自定义技能行使用区域快照
    let _regionSnap = freshStart ? null : snapshotInputRegions();
    document.getElementById('current-day-label').textContent = gameState.day;
    if (!gameState.todayExilePicks) gameState.todayExilePicks = new Set();
    if (!gameState.autoExilePicks) gameState.autoExilePicks = new Set();

    syncHiddenWolfAwake();
    syncGargoyleArmed();
    syncConvertedArmed();
    syncMasqueradeArmed();
    syncGroupWolfRules();
    // 风声谍影：卡刀机制 + 转化者狼阵营维护
    if (isFengshengBoard()) {
        syncFengshengConverted();
        syncFengshengKnife();
    }

    let html = '';

    // 血月使徒自爆触发的「血月封印」提示横幅（当晚所有好人技能失效）
    if (isBloodMoonSealedTonight()) {
        html += `
        <div class="action-group" style="border-left-color: #8e44ad; background:#f9f0ff;">
            <span class="action-title" style="color:#6c3483;">🌑 [血月封印生效] 上一白天血月使徒自爆，今夜所有好人技能均被封印失效！</span>
        </div>`;
    }

    // 梦魇：每晚在狼人之前单独睁眼，恐惧一名玩家使其当夜所有技能失效（不可连恐；恐到狼则今夜狼无法刀人）
    if (gameState.nightmareSeat && !gameState.deadHistory.has(gameState.nightmareSeat)) {
        const nmTarget = gameState.nightmareTonight;
        const nmHint = nmTarget != null
            ? (campOf(nmTarget) === 'wolf'
                ? `<span style="color:#c0392b; font-weight:bold;">😱 恐惧了狼人 ${nmTarget}号 → 今夜狼队无法刀人</span>`
                : `<span style="color:#8e44ad; font-weight:bold;">😱 恐惧 ${nmTarget}号（${roleTextOf(nmTarget)}）→ 今夜技能失效</span>`)
            : '<span style="color:#7f8c8d; font-size:12px;">每晚在狼人前单独睁眼恐惧1人（不可连恐）；恐到狼则今夜无法刀人</span>';
        html += `
        <div class="action-group" style="border-left-color: #6c3483; background:#f8f4fc;">
            <span class="action-title">😱 [${gameState.nightmareSeat}号 梦魇] 恐惧:</span>
            <div id="tracker-nightmare" class="num-pad"${padAttr(nmTarget)}>${createNumPad('nightmare', null, gameState.nightmareLastTarget, nmTarget)}</div>
            <div id="nightmare-result-box" style="margin-top:6px; font-size:13px;">${nmHint}</div>
            <small style="color:#e74c3c; font-size:12px; display:${gameState.nightmareLastTarget ? 'block' : 'none'}">* ${gameState.nightmareLastTarget}号不可连恐</small>
        </div>`;
    }

    // ================= 0. 奇迹商人：赐予礼物（夜间先手） =================
    if (gameState.merchantSeat && !gameState.deadHistory.has(gameState.merchantSeat)) {
        // 奇迹商人一局只能赐予一次礼物：用完后面板整盘置灰（连【空】也点不了），标题写明
        const mGiftSpent = gameState.merchantGiftUsed;
        html += `
        <div class="action-group" style="border-left-color: ${mGiftSpent ? '#95a5a6' : '#f39c12'}; background:${mGiftSpent ? '#f4f6f7' : '#fffdf5'};">
            <span class="action-title">🎁 [${gameState.merchantSeat}号 奇迹商人] ${mGiftSpent ? '礼物已赐予，本局不能再给' : '赐予礼物'}:</span>
            <div id="tracker-merchant" class="num-pad"${padAttr(mGiftSpent ? null : gameState.merchantTargetTonight)}>${mGiftSpent
                ? createNumPadSelected('merchant', gameState.merchantSeat, gameState.luckySeat, true, true)
                : createNumPad('merchant', gameState.merchantSeat, null, gameState.merchantTargetTonight)}</div>
            ${mGiftSpent ? ''
                : `<div class="gift-options" id="merchant-gift-choice" style="margin-top:8px;">
                ${GIFT_LIST.map(g =>
                    `<button type="button" class="btn-gift${gameState.merchantPendingGift === g ? ' selected' : ''}" onclick="selectGift(this, '${g}')">${GIFT_ICON[g]} ${g}</button>`
                ).join('')}
                <input type="hidden" id="merchant-gift-val" value="${gameState.merchantPendingGift || ''}">
            </div>`}
            <small style="color:#7f8c8d; font-size:12px;">选定后生成幸运儿；赐予狼人则商人隔天出局；一局只能赐予一次</small>
        </div>`;
    }

    // ================= 0.9 幸运儿：独立常驻（礼物送出去了就不再跟着商人生死走） =================
    // 【用户报】商人死了、幸运儿还活着 -> 幸运儿技能框跟着商人一起消失，礼物没入口用了。
    // 礼物一旦送出就归幸运儿所有（一次性），商人是否在场不影响使用，所以这里单独渲染这个槽位。
    // 槽位本身常驻（没送出礼物时只是个空 div），updateLuckySlot 负责往里填 / 收起。
    html += `<div id="lucky-slot"></div>`;

    // ================= 0.5 非常规身份置顶：石像鬼（侦查具体身份） =================
    // 石像鬼 / 守墓人这类非常规身份默认排在最前，方便法官一眼看到
    if (gameState.gargoyleSeat && !gameState.deadHistory.has(gameState.gargoyleSeat)) {
        html += `
        <div class="action-group" style="border-left-color: ${gameState.gargoyleArmed ? '#c0392b' : '#7f8c8d'}; background:${gameState.gargoyleArmed ? '#fff5f5' : '#f7f9fa'};">
            <span class="action-title">🗿 [${gameState.gargoyleSeat}号 石像鬼] ${gameState.gargoyleArmed ? '🔪 已带刀' : '🌫️ 无刀'} 侦查:</span>
            <div id="tracker-gargoyle" class="num-pad"${padAttr(gameState.gargoyleScouted)}>${createNumPad('gargoyle', gameState.gargoyleSeat, null, gameState.gargoyleScouted)}</div>
            <div id="gargoyle-result-box" style="margin-top:6px; font-size:14px;">
                ${gameState.gargoyleScouted ? `侦查: ${gameState.gargoyleScouted}号 = ${autoRoleLabel(gameState.gargoyleScouted)}` : '<span style="color:#7f8c8d; font-size:12px;">选定号码后自动显示其真实身份</span>'}
            </div>
        </div>`;
    }

    // ================= 0.6 非常规身份置顶：守墓人（白天出局者阵营，仅好人/狼人） =================
    if (gameState.graveSeat && !gameState.deadHistory.has(gameState.graveSeat)) {
        let list = (gameState.graveLastDayDeaths || []).filter(s => s);
        let info = list.length
            ? list.map(s => `${s}号 = ${graveCampLabel(s)}`).join('，')
            : '<span style="color:#7f8c8d; font-size:12px;">今日无人被放逐</span>';
        html += `
        <div class="action-group" style="border-left-color: #34495e; background:#f7f9fa;">
            <span class="action-title">🪦 [${gameState.graveSeat}号 守墓人] 被放逐者阵营:</span>
            <div style="margin-top:6px; font-size:14px;">${info}</div>
        </div>`;
    }

    // ================= 1. 夜间操作面板 =================
    if (gameState.guardSeat && !gameState.deadHistory.has(gameState.guardSeat)) {
        html += `
        <div class="action-group" style="border-left-color: #2ecc71;">
            <span class="action-title">🛡️ [${gameState.guardSeat}号 守卫] 守护:</span>
            <div id="tracker-guard" class="num-pad"${padAttr(gameState.guardTonight)}>${createNumPad('guard', gameState.lastGuarded, null, gameState.guardTonight)}</div>
            ${nightSkillDisabledBanner(gameState.guardSeat)}
            <small style="color:#e74c3c; font-size:12px; display:${gameState.lastGuarded ? 'block' : 'none'}">* ${gameState.lastGuarded}号不可连守</small>
        </div>`;
    }

    // ================= 1.48 孤独少女：首夜选暗恋对象（风声谍影，排最前） =================
    // 首夜选一名玩家为暗恋对象；胜负跟随暗恋对象，阵营取决于自身是否被转化（没转化算民，转化算狼）。
    // 选定后仍可改选（防误触）；跨天后锁定。
    if (isFengshengBoard() && gameState.lonelyGirlSeat && !gameState.deadHistory.has(gameState.lonelyGirlSeat)) {
        const lgSeat = gameState.lonelyGirlSeat;
        const crush = gameState.lonelyGirlCrush;
        const locked = crush != null && gameState.day !== 1;   // 跨天后锁定
        html += `
        <div class="action-group" style="border-left-color: #e67e22; background:#fffaf2;">
            <span class="action-title">💘 [${lgSeat}号 孤独少女] ${crush != null ? `暗恋 ${crush}号` : '选暗恋对象（首夜）'}:</span>
            ${locked
                ? `<div style="font-size:12px; color:#7f8c8d;">胜负跟随 ${crush}号；未转化算民、被转化算狼（互不知身份）</div>`
                : `<div id="tracker-lonely-girl" class="num-pad"${padAttr(crush)}>${createNumPadSelected('lonelyGirl', lgSeat, crush, false, false)}</div>
                   <small style="color:#7f8c8d; font-size:12px;">选定后仍可改选（防误触）；不可选自己；胜负跟随暗恋对象，未转化算民、被转化算狼</small>`}
        </div>`;
    }

    // ================= 1.5 摄梦人：选梦游者（先于狼刀结算） =================
    if (gameState.dreamerSeat && !gameState.deadHistory.has(gameState.dreamerSeat)) {
        html += `
        <div class="action-group" style="border-left-color: #8e44ad; background:#faf7ff;">
            <span class="action-title">💤 [${gameState.dreamerSeat}号 摄梦人] 选择梦游者:</span>
            <div id="tracker-dreamer" class="num-pad"${padAttr(gameState.dreamTonight)}>${createNumPad('dreamer', gameState.dreamerSeat, null, gameState.dreamTonight)}</div>
            <div id="dream-hint" style="margin-top:6px; font-size:12px;"></div>
        </div>`;
    }

    // ================= 1.52 舞者：第二夜起每晚必选三人共舞 =================
    // 三人同阵营 -> 无事发生；不同阵营 -> 人数少的一方死亡。
    // 舞者可让自己作为三人之一（参舞）：参舞当夜三人均免疫狼刀。
    if (gameState.dancerSeat && !gameState.deadHistory.has(gameState.dancerSeat)) {
        const dSeat = gameState.dancerSeat;
        const canDance = gameState.day >= 2;   // 第二夜起
        // 可选共舞人数（存活 且 未被共舞过）不足三人 -> 技能失效
        const availableSeats = dancerAvailableSeats();
        const enough = availableSeats.length >= 3;
        const danceList = gameState.dancerDanceSeats || [];
        const includeOn = danceList.includes(dSeat);
        // 共舞三人（含参舞）的阵营判定预览
        let verdictHtml = '';
        if (canDance && enough && danceList.length >= 1) {
            const camps = danceList.map(s => masqueradeCampOf(s));
            const allSame = camps.length === 3 && camps.every(c => c === camps[0]);
            verdictHtml = (danceList.length < 3)
                ? `<span style="color:#e67e22;">（已选 ${danceList.length}/3 人）</span>`
                : (allSame
                    ? `<span style="color:#27ae60;">（三人同阵营，无事发生${includeOn ? '，且免疫狼刀' : ''}）</span>`
                    : `<span style="color:#c0392b;">（三人不同阵营，人数少的一方死亡${includeOn ? '，且免疫狼刀' : ''}）</span>`);
        }
        html += `
        <div class="action-group" style="border-left-color: #e67e22; background:#fffaf2;">
            <span class="action-title">💃 [${dSeat}号 舞者] 起舞（第二夜起每晚必选三人）:</span>
            ${!canDance
                ? `<div style="font-size:12px; color:#7f8c8d;">（第二夜起才可起舞）</div>`
                : (!enough
                    ? `<div style="font-size:12px; color:#7f8c8d;">（可共舞人数不足三人，技能失效）</div>`
                    : `
            <div id="tracker-dancer" class="num-pad">${createDancerNumPad()}</div>
            <div style="margin-top:6px; font-size:13px;">${verdictHtml}${includeOn ? '　<span style="color:#e67e22; font-weight:bold;">（舞者已参舞）</span>' : ''}</div>
            <small style="color:#7f8c8d; font-size:12px;">点选 3 名玩家共舞；选舞者自己即「参舞」，当夜三人免疫狼刀；不同阵营则人数少的一方死亡；共舞过的人之后不可再共舞</small>`)}
        </div>`;
    }

    // ================= 1.53 假面：舞者之后单独行动（询问 + 面具） =================
    // 不入狼队不参与夜间讨论；三普狼全出局后带刀。
    // 可询问一名玩家是否进舞池（自动答复）；可对一名玩家发面具（可空过）。
    if (gameState.masqueradeSeat && !gameState.deadHistory.has(gameState.masqueradeSeat)) {
        const mSeat = gameState.masqueradeSeat;
        const armed = gameState.masqueradeArmed;
        // 本夜舞池名单（舞者选的三人）
        const poolList = (gameState.dancerDanceSeats || []);
        const askTarget = gameState.masqueradeAskTarget;
        const maskTarget = gameState.masqueradeMaskTarget;
        // 询问结果：目标是否在舞池中（自动答复，和预言家金水/查杀一样）
        let askResult = askTarget != null
            ? (() => {
                const inPool = poolList.includes(askTarget);
                return `${askTarget}号 = <span style="color:${inPool ? '#e67e22' : '#27ae60'}; font-weight:bold;">${inPool ? '已进入舞池' : '未进入舞池'}</span>`;
            })()
            : '<span style="color:#7f8c8d; font-size:12px;">选定号码后自动显示是否进入舞池</span>';
        html += `
        <div class="action-group" style="border-left-color: ${armed ? '#c0392b' : '#95a5a6'}; background:${armed ? '#fff5f5' : '#f4f6f7'};">
            <span class="action-title">🎭 [${mSeat}号 假面] ${armed ? '🔪 已带刀' : '🌫️ 无刀（不入狼队）'} 面具:</span>
            <div style="margin-bottom:6px;">
                <span style="font-size:13px; font-weight:bold;">询问是否进入舞池:</span>
                <div id="tracker-masquerade-ask" class="num-pad"${padAttr(askTarget)} style="display:inline-block; margin-left:6px;">${createNumPad('masqueradeAsk', mSeat, mSeat, askTarget)}</div>
                <div id="masquerade-ask-result" style="font-size:13px; margin-top:4px;">${askResult}</div>
            </div>
            <div style="margin-bottom:4px;">
                <span style="font-size:13px; font-weight:bold;">发面具（可空过）:</span>
                <div id="tracker-masquerade-mask" class="num-pad"${padAttr(maskTarget)} style="display:inline-block; margin-left:6px;">${createNumPad('masqueradeMask', mSeat, null, maskTarget)}</div>
            </div>
            <small style="color:#7f8c8d; font-size:12px;">面具使目标在共舞中改变阵营；未参舞则无事发生。三普狼全出局后自动带刀。</small>
        </div>`;
    }

    // ================= 1.55 觉醒守卫：每天一次绝对守护（前置到狼刀之前） =================
    // 【夜/昼二选一】守护只有一次发动机会，夜晚框和白天框谁先记谁生效，
    // 另一边整盘锁住（含【空】），避免白天误点把夜里已经记好的守护目标改掉。
    if (gameState.awakenGuardSeat && !gameState.deadHistory.has(gameState.awakenGuardSeat)) {
        const agLockedByDay = !!gameState.awakenGuardUsed && gameState.awakenGuardPhase === 'day';
        const agState = !gameState.awakenGuardUsed ? ''
            : (gameState.awakenGuardPhase === 'night'
                ? `（已在夜晚发动：守护 ${gameState.awakenGuardTarget}号）`
                : `（今日已在白天发动，夜晚不可再用）`);
        html += `
        <div class="action-group" style="border-left-color: #2980b9; background:#f2f7fd;">
            <span class="action-title">🛡️ [${gameState.awakenGuardSeat}号 觉醒守卫] 觉醒守护（夜晚）${agState}:</span>
            <div id="tracker-awaken-guard" class="num-pad"${padAttr(gameState.awakenGuardPhase === 'night' ? gameState.awakenGuardTarget : null)}>${createNumPadSelected('awakenGuard', gameState.awakenGuardLastTarget, gameState.awakenGuardTarget, agLockedByDay, agLockedByDay)}</div>
        </div>`;
    }

    let aliveWolves = gameState.wolfSeats.filter(w => !gameState.deadHistory.has(w));
    let wolfLabel = aliveWolves.length > 0 ? `[${aliveWolves.join(', ')}号 狼队]` : "狼队";
    // 风声谍影：卡刀提示
    let knifeHint = '';
    if (isFengshengBoard()) {
        const aliveGargoyles = gameState.awakenGargoyleSeats.filter(s => !gameState.deadHistory.has(s));
        const convertedSeats = Object.keys(gameState.fengshengConverted || {}).map(Number);
        // 觉醒隐狼若同时被石像鬼转化，本质仍是同一人，必须去重，避免重复计数导致误判卡刀
        const loneWolves = Array.from(new Set([gameState.hiddenWolfSeat, ...convertedSeats]))
            .filter(s => s && !gameState.deadHistory.has(s))
            .sort((a, b) => a - b);
        if (aliveGargoyles.length === 0 && loneWolves.length > 1) {
            knifeHint = `<span style="color:#c0392b; font-weight:bold;">（卡刀：${loneWolves.join('、')}号 互不见面，无法出刀）</span>`;
        } else if (aliveGargoyles.length === 0 && loneWolves.length === 1) {
            knifeHint = `<span style="color:#e67e22; font-weight:bold;">（孤狼 ${loneWolves[0]}号 带刀）</span>`;
        }
    }
    if (isNightmareWolfBlocked()) {
        knifeHint += `<span style="color:#c0392b; font-weight:bold;">（😱 梦魇恐惧了狼人，今夜无法刀人）</span>`;
    }
    html += `
        <div class="action-group" style="border-left-color: #e74c3c;">
            <span class="action-title">🐺 <span id="wolf-label">${wolfLabel}</span> 刀人:${knifeHint}</span>
            <div id="tracker-wolf" class="num-pad"${padAttr(gameState.wolfTonight)}>${createNumPad('wolf', gameState.awakenBeautySeat, null, gameState.wolfTonight)}</div>
        </div>`;

    // ================= 1.61 觉醒狼王：紧随狼刀，亲传一次狼王爪 =================
    // 亲传全局只能用一次；当天可点【空】收回，过夜后锁定并隐藏面板
    if (gameState.awakenWolfKingSeat && !gameState.deadHistory.has(gameState.awakenWolfKingSeat)
        && !awakenWKGrantLocked()) {
        let mates = (gameState.wolfSeats || []).filter(s => s !== gameState.awakenWolfKingSeat && !gameState.deadHistory.has(s));
        let body = mates.length
            ? `<div id="tracker-awaken-wk" class="num-pad"${padAttr(gameState.awakenWolfKingGranted)}>${createSeatPadSelected('awakenWK', mates, gameState.awakenWolfKingGranted)}</div>`
            : `<div style="font-size:12px; color:#7f8c8d;">无可亲传的存活狼队友</div>`;
        html += `
        <div class="action-group" style="border-left-color: #c0392b; background:#fff5f5;">
            <span class="action-title">👑 [${gameState.awakenWolfKingSeat}号 觉醒狼王] 亲传狼王爪（余 ${gameState.awakenWolfKingClaws} 次）:</span>
            ${body}
        </div>`;
    }

    // ================= 1.62 觉醒狼美人：紧随狼刀，挽歌幻象魅惑（点【空】重置） =================
    // 三种状态：① 已用尽（有人替代出局过）→ 永久失效：整盘置灰（连【空】也点不了），标题写明；
    //          ② 隔一晚锁住（昨晚刚发动）→ 号码全灰，但【空】留着当反悔口子；
    //          ③ 正常 → 可点选 / 换人。
    if (gameState.awakenBeautySeat && !gameState.deadHistory.has(gameState.awakenBeautySeat)) {
        const abSeat = gameState.awakenBeautySeat;
        if (awakenBeautySpent()) {
            // 两种「用尽」要分开说：真的有人代她出局 vs 替代被觉醒守护抵消（谁都没出局）
            const abBlocked = gameState.awakenBeautyBlockedByGuard || gameState.awakenBeautyVoided;
            const abWhy = abBlocked
                ? `${gameState.awakenBeautyCharmed}号本应代其出局，但被觉醒守护抵消、未出局`
                : `${gameState.awakenBeautyCharmed}号已代其出局`;
            html += `
        <div class="action-group" style="border-left-color: #95a5a6; background:#f4f6f7;">
            <span class="action-title">🎭 [${abSeat}号 觉醒狼美人] 挽歌幻象已用尽（${abWhy}，不能再发动）:</span>
            <div id="tracker-awaken-beauty" class="num-pad">${createNumPadSelected('awakenBeauty', abSeat, gameState.awakenBeautyCharmed, true, true)}</div>
        </div>`;
        } else {
            const abLocked = awakenBeautyLockedTonight();
            html += `
        <div class="action-group" style="border-left-color: #8e44ad; background:#fdf5ff;">
            <span class="action-title">🎭 [${abSeat}号 觉醒狼美人] 挽歌幻象${abLocked ? '（昨晚已发动，今夜不可再发）' : ''}:</span>
            <div id="tracker-awaken-beauty" class="num-pad"${padAttr(abLocked ? null : gameState.awakenBeautyCharmed)}>${createNumPadSelected('awakenBeauty', abSeat, gameState.awakenBeautyCharmed, abLocked)}</div>
        </div>`;
        }
    }

    // ================= 1.63 狼美人：排在狼刀与预言家之间 =================
    // 不能自爆；每晚魅惑一人，出局则恋人跟随出局（不可连续两晚魅惑同一人）。
    if (gameState.beautySeat && !gameState.deadHistory.has(gameState.beautySeat)) {
        html += `
        <div class="action-group" style="border-left-color: #e84393; background:#fff5fa;">
            <span class="action-title">💃 [${gameState.beautySeat}号 狼美人] 魅惑:</span>
            <div id="tracker-beauty" class="num-pad"${padAttr(gameState.beautyTonight)}>${createNumPad('beauty', gameState.beautySeat, gameState.beautyLastCharmed, gameState.beautyTonight)}</div>
            <div id="beauty-result-box" style="margin-top:6px;">
                <span style="color:#7f8c8d; font-size:12px;">恋人出局时殉情，被决斗失效</span>
            </div>
        </div>`;
    }

    // ================= 1.65 转化者 =================
    // 转化者阵营已归狼，不再额外渲染说明框：
    // 其余狼出局前 → 照常使用原技能（原身份面板已正常渲染，无需说明）；
    // 其余狼出局后 → 并入狼队带刀（狼队框 label 已含转化者号码）。
    // 故这里不输出任何独立面板。

    // ================= 1.6 觉醒隐狼：模仿 + 自动带刀判定 =================
    if (gameState.hiddenWolfSeat && !gameState.deadHistory.has(gameState.hiddenWolfSeat)) {
        html += `
        <div class="action-group" style="border-left-color: ${gameState.hiddenWolfAwake ? '#c0392b' : '#95a5a6'}; background:${gameState.hiddenWolfAwake ? '#fff5f5' : '#f4f6f7'};">
            <div id="hidden-wolf-box">${buildHiddenWolfBody()}</div>
        </div>`;
    }

    if (gameState.seerSeat && !gameState.deadHistory.has(gameState.seerSeat)) {
        // 查验结论固化：优先显示本夜刚验的人（seerTonight），其次昨晚验的人（lastSeerChecked）。
        // 结论用固化值，不随后续转化实时变化（跨天也保持）。
        const showSeat = gameState.seerTonight != null ? gameState.seerTonight : gameState.lastSeerChecked;
        const frozenV = gameState.seerTonight != null
            ? gameState.seerTonightVerdict
            : (gameState.lastSeerCheckedVerdict || null);
        const seerResult = showSeat != null
            ? `昨夜查验: ${showSeat}号 = <span style="color:${(frozenV || seerVerdict(showSeat)) === '查杀' ? '#e74c3c' : '#27ae60'}; font-weight:bold;">${frozenV || seerVerdict(showSeat)}</span>`
            : '<span style="color:#7f8c8d; font-size:12px;">选定号码后自动判定金水 / 查杀</span>';
        html += `
        <div class="action-group" style="border-left-color: #3498db;">
            <span class="action-title">👁️ [${gameState.seerSeat}号 预言家] 查验:</span>
            <div id="tracker-seer" class="num-pad"${padAttr(gameState.seerTonight)}>${createNumPad('seer', null, gameState.lastSeerChecked, gameState.seerTonight)}</div>
            ${nightSkillDisabledBanner(gameState.seerSeat)}
            <div id="seer-result-box" style="margin-top:8px; font-size:14px;">${seerResult}</div>
            <input type="hidden" id="seer-result-val" value="${frozenV || ''}">
            <small style="color:#e74c3c; font-size:12px; display:${showSeat != null ? 'block' : 'none'}">* ${showSeat}号不可连验</small>
        </div>`;
    }

    // ================= 1.75 灯影预言家：查验结论与真实相反 =================
    if (gameState.lampSeat && !gameState.deadHistory.has(gameState.lampSeat)) {
        const lampVal = gameState.lampTonight != null ? (gameState.lampTonightVerdict || lampVerdict(gameState.lampTonight)) : '';
        const lampBoxHtml = gameState.lampTonight != null
            ? `${gameState.lampTonight}号 = ${lampVerdictLabel(gameState.lampTonight)}`
            : (gameState.lastLampChecked
                ? `昨夜查验: ${gameState.lastLampChecked}号 = ${lampVerdictLabel(gameState.lastLampChecked)}`
                : '<span style="color:#7f8c8d; font-size:12px;">选定号码后自动判定（验狼出金水，阵营算平民）</span>');
        html += `
        <div class="action-group" style="border-left-color: #f39c12; background:#fffaf0;">
            <span class="action-title">🏮 [${gameState.lampSeat}号 灯影预言家] 查验（结果相反）:</span>
            <div id="tracker-lamp" class="num-pad"${padAttr(gameState.lampTonight)}>${createNumPad('lamp', gameState.lampSeat, gameState.lastLampChecked, gameState.lampTonight)}</div>
            <div id="lamp-result-box" style="margin-top:8px; font-size:14px;">
                ${lampBoxHtml}
            </div>
            <input type="hidden" id="lamp-result-val" value="${lampVal}">
            <small style="color:#e74c3c; font-size:12px; display:${gameState.lastLampChecked ? 'block' : 'none'}">* ${gameState.lastLampChecked}号不可连验</small>
        </div>`;
    }

    // ================= 1.8 魔镜少女：查验真实底牌（风声谍影：排在女巫之前） =================
    if (gameState.mirrorSeat && !gameState.deadHistory.has(gameState.mirrorSeat)) {
        // 查验身份固化：优先显示本夜刚查（mirrorTonight），其次昨夜已查（lastMirrorChecked），均不随转化改写。
        const mirrorResult = gameState.mirrorTonight != null
            ? (() => {
                const mr = gameState.mirrorTonightRole || checkRoleOf(gameState.mirrorTonight);
                return `${gameState.mirrorTonight}号 = <b style="color:${isWolfRole(mr) ? '#e74c3c' : '#27ae60'};">${mr}</b>`;
            })()
            : (gameState.lastMirrorChecked
                ? `昨夜查验: ${gameState.lastMirrorChecked}号 = ${gameState.lastMirrorCheckedRole ? `<b style="color:${isWolfRole(gameState.lastMirrorCheckedRole) ? '#e74c3c' : '#27ae60'};">${gameState.lastMirrorCheckedRole}</b>` : trueRoleLabel(gameState.lastMirrorChecked)}`
                : '<span style="color:#7f8c8d; font-size:12px;">选定号码后自动显示其真实底牌</span>');
        html += `
        <div class="action-group" style="border-left-color: #1abc9c; background:#f2fffd;">
            <span class="action-title">🪞 [${gameState.mirrorSeat}号 魔镜少女] 查验具体身份:</span>
            <div id="tracker-mirror" class="num-pad"${padAttr(gameState.mirrorTonight)}>${createNumPad('mirror', gameState.mirrorSeat, gameState.lastMirrorChecked, gameState.mirrorTonight)}</div>
            <div id="mirror-result-box" style="margin-top:8px; font-size:14px;">
                ${mirrorResult}
            </div>
            <small style="color:#e74c3c; font-size:12px; display:${gameState.lastMirrorChecked ? 'block' : 'none'}">* ${gameState.lastMirrorChecked}号不可连查</small>
        </div>`;
    }

    if (gameState.witchSeat && !gameState.deadHistory.has(gameState.witchSeat)) {
        let healUI = gameState.witchHealUsed 
            ? `<button class="btn-num" disabled>解药已空</button>` 
            : `<button type="button" class="btn-num${gameState.witchHealActive ? ' selected' : ''}" id="btn-witch-heal" onclick="toggleWitchHeal(this)" ${gameState.witchHealActive ? 'data-val="用药"' : ''}>${gameState.witchHealActive ? '已用解药(点此取消)' : '用解药'}</button>`;
        let poisonUI = gameState.witchPoisonUsed 
            ? `<div class="num-pad"><button class="btn-num" disabled>毒药已空</button></div>` 
            : `<div id="tracker-poison" class="num-pad"${padAttr(gameState.poisonTonight)}>${createNumPad('poison', null, null, gameState.poisonTonight)}</div>`;
        
        html += `
        <div class="action-group" style="border-left-color: #9b59b6;">
            <span class="action-title">🧙‍♀️ [${gameState.witchSeat}号 女巫] 施法:</span>
            <div style="display:flex; gap: 15px; align-items: center;">
                <div id="tracker-witch-heal">${healUI}</div>
                <span style="color:#ccc;">|</span>
                <span>毒药:</span>
                ${poisonUI}
            </div>
            ${nightSkillDisabledBanner(gameState.witchSeat)}
            <div id="milk-warn" style="font-size:12px; margin-top:6px;"></div>
        </div>`;
    }

    // ================= 1.85 觉醒摄梦人：每晚必选梦语者 =================
    // 流程：选梦语者 → 结果显示「是否行动」（神职/狼=有行动，平民=无行动，类金水查杀）
    // → 第二夜起可选「梦语出局」。提示统一放最后一行。
    if (gameState.awakenDreamerSeat && !gameState.deadHistory.has(gameState.awakenDreamerSeat)) {
        const adSeat = gameState.awakenDreamerSeat;
        const canKill = gameState.day >= 2;   // 第二夜起才能梦语出局
        // 梦语者是否行动：阵营为神职或狼即为「有行动」，否则（平民）为「无行动」
        const dreamedActed = gameState.awakenDreamed != null && campOf(gameState.awakenDreamed) !== 'villager';
        const resultHtml = gameState.awakenDreamed != null
            ? `梦语者 ${gameState.awakenDreamed}号 = <span style="color:${dreamedActed ? '#e74c3c' : '#27ae60'}; font-weight:bold;">${dreamedActed ? '有行动' : '无行动'}</span>`
            : '<span style="color:#7f8c8d; font-size:12px;">选定号码后自动判定「是否行动」</span>';
        // 最后一行统一提示：不可连续两晚梦语 + 免疫说明
        const footHint = (gameState.awakenDreamedLast != null
            ? `* ${gameState.awakenDreamedLast}号不可连续两晚梦语`
            : '不可连续两晚梦语同一目标')
            + '｜梦语者免疫夜间伤害，且不知道自己正在梦语';
        html += `
        <div class="action-group" style="border-left-color: #6c5ce7; background:#f8f7ff;">
            <span class="action-title">🌙 [${adSeat}号 觉醒摄梦人] 选梦语者（每晚必选）:</span>
            <div id="tracker-awaken-dream" class="num-pad"${padAttr(gameState.awakenDreamed)}>${createNumPad('awakenDream', adSeat, gameState.awakenDreamedLast, gameState.awakenDreamed)}</div>
            <div id="awaken-dream-result" style="margin-top:8px; font-size:14px;">${resultHtml}</div>
            <div id="awaken-dream-kill" style="margin-top:8px; ${canKill ? '' : 'opacity:0.4; pointer-events:none;'}">
                <span style="font-size:13px;">${canKill ? '是否梦语出局：' : '（第二夜起可梦语出局）'}</span>
                <button type="button" class="btn-num${gameState.awakenDreamKill ? ' selected' : ''}" style="width:auto; padding:5px 12px;" onclick="toggleAwakenDreamKill()" ${canKill ? '' : 'disabled'}>${gameState.awakenDreamKill ? '已选·梦语出局' : '梦语出局'}</button>
            </div>
            <small style="color:#7f8c8d; font-size:12px;">${footHint}</small>
        </div>`;
    }

    // ================= 1.9 觉醒石像鬼：首夜选转化者（一次性，排在觉醒摄梦人之后） =================
    // 狼阵营、参与狼刀（始终在狼刀序列）。第一夜单独睁眼，选【狼队相邻】的一名好人玩家
    // 为转化者（当夜立即变狼阵营）。技能首夜一次；转化者一旦出局，此技能框整体取消。
    // 转化者是最后才知道自己是否被转化，故此框排在夜晚流程末尾（觉醒摄梦人之后）。
    // 【风声谍影特化】两个觉醒石像鬼，各转一次（目标必须不同），最多 2 个转化者。
    // 一排序号盘直接点两个目标（第1个给座位小的石像鬼，第2个给座位大的石像鬼）。
    if (isFengshengBoard()) {
        const picks = gameState.fengshengConvertPicks || [];
        const aliveGargoyles = gameState.awakenGargoyleSeats.filter(s => !gameState.deadHistory.has(s));
        if (aliveGargoyles.length > 0) {
            const sorted = aliveGargoyles.slice().sort((a, b) => a - b);
            const fsLocked = gameState.day > 1;
            const doneInfo = picks.map((p, i) => `${p}号→${sorted[i] != null ? sorted[i] + '号石像鬼' : ''}`).join('，');
            const hintTxt = picks.length > 0
                ? `已转化 ${doneInfo}${fsLocked ? '（已锁定）' : '（点已选取消，满 2 人再点新号自动替换）'}`
                : (fsLocked ? '首夜未转化，已锁定' : '点选 2 个目标（狼人相邻的好人）；点已选可取消，跨天锁定');
            html += `
            <div class="action-group" style="border-left-color: ${fsLocked ? '#95a5a6' : '#6c3483'}; background:${fsLocked ? '#f4f6f7' : '#faf5ff'};">
                <span class="action-title">🗿 觉醒石像鬼 · 选转化者（首夜，点两个）${fsLocked ? '（已锁定）' : ''}:</span>
                <div id="tracker-fengsheng-gargoyle" class="num-pad">${createFengshengGargoylePad(fsLocked)}</div>
                <small style="color:#7f8c8d; font-size:12px;">${hintTxt}</small>
            </div>`;
        }
    } else {
    const convertedOut = gameState.convertedSeat != null && gameState.deadHistory.has(gameState.convertedSeat);
    if (gameState.awakenGargoyleSeat && !gameState.deadHistory.has(gameState.awakenGargoyleSeat) && !convertedOut) {
        const agSeat = gameState.awakenGargoyleSeat;
        const converted = gameState.convertedSeat;
        const convertedDone = converted != null;
        // 首夜当天常驻选号盘可直换/点已选或【空】取消；跨天后整盘置灰锁死
        const agLocked = convertedDone && gameState.awakenGargoyleConvertedDay != null
            && gameState.day > gameState.awakenGargoyleConvertedDay;
        const candidates = convertedCandidates();
        const seatList = (convertedDone && !candidates.includes(converted))
            ? candidates.concat([converted]).sort((a, b) => a - b)
            : candidates;
        const hintTxt = convertedDone
            ? `转化者 ${converted}号 已归狼阵营（不与狼队见面，出局按「转化者」露底）`
            : `可选：狼队相邻的好人（${candidates.map(c => c + '号').join('、') || '无'}）`;
        html += `
        <div class="action-group" style="border-left-color: ${agLocked ? '#95a5a6' : '#6c3483'}; background:${agLocked ? '#f4f6f7' : '#faf5ff'};">
            <span class="action-title">🗿 [${agSeat}号 觉醒石像鬼] ${convertedDone ? `已转化 ${converted}号` : '选转化者（首夜）'}${agLocked ? '（已锁定）' : ''}:</span>
            <div id="tracker-awaken-gargoyle" class="num-pad"${padAttr(agLocked ? null : converted)}>${createSeatPadSelected('awakenGargoyle', seatList, converted, agLocked, agLocked)}</div>
            <small style="color:#7f8c8d; font-size:12px;">${hintTxt}</small>
        </div>`;
    }
    }

    // ================= 1.95 熊：天亮后咆哮（风声谍影，排在觉醒石像鬼之后） =================
    // 熊咆哮根据「夜晚倒牌」实时判定，直接显示在技能框里（不只是复盘）。
    // 隐狼模仿熊后成为第二只熊：双熊取或，任一只熊身边有狼即咆哮。
    // 用独立容器 bear-panel 承载，便于隐狼模仿熊后局部刷新（避免整页 renderTrackerUI 触发 recalc 递归）。
    // 格式一行：熊咆哮了！（存活熊：2,11 ｜ 其中2在咆哮） / 熊没有咆哮（存活熊：无）
    html += `<div id="bear-panel"></div>`;

    // ================= 1.9 猎魔人（第2夜起每晚狩猎1人；免疫女巫毒药） =================
    if (gameState.demonHunterSeat && !gameState.deadHistory.has(gameState.demonHunterSeat)) {
        const dhSeat = gameState.demonHunterSeat;
        const dhCanAct = gameState.day >= 2;
        const dhTarget = dhCanAct ? gameState.demonHunterTonight : null;
        const dhResHtml = !dhCanAct
            ? '<span style="color:#7f8c8d; font-size:12px;">首夜不可狩猎，第 2 夜起每晚可狩猎 1 人（免疫女巫毒药）</span>'
            : (dhTarget != null
                ? (campOf(dhTarget) === 'wolf'
                    ? `<span style="color:#27ae60; font-weight:bold;">🏹 狩猎 ${dhTarget}号（狼人）→ 次日 ${dhTarget}号出局</span>`
                    : `<span style="color:#c0392b; font-weight:bold;">🏹 狩猎 ${dhTarget}号（好人）→ 次日猎魔人 ${dhSeat}号反噬出局</span>`)
                : '<span style="color:#7f8c8d; font-size:12px;">狩猎狼人→对方出局；狩猎好人→自己出局；免疫女巫毒药</span>');
        html += `
        <div class="action-group" style="border-left-color: #2980b9; background:#f2f7fd;">
            <span class="action-title">🏹 [${dhSeat}号 猎魔人] 狩猎${dhCanAct ? '' : '（第2夜起开启）'}:</span>
            ${dhCanAct ? `<div id="tracker-demon-hunter" class="num-pad"${padAttr(dhTarget)}>${createNumPad('demonHunter', dhSeat, null, dhTarget)}</div>` : ''}
            ${nightSkillDisabledBanner(dhSeat)}
            <div id="demon-hunter-result-box" style="margin-top:6px; font-size:13px;">${dhResHtml}</div>
        </div>`;
    }

    // ================= 2. 夜晚死亡框 =================
    html += `
    <div class="action-group" style="border-left-color: #7f8c8d;">
        <span class="action-title">💀 夜晚死亡 / 倒牌 (多选):</span>
        <div id="tracker-night-death" class="num-pad">
            ${createDeathNumPad('night')}
        </div>
    </div>`;

    // ================= 2.1 白猫：出局翻牌免死（风声谍影，排在夜晚倒牌之后） =================
    // 白猫夜晚/白天出局时【立即】显示「翻牌免死」技能框；一旦正式退场（commitWhiteCatOut 入 deadHistory）
    // 技能框随即消失，不再有「第二天退场提示」。
    // 用固定容器 white-cat-panel 承载，便于局部刷新（避免整页重绘触发 recalc 递归）。
    html += `<div id="white-cat-panel"></div>`;
    // 隐狼模仿白猫：独立翻牌技能框（在真白猫技能框下方）
    html += `<div id="hw-white-cat-panel"></div>`;

    // ================= 3. 特殊技能 / 突发事件 =================
    html += `
    <div class="action-group" style="border-left-color: #1abc9c;">
        <div style="display:flex; justify-content:space-between; align-items:center;">
            <span class="action-title">✨ 特殊技能 / 突发事件</span>
            <button type="button" class="btn-mini-add" onclick="addCustomSkillRow()">+ 添加动作</button>
        </div>
        <div id="custom-skill-list"></div>
    </div>`;

    // ================= 4. 智能警长竞选 =================
    if (gameState.day === gameState.sheriffDay && !gameState.sheriff && !gameState.badgeLost) {
        html += `
        <div class="action-group" style="border-left-color: #f1c40f; background:#fffdf2;" id="tracker-sheriff-section">
            <span class="action-title">☀️ 第${gameState.day}天：警长竞选环节</span>
            <div>警上候选(自动继承):</div>
            <div id="sheriff-up-container" class="sheriff-grid" style="margin: 6px 0 10px 0;">
                ${createSheriffUpCheckboxes()}
            </div>
            <div>退水放弃(自动同步):</div>
            <div id="sheriff-down-container" class="sheriff-grid" style="margin-top: 6px;">
                <span style="font-size:12px; color:#7f8c8d;">请先勾选警上</span>
            </div>

            <div style="margin-top:15px; border-top:1px dashed #f1c40f; padding-top:10px;">
                <div style="display:flex; justify-content:space-between; align-items:center;">
                    <span style="font-weight:bold; font-size:14px; color:#d35400;">🗳️ 竞选投票:${isPostponedSheriffElection() ? ' <small style="color:#7f8c8d; font-size:12px;">（推迟竞选：退水后所有台下玩家投票）</small>' : ''}</span>
                    <button type="button" class="btn-mini-add" onclick="addSheriffVoteRow()">+ 记录得票</button>
                </div>
                <div id="vote-sheriff-list"></div>

                <div id="sheriff-pk-panel" class="pk-panel" style="display:none;">
                    <span class="action-title">⚔️ 警长竞选 · 平票PK轮</span>
                    <div class="pk-hint">PK台上: <span id="sheriff-pk-candidates-label">—</span>（警上未进PK自动退水，所有PK台下玩家投票，仅可投给PK台上的候选人）</div>
                    <div style="display:flex; justify-content:space-between; align-items:center;">
                        <span style="font-weight:bold; font-size:13px; color:#c0392b;">🗳️ PK投票:</span>
                        <button type="button" class="btn-mini-add" onclick="addSheriffPkVoteRow()">+ 记录PK得票</button>
                    </div>
                    <div id="sheriff-pk-list"></div>
                    <div id="sheriff-pk-status" class="pk-status"></div>
                </div>
                
                <div style="margin-top:10px; display:flex; align-items:center; gap:8px;">
                    <span style="font-weight:bold; font-size:13px;">🏅 结果:</span>
                    <select id="select-sheriff-winner" class="custom-select" onchange="handleSheriffResultChange(this.value)">
                        <option value="">-- 等待投票确定 --</option>
                    </select>
                </div>
            </div>
        </div>`;
    }

    // ================= 4.5 骑士：白天决斗 =================
    if (gameState.knightSeat && !gameState.deadHistory.has(gameState.knightSeat) && !gameState.knightDuelUsed) {
        const knightResVal = gameState.knightDuelWon === null ? '' : (gameState.knightDuelWon ? '成功' : '失败');
        html += `
        <div class="action-group" style="border-left-color: #2980b9; background:#f2f7fd; margin-top:15px;">
            <span class="action-title">⚔️ [${gameState.knightSeat}号 骑士] 白天决斗（发言阶段）:</span>
            <div id="tracker-knight" class="num-pad"${padAttr(gameState.knightDuelTarget)}>${createNumPad('knight', gameState.knightSeat, null, gameState.knightDuelTarget)}</div>
            <input type="hidden" id="knight-result-val" value="${knightResVal}">
            <div id="knight-notice" class="pk-status">${gameState.knightNoticeHtml || ''}</div>
            <small style="color:#7f8c8d; font-size:12px;">决斗狼→狼出局并跳过放逐；决斗好人→骑士出局，投票照常</small>
        </div>`;
    } else if (gameState.knightSeat && gameState.knightDuelUsed) {
        html += `
        <div class="action-group" style="border-left-color: #95a5a6; margin-top:15px; background:#f4f6f7;">
            <span class="action-title">⚔️ [${gameState.knightSeat}号 骑士] 决斗技能已使用</span>
        </div>`;
    }

    // ================= 4.55 觉醒骑士：独立决斗（好人则双方同时出局） =================
    if (gameState.awakenKnightSeat && !gameState.deadHistory.has(gameState.awakenKnightSeat)) {
        // 决斗盘常驻：白天技能盘会把昨夜出局的人一并置灰，和放逐框保持一致
        let body = `<div id="tracker-awaken-knight" class="num-pad">${awakenKnightPadHtml()}</div>`
            + (gameState.awakenKnightStopped
                ? `<div style="font-size:12px; color:#c0392b; margin-top:4px;">已决斗好人，自己也出局；点【空】可撤销重来</div>`
                : '');
        html += `
        <div class="action-group" style="border-left-color: #2980b9; background:#f2f7fd; margin-top:15px;">
            <span class="action-title">⚔️ [${gameState.awakenKnightSeat}号 觉醒骑士] 白天决斗:</span>
            ${body}
            <div id="awaken-knight-notice" class="pk-status">${gameState.awakenKnightNotice || ''}</div>
        </div>`;
    }

    // ================= 4.56 白狼王：白天自爆带走一名玩家（点【空】取消，与白天出局联动） =================
    if (gameState.whiteWolfSeat && !gameState.deadHistory.has(gameState.whiteWolfSeat)) {
        html += `
        <div class="action-group" style="border-left-color: #e74c3c; background:#fff5f5; margin-top:15px;">
            <div id="white-wolf-box">${whiteWolfBody()}</div>
        </div>`;
    }

    // ================= 4.565 血月使徒：白天自爆封印今晚好人技能 =================
    if (gameState.bloodMoonSeat && !gameState.deadHistory.has(gameState.bloodMoonSeat)) {
        html += `
        <div class="action-group" style="border-left-color: #8e44ad; background:#fbf5ff; margin-top:15px;">
            <div id="blood-moon-box">${bloodMoonBody()}</div>
        </div>`;
    }

    // ================= 4.57 觉醒守护（白天放逐阶段；与夜晚框共用一次发动机会） =================
    if (gameState.awakenGuardSeat && !gameState.deadHistory.has(gameState.awakenGuardSeat)) {
        const agLockedByNight = !!gameState.awakenGuardUsed && gameState.awakenGuardPhase === 'night';
        const agState = !gameState.awakenGuardUsed ? ''
            : (gameState.awakenGuardPhase === 'day'
                ? `（已在白天发动：守护 ${gameState.awakenGuardTarget}号）`
                : `（今日已在夜晚发动，白天不可再用）`);
        html += `
        <div class="action-group" style="border-left-color: #2980b9; background:#f2f7fd; margin-top:15px;">
            <span class="action-title">🛡️ [${gameState.awakenGuardSeat}号 觉醒守卫] 觉醒守护（白天）${agState}:</span>
            <div id="tracker-awaken-guard-day" class="num-pad"${padAttr(gameState.awakenGuardPhase === 'day' ? gameState.awakenGuardTarget : null)}>${awakenGuardDayPadHtml()}</div>
        </div>`;
    }

    // ================= 4.6 翻牌开枪：猎人 / 狼王 / 隐狼·猎人 =================
    html += `<div id="shoot-panels-box"></div>`;

    // ================= 5. 警徽归属 =================
    html += `<div id="badge-flow-box"></div>`;

    // ================= 6. 白天放逐投票 =================
    html += `
    <div class="action-group" style="border-left-color: #34495e; margin-top: 15px;">
        <div style="display:flex; justify-content:space-between; align-items:center;">
            <span class="action-title">🗳️ 第 ${gameState.day} 天：白天放逐投票</span>
            <button type="button" class="btn-mini-add" onclick="addExileVoteRow()">+ 记录得票</button>
        </div>
        <div id="vote-exile-list"></div>

        <div id="exile-pk-panel" class="pk-panel" style="display:none;">
            <span class="action-title">⚔️ 放逐投票 · 平票PK轮</span>
            <div class="pk-hint">PK台上: <span id="exile-pk-candidates-label">—</span>（平票者不参与投票，其余存活玩家可投）</div>
            <div style="display:flex; justify-content:space-between; align-items:center;">
                <span style="font-weight:bold; font-size:13px; color:#c0392b;">🗳️ PK投票:</span>
                <button type="button" class="btn-mini-add" onclick="addExilePkVoteRow()">+ 记录PK得票</button>
            </div>
            <div id="exile-pk-list"></div>
            <div id="exile-pk-status" class="pk-status"></div>
        </div>
    </div>`;

    // ================= 6.5 河豚：放逐后翻牌带走投票者（风声谍影） =================
    // 用固定容器 pufferfish-panel 承载，便于投票变化时局部刷新
    html += `<div id="pufferfish-panel"></div>`;
    // 隐狼模仿河豚：独立翻牌技能框（在真河豚技能框下方）
    html += `<div id="hw-pufferfish-panel"></div>`;

    document.getElementById('tracker-night').innerHTML = html;
    document.getElementById('tracker-day-death').innerHTML = createDeathNumPad('day');
    restoreInputRegions(_regionSnap); // 还原投票行 / 自定义技能行 / 警上退水勾选
    updateDaytimeLinks();       // 重画后重新置灰「昨夜已出局」的白天选项

    updateBadgeBox();
    updateLuckySlot();
    recalcAutoNightDeaths();
    updateDreamHint();
    updateHwDreamHint();      // 隐狼模仿摄梦人的梦游者提示
    renderGameStatus();
    refreshShootPanels();
    refreshFoolPanel();
    refreshBearPanel();       // 熊咆哮判定框（局部刷新，随隐狼模仿熊/出局实时更新）
    refreshWhiteCatPanel();   // 白猫翻牌免死框（局部刷新，随 pending 状态显隐）
    refreshHwWhiteCatPanel(); // 隐狼模仿白猫的翻牌免死框
    refreshPufferfishPanel();   // 河豚翻牌面板（局部刷新）
    refreshHwPufferfishPanel(); // 隐狼模仿河豚的翻牌面板
    refreshSelfVoteRestriction();   // 放逐投票不能投自己（还原投票行后补回禁用）

    // 【关键】：如果是第二天且继承了候选人，自动触发一次勾选事件，让退水框和投票下拉框完美呈现！
    if (document.getElementById('sheriff-up-container')) {
        onSheriffUpChange();
    }
}

function createNumPad(groupName, disabledNum = null, disabledNum2 = null, selected = null) {
    let html = "";
    for (let i = 1; i <= gameState.players; i++) {
        let dis = (i === disabledNum || i === disabledNum2 || gameState.deadHistory.has(i) || isUntargetable(i)) ? "disabled" : "";
        let sel = (selected !== null && i === selected) ? " selected" : "";
        html += `<button class="btn-num${sel}" ${dis} onclick="selectBtn(this, '${groupName}', ${i})">${i}</button>`;
    }
    let emptySel = (selected === '无') ? " selected" : "";
    html += `<button class="btn-num btn-num-empty${emptySel}" onclick="selectBtn(this, '${groupName}', '无')">空</button>`;
    return html;
}

// 号码盘：可排除任意多个座位（觉醒骑士不能决斗自己，也不能重复决斗同一人）
function createNumPadExclude(groupName, exclude) {
    let ex = exclude || [];
    let html = "";
    for (let i = 1; i <= gameState.players; i++) {
        let dis = (ex.includes(i) || gameState.deadHistory.has(i) || isUntargetable(i)) ? "disabled" : "";
        html += `<button class="btn-num" ${dis} onclick="selectBtn(this, '${groupName}', ${i})">${i}</button>`;
    }
    html += `<button class="btn-num btn-num-empty" onclick="selectBtn(this, '${groupName}', '无')">空</button>`;
    return html;
}

// 带预选中的号码盘（重绘后要能还原法官已选的爪击目标）
function createNumPadSelected(groupName, disabledNum, selected, lockNumbers, lockEmpty) {
    let html = "";
    for (let i = 1; i <= gameState.players; i++) {
        let dis = (lockNumbers || i === disabledNum || gameState.deadHistory.has(i) || isUntargetable(i)) ? "disabled" : "";
        let sel = (i === selected) ? " selected" : "";
        html += `<button class="btn-num${sel}" ${dis} onclick="selectBtn(this, '${groupName}', ${i})">${i}</button>`;
    }
    html += `<button class="btn-num btn-num-empty" ${lockEmpty ? 'disabled' : ''} onclick="selectBtn(this, '${groupName}', '无')">空</button>`;
    return html;
}

// 挽歌幻象是否已经用掉（一生只生效一次）：
//   · 真的有人代她出局过（saved）
//   · 或者替代的落点被【觉醒守护】抵消掉了（voided）—— 没人出局，但幻象也就此耗尽
function awakenBeautySpent() {
    return !!(gameState.awakenBeautySaved || gameState.awakenBeautyVoided);
}

// 挽歌幻象「隔一晚才能发动一次」：昨晚刚发动过 → 今夜锁住（号码盘整盘灰），隔一天自动恢复
function awakenBeautyLockedTonight() {
    if (awakenBeautySpent()) return false;                      // 已用尽走专门分支，不在这里判
    if (gameState.awakenBeautyLastDay == null) return false;
    return gameState.day - gameState.awakenBeautyLastDay === 1;
}

// 只列出指定座位的号码盘（用于「亲传狼王爪」这类限定范围的选择）
function createSeatPad(groupName, seats) {
    let html = seats.map(s => `<button class="btn-num" onclick="selectBtn(this, '${groupName}', ${s})">${s}</button>`).join('');
    html += `<button class="btn-num btn-num-empty" onclick="selectBtn(this, '${groupName}', '无')">空</button>`;
    return html;
}

// 限定座位 + 预选中（支持跨天整盘置灰锁死）
function createSeatPadSelected(groupName, seats, selected, lockNumbers, lockEmpty) {
    let html = seats.map(s =>
        `<button class="btn-num${s === selected ? ' selected' : ''}" ${lockNumbers ? 'disabled' : ''} onclick="selectBtn(this, '${groupName}', ${s})">${s}</button>`
    ).join('');
    html += `<button class="btn-num btn-num-empty" ${lockEmpty ? 'disabled' : ''} onclick="selectBtn(this, '${groupName}', '无')">空</button>`;
    return html;
}

// 白天技能盘：历史出局 + 昨夜出局 + 指定座位 一律置灰，和放逐框保持一致
// lockNumbers / lockEmpty：整盘锁死（觉醒守护已在另一个阶段发动时，本阶段不可再改）
function createNumPadDay(groupName, exclude = [], selected = null, lockNumbers, lockEmpty) {
    let ex = exclude || [];
    let html = "";
    for (let i = 1; i <= gameState.players; i++) {
        let dis = (lockNumbers || ex.includes(i) || gameState.deadHistory.has(i)
            || isUntargetable(i)
            || (gameState.tonightDeaths && gameState.tonightDeaths.has(i))) ? "disabled" : "";
        let sel = (i === selected) ? " selected" : "";
        html += `<button class="btn-num${sel}" ${dis} onclick="selectBtn(this, '${groupName}', ${i})">${i}</button>`;
    }
    html += `<button class="btn-num btn-num-empty" ${lockEmpty ? 'disabled' : ''} onclick="selectBtn(this, '${groupName}', '无')">空</button>`;
    return html;
}

// 觉醒狼王的亲传是否已跨天锁定（锁定后面板隐藏，不能再改）
function awakenWKGrantLocked() {
    return !!gameState.awakenWolfKingGranted
        && gameState.awakenWolfKingGrantDay != null
        && gameState.day > gameState.awakenWolfKingGrantDay;
}

function selectBtn(btn, groupName, val) {
    let parent = btn.parentElement;
    // 统一单选号码盘交互：再次点击当前已选中的号码 = 直接取消选择（等同于点【空】）
    if (val !== '无' && btn.classList.contains('selected') && btn.textContent === String(val)) {
        val = '无';
        Array.from(parent.getElementsByClassName('btn-num')).forEach(b => b.classList.remove('selected'));
    } else {
        Array.from(parent.getElementsByClassName('btn-num')).forEach(b => b.classList.remove('selected'));
        btn.classList.add('selected');
    }
    parent.setAttribute('data-val', val);

    // 同步本夜基础技能状态进 gameState（单一数据源）
    if (groupName === 'wolf') gameState.wolfTonight = val;
    if (groupName === 'guard') gameState.guardTonight = val;
    if (groupName === 'poison') gameState.poisonTonight = toSeatNum(val);
    if (groupName === 'dreamer') gameState.dreamTonight = toSeatNum(val);
    if (groupName === 'hwKnife') gameState.hwKnifeTonight = toSeatNum(val);
    if (groupName === 'hwPoison') gameState.hwPoisonTonight = toSeatNum(val);
    if (groupName === 'hwGuard') gameState.hwGuardTonight = toSeatNum(val);

    // 女巫每晚只能一瓶药：选定毒药（非【空】）就自动取消解药（含 gameState.witchHealActive）
    if (groupName === 'poison' && val !== '无') {
        gameState.witchHealActive = false;
        let hb = document.getElementById('btn-witch-heal');
        if (hb && hb.getAttribute('data-val') === '用药') {
            hb.classList.remove('selected');
            hb.textContent = '用解药';
            hb.removeAttribute('data-val');
        }
    }

    // 预言家：选定号码后自动判定金水 / 查杀（结论当场固化，不随后续转化改变）
    if (groupName === 'seer') {
        let seerBox = document.getElementById('seer-result-box');
        let valEl = document.getElementById('seer-result-val');
        if (val === '无') {
            gameState.seerTonight = null;
            gameState.seerTonightVerdict = null;
            if (valEl) valEl.value = '';
            if (seerBox) seerBox.innerHTML = '<span style="color:#7f8c8d; font-size:12px;">选定号码后自动判定金水 / 查杀</span>';
        } else {
            let t = parseInt(val);
            let v = seerVerdict(t);
            gameState.seerTonight = t;
            gameState.seerTonightVerdict = v;
            if (valEl) valEl.value = v;
            if (seerBox) seerBox.innerHTML = `${val}号 = ${verdictLabel(t)}`;
        }
    }

    if (groupName === 'lucky') {
        gameState.luckyTargetTonight = toSeatNum(val);
        let luckyGood = document.getElementById('lucky-result-box');
        let valEl = document.getElementById('lucky-result-val');
        if (val === '无') {
            gameState.luckyTonightVerdict = null;
            if (valEl) valEl.value = '';
            if (luckyGood) luckyGood.innerHTML = '<span style="color:#7f8c8d; font-size:12px;">选定号码后自动判定金水 / 查杀</span>';
        } else if (gameState.luckySkill === '查验') {
            let t = parseInt(val);
            let v = seerVerdict(t);
            gameState.luckyTonightVerdict = v;
            if (valEl) valEl.value = v;
            if (luckyGood) luckyGood.innerHTML = `${val}号 = ${verdictLabel(t)}`;
        }
    }

    // 骑士决斗：按对方真实阵营自动判定胜负，无需手点
    if (groupName === 'knight') {
        clearAutoExileResult();
        if (val === '无') {
            gameState.knightDuelTarget = null;
            gameState.knightDuelWon = null;
            let valEl = document.getElementById('knight-result-val');
            if (valEl) valEl.value = '';
            updateKnightNotice('');
        } else {
            resolveKnightDuel(parseInt(val));
        }
    }

    // ===== 石像鬼：侦查具体身份 =====
    if (groupName === 'gargoyle') {
        let gargBox = document.getElementById('gargoyle-result-box');
        if (val === '无') {
            gameState.gargoyleScouted = null;
            if (gargBox) gargBox.innerHTML = '<span style="color:#7f8c8d; font-size:12px;">选定号码后自动显示其真实身份</span>';
        } else {
            gameState.gargoyleScouted = parseInt(val);
            if (gargBox) gargBox.innerHTML = `侦查: ${val}号 = ${autoRoleLabel(parseInt(val))}`;
        }
    }

    // ===== 狼美人：选定今夜恋人（出局时殉情，由 recalc 统一结算） =====
    if (groupName === 'beauty') {
        gameState.beautyTonight = toSeatNum(val);
        gameState.beautyCharmed = toSeatNum(val);
        // 战报只报「发动魅惑」的那一晚：没重新魅惑就不该每天重复出现
        gameState.beautyCharmDay = (val === '无') ? null : gameState.day;
        recalcAutoNightDeaths();
    }

    // ===== 觉醒狼美人：挽歌幻象（点其它号码直接换魅惑对象；点【空】重置） =====
    if (groupName === 'awakenBeauty') {
        // 【永久失效】幻象已经用掉（有人替她出局过 / 替代被觉醒守护抵消过）→ 点号码 / 点【空】都不再改变状态
        if (awakenBeautySpent()) {
            renderTrackerUI();
            return;
        }
        if (val === '无') {
            // 重置幻象：把当前还挂着的「替代」一并撤回（白天 / 夜间都算，当天尚未过夜的）
            withdrawAwakenBeautyReplacement();
            gameState.awakenBeautyCharmed = null;
            gameState.awakenBeautyIllusionUsed = false;
            gameState.awakenBeautyLastDay = null;
            gameState.awakenBeautyVoided = false;
        } else if (awakenBeautyLockedTonight()) {
            // 昨晚刚发动过，今夜不可再发（隔一晚）——盘上号码已置灰，这里只是兜底
        } else {
            // 尚未"用尽"前，点任意其它号码即直接换人，不需要先点【空】再重选
            let target = parseInt(val);
            if (gameState.awakenBeautyCharmed !== target) {
                let box = awakenBeautyReplacementBox();   // 换人前先看替代此刻生效在哪个框
                withdrawAwakenBeautyReplacement();        // 先把旧恋人身上的替代痕迹撤回
                gameState.awakenBeautyCharmed = target;
                gameState.awakenBeautyIllusionUsed = true;
                gameState.awakenBeautyLastDay = gameState.day;
                gameState.awakenBeautyVoided = false;     // 换了人，上一次"被盾抵消"记录作废
                // 替代原本已生效：把这次替代顺手转到新魅惑对象身上，不丢"她已被替代过"这个事实
                if (box === 'night') {
                    let nb = document.getElementById('btn-death-night-' + target);
                    if (nb && !nb.disabled) nb.classList.add('selected');
                    gameState.tonightDeaths.add(target);
                    if (!gameState.nightCause) gameState.nightCause = {};
                    gameState.nightCause[target] = 'replace';
                } else if (box === 'day') {
                    markDayDeath(target, 'replace');
                }
            }
        }
        renderTrackerUI();
    }

    // ===== 觉醒狼王：亲传一次狼王爪给存活狼队友（点他号直换 / 点已选或【空】收回） =====
    if (groupName === 'awakenWK') {
        if (val === '无') {
            if (gameState.awakenWolfKingGranted) {
                if (awakenWKGrantLocked()) { renderTrackerUI(); return; }  // 已跨天锁定，不能再收回
                gameState.awakenWolfKingGranted = null;
                gameState.awakenWolfKingGrantDay = null;
                gameState.awakenWolfKingClaws += 1;   // 把亲传出去的那次爪收回来
            }
        } else if (!awakenWKGrantLocked() && (gameState.awakenWolfKingClaws > 1 || gameState.awakenWolfKingGranted != null)) {
            if (gameState.awakenWolfKingGranted !== parseInt(val)) {
                if (gameState.awakenWolfKingGranted) gameState.awakenWolfKingClaws += 1;  // 换人：先收回
                gameState.awakenWolfKingGranted = parseInt(val);
                gameState.awakenWolfKingClaws -= 1;
            }
            gameState.awakenWolfKingGrantDay = gameState.day;   // 记下发动的这一天
        }
        renderTrackerUI();
    }

    // ===== 觉醒守卫：每天一次绝对守护（夜/昼二选一；不可连续两天守护同一人；点【空】重置） =====
    if (groupName === 'awakenGuard' || groupName === 'awakenGuardDay') {
        const thisPhase = (groupName === 'awakenGuard') ? 'night' : 'day';
        // 【互斥】本次守护已经在另一个阶段发动过 -> 当前阶段的框整盘锁住，这里兜底拒绝（含【空】）
        if (gameState.awakenGuardUsed && gameState.awakenGuardPhase
            && gameState.awakenGuardPhase !== thisPhase) {
            renderTrackerUI();
            return;
        }
        if (val === '无') {
            gameState.awakenGuardUsed = false;
            gameState.awakenGuardTarget = null;
            gameState.awakenGuardPhase = null;
        } else if (parseInt(val) !== gameState.awakenGuardLastTarget) {
            gameState.awakenGuardTarget = parseInt(val);
            gameState.awakenGuardUsed = true;
            gameState.awakenGuardPhase = thisPhase;
        }
        renderTrackerUI();
        recalcAutoNightDeaths();
    }

    // ===== 白狼王：白天自爆带走一名玩家（点【空】取消，与白天出局联动） =====
    if (groupName === 'whiteWolf') {
        if (val === '无') undoWhiteWolfBlast();
        else resolveWhiteWolfBlast(parseInt(val));
    }

    // ===== 觉醒骑士：独立决斗（每名玩家只能被决斗一次；点【空】取消本次决斗） =====
    if (groupName === 'awakenKnight') {
        if (val === '无') cancelAwakenKnightDuel();
        else resolveAwakenKnightDuel(parseInt(val));
    }

    // 灯影预言家：选定号码后自动出（与真实相反的）结论
    if (groupName === 'lamp') {
        let lampBox = document.getElementById('lamp-result-box');
        let valEl = document.getElementById('lamp-result-val');
        if (val === '无') {
            gameState.lampTonight = null;
            gameState.lampTonightVerdict = null;
            if (valEl) valEl.value = '';
            if (lampBox) lampBox.innerHTML = '<span style="color:#7f8c8d; font-size:12px;">选定号码后自动判定（验狼出金水，阵营算平民）</span>';
        } else {
            let t = parseInt(val);
            let lv = lampVerdict(t);
            gameState.lampTonight = t;
            gameState.lampTonightVerdict = lv;
            if (valEl) valEl.value = lv;
            if (lampBox) lampBox.innerHTML = `${val}号 = ${lampVerdictLabel(t)}`;
        }
    }

    // 商人选定目标 -> 立即生成幸运儿记录（礼物当天内可反悔重选，换天才锁死）
    // （礼物若给了狼人，updateLuckySlot 不会生成幸运儿面板：
    //   狼人用不了礼物、也不会知道自己被赐予过，商人当夜直接被弹死）
    if (groupName === 'merchant') {
        if (gameState.merchantGiftUsed) { renderTrackerUI(); return; }   // 已换天锁死：点号码 / 点【空】都不再变
        if (val === '无') {
            gameState.merchantTargetTonight = null;
            gameState.luckySeat = null;
            gameState.luckySkill = null;
            gameState.luckyTargetTonight = null;
            gameState.luckyTonightVerdict = null;
        } else {
            const t = parseInt(val);
            gameState.merchantTargetTonight = t;
            gameState.luckySeat = t;
            if (gameState.merchantPendingGift) {
                gameState.luckySkill = gameState.merchantPendingGift;
                gameState.luckyUsed = false;
            }
            gameState.luckyTargetTonight = null;
            gameState.luckyTonightVerdict = null;
        }
        updateLuckySlot();
        recalcAutoNightDeaths();
    }

    // ===== 觉醒石像鬼：选转化者（第一夜常驻选号盘：点他号直换 / 点已选或【空】取消，跨天锁死） =====
    if (groupName === 'awakenGargoyle') {
        const agLocked = gameState.convertedSeat != null
            && gameState.awakenGargoyleConvertedDay != null
            && gameState.day > gameState.awakenGargoyleConvertedDay;
        if (agLocked) { renderTrackerUI(); return; }   // 已跨天固化锁死
        if (val === '无') {
            gameState.convertedSeat = null;
            gameState.convertedOriginalRole = null;
            gameState.convertedArmed = false;
            gameState.awakenGargoyleConvertedDay = null;
        } else {
            const target = parseInt(val);
            gameState.convertedSeat = target;
            gameState.convertedOriginalRole = roleTextOf(target);
            gameState.awakenGargoyleConvertedDay = gameState.day;   // 记录转化当天，战报只报一次
        }
        syncConvertedArmed();
        renderTrackerUI();
    }

    // ===== 风声谍影：觉醒石像鬼各转一个转化者（fsGargoyle+座位号） =====
    let fsGargMatch = /^fsGargoyle(\d+)$/.exec(groupName);
    if (fsGargMatch) {
        const agSeat = parseInt(fsGargMatch[1]);
        if (val !== '无') {
            const target = parseInt(val);
            gameState.fengshengConverted[target] = roleTextOf(target);
            gameState.fengshengConvertedBy[agSeat] = target;
        }
        renderTrackerUI();
        syncFengshengConverted();
        syncFengshengKnife();
    }

    // ===== 风声谍影：孤独少女首夜选暗恋对象 =====
    if (groupName === 'lonelyGirl') {
        if (gameState.lonelyGirlCrush != null && gameState.day !== 1) {
            renderTrackerUI();
            return;
        }
        if (val === '无') {
            gameState.lonelyGirlCrush = null;
            gameState.lonelyGirlCrushDay = null;
        } else {
            const target = parseInt(val);
            if (target === gameState.lonelyGirlSeat) { renderTrackerUI(); return; }   // 不可暗恋自己
            gameState.lonelyGirlCrush = target;
            gameState.lonelyGirlCrushDay = gameState.day;
        }
        renderTrackerUI();
        recalcAutoNightDeaths();
        renderGameStatus();
        return;
    }

    // ===== 觉醒摄梦人：选梦语者（每晚必选，两晚不连梦） =====
    if (groupName === 'awakenDream') {
        if (val === '无') {
            gameState.awakenDreamed = null;
        } else {
            gameState.awakenDreamed = parseInt(val);
        }
        // 局部刷新「是否行动」结果框（类金水查杀）
        let adrBox = document.getElementById('awaken-dream-result');
        if (adrBox) {
            if (gameState.awakenDreamed == null) {
                adrBox.innerHTML = '<span style="color:#7f8c8d; font-size:12px;">选定号码后自动判定「是否行动」</span>';
            } else {
                const acted = campOf(gameState.awakenDreamed) !== 'villager';
                adrBox.innerHTML = `梦语者 ${gameState.awakenDreamed}号 = <span style="color:${acted ? '#e74c3c' : '#27ae60'}; font-weight:bold;">${acted ? '有行动' : '无行动'}</span>`;
            }
        }
        recalcAutoNightDeaths();
    }

    if (groupName === 'nightmare') {
        gameState.nightmareTonight = toSeatNum(val);
        renderTrackerUI();
        return;
    }
    if (groupName === 'demonHunter') {
        gameState.demonHunterTonight = toSeatNum(val);
        let box = document.getElementById('demon-hunter-result-box');
        if (box) {
            const t = gameState.demonHunterTonight;
            if (t == null) {
                box.innerHTML = '<span style="color:#7f8c8d; font-size:12px;">狩猎狼人→对方出局；狩猎好人→自己出局；免疫女巫毒药</span>';
            } else if (campOf(t) === 'wolf') {
                box.innerHTML = `<span style="color:#27ae60; font-weight:bold;">🏹 狩猎 ${t}号（狼人）→ 次日 ${t}号出局</span>`;
            } else {
                box.innerHTML = `<span style="color:#c0392b; font-weight:bold;">🏹 狩猎 ${t}号（好人）→ 次日猎魔人 ${gameState.demonHunterSeat}号反噬出局</span>`;
            }
        }
        recalcAutoNightDeaths();
        return;
    }

    // 狼刀 / 守卫 / 毒药 / 摄梦人 / 隐狼刀毒 / 幸运儿礼物 任一变化 -> 重算本夜倒牌名单
    // 查验类（预言家 / 灯影 / 魔镜）也要重算：验到恶灵骑士会立刻反弹倒牌
    if (['wolf', 'guard', 'poison', 'dreamer', 'hwKnife', 'hwPoison', 'lucky',
        'seer', 'lamp', 'mirror', 'hwGuard', 'hwSeer', 'awakenDream', 'demonHunter'].includes(groupName)) {
        recalcAutoNightDeaths();
    }

    // ===== 舞者：多选号码盘（toggleDancerSeat 直接处理，不走这里） =====
    // 假面：询问目标（选中后自动答复是否进舞池，和预言家金水/查杀一样）

    // ===== 假面：询问目标（自动答复，无需手动点查看） =====
    if (groupName === 'masqueradeAsk') {
        gameState.masqueradeAskTarget = (val === '无') ? null : parseInt(val);
        gameState.masqueradeAskShown = true;
        // 局部刷新答复结果框
        let askBox = document.getElementById('masquerade-ask-result');
        if (askBox) {
            if (val === '无') {
                askBox.innerHTML = '<span style="color:#7f8c8d; font-size:12px;">选定号码后自动显示是否进入舞池</span>';
            } else {
                const t = parseInt(val);
                const inPool = (gameState.dancerDanceSeats || []).includes(t);
                askBox.innerHTML = `${t}号 = <span style="color:${inPool ? '#e67e22' : '#27ae60'}; font-weight:bold;">${inPool ? '已进入舞池' : '未进入舞池'}</span>`;
            }
        }
        return;
    }

    // ===== 假面：面具目标（可空过） =====
    if (groupName === 'masqueradeMask') {
        gameState.masqueradeMaskTarget = (val === '无') ? null : parseInt(val);
        // 面具改变阵营 -> 舞者三人判定可能变化，需重算
        recalcAutoNightDeaths();
        renderTrackerUI();
        return;
    }

    // 摄梦人：选定梦游者后刷新提示（连续两晚 / 免疫）
    if (groupName === 'dreamer') updateDreamHint();

    // 翻牌开枪：猎人 / 狼王 选定枪击目标
    let shotMatch = /^shot(\d+)$/.exec(groupName);
    if (shotMatch) resolveShot(parseInt(shotMatch[1]), val);

    // 觉醒狼王：多次爪击目标
    let wkShotMatch = /^awakenWKShot(\d+)$/.exec(groupName);
    if (wkShotMatch) resolveAwakenWKShot(parseInt(wkShotMatch[1]), val);

    // 隐狼·猎人枪击沿用旧逻辑，但同样要标记死因
    if (groupName === 'hwHunter') {
        let hw = gameState.hiddenWolfSeat;
        let prev = gameState.shotTarget['hw'];
        if (prev) delete gameState.dayCause[prev];
        if (val === '无') delete gameState.shotTarget['hw'];
        else {
            gameState.shotTarget['hw'] = parseInt(val);
            gameState.dayCause[parseInt(val)] = 'gun';
            applyExileResult(parseInt(val));
        }
        renderGameStatus();
    }

    // 魔镜少女：选定号码后自动标注其真实身份（当场固化进 mirrorTonight，跨天转入 lastMirrorChecked）
    if (groupName === 'mirror') {
        if (val === '无') {
            gameState.mirrorTonight = null;
            gameState.mirrorTonightRole = null;
        } else {
            const t = parseInt(val);
            gameState.mirrorTonight = t;
            gameState.mirrorTonightRole = checkRoleOf(t);
        }
        showAutoResult('mirror-result-box', val);
    }

    // 觉醒隐狼 · 模仿：选定目标后立刻获得其身份
    if (groupName === 'mimic') {
        if (val === '无') cancelMimic();
        else applyMimic(parseInt(val));
    }

    // 觉醒隐狼 · 模仿魔镜少女后的查验：同样自动标注并固化进 hwMirrorTonight
    if (groupName === 'hwMirror') {
        if (val === '无') {
            gameState.hwMirrorTonight = null;
            gameState.hwMirrorTonightRole = null;
        } else {
            const t = parseInt(val);
            gameState.hwMirrorTonight = t;
            gameState.hwMirrorTonightRole = checkRoleOf(t);
        }
        showAutoResult('hw-mirror-result', val);
    }

    // 觉醒隐狼 · 模仿预言家后的查验：自动判定金水/查杀（当场固化）
    if (groupName === 'hwSeer') {
        let box = document.getElementById('hw-seer-result');
        if (val === '无') {
            gameState.hiddenWolfSeerTonight = null;
            gameState.hiddenWolfSeerTonightVerdict = null;
            if (box) box.innerHTML = '<span style="color:#7f8c8d; font-size:12px;">选定号码后自动判定金水 / 查杀</span>';
        } else {
            const t = parseInt(val);
            const v = seerVerdict(t);
            gameState.hiddenWolfSeerTonight = t;
            gameState.hiddenWolfSeerTonightVerdict = v;
            if (box) box.innerHTML = `${val}号 = ${verdictLabel(t)}`;
        }
    }

    // 觉醒隐狼 · 模仿摄梦人：选定梦游者，更新连梦提示并重算倒牌
    if (groupName === 'hwDream') {
        if (val === '无') {
            gameState.hiddenWolfDream = null;
        } else {
            gameState.hiddenWolfDream = parseInt(val);
        }
        updateHwDreamHint();
        recalcAutoNightDeaths();
    }
}

function toggleWitchHeal(btn) {
    if (btn.classList.contains('selected')) {
        btn.classList.remove('selected');
        btn.textContent = "用解药";
        btn.removeAttribute('data-val');
        gameState.witchHealActive = false;
    } else {
        btn.classList.add('selected');
        btn.textContent = "已用解药(点此取消)";
        btn.setAttribute('data-val', '用药');
        gameState.witchHealActive = true;
        gameState.poisonTonight = null;
        // 每晚只能一瓶药：用了解药就自动清空毒药号码盘及按钮高亮
        let p = document.getElementById('tracker-poison');
        if (p) {
            p.removeAttribute('data-val');
            Array.from(p.getElementsByClassName('btn-num')).forEach(b => b.classList.remove('selected'));
        }
    }
    recalcAutoNightDeaths();   // 解药会抵消狼刀，需重算倒牌名单
}

// ==================== 奇迹商人 / 幸运儿 ====================
// 商人选择本夜赐予的礼物类型；选定后立刻刷新幸运儿区块
function selectGift(btn, gift) {
    document.querySelectorAll('#merchant-gift-choice .btn-gift').forEach(b => b.classList.remove('selected'));
    btn.classList.add('selected');
    let giftInput = document.getElementById('merchant-gift-val');
    if (giftInput) giftInput.value = gift;
    gameState.merchantPendingGift = gift;
    if (gameState.luckySeat != null && !gameState.merchantGiftUsed) {
        gameState.luckySkill = gift;
        gameState.luckyUsed = false;
        gameState.luckyTargetTonight = null;
        gameState.luckyTonightVerdict = null;
    }
    updateLuckySlot();
    recalcAutoNightDeaths();
}

// 商人面板下的【幸运儿】区块：完全由 gameState 单一数据源驱动
function updateLuckySlot() {
    let slot = document.getElementById('lucky-slot');
    if (!slot) return;

    // 【规则】礼物送给狼人 -> 狼人根本用不了礼物、也不会知道自己被赐予过东西，
    //   商人当夜会被直接弹死（换天战报里有记载）。所以这种情况下【不生成幸运儿技能面板】。
    let giftToWolf = !!gameState.luckySeat
        && isWolfRole(effectiveRoleOf(gameState.luckySeat));

    // 选了目标就出现（礼物可能还没选），使用完毕 / 目标已出局 / 送给了狼人 才收起
    let show = gameState.luckySeat && !gameState.luckyUsed
               && !gameState.deadHistory.has(gameState.luckySeat)
               && !giftToWolf;
    slot.innerHTML = show ? buildLuckyActionUI() : '';
}

function buildLuckyActionUI() {
    if (!gameState.luckySeat) return '';
    const cfg = gameState.luckySkill ? {
        '查验': { color: '#3498db' },
        '守护': { color: '#2ecc71' },
        '毒药': { color: '#9b59b6' }
    }[gameState.luckySkill] : null;

    // 「[X号 幸运儿] 持有礼物【查验】（一次性）」整合在同一行
    const giftLine = gameState.luckySkill
        ? `<span style="color:${cfg.color}; font-weight:bold;">${GIFT_ICON[gameState.luckySkill]} 持有礼物【${gameState.luckySkill}】（一次性）</span>`
        : '';

    const head = `
    <div class="action-group" style="border-left-color:#16a085; background:#f5fffd; margin-top:10px;">
        <span class="action-title">🍀 [${gameState.luckySeat}号 幸运儿] ${giftLine}</span>`;

    // 目标已定但礼物未选：先给出提示，不渲染技能区
    if (!gameState.luckySkill) {
        return head + `<div style="font-size:12px; color:#e67e22;">请在上方选择赐予的礼物</div></div>`;
    }

    // 查验类礼物同样自动判定，且从 gameState 还原当前选择（整页重绘不丢失）
    let resUI = '';
    if (gameState.luckySkill === '查验') {
        const lt = gameState.luckyTargetTonight;
        const lv = lt != null ? (gameState.luckyTonightVerdict || seerVerdict(lt)) : '';
        const boxBody = lt != null
            ? `${lt}号 = ${verdictLabel(lt)}`
            : '<span style="color:#7f8c8d; font-size:12px;">选定号码后自动判定金水 / 查杀</span>';
        resUI = `
        <div id="lucky-result-box" style="margin-top:8px; font-size:14px;">
            ${boxBody}
        </div>
        <input type="hidden" id="lucky-result-val" value="${lv}">`;
    }
    // 可选范围：【查验】不能验自己；【守护】/【毒药】可以对自己用
    return head + `
        <div id="tracker-lucky" class="num-pad"${padAttr(gameState.luckyTargetTonight)}>${createNumPad('lucky',
            gameState.luckySkill === '查验' ? gameState.luckySeat : null, null, gameState.luckyTargetTonight)}</div>
        ${resUI}
    </div>`;
}

function addCustomSkillRow() {
    const container = document.getElementById('custom-skill-list');
    let alive = getDaytimeAlivePlayers();
    let options = gameState.playerMap
        .filter(p => alive.includes(p.seat))
        .map(p => `<option value="${p.seat}号(${p.role})">${p.seat}号 (${p.role})</option>`).join('');
    let rowId = 'skill_' + Date.now();
    let html = `
    <div id="${rowId}" class="custom-row">
        <select class="custom-select initiator">${options}</select>
        <input type="text" class="custom-input skill-name" placeholder="动作(如:赐予/决斗)">
        <select class="custom-select target"><option value="无目标">无目标</option>${options}</select>
        <button type="button" class="btn-del" onclick="document.getElementById('${rowId}').remove()">×</button>
    </div>`;
    container.insertAdjacentHTML('beforeend', html);
}
