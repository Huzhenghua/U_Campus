// Update checking, download, and self-install helpers.
// Checks the GitHub latest release, compares it with the local package version, downloads the
// release zip (API asset endpoint first, then the public browser URL), verifies and extracts it,
// and can replace the installed plugin files in place so the host can hot-reload them.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import https from 'node:https';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const REPO_SLUG = 'Huzhenghua/U_Campus';
export const RELEASES_API = `https://api.github.com/repos/${REPO_SLUG}/releases/latest`;
export const RELEASES_PAGE = `https://github.com/${REPO_SLUG}/releases/latest`;
export const UPDATE_CHECK_TTL_MS = 6 * 60 * 60 * 1000;
// 检查失败（网络受限、GitHub 速率限制等）后使用短间隔重试，避免失败结果被缓存 6 小时。
export const UPDATE_RETRY_MS = 10 * 60 * 1000;
export const PACKAGE_NAME = '@local/unipus-study-companion';

export function readCurrentVersion() {
  try {
    const pkgPath = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'package.json');
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    return String(pkg.version || '0.0.0');
  } catch {
    return '0.0.0';
  }
}

export function compareVersions(a, b) {
  const parse = (value) => String(value || '')
    .trim()
    .replace(/^v/i, '')
    .split('-')[0]
    .split('.')
    .map((part) => parseInt(part, 10) || 0);
  const left = parse(a);
  const right = parse(b);
  const length = Math.max(left.length, right.length);
  for (let i = 0; i < length; i++) {
    const x = left[i] || 0;
    const y = right[i] || 0;
    if (x !== y) return x > y ? 1 : -1;
  }
  return 0;
}

export function parseRelease(json, current = '') {
  const tag = String(json?.tag_name || json?.name || '').trim();
  const latest = (tag || String(json?.version || '')).replace(/^v/i, '');
  const assets = Array.isArray(json?.assets) ? json.assets : [];
  const zip = assets.find((asset) => /\.zip$/i.test(String(asset?.name || ''))) || null;
  const zipName = String(zip?.name || (latest ? `unipus-study-companion-${latest}.zip` : ''));
  return {
    current: String(current || ''),
    latest,
    tag: tag || (latest ? 'v' + latest : ''),
    url: String(json?.html_url || RELEASES_PAGE),
    downloadUrl: String(zip?.browser_download_url || (latest ? `https://github.com/${REPO_SLUG}/releases/download/v${latest}/${zipName}` : RELEASES_PAGE)),
    // The API asset endpoint (Accept: application/octet-stream) is often reachable when the
    // browser download URL on github.com is not: try it first when downloading the zip.
    assetApiUrl: String(zip?.url || ''),
    assetSize: Number(zip?.size) || 0,
    assetDigest: String(zip?.digest || ''),
    zipName,
    notes: String(json?.body || '').slice(0, 4000),
    publishedAt: json?.published_at || null,
  };
}

function timeoutSignal(ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  if (timer.unref) timer.unref();
  return { signal: controller.signal, clear: () => clearTimeout(timer) };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Node 的 fetch 在系统代理 / 加速器使用自签证书的环境下会报
// UNABLE_TO_VERIFY_LEAF_SIGNATURE / SELF_SIGNED_CERT_IN_CHAIN，而浏览器却能正常访问 GitHub。
// 这里只在遇到证书类错误时回退到原生 https 请求（rejectUnauthorized:false），
// 且仅用于访问更新源；下载到的 zip 之后还要经过大小、ZIP 结构和版本号校验。
function isCertificateError(error) {
  const code = String(error?.cause?.code || error?.code || '');
  const message = String(error?.cause?.message || error?.message || '');
  return /UNABLE_TO_VERIFY_LEAF_SIGNATURE|SELF_SIGNED_CERT_IN_CHAIN|DEPTH_ZERO_SELF_SIGNED_CERT|CERT_HAS_EXPIRED|ERR_TLS_CERT_ALTNAME_INVALID|UNABLE_TO_GET_ISSUER_CERT|ERR_TLS/i.test(code + ' ' + message);
}

function insecureGet(urlString, { headers = {}, timeoutMs = 8000, redirects = 5 } = {}) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const done = (value) => { if (!settled) { settled = true; resolve(value); } };
    const fail = (error) => { if (!settled) { settled = true; reject(error); } };
    const go = (target, left) => {
      let parsed;
      try { parsed = new URL(target); } catch (error) { fail(error); return; }
      const lib = parsed.protocol === 'http:' ? http : https;
      const req = lib.request(parsed, { method: 'GET', headers, rejectUnauthorized: false, timeout: timeoutMs }, (res) => {
        const status = res.statusCode || 0;
        const location = res.headers.location;
        if (status >= 300 && status < 400 && location && left > 0) {
          res.resume();
          try { go(new URL(location, parsed).toString(), left - 1); } catch (error) { fail(error); }
          return;
        }
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => done({ ok: status >= 200 && status < 300, status, url: parsed.toString(), buffer: Buffer.concat(chunks) }));
        res.on('error', fail);
      });
      req.on('timeout', () => req.destroy(new Error('timeout')));
      req.on('error', fail);
      req.end();
    };
    go(urlString, redirects);
  });
}

