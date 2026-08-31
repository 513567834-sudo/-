// Electron 环境才有 require('electron')；浏览器预览版降级为 no-op
let ipcRenderer = { send() {}, invoke() { return Promise.resolve(null); }, on() {} };
let isElectron = false;
try {
  if (typeof require === 'function') {
    ipcRenderer = require('electron').ipcRenderer;
    isElectron = true;
  }
} catch (e) { /* 浏览器预览：保持 no-op */ }

// === 禁止原生图片/文本拖拽（否则拖动宠物会拖出“复制图片”幽灵，并吞掉点击）===
document.addEventListener('dragstart', (e) => e.preventDefault());
document.addEventListener('selectstart', (e) => {
  // 仅在拖拽宠物时阻止选区，避免误选中文字；输入框内的选区不受影响
  if (pressing) e.preventDefault();
});

// === 联机/便签输入框：点击进入即让窗口可聚焦并抢键盘焦点，失焦后恢复（保证房间码能正常打字）===
// 主窗口默认 setFocusable(false) 以避免点宠物时抢走用户其它窗口焦点，
// 但副作用是输入框无法获得键盘焦点 → 这里按需临时开启。
document.addEventListener('pointerdown', (e) => {
  if (e.target.closest('input, textarea')) {
    // 显式抢焦点，确保即便窗口此前设为“不可聚焦”，点击输入框也能立刻获得焦点
    try { e.target.focus({ preventScroll: true }); } catch (_) {}
    if (isElectron) ipcRenderer.send('window-focus');
  }
}, true);
document.addEventListener('focusout', (e) => {
  if (e.target.closest('input, textarea')) {
    setTimeout(() => {
      const ae = document.activeElement;
      if (!ae || !ae.closest || !ae.closest('input, textarea')) {
        if (isElectron) ipcRenderer.send('window-focusable', false);
      }
    }, 0);
  }
});

// === DOM 元素 ===
const timeText = document.getElementById('timeText');
const progressRing = document.getElementById('progressRing');
const startBtn = document.getElementById('startBtn');
const resetBtn = document.getElementById('resetBtn');
const skipBtn = document.getElementById('skipBtn');
const workModeBtn = document.getElementById('workMode');
const breakModeBtn = document.getElementById('breakMode');
const todayCountEl = document.getElementById('todayCount');
const knight = document.getElementById('knight');
const speechBubble = document.getElementById('speechBubble');
const petContainer = document.getElementById('petContainer');
const collapseBtn = document.getElementById('collapseBtn');
const knightStage = document.getElementById('knightStage');
const titleBar = document.getElementById('titleBar');
const minimizeBtn = document.getElementById('minimizeBtn');
const closeBtn = document.getElementById('closeBtn');
const choiceBox = document.getElementById('choiceBox');
const choiceBackdrop = document.getElementById('choiceBackdrop');
const choiceClose = document.getElementById('choiceClose');
const funcPomodoro = document.getElementById('funcPomodoro');
const funcTease = document.getElementById('funcTease');
const funcHideSeek = document.getElementById('funcHideSeek');
const menuQuit = document.getElementById('menuQuit');
const knightImg = document.getElementById('knightImg');
const moodRestBtn = document.getElementById('moodRest');
const moodStudyBtn = document.getElementById('moodStudy');
const moodWorkBtn = document.getElementById('moodWork');
const moodHappyBtn = document.getElementById('moodHappy');
const moodDazeBtn = document.getElementById('moodDaze');
const moodOffworkBtn = document.getElementById('moodOffwork');
const moodMoyuBtn = document.getElementById('moodMoyu');
const moodMeetingBtn = document.getElementById('moodMeeting');
const netRoomInput = document.getElementById('netRoomInput');
const netTokenInput = document.getElementById('netTokenInput');
const netConnectBtn = document.getElementById('netConnect');
const netDisconnectBtn = document.getElementById('netDisconnect');
const netStatusEl = document.getElementById('netStatus');
const netAutoInput = document.getElementById('netAuto'); // 仅 index.html 有此框；pet.html 无 → 自动连接不会重复触发
const peekMoodEl = document.getElementById('peekMood'); // 偷窥 TA：显示房内伙伴当前心情
const peekBtn = document.getElementById('peekBtn');     // 偷窥 TA：点一下查询对方当前心情

// 提醒功能（向同房联机伙伴广播提醒）
const remindCustomToggle = document.getElementById('remindCustomToggle');
const remindCustom = document.getElementById('remindCustom');
const remindCustomInput = document.getElementById('remindCustomInput');
const remindCustomSend = document.getElementById('remindCustomSend');

// 便签
const funcMemo = document.getElementById('funcMemo');
const memoPanel = document.getElementById('memoPanel');
const memoText = document.getElementById('memoText');
const memoStatus = document.getElementById('memoStatus');
const memoCollapse = document.getElementById('memoCollapse');
const memoExportBtn = document.getElementById('memoExport');
const memoFolderBtn = document.getElementById('memoFolder');
const memoPickBtn = document.getElementById('memoPick');

// 日志（日历 + 提醒/调戏计数 + 便签整合）
const funcLog = document.getElementById('funcLog');
const logPanel = document.getElementById('logPanel');
const logCollapse = document.getElementById('logCollapse');
const calPrev = document.getElementById('calPrev');
const calNext = document.getElementById('calNext');
const calTitle = document.getElementById('calTitle');
const calGrid = document.getElementById('calGrid');
const logDate = document.getElementById('logDate');
const logCounts = document.getElementById('logCounts');
const logNote = document.getElementById('logNote');
const logStatus = document.getElementById('logStatus');
const logSummary = document.getElementById('logSummary');
const logYearBtn = document.getElementById('logYearBtn');

// 角色包
const funcChar = document.getElementById('funcChar');
const funcPeek = document.getElementById('funcPeek'); // 偷窥（已移至常用功能）
const charPanel = document.getElementById('charPanel');
const charPreviewImg = document.getElementById('charPreviewImg');
const charName = document.getElementById('charName');
const charDesc = document.getElementById('charDesc');
const charStatus = document.getElementById('charStatus');
const charCollapse = document.getElementById('charCollapse');
const charImportBtn = document.getElementById('charImport');
const charResetBtn = document.getElementById('charReset');

// 桌面层级
const layerTopBtn = document.getElementById('layerTop');
const layerClickBtn = document.getElementById('layerClick');
const layerHideBtn = document.getElementById('layerHide');

// === 配置 ===
const CIRCUMFERENCE = 480.663;
const MODES = {
  work: { minutes: 25, label: '专注', colorClass: 'work' },
  break: { minutes: 5, label: '休息', colorClass: 'break' }
};

const TIPS = {
  idle: ['准备好开始专注了吗？', '我在等你哦~', '点击我可以互动', '今天也要加油！'],
  work: ['专注中，勿扰模式开启', '小骑士陪你一起冲刺', '保持节奏，你可以的', '深呼吸，继续专注'],
  break: ['休息一下吧~', '喝口水，活动活动', '休息是为了更好地出发', '伸个懒腰'],
  complete: ['番茄完成！太棒了', '休息一下吧', '一个番茄get√', '你做到了！']
};

// 8 个心情：专属高保真形象插画 + 切换时气泡文案
// anim 字段：有真动作的透明动画 WebP（优先于静态 img 与 CSS 动画）
// packOverride：角色包对该心情的覆盖（{src} 或 {frames,fps,text}）
const DEFAULT_IMG = 'assets/knight-pet.png';
const DRAG_ANIM = 'assets/knight-drag-anim.webp';
const STRUGGLE_PHRASES = ['哎呀~别拽我！', '放我下来啦！', '我在挣扎哦~', '轻点轻点！', '要被拖走啦！'];
// 调戏动作（独立交互层，不进心情）：点一下随机播放一个真动作动画
const TEASE_ANIMS = [
  'assets/knight-tease-dodge-anim.webp',  // 弹跳躲闪：被戳后夸张弹起、左右躲闪
  'assets/knight-tease-stomp-anim.webp'   // 假装生气跺脚：叉腰跺脚、傲娇反应
];
const TEASE_ANIM_MS = 5200; // 调戏动画约 5s，定时恢复当前形象（闲置/心情）
const MOODS = {
  rest:  { cls: 'mood-rest',  emoji: '😴', text: '困了，眯一会儿~',  img: 'assets/knight-rest.png', anim: 'assets/knight-rest-anim.webp', packOverride: null },
  study: { cls: 'mood-study', emoji: '📚', text: '我在认真学习哦',  img: 'assets/knight-study.png', anim: 'assets/knight-study-anim.webp', packOverride: null },
  work:  { cls: 'mood-work',  emoji: '🖥️', text: '我在玩电脑呢~', img: 'assets/knight-playcomputer.png', anim: 'assets/knight-playcomputer-anim.webp', packOverride: null },
  happy: { cls: 'mood-happy', emoji: '😄', text: '今天心情超好！',   img: 'assets/knight-happy.png', anim: 'assets/knight-happy-anim.webp', packOverride: null },
  daze:  { cls: 'mood-daze',  emoji: '🌀', text: '在发呆…想到了什么', img: 'assets/knight-daze.png', anim: 'assets/knight-daze-anim.webp', packOverride: null },
  offwork: { cls: 'mood-offwork', emoji: '🎒', text: '下班咯，溜了溜了~', img: 'assets/knight-offwork.png', anim: 'assets/knight-offwork-anim.webp', packOverride: null },
  moyu: { cls: 'mood-moyu', emoji: '🐟', text: '嘘——我在摸鱼呢~', img: 'assets/knight-moyu.png', anim: 'assets/knight-moyu-anim.webp', packOverride: null },
  meeting: { cls: 'mood-meeting', emoji: '🎤', text: '在白板前讲解方案~', img: 'assets/knight-meeting.png', anim: 'assets/knight-meeting-anim.webp', packOverride: null }
};
const MOOD_CLASS_LIST = ['mood-rest', 'mood-study', 'mood-work', 'mood-happy', 'mood-daze', 'mood-offwork', 'mood-moyu', 'mood-meeting'];

// === 状态 ===
let mode = 'work';
let totalSeconds = MODES.work.minutes * 60;
let remainingSeconds = totalSeconds;
let timerInterval = null;
let isRunning = false;
let todayCount = parseInt(localStorage.getItem('knightPomodoroCount') || '0', 10);
let lastCountDate = localStorage.getItem('knightPomodoroDate') || '';
let tipTimeout = null;
let animTimeout = null;

