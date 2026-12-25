// ==================== 死亡盘、警长竞选、警徽流、放逐投票与平票 PK ====================

function handleSheriffResultChange(val) {
    if (val === 'postpone' || val === 'swallow' || val === '') {
        gameState.sheriff = null;
    } else {
        gameState.sheriff = parseInt(val);
    }
    updateBadgeBox();
}

function createDeathNumPad(type) {
    let html = "";
    for (let i = 1; i <= gameState.players; i++) {
        if (gameState.deadHistory.has(i)) continue;
        // 白猫（含隐狼模仿的白猫）翻牌「额外存活」期间：倒牌号码盘仍保留按钮（选中态），
        // 便于法官取消勾选撤回翻牌（isUntargetable 只用于技能指定，不该让倒牌按钮消失）
        const isWhiteCatPending = (gameState.whiteCatSeat === i && gameState.whiteCatPendingOut)
            || (hwIsWhiteCat() && gameState.hiddenWolfSeat === i && gameState.hiddenWolfWhiteCatPendingOut);
        if (isUntargetable(i) && !isWhiteCatPending) continue;
        let pre = (type === 'night' && gameState.tonightDeaths.has(i))
               || (type === 'day' && gameState.todayExilePicks && gameState.todayExilePicks.has(i));
        html += `<button class="btn-num btn-multi btn-death-${type}${pre ? ' selected' : ''}" id="btn-death-${type}-${i}" onclick="toggleDeathBtn(this, '${type}', ${i})">${i}</button>`;
    }
    html += `<button class="btn-num btn-num-empty" onclick="clearDeathBtns('${type}')">平安</button>`;
    return html;
}

function toggleDeathBtn(btn, type, num) {
    // 觉醒守卫的觉醒守护：夜里不会以任何方式出局
    // 白天放逐框【允许】勾选记录（票型照记），但不会真的出局
    if (type === 'night' && isAbsolutelyImmune(num)) {
        btn.classList.remove('selected');
        return;
    }
    btn.classList.toggle('selected');
    if (type === 'night') {
        if (btn.classList.contains('selected')) {
            gameState.tonightDeaths.add(num);
            gameState.manualNightDeaths.add(num);
        } else {
            gameState.tonightDeaths.delete(num);
            gameState.manualNightDeaths.delete(num);
        }
        syncAwakenBeautyDay();   // 手勾觉醒狼美人倒牌 -> 首次出局仍由被魅惑者替代
        updateDaytimeLinks();
    } else {
        if (!gameState.todayExilePicks) gameState.todayExilePicks = new Set();
        if (!gameState.dayCause) gameState.dayCause = {};
        if (btn.classList.contains('selected')) {
            gameState.todayExilePicks.add(num);
            // 手动勾选即放逐；已被标记成决斗/枪击的死因不要覆盖
            if (!gameState.dayCause[num]) gameState.dayCause[num] = 'exile';
        } else {
            gameState.todayExilePicks.delete(num);
            if (gameState.dayCause[num] === 'exile') delete gameState.dayCause[num];
        }
    }
    // 狼美人白天出局 -> 恋人殉情（被骑士决斗扎死则失效）
    // 觉醒狼美人白天出局 -> 首次仍由被魅惑者替代出局
    if (type === 'day') { syncBeautyLoverDay(); syncAwakenBeautyDay(); }
    // 白猫：勾选出局【立即】翻牌免死（夜晚倒牌/白天放逐都即时显示翻牌框）；取消勾选则撤回
    if (gameState.whiteCatSeat && num === gameState.whiteCatSeat) {
        if (btn.classList.contains('selected')) flipWhiteCat(num, type);
        else unflipWhiteCat();
        renderTrackerUI();
    }
    // 隐狼模仿白猫：勾选出局【立即】翻牌免死；取消勾选则撤回
    if (hwIsWhiteCat() && num === gameState.hiddenWolfSeat) {
        if (btn.classList.contains('selected')) flipHwWhiteCat(num, type);
        else unflipHwWhiteCat();
        renderTrackerUI();
    }
    // 血月使徒：白天被放逐且为最后1狼 -> 额外存活到下一白天天亮后
    if (type === 'day' && gameState.bloodMoonSeat && num === gameState.bloodMoonSeat) {
        if (btn.classList.contains('selected')) checkBloodMoonLastWolfExile(num);
        else cancelBloodMoonPendingIfToday();
    }
    refreshBloodMoonBox();
    refreshDaySkillPads();   // 出局名单变化：白狼王 / 觉醒守卫 / 觉醒骑士 面板同步
    renderGameStatus();   // 勾选出局可能直接触发结算
    // 白天放逐同样要翻牌开枪，出局名单变了就得重建枪击面板
    refreshShootPanels();
    refreshFoolPanel();   // 愚者被勾选为白天出局时要弹确认框
}

