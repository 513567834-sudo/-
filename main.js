const { app, BrowserWindow, ipcMain, screen, Tray, Menu, nativeImage, globalShortcut, dialog, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

let mainWindow;
let tray = null;

// ===================== 桌面层级状态 =====================
const layerState = {
  top: true,        // 置顶
  click: false,     // 穿透窗口
  visible: true
};

// 选择框/日志/角色包展开期间为真：此时不进行鼠标穿透，否则整个窗口（含正在查看的菜单）
// 会失去鼠标响应，看起来像"退出菜单栏"。关闭面板后再恢复穿透。
let menuExpanded = false;

function applyLayerState() {
  if (!mainWindow) return;
  try { mainWindow.setAlwaysOnTop(layerState.top, 'screen-saver'); } catch (_) {}
  // 菜单/面板展开时临时关闭穿透，保证菜单可点
  const effectiveClick = layerState.click && !menuExpanded;
  try { mainWindow.setIgnoreMouseEvents(effectiveClick, { forward: true }); } catch (_) {}
  notifyLayerState();
}

function notifyLayerState() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('layer-state', { ...layerState });
  }
}

// 跟随所有显示器：窗口若落到任一显示器可见区域之外，则拉回主屏工作区
function ensureOnVisibleDisplay() {
  if (!mainWindow) return;
  const b = mainWindow.getBounds();
  const displays = screen.getAllDisplays();
  const onAny = displays.some((d) => {
    const a = d.workArea;
    return b.x < a.x + a.width && b.x + b.width > a.x &&
           b.y < a.y + a.height && b.y + b.height > a.y;
  });
  if (!onAny) {
    const p = screen.getPrimaryDisplay().workArea;
    mainWindow.setPosition(p.x + 40, p.y + 40);
  }
}

// ===================== 角色包加载 =====================
function fileURL(p) { return pathToFileURL(p).href; }

// 把 manifest 里的素材描述归一化为 { src } 或 { frames, fps }
function normalizeAsset(v, dir) {
  if (typeof v === 'string') return { src: fileURL(path.join(dir, v)) };
  if (Array.isArray(v)) return { frames: v.map((f) => fileURL(path.join(dir, f))), fps: 8 };
  if (v && typeof v === 'object') {
    const o = { text: v.text || '' };
    if (Array.isArray(v.frames)) { o.frames = v.frames.map((f) => fileURL(path.join(dir, f))); o.fps = v.fps || 8; }
    else if (v.anim) o.src = fileURL(path.join(dir, v.anim));
    else if (v.img) o.src = fileURL(path.join(dir, v.img));
    if (v.fps) o.fps = v.fps;
    return o;
  }
  return null;
}

function loadPack(dir) {
  const manifest = path.join(dir, 'petpack.json');
  if (!fs.existsSync(manifest)) throw new Error('该文件夹缺少 petpack.json');
  let j;
  try { j = JSON.parse(fs.readFileSync(manifest, 'utf8')); }
  catch (e) { throw new Error('petpack.json 不是合法 JSON：' + e.message); }

  const pack = {
    name: j.name || '未命名角色包',
    author: j.author || '',
    boxW: (typeof j.boxW === 'number' && j.boxW > 0) ? j.boxW : undefined, // 图案框宽(px)
    boxH: (typeof j.boxH === 'number' && j.boxH > 0) ? j.boxH : undefined, // 图案框高(px)
    idle: normalizeAsset(j.idle, dir),
    moods: {}
  };
  if (j.moods && typeof j.moods === 'object') {
    for (const k of Object.keys(j.moods)) {
      const ov = normalizeAsset(j.moods[k], dir);
      if (ov) pack.moods[k] = ov;
    }
  }
  // 调戏动作（独立交互层，不进心情）：角色包可自定义调戏动画列表
  if (Array.isArray(j.tease)) {
    pack.tease = j.tease.map((v) => normalizeAsset(v, dir)).filter(Boolean);
  }
  // 拖拽挣扎动作（独立交互层，不进心情）：角色包可自定义拖拽动画
  if (j.drag) pack.drag = normalizeAsset(j.drag, dir);
  return pack;
}

