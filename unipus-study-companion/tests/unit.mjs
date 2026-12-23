#!/usr/bin/env node
// Offline tests only: no network, no account data, no Edge.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { flattenTaskTree, playerUrlFor, classifySnapshot, publicQuizSnapshot, pickRandomHoursTask, shouldRedoTask, decryptUnipusPayload, parseUnipusJson, buildVocabPracticePayload } from '../lib/player.mjs';
import { normalizeCourses } from '../lib/app.mjs';
import { buildSolverMessages, parseSolverResponse } from '../lib/ai.mjs';
import { createQuizTool, formatQuizPrompt, QUIZ_TOOL_NAME } from '../lib/dsh-tool.mjs';
import { classifyQuestionTypes } from '../lib/quiz-types.mjs';
import { SHUTDOWN_DELAY_SECONDS, shutdownArgsFor, cancelShutdownArgsFor, scheduleSystemShutdown } from '../lib/power.mjs';
import { compareVersions, parseRelease, readZipEntries, extractZip, findPackageRoot, copyDirectory } from '../lib/update.mjs';

let passed = 0;
const failures = [];
function test(name, fn) {
  try { fn(); passed += 1; } catch (error) { failures.push({ name, error: String(error?.message || error) }); }
}

const asyncTests = [];
function testAsync(name, fn) { asyncTests.push({ name, fn }); }

// Minimal stored-only ZIP builder used by the update tests.
function buildStoredZip(files) {
  const bits = [];
  const central = [];
  let offset = 0;
  for (const [name, content] of files) {
    const data = Buffer.from(content, 'utf8');
    const nameBuf = Buffer.from(name, 'utf8');
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0, 6); local.writeUInt16LE(0, 8);
    local.writeUInt32LE(0, 14); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26); local.writeUInt16LE(0, 28);
    bits.push(local, nameBuf, data);
    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0); cd.writeUInt16LE(20, 4); cd.writeUInt16LE(20, 6); cd.writeUInt16LE(0, 8); cd.writeUInt16LE(0, 10);
    cd.writeUInt32LE(0, 16); cd.writeUInt32LE(data.length, 20); cd.writeUInt32LE(data.length, 24);
    cd.writeUInt16LE(nameBuf.length, 28); cd.writeUInt32LE(offset, 42);
    central.push(cd, nameBuf);
    offset += 30 + nameBuf.length + data.length;
  }
  const cdBuf = Buffer.concat(central);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(files.length, 8); eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12); eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...bits, cdBuf, eocd]);
}

test('builds the expected ucontent player URL and keeps the tutorial hash empty', () => {
  const tutorial = { resourcePk: 123, instanceId: 'course-v2:abc+def', offering: { id: 456, classId: '789', schCourseId: 11 } };
  const url = new URL(playerUrlFor(tutorial, 'u1/u1g2'));
  assert.equal(url.hostname, 'ucontent.unipus.cn');
  assert.equal(url.searchParams.get('cid'), '789');
  assert.equal(url.searchParams.get('aitutorialId'), '11');
  assert.equal(url.searchParams.get('cloudCurriculaId'), '456');
  assert.equal(url.searchParams.get('courseResourceId'), '123');
  assert.equal(url.hash, '#/course-v2:abc+def/courseware/u1/u1g2');
});

test('flattens task tree and keeps required items only', () => {
  const tree = {
    units: [{
      url: 'u1', name: 'Unit 1', children: [{
        name: 'section', role: 'section', children: [{
          url: 'u1g2', name: '1-1', role: 'node', children: [
            { url: 'u1g3', name: 'Task', base: 'objectivesimple_course', tab_type: 'task', children: [] },
            { url: 'u1g4', name: 'Video', base: 'purecontent', tab_type: 'video', children: [] },
            { url: 'u1g5', name: 'Speaking', base: 'roleplay', tab_type: 'task', children: [] },
          ],
        }],
      }],
    }],
  };
  const progress = {
    u1: {
      leafs: {
        u1g3: { duration: 3, state: { pass: 1, pass2: 1 }, strategies: { required: true, min_score_pct: 0.6 } },
        u1g4: { duration: 0, state: { pass: 0, pass2: 0 }, strategies: { required: false } },
      },
    },
  };
  const inventory = flattenTaskTree(tree, progress);
  assert.equal(inventory.tasks.length, 1, 'non-required leaves must not be exposed');
  const quiz = inventory.tasks[0];
  assert.equal(quiz.id, 'u1g3');
  assert.equal(quiz.path, 'u1/u1g2/u1g3');
  assert.equal(quiz.unitTitle, 'Unit 1');
  assert.equal(quiz.unitNumber, 1);
  assert.equal(quiz.unitLabel, 'Unit 1');
  assert.equal(quiz.kind, 'quiz');
  assert.equal(quiz.required, true);
  assert.equal(quiz.complete, true);
  assert.deepEqual(inventory.missing, ['u1g5']);
});

test('keeps pass=0 and pass2=1 complete; missing progress never becomes required', () => {
  const tree = { units: [{ url: 'u1', name: 'Unit', children: [
    { url: 'a', name: 'A', base: 'x', tab_type: 'text', children: [] },
    { url: 'b', name: 'B', base: 'x', tab_type: 'text', children: [] },
  ] }] };
  const inventory = flattenTaskTree(tree, { u1: { leafs: { a: { state: { pass: 0, pass2: 1 }, strategies: { required: true } } } } });
  assert.equal(inventory.tasks.length, 1);
  assert.equal(inventory.tasks[0].id, 'a');
  assert.equal(inventory.tasks[0].complete, true);
  assert.deepEqual(inventory.missing, ['b']);
});

test('normalizes and deduplicates tutorials from several class offerings', () => {
  const payload = { value: { courseList: [
    {
      id: 10, name: 'College English', className: 'Class A', classId: 'c1', schCourseId: 5,
      courseResourceList: [
        { id: 101, name: 'Book One', activation: 1, totalPointNum: 20, finishPointNum: 7, instanceId: 'inst-1', resourceId: 'r1' },
        { id: 102, name: 'Book Two', activation: 2, totalPointNum: 10, finishPointNum: 0, instanceId: 'inst-2', resourceId: 'r2' },
      ],
    },
    {
      id: 11, name: 'College English 2', className: 'Class B', classId: 'c2', schCourseId: 5,
      courseResourceList: [
        { id: 101, name: 'Book One', activation: 1, totalPointNum: 20, finishPointNum: 8, instanceId: 'inst-1', resourceId: 'r1' },
      ],
    },
    { id: 12, name: 'Archived', archived: true, courseResourceList: [{ id: 999, name: 'Nope' }] },
  ] } };
  const result = normalizeCourses(payload, { name: 'Test User', schName: 'Test School', roleType: 1 });
  assert.equal(result.offerings.length, 2);
  assert.equal(result.tutorials.length, 2);
  assert.equal(result.user.name, 'Test User');
  assert.equal(result.tutorials[0].resourcePk, 101);
  assert.equal(result.tutorials[0].total, 20);
  assert.equal(result.tutorials[0].finished, 7);
  assert.equal(result.tutorials[0].offerings.length, 2);
  assert.equal(result.tutorials[0].offering.classId, 'c1');
  assert.equal(result.tutorials[1].index, 2);
});

test('classifies rendered snapshots for auto study', () => {
  const base = { isPlayer: true, choices: [], blanks: [], textareas: 0, media: [], primaryMediaIndex: -1, mainText: '' };
  assert.equal(classifySnapshot({ ...base, choices: [{ id: 'choice-1' }] }, {}), 'quiz');
  assert.equal(classifySnapshot({ ...base, blanks: [{ id: 'blank-1' }] }, {}), 'quiz');
  assert.equal(classifySnapshot({ ...base, primaryMediaIndex: 0, media: [{ tag: 'video', visible: true }] }, {}), 'video');
  assert.equal(classifySnapshot({ ...base, primaryMediaIndex: 0, media: [{ tag: 'audio', visible: false }] }, {}), 'reading-audio');
  assert.equal(classifySnapshot({ ...base, mainText: 'x'.repeat(300) }, { tab: 'text' }), 'reading');
  assert.equal(classifySnapshot(base, { likelyManual: true }), 'manual');
  assert.equal(classifySnapshot({ ...base, isPlayer: false }, {}), 'not-player');
});

