import { LABELS, decode, each, menusOf, page } from '../campus-lib.js';

// 아주대: 식당마다 날짜(date=) 한 장. 아침·점심·저녁 칸(<pre>)에 줄글로 "< A 코너 >"·"[B코너]" 코너 이름과 메뉴가 있다("<"가 그대로라 태그로 지우지 않고 줄로 읽는다).
// "★ 직화 ★"·"[11:00 ~ 14:00]"·"한정수량"은 지우고 운영시간·예약 안내(시각·"…니다."·※·*로 시작) 줄은 뺀다. 분식 칸은 날마다 같은 메뉴판이라 뺀다.
// 운영시간은 식당 소개 글의 "아침 08:00 - 09:50"·"중식 : 11:00 ~ 14:00"(학기 중, 처음 나온 것)에서
const KINDS = { breakfast: LABELS[0], lunch: LABELS[1], dinner: LABELS[2] };
const NAMES = { 아침: LABELS[0], 조식: LABELS[0], 점심: LABELS[1], 중식: LABELS[1], 저녁: LABELS[2], 석식: LABELS[2] };

export function parse(html) {
  const about = (html.match(/b-location-box[\s\S]*?<pre>([\s\S]*?)<\/pre>/) || [])[1] || '';
  const times = {};
  for (const [, word, from, to] of decode(about).matchAll(/(아침|점심|저녁|조식|중식|석식)\s*:?\s*(\d{1,2}:\d{2})\s*[-~]\s*(\d{1,2}:\d{2})/g)) times[NAMES[word]] ||= `${from}~${to}`;
  return [...html.matchAll(/<div class="b-menu-day (breakfast|lunch|dinner)">\s*<pre>([\s\S]*?)<\/pre>/g)].map(([, kind, pre]) => {
    const list = decode(pre).split('\n')
      .map(s => s.replace(/★[^★]*★|한정수량/g, '').replace(/(\S)\s*\[[^\]]*\]/g, '$1').replace(/^&/, '').replace(/\s+/g, ' ').trim())
      .filter(s => s && !/^[※*(]|\d{1,2}:\d{2}|니다\.?$/.test(s)).map(s => s.replace(/\*/g, '&'));
    return { label: KINDS[kind], time: times[KINDS[kind]] || '', menus: menusOf(list).filter(menu => menu.dishes.length) };
  }).filter(meal => meal.menus.length);
}

const BOARD = 'https://www.ajou.ac.kr/kr/life/food.do';

export default {
  name: '아주대학교',
  link: date => `${BOARD}?mode=view&articleNo=363910&date=${date}`,
  load: date => each([['363910', '기숙사식당'], ['220', '학생식당'], ['221904', '교직원식당']],
    async ([no, name]) => ({ name, meals: parse(await page(`${BOARD}?mode=view&articleNo=${no}&date=${date}`)) }))
};
