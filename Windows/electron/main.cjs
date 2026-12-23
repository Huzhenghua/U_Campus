// Electron 主进程（CJS）：创建客户端窗口，启动并托管 Node sidecar 自动化服务。
// 注意：本机环境下 Electron 的 ESM 主进程加载器会触发 IsSandboxedProcess 检查崩溃
// （STATUS_BREAKPOINT，见 doc/mistake.md #14），因此主进程必须使用 CJS 入口；
// sidecar 仍为 ESM，由 ELECTRON_RUN_AS_NODE 直接运行，不受影响。
const { app, BrowserWindow, ipcMain } = require('electron');
const { spawn } = require('node:child_process');
const path = require('node:path');
const net = require('node:net');
const fs = require('node:fs');

app.commandLine.appendSwitch('no-sandbox');

let sidecar = null;
let sidecarPort = 0;

function findFreePort(start = 47619) {
  return new Promise((resolve, reject) => {
    const probe = (port) => {
      const srv = net.createServer();
      srv.once('error', () => probe(port + 1));
      srv.once('listening', () => srv.close(() => resolve(port)));
      srv.listen(port, '127.0.0.1');
    };
    try { probe(start); } catch (error) { reject(error); }
  });
}

function waitSidecarHealthy(port, timeoutMs = 20000) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const attempt = async () => {
      try {
        const res = await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(1500) });
        if (res.ok) { resolve(true); return; }
      } catch {}
      if (Date.now() - started > timeoutMs) { reject(new Error('sidecar 未在预期时间内就绪')); return; }
      setTimeout(attempt, 300);
    };
    attempt();
  });
}

async function startSidecar() {
  sidecarPort = await findFreePort();
  const dataDir = path.join(app.getPath('userData'), 'data');
  fs.mkdirSync(dataDir, { recursive: true });

  // 开发态/镜像态：基于 main.cjs 位置解析。注意不能用 app.isPackaged 判定——
  // 以绝对路径启动应用目录时该值会误判为 true。文件探测两种布局，谁存在用谁。
  const devServerPath = path.join(__dirname, '..', 'sidecar', 'server.mjs');
  const serverPath = fs.existsSync(devServerPath)
    ? devServerPath
    : path.join(process.resourcesPath, 'sidecar', 'server.mjs');

  // 用 Electron 自带 Node 跑 sidecar，免依赖外部 Node 安装。
  sidecar = spawn(process.execPath, [serverPath], {
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      UCAMPUS_SIDECAR_PORT: String(sidecarPort),
      UCAMPUS_SIDECAR_DATA: dataDir,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  sidecar.stdout.on('data', (chunk) => process.stdout.write(`[sidecar] ${chunk}`));
  sidecar.stderr.on('data', (chunk) => process.stderr.write(`[sidecar] ${chunk}`));
  sidecar.on('exit', (code) => {
    sidecar = null;
    if (!app.isQuitting) {
      console.error(`[main] sidecar 意外退出（code=${code}），3 秒后重启`);
      setTimeout(() => startSidecar().catch(() => {}), 3000);
    }
  });

  await waitSidecarHealthy(sidecarPort);
  return sidecarPort;
}

function stopSidecar() {
  if (sidecar) {
    try { sidecar.kill(); } catch {}
    sidecar = null;
  }
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 980,
    minHeight: 640,
    title: 'U校园学习助手',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });
  win.loadFile(path.join(__dirname, '..', 'src', 'index.html'));
  return win;
}

app.whenReady().then(async () => {
  try {
    const port = await startSidecar();
    ipcMain.handle('sidecar:info', () => ({ port: sidecarPort, ready: true, version: app.getVersion() }));
    console.log(`[main] sidecar ready on port ${port}`);
  } catch (error) {
    console.error('[main] sidecar 启动失败：', error);
  }
  const win = createWindow();
  win.webContents.on('did-finish-load', () => console.log('[main] renderer loaded'));
  win.webContents.on('render-process-gone', (_e, details) => console.error('[main] renderer gone:', details));
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('before-quit', () => { app.isQuitting = true; stopSidecar(); });
app.on('window-all-closed', () => { app.quit(); });
