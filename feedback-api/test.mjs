// Worker 자체 점검: node feedback-api/test.mjs (D1은 node:sqlite로, AI·Vectorize·KV는 가짜로 대신한다)
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import worker from './src/index.js';
import { cleanPath, deviceOf, isBot, kstNow, refSite, safeEqual, signToken, verifyToken, dayOffset } from './src/lib.js';
import { buildMessages, fuse, pieceOf, relay } from './src/chat.js';
import { parseKaist, parsePnu, parseSnu } from './src/campus.js';
import { cleanStudy, parseJsonLoose } from './src/study.js';

const dir = new URL('.', import.meta.url);

function fakeD1() {
  const db = new DatabaseSync(':memory:');
  db.exec(fs.readFileSync(new URL('migrations/0001_init.sql', dir), 'utf8'));
  const run = (sql, args) => /^\s*select/i.test(sql) ? { results: db.prepare(sql).all(...args) } : (db.prepare(sql).run(...args), { results: [] });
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
  const map = new Map();
  return { get: async k => map.get(k) ?? null, put: async (k, v) => void map.set(k, v), delete: async k => void map.delete(k), list: async () => ({ keys: [...map.keys()].map(name => ({ name })) }) };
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
function req(path, { method = 'POST', body, ua = CHROME, ip = '1.2.3.4', token, origin = 'https://naver1.cloud' } = {}) {
  const headers = { 'User-Agent': ua, 'CF-Connecting-IP': ip, Origin: origin };
  if (token) headers.Authorization = `Bearer ${token}`;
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
assert.equal(refSite('https://naver1.cloud/rank/'), '');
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
}

// ── 문의하기 ──
{
  const env = makeEnv();
  assert.equal((await call(env, '/contact', { body: { kind: 'bug', body: '짧' } })).status, 400);
  assert.equal((await call(env, '/contact', { body: { kind: 'bug', body: '이메일이 이상해요', email: 'nope' } })).status, 400);
  assert.equal((await call(env, '/contact', { body: { kind: 'bug', body: '미끼 칸을 채운 봇', website: 'x' } })).status, 200);
  const ok = await call(env, '/contact', { body: { kind: 'idea', body: '다크 모드가 좋아요 <b>굵게</b>', email: 'a@b.co', path: '/rank/' } });
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('Access-Control-Allow-Origin'), 'https://naver1.cloud');
  const saved = env.DB.db.prepare('SELECT kind, body, email, path FROM inquiries').all().map(r => ({ ...r }));
  assert.deepEqual(saved, [{ kind: 'idea', body: '다크 모드가 좋아요 <b>굵게</b>', email: 'a@b.co', path: '/rank/' }]);
  for (let i = 0; i < 9; i++) await call(env, '/contact', { body: { kind: 'etc', body: `여러 번 보내기 ${i}` } });
  assert.equal((await call(env, '/contact', { body: { kind: 'etc', body: '열한 번째 문의' } })).status, 429);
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
  const { token: adminToken } = await login.json();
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
}

