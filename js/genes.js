// Linhagens: cada pessoa carrega "genes" (aparência, atributos e dons) herdados dos pais.
// Raças são apenas genomas-base; casais de povos diferentes geram mestiços com traços misturados.
import { rng } from './util.js';

export const PLAYABLE = ['human', 'elf', 'orc', 'dwarf', 'lizard'];
export const RACE_TXT = {
  human: { m: 'Humano', f: 'Humana', pl: 'Humanos', adj: ['humano', 'humana'] },
  elf: { m: 'Elfo', f: 'Elfa', pl: 'Elfos', adj: ['elfo', 'elfa'] },
  orc: { m: 'Orc', f: 'Orc', pl: 'Orcs', adj: ['orc', 'orc'] },
  dwarf: { m: 'Anão', f: 'Anã', pl: 'Anões', adj: ['anão', 'anã'] },
  lizard: { m: 'Lagarto', f: 'Lagarta', pl: 'Povo-Lagarto', adj: ['lagarto', 'lagarta'] },
  zombie: { m: 'Zumbi', f: 'Zumbi', pl: 'Mortos-vivos', adj: ['zumbi', 'zumbi'] },
  bandit: { m: 'Bandido', f: 'Bandida', pl: 'Bandidos', adj: ['bandido', 'bandida'] },
};
export const SKINS = {
  human: ['#f6d7bd', '#f1c9a5', '#ecbfa0', '#e0ac7e', '#d69a68', '#c68a5a', '#b07448', '#8d5a3a', '#d8b090', '#c08050', '#6e4630'],
  elf: ['#f6e2cf', '#efd7c0', '#f2dccc', '#e8d0c8'],
  orc: ['#6d9a3a', '#5e8a32', '#7aa848', '#68903c'],
  dwarf: ['#e8b890', '#d89a78', '#c88a68', '#f0c8a8', '#b07458'],
  lizard: ['#5a9a5a', '#4a8a6a', '#7aa04a', '#3a7a7a', '#8a9a4a', '#6a8a3a', '#4a7aa0'],
  zombie: ['#7f998e', '#6f8a7e', '#889e86'],
};
const EYES = { human: '#3a2a1a', elf: '#3a9a7a', orc: '#c83a1a', dwarf: '#2a4a8a', lizard: '#e0c020' };
const CRESTS = ['#c0392b', '#e07a20', '#2e86de', '#8e44ad', '#f2c14e'];

// dons: habilidades herdáveis
export const DONS = {
  reflexos: { name: 'Reflexos élficos', desc: '+6% de chance de esquiva' },
  furia: { name: 'Fúria orc', desc: '+25% de dano quando ferido' },
  forja: { name: 'Mãos de ferreiro', desc: 'Forja mais rápida e +4 em forja' },
  pedra: { name: 'Pele de pedra', desc: '-15% de dano recebido' },
  regen: { name: 'Regeneração', desc: 'Cura 3× mais rápido' },
  veneno: { name: 'Presas venenosas', desc: 'Golpes envenenam' },
  frio: { name: 'Sangue frio', desc: 'Lento no inverno, ágil no verão' },
  imune: { name: 'Sangue resistente', desc: 'Imune a doenças' },
  visao: { name: 'Olhos de minerador', desc: 'Minera 30% mais rápido' },
  arcano: { name: 'Sangue arcano', desc: 'Pode aprender magia na Torre Arcana' },
};
// genomas-base
const BASE = {
  human: { ears: 'round', tusks: false, snout: false, tail: false, scales: false, beard: 'normal', hair: true, h: 1, w: 1, str: 1, speed: 1, life: 1, fert: 1, dons: [] },
  elf: { ears: 'pointy', tusks: false, snout: false, tail: false, scales: false, beard: 'none', hair: true, h: 1.08, w: 0.92, str: 0.9, speed: 1.08, life: 2.4, fert: 0.6, dons: ['reflexos'] },
  orc: { ears: 'round', tusks: true, snout: false, tail: false, scales: false, beard: 'none', hair: true, h: 1.02, w: 1.22, str: 1.3, speed: 0.97, life: 0.75, fert: 1.3, dons: ['furia'] },
  dwarf: { ears: 'round', tusks: false, snout: false, tail: false, scales: false, beard: 'long', hair: true, h: 0.8, w: 1.2, str: 1.15, speed: 0.86, life: 2.6, fert: 0.55, dons: ['forja', 'pedra', 'visao'] },
  lizard: { ears: 'none', tusks: false, snout: true, tail: true, scales: true, beard: 'none', hair: false, h: 1.02, w: 1, str: 1.05, speed: 1.05, life: 0.85, fert: 1.2, dons: ['regen', 'veneno', 'frio', 'imune'] },
  zombie: { ears: 'round', tusks: false, snout: false, tail: false, scales: false, beard: 'none', hair: true, h: 0.97, w: 1, str: 1, speed: 0.85, life: 99, fert: 0, dons: [] },
};
BASE.bandit = BASE.human;

