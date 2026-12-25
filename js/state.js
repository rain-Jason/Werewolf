// ==================== 状态机、常量、身份与查验口径、输入区快照 ====================

// 奇迹商人可赐予的三种礼物（获得者称为「幸运儿」）
const GIFT_ICON = { '查验': '👁️', '守护': '🛡️', '毒药': '🧪' };
const GIFT_LIST = ['查验', '守护', '毒药'];

// ---- 死因：只有「正常死亡」才能翻牌开枪 ----
// 被女巫毒死 / 梦游出局 / 被枪带走 都属于非正常死亡，不能开枪
const CAUSE_TEXT = {
    knife: '被狼刀', poison: '被女巫毒死', dream: '梦游出局',
    exile: '被放逐', duel: '决斗出局', gun: '被枪击带走',
    merchant: '被弹死', milk: '奶穿出局', manual: '手动记录出局',
    blast: '被白狼王自爆带走', selfBlast: '自爆出局',
    reflect: '被反弹出局', lover: '随狼美人殉情', replace: '替代出局',
    dreamword: '梦语出局', dance: '共舞出局', pufferfish: '被河豚翻牌带走',
    hunt: '被猎魔人狩猎出局', huntBackfire: '猎魔人狩猎好人反噬出局'
};
// 允许连环枪：被枪带走的人若也能翻牌（猎人 / 狼王），可以继续开枪
// 被白狼王自爆带走的人同样可以翻牌开枪
const SHOOTABLE_CAUSES = ['knife', 'exile', 'duel', 'manual', 'gun', 'milk', 'blast'];
// 不能开枪的死因（用于面板文案提示）
const NO_GUN_CAUSES = ['poison', 'dream', 'merchant', 'selfBlast', 'reflect', 'lover', 'dreamword', 'dance'];

// ---- 上帝视角工具：本页面是法官视角，系统知道每个人的真实身份 ----
function roleTextOf(seat) {
    let p = gameState.playerMap.find(x => x.seat === seat);
    return p ? p.role : '未知';
}

// 狼阵营统一判定：【石像鬼】改名后不再含"狼"字，必须显式纳入。
// 否则 campOf / 狼刀席位 / 查验结论 / 骑士决斗 / 商人弹死 都会把它误判成好人。
function isWolfRole(r) {
    return !!r && (r.includes('狼') || r === '石像鬼' || r.includes('恶灵骑士')
        || r === '觉醒石像鬼' || r === '转化者' || r === '假面'
        || r === '血月使徒' || r === '梦魇');
}

// 【对外呈现的身份】觉醒隐狼模仿成功后，以被模仿的身份示人；
// 转化者（觉醒石像鬼造的）以「转化者」示人（不揭原身份，但阵营已归狼）。
function effectiveRoleOf(seat) {
    if (seat === gameState.hiddenWolfSeat && gameState.hiddenWolfMimicRole) {
        return gameState.hiddenWolfMimicRole;
    }
    if (seat === gameState.convertedSeat) {
        return '转化者';
    }
    // 风声谍影：多转化者
    if (gameState.fengshengConverted && gameState.fengshengConverted[seat] !== undefined) {
        return '转化者';
    }
    return roleTextOf(seat);
}

// 【查验身份】魔镜少女 / 觉醒隐狼查验时显示的身份：
// 隐狼模仿后 -> 显示模仿后的身份；转化者 -> 显示真实底牌（不显示「转化者」）；其余 -> 真实底牌。
function checkRoleOf(seat) {
    if (seat === gameState.hiddenWolfSeat && gameState.hiddenWolfMimicRole) {
        return gameState.hiddenWolfMimicRole;   // 隐狼模仿后以模仿身份示人
    }
    return roleTextOf(seat);   // 转化者揭真实底牌，不显示「转化者」
}

// 【预言家查验结论】自动判定，无需法官手动点金水/查杀
function seerVerdict(seat) {
    // 传统隐狼（神狼组/单选）：无模仿技能，预言家查验恒为金水
    if (seat === gameState.plainHiddenWolfSeat) {
        return '金水';
    }
    // 未模仿的觉醒隐狼：不带刀时查验免疫，永远显示金水
    if (seat === gameState.hiddenWolfSeat && !gameState.hiddenWolfMimicRole) {
        return gameState.hiddenWolfAwake ? '查杀' : '金水';
    }
    return isWolfRole(effectiveRoleOf(seat)) ? '查杀' : '金水';
}

