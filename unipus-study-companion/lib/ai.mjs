// Optional OpenAI-compatible answer solver. Without a configured provider, the panel pauses
// on a quiz and asks the learner for an answers JSON object instead.
// Adapted from 66Union/ucampus-auto (MIT License); see ../THIRD_PARTY_NOTICES.md.
import fs from 'node:fs';
import path from 'node:path';
import { CompanionError } from './util.mjs';
import { classifyQuestionTypes } from './quiz-types.mjs';

function readJsonFile(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
}

export function aiConfig(dataDir, overrides = {}) {
  const file = (dataDir && readJsonFile(path.join(dataDir, 'ai.json'))) || {};
  const env = process.env;
  return {
    baseUrl: overrides.baseUrl || env.DSH_UNIPUS_AI_BASE_URL || env.UCAMPUS_AI_BASE_URL || file.baseUrl || file.base_url || '',
    apiKey: overrides.apiKey || env.DSH_UNIPUS_AI_API_KEY || env.UCAMPUS_AI_API_KEY || file.apiKey || file.api_key || '',
    model: overrides.model || env.DSH_UNIPUS_AI_MODEL || env.UCAMPUS_AI_MODEL || file.model || '',
    temperature: overrides.temperature ?? Number(env.DSH_UNIPUS_AI_TEMPERATURE ?? env.UCAMPUS_AI_TEMPERATURE ?? file.temperature ?? 0.1),
  };
}

export function aiConfigured(cfg = aiConfig()) {
  return Boolean(cfg.baseUrl && cfg.model);
}

export function publicAiConfig(dataDir) {
  const cfg = aiConfig(dataDir);
  let origin = '';
  try { origin = cfg.baseUrl ? new URL(cfg.baseUrl).origin : ''; } catch {}
  return { configured: aiConfigured(cfg), model: cfg.model || '', baseUrlOrigin: origin, apiKeySet: Boolean(cfg.apiKey) };
}

export function buildSolverMessages(snap, context = {}) {
  const items = [];
  for (const g of snap.choices || []) {
    items.push({
      id: g.id,
      type: 'choice',
      inputType: g.kind === 'dropdown' ? 'inline-dropdown-single-choice' : 'choice',
      multiSelectHint: !!g.multiHint,
      prompt: g.prompt,
      options: (g.options || []).map((o) => o.key + '. ' + o.text),
    });
  }
  for (const b of snap.blanks || []) {
    items.push({
      id: b.id,
      type: b.tag === 'textarea' ? 'long-answer' : 'text',
      number: b.number ?? null,
      prompt: b.prompt,
      placeholder: b.placeholder || '',
      maxLength: b.maxLength,
    });
  }
  const analysis = classifyQuestionTypes(snap, context, context.transcript || '');
  for (const word of snap.sequence?.words || []) {
    items.push({
      id: word.id,
      type: 'matching',
      number: word.number ?? null,
      prompt: word.text,
      options: (snap.sequence.definitions || []).map((def) => def.key + '. ' + def.text),
    });
  }
  const payload = {
    taskTitle: context.taskTitle || snap.title,
    taskBase: context.base || '',
    questionTypes: analysis.types,
    questionTypeLabels: analysis.labels.map((label) => label.en),
    directions: snap.directions || '',
    directionsOrPageText: (snap.mainText || '').slice(0, context.maxText || 26000),
    materialText: (snap.materialText || '').slice(0, 8000),
    wordBank: Array.isArray(snap.wordBank) ? snap.wordBank : [],
    sequence: snap.sequence ? {
      words: (snap.sequence.words || []).map((word) => ({ id: word.id, number: word.number, text: word.text })),
      definitions: (snap.sequence.definitions || []).map((def) => ({ key: def.key, text: def.text })),
      order: (snap.sequence.order || []).slice(),
    } : null,
    audioTranscript: (context.transcript || '').slice(0, 18000),
    items,
  };
  const commonRules = [
    'You are an expert U Campus (Unipus) course answering engine. Solve the current exercise page accurately using the provided page text, shared material, word bank, and item list.',
    'Return ONLY a JSON object of the form {"answers":{"choice-1":"C","blank-1":"exact answer"}}. No markdown, no explanations.',
    'General rules: Every item id must appear exactly once. If audioTranscript is non-empty, treat it as the listening material and answer from it; if a listening exercise supplies no audible text or transcript and cannot be deduced from the page, still choose the most plausible option from context. For single-choice and inline-dropdown items output one option letter. For multi-select items output all correct letters joined by commas, e.g. "A,C". For True/False choose the letter whose option text matches. For matching/ordering items output the definition letter (e.g. A-G) for each word id and use each definition once. Each blank prompt marks its own target as [blank#N] and other blanks as [blank], so answer the blank with that item id. For short-answer and rewrite items, output a complete rewritten sentence or answer that follows the directions exactly, without numbering or explanation.',
  ].join(' ');
  const typeSection = analysis.en.length
    ? ['Question types on this page: ' + analysis.labels.map((label) => label.en).join(', ') + '.', 'Type-specific rules:', ...analysis.en.map((rule) => '- ' + rule)].join('\n')
    : '';
  const sys = [commonRules, typeSection].filter(Boolean).join('\n');
  return [{ role: 'system', content: sys }, { role: 'user', content: JSON.stringify(payload) }];
}

