/**
 * 小骑士桌面宠物 · 联机互动中继服务器
 * 零依赖（仅使用 Node 内置 http / crypto），用于跨网络转发互动事件。
 *
 * 【零保存原则】本中继是纯实时转发器：
 *   - 不把任何聊天/提醒/心情内容写入磁盘，也不在内存里保留历史消息；
 *   - 仅维护「当前在线的 socket 连接」用于路由，连接断开即刻释放，不浪费服务器内存；
 *   - 服务器重启后所有房间/连接信息清零（无持久化）。
 *
 * 协议（客户端 <-> 服务器，JSON over WebSocket 文本帧）：
 *   客户端 -> 服务器: { type: 'join',  room: '房间码' }          加入某个房间
 *   客户端 -> 服务器: { type: 'tease', room: '房间码' }          向同房其他人发起「调戏」
 *   客户端 -> 服务器: { type: 'remind', room: '房间码', text }   向同房其他人发「提醒」
 *   客户端 -> 服务器: { type: 'mood',  room: '房间码', mood }    向同房其他人广播自己的心情（mood 为空=空闲）
 *   服务器 -> 客户端: { type: 'peer',  count: N }               房间内在线人数（含自己）
 *   服务器 -> 客户端: { type: 'tease' }                           收到他人调戏（仅转发给其他人，不回发本人）
 *   服务器 -> 客户端: { type: 'remind', text }                   收到他人提醒（仅转发给其他人，不回发本人）
 *   服务器 -> 客户端: { type: 'mood',  mood }                    收到他人心情（仅转发给其他人，不回发本人）
 *
 * 运行：
 *   node relay.js [端口]      或    PORT=8080 node relay.js
 * 默认端口 8080。
 */
'use strict';

const http = require('http');
const crypto = require('crypto');

const PORT = process.argv[2]
  ? parseInt(process.argv[2], 10)
  : (process.env.PORT ? parseInt(process.env.PORT, 10) : 8080);

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

/** room 码 -> Set<conn> */
const rooms = new Map();

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Knight Pet Relay Server is running.\n');
});

server.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'];
  if (!key) { socket.destroy(); return; }

  const accept = crypto.createHash('sha1').update(key + GUID).digest('base64');
  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
    'Upgrade: websocket\r\n' +
    'Connection: Upgrade\r\n' +
    'Sec-WebSocket-Accept: ' + accept + '\r\n\r\n'
  );
  socket.setNoDelay(true);

  const conn = {
    socket,
    buf: Buffer.alloc(0),
    room: null,
    fragOpcode: null,
    fragBuf: null,
    isAlive: true
  };
  socket.conn = conn;

  socket.on('data', (chunk) => {
    conn.buf = Buffer.concat([conn.buf, chunk]);
    try {
      let frame;
      // 尽量解析出所有完整帧
      // eslint-disable-next-line no-cond-assign
      while ((frame = parseFrame(conn)) !== null) {
        handleFrame(conn, frame);
      }
    } catch (e) {
      try { socket.destroy(); } catch (_) {}
    }
  });

  socket.on('close', () => leaveRoom(conn));
  socket.on('error', () => { try { socket.destroy(); } catch (_) {} leaveRoom(conn); });
});

/** 解析一个完整帧；数据不足返回 null；返回 { fin, opcode, payload } */
function parseFrame(conn) {
  const buf = conn.buf;
  if (buf.length < 2) return null;

  const b0 = buf[0];
  const b1 = buf[1];
  const fin = (b0 & 0x80) !== 0;
  const opcode = b0 & 0x0f;
  const masked = (b1 & 0x80) !== 0;
  let len = b1 & 0x7f;
  let offset = 2;

  if (len === 126) {
    if (buf.length < offset + 2) return null;
    len = buf.readUInt16BE(offset);
    offset += 2;
  } else if (len === 127) {
    if (buf.length < offset + 8) return null;
    const hi = buf.readUInt32BE(offset);
    const lo = buf.readUInt32BE(offset + 4);
    len = hi * 0x100000000 + lo;
    offset += 8;
  }

  let maskKey = null;
  if (masked) {
    if (buf.length < offset + 4) return null;
    maskKey = buf.slice(offset, offset + 4);
    offset += 4;
  }

  if (buf.length < offset + len) return null;

  let payload = buf.slice(offset, offset + len);
  if (masked && maskKey) {
    const out = Buffer.allocUnsafe(len);
    for (let i = 0; i < len; i++) out[i] = payload[i] ^ maskKey[i & 3];
    payload = out;
  }

  conn.buf = buf.slice(offset + len);
  return { fin, opcode, payload };
}

