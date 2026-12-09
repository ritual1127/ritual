import { LABELS, cells, each, lines, menusOf, page } from '../campus-lib.js';

// 서울시립대: 한국어 식단 페이지는 SSO 확인으로 301이 나서, 같은 식단을 그대로 보여 주는 영문 페이지(bgndat=날짜)를 읽는다.
// 조식·중식·석식 칸이 줄바꿈 글이라 빈 줄로 나뉜 안내 문단("…니다", "*"로 시작)·영어 줄·원산지("우육:호주산")·열량을 빼고,
// "B코너"·"- 일반식 : 7,000원 -"은 메뉴 이름으로. 가격만 있는 이름("일반식") 바로 뒤 "A코너"는 "일반식 · A코너"로 합친다.
// 이룸라운지 "고급식"(PDR 예약자 전용)과 오후에 똑같이 다시 적힌 코너(라면 A코너)는 뺀다
export function parse(html) {
  const body = (html.match(/<table class="table1">[\s\S]*?<tbody>([\s\S]*?)<\/tbody>/) || [])[1];
  return cells(body, 'td').map((td, i) => {
    const time = (td.match(/(\d{1,2}:\d{2})\s*~\s*(\d{1,2}:\d{2})/) || []).slice(1).join('~');
    const list = td.split(/\n\s*\n/).filter(p => !/니다|바람|^\s*\*/.test(p)).flatMap(lines)
      .filter(s => /[가-힣]/.test(s) || !/[A-Za-z]/.test(s))
      .map(s => s.replace(/^-\s*(.+?)\s*:\s*([\d,]+원)\s*-$/, '[$1:$2]').replace(/^[A-Z]코너$/, '[$&]')
        .replace(/\s*\([A-Za-z][^()]*\)/g, '').replace(/(?<=[가-힣])\s*[A-Za-z][A-Za-z ]*(?=\(|$)/g, '').trim())
      .filter(s => s && !/^(운영시간\s*:\s*)?\d{1,2}:\d{2}\s*~|kcal|^\*/i.test(s) && (s.startsWith('[') || !s.includes(':')));
    const menus = menusOf(list).reduce((out, menu) => {
      const prev = out[out.length - 1];
      if (prev && !prev.dishes.length && !menu.price && menu.dishes.length) out[out.length - 1] = { ...menu, name: [prev.name, menu.name].filter(Boolean).join(' · '), price: prev.price };
      else out.push(menu);
      return out;
    }, []).filter((menu, j, all) => (menu.dishes.length || menu.price) && !menu.name.startsWith('고급식')
      && all.findIndex(other => JSON.stringify(other) === JSON.stringify(menu)) === j);
    return { label: LABELS[i], time, menus };
  }).filter(meal => meal.label && meal.menus.length);
}

const URL = 'https://uos.ac.kr/eng/web/uosFood/list';

export default {
  name: '서울시립대학교',
  link: date => `${URL}?rstcde=020&bgndat=${date.replace(/-/g, '')}`,
  load: date => each([['020', '학생회관 1층'], ['010', '100주년기념관 이룸라운지'], ['030', '양식당'], ['040', '자연과학관']],
    async ([code, name]) => ({ name, meals: parse(await page(`${URL}?rstcde=${code}&bgndat=${date.replace(/-/g, '')}`)) }))
};
