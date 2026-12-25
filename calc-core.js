// 계산기 공용 순수 함수. DOM을 건드리지 않으며 scripts/test-calc.mjs가 Node에서 그대로 검증한다.
const GRADE_CUTS = [['A', 90], ['B', 80], ['C', 70], ['D', 60], ['E', 0]];
const RANK_CUTS = { 9: [4, 11, 23, 40, 60, 77, 89, 96, 100], 5: [10, 34, 66, 90, 100] };
const RANK_TIERS = { 9: ['A', 'A', 'B', 'B', 'C', 'C', 'D', 'D', 'E'], 5: ['A', 'B', 'C', 'D', 'E'] };
const GPA_SCALES = {
  '4.5': { 'A+': 4.5, 'A0': 4.0, 'B+': 3.5, 'B0': 3.0, 'C+': 2.5, 'C0': 2.0, 'D+': 1.5, 'D0': 1.0, 'F': 0 },
  '4.3': { 'A+': 4.3, 'A0': 4.0, 'A-': 3.7, 'B+': 3.3, 'B0': 3.0, 'B-': 2.7, 'C+': 2.3, 'C0': 2.0, 'C-': 1.7, 'D+': 1.3, 'D0': 1.0, 'D-': 0.7, 'F': 0 },
  '4.0': { 'A+': 4.0, 'A0': 4.0, 'A-': 3.7, 'B+': 3.3, 'B0': 3.0, 'B-': 2.7, 'C+': 2.3, 'C0': 2.0, 'C-': 1.7, 'D+': 1.3, 'D0': 1.0, 'D-': 0.7, 'F': 0 }
};

// 0.1 + 0.2 같은 이진 소수 오차를 등급 경계 비교 전에 걷어낸다.
function roundFloat(value) { return Math.round(value * 1e9) / 1e9; }

// toFixed는 4.085(실제 4.08499…)를 4.08로 내린다. 표시용 반올림은 아주 작은 값을 더해 사람 기대에 맞춘다.
function fixedNumber(value, digits = 2) {
  const fixed = (value + Math.sign(value) * 1e-9).toFixed(digits);
  return Number(fixed) === 0 ? (0).toFixed(digits) : fixed;
}

function formatNumber(value, digits = 2) { return String(Number(fixedNumber(value, digits))); }

// 환산 점수 합계는 소수 둘째 자리까지 쓴다(학업성적관리 시행지침). 화면에 보이는 숫자와 등급이 어긋나지 않는다.
function gradeFor(score) { return GRADE_CUTS.find(([, min]) => Number(fixedNumber(score)) >= min)[0]; }

function nextGradeGap(score) {
  score = Number(fixedNumber(score));
  const index = GRADE_CUTS.findIndex(([, min]) => score >= min);
  if (index === 0) return null;
  const [grade, min] = GRADE_CUTS[index - 1];
  return { grade, gap: roundFloat(min - score) };
}

function weightedSum(items) {
  return roundFloat(items.reduce((sum, { score, weight }) => sum + score * weight, 0) / 100);
}

// 가이드 글의 빠른 계산. 점수가 비고 비율도 비었거나 0%인 행은 없는 평가로 빼고, 하나만 빈 행은 빈칸으로 센다.
// 범위 밖 값이 있으면 null. 빈칸이 있거나 비율 합계가 100이 아니면 등급 없이 지금까지 반영된 점수만 낸다.
function quickScore(rows) {
  const inRange = value => value === null || (Number.isFinite(value) && value >= 0 && value <= 100);
  const filled = rows.filter(({ score, weight }) => score !== null || (weight !== null && weight !== 0));
  if (!filled.length || !filled.every(({ score, weight }) => inRange(score) && inRange(weight))) return null;
  const complete = filled.filter(({ score, weight }) => score !== null && weight !== null);
  const blanks = filled.length - complete.length;
  const total = roundFloat(filled.reduce((sum, { weight }) => sum + (weight ?? 0), 0));
  const score = complete.length ? weightedSum(complete) : null;
  return { score, total, blanks, grade: score !== null && !blanks && Math.abs(total - 100) < 1e-9 ? gradeFor(score) : null };
}

// 필요 점수는 덜 보여주면 안 되므로 소수 둘째 자리에서 올림한다.
function ceil2(value) { return Math.ceil(value * 100 - 1e-7) / 100; }

