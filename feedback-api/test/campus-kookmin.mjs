import assert from 'node:assert/strict';
import { parse } from '../src/campus/kookmin.js';

// 실제 페이지처럼: 식당 이름 <p>, 첫 칸 "구분" + 날짜 머리, 칸마다 숨은 input(메뉴·가격) 뒤에 같은 글
const td = (menu, price = '') => `<td>
<input type="hidden" name ="aa" value="{fourName=메뉴, fourValue=${menu}}" />
${menu}<input type="hidden" name ="aa" value="{fourName=가격, fourValue=${price}}" />
${price}</td>`;
const won = n => `<br><span class='orange_txt'>￦${n}</span>`;
const table = (name, rows) => `<p class="cont_subtit">${name}</p>
<div class="table_wrap scroll_table food_table"><table><caption>국민대학교 ${name} 메뉴 테이블</caption>
<thead><tr><th>구분</th><th>2026.12.08(화)</th><th>2026.12.09(수)</th></tr></thead>
<tbody>${rows.map(([head, ...tds]) => `<tr><td>${head}</td>${tds.join('')}</tr>`).join('')}</tbody></table></div>`;
const html = table('한울식당(법학관 지하1층)', [['3코너<br>CUTLET', td('x'), td('[중식]<br>꼬막비빔밥<br>￦6500')]])
  + table('학생식당(복지관 1층)', [
    ['착한아침', td('◇ 시험기간 평일운영시간(12/3~12/10)<br>조식 : 08:00 ~ 10:00'), td('닭개장<br>쌀밥/계란후라이<br>', won(3700))],
    ['가마<br>중식', td('뚝)김치순제비'), td('[금주의 추천메뉴]<br>뚝)김치순제비<br>쌀밥<br>', won(5300))],
    ['인터쉐프<br>중식', td('x'), td('★BISTRO-K★<br><br>신룽푸마라탕&수제꿔바로우<br>', won(10000))],
    ['누들송<br>중식', td('x'), td('찹쌀탕수육 4000\t\t<br>직화짬뽕 6000')],
    ['석식Ⅰ', td('x'), td('김가루밥 小<br>그린샐러드*드레싱<br>', won(5300))],
    ['석식Ⅲ', td('x'), td('')]
  ])
  + table('생활관식당 정기식(생활관 A동 1층)', [['석식', td('x'), td('♡12월 특식♡<br>야채필라프<br>', won('정기식신청자한정'))]]);

assert.deepEqual(parse(html, '2026-12-09'), [
  {
    name: '학생식당(복지관 1층)',
    meals: [
      { label: '조식', time: '', menus: [{ name: '착한아침', price: '3,700원', dishes: ['닭개장', '쌀밥/계란후라이'] }] },
      { label: '중식', time: '', menus: [
        { name: '가마', price: '5,300원', dishes: ['뚝)김치순제비', '쌀밥'] },
        { name: '인터쉐프', price: '10,000원', dishes: ['신룽푸마라탕&수제꿔바로우'] }
      ] },
      { label: '석식', time: '', menus: [{ name: '석식Ⅰ', price: '5,300원', dishes: ['김가루밥 小', '그린샐러드&드레싱'] }] }
    ]
  },
  { name: '생활관식당 정기식(생활관 A동 1층)', meals: [{ label: '석식', time: '', menus: [{ name: '', price: '', dishes: ['야채필라프'] }] }] }
]);
// 운영시간 안내만 있는 날, 이번 주 밖의 날짜
assert.deepEqual(parse(table('학생식당(복지관 1층)', [['착한아침', td('◇학기 중 평일운영시간<br>조식 : 08:00 ~ 10:00'), td('')]]), '2026-12-08'), []);
assert.deepEqual(parse(html, '2026-12-14'), []);
console.log('kookmin ok');
