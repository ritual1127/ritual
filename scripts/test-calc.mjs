import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const context = vm.createContext({});
vm.runInContext(fs.readFileSync(new URL('../calc-core.js', import.meta.url), 'utf8'), context);
// vm 안에서 만든 객체는 프로토타입이 달라 deepEqual 전에 현재 realm 객체로 옮긴다.
const plain = value => JSON.parse(JSON.stringify(value));
const c = vm.runInContext('({ formatNumber, fixedNumber, gradeFor, nextGradeGap, weightedSum, quickScore, ceil2, requiredScore, rankPercentile, rankGrade, classGrade, rankTier, rankRowStatus, mapGrade, gpaSummary, convertGpa, projectedScore, absGrade, cutGrade, suneungMinimum })', context);

// 수행·지필
assert.equal(c.weightedSum([{ score: 90, weight: 40 }, { score: 80, weight: 30 }, { score: 70, weight: 30 }]), 81);
assert.equal(c.weightedSum([{ score: 92, weight: 20 }, { score: 88, weight: 20 }, { score: 81, weight: 30 }, { score: 86, weight: 30 }]), 86.1);
assert.equal(c.weightedSum([{ score: 89.7, weight: 30 }, { score: 90.3, weight: 30 }, { score: 90, weight: 40 }]), 90);
assert.equal(c.gradeFor(90), 'A');
assert.equal(c.gradeFor(89.99), 'B');
assert.equal(c.gradeFor(59.99), 'E');
// 90점으로 보이면 A다: 합계는 소수 둘째 자리까지 반올림해 쓴다
assert.equal(c.gradeFor(89.995), 'A');
assert.equal(c.nextGradeGap(89.995), null);
assert.deepEqual(plain(c.nextGradeGap(86.5)), { grade: 'A', gap: 3.5 });
assert.equal(c.nextGradeGap(95), null);
assert.equal(c.formatNumber(86.5), '86.5');
assert.equal(c.formatNumber(90 - 86.66), '3.34');
assert.equal(c.formatNumber(-0.001), '0');
// toFixed는 4.085를 4.08로 내린다(이진 표현). 사람 기대대로 반올림해야 한다.
assert.equal(c.fixedNumber(3.8 / 4 * 4.3), '4.09');
assert.equal(c.fixedNumber(1.005), '1.01');
assert.equal(c.fixedNumber(3.6), '3.60');
assert.equal(c.fixedNumber(-0.001), '0.00');
assert.equal(c.formatNumber(86.125), '86.13');

// 빠른 계산: 점수·비율이 둘 다 빈 행은 없는 평가, 하나만 빈 행은 빈칸. 빈칸이 있거나 비율 합계가 100이 아니면 등급이 없다.
assert.deepEqual(plain(c.quickScore([{ score: 90, weight: 40 }, { score: 80, weight: 30 }, { score: 70, weight: 30 }])), { score: 81, total: 100, blanks: 0, grade: 'B' });
// 기말고사 점수만 아직 없음: 비율 합계는 입력한 비율 전부(100), 점수는 지금까지 반영된 값
assert.deepEqual(plain(c.quickScore([{ score: 90, weight: 40 }, { score: 80, weight: 30 }, { score: null, weight: 30 }])), { score: 60, total: 100, blanks: 1, grade: null });
assert.deepEqual(plain(c.quickScore([{ score: 90, weight: 40 }, { score: 80, weight: 40 }, { score: 70, weight: 30 }])), { score: 89, total: 110, blanks: 0, grade: null });
// 중간고사가 없는 과목: 통째로 빈 행은 빼고 계산
assert.deepEqual(plain(c.quickScore([{ score: 90, weight: 60 }, { score: null, weight: null }, { score: 70, weight: 40 }])), { score: 82, total: 100, blanks: 0, grade: 'B' });
// 점수만 넣고 비율을 안 넣음: 계산할 행이 없고 빈칸만 있다
assert.deepEqual(plain(c.quickScore([{ score: 90, weight: null }, { score: 80, weight: null }])), { score: null, total: 0, blanks: 2, grade: null });
assert.deepEqual(plain(c.quickScore([{ score: null, weight: 40 }, { score: null, weight: 60 }])), { score: null, total: 100, blanks: 2, grade: null });
assert.deepEqual(plain(c.quickScore([{ score: 90, weight: 0 }])), { score: 0, total: 0, blanks: 0, grade: null });
// 0%라고 적은 줄은 점수가 비어 있어도 빈칸으로 세지 않는다(기말을 안 보는 과목)
assert.deepEqual(plain(c.quickScore([{ score: 90, weight: 60 }, { score: 80, weight: 40 }, { score: null, weight: 0 }])), { score: 86, total: 100, blanks: 0, grade: 'B' });
assert.equal(c.quickScore([{ score: null, weight: 0 }]), null);
assert.equal(c.quickScore([{ score: 120, weight: 40 }]), null);
assert.equal(c.quickScore([{ score: 90, weight: -5 }]), null);
assert.equal(c.quickScore([{ score: null, weight: null }, { score: null, weight: null }]), null);
assert.equal(c.quickScore([]), null);

