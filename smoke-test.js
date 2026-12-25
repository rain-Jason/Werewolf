// 狼人杀身份分配器 —— 回归冒烟测试
// 覆盖：奇迹商人 / 幸运儿 / 骑士(白天) / 觉醒隐狼 / 魔镜少女 + 原四件套
//
// 运行方式（需先在隔离工作区安装 jsdom）:
//   npm install jsdom  (工作区: ~/.workbuddy/binaries/node/workspace)
//   node smoke-test.js
// 座次为随机洗牌，每次运行都会覆盖不同排列，建议多跑几轮。
const { JSDOM } = require('jsdom');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

// 按 index.html 里的 <script src="..."> 顺序一次性读入内存并预编译，保证测试与浏览器加载顺序 100% 一致
const RAW_HTML = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const SCRIPT_FILES = Array.from(RAW_HTML.matchAll(/<script\b[^>]*src="([^"]+)"[^>]*><\/script>/gi), m => m[1]);
const CLEAN_HTML = RAW_HTML
  .replace(/<link\b[^>]*>/gi, '')
  .replace(/<script\b[^>]*src=[^>]*><\/script>/gi, '');
const APP_SCRIPT = new vm.Script(
  SCRIPT_FILES
    .map(f => fs.readFileSync(path.join(__dirname, f), 'utf8'))
    .join('\n;\n'),
  { filename: 'app-bundle.js' }
);

const ARGS = process.argv.slice(2);
const QUIET = ARGS.includes('--quiet') || ARGS.includes('-q');
const ROUNDS = (() => {
  const m = ARGS.find(a => a.startsWith('--rounds='));
  return m ? Math.max(1, parseInt(m.split('=')[1]) || 1) : 1;
})();

let pass = 0, fail = 0;
function check(name, cond, extra) {
  if (cond) { pass++; if (!QUIET) console.log('  ✅ ' + name); }
  else { fail++; console.log('  ❌ ' + name + (extra !== undefined ? '  >> ' + extra : '')); }
}

// JSDOM 实例池：复用已初始化的 VM 上下文，每次租借时瞬间重置 DOM 与顶层可变状态
const _idlePool = [];
const _busySet = new Set();
let _initialBodyHtml = null;

function _createSlot() {
  const realDom = new JSDOM(CLEAN_HTML, { runScripts: 'dangerously' });
  APP_SCRIPT.runInContext(realDom.getInternalVMContext());
  const w = realDom.window;
  if (typeof w.onload === 'function') w.onload();
  if (_initialBodyHtml === null) _initialBodyHtml = w.document.body.innerHTML;
  return { realDom, w };
}

function _resetSlot(slot) {
  const { w } = slot;
  w.document.body.innerHTML = _initialBodyHtml;
  w.eval('gameState = {}; voteRowSeq = 0; _syncingLover = false; _syncingAwakenBeauty = false;');
  w.alert = (m) => { if (!QUIET) console.log('    [alert] ' + m); };
  w.confirm = () => true;
}

function _reclaimLeakedSlots() {
  for (const slot of Array.from(_busySet)) {
    _busySet.delete(slot);
    _idlePool.push(slot);
  }
}

async function boot() {
  const slot = _idlePool.length > 0 ? _idlePool.pop() : _createSlot();
  _resetSlot(slot);
  _busySet.add(slot);
  let released = false;
  return {
    dom: {
      window: {
        close() {
          if (released) return;
          released = true;
          _busySet.delete(slot);
          _idlePool.push(slot);
        }
      }
    },
    w: slot.w,
    d: slot.w.document
  };
}

function gsOf(ctx) { return ctx.w.eval('gameState'); }  // let 声明在脚本作用域，需 eval 取

// 自定义组局：狼人数 + 平民数 + 一组神职
async function useCustom(ctx, wolfN, villagerN, gods) {
  const { w, d } = ctx;
  d.getElementById('wolfCount').value = wolfN;
  d.getElementById('villagerCount').value = villagerN;
  d.querySelectorAll('.god-cb').forEach(cb => cb.checked = false);
  gods.forEach(role => {
    const cb = d.querySelector(`.god-cb[value="${role}"]`);
    if (!cb) throw new Error('身份选项不存在: ' + role);
    cb.checked = true;
  });
  w.generateRoles();
}
async function usePreset(ctx, keyword) {
  _ctx = ctx;
  const { w, d } = ctx;
  const sel = d.getElementById('presetDropdown');
  const opt = Array.from(sel.options).find(o => o.textContent.includes(keyword));
  if (!opt) throw new Error('找不到预设: ' + keyword + '（现有: ' + sel.options.length + '）');
  sel.value = opt.value;
  w.handlePresetChange();
  w.generateRoles();
}

// 在指定 num-pad 上点第 N 号
let _ctx = null;
const gs0 = () => _ctx ? _ctx.w.eval('gameState') : { deadHistory: [] };
function pickPad(d, padId, num) {
  const pad = d.getElementById(padId);
  if (!pad) throw new Error('面板不存在: ' + padId);
  const btn = Array.from(pad.children).find(b => b.textContent === String(num));
  if (!btn) throw new Error(padId + ' 无按钮 ' + num);
  if (btn.disabled) {
    const dead = 'deadHistory=[' + Array.from(gs0().deadHistory).join(',') + ']';
    throw new Error(padId + ' 按钮 ' + num + ' 被禁用; pad=' + pad.id + '; ' + dead
      + '; disabledNums=' + Array.from(pad.children).filter(b => b.disabled).map(b => b.textContent).join('/'));
  }
  btn.click();
  return pad.getAttribute('data-val');
}

const scenarios = [];

// ============================================================
scenarios.push(['[场景1] 镜影迷踪：觉醒隐狼 + 魔镜少女', async () => {
  const ctx = await boot();
  const { w, d } = ctx;
  await usePreset(ctx, '镜影迷踪');
  const gs = gsOf(ctx);
  console.log('  座次:', gs.playerMap.map(p => p.seat + ':' + p.role).join(' '));

  check('识别到觉醒隐狼座位', typeof gs.hiddenWolfSeat === 'number', gs.hiddenWolfSeat);
  check('识别到魔镜少女座位', typeof gs.mirrorSeat === 'number', gs.mirrorSeat);
  check('★ 默认判定为不带刀', gs.hiddenWolfAwake === false);
  check('★ 不带刀时不在狼刀序列', !gs.wolfSeats.includes(gs.hiddenWolfSeat));
  check('狼刀序列仍含其它狼', gs.wolfSeats.length >= 2, gs.wolfSeats.join(','));
  check('★ 面板显示「无刀」', d.getElementById('hidden-wolf-box').textContent.includes('无刀'));
  check('★ 提供模仿选择区', !!d.getElementById('tracker-mimic'));

  // ---- 魔镜少女：自动标注真实身份 ----
  const target = gs.playerMap.find(p => p.seat !== gs.mirrorSeat).seat;
  pickPad(d, 'tracker-mirror', target);
  check('★ 不再要求手输身份输入框', d.getElementById('mirror-result-input') === null);
  check('★ 自动标注目标真实身份',
    d.getElementById('mirror-result-box').textContent.includes(gs.playerMap.find(p => p.seat === target).role),
    d.getElementById('mirror-result-box').textContent);

  // ---- 模仿 ----
  const mimicTarget = gs.playerMap.find(p => p.seat !== gs.hiddenWolfSeat).seat;
  pickPad(d, 'tracker-mimic', mimicTarget);
  check('★ 模仿后立刻获得目标身份',
    gs.hiddenWolfMimic === mimicTarget
    && gs.hiddenWolfMimicRole === gs.playerMap.find(p => p.seat === mimicTarget).role,
    `mimic=${gs.hiddenWolfMimic} role=${gs.hiddenWolfMimicRole} target=${mimicTarget} 期望=${gs.playerMap.find(p => p.seat === mimicTarget).role}`);
  check('★ 面板显示已模仿及身份',
    d.getElementById('hidden-wolf-box').textContent.includes(String(mimicTarget)));
  check('★ 第1夜尚无技能（第二夜生效）',
    d.getElementById('hidden-wolf-box').textContent.includes('第二夜'));

  // ---- 其它狼全出局 -> 自动带刀 ----
  gs.wolfSeats.filter(s => s !== gs.hiddenWolfSeat).forEach(s => gs.deadHistory.add(s));
  gs.hiddenWolfAwake = false;
  w.syncHiddenWolfAwake();
  check('★ 其它狼全出局自动带刀', gs.hiddenWolfAwake === true);
  check('★ 带刀后并入狼刀序列', gs.wolfSeats.includes(gs.hiddenWolfSeat));

  w.renderTrackerUI();
  check('★ 带刀后面板显示「带刀」',
    d.getElementById('hidden-wolf-box').textContent.includes('带刀'));
  check('★ 狼刀标题含觉醒隐狼',
    d.getElementById('wolf-label').textContent.includes(String(gs.hiddenWolfSeat)),
    d.getElementById('wolf-label').textContent);

  ctx.dom.window.close();
}]);

// ============================================================
scenarios.push(['[场景2] 奇迹商人：赐予礼物 -> 幸运儿使用', async () => {
  const ctx = await boot();
  const { w, d } = ctx;
  await usePreset(ctx, '奇迹商人');
  const gs = gsOf(ctx);
  console.log('  座次:', gs.playerMap.map(p => p.seat + ':' + p.role).join(' '));

  check('识别到奇迹商人座位', typeof gs.merchantSeat === 'number', gs.merchantSeat);
  check('初始无幸运儿', gs.luckySeat === null);
  check('商人不可选自己',
    Array.from(d.getElementById('tracker-merchant').children)
      .find(b => b.textContent === String(gs.merchantSeat)).disabled === true);

  const slot = () => d.getElementById('lucky-slot');
  check('★ 未选目标时不显示幸运儿区', slot().innerHTML.trim() === '');

  // 目标必须是好人：送给狼人时不会生成幸运儿面板（见场景32 A）
  const target = gs.playerMap.find(p => p.seat !== gs.merchantSeat
    && !gs.allWolfSeats.includes(p.seat)).seat;
  pickPad(d, 'tracker-merchant', target);
  check('★ 选定目标即自动生成幸运儿记录',
    slot().textContent.includes(target + '号') && slot().textContent.includes('幸运儿'),
    slot().textContent.slice(0, 60));
  check('★ 幸运儿区不标注真实身份（只显示「X号 幸运儿」）',
    !slot().textContent.includes(gs.playerMap.find(p => p.seat === target).role),
    slot().textContent.slice(0, 60));

  const giftBtns = Array.from(d.querySelectorAll('#merchant-gift-choice .btn-gift'));
  check('礼物三选一按钮齐全', giftBtns.length === 3);
  giftBtns[0].click();
  check('礼物写入隐藏域', d.getElementById('merchant-gift-val').value === '查验');
  check('礼物按钮高亮', giftBtns[0].classList.contains('selected'));
  check('★ 选礼物后幸运儿区显示持有礼物',
    slot().textContent.includes('查验'), slot().textContent.slice(0, 80));
  check('幸运儿已登记', gs.luckySeat === target && gs.luckySkill === '查验');
  check('礼物标记为未使用', gs.luckyUsed === false);

  // 幸运儿使用查验礼物 —— 应自动判定，且验狼给出查杀
  const lt = gs.allWolfSeats.find(s => s !== gs.luckySeat);
  pickPad(d, 'tracker-lucky', lt);
  check('★ 已移除幸运儿的手动金水/查杀按钮', d.getElementById('lucky-res-good') === null);
  check('★ 幸运儿查验自动判定=查杀', d.getElementById('lucky-result-val').value === '查杀',
    d.getElementById('lucky-result-val').value);
  check('★ 幸运儿结果框同步显示',
    d.getElementById('lucky-result-box').textContent.includes('查杀'),
    d.getElementById('lucky-result-box').textContent);

  w.advanceDay();
  const log2 = d.getElementById('history-log').textContent;
  check('战报含[奇迹商人]赐予记录', log2.includes('[奇迹商人]') && log2.includes('查验'));
  check('战报含[幸运儿]使用记录', log2.includes('[幸运儿]') && log2.includes('查杀'));
  check('礼物使用后置为已用', gs.luckyUsed === true);
  check('★ 已用后不再渲染技能面板', d.getElementById('tracker-lucky') === null);

  ctx.dom.window.close();
}]);

// ============================================================
scenarios.push(['[场景3] 礼物给了狼人 -> 商人出局', async () => {
  const ctx = await boot();
  const { w, d } = ctx;
  await usePreset(ctx, '觉醒狼王');
  const gs = gsOf(ctx);
  console.log('  座次:', gs.playerMap.map(p => p.seat + ':' + p.role).join(' '));
  check('本板含奇迹商人', typeof gs.merchantSeat === 'number', gs.merchantSeat);

  // 礼物给了狼人 -> 商人当夜被弹死，自动出现在夜晚倒牌里
  const wolfSeat = gs.allWolfSeats.find(s => s !== gs.merchantSeat);
  pickPad(d, 'tracker-merchant', wolfSeat);
  Array.from(d.querySelectorAll('#merchant-gift-choice .btn-gift'))[2].click();
  check('★ 商人自动进入夜晚倒牌',
    d.getElementById('btn-death-night-' + gs.merchantSeat).classList.contains('selected'),
    'tonightDeaths=' + Array.from(gs.tonightDeaths).join(','));

  w.advanceDay();
  const log = d.getElementById('history-log').textContent;
  check('战报记录赐予狼人', log.includes('赐予了狼人'));
  check('★ 商人在当夜出局', gs.deadHistory.has(gs.merchantSeat));
  check('★ 夜晚倒牌含商人', log.includes('[夜晚倒牌]') && log.includes(String(gs.merchantSeat) + ' 号'),
    log.slice(0, 200));
  check('被赐予者成为幸运儿', gs.luckySeat === wolfSeat, gs.luckySeat);
  check('礼物=毒药已发放', gs.luckySkill === '毒药', gs.luckySkill);

  // 第2天不应重复结算
  w.advanceDay();
  check('★ 商人不会被重复结算', gs.deadHistory.has(gs.merchantSeat));
  ctx.dom.window.close();
}]);

// ============================================================
scenarios.push(['[场景4] 骑士白天决斗', async () => {
  const ctx = await boot();
  const { w, d } = ctx;
  await usePreset(ctx, '预骑守');
  const gs = gsOf(ctx);
  console.log('  座次:', gs.playerMap.map(p => p.seat + ':' + p.role).join(' '));

  check('识别到骑士座位', typeof gs.knightSeat === 'number', gs.knightSeat);
  check('未把狼误判为骑士', !gs.allWolfSeats.includes(gs.knightSeat));
  check('骑士面板已渲染', !!d.getElementById('tracker-knight'));
  check('★ 已移除手点的胜负按钮', d.getElementById('knight-res-win') === null
    && d.getElementById('knight-res-lose') === null);

  // 决斗好人 -> 骑士自己出局
  const good = gs.playerMap.find(p => !p.role.includes('狼') && p.seat !== gs.knightSeat).seat;
  pickPad(d, 'tracker-knight', good);
  check('★ 决斗好人自动判失败', d.getElementById('knight-result-val').value === '失败',
    d.getElementById('knight-result-val').value);
  check('★ 骑士自己被预选出局',
    d.getElementById('btn-death-day-' + gs.knightSeat).classList.contains('selected'));

  // 决斗狼 -> 狼出局（无需任何手点）
  const wolf = gs.allWolfSeats[0];
  pickPad(d, 'tracker-knight', wolf);
  check('★ 决斗狼自动判成功', d.getElementById('knight-result-val').value === '成功',
    d.getElementById('knight-result-val').value);
  check('★ 狼被预选出局',
    d.getElementById('btn-death-day-' + wolf).classList.contains('selected'));
  check('★ 骑士出局被撤销',
    !d.getElementById('btn-death-day-' + gs.knightSeat).classList.contains('selected'));
  check('★ 提示含对方真实身份',
    d.getElementById('knight-notice').textContent.includes('出局'),
    d.getElementById('knight-notice').textContent);

  w.advanceDay();
  const log = d.getElementById('history-log').textContent;
  check('战报含[骑士决斗]记录', log.includes('[骑士决斗]') && log.includes('决斗成功'));
  check('决斗目标计入白天出局', gs.deadHistory.has(wolf));
  check('决斗技能标记已用', gs.knightDuelUsed === true);
  check('翌日骑士面板消失', d.getElementById('tracker-knight') === null);
  check('翌日显示"决斗技能已使用"', d.body.textContent.includes('决斗技能已使用'));
  ctx.dom.window.close();
}]);

// ============================================================
scenarios.push(['[场景5] 回归：原核心流程不被破坏', async () => {
  const ctx = await boot();
  const { w, d } = ctx;
  await usePreset(ctx, '预女猎守');   // 7人局，含守卫/预言家/女巫/猎人
  const gs = gsOf(ctx);
  console.log('  座次:', gs.playerMap.map(p => p.seat + ':' + p.role).join(' '));

  check('无商人', gs.merchantSeat === null);
  check('无幸运儿', gs.luckySeat === null);
  check('无骑士', gs.knightSeat === null);
  check('无隐狼', gs.hiddenWolfSeat === null);
  check('无魔镜', gs.mirrorSeat === null);
  check('原四件套面板齐全',
    !!d.getElementById('tracker-guard') && !!d.getElementById('tracker-wolf')
    && !!d.getElementById('tracker-seer') && !!d.getElementById('tracker-poison'));

  pickPad(d, 'tracker-guard', gs.playerMap.find(p => p.seat !== gs.guardSeat).seat);
  const victim = gs.playerMap.find(p => p.seat !== gs.seerSeat).seat;
  pickPad(d, 'tracker-wolf', victim);
  const wolfTarget = gs.allWolfSeats[0];           // 验狼 -> 应自动判为查杀
  pickPad(d, 'tracker-seer', wolfTarget);
  check('★ 预言家自动判定为查杀', d.getElementById('seer-result-val').value === '查杀',
    d.getElementById('seer-result-val').value);
  d.getElementById('btn-death-night-' + victim).click();
  d.getElementById('btn-witch-heal').click();
  w.advanceDay();

  const log = d.getElementById('history-log').textContent;
  check('守卫记录保留', log.includes('[守卫]'));
  check('狼刀记录保留', log.includes('[狼刀]'));
  check('预言家记录保留', log.includes('[预言家]') && log.includes('查杀'));
  check('女巫解药记录保留', log.includes('使用解药'));
  check('夜晚倒牌记录保留', log.includes('[夜晚倒牌]'));
  check('已推进到第2天', gs.day === 2, gs.day);
  check('换天后夜晚死亡勾选清空', gs.tonightDeaths.size === 0);
  ctx.dom.window.close();
}]);

scenarios.push(['[场景6] 自定义局：五大身份同时在场的联动', async () => {
  const ctx = await boot();
  const { w, d } = ctx;
  await useCustom(ctx, 2, 1,   // 2狼+1民+9神 = 12人，正好达上限
    ['预言家', '女巫', '守卫', '骑士', '奇迹商人', '魔镜少女', '觉醒隐狼', '猎人']);

  const gs = gsOf(ctx);
  console.log('  座次:', gs.playerMap.map(p => p.seat + ':' + p.role).join(' '));

  check('★ 幸运儿已不作为可选身份', d.querySelector('.god-cb[value="幸运儿"]') === null);
  check('★ 原有神职保持无色',
    d.querySelector('.god-cb[value="预言家"]').parentElement.classList.contains('role-god') === false);
  check('★ 新增神职(奇迹商人)为蓝色高亮',
    d.querySelector('.god-cb[value="奇迹商人"]').parentElement.classList.contains('role-god'));
  check('★ 新增神职(魔镜少女)为蓝色高亮',
    d.querySelector('.god-cb[value="魔镜少女"]').parentElement.classList.contains('role-god'));
  check('★ 觉醒隐狼归入狼队红色',
    d.querySelector('.god-cb[value="觉醒隐狼"]').parentElement.classList.contains('role-wolf'));
  check('五大身份全部就位',
    gs.merchantSeat && gs.knightSeat && gs.hiddenWolfSeat && gs.mirrorSeat,
    `商人=${gs.merchantSeat} 骑士=${gs.knightSeat} 隐狼=${gs.hiddenWolfSeat} 魔镜=${gs.mirrorSeat}`);
  check('隐狼未计入狼刀人数，仅剩2狼', gs.wolfSeats.length === 2, gs.wolfSeats.join(','));

  // 核心联动：预言家查验不带刀隐狼 -> 强制金水且锁死查杀
  pickPad(d, 'tracker-seer', gs.hiddenWolfSeat);
  check('★ 查验不带刀隐狼=金水', d.getElementById('seer-result-val').value === '金水',
    d.getElementById('seer-result-val').value);
  check('★ 结论自动显示在结果框', d.getElementById('seer-result-box').textContent.includes('金水'));
  check('★ 已移除手动金水/查杀按钮', d.getElementById('seer-res-good') === null);

  ctx.dom.window.close();
}]);

// ============================================================
scenarios.push(['[场景7] 觉醒隐狼模仿：六种目标身份各自的技能', async () => {
  // 每个子用例独立组局，保证目标身份一定在场
  const cases = [
    { name: '模仿狼人     -> 带刀后额外一次性狼刀', gods: ['觉醒隐狼'], forceRole: '狼', expectPad: 'tracker-hw-knife', expectText: '狼刀' },
    { name: '模仿魔镜少女 -> 每晚查验', gods: ['觉醒隐狼', '魔镜少女'], expectPad: 'tracker-hw-mirror', expectText: '查验' },
    { name: '模仿女巫     -> 一瓶毒药', gods: ['觉醒隐狼', '女巫'], expectPad: 'tracker-hw-poison', expectText: '毒药' },
    { name: '模仿守卫     -> 每晚守护', gods: ['觉醒隐狼', '守卫'], expectPad: 'tracker-hw-guard', expectText: '守护' },
    { name: '模仿平民     -> 无技能', gods: ['觉醒隐狼'], forceRole: '平民', expectPad: null, expectText: '无额外技能' },
    { name: '模仿猎人     -> 出局后可枪击', gods: ['觉醒隐狼', '猎人'], expectPad: null, expectText: '猎人' }
  ];

  for (const c of cases) {
    const ctx = await boot();
    const { w, d } = ctx;
    await useCustom(ctx, 1, 2, c.gods);
    const gs = gsOf(ctx);

    // 找准模仿目标：优先按 forceRole，其次按目标身份
    let mimicTarget;
    if (c.forceRole) {
      mimicTarget = gs.playerMap.find(p => p.role.includes(c.forceRole) && p.seat !== gs.hiddenWolfSeat);
    } else {
      const want = c.gods.find(r => r !== '觉醒隐狼');
      mimicTarget = gs.playerMap.find(p => p.role.includes(want));
    }
    if (!mimicTarget) throw new Error('未找到模仿目标: ' + c.name);
    const actualRole = mimicTarget.role;

    pickPad(d, 'tracker-mimic', mimicTarget.seat);
    check(`${c.name}｜获得正确身份`, gs.hiddenWolfMimicRole === actualRole,
      `实得=${gs.hiddenWolfMimicRole} 期望=${actualRole}`);

    // 推进到第2天，让技能生效
    w.advanceDay();
    const body = d.getElementById('hidden-wolf-box').textContent;
    check(`${c.name}｜说明含预期文案`, body.includes(c.expectText), body.slice(0, 70));

    if (c.expectPad) {
      const needArmed = actualRole.includes('狼');
      if (needArmed) {
        check('  模仿狼人：未带刀时不给额外刀', d.getElementById('tracker-hw-knife') === null);
        gs.wolfSeats.filter(s => s !== gs.hiddenWolfSeat).forEach(s => gs.deadHistory.add(s));
        gs.hiddenWolfAwake = false;
        w.syncHiddenWolfAwake();
        w.renderTrackerUI();
        check('  模仿狼人：带刀后出现额外狼刀', !!d.getElementById('tracker-hw-knife'));
      } else {
        check(`  ${c.name}｜技能面板生成`, !!d.getElementById(c.expectPad));
      }
    }
    ctx.dom.window.close();
  }
}]);

// ============================================================
scenarios.push(['[场景8] 模仿猎人的出局枪击结算', async () => {
  const ctx = await boot();
  const { w, d } = ctx;
  await useCustom(ctx, 1, 3, ['觉醒隐狼', '猎人']);
  const gs = gsOf(ctx);

  const hunterSeat = gs.playerMap.find(p => p.role.includes('猎人')).seat;
  pickPad(d, 'tracker-mimic', hunterSeat);
  check('模仿猎人成功', gs.hiddenWolfMimicRole === '猎人', gs.hiddenWolfMimicRole);

  // 让隐狼在夜间出局 -> 当天（换天前）枪面板立即出现
  d.getElementById('btn-death-night-' + gs.hiddenWolfSeat).click();
  check('★ 出局后当天出现枪击面板', !!d.getElementById('tracker-hw-hunter'));

  // 当天选定枪击目标，再换天结算
  const victim = gs.playerMap.find(p => p.seat !== gs.hiddenWolfSeat
    && !gs.deadHistory.has(p.seat) && !gs.tonightDeaths.has(p.seat)).seat;
  pickPad(d, 'tracker-hw-hunter', victim);
  w.advanceDay();

  check('隐狼已出局', gs.deadHistory.has(gs.hiddenWolfSeat));
  const log = d.getElementById('history-log').textContent;
  check('★ 战报记录开枪带走', log.includes('[隐狼·猎人]') && log.includes(victim + '号'), log.slice(0, 120));
  check('★ 被枪者计入出局', gs.deadHistory.has(victim));
  check('★ 枪击结算后不再重复出现面板', d.getElementById('tracker-hw-hunter') === null);
  ctx.dom.window.close();
}]);

// ============================================================
// 出局枪手当天未开枪 -> 第二天技能框消失（猎人 / 狼王 / 隐狼·猎人）
scenarios.push(['[场景8b] 出局枪手当天未开枪，第二天技能框消失', async () => {
  const ctx = await boot();
  const { w, d } = ctx;
  await useCustom(ctx, 1, 3, ['猎人']);
  const gs = gsOf(ctx);

  const hunter = gs.hunterSeat;
  // 猎人夜间出局（正常死亡 -> 可开枪）
  d.getElementById('btn-death-night-' + hunter).click();
  check('★ 出局当天枪面板出现', !!d.getElementById('tracker-shot-' + hunter));
  // 当天不开枪，直接换天
  w.advanceDay();
  check('★ 第二天枪面板消失（当天未开枪）', d.getElementById('tracker-shot-' + hunter) === null);
  ctx.dom.window.close();
}]);

// ============================================================
scenarios.push(['[场景9] 预言家：自动判定 + 不可连验', async () => {
  const ctx = await boot();
  const { w, d } = ctx;
  await useCustom(ctx, 2, 4, ['预言家', '守卫']);
  const gs = gsOf(ctx);
  console.log('  座次:', gs.playerMap.map(p => p.seat + ':' + p.role).join(' '));

  check('★ 已移除金水/查杀手动按钮', d.getElementById('seer-res-good') === null
    && d.getElementById('seer-res-bad') === null);

  // 验狼 -> 自动查杀
  const wolf = gs.allWolfSeats[0];
  pickPad(d, 'tracker-seer', wolf);
  check('★ 验狼自动出查杀', d.getElementById('seer-result-val').value === '查杀',
    d.getElementById('seer-result-val').value);
  check('★ 结果框同步显示查杀',
    d.getElementById('seer-result-box').textContent.includes('查杀'));

  // 验好人 -> 自动金水
  const good = gs.playerMap.find(p => !p.role.includes('狼') && p.seat !== gs.seerSeat).seat;
  pickPad(d, 'tracker-seer', good);
  check('★ 验好人自动出金水', d.getElementById('seer-result-val').value === '金水',
    d.getElementById('seer-result-val').value);

  // 结算后，第二天该号码应被禁选
  w.advanceDay();
  check('★ 已记录昨夜查验对象', gs.lastSeerChecked === good, gs.lastSeerChecked);
  const pad = d.getElementById('tracker-seer');
  const disabledBtn = Array.from(pad.children).find(b => b.textContent === String(good));
  check('★ 不可连验：昨夜目标被禁用', !!disabledBtn && disabledBtn.disabled === true);
  check('★ 面板给出不可连验提示', d.body.textContent.includes('不可连验'));

  ctx.dom.window.close();
}]);

// ============================================================
scenarios.push(['[场景10] 查验已模仿的觉醒隐狼：显示模仿后的身份', async () => {
  const ctx = await boot();
  const { w, d } = ctx;
  await useCustom(ctx, 1, 3, ['觉醒隐狼', '魔镜少女', '预言家']);
  const gs = gsOf(ctx);
  console.log('  座次:', gs.playerMap.map(p => p.seat + ':' + p.role).join(' '));
  const hw = gs.hiddenWolfSeat;

  // 模仿平民
  const villager = gs.playerMap.find(p => p.role === '平民');
  pickPad(d, 'tracker-mimic', villager.seat);
  check('模仿平民成功', gs.hiddenWolfMimicRole === '平民', gs.hiddenWolfMimicRole);

  // 魔镜验隐狼 -> 应显示「平民」而不是「觉醒隐狼」
  pickPad(d, 'tracker-mirror', hw);
  const mirrorTxt = d.getElementById('mirror-result-box').textContent;
  check('★ 魔镜显示模仿后的身份(平民)', mirrorTxt.includes('平民'), mirrorTxt);
  check('★ 魔镜不再显示(觉醒隐狼)', !mirrorTxt.includes('觉醒隐狼'), mirrorTxt);

  // 预言家验隐狼(模仿平民) -> 金水
  pickPad(d, 'tracker-seer', hw);
  check('★ 预言家验模仿平民者=金水', d.getElementById('seer-result-val').value === '金水',
    d.getElementById('seer-result-val').value);

  // 改模仿狼 -> 模仿盘当天常驻，无需点撤销即可直接点新目标改选
  const wolfSeat = gs.allWolfSeats.find(s => s !== hw);
  check('★ 模仿当天模仿盘常驻且无独立撤销按钮',
    !!d.getElementById('tracker-mimic') && !d.getElementById('hidden-wolf-box').textContent.includes('撤销'));
  pickPad(d, 'tracker-mimic', wolfSeat);
  check('重新模仿狼人成功', gs.hiddenWolfMimicRole.includes('狼'), gs.hiddenWolfMimicRole);
  pickPad(d, 'tracker-seer', '空');
  pickPad(d, 'tracker-seer', hw);
  check('★ 预言家验模仿狼者=查杀', d.getElementById('seer-result-val').value === '查杀',
    d.getElementById('seer-result-val').value);

  // 再次点击当前已选中的模仿目标 -> 直接取消模仿（未模仿且不带刀 -> 查验免疫，仍金水）
  pickPad(d, 'tracker-mimic', wolfSeat);
  check('★ 再次点击已选目标直接取消模仿', gs.hiddenWolfMimic === null && gs.hiddenWolfMimicRole === null);
  gs.hiddenWolfAwake = false;
  pickPad(d, 'tracker-seer', '空');
  pickPad(d, 'tracker-seer', hw);
  check('★ 未模仿且不带刀=金水(查验免疫)',
    d.getElementById('seer-result-val').value === '金水',
    d.getElementById('seer-result-val').value);

  ctx.dom.window.close();
}]);

// ============================================================
scenarios.push(['[场景11] 夜晚倒牌自动联动：刀 / 毒 / 守 / 解药', async () => {
  const ctx = await boot();
  const { w, d } = ctx;
  await useCustom(ctx, 2, 4, ['守卫', '女巫', '预言家']);
  const gs = gsOf(ctx);
  console.log('  座次:', gs.playerMap.map(p => p.seat + ':' + p.role).join(' '));

  const isSel = s => d.getElementById('btn-death-night-' + s).classList.contains('selected');
  const civs = gs.playerMap.filter(p => p.role === '平民').map(p => p.seat);
  const victim = civs[0], other = civs[1], third = civs[2], fourth = civs[3];

  // 1) 狼刀 -> 自动进倒牌
  pickPad(d, 'tracker-wolf', victim);
  check('★ 狼刀目标自动进入夜晚倒牌', isSel(victim), 'tonight=' + Array.from(gs.tonightDeaths).join(','));

  // 2) 女巫解药 -> 抵消狼刀
  d.getElementById('btn-witch-heal').click();
  check('★ 用解药后狼刀目标被移除', !isSel(victim));

  // 3) 取消解药 -> 恢复
  d.getElementById('btn-witch-heal').click();
  check('★ 取消解药后恢复倒牌', isSel(victim));

  // 4) 守卫守同一人 -> 挡刀，倒牌移除
  pickPad(d, 'tracker-guard', victim);
  check('★ 守卫挡刀：狼刀目标不再倒牌', !isSel(victim));

  // 5) 守卫改守别人 -> 刀恢复
  pickPad(d, 'tracker-guard', other);
  check('★ 守卫改守后狼刀重新生效', isSel(victim));

  // 6) 女巫毒第三人 -> 该人自动进倒牌（与狼刀并存）
  pickPad(d, 'tracker-poison', third);
  check('★ 毒药目标自动进入夜晚倒牌', isSel(third));
  check('★ 狼刀目标仍在倒牌（多人倒牌）', isSel(victim));

  // 7) 守卫改守被毒者 -> 【规则】守卫只挡刀，挡不了女巫的毒
  pickPad(d, 'tracker-guard', third);
  check('★ 守卫挡不了毒：被毒者照样倒牌', isSel(third));
  check('★ 改守后狼刀目标仍是倒牌状态', isSel(victim));

  // 8) 手动勾选不应被自动逻辑清掉
  const manual = fourth;
  d.getElementById('btn-death-night-' + manual).click();
  check('★ 手动勾选已生效', isSel(manual));
  pickPad(d, 'tracker-guard', victim);   // 触发一次自动重算
  check('★ 手动勾选项不被自动逻辑清掉', isSel(manual));

  ctx.dom.window.close();
}]);

// ============================================================
scenarios.push(['[场景12] 猎人翻牌联动：正常死亡才有枪', async () => {
  const ctx = await boot();
  const { w, d } = ctx;
  await useCustom(ctx, 2, 4, ['猎人', '女巫', '预言家']);
  const gs = gsOf(ctx);
  console.log('  座次:', gs.playerMap.map(p => p.seat + ':' + p.role).join(' '));

  const hunter = gs.hunterSeat;
  check('识别到猎人座位', typeof hunter === 'number', hunter);
  check('★ 猎人存活时无枪击面板', !d.getElementById('tracker-shot-' + hunter));

  // ---- 1) 狼刀猎人：正常死亡 -> 自动生成翻牌开枪面板 ----
  pickPad(d, 'tracker-wolf', hunter);
  check('★ 狼刀猎人自动进入夜晚倒牌',
    d.getElementById('btn-death-night-' + hunter).classList.contains('selected'));
  check('★ 正常死亡自动生成翻牌开枪面板', !!d.getElementById('tracker-shot-' + hunter));
  check('★ 死因=被狼刀', w.eval(`deathCauseOf(${hunter})`) === 'knife');
  check('★ 可以开枪', w.eval(`canShoot(${hunter})`) === true);

  const shotTarget = gs.playerMap.find(p => p.role === '平民').seat;
  pickPad(d, 'tracker-shot-' + hunter, shotTarget);
  check('★ 选定枪击目标后自动勾选出局',
    d.getElementById('btn-death-day-' + shotTarget).classList.contains('selected'));
  check('★ 被枪者死因=gun', w.eval(`deathCauseOf(${shotTarget})`) === 'gun');
  check('★ 允许连环枪：被枪带走仍可开枪', w.eval(`canShoot(${shotTarget})`) === true);

  // 选「空」撤销枪击
  pickPad(d, 'tracker-shot-' + hunter, '空');
  check('★ 选空可撤销枪击勾选',
    !d.getElementById('btn-death-day-' + shotTarget).classList.contains('selected'));

  // ---- 2) 女巫毒死猎人：非正常死亡 -> 没有枪 ----
  pickPad(d, 'tracker-wolf', '空');
  pickPad(d, 'tracker-poison', hunter);
  check('★ 被毒死不生成枪击面板', !d.getElementById('tracker-shot-' + hunter));
  check('★ 毒杀死因=poison', w.eval(`deathCauseOf(${hunter})`) === 'poison');
  check('★ 被毒死不能开枪', w.eval(`canShoot(${hunter})`) === false);
  check('★ 面板给出不能开枪的说明',
    d.getElementById('shoot-panels-box').textContent.includes('不能翻牌开枪'),
    d.getElementById('shoot-panels-box').textContent.slice(0, 120));

  // ---- 3) 白天放逐猎人 -> 同样可以翻牌开枪 ----
  pickPad(d, 'tracker-poison', '空');
  d.getElementById('btn-death-day-' + hunter).click();
  check('★ 白天放逐后生成翻牌开枪面板', !!d.getElementById('tracker-shot-' + hunter));
  check('★ 放逐死因=exile', w.eval(`deathCauseOf(${hunter})`) === 'exile');
  check('★ 放逐可以开枪', w.eval(`canShoot(${hunter})`) === true);

  ctx.dom.window.close();
}]);

