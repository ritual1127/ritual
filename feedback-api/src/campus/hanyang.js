import { LABELS, lines, page } from '../campus-lib.js';

// 한양대(서울): 학교 F&B 사이트가 하루 한 장(?date=)에 식당 다섯 곳을 모두 보여 주고, 학생식당의 천원의 아침밥·오늘의 라면·오늘의 컵밥은 아래 칸에 따로 있다.
// 메뉴마다 분류("조식"·"중식 - Korean Dining"·"한식")·이름·곁들임·가격. 분류에 끼니가 없으면(한식·양식·즉석) 중식으로.
// 이름이 반찬을 띄어 쓴 줄(3개 이상)이면 반찬으로 나누고 앞의 "[백반식]"은 메뉴 이름으로, 곁들임의 "-"·"."·"(라면 마지막 주문 …)"은 뺀다.
// 운영시간은 식당 안내의 "중 식 < 11:00~14:00 >"·"천원의 아침밥[백반식] < 08:00~09:00 >"에서
const URL = 'https://fnb.hanyang.ac.kr/front/fnbmMdMenu';
const MEAL = [/조식|아침/, /중식|점심/, /석식|저녁/];
const HOURS = ['조\\s*식|아침', '중\\s*식', '석\\s*식'];
const EXTRA = ['donation', 'ramen', 'cupbob'];
const field = (html, cls) => lines((html.match(new RegExp(`<(?:p|span) class="${cls}"[^>]*>([\\s\\S]*?)</(?:p|span)>`)) || [])[1]).join(' ');

const menuOf = item => {
  const title = field(item, 'title').replace(/\*/g, '&'), desc = field(item, 'desc').replace(/\*/g, '&');
  const tags = [...title.matchAll(/\[([^\]]+)\]/g)].map(m => m[1].trim());
  const rest = title.replace(/^(\s*\[[^\]]*\])+\s*/, '').trim();
  const words = rest.split(/\s+/).filter(Boolean).reduce((out, w) => (w.startsWith('&') && out.length ? out[out.length - 1] += w : out.push(w), out), []);
  const set = tags.length > 0 || words.length >= 3;
  const extra = /^[-.]*$|^\(.*\)$/.test(desc) ? [] : desc.split(/\s+\/\s+|\s+/).filter(Boolean);
  const price = /[1-9]/.test(field(item, 'price')) ? field(item, 'price').replace(/\s+/g, '') : '';
  return { name: set ? tags.join(' · ') : rest, price, dishes: [...(set ? words : []), ...extra] };
};

export function parse(html, date) {
  if (!html.includes(`<span class="date">${date}`)) return [];
  const [today = '', ...extras] = html.split('<section class="section-menu section-menu-').slice(1);
  const places = today.split('<div class="menu-slide-item').slice(1).map(shop => {
    const [head, tail = ''] = shop.split('shop-info-container');
    const info = lines((tail.match(/운영시간<\/th>\s*<td>([\s\S]*?)<\/td>/) || [])[1]);
    const meals = LABELS.map((label, i) => {
      const hours = info.map(s => s.match(new RegExp(`(?:${HOURS[i]})[^<>]*<\\s*([\\d:]+\\s*~\\s*[\\d:]+)\\s*>`))).find(Boolean);
      return { label, time: hours ? hours[1].replace(/\s/g, '') : '', menus: [] };
    });
    for (const item of head.split(' id="menu-').slice(1)) {
      const i = MEAL.findIndex(re => re.test(field(item, 'category')));
      meals[i < 0 ? 1 : i].menus.push(menuOf(item));
    }
    return { name: field(head, 'location'), meals };
  });
  const student = places.find(place => place.name === '학생식당');
  for (const section of extras) {
    const i = EXTRA.indexOf(section.slice(0, section.indexOf('"')));
    if (student && i >= 0) student.meals[i].menus.push(...section.split(' id="menu-').slice(1).map(menuOf));
  }
  return places.map(place => ({ name: place.name, meals: place.meals.filter(m => m.menus.length) })).filter(place => place.meals.length);
}

export default {
  name: '한양대학교',
  link: date => `${URL}?date=${date}`,
  load: async date => parse(await page(`${URL}?date=${date}`), date)
};
