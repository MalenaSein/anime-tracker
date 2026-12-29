// ============================================
// SERVICE WORKER - ANIME TRACKER PWA
// Fix: rutas corregidas para GitHub Pages (/anime-tracker/)
// Fix: push notifications funcionan con app cerrada
// ============================================

const CACHE_NAME = 'anime-tracker-v5';
const RUNTIME_CACHE = 'anime-tracker-runtime-v5';

// Base path dinámico: funciona en GitHub Pages (/anime-tracker),
// en localhost y en cualquier dominio raíz.
const BASE_PATH = (() => {
  try {
    const scope = self.registration?.scope || self.location.href;
    return new URL(scope).pathname.replace(/\/$/, '');
  } catch {
    return '';
  }
})();

function safeHttpUrl(value, fallback) {
  try {
    const url = new URL(value, self.location.origin);
    if (url.protocol === 'http:' || url.protocol === 'https:') return url.href;
  } catch {
    // URL inválida: usar fallback
  }
  return fallback;
}

// ============================================
// INSTALACIÓN
// ============================================
self.addEventListener('install', (event) => {
  console.log('🔧 SW: Instalando...');

  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => {
        // Fix: rutas con el base path correcto de GitHub Pages
        return cache.addAll([
          `${BASE_PATH}/`,
          `${BASE_PATH}/index.html`,
          `${BASE_PATH}/manifest.json`,
          `${BASE_PATH}/icons/icon-192x192.png`,
          `${BASE_PATH}/icons/icon-512x512.png`,
        ]).catch((err) => {
          console.warn('⚠️ Algunos archivos no se pudieron cachear:', err);
        });
      })
      .then(() => {
        console.log('✅ SW: Instalado (esperando confirmación para activar)');
      })
  );
});

// ============================================
// ACTIVACIÓN
// ============================================
self.addEventListener('activate', (event) => {
  console.log('🎯 SW: Activando...');

  event.waitUntil(
    caches.keys()
      .then((cacheNames) => {
        return Promise.all(
          cacheNames
            .filter((name) => name !== CACHE_NAME && name !== RUNTIME_CACHE)
            .map((name) => {
              console.log('🗑️ Eliminando caché viejo:', name);
              return caches.delete(name);
            })
        );
      })
      .then(() => {
        console.log('✅ SW: Activado');
        return self.clients.claim();
      })
  );
});

// ============================================
// FETCH - Estrategia de caché
// ============================================
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // No cachear requests al backend (Render)
  if (url.origin !== location.origin) {
    // Devolver un status de error real (no 200) para que el frontend
    // detecte correctamente que no hay conexión.
    event.respondWith(fetch(request).catch(() => {
      return new Response(JSON.stringify({ error: 'Sin conexión' }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' }
      });
    }));
    return;
  }

  // Cache First para estáticos
  if (
    request.destination === 'style' ||
    request.destination === 'script' ||
    request.destination === 'image' ||
    request.destination === 'font'
  ) {
    event.respondWith(cacheFirst(request));
    return;
  }

  // Network First para HTML
  event.respondWith(networkFirst(request));
});

