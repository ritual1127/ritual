import assert from 'node:assert/strict';
import { parse } from '../src/campus/jnu.js';

const box = (op, head, rows) => `<div class="menu-container" data-isoperating='${op}'>
<p class="mar_b10 mar_t30">
  ${head}
  <input type="hidden" name="x" value="7" />
</p>
<table class="type1"><thead><tr><th>날짜</th><th>메뉴명</th><th>내용</th></tr></thead><tbody>
${rows.map(([d, n, c]) => `<tr><td class="food_month">${d}</td><td align="left">${n}</td><td align="left">${c}</td></tr>`).join('\n')}
<tr id="emptyData" class="d-none"><td colspan="3">등록된 식단표가 존재하지 않습니다.</td></tr>
</tbody></table></div>`;

const html = `<div class="meal"><div class="cont-b">
<h5>용봉 - 제1학생마루식당  : 062-530-0340 </h5>
${box('N', '한식 : 2,000원', [['12-09 (수)', '한식', '흰쌀밥, 김']])}
${box('Y', '조식-한식 : 1,000원\n(08:00-09:00)', [['12-09 (수)', '한식', '흰쌀밥, 유부주머니두부국, 배추김치'], ['12-10 (목)', '한식', '흰쌀밥, 얼갈이순대국']])}
${box('Y', '중식-간편식(To Go) (임시 중단) : 5,500원\n(11:30-13:30)', [])}
${box('Y', '중식-한식 : 5,500원\n(11:10-13:30)', [['12-09 (수)', '한식', '흰쌀밥, 김치찌개, 동그랑땡전&amp;케찹']])}
${box('Y', '중식-일품 : 5,500원\n(11:30-13:30)', [['12-09 (수)', '일품', '치킨가라아게마요덮밥, 단무지']])}
${box('Y', '분식 : 메뉴별 가격 상이\n(14:00-16:00)', [['12-09 (수)', '분식', '라면']])}
</div>
<div class="cont-b">
<h5>여수 - 학생회관  : 061-659-6216 </h5>
${box('Y', '중식 : 5,500원\n(11:40-13:20)', [['12-09 (수)', '백반식/분식', '쌀밥, 비빔밥*고추장, 배추김치 / 치킨까스세트']])}
</div></div>`;

assert.deepEqual(parse(html, '2026-12-09'), [
  { name: '용봉 제1학생마루식당', meals: [
    { label: '조식', time: '08:00~09:00', menus: [{ name: '한식', price: '1,000원', dishes: ['흰쌀밥', '유부주머니두부국', '배추김치'] }] },
    { label: '중식', time: '11:10~13:30', menus: [
      { name: '한식', price: '5,500원', dishes: ['흰쌀밥', '김치찌개', '동그랑땡전&케찹'] },
      { name: '일품', price: '5,500원', dishes: ['치킨가라아게마요덮밥', '단무지'] }
    ] }
  ] },
  { name: '여수 학생회관', meals: [
    { label: '중식', time: '11:40~13:20', menus: [{ name: '백반식/분식', price: '5,500원', dishes: ['쌀밥', '비빔밥&고추장', '배추김치', '치킨까스세트'] }] }
  ] }
]);

// 주말(줄 없는 날) → 빈 목록
assert.deepEqual(parse(html, '2026-12-12'), []);
console.log('campus-jnu ok');
