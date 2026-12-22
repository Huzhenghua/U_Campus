#!/usr/bin/env node
// Optional live smoke test: launches a disposable headless managed Edge profile and checks
// that an unauthenticated visit is recognized as "needs login". No account is used.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { configureHome, browserStatus, closeBrowser } from '../lib/browser.mjs';
import { checkAppSession } from '../lib/app.mjs';

process.env.DSH_UNIPUS_HEADLESS = '1';
// Edge's Windows command-line parser can misread a --user-data-dir value containing
// spaces or parentheses, so this disposable test profile lives in the OS temp directory.
const smokeHome = path.join(os.tmpdir(), 'unipus-companion-smoke-' + process.pid);
fs.rmSync(smokeHome, { recursive: true, force: true });
configureHome(smokeHome);

let result;
try {
  const status = await browserStatus({ launch: true });
  if (!status.running) {
    console.log(JSON.stringify({ ok: false, stage: 'browser-unavailable', status }, null, 2));
    process.exitCode = 2;
  } else {
    const session = await checkAppSession({ openIfNeeded: true });
    result = {
      ok: session.loggedIn === false && session.needsLogin === true,
      stage: session.stage,
      loggedIn: session.loggedIn,
      href: session.href || '',
      browser: status.browser || '',
    };
    console.log(JSON.stringify(result, null, 2));
    if (!result.ok) process.exitCode = 1;
  }
} catch (error) {
  console.log(JSON.stringify({
    ok: false,
    error: String(error?.message || error),
    code: error?.code || '',
    cause: String(error?.cause?.message || error?.cause || ''),
    stack: String(error?.stack || ''),
  }, null, 2));
  process.exitCode = 1;
} finally {
  await closeBrowser().catch(() => {});
  await new Promise((resolve) => setTimeout(resolve, 1000));
  fs.rmSync(smokeHome, { recursive: true, force: true });
}