test('mobile-only pages are classified for skipping before quiz/media handling', () => {
  const base = { isPlayer: true, choices: [], blanks: [], textareas: 0, media: [], primaryMediaIndex: -1, mainText: '', mobileOnly: false };
  assert.equal(classifySnapshot({ ...base, mobileOnly: true, choices: [{ id: 'choice-1' }] }, {}), 'mobile');
  assert.equal(classifySnapshot(base, { title: 'Unit 1 > 手机端作答' }), 'mobile');
  assert.equal(classifySnapshot({ ...base, mobileOnly: false }, { title: 'Mobile phones reading', tab: 'text', mainText: 'x'.repeat(300) }), 'reading');
  const here = new URL('.', import.meta.url);
  const pageLib = fs.readFileSync(fileURLToPath(new URL('../lib/pages/player.js', here)), 'utf8');
  assert.ok(pageLib.includes('mobileOnly'), 'page snapshot must expose mobile-only detection');
  assert.ok(pageLib.includes('qrVisible'), 'page snapshot must detect visible QR codes');
  const player = fs.readFileSync(fileURLToPath(new URL('../lib/player.mjs', here)), 'utf8');
  assert.ok(player.includes("return 'mobile'"), 'classifySnapshot must return mobile');
  assert.ok(player.includes('onResume'), 'watchMedia must report resumed playback');
  assert.ok(player.includes('await sleep(500)'), 'watchMedia must poll media state in real time');
});

test('required vocabulary-learn-practice modules are included and build mobile submit payloads', () => {
  const tree = { units: [
    { url: 'u1', name: 'A new journey in life', children: [
      { url: 's1', name: 'Reading', children: [
        { url: 'normal', name: 'Task 1', base: 'fillblank-scoop', tab_type: 'task', scoreDetail: [1], children: [] },
        { url: 'disc', name: 'Task 2', base: 'discussion', tab_type: 'discussion', scoreDetail: [0], children: [] },
      ] },
      { url: 's2', name: '词汇学练', children: [
        { url: 'vocab', name: 'iExplore 1-3', base: 'vocabulary-learn-practice', tab_type: 'task', children: [] },
      ] },
    ] },
  ] };
  const progress = { u1: { leafs: {
    normal: { state: { pass: 1, pass2: 1 }, strategies: { required: true } },
    disc: { state: { pass: 1, pass2: 1 }, strategies: { required: true } },
    vocab: { state: { pass: 0, pass2: 0 }, strategies: { required: true } },
  } } };
  const inventory = flattenTaskTree(tree, progress);
  assert.deepEqual(inventory.tasks.map((task) => task.id), ['normal', 'disc', 'vocab']);
  assert.deepEqual(inventory.missing, []);
  assert.equal(inventory.tasks.every((task) => task.required === true), true);
  assert.equal(inventory.tasks[1].kind, 'other');
  assert.equal(inventory.tasks[1].likelyManual, true, 'discussion tasks stay manual');
  assert.equal(inventory.tasks[2].kind, 'vocab-practice');
  assert.equal(inventory.tasks[2].likelyManual, false, 'vocabulary practice is auto-completable through the mobile API');
  assert.equal(inventory.tasks[0].graded, true, 'scoreDetail with non-zero weight marks the task graded');
  assert.equal(inventory.tasks[1].graded, false, 'scoreDetail all-zero tasks are ungraded');
  assert.equal(inventory.tasks[2].graded, true, 'missing scoreDetail defaults to graded');
  assert.equal(shouldRedoTask({ ...inventory.tasks[1], score: 0 }), false, 'ungraded tasks must never be flagged for redo');

  const key = '20261222';
  const plain = JSON.stringify({ hello: 'world' });
  const cipher = crypto.createCipheriv('aes-128-ecb', Buffer.from('1a2b3c4d' + key, 'utf8'), null);
  cipher.setAutoPadding(false);
  const padded = Buffer.concat([Buffer.from(plain, 'utf8'), Buffer.alloc(16 - (Buffer.byteLength(plain) % 16))]);
  const encrypted = 'unipus.' + Buffer.concat([cipher.update(padded), cipher.final()]).toString('hex');
  assert.equal(decryptUnipusPayload(encrypted, key), plain);

  const parsed = parseUnipusJson('{"id":1719920246414041107,"quesId":"1665193343628140544"}');
  assert.equal(parsed.id, '1719920246414041107');
  assert.equal(parsed.quesId, '1665193343628140544');

  const contentItems = [
    { id: '1719920246414041107', content: JSON.stringify({ type: 'vocabulary', category: 0 }) },
    { id: '1719920246414041108', content: JSON.stringify({ type: 'word-dictation', replyType: 'word-dictation', category: 6, children: [{ options: [{ value: 'nlcoostqdhxmsub' }] }] }) },
    { id: '1719920246414041109', content: JSON.stringify({ type: 'basic', replyType: 'singlechoice', category: 6 }) },
  ];
  const answerItems = [
    { id: '1719920246414041107', answer: '' },
    { id: '1719920246414041108', answer: JSON.stringify({ children: [{ answers: ['blossom'] }] }) },
    { id: '1719920246414041109', answer: JSON.stringify({ children: [{ answers: ['D'] }] }) },
  ];
  const payload = buildVocabPracticePayload(contentItems, answerItems, { courseId: 'course-v2:x', groupId: 'vocab', openId: 'u1', courseVersion: 147711 });
  assert.equal(payload.quesDatas.length, 3);
  assert.equal(payload.quesDatas[0].instanceId, '1719920246414041107');
  assert.equal(payload.isCompleted.length, 2, 'study-phase vocabulary card must be excluded from isCompleted');
  assert.equal(payload.submitType, 1);
  assert.deepEqual(JSON.parse(payload.quesDatas[2].answer).children[0].value, ['D']);
  const dictation = JSON.parse(payload.quesDatas[1].answer).children[0];
  assert.deepEqual(dictation.value, ['blossom']);
  assert.equal(dictation.extra.records.length, 7);
  const judges = JSON.parse(payload.thirdPartyJudges);
  assert.equal(judges.length, 2);
  assert.equal(judges[0].value, 'blossom');
  assert.equal(judges[1].value, 'D');
  assert.equal(payload.courseId, 'course-v2:x');
  assert.equal(payload.groupId, 'vocab');
  assert.equal(payload.openId, 'u1');
  assert.equal(payload.version, 'default');

  const here = new URL('.', import.meta.url);
  const player = fs.readFileSync(fileURLToPath(new URL('../lib/player.mjs', here)), 'utf8');
  for (const token of ['export async function completeVocabPractice', "? 'vocab-practice'", 'buildVocabPracticePayload']) {
    assert.ok(player.includes(token), 'player must support vocabulary practice completion: ' + token);
  }
  const companion = fs.readFileSync(fileURLToPath(new URL('../lib/companion.js', here)), 'utf8');
  for (const token of ["task.kind === 'vocab-practice'", 'completeVocabPractice(this.active, task, { shouldStop: () => auto.stopRequested })', "log('autoVocabPractice'", 'E_VOCAB_PRACTICE_MOBILE']) {
    assert.ok(companion.includes(token), 'companion must process vocabulary practice tasks: ' + token);
  }
  const client = fs.readFileSync(fileURLToPath(new URL('../client.js', here)), 'utf8');
  for (const token of ['log.autoVocabPractice', 'autoPhaseVocabPractice', 'error.E_VOCAB_PRACTICE_SUBMIT', 'error.E_VOCAB_PRACTICE_MOBILE']) {
    assert.ok(client.includes(token), 'panel must translate vocabulary practice logs/errors: ' + token);
  }
});

test('unit labels are attached to required tasks even when unit names omit the Unit number', () => {
  const tree = { units: [
    { url: 'u1', name: 'A new journey in life', children: [
      { url: 'a', name: 'Task A', base: 'fillblank-scoop', tab_type: 'task', children: [] },
    ] },
    { url: 'u2', name: 'Unit 2 Culture', children: [
      { url: 'b', name: 'Task B', base: 'short_answer', tab_type: 'task', children: [] },
    ] },
  ] };
  const progress = { u1: { leafs: { a: { state: { pass: 0, pass2: 0 }, strategies: { required: true } } } }, u2: { leafs: { b: { state: { pass: 0, pass2: 0 }, strategies: { required: true } } } } };
  const tasks = flattenTaskTree(tree, progress).tasks;
  assert.equal(tasks[0].unitTitle, 'A new journey in life');
  assert.equal(tasks[0].unitNumber, 1);
  assert.equal(tasks[0].unitLabel, 'Unit 1');
  assert.equal(tasks[1].unitLabel, 'Unit 2 Culture');
});

