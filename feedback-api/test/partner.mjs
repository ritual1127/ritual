// 광고: 사이트 주인 확인(속이려는 경우까지), 신청, AI 심사, 관리자 승인, 결과 메일, 매일 다시 보기. test.mjs가 불러서 돌린다.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { codeOf, headMetas, readSite, siteOf, visibleText } from '../src/partner-site.js';
import { CONSENT, dailyPartner } from '../src/partner.js';
import { CHECKS, rules } from '../src/partner-review.js';
import { resultMail } from '../src/mail.js';
import { PARTS, adEnd, articleHtml, cleanPost, daysLeft } from '../../partner/article.js';

Uint8Array.prototype.toBase64 ??= function () { return Buffer.from(this).toString('base64'); }; // Workers에는 있고 Node 24에는 아직 없다

const KEY = 'a'.repeat(32), OTHER = 'b'.repeat(32), HOST = 'shop.example.kr', HOME = `https://${HOST}/`;
const POST = {
  name: '하루플랜', text: '남은 공부를 하루씩 나눠 줘요', where: ['웹'], price: ['무료'], join: ['가입 없이'],
  about: '시험 날짜와 공부할 분량을 적으면 하루에 얼마나 하면 되는지 나눠 주는 플래너예요.', what: '분량 나누기: 남은 날에 맞춰 자동으로 나눠요', how: '시험 날짜를 적고 과목을 골라요', shots: [{ w: 1280, h: 720, alt: '첫 화면' }],
};
const WEBP = new Uint8Array([...'RIFF0000WEBPVP8 '].map(c => c.charCodeAt(0)));