// === 跨天重置计数 ===
const today = new Date().toISOString().split('T')[0];
if (lastCountDate !== today) {
  todayCount = 0;
  localStorage.setItem('knightPomodoroCount', '0');
  localStorage.setItem('knightPomodoroDate', today);
}

// === 初始化 ===
todayCountEl.textContent = todayCount;
showTip('idle');
updateDisplay();

// === 番茄钟逻辑 ===
function updateDisplay() {
  const m = Math.floor(remainingSeconds / 60).toString().padStart(2, '0');
  const s = (remainingSeconds % 60).toString().padStart(2, '0');
  timeText.textContent = `${m}:${s}`;

  const progress = remainingSeconds / totalSeconds;
  const offset = CIRCUMFERENCE * (1 - progress);
  progressRing.style.strokeDashoffset = offset;
}

function startTimer() {
  if (isRunning) return;
  isRunning = true;
  startBtn.textContent = '暂停';
  showTip(mode);

  // 先清理旧 interval，防止重复
  clearInterval(timerInterval);
  timerInterval = setInterval(() => {
    if (remainingSeconds > 0) {
      remainingSeconds--;
      updateDisplay();
    } else {
      completeTimer();
    }
  }, 1000);
}

function pauseTimer() {
  if (!isRunning) return;
  isRunning = false;
  startBtn.textContent = '继续';
  clearInterval(timerInterval);
  timerInterval = null;
  showTip('idle');
}

function resetTimer() {
  pauseTimer();
  remainingSeconds = totalSeconds;
  startBtn.textContent = '开始';
  updateDisplay();
  showTip('idle');
}

function completeTimer() {
  pauseTimer();
  knight.classList.add('celebrate');
  showTip('complete');

  if (mode === 'work') {
    todayCount++;
    localStorage.setItem('knightPomodoroCount', todayCount);
    localStorage.setItem('knightPomodoroDate', today);
    todayCountEl.textContent = todayCount;
  }

  setTimeout(() => {
    knight.classList.remove('celebrate');
    switchMode(mode === 'work' ? 'break' : 'work');
    showTip('idle');
  }, 2500);
}

function switchMode(newMode) {
  if (mode === newMode) return;

  // 切换模式前先暂停计时，避免 interval 继续运行
  pauseTimer();

  mode = newMode;
  totalSeconds = MODES[newMode].minutes * 60;
  remainingSeconds = totalSeconds;

  document.body.classList.toggle('break-mode', newMode === 'break');
  workModeBtn.classList.toggle('active', newMode === 'work');
  breakModeBtn.classList.toggle('active', newMode === 'break');

  startBtn.textContent = '开始';
  updateDisplay();
  showTip('idle');
}

function skipTimer() {
  pauseTimer();
  switchMode(mode === 'work' ? 'break' : 'work');
}

// === 事件绑定 ===
startBtn.addEventListener('click', () => {
  if (isRunning) {
    pauseTimer();
  } else {
    startTimer();
  }
});

resetBtn.addEventListener('click', resetTimer);
skipBtn.addEventListener('click', skipTimer);

workModeBtn.addEventListener('click', () => switchMode('work'));
breakModeBtn.addEventListener('click', () => switchMode('break'));

// === 小骑士互动 ===
function showTip(category) {
  const list = TIPS[category] || TIPS.idle;
  const text = list[Math.floor(Math.random() * list.length)];
  speechBubble.textContent = text;
  speechBubble.classList.add('show');

  clearTimeout(tipTimeout);
  tipTimeout = setTimeout(() => {
    speechBubble.classList.remove('show');
  }, 3000);
}

// === 功能状态机 ===
// activeFunc: null(闲置) | 'pomodoro' | 'tease' | 'memo' | 'char' | 'mood'
// choiceOpen: 是否显示功能选择框（宠物隐藏、展示选择卡片）
// currentPanel: null | 'timer' | 'memo' | 'char'
let activeFunc = null;
let choiceOpen = false;
let currentMood = null;   // null | 'rest' | 'study' | 'work' | 'happy' | 'daze' | 'offwork' | 'moyu'
let remoteMoodKey = null; // 房间内另一只宠物的当前心情（偷窥用），null=空闲/未知
let peekResultShown = false; // 本次偷窥结果是否已展示（避免同一结果反复弹）
let peekTimer = null;       // 偷窥无响应的超时兜底定时器
let currentPanel = null;
let centeredPanel = null;   // null | 'log' | 'char'（日志/角色包居中卡片态）
let dragVisualActive = false;

function setPanel(name) {
  petContainer.classList.remove('panel-memo', 'panel-char', 'panel-log');
  if (name) {
    petContainer.classList.add('expanded', 'panel-' + name);
  } else {
    petContainer.classList.remove('expanded');
  }
  currentPanel = name;
}

function showMenu() {
  if (choiceOpen) return;
  hideSeekOff(); // 唤出菜单即退出捉迷藏（右键是该模式的兜底逃生口）
  choiceOpen = true;
  activeFunc = null;
  petContainer.classList.remove('expanded', 'tease-mode');
  setPanel(null);
  speechBubble.classList.remove('show');
  clearTimeout(tipTimeout);
  loadNetConfig();   // 预填房间码 / 口令
  refreshLayerUI();  // 刷新桌面层级开关文案
  // 先让主进程把宠物窗口放大并居中到屏幕，再显示选择框（避免在旧小窗口里绘制大屏 UI 被裁切）
  if (isElectron) {
    try { ipcRenderer.sendSync('choice-open'); } catch (_) {}
  }
  document.body.classList.add('choice-mode');
}

function closeMenu() {
  if (!choiceOpen) return;
  choiceOpen = false;
  // 先隐藏选择框、恢复宠物展示，再让主进程把窗口缩回原宠物位置，避免看到窗口瞬移
  document.body.classList.remove('choice-mode');
  if (isElectron) {
    try { ipcRenderer.sendSync('choice-close'); } catch (_) {}
  }
  // 若菜单/面板期间切换了角色包（显示框尺寸已变），关闭后把窗口重新对齐到新尺寸
  requestPetSize();
}

// === 选择框为居中卡片，无左右展开方向逻辑（原左右飞出二级菜单已移除）===

function startPomodoro() {
  // 从功能台进入：窗口已放大居中；隐藏功能台、显示番茄钟居中卡片（独立窗口，不复用小宠物窗）
  document.body.classList.remove('choice-mode');
  choiceOpen = false;
  centeredPanel = 'timer';
  activeFunc = 'pomodoro';
  clearMood();
  petContainer.classList.remove('tease-mode', 'expanded');
  setPanel(null);
  // 确保窗口放大居中（与日志/角色包一致，独立可用）
  if (isElectron) { try { ipcRenderer.sendSync('choice-open'); } catch (_) {} }
  document.body.classList.add('timer-mode');
  showTip('idle');
}

function startMemo() {
  closeMenu();
  activeFunc = 'memo';
  clearMood();
  petContainer.classList.remove('tease-mode');
  setPanel('memo');
  loadMemo();
  showTip('idle');
}

function startChar() {
  // 从功能台进入：窗口已放大居中；隐藏功能台、显示角色包居中卡片
  document.body.classList.remove('choice-mode');
  choiceOpen = false;
  centeredPanel = 'char';
  activeFunc = 'char';
  clearMood();
  petContainer.classList.remove('tease-mode', 'expanded');
  setPanel(null);
  // 主动放大窗口，保证角色包窗口独立（不依赖功能台已放大）
  if (isElectron) { try { ipcRenderer.sendSync('choice-open'); } catch (_) {} }
  document.body.classList.add('char-mode');
  renderCharUI(currentPack);
  showTip('idle');
}

function startTease() {
  closeMenu();
  activeFunc = 'tease';
  clearMood();
  petContainer.classList.remove('expanded');
  setPanel(null);
  petContainer.classList.add('tease-mode');
  speechBubble.textContent = '调戏中~ 点我晃一晃 · 右键退出';
  speechBubble.classList.add('show');
  clearTimeout(tipTimeout);
  // 调戏模式提示常驻，不自动收起（直到切走功能）
}

// === 捉迷藏：宠物在屏幕上随机现身，点一下就跑到下一处，Esc 退出 ===
const HIDE_SEEK_PHRASES = ['抓不到我~', '嘿！在这儿呢', '再来再来！', '溜了溜了', '这里也找得到？', '哈哈没抓住~'];
let hideSeekOn = false;

function popKnight() {
  knight.classList.remove('pop-in');
  void knight.offsetWidth; // 强制重排以重启动画
  knight.classList.add('pop-in');
  clearTimeout(animTimeout);
  animTimeout = setTimeout(() => knight.classList.remove('pop-in'), 480);
}

// 浏览器预览没有窗口可移动，退化为在页面内随机挪动，保证 pet.html 也能体验
function previewJump() {
  const maxX = Math.max(0, window.innerWidth - 200);
  const maxY = Math.max(0, window.innerHeight - 240);
  petContainer.style.position = 'absolute';
  petContainer.style.left = Math.round(Math.random() * maxX) + 'px';
  petContainer.style.top = Math.round(Math.random() * maxY) + 'px';
}

async function hideSeekJump(first) {
  if (isElectron) {
    try { await ipcRenderer.invoke(first ? 'hide-seek-start' : 'hide-seek-jump'); } catch (_) {}
  } else {
    previewJump();
  }
  popKnight();
}

function startHideSeek() {
  closeMenu();
  activeFunc = 'hideseek';
  hideSeekOn = true;
  clearMood();
  petContainer.classList.remove('expanded', 'tease-mode');
  setPanel(null);
  petContainer.classList.add('hide-seek-mode');
  speechBubble.textContent = '来抓我呀~ 点我我就跑 · 按 Esc 退出';
  speechBubble.classList.add('show');
  clearTimeout(tipTimeout);
  tipTimeout = setTimeout(() => speechBubble.classList.remove('show'), 3200);
  hideSeekJump(true);
}

