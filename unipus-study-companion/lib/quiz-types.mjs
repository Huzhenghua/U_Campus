// Shared question-type classifier and type-specific answering instructions.
// Used by both the DSH conversation prompt and the optional external AI solver.

const TYPE_ORDER = [
  'listening',
  'reading-choice',
  'paragraph-match',
  'matching',
  'dropdown',
  'banked-cloze',
  'summary-fill',
  'fill-blank',
  'short-answer',
  'translation',
  'true-false',
  'multi-choice',
  'single-choice',
  'vocabulary',
];

const LABELS = {
  listening: { zh: '听力题', en: 'listening' },
  'reading-choice': { zh: '阅读理解选择', en: 'reading comprehension choice' },
  'paragraph-match': { zh: '段落匹配', en: 'paragraph matching' },
  matching: { zh: '配对/排序匹配', en: 'matching / ordering' },
  dropdown: { zh: '内嵌下拉选择（Collocations 等）', en: 'inline dropdown single choice' },
  'banked-cloze': { zh: '选词填空', en: 'banked cloze' },
  'summary-fill': { zh: '摘要/句子填空', en: 'summary/sentence completion' },
  'fill-blank': { zh: '填空题', en: 'fill-in-the-blank' },
  'short-answer': { zh: '简答题/改写', en: 'short answer / rewrite' },
  translation: { zh: '翻译', en: 'translation' },
  'true-false': { zh: '判断题', en: 'true/false' },
  'multi-choice': { zh: '多项选择', en: 'multiple choice' },
  'single-choice': { zh: '单项选择', en: 'single choice' },
  vocabulary: { zh: '词汇题', en: 'vocabulary' },
};

