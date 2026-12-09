import assert from 'node:assert/strict';
import { parse } from '../src/campus/korea.js';

// 실제 페이지 구조를 줄인 것: 한 주 표에서 날짜(th rowspan)·식단구분(rowspan, 다음 줄로 이어짐)·식단제목·내용·기타정보
const html = `<table><caption>일주일간 식단 안내</caption><tbody>
  <tr>
    <th rowspan="4">2026.12.09. <br> ( 수 )</th>
    <td class="bdrLeft" rowspan="1">천원의아침</td>
    <td class="bdrLeft"></td>
    <td class="left">닭고기영양솥밥&양념장<br/>(계육:브라질산)<br/>아욱된장국<br/>배추김치</td>
    <td class="left">-제공되는 메뉴 및 원산지는 식자재 수급 현황에 따라 변경될 수 있으니 참고바랍니다.</td>
  </tr>
  <tr>
    <td class="bdrLeft" rowspan="2">중식</td>
    <td class="bdrLeft">중식A</td>
    <td class="left">장조림버터볶음밥 바베큐미트볼볶음 근대고추장국 국물떡볶이 귤</td>
    <td class="left"> - </td>
  </tr>
  <tr>
    <td class="bdrLeft">중식B</td>
    <td class="left">[학생식당] 6,500₩ <br/>포르치니크림리조또<br/>&닭다리살스테이크<br/>(사이드메뉴:허니버터닭강정 )<br/>[교직원식당] 7,500₩<br/>순두부찌개</td>
    <td class="left"> - </td>
  </tr>
  <tr>
    <td class="bdrLeft" rowspan="1">석식</td>
    <td class="bdrLeft"></td>
    <td class="left">햄마요 컵밥 세트<br/>or 소불고기 주먹밥 세트<br/>₩1,000</td>
    <td class="left"> - </td>
  </tr>
  <tr>
    <th rowspan="2">2026.12.12. <br> ( 토 )</th>
    <td class="bdrLeft">중식</td>
    <td colspan="3" class="bdrLeft">등록된 식단내용이(가) 없습니다.</td>
  </tr>
  <tr>
    <td class="bdrLeft">석식</td>
    <td colspan="3" class="bdrLeft">등록된 식단내용이(가) 없습니다.</td>
  </tr>
</tbody></table>`;

assert.deepEqual(parse(html, '2026-12-09'), [
  { label: '조식', time: '', menus: [{ name: '천원의아침', price: '', dishes: ['닭고기영양솥밥&양념장', '아욱된장국', '배추김치'] }] },
  { label: '중식', time: '', menus: [
    { name: 'A', price: '', dishes: ['장조림버터볶음밥', '바베큐미트볼볶음', '근대고추장국', '국물떡볶이', '귤'] },
    { name: '학생식당', price: '6,500원', dishes: ['포르치니크림리조또&닭다리살스테이크', '사이드메뉴: 허니버터닭강정'] },
    { name: '교직원식당', price: '7,500원', dishes: ['순두부찌개'] }
  ] },
  { label: '석식', time: '', menus: [{ name: '', price: '1,000원', dishes: ['햄마요 컵밥 세트', 'or 소불고기 주먹밥 세트'] }] }
]);
// 메뉴 없는 날(토요일)
assert.deepEqual(parse(html, '2026-12-12'), []);
console.log('campus-korea ok');
