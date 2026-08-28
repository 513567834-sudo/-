const { app, BrowserWindow } = require('electron');
const path = require('path');

let win;
const SRC = 'C:\\Users\\Administrator\\WorkBuddy\\桌面宠物';

app.whenReady().then(() => {
  win = new BrowserWindow({
    width: 400,
    height: 700,
    show: false,
    frame: true,
    transparent: false,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false
    }
  });

  win.loadFile(path.join(SRC, 'index.html'));

  win.webContents.on('did-finish-load', async () => {
    let result;
    try {
      result = await win.webContents.executeJavaScript(`
        (function() {
          const out = {};
          const moodIds = ['moodRest','moodStudy','moodWork','moodHappy','moodDaze','moodOffwork'];
          const funcIds = ['funcPomodoro','funcTease','funcHideSeek','funcMemo','funcChar'];
          out.allMoodButtonsPresent = moodIds.every(id => !!document.getElementById(id));
          out.allFuncButtonsPresent = funcIds.every(id => !!document.getElementById(id));

          // 打开选择框后应进入 choice-mode，且包含网格/列表项
          showMenu();
          out.choiceModeOpen = document.body.classList.contains('choice-mode');
          out.gridItemsVisible = document.querySelectorAll('.choice-box .grid-item').length >= 5;
          out.listItemsVisible = document.querySelectorAll('.choice-box .list-item').length >= 2;

          // 点击工作心情 -> 应用动画 + 选择框关闭
          const workBtn = document.getElementById('moodWork');
          workBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
          out.knightSrc = document.getElementById('knightImg').src;
          out.moodApplied = out.knightSrc.indexOf('knight-work-anim.webp') !== -1;
          out.choiceModeClosed = !document.body.classList.contains('choice-mode');

          out.ok = out.allMoodButtonsPresent && out.allFuncButtonsPresent &&
                   out.choiceModeOpen && out.gridItemsVisible && out.listItemsVisible &&
                   out.moodApplied && out.choiceModeClosed;
          return out;
        })()
      `);
      console.log('SELFTEST_RESULT:', JSON.stringify(result, null, 2));
      if (!result.ok) {
        console.error('SELFTEST_ERROR: choice box check failed');
        app.exit(1);
        return;
      }
    } catch (e) {
      console.error('SELFTEST_ERROR:', e.message);
      app.exit(1);
      return;
    }
    setTimeout(() => app.quit(), 300);
  });
});

app.on('window-all-closed', () => app.quit());
