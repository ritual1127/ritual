// 공용 도구: 응답·시간·해시·정리 함수. Workers와 Node(feedback-api/test.mjs) 둘 다에서 돈다.
export const DAY = 86400000;
const ALLOWED_ORIGINS = new Set(['https://gradecal.kr', 'https://naver1.cloud', 'http://127.0.0.1:8765', 'http://localhost:8765']);

export function corsHeaders(origin) {
  return {
    'Access-Control-Allow-Origin': ALLOWED_ORIGINS.has(origin) ? origin : 'https://gradecal.kr',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin'
  };
}

export const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
});

export const noContent = () => new Response(null, { status: 204 });

// max바이트를 넘으면 거기서 그만 읽는다. 그래서 돌려준 길이가 max보다 크면 너무 큰 것이다
export async function bytesOf(body, max) {
  const chunks = [];
  let size = 0;
  for await (const chunk of body || []) { chunks.push(chunk); if ((size += chunk.byteLength) > max) break; }
  return new Uint8Array(await new Blob(chunks).arrayBuffer());
}

// 본문을 크기 제한(글자 수) 안에서 JSON 객체로 읽는다. sendBeacon은 text/plain으로 오므로 Content-Type은 따지지 않는다.
export async function readJson(request, limit) {
  const text = new TextDecoder().decode(await bytesOf(request.body, limit * 3)); // 한 글자는 3바이트를 넘지 않는다
  if (!text || text.length > limit) return null;
  try {
    const value = JSON.parse(text);
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch { return null; }
}

// 통계의 날짜·시간대는 한국 시간 기준
export function kstNow(ms = Date.now()) {
  const d = new Date(ms + 9 * 3600000);
  return {
    ts: ms,
    day: d.toISOString().slice(0, 10),
    hour: d.getUTCHours(),
    label: `${d.getUTCFullYear()}년 ${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 (${'일월화수목금토'[d.getUTCDay()]})`
  };
}

export const dayOffset = (day, delta) => new Date(Date.parse(`${day}T00:00:00Z`) + delta * DAY).toISOString().slice(0, 10);

export const clip = (value, max) => String(value ?? '').slice(0, max);

export function cleanPath(value) {
  const path = String(value || '').split(/[?#]/)[0];
  return /^\/[\w\-./%]{0,119}$/.test(path) ? path : '/';
}

// 유입 경로는 사이트 도메인만 남긴다(m.search.naver.com → naver.com). 우리 사이트 안에서 옮긴 건 빈 값.
export function refSite(ref) {
  let host;
  try { host = new URL(ref).hostname.toLowerCase(); } catch { return ''; }
  if (!host || /(^|\.)gradecal\.kr$/.test(host) || host === 'localhost' || host === '127.0.0.1') return '';
  const parts = host.split('.');
  const keepThree = parts.length > 2 && /^(co|or|go|ac|ne|re|pe|com|net|org)$/.test(parts[parts.length - 2]);
  return parts.slice(keepThree ? -3 : -2).join('.').slice(0, 60);
}

export function deviceOf(ua) {
  if (/iPad|Tablet|Android(?!.*Mobile)/i.test(ua)) return 'tablet';
  return /Mobi|iPhone|iPod/i.test(ua) ? 'mobile' : 'desktop';
}

export const isBot = ua => !ua || /bot|crawl|spider|slurp|headless|lighthouse|preview|scrap|yeti|daumoa|facebookexternalhit|python|curl|wget|node-fetch|axios|go-http|java\//i.test(ua);

export async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

// 한 사람을 가리는 값. IPv6는 뒤쪽 절반을 쓰는 사람이 마음대로 바꿀 수 있어서 앞 네 덩이(/64)만 본다
export function ipOf(request) {
  const ip = request.headers.get('CF-Connecting-IP') || '0.0.0.0';
  if (!ip.includes(':')) return ip;
  const [head, tail] = ip.split('::').map(half => half.split(':').filter(Boolean));
  return (tail ? [...head, ...Array(8 - head.length - tail.length).fill('0')] : head).slice(0, 4).join(':');
}

// 하루 단위 익명 방문자 값: 날짜가 바뀌면 같은 사람도 다른 값이 되고, 비밀값 없이는 IP로 되돌릴 수 없다.
export async function visitorId(env, request, day) {
  const ua = request.headers.get('User-Agent') || '';
  return (await sha256Hex(`${env.ADMIN_SECRET || 'dev'}|${day}|${ipOf(request)}|${ua}`)).slice(0, 16);
}

// 요청 한도(Workers Rate Limiting). 바인딩이 없으면(테스트) 통과시킨다.
export async function allowed(limiter, key) {
  if (!limiter) return true;
  try { return (await limiter.limit({ key })).success; } catch { return true; }
}

// ── 하루 한도 ── D1과 KV의 하루 쓰기, AI는 무료 한도를 계정 전체가 나눠 쓴다. 로그인 없이 누구나 부를 수 있는 일은 하루에 받는 수를 정해 둔다.
// 센 수는 meta에 day:<날짜>:<이름>으로 두고 다음 날 지운다. 세고 견주는 일을 한 문장으로 해서 한꺼번에 와도 넘지 못한다.

// 하루에 max까지. by만큼 더하고, 넘으면 더하지 않고 false
export async function under(env, name, max, by = 1) {
  return Boolean(await env.DB.prepare(`INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = v + excluded.v WHERE v + excluded.v <= ? RETURNING k`)
    .bind(`day:${kstNow().day}:${name}`, by, max).first());
}

// 통계는 D1 하루 쓰기 10만 줄 가운데 6만 줄까지만 쓴다(rows에 이 줄 하나를 더해 센다). 나머지는 문의, 광고, 로그인 기록, 정리 몫이다
export const spend = (env, rows) => under(env, 'rows', 60_000, rows + 1);

// 한 사람과 한 사이트(host)가 각각 each번, 모두 합쳐 total번. 하나라도 넘었으면 아무것도 더하지 않고 false
export async function quota(env, request, name, { each, total, host = '' }) {
  const { day } = kstNow(), key = who => `day:${day}:${name}:${who}`;
  const mine = key((await sha256Hex(`${env.ADMIN_SECRET || 'dev'}|${day}|${ipOf(request)}`)).slice(0, 16)), site = host ? key(host) : mine, all = key('');
  const out = await env.DB.batch([...new Set([mine, site]), all].map(k => env.DB.prepare(`INSERT INTO meta (k, v) SELECT ?, 1
    WHERE NOT EXISTS (SELECT 1 FROM meta WHERE k IN (?, ?) AND v + 0 > ? OR k = ? AND v + 0 > ?) ON CONFLICT (k) DO UPDATE SET v = v + 1 RETURNING v`).bind(k, mine, site, each, all, total)));
  return Number(out.at(-1).results[0]?.v ?? Infinity) <= total;
}

// ── 관리자 토큰: 본문(JSON, base64url).HMAC-SHA256 ──
const enc = new TextEncoder();
const b64url = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64url = text => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

async function hmac(secret, text) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(text)));
}

function sameBytes(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

// 길이·내용과 상관없이 같은 시간이 걸리도록 두 값을 HMAC으로 바꿔 비교한다.
export async function safeEqual(secret, a, b) {
  return sameBytes(await hmac(secret, `cmp|${a}`), await hmac(secret, `cmp|${b}`));
}

export async function signToken(secret, payload) {
  const body = b64url(enc.encode(JSON.stringify(payload)));
  return `${body}.${b64url(await hmac(secret, body))}`;
}

export async function verifyToken(secret, token, now = Date.now()) {
  const [body, sig, extra] = String(token || '').split('.');
  if (!secret || !body || !sig || extra !== undefined) return null;
  try {
    if (!sameBytes(fromB64url(sig), await hmac(secret, body))) return null;
    const payload = JSON.parse(new TextDecoder().decode(fromB64url(body)));
    return payload.exp > now ? payload : null;
  } catch { return null; }
}
