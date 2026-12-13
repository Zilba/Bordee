'use strict';
// WebSocket côté serveur (RFC 6455), réduit au nécessaire : texte seulement, petits messages, sans extension.

const { createHash } = require('node:crypto');

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX_MESSAGE = 2048;        // ce qu'un client peut envoyer
const MAX_BACKLOG = 1024 * 1024; // au-delà, le client ne suit plus : on coupe

function frame(opcode, payload) {
  const n = payload.length;
  const head = n < 126 ? Buffer.alloc(2) : n < 65536 ? Buffer.alloc(4) : Buffer.alloc(10);
  head[0] = 0x80 | opcode;
  if (n < 126) head[1] = n;
  else if (n < 65536) { head[1] = 126; head.writeUInt16BE(n, 2); } else { head[1] = 127; head.writeBigUInt64BE(BigInt(n), 2); }
  return Buffer.concat([head, payload]);
}

// Accepte la connexion et rend { send, close, onmessage, onclose }, ou null si la demande est invalide
function accept(req, socket, head) {
  const key = req.headers['sec-websocket-key'];
  if (req.method !== 'GET' || !/^websocket$/i.test(req.headers.upgrade || '') || req.headers['sec-websocket-version'] !== '13' || !/^[A-Za-z0-9+/]{22}==$/.test(key || '')) {
    socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
    return null;
  }
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${createHash('sha1').update(key + GUID).digest('base64')}\r\n\r\n`);
  socket.setNoDelay(true);
  socket.setTimeout(0);

  const ws = { onmessage() {}, onclose() {}, open: true };
  let buffer = Buffer.alloc(0);
  let parts = [];   // message reçu en plusieurs morceaux
  let size = 0;
  let alive = true;

  const finish = () => {
    if (!ws.open) return;
    ws.open = false;
    clearInterval(pulse);
    ws.onclose();
  };
  ws.close = (code = 1000, reason = '') => {
    if (!ws.open) return;
    const text = Buffer.from(reason);
    const payload = Buffer.alloc(2 + text.length);
    payload.writeUInt16BE(code, 0);
    text.copy(payload, 2);
    socket.end(frame(8, payload));
    setTimeout(() => socket.destroy(), 2000).unref();
    finish();
  };
  ws.send = (text) => {
    if (!ws.open) return;
    if (socket.writableLength > MAX_BACKLOG) { socket.destroy(); finish(); return; }
    socket.write(frame(1, Buffer.from(text)));
  };
  const pulse = setInterval(() => { // un client muet pendant un tour complet est parti
    if (!alive) { socket.destroy(); finish(); return; }
    alive = false;
    socket.write(frame(9, Buffer.alloc(0)));
  }, 15000);

  function read(data) {
    buffer = buffer.length ? Buffer.concat([buffer, data]) : data;
    while (ws.open && buffer.length >= 2) {
      const last = Boolean(buffer[0] & 0x80);
      const opcode = buffer[0] & 0x0f;
      let n = buffer[1] & 0x7f;
      let at = 2;
      // Un client doit masquer ses messages, et n'a droit à aucune extension
      if (buffer[0] & 0x70 || !(buffer[1] & 0x80)) { ws.close(1002); return; }
      if (n === 127) { ws.close(1009); return; }
      if (n === 126) {
        if (buffer.length < 4) return;
        n = buffer.readUInt16BE(2);
        at = 4;
      }
      if (n > MAX_MESSAGE || size + n > MAX_MESSAGE) { ws.close(1009); return; }
      if (opcode >= 8 && (!last || n > 125)) { ws.close(1002); return; }
      if (buffer.length < at + 4 + n) return;
      const mask = buffer.subarray(at, at + 4);
      const payload = Buffer.from(buffer.subarray(at + 4, at + 4 + n));
      for (let i = 0; i < n; i++) payload[i] ^= mask[i & 3];
      buffer = buffer.subarray(at + 4 + n);
      alive = true;

      if (opcode === 8) { ws.close(1000); return; }
      if (opcode === 9) { socket.write(frame(10, payload)); continue; }
      if (opcode === 10) continue;
      if (opcode > 2 || opcode === 2 || (opcode === 0) !== parts.length > 0) { ws.close(1003); return; }
      parts.push(payload);
      size += n;
      if (!last) { if (parts.length > 16) { ws.close(1009); return; } continue; }
      const text = Buffer.concat(parts).toString('utf8');
      parts = [];
      size = 0;
      ws.onmessage(text);
    }
  }
  socket.on('data', read);
  socket.on('close', finish);
  socket.on('end', () => socket.end());
  socket.on('error', () => { socket.destroy(); finish(); });
  if (head && head.length) setImmediate(() => read(head));
  return ws;
}

module.exports = { accept };
