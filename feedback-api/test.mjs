// Worker 자체 점검: node feedback-api/test.mjs (D1은 node:sqlite로, AI·Vectorize·KV는 가짜로 대신한다)
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import worker from './src/index.js';
import { cleanPath, dayOffset, deviceOf, ipOf, isBot, kstNow, quota, readJson, refSite, safeEqual, signToken, under, verifyToken } from './src/lib.js';
import { buildMessages, fuse, pieceOf, relay } from './src/chat.js';
import { parseKaist, parsePnu, parseSnu } from './src/campus.js';

const dir = new URL('.', import.meta.url);

function fakeD1() {
  const db = new DatabaseSync(':memory:');
  for (const file of fs.readdirSync(new URL('migrations/', dir)).sort()) db.exec(fs.readFileSync(new URL(`migrations/${file}`, dir), 'utf8'));
  const run = (sql, args) => /^\s*select|\breturning\b/i.test(sql) ? { results: db.prepare(sql).all(...args) } : (db.prepare(sql).run(...args), { results: [] });
  const stmt = (sql, args = []) => ({
    bind: (...next) => stmt(sql, next),
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => run(sql, args),
    exec: () => run(sql, args)
  });
  return { prepare: sql => stmt(sql), batch: async list => list.map(s => s.exec()), db };
}

function fakeKV() {
  const map = new Map(), about = new Map();
  return { get: async k => map.get(k) ?? null, getWithMetadata: async k => ({ value: map.get(k) ?? null, metadata: about.get(k) ?? null }), put: async (k, v, { metadata } = {}) => { map.set(k, v); about.set(k, metadata); }, delete: async k => void map.delete(k), list: async () => ({ keys: [...map.keys()].sort().map(name => ({ name, metadata: about.get(name) })) }) };
}

const sse = chunks => new ReadableStream({ start(c) { chunks.forEach(x => c.enqueue(new TextEncoder().encode(x))); c.close(); } });

function makeEnv(overrides = {}) {
  const vectors = new Map();
  return {
    DB: fakeD1(), FEEDBACK_KV: fakeKV(), PUSH_KV: fakeKV(),
    ADMIN_PIN: '2468', ADMIN_SECRET: 'test-secret',
    AI: {
      calls: [],
      async run(model, input) {
        this.calls.push(model);
        if (input.text) return { data: input.text.map(() => [0.1, 0.2]) };
        return sse(['data: {"choices":[{"delta":{"content":"안녕하세"}}]}\n', 'data: {"choices":[{"delta":{"content":"요"}}]}\n\ndata: [DONE]\n']);
      }
    },
    VEC: {
      async query() { return { matches: [...vectors.values()].map(v => ({ id: v.id, score: 0.8, metadata: v.metadata })) }; },
      async upsert(list) { list.forEach(v => vectors.set(v.id, v)); },
      async deleteByIds(ids) { ids.forEach(id => vectors.delete(id)); },
      vectors
    },
    ...overrides
  };
}

const ctx = () => { const jobs = []; return { waitUntil: p => jobs.push(p), done: () => Promise.all(jobs) }; };
const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1';
function req(path, { method = 'POST', body, ua = CHROME, ip = '1.2.3.4', token, origin = 'https://gradecal.kr', raw } = {}) {
  const headers = { 'User-Agent': ua, 'CF-Connecting-IP': ip, Origin: origin, ...raw?.headers };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (raw) return new Request(`https://api.test${path}`, { method, headers, body: raw.body });
  return new Request(`https://api.test${path}`, { method, headers, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });
}
async function call(env, path, options) {
  const c = ctx();
  const res = await worker.fetch(req(path, options), env, c);
  await c.done();
  return res;
}

// ── 순수 함수 ──
assert.equal(refSite('https://m.search.naver.com/search?q=1'), 'naver.com');
assert.equal(refSite('https://www.google.co.kr/'), 'google.co.kr');
assert.equal(refSite('https://gradecal.kr/rank/'), '');
assert.equal(refSite('not a url'), '');
assert.equal(deviceOf(IPHONE), 'mobile');
assert.equal(deviceOf('Mozilla/5.0 (Linux; Android 14; SM-S918N) Mobile Safari/537.36'), 'mobile');
assert.equal(deviceOf('Mozilla/5.0 (Linux; Android 14; SM-X710) Safari/537.36'), 'tablet');
assert.equal(deviceOf(CHROME), 'desktop');
assert.ok(isBot('Mozilla/5.0 (compatible; Googlebot/2.1)'));
assert.ok(isBot('Mozilla/5.0 HeadlessChrome/140.0'));
assert.ok(isBot(''));
assert.ok(!isBot(CHROME));
assert.equal(cleanPath('/rank/?a=1#x'), '/rank/');
assert.equal(cleanPath('https://evil.test/'), '/');
assert.equal(cleanPath('/<script>'), '/');
assert.deepEqual([kstNow(Date.UTC(2026, 8, 24, 15, 30)).day, kstNow(Date.UTC(2026, 8, 24, 15, 30)).hour], ['2026-09-25', 0]);
assert.equal(kstNow(Date.UTC(2026, 8, 24, 3)).label, '2026년 9월 24일 (목)');
assert.equal(dayOffset('2026-03-01', -1), '2026-02-28');

