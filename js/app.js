// ============================================================================
//  JUEGO DE PRONUNCIACIÓN  ·  lógica principal
// ============================================================================

import { PALABRAS, TIPOS, SILABAS, CATEGORIAS, FAMILIAS_SILABICAS } from "./datos.js";
import { Reconocedor, evaluar, decirEnVozAlta, NIVELES } from "./reconocimiento.js";

// ---- Estado guardado (el adulto lo configura; se recuerda entre sesiones) --
const AJUSTES_DEFECTO = {
  // ── Lectura Global (modos existentes) ─────────────────────────────────────
  modo: "silabas",                 // "silabas" | "categoria" | "fonema" | "silabica"
  silabas: [1],
  tipos: ["directa", "trabada"],
  categorias: ["animales"],
  fonemas: ["S"],
  nivel: 1,
  diversion: false,
  imagen: "siempre",
  inteligente: true,
  sonidoModelo: true,
  // ── Lectura Silábica ───────────────────────────────────────────────────────
  silabicaMinusculas: false,       // false = MAYÚSCULAS, true = minúsculas
  silabicaAuto: true,              // currículo automático (avanza solo)
  silabicaFamilias: ["m"],         // familias activas cuando auto=false
  // ── Voz y premios ──────────────────────────────────────────────────────────
  velocidad: "normal",             // "normal" | "lenta" | "muylenta" (voz modelo)
  esperaSegundos: 5,               // segundos de turno antes de repetir el modelo
  recompensaCada: 5,               // cada cuántos aciertos sale el globo de premio
  sonidos: true,                   // efectos de sonido (campanita de premio)
  decirNuevas: true,               // decir la palabra al mostrarla hasta que la domine
  mostrarBotones: false,           // botones de ayuda (Oír / ¡Bien! / Otra) en pantalla
};

// Tras este nº de fallos en una palabra, salta a otra (vuelve más tarde) para no frustrar
const LIMITE_FALLOS = 4;
function cargarAjustes() {
  try { return { ...AJUSTES_DEFECTO, ...JSON.parse(localStorage.getItem("ajustes") || "{}") }; }
  catch { return { ...AJUSTES_DEFECTO }; }
}
function guardarAjustes() { localStorage.setItem("ajustes", JSON.stringify(ajustes)); }

let ajustes = cargarAjustes();
let mazo = [];          // palabras de esta ronda (barajadas)
let indice = 0;         // posición en el mazo
let aciertos = 0;       // estrellas conseguidas en la ronda
let contadorRecompensa = 0;       // aciertos acumulados hacia el globo
const reconocedor = new Reconocedor();

// ---- Motor de escucha CONTINUO ---------------------------------------------
// Una vez encendido, sigue escuchando solo (aunque falle) sin tener que volver
// a pulsar el micro. En "diversión máxima" se enciende automáticamente.
let escuchando = false;       // ¿el motor de escucha está encendido?
let intentosVacios = 0;       // silencios seguidos (para no escuchar eternamente)
let enCelebracion = false;    // evita avanzar dos veces si se pulsa rápido (✓✓)

// ---- Progreso por palabra (qué domina y qué le cuesta a Daniela) -----------
// Se guarda en el navegador. Alimenta la "práctica inteligente" y el "entreno".
function cargarProgreso() {
  try { return JSON.parse(localStorage.getItem("progreso") || "{}"); }
  catch { return {}; }
}
let progreso = cargarProgreso();
let fallosEstaPalabra = 0;        // fallos en la presentación actual
let guardarProgresoPdte = null;
function guardarProgreso() {
  clearTimeout(guardarProgresoPdte);
  guardarProgresoPdte = setTimeout(
    () => localStorage.setItem("progreso", JSON.stringify(progreso)), 400);
}

const DOM_MAX = 4;            // nivel de dominio máximo
const UMBRAL_FACIL = 2;      // dom >= 2 → la sabe bien (es "fácil")
const UMBRAL_DOMINADA = 3;   // dom >= 3 → dominada (en "entreno" se oculta el dibujo)

function regProg(palabra) {
  if (!progreso[palabra]) progreso[palabra] = { ok: 0, ko: 0, dom: 0 };
  return progreso[palabra];
}
function nivelDom(p) { return (progreso[p.palabra] && progreso[p.palabra].dom) || 0; }

function marcarAcierto(p) {
  if (p.esSilaba) { subirDomSil(p.familiaId, p.texto, fallosEstaPalabra); return; }
  const r = regProg(p.palabra);
  r.ok++;
  if (fallosEstaPalabra === 0) r.dom = Math.min(DOM_MAX, r.dom + 1);
  guardarProgreso();
}
function marcarFallo(p) {
  if (p.esSilaba) { bajarDomSil(p.familiaId, p.texto); fallosEstaPalabra++; return; }
  const r = regProg(p.palabra);
  r.ko++;
  r.dom = Math.max(0, r.dom - 1);
  fallosEstaPalabra++;
  guardarProgreso();
}

// ============================================================================
//  CURRÍCULO SILÁBICO  ·  sistema inteligente para el modo "Lectura Silábica"
//
//  Cada sílaba tiene su propio dominio (dom 0-5) en localStorage "prog-sil".
//  Clave: "m:MA", "p:PE", etc.  (familiaId + ":" + texto de la sílaba)
//
//  Algoritmo automático:
//  1. La familia activa es la primera con alguna sílaba sin dominar.
//  2. Dentro de la familia se van INTRODUCIENDO sílabas de una en una:
//     - Se introduce la siguiente sílaba cuando la anterior tiene dom ≥ 2.
//  3. La sesión mezcla: ~3 sílabas conocidas (dom > 0, las más flojas primero)
//     + 1 nueva (dom = 0). Si todo está dominado (dom ≥ DOM_SIL_OK), avanza.
//  4. Cuando toda la familia está dominada → se desbloquea la siguiente.
// ============================================================================

const DOM_SIL_OK   = 4;   // dom ≥ este valor → sílaba dominada
const DOM_SIL_INTRO = 2;  // dom ≥ este valor → introduce la siguiente sílaba

function cargarProgresoSilabico() {
  try { return JSON.parse(localStorage.getItem("prog-sil") || "{}"); }
  catch { return {}; }
}
let progresoSil = cargarProgresoSilabico();
function guardarProgresoSilabico() {
  localStorage.setItem("prog-sil", JSON.stringify(progresoSil));
}

function claveSil(familiaId, texto) { return familiaId + ":" + texto; }

function domSil(familiaId, texto) {
  return (progresoSil[claveSil(familiaId, texto)] || { dom: 0 }).dom;
}

function subirDomSil(familiaId, texto, fallos) {
  const k = claveSil(familiaId, texto);
  if (!progresoSil[k]) progresoSil[k] = { dom: 0, ok: 0, ko: 0 };
  progresoSil[k].ok++;
  if (fallos === 0) progresoSil[k].dom = Math.min(5, progresoSil[k].dom + 1);
  guardarProgresoSilabico();
}

function bajarDomSil(familiaId, texto) {
  const k = claveSil(familiaId, texto);
  if (!progresoSil[k]) progresoSil[k] = { dom: 0, ok: 0, ko: 0 };
  progresoSil[k].ko++;
  progresoSil[k].dom = Math.max(0, progresoSil[k].dom - 1);
  guardarProgresoSilabico();
}

// Devuelve true si toda la familia está dominada (dom ≥ DOM_SIL_OK en todas)
function familiaCompletada(familia) {
  return familia.silabas.every((s) => domSil(familia.id, s.texto) >= DOM_SIL_OK);
}

// Primera familia con sílabas sin dominar (la familia activa del currículo)
function familiaActiva() {
  return FAMILIAS_SILABICAS.find((f) => !familiaCompletada(f)) || FAMILIAS_SILABICAS[0];
}

// Sílabas "introducidas" en una familia: aquellas que ya se han mostrado alguna
// vez (dom > 0) O que debemos mostrar por primera vez según el avance.
function silabasIntroducidas(familia) {
  const sils = familia.silabas;
  // Encuentra hasta dónde llegamos: la primera sílaba sin introdución previa
  let limite = 0;
  for (let i = 0; i < sils.length; i++) {
    if (domSil(familia.id, sils[i].texto) > 0) { limite = i + 1; continue; }
    // Esta sílaba tiene dom=0 (nunca introducida). ¿Podemos introducirla?
    // Sí si la anterior ya tiene dom ≥ DOM_SIL_INTRO (o es la primera)
    const anteriorOK = i === 0 || domSil(familia.id, sils[i - 1].texto) >= DOM_SIL_INTRO;
    if (anteriorOK) { limite = i + 1; } // introducir esta también
    break;
  }
  return sils.slice(0, Math.max(1, limite));
}

