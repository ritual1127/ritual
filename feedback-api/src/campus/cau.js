import { LABELS, page } from '../campus-lib.js';

// 중앙대(서울): 포털 첫 화면 "식단표"가 부르는 JSON. 조식·중식·석식을 따로(tabs2=10·20·40), 날짜는 오늘에서 며칠 뒤인지(daily)로 묻는다.
// 줄마다 식당·코스("중식(한식)")·시간·가격·반찬(쉼표로 이음)이 있어 식당별로 묶고 코스 괄호 안을 메뉴 이름으로. "<일품>비빔밥"은 "일품 · 비빔밥"
const URL = 'https://mportal.cau.ac.kr/portlet/p005/p005.ajax';

export function parse(texts, date) {
  const places = [];
  for (const row of texts.flatMap(text => JSON.parse(text).list || [])) {
    const label = LABELS.find(l => String(row.course).startsWith(l));
    const dishes = String(row.menuDetail || '').split(/[,\n]/).map(s => s.replace(/^<([^<>]+)>\s*/, '$1 · ').replace(/\*/g, '&').trim())
      .filter(s => s && !/^※|^-+$|휴무|미운영/.test(s));
    if (!label || row.date !== date.replace(/-/g, '.') || !dishes.length) continue;
    let place = places.find(p => p.name === row.rest);
    if (!place) places.push(place = { name: row.rest, meals: [] });
    let meal = place.meals.find(m => m.label === label);
    if (!meal) place.meals.push(meal = { label, time: row.time || '', menus: [] });
    meal.menus.push({ name: ((row.course.match(/\((.+)\)/) || [])[1] || '').replace(label, ''), price: /\d/.test(row.price) ? row.price.replace(/\s+/g, '') : '', dishes });
  }
  return places;
}

export default {
  name: '중앙대학교',
  link: () => 'https://mportal.cau.ac.kr/main.do',
  load: async date => {
    const daily = Math.round((Date.parse(date) - Date.parse(new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10))) / 864e5);
    const ask = tabs2 => page(URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tabs: '1', tabs2, daily }) });
    return parse(await Promise.all(['10', '20', '40'].map(ask)), date);
  }
};
