// Poderes divinos (estilo god game): criar seres, desastres, bênçãos e terraformação.
import { TILE, HT, FT, T, O, isTree, isWater } from './config.js';
import { rng } from './util.js';

function tileAt(g, x, y) { return { tx: (x / TILE) | 0, ty: (y / TILE) | 0 }; }
function forTiles(g, x, y, r, fn) {
  const w = g.world, { tx, ty } = tileAt(g, x, y);
  for (let yy = ty - r; yy <= ty + r; yy++) for (let xx = tx - r; xx <= tx + r; xx++) {
    if (!w.inb(xx, yy)) continue;
    if ((xx - tx) ** 2 + (yy - ty) ** 2 > r * r + 0.5) continue;
    fn(xx, yy, w.idx(xx, yy));
  }
}
function walkable(g, x, y) { const w = g.world, { tx, ty } = tileAt(g, x, y); if (!w.inb(tx, ty)) return false; const i = w.idx(tx, ty); return w.passable(i) && !isWater(w.tiles[i]); }

function spawnPerson(race) {
  return (g, x, y) => {
    if (!walkable(g, x, y)) return false;
    const w = g.world, i = w.idx((x / TILE) | 0, (y / TILE) | 0);
    const owner = w.owner[i];
    const k = owner >= 0 ? g.kingdoms.get(owner) : null;
    const u = g.spawnPerson(race, x, y, { kingdom: k && !k.dead ? k.id : -1, age: rng.int(16, 32) });
    g.fx.heal(x, y);
    if (!k) g.log(`${u.fullName} surgiu no mundo`, 'info', { x, y }, u.id);
    return true;
  };
}
function spawnAnimal(sp, n = 1) {
  return (g, x, y) => {
    if (sp !== 'dragon' && !walkable(g, x, y)) return false;
    for (let k = 0; k < n; k++) g.spawnAnimal(sp, x + rng.int(-12, 12), y + rng.int(-8, 8));
    if (sp === 'dragon') { g.log('Um dragão foi invocado!', 'danger', { x, y }); g.sound('roar'); }
    return true;
  };
}
function foundVillage(race) {
  return (g, x, y) => {
    const w = g.world, tx = (x / TILE) | 0, ty = (y / TILE) | 0;
    if (!w.isBuildableArea(tx - 2, ty - 1, 4, 3, 1)) { g.emit('toast', 'Terreno impróprio para uma vila aqui'); return false; }
    for (let yy = ty - 8; yy <= ty + 8; yy++) for (let xx = tx - 8; xx <= tx + 8; xx++) if (w.inb(xx, yy) && w.owner[w.idx(xx, yy)] >= 0) { g.emit('toast', 'Muito perto de outro reino'); return false; }
    g.foundKingdom(race, tx, ty, 7);
    g.emit('kingdoms');
    return true;
  };
}

