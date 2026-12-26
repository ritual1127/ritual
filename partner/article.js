// 광고 글의 틀: 칸, 글자 수, 검사, 모양. 광고 올리기·글·관리자 화면과 서버(feedback-api)가 모두 이 파일을 쓴다.
// 칸은 다른 곳의 소개 글에서 겹치는 항목으로 정했다: 한 줄 소개와 첫 문단(App Store, Chrome 웹 스토어, 긱뉴스), 핵심 기능 두세 가지와
// 누구를 위한 것인지(Product Hunt), 쓰는 곳·요금(드림보트, Product Hunt), 시작하는 법과 만든 이유(긱뉴스), 요금·조건을 숨기지 않기(Google Ads 정책).
export const PARTS = {
  about: { title: '어떤 서비스예요', max: 1200, min: 30, hint: '무엇을 하는 서비스인지, 언제 쓰면 좋은지, 어디서 열면 되는지 적어요' },
  who: { title: '이런 분께 맞아요', list: 'ul', max: 600, hint: '어떤 사람이 쓰면 좋은지 한 줄에 하나씩 적어요' },
  what: { title: '이런 게 돼요', list: 'ul', max: 1200, min: 15, hint: "자신 있는 기능을 한 줄에 하나씩 적어요. '이름: 설명'으로 적으면 이름이 굵게 나와요" },
  how: { title: '이렇게 시작해요', list: 'ol', max: 900, min: 10, hint: '처음 쓰는 순서를 한 줄에 하나씩 적어요' },
  why: { title: '만든 이유', max: 900, hint: '왜 만들었는지, 비슷한 것과 무엇이 다른지 적어요' },
  know: { title: '알아 두세요', list: 'ul', max: 750, hint: '유료 기능과 가격, 제한, 아쉬운 점을 솔직하게 적어요' },
};
export const FACTS = {
  kind: { title: '분류', options: ['공부·시험', '학교생활', '진로·취업', '도구·생산성', '게임·놀이', '생활·건강', '취미·문화', '개발·창업', '기타'], ask: '분류를 골라 주세요.' },
  where: { title: '쓰는 곳', options: ['웹', '앱', 'PC 프로그램'], many: true, ask: '어디서 쓰는지 골라 주세요.' },
  price: { title: '요금', options: ['무료', '일부 유료', '유료'], ask: '요금을 골라 주세요.' },
  join: { title: '가입', options: ['가입 없이', '가입 필요'], ask: '가입이 필요한지 골라 주세요.' },
};
// 고른 것만. 분류는 2026-12-26에 생겨서 그 전에 실린 광고에는 없다
const picked = post => Object.entries(FACTS).filter(([key]) => post[key]?.length).map(([key, { title }]) => [title, post[key].join(', ')]);
export const NAME_MAX = 16, LINE_MAX = 24, SHOTS_MAX = 4;

// 광고는 실린 날(done)부터 90일 동안 나온다. 남은 날은 한국 날짜로 세고, 끝난 날이 지나면 음수다.
// 저절로 내려가지는 않는다. 관리자 화면에서 보고 내리거나, 내렸다가 다시 실어 90일을 새로 센다.
export const AD_DAYS = 90, adEnd = done => done + AD_DAYS * 864e5;
const koreanDay = ms => Math.floor((ms + 9 * 36e5) / 864e5);
export const daysLeft = (done, now = Date.now()) => koreanDay(adEnd(done)) - koreanDay(now);

// 눈에 안 보이는 글자(폭이 없는 글자, 방향 바꾸기, 제어 문자)는 지운다. 낱말 사이에 끼우면 금지어를 못 찾고, 심사하는 AI만 읽는 글도 숨길 수 있다. 그림 글자를 잇는 것은 둔다
export const seen = value => String(value ?? '').replace(/(\p{Extended_Pictographic}[\uFE0F\p{Emoji_Modifier}]?\u200D?)|(?![\n\t])[\p{DI}\p{Cc}]/gu, '$1');
const oneLine = (value, max) => seen(value).replace(/\s+/g, ' ').trim().slice(0, max);
const lines = text => text.split('\n').map(line => line.replace(/^\s*(?:\d+[.)]|[-•*·])\s+/, '').trim()).filter(Boolean);

// 들어온 값에서 쓰는 칸만 남기고 다듬는다. errors에는 고칠 칸과 이유가 들어간다.
export function cleanPost(value) {
  const from = value && typeof value === 'object' ? value : {}, post = {}, errors = {};
  post.name = oneLine(from.name, 100);
  post.text = oneLine(from.text, 200);
  if (!post.name) errors.name = '서비스 이름을 적어 주세요.';
  else if (post.name.length > NAME_MAX) errors.name = `이름을 ${NAME_MAX}자 안으로 줄여 주세요.`;
  if (!post.text) errors.text = '한 줄 소개를 적어 주세요.';
  else if (post.text.length > LINE_MAX) errors.text = `한 줄 소개를 ${LINE_MAX}자 안으로 줄여 주세요.`;
  for (const [key, { options, many, ask }] of Object.entries(FACTS)) {
    const chosen = options.filter(option => [].concat(from[key] ?? []).includes(option));
    post[key] = many ? chosen : chosen.slice(0, 1);
    if (!chosen.length) errors[key] = ask;
  }
  for (const [key, { title, max, min = 0 }] of Object.entries(PARTS)) {
    const text = seen(from[key]).slice(0, 5000).replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
    post[key] = text;
    if (text.length > max) errors[key] = `'${title}'를 ${max}자 안으로 줄여 주세요. 지금 ${text.length}자예요.`;
    else if (text.length < min) errors[key] = text ? `'${title}'를 조금 더 적어 주세요.` : `'${title}'를 적어 주세요.`;
  }
  if (!post.know && post.price[0] && post.price[0] !== '무료') errors.know = "유료인 것이 있으면 '알아 두세요'에 무엇이 얼마인지 적어 주세요.";
  post.shots = (Array.isArray(from.shots) ? from.shots : []).slice(0, SHOTS_MAX).map(shot => {
    const side = n => Math.min(4000, Math.max(1, Math.round(Number(n)) || 1));
    return { w: side(shot?.w), h: side(shot?.h), alt: oneLine(shot?.alt, 40) };
  });
  return { post, errors };
}

