// DSH agent bridge: formats a pending required exercise as a conversation prompt and exposes
// the `unipus_answer_quiz` tool that the DSH AI calls to fill, submit, and verify the answers.
import { classifyQuestionTypes } from './quiz-types.mjs';

export const QUIZ_TOOL_NAME = 'unipus_answer_quiz';

/**
 * Build the user-visible prompt injected into the current DSH conversation when auto study
 * reaches a required exercise and no external OpenAI-compatible provider is configured.
 */
export function formatQuizPrompt(pending, transcript = '') {
  const snap = pending?.snapshot || {};
  const lines = [];
  const analysis = classifyQuestionTypes(snap, pending, transcript);
  const isBanked = analysis.types.includes('banked-cloze');
  const isShortAnswer = analysis.types.includes('short-answer');
  const isTranslation = analysis.types.includes('translation');
  lines.push('【U校园自动学习 · 必修练习待作答】');
  lines.push('任务：' + (pending?.title || pending?.taskName || ''));
  if (pending?.unitLabel) lines.push('单元：' + pending.unitLabel);
  if (snap.title) lines.push('页面标题：' + snap.title);
  if (analysis.types.length) lines.push('本题题型：' + analysis.labels.map((label) => label.zh).join(' + '));
  lines.push('');
  lines.push('请解答下面的全部题目，并调用工具 `' + QUIZ_TOOL_NAME + '` 提交答案。');
  lines.push('answers 必须是覆盖所有题目 id 的对象：选择题/下拉选择填一个选项字母（多选填逗号分隔的字母，如 "A,C"），填空题/选词填空填最终文本，简答题/改写题填完整答案句子，翻译填完整译文。');
  if (analysis.zh.length) {
    lines.push('[题型专属要求]');
    for (const rule of analysis.zh) lines.push('- ' + rule);
  }
  lines.push('不要只回复文字而不调用工具；如果某题无法确定，也请给出最可能的答案。');
  lines.push('');
  if (snap.directions) {
    lines.push('[题目要求]');
    lines.push(snap.directions);
    lines.push('');
  }
  if ((snap.wordBank || []).length) {
    lines.push('[词库]');
    lines.push(snap.wordBank.join(' | '));
    lines.push('');
  }
  if (snap.materialText) {
    lines.push('[材料]');
    lines.push(snap.materialText);
    lines.push('');
  }
  if (snap.mainText) {
    lines.push('[页面正文]');
    lines.push(snap.mainText);
    lines.push('');
  }
  if ((snap.choices || []).length) {
    lines.push('[选择题]');
    for (const group of snap.choices) {
      const typeLabel = group.kind === 'dropdown' ? '下拉选择/单选' : group.multiHint ? '多选' : '单选';
      lines.push(group.id + '（' + typeLabel + '）' + (group.prompt || ''));
      for (const option of group.options || []) lines.push('  ' + option.key + '. ' + option.text);
    }
    lines.push('');
  }
  if ((snap.blanks || []).length) {
    const blankTitle = isBanked
      ? '[选词填空（每空一个答案，注意变形）]'
      : isShortAnswer
        ? '[简答题/改写（完整句子）]'
        : isTranslation
          ? '[翻译]'
          : analysis.types.includes('summary-fill')
            ? '[摘要/句子填空]'
            : '[填空题]';
    lines.push(blankTitle);
    for (const blank of snap.blanks) {
      const numberLabel = blank.number ? '（第' + blank.number + '空）' : '';
      lines.push(blank.id + numberLabel + (blank.placeholder ? '（提示：' + blank.placeholder + '）' : '') + ' ' + (blank.prompt || ''));
    }
    lines.push('');
  }
  if (snap.sequence?.words?.length) {
    lines.push('[配对/排序匹配题（为每个单词 id 选择对应释义字母）]');
    for (const word of snap.sequence.words) {
      lines.push(word.id + '：' + (word.number ? word.number + '. ' : '') + word.text);
    }
    lines.push('释义选项：');
    for (const def of snap.sequence.definitions || []) lines.push(def.key + '. ' + def.text);
    lines.push('请为每个单词 id（' + snap.sequence.words.map((word) => word.id).join(', ') + '）填对应释义字母（如 A-G），每个释义只使用一次。');
    lines.push('');
  }
  if (transcript) {
    lines.push('[听力转写]');
    lines.push(transcript);
    lines.push('');
  }
  const ids = [
    ...(snap.choices || []).map((group) => group.id),
    ...(snap.blanks || []).map((blank) => blank.id),
    ...(snap.sequence?.words || []).map((word) => word.id),
  ];
  const example = {};
  for (const group of snap.choices || []) example[group.id] = group.multiHint ? 'A,C' : 'B';
  for (const blank of snap.blanks || []) example[blank.id] = 'answer';
  for (const word of snap.sequence?.words || []) example[word.id] = 'A';
  lines.push('所有题目 id：' + ids.join(', '));
  lines.push('提交示例：' + JSON.stringify({ answers: example }));
  return lines.join('\n');
}

/**
 * Create the plain DSH ToolDefinition object for `unipus_answer_quiz`.
 * Uses the raw supported JSON Schema subset so no bare @deepseek-ai import is needed.
 */
export const UPDATE_TOOL_NAME = 'unipus_update_plugin';

