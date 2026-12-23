// Windows 客户端验收测试（无 UI、无 DSH、无真实浏览器）：
//  1. 服务核心不依赖 UI/DSH —— 静态检查 + 直接实例化
//  2. Driver 可替换 —— 注入 FakeDriver 跑完整闭环（登录→课程→任务队列→播放/答题→提交→记录）
//  3. Provider 可替换 —— AI 路径与手动接管路径各跑一遍
//  4. 配置保存 / quiz 跳过 / 动作白名单
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CompanionService } from '../sidecar/service.mjs';
import { ManualProvider, createProvider } from '../sidecar/provider.mjs';
import { CdpAutomationDriver } from '../sidecar/driver/cdp-driver.mjs';

const results = [];
async function test(name, fn) {
  try {
    await fn();
    results.push(`PASS ${name}`);
    console.log(`  PASS ${name}`);
  } catch (error) {
    results.push(`FAIL ${name}: ${error.message}`);
    console.error(`  FAIL ${name}:`, error);
    process.exitCode = 1;
  }
}

function tempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'ucampus-win-test-'));
}

// ---------- FakeDriver：实现 AutomationDriver 契约的最小假驱动 ----------
// 完成时机模拟：视频/音频打开播放后完成；练习提交后完成；词汇学练调用接口后完成。
function makeFakeDriver(options = {}) {
  const calls = [];
  const completeIds = new Set(options.completeIds || []);
  const scores = options.scores || {};
  const driver = {
    label: 'fake',
    edgeStatus: () => ({ available: true }),
    async configure() {},
    async browserStatus() { return { running: true, port: 1 }; },
    async openTab(name, url) { calls.push(['openTab', name, url]); return { id: 'tab1', wsUrl: 'ws://fake' }; },
    async checkAppSession() {
      calls.push(['checkAppSession']);
      if (!driver.loggedIn) return { loggedIn: false, stage: 'no-tab', needsLogin: true };
      return { loggedIn: true, stage: 'app', auth: { jwt: 'fake.jwt', school: 1, ssoId: 's1', roleType: 0 } };
    },
    async isBrowserRunning() { return true; },
    async closeBrowser() { calls.push(['closeBrowser']); return { closed: true }; },
    async fetchCourses() {
      calls.push(['fetchCourses']);
      return {
        auth: { jwt: 'fake.jwt', school: 1, ssoId: 's1' },
        user: { name: '测试用户', school: '测试大学', roleType: 0 },
        offerings: [],
        tutorials: [{ index: 1, resourcePk: 'c1', name: '测试课程', instanceId: 'i1', resourceId: 'r1', finished: 0, total: 3 }],
      };
    },
    async enterTutorial(course, auth) {
      calls.push(['enterTutorial', course.resourcePk]);
      return {
        tutorial: course,
        auth,
        tasks: options.tasks.map((t) => ({ ...t })),
        scoreCache: {},
        currentTaskId: null,
        playerAuth: { fake: true },
      };
    },
    async loadInventory(active) {
      calls.push(['loadInventory']);
      for (const t of active.tasks) if (t.complete) completeIds.add(t.id);
      return { tasks: options.tasks.map((t) => ({ ...t })) };
    },
    async refreshTaskProgress(active, task) {
      calls.push(['refreshTaskProgress', task.id]);
      const store = completeIds.has(task.id)
        ? { complete: true, pass: 1, score: scores[task.id] ?? (task.kind === 'quiz' ? (options.quizScore ?? 85) : null) }
        : { complete: false };
      Object.assign(task, store);
      return { state: { ...store } };
    },
    async fetchModuleScores() { return {}; },
    async openLeafWithCdp(active, task) {
      calls.push(['openLeafWithCdp', task.id]);
      driver.currentTaskId = task.id;
      const kind = task.kind === 'reading-audio' ? 'reading-audio' : task.kind;
      return { cdp: { fake: true, closed: false, close() { this.closed = true; } }, snapshot: options.snapshot || { choices: [{ id: 'choice-1', prompt: 'Q?', options: [{ key: 'A', text: 'opt A' }, { key: 'B', text: 'opt B' }] }], blanks: [] }, kind };
    },
    async openLeaf() {},
    async watchMedia(cdp, opts) {
      calls.push(['watchMedia', opts.rate]);
      completeIds.add(driver.currentTaskId);
      return { ended: true, media: { tag: 'video', currentTime: 100, duration: 100, paused: false, ended: true, rate: opts.rate || 2 } };
    },
    async dwellReading() { calls.push(['dwellReading']); return { redirected: false }; },
    async traverseVocabulary() { calls.push(['traverseVocabulary']); return { ok: true, redirected: false }; },
    async completeVocabPractice(active, task) {
      calls.push(['completeVocabPractice', task.id]);
      completeIds.add(task.id);
      return { score: 100 };
    },
    async readMediaState() { return null; },
    async applyAnswers(cdp, snap, { answers }) {
      calls.push(['applyAnswers', JSON.stringify(answers)]);
      return { ok: Object.keys(answers).length > 0, missing: Object.keys(answers).length ? [] : ['choice-1'] };
    },
    async submitCurrent() {
      calls.push(['submitCurrent']);
      completeIds.add(driver.currentTaskId);
      return { ok: true, after: { result: { score: options.quizScore ?? 85 } } };
    },
    publicQuizSnapshot(snap) { return JSON.parse(JSON.stringify(snap)); },
    pickRandomHoursTask(tasks) { return tasks.find((t) => t.required) || null; },
    async hoursActivityPulse() { return { idleDismissed: false, mediaResumed: false }; },
    async humanPause() {},
    shouldRedoTask(task) {
      const graded = task.scoreDetail ? task.scoreDetail.some?.((d) => Number(d.weight || d.scoreWeight || 0) > 0) : true;
      return Boolean(graded && Number(task.score) > 0 && Number(task.score) < 60);
    },
    async callPlayer() { return ''; },
  };
  driver.calls = calls;
  driver.loggedIn = false;
  return driver;
}

