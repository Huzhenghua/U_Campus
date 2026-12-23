// U Campus player helpers: required-only task inventory, navigation, rendered snapshot,
// media playback control, trusted option clicks, blank filling, submission, and progress checks.
// Endpoint shapes and page automation adapted from 66Union/ucampus-auto (MIT); see THIRD_PARTY_NOTICES.md.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { connectCDP, evaluate, sleep } from './cdp.mjs';
import { openTab, getTab } from './browser.mjs';
import { pageFetch } from './app.mjs';
import { humanClick } from './mouse.mjs';
import { CompanionError, numberOr } from './util.mjs';

const UCONTENT = 'https://ucontent.unipus.cn';
const PLAYER_LIB = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'pages', 'player.js'), 'utf8');

function humanPacingEnabled() {
  return process.env.DSH_UNIPUS_FAST !== '1' && process.env.UCAMPUS_FAST !== '1';
}

/**
 * Human-like pacing: every click/fill waits at least `minMs` (default 1.5s) plus a random
 * jitter so automated interactions do not look like an instant script.
 */
export async function humanPause(minMs = 1500, jitterMs = 1500) {
  if (!humanPacingEnabled()) return 0;
  const base = Math.max(0, Number(minMs) || 0);
  const jitter = Math.max(0, Number(jitterMs) || 0);
  const wait = base + Math.random() * jitter;
  await sleep(wait);
  return wait;
}

export function playerUrlFor(tutorial, lastPath = '') {
  const offering = tutorial.offering;
  const query = new URLSearchParams();
  query.set('cid', String(offering.classId));
  query.set('theme', '3264FA');
  query.set('aitutorialId', String(offering.schCourseId));
  query.set('cloudCurriculaId', String(offering.id));
  query.set('source', 'cloud');
  query.set('sourceCallBackUrl', 'https://uai.unipus.cn/app/cmgt/resource-detail/?courseResourceId=' + tutorial.resourcePk);
  query.set('courseResourceId', String(tutorial.resourcePk));
  let url = UCONTENT + '/_explorationpc_default/pc.html?' + query.toString();
  if (lastPath) url += '#/' + tutorial.instanceId + '/courseware/' + lastPath;
  return url;
}

/**
 * Flatten the ucontent task tree into required tasks only.
 * Non-required leaves are deliberately dropped: this plugin only reads and processes 必修 items.
 * A task is complete only when the platform progress record says pass/pass2 > 0.
 */
export function flattenTaskTree(tree, progressByUnit) {
  const tasks = [];
  const missing = [];

  function walk(node, urls, names, unit, unitTitle, unitNumber) {
    const hasUrl = node.url && node.url !== 'undefined';
    const nextUrls = hasUrl ? [...urls, node.url] : urls;
    const nextNames = node.name ? [...names, String(node.name)] : names;
    if ((node.children || []).length) {
      for (const child of node.children) walk(child, nextUrls, nextNames, unit, unitTitle, unitNumber);
      return;
    }
    const id = node.url;
    if (!id || !hasUrl) return;

    const base = String(node.base || '');
    const tab = String(node.tab_type || '');
    // 词汇学练 has no desktop page (the PC player redirects it with a "请用手机 APP" notice),
    // but it is a real required leaf in the backend task tree and can be completed through the
    // mobile user_module/answer/submit endpoints used by the app.
    const isVocabPractice = /^vocabulary-learn-practice$/i.test(base);

    const progress = progressByUnit?.[unit]?.leafs?.[id];
    if (!progress) missing.push(id);
    if (!progress?.strategies?.required) return;
    const pass = Number(progress?.state?.pass || 0);
    const pass2 = Number(progress?.state?.pass2 || 0);
    const tabLower = tab.toLowerCase();
    const isRichText = /^rich-text-read$/i.test(base) || tabLower === 'interaction';
    const isVocabularyPage = /^vocabulary$/i.test(base) || tabLower === 'vocabulary';
    const likelyManual = !isVocabPractice && !isRichText && !isVocabularyPage && (/roleplay|presentation|discussion|multimedia_upload|scoopforsentencesrecord|exit_ticket/i.test(base)
      || !['task', 'text', 'video', 'check'].includes(tabLower));
    const kind = isVocabPractice
      ? 'vocab-practice'
      : isVocabularyPage
        ? 'vocabulary'
        : isRichText
          ? 'reading'
          : tabLower === 'video'
            ? 'media'
            : tabLower === 'text'
              ? 'reading'
              : tabLower === 'task'
                ? 'quiz'
                : tabLower === 'check'
                  ? 'vocabulary'
                  : 'other';

    const unitLabel = /^Unit\b/i.test(unitTitle) ? unitTitle : 'Unit ' + unitNumber;
    // scoreDetail 是平台为每个题目给出的计分权重；全 0 表示该任务不参与计分
    // （如 discussion），其 0 分不代表答错，不能作为“需重做”的依据。
    const scoreDetail = Array.isArray(node.scoreDetail) ? node.scoreDetail : null;
    const graded = scoreDetail ? scoreDetail.some((value) => Number(value) > 0) : true;
    tasks.push({
      id,
      unit,
      unitTitle,
      unitNumber,
      unitLabel,
      path: nextUrls.join('/'),
      trail: nextUrls,
      title: nextNames.join(' > '),
      name: String(node.name || id),
      base,
      tab,
      kind,
      graded,
      required: true,
      complete: pass > 0 || pass2 > 0,
      pass,
      pass2,
      score: null,
      scorePct: null,
      needsRedo: false,
      duration: numberOr(progress?.duration, 0),
      minScore: numberOr(progress?.strategies?.min_score_pct, 0),
      suggestedDuration: numberOr(node.suggestedDuration, 0),
      likelyManual,
      inProgress: true,
    });
  }

  (tree.units || []).forEach((unitNode, index) => {
    walk(unitNode, [], [], unitNode.url, String(unitNode.name || unitNode.url || ''), index + 1);
  });
  return { tasks, missing };
}

function progressHeaders(active) {
  const token = active?.playerAuth?.['x-annotator-auth-token'];
  if (!token) throw new CompanionError('E_PLAYER_AUTH', '缺少学习页面的会话信息，请重新选择课程。');
  return { 'x-annotator-auth-token': token, Accept: 'application/json, text/plain, */*' };
}

async function fetchUnitProgress(cdp, active, instance, ssoId, units) {
  const headers = progressHeaders(active);
  const progressByUnit = {};
  for (const unit of units) {
    const response = await pageFetch(cdp, `${UCONTENT}/course/api/v2/course_progress/${instance}/${unit}/${ssoId}/default`, { headers });
    if (response.status === 200 && response.json?.rt?.leafs) progressByUnit[unit] = response.json.rt;
  }
  return progressByUnit;
}

export const REDO_SCORE_THRESHOLD = 60;
const SCORE_CACHE_TTL = 5 * 60 * 1000;

/**
 * 低分重做判定。仅当任务参与计分（scoreDetail 有非零权重）、平台记录的分数大于 0 且低于阈值时，
 * 才标记为“需重做”。pass/pass2=1 表示平台已记录通过；对已通过任务的重复提交平台会正常计 0 分，
 * 未计分题型（scoreDetail 全 0，如 discussion）的 0 分也不代表答错，这两种 0 分都不触发重做，
 * 避免把“0 分正常计分”误标为需重做并反复作答。
 */
export function shouldRedoTask(task) {
  if (!task || !task.required) return false;
  if (task.graded === false) return false;
  const score = Number(task.score);
  if (!Number.isFinite(score)) return false;
  return score > 0 && score < REDO_SCORE_THRESHOLD;
}