test('four exercise types expose targeted prompts, word banks, directions and textarea limits', () => {
  const here = new URL('.', import.meta.url);
  const pageLib = fs.readFileSync(fileURLToPath(new URL('../lib/pages/player.js', here)), 'utf8');
  for (const token of ['getWordBank', 'question-material-banked-cloze-reply .option-wrapper .option', 'question-inputbox-header', 'data-count', '[blank#', 'wordBank', 'directions', 'version: 15']) {
    assert.ok(pageLib.includes(token), 'page library must support the four exercise types: ' + token);
  }
  const snap = {
    title: 'Exercise',
    mainText: 'Complete the sentences.',
    materialText: '',
    directions: 'Complete the sentences with the words below. Change the form where necessary.',
    wordBank: ['complex', 'transition', 'unique'],
    choices: [],
    blanks: [
      { id: 'blank-1', number: 1, prompt: '1. smooth [blank#1] from high school', placeholder: '', maxLength: null, tag: 'input' },
      { id: 'blank-2', number: 2, prompt: '2. [blank#2] financial support', placeholder: '', maxLength: 1000, tag: 'textarea' },
    ],
  };
  const pub = publicQuizSnapshot(snap);
  assert.deepEqual(pub.wordBank, ['complex', 'transition', 'unique']);
  assert.equal(pub.directions.includes('Complete the sentences'), true);
  assert.equal(pub.blanks[0].number, 1);
  assert.equal(pub.blanks[1].maxLength, 1000);
  const bankedText = formatQuizPrompt({ taskName: 'Words and expressions', title: 'Unit 1 > Words and expressions', base: 'material-banked-cloze', unitLabel: 'Unit 1', snapshot: pub }, '');
  assert.ok(bankedText.includes('[词库]'));
  assert.ok(bankedText.includes('complex | transition | unique'));
  assert.ok(bankedText.includes('选词填空'));
  assert.ok(bankedText.includes('blank-1（第1空）'));
  assert.ok(bankedText.includes('单元：Unit 1'));
  const shortText = formatQuizPrompt({ taskName: 'Sharpening your skills', title: 'Unit 1 > Sharpening your skills', base: 'short_answer', snapshot: pub }, '');
  assert.ok(shortText.includes('简答题/改写'));
  assert.ok(shortText.includes('完整句子'));
  const messages = buildSolverMessages(pub, { taskTitle: 'Words and expressions', base: 'material-banked-cloze' });
  const payload = JSON.parse(messages[1].content);
  assert.deepEqual(payload.wordBank, ['complex', 'transition', 'unique']);
  assert.equal(payload.taskBase, 'material-banked-cloze');
  assert.equal(payload.items[1].type, 'long-answer');
  assert.equal(payload.items[1].number, 2);
  assert.ok(messages[0].content.includes('wordBank'));
  assert.ok(messages[0].content.includes('rewrite'));
});

test('inline dropdown exercises are exposed as quiz choices and keep option metadata', () => {
  const snap = {
    isPlayer: true,
    mainText: 'Select the correct word.',
    choices: [{
      id: 'choice-1',
      kind: 'dropdown',
      multiHint: false,
      prompt: 'The praise is truly [select] .',
      options: [{ key: 'A', text: 'deserved' }, { key: 'B', text: 'expressed' }],
      current: '',
      selected: false,
      wrapperIndex: 0,
    }],
    blanks: [],
    textareas: 0,
    media: [],
    primaryMediaIndex: -1,
  };
  assert.equal(classifySnapshot(snap, { tab: 'task', base: 'basic-scoop-content-dropdown' }), 'quiz');
  const pub = publicQuizSnapshot(snap);
  assert.equal(pub.choices[0].kind, 'dropdown');
  assert.equal(pub.choices[0].multiHint, false);
  assert.equal(pub.choices[0].options[1].text, 'expressed');
  assert.equal('wrapperIndex' in pub.choices[0], false, 'internal wrapper index must not leak to the panel');
  const here = new URL('.', import.meta.url);
  const pageLib = fs.readFileSync(fileURLToPath(new URL('../lib/pages/player.js', here)), 'utf8');
  for (const token of ['.scoop-select-wrapper', 'scoop-select-dropdown', 'getDropdownGroups', 'dropdownTriggerTarget', 'dropdownOptionTarget', 'dropdownState', 'version: 15', "el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })"]) {
    assert.ok(pageLib.includes(token), 'page library must support inline dropdowns: ' + token);
  }
  const player = fs.readFileSync(fileURLToPath(new URL('../lib/player.mjs', here)), 'utf8');
  for (const token of ["g.kind !== 'dropdown'", 'dropdownTriggerTarget', 'dropdownOptionTarget', 'dropdownState']) {
    assert.ok(player.includes(token), 'applyAnswers must handle inline dropdowns: ' + token);
  }
  const ai = fs.readFileSync(fileURLToPath(new URL('../lib/ai.mjs', here)), 'utf8');
  assert.ok(ai.includes('inline-dropdown-single-choice'), 'external solver items must mark inline dropdowns');
});

test('formats inline dropdown choices for DSH and external solver prompts', () => {
  const pending = {
    taskName: 'Collocations',
    title: 'Culture counts > Building your language > Collocations > Exercise',
    snapshot: {
      title: 'Exercise',
      mainText: 'Select the correct word.',
      materialText: '',
      choices: [{
        id: 'choice-1',
        kind: 'dropdown',
        multiHint: false,
        prompt: 'The praise is truly [select] .',
        options: [{ key: 'A', text: 'deserved' }, { key: 'B', text: 'expressed' }],
      }],
      blanks: [],
    },
  };
  const text = formatQuizPrompt(pending, '');
  assert.ok(text.includes('choice-1（下拉选择/单选）'));
  assert.ok(text.includes('A. deserved'));
  assert.ok(text.includes('B. expressed'));
  const messages = buildSolverMessages(pending.snapshot, { taskTitle: pending.title });
  const payload = JSON.parse(messages[1].content);
  assert.equal(payload.items[0].inputType, 'inline-dropdown-single-choice');
});

test('public quiz snapshot omits media URLs and keeps question ids', () => {
  const snap = {
    title: 'Quiz',
    mainText: 'Question text',
    materialText: '',
    choices: [{ id: 'choice-1', prompt: 'Pick', multiHint: false, options: [{ key: 'A', text: 'One' }, { key: 'B', text: 'Two' }] }],
    blanks: [{ id: 'blank-1', prompt: 'Fill', placeholder: 'word', maxLength: 20, tag: 'input' }],
    media: [{ tag: 'audio', src: 'https://example.test/secret-token.mp3', duration: 30, visible: false }],
    primaryMediaIndex: 0,
    footerButtons: ['提交'],
  };
  const result = publicQuizSnapshot(snap);
  assert.equal(result.choices[0].id, 'choice-1');
  assert.equal(result.blanks[0].id, 'blank-1');
  assert.equal(result.primaryMedia.tag, 'audio');
  assert.equal('src' in result.primaryMedia, false);
  assert.equal(JSON.stringify(result).includes('secret-token'), false);
});

test('builds solver messages and parses fenced JSON answers', () => {
  const snap = {
    title: 'Unit quiz',
    mainText: 'Read and answer',
    materialText: '',
    choices: [{ id: 'choice-1', prompt: 'Q1', multiHint: false, options: [{ key: 'A', text: 'One' }, { key: 'B', text: 'Two' }] }],
    blanks: [{ id: 'blank-1', prompt: 'Q2', placeholder: '', maxLength: null }],
  };
  const messages = buildSolverMessages(snap, { taskTitle: 'Quiz task', transcript: 'listening text' });
  assert.equal(messages.length, 2);
  assert.ok(messages[0].content.includes('JSON object'));
  const payload = JSON.parse(messages[1].content);
  assert.equal(payload.items.length, 2);
  assert.equal(payload.audioTranscript, 'listening text');
  const parsed = parseSolverResponse('```json\n{"answers":{"choice-1":"B","blank-1":"word"}}\n```');
  assert.deepEqual(parsed.answers, { 'choice-1': 'B', 'blank-1': 'word' });
  assert.throws(() => parseSolverResponse('not json'), (error) => error.code === 'E_AI_JSON');
});

test('required-only boundary: no optional processing or forged official-answer retrieval', () => {
  const here = new URL('.', import.meta.url);
  const player = fs.readFileSync(fileURLToPath(new URL('../lib/player.mjs', here)), 'utf8');
  assert.ok(player.includes('if (!progress?.strategies?.required) return;'), 'flattenTaskTree must drop non-required leaves');
  for (const forbidden of ['fetchOfficialAnswers', 'a824b379f126b8b7aa5e33dee83fb0a05aa7462c', 'edx.unipus.cn']) {
    assert.equal(player.includes(forbidden), false, 'unexpected forbidden helper: ' + forbidden);
  }
  const companion = fs.readFileSync(fileURLToPath(new URL('../lib/companion.js', here)), 'utf8');
  assert.equal(companion.includes('optional'), false, 'companion must not process optional items');
  assert.equal(companion.includes('playerAuth:'), false, 'player auth must not be serialized as state');
});