// 【灯影预言家查验结论】与真实相反：验狼显示金水，验好人显示查杀
function lampVerdict(seat) {
    return seerVerdict(seat) === '查杀' ? '金水' : '查杀';
}
// 灯影结论的彩色标签（注意：颜色跟的是"显示出来的结论"）
function lampVerdictLabel(seat) {
    let v = lampVerdict(seat);
    let color = v === '查杀' ? '#e74c3c' : '#27ae60';
    return `<span style="color:${color}; font-weight:bold;">${v}</span>`;
}

// 带配色的身份标签：狼队红 / 神职绿
// 必须用 isWolfRole：石像鬼 / 恶灵骑士不含"狼"字，否则会被揭成好人的绿色
function autoRoleLabel(seat) {
    let role = effectiveRoleOf(seat);
    let color = isWolfRole(role) ? '#e74c3c' : '#27ae60';
    return `<b style="color:${color};">${role}</b>`;
}
// 【查验身份标签】魔镜少女 / 觉醒隐狼查验时：隐狼模仿后显示模仿身份，转化者显示真实底牌（不显示「转化者」）。
function trueRoleLabel(seat) {
    let role = checkRoleOf(seat);
    let color = isWolfRole(role) ? '#e74c3c' : '#27ae60';
    return `<b style="color:${color};">${role}</b>`;
}
// 查验结论的彩色标签（查杀红 / 金水绿）
function verdictLabel(seat) {
    let v = seerVerdict(seat);
    let color = v === '查杀' ? '#e74c3c' : '#27ae60';
    return `<span style="color:${color}; font-weight:bold;">${v}</span>`;
}

// 守墓人结论：只报阵营（狼人 / 好人），不报具体身份。转化者算狼阵营。
function graveCampLabel(seat) {
    let isWolf = campOf(seat) === 'wolf';
    return `<b style="color:${isWolf ? '#e74c3c' : '#27ae60'};">${isWolf ? '狼人' : '好人'}</b>`;
}

// 把自动结论写进指定的结果容器（魔镜少女 / 隐狼·查验：显示真实底牌）
function showAutoResult(boxId, seat, prefix) {
    let box = document.getElementById(boxId);
    if (!box) return;
    if (!seat || seat === '无') {
        box.innerHTML = '<span style="color:#7f8c8d; font-size:12px;">选定号码后自动显示其真实底牌</span>';
    } else {
        box.innerHTML = `${prefix || ''}${seat}号 = ${trueRoleLabel(parseInt(seat))}`;
    }
}

let gameState = {}; 