export async function fetchModuleScores(cdp, active, taskIds) {
  const ids = [...new Set((taskIds || []).filter(Boolean))];
  if (!ids.length) return {};
  const instance = active.tutorial.instanceId;
  const headers = progressHeaders(active);
  const script = `(async () => {
    const ids = ${JSON.stringify(ids)};
    const base = ${JSON.stringify(`${UCONTENT}/api/mobile/user_module/${instance}/`)};
    const headers = ${JSON.stringify(headers)};
    const out = {};
    const one = async (id) => {
      try {
        const url = base + encodeURIComponent(id);
        const plainRes = await fetch(url, { credentials: 'include', headers });
        if (!plainRes.ok) return null;
        const plain = await plainRes.json();
        const version = plain && plain.data && plain.data.state && plain.data.state.version;
        if (!version) return null;
        const modRes = await fetch(url + '-' + encodeURIComponent(String(version)), { credentials: 'include', headers });
        if (!modRes.ok) return null;
        const mod = await modRes.json();
        const info = mod && mod.data && mod.data.state && mod.data.state.__EXTEND_DATA__ && mod.data.state.__EXTEND_DATA__.__SUBMIT_INFO__;
        if (!info) return null;
        const st = info.state || {};
        let score = st.score_avg;
        if (score === undefined || score === null) {
          const pct = info.record_grade && info.record_grade.scorePct !== undefined ? info.record_grade.scorePct : st.score_pct;
          if (pct !== undefined && pct !== null && Number.isFinite(Number(pct))) score = Number(pct) * 100;
        }
        if (score === undefined || score === null || !Number.isFinite(Number(score))) return null;
        return { score: Number(score), scorePct: info.record_grade && info.record_grade.scorePct !== undefined ? info.record_grade.scorePct : (st.score_pct ?? null), version };
      } catch { return null; }
    };
    const queue = ids.slice();
    const workers = Array.from({ length: Math.min(6, queue.length) }, async () => {
      while (queue.length) {
        const id = queue.shift();
        out[id] = await one(id);
      }
    });
    await Promise.all(workers);
    return out;
  })()`;
  const raw = await evaluate(cdp, script, { timeoutMs: 120000 }).catch(() => null);
  return raw && typeof raw === 'object' ? raw : {};
}

/**
 * 词汇学练 (vocabulary-learn-practice) is delivered as an encrypted `unipus.<hex>` payload.
 * The PC player never renders it, but the mobile endpoints used by the app accept the same
 * content/answer/submit calls, so we can complete these required leaves directly.
 */
export function decryptUnipusPayload(cipher, key) {
  if (typeof cipher !== 'string' || !cipher.startsWith('unipus.')) return cipher;
  const hex = cipher.slice(7);
  const decipher = crypto.createDecipheriv('aes-128-ecb', Buffer.from('1a2b3c4d' + String(key ?? ''), 'utf8'), null);
  decipher.setAutoPadding(false);
  const out = Buffer.concat([decipher.update(Buffer.from(hex, 'hex')), decipher.final()]);
  let end = out.length;
  while (end > 0 && out[end - 1] === 0) end--;
  return out.subarray(0, end).toString('utf8');
}

/** Parse decrypted JSON while keeping 16+ digit numeric ids as strings (JS numbers would round them). */
export function parseUnipusJson(text) {
  return JSON.parse(String(text).replace(/("(?:id|quesId|instanceId)":)(\d{16,})/g, '$1"$2"'));
}

function buildDictationRecords(word, bank) {
  const used = new Set();
  const records = [];
  for (const ch of String(word || '')) {
    let index = -1;
    for (let i = 0; i < bank.length; i++) {
      if (bank[i] === ch && !used.has(i)) { index = i; break; }
    }
    if (index < 0) return null;
    used.add(index);
    records.push({ value: ch, index });
  }
  return records;
}

function buildVocabPracticeAnswer(content, answerItem) {
  const replyType = String(content?.replyType || content?.type || '');
  if (replyType === 'vocabulary') {
    return {
      answer: { value: [], children: [{ value: [], isDone: true }], progress: {}, record: { url: '' } },
      answerVersion: 2,
      judgeValue: '',
    };
  }
  const parsed = answerItem?.answer ? JSON.parse(answerItem.answer) : null;
  const answerText = String(parsed?.children?.[0]?.answers?.[0] ?? '');
  if (replyType === 'word-dictation') {
    const bank = String(content?.children?.[0]?.options?.[0]?.value || '');
    const records = buildDictationRecords(answerText, bank);
    const child = { value: [answerText], isDone: true };
    if (records) child.extra = { records };
    return { answer: { value: [], children: [child] }, answerVersion: answerText.length || 1, judgeValue: answerText };
  }
  return { answer: { value: [], children: [{ value: [answerText], isDone: true }] }, answerVersion: 1, judgeValue: answerText };
}

export function buildVocabPracticePayload(contentItems, answerItems, { courseId, groupId, openId, courseVersion = 0 } = {}) {
  const answers = Array.isArray(answerItems) ? answerItems : [];
  const answerById = new Map(answers.map((item) => [String(item.id), item]));
  const quesDatas = [];
  const isCompleted = [];
  const judges = [];
  for (let i = 0; i < (contentItems || []).length; i++) {
    const item = contentItems[i];
    const content = typeof item.content === 'string' ? JSON.parse(item.content) : (item.content || {});
    const answerItem = answerById.get(String(item.id)) || answers[i] || {};
    const built = buildVocabPracticeAnswer(content, answerItem);
    quesDatas.push({
      instanceId: String(item.id),
      answer: JSON.stringify(built.answer),
      context: JSON.stringify({ state: 'submitted' }),
      contextVersion: 1,
      answerVersion: built.answerVersion,
    });
    const isStudy = Number(content.category) === 0 || /^(discussion|rich-text-read)$/i.test(String(content.type || ''));
    if (!isStudy) {
      isCompleted.push(true);
      judges.push({
        value: built.judgeValue,
        question_type: String(content.type || ''),
        reply_type: String(content.replyType || content.children?.[0]?.replyType || content.type || ''),
        versions: { course: Number(courseVersion) || 0, group: 1, template: 1, answer: 3, content: 0 },
        payloads: [],
      });
    }
  }
  return {
    quesDatas,
    groupId,
    isCompleted,
    thirdPartyJudges: JSON.stringify(judges),
    submitType: isCompleted.length > 0 ? 1 : 2,
    hideLoading: false,
    associationGroupId: '',
    associationUnitId: '',
    courseId,
    openId,
    version: 'default',
  };
}

/** Complete one required 词汇学练 leaf through the mobile content/answer/submit endpoints. */
export async function completeVocabPractice(active, task, { shouldStop = () => false } = {}) {
  const tab = await getTab('P');
  if (!tab) throw new CompanionError('E_PLAYER_TAB_MISSING', '学习窗口未打开，请重新选择课程。');
  const instance = active?.tutorial?.instanceId;
  const groupId = task?.id;
  const openId = active?.ssoId;
  if (!instance || !groupId || !openId) {
    throw new CompanionError('E_VOCAB_PRACTICE_INPUT', '课程或用户信息不完整，请重新选择课程。');
  }
  let cdp;
  try {
    cdp = await connectCDP(tab.wsUrl, 'tab P');
    const headers = progressHeaders(active);
    const waitHuman = async (minMs, jitterMs = 0) => {
      if (shouldStop()) return false;
      if (!humanPacingEnabled()) return true;
      const total = Math.max(0, Number(minMs) || 0) + Math.random() * Math.max(0, Number(jitterMs) || 0);
      const end = Date.now() + total;
      while (Date.now() < end) {
        if (shouldStop()) return false;
        await sleep(Math.min(500, Math.max(40, end - Date.now())));
      }
      return !shouldStop();
    };
    let courseVersion = numberOr(active.courseVersion, 0);
    if (!courseVersion) {
      const treeResponse = await pageFetch(cdp, `${UCONTENT}/course/api/course/${instance}/default`, { headers });
      courseVersion = numberOr(treeResponse.json?.version, 0);
      if (courseVersion) active.courseVersion = courseVersion;
    }
    const contentRes = await pageFetch(cdp, `${UCONTENT}/course/api/v3/content/${instance}/${groupId}/default`, { headers });
    if (contentRes.status !== 200 || contentRes.json?.code !== 0) {
      throw new CompanionError('E_VOCAB_PRACTICE_CONTENT', '获取词汇学练内容失败。', '', { status: contentRes.status, code: contentRes.json?.code });
    }
    const contentItems = parseUnipusJson(decryptUnipusPayload(contentRes.json.content, contentRes.json.k));
    // Simulate the learn phase: read the vocabulary card words at a human pace.
    let wordCount = 0;
    for (const item of contentItems) {
      let content = item?.content;
      try { content = typeof content === 'string' ? JSON.parse(content) : content; } catch { content = null; }
      if (/^vocabulary$/i.test(String(content?.type || content?.replyType || ''))) {
        wordCount = Array.isArray(content?.contents) ? content.contents.length : 0;
        break;
      }
    }
    const learnMs = wordCount > 0
      ? Math.min(25000, Math.max(4000, wordCount * (900 + Math.random() * 800)))
      : 4000 + Math.random() * 3000;
    if (!(await waitHuman(learnMs, 0))) return { ok: false, stopped: true };
    const answerRes = await pageFetch(cdp, `${UCONTENT}/course/api/v3/answer/${instance}/${groupId}/default`, { headers });
    if (answerRes.status !== 200 || answerRes.json?.code !== 0) {
      throw new CompanionError('E_VOCAB_PRACTICE_ANSWER', '获取词汇学练答案失败。', '', { status: answerRes.status, code: answerRes.json?.code });
    }
    const answerItems = parseUnipusJson(decryptUnipusPayload(answerRes.json.data ?? answerRes.json.content, answerRes.json.k));
    // Simulate answering each practice question with per-question think time before submitting.
    const scoredCount = Math.max(1, contentItems.length - 1);
    const answerMs = Math.min(90000, Math.max(6000, scoredCount * (1500 + Math.random() * 2200)));
    if (!(await waitHuman(answerMs, 0))) return { ok: false, stopped: true };
    if (!(await waitHuman(1500, 1800))) return { ok: false, stopped: true };
    const body = buildVocabPracticePayload(contentItems, answerItems, { courseId: instance, groupId, openId, courseVersion });
    const submitRes = await pageFetch(cdp, `${UCONTENT}/course/api/v3/newExploration/submit`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' },
      body,
      timeoutMs: 60000,
    });
    if (submitRes.status !== 200 || submitRes.json?.code !== 0) {
      throw new CompanionError('E_VOCAB_PRACTICE_SUBMIT', '词汇学练提交失败。', '', { status: submitRes.status, code: submitRes.json?.code, message: submitRes.json?.message });
    }
    const submitState = submitRes.json?.data?.state || {};
    await waitHuman(1200, 1800);
    const progressRes = await pageFetch(cdp, `${UCONTENT}/api/mobile/user_module/${instance}/${groupId}/progress/v2`, { headers });
    const progressState = progressRes.json?.data?.state || {};
    const passed = Number(progressState.state || submitState.state || 0) === 1
      || Number(progressState.score_avg ?? submitState.score_avg ?? 0) > 0;
    if (!passed) throw new CompanionError('E_VOCAB_PRACTICE_VERIFY', '词汇学练提交后进度未更新。');
    return {
      ok: true,
      score: progressState.score_avg ?? submitState.score_avg ?? null,
      scorePct: progressState.score_pct ?? submitState.score_pct ?? null,
    };
  } finally {
    if (cdp) cdp.close();
  }
}

