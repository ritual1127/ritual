import assert from 'node:assert/strict';
import { parse } from '../src/campus/cnu.js';

const html = `<span class="term">2026.12.09</span>
<table class="menu-tbl type-cap"><thead><tr>
<th colspan="2" scope="col" width="20%">구분</th><th scope="col">제1학생회관</th><th scope="col">제2학생회관</th><th scope="col">제3학생회관</th>
</tr></thead><tbody>
<tr><td class='building' rowspan=2>조식</td>
<td>직원</td>
<td rowspan="100"><a href="#tmp" onclick="openWindow();">메뉴운영내역</a></td>
<td>운영안함</td><td>운영안함</td></tr>
<tr><td>학생</td>
<td><ul><li><h3 class="menu-tit03">정식(1000)</h3><p>소고기해장국(beef included)<br />깍두기<br /></p></li></ul></td>
<td>운영안함</td></tr>
<tr><td class='building' rowspan=2>중식</td>
<td>직원</td>
<td>운영안함</td>
<td><ul><li><h3 class="menu-tit03">정식(6000)</h3><p>매주 수요일은 현미 먹는 날<br />감자수제비국<br />제육볶음(pork included)<br />양배추찜/쌈장<br /></p></li></ul></td></tr>
<tr><td>학생</td>
<td><ul><li><h3 class="menu-tit03">정식(5500)</h3><p>순살감자탕(pork included)<br />어묵볶음<br /></p></li></ul></td>
<td><ul><li><h3 class="menu-tit03">정식(4000)</h3><p>삼색불닭덮밥(chicken included)<br /></p></li></ul></td></tr>
</tbody></table>`;

assert.deepEqual(parse(html, '2026-12-09'), [
  { name: '제2학생회관', meals: [
    { label: '조식', time: '', menus: [{ name: '학생 정식', price: '1,000원', dishes: ['소고기해장국', '깍두기'] }] },
    { label: '중식', time: '', menus: [{ name: '학생 정식', price: '5,500원', dishes: ['순살감자탕', '어묵볶음'] }] }
  ] },
  { name: '제3학생회관', meals: [
    { label: '중식', time: '', menus: [
      { name: '직원 정식', price: '6,000원', dishes: ['감자수제비국', '제육볶음', '양배추찜/쌈장'] },
      { name: '학생 정식', price: '4,000원', dishes: ['삼색불닭덮밥'] }
    ] }
  ] }
]);

// 주말: 칸이 모두 "운영안함" → 빈 목록. 다른 날짜 페이지가 오면 빈 목록
const closed = html.replace(/<ul>[\s\S]*?<\/ul>/g, '운영안함');
assert.deepEqual(parse(closed, '2026-12-09'), []);
assert.deepEqual(parse(html, '2026-12-13'), []);
console.log('campus-cnu ok');
