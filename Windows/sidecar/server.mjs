// Windows 客户端 Node sidecar 入口。
// 以独立进程运行（Electron 主进程以 ELECTRON_RUN_AS_NODE 启动），
// 对 UI 暴露本地 HTTP API：GET /health、GET /api/state、POST /api/action、GET /api/events(SSE)。
import http from 'node:http';
import { CompanionService, SERVICE_VERSION } from './service.mjs';

const PORT = Number(process.env.UCAMPUS_SIDECAR_PORT) || 47619;
const HOST = '127.0.0.1';
const DATA_DIR = process.env.UCAMPUS_SIDECAR_DATA
  || process.env.UCAMPUS_DATA_DIR
  || '.ucampus-data';

const sseClients = new Set();

const service = new CompanionService({
  dataDir: DATA_DIR,
  onEvent: (event) => {
    if (!sseClients.size) return;
    const payload = `event: state\ndata: ${JSON.stringify({ ...event, state: service.view() })}\n\n`;
    for (const res of sseClients) {
      try { res.write(payload); } catch {}
    }
  },
});

function setCors(res) {
  // 仅本机 UI 与本地调试使用，放开 localhost 来源即可。
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

const server = http.createServer(async (req, res) => {
  setCors(res);
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }
  const url = new URL(req.url || '/', `http://${HOST}`);

  if (url.pathname === '/health') {
    service.emitEvent('noop');
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, version: SERVICE_VERSION, bootstrapped: service.bootstrapped }));
    return;
  }

  if (url.pathname === '/api/events') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    });
    res.write(`event: state\ndata: ${JSON.stringify({ type: 'hello', at: new Date().toISOString(), state: service.view() })}\n\n`);
    sseClients.add(res);
    const heartbeat = setInterval(() => {
      try { res.write(': ping\n\n'); } catch {}
    }, 15000);
    heartbeat.unref?.();
    req.on('close', () => {
      clearInterval(heartbeat);
      sseClients.delete(res);
    });
    return;
  }

  if (url.pathname === '/api/state' && req.method === 'GET') {
    service.handleHttp(req, res);
    return;
  }

  if (url.pathname === '/api/action' && req.method === 'POST') {
    service.handleHttp(req, res);
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ ok: false, error: { code: 'E_NOT_FOUND', message: 'Not found' } }));
});

server.listen(PORT, HOST, () => {
  process.title = 'ucampus-sidecar';
  console.log(`[sidecar] listening on http://${HOST}:${PORT} (data: ${DATA_DIR})`);
});

process.on('SIGINT', () => process.exit(0));
process.on('SIGTERM', () => process.exit(0));