export const POWERS = [
  { id: 'inspect', cat: 'main', icon: 'inspect', name: 'Inspecionar' },
  // criaturas
  { id: 'v_human', cat: 'life', icon: 'village:human', name: 'Vila humana', apply: foundVillage('human'), once: true },
  { id: 'v_elf', cat: 'life', icon: 'village:elf', name: 'Vila élfica', apply: foundVillage('elf'), once: true },
  { id: 'v_orc', cat: 'life', icon: 'village:orc', name: 'Acampamento orc', apply: foundVillage('orc'), once: true },
  { id: 'human', cat: 'life', icon: 'person:human', name: 'Humano', apply: spawnPerson('human') },
  { id: 'elf', cat: 'life', icon: 'person:elf', name: 'Elfo', apply: spawnPerson('elf') },
  { id: 'orc', cat: 'life', icon: 'person:orc', name: 'Orc', apply: spawnPerson('orc') },
  { id: 'bandit', cat: 'life', icon: 'person:bandit', name: 'Bandido', apply: (g, x, y) => { if (!walkable(g, x, y)) return false; g.spawnPerson('bandit', x, y, { kingdom: -1, faction: 'bandit', age: rng.int(18, 40) }); return true; } },
  { id: 'zombie', cat: 'life', icon: 'person:zombie', name: 'Zumbi', apply: (g, x, y) => { if (!walkable(g, x, y)) return false; g.spawnPerson('zombie', x, y, { kingdom: -1, age: rng.int(18, 60) }); g.fx.smoke(x, y - 6); return true; } },
  { id: 'deer', cat: 'life', icon: 'animal:deer', name: 'Cervo', apply: spawnAnimal('deer') },
  { id: 'sheep', cat: 'life', icon: 'animal:sheep', name: 'Ovelha', apply: spawnAnimal('sheep') },
  { id: 'chicken', cat: 'life', icon: 'animal:chicken', name: 'Galinha', apply: spawnAnimal('chicken') },
  { id: 'boar', cat: 'life', icon: 'animal:boar', name: 'Javali', apply: spawnAnimal('boar') },
  { id: 'wolf', cat: 'life', icon: 'animal:wolf', name: 'Lobo', apply: spawnAnimal('wolf') },
  { id: 'bear', cat: 'life', icon: 'animal:bear', name: 'Urso', apply: spawnAnimal('bear') },
  { id: 'dragon', cat: 'life', icon: 'animal:dragon', name: 'Dragão', apply: spawnAnimal('dragon'), once: true },
  // natureza
  { id: 'rain', cat: 'nature', icon: 'rain', name: 'Chuva', r: 4, brush: true, apply: (g, x, y) => {
    g.weather.type = 'rain'; g.weather.until = Math.max(g.weather.until, g.tick + 400);
    forTiles(g, x, y, 4, (xx, yy, i) => { const w = g.world; if (w.fire[i]) { w.fire[i] = 0; w.fires.delete(i); g.fx.smoke(xx * TILE + HT, yy * TILE + 12); } if (w.obj[i] === O.CROP && w.oval[i] < 100) w.oval[i] = Math.min(100, w.oval[i] + 2); });
    return true;
  } },
  { id: 'tree', cat: 'nature', icon: 'tree', name: 'Plantar floresta', r: 3, brush: true, apply: (g, x, y) => {
    const w = g.world;
    forTiles(g, x, y, 3, (xx, yy, i) => {
      if (w.obj[i] || w.bld[i] >= 0 || !rng.chance(0.25)) return;
      const t = w.tiles[i];
      if (t === T.GRASS || t === T.FOREST || t === T.ASH || t === T.DRY || t === T.SNOW || t === T.SWAMP) w.setObj(xx, yy, t === T.SNOW ? O.PINE : rng.chance(0.75) ? O.OAK : O.PINE, rng.chance(0.5) ? 255 : 60, 4);
      else if (t === T.SAND) w.setObj(xx, yy, O.PALM, 255, 4);
    });
    return true;
  } },
  { id: 'lightning', cat: 'nature', icon: 'bolt', name: 'Raio', apply: (g, x, y) => { g.lightning((x / TILE) | 0, (y / TILE) | 0); return true; } },
  { id: 'fire', cat: 'nature', icon: 'fire', name: 'Fogo', brush: true, r: 1, apply: (g, x, y) => { g.ignite((x / TILE) | 0, (y / TILE) | 0, 220); g.sound('fire', x, y); return true; } },
  { id: 'meteor', cat: 'nature', icon: 'meteor', name: 'Meteoro', once: true, apply: (g, x, y) => { meteor(g, x, y); return true; } },
  { id: 'bless', cat: 'nature', icon: 'sparkle', name: 'Bênção', r: 3, brush: true, apply: (g, x, y) => {
    for (const u of g.queryUnits(x, y, 3 * TILE)) { if (u.race === 'zombie') { u.damage(g, 20, null, 'divino'); continue; } u.hp = u.maxHp; u.blessed = 1200; u.disease = 0; u.food = Math.max(u.food, 80); if (u.isPerson) u.addThought('bencao', 'Sentiu uma bênção divina', 20, 2, g); g.fx.heal(u.x, u.y); }
    g.sound('magic', x, y);
    return true;
  } },
  { id: 'plague', cat: 'nature', icon: 'plague', name: 'Praga', r: 2, apply: (g, x, y) => {
    let n = 0; for (const u of g.queryUnits(x, y, 2 * TILE)) if (u.isPerson && u.race !== 'zombie') { u.disease = 1600; n++; }
    if (n) g.log('Uma praga misteriosa caiu sobre o povo', 'danger', { x, y });
    return true;
  } },
  { id: 'smite', cat: 'nature', icon: 'smite', name: 'Dedo divino', apply: (g, x, y) => {
    const u = g.queryUnits(x, y, 26).sort((a, b) => ((a.x - x) ** 2 + (a.y - y) ** 2) - ((b.x - x) ** 2 + (b.y - y) ** 2))[0];
    if (!u) return false;
    g.fx.lightning(u.x, u.y); g.emit('flash'); u.die(g, 'divino', null); return true;
  } },
  // terraformação
  { id: 'raise', cat: 'terrain', icon: 'up', name: 'Erguer terra', r: 2, brush: true, apply: (g, x, y) => { terra(g, x, y, +1); return true; } },
  { id: 'lower', cat: 'terrain', icon: 'down', name: 'Afundar terra', r: 2, brush: true, apply: (g, x, y) => { terra(g, x, y, -1); return true; } },
  { id: 'grass', cat: 'terrain', icon: 'tile:GRASS', name: 'Pradaria', r: 2, brush: true, apply: (g, x, y) => paint(g, x, y, T.GRASS) },
  { id: 'sand', cat: 'terrain', icon: 'tile:DRY', name: 'Deserto', r: 2, brush: true, apply: (g, x, y) => paint(g, x, y, T.DRY) },
  { id: 'snow', cat: 'terrain', icon: 'tile:SNOW', name: 'Neve', r: 2, brush: true, apply: (g, x, y) => paint(g, x, y, T.SNOW) },
  { id: 'ore', cat: 'terrain', icon: 'ore', name: 'Minérios', r: 1, brush: true, apply: (g, x, y) => {
    const w = g.world;
    forTiles(g, x, y, 1, (xx, yy, i) => { if (!w.obj[i] && w.bld[i] < 0 && !isWater(w.tiles[i]) && w.tiles[i] !== T.MOUNTAIN && rng.chance(0.5)) { const r = rng.next(); w.setObj(xx, yy, r < 0.5 ? O.ROCK : r < 0.85 ? O.IRON : O.GOLD, 0, r < 0.5 ? 6 : r < 0.85 ? 5 : 3); w.regionsDirty = true; } });
    return true;
  } },
  // reinos
  { id: 'war', cat: 'kingdom', icon: 'swords', name: 'Semear guerra', once: true, apply: (g, x, y) => diplomacy(g, x, y, 'war') },
  { id: 'peace', cat: 'kingdom', icon: 'flag', name: 'Impor paz', once: true, apply: (g, x, y) => diplomacy(g, x, y, 'peace') },
  { id: 'gift', cat: 'kingdom', icon: 'chest', name: 'Dádiva', once: true, apply: (g, x, y) => {
    const k = kingdomAt(g, x, y); if (!k) return false;
    k.stock.food += 60; k.stock.wood += 60; k.stock.stone += 40; k.stock.iron += 15; k.stock.gold += 5;
    for (const u of k.members) u.addThought('dadiva', 'Os deuses nos presentearam', 12, 2, g);
    g.log(`Os deuses abençoaram ${k.name} com recursos`, 'good', { x, y }); g.sound('magic'); return true;
  } },
  { id: 'madness', cat: 'kingdom', icon: 'spiral', name: 'Loucura', r: 2, apply: (g, x, y) => {
    for (const u of g.queryUnits(x, y, 3 * TILE)) if (u.isPerson && u.race !== 'zombie') { u.addThought('loucura', 'Sussurros na mente...', -45, 1, g); }
    g.log('Uma loucura sobrenatural tomou conta de alguns aldeões', 'drama', { x, y }); return true;
  } },
];
export const CATS = [
  { id: 'life', icon: 'person:human', name: 'Vida' },
  { id: 'nature', icon: 'bolt', name: 'Natureza' },
  { id: 'terrain', icon: 'mountain', name: 'Terreno' },
  { id: 'kingdom', icon: 'crown', name: 'Reinos' },
];

