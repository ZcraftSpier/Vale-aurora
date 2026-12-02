// Magia: aptidão arcana, aprendizes que estudam na Torre Arcana, magos de quatro escolas,
// feitiços em combate e encantamentos de armas e armaduras.
import { TILE, DAY_TICKS } from './config.js';
import { rng } from './util.js';
import { refreshMaxHp, itemHist } from './items.js';

export const SCHOOLS = {
  fogo: { name: 'Piromancia', mage: ['Piromante', 'Piromante'], color: '#ff7a2a', glow: '#ffd23f', robe: '#8a2a1a' },
  gelo: { name: 'Criomancia', mage: ['Criomante', 'Criomante'], color: '#7ad0ff', glow: '#e8f8ff', robe: '#2a4a8a' },
  vida: { name: 'Restauração', mage: ['Sacerdote da Luz', 'Sacerdotisa da Luz'], color: '#9ef07a', glow: '#fffbe0', robe: '#e8e0c8' },
  raio: { name: 'Tempestade', mage: ['Mago da Tempestade', 'Maga da Tempestade'], color: '#c0a0ff', glow: '#ffffff', robe: '#3a2a6a' },
};
export const SPELLS = {
  bolafogo: { name: 'Bola de Fogo', school: 'fogo', mana: 18, cd: 170, min: 0, range: 7, kind: 'attack' },
  meteoro: { name: 'Chuva de Meteoros', school: 'fogo', mana: 60, cd: 900, min: 13, range: 9, kind: 'attack', big: true },
  lancagelo: { name: 'Lança de Gelo', school: 'gelo', mana: 14, cd: 140, min: 0, range: 7, kind: 'attack' },
  nevasca: { name: 'Nevasca', school: 'gelo', mana: 55, cd: 900, min: 13, range: 8, kind: 'attack', big: true },
  cura: { name: 'Cura', school: 'vida', mana: 16, cd: 110, min: 0, range: 6, kind: 'heal' },
  bencao: { name: 'Bênção da Luz', school: 'vida', mana: 30, cd: 600, min: 8, range: 6, kind: 'buff' },
  ressurreicao: { name: 'Ressurreição', school: 'vida', mana: 90, cd: 2400, min: 16, range: 6, kind: 'revive' },
  relampago: { name: 'Relâmpago', school: 'raio', mana: 20, cd: 190, min: 0, range: 8, kind: 'attack' },
  tempestade: { name: 'Tempestade', school: 'raio', mana: 65, cd: 1000, min: 13, range: 9, kind: 'attack', big: true },
};
export const ENCH = {
  fogo: { weapon: ['Flamejante', 'Flamejante'], armor: ['Ígneo', 'Ígnea'], wdesc: 'Golpes incendeiam o alvo', adesc: 'Queima quem ataca o portador' },
  gelo: { weapon: ['Gélido', 'Gélida'], armor: ['Gélido', 'Gélida'], wdesc: 'Golpes deixam o alvo lento', adesc: 'Congela quem ataca o portador' },
  vida: { weapon: ['Sagrado', 'Sagrada'], armor: ['Vital', 'Vital'], wdesc: 'Dano dobrado contra mortos-vivos; cura o portador', adesc: 'Regeneração em dobro' },
  raio: { weapon: ['Trovejante', 'Trovejante'], armor: ['Carregado', 'Carregada'], wdesc: 'Pode disparar raios em cadeia', adesc: 'Eletrocuta quem ataca o portador' },
};

export const isApt = u => !!(u.genes && u.genes.dons.includes('arcano')) || !!u.mage;
export const maxMana = u => 30 + (u.skills.magia || 0) * 6;
export const knownSpells = u => u.mage ? Object.entries(SPELLS).filter(([, s]) => s.school === u.mage.school && s.min <= (u.skills.magia || 0)).map(([k]) => k) : [];

