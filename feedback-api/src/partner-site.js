// 광고를 신청한 사람이 그 사이트의 주인인지 확인하고, 심사에 쓸 첫 화면의 글을 읽어 온다.
// 확인 방법은 셋: 광고할 화면(또는 첫 화면) <head>의 meta 태그, 맨 위 폴더의 gradecal-verify.txt, DNS TXT 기록. 모두 사이트 주인만 고칠 수 있는 자리다.
// 인증 코드는 사이트 주소와 신청자 브라우저에만 있는 열쇠를 섞은 해시다. 코드는 사이트에 드러나지만, 열쇠를 모르는 남은 그 코드로 신청할 수 없다.
import { seen } from '../../partner/article.js';
import { bytesOf, clip, sha256Hex } from './lib.js';

export const TAG = 'gradecal-verify';
const PAGE_MAX = 1_000_000, IMAGE_MAX = 5_000_000; // 화면 하나, 사진 한 장에서 읽는 바이트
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

// 태그를 브라우저(HTML 표준)와 같은 규칙으로 읽는다. 따옴표는 '=' 바로 뒤에서만 값을 묶는다. 다르게 읽으면 남이 적은 글이 태그로 보일 수 있다.
const OPEN = /<(?:!--(?:-?>|[^]*?(?:--!?>|$))|[!?][^>]*>?|\/(?![a-z])[^>]*>?|(\/?[a-z][^\t\n\f\r />]*))/gi;
const ATTR = /[\t\n\f\r /]*([^\t\n\f\r />][^\t\n\f\r />=]*)(?:[\t\n\f\r ]*=[\t\n\f\r ]*(?:"([^"]*)"?|'([^']*)'?|([^\t\n\f\r >]*)))?/y;
const CLOSE = /[\t\n\f\r /]*>/y;
const next = (re, html, at) => (re.lastIndex = at, re.exec(html));

// <head> 안에 진짜 태그로 있는 meta만 모은다. 본문, 주석, 제목, 스크립트처럼 남의 글이 섞일 수 있는 자리는 보지 않고, 끝나지 않은 태그를 만나면 멈춘다.
export function headMetas(html) {
  const metas = [];
  for (let at = 0, tag; (tag = next(OPEN, html, at)); ) {
    at = OPEN.lastIndex;
    if (!tag[1]) continue; // 주석, doctype
    const name = tag[1].toLowerCase(), attrs = {};
    for (let a; (a = next(ATTR, html, at)); at = ATTR.lastIndex) attrs[a[1].toLowerCase()] ??= a[2] ?? a[3] ?? a[4] ?? '';
    if (!next(CLOSE, html, at)) break;
    at = CLOSE.lastIndex;
    if (name === 'meta') metas.push(attrs);
    else if (['title', 'script', 'style', 'noscript'].includes(name)) { // 안의 글은 건너뛴다
      const end = next(new RegExp(`</${name}(?=[\\t\\n\\f\\r />])`, 'gi'), html, at);
      if (!end) break;
      at = end.index;
    } else if (!/^(?:html|head|link|base|\/(?!(?:head|body|html|br)$).*)$/.test(name)) break; // </head>나 본문 태그가 나오면 끝
  }
  return metas;
}

// 숫자로 적은 글자(&#52852;)와 눈에 안 보이는 이름(&shy;)까지 푼다. 그대로 두면 금지어를 그렇게 적어 놓아도 못 찾는다
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = text => text.replace(/&(?:#(?:x([0-9a-f]{1,6})|(\d{1,7}));?|(amp|lt|gt|quot|apos|nbsp|shy|zwn?j|[lr]rm|zerowidthspace|nobreak);)/gi, (_, hex, dec, name) => {
  if (name) return NAMED[name.toLowerCase()] ?? '';
  const code = hex ? parseInt(hex, 16) : Number(dec);
  return code <= 0x10FFFF ? String.fromCodePoint(code) : '';
});

// 화면에 보이는 글만 남긴다(심사할 때 광고 글과 맞는지 견줄 자료). 본문 앞쪽 12만 자까지만 본다
export function visibleText(html, max = 3000) {
  const from = Math.max(0, html.search(/<\/head|<body/i));
  const body = html.slice(from, from + 120_000).replace(/<!--[^]*?(?:-->|$)|<(script|style|noscript|template|svg)\b[^]*?(?:<\/\1\s*>|$)|<[!/?a-z][^>]*(?:>|$)/gi, ' ');
  return clip(seen(clip(decode(body).replace(/\s+/g, ' ').trim(), max * 2)), max);
}

// 넘어가는 곳마다 주소를 다시 본다: 공개된 https 주소이고 ok가 받아 주는 곳으로만 따라간다
async function open(url, ok, accept = HEADERS.Accept) {
  for (let hop = 0; hop < 5; hop++) {
    const res = await fetch(url, { redirect: 'manual', headers: { ...HEADERS, Accept: accept }, signal: AbortSignal.timeout(8000) });
    const next = res.status >= 300 && res.status < 400 && res.headers.get('Location');
    if (!next) return res;
    await res.body?.cancel();
    const to = siteOf(new URL(next, url).href);
    if (!to || !ok(to)) throw Object.assign(new Error('moved'), { to: to?.host || '' });
    url = to.url;
  }
  throw new Error('loop');
}

