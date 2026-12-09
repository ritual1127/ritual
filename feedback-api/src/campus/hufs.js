import { LABELS, cells, each, lines, page } from '../campus-lib.js';

// 한국외대(서울): 식당 페이지가 메뉴 표를 POST getMenu로 따로 받는다(그 날 하루만). 줄마다 "중식(1)<br>(11:00 ~ 14:30)" 머리칸과 메뉴 칸,
// 굵은 첫 줄을 메뉴 이름으로 쓰고 원산지("우:호주,뼈:한우"·"(사골:호주산)")는 뺀다. 가격 "4000(학생1000)"은 "4,000원(학생1,000원)"으로
export function parse(html, date) {
  if (!html.includes(`date_${date}`)) return [];
  const meals = {};
  for (const row of cells(html.split(/<tbody>/i)[1], 'tr')) {
    const head = lines((row.match(/<th>([\s\S]*?)<\/th>/) || [])[1]).join('');
    const label = LABELS.find(l => head.startsWith(l));
    const td = (row.match(/<td class="menu">([\s\S]*?)<\/td>/) || [])[1];
    if (!label || !td) continue;
    const [name = '', ...dishes] = lines((td.match(/<ul>[\s\S]*?<\/ul>/) || [])[0]).map(s => s.replace(/\s*\([^()]*:[^()]*\)/g, '')).filter(s => s && !s.includes(':'));
    const pay = lines((td.match(/<p class="pay">([\s\S]*?)<\/p>/) || [])[1]).join('');
    const price = pay.replace(/\d{4,}/g, n => Number(n).toLocaleString('en-US')).replace(/(\d)(?![\d,]|원)/g, '$1원');
    (meals[label] ||= { label, time: (head.match(/\d{1,2}:\d{2}~\d{1,2}:\d{2}/) || [''])[0], menus: [] }).menus.push({ name, price, dishes });
  }
  return LABELS.map(l => meals[l]).filter(Boolean);
}

const MENU = 'https://www.hufs.ac.kr/cafeteria/hufs/1/getMenu';

export default {
  name: '한국외국어대학교',
  link: () => 'https://www.hufs.ac.kr/hufs/11318/subview.do',
  load: date => each([['h101', '인문관식당'], ['h102', '교수회관식당']], async ([id, name]) => {
    const [y, m, d] = date.split('-').map(Number);
    const body = `selCafId=${id}&selWeekFirstDay=${d}&selWeekLastDay=${d}&selYear=${y}&selMonth=${m}`;
    return { name, meals: parse(await page(MENU, { method: 'POST', body, headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }), date) };
  })
};
