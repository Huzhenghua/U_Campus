// Read-only U Campus session, course, and progress helpers over the managed Edge tab.
// Endpoint/header details informed by the MIT-licensed 66Union/ucampus-auto reference.
import { connectCDP, evaluate, sleep } from './cdp.mjs';
import { getTab, openTab, isPortAlive, ensureBrowser } from './browser.mjs';
import { CompanionError, numberOr, isRecord } from './util.mjs';

const APP_HOME = 'https://uai.unipus.cn/app/home';
const APP_INFO = 'https://uai.unipus.cn/api/account/user/info';
const COURSE_LIST = 'https://uai.unipus.cn/api/cmgt/course/getCourseListByStudent';
const PLATFORM_ENTRY = 'https://uai.unipus.cn/api/portal_api/sso/platform-entry';
const COURSE_MANAGEMENT = 'https://uai.unipus.cn/app/cmgt/course-management';

export async function pageFetch(cdp, url, { method = 'GET', headers = {}, body, timeoutMs = 30000 } = {}) {
  const bodyExpr = body === undefined ? 'undefined' : JSON.stringify(typeof body === 'string' ? body : JSON.stringify(body));
  const expression = [
    '(async () => {',
    '  try {',
    `    const r = await fetch(${JSON.stringify(url)}, { method: ${JSON.stringify(method)}, credentials: "include", headers: ${JSON.stringify(headers)}, body: ${bodyExpr} });`,
    '    const t = await r.text();',
    '    return { status: r.status, text: t, url: r.url };',
    '  } catch (e) { return { status: 0, error: String((e && e.message) || e), text: "" }; }',
    '})()',
  ].join('\n');
  const raw = await evaluate(cdp, expression, { timeoutMs });
  if (!raw || raw.status === 0) {
    return { status: 0, json: null, text: '', error: raw?.error || 'fetch failed' };
  }
  let json = null;
  try { json = JSON.parse(raw.text); } catch {}
  return { ...raw, json };
}

export function appHeaders(auth, extra = {}) {
  return {
    Authorization: auth.jwt,
    'u-platform': '2',
    'u-app-id': '116',
    'u-school': String(auth.school ?? 0),
    'u-openid': String(auth.ssoId || ''),
    Accept: 'application/json, text/plain, */*',
    'Content-Type': 'application/json',
    ...extra,
  };
}

export async function getJwtCookie(cdp) {
  const all = await cdp.send('Network.getAllCookies');
  const cookie = all?.cookies?.find((item) => item.name === 'jwt' && /(^|\.)unipus\.cn$/.test(item.domain));
  return cookie?.value || null;
}

export async function getAppAuth(cdp) {
  const jwt = await getJwtCookie(cdp);
  if (!jwt) return null;
  const headers = {
    Authorization: jwt,
    'u-platform': '2',
    'u-app-id': '116',
    'u-school': '0',
    'u-openid': '',
    Accept: 'application/json, text/plain, */*',
  };
  const response = await pageFetch(cdp, APP_INFO, { headers });
  const userInfo = response?.json?.value?.userInfo;
  if (response.status !== 200 || !userInfo) return null;
  return {
    jwt,
    school: userInfo.school ?? userInfo.schoolId ?? 0,
    ssoId: userInfo.ssoId || '',
    roleType: userInfo.roleType,
    appUserId: userInfo.appUserId,
  };
}

/**
 * Detect a signed-in U Campus app session in the dedicated Edge profile.
 * When openIfNeeded is false this never launches Edge; it only inspects the live tab.
 */
export async function checkAppSession({ openIfNeeded = false } = {}) {
  let page = null;
  if (openIfNeeded) {
    page = await openTab('A', APP_HOME, { waitMs: 20000 });
  } else {
    page = await getTab('A');
    if (!page) return { loggedIn: false, stage: 'no-tab', needsLogin: true };
  }

  let cdp;
  try {
    cdp = await connectCDP(page.wsUrl, 'tab A');
    let state = await evaluate(cdp, '({href:location.href,host:location.hostname,path:location.pathname})', { timeoutMs: 8000 }).catch(() => ({ href: '', host: '', path: '' }));

    if (openIfNeeded && !/(^|\.)uai\.unipus\.cn$/.test(state.host) && !/(^|\.)sso\.unipus\.cn$/.test(state.host)) {
      await cdp.send('Page.navigate', { url: APP_HOME }).catch(() => {});
      await sleep(2500);
      state = await evaluate(cdp, '({href:location.href,host:location.hostname,path:location.pathname})', { timeoutMs: 8000 }).catch(() => ({ href: '', host: '', path: '' }));
    }

    if (/(^|\.)uai\.unipus\.cn$/.test(state.host)) {
      let auth = await getAppAuth(cdp);
      if (auth) return { loggedIn: true, stage: 'app', auth, href: state.href };

      const portal = await evaluate(
        cdp,
        `(() => {
          try {
            const persistent = JSON.parse(localStorage.getItem('PORTAL_STATE_PERSISTENT') || '{}');
            const token = JSON.parse(localStorage.getItem('__token') || '{}');
            return { jwt: persistent.Authorization || persistent.tokenInfo?.jwt || token.jwt || '', rt: token.rt || '', href: location.href };
          } catch (error) {
            return { jwt: '', rt: '', href: location.href };
          }
        })()`,
        { timeoutMs: 8000 },
      );
      if (portal?.jwt && portal?.rt) {
        const response = await pageFetch(cdp, PLATFORM_ENTRY, {
          method: 'POST',
          headers: {
            authorization: 'Bearer ' + String(portal.jwt).replace(/^Bearer\s+/i, ''),
            'Content-Type': 'application/json',
          },
          body: { url: APP_HOME, rt: portal.rt },
        });
        if (response.status === 200 && response.json?.code === 1) {
          await cdp.send('Page.navigate', { url: COURSE_MANAGEMENT }).catch(() => {});
          await sleep(4200);
          auth = await getAppAuth(cdp);
          if (auth) return { loggedIn: true, stage: 'app-after-portal-sso', auth, href: COURSE_MANAGEMENT };
        }
      }
      return { loggedIn: false, stage: 'portal-not-app', needsLogin: true, href: state.href };
    }
    if (/(^|\.)sso\.unipus\.cn$/.test(state.host)) {
      return { loggedIn: false, stage: 'sso-login', needsLogin: true, href: state.href };
    }
    return { loggedIn: false, stage: 'other-page', needsLogin: true, href: state.href };
  } finally {
    if (cdp) cdp.close();
  }
}