// Construye la secuencia de sílabas para la sesión silábica automática.
// Devuelve objetos con la forma que espera mostrarPalabra / evaluar.
function construirSecuenciaSilabica() {
  // En modo auto: usa la familia activa del currículo
  // En modo manual: mezcla todas las familias seleccionadas por el adulto
  let introducidas;
  let familia;  // solo se usa para guardar dominio en auto
  if (ajustes.silabicaAuto) {
    familia = familiaActiva();
    introducidas = silabasIntroducidas(familia).map((s) => ({ ...s, _fid: familia.id }));
  } else {
    const fams = FAMILIAS_SILABICAS.filter((f) => ajustes.silabicaFamilias.includes(f.id));
    if (fams.length === 0) fams.push(FAMILIAS_SILABICAS[0]);
    introducidas = fams.flatMap((f) => f.silabas.map((s) => ({ ...s, _fid: f.id })));
  }

  const fid = (s) => s._fid || (familia && familia.id) || "m";

  const conocidas = introducidas.filter((s) => domSil(fid(s), s.texto) > 0)
    .sort((a, b) => domSil(fid(a), a.texto) - domSil(fid(b), b.texto));
  const nuevas = introducidas.filter((s) => domSil(fid(s), s.texto) === 0);

  // Secuencia: 3 conocidas + 1 nueva (patrón adaptado como en la lectura global)
  const sec = [];
  let ki = 0, ni = 0;
  const totalConocidas = conocidas.length, totalNuevas = nuevas.length;
  while (ki < totalConocidas || ni < totalNuevas) {
    for (let k = 0; k < 3 && ki < totalConocidas; k++) sec.push(conocidas[ki++]);
    if (ni < totalNuevas) sec.push(nuevas[ni++]);
  }
  // Si solo hay nuevas (inicio absoluto), ponlas directamente
  if (sec.length === 0) sec.push(...nuevas);
  if (sec.length === 0) sec.push(...introducidas);   // red de seguridad: nunca vacío
  // Repite la secuencia hasta tener al menos 8 ítems (para que la ronda no sea muy corta)
  const base = sec.slice();
  while (sec.length > 0 && sec.length < 8) sec.push(...base);

  return sec.slice(0, Math.max(8, sec.length)).map((s) => ({
    esSilaba:   true,
    familiaId:  fid(s),
    texto:      s.texto,
    variantes:  s.variantes,
    palabra:    s.texto,
    pictograma: null,
  }));
}

// ---- Fonemas (sonidos) -----------------------------------------------------
// Deriva el sonido inicial de la palabra (con las reglas del español).
function fonemaInicial(palabra) {
  const w = palabra.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const c = w[0], n = w[1];
  if ("aeiou".includes(c)) return null;     // empieza por vocal → sin fonema consonántico
  if (c === "h") return null;               // h muda
  if (c === "c") {
    if (n === "h") return "CH";
    if (n === "e" || n === "i") return "Z"; // ce, ci → /θ/
    return "K";                             // ca, co, cu, cl, cr
  }
  if (c === "q") return "K";
  if (c === "g") return (n === "e" || n === "i") ? "J" : "G";
  if (c === "v") return "B";                // suena /b/
  if (c === "z") return "Z";
  if (c === "y") return "Y";
  return c.toUpperCase();                    // p, m, s, l, t, f, b, d, n, r, j, ñ...
}
function fonemaDe(p) { return p.fonema || fonemaInicial(p.palabra); }

// Cómo suena cada fonema (pista para el adulto y la niña)
const FONEMAS_INFO = {
  S: { nombre: "S", pista: "sssss, como una serpiente" },
  P: { nombre: "P", pista: "p-p-p, explota con los labios" },
  M: { nombre: "M", pista: "mmmm, rico rico" },
  L: { nombre: "L", pista: "lll, lengua arriba" },
  T: { nombre: "T", pista: "t-t-t" },
  F: { nombre: "F", pista: "fffff, soplando" },
  B: { nombre: "B", pista: "b-b-b, con los labios" },
  G: { nombre: "G", pista: "g-g-g, en la garganta" },
  K: { nombre: "K (c/qu)", pista: "k-k-k (ca, co, cu)" },
  D: { nombre: "D", pista: "d-d-d, lengua en los dientes" },
  N: { nombre: "N", pista: "nnnn" },
  R: { nombre: "R", pista: "rrrr, como un motor" },
  Z: { nombre: "Z/C", pista: "zzz (za, ce, ci)" },
  J: { nombre: "J/G", pista: "jjj, en la garganta" },
  CH: { nombre: "CH", pista: "ch-ch, como el tren" },
  Y: { nombre: "Y/LL", pista: "y, como llave" },
};
// Orden preferido en el panel
const ORDEN_FONEMAS = ["S", "P", "M", "L", "T", "F", "B", "G", "K", "D", "N", "R", "Z", "J", "CH", "Y"];

// Cómo lo pronuncia la app como MODELO (alargado para las continuas; repetido
// para las explosivas). Es una aproximación para el lector de voz.
const FONEMA_SONIDO = {
  S: "ssssss", F: "ffffff", M: "mmmmm", N: "nnnnn", L: "lllll", R: "rrrrrr",
  P: "p p p", T: "t t t", K: "k k k", B: "b b b", D: "d d d", G: "g g g",
  Z: "zzzzz", J: "jjjjj", CH: "ch ch ch", Y: "yyyy",
};
function sonidoDe(p) {
  const f = fonemaDe(p);
  return FONEMA_SONIDO[f] || (f ? f.toLowerCase() : "");
}

// Fonemas que de verdad tienen palabras (al menos 2) en todo el juego
function fonemasDisponibles() {
  const cuenta = {};
  PALABRAS.forEach((p) => { const f = fonemaDe(p); if (f) cuenta[f] = (cuenta[f] || 0) + 1; });
  return ORDEN_FONEMAS.filter((f) => (cuenta[f] || 0) >= 2);
}

// ---- Atajos al DOM ---------------------------------------------------------
const $ = (sel) => document.querySelector(sel);
const elPicto   = $("#pictograma");
const elPalabra = $("#palabra");
const elMic     = $("#boton-mic");
const elEstado  = $("#estado");
const elEstrellas = $("#estrellas");
const elFeedback = $("#feedback");
const elTarjeta = $("#tarjeta");
const elPool = $("#construir-pool");
const elBarraAdulto = document.querySelector(".barra-adulto");
const elTurno = $("#turno");

// ---- Semáforo de turno ------------------------------------------------------
// Señal GRANDE de quién habla ahora, para que la niña sepa cuándo le toca:
//   hablando  (naranja 🔊) → habla la app: escucha
//   escuchando (verde 🎤)  → el micro capta de verdad: ¡le toca a ella!
//   oyendo    (verde 👂)   → la app está oyendo su voz (feedback de reacción)
const TURNOS = {
  hablando:   { icono: "🔊", texto: "Escucha…"   },
  escuchando: { icono: "🎤", texto: "¡Ahora tú!" },
  oyendo:     { icono: "👂", texto: "Te oigo…"   },
};
function ponerTurno(estado) {
  if (!elTurno) return;
  if (estado && elTurno.classList.contains(estado)) return;  // ya está puesto
  elTurno.classList.remove("hablando", "escuchando", "oyendo");
  if (estado && TURNOS[estado]) {
    elTurno.querySelector(".turno-icono").textContent = TURNOS[estado].icono;
    elTurno.querySelector(".turno-texto").textContent = TURNOS[estado].texto;
    elTurno.classList.add(estado);
  }
}

// Muestra u oculta los botones de ayuda (Oír / ¡Bien! / Otra).
// Si el dispositivo NO reconoce voz (p. ej. iPhone), se muestran igualmente
// porque el botón ✓ es la única forma de avanzar.
function actualizarBotonesAyuda() {
  if (!elBarraAdulto) return;
  const mostrar = ajustes.mostrarBotones || !reconocedor.soportado;
  elBarraAdulto.style.display = mostrar ? "" : "none";
}

