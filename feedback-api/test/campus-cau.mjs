import assert from 'node:assert/strict';
import { parse } from '../src/campus/cau.js';

// 실제 응답처럼 끼니마다 한 번씩 받은 JSON 세 개(조식·중식·석식)
const row = (rest, course, time, price, menuDetail, date = '2026.12.09') => ({ rest, camp: '1', storeDiv: '08', date, course, time, price, menuDetail, picPath: '', menuscd: '02', mCd: '20' });
const breakfast = JSON.stringify({ isEmpty: 'N', list: [row('생활관식당(블루미르308관)', '조식(한식)', '07:30~08:40', '5,000 원', '쌀밥,돼지곰탕,그린샐러드*드레싱')] });
const lunch = JSON.stringify({ isEmpty: 'N', list: [
  row('참슬기식당(310관 B4층)', '중식(한식)', '11:00~13:30', '4,000 원', '전주식콩나물국밥,순대찜*양념소금,깍두기'),
  row('참슬기식당(310관 B4층)', '중식(특식)', '11:30~13:30', '5,500 원', '비지찌개,깍두기'),
  row('생활관식당(블루미르308관)', '중식(한식)', '11:30~13:30', '5,500 원', '<일품>열무보리비빔밥,시금치된장국'),
  row('생활관식당(블루미르309관)', '중식(양식)', '11:00~13:30', '8,000 원', '돈가스오므라이스\n<Side>닭다리후라이드,타코야끼')
] });
const dinner = JSON.stringify({ isEmpty: 'N', list: [
  row('참슬기식당(310관 B4층)', '석식(학생석식)', '17:00~18:30', '4,000 원', '※ 재료 소진 시 조기 마감'),
  row('생활관식당(블루미르308관)', '석식(특식)', '17:30~18:30', '5,500 원', '마파두부덮밥', '2026.12.10')
] });

assert.deepEqual(parse([breakfast, lunch, dinner], '2026-12-09'), [
  { name: '생활관식당(블루미르308관)', meals: [
    { label: '조식', time: '07:30~08:40', menus: [{ name: '한식', price: '5,000원', dishes: ['쌀밥', '돼지곰탕', '그린샐러드&드레싱'] }] },
    { label: '중식', time: '11:30~13:30', menus: [{ name: '한식', price: '5,500원', dishes: ['일품 · 열무보리비빔밥', '시금치된장국'] }] }
  ] },
  { name: '참슬기식당(310관 B4층)', meals: [
    { label: '중식', time: '11:00~13:30', menus: [
      { name: '한식', price: '4,000원', dishes: ['전주식콩나물국밥', '순대찜&양념소금', '깍두기'] },
      { name: '특식', price: '5,500원', dishes: ['비지찌개', '깍두기'] }
    ] }
  ] },
  { name: '생활관식당(블루미르309관)', meals: [
    { label: '중식', time: '11:00~13:30', menus: [{ name: '양식', price: '8,000원', dishes: ['돈가스오므라이스', 'Side · 닭다리후라이드', '타코야끼'] }] }
  ] }
]);
// 메뉴 없는 날
const empty = JSON.stringify({ isEmpty: 'Y', list: [] });
assert.deepEqual(parse([empty, empty, empty], '2026-12-13'), []);
console.log('campus-cau ok');
