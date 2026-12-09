import assert from 'node:assert/strict';
import { parse } from '../src/campus/cbnu.js';

const day = (date, dishes, price) => `<article class="wc-card day-menu weekly-corner-day" data-menu-date="${date}"><div class="day-menu-head"><span class="day-menu-weekday">수</span><span class="day-menu-date">12.9</span></div><div class="menu-slot"><pre>${dishes}</pre><small class="menu-price-list">${price}</small></div></article>`;
const corner = (meal, name, days) => `<article class="weekly-corner-card"><header class="weekly-corner-head"><div><span class="weekly-corner-meal">${meal}</span><h5>${name}</h5></div><span class="menu-corner" data-corner-idx="1">${name}</span></header><div class="weekly-menu weekly-menu-page weekly-corner-days" data-weekly-menu-track>${days}</div></article>`;
const board = (name, info, corners) => `<article class="weekly-store-board" id="menu-store-44-week-0"><header class="weekly-store-head"><div><h4>${name}</h4><p>${info}</p></div><div class="weekly-store-actions" aria-hidden="true"><span>좌우로 밀어 요일 확인</span></div></header><div class="weekly-corner-grid">${corners}</div></article>`;

const html = `<div class="weekly-menu-week-panel" data-week-panel="0" data-week-start="2026-12-07"><section class="weekly-campus is-single-campus"><div class="weekly-store-stack">
${board('한빛식당', '제1학생회관(E3) 1층 · 점심: 11:00~14:30 , 저녁: 17:00~18:40',
  corner('점심', '점심코너', day('2026-12-08', '쭈삼불고기덮밥', '일반 6,700원\n조합원 5,200원') + day('2026-12-09', '(신메뉴)베트남식돼지갈비덮밥\n쌀국수국물\n(신메뉴)\n춘권튀김', '일반 6,700원\n조합원 5,200원'))
  + corner('저녁', '저녁코너', day('2026-12-09', '육개장\n멘츠까스&amp;소스', '일반 6,700원\n조합원 5,200원')))}
${board('별빛식당', '제1학생회관(E3) 2층 · 아침: 8:00~10:00, 점심: 11:30~14:30',
  corner('아침', '천원의아침', day('2026-12-09', '돈육개장\n식빵/딸기잼', '일반 6,000원\n조합원 5,000원')))}
${board('은하수식당(휴점)', '사범대학(N21) 옆 · 점심: 11:30~13:30 / 저녁: 17:30~19:00', '<p class="empty day-menu-empty">등록된 메뉴가 없습니다.</p>')}
</div></section></div>`;

assert.deepEqual(parse(html, '2026-12-09'), [
  { name: '한빛식당', meals: [
    { label: '중식', time: '11:00~14:30', menus: [{ name: '점심코너', price: '6,700원', dishes: ['베트남식돼지갈비덮밥', '쌀국수국물', '춘권튀김'] }] },
    { label: '석식', time: '17:00~18:40', menus: [{ name: '저녁코너', price: '6,700원', dishes: ['육개장', '멘츠까스&소스'] }] }
  ] },
  { name: '별빛식당', meals: [
    { label: '조식', time: '8:00~10:00', menus: [{ name: '천원의아침', price: '6,000원', dishes: ['돈육개장', '식빵/딸기잼'] }] }
  ] }
]);

// 주말(그 날짜 칸 없음) → 빈 목록
assert.deepEqual(parse(html, '2026-12-12'), []);
console.log('campus-cbnu ok');
