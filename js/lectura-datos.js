// Vocabulario de lectura. IDs estables para conservar selecciones y progreso.
// Las etapas introducen letras y luego estructuras más largas; se eligen sin bloqueos.
// Recursos originales ARASAAC: img/pictogramas/lectura-arasaac.json.
export const PALABRAS_LECTURA = [
  ["papa", "papá", "papa.png", 1],
  ["pie", "pie", "pie.png", 1],
  ["pupa", "pupa", "lectura-pupa.png", 1],
  ["pepe", "Pepe", "lectura-pepe.png", 1],
  ["pipi", "pipí", "lectura-pipi.png", 1],
  ["pipa", "pipa", "lectura-pipa.png", 1],
  ["pelo", "pelo", "pelo.png", 2],
  ["polo", "polo", "polo-helado.png", 2],
  ["lupa", "lupa", "lectura-lupa.png", 2],
  ["pala", "pala", "lectura-pala.png", 2],
  ["palo", "palo", "lectura-palo.png", 2],
  ["pila", "pila", "lectura-pila.png", 2],
  ["ala", "ala", "lectura-ala.png", 2],
  ["ola", "ola", "lectura-ola.png", 2],
  ["pan", "pan", "pan.png", 3],
  ["poni", "poni", "lectura-poni.png", 3],
  ["luna", "luna", "lectura-luna.png", 3],
  ["lana", "lana", "lectura-lana.png", 3],
  ["lata", "lata", "lectura-lata.png", 3],
  ["lobo", "lobo", "lectura-lobo.png", 3],
  ["loro", "loro", "lectura-loro.png", 3],
  ["lima", "lima", "lectura-lima.png", 3],
  ["leon", "león", "lectura-leon.png", 3],
  ["leche", "leche", "lectura-leche.png", 3],
  ["pato", "pato", "lectura-pato.png", 3],
  ["pera", "pera", "lectura-pera.png", 3],
  ["pina", "piña", "lectura-pina.png", 3],
  ["pino", "pino", "lectura-pino.png", 3],
  ["puma", "puma", "lectura-puma.png", 3],
  ["hilo", "hilo", "lectura-hilo.png", 3],
  ["cola", "cola", "lectura-cola.png", 3],
  ["vela", "vela", "lectura-vela.png", 3],
  ["lazo", "lazo", "lectura-lazo.png", 3],
  ["lago", "lago", "lectura-lago.png", 3],
  ["limon", "limón", "lectura-limon.png", 3],
  ["pepino", "pepino", "lectura-pepino.png", 4],
  ["papaya", "papaya", "lectura-papaya.png", 4],
  ["patata", "patata", "lectura-patata.png", 4],
  ["pelota", "pelota", "lectura-pelota.png", 4],
  ["paloma", "paloma", "lectura-paloma.png", 4],
  ["paleta", "paleta", "lectura-paleta.png", 4],
  ["papel", "papel", "lectura-papel.png", 4],
  ["pulpo", "pulpo", "lectura-pulpo.png", 4],
  ["maleta", "maleta", "lectura-maleta.png", 4],
  ["molino", "molino", "lectura-molino.png", 4],
 ].map(([id, texto, imagen, etapa]) => ({ id, texto, imagen, etapa }));

export const ETAPAS = [
  { id: 1, nombre: '1 · P y vocales' },
  { id: 2, nombre: '2 · Añadimos L' },
  { id: 3, nombre: '3 · Otras letras' },
  { id: 4, nombre: '4 · Un poco más' },
];
export function palabrasEtapa(etapa) {
  return PALABRAS_LECTURA.filter(p => p.etapa === etapa).map(p => p.id);
}
export function palabrasBloque(bloque) {
  return PALABRAS_LECTURA.filter(p => {
    const t = p.texto.toLocaleLowerCase('es');
    if (bloque === 'PL') return t.includes('p') && t.includes('l') && !t.includes('pl');
    return bloque === 'todas' || t.includes(bloque.toLowerCase());
  }).map(p => p.id);
}