const token = await signToken('s', { exp: Date.now() + 1000 });
assert.ok(await verifyToken('s', token));
assert.equal(await verifyToken('other', token), null);
// 서명 첫 글자를 바꾼다(마지막 글자는 남는 비트만 바뀌어 같은 값으로 풀릴 수 있다)
assert.equal(await verifyToken('s', token.replace(/\.(.)/, (_, c) => `.${c === 'A' ? 'B' : 'A'}`)), null);
assert.equal(await verifyToken('s', await signToken('s', { exp: Date.now() - 1 })), null);
assert.equal(await verifyToken('s', 'garbage'), null);
assert.ok(await safeEqual('k', '2468', '2468'));
assert.ok(!(await safeEqual('k', '2469', '2468')));
assert.ok(!(await safeEqual('k', '', '2468')));

// 한 사람 가리기: IPv6는 앞 절반(/64)만 본다. 줄여 쓴 주소도 같은 값이 된다
const ip = value => ipOf(new Request('https://api.test/', { headers: { 'CF-Connecting-IP': value } }));
assert.equal(ip('1.2.3.4'), '1.2.3.4');
assert.equal(ip('2001:db8:1:2:aaaa:bbbb:cccc:dddd'), ip('2001:db8:1:2::1'));
assert.notEqual(ip('2001:db8:1:2::1'), ip('2001:db8:1:3::1'));
assert.equal(ip('2001:db8::1'), '2001:db8:0:0');

// 너무 큰 본문은 읽다가 그만둔다
{
  let sent = 0;
  const endless = new ReadableStream({ pull(c) { sent++; c.enqueue(new Uint8Array(1000).fill(97)); } });
  assert.equal(await readJson(new Request('https://api.test/', { method: 'POST', body: endless, duplex: 'half' }), 2000), null);
  assert.ok(sent < 12, `${sent}번 읽음`);
  assert.deepEqual(await readJson(new Request('https://api.test/', { method: 'POST', body: '{"a":"가나다"}' }), 20), { a: '가나다' });
}

// 하루 한도: 한 사람, 한 사이트, 모두 합친 수를 각각 센다. 한꺼번에 와도 넘지 않고, 넘은 뒤에는 쓰지 않는다
{
  const env = makeEnv(), from = who => new Request('https://api.test/', { headers: { 'CF-Connecting-IP': who } });
  const got = await Promise.all(Array.from({ length: 9 }, () => quota(env, from('1.1.1.1'), 'x', { each: 3, total: 5 })));
  assert.equal(got.filter(Boolean).length, 3);
  assert.equal(await quota(env, from('1.1.1.2'), 'x', { each: 3, total: 5, host: 'a.kr' }), true);
  assert.equal(await quota(env, from('1.1.1.3'), 'x', { each: 3, total: 5, host: 'a.kr' }), true);
  const before = env.DB.db.prepare('SELECT SUM(v) AS n FROM meta').get().n;
  assert.equal(await quota(env, from('1.1.1.4'), 'x', { each: 3, total: 5 }), false, '모두 합친 수');
  assert.equal(await quota(env, from('1.1.1.1'), 'x', { each: 3, total: 5 }), false);
  const after = env.DB.db.prepare('SELECT SUM(v) AS n FROM meta').get().n;
  for (let i = 0; i < 5; i++) await quota(env, from('1.1.1.1'), 'x', { each: 3, total: 5 });
  assert.equal(env.DB.db.prepare('SELECT SUM(v) AS n FROM meta').get().n, after);
  assert.ok(after - before <= 2);
  const site = makeEnv();
  for (let i = 0; i < 3; i++) assert.equal(await quota(site, from(`2.2.2.${i}`), 'x', { each: 3, total: 50, host: 'b.kr' }), true);
  assert.equal(await quota(site, from('2.2.2.9'), 'x', { each: 3, total: 50, host: 'b.kr' }), false, '사이트마다');
  assert.equal(await quota(site, from('2.2.2.9'), 'x', { each: 3, total: 50, host: 'c.kr' }), true, '다른 사이트는 된다');
  const sums = await Promise.all([40, 40, 40].map(by => under(site, 'y', 100, by)));
  assert.deepEqual(sums, [true, true, false]);
  assert.equal(await under(site, 'y', 100, 20), true);
}

