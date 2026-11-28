// ============================================================================
//  FRASES CON DIBUJOS  ·  estilo "Dictapicto"
//  Dices o escribes una frase → se muestra como una secuencia de pictogramas.
//  - Busca primero en nuestros pictogramas locales y, si no, en ARASAAC.
//  - Artículos/preposiciones/monosílabos se muestran en LETRAS GRANDES (sin dibujo).
//  - Si una palabra tiene varios dibujos, puedes ELEGIR cuál (se recuerda).
//  - Puedes elegir "Solo letras" para cualquier palabra (se recuerda).
//  - Puedes GUARDAR frases favoritas para reutilizarlas.
//  - Móvil en horizontal → la frase se ve grande a pantalla completa.
// ============================================================================

import { PALABRAS } from "./datos.js";
import { PALABRAS_LECTURA } from "./lectura-datos.js";
import { Reconocedor, decirEnVozAlta } from "./reconocimiento.js";

const $ = (s) => document.querySelector(s);
const elResultado = $("#dicta-resultado");
const elInput     = $("#dicta-input");
const elMic       = $("#dicta-mic");
const elAviso     = $("#dicta-aviso");

const TEXTO = "__TEXTO__";   // marca para "mostrar solo letras"

// Normaliza: minúsculas, sin acentos, solo letras
const norm = (s) => (s || "").toLowerCase().normalize("NFD")
  .replace(/[̀-ͯ]/g, "").replace(/[^a-zñ]/g, "");

// Palabras "función" que normalmente se muestran como letras, no como dibujo
// (artículos, preposiciones, conjunciones y pronombres cortos)
const FUNCION = new Set([
  "el","la","los","las","un","una","unos","unas","lo","al","del",
  "a","de","en","con","por","para","sin","sobre","entre","hasta","desde","hacia","ante","tras",
  "y","e","o","u","ni","que","si","pero","como","porque","pues",
  "me","te","se","le","les","nos","os","mi","tu","su","mis","tus","sus","yo",
]);

// Índice de pictogramas LOCALES (palabra y variantes → archivo)
const LOCAL = new Map();
PALABRAS.forEach((p) => {
  LOCAL.set(norm(p.palabra), p.pictograma);
  (p.variantes || []).forEach((v) => { const k = norm(v); if (k && !LOCAL.has(k)) LOCAL.set(k, p.pictograma); });
});

PALABRAS_LECTURA.forEach(p => LOCAL.set(norm(p.texto), p.imagen));

// Caché de búsquedas (durante la sesión) para no repetir llamadas
const cache = new Map();

// Preferencia de dibujo por palabra (la elige el adulto y se recuerda siempre)
let prefs = {};
try { prefs = JSON.parse(localStorage.getItem("dicta-pref") || "{}"); } catch {}
const guardarPrefs = () => localStorage.setItem("dicta-pref", JSON.stringify(prefs));

// Frases favoritas
let favs = [];
try { favs = JSON.parse(localStorage.getItem("dicta-fav") || "[]"); } catch {}
const guardarFavs = () => localStorage.setItem("dicta-fav", JSON.stringify(favs));

// Frases usadas recientemente (las más recientes primero, sin repetir)
let recientes = [];
try { recientes = JSON.parse(localStorage.getItem("dicta-rec-frases") || "[]"); } catch {}
const guardarRecientes = () => localStorage.setItem("dicta-rec-frases", JSON.stringify(recientes));
function anotarReciente(frase) {
  const t = (frase || "").trim();
  const n = norm(t.replace(/\s+/g, " "));
  if (!n) return;
  recientes = recientes.filter((x) => norm(x.replace(/\s+/g, " ")) !== n);  // quita duplicado
  recientes.unshift(t);                                    // al principio
  recientes = recientes.slice(0, 30);                      // guarda las últimas 30
  guardarRecientes();
}