export function parseSolverResponse(text) {
  let s = String(text || '').trim();
  s = s.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  let obj = null;
  try { obj = JSON.parse(s); } catch {
    const a = s.indexOf('{');
    const b = s.lastIndexOf('}');
    if (a >= 0 && b > a) { try { obj = JSON.parse(s.slice(a, b + 1)); } catch {} }
  }
  if (!obj || typeof obj !== 'object') {
    throw new CompanionError('E_AI_JSON', 'AI 返回不是合法 JSON。', '重试，或在面板中手动填写答案。', { preview: s.slice(0, 300) });
  }
  let ans = obj.answers || obj;
  if (Array.isArray(ans)) {
    const map = {};
    for (const x of ans) if (x && x.id) map[x.id] = x.value ?? x.answer ?? '';
    ans = map;
  }
  if (!ans || typeof ans !== 'object' || Array.isArray(ans)) {
    throw new CompanionError('E_AI_SHAPE', 'AI 返回缺少 answers 对象。');
  }
  return { answers: ans };
}

export async function solveWithAI(snap, { config, context = {}, fetchImpl = fetch } = {}) {
  if (!aiConfigured(config)) {
    throw new CompanionError('E_AI_CONFIG', '未配置 AI 答题服务。', '可在面板中手动填写答案，或设置 DSH_UNIPUS_AI_BASE_URL / DSH_UNIPUS_AI_API_KEY / DSH_UNIPUS_AI_MODEL，或在插件数据目录写入 ai.json。');
  }
  const messages = buildSolverMessages(snap, context);
  const url = String(config.baseUrl).replace(/\/+$/, '') + '/chat/completions';
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 150000);
  try {
    const headers = { 'Content-Type': 'application/json' };
    if (config.apiKey) headers.Authorization = 'Bearer ' + config.apiKey;
    const response = await fetchImpl(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({ model: config.model, messages, temperature: config.temperature ?? 0.1, max_tokens: 4096, response_format: { type: 'json_object' } }),
      signal: ctl.signal,
    });
    const text = await response.text();
    if (!response.ok) throw new CompanionError('E_AI_HTTP', 'AI 答题请求失败。', text.slice(0, 400), { status: response.status });
    let json;
    try { json = JSON.parse(text); } catch { throw new CompanionError('E_AI_RESPONSE', 'AI 接口返回非 JSON。', text.slice(0, 300)); }
    let content = json.choices?.[0]?.message?.content;
    if (Array.isArray(content)) content = content.map((x) => x.text || '').join('');
    if (!content) throw new CompanionError('E_AI_EMPTY', 'AI 返回为空。');
    return parseSolverResponse(content);
  } catch (error) {
    if (error?.name === 'AbortError') throw new CompanionError('E_AI_TIMEOUT', 'AI 答题请求超时。', '可重试或在面板中手动填写答案。');
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
