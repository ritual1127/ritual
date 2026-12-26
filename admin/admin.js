// 관리자 대시보드: PIN으로 받은 토큰(12시간, 이 탭에만 저장)으로 통계·문의·지식 색인 API를 부른다.
// 방문자가 쓴 문의·질문은 textContent로만 그린다(HTML로 해석하지 않는다).
(function () {
  const API = window.SITE_API || 'https://seongjeok-feedback-api.smilepea.workers.dev';
  const KEY = 'adminToken', DEVICE = 'adminDevice'; // DEVICE: 전에 로그인한 브라우저라는 표. 남이 여러 번 틀려서 로그인이 잠겨도 이 브라우저는 들어올 수 있다
  const $ = id => document.getElementById(id);
  const make = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  };
  const num = n => Number(n || 0).toLocaleString('ko-KR');
  const PAGES = {
    '/': ['수행·지필', 'score'], '/target-score/': ['목표 점수', 'target'], '/rank/': ['석차등급', 'rank'], '/suneung/': ['수능 최저', 'suneung'], '/gpa/': ['학점', 'gpa'],
    '/gpa-converter/': ['GPA 환산', 'convert'], '/todayfood/': ['급식', 'food'], '/todayclass/': ['시간표', 'class'],
    '/blog/': ['가이드 목록'], '/faq/': ['FAQ'], '/guide/': ['사용법'], '/privacy/': ['개인정보처리방침'], '/partner/': ['광고 탭'], '/partner/new/': ['광고 올리기'], '/story/': ['광고 글']
  };
  const ROUTES = { rule: ['바로 계산', '#34C759'], faq: ['준비된 답', '#0A84FF'], ai: ['AI 답변', '#5E5CE6'], none: ['못 답함', '#FF9F0A'] };
  const KINDS = { bug: '오류 제보', idea: '기능 제안', etc: '기타' };
  const region = code => { try { return new Intl.DisplayNames(['ko'], { type: 'region' }).of(code); } catch { return code === 'T1' ? '토르(Tor)' : code; } }; // 나라 이름이 아닌 값도 온다
  const when = ts => new Date(ts).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });

  let token = null, days = 7, data = null, chatFilter = 'all', inqFilter = 'new', inquiries = [], ads = [], adMail = {}, adFilter = 'wait', adRules;
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) || 'null');
    if (saved && saved.exp > Date.now()) token = saved.token;
  } catch {}

  function logout(message) {
    token = null;
    try { sessionStorage.removeItem(KEY); } catch {}
    $('dash').hidden = true;
    $('login').hidden = false;
    $('loginMsg').textContent = message || '';
    $('pin').value = '';
    $('pin').focus();
  }

  async function api(path, options = {}) {
    const headers = { Authorization: `Bearer ${token}` };
    if (options.body) headers['Content-Type'] = 'text/plain';
    const res = await fetch(`${API}${path}`, { ...options, headers });
    if (res.status === 401) { logout('시간이 지나 다시 로그인해야 해요.'); throw new Error('unauthorized'); }
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || `요청 실패 (${res.status})`);
    return body;
  }

  $('loginForm').addEventListener('submit', async event => {
    event.preventDefault();
    const pin = $('pin').value.trim();
    if (!pin) return;
    const btn = $('loginBtn');
    btn.disabled = true;
    $('loginMsg').textContent = '';
    let device;
    try { device = localStorage.getItem(DEVICE) || undefined; } catch {}
    try {
      const res = await fetch(`${API}/admin/login`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ pin, device }) });
      const body = await res.json().catch(() => ({}));
      if (res.ok) {
        token = body.token;
        try { sessionStorage.setItem(KEY, JSON.stringify({ token, exp: body.exp })); localStorage.setItem(DEVICE, body.device); } catch {}
        show();
      } else if (res.status === 429) {
        $('loginMsg').textContent = '여러 번 틀려서 15분 동안 잠겼어요. 잠시 뒤 다시 시도해 주세요.';
      } else if (res.status === 401) {
        $('loginMsg').textContent = body.left > 0 ? `비밀번호가 맞지 않아요. ${body.left}번 더 틀리면 15분 동안 잠겨요.` : '비밀번호가 맞지 않아 15분 동안 잠겼어요.';
        $('pin').select();
      } else {
        $('loginMsg').textContent = body.error || '서버에 연결하지 못했어요.';
      }
    } catch {
      $('loginMsg').textContent = '인터넷 연결을 확인해 주세요.';
    } finally {
      btn.disabled = false;
    }
  });

  // ── 그리기 ──
  function delta(now, before) {
    if (!before) return make('span', 'kpi-delta', now ? '이전 기간 기록 없음' : '');
    const change = Math.round((now - before) / before * 100);
    const label = days === 1 ? '어제보다' : '지난 기간보다';
    return make('span', `kpi-delta ${change > 0 ? 'up' : change < 0 ? 'down' : ''}`, `${label} ${change > 0 ? '+' : ''}${change}%`);
  }

  function kpis() {
    const t = data.totals || {}, p = data.previous || {};
    const newInq = (data.inquiries.find(r => r.status === 'new') || {}).n || 0;
    const cards = [
      ['방문자', t.visitors, p.visitors], ['페이지뷰', t.views, p.views], ['계산 완료', t.calcs, p.calcs],
      ['AI 질문', t.chats, p.chats], ['새 문의', newInq], ['심사할 광고', ads.filter(ad => ad.status === 'wait').length]
    ];
    $('kpis').replaceChildren(...cards.map(([label, value, before], i) => {
      const card = make('div', 'kpi');
      card.append(make('span', 'kpi-label', label), make('span', 'kpi-value', num(value)));
      card.append(i > 3 ? make('span', 'kpi-delta', i === 4 ? '처리 전 문의 (기간과 상관없이)' : '하루 안에 봐 주세요') : delta(value || 0, before || 0));
      return card;
    }));
  }

  // 날짜별 막대: 옅은 막대가 페이지뷰, 파란 막대가 방문자
  function chart() {
    const svg = $('chart');
    const W = 720, H = 220, L = 34, B = 24, T = 10;
    const series = [];
    const byDay = new Map(data.series.map(r => [r.day, r]));
    const count = Math.max(days, 14);
    for (let i = count - 1; i >= 0; i--) {
      const d = new Date(Date.parse(`${data.today}T00:00:00Z`) - i * 86400000).toISOString().slice(0, 10);
      series.push({ day: d, ...(byDay.get(d) || { views: 0, visitors: 0 }) });
    }
    const max = Math.max(4, ...series.map(r => r.views || 0));
    const step = (W - L) / series.length, bar = Math.max(2, step * .62);
    const y = v => T + (H - B - T) * (1 - v / max);
    const parts = [];
    for (let k = 0; k <= 3; k++) {
      const v = Math.round(max * k / 3);
      parts.push(`<line class="grid-line" x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text class="axis" x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`);
    }
    const every = Math.ceil(series.length / 8);
    series.forEach((r, i) => {
      const x = L + i * step + (step - bar) / 2;
      const [, m, d] = r.day.split('-').map(Number);
      parts.push(`<g><title>${m}월 ${d}일 · 방문자 ${num(r.visitors)} · 페이지뷰 ${num(r.views)}</title><rect class="bar-views" x="${x}" y="${y(r.views || 0)}" width="${bar}" height="${H - B - y(r.views || 0)}" rx="3"/><rect class="bar-visitors" x="${x + bar * .2}" y="${y(r.visitors || 0)}" width="${bar * .6}" height="${H - B - y(r.visitors || 0)}" rx="2"/></g>`);
      if (i % every === 0 || i === series.length - 1) parts.push(`<text class="axis" x="${x + bar / 2}" y="${H - 6}" text-anchor="middle">${m}/${d}</text>`);
    });
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = parts.join('');
    $('seriesRange').textContent = `최근 ${series.length}일`;
  }

  function rows(el, items, { name, icon, empty = '아직 기록이 없어요' }) {
    const max = Math.max(1, ...items.map(r => r.n));
    if (!items.length) return el.replaceChildren(make('p', 'empty', empty));
    el.replaceChildren(...items.map(r => {
      const row = make('div', 'row');
      const label = make('span', 'row-name');
      const app = icon?.(r);
      if (app) { const i = make('span', 'app-icon'); i.dataset.app = app; label.append(i); }
      label.append(document.createTextNode(name(r)));
      label.title = name(r);
      const bar = make('div', 'row-bar');
      const fill = make('span');
      fill.style.width = `${Math.round(r.n / max * 100)}%`;
      bar.append(fill);
      row.append(label, make('span', 'row-num', num(r.n)), bar);
      return row;
    }));
  }

  const pageName = path => PAGES[path]?.[0] || (path.startsWith('/blog/') ? `가이드 ${path.replace(/^\/blog\/|\/$/g, '')}` : path);

  function lists() {
    rows($('pages'), data.pages, { name: r => `${pageName(r.path)}  ·  ${r.path}`, icon: r => PAGES[r.path]?.[1] });
    rows($('tools'), data.tools, { name: r => pageName(r.path), icon: r => PAGES[r.path]?.[1], empty: '아직 계산 기록이 없어요' });
    rows($('refs'), data.refs, { name: r => r.ref, empty: '검색·링크로 들어온 기록이 없어요' });
    rows($('countries'), data.countries, { name: r => r.country ? region(r.country) : '알 수 없음' });
    const total = data.devices.reduce((a, r) => a + r.n, 0);
    const names = { mobile: '휴대폰', desktop: 'PC', tablet: '태블릿' };
    const colors = { mobile: 'var(--primary)', desktop: '#5E5CE6', tablet: '#FF9F0A' };
    const box = $('devices');
    if (!total) { box.replaceChildren(make('p', 'empty', '아직 기록이 없어요')); }
    else {
      const stack = make('div', 'stack');
      const legend = make('div', 'legend');
      data.devices.forEach(r => {
        const part = make('span');
        part.style.cssText = `width:${r.n / total * 100}%;background:${colors[r.device] || 'var(--ink-3)'}`;
        stack.append(part);
        const item = make('span');
        const dot = make('i');
        dot.style.background = colors[r.device] || 'var(--ink-3)';
        item.append(dot, `${names[r.device] || r.device} ${Math.round(r.n / total * 100)}%`);
        legend.append(item);
      });
      box.replaceChildren(stack, legend);
    }
    const hours = Array.from({ length: 24 }, (_, h) => (data.hours.find(r => r.hour === h) || {}).n || 0);
    const peak = Math.max(1, ...hours);
    $('hours').replaceChildren(...hours.map((n, h) => {
      const bar = make('span');
      bar.style.height = `${Math.max(2, n / peak * 100)}%`;
      bar.title = `${h}시 · ${num(n)}회`;
      return bar;
    }));
  }

  function chats() {
    const counts = Object.fromEntries(data.chatRoutes.map(r => [r.route, r.n]));
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    $('chatTotal').textContent = `${num(total)}개 질문`;
    const box = $('routes');
    if (!total) box.replaceChildren(make('p', 'empty', '아직 질문이 없어요'));
    else {
      const stack = make('div', 'stack');
      const legend = make('div', 'legend');
      for (const [route, [label, color]] of Object.entries(ROUTES)) {
        if (!counts[route]) continue;
        const part = make('span');
        part.style.cssText = `width:${counts[route] / total * 100}%;background:${color}`;
        stack.append(part);
        const item = make('span');
        const dot = make('i');
        dot.style.background = color;
        item.append(dot, `${label} ${num(counts[route])}`);
        legend.append(item);
      }
      box.replaceChildren(stack, legend);
    }
    const shown = data.chats.filter(c => chatFilter === 'all' || c.route === 'none');
    const list = $('chats');
    if (!shown.length) return list.replaceChildren(make('p', 'empty', chatFilter === 'none' ? '못 답한 질문이 없어요' : '아직 질문이 없어요'));
    list.replaceChildren(...shown.map(c => {
      const item = make('div', 'item');
      const head = make('div', 'item-head');
      head.append(make('span', `pill ${c.route === 'ai' ? 'ai' : ''}`, (ROUTES[c.route] || [c.route])[0]), make('span', '', when(c.ts)));
      item.append(head, make('div', 'item-body', c.q));
      const answer = String(c.a || '').replace(/\*\*/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
      if (answer) item.append(make('div', 'item-answer', answer.length > 220 ? `${answer.slice(0, 220)}…` : answer));
      return item;
    }));
  }

  function inquiryList() {
    const open = inquiries.filter(i => i.status === 'new').length;
    $('inqCount').textContent = `처리 전 ${num(open)} · 전체 ${num(inquiries.length)}`;
    const shown = inquiries.filter(i => inqFilter === 'all' || i.status === 'new');
    const list = $('inquiries');
    if (!shown.length) return list.replaceChildren(make('p', 'empty', inqFilter === 'new' ? '처리할 문의가 없어요' : '아직 문의가 없어요'));
    list.replaceChildren(...shown.map(q => {
      const item = make('div', 'item');
      const head = make('div', 'item-head');
      head.append(make('span', `pill ${q.kind === 'bug' ? 'bug' : ''}`, KINDS[q.kind] || q.kind), make('span', '', when(q.ts)));
      if (q.path && q.path !== '/') head.append(make('span', '', pageName(q.path)));
      if (q.status === 'done') head.append(make('span', 'pill done', '처리 완료'));
      const actions = make('div', 'item-actions');
      const toggle = make('button', '', q.status === 'done' ? '다시 열기' : '처리 완료');
      toggle.type = 'button';
      toggle.addEventListener('click', async () => {
        toggle.disabled = true;
        try {
          await api(`/admin/inquiries/${q.id}`, { method: 'POST', body: JSON.stringify({ status: q.status === 'done' ? 'new' : 'done' }) });
          q.status = q.status === 'done' ? 'new' : 'done';
          inquiryList();
          kpisFromInquiries();
        } catch { toggle.disabled = false; }
      });
      // 지우기는 두 번 눌러야 한다(브라우저 확인 창 대신)
      const remove = make('button', 'danger', '삭제');
      remove.type = 'button';
      let armed = 0;
      remove.addEventListener('click', async () => {
        if (!armed) { remove.textContent = '한 번 더 누르면 삭제'; armed = setTimeout(() => { armed = 0; remove.textContent = '삭제'; }, 3000); return; }
        clearTimeout(armed);
        remove.disabled = true;
        try {
          await api(`/admin/inquiries/${q.id}`, { method: 'DELETE' });
          inquiries = inquiries.filter(i => i.id !== q.id);
          inquiryList();
          kpisFromInquiries();
        } catch { remove.disabled = false; }
      });
      actions.append(toggle, remove);
      head.append(actions);
      item.append(head, make('div', 'item-body', q.body));
      if (q.email) {
        const mail = make('a', '', q.email);
        mail.href = `mailto:${encodeURIComponent(q.email).replace(/%40/g, '@')}`;
        const line = make('div', 'item-head');
        line.append('답장: ', mail);
        item.append(line);
      }
      return item;
    }));
  }

  // ── 광고 심사: AI가 본 여덟 가지를 보여 주고, 싣기·고쳐 달라고 하기·내리기와 결과 메일은 사람이 정한다. 실린 광고는 리포트를 만든다 ──
  const AD_CHECKS = { safe: '학생이 봐도 되는 서비스', match: '글과 사이트가 같은 내용', honest: '거짓·과장 없는 글', clear: '요금과 조건을 밝힌 글', privacy: '연락처·개인정보를 요구하지 않는 글', rights: '남의 이름·캐릭터·작품을 쓰지 않은 광고', respect: '비방·혐오·정치 홍보가 없는 광고', photo: '글과 맞고 알아보기 쉬운 사진' };
  const AD_MARK = { ok: '통과', check: '봐야 함', no: '어긋남' }, AD_STATE = { wait: '심사할 광고', fix: '고칠 점 알림', live: '게시 중', off: '내림' }, AD_HOW = { meta: 'HTML 코드', file: '파일', dns: '도메인' };
  const button = (text, run, className = 'btn-ghost btn-sm') => {
    const node = make('button', className, text);
    node.type = 'button';
    node.addEventListener('click', () => run(node));
    return node;
  };
  const twice = (text, run) => { // 되돌릴 수 없는 버튼은 두 번 눌러야 한다
    let armed = 0;
    return button(text, node => {
      if (armed) { clearTimeout(armed); return run(node); }
      node.textContent = '한 번 더 누르기';
      armed = setTimeout(() => { armed = 0; node.textContent = text; }, 3000);
    }, 'btn-ghost btn-sm btn-bad');
  };
  const pictures = {};
  async function picture(ad, name) { // 심사 전 사진은 로그인해야 열려서 img 주소로는 부를 수 없다
    return pictures[`${ad.pics || ad.id}/${name}`] ??= fetch(`${API}/admin/partner/${ad.id}/${name}`, { headers: { Authorization: `Bearer ${token}` } }).then(async res => URL.createObjectURL(await res.blob()));
  }

  async function loadAds() {
    const [{ items, mail }, rules] = await Promise.all([api('/admin/partner'), import('/partner/article.js?v=20261231')]);
    adRules = rules;
    ads = items; adMail = mail;
    drawAds();
    if (data) kpis();
  }

  // 게시 중인 광고의 남은 기한. 일주일 남으면 붉게 보인다
  const adLeft = ad => {
    const left = adRules.daysLeft(ad.done);
    return { left, text: left > 0 ? `${num(left)}일 남음` : left ? `기한이 ${num(-left)}일 지남` : '오늘 끝남' };
  };

  function adPhotos({ id, pics, post }) {
    const photos = make('div', 'ad-photos');
    for (const name of ['pc', 'm', ...post.shots.keys()]) {
      const img = make('img');
      img.alt = { pc: 'PC 광고 사진', m: '휴대폰 광고 사진' }[name] || post.shots[name].alt || '화면 사진';
      picture({ id, pics }, name).then(src => { img.src = src; }, () => {});
      photos.append(img);
    }
    return photos;
  }

  // 고친 신청에서 달라진 칸만 지금 실린 글과 나란히 보여 준다
  function adChanges(live, ad) {
    const box = make('div', 'ad-diff'), flat = value => [].concat(value).join(', '), show = (title, before, after) => {
      const pair = make('div'), old = make('p', '', before || '없음'), next = make('p', '', after || '뺐어요');
      old.dataset.when = '지금'; next.dataset.when = '바꿀 내용';
      pair.append(old, next); box.append(make('h4', '', title), pair);
    };
    for (const [key, { title }] of Object.entries({ name: { title: '이름' }, text: { title: '한 줄 소개' }, ...adRules.FACTS, ...adRules.PARTS })) if (flat(live.post[key]) !== flat(ad.post[key])) show(title, flat(live.post[key]), flat(ad.post[key]));
    const captions = ({ shots }) => shots.map((shot, i) => `${i + 1}. ${shot.alt || '설명 없음'}`).join('\n');
    if (captions(live.post) !== captions(ad.post)) show('글 속 사진 설명', captions(live.post), captions(ad.post));
    if (live.email !== ad.email) show('이메일', live.email, ad.email);
    if (!box.childNodes.length) box.append(make('h4', '', '글은 그대로예요. 사진을 봐 주세요.'));
    box.append(make('h4', '', '지금 실린 사진'), adPhotos(live));
    return box;
  }

  function drawAds() {
    const open = ads.filter(ad => ad.status === 'wait').length, live = ads.filter(ad => ad.status === 'live').sort((a, b) => a.done - b.done);
    const shown = adFilter === 'live' ? live : ads.filter(ad => adFilter === 'rest' ? ['fix', 'off'].includes(ad.status) : ad.status === adFilter);
    $('adCount').textContent = `심사할 것 ${num(open)} · 게시 중 ${num(live.length)}${live.length ? ` · 먼저 끝나는 ${live[0].post.name} ${adLeft(live[0]).text}` : ''}`;
    $('mailAuto').setAttribute('aria-pressed', String(adMail.auto));
    $('mailInfo').textContent = !adMail.ready ? '아직 메일 열쇠(RESEND_KEY)가 없어서 저절로 보내지지 않아요. 메일 보기에서 복사해 직접 보내면 돼요.' : adMail.auto ? '싣거나 고쳐 달라고 하면 신청한 사람에게 바로 메일이 가요.' : '메일은 보내기를 눌러야 가요.';
    $('ads').replaceChildren(...(shown.length ? shown.map(adItem) : [make('p', 'empty', adFilter === 'wait' ? '심사할 광고가 없어요' : '아직 없어요')]));
  }

  function adItem(ad) {
    const { post, ai, status, count } = ad, old = status !== 'live' && ads.find(one => one.status === 'live' && one.url === ad.url), item = make('div', 'ad'), head = make('div', 'item-head'), left = Math.ceil((ad.at + 86400000 - Date.now()) / 3600000);
    head.append(make('span', `pill ${status === 'wait' && left < 4 ? 'bug' : ['wait', 'live'].includes(status) ? '' : 'done'}`, status !== 'wait' ? AD_STATE[status] : left > 0 ? `${left}시간 안에` : '하루가 지났어요'), make('span', '', `${when(ad.at)} 신청`), make('span', '', `주인 확인: ${AD_HOW[ad.how] || ad.how}`));
    if (old) head.children[0].after(make('span', 'pill ai', '실린 광고 고치기'));
    if (status === 'live') {
      const { left, text } = adLeft(ad), day = ms => new Date(ms).toLocaleDateString('ko-KR', { dateStyle: 'long', timeZone: 'Asia/Seoul' });
      head.children[0].after(make('span', `pill ${left <= 7 ? 'bug' : 'ai'}`, text), make('span', '', `${day(ad.done)}부터 ${day(adRules.adEnd(ad.done))}까지`));
    }
    const site = make('a', '', ad.url), mail = make('a', '', ad.email), line = make('div', 'item-head');
    Object.assign(site, { href: ad.url, target: '_blank', rel: 'noopener noreferrer' });
    mail.href = `mailto:${encodeURIComponent(ad.email).replace(/%40/g, '@')}`;
    line.append(site, mail);
    if (!old && (status === 'live' || ad.done && status === 'off')) line.append(make('span', '', `카드 ${num(count.seen)}번 보임 · ${num(count.tap)}번 눌림 · 글 ${num(count.read)}번 열림 · 글에서 사이트로 ${num(count.go)}번`));
    const checks = make('ul', 'checks');
    for (const [key, name] of Object.entries(AD_CHECKS)) {
      const { r, why } = ai?.[key] || { r: 'check', why: '' }, row = make('li');
      row.dataset.r = r;
      row.append(make('b', '', AD_MARK[r]), name);
      if (why) row.append(make('small', '', why));
      checks.append(row);
    }
    item.append(head, make('h3', '', `${post.name}, ${post.text}`), line, adPhotos(ad));
    if (old) item.append(make('p', 'muted', '바꾸기를 누르면 글과 사진만 새 것으로 바뀌어요. 글 주소, 게시 기간, 지금까지 센 횟수는 그대로예요.'));
    if (ai?.visit) item.append(make('p', 'item-answer', `${ai.visit} 직접 열어 보고, 문을 닫았거나 다른 사이트가 됐으면 내려 주세요.`));
    if (status !== 'live') item.append(Object.keys(AD_CHECKS).some(key => ai?.[key]) ? checks : make('p', 'muted', 'AI가 답하지 못했어요. 처음부터 직접 봐 주세요.'));
    if (ai?.seen && status === 'wait') item.append(make('p', 'item-answer', `AI가 본 사진: ${ai.seen}`));
    if (ad.note) item.append(make('p', 'item-answer', `알린 이유: ${ad.note}`));

    const view = make('div', 'ad-view'), actions = make('div', 'ad-send'), note = make('textarea', 'input'), info = make('p', 'muted');
    note.placeholder = '고칠 점. 이 글이 그대로 신청한 사람에게 가요'; note.setAttribute('aria-label', '고칠 점'); note.maxLength = 500; note.hidden = true;
    note.value = Object.values(ai || {}).filter(check => check.why && check.r !== 'ok').map(check => check.why).join('\n');
    const send = async (node, body, path = '') => {
      node.disabled = true;
      try {
        const out = await api(`/admin/partner/${ad.id}${path}`, { method: 'POST', body: JSON.stringify(body) });
        await loadAds();
        window.showToast(out.mail && out.mail !== 'sent' ? out.mail : out.mail ? '메일까지 보냈어요.' : '바꿨어요.', { ms: 7000 });
      } catch (error) { node.disabled = false; info.textContent = error.message; }
    };
    const open = async (node, draw) => { if (view.childNodes.length && view.dataset.now === node.textContent) return view.replaceChildren(); view.dataset.now = node.textContent; view.replaceChildren(...await draw()); };
    const post2 = button('글 보기', node => open(node, async () => {
      const article = make('article'), box = make('div', 'admin-post');
      const src = Object.fromEntries(await Promise.all(['pc', 'm', ...post.shots.keys()].map(async name => [name, await picture(ad, name)])));
      article.innerHTML = adRules.articleHtml(post, { url: ad.url, date: when(ad.done || ad.at), photo: name => src[name] }); // 신청한 글자는 articleHtml이 모두 글자로만 넣는다
      box.append(article);
      return [box];
    }));
    const letter = (name, path, label) => button(name, node => open(node, async () => {
      const text = await api(`/admin/partner/${ad.id}${path}`), frame = make('iframe', 'mail-view'), row = make('div', 'ad-send'), as = (type, value) => new Blob([value], { type });
      const copy = (label, data, done) => button(label, () => navigator.clipboard.write([new ClipboardItem(data())]).then(() => window.showToast(done, { ms: 7000 }), () => window.showToast('복사하지 못했어요. 화면을 한 번 누르고 다시 해 주세요.')));
      frame.setAttribute('sandbox', ''); frame.title = `${name}: ${text.subject}`; frame.srcdoc = text.html;
      if (text.to) row.append(button(label, self => send(self, {}, path), 'btn btn-sm'));
      row.append(copy('모양 그대로 복사', () => ({ 'text/html': as('text/html', text.html), 'text/plain': as('text/plain', text.text) }), '복사했어요. 메일 쓰기 화면에 붙여 넣으면 모양이 그대로 나와요.'),
        copy('HTML 코드 복사', () => ({ 'text/plain': as('text/plain', text.html) }), 'HTML 코드를 복사했어요. HTML로 메일을 쓰는 곳에 붙여 넣으면 돼요.'));
      const app = make('a', 'btn-ghost btn-sm', '메일 앱으로 쓰기');
      app.href = `mailto:${encodeURIComponent(text.to).replace(/%40/g, '@')}?subject=${encodeURIComponent(text.subject)}&body=${encodeURIComponent(text.text)}`;
      row.append(app);
      return [make('p', 'muted', `받는 사람 ${text.to || '없음'} · 제목 ${text.subject}`), row, frame];
    }));
    const mails = letter('메일 보기', '/mail', ad.mailed ? '다시 보내기' : '메일 보내기'), report = letter('리포트', '/report', '리포트 보내기');
    if (status !== 'live') actions.append(button(old ? '바꾸기' : '싣기', node => send(node, { status: 'live' }), 'btn btn-sm'));
    if (status !== 'off') actions.append(note, button('고쳐 달라고 하기', node => { if (note.hidden) { note.hidden = false; node.textContent = '이대로 보내기'; note.focus(); } else send(node, { status: 'fix', note: note.value }); }));
    actions.append(post2);
    if (old) actions.append(button('바뀐 곳', node => open(node, () => [adChanges(old, ad)])));
    if (status === 'live' || (status === 'off' && ad.done)) actions.append(report);
    if (status === 'live' || (status === 'fix' && ad.done)) actions.append(mails);
    if (status === 'live') actions.append(twice('내리기', node => send(node, { status: 'off' })));
    actions.append(twice('삭제', async node => { node.disabled = true; try { await api(`/admin/partner/${ad.id}`, { method: 'DELETE' }); await loadAds(); } catch (error) { node.disabled = false; info.textContent = error.message; } }));
    if (ad.mailed) info.textContent = `결과 메일을 ${when(ad.mailed)}에 보냈어요.`;
    else if (status === 'live' || (status === 'fix' && ad.done)) info.textContent = '아직 결과 메일을 보내지 않았어요.';
    item.append(actions, info, view);
    return item;
  }

  document.querySelectorAll('[data-ad]').forEach(b => b.addEventListener('click', () => {
    adFilter = b.dataset.ad;
    document.querySelectorAll('[data-ad]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    drawAds();
  }));
  $('mailAuto').addEventListener('click', async () => {
    adMail.auto = !adMail.auto;
    drawAds();
    await api('/admin/partner/mail', { method: 'POST', body: JSON.stringify({ auto: adMail.auto }) }).catch(() => { adMail.auto = !adMail.auto; drawAds(); });
  });

  function kpisFromInquiries() {
    if (!data) return;
    const open = inquiries.filter(i => i.status === 'new').length;
    data.inquiries = [{ status: 'new', n: open }, { status: 'done', n: inquiries.length - open }];
    kpis();
  }

  async function kbInfo() {
    const info = $('kbInfo');
    let current = null;
    try { current = await (await fetch(`/assistant/kb.json?t=${Date.now()}`)).json(); } catch {}
    const kb = data?.kb;
    const parts = [];
    if (current) parts.push(`사이트 지식 ${num(current.docs.length)}개 (버전 ${current.v})`);
    parts.push(kb ? `의미 검색 색인 ${num(kb.count)}개 · ${when(kb.at)} (버전 ${kb.version || '?'})` : '의미 검색 색인이 아직 없어요');
    if (current && kb && current.v === kb.version) parts.push('최신 상태예요');
    else if (current) parts.push('새 버전을 색인해 주세요');
    info.textContent = parts.join(' · ');
    return current;
  }

  $('reindex').addEventListener('click', async () => {
    const btn = $('reindex');
    const bar = $('kbProgress');
    btn.disabled = true;
    bar.hidden = false;
    const fill = bar.querySelector('span');
    try {
      const kb = await (await fetch(`/assistant/kb.json?t=${Date.now()}`)).json();
      const docs = kb.docs;
      for (let i = 0; i < docs.length; i += 25) {
        await api('/admin/reindex', { method: 'POST', body: JSON.stringify({ items: docs.slice(i, i + 25) }) });
        fill.style.width = `${Math.round(Math.min(docs.length, i + 25) / docs.length * 100)}%`;
        $('kbInfo').textContent = `색인하는 중… ${Math.min(docs.length, i + 25)} / ${docs.length}`;
      }
      const done = await api('/admin/reindex', { method: 'POST', body: JSON.stringify({ finish: docs.map(d => d.id), version: kb.v }) });
      data.kb = { count: done.count, at: done.at, version: done.version };
      await kbInfo();
    } catch (error) {
      $('kbInfo').textContent = `색인하지 못했어요: ${error.message}`;
    } finally {
      btn.disabled = false;
      setTimeout(() => { bar.hidden = true; fill.style.width = '0'; }, 800);
    }
  });

  async function load() {
    $('refresh').disabled = true;
    try {
      const [summary, inq] = await Promise.all([api(`/admin/summary?days=${days}`), api('/admin/inquiries'), loadAds()]);
      data = summary;
      inquiries = inq.items;
      kpis();
      chart();
      lists();
      chats();
      inquiryList();
      kbInfo();
    } catch (error) {
      if (error.message !== 'unauthorized') $('kbInfo').textContent = `불러오지 못했어요: ${error.message}`;
    } finally {
      $('refresh').disabled = false;
    }
  }

  function show() {
    $('login').hidden = true;
    $('dash').hidden = false;
    load();
  }

  $('period').addEventListener('click', event => {
    const b = event.target.closest('[data-days]');
    if (!b) return;
    days = Number(b.dataset.days);
    $('period').querySelectorAll('[data-days]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    load();
  });
  document.querySelectorAll('[data-filter]').forEach(b => b.addEventListener('click', () => {
    chatFilter = b.dataset.filter;
    document.querySelectorAll('[data-filter]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    chats();
  }));
  document.querySelectorAll('[data-inq]').forEach(b => b.addEventListener('click', () => {
    inqFilter = b.dataset.inq;
    document.querySelectorAll('[data-inq]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    inquiryList();
  }));
  $('refresh').addEventListener('click', load);
  $('logout').addEventListener('click', () => logout('로그아웃했어요.'));

  if (token) show();
  else $('pin').focus();
})();
