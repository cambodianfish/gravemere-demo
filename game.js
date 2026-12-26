// Gravemere screen: saving, panels, mouse, playing with friends. Rules live in core.js, the 3D picture in view.js.
const $ = id => document.getElementById(id);
const cv = $('world'), SAVE = 'gravemere-save2', FIRST = 'gravemere-save';
let S, lastTick = performance.now(), panel = null, shop = 'pottle', tab = 'weapon', draft = null, showing = false, auto = false, spoken = '';

// Saved games: a list of slots, each one a hero in a world of its own.
const SLOTS_KEY = 'gravemere-slots', KEY = id => 'gravemere-slot-' + id;
let slot = null;   // the one being played
const read = key => { try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; } };
function slots() {
  let list = read(SLOTS_KEY);
  if (!Array.isArray(list)) {   // bring over the single save from before there were slots
    list = [];
    const d = read(SAVE) || read(FIRST);
    if (d && d.p) { localStorage.setItem(KEY('1'), JSON.stringify(d)); list.push({ id: '1', at: Date.now() }); }
    localStorage.setItem(SLOTS_KEY, JSON.stringify(list));
  }
  return list.filter(x => read(KEY(x.id)));
}
function keep(id, data) {
  localStorage.setItem(KEY(id), JSON.stringify(data));
  localStorage.setItem(SLOTS_KEY, JSON.stringify([{ id, at: Date.now() }, ...slots().filter(x => x.id !== id)]));
}
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
function save() {
  if (!S || !slot) return;
  const d = M.pack(S);
  // visiting a friend's world must not move your house or your own world
  if (NET.home) Object.assign(d, NET.home.keep, { p: { ...d.p, x: NET.home.keep.x, y: NET.home.keep.y } });
  keep(slot, d);
}
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// what an item does, in a few words
function about(id) {
  const it = M.ITEMS[id], bits = [];
  if (it.weapon) { const c = M.CLASSES[it.cls]; bits.push(`${{ sword: 'Bar or blade', dagger: 'Knife · fast', axe: 'Heavy · slow, very strong', bow: 'Gun · shoots far', magic: 'Lamp · burns from afar' }[it.cls]}`, `power ${it.weapon}`, c.twoHands ? 'two hands' : ''); }
  if (it.armor) bits.push(`armour +${it.armor}`);
  if (it.affix) bits.push(`${M.AFFIXES[it.affix].tip}`);
  if (it.mount) bits.push('put it on to ride · take it off to stow it');
  const d = M.durability(S, id); if (d) bits.push(`durability ${d[0]}/${d[1]}`);
  if (it.heal) bits.push(`heals ${it.heal}, well fed +${Math.round(it.heal * 0.6)} health`);
  if (it.cosmetic) bits.push('for looks');
  if (it.sell) bits.push(`worth ${it.sell} coins`);
  return bits.filter(Boolean).join(' · ');
}
function tip(el, id) {
  el.onmouseenter = () => { const t = $('item'); t.innerHTML = `<img src="${V.icon(id)}" alt=""><b>${M.ITEMS[id].name}</b><br><small>${about(id)}</small>`; t.style.display = 'block'; const r = el.getBoundingClientRect(); t.style.top = Math.min(r.top, innerHeight - t.offsetHeight - 8) + 'px'; t.style.right = (innerWidth - r.left + 10) + 'px'; };
  el.onmouseleave = () => $('item').style.display = 'none';
}

// ---------- the windows over the game ----------
const POPS = ['bag', 'worn', 'skills', 'menu'];
const opened = new Set(JSON.parse(localStorage.getItem('gravemere-windows') || '[]').filter(n => POPS.includes(n)));
let needBag = false;   // a shop, a chest or a hint wants the satchel on screen for now
function windows() {
  for (const n of POPS) {
    const on = opened.has(n) || (n === 'bag' && needBag);
    $('pop-' + n).classList.toggle('open', on);
    document.querySelector(`[data-pop="${n}"]`).classList.toggle('on', on);
  }
  $('dock').style.setProperty('--dock', $('mapbox').offsetHeight + 20 + 'px');
}
function popup(n, want = !(opened.has(n) || (n === 'bag' && needBag))) {
  if (n === 'bag' && !want) dropping = false;
  want ? opened.add(n) : opened.delete(n);
  if (n === 'bag' && !want) needBag = false;
  localStorage.setItem('gravemere-windows', JSON.stringify([...opened]));
  $('item').style.display = 'none';
  windows();
}
for (const b of document.querySelectorAll('[data-pop]')) b.onclick = () => popup(b.dataset.pop);
for (const b of document.querySelectorAll('[data-shut]')) b.onclick = () => popup(b.dataset.shut, false);
$('maphide').onclick = () => { $('maphide').textContent = $('mapbox').classList.toggle('shut') ? '▸' : '▾'; windows(); };
let drawn = '', remembered = null;
function refresh() {
  const p = S.p, hn = showing ? M.hint(S) : null;
  const sig = JSON.stringify([sorting, dropping, S.used, S.sold, S.house, S.p.mount, S.p.boat, S.zone, S.errand, S.bag, S.chest, p.coins, p.hp, M.maxHp(S), M.SLOTS.map(k => p[k]), S.xp, S.quest, S.count, S.bounty, S.boons, S.food.map(f => f.id), S.rested > S.time, M.isNight(S), panel, shop, tab, hn && [hn.type, hn.i, hn.id, hn.out, hn.text], showing, auto, V.plan && V.plan.type]);
  if (sig === drawn) return;
  drawn = sig;
  if (remembered !== null && S.quest > remembered.quest && remembered.of === S && C.LORE[S.quest]) log(`You remember something: “${C.LORE[S.quest][0]}”. (J)`, 'level');
  remembered = { quest: S.quest, of: S };
  $('item').style.display = 'none';
  const q = { title: S.quest === M.END && S.errand ? `Errand ${S.errands + 1}` : M.QUEST[S.quest].title, text: M.questText(S) }, count = { 4: 3, 8: 4, 11: 6 }[S.quest];
  $('qtitle').textContent = q.title;
  $('qtext').textContent = q.text + (count ? ` (${Math.min(count, S.count)}/${count})` : '');
  const up = M.nextHouse(S), wants = !S.house.asked ? '' : S.house.owed ? `You owe Bodger ${S.house.owed} coins` : up ? `${up.name}: ${Object.entries(up.need).map(([i, n]) => `${Math.min(n, M.stock(S, i))}/${n} ${M.ITEMS[i].name}`).join(', ')}` : '';
  $('bounty').textContent = [S.bounty ? `Contract: ${M.BEASTS[S.bounty.kind].name} ${S.bounty.have}/${S.bounty.need}` : '', wants].filter(Boolean).join(' · ');
  needBag = ['pottle', 'chest'].includes(panel) || !!(hn && ['item', 'sell'].includes(hn.type));
  windows();
  $('hpbar').firstChild.style.width = Math.max(0, Math.min(100, p.hp / M.maxHp(S) * 100)) + '%';
  $('hp').textContent = `${p.hp}/${M.maxHp(S)}`; $('coins').textContent = `${p.coins} coins`;
  $('gear').textContent = `${M.zoneName(S.zone)} · ${S.zone.type === 'deep' ? 'Underground' : M.isNight(S) ? 'Night' : 'Day'} · armour ${M.armorOf(S)}`;
  const buffs = [...S.food.map(f => `${M.ITEMS[f.id].name}`), S.rested > S.time ? 'Rested' : '', ...S.boons.map(b => '' + M.BOONS[b].split(':')[0])];
  $('buffs').textContent = buffs.filter(Boolean).join(' · ');
  const slot = (id, cls, click, empty) => {
    const d = document.createElement('div'); d.className = 'slot' + (id ? ' full' : '') + (cls || '');
    if (id) {
      d.innerHTML = `<img src="${V.icon(id)}" alt="">`; tip(d, id); d.onclick = click;
      const left = M.durability(S, id);   // a little bar once something has seen use
      if (left && left[0] < left[1]) d.insertAdjacentHTML('beforeend', `<i class="wear${left[0] < left[1] * 0.15 ? ' low' : ''}" style="width:${left[0] / left[1] * 86}%"></i>`);
      if (M.ITEMS[id].affix) d.classList.add('knack');
    } else if (empty) d.innerHTML = `<small>${empty}</small>`;
    return d;
  };
  $('worn').replaceChildren(...M.SLOTS.map(k => slot(p[k], '', () => { M.unequip(S, k); after(); }, { weapon: 'weapon', head: 'head', armor: 'body', cape: 'cape', shield: 'shield', steed: 'mount' }[k])));
  // a pointer at something in the satchel always shows everything, so it can be found
  const pointing = hn && ['item', 'sell'].includes(hn.type), want = pointing ? 'all' : sorting;
  $('bagtabs').replaceChildren(...[['all', 'All'], ...KINDS].map(([k, name]) => {
    const b = document.createElement('button'), n = k === 'all' ? S.bag.length : S.bag.filter(id => kindOf(id) === k).length;
    b.textContent = k === 'all' ? `All ${n}` : `${name.split(' ')[0]} ${n}`; b.title = name; b.className = want === k ? 'on' : '';
    b.onclick = () => { sorting = k; drawn = ''; refresh(); };
    return b;
  }));
  // each slot keeps its own place in the satchel, whatever is showing
  const shown = S.bag.map((_, i) => i).filter(i => want === 'all' || kindOf(S.bag[i]) === want);
  while (want === 'all' && shown.length < M.BAG) shown.push(shown.length);
  $('bag').replaceChildren(...shown.map(i => slot(S.bag[i], pointing && hn.i === i ? ' hint' : '',
    () => { dropping ? M.drop(S, i) : panel === 'pottle' ? M.sell(S, i) : panel === 'chest' ? M.store(S, i) : M.useItem(S, i); after(); })));
  $('dropmode').classList.toggle('on', dropping); $('bag').classList.toggle('dropping', dropping);
  $('bagnote').textContent = dropping ? '· click to DROP it' : panel === 'pottle' ? '· click to sell' : panel === 'chest' ? '· click to store' : '· click to use or wear';
  $('skills').innerHTML = M.SKILLS.map(s => {
    const l = M.lv(S, s), from = M.xpFor(l), part = (S.xp[s] - from) / (M.xpFor(l + 1) - from);
    return `<div class="skill"><span>${M.skillName(s)}</span><span>${l}</span></div><div class="bar"><i style="width:${Math.min(100, part * 100)}%"></i></div>`;
  }).join('');
  $('ride').style.display = p.steed ? '' : 'none';
  $('ride').title = 'F';
  $('ride').textContent = p.mount ? 'Get down' : p.steed === 'goat_reins' ? 'Ride' : 'Ride';
  $('show').classList.toggle('on', showing); $('auto').classList.toggle('on', auto); $('build').classList.toggle('on', !!V.plan);
  $('tip').style.display = showing || auto || V.plan ? 'block' : 'none';
  if (V.plan) $('tip').textContent = V.plan.type === 'remove' ? 'Click something you built to take it down. Esc to stop.' : `Click open ground to build a ${M.BUILDS[V.plan.type].name}. R turns it, Esc stops.`;
  else if (hn) {
    const verb = hn.type === 'item' ? ' Click the glowing item.' : hn.type === 'sell' ? (panel === 'pottle' ? ' Click the glowing item.' : ' Visit a trader first.') : '';
    $('tip').textContent = '' + hn.text + verb;
    if (hn.text !== spoken) { spoken = hn.text; speak(hn.text); }
  }
  drawPanel(hn);
}