function handleFrame(conn, frame) {
  const { fin, opcode, payload } = frame;

  // 控制帧
  if (opcode === 0x8) { // close
    try { sendFrame(conn.socket, 0x8, payload); conn.socket.end(); } catch (_) {}
    leaveRoom(conn);
    return;
  }
  if (opcode === 0x9) { // ping -> pong
    try { sendFrame(conn.socket, 0xA, payload); } catch (_) {}
    return;
  }
  if (opcode === 0xA) { // pong
    conn.isAlive = true;
    return;
  }

  // 分片续传
  if (opcode === 0x0) {
    if (!conn.fragBuf) conn.fragBuf = Buffer.alloc(0);
    conn.fragBuf = Buffer.concat([conn.fragBuf, payload]);
    if (fin) {
      const full = conn.fragBuf;
      const op = conn.fragOpcode || 0x1;
      conn.fragBuf = null;
      conn.fragOpcode = null;
      onMessage(conn, op, full);
    }
    return;
  }

  // 文本/二进制（首帧，可能分片）
  if (!fin) {
    conn.fragOpcode = opcode;
    conn.fragBuf = Buffer.concat([conn.fragBuf || Buffer.alloc(0), payload]);
    return;
  }
  onMessage(conn, opcode, payload);
}

function onMessage(conn, opcode, payload) {
  if (opcode !== 0x1) return; // 仅处理文本 JSON
  let msg;
  try { msg = JSON.parse(payload.toString('utf8')); } catch (_) { return; }
  if (!msg || typeof msg !== 'object') return;

  if (msg.type === 'join') {
    joinRoom(conn, String(msg.room || '').slice(0, 64));
  } else if (msg.type === 'tease') {
    broadcast(conn, { type: 'tease' });
  } else if (msg.type === 'remind') {
    const text = String(msg.text || '').slice(0, 200);
    if (text) broadcast(conn, { type: 'remind', text });
  } else if (msg.type === 'peek') {
    // 偷窥请求：转发给同房其他人（不回发自己），对方收到后回应当前心情
    broadcast(conn, { type: 'peek' });
  } else if (msg.type === 'mood') {
    // 转发心情（mood 为空字符串=回到空闲），限长防滥用；不存储任何内容
    const mood = String(msg.mood || '').slice(0, 16);
    broadcast(conn, { type: 'mood', mood });
  }
}

function joinRoom(conn, room) {
  if (!room) return;
  if (conn.room && conn.room !== room) leaveRoom(conn);
  conn.room = room;
  if (!rooms.has(room)) rooms.set(room, new Set());
  rooms.get(room).add(conn);
  broadcastPeer(room);
}

function leaveRoom(conn) {
  const room = conn.room;
  if (!room) return;
  conn.room = null;
  if (rooms.has(room)) {
    const set = rooms.get(room);
    set.delete(conn);
    if (set.size === 0) rooms.delete(room);
    else broadcastPeer(room);
  }
}

function broadcastPeer(room) {
  const set = rooms.get(room);
  if (!set) return;
  const data = JSON.stringify({ type: 'peer', count: set.size });
  for (const c of set) sendFrame(c.socket, 0x1, data);
}

/** 向同房其他人广播（不回发发送者） */
function broadcast(fromConn, obj) {
  const room = fromConn.room;
  if (!room || !rooms.has(room)) return;
  const data = JSON.stringify(obj);
  for (const c of rooms.get(room)) {
    if (c === fromConn) continue;
    sendFrame(c.socket, 0x1, data);
  }
}

/** 服务器 -> 客户端：未掩码帧 */
function sendFrame(socket, opcode, data) {
  const payload = Buffer.isBuffer(data) ? data : Buffer.from(String(data), 'utf8');
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[1] = 127;
    header.writeUInt32BE(Math.floor(len / 0x100000000), 2);
    header.writeUInt32BE(len >>> 0, 6);
  }
  header[0] = 0x80 | opcode; // FIN + opcode
  try { socket.write(Buffer.concat([header, payload])); } catch (_) {}
}

// 心跳：30s 发一次 ping，未在下次前回 pong 的视为死亡
setInterval(() => {
  for (const set of rooms.values()) {
    for (const c of set) {
      if (!c.isAlive) {
        try { c.socket.destroy(); } catch (_) {}
        continue;
      }
      c.isAlive = false;
      sendFrame(c.socket, 0x9, Buffer.alloc(0)); // ping
    }
  }
}, 30000);

server.listen(PORT, () => {
  console.log(`[relay] 小骑士联机中继已启动: ws://0.0.0.0:${PORT}`);
});

server.on('error', (err) => {
  console.error('[relay] 启动失败:', err.message);
  process.exit(1);
});
