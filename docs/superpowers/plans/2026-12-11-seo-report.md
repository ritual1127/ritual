# SEO 리포트 적용 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.
> 이번 실행: **Native(superpowers:executing-plans)**. 거의 모든 작업이 같은 페이지 묶음(공통 머리·바닥)을 건드려 작업끼리 겹치므로 한 사람이 순서대로 한다.
> 서로 겹치지 않는 Task 11(GSC 리포트 스크립트)만 하위 에이전트에 병렬로 맡길 수 있다(커밋은 메인이).

**Goal:** 리포트 중 데이터로 맞는 권고를 naver1.cloud에 적용하고(페이지 개선·새 글·소개·구조화 데이터·CLS), 꺼진 상태의 GA4·네이버 애널리틱스·A/B 도구와 GSC 월간 리포트 스크립트, 운영 문서를 만든다.

**Architecture:** 정적 HTML(GitHub Pages). 손으로 쓴 페이지는 일회성 Node 변환 스크립트(커밋 안 함, scratchpad)로 공통 부분을 한꺼번에 고치고, 가이드 글은 `scripts/rebuild-guides.mjs` 생성기를 고쳐 다시 만든다. 계산 로직은 `calc-core.js`의 순수 함수 + `scripts/test-calc.mjs`, 페이지 규칙은 `scripts/seo-audit.mjs`가 지킨다.

**Tech Stack:** HTML/CSS/바닐라 JS, Node 24 내장 모듈만(fs, path, vm, zlib, assert). 새 의존성 없음.

**Spec:** `docs/superpowers/specs/2026-12-11-seo-report-design.md`

## Global Constraints
- 디자인: 기존 토큰만(파란색 하나, 경계선 카드, 상자형 입력, 22/28px 차분한 제목), 새 색·그림자·배너 없음, 다크 모드 동작.
- 휴대폰 390px에서 좌우 스크롤 없음. 새 버튼·입력 터치 영역 40px 이상.
- 문구: 짧고 쉬운 말. 공식 환산·확정 결과처럼 보이는 표현 금지.
- 공용 CSS/JS 참조는 모두 `?v=20261211`(styles.css, site-nav.js, season.js, assistant.js, calc-core.js, neis-common.js). `assistant.js`의 `V`도 `'20261211'`. `og.png?v=7`, `icon-*.png?v=6`, 루트 `<link rel="icon" href="/favicon.png">`는 그대로.
- title 8~65자, description 35~170자(감사 스크립트 기준). 페이지마다 고유.
- `feat/seo-report`에서는 `GA4_ID = ''`, `NAVER_WA = ''`이고 개인정보처리방침은 바꾸지 않는다.
- 손대지 않음: 홈 `<title>`, `app-sw.js`, `feedback-api/`, D1.
- 커밋 메시지는 한국어 한 줄 요약 + `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus
1. 빠른 계산기에 빈 칸·100 초과 점수·음수 비율·합계가 100이 아닌 비율을 넣으면 등급을 보이지 않고 안내만 한다 → Task 1 테스트.
2. `/suneung/`에서 `season.js`를 옮긴 뒤에도 D-day 줄(`#dday`)만 갱신되고 일반 시즌 줄이 하나 더 생기지 않는다 → Task 2 검증 + Task 14 브라우저 확인.
3. ID가 비었거나 GPC·DNT·로컬이면 googletagmanager·wcs.naver.net 요청 0건, 쿠키 0개 → Task 9 브라우저 확인.
4. 도구 페이지 8개마다 정적 `.tool-seg`가 있고 `aria-current="page"` 링크가 정확히 하나이며 자기 경로다 → Task 2 감사 검사.
5. 새 표(학점표·변환표·등급 대응표)와 두 줄 바닥 링크가 390px·다크 모드에서 넘치지 않고 읽힌다 → Task 14 `scrollWidth` 검사 + 스크린샷.

---

### Task 1: 빠른 계산 순수 함수 `quickScore`

**Files:**
- Modify: `calc-core.js` (weightedSum 아래)
- Test: `scripts/test-calc.mjs` (수행·지필 블록 끝, 그리고 맨 위 `c = vm.runInContext('({ ... })')` 목록에 `quickScore` 추가)

**Interfaces:**
- Produces: `quickScore(rows: Array<{score: number|null, weight: number|null}>) -> null | {score: number, total: number, grade: 'A'|'B'|'C'|'D'|'E'|null}`
  - 유효한 행: score·weight 모두 유한수, `0 <= score <= 100`, `0 < weight <= 100`. 나머지 행은 무시.
  - 유효한 행이 없으면 `null`. `score = weightedSum(유효 행)`, `total = roundFloat(Σweight)`, `grade = Math.abs(total - 100) < 1e-9 ? gradeFor(score) : null`.

