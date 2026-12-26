// NEIS Open API 프록시 공용 헬퍼. 프록시가 서버에서 인증키를 붙이므로 클라이언트엔 키가 없다.
const NEIS_BASE = 'https://meister-calendar-neis-proxy.smilepea.workers.dev';
const NEIS_TIMETABLE_PATH = { ELEMENTARY: 'elsTimetable', MIDDLE: 'misTimetable', HIGH: 'hisTimetable' };
const MEAL_LABELS = { '1': '조식', '2': '중식', '3': '석식' };

// 저장값이 깨졌거나 모양이 다르면 없는 것으로 본다. 망가진 값 하나 때문에 화면이 멈추지 않게 한다
const readSaved = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
const isSchool = s => /^[A-Z]\d{2}$/.test(s?.officeCode) && /^\d{5,10}$/.test(s?.schoolCode) && typeof s.schoolName === 'string' && s.schoolName.length <= 60;
function loadNeisSchool() { const saved = readSaved('neisSchool'); return isSchool(saved) ? saved : null; }
function saveNeisSchool(school) {
  // 학과 이름은 그 학교 것이라 다른 학교에 남기지 않는다.
  if (loadNeisSchool()?.schoolCode !== school.schoolCode) saveNeisClass({ ...loadNeisClass(), department: '' });
  localStorage.setItem('neisSchool', JSON.stringify(school));
}
function clearNeisSchool() { localStorage.removeItem('neisSchool'); }
function loadNeisClass() { return Object(readSaved('neisClass')); }
function saveNeisClass(info) { localStorage.setItem('neisClass', JSON.stringify(info)); }

// 학교 종류 이름: 초등학교, 중학교, 고등학교 말고도 '각종학교(중)', '방송통신중학교'가 있다.
function neisSchoolKind(name) {
  if (name && name.includes('초')) return 'ELEMENTARY';
  if (name && name.includes('중')) return 'MIDDLE';
  return 'HIGH';
}

function neisYmd(date) {
  return `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`;
}

function neisDateLabel(date) {
  const days = ['일', '월', '화', '수', '목', '금', '토'];
  return `${date.getMonth() + 1}월 ${date.getDate()}일 (${days[date.getDay()]})`;
}

function defaultMealCode(now = new Date()) {
  const m = now.getHours() * 60 + now.getMinutes();
  if (m < 7 * 60 + 20) return '1';
  if (m < 12 * 60 + 40) return '2';
  return '3';
}

// '불러오는 중'에 멈추지 않게 4초에 끊고 한 번만 다시 묻는다. 두 번째는 연결이 느린 사람을 위해 8초까지 기다린다.
async function neisJson(url, retry = url) {
  const ask = (address, ms) => fetch(address, { signal: AbortSignal.timeout?.(ms) }).then(res => res.json());
  return ask(url, 4000).catch(() => ask(retry, 8000));
}

// 나이스는 정식 이름에 들어 있는 글자만 찾는다. 결과가 없으면 띄어쓰기를 빼고, 그래도 없으면 줄임말('대원외고')을 풀어서 다시 묻는다.
const SCHOOL_SHORT = [['외고', '외국어고'], ['과고', '과학고'], ['여고', '여자고'], ['여중', '여자중'], ['공고', '공업고'], ['상고', '상업고']];
async function searchNeisSchool(name) {
  const plain = name.replace(/\s/g, '');
  const full = SCHOOL_SHORT.reduce((text, [short, long]) => text.replace(short, long), plain);
  let found;
  for (const text of new Set([name, plain, full])) {
    found = (await neisJson(`${NEIS_BASE}/schoolInfo?Type=json&pIndex=1&pSize=100&SCHUL_NM=${encodeURIComponent(text)}`)).schoolInfo;
    if (found) break;
  }
  if (!found) return { total: 0, schools: [] };
  const schools = found[1].row.map(r => ({
    officeCode: r.ATPT_OFCDC_SC_CODE,
    officeName: r.ATPT_OFCDC_SC_NM,
    schoolCode: r.SD_SCHUL_CODE,
    schoolName: r.SCHUL_NM,
    address: r.ORG_RDNMA,
    kind: neisSchoolKind(r.SCHUL_KND_SC_NM)
  }));
  // 이름이 똑같은 학교를 맨 위로
  const other = school => school.schoolName !== plain && school.schoolName !== full;
  return { total: found[0].head[0].list_total_count, schools: schools.sort((a, b) => other(a) - other(b)) };
}

