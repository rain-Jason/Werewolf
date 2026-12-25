// ==================== 扩展/觉醒/假面/风声角色专属逻辑与局部刷新 ====================

// 白猫翻牌免死框的局部刷新（避免整页 renderTrackerUI 触发 recalc 递归）
function refreshWhiteCatPanel() {
    let panel = document.getElementById('white-cat-panel');
    if (!panel) return;
    const wcSeat = gameState.whiteCatSeat;
    const pending = gameState.whiteCatPendingOut;
    if (isFengshengBoard() && wcSeat && pending) {
        panel.innerHTML = `
        <div class="action-group" style="border-left-color: #16a085; background:#f2fffd;">
            <span class="action-title">🐱 [${wcSeat}号 白猫] 翻牌（免死）:</span>
            <div style="margin-top:6px;"><span style="color:#8e44ad; font-size:14px; font-weight:bold;">🐱 白猫翻牌免死，额外存活至下次放逐投票结束后</span></div>
        </div>`;
    } else {
        panel.innerHTML = '';
    }
}

// 河豚翻牌面板的局部刷新（投票变化时实时更新翻牌按钮）
function refreshPufferfishPanel() {
    let panel = document.getElementById('pufferfish-panel');
    if (!panel) return;
    const pfSeat = gameState.pufferfishSeat;
    if (!isFengshengBoard() || !pfSeat) { panel.innerHTML = ''; return; }

    const flipped = gameState.pufferfishFlipped;

    // 河豚翻牌后：单按钮切换为高亮选中态（当天内再次点击即可取消，无需独立撤回按钮）；跨天后消失
    if (flipped) {
        const killed = gameState.pufferfishKilledSeats || [];
        const sameDay = gameState.pufferfishFlipDay === gameState.day;
        if (sameDay) {
            panel.innerHTML = `
            <div class="action-group" style="border-left-color: #d35400; background:#fff8f2; margin-top:12px;">
                <span class="action-title">🐡 [${pfSeat}号 河豚] 翻牌带走投票者:</span>
                <button type="button" class="btn-num selected" style="width:auto; padding:6px 14px; margin-top:4px;" onclick="pufferfishUnflip()">🐡 已翻牌，带走 ${killed.length > 0 ? killed.join('、') + '号' : '无'}（点此取消）</button>
            </div>`;
        } else {
            panel.innerHTML = '';
        }
        return;
    }

    // 河豚被狼刀 -> 翻牌出局（被动死亡，不发动带走技能）。
    // 仅在夜晚狼刀发生当晚（nightCause=knife）实时提示；advanceDay 换天后 nightCause 清空，
    // 河豚已入 deadHistory，走下方「其它方式出局」分支消失（第二天不再显示）。
    const wolfKnifed = (gameState.nightCause && gameState.nightCause[pfSeat] === 'knife');
    if (wolfKnifed) {
        panel.innerHTML = `
        <div class="action-group" style="border-left-color: #d35400; background:#fff8f2; margin-top:12px;">
            <span class="action-title">🐡 [${pfSeat}号 河豚] 翻牌:</span>
            <div style="font-size:12px; color:#c0392b; margin-top:4px;">被狼刀，翻牌出局（技能未发动）</div>
        </div>`;
        return;
    }

    // 河豚以其他方式出局（毒/枪等）：技能框消失
    const dead = gameState.deadHistory.has(pfSeat) || gameState.tonightDeaths.has(pfSeat);
    if (dead) { panel.innerHTML = ''; return; }

    const canFlip = pufferfishCanFlip();
    const voters = pufferfishVoters();
    panel.innerHTML = `
    <div class="action-group" style="border-left-color: #d35400; background:#fff8f2; margin-top:12px;">
        <span class="action-title">🐡 [${pfSeat}号 河豚] 翻牌带走投票者:</span>
        ${canFlip
            ? `<div style="font-size:12px; color:#c0392b; margin:6px 0;">当前投河豚者：${voters.join('、')}号</div>
               <button type="button" class="btn-num" style="width:auto; padding:6px 14px; color:#c0392b; border-color:#c0392b;" onclick="pufferfishFlip()">🐡 翻牌带走 ${voters.length} 人</button>
               <small style="color:#7f8c8d; font-size:12px; display:block; margin-top:4px;">带走所有投给河豚的玩家（PK 台上含两轮投票）</small>`
            : `<div style="font-size:12px; color:#7f8c8d; margin-top:4px;">今日无人投河豚，暂不可翻牌</div>`}
    </div>`;
}

// ==================== 风声谍影：河豚（放逐后翻牌带走投自己者） ====================
// 规则：
//   1. 放逐投票后，河豚可主动翻牌，带走【所有投给河豚】的玩家（一局一次）。
//   2. 若河豚上了 PK 台，翻牌带走第一轮 + PK 轮【两轮】所有投河豚的玩家。
//   3. 河豚不能投票给自己。
//   4. 狼刀河豚 → 河豚翻牌出局（被动死亡，不发动带走技能）。

// 收集所有投给河豚的玩家（第一轮 vote-exile-list；若河豚在 PK 台，加 PK 轮 exile-pk-list）
function pufferfishVoters() {
    const pf = gameState.pufferfishSeat;
    if (pf == null) return [];
    const voters = new Set();
    const collect = (containerId) => {
        document.querySelectorAll('#' + containerId + ' .vote-row').forEach(row => {
            const targetEl = row.querySelector('.vote-target');
            if (!targetEl) return;
            if (parseInt(targetEl.value) !== pf) return;
            row.querySelectorAll('.voter-cb:checked').forEach(cb => {
                voters.add(parseInt(cb.value));
            });
        });
    };
    collect('vote-exile-list');
    // 河豚在 PK 台上 -> 加 PK 轮投票
    const onPk = (gameState.exilePkCandidates || []).includes(pf);
    if (onPk) collect('exile-pk-list');
    // 河豚不能投自己（投给自己的票无效，剔除）
    voters.delete(pf);
    return Array.from(voters).sort((a, b) => a - b);
}

// 河豚当前能否发动翻牌（活着、未翻牌、今天有投河豚的票）
function pufferfishCanFlip() {
    if (!gameState.pufferfishSeat) return false;
    if (gameState.pufferfishFlipped) return false;
    if (gameState.deadHistory.has(gameState.pufferfishSeat)) return false;
    if (gameState.tonightDeaths.has(gameState.pufferfishSeat)) return false;
    return pufferfishVoters().length > 0;
}

// 河豚发动翻牌：带走所有投河豚的玩家，河豚自己翻牌（不出局，技能已用）
function pufferfishFlip() {
    if (!pufferfishCanFlip()) return;
    const pf = gameState.pufferfishSeat;
    const voters = pufferfishVoters();

    // 河豚翻牌带走投票者；河豚自己【不撤销放逐】——若河豚被投（票最多），翻牌后仍会出局（需求3）

    // 批量带走所有投票者（加入 todayExilePicks 手动出局名单 + 标记死因）
    //    注意：不放 autoExilePicks（那会被 autoCalculateExilePk 的 clearAutoExileResult 清掉）
    if (!gameState.todayExilePicks) gameState.todayExilePicks = new Set();
    if (!gameState.dayCause) gameState.dayCause = {};
    voters.forEach(v => {
        if (gameState.deadHistory.has(v)) return;   // 已出局
        if (isUntargetable(v)) return;              // 白猫额外存活期间不能被带
        gameState.todayExilePicks.add(v);
        gameState.dayCause[v] = 'pufferfish';
        let btn = document.getElementById('btn-death-day-' + v);
        if (btn) btn.classList.add('selected');
    });

    // 河豚翻牌（一局一次）
    gameState.pufferfishFlipped = true;
    gameState.pufferfishFlipDay = gameState.day;
    gameState.pufferfishKilledSeats = voters.slice();
    renderTrackerUI();
    renderGameStatus();
    refreshShootPanels();
}

// 河豚撤回翻牌：撤销带走的投票者，恢复未翻牌状态（当天内可反悔重选）
function pufferfishUnflip() {
    if (!gameState.pufferfishFlipped) return;
    // 跨天锁定：翻牌发生在之前的某天，不能撤回
    if (gameState.pufferfishFlipDay !== gameState.day) { renderTrackerUI(); return; }

    // 撤销被带走的投票者（仅撤销死因仍为 pufferfish 的，避免误删法官后来手动勾的其它出局）
    (gameState.pufferfishKilledSeats || []).forEach(v => {
        if (gameState.deadHistory.has(v)) return;   // 已正式出局，不可撤
        if (gameState.dayCause && gameState.dayCause[v] === 'pufferfish') {
            delete gameState.dayCause[v];
            if (gameState.todayExilePicks) gameState.todayExilePicks.delete(v);
            let btn = document.getElementById('btn-death-day-' + v);
            if (btn) btn.classList.remove('selected');
        }
    });

    // 恢复未翻牌状态
    gameState.pufferfishFlipped = false;
    gameState.pufferfishFlipDay = null;
    gameState.pufferfishKilledSeats = [];
    renderTrackerUI();
    renderGameStatus();
    refreshShootPanels();
}

// ==================== 风声谍影：隐狼模仿河豚（独立翻牌带走投隐狼者） ====================
// 隐狼模仿河豚后，获得一个独立的河豚技能框（在真河豚下方）：
//   翻牌带走【所有投给隐狼自己】的玩家（一局一次）。与真河豚互不影响。
function hwIsPufferfish() {
    return !!(gameState.hiddenWolfSeat && gameState.hiddenWolfMimicRole
        && gameState.hiddenWolfMimicRole.includes('河豚'));
}

// 收集所有投给隐狼的玩家（隐狼自己的河豚技能）
function hwPufferfishVoters() {
    if (!hwIsPufferfish()) return [];
    const hw = gameState.hiddenWolfSeat;
    const voters = new Set();
    const collect = (containerId) => {
        document.querySelectorAll('#' + containerId + ' .vote-row').forEach(row => {
            const targetEl = row.querySelector('.vote-target');
            if (!targetEl) return;
            if (parseInt(targetEl.value) !== hw) return;
            row.querySelectorAll('.voter-cb:checked').forEach(cb => {
                voters.add(parseInt(cb.value));
            });
        });
    };
    collect('vote-exile-list');
    const onPk = (gameState.exilePkCandidates || []).includes(hw);
    if (onPk) collect('exile-pk-list');
    voters.delete(hw);   // 隐狼不能投自己
    return Array.from(voters).sort((a, b) => a - b);
}

// 隐狼（模仿河豚）当前能否发动翻牌
function hwPufferfishCanFlip() {
    if (!hwIsPufferfish()) return false;
    const hw = gameState.hiddenWolfSeat;
    if (gameState.hiddenWolfPufferfishFlipped) return false;
    if (gameState.deadHistory.has(hw)) return false;
    if (gameState.tonightDeaths.has(hw)) return false;
    return hwPufferfishVoters().length > 0;
}

