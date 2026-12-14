// 11단계 오프라인 안내용 서비스 워커.
// 안내 화면(offline.html)과 아이콘만 저장합니다. /api 자료·토큰·기기 키는 저장하지도 가로채지도 않습니다.
const CACHE = 'byte-back-offline-v1';
const OFFLINE_FILES = ['/offline.html', '/icon-192.png'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(OFFLINE_FILES)));
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.mode !== 'navigate') return; // 페이지 이동만 다룹니다. API 요청은 그대로 서버로 갑니다.
  event.respondWith(fetch(request).catch(() => caches.match('/offline.html')));
});