assert.deepEqual(fuse([[{ id: 'a' }, { id: 'b' }], [{ id: 'b' }, { id: 'c' }]]).map(d => d.id), ['b', 'a', 'c']);
assert.equal(pieceOf('data: {"choices":[{"delta":{"content":"가"}}],"response":""}'), '가');
assert.equal(pieceOf('data: {"response":"나"}'), '나');
assert.equal(pieceOf('data: [DONE]'), '');
assert.equal(pieceOf('event: x'), '');
assert.equal(pieceOf('data: {broken'), '');
const messages = buildMessages('질문', [{ role: 'user', content: '앞' }], [{ id: 'd', t: '제목', u: '/rank/', x: '본문' }], '2026년 9월 24일 (목)');
assert.equal(messages.length, 3);
assert.match(messages[0].content, /\[자료 1\] 제목 \(\/rank\/\)\n본문/);

// relay: 줄이 조각나 도착해도 글자를 모두 모으고, 글자가 없으면 error로 끝낸다
{
  let finished = null;
  const res = relay(sse(['data: {"choices":[{"delta":{"content":"20', '0명"}}]}\n', 'data: {"response":" 중"}\n']), { route: 'ai', sources: [] }, t => { finished = t; });
  const text = await res.text();
  assert.match(text, /^event: meta\n/);
  assert.match(text, /event: done/);
  assert.equal(finished, '200명 중');
  const empty = await relay(sse(['data: [DONE]\n']), { route: 'ai' }, () => {}).text();
  assert.match(empty, /event: error/);
}

// ── 통계 비컨 ──
{
  const env = makeEnv();
  assert.equal((await call(env, '/t', { body: { type: 'view', path: '/rank/', ref: 'https://www.google.com/search?q=x' } })).status, 204);
  await call(env, '/t', { body: { type: 'view', path: '/' }, ua: 'Googlebot/2.1' });
  await call(env, '/t', { body: { type: 'calc', path: '/rank/' }, ua: IPHONE });
  await call(env, '/t', { body: { type: 'chat', path: '/', q: '오늘 급식', route: 'rule', a: '카레' } });
  await call(env, '/t', { body: { type: 'chat', path: '/', q: '가짜', route: 'ai' } });
  await call(env, '/t', { body: 'not json' });
  const rows = env.DB.db.prepare('SELECT type, path, ref, device FROM events ORDER BY id').all().map(r => ({ ...r }));
  assert.deepEqual(rows, [
    { type: 'view', path: '/rank/', ref: 'google.com', device: 'desktop' },
    { type: 'calc', path: '/rank/', ref: '', device: 'mobile' },
    { type: 'chat', path: '/', ref: '', device: 'desktop' }
  ]);
  assert.deepEqual(env.DB.db.prepare('SELECT q, route FROM chats').all().map(r => ({ ...r })), [{ q: '오늘 급식', route: 'rule' }]);
  // 하루에 쓸 줄 수를 넘으면 통계는 쉬고, 문의는 그대로 받는다
  env.DB.db.prepare('UPDATE meta SET v = 59999 WHERE k = ?').run(`day:${kstNow().day}:rows`);
  assert.equal((await call(env, '/t', { body: { type: 'view', path: '/' } })).status, 204);
  assert.equal(env.DB.db.prepare('SELECT COUNT(*) AS n FROM events').get().n, 3);
  assert.equal((await call(env, '/contact', { body: { kind: 'bug', body: '통계가 쉬어도 문의는 돼요' } })).status, 200);
  // 도우미 기록은 한 사람이 하루 100개까지
  const many = makeEnv();
  for (let i = 0; i < 103; i++) await call(many, '/t', { body: { type: 'chat', path: '/', q: `질문 ${i}`, route: 'rule' } });
  assert.equal(many.DB.db.prepare('SELECT COUNT(*) AS n FROM chats').get().n, 100);
}

