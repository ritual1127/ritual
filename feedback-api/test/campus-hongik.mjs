import assert from 'node:assert/strict';
import { parse } from '../src/campus/hongik.js';

// 실제 응답처럼 글자는 URL 인코딩(줄은 \r\n, &는 &amp;)
const e = encodeURIComponent;
const json = JSON.stringify({
  result: 'Y',
  RESTINFO: [
    { REST_NO: '2', NAME: e('교직원식당'), WORK: e('11:30~14:00(중식), 17:00~18:30(석식)<br/>') },
    { REST_NO: '3', NAME: e('학생식당(기숙사식당)'), WORK: e('08:00~09:00(조식), 11:30~14:00(중식), 17:30~18:50(석식)<br/>[방학중 주말/공휴일] 휴무<br/>') }
  ],
  RESTDATA: [
    { REST_NO: '3', MENU_DATE: '20261209', PRICELEVEL: '3', MENU: e('백미밥\r\n팽이장국\r\n연어치즈까스*타르s') },
    { REST_NO: '3', MENU_DATE: '20261209', PRICELEVEL: '0', MENU: e('백미밥\r\n얼갈이된장국\r\n양배추쌈&amp;쌈장') },
    { REST_NO: '3', MENU_DATE: '20261209', PRICELEVEL: '1', MENU: e('백미밥\r\n뼈해장국') },
    { REST_NO: '3', MENU_DATE: '20261209', PRICELEVEL: '2', MENU: e('백미밥\r\n계란국\r\n') },
    { REST_NO: '3', MENU_DATE: '20261210', PRICELEVEL: '0', MENU: e('백미밥\r\n육개장') },
    { REST_NO: '4', MENU_DATE: '20261209', PRICELEVEL: '0', MENU: e('입력대기중') }
  ]
});

assert.deepEqual(parse(json, '2026-12-09'), [{
  name: '학생식당(기숙사식당)',
  meals: [
    { label: '조식', time: '08:00~09:00', menus: [{ name: '', price: '', dishes: ['백미밥', '얼갈이된장국', '양배추쌈&쌈장'] }] },
    { label: '중식', time: '11:30~14:00', menus: [{ name: '', price: '', dishes: ['백미밥', '뼈해장국'] }, { name: '', price: '', dishes: ['백미밥', '계란국'] }] },
    { label: '석식', time: '17:30~18:50', menus: [{ name: '', price: '', dishes: ['백미밥', '팽이장국', '연어치즈까스&타르s'] }] }
  ]
}]);
assert.deepEqual(parse(json, '2026-12-13'), []);
assert.deepEqual(parse(JSON.stringify({ result: 'Y', RESTINFO: [{ REST_NO: '3', NAME: 'a', WORK: '' }], RESTDATA: [{ REST_NO: '3', MENU_DATE: '20261214', PRICELEVEL: '0', MENU: e('입력대기중') }] }), '2026-12-14'), []);
console.log('hongik ok');