let huboArrastre = false;   // true justo tras arrastrar (evita abrir el selector)
let presentando  = false;   // true en modo "Mostrar" (bloquea mover/cambiar)

const URL_ARASAAC = (id) => `https://static.arasaac.org/pictograms/${id}/${id}_300.png`;

// Decide qué mostrar para una palabra: {texto:true} | {src} | {src:null}
async function buscarPicto(palabra) {
  const w = norm(palabra);
  if (!w) return { src: null };
  if (prefs[w] === TEXTO) return { texto: true };
  if (prefs[w]) return { src: prefs[w] };
  if (FUNCION.has(w)) return { texto: true };
  if (cache.has(w)) return cache.get(w);

  let res = { src: null };
  if (LOCAL.has(w)) {
    res = { src: `img/pictogramas/${LOCAL.get(w)}` };
  } else {
    try {
      let r = await fetch(`https://api.arasaac.org/api/pictograms/es/bestsearch/${encodeURIComponent(w)}`);
      let d = await r.json();
      if (!Array.isArray(d) || !d.length) {
        r = await fetch(`https://api.arasaac.org/api/pictograms/es/search/${encodeURIComponent(w)}`);
        d = await r.json();
      }
      if (Array.isArray(d) && d.length) res = { src: URL_ARASAAC(d[0]._id) };
    } catch { /* sin internet → solo texto */ }
  }
  cache.set(w, res);
  return res;
}

// Varias opciones de dibujo para una palabra (para el selector)
async function buscarVarias(palabra) {
  const w = norm(palabra);
  const out = [];
  if (LOCAL.has(w)) out.push(`img/pictogramas/${LOCAL.get(w)}`);
  try {
    let r = await fetch(`https://api.arasaac.org/api/pictograms/es/search/${encodeURIComponent(w)}`);
    let d = await r.json();
    if (!Array.isArray(d) || !d.length) {
      r = await fetch(`https://api.arasaac.org/api/pictograms/es/bestsearch/${encodeURIComponent(w)}`);
      d = await r.json();
    }
    (Array.isArray(d) ? d : []).slice(0, 18).forEach((p) => out.push(URL_ARASAAC(p._id)));
  } catch { /* sin internet */ }
  return out.filter((s, i) => out.indexOf(s) === i);
}

// Pinta el contenido de una celda: dibujo o letras grandes
function pintar(celda, palabra, res) {
  const cont = celda.querySelector(".picto-img");
  cont.classList.remove("cargando", "sin-picto");
  cont.innerHTML = "";
  celda.classList.toggle("celda-letras", !!res.texto);
  if (res.texto) {
    const s = document.createElement("span");
    s.className = "picto-letras";
    s.textContent = palabra.toUpperCase();
    cont.appendChild(s);
  } else if (res.src) {
    const img = new Image();
    img.alt = palabra;
    img.onerror = () => cont.classList.add("sin-picto");
    img.src = res.src;
    cont.appendChild(img);
  } else {
    cont.classList.add("sin-picto");
  }
}

// Convierte la frase del input en una fila de pictogramas
function convertir() {
  const texto = (elInput.value || "").trim();
  elResultado.innerHTML = "";
  const palabras = texto.split(/\s+/).filter((w) => norm(w));
  if (!palabras.length) {
    elResultado.innerHTML = `<p class="dicta-ayuda">Escribe o di una frase y la verás en dibujos.</p>`;
    return;
  }
  elAviso.textContent = navigator.onLine ? "" : "⚠️ Sin internet: solo se ven las palabras que ya tenemos guardadas.";

  palabras.forEach((palabra) => {
    const celda = document.createElement("div");
    celda.className = "picto-celda";
    celda.innerHTML =
      `<div class="picto-img cargando" role="button" tabindex="0" aria-label="Cambiar dibujo de ${palabra}"></div>` +
      `<span class="picto-txt">${palabra}</span>`;
    elResultado.appendChild(celda);

    // Tocar el dibujo abre el selector (salvo que se acabe de arrastrar o se esté mostrando)
    celda.querySelector(".picto-img").addEventListener("click", () => {
      if (!huboArrastre && !presentando) abrirChooser(palabra, celda);
    });
    buscarPicto(palabra).then((res) => pintar(celda, palabra, res));
  });

  anotarReciente(palabras.join(" "));   // recuerda la frase completa
}

