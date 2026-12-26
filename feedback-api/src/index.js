import { handleAdmin } from "./admin.js";
import { handleCampusMeal } from "./campus.js";
import { handleChat } from "./chat.js";
import { DAY, allowed, corsHeaders, ipOf, json, kstNow, quota, readJson } from "./lib.js";
import { dailyPartner, handlePartner } from "./partner.js";
import { handleContact, handleTrack } from "./track.js";

const VAPID_PUBLIC_KEY = "BMK5uCsTJJQZYXyFmwW-tepqmX-uldSkUa4GWijuK7TB_MXeU8ZYZYS5KLeWYpPsijZ_SVeZhlCcyqwMQBJHNxA";


function base64urlEncodeBytes(bytes) {
  let str = "";
  bytes.forEach((b) => (str += String.fromCharCode(b)));
  return btoa(str).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64urlEncodeString(str) {
  return base64urlEncodeBytes(new TextEncoder().encode(str));
}

async function importVapidPrivateKey(env) {
  const jwk = JSON.parse(env.VAPID_PRIVATE_KEY_JWK);
  return crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
}

// RFC 8292 VAPID: 알림 회사(origin)마다 서명한 JWT를 Authorization 헤더에 실어보낸다.
// payload(알림 내용)를 안 보내는 빈 푸시라 암호화(aes128gcm) 관련 헤더는 필요 없다.
async function buildVapidAuthHeader(aud, env) {
  const header = { typ: "JWT", alg: "ES256" };
  const claims = {
    aud,
    exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60,
    sub: "mailto:contact@gradecal.kr",
  };
  const unsigned = `${base64urlEncodeString(JSON.stringify(header))}.${base64urlEncodeString(JSON.stringify(claims))}`;
  const key = await importVapidPrivateKey(env);
  const sigBuf = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(unsigned));
  const signature = base64urlEncodeBytes(new Uint8Array(sigBuf));
  return `vapid t=${unsigned}.${signature}, k=${VAPID_PUBLIC_KEY}`;
}

async function hashEndpoint(endpoint) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(endpoint));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}

// 알림을 보내 주는 곳은 브라우저 회사(구글·모질라·애플·마이크로소프트)뿐이다. 아무 주소나 받으면 매일 그 주소로 요청을 보내게 된다.
const PUSH_HOST = /^(?:fcm\.googleapis\.com|jmt\d+\.google\.com|(?:[\w-]+\.)+(?:push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com))$/;
function pushUrl(value) {
  const url = typeof value === "string" && value.length <= 1000 && URL.canParse(value) ? new URL(value) : null;
  return url?.protocol === "https:" && !url.port && PUSH_HOST.test(url.hostname) ? url.href : "";
}

// 급식 알림 켜기(/subscribe)와 끄기(/unsubscribe). 보낼 주소만 남기고 암호화 키는 버린다(내용 없는 알림이라 쓰지 않는다).
async function handlePush(request, env, on) {
  if (!(await allowed(env.CHAT_RL, `s:${ipOf(request)}`))) return json({ error: "잠시 뒤에 다시 눌러 주세요." }, 429);
  const body = await readJson(request, 4000);
  const endpoint = pushUrl(on ? body?.subscription?.endpoint : body?.endpoint);
  if (!endpoint) return json({ error: "invalid endpoint" }, 400);
  const key = await hashEndpoint(endpoint);
  const known = await env.PUSH_KV.get(key);
  if (on && !known) {
    // 하루에 받는 수는 한 번에 보내 볼 수 있는 수(PUSH_MAX)보다 적게 둔다. 가짜 주소는 보내 본 날 지워지므로 쌓이지 않는다.
    if (!(await quota(env, request, "push", { each: 20, total: 40 }))) return json({ error: "오늘은 알림을 더 등록할 수 없어요. 내일 다시 켜 주세요." }, 429);
    await env.PUSH_KV.put(key, JSON.stringify({ endpoint }));
  }
  if (!on && known) await env.PUSH_KV.delete(key);
  return json({ ok: true });
}

