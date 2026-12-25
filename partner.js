// 광고 한 줄. 계산기가 끝나고 설명이 나오기 전에 나온다. 휴대폰은 한 장씩, 넓은 화면은 세 장(급식·시간표처럼 좁은 쪽은 두 장)이 나란히 보이고, 남은 카드는 5초마다 옆으로 넘어간다.
// 게시 중인 광고는 서버에서 받는다(feedback-api/src/partner.js). 늘 세 장이 되게 우리 계산기 카드로 채우고 맨 뒤에 빈자리 카드를 붙인다. 세 팀이 차면 둘 다 빠진다. 못 받으면 화면을 건드리지 않는다. 광고 화면들도 partnerCard로 카드를 그린다.
const PARTNER_API = (typeof window !== 'undefined' && window.SITE_API) || 'https://seongjeok-feedback-api.smilepea.workers.dev';

// 열 때마다 시작하는 팀을 바꿔서 첫 자리를 고르게 나눈다.
function partnersFrom(list, random = Math.random()) {
  const first = Math.floor(random * list.length);
  return [...list.slice(first), ...list.slice(0, first)];
}

// 누르면 광고한 사이트가 열린다. 광고 탭의 목록(post)에서는 소개 글이 열린다.
function partnerCard({ id, name, text, url, image = `${PARTNER_API}/partner/${id}/m`, imagePc = `${PARTNER_API}/partner/${id}/pc` }, post) {
  const card = document.createElement('a');
  card.className = 'partner';
  if (post) card.href = `/partner/?ad=${encodeURIComponent(id)}`;
  else { if (/^https:\/\//.test(url)) card.href = url; Object.assign(card, { target: '_blank', rel: 'sponsored noopener' }); }
  card.innerHTML = `<span class="partner-text"><b></b><span></span><i>${post ? '글 읽기' : '보러 가기'}</i></span><picture class="partner-pic"><source media="(min-width: 720px)"><img alt="" loading="lazy"></picture>`;
  card.querySelector('b').textContent = name;
  card.querySelector('b + span').textContent = text;
  const wide = card.querySelector('source');
  if (post) wide.media = 'all'; // 목록은 휴대폰에서도 사진이 위에 넓게 들어간다
  wide.srcset = imagePc;
  card.querySelector('img').src = image;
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

function partnerRow(ads, place) {
  const cards = ads.map(ad => partnerCard(ad)), house = PARTNER_HOUSE.filter(({ url }) => url !== location.pathname);
  while (cards.length < 2) cards.push(partnerHouse(house.shift()));
  if (cards.length < 3) cards.push(partnerSpot());
  const box = document.createElement('section');
  box.className = 'partners';
  box.setAttribute('aria-label', '광고');
  box.innerHTML = `<div class="partners-head"><span class="season-tag">광고</span><span class="partners-dots" aria-hidden="true">${'<i></i>'.repeat(cards.length)}</span>
    <button type="button" class="partners-play"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path/></svg></button></div><div class="partners-row"></div>`;
  const row = box.querySelector('.partners-row'), play = box.querySelector('.partners-play'), dots = [...box.querySelectorAll('.partners-dots i')];
  row.append(...cards);

  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let moving;
  const setMoving = value => {
    moving = value;
    play.setAttribute('aria-label', moving ? '광고 넘기기 멈추기' : '광고 넘기기');
    play.querySelector('path').setAttribute('d', moving ? 'M9 6v12M15 6v12' : 'M8 5.5v13l10-6.5z');
  };
  const sync = () => { // 여러 장이 나란히 서면 사진을 위로 올리고, 다 보이면 넘길 것이 없으니 점과 버튼을 숨긴다
    row.classList.toggle('is-tall', innerWidth >= 720);
    box.classList.toggle('is-still', row.scrollWidth - row.clientWidth < 8);
    const view = row.getBoundingClientRect();
    [...row.children].forEach((card, i) => { const at = card.getBoundingClientRect(), middle = at.left + at.width / 2; dots[i].classList.toggle('is-on', middle > view.left && middle < view.right); });
  };
  setMoving(!calm);
  play.addEventListener('click', () => setMoving(!moving));
  row.addEventListener('touchstart', () => setMoving(false), { passive: true }); // 손으로 넘기기 시작하면 맡긴다
  row.addEventListener('scroll', sync, { passive: true });
  let typed = 0;
  for (const type of ['focusin', 'input']) addEventListener(type, () => { typed = Date.now(); });
  setInterval(() => { // 숫자를 넣고 10초가 지날 때까지, 그리고 광고를 가리키는 동안에는 가만히 있는다
    if (!moving || document.hidden || Date.now() - typed < 10000 || row.matches(':hover, :focus-within')) return;
    const end = row.scrollLeft + row.clientWidth > row.scrollWidth - 8;
    row.scrollTo({ left: end ? 0 : row.scrollLeft + row.children[1].offsetLeft - row.children[0].offsetLeft, behavior: calm ? 'auto' : 'smooth' });
  }, 5000);
  partnerPlace(box, place);
  addEventListener('resize', () => scrollY || partnerPlace(box, place)); // 맨 위에서 창 크기를 바꾸면 자리도 다시 고른다
  sync();
  new ResizeObserver(sync).observe(row);
}

// 휴대폰과 급식·시간표는 계산기 바로 아래. 컴퓨터에서는 첫 화면보다 아래에 있는 첫 경계(설명 앞, 없으면 설명 속 제목 앞)라서 빈칸 없이 스크롤해야 보인다.
function partnerPlace(box, place) {
  const note = document.querySelector('.note'), below = (e, gap) => e.getBoundingClientRect().top + gap > innerHeight - 1; // 이미 내려서 보고 있으면 지금 화면보다 아래
  if (!note || ['food', 'class'].includes(document.body.dataset.app) || !matchMedia('(min-width: 960px), (hover: hover) and (pointer: fine)').matches) { if (!box.isConnected) place.after(box); return; }
  box.remove();
  // 광고 위 여백은 48px, 설명 위는 56px, 제목 위는 24px
  const spot = below(note, -8) ? note : [...note.querySelectorAll(':scope > h2')].slice(1).find(h2 => below(h2, 24));
  if (spot) spot.before(box); else note.after(box);
}

// 와플은 긴 화면의 문단 사이에도 카드를 넣어서 이 줄과 한 화면에 겹친다. 자리를 직접 준 화면에는 다른 곳에 넣지 않으므로, 맨 아래로 정해 준다.
// 와플이 먼저 와서 맨 아래에 이미 넣었으면 그 자리를 우리가 준 자리로 바꾼다. 문단 사이에 벌써 넣었으면 false를 주고 이번 화면은 쉰다.
function partnerPinWaffle() {
  if (document.querySelector('[data-waffle-auto="mid"]')) return false;
  const auto = document.querySelector('[data-waffle]');
  if (auto) { auto.removeAttribute('data-waffle-auto'); return true; }
  const bar = document.createElement('div');
  bar.dataset.waffle = 'bar';
  bar.style.cssText = 'max-width:560px;margin:20px auto;padding:0 16px;box-sizing:border-box';
  document.querySelector('.site-footer').before(bar);
  return true;
}

if (typeof document !== 'undefined' && !('preview' in document.currentScript.dataset)) {
  const place = document.currentScript, ready = new Promise(done => document.readyState === 'loading' ? addEventListener('DOMContentLoaded', done) : done());
  Promise.all([fetch(`${PARTNER_API}/partner`).then(res => res.ok ? res.json() : Promise.reject()), ready])
    .then(([{ items }]) => { if (partnerPinWaffle()) partnerRow(partnersFrom(items), place); })
    .catch(() => {});
}