- [ ] **Step 1: 실패하는 테스트**
```js
assert.deepEqual(plain(c.quickScore([{ score: 90, weight: 40 }, { score: 80, weight: 30 }, { score: 70, weight: 30 }])), { score: 81, total: 100, grade: 'B' });
assert.deepEqual(plain(c.quickScore([{ score: 90, weight: 40 }, { score: 80, weight: 30 }, { score: null, weight: 30 }])), { score: 60, total: 70, grade: null });
assert.deepEqual(plain(c.quickScore([{ score: 90, weight: 40 }, { score: 80, weight: 40 }, { score: 70, weight: 30 }])), { score: 89, total: 110, grade: null });
assert.equal(c.quickScore([{ score: 120, weight: 40 }]), null);
assert.equal(c.quickScore([{ score: 90, weight: -5 }]), null);
assert.equal(c.quickScore([{ score: 90, weight: 0 }]), null);
assert.equal(c.quickScore([{ score: null, weight: 40 }, { score: null, weight: 60 }]), null);
assert.equal(c.quickScore([]), null);
```
- [ ] **Step 2:** `node scripts/test-calc.mjs` → FAIL(`quickScore is not defined`).
- [ ] **Step 3:** `calc-core.js`에 `quickScore` 구현(위 규칙).
- [ ] **Step 4:** `node scripts/test-calc.mjs` → PASS.
- [ ] **Step 5:** 커밋 `빠른 계산 함수: 유효한 행만 반영, 비율 합계 100일 때만 등급`.

### Task 2: 공통 셸 — CLS 수정, 바닥 도구 링크, og:site_name, 버전

**Files:**
- Modify: 모든 `index.html`(루트, 도구 8개, `blog/index.html`, 손으로 쓴 글 2개 `blog/grade-calculation/`, `blog/target-exam-score/`, `faq/`, `guide/`, `privacy/`, `admin/`은 `?v=`만), `scripts/rebuild-guides.mjs`(SHELL·FOOTER·head 템플릿), `site-nav.js`(setupToolLinks 삭제), `styles.css`(`.footer-tools`), `assistant.js`(`V`)
- Modify: `scripts/seo-audit.mjs`(검사 3개 추가)
- Tool(커밋 안 함): `scratchpad/tools/shell-edit.mjs`

**Interfaces:**
- Produces: 정적 `.tool-seg` 마크업(아래), 두 줄 바닥(아래), `<meta property="og:site_name" content="성적계산기">`(og:locale 바로 뒤).
  ```html
  <nav class="tool-seg" aria-label="같은 종류 도구" style="--n:6"><a href="/">수행·지필</a><a href="/target-score/">목표점수</a><a href="/rank/">내신등급</a><a href="/suneung/">수능</a><a href="/gpa/">학점</a><a href="/gpa-converter/">GPA 환산</a></nav>
  <nav class="tool-seg" aria-label="같은 종류 도구" style="--n:2"><a href="/todayfood/">급식</a><a href="/todayclass/">시간표</a></nav>
  ```
  (자기 페이지 링크에 `aria-current="page"`. 이름은 지금 메뉴의 `.tool-name`과 같다.)
  ```html
  <nav class="footer-links footer-tools" aria-label="도구 전체"><a href="/">수행평가 점수 계산기</a><a href="/target-score/">목표점수 계산기</a><a href="/rank/">내신 석차등급 계산기</a><a href="/suneung/">수능 최저 계산기</a><a href="/gpa/">학점 계산기</a><a href="/gpa-converter/">GPA 환산기</a><a href="/todayfood/">오늘의 급식</a><a href="/todayclass/">오늘의 시간표</a></nav>
  <nav class="footer-links" aria-label="사이트 정보">…기존 링크 그대로(소개 링크는 Task 8에서 페이지와 함께 추가)…</nav>
  ```

- [ ] **Step 1: 감사 검사 추가(실패 확인용)** `scripts/seo-audit.mjs`
  - `body`에 `data-app`이 있는 페이지: `.tool-seg`가 없거나 그 안의 `aria-current="page"` 링크가 1개가 아니거나 그 href가 route와 다르면 오류 `tool-seg 정적 마크업`.
  - `<head>` 안에 `season.js`가 있으면 오류 `season.js는 본문 제목 뒤에(CLS)`.
  - `og:site_name` 없으면 권고.
- [ ] **Step 2:** `npm run test:seo` → 도구 8개 tool-seg 오류, head season.js 오류(24개 내외), og:site_name 권고가 나오는 것 확인.
- [ ] **Step 3: 변환 스크립트로 손 페이지 고치기** — 페이지마다:
  - `?v=` 치환: 정규식 `/(\.(?:css|js))\?v=\d{8}[a-z]?/g` → `$1?v=20261211`.
  - head의 `<script src="…season.js?v=…" defer></script>` 줄 삭제.
  - `data-app` 페이지: `.page-head` 요소의 닫는 태그 바로 뒤에 해당 묶음 `.tool-seg` 삽입. 그 뒤(단 `/suneung/`은 `#dday` 요소 뒤)에 `<script src="/season.js?v=20261211"></script>`.
  - `blog/index.html`: `.page-head` 닫는 태그 바로 뒤에 같은 `season.js` 동기 태그(이 페이지도 시즌 줄이 뜬다).
  - `og:locale` 줄 뒤에 og:site_name 줄. 바닥의 `aria-label="사이트 정보"` nav 줄을 위 두 줄로 교체.
