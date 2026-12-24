// 제휴 광고 한 칸. 계산기가 끝나고 설명이 나오기 전에 카드 하나만 보여 준다. 지금 나갈 광고가 없으면 화면을 건드리지 않는다.
// 팀이 늘어도 칸은 늘리지 않는다: pages로 어울리는 화면에 나누고, 한 화면에 여러 팀이 걸리면 열 때마다 하나를 뽑는다.
// 한 줄에 한 팀: { from, to(두 날 모두 포함), name, text, url, image(600x300, 없으면 글만), pages(없으면 모든 도구 화면) }
const PARTNERS = [];

function partnerFor(today, path, list = PARTNERS, random = Math.random()) {
  const live = list.filter(ad => ad.from <= today && today <= ad.to && (!ad.pages || ad.pages.includes(path)));
  return live[Math.floor(random * live.length)];
}

if (typeof document !== 'undefined') {
  const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); // 한국 날짜
  const ad = partnerFor(today, location.pathname);
  if (ad) {
    const style = document.createElement('style');
    style.textContent = `
.partner { display: flex; align-items: stretch; margin-top: 32px; border: 1px solid var(--hairline); border-radius: 18px; background: var(--canvas); color: var(--ink-2); overflow: hidden; }
.partner:hover { border-color: var(--divider); text-decoration: none; }
.partner-text { flex: 1; min-width: 0; align-self: center; padding: 16px 18px; font-size: 14px; line-height: 1.45; }
.partner-text .season-tag { display: inline-block; font-size: 12px; color: var(--ink-80); }
.partner-text b { display: block; margin: 8px 0 2px; font-size: 17px; font-weight: 600; letter-spacing: -.01em; color: var(--ink); }
.partner-text b::after { content: ""; display: inline-block; width: 7px; height: 7px; margin: 0 0 2px 5px; border-top: 1.5px solid var(--ink-3); border-right: 1.5px solid var(--ink-3); transform: rotate(45deg); }
.partner img { flex: none; width: 124px; height: auto; min-height: 120px; object-fit: cover; }
@media (min-width: 734px) {
  .partner { margin-top: 48px; }
  .partner-text { padding: 20px 28px; font-size: 15px; }
  .partner-text b { font-size: 19px; }
  .partner img { width: 300px; height: 150px; }
}`;
    const card = document.createElement('a');
    card.className = 'partner';
    card.href = ad.url;
    card.target = '_blank';
    card.rel = 'sponsored noopener';
    card.innerHTML = '<span class="partner-text"><span class="season-tag">광고</span><b></b><span></span></span>';
    card.querySelector('b').textContent = ad.name;
    card.querySelector('b + span').textContent = ad.text;
    if (ad.image) card.append(Object.assign(new Image(600, 300), { alt: '', loading: 'lazy', src: ad.image }));

    // 와플은 긴 화면의 문단 사이에도 카드를 넣어서 이 칸과 한 화면에 겹친다. 자리를 직접 주면 거기에만 나오므로 맨 아래로 정해 준다.
    // 와플 스크립트보다 먼저 있어야 해서 여기서 만들고, 화면을 다 읽으면 푸터 위로 옮긴다(광고가 오기 전에는 높이가 0이다).
    const waffle = document.createElement('div');
    waffle.dataset.waffle = 'bar';
    waffle.style.cssText = 'max-width:560px;margin:20px auto;padding:0 16px;box-sizing:border-box';
    addEventListener('DOMContentLoaded', () => document.querySelector('.site-footer').before(waffle));

    document.currentScript.after(style, card, waffle);
  }
}
