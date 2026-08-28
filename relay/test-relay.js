'use strict';
// 中继协议自测：两个客户端加入同房间，A 发起 tease，验证 B 收到、peer 计数正确。
const URL = 'ws://localhost:8080';
const ROOM = 'testroom';
const results = { peerA: 0, peerB: 0, gotTeaseOnB: false };

const a = new WebSocket(URL);
a.onopen = () => a.send(JSON.stringify({ type: 'join', room: ROOM }));
a.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.type === 'peer') results.peerA = m.count;
};

const b = new WebSocket(URL);
b.onopen = () => b.send(JSON.stringify({ type: 'join', room: ROOM }));
b.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.type === 'peer') results.peerB = m.count;
  if (m.type === 'tease') results.gotTeaseOnB = true;
};
a.onerror = (e) => console.error('A error', e.message || e);
b.onerror = (e) => console.error('B error', e.message || e);

setTimeout(() => {
  a.send(JSON.stringify({ type: 'tease', room: ROOM }));
}, 600);

setTimeout(() => {
  console.log('results:', JSON.stringify(results));
  const ok = results.gotTeaseOnB && results.peerA >= 2 && results.peerB >= 2;
  console.log(ok ? 'RELAY_TEST_OK' : 'RELAY_TEST_FAIL');
  try { a.close(); b.close(); } catch (_) {}
  process.exit(ok ? 0 : 1);
}, 1600);