- [ ] **Step 4:** 생성기 SHELL/head/FOOTER를 같은 결과로 바꾸고(`season.js` 줄 삭제, og:site_name, `?v=20261211`, 두 줄 바닥) `node scripts/rebuild-guides.mjs`.
- [ ] **Step 5:** `site-nav.js`에서 `setupToolLinks` 함수와 `init()`의 호출 삭제. `assistant.js`의 `V = '20261211'`.
- [ ] **Step 6:** `styles.css`: `.footer-tools { margin-bottom: 2px; }` 정도만(기존 `.footer-links` 모양 그대로, 두 줄 사이 간격만).
- [ ] **Step 7:** `npm run test:seo` → 오류 0. `npm test` PASS. `grep -L 'og:site_name'`로 빠진 페이지 0. 헤드리스로 `/suneung/`의 `.season` 1개, `/target-score/`의 `.season`이 `.tool-seg` 바로 뒤.
- [ ] **Step 8:** 커밋 `CLS 0.122 수정(글자 탭 정적·시즌 줄 동기), 바닥 도구 링크, og:site_name, ?v=20261211`.

### Task 3: 생성기 기능 — 수정일, BreadcrumbList, 참고 자료, CTA 변형, 위젯 자리

**Files:**
- Modify: `scripts/rebuild-guides.mjs` (`render`), `styles.css` (`.ab-b`, `.sources`)

**Interfaces:**
- Produces(가이드 항목 필드): `updated?: 'YYYY-MM-DD'`, `sources?: Array<[href|null, label]>`, `widget?: string`(HTML, `.updated` 줄 바로 뒤에 그대로 삽입), `ctaTextB` 없음(모든 글 B 문구는 `지금 바로 계산해 보기`).
- Produces(마크업): CTA `<a class="btn" href="…" data-cta><span class="ab-a">{ctaText}</span><span class="ab-b">지금 바로 계산해 보기</span></a>`, CSS `.ab-b{display:none} [data-ab-cta="b"] .ab-a{display:none} [data-ab-cta="b"] .ab-b{display:inline}`.
- 날짜 줄: `updated`가 있고 date와 다르면 `게시 {date} · 수정 {updated}`, 아니면 지금처럼 `게시·수정 {date}`. JSON-LD `dateModified = updated || date`.
- BreadcrumbList: 두 번째 `<script type="application/ld+json">`, 항목 `홈 https://naver1.cloud/` → `계산 가이드 https://naver1.cloud/blog/` → `{title} {url}`.
- 참고 자료: FAQ 뒤 `<h2>참고 자료</h2><ul class="sources">…</ul>`, href가 null이면 글자만.

- [ ] **Step 1:** `render` 수정, CSS 추가.
- [ ] **Step 2:** `node scripts/rebuild-guides.mjs` 후 `git diff --stat`이 10개 글만 바뀌고, 글마다 BreadcrumbList·`data-cta`가 들어갔는지 `grep -c`로 확인. `npm run test:seo`의 JSON-LD 파싱 오류 0.
- [ ] **Step 3:** 손으로 쓴 글 2개에도 같은 BreadcrumbList 블록과 CTA 변형 마크업을 넣는다(각 글의 기존 CTA 문구가 A).
- [ ] **Step 4:** 커밋 `가이드 생성기: 수정일·이동 경로·참고 자료·CTA 실험 마크업`.

### Task 4: 수행평가 글 — 제목 역할 나누기 + 빠른 계산기

**Files:**
- Modify: `scripts/rebuild-guides.mjs` (`performance-exam-weight` 항목), `styles.css` (`.quick-calc`)
- Regenerate: `blog/performance-exam-weight/index.html`

**Interfaces:**
- Consumes: Task 1 `quickScore`, `formatNumber`; Task 3 `widget`, `updated`; `window.setMiniResult(text)`(site-nav.js).
- 값: `title: '수행평가·지필고사 반영비율 계산법과 점수 계산기'`, `description: '수행평가·지필고사 반영비율로 최종 점수를 구하는 공식과 예시를 설명하고, 점수를 넣으면 바로 계산해 드립니다.'`, `updated: '2026-12-11'`, related에 `['/rank/','내신 석차등급 계산기']` 추가.
- 위젯: `<section class="card quick-calc" aria-labelledby="quickTitle">`, 제목 `빠른 계산`, `.rows-head`(평가·받은 점수·반영비율) + 홈과 같은 `.row` 3개(수행평가/중간고사/기말고사, 모든 칸 빈 값, 비율 칸 placeholder `40`·`30`·`30` — 값을 미리 채우면 학교 비율과 다를 때 틀린 결과가 조용히 나온다), 결과 줄 `<p class="quick-result" aria-live="polite">`(값·점·등급 알약), 안내 줄, `<a class="more-link" href="/">평가가 더 많으면 전체 계산기로</a>`. 각 input에 `aria-label`(예: `수행평가 받은 점수`).
- 스크립트: `<script src="../../calc-core.js?v=20261211"></script>` + 인라인. 입력마다 `quickScore` → 결과 없음 `—`/`점수와 비율을 넣으면 바로 계산돼요.`, 합계≠100 `비율 합계 {total}% · 100%가 되게 맞춰 주세요`(등급 숨김), 합계=100 `비율 합계 100%` + 등급 알약. `setMiniResult(result ? \`${formatNumber(score)}${grade ? ' · ' + grade : ''}\` : '')`.