// Colores de globo (claro, oscuro) para el modo Diversión: cambian en cada palabra
const COLORES_GLOBO = [
  ["#ff8fb8", "#e8447b"], // rosa
  ["#7fd1ff", "#2f8fd6"], // azul
  ["#9be58a", "#3fae3f"], // verde
  ["#ffd36b", "#f0a01e"], // amarillo
  ["#c2a3ff", "#8a5cf0"], // morado
  ["#ff9f6b", "#e8632b"], // naranja
];
function colorearGlobo() {
  const c = COLORES_GLOBO[Math.floor(Math.random() * COLORES_GLOBO.length)];
  elTarjeta.style.setProperty("--globo-1", c[0]);
  elTarjeta.style.setProperty("--globo-2", c[1]);
}

// ============================================================================
//  PREPARAR LA RONDA
// ============================================================================
function barajar(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ---- Silabificador (parte una palabra en sílabas, reglas del español) ------
const SIL_CLUSTERS = new Set(["ch","ll","rr","pr","br","tr","dr","cr","gr","fr","pl","bl","cl","gl","fl","tl"]);
const SIL_VOC = "aeiouáéíóúü", SIL_FUERTE = "aeoáéó", SIL_DEBIL_ACC = "íú";
const esVocal = (c) => SIL_VOC.includes(c);
function esDiptongo(a, b) {
  if (SIL_DEBIL_ACC.includes(a) || SIL_DEBIL_ACC.includes(b)) return false;
  if (SIL_FUERTE.includes(a) && SIL_FUERTE.includes(b)) return false;
  return true;
}
function dividirSilabas(palabra) {
  const w = palabra.toLowerCase().replace(/[^a-záéíóúüñ]/g, "");
  if (!w) return [palabra];
  const nucleos = [];
  let i = 0;
  while (i < w.length) {
    if (esVocal(w[i])) {
      let j = i + 1;
      while (j < w.length && esVocal(w[j]) && esDiptongo(w[j - 1], w[j])) j++;
      nucleos.push([i, j]); i = j;
    } else i++;
  }
  if (nucleos.length <= 1) return [w];
  const cortes = [];
  for (let n = 0; n < nucleos.length - 1; n++) {
    const finIzq = nucleos[n][1], iniDer = nucleos[n + 1][0];
    const cons = w.slice(finIzq, iniDer), k = cons.length;
    let corte;
    if (k <= 1) corte = finIzq;
    else if (k === 2) corte = SIL_CLUSTERS.has(cons) ? finIzq : finIzq + 1;
    else if (k === 3) corte = SIL_CLUSTERS.has(cons.slice(1)) ? finIzq + 1 : finIzq + 2;
    else corte = finIzq + 2;
    cortes.push(corte);
  }
  const sil = []; let start = 0;
  for (const c of cortes) { sil.push(w.slice(start, c)); start = c; }
  sil.push(w.slice(start));
  return sil;
}

// Estado del modo "Construir la palabra"
let construirObjetivo = [];   // sílabas correctas en orden
let construirPuestas = 0;     // cuántas ha colocado bien

// Filtra las palabras según el modo de juego elegido por el adulto
function palabrasFiltradas() {
  if (ajustes.modo === "silabica") return construirSecuenciaSilabica();
  if (ajustes.modo === "construir") {
    // palabras de 2 a 4 sílabas (para que haya varias piezas, sin pasarse)
    return PALABRAS.filter((p) => p.silabas >= 2 && p.silabas <= 4);
  }
  if (ajustes.modo === "categoria") {
    return PALABRAS.filter((p) => ajustes.categorias.includes(p.categoria));
  }
  if (ajustes.modo === "fonema") {
    return PALABRAS.filter((p) => ajustes.fonemas.includes(fonemaDe(p)));
  }
  return PALABRAS.filter(
    (p) => ajustes.silabas.includes(p.silabas) && ajustes.tipos.includes(p.tipo)
  );
}

// PRÁCTICA INTELIGENTE: ordena la ronda mezclando ~3 que domina + 1 que cuesta,
// para que sea poco frustrante pero practique igualmente las difíciles.
function construirSecuencia(lista) {
  if (!ajustes.inteligente) return barajar(lista);
  const faciles = barajar(lista.filter((p) => nivelDom(p) >= UMBRAL_FACIL));
  const dificiles = barajar(lista.filter((p) => nivelDom(p) < UMBRAL_FACIL));
  // Si todas son fáciles o todas difíciles (p. ej. al empezar), barajar normal
  if (faciles.length === 0 || dificiles.length === 0) return barajar(lista);
  const sec = [];
  let fi = 0, di = 0;
  while (fi < faciles.length || di < dificiles.length) {
    for (let k = 0; k < 3 && fi < faciles.length; k++) sec.push(faciles[fi++]);
    if (di < dificiles.length) sec.push(dificiles[di++]);
  }
  return sec;
}

function prepararMazo() {
  document.body.classList.toggle("modo-silabica", ajustes.modo === "silabica");
  document.body.classList.toggle("modo-construir", ajustes.modo === "construir");
  const lista = palabrasFiltradas();
  mazo = ajustes.modo === "silabica" ? lista : construirSecuencia(lista);
  indice = 0;
  aciertos = 0;
  if (mazo.length === 0) {
    elPalabra.textContent = "—";
    elEstado.textContent = "Elige opciones en ⚙️";
    return;
  }
  mostrarPalabra();
}

function palabraActual() { return mazo[indice]; }

// Precarga los dibujos de las PRÓXIMAS palabras para que aparezcan al instante.
function precargarSiguientePicto() {
  for (let i = 1; i <= 2; i++) {
    const sig = mazo[indice + i];
    if (sig && sig.pictograma) { const im = new Image(); im.src = `img/pictogramas/${sig.pictograma}`; }
  }
}

// Texto que la app PRONUNCIA. Las sílabas se dicen en minúscula para que el
// sintetizador las lea como sílaba ("ma") y no deletreadas ("eme a").
function vozDe(p) {
  if (!p) return "";
  return p.esSilaba ? p.texto.toLowerCase() : p.palabra;
}

// Factor de velocidad de la voz modelo (lo elige el adulto en el panel).
function factorVelocidad() {
  if (ajustes.velocidad === "muylenta") return 0.6;
  if (ajustes.velocidad === "lenta") return 0.78;
  return 1;
}
// Pronuncia la palabra/sílaba actual como MODELO, a la velocidad elegida.
function decirModelo(p, base = 0.85) {
  decirEnVozAlta(vozDe(p), { rate: base * factorVelocidad() });
}

// Nivel de dominio de lo que se muestra (palabra o sílaba)
function domDe(p) {
  return p.esSilaba ? domSil(p.familiaId, p.texto) : nivelDom(p);
}

// ---- Efectos de sonido (campanita de premio, sin archivos) -----------------
let audioCtx = null;
function tono(freq, t0, dur, vol = 0.2) {
  const o = audioCtx.createOscillator(), g = audioCtx.createGain();
  o.type = "sine"; o.frequency.value = freq;
  o.connect(g); g.connect(audioCtx.destination);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.start(t0); o.stop(t0 + dur);
}
function sonar(frecuencias, vol) {
  if (!ajustes.sonidos) return;
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume();
    const t = audioCtx.currentTime;
    frecuencias.forEach((f, i) => tono(f, t + i * 0.09, 0.18, vol));
  } catch { /* sin audio: no pasa nada */ }
}
const sonarAcierto = () => sonar([523.25, 659.25, 783.99], 0.18);          // do-mi-sol
const sonarPremio  = () => sonar([523.25, 659.25, 783.99, 1046.5], 0.22);  // fanfarria
// Ritual de turno: campanita = "atenta, voy a hablar" · pip = "¡te toca a ti!"
const sonarAtencion = () => sonar([880], 0.10);                            // la5, suave
const sonarTurno    = () => sonar([1318.5], 0.16);                         // mi6, pip claro