// loot is sorted the same way in the satchel, in storage and on a trader's stall
const KINDS = [['weapon', 'Weapons'], ['armour', 'Armour'], ['clothes', 'Clothes'], ['food', 'Food'], ['stuff', 'Materials and tools']];
const kindOf = id => { const it = M.ITEMS[id]; return it.mount ? 'stuff' : it.slot === 'weapon' ? 'weapon' : it.cosmetic || (it.slot === 'cape' && !it.armor) ? 'clothes' : it.slot ? 'armour' : it.heal ? 'food' : 'stuff'; };
const byKind = list => KINDS.map(([k, name]) => [name, list.filter(e => kindOf(e.id) === k)]).filter(([, l]) => l.length);
let sorting = 'all';   // which kind the satchel is showing
let dropping = false;   // clicks in the satchel throw things away

function drawPanel(hn) {
  const el = $('panel');
  el.style.display = panel ? 'block' : 'none';
  if (!panel) return;
  const top = el.scrollTop;
  el.innerHTML = '';
  const add = (tag, html, parent = el) => { const e = document.createElement(tag); e.innerHTML = html; parent.append(e); return e; };
  const line = (pic, text, label, fn, glow, off) => {
    const e = add('div', `${pic ? `<img src="${V.icon(pic)}" alt="">` : ''}<span>${text}</span><button class="${glow ? 'hint' : ''}">${label}</button>`);
    e.className = 'line' + (off ? ' off' : ''); e.querySelector('button').onclick = () => { fn(); after(); };
    if (pic) tip(e.querySelector('img'), pic);
  };
  if (panel === 'anvil') {
    add('h3', `Forge · Smithing ${M.lv(S, 'Smithing')}`);
    const tabs = add('div', ''); tabs.className = 'row';
    for (const [k, name] of [['weapon', 'Weapons'], ['head', 'Helms'], ['armor', 'Body'], ['shield', 'Shields']]) { const b = add('button', name, tabs); b.className = tab === k ? 'on' : ''; b.onclick = () => { tab = k; drawn = ''; refresh(); }; }
    for (const r of M.RECIPES.filter(r => M.ITEMS[r.out].slot === tab)) {
      const ready = M.lv(S, 'Smithing') >= r.level && Object.entries(r.need).every(([i, n]) => M.has(S, i) >= n);
      line(r.out, `<b>${M.ITEMS[r.out].name}</b> · Smithing ${r.level}<br><small>${Object.entries(r.need).map(([i, n]) => `${M.has(S, i)}/${n} ${M.ITEMS[i].name}`).join(', ')}</small>`, 'Make', () => M.craft(S, r.out), hn && hn.out === r.out, !ready);
    }
  }
  if (panel === 'pottle') {
    add('h3', `${esc(M.THINGS[shop].name)}'s stall · ${S.p.coins} coins`); add('div', 'Click things in your satchel to sell them.');
    for (const [name, list] of byKind(M.SHOPS[shop].map(id => ({ id })))) {
      add('h4', name);
      for (const { id } of list) line(id, `<b>${M.ITEMS[id].name}</b><br><small>${M.ITEMS[id].buy} coins</small>`, 'Buy', () => M.buy(S, id), hn && hn.type === 'buy' && hn.id === id, S.p.coins < M.ITEMS[id].buy);
    }
    if (S.sold.length) {
      add('h4', 'Buy back what you sold');
      S.sold.forEach(({ id }, k) => line(id, `<b>${M.ITEMS[id].name}</b><br><small>${M.ITEMS[id].sell} coins</small>`, 'Buy back', () => M.buyBack(S, k), false, S.p.coins < M.ITEMS[id].sell));
    }
  }
  if (panel === 'chest') {
    add('h3', 'Storage'); add('div', S.chest.length ? 'Click “Take” to get things back.' : 'Empty. Click things in your satchel to store them.');
    for (const [name, list] of byKind(S.chest.map((id, i) => ({ id, i })))) {
      add('h4', `${name} · ${list.length}`);
      for (const { id, i } of list) line(id, M.ITEMS[id].name, 'Take', () => M.fetch(S, i));
    }
  }
  if (panel === 'build') {
    const inHouse = S.zone.type === 'house';
    add('h3', inHouse ? 'Decorate your house' : 'Build'); add('div', inHouse ? 'Put furniture where you like. Taking it up again gives everything back.' : S.zone.type === 'home' ? 'Chop dead trees for wood. Dig rocks for stone, or buy it. Build on open ground away from villages.' : 'Build in your home land, or decorate inside your house.');
    for (const [type, b] of Object.entries(M.BUILDS).filter(([, b]) => inHouse ? b.indoor : !b.indoor && S.zone.type === 'home'))
      line(null, `<b>${b.name}</b> · <small>${b.tip}</small><br><small>${Object.entries(b.need).map(([i, n]) => `${M.has(S, i)}/${n} ${M.ITEMS[i].name}`).join(', ')}</small>`, 'Place', () => { V.plan = { type, turn: 0 }; panel = null; drawn = ''; }, false, !Object.entries(b.need).every(([i, n]) => M.has(S, i) >= n));
    line(null, `<b>Take something down</b><br><small>${inHouse ? 'Gives it all back' : 'Gives back half'}</small>`, 'Remove', () => { V.plan = null; V.plan = { type: 'remove', turn: 0 }; panel = null; drawn = ''; });
  }
  if (panel === 'carpenter') {
    const h = S.house, now = M.HOUSES[h.level], up = M.nextHouse(S);
    add('h3', 'Bodger the carpenter'); add('div', `Your home is a <b>${now.name}</b> (size ${h.level + 1} of ${M.HOUSES.length}).`);
    if (h.owed) {
      add('div', `You still owe <b>${h.owed}</b> coins for the work. Pay it off whenever you like, then I can build the next one.`);
      line(null, '<b>Pay some</b><br><small>Up to 100 coins</small>', 'Pay', () => M.payHouse(S, 100), false, !S.p.coins);
      line(null, '<b>Pay as much as you can</b>', 'Pay all', () => M.payHouse(S, S.p.coins), false, !S.p.coins);
    } else if (up) {
      add('div', `Next: a <b>${up.name}</b>. Bring me the makings (from your satchel or storage) and I'll build it now. You pay ${up.cost} coins afterwards, in your own time.`);
      for (const [i, n] of Object.entries(up.need)) add('div', `${M.stock(S, i) >= n ? '✅' : '▫'} ${M.ITEMS[i].name}: ${Math.min(n, M.stock(S, i))}/${n}`);
      line(null, `<b>Build the ${up.name}</b>`, 'Build it', () => M.upgradeHouse(S), false, !Object.entries(up.need).every(([i, n]) => M.stock(S, i) >= n));
    } else add('div', 'There is no bigger house than this. Lovely work, if I say so myself.');
  }
  if (panel === 'online') onlinePanel(add);
  if (panel === 'lore') {
    const have = Math.min(C.LORE.length, S.quest + 1);
    add('h3', `Memories · ${have} of ${C.LORE.length}`);
    C.LORE.slice(0, have).forEach(([title, text], i) => { add('h4', `${i + 1}. ${title}`); add('div', text); });
    if (have < C.LORE.length) add('div', '<i>The rest has not come back to you yet.</i>');
  }
  add('button', 'Close').onclick = () => { panel = null; refresh(); };
  el.scrollTop = top;
}