// 隐狼（模仿河豚）发动翻牌：带走所有投隐狼的玩家
function hwPufferfishFlip() {
    if (!hwPufferfishCanFlip()) return;
    const hw = gameState.hiddenWolfSeat;
    const voters = hwPufferfishVoters();

    if (!gameState.todayExilePicks) gameState.todayExilePicks = new Set();
    if (!gameState.dayCause) gameState.dayCause = {};
    voters.forEach(v => {
        if (gameState.deadHistory.has(v)) return;
        if (isUntargetable(v)) return;
        gameState.todayExilePicks.add(v);
        gameState.dayCause[v] = 'pufferfish';
        let btn = document.getElementById('btn-death-day-' + v);
        if (btn) btn.classList.add('selected');
    });

    gameState.hiddenWolfPufferfishFlipped = true;
    gameState.hiddenWolfPufferfishFlipDay = gameState.day;
    gameState.hiddenWolfPufferfishKilledSeats = voters.slice();
    renderTrackerUI();
    renderGameStatus();
    refreshShootPanels();
}

// 隐狼（模仿河豚）撤回翻牌
function hwPufferfishUnflip() {
    if (!gameState.hiddenWolfPufferfishFlipped) return;
    if (gameState.hiddenWolfPufferfishFlipDay !== gameState.day) { renderTrackerUI(); return; }

    (gameState.hiddenWolfPufferfishKilledSeats || []).forEach(v => {
        if (gameState.deadHistory.has(v)) return;
        if (gameState.dayCause && gameState.dayCause[v] === 'pufferfish') {
            delete gameState.dayCause[v];
            if (gameState.todayExilePicks) gameState.todayExilePicks.delete(v);
            let btn = document.getElementById('btn-death-day-' + v);
            if (btn) btn.classList.remove('selected');
        }
    });

    gameState.hiddenWolfPufferfishFlipped = false;
    gameState.hiddenWolfPufferfishFlipDay = null;
    gameState.hiddenWolfPufferfishKilledSeats = [];
    renderTrackerUI();
    renderGameStatus();
    refreshShootPanels();
}

// 隐狼模仿河豚的面板局部刷新
function refreshHwPufferfishPanel() {
    let panel = document.getElementById('hw-pufferfish-panel');
    if (!panel) return;
    if (!hwIsPufferfish()) { panel.innerHTML = ''; return; }
    const hw = gameState.hiddenWolfSeat;

    const flipped = gameState.hiddenWolfPufferfishFlipped;
    if (flipped) {
        const killed = gameState.hiddenWolfPufferfishKilledSeats || [];
        const sameDay = gameState.hiddenWolfPufferfishFlipDay === gameState.day;
        if (sameDay) {
            panel.innerHTML = `
            <div class="action-group" style="border-left-color: #d35400; background:#fff8f2; margin-top:12px;">
                <span class="action-title">🐡 [${hw}号 隐狼·河豚] 翻牌带走投票者:</span>
                <button type="button" class="btn-num selected" style="width:auto; padding:6px 14px; margin-top:4px;" onclick="hwPufferfishUnflip()">🐡 已翻牌，带走 ${killed.length > 0 ? killed.join('、') + '号' : '无'}（点此取消）</button>
            </div>`;
        } else {
            panel.innerHTML = '';
        }
        return;
    }

    // 隐狼被狼刀 -> 翻牌出局（同河豚被动翻牌，但隐狼是被刀不发动技能）
    const dead = gameState.deadHistory.has(hw) || gameState.tonightDeaths.has(hw);
    if (dead) { panel.innerHTML = ''; return; }

    const canFlip = hwPufferfishCanFlip();
    const voters = hwPufferfishVoters();
    panel.innerHTML = `
    <div class="action-group" style="border-left-color: #d35400; background:#fff8f2; margin-top:12px;">
        <span class="action-title">🐡 [${hw}号 隐狼·河豚] 翻牌带走投票者:</span>
        ${canFlip
            ? `<div style="font-size:12px; color:#c0392b; margin:6px 0;">当前投隐狼者：${voters.join('、')}号</div>
               <button type="button" class="btn-num" style="width:auto; padding:6px 14px; color:#c0392b; border-color:#c0392b;" onclick="hwPufferfishFlip()">🐡 翻牌带走 ${voters.length} 人</button>
               <small style="color:#7f8c8d; font-size:12px; display:block; margin-top:4px;">带走所有投给隐狼的玩家（PK 台上含两轮投票）</small>`
            : `<div style="font-size:12px; color:#7f8c8d; margin-top:4px;">今日无人投隐狼，暂不可翻牌</div>`}
    </div>`;
}

// ==================== 觉醒隐狼 ====================
// 同步觉醒状态：其它狼全部出局 -> 自动觉醒；觉醒后并入狼刀序列
function syncHiddenWolfAwake() {
    if (!gameState.hiddenWolfSeat) return;
    let othersAlive = (gameState.allWolfSeats || [])
        .filter(s => s !== gameState.hiddenWolfSeat && !gameState.deadHistory.has(s));
    if (othersAlive.length === 0) gameState.hiddenWolfAwake = true;

    let inList = gameState.wolfSeats.includes(gameState.hiddenWolfSeat);
    if (gameState.hiddenWolfAwake && !inList) {
        gameState.wolfSeats.push(gameState.hiddenWolfSeat);
        gameState.wolfSeats.sort((a, b) => a - b);
    } else if (!gameState.hiddenWolfAwake && inList) {
        gameState.wolfSeats = gameState.wolfSeats.filter(s => s !== gameState.hiddenWolfSeat);
    }
}

// ==================== 风声谍影：卡刀机制 ====================
// 狼队 = 2 个觉醒石像鬼（见面、开局开刀）。
// 觉醒隐狼 / 转化者不入队、不通身份；只有「成为最后 1 个存活的狼」才能开刀。
// 多个不见面的狼并存 -> 卡刀（都不刀）。
function isFengshengBoard() {
    return (gameState.awakenGargoyleSeats || []).length >= 2;
}

// ==================== 风声谍影：白猫「翻牌额外存活」 ====================
// 白猫因任何原因出局时都翻牌，额外存活到「下一次放逐投票结束」才真正退场。
// 期间（whiteCatPendingOut=true）不能被任何技能指定：狼刀/毒/查验/摄/河豚带走等一律跳过。
// 实现：翻牌时不入 deadHistory，而是记 whiteCatPendingOut；放逐投票结算后（换天）真正入 deadHistory。
function isUntargetable(seat) {
    return !!(gameState.whiteCatSeat && seat === gameState.whiteCatSeat
        && gameState.whiteCatPendingOut)
        || hwIsUntargetable(seat);
}

// 白猫翻牌触发（任何原因出局都触发）：进入「额外存活」阶段，不入 deadHistory
function flipWhiteCat(seat, phase) {
    if (!gameState.whiteCatSeat || seat !== gameState.whiteCatSeat) return false;
    if (gameState.whiteCatPendingOut || gameState.deadHistory.has(seat)) return false; // 已翻牌/已真正退场
    gameState.whiteCatPendingOut = true;
    gameState.whiteCatOutDay = gameState.day;
    gameState.whiteCatFlipPhase = phase || 'night';   // 'night'=夜晚出局 / 'day'=白天放逐出局
    return true;
}

// 撤销白猫翻牌（法官取消勾选白猫出局时，同一天内未正式退场前可撤回）
function unflipWhiteCat() {
    if (!gameState.whiteCatSeat || !gameState.whiteCatPendingOut) return;
    if (gameState.deadHistory.has(gameState.whiteCatSeat)) return; // 已正式退场不可撤回
    gameState.whiteCatPendingOut = false;
    gameState.whiteCatOutDay = null;
    gameState.whiteCatFlipPhase = null;
}

// 白猫「额外存活」阶段结束（放逐投票结算后）：真正入 deadHistory 退场
function commitWhiteCatOut(cause) {
    if (!gameState.whiteCatSeat || !gameState.whiteCatPendingOut) return;
    const s = gameState.whiteCatSeat;
    gameState.deadHistory.add(s);
    gameState.deathCause[s] = cause || 'exile';
    gameState.whiteCatPendingOut = false;
    gameState.whiteCatOutCommittedDay = gameState.day;   // 记录正式退场那天，供面板「退场提示」显示
}

// ==================== 风声谍影：隐狼模仿白猫（独立翻牌额外存活） ====================
// 隐狼模仿白猫后，出局时独立翻牌，额外存活到「下一次放逐投票结束」才真正退场。
// 与真白猫互不影响，独立走自己的 pendingOut 状态。
function hwIsWhiteCat() {
    return !!(gameState.hiddenWolfSeat && gameState.hiddenWolfMimicRole
        && gameState.hiddenWolfMimicRole.includes('白猫'));
}

// 隐狼（模仿白猫）翻牌触发：进入「额外存活」阶段，不入 deadHistory
function flipHwWhiteCat(seat, phase) {
    if (!hwIsWhiteCat() || seat !== gameState.hiddenWolfSeat) return false;
    if (gameState.hiddenWolfWhiteCatPendingOut || gameState.deadHistory.has(seat)) return false;
    gameState.hiddenWolfWhiteCatPendingOut = true;
    gameState.hiddenWolfWhiteCatOutDay = gameState.day;
    gameState.hiddenWolfWhiteCatFlipPhase = phase || 'night';
    return true;
}

// 撤销隐狼（模仿白猫）翻牌
function unflipHwWhiteCat() {
    if (!hwIsWhiteCat() || !gameState.hiddenWolfWhiteCatPendingOut) return;
    if (gameState.deadHistory.has(gameState.hiddenWolfSeat)) return;
    gameState.hiddenWolfWhiteCatPendingOut = false;
    gameState.hiddenWolfWhiteCatOutDay = null;
    gameState.hiddenWolfWhiteCatFlipPhase = null;
}

// 隐狼（模仿白猫）「额外存活」阶段结束：真正入 deadHistory 退场
function commitHwWhiteCatOut(cause) {
    if (!hwIsWhiteCat() || !gameState.hiddenWolfWhiteCatPendingOut) return;
    const s = gameState.hiddenWolfSeat;
    gameState.deadHistory.add(s);
    gameState.deathCause[s] = cause || 'exile';
    gameState.hiddenWolfWhiteCatPendingOut = false;
}

// 隐狼（模仿白猫）是否处于「额外存活」期（不能被技能指定）
function hwIsUntargetable(seat) {
    return !!(hwIsWhiteCat() && seat === gameState.hiddenWolfSeat
        && gameState.hiddenWolfWhiteCatPendingOut);
}

