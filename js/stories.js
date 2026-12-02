// Cenários iniciais (como começar a colônia) e eventos narrativos de pessoas pedindo para se juntar.
import { TILE, DAY_TICKS, RACES } from './config.js';
import { rng } from './util.js';
import { makeItem, equipItem, refreshMaxHp } from './items.js';
import { setTimeoutTick } from './game.js';

const SING = { human: ['humano', 'humana'], elf: ['elfo', 'elfa'], orc: ['orc', 'orc'] };
export const raceWord = u => (SING[u.race] || [u.race, u.race])[u.sex === 'f' ? 1 : 0];
const ao = (u, m, f) => (u.sex === 'f' ? f : m);
const PLAYABLE = ['human', 'elf', 'orc'];
const otherRace = r => rng.pick(PLAYABLE.filter(x => x !== r));
const gear = (g, u, base, material, origin) => equipItem(u, makeItem({ base, material, rarity: rng.chance(0.25) ? 1 : 0, origin, date: g.dateShort() }));
const tell = (g, u, text) => { u.backstory = text; u.note(g, text); };

// ---------------- cenários ----------------
export const SCENARIOS = [
  {
    id: 'vila', name: 'Vila Fundada', diff: 'Fácil', pop: 10,
    blurb: 'Dez colonos com um salão, ferramentas e provisões. O começo clássico.',
    setup(g, k, us) { for (const u of us) tell(g, u, `Um(a) dos fundadores de ${k.name}`); },
    intro: (k, us) => `Dez famílias deixaram a terra natal em busca de solo fértil. Encontraram este vale e ergueram um salão. Agora começa a história de <b>${k.name}</b>.`,
  },
  {
    id: 'sobreviventes', name: 'Três Sobreviventes', diff: 'Médio', pop: 3, mixed: true,
    blurb: 'Três estranhos de raças diferentes, únicos sobreviventes de uma caravana emboscada.',
    stock: { food: 25, wood: 20, stone: 5, iron: 0, gold: 3, copper: 0, tin: 0 },
    setup(g, k, us) {
      const roles = ['o(a) mercador(a) da caravana', 'o(a) guarda contratado(a)', 'um(a) passageiro(a) que pagou para viajar'];
      us.forEach((u, i) => tell(g, u, `Sobreviveu à emboscada da caravana — era ${roles[i] || 'um(a) viajante'}`));
      if (us[1]) { us[1].skills.combate = 7; us[1].role = 'soldier'; gear(g, us[1], 'espada', 'ferro', 'Única arma salva da caravana'); }
      for (let i = 0; i < us.length; i++) for (let j = 0; j < us.length; j++) if (i !== j) us[i].changeOpinion(us[j].id, 25);
      // os bandidos da emboscada ainda rondam
      setTimeoutTick(g, DAY_TICKS * 3, () => spawnBandits(g, k, 2, 'Os bandidos que emboscaram a caravana encontraram o acampamento!'));
    },
    intro: (k, us) => `A caravana atravessava a estrada velha quando flechas surgiram das árvores. Quando a fumaça baixou, só restavam três: ${names(us)}. Estranhos uns para os outros, de povos diferentes, eles juntaram o que sobrou e ergueram um abrigo. <b>Os bandidos ainda estão por perto.</b>`,
  },
  {
    id: 'exilado', name: 'O Exilado', diff: 'Difícil', pop: 1,
    blurb: 'Um único guerreiro veterano banido da corte. Ouro, aço e nada mais.',
    stock: { food: 18, wood: 12, stone: 4, iron: 0, gold: 30, copper: 0, tin: 0 },
    setup(g, k, us) {
      const u = us[0];
      u.level = 8; u.skills.combate = 11; u.skills.social = 8; u.age = Math.max(u.age, 32);
      u.traits = ['corajoso', 'ambicioso']; u.role = 'king';
      gear(g, u, 'espada', 'aco', 'Espada da guarda real'); gear(g, u, 'cota', 'aco', 'Cota da guarda real');
      refreshMaxHp(u); u.hp = u.maxHp;
      tell(g, u, 'Ex-capitão(ã) da guarda real, exilado(a) por um crime que não cometeu');
    },
    intro: (k, us) => `${us[0].fullName} foi ${ao(us[0], 'capitão', 'capitã')} da guarda real até ser acusad${ao(us[0], 'o', 'a')} de traição. Banid${ao(us[0], 'o', 'a')} com apenas sua espada e uma bolsa de ouro, chegou a este vale para recomeçar sozinh${ao(us[0], 'o', 'a')}. Talvez outros desgarrados encontrem seu caminho até aqui...`,
  },
  {
    id: 'expedicao', name: 'Expedição Real', diff: 'Fácil', pop: 6,
    blurb: 'Seis colonos bem equipados, um ferreiro experiente e muitos metais.',
    stock: { food: 70, wood: 60, stone: 40, iron: 30, gold: 12, copper: 12, tin: 6, coal: 15 },
    setup(g, k, us) {
      const [cap, smith] = us;
      cap.role = 'soldier'; cap.skills.combate = 9; gear(g, cap, 'espada', 'ferro', 'Equipamento da coroa'); gear(g, cap, 'escudo', 'ferro', 'Equipamento da coroa');
      tell(g, cap, 'Capitão(ã) da expedição enviada pela coroa');
      if (smith) { smith.skills.forja = 10; tell(g, smith, 'Mestre ferreiro(a) da expedição'); }
      for (const u of us.slice(2)) tell(g, u, 'Colono(a) da expedição real');
    },
    intro: (k, us) => `A coroa enviou uma expedição para reclamar estas terras. Com carroças cheias de ferro, carvão e provisões, ${names(us)} chegaram ao vale para fundar <b>${k.name}</b>.`,
  },
  {
    id: 'praga', name: 'Fugitivos da Praga', diff: 'Muito difícil', pop: 4,
    blurb: 'Quatro fugitivos de uma cidade tomada por mortos-vivos. Um deles está doente.',
    stock: { food: 20, wood: 10, stone: 0, iron: 0, gold: 2, copper: 0, tin: 0 },
    setup(g, k, us) {
      us.forEach(u => tell(g, u, 'Fugiu da cidade tomada pela praga dos mortos'));
      if (us[3]) us[3].disease = 900;
      setTimeoutTick(g, DAY_TICKS * 2, () => spawnUndead(g, k, 3, 'Os mortos seguiram os fugitivos até o vale!'));
      setTimeoutTick(g, DAY_TICKS * 6, () => spawnUndead(g, k, 5, 'Uma nova horda de mortos-vivos surge na névoa!'));
    },
    intro: (k, us) => `Os sinos da cidade pararam de tocar na noite em que os mortos se levantaram. ${names(us)} fugiram pelos esgotos e caminharam por dias. <b>Um deles tosse sangue</b>, e algo os seguiu pela floresta...`,
  },
];
const names = us => us.map(u => `<b>${u.name}</b> (${raceWord(u)})`).join(us.length > 2 ? ', ' : ' e ').replace(/, ([^,]*)$/, ' e $1');

