// 主进程 IPC 端到端测试：驱动真实 main.js 的 handler 并校验主进程副作用
const path = require('path');
const fs = require('fs');
const main = require('./main.js');
const { app } = require('electron');

app.commandLine.appendSwitch('no-sandbox');
app.disableHardwareAcceleration();

app.whenReady().then(async () => {
  main.createWindow();
  const win = main.getMainWindow();
  await new Promise(r => setTimeout(r, 600));

  const out = {};

  // 1. 置顶切换 → 主进程 isAlwaysOnTop 真实变化
  await win.webContents.executeJavaScript('pushLayerTop(false)');
  out.topAfterOff = win.isAlwaysOnTop();
  await win.webContents.executeJavaScript('pushLayerTop(true)');
  out.topAfterOn = win.isAlwaysOnTop();

  // 2. 穿透切换 → 渲染层镜像状态
  await win.webContents.executeJavaScript('pushLayerClick(true)');
  out.clickState = await win.webContents.executeJavaScript('layerClick');

  // 3. 便签导出 → 真实写入文件
  const exportRes = await win.webContents.executeJavaScript(
    '(async()=>{ const r = await ipcRenderer.invoke("memo-export", { text: "导出测试内容", dir: "" }); return r; })()'
  );
  out.exportPath = exportRes.path;
  out.exportFileExists = fs.existsSync(exportRes.path);
  out.exportContent = out.exportFileExists ? fs.readFileSync(exportRes.path, 'utf8') : null;

  // 4. 角色包加载 → 读取 petpack.json 并解析
  const dir = path.join(__dirname, 'charpacks', 'demo-knight');
  const charRes = await win.webContents.executeJavaScript(
    `(async()=>{ const r = await ipcRenderer.invoke("char-load", ${JSON.stringify(dir)}); return r; })()`
  );
  out.charName = charRes.pack && charRes.pack.name;
  out.charIdleFrames = charRes.pack && charRes.pack.idle && charRes.pack.idle.frames && charRes.pack.idle.frames.length;
  out.charError = charRes.error || null;

  // 5. 笔记文件夹 → 返回可用目录
  const folderRes = await win.webContents.executeJavaScript(
    '(async()=>{ const r = await ipcRenderer.invoke("memo-open-folder", ""); return r; })()'
  );
  out.notesDir = folderRes.dir;
  out.notesDirExists = fs.existsSync(folderRes.dir);

  console.log('MAIN_IPC_RESULT=' + JSON.stringify(out, null, 2));
  app.quit();
});