- [ ] **Step 1:** 항목 수정 + `node scripts/rebuild-guides.mjs`.
- [ ] **Step 2:** 로컬 서버(`python -I -m http.server 8811`)에서 CDP로 점수 90/80/70·비율 40/30/30 입력 → `81점`, `B`, `비율 합계 100%`; 비율 하나 비우면 등급 숨김·합계 안내. 390px `scrollWidth <= innerWidth`.
- [ ] **Step 3:** `npm run test:seo` 오류 0, title 길이 권고 없음.
- [ ] **Step 4:** 커밋 `수행평가 글: 계산법 중심 제목 + 빠른 계산기, 수정일, 석차 링크`.

### Task 5: 새 글 `five-vs-nine-grade` + 참고 자료 붙이기

**Files:**
- Modify: `scripts/rebuild-guides.mjs` (새 항목, 표 함수, 기존 3개 글 sources), `blog/index.html`(카드·ItemList), `rss.xml`, `sitemap.xml`
- Create(생성): `blog/five-vs-nine-grade/index.html`

**Interfaces:**
- 표는 생성기에서 `calc-core.js`를 `vm`으로 읽은 `RANK_CUTS`로 만든다(손으로 숫자 쓰지 않기): `gradeShareTable()`(등급 / 9등급제 비율(누적) / 5등급제 비율(누적)), `gradeOverlapTable()`(9등급제 등급 / 석차백분율 구간 / 겹치는 5등급제 등급, 경계가 걸치면 `1등급(10% 이하)·2등급(10% 초과)` 식).
- 항목 값: `slug: 'five-vs-nine-grade'`, `date: '2026-12-11'`, `title: '내신 5등급제·9등급제 비교와 백분율 대응표'`, description(공식 환산표는 없고 석차백분율로 겹치는 구간을 보여 준다는 뜻, 35~100자), cta `/rank/` `내 석차로 등급 계산하기`, related: five-grade-system, nine-grade-system, rank-percentile, FAQ 2개(9등급 2등급의 5등급 대응 / 대학 반영은 대학별).
- 적용 대상 문장: 2025년 고1부터 5등급, 성취도 A~E 함께 기재, 사회·과학 융합선택 등은 석차등급 미기재.
- 예시 2개(대응표와 같은 `RANK_CUTS`로 확인): 석차백분율 8% → 9등급제 2등급·5등급제 1등급, 35% → 9등급제 4등급·5등급제 3등급.
- sources(확인한 주소만 링크):
  - 새 글·`five-grade-system`: `['https://www.korea.kr/briefing/policyBriefingView.do?newsId=156607888', '교육부, 2028 대학입시제도 개편안 발표(2023-12-27)']`, `[null, '교육부, 2028 대학입시제도 개편 시안(2023-10-10)']`
  - `nine-grade-system`: `[null, '시·도교육청 고등학교 학업성적관리 시행지침(석차등급 산출 기준)']`
  - `suneung-absolute-grade`: `[null, '한국교육과정평가원, 대학수학능력시험 시행 기본계획(영어·한국사 절대평가 등급 구분 점수)']`
  - 위 3개 기존 글은 `updated: '2026-12-11'`.
- 블로그 목록: 내신등급 묶음에 `<a class="topic-card" href="/blog/five-vs-nine-grade/"><h3>5등급제·9등급제 비교</h3><p>석차백분율로 두 등급이 어디서 겹치는지 봅니다.</p></a>`, ItemList `numberOfItems` 13·항목 추가.
- RSS: 새 item(pubDate `Fri, 11 Dec 2026 09:00:00 +0900`), 수행평가 글 item 제목 갱신, lastBuildDate 갱신.
- sitemap: 새 URL(0.7, monthly, 2026-12-11).