// 隐狼模仿白猫的面板局部刷新
function refreshHwWhiteCatPanel() {
    let panel = document.getElementById('hw-white-cat-panel');
    if (!panel) return;
    const hw = gameState.hiddenWolfSeat;
    if (hwIsWhiteCat() && gameState.hiddenWolfWhiteCatPendingOut) {
        panel.innerHTML = `
        <div class="action-group" style="border-left-color: #16a085; background:#f2fffd; margin-top:12px;">
            <span class="action-title">🐱 [${hw}号 隐狼·白猫] 翻牌（免死）:</span>
            <div style="margin-top:6px;"><span style="color:#8e44ad; font-size:14px; font-weight:bold;">🐱 隐狼翻牌免死，额外存活至下次放逐投票结束后</span></div>
        </div>`;
    } else {
        panel.innerHTML = '';
    }
}

// ==================== 风声谍影：熊「天亮后咆哮判定」 ====================
// 熊两边「最近存活者」（沿环状跳过已出局座位）中有狼人 -> 咆哮。
// 转化者算狼（campOf==='wolf'），孤独少女按暗恋对象阵营算（campOf 已处理）。
// 隐狼模仿熊后成为「第二只熊」：双熊取或，任一只熊身边有狼即咆哮。
function hwIsBear() {
    return !!(gameState.hiddenWolfSeat && gameState.hiddenWolfMimicRole
        && gameState.hiddenWolfMimicRole.includes('熊'));
}

function bearNearestAlive(seat) {
    const s = seat != null ? seat : gameState.bearSeat;
    if (s == null) return { left: null, right: null };
    const n = gameState.players;
    const dead = currentDeadSet();
    // 向左：从熊左侧第一个座位起，环状跳过已出局者，找最近存活者
    let left = null, right = null;
    for (let d = 1; d <= n - 1; d++) {
        let L = ((s - 1 - d + n) % n) + 1;
        if (!dead.has(L)) { left = L; break; }
    }
    for (let d = 1; d <= n - 1; d++) {
        let R = ((s - 1 + d) % n) + 1;
        if (!dead.has(R)) { right = R; break; }
    }
    return { left, right };
}

// 单只熊是否咆哮（seat 为熊的座位）
function bearRoarsAt(seat) {
    if (seat == null) return null;
    if (gameState.deadHistory.has(seat)) return null; // 熊已出局不咆哮
    const { left, right } = bearNearestAlive(seat);
    const check = (x) => x != null && bearSeesAsWolf(x);
    return check(left) || check(right);
}

// 熊咆哮判定：真熊与隐狼熊「取或」（任一只咆哮即咆哮）。
// 返回 true=咆哮 / false=不咆哮 / null=无熊。
function bearRoars() {
    const realRoar = bearRoarsAt(gameState.bearSeat);
    if (hwIsBear()) {
        const hwRoar = bearRoarsAt(gameState.hiddenWolfSeat);
        // 双熊取或：任一为 true 即咆哮；两者都不是 true（null 或 false）才不咆哮
        if (realRoar === true || hwRoar === true) return true;
        if (realRoar === null && hwRoar === null) return null;   // 两只熊都出局
        return false;
    }
    return realRoar;
}

// 熊咆哮判定框的局部刷新（隐狼模仿熊 / 熊出局 / 隐狼熊出局时实时更新）
function refreshBearPanel() {
    let panel = document.getElementById('bear-panel');
    if (!panel) return;
    if (!isFengshengBoard() || !gameState.bearSeat) { panel.innerHTML = ''; return; }

    // 存活的熊座位（真熊 + 隐狼熊）
    const aliveBears = [];
    if (!gameState.deadHistory.has(gameState.bearSeat)) aliveBears.push(gameState.bearSeat);
    if (hwIsBear() && !gameState.deadHistory.has(gameState.hiddenWolfSeat)) aliveBears.push(gameState.hiddenWolfSeat);
    // 哪些熊在咆哮（身边有狼）
    const roaringBears = aliveBears.filter(b => bearRoarsAt(b) === true);
    const roaring = roaringBears.length > 0;
    const bearLabel = aliveBears.length > 0
        ? (roaring
            ? `熊咆哮了！（存活熊：${aliveBears.join(',')} ｜ 其中${roaringBears.join('、')}在咆哮）`
            : `熊没有咆哮（存活熊：${aliveBears.join(',')}）`)
        : '熊没有咆哮（存活熊：无）';
    const bearBody = `<span style="font-size:14px; font-weight:bold; color:${roaring ? '#c0392b' : '#27ae60'};">🐻 ${bearLabel}</span>`;
    panel.innerHTML = `
        <div class="action-group" style="border-left-color: #8e44ad; background:#faf7ff;">
            <span class="action-title">🐻 熊咆哮判定:</span>
            <div style="margin-top:6px;">${bearBody}</div>
        </div>`;
}

// 熊咆哮的「狼人」判定：与阵营判定不同，觉醒隐狼模仿了好人身份后，熊视为好人（不咆哮）。
// 转化者仍算狼（咆哮）；孤独少女固定算民（campOf 返回 villager），熊不因她咆哮。
function bearSeesAsWolf(x) {
    if (x == null) return false;
    // 觉醒隐狼模仿了好人身份 -> 熊眼中它是好人
    if (x === gameState.hiddenWolfSeat && gameState.hiddenWolfMimicRole) {
        return isWolfRole(gameState.hiddenWolfMimicRole);
    }
    return campOf(x) === 'wolf';
}

// ==================== 风声谍影：孤独少女 ====================
// 首夜选暗恋对象；始终算「民」角色（campOf 固定返回 villager），但胜负跟随暗恋对象。
// 这里提供「暗恋对象是否已出局」等辅助判定。
function lonelyGirlCrushOut() {
    if (gameState.lonelyGirlSeat == null || gameState.lonelyGirlCrush == null) return null;
    return currentDeadSet().has(gameState.lonelyGirlCrush);
}

// 风声板子：同步「谁拥有开刀权」，重建 wolfSeats（只含能开刀的狼）
function syncFengshengKnife() {
    if (!isFengshengBoard()) return;
    const aliveGargoyles = gameState.awakenGargoyleSeats.filter(s => !gameState.deadHistory.has(s));
    // 孤狼候选：觉醒隐狼 + 转化者们（都不入狼队）。
    // 注意：隐狼若被石像鬼转化，会同时出现在 hiddenWolfSeat 和 convertedSeats，需去重。
    const convertedSeats = Object.keys(gameState.fengshengConverted || {}).map(Number);
    const loneWolves = Array.from(new Set([gameState.hiddenWolfSeat, ...convertedSeats]))
        .filter(s => s && !gameState.deadHistory.has(s));

    let knifeSeats = [];
    if (aliveGargoyles.length > 0) {
        // 石像鬼还活着：石像鬼开刀
        knifeSeats = aliveGargoyles;
    } else if (loneWolves.length === 1) {
        // 石像鬼全死、只剩 1 个孤狼：它开刀
        knifeSeats = loneWolves;
    }
    // 否则（多个不见面狼并存）-> 卡刀，knifeSeats 为空

    // 重建 wolfSeats = 能开刀的狼（石像鬼恒为狼队，孤狼开刀时也加入）
    gameState.wolfSeats = knifeSeats.slice().sort((a, b) => a - b);
}

// 风声板子：转化者的带刀状态（孤狼后失去原技能、并入狼队带刀）
function syncFengshengConverted() {
    if (!isFengshengBoard()) return;
    // 转化者阵营已在 campOf 里处理；这里只维护 allWolfSeats 让「最后1狼」判定正确
    const convertedSeats = Object.keys(gameState.fengshengConverted || {}).map(Number);
    // allWolfSeats 应包含：2石像鬼 + 隐狼 + 转化者（不含已出局的）
    let base = [];
    (gameState.awakenGargoyleSeats || []).forEach(s => { if (!base.includes(s)) base.push(s); });
    if (gameState.hiddenWolfSeat && !base.includes(gameState.hiddenWolfSeat)) base.push(gameState.hiddenWolfSeat);
    convertedSeats.forEach(s => { if (!base.includes(s)) base.push(s); });
    gameState.allWolfSeats = base;
}

// 模仿目标 -> 立刻获得其身份；技能从第二夜起生效
function applyMimic(seat) {
    gameState.hiddenWolfMimic = seat;
    gameState.hiddenWolfMimicRole = roleTextOf(seat);
    gameState.hiddenWolfMimicDay = gameState.day;
    // 切换模仿目标：清空上一身份的残留状态（连查/连梦/翻牌/额外存活等）
    resetMimicState();
    refreshHiddenWolfBox();
    // 白天技能（熊/河豚/白猫）模仿当天即生效，需立即刷新对应技能框
    // （河豚/白猫面板是独立容器；熊面板抽成 bear-panel 后也独立刷新）
    refreshBearPanel();
    refreshHwPufferfishPanel();
    refreshHwWhiteCatPanel();
}

function cancelMimic() {
    gameState.hiddenWolfMimic = null;
    gameState.hiddenWolfMimicRole = null;
    gameState.hiddenWolfMimicDay = null;
    resetMimicState();
    refreshHiddenWolfBox();
    // 撤销模仿后，隐狼熊/河豚/白猫技能框同步移除
    refreshBearPanel();
    refreshHwPufferfishPanel();
    refreshHwWhiteCatPanel();
}

// 清空隐狼模仿产生的所有一次性/跨天状态（切换或撤销模仿时调用）
function resetMimicState() {
    gameState.hiddenWolfExtraKnifeUsed = false;
    gameState.hwKnifeTonight = null;
    gameState.hiddenWolfPoisonUsed = false;
    gameState.hwPoisonTonight = null;
    gameState.hiddenWolfHunterShot = false;
    gameState.hiddenWolfLastGuard = null;
    gameState.hwGuardTonight = null;
    gameState.hiddenWolfLastMirror = null;
    gameState.hwMirrorTonight = null;
    gameState.hwMirrorTonightRole = null;
    gameState.hiddenWolfSeerTonight = null;
    gameState.hiddenWolfSeerTonightVerdict = null;
    gameState.hiddenWolfLastSeer = null;
    gameState.hiddenWolfDream = null;
    gameState.hiddenWolfLastDream = null;
    gameState.hiddenWolfPufferfishFlipped = false;
    gameState.hiddenWolfPufferfishFlipDay = null;
    gameState.hiddenWolfPufferfishKilledSeats = [];
    gameState.hiddenWolfWhiteCatPendingOut = false;
    gameState.hiddenWolfWhiteCatOutDay = null;
    gameState.hiddenWolfWhiteCatFlipPhase = null;
}