// Reconstruye el texto escrito a partir de las celdas que quedan (tras quitar
// una palabra), para que "Leer frase" y "Guardar" sigan coincidiendo.
function sincronizarTexto() {
  const palabras = [...elResultado.querySelectorAll(".picto-celda .picto-txt")]
    .map((s) => s.textContent.trim()).filter(Boolean);
  elInput.value = palabras.join(" ");
  if (!palabras.length) {
    elResultado.innerHTML = `<p class="dicta-ayuda">Escribe o di una frase y la verás en dibujos.</p>`;
  }
}

// Leer la frase completa en voz alta
function leerFrase() {
  const texto = (elInput.value || "").trim();
  if (texto) decirEnVozAlta(texto, { rate: 0.9 });
}

// ============================================================================
//  SELECTOR DE DIBUJO  ·  varias opciones + "Solo letras"
// ============================================================================
const overlayChooser = $("#overlay-chooser");
const chooserGrid    = $("#chooser-grid");

async function abrirChooser(palabra, celda) {
  const w = norm(palabra);
  overlayFavs.hidden = true;
  overlayRec.hidden = true;
  $("#chooser-palabra").textContent = palabra;
  chooserGrid.innerHTML = `<p class="dicta-ayuda">Buscando dibujos…</p>`;
  overlayChooser.hidden = false;

  const opciones = await buscarVarias(palabra);
  chooserGrid.innerHTML = "";

  // Opción "Automático" (olvida la preferencia)
  const auto = document.createElement("button");
  auto.className = "opcion-picto opcion-especial";
  auto.innerHTML = "🔄<br>Automático";
  auto.onclick = () => {
    delete prefs[w]; guardarPrefs(); cache.delete(w);
    buscarPicto(palabra).then((res) => pintar(celda, palabra, res));
    overlayChooser.hidden = true;
  };
  chooserGrid.appendChild(auto);

  // Opción "Solo letras" (artículos, preposiciones, monosílabos…)
  const soloTexto = document.createElement("button");
  soloTexto.className = "opcion-picto opcion-especial opcion-letras";
  soloTexto.innerHTML = `<b>${palabra.toUpperCase()}</b><br>Solo letras`;
  soloTexto.onclick = () => {
    prefs[w] = TEXTO; guardarPrefs();
    pintar(celda, palabra, { texto: true });
    overlayChooser.hidden = true;
  };
  chooserGrid.appendChild(soloTexto);

  // Opción "Quitar" (eliminar esta palabra de la frase)
  const quitar = document.createElement("button");
  quitar.className = "opcion-picto opcion-especial opcion-quitar";
  quitar.innerHTML = "🗑️<br>Quitar";
  quitar.onclick = () => {
    celda.remove();
    sincronizarTexto();
    overlayChooser.hidden = true;
  };
  chooserGrid.appendChild(quitar);

  opciones.forEach((src) => {
    const b = document.createElement("button");
    b.className = "opcion-picto";
    const img = new Image();
    img.alt = palabra;
    img.onerror = () => b.remove();
    img.src = src;
    b.appendChild(img);
    b.onclick = () => {
      prefs[w] = src; guardarPrefs(); cache.set(w, { src });
      pintar(celda, palabra, { src });
      overlayChooser.hidden = true;
    };
    chooserGrid.appendChild(b);
  });
}

// ============================================================================
//  FRASES FAVORITAS
// ============================================================================
const overlayFavs = $("#overlay-favs");
const favsLista   = $("#favs-lista");