// 退出捉迷藏（幂等）：释放主进程占用的 Esc，并清掉预览态的内联定位
function hideSeekOff() {
  if (!hideSeekOn) return;
  hideSeekOn = false;
  petContainer.classList.remove('hide-seek-mode');
  if (isElectron) ipcRenderer.send('hide-seek-stop');
  else { petContainer.style.position = ''; petContainer.style.left = ''; petContainer.style.top = ''; }
}

// 主进程按下 Esc 后回调
ipcRenderer.on('hide-seek-exit', () => {
  if (!hideSeekOn) return;
  hideSeekOff();
  activeFunc = null;
  speechBubble.textContent = '好啦不躲了~';
  speechBubble.classList.add('show');
  clearTimeout(tipTimeout);
  tipTimeout = setTimeout(() => speechBubble.classList.remove('show'), 2200);
});

// 浏览器预览 / 万一窗口可聚焦时的兜底
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && hideSeekOn) {
    hideSeekOff();
    activeFunc = null;
    speechBubble.textContent = '好啦不躲了~';
    speechBubble.classList.add('show');
    clearTimeout(tipTimeout);
    tipTimeout = setTimeout(() => speechBubble.classList.remove('show'), 2200);
  }
});

function idleCollapse() {
  hideSeekOff();
  closeMenu();
  activeFunc = null;
  clearMood();
  petContainer.classList.remove('expanded', 'tease-mode');
  setPanel(null);
  speechBubble.textContent = '收起啦~ 点我随时召唤';
  speechBubble.classList.add('show');
  clearTimeout(tipTimeout);
  tipTimeout = setTimeout(() => speechBubble.classList.remove('show'), 2600);
}

// === 心情切换 ===
function clearMood() {
  MOOD_CLASS_LIST.forEach((c) => knight.classList.remove(c));
  currentMood = null;
  // 注：心情不再实时广播（避免实时偷窥）；仅在被对方偷窥时回应一次
  applyIdle(); // 回到当前 idle（默认或角色包）
}

function applyMood(moodKey) {
  closeMenu();
  activeFunc = 'mood';
  // 进入心情前，先清掉其它功能态与旧心情
  petContainer.classList.remove('expanded', 'tease-mode');
  setPanel(null);
  clearMood();
  const m = MOODS[moodKey];
  if (!m) return;
  const ov = m.packOverride;
  let useAnim = m.anim, useImg = m.img, frames = null, fps = 8, text = m.text;
  if (ov) {
    if (ov.frames) { frames = ov.frames; fps = ov.fps || 8; }
    else if (ov.src) { useImg = ov.src; useAnim = null; }
    if (ov.text) text = ov.text;
  }
  const hasOwnAnim = useAnim || frames || (ov && ov.src);
  if (!hasOwnAnim) knight.classList.add(m.cls); // 有真动作/帧时不再叠 CSS 摇晃
  if (frames) playFrames(frames, fps);
  else knightImg.src = useAnim || useImg;
  currentMood = moodKey;
  refreshPetScale(); // 非待机心情放大 2x；rest/待机恢复 1x（pooh 等不干预）
  // 注：心情不再实时广播（避免实时偷窥）；仅在被对方偷窥时回应一次
  speechBubble.textContent = text;
  speechBubble.classList.add('show');
  clearTimeout(tipTimeout);
  tipTimeout = setTimeout(() => speechBubble.classList.remove('show'), 2600);
}

// === 轻点宠物：按当前状态分发 ===
const TEASE_PHRASES = ['嘿嘿~', '别戳我啦！', '晃晕了晃晕了', '再戳一下试试', '痒痒痒~', '轻点轻点！'];

// === 调戏动作播放（独立交互层，不进心情）===
// 点一下随机播放一个专属「真动作」动画 WebP（loop=1 播一次即停），播完回到当前形象
let teaseAnimActive = false;
let teaseAnimTimer = null;
function teaseAssetList() {
  const raw = (currentPack && currentPack.tease && currentPack.tease.length)
    ? currentPack.tease : TEASE_ANIMS;
  return raw.map((x) => {
    if (typeof x === 'string') return x;
    if (x && x.src) return x.src;
    if (x && x.anim) return x.anim;
    if (x && Array.isArray(x.frames) && x.frames.length) return x.frames[0];
    return null;
  }).filter(Boolean);
}
function playTeaseReaction(phrases, inTeaseMode) {
  const list = teaseAssetList();
  if (!list.length) return;
  const src = list[Math.floor(Math.random() * list.length)];
  clearSprite();                 // 停掉 idle Sprite 序列帧，避免抢 src
  knightImg.src = src;          // 浏览器自动播放（loop=1 播一次停止）
  teaseAnimActive = true;
  const arr = phrases || TEASE_PHRASES;
  speechBubble.textContent = arr[Math.floor(Math.random() * arr.length)];
  speechBubble.classList.add('show');
  clearTimeout(tipTimeout);
  tipTimeout = setTimeout(() => {
    speechBubble.classList.remove('show');
    // tease 模式保持常驻提示，避免点一下后提示消失
    if (inTeaseMode && activeFunc === 'tease') {
      speechBubble.textContent = '调戏中~ 点我晃一晃 · 右键退出';
      speechBubble.classList.add('show');
    }
  }, 2200);
  clearTimeout(teaseAnimTimer);
  teaseAnimTimer = setTimeout(() => {
    teaseAnimActive = false;
    if (activeFunc === 'mood' && currentMood) applyMood(currentMood);
    else applyIdle();
  }, 5200);
}

function handlePetTap() {
  if (choiceOpen) {
    // 选择框打开时点宠物 = 关闭选择框，回到闲置宠物
    closeMenu();
    return;
  }

  if (activeFunc === 'tease') {
    // 调戏模式：随机播放一个真动作动画（弹跳躲闪 / 假装生气跺脚），不进心情
    playTeaseAnim();
    sendTease(); // 联网时，把「调戏」广播给同房的其他宠物
    return;
  }

  if (activeFunc === 'hideseek') {
    // 捉迷藏：被点到就跳到下一个随机位置
    speechBubble.textContent = HIDE_SEEK_PHRASES[Math.floor(Math.random() * HIDE_SEEK_PHRASES.length)];
    speechBubble.classList.add('show');
    clearTimeout(tipTimeout);
    tipTimeout = setTimeout(() => speechBubble.classList.remove('show'), 1800);
    hideSeekJump(false);
    return;
  }

  if (activeFunc === 'pomodoro' || activeFunc === 'memo' || activeFunc === 'char') {
    // 面板模式：点击宠物只是互动一下
    knight.classList.remove('bounce', 'attack', 'celebrate');
    void knight.offsetWidth;
    const anim = Math.random() > 0.5 ? 'bounce' : 'attack';
    knight.classList.add(anim);
    clearTimeout(animTimeout);
    animTimeout = setTimeout(() => knight.classList.remove(anim), 900);
    const phrases = ['嘿！', '继续加油！', '我在看着你哦', '别分心~', '冲呀！'];
    speechBubble.textContent = phrases[Math.floor(Math.random() * phrases.length)];
    speechBubble.classList.add('show');
    clearTimeout(tipTimeout);
    tipTimeout = setTimeout(() => speechBubble.classList.remove('show'), 2500);
    return;
  }

  if (activeFunc === 'mood') {
    // 心情模式：轻点宠物 = 重新展示当前心情文案
    speechBubble.textContent = MOODS[currentMood].text;
    speechBubble.classList.add('show');
    clearTimeout(tipTimeout);
    tipTimeout = setTimeout(() => speechBubble.classList.remove('show'), 2400);
    return;
  }

  // 闲置：打开功能菜单
  showMenu();
}

// 功能菜单按钮
funcPomodoro.addEventListener('click', (e) => { e.stopPropagation(); startPomodoro(); });
funcTease.addEventListener('click', (e) => { e.stopPropagation(); startTease(); });
funcHideSeek.addEventListener('click', (e) => { e.stopPropagation(); startHideSeek(); });
// 便签按钮已从常用功能栏移除（便签已整合进「日志」面板的每日便签）
funcLog.addEventListener('click', (e) => { e.stopPropagation(); startLog(); });
funcChar.addEventListener('click', (e) => { e.stopPropagation(); startChar(); });
if (funcPeek) funcPeek.addEventListener('click', (e) => { e.stopPropagation(); sendPeek(); });

// 唯一的退出程序入口
function quitApp() {
  if (isElectron) {
    speechBubble.textContent = '再见啦，下次见~';
    speechBubble.classList.add('show');
    setTimeout(() => ipcRenderer.send('app-quit'), 260);
  } else if (confirm('确定要退出预览吗？')) {
    window.close();
  }
}
// 选择框：关闭按钮 / 点击空白背景 / 卡片内点击阻止冒泡
if (choiceClose) choiceClose.addEventListener('click', (e) => { e.stopPropagation(); closeMenu(); });
if (choiceBackdrop) choiceBackdrop.addEventListener('click', () => closeMenu());
if (choiceBox) choiceBox.addEventListener('click', (e) => e.stopPropagation());
menuQuit.addEventListener('click', (e) => { e.stopPropagation(); quitApp(); });

// 8 个心情按钮
moodRestBtn.addEventListener('click', (e) => { e.stopPropagation(); applyMood('rest'); });
moodStudyBtn.addEventListener('click', (e) => { e.stopPropagation(); applyMood('study'); });
moodWorkBtn.addEventListener('click', (e) => { e.stopPropagation(); applyMood('work'); });
moodHappyBtn.addEventListener('click', (e) => { e.stopPropagation(); applyMood('happy'); });
moodDazeBtn.addEventListener('click', (e) => { e.stopPropagation(); applyMood('daze'); });
moodOffworkBtn.addEventListener('click', (e) => { e.stopPropagation(); applyMood('offwork'); });
moodMoyuBtn.addEventListener('click', (e) => { e.stopPropagation(); applyMood('moyu'); });
moodMeetingBtn.addEventListener('click', (e) => { e.stopPropagation(); applyMood('meeting'); });

// === 联机互动（WebSocket 中继：跨网络、共享房间码、双向）===
const RELAY_DEFAULT = 'ws://42.194.173.213:8080';
const RELAY_TOKEN_DEFAULT = 'Rha6m_TvCiBuuhYn5aYBIPwk'; // 云端默认口令（与服务器 config.json 一致）
let netWs = null;          // WebSocket 实例
let netRoom = null;        // 当前房间码
let netStatus = 'disconnected'; // disconnected | connecting | connected
let netReconnectTimer = null;
let netHeartbeatTimer = null;  // 保活心跳：定时发空帧，防止 NAT/代理丢弃空闲连接

