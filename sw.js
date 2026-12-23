// ============================================
// Millenna Letícia — Service Worker (cache offline)
// ============================================
//
// Estratégias:
//  - HTML / CSS / JS / manifest : REDE PRIMEIRO, cache como fallback offline.
//    O visitante sempre recebe a versão publicada mais recente (antes era cache-first e
//    ficava preso na versão antiga até alguém lembrar de incrementar o CACHE_NAME).
//  - Imagens e fontes           : STALE-WHILE-REVALIDATE (rápido e se atualiza sozinho em
//    segundo plano — trocar uma foto por outra de mesmo nome passa a refletir na visita seguinte).
//  - Vídeos / requisições Range : nunca passam pelo cache (o Safari quebra a reprodução se um
//    pedido Range receber uma resposta 200 completa do SW, e vídeos são pesados demais para cachear).
//
// Ao alterar a LISTA de arquivos pré-cacheados, incremente VERSION.

const VERSION = 'v9';
const CORE_CACHE = `millenna-core-${VERSION}`;
const RUNTIME_CACHE = `millenna-runtime-${VERSION}`;

// Apenas o essencial para abrir o site offline.
const CORE_ASSETS = [
    './',
    './index.html',
    './styles.css',
    './script.js',
    './site.webmanifest',
    './favicon.svg',
    './assets/fonts/playfair-display-latin.woff2',
    './assets/fonts/playfair-display-italic-latin.woff2',
    './assets/fonts/plus-jakarta-sans-latin.woff2',
    './assets/vendor/gsap/gsap.min.js',
    './assets/vendor/gsap/ScrollTrigger.min.js',
    './assets/images/millenna.webp',
    './assets/images/millenna.jpg'
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CORE_CACHE).then((cache) => cache.addAll(CORE_ASSETS))
    );
    self.skipWaiting();
});

// Ativação: remove caches de versões antigas
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) =>
            Promise.all(
                keys
                    .filter((key) => key !== CORE_CACHE && key !== RUNTIME_CACHE)
                    .map((key) => caches.delete(key))
            )
        ).then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (event) => {
    const request = event.request;
    if (request.method !== 'GET') return;

    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;

    // Vídeo/áudio e pedidos parciais (Range): deixa o navegador lidar direto com a rede
    if (request.headers.has('range') || request.destination === 'video' || request.destination === 'audio') {
        return;
    }

    if (request.mode === 'navigate') {
        event.respondWith(networkFirst(request, './index.html'));
        return;
    }

    if (['style', 'script', 'manifest', 'worker'].includes(request.destination)) {
        event.respondWith(networkFirst(request));
        return;
    }

    event.respondWith(staleWhileRevalidate(event));
});

// Só guarda respostas legítimas do próprio site: 200 OK, mesma origem (type "basic" exclui redirecionamentos
// e respostas opacas) e sem "no-store". Evita envenenar o cache com erros ou conteúdo de terceiros.
function cacheable(response) {
    if (!response || !response.ok || response.type !== 'basic') return false;
    const cc = response.headers.get('Cache-Control') || '';
    return !/no-store/i.test(cc);
}

// Limite de entradas do cache de runtime: remove as mais antigas (evita crescimento sem fim).
const MAX_RUNTIME_ENTRIES = 80;
async function trimCache(cache) {
    const keys = await cache.keys();
    for (let i = 0; i < keys.length - MAX_RUNTIME_ENTRIES; i++) await cache.delete(keys[i]);
}

async function store(cache, request, response) {
    if (!cacheable(response)) return;
    await cache.put(request, response.clone());
    await trimCache(cache);
}

async function networkFirst(request, fallbackUrl) {
    const cache = await caches.open(RUNTIME_CACHE);
    try {
        const response = await fetch(request);
        store(cache, request, response).catch(() => {});
        return response;
    } catch (err) {
        const cached = await caches.match(request);
        if (cached) return cached;
        if (fallbackUrl) {
            const fallback = await caches.match(fallbackUrl);
            if (fallback) return fallback;
        }
        return Response.error();
    }
}

async function staleWhileRevalidate(event) {
    const request = event.request;
    const cache = await caches.open(RUNTIME_CACHE);
    const cached = await caches.match(request);

    const refresh = fetch(request)
        .then((response) => {
            store(cache, request, response).catch(() => {});
            return response;
        })
        .catch(() => null);

    if (cached) {
        event.waitUntil(refresh);
        return cached;
    }

    return (await refresh) || Response.error();
}
