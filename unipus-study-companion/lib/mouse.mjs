// Trusted mouse trajectory over CDP Input.dispatchMouseEvent.
// Shape: 20-point ease-out approach (lower-left start) -> short pause -> overshoot -> 13-point refine -> press/release.
// Adapted from 66Union/ucampus-auto (MIT License); see ../THIRD_PARTY_NOTICES.md.
import { evaluate, sleep } from './cdp.mjs';

const FAST = () => process.env.DSH_UNIPUS_FAST === '1' || process.env.UCAMPUS_FAST === '1';
function rand(a, b) { return a + Math.random() * (b - a); }
function int(v) { return Math.round(v); }

export async function humanClick(cdp, target, opts = {}) {
  const fast = FAST();
  const vp = opts.viewport || await evaluate(cdp, '({w: innerWidth, h: innerHeight})', { timeoutMs: 5000 });
  const W = vp.w;
  const H = vp.h;
  const tx = target.x;
  const ty = target.y;
  if (!Number.isFinite(tx) || !Number.isFinite(ty)) throw new Error('humanClick: 目标坐标无效');
  if (tx < 0 || ty < 0 || tx > W || ty > H) throw new Error('humanClick: 目标不在顶层视口内 (' + int(tx) + ',' + int(ty) + ') vp=' + W + 'x' + H);

  const candidates = [
    { x: tx - rand(240, 300), y: ty + rand(90, 150) },
    { x: tx + rand(240, 300), y: ty + rand(90, 150) },
    { x: tx - rand(240, 300), y: ty - rand(90, 150) },
    { x: tx + rand(240, 300), y: ty - rand(90, 150) },
  ].map((p) => ({ x: Math.min(W - 4, Math.max(4, p.x)), y: Math.min(H - 4, Math.max(4, p.y)) }));
  candidates.sort((a, b) => Math.hypot(b.x - tx, b.y - ty) - Math.hypot(a.x - tx, a.y - ty));
  const start = opts.start || candidates[0];

  const move = async (x, y, buttons = 0) => {
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: int(x), y: int(y), button: 'none', buttons, pointerType: 'mouse' }, 8000);
  };
  const t0 = Date.now();
  let moves = 0;
  await move(start.x, start.y);

  const dx = tx - start.x;
  const dy = ty - start.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const arc = rand(-12, 12);
  for (let i = 1; i <= 20; i++) {
    const t = i / 20;
    const e = 1 - Math.pow(1 - t, 2.2);
    const bx = start.x + dx * e + nx * Math.sin(Math.PI * t) * arc;
    const by = start.y + dy * e + ny * Math.sin(Math.PI * t) * arc;
    await move(bx, by);
    moves++;
    if (!fast) await sleep(rand(34, 48));
  }
  if (!fast) await sleep(rand(120, 190));
  const overLen = rand(12, 20);
  const ox = Math.min(W - 4, Math.max(4, tx + (dx / len) * overLen));
  const oy = Math.min(H - 4, Math.max(4, ty + (dy / len) * overLen));
  await move(ox, oy);
  moves++;

  let landX = tx;
  let landY = ty;
  for (let i = 1; i <= 13; i++) {
    const t = i / 13;
    const amp = 2.6 * (1 - t) + 0.6;
    landX = ox + (tx - ox) * t + rand(-amp, amp);
    landY = oy + (ty - oy) * t + rand(-amp, amp);
    await move(landX, landY);
    moves++;
    if (!fast) await sleep(rand(34, 48));
  }
  if (!fast) await sleep(rand(70, 130));
  const lx = int(landX);
  const ly = int(landY);
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: lx, y: ly, button: 'left', buttons: 1, clickCount: 1, pointerType: 'mouse' }, 8000);
  if (!fast) await sleep(rand(90, 145));
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: lx, y: ly, button: 'left', buttons: 0, clickCount: 1, pointerType: 'mouse' }, 8000);
  return { landing: { x: lx, y: ly }, moves, durationMs: Date.now() - t0 };
}

export async function gentleClick(cdp, x, y) {
  for (let i = 1; i <= 6; i++) {
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: int(x - 40 + (40 * i) / 6), y: int(y + 12 - (12 * i) / 6), button: 'none', buttons: 0, pointerType: 'mouse' }, 8000);
    if (!FAST()) await sleep(30);
  }
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: int(x), y: int(y), button: 'left', buttons: 1, clickCount: 1, pointerType: 'mouse' }, 8000);
  if (!FAST()) await sleep(100);
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: int(x), y: int(y), button: 'left', buttons: 0, clickCount: 1, pointerType: 'mouse' }, 8000);
}