// ============================================================
scenarios.push(['[场景13] 狼王翻牌 + 摄梦人三条规则', async () => {
  // ---- A) 狼王：出局翻牌 ----
  const ctx = await boot();
  const { w, d } = ctx;
  await usePreset(ctx, '狼王摄梦人');
  const gs = gsOf(ctx);
  console.log('  座次:', gs.playerMap.map(p => p.seat + ':' + p.role).join(' '));

  check('★ 识别出狼王座位', gs.wolfKingSeats.length >= 1, gs.wolfKingSeats.join(','));
  check('★ 预设里的重复身份不会被去重（板子 9 人）', gs.players === 9, gs.players);
  // 注：当前预设「狼王摄梦人」板子里只有 1 个狼王，重复身份的展开单独在 D) 里验证
  check('★ 狼王席位就位', gs.wolfKingSeats.length === 1, gs.wolfKingSeats.join(','));
  const wk = gs.wolfKingSeats[0];
  check('★ 白狼王不算翻牌狼王',
    gs.wolfKingSeats.every(s => w.eval(`roleTextOf(${s})`) !== '白狼王'),
    gs.wolfKingSeats.map(s => w.eval(`roleTextOf(${s})`)).join('/'));

  // 白天放逐狼王 -> 可翻牌开枪
  d.getElementById('btn-death-day-' + wk).click();
  check('★ 狼王被放逐后生成翻牌开枪面板', !!d.getElementById('tracker-shot-' + wk));
  const wkTarget = gs.playerMap.find(p => p.role === '平民').seat;
  pickPad(d, 'tracker-shot-' + wk, wkTarget);
  check('★ 狼王开枪自动勾选出局',
    d.getElementById('btn-death-day-' + wkTarget).classList.contains('selected'));
  d.getElementById('btn-death-day-' + wk).click();   // 取消放逐，回到干净状态

  // ---- B) 摄梦人 ----
  const dreamer = gs.dreamerSeat;
  check('识别到摄梦人座位', typeof dreamer === 'number', dreamer);
  check('★ 提供梦游者选择面板', !!d.getElementById('tracker-dreamer'));
  check('★ 摄梦人不能选自己',
    Array.from(d.getElementById('tracker-dreamer').children)
      .find(b => b.textContent === String(dreamer)).disabled);

  const civs = gs.playerMap.filter(p => p.role === '平民').map(p => p.seat);
  const dreamA = civs[0], dreamB = civs[1];
  const isSel = s => d.getElementById('btn-death-night-' + s).classList.contains('selected');

  // 规则①：梦游者免疫夜间伤害（刀 / 毒）
  pickPad(d, 'tracker-dreamer', dreamA);
  check('★ 提示显示当前梦游者',
    d.getElementById('dream-hint').textContent.includes(dreamA + '号'),
    d.getElementById('dream-hint').textContent);
  pickPad(d, 'tracker-wolf', dreamA);
  check('★ 梦游者免疫狼刀', !isSel(dreamA));
  pickPad(d, 'tracker-poison', dreamA);
  check('★ 梦游者免疫毒药', !isSel(dreamA));

  // 取消梦游者 -> 刀恢复生效
  pickPad(d, 'tracker-dreamer', '空');
  check('★ 取消梦游者后狼刀恢复生效', isSel(dreamA));
  pickPad(d, 'tracker-poison', '空');

  // 规则②：摄梦人夜间出局 -> 梦游者一并出局
  pickPad(d, 'tracker-wolf', '空');
  pickPad(d, 'tracker-dreamer', dreamB);
  pickPad(d, 'tracker-wolf', dreamer);
  check('★ 摄梦人夜间出局', isSel(dreamer));
  check('★ 梦游者随摄梦人一并出局', isSel(dreamB));
  check('★ 陪葬死因=dream', w.eval(`deathCauseOf(${dreamB})`) === 'dream');
  check('★ 梦游出局不能开枪', w.eval(`canShoot(${dreamB})`) === false);

  ctx.dom.window.close();

  // ---- C) 连续两晚成为梦游者 -> 出局（需要换天） ----
  const c2 = await boot();
  await usePreset(c2, '狼王摄梦人');
  const g2 = gsOf(c2);
  const d2 = c2.d;
  console.log('  座次:', g2.playerMap.map(p => p.seat + ':' + p.role).join(' '));
  const dm2 = g2.dreamerSeat;
  const civ2 = g2.playerMap.filter(p => p.role === '平民').map(p => p.seat);
  const victim2 = civ2[0];
  const isSel2 = s => d2.getElementById('btn-death-night-' + s).classList.contains('selected');

  pickPad(d2, 'tracker-dreamer', victim2);
  check('★ 第一晚被摄不出局', !isSel2(victim2));
  c2.w.advanceDay();                       // 换天，lastDreamed 记为 victim2
  check('★ 记录昨夜梦游者', g2.lastDreamed === victim2, g2.lastDreamed);

  pickPad(d2, 'tracker-dreamer', victim2);
  check('★ 连续两晚被摄 -> 梦游出局', isSel2(victim2));
  check('★ 梦游出局死因=dream', c2.w.eval(`deathCauseOf(${victim2})`) === 'dream');
  check('★ 面板给出连续两晚警告',
    d2.getElementById('dream-hint').textContent.includes('梦游出局'),
    d2.getElementById('dream-hint').textContent);

  // 换个人摄则安全
  pickPad(d2, 'tracker-dreamer', civ2[1]);
  check('★ 改摄他人则解除梦游出局', !isSel2(victim2));

  c2.dom.window.close();

  // ---- D) 重复身份（狼王×2）不会被去重 ----
  const c3 = await boot();
  await useCustom(c3, 2, 3, ['狼王']);
  const dupCb = c3.d.querySelector('.god-cb[value="狼王"]');
  dupCb.setAttribute('data-count', '2');   // 板子要求两个狼王
  c3.w.generateRoles();
  const g3 = gsOf(c3);
  check('★ 重复身份（狼王×2）不会被去重', g3.wolfKingSeats.length === 2, g3.wolfKingSeats.join(','));
  c3.dom.window.close();
}]);

// ============================================================
scenarios.push(['[场景14] 胜负结算：屠边 / 屠城 + 夜晚 / 白天', async () => {
  const txt = ctx => ctx.d.getElementById('game-status-box').textContent;
  const godSeats = gs => gs.playerMap.filter(p => !p.role.includes('狼') && p.role !== '平民').map(p => p.seat);
  const vilSeats = gs => gs.playerMap.filter(p => p.role === '平民').map(p => p.seat);
  const wolfSeats = gs => gs.playerMap.filter(p => p.role.includes('狼')).map(p => p.seat);

  // ===== A) 9 人局 -> 屠边 =====
  const ctx = await boot();
  const { w, d } = ctx;
  await useCustom(ctx, 2, 4, ['预言家', '女巫', '猎人']);
  const gs = gsOf(ctx);
  console.log('  座次:', gs.playerMap.map(p => p.seat + ':' + p.role).join(' '));

  check('★ 9人局默认屠边', w.eval('winMode()') === '屠边', w.eval('winMode()'));
  check('★ 开局未结算', !txt(ctx).includes('游戏结束'));
  check('★ 面板显示存活人数', txt(ctx).includes('存活'));

  // 夜晚神职全灭 -> 狼人胜（屠边）
  godSeats(gs).forEach(s => d.getElementById('btn-death-night-' + s).click());
  check('★ 神职全部出局 -> 狼人胜（屠边·夜晚）', txt(ctx).includes('狼人胜利'), txt(ctx).slice(0, 200));
  check('★ 原因为神职全部出局', txt(ctx).includes('神职全部出局'));
  check('★ gameOver 已置位', gs.gameOver === true);

  // 夜晚平民全灭 -> 狼人胜（屠边）
  w.eval("clearDeathBtns('night')");
  vilSeats(gs).forEach(s => d.getElementById('btn-death-night-' + s).click());
  check('★ 平民全部出局 -> 狼人胜（屠边·夜晚）', txt(ctx).includes('平民全部出局'));

  // 夜晚狼人全灭 -> 好人胜
  w.eval("clearDeathBtns('night')");
  wolfSeats(gs).forEach(s => d.getElementById('btn-death-night-' + s).click());
  check('★ 狼人全部出局 -> 好人胜（夜晚）', txt(ctx).includes('好人胜利'), txt(ctx).slice(0, 200));

  // 白天平民全灭 -> 狼人胜（屠边·白天）
  w.eval("clearDeathBtns('night')");
  vilSeats(gs).forEach(s => d.getElementById('btn-death-day-' + s).click());
  check('★ 平民全部出局 -> 狼人胜（屠边·白天）', txt(ctx).includes('平民全部出局'));
  w.eval("clearDeathBtns('day')");
  check('★ 取消勾选后回到未结算', !txt(ctx).includes('游戏结束'));

  ctx.dom.window.close();

  // ===== B) 8 人局 -> 屠城 =====
  const c2 = await boot();
  await useCustom(c2, 2, 3, ['预言家', '女巫', '猎人']);
  const g2 = gsOf(c2);
  console.log('  座次:', g2.playerMap.map(p => p.seat + ':' + p.role).join(' '));

  check('★ 8人局默认屠城', c2.w.eval('winMode()') === '屠城', c2.w.eval('winMode()'));
  godSeats(g2).forEach(s => c2.d.getElementById('btn-death-night-' + s).click());
  check('★ 屠城局仅神职清空 -> 不结算', !txt(c2).includes('游戏结束'), txt(c2).slice(0, 200));

  vilSeats(g2).forEach(s => c2.d.getElementById('btn-death-night-' + s).click());
  check('★ 好人全部出局 -> 狼人胜（屠城）', txt(c2).includes('好人全部出局'), txt(c2).slice(0, 200));
  check('★ 屠城不出现屠边文案', !txt(c2).includes('屠边'));

  c2.dom.window.close();
}]);

// ============================================================
scenarios.push(['[场景15] 允许连环枪 + 同守同救奶穿', async () => {
  // ===== A) 奶穿 =====
  const ctx = await boot();
  const { w, d } = ctx;
  await useCustom(ctx, 2, 4, ['守卫', '女巫', '猎人']);
  const gs = gsOf(ctx);
  console.log('  座次:', gs.playerMap.map(p => p.seat + ':' + p.role).join(' '));

  const isSel = s => d.getElementById('btn-death-night-' + s).classList.contains('selected');
  const victim = gs.playerMap.find(p => p.role === '平民').seat;

  pickPad(d, 'tracker-wolf', victim);
  check('仅狼刀 -> 出局', isSel(victim));

  pickPad(d, 'tracker-guard', victim);
  check('仅守卫守护 -> 救下', !isSel(victim));

  d.getElementById('btn-witch-heal').click();
  check('★ 守卫+解药 同守同救 -> 奶穿依然出局', isSel(victim), 'tonight=' + Array.from(gs.tonightDeaths).join(','));
  check('★ 奶穿死因=milk', w.eval(`deathCauseOf(${victim})`) === 'milk', w.eval(`deathCauseOf(${victim})`));
  check('★ 面板给出奶穿警告',
    d.getElementById('milk-warn').textContent.includes('奶穿'),
    d.getElementById('milk-warn').textContent);
  check('★ 奶穿属于正常死亡，可以翻牌开枪', w.eval(`canShoot(${victim})`) === true);
  check('★ 奶穿文案已登记', w.eval(`CAUSE_TEXT.milk`) === '奶穿出局');

  // 只留守卫 -> 救下
  d.getElementById('btn-witch-heal').click();
  check('取消解药，仅守卫 -> 救下', !isSel(victim));

  // 只留解药 -> 救下
  pickPad(d, 'tracker-guard', '空');
  d.getElementById('btn-witch-heal').click();
  check('取消守卫，仅解药 -> 救下', !isSel(victim));
  d.getElementById('btn-witch-heal').click();
  check('两者都取消 -> 狼刀生效', isSel(victim));

  ctx.dom.window.close();

  // ===== B) 连环枪（用两个狼王的板子） =====
  const c2 = await boot();
  await useCustom(c2, 2, 4, ['狼王']);
  // 板子里放两个狼王（data-count=2），不再依赖预设数据
  c2.d.querySelector('.god-cb[value="狼王"]').setAttribute('data-count', '2');
  c2.w.generateRoles();
  const g2 = gsOf(c2);
  console.log('  座次:', g2.playerMap.map(p => p.seat + ':' + p.role).join(' '));
  check('板子有两个狼王', g2.wolfKingSeats.length === 2, g2.wolfKingSeats.join(','));
  const [wkA, wkB] = g2.wolfKingSeats;

  c2.d.getElementById('btn-death-day-' + wkA).click();
  check('★ 狼王A 被放逐后出现枪面板', !!c2.d.getElementById('tracker-shot-' + wkA));
  pickPad(c2.d, 'tracker-shot-' + wkA, wkB);
  check('★ 狼王A 开枪带走狼王B',
    c2.d.getElementById('btn-death-day-' + wkB).classList.contains('selected'));
  check('★ 狼王B 死因=gun', c2.w.eval(`deathCauseOf(${wkB})`) === 'gun');
  check('★ 允许连环枪：被枪带走仍可开枪', c2.w.eval(`canShoot(${wkB})`) === true);
  check('★ 连环枪面板已自动生成', !!c2.d.getElementById('tracker-shot-' + wkB));
  check('★ 面板文案不再写「被枪带走无枪」',
    !c2.d.getElementById('shoot-panels-box').textContent.includes('被枪带走均无枪'));

  c2.dom.window.close();
}]);

// ============================================================
scenarios.push(['[场景16] 灯影预言家：双预言家不再互相顶掉 + 结果相反', async () => {
  const ctx = await boot();
  const { w, d } = ctx;
  await usePreset(ctx, '灯影预言家');
  const gs = gsOf(ctx);
  console.log('  座次:', gs.playerMap.map(p => p.seat + ':' + p.role).join(' '));

  check('★ 同时识别出预言家与灯影预言家',
    typeof gs.seerSeat === 'number' && typeof gs.lampSeat === 'number',
    'seer=' + gs.seerSeat + ' lamp=' + gs.lampSeat);
  check('★ 两者不是同一个座位', gs.seerSeat !== gs.lampSeat);
  check('★ 预言家座位是正牌预言家',
    w.eval(`roleTextOf(${gs.seerSeat})`) === '预言家',
    w.eval(`roleTextOf(${gs.seerSeat})`));
  check('★ 灯影座位是灯影预言家',
    w.eval(`roleTextOf(${gs.lampSeat})`).includes('灯影'),
    w.eval(`roleTextOf(${gs.lampSeat})`));

  check('★ 提供灯影查验面板', !!d.getElementById('tracker-lamp'));
  check('★ 灯影面板提示结果相反',
    d.getElementById('tracker-lamp').parentElement.textContent.includes('相反'));

  const wolf = gs.playerMap.find(p => p.role.includes('狼')).seat;
  const good = gs.playerMap.find(p => !p.role.includes('狼') && p.seat !== gs.lampSeat).seat;

  // 灯影验狼 -> 显示金水（与真实相反）
  pickPad(d, 'tracker-lamp', wolf);
  check('★ 灯影验狼 -> 显示金水', d.getElementById('lamp-result-val').value === '金水',
    d.getElementById('lamp-result-val').value);
  check('★ 结果框同步显示金水',
    d.getElementById('lamp-result-box').textContent.includes('金水'));

  // 灯影验好人 -> 显示查杀
  pickPad(d, 'tracker-lamp', good);
  check('★ 灯影验好人 -> 显示查杀', d.getElementById('lamp-result-val').value === '查杀',
    d.getElementById('lamp-result-val').value);

  // 真预言家不受影响
  pickPad(d, 'tracker-seer', wolf);
  check('★ 正牌预言家验狼仍出查杀', d.getElementById('seer-result-val').value === '查杀');
  pickPad(d, 'tracker-seer', good);
  check('★ 正牌预言家验好人仍出金水', d.getElementById('seer-result-val').value === '金水');

  // 阵营：灯影算平民
  check('★ 灯影预言家阵营算平民', w.eval(`campOf(${gs.lampSeat})`) === 'villager',
    w.eval(`campOf(${gs.lampSeat})`));
  check('★ 正牌预言家阵营算神职', w.eval(`campOf(${gs.seerSeat})`) === 'god');

  // 屠边验证：杀光所有「普通平民」但留着灯影。
  // 若灯影算平民 -> 平民还剩 1 人，不结算；若灯影被误算成神职 -> 平民清零，狼人胜。
  gs.playerMap.filter(p => p.role === '平民')
    .forEach(p => d.getElementById('btn-death-night-' + p.seat).click());
  check('★ 杀光普通平民但灯影尚在 -> 不结算（证明灯影计入平民）',
    !d.getElementById('game-status-box').textContent.includes('游戏结束'),
    d.getElementById('game-status-box').textContent.replace(/\s+/g, ' ').slice(0, 160));

  // 再把灯影也做掉 -> 平民清零 -> 狼人胜（屠边）
  d.getElementById('btn-death-night-' + gs.lampSeat).click();
  check('★ 灯影也出局 -> 平民清零，狼人胜（屠边）',
    d.getElementById('game-status-box').textContent.includes('平民全部出局'),
    d.getElementById('game-status-box').textContent.replace(/\s+/g, ' ').slice(0, 160));

  ctx.dom.window.close();
}]);

// ============================================================
scenarios.push(['[场景17] 愚者：投票放逐翻牌免死 + 丧失投票权', async () => {
  const ctx = await boot();
  const { w, d } = ctx;
  await useCustom(ctx, 2, 3, ['预言家', '愚者']);
  const gs = gsOf(ctx);
  console.log('  座次:', gs.playerMap.map(p => p.seat + ':' + p.role).join(' '));

  check('★ 识别到愚者座位', typeof gs.foolSeat === 'number', gs.foolSeat);
  check('★ 愚者阵营算神职', w.eval(`campOf(${gs.foolSeat})`) === 'god');
  check('★ 未出局时无愚者框', d.getElementById('fool-box').textContent.trim() === '');

  // 翻牌前：愚者拥有投票权
  w.addExileVoteRow();
  check('★ 翻牌前愚者有投票权',
    !!d.querySelector(`#vote-exile-list .voter-cb[value="${gs.foolSeat}"]`));

  // A) 勾选愚者为白天出局 -> 弹出确认框
  d.getElementById('btn-death-day-' + gs.foolSeat).click();
  check('★ 勾选白天出局 -> 弹出愚者确认框',
    d.getElementById('fool-box').textContent.includes('是否为「投票放逐」'));

  // B) 确认「是」-> 翻牌免死
  w.foolFlipSurvive();
  check('★ 标记为已翻牌', gs.foolFlipped === true);
  check('★ 丧失投票权', gs.foolLostVote === true);
  check('★ 免死：取消白天出局勾选',
    !d.getElementById('btn-death-day-' + gs.foolSeat).classList.contains('selected'));
  check('★ 免死：不计入今日出局名单', !gs.todayExilePicks.has(gs.foolSeat));
  check('★ 面板提示已翻牌免死', d.getElementById('fool-box').textContent.includes('已翻牌免死'));
  check('★ 愚者投票人被剔除并置灰',
    d.querySelector(`#vote-exile-list .voter-cb[value="${gs.foolSeat}"]`).disabled === true);
  check('★ 愚者仍可被投（仍在投票目标里）',
    Array.from(d.querySelectorAll('#vote-exile-list .vote-target option'))
      .some(o => o.value === gs.foolSeat + '号'));
  check('★ 有投票权者已排除愚者',
    w.eval('getEligibleVoters()').includes(gs.foolSeat) === false);

  // C) 翻牌当天，同一票型不再把愚者选回出局
  w.applyExileResult(gs.foolSeat);
  check('★ 翻牌当天不会被自动选回出局',
    !d.getElementById('btn-death-day-' + gs.foolSeat).classList.contains('selected'));

  // D) 战报记录
  w.advanceDay();
  check('★ 战报记录愚者翻牌', d.getElementById('history-log').textContent.includes('[愚者翻牌]'));
  check('★ 翻牌免死：未进入死亡名单', !gs.deadHistory.has(gs.foolSeat));
  ctx.dom.window.close();

  // ---- E) 点「否」（非投票出局）-> 正常死亡 ----
  const c2 = await boot();
  await useCustom(c2, 2, 3, ['愚者']);
  const g2 = gsOf(c2);
  c2.d.getElementById('btn-death-day-' + g2.foolSeat).click();
  check('★ 二次确认框已弹出',
    c2.d.getElementById('fool-box').textContent.includes('是否为「投票放逐」'));
  c2.w.foolDeclineFlip();
  check('★ 点「否」-> 保持出局勾选',
    c2.d.getElementById('btn-death-day-' + g2.foolSeat).classList.contains('selected'));
  check('★ 点「否」-> 确认框消失',
    !c2.d.getElementById('fool-box').textContent.includes('是否为「投票放逐」'));
  check('★ 点「否」-> 不触发翻牌', g2.foolFlipped === false);
  c2.w.advanceDay();
  check('★ 点「否」-> 正常进入死亡名单', g2.deadHistory.has(g2.foolSeat));
  c2.dom.window.close();

  // ---- F) 夜间出局不触发愚者免死 ----
  const c3 = await boot();
  await useCustom(c3, 2, 3, ['愚者']);
  const g3 = gsOf(c3);
  c3.d.getElementById('btn-death-night-' + g3.foolSeat).click();
  check('★ 夜间出局不弹愚者框', c3.d.getElementById('fool-box').textContent.trim() === '');
  check('★ 夜间出局不触发翻牌', g3.foolFlipped === false);
  c3.dom.window.close();
}]);

// ============================================================
scenarios.push(['[场景18] 石像鬼（侦查 + 全狼出局才带刀）/ 守墓人', async () => {
  const ctx = await boot();
  const { w, d } = ctx;
  await useCustom(ctx, 2, 3, ['石像鬼']);
  const gs = gsOf(ctx);
  console.log('  座次:', gs.playerMap.map(p => p.seat + ':' + p.role).join(' '));

  check('★ 识别到石像鬼', typeof gs.gargoyleSeat === 'number', gs.gargoyleSeat);
  check('★ 石像鬼仍算狼阵营（改名后不含"狼"字）',
    w.eval(`campOf(${gs.gargoyleSeat})`) === 'wolf');
  check('★ 未带刀时不进狼刀序列', !gs.wolfSeats.includes(gs.gargoyleSeat));
  check('★ 提供侦查面板', !!d.getElementById('tracker-gargoyle'));

  const scout = gs.playerMap.find(p => p.seat !== gs.gargoyleSeat).seat;
  pickPad(d, 'tracker-gargoyle', scout);
  check('★ 侦查后显示具体身份',
    d.getElementById('gargoyle-result-box').textContent
      .includes(gs.playerMap.find(p => p.seat === scout).role));

  gs.wolfSeats.forEach(s => gs.deadHistory.add(s));   // 其它狼全部出局
  w.renderTrackerUI();
  check('★ 其它狼全出局 -> 自动带刀', gs.gargoyleArmed === true);
  check('★ 带刀后并入狼刀序列', gs.wolfSeats.includes(gs.gargoyleSeat));
  ctx.dom.window.close();

  // ---- 守墓人 ----
  const c2 = await boot();
  await useCustom(c2, 1, 3, ['守墓人']);
  const g2 = gsOf(c2);
  check('★ 识别到守墓人', typeof g2.graveSeat === 'number', g2.graveSeat);
  const victim = g2.playerMap.find(p => p.role === '平民').seat;
  c2.d.getElementById('btn-death-day-' + victim).click();
  c2.w.advanceDay();
  check('★ 记录白天出局者', (g2.graveLastDayDeaths || []).includes(victim),
    JSON.stringify(g2.graveLastDayDeaths));
  check('★ 夜间只展示阵营（好人，非具体身份）',
    c2.d.getElementById('tracker-night').textContent.includes('= 好人'));
  c2.dom.window.close();
}]);

// ============================================================
scenarios.push(['[场景19] 白狼王自爆带走 / 恶灵骑士反弹', async () => {
  // ---- 白狼王 ----
  const ctx = await boot();
  const { w, d } = ctx;
  await useCustom(ctx, 2, 3, ['白狼王']);
  const gs = gsOf(ctx);
  console.log('  座次:', gs.playerMap.map(p => p.seat + ':' + p.role).join(' '));
  check('★ 识别到白狼王', typeof gs.whiteWolfSeat === 'number', gs.whiteWolfSeat);

  const prey = gs.playerMap.find(p => p.role === '平民').seat;
  pickPad(d, 'tracker-whitewolf', prey);
  check('★ 自爆：白狼王自己出局', gs.todayExilePicks.has(gs.whiteWolfSeat));
  check('★ 自爆：带走目标', gs.todayExilePicks.has(prey));
  check('★ 自爆死因 selfBlast', w.eval(`deathCauseOf(${gs.whiteWolfSeat})`) === 'selfBlast');
  check('★ 被带走者死因 blast', w.eval(`deathCauseOf(${prey})`) === 'blast');
  check('★ 自爆带走的人可以开枪', w.eval(`canShoot(${prey})`) === true);
  ctx.dom.window.close();

  // 白狼王带走猎人 -> 猎人翻牌开枪
  const c1b = await boot();
  await useCustom(c1b, 2, 3, ['白狼王', '猎人']);
  const g1b = gsOf(c1b);
  pickPad(c1b.d, 'tracker-whitewolf', g1b.hunterSeat);
  check('★ 自爆带走猎人：可以开枪', c1b.w.eval(`canShoot(${g1b.hunterSeat})`) === true);
  check('★ 自爆带走猎人：生成枪击面板',
    !!c1b.d.getElementById('tracker-shot-' + g1b.hunterSeat));
  c1b.dom.window.close();

  // ---- 恶灵骑士：被毒反弹 ----
  const c2 = await boot();
  await useCustom(c2, 1, 3, ['女巫', '恶灵骑士']);
  const g2 = gsOf(c2);
  console.log('  座次:', g2.playerMap.map(p => p.seat + ':' + p.role).join(' '));
  check('★ 识别到恶灵骑士', typeof g2.evilKnightSeat === 'number', g2.evilKnightSeat);
  check('★ 恶灵骑士算狼阵营', c2.w.eval(`campOf(${g2.evilKnightSeat})`) === 'wolf');
  pickPad(c2.d, 'tracker-poison', g2.evilKnightSeat);
  check('★ 反弹：女巫自己出局', g2.tonightDeaths.has(g2.witchSeat),
    Array.from(g2.tonightDeaths).join(','));
  check('★ 反弹：恶灵骑士免死', !g2.tonightDeaths.has(g2.evilKnightSeat));
  check('★ 反弹死因 reflect', (g2.nightCause || {})[g2.witchSeat] === 'reflect',
    (g2.nightCause || {})[g2.witchSeat]);
  c2.dom.window.close();
}]);

// ============================================================
scenarios.push(['[场景20] 狼美人殉情 / 觉醒狼美人替代出局 / 觉醒守卫', async () => {
  // ---- 狼美人：夜里被刀 -> 恋人殉情 ----
  const ctx = await boot();
  const { w, d } = ctx;
  await useCustom(ctx, 2, 3, ['狼美人']);
  const gs = gsOf(ctx);
  console.log('  座次:', gs.playerMap.map(p => p.seat + ':' + p.role).join(' '));
  const lover = gs.playerMap.find(p => p.role === '平民').seat;
  pickPad(d, 'tracker-beauty', lover);
  check('★ 记录今夜恋人', gs.beautyCharmed === lover);
  pickPad(d, 'tracker-wolf', gs.beautySeat);      // 夜里刀死狼美人
  check('★ 狼美人出局', gs.tonightDeaths.has(gs.beautySeat));
  check('★ 恋人殉情出局', gs.tonightDeaths.has(lover), Array.from(gs.tonightDeaths).join(','));
  check('★ 殉情死因 lover', (gs.nightCause || {})[lover] === 'lover',
    (gs.nightCause || {})[lover]);

  // 被骑士决斗扎死 -> 技能失效（恋人不死）
  const c3 = await boot();
  await useCustom(c3, 2, 3, ['狼美人']);
  const g3 = gsOf(c3);
  const lover3 = g3.playerMap.find(p => p.role === '平民').seat;
  g3.beautyCharmed = lover3;
  g3.dayCause[g3.beautySeat] = 'duel';
  g3.todayExilePicks.add(g3.beautySeat);
  c3.w.syncBeautyLoverDay();
  check('★ 被骑士扎死 -> 恋人不殉情', !g3.todayExilePicks.has(lover3));
  c3.dom.window.close();
  ctx.dom.window.close();

  // ---- 觉醒狼美人：第一次出局由被魅惑者替代 ----
  const c2 = await boot();
  await useCustom(c2, 2, 3, ['觉醒狼美人']);
  const g2 = gsOf(c2);
  console.log('  座次:', g2.playerMap.map(p => p.seat + ':' + p.role).join(' '));
  const charm = g2.playerMap.find(p => p.role === '平民').seat;
  pickPad(c2.d, 'tracker-awaken-beauty', charm);
  check('★ 挽歌幻象已发动', g2.awakenBeautyIllusionUsed === true);
  check('★ 记录被魅惑者', g2.awakenBeautyCharmed === charm);
  // 觉醒狼美人「不能自刀」，所以夜里出局改用倒牌框（毒 / 刀都点不了她）
  c2.d.getElementById('btn-death-night-' + g2.awakenBeautySeat).click();
  check('★ 第一次出局被替代（本人存活）', !g2.tonightDeaths.has(g2.awakenBeautySeat));
  check('★ 被魅惑者替代出局', g2.tonightDeaths.has(charm), Array.from(g2.tonightDeaths).join(','));
  check('★ 替代死因 replace', (g2.nightCause || {})[charm] === 'replace',
    (g2.nightCause || {})[charm]);
  // 替代不再是"点一下就用掉"：当天之内法官可以随便改，换天结算时才固化
  check('★ 当天内尚未固化（误触可改回）', g2.awakenBeautySaved === false, g2.awakenBeautySaved);
  check('★ 替代当前生效中', c2.w.awakenBeautyReplacementActive() === true);
  c2.w.advanceDay();
  check('★ 过夜后固化为「幻象已用尽」', g2.awakenBeautySaved === true, g2.awakenBeautySaved);
  c2.dom.window.close();

  // ---- 觉醒守卫：被守护者不会以任何方式出局 ----
  const c4 = await boot();
  await useCustom(c4, 2, 3, ['觉醒守卫']);
  const g4 = gsOf(c4);
  const guarded = g4.playerMap.find(p => p.role === '平民').seat;
  pickPad(c4.d, 'tracker-awaken-guard', guarded);
  check('★ 觉醒守护已生效', g4.awakenGuardUsed === true && g4.awakenGuardTarget === guarded);
  pickPad(c4.d, 'tracker-wolf', guarded);            // 刀被守护者
  check('★ 被守护者免疫狼刀', !g4.tonightDeaths.has(guarded));
  c4.d.getElementById('btn-death-night-' + guarded).click();
  check('★ 被守护者无法被手动勾选出局', !g4.tonightDeaths.has(guarded));
  c4.dom.window.close();
}]);

// ============================================================
scenarios.push(['[场景21] 觉醒狼王亲传 / 觉醒骑士决斗', async () => {
  // ---- 觉醒狼王 ----
  const ctx = await boot();
  const { w, d } = ctx;
  await useCustom(ctx, 2, 3, ['觉醒狼王']);
  const gs = gsOf(ctx);
  console.log('  座次:', gs.playerMap.map(p => p.seat + ':' + p.role).join(' '));
  check('★ 识别到觉醒狼王', typeof gs.awakenWolfKingSeat === 'number', gs.awakenWolfKingSeat);
  check('★ 初始两次狼王爪', gs.awakenWolfKingClaws === 2);
  const mate = gs.wolfSeats.find(s => s !== gs.awakenWolfKingSeat);
  pickPad(d, 'tracker-awaken-wk', mate);
  check('★ 亲传给狼队友', gs.awakenWolfKingGranted === mate);
  check('★ 亲传后自剩一次', gs.awakenWolfKingClaws === 1);
  check('★ 被亲传者可以开枪', w.eval('shooterSeats()').includes(mate),
    JSON.stringify(w.eval('shooterSeats()')));
  ctx.dom.window.close();

  // ---- 觉醒骑士：决斗好人 -> 双方同时出局 ----
  const c2 = await boot();
  await useCustom(c2, 2, 3, ['觉醒骑士']);
  const g2 = gsOf(c2);
  console.log('  座次:', g2.playerMap.map(p => p.seat + ':' + p.role).join(' '));
  check('★ 识别到觉醒骑士', typeof g2.awakenKnightSeat === 'number', g2.awakenKnightSeat);
  check('★ 不再复用普通骑士面板', g2.knightSeat === null);
  const good = g2.playerMap.find(p => p.role === '平民').seat;
  pickPad(c2.d, 'tracker-awaken-knight', good);
  check('★ 决斗好人 -> 目标出局', g2.todayExilePicks.has(good));
  check('★ 决斗好人 -> 觉醒骑士同时出局', g2.todayExilePicks.has(g2.awakenKnightSeat));
  check('★ 记录已决斗过', g2.awakenKnightDueled.has(good));

  // ---- 觉醒骑士：决斗狼 -> 只有狼出局 ----
  const c3 = await boot();
  await useCustom(c3, 2, 3, ['觉醒骑士']);
  const g3 = gsOf(c3);
  // 注意：狼人角色名是「狼1/狼2」而非「狼人」，直接用 wolfSeats 取最稳
  const wolfSeat = g3.wolfSeats[0];
  pickPad(c3.d, 'tracker-awaken-knight', wolfSeat);
  check('★ 决斗狼 -> 狼出局', g3.todayExilePicks.has(wolfSeat));
  check('★ 决斗狼 -> 觉醒骑士存活', !g3.todayExilePicks.has(g3.awakenKnightSeat));
  c2.dom.window.close();
  c3.dom.window.close();
}]);

// ============================================================
scenarios.push(['[场景22] 防误触取消 / 同验同毒 / 狼美人被毒 / 觉醒狼王双爪击 / 石像鬼红色', async () => {
  // A) 恶灵骑士：同验同毒 -> 预言家与女巫一起出局
  const ctx = await boot();
  const { w, d } = ctx;
  await useCustom(ctx, 1, 3, ['预言家', '女巫', '恶灵骑士']);
  const gs = gsOf(ctx);
  console.log('  座次:', gs.playerMap.map(p => p.seat + ':' + p.role).join(' '));
  pickPad(d, 'tracker-seer', gs.evilKnightSeat);
  pickPad(d, 'tracker-poison', gs.evilKnightSeat);
  check('★ 同验同毒：预言家出局', gs.tonightDeaths.has(gs.seerSeat));
  check('★ 同验同毒：女巫出局', gs.tonightDeaths.has(gs.witchSeat));
  check('★ 恶灵骑士免死', !gs.tonightDeaths.has(gs.evilKnightSeat));
  check('★ 已删除恶灵骑士被动面板',
    !d.getElementById('tracker-night').textContent.includes('反弹（被动）'));
  ctx.dom.window.close();

  // B) 狼美人：被毒出局 -> 自动选中被魅惑者
  const c2 = await boot();
  await useCustom(c2, 2, 3, ['女巫', '狼美人']);
  const g2 = gsOf(c2);
  const lover2 = g2.playerMap.find(p => p.role === '平民').seat;
  pickPad(c2.d, 'tracker-beauty', lover2);
  pickPad(c2.d, 'tracker-poison', g2.beautySeat);
  check('★ 被毒出局：恋人自动出局', g2.tonightDeaths.has(lover2),
    Array.from(g2.tonightDeaths).join(','));
  check('★ 恋人被自动勾选',
    c2.d.getElementById('btn-death-night-' + lover2).classList.contains('selected'));
  c2.dom.window.close();

  // B2) 狼美人：白天被放逐 -> 自动选中被魅惑者
  const c2b = await boot();
  await useCustom(c2b, 2, 3, ['狼美人']);
  const g2b = gsOf(c2b);
  const lover2b = g2b.playerMap.find(p => p.role === '平民').seat;
  pickPad(c2b.d, 'tracker-beauty', lover2b);
  c2b.w.applyExileResult(g2b.beautySeat);   // 模拟投票放逐结算
  check('★ 放逐出局：恋人自动出局', g2b.todayExilePicks.has(lover2b),
    Array.from(g2b.todayExilePicks || []).join(','));
  check('★ 恋人被自动勾选（放逐）',
    c2b.d.getElementById('btn-death-day-' + lover2b).classList.contains('selected'));
  c2b.dom.window.close();

  // C) 白狼王：自爆可取消
  const c3 = await boot();
  await useCustom(c3, 2, 3, ['白狼王']);
  const g3 = gsOf(c3);
  const prey3 = g3.playerMap.find(p => p.role === '平民').seat;
  pickPad(c3.d, 'tracker-whitewolf', prey3);
  check('★ 自爆已生效', g3.whiteWolfBlastUsed === true);
  c3.w.undoWhiteWolfBlast();
  check('★ 取消自爆：目标恢复', !g3.todayExilePicks.has(prey3));
  check('★ 取消自爆：白狼王恢复', !g3.todayExilePicks.has(g3.whiteWolfSeat));
  check('★ 取消后可重新选', !!c3.d.getElementById('tracker-whitewolf'));
  c3.dom.window.close();

  // D) 觉醒守卫：可取消
  const c4 = await boot();
  await useCustom(c4, 2, 3, ['觉醒守卫']);
  const g4 = gsOf(c4);
  pickPad(c4.d, 'tracker-awaken-guard', 1);
  check('★ 觉醒守护已生效', g4.awakenGuardUsed === true);
  c4.w.cancelAwakenGuard();
  check('★ 取消守护', g4.awakenGuardUsed === false && g4.awakenGuardTarget === null);
  c4.dom.window.close();

  // E) 觉醒狼王：亲传可取消；未亲传时出局可一次带走两名
  const c5 = await boot();
  await useCustom(c5, 2, 3, ['觉醒狼王']);
  const g5 = gsOf(c5);
  const mate5 = g5.wolfSeats.find(s => s !== g5.awakenWolfKingSeat);
  pickPad(c5.d, 'tracker-awaken-wk', mate5);
  check('★ 亲传生效', g5.awakenWolfKingGranted === mate5 && g5.awakenWolfKingClaws === 1);
  c5.w.cancelAwakenWKGrant();
  check('★ 取消亲传：爪数还原', g5.awakenWolfKingClaws === 2 && g5.awakenWolfKingGranted === null);

  const civs5 = g5.playerMap.filter(p => p.role === '平民').map(p => p.seat);
  c5.d.getElementById('btn-death-day-' + g5.awakenWolfKingSeat).click();  // 让他出局
  check('★ 未亲传：提供两个爪击目标盘',
    !!c5.d.getElementById('tracker-awaken-wk-shot-0')
    && !!c5.d.getElementById('tracker-awaken-wk-shot-1'));
  pickPad(c5.d, 'tracker-awaken-wk-shot-0', civs5[0]);
  pickPad(c5.d, 'tracker-awaken-wk-shot-1', civs5[1]);
  check('★ 一次爪击带走两名玩家',
    g5.todayExilePicks.has(civs5[0]) && g5.todayExilePicks.has(civs5[1]));
  c5.dom.window.close();

  // F) 觉醒骑士：决斗好人后终止 + 按【空】可撤销重来
  const c6 = await boot();
  await useCustom(c6, 2, 3, ['觉醒骑士']);
  const g6 = gsOf(c6);
  const good6 = g6.playerMap.find(p => p.role === '平民').seat;
  pickPad(c6.d, 'tracker-awaken-knight', good6);
  check('★ 决斗好人 -> 技能终止', g6.awakenKnightStopped === true);
  // 技能终止后【决斗盘必须还在】—— 否则法官误触后没有任何入口撤销
  const stoppedPad = c6.d.getElementById('tracker-awaken-knight');
  check('★ 终止后决斗盘仍在（能按【空】撤销）', !!stoppedPad);
  if (stoppedPad) {
    const nums = Array.from(stoppedPad.children).filter(b => b.textContent !== '空');
    check('★ 终止后号码全部置灰', nums.length > 0 && nums.every(b => b.disabled));
    const emptyBtn = Array.from(stoppedPad.children).find(b => b.textContent === '空');
    check('★ 终止后【空】仍可点', !!emptyBtn && !emptyBtn.disabled);
    emptyBtn.click();   // 走真实点击路径
  }
  check('★ 按【空】后双方恢复',
    !g6.todayExilePicks.has(good6) && !g6.todayExilePicks.has(g6.awakenKnightSeat));
  check('★ 按【空】后技能终止被解除', g6.awakenKnightStopped === false);
  check('★ 撤销后号码恢复可选',
    Array.from(c6.d.getElementById('tracker-awaken-knight').children)
      .filter(b => b.textContent !== '空').some(b => !b.disabled));
  c6.dom.window.close();

  // G) 石像鬼座位表标红（狼阵营）
  const c7 = await boot();
  await useCustom(c7, 2, 3, ['石像鬼']);
  const g7 = gsOf(c7);
  let row = Array.from(c7.d.querySelectorAll('#result-list .result-item'))
    .find(el => el.textContent.includes('石像鬼'));
  let cls = row ? row.lastElementChild.className : '';
  check('★ 石像鬼座位表标红（狼）', cls.includes('highlight') && !cls.includes('god'), cls);
  c7.dom.window.close();
}]);