function loadNetConfig() {
  try {
    netRoomInput.value = localStorage.getItem('knightRoom') || '';
    // 服务器已固定为腾讯云中转（RELAY_DEFAULT），不再暴露自定义服务器输入框
    let savedToken = localStorage.getItem('knightRelayToken');
    if (netTokenInput) netTokenInput.value = (savedToken === null ? RELAY_TOKEN_DEFAULT : savedToken);
    if (netAutoInput) netAutoInput.checked = localStorage.getItem('knightAutoConnect') === '1';
  } catch (_) {}
  updateNetStatusUI();
}

function updateNetStatusUI() {
  let txt;
  if (netStatus === 'connected') txt = '已连接 · 房间 ' + (netRoom || '');
  else if (netStatus === 'connecting') txt = '连接中…';
  else txt = '未连接';
  netStatusEl.textContent = txt;
  netStatusEl.className = 'net-status ' + netStatus;
  updatePeekUI(); // 联机状态变化 → 同步偷窥显示
}

function netConnect() {
  const url = RELAY_DEFAULT; // 固定腾讯云中转，不读取用户输入的服务器地址
  const room = (netRoomInput.value || '').trim();
  if (!room) {
    netStatusEl.textContent = '请先填房间码';
    netStatusEl.className = 'net-status disconnected';
    return;
  }
  const token = (netTokenInput ? netTokenInput.value : '').trim();
  try {
    localStorage.setItem('knightRoom', room);
    localStorage.setItem('knightRelay', url);
    if (netTokenInput) localStorage.setItem('knightRelayToken', token);
    if (netAutoInput) localStorage.setItem('knightAutoConnect', netAutoInput.checked ? '1' : '0');
  } catch (_) {}
  netRoom = room;
  netStatus = 'connecting';
  updateNetStatusUI();

  // 先清理可能残留的连接 / 重连定时器，避免孤儿连接或重复连接
  if (netReconnectTimer) { clearTimeout(netReconnectTimer); netReconnectTimer = null; }
  if (netWs) { try { netWs.close(); } catch (_) {} netWs = null; }

  let ws;
  try {
    ws = new WebSocket(url);
  } catch (e) {
    netStatus = 'disconnected';
    netStatusEl.textContent = '地址无效';
    netStatusEl.className = 'net-status disconnected';
    return;
  }
  netWs = ws;

  ws.onopen = () => {
    netStatus = 'connected';
    netAutoAttempt = false;
    try {
      ws.send(JSON.stringify({ type: 'join', room: netRoom, token: token || undefined }));
    } catch (_) {}
    updateNetStatusUI();
    // 注：连上后不再主动广播心情（改为对方点击偷窥时才回应一次）
    showToast('已连接房间「' + (netRoom || '') + '」');
    // 保活心跳：部分 NAT / 代理会在空闲数分钟后丢弃连接，定时发空帧维持长连接（中继忽略未知类型）
    if (netHeartbeatTimer) clearInterval(netHeartbeatTimer);
    netHeartbeatTimer = setInterval(() => {
      if (ws.readyState === 1) { try { ws.send(JSON.stringify({ type: 'ping' })); } catch (_) {} }
    }, 25000);
  };
  ws.onmessage = (ev) => {
    let msg;
    try { msg = JSON.parse(ev.data); } catch (_) { return; }
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'tease') {
      remoteTease();                     // 收到对方调戏 → 本宠物被调戏反应
    } else if (msg.type === 'remind') {
      remoteRemind(msg.text);            // 收到对方提醒 → 弹提示
    } else if (msg.type === 'peer') {
      netStatusEl.textContent = '已连接 · 房间 ' + (netRoom || '') + ' · 在线 ' + (msg.count || 1);
      netStatusEl.className = 'net-status connected';
    } else if (msg.type === 'peek') {
      logIncrement('bePeek');        // 被对方偷窥 → 记录被偷窥次数
      sendMood(currentMood);         // 被对方偷窥 → 回应自己当前心情
    } else if (msg.type === 'mood') {
      remoteMood(msg.mood);          // 收到偷窥响应（对方当前心情）→ 一次性展示
    }
  };
  ws.onclose = () => {
    if (netWs === ws) netWs = null;
    if (netHeartbeatTimer) { clearInterval(netHeartbeatTimer); netHeartbeatTimer = null; }
    netStatus = 'disconnected';
    updateNetStatusUI();
    // 断线/启动失败自动重连（房间码仍在时）
    if (netRoom && !netReconnectTimer) {
      netReconnectTimer = setTimeout(() => {
        netReconnectTimer = null;
        if (netRoom && !netWs) netConnect();
      }, 3000);
      // 自动连接场景下提示：房主重启过隧道则地址会变，需更新
      if (netAutoAttempt) {
        showToast('自动连接未成功，正在重试…若房主重启过隧道，地址会变，请在 🐾 里更新服务器地址', 6000);
        netAutoAttempt = false; // 仅提示一次
      }
    }
  };
  ws.onerror = () => { /* 随后会触发 onclose */ };
}

function netDisconnect() {
  if (netReconnectTimer) { clearTimeout(netReconnectTimer); netReconnectTimer = null; }
  if (netHeartbeatTimer) { clearInterval(netHeartbeatTimer); netHeartbeatTimer = null; }
  if (netWs) { try { netWs.close(); } catch (_) {} netWs = null; }
  netRoom = null;
  netStatus = 'disconnected';
  remoteMoodKey = null; // 断开 → 清空偷窥到的对方心情
  peekResultShown = false;
  updateNetStatusUI();
}

// 本地执行「调戏」动作时，向同房其他宠物广播
function sendTease() {
  if (netWs && netWs.readyState === 1) {
    try { netWs.send(JSON.stringify({ type: 'tease', room: netRoom })); } catch (_) {}
    logIncrement('tease'); // 记录调戏次数到日志
  }
}

// 被对方调戏时的反应（独立交互层：真动作动画 + 白面具保持中性无表情）
function remoteTease() {
  playTeaseAnim('被隔空调戏了一下~');
}

// === 提醒功能：向同房联机伙伴广播提醒内容 ===
const REMIND_MAX = 60; // 提醒文本最长字符数（与界面 maxlength / 中继上限一致）
// 发送端：把提醒广播给同房其他人
function sendRemind(text) {
  text = (text || '').toString().trim();
  if (!text) return;
  text = text.slice(0, REMIND_MAX);
  if (!netWs || netWs.readyState !== 1) {
    showToast('未连接房间，无法发送提醒', 3000);
    return;
  }
  try {
    netWs.send(JSON.stringify({ type: 'remind', text: text, room: netRoom }));
  } catch (_) {}
  showToast('已提醒 TA：' + text, 2500);
  logIncrement('remind'); // 记录提醒次数到日志
}
// 接收端：收到同房伙伴的提醒 → 弹 toast + 空闲时闪一下气泡
function remoteRemind(text) {
  logIncrement('beRemind'); // 被对方提醒 → 记录被提醒次数
  const t = (text || '').toString().slice(0, REMIND_MAX);
  showToast('💡 对方提醒你：' + t, 4000);
  if (!choiceOpen && !activeFunc) {
    speechBubble.textContent = '💡 ' + t;
    speechBubble.classList.add('show');
    clearTimeout(tipTimeout);
    tipTimeout = setTimeout(() => speechBubble.classList.remove('show'), 3500);
  }
}

// === 偷窥功能：点击才查询对方「当前」心情（非实时持续显示）===
// 收到对方发来的 peek 请求 → 回应自己当前心情（mood 为空=空闲）
function sendMood(moodKey) {
  if (netWs && netWs.readyState === 1) {
    try { netWs.send(JSON.stringify({ type: 'mood', mood: moodKey || null, room: netRoom })); } catch (_) {}
  }
}
// 主动偷窥：向同房其他人请求一次对方「当前」心情（仅点击时触发）
function sendPeek() {
  peekResultShown = false; // 每次点击都强制重新展示结果（避免同结果被去重拦截）
  if (netWs && netWs.readyState === 1) {
    try { netWs.send(JSON.stringify({ type: 'peek', room: netRoom })); } catch (_) {}
    showToast('🕵️ 正在偷窥…', 1200);
    logIncrement('peek'); // 记录偷窥次数到日志
    // 超时兜底：约 3 秒内未收到对方心情回应，给出明确提示（对方未在线 / 未设心情 / 中继未转发偷窥请求）
    if (peekTimer) clearTimeout(peekTimer);
    peekTimer = setTimeout(() => {
      if (!peekResultShown) {
        showToast('👀 对方暂无响应（可能未在线、没设置心情，或云端中继还没部署偷窥转发）', 3500);
      }
      peekTimer = null;
    }, 3000);
  } else {
    showToast('请先连接房间再偷窥', 2000);
  }
}
// 收到被偷窥的响应（mood）→ 一次性展示对方当前心情，不持续刷新
function remoteMood(moodKey) {
  if (peekTimer) { clearTimeout(peekTimer); peekTimer = null; } // 收到响应即撤掉超时兜底
  const prev = remoteMoodKey;
  remoteMoodKey = (moodKey === null || moodKey === undefined || moodKey === '') ? null : String(moodKey).slice(0, 16);
  if (remoteMoodKey === prev && peekResultShown) return; // 同一结果不反复弹
  peekResultShown = true;
  updatePeekUI();
  if (remoteMoodKey && MOODS[remoteMoodKey]) {
    showToast('👀 偷窥到 TA 现在是：' + MOODS[remoteMoodKey].emoji + ' ' + MOODS[remoteMoodKey].text, 3500);
  } else {
    showToast('👀 TA 现在是：空闲~', 2500);
  }
}
// 刷新偷窥显示：默认提示「点击偷窥」；断开时提示未连接。不展示实时心情。
function updatePeekUI() {
  if (!peekMoodEl) return;
  const online = netStatus === 'connected' && netWs && netWs.readyState === 1;
  if (!online) {
    peekMoodEl.textContent = '未连接房间';
    peekMoodEl.className = 'peek-mood';
    return;
  }
  if (remoteMoodKey && MOODS[remoteMoodKey]) {
    const m = MOODS[remoteMoodKey];
    peekMoodEl.textContent = m.emoji + ' ' + m.text;
    peekMoodEl.className = 'peek-mood show';
  } else {
    peekMoodEl.textContent = '点击「偷窥一下」查看对方当前心情';
    peekMoodEl.className = 'peek-mood';
  }
}

