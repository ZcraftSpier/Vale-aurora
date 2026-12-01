// Salvar / carregar o mundo no armazenamento local do navegador (IndexedDB com fallback).
import { World } from './world.js';
import { Unit, setNextId, getNextId } from './units.js';
import { Kingdom, Building, setIds, getIds } from './kingdoms.js';
import { Game, setTownId, getTownId, clearTimers } from './game.js';
import { rng } from './util.js';

const KEY = 'vale-aurora-save-v1';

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

export function serialize(g) {
  const w = g.world;
  const units = g.units.filter(u => !u.dead || u.deadT < 400).map(u => {
    const o = {};
    for (const [k, v] of Object.entries(u)) {
      if (k.startsWith('_') || k === 'unreach' || k === 'path' || k === 'pendingHit') continue;
      o[k] = v;
    }
    return o;
  });
  return JSON.stringify({
    v: 1, seed: g.seed, tick: g.tick, lastDay: g.lastDay, lastSeason: g.lastSeason,
    weather: g.weather, stats: g.stats, rng: rng.s,
    ids: { unit: getNextId(), bk: getIds(), town: getTownId() },
    world: {
      w: w.w, h: w.h, seed: w.seed,
      tiles: b64(w.tiles), obj: b64(w.obj), oval: b64(w.oval), ohp: b64(w.ohp), bld: b64(w.bld), owner: b64(w.owner), foot: b64(w.foot), fire: b64(w.fire), variant: b64(w.variant),
    },
    units, buildings: [...g.buildings.values()].map(b => b.serialize()),
    kingdoms: [...g.kingdoms.values()].map(k => k.serialize()),
    chronicle: g.chronicle.slice(0, 150), lavaCool: g.lavaCool || [],
  });
}

export function deserialize(json) {
  const d = JSON.parse(json);
  clearTimers();
  const g = new Game();
  g.seed = d.seed; g.tick = d.tick; g.lastDay = d.lastDay; g.lastSeason = d.lastSeason;
  g.weather = d.weather; g.stats = d.stats; g.chronicle = d.chronicle || []; g.lavaCool = d.lavaCool;
  rng.s = d.rng || 1;
  const W = d.world;
  const w = new World(W.w, W.h, W.seed);
  w.tiles = unb64(W.tiles, Uint8Array); w.obj = unb64(W.obj, Uint8Array); w.oval = unb64(W.oval, Uint8Array); w.ohp = unb64(W.ohp, Uint8Array);
  w.bld = unb64(W.bld, Int32Array); w.owner = unb64(W.owner, Int16Array); w.foot = unb64(W.foot, Uint8Array); w.fire = unb64(W.fire, Uint8Array); w.variant = unb64(W.variant, Uint8Array);
  for (let i = 0; i < w.fire.length; i++) if (w.fire[i]) w.fires.add(i);
  w.computeRegions();
  w.markAllDirty();
  g.world = w;
  for (const kd of d.kingdoms) {
    const k = new Kingdom(kd);
    k.towns = kd.towns || []; k.dead = kd.dead; k._g = g;
    g.kingdoms.set(k.id, k);
  }
  for (const bd of d.buildings) {
    const b = new Building(bd);
    b.stage = b.done ? 3 : Math.min(2, Math.floor(b.progress / b.def.work * 3));
    b.computeDoor(w);
    g.buildings.set(b.id, b);
    const k = g.kingdoms.get(b.kingdom);
    if (k) k.buildingIds.add(b.id);
  }
  for (const ud of d.units) {
    const u = Object.create(Unit.prototype);
    Object.assign(u, ud);
    u.path = null; u.dest = -1; u.pendingHit = null;
    if (u.job) { u.job.stage = 0; u.job.dest = undefined; }
    g.units.push(u); g.unitMap.set(u.id, u);
  }
  for (const k of g.kingdoms.values()) k.members = g.units.filter(u => !u.dead && u.kingdom === k.id && u.isPerson);
  setNextId(d.ids.unit); setIds(d.ids.bk[0], d.ids.bk[1]); setTownId(d.ids.town);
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
export async function saveGame(g) {
  const data = serialize(g);
  try {
    const db = await idb();
    await new Promise((res, rej) => { const tx = db.transaction('saves', 'readwrite'); tx.objectStore('saves').put(data, KEY); tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
  } catch (e) {
    localStorage.setItem(KEY, data);
  }
  try { localStorage.setItem(KEY + '-meta', JSON.stringify({ date: g.dateStr(), when: Date.now(), kingdoms: [...g.kingdoms.values()].filter(k => !k.dead).length, pop: g.units.filter(u => u.isPerson && !u.dead).length })); } catch (e) { /* cota */ }
  return true;
}
export async function loadGame() {
  let data = null;
  try {
    const db = await idb();
    data = await new Promise((res, rej) => { const tx = db.transaction('saves', 'readonly'); const r = tx.objectStore('saves').get(KEY); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  } catch (e) { /* fallback */ }
  if (!data) data = localStorage.getItem(KEY);
  if (!data) return null;
  return deserialize(data);
}
export function saveMeta() { try { return JSON.parse(localStorage.getItem(KEY + '-meta') || 'null'); } catch (e) { return null; } }
