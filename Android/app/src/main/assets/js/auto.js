// 页面内辅助函数：可信点击、按文本点按钮、正文读取。
// 与 player.js 分工：player.js 负责题目/媒体的结构化读取，本文件只做“点击与文本”这类动作。
(() => {
  if (globalThis.__UC__ && globalThis.__UC__.version === 1) return true;

  const visible = (el) => {
    if (!el || !el.isConnected) return false;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1 && r.bottom > 0 && r.top < innerHeight;
  };

  function clickPoint(x, y) {
    const el = document.elementFromPoint(x, y);
    if (!el) return { ok: false, error: 'no element at point' };
    const target = el.closest('button, [role="button"], a, li, label, .option, .item') || el;
    const init = {
      bubbles: true, cancelable: true, composed: true,
      clientX: x, clientY: y, button: 0, pointerType: 'mouse', isPrimary: true,
    };
    for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
      try {
        const Ctor = type.startsWith('pointer') ? PointerEvent : MouseEvent;
        target.dispatchEvent(new Ctor(type, Object.assign({}, init, { buttons: type.endsWith('down') ? 1 : 0 })));
      } catch (e) { /* 某些内核缺 PointerEvent 时忽略 */ }
    }
    return { ok: true, tag: target.tagName, text: String(target.innerText || '').slice(0, 40) };
  }

  /** 按文本正则定位一个可见按钮/可点元素的中心坐标（不触发点击，供原生可信触摸使用）。 */
  function textTarget(pattern, opts) {
    const re = pattern instanceof RegExp ? pattern : new RegExp(String(pattern), 'i');
    const limit = opts && opts.limit ? opts.limit : 400;
    const nodes = document.querySelectorAll('button, [role="button"], a, span, div, li');
    let scanned = 0;
    for (const el of nodes) {
      if (scanned++ > limit) break;
      const text = String(el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
      if (!text || text.length > 24) continue;
      // 平台不少按钮文案带空格（如「提 交」「确 定」），去掉空白后再匹配一次
      if (!re.test(text) && !re.test(text.replace(/\s+/g, ''))) continue;
      if (!visible(el)) continue;
      const r = el.getBoundingClientRect();
      return { ok: true, x: r.left + r.width / 2, y: r.top + r.height / 2, text: text.slice(0, 40) };
    }
    return { ok: false, error: 'text not found: ' + String(pattern) };
  }

  /** 按文本正则点击一个可见按钮/可点元素；返回是否点中。 */
  function clickText(pattern, opts) {
    const t = textTarget(pattern, opts);
    if (!t.ok) return t;
    return clickPoint(t.x, t.y);
  }

  function bodyText() {
    return document.body ? String(document.body.innerText || '') : '';
  }

  globalThis.__UC__ = { version: 2, clickPoint, clickText, textTarget, bodyText, visible };
  return true;
})()