// 预设提醒按钮（吃早餐 / 喝水 / 休息）
document.querySelectorAll('.remind-btn[data-remind]').forEach((btn) => {
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    sendRemind(btn.getAttribute('data-remind'));
  });
});
// 自定义提醒：展开/收起输入框；发送；回车快捷发送
if (remindCustomToggle) {
  remindCustomToggle.addEventListener('click', (e) => {
    e.stopPropagation();
    const show = !remindCustom || remindCustom.style.display === 'none';
    if (remindCustom) remindCustom.style.display = show ? 'flex' : 'none';
    if (show && remindCustomInput) { try { remindCustomInput.focus(); } catch (_) {} }
  });
}
if (remindCustomSend) {
  remindCustomSend.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!remindCustomInput) return;
    const t = remindCustomInput.value.trim();
    if (t) { sendRemind(t); remindCustomInput.value = ''; }
  });
}
if (remindCustomInput) {
  remindCustomInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.stopPropagation();
      const t = remindCustomInput.value.trim();
      if (t) { sendRemind(t); remindCustomInput.value = ''; }
    }
  });
}

netConnectBtn.addEventListener('click', (e) => { e.stopPropagation(); netConnect(); });
netDisconnectBtn.addEventListener('click', (e) => { e.stopPropagation(); netDisconnect(); });
if (peekBtn) {
  peekBtn.addEventListener('click', (e) => { e.stopPropagation(); sendPeek(); });
}

// 自动连接开关：勾选后保存到本地，下次打开程序自动连本房间
if (netAutoInput) {
  netAutoInput.addEventListener('change', () => {
    try { localStorage.setItem('knightAutoConnect', netAutoInput.checked ? '1' : '0'); } catch (_) {}
    if (!netAutoInput.checked) showToast('已关闭自动连接');
  });
}

// 轻量提示条（自动连接/连接结果反馈，不打断操作）
let toastTimer = null;
function showToast(msg, ms) {
  let el = document.getElementById('toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    el.className = 'toast';
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms || 3000);
}

// 开机自连：仅 index.html（含 #netAuto）会执行；pet.html 没有该框 → 不会重复连接
let netAutoAttempt = false;
function maybeAutoConnect() {
  if (!netAutoInput || !netRoomInput) return;
  if (localStorage.getItem('knightAutoConnect') !== '1') return;
  const room = (localStorage.getItem('knightRoom') || '').trim();
  const url = (localStorage.getItem('knightRelay') || RELAY_DEFAULT).trim();
  if (!room) return;
  netRoomInput.value = room;
  if (netTokenInput) netTokenInput.value = (localStorage.getItem('knightRelayToken') || '').trim();
  netAutoInput.checked = true;
  netAutoAttempt = true;
  showToast('正在自动连接房间「' + room + '」…');
  netConnect();
}

// === 便签 / 短时便签 ===
let memoSaveTimer = null;
function loadMemo() {
  try { memoText.value = localStorage.getItem('knightMemo') || ''; } catch (_) {}
}
function onMemoInput() {
  clearTimeout(memoSaveTimer);
  memoSaveTimer = setTimeout(() => {
    try { localStorage.setItem('knightMemo', memoText.value); } catch (_) {}
    const t = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
    memoStatus.textContent = '已自动保存到本地 · ' + t;
    memoStatus.className = 'memo-status show';
  }, 400);
}
async function memoExport() {
  if (!isElectron) { memoStatus.textContent = '导出需在桌面程序（exe）中运行'; memoStatus.className = 'memo-status show err'; return; }
  const dir = localStorage.getItem('knightNotesDir') || '';
  try {
    const res = await ipcRenderer.invoke('memo-export', { text: memoText.value, dir });
    memoStatus.textContent = '已导出到：' + res.path;
    memoStatus.className = 'memo-status show';
  } catch (e) {
    memoStatus.textContent = '导出失败：' + (e && e.message ? e.message : e);
    memoStatus.className = 'memo-status show err';
  }
}
async function memoOpenFolder() {
  if (!isElectron) return;
  const dir = localStorage.getItem('knightNotesDir') || '';
  try {
    const res = await ipcRenderer.invoke('memo-open-folder', dir);
    memoStatus.textContent = '笔记文件夹：' + res.dir;
    memoStatus.className = 'memo-status show';
  } catch (e) {
    memoStatus.textContent = '打开失败：' + (e && e.message ? e.message : e);
    memoStatus.className = 'memo-status show err';
  }
}
async function memoPickFolder() {
  if (!isElectron) return;
  try {
    const res = await ipcRenderer.invoke('memo-pick-folder');
    if (res && res.dir) {
      localStorage.setItem('knightNotesDir', res.dir);
      memoStatus.textContent = '笔记目录已设为：' + res.dir;
      memoStatus.className = 'memo-status show';
    }
  } catch (e) {
    memoStatus.textContent = '选择失败：' + (e && e.message ? e.message : e);
    memoStatus.className = 'memo-status show err';
  }
}
memoText.addEventListener('input', onMemoInput);
memoExportBtn.addEventListener('click', (e) => { e.stopPropagation(); memoExport(); });

// ===================== 日志（日历 + 提醒/调戏计数 + 便签整合） =====================
const LOG_KEY = 'knightLog';
const WEEK = ['日', '一', '二', '三', '四', '五', '六'];
let logData = {};
let calYear = 0, calMonth = 0;   // 当前日历显示的年 / 月（0-11）
let logSelected = null;          // 当前选中日期 key 'YYYY-MM-DD'
let logNoteTimer = null;

function loadLogData() {
  try { logData = JSON.parse(localStorage.getItem(LOG_KEY)) || {}; } catch (_) { logData = {}; }
}
function saveLogData() {
  try { localStorage.setItem(LOG_KEY, JSON.stringify(logData)); } catch (_) {}
}
function dateKey(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + day;
}
function todayKey() { return dateKey(new Date()); }
function parseKey(key) { const p = key.split('-'); return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2])); }
function getDayEntry(key) {
  if (!logData[key]) logData[key] = { remind: 0, tease: 0, peek: 0, beRemind: 0, bePeek: 0, note: '' };
  return logData[key];
}
// 记录提醒/调戏次数（每天独立计数）
function logIncrement(type) {
  loadLogData();
  const key = todayKey();
  const e = getDayEntry(key);
  if (type === 'remind') e.remind = (e.remind || 0) + 1;
  else if (type === 'tease') e.tease = (e.tease || 0) + 1;
  else if (type === 'peek') e.peek = (e.peek || 0) + 1;
  else if (type === 'beRemind') e.beRemind = (e.beRemind || 0) + 1;
  else if (type === 'bePeek') e.bePeek = (e.bePeek || 0) + 1;
  saveLogData();
  if (document.body.classList.contains('log-mode') || petContainer.classList.contains('panel-log')) {
    if (logSelected === key) updateLogDetail();
    renderCalendar(calYear, calMonth);
    updateLogSummary();
  }
}

// 关闭居中的日志/角色包面板：收起窗口、宠物归位
function exitCenteredPanel() {
  hideCalTip();
  document.body.classList.remove('log-mode', 'char-mode', 'timer-mode');
  centeredPanel = null;
  activeFunc = null;
  choiceOpen = false;
  // 收缩窗口回到宠物原位（恢复常态不抢焦点）
  if (isElectron) { try { ipcRenderer.sendSync('choice-close'); } catch (_) {} }
  // 角色包/日志居中卡片关闭后，窗口重新对齐到当前宠物显示框尺寸
  requestPetSize();
}

function startLog() {
  // 从功能台进入：窗口已放大居中；隐藏功能台、显示日志居中卡片
  document.body.classList.remove('choice-mode');
  choiceOpen = false;
  centeredPanel = 'log';
  activeFunc = 'log';
  clearMood();
  petContainer.classList.remove('tease-mode', 'expanded');
  setPanel(null);
  // 主动放大窗口，保证日志窗口独立（不依赖功能台已放大）
  if (isElectron) { try { ipcRenderer.sendSync('choice-open'); } catch (_) {} }
  document.body.classList.add('log-mode');
  openLogTo(todayKey());
  showTip('idle');
}
// 便签入口：打开日志并定位今天，聚焦便签（便签整合进日历）
function startLogToday() {
  startLog();
  if (logNote) { try { logNote.focus(); } catch (_) {} }
}
function openLogTo(key) {
  loadLogData();
  const d = key ? parseKey(key) : new Date();
  calYear = d.getFullYear();
  calMonth = d.getMonth();
  logSelected = key || todayKey();
  renderCalendar(calYear, calMonth);
  updateLogDetail();
  updateLogSummary();
}

