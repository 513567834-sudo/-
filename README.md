# 小骑士桌面宠物 (Knight Pet)

空洞骑士风格桌面宠物，Electron 无边框透明置顶窗口。

## 功能

- 互动：轻点对话、拖拽（附挣扎动画）、捉迷藏模式（Esc 退出）
- 番茄钟：专注计时 + 提醒气泡
- 心情系统：休息/学习/工作/开心/发呆/玩电脑/摸鱼/下班（透明 WebP 动画）
- 桌面层级：置顶 / 鼠标穿透 / 隐藏，托盘菜单 + 全局快捷键（Ctrl+Shift+K 显隐 / Ctrl+Shift+X 穿透）
- 开机自启动（注册表，功能台或托盘开关）
- 角色包：`charpacks/<包名>/petpack.json` 定义素材映射，可整体替换形象与心情动画
- 联机互动：多人房间（提醒/调戏/偷窥心情），走腾讯云中继，中继零存储
- 日志：月历视图 + 年度总结（本地 localStorage）

## 开发

```bash
npm install
npm start          # 开发运行（Electron）
```

核心文件：

| 文件 | 说明 |
|------|------|
| `main.js` | 主进程：窗口/托盘/快捷键/自启动/IPC |
| `app.js` | 渲染逻辑（index.html 与 pet.html 共用） |
| `index.html` / `pet.html` | Electron 入口 / 浏览器预览页 |
| `style.css` | 样式（深色功能台风格） |
| `assets/` | 默认小骑士素材（静态 PNG + 透明动画 WebP） |
| `charpacks/` | 角色包（含《宠物角色包标准.md》） |
| `relay/relay.js` | 联机中继服务器（零依赖 Node WebSocket） |
| `build_exe.py` | 打包脚本 → `release/knight-pet/` |

## 打包

```bash
python build_exe.py
# 产物：release/knight-pet/knight-pet.exe + release/knight-pet.zip
```

## 素材生成管线

新形象/动作素材走 ImageGen → 抠透明 → 绿幕 → VideoGen → 透明动画 WebP 流程，
参考规范见 `charpacks/宠物角色包标准.md`。素材统一 600×600。

## Git 协作

```bash
git pull            # 开工前同步
git add -A && git commit -m "描述"
git push            # 推送到 origin/main
```

> 注意：`node_modules/`、`release/`、生成中间产物均已 gitignore，clone 后需 `npm install`。