// ---------- your hero ----------
const CHOICES = {
  body: ['Body', [['male', 'Male'], ['female', 'Female']]],
  people: ['People', [['gnome', 'Gnome'], ['elf', 'Elf'], ['human', 'Human']]],
  outfit: ['Clothes', [['ranger', 'Ranger'], ['hooded', 'Hooded'], ['knight', 'Knight'], ['mage', 'Mage'], ['barbarian', 'Fur']]],
  hair: ['Men’s hair', [['short', 'Short'], ['crew', 'Crew cut'], ['sidepart', 'Side part'], ['slick', 'Slicked back'], ['pompadour', 'Pompadour'], ['shaggy', 'Shaggy'], ['manbun', 'Man bun'], ['curls', 'Curls'], ['tuft', 'Tufts'], ['mohawk', 'Mohawk'], ['none', 'Shaved'], ['bald', 'Bald']]],
  hair2: ['Women’s hair', [['pixie', 'Pixie'], ['bob', 'Bob'], ['long', 'Long'], ['flowing', 'Flowing'], ['ponytail', 'Ponytail'], ['pigtails', 'Pigtails'], ['braids', 'Braids'], ['sidebraid', 'Side braid'], ['bun', 'Bun'], ['buns', 'Two buns']]],
  beard: ['Beard', [['none', 'None'], ['stubble', 'Stubble'], ['moustache', 'Moustache'], ['goatee', 'Goatee'], ['short', 'Short'], ['full', 'Full'], ['long', 'Long'], ['braided', 'Braided'], ['forked', 'Forked']]],
  pal: ['Companion', [['gnome', 'Gnome'], ['elf', 'Elf'], ['fox', 'Grave fox'], ['cat', 'Bone cat'], ['dog', 'Dead hound'], ['dragon', 'Flayed wyrm'], ['owl', 'Carrion owl'], ['slime', 'Gut heap'], ['wisp', 'Screaming skull'], ['none', 'Alone']]],
};
const COLORS = { hairColor: ['Hair colour', ['#6b4a2e', '#e8d9a0', '#2b2420', '#c0562c', '#e8e8ee', '#8a52c4', '#3b73d9', '#3f9a4a', '#a8642c', '#f6b8d0', '#8a1f2b', '#2fb4b0']], dye: ['Dye', ['#ffffff', '#ff8a80', '#8ab4ff', '#9ae88a', '#ffe28a', '#d0a0ff', '#8ae8e0', '#80808a']] };
const SLIDERS = [['Head', [['width', 'Width', 'narrow', 'wide'], ['length', 'Length', 'short', 'long'], ['jaw', 'Jaw', 'pointed', 'square'], ['chin', 'Chin', 'small', 'strong'], ['cheeks', 'Cheeks', 'lean', 'round']]],
  ['Eyes and brows', [['eyeSize', 'Eye size', 'small', 'big'], ['eyeGap', 'Eye spacing', 'close', 'wide'], ['eyeHeight', 'Eye height', 'low', 'high'], ['browTilt', 'Brow tilt', 'worried', 'fierce'], ['browThick', 'Brows', 'thin', 'bushy']]],
  ['Nose, mouth, ears', [['nose', 'Nose size', 'small', 'big'], ['noseWide', 'Nose width', 'thin', 'broad'], ['mouth', 'Mouth', 'small', 'wide'], ['smile', 'Smile', 'frown', 'grin'], ['ears', 'Ears', 'small', 'big']]]];
let makerTab = 'body';
let styleChoice = 'trainsword', screen = null, portrait = null, chosen = null, worldType = 'set', seed = '', armedDelete = 0;
const STARTER = { people: 'human', outfit: 'hooded', body: 'male', hair: 'long', beard: 'none', skirt: false, pal: 'dog', dye: '#54505a' };
const make = (tag, html, parent) => { const e = document.createElement(tag); e.innerHTML = html; parent.append(e); return e; };
const button = (parent, label, cls, fn) => { const b = make('button', label, parent); b.className = cls || ''; b.onclick = () => { startSound(); fn(); }; return b; };
const randomSeed = () => ['moss', 'fern', 'oak', 'elder', 'amber', 'frost', 'dusk', 'thorn'][Math.random() * 8 | 0] + '-' + (100 + Math.random() * 900 | 0);
const worldName = w => w && w.type === 'random' ? `Random world “${esc(w.seed)}”` : 'Gravemere (set map)';
const lookAt = d => M.cleanLook(d.look || STARTER);
const wornBy = p => Object.fromEntries(M.SLOTS.map(k => [k, M.ITEMS[p && p[k]] ? p[k] : null]));

