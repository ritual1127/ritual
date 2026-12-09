import { LABELS, lines, page } from '../campus-lib.js';

// 숭실대: 생협(soongguri.com) 식단 페이지가 sdt 날짜 하루의 식당별 표를 준다. 코너 머리 칸("점심 1코너"·"평일 : 11:20~14:00") 줄 다음 줄에 같은 순서로 메뉴 칸.
// 메뉴 칸은 편집기에서 붙여 넣은 글이라 칸 안에 표가 또 있어 칸을 "dotted" 테두리로 자른다. "[Hot Pot]"은 코너 이름, "★ 부대찌개 - 5.0"은 대표 메뉴와 가격(천 원),
// 가격만 적은 요약 줄·영어 번역 줄·♥·안내 문장(다섯 낱말 넘는 줄)은 빼고 "*알러지유발식품"부터는 버린다. 스넥코너는 날마다 같은 메뉴판이라 뺀다
export function parse(html) {
  return html.split('class="rest_nm">').slice(1).map(sec => {
    const heads = [...sec.matchAll(/class="rest_mn"[^>]*>([\s\S]*?)<\/td>/g)].map(m => lines(m[1]));
    const bodies = sec.split(/<td[^>]*dotted #999999[^>]*>/).slice(1).map(p => lines(p.split(/<td[^>]*class="rest_mn"|<td colspan="6"/)[0].replace(/<\/t[dr]>/gi, '<br>')));
    const meals = [];
    heads.forEach((head, i) => {
      const label = LABELS[[/^(조식|아침)/, /^(중식|점심)/, /^(석식|저녁)/].findIndex(re => re.test(head[0]))];
      const list = bodies[i] || [];
      const end = list.findIndex(s => s.startsWith('*'));
      const menu = { name: '', price: '', dishes: [] };
      const add = s => menu.dishes.push(...s.replace(/^★\s*/, '').replace(/\*/g, '&').split(/\s*,\s+|\s+&\s+/));
      for (const line of end < 0 ? list : list.slice(0, end)) {
        const corner = line.match(/^\[(.+)\]$/);
        const priced = line.match(/^(.*?)\s*-?\s*(\d+\.\d)$/);
        if (corner) menu.name = corner[1];
        else if (priced) {
          menu.price ||= `${Math.round(priced[2] * 1000).toLocaleString('en-US')}원`;
          if (line.startsWith('★')) add(priced[1]);
        } else if (/[가-힣]/.test(line) && !line.startsWith('♥') && !/(\S+\s+){4}/.test(line)) add(line);
      }
      if (!label || !menu.dishes.length) return;
      let meal = meals.find(m => m.label === label);
      if (!meal) meals.push(meal = { label, time: (head.join(' ').match(/\d{1,2}:\d{2}\s*~\s*\d{1,2}:\d{2}/) || [''])[0].replace(/\s/g, ''), menus: [] });
      meal.menus.push(menu);
    });
    return { name: sec.slice(0, sec.indexOf('<')).trim(), meals };
  }).filter(place => place.name !== '스넥코너' && place.meals.length);
}

const url = date => `https://soongguri.com/main.php?mkey=2&w=3&l=1&sdt=${date.replace(/-/g, '')}`;

export default {
  name: '숭실대학교',
  link: url,
  load: async date => parse(await page(url(date)))
};
