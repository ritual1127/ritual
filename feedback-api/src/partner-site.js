// 광고를 신청한 사람이 그 사이트의 주인인지 확인하고, 심사에 쓸 첫 화면의 글을 읽어 온다.
// 확인 방법은 셋: 광고할 화면(또는 첫 화면) <head>의 meta 태그, 맨 위 폴더의 gradecal-verify.txt, DNS TXT 기록. 모두 사이트 주인만 고칠 수 있는 자리다.
// 인증 코드는 사이트 주소와 신청자 브라우저에만 있는 열쇠를 섞은 해시다. 코드는 사이트에 드러나지만, 열쇠를 모르는 남은 그 코드로 신청할 수 없다.
import { clip, sha256Hex } from './lib.js';

export const TAG = 'gradecal-verify';
const HEAD_MAX = 1_000_000; // <head>가 끝나지 않아도 여기까지만 읽는다
const HEADERS = { 'User-Agent': 'GradecalBot/1.0 (+https://gradecal.kr/partner/)', Accept: 'text/html,text/plain;q=0.9,*/*;q=0.5', 'Accept-Language': 'ko' };

const bare = host => host.replace(/^www\./, '');

// 광고할 수 있는 주소만 받는다: https, 기본 포트, 이름이 있는 공개 도메인(IP 주소·내부 이름 제외)
export function siteOf(value) {
  let url;
  try { url = new URL(String(value ?? '').trim()); } catch { return null; }
  const host = url.hostname;
  url.hash = '';
  if (url.protocol !== 'https:' || url.port || url.username || url.password || url.href.length > 300) return null;
  if (!/^(?:[a-z0-9_](?:[a-z0-9_-]*[a-z0-9_])?\.)+(?:[a-z]{2,}|xn--[a-z0-9-]+)$/.test(host)) return null;
  if (/\.(?:localhost|local|internal|intranet|lan|home|corp|test|example|invalid|onion|arpa)$/.test(host)) return null;
  return { url: url.href, host: bare(host), root: `https://${host}/` }; // www가 있든 없든 같은 사이트로 본다
}

export const isKey = key => /^[0-9a-f]{32}$/.test(key);
export const codeOf = async (host, key) => (await sha256Hex(`${TAG}|${host}|${key}`)).slice(0, 32);

const QUOTED = `(?:[^>"']|"[^"]*"|'[^']*')*`;
const HEAD_TOKENS = new RegExp(`<!--[\\s\\S]*?(?:-->|$)|<(title|script|style|noscript|template|textarea|iframe)\\b${QUOTED}>[\\s\\S]*?(?:</\\1\\s*>|$)|<(/?[a-z][a-z0-9-]*)\\b(${QUOTED})>`, 'gi');