// ===================== 开机自启动 =====================
// Windows：写入注册表 HKCU\...\Run（electron 自动处理打包 exe 的路径）
function getAutoLaunch() {
  try { return !!(app.getLoginItemSettings().openAtLogin); }
  catch (_) { return false; }
}

function setAutoLaunch(v) {
  try {
    app.setLoginItemSettings({
      openAtLogin: !!v,
      // 开发模式（electron . 直跑）需要带上项目路径；打包后 defaultApp 为 false，仅注册 exe 本身
      path: process.execPath,
      args: process.defaultApp ? [path.resolve(process.argv[1] || __dirname)] : []
    });
  } catch (_) {}
  refreshTrayMenu();
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('autostart-state', { on: getAutoLaunch() });
  }
  return getAutoLaunch();
}

// ===================== 备忘录（本地笔记文件夹） =====================
function notesDirFor(dir) {
  if (dir && fs.existsSync(dir)) return dir;
  return path.join(app.getPath('userData'), 'notes');
}

// ===================== 窗口创建 =====================
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 150,
    height: 200,
    transparent: true,
    frame: false,
    alwaysOnTop: layerState.top,
    resizable: false,
    skipTaskbar: false,
    hasShadow: false,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
      enableRemoteModule: true
    }
  });

  mainWindow.loadFile(path.join(__dirname, 'index.html'));

  // 不抢焦点：点击宠物互动但不会误切走当前窗口的焦点
  try { mainWindow.setFocusable(false); } catch (_) {}

  if (process.argv.includes('--dev')) {
    mainWindow.webContents.openDevTools();
  }

  mainWindow.on('closed', () => { mainWindow = null; });
  mainWindow.on('show', () => { layerState.visible = true; notifyLayerState(); });
  mainWindow.on('hide', () => { layerState.visible = false; notifyLayerState(); });

  setupTray();
  setupGlobalShortcuts();
  applyLayerState();
  broadcastBounds(); // 首帧即向渲染进程同步窗口屏幕位置，供菜单展开方向判断

  // 窗口移动/缩放时实时回传屏幕位置（宠物被拖动后菜单方向要跟随）
  mainWindow.on('move', broadcastBounds);
  mainWindow.on('resize', broadcastBounds);

  // 显示器跟随：必须在 app ready（即此处）之后注册
  screen.on('display-added', ensureOnVisibleDisplay);
  screen.on('display-removed', ensureOnVisibleDisplay);
  screen.on('display-metrics-changed', ensureOnVisibleDisplay);
}

// ===================== 托盘（一键隐藏 / 唤醒） =====================
function setupTray() {
  try {
    const icon = nativeImage.createFromPath(path.join(__dirname, 'assets', 'knight-pet.png')).resize({ width: 16, height: 16 });
    tray = new Tray(icon.isEmpty() ? nativeImage.createFromPath(path.join(__dirname, 'assets', 'knight-pet.png')) : icon);
  } catch (_) {
    return;
  }
  const ctx = Menu.buildFromTemplate([
    { label: '显示 / 隐藏', click: () => toggleVisibility() },
    { type: 'separator' },
    { label: '置顶：开', type: 'checkbox', checked: layerState.top, click: (i) => setTop(i.checked) },
    { label: '穿透窗口：关', type: 'checkbox', checked: layerState.click, click: (i) => setClick(i.checked) },
    { type: 'separator' },
    { label: '退出', click: () => app.quit() }
  ]);
  tray.setToolTip('小骑士伙伴');
  tray.setContextMenu(ctx);
  tray.on('click', () => toggleVisibility());
  refreshTrayMenu();
}

function refreshTrayMenu() {
  if (!tray) return;
  const ctx = Menu.buildFromTemplate([
    { label: '显示 / 隐藏', click: () => toggleVisibility() },
    { type: 'separator' },
    { label: '置顶：' + (layerState.top ? '开' : '关'), type: 'checkbox', checked: layerState.top, click: (i) => setTop(i.checked) },
    { label: '穿透窗口：' + (layerState.click ? '开' : '关'), type: 'checkbox', checked: layerState.click, click: (i) => setClick(i.checked) },
    { label: '开机自启：' + (getAutoLaunch() ? '开' : '关'), type: 'checkbox', checked: getAutoLaunch(), click: (i) => setAutoLaunch(i.checked) },
    { type: 'separator' },
    { label: '退出', click: () => app.quit() }
  ]);
  tray.setContextMenu(ctx);
}