function guardarFraseActual() {
  const t = (elInput.value || "").trim();
  if (!t) { elAviso.textContent = "Escribe una frase para guardarla."; return; }
  if (!favs.includes(t)) { favs.unshift(t); guardarFavs(); }
  elAviso.textContent = "Guardada en favoritas ⭐";
  setTimeout(() => { elAviso.textContent = ""; }, 1800);
}

function abrirFavs() {
  overlayChooser.hidden = true;
  overlayRec.hidden = true;
  favsLista.innerHTML = "";
  if (!favs.length) {
    favsLista.innerHTML = `<p class="dicta-ayuda">Aún no tienes frases guardadas.<br>Escribe una y toca <b>⭐ Guardar</b>.</p>`;
  } else {
    favs.forEach((frase, i) => {
      const fila = document.createElement("div");
      fila.className = "fav-item";
      const btn = document.createElement("button");
      btn.className = "fav-texto";
      btn.textContent = frase;
      btn.onclick = () => { elInput.value = frase; overlayFavs.hidden = true; convertir(); };
      const del = document.createElement("button");
      del.className = "fav-borrar";
      del.setAttribute("aria-label", "Borrar frase");
      del.textContent = "✕";
      del.onclick = () => { favs.splice(i, 1); guardarFavs(); abrirFavs(); };
      fila.appendChild(btn); fila.appendChild(del);
      favsLista.appendChild(fila);
    });
  }
  overlayFavs.hidden = false;
}

// ============================================================================
//  FRASES RECIENTES  ·  tocar una la vuelve a mostrar
// ============================================================================
const overlayRec = $("#overlay-recientes");
const recLista   = $("#rec-lista");

function abrirRecientes() {
  overlayChooser.hidden = true;
  overlayFavs.hidden = true;
  recLista.innerHTML = "";
  if (!recientes.length) {
    recLista.innerHTML = `<p class="dicta-ayuda">Aún no hay frases recientes.<br>Crea alguna frase y aparecerá aquí.</p>`;
  } else {
    recientes.forEach((frase, i) => {
      const fila = document.createElement("div");
      fila.className = "fav-item";
      const btn = document.createElement("button");
      btn.className = "fav-texto";
      btn.textContent = frase;
      btn.onclick = () => { elInput.value = frase; overlayRec.hidden = true; convertir(); };
      const del = document.createElement("button");
      del.className = "fav-borrar";
      del.setAttribute("aria-label", "Borrar frase reciente");
      del.textContent = "✕";
      del.onclick = () => { recientes.splice(i, 1); guardarRecientes(); abrirRecientes(); };
      fila.appendChild(btn); fila.appendChild(del);
      recLista.appendChild(fila);
    });
  }
  overlayRec.hidden = false;
}

// ============================================================================
//  ARRASTRAR PARA REORDENAR  ·  mantener pulsado ~1 s para "despegar" el dibujo
//  y solo entonces poder moverlo (evita arrastres sin querer al tocar).
// ============================================================================
const MS_MANTENER = 600;   // cuánto hay que mantener pulsado antes de despegar
let arrastrando = null, movido = false, arrX = 0, arrY = 0;
let pendiente = null, tempPress = null;   // celda pulsada esperando a que se cumpla el tiempo

function celdaBajoPunto(x, y, excepto) {
  for (const c of elResultado.querySelectorAll(".picto-celda")) {
    if (c === excepto) continue;
    const r = c.getBoundingClientRect();
    if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return c;
  }
  return null;
}

// Cancela la espera de la pulsación larga (se soltó o se movió antes de tiempo)
function cancelarPendiente() {
  if (tempPress) { clearTimeout(tempPress); tempPress = null; }
  if (pendiente) { pendiente.classList.remove("presionando"); pendiente = null; }
}