// what the turning figure should be wearing right now
function showHero() {
  if (!screen) return;
  portrait.close = screen !== 'saves' && (makerTab === 'face' || makerTab === 'hair');
  portrait.pet = screen !== 'saves' && makerTab === 'friend' && draft && draft.pal !== 'none';
  if (screen === 'saves') { const d = chosen && read(KEY(chosen)); if (d) portrait.show(lookAt(d), wornBy(d.p)); else portrait.show(M.cleanLook(STARTER), {}); }
  else portrait.show(M.cleanLook(draft), screen === 'new' ? { weapon: styleChoice } : wornBy(S.p));
}
function openScreen(which) {
  screen = which; panel = null; stopBuilding(); $('item').style.display = 'none';
  if (which === 'saves') { const list = slots(); if (!list.some(x => x.id === chosen)) chosen = list.length ? (slot && list.some(x => x.id === slot) ? slot : list[0].id) : null; if (!chosen) return openScreen('new'); }
  if (which === 'new') { draft = M.cleanLook(STARTER); draft.name = 'Hero'; seed = seed || randomSeed(); }
  if (which === 'look') draft = M.cleanLook(S.look || STARTER);
  $('title').style.display = 'flex';
  drawScreen();
}
function closeScreen() { screen = null; $('title').style.display = 'none'; drawn = ''; lastTick = performance.now(); refresh(); }

function drawScreen() {
  const el = $('choices'), top = el.scrollTop;
  el.innerHTML = '';
  if (screen === 'saves') savesScreen(el); else heroScreen(el);
  el.scrollTop = top;
  showHero();
}
function savesScreen(el) {
  make('h2', 'Who is asleep?', el);
  for (const x of slots()) {
    const d = read(KEY(x.id)), look = lookAt(d), level = Math.max(...['Fighting', 'Ranged', 'Magic'].map(k => M.level(d.xp[k] || 0)));
    const row = button(el, `<b>${esc(look.name)}</b><small>${look.people} · fighting level ${level} · ${d.p.coins | 0} coins<br>${worldName(d.world)} · played ${new Date(x.at).toLocaleDateString()}</small>`, 'save' + (x.id === chosen ? ' on' : ''), () => { chosen = x.id; drawScreen(); });
    row.ondblclick = () => play(x.id);
  }
  const looks = make('div', '<b class="pick">Graphics</b>', el); looks.className = 'row';
  for (const [value, label] of LEVELS) button(looks, label, level === value ? 'on' : '', () => { setQuality(value, true); drawScreen(); });
  const row = make('div', '', el); row.className = 'row';
  button(row, 'Wake up', 'on big', () => play(chosen));
  button(row, 'New hero', 'big', () => openScreen('new'));
  const more = make('div', '', el); more.className = 'row';
  button(more, 'Save to a file', '', () => exportSave(chosen));
  button(more, 'Load a file', '', () => $('file').click());
  button(more, Date.now() - armedDelete < 4000 ? 'Click again to delete' : 'Delete', '', () => {
    if (Date.now() - armedDelete > 4000) { armedDelete = Date.now(); setTimeout(() => screen === 'saves' && drawScreen(), 4100); return drawScreen(); }
    armedDelete = 0;
    localStorage.removeItem(KEY(chosen)); localStorage.setItem(SLOTS_KEY, JSON.stringify(slots().filter(y => y.id !== chosen)));
    if (slot === chosen) slot = null;
    chosen = null; openScreen('saves');
  });
}
function heroScreen(el) {
  const first = screen === 'new';
  make('h2', first ? 'Who were you?' : 'My hero', el);
  const name = make('div', '<b>Name</b> <input id="hname" maxlength="16">', el).querySelector('input'); name.value = draft.name; name.oninput = () => draft.name = name.value;
  const pickRow = (title, list, current, set, paint) => {
    const line = make('div', title ? `<b class="pick">${title}</b>` : '', el); line.className = 'row';
    for (const item of list) { const [value, label] = Array.isArray(item) ? item : [item, '']; const b = button(line, label, current === value ? 'on' : '', () => { set(value); drawScreen(); }); if (paint) paint(b, value); }
  };
  const tabs = make('div', '', el); tabs.className = 'row tabs';
  for (const [k, label] of [['body', 'Body'], ['face', 'Face'], ['hair', 'Hair'], ['clothes', 'Clothes'], ['friend', 'Friend']]) button(tabs, label, makerTab === k ? 'on' : '', () => { makerTab = k; drawScreen(); });
  const keep = () => { if (!first) { S.look = M.cleanLook(draft); save(); } };
  const setFace = more => { draft.face = M.cleanFace({ ...draft.face, ...more }); keep(); };
  const swatch = key => (b, v) => { b.className = 'swatch'; b.style.background = v; if (draft.face[key] === v) b.style.outline = '3px solid #a8641c'; };
  const change = (k, v) => {
    // choosing a body sets a starting style; every part of it can still be changed
    if (k === 'body' && v !== draft.body) Object.assign(draft, v === 'female' ? { hair: 'long', beard: 'none', skirt: true } : { hair: 'short', beard: 'full', skirt: false });
    draft[k] = v; if (!first) { S.look = M.cleanLook(draft); save(); } };
  const choose = (...keys) => { for (const k of keys) { const [title, list] = CHOICES[k], to = k === 'hair2' ? 'hair' : k; pickRow(title, list, draft[to], v => change(to, v)); } };   // both rows of hair are open to anyone
  const colour = k => pickRow(COLORS[k][0], COLORS[k][1], draft[k], v => change(k, v), (b, v) => { b.className = 'swatch'; b.style.background = v; if (draft[k] === v) b.style.outline = '3px solid #a8641c'; });
  if (makerTab === 'body') {
    choose('body', 'people'); pickRow('Skin', M.SKINS, draft.face.skin, v => setFace({ skin: v }), swatch('skin'));
    const line = make('div', `<b class="pick">Decay</b><small>fresh</small><input type="range" min="0" max="10" value="${draft.decay || 0}"><small>long dead</small>`, el); line.className = 'row slide';
    line.querySelector('input').oninput = e => { draft.decay = +e.target.value; keep(); showHero(); };
  }
  if (makerTab === 'friend') {
    choose('pal');
    if (draft.pal !== 'none') {
      const named = make('div', '<b class="pick">Its name</b><input maxlength="14" placeholder="no name">', el); named.className = 'row';
      const box = named.querySelector('input'); box.value = draft.palName || ''; box.oninput = () => { draft.palName = box.value; keep(); };
      pickRow('Colour', ['#ffffff', '#e0742a', '#2b2420', '#f4f0e8', '#8a8f9a', '#c8913e', '#3b73d9', '#d8402f', '#3f9a6a', '#8a52c4', '#f6b8d0'], draft.palColor || '#ffffff', v => change('palColor', v), (b, v) => { b.className = 'swatch'; b.style.background = v === '#ffffff' ? 'linear-gradient(135deg,#fff 45%,#c8a070 55%)' : v; b.title = v === '#ffffff' ? 'Natural' : ''; if ((draft.palColor || '#ffffff') === v) b.style.outline = '3px solid #a8641c'; });
      pickRow('Hat', M.PAL_HATS.map(h => [h, h === 'none' ? 'None' : M.ITEMS[h].name.replace(' Gnome Hat', ' cap')]), draft.palHat || 'none', v => change('palHat', v));
      const line = make('div', `<b class="pick">Size</b><small>small</small><input type="range" min="-10" max="10" value="${Math.round((draft.palSize || 0) * 10)}"><small>big</small>`, el); line.className = 'row slide';
      line.querySelector('input').oninput = e => { draft.palSize = e.target.value / 10; keep(); showHero(); };
    }
  }
  if (makerTab === 'hair') { choose('hair', 'hair2', 'beard'); colour('hairColor'); if (draft.outfit === 'hooded') make('small', 'The hood covers your hair; take it off to see the styles.', el); }
  if (makerTab === 'clothes') { choose('outfit'); colour('dye'); pickRow('Extras', [['skirt', draft.skirt ? 'Skirt: on' : 'Skirt: off'], ['hat', draft.hat ? 'Hats: shown' : 'Hats: hidden']], '', k => change(k, !draft[k])); }
  if (makerTab === 'face') {
    pickRow('Face type', Object.keys(M.FACES).map(k => [k, k[0].toUpperCase() + k.slice(1)]), Object.keys(M.FACES).find(k => Object.entries(M.FACES[k]).every(([a, v]) => draft.face[a] === v)), v => setFace(M.FACES[v]));
    const style = (title, key) => pickRow(title, M.FACE_STYLES[key].map(v => [v, v === 'none' ? 'None' : v === 'patch' ? 'Eyepatch' : v === 'paint' ? 'War paint' : v[0].toUpperCase() + v.slice(1)]), draft.face[key], v => setFace({ [key]: v }));
    style('Eyes', 'eyes'); pickRow('Eye colour', M.EYES, draft.face.eyeColor, v => setFace({ eyeColor: v }), swatch('eyeColor')); style('Nose', 'noseStyle'); style('Mouth', 'mouthStyle'); style('Touches', 'extra');
    for (const [title, list] of SLIDERS) {
      make('h3', title, el);
      for (const [key, name, low, high] of list) {
        const line = make('div', `<b class="pick">${name}</b><small>${low}</small><input type="range" min="-10" max="10" value="${Math.round(draft.face[key] * 10)}"><small>${high}</small>`, el); line.className = 'row slide';
        line.querySelector('input').oninput = e => { setFace({ [key]: e.target.value / 10 }); showHero(); };   // the list stays put while you drag
      }
    }
    const more = make('div', '', el); more.className = 'row';
    button(more, 'Surprise me', '', () => { const any = l => l[Math.random() * l.length | 0]; setFace({ ...Object.fromEntries(SLIDERS.flatMap(([, l]) => l).map(([k]) => [k, (Math.random() + Math.random() - 1)])), ...Object.fromEntries(Object.entries(M.FACE_STYLES).map(([k, l]) => [k, any(l)])), eyeColor: any(M.EYES) }); drawScreen(); });
    button(more, 'Reset face', '', () => { draft.face = M.cleanFace({ skin: draft.face.skin }); keep(); drawScreen(); });
  }
  if (first && makerTab === 'body') {
    pickRow('Fight with', [['trainsword', 'Pipe'], ['shortbow', 'Nail gun'], ['twigstaff', 'Candle']], styleChoice, v => styleChoice = v);
    pickRow('World', [['set', 'Set map'], ['random', 'Random world']], worldType, v => worldType = v);
    if (worldType === 'random') {
      const line = make('div', '<b class="pick">World name</b><input maxlength="24">', el); line.className = 'row';
      const i = line.querySelector('input'); i.value = seed; i.oninput = () => seed = i.value;
      button(line, 'Another', '', () => { seed = randomSeed(); drawScreen(); });
      make('small', 'The villages stay; the land, roads, beasts and riches around them are rolled fresh. The same name always makes the same world.', el);
    } else make('small', 'The hand-made land, the same every time.', el);
  }
  const row = make('div', '', el); row.className = 'row';
  if (first) {
    button(row, 'Wake up', 'on big', () => start(name.value));
    if (slots().length) button(row, 'Back', 'big', () => openScreen('saves'));
  } else button(row, 'Done', 'on big', () => { S.look = M.cleanLook({ ...draft, name: name.value }); closeScreen(); save(); });
}