// 局部刷新隐狼区块，避免整屏重绘丢掉本夜其它录入
function refreshHiddenWolfBox() {
    let inner = document.getElementById('hidden-wolf-box');
    if (!inner) return;
    inner.innerHTML = buildHiddenWolfBody();
    let wrap = inner.parentElement;
    if (wrap) {
        wrap.style.borderLeftColor = gameState.hiddenWolfAwake ? '#c0392b' : '#95a5a6';
        wrap.style.background = gameState.hiddenWolfAwake ? '#fff5f5' : '#f4f6f7';
    }
}

function buildHiddenWolfBody() {
    const s = gameState.hiddenWolfSeat;
    const armed = gameState.hiddenWolfAwake;
    const m = gameState.hiddenWolfMimic;
    const role = gameState.hiddenWolfMimicRole || '平民';
    // 模仿当天保留常驻号码盘（可直接改选他人或再次点击/点【空】取消）；跨天后锁定模仿目标
    const mimicLocked = !!(m && gameState.hiddenWolfMimicDay !== null && gameState.day > gameState.hiddenWolfMimicDay);

    // 带刀状态已在标题里显示（🔪 夜间带刀 / 🌫️ 无刀），不再重复一行说明
    let html = `
    <span class="action-title">👤 [${s}号 觉醒隐狼] ${armed ? '🔪 夜间带刀' : '🌫️ 无刀'}</span>`;

    if (!mimicLocked) {
        html += `
        <div style="font-size:13px; font-weight:bold; margin-bottom:4px;">🎭 选择一名玩家进行模仿（立刻获得其身份，第二夜起获得其技能）:</div>
        <div id="tracker-mimic" class="num-pad"${padAttr(m)}>${createNumPadSelected('mimic', s, m)}</div>`;
        if (!m) return html;
    }

    // 夜晚技能（预言家/魔镜/女巫/守卫/摄梦人/猎人）第二夜起生效；
    // 白天技能（熊/河豚/白猫）模仿当天即生效。
    const daySkill = role.includes('熊') || role.includes('河豚') || role.includes('白猫');
    const usable = daySkill || gameState.hiddenWolfMimicDay === null || gameState.day > gameState.hiddenWolfMimicDay;

    // 显示模仿获得的【原身份】（直接读 hiddenWolfMimicRole，避免目标被石像鬼转化后被覆写为「转化者」）
    const mimicRoleColor = isWolfRole(role) ? '#e74c3c' : '#27ae60';
    html += `
    <div style="font-size:13px; margin:6px 0 4px 0;">
        已模仿 <b>${m}号</b>，获得身份 <b style="color:${mimicRoleColor};">${role}</b>
    </div>`;
    html += usable
        ? buildMimicSkillUI(role)
        : `<div style="font-size:12px; color:#e67e22;">该技能将于第二夜起生效</div>`;
    return html;
}

// 按模仿到的身份生成对应的技能面板
function buildMimicSkillUI(role) {
    const s = gameState.hiddenWolfSeat;
    const box = (title, padId, group, tip, extra, sel) => `
        <div style="font-size:13px; font-weight:bold; margin:6px 0 4px 0;">${title}</div>
        <div id="${padId}" class="num-pad"${padAttr(sel)}>${createNumPad(group, s, extra, sel)}</div>
        ${tip ? `<div style="font-size:12px; color:#7f8c8d; margin-top:4px;">${tip}</div>` : ''}`;

    if (role.includes('狼')) {
        if (!gameState.hiddenWolfAwake) {
            return `<div style="font-size:12px; color:#7f8c8d;">模仿狼人：需先带刀才获得额外的一次性狼刀</div>`;
        }
        if (gameState.hiddenWolfExtraKnifeUsed) {
            return `<div style="font-size:12px; color:#e74c3c;">额外的一次性狼刀已使用。</div>`;
        }
        return box('🔪 额外一次性狼刀:', 'tracker-hw-knife', 'hwKnife', '与常规狼刀分开记录', null, gameState.hwKnifeTonight);
    }
    if (role.includes('魔镜少女')) {
        let last = gameState.hiddenWolfLastMirror;
        let cur = gameState.hwMirrorTonight;
        let resHtml = cur != null
            ? `${cur}号 = ${trueRoleLabel(cur)}`
            : '<span style="color:#7f8c8d; font-size:12px;">选定号码后自动显示其真实身份</span>';
        return box('🪞 每晚查验一名玩家的具体身份:', 'tracker-hw-mirror', 'hwMirror',
            last ? `${last}号不可连查` : '', last, cur)
            + `<div id="hw-mirror-result" style="margin-top:6px;">${resHtml}</div>`;
    }
    if (role.includes('女巫')) {
        if (gameState.hiddenWolfPoisonUsed) {
            return `<div style="font-size:12px; color:#e74c3c;">毒药已用尽。</div>`;
        }
        return box('🧪 拥有一瓶毒药（使其夜间出局）:', 'tracker-hw-poison', 'hwPoison', '一次性', null, gameState.hwPoisonTonight);
    }
    if (role.includes('守卫')) {
        let last = gameState.hiddenWolfLastGuard;
        return box('🛡️ 每晚守护一名玩家:', 'tracker-hw-guard', 'hwGuard',
            last ? `${last}号不可连守` : '', last, gameState.hwGuardTonight);
    }
    if (role.includes('猎人')) {
        if (gameState.hiddenWolfHunterShot) {
            return `<div style="font-size:12px; color:#e74c3c;">出局枪击已结算。</div>`;
        }
        return `<div style="font-size:12px; color:#7f8c8d;">模仿猎人：出局后可开枪带走一名玩家</div>`;
    }
    // 【模仿预言家】每晚查验一名玩家是好人还是狼人（金水/查杀）
    if (role.includes('预言家')) {
        let last = gameState.hiddenWolfLastSeer;
        let cur = gameState.hiddenWolfSeerTonight;
        let resHtml = cur != null
            ? `${cur}号 = ${verdictLabel(cur)}`
            : '<span style="color:#7f8c8d; font-size:12px;">选定号码后自动判定金水 / 查杀</span>';
        return box('🔮 每晚查验一名玩家是好是狼:', 'tracker-hw-seer', 'hwSeer',
            last ? `${last}号不可连查` : '', last, cur)
            + `<div id="hw-seer-result" style="margin-top:6px;">${resHtml}</div>`;
    }
    // 【模仿摄梦人】摄梦一名玩家：免疫夜间伤害；连续两晚成为梦游者出局；自己出局对方也出局
    // 与真摄梦人一致：可以连续摄梦（连续两晚同一人才触发梦游出局）
    if (role.includes('摄梦人')) {
        return box('💤 摄梦一名玩家（免疫夜间伤害）:', 'tracker-hw-dream', 'hwDream', '', null, gameState.hiddenWolfDream)
            + `<div id="hw-dream-hint" style="margin-top:6px; font-size:12px;"></div>`;
    }
    // 【模仿熊】无额外技能，但参与双熊咆哮判定（由熊面板统一处理）
    if (role.includes('熊')) {
        return `<div style="font-size:12px; color:#7f8c8d;">模仿熊：白天参与「双熊咆哮」判定（任一只熊身边有狼即咆哮）</div>`;
    }
    // 【模仿河豚】独立翻牌技能框（由河豚面板下方 hw-pufferfish-panel 承载）
    if (role.includes('河豚')) {
        return `<div style="font-size:12px; color:#7f8c8d;">模仿河豚：放逐后可翻牌带走投你的玩家（见下方河豚技能框）</div>`;
    }
    // 【模仿白猫】独立翻牌技能框（由白猫面板下方 hw-white-cat-panel 承载）
    if (role.includes('白猫')) {
        return `<div style="font-size:12px; color:#7f8c8d;">模仿白猫：出局时翻牌存活至下一放逐阶段后（见下方白猫技能框）</div>`;
    }
    // 【模仿觉醒石像鬼】获得身份，无技能
    if (role.includes('觉醒石像鬼')) {
        return `<div style="font-size:12px; color:#7f8c8d;">模仿觉醒石像鬼：获得该身份，无技能。</div>`;
    }
    // 【模仿孤独少女】获得身份，无技能
    if (role.includes('孤独少女')) {
        return `<div style="font-size:12px; color:#7f8c8d;">模仿孤独少女：获得该身份，无技能。</div>`;
    }
    return `<div style="font-size:12px; color:#7f8c8d;">模仿到平民，无额外技能。</div>`;
}

// 按目标真实阵营自动结算决斗：狼 -> 狼出局；好人 -> 骑士以死谢罪
function resolveKnightDuel(targetSeat) {
    const knight = gameState.knightSeat;
    const role = effectiveRoleOf(targetSeat);
    const won = isWolfRole(role);    // 模仿后以被模仿身份示人，同样影响决斗判定

    gameState.knightDuelTarget = targetSeat;
    gameState.knightDuelWon = won;
    let knightValEl = document.getElementById('knight-result-val');
    if (knightValEl) knightValEl.value = won ? '成功' : '失败';

    let outSeat = won ? targetSeat : knight;
    gameState.dayCause[outSeat] = 'duel';   // 决斗出局属于正常死亡，可以翻牌开枪
    applyExileResult(outSeat);
    renderGameStatus();

    updateKnightNotice(won
        ? `<span style="color:#27ae60;">✅ 决斗 ${targetSeat}号（${role}）→ 成功，${targetSeat}号出局，跳过放逐投票</span>`
        : `<span style="color:#c0392b;">💀 决斗 ${targetSeat}号（${role}）→ 好人，骑士出局，投票照常</span>`);
}

function updateKnightNotice(html) {
    gameState.knightNoticeHtml = html || '';
    let box = document.getElementById('knight-notice');
    if (box) box.innerHTML = html || '';
}

// ==================== 愚者：白天翻牌免死 ====================
// 规则：愚者被【投票放逐】时，法官宣布其翻牌 → 免死、可继续发言，但丧失投票权。
//      被刀 / 毒 / 枪击 / 决斗 都不是放逐，不能免死，照常出局。
//      翻过牌后再次被放逐则正常出局（技能每局仅一次）。

// 是否需要弹框让法官确认「是否为投票出局」
function foolNeedsConfirm() {
    const s = gameState.foolSeat;
    if (!s || gameState.foolFlipped) return false;
    if (gameState.deadHistory.has(s)) return false;
    let btn = document.getElementById('btn-death-day-' + s);
    if (!btn || !btn.classList.contains('selected')) return false;
    let cause = (gameState.dayCause && gameState.dayCause[s]) || null;
    // 已知的非放逐死因（枪击 / 决斗等）无需确认，照常出局
    if (cause && cause !== 'exile') return false;
    return true;
}