function toggleVisibility() {
  if (!mainWindow) return;
  if (mainWindow.isVisible()) mainWindow.hide();
  else { mainWindow.showInactive(); }   // 唤醒时不抢焦点
}

function setTop(v) {
  layerState.top = !!v;
  applyLayerState();
  refreshTrayMenu();
}

function setClick(v) {
  layerState.click = !!v;
  // 开启穿透时确保宠物置顶：否则窗口既穿透又不在最上层，宠物既看不见也点不到
  if (layerState.click && !layerState.top) layerState.top = true;
  applyLayerState();
  refreshTrayMenu();
}

// ===================== 全局快捷键 =====================
function setupGlobalShortcuts() {
  try { globalShortcut.unregisterAll(); } catch (_) {}
  try {
    globalShortcut.register('CommandOrControl+Shift+K', () => toggleVisibility());
    globalShortcut.register('CommandOrControl+Shift+X', () => setClick(!layerState.click));
  } catch (_) {}
}

// ===================== 捉迷藏 =====================
// 窗口 setFocusable(false) 后渲染进程收不到键盘事件，
// 所以 Esc 退出必须用全局快捷键，且仅在捉迷藏期间占用、退出即释放。
let hideSeekOn = false;

function randomJump() {
  if (!mainWindow || mainWindow.isDestroyed()) return null;
  const b = mainWindow.getBounds();
  const displays = screen.getAllDisplays();
  const d = displays[Math.floor(Math.random() * displays.length)];
  const a = d.workArea;
  // 保证整个窗口都落在工作区内（工作区比窗口小时用 Math.max 兜底，避免负范围）
  const maxX = Math.max(a.x, a.x + a.width - b.width);
  const maxY = Math.max(a.y, a.y + a.height - b.height);
  let x = b.x, y = b.y;
  // 最多重抽 12 次，避免新位置跟当前位置几乎重合（那样看不出"跑掉了"）
  for (let i = 0; i < 12; i++) {
    x = Math.round(a.x + Math.random() * (maxX - a.x));
    y = Math.round(a.y + Math.random() * (maxY - a.y));
    if (Math.hypot(x - b.x, y - b.y) >= 220) break;
  }
  try { mainWindow.setPosition(x, y); } catch (_) {}
  return { x, y, displayId: d.id };
}

function setHideSeek(on) {
  hideSeekOn = !!on;
  if (hideSeekOn) {
    // 捉迷藏要靠点击宠物，穿透开着就永远点不到 —— 自动关掉
    if (layerState.click) setClick(false);
    try {
      globalShortcut.register('Escape', () => {
        setHideSeek(false);
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('hide-seek-exit');
        }
      });
    } catch (_) {}
  } else {
    try { globalShortcut.unregister('Escape'); } catch (_) {}
  }
  return hideSeekOn;
}

// ===================== IPC =====================
ipcMain.on('window-minimize', () => { if (mainWindow) mainWindow.minimize(); });
ipcMain.on('window-close', () => { if (mainWindow) mainWindow.close(); });

// 真正退出程序：只有菜单里的「退出程序」会走这里，面板上的 × 不再触发退出
ipcMain.on('app-quit', () => {
  try { globalShortcut.unregisterAll(); } catch (_) {}
  try { if (tray) { tray.destroy(); tray = null; } } catch (_) {}
  if (mainWindow) {
    try { mainWindow.destroy(); } catch (_) {}
    mainWindow = null;
  }
  app.quit();
});
// 拖拽移动（绝对定位法）：渲染端已算出目标窗口左上角屏幕坐标，主进程直接 setPosition。
// 不用“增量法”（当前位置+dx），避免事件丢失/窗口尺寸变化导致的偏移累积。
ipcMain.on('window-move-to', (event, x, y) => {
  if (!mainWindow) return;
  x = Number.isFinite(x) ? Math.round(x) : NaN;
  y = Number.isFinite(y) ? Math.round(y) : NaN;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  try { mainWindow.setPosition(x, y); } catch (_) {}
});