function attributes(text) {
  const out = {};
  for (const [, name, a, b, c] of text.matchAll(/([^\s=/"'<>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g)) out[name.toLowerCase()] ??= a ?? b ?? c ?? '';
  return out;
}

// <head> 안에 진짜 태그로 있는 meta만 모은다. 본문, 주석, 제목, 스크립트처럼 남의 글이 섞일 수 있는 자리는 보지 않는다.
export function headMetas(html) {
  const metas = [];
  for (const [, , tag, attrs] of html.matchAll(HEAD_TOKENS)) {
    if (!tag) continue;
    const name = tag.toLowerCase();
    if (name === 'meta') metas.push(attributes(attrs));
    else if (!['html', 'head', 'link', 'base'].includes(name)) break; // </head>나 본문 태그가 나오면 끝
  }
  return metas;
}

const decode = text => text.replace(/&(amp|lt|gt|quot|#39|#x27|nbsp);/gi, (_, c) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", '#x27': "'", nbsp: ' ' })[c.toLowerCase()]);

// 화면에 보이는 글만 남긴다(심사할 때 광고 글과 맞는지 견줄 자료)
export function visibleText(html, max = 3000) {
  const body = html.replace(/<!--[\s\S]*?-->|<(script|style|noscript|template|svg|head)\b[\s\S]*?<\/\1\s*>/gi, ' ').replace(/<[^>]*>/g, ' ');
  return clip(decode(body).replace(/\s+/g, ' ').trim(), max);
}

// 같은 사이트 안에서 넘어가는 것만 따라간다(www가 붙고 빠지는 것까지). 다른 사이트로 넘어가면 그 사이트의 주인이 아니다.
async function open(url, host) {
  for (let hop = 0; hop < 5; hop++) {
    const res = await fetch(url, { redirect: 'manual', headers: HEADERS, signal: AbortSignal.timeout(8000) });
    const next = res.status >= 300 && res.status < 400 && res.headers.get('Location');
    if (!next) return res;
    await res.body?.cancel();
    const to = siteOf(new URL(next, url).href);
    if (!to || to.host !== host) throw Object.assign(new Error('moved'), { to: to?.host || '' });
    url = to.url;
  }
  throw new Error('loop');
}

async function read(res, max, stop) {
  if (!res.body) return '';
  const reader = res.body.getReader(), decoder = new TextDecoder(/charset=["']?(euc-kr|ks_c|cp949)/i.test(res.headers.get('Content-Type') || '') ? 'euc-kr' : 'utf-8');
  let text = '', size = 0;
  while (size < max) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    text += decoder.decode(value, { stream: true });
    if (stop?.(text)) break;
  }
  reader.cancel().catch(() => {});
  return text;
}

async function inFile(site, code) {
  const res = await open(`${site.root}${TAG}.txt`, site.host);
  return res.ok && (await read(res, 500)).replace(/^\uFEFF/, '').trim() === code;
}

// TXT는 _gradecal-verify.<주소>에만 둔다. 다른 이름으로 넘어간(CNAME) 답은 그 이름의 주인 것이라 세지 않는다.
async function inDns(site, code) {
  const name = `_${TAG}.${site.host}`;
  const res = await fetch(`https://cloudflare-dns.com/dns-query?name=${name}&type=TXT`, { headers: { Accept: 'application/dns-json' }, signal: AbortSignal.timeout(5000) });
  const { Answer = [] } = await res.json();
  return Answer.some(a => a.type === 16 && String(a.name).toLowerCase().replace(/\.$/, '') === name && String(a.data).replace(/"\s*"|^"|"$/g, '').trim() === code);
}

// 화면 하나를 열어 <head>의 meta와 심사에 쓸 글을 읽는다. 열지 못하면 why에 이유가 들어간다.
async function readPage(url, host) {
  const out = { why: '', metas: [], title: '', desc: '', image: '', text: '' };
  try {
    const res = await open(url, host);
    if (!res.ok) { await res.body?.cancel(); return { ...out, why: `status ${res.status}` }; }
    let seen = 0, end = -1; // 심사 자료로 본문도 조금 읽어야 해서 <head>가 끝나고 12만 자를 더 본다
    const html = await read(res, HEAD_MAX, text => {
      if (end < 0) { const at = text.slice(seen).search(/<\/head|<body/i); if (at < 0) seen = Math.max(0, text.length - 8); else end = seen + at; }
      return end >= 0 && text.length - end > 120_000;
    });
    out.metas = headMetas(html);
    const find = (...names) => out.metas.find(m => names.includes((m.name || m.property || '').toLowerCase()) && m.content)?.content || '';
    const line = (value, max) => clip(decode(value).replace(/\s+/g, ' ').trim(), max);
    out.title = line(find('og:title') || html.match(/<title[^>]*>([\s\S]*?)<\/title/i)?.[1] || '', 120);
    out.desc = line(find('og:description', 'description'), 300);
    out.image = decode(find('og:image', 'og:image:url', 'twitter:image'));
    out.text = visibleText(html);
  } catch (error) { out.why = error.message === 'moved' ? `moved ${error.to}` : 'down'; }
  return out;
}

export const lookAt = site => readPage(site.url, site.host);

// 주인 확인까지 한 결과. how는 확인된 방법(meta·file·dns)이고, 확인되지 않으면 빈 값과 이유(why)를 준다.
export async function readSite(site, key) {
  const code = await codeOf(site.host, key), tagged = page => page.metas.some(m => (m.name || '').toLowerCase() === TAG && (m.content || '').trim() === code);
  const page = await lookAt(site);
  let how = tagged(page) || (site.url !== site.root && tagged(await readPage(site.root, site.host))) ? 'meta' : '';
  if (!how) {
    const [file, dns] = await Promise.all([inFile(site, code).catch(() => false), inDns(site, code).catch(() => false)]);
    how = file ? 'file' : dns ? 'dns' : '';
  }
  return { ...page, how, why: how ? '' : page.why || 'missing' };
}

// 사이트의 대표 사진(og:image)을 그대로 넘겨준다. 광고 만들기에서 첫 사진으로 쓴다.
export async function siteImage(site, address) {
  let url;
  try { url = new URL(address, site.root); } catch { return null; }
  if (!siteOf(url.href)) return null;
  const res = await fetch(url, { headers: { ...HEADERS, Accept: 'image/*' }, signal: AbortSignal.timeout(8000) });
  const type = (res.headers.get('Content-Type') || '').split(';')[0].trim();
  if (res.ok && /^image\/(png|jpeg|webp|gif|avif)$/.test(type) && Number(res.headers.get('Content-Length') || 0) <= 5_000_000) return { body: res.body, type };
  await res.body?.cancel();
  return null;
}
