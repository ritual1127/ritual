// 광고 한 줄. 계산기가 끝나고 설명이 나오기 전에 나온다. 휴대폰은 한 장씩, 넓은 화면은 세 장(급식·시간표처럼 좁은 쪽은 두 장)이 나란히 보이고, 남은 카드는 5초마다 옆으로 넘어간다.
// 게시 중인 광고는 서버에서 받는다(feedback-api/src/partner.js). 아홉 팀을 넘으면 서버가 열 때마다 아홉 팀을 골라 준다. 자리는 처음부터 잡아 두고 받는 대로 채운다. 늘 세 장이 되게 우리 계산기 카드로 채우고 맨 뒤에 빈자리 카드를 붙인다. 세 팀이 차면 둘 다 빠진다.
// 끝내 못 받으면 우리 카드만 보여 준다. 광고 화면들도 partnerCard로 카드를 그리고 partnerGet으로 받는다.
const PARTNER_API = (typeof window !== 'undefined' && window.SITE_API) || 'https://seongjeok-feedback-api.smilepea.workers.dev';

// 끊기거나 오류가 나면 1.5초, 3초 쉬고 다시 묻는다(모두 세 번). 없는 광고(404)는 다시 묻지 않는다.
async function partnerGet(path = '', wait = 1500) {
  try {
    const res = await fetch(`${PARTNER_API}/partner${path}`, { signal: AbortSignal.timeout?.(10000) });
    if (!res.ok) throw new Error(res.status);
    return await res.json();
  } catch (error) { if (wait > 3000 || error.message === '404') throw error; }
  await new Promise(done => setTimeout(done, wait));
  return partnerGet(path, wait * 2);
}

// 광고별 리포트에 쓸 횟수만 하나 더한다. 누가 봤는지는 보내지 않고, 추적을 원하지 않는 브라우저에서는 track(site-nav.js)이 아무것도 보내지 않는다.
// seen 카드가 보임, tap 카드를 눌러 사이트로 감, read 글을 엶, go 글에서 사이트로 감
const partnerTell = (kind, ids) => window.track?.({ type: 'ad', kind, ids });
const partnerTap = (box, find, kind, idOf) => ['click', 'auxclick'].forEach(type => box.addEventListener(type, event => { // auxclick은 가운데 버튼으로 새 탭에 열 때
  const link = event.button < 2 && event.target.closest(find);
  if (link) partnerTell(kind, [idOf(link)]);
}));

// 열 때마다 시작하는 팀을 바꿔서 첫 자리를 고르게 나눈다.
function partnersFrom(list, random = Math.random()) {
  const first = Math.floor(random * list.length);
  return [...list.slice(first), ...list.slice(0, first)];
}

// 사진 주소. 광고를 고치면 v가 바뀌어서 브라우저에 남은 옛 사진이 나오지 않는다.
const partnerPhoto = ({ id, v }, name) => `${PARTNER_API}/partner/${id}/${name}${v ? `?v=${v}` : ''}`;

// 받는 동안 자리를 잡아 두는 빈 카드
const PARTNER_WAIT = '<span class="partner is-wait"><span class="partner-text"><b>&nbsp;</b><span>&nbsp;</span><i>&nbsp;</i></span><span class="partner-pic"></span></span>';

