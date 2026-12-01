# Vale Aurora

Simulador de mundo de fantasia medieval (inspirado em RimWorld + WorldBox), feito em HTML5/JavaScript puro, com suporte total a celular (toque, pinça, PWA instalável e jogável offline).

Você é um deus observador: reinos de **humanos, elfos e orcs** nascem, constroem, plantam, caçam, pescam, se casam, têm filhos, se rebelam e guerreiam sozinhos. Você pode só assistir — ou intervir com poderes divinos.

## Como rodar

Precisa de um servidor HTTP (módulos ES não funcionam via `file://`):

```bash
python3 -m http.server 8000
# abra http://localhost:8000
```

Para jogar no celular, publique a pasta em qualquer hospedagem estática (GitHub Pages, Netlify, Cloudflare Pages…) e use "Adicionar à tela inicial".

## O que existe

- **Planeta em forma de globo** (estilo RimWorld): você escolhe onde sua civilização nasce. Cada mapa local mostra **uma** civilização; as outras (humanos, elfos, orcs), covis de bandidos e necrópoles vivem em outras partes do globo.
- **Diplomacia e viagens**: caravanas de comércio, emissários, incursões de guerra que chegam pela borda do mapa vindas da direção certa, expedições militares e colonos que partem do seu mapa e viajam pelo globo. Dá para passar a observar qualquer outro reino (o anterior fica guardado do jeito que estava).

- **Mundo procedural**: continentes, rios, biomas (pradaria, floresta, savana, neve, pântano, colinas, montanhas), estações do ano, clima (chuva, tempestade, neve), dia e noite com iluminação.
- **Aldeões estilo RimWorld**: fome, energia, humor com pensamentos, traços de personalidade, 7 habilidades que evoluem, relações, casamentos, filhos, envelhecimento, colapsos mentais (tristeza, brigas, deserção).
- **Reinos estilo WorldBox**: território, construções (salão, casas, armazém, fazendas, quartel, ferraria, taverna, templo, torres), economia, expansão para novas cidades, sucessão real, golpes, rebeliões, diplomacia, guerras e conquista de cidades.
- **Ameaças**: bandidos, lobos, ursos, zumbis (que infectam), dragão, doenças, incêndios.
- **Poderes**: fundar vilas, criar pessoas/animais/monstros, chuva, raio, fogo, meteoro, bênção, praga, terraformação, semear guerra, impor paz e mais.
- **Crônica** com toda a história do mundo; salvar/carregar automático no navegador.

## Arte

- Personagens: [Mana Seed Character Base (demo)](https://seliel-the-shaper.itch.io/character-base) por Seliel the Shaper — sistema "paper doll" com corpo, roupa, cabelo, chapéu, arma e escudo. Orcs e zumbis são recolorações do corpo base.
- Terreno, árvores, construções, animais, efeitos e todos os ícones da interface são pixel art gerada por código (`js/art.js`, `js/icons.js`), na mesma densidade de pixels dos personagens (tile de 32 px).

> Licença dos sprites Mana Seed: uso comercial e não comercial permitido, mas os arquivos originais não devem ser redistribuídos como assets avulsos. Se tornar o repositório público, considere isso.

## Estrutura

| Arquivo | Função |
|---|---|
| `js/game.js` | Núcleo da simulação: tempo, clima, eventos, nascimentos, mortes, guerras |
| `js/units.js` | Pessoas e animais: necessidades, IA de trabalho, combate, social |
| `js/kingdoms.js` | Reinos, cidades, construções, economia, diplomacia |
| `js/world.js` | Geração do mapa, regiões, objetos |
| `js/render.js` | Renderização por chunks com LOD, noite, clima, efeitos |
| `js/art.js` / `js/icons.js` | Pixel art procedural |
| `js/sprites.js` | Paper doll dos personagens Mana Seed |
| `js/ui.js` / `js/input.js` | Interface e controles de toque/mouse/teclado |
| `js/powers.js` | Poderes divinos |
| `js/save.js` | Salvar/carregar (IndexedDB) |
