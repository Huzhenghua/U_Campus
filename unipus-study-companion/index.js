import os from 'node:os';
import path from 'node:path';
import { CompanionService } from './lib/companion.js';
import { createQuizTool, createUpdateTool } from './lib/dsh-tool.mjs';

export const inject = ['webServer'];

function defaultDataDir() {
  const profileDir = process.env.DSH_PROFILE_DIR
    || path.join(process.env.DSH_HOME || path.join(os.homedir(), '.dsh'), 'profiles', process.env.DSH_PROFILE || 'desktop');
  return path.join(profileDir, 'unipus-study-companion');
}

export function apply(ctx, config = {}) {
  const dataDir = typeof config.dataDir === 'string' && config.dataDir.trim()
    ? path.resolve(config.dataDir.trim())
    : defaultDataDir();
  // After an in-place auto-update the plugin asks DSH's HMR service to reconcile the profile:
  // it detects the changed files and restarts the bundle with the new code (no manual restart).
  const hmr = typeof ctx.get === 'function' ? ctx.get('hmr') : undefined;
  const reload = hmr && typeof hmr.reconcileProfile === 'function'
    ? () => {
      const run = () => hmr.reconcileProfile();
      try {
        const pending = typeof hmr.runExclusive === 'function' ? hmr.runExclusive(run) : run();
        if (pending && typeof pending.catch === 'function') pending.catch(() => {});
        return true;
      } catch {
        return false;
      }
    }
    : null;
  const service = new CompanionService({ dataDir, reload });

  ctx.effect(
    () => ctx.webServer.register({
      kind: 'prefix',
      path: '/plugins/unipus-study-companion/api',
      auth: 'required',
      handler: (req, res) => service.handleHttp(req, res),
    }),
    'unipus-study-companion: HTTP bridge',
  );

  // DSH-native quiz loop: inject the pending exercise into the active conversation and expose
  // a tool the DSH AI calls to fill/submit/verify. Kept as a nested inject so the panel still
  // loads in profiles without the agent/tool services.
  ctx.inject(['tools', 'sessionController'], (subCtx) => {
    subCtx.effect(() => {
      service.attachSessionController(subCtx.sessionController);
      return () => service.attachSessionController(null);
    }, 'unipus-study-companion: DSH session bridge');
    subCtx.effect(
      () => subCtx.tools.register(createQuizTool(service)),
      'unipus-study-companion: answer tool',
    );
    subCtx.effect(
      () => subCtx.tools.register(createUpdateTool(service)),
      'unipus-study-companion: update tool',
    );
  });

  ctx.effect(() => () => service.dispose(), 'unipus-study-companion: state');
}
