// 页面加载，初始化预设下拉菜单
window.onload = function() {
    const dropdown = document.getElementById('presetDropdown');
    gamePresets.forEach((preset, index) => {
        let option = document.createElement('option');
        option.value = index; 
        option.text = `${preset.count}人局 - (${preset.desc})`;
        dropdown.appendChild(option);
    });
};

// 选择预设自动打勾逻辑
function handlePresetChange() {
    const index = document.getElementById('presetDropdown').value;
    if (index === "") return; 
    const presetArray = gamePresets[index].roles;
    let wolfCount = 0, villagerCount = 0;
    document.querySelectorAll('.god-cb').forEach(cb => {
        cb.checked = false;
        cb.removeAttribute('data-count');
    });
    const customBox = document.getElementById('custom-roles-container');
    customBox.innerHTML = ''; customBox.style.display = 'none';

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
            // 与静态身份保持同一套配色规则：狼队红 / 神职蓝（石像鬼 / 恶灵骑士不含"狼"字，需走 isWolfRole）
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

    if (roles.length === 0 || roles.length > 12) {
        alert("请设置正确的身份数量（1-12人）！"); return;
    }

    // 洗牌算法
    for (let i = roles.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [roles[i], roles[j]] = [roles[j], roles[i]];
    }

    let html = "";
    roles.forEach((r, idx) => {
    // 必须用 isWolfRole：石像鬼改名后不含"狼"字，按 includes("狼") 会被染成蓝色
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
    // roles.forEach((r, idx) => {
    //     let col = r.includes("狼") ? "highlight" : (r !== "平民" ? "highlight-god" : "");
    //     html += `<div class="result-item"><span>${idx + 1}号玩家</span><span class="${col}">${r}</span></div>`;
    //     generatedRolesList.push(r);
    // });
    document.getElementById('result-list').innerHTML = html;
    document.getElementById('result-box').style.display = "block";
    
    // 将每个座位的对象传给记事本（只调用一次，传字符串数组会导致 getSeats 抛错）
    let playerMap = roles.map((role, idx) => ({ seat: idx + 1, role: role }));
    // 从下拉框当前选中的预设读取胜负模式（风声谍影=屠城）；手动配置/未选预设时为空，走默认
    const idx = document.getElementById('presetDropdown').value;
    const presetWinMode = (idx !== "" && gamePresets[idx]) ? (gamePresets[idx].winMode || null) : null;
    initTracker(roles.length, playerMap, presetWinMode);
}