// 목표점수
assert.equal(c.requiredScore(90, 54, 40).score, 90);
assert.equal(c.requiredScore(90, 51, 40).score, 97.5);
assert.equal(c.requiredScore(80, 85, 20).status, 'reached');
assert.equal(c.requiredScore(95, 50, 40).status, 'impossible');
assert.equal(c.requiredScore(90, 90, 0).status, 'no-remaining');
assert.equal(c.ceil2(97.5), 97.5);
assert.equal(c.ceil2(97.501), 97.51);
assert.equal(c.ceil2(97.49999999999999), 97.5);

// 내신등급
assert.equal(c.rankPercentile(8, 1, 200), 4);
assert.equal(c.rankPercentile(10, 3, 100), 11);
assert.equal(c.rankGrade(4, 9), 1);
assert.equal(c.rankGrade(4.01, 9), 2);
assert.equal(c.rankGrade(100, 9), 9);
assert.equal(c.rankGrade(10, 5), 1);
assert.equal(c.rankGrade(10.1, 5), 2);
// 학교생활기록부 기재요령·학업성적관리 시행지침의 예: 등급별 누적 인원은 반올림, 두 등급에 걸친 동점자만 중간석차백분율
const byHead = (rank, tie, total, system) => c.classGrade({ rank, tie, total }, system);
assert.equal(byHead(10, 1, 96, 5), 1); // 9.6명 = 10명
assert.equal(byHead(11, 1, 96, 5), 2);
assert.equal(byHead(1, 19, 96, 5), 2); // 10.42%
assert.equal(byHead(2, 15, 120, 5), 1); // 7.5%
assert.equal(byHead(4, 1, 96, 9), 1); // 3.84명 = 4명
assert.equal(byHead(1, 7, 96, 9), 2); // 4.17%
assert.equal(byHead(2, 6, 130, 9), 1); // 3.46%
assert.equal(byHead(1, 1, 12, 9), 2); // 0.48명이면 1등급이 없다
assert.equal(byHead(96, 1, 96, 9), 9);
for (const system of [5, 9]) for (let total = 1; total <= 300; total++) for (let rank = 1, last = 1; rank <= total; rank++) { // 등수가 내려갈 때 등급이 좋아지지 않는다
  const grade = byHead(rank, 1, total, system);
  assert.ok(grade >= last && grade <= system, `${total}명 ${rank}등 ${system}등급제`);
  last = grade;
}
assert.equal(c.rankTier(3, 9), 'B');
assert.equal(c.rankTier(5, 5), 'E');
assert.equal(c.rankRowStatus({ total: 30, rank: 29, tie: 3 }), 'invalid');
assert.equal(c.rankRowStatus({ total: 30, rank: null, tie: 1 }), 'pending');
assert.equal(c.rankRowStatus({ total: 30, rank: 28, tie: 3 }), 'ok');

// 학점
assert.equal(c.gpaSummary([{ credit: 3, grade: 'A+' }, { credit: 2, grade: 'B0' }], '4.5').gpa, 3.9);
assert.equal(c.gpaSummary([{ credit: 3, grade: 'F' }, { credit: 2, grade: 'A0' }], '4.5').gpa, 1.6);
assert.deepEqual(plain(c.gpaSummary([{ credit: 2, grade: 'P' }], '4.5')), { total: 2, graded: 0, gpa: null });
assert.equal(c.mapGrade('A-', '4.5'), 'A0');
assert.equal(c.mapGrade('P', '4.3'), 'P');
assert.equal(c.mapGrade('??', '4.5'), 'A+');

