// Mossmere's things: gear, loot, beasts and how big the scenery is. Plain data, used by core.js.
(function (root) {
// ---------- gear ----------
// tier: [key, name, weapon power, colour, ore needed, smithing level]
const TIERS = [['rust', 'Rusted', 3, '#c9774a', 'rust', 1], ['moon', 'Iron', 8, '#bfe8ff', 'moon', 8], ['star', 'Steel', 14, '#d9b8ff', 'star', 9],
  ['sun', 'Riot', 20, '#ffd23f', 'sunstone', 13], ['void', 'Black', 28, '#8a4fff', 'emberite', 17]];
// how each weapon class fights: steps between blows, reach in tiles, strength, skill used
const CLASSES = {
  sword: { wait: 3, range: 1, mult: 1, skill: 'Fighting' }, dagger: { wait: 2, range: 1, mult: 0.75, skill: 'Fighting' },
  axe: { wait: 5, range: 1, mult: 1.65, skill: 'Fighting', twoHands: true }, bow: { wait: 3, range: 6, mult: 0.85, skill: 'Ranged', twoHands: true },
  magic: { wait: 4, range: 10, mult: 1.2, skill: 'Magic' },
};
const ITEMS = {}, RECIPES = [];
// every weapon has its own name, from the worst to the best (the last is only found deep underground)
const ARMS = {
  blade: ['Tyre Iron', 'Crowbar', 'Machete', 'Slaughter Blade', 'Black Machete', 'Sluice Bar'],
  dagger: ['Straight Razor', 'Hunting Knife', 'Bone Saw', 'Surgeon\u2019s Knife', 'Black Razor', 'Embalming Blade'],
  axe: ['Felling Axe', 'Sledgehammer', 'Fire Axe', 'Butcher\u2019s Cleaver', 'Black Sledge', 'Warden\u2019s Axe'],
  bow: ['Bolt Pistol', 'Varmint Rifle', 'Double Barrel', 'Deer Rifle', 'Black Shotgun', 'Harpoon Gun'],
  staff: ['Tin Lantern', 'Storm Lantern', 'Road Flare', 'Carbide Lamp', 'Black Lamp', 'Drowned Lamp'],
};
const add = (id, it) => ITEMS[id] = it;
const value = power => Math.round(20 + power * power * 2);   // what a trader asks
const price = power => Math.round(value(power) * 0.2);       // what a trader pays
TIERS.forEach(([key, name, power, color, ore, smith], t) => {
  const xp = [45, 180, 260, 420, 640][t];
  for (const [suffix, label, cls, need] of [['blade', 'Blade', 'sword', 3], ['dagger', 'Dagger', 'dagger', 2], ['axe', 'Greataxe', 'axe', 5], ['bow', 'Crossbow', 'bow', 3], ['staff', 'Staff', 'magic', 3]]) {
    add(key + suffix, { name: ARMS[suffix][t], slot: 'weapon', weapon: power, cls, color, tier: t, sell: price(power), ...(t < 3 && { buy: value(power) }) });
    if (!(t < 3 && suffix === 'blade')) RECIPES.push({ out: key + suffix, need: { [ore]: need }, level: smith, xp: Math.round(xp * need / 4) });
  }
  add(key + 'helm', { name: `${name} Helmet`, slot: 'head', armor: t + 1, color, shape: 'helm', tier: t, sell: price(power), ...(t < 3 && { buy: value(power) }) });
  add(key + 'shield', { name: `${name} Shield`, slot: 'shield', armor: t + 1, color, shape: ['shield_round', 'shield_round_color', 'shield_badge', 'shield_square', 'shield_spikes'][t], tier: t, sell: price(power), ...(t < 3 && { buy: value(power) }) });
  RECIPES.push({ out: key + 'helm', need: { [ore]: 3 }, level: smith, xp: Math.round(xp * 0.7) }, { out: key + 'shield', need: { [ore]: 4 }, level: smith, xp: Math.round(xp * 0.9) });
});
// the armour and blades from the first Mossmere keep their names and strength
const body = (id, name, armor, color, tier, shape = 'plate') => add(id, { name, slot: 'armor', armor, color, shape, tier, sell: 6 + armor * armor * 2, ...(tier < 3 && armor > 1 && { buy: 30 + armor * armor * 14 }) });
body('barkvest', 'Sacking Vest', 1, '#7d6240', 0, 'vest'); body('rustmail', 'Rusted Apron', 3, '#a0643c', 0); body('moonmail', 'Iron Apron', 4, '#a9dcff', 1);
body('starmail', 'Steel Coat', 6, '#8f7ac4', 2); body('sunplate', 'Riot Armour', 9, '#e8b830', 3); body('voidplate', 'Black Armour', 12, '#5c3aa0', 4);
RECIPES.push(
  { out: 'barkvest', need: { capwood: 4 }, level: 1, xp: 30 }, { out: 'rustblade', need: { rust: 3 }, level: 1, xp: 45 },
  { out: 'rustmail', need: { rust: 6 }, level: 5, xp: 90 }, { out: 'moonblade', need: { moon: 4, ironcap: 2 }, level: 8, xp: 180 },
  { out: 'moonmail', need: { moon: 6 }, level: 8, xp: 220 }, { out: 'starblade', need: { star: 4, pinewood: 2 }, level: 9, xp: 260 },
  { out: 'starmail', need: { star: 6 }, level: 10, xp: 340 }, { out: 'sunplate', need: { sunstone: 7, elderwood: 2 }, level: 14, xp: 600 },
  { out: 'voidplate', need: { emberite: 8 }, level: 18, xp: 900 });
RECIPES.sort((a, b) => a.level - b.level);
// starter weapons, sold by traders
add('knife', { name: 'Paring Knife', slot: 'weapon', weapon: 1, cls: 'dagger', color: '#b9c0c8', buy: 14, sell: 4 });
add('woodaxe', { name: 'Splitting Maul', slot: 'weapon', weapon: 2, cls: 'axe', color: '#b9c0c8', buy: 30, sell: 8 });
add('shortbow', { name: 'Nail Gun', slot: 'weapon', weapon: 1, cls: 'bow', color: '#a2703c', buy: 24, sell: 6 });
add('twigstaff', { name: 'Candle Jar', slot: 'weapon', weapon: 1, cls: 'magic', color: '#7ff5a0', buy: 24, sell: 6 });
add('trainsword', { name: 'Rusted Pipe', slot: 'weapon', weapon: 1, cls: 'sword', color: '#b9c0c8', buy: 16, sell: 4 });
// clothes: hats and capes, mostly for looks
const hat = (id, name, shape, color, more) => add(id, { name, slot: 'head', armor: 0, shape, color, cosmetic: true, sell: 20, ...more });
for (const [c, hex] of [['red', '#4a0c0e'], ['blue', '#16203a'], ['green', '#1c2a16'], ['purple', '#2a1438']]) {
  hat(c + 'cap', `${c[0].toUpperCase() + c.slice(1)} Cultist Hood`, 'gnome', hex, { buy: 120 });
  add(c + 'cape', { name: `${c[0].toUpperCase() + c.slice(1)} Cape`, slot: 'cape', armor: 0, color: hex, shape: 'cape', cosmetic: true, buy: 250, sell: 40 });
}
hat('strawhat', 'Scarecrow Hat', 'straw', '#6a5a30', { buy: 60 }); hat('wizardhat', 'Wizard Hat', 'wizard', '#3a3f9e', { buy: 400 });
hat('flowers', 'Thorn Crown', 'flowers', '#3a1a14', { buy: 180 }); hat('partyhat', 'Paper Hat', 'party', '#ff5fa2', { buy: 900 });
hat('pumpkinhead', 'Rotten Pumpkin Head', 'pumpkin', '#ef7a21', { buy: 700 }); hat('horns', 'Horned Cap', 'horns', '#d9cfb4'); hat('goldcrown', 'Golden Crown', 'crown', '#ffd23f', { buy: 6000, sell: 600 });
for (const [id, name, color, armor] of [['wolfcloak', 'Wolf Pelt Cloak', '#8d8a86', 2], ['rootcloak', 'Rootheart Mantle', '#4d7a3c', 4], ['drakecloak', 'Drakewing Cloak', '#b3271d', 5], ['tyrantcloak', 'Tyrant Carapace Cape', '#c8842e', 4], ['kingscape', "Bone King's Cape", '#2b2440', 3]])
  add(id, { name, slot: 'cape', armor, color, shape: 'cape', sell: 120 });

// tools, food and materials
for (const [id, name, more] of [['hatchet', 'Hatchet', { buy: 15 }], ['pick', 'Pick', { buy: 15 }], ['rod', 'Reed Rod', { buy: 12 }],
  ['capwood', 'Rotwood', { sell: 3 }], ['ironcap', 'Gristle', { sell: 9 }], ['pinewood', 'Pinewood', { sell: 9 }], ['elderwood', 'Gallows Wood', { sell: 16 }],
  ['stone', 'Stone', { buy: 4, sell: 1 }], ['rust', 'Rusted Scrap', { sell: 4 }], ['moon', 'Iron Scrap', { sell: 8 }], ['star', 'Steel Scrap', { sell: 14 }], ['sunstone', 'Machine Parts', { sell: 22 }], ['emberite', 'Black Iron', { sell: 32 }],
  ['minnow', 'Raw Grubfish', { sell: 2 }], ['eel', 'Raw Eel', { sell: 8 }], ['pike', 'Raw Pike', { sell: 14 }],
  ['cminnow', 'Charred Grubfish', { heal: 6, sell: 5 }], ['ceel', 'Smoked Eel', { heal: 14, sell: 16 }], ['cpike', 'Roast Pike', { heal: 24, sell: 30 }],
  ['bread', 'Grave Bread', { heal: 8, buy: 9, sell: 2 }], ['pie', 'Meat Pie', { heal: 30, buy: 60, sell: 10 }], ['feast', 'Last Meal', { heal: 60, buy: 220, sell: 40 }],
  ['char', 'Charred Scraps', { sell: 1 }], ['goo', 'Bile', { sell: 6 }], ['pelt', 'Wolf Pelt', { sell: 12 }], ['silk', 'Spider Silk', { sell: 20 }], ['gem', 'Blood Gem', { sell: 60 }], ['ember', 'Black Heart', {}], ['crown', "Rotting Crown", {}]])
  add(id, { name, ...more });

// ---------- beasts ----------
// look: what view.js draws. aggro: how near you can come before it attacks. reach: it can shoot.
const b = (name, look, hp, hit, def, xp, coins, more) => ({ name, look, hp, hit, def, xp, coins, back: 16, tier: 0, ...more });
const BEASTS = {
  mudling: b('Something crawling', 'mudling', 12, 3, 0, 30, 6, { drop: 'goo', back: 10 }),
  hare: b('Something skinned', 'hare', 22, 5, 1, 55, 11, { back: 14 }),
  wisp: b('A voice', 'wisp', 30, 7, 2, 80, 18, { back: 18 }),
  gulper: b('The thing in the bog', 'gulper', 90, 11, 3, 400, 120, { drop: 'ember', back: 40, boss: true }),
  wolf: b('Starved Wolf', 'wolf', 34, 8, 1, 90, 16, { aggro: 4, tier: 0, drop: 'pelt', scale: 1 }),
  boar: b('Carrion Boar', 'boar', 46, 9, 3, 120, 20, { aggro: 3, tier: 1 }),
  slime: b('Gut Heap', 'slime', 40, 7, 2, 100, 14, { tier: 1, drop: 'goo' }),
  bandit: b('Masked man', 'bandit', 40, 8, 2, 110, 25, { aggro: 4, tier: 0 }),
  chief: b('The tall one in the mask', 'chief', 95, 12, 3, 320, 110, { aggro: 5, tier: 1, back: 40, boss: true }),
  frostwisp: b('Frozen Scream', 'frostwisp', 55, 11, 3, 150, 30, { tier: 1, reach: 4 }),
  skel: b('Risen Dead', 'skel', 60, 11, 3, 170, 34, { aggro: 4, tier: 2, back: 14 }),
  skelmage: b('The one who prays', 'skelmage', 70, 13, 3, 220, 45, { aggro: 5, tier: 2, reach: 4, back: 18 }),
  boneking: b('What sits under the barrow', 'boneking', 230, 18, 5, 1500, 600, { aggro: 5, tier: 2, drop: 'crown', back: 40, boss: true, unique: 'kingscape' }),
  spider: b('Skull Weaver', 'spider', 75, 14, 4, 240, 40, { aggro: 5, tier: 2, drop: 'silk' }),
  darkelf: b('Pale Kin', 'darkelf', 90, 16, 4, 300, 60, { aggro: 6, tier: 2, reach: 5 }),
  bat: b('Flayed Bat', 'bat', 55, 13, 2, 180, 30, { aggro: 5, tier: 2 }),
  treant: b('The Hanging Tree', 'treant', 340, 20, 7, 2200, 500, { aggro: 5, tier: 3, boss: true, back: 60, unique: 'rootcloak' }),
  scorpion: b('Bone Stinger', 'scorpion', 120, 19, 7, 420, 75, { aggro: 5, tier: 3 }),
  mummy: b('Wrapped Corpse', 'mummy', 150, 21, 6, 500, 90, { aggro: 4, tier: 3 }),
  tyrant: b('The Carrion Tyrant', 'tyrant', 480, 27, 10, 3600, 900, { aggro: 6, tier: 3, boss: true, back: 60, unique: 'tyrantcloak' }),
  imp: b('Pit Fiend', 'imp', 130, 23, 6, 520, 95, { aggro: 6, tier: 4, reach: 4 }),
  golem: b('Stitched Giant', 'golem', 240, 28, 12, 800, 140, { aggro: 3, tier: 4 }),
  drake: b('Skinwing', 'drake', 700, 34, 13, 6000, 2000, { aggro: 7, reach: 3, tier: 4, boss: true, back: 90, unique: 'drakecloak' }),
};

// width and depth of each scenery model, as a share of its height (measured from the models)
const FEET = { building_home_A_red: [.85, .92], building_home_B_red: [.68, .86], building_home_A_blue: [.85, .92], building_home_B_green: [.68, .86],
  building_tavern_red: [.84, .95], building_blacksmith_blue: [1.31, 1.26], building_market_yellow: [1.83, 1.34], building_well_blue: [.79, .91], building_windmill_yellow: [.77, .56],
  building_church_blue: [.63, .7], building_tower_A_green: [.45, .53], building_lumbermill_green: [.8, .7], building_mine_yellow: [1.41, 1.69], trees_A_medium: [1.35, 1.4],
  trees_B_medium: [1.59, 1.56], mountain_A_grass_trees: [.85, .86], mountain_B: [1.02, 1.06], mountain_C: [1.17, 1.34], hills_A_trees: [1.32, 1.3], crypt: [.75, 1], tent: [1, 1],
  rock_single_B: [2.13, 1.86], rock_single_C: [1.77, 1.77], resource_lumber: [3.27, 1.57], shroomhouse: [1.1, 1.1] };

// coins carried by a beast grow with how tough it is
for (const beast of Object.values(BEASTS)) beast.coins = Math.round(beast.boss ? beast.hp * 0.7 : 1 + beast.hp / 9);
// each trader has their own stall; the two strongest kinds of gear are never sold
const set = key => Object.keys(ITEMS).filter(i => i.startsWith(key) && ITEMS[i].buy);
const SHOPS = {
  pottle: ['hatchet', 'pick', 'rod', 'bread', 'stone', 'trainsword', 'knife', 'shortbow', 'twigstaff', 'woodaxe', ...set('rust'), 'strawhat'],
  trader: ['hatchet', 'pick', 'rod', 'bread', 'pie', ...set('moon'), 'bluecape', 'redcape', 'flowers'],
  tinker: ['bread', 'pie', 'feast', 'stone', 'redcap', 'bluecap', 'greencap', 'purplecap', 'partyhat', 'pumpkinhead', 'goldcrown'],
  elfsmith: ['pie', 'feast', ...set('star'), 'wizardhat', 'greencape', 'purplecape'],
};
// what you can build on open ground. kind: what it does once it stands
const BUILDS = {
  campfire: { name: 'Campfire', need: { capwood: 3 }, kind: 'hearth', tip: 'Cook here, and rest beside it' },
  workbench: { name: 'Forge', need: { capwood: 4, stone: 6 }, kind: 'anvil', tip: 'Make gear at home' },
  chest: { name: 'Storage chest', need: { capwood: 6 }, kind: 'chest', tip: 'Keeps your things' },
  bed: { name: 'Bed', need: { capwood: 6 }, kind: 'bed', tip: 'Wake here if you are knocked out' },
  wall: { name: 'Stone wall', need: { stone: 2 }, kind: 'build', tip: 'Keeps beasts out' },
  fence: { name: 'Fence', need: { capwood: 1 }, kind: 'build', tip: 'A tidy border' },
  torch: { name: 'Torch', need: { capwood: 1 }, kind: 'build', tip: 'Light at night' },
  banner: { name: 'Banner', need: { capwood: 2 }, kind: 'build', m: 'flag_blue', size: 2.2, tip: 'Mark your land' },
  hut: { name: 'Cottage', need: { capwood: 16, stone: 12 }, kind: 'build', m: 'building_home_B_green', size: 5, tip: 'A home of your own' },
  mushhouse: { name: 'Gnome house', need: { capwood: 14, stone: 6 }, kind: 'build', m: 'shroomhouse', size: 2.6, tip: 'Very small door' },
};
// each great beast leaves you a lasting power
const BOONS = { gulper: 'Maw Gut: +12 health', boneking: 'Dead King\u2019s Ward: +3 armour', treant: 'Gallows Gift: trees give double wood', tyrant: 'Tyrant\u2019s Hoard: +50% coins', drake: 'Drakefire: +20% damage' };

// furniture for your own house: only indoors, and all of it comes back if you take it up again
for (const [id, name, need, more] of [['table', 'Table', { capwood: 2 }], ['chair', 'Chair', { capwood: 1 }], ['rug', 'Rug', { capwood: 1 }, { flat: true }], ['bookshelf', 'Bookshelf', { capwood: 3 }], ['plant', 'Potted plant', { stone: 1 }],
  ['lamp', 'Lamp', { capwood: 1 }], ['sofa', 'Sofa', { capwood: 3 }], ['trophy', 'Trophy stand', { stone: 3 }], ['aquarium', 'Fish tank', { stone: 2, capwood: 1 }], ['barrel', 'Barrel', { capwood: 1 }]])
  BUILDS['in_' + id] = { name, need, kind: 'furn', f: id, indoor: true, tip: 'For your house', ...more };
// things that live in the water
Object.assign(BEASTS, {
  shark: { ...BEASTS.wolf, name: 'Corpse Shark', look: 'shark', hp: 70, hit: 9, def: 3, xp: 150, coins: 45, back: 30, tier: 2, aggro: 6, reach: undefined, boss: false, unique: undefined, drop: undefined, swims: true },
  serpent: { ...BEASTS.wolf, name: 'Spine Serpent', look: 'serpent', hp: 180, hit: 15, def: 6, xp: 600, coins: 160, back: 60, tier: 3, aggro: 7, reach: undefined, boss: false, unique: undefined, drop: undefined, swims: true },
  kraken: { ...BEASTS.wolf, name: 'The Drowned God', look: 'kraken', hp: 900, hit: 26, def: 10, xp: 7000, coins: 2500, back: 120, tier: 4, aggro: 8, reach: 3, boss: true, unique: undefined, drop: undefined, swims: true },
});
// ---------- alchemy: what grows, what it does, and what comes out of the pot ----------
const PROPS = { mend: 'Mending', might: 'Might', ward: 'Warding', swift: 'Swiftness', luck: 'Fortune', glow: 'Sight' };
const HERBS = {   // name, sell, Alchemy level, the ground it likes, its two properties
  dewleaf: ['Dewleaf', 3, 1, ['grass'], ['mend', 'swift']],
  heartberry: ['Heartberry', 4, 1, ['grass'], ['mend', 'might']],
  windseed: ['Windseed', 4, 2, ['grass', 'sand'], ['swift', 'luck']],
  ironroot: ['Ironroot', 5, 3, ['stone', 'dirt'], ['ward', 'might']],
  nightshade: ['Nightshade', 6, 3, ['bog', 'dirt'], ['might', 'swift']],
  moonpetal: ['Moonpetal', 8, 4, ['grass', 'bog'], ['luck', 'glow']],
  frostbell: ['Frostbell', 9, 5, ['snow'], ['ward', 'mend']],
  emberbloom: ['Emberbloom', 10, 6, ['ash', 'sand'], ['might', 'glow']],
};
const NATURE = { capwood: ['ward', 'mend'], eel: ['swift', 'mend'], gem: ['luck', 'ward'], moon: ['glow', 'ward'], sunstone: ['might', 'glow'], elderwood: ['ward', 'luck'] };
for (const [id, [name, sell, , , props]] of Object.entries(HERBS)) { ITEMS[id] = { name, sell, herb: true }; NATURE[id] = props; }
for (const [k, name] of Object.entries(PROPS)) ITEMS['pot_' + k] = { name: `${name} Potion`, sell: 14, potion: k };
ITEMS.sludge = { name: 'Murky Sludge', sell: 1 };
// ---------- instruments ----------
const INSTRUMENTS = { reedflute: ['Reed Flute', 30, 'flute'], lute: ['Lute', 60, 'pluck'], handdrum: ['Hand Drum', 45, 'drum'], bellharp: ['Bell Harp', 160, 'bell'] };
for (const [id, [name, buy, voice]] of Object.entries(INSTRUMENTS)) { ITEMS[id] = { name, buy, sell: buy / 3 | 0, instrument: voice }; SHOPS.pottle.push(id); }
// Real proportions. A person stands 1.55 tiles (about 1.75 m); everything is sized against that.
// name: [wall width, overall height, depth, height to the eaves], in tiles
const SIZES = { home_A: [5.6, 7.2, 4.4, 5], home_B: [4.4, 5, 4, 3], tavern: [7, 7.6, 5, 5.3], blacksmith: [5.4, 5.2, 4.4, 3.1], lumbermill: [6, 5.2, 4.4, 3.1], mine: [4.4, 4.8, 4, 3],
  church: [8.2, 13.5, 5.4], tower: [4.4, 11.5, 4.4], windmill: [4.6, 10.5, 4.6], well: [2.2, 2.6, 1.8], market: [3.2, 2.9, 2.4] };
const sizeOf = name => SIZES[name.replace(/^building_/, '').replace(/_(red|blue|green|yellow)$/, '')];
for (const m of Object.keys(FEET)) { const s = m.startsWith('building_') && sizeOf(m); if (s) FEET[m] = [s[0] / s[1], s[2] / s[1]]; }
const SKILL_NAMES = { Ranged: 'Shooting', Magic: 'Lamplight' };
const skillName = k => SKILL_NAMES[k] || k;
const out = { skillName, sizeOf, PROPS, HERBS, NATURE, SHOPS, BUILDS, BOONS, TIERS, CLASSES, ITEMS, RECIPES, BEASTS, FEET };
// Found only deep underground: stronger than anything that can be made or bought.
for (const [part, name] of [['blade', 'Blade'], ['dagger', 'Fang'], ['axe', 'Cleaver'], ['bow', 'Crossbow'], ['staff', 'Staff'], ['helm', 'Crown'], ['shield', 'Ward'], ['plate', 'Plate']]) {
  const from = ITEMS['void' + part], it = { ...from, name: ARMS[part] ? ARMS[part][5] : `Drowned ${name}`, tier: 5, color: '#38e8c8', sell: Math.round((from.sell || 100) * 2) };
  delete it.buy;
  if (it.weapon) it.weapon = Math.round(it.weapon * 1.35);
  if (it.armor) it.armor = Math.round(it.armor * 1.35) + 1;
  ITEMS['deep' + part] = it;
}
BEASTS.deepone = { ...BEASTS.drake, name: 'The One Beneath', look: 'drake', hp: Math.round(BEASTS.drake.hp * 1.6), xp: BEASTS.drake.xp * 2, coins: BEASTS.drake.coins * 2, tier: 4, aggro: 8, boss: true, drop: undefined, back: 1e9 };
// your horse or goat is a thing you carry: equip it to ride, take it off to put it away
add('horse_reins', { name: 'Horse', slot: 'steed', mount: 'horse', color: '#9a5a32', sell: 500 });
add('goat_reins', { name: 'Goat', slot: 'steed', mount: 'goat', color: '#d8d2c4', sell: 230 });

// ---------- two ores in one: weapons halfway between neighbouring tiers ----------
const KINDS = [['blade', 'Blade', 'sword', 3], ['dagger', 'Dagger', 'dagger', 2], ['axe', 'Greataxe', 'axe', 5], ['bow', 'Crossbow', 'bow', 3], ['staff', 'Staff', 'magic', 3]];
const blend = (a, b) => '#' + [1, 3, 5].map(i => Math.round((parseInt(a.slice(i, i + 2), 16) + parseInt(b.slice(i, i + 2), 16)) / 2).toString(16).padStart(2, '0')).join('');
for (let t = 0; t < TIERS.length - 1; t++) {
  const [, na, pa, ca, oa] = TIERS[t], [, nb, pb, cb, ob, smith] = TIERS[t + 1], power = Math.round((pa + pb) / 2);
  for (const [suffix, label, cls, need] of KINDS) {
    const id = `mix${t}${suffix}`;
    add(id, { name: `Patched ${ARMS[suffix][t + 1]}`, slot: 'weapon', weapon: power, cls, color: blend(ca, cb), tier: t, sell: price(power) });
    RECIPES.push({ out: id, need: { [oa]: Math.ceil(need / 2), [ob]: Math.ceil(need / 2) }, level: smith, xp: 60 + t * 120 });
  }
}
RECIPES.sort((a, b) => a.level - b.level);
// ---------- how long things last: better metal, longer life. Boss treasures never wear out ----------
const FOREVER = ['rootcloak', 'drakecloak', 'tyrantcloak', 'kingscape'];
for (const [id, it] of Object.entries(ITEMS)) if ((it.weapon || it.armor) && !FOREVER.includes(id)) it.dur = it.tier === undefined ? 200 : [300, 500, 800, 1100, 1600, 2200][it.tier];
// ---------- found things sometimes carry a knack ----------
const AFFIXES = {
  keen: { name: 'Keen', on: 'weapon', tip: '+20% damage' }, swift: { name: 'Swift', on: 'weapon', tip: 'strikes faster' },
  leech: { name: 'Leeching', on: 'weapon', tip: 'heals you as you fight' }, warding: { name: 'Warding', on: 'armour', tip: '+2 armour' },
  thorned: { name: 'Thorned', on: 'armour', tip: 'hurts whatever strikes you' }, vital: { name: 'Vital', on: 'armour', tip: '+10 health' },
  lucky: { name: 'Lucky', on: 'both', tip: '+25% coins' }, sturdy: { name: 'Sturdy', on: 'both', tip: 'lasts twice as long' },
};
for (const [id, it] of Object.entries(ITEMS)) {
  if (it.tier === undefined || it.tier > 4 || !it.dur) continue;
  for (const [key, a] of Object.entries(AFFIXES)) if (a.on === 'both' || (a.on === 'weapon') === (it.slot === 'weapon'))
    add(`${id}~${key}`, { ...it, name: `${a.name} ${it.name}`, base: id, affix: key, buy: undefined, sell: Math.round((it.sell || 10) * 1.6),
      ...(key === 'warding' && { armor: it.armor + 2 }), ...(key === 'sturdy' && { dur: it.dur * 2 }) });
}
out.AFFIXES = AFFIXES;
// ---------- what happened here: one memory comes back with each step of the story ----------
out.LORE = [
  ['The mere', 'Gravemere was named for the water. The oldest graves have no one in them. The families learned early that the mere gives back whatever is put into it, on the third night, standing up.'],
  ['The first bread', 'In the hungry winter somebody lowered in a loaf. It came back cold and heavy, with long black hair baked through the middle of it. They ate it. All of them. Then they looked at their dead.'],
  ['Third night', 'The dead came home and sat down in their own chairs. They knew the names of things. They did not blink. Asked if they were well, each one waited, and then asked if you were well, in your voice.'],
  ['The thinning', 'A body put back twice comes up with less on it. Put back five times, it forgets its hands. Past nine it has no hair, no name and no fat, only reach. The village calls these the Thin. They run on all fours and they are always, always hungry.'],
  ['The fire', 'Morwen found that the returned hold still in firelight. They stand and watch it, and they remember that they are dead, and remembering keeps them gentle. She has not let herself sleep since. The people in the square are not waiting for you. They are waiting for the light to go out.'],
  ['The one in the bog', 'The largest of the Thin swallowed the coal from her fire. It did not want to remember. It had been put back forty times, by someone who could not bear to lose them.'],
  ['Carried home', 'When you fall, they carry you to the water. You wake in your own bed, undressed and dressed again. There is mud under your nails. There is always mud under your nails.'],
  ['Gallows End', 'The man on the north road says he knows you. He has a ledger. Your name is in it thirty-one times, each entry in a different handwriting. All of the handwritings are yours, getting worse.'],
  ['Masks', 'The masked men were villagers who found out what they were. They cover their faces so that nobody will recognise them and be kind.'],
  ['Measuring', 'The Warden measures everyone. He is not cruel. He has built one box for each time you have gone into the mere and he stores them, empty, in case one of you stays.'],
  ['The star iron', 'The metal that fell in the north rings when you strike it, and every returned person within a mile turns their head toward the sound and keeps it there until morning.'],
  ['The south field', 'The ones under the barrowfield did not rise because somebody held them there. For years. Go and look at the size of the handprints. Then look at your hands.'],
  ['The crown', 'The king under the barrow was the first thing the mere ever gave back. Nobody had put him in.'],
  ['Still here', 'You opened the sluice. That is what you keep forgetting. You meant to drain the mere and end it, and the water went out, and what was lying on the bottom stood up, and it was you, the first one, the real one, who had been there the whole time. It is walking home now. It will want its bed.'],
];
if (typeof module !== 'undefined') module.exports = out; else root.C = out;
})(this);
