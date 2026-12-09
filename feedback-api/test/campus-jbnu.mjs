import assert from 'node:assert/strict';
import { parse } from '../src/campus/jbnu.js';

const td = (date, text, span = 1) => `<td colspan="${span}" class="dietTd " data-date="${date}">
<pre>
  <font>${text}</font>
</pre>
</td>`;

const html = `<ul class="com-tab-list-09" id="restaurantUl"><li><a href="javascript:;" data-code="SC_0000000643" data-cnt="1">진수원</a></li></ul>
<div class="com-move-box-02" id="restaurant1"><div class="txt-box"><p class="title">진수원</p><p class="date">2026년 12월 2째주 (2026-12-07 ~ 2026-12-11)</p></div></div>
<div class="com-txt-box-01"><table><caption>점심 석식</caption><tbody>
<tr><th trans-replace="점심">점심</th><td>평일 11:30 ~ 14:00</td><td>주말·공휴일 미운영</td></tr>
<tr><th>석식</th><td>평일 17:30 ~ 19:00</td><td>주말·공휴일 미운영</td></tr>
</tbody></table>
<table><caption>식당 메뉴 가격</caption><tbody><tr><th rowspan="4">백반</th></tr><tr><td>구성원 : 7,000원</td></tr><tr><td>외부인 : 8,500원</td></tr></tbody></table></div>
<div class="com-tbl-wrap type-05 scroll"><table><caption>식단</caption><thead><tr><th colspan="3">구분</th><th data-date="2026-12-08"><font>화요일</font></th><th data-date="2026-12-09"><font>수요일</font></th></tr></thead><tbody>
<tr><th class="type-02" rowspan="1" colspan="1" >조식</th><th class="type-03" rowspan="1" colspan="1">한식</th><th class="type-03" colspan="1">백반</th>
${td('2026-12-08', '운영없음', 2)}</tr>
<tr><th class="type-02" rowspan="1" colspan="1" trans-replace="점심">점심</th><th class="type-03" rowspan="1" colspan="1">한식</th><th class="type-03" colspan="1">백반</th>
${td('2026-12-08', '표고들깨미역국\n치즈순살찜닭')}
${td('2026-12-09', '청국장찌개\n콩나물대패삼겹불고기\n계란볶음밥*자장소스')}</tr>
</tbody></table></div>
<div class="com-move-box-02" id="restaurant3"><div class="txt-box"><p class="title">후생관</p></div></div>
<div class="com-txt-box-01"><table><caption>점심 석식</caption><tbody>
<tr><th trans-replace="점심">점심</th><td>평일 11:30 ~ 14:00</td><td>주말·공휴일 미운영</td></tr>
</tbody></table></div>
<div class="com-tbl-wrap type-05 scroll"><table><caption>식단</caption><thead><tr><th colspan="3">구분</th></tr></thead><tbody>
<tr><th class="type-02" rowspan="3" colspan="1" trans-replace="점심">점심</th><th class="type-03" rowspan="2" colspan="1">한식</th><th class="type-03" colspan="1">찌개*돌솥</th>
${td('2026-12-09', '돼지갈비찜&amp;넙적당면\n계란후라이')}</tr>
<tr><th class="type-03" colspan="1">돌솥</th>
${td('2026-12-09', '운영없음')}</tr>
<tr><th class="type-03" rowspan="1" colspan="1">분식</th><th class="type-03" colspan="1">라면</th>
${td('2026-12-09', '신라면 / 치즈라면')}</tr>
</tbody></table></div>`;

assert.deepEqual(parse(html, '2026-12-09'), [
  { name: '진수원', meals: [
    { label: '중식', time: '11:30~14:00', menus: [{ name: '백반', price: '7,000원', dishes: ['청국장찌개', '콩나물대패삼겹불고기', '계란볶음밥&자장소스'] }] }
  ] },
  { name: '후생관', meals: [
    { label: '중식', time: '11:30~14:00', menus: [
      { name: '찌개&돌솥', price: '', dishes: ['돼지갈비찜&넙적당면', '계란후라이'] },
      { name: '라면', price: '', dishes: ['신라면', '치즈라면'] }
    ] }
  ] }
]);

// 주말(그 날짜 칸 없음) → 빈 목록
assert.deepEqual(parse(html, '2026-12-12'), []);
console.log('campus-jbnu ok');