// 심사와 검색에 쓰는 글자만 있는 글
export function plainPost(post) {
  const facts = picked(post).map(([title, value]) => `${title}: ${value}`);
  const parts = Object.entries(PARTS).filter(([key]) => post[key]).map(([key, { title }]) => `[${title}]\n${post[key]}`);
  const shots = post.shots.filter(shot => shot.alt).map(shot => `사진 설명: ${shot.alt}`);
  return [`이름: ${post.name}\n한 줄 소개: ${post.text}\n${facts.join('\n')}`, ...parts, ...shots].join('\n\n');
}

export const safe = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// 광고 글 목록에서 찾기. 적은 낱말이 모두 들어 있는 글만 남기고 띄어쓰기는 따지지 않는다. fits는 분류를 고르기 전(분류마다 몇 편인지 센다), found는 고른 분류까지
const squash = text => text.toLowerCase().replace(/\s/g, '');
export function findAds(items, { q = '', kind, price, join }) {
  const words = q.trim().split(/\s+/).map(squash), about = ad => squash([ad.name, ad.text, ad.kind, ad.price, ad.join, ad.url.split('/')[2]].join(' '));
  const fits = items.filter(ad => (!price || ad.price === price) && (!join || ad.join === join) && words.every(word => about(ad).includes(word)));
  return { fits, found: kind ? fits.filter(ad => ad.kind === kind) : fits };
}
// 다 읽고 나서 볼 글. 목록에서 그다음 글부터 돌되 같은 분류를 앞에 둔다. 이어서 눌러도 방금 본 글이 다시 앞에 나오지 않는다
export function nextAds(items, id, kind) {
  const at = items.findIndex(ad => ad.id === id);
  return [...items.slice(at + 1), ...items.slice(0, Math.max(at, 0))].sort((a, b) => (b.kind === kind) - (a.kind === kind));
}

// 글 한 편의 모양: 제목, 큰 사진, 서비스 카드(넓은 화면에서는 옆에 붙어 따라온다), 본문. 화면 사진은 글 사이사이에 나눠 넣는다.
// 신청한 사람이 적은 글자는 모두 글자로만 들어간다. photo(이름)은 사진 주소를 준다: 'pc'(큰 사진), 'm'(카드 사진), 0, 1, 2…(화면 사진)
export function articleHtml(post, { url, date, photo }) {
  const host = url.replace(/^https:\/\/(?:www\.)?|[/?#].*$/g, ''), name = safe(post.name), go = text => `<a class="btn" href="${safe(url)}" target="_blank" rel="sponsored noopener">${text}</a>`;
  const part = (key, { title, list }) => {
    if (key === 'about') return lines(post.about).map((line, i) => `<p${i ? '' : ' class="article-lead"'}>${safe(line)}</p>`).join('');
    const items = lines(post[key]).map(line => safe(line).replace(/^([^:]{1,16}): /, '<strong>$1</strong> '));
    return `<section class="story-${key}"><h2>${title}</h2>${list ? `<${list}>${items.map(item => `<li>${item}</li>`).join('')}</${list}>` : items.map(item => `<p>${item}</p>`).join('')}</section>`;
  };
  // 세로로 긴 사진(휴대폰 화면)은 둘씩 나란히, 나머지는 하나씩
  const groups = post.shots.reduce((all, shot, i) => {
    const tall = shot.w < shot.h * 1.15, last = all.at(-1);
    if (tall && last?.tall && last.length < 2) last.push(i); else all.push(Object.assign([i], { tall }));
    return all;
  }, []).map(group => `<div class="story-shots${group.tall ? ' is-tall' : ''}">${group.map(i => {
    const { w, h, alt } = post.shots[i];
    return `<figure style="--r:${(w / h).toFixed(3)}"><img src="${safe(photo(i))}" alt="${safe(alt)}" width="${w}" height="${h}" loading="lazy">${alt ? `<figcaption>${safe(alt)}</figcaption>` : ''}</figure>`;
  }).join('')}</div>`);
  const filled = Object.entries(PARTS).filter(([key]) => post[key]);
  const body = filled.map(([key, about], i) => part(key, about) + (i < filled.length - 1 ? groups.shift() || '' : groups.join(''))).join('\n');
  const facts = [...picked(post), ['주소', host]];
  return `<div class="story"><header>
<p class="story-mark"><b>광고</b>${safe(post.note || `글과 사진은 ${post.name}에서 보내 줬어요.`)}</p>
<h1>${name}</h1><p class="story-line">${safe(post.text)}</p><p class="story-date">${safe(date)}</p>
</header>
<img class="story-cover" src="${safe(photo('pc'))}" alt="" width="1200" height="400">
<div class="story-main"><aside class="story-card" aria-label="${name}">
<img src="${safe(photo('m'))}" alt="" width="600" height="600"><p><b>${name}</b>${safe(post.text)}</p>
<dl>${facts.map(([title, value]) => `<div><dt>${title}</dt><dd>${safe(value)}</dd></div>`).join('')}</dl>${go('열어 보기')}
</aside>
<div class="story-body prose">${body}
<div class="cta">${go(`${name} 열기`)}</div></div></div></div>`;
}