// ---- Confeti de celebración (emojis que caen, sin archivos) -----------------
function confeti() {
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const capa = document.createElement("div");
  capa.className = "confeti-capa";
  const emojis = ["🎉", "⭐", "✨", "💖", "🌟", "🎊"];
  for (let i = 0; i < 14; i++) {
    const s = document.createElement("span");
    s.className = "confeti";
    s.textContent = emojis[Math.floor(Math.random() * emojis.length)];
    s.style.left = Math.random() * 100 + "vw";
    s.style.animationDelay = (Math.random() * 0.25).toFixed(2) + "s";
    s.style.fontSize = (1.4 + Math.random() * 1.8).toFixed(1) + "rem";
    capa.appendChild(s);
  }
  document.body.appendChild(capa);
  setTimeout(() => capa.remove(), 1800);
}

// ---- Estadísticas diarias (aciertos por día → racha y totales) -------------
function cargarStats() {
  try { return JSON.parse(localStorage.getItem("stats") || "{}"); } catch { return {}; }
}
let stats = cargarStats();
function diaISO(d = new Date()) {
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") +
    "-" + String(d.getDate()).padStart(2, "0");
}
function registrarAciertoStats() {
  const k = diaISO();
  stats[k] = (stats[k] || 0) + 1;
  localStorage.setItem("stats", JSON.stringify(stats));
}
function rachaDias() {
  let n = 0; const d = new Date();
  while (stats[diaISO(d)] > 0) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
function totalAciertos() {
  return Object.values(stats).reduce((a, b) => a + b, 0);
}

// ---- Copia de seguridad del progreso (exportar / importar) -----------------
const CLAVES_GUARDADAS = ["ajustes", "progreso", "prog-sil", "stats", "lectura-ajustes-v1", "lectura-progreso-v1"];
function exportarDatos() {
  const data = { _app: "daniela-hablar", fecha: new Date().toISOString() };
  CLAVES_GUARDADAS.forEach((k) => { try { data[k] = JSON.parse(localStorage.getItem(k) || "null"); } catch {} });
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = `daniela-progreso-${diaISO()}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function importarDatos(file) {
  const r = new FileReader();
  r.onload = () => {
    try {
      const d = JSON.parse(r.result);
      CLAVES_GUARDADAS.forEach((k) => { if (d[k] != null) localStorage.setItem(k, JSON.stringify(d[k])); });
      location.reload();
    } catch { alert("No se pudo leer la copia de seguridad."); }
  };
  r.readAsText(file);
}

function mostrarPalabra() {
  const p = palabraActual();
  if (!p) return;
  fallosEstaPalabra = 0;
  enCelebracion = false;        // nueva palabra: listo para volver a aceptar aciertos
  ponerTurno(null);             // el semáforo se enciende cuando toque hablar/escuchar
  if (ajustes.diversion) colorearGlobo();   // cada globo, un color distinto

  // Entrada suave del contenido (fundido) cada vez que cambia la palabra
  elTarjeta.classList.remove("entra");
  void elTarjeta.offsetWidth;   // reinicia la animación
  elTarjeta.classList.add("entra");

  // El pool de sílabas solo se ve en modo "Construir"
  if (elPool) elPool.hidden = ajustes.modo !== "construir";

  elPalabra.classList.toggle("letra-ligada", !!p.esSilaba && ajustes.silabicaMinusculas);

  if (ajustes.modo === "construir") {
    mostrarConstruir(p);
    elEstado.textContent = "Toca las sílabas en orden 👇";
    elTarjeta.classList.remove("acierto", "reventando");
    actualizarEstrellas();
    return;   // este modo se juega tocando, sin micro
  }

  if (p.esSilaba) {
    // ── Modo Lectura Silábica: sin pictograma, texto grande ──────────────────
    elPicto.style.display = "none";
    elTarjeta.classList.add("solo-texto");
    elPalabra.textContent = ajustes.silabicaMinusculas ? p.texto.toLowerCase() : p.texto;
  } else {
    // ── Modo Lectura Global: palabra + dibujo (comportamiento original) ───────
    elPicto.src = `img/pictogramas/${p.pictograma}`;
    elPicto.alt = p.palabra;
    elPalabra.textContent = p.palabra;

    let conDibujo = true;
    if (ajustes.imagen === "lectura") conDibujo = false;
    else if (ajustes.imagen === "entreno") conDibujo = nivelDom(p) < UMBRAL_DOMINADA;
    elPicto.style.display = conDibujo ? "" : "none";
    elTarjeta.classList.toggle("solo-texto", !conDibujo);

    precargarSiguientePicto();   // transición instantánea a la próxima palabra
  }

  elEstado.textContent = ajustes.diversion
    ? "¡Di la palabra y explota el globo! 🎈"
    : reconocedor.soportado
      ? "Toca el micro y di la palabra"
      : "Toca ✓ cuando lo diga bien";
  elTarjeta.classList.remove("acierto", "reventando");
  actualizarEstrellas();
  actualizarBotonSonido();

  // Si ya está jugando (micro encendido), di la palabra/sílaba si es nueva y
  // luego escucha. Si todavía NO ha pulsado el micro, no se dice nada aún: se
  // dirá en cuanto lo pulse (así no se pierde la voz por el bloqueo del navegador
  // ni se dice mientras ella no está atenta).
  if (puedeEscuchar()) decirSiNuevaYEscuchar(p);
}

// Dice la palabra/sílaba si aún no la domina y, al terminar, empieza a escuchar.
// Ritual de turno (siempre igual, para que lo aprenda):
//   campanita → la app dice SOLO la palabra → pip → le toca a ella.
function decirSiNuevaYEscuchar(p) {
  if (!p) return;
  const reanudar = () => { if (puedeEscuchar()) escucharUnaVez(); };
  if (ajustes.decirNuevas && reconocedor.soportado && domDe(p) < UMBRAL_DOMINADA) {
    ponerTurno("hablando");
    sonarAtencion();
    setTimeout(() => decirEnVozAlta(vozDe(p), {
      rate: 0.85 * factorVelocidad(),
      alFinal: reanudar,
    }), 200);
  } else {
    reanudar();
  }
}

// ============================================================================
//  MODO "CONSTRUIR LA PALABRA"  ·  se juega tocando las sílabas en orden
// ============================================================================
function mostrarConstruir(p) {
  construirObjetivo = dividirSilabas(p.palabra);
  construirPuestas = 0;
  // El dibujo (significado) siempre visible; la palabra se va construyendo
  elPicto.src = `img/pictogramas/${p.pictograma}`;
  elPicto.alt = p.palabra;
  elPicto.style.display = "";
  elTarjeta.classList.remove("solo-texto");
  renderHuecos();
  renderPool();
  precargarSiguientePicto();
}

// Pinta los huecos: sílabas colocadas + puntos para las que faltan
function renderHuecos() {
  elPalabra.innerHTML = construirObjetivo.map((s, i) =>
    i < construirPuestas
      ? `<span class="hueco lleno">${s.toUpperCase()}</span>`
      : `<span class="hueco">${"·".repeat(s.length)}</span>`
  ).join("");
}

// Pinta las piezas de sílabas barajadas
function renderPool() {
  if (!elPool) return;
  elPool.innerHTML = "";
  barajar(construirObjetivo.map((s, i) => ({ s, i }))).forEach(({ s }) => {
    const b = document.createElement("button");
    b.className = "silaba-chip";
    b.textContent = s.toUpperCase();
    b.onclick = () => tocarSilaba(s, b);
    elPool.appendChild(b);
  });
}

function tocarSilaba(s, btn) {
  if (enCelebracion) return;
  const esperada = construirObjetivo[construirPuestas];
  if (s.toLowerCase() === (esperada || "").toLowerCase()) {
    construirPuestas++;
    btn.disabled = true;
    btn.classList.add("usada");
    decirModelo({ esSilaba: true, texto: s });   // dice la sílaba
    sonarAcierto();
    renderHuecos();
    if (construirPuestas >= construirObjetivo.length) {
      decirEnVozAlta(palabraActual().palabra, { rate: 0.85 * factorVelocidad() }); // lee la palabra entera
      setTimeout(acertar, 700);                  // ¡palabra completa!
    }
  } else {
    btn.classList.add("mal");
    setTimeout(() => btn.classList.remove("mal"), 450);
  }
}

function actualizarEstrellas() {
  // En rondas cortas: una estrella por acierto + un punto por palabra que falta.
  // En rondas largas (muchas palabras): un contador compacto, para no desbordar
  // la cabecera ni tapar el engranaje de ajustes.
  const MAX_CELDAS = 10;
  if (mazo.length <= MAX_CELDAS) {
    elEstrellas.textContent =
      "⭐".repeat(aciertos) + "·".repeat(Math.max(0, mazo.length - aciertos));
  } else {
    elEstrellas.textContent = aciertos > 0 ? `⭐ ${aciertos}` : "·····";
  }
}

// Botón de la pantalla de juego para activar/desactivar el sonido modelo.
// Solo aparece en el modo "Por sonidos".
const elBotonSonido = $("#boton-sonido");
function actualizarBotonSonido() {
  // Oculto temporalmente: el sintetizador de voz dice "ese ese ese" en lugar del fonema puro.
  // Se reactivará cuando se añadan audios grabados por el adulto.
  elBotonSonido.hidden = true;
}

// ============================================================================
//  ¡ACIERTO!  ·  celebración y avance
// ============================================================================
function acertar() {
  if (enCelebracion) return;     // ya estamos celebrando: ignora toques repetidos
  enCelebracion = true;
  limpiarSilencio();
  if (navigator.vibrate) navigator.vibrate(60);   // vibración suave de premio (Android)
  reconocedor.parar();           // detiene la captación actual (el motor sigue "encendido")
  elMic.classList.remove("pista", "escuchando");
  ponerTurno(null);              // fin del turno: ahora toca celebrar
  const p = palabraActual();
  if (p) marcarAcierto(p);       // registra el progreso de esta palabra
  registrarAciertoStats();       // suma al contador del día (racha/totales)
  aciertos++;
  contadorRecompensa++;
  actualizarEstrellas();
  sonarAcierto();
  celebrar();
  const animos = ["¡Muy bien!", "¡Genial!", "¡Bravo!", "¡Estupendo!", "¡Campeona!", "¡Perfecto!"];
  decirEnVozAlta(animos[Math.floor(Math.random() * animos.length)], { pitch: 1.2 });

  // MODO DIVERSIÓN: el propio globo (la tarjeta) explota y aparece otro
  if (ajustes.diversion) {
    elTarjeta.classList.add("reventando");
    setTimeout(siguiente, 1200);
    return;
  }

  elTarjeta.classList.add("acierto");
  // Cada N aciertos (acumulados, sin necesidad de racha) → recompensa del globo
  if (contadorRecompensa >= (ajustes.recompensaCada || 5)) {
    contadorRecompensa = 0;
    setTimeout(lanzarGlobo, 1500);
  } else {
    setTimeout(siguiente, 1700);
  }
}

function celebrar() {
  elFeedback.textContent = ["🎉", "🌟", "👏", "💖", "🥳"][Math.floor(Math.random() * 5)];
  elFeedback.classList.add("mostrar");
  confeti();
  setTimeout(() => elFeedback.classList.remove("mostrar"), 1500);
}

// ============================================================================
//  RECOMPENSA GRANDE  ·  un globo vuela por la pantalla y hay que explotarlo
// ============================================================================
const capaGlobo = $("#globo-capa");
const globoVuelo = $("#globo-vuelo");
const elGlobo = $("#globo");
let globoActivo = false;

function lanzarGlobo() {
  globoActivo = true;
  capaGlobo.classList.add("activa");
  capaGlobo.classList.remove("explotada");
  elGlobo.textContent = "🎈";
  elGlobo.classList.remove("explotando");
  // Posición horizontal de partida aleatoria, para que "vuele" distinto cada vez
  globoVuelo.style.setProperty("--inicio-x", (10 + Math.random() * 70) + "vw");
  globoVuelo.style.setProperty("--fin-x", (10 + Math.random() * 70) + "vw");
  decirEnVozAlta("¡Premio! Explota el globo", { rate: 0.9 });
}

function explotarGlobo() {
  if (!globoActivo) return;
  globoActivo = false;
  capaGlobo.classList.add("explotada");   // congela el vuelo en su sitio
  elGlobo.textContent = "💥";
  elGlobo.classList.add("explotando");
  sonarPremio();
  decirEnVozAlta("¡Bravo!", { pitch: 1.3 });
  // Lluvia de confeti
  confeti();
  elFeedback.textContent = "🎊";
  elFeedback.classList.add("mostrar");
  setTimeout(() => elFeedback.classList.remove("mostrar"), 1400);
  setTimeout(() => {
    capaGlobo.classList.remove("activa");
    siguiente();
  }, 1100);
}

function siguiente() {
  const ultima = palabraActual();
  indice++;
  if (indice >= mazo.length) {
    // Ronda terminada: rehace la secuencia (vuelve a aplicar la práctica
    // inteligente con el progreso ya actualizado). Juego sin fin, sin pantallas
    // de "fin" que puedan frustrar.
    const lista = palabrasFiltradas();
    mazo = ajustes.modo === "silabica" ? lista : construirSecuencia(lista);
    indice = 0;
    aciertos = 0;
    // Evita empezar la nueva ronda con la misma palabra que acaba de salir
    if (mazo.length > 1 && ultima && mazo[0] &&
        (mazo[0].palabra === ultima.palabra)) {
      mazo.push(mazo.shift());
    }
  }
  mostrarPalabra();
}

// ============================================================================
//  MOTOR DE ESCUCHA CONTINUO
//  Una vez encendido, escucha una y otra vez SOLO (aunque falle) sin que ella
//  tenga que volver a pulsar. Si acierta, avanza; si falla, le da el modelo de
//  voz y vuelve a escuchar. Se apaga al volver a pulsar el micro.
// ============================================================================

// ¿Puede (re)escuchar ahora? Sí si el motor está encendido y el panel cerrado.
function puedeEscuchar() {
  return escuchando && !panel.classList.contains("abierto");
}

// ---- Mantener la pantalla encendida mientras se juega -----------------------
let wakeLock = null;
async function pedirWakeLock() {
  try {
    if ("wakeLock" in navigator && document.visibilityState === "visible") {
      wakeLock = await navigator.wakeLock.request("screen");
    }
  } catch { /* sin soporte o denegado: no pasa nada */ }
}
// Si se vuelve a la app (cambió de pestaña), recupera el bloqueo
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") pedirWakeLock();
});

// Pulsar el micro: enciende o apaga el motor (interruptor)
function alPulsarMic() {
  if (escuchando) { pararMotorEscucha(); return; }
  if (!reconocedor.soportado) {
    elEstado.textContent = "Este navegador no oye. Usa Chrome o el botón ✓";
    return;
  }
  escuchando = true;
  intentosVacios = 0;
  pedirWakeLock();
  decirSiNuevaYEscuchar(palabraActual());   // dice la palabra/sílaba actual y luego escucha
}

function pararMotorEscucha() {
  escuchando = false;
  limpiarSilencio();
  reconocedor.parar();
  elMic.classList.remove("escuchando");
  ponerTurno(null);
  if (!ajustes.diversion && ajustes.modo !== "construir")
    elEstado.textContent = "Toca el micro y di la palabra";
}

// Contador de silencio: si no empieza a hablar en unos segundos, se le repite
// el modelo (SIN contar como error). El tiempo lo elige el adulto en el panel.
let temporizadorSilencio = null;
function limpiarSilencio() { clearTimeout(temporizadorSilencio); temporizadorSilencio = null; }
function msEspera() { return (ajustes.esperaSegundos || 5) * 1000; }

// Una captación de voz. Al terminar, decide si sigue escuchando.
function escucharUnaVez() {
  if (!puedeEscuchar()) return;
  const p = palabraActual();
  if (!p) return;
  elMic.classList.remove("pista");

  let resuelto = false;
  const cerrar = () => { resuelto = true; limpiarSilencio(); };

  reconocedor.escuchar({
    // El micro está captando DE VERDAD (el motor tarda ~0,5-1 s en arrancar):
    // pip de turno + luz verde. Hasta este momento, hablar no servía de nada.
    onListo: () => {
      if (resuelto || !escuchando) return;
      if (!ajustes.diversion) sonarTurno();   // en diversión reinicia sin parar: sin pip
      elMic.classList.add("escuchando");
      ponerTurno("escuchando");
      if (!ajustes.diversion) elEstado.textContent = "¡Ahora tú! 🎤";
      // El tiempo de turno empieza a contar cuando de verdad puede hablar
      if (!ajustes.diversion) {
        limpiarSilencio();
        temporizadorSilencio = setTimeout(() => {
          if (resuelto) return; cerrar();
          reconocedor.parar();
          manejarSilencio(p);
        }, msEspera());
      }
    },
    // Está empezando a hablar: enséñale que la app la oye (y sin contar silencio)
    onVoz: () => {
      limpiarSilencio();
      ponerTurno("oyendo");
    },
    onResultado: (alternativas, esFinal) => {
      if (resuelto) return;
      ponerTurno("oyendo");   // llegan resultados: la app está reaccionando a su voz
      // Si lo que oye (aunque sea parcial, en vivo) ya coincide → acierta YA,
      // sin esperar a que termine de hablar (mucho más rápido).
      if (evaluar(alternativas, p, ajustes.nivel)) {
        cerrar(); intentosVacios = 0; acertar();
      } else if (esFinal) {
        // Terminó de hablar y no coincidía → cuenta como intento fallido.
        cerrar(); intentosVacios = 0; reintentar(p, false);
      }
      // Parcial que aún no coincide: seguimos escuchando (no hacemos nada).
    },
    onError: (motivo) => {
      if (resuelto) return;
      if (motivo === "aborted") { cerrar(); return; }   // lo paramos a propósito
      if (motivo === "not-allowed" || motivo === "service-not-allowed") {
        cerrar(); pararMotorEscucha();
        elEstado.textContent = "Da permiso al micrófono 🎤";
        return;
      }
      cerrar();
      if (ajustes.diversion) reintentarDiversion();     // modo fiesta: sin contar error
      else manejarSilencio(p);                          // silencio → repetir sin castigo
    },
    onFin: () => { elMic.classList.remove("escuchando"); },
  });
}

// Silencio (no dijo nada): se le repite el modelo SIN contar como error
// (necesitar tiempo para procesar no es fallar), con tope para no agobiar.
function manejarSilencio(p) {
  intentosVacios++;
  const limite = ajustes.modo === "silabica" ? 8 : 5;
  if (intentosVacios > limite) {
    escuchando = false;
    elMic.classList.remove("escuchando", "pista");
    ponerTurno(null);
    elEstado.textContent = "Toca el micro para seguir 🎤";
    return;
  }
  reintentar(p, true);
}

// En diversión el micro está siempre activo y nunca cuenta errores: reintenta solo.
function reintentarDiversion() {
  intentosVacios++;
  if (puedeEscuchar() && intentosVacios <= 14) setTimeout(escucharUnaVez, 250);
  else { escuchando = false; elMic.classList.remove("escuchando"); }
}

// Cuando falla (dijo algo mal) o se queda en silencio: la app pronuncia el
// MODELO LIMPIO (solo la palabra, sin "Es"/"Escucha" — ella repite exactamente
// lo que oye) y, al terminar, vuelve a escuchar sola.
function reintentar(p, porSilencio = false) {
  if (!porSilencio) marcarFallo(p);   // el silencio NO resta: solo se repite el modelo
  elMic.classList.remove("escuchando");
  elTarjeta.classList.add("anima-pista");
  setTimeout(() => elTarjeta.classList.remove("anima-pista"), 700);

  // Tras varios fallos, NO insistir: dice la palabra sola y pasa a otra (volverá luego)
  if (fallosEstaPalabra >= LIMITE_FALLOS && !ajustes.diversion) {
    elEstado.textContent = "Vamos con otra 🙂";
    ponerTurno("hablando");
    decirEnVozAlta(vozDe(p), {
      rate: 0.7 * factorVelocidad(),
      alFinal: () => setTimeout(siguiente, 600),
    });
    return;
  }

  if (!ajustes.diversion) elEstado.textContent = porSilencio ? "¿Cuál es? Escucha 👂" : "Casi… escucha 👂";
  ponerTurno("hablando");
  sonarAtencion();
  setTimeout(() => decirEnVozAlta(vozDe(p), {
    rate: 0.7 * factorVelocidad(),
    alFinal: () => { if (puedeEscuchar()) escucharUnaVez(); },
  }), 200);
}

// ============================================================================
//  MODO DIVERSIÓN MÁXIMA
//  La palabra/pictograma flota como un globo y el micro está siempre activo.
// ============================================================================
function aplicarModoDiversion() {
  document.body.classList.toggle("modo-diversion", !!ajustes.diversion);
  if (ajustes.diversion) {
    if (!escuchando && reconocedor.soportado) { escuchando = true; intentosVacios = 0; }
    elEstado.textContent = "¡Di la palabra y explota el globo! 🎈";
    pedirWakeLock();
    if (puedeEscuchar()) decirSiNuevaYEscuchar(palabraActual());
  } else {
    pararMotorEscucha();
  }
}

// ============================================================================
//  PANEL DEL ADULTO
// ============================================================================
const panel = $("#panel");
function abrirPanel()  {
  panel.classList.add("abierto");
  limpiarSilencio();
  reconocedor.parar();            // pausa la escucha mientras el adulto configura
  ponerTurno(null);
  construirPanel();
}
function cerrarPanel() {
  panel.classList.remove("abierto");
  if (puedeEscuchar()) escucharUnaVez();  // reanuda si el motor seguía encendido
}

// Crea un botón "chip" reutilizable
function chip({ activo, disabled, html, onclick }) {
  const b = document.createElement("button");
  b.className = "chip" + (activo ? " activo" : "");
  b.disabled = !!disabled;
  b.innerHTML = html;
  if (onclick) b.onclick = onclick;
  return b;
}

// Alterna un valor dentro de una lista de selección múltiple (nunca la deja vacía)
function alternar(lista, valor) {
  let nueva = lista.includes(valor) ? lista.filter((x) => x !== valor) : [...lista, valor];
  return nueva.length === 0 ? [valor] : nueva;
}

const MODOS = [
  { id: "silabas",   nombre: "Lectura Global",   emoji: "🖼️", grupo: "global" },
  { id: "categoria", nombre: "Por campos",        emoji: "🗂️", grupo: "global" },
  { id: "fonema",    nombre: "Por sonidos",       emoji: "👄", grupo: "global" },
  { id: "silabica",  nombre: "Lectura Silábica",  emoji: "🔡", grupo: "silabica" },
  { id: "construir", nombre: "Construir palabra", emoji: "🧩", grupo: "construir" },
];

function construirPanel() {
  // --- DIVERSIÓN MÁXIMA (interruptor) ---
  const cdiv = $("#opciones-diversion");
  cdiv.innerHTML = "";
  cdiv.appendChild(chip({
    activo: !!ajustes.diversion,
    html: ajustes.diversion
      ? "🎈 Activado <small>el globo flota y el micro está siempre encendido</small>"
      : "🎈 Activar <small>el globo flota y el micro escucha solo</small>",
    onclick: () => {
      ajustes.diversion = !ajustes.diversion;
      guardarAjustes();
      construirPanel();
      aplicarModoDiversion();
      mostrarPalabra(); // refresca el texto de ayuda de la pantalla
    },
  }));

  // --- MODO DE JUEGO ---
  const cm = $("#opciones-modo");
  cm.innerHTML = "";
  MODOS.forEach((m) => cm.appendChild(chip({
    activo: ajustes.modo === m.id,
    html: `${m.emoji} ${m.nombre}`,
    onclick: () => { ajustes.modo = m.id; guardarAjustes(); construirPanel(); prepararMazo(); },
  })));

  // Mostrar solo la sección del modo elegido
  $("#seccion-silabas").style.display    = ajustes.modo === "silabas"   ? "" : "none";
  $("#seccion-categorias").style.display = ajustes.modo === "categoria" ? "" : "none";
  $("#seccion-fonemas").style.display    = ajustes.modo === "fonema"    ? "" : "none";
  $("#seccion-silabica").style.display   = ajustes.modo === "silabica"  ? "" : "none";

  // --- LECTURA SILÁBICA ---
  const cSil = $("#opciones-silabica");
  if (cSil) {
    cSil.innerHTML = "";

    // Currículo automático vs manual
    cSil.appendChild(chip({
      activo: !!ajustes.silabicaAuto,
      html: ajustes.silabicaAuto
        ? "🤖 Auto: SÍ <small>avanza solo por las familias en orden</small>"
        : "🤖 Auto: NO <small>elige tú las familias</small>",
      onclick: () => { ajustes.silabicaAuto = !ajustes.silabicaAuto; guardarAjustes(); construirPanel(); prepararMazo(); },
    }));

    // Mayúsculas / minúsculas
    cSil.appendChild(chip({
      activo: !!ajustes.silabicaMinusculas,
      html: ajustes.silabicaMinusculas
        ? "🔡 Minúsculas ligadas <small class='letra-ligada'>ma me mi mo mu</small>"
        : "🔠 Mayúsculas <small>MA ME MI MO MU</small>",
      onclick: () => { ajustes.silabicaMinusculas = !ajustes.silabicaMinusculas; guardarAjustes(); construirPanel(); mostrarPalabra(); },
    }));

    // En modo auto: muestra el progreso por familia (info solo)
    if (ajustes.silabicaAuto) {
      const fa = familiaActiva();
      const progDiv = document.createElement("div");
      progDiv.className = "aviso aviso-curriculo";
      const lineas = FAMILIAS_SILABICAS.map((f) => {
        const completada = familiaCompletada(f);
        const esActiva   = f.id === fa.id;
        const dominadas  = f.silabas.filter((s) => domSil(f.id, s.texto) >= DOM_SIL_OK).length;
        const icono = completada ? "✅" : esActiva ? "▶️" : dominadas > 0 ? "🔄" : "🔒";
        const detalle = completada ? "¡dominada!" : esActiva
          ? `${dominadas}/${f.silabas.length} sílabas` : "";
        return `${icono} <b>${f.consonante}</b>${detalle ? " — " + detalle : ""}`;
      });
      progDiv.innerHTML = "<b>Progreso del currículo:</b><br>" + lineas.join(" &nbsp; ");
      cSil.appendChild(progDiv);
    } else {
      // En modo manual: selector de familias
      const famDiv = document.createElement("div");
      famDiv.className = "opciones";
      famDiv.style.marginTop = "10px";
      FAMILIAS_SILABICAS.forEach((f) => {
        famDiv.appendChild(chip({
          activo: ajustes.silabicaFamilias.includes(f.id),
          html: `<b>${f.consonante}</b><small>${f.silabas.map((s)=>s.texto).join(" ")}</small>`,
          onclick: () => {
            ajustes.silabicaFamilias = alternar(ajustes.silabicaFamilias, f.id);
            guardarAjustes(); construirPanel(); prepararMazo();
          },
        }));
      });
      cSil.appendChild(famDiv);
    }

    // Botón reset progreso silábico
    const btnResetSil = document.createElement("button");
    btnResetSil.className = "mini reset";
    btnResetSil.style.marginTop = "10px";
    btnResetSil.textContent = "↺ Reiniciar progreso silábico";
    btnResetSil.onclick = () => {
      progresoSil = {};
      localStorage.removeItem("prog-sil");
      construirPanel(); prepararMazo();
    };
    cSil.appendChild(btnResetSil);
  }

  // --- SONIDOS (FONEMAS) --- solo los que tienen palabras suficientes
  const cf = $("#opciones-fonema");
  cf.innerHTML = "";
  fonemasDisponibles().forEach((f) => {
    const info = FONEMAS_INFO[f] || { nombre: f, pista: "" };
    cf.appendChild(chip({
      activo: ajustes.fonemas.includes(f),
      html: `🔊 ${info.nombre}<small>${info.pista}</small>`,
      onclick: () => { ajustes.fonemas = alternar(ajustes.fonemas, f); guardarAjustes(); construirPanel(); prepararMazo(); },
    }));
  });

  // --- Nº DE SÍLABAS ---
  const cs = $("#opciones-silabas");
  cs.innerHTML = "";
  SILABAS.forEach((s) => {
    const hay = PALABRAS.some((p) => p.silabas === s.id);
    cs.appendChild(chip({
      activo: ajustes.silabas.includes(s.id),
      disabled: !hay,
      html: s.nombre + (hay ? "" : " <small>(próx.)</small>"),
      onclick: () => { ajustes.silabas = alternar(ajustes.silabas, s.id); guardarAjustes(); construirPanel(); prepararMazo(); },
    }));
  });

  // --- TIPO DE SÍLABA --- (disponibilidad según las sílabas elegidas)
  const ct = $("#opciones-tipo");
  ct.innerHTML = "";
  TIPOS.forEach((t) => {
    const hay = PALABRAS.some((p) => p.tipo === t.id && ajustes.silabas.includes(p.silabas));
    ct.appendChild(chip({
      activo: ajustes.tipos.includes(t.id) && hay,
      disabled: !hay,
      html: `${t.emoji} ${t.nombre}` + (hay ? "" : " <small>(no hay)</small>"),
      onclick: () => { ajustes.tipos = alternar(ajustes.tipos, t.id); guardarAjustes(); construirPanel(); prepararMazo(); },
    }));
  });

  // --- CAMPOS SEMÁNTICOS --- (solo categorías que tienen palabras)
  const cc = $("#opciones-categoria");
  cc.innerHTML = "";
  const catsDisponibles = CATEGORIAS.filter((c) => PALABRAS.some((p) => p.categoria === c.id));
  // Atajos: seleccionar todas / ninguna (con tantas categorías ahorra mucho)
  const todasActivas = catsDisponibles.every((c) => ajustes.categorias.includes(c.id));
  cc.appendChild(chip({
    activo: todasActivas,
    html: "✅ Todas",
    onclick: () => {
      ajustes.categorias = todasActivas ? [catsDisponibles[0].id] : catsDisponibles.map((c) => c.id);
      guardarAjustes(); construirPanel(); prepararMazo();
    },
  }));
  catsDisponibles.forEach((c) => {
    cc.appendChild(chip({
      activo: ajustes.categorias.includes(c.id),
      html: `${c.emoji} ${c.nombre}`,
      onclick: () => { ajustes.categorias = alternar(ajustes.categorias, c.id); guardarAjustes(); construirPanel(); prepararMazo(); },
    }));
  });

  // --- APRENDIZAJE: con dibujo / lectura / entreno ---
  const ci = $("#opciones-imagen");
  ci.innerHTML = "";
  [
    { id: "siempre", nombre: "Con dibujo", emoji: "🖼️", ayuda: "dibujo + palabra" },
    { id: "entreno", nombre: "Entreno",    emoji: "🎓", ayuda: "quita el dibujo al dominarla" },
    { id: "lectura", nombre: "Solo leer",  emoji: "🔤", ayuda: "solo la palabra" },
  ].forEach((o) => ci.appendChild(chip({
    activo: ajustes.imagen === o.id,
    html: `${o.emoji} ${o.nombre}<small>${o.ayuda}</small>`,
    onclick: () => { ajustes.imagen = o.id; guardarAjustes(); construirPanel(); mostrarPalabra(); },
  })));

  // --- APRENDIZAJE: práctica inteligente (interruptor) ---
  const cintel = $("#opciones-inteligente");
  cintel.innerHTML = "";
  cintel.appendChild(chip({
    activo: !!ajustes.inteligente,
    html: ajustes.inteligente
      ? "🧠 Práctica inteligente: SÍ<small>mezcla varias fáciles + 1 que cuesta</small>"
      : "🧠 Práctica inteligente: NO<small>orden al azar</small>",
    onclick: () => { ajustes.inteligente = !ajustes.inteligente; guardarAjustes(); construirPanel(); prepararMazo(); },
  }));
  cintel.appendChild(chip({
    activo: !!ajustes.decirNuevas,
    html: ajustes.decirNuevas
      ? "🔊 Decir palabra nueva: SÍ<small>la dice al salir hasta que la domina</small>"
      : "🔇 Decir palabra nueva: NO<small>no la dice (solo si falla)</small>",
    onclick: () => { ajustes.decirNuevas = !ajustes.decirNuevas; guardarAjustes(); construirPanel(); },
  }));
  cintel.appendChild(chip({
    activo: !!ajustes.mostrarBotones,
    html: ajustes.mostrarBotones
      ? "🔘 Botones en pantalla: SÍ<small>Oír · ¡Bien! · Otra</small>"
      : "🔘 Botones en pantalla: NO<small>pantalla limpia (solo el micro)</small>",
    onclick: () => { ajustes.mostrarBotones = !ajustes.mostrarBotones; guardarAjustes(); construirPanel(); actualizarBotonesAyuda(); },
  }));

  // --- APRENDIZAJE: qué le cuesta + reiniciar progreso ---
  const cuestan = Object.entries(progreso)
    .filter(([, r]) => r.ko > 0 && r.dom < UMBRAL_FACIL)
    .sort((a, b) => (b[1].ko - b[1].dom) - (a[1].ko - a[1].dom))
    .slice(0, 8)
    .map(([w]) => w);
  $("#palabras-cuestan").textContent = cuestan.length
    ? "Le cuestan más: " + cuestan.join(", ")
    : "Aún no hay datos de dificultad (juega un poco y aparecerán aquí).";

  // --- RESUMEN DE PROGRESO (para el adulto) ---
  const totalPal = PALABRAS.length;
  const dominadasPal = PALABRAS.filter((p) => nivelDom(p) >= UMBRAL_DOMINADA).length;
  const totalSil = FAMILIAS_SILABICAS.reduce((n, f) => n + f.silabas.length, 0);
  const dominadasSil = FAMILIAS_SILABICAS.reduce(
    (n, f) => n + f.silabas.filter((s) => domSil(f.id, s.texto) >= DOM_SIL_OK).length, 0);
  // Mini-gráfica: aciertos de los últimos 7 días
  const INI = ["L", "M", "X", "J", "V", "S", "D"];
  const dias = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    dias.push({ k: diaISO(d), n: stats[diaISO(d)] || 0, ini: INI[(d.getDay() + 6) % 7] });
  }
  const maxDia = Math.max(1, ...dias.map((x) => x.n));
  const barras = dias.map((x) =>
    `<span class="barra" style="height:${Math.round((x.n / maxDia) * 100)}%" title="${x.k}: ${x.n}"></span>`
  ).join("");
  const etiquetas = dias.map((x) => `<i>${x.ini}</i>`).join("");

  $("#resumen-progreso").innerHTML =
    `📚 Palabras dominadas: <b>${dominadasPal}/${totalPal}</b>` +
    ` &nbsp;·&nbsp; 🔡 Sílabas: <b>${dominadasSil}/${totalSil}</b><br>` +
    `🔥 Racha: <b>${rachaDias()}</b> día(s) &nbsp;·&nbsp; ✅ Hoy: <b>${stats[diaISO()] || 0}</b>` +
    ` &nbsp;·&nbsp; Σ Total: <b>${totalAciertos()}</b>` +
    `<span class="semana-grafico">${barras}</span>` +
    `<span class="semana-etiquetas">${etiquetas}</span>`;

  // --- VELOCIDAD DE LA VOZ ---
  const cvel = $("#opciones-velocidad");
  cvel.innerHTML = "";
  [
    { id: "normal",   nombre: "Normal",    emoji: "🐇" },
    { id: "lenta",    nombre: "Lenta",     emoji: "🚶" },
    { id: "muylenta", nombre: "Muy lenta", emoji: "🐢" },
  ].forEach((v) => cvel.appendChild(chip({
    activo: ajustes.velocidad === v.id,
    html: `${v.emoji} ${v.nombre}`,
    onclick: () => {
      ajustes.velocidad = v.id; guardarAjustes(); construirPanel();
      decirModelo(palabraActual());   // ejemplo inmediato a la nueva velocidad
    },
  })));

  // --- EFECTOS DE SONIDO (interruptor) ---
  cvel.appendChild(chip({
    activo: !!ajustes.sonidos,
    html: ajustes.sonidos ? "🔔 Sonidos: SÍ" : "🔕 Sonidos: NO",
    onclick: () => { ajustes.sonidos = !ajustes.sonidos; guardarAjustes(); construirPanel(); if (ajustes.sonidos) sonarAcierto(); },
  }));

  // --- TIEMPO PARA RESPONDER (turno antes de repetir el modelo) ---
  const cesp = $("#opciones-espera");
  if (cesp) {
    cesp.innerHTML = "";
    [
      { n: 3, nombre: "Rápido",    emoji: "⚡", ayuda: "repite a los 3 s" },
      { n: 5, nombre: "Medio",     emoji: "🙂", ayuda: "repite a los 5 s" },
      { n: 8, nombre: "Con calma", emoji: "🐢", ayuda: "le da 8 s para animarse" },
    ].forEach((o) => cesp.appendChild(chip({
      activo: (ajustes.esperaSegundos || 5) === o.n,
      html: `${o.emoji} ${o.nombre}<small>${o.ayuda}</small>`,
      onclick: () => { ajustes.esperaSegundos = o.n; guardarAjustes(); construirPanel(); },
    })));
  }

  // --- FRECUENCIA DEL PREMIO (globo) ---
  const crec = $("#opciones-recompensa");
  crec.innerHTML = "";
  [
    { n: 3,  ayuda: "premio frecuente" },
    { n: 5,  ayuda: "equilibrado" },
    { n: 10, ayuda: "premio especial" },
  ].forEach((o) => crec.appendChild(chip({
    activo: (ajustes.recompensaCada || 5) === o.n,
    html: `🎈 Cada ${o.n}<small>${o.ayuda}</small>`,
    onclick: () => { ajustes.recompensaCada = o.n; guardarAjustes(); construirPanel(); },
  })));

  // --- NIVEL DE VOZ ---
  const cn = $("#opciones-nivel");
  cn.innerHTML = "";
  NIVELES.forEach((n) => cn.appendChild(chip({
    activo: ajustes.nivel === n.id,
    html: `${n.emoji} ${n.nombre}<small>${n.ayuda}</small>`,
    onclick: () => { ajustes.nivel = n.id; guardarAjustes(); construirPanel(); },
  })));

  // Aviso sobre el micrófono
  $("#aviso-micro").textContent = reconocedor.soportado
    ? "🎤 Reconocimiento de voz disponible en este dispositivo."
    : "⚠️ Este navegador no reconoce voz (típico en iPhone). Usa el botón verde ✓ para validar tú.";
}

// ============================================================================
//  ARRANQUE  ·  conectar botones
// ============================================================================
function iniciar() {
  elMic.addEventListener("click", alPulsarMic);
  // Si un dibujo no carga, muestra solo la palabra (nunca un icono roto)
  elPicto.addEventListener("error", () => {
    elPicto.style.display = "none";
    elTarjeta.classList.add("solo-texto");
  });
  // Tocar el pictograma también suena la palabra (además del botón 🔊)
  elPicto.addEventListener("click", () => decirModelo(palabraActual()));
  // Tocar la PALABRA también la pronuncia (útil en "Solo leer" y Lectura Silábica,
  // donde no hay dibujo que tocar)
  elPalabra.addEventListener("click", () => decirModelo(palabraActual()));
  // Explotar el globo de recompensa
  elGlobo.addEventListener("click", explotarGlobo);
  capaGlobo.addEventListener("click", explotarGlobo);

  $("#boton-correcto").addEventListener("click", acertar);      // ✓ del adulto
  $("#boton-saltar").addEventListener("click", () => { if (!enCelebracion) siguiente(); }); // ⏭️ saltar
  $("#boton-oir").addEventListener("click", () => decirModelo(palabraActual()));

  // Botón en pantalla: activar/desactivar el sonido modelo (modo "Por sonidos")
  elBotonSonido.addEventListener("click", () => {
    ajustes.sonidoModelo = !ajustes.sonidoModelo;
    guardarAjustes();
    actualizarBotonSonido();
    if (ajustes.sonidoModelo && palabraActual()) decirEnVozAlta(sonidoDe(palabraActual()), { rate: 0.6 });
  });

  $("#boton-ajustes").addEventListener("click", abrirPanel);
  $("#cerrar-panel").addEventListener("click", cerrarPanel);

  // Reiniciar el progreso (borra qué domina / qué le cuesta)
  $("#boton-reset-progreso").addEventListener("click", () => {
    progreso = {};
    localStorage.removeItem("progreso");
    construirPanel();
    prepararMazo();
  });

  // Copia de seguridad: exportar / importar el progreso
  $("#boton-exportar").addEventListener("click", exportarDatos);
  $("#boton-importar").addEventListener("click", () => $("#archivo-importar").click());
  $("#archivo-importar").addEventListener("change", (e) => {
    if (e.target.files && e.target.files[0]) importarDatos(e.target.files[0]);
  });

  actualizarBotonesAyuda();
  prepararMazo();
  aplicarModoDiversion();   // respeta el ajuste de diversión guardado
}

document.addEventListener("DOMContentLoaded", iniciar);
