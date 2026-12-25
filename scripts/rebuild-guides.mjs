import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

// 절대평가 등급표: 1~8등급 원점수 하한과 만점으로 표를 만든다. 함수 선언이라 아래 guides에서 바로 쓸 수 있다.
function gradeTable(cuts, max) {
  const rows = [...cuts, 0].map((min, i) => `<tr><td>${i + 1}등급</td><td class="num">${min}~${i ? cuts[i - 1] - 1 : max}</td></tr>`).join('');
  return `<div class="table-wrap"><table class="table"><thead><tr><th scope="col">등급</th><th scope="col" class="num">원점수</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

// 글 본문의 간단한 표: 머리줄과 행 배열로 만든다.
const simpleTable = (head, rows) => `<div class="table-wrap"><table class="table"><thead><tr>${head.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;

// 5등급제·9등급제 표는 calc-core.js의 RANK_CUTS(계산기와 같은 경계)로 만든다. 숫자를 손으로 옮겨 적지 않는다.
const core = vm.createContext({});
vm.runInContext(fs.readFileSync(new URL('../calc-core.js', import.meta.url), 'utf8'), core);
const RANK_CUTS = vm.runInContext('RANK_CUTS', core);
const bands = cuts => cuts.map((hi, i) => [i ? cuts[i - 1] : 0, hi]);

function gradeShareTable() {
  const [nine, five] = [bands(RANK_CUTS[9]), bands(RANK_CUTS[5])];
  const cell = band => (band ? `${band[1] - band[0]}% (누적 ${band[1]}%)` : '—');
  const rows = nine.map((band, i) => `<tr><td>${i + 1}등급</td><td class="num">${cell(band)}</td><td class="num">${cell(five[i])}</td></tr>`).join('');
  return `<div class="table-wrap"><table class="table"><thead><tr><th scope="col">등급</th><th scope="col" class="num">9등급제</th><th scope="col" class="num">5등급제</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

function gradeOverlapTable() {
  const five = bands(RANK_CUTS[5]);
  const rows = bands(RANK_CUTS[9]).map(([lo, hi], i) => {
    const hits = five.map(([flo, fhi], j) => ({ j, flo, fhi })).filter(({ flo, fhi }) => lo < fhi && hi > flo);
    const match = hits.length === 1 ? `${hits[0].j + 1}등급`
      : hits.map(({ j, flo, fhi }, k) => `${j + 1}등급(${k ? `${flo}% 초과` : `${fhi}% 이하`})`).join('<br>');
    return `<tr><td>${i + 1}등급</td><td class="num">${lo ? `${lo}% 초과 ` : ''}${hi}% 이하</td><td>${match}</td></tr>`;
  }).join('');
  return `<div class="table-wrap"><table class="table"><thead><tr><th scope="col">9등급제</th><th scope="col" class="num">석차백분율</th><th scope="col">겹치는 5등급제 등급</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

// 수행평가 글의 빠른 계산: 홈 계산기의 줄·입력칸 모양을 그대로 쓰고, 계산은 calc-core.js의 quickScore가 한다.
// 비율은 placeholder만 둔다. 값을 미리 채우면 학교 비율과 다를 때 틀린 결과가 조용히 나온다.
const quickRow = (name, weight, last) => `<div class="row quick-row"><span class="row-name">${name}</span><span class="input-wrap"><input class="input" type="number" min="0" max="100" step="any" inputmode="decimal" enterkeyhint="next" placeholder="점수" aria-label="${name} 점수(100점 만점)"><span class="unit">점</span></span><span class="input-wrap"><input class="input" type="number" min="0" max="100" step="any" inputmode="decimal" enterkeyhint="${last ? 'done' : 'next'}" placeholder="${weight}" aria-label="${name} 반영비율"><span class="unit">%</span></span></div>`;
const QUICK_CALC = `      <section class="card quick-calc result-card" id="quickCalc" data-app="score" data-state="empty" aria-labelledby="quickTitle">
        <h2 id="quickTitle">빠른 계산</h2>
        <div class="rows-head quick-row" aria-hidden="true"><span>평가</span><span>점수(100점 만점)</span><span>반영비율</span></div>
        <div class="rows">
          ${quickRow('수행평가', 40)}
          ${quickRow('중간고사', 30)}
          ${quickRow('기말고사', 30, true)}
        </div>
        <p class="quick-result"><span class="quick-value">—</span><span class="quick-unit">점</span><span class="grade" hidden></span></p>
        <p class="quick-note" aria-live="polite">점수와 반영비율을 넣으면 바로 계산돼요.</p>
        <a class="more-link" href="/">평가가 더 많으면 전체 계산기로</a>
      </section>
      <script src="../../calc-core.js?v=20261226b" defer></script>
      <script>
        addEventListener('DOMContentLoaded', () => {
          const box = document.getElementById('quickCalc');
          const value = box.querySelector('.quick-value'), grade = box.querySelector('.grade'), note = box.querySelector('.quick-note');
          const num = input => (input.value.trim() === '' ? null : Number(input.value));
          box.addEventListener('input', () => {
            const invalid = [...box.querySelectorAll('input')].some(input => input.value !== '' && !input.checkValidity());
            const rows = [...box.querySelectorAll('.row')].map(row => { const [score, weight] = row.querySelectorAll('input'); return { score: num(score), weight: num(weight) }; });
            const result = invalid ? null : quickScore(rows);
            const hasScore = result?.score != null;
            value.textContent = hasScore ? formatNumber(result.score) : '—';
            grade.textContent = result?.grade || '';
            grade.hidden = !result?.grade;
            box.dataset.state = invalid ? 'warn' : !result ? 'empty' : result.grade ? 'done' : result.blanks ? 'partial' : 'warn';
            note.textContent = invalid ? '점수와 비율은 0~100 사이로 넣어 주세요.'
              : !result ? '점수와 반영비율을 넣으면 바로 계산돼요.'
              : result.blanks ? \`\${hasScore ? '지금까지 반영된 점수예요. ' : ''}빈칸 \${result.blanks}개 · 다 채우면 최종 점수와 등급이 나와요.\`
              : result.grade ? '비율 합계 100%'
              : \`비율 합계 \${formatNumber(result.total)}% · 100%가 되게 맞춰 주세요.\`;
            // 등급까지 나온 최종 결과만 하단 바에 보낸다(계산 완료 집계도 이때만).
            window.setMiniResult?.(result?.grade ? formatNumber(result.score) + ' · ' + result.grade : '');
          });
        });
      </script>`;

const guides = [
  {
    slug: 'performance-exam-weight',
    updated: '2026-12-11',
    title: '수행평가·지필고사 반영비율 계산법과 점수 계산기',
    description: '수행평가·지필고사 반영비율로 최종 점수를 구하는 공식과 예시를 설명하고, 점수를 넣으면 바로 계산해 드립니다.',
    widget: QUICK_CALC,
    tagline: '각 점수에 반영 비율을 곱한 뒤 더하면 최종 반영 점수가 나옵니다.',
    intro: '수행평가와 시험 점수를 합칠 때는 단순 평균이 아니라 각각의 반영 비율을 적용해야 합니다. 수행 80점과 지필 90점이라고 해서 무조건 85점이 되는 것은 아닙니다.',
    sections: [
      ['반영점수 공식', '<strong>최종 점수 = (평가1 점수 × 평가1 비율) + (평가2 점수 × 평가2 비율) + …</strong>입니다. 40%는 계산할 때 0.4로 바꿉니다.'],
      ['예시 1: 수행 40%, 지필 60%', '수행평가 80점, 지필고사 90점이면 80×0.4 + 90×0.6 = 32 + 54로 <strong>86점</strong>입니다. 비율이 큰 지필고사가 최종 점수에 더 큰 영향을 줍니다.'],
      ['예시 2: 세 항목을 합칠 때', '발표 95점 30%, 보고서 80점 30%, 지필 90점 40%라면 28.5 + 24 + 36으로 <strong>88.5점</strong>입니다.'],
      ['비율 합계부터 확인하세요', '모든 평가가 입력됐다면 반영 비율 합계는 보통 100%가 됩니다. 합계가 90%라면 평가 하나를 빠뜨렸는지, 110%라면 비율을 중복 입력했는지 확인하세요. 수행평가가 20점 만점이라면 먼저 100점 만점 점수인지 학교의 환산 방식을 확인해야 합니다.'],
      ['반올림은 마지막에', '중간 항목마다 반올림하면 최종값이 달라질 수 있습니다. 계산 과정에서는 소수값을 유지하고, 학교가 정한 자릿수에서 마지막 결과만 반올림하는 편이 안전합니다.']
    ],
    cta: '/', ctaText: '수행·지필 점수 바로 계산하기',
    related: [['/blog/target-exam-score/','남은 시험에서 필요한 점수'], ['/target-score/','목표점수 계산기'], ['/rank/','내신 석차등급 계산기'], ['/blog/grade-calculation/','원점수와 반영비율로 내신 미리 계산하기']],
    faqs: [['반영 비율이 모두 같으면 어떻게 되나요?','모든 항목 비율이 같을 때만 단순 평균과 같은 결과가 나옵니다.'], ['시험이 100점 만점이 아니면요?','학교가 안내한 환산 점수 또는 만점 대비 점수로 바꾼 뒤 반영해야 합니다.']]
  },
  {
    slug: 'raw-score-and-grade',
    title: '원점수와 A~E·내신등급의 차이',
    description: '시험 원점수, 성취도 A~E, 석차에 따른 내신등급이 서로 어떻게 다른지 사례와 함께 구분해 설명합니다.',
    tagline: '같은 90점이어도 원점수·성취도·석차등급은 서로 다른 정보입니다.',
    intro: '원점수는 내가 맞힌 정도이고, A~E는 정해진 성취 기준에 따른 구간이며, 내신등급은 같은 과목 수강자 안에서의 상대적인 위치를 나타낼 수 있습니다. 성적표의 열 이름을 먼저 확인해야 혼동하지 않습니다.',
    sections: [
      ['원점수는 실제 받은 점수', '100점 만점 시험에서 87점을 받았다면 원점수는 87점입니다. 수행평가와 지필고사를 반영비율로 합친 값도 원점수 산출에 쓰일 수 있습니다.'],
      ['A~E는 성취 수준', 'A, B, C, D, E는 학교가 적용하는 성취도 기준에 따라 결정됩니다. 예를 들어 90점 이상이 A인 기준에서는 92점과 98점이 모두 A지만 원점수는 서로 다릅니다. 정확한 구간은 과목의 평가계획을 확인하세요.'],
      ['내신등급은 석차 위치와 연결', '내신 석차등급은 수강자 수와 석차백분율을 사용합니다. 90점을 받아도 시험이 쉬워 상위 20%라면, 같은 90점으로 상위 4%인 과목과 등급이 다를 수 있습니다.'],
      ['예시: 92점인데 등급이 다른 이유', '학생 A는 100명 중 3등, 학생 B는 다른 과목에서 100명 중 18등이라고 해보겠습니다. 둘 다 원점수 92점이어도 상대적 위치가 다르므로 석차등급 결과는 같지 않을 수 있습니다.'],
      ['무엇을 계산기에 넣어야 하나요?', '수행·지필 계산기에는 각 평가 점수와 비율을, 내신등급 계산기에는 석차·동점자·수강자 수를 넣습니다. A~E 목표라면 해당 과목이 안내한 성취도 점수 구간을 기준으로 목표점수를 정하세요.']
    ],
    cta: '/rank/', ctaText: '내 석차로 등급 확인하기',
    related: [['/','수행·지필 반영점수 계산기'], ['/blog/five-grade-system/','내신 5등급제 구간'], ['/blog/grade-calculation/','원점수와 반영비율로 내신 미리 계산하기'], ['/blog/absence-recognized-score/','시험 결시 인정점 계산']],
    faqs: [['A를 받으면 무조건 1등급인가요?','아닙니다. 성취도와 석차등급은 산출 기준이 다르므로 같은 의미가 아닙니다.'], ['원점수만으로 내신등급을 알 수 있나요?','수강자 분포와 석차 정보가 없다면 원점수만으로 정확한 석차등급을 정할 수 없습니다.']]
  },
  {
    slug: 'five-grade-system',
    updated: '2026-12-11',
    title: '내신 5등급제 구간과 경계 계산법',
    description: '내신 5등급제의 누적 비율 10·34·66·90·100% 구간과 경계값을 석차백분율 예시로 설명합니다.',
    tagline: '5등급제는 석차백분율의 누적 경계 10·34·66·90·100%를 확인합니다.',
    intro: '5등급제 계산은 점수 자체보다 수강자 중 나의 위치를 백분율로 바꾸는 과정이 핵심입니다. 적용 대상과 실제 산출 기준은 학교의 성적 처리 안내를 먼저 확인하세요.',
    sections: [
      ['5등급 누적 구간', '<strong>1등급 10% 이하, 2등급 34% 이하, 3등급 66% 이하, 4등급 90% 이하, 5등급 100% 이하</strong>로 구분합니다. 앞 구간의 끝을 넘으면 다음 등급으로 이동합니다.'],
      ['예시 1: 정확히 10% 경계', '수강자 100명 중 중간석차가 10등이면 10÷100×100 = 10%이므로 1등급 구간입니다. 중간석차가 11등이면 11%로 2등급 구간입니다.'],
      ['예시 2: 34% 경계', '수강자 200명에서 중간석차 68등은 34%로 2등급 구간입니다. 69등은 34.5%이므로 3등급 구간으로 넘어갑니다.'],
      ['동점자는 중간석차 사용', '10등인 학생이 3명 동점이라면 10, 11, 12등 자리를 함께 차지합니다. 중간석차는 10 + (3−1)÷2 = 11등이며 이 값으로 백분율을 구합니다.'],
      ['단위수 평균과 개인 과목 등급은 다릅니다', '여러 과목 평균을 낼 때는 과목별 등급에 단위수를 곱해 합산한 뒤 총 단위수로 나눕니다. 한 과목의 석차등급 경계 계산과는 별도 과정입니다.']
    ],
    cta: '/rank/', ctaText: '5등급제로 계산하기',
    related: [['/blog/five-vs-nine-grade/','5등급제·9등급제 비교와 대응표'], ['/blog/nine-grade-system/','내신 9등급제 경계'], ['/blog/tied-rank/','동점자 중간석차 계산']],
    sources: [['https://www.korea.kr/briefing/policyBriefingView.do?newsId=156607888', '교육부, 2028 대학입시제도 개편안 발표(2023-12-27)'], [null, '교육부, 2028 대학입시제도 개편 시안(2023-10-10)']],
    faqs: [['10.0%는 1등급인가요?','이 계산 기준에서는 누적 10% 이하이므로 1등급 구간입니다.'], ['모든 학생에게 5등급제가 적용되나요?','적용 교육과정과 과목에 따라 다를 수 있으므로 학교의 공식 안내를 확인해야 합니다.']]
  },
  {
    slug: 'nine-grade-system',
    updated: '2026-12-11',
    title: '내신 9등급제 석차백분율 경계표',
    description: '내신 9등급제 누적 경계 4·11·23·40·60·77·89·96·100%와 경계 바로 앞뒤 사례를 정리합니다.',
    tagline: '9등급제는 4%부터 100%까지 아홉 개 누적 구간으로 나눕니다.',
    intro: '9등급제에서는 석차를 수강자 수로 나눈 석차백분율이 어느 누적 구간에 들어가는지 확인합니다. 동점자가 있다면 실제 석차 대신 중간석차를 사용합니다.',
    sections: [
      ['9등급 누적 경계표', '<strong>1등급 4%, 2등급 11%, 3등급 23%, 4등급 40%, 5등급 60%, 6등급 77%, 7등급 89%, 8등급 96%, 9등급 100%</strong>가 각 구간의 누적 상한입니다.'],
      ['예시 1: 1등급 마지막 자리', '수강자 200명에서 중간석차 8등은 8÷200×100 = 4%로 1등급 구간입니다. 9등은 4.5%여서 2등급 구간입니다.'],
      ['예시 2: 5등급과 6등급 경계', '수강자 100명에서 중간석차 60등은 60%로 5등급 구간입니다. 61등은 61%로 6등급 구간에 해당합니다.'],
      ['수강자 수가 적을 때', '수강자 20명은 한 명이 5%에 해당하므로 4% 경계를 정수 석차로 딱 맞추기 어렵습니다. 실제 학교 성적 처리는 적용 규정과 동점자 처리에 따라 달라질 수 있습니다.'],
      ['등급 평균은 단위수를 반영', '국어 2등급 4단위와 영어 4등급 2단위를 단순 평균하면 3이지만, 단위수 가중평균은 (2×4 + 4×2)÷6 = 2.67입니다.']
    ],
    cta: '/rank/', ctaText: '9등급제로 계산하기',
    related: [['/blog/five-vs-nine-grade/','5등급제·9등급제 비교와 대응표'], ['/blog/five-grade-system/','내신 5등급제 구간'], ['/blog/rank-percentile/','석차백분율 구하는 법']],
    sources: [[null, '시·도교육청 고등학교 학업성적관리 시행지침(석차등급 산출 기준)']],
    faqs: [['상위 4%는 모두 1등급인가요?','이 계산 기준에서는 중간석차 백분율이 4% 이하인 구간을 1등급으로 봅니다.'], ['등급 경계에서 반올림하나요?','등급별 누적 인원을 반올림합니다. 수강자가 130명이면 4%는 5.2명이므로 5등까지 1등급입니다. 동점자가 두 등급에 걸칠 때만 중간석차 백분율을 구간표와 비교하며, 이 백분율은 먼저 반올림하지 않습니다.']]
  },
  {
    slug: 'five-vs-nine-grade',
    date: '2026-12-11',
    title: '내신 5등급제·9등급제 비교와 백분율 대응표',
    description: '내신 5등급제와 9등급제의 등급별 비율을 비교하고, 공식 환산표 대신 석차백분율로 두 제도의 등급이 어디서 겹치는지 대응표로 보여 줍니다.',
    tagline: '두 등급을 바꿔 주는 공식 환산표는 없지만, 같은 석차백분율이 각 제도에서 몇 등급인지는 비교할 수 있습니다.',
    intro: '2025년에 고등학교에 입학한 학생부터 내신 석차등급이 9등급에서 5등급으로 바뀌었습니다. 형제나 선배의 9등급 성적과 내 5등급 성적을 견주고 싶을 때가 많은데, 한쪽을 다른 쪽으로 바꾸는 공식 환산표는 없습니다. 대신 두 등급의 바탕인 석차백분율로 보면 어느 구간이 서로 겹치는지 확인할 수 있습니다.',
    sections: [
      ['두 제도의 등급별 비율', `<p>9등급제는 상위 4%까지가 1등급이고, 5등급제는 상위 10%까지가 1등급입니다. 등급 수가 줄어든 만큼 한 등급에 들어가는 학생 비율이 커졌습니다.</p>${gradeShareTable()}`],
      ['석차백분율로 본 대응표', `<p>9등급제의 각 등급 구간이 5등급제의 어느 등급과 겹치는지 정리했습니다. 한 구간이 두 등급에 걸치면 갈리는 경계 백분율을 함께 적었습니다.</p>${gradeOverlapTable()}`],
      ['예시 1: 석차백분율 8%', '수강자 100명 중 중간석차가 8등이면 석차백분율은 8%입니다. 9등급제로는 4% 초과 11% 이하라 2등급이고, 5등급제로는 10% 이하라 1등급입니다.'],
      ['예시 2: 석차백분율 35%', '수강자 200명 중 중간석차가 70등이면 35%입니다. 9등급제로는 23% 초과 40% 이하인 4등급, 5등급제로는 34% 초과 66% 이하인 3등급입니다. 34% 경계 바로 뒤라 한두 명 차이로 5등급제 등급이 갈립니다.'],
      ['어느 제도가 누구에게 적용되나요?', '2025년 고등학교 입학생부터 5등급 상대평가 등급과 성취도(A~E)를 함께 적습니다. 그 전에 입학한 학생은 9등급제로 졸업합니다. 사회·과학 융합선택 과목처럼 석차등급 없이 성취도만 적는 과목도 있습니다.'],
      ['대학은 두 등급을 어떻게 보나요?', '5등급 성적을 어떻게 반영할지, 원점수·성취도·이수 과목을 얼마나 함께 볼지는 대학이 정합니다. 이 글의 대응표는 위치를 비교하는 참고용이니, 지원할 대학의 모집요강을 꼭 확인하세요.']
    ],
    cta: '/rank/', ctaText: '내 석차로 등급 계산하기',
    related: [['/blog/five-grade-system/','내신 5등급제 구간과 경계'], ['/blog/nine-grade-system/','내신 9등급제 경계표'], ['/blog/rank-percentile/','석차백분율 구하는 법']],
    faqs: [['9등급제 2등급은 5등급제 몇 등급인가요?','석차백분율이 10% 이하면 5등급제 1등급, 10% 초과 11% 이하면 2등급 구간과 겹칩니다. 같은 2등급이라도 백분율에 따라 다릅니다.'], ['5등급제 1등급은 9등급제로 몇 등급인가요?','5등급제 1등급(10% 이하)은 9등급제 1등급(4% 이하)이나 2등급(4% 초과 11% 이하)과 겹칩니다. 석차백분율을 알아야 정확히 말할 수 있습니다.'], ['대학은 5등급을 9등급으로 바꿔서 보나요?','정해진 환산 방식은 없습니다. 대학마다 모집요강에서 내신 반영 방법을 따로 정하니 지원할 대학의 요강을 확인하세요.']],
    sources: [['https://www.korea.kr/briefing/policyBriefingView.do?newsId=156607888', '교육부, 2028 대학입시제도 개편안 발표(2023-12-27)'], [null, '교육부, 2028 대학입시제도 개편 시안(2023-10-10)']]
  },
  {
    slug: 'rank-percentile',
    updated: '2026-12-11',
    title: '석차백분율 계산법과 등급 찾는 순서',
    description: '석차와 수강자 수로 석차백분율을 구하는 공식, 동점자 중간석차 적용법, 백분율로 9등급·5등급을 찾는 계산 사례를 설명합니다.',
    tagline: '중간석차를 수강자 수로 나누고 100을 곱하면 석차백분율입니다.',
    intro: '석차백분율은 상위 몇 퍼센트에 있는지를 나타냅니다. 숫자가 작을수록 앞선 위치입니다. 90백분위 같은 시험 백분위와 표현이 비슷해도 의미가 다를 수 있으니 성적표 항목을 구분하세요.',
    sections: [
      ['기본 공식', '<strong>석차백분율 = 중간석차 ÷ 수강자 수 × 100</strong>입니다. 동점자가 한 명뿐이면 중간석차와 석차가 같습니다.'],
      ['예시 1: 동점자가 없을 때', '120명 중 12등이라면 12÷120×100 = <strong>10%</strong>입니다. 즉 수강자 중 상위 10% 지점입니다.'],
      ['예시 2: 동점자 4명일 때', '150명 중 20등이고 같은 석차가 4명이면 중간석차는 20 + (4−1)÷2 = 21.5등입니다. 21.5÷150×100 = 약 <strong>14.33%</strong>입니다.'],
      ['순위를 잘못 넣지 마세요', '1등부터 시작하는 석차를 입력해야 합니다. 등수와 동점자 수를 더해 차지하는 마지막 자리가 수강자 수를 넘으면 입력이 불가능한 조합입니다.'],
      ['백분율 다음에 등급 구간 확인', '백분율을 구한 뒤 자신에게 적용되는 5등급 또는 9등급 누적 경계와 비교합니다. 예시 1의 10%는 9등급제에서 4% 초과 11% 이하 구간이라 <strong>2등급</strong>, 5등급제에서는 10% 이하 구간이라 <strong>1등급</strong>입니다. 백분율이 경계값과 같으면 그 등급에 들어갑니다. 등급별 인원은 수강자 수에 누적 비율을 곱해 반올림하므로, 96명 중 10등은 10.42%여도 5등급제 1등급(9.6명을 반올림한 10명)입니다. 교육과정이나 과목별 적용 기준을 모르면 학교 안내가 우선입니다.']
    ],
    cta: '/rank/', ctaText: '석차백분율 계산하기',
    related: [['/blog/tied-rank/','동석차 중간석차 공식'], ['/blog/nine-grade-system/','9등급제 경계표']],
    faqs: [['석차백분율이 0%가 될 수 있나요?','석차는 1등부터 시작하므로 정상 입력에서는 0%가 되지 않습니다.'], ['백분율 10%는 상위 90%라는 뜻인가요?','이 페이지의 석차백분율 10%는 앞에서 10% 지점, 즉 상위 10%를 뜻합니다.']]
  },
  {
    slug: 'tied-rank',
    updated: '2026-12-11',
    title: '동석차·동점자 중간석차 계산법',
    description: '같은 점수의 동점자가 있을 때 중간석차를 구하는 공식, 동석차가 등급 경계에 걸리는 사례, 수강자 범위를 넘는 잘못된 입력 사례를 설명합니다.',
    tagline: '동점자가 차지한 순위 범위의 가운데 값을 중간석차로 사용합니다.',
    intro: '동점자가 여러 명이면 모두에게 시작 석차만 적용하지 않고, 그 학생들이 차지한 순위의 가운데를 사용합니다. 이를 중간석차라고 합니다.',
    sections: [
      ['중간석차 공식', '<strong>중간석차 = 석차 + (동점자 수 − 1) ÷ 2</strong>입니다. 동점자 수에는 본인도 포함합니다.'],
      ['예시 1: 10등이 3명', '10등부터 세 명이 10·11·12등 자리를 차지합니다. 중간은 11등이며 공식으로도 10 + (3−1)÷2 = <strong>11등</strong>입니다.'],
      ['예시 2: 공동 1등이 2명', '두 학생이 1·2등 자리를 함께 차지하므로 중간석차는 1 + (2−1)÷2 = <strong>1.5등</strong>입니다. 소수 석차가 나오는 것은 오류가 아닙니다.'],
      ['입력 가능한 범위 확인', '<strong>석차 + 동점자 수 − 1 ≤ 수강자 수</strong>여야 합니다. 30명 중 29등 동점자가 3명이라는 입력은 31등 자리까지 필요하므로 성립하지 않습니다.'],
      ['중간석차를 백분율로 바꾸기', '100명 중 20등 동점자 4명의 중간석차는 21.5등이고, 석차백분율은 21.5%입니다. 이 값으로 적용 등급 구간을 찾습니다. 동점자 모두에게 시작 석차 20등을 그대로 적용하면 백분율이 실제보다 앞서게 되므로 주의하세요.'],
      ['동석차가 등급 경계에 걸릴 때', '100명 중 3등 동점자가 4명이면 네 학생이 3~6등 자리를 차지하고, 중간석차는 3 + (4−1)÷2 = 4.5등, 석차백분율은 4.5%입니다. 9등급제 1등급 경계인 4%를 넘으므로 네 명 모두 <strong>2등급</strong>입니다. 시작 석차 3등으로 계산하면 3%로 1등급처럼 보이지만, 성적 처리에서는 중간석차를 씁니다.']
    ],
    cta: '/rank/', ctaText: '동점자 포함 등급 계산하기',
    related: [['/blog/rank-percentile/','석차백분율 계산 순서'], ['/blog/five-grade-system/','5등급제 경계']],
    faqs: [['동점자 수에 나를 포함하나요?','네. 같은 석차를 받은 전체 인원 수를 입력하며 본인도 포함합니다.'], ['동점자가 없으면 무엇을 입력하나요?','동점자 수 1명을 입력하면 중간석차가 원래 석차와 같아집니다.']]
  },
  {
    slug: 'gpa-average',
    title: '대학 GPA 학점 평균 계산법',
    description: '과목별 평점과 학점 수로 GPA 가중평균을 구하는 공식, F 포함과 P/F 과목 제외 사례를 설명합니다.',
    tagline: '평점에 학점 수를 곱해 합친 뒤 평점 대상 총 학점으로 나눕니다.',
    intro: 'GPA는 과목 평점을 단순히 더해 과목 수로 나누지 않습니다. 3학점 과목은 1학점 과목보다 평균에 세 배의 비중을 가집니다.',
    sections: [
      ['학점 가중평균 공식', '<strong>GPA = Σ(과목 평점 × 학점 수) ÷ Σ(평점 계산 대상 학점 수)</strong>입니다. 대학의 평점표가 4.5인지 4.3인지 먼저 선택하세요.'],
      ['예시 1: 두 과목 평균', '3학점 과목 A+가 4.5점, 2학점 과목 B0가 3.0점이라면 (4.5×3 + 3.0×2)÷5 = 19.5÷5로 <strong>3.90</strong>입니다.'],
      ['예시 2: F가 포함될 때', '3학점 F 0점과 2학점 A0 4.0점이면 (0×3 + 4.0×2)÷5 = <strong>1.60</strong>입니다. F 과목의 학점 수는 분모에도 포함됩니다.'],
      ['P/F 과목 처리', '일반적으로 P는 학점 취득에는 포함돼도 GPA의 평점 합계와 분모에서 제외됩니다. P 과목만 입력했다면 평점 대상 학점이 0이므로 GPA를 계산할 수 없습니다. 대학 규정이 우선입니다.'],
      ['재수강과 성적표 기준', '재수강 전 성적을 지우는지, 두 성적을 모두 반영하는지, 최고 성적 제한이 있는지는 대학마다 다릅니다. 계산기에는 공식 성적표에 GPA 대상으로 표시되는 성적을 넣으세요.']
    ],
    cta: '/gpa/', ctaText: '내 과목으로 GPA 계산하기',
    related: [['/blog/gpa-scale-conversion/','4.5·4.3·4.0 만점 환산'], ['/gpa-converter/','GPA 비례 환산기'], ['/blog/retake-gpa/','재수강 학점 계산']],
    faqs: [['F도 총 신청학점에 넣나요?','일반적인 GPA 가중평균에서는 F의 학점 수도 평점 대상 분모에 포함하지만 대학 규정을 확인하세요.'], ['P만 있으면 GPA가 0인가요?','평점 대상 과목이 없으므로 0점이 아니라 계산할 수 없는 상태입니다.']]
  },
  {
    slug: 'gpa-scale-conversion',
    title: 'GPA 4.5·4.3·4.0 만점 환산법',
    description: 'GPA를 4.5·4.3·4.0 만점 사이에서 단순 비례로 바꾸는 공식과 예시, 공식 환산표와의 차이를 안내합니다.',
    tagline: '단순 비례 환산은 현재 GPA의 만점 대비 비율을 새 만점에 적용합니다.',
    intro: '서로 다른 만점의 GPA를 빠르게 비교하려면 비례 환산을 쓸 수 있습니다. 다만 대학·기관의 공식 환산표는 등급별 기준이나 별도 공식을 사용할 수 있어 결과가 다를 수 있습니다.',
    sections: [
      ['단순 비례 환산 공식', '<strong>환산 GPA = 현재 GPA ÷ 현재 만점 × 바꿀 만점</strong>입니다. 현재 점수가 0보다 작거나 현재 만점을 넘으면 계산하지 않습니다.'],
      ['예시 1: 4.5에서 4.3으로', '3.8÷4.5×4.3 = 3.631…이므로 소수 둘째 자리로 표시하면 약 <strong>3.63/4.3</strong>입니다.'],
      ['예시 2: 4.0에서 4.5로', '3.2÷4.0×4.5 = <strong>3.60/4.5</strong>입니다. 같은 만점 대비 80%를 4.5 만점에 적용한 값입니다.'],
      ['같은 만점이면 값이 그대로', '4.3 만점의 3.7을 다시 4.3 만점으로 바꾸면 3.7입니다. 현재 만점이 0이거나 음수라면 나눗셈이 불가능합니다.'],
      ['공식 제출에는 기관 표를 사용', '단순 비례 환산은 참고용입니다. 지원 대학, 장학기관, 기업이 자체 환산표를 제공한다면 그 표가 우선입니다. 백분위 성적과도 같은 개념이 아닙니다.']
    ],
    cta: '/gpa-converter/', ctaText: 'GPA 만점 환산하기',
    related: [['/blog/gpa-average/','학점 가중평균 계산'], ['/gpa/','GPA 계산기'], ['/blog/gpa-to-100/','학점 100점 환산']],
    faqs: [['비례 환산값을 공식 지원서에 써도 되나요?','제출처가 요구한 공식 환산 방식이 있다면 반드시 그 방식을 사용하세요.'], ['4.5 만점 점수가 4.3으로 바꾸면 손해인가요?','만점과 점수가 함께 바뀌므로 숫자 크기만 비교하면 안 됩니다. 비율은 동일하게 유지됩니다.']]
  },
  {
    slug: 'suneung-minimum',
    date: '2026-11-05',
    updated: '2026-12-11',
    title: '수능 최저학력기준 계산법: 등급 합·탐구 평균·한국사 최저',
    description: '수시 수능 최저학력기준을 계산하는 순서를 3개 합 6 예시로 설명합니다. 탐구 2과목 평균과 버림, 각각 조건, 필수 영역, 한국사 최저 확인법, 가채점으로 미리 보는 방법까지 정리합니다.',
    tagline: '좋은 등급부터 정해진 개수만큼 골라 더한 값이 기준 안에 들면 최저를 채운 것입니다.',
    intro: '수시 모집요강에 적힌 ‘국·수·영·탐 중 3개 합 6’ 같은 문구가 수능 최저학력기준입니다. 논술이나 면접을 잘 봐도 이 기준을 못 채우면 합격하기 어려워서, 수능 직후 가채점으로 먼저 확인하고 남은 대학별 고사 응시 여부를 정하는 학생이 많습니다.',
    sections: [
      ['기본 공식', '<strong>반영 영역에서 좋은 등급부터 N개를 골라 더한 합 ≤ 기준</strong>이면 충족입니다. 등급은 숫자가 작을수록 좋으므로 합도 작을수록 유리합니다. 영어처럼 절대평가인 영역도 등급 숫자를 그대로 더합니다.'],
      ['예시: 3개 합 6', '국어 2, 수학 4, 영어 2, 탐구 1등급이고 기준이 ‘국·수·영·탐 중 3개 합 6’이면 좋은 세 영역인 탐구 1, 국어 2, 영어 2를 골라 합 <strong>5</strong>가 됩니다. 6 이내이므로 충족입니다. 고르지 않은 수학 4등급은 결과에 영향을 주지 않습니다.'],
      ['탐구는 1과목? 2과목 평균?', '탐구 반영 방식은 대학마다 다릅니다. <strong>상위 1과목</strong>이면 두 과목 중 좋은 등급을 씁니다. <strong>2과목 평균</strong>이면 두 등급의 평균을 한 영역 값으로 쓰는데, 2등급과 3등급의 평균은 2.5입니다. <strong>소수점 버림</strong> 규정이 있으면 2로 계산합니다. 같은 성적이어도 국어 2, 영어 2와 더한 합이 평균이면 6.5로 미충족, 버림이면 6으로 충족이 되어 결과가 갈립니다.'],
      ['‘각각’ 조건과 필수 영역', '‘2개 영역 각각 2등급 이내’는 합이 아니라 고른 영역 하나하나가 기준 안에 들어야 합니다. 국어 1, 수학 3, 영어 2라면 2등급 이내가 국어와 영어 2개이므로 충족입니다. ‘수학 포함 2개 합 4’처럼 필수 영역이 있으면 그 영역을 먼저 넣고 나머지를 좋은 순서로 고릅니다. 국어 1, 수학 3이면 수학 3 + 국어 1 = 4로 충족입니다.'],
      ['한국사 최저는 따로 확인합니다', '‘한국사 4등급 이내’ 같은 한국사 최저는 등급 합에 더하지 않고 따로 확인합니다. 위 예시처럼 탐구 1, 국어 2, 영어 2로 합 5를 만들어 ‘3개 합 6’을 채워도 한국사가 5등급이면 최저 미충족입니다. 몇 등급까지 인정하는지는 대학·전형마다 다르고 한국사 조건이 없는 전형도 있습니다. 한국사는 필수 영역이라 응시하지 않으면 수능 성적 자체가 무효가 됩니다.'],
      ['가채점으로 미리 확인하기', '올해부터 수험표 뒷면에 가채점표가 인쇄되어 시험 시간 중에 답을 옮겨 적을 수 있습니다. 종료령이 울린 뒤에 적으면 부정행위이니 주의하세요. 시험이 끝나면 정답으로 채점한 뒤 영어·한국사는 원점수 구간으로 등급을 정하고, 국어·수학·탐구는 입시기관의 예상 등급컷으로 어림합니다. 예상 컷은 실제와 다를 수 있으므로 경계에 걸리면 넉넉하게 판단하고, 최종 확인은 12월 11일 성적통지표로 합니다. 학력평가·모의평가 등급을 넣어 지금 성적으로 최저를 채우는지 미리 점검할 수도 있습니다.']
    ],
    cta: '/suneung/', ctaText: '내 등급으로 최저 확인하기',
    related: [['/blog/suneung-absolute-grade/','수능 영어·한국사 절대평가 등급표'], ['/rank/','내신 석차등급 계산기']],
    faqs: [['최저 기준은 어디에서 확인하나요?','지원 대학의 수시 모집요강에 전형별로 적혀 있습니다. 같은 대학도 전형·학과마다 다를 수 있으니 요강 문구를 그대로 확인하세요.'], ['수능 최저를 못 채우면 어떻게 되나요?','최저학력기준이 있는 전형은 다른 평가가 좋아도 불합격 처리되는 것이 일반적입니다. 세부 처리는 모집요강을 따릅니다.'], ['한국사 최저는 보통 몇 등급인가요?','대학·전형마다 다릅니다. ‘한국사 4등급 이내’처럼 기준 등급 하나를 두는 경우가 많지만, 몇 등급인지는 전형마다 다르고 한국사 조건이 없는 전형도 있습니다. 지원할 전형의 모집요강 문구를 그대로 확인하세요.']]
  },
  {
    slug: 'suneung-absolute-grade',
    date: '2026-11-05',
    updated: '2026-12-11',
    sources: [[null, '한국교육과정평가원, 대학수학능력시험 시행 기본계획(영어·한국사 절대평가 등급 구분 점수)']],
    title: '수능 영어·한국사 절대평가 등급표',
    description: '수능 영어는 원점수 10점 간격, 한국사는 5점 간격으로 등급이 정해집니다. 등급별 원점수 구간표와 제2외국어·한문 기준, 표준점수가 없는 이유, 대학 반영 방식을 정리합니다.',
    tagline: '영어·한국사는 다른 수험생 성적과 상관없이 원점수 구간만으로 등급이 정해집니다.',
    intro: '국어·수학·탐구는 전체 응시자 안에서의 위치로 등급을 매기는 상대평가지만, 영어, 한국사, 제2외국어·한문은 정해진 점수를 넘으면 그 등급을 받는 절대평가입니다. 그래서 가채점만 해도 등급을 바로 알 수 있습니다.',
    sections: [
      ['영어 등급표(100점 만점)', `<p>10점 간격입니다. 90점 이상이면 1등급, 80점 이상이면 2등급이고 20점 미만은 9등급입니다.</p>${gradeTable([90, 80, 70, 60, 50, 40, 30, 20], 100)}`],
      ['한국사 등급표(50점 만점)', `<p>5점 간격입니다. 40점 이상이면 1등급이고 5점 미만은 9등급입니다.</p>${gradeTable([40, 35, 30, 25, 20, 15, 10, 5], 50)}`],
      ['제2외국어·한문은 50점 만점 5점 간격', '제2외국어·한문도 절대평가입니다. 45점 이상이 1등급이고 5점씩 내려가 10점 미만은 9등급입니다. 일부 대학은 제2외국어·한문을 탐구 한 과목 대신 인정하기도 하니 모집요강을 확인하세요.'],
      ['표준점수·백분위가 없는 이유', '표준점수와 백분위는 응시자 집단 안에서의 상대적인 위치를 나타내는 값입니다. 절대평가 영역은 정해진 점수 구간으로만 평가하므로 성적통지표에 등급만 적힙니다. 원점수도 적히지 않아서, 성적표를 받은 뒤에는 등급으로만 확인할 수 있습니다.'],
      ['대학은 등급을 어떻게 반영하나요?', '수시 최저학력기준에서는 영어 등급 숫자를 그대로 합에 넣습니다. 한국사는 보통 ‘4등급 이내’처럼 따로 조건을 둡니다. 정시에서는 대학마다 영어 등급별 환산 점수표를 쓰거나 점수를 더하고 빼는 가감점 방식을 씁니다. 같은 2등급이라도 대학에 따라 점수 차이가 다르니 지원 대학의 정시 요강을 확인하세요.']
    ],
    cta: '/suneung/', ctaText: '원점수로 등급 확인하기',
    related: [['/blog/suneung-minimum/','수능 최저학력기준 계산법'], ['/blog/raw-score-and-grade/','원점수와 A~E·내신등급의 차이']],
    faqs: [['영어 89점이면 몇 등급인가요?','80점 이상 90점 미만이므로 2등급입니다. 1점 차이로 등급이 갈리는 구간이니 가채점할 때 문항 배점을 꼼꼼히 확인하세요.'], ['절대평가 영역의 1등급 비율은 정해져 있나요?','정해져 있지 않습니다. 정해진 점수를 넘은 학생 모두가 그 등급을 받으므로 시험 난이도에 따라 비율이 해마다 달라집니다.']]
  },
  {
    slug: 'absence-recognized-score',
    date: '2026-12-11',
    title: '시험 결시 인정점 계산법: 질병 80%·공결 100% 비율과 산식',
    description: '중간·기말고사를 결시했을 때 받는 인정점을 사유별 비율(공적 사유 100%, 질병 80%, 무단 결시는 최하점 미만)과 기준고사·평균 비율 산식, 숫자 예시로 설명합니다. 비율과 산식은 학교 학업성적관리규정이 우선입니다.',
    tagline: '결시 전후에 본 시험 점수에 사유별 비율을 곱해 빈 시험 점수를 채웁니다.',
    intro: '중간고사나 기말고사를 아파서 못 봤다면 그 시험은 0점이 아니라 ‘인정점’으로 채워집니다. 인정점은 결시 이전·이후의 성적이나 다른 성적을 일정 비율로 환산한 점수이고, 비율과 산식은 시·도교육청 지침을 바탕으로 각 학교의 학업성적관리규정이 정합니다.',
    sections: [
      ['사유별 인정 비율', '<p>결시 사유가 무엇인지에 따라 인정 비율이 달라집니다. 아래는 경기도교육청 2026학년도 지침과 이를 따른 학교 규정의 예입니다.</p>\n      ' + simpleTable(['결시 사유', '인정 비율'], [
        ['천재지변, 법정 감염병, 병역 등 공적 의무, 학교·국가 대표 대회, 경조사, 학교폭력 피해 보호조치', '100%'],
        ['질병(진단서·진료확인서 첨부, 학교장 승인), 가족 봉양 등 부득이한 사정', '80%'],
        ['미인정(무단) 결시', '최하점 미만(학교 규정)']
      ]) + '\n      <p>무단 결시는 보통 0점이 아니라 그 과목 최하점보다 낮은 점수를 받습니다. 최하점보다 1점 낮게 주는 학교가 있고, 생리통·교외체험학습처럼 학교마다 다르게 정하는 사유도 있습니다.</p>'],
      ['인정점 공식 1: 응시한 시험 점수 × 비율', '<strong>인정점 = 본인이 응시한 시험 점수 × 인정 비율</strong>입니다. 질병으로 중간고사를 못 보고 기말고사에서 85점을 받았다면 85 × 0.8 = <strong>68점</strong>이 중간고사 점수가 됩니다.'],
      ['인정점 공식 2: 시험 평균으로 난이도 보정', '<strong>인정점 = 본인 응시 점수 × (결시한 시험 평균 ÷ 응시한 시험 평균) × 인정 비율</strong>입니다. 두 시험의 난이도 차이를 평균으로 맞춥니다. 기말 85점, 중간고사 평균 63점, 기말고사 평균 70점이면 질병 결시는 85 × 63 ÷ 70 × 0.8 = <strong>61.2점</strong>, 경조사(100%)는 85 × 63 ÷ 70 = <strong>76.5점</strong>입니다.'],
      ['두 시험을 모두 못 봤다면', '그 학기 정기시험을 모두 결시하면 기준이 될 본인 점수가 없습니다. 이때는 과목 평균점수, 과목 최하점, 학교가 정한 자체 인정점 가운데 학교 규정이 고른 방식을 씁니다. 수행평가 점수를 정기시험 평균 비율로 바꿔 쓰는 학교도 있고, 이때 100점을 넘으면 100점으로 합니다.'],
      ['수행평가 결시는 다릅니다', '수행평가는 먼저 다른 날 다시 볼 기회를 주고, 그럴 수 없을 때만 인정점을 씁니다. 처리 기준은 교과협의회를 거쳐 그 과목 평가계획에 적혀 있습니다. 참여만 해도 받는 기본점수(예: 영역 만점의 40% 미만)를 줄지도 학교 규정이 정합니다.'],
      ['인정점으로 최종 점수 계산하기', '인정점을 결시한 시험 칸에 넣고 평소처럼 반영비율을 곱하면 됩니다. 수행평가 90점(40%), 중간고사 인정점 68점(30%), 기말고사 85점(30%)이면 36 + 20.4 + 25.5 = <strong>81.9점</strong>입니다.']
    ],
    cta: '/', ctaText: '인정점 넣고 최종 점수 계산하기',
    related: [['/blog/performance-exam-weight/', '수행평가·지필 반영비율 계산'], ['/target-score/', '목표점수 계산기']],
    faqs: [
      ['시험을 결시하면 0점인가요?', '인정 사유가 있으면 인정점을 받고, 무단 결시도 보통 그 과목 최하점보다 낮은 점수로 처리합니다. 부정행위는 0점으로 처리하는 학교도 있습니다.'],
      ['인정 비율 80%는 전국 공통인가요?', '전국 공통으로 정한 비율은 없고 시·도교육청 지침과 학교 학업성적관리규정이 정합니다. 학교 홈페이지의 규정이나 담임 선생님께 확인하세요.'],
      ['진단서가 꼭 있어야 하나요?', '질병 결시는 진단서나 진료확인서를 내고 학교장 승인을 받아야 인정되는 것이 일반적입니다. 제출 기한도 규정에 있으니 빨리 내세요.']
    ],
    sources: [
      ['https://www.goe.go.kr/resource/goe/na/bbs_2675/2026/02/410e7664-15c3-434c-82a0-b6a4ee78eec1.pdf', '경기도교육청, 2026학년도 고등학교 학업성적관리 시행지침'],
      ['https://www.goe.go.kr/resource/goe/na/bbs_2675/2026/02/f74e1051-ac96-4bd4-979d-6d9d79e5a564.pdf', '경기도교육청, 2026학년도 중학교 학업성적관리 시행지침']
    ]
  },
  {
    slug: 'gpa-to-100',
    date: '2026-12-11',
    title: '학점 100점 환산법: 4.5·4.3 학점을 백분율로 바꾸기',
    description: '대학 학점(GPA)을 100점 만점으로 바꾸는 방법을 정리합니다. 단순 비례 환산과 서울대(평점×10+57)·이화여대·부산대 환산표의 차이, 백분율과 백분위의 차이, 지원서에 쓸 때 주의할 점을 예시로 설명합니다.',
    tagline: '단순 비례로는 3.0/4.5가 66.7점이지만, 대학 환산표로는 84~87점입니다.',
    intro: '대학원·편입·취업 지원서에 ‘100점 만점 환산 성적’을 적으라고 하면 학점을 만점으로 나눠 100을 곱하기 쉽습니다. 하지만 많은 대학은 성적증명서에 자체 환산표를 쓰고, 그 값은 단순 비례보다 훨씬 높습니다. 제출처가 정한 방식부터 확인하세요.',
    sections: [
      ['단순 비례 환산 공식', '<strong>100점 환산 점수 = 평점평균 ÷ 만점 × 100</strong>입니다. 3.8/4.5는 84.4점, 3.0/4.5는 66.7점입니다. 제출처가 ‘만점 대비 비율’을 요구하면서 따로 환산표를 주지 않았을 때 쓰는 방식입니다.'],
      ['대학 환산표는 결과가 다릅니다', '<p>대학마다 100점 환산 방식이 다르고, 대부분 단순 비례보다 높게 나옵니다.</p>\n      ' + simpleTable(['방식', '만점', '3.0일 때', '4.0일 때'], [
        ['서울대: 평점 × 10 + 57(2023년 7월부터)', '4.3', '87', '97'],
        ['이화여대: 환산표(4.3 → 100)', '4.3', '87.4', '97.7'],
        ['부산대: 0.1점 구간 환산표', '4.5', '84', '94'],
        ['단순 비례: ÷ 4.5 × 100', '4.5', '66.7', '88.9']
      ]) + '\n      <p>같은 3.0이라도 학교 환산표와 단순 비례는 20점 가까이 차이 납니다. 고려대·연세대처럼 공식 환산식을 따로 공개하지 않은 대학도 있습니다.</p>'],
      ['예시: 3.8/4.5를 100점으로', '단순 비례로는 3.8 ÷ 4.5 × 100 = <strong>84.4점</strong>이고, 부산대 환산표로는 <strong>93점</strong>입니다. 지원서에 적을 값은 제출처가 ‘성적증명서의 환산 점수’를 원하는지, ‘직접 비례 환산한 값’을 원하는지에 따라 달라집니다.'],
      ['백분율과 백분위는 다릅니다', '학점을 100점으로 바꾼 값은 <strong>백분율</strong>(100점 만점 점수)입니다. <strong>백분위</strong>는 나보다 낮은 점수를 받은 사람이 몇 %인지 나타내는 순위라서 학점만으로는 구할 수 없습니다. 대학 공지 제목에 ‘백분위 환산’이라고 적혀 있어도 내용은 100점 환산식인 경우가 있으니 식을 확인하세요.'],
      ['어디에 쓰이나요', '대학원 모집요강은 학교 환산표로 학부 성적을 반영하기도 하고, 편입은 대학마다 전적 대학 성적을 다른 만점으로 바꿉니다. 공공기관 채용에서도 ‘성적증명서의 환산 기준을 적용’하라고 안내하는 경우가 있습니다. 성적증명서에 100점 환산 점수가 적혀 있으면 그 값을 쓰는 것이 가장 안전합니다.']
    ],
    cta: '/gpa-converter/', ctaText: '내 학점의 만점 대비 비율 보기',
    related: [['/blog/gpa-scale-conversion/', 'GPA 4.5·4.3·4.0 만점 환산'], ['/gpa/', '학점 계산기'], ['/blog/retake-gpa/', '재수강 학점 계산']],
    faqs: [
      ['4.5 만점 3.5는 100점으로 몇 점인가요?', '단순 비례로는 3.5 ÷ 4.5 × 100 = 77.8점입니다. 다니는 대학의 환산표가 있으면 더 높게 나올 수 있으니 성적증명서를 확인하세요.'],
      ['환산표는 어디서 보나요?', '학사 규정의 별표, 학사 안내 페이지, 성적증명서에서 찾을 수 있습니다. 대학마다 다르고 바뀌기도 하니 지원 시점의 표를 쓰세요.'],
      ['4.3 만점을 4.5 만점으로 바꾸려면요?', '만점끼리 바꾸는 방법은 GPA 만점 환산 가이드와 GPA 환산기에서 확인하세요.']
    ],
    sources: [
      ['https://cse.snu.ac.kr/en/community/notice/21938', '서울대학교, 평점평균 100점 환산식 변경 안내'],
      ['https://www.ewha.ac.kr/_res/ewha/etc/grade-100.pdf', '이화여자대학교, 평점평균 100점 환산표'],
      ['https://go.pusan.ac.kr/down/mojib/RF(0)_251001164510.pdf', '부산대학교 경영대학원 모집요강(학사운영규정 별표1 환산표)'],
      ['https://www.newsis.com/view/NISX20241113_0002957348', '뉴시스, 표준점수·백분위 뜻(2024-11-13)']
    ]
  },
  {
    slug: 'retake-gpa',
    date: '2026-12-11',
    title: '재수강 학점 계산법: 성적 상한 A0와 평점 변화',
    description: '재수강하면 평점평균이 얼마나 바뀌는지 숫자 예시로 계산합니다. 재수강 대상(C+ 이하), 최고 성적 A0 제한, 이전 성적 삭제와 함께 반영의 차이, 서울대·연세대·고려대·아주대 규정 비교까지 정리합니다.',
    tagline: '이전 성적이 지워지면 분모는 그대로, 함께 남으면 분모까지 늘어납니다.',
    intro: 'F나 C 학점을 받은 과목을 다시 들으면 평점평균이 얼마나 오를까요? 답은 대학 규정 두 가지에 달려 있습니다. 재수강 성적에 최고 등급 제한이 있는지, 그리고 이전 성적을 지우는지 함께 남기는지입니다.',
    sections: [
      ['재수강 뒤 평점평균 공식', '<strong>평점평균 = Σ(학점 × 평점) ÷ 평점 계산 대상 학점</strong>입니다. 이전 성적이 지워지면 그 과목의 옛 평점 자리에 새 평점이 들어가고, 함께 반영되면 같은 과목 학점이 분모에 두 번 들어갑니다. F도 분모에 들어갑니다.'],
      ['예시: 18학점 중 3학점 F를 재수강', '<p>4.5 만점, F 3학점을 뺀 나머지 15학점의 (학점 × 평점) 합이 54일 때입니다.</p>\n      ' + simpleTable(['경우', '계산', '평점평균'], [
        ['재수강 전', '54 ÷ 18', '3.00'],
        ['B+(3.5)로 바꾸고 이전 F 삭제', '(54 + 10.5) ÷ 18', '3.58'],
        ['B+, 이전 F도 함께 반영', '(54 + 0 + 10.5) ÷ 21', '3.07'],
        ['A+ 수준이지만 상한 A0(4.0) 적용', '(54 + 12) ÷ 18', '3.67']
      ])],
      ['대학별 재수강 규정', '<p>재수강 대상은 C+ 이하, 최고 성적은 A0인 대학이 많습니다. 입학 연도에 따라 규정이 다를 수 있습니다.</p>\n      ' + simpleTable(['대학', '재수강 대상', '최고 성적', '이전 성적'], [
        ['서울대', 'C+ 이하 또는 U', 'A0', '무효'],
        ['연세대(2013년 이후 입학)', '등급 조건 없음, 졸업까지 6회', 'A0', '횟수를 쓰면 지움'],
        ['고려대', 'C+ 이하', '1차 A, 2차 B+', '성적표에 함께 남고 높은 쪽만 반영'],
        ['아주대', 'C+ 이하', 'A0(2007년 이후 입학)', '삭제하고 R 표시']
      ]) + '\n      <p>연세대는 F·NP·U 과목을 횟수를 쓰지 않고 다시 들을 수 있지만, 이때는 이전 성적이 지워지지 않습니다. 위 예시의 ‘함께 반영’이 이 경우입니다.</p>'],
      ['재수강이 유리한 경우', '이전 성적이 지워지는 대학에서는 낮은 성적일수록, 학점이 클수록 평균이 많이 오릅니다. 예시처럼 F 3학점을 B+로 바꾸면 0.58 오릅니다. 반대로 함께 반영되면 0.07만 오르고, 같은 3학점 새 과목에서 A+를 받으면 (54 + 0 + 13.5) ÷ 21 = 3.21로 더 오릅니다. 상한이 A0이면 A+ 성적도 4.0으로 계산됩니다.'],
      ['계산기로 확인하기', '학점 계산기에 재수강 뒤 성적표에 남는 과목만 넣으면 바뀐 평점평균을 바로 볼 수 있습니다. 이전 성적이 지워지는 대학은 그 과목을 새 성적 한 줄로, 함께 남는 대학은 두 줄로 넣으세요.']
    ],
    cta: '/gpa/', ctaText: '재수강 뒤 평점 계산하기',
    related: [['/blog/gpa-average/', '학점 가중평균 계산'], ['/blog/gpa-to-100/', '학점 100점 환산']],
    faqs: [
      ['재수강하면 이전 F는 사라지나요?', '대학마다 다릅니다. 서울대·아주대처럼 이전 성적을 무효로 하거나 지우는 곳도 있고, 고려대처럼 두 성적을 성적표에 남기고 높은 쪽만 반영하는 곳도 있습니다.'],
      ['재수강하면 A+를 받을 수 있나요?', '많은 대학이 재수강 성적 상한을 A0로 둡니다. 고려대는 1차 재수강 A, 2차 B+처럼 횟수에 따라 상한이 내려갑니다.'],
      ['몇 번까지 재수강할 수 있나요?', '연세대(2013년 이후 입학)는 졸업까지 6회처럼 횟수를 제한하기도 합니다. 소속 대학의 학사 안내를 확인하세요.']
    ],
    sources: [
      ['https://www.yonsei.ac.kr/sc/279/subview.do', '연세대학교 학사 안내: 재수강'],
      ['https://registrar.korea.edu/eduinfo_en/info/grade_retake.do', '고려대학교 학적·수업 안내: 재수강'],
      ['https://www.ajou.ac.kr/kr/bachelor/class-grade.do', '아주대학교 학사 안내: 성적'],
      ['https://www.snu.ac.kr/academics/resources/course_taking', '서울대학교 학사 안내: 수강']
    ]
  }
];

// 모든 페이지가 같은 셸을 쓴다(styles.css의 .appbar/.site-footer).
const SHELL = `  <a class="skip-link" href="#main">본문 바로가기</a>
  <header class="appbar">
    <div class="appbar-inner glass" data-mini="false">
      <a class="logo" href="/"><img class="logo-icon" src="/favicon.png?v=6" alt="" width="28" height="28"><span class="logo-text">성적계산기</span></a>
      <button type="button" class="tool-menu-btn" aria-expanded="false" aria-controls="toolMenu" aria-label="도구 메뉴"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8"/></svg></button>
      <nav class="tools glass" id="toolMenu" aria-label="도구">
        <a class="tool" href="/"><span class="app-icon" data-app="score" aria-hidden="true"></span><span class="tool-name">수행·지필</span></a>
        <a class="tool" href="/target-score/"><span class="app-icon" data-app="target" aria-hidden="true"></span><span class="tool-name">목표점수</span></a>
        <a class="tool" href="/rank/"><span class="app-icon" data-app="rank" aria-hidden="true"></span><span class="tool-name">내신등급</span></a>
        <a class="tool" href="/suneung/"><span class="app-icon" data-app="suneung" aria-hidden="true"></span><span class="tool-name">수능</span></a>
        <a class="tool" href="/gpa/"><span class="app-icon" data-app="gpa" aria-hidden="true"></span><span class="tool-name">학점</span></a>
        <a class="tool" href="/gpa-converter/"><span class="app-icon" data-app="convert" aria-hidden="true"></span><span class="tool-name">GPA 환산</span></a>
        <span class="tools-sep" aria-hidden="true"></span>
        <a class="tool" href="/todayfood/"><span class="app-icon" data-app="food" aria-hidden="true"></span><span class="tool-name">급식</span></a>
        <a class="tool" href="/todayclass/"><span class="app-icon" data-app="class" aria-hidden="true"></span><span class="tool-name">시간표</span></a>
      </nav>
      <button type="button" class="bar-main" data-label="성적계산기"><span class="bar-text"><span class="bar-label">성적계산기</span><span class="bar-value"></span></span><span class="bar-badge" hidden></span></button>
      <button type="button" class="theme-toggle" aria-pressed="false" aria-label="다크 모드">
        <svg class="icon icon-moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7z"/></svg>
        <svg class="icon icon-sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6"/></svg>
      </button>
    </div>
  </header>`;

const FOOTER = `  <footer class="site-footer">
    <p>계산 결과는 참고용이며 학교·대학의 공식 성적 처리 규정을 우선 확인하세요.</p>
    <nav class="footer-links" aria-label="도구 전체"><a href="/">수행평가 점수 계산기</a><a href="/target-score/">목표점수 계산기</a><a href="/rank/">내신 석차등급 계산기</a><a href="/suneung/">수능 최저 계산기</a><a href="/gpa/">학점 계산기</a><a href="/gpa-converter/">GPA 환산기</a><a href="/todayfood/">오늘의 급식</a><a href="/todayclass/">오늘의 시간표</a></nav>
    <nav class="footer-links" aria-label="사이트 정보"><a href="/about/">소개</a><a href="/blog/">계산 가이드</a><a href="/faq/">자주 묻는 질문</a><a href="/guide/">사용법</a><a href="/privacy/">개인정보처리방침</a><a href="/partner/">광고·제휴</a><a href="/service-intro.pdf" download="성적계산기_서비스소개서.pdf">서비스 소개서(PDF)</a><a href="/service-intro-summary.pdf" download="성적계산기_한눈에보는소개.pdf">한눈에 보는 소개(PDF)</a></nav>
    <p class="copyright">© 2026 성적 계산기</p>
  </footer>`;

function render(g) {
  const url = `https://gradecal.kr/blog/${g.slug}/`;
  const date = g.date || '2026-08-09';
  const updated = g.updated || date;
  // 표처럼 이미 블록인 본문은 <p>로 감싸지 않는다.
  const block = body => (body.startsWith('<p>') ? body : `<p>${body}</p>`);
  const sections = g.sections.map(([heading, body]) => heading.includes('공식')
    ? `      <section class="formula-box">\n        <h2>${heading}</h2>\n        ${block(body)}\n      </section>`
    : `      <h2>${heading}</h2>\n      ${block(body)}`).join('\n\n');
  const related = g.related.map(([href, label]) => `        <li><a href="${href}">${label}</a></li>`).join('\n');
  const sources = (g.sources || []).map(([href, label]) => `        <li>${href ? `<a href="${href}" rel="noopener">${label}</a>` : label}</li>`).join('\n');
  const faqs = g.faqs.map(([q, a]) => `      <details class="faq"><summary>${q}</summary><p>${a}</p></details>`).join('\n');
  const schema = JSON.stringify({
    '@context': 'https://schema.org', '@type': 'BlogPosting', headline: g.title,
    description: g.description, url, image: 'https://gradecal.kr/og.png',
    mainEntityOfPage: {'@type': 'WebPage', '@id': url},
    datePublished: date, dateModified: updated,
    author: {'@type': 'Organization', name: '성적 계산기'},
    publisher: {'@type': 'Organization', name: '성적 계산기'}
  });
  const crumbs = JSON.stringify({
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: [['홈', 'https://gradecal.kr/'], ['계산 가이드', 'https://gradecal.kr/blog/'], [g.title, url]]
      .map(([name, item], i) => ({'@type': 'ListItem', position: i + 1, name, item}))
  });
  return `<!doctype html>
<html lang="ko">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, interactive-widget=resizes-content">
  <title>${g.title} | 성적 계산기</title>
  <meta name="description" content="${g.description}">
  <meta name="robots" content="index, follow">
  <link rel="canonical" href="${url}">
  <link rel="alternate" type="application/rss+xml" title="성적 계산기 가이드 RSS" href="https://gradecal.kr/rss.xml">
  <meta property="og:type" content="article">
  <meta property="og:title" content="${g.title}">
  <meta property="og:description" content="${g.description}">
  <meta property="og:url" content="${url}">
  <meta property="og:site_name" content="성적계산기">
  <meta property="og:image" content="https://gradecal.kr/og.png?v=7">
  <meta property="og:locale" content="ko_KR">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${g.title}">
  <meta name="twitter:description" content="${g.description}">
  <meta name="twitter:image" content="https://gradecal.kr/og.png?v=7">
  <meta name="theme-color" content="#F5F5F7" media="(prefers-color-scheme: light)">
  <meta name="theme-color" content="#000000" media="(prefers-color-scheme: dark)">
  <link rel="icon" href="../../icon-192.png?v=6">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css" media="print" onload="this.media='all'">
  <link rel="stylesheet" href="../../styles.css?v=20261226b">
  <script src="../../site-nav.js?v=20261226b"></script>
  <script src="../../assistant.js?v=20261226b" defer></script>
  <script type="application/ld+json">${schema}</script>
  <script type="application/ld+json">${crumbs}</script>
</head>
<body>
${SHELL}

  <main id="main" class="page page-narrow article">
    <article class="prose">
      <a class="back-link" href="/blog/">← 계산 가이드</a>
      <h1>${g.title}</h1>
      <p class="lede">${g.tagline}</p>
      <p class="updated">${updated === date ? `게시·수정 ${date}` : `게시 ${date} · 수정 ${updated}`}</p>
${g.widget ? g.widget + '\n' : ''}      <p class="article-lead">${g.intro}</p>

${sections}

      <p class="cta"><a class="btn" href="${g.cta}" data-cta><span class="ab-a">${g.ctaText}</span><span class="ab-b">지금 바로 계산해 보기</span></a></p>

      <h2>이어서 확인하기</h2>
      <ul class="link-list">
${related}
      </ul>

      <h2>자주 묻는 질문</h2>
${faqs}
${sources ? `
      <h2>참고 자료</h2>
      <ul class="sources">
${sources}
      </ul>
` : ''}    </article>
  </main>

${FOOTER}
  <script src="https://waffleweb.co/sdk.js" data-install="off" async></script>
</body>
</html>
`;
}

for (const guide of guides) {
  const dir = path.join(process.cwd(), 'blog', guide.slug);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), render(guide));
}

console.log(`${guides.length}개 가이드 재작성 완료`);