function clearDeathBtns(type) {
    document.querySelectorAll(`.btn-death-${type}`).forEach(b => b.classList.remove('selected'));
    if (type === 'night') {
        gameState.tonightDeaths.clear();
        if (gameState.manualNightDeaths) gameState.manualNightDeaths.clear();
        if (gameState.autoNightDeaths) gameState.autoNightDeaths.clear();
        updateDaytimeLinks();
    } else {
        if (gameState.todayExilePicks) gameState.todayExilePicks.clear();
        if (gameState.autoExilePicks) gameState.autoExilePicks.clear();
    }
    // 血月使徒：清空白天出局勾选时撤销当日额外存活标记
    if (type === 'day') {
        cancelBloodMoonPendingIfToday();
        refreshBloodMoonBox();
    }
    // 白猫：清空出局勾选时同步撤销翻牌（若尚未正式退场）
    if (gameState.whiteCatSeat && gameState.whiteCatPendingOut
        && !gameState.deadHistory.has(gameState.whiteCatSeat)) {
        unflipWhiteCat();
        renderTrackerUI();
    }
    // 隐狼模仿白猫：清空出局勾选时同步撤销翻牌
    if (hwIsWhiteCat() && gameState.hiddenWolfWhiteCatPendingOut
        && !gameState.deadHistory.has(gameState.hiddenWolfSeat)) {
        unflipHwWhiteCat();
        renderTrackerUI();
    }
    renderGameStatus();
    refreshShootPanels();
    refreshFoolPanel();
}

function updateDaytimeLinks() {
    let dayAlive = getDaytimeAlivePlayers();
    document.querySelectorAll('#vote-exile-list .vote-row').forEach(row => {
        let select = row.querySelector('.vote-target');
        let currentTarget = select.value;
        select.innerHTML = dayAlive.map(c => `<option value="${c}号">${c}号</option>`).join('');
        if (dayAlive.map(c => `${c}号`).includes(currentTarget)) select.value = currentTarget;

        let votersBox = row.querySelector('.voters-box');
        let checked = Array.from(votersBox.querySelectorAll('input:checked')).map(cb => cb.value);
        votersBox.innerHTML = dayAlive.map(v => 
            `<label><input type="checkbox" value="${v}" class="voter-cb" ${checked.includes(v.toString())?'checked':''} onchange="autoCalculateExilePk()"> ${v}</label>`
        ).join('');
    });

    // 投票人复选框被整体重建后，愚者【翻牌丧失投票权】的置灰会被一并抹掉，
    // 必须在这里补回（否则勾一次夜间死亡就能把愚者的投票权"还"回来）
    updateVoteRowsForFool();

    document.querySelectorAll('.btn-death-day').forEach(btn => {
        let num = parseInt(btn.textContent);
        if (gameState.tonightDeaths.has(num)) {
            btn.disabled = true;
            btn.classList.remove('selected');
            btn.style.opacity = '0.25';
            btn.style.cursor = 'not-allowed';
            btn.title = "昨夜已死亡，不能重复出局";
        } else if (isAbsolutelyImmune(num)) {
            // 被觉醒守护：票型可以照记，但不会真的出局
            btn.disabled = false;
            btn.style.opacity = '1';
            btn.style.cursor = 'pointer';
            btn.title = "被觉醒守护：可记录放逐，但不会出局";
        } else {
            btn.disabled = false;
            btn.style.opacity = '1';
            btn.style.cursor = 'pointer';
            btn.title = "";
        }
    });

    // 出局名单变了：白狼王自爆面板 + 觉醒守卫 / 觉醒骑士的白天技能盘同步置灰
    refreshDaySkillPads();

    if (document.getElementById('exile-pk-panel')) autoCalculateExilePk();
}