export async function ensureAppSession() {
  const session = await checkAppSession({ openIfNeeded: true });
  if (!session.loggedIn) {
    throw new CompanionError(
      'E_NEED_LOGIN',
      '尚未登录 U校园，或登录态已过期。请先在专用 Edge 窗口中完成登录。',
    );
  }
  return session;
}

/**
 * Pure normalizer for /api/cmgt/course/getCourseListByStudent.
 * The same tutorial can be attached to several class offerings; it is listed once.
 */
export function normalizeCourses(payload, userInfo = {}) {
  const list = payload?.value?.courseList || payload?.courseList || [];
  const offerings = [];
  const tutorials = [];
  const byTutorial = new Map();

  for (const course of Array.isArray(list) ? list : []) {
    if (!course || course.archived) continue;
    const offering = {
      id: course.id,
      name: course.name,
      className: course.className,
      classId: course.classId,
      schCourseId: course.schCourseId,
      gradeName: course.gradeName,
      startTime: course.startTime,
      endTime: course.endTime,
      resources: [],
    };
    for (const resource of course.courseResourceList || []) {
      if (!resource) continue;
      const total = numberOr(resource.totalPointNum, 0);
      const finished = numberOr(resource.finishPointNum, 0);
      offering.resources.push({
        resourcePk: resource.id,
        name: resource.name,
        activation: resource.activation,
        total,
        finished,
      });
      const key = resource.instanceId || resource.resourceId || resource.id;
      if (key === undefined || key === null || key === '') continue;
      let tutorial = byTutorial.get(key);
      if (!tutorial) {
        tutorial = {
          index: tutorials.length + 1,
          resourcePk: resource.id,
          name: resource.name || course.name || '未命名教程',
          instanceId: resource.instanceId,
          resourceId: resource.resourceId,
          bookType: resource.bookType,
          activation: resource.activation,
          total,
          finished,
          resourceStatus: resource.readProcess || '',
          offering: {
            id: offering.id,
            classId: offering.classId,
            schCourseId: offering.schCourseId,
            courseName: offering.name,
            className: offering.className,
          },
          offerings: [offering.id],
        };
        byTutorial.set(key, tutorial);
        tutorials.push(tutorial);
      } else if (!tutorial.offerings.includes(offering.id)) {
        tutorial.offerings.push(offering.id);
      }
    }
    offerings.push(offering);
  }

  return {
    offerings,
    tutorials,
    user: {
      name: userInfo?.name || '',
      school: userInfo?.schName || '',
      roleType: userInfo?.roleType ?? 0,
    },
  };
}

export async function fetchCourses({ session = null } = {}) {
  const activeSession = session && session.loggedIn ? session : await ensureAppSession();
  let tab = await getTab('A');
  if (!tab) {
    await openTab('A', APP_HOME, { waitMs: 20000 });
    tab = await getTab('A');
  }
  if (!tab) throw new CompanionError('E_APP_TAB_MISSING', '未找到 U校园学习窗口，请重新打开登录窗口。');

  let cdp;
  try {
    cdp = await connectCDP(tab.wsUrl, 'tab A');
    let headers = appHeaders(activeSession.auth);
    const info = await pageFetch(cdp, APP_INFO, { headers });
    if (info.status !== 200 || !info.json?.value?.userInfo) {
      throw new CompanionError('E_APP_AUTH', '获取用户信息失败，登录可能已过期。请重新登录。', '', { status: info.status });
    }
    const userInfo = info.json.value.userInfo;
    const auth = {
      ...activeSession.auth,
      ssoId: userInfo.ssoId || activeSession.auth.ssoId,
      school: userInfo.school ?? activeSession.auth.school,
    };
    headers = appHeaders(auth);
    const response = await pageFetch(cdp, COURSE_LIST, { headers });
    if (response.status !== 200 || response.json?.code !== 1) {
      throw new CompanionError(
        'E_COURSE_LIST',
        '获取课程列表失败，请稍后重试或重新登录。',
        '',
        { status: response.status, code: response.json?.code },
      );
    }
    const normalized = normalizeCourses(response.json, userInfo);
    return {
      fetchedAt: new Date().toISOString(),
      auth,
      offerings: normalized.offerings,
      tutorials: normalized.tutorials,
      user: normalized.user,
    };
  } finally {
    if (cdp) cdp.close();
  }
}

export async function isBrowserRunning() {
  const state = await ensureBrowser({ launch: false });
  return Boolean(state && await isPortAlive(state.port));
}
