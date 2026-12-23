import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { configureHome, findEdge, openTab, browserStatus, closeBrowser } from './browser.mjs';
import { checkAppSession, fetchCourses, isBrowserRunning } from './app.mjs';
import {
  enterTutorial,
  loadInventory,
  openLeaf,
  openLeafWithCdp,
  refreshTaskProgress,
  applyAnswers,
  submitCurrent,
  watchMedia,
  dwellReading,
  publicQuizSnapshot,
  readMediaState,
  pickRandomHoursTask,
  hoursActivityPulse,
  traverseVocabulary,
  completeVocabPractice,
  humanPause,
  shouldRedoTask,
  callPlayer,
} from './player.mjs';
import {
  RELEASES_PAGE,
  UPDATE_CHECK_TTL_MS,
  UPDATE_RETRY_MS,
  compareVersions,
  copyDirectory,
  downloadReleaseZip,
  extractZip,
  fetchLatestRelease,
  findPackageRoot,
  openExternalUrl,
  readCurrentVersion,
  revealFileInFolder,
} from './update.mjs';
import { aiConfig, aiConfigured, publicAiConfig, solveWithAI } from './ai.mjs';
import { sttConfig, sttConfigured, publicSttConfig, transcribeUrl } from './stt.mjs';
import { SHUTDOWN_DELAY_SECONDS, scheduleSystemShutdown, cancelSystemShutdown } from './power.mjs';
import { CompanionError, normalizeError, sendJson, readJsonBody, numberOr, sleep } from './util.mjs';
import { formatQuizPrompt } from './dsh-tool.mjs';

const ROUTE_PREFIX = '/plugins/unipus-study-companion/api';
const APP_HOME = 'https://uai.unipus.cn/app/home';
const ACTIONS_ALLOWED_DURING_AUTO = new Set(['auto/stop', 'media', 'hours/shutdown/cancel', 'update/check', 'update/open', 'update/install', 'update/dismiss']);
const ACTIONS_ALLOWED_DURING_HOURS = new Set(['hours/stop', 'hours/shutdown/cancel', 'media', 'refresh', 'browser/close', 'update/check', 'update/open', 'update/install', 'update/dismiss']);