// vira mago ao dominar o básico
export function becomeMage(g, u) {
  const pref = { elf: ['vida', 'gelo', 'raio'], orc: ['fogo', 'raio'], dwarf: ['raio', 'fogo'], lizard: ['vida', 'gelo'], human: ['fogo', 'gelo', 'vida', 'raio'] }[u.race] || Object.keys(SCHOOLS);
  const school = rng.chance(0.7) ? rng.pick(pref) : rng.pick(Object.keys(SCHOOLS));
  u.mage = { school, mana: 30, cds: {} };
  const S = SCHOOLS[school];
  u.note(g, `Tornou-se ${S.mage[u.sex === 'f' ? 1 : 0].toLowerCase()} (${S.name})`);
  g.log(`${u.fullName} despertou seus poderes: agora é ${S.mage[u.sex === 'f' ? 1 : 0].toLowerCase()}!`, 'good', { x: u.x, y: u.y }, u.id);
  g.emit('story', { title: `${u.sex === 'f' ? 'Uma nova maga' : 'Um novo mago'}`, kicker: S.name, html: `Após noites de estudo na Torre Arcana, <b>${u.fullName}</b> sentiu a magia responder ao seu chamado.<br><br>Escola: <b>${S.name}</b>. Primeiro feitiço: <b>${SPELLS[knownSpells(u)[0]].name}</b>. Com mais estudo, feitiços mais poderosos serão revelados.`, units: [u] });
}

// ---------- efeitos visuais ----------
function bolt(g, x1, y1, x2, y2, col, size, onHit) {
  g.fx.add({ proj: true, x: x1, y: y1, tx: x2, ty: y2, sp: 6, life: 120, max: 120, c: col, s: size, glow: true, hit: onHit });
}
function burst(g, x, y, cols, n = 18, sp = 1.8) {
  for (let k = 0; k < n; k++) { const a = rng.next() * 6.28, s = rng.range(0.4, sp); g.fx.add({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 0.4, g: 0.03, life: 32, max: 32, c: rng.pick(cols), s: rng.range(1.2, 2.6), glow: true }); }
}
const enemiesNear = (g, u, x, y, r) => g.queryUnits(x, y, r).filter(o => !o.dead && o !== u && g.isHostile(u, o));
const alliesNear = (g, u, r) => g.queryUnits(u.x, u.y, r).filter(o => !o.dead && o.isPerson && o.kingdom === u.kingdom && u.kingdom >= 0);
const pow = u => 1 + (u.skills.magia || 0) / 8;

function hurt(g, u, o, dmg, col) { if (o.dead) return; o.damage(g, dmg, u, 'magia'); g.fx.dmgNum(o.x, o.y - 32, dmg, false); if (col) burst(g, o.x, o.y - 14, col, 8, 1.2); }

