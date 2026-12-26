// 서비스워커 점검: 서버가 느리거나, 대답이 없거나, 오류를 낼 때 담아 둔 화면이 제때 나오는지 본다(브라우저 없이).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const page = (text, status = 200) => ({ status, ok: status < 400, type: 'basic', text, clone() { return this; } });
const never = () => new Promise(() => {});

// saved: 담아 둔 화면(없으면 undefined), network: 서버 역할을 하는 함수
async function open(saved, network, preload) {
  const on = {};
  const cache = { match: async () => saved, put: async (_, copy) => { cache.last = copy; } };
  const caches = { open: async () => cache, match: async key => key === '/offline.html' ? page('끊김 안내') : saved };
  const context = vm.createContext({
    caches, fetch: network, URL, Promise, console, location: { origin: 'https://gradecal.kr' }, importScripts() {},
    setTimeout: (run, ms) => setTimeout(run, ms / 100), // 2초를 20ms로 줄여서 본다
    self: { addEventListener: (name, run) => { on[name] = run; } }
  });
  vm.runInContext(fs.readFileSync(new URL('../app-sw.js', import.meta.url), 'utf8'), context);
  let answer = null;
  on.fetch({
    request: { url: 'https://gradecal.kr/gpa/', method: 'GET', mode: 'navigate' },
    preloadResponse: Promise.resolve(preload), waitUntil() {}, respondWith(value) { answer = value; }
  });
  const got = await Promise.race([answer, new Promise(done => setTimeout(done, 200, page('안 뜸')))]);
  return { text: got.text, kept: cache.last?.text };
}

const old = page('담아 둔 화면');
const fresh = async () => page('새 화면');
assert.deepEqual(await open(old, fresh), { text: '새 화면', kept: '새 화면' }, '연결이 좋으면 늘 새 화면을 보여 주고 담아 둔다');
assert.equal((await open(old, never, page('미리 받은 화면'))).text, '미리 받은 화면', '브라우저가 미리 보낸 요청의 답을 쓴다');
assert.equal((await open(old, never)).text, '담아 둔 화면', '서버가 대답하지 않으면 담아 둔 화면을 보여 준다');
assert.equal((await open(old, async () => page('서버 오류', 503))).text, '담아 둔 화면', '서버 오류면 담아 둔 화면을 보여 준다');
assert.equal((await open(old, async () => { throw new TypeError('끊김'); })).text, '담아 둔 화면', '끊기면 담아 둔 화면을 보여 준다');
assert.equal((await open(old, () => new Promise(done => setTimeout(done, 60, page('늦은 새 화면'))))).text, '담아 둔 화면', '늦으면 담아 둔 화면을 먼저 보여 준다');
assert.equal((await open(undefined, () => new Promise(done => setTimeout(done, 60, page('늦은 새 화면'))))).text, '늦은 새 화면', '담아 둔 화면이 없으면 기다린다');
assert.equal((await open(undefined, async () => page('서버 오류', 503))).text, '서버 오류', '담아 둔 화면이 없으면 서버 답을 그대로 보여 준다');
assert.equal((await open(undefined, async () => { throw new TypeError('끊김'); })).text, '끊김 안내', '담아 둔 화면도 없이 끊기면 안내 화면');

// 급식: 나이스에 바로 묻고, 거절하거나 끊기면 프록시로 묻는다
async function meal(direct) {
  const asked = [];
  const row = { MMEAL_SC_CODE: '2', MMEAL_SC_NM: '중식', DDISH_NM: '밥(1.2)<br/>국' };
  const context = vm.createContext({
    URL, AbortSignal, encodeURIComponent, localStorage: {},
    fetch: async url => {
      asked.push(new URL(url).host.includes('neis.go.kr') ? '나이스' : '프록시');
      return { json: async () => asked.at(-1) === '나이스' ? direct() : { mealServiceDietInfo: [{}, { row: [row] }] } };
    }
  });
  vm.runInContext(fs.readFileSync(new URL('../neis-common.js', import.meta.url), 'utf8'), context);
  const { slots } = await context.fetchNeisMeal({ officeCode: 'B10', schoolCode: '1' }, '20261224');
  return [asked.join(' '), slots.map(slot => slot.items.join(' ')).join()];
}
assert.deepEqual(await meal(() => ({ mealServiceDietInfo: [{}, { row: [{ MMEAL_SC_CODE: '2', DDISH_NM: '죽' }] }] })), ['나이스', '죽']);
assert.deepEqual(await meal(() => ({ RESULT: { CODE: 'INFO-200' } })), ['나이스', ''], '급식이 없는 날은 다시 묻지 않는다');
assert.deepEqual(await meal(() => ({ RESULT: { CODE: 'ERROR-337' } })), ['나이스 프록시', '밥 국'], '호출 제한이면 프록시로');
assert.deepEqual(await meal(() => { throw new Error('끊김'); }), ['나이스 프록시', '밥 국'], '끊기면 프록시로');

