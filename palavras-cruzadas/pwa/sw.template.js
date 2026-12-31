/* Service worker do Entrelinhas. Os dois marcadores abaixo são preenchidos no build. */
const VERSAO = '__VERSAO__';
const ARQUIVOS = ['__PRECACHE__'];
const PREFIXO = 'entrelinhas-';
const CACHE = PREFIXO + VERSAO;

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) =>
      // cache: 'reload' ignora o cache HTTP, para nunca guardar arquivo velho na versão nova.
      c.addAll(ARQUIVOS.map((u) => new Request(u, { cache: 'reload' }))),
    ),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((ks) =>
        Promise.all(ks.filter((k) => k.startsWith(PREFIXO) && k !== CACHE).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (e) => {
  if (e.data === 'ATIVAR_AGORA') self.skipWaiting();
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  e.respondWith(
    caches.open(CACHE).then(async (c) => {
      // Toda navegação recebe o app: HTML e assets sempre da mesma versão.
      const guardado =
        request.mode === 'navigate'
          ? await c.match('./')
          : await c.match(request, { ignoreSearch: true, ignoreVary: true });
      return guardado || fetch(request);
    }),
  );
});