// 法官确认「是投票出局」→ 翻牌免死 + 丧失投票权
function foolFlipSurvive() {
    const s = gameState.foolSeat;
    if (!s) return;
    let btn = document.getElementById('btn-death-day-' + s);
    if (btn) btn.classList.remove('selected');
    if (gameState.todayExilePicks) gameState.todayExilePicks.delete(s);
    if (gameState.autoExilePicks) gameState.autoExilePicks.delete(s);
    if (gameState.dayCause) delete gameState.dayCause[s];
    gameState.foolFlipped = true;
    gameState.foolLostVote = true;
    gameState.foolFlipDay = gameState.day;
    gameState.foolFlippedToday = true;
    updateVoteRowsForFool();
    renderGameStatus();
    refreshShootPanels();
    refreshFoolPanel();
}

// 法官确认「非投票出局」→ 正常死亡，不再询问
function foolDeclineFlip() {
    const s = gameState.foolSeat;
    if (!s) return;
    if (!gameState.dayCause) gameState.dayCause = {};
    gameState.dayCause[s] = 'manual';
    renderGameStatus();
    refreshShootPanels();
    refreshFoolPanel();
}

// 翻牌后：把愚者从已录入的投票行里剔除并置灰（丧失投票权）
function updateVoteRowsForFool() {
    if (!gameState.foolFlipped || !gameState.foolSeat) return;
    const s = gameState.foolSeat;
    document.querySelectorAll('#vote-exile-list .vote-row, #exile-pk-list .vote-row').forEach(row => {
        let cb = row.querySelector(`.voter-cb[value="${s}"]`);
        if (!cb) return;
        cb.checked = false;
        cb.disabled = true;
        let lab = cb.closest('label');
        if (lab) { lab.style.opacity = '0.45'; lab.title = '愚者已翻牌，丧失投票权'; }
    });
    autoCalculateExilePk();
}

function refreshFoolPanel() {
    let box = document.getElementById('fool-box');
    if (!box) return;
    const s = gameState.foolSeat;
    if (!s) { box.innerHTML = ''; return; }

    if (gameState.foolFlipped) {
        box.innerHTML = `
        <div class="action-group" style="border-left-color:#95a5a6; background:#f4f6f7; margin-top:10px;">
            <span class="action-title">🃏 [${s}号 愚者] 已翻牌免死，丧失投票权</span>
        </div>`;
        return;
    }

    if (!foolNeedsConfirm()) { box.innerHTML = ''; return; }

    box.innerHTML = `
    <div class="action-group" style="border-left-color:#16a085; background:#f0fffb; margin-top:10px;">
        <span class="action-title">🃏 [${s}号 愚者] 今日出局：是否为「投票放逐」？</span>
        <div style="display:flex; gap:8px; margin-top:6px; flex-wrap:wrap;">
            <button type="button" class="btn-num" style="width:auto; padding:6px 10px;" onclick="foolFlipSurvive()">✅ 是 → 翻牌免死</button>
            <button type="button" class="btn-num" style="width:auto; padding:6px 10px;" onclick="foolDeclineFlip()">❌ 否 → 正常出局</button>
        </div>
        <small style="color:#7f8c8d; font-size:12px;">翻牌免死后可继续发言但丧失投票权；再被放逐照常出局</small>
    </div>`;
}

// ==================== 石像鬼 ====================
// 其它狼全部出局 -> 自动带刀并并入狼刀序列（与觉醒隐狼同一套机制）
// 若石像鬼归属于神狼组（如制衡组：普狼死1只后即带刀且一直可侦查），则交由 syncGroupWolfRules() 统一管理
function syncGargoyleArmed() {
    if (!gameState.gargoyleSeat) return;
    if (gameState.wolfJoinRules && gameState.wolfJoinRules[gameState.gargoyleSeat]) return;
    let othersAlive = (gameState.allWolfSeats || [])
        .filter(s => s !== gameState.gargoyleSeat && !gameState.deadHistory.has(s));
    if (othersAlive.length === 0) gameState.gargoyleArmed = true;

    let inList = gameState.wolfSeats.includes(gameState.gargoyleSeat);
    if (gameState.gargoyleArmed && !inList) {
        gameState.wolfSeats.push(gameState.gargoyleSeat);
        gameState.wolfSeats.sort((a, b) => a - b);
    } else if (!gameState.gargoyleArmed && inList) {
        gameState.wolfSeats = gameState.wolfSeats.filter(s => s !== gameState.gargoyleSeat);
    }
}

// ==================== 假面 ====================
// 不入狼队、不参与夜间讨论；三名普狼（除假面外的其它狼阵营）全部出局后才带刀，
// 并入狼刀序列（统一狼刀，无独立刀面板）。
function syncMasqueradeArmed() {
    if (!gameState.masqueradeSeat) return;
    let othersAlive = (gameState.allWolfSeats || [])
        .filter(s => s !== gameState.masqueradeSeat && !gameState.deadHistory.has(s));
    gameState.masqueradeArmed = othersAlive.length === 0;

    let inList = gameState.wolfSeats.includes(gameState.masqueradeSeat);
    if (gameState.masqueradeArmed && !inList) {
        gameState.wolfSeats.push(gameState.masqueradeSeat);
        gameState.wolfSeats.sort((a, b) => a - b);
    } else if (!gameState.masqueradeArmed && inList) {
        gameState.wolfSeats = gameState.wolfSeats.filter(s => s !== gameState.masqueradeSeat);
    }
}

// 面具改变后的阵营：某玩家当夜被假面发了面具、且正在共舞三人中 -> 阵营翻转（狼↔好人）。
// 用于舞者的「三人同阵营 / 人数少的一方死亡」判定。
// 返回简化的两阵营：'wolf'（狼）或 'good'（好人，含平民/神职）。
function masqueradeCampOf(seat) {
    let masked = gameState.masqueradeSeat && gameState.masqueradeMaskTarget === seat
        && (gameState.dancerDanceSeats || []).includes(seat);
    let base = campOf(seat);
    let isWolf = (base === 'wolf');
    if (masked) isWolf = !isWolf;   // 面具翻转阵营
    return isWolf ? 'wolf' : 'good';
}

// 舞者：多选号码盘（点选 3 名共舞者，选自己即参舞）
function createDancerNumPad() {
    let html = '';
    for (let i = 1; i <= gameState.players; i++) {
        // 已出局 或 已共舞过（之后不可再次共舞）-> 置灰
        const dis = (gameState.deadHistory.has(i) || isUntargetable(i) || (gameState.dancerDancedBefore || new Set()).has(i)) ? ' disabled' : '';
        const sel = (gameState.dancerDanceSeats || []).includes(i) ? ' selected' : '';
        html += `<button class="btn-num btn-multi${sel}" ${dis} onclick="toggleDancerSeat(this, ${i})">${i}</button>`;
    }
    html += `<button class="btn-num btn-num-empty" onclick="clearDancerSeats()">清空</button>`;
    return html;
}

// 舞者：当前可选共舞的人数（存活 且 未被共舞过）
function dancerAvailableSeats() {
    let list = [];
    for (let i = 1; i <= gameState.players; i++) {
        if (gameState.deadHistory.has(i) || isUntargetable(i)) continue;
        if ((gameState.dancerDancedBefore || new Set()).has(i)) continue;
        list.push(i);
    }
    return list;
}

// 舞者：点选/取消一名共舞者（最多 3 人；点满 3 个后再点新的，先取消最早选的那个）
function toggleDancerSeat(btn, num) {
    if (btn.disabled) return;
    let list = gameState.dancerDanceSeats || [];
    const idx = list.indexOf(num);
    if (idx >= 0) {
        // 已选 -> 取消
        list.splice(idx, 1);
    } else {
        if (list.length >= 3) {
            // 已满 3 人：取消最早选的那个（FIFO），再选新的
            list.shift();
        }
        list.push(num);
    }
    gameState.dancerDanceSeats = list;
    gameState.dancerIncluded = list.includes(gameState.dancerSeat);
    recalcAutoNightDeaths();
    renderTrackerUI();
}

// 舞者：清空本夜共舞选择
function clearDancerSeats() {
    gameState.dancerDanceSeats = [];
    gameState.dancerIncluded = false;
    recalcAutoNightDeaths();
    renderTrackerUI();
}

// ==================== 觉醒石像鬼 / 转化者 ====================
// 转化者不与狼队见面、不进狼刀序列；其余狼阵营玩家全部出局后，
// 转化者失去原身份技能、并入狼刀序列带刀（统一狼刀，无独立爪击）。
function syncConvertedArmed() {
    if (!gameState.convertedSeat) return;
    // 其余狼阵营玩家（不含转化者自己）是否全部出局
    let othersAlive = (gameState.allWolfSeats || [])
        .filter(s => s !== gameState.convertedSeat && !gameState.deadHistory.has(s));
    gameState.convertedArmed = othersAlive.length === 0;

    // 转化者带刀时才并入狼刀序列；其余狼还活着时不进
    let inList = gameState.wolfSeats.includes(gameState.convertedSeat);
    if (gameState.convertedArmed && !inList) {
        gameState.wolfSeats.push(gameState.convertedSeat);
        gameState.wolfSeats.sort((a, b) => a - b);
    } else if (!gameState.convertedArmed && inList) {
        gameState.wolfSeats = gameState.wolfSeats.filter(s => s !== gameState.convertedSeat);
    }
}

// 觉醒石像鬼首夜撤回转化（兼容函数入口；UI 已统一为直接点已选号/【空】取消）
function undoConvert() {
    if (gameState.awakenGargoyleConvertedDay !== gameState.day) return;  // 已跨天，锁死
    gameState.convertedSeat = null;
    gameState.convertedOriginalRole = null;
    gameState.convertedArmed = false;
    gameState.awakenGargoyleConvertedDay = null;
    syncConvertedArmed();
    renderTrackerUI();
}

// ==================== 风声谍影：石像鬼多选盘（一盘点两个，常驻可改选，跨天锁死） ====================
// 两个石像鬼各转一个转化者：多选盘选 2 个目标，第 1 个给座位小的石像鬼、第 2 个给座位大的。
function createFengshengGargoylePad(locked) {
    const picks = gameState.fengshengConvertPicks || [];
    const candidates = convertedCandidates();
    let html = '';
    for (let i = 1; i <= gameState.players; i++) {
        const dis = (locked || !candidates.includes(i) || gameState.deadHistory.has(i) || isUntargetable(i)) ? ' disabled' : '';
        const sel = picks.includes(i) ? ' selected' : '';
        html += `<button class="btn-num btn-multi${sel}"${dis} onclick="toggleFengshengConvert(this, ${i})">${i}</button>`;
    }
    html += `<button class="btn-num btn-num-empty"${locked ? ' disabled' : ''} onclick="clearFengshengConvert()">清空</button>`;
    return html;
}

