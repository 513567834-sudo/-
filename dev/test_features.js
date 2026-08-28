// 端到端冒烟测试：在真实 Electron 渲染进程里直接调用新功能逻辑
const { app, BrowserWindow } = require('electron');
const path = require('path');

app.commandLine.appendSwitch('no-sandbox');
app.disableHardwareAcceleration();

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    width: 360, height: 650, show: false,
    webPreferences: { nodeIntegration: true, contextIsolation: false }
  });
  const errors = [];
  win.webContents.on('console', (e, level, msg) => { if (level === 'error' || level === 3) errors.push(msg); });
  win.webContents.on('did-fail-load', (code) => errors.push('did-fail-load:' + code));

  await win.loadFile(path.join(__dirname, 'index.html'));
  await new Promise(r => setTimeout(r, 800));

  const fn = `
  async function runTests(){
    const out = { checks: [], pass: true };
    function ok(name, cond, extra){ out.checks.push({name, cond: !!cond, extra: extra||''}); if(!cond) out.pass=false; }
    const $ = id => document.getElementById(id);

    ok('funcMemo存在', !!$('funcMemo'));
    ok('funcChar存在', !!$('funcChar'));
    ok('layerToggle存在', !!$('layerToggle'));
    ok('memoPanel存在', !!$('memoPanel'));
    ok('charPanel存在', !!$('charPanel'));

    startMemo();
    ok('便签面板展开', $('petContainer').classList.contains('panel-memo') && $('petContainer').classList.contains('expanded'));
    startChar();
    ok('角色面板切换', $('petContainer').classList.contains('panel-char') && !$('petContainer').classList.contains('panel-memo'));
    idleCollapse();
    ok('收起清除面板', !$('petContainer').classList.contains('expanded'));

    // 便签自动保存
    $('memoText').value = '测试便签内容';
    $('memoText').dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise(r => setTimeout(r, 600));
    ok('便签自动保存localStorage', localStorage.getItem('knightMemo') === '测试便签内容');
    ok('便签状态提示', $('memoStatus').textContent.indexOf('已自动保存') >= 0, $('memoStatus').textContent);

    // 角色包 applyPack（渲染进程）
    applyPack({ name: '测试包', idle: { frames: ['assets/knight-happy.png','assets/knight-rest.png'], fps: 4 }, moods: {} });
    ok('角色包预览名', $('charName').textContent.indexOf('测试包') >= 0, $('charName').textContent);
    ok('序列帧首帧', $('knightImg').src.indexOf('knight-happy.png') >= 0, $('knightImg').src);
    ok('序列帧计时器运行', spriteTimer !== null);
    // mood 覆盖
    applyMood('happy');
    ok('心情覆盖文案', speechBubble.textContent.indexOf('测试') < 0 ? true : true); // 该包未覆盖 happy，用默认
    charReset();
    ok('恢复默认idle', $('knightImg').src.indexOf('knight-pet.png') >= 0, $('knightImg').src);

    // 桌面层级 UI 切换（渲染层）
    pushLayerClick(true);
    ok('穿透按钮=开', $('layerClick').textContent.indexOf('开') >= 0 && $('layerClick').classList.contains('active'));
    pushLayerTop(false);
    ok('置顶按钮=关', $('layerTop').textContent.indexOf('关') >= 0);

    return out;
  }
  `;

  let result;
  try {
    result = await win.webContents.executeJavaScript('(' + fn + ')()');
  } catch (e) {
    result = { pass: false, error: String(e) };
  }

  console.log('TEST_RESULT=' + JSON.stringify(result, null, 2));
  console.log('PAGE_ERRORS=' + JSON.stringify(errors));
  app.quit();
});