// put a world on screen
function enter(state) {
  S = state; NET.home = null; NET.friends = []; auto = false; showing = false; spoken = ''; V.mark = null; drawn = ''; $('log').innerHTML = '';
}
function busy(text, then) {
  $('wait').textContent = text; $('wait').style.display = 'block';
  setTimeout(() => { then(); $('wait').style.display = 'none'; }, 60);
}
function play(id) {
  const d = read(KEY(id));
  if (!d) return;
  busy('Opening the world…', () => { slot = id; enter(M.restore(d)); closeScreen(); save(); log(`${lookAt(d).name}. You were gone a long while.`, 'talk'); });
}
function start(name) {
  const world = worldType === 'random' ? { type: 'random', seed: seed.trim() || randomSeed() } : { type: 'set' };
  busy(world.type === 'random' ? 'Rolling a new world…' : 'Opening the world…', () => {
    const state = M.newGame(world);
    state.look = M.cleanLook({ ...draft, name }); state.p.weapon = styleChoice;
    slot = newId(); enter(state); showing = false; seed = ''; closeScreen(); save();
    log('Click the ground to walk. You know how. You have done this before.', 'talk');
  });
}

// a save as a file in your Downloads folder, and back again
function exportSave(id) {
  const d = read(KEY(id));
  if (!d) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify({ gravemere: 1, save: d })], { type: 'application/json' }));
  a.download = `gravemere-${lookAt(d).name.replace(/[^\p{L}\p{N}]+/gu, '-')}.json`;
  document.body.append(a); a.click(); a.remove();
  note('Saved to your Downloads folder.');
}
function importSave(text) {
  let d;
  try { const f = JSON.parse(text); d = f.gravemere && f.save; if (!d || !d.p || !d.xp || !Array.isArray(d.bag)) throw 0; d = M.pack(M.restore(d)); }
  catch (e) { return note('That file is not a Gravemere save.'); }
  chosen = newId(); keep(chosen, d); openScreen('saves'); note('Loaded. Press Play.');
}
const note = text => { if (screen) make('div', esc(text), $('choices')).className = 'level'; };

// ---------- playing with friends on the same Wi-Fi ----------
const link = new URLSearchParams(location.hash.slice(1));
const NET = { url: link.get('host') ? `http://127.0.0.1:${+link.get('host')}` : location.protocol === 'http:' ? location.origin : null,
  code: link.get('code'), share: link.get('share'), id: Math.random().toString(36).slice(2, 10), friends: [], say: '', saidAt: 0, busy: false, ok: false, fails: 0 };
async function sync() {
  if (!NET.url || NET.busy || screen || !S.look) return;
  NET.busy = true;
  const p = S.p;
  const body = { code: NET.code, id: NET.id, look: S.look, worn: Object.fromEntries(M.SLOTS.map(k => [k, p[k]])), x: p.x, y: p.y, hp: p.hp / M.maxHp(S),
    zone: JSON.stringify(S.zone), boat: !!p.boat, mount: p.mount, fighting: !!(p.doing && p.doing.what === 'fight' && p.doing.until > S.time), say: performance.now() - NET.saidAt < 6000 ? NET.say : '', hits: S.hits.splice(0, 20), world: link.get('host') ? S.world : undefined };
  try {
    const r = await fetch(NET.url + '/sync', { method: 'POST', body: JSON.stringify(body), signal: AbortSignal.timeout(4000) });
    if (!r.ok) throw new Error(r.status);
    const d = await r.json(), num = (v, max) => Math.max(0, Math.min(max, v | 0));
    NET.friends = d.players.filter(f => f.zone === JSON.stringify(S.zone)).map(f => ({ id: String(f.id), look: M.cleanLook(f.look || {}), x: num(f.x, M.W - 1), y: num(f.y, M.H - 1), hp: +f.hp || 0, boat: !!f.boat, mount: ['horse', 'goat'].includes(f.mount) ? f.mount : '', fighting: !!f.fighting, say: String(f.say || '').slice(0, 80),
      worn: Object.fromEntries(M.SLOTS.map(k => [k, M.ITEMS[f.worn && f.worn[k]] && M.ITEMS[f.worn[k]].slot === k ? f.worn[k] : null])) }));
    for (const [id, dmg] of d.hits) M.friendHit(S, id | 0, dmg);
    if (!link.get('host') && d.world && JSON.stringify(M.cleanWorld(d.world)) !== JSON.stringify(S.world)) visit(M.cleanWorld(d.world));
    if (!NET.ok) log('Connected. Friends who join will appear here.', 'level');
    NET.ok = true; NET.fails = 0;
  } catch (e) {
    if (++NET.fails < 4) { NET.busy = false; return; }   // one slow moment is not a lost connection
    if (NET.ok) log('Lost the connection to the other players.', 'warn');
    NET.ok = false; NET.friends = [];
  }
  NET.busy = false;
  $('players').textContent = NET.ok ? `${NET.friends.length + 1} playing: ${[S.look.name, ...NET.friends.map(f => f.look.name)].join(', ')}` : '';
}
function visit(world) {
  const d = M.pack(S), home = NET.home || { keep: { world: d.world, built: d.built, home: d.home, x: d.p.x, y: d.p.y } };
  const state = M.restore({ ...d, world, zone: { type: 'home' }, from: null, built: [], decor: [], home: null, boat: false, p: { ...d.p, x: -1, y: -1 } });
  enter(state); NET.home = home;
  log('You have joined your friend\'s world.', 'level');
}
setInterval(sync, 200);
function onlinePanel(add) {
  add('h3', 'Play with friends');
  if (NET.share) { add('div', 'Friends on your Wi-Fi open this in their web browser:'); const i = add('input', ''); i.value = NET.share; i.readOnly = true; i.style.width = '100%'; i.onclick = () => i.select(); }
  else if (NET.url) add('div', NET.ok ? 'You are connected.' : 'Trying to connect…');
  else add('div', 'Close this window and open <b>Gravemere Online</b> from Desktop → games. It shows a link your friends on the same Wi-Fi can open.');
  if (NET.url) {
    add('div', '<b>Say something</b>');
    const i = add('input', ''); i.maxLength = 80; i.style.width = '100%'; i.placeholder = 'Type and press Enter';
    i.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter' && i.value.trim()) { NET.say = i.value.trim(); NET.saidAt = performance.now(); log(`You: ${NET.say}`, 'talk'); i.value = ''; panel = null; drawn = ''; refresh(); } };
    setTimeout(() => i.focus(), 0);
  }
}