- [ ] **Step 1:** 생성기 수정 + 재생성. 대응표가 아래와 같은지 확인: 9-1→1 / 9-2→1·2(10%) / 9-3→2 / 9-4→2·3(34%) / 9-5→3 / 9-6→3·4(66%) / 9-7→4 / 9-8→4·5(90%) / 9-9→5.
- [ ] **Step 2:** 목록·RSS·사이트맵 갱신. `npm run test:seo`(새 글 본문 700자 이상, 단어 유사도 권고 없음 확인). `node -e` XML 파싱 대신 `grep -c "<item>" rss.xml` = 13.
- [ ] **Step 3:** 커밋 `새 가이드: 5등급제·9등급제 비교와 백분율 대응표, 공식 자료 참고 목록`.

### Task 6: 목표점수 페이지

**Files:** Modify: `target-score/index.html`, `styles.css`(`.page-lede`)

- 값: `<title>목표점수 계산기 - 기말고사 몇 점 받아야 할까? | 성적 계산기</title>`, H1 `목표점수 계산기`, description `지금까지 본 수행평가·중간고사 점수와 반영비율을 넣으면 기말고사 등 남은 시험에서 목표 점수까지 몇 점이 필요한지 계산합니다.`, og·twitter description·WebApplication description 같은 뜻.
- 소개 한 줄: `.tool-seg`(와 시즌 스크립트) 뒤, `.calc` 앞에 `<p class="page-lede">지금까지 받은 점수로 남은 시험(중간·기말고사)에서 목표까지 몇 점이 필요한지 계산해요.</p>`. CSS: `--ink-2`, 15px, `margin: 0 0 20px`.
- `.note`: 기존 문단 뒤에 `<ol>` 3단계(목표 점수나 등급 정하기 → 본 평가 점수·비율 넣기 → 남은 시험 비율 넣기), "A~E 기준 점수는 학교·과목 평가계획을 확인하세요." 한 줄, 링크 `/rank/`(내신 석차등급 계산기) 추가.
- [ ] **Step 1:** 수정. **Step 2:** `npm run test:seo`, 390px 스크린샷 육안 확인. **Step 3:** 커밋 `목표점수: 기말고사 검색에 맞춘 제목·소개 한 줄·사용법 3단계`.

### Task 7: 학점·GPA 환산·석차·급식

**Files:** Modify: `gpa/index.html`, `gpa-converter/index.html`, `rank/index.html`, `todayfood/index.html`

- 표 HTML은 `calc-core.js`의 `GPA_SCALES`·`convertGpa`·`fixedNumber`로 일회성 스크립트가 만들어 붙인다(손으로 숫자 쓰지 않기).
- `/gpa/`: title `학점 계산기 - 학점 평균(평점평균) 4.5·4.3·4.0 계산 | 성적 계산기`(og·twitter 제목 맞춤). `.note`의 예시 뒤에 `<h2>성적별 평점표</h2>` + 한 줄(대표 기준, 대학마다 다를 수 있음) + `.table-wrap .table`: 성적 A+, A0, A-, B+, B0, B-, C+, C0, C-, D+, D0, D-, F × 4.5/4.3/4.0 만점(없는 칸 `—`). 표 아래 짧은 안내 3줄(P/F 과목은 평균에서 빠짐, F는 0점으로 들어감, 재수강 처리는 학교마다 다름). 마지막에 `/blog/gpa-average/` 링크 추가.
- `/gpa-converter/`: title `GPA 환산기 - 4.5·4.3·4.0 만점 학점 변환표 | 성적 계산기`. `.note`에 `<h2>만점 변환표</h2>` + 한 줄(같은 줄은 단순 비례로 같은 위치, 공식 환산표와 다를 수 있음) + 표: 4.5 만점 4.5, 4.3, 4.0, 3.8, 3.5, 3.3, 3.0, 2.5, 2.0 → 4.3 만점(4.30, 4.11, 3.82, 3.63, 3.34, 3.15, 2.87, 2.39, 1.91) · 4.0 만점(4.00, 3.82, 3.56, 3.38, 3.11, 2.93, 2.67, 2.22, 1.78). `/gpa/` 링크 추가.
- `/rank/`: title `내신 석차등급 계산기 - 석차백분율로 9등급·5등급 계산 | 성적 계산기`. "5등급제와 9등급제" 문단 끝에 `<a href="/blog/five-vs-nine-grade/">5등급제·9등급제 비교와 백분율 대응표</a>` 문장.
- `/todayfood/`: description `학교 이름만 검색하면 오늘의 급식(조식·중식·석식)과 대학 학식 메뉴를 바로 확인하고, 매일 급식 알림도 받을 수 있는 무료 급식표 조회 서비스입니다.` 본문 안내에 "급식 알림" 문구가 든 한 문장(이미 있으면 생략). 구독 성공 직후 `window.gaEvent?.('meal_alert_on');`.
- [ ] **Step 1:** 수정. **Step 2:** `npm run test:seo` 오류 0·설명 길이 권고 없음, 표 값이 `GPA_SCALES`·`convertGpa`와 같은지 일회성 대조. **Step 3:** 커밋 `학점 평점표·만점 변환표, 석차 제목에 석차백분율, 급식 설명에 알림`.