// 급식은 하루 세 끼(3줄)라 인증키 없이 5줄까지 주는 나이스에 바로 묻는다(프록시는 미국을 거쳐 1초쯤 걸린다).
// 나이스가 거절하면(호출 제한 등) 프록시로 다시 묻는다. INFO-200은 '그날 급식 없음'이라 정상 답이다.
async function fetchNeisMeal(school, dateYmd) {
  const query = `/mealServiceDietInfo?Type=json&pIndex=1&pSize=5` +
    `&ATPT_OFCDC_SC_CODE=${school.officeCode}&SD_SCHUL_CODE=${school.schoolCode}&MLSV_YMD=${dateYmd}`;
  let json = await neisJson('https://open.neis.go.kr/hub' + query, NEIS_BASE + query);
  if (!json.mealServiceDietInfo && json.RESULT?.CODE !== 'INFO-200') json = await neisJson(NEIS_BASE + query);
  if (!json.mealServiceDietInfo) return { slots: [] };
  const rows = json.mealServiceDietInfo[1].row;
  return {
    slots: rows.map(row => ({
      code: row.MMEAL_SC_CODE,
      label: MEAL_LABELS[row.MMEAL_SC_CODE] || row.MMEAL_SC_NM,
      items: row.DDISH_NM.split(/<br\s*\/?>/i)
        .map(s => s.replace(/\([\d.]+\)/g, '').replace(/-\s*$/, '').trim())
        .filter(Boolean)
    }))
  };
}