// ── 문의하기 ──
{
  const env = makeEnv();
  assert.equal((await call(env, '/contact', { body: { kind: 'bug', body: '짧' } })).status, 400);
  assert.equal((await call(env, '/contact', { body: { kind: 'bug', body: '이메일이 이상해요', email: 'nope' } })).status, 400);
  assert.equal((await call(env, '/contact', { body: { kind: 'bug', body: '미끼 칸을 채운 봇', website: 'x' } })).status, 200);
  const ok = await call(env, '/contact', { body: { kind: 'idea', body: '다크 모드가 좋아요 <b>굵게</b>', email: 'a@b.co', path: '/rank/' } });
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('Access-Control-Allow-Origin'), 'https://gradecal.kr');
  const saved = env.DB.db.prepare('SELECT kind, body, email, path FROM inquiries').all().map(r => ({ ...r }));
  assert.deepEqual(saved, [{ kind: 'idea', body: '다크 모드가 좋아요 <b>굵게</b>', email: 'a@b.co', path: '/rank/' }]);
  for (let i = 0; i < 9; i++) assert.equal((await call(env, '/contact', { body: { kind: 'etc', body: `여러 번 보내기 ${i}` }, ua: `${CHROME} ${i}` })).status, 200);
  assert.equal((await call(env, '/contact', { body: { kind: 'etc', body: '열한 번째 문의' }, ua: 'Mozilla/5.0 (another browser)' })).status, 429);
  assert.equal((await call(env, '/contact', { body: { kind: 'etc', body: '다른 사람의 문의' }, ip: '5.5.5.5' })).status, 200);
}

// ── 관리자 ──
{
  const env = makeEnv();
  assert.equal((await call(env, '/admin/summary', { method: 'GET' })).status, 401);
  for (let i = 4; i >= 0; i--) {
    const res = await call(env, '/admin/login', { body: { pin: '0000' } });
    assert.equal(res.status, 401);
    assert.equal((await res.json()).left, i);
  }
  assert.equal((await call(env, '/admin/login', { body: { pin: '2468' } })).status, 429, '같은 IP는 맞는 PIN이어도 잠겨 있어야 한다');
  const login = await call(env, '/admin/login', { body: { pin: '2468' }, ip: '9.9.9.9' });
  assert.equal(login.status, 200);
  const { token: adminToken, device } = await login.json();
  // 한꺼번에 보내도 다섯 번까지만 견준다. 맞는 PIN이 섞여 있어도 그 뒤로는 열리지 않는다
  const burst = await Promise.all(Array.from({ length: 30 }, (_, i) => call(env, '/admin/login', { body: { pin: i === 20 ? '2468' : '1111' }, ip: '7.7.7.7' })));
  assert.deepEqual([401, 429, 200].map(status => burst.filter(res => res.status === status).length), [5, 25, 0]);
  // 로그인에 성공하면 그 시도는 세지 않는다
  for (let i = 0; i < 7; i++) assert.equal((await call(env, '/admin/login', { body: { pin: '2468' }, ip: '8.8.8.8' })).status, 200);
  // 여럿이 일부러 틀려서 모두 잠가도, 전에 로그인한 브라우저는 들어온다. 그 브라우저도 다섯 번 틀리면 잠긴다
  const fails = env.DB.db.prepare('INSERT INTO login_fails (ip, ts) VALUES (?, ?)');
  for (let i = 0; i < 50; i++) fails.run(`남 ${i}`, Date.now());
  assert.equal((await call(env, '/admin/login', { body: { pin: '2468' }, ip: '6.6.6.6' })).status, 429);
  assert.equal((await call(env, '/admin/login', { body: { pin: '2468', device: `${device}x` }, ip: '6.6.6.6' })).status, 429, '고친 기기 표');
  assert.equal((await call(env, '/admin/login', { body: { pin: '2468', device: adminToken }, ip: '6.6.6.6' })).status, 429, '토큰은 기기 표가 아니다');
  const again = await call(env, '/admin/login', { body: { pin: '2468', device }, ip: '6.6.6.6' });
  assert.equal(again.status, 200);
  for (let i = 4; i >= 0; i--) assert.equal((await (await call(env, '/admin/login', { body: { pin: '0000', device: (await again.clone().json()).device }, ip: `6.6.6.${i}` })).json()).left, i, 'IP를 바꿔도 같은 기기로 센다');
  assert.equal((await call(env, '/admin/login', { body: { pin: '2468', device } })).status, 429);
  // 기기 표는 관리자 토큰이 아니다. PIN을 바꾸면 앞서 준 토큰과 기기 표가 모두 끝난다
  assert.equal((await call(env, '/admin/summary', { method: 'GET', token: device })).status, 401);
  assert.equal((await call(env, '/admin/summary', { method: 'GET', token: adminToken })).status, 200);
  assert.equal((await call({ ...env, ADMIN_PIN: '13579' }, '/admin/summary', { method: 'GET', token: adminToken })).status, 401, 'PIN을 바꾼 뒤');
  assert.equal((await call({ ...env, ADMIN_PIN: '13579' }, '/admin/login', { body: { pin: '13579', device } })).status, 429);
  env.DB.db.exec('DELETE FROM login_fails; DELETE FROM events; DELETE FROM inquiries');
  await call(env, '/t', { body: { type: 'view', path: '/' } });
  await call(env, '/contact', { body: { kind: 'bug', body: '버튼이 안 눌려요' } });
  const summary = await call(env, '/admin/summary?days=7', { method: 'GET', token: adminToken });
  assert.equal(summary.status, 200);
  const data = await summary.json();
  assert.equal(data.totals.views, 1);
  assert.equal(data.totals.visitors, 1);
  assert.equal(data.totals.contacts, 1);
  assert.deepEqual(data.inquiries, [{ status: 'new', n: 1 }]);
  const list = await (await call(env, '/admin/inquiries', { method: 'GET', token: adminToken })).json();
  assert.equal(list.items[0].body, '버튼이 안 눌려요');
  await call(env, `/admin/inquiries/${list.items[0].id}`, { body: { status: 'done' }, token: adminToken });
  assert.equal(env.DB.db.prepare('SELECT status FROM inquiries').get().status, 'done');
  await call(env, `/admin/inquiries/${list.items[0].id}`, { method: 'DELETE', token: adminToken });
  assert.equal(env.DB.db.prepare('SELECT COUNT(*) AS n FROM inquiries').get().n, 0);
  // 지식 색인: 넣고, 목록에서 빠진 문서는 지운다
  const idx = await call(env, '/admin/reindex', { body: { items: [{ id: 'faq-a', k: 'faq', t: '질문', q: ['변형'], a: '답' }, { id: 'doc-b', k: 'doc', t: '문서', u: '/rank/', x: '본문' }] }, token: adminToken });
  assert.deepEqual(await idx.json(), { ok: true, upserted: 2 });
  await call(env, '/admin/reindex', { body: { finish: ['faq-a', 'doc-b'], version: 'v1' }, token: adminToken });
  const fin = await (await call(env, '/admin/reindex', { body: { finish: ['faq-a'], version: 'v2' }, token: adminToken })).json();
  assert.equal(fin.removed, 1);
  assert.deepEqual([...env.VEC.vectors.keys()], ['faq-a']);
  assert.equal((await (await call(env, '/admin/summary?days=1', { method: 'GET', token: adminToken })).json()).kb.version, 'v2');
  // 비밀값이 없으면 관리자 전체를 막는다
  assert.equal((await call(makeEnv({ ADMIN_PIN: '' }), '/admin/login', { body: { pin: '' } })).status, 503);
}