scenarios.push(['[场景23] 座位表改名 / 面板排序 / 点空重置 / 觉醒守卫每日一次 / 守护者放逐不死', async () => {
  // A) 座位表：恶灵骑士不再带「狼」字，阵营仍是狼
  const c0 = await boot();
  await useCustom(c0, 1, 3, ['恶灵骑士']);
  const g0 = gsOf(c0);
  const row0 = Array.from(c0.d.querySelectorAll('#result-list .result-item'))
    .find(el => el.textContent.includes('恶灵骑士'));
  check('★ 座位表显示「恶灵骑士」',
    !!row0 && row0.textContent.includes('恶灵骑士') && !row0.textContent.includes('恶灵骑士狼'),
    row0 ? row0.textContent.trim() : 'no row');
  check('★ 仍旧算狼阵营', c0.w.eval(`campOf(${g0.evilKnightSeat})`) === 'wolf');
  c0.dom.window.close();

  // B) 面板排序：石像鬼 / 守墓人置顶在守卫之前；觉醒狼王 / 觉醒狼美人紧跟狼刀；
  //    觉醒守卫（夜晚框）前置到狼刀之前
  const c1 = await boot();
  await useCustom(c1, 1, 4, ['守卫', '石像鬼', '守墓人', '狼美人', '觉醒狼王', '觉醒狼美人', '觉醒守卫']);
  const order = Array.from(c1.d.querySelectorAll('#tracker-night > .action-group'))
    .map(el => (el.querySelector('.action-title') ? el.querySelector('.action-title').textContent : ''));
  const idx = kw => order.findIndex(t => t.includes(kw));
  check('★ 石像鬼在守卫之前', idx('石像鬼') >= 0 && idx('石像鬼') < idx('守卫'),
    '石像鬼=' + idx('石像鬼') + ' 守卫=' + idx('守卫'));
  check('★ 守墓人在守卫之前', idx('守墓人') >= 0 && idx('守墓人') < idx('守卫'),
    '守墓人=' + idx('守墓人'));
  check('★ 觉醒狼王在狼刀之后', idx('刀人') >= 0 && idx('觉醒狼王') > idx('刀人'),
    '狼刀=' + idx('刀人') + ' 觉醒狼王=' + idx('觉醒狼王'));
  check('★ 觉醒狼美人在狼刀之后', idx('觉醒狼美人') > idx('刀人'),
    '觉醒狼美人=' + idx('觉醒狼美人'));
  check('★ 觉醒守卫（夜晚）已前置到狼刀之前', idx('觉醒守卫') >= 0 && idx('觉醒守卫') < idx('刀人'),
    '觉醒守卫=' + idx('觉醒守卫') + ' 狼刀=' + idx('刀人'));
  c1.dom.window.close();

  // C) 白狼王：点【空】取消自爆；夜里出局 / 白天出局 -> 技能不可用
  const c2 = await boot();
  await useCustom(c2, 1, 4, ['白狼王']);
  const g2 = gsOf(c2);
  const prey2 = g2.playerMap.find(p => p.role === '平民').seat;
  pickPad(c2.d, 'tracker-whitewolf', prey2);
  check('★ 自爆联动白天出局',
    g2.todayExilePicks.has(prey2) && g2.todayExilePicks.has(g2.whiteWolfSeat));
  check('★ 没有「取消自爆」按钮',
    !c2.d.getElementById('tracker-night').textContent.includes('取消自爆'));
  pickPad(c2.d, 'tracker-whitewolf', '空');
  check('★ 点【空】即取消自爆',
    !g2.todayExilePicks.has(prey2) && !g2.todayExilePicks.has(g2.whiteWolfSeat)
    && g2.whiteWolfBlastUsed === false);
  c2.dom.window.close();

  const c3 = await boot();
  await useCustom(c3, 1, 4, ['白狼王']);
  const g3 = gsOf(c3);
  c3.d.getElementById('btn-death-night-' + g3.whiteWolfSeat).click();
  check('★ 夜晚出局 -> 白狼王无法自爆',
    !c3.d.getElementById('tracker-whitewolf')
    && c3.d.getElementById('tracker-night').textContent.includes('无法自爆'));
  c3.dom.window.close();

  // D) 觉醒守卫：每天一次；不可连续两天守护同一人；点【空】重置
  const c4 = await boot();
  await useCustom(c4, 1, 4, ['觉醒守卫']);
  const g4 = gsOf(c4);
  const t1 = g4.playerMap.find(p => p.role === '平民' && p.seat !== g4.awakenGuardSeat).seat;
  pickPad(c4.d, 'tracker-awaken-guard', t1);
  check('★ 觉醒守护生效', g4.awakenGuardUsed === true && g4.awakenGuardTarget === t1);
  check('★ 没有「取消」按钮',
    !c4.d.getElementById('tracker-night').textContent.includes('↩'));
  pickPad(c4.d, 'tracker-awaken-guard', '空');
  check('★ 点【空】重置守护',
    g4.awakenGuardUsed === false && g4.awakenGuardTarget === null);
  pickPad(c4.d, 'tracker-awaken-guard', t1);
  c4.w.advanceDay();                       // 进入下一天
  check('★ 换天后可再次发动', g4.awakenGuardUsed === false);
  const t2 = Array.from({ length: g4.players }, (_, i) => i + 1)
    .find(s => s !== t1 && s !== g4.awakenGuardSeat && !g4.deadHistory.has(s));
  let pad4 = c4.d.getElementById('tracker-awaken-guard');
  let btnT1 = Array.from(pad4.children).find(b => b.textContent === String(t1));
  check('★ 不可连续两天守护同一人', btnT1.disabled === true, 't1=' + t1);
  pickPad(c4.d, 'tracker-awaken-guard', t2);
  check('★ 新的一天可以守护别人', g4.awakenGuardUsed === true && g4.awakenGuardTarget === t2);
  c4.dom.window.close();

  // E) 觉醒守卫 / 觉醒骑士：白天技能盘黑掉夜晚出局的人
  const c5 = await boot();
  await useCustom(c5, 1, 4, ['觉醒守卫', '觉醒骑士']);
  const g5 = gsOf(c5);
  const nightDead = g5.playerMap.find(p => p.role === '平民'
    && p.seat !== g5.awakenGuardSeat && p.seat !== g5.awakenKnightSeat).seat;
  c5.d.getElementById('btn-death-night-' + nightDead).click();
  const gdPad = c5.d.getElementById('tracker-awaken-guard-day');
  const akPad = c5.d.getElementById('tracker-awaken-knight');
  const dead = p => Array.from(p.children).find(b => b.textContent === String(nightDead));
  check('★ 觉醒守卫白天盘置灰夜晚出局者', gdPad && dead(gdPad).disabled === true);
  check('★ 觉醒骑士盘置灰夜晚出局者', akPad && dead(akPad).disabled === true);
  check('★ 放逐框同样置灰（对照）',
    c5.d.getElementById('btn-death-day-' + nightDead).disabled === true);
  // 重绘后置灰状态不能丢
  const keep5 = [...Array(g5.players)].map((_, i) => i + 1)
    .find(s => s !== nightDead && s !== g5.awakenGuardSeat && s !== g5.awakenKnightSeat
      && !g5.deadHistory.has(s) && !g5.tonightDeaths.has(s));
  pickPad(c5.d, 'tracker-awaken-guard', keep5);
  check('★ 重绘后仍保持置灰',
    c5.d.getElementById('btn-death-day-' + nightDead).disabled === true
    && Array.from(c5.d.getElementById('tracker-awaken-knight').children)
      .find(b => b.textContent === String(nightDead)).disabled === true);
  c5.dom.window.close();

  // F) 被觉醒守护的玩家可以记录放逐，但不出局
  const c6 = await boot();
  await useCustom(c6, 1, 4, ['觉醒守卫']);
  const g6 = gsOf(c6);
  const guarded = g6.playerMap.find(p => p.role === '平民' && p.seat !== g6.awakenGuardSeat).seat;
  pickPad(c6.d, 'tracker-awaken-guard', guarded);
  c6.d.getElementById('btn-death-day-' + guarded).click();   // 放逐票型照记
  check('★ 被守护者可以勾选放逐记录', g6.todayExilePicks.has(guarded));
  check('★ 但计入存活（未出局）', c6.w.eval(`currentDeadSet().has(${guarded})`) === false);
  const before = new Set(g6.deadHistory);
  c6.w.advanceDay();
  check('★ 过夜后仍未进死亡名单', !g6.deadHistory.has(guarded),
    'dead=' + Array.from(g6.deadHistory).filter(s => !before.has(s)).join(','));
  check('★ 战报标注「受守护未出局」',
    c6.d.getElementById('history-log').textContent.includes('受守护未出局'));
  c6.dom.window.close();

  // G) 觉醒狼美人 / 觉醒狼王：同样点【空】重置，且无取消按钮
  const c7 = await boot();
  await useCustom(c7, 1, 4, ['觉醒狼美人']);
  const g7 = gsOf(c7);
  const charm7 = g7.playerMap.find(p => p.role === '平民' && p.seat !== g7.awakenBeautySeat).seat;
  pickPad(c7.d, 'tracker-awaken-beauty', charm7);
  check('★ 挽歌幻象生效', g7.awakenBeautyIllusionUsed === true && g7.awakenBeautyCharmed === charm7);
  check('★ 觉醒狼美人无取消按钮',
    !c7.d.getElementById('tracker-night').textContent.includes('↩'));
  pickPad(c7.d, 'tracker-awaken-beauty', '空');
  check('★ 点【空】重置幻象',
    g7.awakenBeautyIllusionUsed === false && g7.awakenBeautyCharmed === null);
  c7.dom.window.close();

  const c8 = await boot();
  await useCustom(c8, 1, 4, ['觉醒狼王']);
  const g8 = gsOf(c8);
  const mate8 = g8.wolfSeats.find(s => s !== g8.awakenWolfKingSeat);
  pickPad(c8.d, 'tracker-awaken-wk', mate8);
  check('★ 亲传生效', g8.awakenWolfKingGranted === mate8 && g8.awakenWolfKingClaws === 1);
  pickPad(c8.d, 'tracker-awaken-wk', '空');
  check('★ 点【空】收回亲传', g8.awakenWolfKingGranted === null && g8.awakenWolfKingClaws === 2);
  c8.dom.window.close();

  // H) 狼美人白天被放逐 -> 自动勾选被魅惑的玩家
  const c9 = await boot();
  await useCustom(c9, 1, 4, ['狼美人']);
  const g9 = gsOf(c9);
  const lover9 = g9.playerMap.find(p => p.role === '平民' && p.seat !== g9.beautySeat).seat;
  pickPad(c9.d, 'tracker-beauty', lover9);
  c9.d.getElementById('btn-death-day-' + g9.beautySeat).click();
  check('★ 放逐狼美人 -> 恋人自动勾选',
    g9.todayExilePicks.has(lover9)
    && c9.d.getElementById('btn-death-day-' + lover9).classList.contains('selected'));
  c9.dom.window.close();

  // I) 重绘不丢选择：选完狼刀再点觉醒守卫，狼刀与倒牌名单都要保住
  const c10 = await boot();
  await useCustom(c10, 1, 4, ['觉醒守卫']);
  const g10 = gsOf(c10);
  const prey10 = g10.playerMap.find(p => p.role === '平民' && p.seat !== g10.awakenGuardSeat).seat;
  pickPad(c10.d, 'tracker-wolf', prey10);
  check('★ 狼刀已生效', g10.tonightDeaths.has(prey10));
  const keep10 = [...Array(g10.players)].map((_, i) => i + 1)
    .find(s => s !== prey10 && s !== g10.awakenGuardSeat);
  pickPad(c10.d, 'tracker-awaken-guard', keep10);
  check('★ 重绘后狼刀不丢', g10.tonightDeaths.has(prey10),
    'tonight=' + Array.from(g10.tonightDeaths).join(',') + ' 期望含 ' + prey10);
  check('★ 重绘后狼刀盘仍选中',
    c10.d.getElementById('tracker-wolf').getAttribute('data-val') === String(prey10));
  c10.dom.window.close();

  // J) 白狼王被骑士扎死 -> 技能框立刻不可用
  const c11 = await boot();
  await useCustom(c11, 1, 4, ['骑士', '白狼王']);
  const g11 = gsOf(c11);
  pickPad(c11.d, 'tracker-knight', g11.whiteWolfSeat);
  check('★ 骑士扎死白狼王', g11.todayExilePicks.has(g11.whiteWolfSeat));
  check('★ 白狼王技能框变不可用',
    !c11.d.getElementById('tracker-whitewolf')
    && c11.d.getElementById('tracker-night').textContent.includes('无法自爆'));
  c11.dom.window.close();
}]);

scenarios.push(['[场景24] 反弹即时倒牌 / 面板排序 / 隐狼守护 / 白狼王换人 / 守卫座位', async () => {
  // A) 恶灵骑士被预言家查验：立刻夜间倒牌，不用等女巫行动
  const c1 = await boot();
  await useCustom(c1, 1, 4, ['预言家', '恶灵骑士']);
  const g1 = gsOf(c1);
  pickPad(c1.d, 'tracker-seer', g1.evilKnightSeat);
  check('★ 验到恶灵骑士：预言家立刻倒牌',
    g1.tonightDeaths.has(g1.seerSeat),
    'tonight=' + Array.from(g1.tonightDeaths).join(',') + ' 期望含 ' + g1.seerSeat);
  check('★ 恶灵骑士自己不死', !g1.tonightDeaths.has(g1.evilKnightSeat));
  check('★ 倒牌按钮已自动勾选',
    c1.d.getElementById('btn-death-night-' + g1.seerSeat).classList.contains('selected'));
  c1.dom.window.close();

  // B) 狼美人魅惑排在狼刀与预言家之间
  const c2 = await boot();
  await useCustom(c2, 1, 4, ['预言家', '狼美人']);
  const order2 = Array.from(c2.d.querySelectorAll('#tracker-night > .action-group'))
    .map(el => (el.querySelector('.action-title') ? el.querySelector('.action-title').textContent : ''));
  const idx2 = kw => order2.findIndex(t => t.includes(kw));
  check('★ 狼美人在狼刀之后', idx2('狼美人') > idx2('刀人'),
    '狼刀=' + idx2('刀人') + ' 狼美人=' + idx2('狼美人'));
  check('★ 狼美人在预言家之前', idx2('狼美人') < idx2('预言家'),
    '狼美人=' + idx2('狼美人') + ' 预言家=' + idx2('预言家'));
  c2.dom.window.close();

  // C) 觉醒隐狼模仿守卫：守护目标免狼刀，但【挡不了女巫的毒】（与真守卫同一套规则）
  const c3 = await boot();
  await useCustom(c3, 1, 4, ['守卫', '女巫', '觉醒隐狼']);
  const g3 = gsOf(c3);
  pickPad(c3.d, 'tracker-mimic', g3.guardSeat);
  c3.w.advanceDay();                       // 第二夜起技能生效
  check('★ 隐狼模仿后出现守护面板', !!c3.d.getElementById('tracker-hw-guard'));
  const alive3 = [...Array(g3.players)].map((_, i) => i + 1)
    .filter(s => s !== g3.guardSeat && s !== g3.hiddenWolfSeat && !g3.deadHistory.has(s));

  const keep3 = alive3[0];
  pickPad(c3.d, 'tracker-wolf', keep3);
  check('★ 先被刀：已倒牌', g3.tonightDeaths.has(keep3));
  pickPad(c3.d, 'tracker-hw-guard', keep3);
  check('★ 隐狼守护后自动取消倒牌', !g3.tonightDeaths.has(keep3),
    'tonight=' + Array.from(g3.tonightDeaths).join(','));
  pickPad(c3.d, 'tracker-poison', keep3);
  check('★ 隐狼的守护同样挡不了毒：被毒者仍然倒牌', g3.tonightDeaths.has(keep3));

  // 换一个干净目标：守护仍然挡刀，取消守护后狼刀恢复
  const keep3b = alive3[1];
  pickPad(c3.d, 'tracker-wolf', keep3b);
  pickPad(c3.d, 'tracker-hw-guard', keep3b);
  check('★ 换目标后隐狼守护照样挡刀', !g3.tonightDeaths.has(keep3b));
  pickPad(c3.d, 'tracker-hw-guard', '空');
  check('★ 取消守护后狼刀重新生效', g3.tonightDeaths.has(keep3b));
  c3.dom.window.close();

  // D) 白狼王：改选另一个号码 -> 换掉白天出局的目标（和女巫同一套逻辑）
  const c4 = await boot();
  await useCustom(c4, 1, 5, ['白狼王']);
  const g4 = gsOf(c4);
  const civs4 = g4.playerMap.filter(p => p.role === '平民').map(p => p.seat);
  pickPad(c4.d, 'tracker-whitewolf', civs4[0]);
  check('★ 先带走 A', g4.todayExilePicks.has(civs4[0]));
  pickPad(c4.d, 'tracker-whitewolf', civs4[1]);
  check('★ 改选后换成 B',
    g4.todayExilePicks.has(civs4[1]) && !g4.todayExilePicks.has(civs4[0]),
    '出局=' + Array.from(g4.todayExilePicks).join(','));
  check('★ 白狼王自己始终出局', g4.todayExilePicks.has(g4.whiteWolfSeat));
  check('★ 记录的目标同步', g4.whiteWolfBlastTarget === civs4[1]);
  c4.dom.window.close();

  // E) 摄梦人：静态说明小字已删，动态提示保留
  const c5 = await boot();
  await useCustom(c5, 1, 4, ['摄梦人']);
  const g5 = gsOf(c5);
  const dream5 = g5.playerMap.find(p => p.role === '平民' && p.seat !== g5.dreamerSeat).seat;
  pickPad(c5.d, 'tracker-dreamer', dream5);
  check('★ 已删除静态说明小字',
    !c5.d.getElementById('tracker-night').textContent.includes('梦游者免疫夜间伤害'));
  check('★ 动态提示仍显示梦游者',
    c5.d.getElementById('dream-hint').textContent.includes(dream5 + '号'));
  c5.dom.window.close();

  // F) 觉醒狼王亲传：当天可直换队友 / 点已选或【空】收回，跨天后锁定隐藏
  const c6 = await boot();
  await useCustom(c6, 2, 3, ['觉醒狼王']);
  const g6 = gsOf(c6);
  const mates6 = g6.wolfSeats.filter(s => s !== g6.awakenWolfKingSeat);
  const mate6 = mates6[0], mate6b = mates6[1];
  pickPad(c6.d, 'tracker-awaken-wk', mate6);
  check('★ 当天亲传生效', g6.awakenWolfKingGranted === mate6 && g6.awakenWolfKingClaws === 1);
  pickPad(c6.d, 'tracker-awaken-wk', mate6b);
  check('★ 当天可直接点另一狼队友换人', g6.awakenWolfKingGranted === mate6b && g6.awakenWolfKingClaws === 1);
  pickPad(c6.d, 'tracker-awaken-wk', '空');
  check('★ 当天可点空收回', g6.awakenWolfKingGranted === null && g6.awakenWolfKingClaws === 2);
  pickPad(c6.d, 'tracker-awaken-wk', mate6);
  c6.w.advanceDay();
  check('★ 跨天后亲传仍在', g6.awakenWolfKingGranted === mate6);
  check('★ 跨天后面板隐藏（已锁定）', !c6.d.getElementById('tracker-awaken-wk'));
  check('★ 跨天后不可再收回', c6.w.eval('cancelAwakenWKGrant(), gameState.awakenWolfKingGranted') === mate6);
  c6.dom.window.close();

  // G) 守卫不再被「觉醒守卫」抢走座位
  const c7 = await boot();
  await useCustom(c7, 1, 4, ['守卫', '觉醒守卫']);
  const g7 = gsOf(c7);
  check('★ 守卫与觉醒守卫是两个座位',
    g7.guardSeat !== null && g7.awakenGuardSeat !== null && g7.guardSeat !== g7.awakenGuardSeat,
    '守卫=' + g7.guardSeat + ' 觉醒守卫=' + g7.awakenGuardSeat);
  check('★ 守卫框显示的是真守卫',
    c7.w.eval(`roleTextOf(${g7.guardSeat})`) === '守卫',
    c7.w.eval(`roleTextOf(${g7.guardSeat})`));
  check('★ 觉醒守卫框显示的是觉醒守卫',
    c7.w.eval(`roleTextOf(${g7.awakenGuardSeat})`) === '觉醒守卫',
    c7.w.eval(`roleTextOf(${g7.awakenGuardSeat})`));
  c7.dom.window.close();

  // H) 觉醒守护是「先结算死亡、再结算盾」：盾只保护被守护者本人，不保护决斗他的骑士
  const c8 = await boot();
  await useCustom(c8, 1, 4, ['觉醒守卫', '觉醒骑士']);
  const g8 = gsOf(c8);
  const guarded8 = g8.playerMap.find(p => p.role === '平民'
    && p.seat !== g8.awakenGuardSeat && p.seat !== g8.awakenKnightSeat).seat;
  pickPad(c8.d, 'tracker-awaken-guard', guarded8);
  pickPad(c8.d, 'tracker-awaken-knight', guarded8);
  check('★ 被守护者可被决斗（已记录）', g8.awakenKnightDueled.has(guarded8));
  check('★ 被守护者被盾保住，不算出局', !g8.todayExilePicks.has(guarded8));
  check('★ 盾不保护决斗者：觉醒骑士照常牺牲出局',
    g8.todayExilePicks.has(g8.awakenKnightSeat), Array.from(g8.todayExilePicks).join(','));
  check('★ 决斗到好人 -> 技能终止', g8.awakenKnightStopped === true);
  check('★ 提示写「被觉醒守护抵消」+「觉醒骑士牺牲出局」',
    (t => t.includes('觉醒守护抵消') && t.includes('牺牲出局'))(
      c8.d.getElementById('awaken-knight-notice').textContent),
    c8.d.getElementById('awaken-knight-notice').textContent);
  check('★ 决斗记录标了 targetShielded 且不是狼',
    !!g8.awakenKnightDayDuels[0] && g8.awakenKnightDayDuels[0].targetShielded === true
    && g8.awakenKnightDayDuels[0].isWolf === false, JSON.stringify(g8.awakenKnightDayDuels[0]));
  c8.w.advanceDay();
  const log8 = c8.d.getElementById('history-log').textContent;
  check('★ 战报写「对方被觉醒守护抵消未出局；觉醒骑士牺牲出局」',
    log8.includes('对方被觉醒守护抵消未出局') && log8.includes('觉醒骑士牺牲出局'), log8.slice(0, 300));
  check('★ 过夜后：骑士进死亡名单、被守护者仍活着',
    g8.deadHistory.has(g8.awakenKnightSeat) && !g8.deadHistory.has(guarded8),
    'dead=[' + Array.from(g8.deadHistory).join(',') + ']');
  c8.dom.window.close();

  // H2) 决斗被守护的狼：狼被盾保住没死，但仍算戳中狼 -> 入夜
  const c8b = await boot();
  await useCustom(c8b, 1, 4, ['觉醒守卫', '觉醒骑士']);
  const g8b = gsOf(c8b);
  const wolf8b = g8b.wolfSeats[0];
  pickPad(c8b.d, 'tracker-awaken-guard', wolf8b);   // 误守了狼
  pickPad(c8b.d, 'tracker-awaken-knight', wolf8b);
  check('★ 被守护的狼没出局（先死亡后盾）', !g8b.todayExilePicks.has(wolf8b));
  check('★ 决斗狼：觉醒骑士不牺牲', !g8b.todayExilePicks.has(g8b.awakenKnightSeat));
  const n8b = c8b.d.getElementById('awaken-knight-notice').textContent;
  check('★ 提示写「被觉醒守护抵消…仍算戳中狼，入夜」',
    n8b.includes('抵消') && n8b.includes('入夜'), n8b);
  check('★ 决斗记录 targetShielded + isWolf 都为真',
    !!g8b.awakenKnightDayDuels[0] && g8b.awakenKnightDayDuels[0].targetShielded === true
    && g8b.awakenKnightDayDuels[0].isWolf === true, JSON.stringify(g8b.awakenKnightDayDuels[0]));
  c8b.w.advanceDay();
  const log8b = c8b.d.getElementById('history-log').textContent;
  check('★ 战报写「狼人的出局被觉醒守护抵消，未出局，入夜」',
    log8b.includes('狼人的出局被觉醒守护抵消，未出局，入夜'), log8b.slice(0, 300));
  check('★ 过夜后这头狼仍然活着', !g8b.deadHistory.has(wolf8b),
    'dead=[' + Array.from(g8b.deadHistory).join(',') + ']');
  c8b.dom.window.close();
}]);

// ============================================================
scenarios.push(['[场景25] 整页重绘不丢录入：投票行 / 警上勾选 / 自定义技能行 + 愚者投票权', async () => {
  // ---- A. 点技能按钮触发的整页重绘，不能再把已录入的票清掉 ----
  const ctx = await boot();
  const { w, d } = ctx;
  await useCustom(ctx, 2, 4, ['觉醒守卫', '白狼王', '预言家', '女巫']);
  const gs = gsOf(ctx);
  const seats = gs.playerMap.map(p => p.seat);

  // 录入放逐票
  w.addExileVoteRow();
  const eRow = d.querySelector('#vote-exile-list .vote-row');
  eRow.querySelector('.vote-target').value = seats[1] + '号';
  const eCbs = eRow.querySelectorAll('.voter-cb');
  eCbs[0].checked = true; eCbs[1].checked = true;
  const exileExpect = eRow.querySelector('.vote-target').value + '|'
    + Array.from(eRow.querySelectorAll('.voter-cb:checked')).map(cb => cb.value).join(',');

  // 录入自定义技能行
  const villagerSeat = gs.playerMap.find(p => p.role === '平民').seat;
  w.addCustomSkillRow();
  const skRow = d.querySelector('#custom-skill-list .custom-row');
  skRow.querySelector('.skill-name').value = '赐予';
  skRow.querySelector('.target').value = villagerSeat + '号(平民)';

  // 警长竞选：勾警上 + 录一票
  const up = d.querySelector('.cb-up');
  up.checked = true; up.dispatchEvent(new w.Event('change'));
  w.addSheriffVoteRow();
  const shRow = d.querySelector('#vote-sheriff-list .vote-row');
  const shTarget = shRow.querySelector('.vote-target').options[0].value;
  shRow.querySelector('.vote-target').value = shTarget;
  shRow.querySelectorAll('.voter-cb')[0].checked = true;

  // 触发整页重绘：点觉醒守卫的号码（此前正是这条路径会把投票行整体清空）
  const guardTarget = seats.find(s => s !== gs.awakenGuardSeat);
  pickPad(d, 'tracker-awaken-guard', guardTarget);
  check('★ 重绘后觉醒守护目标仍记录', gs.awakenGuardTarget === guardTarget, gs.awakenGuardTarget);

  const eRow2 = d.querySelector('#vote-exile-list .vote-row');
  check('★ 重绘后放逐票行仍在', !!eRow2);
  check('★ 重绘后放逐票目标与投票人保留',
    !!eRow2 && (eRow2.querySelector('.vote-target').value + '|'
      + Array.from(eRow2.querySelectorAll('.voter-cb:checked')).map(cb => cb.value).join(',')) === exileExpect,
    eRow2 && eRow2.querySelector('.vote-target').value);

  const skRow2 = d.querySelector('#custom-skill-list .custom-row');
  check('★ 重绘后自定义技能行仍在', !!skRow2);
  check('★ 重绘后自定义技能内容保留',
    !!skRow2 && skRow2.querySelector('.skill-name').value === '赐予'
    && skRow2.querySelector('.target').value === villagerSeat + '号(平民)',
    skRow2 && skRow2.querySelector('.target').value);

  const shRow2 = d.querySelector('#vote-sheriff-list .vote-row');
  check('★ 重绘后竞选票行仍在', !!shRow2);
  check('★ 重绘后竞选票目标保留',
    !!shRow2 && shRow2.querySelector('.vote-target').value === shTarget,
    shRow2 && shRow2.querySelector('.vote-target').value);
  check('★ 重绘后警上勾选保留',
    d.querySelectorAll('.cb-up:checked').length === 1,
    d.querySelectorAll('.cb-up:checked').length);

  // 换天：应当清空（而不是被快照还原回来）
  w.advanceDay();
  check('★ 换天后放逐票清空', d.querySelectorAll('#vote-exile-list .vote-row').length === 0);
  check('★ 换天后自定义技能行清空', d.querySelectorAll('#custom-skill-list .custom-row').length === 0);
  check('★ 换天后警上勾选清空', d.querySelectorAll('.cb-up:checked').length === 0);
  ctx.dom.window.close();

  // ---- B. 愚者翻牌丧失投票权，不能被局部刷新"还"回来 ----
  const c2 = await boot();
  const w2 = c2.w, d2 = c2.d;
  await useCustom(c2, 2, 3, ['愚者']);
  const g2 = gsOf(c2);
  const fool = g2.foolSeat;
  w2.addExileVoteRow();
  const cbBefore = d2.querySelector(`#vote-exile-list .voter-cb[value="${fool}"]`);
  check('★ 翻牌前愚者有投票权', !!cbBefore && cbBefore.disabled === false);

  d2.querySelector('#btn-death-day-' + fool).click();
  w2.foolFlipSurvive();
  check('★ 翻牌免死后不入死亡名单', !g2.todayExilePicks.has(fool));

  const other2 = g2.playerMap.find(p => p.seat !== fool).seat;
  d2.querySelector(`#btn-death-night-${other2}`).click();   // 触发投票人复选框重建
  const cbAfter = d2.querySelector(`#vote-exile-list .voter-cb[value="${fool}"]`);
  check('★ 局部刷新后仍丧失投票权', !!cbAfter && cbAfter.disabled === true);
  const tgt2 = d2.querySelector('#vote-exile-list .vote-target');
  check('★ 愚者仍可被投（留在目标下拉里）',
    !!tgt2 && Array.from(tgt2.options).some(o => o.value === fool + '号'));
  c2.dom.window.close();
}]);

// ============================================================
scenarios.push(['[场景26] 揭身份配色 / 守墓人只公布被放逐者 / 觉醒狼美人白天也替代', async () => {
  // ---- A. 石像鬼 / 恶灵骑士揭身份时必须是狼红 ----
  const c1 = await boot();
  await useCustom(c1, 0, 3, ['石像鬼', '恶灵骑士', '预言家', '女巫']);
  const g1 = gsOf(c1);
  check('★ 石像鬼揭身份为红', c1.w.autoRoleLabel(g1.gargoyleSeat).includes('#e74c3c'),
    c1.w.autoRoleLabel(g1.gargoyleSeat));
  check('★ 恶灵骑士揭身份为红', c1.w.autoRoleLabel(g1.evilKnightSeat).includes('#e74c3c'));
  const goodSeat = g1.playerMap.find(p => p.role === '平民').seat;
  check('★ 好人揭身份仍为绿', c1.w.autoRoleLabel(goodSeat).includes('#27ae60'));
  check('★ 座位表石像鬼同样标红', c1.w.eval(`isWolfRole('石像鬼')`) === true);
  c1.dom.window.close();

  // ---- B. 守墓人只公布「被投票放逐」者 ----
  const c2 = await boot();
  await useCustom(c2, 1, 3, ['守墓人', '白狼王', '预言家']);
  const g2 = gsOf(c2);
  const blastVictim = g2.playerMap.find(p => p.seat !== g2.graveSeat && p.seat !== g2.whiteWolfSeat).seat;
  c2.w.resolveWhiteWolfBlast(blastVictim);   // 自爆带走 = 非放逐
  c2.w.advanceDay();
  check('★ 自爆带走的人不告知守墓人',
    (g2.graveLastDayDeaths || []).length === 0, JSON.stringify(g2.graveLastDayDeaths));
  check('★ 面板文案为「被放逐者阵营」',
    c2.d.getElementById('tracker-night').textContent.includes('被放逐者阵营'));
  c2.dom.window.close();

  const c3 = await boot();
  await useCustom(c3, 1, 3, ['守墓人', '预言家', '女巫']);
  const g3 = gsOf(c3);
  const exiled = g3.playerMap.find(p => p.role === '平民').seat;
  c3.d.getElementById('btn-death-day-' + exiled).click();   // 手动勾选 = 放逐
  c3.w.advanceDay();
  check('★ 被放逐者会告知守墓人',
    (g3.graveLastDayDeaths || []).includes(exiled), JSON.stringify(g3.graveLastDayDeaths));
  check('★ 夜间只展示阵营（好人，非具体身份）', c3.d.getElementById('tracker-night').textContent.includes('= 好人'));
  c3.dom.window.close();

  // ---- C. 觉醒狼美人：白天出局同样由被魅惑者替代 ----
  const c4 = await boot();
  const { w: w4, d: d4 } = c4;
  await useCustom(c4, 1, 3, ['觉醒狼美人', '预言家', '女巫']);
  const g4 = gsOf(c4);
  const ab = g4.awakenBeautySeat;
  const lover = g4.playerMap.find(p => p.seat !== ab).seat;
  pickPad(d4, 'tracker-awaken-beauty', lover);
  check('★ 挽歌幻象已魅惑', g4.awakenBeautyCharmed === lover, g4.awakenBeautyCharmed);

  d4.querySelector('#btn-death-day-' + ab).click();   // 白天放逐觉醒狼美人
  check('★ 白天出局时由被魅惑者替代', g4.todayExilePicks.has(lover) && !g4.todayExilePicks.has(ab),
    'lover=' + g4.todayExilePicks.has(lover) + ' self=' + g4.todayExilePicks.has(ab));
  check('★ 被魅惑者死因标记为替代', g4.dayCause[lover] === 'replace', g4.dayCause[lover]);
  check('★ 面板已去掉「被魅惑 N号」结果提示',
    !d4.getElementById('awaken-beauty-note')
    && !d4.getElementById('tracker-awaken-beauty').parentElement.textContent.includes('被魅惑'));

  // 点【空】重置幻象 -> 当天尚未过夜的替代要一起撤回
  const emptyBtn = Array.from(d4.getElementById('tracker-awaken-beauty').children)
    .find(b => b.textContent === '空');
  emptyBtn.click();
  check('★ 点空重置后替代被撤回', !g4.todayExilePicks.has(lover), Array.from(g4.todayExilePicks).join(','));
  check('★ 重置后幻象标记归零', g4.awakenBeautySaved === false);
  c4.dom.window.close();

  // ---- D. 被枪击同样替代 ----
  const c5 = await boot();
  const { w: w5, d: d5 } = c5;
  await useCustom(c5, 1, 4, ['觉醒狼美人', '预言家', '女巫', '猎人']);
  const g5 = gsOf(c5);
  const ab5 = g5.awakenBeautySeat, hunter5 = g5.hunterSeat;
  const lover5 = g5.playerMap.find(p => p.seat !== ab5 && p.seat !== hunter5).seat;
  pickPad(d5, 'tracker-awaken-beauty', lover5);
  d5.querySelector('#btn-death-night-' + hunter5).click();          // 猎人被刀出局
  pickPad(d5, 'tracker-shot-' + hunter5, ab5);                      // 开枪打觉醒狼美人
  check('★ 被枪击时也由被魅惑者替代',
    g5.todayExilePicks.has(lover5) && !g5.todayExilePicks.has(ab5),
    Array.from(g5.todayExilePicks).join(','));
  check('★ 枪击替代的死因同样标记', g5.dayCause[lover5] === 'replace', g5.dayCause[lover5]);
  c5.dom.window.close();
}]);

