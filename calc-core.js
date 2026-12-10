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

function gradeFor(score) { return GRADE_CUTS.find(([, min]) => score >= min)[0]; }

function nextGradeGap(score) {
  const index = GRADE_CUTS.findIndex(([, min]) => score >= min);
  if (index === 0) return null;
  const [grade, min] = GRADE_CUTS[index - 1];
  return { grade, gap: roundFloat(min - score) };
}

function weightedSum(items) {
  return roundFloat(items.reduce((sum, { score, weight }) => sum + score * weight, 0) / 100);
}

// 가이드 글의 빠른 계산. 점수·비율이 둘 다 빈 행(null)은 없는 평가로 빼고, 하나만 빈 행은 빈칸으로 센다.
// 범위 밖 값이 있으면 null. 빈칸이 있거나 비율 합계가 100이 아니면 등급 없이 지금까지 반영된 점수만 낸다.
function quickScore(rows) {
  const inRange = value => value === null || (Number.isFinite(value) && value >= 0 && value <= 100);
  const filled = rows.filter(({ score, weight }) => score !== null || weight !== null);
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
  history: { max: 50, cuts: [40, 35, 30, 25, 20, 15, 10, 5] }
};

function absGrade(subject, score) {
  const table = SUNEUNG_ABS[subject];
  if (!table || typeof score !== 'number' || !(score >= 0 && score <= table.max)) return null;
  const index = table.cuts.findIndex(min => score >= min);
  return index === -1 ? 9 : index + 1;
}

// 수능 최저 충족 여부. 켠 영역에서 필수 영역을 먼저 넣고 나머지는 좋은 등급부터 count개를 고른다.
// 탐구 평균은 두 과목이 다 있어야 값이 생긴다(한 과목으로 몰래 계산하지 않는다).
function suneungMinimum(grades, rule) {
  const areas = ['kor', 'math', 'eng', 'inq'].filter(area => rule.areas.includes(area));
  if (!(rule.count >= 1) || rule.count > areas.length) return { status: 'invalid' };
  const inqs = [grades.inq1, grades.inq2].filter(Boolean);
  let inqValue = null;
  if (rule.inq === 'best' && inqs.length) inqValue = Math.min(...inqs);
  else if (rule.inq !== 'best' && inqs.length === 2) {
    inqValue = (inqs[0] + inqs[1]) / 2;
    if (rule.inq === 'avgFloor') inqValue = Math.floor(inqValue);
  }
  const value = area => (area === 'inq' ? inqValue : grades[area]) || null;
  const must = areas.includes(rule.must) ? rule.must : '';
  const ready = areas.filter(area => value(area) !== null);

  const missing = [];
  const pending = ready.length < rule.count || (must && value(must) === null) || (rule.hist > 0 && !grades.hist);
  if (pending) {
    if (areas.includes('inq') && rule.inq !== 'best' && inqs.length === 1) missing.push('inq');
    if (must && value(must) === null) missing.push('must');
    if (ready.length < rule.count) missing.push('count');
    if (rule.hist > 0 && !grades.hist) missing.push('hist');
    return { status: 'pending', missing, need: rule.count, have: ready.length };
  }

  // sort는 안정 정렬이라 같은 등급이면 국어·수학·영어·탐구 순서가 유지된다.
  const rest = ready.filter(area => area !== must).sort((a, b) => value(a) - value(b));
  const picked = (must ? [must, ...rest] : rest).slice(0, rule.count).map(area => ({ area, grade: value(area) }));
  const sum = roundFloat(picked.reduce((total, item) => total + item.grade, 0));
  const within = picked.filter(item => item.grade <= rule.limit).length;
  const each = rule.mode === 'each';
  const gap = each ? rule.count - within : roundFloat(Math.max(0, sum - rule.limit));
  const histOk = rule.hist > 0 ? grades.hist <= rule.hist : null;
  const passed = each ? within === rule.count : sum <= rule.limit;
  return { status: passed && histOk !== false ? 'met' : 'unmet', picked, sum, within, gap, histOk, inqValue };
}