// GPA 환산
assert.equal(c.convertGpa(4.5, 4.5, 4.3), 4.3);
assert.equal(c.convertGpa(-1, 4.5, 4.3), null);
assert.equal(c.convertGpa(5, 4.5, 4.3), null);
assert.equal(c.convertGpa(1, 0, 4.3), null);

// 비율 빠른 채우기: 합이 정확히 total이 되도록 나머지는 마지막 칸에

// 만약에 슬라이더
assert.equal(c.projectedScore(51, 40, 97.5), 90);
assert.equal(c.projectedScore(51, 40, 100), 91);
assert.equal(c.projectedScore(51, 40, 0), 51);

// 수능: 절대평가 등급
assert.equal(c.absGrade('english', 100), 1); assert.equal(c.absGrade('english', 90), 1); assert.equal(c.absGrade('english', 89), 2);
assert.equal(c.absGrade('english', 20), 8); assert.equal(c.absGrade('english', 19), 9); assert.equal(c.absGrade('english', 0), 9);
assert.equal(c.absGrade('english', 101), null); assert.equal(c.absGrade('english', null), null); assert.equal(c.absGrade('english', NaN), null);
assert.equal(c.absGrade('history', 50), 1); assert.equal(c.absGrade('history', 40), 1); assert.equal(c.absGrade('history', 39), 2);
assert.equal(c.absGrade('history', 5), 8); assert.equal(c.absGrade('history', 4), 9); assert.equal(c.absGrade('history', 51), null); assert.equal(c.absGrade('history', -1), null);

// 수능: 최저 충족
const G = o => ({ kor: null, math: null, eng: null, hist: null, inq1: null, inq2: null, ...o });
const R = o => ({ areas: ['kor', 'math', 'eng', 'inq'], count: 3, mode: 'sum', limit: 6, inq: 'best', must: '', hist: 0, ...o });
const m = (g, r) => plain(c.suneungMinimum(G(g), R(r)));
let r = m({ kor: 2, math: 4, eng: 2, inq1: 1, inq2: 3 });
assert.equal(r.status, 'met'); assert.equal(r.sum, 5); assert.deepEqual(r.picked.map(p => p.area), ['inq', 'kor', 'eng']);
r = m({ kor: 3, math: 4, eng: 3, inq1: 3 }); assert.equal(r.status, 'unmet'); assert.equal(r.gap, 3);
// 탐구 평균·버림
r = m({ kor: 2, eng: 2, inq1: 2, inq2: 3 }, { inq: 'avgFloor' }); assert.equal(r.status, 'met'); assert.equal(r.sum, 6); assert.equal(r.inqValue, 2);
r = m({ kor: 2, eng: 2, inq1: 2, inq2: 3 }, { inq: 'avg' }); assert.equal(r.status, 'unmet'); assert.equal(r.sum, 6.5); assert.equal(r.gap, 0.5);
r = m({ kor: 2, eng: 1, inq1: 2, inq2: 3 }, { inq: 'avg' }); assert.equal(r.sum, 5.5); assert.equal(r.status, 'met');
// 평균은 두 과목이 다 있어야 한다: 한 과목으로 몰래 계산하지 않는다
r = m({ kor: 1, math: 2, eng: 2, inq1: 1 }, { inq: 'avg' }); assert.equal(r.status, 'met'); assert.ok(!r.picked.some(p => p.area === 'inq'));
r = m({ kor: 1, eng: 2, inq1: 1 }, { inq: 'avg' }); assert.equal(r.status, 'pending'); assert.ok(r.missing.includes('inq'));
// 필수 영역
r = m({ kor: 1, math: 3, eng: 1, inq1: 1 }, { count: 2, limit: 4, must: 'math' }); assert.equal(r.status, 'met'); assert.deepEqual(r.picked.map(p => p.area), ['math', 'kor']);
r = m({ kor: 1, math: 3, eng: 1, inq1: 1 }, { count: 2, limit: 3, must: 'math' }); assert.equal(r.status, 'unmet'); assert.equal(r.gap, 1);
r = m({ kor: 1, eng: 1, inq1: 1 }, { count: 2, must: 'math' }); assert.equal(r.status, 'pending'); assert.ok(r.missing.includes('must'));
r = m({ kor: 1, eng: 1 }, { areas: ['kor', 'eng'], count: 2, limit: 2, must: 'math' }); assert.equal(r.status, 'met'); // 꺼진 영역은 필수로 치지 않는다
// 각각 조건
r = m({ kor: 1, math: 3, eng: 2, inq1: 2 }, { mode: 'each', limit: 2 }); assert.equal(r.status, 'met'); assert.equal(r.within, 3);
r = m({ kor: 1, math: 3, eng: 3, inq1: 2 }, { mode: 'each', limit: 2 }); assert.equal(r.status, 'unmet'); assert.equal(r.within, 2); assert.equal(r.gap, 1);
// 한국사 조건
r = m({ kor: 1, math: 1, eng: 1, inq1: 1, hist: 5 }, { hist: 4 }); assert.equal(r.status, 'unmet'); assert.equal(r.histOk, false);
r = m({ kor: 1, math: 1, eng: 1, inq1: 1 }, { hist: 4 }); assert.equal(r.status, 'pending'); assert.ok(r.missing.includes('hist'));
r = m({ kor: 1, math: 1, eng: 1, inq1: 1, hist: 4 }, { hist: 4 }); assert.equal(r.status, 'met'); assert.equal(r.histOk, true);
r = m({ kor: 1, math: 1, eng: 1, inq1: 1, hist: 9 }); assert.equal(r.status, 'met'); assert.equal(r.histOk, null); // 조건 없으면 한국사는 보지 않는다
// 입력 부족·잘못된 조건
r = m({ kor: 2, eng: 2 }); assert.equal(r.status, 'pending'); assert.ok(r.missing.includes('count')); assert.equal(r.need, 3); assert.equal(r.have, 2);
r = m({ kor: 1, math: 1, eng: 1 }, { areas: ['kor', 'math'], count: 3 }); assert.equal(r.status, 'invalid');
// 꺼진 영역은 등급이 있어도 고르지 않는다
r = m({ kor: 1, math: 9, eng: 1, inq1: 1 }, { areas: ['kor', 'math', 'inq'], count: 2, limit: 2 }); assert.equal(r.status, 'met'); assert.deepEqual(r.picked.map(p => p.area), ['kor', 'inq']);