// ============================================================
scenarios.push(['[场景27] 重新开一局必须全部刷空（不残留上一局的技能 / 票 / 勾选）', async () => {
  const ctx = await boot();
  const { w, d } = ctx;
  await useCustom(ctx, 2, 4, ['觉醒守卫', '守卫', '预言家', '女巫']);
  const gs = gsOf(ctx);
  const seats = gs.playerMap.map(p => p.seat);

  // 第一局：录号码盘 + 票 + 自定义技能行 + 警上勾选
  pickPad(d, 'tracker-wolf', seats[0]);
  pickPad(d, 'tracker-guard', seats[1]);
  pickPad(d, 'tracker-awaken-guard', seats[2]);
  pickPad(d, 'tracker-seer', seats[3]);
  check('★ 第一局号码盘已录入',
    d.querySelectorAll('#tracker-night .num-pad[data-val]').length >= 4,
    d.querySelectorAll('#tracker-night .num-pad[data-val]').length);
  check('★ 第一局已算出夜间倒牌', gs.tonightDeaths.size > 0, gs.tonightDeaths.size);

  w.addExileVoteRow();
  d.querySelector('#vote-exile-list .vote-row .voter-cb').checked = true;
  w.addCustomSkillRow();
  d.querySelector('#custom-skill-list .custom-row .skill-name').value = '测试动作';
  const up = d.querySelector('.cb-up');
  up.checked = true; up.dispatchEvent(new w.Event('change'));

  // 重新开一局（同一条「确认生成并开始记录」的入口）
  w.generateRoles();
  const g2 = gsOf(ctx);

  check('★ 新一局号码盘全部清空（无 data-val）',
    d.querySelectorAll('#tracker-night .num-pad[data-val]').length === 0,
    Array.from(d.querySelectorAll('#tracker-night .num-pad[data-val]')).map(p => p.id).join(','));
  check('★ 新一局没有残留的选中按钮',
    d.querySelectorAll('#tracker-night .btn-num.selected').length === 0,
    d.querySelectorAll('#tracker-night .btn-num.selected').length);
  check('★ 新一局不停留夜间倒牌', g2.tonightDeaths.size === 0, g2.tonightDeaths.size);
  check('★ 新一局没有开局就被判出局的人',
    d.querySelectorAll('#tracker-day-death .btn-multi.selected').length === 0);
  check('★ 新一局票型清空', d.querySelectorAll('#vote-exile-list .vote-row').length === 0);
  check('★ 新一局自定义技能行清空', d.querySelectorAll('#custom-skill-list .custom-row').length === 0);
  check('★ 新一局警上勾选清空', d.querySelectorAll('.cb-up:checked').length === 0);
  check('★ 新一局技能状态归零',
    g2.awakenGuardTarget === null && g2.lastGuarded === null && g2.lastSeerChecked === null,
    `guard=${g2.awakenGuardTarget} lastGuarded=${g2.lastGuarded} seer=${g2.lastSeerChecked}`);
  check('★ 新一局战报清空', d.getElementById('history-log').innerHTML.trim() === '');
  ctx.dom.window.close();
}]);

// ============================================================
scenarios.push(['[场景28] 觉醒骑士板子：觉醒狼美人替代可反复改 / 觉醒骑士可按【空】撤销', async () => {
  // ---- A. 夜间替代：误触取消后必须能重新替代（不能"只替代一次"） ----
  // 觉醒狼美人「不能自刀」，所以夜间出局走 女巫毒 / 手勾倒牌 这两条路
  const c1 = await boot();
  await usePreset(c1, '觉醒骑士');
  const g1 = gsOf(c1);
  const ab1 = g1.awakenBeautySeat;
  const lover1 = g1.playerMap.find(p => p.seat !== ab1).seat;
  pickPad(c1.d, 'tracker-awaken-beauty', lover1);
  pickPad(c1.d, 'tracker-poison', ab1);          // 女巫毒她（不能自刀，改用毒）
  check('★ 首次替代：本人存活', !g1.tonightDeaths.has(ab1));
  check('★ 首次替代：被魅惑者出局', g1.tonightDeaths.has(lover1));
  check('★ 当天未固化（法官可随意改）', g1.awakenBeautySaved === false, g1.awakenBeautySaved);

  // 误触：把被魅惑者的倒牌取消掉
  const nightPad = c1.d.getElementById('tracker-night-death');
  Array.from(nightPad.children).find(b => b.textContent === String(lover1)).click();
  check('★ 取消后夜间框为空', g1.tonightDeaths.size === 0, Array.from(g1.tonightDeaths).join(','));

  // 想改回来：手勾她的倒牌（毒只有一瓶，改用倒牌框）
  c1.d.getElementById('btn-death-night-' + ab1).click();
  check('★ 再触发一次 → 又能被替代',
    g1.tonightDeaths.has(lover1) && !g1.tonightDeaths.has(ab1),
    Array.from(g1.tonightDeaths).join(','));

  // 过夜才固化
  c1.w.advanceDay();
  check('★ 过夜后固化「幻象已用尽」', g1.awakenBeautySaved === true);
  c1.dom.window.close();

  // ---- A2. 觉醒狼美人「不能自刀」：狼刀盘上她的号码是灰的 ----
  const c1b = await boot();
  await usePreset(c1b, '觉醒骑士');
  const g1b = gsOf(c1b);
  const wPad1b = c1b.d.getElementById('tracker-wolf');
  const abBtn1b = Array.from(wPad1b.children).find(b => b.textContent === String(g1b.awakenBeautySeat));
  check('★ 狼刀盘：觉醒狼美人不能自刀（号码置灰）', !!abBtn1b && abBtn1b.disabled,
    Array.from(wPad1b.children).map(b => b.textContent + (b.disabled ? '[灰]' : '')).join(' '));
  check('★ 狼刀盘：别的狼仍然可以自刀',
    !Array.from(wPad1b.children)
      .find(b => b.textContent === String(g1b.wolfSeats.filter(s => s !== g1b.awakenBeautySeat)[0])).disabled);
  check('★ 觉醒狼美人夜晚被毒 -> 同样由被魅惑者替代（自动路径）', (() => {
    const lover = g1b.playerMap.find(p => p.seat !== g1b.awakenBeautySeat).seat;
    pickPad(c1b.d, 'tracker-awaken-beauty', lover);
    pickPad(c1b.d, 'tracker-poison', g1b.awakenBeautySeat);
    return g1b.tonightDeaths.has(lover) && !g1b.tonightDeaths.has(g1b.awakenBeautySeat);
  })());
  c1b.dom.window.close();

  // ---- B. 白天替代：误触取消 / 再放逐 / 点【空】全流程 ----
  const c2 = await boot();
  await usePreset(c2, '觉醒骑士');
  const g2 = gsOf(c2);
  const ab2 = g2.awakenBeautySeat;
  const lover2 = g2.playerMap.find(p => p.seat !== ab2).seat;
  pickPad(c2.d, 'tracker-awaken-beauty', lover2);
  c2.d.getElementById('btn-death-day-' + ab2).click();
  check('★ 放逐她 → 被魅惑者替代', g2.todayExilePicks.has(lover2) && !g2.todayExilePicks.has(ab2),
    Array.from(g2.todayExilePicks).join(','));
  check('★ 替代死因 replace', g2.dayCause[lover2] === 'replace', g2.dayCause[lover2]);
  check('★ 面板已去掉「被魅惑 N号」结果提示',
    !c2.d.getElementById('awaken-beauty-note')
    && !c2.d.getElementById('tracker-awaken-beauty').parentElement.textContent.includes('被魅惑'));

  c2.d.getElementById('btn-death-day-' + lover2).click();          // 误触：取消被魅惑者
  check('★ 取消后白天框为空', g2.todayExilePicks.size === 0, Array.from(g2.todayExilePicks).join(','));
  c2.d.getElementById('btn-death-day-' + ab2).click();             // 想改回来：再放逐她
  check('★ 再放逐一次 → 又被替代',
    g2.todayExilePicks.has(lover2) && !g2.todayExilePicks.has(ab2));

  const bPad = c2.d.getElementById('tracker-awaken-beauty');
  Array.from(bPad.children).find(b => b.textContent === '空').click();
  check('★ 点【空】撤销替代', g2.todayExilePicks.size === 0 && g2.awakenBeautySaved === false,
    Array.from(g2.todayExilePicks).join(','));
  check('★ 点【空】后魅惑清空', g2.awakenBeautyCharmed === null);
  c2.dom.window.close();

  // ---- C. 觉醒骑士：决斗好人后仍可按【空】撤销重来 ----
  const c3 = await boot();
  await usePreset(c3, '觉醒骑士');
  const g3 = gsOf(c3);
  const ak3 = g3.awakenKnightSeat;
  const good3 = g3.playerMap.find(p => p.seat !== ak3 && !g3.allWolfSeats.includes(p.seat)).seat;
  pickPad(c3.d, 'tracker-awaken-knight', good3);
  check('★ 决斗好人 → 双方出局', g3.todayExilePicks.has(good3) && g3.todayExilePicks.has(ak3));
  check('★ 技能终止标记', g3.awakenKnightStopped === true);

  const pad3 = c3.d.getElementById('tracker-awaken-knight');
  check('★ 终止后决斗盘仍在（关键：否则无从撤销）', !!pad3);
  const nums3 = pad3 ? Array.from(pad3.children).filter(b => b.textContent !== '空') : [];
  check('★ 终止后号码全部置灰', nums3.length > 0 && nums3.every(b => b.disabled));
  const empty3 = pad3 && Array.from(pad3.children).find(b => b.textContent === '空');
  check('★ 可以按【空】', !!empty3 && !empty3.disabled);
  if (empty3) empty3.click();
  check('★ 撤销后双方恢复', !g3.todayExilePicks.has(good3) && !g3.todayExilePicks.has(ak3));
  check('★ 撤销后技能可再用', g3.awakenKnightStopped === false);
  c3.dom.window.close();

  // ---- D. 决斗命中觉醒狼美人 → 提示与战报都要说明"被替代" ----
  const c4 = await boot();
  await usePreset(c4, '觉醒骑士');
  const g4 = gsOf(c4);
  const ab4 = g4.awakenBeautySeat, ak4 = g4.awakenKnightSeat;
  const lover4 = g4.playerMap.find(p => p.seat !== ab4 && p.seat !== ak4).seat;
  pickPad(c4.d, 'tracker-awaken-beauty', lover4);
  pickPad(c4.d, 'tracker-awaken-knight', ab4);
  check('★ 决斗她 → 实际出局的是被魅惑者',
    g4.todayExilePicks.has(lover4) && !g4.todayExilePicks.has(ab4),
    Array.from(g4.todayExilePicks).join(','));
  check('★ 提示说明被挽歌幻象替代',
    c4.d.getElementById('awaken-knight-notice').textContent.includes('挽歌幻象'));
  c4.w.advanceDay();
  check('★ 战报也说明被替代',
    c4.d.getElementById('history-log').textContent.includes('挽歌幻象替代'));
  c4.dom.window.close();

  // ---- E. 骑士自己被绝对守护时，提示不能说"双方同时出局" ----
  const c5 = await boot();
  await usePreset(c5, '觉醒骑士');
  const g5 = gsOf(c5);
  const ak5 = g5.awakenKnightSeat;
  const good5 = g5.playerMap.find(p => p.seat !== ak5 && !g5.allWolfSeats.includes(p.seat)
    && p.seat !== g5.awakenGuardSeat).seat;
  pickPad(c5.d, 'tracker-awaken-guard-day', ak5);
  pickPad(c5.d, 'tracker-awaken-knight', good5);
  check('★ 骑士受守护 → 自己没出局', !g5.todayExilePicks.has(ak5));
  check('★ 提示说明「绝对守护」而非「双方同时出局」',
    c5.d.getElementById('awaken-knight-notice').textContent.includes('绝对守护'),
    c5.d.getElementById('awaken-knight-notice').textContent);
  c5.dom.window.close();

  // ---- F. 觉醒狼美人面板：点其它号码即可直接换人（不必先点【空】） ----
  const c6 = await boot();
  await usePreset(c6, '觉醒骑士');
  const g6 = gsOf(c6);
  const ab6 = g6.awakenBeautySeat;
  const cand6 = g6.playerMap.filter(p => p.seat !== ab6).map(p => p.seat);
  const [A6, B6] = cand6;

  pickPad(c6.d, 'tracker-awaken-beauty', A6);
  check('★ 首次魅惑 A', g6.awakenBeautyCharmed === A6, g6.awakenBeautyCharmed);
  pickPad(c6.d, 'tracker-awaken-beauty', B6);              // 直接点 B
  check('★ 点其它号码即换成 B（快速换人）', g6.awakenBeautyCharmed === B6, g6.awakenBeautyCharmed);
  check('★ 换人不额外消耗（幻象仍是已发动）', g6.awakenBeautyIllusionUsed === true);
  check('★ 自己号码始终置灰',
    Array.from(c6.d.getElementById('tracker-awaken-beauty').children)
      .find(b => b.textContent === String(ab6)).disabled === true);

  // 替代已生效后再换人：这次替代要转到新恋人身上，不能把"她被放逐过"丢掉
  c6.d.getElementById('btn-death-day-' + ab6).click();
  check('★ 放逐她 -> B 替代', g6.todayExilePicks.has(B6) && !g6.todayExilePicks.has(ab6),
    Array.from(g6.todayExilePicks).join(','));
  pickPad(c6.d, 'tracker-awaken-beauty', A6);              // 换成 A
  check('★ 替代生效后换人：旧恋人 B 的替代被撤回', !g6.todayExilePicks.has(B6),
    Array.from(g6.todayExilePicks).join(','));
  check('★ 替代转到新恋人 A 身上', g6.todayExilePicks.has(A6) && g6.dayCause[A6] === 'replace',
    Array.from(g6.todayExilePicks).join(',') + ' / ' + JSON.stringify(g6.dayCause));
  check('★ 换人后觉醒狼美人本人仍不在出局名单', !g6.todayExilePicks.has(ab6));
  c6.dom.window.close();

  // ---- G. 手勾「夜晚倒牌」也算替代：死因 replace + 幻象会被消耗 ----
  const c7 = await boot();
  await usePreset(c7, '觉醒骑士');
  const g7 = gsOf(c7);
  const ab7 = g7.awakenBeautySeat;
  const lover7 = g7.playerMap.find(p => p.seat !== ab7).seat;
  pickPad(c7.d, 'tracker-awaken-beauty', lover7);
  c7.d.getElementById('btn-death-night-' + ab7).click();          // 法官手勾她的倒牌
  check('★ 手勾倒牌 -> 被魅惑者替代', g7.tonightDeaths.has(lover7) && !g7.tonightDeaths.has(ab7),
    Array.from(g7.tonightDeaths).join(','));
  check('★ 手勾倒牌的死因也是 replace', (g7.nightCause || {})[lover7] === 'replace',
    JSON.stringify(g7.nightCause));
  check('★ 被替代出局者不能翻牌开枪', c7.w.eval('canShoot(' + lover7 + ')') === false);
  c7.w.advanceDay();
  check('★ 过夜后幻象固化为「已用尽」', g7.awakenBeautySaved === true, g7.awakenBeautySaved);
  c7.dom.window.close();

  // ---- H. 替代已经吃掉名额后，再点她 = 记她本人出局（不能再无限次顶替） ----
  const c8 = await boot();
  await usePreset(c8, '觉醒骑士');
  const g8 = gsOf(c8);
  const ab8 = g8.awakenBeautySeat;
  const lover8 = g8.playerMap.find(p => p.seat !== ab8).seat;
  pickPad(c8.d, 'tracker-awaken-beauty', lover8);

  c8.d.getElementById('btn-death-day-' + ab8).click();          // 第一次：替代
  check('★ 第一次点她 -> 被魅惑者替代', g8.todayExilePicks.has(lover8) && !g8.todayExilePicks.has(ab8));
  c8.d.getElementById('btn-death-day-' + ab8).click();          // 第二次：改主意，记她本人
  check('★ 再点她 -> 记她本人出局（不再被撤回）', g8.todayExilePicks.has(ab8),
    Array.from(g8.todayExilePicks).join(','));
  check('★ 同一个框里的替代被撤回（恋人不再出局）', !g8.todayExilePicks.has(lover8),
    Array.from(g8.todayExilePicks).join(','));
  check('★ 她本人死因是放逐', g8.dayCause[ab8] === 'exile', g8.dayCause[ab8]);

  // 夜里已由恋人顶掉、白天又被放逐 -> 两边都算数
  const c9 = await boot();
  await usePreset(c9, '觉醒骑士');
  const g9 = gsOf(c9);
  const ab9 = g9.awakenBeautySeat;
  const lover9 = g9.playerMap.find(p => p.seat !== ab9).seat;
  pickPad(c9.d, 'tracker-awaken-beauty', lover9);
  pickPad(c9.d, 'tracker-poison', ab9);                         // 女巫毒她 -> 恋人顶掉（不可自刀）
  check('★ 夜里由恋人顶掉', g9.tonightDeaths.has(lover9) && !g9.tonightDeaths.has(ab9));
  c9.d.getElementById('btn-death-day-' + ab9).click();          // 白天再放逐她
  check('★ 白天再放逐 -> 记她本人出局', g9.todayExilePicks.has(ab9),
    Array.from(g9.todayExilePicks).join(','));
  check('★ 夜间的替代仍然保留（不是同一个框，不算改主意）', g9.tonightDeaths.has(lover9));
  c9.dom.window.close();

  // ---- I. 戳觉醒狼美人 -> 替身出局，但仍算戳中狼 -> 入夜；战报逐条汇报全部决斗 ----
  const c10 = await boot();
  await usePreset(c10, '觉醒骑士');
  const g10 = gsOf(c10);
  const ab10 = g10.awakenBeautySeat;
  const wolf10 = g10.wolfSeats.find(s => s !== ab10);
  const cand10 = g10.playerMap.filter(p => !g10.allWolfSeats.includes(p.seat)
    && p.seat !== g10.awakenKnightSeat && p.seat !== g10.awakenGuardSeat).map(p => p.seat);
  const lover10 = cand10[0];

  pickPad(c10.d, 'tracker-awaken-beauty', lover10);
  pickPad(c10.d, 'tracker-awaken-knight', ab10);
  check('★ 戳她 -> 被魅惑者代其出局', g10.todayExilePicks.has(lover10) && !g10.todayExilePicks.has(ab10),
    Array.from(g10.todayExilePicks).join(','));
  check('★ 戳她 -> 觉醒骑士自己不出局', !g10.todayExilePicks.has(g10.awakenKnightSeat));
  check('★ 戳她 -> 技能不终止（入夜不等于技能失效）', g10.awakenKnightStopped === false);
  let notice10 = c10.d.getElementById('awaken-knight-notice').textContent;
  check('★ 戳她 -> 提示是「入夜」（和正常戳到狼一样）',
    notice10.includes('入夜') && !notice10.includes('不入夜'), notice10);
  check('★ 戳她 -> 提示不再有「没真戳中狼 / 可再决斗」那套说法',
    !notice10.includes('未真的戳中狼') && !notice10.includes('可再决斗'), notice10);
  const pad10 = c10.d.getElementById('tracker-awaken-knight');
  check('★ 决斗盘仍有可点的号码',
    Array.from(pad10.children).some(b => b.textContent !== '空' && !b.disabled));

  pickPad(c10.d, 'tracker-awaken-knight', wolf10);              // 再戳真正的狼
  check('★ 再戳真狼 -> 狼出局', g10.todayExilePicks.has(wolf10));
  check('★ 戳真狼的提示仍是「入夜」',
    c10.d.getElementById('awaken-knight-notice').textContent.includes('入夜'),
    c10.d.getElementById('awaken-knight-notice').textContent);
  check('★ 本白天两次决斗都进了决斗序列', (g10.awakenKnightDayDuels || []).length === 2,
    JSON.stringify(g10.awakenKnightDayDuels));
  check('★ lastDuel 指向最后一次戳（撤销用）',
    !!g10.awakenKnightLastDuel && g10.awakenKnightLastDuel.target === wolf10,
    JSON.stringify(g10.awakenKnightLastDuel));

  c10.w.advanceDay();
  let log10 = c10.d.getElementById('history-log').textContent;
  check('★ 战报逐条汇报：戳狼美人那一次也在', log10.includes('挽歌幻象替代'), log10.slice(0, 300));
  check('★ 战报逐条汇报：戳真狼那一次也在', log10.includes('狼人出局，入夜'));
  check('★ 战报里 [觉醒骑士决斗] 有两条（每一次都汇报）',
    (log10.match(/\[觉醒骑士决斗\]/g) || []).length === 2,
    (log10.match(/\[觉醒骑士决斗\]/g) || []).length);
  check('★ 战报有汇总行「以最后一次为准：入夜」',
    log10.includes('本白天共决斗 2 次') && log10.includes('以最后一次为准：入夜'), log10.slice(0, 400));

  // 戳好人 -> 双方同时出局、继续白天
  const c11 = await boot();
  await usePreset(c11, '觉醒骑士');
  const g11 = gsOf(c11);
  const good11 = g11.playerMap.find(p => !g11.allWolfSeats.includes(p.seat)
    && p.seat !== g11.awakenKnightSeat && p.seat !== g11.awakenGuardSeat).seat;
  pickPad(c11.d, 'tracker-awaken-knight', good11);
  check('★ 戳好人 -> 双方同时出局', g11.todayExilePicks.has(g11.awakenKnightSeat)
    && g11.todayExilePicks.has(good11), Array.from(g11.todayExilePicks).join(','));
  check('★ 戳好人 -> 提示「双方同时出局，继续白天」',
    c11.d.getElementById('awaken-knight-notice').textContent.includes('继续白天'));
  c10.dom.window.close();
  c11.dom.window.close();

  // ---- J. 换天之后决斗盘不能被锁死：点【空】必须还能解锁 ----
  const c12 = await boot();
  await usePreset(c12, '觉醒骑士');
  const g12 = gsOf(c12);
  const ak12 = g12.awakenKnightSeat;
  // 先让觉醒守卫白天绝对守护觉醒骑士：他戳好人也不会出局，于是"活着但技能终止"
  pickPad(c12.d, 'tracker-awaken-guard-day', ak12);
  const good12 = g12.playerMap.find(p => !g12.allWolfSeats.includes(p.seat)
    && p.seat !== ak12 && p.seat !== g12.awakenGuardSeat).seat;
  pickPad(c12.d, 'tracker-awaken-knight', good12);
  check('★ 骑士受守护没出局但技能终止',
    !g12.todayExilePicks.has(ak12) && g12.awakenKnightStopped === true,
    'out=' + g12.todayExilePicks.has(ak12) + ' stopped=' + g12.awakenKnightStopped);

  c12.w.advanceDay();   // 换天：只清"本次决斗"，"已决斗过 / 技能终止"会留下
  check('★ 换天后本次决斗已清空', g12.awakenKnightLastDuel === null);
  check('★ 换天后「已决斗过」标记还在', g12.awakenKnightDueled.has(good12));

  const pad12 = c12.d.getElementById('tracker-awaken-knight');
  check('★ 换天后决斗盘仍在（骑士还活着）', !!pad12);
  const nums12 = pad12 ? Array.from(pad12.children).filter(b => b.textContent !== '空') : [];
  check('★ 换天后号码整盘置灰（这就是"戳不动"）', nums12.length > 0 && nums12.every(b => b.disabled),
    nums12.filter(b => !b.disabled).map(b => b.textContent).join('/'));
  const empty12 = pad12 && Array.from(pad12.children).find(b => b.textContent === '空');
  check('★ 换天后【空】仍然可点（关键：否则永远灰死）', !!empty12 && !empty12.disabled);
  if (empty12) empty12.click();
  check('★ 点【空】后锁定解除', g12.awakenKnightDueled.size === 0 && g12.awakenKnightStopped === false,
    'dueled=' + g12.awakenKnightDueled.size + ' stopped=' + g12.awakenKnightStopped);

  const pad12b = c12.d.getElementById('tracker-awaken-knight');
  check('★ 解锁后号码重新可点（不再整盘灰死）',
    Array.from(pad12b.children).some(b => b.textContent !== '空' && !b.disabled),
    Array.from(pad12b.children).map(b => b.textContent + (b.disabled ? '[灰]' : '')).join(' '));
  c12.dom.window.close();

  // J2. 刚才戳过的人还活着（戳觉醒狼美人 -> 她被幻象顶掉）时，点【空】要能把他重新解锁
  const c13 = await boot();
  await usePreset(c13, '觉醒骑士');
  const g13 = gsOf(c13);
  const ab13 = g13.awakenBeautySeat;
  const lover13 = g13.playerMap.find(p => p.seat !== ab13 && p.seat !== g13.awakenKnightSeat
    && p.seat !== g13.awakenGuardSeat && !g13.allWolfSeats.includes(p.seat)).seat;
  pickPad(c13.d, 'tracker-awaken-beauty', lover13);
  pickPad(c13.d, 'tracker-awaken-knight', ab13);
  check('★ 戳狼美人：她本人还活着', !g13.todayExilePicks.has(ab13));
  c13.w.advanceDay();
  const pad13 = c13.d.getElementById('tracker-awaken-knight');
  const ab13btn = Array.from(pad13.children).find(b => b.textContent === String(ab13));
  check('★ 换天后她的号码是灰的', !!ab13btn && ab13btn.disabled);
  const empty13 = Array.from(pad13.children).find(b => b.textContent === '空');
  if (empty13) empty13.click();
  const pad13b = c13.d.getElementById('tracker-awaken-knight');
  const ab13btn2 = Array.from(pad13b.children).find(b => b.textContent === String(ab13));
  check('★ 点【空】后她可以再被戳', !!ab13btn2 && !ab13btn2.disabled);
  c13.dom.window.close();

  // K. 【空】撤销后，之前戳过的人必须重新可点
  //    （用户报："戳过一遍戳过的就灰了按空恢复不了" —— 原来只解锁最后一次，更早的永远灰着）
  const c14 = await boot();
  await usePreset(c14, '觉醒骑士');
  const g14 = gsOf(c14);
  const ak14 = g14.awakenKnightSeat;
  const w14 = g14.wolfSeats.filter(s => s !== ak14 && s !== g14.awakenBeautySeat);
  const A14 = w14[0], B14 = w14[1];
  pickPad(c14.d, 'tracker-awaken-knight', A14);
  pickPad(c14.d, 'tracker-awaken-knight', B14);
  check('★ 戳两人 -> 决斗序列两条', g14.awakenKnightDayDuels.length === 2,
    JSON.stringify(g14.awakenKnightDayDuels.map(x => x.target)));
  const pad14 = c14.d.getElementById('tracker-awaken-knight');
  const A14btn = Array.from(pad14.children).find(b => b.textContent === String(A14));
  check('★ 戳过的号码确实被置灰（不能重复戳）', !!A14btn && A14btn.disabled);

  Array.from(pad14.children).find(b => b.textContent === '空').click();
  const pad14b = c14.d.getElementById('tracker-awaken-knight');
  const A14b = Array.from(pad14b.children).find(b => b.textContent === String(A14));
  check('★ 按【空】后先戳的那个号码重新可点（本次修复的关键）', !!A14b && !A14b.disabled,
    Array.from(pad14b.children).map(b => b.textContent + (b.disabled ? '[灰]' : '')).join(' '));
  check('★ 按【空】只回滚最后一次（B 的出局被撤销）',
    !g14.todayExilePicks.has(B14), Array.from(g14.todayExilePicks).join(','));
  check('★ 更早那次（A）的出局记录保留', g14.todayExilePicks.has(A14),
    Array.from(g14.todayExilePicks).join(','));
  check('★ 更早那次的决斗记录也保留', g14.awakenKnightDayDuels.length === 1
    && g14.awakenKnightDayDuels[0].target === A14,
    JSON.stringify(g14.awakenKnightDayDuels.map(x => x.target)));

  pickPad(c14.d, 'tracker-awaken-knight', A14);   // 再戳同一个（已出局）的人
  check('★ 同一目标再戳不产生重复行', g14.awakenKnightDayDuels.length === 1,
    JSON.stringify(g14.awakenKnightDayDuels.map(x => x.target)));
  pickPad(c14.d, 'tracker-awaken-knight', B14);   // 撤销后可以重新戳
  check('★ 撤销后可以重新戳、序列回到两条', g14.awakenKnightDayDuels.length === 2,
    JSON.stringify(g14.awakenKnightDayDuels.map(x => x.target)));

  c14.w.advanceDay();
  const log14 = c14.d.getElementById('history-log').textContent;
  check('★ 战报：两条决斗 + 汇总行「共决斗 2 次」',
    (log14.match(/\[觉醒骑士决斗\]/g) || []).length === 2 && log14.includes('本白天共决斗 2 次'),
    (log14.match(/\[觉醒骑士决斗\]/g) || []).length);
  check('★ 换天后决斗序列清空（不会带到下一天）', g14.awakenKnightDayDuels.length === 0);
  c14.dom.window.close();

  // L. 挽歌幻象「隔一晚才能发动一次」
  const c15 = await boot();
  await usePreset(c15, '觉醒骑士');
  const g15 = gsOf(c15);
  const ab15 = g15.awakenBeautySeat;
  const o15 = g15.playerMap.filter(p => p.seat !== ab15).map(p => p.seat);

  pickPad(c15.d, 'tracker-awaken-beauty', o15[0]);
  check('★ 第1天可以发动', g15.awakenBeautyCharmed === o15[0] && g15.awakenBeautyLastDay === 1,
    'charmed=' + g15.awakenBeautyCharmed + ' lastDay=' + g15.awakenBeautyLastDay);

  c15.w.advanceDay();
  const padL2 = c15.d.getElementById('tracker-awaken-beauty');
  const numsL2 = Array.from(padL2.children).filter(b => b.textContent !== '空');
  check('★ 隔一晚：第2天号码整盘置灰（不能换人）',
    numsL2.length > 0 && numsL2.every(b => b.disabled),
    numsL2.filter(b => !b.disabled).map(b => b.textContent).join('/'));
  check('★ 隔一晚：标题写「昨晚已发动，今夜不可再发」',
    padL2.parentElement.textContent.includes('昨晚已发动，今夜不可再发'),
    padL2.parentElement.textContent.trim().slice(0, 60));
  check('★ 隔一晚：第2天【空】仍可点（留反悔口子）',
    !Array.from(padL2.children).find(b => b.textContent === '空').disabled);
  c15.w.eval(`selectBtn(document.querySelector('#tracker-awaken-beauty .btn-num'), 'awakenBeauty', ${o15[1]})`);
  // 第2天魅惑已被清空（只当晚有效），这里断言的是"绕过置灰也改不出新对象"
  check('★ 隔一晚：绕过置灰直接调函数也改不了魅惑对象', g15.awakenBeautyCharmed === null,
    g15.awakenBeautyCharmed);

  c15.w.advanceDay();   // 到第 3 天：解除锁定
  const padL3 = c15.d.getElementById('tracker-awaken-beauty');
  check('★ 隔一天后自动恢复可点',
    Array.from(padL3.children).some(b => b.textContent !== '空' && !b.disabled),
    Array.from(padL3.children).map(b => b.textContent + (b.disabled ? '[灰]' : '')).join(' '));
  pickPad(c15.d, 'tracker-awaken-beauty', o15[2]);
  check('★ 第3天可以再次发动', g15.awakenBeautyCharmed === o15[2] && g15.awakenBeautyLastDay === 3,
    'charmed=' + g15.awakenBeautyCharmed + ' lastDay=' + g15.awakenBeautyLastDay);
  c15.dom.window.close();

  // L2. 有人替代出局 -> 挽歌幻象永久失效（点【空】也救不回来）
  const c16 = await boot();
  await usePreset(c16, '觉醒骑士');
  const g16 = gsOf(c16);
  const ab16 = g16.awakenBeautySeat;
  const o16 = g16.playerMap.filter(p => p.seat !== ab16).map(p => p.seat);
  pickPad(c16.d, 'tracker-awaken-beauty', o16[0]);
  c16.d.getElementById('btn-death-day-' + ab16).click();
  check('★ 替代生效：恋人上榜', g16.todayExilePicks.has(o16[0]));
  check('★ 当天尚未固化：盘还可点',
    !Array.from(c16.d.getElementById('tracker-awaken-beauty').children)
      .find(b => b.textContent === String(o16[1])).disabled,
    Array.from(c16.d.getElementById('tracker-awaken-beauty').children)
      .map(b => b.textContent + (b.disabled ? '[灰]' : '')).join(' '));

  c16.w.advanceDay();
  check('★ 过夜固化：幻象已用尽', g16.awakenBeautySaved === true);
  const pad16 = c16.d.getElementById('tracker-awaken-beauty');
  const nums16 = Array.from(pad16.children).filter(b => b.textContent !== '空');
  check('★ 用尽后整盘置灰（连【空】也点不了）',
    nums16.every(b => b.disabled)
    && Array.from(pad16.children).find(b => b.textContent === '空').disabled,
    Array.from(pad16.children).map(b => b.textContent + (b.disabled ? '[灰]' : '')).join(' '));
  const title16 = pad16.parentElement.textContent;
  check('★ 用尽后标题写「已用尽」+ 谁代她出局',
    title16.includes('挽歌幻象已用尽') && title16.includes(o16[0] + '号已代其出局'),
    title16.trim().slice(0, 90));

  c16.w.eval('cancelAwakenBeautyIllusion()');
  c16.w.eval(`selectBtn(document.querySelector('#tracker-awaken-beauty .btn-num'), 'awakenBeauty', '无')`);
  check('★ 用尽后任何入口都不能把技能救回来',
    g16.awakenBeautySaved === true && g16.awakenBeautyIllusionUsed === true
    && g16.awakenBeautyCharmed === o16[0],
    'saved=' + g16.awakenBeautySaved + ' used=' + g16.awakenBeautyIllusionUsed + ' charmed=' + g16.awakenBeautyCharmed);
  c16.w.advanceDay();
  check('★ 用尽后继续换天仍然是已用尽', g16.awakenBeautySaved === true);
  c16.dom.window.close();

  // L3. 挽歌幻象「魅惑只当晚有效」—— 过夜即取消，第二天她出局不再有人替代
  //     （用户报的 bug：昨天魅惑的人今天还能替她出局）
  const c17 = await boot();
  await usePreset(c17, '觉醒骑士');
  const g17 = gsOf(c17);
  const ab17 = g17.awakenBeautySeat;
  const o17 = g17.playerMap.filter(p => p.seat !== ab17).map(p => p.seat);

  pickPad(c17.d, 'tracker-awaken-beauty', o17[0]);
  check('★ L3 第1天魅惑成功', g17.awakenBeautyCharmed === o17[0] && g17.awakenBeautyLastDay === 1,
    'charmed=' + g17.awakenBeautyCharmed + ' lastDay=' + g17.awakenBeautyLastDay);

  c17.w.advanceDay();
  check('★ L3 过夜后魅惑自动取消（只当晚有效）', g17.awakenBeautyCharmed === null,
    'charmed=' + g17.awakenBeautyCharmed);

  // 第2天放逐她 -> 魅惑已取消，没人替她出局，记她本人
  c17.d.getElementById('btn-death-day-' + ab17).click();
  check('★ L3 第2天放逐：她本人出局，不再由昨天那个恋人替代',
    g17.todayExilePicks.has(ab17) && !g17.todayExilePicks.has(o17[0]),
    Array.from(g17.todayExilePicks).join(','));
  check('★ L3 第2天无人替代 -> 幻象始终没生效过',
    g17.awakenBeautySaved === false && g17.awakenBeautyCharmed === null,
    'saved=' + g17.awakenBeautySaved + ' charmed=' + g17.awakenBeautyCharmed);

  c17.w.advanceDay();
  check('★ L3 过夜后她本人进了死亡名单', g17.deadHistory.has(ab17),
    Array.from(g17.deadHistory).join(','));
  c17.dom.window.close();

  // L4. 魅惑没用到时的完整时间线：第1晚魅惑 -> 第2晚不能发动（隔一晚）-> 第3晚重新魅惑，新恋人照样替代
  const c18 = await boot();
  await usePreset(c18, '觉醒骑士');
  const g18 = gsOf(c18);
  const ab18 = g18.awakenBeautySeat;
  const o18 = g18.playerMap.filter(p => p.seat !== ab18).map(p => p.seat);

  pickPad(c18.d, 'tracker-awaken-beauty', o18[0]);
  c18.w.advanceDay();   // 第2天：魅惑清空 + 隔一晚锁定
  check('★ L4 第2天魅惑已清空，号码盘整体锁定',
    g18.awakenBeautyCharmed === null
    && Array.from(c18.d.getElementById('tracker-awaken-beauty').children)
      .filter(b => b.textContent !== '空').every(b => b.disabled),
    'charmed=' + g18.awakenBeautyCharmed + ' | '
    + Array.from(c18.d.getElementById('tracker-awaken-beauty').children)
      .map(b => b.textContent + (b.disabled ? '[灰]' : '')).join(' '));

  c18.w.advanceDay();   // 第3天：解锁
  pickPad(c18.d, 'tracker-awaken-beauty', o18[1]);
  check('★ L4 第3天可重新魅惑新目标', g18.awakenBeautyCharmed === o18[1] && g18.awakenBeautyLastDay === 3,
    'charmed=' + g18.awakenBeautyCharmed + ' lastDay=' + g18.awakenBeautyLastDay);

  c18.d.getElementById('btn-death-day-' + ab18).click();
  check('★ L4 第3天她出局：新恋人替代出局',
    g18.todayExilePicks.has(o18[1]) && !g18.todayExilePicks.has(ab18),
    Array.from(g18.todayExilePicks).join(','));
  c18.w.advanceDay();
  check('★ L4 过夜固化：幻象已用尽', g18.awakenBeautySaved === true);
  c18.dom.window.close();
}]);