function requiredScore(target, completedScore, remainingWeight) {
  if (!(remainingWeight > 0)) return { status: 'no-remaining' };
  const score = roundFloat((target - completedScore) * 100 / remainingWeight);
  if (score <= 0) return { status: 'reached', score: 0 };
  if (score > 100) return { status: 'impossible', score };
  return { status: 'possible', score };
}

function rankPercentile(rank, tie, total) { return roundFloat((rank + (tie - 1) / 2) * 100 / total); }

function rankGrade(percentile, system) {
  const index = RANK_CUTS[system].findIndex(max => percentile <= max);
  return (index === -1 ? RANK_CUTS[system].length - 1 : index) + 1;
}

// 등급별 인원은 수강자 수 × 누적 비율을 반올림한 수다(교육부 학교생활기록부 기재요령). 동점자가 두 등급에 걸칠 때만 중간석차백분율로 가른다.
function rankPlaces(total, system) { return RANK_CUTS[system].map(cut => Math.round(roundFloat(total * cut / 100))); }

function classGrade({ rank, tie, total }, system) {
  const places = rankPlaces(total, system), at = place => places.findIndex(last => place <= last) + 1;
  return at(rank) === at(rank + tie - 1) ? at(rank) : rankGrade(rankPercentile(rank, tie, total), system);
}

function rankTier(grade, system) { return RANK_TIERS[system][grade - 1]; }

function rankRowStatus({ total, rank, tie }) {
  if (!(total > 0) || !(rank > 0)) return 'pending';
  if (!(tie >= 1) || rank + tie - 1 > total) return 'invalid';
  return 'ok';
}

function mapGrade(grade, scale) {
  if (grade === 'P' || grade in GPA_SCALES[scale]) return grade;
  const base = String(grade).replace('-', '0');
  return base in GPA_SCALES[scale] ? base : 'A+';
}

function gpaSummary(rows, scale) {
  let total = 0, graded = 0, points = 0;
  for (const { credit, grade } of rows) {
    if (!(credit > 0)) continue;
    total += credit;
    if (grade === 'P') continue;
    graded += credit;
    points += (GPA_SCALES[scale][grade] ?? 0) * credit;
  }
  return { total, graded, gpa: graded ? roundFloat(points / graded) : null };
}

function projectedScore(completedScore, remainingWeight, examScore) {
  return roundFloat(completedScore + examScore * remainingWeight / 100);
}

function convertGpa(value, fromScale, toScale) {
  if (![value, fromScale, toScale].every(Number.isFinite) || fromScale <= 0 || toScale <= 0 || value < 0 || value > fromScale) return null;
  return value / fromScale * toScale;
}

// 수능 절대평가: 1~8등급 원점수 하한(그 아래는 9등급).
const SUNEUNG_ABS = {
  english: { max: 100, cuts: [90, 80, 70, 60, 50, 40, 30, 20] },
  history: { max: 50, cuts: [40, 35, 30, 25, 20, 15, 10, 5] },
  language: { max: 50, cuts: [45, 40, 35, 30, 25, 20, 15, 10] }
};

// 원점수가 몇 등급인지. cuts는 1~8등급 하한. 범위 밖이면 null.
function cutGrade({ max, cuts }, score) {
  if (typeof score !== 'number' || !(score >= 0 && score <= max)) return null;
  const index = cuts.findIndex(min => score >= min);
  return index === -1 ? 9 : index + 1;
}

function absGrade(subject, score) { return SUNEUNG_ABS[subject] ? cutGrade(SUNEUNG_ABS[subject], score) : null; }

