// Minimal Chrome DevTools Protocol client. Zero npm deps.
// Adapted from 66Union/ucampus-auto (MIT License); see ../THIRD_PARTY_NOTICES.md.
import net from 'node:net';
import tls from 'node:tls';
import crypto from 'node:crypto';

// Electron 31 / Node 20 没有全局 WebSocket，因此内置一个最小 RFC6455 客户端。
// 只实现 CDP 需要的子集：文本帧发送、文本/二进制帧接收、分片重组、ping/pong、close。
class NodeWebSocket {
  constructor(url) {
    this.url = url;
    this.readyState = 0; // 0 connecting, 1 open, 2 closing, 3 closed
    this.handshakeDone = false;
    this.buffer = Buffer.alloc(0);
    this.fragments = [];
    this.fragmentText = false;
    this.socket = null;
    this.listeners = Object.create(null);
    // 延后一个 tick 建连，确保调用方先把事件监听挂上。
    setImmediate(() => this._connect());
  }

  addEventListener(type, fn) {
    (this.listeners[type] || (this.listeners[type] = new Set())).add(fn);
  }

  _emit(type, payload) {
    const set = this.listeners[type];
    if (!set) return;
    for (const fn of set) {
      try { fn(payload); } catch {}
    }
  }

  _connect() {
    const parsed = new URL(this.url);
    const secure = parsed.protocol === 'wss:';
    const port = parsed.port ? Number(parsed.port) : (secure ? 443 : 80);
    const path = (parsed.pathname || '/') + (parsed.search || '');
    const key = crypto.randomBytes(16).toString('base64');
    const socket = secure
      ? tls.connect({ host: parsed.hostname, port, servername: parsed.hostname })
      : net.connect({ host: parsed.hostname, port });
    this.socket = socket;
    socket.setNoDelay(true);
    socket.once(secure ? 'secureConnect' : 'connect', () => {
      socket.write(
        `GET ${path} HTTP/1.1\r\n` +
        `Host: ${parsed.hostname}:${port}\r\n` +
        'Upgrade: websocket\r\n' +
        'Connection: Upgrade\r\n' +
        `Sec-WebSocket-Key: ${key}\r\n` +
        'Sec-WebSocket-Version: 13\r\n' +
        '\r\n',
      );
    });
    socket.on('data', (chunk) => this._onData(chunk));
    socket.on('error', (error) => {
      this.readyState = 3;
      this._emit('error', { message: error?.message || String(error) });
      this._emit('close', {});
    });
    socket.on('close', () => {
      this.readyState = 3;
      this._emit('close', {});
    });
  }

  _onData(chunk) {
    if (!this.handshakeDone) {
      this.buffer = Buffer.concat([this.buffer, chunk]);
      const end = this.buffer.indexOf('\r\n\r\n');
      if (end === -1) return;
      const head = this.buffer.subarray(0, end).toString('latin1');
      this.buffer = this.buffer.subarray(end + 4);
      if (!/^HTTP\/1\.1 101/i.test(head)) {
        this.readyState = 3;
        this._emit('error', { message: 'websocket handshake rejected: ' + head.split('\r\n')[0] });
        this._emit('close', {});
        try { this.socket.destroy(); } catch {}
        return;
      }
      this.handshakeDone = true;
      this.readyState = 1;
      this._emit('open', {});
      if (!this.buffer.length) return;
    } else {
      this.buffer = Buffer.concat([this.buffer, chunk]);
    }
    this._parseFrames();
  }

  _parseFrames() {
    for (;;) {
      if (this.buffer.length < 2) return;
      const first = this.buffer[0];
      const second = this.buffer[1];
      const fin = (first & 0x80) !== 0;
      const opcode = first & 0x0f;
      const masked = (second & 0x80) !== 0;
      let length = second & 0x7f;
      let offset = 2;
      if (length === 126) {
        if (this.buffer.length < offset + 2) return;
        length = this.buffer.readUInt16BE(offset);
        offset += 2;
      } else if (length === 127) {
        if (this.buffer.length < offset + 8) return;
        length = Number(this.buffer.readBigUInt64BE(offset));
        offset += 8;
      }
      let mask = null;
      if (masked) {
        if (this.buffer.length < offset + 4) return;
        mask = this.buffer.subarray(offset, offset + 4);
        offset += 4;
      }
      if (this.buffer.length < offset + length) return;
      let payload = this.buffer.subarray(offset, offset + length);
      if (mask) {
        const unmasked = Buffer.allocUnsafe(length);
        for (let i = 0; i < length; i += 1) unmasked[i] = payload[i] ^ mask[i % 4];
        payload = unmasked;
      }
      this.buffer = this.buffer.subarray(offset + length);
      this._handleFrame(fin, opcode, payload);
      if (this.readyState === 3) return;
    }
  }

  _handleFrame(fin, opcode, payload) {
    if (opcode === 0x9) { // ping
      this._sendFrame(0xa, payload);
      return;
    }
    if (opcode === 0xa) return; // pong
    if (opcode === 0x8) { // close
      this.readyState = 3;
      try { this._sendFrame(0x8, Buffer.alloc(0)); } catch {}
      try { this.socket.end(); } catch {}
      this._emit('close', {});
      return;
    }
    if (opcode === 0x1 || opcode === 0x2) {
      this.fragmentText = opcode === 0x1;
      if (fin) {
        this._deliver(payload, this.fragmentText);
        return;
      }
      this.fragments = [payload];
      return;
    }
    if (opcode === 0x0) {
      this.fragments.push(payload);
      if (!fin) return;
      const merged = Buffer.concat(this.fragments);
      this.fragments = [];
      this._deliver(merged, this.fragmentText);
    }
  }