function initTracker(playerCount, playerMap, presetWinMode, options) {
    document.getElementById('tracker-col').style.display = 'block';
    document.getElementById('history-log').innerHTML = ''; 

    let oldDay1 = document.getElementById('tracker-day1');
    if (oldDay1) oldDay1.remove();

    // 开新一局：清空上一局留在页面上的手工录入行（投票列表、自定义技能行、警上勾选）；
    // 所有技能号码盘现已 100% 由 gameState 单一数据源驱动，无需再手动扫 DOM 清 data-val。
    ['vote-sheriff-list', 'sheriff-pk-list', 'vote-exile-list', 'exile-pk-list', 'custom-skill-list']
        .forEach(id => { let el = document.getElementById(id); if (el) el.innerHTML = ''; });
    document.querySelectorAll('.cb-up, .cb-down').forEach(cb => { cb.checked = false; });

    // 包含匹配：返回所有含该关键字的座位（如"狼"可命中白狼王/狼美人等）
    const getSeats = (keyword) => playerMap.filter(p => p.role.includes(keyword)).map(p => p.seat);

    // 精确匹配优先：避免"骑士"误抓到"觉醒骑士"/"恶灵骑士狼"这类问题
    const findSeat = (keyword, exact = false) => {
        let hit = exact
            ? playerMap.find(p => p.role === keyword)
            : playerMap.find(p => p.role.includes(keyword));
        return hit ? hit.seat : null;
    };

    // 觉醒隐狼：身份独立处理，未觉醒前不计入狼刀席位
    let hiddenWolfSeat = findSeat("觉醒隐狼", true);
    // 传统隐狼：无模仿技能，预言家查验恒为金水；未配置神狼组规则时默认孤狼带刀
    let plainHiddenWolfSeat = findSeat("隐狼", true);
    // 假面：不入狼队、不参与夜间讨论，三普狼全出局后才带刀（同石像鬼，不计入初始狼刀席位）
    let masqueradeSeat = findSeat("假面", true);
    // 风声谍影板子：两个觉醒石像鬼（各自转化一次，最多2个转化者）
    let awakenGargoyleSeats = getSeats("觉醒石像鬼").filter(s => playerMap.find(p => p.seat === s).role === "觉醒石像鬼");
    // 风声谍影特有角色（好人阵营）
    let bearSeat = findSeat("熊", true);
    let pufferfishSeat = findSeat("河豚", true);
    let whiteCatSeat = findSeat("白猫", true);
    let lonelyGirlSeat = findSeat("孤独少女", true);
    // 神狼组规则：按角色名映射到实际座位（'lone' = 永不见面孤狼带刀；'after_one_wolf_dead' = 普狼死1只后入队带刀）
    const opts = options || {};
    const roleJoinRules = opts.wolfJoinRules || {};
    let wolfJoinRules = {};
    playerMap.forEach(p => {
        if (roleJoinRules[p.role]) wolfJoinRules[p.seat] = roleJoinRules[p.role];
    });
    let plainWolfSeats = playerMap.filter(p => /^狼\d+$/.test(p.role)).map(p => p.seat);
    // 石像鬼/假面/血月使徒/梦魇不带"狼"字，用 isWolfRole 兜住；
    // 初始不入 wolfSeats：觉醒隐狼、传统隐狼、普通石像鬼、假面，以及带神狼组特殊入队规则的大狼
    let allWolfSeats = playerMap.filter(p => isWolfRole(p.role)).map(p => p.seat);
    let wolfSeats = allWolfSeats.filter(s =>
        s !== hiddenWolfSeat && s !== plainHiddenWolfSeat && s !== findSeat("石像鬼", true)
        && s !== masqueradeSeat && !wolfJoinRules[s]
    );

    gameState = {
        day: 1,
        players: playerCount,
        playerMap: playerMap,
        winModeOverride: presetWinMode || null,   // 预设指定的胜负模式（'屠边'/'屠城'），null=按人数默认
        wolfSeats: wolfSeats,
        allWolfSeats: allWolfSeats,
        plainWolfSeats: plainWolfSeats,           // 普狼座位列表（供神狼组制衡规则判定「普狼死1只」）
        wolfJoinRules: wolfJoinRules,             // { seat: 'lone' | 'after_one_wolf_dead' }
        drawnGroups: opts.drawnGroups || [],      // 本局抽中的神狼组信息
        plainHiddenWolfSeat: plainHiddenWolfSeat, // 传统隐狼（查验恒为金水）
        plainHiddenWolfArmed: false,

        // ===== 猎魔人（第2夜起每晚狩猎1人；免疫女巫毒药） =====
        demonHunterSeat: findSeat("猎魔人", true),
        demonHunterTonight: null,

        // ===== 血月使徒（白天自爆封印当晚好人技能；最后1狼被放逐存活到下一白天天亮后出局） =====
        bloodMoonSeat: findSeat("血月使徒", true),
        bloodMoonBlastDay: null,        // 自爆发生在第几天（用于复盘/当天取消）
        bloodMoonSealNight: null,       // 封印生效的夜晚（自爆当天+1的那个夜晚）
        bloodMoonPendingOut: false,     // 作为最后1狼被放逐，处于额外存活阶段
        bloodMoonOutDay: null,          // 触发额外存活的白天

        // ===== 梦魇（每晚狼人前睁眼恐惧1人使其当夜技能失效，不可连恐；恐到狼则当夜狼无法刀人） =====
        nightmareSeat: findSeat("梦魇", true),
        nightmareTonight: null,
        nightmareLastTarget: null,
        // 【关键】必须精确匹配：包含匹配会把「觉醒守卫」误当成「守卫」
        guardSeat: findSeat("守卫", true),
        // 【关键】必须精确匹配：板子里同时有「预言家」和「灯影预言家」时，
        // 包含匹配会把座位靠前的灯影预言家误当成预言家
        seerSeat: findSeat("预言家", true),
        lastSeerChecked: null,  // 上一晚验的人（不可连验，advanceDay 时固化）
        seerTonight: null,          // 本夜刚验的人（同夜内整页重绘不丢失）
        seerTonightVerdict: null,   // 本夜查验结论【固化】：首夜验出金水后，转化等不得改写
        lastSeerCheckedVerdict: null, // 上一晚验的结论【跨天固化】：验完后转化该目标也不得改写

        // ===== 灯影预言家 =====
        // 阵营属于平民；可每晚查验一人是好人还是狼人，但【结果与真实相反】
        lampSeat: findSeat("灯影"),
        lampTonight: null,
        lampTonightVerdict: null,
        lastLampChecked: null,  // 不可连验
        witchSeat: getSeats("女巫")[0] || null,
        wolfTonight: null,      // 本夜狼刀选择（座位号 | '无' | null）
        guardTonight: null,     // 本夜守卫选择（座位号 | '无' | null）
        lastGuarded: null,   
        witchHealUsed: false,
        witchPoisonUsed: false,
        witchHealActive: false, // 本夜是否用了解药（跨重绘保留，换天清空）
        poisonTonight: null,    // 本夜女巫毒药目标

        // ===== 奇迹商人 / 幸运儿 =====
        // 幸运儿不是可选身份，由商人赐予礼物后自动生成
        merchantSeat: findSeat("奇迹商人"),
        merchantTargetTonight: null,
        merchantLastTarget: null,
        merchantPendingGift: null,
        merchantGiftUsed: false,    // 奇迹商人一局只能赐予一次礼物（用了之后就不能再给）
        luckySeat: null,            // 被赐予礼物的玩家（商人赐予后即时产生）
        luckySkill: null,           // '查验' | '守护' | '毒药'
        luckyUsed: false,           // 礼物为一次性
        luckyTargetTonight: null,   // 本夜幸运儿使用礼物的目标
        luckyTonightVerdict: null,  // 幸运儿查验结论

        // ===== 骑士（白天工作） =====
        // 【注意】觉醒骑士走独立的决斗流程（好人双方同时出局），不能再复用普通骑士面板
        knightSeat: findSeat("骑士", true),
        knightDuelUsed: false,  // 骑士每局仅一次决斗
        knightDuelTarget: null,
        knightDuelWon: null,    // true=决斗狼成功 / false=决斗好人，骑士出局
        knightNoticeHtml: '',

        // ===== 愚者（原白痴，已合并）=====
        // 技能：被投票放逐时法官宣布翻牌免死，可继续发言，但【丧失投票权】
        // 翻过牌后再次被放逐则正常出局；被刀/毒/枪/决斗均正常死亡，不能免死
        foolSeat: findSeat("愚者", true) || findSeat("愚者"),
        foolFlipped: false,     // 已翻牌（技能已用，之后再被放逐照常出局）
        foolLostVote: false,    // 翻牌后丧失投票权
        foolFlipDay: null,      // 翻牌发生在第几天（当天同一票型不再把愚者选回出局）
        foolFlippedToday: false,// 本日刚翻牌，供战报记录

        // ===== 石像鬼（每晚侦查具体身份；其它狼全出局才可带刀）=====
        gargoyleSeat: findSeat("石像鬼", true),
        gargoyleArmed: false,
        gargoyleScouted: null,

        // ===== 觉醒石像鬼（狼阵营；第一夜选转化者）=====
        // 属于狼阵营、参与狼刀（始终在 wolfSeats 里，区别于无刀的普通石像鬼）。
        // 第一夜单独睁眼，选狼阵营【环状相邻】的一名玩家为转化者（当夜立即变狼阵营）。
        awakenGargoyleSeat: findSeat("觉醒石像鬼", true),
        // 风声谍影：两个觉醒石像鬼（各转一次，最多2个转化者）
        awakenGargoyleSeats: awakenGargoyleSeats,
        convertedSeat: null,           // 转化者的座位（转化后阵营为狼）—— 兼容旧单转化板子
        convertedOriginalRole: null,   // 转化者的原身份（其余狼出局前保留其技能）
        convertedArmed: false,         // 其余狼阵营出局后 -> 转化者失去原技能、并入狼队带刀
        awakenGargoyleConvertedDay: null,  // 转化发生的那一天（战报只报这一次）
        // 风声谍影：多转化者（每个觉醒石像鬼各转一个，座位 -> 原身份）
        fengshengConverted: {},        // { seat: 原身份 }，最多2项
        fengshengConvertedBy: {},      // { seat: 石像鬼座位 }，记录谁转的
        fengshengConvertPicks: [],     // 多选盘已选的目标座位（最多2个，第1个给座位小的石像鬼）

        // ===== 风声谍影特有角色 =====
        bearSeat: bearSeat,                       // 熊（天亮后咆哮判定）
        pufferfishSeat: pufferfishSeat,           // 河豚（放逐后翻牌带走投自己者）
        pufferfishFlipped: false,                 // 河豚是否已翻牌（一局一次）
        pufferfishFlipDay: null,                  // 河豚翻牌发生在第几天（战报/撤回用）
        pufferfishKilledSeats: [],                // 河豚翻牌带走的座位（战报/撤回用）
        whiteCatSeat: whiteCatSeat,               // 白猫（出局翻牌额外存活到下次放逐后）
        whiteCatPendingOut: false,                // 白猫已翻牌、处于「额外存活」阶段
        whiteCatOutDay: null,                     // 白猫翻牌发生在第几天
        whiteCatFlipPhase: null,                  // 白猫翻牌来源：'night' | 'day'
        whiteCatOutCommittedDay: null,            // 白猫正式退场那天（退场提示显示一天后消失）
        lonelyGirlSeat: lonelyGirlSeat,           // 孤独少女
        lonelyGirlCrush: null,                    // 暗恋对象座位（首夜选定）
        lonelyGirlCrushDay: null,                 // 暗恋选定的那天

        // ===== 觉醒摄梦人（好人神职；每晚必选梦语者）=====
        // 梦语者免疫夜间伤害、不知道自己正在梦语；觉醒摄梦人当晚最后阶段得知梦语者是否行动。
        // 第二夜起可选是否将梦语者「梦语出局」；两晚不能连续梦语同一目标。
        awakenDreamerSeat: findSeat("觉醒摄梦人", true),
        awakenDreamed: null,           // 本晚的梦语者
        awakenDreamedLast: null,       // 上一晚的梦语者（不可连梦）
        awakenDreamKill: false,        // 本晚是否将梦语者梦语出局（第二夜起可用）

        // ===== 守墓人（夜间被动获得白天出局者的身份信息）=====
        graveSeat: findSeat("守墓人", true),
        graveLastDayDeaths: [],   // 上一个白天放逐者（下一晚报告其阵营）
        gravePendingDeaths: [],   // 本白天放逐者（换天后转成 graveLastDayDeaths）

        // ===== 舞者（神民阵营；第二夜起每晚必选三人共舞）=====
        // 三人同阵营 -> 无事发生；不同阵营 -> 人数少的一方死亡。
        // 舞者可让自己作为三人之一（参舞）：参舞当夜三人均免疫狼刀。
        // 假面发「面具」改变共舞者的阵营，死亡判定按【改变后的阵营】。
        dancerSeat: findSeat("舞者", true),
        dancerDanceSeats: [],      // 本夜共舞的三人（数组，第二夜起必选）
        dancerIncluded: false,     // 舞者是否参舞（自己是否在三人之中）
        dancerDancedBefore: new Set(),  // 已共舞过的玩家（之后不可再次共舞）
        dancerDancedLast: null,    // 昨晚是否已起舞（第二夜起强制，暂用于标记）

        // ===== 假面（狼阵营；不入狼队不参与夜间讨论，三普狼全出局后带刀）=====
        // 舞者之后单独行动：可询问一名玩家是否进舞池（手动询问后显示），
        // 并可对一名玩家发「面具」（可空过）：该玩家当夜在舞池中 -> 改变其共舞阵营；否则无事发生。
        masqueradeSeat: masqueradeSeat,
        masqueradeArmed: false,        // 三普狼全出局后 -> 带刀（并入狼刀序列）
        masqueradeMaskTarget: null,    // 本夜面具目标（可空过）
        masqueradeAskTarget: null,     // 本夜询问的目标
        masqueradeAskShown: false,     // 是否已显示询问结果（舞池名单）

        // ===== 白狼王（白天自爆带走一名玩家）=====
        whiteWolfSeat: findSeat("白狼王", true),
        whiteWolfBlastUsed: false,
        whiteWolfBlastTarget: null,
        whiteWolfBlastDay: null,       // 自爆发生的那一天：战报只报当天，不逐日重复

        // ===== 狼美人（不能自爆；每晚魅惑一人，出局则恋人跟随出局；不可连续两晚魅惑同一人；
        //       注意：被骑士决斗扎死则技能失效）=====
        beautySeat: findSeat("狼美人", true),
        beautyTonight: null,
        beautyCharmed: null,
        beautyLastCharmed: null,   // 不可连续两晚魅惑同一人
        beautyCharmDay: null,      // 魅惑发动的那一天：战报只报发动当晚，不逐日重复

        // ===== 恶灵骑士（被查验 / 被毒时反弹，改为对方出局）=====
        evilKnightSeat: findSeat("恶灵骑士"),

        // ===== 觉醒狼王（两次狼王爪，可亲传一次给存活狼队友）=====
        awakenWolfKingSeat: findSeat("觉醒狼王", true),
        awakenWolfKingClaws: 2,
        awakenWolfKingGranted: null,
        awakenWolfKingGrantDay: null,   // 亲传发生的那一天；跨天后锁定，面板隐藏
        awakenWolfKingShots: [],        // 未亲传时保留两次爪击，可一次带走两名玩家

        // ===== 觉醒狼美人（挽歌幻象魅惑；第一次出局由被魅惑者替代）=====
        awakenBeautySeat: findSeat("觉醒狼美人", true),
        awakenBeautyCharmed: null,
        awakenBeautyIllusionUsed: false,   // 挽歌幻象只能生效一次
        awakenBeautyLastDay: null,         // 每隔一晚才可发动一次
        awakenBeautySaved: false,          // 已经用「替代出局」抵过一次
        // 挽歌幻象发动了、但替代的落点正被【觉醒守护】绝对守护 -> 替代被盾吃掉：
        // 谁都没出局，可幻象也算就此耗尽（她本人还活着，白天放逐照样能投出她）。
        // 这是当天内的临时标记，换天时固化进 awakenBeautySaved。
        awakenBeautyVoided: false,
        awakenBeautyBlockedByGuard: false, // 上面这种「耗尽」是被绝对守护挡出来的（战报措辞要区分）
        awakenBeautySavedDay: null,         // 替代真正落地的那一天：战报只报当天，不逐日重复

        // ===== 觉醒骑士（独立决斗：目标为好人则双方同时出局）=====
        awakenKnightSeat: findSeat("觉醒骑士", true),
        awakenKnightDueled: new Set(),     // 每名玩家只能被决斗一次
        awakenKnightNotice: '',            // 决斗结果提示（重绘后要能复原）
        awakenKnightLastDuel: null,        // 最后一次决斗 { target, role, isWolf, ... } 供撤销使用
        awakenKnightDayDuels: [],          // 本白天【全部】决斗记录（战报要逐条汇报；入夜与否只看最后一条）
        awakenKnightStopped: false,        // 决斗到好人后自己也出局，技能终止不能再点

        // ===== 觉醒守卫（每天可发动一次绝对守护；不可连续两天守护同一人）=====
        // 夜里和白天的框共用这一次发动机会：谁先记谁生效，另一边整盘锁住。
        awakenGuardSeat: findSeat("觉醒守卫", true),
        awakenGuardUsed: false,
        awakenGuardTarget: null,
        awakenGuardPhase: null,       // 'night' | 'day'：本次守护是在哪个阶段发动的（一天只能发动一次）
        awakenGuardLastTarget: null,  // 上一轮守护过的人，本轮不可再守

        // ===== 觉醒隐狼 =====
        hiddenWolfSeat: hiddenWolfSeat,
        hiddenWolfAwake: false,     // 是否带刀（其它狼全出局后自动为 true）
        hiddenWolfMimic: null,      // 模仿目标的座位
        hiddenWolfMimicRole: null,  // 模仿到的身份（立刻获得）
        hiddenWolfMimicDay: null,   // 模仿发生的夜晚，第二夜起才有技能
        hiddenWolfExtraKnifeUsed: false, // 模仿狼人：带刀后的一次性额外狼刀
        hwKnifeTonight: null,
        hiddenWolfPoisonUsed: false,     // 模仿女巫：一瓶毒药
        hwPoisonTonight: null,
        hiddenWolfHunterShot: false,     // 模仿猎人：出局枪击
        hiddenWolfLastGuard: null,       // 模仿守卫：不可连守
        hwGuardTonight: null,
        hiddenWolfLastMirror: null,      // 模仿魔镜：不可连查
        hwMirrorTonight: null,
        hwMirrorTonightRole: null,
        hiddenWolfSeerTonight: null,         // 模仿预言家：本晚查验目标
        hiddenWolfSeerTonightVerdict: null,  // 模仿预言家：本晚查验结论（金水/查杀）
        hiddenWolfLastSeer: null,            // 模仿预言家：不可连查
        hiddenWolfDream: null,               // 模仿摄梦人：本晚梦游者
        hiddenWolfLastDream: null,           // 模仿摄梦人：上一晚梦游者（连续两晚出局）
        // 模仿河豚：独立翻牌带走投隐狼者
        hiddenWolfPufferfishFlipped: false,
        hiddenWolfPufferfishFlipDay: null,
        hiddenWolfPufferfishKilledSeats: [],
        // 模仿白猫：独立翻牌额外存活
        hiddenWolfWhiteCatPendingOut: false,
        hiddenWolfWhiteCatOutDay: null,
        hiddenWolfWhiteCatFlipPhase: null,

        // ===== 魔镜少女 =====
        mirrorSeat: findSeat("魔镜少女"),
        mirrorTonight: null,
        mirrorTonightRole: null,
        lastMirrorChecked: null, // 不可连查
        lastMirrorCheckedRole: null, // 上一晚验出的身份【跨天固化】：验完后转化该目标也不得改写

        // ===== 摄梦人 =====
        // 每晚选一名非自己的玩家成为梦游者：梦游者免疫夜间伤害；
        // 摄梦人夜间出局则梦游者陪葬；连续两晚成为梦游者也会出局。
        // 【精确匹配】：否则"觉醒摄梦人"会被"摄梦人"误抓，多出一个普通摄梦人框。
        dreamerSeat: findSeat("摄梦人", true),
        dreamTonight: null,
        lastDreamed: null,      // 上一晚的梦游者（连续两晚 -> 梦游出局）

        // ===== 翻牌 / 枪击（猎人、狼王、隐狼模仿猎人）=====
        hunterSeat: findSeat("猎人"),
        // 白狼王是自爆型，不参与翻牌开枪，需从"狼王"里剔除
        // 觉醒狼王同理要剔除：他有一次带走两名玩家的专用爪击面板
        wolfKingSeats: getSeats("狼王").filter(s => {
            let p = playerMap.find(x => x.seat === s);
            return p && p.role !== '白狼王' && p.role !== '觉醒狼王';
        }),
        shotUsed: {},           // seat -> true，已结算过枪击
        shotTarget: {},         // seat -> 本次枪击带走的目标（便于撤销）
        deathCause: {},         // seat -> 死因，决定能否翻牌开枪
        nightCause: {},         // 本夜自动算出的死因
        dayCause: {},           // 本日白天出局的死因

        // ===== 胜负结算 =====
        gameOver: false,
        gameResult: null,

        deadHistory: new Set(),       
        tonightDeaths: new Set(),     
        autoNightDeaths: new Set(),   // 由刀/毒/弹死自动算出的夜间死亡
        manualNightDeaths: new Set(), // 法官手动勾选的夜间死亡（不会被自动逻辑清掉）
        todayExilePicks: new Set(),
        sheriff: null,                
        badgeLost: false,             
        badgeHandoverTarget: null,
        
        sheriffDay: 1, 
        pendingSheriffCandidates: [], // 【新增】：用来记忆因自爆被推迟的候选人

        // 【新增】平票PK相关状态
        sheriffPkCandidates: [],      // 警长竞选PK台上的候选人
        exilePkCandidates: [],        // 放逐投票PK台上的候选人
        autoExilePicks: new Set()     // 由最高票/PK自动预选的出局座位
    };

    renderTrackerUI(true);   // 开新一局：整屏重建，不沿用上一局的选择
    if (window.innerWidth <= 800) {
        document.getElementById('tracker-col').scrollIntoView({ behavior: 'smooth' });
    }
}