// ── 공부자료 요약·문제 만들기 ──
{
  // 모델 답에 설명이나 코드 울타리가 붙어도 JSON만 꺼낸다
  assert.deepEqual(parseJsonLoose('여기 있어요\n```json\n{"a":1}\n```'), { a: 1 });
  assert.equal(parseJsonLoose('JSON 없음'), null);
  assert.equal(parseJsonLoose('{깨진'), null);

  // 요약: 빈 항목·긴 글은 정리하고, 요점이 없으면 실패
  const summary = cleanStudy('summary', { title: ' 광합성 ', points: ['빛에너지를 화학 에너지로 바꾼다', '', 3, 'x'.repeat(400)], terms: [{ term: '엽록체', meaning: '광합성이 일어나는 곳' }, { term: '', meaning: '빈 용어' }] });
  assert.equal(summary.title, '광합성');
  assert.deepEqual(summary.points.map(p => p.length), [17, 300]);
  assert.deepEqual(summary.terms, [{ term: '엽록체', meaning: '광합성이 일어나는 곳' }]);
  assert.equal(cleanStudy('summary', { points: [] }), null);
  assert.equal(cleanStudy('summary', null), null);

  // 문제: 정답은 보기 문장으로 받아 번호로 바꾸고, 보기 순서를 섞어도 정답 번호가 맞아야 한다
  const quiz = cleanStudy('quiz', { questions: [
    { q: '광합성이 일어나는 곳은?', choices: ['엽록체', '미토콘드리아', '핵', '리보솜'], answer: '엽록체', why: '엽록체에 엽록소가 있다.' },
    { q: '보기가 셋', choices: ['a', 'b', 'c'], answer: 'a' },
    { q: '정답이 보기에 없음', choices: ['a', 'b', 'c', 'd'], answer: 'e' },
    { q: '보기 중복', choices: ['a', 'a', 'c', 'd'], answer: 'a' },
    { q: '', choices: ['a', 'b', 'c', 'd'], answer: 'a' }
  ] });
  assert.equal(quiz.questions.length, 1);
  const [first] = quiz.questions;
  assert.equal(first.choices[first.answer], '엽록체');
  assert.deepEqual([...first.choices].sort(), ['리보솜', '미토콘드리아', '엽록체', '핵']);
  // 정답 위치가 한쪽으로 쏠리지 않는다(200번 섞으면 네 자리 모두 나온다)
  const spots = new Set(Array.from({ length: 200 }, () => cleanStudy('quiz', { questions: [{ q: 'q', choices: ['a', 'b', 'c', 'd'], answer: 'a' }] }).questions[0].answer));
  assert.equal(spots.size, 4);
  assert.equal(cleanStudy('quiz', { questions: 'x' }), null);

  const MATERIAL = '광합성은 식물이 빛에너지를 이용해 이산화탄소와 물로 포도당을 만드는 과정이다. 엽록체에서 일어나며 산소가 부산물로 나온다. '.repeat(2);
  const reply = JSON.stringify({ questions: [{ q: '광합성의 부산물은?', choices: ['산소', '질소', '수소', '헬륨'], answer: '산소', why: '물이 분해되며 산소가 나온다.' }] });
  const env = makeEnv({ AI: { calls: [], async run(model, input) { this.calls.push({ model, input }); return { response: '```json\n' + reply + '\n```' }; } } });
  const res = await call(env, '/study', { body: { mode: 'quiz', text: MATERIAL, path: '/study/' } });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.mode, 'quiz');
  assert.equal(body.questions[0].choices[body.questions[0].answer], '산소');
  // 자료는 시스템 지시와 나뉘어 사용자 메시지로만 간다
  const sent = env.AI.calls[0].input.messages;
  assert.equal(sent[0].role, 'system');
  assert.ok(sent[1].content.includes('광합성은 식물이'));
  // 통계에는 종류만 남고 자료는 어디에도 저장하지 않는다
  assert.deepEqual(env.DB.db.prepare('SELECT type, path FROM events').all().map(r => ({ ...r })), [{ type: 'study', path: '/study/' }]);
  assert.equal(env.DB.db.prepare('SELECT COUNT(*) AS n FROM chats').get().n, 0);

  // 응답 모양이 OpenAI식(choices)이어도 읽는다. 첫 모델이 이상한 답을 내면 다음 모델로
  const second = makeEnv({ AI: { calls: [], async run(model) { this.calls.push(model); return this.calls.length === 1 ? { response: '모르겠어요' } : { choices: [{ message: { content: JSON.stringify({ title: 't', points: ['요점'], terms: [] }) } }] }; } } });
  const summed = await (await call(second, '/study', { body: { mode: 'summary', text: MATERIAL } })).json();
  assert.deepEqual(summed, { mode: 'summary', title: 't', points: ['요점'], terms: [] });
  assert.equal(second.AI.calls.length, 2);

  // 잘못된 요청과 모델 실패
  assert.equal((await call(env, '/study', { body: { mode: 'quiz', text: '짧아요' } })).status, 400);
  assert.equal((await call(env, '/study', { body: { mode: 'essay', text: MATERIAL } })).status, 400);
  assert.equal((await call(env, '/study', { body: 'not json' })).status, 400);
  const down = makeEnv({ AI: { async run() { throw new Error('4006: daily free allocation used'); } } });
  const failed = await call(down, '/study', { body: { mode: 'summary', text: MATERIAL } });
  assert.equal(failed.status, 503);
  assert.match((await failed.json()).error, /잠시 후/);
  // 모델이 형식을 조금 어겨도 살린다: 앞뒤 설명 속 중괄호, 배열만 낸 답, 정답을 번호·①·마침표로 쓴 답, 보기 앞 번호
  assert.deepEqual(parseJsonLoose('형식 {예시}입니다. {"a":{"b":1}} 끝'), { a: { b: 1 } });
  assert.deepEqual(cleanStudy('quiz', parseJsonLoose('[{"q":"q","choices":["a","b","c","d"],"answer":"a"}]')).questions.length, 1);
  const forms = [['2', '나'], [2, '나'], ['②', '나'], ['2번', '나'], ['나.', '나'], ['② 나', '나']];
  for (const [answer, want] of forms) {
    const got = cleanStudy('quiz', { questions: [{ q: 'q', choices: ['가', '나', '다', '라'], answer }] });
    assert.equal(got?.questions[0].choices[got.questions[0].answer], want, String(answer));
  }
  assert.equal(cleanStudy('quiz', { questions: [{ q: 'q', choices: ['가', '나', '다', '라'], answer: 0 }] }), null);
  const numbered = cleanStudy('quiz', { questions: [{ q: 'q', choices: ['① 엽록체', '② 핵', '③ 리보솜', '④ 액포'], answer: '① 엽록체' }] }).questions[0];
  assert.deepEqual([...numbered.choices].sort(), ['리보솜', '액포', '엽록체', '핵']);
  assert.equal(numbered.choices[numbered.answer], '엽록체');
  assert.deepEqual([...cleanStudy('quiz', { questions: [{ q: 'q', choices: ['1. 가', '2) 나', '(3) 다', 'D. 라'], answer: '가' }] }).questions[0].choices].sort(), ['가', '나', '다', '라']);

  // 다른 사이트에서 부르면 AI를 돌리지 않는다(무료 한도 보호)
  const guarded = makeEnv({ AI: { calls: [], async run() { this.calls.push(1); return { response: reply }; } } });
  assert.equal((await call(guarded, '/study', { body: { mode: 'quiz', text: MATERIAL }, origin: 'https://evil.example' })).status, 403);
  assert.equal(guarded.AI.calls.length, 0);
  // 하루 전체 한도를 넘으면 AI를 돌리지 않는다
  const capped = makeEnv({ STUDY_DAILY: '2', AI: { calls: [], async run() { this.calls.push(1); return { response: reply }; } } });
  for (let i = 0; i < 2; i++) assert.equal((await call(capped, '/study', { body: { mode: 'quiz', text: MATERIAL } })).status, 200);
  const over = await call(capped, '/study', { body: { mode: 'quiz', text: MATERIAL } });
  assert.equal(over.status, 503);
  assert.match((await over.json()).error, /내일/);
  assert.equal(capped.AI.calls.length, 2);
  // 추적 안 함(GPC·DNT)이면 통계에 남기지 않는다
  const quiet = makeEnv({ AI: { async run() { return { response: reply }; } } });
  const c = ctx();
  await worker.fetch(new Request('https://api.test/study', { method: 'POST', headers: { 'User-Agent': CHROME, 'CF-Connecting-IP': '1.2.3.4', Origin: 'https://naver1.cloud', 'Sec-GPC': '1' }, body: JSON.stringify({ mode: 'quiz', text: MATERIAL }) }), quiet, c);
  await c.done();
  assert.equal(quiet.DB.db.prepare('SELECT COUNT(*) AS n FROM events').get().n, 0);
  // 첫 모델이 멈추면 정해진 시간 뒤 다음 모델로
  const hung = makeEnv({ STUDY_TIMEOUT_MS: '30', AI: { calls: [], async run(model) { this.calls.push(model); if (this.calls.length === 1) return new Promise(() => {}); return { response: reply }; } } });
  assert.equal((await call(hung, '/study', { body: { mode: 'quiz', text: MATERIAL } })).status, 200);
  assert.equal(hung.AI.calls.length, 2);

  // 너무 긴 자료는 6000자까지만 보낸다
  const long = makeEnv({ AI: { calls: [], async run(model, input) { this.calls.push(input); return { response: reply }; } } });
  await call(long, '/study', { body: { mode: 'quiz', text: '가'.repeat(9000) } });
  assert.equal(long.AI.calls[0].messages[1].content.match(/가/g).length, 6000);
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
    assert.equal(res.headers.get('Access-Control-Allow-Origin'), 'https://naver1.cloud');
    assert.equal((await res.json()).places[0].name, '학생회관식당');
    globalThis.fetch = async () => new Response('', { status: 503 });
    const failed = await call(env, `/campus-meal?u=kaist&date=${today}`, { method: 'GET' });
    assert.equal(failed.status, 502);
    assert.match((await failed.json()).link, /kaist\.ac\.kr/);
  } finally {
    globalThis.fetch = realFetch;
  }
}