function formatSpan(totalSeconds) {
  const s = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${sec}s`;
  return `${sec}s`;
}

function idleAuto() {
  return {
    running: false,
    stopRequested: false,
    phase: 'idle',
    taskId: null,
    taskName: null,
    kind: null,
    startedAt: null,
    endedAt: null,
    rate: 2,
    media: null,
    detail: null,
    results: [],
    pendingQuiz: null,
    error: null,
    totalPending: 0,
  };
}

function idleHours() {
  return {
    running: false,
    stopRequested: false,
    stopReason: '',
    finished: false,
    phase: 'idle',
    startedAt: null,
    endedAt: null,
    taskId: null,
    taskName: null,
    unitLabel: '',
    path: '',
    timedMinutes: null,
    endsAt: null,
    activityCount: 0,
    lastActivityAt: null,
    idleDismissed: 0,
    mediaResumed: 0,
    redirectCount: 0,
    shutdownAfterClose: false,
    elapsedSeconds: 0,
    reason: '',
    detail: null,
    error: null,
  };
}

function idleShutdown() {
  return {
    scheduled: false,
    cancelled: false,
    at: null,
    seconds: 0,
    remainingSeconds: 0,
    reason: '',
    error: null,
  };
}

function publicMedia(media) {
  if (!media) return null;
  return {
    tag: media.tag || '',
    visible: Boolean(media.visible),
    currentTime: numberOr(media.currentTime, 0),
    duration: numberOr(media.duration, 0),
    paused: Boolean(media.paused),
    ended: Boolean(media.ended),
    rate: numberOr(media.rate, 1),
  };
}

function publicCourse(course) {
  return {
    id: String(course.resourcePk),
    index: course.index,
    name: course.name,
    finished: Number(course.finished) || 0,
    total: Number(course.total) || 0,
    activation: course.activation ?? null,
  };
}

function publicTask(task) {
  return {
    id: task.id,
    name: task.name,
    title: task.title,
    unit: task.unit,
    unitTitle: task.unitTitle || '',
    unitNumber: task.unitNumber ?? null,
    unitLabel: task.unitLabel || '',
    kind: task.kind,
    tab: task.tab,
    required: Boolean(task.required),
    complete: Boolean(task.complete),
    pass: Number(task.pass || 0),
    pass2: Number(task.pass2 || 0),
    score: task.score === null || task.score === undefined ? null : Number(task.score),
    scorePct: task.scorePct === null || task.scorePct === undefined ? null : Number(task.scorePct),
    needsRedo: Boolean(task.needsRedo),
    likelyManual: Boolean(task.likelyManual),
  };
}

export class CompanionService {
  constructor({ dataDir, reload = null, pluginRoot = null }) {
    configureHome(dataDir);
    this.dataDir = dataDir;
    // Directory holding the installed bundle (package.json, lib/, ...). Injectable for tests.
    this.pluginRoot = pluginRoot || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
    // Called after an in-place update replaced the plugin files: the host hot-reloads the bundle
    // (DSH hmr.reconcileProfile). Absent in tests / hosts without HMR.
    this.reloadHook = typeof reload === 'function' ? reload : null;
    this.reloadTimer = null;
    this.queue = Promise.resolve();
    this.auth = null; // kept in memory only; never returned to the Client or logged
    this.user = null;
    this.courses = [];
    this.active = null; // includes playerAuth; never serialized to the Client
    this.selectedCourseId = null;
    this.awaitingLogin = false;
    this.busyAction = null;
    this.logs = [];
    this.nextLogId = 1;
    this.error = null;
    this.browserRunning = false;
    this.edge = findEdge();
    this.bootstrapped = false;
    this.media = null;
    this.completionLogged = false;
    this.completedAt = null;
    this.disposed = false;
    this.auto = idleAuto();
    this.autoSkipped = new Set();
    this.autoOptions = { mediaTimeoutMs: 900000, studySeconds: null, useAi: true, fullScore: false };
    this.autoLoop = null;
    this.hours = idleHours();
    this.hoursTask = null;
    this.hoursLoop = null;
    this.hoursTimer = null;
    this.hoursOptions = { activityIntervalMs: null };
    this.shutdown = idleShutdown();
    this.sessionController = null; // injected by index.js when the DSH host exposes it
    this.dshSessionId = null; // conversation that started auto study; bound from the panel's sessionId
    this.quizBusy = false;
    this.dshWaitTimer = null;
    this.update = {
      current: readCurrentVersion(),
      latest: null,
      available: false,
      url: RELEASES_PAGE,
      downloadUrl: '',
      zipName: '',
      notes: '',
      publishedAt: null,
      checkedAt: 0,
      checking: false,
      installing: false,
      assetApiUrl: '',
      assetSize: 0,
      error: null,
      dismissedVersion: '',
      loggedVersion: '',
    };
    this.maybeCheckUpdate().catch(() => {});
  }

  publicUpdate() {
    const u = this.update;
    return {
      current: u.current,
      latest: u.latest,
      available: Boolean(u.available),
      url: u.url,
      downloadUrl: u.downloadUrl,
      zipName: u.zipName,
      checkedAt: u.checkedAt,
      checking: Boolean(u.checking),
      installing: Boolean(u.installing),
      dismissed: Boolean(u.dismissedVersion && u.dismissedVersion === u.latest),
      error: u.error || null,
    };
  }

  maybeCheckUpdate(force = false) {
    if (process.env.DSH_UNIPUS_DISABLE_UPDATE_CHECK === '1') {
      if (!this.update.checkedAt) this.update = { ...this.update, checkedAt: Date.now(), available: false, error: null };
      return Promise.resolve(this.update);
    }
    if (this.update.checking) return this.updateCheckPromise || Promise.resolve(this.update);
    const now = Date.now();
    // 成功结果缓存 6 小时；失败（网络受限、超时、速率限制）只缓存 10 分钟，
    // 这样 /state 轮询能在短时间内自动重试，不会把一次失败固化成 6 小时无提示。
    const ttl = this.update.error ? UPDATE_RETRY_MS : UPDATE_CHECK_TTL_MS;
    if (!force && this.update.checkedAt && now - this.update.checkedAt < ttl) return Promise.resolve(this.update);
    this.update.checking = true;
    const run = (async () => {
      try {
        const release = await fetchLatestRelease({ current: this.update.current });
        const available = compareVersions(release.latest, this.update.current) > 0;
        this.update = {
          ...this.update,
          ...release,
          current: this.update.current,
          available,
          checkedAt: Date.now(),
          checking: false,
          error: null,
        };
        if (available && this.update.loggedVersion !== release.latest) {
          this.update.loggedVersion = release.latest;
          this.log('updateAvailable', { latest: release.latest, current: this.update.current });
        }
      } catch (error) {
        this.update = { ...this.update, checkedAt: Date.now(), checking: false, error: String(error?.message || error) };
      }
      return this.update;
    })();
    this.updateCheckPromise = run;
    return run;
  }

  async openUpdate() {
    if (!this.update.available) await this.maybeCheckUpdate(true);
    if (!this.update.available) throw new CompanionError('E_UPDATE_NONE', '当前已是最新版本。');
    const zipName = this.update.zipName || `unipus-study-companion-${this.update.latest}.zip`;
    const targetPath = path.join(this.dataDir, 'updates', zipName);
    try {
      if (!fs.existsSync(targetPath) || fs.statSync(targetPath).size === 0) {
        await downloadReleaseZip(this.update.downloadUrl, targetPath);
      }
      const revealed = revealFileInFolder(targetPath);
      this.log('updateDownloaded', { version: this.update.latest, path: targetPath });
      return { downloaded: true, path: targetPath, revealed, url: this.update.url, latest: this.update.latest };
    } catch (error) {
      const opened = openExternalUrl(this.update.url || this.update.downloadUrl);
      if (opened) {
        this.log('updateOpened', { version: this.update.latest });
        return { opened: true, url: this.update.url, latest: this.update.latest };
      }
      throw new CompanionError('E_UPDATE_DOWNLOAD', '下载更新失败：' + (error?.message || error));
    }
  }

  dismissUpdate() {
    this.update.dismissedVersion = this.update.latest || '';
  }

  // True one-click auto-update: download -> verify -> extract -> backup -> replace files in the
  // installed plugin directory -> ask DSH's HMR service to reload the running bundle.
  async installUpdate() {
    if (this.update.installing) throw new CompanionError('E_UPDATE_BUSY', '已有更新正在进行，请稍候。');
    if (!this.update.available) await this.maybeCheckUpdate(true);
    if (this.update.error) throw new CompanionError('E_UPDATE_CHECK', '检查更新失败：' + this.update.error);
    if (!this.update.available) throw new CompanionError('E_UPDATE_NONE', '当前已是最新版本。');
    const from = this.update.current;
    const latest = this.update.latest;
    if (compareVersions(latest, from) <= 0) throw new CompanionError('E_UPDATE_NONE', '当前已是最新版本。');
    const zipName = this.update.zipName || `unipus-study-companion-${latest}.zip`;
    const zipPath = path.join(this.dataDir, 'updates', zipName);
    this.update.installing = true;
    try {
      await downloadReleaseZip([this.update.assetApiUrl, this.update.downloadUrl], zipPath, {
        expectedSize: this.update.assetSize || 0,
      });
      return await this.applyUpdateZip(zipPath, { from, latest });
    } catch (error) {
      if (error instanceof CompanionError) throw error;
      throw new CompanionError('E_UPDATE_INSTALL', '自动更新失败：' + (error?.message || error));
    } finally {
      this.update.installing = false;
    }
  }

  // Extract a downloaded release zip, verify it, back up the current plugin, replace files in
  // place, and schedule DSH's HMR reload. Shared by the panel update button and the AI update tool.
  async applyUpdateZip(zipPath, { from = this.update.current, latest = this.update.latest } = {}) {
    if (!zipPath || !fs.existsSync(zipPath)) throw new CompanionError('E_UPDATE_BAD_PACKAGE', '找不到更新包：' + zipPath);
    const stagingDir = path.join(this.dataDir, 'updates', `staging-${latest || 'current'}`);
    const pluginRoot = this.pluginRoot;
    fs.rmSync(stagingDir, { recursive: true, force: true });
    extractZip(zipPath, stagingDir);
    const stagedRoot = findPackageRoot(stagingDir);
    if (!stagedRoot) throw new CompanionError('E_UPDATE_BAD_PACKAGE', '更新包不完整：未找到 package.json。');
    const stagedPkg = JSON.parse(fs.readFileSync(path.join(stagedRoot, 'package.json'), 'utf8'));
    if (latest && compareVersions(stagedPkg.version, latest) !== 0) {
      throw new CompanionError('E_UPDATE_BAD_PACKAGE', '更新包版本不匹配：' + stagedPkg.version);
    }
    if (!fs.existsSync(path.join(stagedRoot, 'index.js'))) {
      throw new CompanionError('E_UPDATE_BAD_PACKAGE', '更新包不完整：缺少 index.js。');
    }
    const backupDir = path.join(this.dataDir, 'updates', `backup-${from}-${Date.now()}`);
    copyDirectory(pluginRoot, backupDir);
    const copied = copyDirectory(stagedRoot, pluginRoot);
    const version = String(stagedPkg.version || latest || '');
    this.log('updateInstalled', { version, from, files: copied });
    const reloading = this.scheduleReloadAfterUpdate();
    if (!reloading) this.log('updateRestartRequired', { version });
    return { updated: true, latest: version, from, files: copied, backup: backupDir, reloading };
  }

  // 供 DSH 工具 `unipus_update_plugin` 调用：任何对话里的 AI 都可以在用户要求时检查 GitHub 最新
  // Release、下载并用 applyUpdateZip 原地安装 + 热重载，不需要用户再点面板按钮。
  async installLatestFromRepo() {
    this.update.checkedAt = 0;
    this.update.error = null;
    await this.maybeCheckUpdate(true);
    if (this.update.error) throw new CompanionError('E_UPDATE_CHECK', '检查更新失败：' + this.update.error);
    if (!this.update.available) {
      return { updated: false, latest: this.update.latest, current: this.update.current };
    }
    return await this.installUpdate();
  }

  // 安装已经下载到本地的 release zip（例如从仓库 Release 页面下载到 Downloads 的文件）。
  async installLocalUpdateZip(zipPath) {
    if (this.update.installing) throw new CompanionError('E_UPDATE_BUSY', '已有更新正在进行，请稍候。');
    this.update.installing = true;
    try {
      const resolved = path.resolve(String(zipPath || '').trim());
      return await this.applyUpdateZip(resolved, { from: this.update.current, latest: '' });
    } catch (error) {
      if (error instanceof CompanionError) throw error;
      throw new CompanionError('E_UPDATE_INSTALL', '自动更新失败：' + (error?.message || error));
    } finally {
      this.update.installing = false;
    }
  }

  scheduleReloadAfterUpdate() {
    if (!this.reloadHook) return false;
    if (this.reloadTimer) clearTimeout(this.reloadTimer);
    this.reloadTimer = setTimeout(() => {
      this.reloadTimer = null;
      try { this.reloadHook(); } catch { /* host decides */ }
    }, 700);
    if (this.reloadTimer.unref) this.reloadTimer.unref();
    return true;
  }

  clearDshWaitTimer() {
    if (this.dshWaitTimer) {
      clearTimeout(this.dshWaitTimer);
      this.dshWaitTimer = null;
    }
  }

  pushResult(task, status, { detail = null, progress = null, kind = null } = {}) {
    const auto = this.auto;
    auto.results.push({
      taskId: task.id,
      name: task.name,
      unitLabel: task.unitLabel || '',
      unitTitle: task.unitTitle || '',
      kind: kind || auto.kind || task.kind,
      status,
      detail,
      progress,
      at: new Date().toISOString(),
    });
    if (auto.results.length > 40) auto.results.splice(0, auto.results.length - 40);
  }

  finishAutoRound() {
    const auto = this.auto;
    const counts = this.counts();
    const skipped = auto.results.filter((item) => item.status !== 'done').length;
    auto.running = false;
    auto.phase = counts.completion ? 'done' : 'finished';
    auto.endedAt = new Date().toISOString();
    auto.taskId = null;
    auto.taskName = null;
    auto.kind = null;
    auto.media = null;
    auto.detail = null;
    if (counts.completion) {
      this.markComplete();
      this.log('autoAllDone', { total: counts.requiredTotal });
    } else {
      this.log('autoRoundFinished', { done: counts.requiredDone, total: counts.requiredTotal, skipped });
    }
  }

  resumeAutoLoop() {
    const remaining = this.pendingRequired();
    if (!remaining.length) {
      this.finishAutoRound();
      return;
    }
    const auto = this.auto;
    auto.stopRequested = false;
    auto.running = true;
    auto.phase = 'starting';
    auto.taskId = null;
    auto.taskName = null;
    auto.kind = null;
    auto.media = null;
    auto.detail = null;
    auto.error = null;
    this.log('autoStarted', { count: remaining.length });
    this.launchAutoLoop();
  }

  attachSessionController(controller) {
    this.sessionController = controller || null;
  }

  recordFailure(error) {
    const failure = normalizeError(error);
    this.error = failure;
    this.log('operationFailed', { message: failure.message, code: failure.code }, 'error');
    return failure;
  }

  log(code, params = {}, tone = 'info') {
    this.logs.push({ id: this.nextLogId++, at: new Date().toISOString(), code, params, tone });
    if (this.logs.length > 60) this.logs.splice(0, this.logs.length - 60);
  }

  counts() {
    const tasks = this.active?.tasks || [];
    const required = tasks.filter((task) => task.required);
    const redo = required.filter((task) => task.needsRedo).length;
    // pass/pass2=1 即平台已记录通过；低分仅作提示，不再把已通过任务挡在完成之外。
    const done = required.filter((task) => task.complete).length;
    return {
      requiredTotal: required.length,
      requiredDone: done,
      requiredRedo: redo,
      completion: required.length > 0 && done === required.length,
    };
  }

  pendingRequired() {
    const tasks = this.active?.tasks || [];
    const fullScore = Boolean(this.autoOptions && this.autoOptions.fullScore);
    // 默认只处理未完成的必修项。未满分重做模式（auto/start 传 fullScore:true）下，
    // 已通过但得分不足 100 的计分题也会重新作答（每轮一次；未满分则 autoSkipped 防止死循环）。
    return tasks.filter((task) => {
      if (!task.required || this.autoSkipped.has(task.id)) return false;
      if (!task.complete) return true;
      return fullScore && task.kind === 'quiz' && task.graded !== false
        && task.score !== null && task.score !== undefined
        && Number.isFinite(Number(task.score)) && Number(task.score) < 100;
    });
  }

  publicAuto() {
    const auto = this.auto;
    return {
      running: Boolean(auto.running),
      phase: auto.phase,
      taskId: auto.taskId,
      taskName: auto.taskName,
      kind: auto.kind,
      startedAt: auto.startedAt,
      endedAt: auto.endedAt,
      rate: auto.rate,
      media: auto.media,
      detail: auto.detail,
      results: auto.results.slice(-12),
      pendingQuiz: auto.pendingQuiz,
      error: auto.error,
      totalPending: auto.totalPending,
    };
  }

  publicShutdown() {
    const shutdown = this.shutdown;
    const remainingSeconds = shutdown.scheduled && !shutdown.cancelled && shutdown.at
      ? Math.max(0, Math.ceil((Date.parse(shutdown.at) - Date.now()) / 1000))
      : 0;
    return { ...shutdown, remainingSeconds };
  }

  publicHours() {
    const hours = this.hours;
    const now = Date.now();
    const started = hours.startedAt ? Date.parse(hours.startedAt) : NaN;
    const ended = hours.endedAt ? Date.parse(hours.endedAt) : NaN;
    const elapsedSeconds = Number.isFinite(started)
      ? Math.max(0, Math.floor(((Number.isFinite(ended) ? ended : now) - started) / 1000))
      : hours.elapsedSeconds;
    const remainingSeconds = hours.running && hours.endsAt
      ? Math.max(0, Math.ceil((Date.parse(hours.endsAt) - now) / 1000))
      : null;
    return {
      running: Boolean(hours.running),
      phase: hours.phase,
      startedAt: hours.startedAt,
      endedAt: hours.endedAt,
      taskId: hours.taskId,
      taskName: hours.taskName,
      unitLabel: hours.unitLabel,
      path: hours.path,
      timedMinutes: hours.timedMinutes,
      endsAt: hours.endsAt,
      remainingSeconds,
      elapsedSeconds,
      activityCount: hours.activityCount,
      lastActivityAt: hours.lastActivityAt,
      idleDismissed: hours.idleDismissed,
      mediaResumed: hours.mediaResumed,
      redirectCount: hours.redirectCount,
      shutdownAfterClose: Boolean(hours.shutdownAfterClose),
      reason: hours.reason,
      detail: hours.detail,
      error: hours.error,
      shutdown: this.publicShutdown(),
    };
  }

  view() {
    const counts = this.counts();
    const currentTask = this.active?.tasks.find((task) => task.id === this.active.currentTaskId) || null;
    return {
      loggedIn: Boolean(this.auth),
      awaitingLogin: this.awaitingLogin,
      user: this.user ? { name: this.user.name || '', school: this.user.school || '', roleType: this.user.roleType ?? 0 } : null,
      courses: this.courses.map(publicCourse),
      selectedCourseId: this.selectedCourseId,
      selectedCourse: this.active
        ? { id: String(this.active.tutorial.resourcePk), name: this.active.tutorial.name }
        : null,
      tasks: (this.active?.tasks || []).map(publicTask),
      ...counts,
      currentTask: currentTask ? publicTask(currentTask) : null,
      media: this.media,
      logs: this.logs,
      busy: this.busyAction,
      error: this.error,
      browser: { running: this.browserRunning, edgeAvailable: this.edge.available },
      bootstrapped: this.bootstrapped,
      completedAt: this.completedAt,
      auto: this.publicAuto(),
      hours: this.publicHours(),
      update: this.publicUpdate(),
      ai: publicAiConfig(this.dataDir),
      stt: publicSttConfig(this.dataDir),
      dsh: {
        promptAvailable: Boolean(this.sessionController && typeof this.sessionController.prompt === 'function'),
        sessionBound: Boolean(this.dshSessionId),
      },
    };
  }

  resetAuto() {
    if (this.auto.running) this.auto.stopRequested = true;
    this.clearDshWaitTimer();
    this.auto = idleAuto();
    this.autoSkipped = new Set();
  }

  resetHours() {
    if (this.hoursTimer) {
      clearTimeout(this.hoursTimer);
      this.hoursTimer = null;
    }
    if (this.hours && this.hours.running) {
      this.hours.stopRequested = true;
      this.hours.stopReason = 'reset';
    }
    this.hours = idleHours();
    this.hoursTask = null;
  }

  clearActive() {
    this.active = null;
    this.selectedCourseId = null;
    this.media = null;
    this.completionLogged = false;
    this.completedAt = null;
    this.resetAuto();
    this.resetHours();
  }

  async loadCoursesFromSession() {
    if (!this.auth) throw new CompanionError('E_NEED_LOGIN', '请先登录 U校园。');
    const courses = await fetchCourses({ session: { loggedIn: true, auth: this.auth } });
    this.auth = courses.auth;
    this.user = courses.user;
    this.courses = courses.tutorials;
    if (this.selectedCourseId && !this.courses.some((course) => String(course.resourcePk) === this.selectedCourseId)) {
      this.clearActive();
    }
    this.log('coursesLoaded', { count: this.courses.length });
  }

  acceptSession(session) {
    this.auth = { ...session.auth };
    this.user = this.user || { name: '', school: '', roleType: session.auth.roleType };
  }

  async startLogin() {
    if (this.awaitingLogin) {
      await this.checkLogin();
      return;
    }
    this.awaitingLogin = true;
    try {
      await openTab('A', APP_HOME, { waitMs: 12000 });
      this.browserRunning = true;
    } catch (error) {
      this.awaitingLogin = false;
      throw error;
    }
    this.log('loginOpened');
    const session = await checkAppSession({ openIfNeeded: false });
    if (session.loggedIn) {
      this.awaitingLogin = false;
      this.acceptSession(session);
      this.log('loggedIn');
      await this.loadCoursesFromSession();
    } else {
      this.log('loginAwaiting');
    }
  }

  async checkLogin() {
    const session = await checkAppSession({ openIfNeeded: false });
    if (session.loggedIn) {
      this.awaitingLogin = false;
      this.acceptSession(session);
      this.browserRunning = true;
      this.log('loggedIn');
      await this.loadCoursesFromSession();
      return;
    }
    if (session.stage === 'no-tab') {
      const running = await isBrowserRunning().catch(() => false);
      this.browserRunning = running;
      if (this.awaitingLogin) {
        this.awaitingLogin = false;
        this.log('loginWindowClosed');
      }
    } else if (session.stage === 'sso-login' || session.stage === 'portal-not-app' || session.stage === 'other-page') {
      this.browserRunning = true;
    }
  }

  async refreshCourses() {
    if (!this.auth) throw new CompanionError('E_NEED_LOGIN', '请先登录 U校园。');
    const session = await checkAppSession({ openIfNeeded: true });
    if (!session.loggedIn) {
      this.auth = null;
      this.user = null;
      this.courses = [];
      this.clearActive();
      throw new CompanionError('E_NEED_LOGIN', '登录已失效，请重新登录。');
    }
    this.browserRunning = true;
    this.acceptSession(session);
    await this.loadCoursesFromSession();
  }

  async selectCourse(courseId) {
    if (!this.auth) throw new CompanionError('E_NEED_LOGIN', '请先登录 U校园。');
    const course = this.courses.find((item) => String(item.resourcePk) === String(courseId));
    if (!course) throw new CompanionError('E_COURSE_NOT_FOUND', '找不到这门课程，请刷新课程列表。');
    this.resetAuto();
    this.resetHours();
    const active = await enterTutorial(course, this.auth);
    this.active = active;
    this.selectedCourseId = String(course.resourcePk);
    this.media = null;
    this.completionLogged = false;
    this.completedAt = null;
    this.browserRunning = true;
    this.log('courseSelected', { name: course.name });
    this.afterInventory('requiredLoaded');
  }

  afterInventory(logCode) {
    const counts = this.counts();
    if (logCode) this.log(logCode, { total: counts.requiredTotal, done: counts.requiredDone });
    if (counts.completion) this.markComplete();
  }

  markComplete() {
    if (this.completionLogged) return;
    this.completionLogged = true;
    this.completedAt = new Date().toISOString();
    this.log('allDone');
  }

  async refreshProgress(quiet = false) {
    if (!this.active) throw new CompanionError('E_NO_ACTIVE', '请先选择课程并读取必修目录。');
    const before = this.counts();
    const inventory = await loadInventory(this.active);
    Object.assign(this.active, inventory);
    this.browserRunning = true;
    const counts = this.counts();
    const changed = before.requiredDone !== counts.requiredDone
      || before.requiredTotal !== counts.requiredTotal
      || before.completion !== counts.completion;
    if (!quiet || changed) {
      this.log('progressRefreshed', { done: counts.requiredDone, total: counts.requiredTotal });
    }
    if (counts.completion) this.markComplete();
    else {
      this.completionLogged = false;
      this.completedAt = null;
    }
    if (counts.completion) {
      this.active.currentTaskId = null;
      this.media = null;
    }
    if (this.active.currentTaskId && !this.active.tasks.some((task) => task.id === this.active.currentTaskId)) {
      this.active.currentTaskId = null;
      this.media = null;
    }
  }

  async openTask(taskId) {
    if (!this.active) throw new CompanionError('E_NO_ACTIVE', '请先选择课程并读取必修目录。');
    const task = this.active.tasks.find((item) => String(item.id) === String(taskId));
    if (!task) throw new CompanionError('E_TASK_NOT_FOUND', '找不到这项任务，请刷新进度后重试。');
    if (task.complete) {
      throw new CompanionError('E_TASK_DONE', '这项必修内容已经完成，不会再次进入。');
    }
    if (task.kind === 'vocab-practice') {
      throw new CompanionError('E_VOCAB_PRACTICE_MOBILE', '词汇学练没有电脑端页面，请点击“开始自动学习”由插件自动完成。');
    }
    await openLeaf(this.active, task);
    this.active.currentTaskId = task.id;
    this.media = null;
    this.browserRunning = true;
    this.log('taskOpened', { name: task.name });
  }

  async openNext() {
    if (!this.active) throw new CompanionError('E_NO_ACTIVE', '请先选择课程并读取必修目录。');
    const next = this.pendingRequired()[0];
    if (!next) throw new CompanionError('E_ALL_DONE', '已没有待完成的必修内容。');
    await this.openTask(next.id);
  }

  async updateMedia() {
    if (!this.active) {
      this.media = null;
      return;
    }
    const snapshot = await readMediaState();
    if (!snapshot) {
      this.media = null;
      if (!this.auto.running) this.active.currentTaskId = null;
      return;
    }
    const hash = snapshot.hash;
    let match = null;
    if (typeof hash === 'string' && hash.includes('/courseware/')) {
      const rawTail = hash.split('/courseware/').pop().split(/[?#]/)[0];
      const candidates = new Set([rawTail]);
      try { candidates.add(decodeURIComponent(rawTail)); } catch {}
      match = this.active.tasks.find((task) => candidates.has(task.path)) || null;
    }
    if (match) this.active.currentTaskId = match.id;
    else if (!this.auto.running) this.active.currentTaskId = null;
    this.media = match ? snapshot : null;
  }

  async transcribeSnapshot(snapshot) {
    const cfg = sttConfig(this.dataDir);
    if (!sttConfigured(cfg)) return '';
    const idx = snapshot?.primaryMediaIndex;
    const media = idx >= 0 ? snapshot?.media?.[idx] : null;
    if (!media || media.tag !== 'audio' || !media.src) return '';
    const result = await transcribeUrl(media.src, { config: cfg, cacheDir: path.join(this.dataDir, 'transcripts') });
    return result.text || '';
  }

  async verifyTaskOutcome(task, extra = {}) {
    let leaf = null;
    try { leaf = await refreshTaskProgress(this.active, task); } catch {}
    this.browserRunning = true;
    const progress = { pass: task.pass, pass2: task.pass2, duration: task.duration };
    let score = null;
    if (extra.score !== undefined && extra.score !== null && Number.isFinite(Number(extra.score))) score = Number(extra.score);
    if (score === null && task.score !== null && task.score !== undefined && Number.isFinite(Number(task.score))) score = Number(task.score);
    const leafScore = leaf?.state?.score ?? leaf?.state?.score2 ?? leaf?.score ?? leaf?.score2;
    if (score === null && leafScore !== undefined && leafScore !== null && Number.isFinite(Number(leafScore))) score = Number(leafScore);
    if (score !== null) {
      progress.score = score;
      if (task.kind === 'quiz') {
        task.score = score;
        if (this.active) {
          this.active.scoreCache = this.active.scoreCache || {};
          const previous = this.active.scoreCache[task.id] || {};
          this.active.scoreCache[task.id] = { ...previous, score, at: Date.now() };
        }
      }
    }
    if (extra.scoreText) progress.scoreText = String(extra.scoreText);
    if (extra.submittedAtText) progress.submittedAtText = String(extra.submittedAtText);
    if (task.kind === 'quiz' && task.complete && score !== null) task.needsRedo = shouldRedoTask(task);
    const counts = this.counts();
    if (task.complete) {
      this.log('progressRefreshed', { done: counts.requiredDone, total: counts.requiredTotal });
      // 低分仅提示，不再返回 redo-needed：已通过任务重复作答会被平台计 0 分，
      // 重新排队反而造成“0 分需重做 → 再次作答”的循环。
      if (task.needsRedo) this.log('autoRedoNeeded', { name: task.name, score });
      if (counts.completion) this.markComplete();
      return { status: 'done', progress };
    }
    return { status: 'verify-needed', progress: leaf ? progress : null };
  }

  submittedScore(resultSnapshot) {
    const result = resultSnapshot?.result || null;
    if (!result) return {};
    return {
      score: result.score ?? null,
      scoreText: result.scoreText || '',
      submittedAtText: result.submittedAtText || '',
    };
  }

  launchAutoLoop() {
    const auto = this.auto;
    this.autoLoop = this.runAutoLoop().catch((error) => {
      const failure = normalizeError(error);
      auto.phase = 'failed';
      auto.error = failure;
      auto.running = false;
      auto.endedAt = new Date().toISOString();
      this.error = failure;
      this.log('operationFailed', { message: failure.message, code: failure.code }, 'error');
    });
  }

  async startAuto(payload = {}) {
    if (!this.active) throw new CompanionError('E_NO_ACTIVE', '请先选择课程并读取必修目录。');
    if (this.hours.running) throw new CompanionError('E_HOURS_BUSY', '刷课时正在进行，请先停止。');
    if (this.auto.running) return;
    const inventory = await loadInventory(this.active);
    Object.assign(this.active, inventory);
    this.browserRunning = true;
    this.autoSkipped = new Set();
    // 未满分重做模式需在 pendingRequired() 之前生效（该函数依据 autoOptions.fullScore 决定
    // 是否把“已通过但未满分”的计分题也放进队列）。
    this.autoOptions = { ...this.autoOptions, fullScore: payload.fullScore === true };
    const pending = this.pendingRequired();
    const counts = this.counts();
    if (!pending.length) {
      const auto = idleAuto();
      auto.phase = counts.completion ? 'done' : 'idle';
      auto.endedAt = new Date().toISOString();
      this.auto = auto;
      if (counts.completion) {
        this.markComplete();
        this.log('allDone');
      }
      return;
    }
    const rateRaw = Number(payload.rate);
    const mediaTimeoutRaw = Number(payload.mediaTimeoutMs);
    const studyRaw = Number(payload.studySeconds);
    const dshTimeoutRaw = Number(payload.dshTimeoutMs);
    this.autoOptions = {
      mediaTimeoutMs: Number.isFinite(mediaTimeoutRaw) && mediaTimeoutRaw >= 30000 ? Math.min(mediaTimeoutRaw, 3600000) : 900000,
      studySeconds: Number.isFinite(studyRaw) && studyRaw > 0 ? Math.min(studyRaw, 1800) : null,
      dshTimeoutMs: Number.isFinite(dshTimeoutRaw) && dshTimeoutRaw >= 30000 ? Math.min(dshTimeoutRaw, 1800000) : 300000,
      useAi: payload.useAi !== false,
      // 未满分重做模式：已通过但得分不足 100 的计分题重新作答一次。
      fullScore: payload.fullScore === true,
    };
    const auto = idleAuto();
    auto.running = true;
    auto.phase = 'starting';
    auto.startedAt = new Date().toISOString();
    auto.totalPending = pending.length;
    auto.rate = Number.isFinite(rateRaw) && rateRaw > 0 ? Math.min(3, Math.max(0.5, rateRaw)) : 2;
    this.auto = auto;
    this.log('autoStarted', { count: pending.length });
    this.launchAutoLoop();
  }

  async runAutoLoop() {
    const auto = this.auto;
    while (!auto.stopRequested) {
      const pending = this.pendingRequired();
      if (!pending.length) {
        if (this.auto === auto) this.finishAutoRound();
        return;
      }
      const task = pending[0];
      auto.taskId = task.id;
      auto.taskName = task.name;
      auto.kind = task.kind;
      auto.phase = 'opening';
      auto.media = null;
      auto.detail = null;
      this.log('autoTaskStarted', { name: task.name });

      // Re-check the single task before opening it: if it was completed elsewhere,
      // skip it instead of jumping to (and replaying) an already finished video.
      // 已通过的任务（含低分）一律不再重新作答：平台对重复提交会计 0 分。
      try { await refreshTaskProgress(this.active, task); } catch {}
      const fullScoreRedo = Boolean(this.autoOptions.fullScore) && task.kind === 'quiz' && task.complete
        && task.graded !== false && task.score !== null && task.score !== undefined
        && Number.isFinite(Number(task.score)) && Number(task.score) < 100;
      if (task.complete && !fullScoreRedo) {
        this.pushResult(task, 'done', { progress: { pass: task.pass, pass2: task.pass2, duration: task.duration, score: task.score } });
        this.log('autoTaskDone', { name: task.name });
        if (task.needsRedo) this.log('autoRedoNeeded', { name: task.name, score: task.score ?? '' });
        continue;
      }

      if (task.kind === 'vocab-practice') {
        auto.kind = task.kind;
        auto.phase = 'vocab-practice';
        auto.detail = null;
        this.log('autoVocabPractice', { name: task.name });
        let outcome;
        try {
          const result = await completeVocabPractice(this.active, task, { shouldStop: () => auto.stopRequested });
          if (result?.stopped) outcome = { status: 'stopped' };
          else outcome = await this.verifyTaskOutcome(task, { score: result.score });
        } catch (error) {
          outcome = { status: 'error', detail: normalizeError(error) };
        }
        this.pushResult(task, outcome.status, { detail: outcome.detail ?? null, progress: outcome.progress ?? null, kind: task.kind });
        if (outcome.status === 'stopped') {
          auto.phase = 'stopped';
          auto.running = false;
          auto.endedAt = new Date().toISOString();
          auto.taskId = null;
          auto.taskName = null;
          auto.kind = null;
          auto.detail = null;
          this.log('autoStopped');
          return;
        }
        if (outcome.status === 'done') {
          this.log('autoTaskDone', { name: task.name });
          await humanPause(2000, 2500);
          continue;
        }
        this.autoSkipped.add(task.id);
        if (outcome.status === 'verify-needed') {
          this.log('autoTaskVerifyNeeded', { name: task.name, status: outcome.status });
          continue;
        }
        this.log('autoTaskError', { name: task.name, message: outcome.detail?.message || String(outcome.detail || outcome.status) });
        continue;
      }

      let opened;
      try {
        opened = await openLeafWithCdp(this.active, task);
      } catch (error) {
        const failure = normalizeError(error);
        this.autoSkipped.add(task.id);
        this.pushResult(task, 'error', { detail: failure, kind: task.kind });
        this.log('autoTaskError', { name: task.name, message: failure.message });
        continue;
      }
      const { cdp, snapshot, kind } = opened;
      let outcome = null;
      try {
        auto.kind = kind;
        this.active.currentTaskId = task.id;
        if (kind === 'video' || kind === 'reading-audio') {
          auto.phase = 'watching';
          this.log('autoWatching', { name: task.name, kind });
          const result = await watchMedia(cdp, {
            rate: auto.rate,
            timeoutMs: this.autoOptions.mediaTimeoutMs,
            expectedPath: task.path,
            shouldStop: () => auto.stopRequested,
            onTick: (media) => { auto.media = publicMedia(media); },
            onResume: (media) => {
              auto.media = publicMedia(media) || auto.media;
              this.log('autoMediaResumed', { name: task.name });
            },
          });
          auto.media = publicMedia(result.media) || auto.media;
          if (auto.stopRequested) outcome = { status: 'stopped' };
          else if (!result.ended) {
            outcome = {
              status: 'error',
              detail: result.reason === 'task-redirected'
                ? { code: 'E_TASK_REDIRECTED', message: '学习页面跳转到了其他任务，已停止以免播放错误视频。', detail: { expected: result.expectedPath, actual: result.actualPath } }
                : result.timedOut
                  ? { code: 'E_MEDIA_TIMEOUT', message: '媒体播放超时' }
                  : { code: 'E_MEDIA_STALLED', message: '媒体播放卡住' + (result.reason ? '：' + result.reason : '') },
            };
          } else outcome = await this.verifyTaskOutcome(task);
        } else if (kind === 'reading') {
          auto.phase = 'reading';
          this.log('autoReading', { name: task.name });
          const pureReading = /^rich-text-read$/i.test(task.base || '') || /^interaction$/i.test(task.tab || '');
          const result = await dwellReading(cdp, {
            // Reading in detail 需要约 3 分钟驻留（30 秒实测不够，平台不会标记完成）
            seconds: this.autoOptions.studySeconds ?? (pureReading ? 180 : undefined),
            expectedPath: task.path,
            shouldStop: () => auto.stopRequested,
            onTick: (info) => { auto.detail = { elapsedSeconds: Math.floor(info.elapsedMs / 1000), totalSeconds: info.seconds }; },
          });
          if (result.redirected) {
            outcome = { status: 'error', detail: { code: 'E_TASK_REDIRECTED', message: '学习页面跳转到了其他任务，已停止以免处理错误内容。', detail: { expected: result.expectedPath, actual: result.actualPath } } };
          } else if (auto.stopRequested) outcome = { status: 'stopped' };
          else outcome = await this.verifyTaskOutcome(task);
        } else if (kind === 'vocabulary') {
          auto.phase = 'reading';
          this.log('autoVocabulary', { name: task.name });
          const result = await traverseVocabulary(cdp, {
            expectedPath: task.path,
            shouldStop: () => auto.stopRequested,
            onTick: (info) => { auto.detail = { ratio: info.ratio, clicks: info.clicks, elapsedSeconds: Math.floor(info.elapsedMs / 1000) }; },
          });
          if (result.redirected) {
            outcome = { status: 'error', detail: { code: 'E_TASK_REDIRECTED', message: '学习页面跳转到了其他任务，已停止以免处理错误内容。', detail: { expected: result.expectedPath, actual: result.actualPath } } };
          } else if (auto.stopRequested) outcome = { status: 'stopped' };
          else if (result.unsupported) outcome = { status: 'manual-or-unsupported' };
          else if (!result.ok) {
            outcome = { status: 'error', detail: { code: 'E_VOCAB_STALLED', message: '词汇卡片未能自动浏览完成' + (result.error ? '：' + result.error : '') } };
          } else {
            outcome = await this.verifyTaskOutcome(task);
            // 平台对词汇卡片的完成记录有延迟（实测点完最后一下后约 3–10 秒才 pass=1），
            // 完成后最多再等 20 秒复查进度，避免被误判为未完成而跳过。
            for (let attempt = 0; outcome.status !== 'done' && attempt < 10 && !auto.stopRequested; attempt++) {
              await new Promise((resolve) => setTimeout(resolve, 2000));
              outcome = await this.verifyTaskOutcome(task);
            }
          }
        } else if (kind === 'quiz') {
          auto.phase = 'quiz';
          this.log('autoQuiz', { name: task.name });
          const cfg = aiConfig(this.dataDir);
          if (this.autoOptions.useAi && aiConfigured(cfg)) {
            auto.phase = 'solving';
            let transcript = '';
            try {
              transcript = await this.transcribeSnapshot(snapshot);
            } catch (error) {
              const failure = normalizeError(error);
              this.log('autoSttFailed', { message: failure.message });
            }
            const answers = await solveWithAI(snapshot, {
              config: cfg,
              context: { taskTitle: task.title || task.name, base: task.base, transcript },
            });
            const applied = await applyAnswers(cdp, snapshot, answers);
            if (!applied.ok) {
              const missing = applied.missing || [];
              outcome = {
                status: 'error',
                detail: {
                  code: 'E_APPLY_INCOMPLETE',
                  message: '答案未能全部填入' + (missing.length ? '：缺少 ' + missing.join(', ') : ''),
                },
              };
            } else {
              auto.phase = 'submitting';
              const submitted = await submitCurrent(cdp, { confirm: true, waitMs: 6000 });
              if (!submitted.ok) {
                outcome = { status: 'error', detail: { code: 'E_SUBMIT_FAILED', message: '未能提交当前练习' + (submitted.error ? '：' + submitted.error : '') } };
              } else outcome = await this.verifyTaskOutcome(task, this.submittedScore(submitted.after));
            }
          } else {
            const pending = {
              taskId: task.id,
              taskName: task.name,
              title: task.title || task.name,
              base: task.base,
              tab: task.tab || '',
              unitLabel: task.unitLabel || '',
              unitTitle: task.unitTitle || '',
              snapshot: publicQuizSnapshot(snapshot),
              createdAt: new Date().toISOString(),
              askedDsh: false,
            };
            auto.pendingQuiz = pending;
            auto.phase = 'needs-answer';
            auto.running = false;
            this.log('autoNeedsAnswer', { name: task.name });
            await this.askDshForQuiz(pending, snapshot, task);
            return;
          }
        } else {
          this.autoSkipped.add(task.id);
          outcome = kind === 'mobile'
            ? { status: 'mobile-skipped', detail: { code: 'E_MOBILE_ONLY', message: '该题需在手机端作答，已跳过' } }
            : { status: 'manual-or-unsupported' };
        }
      } catch (error) {
        outcome = { status: 'error', detail: normalizeError(error) };
      } finally {
        cdp.close();
      }
      if (!outcome) outcome = { status: 'error', detail: { code: 'E_TASK_RESULT', message: '任务未返回结果' } };
      this.pushResult(task, outcome.status, { detail: outcome.detail ?? null, progress: outcome.progress ?? null, kind: auto.kind });

      if (outcome.status === 'stopped') {
        auto.phase = 'stopped';
        auto.running = false;
        auto.endedAt = new Date().toISOString();
        auto.taskId = null;
        auto.taskName = null;
        auto.kind = null;
        auto.media = null;
        auto.detail = null;
        this.log('autoStopped');
        return;
      }
      if (outcome.status === 'mobile-skipped') {
        this.log('autoMobileSkipped', { name: task.name });
        continue;
      }
      if (outcome.status === 'manual-or-unsupported') {
        this.log('autoManualSkipped', { name: task.name });
        continue;
      }
      if (outcome.status === 'done') {
        if (this.autoOptions.fullScore && task.kind === 'quiz' && task.complete
            && task.score !== null && task.score !== undefined
            && Number.isFinite(Number(task.score)) && Number(task.score) < 100) {
          // 未满分重做后仍未满分：跳过该题，避免无限重试（题已通过，不阻塞其他题）。
          this.autoSkipped.add(task.id);
          this.log('autoFullScoreMissed', { name: task.name, score: task.score });
        } else {
          this.log('autoTaskDone', { name: task.name });
        }
        continue;
      }
      // Never stall the queue: mark this point as handled and move on, regardless of whether
      // the platform marked it complete or the step failed.
      this.autoSkipped.add(task.id);
      if (outcome.status === 'verify-needed') {
        this.log('autoTaskVerifyNeeded', { name: task.name, status: outcome.status });
        continue;
      }
      const message = outcome.detail?.message || String(outcome.detail || outcome.status);
      this.log('autoTaskError', { name: task.name, message });
      continue;
    }
    if (this.auto === auto) {
      auto.phase = 'stopped';
      auto.running = false;
      auto.endedAt = new Date().toISOString();
      auto.taskId = null;
      auto.taskName = null;
      auto.kind = null;
      auto.media = null;
      auto.detail = null;
      this.log('autoStopped');
    }
  }

  stopAuto() {
    const auto = this.auto;
    if (!auto) return;
    if (!auto.running) {
      if (auto.phase === 'needs-answer' || auto.phase === 'dsh-waiting') {
        this.clearDshWaitTimer();
        auto.pendingQuiz = null;
        auto.phase = 'stopped';
        auto.endedAt = new Date().toISOString();
        auto.taskId = null;
        auto.taskName = null;
        auto.kind = null;
        this.log('autoStopped');
      }
      return;
    }
    if (!auto.stopRequested) {
      auto.stopRequested = true;
      this.log('autoStopping');
    }
  }

  hoursActivityDelay() {
    const fixed = Number(this.hoursOptions?.activityIntervalMs);
    if (Number.isFinite(fixed) && fixed >= 1000) return Math.min(fixed, 120000);
    return 20000 + Math.floor(Math.random() * 20000);
  }

  async startHours(payload = {}) {
    if (!this.active) throw new CompanionError('E_NO_ACTIVE', '请先选择课程并读取必修目录。');
    if (this.auto.running) throw new CompanionError('E_AUTO_BUSY', '自动学习正在进行，请先停止或等待完成。');
    if (this.hours.running) return;
    const task = pickRandomHoursTask(this.active.tasks || []);
    if (!task) throw new CompanionError('E_HOURS_NO_TASK', '当前课程没有可用于刷课时的必修页面。');
    let minutes = null;
    const rawMinutes = payload.minutes ?? payload.durationMinutes;
    if (rawMinutes !== undefined && rawMinutes !== null && rawMinutes !== '') {
      const value = Number(rawMinutes);
      if (!Number.isFinite(value) || value <= 0) {
        throw new CompanionError('E_HOURS_INVALID', '定时关闭时间需为大于 0 的分钟数。');
      }
      minutes = Math.min(1440, Math.max(1, value));
    }
    if (this.shutdown.scheduled && !this.shutdown.cancelled) {
      const cancelled = cancelSystemShutdown();
      if (!cancelled.ok) {
        const failure = { code: 'E_SHUTDOWN_CANCEL_FAILED', message: '取消关机失败：' + (cancelled.error || '请立即在系统中手动取消关机。') };
        this.shutdown = { ...this.shutdown, error: failure };
        throw new CompanionError('E_SHUTDOWN_CANCEL_FAILED', failure.message);
      }
      this.shutdown = { ...idleShutdown(), cancelled: true };
      this.log('hoursShutdownCancelled');
    } else {
      this.shutdown = idleShutdown();
    }
    const intervalRaw = Number(payload.activityIntervalMs);
    this.hoursOptions = {
      activityIntervalMs: Number.isFinite(intervalRaw) && intervalRaw >= 1000 ? Math.min(intervalRaw, 120000) : null,
    };
    const hours = idleHours();
    hours.running = true;
    hours.phase = 'starting';
    hours.startedAt = new Date().toISOString();
    hours.timedMinutes = minutes;
    hours.endsAt = minutes ? new Date(Date.now() + minutes * 60000).toISOString() : null;
    hours.shutdownAfterClose = Boolean(payload.shutdown);
    hours.taskId = task.id;
    hours.taskName = task.name;
    hours.unitLabel = task.unitLabel || '';
    hours.path = task.path;
    this.hours = hours;
    this.hoursTask = task;
    this.active.currentTaskId = task.id;
    this.browserRunning = true;
    if (minutes) {
      this.hoursTimer = setTimeout(() => {
        this.hoursTimer = null;
        this.stopHours('timer');
      }, minutes * 60000);
      if (typeof this.hoursTimer.unref === 'function') this.hoursTimer.unref();
    }
    this.log('hoursStarted', { name: task.name, unit: task.unitLabel || '', minutes: minutes || '' });
    this.hoursLoop = this.runHoursLoop(hours, task).catch((error) => {
      const failure = normalizeError(error);
      hours.error = failure;
      this.log('hoursTaskError', { message: failure.message }, 'error');
      this.finishHours(hours, 'error');
    });
  }

  async runHoursLoop(hours, task) {
    let cdp = null;
    try {
      const opened = await openLeafWithCdp(this.active, task);
      if (this.hours !== hours || hours.stopRequested || hours.finished) {
        opened.cdp.close();
        return;
      }
      cdp = opened.cdp;
      hours.phase = 'running';
      let nextActivityAt = Date.now() + this.hoursActivityDelay();
      let lastCheckAt = Date.now();
      while (!hours.stopRequested && !hours.finished && this.hours === hours) {
        const now = Date.now();
        if (hours.endsAt && now >= Date.parse(hours.endsAt)) {
          this.finishHours(hours, 'timer');
          return;
        }
        if (now >= nextActivityAt) {
          try {
            const pulse = await hoursActivityPulse(cdp);
            hours.activityCount += 1;
            hours.lastActivityAt = new Date().toISOString();
            if (pulse.idleDismissed) {
              hours.idleDismissed += 1;
              this.log('hoursIdleDismissed', { name: task.name });
            }
            if (pulse.mediaResumed) {
              hours.mediaResumed += 1;
              this.log('hoursMediaResumed', { name: task.name });
            }
          } catch (error) {
            const failure = normalizeError(error);
            hours.detail = { ...(hours.detail || {}), lastActivityError: failure.message };
          }
          nextActivityAt = Date.now() + this.hoursActivityDelay();
        }
        if (Date.now() - lastCheckAt >= 5000) {
          lastCheckAt = Date.now();
          const actual = await callPlayer(cdp, 'leafPath').catch(() => '');
          if (actual !== task.path) {
            hours.redirectCount += 1;
            this.log('hoursPageRestored', { name: task.name });
            try { cdp.close(); } catch {}
            cdp = null;
            const reopened = await openLeafWithCdp(this.active, task);
            if (this.hours !== hours || hours.stopRequested || hours.finished) {
              reopened.cdp.close();
              return;
            }
            cdp = reopened.cdp;
          }
        }
        await sleep(1000);
      }
    } catch (error) {
      const failure = normalizeError(error);
      hours.error = failure;
      this.log('hoursTaskError', { message: failure.message }, 'error');
    } finally {
      if (cdp) { try { cdp.close(); } catch {} }
      if (this.hours === hours && !hours.finished) {
        this.finishHours(hours, hours.stopRequested ? (hours.stopReason || 'manual') : (hours.error ? 'error' : 'finished'));
      }
    }
  }

  stopHours(reason = 'manual') {
    const hours = this.hours;
    if (!hours || hours.finished || !hours.running) return;
    if (!hours.stopRequested) {
      hours.stopRequested = true;
      hours.stopReason = reason;
      hours.phase = 'stopping';
      this.log('hoursStopping');
    }
  }

  finishHours(hours, reason = 'manual') {
    if (!hours || hours.finished) return;
    hours.finished = true;
    hours.running = false;
    hours.stopRequested = true;
    hours.reason = reason;
    hours.endedAt = new Date().toISOString();
    const elapsed = hours.startedAt
      ? Math.max(0, Math.floor((Date.now() - Date.parse(hours.startedAt)) / 1000))
      : hours.elapsedSeconds;
    hours.elapsedSeconds = elapsed;
    if (this.hours === hours) {
      if (this.hoursTimer) {
        clearTimeout(this.hoursTimer);
        this.hoursTimer = null;
      }
      this.hoursTask = null;
    }
    hours.phase = reason === 'timer' ? 'finished' : reason === 'error' ? 'failed' : 'stopped';
    if (reason === 'timer') this.log('hoursTimerFinished', { elapsed: formatSpan(elapsed) });
    else if (reason !== 'error') this.log('hoursStopped', { elapsed: formatSpan(elapsed) });
    if (hours.shutdownAfterClose && !['error', 'dispose', 'reset'].includes(reason)) {
      this.scheduleShutdown(reason);
    }
  }

  scheduleShutdown(reason = 'hours') {
    const seconds = SHUTDOWN_DELAY_SECONDS;
    const result = scheduleSystemShutdown({ seconds });
    if (result.ok) {
      this.shutdown = {
        scheduled: true,
        cancelled: false,
        at: new Date(Date.now() + seconds * 1000).toISOString(),
        seconds,
        remainingSeconds: seconds,
        reason,
        error: null,
      };
      this.log('hoursShutdownScheduled', { seconds });
      return;
    }
    const failure = {
      code: result.skipped ? 'E_SHUTDOWN_DISABLED' : 'E_SHUTDOWN_FAILED',
      message: result.skipped ? '系统关机已禁用' : (result.error || '无法安排系统关机'),
    };
    this.shutdown = { ...idleShutdown(), reason, error: failure };
    this.error = failure;
    this.log('operationFailed', { message: failure.message, code: failure.code }, 'error');
  }

  cancelShutdown() {
    const had = this.shutdown.scheduled && !this.shutdown.cancelled;
    if (!had) {
      this.shutdown = { ...idleShutdown(), cancelled: true };
      return;
    }
    const result = cancelSystemShutdown();
    if (!result.ok) {
      const failure = { code: 'E_SHUTDOWN_CANCEL_FAILED', message: '取消关机失败：' + (result.error || '请立即在系统中手动取消关机。') };
      this.shutdown = { ...this.shutdown, error: failure };
      throw new CompanionError('E_SHUTDOWN_CANCEL_FAILED', failure.message);
    }
    this.shutdown = { ...idleShutdown(), cancelled: true };
    this.log('hoursShutdownCancelled');
  }

  async askDshForQuiz(pending, snapshot, task) {
    if (!this.sessionController || typeof this.sessionController.prompt !== 'function') {
      this.log('autoDshUnavailable', { reason: 'no-session-controller' });
      return;
    }
    if (!this.dshSessionId) {
      this.log('autoDshUnavailable', { reason: 'no-session-id' });
      return;
    }
    let transcript = '';
    try {
      transcript = await this.transcribeSnapshot(snapshot);
    } catch (error) {
      const failure = normalizeError(error);
      this.log('autoSttFailed', { message: failure.message });
    }
    if (this.auto.pendingQuiz !== pending) return;
    const text = formatQuizPrompt(pending, transcript);
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 20000);
      try {
        await this.sessionController.prompt({
          requestId: randomUUID(),
          sessionId: this.dshSessionId,
          mode: 'queue',
          content: [{ type: 'text', text }],
        }, controller.signal);
      } finally {
        clearTimeout(timer);
      }
      if (this.auto.pendingQuiz !== pending) return;
      pending.askedDsh = true;
      this.auto.phase = 'dsh-waiting';
      this.log('autoDshAsked', { name: task.name });
      this.armDshWaitTimer(pending, task);
    } catch (error) {
      const failure = normalizeError(error);
      pending.askedDsh = false;
      this.log('autoDshPromptFailed', { message: failure.message });
    }
  }

  armDshWaitTimer(pending, task) {
    this.clearDshWaitTimer();
    const timeoutMs = this.autoOptions.dshTimeoutMs || 300000;
    const timer = setTimeout(() => {
      this.dshWaitTimer = null;
      if (this.auto.pendingQuiz !== pending || this.auto.phase !== 'dsh-waiting') return;
      const failure = { code: 'E_DSH_TIMEOUT', message: '等待 DSH AI 作答超时' };
      this.autoSkipped.add(task.id);
      this.auto.pendingQuiz = null;
      this.pushResult(task, 'error', { detail: failure, kind: 'quiz' });
      this.log('autoTaskError', { name: task.name, message: failure.message });
      this.resumeAutoLoop();
    }, timeoutMs);
    if (typeof timer.unref === 'function') timer.unref();
    this.dshWaitTimer = timer;
  }

  normalizeAnswersInput(answers) {
    let value = answers;
    if (typeof value === 'string') {
      try { value = JSON.parse(value); } catch {
        throw new CompanionError('E_ANSWER_SHAPE', '答案格式不正确，应为 {"choice-1":"A","blank-1":"..."}。');
      }
    }
    if (value && typeof value === 'object' && !Array.isArray(value) && value.answers && typeof value.answers === 'object') {
      value = value.answers;
    }
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new CompanionError('E_ANSWER_SHAPE', '答案格式不正确，应为 {"choice-1":"A","blank-1":"..."}。');
    }
    return value;
  }

  async answerQuiz(payload = {}) {
    const answers = this.normalizeAnswersInput(payload.answers);
    return this.submitQuizAnswers(answers, { source: 'panel' });
  }

  /**
   * Shared fill/submit/verify path used by the panel's answer box and the DSH
   * `unipus_answer_quiz` tool. Only required tasks are present in active.tasks.
   */
  async submitQuizAnswers(rawAnswers, meta = {}) {
    if (this.quizBusy) throw new CompanionError('E_QUIZ_BUSY', '正在处理答案，请稍候。');
    const pending = this.auto?.pendingQuiz;
    if (!pending) throw new CompanionError('E_NO_QUIZ', '当前没有等待作答的题目。');
    if (meta.sessionId && this.dshSessionId && String(meta.sessionId) !== String(this.dshSessionId)) {
      throw new CompanionError('E_QUIZ_SESSION', '当前会话不是发起自动学习的会话。');
    }
    const task = (this.active?.tasks || []).find((item) => item.id === pending.taskId);
    if (!task) throw new CompanionError('E_TASK_NOT_FOUND', '找不到这项任务，请刷新进度后重试。');
    const answers = this.normalizeAnswersInput(rawAnswers);
    this.error = null;
    this.clearDshWaitTimer();
    this.quizBusy = true;
    const previousPhase = this.auto.phase === 'dsh-waiting' ? 'dsh-waiting' : 'needs-answer';
    this.auto.phase = 'submitting';
    this.auto.taskId = task.id;
    this.auto.taskName = task.name;
    this.auto.kind = 'quiz';
    try {
      const opened = await openLeafWithCdp(this.active, task);
      const { cdp, snapshot } = opened;
      try {
        if (!snapshot || (!(snapshot.choices?.length) && !(snapshot.blanks?.length))) {
          pending.snapshot = publicQuizSnapshot(snapshot || {});
          throw new CompanionError('E_ANSWER_SHAPE', '当前页面没有可填写的题目。');
        }
        const applied = await applyAnswers(cdp, snapshot, answers);
        if (!applied.ok) {
          pending.snapshot = publicQuizSnapshot(snapshot);
          throw new CompanionError('E_APPLY_INCOMPLETE', '有题目未能成功填入，请检查答案后重试。');
        }
        const submitted = await submitCurrent(cdp, { confirm: true, waitMs: 6000 });
        if (!submitted.ok) throw new CompanionError('E_SUBMIT_FAILED', '未能提交当前练习。', submitted.error || '');
        const outcome = await this.verifyTaskOutcome(task, this.submittedScore(submitted.after));
        pending.snapshot = publicQuizSnapshot(snapshot);
        this.auto.pendingQuiz = null;
        this.pushResult(task, outcome.status, { detail: outcome.detail ?? null, progress: outcome.progress ?? null, kind: 'quiz' });
        if (outcome.status === 'done') {
          if (this.autoOptions.fullScore && task.kind === 'quiz' && task.complete
              && task.score !== null && task.score !== undefined
              && Number.isFinite(Number(task.score)) && Number(task.score) < 100) {
            // 未满分重做后仍未满分：标记跳过，防止 DSH 桥接路径无限重发同一题。
            this.autoSkipped.add(task.id);
            this.log('autoFullScoreMissed', { name: task.name, score: task.score });
          } else {
            this.log('autoTaskDone', { name: task.name });
          }
        } else if (outcome.status === 'redo-needed') {
          this.autoSkipped.add(task.id);
          this.log('autoRedoNeeded', { name: task.name, score: outcome.progress?.score ?? task.score ?? '' });
        } else {
          // Submitted but not marked complete: mark it handled and keep moving.
          this.autoSkipped.add(task.id);
          this.log('autoTaskVerifyNeeded', { name: task.name, status: outcome.status });
        }
        this.resumeAutoLoop();
        return outcome;
      } finally {
        cdp.close();
      }
    } catch (error) {
      const failure = normalizeError(error);
      const validation = ['E_ANSWER_SHAPE', 'E_QUIZ_BUSY', 'E_QUIZ_SESSION', 'E_TASK_NOT_FOUND', 'E_NO_QUIZ'].includes(failure.code);
      if (this.auto.pendingQuiz === pending) {
        if (validation) {
          this.auto.phase = previousPhase;
          if (previousPhase === 'dsh-waiting') this.armDshWaitTimer(pending, task);
        } else {
          this.autoSkipped.add(task.id);
          this.auto.pendingQuiz = null;
          this.pushResult(task, 'error', { detail: failure, kind: 'quiz' });
          this.log('autoTaskError', { name: task.name, message: failure.message });
          this.resumeAutoLoop();
        }
      }
      throw error;
    } finally {
      this.quizBusy = false;
    }
  }

  async closeManagedBrowser() {
    if (this.hours.running) {
      this.hours.stopRequested = true;
      this.hours.stopReason = 'browser-close';
      this.finishHours(this.hours, 'browser-close');
    }
    this.resetAuto();
    await closeBrowser();
    this.browserRunning = false;
    this.auth = null;
    this.user = null;
    this.courses = [];
    this.awaitingLogin = false;
    this.error = null;
    this.clearActive();
    this.log('browserClosed');
  }

  async bootstrap() {
    this.bootstrapped = true;
    const status = await browserStatus({ launch: false });
    this.browserRunning = Boolean(status.running);
    if (!status.running) return;
    const session = await checkAppSession({ openIfNeeded: true });
    if (!session.loggedIn) return;
    this.acceptSession(session);
    this.log('sessionRestored');
    await this.loadCoursesFromSession();
  }

  runBootstrapOnce() {
    if (this.bootstrapped) return Promise.resolve();
    const task = this.queue.then(async () => {
      if (this.bootstrapped) return;
      this.busyAction = 'bootstrap';
      let failure = null;
      try { await this.bootstrap(); } catch (error) {
        failure = normalizeError(error);
        this.error = failure;
        this.log('operationFailed', { message: failure.message, code: failure.code }, 'error');
      } finally {
        this.busyAction = null;
      }
      return failure;
    });
    this.queue = task.catch(() => {});
    return task;
  }

  async dispatch(action, payload = {}) {
    if (this.disposed) {
      return { ok: false, error: normalizeError(new CompanionError('E_DISPOSED', '插件已停止。')), state: this.view() };
    }
    if (typeof payload.sessionId === 'string' && payload.sessionId) {
      this.dshSessionId = payload.sessionId;
    }
    if (this.auto.running && !ACTIONS_ALLOWED_DURING_AUTO.has(action)) {
      return {
        ok: false,
        error: normalizeError(new CompanionError('E_AUTO_BUSY', '自动学习正在进行，请先停止或等待完成。')),
        state: this.view(),
      };
    }
    if (this.hours.running && !ACTIONS_ALLOWED_DURING_HOURS.has(action)) {
      return {
        ok: false,
        error: normalizeError(new CompanionError('E_HOURS_BUSY', '刷课时正在进行，请先停止。')),
        state: this.view(),
      };
    }
    this.error = null;
    this.busyAction = action;
    let failure = null;
    try {
      switch (action) {
        case 'login/start': await this.startLogin(); break;
        case 'login/check': await this.checkLogin(); break;
        case 'courses/refresh': await this.refreshCourses(); break;
        case 'course/select': await this.selectCourse(String(payload.courseId || '')); break;
        case 'refresh': await this.refreshProgress(Boolean(payload.quiet)); break;
        case 'task/open': await this.openTask(String(payload.taskId || '')); break;
        case 'task/next': await this.openNext(); break;
        case 'media': await this.updateMedia(); break;
        case 'auto/start': await this.startAuto(payload); break;
        case 'auto/stop': this.stopAuto(); break;
        case 'hours/start': await this.startHours(payload); break;
        case 'hours/stop': this.stopHours(String(payload.reason || 'manual')); break;
        case 'hours/shutdown/cancel': this.cancelShutdown(); break;
        case 'quiz/answer': await this.answerQuiz(payload); break;
        case 'browser/close': await this.closeManagedBrowser(); break;
        case 'update/check': await this.maybeCheckUpdate(true); break;
        case 'update/open': await this.openUpdate(); break;
        case 'update/install': await this.installUpdate(); break;
        case 'update/dismiss': this.dismissUpdate(); break;
        default: throw new CompanionError('E_UNKNOWN_ACTION', '未知操作。');
      }
    } catch (error) {
      failure = this.recordFailure(error);
      if (['E_EDGE_NOT_FOUND', 'E_EDGE_SPAWN_DENIED', 'E_EDGE_LAUNCH', 'E_EDGE_TIMEOUT'].includes(failure.code)) {
        this.browserRunning = false;
      }
    } finally {
      this.busyAction = null;
    }
    return failure ? { ok: false, error: failure, state: this.view() } : { ok: true, state: this.view() };
  }

  runAction(action, payload) {
    const task = this.queue.then(() => this.dispatch(action, payload));
    this.queue = task.catch(() => {});
    return task;
  }

  async handleHttp(req, res) {
    try {
      const url = new URL(req.url || '/', 'http://127.0.0.1');
      if (!url.pathname.startsWith(ROUTE_PREFIX)) {
        sendJson(res, 404, { ok: false, error: { code: 'E_NOT_FOUND', message: 'Not found' } });
        return;
      }
      const suffix = url.pathname.slice(ROUTE_PREFIX.length) || '/';

      if (req.method === 'GET' && suffix === '/state') {
        if (url.searchParams.get('bootstrap') === '1' && !this.bootstrapped) {
          await this.runBootstrapOnce();
        } else if (!this.browserRunning) {
          const running = await isBrowserRunning().catch(() => false);
          this.browserRunning = running;
        }
        this.maybeCheckUpdate().catch(() => {});
        sendJson(res, 200, { ok: true, state: this.view() });
        return;
      }

      if (req.method === 'POST' && suffix === '/action') {
        const body = await readJsonBody(req);
        if (typeof body.action !== 'string' || !body.action) {
          sendJson(res, 400, { ok: false, error: { code: 'E_BAD_ACTION', message: '缺少 action。' }, state: this.view() });
          return;
        }
        const result = await this.runAction(body.action, body);
        sendJson(res, 200, result);
        return;
      }

      sendJson(res, 405, { ok: false, error: { code: 'E_METHOD', message: 'Method not allowed' }, state: this.view() });
    } catch (error) {
      const failure = normalizeError(error);
      this.error = failure;
      this.log('operationFailed', { message: failure.message, code: failure.code }, 'error');
      sendJson(res, 500, { ok: false, error: failure, state: this.view() });
    }
  }

  dispose() {
    this.disposed = true;
    if (this.reloadTimer) {
      clearTimeout(this.reloadTimer);
      this.reloadTimer = null;
    }
    this.clearDshWaitTimer();
    this.auto.stopRequested = true;
    if (this.hours) {
      this.hours.stopRequested = true;
      this.hours.stopReason = 'dispose';
    }
    if (this.hoursTimer) {
      clearTimeout(this.hoursTimer);
      this.hoursTimer = null;
    }
    // The dedicated Edge window is intentionally left open: it holds the user's study page
    // and login cookies. The user can close it with the panel's "close learning window" action.
    this.queue = Promise.resolve();
  }
}
