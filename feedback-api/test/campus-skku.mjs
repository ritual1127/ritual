import assert from 'node:assert/strict';
import { parse } from '../src/campus/skku.js';

// 실제 페이지 구조를 줄인 것: 끼니 탭(눌린 탭이 중식), 요일 칸마다 코너(h6)·메뉴(pre)·가격 칸, 식당 공지(pre.pre)
const corner = (name, menu, price = '') => `<div class="weeListCont"><h6>\n${name}\n<span>코너 </span>\n</h6><ul>
  <li><span>메뉴</span><pre>${menu}</pre></li><li>\n${price}\n</li><li></li></ul>
  <p class="mealImg"><img alt="${name} 기본 썸네일 이미지" /></p><p class="btnList"><a class="likeBtn good" href="#none">좋아요 </a><span>0</span></p></div>`;
const html = `<ul class="meal_tab">
  <li> <a class="category_btn" href="#none" data-key="B">조식</a></li>
  <li> <a class="category_btn active" href="#none" data-key="L">중식</a></li>
  <li> <a class="category_btn" href="#none" data-key="D">석식</a></li>
</ul>
<div class="weekly_list weekly_sat"><div class="tabCon listcon1">
<div class="weeListWrap"><div class="weeListTit">\n화\n(12.08)\n</div>${corner('CORNER1', '닭칼국수', '5500')}</div>
<div class="weeListWrap"><div class="weeListTit">\n수\n(12.09)\n</div>
${corner('봄이온 소반', '주꾸미돌솥비빔밥 6500\n은행골김치찌개 5000')}
${corner('CORNER2', '닭갈비볶음밥&amp;콘마요', '6000')}
${corner('금잔디소반', '쌀국수\n춘권', '7500')}
</div>
<div class="weeListWrap"><div class="weeListTit">\n토\n(12.12)\n</div><div class="weeListCont"></div></div>
</div></div>
<div class="wel_popCont"><pre class="pre"></pre><pre class="pre">[운영시간/ 학기 기준]
평일 중식 - 11:00~14:00 / 토요일 11:00~13:00
평일 석식 - 17:00~18:30</pre></div>`;

assert.deepEqual(parse(html, '2026-12-09'), [{ label: '중식', time: '11:00~14:00', menus: [
  { name: '주꾸미돌솥비빔밥', price: '6,500원', dishes: [] },
  { name: '은행골김치찌개', price: '5,000원', dishes: [] },
  { name: '닭갈비볶음밥&콘마요', price: '6,000원', dishes: [] },
  { name: '쌀국수', price: '7,500원', dishes: ['춘권'] }
] }]);
// 메뉴 없는 날(토요일 빈 칸, 일요일은 칸이 없음)
assert.deepEqual(parse(html, '2026-12-12'), []);
assert.deepEqual(parse(html, '2026-12-13'), []);
console.log('campus-skku ok');
