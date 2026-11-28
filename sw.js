// Service worker mínimo: guarda los archivos para que la app funcione sin
// internet una vez abierta la primera vez. Sube la versión al cambiar archivos.
const CACHE = "daniela-hablar-v27";

// Archivos básicos de la app (el "esqueleto"). Si alguno fallara, no rompe la
// instalación: cada uno se cachea por separado.
const NUCLEO = [
  "css/estilos.css?v=27",
  "css/lectura.css?v=27",
  "js/lectura-datos.js",
  "img/pictogramas/lectura-pipa.png",
  "img/pictogramas/lectura-pala.png",
  "img/pictogramas/lectura-palo.png",
  "img/pictogramas/lectura-pila.png",
  "img/pictogramas/lectura-pato.png",
  "img/pictogramas/lectura-pera.png",
  "img/pictogramas/lectura-pina.png",
  "img/pictogramas/lectura-pino.png",
  "img/pictogramas/lectura-puma.png",
  "img/pictogramas/lectura-pepino.png",
  "img/pictogramas/lectura-papaya.png",
  "img/pictogramas/lectura-patata.png",
  "img/pictogramas/lectura-pelota.png",
  "img/pictogramas/lectura-paloma.png",
  "img/pictogramas/lectura-paleta.png",
  "img/pictogramas/lectura-papel.png",
  "img/pictogramas/lectura-pulpo.png",
  "img/pictogramas/lectura-ala.png",
  "img/pictogramas/lectura-ola.png",
  "img/pictogramas/lectura-hilo.png",
  "img/pictogramas/lectura-cola.png",
  "img/pictogramas/lectura-vela.png",
  "img/pictogramas/lectura-lazo.png",
  "img/pictogramas/lectura-lago.png",
  "img/pictogramas/lectura-limon.png",
  "img/pictogramas/lectura-maleta.png",
  "img/pictogramas/lectura-molino.png",

  "img/pictogramas/lectura-luna.png",
  "img/pictogramas/lectura-lupa.png",
  "img/pictogramas/lectura-lana.png",
  "img/pictogramas/lectura-lata.png",
  "img/pictogramas/lectura-lobo.png",
  "img/pictogramas/lectura-loro.png",
  "img/pictogramas/lectura-lima.png",
  "img/pictogramas/lectura-leon.png",
  "img/pictogramas/lectura-leche.png",

  "lectura.html",
  "css/lectura.css",
  "js/lectura.js",
  "fonts/playwrite-es.ttf",
  "img/pictogramas/papa.png",
  "img/pictogramas/pelo.png",
  "img/pictogramas/pie.png",
  "img/pictogramas/polo-helado.png",
  "img/pictogramas/pan.png",
  "img/pictogramas/lectura-pepe.png",
  "img/pictogramas/lectura-pupa.png",
  "img/pictogramas/lectura-poni.png",
  "img/pictogramas/lectura-pipi.png",

  "./",
  "index.html",
  "juego.html",
  "dictapicto.html",
  "manifest.json",
  "css/estilos.css",
  "js/app.js",
  "js/datos.js",
  "js/dictapicto.js",
  "js/reconocimiento.js",
  "img/icono-192.png",
  "img/icono-512.png",
  "fonts/nunito-400.woff2",
  "fonts/nunito-600.woff2",
  "fonts/nunito-700.woff2",
  "fonts/nunito-900.woff2",
];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) =>
      Promise.allSettled(NUCLEO.map((url) => c.add(url)))
    )
  );
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((claves) =>
      Promise.all(claves.filter((c) => c !== CACHE).map((c) => caches.delete(c)))
    )
  );
  self.clients.claim();
});

// Estrategia "network first, fallback a caché": siempre intenta lo último y,
// si no hay red, usa lo guardado.
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copia = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copia));
        return res;
      })
      .catch(() => caches.match(e.request))
  );
});