export default async function ({ makeEnv, call, assertAdminLocked }) {
  const realFetch = globalThis.fetch;
  let web = {}, asked = []; // 가짜 인터넷: 주소 → 글 | Response를 만드는 함수
  globalThis.fetch = async (input, init = {}) => {
    const url = String(input?.url || input), page = web[url];
    asked.push({ url, init });
    if (page === undefined) return new Response('없음', { status: 404 });
    return typeof page === 'function' ? page(init) : new Response(page, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  };
  const move = to => () => new Response(null, { status: 302, headers: { Location: to } });
  const dns = (host, ...answers) => { web[`https://cloudflare-dns.com/dns-query?name=_gradecal-verify.${host}&type=TXT`] = () => Response.json({ Status: 0, Answer: answers }); };
  try {
    // ── 받을 수 있는 주소 ──
    for (const bad of ['http://a.kr/', 'https://127.0.0.1/', 'https://2130706433/', 'https://0x7f.1/', 'https://[::1]/', 'https://localhost/', 'https://a.local/', 'https://metadata.google.internal/', 'https://a.kr:8443/', 'https://u:p@a.kr/', 'https://a/', 'https://a.kr./', 'javascript:alert(1)', 'ftp://a.kr/', '', null, `https://a.kr/${'x'.repeat(300)}`]) assert.equal(siteOf(bad), null, String(bad));
    assert.deepEqual(siteOf(' https://www.A.kr/x?y=1#z '), { url: 'https://www.a.kr/x?y=1', host: 'a.kr', root: 'https://www.a.kr/' });
    assert.equal(siteOf('https://한글.kr/').host, 'xn--bj0bj06e.kr');

    // ── 주인 확인 ──
    const site = siteOf(HOME), code = await codeOf(HOST, KEY), tag = `<meta name="gradecal-verify" content="${code}">`;
    const page = (head, body = '') => `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>하루플랜</title>${head}</head><body>${body}</body></html>`;
    const how = async (html, more = {}) => { web = { [HOME]: html, ...more }; return (await readSite(site, KEY)).how; };
    assert.notEqual(code, await codeOf('b.kr', KEY)); assert.notEqual(code, await codeOf(HOST, OTHER));
    for (const good of [tag, `<META CONTENT='${code}' NAME='gradecal-verify' />`, `<meta name=gradecal-verify content=${code}>`, `<meta\n  name="gradecal-verify"\n  content=" ${code} "\n>`, `<style>a>b{}</style><script>if (a < b) "</head>"</script><!-- <body> -->${tag}`, `<link rel="icon" href="a>b">${tag}`])
      assert.equal(await how(page(good)), 'meta', good);
    assert.equal(await how(`<meta charset="utf-8">${tag}<h1>head를 안 쓴 화면</h1>`), 'meta');
    for (const [why, html] of Object.entries({
      '본문에 적은 글': page('', tag), '주석': page(`<!-- ${tag} -->`), '안 닫힌 주석': page(`<!-- ${tag}`), '스크립트 안': page(`<script>const x = '${tag}'</script>`), '제목 안': page('').replace('하루플랜', tag),
      '숨긴 틀': page(`<template>${tag}</template>`), '글칸 안': page(`<textarea>${tag}</textarea>`), 'noscript 안': page(`<noscript>${tag}</noscript>`),
      '다른 태그의 속성': page(`<meta name="description" content='${tag}'>`), '글로 바꿔 적은 태그': page(tag.replace('<', '&lt;')), 'head가 끝난 뒤': page('').replace('</head>', `</head>${tag}`), 'div 뒤': `<div>글</div>${tag}`,
      '다른 이름': page(tag.replace('gradecal-verify', 'gradecal-verify2')), '남의 코드': page(tag.replace(code, await codeOf(HOST, OTHER))), '다른 사이트의 코드': page(tag.replace(code, await codeOf('b.kr', KEY))), '코드 일부': page(tag.replace(code, code.slice(0, 20))), '빈 화면': '',
    })) assert.equal(await how(html), '', why);
    // 따옴표가 어긋난 화면: 브라우저가 속성 안의 글로 보는 것은 태그가 아니다. 끝나지 않은 태그를 만나면 거기서 멈춘다
    for (const [why, head] of Object.entries({
      '따옴표가 하나 더 붙은 태그 뒤': `<link href="/a.css""><meta name="description" content="x>${tag}">`, '이름 없이 =로 시작하는 태그 뒤': `<link ="x><meta content=">${tag}" name="description">`,
      '작은따옴표가 섞인 값 뒤': `<meta name=author content=Kim's><meta name="description" content="'>${tag}">`, '닫는 태그에 글자가 붙은 제목 뒤': `<title>하나</title x><meta name="description" content="</title>${tag}">`,
      '겹친 틀 안': `<template><template></template>${tag}</template>`, '글칸 뒤(본문으로 넘어간 자리)': `<textarea></textarea>${tag}`,
    })) assert.equal(await how(page(head)), '', why);
    assert.equal(await how(`<!doctype html><head><meta name="description" content="${'가'.repeat(400_000)}>${tag}">`), '', '아주 긴 속성 안에서 잘린 화면');
    for (const good of [`<link rel="icon" href="/a.ico"">${tag}`, `<!-->${tag}`, `<!-- a --!>${tag}`, `<meta name="a" content="b"></meta>${tag}`, `<?xml version="1.0"?>${tag}`, `<meta name='gradecal-verify'content='${code}'>`, `<script>"<!-- </title> <meta>"</script >${tag}`]) assert.equal(await how(page(good)), 'meta', good);
    // HTML로 보낸 화면만 본다. 검색 결과(JSON)나 올려 둔 글 파일에는 남이 적은 글이 그대로 들어갈 수 있다
    const typed = type => () => new Response(page(tag), { headers: type ? { 'Content-Type': type } : {} });
    for (const type of ['application/json', 'text/plain; charset=utf-8', 'image/svg+xml', 'text/html-x', '']) assert.equal(await how(typed(type)), '', type);
    for (const type of ['Text/HTML;charset=UTF-8', 'application/xhtml+xml']) assert.equal(await how(typed(type)), 'meta', type);
    // 글자 인코딩: 화면이 정한 대로 읽는다. 아니면 금지어가 깨져 안 보이거나, 남이 적은 글자가 태그로 읽힌다
    const ascii = text => [...text].map(c => c.charCodeAt(0)), wide = text => [...text].flatMap(c => [c.charCodeAt(0) & 255, c.charCodeAt(0) >> 8]), bytes = (list, type = 'text/html') => () => new Response(new Uint8Array(list), { headers: { 'Content-Type': type } });
    const casino = [0xC4, 0xAB, 0xC1, 0xF6, 0xB3, 0xEB]; // 카지노(EUC-KR)
    for (const [head, type] of [['<meta charset="euc-kr">', 'text/html'], ['<meta http-equiv="Content-Type" content="text/html; charset=euc-kr">', 'text/html'], ['', 'text/html; charset=EUC-KR']]) {
      assert.equal(await how(bytes([...ascii(`<html><head>${head}${tag}<title>`), ...casino, ...ascii('</title></head><body>'), ...casino, ...ascii('</body></html>')], type)), 'meta');
      const { title, text } = await readSite(site, KEY); assert.deepEqual([title, text], ['카지노', '카지노']);
    }
    assert.equal(await how(bytes([...ascii(`<meta name="description" content="charset=euc-kr">${tag}<title>`), ...new TextEncoder().encode('한글</title>')])), 'meta'); assert.equal((await readSite(site, KEY)).title, '한글'); // 글로 적힌 charset은 세지 않는다
    for (const type of ['text/html', 'text/html; charset=utf-16le']) assert.equal(await how(bytes([0xFF, 0xFE, ...wide('<html><head><title>'), ...ascii(`${tag}  `.slice(0, Math.ceil(tag.length / 2) * 2)), ...wide('</title></head>')], type)), '', type);
    // 일부러 느리게 만든 화면도 금방 읽는다
    for (const junk of ['<a ', '<', '<!--', '<title ', '<script>', '</', '<a b="', "<meta a='", '= ', '<svg><style>', '<!']) { const slow = junk.repeat(200_000 / junk.length), from = performance.now(); headMetas(slow); visibleText(slow); await how(slow); assert.ok(performance.now() - from < 400, `${junk} ${Math.round(performance.now() - from)}ms`); }
    // 넘겨주기: www가 붙고 빠지는 것과 같은 사이트 안에서만 따라간다
    const www = `https://www.${HOST}/`;
    assert.equal(await how(move(www), { [www]: move('/ko/'), [`${www}ko/`]: page(tag) }), 'meta');
    assert.equal(await how(move('https://evil.kr/'), { 'https://evil.kr/': page(tag) }), '');
    assert.equal((await readSite(site, KEY)).why, 'moved evil.kr');
    assert.equal(await how(move(`http://${HOST}/`), { [`http://${HOST}/`]: page(tag) }), '');
    assert.equal((await readSite(site, KEY)).why, 'moved ');
    assert.equal(await how(move('https://127.0.0.1/')), ''); assert.equal(await how(move(HOME)), ''); // 내부 주소, 제자리 돌기
    // 광고할 화면이나 첫 화면 어느 쪽에 있어도 된다. 둘 다 없으면 아니다
    const inner = siteOf(`${HOME}app/`);
    web = { [`${HOME}app/`]: page(''), [HOME]: page(tag) }; assert.equal((await readSite(inner, KEY)).how, 'meta');
    web = { [`${HOME}app/`]: page(tag) }; assert.equal((await readSite(inner, KEY)).how, 'meta');
    // 아주 큰 화면, 꺼진 사이트, 오류 화면
    let pulled = 0; // 끝없이 내려보내는 사이트는 정해 둔 만큼만 읽고 끊는다
    assert.equal(await how(() => new Response(new ReadableStream({ pull(c) { c.enqueue(new Uint8Array(65536).fill(97)); pulled += 65536; } }))), ''); assert.ok(pulled < 1_400_000, `${pulled}바이트`);
    assert.equal(await how(page(tag, '글 '.repeat(400_000))), 'meta');
    assert.equal(await how(() => { throw new DOMException('timeout', 'TimeoutError'); }), ''); assert.equal((await readSite(site, KEY)).why, 'down');
    assert.equal(await how(() => new Response(page(tag), { status: 500 })), ''); assert.equal((await readSite(site, KEY)).why, 'status 500');
    // 파일: 내용이 코드와 똑같아야 한다(없는 주소에 첫 화면을 주는 사이트는 통과하지 않는다)
    const file = `${HOME}gradecal-verify.txt`;
    assert.equal(await how(page(''), { [file]: `\uFEFF${code}\r\n` }), 'file');
    assert.equal(await how(page(''), { [file]: page('', code) }), ''); assert.equal(await how(page(''), { [file]: move('https://evil.kr/a.txt'), 'https://evil.kr/a.txt': code }), '');
    assert.equal(await how(page(''), { [file]: move(`https://www.${HOST}/gradecal-verify.txt`), [`https://www.${HOST}/gradecal-verify.txt`]: code }), 'file');
    assert.equal(await how(page(''), { [file]: move('/files/gradecal-verify.txt'), [`${HOME}files/gradecal-verify.txt`]: code }), ''); // 방문자가 올린 파일로 넘어가면 주인이 아니다
    // DNS: 따옴표와 나뉜 글자를 이어 읽고, 다른 이름으로 넘어간(CNAME) 답은 세지 않는다
    web = {}; dns(HOST, { name: `_gradecal-verify.${HOST}`, type: 16, data: `"${code.slice(0, 10)}" "${code.slice(10)}"` }); assert.equal((await readSite(site, KEY)).how, 'dns');
    web = {}; dns(HOST, { name: `_gradecal-verify.${HOST}`, type: 5, data: 'evil.kr.' }, { name: 'evil.kr', type: 16, data: `"${code}"` }); assert.equal((await readSite(site, KEY)).how, '');
    assert.equal(headMetas('<head><meta name="a" content="1"><meta property=\'b\' content="2>3"></head><meta name="c">').length, 2);
    assert.equal(visibleText('<head><title>x</title></head><style>a{}</style><p>안녕&amp;<b>하세요</b></p><script>1</script>'), '안녕& 하세요');

    // ── 신청 ──
    const env = makeEnv(), say = {}; // say: AI가 할 판정
    env.AI.run = async (model, input) => { env.AI.calls.push(input); if (say.fail) throw new Error('4006'); return { choices: [{ message: { content: JSON.stringify(Object.fromEntries([['seen', '사진 1: 첫 화면'], ...Object.keys(CHECKS).map(key => [key, say[key] || { r: 'ok', why: '' }])])) } }] }; };
    const login = async e => (await (await call(e, '/admin/login', { body: { pin: '2468' } })).json()).token;
    const token = await login(env), admin = (path, options = {}, e = env) => call(e, `/admin/partner${path}`, { token, ...options });
    let turn = 0; // 1분 한도는 여기서 보지 않으니 보내는 곳을 바꿔 준다
    const send = async ({ data = {}, photos = {}, headers = {}, e = env, ip } = {}) => {
      const form = new FormData();
      form.set('data', JSON.stringify({ url: HOME, key: KEY, email: 'me@example.kr', consent: CONSENT, post: POST, ...data }));
      for (const [name, bytes] of Object.entries({ pc: WEBP, m: WEBP, 0: WEBP, ...photos })) if (bytes) form.set(name, new Blob([bytes]), name);
      const packed = new Response(form), body = await packed.arrayBuffer();
      const res = await call(e, '/partner/apply', { raw: { body, headers: { 'Content-Type': packed.headers.get('Content-Type'), 'Content-Length': String(body.byteLength), ...headers } }, ip: ip || `9.9.${turn >> 8}.${turn++ & 255}` });
      return { status: res.status, ...await res.json() };
    };
    const rows = (e = env) => e.DB.db.prepare('SELECT * FROM partners ORDER BY at').all(), stored = async (e = env) => (await e.FEEDBACK_KV.list()).keys.length;
    const post = (what, body, e = env) => call(e, `/partner/${what}`, { body: { key: KEY, ...body } });

    web = { [HOME]: page('') };
    assert.deepEqual(await (await post('check', { url: HOME })).json(), { how: '', why: 'missing' }); // 확인 전에는 남의 사이트 내용을 돌려주지 않는다
    assert.equal((await send()).status, 403); assert.equal(rows().length, 0);
    web = { [HOME]: page(`${tag}<meta property="og:image" content="/og.png"><meta name="description" content="하루씩 나눠 주는 플래너">`, '하루플랜 시험 날짜 입력 과목 추가 오늘 할 일 남은 분량 다시 나누기 시작하기'), [`${HOME}og.png`]: () => new Response(WEBP, { headers: { 'Content-Type': 'image/png' } }) };
    assert.deepEqual(await (await post('check', { url: HOME })).json(), { how: 'meta', title: '하루플랜', desc: '하루씩 나눠 주는 플래너', image: true });
    assert.equal((await post('image', { url: HOME })).headers.get('Content-Type'), 'image/png');
    for (const to of ['http://10.0.0.1:8080/', 'https://localhost/x.png']) { web[`${HOME}og.png`] = move(to); asked = []; assert.equal((await post('image', { url: HOME })).status, 404); assert.ok(!asked.some(({ url }) => url === to), to); } // 대표 사진도 공개된 https 주소로만 따라간다
    web[`${HOME}og.png`] = move('https://cdn.example.net/og.png'); web['https://cdn.example.net/og.png'] = () => new Response(WEBP, { headers: { 'Content-Type': 'image/webp' } }); assert.equal((await post('image', { url: HOME })).status, 200);
    assert.equal((await post('check', { url: 'http://a.kr' })).status, 400); assert.equal((await post('check', { url: HOME, key: 'x' })).status, 400);

    for (const [step, bad] of [['send', { data: { consent: '' } }], ['send', { data: { email: 'a@b' } }], ['send', { data: { email: 'a@b.kr>\r\nBcc: c@d.kr' } }], ['site', { data: { url: 'https://10.0.0.1/' } }], ['site', { data: { key: 'zz' } }], ['post', { data: { post: { ...POST, about: '' } } }], ['post', { data: { post: { ...POST, name: '가'.repeat(17) } } }], ['post', { data: { post: { ...POST, price: ['유료'] } } }],
      ['photo', { photos: { pc: null } }], ['photo', { photos: { 0: null } }], ['photo', { photos: { m: new TextEncoder().encode('<svg onload=alert(1)>') } }], ['photo', { photos: { m: new Uint8Array(700_001) } }], ['photo', { headers: { 'Content-Length': '9000000' } }]])
      assert.equal((await send(bad)).step, step, JSON.stringify(bad).slice(0, 80));
    assert.equal((await send({ data: { website: 'x' } })).status, 'wait'); assert.equal(rows().length, 0); assert.equal(await stored(), 0); assert.equal(env.AI.calls.length, 0); // 미끼 칸

    const first = await send({ photos: { m: new Uint8Array([...WEBP, 1]), 0: new Uint8Array([...WEBP, 2]) } }); assert.equal(first.status, 'wait'); assert.equal(await stored(), 3);
    assert.equal(env.AI.calls.at(-1).messages[1].content.filter(part => part.type === 'image_url').length, 3);
    const pictures = env.AI.calls.at(-1).messages[1].content.filter(part => part.type === 'image_url').map(part => [...Buffer.from(part.image_url.url.split(',')[1], 'base64')].slice(WEBP.length));
    assert.deepEqual(pictures, [[], [1], [2]]); // PC, 휴대폰, 화면 사진 차례. 관리자 화면에서 '사진 2'라고 하면 두 번째 사진이어야 한다
    assert.equal(rows()[0].email, 'me@example.kr'); assert.equal(rows()[0].consent, CONSENT); assert.ok(!JSON.stringify(rows()).includes(KEY)); // 열쇠는 해시로만 남는다
    // 승인 전에는 어디에도 보이지 않는다
    const get = path => call(env, `/partner${path}`, { method: 'GET' });
    assert.deepEqual((await (await get('')).json()).items, []); assert.equal((await get(`/${first.id}`)).status, 404); assert.equal((await get(`/${first.id}/pc`)).status, 404);
    for (const path of ['', `/${first.id}`, `/${first.id}/pc`, `/${first.id}/mail`, '/mail']) for (const method of ['GET', 'POST', 'DELETE']) await assertAdminLocked(env, `/admin/partner${path}`, method);
    assert.equal((await admin(`/${first.id}/pc`, { method: 'GET' })).headers.get('Content-Type'), 'image/webp');

    // AI가 no를 주면 고칠 점과 함께 돌아오고, 사람에게 다시 봐 달라고 할 수 있다. 다시 보내면 앞의 것은 지워진다
    say.honest = { r: 'no', why: '근거 없는 말이 있어요.' };
    const second = await send(); assert.deepEqual([second.status, second.why], ['fix', ['근거 없는 말이 있어요.']]); assert.equal(rows().length, 1); assert.equal(await stored(), 3);
    assert.equal((await post('ask', { id: second.id, key: OTHER })).status, 404);
    // 고칠 때 보냈던 글과 사진을 돌려받는 것도 신청한 브라우저만 된다
    assert.equal((await post('photo', { id: second.id, name: 'pc' })).headers.get('Content-Type'), 'image/webp'); assert.equal((await post('photo', { id: second.id, name: 'pc', key: OTHER })).status, 404); assert.equal((await post('photo', { id: second.id, name: '../likes' })).status, 404);
    assert.equal((await (await post('mine', {})).json()).items[0].post.about, POST.about); assert.deepEqual((await (await post('mine', { key: OTHER })).json()).items, []);
    assert.equal((await (await post('ask', { id: second.id })).json()).items[0].status, 'wait');
    assert.equal((await admin(`/${second.id}`, { body: { status: 'fix' } })).status, 400); // 고칠 점은 꼭 적는다
    await admin(`/${second.id}`, { body: { status: 'fix', note: '사진을 바꿔 주세요.' } });
    const mine = (await (await post('ask', { id: second.id })).json()).items[0]; assert.deepEqual([mine.status, mine.why], ['fix', ['사진을 바꿔 주세요.']]); // 사람이 정한 것은 그대로
    delete say.honest;
    // 규칙에 걸리면 AI가 뭐라고 하든 돌려보낸다. AI가 답하지 못하면 사람이 처음부터 본다
    assert.equal((await send({ data: { post: { ...POST, about: `${POST.about} 업계 1위예요.` } } })).status, 'fix');
    say.fail = true; assert.equal((await send()).status, 'wait'); assert.equal(rows()[0].ai, null); delete say.fail;

    // ── 승인 ──
    const live = rows()[0].id;
    assert.deepEqual(await (await admin(`/${live}`, { body: { status: 'live' } })).json(), { ok: true });
    const list = await get(''); assert.match(list.headers.get('Cache-Control'), /max-age=300/); assert.deepEqual((await list.json()).items.map(ad => [ad.id, ad.name, ad.url]), [[live, '하루플랜', HOME]]);
    const shown = await get(`/${live}/pc`); assert.deepEqual([shown.status, shown.headers.get('Content-Type'), shown.headers.get('X-Content-Type-Options')], [200, 'image/webp', 'nosniff']);
    assert.equal((await get(`/${live}/9`)).status, 404); assert.equal((await get(`/${live}/likes`)).status, 404);
    const open = await (await get(`/${live}`)).json(); assert.equal(open.post.about, POST.about); assert.ok(!/me@example|owner|consent/.test(JSON.stringify(open)));
    // 고쳐서 다시 보내도 새 것을 실을 때까지는 먼저 것이 나온다
    const renew = await send({ data: { post: { ...POST, text: '새 한 줄 소개' } } }); assert.equal((await (await get('')).json()).items[0].id, live); assert.equal(rows().length, 2);
    await admin(`/${renew.id}`, { body: { status: 'live' } }); assert.deepEqual((await (await get('')).json()).items.map(ad => ad.text), ['새 한 줄 소개']); assert.equal(await stored(), 3);
    // 한 주소에 서비스가 둘이면(github.io/a/, /b/) 서로 지우지 않는다
    const [one, two] = [await send({ data: { url: `${HOME}a/` } }), await send({ data: { url: `${HOME}b/` } })]; assert.equal(rows().length, 3);
    for (const { id } of [one, two]) await admin(`/${id}`, { body: { status: 'live' } }); assert.equal((await (await get('')).json()).items.length, 3);
    for (const { id } of [one, two]) await post('stop', { id });
    // 신청한 브라우저에서만 내릴 수 있고, 내리면 사진까지 사라진다
    assert.equal((await post('stop', { id: renew.id, key: OTHER })).status, 404); assert.equal(rows().length, 1);
    assert.deepEqual((await (await post('stop', { id: renew.id })).json()).items, []); assert.equal(rows().length, 0); assert.equal(await stored(), 0);

    // 하루 한도: 한 사이트 여덟 번, 한 사람 여덟 번(주소를 바꿔 가며 보내도), 모두 예순 번. 한꺼번에 보내도 넘지 못한다
    const busy = makeEnv(); busy.AI.run = env.AI.run;
    for (let i = 0; i < 8; i++) assert.equal((await send({ e: busy })).status, 'wait'); assert.equal((await send({ e: busy })).status, 429); assert.equal(rows(busy).length, 1);
    const sites = Object.fromEntries(await Promise.all([...Array(70).keys()].map(async i => { const host = `s${i}.example.kr`; return [`https://${host}/`, page(`<meta name="gradecal-verify" content="${await codeOf(host, KEY)}">`)]; }))), tried = async (e, count, ip) => (await Promise.all([...Array(count).keys()].map(i => send({ e, ip, data: { url: `https://s${i}.example.kr/` } })))).filter(r => r.status === 'wait').length;
    web = { ...web, ...sites };
    assert.equal(await tried(makeEnv({ AI: busy.AI }), 12, '7.7.7.7'), 8);
    const full = makeEnv({ AI: busy.AI }), asks = env.AI.calls.length; assert.equal(await tried(full, 70), 60); assert.equal(env.AI.calls.length - asks, 60); assert.equal(await stored(full), 180);
    assert.ok(full.DB.db.prepare(`SELECT vid FROM events WHERE type = 'ad'`).all().every(({ vid }) => /^[0-9a-f]{16}$/.test(vid))); // IP는 그대로 남지 않는다
    const drafts = makeEnv({ AI: { run: async () => ({ choices: [{ message: { content: JSON.stringify({ name: '하루플랜', text: '한 줄' }) } }] }) } }), made = await Promise.all([...Array(30).keys()].map(() => post('draft', { url: HOME }, drafts))); assert.equal(made.filter(r => r.status === 200).length, 5);

    // ── 메일: 열쇠가 있으면 승인할 때 자동으로, 수동으로 바꾸면 누를 때만 ──
    const post2 = makeEnv({ RESEND_KEY: 're_test' }); post2.AI.run = env.AI.run; const token2 = await login(post2), admin2 = (path, options) => admin(path, { token: token2, ...options }, post2);
    const mails = [], RESEND = 'https://api.resend.com/emails', inbox = init => { mails.push({ ...JSON.parse(init.body), headers: init.headers }); return Response.json({ id: 'x' }); }; web[RESEND] = inbox;
    const evil = await send({ e: post2, data: { post: { ...POST, name: '<b>플랜</b>&"' } } });
    assert.match(mails[0].subject, /^\[광고 신청\] <b>플랜<\/b>&", 내일 \d\d:\d\d까지/); assert.deepEqual(mails[0].to, ['smilepea@naver.com']);
    assert.deepEqual(await (await admin2(`/${evil.id}`, { body: { status: 'live' } })).json(), { ok: true, mail: 'sent' });
    assert.deepEqual(mails[1].to, ['me@example.kr']); assert.match(mails[1].subject, /실렸어요$/); assert.match(mails[1].html, new RegExp(`/partner/\\?ad=${evil.id}"`)); assert.ok(!mails[1].html.includes('<b>플랜')); assert.ok(mails[1].html.includes('&lt;b&gt;플랜&lt;/b&gt;&amp;&quot;')); assert.ok(mails[1].text.includes('실린 글 보기'));
    const posted = Date.UTC(2026, 11, 25, 7, 30); // 한국 시간 12월 25일 오후 4시 30분에 실으면 3월 25일까지
    assert.deepEqual([posted, posted + 8 * 36e5, adEnd(posted), adEnd(posted) + 864e5].map(now => daysLeft(posted, now)), [90, 89, 0, -1]); // 날짜는 한국 자정에 바뀐다
    assert.match(resultMail({ ...rows(post2)[0], status: 'live', done: posted }).text, /게시 기간: 90일, 2027년 3월 25일까지/);
    assert.equal(mails[1].headers.Authorization, 'Bearer re_test'); assert.ok(mails[1].headers['User-Agent'] && mails[1].headers['Idempotency-Key']); assert.ok(rows(post2)[0].mailed);
    await admin2('/mail', { body: { auto: false } }); assert.deepEqual((await (await admin2('', { method: 'GET' })).json()).mail, { ready: true, auto: false });
    await admin2(`/${evil.id}`, { body: { status: 'fix', note: '사진 속 글자를\n키워 주세요.' } }); assert.equal(mails.length, 2); assert.equal(rows(post2)[0].mailed, null);
    const look = await (await admin2(`/${evil.id}/mail`, { method: 'GET' })).json(); assert.ok(look.html.includes('사진 속 글자를<br>키워 주세요.')); assert.equal(mails.length, 2); // 미리보기는 보내지 않는다
    assert.equal((await (await admin2(`/${evil.id}/mail`, {})).json()).mail, 'sent'); assert.match(mails[2].subject, /고칠 점/);
    web[RESEND] = () => Response.json({ message: 'The domain is not verified.' }, { status: 403 });
    await admin2('/mail', { body: { auto: true } }); assert.match((await (await admin2(`/${evil.id}`, { body: { status: 'live' } })).json()).mail, /보내지 못했어요.*not verified/); assert.equal(rows(post2)[0].status, 'live'); // 메일이 안 가도 승인은 그대로
    await admin2(`/${evil.id}`, { body: { status: 'off' } }); assert.equal((await admin2(`/${evil.id}/mail`, {})).status, 400);
    assert.ok(resultMail({ ...rows(post2)[0], status: 'live' }).html.length < 90_000); // Gmail은 102KB가 넘으면 자른다

    // AI가 돌려보낸 것은 신청한 사람이 '사람에게 심사받기'를 눌렀을 때 운영자에게 알린다
    web[RESEND] = inbox;
    say.honest = { r: 'no', why: '근거 없는 말이 있어요.' }; const count = mails.length, back = await send({ e: post2, data: { url: `${HOME}c/` } }); delete say.honest; assert.equal(back.status, 'fix'); assert.equal(mails.length, count);
    await post('ask', { id: back.id }, post2); await post('ask', { id: back.id }, post2); assert.equal(mails.length, count + 1); assert.deepEqual(mails.at(-1).to, ['smilepea@naver.com']); assert.ok(mails.at(-1).text.includes('근거 없는 말이 있어요.')); assert.ok(mails.at(-1).text.includes('사람이 다시 봐'));
    await post('stop', { id: back.id }, post2);

    // ── 매일 다시 보기: 학생 사이트에 못 실을 내용으로 바뀌면 내리고, 잠깐 안 열리는 것은 둔다. 오래된 신청은 지운다 ──
    await admin2(`/${evil.id}`, { body: { status: 'live' } });
    web = {}; await dailyPartner(post2); assert.equal(rows(post2)[0].status, 'live');
    web = { [HOME]: page('', '카지노 첫충 이벤트'), [RESEND]: inbox }; await dailyPartner(post2); assert.equal(rows(post2)[0].status, 'off'); assert.match(rows(post2)[0].note, /카지노/); assert.match(mails.at(-1).subject, /내렸어요/); assert.deepEqual(mails.at(-1).to, ['smilepea@naver.com']);
    await admin2(`/${evil.id}`, { body: { status: 'live' } }); await dailyPartner(post2); assert.equal(rows(post2)[0].status, 'live'); // 운영자가 보고 다시 실은 것은 같은 이유로 또 내리지 않는다
    web = { [HOME]: page('', '바카라 첫충 이벤트'), [RESEND]: inbox }; await dailyPartner(post2); assert.equal(rows(post2)[0].status, 'off');
    assert.ok(post2.DB.db.prepare(`SELECT COUNT(*) AS n FROM events WHERE type = 'ad'`).get().n); post2.DB.db.exec(`UPDATE events SET ts = ts - ${3 * 86400000}`); await dailyPartner(post2); assert.equal(post2.DB.db.prepare(`SELECT COUNT(*) AS n FROM events WHERE type LIKE 'ad%'`).get().n, 0); // 횟수를 세는 값은 이틀 뒤에 지운다
    post2.DB.db.exec(`UPDATE partners SET done = done - ${91 * 86400000}`); await dailyPartner(post2); assert.equal(rows(post2).length, 0); assert.equal(await stored(post2), 0);

    // ── 심사 기준의 이름은 서버·광고 탭·관리자 화면이, 동의 날짜는 서버·올리기 화면이 같아야 한다 ──
    const [tab, form, desk] = ['partner/index.html', 'partner/new/index.html', 'admin/admin.js'].map(path => fs.readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8'));
    assert.deepEqual([...tab.match(/<ul class="ad-rules">([\s\S]*?)<\/ul>/)[1].matchAll(/<li>(.*?)<\/li>/g)].map(m => m[1]), Object.values(CHECKS));
    for (const [key, name] of Object.entries(CHECKS)) assert.ok(desk.includes(`${key}: '${name}'`), name);
    assert.ok(form.includes(`const CONSENT = '${CONSENT}'`));

    // ── 규칙과 틀 ──
    const none = { title: '', desc: '', text: '' }, why = text => Object.keys(rules(cleanPost({ ...POST, about: `${POST.about} ${text}` }).post, none));
    for (const [text, key] of [['스포츠 토토 사이트', 'safe'], ['과제 대행 해 드려요', 'safe'], ['전화 010-1234-5678', 'privacy'], ['오픈채팅으로 와 주세요', 'privacy'], ['https://a.kr 로 오세요', 'privacy'], ['국내 최초예요', 'honest'], ['성적 향상을 보장해요', 'honest'], ['100% 합격', 'honest']]) assert.deepEqual(why(text), [key], text);
    for (const text of ['최고 기록을 볼 수 있어요', '토토로 같은 캐릭터', '하루 세 번까지 다시 할 수 있어요', '1위부터 10위까지는 안 보여요'.replace('1위부터 10위까지는', '순위는'), '급식 메뉴를 보여 줘요', '최대 열 명까지 들어와요']) assert.deepEqual(why(text), [], text);
    const seen = text => Boolean(rules(cleanPost(POST).post, { ...none, text }).safe);
    for (const text of ['긴급전화 117', '영어 리딩 방법', '원서 리딩 방식', '등급전환 신청', '고급전략 모음', '분위기 급전환', '졸업 논문 대신 작품을 내요', '시험은 과제 대신 봐요', '스포츠 픽토그램']) assert.equal(seen(text), false, text);
    for (const text of ['무직자 급전 당일', '주식 리딩방 입장', '리딩 방에서 만나요', '과제 대신 써 드려요', '과제를 대신 해 드려요', '논문대필', '스포츠픽 공유', '스포츠토토를 해요']) assert.equal(seen(text), true, text);
    const { post: clean } = cleanPost({ ...POST, name: '<b>이름', about: '<script>x</script>\r\n\r\n둘째 줄이에요. 이 줄도 글자로만 나와야 해요', what: '1. 하나: 설명\n- 둘째 기능', shots: [{ w: 'x', h: -1, alt: '"><img src=x>' }] });
    const html = articleHtml(clean, { url: 'https://a.kr/?a="b', date: '2026년 12월 25일', photo: name => `/p/${name}"x` });
    assert.ok(!/<script|<img src=x|<b>이|"b"|"x"/.test(html)); assert.match(html, /<li><strong>하나<\/strong> 설명<\/li><li>둘째 기능<\/li>/); assert.match(html, /<b>광고<\/b>/); assert.match(html, /rel="sponsored noopener"/);
    assert.ok(html.indexOf('<b>광고</b>') < html.indexOf(PARTS.what.title)); // 광고 표시는 글 첫머리에
    assert.deepEqual(Object.keys(cleanPost(null).errors).sort(), ['about', 'how', 'join', 'name', 'price', 'text', 'what', 'where']); assert.deepEqual(cleanPost(POST).errors, {});
  } finally { globalThis.fetch = realFetch; }
}
