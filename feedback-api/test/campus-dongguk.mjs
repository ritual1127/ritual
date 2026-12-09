import assert from 'node:assert/strict';
import { parse } from '../src/campus/dongguk.js';

// 실제 페이지는 EUC-KR이고 load()가 풀어서 parse에 넘긴다. 여기선 풀린 글자로, 날짜 칸은 일·월·화 세 칸만
const cell = s => `<td style="padding:5px 0;" valign="top" bgcolor='#ffffff'><span style="color:#303030;font-size:9pt;">${s}</span>`;
const html = `<span class="menu_date">2026.12.06 ~ 2026.12.12</span>
<tr bgcolor="#F7F7EF" class="mft"><td colspan="2">코너</td>
<td><span style="font-weight:bold;">일<br>12월 06일</span></td><td><span style="font-weight:bold;">월<br>12월 07일</span></td><td><span style="font-weight:bold;">화<br>12월 08일</span></td></tr>
<tr bgcolor="#ffffff"><td colspan="9" class="menu_st">상록원3층식당</td></tr>
<tr><td class="mft" rowspan=2>집<br>밥</td><td class="mft">중식</td>${cell('')}</td>${cell('')}</td>
${cell('부대찌개(뚝)<br />\n(소:호주산)<br />\n통살새우까스<br />\n배추김치<br />\n(배추,고춧가루:국내산)')}<br><br><span style='color:#ff0000;font-size:11px;'>￦ 7,000</span></td></tr>
<tr><td class="mft">석식</td>${cell('')}</td>${cell('')}</td>${cell('')}</td></tr>
<tr><td class="mft" rowspan=2><div style=clear:both;>한그릇</div><div class=menuweekpl><div class=shop_plf>(</div>한정판매<div class=shop_plf>)</div></div></td><td class="mft">중식</td>${cell('')}</td>${cell('')}</td>
${cell('치즈돈가스<br />\n(돼지:국내산)<br />\n떡볶이*야채튀김<br />\n<br />\n**12시부터 한정판매')}<br><br><span style='color:#ff0000;font-size:11px;'>￦ 7,000</span></td></tr>
<tr bgcolor="#ffffff"><td colspan="9" class="menu_st">상록원2층식당</td></tr>
<tr><td class="mft" rowspan=2>뚝<br>배<br>기<br>코<br>너</td><td class="mft">중식</td>${cell('')}</td>${cell('')}</td>
${cell('11:00~14:00<br />\n-더진국-<br />\n수육국밥/순대국밥6,800원<br />\n얼큰국밥<br />\n7,000원<br />\n(돈사골:국내산/돈육:외국산)<br />\n')}</td></tr>
<tr><td class="mft" rowspan=2>일<br>품<br>코<br>너</td><td class="mft">중식</td>${cell('')}</td>${cell('')}</td>
${cell('11:00~14:00<br />\n[기말고사이벤트]<br />\n장각삼계탕(선착300)<br />\n*자율배식*')}<br><br><span style='color:#ff0000;font-size:11px;'>￦ 5,000</span><br><span style='color:#969562;font-size:11px;'>닭:국내산</span></td></tr>
<tr bgcolor="#ffffff"><td colspan="9" class="menu_st">상록원1층식당(솥앤누들)</td></tr>
<tr><td class="mft" rowspan="7" colspan="2">메<br>뉴</td>${cell('')}</td>${cell('')}</td>${cell('****솥밥****<br />\n우삼겹솥밥 6,800원')}<br><span style='color:#969562;'>명란-명태알:�
<tr bgcolor="#ffffff"><td colspan="9" class="menu_st">누리터 식당(일산캠퍼스)</td></tr>
<tr><td class="mft" rowspan=3>누리밥상</td><td class="mft">중식A</td>${cell('')}</td>${cell('')}</td>${cell('제육볶음')}</td></tr>`;

assert.deepEqual(parse(html, '2026-12-08'), [
  { name: '상록원3층식당', meals: [{ label: '중식', time: '', menus: [
    { name: '집밥', price: '7,000원', dishes: ['부대찌개(뚝)', '통살새우까스', '배추김치'] },
    { name: '한그릇(한정판매)', price: '7,000원', dishes: ['치즈돈가스', '떡볶이&야채튀김'] }
  ] }] },
  { name: '상록원2층식당', meals: [{ label: '중식', time: '11:00~14:00', menus: [
    { name: '뚝배기코너', price: '', dishes: ['수육국밥/순대국밥 6,800원', '얼큰국밥 7,000원'] },
    { name: '일품코너', price: '5,000원', dishes: ['장각삼계탕(선착300)'] }
  ] }] }
]);
assert.deepEqual(parse(html, '2026-12-06'), []);
assert.deepEqual(parse(html, '2026-12-13'), []);
console.log('dongguk ok');