/**
 * `unipus_update_plugin`: let the DSH AI update the study companion from its GitHub repository.
 * Used when the user says “检查更新失败”, “更新 U校园插件”, or hands over a downloaded release zip.
 */
export function createUpdateTool(service) {
  return {
    name: UPDATE_TOOL_NAME,
    host: 'independent',
    description:
      'Update the U Campus (Unipus) study companion plugin (repo Huzhenghua/U_Campus) to the latest GitHub release. '
      + 'Call this when the user asks to update/install the latest version of the U Campus plugin, reports that 检查更新失败, or gives the repository URL / a downloaded unipus-study-companion-<version>.zip path. '
      + 'With no arguments it checks the GitHub latest release, downloads its zip, verifies and extracts it, backs up and replaces the installed plugin files in place, then hot-reloads via DSH HMR. '
      + 'With zipPath it installs that already-downloaded release zip directly.',
    parameters: {
      type: 'object',
      properties: {
        zipPath: {
          type: 'string',
          description: '可选：已经下载到本地的 unipus-study-companion-<版本>.zip 路径；省略则自动从 GitHub 最新 Release 下载。',
        },
      },
      additionalProperties: false,
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          ok: { type: 'boolean' },
          status: { type: 'string' },
          message: { type: 'string' },
        },
        required: ['ok', 'status', 'message'],
        additionalProperties: false,
      },
      render(_args, value) {
        return [{ type: 'text', text: String(value?.message || '') }];
      },
    },
    async execute(args) {
      try {
        const zipPath = typeof args?.zipPath === 'string' ? args.zipPath.trim() : '';
        const outcome = zipPath
          ? await service.installLocalUpdateZip(zipPath)
          : await service.installLatestFromRepo();
        if (outcome && outcome.updated) {
          return {
            ok: true,
            status: 'updated',
            message: '已把 U校园插件更新到 v' + outcome.latest + '（原 v' + outcome.from + '）：下载/校验/备份/替换 ' + outcome.files
              + ' 个文件完成，正在通过 DSH HMR 热重载插件。' + (outcome.reloading ? '' : ' 未能自动热重载，请手动重载插件。'),
          };
        }
        return {
          ok: true,
          status: 'latest',
          message: '当前已是最新版本 v' + (outcome?.latest || outcome?.current || '') + '（本地 v' + (outcome?.current || '') + '），无需更新。',
        };
      } catch (error) {
        const failure = service.recordFailure(error);
        return { ok: false, status: 'error', message: '更新失败：' + failure.message };
      }
    },
  };
}

export function createQuizTool(service) {
  return {
    name: QUIZ_TOOL_NAME,
    host: 'independent',
    description:
      'Submit answers to the pending required U Campus (Unipus) exercise and let the plugin fill, submit, and verify platform progress. '
      + 'Call this tool whenever the conversation contains a message headed 【U校园自动学习 · 必修练习待作答】. '
      + 'answers maps each item id shown in that message (choice-1, blank-1, ...) to an answer string: single-choice and inline-dropdown items take one option letter such as "B", '
      + 'multi-select takes comma-separated letters such as "A,C", matching/ordering items (seq-1, seq-2, ...) take the matching definition letter such as "C", banked-cloze/fill-in-the-blank takes the word/phrase for that blank, short-answer/rewrite takes the complete rewritten sentence, and translation takes the full translated text. '
      + 'Include every item id. The tool returns whether the platform marked the task complete and whether auto study continues.',
    parameters: {
      type: 'object',
      properties: {
        answers: {
          type: 'object',
          description: 'Map from item id (e.g. "choice-1", "blank-1", "seq-1") to answer string. Single choice: "B"; multi-select: "A,C"; matching: definition letter "C"; blank/translation: final text.',
        },
      },
      required: ['answers'],
      additionalProperties: false,
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          ok: { type: 'boolean' },
          status: { type: 'string' },
          message: { type: 'string' },
        },
        required: ['ok', 'status', 'message'],
        additionalProperties: false,
      },
      render(_args, value) {
        return [{ type: 'text', text: String(value?.message || '') }];
      },
    },
    async execute(args, exec) {
      const sessionId = exec?.agent?.session?.id || exec?.agent?.id || undefined;
      try {
        const outcome = await service.submitQuizAnswers(args?.answers, { source: 'dsh', sessionId });
        const status = outcome?.status || 'unknown';
        const progress = outcome?.progress;
        const scoreText = progress && progress.score !== undefined && progress.score !== null ? `，得分 ${progress.score}` : '';
        const progressText = progress ? `（pass=${progress.pass ?? 0}, pass2=${progress.pass2 ?? 0}${scoreText}）` : '';
        if (status === 'done') {
          return {
            ok: true,
            status: 'done',
            message: '已把答案填入必修练习并提交，平台进度已标记完成' + progressText + '；自动学习会继续处理下一项必修。',
          };
        }
        return {
          ok: false,
          status,
          message: '已把答案填入并提交，但平台尚未标记完成' + progressText + '；自动学习已暂停，请在面板刷新进度或人工核对。',
        };
      } catch (error) {
        const failure = service.recordFailure(error);
        return { ok: false, status: 'error', message: '提交答案失败：' + failure.message };
      }
    },
  };
}