// 渲染月历（6 行网格，含上月/下月补格）
function renderCalendar(year, month) {
  if (!calGrid) return;
  hideCalTip();
  calTitle.textContent = year + '年' + (month + 1) + '月';
  calGrid.innerHTML = '';
  WEEK.forEach((w) => {
    const h = document.createElement('div');
    h.className = 'cal-cell cal-head';
    h.textContent = w;
    calGrid.appendChild(h);
  });
  const first = new Date(year, month, 1);
  const startDow = first.getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const daysInPrev = new Date(year, month, 0).getDate();
  for (let i = startDow - 1; i >= 0; i--) calGrid.appendChild(makeCalCell(new Date(year, month - 1, daysInPrev - i), true));
  for (let d = 1; d <= daysInMonth; d++) calGrid.appendChild(makeCalCell(new Date(year, month, d), false));
  const total = calGrid.children.length;
  const need = Math.ceil(total / 7) * 7;
  let nxt = 1;
  for (let i = total; i < need; i++) calGrid.appendChild(makeCalCell(new Date(year, month + 1, nxt++), true));
}
function makeCalCell(d, otherMonth) {
  const key = dateKey(d);
  const cell = document.createElement('div');
  cell.className = 'cal-cell';
  if (otherMonth) cell.classList.add('other');
  const e = logData[key];
  const note = (e && (e.note || '').trim()) ? (e.note || '') : '';
  const has = e && ((e.remind || 0) > 0 || (e.tease || 0) > 0 || (e.peek || 0) > 0 || (e.beRemind || 0) > 0 || (e.bePeek || 0) > 0 || note);
  if (has) cell.classList.add('has-activity');
  if (key === todayKey()) cell.classList.add('today');
  if (key === logSelected) cell.classList.add('selected');
  const num = document.createElement('span');
  num.className = 'cal-num';
  num.textContent = d.getDate();
  cell.appendChild(num);
  if (e && ((e.remind || 0) + (e.tease || 0) + (e.peek || 0) + (e.beRemind || 0) + (e.bePeek || 0)) > 0) {
    const badge = document.createElement('span');
    badge.className = 'cal-badge';
    badge.textContent = (e.remind || 0) + (e.tease || 0) + (e.peek || 0) + (e.beRemind || 0) + (e.bePeek || 0);
    cell.appendChild(badge);
  }
  // 有便签的日期：左上角红星，悬浮看内容、点击打开编辑
  if (note) {
    const star = document.createElement('span');
    star.className = 'cal-star';
    star.textContent = '★';
    star.title = note; // 原生兜底
    star.addEventListener('mouseenter', () => showCalTip(star, note));
    star.addEventListener('mouseleave', hideCalTip);
    star.addEventListener('click', (ev) => { ev.stopPropagation(); selectDay(key, true); });
    cell.appendChild(star);
  }
  cell.addEventListener('click', () => selectDay(key, false));
  return cell;
}
// 选中某天并刷新明细；focusNote=true 时聚焦便签输入框方便直接编辑
function selectDay(key, focusNote) {
  logSelected = key;
  renderCalendar(calYear, calMonth);
  updateLogDetail();
  if (focusNote && logNote) { try { logNote.focus(); } catch (_) {} }
}
// 便签内容的悬浮提示框
let calTipEl = null;
function ensureCalTip() {
  if (!calTipEl) {
    calTipEl = document.createElement('div');
    calTipEl.className = 'cal-tip';
    calTipEl.style.display = 'none';
    document.body.appendChild(calTipEl);
  }
  return calTipEl;
}
function showCalTip(target, text) {
  const tip = ensureCalTip();
  tip.textContent = text;
  tip.style.display = 'block';
  const r = target.getBoundingClientRect();
  const tw = tip.offsetWidth, th = tip.offsetHeight;
  let left = Math.max(8, r.left + r.width / 2 - tw / 2);
  let top = r.top - th - 8;
  if (top < 8) top = r.bottom + 8; // 顶部空间不足则显示在红星下方
  tip.style.left = left + 'px';
  tip.style.top = top + 'px';
}
function hideCalTip() { if (calTipEl) calTipEl.style.display = 'none'; }
function updateLogDetail() {
  if (!logSelected) return;
  const d = parseKey(logSelected);
  const isToday = logSelected === todayKey();
  logDate.textContent = (isToday ? '今天 · ' : '') + (d.getMonth() + 1) + '月' + d.getDate() + '日';
  const e = getDayEntry(logSelected);
  logCounts.innerHTML = '💡 提醒 <b>' + (e.remind || 0) + '</b> 次 · 😏 调戏 <b>' + (e.tease || 0) + '</b> 次 · 🕵️ 偷窥 <b>' + (e.peek || 0) + '</b> 次 · 📩 被提醒 <b>' + (e.beRemind || 0) + '</b> 次 · 👁️ 被偷窥 <b>' + (e.bePeek || 0) + '</b> 次';
  if (logNote) logNote.value = e.note || '';
}
function onLogNoteInput() {
  if (!logSelected) return;
  clearTimeout(logNoteTimer);
  logNoteTimer = setTimeout(() => {
    const e = getDayEntry(logSelected);
    e.note = logNote.value;
    saveLogData();
    if (logStatus) { logStatus.textContent = '便签已保存 · ' + new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }); logStatus.classList.add('show'); }
    renderCalendar(calYear, calMonth);
  }, 400);
}
function updateLogSummary() {
  if (!logSummary) return;
  const prefix = dateKey(new Date(calYear, calMonth, 1)).slice(0, 7);
  let r = 0, t = 0, p = 0, br = 0, bp = 0;
  for (const k in logData) {
    if (k.indexOf(prefix) === 0) { r += (logData[k].remind || 0); t += (logData[k].tease || 0); p += (logData[k].peek || 0); br += (logData[k].beRemind || 0); bp += (logData[k].bePeek || 0); }
  }
  let txt = '📅 本月统计：提醒 ' + r + ' 次 · 调戏 ' + t + ' 次 · 偷窥 ' + p + ' 次 · 被提醒 ' + br + ' 次 · 被偷窥 ' + bp + ' 次';
  // 年末（12 月）自动生成当年年度总结
  if (calMonth === 11) {
    let yr = 0, yt = 0, ypk = 0, ybr = 0, ybp = 0, ydays = 0, ynote = 0;
    const yp = String(calYear) + '-';
    for (const k in logData) {
      if (k.indexOf(yp) === 0) {
        const e = logData[k];
        yr += (e.remind || 0); yt += (e.tease || 0); ypk += (e.peek || 0); ybr += (e.beRemind || 0); ybp += (e.bePeek || 0);
        if ((e.remind || 0) + (e.tease || 0) + (e.peek || 0) + (e.beRemind || 0) + (e.bePeek || 0) > 0) ydays++;
        if ((e.note || '').trim()) ynote++;
      }
    }
    txt += ' ｜ 📊 ' + calYear + ' 年度：提醒 ' + yr + ' · 调戏 ' + yt + ' · 偷窥 ' + ypk + ' · 被提醒 ' + ybr + ' · 被偷窥 ' + ybp + ' · 活跃 ' + ydays + ' 天 · 便签 ' + ynote + ' 天';
  }
  logSummary.innerHTML = txt;
}
// 手动查看某年年度总结（聚合当年所有日期的提醒/调戏/便签）
function showYearSummary() {
  if (!logSummary) return;
  let yr = 0, yt = 0, ypk = 0, ybr = 0, ybp = 0, ydays = 0, ynote = 0;
  const yp = String(calYear) + '-';
  for (const k in logData) {
    if (k.indexOf(yp) === 0) {
      const e = logData[k];
      yr += (e.remind || 0); yt += (e.tease || 0); ypk += (e.peek || 0); ybr += (e.beRemind || 0); ybp += (e.bePeek || 0);
      if ((e.remind || 0) + (e.tease || 0) + (e.peek || 0) + (e.beRemind || 0) + (e.bePeek || 0) > 0) ydays++;
      if ((e.note || '').trim()) ynote++;
    }
  }
  logSummary.innerHTML = '📊 <b>' + calYear + ' 年度总结</b>：提醒 ' + yr + ' 次 · 调戏 ' + yt + ' 次 · 偷窥 ' + ypk + ' 次 · 被提醒 ' + ybr + ' 次 · 被偷窥 ' + ybp + ' 次 · 活跃 ' + ydays + ' 天 · 便签 ' + ynote + ' 天';
}
if (calPrev) calPrev.addEventListener('click', () => { calMonth--; if (calMonth < 0) { calMonth = 11; calYear--; } renderCalendar(calYear, calMonth); updateLogSummary(); });
if (calNext) calNext.addEventListener('click', () => { calMonth++; if (calMonth > 11) { calMonth = 0; calYear++; } renderCalendar(calYear, calMonth); updateLogSummary(); });
if (logYearBtn) logYearBtn.addEventListener('click', () => { showYearSummary(); });
if (logNote) logNote.addEventListener('input', onLogNoteInput);
if (logCollapse) logCollapse.addEventListener('click', (e) => { e.stopPropagation(); exitCenteredPanel(); });
memoFolderBtn.addEventListener('click', (e) => { e.stopPropagation(); memoOpenFolder(); });
memoPickBtn.addEventListener('click', (e) => { e.stopPropagation(); memoPickFolder(); });
memoCollapse.addEventListener('click', (e) => { e.stopPropagation(); idleCollapse(); });

// === 自定义素材 / 角色包 ===
let currentPack = null;           // null = 默认小骑士
let spriteTimer = null;           // Sprite 帧循环计时器
const IDLE_DEFAULT = { src: DEFAULT_IMG };
let idleAsset = IDLE_DEFAULT;     // { src } 或 { frames, fps }

function clearSprite() {
  if (spriteTimer) { clearInterval(spriteTimer); spriteTimer = null; }
}
function playFrames(frames, fps) {
  clearSprite();
  if (!frames || !frames.length) return;
  if (frames.length === 1) { knightImg.src = frames[0]; return; }
  let i = 0;
  knightImg.src = frames[0];
  spriteTimer = setInterval(() => {
    i = (i + 1) % frames.length;
    knightImg.src = frames[i];
  }, 1000 / (fps || 8));
}
// === 宠物显示尺寸归一化（2026-08-05 修订：knight/pooh 图案框 240×208）===
// 需求：宠物“图案”本身显示到指定图案框尺寸（指实际角色像素，而非显示框留白），
// 任意动画都等比例缩放、不变形、不溢出，且与待机尺寸一致。
// 做法：固定一个矩形图案框（CSS 变量 --pet-box-w / --pet-box-h），.knight-img 用
// object-fit:contain 把任意素材（方/竖/横）等比缩放进框内，图案永远不拉伸、不溢出。
// 默认小骑士 / Pooh = 240×208；其他角色包默认 260×260（“其他不变”），也可在
// petpack.json 用 boxW/boxH 单独覆盖。容器顶部额外留 28px 给浮动交互按钮。
const PET_BOX_W = 126;     // 小骑士 / Pooh 图案框宽(px)：原 168 的 0.75 倍（等比缩放）
const PET_BOX_H = 187.5;   // 小骑士 / Pooh 图案框高(px)：原 250 的 0.75 倍（等比缩放）
const PACK_BOX_W = 260;    // 其他角色包（如 pupu）默认图案框宽（“其他不变”）
const PACK_BOX_H = 300;    // 其他角色包默认图案框高
const PET_BOTTOM_PAD = 4;  // 窗口底边留白：让脚底阴影可见、宠物仍基本贴边（计入窗口高度）
// 文字框（气泡）相对宠物的纵向间距，按状态动态：
//   骑士待机：220px（相对旧 100px 再上移 120px）
//   骑士非待机（其它心情/调戏/拖拽动图）：50px（相对旧 100px 下移 50px）
//   其它角色包（pooh 等）：100px（维持原值不变）
const IDLE_BUBBLE_GAP = 220;
const MOOD_BUBBLE_GAP = 50;
const PACK_BUBBLE_GAP = 100;
const BUBBLE_SIDE_PAD = 47; // 气泡单行显示需更宽窗口：w = petBoxW + 2*本值（两侧各留白）
let petBoxW = PET_BOX_W;   // 当前图案框宽（随角色包变化）
let petBoxH = PET_BOX_H;   // 当前图案框高（随角色包变化；启动时 applyPack 会按角色包覆盖）
let packWinHScale = 1;     // 角色包窗口高度缩放系数（petpack.json "winHScale"，默认 1）