const RULES = {
  listening: {
    zh: '听力题：以[听力转写]为主要依据；先看题干和选项预测考点（数字、时间、地点、态度、因果、同义替换），再在转写中定位对应信息；注意同义改写和干扰项。若转写为空或信息不足，选择与页面语境最相符的选项。',
    en: 'Listening: rely primarily on the audio transcript. Predict the focus from the stem/options (numbers, time, place, attitude, cause, paraphrase), locate the matching evidence, and watch for distractors. If the transcript is empty or insufficient, choose the most plausible option from the page context.',
  },
  'reading-choice': {
    zh: '阅读理解：先定位题干关键词和选项关键词在原文中的对应句，再对照选项；答案必须有原文依据，警惕偷换概念、范围扩大、无中生有和因果倒置。',
    en: 'Reading comprehension: locate the keywords from the stem and options in the passage, compare against the exact evidence, and beware of distorted concepts, overgeneralization, unsupported claims and reversed causation.',
  },
  'paragraph-match': {
    zh: '段落匹配：先圈出题干中的关键词、专有名词、数字和同义改写，再回到原文逐段定位对应信息，注意同一段落可能被多题重复选择；确认段落主旨与细节都匹配后，输出对应段落的选项字母（例如 B 表示 Para. 2）。',
    en: 'Paragraph matching: underline keywords, proper nouns, numbers and paraphrases in each statement, then locate the matching paragraph in the passage. The same paragraph may be used more than once. Verify both main idea and details before outputting the option letter for that paragraph (e.g. B for Para. 2).',
  },
  matching: {
    zh: '配对/排序匹配（单词与释义匹配）：先判断每个单词的词义、词性和常见搭配，再逐一匹配最准确的释义；每个释义只能使用一次，注意排除形近、近义和词性干扰项。为每个单词 id（如 seq-1、seq-2）输出对应释义字母（A-G）。',
    en: 'Matching/ordering (word to definition): determine each word’s meaning, part of speech and common collocations, then match it to the most accurate definition. Use each definition exactly once and eliminate look-alike, near-synonym and part-of-speech distractors. Output the definition letter (A-G) for each word id (e.g. seq-1, seq-2).',
  },
  dropdown: {
    zh: '内嵌下拉选择（如 Collocations）：先通读整句和搭配，判断空格所需词性、搭配和语义，再从选项中选出唯一最合适的选项；输出该选项的字母（A/B/C...），不要输出单词本身。注意句子中可能已有其他空，按每个空独立判断。',
    en: 'Inline dropdown (e.g. Collocations): read the whole sentence and collocation, determine the part of speech, collocation and meaning required, then choose the single best option. Output only its option letter (A/B/C...), not the word text. Judge each blank independently.',
  },
  'banked-cloze': {
    zh: '选词填空：必须从[词库]中选择合适的词填入每个空；先判断句子成分与所需词性，再结合语义、固定搭配和上下文排除；按语法需要改变词形（时态、语态、单复数、比较级、词性派生等），每个空只填一个词或短语，不重复使用同一词（除非题目允许）。',
    en: 'Banked cloze: choose from the wordBank only. Determine the part of speech and sentence role, use meaning/collocation/context, and change the word form (tense, voice, plural, comparative, derivation) as grammar requires. Output one word/phrase per blank; do not reuse a bank word unless the directions allow it.',
  },
  'summary-fill': {
    zh: '摘要/句子填空：结合题干上下文、语法结构和固定搭配填写；每个空只填缺失的词或短语，保持与原文一致的时态、单复数、大小写；注意 [blank#N] 标记的是当前空，其他 [blank] 不要重复填写。',
    en: 'Summary/sentence completion: fill each blank from context, grammar and collocations. Output only the missing word/phrase with correct tense, number and capitalization. [blank#N] marks the target blank for that item id; do not answer other [blank] placeholders.',
  },
  'fill-blank': {
    zh: '填空题：根据题干、上下文、语法和固定搭配填写；每个空只填缺失的词或短语，保持正确时态、单复数、大小写；注意 [blank#N] 标记的是当前空，其他 [blank] 不要重复填写。',
    en: 'Fill-in-the-blank: use the stem, context, grammar and collocations. Output only the missing word/phrase with correct tense, number and capitalization. [blank#N] marks the target blank for that item id; do not answer other [blank] placeholders.',
  },
  'short-answer': {
    zh: '简答题/改写：严格按题目要求作答；改写题保持原意，只做题目要求的语法、结构或字数调整；简答题直接给出完整句子，不要加题号、引号、解释，也不要给出多个版本。',
    en: 'Short answer/rewrite: follow the directions strictly. For rewrite, preserve meaning and make only the requested grammar/structure/length changes. For short answer, give a complete sentence without numbering, quotes, explanation or multiple alternatives.',
  },
  translation: {
    zh: '翻译：先确定原文时态、语态、主谓一致和专业/文化表达，再给出完整、自然、符合英语习惯的译文；不要漏译，不要逐词硬译，不要加解释或原文。',
    en: 'Translation: preserve tense, voice, agreement and cultural/technical terms; produce a complete, natural translation without omissions, awkward word-for-word phrasing, explanations or the source text.',
  },
  'true-false': {
    zh: '判断题：把题干陈述与材料/原文逐点核对，注意绝对化词、否定、因果和范围；选择与 True/False（正确/错误）对应的选项字母。',
    en: 'True/False: verify the statement against the material, watching for absolutes, negation, causation and scope; return the option letter whose text matches True/False (or 正确/错误).',
  },
  'multi-choice': {
    zh: '多项选择：逐项判断每个选项是否符合题干和材料，选出所有正确项；不要凭选项数量猜测；输出逗号分隔的完整字母集合（如 A,C）。',
    en: 'Multiple choice: evaluate every option against the stem and material, select all correct options without guessing by count, and output all letters comma-separated (e.g. A,C).',
  },
  'single-choice': {
    zh: '单项选择：逐项比较选项，先用语法和搭配排除明显错误项，再结合题干、材料或听力内容选择最符合语境的一项；输出一个选项字母。',
    en: 'Single choice: compare all options, eliminate grammatical/collocation errors, then choose the best fit for the stem, material or audio. Return one option letter.',
  },
  vocabulary: {
    zh: '词汇题：结合词义、词性、搭配、构词法和上下文选择或填写；注意近义词辨析和固定搭配，填写时保持正确词形。',
    en: 'Vocabulary: use meaning, part of speech, collocation, word formation and context; distinguish near-synonyms and keep the correct word form.',
  },
};

function isTrueFalseGroup(group) {
  const options = (group && group.options) || [];
  if (options.length < 2) return false;
  const hits = options.filter((option) => /^(true|false|t|f|yes|no|正确|错误|对|错|是|否)$/i.test(String(option?.text || '').trim())).length;
  return hits >= Math.min(2, options.length);
}

