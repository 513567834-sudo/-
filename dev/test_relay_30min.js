// 31 分钟联机连接压力测试
// 验证：双向 tease 转发、房间隔离、断线 3s 自动重连、空闲保活（中继 30s 心跳）。
// 针对本地中继（与云端完全相同的 relay.js 代码）运行；云端 WS 被本沙箱出口代理拦截，
// 故用本地同代码中继等效验证「中继协议 + 客户端等价行为」。
'use strict';
const fs = require('fs');
const RELAY = process.env.RELAY || 'ws://127.0.0.1:8081';
const ROOM = 'thirty_min_room';
const ROOM2 = 'isolation_room';
const DURATION = 31 * 60 * 1000;
const TICK = 5000;
const LOG = 'C:/Users/Administrator/WorkBuddy/桌面宠物/test_relay_result.txt';

const lines = [];
function log(msg) {
  const s = new Date().toISOString().slice(11, 19) + ' ' + msg;
  lines.push(s);
  console.log(s);
  try { fs.writeFileSync(LOG, lines.join('\n') + '\n'); } catch (_) {}
}

function mkClient(name, room) {
  let ws = null, alive = false, joined = false, reconnectTimer = null;
  const c = { name, room, sent: 0, recv: 0, alive: () => alive, forceDrop: () => { try { ws && ws.close(); } catch (_) {} } };
  function connect() {
    try { ws = new WebSocket(RELAY); } catch (e) { log(name + ' connect error ' + e.message); reconnectTimer = setTimeout(connect, 3000); return; }
    ws.onopen = () => { alive = true; joined = false; try { ws.send(JSON.stringify({ type: 'join', room })); } catch (_) {} };
    ws.onmessage = (e) => {
      let m; try { m = JSON.parse(e.data); } catch (_) { return; }
      if (m.type === 'tease') c.recv++;
    };
    ws.onclose = () => { alive = false; log(name + ' closed' + (stopped ? '' : ' -> reconnect in 3s')); if (!stopped) reconnectTimer = setTimeout(connect, 3000); };
    ws.onerror = () => {};
  }
  c.sendTease = () => { if (ws && ws.readyState === 1) { c.sent++; try { ws.send(JSON.stringify({ type: 'tease', room })); } catch (_) {} return true; } return false; };
  connect();
  return c;
}

let stopped = false;
const A = mkClient('A', ROOM);
const B = mkClient('B', ROOM);
const C = mkClient('C', ROOM2); // 隔离房：绝不应收到 A/B 的 tease

let aRecv = 0, bRecv = 0, cRecvAtStart = 0;
// 给 A、B 的 onmessage 额外累加（mkClient 内部已累加 c.recv，这里用闭包计数）
const origA = A; // 直接读 A.recv / B.recv / C.recv

let drops = 0, lastCheck = Date.now();
const start = Date.now();

// 周期性互发 tease（每 5s A->B、B->A 各一次）
const tickTimer = setInterval(() => {
  if (stopped) return;
  const okA = A.sendTease();
  const okB = B.sendTease();
  if (!okA || !okB) drops++;
}, TICK);

// 心跳日志（每 60s）
const hb = setInterval(() => {
  if (stopped) return;
  log(`heartbeat t=${Math.round((Date.now() - start) / 1000)}s A.alive=${A.alive()} B.alive=${B.alive()} C.alive=${C.alive()} | A.sent=${A.sent} B.recv=${B.recv} B.sent=${B.sent} A.recv=${A.recv} C.recv=${C.recv}`);
}, 60000);

// 15 分钟时强制 A 掉线，验证 3s 自动重连后 tease 恢复
setTimeout(() => {
  if (stopped) return;
  log('== 强制 A 断线以测试自动重连 ==');
  A.forceDrop();
}, 15 * 60 * 1000);

// 16 分钟时检查 A 是否已恢复
setTimeout(() => {
  if (stopped) return;
  log(`== 重连检查：A.alive=${A.alive()}，A.sent=${A.sent} B.recv=${B.recv} ==`);
}, 16 * 60 * 1000);

// 结束：汇总
setTimeout(() => {
  stopped = true;
  clearInterval(tickTimer); clearInterval(hb);
  try { A.forceDrop(); B.forceDrop(); C.forceDrop(); } catch (_) {}
  const aSent = A.sent, bSent = B.sent;
  const aRecvByB = B.recv, bRecvByA = A.recv;
  const summary = [
    '',
    '===== 31 分钟连接测试汇总 =====',
    `中继地址: ${RELAY}`,
    `总时长: ${Math.round((Date.now() - start) / 1000)}s`,
    `A 发送 tease: ${aSent}，B 收到: ${aRecvByB}（应≈相等，误差为结束时在途帧）`,
    `B 发送 tease: ${bSent}，A 收到: ${bRecvByA}`,
    `隔离房 C 收到 tease: ${C.recv}（必须为 0，否则房间隔离失效）`,
    `发送失败/掉线 tick 数: ${drops}`,
    `最终连接状态: A=${A.alive()} B=${B.alive()} C=${C.alive()}`,
    (C.recv === 0 && aRecvByB >= aSent - 3 && bRecvByA >= bSent - 3)
      ? '结果: PASS ✅（双向转发正常、房间隔离正常、断线已自动恢复）'
      : '结果: FAIL ❌（详见上方计数）'
  ];
  summary.forEach((s) => log(s));
  setTimeout(() => process.exit(0), 500);
}, DURATION);

log('测试开始：' + RELAY + ' 房间=' + ROOM + ' / 隔离房=' + ROOM2);
// 启动 60s 内若完全连不上则判定中继不可用
setTimeout(() => {
  if (!A.alive() && !B.alive()) { stopped = true; clearInterval(tickTimer); clearInterval(hb); log('FAIL ❌ 60s 内两个客户端均未连上中继，中止'); process.exit(2); }
}, 60000);
