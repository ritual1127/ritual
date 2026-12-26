// 광고: 사이트 주인 확인, 신청과 AI 심사, 공개 목록·글·사진, 신청자의 확인·고치기·내리기, 횟수 세기, 관리자 심사와 리포트.
// 상태는 넷: wait(운영자 심사를 기다림), fix(고칠 점을 알려 줌), live(게시 중), off(내림). 싣는 일은 언제나 운영자가 한다.
import { PARTS, plainPost } from '../../partner/article.js';
import { DAY, allowed, clip, ipOf, isBot, json, kstNow, quota, readJson, sha256Hex, spend } from './lib.js';
import { isKey, lookAt, readMore, readSite, siteImage, siteOf } from './partner-site.js';
import { askDraft, askReview, cleanPost, longer, rules } from './partner-review.js';
import { PAGES, ownerMail, reportMail, resultMail, sendMail } from './mail.js';

export const CONSENT = '2026-12-25'; // 동의 문구(/partner/new/)를 고치면 같이 바꾼다
const PHOTO_MAX = 700_000, FORM_MAX = 3_500_000;
const photoKey = ({ id, pics }, name) => `ad:${pics || id}:${name}`, photoNames = post => ['pc', 'm', ...post.shots.map((_, i) => String(i))];
const ownerOf = key => sha256Hex(`owner|${key}`);
const notFound = () => json({ error: 'not found' }, 404);
const all = async (env, sql, ...args) => (await env.DB.prepare(sql).bind(...args).all()).results;
// 한 주소에는 광고가 하나만 실린다. 게시 중인 광고와 주소가 같은 신청은 그 광고를 고친 것이다
const liveOf = (env, { id, url }) => env.DB.prepare(`SELECT * FROM partners WHERE status = 'live' AND url = ? AND id != ?`).bind(url, id).first();
// 주인 확인은 그 사이트를 여러 번 연다. 우리 서버로 남의 사이트를 두드리지 못하게 사이트마다 1분 한도를 따로 둔다
const visit = async (env, site, key) => await allowed(env.CHAT_RL, `h:${site.host}`) ? readSite(site, key) : { how: '', why: 'busy' };

export async function handlePartner(request, env, ctx, url) {
  const [id, name] = url.pathname.split('/').slice(2);
  if (request.method === 'GET') {
    // 광고 글 화면(?all)에는 새로 실린 순서로 전부, 계산기 아래 줄에는 아무거나 아홉 장만 준다. 몇백 팀이 실려도 계산기 화면은 무거워지지 않고 누구나 고르게 나온다
    if (!id) return cached(json({ items: await all(env, `SELECT ${CARD} FROM partners WHERE status = 'live' ORDER BY ${url.searchParams.has('all') ? 'up DESC LIMIT 1000' : 'RANDOM() LIMIT 9'}`) }));
    const row = await env.DB.prepare(`SELECT ${CARD}, pics, post FROM partners WHERE id = ? AND status = 'live'`).bind(id).first();
    if (!row) return notFound();
    return name ? photo(env, row, name, 'public, max-age=86400') : cached(json({ ...row, pics: undefined, post: JSON.parse(row.post) }));
  }
  if (request.method !== 'POST') return null;
  if (!(await allowed(env.CHAT_RL, `p:${ipOf(request)}`))) return json({ error: '잠시 뒤에 다시 눌러 주세요.' }, 429);
  if (id === 'apply') return apply(request, env, ctx);
  const body = await readJson(request, id === 'draft' ? 20_000 : 1000);
  if (!isKey(body?.key)) return json({ error: '화면을 새로 열고 다시 해 주세요.' }, 400);
  if (id === 'mine') return mine(env, body.key);
  if (id === 'claim') return claim(env, body.key, String(body.id));
  if (id === 'ask' || id === 'stop' || id === 'photo') return change(env, ctx, body.key, String(body.id), id, String(body.name));
  const site = siteOf(body.url);
  if (!site) return json({ error: 'https://로 시작하는 사이트 주소를 적어 주세요.' }, 400);
  if (!['check', 'image', 'draft'].includes(id)) return null;
  const found = await visit(env, site, body.key);
  if (!found.how) return json({ how: '', why: found.why });
  if (id === 'check') return json({ how: found.how, title: found.title, desc: found.desc, image: Boolean(found.image) });
  if (id === 'draft') return draft(env, request, site, found, body);
  const image = found.image && await siteImage(site, found.image);
  return image ? new Response(image.body, { headers: { 'Content-Type': image.type, 'Cache-Control': 'no-store' } }) : notFound();
}

