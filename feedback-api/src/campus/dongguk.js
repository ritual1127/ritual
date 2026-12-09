import { LABELS, lines, page } from '../campus-lib.js';

// 동국대(서울): 생협 주간 식단 한 장(일~토 칸)에 식당마다 코너 줄·끼니 줄이 있다. "12월 09일" 칸을 골라 읽는다.
// 1층 솥앤누들은 끼니 없이 날마다 같은 메뉴판이라, 누리터는 일산캠퍼스라 뺀다. 원산지("(소:호주산)")·"*자율배식*"·"-더진국-"·"[이벤트]"는 지우고,
// 시간 줄은 끼니 시간으로, 가격만 있는 줄("7,000원")은 앞 메뉴에 붙인다. 칸 끝 "￦ 7,000"이 코너 가격
export function parse(html, date) {
  const top = html.indexOf('menu_date');
  if (top < 0) return [];
  const page = html.slice(top);
  const col = [...page.matchAll(/(\d{2})월 (\d{2})일/g)].slice(0, 7).map(m => `${m[1]}-${m[2]}`).indexOf(date.slice(5));
  if (col < 0) return [];
  const body = td => td.slice(td.indexOf('>') + 1).replace(/<\/td>[\s\S]*/, '');
  return page.split('class="menu_st">').slice(1).map(section => {
    const meals = {};
    let corner = '';
    for (const row of section.split(/<tr\b/).slice(1)) {
      const tds = row.split(/<td\b/).slice(1);
      const head = tds.find(td => td.includes('rowspan'));
      if (head) corner = lines(body(head)).join('');
      const label = LABELS.find(l => tds.some(td => !td.includes('rowspan') && body(td).trim().startsWith(l)));
      const cell = tds.filter(td => td.includes('valign="top"'))[col];
      if (!label || !cell) continue;
      const meal = meals[label] ||= { label, time: '', menus: [] };
      const dishes = [];
      for (const s of lines((cell.match(/<span[^>]*>([\s\S]*?)<\/span>/) || [])[1])) {
        const dish = s.replace(/\s*\([^()]*:[^()]*\)/g, '').replace(/\*/g, '&').replace(/([^\d,\s])([\d,]{4,}원)$/, '$1 $2').trim();
        if (/^\d{1,2}:\d{2}\s*~\s*\d{1,2}:\d{2}$/.test(dish)) meal.time ||= dish.replace(/\s/g, '');
        else if (/^[\d,]+원$/.test(dish) && dishes.length) dishes[dishes.length - 1] += ` ${dish}`;
        else if (dish && !/^[&\-[]/.test(dish)) dishes.push(dish);
      }
      const price = (cell.match(/￦\s*([\d,]+)/) || [])[1];
      if (dishes.length) meal.menus.push({ name: corner, price: price ? `${price}원` : '', dishes });
    }
    return { name: section.slice(0, section.indexOf('<')).trim(), meals: LABELS.map(l => meals[l]).filter(meal => meal && meal.menus.length) };
  }).filter(place => !place.name.includes('일산') && place.meals.length);
}

const URL = 'https://dgucoop.dongguk.edu/store/store.php?w=4&l=2';
const DAY = 86400000;
// 주는 오늘이 든 주(일~토)에서 몇 주 앞뒤인지(j)로만 고를 수 있다
const sunday = date => { const t = Date.parse(`${date}T00:00:00Z`); return t - new Date(t).getUTCDay() * DAY; };
const week = date => Math.round((sunday(date) - sunday(new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10))) / (7 * DAY));

export default {
  name: '동국대학교',
  link: date => `${URL}&j=${week(date)}`,
  // 페이지가 EUC-KR이라 charset으로 넘긴다
  load: async date => parse(await page(`${URL}&j=${week(date)}`, {}, 'euc-kr'), date)
};