function baseTasks() {
  return [
    { id: 't1', name: '单元一视频', unitLabel: 'Unit 1', kind: 'video', required: true, complete: false, pass: 0, pass2: 0, score: null, base: 'video1', path: 'u1/video1', tab: 'video' },
    { id: 't2', name: '单元一练习', unitLabel: 'Unit 1', kind: 'quiz', required: true, complete: false, pass: 0, pass2: 0, score: null, base: 'quiz1', path: 'u1/quiz1', tab: 'quiz' },
    { id: 't3', name: '词汇学练', unitLabel: 'Unit 1', kind: 'vocab-practice', required: true, complete: false, pass: 0, pass2: 0, score: null, base: 'vocab1', path: 'u1/vocab1', tab: 'vocab' },
  ];
}

function waitFor(fn, timeoutMs = 5000, intervalMs = 25) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const tick = () => {
      let value;
      try { value = fn(); } catch (error) { reject(error); return; }
      if (value) { resolve(value); return; }
      if (Date.now() - started > timeoutMs) { reject(new Error('waitFor 超时')); return; }
      setTimeout(tick, intervalMs);
    };
    tick();
  });
}

// ---------- 1. 静态验收：服务核心不依赖 UI / DSH ----------
await test('服务核心不 import electron/UI/DSH 模块', async () => {
  const source = fs.readFileSync(path.resolve(import.meta.dirname, '../sidecar/service.mjs'), 'utf8');
  for (const banned of ["from 'electron'", 'client.js', 'dsh-tool', "require(", 'sessionController']) {
    assert.ok(!source.includes(banned), `service.mjs 不应包含 ${banned}`);
  }
  const driverSource = fs.readFileSync(path.resolve(import.meta.dirname, '../sidecar/driver/cdp-driver.mjs'), 'utf8');
  assert.ok(driverSource.includes("from '../core/"), 'driver 应封装 core 模块');
  assert.ok(!driverSource.includes('electron'), 'driver 不应依赖 electron');
});

await test('CDP 驱动可实例化且仅依赖 core 模块', async () => {
  const driver = new CdpAutomationDriver({ dataDir: tempDir() });
  assert.equal(driver.label, 'cdp');
  assert.equal(typeof driver.openLeafWithCdp, 'function');
  assert.equal(typeof driver.closeBrowser, 'function');
});