// 【完美修复】：智能继承上一次未退水的候选人，且剔除死人
function createSheriffUpCheckboxes() {
    let alive = getSheriffStageAlivePlayers();
    
    // 如果有继承下来的名单（代表昨天推迟了）
    if (gameState.pendingSheriffCandidates && gameState.pendingSheriffCandidates.length > 0) {
        // 只保留还活着的继承人
        let inherited = gameState.pendingSheriffCandidates.filter(c => alive.includes(c));
        // 将他们渲染出来，并且默认打上勾（checked）
        return inherited.map(i => `<label><input type="checkbox" class="cb-up" value="${i}" checked onchange="onSheriffUpChange()"> ${i}</label>`).join('');
    }

    // 如果是正常的第一天，渲染全体活人
    return alive.map(i => `<label><input type="checkbox" class="cb-up" value="${i}" onchange="onSheriffUpChange()"> ${i}</label>`).join('');
}

function onSheriffUpChange() {
    let checkedUps = Array.from(document.querySelectorAll('.cb-up:checked')).map(cb => parseInt(cb.value));
    let downContainer = document.getElementById('sheriff-down-container');
    if (!downContainer) return;
    
    let currentlyCheckedDown = Array.from(document.querySelectorAll('.cb-down:checked')).map(cb => parseInt(cb.value));

    if (checkedUps.length === 0) {
        downContainer.innerHTML = `<span style="font-size:12px; color:#7f8c8d;">请先勾选警上</span>`;
    } else {
        downContainer.innerHTML = checkedUps.map(num => {
            let isChecked = currentlyCheckedDown.includes(num) ? 'checked' : '';
            return `<label><input type="checkbox" class="cb-down" value="${num}" ${isChecked} onchange="onSheriffDownChange()"> ${num}</label>`;
        }).join('');
    }
    refreshSheriffVoteOptions();
}

function onSheriffDownChange() { refreshSheriffVoteOptions(); }

function getSheriffCandidates() {
    let up = Array.from(document.querySelectorAll('.cb-up:checked')).map(cb => parseInt(cb.value));
    let down = Array.from(document.querySelectorAll('.cb-down:checked')).map(cb => parseInt(cb.value));
    return up.filter(x => !down.includes(x));
}

function isPostponedSheriffElection() {
    return gameState.day > 1 || !!(gameState.pendingSheriffCandidates && gameState.pendingSheriffCandidates.length > 0);
}

function getSheriffVoters() {
    let all = getSheriffStageAlivePlayers();
    // 狼自爆延迟警徽到下一天：退水完成后直接由所有台下存活玩家投票（含本轮退水者）
    if (isPostponedSheriffElection()) {
        let candidates = getSheriffCandidates();
        return all.filter(x => !candidates.includes(x));
    }
    let up = Array.from(document.querySelectorAll('.cb-up:checked')).map(cb => parseInt(cb.value));
    return all.filter(x => !up.includes(x)); 
}