// 통합사회·통합과학 따로(대학이 '사탐, 과탐'을 두 영역으로 세는 방식)
const low = { kor: 4, math: 4, eng: 3, inq1: 2, inq2: 2 };
r = m(low, { limit: 7, inq: 'split' }); assert.equal(r.status, 'met'); assert.equal(r.sum, 7); assert.deepEqual(r.picked.map(p => p.area), ['soc', 'sci', 'eng']);
r = m(low, { limit: 7 }); assert.equal(r.status, 'unmet'); assert.equal(r.sum, 9);
r = m({ ...low, kor: 1, math: 1 }, { count: 5, limit: 9, inq: 'split' }); assert.equal(r.status, 'met'); assert.equal(r.sum, 9);
r = m({ kor: 1, math: 1, eng: 1, inq1: 1 }, { count: 5, inq: 'split' }); assert.equal(r.status, 'pending'); assert.deepEqual(r.unset, ['sci']);
// 통합과학만·평균 반올림
r = m({ kor: 1, math: 5, eng: 5, inq1: 1, inq2: 3 }, { count: 2, limit: 3, inq: 'sci' }); assert.equal(r.sum, 4); assert.equal(r.status, 'unmet');
r = m({ kor: 1, math: 1, inq1: 1 }, { inq: 'sci' }); assert.equal(r.status, 'pending'); assert.deepEqual(r.unset, ['eng', 'sci']);
r = m({ math: 1, eng: 1, inq1: 2, inq2: 3 }, { limit: 4, inq: 'avgUp' }); assert.equal(r.inqValue, 3); assert.equal(r.status, 'unmet');
// 필수 영역 두 개: 하나 이상('|') / 둘 다('+')
const yonsei = { areas: ['kor', 'math', 'inq'], inq: 'split', engMax: 3, hist: 4 };
const y = { kor: 3, math: 3, eng: 3, hist: 4, inq1: 1, inq2: 1 };
r = m(y, { ...yonsei, count: 2, limit: 4, must: 'kor|math' }); assert.equal(r.status, 'met'); assert.deepEqual(r.picked.map(p => p.area), ['kor', 'soc']);
r = m({ ...y, kor: 4, math: 2 }, { ...yonsei, count: 2, limit: 4, must: 'kor|math' }); assert.deepEqual(r.picked.map(p => p.area), ['math', 'soc']);
r = m({ ...y, kor: 2 }, { ...yonsei, count: 3, limit: 6, must: 'kor+math' }); assert.equal(r.status, 'met'); assert.deepEqual(r.picked.map(p => p.area), ['kor', 'math', 'soc']);
r = m({ ...y, math: null }, { ...yonsei, count: 3, limit: 6, must: 'kor+math' }); assert.equal(r.status, 'pending'); assert.ok(r.missing.includes('must'));
r = m({ ...y, math: null }, { ...yonsei, count: 2, limit: 4, must: 'kor|math' }); assert.equal(r.status, 'met');
r = m({ kor: 1, math: 2, eng: 1, inq1: 2, inq2: 3 }, { limit: 5, must: 'math+inq', inq: 'avgFloor' }); assert.equal(r.status, 'met'); assert.equal(r.sum, 5);
// 등급 합과 따로 보는 영어 상한
r = m({ ...y, eng: 4 }, { ...yonsei, count: 2, limit: 4, must: 'kor|math' }); assert.equal(r.status, 'unmet'); assert.equal(r.engOk, false); assert.equal(r.gap, 0);
r = m({ ...y, eng: null }, { ...yonsei, count: 2, limit: 4, must: 'kor|math' }); assert.equal(r.status, 'pending'); assert.ok(r.missing.includes('eng'));
// 한국사를 반영 영역으로 세는 대학
r = m({ kor: 4, math: 4, eng: 3, inq1: 3, inq2: 5, hist: 1 }, { areas: ['kor', 'math', 'eng', 'inq', 'hist'], limit: 7 }); assert.equal(r.status, 'met'); assert.equal(r.picked[0].area, 'hist');
// 제2외국어·한문: 탐구 한 과목 자리(더 좋을 때만) 또는 영어 대신
r = m({ kor: 2, math: 5, eng: 2, inq1: 4, inq2: 3, lang: 1 }, { limit: 5, lang: 'inq' }); assert.equal(r.status, 'met'); assert.equal(r.langUsed, true);
r = m({ kor: 2, math: 5, eng: 2, inq1: 4, inq2: 3, lang: 1 }, { limit: 5 }); assert.equal(r.status, 'unmet'); assert.equal(r.langUsed, false);
r = m({ kor: 2, eng: 2, inq1: 4, inq2: 3, lang: 1 }, { inq: 'avg', lang: 'inq' }); assert.equal(r.inqValue, 2); assert.equal(r.status, 'met');
r = m({ kor: 5, math: 5, eng: 5, inq1: 4, inq2: 3, lang: 1 }, { count: 2, limit: 4, inq: 'split', lang: 'inq' }); assert.deepEqual(r.picked.map(p => p.area), ['lang', 'sci']);
r = m({ kor: 1, math: 1, inq1: 1, inq2: 3, lang: 1 }, { inq: 'sci', lang: 'inq' }); assert.equal(r.inqValue, 3); // 통합과학 지정이면 대신하지 못한다
r = m({ kor: 2, eng: 2, inq1: 1, inq2: 1, lang: 3 }, { lang: 'inq' }); assert.equal(r.langUsed, false);
r = m({ kor: 3, eng: 5, lang: 2 }, { areas: ['kor', 'eng'], count: 2, limit: 5, lang: 'eng' }); assert.equal(r.status, 'met'); assert.equal(r.langUsed, true);
r = m({ kor: 3, eng: 3 }, { areas: ['kor', 'eng'], count: 2, limit: 5, lang: 'eng' }); assert.equal(r.status, 'unmet'); assert.deepEqual(r.unset, ['lang']);
// 2등급도 1등급으로 쳐 주는 대학
r = m({ kor: 5, eng: 2, inq1: 6 }, { count: 2, limit: 6, up: 'eng' }); assert.equal(r.status, 'met'); assert.equal(r.sum, 6);
r = m({ kor: 3, math: 3, eng: 4, inq1: 4, inq2: 2 }, { limit: 7, inq: 'split', up: 'sci' }); assert.equal(r.status, 'met'); assert.equal(r.sum, 7);

