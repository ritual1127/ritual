import { LABELS, cells, lines, page } from '../campus-lib.js';

// 국민대: 학교 "오늘의 메뉴" 페이지에 이번 주(일~토)만 식당마다 한 장, 코너가 줄·날짜가 칸이다(다른 주는 볼 수 없어 빈 목록).
// 칸 안 숨은 input의 "fourName=메뉴"·"fourName=가격" 값을 읽는다. 끼니는 코너 이름("착한아침"·"가마 중식"·"석식Ⅰ")으로, 나머지는 중식.
// 운영시간 안내(◇·시각)·장식 줄(★BISTRO-K★·[금주의 추천메뉴]·"즐거운 주말 보내세요♡")·가격을 붙인 메뉴판 줄(누들송 "직화짬뽕 6000")은 빼고, "그린샐러드*드레싱"의 *는 &로.
// 한울식당(코너 칸에 여러 끼니·가격이 섞인 분식 메뉴판)·청향(일품 레스토랑)·K-Bob+(도시락 메뉴판)은 뺀다
const PLACES = ['학생식당(복지관 1층)', '교직원식당(복지관 1층)', '생활관식당 일반식(생활관 A동 1층)', '생활관식당 정기식(생활관 A동 1층)'];

export function parse(html, date) {
  return html.split('<p class="cont_subtit">').slice(1).map(sec => {
    const name = lines(sec.slice(0, sec.indexOf('</p>')))[0];
    const col = cells(sec.split('</thead>')[0], 'th').findIndex(th => lines(th)[0]?.startsWith(date.replace(/-/g, '.')));
    const meals = [];
    if (PLACES.includes(name) && col > 0) for (const row of cells(sec.split('<tbody>')[1], 'tr')) {
      const tds = cells(row, 'td');
      const head = lines(tds[0]).join(' ');
      const field = key => (String(tds[col]).match(new RegExp(`fourName=${key}, fourValue=([\\s\\S]*?)}" />`)) || [])[1];
      const dishes = lines(field('메뉴')).filter(s => !/^[◇※*[]|[★♡♥]|\d{1,2}:\d{2}|\d{3,}$/.test(s)).map(s => s.replace(/\*/g, '&'));
      const price = (lines(field('가격')).join('').match(/￦\s*([\d,]+)/) || [])[1];
      const label = /조식|아침/.test(head) ? LABELS[0] : /석식|저녁/.test(head) ? LABELS[2] : LABELS[1];
      if (!dishes.length) continue;
      let meal = meals.find(m => m.label === label);
      if (!meal) meals.push(meal = { label, time: '', menus: [] });
      meal.menus.push({ name: head.replace(/\s*(조식|중식|석식)$/, ''), price: price ? `${Number(price.replace(/,/g, '')).toLocaleString('en-US')}원` : '', dishes });
    }
    return { name, meals: meals.sort((a, b) => LABELS.indexOf(a.label) - LABELS.indexOf(b.label)) };
  }).filter(place => place.meals.length);
}

const MENU = 'https://www.kookmin.ac.kr/user/unLvlh/lvlhSpor/todayMenu/index.do';

export default {
  name: '국민대학교',
  link: () => MENU,
  load: async date => parse(await page(MENU), date)
};