test('stuck initialization is detected and recovered by reloading the target hash', () => {
  const here = new URL('.', import.meta.url);
  const pageLib = fs.readFileSync(fileURLToPath(new URL('../lib/pages/player.js', here)), 'utf8');
  for (const token of ['const initializing = /程序正在初始化|请耐心等待/.test(pageText)', 'noticeVisible: notice > 0, initializing']) {
    assert.ok(pageLib.includes(token), 'snapshot must flag the initialization screen: ' + token);
  }
  const player = fs.readFileSync(fileURLToPath(new URL('../lib/player.mjs', here)), 'utf8');
  for (const token of ['snap.isPlayer && !snap.initializing', 'if (quick?.initializing)', "'E_PLAYER_INIT_STUCK'", "const initialTask = inventory.tasks.find((task) => !task.complete && task.kind !== 'vocab-practice')"]) {
    assert.ok(player.includes(token), 'player must recover from stuck initialization: ' + token);
  }
});

test('gotoLeaf waits for the SPA hash route instead of reloading 900ms after navigation', () => {
  const here = new URL('.', import.meta.url);
  const player = fs.readFileSync(fileURLToPath(new URL('../lib/player.mjs', here)), 'utf8');
  for (const token of ['Let the SPA finish its hash-route transition', 'await sleep(2500)', 'Only reload after the route has settled']) {
    assert.ok(player.includes(token), 'gotoLeaf must let the SPA settle before any reload: ' + token);
  }
  assert.ok(!/await sleep\(900\);\s*if \(expected[^]*?await cdp\.send\('Page\.reload'/.test(player), 'gotoLeaf must not reload 900ms after a hash navigation');
});

test('wrong-task redirects are detected and never played as the requested task', () => {
  const here = new URL('.', import.meta.url);
  const pageLib = fs.readFileSync(fileURLToPath(new URL('../lib/pages/player.js', here)), 'utf8');
  for (const token of ['version: 15', 'function leafPath()', 'leafPath: leafPath()', 'function noticeButton()']) {
    assert.ok(pageLib.includes(token), 'page library must expose leafPath and broader notice detection: ' + token);
  }
  const player = fs.readFileSync(fileURLToPath(new URL('../lib/player.mjs', here)), 'utf8');
  for (const token of ["'E_TASK_REDIRECTED'", 'async function currentLeafPath(cdp)', 'expectedPath && r?.leafPath && r.leafPath !== expectedPath', 'redirected: true', 'pathFromUrl(url)']) {
    assert.ok(player.includes(token), 'player must guard against redirects to another task: ' + token);
  }
  const companion = fs.readFileSync(fileURLToPath(new URL('../lib/companion.js', here)), 'utf8');
  for (const token of ['expectedPath: task.path', "code: 'E_TASK_REDIRECTED'", 'if (task.complete) {', 'refreshTaskProgress(this.active, task)', 'if (result.redirected)']) {
    assert.ok(companion.includes(token), 'companion must verify target/complete status before playing: ' + token);
  }
});

test('video playback seeks to a random point in the last 1-4 seconds and falls back to rate when seeking fails', () => {
  const here = new URL('.', import.meta.url);
  const pageLib = fs.readFileSync(fileURLToPath(new URL('../lib/pages/player.js', here)), 'utf8');
  for (const token of ['version: 15', "action === 'seekNearEnd'", 'minOffset = 1', 'maxOffset = Number.isFinite(r) && r > minOffset ? r : 4', 'Math.random() * Math.max(0, cappedMax - minOffset)', 'el.seekable', 'el.currentTime = target']) {
    assert.ok(pageLib.includes(token), 'page library must seek to a random point in the last 1-4 seconds: ' + token);
  }
  const player = fs.readFileSync(fileURLToPath(new URL('../lib/player.mjs', here)), 'utf8');
  for (const token of ["callPlayer(cdp, 'mediaCmd', ['seekNearEnd', 4, idx])", 'const seekDelay = 1200 + Math.random() * 1600', 'Seeking is not available for this media', "callPlayer(cdp, 'mediaCmd', ['rate', rate, idx])"]) {
    assert.ok(player.includes(token), 'watchMedia must seek near end with rate fallback: ' + token);
  }
});

test('late learning notices are dismissed before resuming media or submitting', () => {
  const here = new URL('.', import.meta.url);
  const pageLib = fs.readFileSync(fileURLToPath(new URL('../lib/pages/player.js', here)), 'utf8');
  assert.ok(pageLib.includes('version: 15'), 'page library version must bump to 15');
  assert.ok(pageLib.includes('notice: noticeTarget()'), 'mediaCmd must report a visible notice');
  const player = fs.readFileSync(fileURLToPath(new URL('../lib/player.mjs', here)), 'utf8');
  for (const token of ["if (r?.notice)", "reason: 'notice-blocked'", 'if (snap.noticeVisible)', 'Some learning notices appear slightly after']) {
    assert.ok(player.includes(token), 'player must handle delayed notices: ' + token);
  }
});

test('submitted exercise score is extracted from the page and surfaced in results', () => {
  const here = new URL('.', import.meta.url);
  const pageLib = fs.readFileSync(fileURLToPath(new URL('../lib/pages/player.js', here)), 'utf8');
  for (const token of ['.course-page-tip-score', '.course-page-tip-time', 'function pageResult()', 'version: 15', 'result: pageResult()']) {
    assert.ok(pageLib.includes(token), 'page library must extract submission score: ' + token);
  }
  const player = fs.readFileSync(fileURLToPath(new URL('../lib/player.mjs', here)), 'utf8');
  assert.ok(player.includes('after?.result?.score'), 'submitCurrent must wait for the score banner');
  const companion = fs.readFileSync(fileURLToPath(new URL('../lib/companion.js', here)), 'utf8');
  for (const token of ['submittedScore(', 'progress.score', 'this.submittedScore(submitted.after)']) {
    assert.ok(companion.includes(token), 'companion must attach score to task outcome: ' + token);
  }
  const tool = fs.readFileSync(fileURLToPath(new URL('../lib/dsh-tool.mjs', here)), 'utf8');
  assert.ok(tool.includes('得分 ${progress.score}'), 'DSH tool result must include the score when available');
  const client = fs.readFileSync(fileURLToPath(new URL('../client.js', here)), 'utf8');
  assert.ok(client.includes('item.progress.score'), 'panel result row must display the score');
});

test('panel only lists unfinished required tasks and hides completed items', () => {
  const here = new URL('.', import.meta.url);
  const client = fs.readFileSync(fileURLToPath(new URL('../client.js', here)), 'utf8');
  assert.ok(client.includes('task.required && !isTaskComplete(task)'), 'pending list must filter required unfinished tasks only');
  assert.ok(client.includes('task.complete === true || Number(task.pass || 0) > 0 || Number(task.pass2 || 0) > 0'), 'completion must fall back to pass/pass2');
  assert.equal(client.includes('ucp-doneScroll'), false, 'completed items must not be rendered in the panel');
  assert.equal(client.includes("key: 'completed'"), false, 'completed section must be removed');
  const companion = fs.readFileSync(fileURLToPath(new URL('../lib/companion.js', here)), 'utf8');
  assert.ok(companion.includes('pass: Number(task.pass || 0)'), 'host must serialize pass for client-side completion fallback');
  assert.ok(companion.includes('pass2: Number(task.pass2 || 0)'), 'host must serialize pass2 for client-side completion fallback');
});

test('formats a DSH quiz prompt with all item ids and the submit tool name', () => {
  const pending = {
    taskId: 'u1g3',
    taskName: 'Task 1',
    title: 'Unit 1 > Task 1',
    snapshot: {
      title: 'Exercise',
      mainText: 'Read and answer.',
      materialText: 'Shared material.',
      choices: [{ id: 'choice-1', prompt: 'Pick one', multiHint: false, options: [{ key: 'A', text: 'One' }, { key: 'B', text: 'Two' }] }],
      blanks: [{ id: 'blank-1', prompt: 'Fill it', placeholder: 'word', maxLength: 20 }],
    },
  };
  const text = formatQuizPrompt(pending, 'audio transcript text');
  assert.ok(text.includes('【U校园自动学习 · 必修练习待作答】'));
  assert.ok(text.includes(QUIZ_TOOL_NAME));
  assert.ok(text.includes('choice-1'));
  assert.ok(text.includes('blank-1'));
  assert.ok(text.includes('B. Two'));
  assert.ok(text.includes('audio transcript text'));
  assert.ok(text.includes('{"answers"'));
});

test('DSH quiz tool returns structured results and records failures', async () => {
  let received = null;
  const service = {
    async submitQuizAnswers(answers, meta) {
      received = { answers, meta };
      return { status: 'done', progress: { pass: 1, pass2: 0 } };
    },
    recordFailure(error) { return { code: 'E_TEST', message: String(error?.message || error) }; },
  };
  const tool = createQuizTool(service);
  assert.equal(tool.name, 'unipus_answer_quiz');
  assert.equal(tool.host, 'independent');
  assert.equal(tool.parameters.required[0], 'answers');
  assert.deepEqual(tool.output.schema.required, ['ok', 'status', 'message']);
  const rendered = tool.output.render({}, { ok: true, status: 'done', message: 'ok' });
  assert.deepEqual(rendered, [{ type: 'text', text: 'ok' }]);
  const result = await tool.execute({ answers: { 'choice-1': 'B' } }, { agent: { session: { id: 'sess-1' } } });
  assert.equal(result.ok, true);
  assert.equal(result.status, 'done');
  assert.deepEqual(received.answers, { 'choice-1': 'B' });
  assert.equal(received.meta.source, 'dsh');
  assert.equal(received.meta.sessionId, 'sess-1');

  const failing = createQuizTool({
    async submitQuizAnswers() { throw new Error('boom'); },
    recordFailure(error) { return { message: String(error.message) }; },
  });
  const failed = await failing.execute({ answers: {} }, {});
  assert.equal(failed.ok, false);
  assert.equal(failed.status, 'error');
  assert.ok(failed.message.includes('boom'));
});

test('auto loop keeps going after errors or unmarked tasks and records the failure detail', () => {
  const here = new URL('.', import.meta.url);
  const companion = fs.readFileSync(fileURLToPath(new URL('../lib/companion.js', here)), 'utf8');
  assert.ok(companion.includes('Never stall the queue'), 'runAutoLoop must continue after a failed/unmarked task');
  assert.ok(companion.includes('this.autoSkipped.add(task.id)'), 'failed tasks must be marked skipped');
  assert.ok(companion.includes("this.log('autoTaskError'"), 'failed tasks must be logged as errors');
  assert.ok(companion.includes('finishAutoRound()'), 'the loop must finish a round when nothing remains');
  assert.ok(companion.includes("auto.phase = counts.completion ? 'done' : 'finished'"), 'a round with skipped items ends in finished state');
  assert.equal(companion.includes('auto.phase = outcome.status;'), false, 'outcomes must no longer stop the queue');
});

test('host bridge avoids bare @deepseek-ai imports so local plugin loading stays self-contained', () => {
  const here = new URL('.', import.meta.url);
  for (const file of ['../index.js', '../lib/dsh-tool.mjs', '../lib/companion.js']) {
    const source = fs.readFileSync(fileURLToPath(new URL(file, here)), 'utf8');
    assert.equal(source.includes("from '@deepseek-ai/"), false, file + ' must not import @deepseek-ai at runtime');
  }
  const index = fs.readFileSync(fileURLToPath(new URL('../index.js', here)), 'utf8');
  assert.ok(index.includes("ctx.inject(['tools', 'sessionController']"));
  assert.ok(index.includes('createQuizTool'));
});

test('redo flag only applies to graded non-zero scores below the threshold', () => {
  assert.equal(shouldRedoTask({ required: true, graded: true, score: 59.5 }), true);
  assert.equal(shouldRedoTask({ required: true, graded: true, score: 60 }), false);
  assert.equal(shouldRedoTask({ required: true, graded: true, score: 100 }), false);
  assert.equal(shouldRedoTask({ required: true, graded: true, score: 0 }), false, 'resubmission 0 分属平台正常计分，不得标记需重做');
  assert.equal(shouldRedoTask({ required: true, graded: false, score: 30 }), false, '未计分题型（scoreDetail 全 0）不得标记需重做');
  assert.equal(shouldRedoTask({ required: true, graded: true, score: null }), false);
  assert.equal(shouldRedoTask({ required: true, graded: true, score: undefined }), false);
  assert.equal(shouldRedoTask({ required: false, graded: true, score: 10 }), false);
  assert.equal(shouldRedoTask(null), false);
});

test('completed tasks are never re-answered and low scores are informational only', () => {
  const here = new URL('.', import.meta.url);
  const player = fs.readFileSync(fileURLToPath(new URL('../lib/player.mjs', here)), 'utf8');
  for (const token of [
    'export const REDO_SCORE_THRESHOLD = 60',
    'export async function fetchModuleScores',
    'user_module',
    'score_avg',
    'export function shouldRedoTask(task)',
    'score > 0 && score < REDO_SCORE_THRESHOLD',
    'task.needsRedo = shouldRedoTask(task)',
    'const graded = scoreDetail ? scoreDetail.some((value) => Number(value) > 0) : true',
    'refreshScores',
  ]) {
    assert.ok(player.includes(token), 'player must detect low-score required quizzes without flagging normal 0 scores: ' + token);
  }
  const companion = fs.readFileSync(fileURLToPath(new URL('../lib/companion.js', here)), 'utf8');
  for (const token of [
    'needsRedo: Boolean(task.needsRedo)',
    "this.log('autoRedoNeeded'",
    'task.needsRedo = shouldRedoTask(task)',
    'const fullScore = Boolean(this.autoOptions && this.autoOptions.fullScore);',
    "const fullScoreRedo = Boolean(this.autoOptions.fullScore) && task.kind === 'quiz' && task.complete",
    "this.log('autoFullScoreMissed'",
    'const done = required.filter((task) => task.complete).length',
    'if (task.complete) {',
  ]) {
    assert.ok(companion.includes(token), 'companion must never re-answer passed tasks and keep low scores informational: ' + token);
  }
  assert.equal(companion.includes("status: 'redo-needed'"), false, 'redo-needed status must be removed');
  assert.equal(companion.includes('E_REDO_LOW_SCORE'), false, 'redo low-score error must be removed');
  const client = fs.readFileSync(fileURLToPath(new URL('../client.js', here)), 'utf8');
  assert.ok(client.includes('log.autoRedoNeeded'), 'panel must translate the low-score notice');
  assert.ok(client.includes('task.required && !isTaskComplete(task)'), 'pending list must only contain unfinished tasks');
  assert.equal(client.includes('!isTaskComplete(task) || task.needsRedo'), false, 'completed tasks must not re-enter the pending list');
  assert.equal(client.includes("status === 'redo-needed'"), false, 'redo-needed result label must be removed');
  assert.equal(client.includes('state.requiredRedo > 0'), false, 'redo summary chip must be removed');
  for (const token of ['fullScoreRedo', 'fullScoreOpt', 'fullScore: fullScoreOpt', 'fullScoreCandidates', 'fullScoreOptionCount', "type: 'checkbox'"]) {
    assert.ok(client.includes(token), 'panel must offer the optional full-score redo checkbox: ' + token);
  }
});

test('brush-hours mode opens a random required page and keeps activity alive', () => {
  const tasks = [
    { id: 'q1', required: true, kind: 'quiz', tab: 'task' },
    { id: 'r1', required: true, kind: 'reading', tab: 'text' },
    { id: 'v1', required: true, kind: 'media', tab: 'video' },
    { id: 'o1', required: false, kind: 'reading', tab: 'text' },
  ];
  assert.equal(pickRandomHoursTask(tasks, () => 0).id, 'r1');
  assert.equal(pickRandomHoursTask(tasks, () => 0.99).id, 'v1');
  assert.equal(pickRandomHoursTask([tasks[0]], () => 0).id, 'q1');
  assert.equal(pickRandomHoursTask([], () => 0), null);

  const here = new URL('.', import.meta.url);
  const pageLib = fs.readFileSync(fileURLToPath(new URL('../lib/pages/player.js', here)), 'utf8');
  for (const token of ['version: 15', 'function idlePrompt()', '长时间未操作', 'idlePrompt: Boolean(idle.found)', 'idlePrompt,']) {
    assert.ok(pageLib.includes(token), 'page library must detect inactivity prompts: ' + token);
  }
  const player = fs.readFileSync(fileURLToPath(new URL('../lib/player.mjs', here)), 'utf8');
  for (const token of [
    'export function pickRandomHoursTask',
    'export async function hoursActivityPulse',
    "callPlayer(cdp, 'idlePrompt')",
    "type: 'mouseMoved'",
    "type: 'mouseWheel'",
    "type: 'keyDown'",
    "callPlayer(cdp, 'mediaCmd', ['play', 1, index])",
  ]) {
    assert.ok(player.includes(token), 'player must support brush-hours activity: ' + token);
  }
  const companion = fs.readFileSync(fileURLToPath(new URL('../lib/companion.js', here)), 'utf8');
  for (const token of [
    'ACTIONS_ALLOWED_DURING_HOURS',
    'async startHours(payload = {})',
    'async runHoursLoop(hours, task)',
    'stopHours(reason = \'manual\')',
    'finishHours(hours, reason = \'manual\')',
    'hoursActivityPulse(cdp)',
    'hoursPageRestored',
    'E_HOURS_BUSY',
    'E_HOURS_NO_TASK',
    'E_HOURS_INVALID',
    "case 'hours/start'",
    "case 'hours/stop'",
  ]) {
    assert.ok(companion.includes(token), 'companion must implement brush-hours lifecycle: ' + token);
  }
});

test('brush-hours shutdown is scheduled for 60 seconds and can be cancelled', () => {
  assert.equal(SHUTDOWN_DELAY_SECONDS, 60);
  assert.deepEqual(shutdownArgsFor('win32', 60), ['/s', '/t', '60']);
  assert.deepEqual(cancelShutdownArgsFor('win32'), ['/a']);
  const previous = process.env.DSH_UNIPUS_DISABLE_SHUTDOWN;
  process.env.DSH_UNIPUS_DISABLE_SHUTDOWN = '1';
  try {
    const result = scheduleSystemShutdown({ seconds: 60, platform: 'win32' });
    assert.equal(result.skipped, true, 'unit tests must never schedule a real shutdown');
    assert.deepEqual(result.args, ['/s', '/t', '60']);
  } finally {
    if (previous === undefined) delete process.env.DSH_UNIPUS_DISABLE_SHUTDOWN;
    else process.env.DSH_UNIPUS_DISABLE_SHUTDOWN = previous;
  }
  const here = new URL('.', import.meta.url);
  const companion = fs.readFileSync(fileURLToPath(new URL('../lib/companion.js', here)), 'utf8');
  for (const token of [
    'SHUTDOWN_DELAY_SECONDS',
    'scheduleSystemShutdown({ seconds })',
    'cancelSystemShutdown()',
    'scheduleShutdown(reason',
    'cancelShutdown()',
    'hoursShutdownScheduled',
    'hoursShutdownCancelled',
    "case 'hours/shutdown/cancel'",
    'shutdownAfterClose',
  ]) {
    assert.ok(companion.includes(token), 'companion must implement optional shutdown: ' + token);
  }
  const client = fs.readFileSync(fileURLToPath(new URL('../client.js', here)), 'utf8');
  for (const token of ['hoursTitle', 'hoursStart', 'hoursStop', 'hoursMinutesLabel', 'hoursShutdownLabel', 'hoursShutdownScheduled', "request('hours/start'", "request('hours/stop')", "request('hours/shutdown/cancel')", 'shutdownInfo.remainingSeconds']) {
    assert.ok(client.includes(token), 'panel must expose brush-hours controls: ' + token);
  }
});

test('question-type classifier adds dedicated prompts for every exercise type', () => {
  const cases = [
    {
      name: 'dropdown',
      pending: { base: 'basic-scoop-content-dropdown', snapshot: { choices: [{ id: 'choice-1', kind: 'dropdown', prompt: 'Choose', options: [{ key: 'A', text: 'deserved' }, { key: 'B', text: 'expressed' }] }], blanks: [] } },
      expectTypes: ['dropdown'],
      zh: '内嵌下拉选择',
      en: 'Inline dropdown',
    },
    {
      name: 'banked-cloze',
      pending: { base: 'material-banked-cloze', snapshot: { directions: 'Complete the sentences with the words below.', wordBank: ['complex', 'unique'], blanks: [{ id: 'blank-1', prompt: 'smooth [blank#1]' }], choices: [] } },
      expectTypes: ['banked-cloze'],
      zh: '选词填空',
      en: 'Banked cloze',
    },
    {
      name: 'summary-fill',
      pending: { base: 'fillblank-scoop', snapshot: { blanks: [{ id: 'blank-1', prompt: '1. The [blank#1] is clear.' }], choices: [] } },
      expectTypes: ['summary-fill'],
      zh: '摘要/句子填空',
      en: 'Summary/sentence completion',
    },
    {
      name: 'fill-blank',
      pending: { base: 'basic-fill', snapshot: { blanks: [{ id: 'blank-1', prompt: 'The sky is [blank#1].' }], choices: [] } },
      expectTypes: ['fill-blank'],
      zh: '填空题',
      en: 'Fill-in-the-blank',
    },
    {
      name: 'short-answer',
      pending: { base: 'short_answer', snapshot: { blanks: [{ id: 'blank-1', prompt: 'Rewrite the sentence.' }], choices: [] } },
      expectTypes: ['short-answer'],
      zh: '简答题/改写',
      en: 'Short answer/rewrite',
    },
    {
      name: 'translation',
      pending: { base: 'translation', snapshot: { blanks: [{ id: 'blank-1', prompt: 'Translate the sentence.' }], choices: [] } },
      expectTypes: ['translation'],
      zh: '翻译',
      en: 'Translation',
    },
    {
      name: 'true-false',
      pending: { snapshot: { choices: [{ id: 'choice-1', multiHint: false, prompt: 'The statement is true.', options: [{ key: 'A', text: 'True' }, { key: 'B', text: 'False' }] }], blanks: [] } },
      expectTypes: ['true-false'],
      zh: '判断题',
      en: 'True/False',
    },
    {
      name: 'multi-choice',
      pending: { snapshot: { choices: [{ id: 'choice-1', multiHint: true, prompt: 'Select all that apply.', options: [{ key: 'A', text: 'One' }, { key: 'B', text: 'Two' }, { key: 'C', text: 'Three' }] }], blanks: [] } },
      expectTypes: ['multi-choice'],
      zh: '多项选择',
      en: 'Multiple choice',
    },
    {
      name: 'reading-choice',
      pending: { snapshot: { materialText: 'A long passage about climate.', directions: 'Read the passage and choose the best answer.', choices: [{ id: 'choice-1', multiHint: false, prompt: 'What is the main idea?', options: [{ key: 'A', text: 'One' }, { key: 'B', text: 'Two' }] }], blanks: [] } },
      expectTypes: ['reading-choice', 'single-choice'],
      zh: '阅读理解',
      en: 'Reading comprehension',
    },
    {
      name: 'listening',
      pending: { snapshot: { primaryMedia: { tag: 'audio' }, choices: [{ id: 'choice-1', multiHint: false, prompt: 'What did they say?', options: [{ key: 'A', text: 'One' }, { key: 'B', text: 'Two' }] }], blanks: [] } },
      expectTypes: ['listening', 'single-choice'],
      zh: '听力题',
      en: 'Listening',
    },
  ];
  for (const item of cases) {
    const analysis = classifyQuestionTypes(item.pending.snapshot, item.pending, '');
    assert.deepEqual(analysis.types, item.expectTypes, item.name + ' classification');
    assert.ok(analysis.zh.join(' ').includes(item.zh), item.name + ' zh rule');
    assert.ok(analysis.en.join(' ').includes(item.en), item.name + ' en rule');
    const prompt = formatQuizPrompt(item.pending, '');
    assert.ok(prompt.includes('[题型专属要求]'), item.name + ' prompt must contain type-specific rules');
    assert.ok(prompt.includes(item.zh), item.name + ' DSH prompt must include the type label/rule');
    const messages = buildSolverMessages(item.pending.snapshot, { base: item.pending.base, taskTitle: item.name });
    const payload = JSON.parse(messages[1].content);
    assert.deepEqual(payload.questionTypes, item.expectTypes, item.name + ' solver payload types');
    assert.ok(messages[0].content.includes(item.en), item.name + ' solver system prompt must include type rules');
  }
  const listeningText = formatQuizPrompt({ snapshot: { choices: [{ id: 'choice-1', multiHint: false, prompt: 'Q', options: [{ key: 'A', text: 'One' }, { key: 'B', text: 'Two' }] }], blanks: [] } }, 'listening transcript');
  assert.ok(listeningText.includes('听力题'), 'transcript must trigger the listening-specific prompt');
  assert.ok(listeningText.includes('[听力转写]'));
});

test('paragraph matching, sequence matching, vocabulary cards and pure reading are handled', () => {
  const here = new URL('.', import.meta.url);
  const baseSnap = () => ({ isPlayer: true, choices: [], blanks: [], textareas: 0, media: [], primaryMediaIndex: -1, mainText: '', mobileOnly: false });
  const paraSnap = {
    directions: 'Read the text again and identify the paragraph from which the information in each statement is derived.',
    choices: Array.from({ length: 7 }, (_, i) => ({
      id: 'choice-' + (i + 1),
      kind: 'dropdown',
      prompt: i === 0 ? 'Understanding the text' : 'statement ' + (i + 1),
      options: ['Para. 1', 'Para. 2', 'Para. 3', 'Para. 4', 'Para. 5', 'Para. 6', 'Para. 7'].map((text, idx) => ({ key: String.fromCharCode(65 + idx), text })),
    })),
    blanks: [],
  };
  const paraTypes = classifyQuestionTypes(paraSnap, {}, '');
  assert.ok(paraTypes.types.includes('paragraph-match'), 'paragraph dropdowns must be classified');
  assert.ok(paraTypes.types.includes('dropdown'));
  assert.ok(paraTypes.zh.join(' ').includes('段落匹配'));
  assert.ok(formatQuizPrompt({ base: 'basic', snapshot: paraSnap }, '').includes('段落匹配'));

  const sequence = {
    words: [
      { id: 'seq-1', number: 1, text: 'beautification' },
      { id: 'seq-2', number: 2, text: 'characterization' },
    ],
    definitions: [
      { key: 'A', text: 'the adaptation of something to be operated by computer' },
      { key: 'B', text: 'the act of making something more beautiful' },
    ],
    order: ['A', 'B'],
  };
  const seqSnap = { sequence, choices: [], blanks: [] };
  assert.equal(classifySnapshot({ ...baseSnap(), sequence }, {}), 'quiz');
  const seqTypes = classifyQuestionTypes(seqSnap, { base: 'sequence' }, '');
  assert.deepEqual(seqTypes.types, ['matching']);
  assert.ok(seqTypes.zh.join(' ').includes('配对/排序匹配'));
  const seqPrompt = formatQuizPrompt({ base: 'sequence', title: 'Exercise 2', snapshot: seqSnap }, '');
  assert.ok(seqPrompt.includes('配对/排序匹配题'));
  assert.ok(seqPrompt.includes('seq-1'));
  assert.ok(seqPrompt.includes('the act of making something more beautiful'));
  const seqMessages = buildSolverMessages(seqSnap, { base: 'sequence', taskTitle: 'Exercise 2' });
  const seqPayload = JSON.parse(seqMessages[1].content);
  assert.deepEqual(seqPayload.questionTypes, ['matching']);
  assert.equal(seqPayload.items.find((item) => item.id === 'seq-1').type, 'matching');
  assert.ok(seqMessages[0].content.includes('Matching/ordering'));

  assert.equal(classifySnapshot({ ...baseSnap(), vocabulary: true }, {}), 'vocabulary');
  assert.equal(classifySnapshot({ ...baseSnap(), richText: true, primaryMediaIndex: 0, media: [{ tag: 'audio', visible: false }] }, {}), 'reading');

  const tree = { units: [{ url: 'u6', name: 'Unit 6', children: [
    { url: 'read', name: 'Reading in detail', base: 'rich-text-read', tab_type: 'Interaction', children: [] },
    { url: 'vocab', name: 'Reading Vocabulary', base: 'vocabulary', tab_type: 'Vocabulary', children: [] },
  ] }] };
  const progress = { u6: { leafs: {
    read: { state: { pass: 0, pass2: 0 }, strategies: { required: true } },
    vocab: { state: { pass: 0, pass2: 0 }, strategies: { required: true } },
  } } };
  const tasks = flattenTaskTree(tree, progress).tasks;
  assert.equal(tasks[0].kind, 'reading');
  assert.equal(tasks[0].likelyManual, false, 'rich-text-read must not be treated as manual');
  assert.equal(tasks[1].kind, 'vocabulary');
  assert.equal(tasks[1].likelyManual, false, 'vocabulary cards must not be treated as manual');

  const pageLib = fs.readFileSync(fileURLToPath(new URL('../lib/pages/player.js', here)), 'utf8');
  for (const token of ['function getSequence()', 'function sequenceDragTargets', 'sequenceState, sequenceDragTargets', 'sequence: getSequence()', 'richText:', 'vocabulary:', 'version: 15']) {
    assert.ok(pageLib.includes(token), 'page library must support sequence/vocabulary/rich text: ' + token);
  }
  const player = fs.readFileSync(fileURLToPath(new URL('../lib/player.mjs', here)), 'utf8');
  for (const token of ['async function applySequenceAnswers', 'async function dragBetween', 'export async function traverseVocabulary', "callPlayer(cdp, 'sequenceDragTargets'", "callPlayer(cdp, 'sequenceSortMove'", "kind === 'vocabulary'", 'snap.richText']) {
    assert.ok(player.includes(token), 'player must support new page kinds: ' + token);
  }
  const companion = fs.readFileSync(fileURLToPath(new URL('../lib/companion.js', here)), 'utf8');
  for (const token of ['traverseVocabulary(cdp', "kind === 'vocabulary'", "log('autoVocabulary'", 'pureReading ? 180 : undefined', 'E_VOCAB_STALLED', 'attempt < 10']) {
    assert.ok(companion.includes(token), 'companion must process vocabulary and pure reading pages: ' + token);
  }
  const client = fs.readFileSync(fileURLToPath(new URL('../client.js', here)), 'utf8');
  for (const token of ['log.autoVocabulary', 'error.E_VOCAB_STALLED']) {
    assert.ok(client.includes(token), 'panel must translate new vocabulary logs/errors: ' + token);
  }
});

test('update checker compares versions, picks the release zip, and is wired to the panel', () => {
  assert.equal(compareVersions('2.21.0', '2.20.0'), 1);
  assert.equal(compareVersions('v2.20.0', '2.20.0'), 0);
  assert.equal(compareVersions('2.19.9', '2.20.0'), -1);
  assert.equal(compareVersions('2.20', '2.20.0'), 0);
  const release = parseRelease({
    tag_name: 'v2.21.0',
    html_url: 'https://github.com/Huzhenghua/U_Campus/releases/tag/v2.21.0',
    body: 'notes',
    assets: [
      { name: 'readme.txt', browser_download_url: 'https://example.com/readme.txt' },
      { name: 'unipus-study-companion-2.21.0.zip', browser_download_url: 'https://example.com/unipus-study-companion-2.21.0.zip', url: 'https://api.github.com/repos/Huzhenghua/U_Campus/releases/assets/42', size: 123456, digest: 'sha256:abc' },
    ],
  }, '2.20.0');
  assert.equal(release.latest, '2.21.0');
  assert.equal(release.current, '2.20.0');
  assert.equal(release.zipName, 'unipus-study-companion-2.21.0.zip');
  assert.equal(release.downloadUrl, 'https://example.com/unipus-study-companion-2.21.0.zip');
  assert.equal(release.assetApiUrl, 'https://api.github.com/repos/Huzhenghua/U_Campus/releases/assets/42');
  assert.equal(release.assetSize, 123456);
  assert.equal(release.url, 'https://github.com/Huzhenghua/U_Campus/releases/tag/v2.21.0');

  const here = new URL('.', import.meta.url);
  const updateLib = fs.readFileSync(fileURLToPath(new URL('../lib/update.mjs', here)), 'utf8');
  for (const token of ['export const UPDATE_CHECK_TTL_MS', 'export const UPDATE_RETRY_MS', 'compareVersions', 'fetchLatestRelease', 'fetchLatestReleaseViaPage', 'export function extractZip', 'export function findPackageRoot', 'export function copyDirectory', 'assetApiUrl', 'expectedSize']) {
    assert.ok(updateLib.includes(token), 'update library must expose check helpers: ' + token);
  }
  const companion = fs.readFileSync(fileURLToPath(new URL('../lib/companion.js', here)), 'utf8');
  for (const token of ['maybeCheckUpdate(', 'publicUpdate()', "case 'update/check'", "case 'update/open'", "case 'update/install'", "case 'update/dismiss'", 'async installUpdate()', 'scheduleReloadAfterUpdate()', "log('updateAvailable'", "log('updateDownloaded'", "log('updateInstalled'", 'update: this.publicUpdate()', 'this.maybeCheckUpdate().catch(() => {});', "const ttl = this.update.error ? UPDATE_RETRY_MS : UPDATE_CHECK_TTL_MS;"]) {
    assert.ok(companion.includes(token), 'companion must check and expose plugin updates: ' + token);
  }
  const client = fs.readFileSync(fileURLToPath(new URL('../client.js', here)), 'utf8');
  for (const token of ['ucp-update', 'updateAvailableTitle', 'updateNow', "request('update/install')", "request('update/dismiss')", 'log.updateDownloaded', 'log.updateInstalled', 'updateInstalling', "request('update/check')", 'updateCheckNow', 'updateCheckFailed']) {
    assert.ok(client.includes(token), 'panel must show the update reminder, manual check entry, and update button: ' + token);
  }
});

test('AI update tool + TLS-fallback fetch: repo-based install is exposed to the DSH AI', () => {
  const here = new URL('.', import.meta.url);
  const tool = fs.readFileSync(fileURLToPath(new URL('../lib/dsh-tool.mjs', here)), 'utf8');
  for (const token of ['unipus_update_plugin', 'createUpdateTool', 'installLatestFromRepo', 'installLocalUpdateZip', 'zipPath']) {
    assert.ok(tool.includes(token), 'AI update tool must be complete: ' + token);
  }
  const index = fs.readFileSync(fileURLToPath(new URL('../index.js', here)), 'utf8');
  assert.ok(index.includes('createUpdateTool'), 'index.js must register the AI update tool');
  const companion = fs.readFileSync(fileURLToPath(new URL('../lib/companion.js', here)), 'utf8');
  for (const token of ['installLatestFromRepo', 'installLocalUpdateZip', 'applyUpdateZip', 'E_UPDATE_CHECK']) {
    assert.ok(companion.includes(token), 'companion must expose repo/local AI update entry: ' + token);
  }
  const updateLib = fs.readFileSync(fileURLToPath(new URL('../lib/update.mjs', here)), 'utf8');
  for (const token of ['isCertificateError', 'insecureGet', 'fetchUrlBuffer', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE']) {
    assert.ok(updateLib.includes(token), 'update fetch must fall back on certificate errors: ' + token);
  }
});

test('auto-update zip helpers extract the release package, locate its root, and copy over an install', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ucp-update-test-'));
  try {
    const zipPath = path.join(tmp, 'pkg.zip');
    fs.writeFileSync(zipPath, buildStoredZip([
      ['unipus-study-companion/package.json', JSON.stringify({ name: '@local/unipus-study-companion', version: '9.9.9' })],
      ['unipus-study-companion/index.js', 'export const apply = () => {};\n'],
    ]));
    const entries = readZipEntries(fs.readFileSync(zipPath));
    assert.equal(entries.length, 2);
    assert.equal(entries[0].name, 'unipus-study-companion/package.json');
    const unpacked = path.join(tmp, 'unpacked');
    assert.equal(extractZip(zipPath, unpacked).files, 2);
    const root = findPackageRoot(unpacked);
    assert.equal(root, path.join(unpacked, 'unipus-study-companion'));
    assert.equal(JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version, '9.9.9');
    const installed = path.join(tmp, 'installed');
    fs.mkdirSync(installed, { recursive: true });
    fs.writeFileSync(path.join(installed, 'old.txt'), 'old');
    copyDirectory(root, installed);
    assert.ok(fs.existsSync(path.join(installed, 'index.js')));
    assert.ok(fs.existsSync(path.join(installed, 'old.txt')));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('human-like pacing, submit review pause, and vocabulary practice delays lower risk', () => {
  const here = new URL('.', import.meta.url);
  const player = fs.readFileSync(fileURLToPath(new URL('../lib/player.mjs', here)), 'utf8');
  for (const token of [
    'export async function humanPause(minMs = 1500, jitterMs = 1500)',
    'await humanPause(1500, 1500);',
    'return await humanClick(cdp, { x, y });',
    'await humanPause(2000, 3000);',
    "const result = await callPlayer(cdp, 'fillBlank', [b.id, value]);",
    'async function humanReviewPause(cdp)',
    'await humanReviewPause(cdp);',
    'const settleMs = Math.max(1000, Number(waitMs) || 6000) + Math.floor(Math.random() * 2500);',
    'export async function completeVocabPractice(active, task, { shouldStop = () => false } = {})',
    'const learnMs = wordCount > 0',
    'const answerMs = Math.min(90000',
    'if (!(await waitHuman(learnMs, 0))) return { ok: false, stopped: true };',
    'if (!(await waitHuman(answerMs, 0))) return { ok: false, stopped: true };',
  ]) {
    assert.ok(player.includes(token), 'player must add human-like pacing: ' + token);
  }
  const companion = fs.readFileSync(fileURLToPath(new URL('../lib/companion.js', here)), 'utf8');
  for (const token of ['completeVocabPractice(this.active, task, { shouldStop: () => auto.stopRequested })', 'await humanPause(2000, 2500);']) {
    assert.ok(companion.includes(token), 'companion must pace vocabulary practice and task gaps: ' + token);
  }
});

testAsync('auto-update: installUpdate downloads, verifies, replaces files, and schedules the reload hook', async () => {
  const { CompanionService } = await import('../lib/companion.js');
  const http = await import('node:http');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ucp-e2e-update-'));
  const oldEnv = process.env.DSH_UNIPUS_DISABLE_UPDATE_CHECK;
  process.env.DSH_UNIPUS_DISABLE_UPDATE_CHECK = '1';
  let server;
  try {
    const pluginRoot = path.join(tmp, 'plugin');
    fs.mkdirSync(path.join(pluginRoot, 'lib'), { recursive: true });
    fs.writeFileSync(path.join(pluginRoot, 'package.json'), JSON.stringify({ name: '@local/unipus-study-companion', version: '1.0.0' }));
    fs.writeFileSync(path.join(pluginRoot, 'index.js'), 'old-index');
    fs.writeFileSync(path.join(pluginRoot, 'lib', 'old.txt'), 'old');
    const dataDir = path.join(tmp, 'data');
    const zipBuf = buildStoredZip([
      ['unipus-study-companion/package.json', JSON.stringify({ name: '@local/unipus-study-companion', version: '9.9.9' })],
      ['unipus-study-companion/index.js', 'new-index'],
      ['unipus-study-companion/lib/new.mjs', 'export const x = 1;'],
    ]);
    server = http.createServer((req, res) => { res.writeHead(200, { 'content-type': 'application/zip' }); res.end(zipBuf); });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;
    let reloads = 0;
    const svc = new CompanionService({ dataDir, pluginRoot, reload: () => { reloads += 1; } });
    svc.update = { ...svc.update, current: '1.0.0', latest: '9.9.9', available: true, checkedAt: Date.now(),
      zipName: 'unipus-study-companion-9.9.9.zip', downloadUrl: `http://127.0.0.1:${port}/pkg.zip`, assetApiUrl: '', assetSize: zipBuf.length };
    const result = await svc.installUpdate();
    assert.equal(result.updated, true);
    assert.equal(result.from, '1.0.0');
    assert.equal(result.latest, '9.9.9');
    assert.equal(JSON.parse(fs.readFileSync(path.join(pluginRoot, 'package.json'), 'utf8')).version, '9.9.9');
    assert.equal(fs.readFileSync(path.join(pluginRoot, 'index.js'), 'utf8'), 'new-index');
    assert.ok(fs.existsSync(path.join(pluginRoot, 'lib', 'new.mjs')));
    assert.ok(fs.existsSync(path.join(pluginRoot, 'lib', 'old.txt')), 'existing files are kept');
    assert.ok(fs.existsSync(result.backup) && fs.existsSync(path.join(result.backup, 'package.json')));
    assert.equal(JSON.parse(fs.readFileSync(path.join(result.backup, 'package.json'), 'utf8')).version, '1.0.0');
    await new Promise((resolve) => setTimeout(resolve, 900));
    assert.equal(reloads, 1, 'reload hook is called after install');
  } finally {
    if (server) await new Promise((resolve) => server.close(resolve));
    if (oldEnv === undefined) delete process.env.DSH_UNIPUS_DISABLE_UPDATE_CHECK; else process.env.DSH_UNIPUS_DISABLE_UPDATE_CHECK = oldEnv;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

for (const { name, fn } of asyncTests) {
  try { await fn(); passed += 1; } catch (error) { failures.push({ name, error: String(error?.message || error) }); }
}

const result = { ok: failures.length === 0, passed, failed: failures.length, failures };
console.log(JSON.stringify(result, null, 2));
if (failures.length) process.exitCode = 1;