// 특성화고는 같은 학년·반이 학과마다 있다. 학과가 하나면 그대로 쓰고, 여럿이면 적은 이름과 맞는 하나만 고른다('전자과'로 '컴퓨터전자과'를 찾는다).
// 하나로 못 고르면 다른 학과 시간표를 보여 주지 않고, 고를 수 있는 학과 이름을 돌려준다.
function pickDepartment(rows, typed = '') {
  const nameOf = row => (row.DDDEP_NM || '').trim(), key = text => text.replace(/\s|과$/g, '');
  const names = [...new Set(rows.map(nameOf).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ko'));
  if (names.length < 2) return { rows, departments: [] };
  const want = key(typed), same = names.filter(name => key(name) === want);
  const hits = same.length || !want ? same : names.filter(name => key(name).includes(want));
  return hits.length === 1 ? { rows: rows.filter(row => nameOf(row) === hits[0]), departments: [] } : { rows: [], departments: names };
}

// from~to(YYYYMMDD) 시간표를 한 번에 가져와 날짜별로 묶는다. 학과를 골라야 하면 departments에 이름이 온다.
async function fetchNeisTimetables(school, from, to, grade, classNum, department) {
  const path = NEIS_TIMETABLE_PATH[school.kind] || 'hisTimetable';
  const json = await neisJson(`${NEIS_BASE}/${path}?Type=json&pIndex=1&pSize=1000` +
    `&ATPT_OFCDC_SC_CODE=${school.officeCode}&SD_SCHUL_CODE=${school.schoolCode}` +
    `&TI_FROM_YMD=${from}&TI_TO_YMD=${to}&GRADE=${grade}&CLASS_NM=${classNum}`);
  const { rows, departments } = pickDepartment(json[path]?.[1].row || [], department);
  const byDate = {};
  for (const row of rows) {
    if (!row.ITRT_CNTNT) continue;
    const periods = byDate[row.ALL_TI_YMD] ||= [];
    if (!periods.some(({ period }) => period === +row.PERIO)) periods.push({ period: +row.PERIO, subject: row.ITRT_CNTNT.trim() });
  }
  Object.values(byDate).forEach(periods => periods.sort((a, b) => a.period - b.period));
  return { byDate, departments };
}

async function fetchNeisTimetable(school, dateYmd, grade, classNum, department) {
  const { byDate, departments } = await fetchNeisTimetables(school, dateYmd, dateYmd, grade, classNum, department);
  return { periods: byDate[dateYmd] || [], departments };
}

// date가 속한 주의 월요일을 반환
function mondayOf(date) {
  const d = new Date(date);
  const day = d.getDay(); // 0=일 ... 6=토
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

// URL 쿼리(?o=&s=&n=&k=)로 전달된 학교 정보를 읽는다. 공유 링크로 바로 들어왔을 때 검색을 건너뛰기 위함.
function schoolFromQuery() {
  const p = new URLSearchParams(location.search);
  const school = { officeCode: p.get('o'), schoolCode: p.get('s'), schoolName: p.get('n'), kind: Object.hasOwn(NEIS_TIMETABLE_PATH, p.get('k')) ? p.get('k') : 'HIGH' };
  return isSchool(school) ? school : null;
}

// 현재 학교를 다른 사람에게 공유할 수 있는 링크로 만든다.
function schoolShareUrl(school) {
  const p = new URLSearchParams({ o: school.officeCode, s: school.schoolCode, n: school.schoolName, k: school.kind });
  return `${location.origin}${location.pathname}?${p.toString()}`;
}

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

// 학교 검색/선택 UI를 컨테이너에 렌더링한다. 학교가 정해지면 onReady(school), 검색 화면이면 onReady(null)을 부른다.
// 외부(API·저장소) 값은 모두 textContent로만 넣는다.
function renderSchoolPicker(container, onReady) {
  // 공유받은 링크의 학교는 이번에만 보여 준다. 골라 둔 학교가 없을 때만 저장하고, 있으면 그대로 둔다
  const fromQuery = schoolFromQuery(), mine = loadNeisSchool(), guest = Boolean(fromQuery && mine && mine.schoolCode !== fromQuery.schoolCode);
  if (fromQuery && !mine) saveNeisSchool(fromQuery);
  const school = fromQuery || mine;
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  };

  if (school) {
    const card = el('div', 'school-card');
    const info = el('div', 'school-info');
    info.append(el('strong', '', school.schoolName), el('span', 'school-meta', school.officeName || ''));
    const actions = el('div', 'school-actions');
    const share = el('button', 'btn-ghost btn-sm', '링크 공유');
    const change = el('button', 'btn-ghost btn-sm', guest ? '내 학교 보기' : '학교 변경');
    share.type = change.type = 'button';
    share.onclick = async () => {
      share.textContent = (await copyText(schoolShareUrl(school))) ? '복사됐어요' : '복사 실패';
      setTimeout(() => { share.textContent = '링크 공유'; }, 1500);
    };
    change.onclick = () => {
      if (!guest) clearNeisSchool();
      history.replaceState(null, '', location.pathname);
      renderSchoolPicker(container, onReady);
      container.querySelector('input, button')?.focus();
    };
    actions.append(share, change);
    card.append(info, actions);
    container.replaceChildren(card);
    onReady(school);
    return;
  }

  const title = el('h2', 'card-title', '학교 찾기');
  const form = el('form', 'school-search mt');
  form.setAttribute('role', 'search');
  const label = el('label', 'sr-only', '학교 이름');
  label.htmlFor = 'schoolSearchInput';
  const input = el('input', 'input');
  Object.assign(input, { id: 'schoolSearchInput', type: 'search', placeholder: '학교 이름 (예: 서울과학고)', autocomplete: 'off', enterKeyHint: 'search' });
  const submit = el('button', 'btn', '검색');
  submit.type = 'submit';
  const results = el('div', 'school-results');
  results.setAttribute('aria-live', 'polite');
  form.append(label, input, submit);
  container.replaceChildren(title, form, results);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const name = input.value.trim();
    if (!name) { input.focus(); return; }
    results.replaceChildren(el('p', 'status', '검색 중…'));
    const found = await searchNeisSchool(name).catch(() => null);
    if (!found) { results.replaceChildren(el('p', 'status', '검색하지 못했어요. 잠시 후 다시 시도해 주세요.')); return; }
    const { total, schools } = found;
    if (!schools.length) { results.replaceChildren(el('p', 'status', '검색 결과가 없어요. 학교 이름을 줄여서 검색해 보세요.')); return; }
    const list = el('ul', 'school-list');
    schools.forEach(item => {
      const option = el('button', 'school-option');
      option.type = 'button';
      option.append(el('strong', '', item.schoolName), el('span', 'school-meta', item.address || item.officeName));
      option.onclick = () => { saveNeisSchool(item); renderSchoolPicker(container, onReady); };
      const li = el('li');
      li.append(option);
      list.append(li);
    });
    results.replaceChildren(list);
    if (total > schools.length) results.prepend(el('p', 'status', `${total}곳 중 ${schools.length}곳만 보여요. 학교 이름을 더 적어 주세요.`));
  });
  onReady(null);
}

// 급식 알림용 학교 정보 저장소. localStorage는 서비스워커에서 못 쓰므로
// 페이지와 서비스워커가 공유 가능한 IndexedDB를 쓴다.
function openNotifyDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('seongjeokNotify', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('school');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function saveNotifySchool(school) {
  const db = await openNotifyDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('school', 'readwrite');
    tx.objectStore('school').put(school, 'current');
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}

async function loadNotifySchool() {
  const db = await openNotifyDB();
  return new Promise((resolve, reject) => {
    const req = db.transaction('school', 'readonly').objectStore('school').get('current');
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

async function clearNotifySchool() {
  const db = await openNotifyDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('school', 'readwrite');
    tx.objectStore('school').delete('current');
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}
