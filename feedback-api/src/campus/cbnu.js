import { LABELS, lines, page } from '../campus-lib.js';

// 충북대: 생협 주간메뉴 한 장에 이번 주·다음 주(월~금). 식당마다 코너 카드(아침·점심·저녁)가 있고
// 카드 안 날짜 칸(data-menu-date)마다 반찬 줄과 가격("일반 6,700원 / 조합원 5,200원" 중 일반)이 있다. 운영시간은 식당 머리글에서,
// 반찬 앞 "(신메뉴)" 표시는 지운다(혼자 한 줄일 때도)
export function parse(html, date) {
  return html.split('<article class="weekly-store-board"').slice(1).map(board => {
    const name = lines((board.match(/<h4>([\s\S]*?)<\/h4>/) || [])[1])[0] || '';
    const info = lines((board.match(/<\/h4>\s*<p>([\s\S]*?)<\/p>/) || [])[1]).join(' ');
    const meals = [];
    for (const card of board.split('<article class="weekly-corner-card"').slice(1)) {
      const word = lines((card.match(/<span class="weekly-corner-meal">([\s\S]*?)<\/span>/) || [])[1])[0];
      const label = LABELS[['아침', '점심', '저녁'].indexOf(word)];
      const slot = (card.split(`data-menu-date="${date}"`)[1] || '').split('</article>')[0];
      const dishes = lines((slot.match(/<pre>([\s\S]*?)<\/pre>/) || [])[1]).map(s => s.replace(/^\(신메뉴\)\s*/, '')).filter(Boolean);
      if (!label || !dishes.length) continue;
      let meal = meals.find(m => m.label === label);
      if (!meal) {
        const time = info.match(new RegExp(`${word}\\s*:\\s*(\\d{1,2}:\\d{2})\\s*~\\s*(\\d{1,2}:\\d{2})`));
        meals.push(meal = { label, time: time ? `${time[1]}~${time[2]}` : '', menus: [] });
      }
      const price = (slot.match(/menu-price-list">\D*([\d,]+원)/) || [])[1] || '';
      meal.menus.push({ name: lines((card.match(/<h5>([\s\S]*?)<\/h5>/) || [])[1])[0] || '', price, dishes });
    }
    return { name, meals };
  }).filter(place => place.meals.length);
}

const PAGE = 'https://cbnucoop.com/service-menu/';

export default { name: '충북대학교', link: () => PAGE, load: async date => parse(await page(PAGE), date) };
