import assert from 'node:assert/strict';
import { parse } from '../src/campus/inha.js';

// 실제 페이지처럼: "요일 (MM.DD.)" 머리마다 표 하나(학생식당은 표 위 h3가 끼니, 교직원식당은 코너 이름에 끼니·시간)
const block = (day, h3, rows) => `<h2 class="objHeading_h2">${day}</h2>
<div class="foodInfoWrap"><div class="foodTimeWrap">${h3 ? `<h3 class="hSp15 objHeading_h3">${h3}</h3>` : ''}
<div class="table_1 no_mTable"><table><caption>구분에 따른 메뉴, 가격 안내</caption>
<thead><tr><th scope="col">구분</th><th scope="col">메뉴</th><th scope="col">가격</th></tr></thead>
<tbody>${rows.map(([th, menu, price]) => `<tr><th scope="row">${th}</th><td class="left">${menu}</td><td>${price}</td></tr>`).join('')}</tbody></table></div></div></div>`;
const student = '<div class="moveWeekBox box_2"><strong>12.07.(월) ~ 12.11.(금)</strong></div>'
  + block('화요일 (12.08.)', '중식 (11:00 ~ 14:00)', [['한상한담', '다른날', '6000']])
  + block('수요일 (12.09.)', '천원의 조식(08:00~09:00)', [['천원의 조식', '쌀밥<br/>불닭고로케', '1000']])
  + block('수요일 (12.09.)', '중식 (11:00 ~ 14:00)', [['한상한담', '치킨데리야끼솥밥<br/>단무지', '5800'], ['플러스코너', '우동국물', ''], ['간편식', '우삼겹메밀면샐러드', '6800 ']])
  + block('수요일 (12.09.)', '셀프라면 (10:30 ~ 18:30)', [['셀프라면', '신라면/너구리', '2500/2500']])
  + block('수요일 (12.09.)', '석식 (17:00 ~ 18:30)', [['석식', '돈육짜장덮밥*후라이', '5800']]);
const staff = block('수요일 (12.09.)', '', [
  ['조식(08:20~09:20)', '얼큰황태해장국<br/>쌀밥', '5,200원'],
  ['마르쉐프(11:20~13:30)', '등촌\'s 샤브칼국수<br/>왕만두찜*초간장', '7,800원'],
  ['석식(17:20~18:20)', '돈육청양풍볶음', '5,500원'],
  ['스낵(조식/석식)', '토핑라면', '4,000원']
]);

assert.deepEqual(parse(student, '2026-12-09'), [
  { label: '조식', time: '08:00~09:00', menus: [{ name: '천원의 조식', price: '1,000원', dishes: ['쌀밥', '불닭고로케'] }] },
  { label: '중식', time: '11:00~14:00', menus: [
    { name: '한상한담', price: '5,800원', dishes: ['치킨데리야끼솥밥', '단무지'] },
    { name: '플러스코너', price: '', dishes: ['우동국물'] },
    { name: '간편식', price: '6,800원', dishes: ['우삼겹메밀면샐러드'] }
  ] },
  { label: '석식', time: '17:00~18:30', menus: [{ name: '', price: '5,800원', dishes: ['돈육짜장덮밥&후라이'] }] }
]);
assert.deepEqual(parse(staff, '2026-12-09'), [
  { label: '조식', time: '08:20~09:20', menus: [{ name: '', price: '5,200원', dishes: ['얼큰황태해장국', '쌀밥'] }] },
  { label: '중식', time: '11:20~13:30', menus: [{ name: '마르쉐프', price: '7,800원', dishes: ['등촌\'s 샤브칼국수', '왕만두찜&초간장'] }] },
  { label: '석식', time: '17:20~18:20', menus: [{ name: '', price: '5,500원', dishes: ['돈육청양풍볶음'] }] }
]);
// 주말(그 주 표에 없는 날)·식단이 아직 없는 주
assert.deepEqual(parse(student, '2026-12-12'), []);
assert.deepEqual(parse('<div class="moveWeekBox box_2"><strong>12.14.(월) ~ 12.18.(금)</strong></div>', '2026-12-14'), []);
console.log('inha ok');
