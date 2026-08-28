// 自启动功能冒烟测试（不弹宠物窗口）：
// 1. getAutoLaunch() 返回布尔值且不抛错
// 2. setAutoLaunch(false) 不抛错（顺带确保默认关闭/清理残留）
// 注：沙箱会拦截 HKCU 注册表写入，注册表真实持久化请在打包 exe 里
// 用「功能台 → 桌面层级 → 开机自启」开关验证，或看任务管理器-启动应用。
// 运行：env -u ELECTRON_RUN_AS_NODE ./node_modules/.bin/electron test-autostart.js
const { app } = require('electron');
const { setAutoLaunch, getAutoLaunch } = require('./main.js');

app.whenReady().then(() => {
  let ok = true;
  try {
    const before = getAutoLaunch();
    setAutoLaunch(false);
    const after = getAutoLaunch();
    const isBool = (v) => typeof v === 'boolean';
    console.log(`getAutoLaunch before=${before} after=${after}`);
    ok = isBool(before) && isBool(after);
  } catch (e) {
    console.log('ERROR:', e.message);
    ok = false;
  }
  console.log(ok ? 'TEST PASS' : 'TEST FAIL');
  setTimeout(() => app.exit(ok ? 0 : 1), 300);
});