// ---------- 2. AI Provider 路径全闭环 ----------
await test('闭环：登录→课程→自动学习（AI 作答）→全部完成', async () => {
  const dataDir = tempDir();
  const tasks = baseTasks();
  const driver = makeFakeDriver({ tasks, scores: { t2: 85 }, snapshot: { title: '练习', choices: [{ id: 'choice-1', prompt: 'Q?', options: [{ key: 'A', text: 'opt A' }, { key: 'B', text: 'opt B' }] }], blanks: [] } });
  const fakeProvider = {
    name: 'fake-ai',
    configured: () => true,
    publicInfo: () => ({ configured: true, model: 'fake-model', baseUrlOrigin: 'http://fake', apiKeySet: true }),
    async solve(snapshot) {
      assert.ok(snapshot.choices.length >= 1);
      return { 'choice-1': 'A' };
    },
  };
  const service = new CompanionService({ dataDir, driver, provider: fakeProvider });

  await service.dispatch('login/start');
  driver.loggedIn = true;
  await service.dispatch('login/check');
  assert.equal(service.view().loggedIn, true);

  await service.dispatch('courses/refresh');
  assert.equal(service.view().courses.length, 1);

  await service.dispatch('course/select', { courseId: 'c1' });
  assert.equal(service.view().selectedCourseId, 'c1');

  await service.dispatch('auto/start', { rate: 2, useAi: true });
  await waitFor(() => ['finished', 'done'].includes(service.auto.phase), 6000);

  const view = service.view();
  assert.equal(view.requiredDone, 3, '三个必修任务应全部完成');
  assert.equal(view.auto.running, false);
  const doneResults = view.auto.results.filter((r) => r.status === 'done');
  assert.equal(doneResults.length, 3, '结果记录应有 3 条 done');
  assert.ok(driver.calls.some((c) => c[0] === 'applyAnswers' && c[1].includes('choice-1')), 'AI 答案应被填入');
  assert.ok(driver.calls.some((c) => c[0] === 'submitCurrent'), '应提交练习');
  assert.ok(driver.calls.some((c) => c[0] === 'completeVocabPractice'), '词汇学练应走移动端接口路径');
});

// ---------- 3. 手动接管路径 ----------
await test('闭环：未配置 Provider 时 quiz 暂停→手动作答→恢复队列', async () => {
  const dataDir = tempDir();
  const tasks = [
    { id: 'q1', name: '练习1', unitLabel: 'Unit 1', kind: 'quiz', required: true, complete: false, pass: 0, pass2: 0, score: null, base: 'q1', path: 'u1/q1', tab: 'quiz' },
    { id: 'v1', name: '视频1', unitLabel: 'Unit 1', kind: 'video', required: true, complete: false, pass: 0, pass2: 0, score: null, base: 'v1', path: 'u1/v1', tab: 'video' },
  ];
  const driver = makeFakeDriver({ tasks, scores: { q1: 90 } });
  const service = new CompanionService({ dataDir, driver, provider: new ManualProvider() });

  driver.loggedIn = true;
  await service.dispatch('login/check');
  await service.dispatch('courses/refresh');
  await service.dispatch('course/select', { courseId: 'c1' });
  await service.dispatch('auto/start', { useAi: true });

  await waitFor(() => service.auto.phase === 'needs-answer', 6000);
  const pending = service.auto.pendingQuiz;
  assert.ok(pending, '应进入手动接管（needs-answer）');
  assert.equal(pending.reason, 'no-provider');
  assert.ok(pending.snapshot.choices.length === 1, '接管面板应拿到题目快照');
  assert.equal(service.auto.running, false, '暂停时自动学习不运行');

  const res = await service.dispatch('quiz/answer', { answers: { 'choice-1': 'B' } });
  assert.equal(res.ok, true);
  await waitFor(() => ['finished', 'done'].includes(service.auto.phase), 6000);
  assert.equal(service.view().requiredDone, 2, '手动作答后队列应继续并全部完成');
});

await test('手动接管：跳过题目后队列继续', async () => {
  const dataDir = tempDir();
  const tasks = [
    { id: 'q1', name: '练习1', unitLabel: 'Unit 1', kind: 'quiz', required: true, complete: false, pass: 0, pass2: 0, score: null, base: 'q1', path: 'u1/q1', tab: 'quiz' },
    { id: 'v1', name: '视频1', unitLabel: 'Unit 1', kind: 'video', required: true, complete: false, pass: 0, pass2: 0, score: null, base: 'v1', path: 'u1/v1', tab: 'video' },
  ];
  const driver = makeFakeDriver({ tasks });
  const service = new CompanionService({ dataDir, driver, provider: new ManualProvider() });

  driver.loggedIn = true;
  await service.dispatch('login/check');
  await service.dispatch('courses/refresh');
  await service.dispatch('course/select', { courseId: 'c1' });
  await service.dispatch('auto/start', {});
  await waitFor(() => service.auto.phase === 'needs-answer', 6000);

  const res = await service.dispatch('quiz/skip');
  assert.equal(res.ok, true);
  await waitFor(() => ['finished', 'done'].includes(service.auto.phase), 6000);
  const view = service.view();
  assert.equal(view.requiredDone, 1, '仅视频完成');
  assert.ok(view.auto.results.some((r) => r.status === 'manual-skipped'), '结果应记录 manual-skipped');
});

