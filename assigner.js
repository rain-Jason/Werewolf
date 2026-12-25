// 页面加载，初始化预设下拉菜单与神狼组配置区
window.onload = function() {
    const dropdown = document.getElementById('presetDropdown');
    gamePresets.forEach((preset, index) => {
        let option = document.createElement('option');
        option.value = index;
        option.text = `${preset.count}人局 - (${preset.desc})`;
        dropdown.appendChild(option);
    });

    const groupsBox = document.getElementById('god-wolf-groups-container');
    if (groupsBox && typeof godWolfGroups !== 'undefined') {
        groupsBox.innerHTML = godWolfGroups.map(g => {
            const pairOpts = g.pairs.map((p, idx) =>
                `<option value="${idx}">${p.god} ↔ ${p.wolf}</option>`
            ).join('');
            return `
            <div class="god-wolf-group-row" style="background:#f9f6fc; border:1px solid #e8dcf5; border-radius:6px; padding:5px 8px; display:flex; align-items:center; justify-content:space-between; gap:6px;">
                <div style="display:flex; align-items:center; gap:6px; min-width:0; white-space:nowrap;">
                    <label style="display:inline-flex; align-items:center; gap:4px; font-weight:bold; color:#6c3483; cursor:pointer; margin:0;">
                        <input type="checkbox" class="group-cb" value="${g.id}"> ${g.name}
                    </label>
                    <span style="color:#7f8c8d; font-size:12px;">${g.ruleDesc}</span>
                </div>
                <select class="group-pair-select custom-select" data-group="${g.id}" style="font-size:12px; padding:2px 6px; flex-shrink:0;">
                    <option value="random">🎲 随机</option>
                    ${pairOpts}
                </select>
            </div>`;
        }).join('');
    }
};

// 选择预设自动打勾逻辑
function handlePresetChange() {
    const index = document.getElementById('presetDropdown').value;
    if (index === "") return;
    const preset = gamePresets[index];
    const presetArray = preset.roles;
    let wolfCount = 0, villagerCount = 0;
    document.querySelectorAll('.god-cb').forEach(cb => {
        cb.checked = false;
        cb.removeAttribute('data-count');
    });
    const customBox = document.getElementById('custom-roles-container');
    customBox.innerHTML = ''; customBox.style.display = 'none';

    // 同步神狼组勾选（互不干扰，切回其它预设时自动取消）
    const presetGroups = preset.groups || [];
    document.querySelectorAll('.group-cb').forEach(cb => {
        cb.checked = presetGroups.includes(cb.value);
    });
    document.querySelectorAll('.group-pair-select').forEach(sel => {
        sel.value = 'random';
    });

    // 先统计：同一个身份在板子里可能出现多次（例如"狼王摄梦人"有两个狼王）
    const counts = {};
    presetArray.forEach(role => {
        if (role === "狼人") wolfCount++;
        else if (role === "平民") villagerCount++;
        else counts[role] = (counts[role] || 0) + 1;
    });

    Object.keys(counts).forEach(role => {
        let cb = document.querySelector(`.god-cb[value="${role}"]`);
        if (cb) {
            cb.checked = true;
        } else {
            let label = document.createElement('label');
            // 与静态身份保持同一套配色规则：狼队红 / 神职蓝（石像鬼 / 恶灵骑士 / 假面 / 血月使徒 / 梦魇不含"狼"字，需走 isWolfRole）
            label.className = (typeof isWolfRole === 'function' ? isWolfRole(role) : role.includes("狼")) ? "role-wolf" : "role-god";
            label.innerHTML = `<input type="checkbox" class="god-cb" value="${role}" checked> ${role}`;
            customBox.appendChild(label);
            customBox.style.display = 'grid';
            cb = label.querySelector('.god-cb');
        }
        // 出现次数记在属性上，generateRoles 按次数展开，避免重复身份被去重
        cb.setAttribute('data-count', counts[role]);
    });
    document.getElementById('wolfCount').value = wolfCount;
    document.getElementById('villagerCount').value = villagerCount;
}

