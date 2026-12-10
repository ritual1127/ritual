import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const context = vm.createContext({});
vm.runInContext(fs.readFileSync(new URL('../calc-core.js', import.meta.url), 'utf8'), context);
// vm 안에서 만든 객체는 프로토타입이 달라 deepEqual 전에 현재 realm 객체로 옮긴다.
const plain = value => JSON.parse(JSON.stringify(value));
const c = vm.runInContext('({ formatNumber, fixedNumber, gradeFor, nextGradeGap, weightedSum, quickScore, ceil2, requiredScore, rankPercentile, rankGrade, rankTier, rankRowStatus, mapGrade, gpaSummary, convertGpa, projectedScore, absGrade, suneungMinimum })', context);

// 수행·지필
assert.equal(c.weightedSum([{ score: 90, weight: 40 }, { score: 80, weight: 30 }, { score: 70, weight: 30 }]), 81);
assert.equal(c.weightedSum([{ score: 92, weight: 20 }, { score: 88, weight: 20 }, { score: 81, weight: 30 }, { score: 86, weight: 30 }]), 86.1);
assert.equal(c.weightedSum([{ score: 89.7, weight: 30 }, { score: 90.3, weight: 30 }, { score: 90, weight: 40 }]), 90);
assert.equal(c.gradeFor(90), 'A');
assert.equal(c.gradeFor(89.99), 'B');
assert.equal(c.gradeFor(59.99), 'E');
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

// 시즌 안내·수능 D-day(season.js는 document가 없으면 화면을 건드리지 않는다)
const sctx = vm.createContext({});
vm.runInContext(fs.readFileSync(new URL('../season.js', import.meta.url), 'utf8'), sctx);
const s = vm.runInContext('({ SUNEUNG_DATES, seasonFor, suneungLine })', sctx);
for (const [exam, score] of s.SUNEUNG_DATES) { assert.equal(new Date(exam + 'T00:00').getDay(), 4); assert.equal(new Date(score + 'T00:00').getDay(), 5); assert.ok(score > exam); }
const sf = d => plain(s.seasonFor(d));
assert.deepEqual(sf('2026-11-05'), { tag: 'D-14', text: '수능 가채점·최저 계산기', href: '/suneung/' });
assert.equal(sf('2026-10-20').tag, 'D-30'); assert.equal(sf('2026-10-19'), null); assert.equal(sf('2026-11-18').tag, 'D-1');
assert.equal(sf('2026-11-19').tag, '오늘'); assert.equal(sf('2026-11-20').tag, '가채점'); assert.equal(sf('2026-11-23').tag, '가채점');
assert.deepEqual(sf('2026-11-24'), { tag: '기말', text: '기말고사 목표 점수 계산', href: '/target-score/' });
assert.equal(sf('2026-12-10').tag, '기말');
assert.equal(sf('2026-12-11').tag, '발표'); assert.equal(sf('2026-12-14').tag, '발표'); assert.equal(sf('2026-12-15').href, '/rank/');
assert.equal(sf('2027-01-15'), null); assert.equal(sf('2027-03-25').href, '/suneung/'); assert.equal(sf('2027-04-11').tag, '중간');
assert.equal(sf('2027-06-12').tag, '모평'); assert.equal(sf('2027-06-13').tag, '기말'); assert.equal(sf('2027-07-31').href, '/rank/');
assert.equal(sf('2027-08-20').tag, '모평'); assert.equal(sf('2027-10-18').tag, '중간'); assert.equal(sf('2027-10-19').tag, 'D-30');
assert.equal(sf('2027-11-22').tag, '가채점'); assert.equal(sf('2027-11-23'), null); assert.equal(sf('2027-12-13').tag, '발표'); assert.equal(sf('2027-12-14').href, '/rank/');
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

