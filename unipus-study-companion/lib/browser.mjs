// Dedicated-profile Microsoft Edge lifecycle over raw CDP. No npm dependencies.
// Browser lifecycle ideas adapted from 66Union/ucampus-auto (MIT); see THIRD_PARTY_NOTICES.md.
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { connectCDP, evaluate, sleep } from './cdp.mjs';
import { CompanionError } from './util.mjs';

const LAUNCH_PS1 = path.join(path.dirname(fileURLToPath(import.meta.url)), 'launch-edge.ps1');
let configuredHome = null;

export function configureHome(dir) {
  configuredHome = dir ? path.resolve(dir) : null;
}

export function resolveHome() {
  return configuredHome || path.resolve(process.env.DSH_UNIPUS_HOME || path.join(process.cwd(), '.unipus-study-companion'));
}

function statePath() { return path.join(resolveHome(), 'browser.json'); }
function profileDir() { return path.join(resolveHome(), 'edge-profile'); }

function readState() {
  try { return JSON.parse(fs.readFileSync(statePath(), 'utf8')); } catch { return {}; }
}

function writeState(state) {
  fs.mkdirSync(resolveHome(), { recursive: true });
  fs.writeFileSync(statePath(), JSON.stringify(state, null, 2) + '\n', 'utf8');
}

export function findEdge() {
  const candidates = [];
  const fromEnv = process.env.DSH_UNIPUS_EDGE_PATH || process.env.UCAMPUS_EDGE_PATH;
  if (fromEnv) candidates.push({ path: fromEnv, source: 'env' });
  if (process.platform === 'win32') {
    for (const base of [process.env['ProgramFiles(x86)'], process.env.ProgramFiles, process.env.LOCALAPPDATA]) {
      if (base) candidates.push({ path: path.join(base, 'Microsoft', 'Edge', 'Application', 'msedge.exe'), source: 'standard' });
    }
    try {
      const result = spawnSync('where.exe', ['msedge.exe'], { encoding: 'utf8', windowsHide: true });
      if (result.status === 0) {
        for (const line of String(result.stdout || '').split(/\r?\n/)) {
          if (line.trim().toLowerCase().endsWith('msedge.exe')) candidates.push({ path: line.trim(), source: 'PATH' });
        }
      }
    } catch {}
  }
  const seen = new Set();
  for (const candidate of candidates) {
    const key = candidate.path.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    try {
      if (fs.statSync(candidate.path).isFile()) return { ...candidate, available: true };
    } catch {}
  }
  return { path: fromEnv || candidates[0]?.path || null, source: null, available: false };
}

async function httpJson(port, pathname, { method = 'GET', timeoutMs = 4000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`http://127.0.0.1:${port}${pathname}`, { method, signal: controller.signal });
    const text = await response.text();
    if (!response.ok) throw new Error(`HTTP ${response.status} ${pathname}: ${text.slice(0, 200)}`);
    try { return JSON.parse(text); } catch { return text; }
  } finally {
    clearTimeout(timer);
  }
}

export async function isPortAlive(port) {
  if (!port) return false;
  try {
    const version = await httpJson(port, '/json/version', { timeoutMs: 2500 });
    return Boolean(version && version.webSocketDebuggerUrl);
  } catch {
    return false;
  }
}

function readActivePort(dir) {
  try {
    const lines = fs.readFileSync(path.join(dir, 'DevToolsActivePort'), 'utf8').trim().split(/\r?\n/);
    const port = Number(lines[0]);
    if (Number.isInteger(port) && port > 0) return { port, wsPath: lines[1] || '' };
  } catch {}
  return null;
}

