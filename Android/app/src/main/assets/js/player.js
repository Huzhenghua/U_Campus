// Page-side helpers for the ucontent player: rendered exercise snapshot, option targets,
// inline blank filling, notice dismissal, and media control.
// Adapted from 66Union/ucampus-auto (MIT License); see ../../THIRD_PARTY_NOTICES.md.
(() => {
  if (globalThis.__DSH_UNIPUS__ && globalThis.__DSH_UNIPUS__.version === 15) return true;
  const clean = (s) => String(s == null ? '' : s).replace(/\u00a0/g, ' ').replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').replace(/\n{2,}/g, '\n').trim();
  const oneLine = (s) => clean(s).replace(/\n+/g, ' ').replace(/\s{2,}/g, ' ').trim();
  const isVis = (el) => {
    if (!el || !el.isConnected) return false;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0.5 && r.height > 0.5;
  };
  const noSidebar = (el) => el && !el.closest('.pc-slier-menu-container, .pc-slider-content, .ant-modal-root, .mark-edit, .mark-edit-in, script, style, noscript');
  const mainText = () => {
    const root = document.querySelector('#root') || document.body;
    const clone = root.cloneNode(true);
    clone.querySelectorAll('.pc-slier-menu-container, .pc-slider-content, .pc-header-container, .ant-modal-root, .mark-edit, .mark-edit-in, #mark-info-in, #show-mark-in, .mark-info-in, .show-mark-in, .question-number, .option-wrapper, .placeholder, textarea, script, style, noscript, iframe').forEach((n) => n.remove());
    return clean(clone.innerText || clone.textContent || '');
  };
  const titleOf = () => oneLine((document.querySelector('.pc-break-crumb') || {}).innerText || document.title || '');
  const materialText = () => clean([...document.querySelectorAll('.layout-material-container, .question-common-abs-material, .question-common-abs-material-wrapper')].filter(isVis).map((e) => e.innerText || '').join('\n'));

  function getChoiceGroups() {
    const wraps = [...document.querySelectorAll('.option-wrap')].filter((w) => isVis(w) && noSidebar(w) && w.querySelector('.option'));
    const out = [];
    for (const w of wraps) {
      const opts = [...w.querySelectorAll('.option')].filter(isVis);
      if (!opts.length) continue;
      const reply = w.closest('.question-common-abs-reply, .question-common-abs-choice, .fe-question, .question-item') || w.parentElement;
      const titleEl = reply && reply.querySelector('.ques-title, .question-title, .title');
      let prompt = oneLine(titleEl ? titleEl.innerText : (reply ? reply.innerText : ''));
      const options = opts.map((o, i) => ({
        key: oneLine((o.querySelector('.caption') || {}).innerText || o.getAttribute('data-key') || String.fromCharCode(65 + i)).toUpperCase(),
        text: oneLine((o.querySelector('.content') || o).innerText || ''),
        className: String(o.className || ''),
      }));
      for (const o of options) if (prompt.endsWith(o.text)) prompt = prompt.slice(0, -o.text.length).trim();
      const id = 'choice-' + (out.length + 1);
      const anyMulti = !!w.querySelector('input[type=checkbox]') || /multiple|多选|all that apply|choose all|select all|which of the following.*(?:are|were)|select (?:two|three|four)/i.test(prompt + ' ' + (document.querySelector('.layout-direction-container')?.innerText || ''));
      out.push({ id, kind: 'choice', multiHint: anyMulti, prompt, options });
    }
    return out;
  }

  function parseSequenceDef(el, idx) {
    const spans = [...el.querySelectorAll(':scope > span')];
    const first = oneLine(spans[0] ? (spans[0].innerText || spans[0].textContent || '') : '');
    const m = first.match(/^([A-Za-z])\.?$/);
    if (m && spans.length > 1) {
      return {
        key: m[1].toUpperCase(),
        text: oneLine(spans.slice(1).map((s) => s.innerText || s.textContent || '').join(' ')),
      };
    }
    const raw = oneLine(el.innerText || el.textContent || '');
    const mm = raw.match(/^([A-Za-z])\.\s*(.*)$/);
    if (mm) return { key: mm[1].toUpperCase(), text: mm[2] };
    return { key: String.fromCharCode(65 + idx), text: raw };
  }

  function getSequence() {
    const wrapper = document.querySelector('#sortableListWrapper');
    if (!wrapper || !isVis(wrapper)) return null;
    const words = [...wrapper.querySelectorAll('.sortable-list-question-no')].map((el, idx) => {
      const raw = oneLine(el.innerText || el.textContent || '');
      const m = raw.match(/^(\d+)\.\s*(.*)$/);
      return { id: 'seq-' + (idx + 1), number: m ? Number(m[1]) : idx + 1, text: m ? m[2] : raw };
    });
    const definitions = [...wrapper.querySelectorAll('.sequence-reply-view-item-text')].map((el, idx) => ({
      ...parseSequenceDef(el, idx),
      index: idx,
    }));
    if (!words.length || !definitions.length) return null;
    return { words, definitions, order: definitions.map((d) => d.key) };
  }

  function sequenceState() {
    const seq = getSequence();
    return seq ? { words: seq.words, definitions: seq.definitions, order: seq.order } : null;
  }

  function sequenceDragTargets(fromKey, toKey) {
    const wrapper = document.querySelector('#sortableListWrapper');
    if (!wrapper) return { error: 'sequence wrapper not found' };
    const items = [...wrapper.querySelectorAll('.sequence-reply-view-item-text')].map((el, idx) => ({
      el,
      key: parseSequenceDef(el, idx).key,
    }));
    const from = items.find((item) => item.key === String(fromKey).toUpperCase());
    const to = items.find((item) => item.key === String(toKey).toUpperCase());
    if (!from || !to) return { error: 'sequence item not found', fromKey, toKey };
    scrollToEl(wrapper);
    return { from: elInfo(from.el), to: elInfo(to.el) };
  }

  // react-sortable-hoc 的列表把排序状态放在 React 的 options 数组里，可信鼠标拖拽不会生效；
  // 有效入口是组件 props 上的 onSortEnd({oldIndex,newIndex})。沿 React fiber 链找到它。
  function sequenceSortMove(oldIndex, newIndex) {
    const wrapper = document.querySelector('#sortableListWrapper');
    if (!wrapper) return { ok: false, error: 'sequence wrapper not found' };
    const items = [...wrapper.querySelectorAll('.sequence-reply-view-item-text')];
    const el = items[Number(oldIndex)] || items[0];
    if (!el) return { ok: false, error: 'sequence option not found' };
    let fiber = null;
    for (const k of Object.keys(el)) {
      if (k.startsWith('__reactFiber$') || k.startsWith('__reactInternalInstance$')) { fiber = el[k]; break; }
    }
    for (let i = 0; i < 60 && fiber; i++) {
      const props = fiber.memoizedProps;
      if (props && typeof props.onSortEnd === 'function') {
        try {
          props.onSortEnd({ oldIndex: Number(oldIndex), newIndex: Number(newIndex), collection: 0, isKeySorting: false });
          return { ok: true, hack: 'fiber' };
        } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
      }
      fiber = fiber.return;
    }
    return { ok: false, error: 'onSortEnd not found' };
  }

  function getEditables() {
    const sel = 'textarea.question-inputbox-input, input.question-inputbox-input, .fe-scoop input, .comp-abs-input input, .question-inputbox input, .question-common-abs-reply textarea, .question-common-abs-reply input[type=text], .question-common-abs-reply input:not([type])';
    const nodes = [...document.querySelectorAll(sel)].filter((el) => isVis(el) && noSidebar(el) && !el.disabled && !el.readOnly);
    const uniq = [...new Set(nodes)];
    const out = [];
    for (const el of uniq) {
      const tag = el.tagName.toLowerCase();
      const idx = out.length + 1;
      const scoop = el.closest('.fe-scoop');
      const holder = scoop ? (scoop.closest('p, li, tr, .item, .question-common-abs-reply') || scoop.parentElement) : (el.closest('.question-common-abs-reply, .question-inputbox, .fe-question, .question-item') || el.parentElement);
      let prompt = '';
      const header = tag === 'textarea' ? el.closest('.question-inputbox')?.querySelector('.question-inputbox-header') : null;
      if (header && oneLine(header.textContent || '')) {
        prompt = oneLine(header.textContent || '');
        if (prompt.length > 900) prompt = prompt.slice(0, 900);
      } else if (holder) {
        const clone = holder.cloneNode(true);
        clone.querySelectorAll('script, style, .question-number, .placeholder, .ant-select, .option-wrap, .option-wrapper').forEach((n) => n.remove());
        const holderBlanks = [...holder.querySelectorAll('input, textarea, [contenteditable=true]')];
        const targetIndex = holderBlanks.indexOf(el);
        const blankNodes = [...clone.querySelectorAll('input, textarea, [contenteditable=true]')];
        blankNodes.forEach((n, i) => {
          const marker = i === targetIndex ? ' [blank#' + idx + '] ' : ' [blank] ';
          n.replaceWith(document.createTextNode(marker));
        });
        prompt = oneLine(clone.textContent || '');
        if (prompt.length > 900) prompt = prompt.slice(0, 900);
      }
      let maxLength = el.maxLength > 0 ? el.maxLength : null;
      if (!maxLength) {
        const counter = el.closest('[data-count]');
        const match = counter ? String(counter.getAttribute('data-count') || '').match(/\/\s*(\d+)\s*$/) : null;
        if (match) maxLength = Number(match[1]) || null;
      }
      out.push({
        id: 'blank-' + idx,
        kind: 'text',
        tag,
        number: idx,
        prompt,
        placeholder: el.getAttribute('placeholder') || '',
        value: String(el.value || ''),
        maxLength,
      });
    }
    return out;
  }

  function getWordBank() {
    const opts = [...document.querySelectorAll('.question-material-banked-cloze-reply .option-wrapper .option')].map((n) => oneLine(n.textContent || '')).filter(Boolean);
    const fallback = [...document.querySelectorAll('.question-material-banked-cloze-reply .option-wrapper .option-placeholder')].map((n) => oneLine(n.textContent || '')).filter(Boolean);
    return [...new Set(opts.length ? opts : fallback)];
  }

  function dropdownWrappers() {
    return [...document.querySelectorAll('.scoop-select-wrapper')].filter((w) => isVis(w) && noSidebar(w) && w.querySelector('.ant-dropdown-trigger'));
  }
  function dropdownOptions(w) {
    let texts = [...w.querySelectorAll('i p')].map((p) => oneLine(p.textContent || '')).filter(Boolean);
    if (!texts.length) {
      const menu = w.querySelector('.scoop-select-dropdown');
      if (menu) texts = [...menu.querySelectorAll('li')].map((li) => oneLine(li.textContent || '')).filter(Boolean);
    }
    return [...new Set(texts)];
  }
  function dropdownPrompt(w) {
    const scoop = w.closest('.fe-scoop') || w;
    const holder = scoop.closest('p, li, tr, .item, .question-common-abs-reply') || scoop.parentElement;
    if (!holder) return '';
    const clone = holder.cloneNode(true);
    clone.querySelectorAll('.scoop-select-wrapper').forEach((n) => n.replaceWith(document.createTextNode(' [select] ')));
    clone.querySelectorAll('.question-number, .placeholder, script, style').forEach((n) => n.remove());
    let prompt = oneLine(clone.textContent || '');
    if (prompt.length > 900) prompt = prompt.slice(0, 900);
    return prompt;
  }
  function getDropdownGroups(startIndex = 0) {
    const wraps = dropdownWrappers();
    const out = [];
    for (let i = 0; i < wraps.length; i++) {
      const w = wraps[i];
      const options = dropdownOptions(w);
      if (!options.length) continue;
      const trigger = w.querySelector('.ant-dropdown-trigger');
      const textEl = trigger && trigger.querySelector('.user-answer-text');
      const current = oneLine(textEl ? (textEl.innerText || textEl.textContent || '') : '');
      const placeholder = !current || /^(点击选择|请选择|选择)$/.test(current);
      const selected = /selected/i.test(String(trigger?.className || '')) || !placeholder;
      out.push({
        id: 'choice-' + (startIndex + out.length + 1),
        kind: 'dropdown',
        multiHint: false,
        prompt: dropdownPrompt(w),
        options: options.map((text, idx) => ({ key: String.fromCharCode(65 + idx), text, className: '' })),
        current: selected ? current : '',
        selected,
        wrapperIndex: i,
      });
    }
    return out;
  }
  function dropdownTriggerTarget(wrapperIndex) {
    const w = dropdownWrappers()[Number(wrapperIndex)];
    if (!w) return { error: 'dropdown not found' };
    const trigger = w.querySelector('.ant-dropdown-trigger');
    if (!trigger) return { error: 'dropdown trigger not found' };
    scrollToEl(trigger);
    const info = elInfo(trigger);
    return { ...info, className: String(trigger.className || '') };
  }
  function dropdownOptionTarget(wrapperIndex, key) {
    const w = dropdownWrappers()[Number(wrapperIndex)];
    if (!w) return { error: 'dropdown not found' };
    const keyStr = String(key == null ? '' : key).trim();
    const options = dropdownOptions(w);
    let desiredText = keyStr;
    let optIndex = -1;
    if (/^[A-Za-z]$/.test(keyStr)) {
      optIndex = keyStr.toUpperCase().charCodeAt(0) - 65;
      if (options[optIndex]) desiredText = options[optIndex];
    } else {
      optIndex = options.findIndex((t) => t.toLowerCase() === keyStr.toLowerCase());
      if (optIndex < 0) optIndex = options.findIndex((t) => t.toLowerCase().includes(keyStr.toLowerCase()));
      if (optIndex >= 0) desiredText = options[optIndex];
    }
    const dds = [...document.querySelectorAll('.scoop-select-dropdown')].filter(isVis);
    if (!dds.length) return { error: 'dropdown menu not open' };
    const itemList = (dd) => [...dd.querySelectorAll('li.select-option, li.ant-dropdown-menu-item, li')].filter(isVis);
    const dd = [...dds].reverse().find((d) => itemList(d).some((li) => oneLine(li.textContent || '').toLowerCase() === desiredText.toLowerCase())) || dds[dds.length - 1];
    const items = itemList(dd);
    const el = items.find((li) => oneLine(li.textContent || '').toLowerCase() === desiredText.toLowerCase())
      || (optIndex >= 0 ? items[optIndex] : null)
      || items.find((li) => oneLine(li.textContent || '').toLowerCase().includes(desiredText.toLowerCase()));
    if (!el) return { error: 'dropdown option not found: ' + desiredText, items: items.map((li) => oneLine(li.textContent || '')) };
    // 长下拉（如段落匹配 12 个选项）的菜单内部可滚动，靠后的选项被裁剪在菜单可视区之外。
    // 先把目标选项滚进菜单可视区再量坐标，否则会点到菜单外的位置或视口外的坐标。
    try { el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' }); }
    catch { try { el.scrollIntoView(); } catch {} }
    return { ...elInfo(el), text: desiredText, key: keyStr.toUpperCase() };
  }
  function dropdownState(wrapperIndex) {
    const w = dropdownWrappers()[Number(wrapperIndex)];
    if (!w) return null;
    const trigger = w.querySelector('.ant-dropdown-trigger');
    if (!trigger) return null;
    const textEl = trigger.querySelector('.user-answer-text');
    const text = oneLine(textEl ? (textEl.innerText || textEl.textContent || '') : '');
    const placeholder = !text || /^(点击选择|请选择|选择)$/.test(text);
    const selected = /selected/i.test(String(trigger.className || '')) || !placeholder;
    return { text, selected, className: String(trigger.className || '') };
  }

  function mediaList() {
    return [...document.querySelectorAll('video, audio')].map((el, i) => ({
      index: i, tag: el.tagName.toLowerCase(), visible: isVis(el),
      src: String(el.currentSrc || el.src || '').slice(0, 500),
      duration: Number.isFinite(el.duration) ? Math.round(el.duration * 100) / 100 : 0,
      currentTime: Math.round((el.currentTime || 0) * 100) / 100,
      paused: !!el.paused, ended: !!el.ended, rate: el.playbackRate || 1, readyState: el.readyState, hasError: !!el.error,
    }));
  }

  function primaryMediaIndex() {
    const els = [...document.querySelectorAll('video, audio')];
    const vids = els.map((el, i) => ({ el, i })).filter((x) => x.el.tagName === 'VIDEO' && isVis(x.el) && Number.isFinite(x.el.duration) && x.el.duration > 0.5);
    if (vids.length) return vids.sort((a, b) => b.el.duration - a.el.duration)[0].i;
    const auds = els.map((el, i) => ({ el, i })).filter((x) => x.el.tagName === 'AUDIO' && Number.isFinite(x.el.duration) && x.el.duration > 5);
    if (!auds.length) return -1;
    return auds.sort((a, b) => b.el.duration - a.el.duration)[0].i;
  }

  function pageResult() {
    const scoreEl = document.querySelector('.course-page-tip-score');
    const timeEl = document.querySelector('.course-page-tip-time');
    const footer = document.querySelector('#pc-foot, .course-page-tip, .question-common-course-page');
    const scoreText = oneLine(scoreEl ? (scoreEl.innerText || scoreEl.textContent || '') : '');
    const timeText = oneLine(timeEl ? (timeEl.innerText || timeEl.textContent || '') : '');
    const fallback = oneLine(footer ? (footer.innerText || footer.textContent || '') : '');
    const source = scoreText || fallback;
    const scoreMatch = source.match(/(?:提交平均分|平均分|得分|分数|成绩|score|average\s*score)\s*[:：]?\s*(\d+(?:\.\d+)?)/i);
    const timeSource = timeText || fallback;
    const timeMatch = timeSource.match(/(?:提交时间|submitted(?:\s*at)?)\s*[:：]?\s*([0-9][0-9:/\-.\s]{3,24})/i);
    return {
      score: scoreMatch ? Number(scoreMatch[1]) : null,
      scoreText: scoreText || (scoreMatch ? scoreMatch[0] : ''),
      submittedAtText: timeMatch ? oneLine(timeMatch[1]) : (timeText ? oneLine(timeText.replace(/^(?:提交时间|submitted(?:\s*at)?)\s*[:：]?\s*/i, '')) : ''),
    };
  }

  function snapshot() {
    const regularChoices = getChoiceGroups();
    const choices = [...regularChoices, ...getDropdownGroups(regularChoices.length)];
    const blanks = getEditables();
    const media = mediaList();
    const headings = [...document.querySelectorAll('.pc-header-tab-default, .pc-header-tab-activity')].filter(isVis).map((e) => oneLine(e.innerText));
    const tabs = [...document.querySelectorAll('.pc-header-tab-default, .pc-header-tab-activity')].map((e) => ({ text: oneLine(e.innerText), active: String(e.className || '').includes('activity') }));
    const dialogs = [...document.querySelectorAll('[role=dialog]')].filter(isVis).map((e) => oneLine(e.innerText).slice(0, 300));
    const editableTextareas = [...document.querySelectorAll('textarea, [contenteditable=true]')].filter((e) => isVis(e) && noSidebar(e) && !e.closest('.mark-edit-in')).length;
    const notice = noticeButton() ? 1 : 0;
    const idle = idlePrompt();
    const footer = [...document.querySelectorAll('.question-common-course-page a, .question-common-course-page button, footer a, footer button')].filter(isVis).map((e) => oneLine(e.innerText || e.textContent || '')).filter(Boolean);
    const root = document.querySelector('#root') || document.body;
    const pageText = oneLine(root.innerText || root.textContent || '');
    const initializing = /程序正在初始化|请耐心等待/.test(pageText);
    const qrVisible = [...document.querySelectorAll('canvas, img, svg')].some((el) => {
      if (!isVis(el)) return false;
      const meta = String(el.className || '') + ' ' + String(el.id || '') + ' ' + String(el.getAttribute('alt') || '') + ' ' + String(el.getAttribute('src') || '');
      return /qr|二维码|qrcode/i.test(meta);
    });
    const mobilePattern = /(手机端|移动端|手机作答|手机完成|手机扫码|手机答题|扫码作答|扫码完成|扫码提交|扫码答题|二维码|请[使在用].{0,12}手机|仅支持.{0,10}(?:手机|移动)|U校园\s*APP|U校园\s*App|手机\s*U校园|手机\s*APP|移动端作答|移动端完成|scan\s+(?:the\s+)?QR|QR\s*code|on\s+(?:your\s+)?(?:mobile|phone))/i;
    const mobileSource = pageText + '\n' + dialogs.join('\n');
    const mobileMatch = mobileSource.match(mobilePattern);
    const mobileHints = [];
    if (mobileMatch) {
      const from = Math.max(0, mobileMatch.index - 20);
      mobileHints.push(oneLine(mobileSource.slice(from, mobileMatch.index + mobileMatch[0].length + 40)).slice(0, 100));
    }
    if (qrVisible) mobileHints.push('QR');
    const mobileOnly = Boolean(mobileMatch) || (qrVisible && /扫码|手机|移动|APP|scan|QR/i.test(mobileSource));
    const isPlayer = /ucontent\.unipus\.cn/.test(location.hostname);
    const directionEl = document.querySelector('.layout-direction-container .abs-direction, .layout-direction-container, .abs-direction');
    const directions = oneLine(directionEl ? (directionEl.innerText || directionEl.textContent || '') : '').slice(0, 1000);
    return {
      at: new Date().toISOString(), url: location.href, hash: location.hash, isPlayer, title: titleOf(), headings, tabs,
      mainText: mainText(), materialText: materialText(), directions, wordBank: getWordBank(), choices, blanks, sequence: getSequence(), media, primaryMediaIndex: primaryMediaIndex(),
      richText: Boolean(document.querySelector('.question-rich-text-read')),
      vocabulary: Boolean(document.querySelector('.question-vocabulary')),
      textareas: editableTextareas, footerButtons: footer, dialogs, noticeVisible: notice > 0, initializing,
      idlePrompt: Boolean(idle.found), idlePromptText: idle.text || '',
      result: pageResult(),
      mobileOnly, mobileHints, qrVisible,
      state: { ready: !!document.querySelector('#root'), hidden: !!document.hidden },
    };
  }

  function elInfo(el) {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, width: r.width, height: r.height, inView: r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth };
  }
  function scrollToEl(el) {
    try { el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }); } catch { el.scrollIntoView(); }
  }
  function noticeButton() {
    return [...document.querySelectorAll('button, [role=button], .ant-modal-confirm-btns button, .ant-modal-confirm-btns a')]
      .find((x) => isVis(x) && /^(我知道了|知道了|我明白了|明白|Got it|I see)$/i.test(oneLine(x.innerText || x.textContent || ''))) || null;
  }
  function noticeTarget() {
    const b = noticeButton();
    return b ? elInfo(b) : null;
  }
  function idlePrompt() {
    const re = /(长时间未操作|长时间无操作|长时间未学习|长时间未进行|长时间没有操作|检测到.{0,8}(?:未操作|无操作|没有操作)|您?已?长时间|.{0,6}没有操作|是否继续(?:学习|观看|阅读|答题)?|还要继续|仍在学习|还在吗|继续学习吗|继续观看吗|自动暂停|自动退出|即将退出|inactivity|inactive|still there|still learning|continue (?:learning|studying|watching|reading))/i;
    const containers = '[role=dialog], .ant-modal, .ant-modal-wrap, .ant-modal-confirm, .ant-message, .ant-notification, .el-dialog, [class*=modal], [class*=dialog], [class*=popup], [class*=mask], [class*=overlay], [class*=confirm]';
    const buttonRe = /^(继续学习|继续观看|继续阅读|继续答题|继续播放|继续|仍要继续|我知道了|知道了|确定|确认|好的|Continue|Resume|OK|Got it|Yes)$/i;
    const visible = [...document.querySelectorAll(containers)].filter(isVis);
    let holder = null;
    let text = '';
    for (const el of visible) {
      const t = oneLine(el.innerText || el.textContent || '');
      if (t && re.test(t)) { holder = el; text = t.slice(0, 300); break; }
    }
    if (!holder) {
      const buttons = [...document.querySelectorAll('button, a, [role=button], .ant-btn, .ant-modal-confirm-btns button, .ant-modal-confirm-btns a')].filter(isVis);
      for (const b of buttons) {
        const label = oneLine(b.innerText || b.textContent || '');
        if (!buttonRe.test(label)) continue;
        const box = b.closest(containers) || b.parentElement?.parentElement;
        const t = oneLine(box ? (box.innerText || box.textContent || '') : '');
        if (t && re.test(t)) { holder = box || b; text = t.slice(0, 300); break; }
      }
    }
    if (!holder) return { found: false, text: '', target: null, buttonText: '' };
    const buttons = [...holder.querySelectorAll('button, a, [role=button], .ant-btn, .ant-modal-confirm-btns button, .ant-modal-confirm-btns a')].filter(isVis);
    const labelOf = (b) => oneLine(b.innerText || b.textContent || '');
    const target = buttons.find((b) => /^(继续学习|继续观看|继续阅读|继续答题|继续播放|继续|仍要继续|Continue|Resume)$/i.test(labelOf(b)))
      || buttons.find((b) => /^(我知道了|知道了|确定|确认|好的|OK|Got it|Yes)$/i.test(labelOf(b)))
      || buttons.find((b) => !/^(取消|关闭|退出|结束|Cancel|Close|Exit)$/i.test(labelOf(b)));
    if (!target) return { found: true, text, target: null, buttonText: '' };
    scrollToEl(target);
    return { found: true, text, target: elInfo(target), buttonText: labelOf(target) };
  }
  function genericTarget(textRe) {
    const re = textRe instanceof RegExp ? textRe : new RegExp(textRe);
    const els = [...document.querySelectorAll('button, a, [role=button], .ant-modal-confirm-btns button, .ant-modal-confirm-btns a, .ant-btn')].filter((e) => isVis(e) && !e.closest('.pc-slier-menu-container'));
    // 按钮文案可能带空格（「提 交」「确 定」），去空白后再匹配一次
    const el = els.find((e) => {
      const t = oneLine(e.innerText || e.textContent || '');
      return re.test(t) || re.test(t.replace(/\s+/g, ''));
    });
    if (!el) return null;
    scrollToEl(el);
    return { ...elInfo(el), text: oneLine(el.innerText), tag: el.tagName };
  }
  // 提交按钮识别：PC 播放器底部工具栏（#pc-foot）按钮文本常见「提交 / 提交作业 / 交卷」，
  // 单词与图文任务的题干里也可能出现「提交」字样，因此只在按钮类元素上按整词匹配，
  // 并对文本做去空白处理（部分按钮内含图标会插入换行/空格）。
  const SUBMIT_RE = /^(提交|提交答案|提交作业|提交本页|提交试卷|交卷|交卷并提交|保存并提交|确认提交|Submit|Done)$/i;
  function paintText(el) {
    return oneLine(el.innerText || el.textContent || '').replace(/\s+/g, '');
  }
  function submitElements() {
    const sel = 'button, a, [role=button], .ant-btn, .question-common-course-page a.btn, ' +
      '#pc-foot button, #pc-foot a, #pc-foot div, #pc-foot span, .pc-foot button, .pc-foot a, .pc-foot div, .pc-foot span';
    const out = [];
    for (const el of document.querySelectorAll(sel)) {
      const text = paintText(el);
      if (!text || text.length > 12) continue;
      if (!SUBMIT_RE.test(text)) continue;
      // 只取最内层元素，避免点在外层包裹 div 上（无点击行为）
      if ([...el.children].some((c) => SUBMIT_RE.test(paintText(c)))) continue;
      if (el.closest('.pc-slier-menu-container, .pc-slider-menu, .pc-slider-content')) continue;
      out.push(el);
    }
    return out;
  }
  function submitInfo(el) {
    const r = el.getBoundingClientRect();
    const disabled = Boolean(el.disabled) || el.getAttribute('aria-disabled') === 'true' ||
      /disabled|is-disabled/i.test(String(el.className || ''));
    return {
      text: paintText(el), tag: el.tagName, cls: String(el.className || '').slice(0, 80), disabled,
      x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height,
      inView: r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth,
    };
  }
  function submitProbe() {
    const footer = [...document.querySelectorAll('#pc-foot button, #pc-foot a, #pc-foot [class*=btn], .pc-foot button, .pc-foot a, footer button, footer a, .question-common-course-page button, .question-common-course-page a')]
      .filter(isVis).map((e) => paintText(e)).filter(Boolean).slice(0, 12);
    const cands = submitElements().map(submitInfo);
    return {
      candidates: cands, footerButtons: footer,
      scrollY: Math.round(window.scrollY || 0),
      docHeight: Math.max(document.body ? document.body.scrollHeight : 0, document.documentElement.scrollHeight || 0),
    };
  }
  /** 定位提交按钮：优先视口内可用按钮，否则滚动到该按钮后再取坐标。 */
  function submitTarget() {
    const els = submitElements();
    if (!els.length) return { ok: false, ...submitProbe() };
    const enabled = els.filter((e) => !submitInfo(e).disabled);
    const pool = enabled.length ? enabled : els;
    let el = pool.find((e) => submitInfo(e).inView) || pool[0];
    if (!el) return { ok: false, ...submitProbe() };
    scrollToEl(el);
    const info = submitInfo(el);
    return { ok: true, ...info, candidateCount: els.length };
  }
  /** 页面标识：用于判断填答案过程中页面是否被整体重载。 */
  function pageToken() {
    return String(location.href) + '|' + String((performance && performance.timeOrigin) || 0);
  }
  function optionTarget(choiceId, key) {
    const groups = getChoiceGroups();
    const g = groups.find((x) => x.id === choiceId);
    if (!g) return { error: 'choice group not found: ' + choiceId };
    const optObj = g.options.find((x) => x.key === String(key).toUpperCase());
    if (!optObj) return { error: 'option not found: ' + key + ' in ' + choiceId, keys: g.options.map((x) => x.key) };
    const wraps = [...document.querySelectorAll('.option-wrap')].filter((w) => isVis(w) && noSidebar(w) && w.querySelector('.option'));
    const gIndex = Number(choiceId.split('-')[1]) - 1;
    const w = wraps[gIndex];
    if (!w) return { error: 'option wrap lost' };
    const opts = [...w.querySelectorAll('.option')].filter(isVis);
    const i = g.options.findIndex((x) => x.key === optObj.key);
    const el = opts[i];
    if (!el) return { error: 'option element lost' };
    scrollToEl(el);
    return { ...elInfo(el), beforeClass: String(el.className || ''), key: optObj.key };
  }
  function choiceState(choiceId) {
    const groups = getChoiceGroups();
    const g = groups.find((x) => x.id === choiceId);
    if (!g) return null;
    const wraps = [...document.querySelectorAll('.option-wrap')].filter((w) => isVis(w) && noSidebar(w) && w.querySelector('.option'));
    const idx = Number(choiceId.split('-')[1]) - 1;
    const w = wraps[idx];
    if (!w) return null;
    const opts = [...w.querySelectorAll('.option')].filter(isVis);
    return g.options.map((o, i) => ({ key: o.key, className: String(opts[i]?.className || ''), ariaChecked: opts[i]?.getAttribute('aria-checked'), selectedHint: /selected|checked|active|chosen|isRight|hasChoose/i.test(String(opts[i]?.className || '')) }));
  }
  function editableById(id) {
    const list = 'textarea.question-inputbox-input, input.question-inputbox-input, .fe-scoop input, .comp-abs-input input, .question-inputbox input, .question-common-abs-reply textarea, .question-common-abs-reply input[type=text], .question-common-abs-reply input:not([type])';
    const nodes = [...new Set([...document.querySelectorAll(list)].filter((el) => isVis(el) && noSidebar(el) && !el.disabled && !el.readOnly))];
    const idx = Number(String(id).replace(/^blank-/, '')) - 1;
    return nodes[idx] || null;
  }
  function fillBlank(id, value) {
    const el = editableById(id);
    if (!el) return { ok: false, error: 'editable not found: ' + id };
    const tag = el.tagName.toLowerCase();
    const proto = tag === 'textarea' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const desc = Object.getOwnPropertyDescriptor(proto, 'value');
    el.focus();
    if (desc && desc.set) desc.set.call(el, String(value));
    else el.value = String(value);
    try { el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: String(value) })); } catch { el.dispatchEvent(new Event('input', { bubbles: true })); }
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new Event('blur', { bubbles: true }));
    return { ok: String(el.value) === String(value), value: el.value, tag };
  }

  function leafPath() {
    const h = location.hash || '';
    if (!h.includes('/courseware/')) return '';
    const raw = h.split('/courseware/').pop().split(/[?#]/)[0];
    try { return decodeURIComponent(raw); } catch { return raw; }
  }

  function mediaCmd(action, rate, preferredIndex) {
    const els = [...document.querySelectorAll('video, audio')];
    const idx = Number.isInteger(preferredIndex) && preferredIndex >= 0 ? preferredIndex : primaryMediaIndex();
    const el = els[idx];
    if (!el) return { ok: false, error: 'no media element', count: els.length, leafPath: leafPath() };
    const r = Number(rate);
    if (action === 'play') {
      if (Number.isFinite(r) && r > 0) { try { el.playbackRate = Math.min(3, Math.max(0.5, r)); } catch {} }
      if (el.ended) return { ok: true, ended: true, media: mediaList()[idx] };
      el.volume = 1;
      const tryPlay = (muted) => {
        try {
          el.muted = muted;
          const p = el.play();
          if (p && p.catch) p.catch(() => { if (!muted) tryPlay(true); });
        } catch {
          if (!muted) tryPlay(true);
        }
      };
      tryPlay(false);
    } else if (action === 'pause') {
      try { el.pause(); } catch {}
    } else if (action === 'rate') {
      try { el.playbackRate = Math.min(3, Math.max(0.5, r || 1)); } catch {}
    } else if (action === 'seekNearEnd') {
      const minOffset = 1;
      const maxOffset = Number.isFinite(r) && r > minOffset ? r : 4;
      const duration = Number(el.duration);
      if (!Number.isFinite(duration) || duration <= minOffset + 0.5) {
        return { ok: true, seeked: false, skipped: true, reason: 'too-short-or-unknown', index: idx, media: mediaList()[idx], notice: noticeTarget() };
      }
      const cappedMax = Math.min(maxOffset, Math.max(minOffset, duration - 0.5));
      const offset = minOffset + Math.random() * Math.max(0, cappedMax - minOffset);
      const target = Math.max(0, duration - offset);
      try {
        const ranges = el.seekable;
        if (ranges && ranges.length) {
          let allowed = false;
          for (let i = 0; i < ranges.length; i++) {
            if (ranges.start(i) <= target && target <= ranges.end(i)) { allowed = true; break; }
          }
          if (!allowed) return { ok: false, seeked: false, reason: 'not-seekable', target, index: idx, media: mediaList()[idx], notice: noticeTarget() };
        }
      } catch {}
      try {
        el.currentTime = target;
      } catch (error) {
        return { ok: false, seeked: false, reason: 'seek-error: ' + (error?.message || error), target, index: idx, media: mediaList()[idx], notice: noticeTarget() };
      }
      return { ok: true, seeked: true, target, index: idx, media: mediaList()[idx], notice: noticeTarget() };
    }
    return { ok: true, index: idx, media: mediaList()[idx], notice: noticeTarget(), leafPath: leafPath() };
  }
  function pauseAll() {
    for (const el of document.querySelectorAll('video, audio')) { try { el.pause(); } catch {} }
    return { ok: true };
  }

  globalThis.__DSH_UNIPUS__ = { version: 16, snapshot, pageResult, getChoiceGroups, getEditables, getWordBank, getDropdownGroups, optionTarget, choiceState, dropdownTriggerTarget, dropdownOptionTarget, dropdownState, fillBlank, sequenceState, sequenceDragTargets, sequenceSortMove, noticeTarget, idlePrompt, genericTarget, submitTarget, submitProbe, pageToken, mediaCmd, pauseAll, mediaList, primaryMediaIndex, leafPath };
  return true;
})()
