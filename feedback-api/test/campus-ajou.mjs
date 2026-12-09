import assert from 'node:assert/strict';
import { parse } from '../src/campus/ajou.js';

// 실제 페이지처럼: 식당 소개 <pre>(운영시간), 끼니마다 <div class="b-menu-day …"><pre> 줄글("<"가 그대로)
const page = (about, days) => `<div class="b-location-box"><p class="b-location">아주대학교 기숙사식당1층</p>
<pre>${about}</pre></div>
<div class="b-menu-box">${days}</div>`;
const html = page('푸디스트와 함께 새롭게 시작합니다.\n운영시간\n아침 08:00 - 09:50\n점심 11:00 - 14:00\n저녁 16:30 - 18:30', `
<!-- 아침 --><div class="b-menu-day breakfast">
<pre>< 천원의 아침밥 >
스팸마요덮밥
우동국
</pre></div>
<!-- 점심 --><div class="b-menu-day lunch">
<pre>< A 코너 > 
생선가스&타르소스
< B 코너 >
★ 직화 ★ 철판닭매콤볶음우동
< 오늘의 샐러드 >
★ 당일 조리 ★ 참치아보카도샐러드 [11:00 ~ 14:00] 한정수량</pre></div>
<!-- 저녁 --><div class="b-menu-day dinner">
<pre>김치볶음밥
&계란후라이
신선야채샐러드*2가지맛드레싱
< DIY샐러드- 나만의 샐러드 >
★ 원하는 토핑 선택 가능 ★
Foodist+ 어플에서 예약 가능합니다.
( 예약시간 당일 10:00 - 14:00 / 픽업시간 16:30 - 18:30 )
*위 메뉴는 시장 상황에 따라 변경 될 수 있습니다.</pre></div>
<!-- 분식 --><div class="b-menu-day snackBar">
<pre>셀프라면 6종 중 택1 + 토핑 </pre></div>`);

assert.deepEqual(parse(html), [
  { label: '조식', time: '08:00~09:50', menus: [{ name: '천원의 아침밥', price: '', dishes: ['스팸마요덮밥', '우동국'] }] },
  { label: '중식', time: '11:00~14:00', menus: [
    { name: 'A 코너', price: '', dishes: ['생선가스&타르소스'] },
    { name: 'B 코너', price: '', dishes: ['철판닭매콤볶음우동'] },
    { name: '오늘의 샐러드', price: '', dishes: ['참치아보카도샐러드'] }
  ] },
  { label: '석식', time: '16:30~18:30', menus: [{ name: '', price: '', dishes: ['김치볶음밥', '계란후라이', '신선야채샐러드&2가지맛드레싱'] }] }
]);
// 교직원식당 소개 글 "중식 : 11:00 ~ 14:00", 아침 칸엔 운영시간 안내만
assert.deepEqual(parse(page('&lt;학기중&gt;\n중식 : 11:00 ~ 14:00 / 석식 : 17:00 ~ 19:00\n&lt;방학중&gt;\n중식 : 11:00 ~ 14:00 / 석식 : 미운영',
  '<div class="b-menu-day breakfast">\n<pre>※운영시간 안내※\n증식(6,500원): 11:00~14:00</pre></div><div class="b-menu-day lunch">\n<pre>[A코너]\n매콤닭볶음</pre></div>')),
  [{ label: '중식', time: '11:00~14:00', menus: [{ name: 'A코너', price: '', dishes: ['매콤닭볶음'] }] }]);
// 식단이 없는 날
assert.deepEqual(parse(page('10:30 ~ 19:00', '<div class="b-menu-day b-no-menu">\n<span>등록된 식단이 없습니다.</span>\n</div>')), []);
console.log('ajou ok');