// 원점수 → 등급(시험별 등급컷)
assert.equal(c.cutGrade({ max: 50, cuts: [43, 39.5, 35, 29.5, 21.5, 13.5, 10, 7.5] }, 39.5), 2); assert.equal(c.cutGrade({ max: 50, cuts: [43, 39.5, 35, 29.5, 21.5, 13.5, 10, 7.5] }, 39), 3);
assert.equal(c.cutGrade({ max: 50, cuts: [43, 39.5, 35, 29.5, 21.5, 13.5, 10, 7.5] }, 7), 9); assert.equal(c.cutGrade({ max: 50, cuts: [43] }, 51), null);
assert.equal(c.absGrade('language', 45), 1); assert.equal(c.absGrade('language', 44), 2); assert.equal(c.absGrade('language', 9), 9);

// 대학별 최저·등급컷 자료(suneung-rules.js): 오타로 말이 안 되는 조건이 들어가지 않게 전부 돌려 본다
const { SUNEUNG_CUTS, SUNEUNG_RULES } = vm.runInContext(fs.readFileSync(new URL('../suneung-rules.js', import.meta.url), 'utf8') + ';({ SUNEUNG_CUTS, SUNEUNG_RULES })', vm.createContext({}));
for (const [exam, cuts] of Object.entries(SUNEUNG_CUTS)) for (const slot of ['kor', 'math', 'inq1', 'inq2']) {
  const list = cuts[slot], max = slot.startsWith('inq') ? 50 : 100;
  assert.equal(list.length, 8, `${exam} ${slot}`);
  assert.ok(list.every((cut, i) => cut <= max && cut * 2 % 1 === 0 && cut > (list[i + 1] ?? 0)), `${exam} ${slot} 내림차순`);
}
const names = Object.keys(SUNEUNG_RULES);
assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b, 'ko')));
const all = grade => Object.fromEntries(['kor', 'math', 'eng', 'hist', 'inq1', 'inq2', 'lang'].map(slot => [slot, grade]));
for (const name of names) {
  const labels = SUNEUNG_RULES[name].map(([label]) => label);
  assert.equal(new Set(labels).size, labels.length, `${name} 이름 겹침`);
  // 화면이 ' · '로 전형(묶음 제목)과 모집단위(항목)를 나눈다
  assert.ok(labels.every(label => label.split(' · ').length === 2), `${name} 이름은 '전형 · 모집단위' 꼴`);
  for (const [label, rule] of SUNEUNG_RULES[name]) {
    const where = `${name} ${label}`;
    const best = m(all(1), rule), worst = m(all(9), rule);
    assert.equal(best.status, 'met', where); assert.equal(worst.status, 'unmet', where);
    assert.ok(rule.mode === 'each' ? rule.limit >= 1 && rule.limit <= 4 : rule.limit >= rule.count && rule.limit <= rule.count * 6, `${where} 기준 값`);
    for (const area of (rule.must || '').split(/[+|]/).filter(Boolean)) assert.ok((rule.areas || ['kor', 'math', 'eng', 'inq']).includes(area), `${where} 필수 영역`);
  }
}

