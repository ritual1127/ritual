import { LABELS, cells, lines, page } from '../campus-lib.js';

// 전북대: 식당(진수원·의대식당·후생관)마다 한 주(월~금) 표 한 장. 칸마다 data-date가 있어 그 날짜 칸만 읽는다.
// 끼니 칸(점심=중식)은 rowspan으로 여러 줄을 덮어 앞 줄 값을 이어 쓰고, 메뉴 이름은 줄 끝 칸(백반·특식·돈까스류…). "고기*소스"의 *는 &로
export function parse(html, date) {
  return html.split('<div class="com-move-box-02"').slice(1).map(block => {
    const name = lines((block.match(/<p class="title">([\s\S]*?)<\/p>/) || [])[1])[0] || '';
    const price = (block.match(/구성원\s*:\s*([\d,]+원)/) || [])[1] || '';
    const table = (block.split('<caption>식단</caption>')[1] || '').split('</table>')[0];
    const meals = [];
    let raw;
    for (const row of cells(table.split(/<tbody>/i)[1], 'tr')) {
      raw = lines((row.match(/<th class="type-02"[^>]*>([\s\S]*?)<\/th>/) || [])[1])[0] || raw;
      const label = raw === '점심' ? '중식' : raw;
      const cell = (row.match(new RegExp(`<td[^>]*data-date="${date}"[^>]*>([\\s\\S]*?)</td>`)) || [])[1];
      const dishes = lines(cell).flatMap(s => s.split(/\s+\/\s+/)).map(s => s.replace(/\*/g, '&').trim()).filter(s => s && s !== '운영없음');
      if (!LABELS.includes(label) || !dishes.length) continue;
      let meal = meals.find(m => m.label === label);
      if (!meal) {
        const time = block.match(new RegExp(`>${raw}</th>\\s*<td>\\D*(\\d{1,2}:\\d{2})\\s*~\\s*(\\d{1,2}:\\d{2})`));
        meals.push(meal = { label, time: time ? `${time[1]}~${time[2]}` : '', menus: [] });
      }
      meal.menus.push({ name: (lines(cells(row, 'th').pop())[0] || '').replace(/\*/g, '&'), price, dishes });
    }
    return { name, meals };
  }).filter(place => place.meals.length);
}

const PAGE = 'https://www.jbnu.ac.kr/web/unvrslife/campuslife/cafeteria.do';

// 식단 조각(dataAjax.do)은 세션 쿠키와 CSRF 토큰이 있어야 준다: 식단 페이지를 먼저 받아(캐시 없이) 둘을 얻는다
async function load(date) {
  const res = await fetch(PAGE, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; SeongjeokMeal/1.0; +https://naver1.cloud/todayfood/)' } });
  if (!res.ok) throw new Error(`www.jbnu.ac.kr ${res.status}`);
  const token = ((await res.text()).match(/name="_csrf" content="([^"]+)"/) || [])[1] || '';
  const cookie = res.headers.getSetCookie().map(c => c.split(';')[0]).join('; ');
  const html = await page(PAGE.replace('.do', '/dataAjax.do'), { method: 'POST', body: 'type=day', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Cookie: cookie, 'X-CSRF-Token': token } });
  return parse(html, date);
}

export default { name: '전북대학교', link: () => PAGE, load };