function launchViaPowerShell(edge, headless) {
  const args = [
    '-NoProfile',
    '-NonInteractive',
    '-ExecutionPolicy',
    'Bypass',
    '-File',
    LAUNCH_PS1,
    '-HomeDir',
    resolveHome(),
    '-EdgePath',
    edge.path,
    '-TimeoutSeconds',
    '30',
  ];
  if (headless) args.push('-Headless');
  let result;
  try {
    result = spawnSync('powershell.exe', args, { encoding: 'utf8', windowsHide: true, timeout: 45000 });
  } catch (error) {
    return { ok: false, code: error?.code || '', error: String(error?.message || error) };
  }
  if (result.error) return { ok: false, code: result.error.code || '', error: result.error.message };
  const lines = String(result.stdout || '').trim().split(/\r?\n/).filter(Boolean);
  let payload = null;
  try { payload = JSON.parse(lines[lines.length - 1] || ''); } catch {}
  if (result.status === 0 && payload?.ok) return { ok: true, payload };
  return {
    ok: false,
    code: result.error?.code || '',
    error: payload?.error || String(result.stderr || '').trim() || 'PowerShell Edge launcher failed',
    payload,
  };
}

async function launchEdge({ headless = false } = {}) {
  const edge = findEdge();
  if (!edge.available) {
    throw new CompanionError(
      'E_EDGE_NOT_FOUND',
      '未找到 Microsoft Edge。请安装 Edge，或设置环境变量 DSH_UNIPUS_EDGE_PATH 指向 msedge.exe。',
    );
  }
  const dir = profileDir();
  fs.mkdirSync(dir, { recursive: true });
  // Only remove a stale port file after ensureBrowser has ruled out a live adopted browser.
  try { fs.unlinkSync(path.join(dir, 'DevToolsActivePort')); } catch {}

  const args = [
    '--remote-debugging-port=0',
    '--remote-allow-origins=*',
    `--user-data-dir=${dir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-sync',
    '--no-service-autorun',
    '--disable-session-crashed-bubble',
    '--hide-crash-restore-bubble',
    '--disable-features=msEdgeFirstRunExperience,msEdgeSidebarV2',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    '--window-size=1400,1000',
  ];
  if (headless) args.unshift('--headless=new', '--disable-gpu');
  else args.unshift('--start-maximized');

  let child = null;
  let spawnError = null;
  let directExited = false;
  try {
    child = spawn(edge.path, args, { detached: true, stdio: 'ignore', windowsHide: headless });
    child.on('error', (error) => { spawnError = error; });
    child.on('exit', () => { directExited = true; });
    child.unref();
  } catch (error) {
    spawnError = error;
  }

  const started = Date.now();
  let activePort = null;
  let launcherData = null;
  let fallbackFailure = null;
  const directWaitMs = process.platform === 'win32' ? 4500 : 30000;
  while (Date.now() - started < directWaitMs) {
    if (spawnError || directExited) break;
    activePort = readActivePort(dir);
    if (activePort && await isPortAlive(activePort.port)) break;
    activePort = null;
    await sleep(250);
  }

  // In some sandboxed hosts Node may be allowed to create the child process yet Edge
  // exits immediately. A PowerShell Start-Process launch uses the user's normal desktop
  // token instead. In an unrestricted host the direct launch above normally wins first.
  if (!activePort && process.platform === 'win32') {
    const fallback = launchViaPowerShell(edge, headless);
    if (fallback.ok) {
      launcherData = fallback.payload;
      const fallbackDeadline = Date.now() + 6000;
      while (Date.now() < fallbackDeadline) {
        activePort = readActivePort(dir);
        if (activePort && await isPortAlive(activePort.port)) break;
        activePort = null;
        await sleep(250);
      }
      if (!activePort) {
        throw new CompanionError(
          'E_EDGE_TIMEOUT',
          'Edge 已启动但未在预期时间内打开调试端口。请关闭本插件专用的 Edge 学习窗口后重试。',
        );
      }
    } else {
      fallbackFailure = fallback;
      if (!(spawnError || directExited)) {
        throw new CompanionError('E_EDGE_LAUNCH', `Edge 启动失败：${fallback.error || 'unknown launcher error'}`);
      }
    }
  }

  if (!activePort) {
    if (fallbackFailure?.code === 'EPERM' || fallbackFailure?.code === 'EACCES') {
      throw new CompanionError(
        'E_EDGE_SPAWN_DENIED',
        '当前进程无法启动 Microsoft Edge。请重试，或确认 DSH 具有启动本地应用的权限。',
      );
    }
    if (fallbackFailure) {
      throw new CompanionError('E_EDGE_LAUNCH', `Edge 启动失败：${fallbackFailure.error || 'unknown launcher error'}`);
    }
    if (spawnError?.code === 'EPERM' || spawnError?.code === 'EACCES') {
      throw new CompanionError(
        'E_EDGE_SPAWN_DENIED',
        '当前进程无法启动 Microsoft Edge。请重试，或确认 DSH 具有启动本地应用的权限。',
      );
    }
    if (spawnError) throw new CompanionError('E_EDGE_LAUNCH', `Edge 启动失败：${spawnError.message}`);
    throw new CompanionError(
      'E_EDGE_TIMEOUT',
      'Edge 未在 30 秒内打开调试端口。请关闭本插件专用的 Edge 学习窗口后重试。',
    );
  }

  const version = await httpJson(activePort.port, '/json/version', { timeoutMs: 3000 }).catch(() => null);
  // Keep Edge's initial welcome/new-tab page open. Closing the last page in a visible
  // Edge window can terminate the whole browser, which would make /json/new return 500.
  const state = {
    pid: launcherData?.pid || child?.pid || null,
    port: activePort.port,
    edgePath: edge.path,
    profileDir: dir,
    headless: Boolean(headless),
    startedAt: new Date().toISOString(),
    browser: version ? version.Browser : null,
    tabs: {},
    lastTab: null,
  };
  writeState(state);
  return state;
}

export async function ensureBrowser({ launch = true, headless = undefined } = {}) {
  const state = readState();
  if (state.port && await isPortAlive(state.port)) return state;

  const dirs = [state.profileDir, profileDir()].filter((value, index, all) => value && all.indexOf(value) === index);
  for (const dir of dirs) {
    const activePort = readActivePort(dir);
    if (activePort && await isPortAlive(activePort.port)) {
      const version = await httpJson(activePort.port, '/json/version', { timeoutMs: 3000 }).catch(() => null);
      const adopted = {
        pid: null,
        port: activePort.port,
        edgePath: state.edgePath || findEdge().path,
        profileDir: dir,
        headless: state.headless === true,
        adopted: true,
        startedAt: new Date().toISOString(),
        browser: version ? version.Browser : null,
        tabs: {},
        lastTab: null,
      };
      writeState(adopted);
      return adopted;
    }
  }

  if (!launch) return null;
  const shouldHeadless = headless === undefined ? process.env.DSH_UNIPUS_HEADLESS === '1' : Boolean(headless);
  return launchEdge({ headless: shouldHeadless });
}

export async function browserStatus({ launch = true } = {}) {
  const edge = findEdge();
  let state = null;
  try { state = await ensureBrowser({ launch }); } catch (error) {
    if (error?.code === 'E_EDGE_NOT_FOUND' || error?.code === 'E_EDGE_SPAWN_DENIED' || error?.code === 'E_EDGE_LAUNCH' || error?.code === 'E_EDGE_TIMEOUT') {
      return { running: false, edge, error: { code: error.code, message: error.message } };
    }
    throw error;
  }
  if (!state) return { running: false, edge };
  return { running: true, ...state, edge };
}

export async function listPages(port) {
  const raw = await httpJson(port, '/json/list');
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((page) => page && page.type === 'page' && page.id && page.webSocketDebuggerUrl)
    .map((page) => ({
      id: page.id,
      title: page.title || '',
      url: page.url || '',
      wsUrl: page.webSocketDebuggerUrl,
      type: page.type,
    }));
}

async function newPage(port, url = 'about:blank') {
  const info = await httpJson(port, '/json/new?' + encodeURIComponent(url), { method: 'PUT', timeoutMs: 15000 });
  if (!info || !info.id) throw new Error('创建 Edge 标签页失败：' + JSON.stringify(info).slice(0, 200));
  return { id: info.id, title: info.title || '', url: info.url || url, wsUrl: info.webSocketDebuggerUrl };
}

async function waitDocumentReady(cdp, timeoutMs = 25000) {
  const started = Date.now();
  let last = '';
  while (Date.now() - started < timeoutMs) {
    try {
      const result = await evaluate(cdp, '({readyState:document.readyState,url:location.href})', { timeoutMs: 5000 });
      last = result?.readyState || '';
      if (last === 'complete') return result;
    } catch {}
    await sleep(180);
  }
  return { readyState: last, timedOut: true };
}

async function navigate(cdp, url, timeoutMs = 25000) {
  const result = await cdp.send('Page.navigate', { url }, timeoutMs);
  if (result && result.errorText) throw new Error('导航失败：' + result.errorText);
  await waitDocumentReady(cdp, timeoutMs);
  return result;
}

export async function openTab(name, url, { foreground = true, waitMs = 20000 } = {}) {
  const state = await ensureBrowser();
  let pages = await listPages(state.port);
  state.tabs = state.tabs || {};
  let target = state.tabs[name] ? pages.find((page) => page.id === state.tabs[name]) : null;

  // Reuse an unused startup/new-tab page for the first named tab in this browser.
  // This avoids extra tabs and keeps the visible browser alive before /json/new is called.
  if (!target) {
    const disposable = pages.find((page) => {
      if (!page || Object.values(state.tabs || {}).includes(page.id)) return false;
      return /^(edge|chrome):\/\//i.test(page.url) || page.url === 'about:blank' || /^https:\/\/ntp\.msn\./i.test(page.url);
    });
    if (disposable) target = disposable;
  }

  if (!target) {
    target = await newPage(state.port, url || 'about:blank');
    state.tabs[name] = target.id;
    state.lastTab = name || target.id;
    writeState(state);
    if (url && /^https?:/i.test(url)) {
      const cdp = await connectCDP(target.wsUrl, `tab ${name}`);
      try { await waitDocumentReady(cdp, waitMs); } finally { cdp.close(); }
    }
  } else if (url) {
    state.tabs[name] = target.id;
    writeState(state);
    const cdp = await connectCDP(target.wsUrl, `tab ${name}`);
    try {
      const current = await evaluate(cdp, 'location.href', { timeoutMs: 5000 }).catch(() => '');
      if (current !== url) await navigate(cdp, url, waitMs);
      if (foreground) await cdp.send('Page.bringToFront', {}, 5000).catch(() => {});
    } finally {
      cdp.close();
    }
    state.lastTab = name || target.id;
    writeState(state);
  }

  pages = await listPages(state.port);
  target = pages.find((page) => page.id === target.id) || target;
  if (!name) {
    state.lastTab = target.id;
    writeState(state);
  }
  return target;
}

export async function getTab(name) {
  const state = await ensureBrowser({ launch: false });
  if (!state) return null;
  const targetId = state.tabs?.[name];
  if (!targetId) return null;
  const pages = await listPages(state.port);
  return pages.find((page) => page.id === targetId) || null;
}

export async function closeBrowser() {
  const state = await ensureBrowser({ launch: false });
  if (!state || !state.port) return { closed: false, reason: 'no browser state' };
  if (!(await isPortAlive(state.port))) {
    writeState({ ...state, tabs: {}, lastTab: null });
    return { closed: false, reason: 'browser not running' };
  }
  let closed = false;
  try {
    const version = await httpJson(state.port, '/json/version', { timeoutMs: 3000 });
    const browser = await connectCDP(version.webSocketDebuggerUrl, 'browser');
    try {
      await browser.send('Browser.close', {}, 5000).catch(() => {});
      closed = true;
    } finally {
      browser.close();
    }
  } catch {}
  const started = Date.now();
  while (Date.now() - started < 5000) {
    if (!(await isPortAlive(state.port))) break;
    await sleep(250);
  }
  writeState({ ...state, tabs: {}, lastTab: null, closedAt: new Date().toISOString() });
  return { closed, pid: state.pid, port: state.port };
}