// ---------- lançar ----------
function cast(g, u, key, target) {
  const S = SPELLS[key], m = u.mage;
  m.mana -= S.mana; m.cds[key] = g.tick + S.cd;
  u.faceTo(target.x, target.y); u.setAnim('cast', 520);
  const sx = u.x, sy = u.y - 26, p = pow(u);
  g.fx.floatText(u.x, u.y - 50, S.name, SCHOOLS[S.school].color);
  g.sound(S.school === 'raio' ? 'thunder' : S.school === 'vida' ? 'bell' : 'magic', u.x, u.y);
  switch (key) {
    case 'bolafogo': bolt(g, sx, sy, target.x, target.y - 14, '#ff8a2a', 4, () => { g.fx.boom(target.x, target.y - 10, 0.9); for (const o of enemiesNear(g, u, target.x, target.y, TILE * 1.6)) { hurt(g, u, o, (10 + rng.range(0, 6)) * p); o.burn = 120; } }); break;
    case 'lancagelo': bolt(g, sx, sy, target.x, target.y - 14, '#bfe8ff', 3, () => { hurt(g, u, target, (8 + rng.range(0, 5)) * p, ['#e8f8ff', '#7ad0ff']); target.slowUntil = g.tick + 240; }); break;
    case 'relampago': { g.fx.lightning(target.x, target.y); hurt(g, u, target, (15 + rng.range(0, 8)) * p, ['#ffffff', '#c0a0ff']); const next = enemiesNear(g, u, target.x, target.y, TILE * 3).find(o => o !== target); if (next && rng.chance(0.5)) { g.fx.lightning(next.x, next.y); hurt(g, u, next, 8 * p, ['#c0a0ff']); } g.emit('shake', 3); break; }
    case 'meteoro': for (let k = 0; k < 5; k++) { const tx = target.x + rng.range(-50, 50), ty = target.y + rng.range(-40, 40); bolt(g, tx - 120, ty - 260, tx, ty, '#ffb02e', 6, () => { g.fx.boom(tx, ty, 1.2); g.emit('shake', 5); for (const o of enemiesNear(g, u, tx, ty, TILE * 1.5)) { hurt(g, u, o, (14 + rng.range(0, 8)) * p); o.burn = 150; } }); } break;
    case 'nevasca': for (let k = 0; k < 40; k++) g.fx.add({ x: target.x + rng.range(-90, 90), y: target.y - rng.range(60, 140), vx: rng.range(-0.6, 0.2), vy: rng.range(1.2, 2.2), g: 0, life: 70, max: 70, c: rng.pick(['#ffffff', '#cfefff']), s: 2, glow: true });
      for (const o of enemiesNear(g, u, target.x, target.y, TILE * 3)) { hurt(g, u, o, (6 + rng.range(0, 4)) * p, ['#e8f8ff']); o.slowUntil = g.tick + 360; } break;
    case 'tempestade': for (let k = 0; k < 6; k++) g.fx.lightning(target.x + rng.range(-70, 70), target.y + rng.range(-50, 50)); for (const o of enemiesNear(g, u, target.x, target.y, TILE * 3.2)) hurt(g, u, o, (12 + rng.range(0, 8)) * p, ['#ffffff', '#c0a0ff']); g.emit('shake', 6); break;
    case 'cura': { const h = (20 + rng.range(0, 10)) * p; target.hp = Math.min(target.maxHp, target.hp + h); g.fx.heal(target.x, target.y); g.fx.dmgText(target.x, target.y - 36, '+' + Math.round(h), '#9ef07a'); target.addThought('curado', `Foi curado(a) por ${u.name}`, 5, 1, g); break; }
    case 'bencao': for (const o of alliesNear(g, u, TILE * 4)) { o.blessed = 600; g.fx.heal(o.x, o.y); } burst(g, u.x, u.y - 20, ['#fffbe0', '#ffe14a'], 26, 2.2); break;
    case 'ressurreicao': {
      target.dead = false; target.deadT = 0; target.hp = target.maxHp * 0.4; target.job = null; target.lock = 0; target.setAnim('idle');
      const k = g.kingdoms.get(target.kingdom); if (k && !k.members.includes(target)) k.members.push(target);
      if (g.lineage && g.lineage[target.id]) { delete g.lineage[target.id].died; delete g.lineage[target.id].cause; }
      g.fx.chosenBurst(target);
      target.note(g, `Foi trazido(a) de volta à vida por ${u.fullName}`);
      g.log(`${u.fullName} trouxe ${target.fullName} de volta dos mortos!`, 'good', { x: target.x, y: target.y }, target.id);
      break;
    }
  }
}
// em combate: tenta um feitiço antes do corpo a corpo
export function combatCast(g, u, o) {
  const m = u.mage; if (!m || u.lock > 0) return false;
  const d = Math.hypot(o.x - u.x, o.y - u.y);
  const opts = knownSpells(u).filter(k => { const S = SPELLS[k]; return S.kind === 'attack' && m.mana >= S.mana && (m.cds[k] || 0) <= g.tick && d <= S.range * TILE; });
  if (!opts.length) return false;
  const big = opts.find(k => SPELLS[k].big && enemiesNear(g, u, o.x, o.y, TILE * 3).length >= 3);
  cast(g, u, big || opts.find(k => !SPELLS[k].big) || opts[0], o);
  u.stop();
  return true;
}
// fora do combate (e durante): curar, abençoar, ressuscitar
export function supportCast(g, u) {
  const m = u.mage; if (!m || u.lock > 0 || u.dead) return false;
  const ks = knownSpells(u);
  const ok = k => ks.includes(k) && m.mana >= SPELLS[k].mana && (m.cds[k] || 0) <= g.tick;
  if (ok('ressurreicao')) { const dead = g.units.find(o => o.dead && !o.left && o.isPerson && o.kingdom === u.kingdom && o.deadT < 300 && o.deathCause !== 'velhice' && Math.hypot(o.x - u.x, o.y - u.y) < SPELLS.ressurreicao.range * TILE); if (dead) { cast(g, u, 'ressurreicao', dead); return true; } }
  if (ok('cura')) { const hurtA = alliesNear(g, u, SPELLS.cura.range * TILE).filter(o => o.hp < o.maxHp * 0.55).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0]; if (hurtA) { cast(g, u, 'cura', hurtA); return true; } }
  if (ok('bencao')) { const fighting = alliesNear(g, u, TILE * 4).filter(o => o.job && o.job.type === 'fight'); if (fighting.length >= 2) { cast(g, u, 'bencao', u); return true; } }
  return false;
}
export function manaTick(g, u, atTower) {
  const m = u.mage; if (!m) return;
  m.mana = Math.min(maxMana(u), m.mana + (atTower ? 0.12 : 0.04) * (1 + (u.skills.magia || 0) / 20));
}