### Task 8: 소개 페이지 + 홈 사이트 이름 구조화 데이터

**Files:** Create: `about/index.html`. Modify: `index.html`(JSON-LD 추가), `sitemap.xml`

- `/about/`: 정보 페이지 골격은 `guide/index.html`을 따른다(셸·바닥은 Task 2 결과). `<title>성적계산기 소개 - 계산 기준·출처와 운영 원칙</title>`, description(로그인 없는 무료 도구 모음이 무엇을 어떤 자료로 계산하고 입력값을 어떻게 다루는지), H1 `성적계산기 소개`, JSON-LD `{"@type":"AboutPage","name":"성적계산기 소개","url":"https://naver1.cloud/about/","about":{"@id":"https://naver1.cloud/#organization"}}`.
  본문 4절(각 2~3문장): 무엇을 하나요(도구 8개 `.link-list`), 계산 기준과 출처(교육부·평가원·NEIS, 공식은 각 가이드 글), 입력값과 개인정보(기기에만 저장, `/privacy/` 링크), 오류 신고와 고침(화면의 문의하기, 개인이 운영하는 무료 사이트). 실명·연락처 없음.
- 홈: 두 번째 JSON-LD
  `{"@context":"https://schema.org","@graph":[{"@type":"WebSite","@id":"https://naver1.cloud/#website","name":"성적계산기","alternateName":["성적 계산기"],"url":"https://naver1.cloud/","inLanguage":"ko-KR","publisher":{"@id":"https://naver1.cloud/#organization"}},{"@type":"Organization","@id":"https://naver1.cloud/#organization","name":"성적계산기","url":"https://naver1.cloud/","logo":"https://naver1.cloud/icon-512.png"}]}`
- sitemap: `/about/`(0.5, monthly, 2026-12-11).
- 바닥 "사이트 정보" 줄 맨 앞에 `<a href="/about/">소개</a>`: 손 페이지 전부(일회성 치환) + 생성기 FOOTER → 재생성.
- [ ] **Step 1:** 작성. **Step 2:** `npm run test:seo` → 오류 0. **Step 3:** 커밋 `소개 페이지와 홈 WebSite·Organization 구조화 데이터`.

### Task 9: 측정 — 꺼진 GA4·네이버 애널리틱스 로더, 이벤트, A/B

**Files:** Modify: `site-nav.js`(맨 위 방문 통계 부분 바로 뒤)

**Interfaces:**
- 상수: `const GA4_ID = ''; const NAVER_WA = ''; const EXPERIMENTS = { cta: ['a', 'b'] };`
- `analytics = !optOut && !location.pathname.startsWith('/admin')`.
- GA4_ID가 있고 analytics면 **바로** `dataLayer`에 `gtag('js', new Date())`, `gtag('set','user_properties',{ab_*})`, `gtag('config', GA4_ID, { allow_google_signals: false, allow_ad_personalization_signals: false })`를 쌓고, 스크립트(`https://www.googletagmanager.com/gtag/js?id=…`)만 `load` 뒤 `requestIdleCallback`(없으면 `setTimeout 2000`)에 넣는다. `gtag`는 `function(){ dataLayer.push(arguments); }`(배열이 아니라 arguments).
- 네이버: 같은 시점에 `https://wcs.naver.net/wcslog.js` 로드, onload에서 `window.wcs_add = window.wcs_add || {}; wcs_add.wa = NAVER_WA; window.wcs && wcs_do();`.
- `window.gaEvent(name: string, params?: object) -> void` (GA 꺼짐이면 아무것도 안 함).
- `window.track` 맨 앞: `calc` → `gaEvent('calculate', { tool: location.pathname })`, `chat` → `gaEvent('ai_question', { route: data.route })`(질문 내용 없음). 그다음 기존 비컨.
- `window.ab(name: string) -> string`: localStorage `ab-{name}`에 고정, 값이 목록 밖이면 무작위 배정, `<html data-ab-{name}>` 설정, GA 켜짐이면 사용자 속성. 시작할 때 `EXPERIMENTS`의 모든 이름에 한 번 호출(head에서 동기 실행이라 깜박임 없음).
- 위임 클릭: `[data-cta]` 클릭 → `gaEvent('cta_click', { variant: <html data-ab-cta>, page: location.pathname })`.

- [ ] **Step 1:** 구현.
- [ ] **Step 2: 브라우저 확인(CDP, scratchpad 스크립트)**
  - 그대로(ID 빈 값): googletagmanager·wcs 요청 0, `document.cookie === ''`, `<html data-ab-cta>`가 a/b.
  - `site-nav.js` 응답을 CDP Fetch로 바꿔 `GA4_ID='G-TEST00000'`, `NAVER_WA='testwa'`, 호스트 `naver1.test`(`--host-resolver-rules`)로 열고 외부 요청은 Fetch로 실패 처리(실제 전송 없음, Worker 비컨도 차단): gtag.js·wcslog.js 요청 1회씩, `dataLayer`에 config(신호·광고 개인화 false)·`calculate` 이벤트(계산 입력 후) 확인.
  - 같은 조건 + `navigator.globalPrivacyControl` 흉내(Page.addScriptToEvaluateOnNewDocument로 `Object.defineProperty(navigator,'globalPrivacyControl',{get:()=>true})`) → 요청 0.
  - CTA 변형 b일 때 글의 버튼 문구가 `지금 바로 계산해 보기` 하나만 보임.
