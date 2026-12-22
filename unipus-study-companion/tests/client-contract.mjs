#!/usr/bin/env node
// Offline contract test for the plain-JS Client bundle (no browser needed).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const here = new URL('.', import.meta.url);
const source = fs.readFileSync(fileURLToPath(new URL('../client.js', here)), 'utf8');
let loaded = null;
const windowStub = { __ModuleLoader__: { load(definition) { loaded = definition; } } };
vm.runInNewContext(source, { window: windowStub, console, setTimeout, clearTimeout }, { filename: 'client.js' });
assert.ok(loaded, 'Client bundle must call window.__ModuleLoader__.load');
assert.equal(loaded.id, '@local/unipus-study-companion');

const fakeReact = {
  Fragment: Symbol('Fragment'),
  createElement() { return null; },
  useState(value) { return [value, () => {}]; },
  useEffect() {},
  useRef(value) { return { current: value }; },
};
const plugin = loaded.factory((name) => { assert.equal(name, 'react'); return fakeReact; });
assert.deepEqual([...plugin.inject].sort(), ['locale', 'slots']);
assert.equal(typeof plugin.apply, 'function');

const dictionaries = {};
const slotRegistrations = [];
const injectedSlots = [];
let effects = 0;
const ctx = {
  effect(callback) { effects += 1; callback(); },
  locale: {
    register(namespace, dicts) {
      assert.equal(namespace, 'unipusCompanion');
      dictionaries[namespace] = dicts;
      return () => {};
    },
    bind() { return (key) => key; },
    subscribe() { return () => {}; },
  },
  slots: {
    inject(slotName, callback) { injectedSlots.push(slotName); callback(); },
    register(options, component) { slotRegistrations.push({ options, component }); return () => {}; },
  },
};
plugin.apply(ctx);
assert.equal(effects, 1, 'the locale registration must be owned by ctx.effect');
assert.deepEqual(injectedSlots, ['conversation.composer.dock']);
assert.equal(slotRegistrations.length, 1);
assert.equal(slotRegistrations[0].options.name, 'conversation.composer.dock');
assert.equal(slotRegistrations[0].options.id, 'unipus-study-companion');
assert.equal(slotRegistrations[0].options.order, 30);
assert.equal(typeof slotRegistrations[0].component, 'function');

const zh = dictionaries.unipusCompanion.zh;
const en = dictionaries.unipusCompanion.en;
const zhKeys = Object.keys(zh).sort();
const enKeys = Object.keys(en).sort();
assert.deepEqual(enKeys, zhKeys, 'Chinese/English UI dictionaries must have matching keys');
for (const key of zhKeys) {
  assert.equal(typeof zh[key], 'string'); assert.equal(typeof en[key], 'string');
  assert.ok(zh[key].length > 0 && en[key].length > 0, 'empty dictionary value: ' + key);
}
for (const key of ['title', 'boundaryNote', 'allDoneTitle', 'pendingTitle', 'mediaVideo', 'log.courseSelected', 'error.E_TASK_DONE', 'autoTitle', 'autoStart', 'quizTitle', 'quizSubmit', 'log.autoStarted', 'error.E_AUTO_BUSY', 'autoPhaseDshWaiting', 'autoDshReady', 'autoDshMissing', 'quizDshWaitingHint', 'log.autoDshAsked', 'error.E_QUIZ_BUSY', 'error.E_QUIZ_SESSION', 'autoPhaseFinished', 'log.autoTaskError', 'log.autoRoundFinished', 'error.E_DSH_TIMEOUT', 'error.E_MEDIA_TIMEOUT', 'error.E_MEDIA_STALLED', 'autoResultMobile', 'log.autoMobileSkipped', 'log.autoMediaResumed', 'error.E_MOBILE_ONLY', 'quizDropdownHint', 'scoreTag', 'hoursTitle', 'hoursStart', 'hoursStop', 'hoursShutdownLabel', 'error.E_HOURS_BUSY', 'log.autoVocabulary', 'error.E_VOCAB_STALLED']) {
  assert.ok(key in zh && key in en, 'required UI copy missing: ' + key);
}

const manifest = JSON.parse(fs.readFileSync(fileURLToPath(new URL('../package.json', here)), 'utf8'));
assert.equal(manifest.name, loaded.id);
assert.equal(manifest.dsh.client.platform, 'web');

console.log(JSON.stringify({ ok: true, dictionaryKeys: zhKeys.length, slot: slotRegistrations[0].options, inject: injectedSlots[0] }, null, 2));