export function scenarioRaces(sc, race) {
  const n = sc.pop;
  if (!sc.mixed) return null;
  const out = [race];
  for (let i = 1; i < n; i++) out.push(i === 1 ? otherRace(race) : rng.pick(PLAYABLE));
  return out;
}
export function applyScenario(g, k, sc) {
  const us = k.members.slice();
  if (sc.stock) Object.assign(k.stock, sc.stock);
  sc.setup(g, k, us);
  for (const u of us) { refreshMaxHp(u); u.hp = u.maxHp; }
  g.scenario = sc.id;
  return { title: sc.name, html: sc.intro(k, us), units: us };
}

function edgePoint(g) {
  const k = g.kingdoms.get(g.colonyKid);
  const cap = k && k.capital;
  const a = rng.next() * Math.PI * 2;
  const p = g.edgeSpawn(a, 2);
  return { p, k, cap };
}
function spawnBandits(g, k, n, text) {
  const { p } = edgePoint(g); if (!p || k.dead) return;
  for (let i = 0; i < n; i++) { const b = g.spawnPerson('bandit', p.x + rng.int(-24, 24), p.y + rng.int(-24, 24), { kingdom: -1, faction: 'bandit', age: rng.int(18, 40) }); b.skills.combate = rng.int(2, 5); }
  g.log(text, 'war', p);
}
function spawnUndead(g, k, n, text) {
  const { p } = edgePoint(g); if (!p || k.dead) return;
  for (let i = 0; i < n; i++) g.spawnPerson('zombie', p.x + rng.int(-24, 24), p.y + rng.int(-24, 24), { kingdom: -1, age: rng.int(20, 60) });
  g.log(text, 'danger', p);
}