export async function loadInventory(active, { refreshScores = false } = {}) {
  const tab = await getTab('P');
  if (!tab) throw new CompanionError('E_PLAYER_TAB_MISSING', '学习窗口未打开，请重新选择课程。');
  const instance = active.tutorial.instanceId;
  const ssoId = active.ssoId;
  if (!instance || !ssoId) throw new CompanionError('E_INVENTORY_INPUT', '课程或用户信息不完整，请重新选择课程。');

  let cdp;
  try {
    cdp = await connectCDP(tab.wsUrl, 'tab P');
    const headers = progressHeaders(active);
    const treeResponse = await pageFetch(cdp, `${UCONTENT}/course/api/course/${instance}/default`, { headers });
    if (treeResponse.status !== 200 || treeResponse.json?.code !== 0) {
      throw new CompanionError('E_TREE', '获取课程任务目录失败，请重新选择课程后再试。', '', { status: treeResponse.status, code: treeResponse.json?.code });
    }
    let tree = treeResponse.json.course;
    if (typeof tree === 'string') tree = JSON.parse(tree);
    if (!tree?.units) throw new CompanionError('E_TREE_SHAPE', '课程目录结构异常，暂时无法读取。');
    const courseVersion = numberOr(treeResponse.json.version, 0);
    active.courseVersion = courseVersion;

    const units = tree.units.map((unit) => unit.url).filter(Boolean);
    const progressByUnit = await fetchUnitProgress(cdp, active, instance, ssoId, units);
    if (!Object.keys(progressByUnit).length) {
      throw new CompanionError('E_PROGRESS', '获取学习进度失败，登录可能已过期，请重新登录。');
    }

    const inventory = flattenTaskTree(tree, progressByUnit);
    const cache = active.scoreCache || (active.scoreCache = {});
    const now = Date.now();
    const scoreIds = inventory.tasks
      .filter((task) => task.required && task.kind === 'quiz' && task.complete && (refreshScores || !cache[task.id] || now - Number(cache[task.id].at || 0) > SCORE_CACHE_TTL))
      .map((task) => task.id);
    let scoreMap = {};
    if (scoreIds.length) {
      try { scoreMap = await fetchModuleScores(cdp, active, scoreIds); } catch {}
    }
    for (const task of inventory.tasks) {
      if (task.kind !== 'quiz') continue;
      if (!task.complete) {
        task.score = null;
        task.scorePct = null;
        task.needsRedo = false;
        continue;
      }
      const info = scoreMap[task.id] || cache[task.id] || null;
      if (info) {
        task.score = Number(info.score);
        task.scorePct = info.scorePct ?? null;
        cache[task.id] = { ...info, at: info.at || now };
      } else {
        task.score = null;
        task.scorePct = null;
      }
      task.needsRedo = shouldRedoTask(task);
    }
    let lastRecord = null;
    try {
      const root = await pageFetch(cdp, `${UCONTENT}/course/api/v2/course_progress/${instance}/${ssoId}/default`, { headers });
      lastRecord = root.json?.rt?.last_record || null;
    } catch {}

    return { tree, units, tasks: inventory.tasks, missingProgress: inventory.missing, lastRecord, courseVersion };
  } finally {
    if (cdp) cdp.close();
  }
}

export async function refreshTaskProgress(active, task) {
  if (!task?.unit || !active?.ssoId || !active?.playerAuth) return null;
  const tab = await getTab('P');
  if (!tab) return null;
  let cdp;
  try {
    cdp = await connectCDP(tab.wsUrl, 'tab P');
    const headers = progressHeaders(active);
    const response = await pageFetch(cdp, `${UCONTENT}/course/api/v2/course_progress/${active.tutorial.instanceId}/${task.unit}/${active.ssoId}/default`, { headers });
    const leaf = response.status === 200 ? response.json?.rt?.leafs?.[task.id] : null;
    if (!leaf) return null;
    const pass = Number(leaf.state?.pass || 0);
    const pass2 = Number(leaf.state?.pass2 || 0);
    task.pass = pass;
    task.pass2 = pass2;
    task.complete = pass > 0 || pass2 > 0;
    task.duration = numberOr(leaf.duration, task.duration);
    if (task.kind === 'quiz') {
      if (task.complete) {
        let info = null;
        try {
          const scoreMap = await fetchModuleScores(cdp, active, [task.id]);
          info = scoreMap[task.id] || null;
        } catch {}
        if (info) {
          task.score = Number(info.score);
          task.scorePct = info.scorePct ?? null;
          active.scoreCache = active.scoreCache || {};
          active.scoreCache[task.id] = { ...info, at: Date.now() };
        }
        task.needsRedo = shouldRedoTask(task);
      } else {
        task.score = null;
        task.scorePct = null;
        task.needsRedo = false;
      }
    }
    return leaf;
  } finally {
    if (cdp) cdp.close();
  }
}

export async function capturePlayerAuth(wsUrl, { timeoutMs = 22000 } = {}) {
  const cdp = await connectCDP(wsUrl, 'player-auth');
  const captured = {};
  let off = () => {};
  try {
    off = cdp.onEvent((message) => {
      if (message.method !== 'Network.requestWillBeSent') return;
      const request = message.params?.request || {};
      const url = String(request.url || '');
      if (!url.includes('/course/api/course/')) return;
      const headers = request.headers || {};
      const authorization = headers.Authorization || headers.authorization;
      const token = headers['x-annotator-auth-token'] || headers['X-Annotator-Auth-Token'];
      if (authorization) captured.Authorization = authorization;
      if (token) captured['x-annotator-auth-token'] = token;
    });
    await cdp.send('Network.enable');
    await cdp.send('Page.enable');
    await cdp.send('Page.bringToFront').catch(() => {});
    await cdp.send('Page.reload', { ignoreCache: false }).catch(() => {});

    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (captured.Authorization && captured['x-annotator-auth-token']) return captured;
      await sleep(300);
    }
    throw new CompanionError('E_PLAYER_AUTH', '未能读取学习页面的会话信息；请确认学习窗口已加载完成并重新选择课程。');
  } finally {
    off();
    cdp.close();
  }
}