// 수능 최저 충족 여부. 켠 영역에서 필수 영역을 먼저 넣고 나머지는 좋은 등급부터 count개를 고른다.
// rule.must: 'math'(포함) · 'kor|math'(하나 이상) · 'kor+math'(둘 다)
// rule.inq: best(상위 1과목) · avg·avgFloor·avgUp(2과목 평균) · split(통합사회·통합과학을 따로) · sci(통합과학만)
// rule.lang: 제2외국어·한문을 'inq'(탐구 한 과목으로) · 'eng'(영어 대신). 원래 등급보다 좋을 때만 바꾼다.
// rule.hist·rule.engMax: 등급 합과 따로 보는 한국사·영어 상한. rule.up: 2등급도 1등급으로 쳐 주는 과목('eng'·'sci').
function suneungMinimum(grades, rule) {
  const areas = ['kor', 'math', 'eng', 'inq', 'hist'].filter(area => rule.areas.includes(area));
  const split = rule.inq === 'split' && areas.includes('inq');
  const wanted = rule.must.split(/[+|]/).filter(area => areas.includes(area));
  const need = rule.must.includes('+') ? wanted.length : Math.min(1, wanted.length);
  if (!(rule.count >= Math.max(1, need)) || rule.count > areas.length + (split ? 1 : 0)) return { status: 'invalid' };
  const langFor = areas.includes(rule.lang) && !(rule.lang === 'inq' && rule.inq === 'sci') ? rule.lang : '';

  // up·lang은 '2등급을 1등급으로', '제2외국어·한문으로 대신'이 쓰였다는 표시
  const entry = (area, grade) => (grade === 2 && rule.up === area ? { area, grade: 1, up: true } : { area, grade: grade || null });
  const better = (a, b) => ((a.grade ?? 10) <= (b.grade ?? 10) ? a : b);
  const byGrade = (a, b) => a.grade - b.grade; // 안정 정렬이라 같은 등급이면 국어·수학·영어·탐구 순서가 유지된다
  const lang = { area: 'lang', grade: grades.lang || null, lang: true };

  const soc = entry('soc', grades.inq1), sci = entry('sci', grades.inq2);
  let subjects = rule.inq === 'sci' ? [sci] : [soc, sci];
  if (langFor === 'inq') subjects = better(soc, sci) === soc ? [soc, better(sci, lang)] : [sci, better(soc, lang)];
  const taken = subjects.filter(subject => subject.grade);
  let inq = { area: 'inq', grade: null };
  if (!rule.inq.startsWith('avg')) { if (taken.length) inq = { ...taken.reduce((a, b) => better(a, b)), area: 'inq' }; }
  else if (taken.length === 2) { // 평균은 두 과목이 다 있어야 한다(한 과목으로 몰래 계산하지 않는다)
    const mean = (taken[0].grade + taken[1].grade) / 2;
    inq = { area: 'inq', grade: { avgFloor: Math.floor(mean), avgUp: Math.ceil(mean) }[rule.inq] ?? mean, lang: taken.some(subject => subject.lang) };
  }
  let eng = entry('eng', grades.eng);
  if (langFor === 'eng') eng = { ...better(eng, lang), area: 'eng' };

  const ready = areas.flatMap(area => (area === 'eng' ? eng : area !== 'inq' ? entry(area, grades[area]) : split ? subjects : inq)).filter(item => item.grade !== null);
  const must = ready.filter(item => wanted.includes(item.area)).sort(byGrade).slice(0, need);
  const noHist = rule.hist > 0 && !grades.hist, noEng = rule.engMax > 0 && !grades.eng;
  // 아직 안 넣은 과목: 넣으면 결과가 달라질 수 있다
  const given = { ...grades, soc: grades.inq1, sci: grades.inq2 };
  const unset = [...areas.flatMap(area => (area !== 'inq' ? area : rule.inq === 'sci' ? 'sci' : ['soc', 'sci'])), ...(langFor ? ['lang'] : [])].filter(area => !given[area]);
  if (ready.length < rule.count || must.length < need || noHist || noEng) {
    const missing = [];
    if (areas.includes('inq') && rule.inq.startsWith('avg') && taken.length === 1) missing.push('inq');
    if (must.length < need) missing.push('must');
    if (ready.length < rule.count) missing.push('count');
    if (noHist) missing.push('hist');
    if (noEng) missing.push('eng');
    return { status: 'pending', missing, unset, need: rule.count, have: ready.length };
  }

  const picked = [...must, ...ready.filter(item => !must.includes(item)).sort(byGrade)].slice(0, rule.count);
  const sum = roundFloat(picked.reduce((total, item) => total + item.grade, 0));
  const within = picked.filter(item => item.grade <= rule.limit).length;
  const each = rule.mode === 'each';
  const gap = each ? rule.count - within : roundFloat(Math.max(0, sum - rule.limit));
  const histOk = rule.hist > 0 ? grades.hist <= rule.hist : null;
  const engOk = rule.engMax > 0 ? grades.eng <= rule.engMax : null;
  const met = gap === 0 && histOk !== false && engOk !== false;
  return { status: met ? 'met' : 'unmet', picked, sum, within, gap, histOk, engOk, inqValue: inq.grade, langUsed: picked.some(item => item.lang === true), unset };
}