const CHARSET = /charset\s*=\s*["']?([^\s"';]+)/i;
// 글자 인코딩은 브라우저와 같은 차례로 고른다: BOM, Content-Type, 앞 1,024바이트의 meta. 모르는 이름이면 utf-8
function textOf(bytes, type) {
  const bom = { '255,254': 'utf-16le', '254,255': 'utf-16be', '239,187': 'utf-8' }[bytes.subarray(0, 2)];
  const meta = headMetas(String.fromCharCode(...bytes.subarray(0, 1024))).map(m => m.charset || (/^content-type$/i.test(m['http-equiv']) && m.content?.match(CHARSET)?.[1])).find(Boolean);
  try { return new TextDecoder(bom || type.match(CHARSET)?.[1] || meta?.replace(/^utf-?16.*/i, 'utf-8') || 'utf-8').decode(bytes); } catch { return new TextDecoder().decode(bytes); }
}

const read = async (res, max) => textOf(await bytesOf(res.body, max), res.headers.get('Content-Type') || '');

// 파일은 맨 위 폴더의 그 자리에 있어야 한다. 방문자가 올린 파일로 넘어갈 수 있어서 www가 붙고 빠지는 것만 따라간다
async function inFile(site, code) {
  const res = await open(`${site.root}${TAG}.txt`, to => to.host === site.host && new URL(to.url).pathname === `/${TAG}.txt`);
  return res.ok && (await read(res, 500)).trim() === code;
}

// TXT는 _gradecal-verify.<주소>에만 둔다. 다른 이름으로 넘어간(CNAME) 답은 그 이름의 주인 것이라 세지 않는다.
async function inDns(site, code) {
  const name = `_${TAG}.${site.host}`;
  const res = await fetch(`https://cloudflare-dns.com/dns-query?name=${name}&type=TXT`, { headers: { Accept: 'application/dns-json' }, signal: AbortSignal.timeout(5000) });
  const { Answer = [] } = await res.json();
  return Answer.some(a => a.type === 16 && String(a.name).toLowerCase().replace(/\.$/, '') === name && String(a.data).replace(/"\s*"|^"|"$/g, '').trim() === code);
}

// 화면 하나를 열어 <head>의 meta와 심사에 쓸 글(text), AI 초안에 쓸 더 긴 글(long)을 읽는다. 열지 못하면 why에 이유가 들어간다.
async function readPage(url, host) {
  const out = { why: '', metas: [], title: '', desc: '', image: '', text: '', long: '', about: '' };
  try {
    const res = await open(url, to => to.host === host); // 다른 사이트로 넘어가면 그 사이트의 주인이 아니다
    if (!res.ok) { await res.body?.cancel(); return { ...out, why: `status ${res.status}` }; }
    const html = await read(res, PAGE_MAX);
    // HTML로 보낸 화면만 본다. 검색 결과(JSON)나 올려 둔 글 파일에는 남이 적은 글이 그대로 들어갈 수 있다
    if (/^\s*(?:text\/html|application\/xhtml\+xml)\s*(?:;|$)/i.test(res.headers.get('Content-Type') || '')) out.metas = headMetas(html);
    const find = (...names) => out.metas.find(m => names.includes((m.name || m.property || '').toLowerCase()) && m.content)?.content || '';
    const line = (value, max) => clip(seen(clip(decode(value), 2000)).replace(/\s+/g, ' ').trim(), max);
    out.title = line(find('og:title') || html.match(/<title[^>]*>?([^]*?)(?:<\/title|$)/i)?.[1] || '', 120);
    out.desc = line(find('og:description', 'description'), 300);
    out.image = decode(find('og:image', 'og:image:url', 'twitter:image'));
    out.long = visibleText(html, 9000);
    out.text = clip(out.long, 3000);
    out.about = html.match(/\shref=["']([^"'#?\s]{0,100}\b(?:about|intro|introduce|features|guide)(?:\.html?)?\/?)["']/i)?.[1] || '';
  } catch (error) { out.why = error.message === 'moved' ? `moved ${error.to}` : 'down'; }
  return out;
}

export const lookAt = site => readPage(site.url, site.host);

// AI 초안에 쓸 글을 같은 사이트에서 더 모은다: AI가 읽으라고 올려 둔 llms.txt와 소개 화면. 첫 화면이 자바스크립트로만 그려지는 곳은 첫 화면에 글이 거의 없다.
export async function readMore(site, page) {
  const about = URL.canParse(page.about, site.url) && siteOf(new URL(page.about, site.url).href), same = to => to.host === site.host;
  const [note, more] = await Promise.all([
    open(`${site.root}llms.txt`, same).then(async res => res.ok && /^text\/(?:plain|markdown)/i.test(res.headers.get('Content-Type') || '') ? clip(await read(res, 20_000), 7000) : (await res.body?.cancel(), '')).catch(() => ''),
    about && same(about) && about.url !== site.url ? readPage(about.url, site.host) : { long: '' }
  ]);
  return [page.long, note, clip(more.long, 6000)].filter(Boolean).join('\n\n');
}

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
  const res = await open(url.href, () => true, 'image/*').catch(() => null);
  if (!res) return null;
  const type = (res.headers.get('Content-Type') || '').split(';')[0].trim();
  if (!res.ok || !/^image\/(png|jpeg|webp|gif|avif)$/.test(type)) { await res.body?.cancel(); return null; }
  const body = await bytesOf(res.body, IMAGE_MAX); // 크기를 적지 않고 보내는 곳도 있어서 읽으며 센다
  return body.length <= IMAGE_MAX ? { body, type } : null;
}
