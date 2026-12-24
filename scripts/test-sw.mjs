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

console.log('서비스워커·급식 연결 점검 통과');
