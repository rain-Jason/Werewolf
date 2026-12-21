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
    dreamword: '梦语出局', dance: '共舞出局', pufferfish: '被河豚翻牌带走'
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
        || r === '觉醒石像鬼' || r === '转化者' || r === '假面');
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

function initTracker(playerCount, playerMap, presetWinMode) {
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
    // 假面：不入狼队、不参与夜间讨论，三普狼全出局后才带刀（同石像鬼，不计入初始狼刀席位）
    let masqueradeSeat = findSeat("假面", true);
    // 风声谍影板子：两个觉醒石像鬼（各自转化一次，最多2个转化者）
    let awakenGargoyleSeats = getSeats("觉醒石像鬼").filter(s => playerMap.find(p => p.seat === s).role === "觉醒石像鬼");
    // 风声谍影特有角色（好人阵营）
    let bearSeat = findSeat("熊", true);
    let pufferfishSeat = findSeat("河豚", true);
    let whiteCatSeat = findSeat("白猫", true);
    let lonelyGirlSeat = findSeat("孤独少女", true);
    // 石像鬼不带"狼"字，用 isWolfRole 兜住；未带刀前和觉醒隐狼一样不计入狼刀席位
    let allWolfSeats = playerMap.filter(p => isWolfRole(p.role)).map(p => p.seat);
    let wolfSeats = allWolfSeats.filter(s => s !== hiddenWolfSeat && s !== findSeat("石像鬼", true) && s !== masqueradeSeat);

    gameState = {
        day: 1,
        players: playerCount,
        playerMap: playerMap,
        winModeOverride: presetWinMode || null,   // 预设指定的胜负模式（'屠边'/'屠城'），null=按人数默认
        wolfSeats: wolfSeats,
        allWolfSeats: allWolfSeats,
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
        autoExilePicks: new Set(),    // 由最高票/PK自动预选的出局座位
        sheriffWeighted: false        // 白天放逐投票时，警长票是否计 1.5 票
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
    // 风声谍影：卡刀机制 + 转化者狼阵营维护
    if (isFengshengBoard()) {
        syncFengshengConverted();
        syncFengshengKnife();
    }

    let html = '';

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
        const loneWolves = [gameState.hiddenWolfSeat, ...convertedSeats].filter(s => s && !gameState.deadHistory.has(s));
        if (aliveGargoyles.length === 0 && loneWolves.length > 1) {
            knifeHint = `<span style="color:#c0392b; font-weight:bold;">（卡刀：${loneWolves.join('、')}号 互不见面，无法出刀）</span>`;
        } else if (aliveGargoyles.length === 0 && loneWolves.length === 1) {
            knifeHint = `<span style="color:#e67e22; font-weight:bold;">（孤狼 ${loneWolves[0]}号 带刀）</span>`;
        }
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
                    <span style="font-weight:bold; font-size:14px; color:#d35400;">🗳️ 竞选投票:</span>
                    <button type="button" class="btn-mini-add" onclick="addSheriffVoteRow()">+ 记录得票</button>
                </div>
                <div id="vote-sheriff-list"></div>

                <div id="sheriff-pk-panel" class="pk-panel" style="display:none;">
                    <span class="action-title">⚔️ 警长竞选 · 平票PK轮</span>
                    <div class="pk-hint">PK台上: <span id="sheriff-pk-candidates-label">—</span>（仅可投给PK台上的候选人）</div>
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
        <label id="chk-sheriff-1-5-wrap" style="font-size:12px; color:#7f8c8d; align-items:center; gap:4px; margin:0 0 4px 0; display:none;">
            <input type="checkbox" id="chk-sheriff-1-5" onchange="toggleSheriffWeight(this)"> 警长票计 1.5 票（影响平票判定）
        </label>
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

function getSheriffVoters() {
    let up = Array.from(document.querySelectorAll('.cb-up:checked')).map(cb => parseInt(cb.value));
    let all = getSheriffStageAlivePlayers();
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
        if (status) status.innerHTML = `<span style="color:#e67e22;">⚠️ 平票：${normalTop.leaders.join('、')}号，请进行 PK 轮投票</span>`;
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

function syncSheriffPkCandidates(leaders) {
    let label = document.getElementById('sheriff-pk-candidates-label');
    if (label) label.textContent = leaders.map(l => l + '号').join('、');
    gameState.sheriffPkCandidates = leaders.slice();

    document.querySelectorAll('#sheriff-pk-list .vote-row').forEach(row => {
        let select = row.querySelector('.vote-target');
        if (!select) return;
        let oldVal = select.value;
        select.innerHTML = leaders.map(c => `<option value="${c}号">${c}号</option>`).join('');
        if (leaders.map(c => c + '号').includes(oldVal)) select.value = oldVal;
    });
}

function addSheriffPkVoteRow() {
    let cands = gameState.sheriffPkCandidates || [];
    if (cands.length === 0) { alert('暂无 PK 候选人，请先完成竞选投票并出现平票。'); return; }
    let container = document.getElementById('sheriff-pk-list');
    if (!container) return;

    let voters = getSheriffVoters();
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
    refreshExileWeightToggle();
    let box = document.getElementById('badge-flow-box');
    if (!box) return;

    if (gameState.badgeLost || !gameState.sheriff) {
        box.innerHTML = '';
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
}

function loseBadge() {
    if (confirm("确认警徽流失/撕警徽？警徽框将彻底关闭")) {
        gameState.badgeLost = true;
        gameState.sheriff = null;
        updateBadgeBox();
    }
}

// 【新增】白天放逐：警长 1.5 票开关
function refreshExileWeightToggle() {
    let cb = document.getElementById('chk-sheriff-1-5');
    let wrap = document.getElementById('chk-sheriff-1-5-wrap');
    if (!cb || !wrap) return;
    let hasSheriff = !!(gameState.sheriff && !gameState.badgeLost);
    wrap.style.display = hasSheriff ? 'inline-flex' : 'none';
    if (!hasSheriff) {
        gameState.sheriffWeighted = false;
        cb.checked = false;
    } else {
        cb.checked = !!gameState.sheriffWeighted;
    }
}

function toggleSheriffWeight(cb) {
    gameState.sheriffWeighted = cb.checked;
    autoCalculateExilePk();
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
    let weighted = !!(gameState.sheriffWeighted && gameState.sheriff && !gameState.badgeLost);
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
    }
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

    // 夜晚结算：倒牌入库后立刻判定一次胜负
    let nightResult = evaluateGame(new Set(gameState.deadHistory));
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
            S('sheriff', summarizeVotes('sheriff-pk-list', '警长竞选PK票型', getSheriffVoters()));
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

    let eWeighted = !!(gameState.sheriffWeighted && gameState.sheriff && !gameState.badgeLost);
    S('exile', summarizeVotes('vote-exile-list', '白天放逐票型', getEligibleVoters()));
    if (eWeighted) S('exile', `<span style="color:#7f8c8d; font-size:12px;">（警长 ${gameState.sheriff}号 票计 1.5 票）</span><br>`);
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
        gameState.deadHistory.add(d);
        gameState.deathCause[d] = (gameState.dayCause && gameState.dayCause[d]) || 'exile';
    });

    // 白天结算：出局入库后再判定一次胜负
    let dayResult = evaluateGame(new Set(gameState.deadHistory));
    if (dayResult.winner) {
        S('dayResult', `🏆 <strong>[白天结算]</strong> <span style="color:${dayResult.winner === '好人' ? 'green' : 'red'}">${dayResult.winner}胜利</span>：${dayResult.reason}<br>`);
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
    ['merchant', 'gargoyle', 'grave', 'guard', 'dreamer', 'dancer', 'masquerade', 'agNight', 'knife',
     'awakenWK', 'awakenBeauty', 'beauty', 'hiddenWolf', 'seer', 'witch', 'lamp', 'mirror',
     'lonelyGirl', 'bear', 'awakenDreamer', 'nightDeaths', 'nightResult',
     'custom', 'sheriff', 'knight', 'awakenKnight', 'whiteWolf', 'agDay', 'gun',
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

    // 狼刀 / 守卫 / 毒药 / 摄梦人 / 隐狼刀毒 / 幸运儿礼物 任一变化 -> 重算本夜倒牌名单
    // 查验类（预言家 / 灯影 / 魔镜）也要重算：验到恶灵骑士会立刻反弹倒牌
    if (['wolf', 'guard', 'poison', 'dreamer', 'hwKnife', 'hwPoison', 'lucky',
        'seer', 'lamp', 'mirror', 'hwGuard', 'hwSeer', 'awakenDream'].includes(groupName)) {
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

// ==================== 夜间死亡自动联动（100% 读取 gameState 单一数据源） ====================
function recalcAutoNightDeaths() {
    if (!gameState.autoNightDeaths) gameState.autoNightDeaths = new Set();
    if (!gameState.manualNightDeaths) gameState.manualNightDeaths = new Set();
    let next = new Set();
    let cause = {};

    const healed = !!gameState.witchHealActive;
    const wolf = toSeatNum(gameState.wolfTonight), poison = gameState.poisonTonight;
    const guard = toSeatNum(gameState.guardTonight), merchant = gameState.merchantTargetTonight;
    const dream = gameState.dreamTonight;
    const hwDream = gameState.hiddenWolfDream;
    const hwKnife = gameState.hwKnifeTonight, hwPoison = gameState.hwPoisonTonight;
    const hwGuard = gameState.hwGuardTonight;
    const luckyVal = gameState.luckyTargetTonight;
    const luckyPoison = (gameState.luckySkill === '毒药') ? luckyVal : null;
    const luckyGuard = (gameState.luckySkill === '守护') ? luckyVal : null;

    // 梦游者 / 梦语者免疫一切夜间伤害；觉醒守卫的「觉醒守护」是绝对守护：不会以任何方式出局（对毒也有效）
    // 隐狼模仿摄梦人后，其梦游者（hwDream）同样免疫夜间伤害。
    const absImmune = s => s !== null && gameState.awakenGuardUsed
        && gameState.awakenGuardTarget != null && s === gameState.awakenGuardTarget;
    const nightImmune = s => s !== null && (s === dream || s === hwDream || s === gameState.awakenDreamed || absImmune(s));
    // 【规则】所有「守护类」能力都【只挡狼刀】，挡不了女巫的毒 ——
    // 普通守卫 / 觉醒隐狼模仿的守卫 / 幸运儿拿到的守护礼物，被守者挨了毒照样出局。
    // 舞者参舞当夜共舞三人免疫狼刀（同样只挡狼刀，不挡毒）。
    const danceImmuneList = (gameState.dancerIncluded && gameState.dancerDanceSeats) || [];
    const knifeImmune = s => s !== null && (s === guard || s === hwGuard || s === luckyGuard
        || danceImmuneList.includes(s));
    // 舞者 / 假面免疫女巫的毒药（及隐狼·毒、幸运儿·毒等一切毒药机制）
    const poisonImmune = s => s !== null && (s === gameState.dancerSeat || s === gameState.masqueradeSeat);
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

    // ===== 觉醒摄梦人：第二夜起可将梦语者「梦语出局」 =====
    // 这是摄梦人的主动技能（不是夜间伤害），但会被觉醒守卫的绝对守护挡下（任何方式都不出局）。
    if (gameState.awakenDreamed != null && gameState.awakenDreamKill) {
        next.add(gameState.awakenDreamed);
        if (!cause[gameState.awakenDreamed]) cause[gameState.awakenDreamed] = 'dreamword';
    }

    // ===== 舞者：三人共舞阵营判定（第二夜起；按面具改变后的阵营） =====
    // 三人同阵营 -> 无事发生；不同阵营 -> 人数少的一方死亡。
    // 这是舞者的主动技能，会被觉醒守卫的绝对守护挡下（排在其后）。
    if (gameState.dancerSeat && !gameState.deadHistory.has(gameState.dancerSeat)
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
    if (gameState.awakenGuardUsed && gameState.awakenGuardTarget != null) {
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

    html += `
    <div style="font-size:13px; margin:6px 0 4px 0;">
        已模仿 <b>${m}号</b>，获得身份 ${autoRoleLabel(m)}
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

// ==================== 石像鬼 ====================
// 其它狼全部出局 -> 自动带刀并并入狼刀序列（与觉醒隐狼同一套机制）
function syncGargoyleArmed() {
    if (!gameState.gargoyleSeat) return;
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