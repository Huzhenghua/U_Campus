// CdpAutomationDriver — AutomationDriver 接口的 CDP 实现。
// 封装 sidecar/core 下的纯 Node 自动化模块（源自 unipus-study-companion/lib），
// 服务层（service.mjs）只依赖本接口，不直接 import core 模块，保证 Driver 可替换。
import { configureHome, findEdge, openTab, browserStatus, closeBrowser } from '../core/browser.mjs';
import { checkAppSession, fetchCourses, isBrowserRunning } from '../core/app.mjs';
import {
  enterTutorial,
  loadInventory,
  openLeaf,
  openLeafWithCdp,
  refreshTaskProgress,
  fetchModuleScores,
  applyAnswers,
  submitCurrent,
  watchMedia,
  dwellReading,
  traverseVocabulary,
  completeVocabPractice,
  readMediaState,
  publicQuizSnapshot,
  pickRandomHoursTask,
  hoursActivityPulse,
  humanPause,
  shouldRedoTask,
  callPlayer,
} from '../core/player.mjs';

export class CdpAutomationDriver {
  constructor({ dataDir } = {}) {
    this.label = 'cdp';
    if (dataDir) configureHome(dataDir);
  }

  // ---- 浏览器生命周期 ----
  async configure({ dataDir } = {}) {
    if (dataDir) configureHome(dataDir);
  }

  async browserStatus({ launch = true } = {}) {
    return browserStatus({ launch });
  }

  async openTab(name, url, opts = {}) {
    return openTab(name, url, opts);
  }

  async checkAppSession({ openIfNeeded = false } = {}) {
    return checkAppSession({ openIfNeeded });
  }

  async isBrowserRunning() {
    return isBrowserRunning();
  }

  async closeBrowser() {
    return closeBrowser();
  }

  edgeStatus() {
    return findEdge();
  }

  // ---- 课程与任务 ----
  async fetchCourses(opts = {}) {
    return fetchCourses(opts);
  }

  async enterTutorial(course, auth) {
    return enterTutorial(course, auth);
  }

  async loadInventory(active, opts = {}) {
    return loadInventory(active, opts);
  }

  async refreshTaskProgress(active, task) {
    return refreshTaskProgress(active, task);
  }

  async fetchModuleScores(active, taskIds) {
    return fetchModuleScores(active, taskIds);
  }

  // ---- 任务执行 ----
  async openLeafWithCdp(active, task) {
    return openLeafWithCdp(active, task);
  }

  async openLeaf(active, task) {
    return openLeaf(active, task);
  }

  async watchMedia(cdp, opts = {}) {
    return watchMedia(cdp, opts);
  }

  async dwellReading(cdp, opts = {}) {
    return dwellReading(cdp, opts);
  }

  async traverseVocabulary(cdp, opts = {}) {
    return traverseVocabulary(cdp, opts);
  }

  async completeVocabPractice(active, task, opts = {}) {
    return completeVocabPractice(active, task, opts);
  }

  async readMediaState(cdp) {
    return readMediaState(cdp);
  }

  async applyAnswers(cdp, snap, answers) {
    return applyAnswers(cdp, snap, answers);
  }

  async submitCurrent(cdp, opts = {}) {
    return submitCurrent(cdp, opts);
  }

  async publicQuizSnapshot(cdpOrSnap) {
    return publicQuizSnapshot(cdpOrSnap);
  }

  // ---- 刷课时 ----
  pickRandomHoursTask(tasks) {
    return pickRandomHoursTask(tasks);
  }

  async hoursActivityPulse(cdp) {
    return hoursActivityPulse(cdp);
  }

  // ---- 通用 ----
  async humanPause(minMs, jitterMs) {
    return humanPause(minMs, jitterMs);
  }

  shouldRedoTask(task) {
    return shouldRedoTask(task);
  }

  async callPlayer(cdp, method, args, opts) {
    return callPlayer(cdp, method, args, opts);
  }
}
