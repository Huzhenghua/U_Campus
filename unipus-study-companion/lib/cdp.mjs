// Minimal Chrome DevTools Protocol client. Node >= 22 (built-in WebSocket). Zero npm deps.
// Adapted from 66Union/ucampus-auto (MIT License); see ../THIRD_PARTY_NOTICES.md.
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
        ws = new WebSocket(this.wsUrl);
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