function kingdomAt(g, x, y) {
  const w = g.world, tx = (x / TILE) | 0, ty = (y / TILE) | 0;
  if (!w.inb(tx, ty)) return null;
  const o = w.owner[w.idx(tx, ty)];
  if (o < 0) { g.emit('toast', 'Toque no território de um reino'); return null; }
  const k = g.kingdoms.get(o);
  return k && !k.dead ? k : null;
}
function diplomacy(g, x, y, kind) {
  const k = kingdomAt(g, x, y); if (!k) return false;
  if (kind === 'peace') {
    if (!k.wars.size) { g.emit('toast', `${k.name} não está em guerra`); return false; }
    for (const id of [...k.wars]) { const o = g.kingdoms.get(id); if (o) { g.makePeace(k, o); o.rel[k.id] = 30; k.rel[o.id] = 30; } }
    return true;
  }
  // guerra com o vizinho mais próximo
  let best = null, bd = Infinity;
  for (const o of g.kingdoms.values()) {
    if (o === k || o.dead || k.wars.has(o.id) || !o.capital) continue;
    const d = Math.hypot(o.capital.x - k.capital.x, o.capital.y - k.capital.y);
    if (d < bd && g.world.sameRegion(g.world.idx(o.capital.x, o.capital.y + 2), g.world.idx(k.capital.x, k.capital.y + 2))) { bd = d; best = o; }
  }
  if (!best) { g.emit('toast', 'Nenhum reino alcançável para guerrear'); return false; }
  g.declareWar(k, best);
  return true;
}
function paint(g, x, y, t) {
  const w = g.world;
  forTiles(g, x, y, 2, (xx, yy, i) => {
    if (isWater(w.tiles[i]) || w.tiles[i] === T.MOUNTAIN || w.bld[i] >= 0 || w.tiles[i] === T.FARM) return;
    w.setTile(xx, yy, t);
    if (t === T.DRY && isTree(w.obj[i]) && rng.chance(0.5)) w.setObj(xx, yy, O.CACTUS);
  });
  return true;
}
const UP = { [T.DEEP]: T.WATER, [T.WATER]: T.SAND, [T.SAND]: T.GRASS, [T.SWAMP]: T.GRASS, [T.GRASS]: T.HILL, [T.FOREST]: T.HILL, [T.DRY]: T.HILL, [T.ASH]: T.HILL, [T.ROAD]: T.HILL, [T.SNOW]: T.MOUNTAIN, [T.HILL]: T.MOUNTAIN, [T.LAVA]: T.HILL };
const DOWN = { [T.MOUNTAIN]: T.HILL, [T.HILL]: T.GRASS, [T.SNOW]: T.GRASS, [T.GRASS]: T.SAND, [T.FOREST]: T.SAND, [T.DRY]: T.SAND, [T.ASH]: T.SAND, [T.ROAD]: T.SAND, [T.SWAMP]: T.WATER, [T.SAND]: T.WATER, [T.WATER]: T.DEEP, [T.LAVA]: T.WATER };
function terra(g, x, y, dir) {
  const w = g.world;
  forTiles(g, x, y, 2, (xx, yy, i) => {
    if (w.bld[i] >= 0 || !rng.chance(0.6)) return;
    const t = w.tiles[i];
    const nt = (dir > 0 ? UP : DOWN)[t];
    if (nt === undefined) return;
    w.setTile(xx, yy, nt);
    if (isWater(nt) || nt === T.MOUNTAIN) { if (w.obj[i]) w.setObj(xx, yy, O.NONE); w.fire[i] = 0; w.fires.delete(i); }
  });
  w.regionsDirty = true;
  // afogamentos
  for (const u of g.queryUnits(x, y, 3 * TILE)) { if (!u.fly && w.tiles[u.tileIndex(w)] === T.DEEP) u.die(g, 'afogado', null); else if (!u.fly && !w.passable(u.tileIndex(w))) { const j = w.adjacentPassable(u.tileIndex(w)); if (j >= 0) { u.x = (j % w.w) * TILE + HT; u.y = ((j / w.w) | 0) * TILE + FT; } } }
}
function meteor(g, x, y) {
  const w = g.world, R = 3;
  g.fx.boom(x, y, R);
  g.emit('flash'); g.sound('boom', x, y);
  g.emit('shake', 18);
  forTiles(g, x, y, R, (xx, yy, i) => {
    const d = Math.hypot(xx - x / TILE, yy - y / TILE);
    if (w.bld[i] >= 0) { const b = g.buildings.get(w.bld[i]); if (b) b.destroy(g, null); }
    if (!isWater(w.tiles[i])) w.setTile(xx, yy, d < 1.2 ? T.LAVA : T.ASH);
    if (w.obj[i] && w.obj[i] !== O.BUILDING) w.setObj(xx, yy, isTree(w.obj[i]) && d > 2 ? O.STUMP : O.NONE);
    if (d > 1.2 && rng.chance(0.5)) g.ignite(xx, yy, 180);
  });
  forTiles(g, x, y, R + 2, (xx, yy, i) => { if (rng.chance(0.15)) g.ignite(xx, yy, 140); });
  for (const u of g.queryUnits(x, y, (R + 1) * TILE)) u.damage(g, 200, null, 'meteoro');
  // a lava esfria
  const tx = (x / TILE) | 0, ty = (y / TILE) | 0;
  g.lavaCool = g.lavaCool || [];
  g.lavaCool.push({ x: tx, y: ty, at: g.tick + 2400 });
  w.regionsDirty = true;
  g.log('Um meteoro caiu do céu!', 'disaster', { x, y });
}
export function coolLava(g) {
  if (!g.lavaCool || !g.lavaCool.length) return;
  const w = g.world;
  g.lavaCool = g.lavaCool.filter(l => {
    if (g.tick < l.at) return true;
    for (let yy = l.y - 2; yy <= l.y + 2; yy++) for (let xx = l.x - 2; xx <= l.x + 2; xx++) if (w.inb(xx, yy) && w.tiles[w.idx(xx, yy)] === T.LAVA) w.setTile(xx, yy, T.HILL);
    w.regionsDirty = true;
    return false;
  });
}
