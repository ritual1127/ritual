import assert from 'node:assert/strict';
import { parse } from '../src/campus/sejong.js';

// 실제 응답처럼: items에 날짜·끼니마다 한 줄, 반찬은 " · "로 이어 붙임
const item = (menuDate, mealTypeId, mealName, menuName) => ({ buildingName: '군자관', location: '6층', placeId: 1, placeName: '계절밥상', menuDate, day: '수', mealTypeId, mealName, menuName, price: 7000 });
const json = JSON.stringify({ items: [
  item('2026-12-08', 1, '중식', '사골배추국 · 불닭볶음'),
  item('2026-12-09', 2, '석식', '시금치고추장국 · 닭볶음탕 · 배추김치'),
  item('2026-12-09', 1, '중식', '시금치고추장국 · 마파두부 · 구성환st골뱅이들기름쫄면 (면이 불을 수 있어서 2시까지만 제공합니다) · 배추김치')
] });

assert.deepEqual(parse(json, '2026-12-09'), [{
  name: '계절밥상(군자관 6층)',
  meals: [
    { label: '중식', time: '', menus: [{ name: '', price: '7,000원', dishes: ['시금치고추장국', '마파두부', '구성환st골뱅이들기름쫄면', '배추김치'] }] },
    { label: '석식', time: '', menus: [{ name: '', price: '7,000원', dishes: ['시금치고추장국', '닭볶음탕', '배추김치'] }] }
  ]
}]);
assert.deepEqual(parse(json, '2026-12-12'), []);
assert.deepEqual(parse('{"items":[]}', '2026-12-09'), []);
console.log('sejong ok');
