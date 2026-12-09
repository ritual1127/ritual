import assert from 'node:assert/strict';
import { parse } from '../src/campus/ssu.js';

// 실제 페이지처럼: 식당 이름 줄, 코너 머리 칸 줄, dotted 테두리 메뉴 칸 줄(칸 안에 표가 또 있음)
const cell = body => `<td style="width:425px;text-align:left;padding:3px;border:1px dotted #999999;vertical-align:top;"><table border="0"><tr><td style="vertical-align:top;">${body}</td></tr></table></td>`;
const html = `<table>
<tr><td colspan="6" class="rest_nm">학생식당</td></tr>
<tr><td colspan="6"><table>
<tr><td class="rest_mn" style="width:425px;">조식(천원의 아침)<br><span class="time_mn">평일 : 08:10~09:20</span></td>
<td class="rest_mn" style="width:425px;">점심 1코너<br><span class="time_mn">평일 : 11:20~14:00</span></td></tr>
<tr>${cell('<div><font size="4"><b>[천원의아침밥]</b></font></div><div><b>★ 얼큰닭개장 &amp; 통살새우까스*타르타르소스&nbsp;</b><b>- 1.0</b></div><div>Spicy Chicken Soup, Shrimp Cutlet * Tartar Sauce</div><table><tr><td class="monthlyCal">쑥갓두부무침</td><td class="monthlyCal"></td></tr><tr><td class="monthlyCal">깍두기</td></tr></table><div>*알러지유발식품:</div><div>얼큰닭개장(계육)</div>')}
${cell('<div>[Hot Pot]</div><div><b>★ 치즈부대찌개&nbsp;</b><b>- 5.0</b></div><div>Cheese Sausage Stew (Budae-Jjigae)</div><ul><li>어묵볶음</li><li>백미밥</li></ul>')}</tr>
<tr><td class="rest_mn" style="width:425px;">점심 2코너<br><span class="time_mn">평일 : 11:20~14:00</span></td></tr>
<tr>${cell('<div>[Daily Rice]</div><div>★ 오삼불고기덮밥 - 5.0</div><div>깍두기</div>')}</tr>
</table></td></tr>
<tr><td colspan="6" class="rest_nm">숭실도담</td></tr>
<tr><td colspan="6"><table>
<tr><td class="rest_mn">석식 1코너<br><span class="time_mn">평일 : 17:00 ~ 18:30</span></td></tr>
<tr>${cell('<div>Dinner Kitchen</div><div>[석식코너]</div><div>엄선한 식재료로 정성껏 준비한 특별한 한 끼</div><div>★ 묵은지삼겹살김치찜</div><div>★ 두부부침</div><div>묵은지삼겹살김치찜, 두부부침- 6.0</div><div>(Braised Pork with Aged Kimchi, Pan-Fried Tofu)</div><div>시금치무침, 깻잎지무침</div><div>*원산지: 두부부침(대두: 외국산)</div>')}</tr>
</table></td></tr>
<tr><td colspan="6" class="rest_nm">스넥코너</td></tr>
<tr><td colspan="6"><table>
<tr><td class="rest_mn">식사류<br><span class="time_mn">평일 : 11:00 ~ 16:00</span></td></tr>
<tr>${cell('<div>[식사류&amp;김밥 메뉴]</div><div>추억의도시락 - 5.0</div>')}</tr>
</table></td></tr>
<tr><td colspan="6" class="rest_nm">푸드코트</td></tr>
<tr><td colspan="6"><table><tr><td class="rest_nomn">오늘 등록된 메뉴가 없습니다.</td></tr></table></td></tr>
</table>`;

assert.deepEqual(parse(html), [
  {
    name: '학생식당',
    meals: [
      { label: '조식', time: '08:10~09:20', menus: [{ name: '천원의아침밥', price: '1,000원', dishes: ['얼큰닭개장', '통살새우까스&타르타르소스', '쑥갓두부무침', '깍두기'] }] },
      { label: '중식', time: '11:20~14:00', menus: [
        { name: 'Hot Pot', price: '5,000원', dishes: ['치즈부대찌개', '어묵볶음', '백미밥'] },
        { name: 'Daily Rice', price: '5,000원', dishes: ['오삼불고기덮밥', '깍두기'] }
      ] }
    ]
  },
  { name: '숭실도담', meals: [{ label: '석식', time: '17:00~18:30', menus: [{ name: '석식코너', price: '6,000원', dishes: ['묵은지삼겹살김치찜', '두부부침', '시금치무침', '깻잎지무침'] }] }] }
]);

const empty = '<tr><td colspan="6" class="rest_nm">학생식당</td></tr><tr><td colspan="6"><table><tr><td class="rest_nomn">오늘 등록된 메뉴가 없습니다.</td></tr></table></td></tr>';
assert.deepEqual(parse(empty), []);
console.log('ssu ok');