// 학교 저장값과 공유 링크: 깨졌거나 모양이 다르면 없는 것으로 본다. 그대로 쓰면 학교를 고르는 화면까지 멈춘다
function school(saved, search = '') {
  const context = vm.createContext({ URLSearchParams, location: { search }, localStorage: { getItem: key => saved[key] ?? null } });
  vm.runInContext(fs.readFileSync(new URL('../neis-common.js', import.meta.url), 'utf8'), context);
  return { saved: context.loadNeisSchool(), info: context.loadNeisClass(), link: context.schoolFromQuery() };
}
const seoul = { officeCode: 'B10', schoolCode: '7010057', schoolName: '가나고등학교', kind: 'HIGH' };
assert.equal(school({ neisSchool: JSON.stringify(seoul) }).saved.schoolName, '가나고등학교');
for (const bad of ['깨진 값', '"글자"', '[]', '{}', 'null', JSON.stringify({ ...seoul, schoolCode: '../x' }), JSON.stringify({ ...seoul, officeCode: 'B10&KEY=1' }), JSON.stringify({ ...seoul, schoolName: { a: 1 } }), JSON.stringify({ ...seoul, schoolName: '가'.repeat(61) })]) assert.equal(school({ neisSchool: bad }).saved, null, bad);
for (const bad of ['깨진 값', 'null']) assert.equal(school({ neisClass: bad }).info.grade, undefined, bad);
assert.equal(school({ neisClass: '{"grade":2,"classNum":3}' }).info.grade, 2);
const link = more => school({}, `?${new URLSearchParams({ o: 'B10', s: '7010057', n: '가나고등학교', k: 'HIGH', ...more })}`).link;
assert.equal(link().schoolCode, '7010057');
assert.equal(link({ k: 'constructor' }).kind, 'HIGH');
for (const bad of [{ o: 'B1' }, { s: '1 OR 1' }, { s: '' }, { n: '가'.repeat(61) }]) assert.equal(link(bad), null, JSON.stringify(bad));

// 옛 주소(naver1.cloud)에서 저장값 옮기기: 돌아갈 곳에 남이 만든 저장값(#move=)을 끼워 넣지 못한다
const { default: moved } = await import('../old-domain/index.js');
const script = (await moved.fetch(new Request('https://naver1.cloud/move/')).text()).match(/<script>([^]*?)<\/script>/)[1];
const moveTo = (to, saved = {}) => { let went = ''; vm.runInNewContext(script, { URLSearchParams, encodeURIComponent, localStorage: { getItem: key => saved[key] ?? null }, location: { search: `?to=${encodeURIComponent(to)}`, replace: url => { went = url; } } }); return went; };
assert.equal(moveTo('/rank/?a=1'), 'https://gradecal.kr/rank/?a=1');
assert.equal(moveTo('/rank/', { theme: 'dark' }), `https://gradecal.kr/rank/#move=${encodeURIComponent('{"theme":"dark"}')}`);
for (const bad of ['/x#move=%7B%22neisSchool%22%3A%22a%22%7D', '//evil.kr/', '/\\evil.kr', 'https://evil.kr/', 'javascript:alert(1)']) assert.equal(moveTo(bad), 'https://gradecal.kr/', bad);

console.log('서비스워커·급식 연결 점검 통과');