// ── AI 도우미 ──
{
  const env = makeEnv();
  await env.VEC.upsert([{ id: 'doc-x', values: [0], metadata: { k: 'doc', t: '9등급 비율', u: '/blog/nine-grade-system/', x: '1등급 4%' } }]);
  const res = await call(env, '/chat', { body: { q: '1등급 비율?', ctx: [], weak: true, path: '/rank/' } });
  assert.equal(res.headers.get('Content-Type'), 'text/event-stream; charset=utf-8');
  const text = await res.text();
  assert.match(text, /"sources":\[\{"t":"9등급 비율","u":"\/blog\/nine-grade-system\/"\}\]/);
  assert.match(text, /event: done/);
  // 대화 기록은 스트림이 끝난 뒤 waitUntil로 남으므로 잠깐 기다린다
  for (let i = 0; i < 100 && !env.DB.db.prepare('SELECT COUNT(*) AS n FROM chats').get().n; i++) await new Promise(r => setTimeout(r, 10));
  assert.deepEqual(env.AI.calls, ['@cf/baai/bge-m3', '@cf/google/gemma-4-26b-a4b-it']);
  const chat = env.DB.db.prepare('SELECT q, a, route FROM chats').get();
  assert.deepEqual({ ...chat }, { q: '1등급 비율?', a: '안녕하세요', route: 'ai' });

  // 키워드 결과가 충분하면 의미 검색을 건너뛴다
  const strong = makeEnv();
  await (await call(strong, '/chat', { body: { q: '석차', ctx: [{ id: 'a', t: 'A', u: '/rank/', x: '가' }, { id: 'b', t: 'B', u: '/', x: '나' }] } })).text();
  assert.deepEqual(strong.AI.calls, ['@cf/google/gemma-4-26b-a4b-it']);

  // 모델이 다 실패하면 관련 자료만 JSON으로
  const broken = makeEnv({ AI: { async run(model, input) { if (input.text) return { data: [[0]] }; throw new Error('4006: daily free allocation used'); } } });
  const fallback = await call(broken, '/chat', { body: { q: '아무거나', ctx: [{ id: 'a', t: 'A', u: '/rank/', x: '가나다' }, { id: 'b', t: 'B', u: '/', x: '라' }] } });
  assert.equal(fallback.headers.get('Content-Type'), 'application/json; charset=utf-8');
  const body = await fallback.json();
  assert.equal(body.route, 'none');
  assert.equal(body.sources[0].u, '/rank/');
  assert.equal(broken.DB.db.prepare('SELECT route FROM chats').get().route, 'none');
  assert.equal((await call(env, '/chat', { body: { q: '   ' } })).status, 400);

  // 하루치를 넘으면 AI도 의미 검색도 부르지 않고 관련 자료만 준다. 기록도 남기지 않는다
  const day = kstNow().day, ask = { q: '석차', weak: true, ctx: [{ id: 'a', t: 'A', u: '/rank/', x: '가' }] };
  for (const [k, v] of [['ai:', 901], ['ai-size', 999_999]]) {
    const full = makeEnv();
    full.DB.db.prepare('INSERT INTO meta (k, v) VALUES (?, ?)').run(`day:${day}:${k}`, String(v));
    const over = await (await call(full, '/chat', { body: ask })).json();
    assert.deepEqual([over.route, over.sources[0].u, full.AI.calls.length, full.DB.db.prepare('SELECT COUNT(*) AS n FROM chats').get().n], ['none', '/rank/', 0, 0], k);
  }
}