/** Open the tutorial player and read its required-only task/progress inventory. */
export async function enterTutorial(tutorial, auth) {
  const url = playerUrlFor(tutorial, '');
  let page = null;
  try {
    page = await openTab('P', url, { waitMs: 18000 });
  } catch (error) {
    throw new CompanionError('E_PLAYER_OPEN', '打开课程学习窗口失败：' + (error?.message || error));
  }
  const playerAuth = await capturePlayerAuth(page.wsUrl);
  const active = {
    tutorial,
    playerBase: url,
    playerAuth,
    auth: auth ? { ...auth } : null,
    ssoId: auth?.ssoId || '',
    currentTaskId: null,
    media: null,
  };
  const inventory = await loadInventory(active);
  // A bare player URL can remain stuck on "程序正在初始化"; open a concrete task
  // (first unfinished required one) so the tab is usable immediately. 词汇学练 has no
  // desktop page and would redirect, so never use it as the initial page.
  const initialTask = inventory.tasks.find((task) => !task.complete && task.kind !== 'vocab-practice')
    || inventory.tasks.find((task) => task.kind !== 'vocab-practice')
    || null;
  if (initialTask) {
    try {
      const tab = await getTab('P');
      if (tab) {
        const cdp = await connectCDP(tab.wsUrl, 'initial-task');
        try {
          await gotoLeaf(cdp, url + '#/' + tutorial.instanceId + '/courseware/' + initialTask.path, { timeoutMs: 20000 });
        } finally {
          cdp.close();
        }
      }
    } catch {}
  }
  return { ...active, ...inventory };
}

export async function injectLib(cdp) {
  await evaluate(cdp, PLAYER_LIB, { timeoutMs: 15000 });
  return true;
}

export async function callPlayer(cdp, method, args = [], opts = {}) {
  const expression = '(()=>{const L=globalThis.__DSH_UNIPUS__;if(!L)throw new Error("player library not injected");return L[' + JSON.stringify(method) + '](...' + JSON.stringify(args) + ');})()';
  return await evaluate(cdp, expression, { timeoutMs: opts.timeoutMs || 20000 });
}

export async function trustedClick(cdp, x, y, { human = false } = {}) {
  if (human) {
    const vp = await evaluate(cdp, '({w: innerWidth, h: innerHeight})', { timeoutMs: 5000 });
    if (x < 1 || y < 1 || x > vp.w - 1 || y > vp.h - 1) {
      throw new CompanionError('E_CLICK_VIEWPORT', '点击目标不在视口内。', '', { x, y, vp });
    }
    await humanPause(1500, 1500);
    return await humanClick(cdp, { x, y });
  }
  for (const [type, button, buttons] of [['mouseMoved', 'none', 0], ['mousePressed', 'left', 1], ['mouseReleased', 'left', 0]]) {
    await cdp.send('Input.dispatchMouseEvent', { type, x: Math.round(x), y: Math.round(y), button, buttons, clickCount: type === 'mouseMoved' ? 0 : 1, pointerType: 'mouse' }, 8000);
    await sleep(type === 'mouseMoved' ? 80 : 60);
  }
  return { landing: { x: Math.round(x), y: Math.round(y) } };
}

export async function snapshotCurrent(cdp) {
  await injectLib(cdp);
  return await callPlayer(cdp, 'snapshot', [], { timeoutMs: 25000 });
}

export async function dismissNotice(cdp, { max = 4 } = {}) {
  await injectLib(cdp);
  for (let i = 0; i < max; i++) {
    const target = await callPlayer(cdp, 'noticeTarget');
    if (!target) return { dismissed: true, attempts: i };
    await trustedClick(cdp, target.x, target.y, { human: true });
    await sleep(700 + Math.random() * 500);
    const snap = await callPlayer(cdp, 'snapshot', [], { timeoutMs: 20000 }).catch(() => null);
    if (snap && !snap.noticeVisible) return { dismissed: true, attempts: i + 1 };
  }
  return { dismissed: false, attempts: max };
}

export async function waitPlayerReady(cdp, { timeoutMs = 30000 } = {}) {
  const started = Date.now();
  let last = null;
  while (Date.now() - started < timeoutMs) {
    try {
      await injectLib(cdp);
      const snap = await callPlayer(cdp, 'snapshot', [], { timeoutMs: 12000 });
      last = snap;
      if (snap.isPlayer && !snap.initializing && snap.mainText.length > 80 && !/^加载中$/.test(snap.mainText) && !/加载中$/.test(snap.mainText.slice(-12))) {
        return snap;
      }
    } catch {}
    await sleep(700);
  }
  if (last) return last;
  throw new CompanionError('E_PLAYER_TIMEOUT', '播放器页面尚未就绪。', '确认登录态及网络后重试。');
}

export async function gotoLeaf(cdp, url, { timeoutMs = 35000 } = {}) {
  const expected = pathFromUrl(url);
  await cdp.send('Page.bringToFront').catch(() => {});
  await cdp.send('Page.navigate', { url }).catch(() => {});
  await sleep(1200);
  if (expected && (await currentLeafPath(cdp)) !== expected) {
    // Route sync on the current page can overwrite the hash before it settles.
    await cdp.send('Page.navigate', { url }).catch(() => {});
    await sleep(1200);
  }
  // Let the SPA finish its hash-route transition. Reloading too early (e.g. 900ms
  // after changing hash) makes the platform reset to the first video of Unit 1.
  await sleep(2500);
  let quick = null;
  try {
    await injectLib(cdp);
    quick = await callPlayer(cdp, 'snapshot', [], { timeoutMs: 12000 });
  } catch {}
  if (quick?.initializing) {
    // The platform app can stay stuck on "程序正在初始化，请耐心等待" when opened
    // from a bare base URL. Reload now that the target hash is stable.
    await cdp.send('Page.reload', { ignoreCache: false }).catch(() => {});
    await sleep(4500);
  }
  let snap = await waitPlayerReady(cdp, { timeoutMs: Math.min(timeoutMs, 12000) }).catch(() => null);
  let actual = await currentLeafPath(cdp);
  if (!snap?.isPlayer || snap.initializing || (expected && actual !== expected)) {
    if (expected && actual !== expected) {
      await cdp.send('Page.navigate', { url }).catch(() => {});
      await sleep(1800);
      actual = await currentLeafPath(cdp);
    }
    if (!snap?.isPlayer || snap.initializing || (expected && actual !== expected)) {
      // Only reload after the route has settled, and re-wait for the player.
      await cdp.send('Page.reload', { ignoreCache: false }).catch(() => {});
      await sleep(4500);
      snap = await waitPlayerReady(cdp, { timeoutMs });
    }
  }
  if (snap?.initializing) {
    throw new CompanionError('E_PLAYER_INIT_STUCK', '学习页面一直停在“程序正在初始化”，请重新选择课程或刷新学习窗口。');
  }
  // Some learning notices appear slightly after the player content renders.
  await sleep(1200);
  for (let i = 0; i < 4; i++) {
    const result = await dismissNotice(cdp).catch(() => ({ dismissed: false, attempts: 0 }));
    if (result.dismissed) {
      if (result.attempts > 0) {
        await sleep(700);
        continue;
      }
      break;
    }
    await sleep(1000);
  }
  snap = await callPlayer(cdp, 'snapshot', [], { timeoutMs: 20000 }).catch(() => snap);
  if (snap?.noticeVisible) {
    await dismissNotice(cdp, { max: 3 }).catch(() => ({ dismissed: false }));
    snap = await callPlayer(cdp, 'snapshot', [], { timeoutMs: 20000 }).catch(() => snap);
  }
  return snap;
}

const MOBILE_TASK_RE = /(手机端|移动端|手机作答|手机完成|手机扫码|手机答题|扫码作答|扫码完成|扫码提交)/i;

export function classifySnapshot(snap, task) {
  if (!snap || !snap.isPlayer) return 'not-player';
  // Mobile-only exercises are skipped before inspecting controls/media.
  if (snap.mobileOnly) return 'mobile';
  if (MOBILE_TASK_RE.test([task?.title, task?.name, task?.base].filter(Boolean).join(' '))) return 'mobile';
  if (task?.likelyManual) return 'manual';
  if (snap.vocabulary || task?.kind === 'vocabulary' || /^vocabulary$/i.test(task?.base || '')) return 'vocabulary';
  if ((snap.choices && snap.choices.length) || (snap.blanks && snap.blanks.length) || (snap.textareas || 0) > 0) return 'quiz';
  if (snap.sequence && snap.sequence.words?.length && snap.sequence.definitions?.length) return 'quiz';
  if (snap.richText || /^rich-text-read$/i.test(task?.base || '')) return 'reading';
  const p = snap.primaryMediaIndex;
  if (p >= 0 && snap.media?.[p]) {
    if (snap.media[p].tag === 'video' && snap.media[p].visible) return 'video';
    if (snap.media[p].tag === 'audio' && !snap.media[p].visible && (snap.mainText || '').length > 600) return 'reading';
    return 'reading-audio';
  }
  if (/roleplay|presentation|discussion|multimedia|record/i.test(snap.mainText || '')) return 'manual';
  if (task?.tab === 'reading' || task?.tab === 'text' || task?.tab === 'check' || (snap.mainText || '').length > 250) return 'reading';
  return 'unknown';
}