  _deliver(payload, asText) {
    this._emit('message', { data: asText ? payload.toString('utf8') : payload });
  }

  _sendFrame(opcode, payload) {
    if (this.readyState !== 1) throw new Error('websocket not open');
    const body = Buffer.isBuffer(payload) ? payload : Buffer.from(String(payload), 'utf8');
    const mask = crypto.randomBytes(4);
    const header = Buffer.allocUnsafe(body.length < 126 ? 2 : body.length < 65536 ? 4 : 10);
    header[0] = 0x80 | opcode;
    if (body.length < 126) {
      header[1] = 0x80 | body.length;
    } else if (body.length < 65536) {
      header[1] = 0x80 | 126;
      header.writeUInt16BE(body.length, 2);
    } else {
      header[1] = 0x80 | 127;
      header.writeBigUInt64BE(BigInt(body.length), 2);
    }
    const masked = Buffer.allocUnsafe(body.length);
    for (let i = 0; i < body.length; i += 1) masked[i] = body[i] ^ mask[i % 4];
    this.socket.write(Buffer.concat([header, mask, masked]));
  }

  send(data) {
    this._sendFrame(0x1, data);
  }

  close() {
    if (this.readyState === 3) return;
    this.readyState = 2;
    try { this._sendFrame(0x8, Buffer.alloc(0)); } catch {}
    try { this.socket.end(); } catch {}
    this.readyState = 3;
  }
}

const WebSocketImpl = typeof globalThis.WebSocket === 'function' ? globalThis.WebSocket : NodeWebSocket;

export class CDP {
  constructor(wsUrl, label = 'cdp') {
    this.wsUrl = wsUrl;
    this.label = label;
    this.ws = null;
    this.nextId = 1;
    this.pending = new Map();
    this.closed = false;
    this.listeners = new Set();
  }

  onEvent(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  connect(timeoutMs = 8000) {
    return new Promise((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        try { this.ws?.close(); } catch {}
        reject(new Error(this.label + ': websocket connect timeout'));
      }, timeoutMs);
      let ws;
      try {
        ws = new WebSocketImpl(this.wsUrl);
      } catch (e) {
        clearTimeout(timer);
        reject(new Error(this.label + ': WebSocket ctor failed: ' + e.message));
        return;
      }
      this.ws = ws;
      ws.addEventListener('open', () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(this);
      });
      ws.addEventListener('error', (ev) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(new Error(this.label + ': websocket error ' + (ev?.message || '')));
      });
      ws.addEventListener('close', () => {
        this.closed = true;
        for (const { reject: rej, timer: t } of this.pending.values()) {
          clearTimeout(t);
          rej(new Error(this.label + ': CDP connection closed'));
        }
        this.pending.clear();
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(new Error(this.label + ': websocket closed before open (is --remote-allow-origins set?)'));
        }
      });
      ws.addEventListener('message', async (ev) => {
        let text = ev.data;
        if (typeof text !== 'string') {
          if (text instanceof ArrayBuffer) text = Buffer.from(text).toString('utf8');
          else if (ArrayBuffer.isView(text)) text = Buffer.from(text.buffer, text.byteOffset, text.byteLength).toString('utf8');
          else if (text && typeof text.text === 'function') text = await text.text();
          else text = String(text);
        }
        let msg;
        try { msg = JSON.parse(text); } catch { return; }
        if (msg.id === undefined) {
          for (const fn of this.listeners) { try { fn(msg); } catch {} }
          return;
        }
        const p = this.pending.get(msg.id);
        if (!p) return;
        this.pending.delete(msg.id);
        clearTimeout(p.timer);
        if (msg.error) p.reject(new Error(this.label + ': ' + msg.error.message + (msg.error.data ? (' / ' + msg.error.data) : '')));
        else p.resolve(msg.result);
      });
    });
  }

  send(method, params = {}, timeoutMs = 30000) {
    if (!this.ws || this.closed) return Promise.reject(new Error(this.label + ': not connected'));
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(this.label + ': timeout ' + method + ' (' + timeoutMs + 'ms)'));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      try {
        this.ws.send(JSON.stringify({ id, method, params }));
      } catch (e) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(new Error(this.label + ': send failed: ' + e.message));
      }
    });
  }

  close() {
    this.closed = true;
    try { this.ws?.close(); } catch {}
    for (const { reject, timer } of this.pending.values()) {
      clearTimeout(timer);
      reject(new Error(this.label + ': closed by client'));
    }
    this.pending.clear();
  }
}

export async function connectCDP(wsUrl, label, timeoutMs = 8000) {
  const c = new CDP(wsUrl, label);
  await c.connect(timeoutMs);
  return c;
}

function exceptionText(details) {
  const ex = details.exception;
  if (ex && (ex.description || ex.value !== undefined)) return String(ex.description || ex.value);
  return details.text || 'unknown evaluation exception';
}

export async function evaluate(cdp, expression, { awaitPromise = true, timeoutMs = 30000, returnByValue = true, userGesture = false } = {}) {
  const r = await cdp.send('Runtime.evaluate', {
    expression,
    awaitPromise,
    returnByValue,
    userGesture,
    replMode: false,
  }, timeoutMs + 3000);
  if (r.exceptionDetails) {
    const err = new Error(exceptionText(r.exceptionDetails));
    err.remote = true;
    throw err;
  }
  if (!r.result) return undefined;
  if (r.result.type === 'undefined') return undefined;
  if (Object.prototype.hasOwnProperty.call(r.result, 'value')) return r.result.value;
  if (r.result.unserializableValue !== undefined) return r.result.unserializableValue;
  return undefined;
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
