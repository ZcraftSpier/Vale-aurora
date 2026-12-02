// Utilidades: RNG determinístico, ruído, helpers matemáticos e nomes.

export class RNG {
  constructor(seed = 1) { this.s = (seed >>> 0) || 1; }
  next() { // mulberry32
    let t = (this.s += 0x6D2B79F5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  int(a, b) { return a + Math.floor(this.next() * (b - a + 1)); }
  range(a, b) { return a + this.next() * (b - a); }
  pick(arr) { return arr[Math.floor(this.next() * arr.length)]; }
  chance(p) { return this.next() < p; }
}

// RNG global da simulação (substituível ao carregar um mundo)
export const rng = new RNG(Date.now() & 0xffffffff);
export function reseed(s) { rng.s = (s >>> 0) || 1; }

export function hashStr(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// Ruído de valor 2D suave com fBm
export class Noise {
  constructor(seed) {
    const r = new RNG(seed);
    this.p = new Uint8Array(512);
    const perm = [...Array(256).keys()];
    for (let i = 255; i > 0; i--) { const j = Math.floor(r.next() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
    for (let i = 0; i < 512; i++) this.p[i] = perm[i & 255];
    this.v = new Float32Array(256);
    for (let i = 0; i < 256; i++) this.v[i] = r.next();
  }
  val(ix, iy) { return this.v[this.p[(this.p[ix & 255] + iy) & 511]]; }
  noise(x, y) {
    const ix = Math.floor(x), iy = Math.floor(y);
    const fx = x - ix, fy = y - iy;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = this.val(ix, iy), b = this.val(ix + 1, iy), c = this.val(ix, iy + 1), d = this.val(ix + 1, iy + 1);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  }
  fbm(x, y, oct = 5) {
    let s = 0, amp = 1, f = 1, n = 0;
    for (let i = 0; i < oct; i++) { s += this.noise(x * f, y * f) * amp; n += amp; amp *= 0.5; f *= 2; }
    return s / n;
  }
}

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const dist2 = (ax, ay, bx, by) => (ax - bx) ** 2 + (ay - by) ** 2;

export function hexToRgb(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function rgbToHex(r, g, b) {
  return '#' + [r, g, b].map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
}
export function shade(hex, f) { // f>1 clareia, f<1 escurece
  const [r, g, b] = hexToRgb(hex);
  if (f >= 1) return rgbToHex(r + (255 - r) * (f - 1), g + (255 - g) * (f - 1), b + (255 - b) * (f - 1));
  return rgbToHex(r * f, g * f, b * f);
}

// ---------- Nomes ----------
const NAMES = {
  human: {
    m: ['Aldric', 'Bram', 'Cedric', 'Doran', 'Edmund', 'Gareth', 'Hugo', 'Ivor', 'Jorund', 'Leoric', 'Merek', 'Osric', 'Percival', 'Roland', 'Tristan', 'Ulric', 'Wendel', 'Alarico', 'Bento', 'Dinis', 'Fernão', 'Gonçalo', 'Martim', 'Nuno', 'Rodrigo', 'Tomé', 'Vasco'],
    f: ['Adela', 'Beatriz', 'Catarina', 'Elinor', 'Giselle', 'Helena', 'Isolda', 'Joana', 'Leonor', 'Matilde', 'Odete', 'Rosalind', 'Sancha', 'Teresa', 'Urraca', 'Violeta', 'Brígida', 'Constança', 'Inês', 'Mafalda', 'Branca', 'Aurora'],
    places: ['Pedravale', 'Monteclaro', 'Ribeirão', 'Altaforte', 'Vilarrubra', 'Dourobel', 'Castelmar', 'Brumafria', 'Carvalhal', 'Lumiar', 'Ventania', 'Torregris'],
    kingdom: ['Reino de', 'Ducado de', 'Condado de', 'Marca de'],
  },
  elf: {
    m: ['Aelar', 'Caelum', 'Elorin', 'Faelar', 'Galinndan', 'Ilyrian', 'Lorien', 'Naeris', 'Quarion', 'Sylvar', 'Thalion', 'Varis'],
    f: ['Aerin', 'Elanor', 'Faeleth', 'Ilyana', 'Lirael', 'Miriel', 'Naivara', 'Seraphine', 'Sylwen', 'Thalia', 'Valanthe', 'Yavanna'],
    places: ['Lothaerin', 'Silvanor', 'Aelindor', 'Caras Luin', 'Mirthalas', 'Elvaren', 'Ithilmar', 'Galadwen'],
    kingdom: ['Bosque de', 'Reino Élfico de', 'Clareira de'],
  },
  orc: {
    m: ['Grok', 'Thrag', 'Murzag', 'Uzgash', 'Brug', 'Gorbag', 'Krusk', 'Nazgrim', 'Ruzgar', 'Shagrol', 'Drogg', 'Morg'],
    f: ['Agra', 'Bula', 'Grasha', 'Murka', 'Shagra', 'Urzoth', 'Volka', 'Yazga', 'Ghorza', 'Rakha'],
    places: ["Gor'Thak", 'Uzbad', 'Krag Morr', 'Durzag', 'Skarn', 'Muzgash', 'Ghorbal', 'Thar Kul'],
    kingdom: ['Horda de', 'Clã de', 'Tribo de'],
  },
  dwarf: {
    m: ['Thorin', 'Balin', 'Dwalin', 'Gimrak', 'Durgan', 'Brokk', 'Hrolf', 'Torvald', 'Grundi', 'Orsik', 'Barin', 'Rurik'],
    f: ['Dagna', 'Helga', 'Brunhild', 'Ingrid', 'Thora', 'Gunnloda', 'Hilde', 'Sigrun', 'Embla', 'Rangrid'],
    places: ['Khaz Dorun', 'Pedrafunda', 'Martelo Fundo', 'Barak Varr', 'Karak Zorn', 'Forjarrubra', 'Montanegra', 'Veio Dourado'],
    kingdom: ['Fortaleza de', 'Clã-Montanha de', 'Salões de'],
  },
  lizard: {
    m: ["Ss'karr", 'Zhaal', 'Kesh', "Tik'tar", 'Varsk', 'Ozzith', 'Krael', 'Sseth', 'Ruxx', "Ix'thal"],
    f: ['Sslira', 'Zhessa', "Ka'ssi", 'Ithra', 'Vessk', 'Nazha', "Sha'rin", 'Ylsa', 'Ossira', 'Kheva'],
    places: ['Lamaçal Verde', "Ss'thar", 'Brejo dos Ovos', 'Charco Antigo', 'Zhaal-Ur', 'Pântano Sibilante', "Ix'Kor", 'Raízes Fundas'],
    kingdom: ['Ninhada de', 'Pântano de', 'Escamado de'],
  },
};
const SURN = ['da Colina', 'do Vale', 'Ferreiro', 'Pedra-Funda', 'Lobo-Cinzento', 'do Rio', 'Corvo', 'Barba-Ruiva', 'Mão-de-Ferro', 'Folha-Clara', 'da Aurora', 'Carvalho'];

export function makeName(race, sex) {
  const n = NAMES[race] || NAMES.human;
  return rng.pick(n[sex]);
}
export function makeSurname() { return rng.pick(SURN); }
const usedPlaces = new Set();
export function resetPlaces() { usedPlaces.clear(); }
export function makePlace(race) {
  const list = (NAMES[race] || NAMES.human).places;
  const free = list.filter(p => !usedPlaces.has(p));
  let p = free.length ? rng.pick(free) : rng.pick(list) + ' ' + rng.pick(['Nova', 'do Norte', 'do Sul', 'Alta', 'Baixa']);
  usedPlaces.add(p);
  return p;
}
export function makeKingdomName(race, place) {
  const n = NAMES[race] || NAMES.human;
  return `${rng.pick(n.kingdom)} ${place}`;
}

export const KINGDOM_COLORS = ['#c0392b', '#2e86de', '#27ae60', '#f39c12', '#8e44ad', '#16a085', '#d35400', '#e84393', '#2c3e50', '#b8860b', '#6ab04c', '#7f8c8d', '#0abde3', '#ee5253'];