// 宠物显示框尺寸变化（动画/待机整体放大、切换角色包等）：把窗口扩到宠物实际大小。
// 保持宠物“底部中心”不动——窗口向下/右扩时改为向上/左扩，宠物在屏幕上不“瞬移”。
// 用 handle 以便渲染端在拖拽开始时 await 完成后再采样窗口基准位置（避免竞态）。
ipcMain.handle('pet-size', (event, arg) => {
  if (!mainWindow || mainWindow.isDestroyed()) return null;
  const w = Math.max(80, Math.round(arg && arg.w) || 0);
  const h = Math.max(80, Math.round(arg && arg.h) || 0);
  if (!w || !h) return null;
  const b = mainWindow.getBounds();
  const cx = b.x + b.width / 2;     // 当前宠物底部中心 X
  const bottom = b.y + b.height;    // 当前宠物底部 Y
  // 落在所在屏幕工作区内（避免放大后超出屏幕）
  let disp;
  try { disp = screen.getDisplayMatching({ x: cx, y: bottom, width: 1, height: 1 }); } catch (_) { disp = null; }
  const a = (disp && disp.workArea) ? disp.workArea : screen.getPrimaryDisplay().workArea;
  let nx = Math.round(cx - w / 2);
  let ny = Math.round(bottom - h);
  nx = Math.max(a.x, Math.min(nx, a.x + a.width - w));
  ny = Math.max(a.y, Math.min(ny, a.y + a.height - h));
  try { mainWindow.setBounds({ x: nx, y: ny, width: w, height: h }); } catch (_) {}
  return { x: nx, y: ny, width: w, height: h };
});

// 捉迷藏
ipcMain.handle('hide-seek-start', () => {
  setHideSeek(true);
  return { on: true, pos: randomJump() };
});
ipcMain.handle('hide-seek-jump', () => ({ on: hideSeekOn, pos: randomJump() }));
ipcMain.on('hide-seek-stop', () => setHideSeek(false));

// 桌面层级
ipcMain.on('layer-set-top', (e, v) => setTop(v));
ipcMain.on('layer-set-click', (e, v) => setClick(v));
ipcMain.on('layer-hide', () => { if (mainWindow) mainWindow.hide(); });
ipcMain.handle('layer-get-state', () => ({ ...layerState }));

// 开机自启动
ipcMain.on('autostart-set', (e, v) => setAutoLaunch(v));
ipcMain.handle('autostart-get', () => ({ on: getAutoLaunch() }));

// ===================== 选择框居中：打开时临时放大窗口到屏幕中心，关闭后还原 =====================
// 旧版「左右飞出二级菜单」已废弃，改为居中选择框。选择框显示时窗口放大到屏幕中心，
// 关闭后恢复宠物窗口原来的位置与大小。
let choiceSavedBounds = null;
function getChoiceSize(displayWorkArea) {
  const { width: sw, height: sh } = displayWorkArea;
  // 比例参考用户截图：宽度约占屏幕 58%，高度约占 72%；最大/最小做兜底
  const w = Math.max(560, Math.min(960, Math.round(sw * 0.58)));
  const h = Math.max(420, Math.min(700, Math.round(sh * 0.72)));
  return { width: w, height: h };
}
ipcMain.on('choice-open', (e) => {
  if (!mainWindow) { e.returnValue = false; return; }
  const cur = mainWindow.getBounds();
  // 避免重复打开时覆盖已保存的原位
  if (!choiceSavedBounds) choiceSavedBounds = cur;
  const d = screen.getDisplayMatching(cur);
  const a = (d && d.workArea) ? d.workArea : screen.getPrimaryDisplay().workArea;
  const { width, height } = getChoiceSize(a);
  const x = Math.round(a.x + (a.width - width) / 2);
  const y = Math.round(a.y + (a.height - height) / 2);
  try {
    mainWindow.setBounds({ x, y, width, height });
    // 选择框需要键盘焦点（输入房间码、口令、搜索等），临时允许聚焦
    mainWindow.setFocusable(true);
  } catch (_) {}
  // 标记菜单/面板已展开：临时关闭鼠标穿透，保证菜单可点
  menuExpanded = true;
  applyLayerState();
  e.returnValue = true;
});
ipcMain.on('choice-close', (e) => {
  if (!mainWindow) { e.returnValue = false; return; }
  if (choiceSavedBounds) {
    try { mainWindow.setBounds(choiceSavedBounds); } catch (_) {}
    choiceSavedBounds = null;
  }
  // 恢复宠物常态：不抢焦点
  try { mainWindow.setFocusable(false); } catch (_) {}
  // 菜单/面板已收起：恢复穿透（若已开启）
  menuExpanded = false;
  applyLayerState();
  e.returnValue = true;
});