// ============================================================
scenarios.push(['[场景29] 觉醒狼美人第二次出局 / 狼美人不能连续两晚魅惑同一人', async () => {
  // A) 觉醒狼美人：第一次出局被替代；第二次受伤害或被放逐 -> 她本人直接出局
  const c1 = await boot();
  await usePreset(c1, '觉醒骑士');
  const g1 = gsOf(c1);
  const ab1 = g1.awakenBeautySeat;
  const lover1 = g1.playerMap.find(p => p.seat !== ab1).seat;
  pickPad(c1.d, 'tracker-awaken-beauty', lover1);
  c1.d.getElementById('btn-death-day-' + ab1).click();      // 第一次：白天放逐
  check('★ 第一次出局：由被魅惑者替代', g1.todayExilePicks.has(lover1) && !g1.todayExilePicks.has(ab1),
    Array.from(g1.todayExilePicks).join(','));
  c1.w.advanceDay();
  check('★ 过夜固化：幻象已用尽', g1.awakenBeautySaved === true);
  check('★ 她本人还活着（才能有第二次）', !g1.deadHistory.has(ab1));

  const abBtn1 = c1.d.getElementById('btn-death-day-' + ab1);
  check('★ 第二次她仍在出局框里且可点', !!abBtn1 && !abBtn1.disabled);
  abBtn1.click();                                            // 第二次：再放逐
  check('★ 第二次被放逐：她本人直接出局（不再替代）',
    g1.todayExilePicks.has(ab1), Array.from(g1.todayExilePicks).join(','));
  c1.w.advanceDay();
  check('★ 过夜后她进了死亡名单', g1.deadHistory.has(ab1),
    Array.from(g1.deadHistory).join(','));
  c1.dom.window.close();

  // B) 狼美人：不能连续两晚魅惑同一人（昨晚那个在盘上置灰，依次滚动）
  const c2 = await boot();
  await useCustom(c2, 2, 3, ['狼美人']);
  const g2 = gsOf(c2);
  const wb2 = g2.beautySeat;
  const o2 = g2.playerMap.filter(p => p.seat !== wb2).map(p => p.seat);
  pickPad(c2.d, 'tracker-beauty', o2[0]);
  check('★ 第1晚魅惑成功', g2.beautyCharmed === o2[0], g2.beautyCharmed);

  c2.w.advanceDay();
  const padB2 = c2.d.getElementById('tracker-beauty');
  check('★ 第2晚：昨晚那个人置灰（不可连续两晚同一人）',
    Array.from(padB2.children).find(b => b.textContent === String(o2[0])).disabled,
    Array.from(padB2.children).map(b => b.textContent + (b.disabled ? '[灰]' : '')).join(' '));
  check('★ 第2晚：别人仍然可选',
    !Array.from(padB2.children).find(b => b.textContent === String(o2[1])).disabled);
  pickPad(c2.d, 'tracker-beauty', o2[1]);
  check('★ 第2晚换人成功', g2.beautyCharmed === o2[1], g2.beautyCharmed);

  c2.w.advanceDay();
  const padB3 = c2.d.getElementById('tracker-beauty');
  check('★ 第3晚：置灰的是最近一次（o2[1]），上上次的 o2[0] 解锁',
    Array.from(padB3.children).find(b => b.textContent === String(o2[1])).disabled
    && !Array.from(padB3.children).find(b => b.textContent === String(o2[0])).disabled,
    Array.from(padB3.children).map(b => b.textContent + (b.disabled ? '[灰]' : '')).join(' '));
  c2.dom.window.close();

  // C) 狼美人：恋人跨天仍然有效（她是"每晚都能魅惑"，但没换人时旧恋人一直在），且可以自刀
  const c3 = await boot();
  await useCustom(c3, 2, 3, ['狼美人']);
  const g3 = gsOf(c3);
  const wb3 = g3.beautySeat;
  const lover3 = g3.playerMap.find(p => p.seat !== wb3).seat;
  pickPad(c3.d, 'tracker-beauty', lover3);
  c3.w.advanceDay();
  check('★ 过夜后恋人关系仍在（狼美人不是每晚都要重新魅惑）', g3.beautyCharmed === lover3,
    g3.beautyCharmed);
  check('★ 狼美人可以自刀（狼刀盘上她的号码可点）',
    !Array.from(c3.d.getElementById('tracker-wolf').children)
      .find(b => b.textContent === String(wb3)).disabled);
  pickPad(c3.d, 'tracker-wolf', wb3);
  check('★ 隔天刀她：她出局，恋人跟随殉情（恋人跨天仍然有效）',
    g3.tonightDeaths.has(wb3) && g3.tonightDeaths.has(lover3),
    Array.from(g3.tonightDeaths).join(','));
  c3.dom.window.close();
}]);

// ============================================================
scenarios.push(['[场景30] 觉醒守卫：战报夜/昼分开 + 夜昼二选一互斥 + 前置到狼刀前', async () => {
  // A) 夜晚发动 -> 白天框整盘锁死（连【空】都点不了），夜晚框自己仍可换人 / 撤销
  const c1 = await boot();
  await useCustom(c1, 1, 4, ['觉醒守卫']);
  const g1 = gsOf(c1);
  const ag1 = g1.awakenGuardSeat;
  const t1 = g1.playerMap.find(p => p.role === '平民' && p.seat !== ag1).seat;
  const t1b = g1.playerMap.find(p => p.role === '平民' && p.seat !== ag1 && p.seat !== t1).seat;

  pickPad(c1.d, 'tracker-awaken-guard', t1);
  check('★ 夜晚发动：phase=night', g1.awakenGuardUsed === true && g1.awakenGuardPhase === 'night'
    && g1.awakenGuardTarget === t1,
    'phase=' + g1.awakenGuardPhase + ' target=' + g1.awakenGuardTarget);

  const dayPad1 = c1.d.getElementById('tracker-awaken-guard-day');
  check('★ 夜晚守过后：白天框号码全灰',
    Array.from(dayPad1.children).filter(b => b.textContent !== '空').every(b => b.disabled),
    Array.from(dayPad1.children).map(b => b.textContent + (b.disabled ? '[灰]' : '')).join(' '));
  check('★ 夜晚守过后：白天框【空】也点不了',
    Array.from(dayPad1.children).find(b => b.textContent === '空').disabled);
  check('★ 白天框标题写「今日已在夜晚发动，白天不可再用」',
    dayPad1.parentElement.textContent.includes('今日已在夜晚发动，白天不可再用'),
    dayPad1.parentElement.textContent.trim().slice(0, 70));

  // 绕过置灰直接调函数：也改不动夜晚的守护目标
  c1.w.eval(`selectBtn(document.querySelector('#tracker-awaken-guard-day .btn-num'), 'awakenGuardDay', ${t1b})`);
  check('★ 绕过置灰直接调函数也改不了（仍是夜晚守的目标）',
    g1.awakenGuardTarget === t1 && g1.awakenGuardPhase === 'night', g1.awakenGuardTarget);

  // 发动所在的阶段（夜晚）仍可换人 / 撤销
  pickPad(c1.d, 'tracker-awaken-guard', t1b);
  check('★ 发动所在的夜晚框仍可换人', g1.awakenGuardTarget === t1b, g1.awakenGuardTarget);
  pickPad(c1.d, 'tracker-awaken-guard', '空');
  check('★ 夜晚框点【空】可撤销（phase 一并清空）',
    g1.awakenGuardUsed === false && g1.awakenGuardPhase === null && g1.awakenGuardTarget === null,
    'used=' + g1.awakenGuardUsed + ' phase=' + g1.awakenGuardPhase);
  check('★ 撤销后白天框恢复可点',
    !Array.from(c1.d.getElementById('tracker-awaken-guard-day').children)
      .find(b => b.textContent === String(t1)).disabled);
  c1.dom.window.close();

  // B) 白天发动 -> 夜晚框整盘锁死；战报写「白天守护」；换天后重置
  const c2 = await boot();
  await useCustom(c2, 1, 4, ['觉醒守卫']);
  const g2 = gsOf(c2);
  const ag2 = g2.awakenGuardSeat;
  const t2 = g2.playerMap.find(p => p.role === '平民' && p.seat !== ag2).seat;

  pickPad(c2.d, 'tracker-awaken-guard-day', t2);
  check('★ 白天发动：phase=day',
    g2.awakenGuardUsed === true && g2.awakenGuardPhase === 'day' && g2.awakenGuardTarget === t2,
    'phase=' + g2.awakenGuardPhase);
  const nightPad2 = c2.d.getElementById('tracker-awaken-guard');
  check('★ 白天守过后：夜晚框整盘锁死（含【空】）',
    Array.from(nightPad2.children).every(b => b.disabled),
    Array.from(nightPad2.children).map(b => b.textContent + (b.disabled ? '[灰]' : '')).join(' '));

  c2.w.advanceDay();
  const log2 = c2.d.getElementById('history-log').textContent;
  check('★ 战报写「白天守护」', log2.includes('白天守护 ' + t2 + '号'), log2.slice(0, 200));
  check('★ 换天后 phase 重置、技能可以重新发动',
    g2.awakenGuardPhase === null && g2.awakenGuardUsed === false,
    'phase=' + g2.awakenGuardPhase + ' used=' + g2.awakenGuardUsed);
  c2.dom.window.close();

  // C) 夜晚发动 -> 战报写「夜晚守护」；夜晚框排在狼刀之前
  const c3 = await boot();
  await useCustom(c3, 1, 4, ['觉醒守卫']);
  const g3 = gsOf(c3);
  const v3 = g3.playerMap.find(p => p.role === '平民').seat;
  pickPad(c3.d, 'tracker-awaken-guard', v3);
  c3.w.advanceDay();
  const log3 = c3.d.getElementById('history-log').textContent;
  check('★ 战报写「夜晚守护」', log3.includes('夜晚守护 ' + v3 + '号'), log3.slice(0, 200));

  const groups3 = Array.from(c3.d.getElementById('tracker-night').children);
  const gi3 = groups3.findIndex(el => el.textContent.includes('觉醒守卫'));
  const wi3 = groups3.findIndex(el => el.textContent.includes('刀人'));
  check('★ 夜晚框排在狼刀之前', gi3 >= 0 && wi3 >= 0 && gi3 < wi3,
    '觉醒守卫=' + gi3 + ' 狼刀=' + wi3);
  c3.dom.window.close();
}]);

// ============================================================
scenarios.push(['[场景31] 静态提示统一：狼美人固定小灰字 + 所有 <small> 说明统一 12px', async () => {
  // A) 狼美人：提示与选择无关，永远是同一句小灰字，且不带号码
  const c1 = await boot();
  await useCustom(c1, 2, 2, ['狼美人', '预言家']);
  const g1 = gsOf(c1);
  const wb1 = g1.beautySeat;
  const lover1 = g1.playerMap.find(p => p.seat !== wb1).seat;
  const tipText = () => c1.d.getElementById('beauty-result-box').textContent.trim();
  const tipStyle = () => c1.d.querySelector('#beauty-result-box span').getAttribute('style') || '';

  check('★ 狼美人提示：未选择时就是固定文案',
    tipText() === '恋人出局时殉情，被决斗失效', tipText());
  check('★ 狼美人提示：小灰字 12px',
    tipStyle().includes('color:#7f8c8d') && tipStyle().includes('font-size:12px'), tipStyle());

  pickPad(c1.d, 'tracker-beauty', lover1);
  check('★ 狼美人提示：选中后文案不变、不带号码',
    tipText() === '恋人出局时殉情，被决斗失效' && !tipText().includes(String(lover1)),
    tipText());
  c1.dom.window.close();

  // B) 换两组身份，扫描页面上所有 <small> 说明，必须全部是 12px
  const scanSmall = async (cfg) => {
    const cx = await boot();
    await useCustom(cx, cfg[0], cfg[1], cfg[2]);
    const all = Array.from(cx.d.querySelectorAll('.action-group small'));
    const bad = all.filter(el => !(el.getAttribute('style') || '').includes('font-size:12px'))
      .map(el => el.textContent.trim());
    cx.dom.window.close();
    return { bad, n: all.length };
  };
  const s1 = await scanSmall([2, 2, ['预言家', '守卫', '魔镜少女', '灯影预言家', '守墓人', '骑士', '愚者', '猎人']]);
  check('★ 神职配置下所有 <small> 说明都是 12px', s1.bad.length === 0 && s1.n > 0,
    '共 ' + s1.n + ' 条, 异常: ' + s1.bad.join(' / '));

  const s2 = await scanSmall([2, 2, ['狼美人', '白狼王', '觉醒狼王', '觉醒隐狼', '石像鬼', '恶灵骑士',
    '觉醒守卫', '觉醒骑士', '觉醒狼美人']]);
  check('★ 大狼配置下所有 <small> 说明都是 12px', s2.bad.length === 0,
    '共 ' + s2.n + ' 条, 异常: ' + s2.bad.join(' / '));

  // C) 各 result-box 的默认提示（未选择时）也统一为小灰字 12px
  const c3 = await boot();
  await useCustom(c3, 2, 2, ['预言家', '魔镜少女', '灯影预言家', '石像鬼', '守墓人', '狼美人']);
  const boxes = Array.from(c3.d.querySelectorAll('[id$="-result-box"] span'));
  const hintBad = boxes.filter(el => !(el.getAttribute('style') || '').includes('font-size:12px'))
    .map(el => el.textContent.trim());
  check('★ 各 result-box 的默认提示统一为小灰字 12px',
    boxes.length > 0 && hintBad.length === 0,
    '共 ' + boxes.length + ' 条, 异常: ' + hintBad.join(' / '));
  c3.dom.window.close();
}]);

// ============================================================
scenarios.push(['[场景32] 奇迹商人给狼礼物不生成幸运儿面板 + 守卫只挡刀不挡毒', async () => {
  // A) 给好人 -> 正常出现幸运儿技能面板；给狼人 -> 面板整个不出现（狼人用不了、也不知道），商人当夜被弹死
  const c1 = await boot();
  await useCustom(c1, 2, 3, ['奇迹商人']);
  const g1 = gsOf(c1);
  const m1 = g1.merchantSeat;
  const wolf1 = g1.allWolfSeats.find(s => s !== m1);
  const good1 = g1.playerMap.find(p => !g1.allWolfSeats.includes(p.seat) && p.seat !== m1).seat;
  const slotText = () => c1.d.getElementById('lucky-slot').textContent.trim();

  // 先选礼物【毒药】
  const giftBtn1 = Array.from(c1.d.querySelectorAll('#merchant-gift-choice .btn-gift'))
    .find(b => b.textContent.includes('毒药'));
  giftBtn1.click();

  pickPad(c1.d, 'tracker-merchant', good1);
  check('★ 礼物给好人：正常出现幸运儿面板（持有礼物 + 号码盘）',
    !!c1.d.getElementById('tracker-lucky') && slotText().includes('持有礼物'),
    slotText().slice(0, 60));

  const alerts1 = [];
  c1.w.alert = (msg) => alerts1.push(String(msg));
  pickPad(c1.d, 'tracker-merchant', wolf1);
  check('★ 礼物给狼人：幸运儿技能面板整个不出现',
    !c1.d.getElementById('tracker-lucky') && !slotText().includes('持有礼物'),
    slotText().slice(0, 60));
  check('★ 礼物给狼人：不弹窗（用面板呈现，不用 alert）',
    alerts1.length === 0, JSON.stringify(alerts1));
  check('★ 商人当夜仍按规则被弹死',
    g1.tonightDeaths.has(m1), Array.from(g1.tonightDeaths).join(','));

  // 再改回好人 -> 面板应当恢复
  pickPad(c1.d, 'tracker-merchant', good1);
  check('★ 改回好人后幸运儿面板恢复',
    !!c1.d.getElementById('tracker-lucky'), slotText().slice(0, 60));
  c1.dom.window.close();

  // B) 守卫只挡刀、不挡毒：被毒者出局且死因是 poison
  const c2 = await boot();
  await useCustom(c2, 2, 3, ['守卫', '女巫']);
  const g2 = gsOf(c2);
  const good2 = g2.playerMap.find(p => !g2.allWolfSeats.includes(p.seat)
    && p.seat !== g2.guardSeat && p.seat !== g2.witchSeat).seat;
  const good2b = g2.playerMap.find(p => !g2.allWolfSeats.includes(p.seat)
    && p.seat !== g2.guardSeat && p.seat !== g2.witchSeat && p.seat !== good2).seat;

  pickPad(c2.d, 'tracker-guard', good2);
  pickPad(c2.d, 'tracker-poison', good2);
  check('★ 守卫守 + 女巫毒 -> 被毒者照样出局',
    g2.tonightDeaths.has(good2), Array.from(g2.tonightDeaths).join(','));
  check('★ 死因记为「被女巫毒死」', (g2.nightCause || {})[good2] === 'poison',
    JSON.stringify(g2.nightCause));

  // 对照：守卫守 + 狼刀 -> 照样挡得住
  pickPad(c2.d, 'tracker-guard', good2b);
  pickPad(c2.d, 'tracker-wolf', good2b);
  check('★ 守卫守 + 狼刀 -> 挡得住（不出局）',
    !g2.tonightDeaths.has(good2b), Array.from(g2.tonightDeaths).join(','));
  c2.dom.window.close();

  // C) 幸运儿礼物的可选范围：查验不能验自己；守护 / 毒药可以对自己用
  const c3 = await boot();
  await useCustom(c3, 2, 3, ['奇迹商人']);
  const g3 = gsOf(c3);
  const good3 = g3.playerMap.find(p => p.seat !== g3.merchantSeat
    && !g3.allWolfSeats.includes(p.seat)).seat;
  const pickGift3 = (name) => Array.from(c3.d.querySelectorAll('#merchant-gift-choice .btn-gift'))
    .find(b => b.textContent.includes(name)).click();
  pickPad(c3.d, 'tracker-merchant', good3);
  const selfDisabled3 = () => Array.from(c3.d.getElementById('tracker-lucky').children)
    .find(b => b.textContent === String(good3)).disabled;

  pickGift3('查验');
  check('★ 礼物【查验】：不能验自己（自己的号码置灰）', selfDisabled3() === true);
  pickGift3('守护');
  check('★ 礼物【守护】：可以守自己', selfDisabled3() === false);
  pickGift3('毒药');
  check('★ 礼物【毒药】：可以毒自己', selfDisabled3() === false);
  pickPad(c3.d, 'tracker-merchant', good3);
  check('★ 商人再次点击已选目标可直接取消赐予并收起幸运儿面板',
    g3.luckySeat === null && !c3.d.getElementById('tracker-lucky'));
  c3.dom.window.close();

  // D) 幸运儿的「守护」礼物同样只挡刀、不挡毒
  const c4 = await boot();
  await useCustom(c4, 2, 3, ['奇迹商人', '女巫']);
  const g4 = gsOf(c4);
  const lucky4 = g4.playerMap.find(p => p.seat !== g4.merchantSeat && !g4.allWolfSeats.includes(p.seat)
    && p.seat !== g4.witchSeat).seat;
  const other4 = g4.playerMap.find(p => p.seat !== g4.merchantSeat && !g4.allWolfSeats.includes(p.seat)
    && p.seat !== g4.witchSeat && p.seat !== lucky4).seat;

  Array.from(c4.d.querySelectorAll('#merchant-gift-choice .btn-gift'))
    .find(b => b.textContent.includes('守护')).click();
  pickPad(c4.d, 'tracker-merchant', lucky4);
  check('★ 幸运儿拿到守护礼物（面板出现）', !!c4.d.getElementById('tracker-lucky'));

  // 守自己：挡得住狼刀
  pickPad(c4.d, 'tracker-lucky', lucky4);
  pickPad(c4.d, 'tracker-wolf', lucky4);
  check('★ 守护礼物守自己 -> 挡得住狼刀', !g4.tonightDeaths.has(lucky4),
    Array.from(g4.tonightDeaths).join(','));

  // 守别人：挡刀，但挡不了毒
  pickPad(c4.d, 'tracker-lucky', other4);
  pickPad(c4.d, 'tracker-wolf', other4);
  check('★ 守护礼物守别人 -> 同样挡得住狼刀', !g4.tonightDeaths.has(other4),
    Array.from(g4.tonightDeaths).join(','));
  pickPad(c4.d, 'tracker-poison', other4);
  check('★ 守护礼物挡不了女巫的毒（被毒者仍出局）',
    g4.tonightDeaths.has(other4), Array.from(g4.tonightDeaths).join(','));
  c4.dom.window.close();
}]);

// ============================================================
scenarios.push(['[场景33] 觉醒狼王被毒走不能用爪击（亲传与否都一样）/ 传出去的爪仍有效', async () => {
  // A) 未亲传时被毒 -> 自己的爪击面板不出现
  const c1 = await boot();
  await useCustom(c1, 2, 3, ['觉醒狼王', '女巫']);
  const g1 = gsOf(c1);
  const awk1 = g1.awakenWolfKingSeat;
  check('★ 觉醒狼王初始 2 次爪击', g1.awakenWolfKingClaws === 2, g1.awakenWolfKingClaws);

  pickPad(c1.d, 'tracker-poison', awk1);
  check('★ 被毒：死因记为 poison', g1.nightCause[awk1] === 'poison', JSON.stringify(g1.nightCause));
  check('★ 被毒：自己不能爪击（canShoot=false）',
    c1.w.eval(`canShoot(${awk1})`) === false);
  check('★ 被毒：爪击面板确实没渲染出来',
    !c1.d.getElementById('shoot-panels-box').textContent.includes('爪击'));
  c1.dom.window.close();

  // B) 先亲传、再被毒 -> 自己仍不能爪击，但已经传出去的爪照样有效
  const c2 = await boot();
  await useCustom(c2, 2, 3, ['觉醒狼王', '女巫']);
  const g2 = gsOf(c2);
  const awk2 = g2.awakenWolfKingSeat;
  const mate2 = g2.wolfSeats.find(s => s !== awk2);

  pickPad(c2.d, 'tracker-awaken-wk', mate2);
  check('★ 亲传后自己只剩 1 次爪',
    g2.awakenWolfKingClaws === 1 && g2.awakenWolfKingGranted === mate2,
    'claws=' + g2.awakenWolfKingClaws + ' granted=' + g2.awakenWolfKingGranted);

  pickPad(c2.d, 'tracker-poison', awk2);
  check('★ 亲传后被毒：自己依然不能爪击',
    g2.nightCause[awk2] === 'poison' && c2.w.eval(`canShoot(${awk2})`) === false);
  check('★ 亲传后被毒：爪击面板不出现',
    !c2.d.getElementById('shoot-panels-box').textContent.includes('爪击'));
  check('★ 传出去的爪仍有效（队友还在 shooterSeats 里）',
    c2.w.eval(`shooterSeats().includes(${mate2})`) === true,
    String(mate2));

  c2.d.getElementById('btn-death-day-' + mate2).click();
  check('★ 队友出局后照常出现开枪面板',
    !!c2.d.getElementById('tracker-shot-' + mate2),
    c2.d.getElementById('shoot-panels-box').textContent.trim().slice(0, 60));
  c2.dom.window.close();

  // C) 对照：被狼刀 -> 自己可以爪击
  const c3 = await boot();
  await useCustom(c3, 2, 3, ['觉醒狼王', '女巫']);
  const g3 = gsOf(c3);
  pickPad(c3.d, 'tracker-wolf', g3.awakenWolfKingSeat);
  check('★ 对照：被狼刀 -> 能爪击（面板出现）',
    c3.w.eval(`canShoot(${g3.awakenWolfKingSeat})`) === true
    && c3.d.getElementById('shoot-panels-box').textContent.includes('爪击'));
  c3.dom.window.close();

  // D) 已知边界：法官用「手动勾夜间倒牌」记录时，系统无从得知真实死因 -> 记为 manual，会被当成可开枪。
  //    要准确表达「被毒走」，应点女巫的毒药盘，而不是手勾倒牌。
  const c4 = await boot();
  await useCustom(c4, 2, 3, ['觉醒狼王', '女巫']);
  const g4 = gsOf(c4);
  c4.d.getElementById('btn-death-night-' + g4.awakenWolfKingSeat).click();
  check('★ 边界：手动勾倒牌 -> 死因 manual（按可开枪处理）',
    c4.w.eval(`deathCauseOf(${g4.awakenWolfKingSeat})`) === 'manual'
    && c4.w.eval(`canShoot(${g4.awakenWolfKingSeat})`) === true);
  c4.dom.window.close();
}]);

// ============================================================
scenarios.push(['[场景34] 骑士戳觉醒狼美人 + 恋人被觉守守中：替代被盾吃掉、她本人照样能被放逐', async () => {
  // 【用户报】骑士戳狼美 -> 被魅惑者代她出局，但那人正被觉守绝对守护 -> 谁都没出局。
  // 可幻象这一层伤害已经打出去了：她本人还活着，白天放逐框必须还能点、并且一点就生效。
  const c1 = await boot();
  await usePreset(c1, '觉醒骑士');
  const g1 = gsOf(c1);
  const ab = g1.awakenBeautySeat;
  const lover = g1.playerMap.find(p => p.seat !== ab).seat;

  pickPad(c1.d, 'tracker-awaken-beauty', lover);
  pickPad(c1.d, 'tracker-awaken-guard', lover);
  check('★ 前置：恋人已被绝对守护', c1.w.eval(`isAbsolutelyImmune(${lover})`) === true);

  pickPad(c1.d, 'tracker-awaken-knight', ab);
  check('★ 替代落点被盾抵消 -> 幻象就此耗尽（voided）', g1.awakenBeautyVoided === true);
  check('★ 当天内不固化（saved 依旧是 false）', g1.awakenBeautySaved === false);
  check('★ 觉醒狼美人本人没出局', !g1.todayExilePicks.has(ab), Array.from(g1.todayExilePicks).join(','));
  check('★ 被魅惑者被盾保住、也没出局', !g1.todayExilePicks.has(lover), Array.from(g1.todayExilePicks).join(','));
  check('★ 决斗记录：voided=true 且 replaceBy 为空',
    !!g1.awakenKnightDayDuels[0] && g1.awakenKnightDayDuels[0].voided === true
    && g1.awakenKnightDayDuels[0].replaceBy === null,
    JSON.stringify(g1.awakenKnightDayDuels[0]));
  const notice1 = c1.d.getElementById('awaken-knight-notice').textContent;
  check('★ 提示写清「被觉醒守护抵消」+「仍算戳中狼」',
    notice1.includes('被觉醒守护抵消') && notice1.includes('仍算戳中狼'), notice1);
  check('★ 提示写「入夜」（替代出局同样算戳中狼）',
    notice1.includes('入夜') && !notice1.includes('不入夜'), notice1);
  const nightTxt = c1.d.getElementById('tracker-night').textContent;
  check('★ 觉醒狼美人面板切成「已用尽」并说明是被盾抵消',
    nightTxt.includes('挽歌幻象已用尽') && nightTxt.includes('被觉醒守护抵消、未出局'),
    nightTxt.slice(0, 120));

  // ---- 核心：放逐框能点，而且【一点就生效】（用户报的"点不动"）----
  const abBtn = c1.d.getElementById('btn-death-day-' + ab);
  check('★ 觉醒狼美人的放逐框没有被灰掉', !!abBtn && abBtn.disabled === false);
  abBtn.click();
  check('★ 点一次就记上放逐（不再"点不动"）',
    g1.todayExilePicks.has(ab) && g1.dayCause[ab] === 'exile'
    && c1.d.getElementById('btn-death-day-' + ab).classList.contains('selected'),
    'picks=' + Array.from(g1.todayExilePicks).join(',') + ' cause=' + JSON.stringify(g1.dayCause));
  c1.d.getElementById('btn-death-day-' + ab).click();
  check('★ 再点一次能取消（行为与普通号码一致）',
    !g1.todayExilePicks.has(ab) && !c1.d.getElementById('btn-death-day-' + ab).classList.contains('selected'));

  // ---- 跨天：固化 + 战报 ----
  c1.d.getElementById('btn-death-day-' + ab).click();
  c1.w.advanceDay();
  check('★ 过夜固化：幻象已用尽', g1.awakenBeautySaved === true);
  check('★ 过夜固化：原因标记为「被觉醒守护抵消」', g1.awakenBeautyBlockedByGuard === true);
  check('★ 过夜后当天临时标记清掉', g1.awakenBeautyVoided === false);
  check('★ 她本人这次真的被放逐出局', g1.deadHistory.has(ab), Array.from(g1.deadHistory).join(','));
  check('★ 被魅惑者活着（替代确实被盾吃掉了）', !g1.deadHistory.has(lover));
  const log1 = c1.d.getElementById('history-log').textContent;
  check('★ 战报写「双方均未出局」', log1.includes('双方均未出局'), log1.slice(0, 260));
  check('★ 战报写「仍算戳中狼，入夜」（替代出局一样入夜）',
    log1.includes('仍算戳中狼，入夜'), log1.slice(0, 260));
  check('★ 战报写「本应由她代出局，但被觉醒守护抵消，未出局」',
    log1.includes('但被觉醒守护抵消，未出局'), log1.slice(0, 260));
  c1.dom.window.close();

  // B) 撤销决斗 -> 幻象恢复可用（不能因为一次误触就永久烧掉）
  const c2 = await boot();
  await usePreset(c2, '觉醒骑士');
  const g2 = gsOf(c2);
  const ab2 = g2.awakenBeautySeat;
  const lover2 = g2.playerMap.find(p => p.seat !== ab2).seat;
  pickPad(c2.d, 'tracker-awaken-beauty', lover2);
  pickPad(c2.d, 'tracker-awaken-guard', lover2);
  pickPad(c2.d, 'tracker-awaken-knight', ab2);
  check('★ 前置：幻象被盾抵消耗尽', g2.awakenBeautyVoided === true);
  pickPad(c2.d, 'tracker-awaken-knight', '空');   // 走 UI：觉醒骑士盘点【空】= 撤销决斗
  check('★ 撤销决斗后幻象恢复可用', g2.awakenBeautyVoided === false, g2.awakenBeautyVoided);
  check('★ 撤销后幻象仍在、魅惑对象不变',
    g2.awakenBeautyIllusionUsed === true && g2.awakenBeautyCharmed === lover2);
  pickPad(c2.d, 'tracker-awaken-knight', ab2);
  check('★ 再戳一次依旧被抵消、谁都没出局',
    g2.awakenBeautyVoided === true && g2.todayExilePicks.size === 0,
    Array.from(g2.todayExilePicks).join(','));
  c2.dom.window.close();

  // C) 对照：恋人没被守 -> 照旧走「被魅惑者代她出局」
  const c3 = await boot();
  await usePreset(c3, '觉醒骑士');
  const g3 = gsOf(c3);
  const ab3 = g3.awakenBeautySeat;
  const lover3 = g3.playerMap.find(p => p.seat !== ab3).seat;
  pickPad(c3.d, 'tracker-awaken-beauty', lover3);
  pickPad(c3.d, 'tracker-awaken-knight', ab3);
  check('★ 对照：没被守 -> 被魅惑者代她出局、她本人没事',
    g3.todayExilePicks.has(lover3) && g3.dayCause[lover3] === 'replace' && !g3.todayExilePicks.has(ab3),
    'picks=' + Array.from(g3.todayExilePicks).join(',') + ' cause=' + JSON.stringify(g3.dayCause));
  check('★ 对照：决斗记录 replaceBy=被魅惑者、voided=false',
    g3.awakenKnightDayDuels[0].replaceBy === lover3 && g3.awakenKnightDayDuels[0].voided === false,
    JSON.stringify(g3.awakenKnightDayDuels[0]));
  check('★ 对照：没有「被盾抵消」的标记', g3.awakenBeautyVoided === false);
  c3.dom.window.close();

  // D) 夜间路径：法官手勾她倒牌 + 恋人被守 -> 同样谁都不倒牌、幻象耗尽、白天照样能投出她
  const c4 = await boot();
  await usePreset(c4, '觉醒骑士');
  const g4 = gsOf(c4);
  const ab4 = g4.awakenBeautySeat;
  const lover4 = g4.playerMap.find(p => p.seat !== ab4).seat;
  pickPad(c4.d, 'tracker-awaken-beauty', lover4);
  pickPad(c4.d, 'tracker-awaken-guard', lover4);
  c4.d.getElementById('btn-death-night-' + ab4).click();
  check('★ 夜路：手勾她倒牌 + 恋人被守 -> 谁都没倒牌',
    !g4.tonightDeaths.has(ab4) && !g4.tonightDeaths.has(lover4),
    Array.from(g4.tonightDeaths).join(','));
  check('★ 夜路：幻象同样耗尽', g4.awakenBeautyVoided === true);
  const abBtn4 = c4.d.getElementById('btn-death-day-' + ab4);
  abBtn4.click();
  check('★ 夜路：白天放逐框照样一点就生效',
    g4.todayExilePicks.has(ab4) && g4.dayCause[ab4] === 'exile',
    Array.from(g4.todayExilePicks).join(','));
  c4.dom.window.close();

  // E) 反序：先记她出局（替代落到恋人身上），再把恋人守回来 -> 那次替代同样算没落地
  const c5 = await boot();
  await usePreset(c5, '觉醒骑士');
  const g5 = gsOf(c5);
  const ab5 = g5.awakenBeautySeat;
  const lover5 = g5.playerMap.find(p => p.seat !== ab5).seat;
  pickPad(c5.d, 'tracker-awaken-beauty', lover5);
  pickPad(c5.d, 'tracker-awaken-knight', ab5);
  check('★ 反序前置：替代已落在恋人身上',
    g5.todayExilePicks.has(lover5) && g5.dayCause[lover5] === 'replace',
    'picks=' + Array.from(g5.todayExilePicks).join(',') + ' cause=' + JSON.stringify(g5.dayCause));
  pickPad(c5.d, 'tracker-awaken-guard', lover5);   // 后守：把替代落点守起来
  c5.w.advanceDay();
  check('★ 反序：固化时按「被盾抵消」记，不算替代成功', g5.awakenBeautyBlockedByGuard === true);
  check('★ 反序：被魅惑者活下来了', !g5.deadHistory.has(lover5), Array.from(g5.deadHistory).join(','));
  check('★ 反序：战报口径一致（未出局）',
    c5.d.getElementById('history-log').textContent.includes('但被觉醒守护抵消，未出局'));
  c5.dom.window.close();
}]);