// 구독자에게 빈 푸시를 보낸다. 전에 잘 간 곳을 먼저, 그중에서도 먼저 켠 곳부터 보낸다(metadata.ok는 처음 잘 간 시각).
// ponytail: 무료 Worker는 한 번에 바깥 요청을 50개까지만 보낸다. 구독자가 그만큼 늘면 크론을 나눈다
const PUSH_MAX = 48;
async function sendPushes(env) {
  const { keys } = await env.PUSH_KV.list(), auth = {}, since = ({ metadata }) => metadata?.ok || Infinity;
  const turn = keys.sort((a, b) => (since(a) > since(b)) - (since(a) < since(b))).slice(0, PUSH_MAX);
  const send = async ({ name, metadata }) => {
    const raw = await env.PUSH_KV.get(name);
    const endpoint = pushUrl(raw && JSON.parse(raw).endpoint);
    if (!endpoint) return env.PUSH_KV.delete(name);
    const { origin } = new URL(endpoint);
    const res = await fetch(endpoint, {
      method: "POST", redirect: "manual", signal: AbortSignal.timeout(5000),
      headers: { Authorization: await (auth[origin] ??= buildVapidAuthHeader(origin, env)), TTL: "60" },
    });
    await res.body?.cancel();
    if (res.ok && !metadata?.ok) await env.PUSH_KV.put(name, JSON.stringify({ endpoint }), { metadata: { ok: Date.now() } });
    // 구독이 끝났으면(404·410) 지운다. 한 번도 가지 않은 곳은 거절(4xx)만 받아도 지운다
    const gone = [404, 410].includes(res.status) || (!metadata?.ok && res.status >= 400 && res.status < 500 && res.status !== 429);
    if (gone) await env.PUSH_KV.delete(name);
  };
  // 바깥 연결은 한 번에 여섯 개까지라 여섯씩 보낸다. 답이 없는 곳은 5초만 기다린다
  for (let i = 0; i < turn.length; i += 6) await Promise.allSettled(turn.slice(i, i + 6).map(send));
}

// 기능마다 맡은 파일로 보낸다. 응답마다 CORS 헤더를 붙인다.
async function route(request, env, ctx, url) {
  if (url.pathname === "/campus-meal" && request.method === "GET") return handleCampusMeal(request, env, url);
  if (url.pathname === "/t" && request.method === "POST") return handleTrack(request, env, ctx);
  if (url.pathname === "/contact" && request.method === "POST") return handleContact(request, env);
  if (url.pathname === "/chat" && request.method === "POST") return handleChat(request, env, ctx);
  if (url.pathname === "/partner" || url.pathname.startsWith("/partner/")) return handlePartner(request, env, ctx, url);
  if (url.pathname.startsWith("/admin/")) return handleAdmin(request, env, url);
  if (url.pathname === "/subscribe" && request.method === "POST") return handlePush(request, env, true);
  if (url.pathname === "/unsubscribe" && request.method === "POST") return handlePush(request, env, false);
  return null;
}

// 보관 기간이 지난 통계·질문·문의·로그인 실패 기록을 지운다(매일 크론).
async function pruneData(env) {
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM events WHERE ts < ?").bind(now - 180 * DAY),
    env.DB.prepare("DELETE FROM chats WHERE ts < ?").bind(now - 90 * DAY),
    env.DB.prepare("DELETE FROM inquiries WHERE ts < ?").bind(now - 365 * DAY),
    env.DB.prepare("DELETE FROM login_fails WHERE ts < ?").bind(now - DAY),
    env.DB.prepare("DELETE FROM meta WHERE k > 'day:' AND k < ?").bind(`day:${kstNow(now).day}`), // 지난날의 하루 한도
  ]);
}

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get("Origin") || "";
    const headers = { ...corsHeaders(origin), "Content-Type": "application/json" };

    if (request.method === "OPTIONS") {
      return new Response(null, { headers });
    }

    const url = new URL(request.url);

    let routed = null;
    try {
      routed = await route(request, env, ctx, url);
    } catch (error) {
      console.error("route", url.pathname, error?.message);
      routed = new Response(JSON.stringify({ error: "잠시 후 다시 시도해 주세요." }), { status: 500, headers });
    }
    if (!routed) return new Response(JSON.stringify({ error: "not found" }), { status: 404, headers });
    for (const [key, value] of Object.entries(corsHeaders(origin))) routed.headers.set(key, value);
    return routed;
  },

  // 매일 KST 11:30(=UTC 02:30)에 저장된 모든 구독자에게 빈 푸시를 보낸다.
  // 실제 급식 메뉴 조회는 각 기기의 서비스워커가 push 이벤트를 받은 순간 직접 한다.
  // 광고 사이트 다시 보기는 바깥 요청 한도를 알림과 나눠 쓰지 않게 한 시간 뒤에 따로 돈다.
  async scheduled(event, env, ctx) {
    if (new Date(event.scheduledTime).getUTCHours() === 3) return dailyPartner(env);
    ctx.waitUntil(pruneData(env).catch((error) => console.error("prune", error?.message)));
    await sendPushes(env);
  },
};