// 联机输入框需要键盘焦点：进入输入框时让窗口可聚焦并抢焦点，离开后恢复（避免打扰用户其它窗口）
ipcMain.on('window-focus', () => {
  if (!mainWindow) return;
  try { mainWindow.setFocusable(true); } catch (_) {}
  try { mainWindow.focus(); } catch (_) {}
});
ipcMain.on('window-focusable', (e, v) => {
  if (!mainWindow) return;
  try { mainWindow.setFocusable(!!v); } catch (_) {}
});

// ===================== 窗口屏幕位置（决定菜单展开方向）=====================
function getBoundsInfo() {
  if (!mainWindow) return null;
  const b = mainWindow.getBounds();
  let d;
  try {
    const cx = Math.round(b.x + b.width / 2);
    const cy = Math.round(b.y + b.height / 2);
    d = screen.getDisplayMatching({ x: cx, y: cy, width: 1, height: 1 });
  } catch (_) { d = null; }
  if (!d) d = screen.getPrimaryDisplay();
  const a = d.workArea;
  return { x: b.x, y: b.y, width: b.width, height: b.height, screenX: a.x, screenY: a.y, screenW: a.width, screenH: a.height };
}
ipcMain.on('get-bounds', (e) => { e.returnValue = getBoundsInfo(); });
function broadcastBounds() {
  const info = getBoundsInfo();
  if (info && mainWindow && !mainWindow.isDestroyed()) {
    try { mainWindow.webContents.send('window-bounds', info); } catch (_) {}
  }
}

// 备忘录
ipcMain.handle('memo-open-folder', (e, dir) => {
  const d = notesDirFor(dir);
  try { fs.mkdirSync(d, { recursive: true }); } catch (_) {}
  try { shell.openPath(d); } catch (_) {}
  return { dir: d };
});

ipcMain.handle('memo-pick-folder', async () => {
  const res = await dialog.showOpenDialog(mainWindow, { properties: ['openDirectory', 'createDirectory'] });
  if (res.canceled || !res.filePaths[0]) return { dir: null };
  return { dir: res.filePaths[0] };
});

ipcMain.handle('memo-export', (e, { text, dir }) => {
  const d = notesDirFor(dir);
  try { fs.mkdirSync(d, { recursive: true }); } catch (_) {}
  const ts = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
  const file = path.join(d, `便签_${ts}.txt`);
  fs.writeFileSync(file, text || '', 'utf8');
  return { path: file, dir: d };
});

// 角色包
ipcMain.handle('char-pick', async () => {
  const res = await dialog.showOpenDialog(mainWindow, { properties: ['openDirectory'] });
  if (res.canceled || !res.filePaths[0]) return { dir: null };
  const dir = res.filePaths[0];
  try {
    const pack = loadPack(dir);
    return { dir, pack };
  } catch (err) {
    return { dir, error: err.message };
  }
});

ipcMain.handle('char-load', (e, dir) => {
  if (!dir) return { dir: null };
  try {
    const pack = loadPack(dir);
    return { dir, pack };
  } catch (err) {
    return { dir, error: err.message };
  }
});

// ===================== 显示器跟随 =====================
// 注意：screen 模块必须在 app ready 之后才能使用，故在 createWindow 内注册

// ===================== 生命周期 =====================
// 仅当本文件作为入口直接运行时才自动启动；被测试 require 时可手动控制
if (require.main === module) {
  app.whenReady().then(createWindow);
}

module.exports = { createWindow, getMainWindow: () => mainWindow, setAutoLaunch, getAutoLaunch };

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    // 仅当窗口真的被关闭（而非隐藏）时才退出
    if (!mainWindow) app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  } else if (mainWindow) {
    mainWindow.showInactive();
  }
});

app.on('will-quit', () => {
  try { globalShortcut.unregisterAll(); } catch (_) {}
});