// 광고 글 목록: 낱말 찾기, 거르기, 분류마다 세기, 다 읽고 이어서 볼 글
const { findAds, nextAds } = await import('../partner/article.js');
const stories = [['a', '픽셀 경제 타이쿤', '게임·놀이', '무료', '가입 필요'], ['b', '기출콕', '공부·시험', '일부 유료', '가입 없이'], ['c', 'A Tiny Cup', '공부·시험', '무료', '가입 없이'], ['d', '옛 광고', null, '무료', '가입 없이']]
  .map(([id, name, kind, price, join]) => ({ id, name, kind, price, join, text: '한 줄 소개', url: `https://${id}.example.com/x` })), ids = list => list.map(ad => ad.id).join('');
for (const [want, by] of [['abcd', {}], ['a', { q: '픽셀경제' }], ['a', { q: ' 타이쿤  픽셀 ' }], ['c', { q: 'tiny' }], ['', { q: '픽셀 기출' }], ['bc', { kind: '공부·시험' }], ['c', { kind: '공부·시험', price: '무료' }], ['bcd', { join: '가입 없이' }], ['b', { q: 'b.example' }], ['', { kind: '없는 분류' }]]) assert.equal(ids(findAds(stories, by).found), want, JSON.stringify(by));
assert.equal(ids(findAds(stories, { kind: '공부·시험', price: '무료' }).fits), 'acd'); // 분류마다 몇 편인지는 분류를 고르기 전 것으로 센다
assert.deepEqual([['b', '공부·시험'], ['c', '공부·시험'], ['a', '게임·놀이'], ['없음', undefined]].map(([id, kind]) => ids(nextAds(stories, id, kind))), ['cda', 'bda', 'bcd', 'abcd']);

