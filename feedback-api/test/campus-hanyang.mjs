import assert from 'node:assert/strict';
import { parse } from '../src/campus/hanyang.js';

// 실제 페이지 구조를 줄인 것: 오늘의 메뉴(식당별 칸 + 식당 안내) 뒤에 학생식당 천원의 아침밥·오늘의 라면 칸
const item = (category, title, desc, price) => `<li id="menu-${Math.random()}"><div class="wrapper"><div class="content">
  <div class="content-top"><span class="category">${category}</span></div>
  <div class="content-body"><div class="title-wrap"><p class="title">${title}</p><div class="spicy" data-spicy="-"></div></div><p class="desc">${desc}</p></div>
  <div class="content-bottom"><p class="price">${price}</p><a href="#good" class="good">0</a></div></div></div></li>`;
const shop = (name, items, hours) => `<div class="menu-slide-item eq-0" id="shop-x">
  <div class="item-top"><div class="left"><div class="round"><span>105</span></div><p class="location">${name}</p></div>
  <div class="right"><div><span class="date">2026-12-09 (수)</span></div></div></div>
  ${items ? `<ul class="menu-slide menuSlideContainer type-1 list-none">${items}</ul>` : '<div class="empty-menu"><img alt="등록된 메뉴가 없습니다."></div>'}
</div>
<div class="shop-info-container" id="shop-info-x"><table class="table-info"><tbody>
  <tr><th scope="row">위치</th><td>학생복지관 3층</td></tr>
  <tr><th scope="row">운영시간</th><td>* 평 일<br>🍚 천원의 아침밥[백반식] &lt; 08:00~09:00 &gt;<br>${hours}</td></tr>
</tbody></table></div>
<div class="shop-week-container"><ul><li class="content-item"><span class="category">한식</span><p>주간 메뉴는 읽지 않음</p></li></ul></div>`;
const html = `<section class="section-menu-wrap">
<section class="section-menu section-menu-today" id="today"><div class="menu-slides-wrap">
${shop('학생식당', item('한식', '제육덮밥', '비엔나케찹볶음 무말랭이 / 김치', '4,800원') + item('양식', '고구마치즈돈까스', '-', '4,800원'), '🥪 중 식 &lt; 11:00~14:00 &gt;')}
${shop('생활과학관 식당', item('석식 - Korean Dining', '돈육마파두부덮밥 게살계란탕 단무지*짜사이 &계란후라이', '(라면 마지막 주문 18:25)', '12,000원'), '석식 &lt; 16:50~18:10 &gt;')}
${shop('신소재공학관 식당', '', '중식 &lt; 11:30~13:30 &gt;')}
</div></section>
<section class="section-menu section-menu-donation" id="donation"><div class="menu-wrap">
  <div id="menu-1" class="menu-donation"><div class="content"><span class="category">소액 기부 캠페인</span><p class="title">[백반식]흑미밥 삼겹김치국 김치</p><p class="desc">-</p><p class="price">1,000원</p></div></div>
</div></section>
<section class="section-menu section-menu-ramen" id="ramen"><ul class="menu-slide">${item('오늘의 라면', '차돌숙주라면(공기밥+500원)', '.', '3,500원')}</ul></section>
</section>`;

assert.deepEqual(parse(html, '2026-12-09'), [
  { name: '학생식당', meals: [
    { label: '조식', time: '08:00~09:00', menus: [{ name: '백반식', price: '1,000원', dishes: ['흑미밥', '삼겹김치국', '김치'] }] },
    { label: '중식', time: '11:00~14:00', menus: [
      { name: '제육덮밥', price: '4,800원', dishes: ['비엔나케찹볶음', '무말랭이', '김치'] },
      { name: '고구마치즈돈까스', price: '4,800원', dishes: [] },
      { name: '차돌숙주라면(공기밥+500원)', price: '3,500원', dishes: [] }
    ] }
  ] },
  { name: '생활과학관 식당', meals: [
    { label: '석식', time: '16:50~18:10', menus: [{ name: '', price: '12,000원', dishes: ['돈육마파두부덮밥', '게살계란탕', '단무지&짜사이&계란후라이'] }] }
  ] }
]);
// 페이지 날짜가 다르거나 메뉴 없는 날
assert.deepEqual(parse(html, '2026-12-13'), []);
assert.deepEqual(parse(html.replace(/<ul class="menu-slide[\s\S]*?<\/ul>/g, '').replace(/<section class="section-menu section-menu-(donation|ramen)[\s\S]*?<\/section>/g, ''), '2026-12-09'), []);
console.log('campus-hanyang ok');
