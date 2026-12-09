import assert from 'node:assert/strict';
import { parse } from '../src/campus/yonsei.js';

// 실제 페이지처럼 weekData는 월~일 7칸, 칸마다 신촌(sc)·국제(kj) 캠퍼스
const item = (name, price, time) => ({ price, name, calorie: '', time });
const wed = [
  { campusName: '신촌', cls: 'sc', refectory: [
    { name: '맛나샘', time: '', info: '', type: [
      { name: '아침\n(조식)', item: [item('쇠고기영양탕\nBeef Nutritious Soup', '1,000원', 'OXX'), item('쌀밥', '', 'XXX')] },
      { name: '조식자율바', item: [item('알감자조림', '', 'OXX'), item('배추김치', '', 'OXX')] },
      { name: '탕맛기픈', item: [item('닭볶음탕\nSpicy Braised Chicken', '6000', 'XOO'), item('라면  Ramen', '2500', 'XXX')] },
      { name: '공통메뉴', item: [item('쌀밥', '5700', 'XOX'), item('두부쑥갓무침', '5700', 'XOX')] },
      { name: '마이보글', item: [item('라면  Ramen', '2500', 'XOO')] }
    ] },
    { name: '어울샘(한경관)', time: '', info: '', type: [
      { name: '1층 중식', item: [item('소면국수, 곤드레버섯솥밥*양념장\nSomyeon Noodles, Thistle Pot Rice', '7900', 'XOX')] },
      { name: '2층 석식', item: [] }
    ] },
    { name: '부를샘', time: '', info: '', type: [{ name: '오늘의뷔페', item: [] }] }
  ] },
  { campusName: '국제', cls: 'kj', refectory: [{ name: 'Y프라자', time: '', info: '', type: [{ name: '중식', item: [item('돈까스', '5000', 'XOX')] }] }] }
];
const html = `<script>\nvar weekData = ${JSON.stringify([[], [], wed, [], [], [], []])};\n\n$(function() {});</script>`;

assert.deepEqual(parse(html, '2026-12-09'), [
  { name: '맛나샘', meals: [
    { label: '조식', time: '', menus: [
      { name: '쇠고기영양탕', price: '1,000원', dishes: ['쌀밥'] },
      { name: '자율바', price: '', dishes: ['알감자조림', '배추김치'] }
    ] },
    { label: '중식', time: '', menus: [
      { name: '닭볶음탕', price: '6,000원', dishes: [] },
      { name: '공통메뉴', price: '', dishes: ['쌀밥', '두부쑥갓무침'] }
    ] },
    { label: '석식', time: '', menus: [{ name: '닭볶음탕', price: '6,000원', dishes: [] }] }
  ] },
  { name: '어울샘(한경관)', meals: [
    { label: '중식', time: '', menus: [{ name: '1층', price: '7,900원', dishes: ['소면국수', '곤드레버섯솥밥&양념장'] }] }
  ] }
]);
// 메뉴 없는 날(일요일)
assert.deepEqual(parse(html, '2026-12-13'), []);
console.log('campus-yonsei ok');