// ── 대학 학식: 학교 페이지 모양을 줄인 조각으로 읽는 법을 확인한다 ──
{
  const snu = `<table class="menu-table"><thead><tr><td class="title">식당</td></tr></thead><tbody>
<tr><td class="title">학생회관식당 (880-5543)</td><td class="breakfast">쇠고기채소죽 : 3,000원<br />※ 운영시간 : 08:00~10:00</td><td class="lunch">갈비탕(#) : 6,000원<br />&lt;+세미뷔페&gt;<br />그린샐러드<br />&lt;뷔페 특성상 조기품절<br />양해 부탁드립니다&gt;</td><td class="dinner">&lt;셀프코너&gt; 7,000원<br />목살필라프</td></tr>
<tr><td class="title">* 버거운버거</td><td class="breakfast">버거 : 5,000원</td><td class="lunch"></td><td class="dinner"></td></tr></tbody></table>`;
  assert.deepEqual(parseSnu(snu), [{ name: '학생회관식당', meals: [
    { label: '조식', time: '08:00~10:00', menus: [{ name: '쇠고기채소죽', price: '3,000원', dishes: [] }] },
    { label: '중식', time: '', menus: [{ name: '갈비탕', price: '6,000원', dishes: [] }, { name: '+세미뷔페', price: '', dishes: ['그린샐러드'] }] },
    { label: '석식', time: '', menus: [{ name: '셀프코너', price: '7,000원', dishes: ['목살필라프'] }] }
  ] }]);

  const kaist = `<table class="table"><thead><tr><th scope="col">조식 8:00~9:00</th><th scope="col">중식 11:20~13:30</th><th scope="col">석식 17:20~19:00</th></tr></thead><tbody><tr>
<td>*하루과일 캠페인* <br/>천원의 아침밥(1,000원) / 대학생 대상<br/>쌀밥 <br/>시래기된장국(5,6) <br/>감자스프2.5.6. <br/>(664Kcal) <br/>1043cal<br/></td>
<td><ul class="list-1st">자율코너(5,500원) <br/>"어묵국5,6<br/>고로케*케찹 5,6,9<br/>깍두기2,5,6,9,12,18"<br/>[일품:6,500원]<br/>샤브칼국수(5, 6)</ul></td>
<td>자율배식<br/>(5,500원)<br/>오므라이스(1,5,6*)<br/>일품[6,500원]<br/>부타동</td></tr></tbody></table>`;
  assert.deepEqual(parseKaist(kaist), [
    { label: '조식', time: '8:00~9:00', menus: [{ name: '', price: '', dishes: ['쌀밥', '시래기된장국', '감자스프'] }] },
    { label: '중식', time: '11:20~13:30', menus: [{ name: '자율코너', price: '5,500원', dishes: ['어묵국', '고로케&케찹', '깍두기'] }, { name: '일품', price: '6,500원', dishes: ['샤브칼국수'] }] },
    { label: '석식', time: '17:20~19:00', menus: [{ name: '자율배식', price: '5,500원', dishes: ['오므라이스'] }, { name: '일품', price: '6,500원', dishes: ['부타동'] }] }
  ]);

  const pnu = `<table><thead><tr><th scope="col">구분</th><th scope="col"><div class="day">월</div><div class="date">2026.10.26</div></th><th scope="col"><div class="day">화</div><div class="date">2026.10.27</div></th></tr></thead><tbody>
<tr><th scope="row">중식<br>11:00-14:00</th><td><ul><li><h3 class="menu-tit01 ">정식-5,000원</h3><p>월요일밥</p></li></ul></td><td><ul><li><h3 class="menu-tit01 ">정식-6,500원</h3><p>백미밥<br/>미역국<br/></p></li></ul></td></tr>
<tr><th scope="row">석식<br>17:00~18:30</th><td></td><td></td></tr></tbody></table>`;
  assert.deepEqual(parsePnu(pnu, '2026-10-27'), [{ label: '중식', time: '11:00~14:00', menus: [{ name: '정식', price: '6,500원', dishes: ['백미밥', '미역국'] }] }]);
  assert.deepEqual(parsePnu(pnu, '2026-10-30'), []);

  // 요청 검사와 학교 페이지 실패 처리(네트워크 대신 가짜 fetch)
  const env = makeEnv();
  const today = kstNow().day;
  assert.equal((await call(env, `/campus-meal?u=nope&date=${today}`, { method: 'GET' })).status, 400);
  assert.equal((await call(env, '/campus-meal?u=snu&date=1999-01-01', { method: 'GET' })).status, 400);
  const realFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response(snu);
    const res = await call(env, `/campus-meal?u=snu&date=${today}`, { method: 'GET' });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('Access-Control-Allow-Origin'), 'https://gradecal.kr');
    assert.equal((await res.json()).places[0].name, '학생회관식당');
    // 같은 화면을 거듭 불러도 학교에는 10분에 한 번만 묻는다. 한도를 넘어도 읽어 둔 것은 준다
    let hits = 0;
    globalThis.fetch = async () => { hits++; return new Response(snu); };
    const busy = { ...env, CHAT_RL: { limit: async () => ({ success: false }) } };
    assert.equal((await (await call(busy, `/campus-meal?u=snu&date=${today}`, { method: 'GET' })).json()).places[0].name, '학생회관식당');
    assert.equal((await call(busy, `/campus-meal?u=snu&date=${dayOffset(today, 1)}`, { method: 'GET' })).status, 429);
    assert.equal(hits, 0);
    globalThis.fetch = async () => new Response('', { status: 503 });
    const failed = await call(env, `/campus-meal?u=kaist&date=${today}`, { method: 'GET' });
    assert.equal(failed.status, 502);
    assert.match((await failed.json()).link, /kaist\.ac\.kr/);
  } finally {
    globalThis.fetch = realFetch;
  }
}

