import { LABELS, page } from '../campus-lib.js';

// 연세대(신촌): 주간식단 페이지가 이번 주(월~일) 식단을 weekData JSON으로 심어 둔다. 날짜가 없어 요일 순서로 고르고, 이번 주가 아니면 빈 목록.
// 코너 이름에 아침·조식/중식/석식이 없으면 메뉴마다 붙은 "OXX"(아침·점심·저녁)로 끼니를 나눈다. 영어 번역 줄은 빼고, 마이보글(매일 같은 라면 메뉴판)도 뺀다.
// 가격 없는 메뉴는 앞 메뉴의 반찬, 자율바·공통메뉴·샐러드바는 학교 페이지처럼 가격 없이 반찬 묶음으로
const URL = 'https://www.yonsei.ac.kr/ysdiet/ytop/list.do';
const MEAL = [/조식|아침/, /중식|점심/, /석식|저녁/];
const monday = date => { const d = new Date(`${date}T00:00:00Z`); d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7); return d.toISOString().slice(0, 10); };
const won = s => { const n = (String(s).match(/\d[\d,]*/) || [''])[0].replace(/,/g, ''); return +n ? `${n.replace(/\B(?=(\d{3})+$)/g, ',')}원` : ''; };
const dishes = s => {
  const all = String(s).split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const ko = all.filter(l => /[가-힣]/.test(l)).map(l => l.replace(/\s+[A-Za-z][\x20-\x7e]*$/, ''));
  return (ko.length ? ko : all.slice(0, 1)).flatMap(l => l.split(/,\s*/)).map(l => l.replace(/\*/g, '&').trim()).filter(Boolean);
};

export function parse(html, date) {
  const week = JSON.parse((html.match(/var weekData = (\[[\s\S]*?\]);\s*\n/) || [])[1] || '[]');
  const campus = (week[(new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7] || []).find(c => c.cls === 'sc');
  return (campus ? campus.refectory : []).map(r => {
    const meals = LABELS.map(label => ({ label, time: '', menus: [] }));
    for (const type of r.type) {
      const corner = type.name.replace(/\s+/g, ' ').replace(/\s*\/\s*/g, '/').trim();
      if (corner.includes('마이보글')) continue;
      const fixed = MEAL.findIndex(re => re.test(corner));
      const name = corner.replace(/조식|중식|석식|아침|점심|저녁|[()]/g, '').trim();
      const start = meals.map(m => m.menus.length);
      for (const item of type.item) {
        const parts = dishes(item.name);
        const price = /자율바|공통메뉴|샐러드바/.test(corner) ? '' : won(item.price);
        for (const i of fixed >= 0 ? [fixed] : [0, 1, 2].filter(i => item.time?.[i] === 'O')) {
          const menus = meals[i].menus, last = menus.length > start[i] && menus[menus.length - 1];
          if (!price && last) last.dishes.push(...parts);
          else if (type.item.length === 1 || !price) menus.push({ name, price, dishes: [...parts] });
          else menus.push({ name: parts[0], price, dishes: parts.slice(1) });
        }
      }
    }
    return { name: r.name, meals: meals.filter(m => m.menus.length) };
  }).filter(place => place.meals.length);
}

// 페이지는 늘 이번 주만 보여 준다. ?w=월요일 은 학교 서버가 무시하는 값으로, 주가 바뀌면 Cloudflare 캐시도 새로 받게 한다
const thisWeek = date => monday(date) === monday(new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10));

export default {
  name: '연세대학교',
  link: () => URL,
  load: async date => thisWeek(date) ? parse(await page(`${URL}?w=${monday(date)}`), date) : []
};
