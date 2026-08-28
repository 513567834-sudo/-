const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');

const SRC = 'C:\\Users\\Administrator\\WorkBuddy\\桌面宠物';
const RELAY = 'ws://localhost:8080';
const ROOM = 'nettest';
const LOG = path.join(SRC, 'test-electron', 'net_debug.log');

function log(...a) { fs.appendFileSync(LOG, a.join(' ') + '\n'); }
fs.writeFileSync(LOG, 'START ' + new Date().toISOString() + '\n');

process.on('unhandledRejection', (e) => { log('UNHANDLED_REJECTION', e && e.stack || e); });
process.on('uncaughtException', (e) => { log('UNCAUGHT', e && e.stack || e); });

app.commandLine.appendSwitch('no-sandbox');
app.commandLine.appendSwitch('disable-gpu');
app.commandLine.appendSwitch('disable-dev-shm-usage');
app.commandLine.appendSwitch('no-proxy-server');
app.commandLine.appendSwitch('proxy-bypass-list', '*');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function setupWindow(name) {
  log('setup', name);
  const win = new BrowserWindow({
    width: 400, height: 700, show: false,
    frame: true, transparent: false,
    webPreferences: { nodeIntegration: true, contextIsolation: false }
  });
  win.webContents.on('did-fail-load', (e, code, desc) => log(name, 'did-fail-load', code, desc));
  win.webContents.on('crashed', () => log(name, 'crashed'));
  win.on('closed', () => log(name, 'closed'));

  try {
    await win.loadFile(path.join(SRC, 'index.html'));
    log('loaded', name);
  } catch (e) {
    log(name, 'loadFile error', e.message);
    throw e;
  }
  await win.webContents.executeJavaScript(`
    (function(){
      document.getElementById('netToggle').dispatchEvent(new MouseEvent('click', { bubbles: true }));
      document.getElementById('netRoomInput').value = '${ROOM}';
      document.getElementById('netServerInput').value = '${RELAY}';
      document.getElementById('netConnect').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    })()
  `);
  log('connect dispatched', name);
  return win;
}

async function waitConnected(win, label) {
  for (let i = 0; i < 40; i++) {
    const txt = await win.webContents.executeJavaScript(`document.getElementById('netStatus').textContent`);
    if (txt.indexOf('已连接') === 0) { log(label, 'connected:', txt); return true; }
    await sleep(200);
  }
  const txt = await win.webContents.executeJavaScript(`document.getElementById('netStatus').textContent`);
  const cls = await win.webContents.executeJavaScript(`document.getElementById('netStatus').className`);
  const wsState = await win.webContents.executeJavaScript(`(typeof netWs!=='undefined'&&netWs)?netWs.readyState:-1`);
  log(label, 'connect timeout, text=', txt, 'cls=', cls, 'wsState=', wsState);
  return false;
}

app.whenReady().then(async () => {
  let ok = false;
  let detail = {};
  try {
    const winA = await setupWindow('A');
    const winB = await setupWindow('B');
    const aOk = await waitConnected(winA, 'A');
    const bOk = await waitConnected(winB, 'B');
    detail.A_connected = aOk; detail.B_connected = bOk;
    if (!aOk || !bOk) throw new Error('连接失败');

    // 在 B 注入：包装 remoteTease 计数 + 监听原始 onmessage
    await winB.webContents.executeJavaScript(`
      window.__teaseReceived = 0;
      window.__rawMsg = [];
      const _orig = window.remoteTease;
      window.remoteTease = function(){ window.__teaseReceived++; return _orig(); };
      (function(){
        const ws = window.netWs;
      })();
    `);

    // 读取 A 的发送端状态
    const aState = await winA.webContents.executeJavaScript(`
      (function(){
        return JSON.stringify({
          hasNetWs: typeof netWs !== 'undefined' && !!netWs,
          readyState: (typeof netWs !== 'undefined' && netWs) ? netWs.readyState : -1,
          netRoom: (typeof netRoom !== 'undefined') ? netRoom : null,
          status: (typeof netStatus !== 'undefined') ? netStatus : null
        });
      })()
    `);
    log('A send-state', aState);

    log('A sending tease');
    await winA.webContents.executeJavaScript(`sendTease()`);
    let reacted = false;
    for (let i = 0; i < 20; i++) {
      const info = await winB.webContents.executeJavaScript(`
        (function(){
          return JSON.stringify({
            received: window.__teaseReceived,
            bubble: document.getElementById('speechBubble').textContent
          });
        })()
      `);
      const o = JSON.parse(info);
      if (o.received > 0) { reacted = true; log('B reacted at', i, info); break; }
      await sleep(150);
    }
    detail.B_reacted = reacted;
    const bFinal = await winB.webContents.executeJavaScript(`JSON.stringify({received: window.__teaseReceived, bubble: document.getElementById('speechBubble').textContent})`);
    detail.B_final = bFinal;
    const aTxt = await winA.webContents.executeJavaScript(`document.getElementById('speechBubble').textContent`);
    detail.A_noEcho = aTxt.indexOf('被隔空调戏') === -1;
    ok = reacted && detail.A_noEcho;
  } catch (e) {
    log('NET_TEST_ERROR', e && e.stack || e.message);
  }
  log('NET_TEST_RESULT', JSON.stringify(detail));
  log(ok ? 'NET_TEST_OK' : 'NET_TEST_FAIL');
  fs.writeFileSync(path.join(SRC, 'test-electron', 'net_result.txt'), (ok ? 'OK' : 'FAIL') + ' ' + JSON.stringify(detail));
  setTimeout(() => app.quit(), 300);
});

app.on('window-all-closed', () => app.quit());
app.on('render-process-gone', (e, webContents, details) => log('render-process-gone', details && details.reason));
