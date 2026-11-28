import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';
// Importación por data URL para que funcione también con Node sin package.json.
const source = readFileSync(new URL('../js/lectura-datos.js', import.meta.url), 'utf8');
const { PALABRAS_LECTURA: palabras, ETAPAS, palabrasEtapa, palabrasBloque } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
assert.equal(palabras.length, 45);
assert.equal(new Set(palabras.map(p => p.id)).size, palabras.length);
const iniciales = ['papa','pelo','pie','pupa','pepe','polo','pan','poni','pipi','luna','lupa','lana','lata','lobo','loro','lima','leon','leche'];
assert(iniciales.every(id => palabras.some(p => p.id === id)), 'Conservar IDs originales');
for (const e of ETAPAS) assert(palabrasEtapa(e.id).length >= 3);
assert.equal(ETAPAS.flatMap(e => palabrasEtapa(e.id)).length, palabras.length);
const normal = p => p.texto.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
assert(palabras.filter(p => p.etapa === 1).every(p => /^[paeiou]+$/.test(normal(p))));
assert(palabras.filter(p => p.etapa === 2).every(p => /^[plaeiou]+$/.test(normal(p)) && !/pl/.test(normal(p))));
const pl = palabrasBloque('PL');
assert(['pala','palo','pila','pelo','polo','lupa','papel','paloma','pelota'].every(id => pl.includes(id)));
assert(pl.every(id => { const p = palabras.find(p => p.id === id); return /p/.test(normal(p)) && /l/.test(normal(p)) && !/pl/.test(normal(p)); }));
const root = new URL('../', import.meta.url);
const sw = readFileSync(new URL('sw.js', root), 'utf8');
for (const p of palabras) {
  assert(existsSync(new URL(`img/pictogramas/${p.imagen}`, root)), p.imagen);
  assert(sw.includes(`"img/pictogramas/${p.imagen}"`), `Sin precarga offline: ${p.imagen}`);
}
const metadata = JSON.parse(readFileSync(new URL('img/pictogramas/lectura-arasaac.json', root)));
for (const p of palabras.filter(p => !iniciales.includes(p.id))) {
  const m = metadata.pictogramas.find(m => m.archivo === p.imagen);
  assert(m && Number.isInteger(m.id) && m.url === `https://static.arasaac.org/pictograms/${m.id}/${m.id}_500.png`);
}
// Comprueba migración de minúsculas y selección sin alterar el progreso.
const lectura = readFileSync(new URL('js/lectura.js', root), 'utf8');
const ajustesSource = lectura.slice(lectura.indexOf('const guardados'), lectura.indexOf('const progreso'));
for (const guardados of [{letra:'minuscula',palabras:['papa','pelo']},{}, {letra:'ligada',palabras:['no-existe']}]) {
  const context = { leer: () => guardados, PALABRAS: palabras, palabrasEtapa };
  vm.createContext(context);
  const result = vm.runInContext(ajustesSource + '; ajustes', context);
  assert.equal(result.letra, guardados.letra ? 'ligada' : 'mayuscula');
  assert.equal(JSON.stringify(result.palabras), JSON.stringify(guardados.palabras?.[0] === 'papa' ? guardados.palabras : palabrasEtapa(1)));
}
console.log('OK: 45 palabras, secuencia, filtros P/L, IDs, imágenes, créditos, caché y migración.');