function refreshSheriffVoteOptions() {
    let candidates = getSheriffCandidates();
    let voters = getSheriffVoters();

    let candSelect = document.getElementById('select-sheriff-winner');
    if (candSelect) {
        let oldVal = candSelect.value;
        candSelect.innerHTML = `<option value="">-- 等待投票确定 --</option>` + 
            candidates.map(c => `<option value="${c}">${c}号玩家</option>`).join('') +
            `<option disabled>──────────</option>` +
            `<option value="postpone">⏭️ 推迟竞选至明天 (自爆)</option>` +
            `<option value="swallow">💥 吞警徽/流失 (双爆/单爆)</option>`;
        
        if (oldVal === 'postpone' || oldVal === 'swallow' || candidates.includes(parseInt(oldVal))) {
            candSelect.value = oldVal;
        }
    }

    document.querySelectorAll('#vote-sheriff-list .vote-row').forEach(row => {
        let select = row.querySelector('.vote-target');
        let selVal = select.value;
        select.innerHTML = candidates.map(c => `<option value="${c}号">${c}号</option>`).join('');
        select.value = selVal;

        let votersBox = row.querySelector('.voters-box');
        let checked = Array.from(votersBox.querySelectorAll('input:checked')).map(c => c.value);
        votersBox.innerHTML = voters.map(v => `<label><input type="checkbox" value="${v}" class="voter-cb" ${checked.includes(v.toString())?'checked':''} onchange="autoCalculateSheriffWinner()"> ${v}</label>`).join('');
    });

    autoCalculateSheriffWinner();
}

function addSheriffVoteRow() {
    const container = document.getElementById('vote-sheriff-list');
    let candidates = getSheriffCandidates();
    let voters = getSheriffVoters();

    if (candidates.length === 0) {
        alert("暂无候选人！请先勾选警上候选人。"); return;
    }

    let targetOptions = candidates.map(c => `<option value="${c}号">${c}号</option>`).join('');
    let voterCheckboxes = voters.map(v => `<label><input type="checkbox" value="${v}" class="voter-cb" onchange="autoCalculateSheriffWinner()"> ${v}</label>`).join('');

    let rowId = nextVoteRowId('sheriff');
    let html = `
    <div id="${rowId}" class="vote-row">
        <div style="display:flex; align-items:center; gap:5px; margin-bottom:5px;">
            <span style="font-size:13px; font-weight:bold; color:#d35400;">投给:</span>
            <select class="custom-select vote-target" onchange="autoCalculateSheriffWinner()">${targetOptions}</select>
            <button type="button" class="btn-del" onclick="document.getElementById('${rowId}').remove(); autoCalculateSheriffWinner();">×</button>
        </div>
        <div class="voters-box">${voterCheckboxes}</div>
    </div>`;
    container.insertAdjacentHTML('beforeend', html);
}

// ==================== 【新增】平票PK 通用工具 ====================
let voteRowSeq = 0;
function nextVoteRowId(prefix) { voteRowSeq++; return prefix + '_' + Date.now() + '_' + voteRowSeq; }

// 统计某投票容器内每个目标的得票；weightedSheriff=true 时警长票计 1.5
function tallyVotes(containerId, weightedSheriff) {
    let tally = {};
    document.querySelectorAll('#' + containerId + ' .vote-row').forEach(row => {
        let targetEl = row.querySelector('.vote-target');
        if (!targetEl) return;
        let target = parseInt(targetEl.value);
        if (isNaN(target)) return;
        row.querySelectorAll('.voter-cb:checked').forEach(cb => {
            let w = (weightedSheriff && gameState.sheriff && parseInt(cb.value) === gameState.sheriff) ? 1.5 : 1;
            tally[target] = (tally[target] || 0) + w;
        });
    });
    return tally;
}

function tallyTotal(tally) {
    return Object.keys(tally).reduce((sum, k) => sum + tally[k], 0);
}

// 返回最高票数以及所有并列最高的目标（升序）
function topTied(tally) {
    let max = 0;
    Object.keys(tally).forEach(k => { if (tally[k] > max) max = tally[k]; });
    let leaders = Object.keys(tally)
        .filter(k => Math.abs(tally[k] - max) < 1e-9)
        .map(Number)
        .sort((a, b) => a - b);
    return { max: max, leaders: leaders };
}

