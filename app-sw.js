importScripts('./neis-common.js');

// 오프라인: 계산기 페이지와 안내 화면을 미리 담아 두고, 인터넷이 끊기면 담아 둔 화면을 보여 준다(앱으로 감싸도 공룡 화면이 안 뜨게).
// 페이지는 늘 네트워크 먼저라 배포하면 바로 새 화면이 나온다. 다만 2초 안에 답이 없거나 서버가 오류를 내면 담아 둔 화면을 먼저 보여 준다.
// ?v=가 붙은 공용 파일은 버전이 바뀌면 주소가 달라지므로 캐시 먼저.
// 이 파일을 바꾸면 CACHE 이름도 바꾼다(옛 캐시는 activate에서 지운다).
const CACHE = 'app-20261224';
const PAGES = ['/', '/target-score/', '/rank/', '/suneung/', '/gpa/', '/gpa-converter/', '/offline.html'];
const SLOW = 2000;

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(fill().catch(() => {}));
});

// 페이지가 쓰는 ?v= 파일까지 담는다. 화면만 있고 CSS·JS가 없으면 연결이 나쁠 때 빈 화면이 된다.
async function fill() {
  const cache = await caches.open(CACHE);
  await cache.addAll(PAGES);
  const files = new Set();
  for (const page of PAGES) {
    const html = await (await cache.match(page)).text();
    for (const [, file] of html.matchAll(/(?:href|src)="([^":]+\?v=\w+)"/g)) files.add(new URL(file, location.origin + page).href);
  }
  await cache.addAll([...files]);
}

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key))))
    .then(() => self.registration.navigationPreload?.enable()) // 이 파일이 깨어나는 동안 페이지 요청을 먼저 보낸다
    .then(() => self.clients.claim()));
});

const keep = (request, response) => {
  if (response.ok && response.type === 'basic') {
    const copy = response.clone();
    caches.open(CACHE).then(cache => cache.put(request, copy));
  }
  return response;
};

async function openPage(event) {
  const { request } = event;
  const fresh = (async () => keep(request, await event.preloadResponse || await fetch(request)))();
  event.waitUntil(fresh.catch(() => {})); // 담아 둔 화면을 먼저 보여 줘도 새 화면은 받아서 다음에 쓴다
  const saved = () => caches.match(request, { ignoreSearch: true });
  const good = fresh.then(response => response.status < 500 && response.status !== 429 ? response : Promise.reject());
  const late = new Promise(done => setTimeout(done, SLOW)).then(saved).then(hit => hit || good);
  try {
    return await Promise.race([good, late]);
  } catch {
    return await saved() || fresh.catch(() => caches.match('/offline.html'));
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/admin')) return;
  if (request.mode === 'navigate') {
    event.respondWith(openPage(event));
    return;
  }
  if (url.search.includes('v=')) {
    event.respondWith(caches.match(request).then(hit => hit || fetch(request).then(response => keep(request, response))));
  }
});

self.addEventListener('push', (event) => {
  event.waitUntil(handlePush());
});

async function handlePush() {
  const school = await loadNotifySchool();
  if (!school) return;
  const today = new Date();
  const { slots } = await fetchNeisMeal(school, neisYmd(today)).catch(() => ({ slots: [] }));
  const lunch = slots.find(s => s.code === '2');
  const title = lunch && lunch.items.length
    ? `오늘 중식: ${lunch.items.slice(0, 3).join(', ')}`
    : '오늘 급식 정보를 확인해보세요';
  await self.registration.showNotification(title, {
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    data: { url: '/todayfood/' }
  });
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(clients.openWindow(event.notification.data.url));
});