// ── 급식 알림: 켜고 끄기, 매일 보내기 ──
{
  const env = makeEnv(), fcm = id => `https://fcm.googleapis.com/fcm/send/${id}`, saved = async () => (await env.PUSH_KV.list()).keys.length;
  const on = (endpoint, more) => call(env, '/subscribe', { body: { subscription: { endpoint, keys: { auth: 'a', p256dh: 'b' } } }, ...more });
  for (const bad of ['https://push.test/1', 'http://fcm.googleapis.com/1', 'https://fcm.googleapis.com:8443/1', 'https://fcm.googleapis.com.evil.kr/1', 'https://evilpush.apple.com.kr/1', 'https://push.apple.com/1', 'https://127.0.0.1/', 'fcm.googleapis.com', '', null, 7, fcm('x'.repeat(1000))])
    assert.equal((await on(bad)).status, 400, String(bad));
  assert.equal(await saved(), 0);
  for (const good of [fcm('a:1'), 'https://updates.push.services.mozilla.com/wpush/v2/1', 'https://web.push.apple.com/1', 'https://wns2-ln2p.notify.windows.com/w/?token=1', 'https://jmt17.google.com/fcm/send/1']) assert.equal((await on(good)).status, 200, good);
  assert.equal(await saved(), 5);
  assert.deepEqual(JSON.parse(await env.PUSH_KV.get((await env.PUSH_KV.list()).keys[0].name)).keys, undefined, '암호화 키는 남기지 않는다');
  for (let i = 0; i < 30; i++) await on(fcm('a:1'));
  assert.equal(await saved(), 5, '같은 주소는 한 번만');
  for (let i = 0; i < 20; i++) await on(fcm(`junk${i}`));
  assert.equal(await saved(), 20, '한 사람이 하루 20곳까지');
  for (let i = 0; i < 40; i++) await on(fcm(`more${i}`), { ip: `9.9.0.${i}` });
  assert.equal(await saved(), 40, '모두 합쳐 하루 40곳까지');
  assert.equal((await on(fcm('late'), { ip: '9.9.1.1' })).status, 429);
  assert.equal((await call(env, '/unsubscribe', { body: { endpoint: fcm('a:1') } })).status, 200);
  assert.equal((await call(env, '/unsubscribe', { body: { endpoint: 'https://push.test/1' } })).status, 400);
  assert.equal(await saved(), 39);

  // 보내기: 전에 잘 간 곳부터 48곳. 끝난 구독과 한 번도 안 간 가짜는 지우고, 잠깐 멈춘 곳은 둔다
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const live = makeEnv({ VAPID_PRIVATE_KEY_JWK: JSON.stringify(await crypto.subtle.exportKey('jwk', pair.privateKey)) });
  const put = (id, ok, more) => live.PUSH_KV.put(id, JSON.stringify({ endpoint: fcm(id), ...more }), ok ? { metadata: { ok } } : undefined);
  for (let i = 0; i < 60; i++) await put(`a-junk${String(i).padStart(2, '0')}`);
  for (const [id, ok, more] of [['z-old', 1], ['z-gone', 2], ['z-denied', 3], ['z-slow', 4], ['b-first', 0, { keys: { auth: 'a' } }]]) await put(id, ok, more);
  await live.PUSH_KV.put('a-bad', JSON.stringify({ endpoint: 'https://intranet.example/' }));
  const realFetch = globalThis.fetch, asked = [];
  let now = 0, most = 0;
  globalThis.fetch = async (url, init) => {
    const id = String(url).split('/').at(-1); asked.push(id); most = Math.max(most, ++now);
    assert.equal(init.redirect, 'manual'); assert.match(init.headers.Authorization, /^vapid t=/);
    await new Promise(r => setTimeout(r, 1)); now--;
    if (id === 'z-slow') throw new Error('시간 초과');
    return new Response('', { status: id === 'z-gone' ? 410 : id === 'z-denied' || id.includes('junk') ? 403 : 201 });
  };
  try {
    const cron = async () => { const c = ctx(); await worker.scheduled({ scheduledTime: Date.UTC(2026, 0, 1, 2, 30) }, live, c); await c.done(); };
    live.DB.db.exec(`INSERT INTO meta (k, v) VALUES ('day:2020-01-01:ai:', '5'), ('day:${kstNow().day}:ai:', '7'), ('kb', '{}')`);
    await cron();
    assert.deepEqual(asked.slice(0, 4).sort(), ['z-denied', 'z-gone', 'z-old', 'z-slow'], '잘 가던 곳부터');
    assert.ok(asked.length <= 48 && most <= 6, `${asked.length}번, 한꺼번에 ${most}개`);
    assert.ok(!asked.includes(''), '모르는 주소로는 보내지 않는다');
    await cron();
    const left = (await live.PUSH_KV.list()).keys;
    assert.deepEqual(left.map(key => key.name), ['b-first', 'z-denied', 'z-old', 'z-slow']);
    assert.ok(left[0].metadata.ok > 1e12, '처음 간 때를 적어 둔다');
    assert.deepEqual(JSON.parse(await live.PUSH_KV.get('b-first')), { endpoint: fcm('b-first') });
    assert.deepEqual(live.DB.db.prepare('SELECT k FROM meta ORDER BY k').all().map(row => row.k), [`day:${kstNow().day}:ai:`, 'kb'], '지난날 한도만 지운다');
  } finally { globalThis.fetch = realFetch; }

  assert.equal((await call(env, '/vote', { method: 'GET' })).status, 404);
  assert.equal((await call(env, '/nope', { method: 'GET' })).status, 404);
  const pre = await worker.fetch(new Request('https://api.test/chat', { method: 'OPTIONS', headers: { Origin: 'http://127.0.0.1:8765' } }), env, ctx());
  assert.equal(pre.headers.get('Access-Control-Allow-Origin'), 'http://127.0.0.1:8765');
  assert.match(pre.headers.get('Access-Control-Allow-Headers'), /Authorization/);
}

// ── 학교별 파서: test/campus-*.mjs를 불러오면 그 안의 assert가 돈다 ──
for (const file of fs.readdirSync(new URL('test/', dir)).filter(name => name.startsWith('campus-'))) await import(new URL(`test/${file}`, dir));

// ── 광고 ──
await (await import(new URL('test/partner.mjs', dir))).default({
  makeEnv, call,
  assertAdminLocked: async (env, path, method) => assert.equal((await call(env, path, { method })).status, 401, `${method} ${path}`)
});
console.log('partner ok');

console.log('Worker 자체 점검 통과');
