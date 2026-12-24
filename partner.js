// 제휴 광고 한 줄. 계산기가 끝나고 설명이 나오기 전에 나온다. 휴대폰은 한 팀씩, PC는 세 팀이 나란히 보이고, 남은 팀은 5초마다 옆으로 넘어간다.
// 지금 나갈 광고가 없으면 화면을 건드리지 않는다. 광고 탭(/partner/)의 미리보기도 여기 있는 partnerCard로 그린다.
// 한 줄에 한 팀: { from, to(두 날 모두 포함), name, text, url(https 주소, 또는 광고 탭에 실린 글 /partner/…/), image(휴대폰 600x600), imagePc(PC 1200x400), color(글 광고의 배경색), pages(없으면 모든 도구 화면) }
const PARTNERS = [];
const PARTNER_COLORS = { blue: 'rank', green: 'food', orange: 'score', purple: 'gpa' }; // 값은 styles.css의 도구 색

// 열 때마다 시작하는 팀을 바꿔서 첫 자리를 고르게 나눈다.
function partnersFor(today, path, list = PARTNERS, random = Math.random()) {
  const live = list.filter(ad => ad.from <= today && today <= ad.to && (!ad.pages || ad.pages.includes(path)));
  const first = Math.floor(random * live.length);
  return [...live.slice(first), ...live.slice(0, first)];
}

function partnerCard({ name, text, url, image, imagePc, color }) {
  const card = document.createElement('a'), post = /^\/partner\//.test(url);
  card.className = 'partner';
  if (post || /^https:\/\//.test(url)) card.href = url;
  if (!post) Object.assign(card, { target: '_blank', rel: 'sponsored noopener' });
  card.innerHTML = `<span class="partner-text"><b></b><span></span><i>${post ? '글 읽기' : '보러 가기'}</i></span>`;
  card.querySelector('b').textContent = name;
  card.querySelector('b + span').textContent = text;
  if (image || imagePc) {
    const picture = document.createElement('picture');
    picture.className = 'partner-pic';
    if (image && imagePc) picture.append(Object.assign(document.createElement('source'), { media: '(min-width: 960px)', srcset: imagePc }));
    picture.append(Object.assign(new Image(), { alt: '', loading: 'lazy', src: image || imagePc }));
    card.append(picture);
  } else card.dataset.app = PARTNER_COLORS[color] || 'rank'; // 글 광고: 문장이 크게 나오고 고른 색이 배경에 깔린다
  return card;
}

if (typeof document !== 'undefined' && !('preview' in document.currentScript.dataset)) {
  const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); // 한국 날짜
  const ads = partnersFor(today, location.pathname);
  if (ads.length) {
    const box = document.createElement('section');
    box.className = 'partners';
    box.setAttribute('aria-label', '광고');
    box.innerHTML = `<div class="partners-head"><span class="season-tag">광고</span><span class="partners-dots" aria-hidden="true">${'<i></i>'.repeat(ads.length)}</span>
      <button type="button" class="partners-play"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path/></svg></button></div><div class="partners-row"></div>`;
    const row = box.querySelector('.partners-row'), play = box.querySelector('.partners-play'), dots = [...box.querySelectorAll('.partners-dots i')];
    row.append(...ads.map(partnerCard));

    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let moving;
    const setMoving = value => {
      moving = value;
      play.setAttribute('aria-label', moving ? '광고 넘기기 멈추기' : '광고 넘기기');
      play.querySelector('path').setAttribute('d', moving ? 'M9 6v12M15 6v12' : 'M8 5.5v13l10-6.5z');
    };
    const sync = () => { // 다 보이면 넘길 것이 없으니 점과 버튼을 숨긴다
      row.classList.toggle('is-tall', innerWidth >= 960 && ads.length > 2);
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

    // 와플은 긴 화면의 문단 사이에도 카드를 넣어서 이 줄과 한 화면에 겹친다. 자리를 직접 주면 거기에만 나오므로 맨 아래로 정해 준다.
    // 와플 스크립트보다 먼저 있어야 해서 여기서 만들고, 화면을 다 읽으면 푸터 위로 옮긴다(광고가 오기 전에는 높이가 0이다).
    const waffle = document.createElement('div');
    waffle.dataset.waffle = 'bar';
    waffle.style.cssText = 'max-width:560px;margin:20px auto;padding:0 16px;box-sizing:border-box';
    addEventListener('DOMContentLoaded', () => document.querySelector('.site-footer').before(waffle));

    document.currentScript.after(box, waffle);
    sync();
    new ResizeObserver(sync).observe(row);
  }
}