export async function fetchUrlBuffer(urlString, { headers = {}, timeoutMs = 8000 } = {}) {
  const { signal, clear } = timeoutSignal(timeoutMs);
  try {
    const response = await fetch(urlString, { headers, signal, redirect: 'follow' });
    const buffer = Buffer.from(await response.arrayBuffer());
    return { ok: response.ok, status: response.status, url: String(response.url || urlString), buffer };
  } catch (error) {
    if (!isCertificateError(error)) throw error;
    return await insecureGet(urlString, { headers, timeoutMs });
  } finally {
    clear();
  }
}

export async function fetchLatestRelease({
  current = '',
  apiUrl = process.env.DSH_UNIPUS_UPDATE_URL || RELEASES_API,
  timeoutMs = 8000,
  attempts = 2,
  allowPageFallback = true,
} = {}) {
  let firstError = null;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      const res = await fetchUrlBuffer(apiUrl, {
        headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'unipus-study-companion' },
        timeoutMs,
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      let json;
      try { json = JSON.parse(res.buffer.toString('utf8')); } catch { throw new Error('invalid release JSON'); }
      const release = parseRelease(json, current);
      if (!release.latest) throw new Error('missing release version');
      return release;
    } catch (error) {
      firstError = error;
      if (attempt + 1 < attempts) await sleep(1200);
    }
  }
  // Fallback: follow github.com/releases/latest (302 -> /releases/tag/vX.Y.Z) and read the tag
  // from the final URL. Only used for the default GitHub endpoint (never for a custom mock URL).
  if (allowPageFallback && apiUrl === RELEASES_API) {
    try {
      return await fetchLatestReleaseViaPage({ current, timeoutMs: Math.max(timeoutMs, 12000) });
    } catch {
      // fall through and report the original API error
    }
  }
  throw firstError || new Error('update check failed');
}

export async function fetchLatestReleaseViaPage({ current = '', timeoutMs = 12000 } = {}) {
  const res = await fetchUrlBuffer(RELEASES_PAGE, {
    headers: { Accept: 'text/html', 'User-Agent': 'unipus-study-companion' },
    timeoutMs,
  });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const finalUrl = String(res.url || '');
  const match = /\/releases\/tag\/(v?\d[\w.-]*)/.exec(finalUrl);
  if (!match) throw new Error('release tag not found in page url');
  const latest = match[1].replace(/^v/i, '');
  const tag = 'v' + latest;
  const zipName = `unipus-study-companion-${latest}.zip`;
  return {
    current: String(current || ''),
    latest,
    tag,
    url: `https://github.com/${REPO_SLUG}/releases/tag/${tag}`,
    downloadUrl: `https://github.com/${REPO_SLUG}/releases/download/${tag}/${zipName}`,
    assetApiUrl: '',
    assetSize: 0,
    assetDigest: '',
    zipName,
    notes: '',
    publishedAt: null,
  };
}

// ---------------------------------------------------------------------------
// ZIP reading (stored / deflate entries, central directory based). No external dependency.
// ---------------------------------------------------------------------------

function findEocd(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 22) return -1;
  const lowest = Math.max(0, buffer.length - 22 - 0xffff);
  for (let i = buffer.length - 22; i >= lowest; i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) return i;
  }
  return -1;
}

export function readZipEntries(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 22) throw new Error('not a zip file');
  const eocd = findEocd(buffer);
  if (eocd < 0) throw new Error('zip end-of-directory not found');
  const count = buffer.readUInt16LE(eocd + 10);
  const cdOffset = buffer.readUInt32LE(eocd + 16);
  const entries = [];
  let ptr = cdOffset;
  for (let i = 0; i < count; i++) {
    if (ptr + 46 > buffer.length || buffer.readUInt32LE(ptr) !== 0x02014b50) {
      throw new Error('bad zip central directory');
    }
    const method = buffer.readUInt16LE(ptr + 10);
    const crc = buffer.readUInt32LE(ptr + 16);
    const compSize = buffer.readUInt32LE(ptr + 20);
    const size = buffer.readUInt32LE(ptr + 24);
    const nameLen = buffer.readUInt16LE(ptr + 28);
    const extraLen = buffer.readUInt16LE(ptr + 30);
    const commentLen = buffer.readUInt16LE(ptr + 32);
    const localOffset = buffer.readUInt32LE(ptr + 42);
    const rawName = buffer.subarray(ptr + 46, ptr + 46 + nameLen).toString('utf8');
    entries.push({ name: rawName.replace(/\\/g, '/'), method, crc, compSize, size, localOffset });
    ptr += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

export function extractZip(zipPath, destDir) {
  const buffer = fs.readFileSync(zipPath);
  const entries = readZipEntries(buffer);
  const dest = path.resolve(destDir);
  let files = 0;
  for (const entry of entries) {
    const name = String(entry.name || '');
    if (!name) continue;
    if (name.startsWith('/') || /^[A-Za-z]:/.test(name)) throw new Error('unsafe zip entry: ' + name);
    const parts = name.split('/').filter((part) => part && part !== '.');
    if (parts.some((part) => part === '..')) throw new Error('unsafe zip entry: ' + name);
    if (!parts.length) continue;
    const target = path.join(dest, ...parts);
    if (!target.startsWith(dest + path.sep) && target !== dest) throw new Error('unsafe zip entry: ' + name);
    if (name.endsWith('/')) {
      fs.mkdirSync(target, { recursive: true });
      continue;
    }
    if (buffer.readUInt32LE(entry.localOffset) !== 0x04034b50) throw new Error('bad zip local header');
    const localNameLen = buffer.readUInt16LE(entry.localOffset + 26);
    const localExtraLen = buffer.readUInt16LE(entry.localOffset + 28);
    const dataStart = entry.localOffset + 30 + localNameLen + localExtraLen;
    const data = buffer.subarray(dataStart, dataStart + entry.compSize);
    let out;
    if (entry.method === 0) out = data;
    else if (entry.method === 8) out = zlib.inflateRawSync(data);
    else throw new Error('unsupported zip method: ' + entry.method);
    if (out.length !== entry.size) throw new Error('zip size mismatch: ' + name);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, out);
    files += 1;
  }
  return { files, entries: entries.length };
}