export function compactSnapshot(snap) {
  return {
    title: snap.title,
    headings: snap.headings,
    tabs: snap.tabs,
    mainTextLength: (snap.mainText || '').length,
    choiceCount: snap.choices?.length || 0,
    blankCount: snap.blanks?.length || 0,
    sequenceWordCount: snap.sequence?.words?.length || 0,
    wordBankCount: snap.wordBank?.length || 0,
    primaryMedia: snap.primaryMediaIndex >= 0 ? snap.media?.[snap.primaryMediaIndex] : null,
    dialogs: snap.dialogs,
    footerButtons: snap.footerButtons,
    mobileOnly: Boolean(snap.mobileOnly),
    mobileHints: snap.mobileHints || [],
  };
}

/** Public, serializable quiz snapshot exposed to the panel (no credentials or media URLs). */
export function publicQuizSnapshot(snap) {
  const media = snap.primaryMediaIndex >= 0 ? snap.media?.[snap.primaryMediaIndex] : null;
  return {
    title: snap.title || '',
    mainText: String(snap.mainText || '').slice(0, 12000),
    materialText: String(snap.materialText || '').slice(0, 4000),
    choices: (snap.choices || []).map((g) => ({
      id: g.id,
      kind: g.kind || 'choice',
      prompt: g.prompt || '',
      multiHint: Boolean(g.multiHint),
      current: g.current || '',
      selected: Boolean(g.selected),
      options: (g.options || []).map((o) => ({ key: o.key, text: o.text })),
    })),
    blanks: (snap.blanks || []).map((b) => ({
      id: b.id,
      number: b.number ?? null,
      prompt: b.prompt || '',
      placeholder: b.placeholder || '',
      maxLength: b.maxLength ?? null,
      tag: b.tag || '',
    })),
    directions: String(snap.directions || '').slice(0, 1000),
    wordBank: Array.isArray(snap.wordBank) ? snap.wordBank.slice(0, 80) : [],
    sequence: snap.sequence && snap.sequence.words?.length ? {
      words: snap.sequence.words.map((w) => ({ id: w.id, number: w.number, text: w.text })),
      definitions: (snap.sequence.definitions || []).map((d) => ({ key: d.key, text: d.text })),
      order: (snap.sequence.order || []).slice(),
    } : null,
    primaryMedia: media ? { tag: media.tag, duration: media.duration, visible: media.visible } : null,
    footerButtons: snap.footerButtons || [],
    mobileOnly: Boolean(snap.mobileOnly),
    mobileHints: snap.mobileHints || [],
  };
}

function normalizeChoiceKeys(value, options) {
  let keys = [];
  if (Array.isArray(value)) {
    keys = value.map((x) => String(x).trim());
  } else {
    const s = String(value ?? '').trim();
    if (!s) return [];
    if (/^[A-Za-z](?:[\s,;/|]+[A-Za-z])+$/.test(s)) keys = s.toUpperCase().split(/[\s,;/|]+/);
    else if (/^[A-Za-z]{2,8}$/.test(s) && s.toUpperCase().split('').every((ch) => options.some((o) => o.key === ch))) keys = s.toUpperCase().split('');
    else keys = [s];
  }
  const out = [];
  for (const k of keys) {
    const up = k.toUpperCase();
    let opt = options.find((o) => o.key === up);
    if (!opt) {
      const low = k.toLowerCase();
      opt = options.find((o) => o.text.toLowerCase() === low) || options.find((o) => o.text.toLowerCase().includes(low));
    }
    if (opt && !out.includes(opt.key)) out.push(opt.key);
  }
  return out;
}

export async function applyAnswers(cdp, snap, answers) {
  const results = [];
  const map = answers?.answers && typeof answers.answers === 'object' ? answers.answers : answers;
  if (!map || typeof map !== 'object' || Array.isArray(map)) {
    throw new CompanionError('E_ANSWER_SHAPE', '答案格式应为 { "choice-1":"C", "blank-1":"答案" }。');
  }
  await humanPause(2000, 3000);
  const choiceGroups = (snap.choices || []).filter((g) => g.kind !== 'dropdown');
  const dropdownGroups = (snap.choices || []).filter((g) => g.kind === 'dropdown');
  for (const g of choiceGroups) {
    if (!(g.id in map)) continue;
    const desired = normalizeChoiceKeys(map[g.id], g.options || []);
    if (!desired.length) {
      results.push({ id: g.id, ok: false, error: 'no matching option', value: map[g.id] });
      continue;
    }
    const multi = g.multiHint;
    const clicks = [];
    for (const key of desired) {
      const cur = (await callPlayer(cdp, 'choiceState', [g.id]) || []).find((x) => x.key === key);
      if (cur?.selectedHint && (multi || desired.length === 1)) continue;
      const target = await callPlayer(cdp, 'optionTarget', [g.id, key]);
      if (!target || target.error) {
        results.push({ id: g.id, ok: false, error: target?.error || 'target missing', key });
        continue;
      }
      await trustedClick(cdp, target.x, target.y, { human: true });
      clicks.push(key);
      await sleep(320 + Math.random() * 380);
    }
    const after = await callPlayer(cdp, 'choiceState', [g.id]);
    const selected = (after || []).filter((x) => x.selectedHint).map((x) => x.key);
    const satisfied = desired.every((key) => selected.includes(key));
    results.push({ id: g.id, ok: satisfied, desired, clicked: clicks, state: after });
  }
  const normText = (s) => String(s == null ? '' : s).replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  for (const g of dropdownGroups) {
    if (!(g.id in map)) continue;
    const desired = normalizeChoiceKeys(map[g.id], g.options || []);
    if (!desired.length) {
      results.push({ id: g.id, ok: false, error: 'no matching option', value: map[g.id] });
      continue;
    }
    if (desired.length !== 1) {
      results.push({ id: g.id, ok: false, error: 'inline dropdown accepts exactly one option', value: map[g.id] });
      continue;
    }
    const key = desired[0];
    const option = (g.options || []).find((o) => o.key === key);
    const desiredText = option?.text || key;
    const wrapperIndex = Number.isInteger(g.wrapperIndex) ? g.wrapperIndex : dropdownGroups.indexOf(g);
    const matches = (state) => Boolean(state?.selected) && normText(state.text) === normText(desiredText);
    const before = await callPlayer(cdp, 'dropdownState', [wrapperIndex]);
    if (matches(before)) {
      results.push({ id: g.id, ok: true, desired: [key], desiredText, clicked: [], alreadySelected: true, state: before });
      continue;
    }
    const clicks = [];
    let lastError = '';
    let finalState = before;
    let done = false;
    for (let attempt = 0; attempt < 2 && !done; attempt++) {
      const trigger = await callPlayer(cdp, 'dropdownTriggerTarget', [wrapperIndex]);
      if (!trigger || trigger.error) { lastError = trigger?.error || 'dropdown trigger missing'; break; }
      await trustedClick(cdp, trigger.x, trigger.y, { human: true });
      await sleep(520 + Math.random() * 480);
      const target = await callPlayer(cdp, 'dropdownOptionTarget', [wrapperIndex, key]);
      if (!target || target.error) {
        lastError = target?.error || 'dropdown option missing';
        await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }).catch(() => {});
        await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }).catch(() => {});
        await sleep(250);
        continue;
      }
      await trustedClick(cdp, target.x, target.y, { human: true });
      clicks.push(key);
      await sleep(420 + Math.random() * 420);
      finalState = await callPlayer(cdp, 'dropdownState', [wrapperIndex]);
      if (matches(finalState)) { done = true; lastError = ''; }
      else lastError = 'selection did not stick';
    }
    if (!done) finalState = await callPlayer(cdp, 'dropdownState', [wrapperIndex]).catch(() => finalState);
    results.push({ id: g.id, ok: done, desired: [key], desiredText, clicked: clicks, error: done ? undefined : (lastError || 'selection failed'), state: finalState });
  }
  for (const b of snap.blanks || []) {
    if (!(b.id in map)) continue;
    const value = Array.isArray(map[b.id]) ? map[b.id].join(' ') : String(map[b.id] ?? '');
    await humanPause(1500, 1500);
    const result = await callPlayer(cdp, 'fillBlank', [b.id, value]);
    results.push({ id: b.id, ok: Boolean(result?.ok), value: result?.value, tag: result?.tag, error: result?.error });
    await sleep(240 + Math.random() * 320);
  }
  if (snap.sequence?.words?.length && snap.sequence?.definitions?.length) {
    const sequenceResults = await applySequenceAnswers(cdp, snap.sequence, map);
    results.push(...sequenceResults);
  }
  const missing = [];
  for (const g of snap.choices || []) if (!(g.id in map)) missing.push(g.id);
  for (const b of snap.blanks || []) if (!(b.id in map)) missing.push(b.id);
  for (const w of snap.sequence?.words || []) if (!(w.id in map)) missing.push(w.id);
  return { ok: !missing.length && results.every((r) => r.ok !== false), applied: results, missing };
}