// 카드에 쓰는 칸만 꺼낸다. 본문을 풀지 않아서 몇백 편을 한 번에 줘도 가볍다. v: 사진이 바뀌면 주소도 바뀌게 붙이는 값
// 열 때마다 게시 중인 줄을 다 읽는다. 300팀이면 하루 8천 번까지 D1 무료 한도(500만 줄) 안이다. 그보다 많아지면 1분짜리 캐시를 둔다
const CARD = `id, url, up AS at, pics AS v, post ->> '$.name' AS name, post ->> '$.text' AS text, post ->> '$.kind[0]' AS kind, post ->> '$.price[0]' AS price, post ->> '$.join[0]' AS "join"`;
// 1분만 그대로 쓴다. 더 오래 두면 새로 실은 광고가 새로고침을 해야 나온다
const cached = res => (res.headers.set('Cache-Control', 'public, max-age=60'), res);

async function photo(env, row, name, cache) {
  const { value, metadata } = photoNames(JSON.parse(row.post)).includes(name) ? await env.FEEDBACK_KV.getWithMetadata(photoKey(row, name), 'stream') : {};
  if (!value) return notFound();
  return new Response(value, { headers: { 'Content-Type': metadata.type, 'Cache-Control': cache, 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'" } });
}

// AI 무료 한도와 KV의 하루 쓰기 한도(1,000번)를 다른 기능과 나눠 써서 초안은 하루 30번, 신청은 60번까지 받는다. 주소만 바꿔 가며 보내도 사람마다 센다
async function draft(env, request, site, found, body) {
  if (!(await quota(env, request, 'ad-draft', { each: 5, total: 30, host: site.host }))) return json({ error: '오늘은 AI 초안을 더 만들 수 없어요. 직접 적어 주세요.' }, 429);
  const mine = cleanPost(body.post).post, memo = [clip(body.memo, 3000), plainPost(mine)].join('\n\n');
  const post = await askDraft(env, site.url, { ...found, long: await readMore(site, found) }, memo, Object.keys(PARTS).map(key => mine[key]).join('\n').trim()).catch(error => (console.error('partner draft', error?.message), null));
  return post ? json({ post, longer: longer(mine, post) }) : json({ error: 'AI가 초안을 만들지 못했어요. 직접 적어 주세요.' }, 502);
}

// 사진 종류는 이름이 아니라 앞머리 바이트로 가린다
function imageType(b) {
  const at = (i, text) => [...text].every((c, j) => b[i + j] === c.charCodeAt(0));
  return at(0, 'RIFF') && at(8, 'WEBP') ? 'image/webp' : b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF ? 'image/jpeg' : at(1, 'PNG') && b[0] === 0x89 ? 'image/png' : '';
}

async function apply(request, env, ctx) {
  const fail = (error, step, status = 400) => json({ error, step }, status);
  if (!(await allowed(env.FORM_RL, `p:${ipOf(request)}`))) return fail('조금 뒤에 다시 보내 주세요.', 'send', 429);
  const size = Number(request.headers.get('Content-Length'));
  if (!(size > 0 && size <= FORM_MAX)) return fail('사진이 너무 커요. 장수를 줄여 주세요.', 'photo', 413);
  let form, body;
  try { form = await request.formData(); body = JSON.parse(form.get('data')); } catch { return fail('내용을 다시 확인해 주세요.', 'send'); }
  if (body?.website || isBot(request.headers.get('User-Agent') || '')) return json({ status: 'wait' }); // 미끼 칸을 채웠거나 브라우저가 아니면 받은 척만 한다
  const site = siteOf(body?.url), { post, errors } = cleanPost(body?.post), email = String(body?.email ?? '').trim();
  if (!site || !isKey(body.key)) return fail('사이트 주소를 다시 확인해 주세요.', 'site');
  if (Object.keys(errors).length) return json({ error: Object.values(errors)[0], errors, step: 'post' }, 400);
  if (email.length > 120 || !/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(email)) return fail('이메일을 다시 확인해 주세요.', 'send');
  if (body.consent !== CONSENT) return fail('동의 항목을 모두 확인해 주세요.', 'send');
  const photos = {};
  for (const name of photoNames(post)) {
    const file = form.get(name), bytes = typeof file === 'object' && file && file.size <= PHOTO_MAX ? new Uint8Array(await file.arrayBuffer()) : null, type = bytes && imageType(bytes);
    if (!type) return fail('사진을 다시 넣어 주세요.', 'photo');
    photos[name] = { bytes, type };
  }

  const found = await visit(env, site, body.key);
  if (!found.how) return json({ error: '사이트 주인인지 확인하지 못했어요. 인증 코드가 그대로 있는지 봐 주세요.', why: found.why, step: 'site' }, 403);
  if (!(await quota(env, request, 'ad', { each: 8, total: 60, host: site.host }))) return fail('오늘은 더 보낼 수 없어요. 내일 다시 보내 주세요.', 'send', 429);
  const ai = await askReview(env, post, site.url, found, photoNames(post).map(name => `data:${photos[name].type};base64,${photos[name].bytes.toBase64()}`))
    .catch(error => (console.error('partner review', error?.message), null));
  const hard = rules(post, found), report = ai || Object.keys(hard).length ? { ...ai, ...hard } : null;
  const status = Object.values(report || {}).some(item => item.r === 'no') ? 'fix' : 'wait';

  const id = [...crypto.getRandomValues(new Uint8Array(10))].map(b => (b % 36).toString(36)).join(''), owner = await ownerOf(body.key);
  await Promise.all(Object.entries(photos).map(([name, { bytes, type }]) => env.FEEDBACK_KV.put(photoKey({ id }, name), bytes, { metadata: { type } })));
  const before = await all(env, `SELECT id, post, pics FROM partners WHERE status IN ('wait', 'fix') AND url = ?`, site.url);
  const row = { id, at: Date.now(), url: site.url, host: site.host, how: found.how, owner, email, consent: CONSENT, post: JSON.stringify(post), ai: report && JSON.stringify(report), status };
  await env.DB.prepare(`INSERT INTO partners (${Object.keys(row)}) VALUES (${Object.keys(row).fill('?')})`).bind(...Object.values(row)).run();
  await remove(env, before); // 다시 보내면 앞서 보낸 것은 지운다. 게시 중인 광고는 고친 것이 통과할 때까지 그대로 둔다
  const edit = Boolean(await liveOf(env, row));
  if (status === 'wait' && env.RESEND_KEY) ctx.waitUntil(sendMail(env, ownerMail(row, edit), `ad-new-${id}`));
  return json({ id, status, edit, why: reasons(report) });
}

const reasons = report => Object.values(report || {}).filter(item => item.r === 'no').map(item => item.why);

const dropPhotos = (env, row) => Promise.all(photoNames(JSON.parse(row.post)).map(name => env.FEEDBACK_KV.delete(photoKey(row, name))));
async function remove(env, rows) {
  for (const row of rows) {
    await env.DB.batch(['partners', 'partner_stats'].map(table => env.DB.prepare(`DELETE FROM ${table} WHERE id = ?`).bind(row.id)));
    await dropPhotos(env, row);
  }
}

// 고친 신청(edit)이 통과하면 게시 중인 광고(live)의 글·사진·연락처만 바꿔 넣는다. 글 주소(id), 실은 날(done·up), 횟수는 그대로다
async function swap(env, live, edit) {
  const { id, ...next } = { ...edit, id: live.id, pics: edit.pics || edit.id, status: 'live', note: '', done: live.done, up: live.up, mailed: null };
  await env.DB.batch([
    ...['partners', 'partner_stats'].map(table => env.DB.prepare(`DELETE FROM ${table} WHERE id = ?`).bind(edit.id)),
    env.DB.prepare(`UPDATE partners SET ${Object.keys(next).map(key => `${key} = ?`)} WHERE id = ?`).bind(...Object.values(next), id)
  ]);
  await dropPhotos(env, live);
  return { id, ...next };
}

// 신청자에게는 AI가 '사람이 봐야 한다'고 남긴 메모까지는 보여 주지 않고, 고칠 점만 알려 준다
async function mine(env, key) {
  const rows = await all(env, `SELECT ${CARD}, partners.at AS sent, post, ai, status, note, done, EXISTS (SELECT 1 FROM partners AS live WHERE live.status = 'live' AND live.url = partners.url AND live.id != partners.id) AS edit
    FROM partners WHERE owner = ? ORDER BY sent DESC LIMIT 10`, await ownerOf(key));
  return json({ items: rows.map(({ sent, post, ai, note, ...row }) => ({ ...row, at: sent, edit: Boolean(row.edit), post: JSON.parse(post), why: note ? [note] : row.status === 'fix' ? reasons(JSON.parse(ai)) : [] })) });
}

// 신청했던 브라우저가 아닌 곳에서 게시 중인 광고를 고칠 때: 그 광고의 주소를 다시 열어 지금 브라우저의 인증 코드가 있으면 관리할 브라우저를 바꾼다.
// 사이트를 고칠 수 있는 사람만 통과하고, 이메일로는 확인하지 않는다(적어 둔 이메일도 알려 주지 않는다). 앞서 쓰던 브라우저의 열쇠는 더 통하지 않고,
// 앞서 적은 이메일도 지운다. 사이트 주인이 바뀌었으면 결과와 리포트가 앞사람에게 가기 때문이다. 고쳐서 보낼 때 새로 적는다
async function claim(env, key, id) {
  const ad = await env.DB.prepare(`SELECT url FROM partners WHERE id = ? AND status = 'live'`).bind(id).first();
  if (!ad) return notFound();
  const { how, why } = await visit(env, siteOf(ad.url), key), owner = await ownerOf(key);
  if (!how) return json({ how, why });
  await env.DB.prepare(`UPDATE partners SET owner = ?, how = ?, email = CASE WHEN owner = ? THEN email ELSE '' END WHERE url = ? AND status != 'off'`).bind(owner, how, owner, ad.url).run();
  return mine(env, key);
}

// photo: 고칠 때 보냈던 사진을 다시 받는다. ask: AI가 돌려보낸 신청을 그대로 운영자에게 보낸다(사람이 다시 보게 할 권리). stop: 내 광고를 내리고 이메일·글·사진·횟수를 바로 지운다(고치려고 보내 둔 것까지)
async function change(env, ctx, key, id, what, name) {
  const row = await env.DB.prepare('SELECT * FROM partners WHERE id = ? AND owner = ?').bind(id, await ownerOf(key)).first();
  if (!row) return notFound();
  if (what === 'photo') return photo(env, row, name, 'no-store');
  if (what === 'stop') await remove(env, row.status === 'live' ? await all(env, `SELECT id, post, pics FROM partners WHERE id = ? OR (owner = ? AND url = ? AND status IN ('wait', 'fix'))`, id, row.owner, row.url) : [row]);
  else if (row.status === 'fix' && !row.done) {
    const at = Date.now();
    await env.DB.prepare(`UPDATE partners SET status = 'wait', at = ? WHERE id = ?`).bind(at, id).run();
    if (env.RESEND_KEY) ctx.waitUntil(sendMail(env, ownerMail({ ...row, status: 'wait', at }, Boolean(await liveOf(env, row))), `ad-new-${id}`));
  }
  return mine(env, key);
}

// 광고가 보이고 눌린 횟수를 하나 더한다. 게시 중인 광고와 우리 화면만 세고, 누가 봤는지는 남기지 않는다
const KINDS = ['seen', 'tap', 'read', 'go'];
export async function countPartner(env, { kind, ids, path }, device) {
  const list = [...new Set(Array.isArray(ids) ? ids : [])].filter(id => typeof id === 'string' && /^[a-z0-9]{10}$/.test(id)).slice(0, 10), page = String(path).split(/[?#]/)[0];
  if (!KINDS.includes(kind) || !Object.hasOwn(PAGES, page) || !list.length || !(await spend(env, list.length))) return;
  await env.DB.prepare(`INSERT INTO partner_stats (id, day, kind, page, device, n) SELECT id, ?, ?, ?, ?, 1 FROM partners WHERE status = 'live' AND id IN (${list.map(() => '?')})
    ON CONFLICT (id, day, kind, page, device) DO UPDATE SET n = n + 1`).bind(kstNow().day, kind, page, device, ...list).run();
}

// ── 관리자(로그인은 admin.js가 먼저 확인한다) ──
export async function adminPartner(request, env, url) {
  const [id, name] = url.pathname.split('/').slice(3);
  if (id === 'mail') { // 승인하거나 고칠 점을 보낼 때 메일도 같이 보낼지
    const body = await readJson(request, 100);
    await env.DB.prepare(`INSERT OR REPLACE INTO meta (k, v) VALUES ('ad-mail', ?)`).bind(body?.auto ? 'auto' : 'manual').run();
    return json({ ok: true });
  }
  const auto = (await env.DB.prepare(`SELECT v FROM meta WHERE k = 'ad-mail'`).first())?.v !== 'manual';
  if (!id) {
    const [items, sums] = await Promise.all([all(env, `SELECT id, at, url, host, how, email, post, ai, status, note, done, mailed, pics FROM partners ORDER BY status = 'wait' DESC, at DESC LIMIT 200`), all(env, 'SELECT id, kind, SUM(n) AS n FROM partner_stats GROUP BY id, kind')]);
    const count = Object.groupBy(sums, ({ id }) => id);
    return json({ mail: { ready: Boolean(env.RESEND_KEY), auto }, items: items.map(row => ({ ...row, post: JSON.parse(row.post), ai: JSON.parse(row.ai), count: Object.fromEntries((count[row.id] || []).map(({ kind, n }) => [kind, n])) })) });
  }
  const row = await env.DB.prepare('SELECT * FROM partners WHERE id = ?').bind(id).first();
  if (!row) return notFound();
  if (name === 'mail' && request.method === 'GET') return json(resultMail(row));
  if (name === 'mail') return mail(env, row, Date.now());
  if (name === 'report') {
    const report = reportMail(row, await all(env, 'SELECT day, kind, page, device, n FROM partner_stats WHERE id = ?', id));
    if (request.method === 'GET') return json(report);
    return report.to ? json({ ok: true, mail: await sendMail(env, report, `ad-report-${id}-${Date.now()}`) || 'sent' }) : json({ error: '받는 사람 이메일이 없어요. 복사해서 직접 보내 주세요.' }, 400);
  }
  if (name) return photo(env, row, name, 'no-store');
  if (request.method === 'DELETE') { await remove(env, [row]); return json({ ok: true }); }
  const body = await readJson(request, 2000), note = String(body?.note ?? '').trim().slice(0, 500);
  if (request.method !== 'POST' || !['live', 'fix', 'off'].includes(body?.status)) return json({ error: 'invalid' }, 400);
  if (body.status === 'fix' && !note) return json({ error: '고칠 점을 적어 주세요.' }, 400);
  const now = Date.now(), live = body.status === 'live' && await liveOf(env, row), next = live ? await swap(env, live, row) : { ...row, status: body.status, note, done: now, up: body.status === 'live' ? now : row.up };
  if (!live) await env.DB.prepare('UPDATE partners SET status = ?, note = ?, done = ?, up = ?, mailed = NULL WHERE id = ?').bind(next.status, note, now, next.up, id).run();
  return auto && env.RESEND_KEY && next.status !== 'off' ? mail(env, next, now) : json({ ok: true });
}

// 심사 결과 메일. 메일이 안 가도 심사 결과는 그대로 남고, 이유(mail)를 화면에 보여 준다
async function mail(env, row, once) {
  if (!['live', 'fix'].includes(row.status)) return json({ error: '결과가 정해진 뒤에 보낼 수 있어요.' }, 400);
  const error = row.email ? await sendMail(env, resultMail(row), `ad-${row.id}-${once}`) : '받는 사람 이메일이 없어요.';
  if (!error) await env.DB.prepare('UPDATE partners SET mailed = ? WHERE id = ?').bind(Date.now(), row.id).run();
  return json({ ok: true, mail: error || 'sent' });
}

// 매일: 게시 중인 사이트를 다시 열어 보고, 학생 사이트에 실을 수 없는 내용으로 바뀌었으면 바로 내린다. 열리지 않거나 다른 곳으로 넘어가면
// 내리지는 않고 관리자 화면에 적어 둔다(ai.visit). 잠깐 멈춘 것일 수 있어서 사람이 정한다. 오래된 신청은 지운다.
// ponytail: 하루에 다섯 곳씩 돌아가며 본다(무료 Worker는 한 번에 CPU 10ms). 광고가 수십 개로 늘면 크론을 나눈다
export async function dailyPartner(env) {
  await remove(env, await all(env, `SELECT id, post, pics FROM partners WHERE status IN ('fix', 'off') AND COALESCE(done, at) < ?`, Date.now() - 90 * DAY));
  await Promise.all((await all(env, `SELECT * FROM partners WHERE status = 'live' ORDER BY RANDOM() LIMIT 5`)).map(async row => {
    const report = JSON.parse(row.ai), page = await lookAt(siteOf(row.url)), { safe } = rules(JSON.parse(row.post), page);
    if (!safe || safe.why === report?.safe?.why) { // 운영자가 이미 보고 실은 말이면 그대로 둔다
      const [kind, more] = page.why.split(' '), visit = kind && `${kstNow().label}에 다시 열어 봤더니 ${kind === 'moved' ? `다른 곳(${more || 'https가 아닌 주소'})으로 넘어가요` : more ? `오류(${more})가 나요` : '열리지 않아요'}.`;
      if (visit || report?.visit) await env.DB.prepare('UPDATE partners SET ai = ? WHERE id = ?').bind(JSON.stringify({ ...report, visit: visit || undefined }), row.id).run();
      return;
    }
    const next = { ...row, status: 'off', note: safe.why, ai: JSON.stringify({ ...report, safe }), done: Date.now() };
    await env.DB.prepare('UPDATE partners SET status = ?, note = ?, ai = ?, done = ? WHERE id = ?').bind(next.status, next.note, next.ai, next.done, row.id).run();
    if (env.RESEND_KEY) await sendMail(env, ownerMail(next), `ad-off-${row.id}-${next.done}`);
  }));
}