export function classifyQuestionTypes(snap = {}, pending = {}, transcript = '') {
  const base = String(pending?.base || '').toLowerCase();
  const tab = String(pending?.tab || '').toLowerCase();
  const directions = String(snap?.directions || '');
  const choices = Array.isArray(snap?.choices) ? snap.choices : [];
  const blanks = Array.isArray(snap?.blanks) ? snap.blanks : [];
  const wordBank = Array.isArray(snap?.wordBank) ? snap.wordBank : [];
  const materialText = String(snap?.materialText || '');
  const mainText = String(snap?.mainText || '');
  const prompts = [
    ...choices.map((group) => group?.prompt || ''),
    ...blanks.map((blank) => blank?.prompt || ''),
  ].join(' ');
  const hintText = [base, tab, directions, prompts].join(' ').toLowerCase();
  const flags = new Set();

  const groups = choices.filter((group) => group && Array.isArray(group.options) && group.options.length);
  const nonDropdown = groups.filter((group) => group.kind !== 'dropdown');
  const trueFalseGroups = nonDropdown.filter(isTrueFalseGroup);
  const normalGroups = nonDropdown.filter((group) => !isTrueFalseGroup(group));
  if (groups.some((group) => group.kind === 'dropdown')) flags.add('dropdown');
  if (snap?.sequence?.words?.length || /^sequence$/i.test(base)) flags.add('matching');
  const dropdownGroups = groups.filter((group) => group.kind === 'dropdown');
  const paragraphOptions = dropdownGroups.some((group) => {
    const options = (group.options || []).map((option) => String(option?.text || '').trim());
    return options.length > 0 && options.every((text) => /^(?:para(?:graph)?\.?\s*\d+|第?\s*\d+\s*段)/i.test(text));
  });
  const paragraphDirections = /paragraph from which|identify the paragraph|which paragraph|from which paragraph|paragraph.*(?:information|statement)|段落匹配|段落/i.test(directions + ' ' + prompts);
  if (dropdownGroups.length && (paragraphOptions || paragraphDirections)) flags.add('paragraph-match');
  if (trueFalseGroups.length) flags.add('true-false');
  if (normalGroups.some((group) => group.multiHint)) flags.add('multi-choice');
  if (normalGroups.some((group) => !group.multiHint)) flags.add('single-choice');
  if (groups.length && !flags.has('dropdown') && !flags.has('true-false') && !flags.has('multi-choice') && !flags.has('single-choice')) {
    flags.add('single-choice');
  }

  const isShortAnswer = /short[-_ ]?answer|rewrite|paraphrase|简答|改写/.test(hintText);
  const isTranslation = /translation|translate|翻译/.test(hintText);
  const isBanked = !isShortAnswer && !isTranslation
    && (/material-banked-cloze|banked[-_ ]?cloze|选词填空/.test(hintText) || (wordBank.length > 0 && blanks.length > 0));
  const hasBlanks = blanks.length > 0;
  if (hasBlanks) {
    if (isBanked) flags.add('banked-cloze');
    else if (isTranslation) flags.add('translation');
    else if (isShortAnswer) flags.add('short-answer');
    else {
      const summary = /fillblank|fill[-_ ]?blank|scoop|summary|table|摘要|表格|完成句子|complete the (?:sentences|summary|table|passage)/.test(hintText);
      flags.add(summary ? 'summary-fill' : 'fill-blank');
    }
  }
  if (!hasBlanks && isShortAnswer) flags.add('short-answer');
  if (!hasBlanks && isTranslation) flags.add('translation');

  const isListening = Boolean(transcript)
    || /listening|listen|audio|听力/.test(hintText)
    || snap?.primaryMedia?.tag === 'audio';
  if (isListening && (groups.length || hasBlanks)) flags.add('listening');

  const isReading = Boolean(materialText.trim())
    || /reading|passage|article|read the|阅读理解/.test(directions.toLowerCase())
    || (mainText.length > 600 && groups.length > 0);
  if (isReading && groups.length && !flags.has('dropdown') && !flags.has('true-false')) flags.add('reading-choice');

  if (!flags.size && (/vocab|vocabulary|word formation|collocation|词汇|词形/.test(hintText) || tab === 'check')) {
    flags.add('vocabulary');
  }
  if (!flags.size) {
    if (groups.length) flags.add('single-choice');
    else if (hasBlanks) flags.add('fill-blank');
  }

  const types = TYPE_ORDER.filter((type) => flags.has(type));
  return {
    types,
    labels: types.map((type) => LABELS[type]),
    zh: types.map((type) => RULES[type].zh),
    en: types.map((type) => RULES[type].en),
  };
}