async function dragBetween(cdp, from, to, { steps = 10 } = {}) {
  const startX = Math.round(Number(from.x));
  const startY = Math.round(Number(from.y));
  const endX = Math.round(Number(to.x));
  const endY = Math.round(Number(to.y));
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: startX, y: startY, button: 'none', buttons: 0, pointerType: 'mouse' }, 8000).catch(() => {});
  await sleep(80);
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: startX, y: startY, button: 'left', buttons: 1, clickCount: 1, pointerType: 'mouse' }, 8000);
  for (let i = 1; i <= steps; i++) {
    const x = Math.round(startX + (endX - startX) * i / steps);
    const y = Math.round(startY + (endY - startY) * i / steps);
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'left', buttons: 1, pointerType: 'mouse' }, 8000);
    await sleep(35);
  }
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: endX, y: endY, button: 'left', buttons: 0, clickCount: 1, pointerType: 'mouse' }, 8000);
}

async function applySequenceAnswers(cdp, sequence, map) {
  const words = sequence.words || [];
  const definitions = sequence.definitions || [];
  const results = [];
  const desired = [];
  for (const word of words) {
    if (!(word.id in map)) continue;
    const keys = normalizeChoiceKeys(map[word.id], definitions);
    if (!keys.length) {
      results.push({ id: word.id, ok: false, error: 'no matching definition', value: map[word.id] });
      continue;
    }
    desired.push(keys[0]);
  }
  if (desired.length !== words.length) return results;
  if (new Set(desired).size !== desired.length) {
    results.push({ id: 'sequence', ok: false, error: 'duplicate definition assignment', desired });
    return results;
  }
  let state = await callPlayer(cdp, 'sequenceState').catch(() => null);
  if (!state || !Array.isArray(state.order)) {
    results.push({ id: 'sequence', ok: false, error: 'sequence state missing' });
    return results;
  }
  let order = state.order.slice();
  let moved = 0;
  for (let targetIndex = 0; targetIndex < desired.length; targetIndex++) {
    const want = desired[targetIndex];
    if (order[targetIndex] === want) continue;
    for (let attempt = 0; attempt < 3 && order[targetIndex] !== want; attempt++) {
      await humanPause(1500, 1500);
      // react-sortable-hoc 列表对可信鼠标拖拽不敏感：优先调用 React fiber 上的 onSortEnd。
      const fromIndex = order.indexOf(want);
      if (fromIndex >= 0) {
        const fiberMove = await callPlayer(cdp, 'sequenceSortMove', [fromIndex, targetIndex]).catch(() => null);
        if (fiberMove?.ok) {
          await sleep(520 + Math.random() * 420);
          const afterFiber = await callPlayer(cdp, 'sequenceState').catch(() => null);
          if (afterFiber && Array.isArray(afterFiber.order)) order = afterFiber.order.slice();
          moved += 1;
          if (order[targetIndex] === want) continue;
        }
      }
      const targetKey = order[targetIndex];
      const rects = await callPlayer(cdp, 'sequenceDragTargets', [want, targetKey]).catch(() => null);
      if (!rects || rects.error || !rects.from || !rects.to) {
        results.push({ id: 'sequence', ok: false, error: rects?.error || 'drag target missing', want, targetKey });
        return results;
      }
      await dragBetween(cdp, rects.from, rects.to);
      await sleep(520 + Math.random() * 420);
      const after = await callPlayer(cdp, 'sequenceState').catch(() => null);
      if (after && Array.isArray(after.order)) order = after.order.slice();
      moved += 1;
    }
  }
  const ok = desired.every((key, index) => order[index] === key);
  results.push({ id: 'sequence', ok, desired, order, moved });
  return results;
}

export async function clickByText(cdp, pattern, { human = false, withinDialog = false } = {}) {
  await injectLib(cdp);
  const scope = withinDialog ? '!!e.closest("[role=dialog],.ant-modal-confirm,.ant-modal-root")' : '!e.closest(".pc-slier-menu-container")';
  const expr = [
    '(()=>{const re=new RegExp(' + JSON.stringify(pattern) + ');',
    'const els=[...document.querySelectorAll(\'button,a,[role=button],.ant-btn,.ant-modal-confirm-btns button,.ant-modal-confirm-btns a,.question-common-course-page a.btn\')].filter(e=>{const r=e.getBoundingClientRect();const cs=getComputedStyle(e);return r.width>1&&r.height>1&&cs.display!=="none"&&cs.visibility!=="hidden"&&' + scope + ';});',
    'const el=els.find(e=>re.test((e.innerText||e.textContent||"").replace(/\\s+/g,"")));if(!el)return null;',
    'try{el.scrollIntoView({block:"center",inline:"center"});}catch{}',
    'const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,text:(el.innerText||"").trim(),tag:el.tagName,cls:String(el.className||"")};',
    '})()',
  ].join('\n');
  const target = await evaluate(cdp, expr, { timeoutMs: 12000 });
  if (!target) return null;
  const out = await trustedClick(cdp, target.x, target.y, { human });
  return { ...target, ...out };
}

async function humanReviewPause(cdp) {
  if (!humanPacingEnabled()) return;
  await humanPause(1800, 2600);
  try {
    const vp = await evaluate(cdp, '({w: Math.max(320, innerWidth || 1280), h: Math.max(240, innerHeight || 720)})', { timeoutMs: 5000 });
    const w = Number(vp?.w) || 1280;
    const h = Number(vp?.h) || 720;
    const x = Math.round(w * (0.25 + Math.random() * 0.5));
    const y = Math.round(h * (0.25 + Math.random() * 0.5));
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', buttons: 0, pointerType: 'mouse' }, 8000).catch(() => {});
    await sleep(140 + Math.random() * 220);
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: Math.random() < 0.5 ? -42 : 42, pointerType: 'mouse' }, 8000).catch(() => {});
  } catch {}
  await sleep(180 + Math.random() * 320);
}

export async function submitCurrent(cdp, { confirm = true, waitMs = 6000, human = true } = {}) {
  let snap = await snapshotCurrent(cdp);
  if (snap.noticeVisible) {
    await dismissNotice(cdp, { max: 3 }).catch(() => ({ dismissed: false }));
    snap = await snapshotCurrent(cdp).catch(() => snap);
  }
  if (!snap.choices?.length && !snap.blanks?.length && !snap.sequence?.words?.length) return { ok: false, error: 'no answer controls', snapshot: snap };
  await humanReviewPause(cdp);
  const clicked = await clickByText(cdp, '^(提交|提\\s*交|交卷|Submit)$', { human });
  if (!clicked) return { ok: false, error: 'submit button not found', snapshot: snap };
  await sleep(1100 + Math.random() * 900);
  let confirmClicked = null;
  if (confirm) {
    const state = await snapshotCurrent(cdp).catch(() => null);
    if (state?.dialogs?.length) {
      const confirmed = await clickByText(cdp, '^(确定|确认|继续提交|提交|确认提交)$', { human: true, withinDialog: true });
      if (confirmed) {
        confirmClicked = confirmed;
        await sleep(1400 + Math.random() * 1200);
      }
    }
  }
  const settleMs = Math.max(1000, Number(waitMs) || 6000) + Math.floor(Math.random() * 2500);
  await sleep(settleMs);
  let after = await snapshotCurrent(cdp).catch(() => null);
  if (!after?.result?.score) {
    await sleep(1200 + Math.random() * 800);
    const retry = await snapshotCurrent(cdp).catch(() => null);
    if (retry) after = retry;
  }
  return { ok: true, clicked, confirmClicked, after, submittedAt: new Date().toISOString() };
}