// 제휴 광고 한 줄(partner.js): 시작하는 팀을 고르게 돌린다. 글의 틀과 신청·심사는 feedback-api/test.mjs가 본다
const pctx = vm.createContext({});
vm.runInContext(fs.readFileSync(new URL('../partner.js', import.meta.url), 'utf8'), pctx);
const { partnersFrom, PARTNER_HOUSE } = vm.runInContext('({ partnersFrom, PARTNER_HOUSE })', pctx);
assert.ok(PARTNER_HOUSE.length >= 3); // 보고 있는 계산기를 빼도 두 장을 채울 수 있어야 한다
for (const { url, app } of PARTNER_HOUSE) assert.match(fs.readFileSync(new URL(`..${url}index.html`, import.meta.url), 'utf8'), new RegExp(`<body data-app="${app}"`));
assert.deepEqual([0, .4, .999].map(random => partnersFrom(['A', 'B', 'C'], random).join('')), ['ABC', 'BCA', 'CAB']); assert.deepEqual(plain(partnersFrom([], .5)), []);
// 한두 번 끊겨도 다시 받고, 없는 광고는 다시 묻지 않는다
for (const [fails, asked, result] of [[['끊김'], 2, 'ok'], [[500, '끊김'], 3, 'ok'], [['끊김', 503, '끊김'], 3, '끊김'], [[404], 1, '404']]) {
  let n = 0;
  Object.assign(pctx, { AbortSignal, setTimeout: done => done(), fetch: async () => { const now = fails[n++]; if (typeof now === 'string') throw new Error(now); return { ok: !now, status: now, json: async () => 'ok' }; } });
  assert.equal(await pctx.partnerGet().catch(error => error.message), result); assert.equal(n, asked);
}