// 성적판: 과목별 전망, 시간표 과목 고르기, 다음 시험, 반영비율 공유 링크
const b = vm.runInContext('({ subjectOutlook, timetableSubjects, nextExam, encodeSetup, decodeSetup })', context);
const row = (score, weight) => ({ score, weight });
// 기말 30%만 남음: 지금 60점, 만점을 받아야 A
assert.deepEqual(plain(b.subjectOutlook([row(90, 40), row(80, 30), row(null, 30)])), { score: 60, total: 100, blanks: 1, grade: null, remaining: 30, floor: 'D', best: { grade: 'A', need: 100 } });
// A는 123.34점이 필요해 불가능, B는 90점
assert.deepEqual(plain(b.subjectOutlook([row(80, 40), row(70, 30), row(null, 30)])), { score: 53, total: 100, blanks: 1, grade: null, remaining: 30, floor: 'E', best: { grade: 'B', need: 90 } });
assert.deepEqual(plain(b.subjectOutlook([row(95, 50), row(95, 40), row(null, 10)])).best, { grade: 'A', need: 45 });
// 이미 A가 확정되면 필요한 점수는 0
assert.deepEqual(plain(b.subjectOutlook([row(100, 60), row(100, 35), row(null, 5)])).best, { grade: 'A', need: 0 });
// 필요한 점수는 올림(덜 보여주면 안 된다): (90-58.05)/35*100 = 91.2857…
assert.equal(b.subjectOutlook([row(90, 35), row(88.5, 30), row(null, 35)]).best.need, 91.29);
// 남은 평가가 여러 개면 남은 비율을 합친다
assert.deepEqual(plain(b.subjectOutlook([row(90, 40), row(null, 30), row(null, 30)])), { score: 36, total: 100, blanks: 2, grade: null, remaining: 60, floor: 'E', best: { grade: 'A', need: 90 } });
// 점수가 하나도 없으면 지금 점수는 0에서 시작한다
assert.deepEqual(plain(b.subjectOutlook([row(null, 50), row(null, 50)])), { score: null, total: 100, blanks: 2, grade: null, remaining: 100, floor: null, best: { grade: 'A', need: 90 } });
// 다 넣었으면 등급이 나오고 전망은 없다
assert.deepEqual(plain(b.subjectOutlook([row(90, 40), row(80, 30), row(70, 30)])), { score: 81, total: 100, blanks: 0, grade: 'B', remaining: 0, floor: 'B', best: null });
// 비율 합계가 100이 아니거나 비율이 빈 행이 있으면 전망을 내지 않는다
assert.equal(b.subjectOutlook([row(90, 40), row(null, 30)]).best, null);
assert.equal(b.subjectOutlook([row(90, null), row(80, 100)]).best, null);
assert.equal(b.subjectOutlook([row(120, 50), row(80, 50)]), null);
assert.equal(b.subjectOutlook([]), null);

// 비율 0%인 빈 평가는 없는 평가로 본다(NaN을 보여 주지 않는다)
assert.deepEqual(plain(b.subjectOutlook([row(90, 40), row(80, 30), row(70, 30), row(null, 0)])), { score: 81, total: 100, blanks: 0, grade: 'B', remaining: 0, floor: 'B', best: null });
assert.deepEqual(plain(b.subjectOutlook([row(90, 40), row(80, 30), row(null, 30), row(null, 0)])).best, { grade: 'A', need: 100 });

// 시간표에서 성적이 나오는 과목만: 보강 표시는 떼고, 창체·휴업·시험·한 번뿐인 행사는 뺀다. 많이 든 과목부터.
const names = (name, n) => Array(n).fill(name);
assert.deepEqual(plain(b.timetableSubjects([...names('통합사회2', 18), ...names('미술', 14), ...names('한국사2', 12), '[보강]한국사2', ...names('자율·자치활동', 11), '[보강]자율·자치활동', '동아리활동', ...names('재량휴업일', 13), ...names('기말고사', 6), '수능장행행사', ...names('과학탐구실험2', 4), ...names('진로와 직업', 3)])),
  ['통합사회2', '미술', '한국사2', '과학탐구실험2', '진로와 직업']);
assert.deepEqual(plain(b.timetableSubjects(['국어', '  국어 ', '수학'])), ['국어']);
assert.deepEqual(plain(b.timetableSubjects([])), []);

