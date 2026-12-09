import { LABELS, cells, each, lines, page } from '../campus-lib.js';

// 인하대: 식당마다 한 주(월~금) 식단이 monday 날짜로 열린다. "수요일 (12.09.)" 머리 아래 표마다 줄이 코너(구분·메뉴·가격).
// 학생식당은 표 위 "중식 (11:00 ~ 14:00)"이, 교직원식당은 코너 이름 "조식(08:20~09:20)"·"한상한담(11:20~13:30)"이 끼니·시간이다(끼니 말이 없으면 중식).
// 셀프라면·스낵은 날마다 같은 메뉴판이라 빼고, "분홍소시지전*케찹"의 *는 &로
export function parse(html, date) {
  const day = date.slice(5).replace('-', '.');
  const meals = [];
  for (const block of html.split('<h2 class="objHeading_h2">').slice(1).filter(b => b.includes(`(${day}.)`))) {
    const title = lines((block.match(/<h3[^>]*>([\s\S]*?)<\/h3>/) || [])[1])[0] || '';
    for (const row of cells(block.split('<tbody>')[1], 'tr')) {
      const head = lines((row.match(/<th[^>]*>([\s\S]*?)<\/th>/) || [])[1])[0] || '';
      const [menu, cost] = cells(row, 'td');
      const text = title || head;
      const label = /조식/.test(text) ? LABELS[0] : /석식/.test(text) ? LABELS[2] : /중식/.test(text) || !title ? LABELS[1] : '';
      const dishes = lines(menu).map(s => s.replace(/\*/g, '&'));
      const price = (lines(cost)[0] || '').replace(/[^\d]/g, '');
      if (!label || /스낵|셀프라면/.test(text) || !dishes.length) continue;
      let meal = meals.find(m => m.label === label);
      if (!meal) meals.push(meal = { label, time: (text.match(/\d{1,2}:\d{2}\s*~\s*\d{1,2}:\d{2}/) || [''])[0].replace(/\s/g, ''), menus: [] });
      meal.menus.push({ name: head.replace(/\s*\(.*\)$/, '').replace(/^(조식|중식|석식)$/, ''), price: price ? `${Number(price).toLocaleString('en-US')}원` : '', dishes });
    }
  }
  return meals;
}

// 그 주 월요일(2026.12.07)
const monday = date => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7);
  return d.toISOString().slice(0, 10).replace(/-/g, '.');
};

export default {
  name: '인하대학교',
  link: () => 'https://www.inha.ac.kr/kr/1072/subview.do',
  load: date => each([['2', '학생식당'], ['1', '교직원식당']],
    async ([code, name]) => ({ name, meals: parse(await page(`https://www.inha.ac.kr/diet/kr/${code}/view.do?monday=${monday(date)}`), date) }))
};
