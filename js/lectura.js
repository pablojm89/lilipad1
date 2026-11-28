import { decirEnVozAlta } from './reconocimiento.js';

import { PALABRAS_LECTURA as PALABRAS, ETAPAS, palabrasEtapa, palabrasBloque } from './lectura-datos.js';

const MODOS = [
  { id: 'lee', nombre: 'Lee y elige', icono: '📖', descripcion: 'Lee la palabra y toca su dibujo.', consigna: 'Toca el dibujo que dice la palabra' },
  { id: 'nombre', nombre: 'Pon su nombre', icono: '🖼️', descripcion: 'Mira el dibujo y encuentra su nombre.', consigna: 'Toca el nombre del dibujo' },
  { id: 'pareja', nombre: 'Encuentra la pareja', icono: '🤝', descripcion: 'La misma palabra, con otra letra.', consigna: 'Busca la misma palabra' },
  { id: 'completa', nombre: 'Completa la palabra', icono: '🧩', descripcion: 'Toca las letras para formar su nombre.', consigna: 'Toca las letras en orden' },
];
const $ = s => document.querySelector(s);
const contenido = $('#contenido');
function leer(clave) { try { const v = JSON.parse(localStorage.getItem(clave)); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { return {}; } }
const guardados = leer('lectura-ajustes-v1');
const ids = Array.isArray(guardados.palabras) ? [...new Set(guardados.palabras.filter(id => PALABRAS.some(p => p.id === id)))] : [];
const ajustes = { cantidad: guardados.cantidad === 3 ? 3 : 2, letra: ['minuscula','ligada'].includes(guardados.letra) ? 'ligada' : 'mayuscula', modelo: guardados.modelo !== false, palabras: ids.length >= 2 ? ids : palabrasEtapa(1) };
const progreso = leer('lectura-progreso-v1');
function guardar(clave, valor) { try { localStorage.setItem(clave, JSON.stringify(valor)); } catch { $('#aviso-guardado').textContent = 'Puedes seguir jugando, pero este navegador no permite guardar el progreso.'; } }
function mezclar(lista) { const a = [...lista]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i],a[j]] = [a[j],a[i]]; } return a; }
function boton(texto, accion, clase = 'boton') { const b = document.createElement('button'); b.type = 'button'; b.className = clase; b.textContent = texto; b.addEventListener('click', accion); return b; }
function nodo(tipo, clase, texto) { const n = document.createElement(tipo); if (clase) n.className = clase; if (texto) n.textContent = texto; return n; }
function imagen(p) { const img = document.createElement('img'); img.className = 'dibujo'; img.src = `img/pictogramas/${p.imagen}`; img.alt = p.texto; img.draggable = false; return img; }
function texto(p, letra = ajustes.letra) { return letra === 'mayuscula' ? p.texto.toLocaleUpperCase('es') : p.texto.toLocaleLowerCase('es'); }
function palabra(p, letra = ajustes.letra) { return nodo('span', `palabra ${letra === 'ligada' ? 'ligada' : ''}`, texto(p, letra)); }
function cancelarVoz() { window.speechSynthesis?.cancel(); }
let ronda = null;
function titulo(texto) { const h = nodo('h1', '', texto); h.tabIndex = -1; contenido.append(h); h.focus(); }

// Los filtros de letras y las etapas comparten los mismos IDs y progreso.
const BLOQUES = [
  { id: 'P', nombre: 'Con P' },
  { id: 'L', nombre: 'Con L' },
  { id: 'PL', nombre: 'P + L en la misma palabra' },
  { id: 'todas', nombre: 'Todas' },
];
function selectorEtapas(ids, elegirEtapa) {
  const contenedor = nodo('div', 'controles etapas');
  contenedor.setAttribute('role', 'group');
  contenedor.setAttribute('aria-label', 'Secuencia de aprendizaje');
  ETAPAS.forEach(e => {
    const grupo = palabrasEtapa(e.id);
    const activo = grupo.length === ids.length && grupo.every(id => ids.includes(id));
    const b = boton(e.nombre, () => elegirEtapa(e.id), `boton ${activo ? 'principal' : ''}`);
    b.setAttribute('aria-pressed', String(activo));
    contenedor.append(b);
  });
  return contenedor;
}
function bloqueSeleccionado(ids) {
  return BLOQUES.find(b => {
    const grupo = palabrasBloque(b.id);
    return grupo.length === ids.length && grupo.every(id => ids.includes(id));
  })?.id;
}
function selectorBloques(ids, elegirBloque) {
  const contenedor = nodo('div', 'controles bloques');
  contenedor.setAttribute('role', 'group');
  contenedor.setAttribute('aria-label', 'Palabras para practicar');
  BLOQUES.forEach(b => {
    const activo = bloqueSeleccionado(ids) === b.id;
    const control = boton(b.nombre, () => elegirBloque(b.id), `boton ${activo ? 'principal' : ''}`);
    control.setAttribute('aria-pressed', String(activo));
    contenedor.append(control);
  });
  return contenedor;
}