await test('AI Provider 调用失败时进入接管并记录原因', async () => {
  const dataDir = tempDir();
  const tasks = [{ id: 'q1', name: '练习1', unitLabel: 'Unit 1', kind: 'quiz', required: true, complete: false, pass: 0, pass2: 0, score: null, base: 'q1', path: 'u1/q1', tab: 'quiz' }];
  const driver = makeFakeDriver({ tasks });
  const failProvider = {
    name: 'failing-ai',
    configured: () => true,
    publicInfo: () => ({ configured: true, model: 'x' }),
    async solve() { const e = new Error('boom'); e.code = 'E_AI_HTTP'; throw e; },
  };
  const service = new CompanionService({ dataDir, driver, provider: failProvider });
  driver.loggedIn = true;
  await service.dispatch('login/check');
  await service.dispatch('courses/refresh');
  await service.dispatch('course/select', { courseId: 'c1' });
  await service.dispatch('auto/start', {});
  await waitFor(() => service.auto.phase === 'needs-answer', 6000);
  assert.equal(service.auto.pendingQuiz.reason, 'ai-failed');
  assert.equal(service.auto.pendingQuiz.aiError.code, 'E_AI_HTTP');
  const codes = service.logs.map((l) => l.code);
  assert.ok(codes.includes('autoAiFailed'), '应记录 AI 失败日志');
});

// ---------- 4. 配置 / 白名单 ----------
await test('config/save 写入数据目录并刷新 Provider', async () => {
  const dataDir = tempDir();
  const service = new CompanionService({ dataDir, driver: makeFakeDriver({ tasks: [] }), provider: new ManualProvider() });
  const res = await service.dispatch('config/save', { ai: { baseUrl: 'http://127.0.0.1:9/v1', apiKey: 'sk-test', model: 'm1', temperature: 0.2 } });
  assert.equal(res.ok, true);
  const saved = JSON.parse(fs.readFileSync(path.join(dataDir, 'ai.json'), 'utf8'));
  assert.equal(saved.model, 'm1');
  assert.equal(service.provider.name, 'openai', '保存后应切换为 OpenAI 兼容 Provider');
  assert.equal(service.provider.configured(), true);
});

await test('createProvider 按配置选择 manual/openai', async () => {
  assert.equal(createProvider({ kind: 'manual' }).name, 'manual');
  const openai = createProvider({ kind: 'openai', overrides: { baseUrl: 'http://x/v1', model: 'm' } });
  assert.equal(openai.name, 'openai');
  assert.equal(openai.configured(), true);
});

await test('自动学习运行中仅白名单动作可用', async () => {
  const dataDir = tempDir();
  const tasks = [{ id: 'v1', name: '视频1', unitLabel: 'U1', kind: 'video', required: true, complete: false, pass: 0, pass2: 0, score: null, base: 'v1', path: 'u1/v1', tab: 'video' }];
  const driver = makeFakeDriver({ tasks });
  const service = new CompanionService({ dataDir, driver, provider: new ManualProvider() });
  driver.loggedIn = true;
  await service.dispatch('login/check');
  await service.dispatch('courses/refresh');
  await service.dispatch('course/select', { courseId: 'c1' });
  const start = await service.dispatch('auto/start', {});
  assert.equal(start.ok, true);
  const blocked = await service.dispatch('course/select', { courseId: 'c2' });
  assert.equal(blocked.ok, false, '运行中应拒绝互斥动作');
  const allowed = await service.dispatch('config/save', { ai: {} });
  assert.equal(allowed.ok, true, 'config/save 应在白名单内');
  await waitFor(() => ['finished', 'done'].includes(service.auto.phase), 6000);
});

await test('已完成必修不重复作答（0 分误判防护）', async () => {
  const dataDir = tempDir();
  const tasks = [
    { id: 'd1', name: '已完成视频', unitLabel: 'U1', kind: 'video', required: true, complete: true, pass: 1, pass2: 0, score: 0, base: 'd1', path: 'u1/d1', tab: 'video' },
    { id: 'v1', name: '待完成视频', unitLabel: 'U1', kind: 'video', required: true, complete: false, pass: 0, pass2: 0, score: null, base: 'v1', path: 'u1/v1', tab: 'video' },
  ];
  const driver = makeFakeDriver({ tasks });
  const service = new CompanionService({ dataDir, driver, provider: new ManualProvider() });
  driver.loggedIn = true;
  await service.dispatch('login/check');
  await service.dispatch('courses/refresh');
  await service.dispatch('course/select', { courseId: 'c1' });
  await service.dispatch('auto/start', {});
  await waitFor(() => ['finished', 'done'].includes(service.auto.phase), 6000);
  assert.ok(!driver.calls.some((c) => c[0] === 'openLeafWithCdp' && c[1] === 'd1'), '已完成任务不应被重新打开');
  assert.equal(service.view().requiredDone, 2);
});

console.log(`\n${results.filter((r) => r.startsWith('PASS')).length} passed, ${results.filter((r) => r.startsWith('FAIL')).length} failed`);
if (process.exitCode) process.exit(1);