function autoCalculateSheriffWinner() {
    let sel = document.getElementById('select-sheriff-winner');
    if (!sel) return;

    let normalTally = tallyVotes('vote-sheriff-list', false);
    let normalTop = topTied(normalTally);
    let normalTotal = tallyTotal(normalTally);
    let needPk = normalTotal > 0 && normalTop.leaders.length > 1;

    let pkPanel = document.getElementById('sheriff-pk-panel');
    if (pkPanel) {
        pkPanel.style.display = needPk ? 'block' : 'none';
        if (needPk) syncSheriffPkCandidates(normalTop.leaders);
    }

    if (!needPk) {
        if (normalTotal > 0 && normalTop.leaders.length === 1) {
            sel.value = String(normalTop.leaders[0]);
            handleSheriffResultChange(String(normalTop.leaders[0]));
        } else {
            sel.value = '';
            handleSheriffResultChange('');
        }
        return;
    }

    // 已进入 PK 轮：以 PK 轮结果为准
    let pkTally = tallyVotes('sheriff-pk-list', false);
    let pkTop = topTied(pkTally);
    let pkTotal = tallyTotal(pkTally);
    let status = document.getElementById('sheriff-pk-status');

    if (pkTotal === 0) {
        sel.value = '';
        handleSheriffResultChange('');
        if (status) status.innerHTML = `<span style="color:#e67e22;">⚠️ 平票：${normalTop.leaders.join('、')}号，请进行 PK 轮投票（所有 PK 台下玩家投票）</span>`;
        return;
    }
    if (pkTop.leaders.length === 1) {
        sel.value = String(pkTop.leaders[0]);
        handleSheriffResultChange(String(pkTop.leaders[0]));
        if (status) status.innerHTML = `<span style="color:#27ae60;">✅ PK 结果：${pkTop.leaders[0]}号当选警长</span>`;
    } else {
        sel.value = 'swallow';
        handleSheriffResultChange('swallow');
        if (status) status.innerHTML = `<span style="color:#e74c3c;">💥 PK 再次平票（${pkTop.leaders.join('、')}号），警徽流失 / 无人当选</span>`;
    }
}

// 警长竞选 PK 轮投票人：所有 PK 台下的存活玩家（警上未进 PK 自动退水，与警下玩家一起投票）
function getSheriffPkVoters(leaders) {
    let list = leaders || gameState.sheriffPkCandidates || [];
    return getSheriffStageAlivePlayers().filter(v => !list.includes(v));
}

function syncSheriffPkCandidates(leaders) {
    let label = document.getElementById('sheriff-pk-candidates-label');
    if (label) label.textContent = leaders.map(l => l + '号').join('、');
    gameState.sheriffPkCandidates = leaders.slice();

    let voters = getSheriffPkVoters(leaders);
    document.querySelectorAll('#sheriff-pk-list .vote-row').forEach(row => {
        let select = row.querySelector('.vote-target');
        if (select) {
            let oldVal = select.value;
            select.innerHTML = leaders.map(c => `<option value="${c}号">${c}号</option>`).join('');
            if (leaders.map(c => c + '号').includes(oldVal)) select.value = oldVal;
        }
        let box = row.querySelector('.voters-box');
        if (box) {
            let checked = Array.from(box.querySelectorAll('input:checked')).map(cb => cb.value);
            box.innerHTML = voters.map(v => `<label><input type="checkbox" value="${v}" class="voter-cb" ${checked.includes(String(v)) ? 'checked' : ''} onchange="autoCalculateSheriffWinner()"> ${v}</label>`).join('');
        }
    });
}

function addSheriffPkVoteRow() {
    let cands = gameState.sheriffPkCandidates || [];
    if (cands.length === 0) { alert('暂无 PK 候选人，请先完成竞选投票并出现平票。'); return; }
    let container = document.getElementById('sheriff-pk-list');
    if (!container) return;

    let voters = getSheriffPkVoters(cands);
    let targetOptions = cands.map(c => `<option value="${c}号">${c}号</option>`).join('');
    let voterCheckboxes = voters.map(v => `<label><input type="checkbox" value="${v}" class="voter-cb" onchange="autoCalculateSheriffWinner()"> ${v}</label>`).join('');

    let rowId = nextVoteRowId('pk_sheriff');
    let html = `
    <div id="${rowId}" class="vote-row pk-row">
        <div style="display:flex; align-items:center; gap:5px; margin-bottom:5px;">
            <span style="font-size:13px; font-weight:bold; color:#c0392b;">PK投给:</span>
            <select class="custom-select vote-target" onchange="autoCalculateSheriffWinner()">${targetOptions}</select>
            <button type="button" class="btn-del" onclick="document.getElementById('${rowId}').remove(); autoCalculateSheriffWinner();">×</button>
        </div>
        <div class="voters-box">${voterCheckboxes}</div>
    </div>`;
    container.insertAdjacentHTML('beforeend', html);
}

