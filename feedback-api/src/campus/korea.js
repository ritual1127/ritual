import { LABELS, cells, each, lines, menusOf, page } from '../campus-lib.js';

// 고려대(안암): 식당마다 한 주(월~일)가 한 장. 줄마다 날짜(th)·식단구분(rowspan 칸, 아래 줄로 이어짐)·식단제목·식단내용 칸.
// 식당마다 적는 법이 달라 원산지 줄("(우육:호주산)")은 빼고, "₩6,000"·"1,000₩"은 "6,000원"으로, 한글 반찬을 띄어 쓴 긴 줄(5개 이상)은 나누고("김동욱의 덮밥"은 붙여 둠),
// "&"로 시작하는 줄은 앞 줄에 잇는다. 끝에 홀로 있는 가격은 그 칸 전체의 가격
const VIEW = 'https://www.korea.ac.kr/diet/ko';
const MEAL = [/조식|아침/, /중식|점심/, /석식|저녁/];
const monday = date => { const d = new Date(`${date}T00:00:00Z`); d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7); return d.toISOString().slice(0, 10); };

export function parse(html, date) {
  const day = `${date.replace(/-/g, '.')}.`;
  const meals = [];
  let at = '', kind = '';
  for (const row of cells((html.match(/<tbody>([\s\S]*?)<\/tbody>/) || [])[1], 'tr')) {
    const th = row.match(/<th[^>]*>([\s\S]*?)<\/th>/);
    if (th) at = lines(th[1])[0] || '';
    const spanned = row.match(/<td class="bdrLeft" rowspan="\d+">([\s\S]*?)<\/td>/);
    if (spanned) kind = lines(spanned[1]).join(' ');
    const content = row.match(/<td class="left">([\s\S]*?)<\/td>/);
    if (at !== day || !content) continue;
    const title = lines((row.match(/<td class="bdrLeft">([\s\S]*?)<\/td>/) || [])[1]).join(' ') || kind;
    const label = LABELS[MEAL.findIndex(re => re.test(`${kind} ${title}`))];
    if (!label) continue;
    const list = lines(content[1])
      .map(s => s.replace(/₩\s*([\d,]+)|([\d,]+)\s*₩/g, (_, a, b) => `${a || b}원`))
      .filter(s => !/^\(.*:.*산\)$/.test(s) && !/^[-※]/.test(s))
      .map(s => s.replace(/^\(\s*(.*?)\s*:\s*(.*?)\s*\)$/, '$1: $2').replace(/\*/g, '&'))
      .reduce((out, s) => (s.startsWith('&') && out.length ? out[out.length - 1] += s : out.push(s), out), [])
      .flatMap(s => { const words = s.split(/(?<!의) /); return words.length >= 5 && words.every(w => /[가-힣]/.test(w)) ? words : [s]; });
    const price = /^[\d,]+원$/.test(list[list.length - 1]) ? list.pop() : '';
    const menus = menusOf(list);
    if (!menus.length) continue;
    if (!menus[0].name) Object.assign(menus[0], { name: title.replace(/조식|중식|석식/g, '').trim().replace(/^\((.*)\)$/, '$1'), price: menus[0].price || price });
    let meal = meals.find(m => m.label === label);
    if (!meal) meals.push(meal = { label, time: '', menus: [] });
    meal.menus.push(...menus);
  }
  return meals.sort((a, b) => LABELS.indexOf(a.label) - LABELS.indexOf(b.label));
}

export default {
  name: '고려대학교',
  link: () => 'https://www.korea.ac.kr/ko/508/subview.do',
  load: date => each([[13, '학생회관 학생식당'], [9, '애기능생활관 식당'], [11, '산학관 식당'], [10, '안암학사 식당']],
    async ([no, name]) => ({ name, meals: parse(await page(`${VIEW}/${no}/view.do?monday=${monday(date).replace(/-/g, '.')}`), date) }))
};
