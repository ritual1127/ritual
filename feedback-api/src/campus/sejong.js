import { LABELS, page } from '../campus-lib.js';

// 세종대: 식당안내 페이지의 "오늘의 메뉴" 창이 부르는 JSON(mode=getMenuList)에 계절밥상의 앞뒤 며칠 식단이 끼니(mealName)별 한 줄씩 온다.
// 반찬은 " · "로 이어져 있고, "(면이 불을 수 있어서 … 제공합니다)" 같은 괄호 안내는 지운다.
// 산들푸드·진관키친은 날마다 같은 메뉴판(fixed)이라 뺀다
export function parse(json, date) {
  const meals = [];
  for (const item of JSON.parse(json).items || []) {
    const label = LABELS.find(l => l === item.mealName);
    const dishes = String(item.menuName || '').replace(/\s*\([^()]*니다[^()]*\)/g, '').split('·').map(s => s.trim()).filter(Boolean);
    if (item.menuDate !== date || !label || !dishes.length) continue;
    let meal = meals.find(m => m.label === label);
    if (!meal) meals.push(meal = { label, time: '', menus: [] });
    meal.menus.push({ name: '', price: item.price ? `${Number(item.price).toLocaleString('en-US')}원` : '', dishes });
  }
  meals.sort((a, b) => LABELS.indexOf(a.label) - LABELS.indexOf(b.label));
  return meals.length ? [{ name: '계절밥상(군자관 6층)', meals }] : [];
}

const PAGE = 'https://www.sejong.ac.kr/kor/unilife/cafeteria-info.do';

export default {
  name: '세종대학교',
  link: () => PAGE,
  load: async date => parse(await page(`${PAGE}?mode=getMenuList&placeId=1`), date)
};