function getSheriffStageAlivePlayers() {
    let alive = [];
    for (let i = 1; i <= gameState.players; i++) {
        if (!gameState.deadHistory.has(i)) alive.push(i);
    }
    return alive;
}

function getDaytimeAlivePlayers() {
    let alive = [];
    for (let i = 1; i <= gameState.players; i++) {
        // 白猫翻牌「额外存活」期间仍算存活（能参与放逐投票 / 发言），只是不能被技能指定
        if (isUntargetable(i)) { alive.push(i); continue; }
        if (!gameState.deadHistory.has(i) && !gameState.tonightDeaths.has(i)) {
            alive.push(i);
        }
    }
    return alive;
}

// 有投票权的玩家：愚者翻牌免死后【丧失投票权】，不能再作为投票人
// 注意：愚者仍可被投（作为投票目标），翻牌后再次被放逐会正常出局
function getEligibleVoters() {
    let alive = getDaytimeAlivePlayers();
    if (gameState.foolFlipped && gameState.foolSeat) {
        return alive.filter(v => v !== gameState.foolSeat);
    }
    return alive;
}

// 号码盘 data-val 渲染辅助：所有技能选择现以 gameState 为唯一数据源，由渲染层单向输出到 DOM
function padAttr(val) {
    return (val !== null && val !== undefined) ? ` data-val="${val}"` : '';
}
function toSeatNum(val) {
    return (val !== null && val !== undefined && val !== '无') ? parseInt(val) : null;
}

