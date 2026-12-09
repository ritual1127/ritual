import { LABELS, decode, each, menusOf, page } from '../campus-lib.js';

// 이화여대: 식당마다 한 주(월~일)가 한 장(srDt=그 주의 아무 날). "(12.09)" 칸에서 조식·중식·석식 <pre>를 줄로 읽는다.
// <pre> 안 "<천원의 아침밥>"은 태그가 아닌 글자라 태그를 지우지 않는다. "일품)"은 "(일품)"으로, "1.돈까스"의 번호·"휴무"·"선착순 150명"은 빼고,
// "아점:10시30-1시30분"은 시간으로, "콩나물밥*양념장"의 *는 &로
export function parse(html, date) {
  const box = html.indexOf('b-menu-box');
  const at = box < 0 ? -1 : html.indexOf(`(${date.slice(5).replace('-', '.')})`, box);
  if (at < 0) return [];
  return html.slice(at, html.indexOf('</li>', at)).split('b-menu b-menu-').slice(1).map(part => {
    const list = decode((part.match(/<pre>([\s\S]*?)<\/pre>/) || [])[1] || '').split('\n').map(s => s.replace(/\s+/g, ' ').trim())
      .filter(s => s && !/^휴 ?무$|^선착순/.test(s));
    const time = (list.find(s => /\d시/.test(s)) || '').replace(/^[^:]*:\s*/, '');
    const menus = menusOf(list.filter(s => !/\d시/.test(s)).map(s => s.replace(/^([^()]+)\)$/, '($1)').replace(/^\d+\.\s*/, '').replace(/\*/g, '&')));
    return { label: LABELS['bld'.indexOf(part[0])], time, menus };
  }).filter(meal => meal.label && meal.menus.length);
}

const URL = 'https://www.ewha.ac.kr/ewha/life/restaurant.do';

export default {
  name: '이화여자대학교',
  link: () => URL,
  load: date => each([[339841, 'I-House 학생식당'], [899, '한우리집 식당'], [900, 'E-House 식당(201동)'], [903, '진·선·미관 식당'], [905, '공대식당']],
    async ([no, name]) => ({ name, meals: parse(await page(`${URL}?mode=view&articleNo=${no}&srDt=${date}`), date) }))
};