// ── 성적판 ──────────────────────────────────────
// 한 과목의 지금 점수와 전망. quickScore에 남은 비율(remaining), 0점을 받아도 지키는 등급(floor),
// 남은 평가에서 노릴 수 있는 가장 높은 등급과 그때 필요한 평균 점수(best)를 더한다.
// 비율 합계가 100이 아니거나 비율이 빈 행이 있으면 전망은 내지 않는다(틀린 숫자를 보여주지 않는다).
function subjectOutlook(rows) {
  rows = rows.filter(({ score, weight }) => !(score === null && weight === 0));
  const quick = quickScore(rows);
  if (!quick) return null;
  const open = rows.filter(({ score, weight }) => score === null && weight !== null);
  const remaining = roundFloat(open.reduce((sum, { weight }) => sum + weight, 0));
  const floor = quick.score === null ? null : gradeFor(quick.score);
  let best = null;
  if (open.length && open.length === quick.blanks && Math.abs(quick.total - 100) < 1e-9) {
    for (const [grade, min] of GRADE_CUTS) {
      const need = requiredScore(min, quick.score ?? 0, remaining);
      if (need.status === 'impossible') continue;
      best = { grade, need: ceil2(need.score) };
      break;
    }
  }
  return { ...quick, remaining: open.length === quick.blanks ? remaining : 0, floor, best };
}

// 시간표에 나온 이름들에서 성적이 나오는 과목만 고른다. "[보강]" 같은 머리표는 떼고,
// 창체·휴업·시험·행사와 한 번만 나온 이름은 뺀다. 많이 든 과목부터 20개까지.
const NOT_SUBJECT = /자율|자치|동아리|봉사|진로활동|창의적|창체|휴업|방학|고사|지필|정기시험|행사|자습/;
function timetableSubjects(names) {
  const counts = new Map();
  for (const raw of names) {
    const name = String(raw || '').replace(/^\[[^\]]*\]\s*/, '').trim();
    if (name && !NOT_SUBJECT.test(name)) counts.set(name, (counts.get(name) || 0) + 1);
  }
  return [...counts].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 20).map(([name]) => name);
}

// 시간표·학사일정 항목({ ymd: 'YYYYMMDD', name })에서 아직 끝나지 않은 가장 가까운 내신 시험 기간.
// 주말을 사이에 둔 날짜(4일 이내)는 한 기간으로 묶는다. 모의고사와 성적 확인·이의신청 같은 시험 뒤 일정은 뺀다.
const SCHOOL_EXAM = /(중간|기말)\s*(고사|평가)|지필\s*(고사|평가)|정기\s*(시험|고사)|\d\s*(차|회)\s*고사/;
const NOT_EXAM = /모의|성적|이의|확인|결과|마감|발표|안내/;
function ymdDays(ymd) { return Date.UTC(+ymd.slice(0, 4), +ymd.slice(4, 6) - 1, +ymd.slice(6, 8)) / 86400000; }
function nextExam(entries, todayYmd) {
  const days = entries.filter(({ name }) => SCHOOL_EXAM.test(name) && !NOT_EXAM.test(name)).sort((a, b) => a.ymd.localeCompare(b.ymd));
  const spans = [];
  for (const { ymd, name } of days) {
    const last = spans[spans.length - 1];
    if (last && ymdDays(ymd) - ymdDays(last.end) <= 4) last.end = ymd;
    else spans.push({ name, start: ymd, end: ymd });
  }
  const span = spans.find(({ end }) => end >= todayYmd);
  if (!span) return null;
  const dday = Math.max(0, ymdDays(span.start) - ymdDays(todayYmd));
  return { ...span, dday, ongoing: span.start <= todayYmd };
}

// 반영비율 공유 링크. 과목 이름과 비율만 담고 점수는 담지 않는다: n=이름&p=수행 비율들&e=지필 비율들
function encodeSetup({ name, performance, exam }) {
  const list = rows => rows.map(({ weight }) => String(Number(weight) || 0)).join(',');
  return `n=${encodeURIComponent(name)}&p=${list(performance)}&e=${list(exam)}`;
}

function decodeSetup(search) {
  const params = {};
  try {
    for (const pair of String(search).replace(/^\?/, '').split('&')) {
      const at = pair.indexOf('=');
      if (at > 0) params[pair.slice(0, at)] = decodeURIComponent(pair.slice(at + 1).replace(/\+/g, ' '));
    }
  } catch { return null; }
  const name = (params.n || '').trim();
  if (!name || name.length > 30) return null;
  const rows = text => {
    if (!text) return [];
    const weights = text.split(',').map(Number);
    return weights.length <= 10 && weights.every(w => Number.isFinite(w) && w >= 0 && w <= 100) ? weights.map(w => ({ score: '', weight: String(w) })) : null;
  };
  const performance = rows(params.p), exam = rows(params.e);
  if (!performance || !exam || !(performance.length + exam.length)) return null;
  return { name, performance, exam };
}
