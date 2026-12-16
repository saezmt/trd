/* Funcionamiento sin conexión: guarda la aplicación en el dispositivo la primera vez. */
const VERSION = 'escribir-v1';
const ARCHIVOS = [
  './', 'index.html', 'css/app.css', 'manifest.webmanifest', 'icono.svg', 'icono-192.png', 'icono-512.png',
  'js/nucleo.js', 'js/contenido.js', 'js/adaptacion.js', 'js/ui.js', 'js/lienzo.js', 'js/escribir.js',
  'js/modulos/a-reconocer.js', 'js/modulos/b-construir.js', 'js/modulos/c-ordenar.js', 'js/modulos/d-trazado.js',
  'js/modulos/e-funcional.js', 'js/modulos/f-espontanea.js', 'js/panel.js', 'js/ajustes.js', 'js/app.js',
  'fuentes/atkinson-hyperlegible-latin-400-normal.woff2', 'fuentes/atkinson-hyperlegible-latin-700-normal.woff2',
  'fuentes/andika-latin-400-normal.woff2', 'fuentes/andika-latin-700-normal.woff2',
  'fuentes/literata-latin-400-normal.woff2', 'fuentes/playwrite-es-latin-400-normal.woff2',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
/* Primero la red (para tener siempre la última versión) y, sin conexión, la copia guardada.
   Las llamadas a la API del servidor local nunca se guardan en caché. */
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/api/')) return;
  e.respondWith(
    fetch(e.request)
      .then((r) => {
        if (r.ok) {
          const copia = r.clone();
          caches.open(VERSION).then((c) => c.put(e.request, copia));
        }
        return r;
      })
      .catch(() => caches.match(e.request).then((r) => r || caches.match('index.html')))
  );
});
