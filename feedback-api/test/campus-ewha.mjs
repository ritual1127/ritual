import assert from 'node:assert/strict';
import { parse } from '../src/campus/ewha.js';

const html = `<ul class="b-menu-box  ">
<li class="b-menu-day mon"><div class="b-day">화
  (12.08)</div><div class="b-menu b-menu-b breakfast"></div>
  <div class="b-menu b-menu-l lunch"><p class="m-title">- 중식 -</p><div><pre>어제밥</pre></div></div></li>
<li class="b-menu-day mon"><div class="b-day">수
  (12.09)</div>
  <div class="b-menu b-menu-b breakfast"><p class="m-title">- 조식 -</p><div><pre><천원의 아침밥>
선착순 150명
흑미찹쌀밥
가지&민찌볶음
</pre></div></div>
  <div class="b-menu b-menu-l lunch"><p class="m-title">- 중식 -</p><div><pre>아점:10시30-1시30분
(정품)
잡곡밥
연두부*간장
일품)
1.도톰왕등심돈까스정식</pre></div></div>
  <div class="b-menu b-menu-d dinner"><p class="m-title">- 석식 -</p><div><pre>휴    무</pre></div></div>
</li>
<li class="b-menu-day mon"><div class="b-day">일
  (12.13)</div><div class="b-menu b-menu-b breakfast"></div><div class="b-menu b-menu-l lunch"></div><div class="b-menu b-menu-d dinner"></div></li>
</ul>`;

assert.deepEqual(parse(html, '2026-12-09'), [
  { label: '조식', time: '', menus: [{ name: '천원의 아침밥', price: '', dishes: ['흑미찹쌀밥', '가지&민찌볶음'] }] },
  { label: '중식', time: '10시30-1시30분', menus: [
    { name: '정품', price: '', dishes: ['잡곡밥', '연두부&간장'] },
    { name: '일품', price: '', dishes: ['도톰왕등심돈까스정식'] }
  ] }
]);
assert.deepEqual(parse(html, '2026-12-13'), []);
assert.deepEqual(parse('<html>점검 중</html>', '2026-12-09'), []);
console.log('ewha ok');