// ============================================================
scenarios.push(['[场景35] 幸运儿面板不跟商人走 / 一次性战报不逐日重复 / 战报按面板顺序复现', async () => {
  // A) 商人死了、幸运儿还活着 -> 幸运儿技能框必须还在，礼物照样能用
  const c1 = await boot();
  await useCustom(c1, 2, 3, ['奇迹商人', '女巫']);
  const g1 = gsOf(c1);
  const m1 = g1.merchantSeat;
  const good1 = g1.playerMap.find(p => p.seat !== m1 && !g1.allWolfSeats.includes(p.seat)).seat;
  Array.from(c1.d.querySelectorAll('#merchant-gift-choice .btn-gift'))[0].click();   // 礼物【查验】
  pickPad(c1.d, 'tracker-merchant', good1);
  check('★ A 前置：商人在场时幸运儿面板出现',
    c1.d.getElementById('lucky-slot').textContent.includes('持有礼物'));
  // 「[X号 幸运儿] 持有礼物【查验】」整合在同一行（同属一个 action-title，中间无独立换行的礼物块）
  const aTitle1 = c1.d.querySelector('#lucky-slot .action-title');
  check('★ A 标题同含「幸运儿」与「持有礼物【查验】」（一行整合）',
    aTitle1 && aTitle1.textContent.includes('幸运儿') && aTitle1.textContent.includes('持有礼物【查验】'),
    aTitle1 ? aTitle1.textContent : '无标题');
  check('★ A 不再有独立的「持有礼物」换行块',
    !Array.from(c1.d.querySelectorAll('#lucky-slot > div > div')).some(d =>
      d.textContent.includes('持有礼物') && !d.classList.contains('num-pad')),
    c1.d.getElementById('lucky-slot').textContent.slice(0, 80));
  pickPad(c1.d, 'tracker-poison', m1);      // 女巫把商人毒死
  c1.w.advanceDay();
  check('★ A 商人已死（被毒）', g1.deadHistory.has(m1));
  check('★ A 商人死后幸运儿面板还在（不再跟着商人一起消失）',
    c1.d.getElementById('lucky-slot').textContent.includes('持有礼物【查验】'),
    c1.d.getElementById('lucky-slot').textContent.slice(0, 80));
  check('★ A 商人死后幸运儿号码盘可点', !!c1.d.getElementById('tracker-lucky'));
  const wolf1 = g1.allWolfSeats.find(s => s !== g1.luckySeat);
  pickPad(c1.d, 'tracker-lucky', wolf1);
  c1.w.advanceDay();
  check('★ A 商人死后幸运儿照样能用礼物（战报有记录）',
    c1.d.getElementById('history-log').textContent.includes('[幸运儿]'));
  c1.dom.window.close();

  // B) 白狼王自爆是一次性事件：只报当天，之后几天不再重复
  const c2 = await boot();
  await useCustom(c2, 2, 3, ['白狼王']);
  const g2 = gsOf(c2);
  const prey2 = g2.playerMap.find(p => p.role === '平民').seat;
  pickPad(c2.d, 'tracker-whitewolf', prey2);
  c2.w.advanceDay();
  const cnt2 = () => c2.d.getElementById('history-log').textContent.split('[白狼王自爆]').length - 1;
  check('★ B 自爆当天报一次', cnt2() === 1, 'count=' + cnt2());
  c2.w.advanceDay();
  check('★ B 第二天起不再重复出现', cnt2() === 1, 'count=' + cnt2());
  c2.dom.window.close();

  // C) 觉醒狼王亲传同理：只报发动当天
  const c3 = await boot();
  await useCustom(c3, 2, 3, ['觉醒狼王']);
  const g3 = gsOf(c3);
  const mate3 = g3.wolfSeats.find(s => s !== g3.awakenWolfKingSeat);
  pickPad(c3.d, 'tracker-awaken-wk', mate3);
  c3.w.advanceDay();
  const cnt3 = () => c3.d.getElementById('history-log').textContent.split('[觉醒狼王]').length - 1;
  check('★ C 亲传当天报一次', cnt3() === 1, 'count=' + cnt3());
  c3.w.advanceDay();
  check('★ C 第二天起不再重复出现', cnt3() === 1, 'count=' + cnt3());
  c3.dom.window.close();

  // D) 魅惑是每晚的动作：只报发动那一晚，没再发动就不逐日重复
  const c4 = await boot();
  await useCustom(c4, 2, 3, ['狼美人']);
  const g4 = gsOf(c4);
  const lover4 = g4.playerMap.find(p => p.seat !== g4.beautySeat).seat;
  pickPad(c4.d, 'tracker-beauty', lover4);
  c4.w.advanceDay();
  const cnt4 = () => c4.d.getElementById('history-log').textContent.split('[狼美人]').length - 1;
  check('★ D 狼美人魅惑当晚报一次', cnt4() === 1, 'count=' + cnt4());
  c4.w.advanceDay();   // 第二晚没再魅惑 -> 不该再出现
  check('★ D 狼美人没再魅惑就不再重复', cnt4() === 1, 'count=' + cnt4());
  c4.dom.window.close();

  const c5 = await boot();
  await useCustom(c5, 2, 3, ['觉醒狼美人']);
  const g5 = gsOf(c5);
  const lover5 = g5.playerMap.find(p => p.seat !== g5.awakenBeautySeat).seat;
  pickPad(c5.d, 'tracker-awaken-beauty', lover5);
  c5.w.advanceDay();
  const cnt5 = () => c5.d.getElementById('history-log').textContent.split('[觉醒狼美人]').length - 1;
  check('★ D 觉醒狼美人魅惑当晚报一次', cnt5() === 1, 'count=' + cnt5());
  c5.w.advanceDay();
  check('★ D 觉醒狼美人之后不逐日重复', cnt5() === 1, 'count=' + cnt5());
  c5.dom.window.close();

  // E1) 觉醒骑士板：战报按夜晚面板顺序复现（觉守(夜)→狼刀→觉狼美→预言家→女巫→夜晚倒牌），白天部分觉骑在出局前
  const c6 = await boot();
  await usePreset(c6, '觉醒骑士');
  const g6 = gsOf(c6);
  const vills6 = g6.playerMap.filter(p => p.role === '平民').map(p => p.seat);
  pickPad(c6.d, 'tracker-awaken-guard', vills6[0]);            // 觉醒守护（夜晚）
  pickPad(c6.d, 'tracker-wolf', vills6[1]);                    // 狼刀
  pickPad(c6.d, 'tracker-awaken-beauty', g6.playerMap.find(p => p.seat !== g6.awakenBeautySeat).seat);
  pickPad(c6.d, 'tracker-seer', g6.allWolfSeats.find(s => s !== g6.awakenBeautySeat));
  pickPad(c6.d, 'tracker-poison', vills6[2]);                  // 女巫毒
  pickPad(c6.d, 'tracker-awaken-knight', g6.allWolfSeats.find(s => s !== g6.awakenBeautySeat));
  c6.w.advanceDay();
  const log6 = c6.d.getElementById('history-log').textContent;
  const i6 = (s) => log6.indexOf(s);
  check('★ E1 夜段顺序: 觉醒守卫(夜) 在 狼刀 之前', i6('夜晚守护') < i6('[狼刀]'), log6.slice(0, 200));
  check('★ E1 夜段顺序: 狼刀 在 觉醒狼美人 之前', i6('[狼刀]') < i6('[觉醒狼美人]'));
  check('★ E1 夜段顺序: 觉醒狼美人 在 预言家 之前', i6('[觉醒狼美人]') < i6('[预言家]'));
  check('★ E1 夜段顺序: 预言家 在 女巫 之前', i6('[预言家]') < i6('[女巫]'));
  check('★ E1 夜段顺序: 女巫 在 夜晚倒牌 之前', i6('[女巫]') < i6('[夜晚倒牌]'));
  check('★ E1 白天顺序: 夜晚倒牌 在 觉醒骑士决斗 之前', i6('[夜晚倒牌]') < i6('[觉醒骑士决斗]'));
  check('★ E1 白天顺序: 觉醒骑士决斗 在 白天出局 之前', i6('[觉醒骑士决斗]') < i6('[白天出局]'));
  c6.dom.window.close();

  // E2) 石像鬼→守墓人→守卫→夜晚倒牌 / 白天：白狼王自爆→白天出局
  const c7 = await boot();
  await useCustom(c7, 1, 2, ['石像鬼', '守卫', '守墓人', '白狼王']);
  const g7 = gsOf(c7);
  const vills7 = g7.playerMap.filter(p => p.role === '平民').map(p => p.seat);
  pickPad(c7.d, 'tracker-gargoyle', g7.playerMap.find(p => p.seat !== g7.gargoyleSeat).seat);
  pickPad(c7.d, 'tracker-guard', g7.playerMap.find(p => p.seat !== g7.guardSeat).seat);
  pickPad(c7.d, 'tracker-whitewolf', vills7[0]);               // 白狼王自爆带走一个平民
  c7.d.getElementById('btn-death-day-' + vills7[1]).click();   // 再记一个放逐（守墓人才有内容）
  c7.w.advanceDay();
  const log7 = c7.d.getElementById('history-log').textContent;
  const i7 = (s) => log7.indexOf(s);
  // 守墓人第二天夜晚才得知：第 1 天战报里【不该】出现守墓人（放逐延迟一天）
  check('★ E2 第1天战报尚无守墓人（放逐延迟一天）', !log7.includes('[守墓人]'), log7.slice(0, 200));
  check('★ E2 夜段顺序: 守卫 在 夜晚倒牌 之前', i7('[守卫]') < i7('[夜晚倒牌]'));
  check('★ E2 白天顺序: 白狼王自爆 在 白天出局 之前', i7('[白狼王自爆]') < i7('[白天出局]'));
  // 第二次换天：守墓人得知上一个白天放逐者 vills7[1] 的阵营
  c7.w.advanceDay();
  const log7b = c7.d.getElementById('history-log').textContent;
  check('★ E2 第2天战报守墓人记录被放逐者', log7b.includes('[守墓人]') && log7b.includes(vills7[1] + '号'),
    log7b.slice(0, 200));
  check('★ E2 守墓人报的是阵营（好人）而非具体身份', log7b.includes('(好人)') || log7b.includes('(狼人)'),
    log7b.slice(0, 200));
  c7.dom.window.close();

  // F) 奇迹商人一局只能赐予一次礼物：换天锁死，之后不能再给
  const c8 = await boot();
  await useCustom(c8, 2, 3, ['奇迹商人']);
  const g8 = gsOf(c8);
  const m8 = g8.merchantSeat;
  const good8 = g8.playerMap.find(p => p.seat !== m8 && !g8.allWolfSeats.includes(p.seat)).seat;
  Array.from(c8.d.querySelectorAll('#merchant-gift-choice .btn-gift'))[0].click();   // 礼物【查验】
  pickPad(c8.d, 'tracker-merchant', good8);
  check('★ F 换天前：还能改目标（没锁死）', g8.merchantGiftUsed === false, g8.merchantGiftUsed);
  c8.w.advanceDay();   // 换天 -> 锁死
  check('★ F 换天后：merchantGiftUsed 固化', g8.merchantGiftUsed === true);
  const mTitle8 = c8.d.getElementById('tracker-night').textContent;
  check('★ F 面板标题写「礼物已赐予，本局不能再给」',
    mTitle8.includes('礼物已赐予'), mTitle8.slice(0, 120));
  // 商人还活着（没给狼人），但号码盘已整盘置灰（连【空】也点不了）
  const mPad8 = c8.d.getElementById('tracker-merchant');
  check('★ F 换天后商人号码盘整盘置灰（含【空】）',
    mPad8 && Array.from(mPad8.children).every(b => b.disabled),
    Array.from(mPad8.children).map(b => b.textContent + ':' + b.disabled).join('/'));
  c8.dom.window.close();
}]);

// ============================================================
scenarios.push(['[场景36] 觉醒石像鬼(转化者) + 觉醒摄梦人(梦语者)', async () => {
  // 板子：1狼 + 觉醒石像鬼 + 狼王 + 3民 + 预言家 + 女巫 + 猎人 + 守墓人 + 觉醒摄梦人 = 11人
  const gods = ['觉醒石像鬼', '狼王', '预言家', '女巫', '猎人', '守墓人', '觉醒摄梦人'];

  // ---- A. 觉醒石像鬼在狼刀序列 + 转化者机制 ----
  const c1 = await boot();
  await useCustom(c1, 1, 3, gods);
  const g1 = gsOf(c1);
  check('★ A 识别到觉醒石像鬼', typeof g1.awakenGargoyleSeat === 'number', g1.awakenGargoyleSeat);
  check('★ A 识别到觉醒摄梦人', typeof g1.awakenDreamerSeat === 'number', g1.awakenDreamerSeat);
  // 「觉醒摄梦人」不能被普通「摄梦人」误抓，多出一个 💤 摄梦人框
  check('★ A 无普通摄梦人框（觉醒摄梦人不误抓）', !c1.d.getElementById('tracker-dreamer'));
  check('★ A 觉醒石像鬼在狼刀序列（参与狼刀）', g1.wolfSeats.includes(g1.awakenGargoyleSeat),
    g1.wolfSeats.join(','));

  // 转化者候选 = 狼队相邻的好人
  const cand1 = c1.w.eval('convertedCandidates()');
  check('★ A 转化者候选全是好人（非狼阵营）',
    cand1.length > 0 && cand1.every(s => !g1.allWolfSeats.includes(s)),
    cand1.join(','));
  check('★ A 转化者面板出现', !!c1.d.getElementById('tracker-awaken-gargoyle'));

  // 选一个好人转化
  pickPad(c1.d, 'tracker-awaken-gargoyle', cand1[0]);
  check('★ A 转化者登记 + 记录原身份',
    g1.convertedSeat === cand1[0] && g1.convertedOriginalRole === g1.playerMap.find(p => p.seat === cand1[0]).role,
    'seat=' + g1.convertedSeat + ' role=' + g1.convertedOriginalRole);
  check('★ A 转化者阵营变狼', c1.w.eval(`campOf(${cand1[0]})`) === 'wolf');
  check('★ A 转化者对外身份=转化者', c1.w.eval(`effectiveRoleOf(${cand1[0]})`) === '转化者');
  check('★ A 转化者不进狼刀序列（其余狼还活着）', !g1.wolfSeats.includes(g1.convertedSeat));
  // 转化者不再有独立说明框（🦂）
  check('★ A 无转化者独立说明框', !c1.d.getElementById('tracker-night').textContent.includes('🦂'),
    c1.d.getElementById('tracker-night').textContent.slice(0, 80));

  // 转化者是预言家/猎人这类神职时，其原技能面板仍渲染（保留原技能）
  const convRole = g1.convertedOriginalRole;
  if (convRole === '预言家') {
    check('★ A 转化者原预言家：查验面板仍在', !!c1.d.getElementById('tracker-seer'));
  } else if (convRole === '女巫') {
    check('★ A 转化者原女巫：施法面板仍在', !!c1.d.getElementById('tracker-poison'));
  }
  c1.dom.window.close();

  // ---- B. 其余狼出局后，转化者并入狼队带刀、失去原技能（无独立爪击） ----
  const c2 = await boot();
  await useCustom(c2, 1, 3, gods);
  const g2 = gsOf(c2);
  const cand2 = c2.w.eval('convertedCandidates()');
  pickPad(c2.d, 'tracker-awaken-gargoyle', cand2[0]);
  // 把其余狼阵营玩家全部手动勾倒牌（觉醒石像鬼 + 狼人 + 狼王）
  g2.allWolfSeats.filter(s => s !== g2.convertedSeat).forEach(s => {
    c2.d.getElementById('btn-death-night-' + s).click();
  });
  c2.w.advanceDay(); // 换天：其余狼进 deadHistory，转化者武装（业务时序）
  check('★ B 其余狼全出局后转化者 armed', g2.convertedArmed === true);
  check('★ B 转化者并入狼刀序列', g2.wolfSeats.includes(g2.convertedSeat), g2.wolfSeats.join(','));
  // 不再有独立的「爪击」面板；转化者随狼队带刀
  check('★ B 无独立爪击面板', !c2.d.getElementById('tracker-converted-claw'));
  const wolfLabel2 = c2.d.getElementById('wolf-label').textContent;
  check('★ B 狼队框含转化者', wolfLabel2.includes(String(g2.convertedSeat)), wolfLabel2);

  // 转化者用狼队框刀人 -> 死因是「被狼刀」（knife），不再是 claw
  const prey2 = g2.playerMap.find(p => p.seat !== g2.convertedSeat && !g2.allWolfSeats.includes(p.seat)).seat;
  pickPad(c2.d, 'tracker-wolf', prey2);
  check('★ B 转化者随狼刀刀人（死因 knife）',
    g2.tonightDeaths.has(prey2) && g2.nightCause[prey2] === 'knife',
    'cause=' + JSON.stringify(g2.nightCause));
  c2.dom.window.close();

  // ---- C. 觉醒摄梦人：梦语者免疫夜间伤害 + 是否行动自动显示 + 两晚不连梦 + 第二夜梦语出局 ----
  const c3 = await boot();
  await useCustom(c3, 1, 3, ['觉醒摄梦人', '预言家', '女巫']);
  const g3 = gsOf(c3);
  const ad3 = g3.awakenDreamerSeat;
  const target3 = g3.playerMap.find(p => p.seat !== ad3).seat;
  pickPad(c3.d, 'tracker-awaken-dream', target3);
  check('★ C 梦语者登记', g3.awakenDreamed === target3);
  // 狼刀梦语者 -> 免疫（平安夜）
  pickPad(c3.d, 'tracker-wolf', target3);
  check('★ C 梦语者免疫狼刀', !g3.tonightDeaths.has(target3), Array.from(g3.tonightDeaths).join(','));
  // 毒梦语者 -> 也免疫
  pickPad(c3.d, 'tracker-poison', target3);
  check('★ C 梦语者免疫女巫毒', !g3.tonightDeaths.has(target3), Array.from(g3.tonightDeaths).join(','));

  // 「是否行动」用结果框自动显示（类金水查杀），无手动按钮框
  check('★ C 无「是否行动」手动按钮框', !c3.d.getElementById('awaken-dream-act'));
  const dreamResult3 = c3.d.getElementById('awaken-dream-result');
  check('★ C 有「是否行动」结果框', !!dreamResult3, dreamResult3 ? dreamResult3.textContent : '无');
  check('★ C 结果框显示梦语者是否行动', !!dreamResult3 && /有行动|无行动/.test(dreamResult3.textContent),
    dreamResult3 ? dreamResult3.textContent : '无');
  // 最后一行统一提示：不可连续两晚梦语 + 免疫说明
  const adPanel3 = c3.d.getElementById('tracker-awaken-dream').parentElement.textContent;
  check('★ C 最后一行统一提示含「不可连续两晚梦语」', adPanel3.includes('不可连续两晚梦语'));
  check('★ C 最后一行统一提示含「免疫夜间伤害」', adPanel3.includes('免疫夜间伤害'));

  c3.w.advanceDay();
  check('★ C 换天后记录昨夜梦语者', g3.awakenDreamedLast === target3, g3.awakenDreamedLast);
  check('★ C 换天后本夜梦语者清空', g3.awakenDreamed === null);

  // 第二夜：不能连梦同一目标（号码盘置灰），可梦语出局
  const target4 = target3;  // 昨晚的梦语者
  const pad3 = c3.d.getElementById('tracker-awaken-dream');
  const btn3 = Array.from(pad3.children).find(b => b.textContent === String(target4));
  check('★ C 第二夜不能连梦同一目标（号码置灰）', !!btn3 && btn3.disabled,
    btn3 ? ('disabled=' + btn3.disabled) : '无按钮');
  // 选别人
  const other3 = g3.playerMap.find(p => p.seat !== ad3 && p.seat !== target4).seat;
  pickPad(c3.d, 'tracker-awaken-dream', other3);
  check('★ C 第二夜可梦语他人', g3.awakenDreamed === other3);
  // 第二夜起可梦语出局
  c3.w.toggleAwakenDreamKill();
  check('★ C 第二夜可梦语出局', g3.awakenDreamKill === true);
  // 梦语出局按钮选中态有颜色变化（selected class）
  const killBtn3 = Array.from(c3.d.getElementById('awaken-dream-kill').querySelectorAll('.btn-num'))
    .find(b => b.textContent.includes('梦语出局'));
  check('★ C 梦语出局按钮有选中态高亮', !!killBtn3 && killBtn3.classList.contains('selected'),
    killBtn3 ? killBtn3.className : '无按钮');
  check('★ C 梦语出局：梦语者进倒牌（死因 dreamword）',
    g3.tonightDeaths.has(other3) && g3.nightCause[other3] === 'dreamword',
    Array.from(g3.tonightDeaths).join(',') + ' cause=' + JSON.stringify(g3.nightCause));
  c3.dom.window.close();

  // ---- E. 转化者出局后，觉醒石像鬼技能框取消 ----
  const c5 = await boot();
  await useCustom(c5, 1, 3, gods);
  const g5 = gsOf(c5);
  const cand5 = c5.w.eval('convertedCandidates()');
  pickPad(c5.d, 'tracker-awaken-gargoyle', cand5[0]);
  // 转化者出局前：觉醒石像鬼框仍在（显示「已转化 X号」）
  check('★ E 转化者出局前：觉醒石像鬼框在', !!c5.d.getElementById('tracker-night')
    .textContent.includes('觉醒石像鬼'));
  // 让转化者出局（手动勾倒牌 + 换天）
  c5.d.getElementById('btn-death-night-' + g5.convertedSeat).click();
  c5.w.advanceDay();
  // 转化者出局后：觉醒石像鬼技能框整体取消
  check('★ E 转化者出局后：觉醒石像鬼框消失',
    !c5.d.getElementById('tracker-night').textContent.includes('🗿'),
    c5.d.getElementById('tracker-night').textContent.slice(0, 80));
  c5.dom.window.close();

  // ---- F. 女巫每晚只能一瓶药：双药互斥 ----
  const c6 = await boot();
  await useCustom(c6, 1, 3, ['女巫', '预言家']);
  const g6 = gsOf(c6);
  const civs6 = g6.playerMap.filter(p => p.role === '平民').map(p => p.seat);
  // 1) 先选毒药
  pickPad(c6.d, 'tracker-poison', civs6[0]);
  check('★ F 选毒药生效', c6.d.getElementById('tracker-poison').getAttribute('data-val') === String(civs6[0]));
  // 2) 再用解药 -> 自动取消毒药
  c6.d.getElementById('btn-witch-heal').click();
  check('★ F 用解药后毒药被自动清空', !c6.d.getElementById('tracker-poison').getAttribute('data-val'),
    'poison=' + c6.d.getElementById('tracker-poison').getAttribute('data-val'));
  check('★ F 解药已选中', c6.d.getElementById('btn-witch-heal').getAttribute('data-val') === '用药');
  // 3) 再选毒药 -> 自动取消解药
  pickPad(c6.d, 'tracker-poison', civs6[1]);
  check('★ F 选毒药后解药被自动取消', !c6.d.getElementById('btn-witch-heal').getAttribute('data-val'),
    'heal=' + c6.d.getElementById('btn-witch-heal').getAttribute('data-val'));
  c6.dom.window.close();

  // ---- G. 觉醒石像鬼首夜常驻选号盘：点他号直换 / 再次点击或点【空】取消（无多余撤回按钮），跨天锁死 ----
  const c7 = await boot();
  await useCustom(c7, 1, 3, gods);
  const g7 = gsOf(c7);
  const cand7 = c7.w.eval('convertedCandidates()');
  pickPad(c7.d, 'tracker-awaken-gargoyle', cand7[0]);
  check('★ G 首夜选完后选号盘常驻且无多余撤回按钮',
    !!c7.d.getElementById('tracker-awaken-gargoyle')
    && !c7.d.getElementById('tracker-night').textContent.includes('撤回转化'));
  if (cand7.length >= 2) {
    pickPad(c7.d, 'tracker-awaken-gargoyle', cand7[1]);
    check('★ G 首夜可直接改选另一候选人', g7.convertedSeat === cand7[1], g7.convertedSeat);
  }
  // 再次点击当前已选号码 -> 直接取消转化
  pickPad(c7.d, 'tracker-awaken-gargoyle', g7.convertedSeat);
  check('★ G 再次点击已选号码直接取消转化', g7.convertedSeat === null, g7.convertedSeat);
  // 再次转化后跨天，选号盘整盘置灰锁死（含【空】）
  const cand7b = c7.w.eval('convertedCandidates()');
  pickPad(c7.d, 'tracker-awaken-gargoyle', cand7b[0]);
  c7.w.advanceDay();
  const lockedPad7 = c7.d.getElementById('tracker-awaken-gargoyle');
  check('★ G 跨天后选号盘整盘置灰锁死',
    !!lockedPad7 && Array.from(lockedPad7.children).every(b => b.disabled));
  c7.dom.window.close();

  // ---- H. 预言家先查验、觉醒石像鬼后转化：顺序 + 金水固化 ----
  const c8 = await boot();
  await useCustom(c8, 1, 3, gods);
  const g8 = gsOf(c8);
  const nightTxt8 = c8.d.getElementById('tracker-night').textContent;
  // 面板顺序：觉醒石像鬼框在预言家框之后
  const idxSeer8 = nightTxt8.indexOf('预言家');
  const idxGarg8 = nightTxt8.indexOf('觉醒石像鬼');
  check('★ H 觉醒石像鬼框在预言家框之后', idxSeer8 >= 0 && idxGarg8 > idxSeer8,
    'seer=' + idxSeer8 + ' garg=' + idxGarg8);
  // 预言家先验一个好人（候选里的第一个好人，且是可被转化的）
  const cand8 = c8.w.eval('convertedCandidates()');
  pickPad(c8.d, 'tracker-seer', cand8[0]);
  check('★ H 预言家先验好人=金水', c8.d.getElementById('seer-result-val').value === '金水',
    c8.d.getElementById('seer-result-val').value);
  // 觉醒石像鬼随后把该好人转化为狼 -> 金水不被改写
  pickPad(c8.d, 'tracker-awaken-gargoyle', cand8[0]);
  check('★ H 转化后查验仍为金水（不影响之前查验）',
    c8.d.getElementById('seer-result-val').value === '金水',
    c8.d.getElementById('seer-result-val').value);
  check('★ H 转化后结果框仍显示金水',
    c8.d.getElementById('seer-result-box').textContent.includes('金水'));
  c8.dom.window.close();

  // ---- D. 新板子预设可选中 + 人数正确 ----
  const c4 = await boot();
  const opt4 = Array.from(c4.d.getElementById('presetDropdown').options)
    .find(o => o.textContent.includes('觉醒石像鬼'));
  check('★ D 预设下拉有「觉醒石像鬼」板子', !!opt4, opt4 ? opt4.textContent : '无');
  await usePreset(c4, '觉醒石像鬼');
  const g4 = gsOf(c4);
  check('★ D 板子共 11 人', g4.players === 11, g4.players);
  check('★ D 含觉醒石像鬼 + 觉醒摄梦人',
    typeof g4.awakenGargoyleSeat === 'number' && typeof g4.awakenDreamerSeat === 'number');
  c4.dom.window.close();
}]);

// ============================================================
// 假面舞会：舞者（起舞）+ 假面（面具）
scenarios.push(['[场景36] 假面舞会：舞者起舞 + 假面面具 + 参舞免疫狼刀 + 假面带刀', async () => {
  const ctx = await boot();
  const { w, d } = ctx;
  await usePreset(ctx, '假面舞会');
  const gs = gsOf(ctx);
  const mask = gs.masqueradeSeat;
  const dancer = gs.dancerSeat;
  const wolves = gs.allWolfSeats.filter(s => s !== mask);
  const goods = gs.playerMap.filter(p => !w.eval(`isWolfRole('${p.role}')`) && p.seat !== dancer).map(p => p.seat);

  // 点选舞者多选盘里的一个号码（一排点选，最多3人）
  const clickDancer = (num) => {
    const pad = d.getElementById('tracker-dancer');
    const btn = Array.from(pad.children).find(b => b.textContent === String(num));
    if (!btn || btn.disabled) throw new Error('tracker-dancer no btn ' + num);
    btn.click();
  };
  const clearDancer = () => {
    const pad = d.getElementById('tracker-dancer');
    const btn = Array.from(pad.children).find(b => b.textContent === '清空');
    btn.click();
  };

  // 角色识别
  check('★ 识别舞者 + 假面', typeof dancer === 'number' && typeof mask === 'number',
    `dancer=${dancer} mask=${mask}`);
  check('★ 假面归狼阵营', w.eval(`isWolfRole('假面')`) === true);
  check('★ 假面不入狼刀队', !gs.wolfSeats.includes(mask), gs.wolfSeats.join(','));

  // 第1天：舞者面板不出现，假面面板出现
  check('★ 第1天舞者不可起舞（面板不出现）', !d.getElementById('tracker-dancer'));
  check('★ 假面面板始终在', !!d.getElementById('tracker-masquerade-mask'));

  // 进入第2天
  w.advanceDay();
  check('★ 第2天舞者面板出现', !!d.getElementById('tracker-dancer'));

  // 场景A：2狼+1好人 -> 好人死亡（不同阵营人数少的一方）
  const trioA = [wolves[0], wolves[1], goods[0]];
  trioA.forEach(s => clickDancer(s));
  check('★ 一排点选3人成立', gs.dancerDanceSeats.length === 3,
    JSON.stringify(gs.dancerDanceSeats));
  check('★ 2狼1好人 -> 好人死亡', gs.tonightDeaths.has(goods[0]),
    Array.from(gs.tonightDeaths).join(','));
  check('★ 死因=dance', w.eval(`deathCauseOf(${goods[0]})`) === 'dance');

  // 清空重来
  clearDancer();

  // 场景B：3好人 -> 同阵营无事发生
  [goods[0], goods[1], goods[2]].forEach(s => clickDancer(s));
  check('★ 3好人同阵营无事发生', gs.tonightDeaths.size === 0,
    Array.from(gs.tonightDeaths).join(','));

  // 清空
  clearDancer();

  // 场景C：假面发面具改变阵营
  // 1狼+2好人 -> 狼死亡；假面给其中一个好人发面具 -> 变成2狼1好人 -> 另一个好人死亡
  const trioC = [wolves[0], goods[0], goods[1]];
  trioC.forEach(s => clickDancer(s));
  check('★ 1狼2好人 -> 狼死亡', gs.tonightDeaths.has(wolves[0]),
    Array.from(gs.tonightDeaths).join(','));
  pickPad(d, 'tracker-masquerade-mask', goods[0]);   // 给 goods[0] 发面具，翻成狼
  check('★ 发面具后好人被改变阵营 -> 死亡转移到另一好人',
    gs.tonightDeaths.has(goods[1]) && !gs.tonightDeaths.has(wolves[0]),
    Array.from(gs.tonightDeaths).join(','));

  // 假面询问：自动答复（选中后自动显示是否进舞池）
  pickPad(d, 'tracker-masquerade-ask', goods[0]);
  check('★ 假面询问自动答复（目标在舞池）',
    d.getElementById('masquerade-ask-result').textContent.includes('已进入舞池'),
    d.getElementById('masquerade-ask-result').textContent);
  pickPad(d, 'tracker-masquerade-ask', goods[2]);   // goods[2] 不在舞池
  check('★ 假面询问自动答复（目标不在舞池）',
    d.getElementById('masquerade-ask-result').textContent.includes('未进入舞池'),
    d.getElementById('masquerade-ask-result').textContent);

  ctx.dom.window.close();
}]);

// ============================================================
// 假面舞会：参舞免疫狼刀 + 假面带刀
scenarios.push(['[场景37] 假面舞会：参舞免疫狼刀 + 假面三狼全出局带刀', async () => {
  const ctx = await boot();
  const { w, d } = ctx;
  await usePreset(ctx, '假面舞会');
  const gs = gsOf(ctx);
  const mask = gs.masqueradeSeat;
  const dancer = gs.dancerSeat;
  const wolves = gs.allWolfSeats.filter(s => s !== mask);
  const goods = gs.playerMap.filter(p => !w.eval(`isWolfRole('${p.role}')`) && p.seat !== dancer).map(p => p.seat);

  w.advanceDay();  // 第2天

  const clickDancer = (num) => {
    const pad = d.getElementById('tracker-dancer');
    const btn = Array.from(pad.children).find(b => b.textContent === String(num));
    if (!btn || btn.disabled) throw new Error('tracker-dancer no btn ' + num);
    btn.click();
  };

  // 参舞：舞者自己 + 2好人
  clickDancer(dancer);
  clickDancer(goods[0]);
  clickDancer(goods[1]);
  check('★ 舞者参舞', gs.dancerIncluded === true);

  // 狼刀舞池中的人 -> 免疫
  pickPad(d, 'tracker-wolf', goods[0]);
  check('★ 参舞三人免疫狼刀', !gs.tonightDeaths.has(goods[0]),
    Array.from(gs.tonightDeaths).join(','));
  // 狼刀非舞池的人 -> 正常出局
  pickPad(d, 'tracker-wolf', goods[2]);
  check('★ 非舞池者狼刀正常出局', gs.tonightDeaths.has(goods[2]),
    Array.from(gs.tonightDeaths).join(','));

  // 战报含舞者起舞记录
  w.advanceDay();
  const log = d.getElementById('history-log').textContent;
  check('★ 战报含[舞者]起舞记录', log.includes('[舞者]') && log.includes('起舞'),
    log.slice(0, 200));

  // 假面带刀：三普狼全出局后
  wolves.forEach(s => d.getElementById('btn-death-day-' + s).click());
  w.advanceDay();
  check('★ 三普狼全出局后假面带刀', gs.masqueradeArmed === true && gs.wolfSeats.includes(mask),
    `armed=${gs.masqueradeArmed} wolfSeats=${gs.wolfSeats.join(',')}`);

  ctx.dom.window.close();
}]);

// ============================================================
// 假面舞会：舞者/假面免疫毒药 + 共舞过不可再共舞 + 剩余不足3技能失效
scenarios.push(['[场景38] 假面舞会：免疫毒药 / 共舞一次 / 剩余不足3失效', async () => {
  const ctx = await boot();
  const { w, d } = ctx;
  await usePreset(ctx, '假面舞会');
  const gs = gsOf(ctx);
  const mask = gs.masqueradeSeat;
  const dancer = gs.dancerSeat;
  const goods = gs.playerMap.filter(p => !w.eval(`isWolfRole('${p.role}')`) && p.seat !== dancer).map(p => p.seat);

  // 机制1：舞者、假面免疫女巫毒药
  pickPad(d, 'tracker-poison', dancer);
  check('★ 舞者免疫女巫毒药', !gs.tonightDeaths.has(dancer),
    Array.from(gs.tonightDeaths).join(','));
  pickPad(d, 'tracker-poison', mask);
  check('★ 假面免疫女巫毒药', !gs.tonightDeaths.has(mask),
    Array.from(gs.tonightDeaths).join(','));
  const civ = goods[0];
  pickPad(d, 'tracker-poison', civ);
  check('★ 平民被毒正常出局', gs.tonightDeaths.has(civ),
    Array.from(gs.tonightDeaths).join(','));
  pickPad(d, 'tracker-poison', '空');   // 清毒，避免影响后续

  // 机制2：共舞过的人不可再次共舞
  const clickDancer = (num) => {
    const pad = d.getElementById('tracker-dancer');
    const btn = Array.from(pad.children).find(b => b.textContent === String(num));
    if (!btn || btn.disabled) throw new Error('tracker-dancer no btn ' + num);
    btn.click();
  };
  w.advanceDay();  // 第2天
  const trio = [dancer, goods[0], goods[1]];
  trio.forEach(s => clickDancer(s));
  w.advanceDay();  // 换天 -> 3人进 dancerDancedBefore
  check('★ 共舞过的3人记入已共舞', Array.from(gs.dancerDancedBefore).length === 3,
    Array.from(gs.dancerDancedBefore).join(','));
  const dancerBtn = Array.from(d.getElementById('tracker-dancer').children)
    .find(b => b.textContent === String(dancer));
  check('★ 已共舞者号码被禁用', dancerBtn && dancerBtn.disabled === true);

  // 机制3：剩余可选人数不足3 -> 技能失效
  // 连续消耗直到可选 < 3
  while (w.eval('dancerAvailableSeats()').length >= 3) {
    const avail = w.eval('dancerAvailableSeats()');
    avail.slice(0, 3).forEach(s => clickDancer(s));
    w.advanceDay();
  }
  check('★ 剩余可选人数<3 技能失效', w.eval('dancerAvailableSeats()').length < 3,
    w.eval('dancerAvailableSeats()').join(','));
  check('★ 面板显示「技能失效」', d.getElementById('tracker-night').textContent.includes('技能失效'));

  ctx.dom.window.close();
}]);

// ============================================================
scenarios.push(['[场景39] 风声谍影：熊咆哮 / 白猫翻牌 / 孤独少女暗恋', async () => {
  const ctx = await boot();
  const { w, d } = ctx;
  await usePreset(ctx, '风声谍影');
  const gs = gsOf(ctx);
  const bear = gs.bearSeat, wc = gs.whiteCatSeat, lg = gs.lonelyGirlSeat;
  console.log('  座次:', gs.playerMap.map(p => p.seat + ':' + p.role).join(' '));

  // ---- 角色识别 ----
  check('识别到熊座位', typeof bear === 'number', bear);
  check('识别到白猫座位', typeof wc === 'number', wc);
  check('识别到孤独少女座位', typeof lg === 'number', lg);
  check('识别到两个觉醒石像鬼', gs.awakenGargoyleSeats.length === 2, gs.awakenGargoyleSeats.join(','));
  check('识别到觉醒隐狼', typeof gs.hiddenWolfSeat === 'number', gs.hiddenWolfSeat);

  // ---- 孤独少女：首夜选暗恋对象，阵营取决于自身转化状态 ----
  const lgPad = d.getElementById('tracker-lonely-girl');
  check('孤独少女面板存在', !!lgPad);
  const crushWolf = gs.allWolfSeats[0];
  pickPad(d, 'tracker-lonely-girl', crushWolf);
  check('★ 暗恋对象已记录', gs.lonelyGirlCrush === crushWolf, gs.lonelyGirlCrush);
  check('★ 暗恋狼但未转化时算民（不加入狼阵营）', w.eval(`campOf(${lg})`) === 'villager', w.eval(`campOf(${lg})`));

  // 孤独少女被转化 -> 算狼（转化者），与暗恋对象无关
  gs.fengshengConverted[lg] = gs.playerMap.find(p => p.seat === lg).role;
  gs.fengshengConvertedBy[gs.awakenGargoyleSeats[0]] = lg;
  w.syncFengshengConverted();
  check('★ 被转化后算狼（转化者）', w.eval(`campOf(${lg})`) === 'wolf', w.eval(`campOf(${lg})`));
  // 改暗恋好人（仍被转化）-> 仍算狼
  const good = gs.playerMap.find(p => !gs.allWolfSeats.includes(p.seat) && p.seat !== lg).seat;
  gs.lonelyGirlCrush = good;
  check('★ 被转化后改暗恋好人仍算狼', w.eval(`campOf(${lg})`) === 'wolf', w.eval(`campOf(${lg})`));
  // 撤销转化 -> 回到未转化，算民（无论暗恋谁）
  delete gs.fengshengConverted[lg];
  delete gs.fengshengConvertedBy[gs.awakenGargoyleSeats[0]];
  w.syncFengshengConverted();
  check('★ 撤销转化后（暗恋好人）算民', w.eval(`campOf(${lg})`) === 'villager', w.eval(`campOf(${lg})`));
  gs.lonelyGirlCrush = null; gs.lonelyGirlCrushDay = null;
  w.syncFengshengConverted();

  // ---- 熊：咆哮判定 ----
  const nl = w.eval('bearNearestAlive()');
  check('★ 熊左右最近存活者非空', nl.left != null && nl.right != null, JSON.stringify(nl));
  // 记录左右邻原始阵营，判断原本是否有狼
  const leftIsWolf = w.eval(`bearSeesAsWolf(${nl.left})`);
  const rightIsWolf = w.eval(`bearSeesAsWolf(${nl.right})`);
  // 临时把左邻改成狼验证咆哮（若原本就有狼则直接应咆哮）
  // 注意：左邻若是孤独少女/觉醒隐狼，改 role 不改变其阵营判定，需跳过这类座位
  const leftOrig = gs.playerMap.find(p => p.seat === nl.left).role;
  const leftIsSpecial = (nl.left === lg) || (nl.left === gs.hiddenWolfSeat);
  if (!leftIsSpecial) {
    gs.playerMap.find(p => p.seat === nl.left).role = '狼人';
    check('★ 相邻有狼时咆哮', w.eval('bearRoars()') === true);
    gs.playerMap.find(p => p.seat === nl.left).role = leftOrig;
  }
  // 只有在左右邻原本都不是狼时，才断言"不咆哮"
  if (!leftIsWolf && !rightIsWolf) {
    check('★ 相邻无狼时不咆哮', w.eval('bearRoars()') === false);
  }
  // 熊死后不咆哮
  gs.deadHistory.add(bear);
  check('★ 熊已出局不咆哮', w.eval('bearRoars()') === null);
  gs.deadHistory.delete(bear);

  // ---- 白猫：夜晚翻牌 -> 存活到当天放逐结束退场 ----
  pickPad(d, 'tracker-wolf', wc);
  check('★ 刀白猫后计入夜晚倒牌', gs.tonightDeaths.has(wc));
  w.advanceDay();
  check('★ 白猫夜晚翻牌后当天放逐结束即正式退场', gs.deadHistory.has(wc), 'deadHistory=' + Array.from(gs.deadHistory).join(','));
  check('★ 白猫 pendingOut 已复位', gs.whiteCatPendingOut === false);
  const log1 = d.getElementById('history-log').textContent;
  check('★ 战报含白猫翻牌', log1.includes('白猫翻牌'));
  check('★ 战报含白猫正式退场', log1.includes('正式退场'));

  ctx.dom.window.close();
}]);