const hex = (r, g, b) => '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const rgb = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
export const mixHex = (a, b, t) => { const p = rgb(a), q = rgb(b); return hex(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t); };

// genes de uma pessoa "pura" da raça
export function baseGenes(race, look, id = 0) {
  const B = BASE[race] || BASE.human;
  const sk = SKINS[race] || SKINS.human;
  const skin = race === 'human' || race === 'elf' || race === 'dwarf' ? sk[((look && look.body) || 0) % sk.length] : sk[(id * 7 + 3) % sk.length];
  const dons = B.dons.slice();
  if (race !== 'zombie' && race !== 'bandit' && rng.chance(race === 'elf' ? 0.3 : race === 'lizard' ? 0.12 : 0.08)) dons.push('arcano');
  return { ...B, dons, skin, eye: EYES[race] || EYES.human, crest: CRESTS[id % CRESTS.length], blood: { [race === 'bandit' ? 'human' : race]: 1 } };
}
export function genesOf(u) {
  if (!u.genes) u.genes = baseGenes(u.race, u.look, u.id);
  return u.genes;
}
// herança: cada traço vem de um dos pais; números são a média com variação; dons podem se perder ou surgir
export function inheritGenes(ma, pa) {
  const A = genesOf(ma), B = pa ? genesOf(pa) : A;
  const pick = k => (rng.chance(0.5) ? A[k] : B[k]);
  const avg = (k, v = 0.04) => ((A[k] + B[k]) / 2) * (1 + rng.range(-v, v));
  const g = {
    skin: mixHex(A.skin, B.skin, rng.range(0.25, 0.75)),
    eye: pick('eye'), crest: pick('crest'),
    ears: A.ears === B.ears ? A.ears : (A.ears === 'none' || B.ears === 'none') ? pick('ears') : 'half',
    tusks: pick('tusks'), snout: pick('snout'), tail: pick('tail'), scales: A.scales && B.scales ? true : A.scales || B.scales ? rng.chance(0.5) : false,
    beard: pick('beard'), hair: pick('hair'),
    h: avg('h', 0.03), w: avg('w', 0.03), str: avg('str'), speed: avg('speed'), life: avg('life', 0.08), fert: avg('fert'),
    dons: [], blood: {},
  };
  if (g.ears === 'half' && A.ears === 'half' && B.ears === 'half') g.ears = 'half';
  for (const d of new Set([...A.dons, ...B.dons])) { const both = A.dons.includes(d) && B.dons.includes(d); if (rng.chance(both ? 0.9 : 0.5)) g.dons.push(d); }
  let mut = null;
  if (rng.chance(0.04)) { mut = rng.pick(Object.keys(DONS).filter(d => !g.dons.includes(d))); if (mut) g.dons.push(mut); }
  for (const s of [A.blood, B.blood]) for (const [r, v] of Object.entries(s)) g.blood[r] = (g.blood[r] || 0) + v / 2;
  g.mutation = mut;
  return g;
}
export const hasDon = (u, d) => !!(u.genes && u.genes.dons.includes(d));
export function gStat(u, k) { return u.genes ? u.genes[k] : (BASE[u.race] || BASE.human)[k]; }

// nome da ascendência: "Anão", "Meio-elfa", "Mestiço (orc-lagarto)"
export function lineageName(u) {
  const f = u.sex === 'f';
  const bl = u.genes && u.genes.blood;
  const T = RACE_TXT[u.race] || RACE_TXT.human;
  if (!bl) return f ? T.f : T.m;
  const parts = Object.entries(bl).sort((a, b) => b[1] - a[1]);
  if (parts[0][1] >= 0.74) { const R = RACE_TXT[parts[0][0]] || T; return f ? R.f : R.m; }
  const [a, b] = parts;
  if (a[0] === 'human' || b[0] === 'human') { const o = a[0] === 'human' ? b[0] : a[0]; const R = RACE_TXT[o]; return `Meio-${R.adj[f ? 1 : 0]}`; }
  return `Mestiç${f ? 'a' : 'o'} (${RACE_TXT[a[0]].adj[0]}-${RACE_TXT[b[0]].adj[0]})`;
}
export function bloodText(u) {
  const bl = u.genes && u.genes.blood; if (!bl) return '';
  return Object.entries(bl).sort((a, b) => b[1] - a[1]).map(([r, v]) => `${Math.round(v * 100)}% ${(RACE_TXT[r] || RACE_TXT.human).adj[0]}`).join(' • ');
}
