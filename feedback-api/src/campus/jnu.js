import { LABELS, cells, lines, page } from '../campus-lib.js';

// 전남대: 미디어포털 한 장에 캠퍼스 식당이 모두. 식당마다 "중식-한식 : 5,500원 (11:10-13:30)" 같은 묶음이 있고,
// 묶음마다 오늘부터 2주치 줄("12-09 (수) | 한식 | 반찬, 반찬")이 있다(연도 없음). 운영 안 하는 묶음·끼니 없는 묶음(분식)은 뺀다
export function parse(html, date) {
  return html.split('<div class="cont-b">').slice(1).map(block => {
    const name = (lines((block.match(/<h5>([\s\S]*?)<\/h5>/) || [])[1])[0] || '').replace(/\s*:.*$/, '').replace(/\s*-\s*/, ' ');
    const meals = [];
    for (const box of block.split('<div class="menu-container"').slice(1)) {
      const head = lines((box.match(/<p class="mar_b10[^>]*>([\s\S]*?)<\/p>/) || [])[1]).join(' ');
      const label = LABELS.find(l => head.startsWith(l));
      const price = (head.match(/([\d,]+원)/) || [])[1] || '';
      const menus = cells(box, 'tr').map(tr => cells(tr, 'td').map(td => lines(td).join(' ')))
        .filter(td => td.length === 3 && td[0].startsWith(date.slice(5)))
        .map(td => ({ name: td[1], price, dishes: td[2].split(/\s*,\s*|\s+\/\s+/).map(s => s.replace(/\*/g, '&').trim()).filter(Boolean) }));
      if (box.includes("data-isoperating='N'") || !label || !menus.length) continue;
      const meal = meals.find(m => m.label === label) || meals[meals.push({ label, time: (head.match(/\((\d{1,2}:\d{2})-(\d{1,2}:\d{2})\)/) || []).slice(1).join('~'), menus: [] }) - 1];
      meal.menus.push(...menus);
    }
    return { name, meals };
  }).filter(place => place.meals.length);
}

const PAGE = 'https://cnutoday.jnu.ac.kr/Program/MealPlan.aspx';

export default { name: '전남대학교', link: () => PAGE, load: async date => parse(await page(PAGE), date) };