- [ ] **Step 3:** `npm test` PASS. 커밋 `측정: 꺼진 GA4·네이버 애널리틱스 로더, 계산·AI·알림·CTA 이벤트, A/B 도우미`.

### Task 10: SEO 감사 — 체크리스트 자동 검사

**Files:** Modify: `scripts/seo-audit.mjs`

- `<img`에 `alt` 속성 없음 → 오류. `width`·`height` 없음 → 권고.
- 가이드 글(`/blog/x/`)마다 그 주소를 링크하는 **다른** 페이지 수 < 3 → 권고.
- `data-app` 도구 페이지의 `<main>` 정적 본문 < 400자 → 권고.
- [ ] **Step 1:** 추가 후 `npm run test:seo` → 나온 권고를 확인하고, 링크가 3개 미만인 글은 관련 글 목록(생성기 `related`)이나 블로그 목록에서 링크를 보태 해소. **Step 2:** 오류 0·권고 0. 커밋 `SEO 감사: 이미지 alt·크기, 가이드 유입 링크, 도구 본문 길이 검사`.

### Task 11: GSC 월간 리포트 스크립트(하위 에이전트 가능)

**Files:** Create: `scripts/seo-report.mjs`, `scripts/test-seo-report.mjs`. Modify: `package.json`(`test`에 `node scripts/test-seo-report.mjs` 추가)

**Interfaces (모두 `export`, 직접 실행 시만 main):**
- `readZip(buf: Buffer) -> Map<string, Buffer>` — EOCD → 중앙 디렉터리 → 로컬 헤더, 방법 0(저장)·8(`zlib.inflateRawSync`). 파일 이름은 버려도 된다.
- `parseCsv(text: string) -> string[][]` — BOM 제거, 큰따옴표·쉼표·`""` 처리, CRLF.
- `classify(tables: string[][][]) -> { queries, pages, chart, devices, countries }` — 첫 머리글 칸으로 구분: `인기 검색어|Top queries`, `인기 페이지|Top pages`, `날짜|Date`, `기기|Device`, `국가|Country`. 행은 `{ key, clicks, impressions, ctr, position }`(ctr은 `'4.57%'` → 0.0457).
- `loadExport(p: string) -> classified` — `.zip`이면 readZip, 폴더면 `*.csv`.
- `buildReport(cur, base?) -> string`(마크다운): 기간(차트 첫·끝 날짜), 합계·일평균·CTR·평균 순위, 상위 검색어 15·페이지 15, 기회(`position <= 10 && impressions >= 20 && ctr < 0.02` → 제목·설명 후보, `impressions >= 50 && position > 20` → 본문 보강 후보), 기준이 있으면 페이지별 Δ클릭·Δ노출·ΔCTR(%p)·Δ순위.
- 사용: `node scripts/seo-report.mjs <현재.zip|폴더> [기준.zip|폴더] > report.md`.

- [ ] **Step 1: 실패 테스트** — 테스트가 메모리에서 zip을 만든다(`zlib.deflateRawSync`, `zlib.crc32`), 파일 이름은 일부러 깨진 바이트. 확인: 차트 합계(클릭 3·노출 50), `'1,234'` 같은 따옴표 칸 파싱, 머리글로 분류, 기회 목록에 `pos 5·노출 30·CTR 0%` 페이지 포함, 기준 대비 Δ클릭 = +2.
- [ ] **Step 2:** FAIL 확인. **Step 3:** 구현. **Step 4:** PASS + 실제 파일로 실행(`~/Downloads/naver1.cloud-Performance-on-Search-2026-11-15.zip`, 기준 `…-2026-09-29.zip`)해 표가 나오는지 눈으로 확인(결과는 커밋 안 함).
- [ ] **Step 5:** 커밋 `GSC 내보내기 월간 리포트 스크립트와 테스트`.

### Task 12: AI 도우미 지식

**Files:** Modify: `scripts/kb/05-rank5.txt`, `scripts/kb/01-site.txt`. Regenerate: `assistant/kb.json`(`npm run build:kb`)

