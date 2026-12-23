// Windows 客户端渲染进程：通过本地 HTTP/SSE 与 sidecar 服务通信，不承载业务逻辑。
import { ZH } from './lang-zh.mjs';

const state = {
  data: null,
  port: null,
  view: 'overview',
  es: null,
};

const $ = (sel) => document.querySelector(sel);
const el = {
  login: $('#ss-login'), browser: $('#ss-browser'), ai: $('#ss-ai'), progress: $('#ss-progress'),
  courseSelect: $('#course-select'), taskTbody: $('#task-tbody'),
  autoBanner: $('#auto-banner'), autoPhase: $('#auto-phase'), autoTask: $('#auto-task-text'), autoMedia: $('#auto-media-text'),
  quizCard: $('#quiz-card'), quizSnapshot: $('#quiz-snapshot'), quizAnswers: $('#quiz-answers'), quizAiError: $('#quiz-ai-error'),
  logList: $('#log-list'), logCount: $('#log-count'),
  hoursHint: $('#hours-hint'), shutdownCancel: $('#btn-shutdown-cancel'),
  toast: $('#toast'),
  cfgBaseUrl: $('#cfg-base-url'), cfgApiKey: $('#cfg-api-key'), cfgModel: $('#cfg-model'),
  cfgTemperature: $('#cfg-temperature'), cfgStatus: $('#cfg-status'),
  loginHint: $('#login-hint'),
};

// ---- 文案 ----
function formatParams(text, params) {
  if (!params) return text;
  return String(text).replace(/\{(\w+)\}/g, (m, key) => (params[key] === undefined || params[key] === null) ? m : String(params[key]));
}
function t(key, params) {
  const entry = ZH[key] || ZH['log.' + key] || ZH['error.' + key];
  if (!entry) return key + (params ? ' ' + JSON.stringify(params) : '');
  return formatParams(entry, params);
}

