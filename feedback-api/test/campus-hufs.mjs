import assert from 'node:assert/strict';
import { parse } from '../src/campus/hufs.js';

const html = `<table><thead><tr><th scope="col">요일/메뉴</th>
<th scope="col"><span class="date" id="date_2026-12-09">12/09</span></th></tr></thead>
<tbody>
<tr><th>조식<br>(08:00<br> ~ <br>10:00)</th>
  <td class="menu"><ul><li><strong class="point">설렁탕</strong></li><li>청포묵무침</li><li></li><li>우:호주,뼈:한우</li><li></li></ul>
  <p class="calorie">750Kcal</p><p class="pay">4000(학생1000)</p></td></tr>
<tr><th>중식(1)<br>(11:00<br> ~ <br>14:30)</th>
  <td class="menu"><ul><li><strong class="point">백순대야채볶음&amp;쫄면사리</strong></li><li>사골배추된장국(사골:호주산)</li><li> </li></ul>
  <p class="calorie">911Kcal</p><p class="pay">6,500원</p></td></tr>
<tr><th>중식(면)<br>(11:00<br> ~ <br>14:00)</th>
  <td class="menu"><ul><li><strong class="point">쌀국수</strong></li><li>우육:호주산</li></ul><p class="pay">3,000원</p></td></tr>
<tr><th>석식<br>(16:40<br> ~ <br>18:40)</th><td class="no-menu">등록된 메뉴가<br>없습니다.</td></tr>
</tbody></table>`;

assert.deepEqual(parse(html, '2026-12-09'), [
  { label: '조식', time: '08:00~10:00', menus: [{ name: '설렁탕', price: '4,000원(학생1,000원)', dishes: ['청포묵무침'] }] },
  { label: '중식', time: '11:00~14:30', menus: [
    { name: '백순대야채볶음&쫄면사리', price: '6,500원', dishes: ['사골배추된장국'] },
    { name: '쌀국수', price: '3,000원', dishes: [] }
  ] }
]);

const empty = `<table><thead><tr><th scope="col"><span class="date" id="date_2026-12-13">12/13</span></th></tr></thead><tbody>
<tr><th>중식<br>(11:00<br> ~ <br>13:30)</th><td class="no-menu">등록된 메뉴가<br>없습니다.</td></tr></tbody></table>`;
assert.deepEqual(parse(empty, '2026-12-13'), []);
assert.deepEqual(parse(html, '2026-12-10'), []);
console.log('hufs ok');