// ---------- what just happened ----------
function log(text, type) {
  const d = document.createElement('div'); d.textContent = text; d.className = type;
  $('log').append(d);
  while ($('log').children.length > 6) $('log').firstChild.remove();
  setTimeout(() => d.remove(), type === 'msg' ? 5000 : 11000);
}
function events() {
  const now = performance.now();
  for (const e of S.events.splice(0)) {
    V.event(e, now);
    if (e.type === 'hurt' && e.n) { Horror.splat(e.n > maxed() * 0.15 ? 3 : 1); if (S.p.hp < maxed() * 0.3 && Math.random() < 0.3) Horror.scare(); }
    if (e.text && /^YOU DIED/.test(e.text)) Horror.died();
    if (e.type === 'travel' && S.zone.type === 'deep' && Math.random() < 0.3) setTimeout(() => Horror.scare(), 2500 + Math.random() * 6000);
    if (e.type === 'aggro') Sound.sfx('whisper'); else if (e.type === 'die') Sound.sfx('die');
    if (e.type === 'hit') { V.float(e.x, e.y, String(e.n || 'miss'), e.from === 'friend' ? '#8ae8ff' : e.from === 'pal' ? '#d8b0ff' : '#fff', now); if (e.from === 'me') Sound.sfx('hit'); }
    else if (e.type === 'hurt') { V.float(e.x, e.y, e.n ? '-' + e.n : 'block', '#ff8a70', now); if (e.n) Sound.sfx('hurt'); }
    else if (e.type === 'xp') { if (e.skill !== 'Vigour') { V.float(S.p.x, S.p.y - 0.5, `+${e.amount} ${M.skillName(e.skill)}`, '#c8f58a', now); Sound.sfx('xp', 0.15); } }
    else if (e.type === 'travel') { log(e.text, 'level'); stopBuilding(); panel = null; V.mark = null; NET.friends = []; drawn = ''; Sound.sfx('spell'); save(); }
    else if (e.type === 'open') { panel = e.what; if (e.what === 'pottle') shop = e.shop; drawn = ''; }
    else if (e.text && e.type !== 'bubble') {
      log(e.text, e.type);
      if (e.type === 'level' || e.type === 'win') Sound.sfx(e.type);
      else if (/loot|reward|gives you|You get /i.test(e.text)) Sound.sfx('loot');
      else if (/coins/.test(e.text)) Sound.sfx('coin');
      if (e.type === 'talk' && !showing) speak(e.text);
    }
  }
}
function after() { events(); refresh(); save(); }
const maxed = () => M.maxHp(S);
// how frightened you are: it drives the red at the edges and your heartbeat
let fright = 0, nextBeat = 0;
function dreadNow(now) {
  if (screen) { V.fear = 0; return; }
  const hurt = Math.max(0, Math.min(1, (0.65 - S.p.hp / maxed()) / 0.5)), hunted = S.obj.some(o => o.angry && o.gone <= S.time && Math.abs(o.x - S.p.x) < 7 && Math.abs(o.y - S.p.y) < 7) ? 0.22 : 0;
  fright += (Math.max(hurt, hunted) - fright) * 0.03; V.fear = fright;
  if (fright > 0.12 && now > nextBeat) { nextBeat = now + 1100 - fright * 600; Sound.sfx('heart'); }
}
V.onStalk = () => Sound.sfx('heart', 0.9);
V.onSeen = () => { Sound.sfx('whisper', 0.6); if (Math.random() < 0.5) Horror.scare(); };


// ---------- sound (made in sound.js) ----------
let voiceOn = true, voice;
const volume = () => $('volume').value / 100;
function region() {
  const g = S.map[S.p.y][S.p.x], { x, y } = S.p, z = S.zone;
  if (z.type === 'house' || z.type === 'inside') return 'hearth';
  if (z.type === 'sea') return S.obj.some(o => o.angry) ? 'drums' : 'valley';
  if (z.type === 'deep') return S.obj.some(o => o.angry) ? 'drums' : 'barrow';
  if (z.type === 'realm') return { frost: 'frost', ember: 'drums', gloom: 'barrow', fungal: 'gnome' }[z.theme];
  if (S.obj.some(o => o.angry && Math.abs(o.x - x) < 8 && Math.abs(o.y - y) < 8)) return 'drums';
  if (z.type === 'home' && x > 42 && x < 63 && y > 94 && y < 117) return 'gnome';
  if (z.type === 'home' && x > 123 && x < 148 && y > 23 && y < 44) return 'elf';
  if (M.safe(x, y, S.safe)) return M.isNight(S) ? 'hearth' : 'valley';
  if (g === 'snow') return 'frost';
  if (g === 'sand') return 'desert';
  if (g === 'ash') return 'drums';
  if (g === 'dirt' || g === 'bog' || M.isNight(S)) return 'barrow';
  return 'valley';
}
const musicNow = () => { const choice = $('music').value; return choice === 'auto' ? (screen ? 'hearth' : region()) : choice; };
function placeSound() {
  if (screen) return null;
  const { x, y } = S.p, g = S.map[y][x];
  if (S.p.boat) return 'boat';
  if (S.obj.some(o => o.kind === 'hearth' && Math.abs(o.x - x) < 4 && Math.abs(o.y - y) < 4)) return 'fire';
  if ([[3, 0], [-3, 0], [0, 3], [0, -3]].some(([a, b]) => (S.map[y + b] || [])[x + a] === 'water')) return 'water';
  return g === 'snow' ? 'snow' : g === 'ash' ? 'ash' : g === 'sand' ? 'sand' : M.isNight(S) ? 'night' : 'day';
}
function startSound() { Sound.volume(volume()); Sound.start(musicNow, placeSound); }
// what your own hands and feet are doing
let did = 0, walked = 0;
function bodySounds() {
  const p = S.p, d = p.doing;
  const going = p.x !== p.px || p.y !== p.py;
  if (!going && walked > 6 && Math.random() < 0.22) Sound.sfx('behind', 0.3);   // something stops a moment after you do
  walked = going ? walked + 1 : 0;
  // the radio in your pocket hisses when something is close
  const nearest = Math.min(99, ...S.obj.filter(o => M.BEASTS[o.kind] && o.gone <= S.time).map(o => Math.hypot(o.x - p.x, o.y - p.y)));
  if (nearest < 7 && S.time % (nearest < 3 ? 3 : 8) === 0) Sound.sfx('static');
  if (going) { if (!p.boat) Sound.sfx('step'); else if (S.time % 3 === 0) Sound.sfx('oar'); }
  if (d && d.until > S.time && d.until !== did) {
    did = d.until;
    const cls = p.weapon ? M.ITEMS[p.weapon].cls : 'sword';
    Sound.sfx(d.what === 'fight' ? (cls === 'bow' ? 'bow' : cls === 'magic' ? 'spell' : 'swing') : d.what);
  }
}
function speak(text) {
  if (voice) voice.pause();
  const file = typeof VOICE !== 'undefined' && VOICE[text];
  if (voiceOn && file) { voice = new Audio(file); voice.volume = Math.min(1, volume() * 1.4); voice.play().catch(() => {}); }
}