function updateBadgeBox() {
    let box = document.getElementById('badge-flow-box');
    if (!box) return;

    if (gameState.badgeLost || !gameState.sheriff) {
        box.innerHTML = '';
        if (document.getElementById('exile-pk-panel')) autoCalculateExilePk();
        return;
    }

    let alive = getDaytimeAlivePlayers().filter(i => i !== gameState.sheriff);
    let options = alive.map(i => `<option value="${i}">${i}号</option>`).join('');

    box.innerHTML = `
    <div class="action-group" style="border-left-color: #f39c12; background:#fffcf5;">
        <span class="action-title">🏅 警徽归属: [${gameState.sheriff}号 警长]</span>
        <div style="display:flex; align-items:center; gap:10px; font-size:13px;">
            <span>警徽去向:</span>
            <select class="custom-select" onchange="gameState.badgeHandoverTarget = this.value">
                <option value="">-- 持有中 / 未移交 --</option>
                ${options}
            </select>
            <button type="button" style="background:#e74c3c; color:white; border:none; padding:4px 8px; border-radius:4px; cursor:pointer;" onclick="loseBadge()">💥 撕警徽/流失</button>
        </div>
    </div>`;
    if (document.getElementById('exile-pk-panel')) autoCalculateExilePk();
}

function loseBadge() {
    if (confirm("确认警徽流失/撕警徽？警徽框将彻底关闭")) {
        gameState.badgeLost = true;
        gameState.sheriff = null;
        updateBadgeBox();
    }
}

function addExileVoteRow() {
    const container = document.getElementById('vote-exile-list');
    if (!container) return;
    let alive = getDaytimeAlivePlayers(); 

    // 投票目标仍包含愚者（可被投）；但翻牌后的愚者不能作为投票人
    let targetOptions = alive.map(c => `<option value="${c}号">${c}号</option>`).join('');
    let voterCheckboxes = getEligibleVoters().map(v => `<label><input type="checkbox" value="${v}" class="voter-cb" onchange="autoCalculateExilePk()"> ${v}</label>`).join('');

    let rowId = nextVoteRowId('exile');
    let html = `
    <div id="${rowId}" class="vote-row">
        <div style="display:flex; align-items:center; gap:5px; margin-bottom:5px;">
            <span style="font-size:13px; font-weight:bold;">投给:</span>
            <select class="custom-select vote-target" onchange="autoCalculateExilePk()">${targetOptions}</select>
            <button type="button" class="btn-del" onclick="document.getElementById('${rowId}').remove(); autoCalculateExilePk();">×</button>
        </div>
        <div class="voters-box">${voterCheckboxes}</div>
    </div>`;
    container.insertAdjacentHTML('beforeend', html);
}

// ==================== 【新增】放逐投票 · 平票PK ====================
function getExilePkVoters(leaders) {
    return getEligibleVoters().filter(v => !leaders.includes(v));
}

// 放逐投票规则：只有【河豚】不能投给自己（投给河豚的行，河豚自己的投票人复选框禁用）
// 其他玩家投自己是允许的（通用规则）
// 注意：愚者翻牌后丧失投票权，其 checkbox 保持禁用，不被本函数重置
function refreshSelfVoteRestriction() {
    const foolNoVote = gameState.foolFlipped && gameState.foolSeat;
    const pfSeat = isFengshengBoard() ? gameState.pufferfishSeat : null;
    // 隐狼模仿河豚后，隐狼同样不能投自己
    const hwPfSeat = (isFengshengBoard() && hwIsPufferfish()) ? gameState.hiddenWolfSeat : null;
    const apply = (containerId) => {
        document.querySelectorAll('#' + containerId + ' .vote-row').forEach(row => {
            const targetEl = row.querySelector('.vote-target');
            if (!targetEl) return;
            const target = parseInt(targetEl.value);
            if (isNaN(target)) return;
            row.querySelectorAll('.voter-cb').forEach(cb => {
                const v = parseInt(cb.value);
                // 河豚不能投自己；隐狼模仿河豚后同样不能投自己
                const selfVote = (pfSeat != null && target === pfSeat && v === pfSeat)
                    || (hwPfSeat != null && target === hwPfSeat && v === hwPfSeat);
                const foolDisabled = foolNoVote && v === gameState.foolSeat;
                cb.disabled = selfVote || foolDisabled;
            });
        });
    };
    apply('vote-exile-list');
    apply('exile-pk-list');
}