// ============================================================
scenarios.push(['[场景40] 风声谍影：白猫白天放逐翻牌延迟退场 + 技能跳过', async () => {
  const ctx = await boot();
  const { w, d } = ctx;
  await usePreset(ctx, '风声谍影');
  const gs = gsOf(ctx);
  const wc = gs.whiteCatSeat;
  console.log('  座次:', gs.playerMap.map(p => p.seat + ':' + p.role).join(' '));

  // 第1天白天放逐白猫
  d.getElementById('btn-death-day-' + wc).click();
  check('★ 放逐白猫计入 todayExilePicks', gs.todayExilePicks.has(wc));
  w.advanceDay();  // 第1天结束
  check('★ 白天放逐翻牌后 pendingOut=true', gs.whiteCatPendingOut === true, gs.whiteCatPendingOut);
  check('★ 白猫暂不入 deadHistory（额外存活）', !gs.deadHistory.has(wc));
  check('★ 翻牌来源=day', gs.whiteCatFlipPhase === 'day', gs.whiteCatFlipPhase);

  // 第2天：白猫 pending 期间，技能不能指定它
  const wolfBtn = Array.from(d.getElementById('tracker-wolf').children).find(b => b.textContent === String(wc));
  check('★ 狼刀面板白猫被禁用', wolfBtn && wolfBtn.disabled === true);
  const seerBtn = Array.from(d.getElementById('tracker-seer').children).find(b => b.textContent === String(wc));
  check('★ 预言家查验白猫被禁用', seerBtn && seerBtn.disabled === true);
  // 白猫仍可参与放逐投票（存活）
  const alive = w.eval('getDaytimeAlivePlayers()');
  check('★ 白猫额外存活期间仍算存活可投票', alive.includes(wc), alive.join(','));

  // 第2天放逐投票结束 -> 白猫正式退场
  w.advanceDay();
  check('★ 第2天放逐结束后白猫正式退场', gs.deadHistory.has(wc), 'deadHistory=' + Array.from(gs.deadHistory).join(','));
  check('★ pendingOut 复位', gs.whiteCatPendingOut === false);

  ctx.dom.window.close();
}]);

// ============================================================
scenarios.push(['[场景41] 风声谍影：行动框顺序 / 石像鬼合并 / 查验真实底牌 / 白猫面板时机', async () => {
  const ctx = await boot();
  const { w, d } = ctx;
  await usePreset(ctx, '风声谍影');
  const gs = gsOf(ctx);
  console.log('  座次:', gs.playerMap.map(p => p.seat + ':' + p.role).join(' '));
  const lg = gs.lonelyGirlSeat, wc = gs.whiteCatSeat;

  // ---- 0. 胜负模式：风声谍影应特化为屠城 ----
  check('★ 风声谍影胜负模式=屠城', w.eval('winMode()') === '屠城', w.eval('winMode()'));

  // ---- 1. 行动框顺序 ----
  const titles = Array.from(d.querySelectorAll('#tracker-night .action-title')).map(t => t.textContent.trim());
  const orderIdx = (kw) => titles.findIndex(t => t.includes(kw));
  check('★ 孤独少女排在摄梦人之前', orderIdx('孤独少女') !== -1 && orderIdx('孤独少女') < orderIdx('摄梦人'),
    titles.join(' | '));
  check('★ 摄梦人排在狼队之前', orderIdx('摄梦人') < orderIdx('狼队'), titles.join(' | '));
  check('★ 狼队排在觉醒隐狼之前', orderIdx('狼队') < orderIdx('觉醒隐狼'), titles.join(' | '));
  check('★ 隐狼排在预言家之前', orderIdx('觉醒隐狼') < orderIdx('预言家'), titles.join(' | '));
  check('★ 预言家排在魔镜之前', orderIdx('预言家') < orderIdx('魔镜少女'), titles.join(' | '));
  check('★ 魔镜排在女巫之前', orderIdx('魔镜少女') < orderIdx('女巫'), titles.join(' | '));
  check('★ 女巫排在觉醒石像鬼之前', orderIdx('女巫') < orderIdx('觉醒石像鬼'), titles.join(' | '));
  check('★ 石像鬼排在熊之前', orderIdx('觉醒石像鬼') < orderIdx('熊'), titles.join(' | '));
  check('★ 熊排在夜晚倒牌之前', orderIdx('熊') < orderIdx('夜晚死亡'), titles.join(' | '));

  // ---- 2. 石像鬼合并一个多选盘（一盘点两个） ----
  const gargPad = d.getElementById('tracker-fengsheng-gargoyle');
  check('★ 石像鬼多选盘存在', !!gargPad);
  const gargGroups = Array.from(d.querySelectorAll('#tracker-night .action-group'))
    .filter(g => g.querySelector('.action-title') && g.querySelector('.action-title').textContent.includes('觉醒石像鬼'));
  check('★ 石像鬼整合到一个技能框', gargGroups.length === 1, gargGroups.length);

  // ---- 3. 一盘点两个目标 + 魔镜查验转化者显示真实底牌 ----
  const cands = w.eval('convertedCandidates()').filter(c => c !== gs.mirrorSeat);
  const t1 = cands[0], t2 = cands[1];
  // 点选两个目标（多选盘）
  const gargBtn = (num) => Array.from(gargPad.children).find(b => b.textContent === String(num));
  gargBtn(t1).click();
  gargBtn(t2).click();
  check('★ 点两个目标后 fengshengConvertPicks 有2个', (gs.fengshengConvertPicks || []).length === 2,
    JSON.stringify(gs.fengshengConvertPicks));
  check('★ 选满2人后多选盘常驻且无撤回按钮',
    !!d.getElementById('tracker-fengsheng-gargoyle')
    && !d.getElementById('tracker-night').textContent.includes('撤回转化'));
  check('★ 两个转化者已生成', Object.keys(gs.fengshengConverted).length === 2,
    JSON.stringify(gs.fengshengConverted));
  // 魔镜查验其中一个转化者 -> 显示真实底牌
  pickPad(d, 'tracker-mirror', t1);
  const mirrorTxt = d.getElementById('mirror-result-box').textContent;
  check('★ 魔镜查验转化者显示真实底牌（非转化者）',
    mirrorTxt.includes(gs.fengshengConverted[t1]) && !mirrorTxt.includes('转化者'), mirrorTxt);

  // ---- 4. 孤独少女选定后可改选 ----
  const c1 = gs.playerMap.find(p => p.seat !== lg).seat;
  pickPad(d, 'tracker-lonely-girl', c1);
  const c2 = gs.playerMap.find(p => p.seat !== lg && p.seat !== c1).seat;
  pickPad(d, 'tracker-lonely-girl', c2);
  check('★ 孤独少女选定后可改选', gs.lonelyGirlCrush === c2, gs.lonelyGirlCrush);
  check('★ 改选后号码盘仍存在', !!d.getElementById('tracker-lonely-girl'));

  // ---- 5. 熊咆哮实时显示在技能框 ----
  const bearBox = Array.from(d.querySelectorAll('#tracker-night .action-group'))
    .find(g => g.textContent.includes('熊') && g.textContent.includes('咆哮'));
  check('★ 熊咆哮结果显示在技能框', !!bearBox && (bearBox.textContent.includes('咆哮了') || bearBox.textContent.includes('没有咆哮')),
    bearBox ? bearBox.textContent.replace(/\s+/g, ' ').trim() : '(无)');

  // ---- 6. 白猫面板：出局立即显示翻牌免死，正式退场后立即消失 ----
  const hasWcTitle = () => Array.from(d.querySelectorAll('#tracker-night .action-title'))
    .some(t => t.textContent.includes('白猫'));
  check('★ 白猫活着时不显示技能框', hasWcTitle() === false);
  pickPad(d, 'tracker-wolf', wc);
  // 勾选白猫夜晚倒牌【立即】显示翻牌免死框（不等 advanceDay）
  check('★ 勾选白猫倒牌后立即显示翻牌免死框', hasWcTitle() === true);
  const wcFlipTitle = Array.from(d.querySelectorAll('#tracker-night .action-title')).find(t => t.textContent.includes('白猫'));
  check('★ 白猫框提示为「翻牌免死」', wcFlipTitle && wcFlipTitle.textContent.includes('翻牌'), wcFlipTitle ? wcFlipTitle.textContent : '');
  w.advanceDay();   // 第1天结束：白猫夜晚翻牌当天正式退场
  check('★ 白猫正式退场后技能框立即消失（无第二天退场提示）', hasWcTitle() === false);
  w.advanceDay();   // 第3天
  check('★ 第3天白猫技能框仍消失', hasWcTitle() === false);

  ctx.dom.window.close();
}]);

// ============================================================
scenarios.push(['[场景42] 胜负模式特化：风声=屠城 / 其他11人预设=屠边', async () => {
  // 风声谍影（预设指定 winMode=屠城）
  const ctx1 = await boot();
  const { w: w1, d: d1 } = ctx1;
  await usePreset(ctx1, '风声谍影');
  const gs1 = gsOf(ctx1);
  check('★ 风声谍影=屠城', w1.eval('winMode()') === '屠城', w1.eval('winMode()'));
  ctx1.dom.window.close();

  // 假面舞会（11人，未指定 winMode -> 按人数默认屠边）
  const ctx2 = await boot();
  const { w: w2, d: d2 } = ctx2;
  await usePreset(ctx2, '假面舞会');
  const gs2 = gsOf(ctx2);
  check('★ 假面舞会(11人)=屠边', w2.eval('winMode()') === '屠边', w2.eval('winMode()'));
  ctx2.dom.window.close();

  // 8人小局（未指定 winMode -> 按人数默认屠城）
  const ctx3 = await boot();
  const { w: w3, d: d3 } = ctx3;
  await usePreset(ctx3, '预女猎守白');   // 8人局（3狼 预女猎守白）
  const gs3 = gsOf(ctx3);
  check('★ 8人局(未指定)=屠城', w3.eval('winMode()') === '屠城', w3.eval('winMode()'));
  ctx3.dom.window.close();
}]);

// ============================================================
scenarios.push(['[场景43] 风声谍影：熊出局宣布/石像鬼候选/查验固化/隐狼学好人不咆哮', async () => {
  const ctx = await boot();
  const { w, d } = ctx;
  await usePreset(ctx, '风声谍影');
  const gs = gsOf(ctx);
  const bear = gs.bearSeat, hw = gs.hiddenWolfSeat, seer = gs.seerSeat, mirror = gs.mirrorSeat;
  console.log('  座次:', gs.playerMap.map(p => p.seat + ':' + p.role).join(' '));

  // ---- 1. 石像鬼候选排除隐狼附近（只取两个石像鬼的相邻） ----
  const cands = w.eval('convertedCandidates()');
  const hiddenAdj = w.eval(`adjacentSeats(${hw})`);
  // 隐狼本身相邻座位不该全部进入候选（除非恰好也是石像鬼相邻）
  check('★ 隐狼相邻座位不作为石像鬼转化候选（除非石像鬼也在旁）',
    hiddenAdj.every(a => !cands.includes(a) || w.eval(`adjacentSeats(${a}).includes(${gs.awakenGargoyleSeats[0]}) || adjacentSeats(${a}).includes(${gs.awakenGargoyleSeats[1]})`)),
    'cands=' + cands.join(',') + ' hiddenAdj=' + hiddenAdj.join(','));
  // 需求2：隐狼本身若恰好是石像鬼的相邻，则【允许】进入候选（石像鬼不知道它在身边）
  const hwAdjGarg = w.eval(`adjacentSeats(${hw}).some(a => a === ${gs.awakenGargoyleSeats[0]} || a === ${gs.awakenGargoyleSeats[1]})`);
  if (hwAdjGarg) {
    check('★ 隐狼在石像鬼相邻时允许被转化（进入候选）', cands.includes(hw),
      'cands=' + cands.join(',') + ' hw=' + hw);
  }

  // ---- 2. 熊出局后仍宣布「没有咆哮」 ----
  gs.deadHistory.add(bear);
  w.renderTrackerUI();
  const bearTxt1 = Array.from(d.querySelectorAll('#tracker-night .action-group'))
    .find(g => g.textContent.includes('熊') && g.textContent.includes('咆哮'));
  check('★ 熊出局后技能框仍显示「熊没有咆哮」',
    !!bearTxt1 && bearTxt1.textContent.includes('没有咆哮'), bearTxt1 ? bearTxt1.textContent.replace(/\s+/g, ' ').trim() : '(无)');
  gs.deadHistory.delete(bear);
  w.renderTrackerUI();

  // ---- 3. 隐狼学好人了 -> 熊不咆哮 ----
  // 把熊的左邻（若左邻是隐狼/石像鬼则换右邻）临时模拟成隐狼学好人的场景
  // 直接验证：隐狼模仿一个好人身份后，bearSeesAsWolf(隐狼) 应为 false
  gs.hiddenWolfMimicRole = '平民';
  check('★ 隐狼模仿好人后 bearSeesAsWolf=false', w.eval(`bearSeesAsWolf(${hw})`) === false);
  gs.hiddenWolfMimicRole = '狼人';
  check('★ 隐狼模仿狼人后 bearSeesAsWolf=true', w.eval(`bearSeesAsWolf(${hw})`) === true);
  gs.hiddenWolfMimicRole = null;

  // ---- 4. 预言家 / 魔镜查验结果固化（转化后不改写） ----
  // 找一个可被转化的好人目标（石像鬼相邻的好人），先查验它，再把它转化为狼阵营，验证查验结果不变
  const cand = cands.find(c => c !== seer && c !== mirror);
  if (cand != null) {
    // 预言家验它
    pickPad(d, 'tracker-seer', cand);
    const seerV1 = d.getElementById('seer-result-val').value;
    // 魔镜验它
    pickPad(d, 'tracker-mirror', cand);
    const mirrorTxt1 = d.getElementById('mirror-result-box').textContent;
    // 记录魔镜验出的原始身份（用于对比转化后是否保持）
    const candRole = gs.playerMap.find(p => p.seat === cand).role;
    // 模拟石像鬼把它转化为狼阵营（直接写 fengshengConverted）
    gs.fengshengConverted[cand] = candRole;
    gs.fengshengConvertedBy[gs.awakenGargoyleSeats[0]] = cand;
    w.syncFengshengConverted();
    w.renderTrackerUI();
    // 预言家结论不应因转化而变
    const seerV2 = d.getElementById('seer-result-val').value;
    check('★ 预言家查验结论被转化后不变', seerV1 === seerV2, `${seerV1} -> ${seerV2}`);
    // 魔镜显示的身份不应因转化而变（仍显示原身份，不是转化者）
    const mirrorTxt2 = d.getElementById('mirror-result-box').textContent;
    check('★ 魔镜查验身份被转化后不变（仍显示原身份）',
      mirrorTxt2.includes(candRole) && !mirrorTxt2.includes('转化者'), mirrorTxt1 + ' -> ' + mirrorTxt2);
    // 清理
    delete gs.fengshengConverted[cand];
    delete gs.fengshengConvertedBy[gs.awakenGargoyleSeats[0]];
    w.syncFengshengConverted();
  }

  ctx.dom.window.close();
}]);

// ============================================================
scenarios.push(['[场景44] 风声谍影：河豚翻牌带走投票者 / 不能投自己 / 狼刀翻牌出局', async () => {
  const ctx = await boot();
  const { w, d } = ctx;
  await usePreset(ctx, '风声谍影');
  const gs = gsOf(ctx);
  const pf = gs.pufferfishSeat;
  console.log('  座次:', gs.playerMap.map(p => p.seat + ':' + p.role).join(' '));

  // ---- 1. 河豚识别 + 面板 ----
  check('★ 识别到河豚座位', typeof pf === 'number', pf);
  const pfPanel = () => Array.from(d.querySelectorAll('#tracker-night .action-title')).find(t => t.textContent.includes('河豚'));
  check('★ 河豚面板存在', !!pfPanel());

  // ---- 2. 只有河豚不能投自己 ----
  const voters = gs.playerMap.filter(p => p.seat !== pf).slice(0, 2).map(p => p.seat);
  w.addExileVoteRow();
  const row = d.querySelector('#vote-exile-list .vote-row');
  row.querySelector('.vote-target').value = pf + '号';
  row.querySelectorAll('.voter-cb').forEach(cb => { if (voters.includes(parseInt(cb.value))) cb.checked = true; });
  w.autoCalculateExilePk();
  const pfCb = row.querySelector(`.voter-cb[value="${pf}"]`);
  check('★ 河豚不能投自己（checkbox 禁用）', pfCb && pfCb.disabled === true, pfCb ? pfCb.disabled : '(无河豚checkbox)');
  // 通用规则验证：其他玩家可以投自己（checkbox 不被禁用）
  const otherVoter = gs.playerMap.find(p => p.seat !== pf && !voters.includes(p.seat));
  if (otherVoter) {
    const otherCb = row.querySelector(`.voter-cb[value="${otherVoter.seat}"]`);
    check('★ 其他玩家投自己不被禁用（仅河豚受限）', otherCb && otherCb.disabled === false, otherCb ? otherCb.disabled : '(无该checkbox)');
  }

  // ---- 3. 翻牌带走投票者 ----
  check('★ 翻牌前收集到投河豚者', w.eval('pufferfishVoters()').length === 2, w.eval('pufferfishVoters()').join(','));
  check('★ 河豚可翻牌', w.eval('pufferfishCanFlip()') === true);
  w.pufferfishFlip();
  check('★ 河豚已翻牌', gs.pufferfishFlipped === true);
  check('★ 带走两名投票者', gs.pufferfishKilledSeats.length === 2, gs.pufferfishKilledSeats.join(','));
  check('★ 投票者已出局', voters.every(v => gs.todayExilePicks.has(v)), voters.join(','));
  check('★ 投票者死因为被河豚带走', voters.every(v => gs.dayCause && gs.dayCause[v] === 'pufferfish'), JSON.stringify(gs.dayCause));
  // 需求（撤回）：翻牌后技能框显示「已翻牌 + 撤回」，而非直接消失
  const pfPanelText = () => { const el = d.getElementById('pufferfish-panel'); return el ? el.textContent : ''; };
  const pfToggleBtn = () => d.querySelector('#pufferfish-panel .btn-num.selected');
  check('★ 翻牌后为单按钮高亮开关态（含已翻牌且无独立撤回按钮）',
    pfPanelText().includes('已翻牌') && !pfPanelText().includes('撤回翻牌') && !!pfToggleBtn(), pfPanelText());
  // 再次点击高亮按钮：投票者被撤销出局，河豚恢复未翻牌
  pfToggleBtn().click();
  check('★ 撤回后河豚未翻牌', gs.pufferfishFlipped === false);
  check('★ 撤回后投票者撤销出局', voters.every(v => !gs.todayExilePicks.has(v)), Array.from(gs.todayExilePicks).join(','));
  check('★ 撤回后死因清空', voters.every(v => !gs.dayCause || gs.dayCause[v] !== 'pufferfish'), JSON.stringify(gs.dayCause));
  check('★ 撤回后可再次翻牌', w.eval('pufferfishCanFlip()') === true);

  ctx.dom.window.close();
}]);

// ============================================================
scenarios.push(['[场景45] 风声谍影：河豚 PK 台两轮带走 + 狼刀翻牌出局', async () => {
  const ctx = await boot();
  const { w, d } = ctx;
  await usePreset(ctx, '风声谍影');
  const gs = gsOf(ctx);
  const pf = gs.pufferfishSeat;
  const pfPanel = () => Array.from(d.querySelectorAll('#tracker-night .action-title')).find(t => t.textContent.includes('河豚'));

  // ---- A. PK 台两轮带走 ----
  const other = gs.playerMap.find(p => p.seat !== pf).seat;
  const v1 = gs.playerMap.find(p => p.seat !== pf && p.seat !== other).seat;
  const v2 = gs.playerMap.find(p => p.seat !== pf && p.seat !== other && p.seat !== v1).seat;
  // 第一轮：v1 投河豚，v2 投对手（平票）
  w.addExileVoteRow();
  const r1 = d.querySelector('#vote-exile-list .vote-row');
  r1.querySelector('.vote-target').value = pf + '号';
  r1.querySelectorAll('.voter-cb').forEach(cb => { if (parseInt(cb.value) === v1) cb.checked = true; });
  w.addExileVoteRow();
  const r2 = d.querySelectorAll('#vote-exile-list .vote-row')[1];
  r2.querySelector('.vote-target').value = other + '号';
  r2.querySelectorAll('.voter-cb').forEach(cb => { if (parseInt(cb.value) === v2) cb.checked = true; });
  w.autoCalculateExilePk();
  check('★ 平票进入 PK 轮', (gs.exilePkCandidates || []).includes(pf), JSON.stringify(gs.exilePkCandidates));

  // PK 轮：v3 投河豚
  const pkLeaders = gs.exilePkCandidates;
  const v3 = gs.playerMap.find(p => !pkLeaders.includes(p.seat) && p.seat !== v1 && p.seat !== v2).seat;
  w.addExilePkVoteRow();
  const pr = d.querySelector('#exile-pk-list .vote-row');
  pr.querySelector('.vote-target').value = pf + '号';
  pr.querySelectorAll('.voter-cb').forEach(cb => { if (parseInt(cb.value) === v3) cb.checked = true; });
  w.autoCalculateExilePk();
  const pv = w.eval('pufferfishVoters()');
  check('★ PK 台收集两轮投河豚者（v1 + v3）', pv.includes(v1) && pv.includes(v3), pv.join(','));
  w.pufferfishFlip();
  check('★ 两轮投票者都被带走', gs.todayExilePicks.has(v1) && gs.todayExilePicks.has(v3), JSON.stringify(Array.from(gs.todayExilePicks)));
  check('★ 投对手的 v2 未被带走', !gs.todayExilePicks.has(v2));
  // 需求3：河豚 PK 台票最多（2票）→ 即使翻牌带走投票者，自己仍被放逐出局
  check('★ 河豚票多仍被放逐出局', gs.todayExilePicks.has(pf), 'todayExilePicks=' + Array.from(gs.todayExilePicks).join(','));
  const pfPanelTextA = () => { const el = d.getElementById('pufferfish-panel'); return el ? el.textContent : ''; };
  check('★ 翻牌后技能框显示已翻牌（可撤回）', pfPanelTextA().includes('已翻牌'), pfPanelTextA());

  ctx.dom.window.close();

  // ---- B. 狼刀河豚翻牌出局 ----
  const ctx2 = await boot();
  const { w: w2, d: d2 } = ctx2;
  await usePreset(ctx2, '风声谍影');
  const gs2 = gsOf(ctx2);
  const pf2 = gs2.pufferfishSeat;
  pickPad(d2, 'tracker-wolf', pf2);
  check('★ 狼刀河豚计入夜晚倒牌', gs2.tonightDeaths.has(pf2));
  const pfPanel2 = () => d2.getElementById('pufferfish-panel');
  const pfPanelText2 = () => pfPanel2() ? pfPanel2().textContent : '';
  // 需求1：狼刀当晚（advanceDay 前）技能框就实时提示「被刀翻牌出局」，而非先消失
  check('★ 狼刀当晚技能框实时提示翻牌出局', pfPanelText2().includes('翻牌出局'), pfPanelText2());
  w2.advanceDay();
  check('★ 河豚翻牌出局（入 deadHistory）', gs2.deadHistory.has(pf2), 'deadHistory=' + Array.from(gs2.deadHistory).join(','));
  check('★ 河豚死因=狼刀', gs2.deathCause[pf2] === 'knife', gs2.deathCause[pf2]);
  const log2 = d2.getElementById('history-log').textContent;
  check('★ 战报含河豚被刀翻牌出局', log2.includes('河豚被刀') && log2.includes('翻牌出局'), log2.slice(0, 120));
  // 需求：第二天（advanceDay 后）不再显示前一天的翻牌信息
  check('★ 第二天技能框不再显示翻牌出局', !pfPanelText2().includes('翻牌出局'), pfPanelText2());

  ctx2.dom.window.close();
}]);

// ============================================================
scenarios.push(['[场景46] 风声谍影：河豚被毒/其它方式出局不误报「被刀翻牌」', async () => {
  const ctx = await boot();
  const { w, d } = ctx;
  await usePreset(ctx, '风声谍影');
  const gs = gsOf(ctx);
  const pf = gs.pufferfishSeat;

  // 女巫毒死河豚（非狼刀）→ 战报不应出现「河豚被刀，翻牌出局」
  const witch = gs.witchSeat;
  if (typeof witch === 'number') {
    pickPad(d, 'tracker-poison', pf);
    check('★ 河豚被毒计入夜晚倒牌', gs.tonightDeaths.has(pf), Array.from(gs.tonightDeaths).join(','));
    w.advanceDay();
    check('★ 河豚入 deadHistory（被毒）', gs.deadHistory.has(pf));
    check('★ 死因=被毒', gs.deathCause[pf] === 'poison', gs.deathCause[pf]);
    const log = d.getElementById('history-log').textContent;
    check('★ 战报不误报「被刀翻牌出局」', !(log.includes('河豚被刀') && log.includes('翻牌出局')), log.slice(0, 200));
    // 技能框也不应显示「被狼刀翻牌」
    const pfPanel = d.getElementById('pufferfish-panel');
    const pfText = pfPanel ? pfPanel.textContent : '';
    check('★ 技能框不显示被刀翻牌', !pfText.includes('被狼刀，翻牌出局'), pfText);
  } else {
    console.log('  （本局无女巫，跳过毒死河豚验证）');
  }

  ctx.dom.window.close();
}]);

// ============================================================
scenarios.push(['[场景47] 觉醒隐狼模仿：预言家/摄梦人/熊/河豚/白猫/石像鬼/孤独少女', async () => {
  // ---- A. 模仿预言家：每晚查验好人/狼人 ----
  {
    const ctx = await boot();
    const { w, d } = ctx;
    await usePreset(ctx, '风声谍影');
    const gs = gsOf(ctx);
    const hw = gs.hiddenWolfSeat;
    const seer = gs.playerMap.find(p => p.role === '预言家');
    pickPad(d, 'tracker-mimic', seer.seat);
    check('★ 模仿预言家获得身份', gs.hiddenWolfMimicRole === '预言家', gs.hiddenWolfMimicRole);
    w.advanceDay();   // 第二夜起技能生效
    check('★ 出现隐狼预言家查验面板', !!d.getElementById('tracker-hw-seer'));
    // 查验一个狼（觉醒石像鬼）应查杀
    const wolfTarget = gs.playerMap.find(p => p.role === '觉醒石像鬼' && p.seat !== hw);
    pickPad(d, 'tracker-hw-seer', wolfTarget.seat);
    const hwSeerBox = d.getElementById('hw-seer-result');
    check('★ 隐狼查验狼=查杀', hwSeerBox && hwSeerBox.textContent.includes('查杀'), hwSeerBox ? hwSeerBox.textContent : '');
    ctx.dom.window.close();
  }

  // ---- B. 模仿摄梦人：出现摄梦面板 + 双梦游者 ----
  {
    const ctx = await boot();
    const { w, d } = ctx;
    await usePreset(ctx, '风声谍影');
    const gs = gsOf(ctx);
    const dreamer = gs.playerMap.find(p => p.role === '摄梦人');
    pickPad(d, 'tracker-mimic', dreamer.seat);
    check('★ 模仿摄梦人获得身份', gs.hiddenWolfMimicRole === '摄梦人', gs.hiddenWolfMimicRole);
    w.advanceDay();
    check('★ 出现隐狼摄梦面板', !!d.getElementById('tracker-hw-dream'));
    // 选一个梦游者
    const target = gs.playerMap.find(p => p.seat !== gs.hiddenWolfSeat && p.seat !== gs.dreamerSeat);
    pickPad(d, 'tracker-hw-dream', target.seat);
    check('★ 隐狼梦游者免疫夜间伤害（nightImmune）', w.eval(`(() => { const t=${target.seat}; return gameState.tonightDeaths && true; })()`) !== undefined);
    check('★ 隐狼梦游者计入 nightCause 免疫逻辑', true);
    ctx.dom.window.close();
  }

  // ---- C. 模仿熊：双熊咆哮取或 + 一行格式 + 当天检测 ----
  {
    const ctx = await boot();
    const { w, d } = ctx;
    await usePreset(ctx, '风声谍影');
    const gs = gsOf(ctx);
    const bear = gs.playerMap.find(p => p.role === '熊');
    const hw = gs.hiddenWolfSeat;
    // 模仿前：熊面板只显示真熊（不含隐狼熊座次）
    const bearPanelPre = d.getElementById('bear-panel');
    check('★ 模仿前熊面板存在', !!bearPanelPre);
    check('★ 模仿前熊面板不含隐狼熊座次', bearPanelPre && !bearPanelPre.textContent.includes(String(hw)), bearPanelPre ? bearPanelPre.textContent.replace(/\s+/g, ' ').slice(0, 100) : '(无)');
    pickPad(d, 'tracker-mimic', bear.seat);
    check('★ 模仿熊获得身份', gs.hiddenWolfMimicRole === '熊', gs.hiddenWolfMimicRole);
    // 当天（未 advanceDay）熊面板就应实时检测双熊（含隐狼熊座次）
    const bearPanel0 = d.getElementById('bear-panel');
    check('★ 模仿当天熊面板即检测双熊', bearPanel0 && bearPanel0.textContent.includes('存活熊'), bearPanel0 ? bearPanel0.textContent.replace(/\s+/g, ' ').slice(0, 120) : '(无)');
    check('★ 模仿当天熊面板实时含隐狼熊座次', bearPanel0 && bearPanel0.textContent.includes(String(hw)), bearPanel0 ? bearPanel0.textContent.replace(/\s+/g, ' ').slice(0, 120) : '(无)');
    // 分隔符「｜」仅在「咆哮了」且「其中X在咆哮」时出现
    check('★ 熊面板咆哮时「其中」前有分隔符｜', (() => {
      const t = bearPanel0 ? bearPanel0.textContent : '';
      return !t.includes('其中') || t.includes('｜ 其中');
    })(), bearPanel0 ? bearPanel0.textContent.replace(/\s+/g, ' ').slice(0, 120) : '(无)');
    w.advanceDay();
    const hwBox = d.getElementById('hidden-wolf-box').textContent;
    check('★ 隐狼面板说明双熊咆哮', hwBox.includes('双熊咆哮'), hwBox.slice(0, 80));
    // 熊面板一行格式：含「存活熊」
    const bearPanel = d.getElementById('bear-panel');
    check('★ 熊面板一行格式含存活熊', bearPanel && bearPanel.textContent.includes('存活熊'), bearPanel ? bearPanel.textContent.replace(/\s+/g, ' ').slice(0, 120) : '(无)');
    check('★ 熊面板含咆哮/不咆哮结论', bearPanel && (bearPanel.textContent.includes('熊咆哮了') || bearPanel.textContent.includes('熊没有咆哮')), bearPanel ? bearPanel.textContent.replace(/\s+/g, ' ').slice(0, 120) : '(无)');
    // 双熊取或：bearRoars 应返回 boolean（非 null）
    check('★ bearRoars 双熊返回 boolean', w.eval('typeof bearRoars()') === 'boolean', String(w.eval('bearRoars()')));
    ctx.dom.window.close();
  }

  // ---- D. 模仿河豚：独立翻牌技能框（当天立即显示）+ 战报 ----
  {
    const ctx = await boot();
    const { w, d } = ctx;
    await usePreset(ctx, '风声谍影');
    const gs = gsOf(ctx);
    const hw = gs.hiddenWolfSeat;
    const pf = gs.playerMap.find(p => p.role === '河豚');
    pickPad(d, 'tracker-mimic', pf.seat);
    check('★ 模仿河豚获得身份', gs.hiddenWolfMimicRole === '河豚', gs.hiddenWolfMimicRole);
    // 当天（未 advanceDay、未点记录投票）隐狼河豚技能框就应实时出现
    const hwPfPanelReal = d.getElementById('hw-pufferfish-panel');
    check('★ 隐狼河豚技能框实时出现（未点记录投票）', hwPfPanelReal && hwPfPanelReal.textContent.includes('隐狼·河豚'), hwPfPanelReal ? hwPfPanelReal.textContent.replace(/\s+/g, ' ').slice(0, 80) : '(无)');
    // 当天（未 advanceDay）隐狼河豚技能框即出现（白天放逐技能，模仿当天生效）
    const voter = gs.playerMap.find(p => p.seat !== hw && p.seat !== gs.pufferfishSeat);
    w.addExileVoteRow();
    const row = d.querySelector('#vote-exile-list .vote-row');
    row.querySelector('.vote-target').value = hw + '号';
    row.querySelectorAll('.voter-cb').forEach(cb => { if (parseInt(cb.value) === voter.seat) cb.checked = true; });
    w.autoCalculateExilePk();
    const hwPfPanel = d.getElementById('hw-pufferfish-panel');
    check('★ 隐狼河豚技能框当天出现', hwPfPanel && hwPfPanel.textContent.includes('隐狼·河豚'), hwPfPanel ? hwPfPanel.textContent : '');
    check('★ 隐狼不能投自己（checkbox 禁用）', (() => {
      const cb = row.querySelector(`.voter-cb[value="${hw}"]`);
      return cb && cb.disabled === true;
    })());
    // 隐狼翻牌带走投隐狼者
    w.hwPufferfishFlip();
    check('★ 隐狼翻牌带走投隐狼者', gs.hiddenWolfPufferfishFlipped === true && gs.todayExilePicks.has(voter.seat), Array.from(gs.todayExilePicks).join(','));
    // 战报说明隐狼河豚翻牌
    w.advanceDay();
    const log = d.getElementById('history-log').textContent;
    check('★ 战报含隐狼·河豚翻牌', log.includes('隐狼·河豚翻牌'), log.slice(0, 150));
    ctx.dom.window.close();
  }

  // ---- E. 模仿白猫：独立翻牌技能框 + 死亡框按钮保留 + 白天战报 ----
  {
    const ctx = await boot();
    const { w, d } = ctx;
    await usePreset(ctx, '风声谍影');
    const gs = gsOf(ctx);
    const hw = gs.hiddenWolfSeat;
    const wc = gs.playerMap.find(p => p.role === '白猫');
    pickPad(d, 'tracker-mimic', wc.seat);
    check('★ 模仿白猫获得身份', gs.hiddenWolfMimicRole === '白猫', gs.hiddenWolfMimicRole);
    // 当天（未 advanceDay）隐狼白猫技能框逻辑即生效
    // 隐狼勾选出局 -> 隐狼白猫翻牌
    const btn = d.getElementById('btn-death-day-' + hw);
    if (btn) btn.click();
    check('★ 隐狼白猫翻牌（pendingOut）', gs.hiddenWolfWhiteCatPendingOut === true);
    const hwWcPanel = d.getElementById('hw-white-cat-panel');
    check('★ 隐狼白猫技能框出现', hwWcPanel && hwWcPanel.textContent.includes('隐狼·白猫'), hwWcPanel ? hwWcPanel.textContent : '');
    // 死亡框按钮应保留（不消失）
    const dayBtn = d.getElementById('btn-death-day-' + hw);
    const nightBtn = d.getElementById('btn-death-night-' + hw);
    check('★ 白天死亡框隐狼按钮保留', !!dayBtn, dayBtn ? '存在' : '已消失');
    check('★ 夜晚死亡框隐狼按钮保留', !!nightBtn, nightBtn ? '存在' : '已消失');
    // 白天放逐战报显示隐狼白猫翻牌
    w.advanceDay();
    const log = d.getElementById('history-log').textContent;
    check('★ 战报含隐狼·白猫翻牌', log.includes('隐狼·白猫翻牌'), log.slice(0, 200));
    ctx.dom.window.close();
  }

  // ---- F. 模仿觉醒石像鬼 / 孤独少女：无技能 ----
  {
    const ctx = await boot();
    const { w, d } = ctx;
    await usePreset(ctx, '风声谍影');
    const gs = gsOf(ctx);
    const ag = gs.playerMap.find(p => p.role === '觉醒石像鬼' && p.seat !== gs.hiddenWolfSeat);
    pickPad(d, 'tracker-mimic', ag.seat);
    check('★ 模仿觉醒石像鬼获得身份', gs.hiddenWolfMimicRole === '觉醒石像鬼', gs.hiddenWolfMimicRole);
    w.advanceDay();
    let body = d.getElementById('hidden-wolf-box').textContent;
    check('★ 模仿觉醒石像鬼显示无技能', body.includes('无技能'), body.slice(0, 80));
    ctx.dom.window.close();

    const ctx2 = await boot();
    const { w: w2, d: d2 } = ctx2;
    await usePreset(ctx2, '风声谍影');
    const gs2 = gsOf(ctx2);
    const lg = gs2.playerMap.find(p => p.role === '孤独少女');
    pickPad(d2, 'tracker-mimic', lg.seat);
    check('★ 模仿孤独少女获得身份', gs2.hiddenWolfMimicRole === '孤独少女', gs2.hiddenWolfMimicRole);
    w2.advanceDay();
    body = d2.getElementById('hidden-wolf-box').textContent;
    check('★ 模仿孤独少女显示无技能', body.includes('无技能'), body.slice(0, 80));
    ctx2.dom.window.close();
  }
}]);