// 点选 / 取消一名转化目标（最多 2 个；满 2 个再点新号按 FIFO 自动替换最早选的目标，与舞者一致）
function toggleFengshengConvert(btn, num) {
    if (btn.disabled || gameState.day !== 1) return;
    let picks = gameState.fengshengConvertPicks || [];
    const idx = picks.indexOf(num);
    if (idx >= 0) {
        picks.splice(idx, 1);   // 已选 -> 再次点击取消
    } else {
        if (picks.length >= 2) {
            picks.shift();      // 已满 2 个：FIFO 替换最早选的那个
        }
        picks.push(num);
    }
    gameState.fengshengConvertPicks = picks;

    // 同步 fengshengConverted / fengshengConvertedBy：按石像鬼座位顺序映射
    applyFengshengConvertPicks();
    syncFengshengConverted();
    syncFengshengKnife();
    renderTrackerUI();
}

// 把「已选的 2 个目标」按石像鬼座位顺序写进 fengshengConverted/By
function applyFengshengConvertPicks() {
    const picks = gameState.fengshengConvertPicks || [];
    const sorted = (gameState.awakenGargoyleSeats || []).slice().sort((a, b) => a - b);
    // 清掉旧的
    gameState.fengshengConverted = {};
    gameState.fengshengConvertedBy = {};
    picks.forEach((target, i) => {
        const agSeat = sorted[i];
        if (agSeat == null) return;
        gameState.fengshengConverted[target] = roleTextOf(target);
        gameState.fengshengConvertedBy[agSeat] = target;
    });
}

// 清空转化（首夜撤回）
function clearFengshengConvert() {
    if (gameState.day !== 1) return;   // 仅首夜可撤
    gameState.fengshengConvertPicks = [];
    gameState.fengshengConverted = {};
    gameState.fengshengConvertedBy = {};
    syncFengshengConverted();
    syncFengshengKnife();
    renderTrackerUI();
}

// 旧单石像鬼撤回（非风声板子，保留）
function undoFengshengConvert(agSeat) {
    if (gameState.day !== 1) return;   // 仅首夜可撤
    const target = gameState.fengshengConvertedBy[agSeat];
    if (target == null) return;
    delete gameState.fengshengConverted[target];
    delete gameState.fengshengConvertedBy[agSeat];
    syncFengshengConverted();
    syncFengshengKnife();
    renderTrackerUI();
}

// 孤独少女：首夜撤回暗恋对象
function undoLonelyGirlCrush() {
    if (gameState.day !== 1) return;   // 仅首夜可撤
    gameState.lonelyGirlCrush = null;
    gameState.lonelyGirlCrushDay = null;
    renderTrackerUI();
    recalcAutoNightDeaths();
    renderGameStatus();
}

// 觉醒摄梦人：切换是否将梦语者梦语出局（第二夜起）
function toggleAwakenDreamKill() {
    if (gameState.day < 2) return;   // 第二夜起才可
    gameState.awakenDreamKill = !gameState.awakenDreamKill;
    recalcAutoNightDeaths();
    renderTrackerUI();
}

// 环状相邻：1 号与末位号也相邻。返回 seat 左右两个相邻座位。
function adjacentSeats(seat) {
    const n = gameState.players;
    return [((seat - 1 + n - 1) % n) + 1, ((seat - 1 + 1) % n) + 1];
}

// 转化者候选：狼队的左右相邻座次中的好人（首尾环状相接）。
// 风声谍影特化（2石像鬼）：只用两个石像鬼的相邻（隐狼第一晚不入狼队，其周围不算候选）；
//   但隐狼【本身】若恰好是石像鬼的相邻座位，则允许转化（石像鬼见面但不知道隐狼在不在身边）。
// 单觉醒石像鬼（非风声）：用狼队 allWolfSeats 的相邻（石像鬼在狼队里）。
function convertedCandidates() {
    let wolves;
    if (isFengshengBoard()) {
        // 风声谍影：只取两个觉醒石像鬼的相邻
        wolves = (gameState.awakenGargoyleSeats || []).filter(s => !gameState.deadHistory.has(s));
    } else {
        // 单石像鬼：狼队相邻
        wolves = (gameState.allWolfSeats || []);
    }
    const adjSet = new Set();
    wolves.forEach(w => adjacentSeats(w).forEach(a => adjSet.add(a)));
    return Array.from(adjSet)
        .filter(s => {
            if (gameState.deadHistory.has(s)) return false;
            // 不转化石像鬼自己（石像鬼是狼，不能互相/自转化）
            if ((gameState.awakenGargoyleSeats || []).includes(s)) return false;
            // 觉醒隐狼（仅风声板子存在）：石像鬼不知道它在身边，允许转化（需求2）
            if (s === gameState.hiddenWolfSeat && isFengshengBoard()) return true;
            return !isWolfRole(roleTextOf(s));
        })
        .sort((a, b) => a - b);
}

// ==================== 白狼王：白天自爆带走一名玩家 ====================
// 面板内容单独抽出来：勾选（夜晚 / 白天）出局后要能局部刷新成「无法自爆」
function whiteWolfBody() {
    const ww = gameState.whiteWolfSeat;
    let wwOut = !gameState.whiteWolfBlastUsed
        && (gameState.tonightDeaths.has(ww) || (gameState.todayExilePicks && gameState.todayExilePicks.has(ww)));
    let title = gameState.whiteWolfBlastUsed
        ? `自爆带走 ${gameState.whiteWolfBlastTarget}号（点【空】取消）`
        : (wwOut ? '已出局，无法自爆' : '白天自爆带走');
    let body = wwOut
        ? `<div style="font-size:12px; color:#c0392b;">${ww}号已出局，自爆技能不可用</div>`
        : `<div id="tracker-whitewolf" class="num-pad">${createNumPadDay('whiteWolf', [ww], gameState.whiteWolfBlastTarget)}</div>`;
    return `<span class="action-title">💥 [${ww}号 白狼王] ${title}:</span>${body}`;
}

// 觉醒守卫（白天框）：与夜晚框共用同一次发动机会 —— 已在夜晚发动时整盘锁死（含【空】）
function awakenGuardDayPadHtml() {
    const locked = !!gameState.awakenGuardUsed && gameState.awakenGuardPhase === 'night';
    return createNumPadDay('awakenGuardDay', [gameState.awakenGuardLastTarget],
        gameState.awakenGuardTarget, locked, locked);
}

// 夜间死亡名单变化 -> 白狼王面板 + 白天技能盘要跟着置灰（不整页重绘，避免丢失已选项）
function refreshDaySkillPads() {
    let wwBox = document.getElementById('white-wolf-box');
    if (wwBox) wwBox.innerHTML = whiteWolfBody();

    let gd = document.getElementById('tracker-awaken-guard-day');
    if (gd) gd.innerHTML = awakenGuardDayPadHtml();

    let ak = document.getElementById('tracker-awaken-knight');
    if (ak) ak.innerHTML = awakenKnightPadHtml();
}

function resolveWhiteWolfBlast(target) {
    const ww = gameState.whiteWolfSeat;
    if (!ww) return;
    if (gameState.whiteWolfBlastUsed) {
        // 和女巫毒药同一套逻辑：改选另一个号码就换掉带走的目标
        if (gameState.whiteWolfBlastTarget === target) return;
        unmarkDayDeath(gameState.whiteWolfBlastTarget);
    } else {
        gameState.whiteWolfBlastUsed = true;
        // 记下自爆发生的那一天：战报只报当天（自爆是一次性事件，不能之后每天重复出现）
        gameState.whiteWolfBlastDay = gameState.day;
        markDayDeath(ww, 'selfBlast');
    }
    gameState.whiteWolfBlastTarget = target;
    markDayDeath(target, 'blast');
    renderGameStatus();
    refreshShootPanels();
    renderTrackerUI();
}

function undoWhiteWolfBlast() {
    const ww = gameState.whiteWolfSeat;
    if (!ww || !gameState.whiteWolfBlastUsed) return;
    unmarkDayDeath(ww);
    unmarkDayDeath(gameState.whiteWolfBlastTarget);
    gameState.whiteWolfBlastUsed = false;
    gameState.whiteWolfBlastTarget = null;
    gameState.whiteWolfBlastDay = null;
    renderGameStatus();
    refreshShootPanels();
    renderTrackerUI();
}

// ==================== 觉醒骑士：独立决斗 ====================
// 决斗盘：每名玩家只能被决斗一次，自己不能选自己；
// 决斗到好人后技能终止 —— 此时把整个盘置灰（只留【空】能点），
// 这样法官误触后还能按【空】撤销重来，而不是对着一段文字干瞪眼。
function awakenKnightPadHtml() {
    let dueled = Array.from(gameState.awakenKnightDueled || []);
    let ex = gameState.awakenKnightStopped
        ? Array.from({ length: gameState.players }, (_, i) => i + 1)
        : [gameState.awakenKnightSeat].concat(dueled);
    return createNumPadDay('awakenKnight', ex);
}