elResultado.addEventListener("pointerdown", (e) => {
  if (presentando) return;                        // en modo Mostrar no se mueve nada
  const celda = e.target.closest(".picto-celda");
  if (!celda) return;
  cancelarPendiente();
  pendiente = celda; arrX = e.clientX; arrY = e.clientY;
  celda.classList.add("presionando");           // señal de "mantén pulsado…"
  try { celda.setPointerCapture(e.pointerId); } catch {}
  tempPress = setTimeout(() => {
    tempPress = null;
    if (!pendiente) return;
    arrastrando = pendiente;                     // ¡despega! ya se puede mover
    pendiente.classList.remove("presionando");
    pendiente = null; movido = false;
    arrastrando.classList.add("listo");          // animación de despegue
    if (navigator.vibrate) { try { navigator.vibrate(15); } catch {} }
  }, MS_MANTENER);
});

elResultado.addEventListener("pointermove", (e) => {
  // Aún esperando el tiempo de pulsación: si se mueve, era un toque/scroll → cancelar
  if (pendiente) {
    if (Math.hypot(e.clientX - arrX, e.clientY - arrY) > 12) cancelarPendiente();
    return;
  }
  if (!arrastrando) return;
  if (!movido) {
    movido = true;
    arrastrando.classList.add("arrastrando");
  }
  const obj = celdaBajoPunto(e.clientX, e.clientY, arrastrando);
  if (obj) {
    const r = obj.getBoundingClientRect();
    const despues = e.clientX > r.left + r.width / 2;
    elResultado.insertBefore(arrastrando, despues ? obj.nextSibling : obj);
  }
});

function finArrastre(e) {
  // Se soltó antes de despegar: era un toque normal (deja que abra el selector)
  if (pendiente) {
    try { pendiente.releasePointerCapture(e.pointerId); } catch {}
    cancelarPendiente();
    return;
  }
  if (!arrastrando) return;
  const seMovio = movido;
  arrastrando.classList.remove("arrastrando", "listo");
  try { arrastrando.releasePointerCapture(e.pointerId); } catch {}
  arrastrando = null; movido = false;
  huboArrastre = true;                            // que el clic no abra el selector
  setTimeout(() => { huboArrastre = false; }, 60);
  if (seMovio) sincronizarTexto();                // guarda el nuevo orden en el texto
}
elResultado.addEventListener("pointerup", finArrastre);
elResultado.addEventListener("pointercancel", finArrastre);
// iOS/Safari: evita el menú "Guardar imagen/Copiar" que sale al mantener pulsado
elResultado.addEventListener("contextmenu", (e) => e.preventDefault());

// ---- Micrófono (dictar la frase) -------------------------------------------
const rec = new Reconocedor();
function dictar() {
  if (!rec.soportado) {
    elAviso.textContent = "Este navegador no oye. Escribe la frase (mejor en Chrome).";
    return;
  }
  elMic.classList.add("escuchando");
  elAviso.textContent = "Te escucho… 👂";
  rec.escuchar({
    onResultado: (alts) => {
      elMic.classList.remove("escuchando");
      elAviso.textContent = "";
      elInput.value = (alts && alts[0]) ? alts[0] : "";
      convertir();
    },
    onError: () => { elMic.classList.remove("escuchando"); elAviso.textContent = ""; },
    onFin:   () => { elMic.classList.remove("escuchando"); },
  });
}