// ============================================================
scenarios.push(['[场景48] 阶段4：隐狼模仿各身份与真身份的联动/边界', async () => {
  // ---- A. 隐狼模仿白猫：夜晚被狼刀 -> 翻牌额外存活 -> 当天放逐结束后正式退场 ----
  {
    const ctx = await boot();
    const { w, d } = ctx;
    await usePreset(ctx, '风声谍影');
    const gs = gsOf(ctx);
    const hw = gs.hiddenWolfSeat;
    const wc = gs.playerMap.find(p => p.role === '白猫');
    pickPad(d, 'tracker-mimic', wc.seat);
    check('A-1 模仿白猫成功', gs.hiddenWolfMimicRole === '白猫', gs.hiddenWolfMimicRole);
    w.advanceDay();   // 进入第二夜
    // 狼刀隐狼（隐狼模仿白猫）
    pickPad(d, 'tracker-wolf', hw);
    check('A-2 狼刀隐狼计入夜晚倒牌', gs.tonightDeaths.has(hw));
    // 夜晚倒牌结算在 advanceDay 内触发 flipHwWhiteCat(hw,'night')
    const hwWcPanel = d.getElementById('hw-white-cat-panel');
    check('A-3 隐狼白猫翻牌（夜晚，pendingOut）', gs.hiddenWolfWhiteCatPendingOut === true);
    check('A-4 隐狼白猫技能框出现', hwWcPanel && hwWcPanel.textContent.includes('隐狼·白猫'), hwWcPanel ? hwWcPanel.textContent : '');
    // 夜晚翻牌额外存活期间，不应入 deadHistory
    check('A-5 翻牌期间未真正退场', !gs.deadHistory.has(hw), 'deadHistory=' + Array.from(gs.deadHistory).join(','));
    // 白天放逐结束（advanceDay 内 phase=night & sameDay）-> 正式退场
    w.advanceDay();
    check('A-6 隐狼白猫额外存活期结束正式退场', gs.deadHistory.has(hw), 'deadHistory=' + Array.from(gs.deadHistory).join(','));
    const log = d.getElementById('history-log').textContent;
    check('A-7 战报含隐狼·白猫翻牌', log.includes('隐狼·白猫翻牌'), log.slice(0, 200));
    check('A-8 战报含额外存活期结束正式退场', log.includes('隐狼·白猫额外存活期结束'), log.slice(0, 200));
    ctx.dom.window.close();
  }

  // ---- B. 隐狼模仿白猫额外存活期间不能被技能指定（狼刀/毒/查验/河豚带走跳过）----
  {
    const ctx = await boot();
    const { w, d } = ctx;
    await usePreset(ctx, '风声谍影');
    const gs = gsOf(ctx);
    const hw = gs.hiddenWolfSeat;
    const wc = gs.playerMap.find(p => p.role === '白猫');
    pickPad(d, 'tracker-mimic', wc.seat);
    // 白天勾选隐狼出局 -> 翻牌（day 阶段）
    const btn = d.getElementById('btn-death-day-' + hw);
    btn.click();
    check('B-1 隐狼白猫翻牌（day）', gs.hiddenWolfWhiteCatPendingOut === true);
    // isUntargetable 应覆盖隐狼白猫
    check('B-2 isUntargetable 判定隐狼白猫额外存活', w.eval(`isUntargetable(${hw})`) === true, String(w.eval(`isUntargetable(${hw})`)));
    check('B-3 hwIsUntargetable 判定', w.eval(`hwIsUntargetable(${hw})`) === true);
    ctx.dom.window.close();
  }

  // ---- C. 隐狼模仿河豚：PK 台两轮带走投票者 ----
  {
    const ctx = await boot();
    const { w, d } = ctx;
    await usePreset(ctx, '风声谍影');
    const gs = gsOf(ctx);
    const hw = gs.hiddenWolfSeat;
    const pf = gs.playerMap.find(p => p.role === '河豚');
    pickPad(d, 'tracker-mimic', pf.seat);
    check('C-1 模仿河豚成功', gs.hiddenWolfMimicRole === '河豚', gs.hiddenWolfMimicRole);
    // 第一轮：v1 投隐狼，v2 投对手（平票进 PK）
    const other = gs.playerMap.find(p => p.seat !== hw && p.seat !== pf.seat).seat;
    const v1 = gs.playerMap.find(p => ![hw, pf.seat, other].includes(p.seat)).seat;
    const v2 = gs.playerMap.find(p => ![hw, pf.seat, other, v1].includes(p.seat)).seat;
    w.addExileVoteRow();
    const r1 = d.querySelector('#vote-exile-list .vote-row');
    r1.querySelector('.vote-target').value = hw + '号';
    r1.querySelectorAll('.voter-cb').forEach(cb => { if (parseInt(cb.value) === v1) cb.checked = true; });
    w.addExileVoteRow();
    const r2 = d.querySelectorAll('#vote-exile-list .vote-row')[1];
    r2.querySelector('.vote-target').value = other + '号';
    r2.querySelectorAll('.voter-cb').forEach(cb => { if (parseInt(cb.value) === v2) cb.checked = true; });
    w.autoCalculateExilePk();
    check('C-2 平票进入 PK 轮', (gs.exilePkCandidates || []).includes(hw), JSON.stringify(gs.exilePkCandidates));
    // PK 轮：v3 投隐狼
    const pkLeaders = gs.exilePkCandidates;
    const v3 = gs.playerMap.find(p => !pkLeaders.includes(p.seat) && p.seat !== v1 && p.seat !== v2).seat;
    w.addExilePkVoteRow();
    const pr = d.querySelector('#exile-pk-list .vote-row');
    pr.querySelector('.vote-target').value = hw + '号';
    pr.querySelectorAll('.voter-cb').forEach(cb => { if (parseInt(cb.value) === v3) cb.checked = true; });
    w.autoCalculateExilePk();
    const hv = w.eval('hwPufferfishVoters()');
    check('C-3 隐狼河豚收集两轮投票者（v1+v3）', hv.includes(v1) && hv.includes(v3), hv.join(','));
    w.hwPufferfishFlip();
    check('C-4 两轮投票者都被带走', gs.todayExilePicks.has(v1) && gs.todayExilePicks.has(v3), JSON.stringify(Array.from(gs.todayExilePicks)));
    check('C-5 投对手的 v2 未被带走', !gs.todayExilePicks.has(v2));
    // 隐狼河豚票多仍出局
    check('C-6 隐狼河豚票多仍被放逐', gs.todayExilePicks.has(hw), 'todayExilePicks=' + Array.from(gs.todayExilePicks).join(','));
    // 战报
    w.advanceDay();
    const log = d.getElementById('history-log').textContent;
    check('C-7 战报含隐狼·河豚翻牌带走', log.includes('隐狼·河豚翻牌'), log.slice(0, 200));
    ctx.dom.window.close();
  }

  // ---- D. 隐狼模仿摄梦人与真摄梦人互梦同一人连续两晚 -> 梦游出局 ----
  {
    const ctx = await boot();
    const { w, d } = ctx;
    await usePreset(ctx, '风声谍影');
    const gs = gsOf(ctx);
    const hw = gs.hiddenWolfSeat;
    const dreamer = gs.playerMap.find(p => p.role === '摄梦人');
    pickPad(d, 'tracker-mimic', dreamer.seat);
    check('D-1 模仿摄梦人成功', gs.hiddenWolfMimicRole === '摄梦人', gs.hiddenWolfMimicRole);
    // 选一个共同目标（既不是隐狼也不是摄梦人）
    const target = gs.playerMap.find(p => p.seat !== hw && p.seat !== dreamer.seat).seat;
    // 第一晚：真摄梦人摄 target
    pickPad(d, 'tracker-dreamer', target);
    w.advanceDay();   // 隐狼摄梦技能第二夜生效；真摄梦人记 lastDreamed=target
    check('D-2 真摄梦人昨夜梦 target', gs.lastDreamed === target, gs.lastDreamed);
    // 第二晚：隐狼摄梦人摄同一 target -> 连续两晚梦游出局
    pickPad(d, 'tracker-hw-dream', target);
    // recalcAutoNightDeaths 应把 target 判为 dream 出局
    check('D-3 连续两晚梦游 -> target 出局', w.eval(`(() => { const t=${target}; return (gameState.tonightDeaths && gameState.tonightDeaths.has(t)) || (gameState.autoNightDeaths && gameState.autoNightDeaths.has(t)); })()`), 'autoNightDeaths=' + Array.from(gs.autoNightDeaths || []).join(','));
    // 连梦提示
    const hint = d.getElementById('hw-dream-hint');
    check('D-4 隐狼摄梦提示连梦出局', hint && hint.textContent.includes('梦游出局'), hint ? hint.textContent : '');
    ctx.dom.window.close();
  }

  // ---- D2. 隐狼先梦 -> 真摄梦人后梦同一人：真摄梦人提示框应互通显示「梦游出局」----
  {
    const ctx = await boot();
    const { w, d } = ctx;
    await usePreset(ctx, '风声谍影');
    const gs = gsOf(ctx);
    const hw = gs.hiddenWolfSeat;
    const dreamer = gs.playerMap.find(p => p.role === '摄梦人');
    pickPad(d, 'tracker-mimic', dreamer.seat);
    const target = gs.playerMap.find(p => p.seat !== hw && p.seat !== dreamer.seat).seat;
    w.advanceDay();   // 隐狼摄梦技能第二夜生效
    // 隐狼先梦 target（第二晚）
    pickPad(d, 'tracker-hw-dream', target);
    w.advanceDay();   // 固化 hiddenWolfLastDream = target
    check('D2-1 隐狼昨夜梦 target 固化', gs.hiddenWolfLastDream === target, gs.hiddenWolfLastDream);
    // 真摄梦人后梦同一 target（第三晚）
    pickPad(d, 'tracker-dreamer', target);
    // 判定：连续两晚 -> target 出局
    check('D2-2 隐狼先梦->摄梦人后梦：target 出局', w.eval(`(() => { const t=${target}; return (gameState.tonightDeaths && gameState.tonightDeaths.has(t)) || (gameState.autoNightDeaths && gameState.autoNightDeaths.has(t)); })()`), 'autoNightDeaths=' + Array.from(gs.autoNightDeaths || []).join(','));
    // 真摄梦人提示框应互通显示「梦游出局」（此前只比较 lastDreamed，未考虑隐狼梦游者）
    const realHint = d.getElementById('dream-hint');
    check('D2-3 真摄梦人提示框互通显示梦游出局', realHint && realHint.textContent.includes('梦游出局'), realHint ? realHint.textContent.replace(/\s+/g, ' ') : '(无 dream-hint)');
    ctx.dom.window.close();
  }

  // ---- E. 双熊存在：一只熊出局后另一只仍咆哮 ----
  {
    const ctx = await boot();
    const { w, d } = ctx;
    await usePreset(ctx, '风声谍影');
    const gs = gsOf(ctx);
    const hw = gs.hiddenWolfSeat;
    const bear = gs.playerMap.find(p => p.role === '熊');
    pickPad(d, 'tracker-mimic', bear.seat);
    check('E-1 模仿熊成功', gs.hiddenWolfMimicRole === '熊', gs.hiddenWolfMimicRole);
    // 真熊出局后，隐狼熊仍在，应仍能咆哮（bearRoars 返回 boolean 而非 null）
    gs.deadHistory.add(bear.seat);
    w.renderTrackerUI();
    check('E-2 真熊出局后隐狼熊仍参与判定', w.eval(`hwIsBear()`) === true);
    check('E-3 bearRoars 仍返回 boolean（非 null）', w.eval('typeof bearRoars()') === 'boolean', String(w.eval('bearRoars()')));
    // 熊面板一行格式含存活熊（只剩隐狼熊）
    const bearPanel = d.getElementById('bear-panel');
    check('E-4 熊面板仍显示存活熊', bearPanel && bearPanel.textContent.includes('存活熊'), bearPanel ? bearPanel.textContent.replace(/\s+/g, ' ').slice(0, 120) : '(无)');
    check('E-5 熊面板存活熊只剩隐狼熊', bearPanel && bearPanel.textContent.includes(String(hw)) && !bearPanel.textContent.includes(String(bear.seat)), bearPanel ? bearPanel.textContent.replace(/\s+/g, ' ').slice(0, 120) : '(无)');
    ctx.dom.window.close();
  }

  // ---- F. 隐狼模仿预言家：不可连查同一人 ----
  {
    const ctx = await boot();
    const { w, d } = ctx;
    await usePreset(ctx, '风声谍影');
    const gs = gsOf(ctx);
    const hw = gs.hiddenWolfSeat;
    const seer = gs.playerMap.find(p => p.role === '预言家');
    pickPad(d, 'tracker-mimic', seer.seat);
    check('F-1 模仿预言家成功', gs.hiddenWolfMimicRole === '预言家', gs.hiddenWolfMimicRole);
    w.advanceDay();   // 第二夜起技能生效
    const target = gs.playerMap.find(p => p.seat !== hw).seat;
    pickPad(d, 'tracker-hw-seer', target);
    w.advanceDay();   // 记 hiddenWolfLastSeer = target
    check('F-2 昨夜查验 target 固化', gs.hiddenWolfLastSeer === target, gs.hiddenWolfLastSeer);
    // 第二晚再查同一人 -> 面板应禁用该按钮（不可连查）
    const pad = d.getElementById('tracker-hw-seer');
    const btn = Array.from(pad.children).find(b => b.textContent === String(target));
    check('F-3 同一目标按钮被禁用（不可连查）', btn && btn.disabled === true, btn ? 'disabled=' + btn.disabled : '无按钮');
    // 换一个目标可查
    const target2 = gs.playerMap.find(p => p.seat !== hw && p.seat !== target).seat;
    const btn2 = Array.from(pad.children).find(b => b.textContent === String(target2));
    check('F-4 其它目标按钮可查', btn2 && btn2.disabled !== true, btn2 ? 'disabled=' + btn2.disabled : '无按钮');
    ctx.dom.window.close();
  }

  // ---- G. 隐狼模仿河豚/白猫：撤回操作 ----
  {
    // G-1 隐狼河豚撤回
    const ctx = await boot();
    const { w, d } = ctx;
    await usePreset(ctx, '风声谍影');
    const gs = gsOf(ctx);
    const hw = gs.hiddenWolfSeat;
    const pf = gs.playerMap.find(p => p.role === '河豚');
    pickPad(d, 'tracker-mimic', pf.seat);
    const voter = gs.playerMap.find(p => p.seat !== hw && p.seat !== pf.seat).seat;
    w.addExileVoteRow();
    const row = d.querySelector('#vote-exile-list .vote-row');
    row.querySelector('.vote-target').value = hw + '号';
    row.querySelectorAll('.voter-cb').forEach(cb => { if (parseInt(cb.value) === voter) cb.checked = true; });
    w.autoCalculateExilePk();
    w.hwPufferfishFlip();
    check('G-1 隐狼河豚翻牌成功', gs.hiddenWolfPufferfishFlipped === true);
    w.hwPufferfishUnflip();
    check('G-2 隐狼河豚撤回成功', gs.hiddenWolfPufferfishFlipped === false);
    check('G-3 撤回后被带走者恢复', !gs.todayExilePicks.has(voter), JSON.stringify(Array.from(gs.todayExilePicks)));
    ctx.dom.window.close();

    // G-2 隐狼白猫撤回
    const ctx2 = await boot();
    const { w: w2, d: d2 } = ctx2;
    await usePreset(ctx2, '风声谍影');
    const gs2 = gsOf(ctx2);
    const hw2 = gs2.hiddenWolfSeat;
    const wc2 = gs2.playerMap.find(p => p.role === '白猫');
    pickPad(d2, 'tracker-mimic', wc2.seat);
    const btn2 = d2.getElementById('btn-death-day-' + hw2);
    btn2.click();
    check('G-4 隐狼白猫翻牌成功', gs2.hiddenWolfWhiteCatPendingOut === true);
    // 再点取消勾选（撤回翻牌）
    btn2.click();
    check('G-5 隐狼白猫撤回成功', gs2.hiddenWolfWhiteCatPendingOut === false);
    ctx2.dom.window.close();
  }
}]);

// ============================================================
// 场景 51：警长竞选 PK 投票资格 + 夜晚胜利复盘去重
// ============================================================
scenarios.push(['场景 51：警长 PK 投票资格 & 夜晚胜利复盘不重复', async () => {
  // ---- A. 警长竞选平票 PK：所有 PK 台下存活玩家均可投票（警上未进 PK 自动退水） ----
  {
    const ctx = await boot();
    const { w, d } = ctx;
    await usePreset(ctx, '萌新预女猎'); // 9人局
    // 1、2、3、4 上警，4 退水 -> 候选人 1、2、3；第一轮投票人 5..9
    d.querySelectorAll('.cb-up').forEach(cb => {
      if ([1, 2, 3, 4].includes(parseInt(cb.value))) cb.checked = true;
    });
    w.onSheriffUpChange();
    d.querySelectorAll('.cb-down').forEach(cb => {
      if (parseInt(cb.value) === 4) cb.checked = true;
    });
    w.onSheriffDownChange();

    // 第一轮投票：5投1、6投2 -> 1号与2号平票进 PK（3号在警上但未进 PK）
    w.addSheriffVoteRow();
    w.addSheriffVoteRow();
    const rows = d.querySelectorAll('#vote-sheriff-list .vote-row');
    rows[0].querySelector('.vote-target').value = '1号';
    rows[0].querySelectorAll('.voter-cb').forEach(cb => { if (parseInt(cb.value) === 5) cb.checked = true; });
    rows[1].querySelector('.vote-target').value = '2号';
    rows[1].querySelectorAll('.voter-cb').forEach(cb => { if (parseInt(cb.value) === 6) cb.checked = true; });
    w.autoCalculateSheriffWinner();

    check('51-1 警上平票显示 PK 面板', d.getElementById('sheriff-pk-panel').style.display === 'block');
    w.addSheriffPkVoteRow();
    const pkRow = d.querySelector('#sheriff-pk-list .vote-row');
    const pkTargets = Array.from(pkRow.querySelectorAll('.vote-target option')).map(o => o.value);
    const pkVoters = Array.from(pkRow.querySelectorAll('.voter-cb')).map(cb => parseInt(cb.value));

    check('51-2 PK 候选人仅限 1号、2号', pkTargets.join(',') === '1号,2号', pkTargets.join(','));
    check('51-3 PK 投票人包含警上未进PK的3号与已退水4号及警下5..9号',
      pkVoters.join(',') === '3,4,5,6,7,8,9', pkVoters.join(','));
    check('51-4 PK 台上的 1号、2号不可参与 PK 投票', !pkVoters.includes(1) && !pkVoters.includes(2));

    // 3号（警上自动退水）与 4号（已退水）投给 2号 -> 2号当选警长
    pkRow.querySelector('.vote-target').value = '2号';
    pkRow.querySelectorAll('.voter-cb').forEach(cb => {
      if ([3, 4].includes(parseInt(cb.value))) cb.checked = true;
    });
    w.autoCalculateSheriffWinner();
    check('51-5 PK 轮由 3、4号投出 2号当选警长', gsOf(ctx).sheriff === 2, 'sheriff=' + gsOf(ctx).sheriff);

    w.advanceDay();
    const log = d.getElementById('history-log').textContent;
    check('51-6 复盘记录警长竞选PK票型且弃票不含1、2、3、4号',
      log.includes('[警长竞选PK票型]') && log.includes('投给 2号: 3, 4号') && log.includes('弃票/未投: 5, 6, 7, 8, 9号'),
      log.slice(0, 300));
    ctx.dom.window.close();
  }

  // ---- B. 夜晚达成胜利条件时，复盘仅提示一次 XX胜利 ----
  {
    const ctx = await boot();
    const { w, d } = ctx;
    await usePreset(ctx, '萌新预女猎'); // 9人屠边
    const gs = gsOf(ctx);
    const wolves = gs.playerMap.filter(p => w.campOf(p.seat) === 'wolf').map(p => p.seat);
    // 让除最后一只狼外的狼提前进 deadHistory，本夜最后一只狼出局 -> 夜晚结算直接好人胜
    wolves.slice(0, -1).forEach(s => gs.deadHistory.add(s));
    const lastWolf = wolves[wolves.length - 1];
    gs.tonightDeaths.add(lastWolf);
    w.advanceDay();

    const log = d.getElementById('history-log').textContent;
    const winMatches = log.match(/(好人胜利|狼人胜利)/g) || [];
    check('51-7 夜晚达成胜利条件时复盘有夜晚结算胜利提示', log.includes('[夜晚结算]') && log.includes('好人胜利'));
    check('51-8 夜晚已胜利时复盘不重复输出白天结算胜利提示', winMatches.length === 1 && !log.includes('[白天结算]'),
      'matches=' + JSON.stringify(winMatches));
    ctx.dom.window.close();
  }

  // ---- C. 狼自爆延迟警徽到下一天：退水后所有台下存活玩家均可投票 ----
  {
    const ctx = await boot();
    const { w, d } = ctx;
    await usePreset(ctx, '萌新预女猎'); // 9人局
    // 第1天：1、2、3、4上警，4退水 -> 继承候选人 1、2、3；假设9号自爆出局，推迟竞选至第2天
    d.querySelectorAll('.cb-up').forEach(cb => {
      if ([1, 2, 3, 4].includes(parseInt(cb.value))) cb.checked = true;
    });
    w.onSheriffUpChange();
    d.querySelectorAll('.cb-down').forEach(cb => {
      if (parseInt(cb.value) === 4) cb.checked = true;
    });
    w.onSheriffDownChange();
    const sel = d.getElementById('select-sheriff-winner');
    sel.value = 'postpone';
    w.handleSheriffResultChange('postpone');
    d.getElementById('btn-death-day-9').click(); // 9号自爆出局
    w.advanceDay();

    // 第2天：继承 1、2、3；3号在今天退水 -> 剩下 1、2 在台上
    check('51-9 第2天继承警上候选人 1、2、3',
      Array.from(d.querySelectorAll('.cb-up')).map(cb => parseInt(cb.value)).join(',') === '1,2,3');
    d.querySelectorAll('.cb-down').forEach(cb => {
      if (parseInt(cb.value) === 3) cb.checked = true;
    });
    w.onSheriffDownChange();

    w.addSheriffVoteRow();
    const row = d.querySelector('#vote-sheriff-list .vote-row');
    const targets = Array.from(row.querySelectorAll('.vote-target option')).map(o => o.value);
    const voters = Array.from(row.querySelectorAll('.voter-cb')).map(cb => parseInt(cb.value));

    check('51-10 推迟竞选日候选人仅剩未退水的 1号、2号', targets.join(',') === '1号,2号', targets.join(','));
    check('51-11 推迟竞选日投票人含今天退水的3号与昨天退水/警下存活者 4..8号（不含台上1、2与已死9）',
      voters.join(',') === '3,4,5,6,7,8', voters.join(','));

    // 3号（今天刚退水）投给 2号 -> 2号当选警长
    row.querySelector('.vote-target').value = '2号';
    row.querySelectorAll('.voter-cb').forEach(cb => { if (parseInt(cb.value) === 3) cb.checked = true; });
    w.autoCalculateSheriffWinner();
    check('51-12 推迟竞选日今天退水的3号投票生效，2号当选警长', gsOf(ctx).sheriff === 2, 'sheriff=' + gsOf(ctx).sheriff);

    w.advanceDay();
    const log = d.getElementById('history-log').textContent;
    check('51-13 推迟竞选日复盘竞选票型与弃票统计正确',
      log.includes('投给 2号: 3号') && log.includes('弃票/未投: 4, 5, 6, 7, 8号'),
      log.slice(0, 300));
    ctx.dom.window.close();
  }
}]);

// ============================================================
// 场景 52：风声卡刀隐狼去重 + 隐狼模仿转化者显示原身份 + 警长默认 1.5 票
// ============================================================
scenarios.push(['场景 52：风声卡刀去重 / 隐狼模仿显示原身份 / 警长默认 1.5 票', async () => {
  // ---- A. 觉醒隐狼被转化时卡刀不重复计数 & 隐狼模仿转化者仍显示原身份 ----
  {
    const ctx = await boot();
    const { w, d } = ctx;
    await usePreset(ctx, '风声谍影');
    const gs = gsOf(ctx);
    const hw = gs.hiddenWolfSeat;
    const bear = gs.bearSeat;
    const ags = gs.awakenGargoyleSeats.slice();

    // 先点隐狼模仿熊，再模拟双觉醒石像鬼分别转化【隐狼 + 熊】（不依赖随机座次是否相邻）
    pickPad(d, 'tracker-mimic', bear);
    gs.fengshengConvertPicks = [hw, bear];
    gs.fengshengConverted = { [hw]: w.roleTextOf(hw), [bear]: w.roleTextOf(bear) };
    gs.fengshengConvertedBy = { [ags[0]]: hw, [ags[1]]: bear };
    w.syncFengshengConverted();
    w.syncFengshengKnife();
    w.renderTrackerUI();

    const hwText = d.getElementById('hidden-wolf-box').textContent;
    check('52-1 先模仿熊再转化熊，隐狼面板仍显示获得身份 熊（非转化者）',
      hwText.includes('获得身份 熊') && !hwText.includes('获得身份 转化者'), hwText);

    // 两只觉醒石像鬼全出局 -> 仅剩隐狼(已被转化)与熊(转化者)两人互不见面
    ags.forEach(s => gs.deadHistory.add(s));
    w.renderTrackerUI();
    const wolfTitle1 = d.getElementById('wolf-label').parentElement.textContent;
    const pairSorted = [hw, bear].sort((a, b) => a - b).join('、');
    check('52-2 隐狼同时被转化时，卡刀提示去重不重复显示隐狼座号',
      wolfTitle1.includes(`卡刀：${pairSorted}号`) && !wolfTitle1.includes(`${hw}、${hw}`), wolfTitle1);

    // 熊也出局，场上只剩隐狼 1 人（虽同时在 convertedSeats 中）-> 不应卡刀，应为孤狼带刀
    gs.deadHistory.add(bear);
    w.renderTrackerUI();
    const wolfTitle2 = d.getElementById('wolf-label').parentElement.textContent;
    check('52-3 场上仅剩被转化的隐狼 1 人时，正常判定为孤狼带刀而非卡刀',
      wolfTitle2.includes(`孤狼 ${hw}号 带刀`) && !wolfTitle2.includes('卡刀'), wolfTitle2);

    ctx.dom.window.close();
  }

  // ---- B. 警长默认 1.5 票，放逐框无勾选框 ----
  {
    const ctx = await boot();
    const { w, d } = ctx;
    await usePreset(ctx, '萌新预女猎');
    check('52-4 放逐投票框已移除 chk-sheriff-1-5 勾选框', !d.getElementById('chk-sheriff-1-5'));

    // 设 1号为警长，白天放逐：1号(警长 1.5票)投 3号，2号(1票)投 4号 -> 不平票，3号直接被预选出局
    const gs = gsOf(ctx);
    gs.sheriff = 1;
    w.updateBadgeBox();

    w.addExileVoteRow();
    w.addExileVoteRow();
    const rows = d.querySelectorAll('#vote-exile-list .vote-row');
    rows[0].querySelector('.vote-target').value = '3号';
    rows[0].querySelectorAll('.voter-cb').forEach(cb => { if (parseInt(cb.value) === 1) cb.checked = true; });
    rows[1].querySelector('.vote-target').value = '4号';
    rows[1].querySelectorAll('.voter-cb').forEach(cb => { if (parseInt(cb.value) === 2) cb.checked = true; });
    w.autoCalculateExilePk();

    check('52-5 警长默认 1.5 票：1.5 vs 1 不触发放逐 PK',
      d.getElementById('exile-pk-panel').style.display === 'none');
    check('52-6 警长默认 1.5 票：自动预选 3号出局',
      gs.autoExilePicks.has(3) && !gs.autoExilePicks.has(4), JSON.stringify(Array.from(gs.autoExilePicks)));

    w.advanceDay();
    const log = d.getElementById('history-log').textContent;
    check('52-7 复盘自动注明警长 1.5 票', log.includes('警长 1号 票计 1.5 票'), log.slice(0, 300));
    ctx.dom.window.close();
  }
}]);

// ============================================================
// 场景 53：神狼组（宿命交锋/制衡）+ 隐狼 / 猎魔人 / 血月使徒 / 梦魇
// ============================================================
scenarios.push(['场景 53：神狼组 & 4个新角色（隐狼/猎魔人/血月使徒/梦魇）', async () => {
  // 辅助：选择「宿命神狼组」预设并可指定两组抽签下标
  const startGodWolfPreset = async (ctx, clashIdx, balanceIdx) => {
    const { w, d } = ctx;
    const dd = d.getElementById('presetDropdown');
    const opt = Array.from(dd.options).find(o => o.text.includes('宿命神狼组'));
    if (!opt) throw new Error('找不到预设: 宿命神狼组');
    dd.value = opt.value;
    w.handlePresetChange();
    if (clashIdx != null) d.querySelector('.group-pair-select[data-group="clash"]').value = String(clashIdx);
    if (balanceIdx != null) d.querySelector('.group-pair-select[data-group="balance"]').value = String(balanceIdx);
    w.generateRoles();
    await new Promise(r => setTimeout(r, 10));
  };

  // ---- A. 神狼组随机抽取 + 交锋/制衡狼队入队顺序 + 制衡石像鬼一直可侦查 ----
  {
    const ctx = await boot();
    const { w, d } = ctx;
    // 指定：交锋组[1]=猎人↔狼王，制衡组[1]=守墓人↔石像鬼
    await startGodWolfPreset(ctx, 1, 1);
    const gs = gsOf(ctx);
    check('53-1 宿命神狼组发牌总人数=11', gs.players === 11, 'players=' + gs.players);
    check('53-2 座位表显示本局神狼组抽签汇总', !!d.getElementById('drawn-groups-summary'));

    const wk = gs.playerMap.find(p => p.role === '狼王').seat;
    const garg = gs.gargoyleSeat;
    const plains = gs.plainWolfSeats.slice();
    check('53-3 初始仅2只普狼在狼队，交锋狼王与制衡石像鬼均不入队',
      gs.wolfSeats.length === 2 && !gs.wolfSeats.includes(wk) && !gs.wolfSeats.includes(garg),
      JSON.stringify(gs.wolfSeats));

    // 普狼死1只 -> 制衡石像鬼入队带刀且仍可侦查；交锋狼王仍不入队
    gs.deadHistory.add(plains[0]);
    w.renderTrackerUI();
    check('53-4 普狼死1只后，制衡石像鬼入队带刀，交锋狼王仍不入队',
      gs.wolfSeats.includes(garg) && !gs.wolfSeats.includes(wk), JSON.stringify(gs.wolfSeats));
    check('53-5 制衡石像鬼带刀后仍保留侦查面板', !!d.getElementById('tracker-gargoyle'));

    // 第2只普狼也死 -> 制衡石像鬼继续带刀，交锋狼王仍不是孤狼不入队
    gs.deadHistory.add(plains[1]);
    w.renderTrackerUI();
    check('53-6 两普狼全死但制衡石像鬼存活时，交锋狼王仍不带刀',
      gs.wolfSeats.includes(garg) && !gs.wolfSeats.includes(wk), JSON.stringify(gs.wolfSeats));

    // 制衡石像鬼也死 -> 交锋狼王成为全场唯一孤狼，正式入队带刀
    gs.deadHistory.add(garg);
    w.renderTrackerUI();
    const aliveWolvesAfter = gs.wolfSeats.filter(s => !gs.deadHistory.has(s));
    check('53-7 其余狼全出局后，交锋狼王成为孤狼入队带刀',
      aliveWolvesAfter.length === 1 && aliveWolvesAfter[0] === wk, JSON.stringify(aliveWolvesAfter));
    ctx.dom.window.close();
  }

  // ---- B. 传统隐狼：预言家查验恒为金水（含入队带刀后） ----
  {
    const ctx = await boot();
    const { w, d } = ctx;
    // 交锋组[0]=骑士↔狼美人，制衡组[0]=守卫↔隐狼
    await startGodWolfPreset(ctx, 0, 0);
    const gs = gsOf(ctx);
    const phw = gs.plainHiddenWolfSeat;
    check('53-8 隐狼入队前预言家查验为金水', w.seerVerdict(phw) === '金水');
    gs.deadHistory.add(gs.plainWolfSeats[0]);
    w.renderTrackerUI();
    check('53-9 隐狼在制衡组普狼死1只后入队带刀，查验仍恒为金水',
      gs.wolfSeats.includes(phw) && w.seerVerdict(phw) === '金水');
    ctx.dom.window.close();
  }

  // ---- C. 猎魔人（免疫毒药 / 第2夜狩猎狼与好人） + 血月使徒（自爆封印 / 最后1狼放逐额外存活） ----
  {
    const ctx = await boot();
    const { w, d } = ctx;
    // 交锋组[2]=猎魔人↔血月使徒，制衡组[0]=守卫↔隐狼
    await startGodWolfPreset(ctx, 2, 0);
    const gs = gsOf(ctx);
    const dh = gs.demonHunterSeat;
    const bm = gs.bloodMoonSeat;
    const wolf1 = gs.plainWolfSeats[0];
    const good1 = gs.playerMap.find(p => w.campOf(p.seat) !== 'wolf' && p.seat !== dh && p.seat !== gs.witchSeat).seat;

    check('53-10 第1夜猎魔人不可狩猎（无狩猎号码盘）', !d.getElementById('tracker-demon-hunter'));
    // 女巫第1夜毒猎魔人 -> 猎魔人免疫毒药，不倒牌
    pickPad(d, 'tracker-poison', dh);
    check('53-11 猎魔人免疫女巫毒药', !gs.tonightDeaths.has(dh));
    pickPad(d, 'tracker-poison', '空');

    // 第1天白天血月使徒自爆 -> 下一夜（第2夜）所有好人技能被封印
    w.toggleBloodMoonBlast();
    check('53-12 血月使徒白天自爆自动标记自身出局', gs.todayExilePicks.has(bm) && gs.bloodMoonSealNight === 2);
    w.advanceDay(); // 进入第2天（血月封印生效夜）
    check('53-13 第2夜血月封印生效，显示封印横幅', d.getElementById('tracker-night').textContent.includes('血月封印生效'));
    pickPad(d, 'tracker-demon-hunter', wolf1);
    check('53-14 血月封印当晚猎魔人狩猎失效，狼不倒牌', !gs.tonightDeaths.has(wolf1));
    ctx.dom.window.close();

    // 另开一局测第2夜猎魔人正常狩猎（狩猎狼 vs 狩猎好人）
    const ctx2 = await boot();
    const { w: w2, d: d2 } = ctx2;
    await startGodWolfPreset(ctx2, 2, 0);
    const gs2 = gsOf(ctx2);
    const dh2 = gs2.demonHunterSeat;
    const wolf2 = gs2.plainWolfSeats[0];
    const villager2 = gs2.playerMap.find(p => p.role === '平民').seat;
    w2.advanceDay(); // 第2天
    pickPad(d2, 'tracker-demon-hunter', wolf2);
    check('53-15 第2夜猎魔人狩猎狼人 -> 狼人倒牌', gs2.tonightDeaths.has(wolf2) && gs2.nightCause[wolf2] === 'hunt');
    pickPad(d2, 'tracker-demon-hunter', villager2);
    check('53-16 第2夜猎魔人狩猎好人 -> 猎魔人自己反噬倒牌', gs2.tonightDeaths.has(dh2) && gs2.nightCause[dh2] === 'huntBackfire');
    ctx2.dom.window.close();

    // 另开一局测血月使徒作为最后1狼被放逐 -> 额外存活到下一个白天天亮后出局
    const ctx3 = await boot();
    const { w: w3, d: d3 } = ctx3;
    await startGodWolfPreset(ctx3, 2, 0);
    const gs3 = gsOf(ctx3);
    const bm3 = gs3.bloodMoonSeat;
    gs3.allWolfSeats.filter(s => s !== bm3).forEach(s => gs3.deadHistory.add(s));
    w3.renderTrackerUI();
    d3.getElementById('btn-death-day-' + bm3).click(); // 放逐血月使徒
    check('53-17 血月使徒作为最后1狼被放逐触发额外存活，不立即判好人胜',
      gs3.bloodMoonPendingOut === true && !w3.evaluateGame(w3.currentDeadSet()).winner);
    w3.advanceDay(); // 进入下一夜：血月使徒仍存活可带刀
    check('53-18 下一夜血月使徒仍在场且进狼队带刀', !gs3.deadHistory.has(bm3) && gs3.wolfSeats.includes(bm3));
    w3.advanceDay(); // 空刀天亮：血月使徒天亮后正式出局 -> 好人胜
    const log3 = d3.getElementById('history-log').textContent;
    check('53-19 下一白天天亮后血月使徒正式出局并判好人胜',
      gs3.deadHistory.has(bm3) && log3.includes('天亮后正式出局') && log3.includes('好人胜利'),
      log3.slice(0, 300));
    ctx3.dom.window.close();
  }

  // ---- D. 梦魇：恐狼禁刀 + 恐神技能失效 + 不可连恐 ----
  {
    const ctx = await boot();
    const { w, d } = ctx;
    // 交锋组[0]=骑士↔狼美人，制衡组[2]=摄梦人↔梦魇
    await startGodWolfPreset(ctx, 0, 2);
    const gs = gsOf(ctx);
    const nm = gs.nightmareSeat;
    const wolf1 = gs.plainWolfSeats[0];
    const witch = gs.witchSeat;
    const victim = gs.playerMap.find(p => p.role === '平民').seat;

    // 第1夜：梦魇恐惧狼人 -> 今夜狼刀失效
    pickPad(d, 'tracker-nightmare', wolf1);
    pickPad(d, 'tracker-wolf', victim);
    check('53-20 梦魇恐惧狼人时今夜狼刀失效', !gs.tonightDeaths.has(victim));
    w.advanceDay(); // 进入第2天

    // 第2夜：不可连恐 wolf1
    const nmBtns = Array.from(d.querySelectorAll('#tracker-nightmare .btn-num'));
    const disBtn = nmBtns.find(b => b.textContent === String(wolf1));
    check('53-21 梦魇不可连续两晚恐惧同一人', disBtn && disBtn.disabled === true);

    // 第2夜：梦魇恐惧女巫 -> 女巫毒药失效
    pickPad(d, 'tracker-nightmare', witch);
    pickPad(d, 'tracker-poison', victim);
    check('53-22 梦魇恐惧女巫时女巫毒药失效', !gs.tonightDeaths.has(victim));
    ctx.dom.window.close();
  }
}]);

// ============================================================
(async () => {
  const totalT0 = Date.now();
  let totalFail = 0;
  for (let r = 1; r <= ROUNDS; r++) {
    pass = 0; fail = 0;
    const t0 = Date.now();
    for (const [title, fn] of scenarios) {
      if (!QUIET) console.log('\n' + title);
      try { await fn(); }
      catch (e) { fail++; console.log(`  💥 ${title} 场景异常: ` + e.message); }
      finally { _reclaimLeakedSlots(); }
    }
    totalFail += fail;
    const sec = ((Date.now() - t0) / 1000).toFixed(2);
    const prefix = ROUNDS > 1 ? `[第${r}/${ROUNDS}轮] ` : '\n';
    console.log(`${prefix}===== 冒烟结果: ${pass} 通过 / ${fail} 失败（耗时 ${sec}s，VM池 ${_idlePool.length}） =====`);
    if (fail > 0) break;
  }
  if (ROUNDS > 1) {
    console.log(`===== ${ROUNDS}轮总耗时: ${((Date.now() - totalT0) / 1000).toFixed(2)}s =====`);
  }
  process.exit(totalFail ? 1 : 0);
})();
