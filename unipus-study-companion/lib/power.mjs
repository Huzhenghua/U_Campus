// System shutdown scheduling for the "brush class hours" timed close option.
// Windows uses `shutdown /s /t <seconds>` so the countdown can be cancelled with `shutdown /a`.
import { spawnSync } from 'node:child_process';

export const SHUTDOWN_DELAY_SECONDS = 60;

export function shutdownArgsFor(platform, seconds = SHUTDOWN_DELAY_SECONDS) {
  const delay = Math.max(1, Math.round(Number(seconds) || SHUTDOWN_DELAY_SECONDS));
  if (platform === 'win32') return ['/s', '/t', String(delay)];
  const minutes = Math.max(1, Math.round(delay / 60));
  return platform === 'darwin' ? ['-h', '+' + minutes] : ['-h', '+' + minutes];
}

export function cancelShutdownArgsFor(platform) {
  return platform === 'win32' ? ['/a'] : ['-c'];
}

function commandFor(platform) {
  return platform === 'win32' ? 'shutdown.exe' : 'shutdown';
}

export function scheduleSystemShutdown({ seconds = SHUTDOWN_DELAY_SECONDS, platform = process.platform } = {}) {
  if (process.env.DSH_UNIPUS_DISABLE_SHUTDOWN === '1') {
    return { ok: false, skipped: true, args: shutdownArgsFor(platform, seconds) };
  }
  const args = shutdownArgsFor(platform, seconds);
  try {
    const result = spawnSync(commandFor(platform), args, { encoding: 'utf8', windowsHide: true, timeout: 8000 });
    return {
      ok: result.status === 0,
      skipped: false,
      status: result.status,
      args,
      error: result.status === 0 ? '' : String(result.stderr || result.stdout || result.error?.message || 'shutdown command failed').trim(),
    };
  } catch (error) {
    return { ok: false, skipped: false, args, error: String(error?.message || error) };
  }
}

export function cancelSystemShutdown({ platform = process.platform } = {}) {
  if (process.env.DSH_UNIPUS_DISABLE_SHUTDOWN === '1') {
    return { ok: false, skipped: true, args: cancelShutdownArgsFor(platform) };
  }
  const args = cancelShutdownArgsFor(platform);
  try {
    const result = spawnSync(commandFor(platform), args, { encoding: 'utf8', windowsHide: true, timeout: 8000 });
    return {
      ok: result.status === 0,
      skipped: false,
      status: result.status,
      args,
      error: result.status === 0 ? '' : String(result.stderr || result.stdout || result.error?.message || 'shutdown cancel command failed').trim(),
    };
  } catch (error) {
    return { ok: false, skipped: false, args, error: String(error?.message || error) };
  }
}
