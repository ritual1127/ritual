import assert from 'node:assert/strict';
import { parse } from '../src/campus/uos.js';

const html = `<table class="table1"><caption>Student Hall (1F)</caption><thead><tr><th scope="col">Breakfast</th><th scope="col">Lunch</th><th scope="col">Dinner</th></tr></thead>
<tbody><tr>
<td>
    운영시간 : 08:00~09:00
(마감 20분전까지 입장바랍니다.)

- 김밥 : 3,000원 -

김밥
(Gimbap)
* 20개 한정 판매

(488kcal/16g)</td>
<td>
    A코너
11:00~13:50
라면(Ramen) 2,500원
(토핑:치즈,떡,만두,공기밥)

B코너
11:00~14:00
(5,000원)
육회비빔밥
Beef Tartare mixed rice
유부된장국
우육:호주산
995kcal / 32g

- 일반식 : 7,000원 -

A코너

제육두반장볶음
(Spicy Pork Stir-fry with
Doubanjiang)
고추마요치킨chili mayo chicken
(1401kcal/79g)

* 샐러드코너 : 토핑2종샐러드&#43;드레싱2종

- 고급식A : 25,000원 -
채끝스테이크

A코너
15:00~17:00
라면(Ramen) 2,500원

*식재료 조달 등 내부 사정으로 메뉴는 변동될 수 있습니다.
</td>
<td>
    *간식행사(18시~20시) 운영으로 석식 없음
</td>
</tr></tbody></table>`;

assert.deepEqual(parse(html), [
  { label: '조식', time: '08:00~09:00', menus: [{ name: '김밥', price: '3,000원', dishes: ['김밥'] }] },
  { label: '중식', time: '11:00~13:50', menus: [
    { name: 'A코너', price: '', dishes: ['라면 2,500원'] },
    { name: 'B코너', price: '5,000원', dishes: ['육회비빔밥', '유부된장국'] },
    { name: '일반식 · A코너', price: '7,000원', dishes: ['제육두반장볶음', '고추마요치킨'] }
  ] }
]);

// 양식당: 이름·영어·가격이 줄마다, "(샐러드)" 같은 빈 묶음은 버린다
const western = `<table class="table1"><tbody><tr><td></td><td>
11:30~13:50

(양식류)
고구마치즈돈까스
Sweet potato cheese pork cutlet
6,000원
목살 스테이크&amp;라이스
Pork Shoulder Steak &amp; rice
8,000원

(샐러드)
치즈볼Cheese ball(5개)
3,000원

면류,밥류및 스테이크류는
간격으로 10~30개씩 조정합니다.
</td><td></td></tr></tbody></table>`;
assert.deepEqual(parse(western), [
  { label: '중식', time: '11:30~13:50', menus: [
    { name: '고구마치즈돈까스', price: '6,000원', dishes: [] },
    { name: '목살 스테이크&라이스', price: '8,000원', dishes: [] },
    { name: '치즈볼(5개)', price: '3,000원', dishes: [] }
  ] }
]);

assert.deepEqual(parse('<table class="table1"><tbody><tr><td colspan="3">글이 없습니다.</td></tr></tbody></table>'), []);
console.log('uos ok');