- 05: `Q: 5등급제 9등급제 비교 | 9등급제 몇 등급이 5등급제 몇 등급 | 5등급제 9등급제 환산` / `L: /blog/five-vs-nine-grade/` / A: 공식 환산 기준은 없고, 석차백분율로 보면 9등급 1등급(4% 이하)은 5등급 1등급, 9등급 2등급(4~11%)은 5등급 1·2등급에 걸친다, 전체 대응표는 비교 글.
- 01: `Q: 이 사이트 소개 | 누가 만들었어요 | 운영자가 누구야` / `L: /about/` / A: 로그인 없는 무료 성적 계산 도구 모음이고 개인이 운영, 계산 기준·출처·입력값 처리는 소개 페이지.
- [ ] **Step 1:** 추가 → `npm run build:kb` → `npm test`(test-assistant 포함) PASS. **Step 2:** 커밋 `AI 도우미 지식: 5·9등급 비교, 소개 페이지`.

### Task 13: 운영 문서

**Files:** Create: `docs/seo/playbook.md`, `docs/seo/experiments.md`

- playbook 절: 정정된 기준선(GSC·D1 숫자, 출처와 날짜) / 1만 명 현실성과 단계 목표(근거 계산: 노출×CTR, 순위 개선 시나리오, 시즌) / 이번 변경 목록 / 90일·6·12개월 계획(한국 학사 달력: 3월 학평, 4·10월 중간, 6·9월 모평, 7·12월 기말, 11월 수능, 12~1월 성적·정시) / KPI와 월간 절차(`seo-report` + /admin + GA4) / 실험 원칙(SEO는 28일 전후 비교, 사이트 내 A/B는 `ab()`, 표본 기준) / 페이지 출시 체크리스트(자동: `npm run test:seo`, 수동: 390px·다크·Lighthouse·색인 요청) / 콘텐츠 템플릿·톤(도구 페이지, 가이드 글) / 네이버 전략·사용자 할 일(서치어드바이저, 애널리틱스, 블로그·지식iN 원칙) / GA4 켜기 체크리스트(보관 2개월, 신호 끔, `calculate` 주요 이벤트, Search Console 연결, 만 14세 미만 결정, Play 데이터 보안) / 역할·시간(1인 운영) / 위험·결정 규칙 / 가정·시나리오 / 리포트에서 뺀 것과 이유.
- experiments: E1 CTA 문구(사이트 내, GA4 필요), E2 수행평가 글 제목+빠른 계산기(되돌리기 규칙 포함), E3 목표점수 제목·H1, E4 학점·GPA 표, E5 새 비교 글. 각: 가설·바꾼 것·날짜·기준값(GSC 11-15·리포트 12-07)·지표·성공 기준·확인 날짜 2027-01-08·확인 방법(검색어 필터 → 페이지 탭).
- [ ] **Step 1:** 작성. **Step 2:** 커밋 `SEO 운영 문서: 정정된 기준선·계획·실험 기록`.

### Task 14: 마무리 검증과 사이트맵 날짜

**Files:** Modify: `sitemap.xml`(lastmod)

- 본문이 바뀐 URL의 lastmod를 2026-12-11로: `/target-score/`, `/gpa/`, `/gpa-converter/`, `/rank/`, `/todayfood/`, `/blog/`, `/blog/performance-exam-weight/`, `/blog/five-grade-system/`, `/blog/nine-grade-system/`, `/blog/suneung-absolute-grade/` (+ Task 5·8의 새 URL).
- [ ] **Step 1:** `npm test`, `npm run test:seo`(100/100).
- [ ] **Step 2:** CDP 스크린샷 390px·1280px × 라이트·다크: `/`, `/target-score/`, `/gpa/`, `/gpa-converter/`, `/blog/performance-exam-weight/`, `/blog/five-vs-nine-grade/`, `/about/`, `/suneung/`. 각 페이지 `scrollWidth <= innerWidth`, `/suneung/`의 `.season` 1개(#dday).
- [ ] **Step 3:** `bash scratchpad/tools/lh.sh 8811 after` → 변경 전 대비 성능 하락 3점 이내, CLS < 0.1.
- [ ] **Step 4:** 커밋 `사이트맵 수정일 갱신`.

### Task 15: GA4 켜기 준비 브랜치(합치지 않음)

**Files:** 브랜치 `feat/seo-ga4`(feat/seo-report에서): `privacy/index.html`, `scripts/kb/01-site.txt` + `assistant/kb.json`

- 방침: 1번에 "구글 애널리틱스·네이버 애널리틱스(쿠키)" 항목(쿠키 식별자, 방문 페이지·유입 경로, 기기·브라우저, 대략적 지역, 계산 완료·AI 사용 여부(내용 제외), 화면 실험 변형; 목적; 보관 GA4 2개월), "쿠키는 쓰지 않으며"를 자체 방문 통계로 한정, 2번 국외 이전에 Google LLC(미국), 거부 방법(GPC·DNT면 보내지 않음, 브라우저 쿠키 차단), 4번은 추천안(1) 문구, 시행일 자리. KB 쿠키 답변 갱신.
- ID 자리(`GA4_ID`, `NAVER_WA`)는 비워 두고 커밋 메시지에 "ID·만 14세 결정 받으면 채워서 합침".
- [ ] **Step 1:** 작성·`npm test`·커밋. feat/seo-report로 돌아온다.
