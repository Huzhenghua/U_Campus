// AnswerProvider — AI 答题链路的独立 Provider 层。
// 服务层不直接调用任何具体 AI 实现，只通过 solve(snapshot, context) 取答案。
// 内置 OpenAICompatibleProvider（OpenAI 兼容 /chat/completions），
// 未配置或调用失败时上层自动进入 needs-answer 手动接管流程。
import { aiConfig, aiConfigured, solveWithAI } from './core/ai.mjs';

export class OpenAICompatibleProvider {
  constructor(config) {
    this.name = 'openai';
    this.config = config;
  }

  configured() {
    return aiConfigured(this.config);
  }

  publicInfo() {
    let origin = '';
    try { origin = this.config.baseUrl ? new URL(this.config.baseUrl).origin : ''; } catch {}
    return { configured: aiConfigured(this.config), model: this.config.model || '', baseUrlOrigin: origin, apiKeySet: Boolean(this.config.apiKey) };
  }

  async solve(snapshot, context = {}) {
    const answers = await solveWithAI(snapshot, { config: this.config, context });
    return answers.answers || {};
  }
}

// ManualProvider：不做任何自动作答，所有 quiz 进入手动接管。
export class ManualProvider {
  constructor() {
    this.name = 'manual';
  }

  configured() {
    return false;
  }

  publicInfo() {
    return { configured: false, model: '', baseUrlOrigin: '', apiKeySet: false };
  }

  async solve() {
    const error = new Error('manual provider does not solve');
    error.code = 'E_PROVIDER_MANUAL';
    throw error;
  }
}

export function createProvider({ kind = 'auto', dataDir = null, overrides = {} } = {}) {
  if (kind === 'manual') return new ManualProvider();
  const config = aiConfig(dataDir, overrides);
  return new OpenAICompatibleProvider(config);
}

export { aiConfigured };