// ---------------- pedidos para se juntar ----------------
// cada história cria os candidatos (ainda fora do reino) e diz o que acontece ao aceitar/recusar
const JOIN = [
  {
    id: 'fugitivo', w: 3,
    make(g, k) {
      const race = rng.pick(PLAYABLE), u = person(g, race, rng.int(18, 34));
      const n = rng.int(2, 4);
      return { us: [u], title: 'Fugitivo(a) pede abrigo', text: `${u.fullName}, ${ao(u, 'um', 'uma')} ${raceWord(u)} de ${Math.floor(u.age)} anos, chega correndo pela estrada, ferid${ao(u, 'o', 'a')}. <i>"Por favor! ${n} bandidos estão atrás de mim — roubei de volta o que eles tiraram da minha família!"</i><br><br>Se aceitar, os bandidos vão atacar a colônia.`, onAccept: () => { u.hp = u.maxHp * 0.5; setTimeoutTick(g, 400, () => spawnBandits(g, k, n, `Os bandidos que perseguiam ${u.name} chegaram!`)); tell(g, u, 'Fugiu de bandidos e encontrou abrigo aqui'); }, accept: 'Dar abrigo', refuse: 'Mandar embora' };
    },
  },
  {
    id: 'familia', w: 2,
    make(g, k) {
      const race = rng.pick(PLAYABLE), a = person(g, race, rng.int(24, 40)), b = person(g, race, rng.int(22, 38), a.sex === 'm' ? 'f' : 'm'), c = person(g, race, rng.int(4, 11));
      a.partner = b.id; b.partner = a.id; a.children.push(c.id); b.children.push(c.id); c.parents = [a.id, b.id]; c.surname = a.surname; b.surname = a.surname;
      return { us: [a, b, c], title: 'Família de refugiados', text: `Uma família de ${RACES[race].name.toLowerCase()} se aproxima com uma carroça quebrada: ${a.name}, ${b.name} e ${ao(c, 'o pequeno', 'a pequena')} ${c.name}. <i>"Nosso vilarejo foi queimado na guerra. Trabalhamos em troca de um teto."</i>`, onAccept: () => [a, b, c].forEach(u => tell(g, u, 'Refugiado(a) de um vilarejo queimado na guerra')), accept: 'Acolher a família', refuse: 'Recusar' };
    },
  },
  {
    id: 'ferreiro', w: 2,
    make(g, k) {
      const race = rng.pick(PLAYABLE), u = person(g, race, rng.int(30, 50));
      u.skills.forja = rng.int(9, 14); u.traits = ['trabalhador'];
      return { us: [u], title: 'Ferreiro(a) errante', text: `${u.fullName}, ${ao(u, 'um ferreiro', 'uma ferreira')} ${raceWord(u)} com braços marcados de queimaduras, para na entrada da vila. <i>"Ouvi dizer que há minério nestas colinas. Me dêem uma bigorna e forjarei armas dignas de reis."</i><br><br>Forja: <b>${u.skills.forja}</b>`, onAccept: () => tell(g, u, 'Ferreiro(a) errante em busca de boas colinas de minério'), accept: 'Aceitar', refuse: 'Recusar' };
    },
  },
  {
    id: 'desertor', w: 2,
    make(g, k) {
      const ws = g.ws, lf = ws && ws.local;
      const fs = ws ? [...ws.factions.values()].filter(f => !f.dead && f.kind === 'kingdom' && f !== lf) : [];
      const f = fs.length ? rng.pick(fs) : null;
      const u = person(g, f ? f.race : rng.pick(PLAYABLE), rng.int(20, 35));
      u.skills.combate = rng.int(8, 13); u.level = rng.int(4, 7); u.role = 'soldier';
      gear(g, u, rng.pick(['espada', 'machado', 'maca']), 'ferro', `Arma de ${f ? f.name : 'um exército distante'}`);
      return { us: [u], title: 'Desertor(a) pede asilo', text: `${u.fullName}, ${ao(u, 'um soldado', 'uma soldada')} ${raceWord(u)} de ${f ? `<b>${f.name}</b>` : 'um reino distante'}, larga a arma no chão. <i>"Não aguento mais lutar pelas guerras do meu senhor. Deixem-me viver aqui."</i>${f ? `<br><br>Aceitar vai irritar ${f.name}.` : ''}`, onAccept: () => { if (f && lf) ws.setRel(f, lf, ws.getRel(f, lf) - 15); tell(g, u, `Desertou do exército de ${f ? f.name : 'um reino distante'}`); }, accept: 'Conceder asilo', refuse: 'Devolver' };
    },
  },
  {
    id: 'nobre', w: 1,
    make(g, k) {
      const race = rng.pick(PLAYABLE), u = person(g, race, rng.int(17, 26));
      u.traits = ['belo', 'ambicioso']; u.skills.social = rng.int(8, 13);
      const gold = rng.int(12, 25);
      return { us: [u], title: 'Fuga de um casamento arranjado', text: `${u.fullName}, ${ao(u, 'filho', 'filha')} de uma casa nobre ${raceWord(u) === 'orc' ? 'orc' : 'de ' + RACES[race].name.toLowerCase()}, chega a cavalo no meio da noite. <i>"Meu pai quer me casar com um velho senhor de guerra. Prefiro a lama de uma vila livre!"</i><br><br>Traz <b>${gold} de ouro</b>.`, onAccept: () => { k.stock.gold += gold; tell(g, u, 'Fugiu de um casamento arranjado com a fortuna da família'); }, accept: 'Esconder', refuse: 'Recusar' };
    },
  },
  {
    id: 'erudito', w: 1,
    make(g, k) {
      const race = rng.pick(PLAYABLE), u = person(g, race, rng.int(40, race === 'elf' ? 160 : 60));
      u.traits = ['devoto']; u.skills.social = rng.int(6, 10); u.arcane = true;
      return { us: [u], title: 'Um(a) estudioso(a) das artes arcanas', text: `${u.fullName}, ${ao(u, 'um velho', 'uma velha')} ${raceWord(u)} com um cajado cheio de runas, pede para estudar os cristais destas terras. <i>"Há magia antiga dormindo neste vale. Posso ensinar seu povo a despertá-la... um dia."</i>`, onAccept: () => tell(g, u, 'Estudioso(a) arcano(a) em busca de cristais'), accept: 'Aceitar', refuse: 'Recusar' };
    },
  },
  {
    id: 'ferido', w: 2,
    make(g, k) {
      const race = rng.pick(PLAYABLE), u = person(g, race, rng.int(20, 40));
      u.skills.combate = rng.int(5, 10); u.traits = ['corajoso'];
      return { us: [u], title: 'Viajante ferido(a)', text: `Uma patrulha encontra ${u.fullName}, ${ao(u, 'um', 'uma')} ${raceWord(u)}, caíd${ao(u, 'o', 'a')} na estrada com uma flecha no ombro. ${ao(u, 'Ele', 'Ela')} mal consegue falar. Cuidar del${ao(u, 'e', 'a')} vai custar comida.`, onAccept: () => { u.hp = u.maxHp * 0.25; k.stock.food = Math.max(0, k.stock.food - 8); tell(g, u, 'Foi encontrado(a) ferido(a) na estrada e acolhido(a)'); }, accept: 'Cuidar', refuse: 'Deixar' };
    },
  },
];
function person(g, race, age, sex) {
  const o = { kingdom: -1, age };
  if (sex) o.sex = sex;
  const u = g.spawnPerson(race, -999, -999, o);
  // fica fora do mundo até ser aceito
  u.dead = true; u.left = true; u.deadT = 0; u._pending = true;
  return u;
}