// ---- 投票行 / 自定义技能行 / 警上退水勾选 快照还原 ----
// 这些是「法官手工录入」的区域，同样写在 renderTrackerUI 拼出来的 HTML 串里，
// 不还原的话点一次技能按钮（白狼王自爆 / 觉醒守卫 / 觉醒狼王亲传 / 觉醒骑士…）就全丢。
// 注意不能直接存 innerHTML：<select> 的当前选中项是用 JS 设的 property，
// 序列化出来的 HTML 不带 selected 属性，还原后会跳回第一个选项，所以按值存。
const VOTE_LIST_IDS = ['vote-sheriff-list', 'sheriff-pk-list', 'vote-exile-list', 'exile-pk-list'];

function snapshotInputRegions() {
    let snap = { votes: {}, skills: [], up: [], down: [] };

    VOTE_LIST_IDS.forEach(listId => {
        let rows = [];
        document.querySelectorAll('#' + listId + ' .vote-row').forEach(row => {
            let sel = row.querySelector('.vote-target');
            rows.push({
                target: sel ? sel.value : '',
                voters: Array.from(row.querySelectorAll('.voter-cb:checked')).map(cb => cb.value)
            });
        });
        if (rows.length) snap.votes[listId] = rows;
    });

    document.querySelectorAll('#custom-skill-list .custom-row').forEach(row => {
        let init = row.querySelector('.initiator');
        let skill = row.querySelector('.skill-name');
        let tgt = row.querySelector('.target');
        snap.skills.push({
            initiator: init ? init.value : '',
            skill: skill ? skill.value : '',
            target: tgt ? tgt.value : ''
        });
    });

    document.querySelectorAll('.cb-up:checked').forEach(cb => snap.up.push(cb.value));
    document.querySelectorAll('.cb-down:checked').forEach(cb => snap.down.push(cb.value));
    return snap;
}

