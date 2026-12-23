import { createHash } from 'node:crypto';

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export class CompanionError extends Error {
  constructor(code, message, hint = '', extra = {}) {
    super(message);
    this.name = 'CompanionError';
    this.code = code;
    this.hint = hint;
    this.extra = extra;
  }
}

export function normalizeError(error) {
  if (error instanceof CompanionError) {
    return { code: error.code, message: error.message, hint: error.hint || '' };
  }
  if (error && typeof error === 'object' && typeof error.code === 'string' && error.code.startsWith('E_')) {
    return { code: error.code, message: String(error.message || error.code), hint: String(error.hint || '') };
  }
  return { code: 'E_UNEXPECTED', message: String(error?.message || error || 'Unexpected error'), hint: '' };
}

export function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function numberOr(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function shortHash(value) {
  return createHash('sha1').update(String(value)).digest('hex').slice(0, 10);
}

export function sendJson(res, status, data) {
  if (res.writableEnded) return;
  const body = JSON.stringify(data);
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.setHeader('x-content-type-options', 'nosniff');
  res.end(body);
}

export function readJsonBody(req, maxBytes = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new CompanionError('E_BODY_TOO_LARGE', '请求内容过大。'));
        try { req.destroy(); } catch {}
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        resolve(isRecord(parsed) ? parsed : {});
      } catch {
        reject(new CompanionError('E_BAD_JSON', '请求内容不是有效的 JSON。'));
      }
    });
    req.on('error', (error) => reject(error));
  });
}