// 应用固定图案框：写入 CSS 变量，并通知主进程把窗口贴合 图案框+顶部留白
function applyPetBox() {
  const root = document.documentElement;
  root.style.setProperty('--pet-box-w', petBoxW + 'px');
  root.style.setProperty('--pet-box-h', petBoxH + 'px');
  root.style.setProperty('--bubble-gap', currentBubbleGap() + 'px');
  root.style.setProperty('--bottom-pad', PET_BOTTOM_PAD + 'px');
  root.style.setProperty('--pack-h-scale', packWinHScale);
  requestPetSize();
}
// 当前是否允许主进程改窗口尺寸：菜单/面板/居中卡片由主进程接管窗口，此时不打扰
function canResizeWindow() {
  if (document.body.classList.contains('choice-mode')) return false;
  if (document.body.classList.contains('char-mode')) return false;
  if (document.body.classList.contains('log-mode')) return false;
  if (petContainer.classList.contains('expanded')) return false;
  return true;
}
let pendingPetSize = null; // 最近一次窗口尺寸调整的 Promise（拖拽开始时 await，避免基准竞态）
// 让主进程把窗口贴合到图案框尺寸（保持底部居中，宠物不“瞬移”）
function requestPetSize() {
  if (!isElectron || !canResizeWindow()) { pendingPetSize = null; return; }
  // 窗口高度 = (图案框高 + 气泡间距 + 底边留白) × 角色包窗口高度系数：
  // 宠物(flex-end)落窗口底边，winHScale 只裁图案框顶部透明区、不缩放图片。
  pendingPetSize = ipcRenderer.invoke('pet-size', {
    w: petBoxW + BUBBLE_SIDE_PAD * 2,
    h: Math.round((petBoxH + currentBubbleGap() + PET_BOTTOM_PAD) * packWinHScale)
  })
    .catch(() => null);
  return pendingPetSize;
}
// 兼容旧调用：图案框固定，无需按素材内禀尺寸重算（保留参数以免改动调用处）
function measureIdleBox() {
  applyPetBox();
}

// === 仅默认小骑士：非待机“心情”放大 1.5x，待机/idle 维持 1x ===
// 调戏/拖拽动图（独立物理交互层）不再放大，与待机同尺寸，避免调戏时宠物突兀变大、与 idle 不一致。
// pooh/其它角色包由 applyPack 控制尺寸，此处完全不干预。
function isKnightDefault() { return !currentPack; }
function isMagnified() {
  if (!isKnightDefault()) return false;
  if (currentMood && currentMood !== 'rest') return true;   // 仅“其它心情”放大 1.5x（study/work/...）
  return false;                                             // idle / rest / 调戏 / 拖拽：维持与待机一致的 1x
}
function currentBubbleGap() {
  if (!isKnightDefault()) return PACK_BUBBLE_GAP;     // pooh 等其它角色包：维持 100px 不变
  return isMagnified() ? MOOD_BUBBLE_GAP : IDLE_BUBBLE_GAP;
}
function refreshPetScale() {
  if (!isKnightDefault()) return;        // 非默认骑士（pooh 等）不动
  const mag = isMagnified();
  const tw = mag ? PET_BOX_W * 1.5 : PET_BOX_W;
  const th = mag ? PET_BOX_H * 1.5 : PET_BOX_H;
  if (tw !== petBoxW || th !== petBoxH) {
    petBoxW = tw; petBoxH = th;
    applyPetBox();                        // 写 CSS 变量 + 通知主进程贴合窗口（底部居中、向上扩）
  }
}

function applyIdle() {
  clearSprite();
  if (idleAsset.frames) { playFrames(idleAsset.frames, idleAsset.fps); measureIdleBox(idleAsset.frames[0]); }
  else { knightImg.src = idleAsset.src || DEFAULT_IMG; measureIdleBox(idleAsset.src || DEFAULT_IMG); }
  refreshPetScale(); // 回到闲置/待机：恢复基准尺寸 1x
}
function applyPack(pack) {
  currentPack = pack;
  // 图案框尺寸：默认小骑士 = 240×208；角色包可在 petpack.json 用 "boxW"/"boxH" 覆盖，
  // 未设置则其他角色包取默认 260×260（“其他不变”）
  petBoxW = pack ? (pack.boxW || PACK_BOX_W) : PET_BOX_W;
  petBoxH = pack ? (pack.boxH || PACK_BOX_H) : PET_BOX_H;
  // 窗口高度缩放系数（角色包可用 "winHScale" 让窗口更矮；只压缩图案框顶部透明区，
  // 宠物图片保持原尺寸不变 —— 由 CSS --pack-h-scale 同步缩小容器/舞台/气泡定位）
  packWinHScale = pack ? (Number(pack.winHScale) || 1) : 1;
  // idle
  if (pack && pack.idle) {
    idleAsset = pack.idle.frames
      ? { frames: pack.idle.frames, fps: pack.idle.fps || 8 }
      : { src: pack.idle.src };
  } else {
    idleAsset = IDLE_DEFAULT;
  }
  // 把显示框固定到当前角色包待机形象的实际尺寸，保证动画与待机尺寸一致
  measureIdleBox(idleAsset.src || (idleAsset.frames && idleAsset.frames[0]) || DEFAULT_IMG);
  // 心情覆盖
  for (const k of Object.keys(MOODS)) {
    const ov = pack && pack.moods && pack.moods[k];
    MOODS[k].packOverride = ov || null;
  }
  // 当前心情在新角色包中仍有覆盖 → 沿用；否则回到 idle（默认骑士）
  if (currentMood && MOODS[currentMood].packOverride) applyMood(currentMood);
  else { currentMood = null; applyIdle(); }
  renderCharUI(pack);
}
function renderCharUI(pack) {
  if (pack) {
    charName.textContent = '当前：' + (pack.name || '未命名角色包');
    charDesc.textContent = pack.author ? ('作者：' + pack.author) : '已应用自定义角色包';
    const pv = pack.idle ? (pack.idle.src || (pack.idle.frames && pack.idle.frames[0])) : null;
    if (pv) charPreviewImg.src = pv;
  } else {
    charName.textContent = '当前：小骑士（默认）';
    charDesc.textContent = '支持 Sprite 序列帧 / GIF / 立绘';
    charPreviewImg.src = DEFAULT_IMG;
  }
}
async function charImport() {
  if (!isElectron) { charStatus.textContent = '导入需在桌面程序（exe）中运行'; charStatus.className = 'char-status show err'; return; }
  try {
    const res = await ipcRenderer.invoke('char-pick');
    if (!res || !res.dir) return;
    if (res.error) {
      charStatus.textContent = '导入失败：' + res.error;
      charStatus.className = 'char-status show err';
      return;
    }
    localStorage.setItem('knightPackDir', res.dir);
    applyPack(res.pack);
    charStatus.textContent = '已导入：' + res.pack.name;
    charStatus.className = 'char-status show';
  } catch (e) {
    charStatus.textContent = '导入失败：' + (e && e.message ? e.message : e);
    charStatus.className = 'char-status show err';
  }
}
function charReset() {
  localStorage.removeItem('knightPackDir');
  currentPack = null;
  applyPack(null);
  charStatus.textContent = '已恢复默认小骑士';
  charStatus.className = 'char-status show';
}
async function charLoadPersisted() {
  const dir = localStorage.getItem('knightPackDir');
  if (!dir || !isElectron) { renderCharUI(null); return; }
  try {
    const res = await ipcRenderer.invoke('char-load', dir);
    if (res && res.pack) applyPack(res.pack);
    else renderCharUI(null);
  } catch (_) { renderCharUI(null); }
}
charImportBtn.addEventListener('click', (e) => { e.stopPropagation(); charImport(); });
charResetBtn.addEventListener('click', (e) => { e.stopPropagation(); charReset(); });
charCollapse.addEventListener('click', (e) => { e.stopPropagation(); exitCenteredPanel(); });

// === 桌面层级（常驻桌面 / 置顶 / 穿透 / 隐藏）===
let layerTop = true;     // 本地镜像，初始与主进程一致
let layerClick = false;
function refreshLayerUI() {
  const topState = document.getElementById('layerTopState');
  const clickState = document.getElementById('layerClickState');
  if (topState) topState.textContent = layerTop ? '开' : '关';
  if (clickState) clickState.textContent = layerClick ? '开' : '关';
  layerTopBtn.classList.toggle('active', layerTop);
  layerClickBtn.classList.toggle('active', layerClick);
}
function pushLayerTop(v) {
  layerTop = !!v;
  refreshLayerUI();
  if (isElectron) ipcRenderer.send('layer-set-top', layerTop);
}
function pushLayerClick(v) {
  layerClick = !!v;
  refreshLayerUI();
  if (isElectron) ipcRenderer.send('layer-set-click', layerClick);
}
layerTopBtn.addEventListener('click', (e) => { e.stopPropagation(); pushLayerTop(!layerTop); });
layerClickBtn.addEventListener('click', (e) => { e.stopPropagation(); pushLayerClick(!layerClick); });
layerHideBtn.addEventListener('click', (e) => { e.stopPropagation(); if (isElectron) ipcRenderer.send('layer-hide'); closeMenu(); });

// 主进程通知层级状态变化（如通过托盘/快捷键切换后回传）
if (isElectron) {
  ipcRenderer.on('layer-state', (e, s) => {
    if (!s) return;
    layerTop = !!s.top;
    layerClick = !!s.click;
    refreshLayerUI();
  });
  // 拉取初始状态
  ipcRenderer.invoke('layer-get-state').then((s) => { if (s) { layerTop = !!s.top; layerClick = !!s.click; refreshLayerUI(); } }).catch(() => {});
}

