// Optional OpenAI-compatible speech-to-text for listening exercises.
// Adapted from 66Union/ucampus-auto (MIT License); see ../THIRD_PARTY_NOTICES.md.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { CompanionError } from './util.mjs';

function readJsonFile(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
}

export function sttConfig(dataDir, overrides = {}) {
  const file = (dataDir && readJsonFile(path.join(dataDir, 'stt.json'))) || {};
  const env = process.env;
  return {
    baseUrl: overrides.baseUrl || env.DSH_UNIPUS_STT_BASE_URL || env.UCAMPUS_STT_BASE_URL || env.DSH_UNIPUS_AI_BASE_URL || env.UCAMPUS_AI_BASE_URL || file.baseUrl || file.base_url || '',
    apiKey: overrides.apiKey || env.DSH_UNIPUS_STT_API_KEY || env.UCAMPUS_STT_API_KEY || env.DSH_UNIPUS_AI_API_KEY || env.UCAMPUS_AI_API_KEY || file.apiKey || file.api_key || '',
    model: overrides.model || env.DSH_UNIPUS_STT_MODEL || env.UCAMPUS_STT_MODEL || file.model || 'whisper-1',
    language: overrides.language || env.DSH_UNIPUS_STT_LANGUAGE || env.UCAMPUS_STT_LANGUAGE || file.language || 'en',
  };
}

export function sttConfigured(cfg = sttConfig()) {
  return Boolean(cfg.baseUrl && cfg.model);
}

export function publicSttConfig(dataDir) {
  const cfg = sttConfig(dataDir);
  return { configured: sttConfigured(cfg), model: cfg.model || '' };
}

export async function transcribeUrl(url, { config, cacheDir, fetchImpl = fetch } = {}) {
  if (!url) throw new CompanionError('E_NO_AUDIO_URL', '缺少音频地址。');
  if (!sttConfigured(config)) {
    throw new CompanionError('E_STT_CONFIG', '未配置语音转写服务。', '设置 DSH_UNIPUS_STT_BASE_URL / DSH_UNIPUS_STT_API_KEY / DSH_UNIPUS_STT_MODEL，或写入插件数据目录的 stt.json。');
  }
  const clean = String(url).split('#')[0];
  const key = createHash('sha256').update(clean).digest('hex').slice(0, 24);
  fs.mkdirSync(cacheDir, { recursive: true });
  const cacheFile = path.join(cacheDir, key + '.json');
  const hit = readJsonFile(cacheFile);
  if (hit && hit.text) return { text: hit.text, url: clean, cached: true };
  const response = await fetchImpl(clean, { headers: { Referer: 'https://ucontent.unipus.cn/', Origin: 'https://ucontent.unipus.cn' } });
  if (!response.ok) throw new CompanionError('E_AUDIO_DOWNLOAD', '下载音频失败。', 'HTTP ' + response.status);
  const buffer = Buffer.from(await response.arrayBuffer());
  const form = new FormData();
  form.append('file', new Blob([buffer], { type: 'audio/mpeg' }), key + '.mp3');
  form.append('model', config.model);
  form.append('response_format', 'json');
  if (config.language) form.append('language', config.language);
  const headers = {};
  if (config.apiKey) headers.Authorization = 'Bearer ' + config.apiKey;
  const endpoint = String(config.baseUrl).replace(/\/+$/, '') + '/audio/transcriptions';
  const upload = await fetchImpl(endpoint, { method: 'POST', headers, body: form });
  const text = await upload.text();
  if (!upload.ok) throw new CompanionError('E_STT_HTTP', '语音转写请求失败。', text.slice(0, 400), { status: upload.status });
  let json;
  try { json = JSON.parse(text); } catch { throw new CompanionError('E_STT_RESPONSE', '语音转写返回非 JSON。', text.slice(0, 300)); }
  const transcript = json.text || json.transcript || '';
  if (!transcript) throw new CompanionError('E_STT_EMPTY', '语音转写结果为空。');
  fs.writeFileSync(cacheFile, JSON.stringify({ at: new Date().toISOString(), model: config.model, url: clean, text: transcript }, null, 2) + '\n', 'utf8');
  return { text: transcript, url: clean, cached: false };
}
