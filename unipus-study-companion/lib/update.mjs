// Update checking and update download helpers.
// Checks the GitHub latest release, compares it with the local package version, and lets the
// panel download the release zip and reveal it in Explorer (or open the release page).
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const REPO_SLUG = 'Huzhenghua/U_Campus';
export const RELEASES_API = `https://api.github.com/repos/${REPO_SLUG}/releases/latest`;
export const RELEASES_PAGE = `https://github.com/${REPO_SLUG}/releases/latest`;
export const UPDATE_CHECK_TTL_MS = 6 * 60 * 60 * 1000;
// 检查失败（网络受限、GitHub 速率限制等）后使用短间隔重试，避免失败结果被缓存 6 小时。
export const UPDATE_RETRY_MS = 10 * 60 * 1000;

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

export async function fetchLatestRelease({
  current = '',
  apiUrl = process.env.DSH_UNIPUS_UPDATE_URL || RELEASES_API,
  timeoutMs = 8000,
} = {}) {
  const { signal, clear } = timeoutSignal(timeoutMs);
  try {
    const response = await fetch(apiUrl, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'unipus-study-companion' },
      signal,
    });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const json = await response.json();
    const release = parseRelease(json, current);
    if (!release.latest) throw new Error('missing release version');
    return release;
  } finally {
    clear();
  }
}

export async function downloadReleaseZip(downloadUrl, destPath, { timeoutMs = 60000 } = {}) {
  const { signal, clear } = timeoutSignal(timeoutMs);
  try {
    const response = await fetch(downloadUrl, {
      headers: { 'User-Agent': 'unipus-study-companion' },
      signal,
    });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const buffer = Buffer.from(await response.arrayBuffer());
    if (!buffer.length) throw new Error('empty download');
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    fs.writeFileSync(destPath, buffer);
    return { path: destPath, bytes: buffer.length };
  } finally {
    clear();
  }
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