// 누르면 광고한 사이트가 열린다. 글 목록(post)에서는 소개 글이 열리고 분류·요금·가입을 함께 적는다. wide는 휴대폰에서도 넓은 사진을 쓴다.
function partnerCard(ad, post, wide) {
  const { id, name, text, url, image = partnerPhoto(ad, 'm'), imagePc = partnerPhoto(ad, 'pc') } = ad;
  const card = document.createElement('a');
  card.className = 'partner';
  if (id) card.dataset.ad = id;
  if (post) card.href = `/story/?id=${encodeURIComponent(id)}`;
  else { if (/^https:\/\//.test(url)) card.href = url; Object.assign(card, { target: '_blank', rel: 'sponsored noopener' }); }
  card.innerHTML = `<span class="partner-text"><b></b><span></span><i>${post ? '글 읽기' : '보러 가기'}</i></span><picture class="partner-pic"><source media="(min-width: 720px)"><img alt="" loading="lazy"></picture>`;
  card.querySelector('b').textContent = name;
  card.querySelector('b + span').textContent = text;
  if (post) {
    const facts = document.createElement('small');
    facts.append(...[ad.kind, ad.price, ad.join].filter(Boolean).map(fact => Object.assign(document.createElement('span'), { textContent: fact })));
    card.querySelector('b + span').after(facts);
  }
  const big = card.querySelector('source'), pic = card.querySelector('img');
  if (wide) big.media = 'all';
  big.srcset = imagePc;
  pic.src = image;
  pic.addEventListener('error', () => setTimeout(() => { big.srcset = `${imagePc}#2`; pic.src = `${image}#2`; }, 2000), { once: true }); // 사진이 끊기면 한 번 더 받는다
  return card;
}

// 우리 계산기 카드. 지금 보고 있는 계산기는 빼고, 그림은 도구 아이콘으로 그린다.
const PARTNER_HOUSE = [
  { app: 'rank', url: '/rank/', name: '내신등급 계산기', text: '석차만 넣으면 등급이 나와요' },
  { app: 'suneung', url: '/suneung/', name: '수능 최저 계산기', text: '대학별 최저를 맞췄는지 봐요' },
  { app: 'score', url: '/', name: '수행평가 계산기', text: '이번 학기 점수를 바로 계산해요' }
];
function partnerHouse({ app, url, name, text }) {
  const card = document.createElement('a'), sides = PARTNER_HOUSE.filter(one => one.app !== app);
  card.className = 'partner is-house';
  card.href = url;
  card.innerHTML = `<span class="partner-text"><b>${name}</b><span>${text}</span><i>계산하기</i></span><span class="partner-pic" data-app="${app}" aria-hidden="true">${[sides[0].app, app, sides[1].app].map(one => `<span class="app-icon" data-app="${one}"></span>`).join('')}</span>`;
  return card;
}

// 빈자리 카드: 광고를 올리는 화면으로 간다.
function partnerSpot() {
  const card = document.createElement('a');
  card.className = 'partner is-spot';
  card.href = '/partner/new/';
  card.innerHTML = '<span class="partner-text"><b>여기 광고 자리 있어요</b><span>내 사이트를 소개해 보세요</span><i>광고 올리기</i></span><span class="partner-pic"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></span>';
  return card;
}

function partnerRow(place) {
  const box = document.createElement('section');
  box.className = 'partners is-still';
  box.setAttribute('aria-label', '광고');
  box.innerHTML = `<div class="partners-head"><span class="season-tag">광고</span><span class="partners-free">서로 알리려고 무료로 실어요</span><span class="partners-dots" aria-hidden="true"></span>
    <button type="button" class="partners-play"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path/></svg></button></div><div class="partners-row" aria-busy="true">${PARTNER_WAIT.repeat(3)}</div>`;
  const row = box.querySelector('.partners-row'), play = box.querySelector('.partners-play'), dots = box.querySelector('.partners-dots'), waiting = () => row.hasAttribute('aria-busy');

  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let moving;
  const setMoving = value => {
    moving = value;
    play.setAttribute('aria-label', moving ? '광고 넘기기 멈추기' : '광고 넘기기');
    play.querySelector('path').setAttribute('d', moving ? 'M9 6v12M15 6v12' : 'M8 5.5v13l10-6.5z');
  };
  const sync = () => { // 여러 장이 나란히 서면 사진을 위로 올리고, 다 보이면 넘길 것이 없으니 점과 버튼을 숨긴다
    row.classList.toggle('is-tall', innerWidth >= 720);
    if (waiting()) return;
    box.classList.toggle('is-still', row.scrollWidth - row.clientWidth < 8);
    const view = row.getBoundingClientRect();
    [...row.children].forEach((card, i) => { const at = card.getBoundingClientRect(), middle = at.left + at.width / 2; dots.children[i].classList.toggle('is-on', middle > view.left && middle < view.right); });
  };
  setMoving(!calm);
  play.addEventListener('click', () => setMoving(!moving));
  row.addEventListener('touchstart', () => setMoving(false), { passive: true }); // 손으로 넘기기 시작하면 맡긴다
  row.addEventListener('scroll', sync, { passive: true });
  let typed = 0;
  for (const type of ['focusin', 'input']) addEventListener(type, () => { typed = Date.now(); });
  setInterval(() => { // 숫자를 넣고 10초가 지날 때까지, 그리고 광고를 가리키는 동안에는 가만히 있는다
    if (!moving || waiting() || document.hidden || Date.now() - typed < 10000 || row.matches(':hover, :focus-within')) return;
    const end = row.scrollLeft + row.clientWidth > row.scrollWidth - 8;
    row.scrollTo({ left: end ? 0 : row.scrollLeft + row.children[1].offsetLeft - row.children[0].offsetLeft, behavior: calm ? 'auto' : 'smooth' });
  }, 5000);
  place.after(box); // 자리는 언제나 계산기 바로 아래. 컴퓨터 첫 화면에 걸리지 않게 하는 일은 styles.css가 한다
  sync();
  new ResizeObserver(sync).observe(row);

  partnerGet().then(({ items }) => partnersFrom(items)).catch(() => []).then(ads => {
    const cards = ads.map(ad => partnerCard(ad)), house = PARTNER_HOUSE.filter(({ url }) => url !== location.pathname);
    while (cards.length < 2) cards.push(partnerHouse(house.shift()));
    if (cards.length < 3) cards.push(partnerSpot());
    dots.innerHTML = '<i></i>'.repeat(cards.length);
    row.replaceChildren(...cards);
    row.removeAttribute('aria-busy');
    sync();
    partnerSeen(row);
    partnerTap(row, '[data-ad]', 'tap', card => card.dataset.ad);
  });
}

// 반 넘게 1초 보인 광고를 한 번씩 센다. 나란히 보인 광고는 한 번에 보낸다.
function partnerSeen(row) {
  let seen = [];
  const watch = new IntersectionObserver(list => list.forEach(({ target, isIntersecting }) => {
    clearTimeout(target.timer);
    if (isIntersecting) target.timer = setTimeout(() => {
      watch.unobserve(target);
      if (!seen.length) setTimeout(() => { partnerTell('seen', seen); seen = []; }, 200);
      seen.push(target.dataset.ad);
    }, 1000);
  }), { threshold: .5 });
  row.querySelectorAll('[data-ad]').forEach(card => watch.observe(card));
}

if (typeof document !== 'undefined' && !('preview' in document.currentScript.dataset)) partnerRow(document.currentScript);