function autoCalculateExilePk() {
    refreshSelfVoteRestriction();   // 不能投自己
    refreshPufferfishPanel();       // 河豚翻牌面板随投票实时刷新
    refreshHwPufferfishPanel();     // 隐狼模仿河豚的翻牌面板随投票实时刷新
    let panel = document.getElementById('exile-pk-panel');
    if (!panel) return;
    let weighted = !!(gameState.sheriff && !gameState.badgeLost);
    let normalTally = tallyVotes('vote-exile-list', weighted);
    let normalTop = topTied(normalTally);
    let normalTotal = tallyTotal(normalTally);
    let needPk = normalTotal > 0 && normalTop.leaders.length > 1;

    panel.style.display = needPk ? 'block' : 'none';

    if (!needPk) {
        // 未平票：唯一最高票 -> 自动预选出局
        if (normalTotal > 0 && normalTop.leaders.length === 1) {
            applyExileResult(normalTop.leaders[0]);
        }
        return;
    }

    syncExilePkCandidates(normalTop.leaders);

    let pkTally = tallyVotes('exile-pk-list', weighted);
    let pkTop = topTied(pkTally);
    let pkTotal = tallyTotal(pkTally);
    let status = document.getElementById('exile-pk-status');

    if (pkTotal === 0) {
        if (status) status.innerHTML = `<span style="color:#e67e22;">⚠️ 平票：${normalTop.leaders.join('、')}号，请进行 PK 轮投票（PK 台上玩家不参与投票）</span>`;
        return;
    }
    if (pkTop.leaders.length === 1) {
        applyExileResult(pkTop.leaders[0]);
        if (status) status.innerHTML = `<span style="color:#27ae60;">✅ PK 结果：${pkTop.leaders[0]}号被放逐（已自动预选，可手动调整）</span>`;
    } else {
        clearAutoExileResult();
        if (status) status.innerHTML = `<span style="color:#e74c3c;">💥 PK 再次平票（${pkTop.leaders.join('、')}号），本轮无人出局</span>`;
    }
}

function syncExilePkCandidates(leaders) {
    let label = document.getElementById('exile-pk-candidates-label');
    if (label) label.textContent = leaders.map(l => l + '号').join('、');
    gameState.exilePkCandidates = leaders.slice();

    let voters = getExilePkVoters(leaders);
    document.querySelectorAll('#exile-pk-list .vote-row').forEach(row => {
        let select = row.querySelector('.vote-target');
        if (select) {
            let oldVal = select.value;
            select.innerHTML = leaders.map(c => `<option value="${c}号">${c}号</option>`).join('');
            if (leaders.map(c => c + '号').includes(oldVal)) select.value = oldVal;
        }
        let box = row.querySelector('.voters-box');
        if (box) {
            let checked = Array.from(box.querySelectorAll('input:checked')).map(cb => cb.value);
            box.innerHTML = voters.map(v => `<label><input type="checkbox" value="${v}" class="voter-cb" ${checked.includes(String(v)) ? 'checked' : ''} onchange="autoCalculateExilePk()"> ${v}</label>`).join('');
        }
    });
}

