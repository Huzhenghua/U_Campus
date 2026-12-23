// 移动端学习页适配：U校园 PC 页面按宽屏左右分栏渲染，手机窄屏下侧栏会把主内容挤到几乎不可见。
// - ucontent.unipus.cn（pc.html）：左侧 section.pc-main-container 是题目，右侧 aside.pc-slider-menu 是目录（300px）
// - uai.unipus.cn（app/*）：左侧 aside 是导航，右侧 section 是内容，且 header 带负 margin
// 本脚本把侧栏改为可折叠抽屉、主内容恢复全宽，只改布局与视口，不改动题目 DOM，
// 保持 player.js / auto.js 的选择器与点击语义不变。
(() => {
  if (globalThis.__UC_MOBILE_ADAPT__) {
    globalThis.__UC_MOBILE_ADAPT__.apply();
    return true;
  }

  const MENU_SEL = '.pc-slider-menu, .pc-slier-menu-container, .pc-slider-menu-container';
  const MAIN_SEL = '.pc-main-container';
  const HEADER_SEL = '.pc-header-container';
  const STYLE_ID = 'uc-mobile-adapt-style';
  const TOGGLE_ID = 'uc-menu-toggle';
  const MASK_ID = 'uc-menu-mask';
  let observer = null;
  let debounceTimer = null;

  const innerWidth = () => window.innerWidth || document.documentElement.clientWidth || 9999;
  const isUai = () => /uai\.unipus\.cn/i.test(location.hostname);
  const isUnipus = () => /ucontent\.unipus\.cn|uai\.unipus\.cn/i.test(location.hostname);
  const shouldApply = () => isUnipus() && innerWidth() <= 900;

  function ensureViewport() {
    let meta = document.querySelector('meta[name="viewport"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'viewport');
      (document.head || document.documentElement).appendChild(meta);
    }
    meta.setAttribute('content', 'width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=5, user-scalable=yes');
  }

  function ensureStyle() {
    let style = document.getElementById(STYLE_ID);
    if (!style) {
      style = document.createElement('style');
      style.id = STYLE_ID;
      (document.head || document.documentElement).appendChild(style);
    }
    style.textContent = [
      'html.uc-mobile-adapt, html.uc-mobile-adapt body, html.uc-mobile-adapt #root {',
      '  width: 100% !important; max-width: 100% !important; min-width: 0 !important;',
      '  margin: 0 !important; padding: 0 !important; box-sizing: border-box !important;',
      '}',
      'html.uc-mobile-adapt *, html.uc-mobile-adapt *::before, html.uc-mobile-adapt *::after { box-sizing: border-box; }',

      // ---- ucontent 学习页 ----
      // 保持 flex 让题目区被纵向拉伸（display:block 会导致内容高度塌缩为 0）；
      // 目录设为 fixed 脱离文档流后，题目区自动占满整行宽度与高度
      'html.uc-mobile-adapt .pc-layout-container { display: flex !important; flex-direction: row !important; align-items: stretch !important; width: 100% !important; }',
      'html.uc-mobile-adapt ' + MAIN_SEL + ' {',
      '  display: flex !important; flex-direction: column !important;',
      '  width: 100% !important; max-width: 100% !important; min-width: 0 !important;',
      '  flex: 1 1 auto !important; align-self: stretch !important; margin: 0 !important; padding: 0 !important;',
      '}',
      'html.uc-mobile-adapt ' + HEADER_SEL + ' {',
      '  width: 100% !important; max-width: 100% !important; min-width: 0 !important;',
      '  height: auto !important; min-height: 0 !important; overflow: visible !important;',
      '}',
      'html.uc-mobile-adapt .pc-break-crumb-container,',
      'html.uc-mobile-adapt .pc-header-tabs-container,',
      'html.uc-mobile-adapt .pc-header-tasks-container {',
      '  width: 100% !important; max-width: 100% !important; overflow-x: auto !important;',
      '}',
      'html.uc-mobile-adapt #main-content, html.uc-mobile-adapt #pc-foot {',
      '  width: 100% !important; max-width: 100% !important; min-width: 0 !important;',
      '}',
      'html.uc-mobile-adapt #main-content { flex: 1 1 auto !important; padding: 8px 10px 60px !important; }',
      'html.uc-mobile-adapt .question-wrap { width: 100% !important; max-width: 100% !important; min-width: 0 !important; }',
      // 右侧目录侧栏 → 可折叠抽屉（从右侧滑出），默认收起
      'html.uc-mobile-adapt ' + MENU_SEL + ' {',
      '  position: fixed !important; top: 0 !important; right: 0 !important; bottom: 0 !important; left: auto !important;',
      '  width: 86vw !important; max-width: 340px !important; min-width: 0 !important;',
      '  height: 100vh !important; z-index: 2147483000 !important;',
      '  flex: none !important; transform: translateX(102%) !important;',
      '  transition: transform .22s ease !important;',
      '  box-shadow: -2px 0 18px rgba(0,0,0,.28) !important; overflow: auto !important;',
      '  background: #fff !important;',
      '}',
      'html.uc-mobile-adapt.uc-menu-open ' + MENU_SEL + ' { transform: translateX(0) !important; }',
      // 只有目录、尚无题目/媒体时（课程根页），目录全宽显示而不是收起，避免白屏
      'html.uc-mobile-adapt.uc-menu-only .pc-layout-container { display: flex !important; }',
      'html.uc-mobile-adapt.uc-menu-only ' + MENU_SEL + ' {',
      '  position: static !important; width: 100% !important; max-width: 100% !important;',
      '  transform: none !important; box-shadow: none !important; height: auto !important;',
      '}',
      'html.uc-mobile-adapt.uc-menu-only ' + MAIN_SEL + ' { display: none !important; }',
      'html.uc-mobile-adapt.uc-menu-only #' + TOGGLE_ID + ',',
      'html.uc-mobile-adapt.uc-menu-only #' + MASK_ID + ' { display: none !important; }',

      // ---- uai 课程管理 / 首页 ----
      'html.uc-mobile-adapt.uc-uai #root > section { display: flex !important; flex-direction: row !important; align-items: stretch !important; width: 100% !important; }',
      'html.uc-mobile-adapt.uc-uai #root > section > aside {',
      '  position: fixed !important; top: 0 !important; left: 0 !important; bottom: 0 !important;',
      '  width: 86vw !important; max-width: 300px !important; min-width: 0 !important;',
      '  height: 100vh !important; z-index: 2147483000 !important; margin: 0 !important;',
      '  transform: translateX(-102%) !important; transition: transform .22s ease !important;',
      '  box-shadow: 2px 0 18px rgba(0,0,0,.28) !important; overflow: auto !important; background: #fff !important;',
      '}',
      'html.uc-mobile-adapt.uc-uai.uc-menu-open #root > section > aside { transform: translateX(0) !important; }',
      'html.uc-mobile-adapt.uc-uai #root > section > section {',
      '  width: 100% !important; min-width: 0 !important; margin-left: 0 !important; flex: 1 1 auto !important;',
      '}',
      'html.uc-mobile-adapt.uc-uai #root > section > section > header { margin-left: 0 !important; width: 100% !important; overflow: hidden !important; }',
      // PC 顶部工具栏在窄屏下被压成竖排碎字，强制不换行横排
      'html.uc-mobile-adapt.uc-uai #root > section > section > header .ucm-ant-space-horizontal { white-space: nowrap !important; height: auto !important; flex-wrap: nowrap !important; }',
      'html.uc-mobile-adapt.uc-uai #root > section > section > header .ucm-ant-space-item { white-space: nowrap !important; width: auto !important; height: 32px !important; }',
      'html.uc-mobile-adapt.uc-uai #root > section > section > main { width: 100% !important; min-width: 0 !important; }',
      'html.uc-mobile-adapt.uc-uai #root > section > section > main > div { max-width: 100% !important; }',

      // ---- 题目区可读性 ----
      'html.uc-mobile-adapt .pc-break-crumb { white-space: normal !important; overflow-wrap: break-word !important; }',
      'html.uc-mobile-adapt img, html.uc-mobile-adapt video, html.uc-mobile-adapt table { max-width: 100% !important; }',
      'html.uc-mobile-adapt .option-wrap, html.uc-mobile-adapt .option-wrapper,',
      'html.uc-mobile-adapt .option, html.uc-mobile-adapt .question-common-abs-reply {',
      '  max-width: 100% !important; min-width: 0 !important;',
      '}',
      // 词汇卡片：PC 的三列布局在窄屏下把释义挤成窄条，改为上下堆叠 + 按钮横向换行
      'html.uc-mobile-adapt .vocContainer { flex-direction: column !important; align-items: stretch !important; }',
      'html.uc-mobile-adapt .vocInfo { width: 100% !important; }',
      'html.uc-mobile-adapt .vocActions {',
      '  flex-direction: row !important; flex-wrap: wrap !important; align-items: center !important;',
      '  justify-content: center !important; height: auto !important; width: 100% !important;',
      '  gap: 8px !important; padding: 8px 0 !important;',
      '}',
      'html.uc-mobile-adapt .vocActions > * { max-width: 100% !important; }',

      // ---- 目录/菜单抽屉开关 ----
      '#' + TOGGLE_ID + ' {',
      '  position: fixed !important; right: 0 !important; left: auto !important; top: 50% !important;',
      '  transform: translateY(-50%) !important; z-index: 2147482900 !important;',
      '  padding: 10px 5px !important; border: 0 !important; border-radius: 8px 0 0 8px !important;',
      '  background: rgba(24, 96, 240, .92) !important; color: #fff !important;',
      '  font-size: 13px !important; line-height: 1.2 !important; writing-mode: vertical-rl !important;',
      '  letter-spacing: 2px !important; box-shadow: 0 2px 8px rgba(0,0,0,.2) !important;',
      '  cursor: pointer !important; -webkit-appearance: none !important; appearance: none !important;',
      '}',
      'html.uc-mobile-adapt.uc-uai #' + TOGGLE_ID + ' {',
      '  right: auto !important; left: 0 !important; border-radius: 0 8px 8px 0 !important;',
      '}',
      '#' + MASK_ID + ' {',
      '  display: none; position: fixed; top: 0; right: 0; bottom: 0; left: 0;',
      '  z-index: 2147482800; background: rgba(0,0,0,.38);',
      '}',
      'html.uc-menu-open #' + MASK_ID + ' { display: block; }',
    ].join('\n');
  }

  function ensureControls() {
    const body = document.body;
    if (!body) return;
    let toggle = document.getElementById(TOGGLE_ID);
    if (!toggle) {
      toggle = document.createElement('button');
      toggle.id = TOGGLE_ID;
      toggle.type = 'button';
      toggle.addEventListener('click', () => toggleMenu());
      body.appendChild(toggle);
    }
    toggle.textContent = isUai() ? '菜单' : '目录';
    let mask = document.getElementById(MASK_ID);
    if (!mask) {
      mask = document.createElement('div');
      mask.id = MASK_ID;
      mask.addEventListener('click', () => closeMenu());
      body.appendChild(mask);
    }
  }

  /** 目录点击章节后自动收起抽屉，立即展示题目。 */
  function bindAutoClose() {
    const menu = document.querySelector(MENU_SEL) || (isUai() ? document.querySelector('#root > section > aside') : null);
    if (!menu || menu.getAttribute('data-uc-bound') === '1') return;
    menu.setAttribute('data-uc-bound', '1');
    menu.addEventListener('click', (e) => {
      const t = e.target && e.target.closest ? e.target.closest('a, li, .item, [role="treeitem"], button') : null;
      if (t) setTimeout(() => closeMenu(), 180);
    }, true);
  }

  function openMenu() { document.documentElement.classList.add('uc-menu-open'); }
  function closeMenu() { document.documentElement.classList.remove('uc-menu-open'); }
  function toggleMenu() { document.documentElement.classList.toggle('uc-menu-open'); }

  /** ucontent 题目区是否已有题目/媒体内容，决定目录该抽屉化还是全宽展示。 */
  function hasMainContent() {
    const main = document.querySelector('#main-content') || document.querySelector(MAIN_SEL);
    if (!main) return false;
    if (main.querySelector('video, audio, img, .question-common-abs-reply, .option-wrap, .layout-material-container, .question-rich-text-read, .question-vocabulary')) {
      return true;
    }
    const text = String(main.innerText || main.textContent || '').replace(/\s+/g, ' ').trim();
    return text.length >= 20;
  }

  function apply() {
    if (!shouldApply()) {
      document.documentElement.classList.remove('uc-mobile-adapt', 'uc-uai', 'uc-menu-open', 'uc-menu-only');
      return false;
    }
    ensureViewport();
    ensureStyle();
    const uai = isUai();
    document.documentElement.classList.toggle('uc-uai', uai);
    document.documentElement.classList.toggle('uc-menu-only', !uai && !hasMainContent());
    document.documentElement.classList.add('uc-mobile-adapt');
    ensureControls();
    bindAutoClose();
    return true;
  }

  function watch() {
    if (observer) return;
    const root = document.querySelector('#root') || document.body;
    if (!root) return;
    try {
      observer = new MutationObserver(() => {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(apply, 150);
      });
      // 只观察子节点变化（SPA 渲染目录/题目），避免 class 变更引起自触发循环
      observer.observe(root, { childList: true, subtree: false });
    } catch (e) { /* 某些内核不支持时靠定时/注入兜底 */ }
  }

  globalThis.__UC_MOBILE_ADAPT__ = {
    version: 3,
    apply, openMenu, closeMenu, toggleMenu,
    status: () => ({
      applied: document.documentElement.classList.contains('uc-mobile-adapt'),
      uai: isUai(),
      menuOnly: document.documentElement.classList.contains('uc-menu-only'),
      menuOpen: document.documentElement.classList.contains('uc-menu-open'),
      innerWidth: innerWidth(),
      menuFound: !!document.querySelector(MENU_SEL),
    }),
  };

  apply();
  watch();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => { apply(); watch(); }, { once: true });
  }
  setTimeout(() => { apply(); watch(); }, 300);
  setTimeout(() => { apply(); watch(); }, 1200);
  return true;
})()