export async function watchMedia(cdp, { rate = 2, timeoutMs = 900000, preferredIndex, expectedPath = '', shouldStop = () => false, onTick = null, onResume = null } = {}) {
  await cdp.send('Page.bringToFront').catch(() => {});
  await injectLib(cdp);
  const snap = await snapshotCurrent(cdp);
  if (snap.noticeVisible) {
    await dismissNotice(cdp, { max: 3 }).catch(() => ({ dismissed: false }));
    await sleep(500);
  }
  const idx = Number.isInteger(preferredIndex) && preferredIndex >= 0 ? preferredIndex : snap.primaryMediaIndex;
  if (idx < 0 || !snap.media?.[idx]) {
    throw new CompanionError('E_NO_MEDIA', '当前任务没有可播放的媒体。', '', { media: snap.media });
  }
  const started = Date.now();
  let lastT = -1;
  let lastProgressAt = Date.now();
  let pausedSince = null;
  let pausedNotified = false;
  let resumes = 0;
  let noticeSince = null;
  let lastNoticeClickAt = 0;
  let seekAttempted = false;
  const seekDelay = 1200 + Math.random() * 1600;
  const first = await callPlayer(cdp, 'mediaCmd', ['play', rate, idx]);
  let lastInfo = first.media;
  if (onTick && lastInfo) onTick(lastInfo);
  while (Date.now() - started < timeoutMs) {
    if (shouldStop()) {
      await callPlayer(cdp, 'pauseAll').catch(() => {});
      return { ok: false, stopped: true, ended: false, index: idx, media: lastInfo, elapsedMs: Date.now() - started, rate, resumes };
    }
    // Real-time check twice per second so a paused video resumes almost immediately.
    await sleep(500);
    if (shouldStop()) {
      await callPlayer(cdp, 'pauseAll').catch(() => {});
      return { ok: false, stopped: true, ended: false, index: idx, media: lastInfo, elapsedMs: Date.now() - started, rate, resumes };
    }
    const r = await callPlayer(cdp, 'mediaCmd', ['rate', rate, idx]).catch(() => null);
    if (expectedPath && r?.leafPath && r.leafPath !== expectedPath) {
      return { ok: false, ended: false, stalled: true, reason: 'task-redirected', expectedPath, actualPath: r.leafPath, index: idx, media: r.media || lastInfo, elapsedMs: Date.now() - started, resumes };
    }
    if (r?.notice) {
      // A learning notice can pop up after navigation or while the video is running.
      // Dismiss it before trying to resume playback, otherwise play/pause loops forever.
      if (noticeSince === null) noticeSince = Date.now();
      if (Date.now() - noticeSince > 15000) {
        return { ok: false, ended: false, stalled: true, reason: 'notice-blocked', index: idx, media: r.media || lastInfo, elapsedMs: Date.now() - started, resumes };
      }
      if (Date.now() - lastNoticeClickAt > 1200) {
        lastNoticeClickAt = Date.now();
        await trustedClick(cdp, r.notice.x, r.notice.y, { human: true }).catch(() => {});
        await sleep(700 + Math.random() * 400);
      }
      pausedSince = null;
      pausedNotified = false;
      lastProgressAt = Date.now();
      if (onTick && r.media) onTick(r.media);
      continue;
    }
    noticeSince = null;
    const m = r?.media || lastInfo;
    if (!m) continue;
    lastInfo = m;
    if (onTick) onTick(m);
    if (!seekAttempted && !m.ended && m.duration > 0 && Date.now() - started >= seekDelay) {
      if (m.duration <= 2 || m.currentTime >= m.duration - 1) {
        seekAttempted = true;
      } else {
        seekAttempted = true;
        const seek = await callPlayer(cdp, 'mediaCmd', ['seekNearEnd', 4, idx]).catch(() => null);
        if (seek?.seeked) {
          pausedSince = null;
          pausedNotified = false;
          lastProgressAt = Date.now();
          if (seek.media) {
            lastInfo = seek.media;
            if (onTick) onTick(seek.media);
          }
          continue;
        }
        // Seeking is not available for this media; keep playing at the configured rate.
        if (seek?.media) {
          lastInfo = seek.media;
          if (onTick) onTick(seek.media);
        }
      }
    }
    if (m.ended || (m.duration > 0 && m.currentTime >= m.duration - 0.2)) {
      await sleep(2600);
      return { ok: true, ended: true, index: idx, media: m, elapsedMs: Date.now() - started, rate, resumes };
    }
    if (m.currentTime > lastT + 0.05) {
      lastT = m.currentTime;
      lastProgressAt = Date.now();
      pausedSince = null;
      pausedNotified = false;
      continue;
    }
    if (m.paused) {
      if (pausedSince === null) pausedSince = Date.now();
      await cdp.send('Page.bringToFront').catch(() => {});
      const played = await callPlayer(cdp, 'mediaCmd', ['play', rate, idx]).catch(() => null);
      resumes++;
      if (played?.media) {
        lastInfo = played.media;
        if (onTick) onTick(played.media);
      }
      if (!pausedNotified) {
        pausedNotified = true;
        if (onResume) onResume(played?.media || m);
      }
      if (Date.now() - pausedSince > 20000) {
        return { ok: false, ended: false, stalled: true, reason: 'paused-too-long', index: idx, media: lastInfo, elapsedMs: Date.now() - started, resumes };
      }
    } else {
      if (pausedSince !== null) {
        pausedSince = null;
        pausedNotified = false;
      }
      if (Date.now() - lastProgressAt > 60000) {
        return { ok: false, ended: false, stalled: true, reason: 'no-progress', index: idx, media: m, elapsedMs: Date.now() - started, resumes };
      }
    }
  }
  return { ok: false, ended: false, timedOut: true, index: idx, media: lastInfo, elapsedMs: Date.now() - started, rate, resumes };
}

export async function dwellReading(cdp, { seconds, expectedPath = '', shouldStop = () => false, onTick = null } = {}) {
  const snap = await snapshotCurrent(cdp);
  const text = snap.mainText || '';
  const chars = text.length;
  let sec = Number(seconds);
  if (!Number.isFinite(sec) || sec <= 0) sec = Math.round(Math.max(40, Math.min(480, chars / 18)));
  const started = Date.now();
  let lastNoticeClickAt = 0;
  await cdp.send('Page.bringToFront').catch(() => {});
  while (Date.now() - started < sec * 1000) {
    if (shouldStop()) return { ok: false, stopped: true, dwelled: false, seconds: sec, chars, elapsedMs: Date.now() - started };
    if (onTick) onTick({ elapsedMs: Date.now() - started, seconds: sec, chars });
    if (expectedPath) {
      const actualPath = await callPlayer(cdp, 'leafPath').catch(() => '');
      if (actualPath && actualPath !== expectedPath) {
        return { ok: false, redirected: true, dwelled: false, expectedPath, actualPath, seconds: sec, chars, elapsedMs: Date.now() - started };
      }
    }
    const notice = await callPlayer(cdp, 'noticeTarget').catch(() => null);
    if (notice && Date.now() - lastNoticeClickAt > 1200) {
      lastNoticeClickAt = Date.now();
      await trustedClick(cdp, notice.x, notice.y, { human: true }).catch(() => {});
      await sleep(700 + Math.random() * 400);
    }
    await sleep(Math.min(500, Math.max(150, sec * 1000 - (Date.now() - started))));
  }
  return { ok: true, dwelled: true, seconds: sec, chars, elapsedMs: Date.now() - started };
}

/** Browse all vocabulary cards by clicking the next button until the carousel ends. */
export async function traverseVocabulary(cdp, { expectedPath = '', shouldStop = () => false, onTick = null, intervalMs = 220, timeoutMs = 240000 } = {}) {
  await cdp.send('Page.bringToFront').catch(() => {});
  await injectLib(cdp);
  const started = Date.now();
  let lastRatio = '';
  let clicks = 0;
  let lastNoticeAt = 0;
  while (Date.now() - started < timeoutMs) {
    if (shouldStop()) return { ok: false, stopped: true, clicks, elapsedMs: Date.now() - started };
    if (expectedPath) {
      const actual = await callPlayer(cdp, 'leafPath').catch(() => '');
      if (actual && actual !== expectedPath) {
        return { ok: false, redirected: true, expectedPath, actualPath: actual, clicks, elapsedMs: Date.now() - started };
      }
    }
    const state = await evaluate(cdp, `(() => {
      const ratio = String((document.querySelector('.ratio') || {}).innerText || '').trim();
      const vocab = document.querySelector('.question-vocabulary');
      if (!vocab) return { missing: true, unsupported: true, ratio };
      const next = document.querySelector('.action.next');
      if (!next) return { missing: true, ratio };
      const disabled = /disabled/.test(String(next.className));
      const r = next.getBoundingClientRect();
      return { ratio, disabled, x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`, { timeoutMs: 8000 }).catch(() => null);
    if (!state || state.missing) {
      return { ok: false, unsupported: Boolean(state?.unsupported), error: state?.unsupported ? 'not a vocabulary page' : 'next button missing', ratio: lastRatio, clicks, elapsedMs: Date.now() - started };
    }
    if (onTick) onTick({ ratio: state.ratio, clicks, elapsedMs: Date.now() - started });
    if (state.disabled || (state.ratio && state.ratio === lastRatio)) {
      await sleep(1000);
      return { ok: true, completed: true, ratio: state.ratio || lastRatio, clicks, elapsedMs: Date.now() - started };
    }
    lastRatio = state.ratio || lastRatio;
    const notice = await callPlayer(cdp, 'noticeTarget').catch(() => null);
    if (notice && Date.now() - lastNoticeAt > 1500) {
      lastNoticeAt = Date.now();
      await trustedClick(cdp, notice.x, notice.y, { human: true }).catch(() => {});
      await sleep(500 + Math.random() * 400);
      continue;
    }
    await trustedClick(cdp, state.x, state.y, { human: true }).catch(() => {});
    clicks += 1;
    await sleep(intervalMs + 220 + Math.random() * 380);
  }
  return { ok: false, timedOut: true, ratio: lastRatio, clicks, elapsedMs: Date.now() - started };
}

