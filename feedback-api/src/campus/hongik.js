import { decode, page } from '../campus-lib.js';

// 홍익대(서울): 식당 페이지가 부르는 JSON(APICipher2.jsp)에 그 주(월~금) 식단이 식당·끼니별로 URL 인코딩되어 온다.
// PRICELEVEL이 끼니 순서(학생식당 0 아침·1,2 점심 두 코너·3 저녁, 교직원식당 0 점심·1 저녁), 운영시간은 식당 정보의 "08:00~09:00(조식)"에서.
// "입력대기중"은 빈 칸, "돈까스*타르s"의 *는 &로
const LEVELS = { 2: ['중식', '석식'], 3: ['조식', '중식', '중식', '석식'] };
const text = s => decode(decodeURIComponent(String(s || '').replace(/\+/g, ' ')));

export function parse(json, date) {
  const { RESTINFO = [], RESTDATA = [] } = JSON.parse(json);
  const day = date.replace(/-/g, '');
  return RESTINFO.filter(info => LEVELS[info.REST_NO]).map(info => {
    const times = Object.fromEntries([...text(info.WORK).matchAll(/([\d:]+~[\d:]+)\((조식|중식|석식)\)/g)].map(m => [m[2], m[1]]));
    const meals = [];
    RESTDATA.filter(r => r.REST_NO === info.REST_NO && r.MENU_DATE === day).sort((a, b) => a.PRICELEVEL - b.PRICELEVEL).forEach(r => {
      const label = LEVELS[info.REST_NO][r.PRICELEVEL];
      const dishes = text(r.MENU).split('\n').map(s => s.replace(/\*/g, '&').trim()).filter(s => s && !/^(입력대기중|휴무|-)$/.test(s));
      if (!label || !dishes.length) return;
      let meal = meals.find(m => m.label === label);
      if (!meal) meals.push(meal = { label, time: times[label] || '', menus: [] });
      meal.menus.push({ name: '', price: '', dishes });
    });
    return { name: text(info.NAME), meals };
  }).filter(place => place.meals.length);
}

const api = date => {
  const [y, m, d] = date.split('-');
  return `https://www.hongik.ac.kr/sso/APICipher2.jsp?data=${encodeURIComponent(JSON.stringify({ url: '/homepage/get_food_list.php', url2: `&CAMPUS=0&YEAR=${y}&MONTH=${m}&DAY=`, url3: d }))}`;
};

export default {
  name: '홍익대학교',
  link: () => 'https://www.hongik.ac.kr/kr/life/seoul-cafeteria-view.do?articleNo=5414&restNo=3',
  load: async date => parse(await page(api(date)), date)
};