function addExilePkVoteRow() {
    let leaders = gameState.exilePkCandidates || [];
    if (leaders.length === 0) { alert('暂无 PK 候选人，请先完成放逐投票并出现平票。'); return; }
    let container = document.getElementById('exile-pk-list');
    if (!container) return;

    let voters = getExilePkVoters(leaders);
    let targetOptions = leaders.map(c => `<option value="${c}号">${c}号</option>`).join('');
    let voterCheckboxes = voters.map(v => `<label><input type="checkbox" value="${v}" class="voter-cb" onchange="autoCalculateExilePk()"> ${v}</label>`).join('');

    let rowId = nextVoteRowId('pk_exile');
    let html = `
    <div id="${rowId}" class="vote-row pk-row">
        <div style="display:flex; align-items:center; gap:5px; margin-bottom:5px;">
            <span style="font-size:13px; font-weight:bold; color:#c0392b;">PK投给:</span>
            <select class="custom-select vote-target" onchange="autoCalculateExilePk()">${targetOptions}</select>
            <button type="button" class="btn-del" onclick="document.getElementById('${rowId}').remove(); autoCalculateExilePk();">×</button>
        </div>
        <div class="voters-box">${voterCheckboxes}</div>
    </div>`;
    container.insertAdjacentHTML('beforeend', html);
}

function applyExileResult(seat) {
    clearAutoExileResult();
    // 愚者在【翻牌当天】已经免死，同一份票型不要再把它自动选回出局
    if (gameState.foolFlipped && seat === gameState.foolSeat && gameState.foolFlipDay === gameState.day) return;
    let btn = document.getElementById('btn-death-day-' + seat);
    if (btn && !btn.disabled) {
        btn.classList.add('selected');
        if (!gameState.autoExilePicks) gameState.autoExilePicks = new Set();
        gameState.autoExilePicks.add(seat);
        if (!gameState.todayExilePicks) gameState.todayExilePicks = new Set();
        gameState.todayExilePicks.add(seat);
        // 白猫：白天被放逐【立即】翻牌免死
        if (gameState.whiteCatSeat && seat === gameState.whiteCatSeat) {
            flipWhiteCat(seat, 'day');
            renderTrackerUI();
        }
        // 血月使徒：作为最后1狼被放逐 -> 额外存活至下一个白天天亮后
        if (gameState.bloodMoonSeat && seat === gameState.bloodMoonSeat) {
            checkBloodMoonLastWolfExile(seat);
        }
    }
    refreshBloodMoonBox();
    refreshFoolPanel();
    syncBeautyLoverDay();   // 放逐狼美人 -> 恋人自动勾选殉情
    syncAwakenBeautyDay();  // 放逐觉醒狼美人 -> 首次仍由被魅惑者替代出局
    refreshDaySkillPads();  // 白狼王若被放逐/扎死，自爆面板要立刻变不可用
}

function clearAutoExileResult() {
    if (!gameState.autoExilePicks) return;
    gameState.autoExilePicks.forEach(s => {
        // 被枪带走的玩家（连环枪链条上的）必须保持出局，不能被"清空自动结果"误删
        if (gameState.dayCause && gameState.dayCause[s] === 'gun') return;
        let btn = document.getElementById('btn-death-day-' + s);
        if (btn) btn.classList.remove('selected');
        if (gameState.todayExilePicks) gameState.todayExilePicks.delete(s);
    });
    gameState.autoExilePicks.clear();
}

function summarizeVotes(containerId, title, eligibleVoters) {
    let rows = document.querySelectorAll(`#${containerId} .vote-row`);
    if (rows.length === 0) return '';
    
    let text = `<strong>[${title}]</strong><br>`;
    let votedPlayers = new Set();

    rows.forEach(row => {
        let target = row.querySelector('.vote-target').value;
        let voters = Array.from(row.querySelectorAll('.voter-cb:checked')).map(cb => {
            let v = parseInt(cb.value);
            votedPlayers.add(v);
            return v;
        });
        text += `&nbsp;&nbsp;• 投给 ${target}: ${voters.length > 0 ? voters.join(', ') + '号' : '无'}<br>`;
    });

    let abstained = eligibleVoters.filter(v => !votedPlayers.has(v));
    text += `&nbsp;&nbsp;• <span style="color:#7f8c8d;">弃票/未投: ${abstained.length > 0 ? abstained.join(', ') + '号' : '无'}</span><br>`;
    return text;
}