async function cacheFirst(request) {
  const cache = await caches.open(RUNTIME_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;

  try {
    const response = await fetch(request);
    if (response.status === 200) cache.put(request, response.clone());
    return response;
  } catch (error) {
    throw error;
  }
}

async function networkFirst(request) {
  const cache = await caches.open(RUNTIME_CACHE);
  try {
    const response = await fetch(request);
    if (response.status === 200) cache.put(request, response.clone());
    return response;
  } catch {
    const cached = await cache.match(request);
    if (cached) return cached;

    // Fallback al index.html para navegación SPA
    const fallback = await cache.match(`${BASE_PATH}/index.html`)
      || await cache.match(`${BASE_PATH}/`);
    if (fallback) return fallback;

    throw new Error('Sin conexión y sin caché');
  }
}

// ============================================
// MENSAJES
// ============================================
self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

// ============================================
// PUSH NOTIFICATIONS
// Fix: event.waitUntil es lo que permite que funcione
// con la app cerrada — ya estaba bien, pero faltaba
// que el SW estuviera correctamente registrado
// ============================================
self.addEventListener('push', (event) => {
  console.log('📩 Push recibido (app puede estar cerrada)');

  let data = {
    title: '🎬 Anime Tracker',
    body: 'Nuevo episodio disponible',
    icon: `${BASE_PATH}/icons/icon-192x192.png`,
    badge: `${BASE_PATH}/icons/icon-192x192.png`,
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      data = { ...data, ...parsed };
    } catch {
      data.body = event.data.text();
    }
  }

  const defaultAppUrl = safeHttpUrl(`${BASE_PATH}/`, `${self.location.origin}/`);
  const defaultIconUrl = safeHttpUrl(
    `${BASE_PATH}/icons/icon-192x192.png`,
    `${self.location.origin}/icons/icon-192x192.png`
  );
  const rawData = data.data || {};
  const fallbackUrl = safeHttpUrl(rawData.fallbackUrl, defaultAppUrl);
  const targetUrl = safeHttpUrl(rawData.targetUrl, fallbackUrl);
  const iconUrl = data.icon ? safeHttpUrl(data.icon, defaultIconUrl) : defaultIconUrl;
  const badgeUrl = data.badge ? safeHttpUrl(data.badge, defaultIconUrl) : defaultIconUrl;

  const options = {
    body: data.body,
    icon: iconUrl,
    badge: badgeUrl,
    tag: data.tag || 'anime-notification',
    data: {
      ...rawData,
      url: targetUrl,
      fallbackUrl
    },
    actions: data.actions || [
      { action: 'open', title: 'Ver ahora' },
      { action: 'dismiss', title: 'Cerrar' }
    ],
    vibrate: [200, 100, 200],
    requireInteraction: true,
    silent: false,
    renotify: true,
  };

  // event.waitUntil es CRÍTICO — le dice al browser
  // que mantenga el SW vivo hasta que la notificación se muestre
  event.waitUntil((async () => {
    await self.registration.showNotification(data.title, options);

    // Notificación in-app para pestañas abiertas (mismo destino que el push)
    const windowClients = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windowClients) {
      client.postMessage({
        type: 'in-app-notification',
        notification: {
          title: data.title,
          body: data.body,
          url: targetUrl,
          icon: iconUrl
        }
      });
    }
  })());
});

// ============================================
// NOTIFICATION CLICK
// Fix: usa BASE_PATH correcto para abrir la app
// ============================================
self.addEventListener('notificationclick', (event) => {
  console.log('🖱️ Click en notificación, action:', event.action);
  event.notification.close();

  if (event.action === 'dismiss' || event.action === 'close') return;

  // URL validada: solo http(s); fallback a la app
  const defaultAppUrl = safeHttpUrl(`${BASE_PATH}/`, `${self.location.origin}/`);
  const fallbackUrl = safeHttpUrl(event.notification.data?.fallbackUrl, defaultAppUrl);
  const targetUrl = safeHttpUrl(event.notification.data?.url, fallbackUrl);
  const appBase = `${self.location.origin}${BASE_PATH}`;
  const isAppTarget = targetUrl === appBase
    || targetUrl === `${appBase}/`
    || targetUrl.startsWith(`${appBase}/`)
    || targetUrl.startsWith(`${appBase}?`);

  event.waitUntil((async () => {
    if (isAppTarget) {
      const clientList = await clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of clientList) {
        if (client.url.includes(BASE_PATH) && 'focus' in client) {
          if (targetUrl !== client.url && typeof client.navigate === 'function') {
            const navigated = await client.navigate(targetUrl).catch(() => null);
            return (navigated || client).focus();
          }
          return client.focus();
        }
      }
    }
    return clients.openWindow(targetUrl);
  })());
});

self.addEventListener('notificationclose', (event) => {
  console.log('❌ Notificación cerrada:', event.notification.tag);
});

console.log('🚀 SW cargado — scope:', self.registration?.scope);