// 시즌 안내·수능 D-day(season.js는 document가 없으면 화면을 건드리지 않는다)
const sctx = vm.createContext({});
vm.runInContext(fs.readFileSync(new URL('../season.js', import.meta.url), 'utf8'), sctx);
const s = vm.runInContext('({ SUNEUNG_DATES, seasonFor, suneungLine })', sctx);
for (const [exam, score] of s.SUNEUNG_DATES) { assert.equal(new Date(exam + 'T00:00').getDay(), 4); assert.equal(new Date(score + 'T00:00').getDay(), 5); assert.ok(score > exam); }
const sf = d => plain(s.seasonFor(d));
assert.deepEqual(sf('2026-11-05'), { tag: 'D-14', text: '수능 가채점·최저 계산기', href: '/suneung/' });
assert.equal(sf('2026-10-20').tag, 'D-30'); assert.equal(sf('2026-10-19').href, '/'); assert.equal(sf('2026-11-18').tag, 'D-1');
assert.equal(sf('2026-11-19').tag, '오늘'); assert.equal(sf('2026-11-20').tag, '가채점'); assert.equal(sf('2026-11-23').tag, '가채점');
assert.deepEqual(sf('2026-11-24'), { tag: '기말', text: '기말고사 목표 점수 계산', href: '/target-score/' });
assert.equal(sf('2026-12-10').tag, '기말');
assert.equal(sf('2026-12-11').tag, '발표'); assert.equal(sf('2026-12-14').tag, '발표'); assert.equal(sf('2026-12-15').tag, '기말'); assert.equal(sf('2026-12-18').href, '/rank/');
assert.equal(sf('2027-01-15').href, '/rank/'); assert.equal(sf('2027-02-25').href, '/todayclass/'); assert.equal(sf('2027-03-25').href, '/suneung/'); assert.equal(sf('2027-04-11').tag, '중간');
assert.equal(sf('2027-05-20').href, '/'); assert.equal(sf('2027-06-12').tag, '모평'); assert.equal(sf('2027-06-13').tag, '기말'); assert.equal(sf('2027-07-31').href, '/rank/');
assert.equal(sf('2027-08-05').href, '/todayclass/'); assert.equal(sf('2027-08-20').tag, '모평'); assert.equal(sf('2027-09-20').tag, '수행'); assert.equal(sf('2027-10-18').tag, '중간'); assert.equal(sf('2027-10-19').tag, 'D-30');
assert.equal(sf('2027-11-22').tag, '가채점'); assert.equal(sf('2027-11-23').href, '/'); assert.equal(sf('2027-12-13').tag, '발표'); assert.equal(sf('2027-12-14').tag, '기말');
// 학교 일정은 1년 내내 빈 날이 없다
for (let day = Date.UTC(2027, 0, 1); day < Date.UTC(2028, 0, 1); day += 86400000) assert.ok(s.seasonFor(new Date(day).toISOString().slice(0, 10)), new Date(day).toISOString());
// 대학생 페이지: 수능·내신 안내 없이 학점 일정만
const su = d => plain(s.seasonFor(d, 'univ'));
assert.equal(su('2026-12-11'), null); assert.deepEqual(su('2026-12-16'), { tag: '성적', text: '2학기 학점 평균 계산', href: '/gpa/' });
assert.equal(su('2026-11-19'), null); assert.equal(su('2027-01-05').href, '/gpa/'); assert.equal(su('2027-01-11').href, '/gpa-converter/');
assert.equal(su('2027-04-01'), null); assert.equal(su('2027-06-20').href, '/gpa/'); assert.equal(su('2027-08-31').href, '/gpa-converter/');
const sl = (...a) => plain(s.suneungLine(new Date(...a)));
assert.deepEqual(sl(2026, 10, 5, 9), { tag: 'D-14', text: '2027학년도 수능 · 11월 19일(목)', period: null });
assert.deepEqual(sl(2026, 10, 19, 7, 30), { tag: '오늘', text: '08:10까지 입실', period: 'enter' });
assert.deepEqual(sl(2026, 10, 19, 8, 10), { tag: '오늘', text: '다음 1교시 국어 08:40', period: '1' });
assert.deepEqual(sl(2026, 10, 19, 10, 15), { tag: '오늘', text: '다음 2교시 수학 10:30', period: '2' });
assert.deepEqual(sl(2026, 10, 19, 10, 45), { tag: '오늘', text: '지금 2교시 수학 · 12:10 종료', period: '2' });
assert.deepEqual(sl(2026, 10, 19, 12, 30), { tag: '오늘', text: '다음 3교시 영어 13:10', period: 'lunch' });
assert.equal(sl(2026, 10, 19, 13, 5).period, '3');
assert.deepEqual(sl(2026, 10, 19, 16, 36), { tag: '오늘', text: '지금 4교시 한국사·탐구 · 16:37 종료', period: '4' });
assert.deepEqual(sl(2026, 10, 19, 17, 44), { tag: '오늘', text: '지금 5교시 제2외국어·한문 · 17:45 종료', period: '5' });
assert.deepEqual(sl(2026, 10, 19, 17, 45), { tag: '오늘', text: '시험 끝 · 수고했어요', period: 'done' });
assert.deepEqual(sl(2026, 10, 20, 9), { tag: 'D-21', text: '수능 성적 통지 · 12월 11일(금)', period: null });
assert.deepEqual(sl(2026, 11, 11, 9), { tag: '오늘', text: '수능 성적 통지일', period: null });
assert.deepEqual(sl(2026, 11, 12, 9), { tag: 'D-341', text: '2028학년도 수능 · 2027년 11월 18일(목)', period: null });
assert.equal(s.suneungLine(new Date(2027, 11, 11, 9)), null);

console.log('계산 함수 자체 점검 통과');