// === 开机自启动（托盘也可切换，状态双向同步）===
const autostartBtn = document.getElementById('autostart');
let autostartOn = false;
function refreshAutostartUI() {
  const st = document.getElementById('autostartState');
  if (st) st.textContent = autostartOn ? '开' : '关';
  if (autostartBtn) autostartBtn.classList.toggle('active', autostartOn);
}
function pushAutostart(v) {
  autostartOn = !!v;
  refreshAutostartUI();
  if (isElectron) ipcRenderer.send('autostart-set', autostartOn);
}
if (autostartBtn) {
  autostartBtn.addEventListener('click', (e) => { e.stopPropagation(); pushAutostart(!autostartOn); });
}
if (isElectron) {
  // 托盘里切换后主进程回推真实状态
  ipcRenderer.on('autostart-state', (e, s) => {
    if (!s) return;
    autostartOn = !!s.on;
    refreshAutostartUI();
  });
  ipcRenderer.invoke('autostart-get').then((s) => { if (s) { autostartOn = !!s.on; refreshAutostartUI(); } }).catch(() => {});
}

// === 调戏模式：点击「气泡」即弹出功能选择，用来退出调戏 ===
// 仅调戏模式下气泡可点击；pointerdown 阻止冒泡，避免触发宠物拖拽/晃动
speechBubble.addEventListener('pointerdown', (e) => {
  if (activeFunc !== 'tease') return;
  e.stopPropagation();
});
speechBubble.addEventListener('click', (e) => {
  if (activeFunc !== 'tease') return;
  e.stopPropagation();
  showMenu(); // 弹出功能选择：选其它功能或再点宠物即退出调戏
});

collapseBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  exitCenteredPanel();
});

// === 指针事件：区分「轻点」与「拖拽窗口」，阈值灵敏避免误判 ===
let pressing = false;
let didDrag = false;
let pressStart = { x: 0, y: 0 };
let pressLast = { x: 0, y: 0 };
const DRAG_THRESHOLD = 5;

// 拖拽时显示的挣扎动作（独立于心情层）
function dragAssetSrc() {
  if (!currentPack || !currentPack.drag) return DRAG_ANIM;
  return currentPack.drag.anim || currentPack.drag.src || DRAG_ANIM;
}

// 恢复当前形象（闲置或当前心情），供调戏/拖拽等临时动作结束后复用
function restoreVisual() {
  // 清除角色包拖拽缩放（纯视觉 transform），恢复原始展示尺寸
  knightImg.style.transform = '';
  if (currentMood) {
    const m = MOODS[currentMood];
    const ov = m.packOverride;
    if (ov && ov.frames) playFrames(ov.frames, ov.fps || 8);
    else if (ov && ov.src) knightImg.src = ov.src;
    else knightImg.src = m.anim || m.img;
  } else {
    applyIdle();
  }
}

// 调戏动作（独立交互层，不进心情）：点一下随机播放一个真动作动画，播完回当前形象
function teaseAssetSrc() {
  let list = TEASE_ANIMS;
  if (currentPack && Array.isArray(currentPack.tease) && currentPack.tease.length) {
    const custom = currentPack.tease.map((t) => t.anim || t.src).filter(Boolean);
    if (custom.length) list = custom;
  }
  return list[Math.floor(Math.random() * list.length)];
}

let teaseVisualActive = false;
// 兜底：缺少调戏素材时仍给一个肢体晃动 + 俏皮话
function playWiggleFallback(phrase) {
  knight.classList.remove('wiggle');
  void knight.offsetWidth; // 强制重排以重启动画
  knight.classList.add('wiggle');
  clearTimeout(animTimeout);
  animTimeout = setTimeout(() => knight.classList.remove('wiggle'), 600);
  speechBubble.textContent = phrase || TEASE_PHRASES[Math.floor(Math.random() * TEASE_PHRASES.length)];
  speechBubble.classList.add('show');
  clearTimeout(tipTimeout);
  tipTimeout = setTimeout(() => speechBubble.classList.remove('show'), 2200);
}

function playTeaseAnim(phrase) {
  const src = teaseAssetSrc();
  if (!src) { playWiggleFallback(phrase); return; }
  clearSprite();                       // 暂停 idle/mood 序列帧
  clearTimeout(animTimeout);
  teaseVisualActive = true;
  refreshPetScale(); // 调戏动图维持与待机一致的 1x（不再放大），尺寸随 idle
  speechBubble.textContent = phrase || TEASE_PHRASES[Math.floor(Math.random() * TEASE_PHRASES.length)];
  speechBubble.classList.add('show');
  clearTimeout(tipTimeout);
  tipTimeout = setTimeout(() => speechBubble.classList.remove('show'), 2200);
  // 1) 先晃动（被戳的即时反应，恢复原始调戏手感）
  knight.classList.remove('wiggle');
  void knight.offsetWidth;             // 强制重排以重启 CSS 动画
  knight.classList.add('wiggle');
  // 2) 晃动结束后播放真动作动画（弹跳躲闪 / 假装生气跺脚）
  animTimeout = setTimeout(() => {
    knight.classList.remove('wiggle');
    knightImg.src = src;              // 播放一次（loop=1），播完停在末帧
    // 3) 动画结束后恢复当前形象（闲置 / 当前心情）
    animTimeout = setTimeout(() => {
      teaseVisualActive = false;
      restoreVisual();
    }, TEASE_ANIM_MS);
  }, 550);
}

function setDragVisual() {
  if (dragVisualActive) return;
  dragVisualActive = true;
  refreshPetScale(); // 拖拽挣扎动图维持与待机一致的 1x（不再放大）
  clearSprite(); // 暂停 idle Sprite 序列帧
  knightImg.src = dragAssetSrc();
  // POOH/角色包：拖拽期间展示尺寸缩至当前 0.6（纯视觉 transform，脚底不动，不动窗口/数据/逻辑）
  if (currentPack) {
    knightImg.style.transformOrigin = 'bottom center';
    knightImg.style.transform = 'scale(0.6)';
  }
  speechBubble.textContent = STRUGGLE_PHRASES[Math.floor(Math.random() * STRUGGLE_PHRASES.length)];
  speechBubble.classList.add('show');
  clearTimeout(tipTimeout);
  tipTimeout = setTimeout(() => speechBubble.classList.remove('show'), 2600);
}

function clearDragVisual() {
  if (!dragVisualActive) return;
  dragVisualActive = false;
  restoreVisual();
}

function isControlTarget(target) {
  return target.closest('.window-controls') ||
         target.closest('.timer-controls') ||
         target.closest('.mode-tabs') ||
         target.closest('.collapse-btn') ||
         target.closest('.title-bar');
}

let winStart = { x: 0, y: 0 };   // 拖拽基准：进入拖拽态时窗口左上角屏幕坐标
let dragReady = false;           // 拖拽基准采样完成（避免 await 期间用默认值发移动）

knightStage.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;            // 仅响应左键
  if (isControlTarget(e.target)) return; // 控件区域不触发拖拽/互动
  pressing = true;
  didDrag = false;
  dragReady = false;
  pressStart.x = e.screenX;
  pressStart.y = e.screenY;
  pressLast.x = e.screenX;
  pressLast.y = e.screenY;
});

// 进入拖拽态后采样基准（窗口位置 + 鼠标位置）。setDragVisual 可能触发 pet-size
// 异步调整窗口（默认骑士心情 1.5x→1x），必须等窗口稳定后再采样，基准才不会错位。
async function settleDragBase(e) {
  if (pendingPetSize) { try { await pendingPetSize; } catch (_) {} }
  try {
    const b = ipcRenderer.sendSync('get-bounds');
    winStart.x = b.x;
    winStart.y = b.y;
  } catch (_) {}
  pressStart.x = e.screenX;   // 重置鼠标基准为“进入拖拽态”位置
  pressStart.y = e.screenY;
  dragReady = true;
}

window.addEventListener('pointermove', (e) => {
  if (!pressing) return;
  const totalDx = e.screenX - pressStart.x;
  const totalDy = e.screenY - pressStart.y;
  if (!didDrag && (Math.abs(totalDx) > DRAG_THRESHOLD || Math.abs(totalDy) > DRAG_THRESHOLD)) {
    didDrag = true;
    setDragVisual();
    settleDragBase(e); // 异步采样基准；采样完成前不发送移动
    return;
  }
  if (didDrag && dragReady) {
    e.preventDefault();
    // 绝对定位：目标窗口 = 基准窗口 + (当前鼠标 − 基准鼠标)。每帧独立计算，
    // 事件丢失/重复/窗口尺寸变化都不再累积偏移，最终位置精确等于鼠标总位移。
    if (isElectron) {
      const tx = winStart.x + (e.screenX - pressStart.x);
      const ty = winStart.y + (e.screenY - pressStart.y);
      ipcRenderer.send('window-move-to', Math.round(tx), Math.round(ty));
    }
  }
});

function endPress() {
  if (!pressing) return;
  pressing = false;
  const wasDrag = didDrag;
  clearDragVisual(); // 若拖拽中则恢复当前 idle/心情形象
  if (!wasDrag) {
    handlePetTap(); // 未发生拖动 → 视为一次点击
  }
  didDrag = false;
  dragReady = false;
}

window.addEventListener('pointerup', endPress);
window.addEventListener('pointercancel', () => { pressing = false; didDrag = false; dragReady = false; clearDragVisual(); });

// === 窗口控制 ===
minimizeBtn.addEventListener('click', () => {
  idleCollapse();
});

// 面板上的 × ：只收起面板回到闲置宠物，绝不退出程序
// （退出程序统一走功能菜单里的「退出程序」）
closeBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  idleCollapse();
});

// === 右键菜单（兜底逃生口：任何模式下右键都能唤出功能选择框；选择框打开时右键关闭）===
window.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  if (choiceOpen) closeMenu();
  else showMenu();
});

// 启动时载入已保存的联机配置（房间码/服务器地址）与角色包
loadNetConfig();
measureIdleBox(DEFAULT_IMG); // 先用默认小骑士待机尺寸固定显示框（无角色包时即最终值）
charLoadPersisted();
maybeAutoConnect(); // 若开启「自动连接」且已存房间，则打开程序即自动连