// ── 기존 기능(좋아요·푸시 구독)은 그대로 ──
{
  const env = makeEnv();
  assert.deepEqual(await (await call(env, '/vote', { method: 'GET' })).json(), { likes: 0, dislikes: 0 });
  assert.deepEqual(await (await call(env, '/vote', { body: { type: 'like', previous: null } })).json(), { likes: 1, dislikes: 0 });
  assert.equal((await call(env, '/subscribe', { body: { subscription: { endpoint: 'https://push.test/1' } } })).status, 200);
  assert.equal((await env.PUSH_KV.list()).keys.length, 1);
  assert.equal((await call(env, '/nope', { method: 'GET' })).status, 404);
  const pre = await worker.fetch(new Request('https://api.test/chat', { method: 'OPTIONS', headers: { Origin: 'http://127.0.0.1:8765' } }), env, ctx());
  assert.equal(pre.headers.get('Access-Control-Allow-Origin'), 'http://127.0.0.1:8765');
  assert.match(pre.headers.get('Access-Control-Allow-Headers'), /Authorization/);
}

// ── 학교별 파서: test/campus-*.mjs를 불러오면 그 안의 assert가 돈다 ──
for (const file of fs.readdirSync(new URL('test/', dir)).filter(name => name.startsWith('campus-'))) await import(new URL(`test/${file}`, dir));

console.log('Worker 자체 점검 통과');