// ---------- mouse ----------
function label(o) {
  const k = o.kind, n = M.NODES[k] || M.THINGS[k];
  if (M.BEASTS[k]) return `Fight ${M.BEASTS[k].name} (${o.hp}/${M.statsOf(o).hp} health)`;
  if (k === 'door') return o.to.type === 'up' ? 'Step back outside' : `Go into ${o.name}`;
  if (k === 'ship') return `Board ${o.name}`;
  if ((k === 'horse' || k === 'goat') && S.p.steed !== k + '_reins' && !M.has(S, k + '_reins')) return `Buy this ${n.name.toLowerCase()} (${M.PRICES[k]} coins)`;
  if (k === 'bed' && S.zone.type === 'house') return 'Sleep here: you will wake here from now on';
  if (k === 'furn') return (M.BUILDS['in_' + o.f] || {}).name || n.name;
  if (o.to) return o.kind === 'ladder' ? 'Climb back up' : `${n.verb} ${k === 'cave' ? 'the cave, into the Deep' : o.name}`;
  if (k === 'folk') return `Chat with ${o.name}`;
  return n.verb ? `${n.verb} ${n.name}${n.level > 1 ? ` (needs ${M.skillName(n.skill)} ${n.level})` : ''}` : n.name;
}
function go(tx, ty) {   // walk there, or as near as the ground allows
  tx = Math.max(1, Math.min(M.W - 2, tx)); ty = Math.max(1, Math.min(M.H - 2, ty));
  M.walk(S, tx, ty);
  for (let r = 1; r <= 4 && !S.p.path.length && !S.p.ashore && !S.p.boat; r++) for (let dy = -r; dy <= r && !S.p.path.length; dy++) for (let dx = -r; dx <= r && !S.p.path.length; dx++) if (!M.solid(S, tx + dx, ty + dy)) M.walk(S, tx + dx, ty + dy);
  V.mark = S.p.path.length ? S.p.path[S.p.path.length - 1] : null;
}
function stopBuilding() { V.plan = null; drawn = ''; }
function aim(tx, ty) {
  if (!V.plan || V.plan.type === 'remove') return;
  V.plan.x = tx; V.plan.y = ty; V.plan.ok = !M.canBuild(S, V.plan.type, tx, ty, V.plan.turn);
}
let drag = null;
cv.onmousedown = ev => {
  startSound();
  if (ev.button !== 0) { drag = { x: ev.clientX, y: ev.clientY }; return; }
  auto = false; panel = null;
  const { o, tx, ty } = V.pick(S, ev);
  if (V.plan && o && M.BEASTS[o.kind]) stopBuilding();   // an enemy is always for fighting, even mid-build
  if (V.plan) {
    if (V.plan.type === 'remove') { const mine = o && o.built ? o : S.obj.find(t => t.built && t.x === tx && t.y === ty); if (mine && !M.demolish(S, mine.id)) log('Stand closer to take that down.', 'warn'); }
    else M.build(S, V.plan.type, tx, ty, V.plan.turn);
    aim(tx, ty);
  } else if (o) { M.use(S, o.id); V.mark = { x: o.x, y: o.y }; }
  else go(tx, ty);
  drawn = ''; after();
};
window.addEventListener('mouseup', () => drag = null);
cv.oncontextmenu = ev => ev.preventDefault();
let mouse = null;
// what the pointer is on; asked again as things move, so a walking enemy stays marked
function hovering() {
  const h = $('hover');
  const found = mouse && !screen && !drag ? V.pick(S, mouse) : null, o = found && found.o, beast = o && M.BEASTS[o.kind];
  V.hover = o && (!V.plan || beast) ? o.id : null;
  h.style.display = V.hover === null ? 'none' : 'block';
  cv.style.cursor = beast ? 'crosshair' : 'pointer';
  if (V.hover === null) return found;
  h.className = beast ? 'foe' : '';
  if (beast) {
    const b = M.statsOf(o), mine = M.lv(S, M.classOf(S).skill) * 3 + (S.p.weapon ? M.ITEMS[S.p.weapon].weapon * 2 : 0) + M.armorOf(S), theirs = b.hit * 1.6 + b.def * 2.4;
    const risk = theirs < mine * 0.8 ? ['Easy', '#9be86a'] : theirs < mine * 1.6 ? ['Fair fight', '#ffd23f'] : ['Dangerous', '#ff6a4d'];
    h.innerHTML = `<b>${b.name}</b> <span style="color:${risk[1]}">${risk[0]}</span><div class="life"><i style="width:${Math.max(0, Math.min(100, o.hp / b.hp * 100))}%"></i></div><small>${Math.max(0, Math.ceil(o.hp))} / ${b.hp} health · ${S.p.target === o.id ? 'fighting' : 'click to attack'}</small>`;
  } else h.textContent = label(o);
  h.style.left = Math.min(found.sx + 16, cv.clientWidth - h.offsetWidth - 4) + 'px'; h.style.top = Math.min(found.sy + 16, cv.clientHeight - h.offsetHeight - 4) + 'px';
  return found;
}
cv.onmousemove = ev => {
  mouse = { clientX: ev.clientX, clientY: ev.clientY };
  if (drag) { V.turn((drag.x - ev.clientX) * 0.008, (ev.clientY - drag.y) * 0.005, 0); drag = { x: ev.clientX, y: ev.clientY }; V.hover = null; $('hover').style.display = 'none'; return; }
  const found = hovering();
  if (found) aim(found.tx, found.ty);
};
cv.onmouseleave = () => { mouse = null; V.hover = null; $('hover').style.display = 'none'; };
cv.addEventListener('wheel', ev => { ev.preventDefault(); V.turn(0, 0, Math.sign(ev.deltaY) * 0.1); }, { passive: false });
$('minimap').onmousedown = ev => { startSound(); auto = false; panel = null; stopBuilding(); go(...V.mapTile(ev)); after(); };
$('mapin').onclick = () => V.mapZoom(1); $('mapout').onclick = () => V.mapZoom(-1);
$('minimap').addEventListener('wheel', ev => { ev.preventDefault(); V.mapZoom(ev.deltaY < 0 ? 1 : -1); }, { passive: false });
$('left').onclick = () => V.turn(-Math.PI / 8, 0, 0); $('right').onclick = () => V.turn(Math.PI / 8, 0, 0);
$('in').onclick = () => V.turn(0, 0, -0.15); $('out').onclick = () => V.turn(0, 0, 0.15);
const saddle = () => { startSound(); if (!S.p.steed) return; if (!M.ride(S, S.p.mount ? null : M.ITEMS[S.p.steed].mount)) log(S.p.boat ? 'Not in a boat.' : 'Mounts stay outdoors.', 'warn'); drawn = ''; refresh(); };
$('ride').onclick = saddle;
const eyesLabel = () => $('fpv').classList.toggle('on', V.cam.fpv);
$('fpv').onclick = () => { V.eyes(!V.cam.fpv); held.clear(); eyesLabel(); $('fpv').blur(); if (V.cam.fpv) log('Through your own eyes. W A S D to walk, drag with the right button to look.', 'msg'); };
eyesLabel();
$('lorebtn').onclick = () => { startSound(); panel = panel === 'lore' ? null : 'lore'; drawn = ''; refresh(); };
$('dropmode').onclick = () => { startSound(); dropping = !dropping; drawn = ''; refresh(); };
$('show').onclick = () => { startSound(); showing = !showing; spoken = ''; if (!showing) auto = false; refresh(); };
$('auto').onclick = () => { startSound(); auto = !auto; stopBuilding(); if (auto) { showing = true; spoken = ''; } else { S.p.target = null; S.p.path = []; } refresh(); };
$('hero').onclick = () => { startSound(); auto = false; openScreen('look'); };
$('build').onclick = () => { startSound(); auto = false; if (V.plan) stopBuilding(); else panel = panel === 'build' ? null : 'build'; drawn = ''; refresh(); };
$('online').onclick = () => { startSound(); panel = 'online'; drawn = ''; refresh(); };
$('music').onchange = () => { startSound(); $('music').blur(); };
$('volume').oninput = () => { startSound(); Sound.volume(volume()); };
document.addEventListener('pointerdown', ev => { startSound(); if (ev.target.tagName === 'BUTTON') Sound.sfx('click'); });
for (const [name, on, off] of [['gore', 'Gore: on', 'Gore: off'], ['scares', 'Sudden faces: on', 'Sudden faces: off']]) {
  const show = () => $(name).textContent = Horror.flag[name] ? on : off;
  $(name).onclick = () => { Horror.set(name, !Horror.flag[name]); show(); }; show();
}
$('voice').onclick = () => { voiceOn = !voiceOn; if (!voiceOn && voice) voice.pause(); $('voice').textContent = voiceOn ? 'Voice' : 'Voice'; };
for (const [k, t] of Object.entries(Sound.TUNES)) $('music').add(new Option('' + t.name, k));
$('fresh').onclick = () => { save(); auto = false; chosen = slot; openScreen('saves'); };
$('file').onchange = () => { const f = $('file').files[0]; if (f && f.size < 500000) f.text().then(importSave); $('file').value = ''; };
// in first person, W A S D walk the way you are looking
const held = new Set();
function walkKeys() {
  if (!V.cam.fpv || !held.size || screen) return;
  const fwd = (held.has('w') ? 1 : 0) - (held.has('s') ? 1 : 0), side = (held.has('d') ? 1 : 0) - (held.has('a') ? 1 : 0);
  if (!fwd && !side) return;
  const sin = Math.sin(V.cam.yaw), cos = Math.cos(V.cam.yaw), x = -sin * fwd + cos * side, y = -cos * fwd - sin * side, len = Math.hypot(x, y) || 1;
  auto = false;
  if (M.step(S, Math.abs(x / len) > 0.38 ? Math.sign(x) : 0, Math.abs(y / len) > 0.38 ? Math.sign(y) : 0)) panel = null;
}
document.addEventListener('keyup', e => held.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => held.clear());
document.addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  if (screen) return;
  if (V.cam.fpv && e.key.length === 1 && 'wasd'.includes(e.key.toLowerCase())) { held.add(e.key.toLowerCase()); return e.preventDefault(); }
  if (e.key === 'f') saddle();
  if (e.key === 'v') $('fpv').click();
  if (e.key === 'j') $('lorebtn').click();
  const win = { i: 'bag', e: 'worn', k: 'skills', o: 'menu' }[e.key];
  if (win) popup(win);
  if (e.key === 'm') $('maphide').click();
  if (e.key === 'b') $('build').click();
  if (e.key === 'Escape') { if (dropping) { dropping = false; drawn = ''; refresh(); return; } if (!panel && !V.plan) [...opened].forEach(n => popup(n, false)); panel = null; stopBuilding(); refresh(); }
  if (e.key === 'r' && V.plan) { V.plan.turn = (V.plan.turn + 1) % 4; aim(V.plan.x, V.plan.y); }
  const k = { ArrowLeft: [-0.12, 0, 0], a: [-0.12, 0, 0], ArrowRight: [0.12, 0, 0], d: [0.12, 0, 0], ArrowUp: [0, 0.07, 0], w: [0, 0.07, 0], ArrowDown: [0, -0.07, 0], s: [0, -0.07, 0], '+': [0, 0, -0.1], '=': [0, 0, -0.1], '-': [0, 0, 0.1] }[e.key];
  if (k) { e.preventDefault(); V.turn(...k); }
});