// ============================================================================
//  MODO MOSTRAR  ·  enseñar la frase al niño a pantalla completa (sin editar)
//  Bloquea mover/cambiar palabras hasta que se pulsa "Listo" o se vuelve
//  a vertical. Intenta ponerse a pantalla completa y en horizontal como YouTube.
// ============================================================================
const botonSalir = $("#dicta-salir");
const botonGirar = $("#dicta-girar");
function ajustarPictogramas() {
  if (!presentando) return;
  const cantidad = elResultado.querySelectorAll('.picto-celda').length;
  let lado = 76;
  for (let columnas = 1; columnas <= cantidad; columnas++) {
    const filas = Math.ceil(cantidad / columnas);
    const ancho = (elResultado.clientWidth - 8 - (columnas - 1) * 12) / columnas;
    const alto = (elResultado.clientHeight - 8 - (filas - 1) * 12) / filas - 36;
    lado = Math.max(lado, Math.min(ancho, alto, 280));
  }
  elResultado.style.setProperty('--picto-presentacion', `${Math.floor(lado)}px`);
}
new ResizeObserver(ajustarPictogramas).observe(elResultado);
function ajustarGiro() {
  const girada = document.body.classList.contains("giro-manual");
  botonGirar.setAttribute("aria-pressed", String(girada));
  botonGirar.textContent = girada ? "↻ Ver en vertical" : "↻ Girar tira";
  botonGirar.hidden = window.matchMedia("(orientation: landscape)").matches;
  ajustarPictogramas();
}
window.addEventListener("resize", ajustarGiro);
botonGirar.addEventListener("click", () => {
  document.body.classList.toggle("giro-manual");
  ajustarGiro();
});

async function entrarPresentacion() {
  if (!elResultado.querySelector(".picto-celda")) {
    elAviso.textContent = "Primero crea una frase para mostrarla.";
    return;
  }
  presentando = true;
  cancelarPendiente();
  document.body.classList.add("presentando");
  ajustarGiro();
  // A pantalla completa y en horizontal, si el navegador lo permite
  try { await document.documentElement.requestFullscreen(); } catch {}
  if (!presentando) return;
  try { await screen.orientation.lock("landscape"); } catch {}
  if (!presentando) { try { screen.orientation.unlock(); } catch {} return; }
  // Si el sistema no ha girado, la tira sí puede hacerlo dentro de la página.
  document.body.classList.toggle("giro-manual", window.matchMedia("(orientation: portrait)").matches);
  ajustarGiro();
}

function salirPresentacion() {
  if (!presentando) return;
  presentando = false;
  document.body.classList.remove("presentando", "giro-manual");
  try { screen.orientation.unlock(); } catch {}
  try { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); } catch {}
}

// Si se sale de pantalla completa (botón atrás del móvil), volver a lo normal
document.addEventListener("fullscreenchange", () => {
  if (!document.fullscreenElement) salirPresentacion();
});

// ---- Conexiones ------------------------------------------------------------
elMic.addEventListener("click", dictar);
$("#dicta-mostrar").addEventListener("click", entrarPresentacion);
botonSalir.addEventListener("click", salirPresentacion);
$("#dicta-ver").addEventListener("click", convertir);
$("#dicta-leer").addEventListener("click", leerFrase);
$("#dicta-guardar").addEventListener("click", guardarFraseActual);
$("#dicta-favs").addEventListener("click", abrirFavs);
$("#dicta-borrar").addEventListener("click", () => {
  elInput.value = "";
  elAviso.textContent = "";
  elResultado.innerHTML = `<p class="dicta-ayuda">Escribe o di una frase y la verás en dibujos.</p>`;
  elInput.focus();
});
elInput.addEventListener("keydown", (e) => { if (e.key === "Enter") convertir(); });

$("#dicta-rec").addEventListener("click", abrirRecientes);
$("#chooser-cerrar").addEventListener("click", () => { overlayChooser.hidden = true; });
$("#favs-cerrar").addEventListener("click", () => { overlayFavs.hidden = true; });
$("#rec-cerrar").addEventListener("click", () => { overlayRec.hidden = true; });
overlayChooser.addEventListener("click", (e) => { if (e.target === overlayChooser) overlayChooser.hidden = true; });
overlayFavs.addEventListener("click", (e) => { if (e.target === overlayFavs) overlayFavs.hidden = true; });
overlayRec.addEventListener("click", (e) => { if (e.target === overlayRec) overlayRec.hidden = true; });

// Mostrar/ocultar el texto bajo los dibujos
$("#boton-texto").addEventListener("click", () => {
  document.body.classList.toggle("ocultar-texto");
});