// 戳到狼（含被挽歌幻象顶掉、被觉醒守护抵消的情况）-> 一律算戳中狼，遗言后入夜；
// 戳到好人 -> 觉醒骑士与对方同时出局，继续白天流程
// 一次决斗记两条线：awakenKnightLastDuel（撤销用）+ awakenKnightDayDuels（战报要逐条汇报）
function recordAwakenKnightDuel(rec) {
    gameState.awakenKnightLastDuel = rec;
    if (!gameState.awakenKnightDayDuels) gameState.awakenKnightDayDuels = [];
    let i = gameState.awakenKnightDayDuels.findIndex(x => x.target === rec.target);
    if (i >= 0) gameState.awakenKnightDayDuels.splice(i, 1);   // 同一目标再戳：覆盖原记录，不产生重复行
    gameState.awakenKnightDayDuels.push(rec);
}
function resolveAwakenKnightDuel(target) {
    const ak = gameState.awakenKnightSeat;
    if (!ak) return;
    if (!gameState.awakenKnightDueled) gameState.awakenKnightDueled = new Set();
    if (gameState.awakenKnightDueled.has(target)) return;   // 每名玩家只能被决斗一次
    gameState.awakenKnightDueled.add(target);

    // 【规则】觉醒守护是「先结算死亡、再结算盾」：
    // 被守护的人照样可以被决斗、出局也照常结算，只是盾会把属于他自己的那次出局抵消掉。
    // 盾只保护被守护者本人，**不保护决斗他的觉醒骑士** —— 所以戳好人时骑士照常牺牲。
    const role = effectiveRoleOf(target);
    const targetShielded = isAbsolutelyImmune(target);

    if (isWolfRole(role)) {
        const abVoidedBefore = !!gameState.awakenBeautyVoided;   // 戳之前幻象是不是就已经耗尽了
        markDayDeath(target, 'duel');   // 被守护者会被盾挡掉（先死亡、后盾）
        // 目标若是觉醒狼美人，会被挽歌幻象顶掉 —— 实际出局的是「被魅惑者」。
        // 【规则】不管这次出局最后落在谁身上，戳到的就是一头狼 —— 一律算戳中狼：入夜。
        let replaceBy = (!targetShielded && !gameState.todayExilePicks.has(target) && awakenBeautyReplacementActive())
            ? gameState.awakenBeautyCharmed : null;
        // 【规则】挽歌幻象本欲把这次出局顶给被魅惑者，但被魅惑者正被觉醒守护 -> 替代被盾吃掉：
        //        两人都没出局，可幻象就此耗尽（她本人还在场，之后放逐投票照样能把她投出去）。
        let replaceVoided = !targetShielded && !replaceBy && !abVoidedBefore && !!gameState.awakenBeautyVoided;
        // 只要戳的是狼就入夜 —— 被幻象顶掉、被盾吃掉、连她自己被盾保住，统统照入夜
        recordAwakenKnightDuel({ target, role, isWolf: true, replaceBy, targetShielded, voided: replaceVoided });
        gameState.awakenKnightNotice = replaceBy
            ? `<span style="color:#27ae60;">✅ 决斗 ${target}号（${role}）→ 被挽歌幻象替代，${replaceBy}号代其出局；仍算戳中狼，<b>入夜</b></span>`
            : replaceVoided
                ? `<span style="color:#2980b9;">🛡️ 决斗 ${target}号（${role}）→ 挽歌幻象本应由 ${gameState.awakenBeautyCharmed}号 代其出局，但 ${gameState.awakenBeautyCharmed}号 被觉醒守护抵消（未出局）；她本人也没出局，仍算戳中狼，<b>入夜</b></span>`
                : targetShielded
                    ? `<span style="color:#2980b9;">🛡️ 决斗 ${target}号（${role}）→ 狼人的出局被觉醒守护抵消，未出局；仍算戳中狼，<b>入夜</b></span>`
                    : `<span style="color:#27ae60;">✅ 决斗 ${target}号（${role}）→ 狼人出局，遗言后入夜</span>`;
    } else {
        markDayDeath(target, 'duel');   // 被守护者会被盾挡掉（先死亡、后盾）
        markDayDeath(ak, 'duel');
        // 觉醒骑士自己若是被绝对守护，他不会真的出局 —— 提示不能照抄"双方同时出局"
        let knightOut = gameState.todayExilePicks.has(ak);
        gameState.awakenKnightStopped = true;   // 决斗到好人 -> 决斗技能终止
        recordAwakenKnightDuel({ target, role, isWolf: false, knightGuarded: !knightOut, targetShielded });
        gameState.awakenKnightNotice = knightOut
            ? (targetShielded
                ? `<span style="color:#e67e22;">💀 决斗 ${target}号（${role}）→ 对方被觉醒守护抵消（未出局）；觉醒骑士牺牲出局，技能终止，继续白天</span>`
                : `<span style="color:#c0392b;">💀 决斗 ${target}号（${role}）→ 好人，双方同时出局，继续白天</span>`)
            : (targetShielded
                ? `<span style="color:#2980b9;">🛡️ 决斗 ${target}号（${role}）→ 双方都被绝对守护，均未出局（技能仍终止），继续白天</span>`
                : `<span style="color:#c0392b;">💀 决斗 ${target}号（${role}）→ 好人，对方出局；觉醒骑士受绝对守护未出局，继续白天</span>`);
    }
    renderGameStatus();
    refreshShootPanels();
    renderTrackerUI();
}

function updateAwakenKnightNotice(html) {
    gameState.awakenKnightNotice = html || '';
    let box = document.getElementById('awaken-knight-notice');
    if (box) box.innerHTML = html || '';
}

// ==================== 技能防误触：一次性技能都提供「取消」重选 ====================
// 统一约定：凡是点了就锁定、无法更改的技能，都要带一个 ↩ 取消 按钮
function cancelAwakenGuard() {
    if (!gameState.awakenGuardUsed) return;
    gameState.awakenGuardUsed = false;
    gameState.awakenGuardTarget = null;
    gameState.awakenGuardPhase = null;
    renderTrackerUI();
    recalcAutoNightDeaths();
}

function cancelAwakenWKGrant() {
    if (!gameState.awakenWolfKingGranted || awakenWKGrantLocked()) return;
    gameState.awakenWolfKingClaws += 1;      // 把亲传出去的那次爪收回来
    gameState.awakenWolfKingGranted = null;
    gameState.awakenWolfKingGrantDay = null;
    renderTrackerUI();
}

// 觉醒狼王的第 idx 次爪击选定目标
function resolveAwakenWKShot(idx, val) {
    if (!gameState.awakenWolfKingShots) gameState.awakenWolfKingShots = [];
    let shots = gameState.awakenWolfKingShots;
    if (shots[idx]) unmarkDayDeath(shots[idx]);      // 先撤销这次爪击原来的目标
    shots[idx] = (val === '无' || val === null) ? null : parseInt(val);
    if (shots[idx]) markDayDeath(shots[idx], 'gun');
    renderGameStatus();
    refreshShootPanels();
}

function cancelAwakenBeautyIllusion() {
    if (!gameState.awakenBeautyIllusionUsed) return;
    if (gameState.awakenBeautySaved) return;   // 已用尽 -> 永久失效，任何入口都不能还原
    gameState.awakenBeautyIllusionUsed = false;
    gameState.awakenBeautyCharmed = null;
    gameState.awakenBeautyLastDay = null;
    gameState.awakenBeautyVoided = false;      // 「替代被盾抵消」的记录一并作废，幻象恢复可用
    renderTrackerUI();
}

function cancelAwakenKnightDuel() {
    const d = gameState.awakenKnightLastDuel;
    const dueled = gameState.awakenKnightDueled;
    const hasLock = (dueled && dueled.size > 0) || gameState.awakenKnightStopped;
    if (!d && !hasLock) return;

    // 撤销「最后一次决斗」的出局记录（更早的决斗记录保留）
    if (d) {
        unmarkDayDeath(d.target);
        if (!d.isWolf) unmarkDayDeath(gameState.awakenKnightSeat);
        if (d.replaceBy) unmarkDayDeath(d.replaceBy);   // 被挽歌幻象顶掉时，代她出局的是被魅惑者
        // 这一次决斗把挽歌幻象「盾抵消」掉了 -> 撤销时幻象要恢复成可用
        if (d.voided) gameState.awakenBeautyVoided = false;
        if (gameState.awakenKnightDayDuels) {
            let i = gameState.awakenKnightDayDuels.findIndex(x => x.target === d.target);
            if (i >= 0) gameState.awakenKnightDayDuels.splice(i, 1);
        }
    }
    // 【关键】不管撤的是哪一次，「已决斗过」的锁定必须整体解开。
    // 否则戳过的号码会永远灰着，法官再也没有入口把盘恢复成可点
    //（用户报："戳过一遍戳过的就灰了按空恢复不了"）。
    gameState.awakenKnightDueled = new Set();
    gameState.awakenKnightStopped = false;
    gameState.awakenKnightLastDuel = null;
    gameState.awakenKnightNotice = d
        ? '<span style="color:#7f8c8d;">↩ 已撤销上一次决斗，决斗盘恢复可点（前面的决斗记录保留）</span>'
        : '<span style="color:#7f8c8d;">↩ 已解除决斗锁定，可以重新决斗（已结算的出局记录不受影响）</span>';
    renderGameStatus();
    refreshShootPanels();
    renderTrackerUI();
}

// ==================== 狼美人：白天出局时恋人殉情 ====================
// 夜里出局的殉情在 recalcAutoNightDeaths 里结算，这里只补白天
let _syncingLover = false;
function syncBeautyLoverDay() {
    if (_syncingLover) return;
    const wb = gameState.beautySeat, lover = gameState.beautyCharmed;
    if (!wb || !lover) return;
    _syncingLover = true;
    try {
        let wbDayDead = gameState.todayExilePicks && gameState.todayExilePicks.has(wb);
        let cause = deathCauseOf(wb);
        if (wbDayDead && cause !== 'duel') {   // 被骑士决斗扎死：技能失效
            markDayDeath(lover, 'lover');
        } else if (gameState.dayCause && gameState.dayCause[lover] === 'lover') {
            unmarkDayDeath(lover);
        }
    } finally { _syncingLover = false; }
}

// ==================== 觉醒狼美人：白天出局同样由被魅惑者替代 ====================
// 夜间出局的「替代」在 recalcAutoNightDeaths 里结算；白天出局（被放逐 / 被枪击 /
// 决斗 / 被白狼王自爆带走）以及法官手勾夜间倒牌，都由这里补齐，
// 保证「首次出局由被魅惑者替代」无论白天黑夜都生效。
// 【关键】替代正生效在哪个框 —— 由出局框现状反推，不做一次性锁死。
// 真正"用掉一次幻象"是在 advanceDay 换天结算时才固化到 awakenBeautySaved。
function awakenBeautyReplacementBox() {
    const lover = gameState.awakenBeautyCharmed;
    if (!lover) return null;
    if (gameState.todayExilePicks && gameState.todayExilePicks.has(lover)
        && gameState.dayCause && gameState.dayCause[lover] === 'replace') return 'day';
    if (gameState.tonightDeaths && gameState.tonightDeaths.has(lover)
        && gameState.nightCause && gameState.nightCause[lover] === 'replace') return 'night';
    return null;
}

function awakenBeautyReplacementActive() {
    return awakenBeautyReplacementBox() !== null;
}

// 撤回当前挂在「被魅惑者」身上的替代出局（白天放逐框 / 夜间倒牌两条路径都会清）。
// 换魅惑对象、点【空】重置、以及"同一个框里改主意要记她本人出局"都复用它，保证不留半截状态。
function withdrawAwakenBeautyReplacement() {
    const lover = gameState.awakenBeautyCharmed;
    if (!lover || !awakenBeautyReplacementActive()) return;
    if (gameState.todayExilePicks && gameState.todayExilePicks.has(lover)) {
        unmarkDayDeath(lover);
        if (gameState.autoExilePicks) gameState.autoExilePicks.delete(lover);
    }
    if (gameState.manualNightDeaths) gameState.manualNightDeaths.delete(lover);
    setNightDeath(lover, false);
    if (gameState.nightCause) delete gameState.nightCause[lover];
}