// 洗牌与生成结果
function generateRoles() {
    let roles = [];
    let w = parseInt(document.getElementById('wolfCount').value) || 0;
    let v = parseInt(document.getElementById('villagerCount').value) || 0;
    for (let i = 1; i <= w; i++) roles.push("狼" + i);
    for (let i = 1; i <= v; i++) roles.push("平民");
    // 同一个身份可能被板子要求出现多次（data-count），逐份展开
    document.querySelectorAll('.god-cb:checked').forEach(cb => {
        let n = parseInt(cb.getAttribute('data-count')) || 1;
        for (let k = 0; k < n; k++) roles.push(cb.value);
    });

    // 神狼组抽取：每个勾选的组独立抽 1 对（1神 + 1狼）并附带大狼入队规则
    let drawnGroups = [];
    let wolfJoinRules = {};
    if (typeof godWolfGroups !== 'undefined') {
        document.querySelectorAll('.group-cb:checked').forEach(cb => {
            const g = godWolfGroups.find(item => item.id === cb.value);
            if (!g || !g.pairs.length) return;
            const sel = document.querySelector(`.group-pair-select[data-group="${g.id}"]`);
            let pairIdx = (sel && sel.value !== 'random') ? parseInt(sel.value) : Math.floor(Math.random() * g.pairs.length);
            if (isNaN(pairIdx) || pairIdx < 0 || pairIdx >= g.pairs.length) {
                pairIdx = Math.floor(Math.random() * g.pairs.length);
            }
            const picked = g.pairs[pairIdx];
            roles.push(picked.god, picked.wolf);
            wolfJoinRules[picked.wolf] = g.wolfRule;
            drawnGroups.push({
                id: g.id,
                name: g.name,
                ruleDesc: g.ruleDesc,
                wolfRule: g.wolfRule,
                god: picked.god,
                wolf: picked.wolf
            });
        });
    }

    if (roles.length === 0 || roles.length > 12) {
        alert("请设置正确的身份数量（1-12人）！"); return;
    }

    // 洗牌算法
    for (let i = roles.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [roles[i], roles[j]] = [roles[j], roles[i]];
    }

    let html = "";
    if (drawnGroups.length > 0) {
        const summary = drawnGroups.map(dg =>
            `${dg.name}：<span class="highlight-god">${dg.god}</span>↔<span class="highlight">${dg.wolf}</span>`
        ).join(' | ');
        html += `<div id="drawn-groups-summary" style="box-sizing:border-box; width:0; min-width:100%; background:#f9f6fc; border:1px solid #d7bde2; border-radius:6px; padding:4px 6px; margin-bottom:6px; font-size:12px; color:#5b2c6f; text-align:center; white-space:normal; word-break:break-word;">${summary}</div>`;
    }
    roles.forEach((r, idx) => {
        // 必须用 isWolfRole：石像鬼/恶灵骑士/假面/血月使徒/梦魇不含"狼"字，按 includes("狼") 会被染成蓝色
        let col = (typeof isWolfRole === 'function' ? isWolfRole(r) : r.includes("狼"))
            ? "highlight" : (r !== "平民" ? "highlight-god" : "");
        html += `
        <div class="result-item">
            <div style="display:flex; align-items:center;">
                <span>${idx + 1}号</span>
                <input type="text" class="nick-input" placeholder="输入玩家昵称">
            </div>
            <span class="${col}">${r}</span>
        </div>`;
    });
    document.getElementById('result-list').innerHTML = html;
    document.getElementById('result-box').style.display = "block";

    // 将每个座位的对象传给记事本（只调用一次，传字符串数组会导致 getSeats 抛错）
    let playerMap = roles.map((role, idx) => ({ seat: idx + 1, role: role }));
    // 从下拉框当前选中的预设读取胜负模式（风声谍影=屠城）；手动配置/未选预设时为空，走默认
    const idx = document.getElementById('presetDropdown').value;
    const presetWinMode = (idx !== "" && gamePresets[idx]) ? (gamePresets[idx].winMode || null) : null;
    initTracker(roles.length, playerMap, presetWinMode, { wolfJoinRules, drawnGroups });
}