function menu() {
  cancelarVoz(); ronda = null; contenido.replaceChildren(); titulo('Jugamos con palabras');
  contenido.append(nodo('p', 'intro', 'Elige un juego · 5 pequeños retos, a tu ritmo'));
  contenido.append(nodo('h2', '', 'Paso a paso'));
  contenido.append(nodo('p', 'intro', 'Empieza con P y vocales; después añade L, otras letras y palabras más largas. Elige cuándo avanzar.'));
  contenido.append(selectorEtapas(ajustes.palabras, etapa => {
    ajustes.palabras = palabrasEtapa(etapa);
    guardar('lectura-ajustes-v1', ajustes);
    menu();
  }));
  contenido.append(nodo('p', 'intro', 'También puedes repasar por letras. P + L combina ambas en sílabas distintas, sin «pl».'));
  contenido.append(selectorBloques(ajustes.palabras, bloque => {
    ajustes.palabras = palabrasBloque(bloque);
    guardar('lectura-ajustes-v1', ajustes);
    menu();
  }));
  const etapa = ETAPAS.find(e => { const grupo = palabrasEtapa(e.id); return grupo.length === ajustes.palabras.length && grupo.every(id => ajustes.palabras.includes(id)); });
  const bloque = BLOQUES.find(b => b.id === bloqueSeleccionado(ajustes.palabras));
  contenido.append(nodo('p', 'intro', `${etapa ? etapa.nombre : bloque ? bloque.nombre : 'Selección personalizada'} · ${ajustes.palabras.length} palabras`));
  const juegos = nodo('div', 'juegos');
  MODOS.forEach(m => { const b = boton('', () => iniciar(m.id), 'juego'); b.append(nodo('div','icono',m.icono),nodo('strong','',m.nombre),nodo('span','',m.descripcion)); juegos.append(b); });
  contenido.append(juegos, nodo('p','intro', 'Palabras para practicar, a tu ritmo.'));
}
function iniciar(modo) {
  const activas = PALABRAS.filter(p => ajustes.palabras.includes(p.id));
  let mazo = mezclar(activas);
  while (mazo.length < 5) mazo.push(...mezclar(activas).filter(p => p.id !== mazo.at(-1).id));
  ronda = { modo, mazo: mazo.slice(0,5), indice: 0, sola: 0, ayuda: 0, saltadas: 0 };
  ejercicio();
}
function registrar(tipo) {
  const key = `${ronda.modo}:${ronda.actual.id}`;
  const old = progreso[key] || {};
  const valor = k => Number.isSafeInteger(old[k]) && old[k] >= 0 ? old[k] : 0;
  progreso[key] = { sola: valor('sola'), ayuda: valor('ayuda'), saltadas: valor('saltadas'), fecha: new Date().toISOString() };
  progreso[key][tipo]++; ronda[tipo]++; guardar('lectura-progreso-v1', progreso);
}
function mensaje(t) { $('#mensaje').textContent = t; }
function ayudaAudio() {
  if (ronda.terminado) return;
  ronda.asistida = true; decirEnVozAlta(ronda.actual.texto, { rate: .75 });
  mensaje('Escucha y prueba con calma.');
}
function acierto() {
  if (ronda.terminado) return;
  ronda.terminado = true;
  registrar(ronda.asistida ? 'ayuda' : 'sola');
  contenido.querySelectorAll('.opcion,.ficha,#oir,#ver-modelo').forEach(b => b.disabled = true);
  mensaje(`¡Lo has encontrado! ${ronda.actual.texto}.`);
  decirEnVozAlta(ronda.actual.texto, { rate: .8 });
  $('#siguiente').textContent = ronda.indice === 4 ? 'Ver mi tanda ✓' : 'Siguiente →';
  $('#siguiente').classList.add('principal');
}
function siguiente() {
  cancelarVoz(); if (!ronda.terminado) registrar('saltadas');
  ronda.indice++;
  if (ronda.indice >= ronda.mazo.length) resumen(); else ejercicio();
}
function ejercicio() {
  cancelarVoz();
  const r = ronda; r.actual = r.mazo[r.indice]; r.asistida = false; r.terminado = false; r.puestas = 0;
  contenido.replaceChildren();
  const barra = nodo('div','ronda-barra'); barra.append(boton('← Juegos',menu),nodo('span','',`${r.indice + 1} de 5`)); contenido.append(barra);
  titulo(MODOS.find(m=>m.id===r.modo).consigna);
  const tarjeta = nodo('div','tarjeta-objetivo');
  if (r.modo === 'lee' || r.modo === 'pareja') tarjeta.append(palabra(r.actual,r.modo === 'pareja' ? 'mayuscula' : ajustes.letra));
  else tarjeta.append(imagen(r.actual));
  contenido.append(tarjeta);
  if (r.modo === 'completa') completar(tarjeta); else elegir();
  const msg = nodo('p','mensaje'); msg.id = 'mensaje'; msg.setAttribute('role','status'); contenido.append(msg);
  const controles = nodo('div','controles');
  const oir = boton('🔊 Escuchar',ayudaAudio); oir.id = 'oir';
  if (!('speechSynthesis' in window)) { oir.disabled = true; oir.textContent = 'Audio no disponible'; }
  const next = boton('Otra palabra →',siguiente); next.id = 'siguiente'; controles.append(oir,next); contenido.append(controles);
}
function elegir() {
  const r = ronda;
  const otras = mezclar(PALABRAS.filter(p => ajustes.palabras.includes(p.id) && p.id !== r.actual.id)).slice(0,ajustes.cantidad-1);
  const opciones = mezclar([r.actual,...otras]);
  const caja = nodo('div','opciones'); caja.style.setProperty('--opciones',opciones.length);
  opciones.forEach(p => {
    const b = boton('', () => {
      if (r.terminado) return;
      if (p.id === r.actual.id) { b.classList.add('correcta'); acierto(); }
      else { r.asistida = true; b.disabled = true; b.classList.add('descartada'); mensaje('Vamos a mirar otra opción. Puedes pedir ayuda.'); }
    }, 'opcion');
    if (r.modo === 'lee') b.append(imagen(p));
    else { const letra = r.modo === 'pareja' ? 'ligada' : ajustes.letra; b.textContent = texto(p,letra); if(letra === 'ligada') b.classList.add('ligada'); }
    caja.append(b);
  }); contenido.append(caja);
}
function completar(tarjeta) {
  const r = ronda;
  const modelo = palabra(r.actual); modelo.classList.add('modelo'); modelo.id = 'modelo-palabra'; modelo.hidden = !ajustes.modelo;
  if(ajustes.modelo) r.asistida = true;
  const mostrar = boton('👀 Ver la palabra', () => { r.asistida = true; modelo.hidden = false; mostrar.hidden = true; }); mostrar.id='ver-modelo'; mostrar.hidden=ajustes.modelo;
  tarjeta.append(modelo,mostrar);
  const letras = Array.from(texto(r.actual));
  const huecos = nodo('div','letras'); huecos.setAttribute('aria-label','Palabra en construcción');
  letras.forEach(() => huecos.append(nodo('span',`hueco ${ajustes.letra === 'ligada' ? 'ligada' : ''}`,'·')));
  contenido.append(huecos);
  const caja = nodo('div','letras');
  mezclar(letras.map((letra,i)=>({letra,i}))).forEach(({letra,i})=>{
    const b = boton(letra,()=>{
      if(r.terminado) return;
      if(letra === letras[r.puestas]) {
        huecos.children[r.puestas].textContent = letra; r.puestas++; b.disabled=true; b.style.opacity='.35';
        if(r.puestas === letras.length) acierto(); else mensaje('Bien, sigue con la siguiente letra.');
      } else { r.asistida=true; mensaje('Prueba otra letra. Puedes mirar la palabra.'); }
    },`boton ficha ${ajustes.letra==='ligada' ? 'ligada' : ''}`);
    b.dataset.ficha=i; caja.append(b);
  }); contenido.append(caja);
}
function resumen() {
  cancelarVoz(); contenido.replaceChildren(); titulo('¡Tanda terminada!');
  contenido.append(nodo('p','intro','Has jugado con tus palabras. Ahora puedes descansar o elegir otro juego.'));
  const caja = nodo('div','tarjeta-objetivo'); caja.append(nodo('span','icono','🌼'),nodo('p','',`${ronda.sola + ronda.ayuda} palabras completadas`)); contenido.append(caja);
  const controles = nodo('div','controles'); const modo=ronda.modo;
  controles.append(boton('Volver a los juegos',menu,'boton principal'),boton('Otra tanda',()=>iniciar(modo))); contenido.append(controles);
}
function abrirAjustes() {
  cancelarVoz(); contenido.hidden=true; $('#panel-lectura').hidden=false; $('#ajustes').setAttribute('aria-expanded','true');
  $('#cantidad').value=ajustes.cantidad; $('#letra').value=ajustes.letra; $('#modelo').checked=ajustes.modelo; $('#aviso-ajustes').textContent='';
  const lista=$('#palabras-ajustes'); lista.replaceChildren();
  const presets = $('#bloques-ajustes');
  function actualizarBloquesAjustes() {
    const seleccionadas = [...lista.querySelectorAll('input:checked')].map(n => n.value);
    presets.replaceChildren(selectorEtapas(seleccionadas, etapa => {
      const seleccion = palabrasEtapa(etapa);
      lista.querySelectorAll('input').forEach(input => { input.checked = seleccion.includes(input.value); });
      actualizarBloquesAjustes();
    }), selectorBloques(seleccionadas, bloque => {
      const seleccion = palabrasBloque(bloque);
      lista.querySelectorAll('input').forEach(input => { input.checked = seleccion.includes(input.value); });
      actualizarBloquesAjustes();
    }));
  }
  lista.onchange = actualizarBloquesAjustes;
  PALABRAS.forEach(p=>{ const label=nodo('label'); const input=document.createElement('input'); input.type='checkbox';input.value=p.id;input.checked=ajustes.palabras.includes(p.id);label.append(input,document.createTextNode(p.texto));lista.append(label); });
  actualizarBloquesAjustes();
  const cont=$('#progreso-lectura');cont.replaceChildren();
  const tabla=document.createElement('table');const cab=nodo('tr'); ['Actividad · palabra','Sin ayuda','Con ayuda','Sin completar'].forEach(t=>{const th=nodo('th','',t);th.scope='col';cab.append(th);}); tabla.append(cab);
  let hay=false;
  MODOS.forEach(m=>PALABRAS.forEach(p=>{const v=progreso[`${m.id}:${p.id}`];if(!v)return;hay=true;const tr=nodo('tr');[`${m.nombre} · ${p.texto}`,v.sola||0,v.ayuda||0,v.saltadas||0].forEach(t=>tr.append(nodo('td','',String(t))));tabla.append(tr);}));
  cont.append(hay ? tabla : nodo('p','','Aquí aparecerán las palabras que practique.'));
  $('#cantidad').focus();
}
function cerrarAjustes() {
  const elegidas=[...$('#palabras-ajustes').querySelectorAll('input:checked')].map(n=>n.value);
  if(elegidas.length<2){$('#aviso-ajustes').textContent='Elige al menos dos palabras para poder buscar parejas.';return;}
  ajustes.palabras=elegidas;ajustes.cantidad=Number($('#cantidad').value);ajustes.letra=$('#letra').value;ajustes.modelo=$('#modelo').checked;
  guardar('lectura-ajustes-v1',ajustes);$('#panel-lectura').hidden=true;contenido.hidden=false;$('#ajustes').setAttribute('aria-expanded','false');menu();
}
$('#ajustes').addEventListener('click',()=>{if($('#panel-lectura').hidden)abrirAjustes();else cerrarAjustes();});
$('#cerrar-ajustes').addEventListener('click',cerrarAjustes);
window.addEventListener('pagehide',cancelarVoz);
if('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(()=>{});
menu();