let _syncingAwakenBeauty = false;
function syncAwakenBeautyDay() {
    if (_syncingAwakenBeauty) return;
    const ab = gameState.awakenBeautySeat, lover = gameState.awakenBeautyCharmed;
    if (!ab || !lover) return;
    if (!gameState.awakenBeautyIllusionUsed || awakenBeautySpent()) return;

    _syncingAwakenBeauty = true;
    try {
        // 【幻象一生只顶替一次，而且同一个框里只顶替一次】
        // 若替代此刻已经生效，说明这次顶替名额已经用掉 —— 法官再点她，就是明确要记她本人出局：
        //   · 替代同一个框里（放逐框点两次 / 倒牌框勾两次）→ 撤回替代，"改主意：不是替代，是她本人出局"
        //   · 替代在另一个框（夜里被刀已由 X 号顶掉，白天又被放逐）→ 两边都算数，都留下
        const box = awakenBeautyReplacementBox();
        if (box) {
            const sheInDay = !!(gameState.todayExilePicks && gameState.todayExilePicks.has(ab));
            const sheInNight = !!(gameState.tonightDeaths && gameState.tonightDeaths.has(ab));
            if ((box === 'day' && sheInDay) || (box === 'night' && sheInNight)) {
                withdrawAwakenBeautyReplacement();
            }
            return;
        }
        // A. 白天出局：放逐框被勾上（含投票自动预选 / 枪击 / 决斗 / 自爆带走）
        if (gameState.todayExilePicks && gameState.todayExilePicks.has(ab)) {
            unmarkDayDeath(ab);
            if (gameState.autoExilePicks) gameState.autoExilePicks.delete(ab);
            if (isAbsolutelyImmune(lover)) {
                // 【规则】被魅惑者正被觉醒守护 -> 替代被盾吃掉：谁都没出局，但幻象就此耗尽。
                // 她本人也没出局（这次出局被顶掉了），所以放逐框照样能点，投票能把她投出去。
                gameState.awakenBeautyVoided = true;
            } else {
                markDayDeath(lover, 'replace');
            }
            return;
        }
        // B. 法官手勾「夜晚倒牌」：自动刀 / 毒已由 recalcAutoNightDeaths 处理，这里补手动勾选
        if (gameState.manualNightDeaths && gameState.manualNightDeaths.has(ab)) {
            gameState.manualNightDeaths.delete(ab);
            setNightDeath(ab, false);
            if (isAbsolutelyImmune(lover)) {
                // 同上：替代被觉醒守护吃掉，幻象耗尽，她本人还在场
                gameState.awakenBeautyVoided = true;
                return;
            }
            setNightDeath(lover, true);
            gameState.manualNightDeaths.add(lover);
            // 死因必须记成 replace：否则被替代者会被当成"正常死亡"可以翻牌开枪，
            // 而且 awakenBeautyReplacementActive() 会判成 false、幻象永远消耗不掉（可无限次替代）
            if (!gameState.nightCause) gameState.nightCause = {};
            gameState.nightCause[lover] = 'replace';
            return;
        }
    } finally { _syncingAwakenBeauty = false; }
}

// ==================== 神狼组：通用狼队入队/带刀规则 ====================
// 支持：
//   · 'lone'（宿命交锋组）：永不与小狼见面，仅在成为全场唯一存活狼（孤狼）后带刀
//   · 'after_one_wolf_dead'（宿命制衡组）：普狼出局 >= 1 只后并入狼队，与剩余小狼见面一起带刀
//   · 独立手动选出的传统「隐狼」（未配规则时）：默认孤狼带刀
function syncGroupWolfRules() {
    const rules = gameState.wolfJoinRules || {};
    const plainWolves = gameState.plainWolfSeats || [];
    const deadPlainCount = plainWolves.filter(w => gameState.deadHistory.has(w)).length;

    const setInWolfSeats = (seat, armed) => {
        const inList = gameState.wolfSeats.includes(seat);
        if (armed && !inList) {
            gameState.wolfSeats.push(seat);
            gameState.wolfSeats.sort((a, b) => a - b);
        } else if (!armed && inList) {
            gameState.wolfSeats = gameState.wolfSeats.filter(x => x !== seat);
        }
    };

    Object.keys(rules).forEach(k => {
        const seat = parseInt(k);
        const rule = rules[k];
        if (!seat) return;
        const othersAlive = (gameState.allWolfSeats || [])
            .filter(w => w !== seat && !gameState.deadHistory.has(w)).length;
        let armed = false;
        if (rule === 'after_one_wolf_dead') {
            armed = deadPlainCount >= 1 || plainWolves.length === 0 || othersAlive === 0;
        } else if (rule === 'lone') {
            armed = othersAlive === 0;
        }
        setInWolfSeats(seat, armed);
        if (seat === gameState.gargoyleSeat) gameState.gargoyleArmed = armed;
        if (seat === gameState.plainHiddenWolfSeat) gameState.plainHiddenWolfArmed = armed;
    });

    // 手动勾选独立「隐狼」（未走神狼组）时，默认孤狼带刀
    const phw = gameState.plainHiddenWolfSeat;
    if (phw && !rules[phw]) {
        const othersAlive = (gameState.allWolfSeats || [])
            .filter(w => w !== phw && !gameState.deadHistory.has(w)).length;
        gameState.plainHiddenWolfArmed = othersAlive === 0;
        setInWolfSeats(phw, gameState.plainHiddenWolfArmed);
    }
}

// ==================== 血月使徒 & 梦魇：技能封印 / 恐惧判定 ====================
function isBloodMoonSealedTonight() {
    return gameState.bloodMoonSealNight != null && gameState.day === gameState.bloodMoonSealNight;
}

function isNightmareFeared(seat) {
    return seat != null && gameState.nightmareSeat != null
        && !gameState.deadHistory.has(gameState.nightmareSeat)
        && gameState.nightmareTonight === seat;
}

function isNightmareWolfBlocked() {
    return gameState.nightmareSeat != null
        && !gameState.deadHistory.has(gameState.nightmareSeat)
        && gameState.nightmareTonight != null
        && campOf(gameState.nightmareTonight) === 'wolf';
}

// 某座位当夜的技能是否被禁用（被梦魇恐惧，或血月封印当晚的好人阵营）
function isNightSkillDisabled(seat) {
    if (seat == null) return false;
    if (isNightmareFeared(seat)) return true;
    if (isBloodMoonSealedTonight() && campOf(seat) !== 'wolf') return true;
    return false;
}

function nightSkillDisabledBanner(seat) {
    if (isNightmareFeared(seat)) {
        return `<div style="color:#c0392b; font-size:12px; font-weight:bold; margin-top:4px;">😱 已被梦魇恐惧，今夜技能失效</div>`;
    }
    if (isBloodMoonSealedTonight() && campOf(seat) !== 'wolf') {
        return `<div style="color:#8e44ad; font-size:12px; font-weight:bold; margin-top:4px;">🌑 血月封印生效，今夜好人技能全部失效</div>`;
    }
    return '';
}

// ==================== 血月使徒：白天自爆 & 最后1狼放逐额外存活 ====================
function bloodMoonBody() {
    const s = gameState.bloodMoonSeat;
    if (!s) return '';
    const blastedToday = gameState.bloodMoonBlastDay === gameState.day;
    const lockedByOtherOut = !blastedToday && (
        gameState.deadHistory.has(s) || gameState.tonightDeaths.has(s)
        || (gameState.todayExilePicks && gameState.todayExilePicks.has(s))
    );
    const extraNotice = gameState.bloodMoonPendingOut
        ? `<div style="color:#8e44ad; font-size:12px; font-weight:bold; margin-top:6px;">🌑 作为最后一名被放逐的狼人，额外存活至下一个白天天亮后出局</div>`
        : '';
    return `
    <span class="action-title">🌑 [${s}号 血月使徒] 白天自爆（封印今晚全部好人技能）:</span>
    <div style="margin-top:4px;">
        <button type="button" class="btn-num${blastedToday ? ' selected' : ''}" style="width:auto; padding:6px 12px;"${lockedByOtherOut ? ' disabled' : ''} onclick="toggleBloodMoonBlast()">
            ${blastedToday ? '💥 已自爆：今晚封印全部好人技能（再次点击取消）' : '💥 发动自爆（封印今晚全部好人技能）'}
        </button>
    </div>
    ${extraNotice}
    <small style="color:#7f8c8d; font-size:12px;">自爆后直接入夜且当晚好人技能全被封印；若作为最后1狼被放逐，额外存活至下一白天天亮后出局</small>`;
}

function refreshBloodMoonBox() {
    const box = document.getElementById('blood-moon-box');
    if (box) box.innerHTML = bloodMoonBody();
}

function toggleBloodMoonBlast() {
    const s = gameState.bloodMoonSeat;
    if (!s) return;
    if (gameState.bloodMoonBlastDay === gameState.day) {
        gameState.bloodMoonBlastDay = null;
        gameState.bloodMoonSealNight = null;
        unmarkDayDeath(s);
    } else {
        // 自爆不是放逐，若误触发了放逐额外存活一并清除
        if (gameState.bloodMoonPendingOut && gameState.bloodMoonOutDay === gameState.day) {
            gameState.bloodMoonPendingOut = false;
            gameState.bloodMoonOutDay = null;
        }
        gameState.bloodMoonBlastDay = gameState.day;
        gameState.bloodMoonSealNight = gameState.day + 1;
        markDayDeath(s, 'selfBlast');
    }
    refreshBloodMoonBox();
    renderGameStatus();
}

// 判定血月使徒本日被放逐时，是否为「最后一名被放逐出局的狼人」
function checkBloodMoonLastWolfExile(seat) {
    const bm = gameState.bloodMoonSeat;
    if (!bm || seat !== bm) return false;
    // 自爆/决斗/枪击等非放逐死因不触发
    const c = gameState.dayCause && gameState.dayCause[bm];
    if (c && c !== 'exile') return false;
    // 除血月使徒外，其余狼全部已出局（历史死亡 / 昨夜倒牌 / 今日已出局）
    const othersAlive = (gameState.allWolfSeats || []).filter(w => {
        if (w === bm) return false;
        if (gameState.deadHistory.has(w)) return false;
        if (gameState.tonightDeaths && gameState.tonightDeaths.has(w)) return false;
        if (gameState.todayExilePicks && gameState.todayExilePicks.has(w) && !isAbsolutelyImmune(w)) return false;
        return true;
    });
    if (othersAlive.length === 0) {
        gameState.bloodMoonPendingOut = true;
        gameState.bloodMoonOutDay = gameState.day;
        refreshBloodMoonBox();
        return true;
    }
    return false;
}

function cancelBloodMoonPendingIfToday() {
    if (gameState.bloodMoonPendingOut && gameState.bloodMoonOutDay === gameState.day) {
        gameState.bloodMoonPendingOut = false;
        gameState.bloodMoonOutDay = null;
        refreshBloodMoonBox();
    }
}