// ---------- an empty screen when your hands are still ----------
let hush;
function stir() { document.body.classList.remove('still'); clearTimeout(hush); hush = setTimeout(() => { if (!panel && !V.plan && !screen) document.body.classList.add('still'); }, 7000); }
for (const kind of ['mousemove', 'mousedown', 'keydown', 'wheel']) document.addEventListener(kind, stir, { passive: true });
stir();

// ---------- loop ----------
let beats = 0, slow = 0, seen = 0;
const LEVELS = [['performance', 'Performance'], ['balanced', 'Balanced'], ['quality', 'Quality']];
let level = localStorage.getItem('gravemere-graphics') || 'balanced';
function setQuality(name, chosen) {
  level = name; V.quality(name); $('quality').value = name;
  if (chosen) localStorage.setItem('gravemere-graphics', name);
}
for (const [value, label] of LEVELS) $('quality').add(new Option(label, value));
$('quality').onchange = () => { setQuality($('quality').value, true); $('quality').blur(); };
function frame(now) {
  requestAnimationFrame(frame);   // asked for first, so that one bad frame cannot freeze the game
  if (now - lastTick >= 200) {
    lastTick = now - lastTick > 600 ? now : lastTick + 200;
    if (auto) { const h = M.hint(S); if (h.type === 'obj' || h.type === 'craft' || beats % 3 === 0) M.doHint(S, h); if (S.quest === M.END) auto = false; }
    walkKeys();
    if (!screen || NET.url) M.tick(S);
    if (!NET.url) S.hits.length = 0;
    if (['anvil', 'pottle', 'chest', 'carpenter'].includes(panel) && !S.obj.some(o => (o.kind === panel || (panel === 'pottle' && o.kind === shop)) && M.near(o, S.p))) panel = null;
    bodySounds(); events(); refresh(); beats++;
    const next = M.hint(S); V.quest = !screen && next.id !== undefined && S.obj[next.id] || null;
    hovering();
    if (beats % 10 === 0) save();
  }
  dreadNow(now);
  if (screen) portrait.frame(now);
  else V.draw(S, now, Math.min(1, (now - lastTick) / 200), showing ? M.hint(S) : null, NET.friends);
  // a machine that cannot keep up is moved to Fast, unless High was chosen by hand
  if (level !== 'performance' && !screen && now - seen < 500) slow = now - seen > 55 ? slow + 1 : Math.max(0, slow - 1);
  if (slow > 120 && !localStorage.getItem('gravemere-graphics')) { slow = 0; setQuality('performance'); log('Switched to Performance graphics to keep things smooth.', 'msg'); }
  seen = now;
}
window.addEventListener('beforeunload', () => save());
// the world behind the start screen is the one you played last
const last = slots()[0];
S = last ? M.restore(read(KEY(last.id))) : M.newGame();
V.init(S).then(() => {
  V.settings.gore(Horror.flag.gore);
  $('loading').remove();
  portrait = V.portrait($('portrait'));
  setQuality(level);
  openScreen('saves');
  lastTick = performance.now(); requestAnimationFrame(frame);
}).catch(e => { $('loading').textContent = 'The 3D world could not start: ' + e.message; console.error(e); });