// 只在选项确实存在时才赋值，否则 <select> 会变成空白
function setSelectValue(sel, val) {
    if (!sel || !val) return;
    if (Array.from(sel.options).some(o => o.value === val)) sel.value = val;
}

function addVoteRowForRestore(listId) {
    // 先判断前置条件，避免还原时弹出「暂无候选人」的提示框
    if (listId === 'vote-exile-list') return addExileVoteRow();
    if (listId === 'exile-pk-list') {
        if (!(gameState.exilePkCandidates || []).length) return;
        return addExilePkVoteRow();
    }
    if (listId === 'vote-sheriff-list') {
        if (!getSheriffCandidates().length) return;
        return addSheriffVoteRow();
    }
    if (listId === 'sheriff-pk-list') {
        if (!(gameState.sheriffPkCandidates || []).length) return;
        return addSheriffPkVoteRow();
    }
}

function restoreInputRegions(snap) {
    if (!snap) return;

    // 1) 警上勾选先还原，退水框是按警上动态重建的
    if (document.querySelectorAll('.cb-up').length && snap.up.length) {
        document.querySelectorAll('.cb-up').forEach(cb => { cb.checked = snap.up.includes(cb.value); });
        if (typeof onSheriffUpChange === 'function') onSheriffUpChange();
        document.querySelectorAll('.cb-down').forEach(cb => { cb.checked = snap.down.includes(cb.value); });
        if (typeof onSheriffDownChange === 'function') onSheriffDownChange();
    }

    // 2) 投票行：走原有的添加函数（选项列表才跟当前存活情况一致），再回填目标与投票人
    VOTE_LIST_IDS.forEach(listId => {
        let rows = snap.votes[listId];
        if (!rows || !rows.length) return;
        rows.forEach(r => {
            let before = document.querySelectorAll('#' + listId + ' .vote-row').length;
            addVoteRowForRestore(listId);
            let all = document.querySelectorAll('#' + listId + ' .vote-row');
            if (all.length === before) return;               // 没加成功（如无候选人），跳过
            let row = all[all.length - 1];
            setSelectValue(row.querySelector('.vote-target'), r.target);
            let box = row.querySelector('.voters-box');
            if (box) box.querySelectorAll('.voter-cb').forEach(cb => { cb.checked = r.voters.includes(cb.value); });
        });
    });

    // 3) 自定义技能行
    snap.skills.forEach(s => {
        let before = document.querySelectorAll('#custom-skill-list .custom-row').length;
        addCustomSkillRow();
        let all = document.querySelectorAll('#custom-skill-list .custom-row');
        if (all.length === before) return;
        let row = all[all.length - 1];
        setSelectValue(row.querySelector('.initiator'), s.initiator);
        setSelectValue(row.querySelector('.target'), s.target);
        let skill = row.querySelector('.skill-name');
        if (skill) skill.value = s.skill;
    });
}