// ---------- encantamentos ----------
export function enchantable(k) {
  const out = [];
  for (const u of k.members) if (!u.dead && !u.groupId) for (const sl of ['weapon', 'armor']) { const it = u.equip?.[sl]; if (it && !it.ench) out.push({ u, it }); }
  return out.sort((a, b) => ((b.u.role === 'soldier' || b.u.chosen) ? 1 : 0) - ((a.u.role === 'soldier' || a.u.chosen) ? 1 : 0) || (b.it.rarity - a.it.rarity));
}
export function applyEnchant(g, mage, it, owner) {
  const school = mage.mage.school, E = ENCH[school];
  const fem = /a$/i.test((it.typeName || it.name || '').split(/[ ,]/)[0]);
  const adj = (it.slot === 'weapon' ? E.weapon : E.armor)[fem ? 1 : 0];
  it.ench = { s: school, name: adj };
  if (it.baseName) { it.baseName += ' ' + adj; it.name = `${it.baseName}, ${it.epithet}`; } else it.name += ' ' + adj;
  if (it.slot === 'weapon') it.atk = Math.round(it.atk * 1.1 * 10) / 10; else { it.def = Math.round(it.def * 1.1 * 10) / 10; if (school === 'vida') it.hp += 15; }
  it.value = Math.round((it.value || 10) * 1.6);
  itemHist(it, g.dateShort(), `Encantado(a) por ${mage.fullName} (${SCHOOLS[school].name})`);
  if (owner) refreshMaxHp(owner);
  burst(g, mage.x, mage.y - 20, [SCHOOLS[school].color, SCHOOLS[school].glow], 30, 2.2);
  g.log(`${mage.fullName} encantou ${it.name}${owner ? ' de ' + owner.name : ''}`, 'build', { x: mage.x, y: mage.y }, mage.id);
}
// efeitos dos encantamentos num golpe
export function enchantOnHit(g, a, o, dmg) {
  const w = a.equip && a.equip.weapon;
  let mul = 1;
  if (w && w.ench) {
    const s = w.ench.s;
    if (s === 'fogo') { o.burn = 120; }
    else if (s === 'gelo') { o.slowUntil = g.tick + 200; }
    else if (s === 'vida') { if (o.race === 'zombie' || (o.boss && o.race === 'zombie')) mul = 1.8; a.hp = Math.min(a.maxHp, a.hp + dmg * 0.1); }
    else if (s === 'raio' && rng.chance(0.18)) { const n = g.queryUnits(o.x, o.y, TILE * 3).find(x => x !== o && !x.dead && g.isHostile(a, x)); g.fx.lightning(o.x, o.y); o.damage(g, 6, a, 'magia'); if (n) { g.fx.lightning(n.x, n.y); n.damage(g, 6, a, 'magia'); } }
  }
  const ar = o.equip && o.equip.armor;
  if (ar && ar.ench && rng.chance(0.25)) {
    const s = ar.ench.s;
    if (s === 'fogo') a.burn = 90; else if (s === 'gelo') a.slowUntil = g.tick + 160; else if (s === 'raio') { g.fx.lightning(a.x, a.y); a.damage(g, 5, o, 'magia'); }
  }
  return mul;
}