function pathFromUrl(url) {
  const rawUrl = String(url || '');
  const idx = rawUrl.indexOf('/courseware/');
  if (idx < 0) return '';
  const raw = rawUrl.slice(idx + '/courseware/'.length).split(/[?#]/)[0];
  try { return decodeURIComponent(raw); } catch { return raw; }
}

async function currentLeafPath(cdp) {
  const hash = await evaluate(cdp, 'location.hash || ""', { timeoutMs: 5000 }).catch(() => '');
  if (typeof hash !== 'string' || !hash.includes('/courseware/')) return '';
  const raw = hash.split('/courseware/').pop().split(/[?#]/)[0];
  try { return decodeURIComponent(raw); } catch { return raw; }
}

/** Navigate the managed player to a leaf task and wait until its content is rendered. */
export async function openLeafWithCdp(active, task) {
  const tab = await getTab('P');
  if (!tab) throw new CompanionError('E_PLAYER_TAB_MISSING', '学习窗口未打开，请重新选择课程。');
  const url = active.playerBase + '#/' + active.tutorial.instanceId + '/courseware/' + task.path;
  const cdp = await connectCDP(tab.wsUrl, 'tab P');
  try {
    let snapshot = await gotoLeaf(cdp, url);
    let actualPath = await currentLeafPath(cdp);
    if (actualPath !== task.path) {
      // The platform can occasionally redirect a deep link (for example to the first
      // video of Unit 1). Retry the exact target once, then fail instead of playing
      // the wrong task in a loop.
      snapshot = await gotoLeaf(cdp, url);
      actualPath = await currentLeafPath(cdp);
      if (actualPath !== task.path) {
        throw new CompanionError(
          'E_TASK_REDIRECTED',
          '学习页面跳转到了其他任务，已停止以免播放错误视频。',
          `期望 ${task.path}，实际 ${actualPath || '(空)'}`,
        );
      }
    }
    return { cdp, url, snapshot, kind: classifySnapshot(snapshot, task) };
  } catch (error) {
    cdp.close();
    throw error;
  }
}

export async function openLeaf(active, task) {
  const opened = await openLeafWithCdp(active, task);
  try {
    return { url: opened.url, snapshot: opened.snapshot, kind: opened.kind };
  } finally {
    opened.cdp.close();
  }
}

/** Read the visible <video>/<audio> element(s) from the managed player for the panel progress bar. */
export async function readMediaState() {
  const tab = await getTab('P');
  if (!tab) return null;
  let cdp;
  try {
    cdp = await connectCDP(tab.wsUrl, 'tab P');
    const snapshot = await evaluate(
      cdp,
      `(() => {
        const media = Array.from(document.querySelectorAll('video,audio')).map((element, index) => {
          const rect = element.getBoundingClientRect();
          const style = getComputedStyle(element);
          const visible = rect.width > 1 && rect.height > 1 && style.display !== 'none' && style.visibility !== 'hidden';
          return {
            index,
            tag: element.tagName.toLowerCase(),
            currentTime: Number(element.currentTime) || 0,
            duration: Number.isFinite(element.duration) ? Number(element.duration) : 0,
            paused: !!element.paused,
            ended: !!element.ended,
            visible,
            readyState: Number(element.readyState) || 0,
          };
        }).filter((item) => item.duration > 0 || item.currentTime > 0);
        media.sort((a, b) => (Number(b.visible) - Number(a.visible)) || (b.duration - a.duration));
        return { title: document.title || '', hash: location.hash || '', items: media.slice(0, 8), primary: media[0] || null };
      })()`,
      { timeoutMs: 12000 },
    );
    if (!snapshot || !Array.isArray(snapshot.items)) return null;
    return snapshot;
  } catch {
    return null;
  } finally {
    if (cdp) cdp.close();
  }
}

/** Pick a random required task for the brush-hours mode. Prefer reading/media pages over quizzes. */
export function pickRandomHoursTask(tasks, random = Math.random) {
  const required = (tasks || []).filter((task) => task && task.required && task.kind !== 'vocab-practice');
  if (!required.length) return null;
  const preferred = required.filter((task) => task.kind === 'reading' || task.kind === 'media' || task.kind === 'vocabulary' || task.tab === 'text' || task.tab === 'video');
  const pool = preferred.length ? preferred : required;
  const value = Number(random());
  const index = Number.isFinite(value) ? Math.min(pool.length - 1, Math.max(0, Math.floor(value * pool.length))) : 0;
  return pool[index];
}

/**
 * Simulate user activity on the brush-hours page so long-inactivity guards do not trigger:
 * trusted mouse moves, wheel scrolling, a harmless Shift key event, notice/idle-dialog dismissal,
 * and resuming paused media at normal speed.
 */
export async function hoursActivityPulse(cdp) {
  const result = { activity: false, idleDismissed: false, idleText: '', noticeDismissed: false, mediaResumed: false };
  await injectLib(cdp).catch(() => false);
  try {
    const notice = await callPlayer(cdp, 'noticeTarget').catch(() => null);
    if (notice) {
      await trustedClick(cdp, notice.x, notice.y, { human: true }).catch(() => {});
      await sleep(400 + Math.random() * 400);
      result.noticeDismissed = true;
    }
  } catch {}
  try {
    const idle = await callPlayer(cdp, 'idlePrompt').catch(() => null);
    if (idle && idle.found) {
      result.idleText = String(idle.text || '').slice(0, 200);
      if (idle.target) {
        await trustedClick(cdp, idle.target.x, idle.target.y, { human: true }).catch(() => {});
        await sleep(600 + Math.random() * 400);
        result.idleDismissed = true;
      }
    }
  } catch {}
  try {
    const viewport = await evaluate(cdp, '({w: Math.max(320, innerWidth || 1280), h: Math.max(240, innerHeight || 720)})', { timeoutMs: 5000 });
    const w = Number(viewport?.w) || 1280;
    const h = Number(viewport?.h) || 720;
    const x1 = Math.round(w * (0.25 + Math.random() * 0.5));
    const y1 = Math.round(h * (0.25 + Math.random() * 0.5));
    const x2 = Math.max(2, Math.min(w - 2, x1 + Math.round((Math.random() - 0.5) * 120)));
    const y2 = Math.max(2, Math.min(h - 2, y1 + Math.round((Math.random() - 0.5) * 80)));
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x1, y: y1, button: 'none', buttons: 0, pointerType: 'mouse' }, 8000);
    await sleep(120);
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x2, y: y2, button: 'none', buttons: 0, pointerType: 'mouse' }, 8000);
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: x2, y: y2, deltaX: 0, deltaY: Math.random() < 0.5 ? -36 : 36, pointerType: 'mouse' }, 8000).catch(() => {});
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Shift', code: 'ShiftLeft', windowsVirtualKeyCode: 16, nativeVirtualKeyCode: 16, modifiers: 8 }, 8000).catch(() => {});
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Shift', code: 'ShiftLeft', windowsVirtualKeyCode: 16, nativeVirtualKeyCode: 16 }, 8000).catch(() => {});
    result.activity = true;
  } catch {}
  try {
    const mediaList = await callPlayer(cdp, 'mediaList').catch(() => []);
    const index = await callPlayer(cdp, 'primaryMediaIndex').catch(() => -1);
    const media = Array.isArray(mediaList) && Number.isInteger(index) && index >= 0 ? mediaList[index] : null;
    if (media && media.paused && !media.ended) {
      const played = await callPlayer(cdp, 'mediaCmd', ['play', 1, index]).catch(() => null);
      if (played?.ok) result.mediaResumed = true;
    }
  } catch {}
  return result;
}
