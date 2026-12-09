import { LABELS, cells, lines, page } from '../campus-lib.js';

// 충남대: 하루 한 장에 식당(제2·3·4학생회관·생활과학대학)이 칸으로, 조식·중식·석식마다 직원·학생 두 줄.
// 제1학생회관 칸은 다른 시스템 링크("메뉴운영내역")뿐이라 건너뛰고, "(pork included)" 같은 영문 표기와 "매주 …" 안내는 지운다
export function parse(html, date) {
  if (!html.includes(`<span class="term">${date.replace(/-/g, '.')}</span>`)) return [];
  const table = (html.match(/<table class="menu-tbl[^>]*>([\s\S]*?)<\/table>/) || [])[1] || '';
  const names = cells(table, 'th').map(th => lines(th)[0] || '').slice(1);
  const places = names.map(name => ({ name, meals: [] }));
  let label;
  for (const row of cells(table.split(/<tbody>/i)[1], 'tr')) {
    const tds = cells(row, 'td');
    if (LABELS.includes(lines(tds[0])[0])) label = lines(tds.shift())[0];
    const who = lines(tds.shift())[0] || '';
    const cols = tds.filter(td => !td.includes('메뉴운영내역'));
    cols.forEach((td, i) => {
      const menus = cells(td, 'li').map(li => {
        const head = (lines((li.match(/<h3[^>]*>([\s\S]*?)<\/h3>/) || [])[1])[0] || '').match(/^(.*?)\s*(?:\(([\d,]+)\))?$/);
        const dishes = lines((li.match(/<p>([\s\S]*?)<\/p>/) || [])[1]).filter(s => !/^(※|매주 )/.test(s)).map(s => s.replace(/\s*\([a-z ]*included\)/gi, '').trim()).filter(Boolean);
        return { name: `${who} ${head[1]}`.trim(), price: head[2] ? `${Number(head[2].replace(/,/g, '')).toLocaleString('en-US')}원` : '', dishes };
      }).filter(menu => menu.dishes.length);
      const place = places[names.length - cols.length + i];
      if (!menus.length || !place || !label) return;
      const meal = place.meals.find(m => m.label === label) || place.meals[place.meals.push({ label, time: '', menus: [] }) - 1];
      meal.menus.push(...menus);
    });
  }
  return places.filter(place => place.meals.length);
}

const link = date => `https://mobileadmin.cnu.ac.kr/food/index.jsp?searchYmd=${date.replace(/-/g, '.')}&searchLang=OCL04.10&searchView=cafeteria&searchCafeteria=OCL03.02`;

export default { name: '충남대학교', link, load: async date => parse(await page(link(date)), date) };
