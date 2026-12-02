// Salvar / carregar: estado do mapa observado + planeta/facções, e "fotografias" de outras
// civilizações já visitadas (para voltar a elas do jeito que estavam). Usa IndexedDB com fallback.
import { World } from './world.js';
import { Unit, setNextId, getNextId } from './units.js';
import { Kingdom, Building, setIds, getIds } from './kingdoms.js';
import { Game, setTownId, getTownId, clearTimers } from './game.js';
import { WorldSim } from './worldsim.js';
import { rng } from './util.js';
import { ensureRpg, syncGear, getItemId, setItemId, ensureParts } from './items.js';
import { genesOf } from './genes.js';

const KEY = 'vale-aurora-save-v2';

function b64(arr) {
  const u8 = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
}
function unb64(str, Type) {
  const s = atob(str);
  const u8 = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i);
  return new Type(u8.buffer);
}

// ---- mapa local ----
export function serializeLocal(g) {
  const w = g.world;
  const units = g.units.filter(u => !u.dead || (u.deadT < 400 && !u.left)).map(u => {
    const o = {};
    for (const [k, v] of Object.entries(u)) {
      if (k.startsWith('_') || k === 'unreach' || k === 'path' || k === 'pendingHit') continue;
      o[k] = v;
    }
    return o;
  });
  return {
    tick: g.tick, seed: g.seed, colonyKid: g.colonyKid,
    world: {
      w: w.w, h: w.h, seed: w.seed,
      tiles: b64(w.tiles), obj: b64(w.obj), oval: b64(w.oval), ohp: b64(w.ohp), bld: b64(w.bld), owner: b64(w.owner), foot: b64(w.foot), fire: b64(w.fire), variant: b64(w.variant),
    },
    units, buildings: [...g.buildings.values()].map(b => b.serialize()),
    kingdoms: [...g.kingdoms.values()].map(k => k.serialize()),
    lavaCool: g.lavaCool || [],
  };
}
export function deserializeLocal(d, g) {
  const W = d.world;
  const w = new World(W.w, W.h, W.seed);
  w.tiles = unb64(W.tiles, Uint8Array); w.obj = unb64(W.obj, Uint8Array); w.oval = unb64(W.oval, Uint8Array); w.ohp = unb64(W.ohp, Uint8Array);
  w.bld = unb64(W.bld, Int32Array); w.owner = unb64(W.owner, Int16Array); w.foot = unb64(W.foot, Uint8Array); w.fire = unb64(W.fire, Uint8Array); w.variant = unb64(W.variant, Uint8Array);
  for (let i = 0; i < w.fire.length; i++) if (w.fire[i]) w.fires.add(i);
  w.computeRegions(); w.markAllDirty();
  g.world = w; g.seed = d.seed; g.colonyKid = d.colonyKid; g.lavaCool = d.lavaCool;
  for (const kd of d.kingdoms) { const k = new Kingdom(kd); k.towns = kd.towns || []; k.dead = kd.dead; k._g = g; g.kingdoms.set(k.id, k); }
  for (const bd of d.buildings) {
    const b = new Building(bd);
    b.stage = b.done ? 3 : Math.min(2, Math.floor(b.progress / b.def.work * 3));
    b.computeDoor(w);
    g.buildings.set(b.id, b);
    const k = g.kingdoms.get(b.kingdom); if (k) k.buildingIds.add(b.id);
  }
  const shift = g.tick - d.tick; // tempo que passou enquanto ninguém observava
  for (const ud of d.units) {
    const u = Object.create(Unit.prototype);
    Object.assign(u, ud);
    u.path = null; u.dest = -1; u.pendingHit = null;
    if (u.job) { u.job.stage = 0; u.job.dest = undefined; }
    ensureRpg(u); for (const it of Object.values(u.equip || {})) ensureParts(it); for (const it of u.bag || []) ensureParts(it); if (u.equip && Object.keys(u.equip).length) syncGear(u); u.tool = null;
    if (shift) { for (const t of u.thoughts || []) t.until += shift; if (u.pregnant) u.pregnant += shift; u.lastAttackT += shift; u.groupId = null; if (u.raider || u.wf) { u.dead = true; u.left = true; u.deadT = 1e6; } }
    if (u.isPerson && u.race !== 'zombie') genesOf(u);
    u._gref = g; g.units.push(u); g.unitMap.set(u.id, u);
  }
  for (const k of g.kingdoms.values()) for (const it of k.armory || []) ensureParts(it);
  for (const k of g.kingdoms.values()) k.members = g.units.filter(u => !u.dead && u.kingdom === k.id && u.isPerson);
  return g;
}

export function serialize(g) {
  return JSON.stringify({
    v: 2, local: serializeLocal(g), ws: g.ws.serialize(),
    lastDay: g.lastDay, lastSeason: g.lastSeason, weather: g.weather, stats: g.stats, rng: rng.s, harsh: !!g.harshWinter, lineage: g.lineage || {}, history: g.history || [], lastJoinReq: g.lastJoinReq || 0, scenario: g.scenario || null,
    ids: { unit: getNextId(), bk: getIds(), town: getTownId(), item: getItemId() },
    chronicle: g.chronicle.slice(0, 200),
  });
}
export function deserialize(json) {
  const d = JSON.parse(json);
  if (d.v !== 2) throw new Error('save de versão antiga');
  clearTimers();
  const g = new Game();
  g.tick = d.local.tick; g.lastDay = d.lastDay; g.lastSeason = d.lastSeason;
  g.weather = d.weather; g.stats = d.stats; g.chronicle = d.chronicle || [];
  g.harshWinter = !!d.harsh; g.lineage = d.lineage || {}; g.history = d.history || []; g.lastJoinReq = d.lastJoinReq || 0; g.scenario = d.scenario || null;
  rng.s = d.rng || 1;
  g.ws = WorldSim.deserialize(d.ws); g.ws.g = g;
  if (d.ids.item) setItemId(d.ids.item);
  setNextId(d.ids.unit); setIds(d.ids.bk[0], d.ids.bk[1]); setTownId(d.ids.town);
  deserializeLocal(d.local, g);
  return g;
}

// ---- armazenamento ----
function idb() {
  return new Promise((res, rej) => {
    if (!('indexedDB' in window)) return rej(new Error('sem idb'));
    const r = indexedDB.open('vale-aurora', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('saves');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function put(key, data) {
  try {
    const db = await idb();
    await new Promise((res, rej) => { const tx = db.transaction('saves', 'readwrite'); tx.objectStore('saves').put(data, key); tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
  } catch (e) { localStorage.setItem(key, data); }
}
async function get(key) {
  try {
    const db = await idb();
    const v = await new Promise((res, rej) => { const tx = db.transaction('saves', 'readonly'); const r = tx.objectStore('saves').get(key); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    if (v) return v;
  } catch (e) { /* fallback */ }
  return localStorage.getItem(key);
}
export async function saveGame(g) {
  await put(KEY, serialize(g));
  try { localStorage.setItem(KEY + '-meta', JSON.stringify({ date: g.dateStr(), when: Date.now(), name: g.ws.local?.name })); } catch (e) { /* cota */ }
  return true;
}
export async function loadGame() {
  const data = await get(KEY);
  if (!data) return null;
  return deserialize(data);
}
export function saveMeta() { try { return JSON.parse(localStorage.getItem(KEY + '-meta') || 'null'); } catch (e) { return null; } }
// fotografias de outras civilizações
export async function saveSite(fid, g) { await put('site-' + fid, JSON.stringify(serializeLocal(g))); }
export async function loadSite(fid) { const d = await get('site-' + fid); return d ? JSON.parse(d) : null; }
