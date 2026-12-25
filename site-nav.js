// 모든 페이지 공통: 테마, 내비게이션 바(휴대폰 하단·크기 변화, 도구 메뉴, 실시간 결과), 유리 굴절, 서비스워커, 계산기 입력 보조, 모션, 되돌리기 알림
(function () {
  const root = document.documentElement;
  const PAPER = { light: '#F5F5F7', dark: '#000000' };
  const media = matchMedia('(prefers-color-scheme: dark)');

  // 옛 주소(naver1.cloud) 안내 페이지가 #move=로 넘긴 저장값(저장값은 주소마다 따로라 그냥 옮기면 사라진다).
  // 남이 만든 링크로 apiBase 같은 값을 못 바꾸게: 옛 주소에서 온 것만, 정해 둔 키만, 여기 값이 없을 때만 넣는다.
  const MOVED_KEYS = ['scoreCalc', 'targetCalc', 'gpaRows', 'gpaScale', 'rankRows', 'rankSystem', 'suneungCalc',
    'neisSchool', 'neisClass', 'neisTimetableMode', 'campus', 'mealMode', 'theme'];
  // 옛 주소는 301로 보내며 #from-naver1을 붙인다(old-domain/). 저장값은 옛 주소에만 있으니 그쪽 /move/에 한 번 다녀온다.
  // 다녀오는 사이 이 페이지가 기본값을 저장할 수 있어, 떠날 때 비어 있던 키를 적어 두고 돌아오면 그 키는 덮어쓴다.
  if (location.hash === '#from-naver1') {
    const empty = MOVED_KEYS.filter(key => { try { return localStorage.getItem(key) === null; } catch { return false; } });
    try { sessionStorage.setItem('movedEmpty', JSON.stringify(empty)); } catch {}
    location.replace('https://naver1.cloud/move/?to=' + encodeURIComponent(location.pathname + location.search));
    return;
  }
  const fromOldSite = /^https:\/\/naver1\.cloud\//.test(document.referrer);
  let movedData = false, movedEmpty = null;
  if (fromOldSite) try { movedEmpty = JSON.parse(sessionStorage.getItem('movedEmpty')); sessionStorage.removeItem('movedEmpty'); } catch {}
  if (location.hash.startsWith('#move=')) {
    if (fromOldSite) try {
      const data = JSON.parse(decodeURIComponent(location.hash.slice(6)));
      for (const key of MOVED_KEYS) {
        const open = Array.isArray(movedEmpty) ? movedEmpty.includes(key) : localStorage.getItem(key) === null;
        if (typeof data[key] === 'string' && open) { localStorage.setItem(key, data[key]); movedData = true; }
      }
    } catch {}
    history.replaceState(null, '', location.pathname + location.search);
  }

  // 방문 통계(관리자 대시보드): 쿠키·IP 없이 경로와 유입 사이트만 보낸다. 로봇은 서버가 거른다.
  let apiBase = null;
  try { apiBase = localStorage.getItem('apiBase'); } catch {}
  const API = window.SITE_API = apiBase || 'https://seongjeok-feedback-api.smilepea.workers.dev';
  // 브라우저에서 '추적 안 함'이나 GPC를 켰거나, 내 컴퓨터·같은 와이파이에서 띄운 미리보기면 보내지 않는다.
  const local = location.protocol === 'file:' || /^(localhost|127\.|10\.|192\.168\.|\[::1\])/.test(location.hostname);
  const optOut = navigator.globalPrivacyControl === true || navigator.doNotTrack === '1' || local;

  // 외부 분석(구글 애널리틱스 4·네이버 애널리틱스): ID가 비어 있으면 아무것도 불러오지 않는다.
  // 켤 때는 ID와 함께 개인정보처리방침(수집 항목·국외 이전·거부 방법)과 AI 도우미 쿠키 답변을 고친다(docs/seo/playbook.md).
  // 켜기 전에 feat/seo-ga4 브랜치(개인정보처리방침, 학교 정보가 담긴 주소·제목 정리, 끄기 버튼)를 먼저 합친다. docs/seo/playbook.md 11장.
  const GA4_ID = '', NAVER_WA = '';
  const EXPERIMENTS = { cta: ['a', 'b'] }; // 화면 실험: 이름 → 변형 목록
  const analytics = !optOut && !location.pathname.startsWith('/admin');
  const ga = analytics && Boolean(GA4_ID);
  const gtag = function () { window.dataLayer.push(arguments); };
  window.gaEvent = (name, params = {}) => { if (ga) gtag('event', name, params); };
  // A/B: 기기마다 변형 하나를 고정해 <html data-ab-이름>에 적는다. 화면 차이는 CSS가 맡아 깜박임이 없다.
  window.ab = name => {
    const options = EXPERIMENTS[name] || ['a', 'b'];
    let variant = null;
    try { variant = localStorage.getItem(`ab-${name}`); } catch {}
    if (!options.includes(variant)) {
      variant = options[Math.floor(Math.random() * options.length)];
      try { localStorage.setItem(`ab-${name}`, variant); } catch {}
    }
    root.setAttribute(`data-ab-${name}`, variant);
    return variant;
  };
  const variants = Object.fromEntries(Object.keys(EXPERIMENTS).map(name => [`ab_${name}`, window.ab(name)]));
  if (ga) {
    window.dataLayer = window.dataLayer || [];
    gtag('js', new Date());
    gtag('set', 'user_properties', variants);
    gtag('config', GA4_ID, { allow_google_signals: false, allow_ad_personalization_signals: false });
  }
  if (analytics && (GA4_ID || NAVER_WA)) {
    // 첫 화면을 그린 뒤 한가할 때 불러온다.
    const load = (src, onload) => { const script = document.createElement('script'); script.async = true; script.src = src; script.onload = onload; document.head.append(script); };
    addEventListener('load', () => (window.requestIdleCallback || (fn => setTimeout(fn, 2000)))(() => {
      if (GA4_ID) load(`https://www.googletagmanager.com/gtag/js?id=${GA4_ID}`);
      if (NAVER_WA) load('https://wcs.naver.net/wcslog.js', () => { window.wcs_add = window.wcs_add || {}; window.wcs_add.wa = NAVER_WA; window.wcs_do?.(); });
    }));
  }
  document.addEventListener('click', event => {
    if (event.target.closest?.('[data-cta]')) window.gaEvent('cta_click', { variant: root.getAttribute('data-ab-cta'), page: location.pathname });
  });

  window.track = data => {
    // GA4에는 종류만 보낸다. AI 질문 내용은 보내지 않는다.
    if (data.type === 'calc') window.gaEvent('calculate', { tool: location.pathname });
    if (data.type === 'chat') window.gaEvent('ai_question', { route: data.route });
    if (optOut) return;
    try { navigator.sendBeacon(`${API}/t`, JSON.stringify({ path: location.pathname, ...data })); } catch {}
  };
  if (!location.pathname.startsWith('/admin')) window.track({ type: 'view', ref: document.referrer });
  // 계산 완료는 사용자가 직접 입력한 뒤 결과가 처음 나올 때 한 번만 센다(저장된 값을 불러온 건 빼고).
  let typed = false, counted = false;
  document.addEventListener('input', () => { typed = true; }, true);

  function savedTheme() { try { return localStorage.getItem('theme'); } catch { return null; } }
  function currentTheme() { return root.dataset.theme || (media.matches ? 'dark' : 'light'); }
  function applyTheme(theme) {
    if (theme === 'light' || theme === 'dark') root.dataset.theme = theme;
    document.querySelectorAll('meta[name="theme-color"]').forEach(meta => meta.setAttribute('content', PAPER[currentTheme()]));
    document.querySelector('.theme-toggle')?.setAttribute('aria-pressed', String(currentTheme() === 'dark'));
  }
  applyTheme(savedTheme());

  // 아이폰 사파리는 touchstart를 듣는 곳이 있어야 누르는 동안 :active 모양을 보여 준다
  document.addEventListener('touchstart', () => {}, { passive: true });

  function setupThemeToggle() {
    const button = document.querySelector('.theme-toggle');
    if (!button) return;
    applyTheme(savedTheme());
    button.addEventListener('click', () => {
      const next = currentTheme() === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem('theme', next); } catch {}
      applyTheme(next);
    });
    media.addEventListener('change', () => applyTheme(savedTheme()));
  }

  // 도구 메뉴: 휴대폰은 하단 바 위로 열리는 시트(데스크톱은 CSS가 상단 링크로 펼친다).
  // 바 가운데는 결과가 있으면 결과 카드로 가고, 없으면(현재 도구명) 메뉴를 연다.
  function setupToolMenu() {
    const bar = document.querySelector('.appbar-inner');
    const button = bar?.querySelector('.tool-menu-btn');
    if (!button) return;
    const main = bar.querySelector('.bar-main');
    const setOpen = open => {
      bar.dataset.menu = open ? 'open' : 'closed';
      button.setAttribute('aria-expanded', String(open));
      if (open) bar.dataset.mini = 'false';
    };
    const toggle = () => setOpen(button.getAttribute('aria-expanded') !== 'true');
    button.addEventListener('click', toggle);
    if (main && !main.hasAttribute('aria-label')) main.setAttribute('aria-label', `도구 메뉴, 현재 ${main.dataset.label}`);
    main?.addEventListener('click', () => {
      if (!main.classList.contains('has-result')) return toggle();
      setOpen(false);
      document.querySelector('.result-card')?.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'start' });
    });
    document.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || button.getAttribute('aria-expanded') !== 'true') return;
      setOpen(false);
      button.focus();
    });
    document.addEventListener('click', event => { if (!bar.contains(event.target)) setOpen(false); });
    addEventListener('pageshow', () => setOpen(false));
  }

  // 휴대폰 하단 바 크기: 아래로 스크롤하거나 입력 중이면 작은 알약, 위로 스크롤하거나 맨 위면 원래 크기.
  // 작은 상태에서 누르면 커진다. 결과가 떠 있으면 그 탭으로 결과 카드까지 바로 간다(두 번 누를 필요 없게).
  function setupBarSize() {
    const bar = document.querySelector('.appbar-inner');
    if (!bar) return;
    const phone = matchMedia('(max-width: 959px)');
    const isField = el => el?.matches?.('.page input, .page select, .page textarea');
    let lastY = scrollY, typing = false;
    const setMini = mini => { bar.dataset.mini = String(mini && bar.dataset.menu !== 'open'); };
    addEventListener('scroll', () => {
      if (!phone.matches) return;
      const y = scrollY, dy = y - lastY;
      if (y < 24) { lastY = y; setMini(typing); return; }
      if (Math.abs(dy) < 10) return;
      lastY = y;
      setMini(typing || dy > 0);
    }, { passive: true });
    document.addEventListener('focusin', event => {
      if (!phone.matches || !isField(event.target)) return;
      typing = true;
      setMini(true);
    });
    // 칸 사이를 옮겨 다닐 때 깜빡이지 않게, 입력칸을 완전히 떠난 뒤에만 되돌린다.
    document.addEventListener('focusout', event => {
      if (!isField(event.target)) return;
      typing = false;
      setTimeout(() => { if (!typing && !isField(document.activeElement)) setMini(false); }, 250);
    });
    bar.addEventListener('click', event => {
      if (bar.dataset.mini !== 'true') return;
      event.preventDefault();
      event.stopPropagation();
      setMini(false);
      if (bar.querySelector('.bar-main')?.classList.contains('has-result')) {
        document.querySelector('.result-card')?.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'start' });
      }
    }, true);
  }

  // 계산기 입력 보조: 포커스 시 전체 선택, Enter로 다음 칸, blur 시 범위 보정
  document.addEventListener('focusin', event => {
    const input = event.target;
    // select()는 그 칸으로 포커스를 다시 가져온다. 그사이 다음 칸으로 넘어갔으면 되돌리지 않는다.
    if (input.matches?.('.calc input[type="number"]')) setTimeout(() => { if (document.activeElement === input) input.select(); }, 0);
  });
  document.addEventListener('keydown', event => {
    const input = event.target;
    // 한글 조합을 확정하는 Enter는 칸 이동으로 쓰지 않는다.
    if (event.key !== 'Enter' || event.isComposing || event.keyCode === 229 || !input.matches?.('.calc input')) return;
    event.preventDefault();
    const fields = [...input.closest('.calc').querySelectorAll('input, select')].filter(field => !field.disabled && field.offsetParent !== null);
    const next = fields[fields.indexOf(input) + 1];
    if (next) next.focus(); else input.blur();
  });
  // 파이어폭스는 숫자 칸에 글자도 넣어 준다. 크롬처럼 처음부터 막는다(칸에는 보이는데 계산에서는 빠지는 일이 없게).
  document.addEventListener('beforeinput', event => {
    if (event.data && /[^\d.eE+-]/.test(event.data) && event.target.matches?.('input[type="number"]')) event.preventDefault();
  });
  // PC에서 숫자 칸을 누른 채 화면을 내리면 휠이 점수를 바꾼다. 칸에서 빠져나와 화면만 내려가게 한다.
  document.addEventListener('wheel', event => {
    if (event.target === document.activeElement && event.target.type === 'number') event.target.blur();
  }, { passive: true, capture: true });
  // 범위 보정은 말없이 하지 않는다: 105가 조용히 100이 되면 결과가 실제보다 높게 나와도 모른다.
  // 받침 있으면 '을'·'으로'. 숫자는 끝자리 읽는 소리로 고른다(0 영·3 삼·6 육만 받침, 1·7·8은 ㄹ이라 '로').
  const objectJosa = word => ((word.charCodeAt(word.length - 1) - 0xAC00) % 28 > 0 ? '을' : '를');
  const toJosa = text => (/[036]$/.test(text) ? '으로' : '로');
  document.addEventListener('focusout', event => {
    const input = event.target;
    if (!input.matches?.('input[type="number"]') || input.value === '' || !Number.isFinite(input.valueAsNumber)) return;
    const min = input.min === '' ? -Infinity : Number(input.min);
    const max = input.max === '' ? Infinity : Number(input.max);
    const clamped = Math.min(max, Math.max(min, input.valueAsNumber));
    if (clamped === input.valueAsNumber) return;
    input.value = String(clamped);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    const name = input.getAttribute('aria-label') || input.labels?.[0]?.textContent.trim() || '입력값';
    const range = Number.isFinite(min) && Number.isFinite(max) ? `${min}~${max}까지만` : Number.isFinite(max) ? `${max} 이하만` : `${min} 이상만`;
    window.showToast(`${name}${objectJosa(name)} ${input.value}${toJosa(input.value)} 바꿨어요. ${range} 넣을 수 있어요.`, { ms: 6000 });
  });

  // 유리 가장자리 굴절: 가장자리 띠에서 뒤 화면이 휘어 보이게 요소 크기에 맞춘 SVG 변위 필터를 만든다.
  // backdrop-filter에 SVG 필터를 거는 건 크로미움만 되므로 거기서만 켠다. 나머지는 CSS의 흐림 유리로 남는다.
  // 휴대폰 폭에서는 끈다: 바가 스크롤·입력마다 크기를 바꿔 매 프레임 변위 지도를 다시 그리느라 입력과 스크롤이 버벅인다.
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const canLens = 'ResizeObserver' in window && !!navigator.userAgentData?.brands?.some(brand => brand.brand === 'Chromium')
    && !matchMedia('(max-width: 959px)').matches;
  let lensDefs = null, lensCount = 0;
  // 가운데는 128(변위 없음), 가장자리로 갈수록 0·255로 기울어 바깥쪽을 끌어온다. R은 가로, G는 세로.
  const edgeMap = (w, h, axis, band) => {
    const t = Math.min(band / (axis === 'x' ? w : h), .45).toFixed(4);
    const [mid, end, dir] = axis === 'x' ? ['#800000', '#f00', ''] : ['#008000', '#0f0', ' x2="0" y2="1"'];
    return 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="${SVG_NS}" width="${w}" height="${h}"><linearGradient id="g"${dir}><stop offset="0" stop-color="#000"/><stop offset="${t}" stop-color="${mid}"/><stop offset="${1 - t}" stop-color="${mid}"/><stop offset="1" stop-color="${end}"/></linearGradient><rect width="${w}" height="${h}" fill="url(#g)"/></svg>`);
  };
  function lens(el, band = 16, strength = 34) {
    if (!canLens || !el) return;
    if (!lensDefs) {
      lensDefs = document.createElementNS(SVG_NS, 'svg');
      lensDefs.setAttribute('aria-hidden', 'true');
      lensDefs.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
      document.body.append(lensDefs);
    }
    const filter = document.createElementNS(SVG_NS, 'filter');
    filter.id = `glass-lens-${++lensCount}`;
    for (const [name, value] of Object.entries({ x: 0, y: 0, filterUnits: 'userSpaceOnUse', primitiveUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB' })) filter.setAttribute(name, value);
    filter.innerHTML = `<feImage result="x" preserveAspectRatio="none"/><feImage result="y" preserveAspectRatio="none"/><feComposite in="x" in2="y" operator="arithmetic" k2="1" k3="1" result="map"/><feDisplacementMap in="SourceGraphic" in2="map" scale="${strength}" xChannelSelector="R" yChannelSelector="G"/>`;
    lensDefs.append(filter);
    const [mapX, mapY] = filter.querySelectorAll('feImage');
    const draw = () => {
      const w = Math.round(el.offsetWidth), h = Math.round(el.offsetHeight);
      if (!w || !h) return;
      for (const node of [filter, mapX, mapY]) { node.setAttribute('width', w); node.setAttribute('height', h); }
      // 화면 폭을 꽉 채운 바(데스크톱)는 좌우 끝이 화면 끝이라 세로 방향만 굴절시킨다(스크롤바 폭은 빼고 잰다).
      mapX.setAttribute('href', edgeMap(w, h, 'x', w >= document.documentElement.clientWidth - 2 ? 0 : band));
      mapY.setAttribute('href', edgeMap(w, h, 'y', band));
    };
    draw();
    new ResizeObserver(draw).observe(el);
    el.style.setProperty('--lens', `url(#${filter.id})`);
  }

  // 바 가운데: 결과가 없으면 현재 도구명, 있으면 결과 라벨과 값. "값 · 등급"이면 등급을 원 배지로 보여 준다.
  // 스크린리더에는 입력이 멈춘 뒤 한 번만 읽힌다.
  let live = null, liveTimer = 0;
  window.setMiniResult = text => {
    if (text && typed && !counted) { counted = true; window.track({ type: 'calc' }); }
    const main = document.querySelector('.bar-main');
    if (main) {
      const [value, ...rest] = text.split(' · ');
      const label = text ? document.querySelector('.result-card .result-label')?.textContent || '결과' : main.dataset.label;
      const badge = main.querySelector('.bar-badge');
      main.classList.toggle('has-result', Boolean(text));
      main.querySelector('.bar-label').textContent = label;
      main.querySelector('.bar-value').textContent = text ? value : '';
      badge.textContent = rest.join(' · ');
      badge.hidden = !rest.length;
      main.setAttribute('aria-label', text ? `결과 보기: ${label} ${text}` : `도구 메뉴, 현재 ${label}`);
    }
    if (!live) {
      live = make('p', 'sr-only');
      live.setAttribute('aria-live', 'polite');
      document.body.append(live);
    }
    clearTimeout(liveTimer);
    liveTimer = setTimeout(() => { live.textContent = text; }, 600);
  };

  const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const make = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  };

  // 결과 숫자를 슬롯머신처럼 굴린다. 보이지 않는 원문이 너비·기준선을, 롤 레이어가 움직임을, sr-only가 읽기를 맡는다.
  window.rollNumber = (el, text) => {
    if (el.dataset.value === text) return;
    el.dataset.value = text;
    const shape = text.replace(/\d/g, '0');
    let roll = el.querySelector(':scope > .roll');
    if (!roll || roll.dataset.shape !== shape) {
      roll = make('span', 'roll');
      roll.dataset.shape = shape;
      const ghost = make('span', 'roll-ghost');
      const layer = make('span', 'roll-layer');
      ghost.setAttribute('aria-hidden', 'true');
      layer.setAttribute('aria-hidden', 'true');
      let column = 0;
      for (const ch of text) {
        if (!/\d/.test(ch)) { layer.append(make('span', 'roll-char', ch)); continue; }
        const strip = make('span', 'roll-strip');
        strip.style.setProperty('--i', column++);
        strip.append(...[...'0123456789'].map(digit => make('span', '', digit)));
        const col = make('span', 'roll-col');
        col.append(strip);
        layer.append(col);
      }
      roll.append(ghost, layer, make('span', 'sr-only'));
      el.replaceChildren(roll);
      void roll.offsetWidth; // 새 띠는 0에서 굴러 들어오도록 첫 위치를 확정한다
    }
    roll.querySelector('.roll-ghost').textContent = text;
    roll.querySelector('.sr-only').textContent = text;
    const digits = [...text].filter(ch => /\d/.test(ch));
    roll.querySelectorAll('.roll-strip').forEach((strip, i) => { strip.style.transform = `translateY(calc(var(--roll-h) * -${digits[i]}))`; });
  };

  window.stampIn = el => {
    el.classList.remove('is-stamp');
    void el.offsetWidth;
    el.classList.add('is-stamp');
  };

  // 결과 옆 빨간 인주 스티커. 빈 문자열이면 숨긴다.
  window.setSticker = (card, text, animate) => {
    let sticker = card.querySelector('.sticker');
    if (!text) { if (sticker) sticker.hidden = true; return; }
    if (!sticker) {
      sticker = make('span', 'sticker');
      sticker.setAttribute('aria-hidden', 'true');
      card.querySelector('.result-main').append(sticker);
    }
    const changed = sticker.hidden || sticker.textContent !== text;
    sticker.textContent = text;
    sticker.hidden = false;
    if (animate && changed) stampIn(sticker);
  };

  // 달성 여부를 받아 0.6초 동안 유지될 때만 스티커·축하를 바꾼다. 입력 도중 잠깐 A를 벗어났다 돌아와도 다시 터지지 않는다.
  window.achievement = (card, text) => {
    let settled = null, timer = 0;
    return achieved => {
      clearTimeout(timer);
      if (settled === null) { settled = achieved; setSticker(card, achieved ? text : '', false); return; }
      timer = setTimeout(() => {
        if (achieved === settled) return;
        settled = achieved;
        setSticker(card, achieved ? text : '', true);
        if (achieved) celebrate(card);
      }, 600);
    };
  };

  const CONFETTI = ['--c1', '--c2', '--c3', '--c4', '--c5', '--c6'];
  window.celebrate = card => {
    if (reduceMotion()) return;
    navigator.vibrate?.(18);
    const box = (card.querySelector('.result-main') || card).getBoundingClientRect();
    const colors = getComputedStyle(document.documentElement);
    const layer = make('div', 'confetti');
    layer.setAttribute('aria-hidden', 'true');
    const x0 = box.left + box.width / 2, y0 = box.top + box.height / 2;
    let longest = 0;
    for (let i = 0; i < 26; i++) {
      const piece = make('i');
      Object.assign(piece.style, {
        left: `${x0}px`, top: `${y0}px`,
        width: `${6 + Math.random() * 6}px`, height: `${8 + Math.random() * 10}px`,
        background: colors.getPropertyValue(CONFETTI[i % CONFETTI.length]).trim(),
        borderRadius: i % 5 === 0 ? '50%' : '2px'
      });
      layer.append(piece);
      const angle = (-165 + Math.random() * 150) * Math.PI / 180;
      const dist = 90 + Math.random() * 130;
      const dx = Math.cos(angle) * dist, dy = Math.sin(angle) * dist;
      const spin = (Math.random() - .5) * 900;
      const duration = 1100 + Math.random() * 450;
      longest = Math.max(longest, duration);
      piece.animate([
        { transform: 'translate(-50%, -50%) rotate(0deg)', opacity: 1 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) rotate(${spin / 2}deg)`, opacity: 1, offset: .45 },
        { transform: `translate(calc(-50% + ${dx * 1.25}px), calc(-50% + ${dy + 260}px)) rotate(${spin}deg)`, opacity: 0 }
      ], { duration, easing: 'cubic-bezier(.2, .7, .3, 1)', fill: 'forwards' });
    }
    document.body.append(layer);
    setTimeout(() => layer.remove(), longest + 120);
  };

  // 되돌리기 알림: 한 번에 하나, 화면 위쪽, 5초 뒤 사라진다. 포커스나 마우스가 머무는 동안은 기다린다.
  let toast = null, toastTimer = 0, toastMs = 5000;
  const hideToast = () => toast.classList.remove('is-shown');
  const holdToast = () => clearTimeout(toastTimer);
  const releaseToast = () => { clearTimeout(toastTimer); toastTimer = setTimeout(hideToast, toastMs); };
  window.showToast = (message, { action, onAction, ms = 5000 } = {}) => {
    toastMs = ms;
    if (!toast) {
      toast = make('div', 'toast glass');
      toast.setAttribute('role', 'status');
      toast.addEventListener('focusin', holdToast);
      toast.addEventListener('mouseenter', holdToast);
      toast.addEventListener('focusout', releaseToast);
      toast.addEventListener('mouseleave', releaseToast);
      document.body.append(toast);
    }
    clearTimeout(toastTimer);
    toast.replaceChildren(make('span', '', message));
    if (action) {
      const button = make('button', '', action);
      button.type = 'button';
      // 사라지는 동안 두 번 눌려도 한 번만 실행한다(되돌리기가 두 번 돌면 다른 데이터를 지운다)
      button.addEventListener('click', () => { hideToast(); onAction(); }, { once: true });
      toast.append(button);
    }
    toast.classList.add('is-shown');
    releaseToast();
  };

  if (fromOldSite) {
    addEventListener('DOMContentLoaded', () => window.showToast(
      `주소가 gradecal.kr로 바뀌었어요.${movedData ? ' 저장한 성적도 옮겨 왔어요.' : ''} 즐겨찾기를 새 주소로 바꿔 주세요.`, { ms: 12000 }));
  }


  if ('serviceWorker' in navigator) {
    addEventListener('load', () => navigator.serviceWorker.register('/app-sw.js').catch(() => {}));
  }

  // 길찾기(휴대폰): 제목 아래에 같은 묶음(계산기 6개, 급식·시간표 2개)만 글자로 보여 준다. 목록은 내비게이션에서 가져온다.
  // 하단 바 뒤로 결과 카드가 지나갈 때만 유리를 더 흐리게 한다. 화면 아래 16%(바가 떠 있는 띠)만 지켜본다.
  // 비율로 잡아 두면 주소창이 숨었다 나타나 화면 높이가 바뀌어도 다시 만들 필요가 없다.
  function setupBarGlass() {
    const bar = document.querySelector('.appbar-inner');
    const card = document.querySelector('.result-card');
    if (!bar || !card || !('IntersectionObserver' in window)) return;
    new IntersectionObserver(entries => {
      bar.dataset.over = entries[entries.length - 1].isIntersecting ? 'busy' : '';
    }, { rootMargin: '-84% 0px 0px 0px' }).observe(card);
  }

  // 앱 알리기: 안드로이드 브라우저에서 앱(TWA) 밖일 때만 페이지 끝에 'Google Play에서 설치' 카드. 닫으면 다시 안 띄운다.
  // 출시 전에는 PLAY_ID를 비워 두고, 출시하면 패키지 이름을 넣는다. referrer의 utm 값은 Play Console 획득 보고서에 잡힌다.
  const PLAY_ID = '';
  function setupAppPromo() {
    const main = document.querySelector('main.page');
    if (!PLAY_ID || !main || !/Android/i.test(navigator.userAgent)) return;
    let inApp = document.referrer.startsWith('android-app://') || matchMedia('(display-mode: standalone)').matches;
    try {
      if (inApp) sessionStorage.setItem('inApp', '1');
      if (inApp || sessionStorage.getItem('inApp') === '1' || localStorage.getItem('appPromo') === 'closed') return;
    } catch { if (inApp) return; }
    const card = make('aside', 'app-promo');
    card.setAttribute('aria-label', '안드로이드 앱');
    card.innerHTML = `<img src="/icon-192.png" alt="" width="40" height="40"><span><b>성적계산기 앱</b><small>홈 화면에서 바로, 급식 알림까지</small></span>`
      + `<a class="btn btn-sm" href="https://play.google.com/store/apps/details?id=${PLAY_ID}&referrer=utm_source%3Dgradecal.kr%26utm_medium%3Dsite%26utm_campaign%3Dpromo">설치</a>`
      + '<button type="button" class="app-promo-close" aria-label="앱 안내 닫기">×</button>';
    card.querySelector('.app-promo-close').addEventListener('click', () => {
      card.remove();
      try { localStorage.setItem('appPromo', 'closed'); } catch {}
    });
    main.append(card);
  }

  function init() { setupThemeToggle(); setupToolMenu(); setupBarSize(); setupBarGlass(); setupAppPromo(); lens(document.querySelector('.appbar-inner'), 14, 30); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