// sorteia um pedido; retorna { title, text, us, accept(), refuse() }
export function rollJoinRequest(g) {
  const k = g.kingdoms.get(g.colonyKid);
  if (!k || k.dead || !k.capital) return null;
  const tot = JOIN.reduce((a, e) => a + e.w, 0);
  let r = rng.next() * tot, ev = JOIN[0];
  for (const e of JOIN) { r -= e.w; if (r <= 0) { ev = e; break; } }
  const req = ev.make(g, k);
  const remove = () => { for (const u of req.us) { const i = g.units.indexOf(u); if (i >= 0) g.units.splice(i, 1); g.unitMap.delete(u.id); } };
  return {
    ...req, kingdom: k,
    doAccept() {
      const p = g.edgeSpawn(rng.next() * Math.PI * 2, 2);
      if (!p) { remove(); return; }
      for (const u of req.us) {
        u.dead = false; u.left = false; u._pending = false;
        u.x = p.x + rng.int(-16, 16); u.y = p.y + rng.int(-8, 8);
        u.kingdom = k.id; u.faction = 'kingdom'; u.home = -1;
        refreshMaxHp(u); if (u.hp > u.maxHp) u.hp = u.maxHp;
        u.job = { type: 'march', dest: g.world.idx(k.capital.x, k.capital.y + 3), t: 0, stage: 0, run: false };
      }
      req.onAccept && req.onAccept();
      k.members = g.units.filter(u => !u.dead && u.kingdom === k.id && u.isPerson);
      g.log(`${req.us.map(u => u.name).join(', ')} ${req.us.length > 1 ? 'foram acolhidos' : 'foi acolhido(a)'} em ${k.name}`, 'good', p, req.us[0].id);
    },
    doRefuse() { remove(); g.log(`${req.title}: o pedido foi recusado`, 'info'); },
  };
}