// ---- sidecar HTTP ----
async function sidecarInfo() {
  const info = await window.dsh.getSidecarInfo();
  state.port = info.port;
  return info;
}
async function fetchState(bootstrap = false) {
  const res = await fetch(`http://127.0.0.1:${state.port}/api/state${bootstrap ? '?bootstrap=1' : ''}`);
  const json = await res.json();
  return json.ok ? json.state : null;
}
async function action(name, payload = {}) {
  let json;
  try {
    const res = await fetch(`http://127.0.0.1:${state.port}/api/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: name, ...payload }),
    });
    json = await res.json();
  } catch (error) {
    toast('与本地服务通信失败：' + error.message, 'error');
    return null;
  }
  // 渲染异常不应被当作通信失败，否则会掩盖真正的报错来源。
  if (json.state) applyState(json.state);
  if (!json.ok) toast('错误：' + (json.error ? t(json.error.code, json.error.params) || json.error.message : '未知错误'), 'error');
  return json;
}

function toast(message, tone = 'info') {
  el.toast.textContent = message;
  el.toast.className = 'toast show ' + tone;
  el.toast.hidden = false;
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => { el.toast.hidden = true; el.toast.className = 'toast'; }, 4200);
}

// ---- 状态渲染 ----
function applyState(data) {
  if (!data) return;
  state.data = data;

  el.login.textContent = data.loggedIn ? (data.user?.name || '已登录') : (data.awaitingLogin ? '等待登录…' : '未登录');
  el.browser.textContent = data.browser.running ? '运行中' : (data.browser.edgeAvailable ? '未启动' : '未安装 Edge');
  el.ai.textContent = data.provider?.configured ? (data.provider.model || '已配置') : '未配置';
  el.progress.textContent = `${data.requiredDone}/${data.requiredTotal}`;
  el.loginHint.textContent = data.loggedIn
    ? `已登录：${data.user?.name || ''} ${data.user?.school || ''}`.trim() || '已登录。'
    : '首次使用请点击“打开登录窗口”，在专用 Edge 窗口中完成 U校园登录与验证码。';

  // 课程下拉
  const selected = data.selectedCourseId || '';
  const options = data.courses.map((c) => `<option value="${c.id}" ${c.id === selected ? 'selected' : ''}>${escapeHtml(c.name)}（${c.finished}/${c.total}）</option>`);
  el.courseSelect.innerHTML = options.length ? options.join('') : '<option value="">— 请先登录 —</option>';

  renderAuto(data);
  renderTasks(data);
  renderQuiz(data);
  renderHours(data);
  renderLogs(data);
  renderCfgStatus(data);
}

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

const KIND_LABEL = {
  video: '视频', 'reading-audio': '音频', reading: '阅读', vocabulary: '词汇卡', quiz: '练习',
  'vocab-practice': '词汇学练', mobile: '移动端', unknown: '其他',
};
const PHASE_LABEL = {
  idle: '空闲', starting: '启动中', opening: '打开任务', watching: '播放中', reading: '阅读/词汇',
  'vocab-practice': '词汇学练', solving: 'AI 作答中', submitting: '提交中', 'needs-answer': '等待作答',
  stopped: '已停止', finished: '本轮完成', done: '全部完成', failed: '失败',
};

function renderAuto(data) {
  const auto = data.auto;
  const active = auto.running || ['needs-answer', 'stopped', 'finished', 'done', 'failed'].includes(auto.phase) && auto.startedAt;
  el.autoBanner.hidden = !active;
  if (!active) return;
  el.autoPhase.textContent = PHASE_LABEL[auto.phase] || auto.phase;
  const part = [auto.taskName || ''];
  if (auto.totalPending) part.push(`剩余 ${auto.totalPending} 项`);
  el.autoTask.textContent = part.filter(Boolean).join(' · ');
  if (auto.media && auto.media.duration) {
    el.autoMedia.hidden = false;
    el.autoMedia.textContent = `播放 ${fmtTime(auto.media.currentTime)} / ${fmtTime(auto.media.duration)} @${auto.media.rate}x`;
  } else if (auto.detail && auto.detail.elapsedSeconds !== undefined) {
    el.autoMedia.hidden = false;
    el.autoMedia.textContent = `驻留 ${auto.detail.elapsedSeconds}s` + (auto.detail.totalSeconds ? ` / ${auto.detail.totalSeconds}s` : '');
  } else { el.autoMedia.hidden = true; }
}

function fmtTime(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function renderTasks(data) {
  const tasks = data.tasks || [];
  const rows = tasks.map((task) => {
    let status = '待完成';
    let cls = 'pending';
    if (task.complete) { status = '已完成'; cls = 'done'; }
    if (task.needsRedo) { status = '低分建议重做'; cls = 'redo'; }
    if (data.auto.taskId === task.id) { status = '进行中'; cls = 'current'; }
    const score = task.score === null || task.score === undefined ? '—' : (Number.isInteger(task.score) ? task.score : task.score.toFixed(1));
    const openable = !task.complete && task.kind !== 'vocab-practice';
    return `<tr class="${cls}">
      <td>${escapeHtml(task.name)}</td>
      <td>${escapeHtml(task.unitLabel)}</td>
      <td>${KIND_LABEL[task.kind] || task.kind}</td>
      <td><span class="chip ${cls}">${status}</span></td>
      <td>${score}</td>
      <td>${openable ? `<button class="btn btn-sm" data-open-task="${task.id}">打开</button>` : ''}</td>
    </tr>`;
  });
  el.taskTbody.innerHTML = rows.join('') || '<tr><td colspan="6" class="muted">尚未进入课程或没有必修任务。</td></tr>';
}

function renderQuiz(data) {
  const pending = data.auto?.pendingQuiz;
  el.quizCard.hidden = !pending;
  if (!pending) return;
  const snap = pending.snapshot || {};
  const parts = [];
  if (snap.title) parts.push(`<div class="quiz-title">${escapeHtml(pending.title || snap.title)}</div>`);
  if (snap.directions) parts.push(`<div class="quiz-directions">${escapeHtml(snap.directions)}</div>`);
  for (const c of snap.choices || []) {
    const opts = (c.options || []).map((o) => `<div class="opt"><b>${o.key}.</b> ${escapeHtml(o.text)}</div>`).join('');
    parts.push(`<div class="quiz-item"><div class="quiz-q">${escapeHtml(c.prompt || c.id)}</div>${opts}</div>`);
  }
  for (const b of snap.blanks || []) {
    parts.push(`<div class="quiz-item"><div class="quiz-q">${escapeHtml(b.prompt || ('第 ' + (b.number ?? b.id) + ' 空'))}</div></div>`);
  }
  if (!(snap.choices || []).length && !(snap.blanks || []).length) {
    parts.push('<div class="muted">题目快照为空，可展开原始 JSON 查看。</div>');
  }
  if (pending.aiError) {
    el.quizAiError.hidden = false;
    el.quizAiError.textContent = `AI 作答失败（${pending.aiError.code || ''}）：${pending.aiError.message || ''}。请手动作答或跳过。`;
  } else { el.quizAiError.hidden = true; }
  el.quizSnapshot.innerHTML = parts.join('');
}

function renderHours(data) {
  const hours = data.hours || {};
  if (hours.running) {
    const remain = hours.remainingSeconds != null ? `，剩余 ${fmtTime(hours.remainingSeconds)}` : '';
    el.hoursHint.textContent = `刷课时运行中（${hours.activityCount || 0} 次模拟交互${remain}）`;
  } else if (hours.phase === 'finished' || hours.phase === 'stopped') {
    el.hoursHint.textContent = `上次刷课时已结束（运行 ${fmtTime(hours.elapsedSeconds || 0)}）。`;
  } else {
    el.hoursHint.textContent = '随机进入必修页面挂机，模拟交互规避平台限制；与自动学习互斥。';
  }
  el.shutdownCancel.hidden = !(hours.shutdown?.scheduled && !hours.shutdown?.cancelled);
}

function renderLogs(data) {
  const logs = data.logs || [];
  el.logCount.textContent = `${logs.length} 条`;
  el.logList.innerHTML = logs.slice().reverse().map((item) => {
    const tone = item.tone || 'info';
    const text = t(item.code, item.params);
    const time = String(item.at).slice(11, 19);
    return `<li class="log-item ${tone}"><span class="log-time">${time}</span><span class="log-text">${escapeHtml(text)}</span></li>`;
  }).join('');
}

function renderCfgStatus(data) {
  const ai = data.provider || {};
  el.cfgStatus.textContent = ai.configured
    ? `当前 Provider：${ai.kind} · 模型 ${ai.model || '—'} · 端点 ${ai.baseUrlOrigin || '—'}${ai.apiKeySet ? ' · 已设 API Key' : ''}`
    : '尚未配置 AI Provider（可选：不配置时 quiz 全部进入手动接管）。';
  if (document.activeElement && ['cfg-base-url', 'cfg-api-key', 'cfg-model', 'cfg-temperature'].includes(document.activeElement.id)) return;
  el.cfgBaseUrl.value = el.cfgBaseUrl.value || ai.baseUrlOrigin || '';
  el.cfgModel.value = el.cfgModel.value || ai.model || '';
}

// ---- 事件绑定 ----
function bind() {
  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.nav-btn').forEach((b) => b.classList.toggle('active', b === btn));
      state.view = btn.dataset.view;
      document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-' + state.view));
    });
  });

  $('#btn-login').addEventListener('click', () => action('login/start'));
  $('#btn-login-check').addEventListener('click', () => action('login/check'));
  $('#btn-browser-close').addEventListener('click', () => action('browser/close'));
  $('#btn-courses-refresh').addEventListener('click', () => action('courses/refresh'));
  $('#btn-course-enter').addEventListener('click', () => {
    const id = el.courseSelect.value;
    if (!id) { toast('请先选择课程', 'error'); return; }
    action('course/select', { courseId: id });
  });
  $('#btn-refresh').addEventListener('click', () => action('refresh'));
  $('#btn-auto-start').addEventListener('click', () => {
    const payload = {
      rate: Number($('#cfg-rate').value) || undefined,
      mediaTimeoutMs: Number($('#cfg-media-timeout').value) ? Number($('#cfg-media-timeout').value) * 60000 : undefined,
      studySeconds: Number($('#cfg-study-seconds').value) || undefined,
      useAi: state.data?.provider?.configured !== false,
    };
    action('auto/start', payload);
  });
  $('#btn-auto-stop').addEventListener('click', () => action('auto/stop'));
  $('#btn-hours-start').addEventListener('click', () => action('hours/start', { minutes: Number($('#hours-minutes').value) || undefined }));
  $('#btn-hours-stop').addEventListener('click', () => action('hours/stop'));
  $('#btn-shutdown-cancel').addEventListener('click', () => action('hours/shutdown/cancel'));
  $('#btn-quiz-submit').addEventListener('click', async () => {
    const raw = el.quizAnswers.value.trim();
    if (!raw) { toast('请输入答案 JSON', 'error'); return; }
    const res = await action('quiz/answer', { answers: raw });
    if (res?.ok) { el.quizAnswers.value = ''; toast('已提交答案'); }
  });
  $('#btn-quiz-skip').addEventListener('click', () => action('quiz/skip'));
  $('#btn-cfg-save').addEventListener('click', async () => {
    const payload = { ai: {
      baseUrl: el.cfgBaseUrl.value, apiKey: el.cfgApiKey.value, model: el.cfgModel.value, temperature: Number(el.cfgTemperature.value) || undefined,
    } };
    const res = await action('config/save', payload);
    if (res?.ok) { el.cfgApiKey.value = ''; toast('配置已保存'); }
  });
  $('#btn-cfg-clear').addEventListener('click', () => {
    for (const input of [el.cfgBaseUrl, el.cfgApiKey, el.cfgModel, el.cfgTemperature]) input.value = '';
  });

  el.taskTbody.addEventListener('click', (event) => {
    const taskId = event.target?.dataset?.openTask;
    if (taskId) action('task/open', { taskId });
  });
}

// ---- 连接 ----
function connect() {
  if (state.es) state.es.close();
  const es = new EventSource(`http://127.0.0.1:${state.port}/api/events`);
  es.addEventListener('state', (event) => {
    try {
      const payload = JSON.parse(event.data);
      if (payload.state) applyState(payload.state);
    } catch {}
  });
  es.onerror = () => { /* EventSource 自动重连 */ };
  state.es = es;
}

async function boot() {
  try {
    await sidecarInfo();
  } catch {
    toast('客户端服务未就绪，请稍候…', 'error');
    setTimeout(boot, 2000);
    return;
  }
  bind();
  try { applyState(await fetchState(true)); } catch {}
  connect();
  // SSE 之外保留低频轮询兜底（例如服务重启后端口不变，事件丢失时仍能刷新）。
  setInterval(async () => {
    try { applyState(await fetchState()); } catch {}
  }, 10000);
}

boot();