export function findPackageRoot(destDir) {
  const roots = [destDir];
  try {
    for (const entry of fs.readdirSync(destDir, { withFileTypes: true })) {
      if (entry.isDirectory()) roots.push(path.join(destDir, entry.name));
    }
  } catch {
    return null;
  }
  for (const root of roots) {
    try {
      const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
      if (pkg && pkg.name === PACKAGE_NAME) return root;
    } catch {
      // not a package root
    }
  }
  return null;
}

export function copyDirectory(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  let copied = 0;
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const from = path.join(src, entry.name);
    const to = path.join(dest, entry.name);
    if (entry.isDirectory()) copied += copyDirectory(from, to);
    else if (entry.isFile()) {
      fs.copyFileSync(from, to);
      copied += 1;
    }
  }
  return copied;
}

// ---------------------------------------------------------------------------

export async function downloadReleaseZip(downloadUrl, destPath, { timeoutMs = 90000, expectedSize = 0, attempts = 2, delayMs = 800 } = {}) {
  const urls = (Array.isArray(downloadUrl) ? downloadUrl : [downloadUrl]).filter((url) => typeof url === 'string' && url);
  if (!urls.length) throw new Error('no download url');
  const partPath = destPath + '.part';
  const failures = [];
  for (const url of urls) {
    const isApiAsset = /api\.github\.com\/repos\/.*\/releases\/assets\//.test(url);
    for (let attempt = 0; attempt < attempts; attempt++) {
      try {
        const headers = { 'User-Agent': 'unipus-study-companion' };
        if (isApiAsset) headers.Accept = 'application/octet-stream';
        const res = await fetchUrlBuffer(url, { headers, timeoutMs });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const buffer = res.buffer;
        if (!buffer.length) throw new Error('empty download');
        if (expectedSize && buffer.length !== expectedSize) {
          throw new Error(`size mismatch: ${buffer.length} != ${expectedSize}`);
        }
        if (buffer.length < 22 || buffer.readUInt32LE(0) !== 0x04034b50 || findEocd(buffer) < 0) {
          throw new Error('downloaded file is not a complete zip');
        }
        fs.mkdirSync(path.dirname(destPath), { recursive: true });
        fs.writeFileSync(partPath, buffer);
        fs.rmSync(destPath, { force: true });
        fs.renameSync(partPath, destPath);
        return { path: destPath, bytes: buffer.length, url };
      } catch (error) {
        failures.push(`${url}: ${error?.message || error}`);
        if (attempt + 1 < attempts) await sleep(delayMs);
      }
    }
  }
  try { fs.rmSync(partPath, { force: true }); } catch {}
  throw new Error(failures.slice(0, 6).join(' | ') || 'download failed');
}

export function revealFileInFolder(filePath) {
  if (process.env.DSH_UNIPUS_DISABLE_EXTERNAL_OPEN === '1') return true;
  try {
    if (process.platform === 'win32') {
      spawn('explorer.exe', ['/select,', filePath], { detached: true, stdio: 'ignore' }).unref();
    } else if (process.platform === 'darwin') {
      spawn('open', ['-R', filePath], { detached: true, stdio: 'ignore' }).unref();
    } else {
      spawn('xdg-open', [path.dirname(filePath)], { detached: true, stdio: 'ignore' }).unref();
    }
    return true;
  } catch {
    return false;
  }
}

export function openExternalUrl(url) {
  if (process.env.DSH_UNIPUS_DISABLE_EXTERNAL_OPEN === '1') return true;
  try {
    if (process.platform === 'win32') {
      spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
    } else if (process.platform === 'darwin') {
      spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
    } else {
      spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
    }
    return true;
  } catch {
    return false;
  }
}