// 다음 시험: 주말을 사이에 둔 날짜는 한 기간으로 묶고, 끝나지 않은 가장 가까운 기간을 고른다
const exam = (ymd, name = '기말고사') => ({ ymd, name });
const week = ['20261207', '20261208', '20261209', '20261210', '20261211'].map(d => exam(d));
assert.deepEqual(plain(b.nextExam(week, '20261203')), { name: '기말고사', start: '20261207', end: '20261211', dday: 4, ongoing: false });
assert.deepEqual(plain(b.nextExam(week, '20261209')), { name: '기말고사', start: '20261207', end: '20261211', dday: 0, ongoing: true });
assert.deepEqual(plain(b.nextExam(week, '20261211')), { name: '기말고사', start: '20261207', end: '20261211', dday: 0, ongoing: true });
assert.equal(b.nextExam(week, '20261212'), null);
assert.deepEqual(plain(b.nextExam([exam('20261210'), exam('20261214'), exam('20261211')], '20261201')), { name: '기말고사', start: '20261210', end: '20261214', dday: 9, ongoing: false });
// 달이 바뀌어도 날짜 차이가 맞아야 한다
assert.equal(b.nextExam([exam('20270104', '2학기 2차 지필평가')], '20261228').dday, 7);
// 모의고사·행사는 시험으로 세지 않고, 지난 시험은 건너뛴다
assert.deepEqual(plain(b.nextExam([exam('20261014', '중간고사'), exam('20261124', '11월 모의고사'), exam('20261125', '수능장행행사'), exam('20261215', '2학기 2회고사')], '20261120')), { name: '2학기 2회고사', start: '20261215', end: '20261215', dday: 25, ongoing: false });
assert.equal(b.nextExam([], '20261201'), null);
// 시험 낱말이 다른 일정 안에 들어 있으면 시험이 아니다
for (const name of ['학기말 방학식', '기말고사 성적 이의신청', '중간놀이', '중간 수행평가 마감', '지필평가 결과 확인', '3월 모의고사']) assert.equal(b.nextExam([exam('20261215', name)], '20261201'), null, name);
for (const name of ['기말고사', '1학기 2차 지필평가', '중간 고사', '2학기 기말평가', '정기고사', '2회고사']) assert.equal(b.nextExam([exam('20261215', name)], '20261201')?.name, name, name);

// 반영비율 공유 링크: 과목 이름과 비율만 담는다(점수는 담지 않는다)
const setup = { name: '공통수학2', performance: [{ score: '95', weight: '20' }, { score: '', weight: '20' }], exam: [{ score: '88', weight: '30' }, { score: '', weight: '30' }] };
// 비율은 반올림하지 않고 그대로 보낸다(33.333 셋이 99.99가 되면 안 된다)
assert.equal(b.decodeSetup(b.encodeSetup({ name: 'x', performance: [{ weight: '33.333' }, { weight: '33.333' }, { weight: '33.334' }], exam: [] })).performance.map(r => r.weight).join(), '33.333,33.333,33.334');
assert.equal(b.encodeSetup(setup), 'n=%EA%B3%B5%ED%86%B5%EC%88%98%ED%95%992&p=20,20&e=30,30');
assert.deepEqual(plain(b.decodeSetup('?' + b.encodeSetup(setup))), { name: '공통수학2', performance: [{ score: '', weight: '20' }, { score: '', weight: '20' }], exam: [{ score: '', weight: '30' }, { score: '', weight: '30' }] });
assert.deepEqual(plain(b.decodeSetup('n=%EC%B2%B4%EC%9C%A1&p=40,60&e=')), { name: '체육', performance: [{ score: '', weight: '40' }, { score: '', weight: '60' }], exam: [] });
assert.deepEqual(plain(b.decodeSetup('?n=A+B&p=12.5&e=87.5&utm_source=x')), { name: 'A B', performance: [{ score: '', weight: '12.5' }], exam: [{ score: '', weight: '87.5' }] });
for (const bad of ['', '?p=20&e=80', '?n=&p=20&e=80', '?n=x&p=abc&e=80', '?n=x&p=120&e=80', '?n=x&p=-1&e=80', '?n=x&p=&e=', '?n=x&p=' + Array(11).fill(5).join(','), '?n=' + 'x'.repeat(31) + '&p=50&e=50', '?n=%E0%A4%A&p=50&e=50']) assert.equal(b.decodeSetup(bad), null, bad);

console.log('계산 함수 자체 점검 통과');
