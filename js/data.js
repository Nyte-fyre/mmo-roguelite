// Static game data: abilities, mentors & teachings, talents, items.

export const ABILITIES = {
  nova:      { name: 'Frost Nova',   icon: '❄️', cd: 8,  aim: false, desc: 'Freeze and damage all nearby enemies.' },
  blizzard:  { name: 'Blizzard',     icon: '🌨️', cd: 12, aim: true, range: 330, desc: 'Call a storm that slows and shreds enemies. Tap: auto-target the biggest pack. Hold & drag: aim.' },
  comet:     { name: 'Comet Shard',  icon: '☄️', cd: 7,  aim: true, range: 420, desc: 'Drop a massive frozen comet. Tap: auto-target the toughest enemy. Hold & drag: aim.' },
  vanish:    { name: 'Vanish',       icon: '👤', cd: 15, aim: false, desc: 'Turn invisible for 3s. Enemies lose you. Your next hit is a guaranteed crit.' },
  icetomb:   { name: 'Ice Tomb',     icon: '🧊', cd: 20, aim: false, desc: 'Encase yourself: immune for 2.5s, then shatter, freezing nearby enemies and healing 10%.' },
  barrier:   { name: 'Frost Barrier',icon: '🛡️', cd: 14, aim: false, desc: 'Gain a shield absorbing 35% of your max health for 8s.' },
  frosttrap: { name: 'Frost Trap',   icon: '🪤', cd: 9,  aim: true, range: 260, desc: 'Place a trap that freezes enemies in a wide radius. Up to 2 at once.' },
};

export const MENTORS = {
  rogue: {
    name: 'Rogue', title: 'Vess, the Quiet Knife', icon: '🗡️', color: '#ffd24d',
    quips: [
      "Robes? Bold choice. Let's at least teach you to vanish in them.",
      "You cast loud. I can fix that.",
      "Psst. Over here. No, the *other* shadow.",
    ],
  },
  warlock: {
    name: 'Warlock', title: 'Morrow of the Black Pact', icon: '💀', color: '#b46bff',
    quips: [
      "Frost is just death that hasn't finished yet.",
      "Every great caster needs a little help. Something with teeth, perhaps.",
      "Sign here. And here. Don't read that part.",
    ],
  },
  warrior: {
    name: 'Warrior', title: 'Brannoc Ironvow', icon: '⚔️', color: '#ff7a4d',
    quips: [
      "You're made of paper, kid. Let's add some iron.",
      "Stop running. Stand in it. Then hit back harder.",
      "Back in my day mages wore *armor*. Well. No they didn't.",
    ],
  },
  priest: {
    name: 'Priest', title: 'Sister Aldyth', icon: '✨', color: '#fff3c4',
    quips: [
      "Hold still, you're bleeding on the floor I just blessed.",
      "Light and frost aren't so different. Both make things very still.",
      "I'll keep you alive. Try to make it easy for me.",
    ],
  },
  hunter: {
    name: 'Hunter', title: 'Kael Longstride', icon: '🏹', color: '#7dff8a',
    quips: [
      "The best fight is one they never reach you in.",
      "Lay the trap, step back, watch. Patience, frostling.",
      "Range is life. Remember that.",
    ],
  },
};

// kind: 'ability' (goes in a slot), 'mod' (changes an existing ability), 'passive'
// req: ability id that must be equipped for a mod to be offered
export const TEACHINGS = [
  // ---- Rogue
  { id: 'vanish',       mentor: 'rogue', kind: 'ability', ability: 'vanish', name: 'Vanish', desc: ABILITIES.vanish.desc },
  { id: 'frostdaggers', mentor: 'rogue', kind: 'mod', name: 'Frost Daggers', desc: 'Your auto-attack throws a fan of 3 frost daggers (60% damage each).' },
  { id: 'ambush',       mentor: 'rogue', kind: 'passive', name: 'Ambush', desc: 'Your first hit on each enemy deals double damage.' },
  { id: 'cheapshot',    mentor: 'rogue', kind: 'mod', name: 'Cheap Shot', desc: 'Dashing through enemies stuns them for 1.5s.' },
  { id: 'lethaledge',   mentor: 'rogue', kind: 'passive', name: 'Lethal Edge', desc: '+15% crit chance. Crits deal +50% more damage.' },
  // ---- Warlock
  { id: 'elemental',    mentor: 'warlock', kind: 'passive', name: 'Water Elemental', desc: 'Summon a Water Elemental that follows you and hurls waterbolts.' },
  { id: 'frostbite',    mentor: 'warlock', kind: 'passive', name: 'Frostbite', desc: 'Your hits apply stacking frostbite: damage over time, up to 5 stacks.' },
  { id: 'siphon',       mentor: 'warlock', kind: 'passive', name: 'Soul Siphon', desc: 'Killing an enemy restores 3% of your max health.' },
  { id: 'pact',         mentor: 'warlock', kind: 'passive', name: 'Pact of Ice', desc: '+30% damage, but -15% max health.' },
  { id: 'doomcomet',    mentor: 'warlock', kind: 'mod', req: 'comet', name: 'Doom Comet', desc: 'Comet Shard leaves a pool of frozen shadow that damages enemies for 4s.' },
  // ---- Warrior
  { id: 'eyestorm',     mentor: 'warrior', kind: 'mod', req: 'blizzard', name: 'Eye of the Storm', desc: 'Blizzard now follows you and lasts 50% longer.' },
  { id: 'icetomb',      mentor: 'warrior', kind: 'ability', ability: 'icetomb', name: 'Ice Tomb', desc: ABILITIES.icetomb.desc },
  { id: 'glacialcharge',mentor: 'warrior', kind: 'mod', name: 'Glacial Charge', desc: 'Your dash smashes through enemies, damaging and knocking them back.' },
  { id: 'bloodfrost',   mentor: 'warrior', kind: 'passive', name: 'Bloodfrost', desc: 'Taking damage empowers your next ability to deal +60% damage.' },
  { id: 'ironhide',     mentor: 'warrior', kind: 'passive', name: 'Iron Hide', desc: '+25% max health and take 10% less damage.' },
  // ---- Priest
  { id: 'barrier',      mentor: 'priest', kind: 'ability', ability: 'barrier', name: 'Frost Barrier', desc: ABILITIES.barrier.desc },
  { id: 'renewal',      mentor: 'priest', kind: 'passive', name: 'Renewal', desc: 'Each dash heals you for 5% max health over 3s.' },
  { id: 'holynova',     mentor: 'priest', kind: 'mod', req: 'nova', name: 'Holy Nova', desc: 'Frost Nova also heals you for 8% of your max health.' },
  { id: 'guardian',     mentor: 'priest', kind: 'passive', name: 'Guardian Spirit', desc: 'Once per run, a killing blow instead leaves you at 30% health.' },
  { id: 'smiteshards',  mentor: 'priest', kind: 'mod', name: 'Smite Shards', desc: 'Your auto-attack bolts bounce to a second enemy.' },
  // ---- Hunter
  { id: 'frosttrap',    mentor: 'hunter', kind: 'ability', ability: 'frosttrap', name: 'Frost Trap', desc: ABILITIES.frosttrap.desc },
  { id: 'hawkeye',      mentor: 'hunter', kind: 'passive', name: 'Hawk Eye', desc: 'Deal up to 40% more damage to enemies the farther away they are.' },
  { id: 'multishot',    mentor: 'hunter', kind: 'mod', req: 'comet', name: 'Multi-Shot', desc: 'Comet Shard splits, dropping 2 extra comets on nearby enemies.' },
  { id: 'disengage',    mentor: 'hunter', kind: 'mod', name: 'Disengage', desc: 'Dash cooldown reduced by 40%.' },
  { id: 'quickdraw',    mentor: 'hunter', kind: 'passive', name: 'Quick Draw', desc: '+25% auto-attack speed, and you lose less speed while moving.' },
];

// Fusions appear once you hold at least one teaching from both mentors.
export const FUSIONS = [
  { id: 'f_shadowele', pair: ['rogue', 'warlock'], kind: 'fusion', name: 'Shadow Elemental', desc: 'Your Water Elemental slips into shadow: its bolts always crit. (Summons one if you have none.)' },
  { id: 'f_bulwark',   pair: ['warrior', 'priest'], kind: 'fusion', name: "Winter's Bulwark", desc: 'Every 10s gain a shield of 12% max health. When it breaks, unleash a free Frost Nova.' },
  { id: 'f_sniper',    pair: ['rogue', 'hunter'],   kind: 'fusion', name: "Sniper's Veil", desc: 'Crits against far-away enemies deal triple damage instead of double.' },
  { id: 'f_darkmend',  pair: ['warlock', 'priest'], kind: 'fusion', name: 'Dark Mending', desc: 'Frostbite and damage-over-time effects heal you for 15% of the damage dealt. (Grants Frostbite.)' },
  { id: 'f_avalanche', pair: ['warrior', 'hunter'], kind: 'fusion', name: 'Avalanche', desc: 'Every dash leaves a free Frost Trap behind you.' },
];

export const FALLBACK_GIFTS = [
  { id: 'g_power', kind: 'gift', name: "Mentor's Insight", desc: '+10% damage for the rest of this run.' },
  { id: 'g_heal',  kind: 'gift', name: 'Field Dressing', desc: 'Heal 40% of your max health.' },
  { id: 'g_vigor', kind: 'gift', name: 'Hardened Resolve', desc: '+10% max health for the rest of this run.' },
];

// ---------------- Talents ----------------
// tier: requires (tier * 3) points spent in the same branch.
export const TALENTS = {
  frost: {
    name: 'Frost', nodes: [
      { id: 'bitingcold', tier: 0, max: 3, icon: '🥶', name: 'Biting Cold', desc: r => `+${r * 5}% damage.`, per: '+5% damage per rank.' },
      { id: 'deepfreeze', tier: 1, max: 2, icon: '🧊', name: 'Deep Freeze', desc: r => `Frost Nova freezes ${r * 0.5}s longer.`, per: '+0.5s Nova freeze per rank.' },
      { id: 'winterreach',tier: 1, max: 2, icon: '🌨️', name: "Winter's Reach", desc: r => `Blizzard radius +${r * 15}%.`, per: '+15% Blizzard radius per rank.' },
      { id: 'shatter',    tier: 2, max: 1, icon: '💎', name: 'Shatter', desc: () => 'Hits on frozen or stunned enemies deal +50% damage.', per: 'Hits on frozen enemies deal +50% damage.' },
    ],
  },
  arcane: {
    name: 'Arcane', nodes: [
      { id: 'focus',      tier: 0, max: 3, icon: '🔮', name: 'Arcane Focus', desc: r => `+${r * 4}% crit chance.`, per: '+4% crit chance per rank.' },
      { id: 'quickmind',  tier: 1, max: 3, icon: '⏳', name: 'Quickened Mind', desc: r => `Ability cooldowns ${r * 5}% faster.`, per: '5% faster cooldowns per rank.' },
      { id: 'favor',      tier: 1, max: 1, icon: '🎓', name: "Mentor's Favor", desc: () => 'Mentors offer 4 teachings instead of 3.', per: 'Mentors offer 4 teachings instead of 3.' },
      { id: 'echo',       tier: 2, max: 1, icon: '☄️', name: 'Arcane Echo', desc: () => 'Comet Shard has a 25% chance to fall twice.', per: 'Comet Shard has a 25% chance to fall twice.' },
    ],
  },
  survival: {
    name: 'Survival', nodes: [
      { id: 'frostarmor', tier: 0, max: 3, icon: '❤️', name: 'Frost Armor', desc: r => `+${r * 8}% max health.`, per: '+8% max health per rank.' },
      { id: 'blink',      tier: 1, max: 2, icon: '💨', name: 'Blink Mastery', desc: r => `Dash cooldown -${r * 15}%.`, per: '-15% dash cooldown per rank.' },
      { id: 'secondwind', tier: 1, max: 2, icon: '🌬️', name: 'Second Wind', desc: r => `Heal ${r * 10}% after clearing each room.`, per: 'Heal 10% after each room per rank.' },
      { id: 'treasure',   tier: 2, max: 1, icon: '💰', name: 'Treasure Sense', desc: () => 'More loot drops, with better rarity.', per: 'More loot drops, with better rarity.' },
    ],
  },
};

export function talentNode(id) {
  for (const b of Object.values(TALENTS)) for (const n of b.nodes) if (n.id === id) return n;
  return null;
}

// ---------------- Items ----------------
export const RARITIES = [
  { id: 'common',    name: 'Common',    color: '#c9cdd6', mult: 1.0,  affixes: 0 },
  { id: 'uncommon',  name: 'Uncommon',  color: '#3ddc63', mult: 1.15, affixes: 1 },
  { id: 'rare',      name: 'Rare',      color: '#3b8bff', mult: 1.3,  affixes: 2 },
  { id: 'epic',      name: 'Epic',      color: '#b84dff', mult: 1.5,  affixes: 3 },
  { id: 'legendary', name: 'Legendary', color: '#ff9a1f', mult: 1.8,  affixes: 4 },
];

export const SLOTS = {
  weapon:  { name: 'Weapon',  icon: '🪄', int: 1.0, sta: 0.4, bases: ['Staff', 'Wand', 'Spire', 'Rod'] },
  head:    { name: 'Head',    icon: '🎩', int: 0.5, sta: 0.6, bases: ['Hood', 'Cowl', 'Circlet', 'Crown'] },
  chest:   { name: 'Chest',   icon: '🥻', int: 0.6, sta: 0.9, bases: ['Robe', 'Vestments', 'Mantle', 'Raiment'] },
  feet:    { name: 'Feet',    icon: '👢', int: 0.4, sta: 0.5, bases: ['Boots', 'Treads', 'Slippers', 'Sandals'] },
  trinket: { name: 'Trinket', icon: '💠', int: 0.3, sta: 0.3, bases: ['Charm', 'Idol', 'Sigil', 'Orb'] },
};

const PREFIX = ['Frostwoven', 'Rimebound', 'Glacial', 'Starlit', 'Hoarfrost', 'Wintry', 'Shimmering', 'Arcanist\'s', 'Stormcaller\'s', 'Everfrost'];
const SUFFIX = ['of the Owl', 'of Winter', 'of the Deep Cold', 'of Haste', 'of Precision', 'of the Tundra', 'of Echoes', 'of the North Wind'];

export const AFFIXES = {
  crit:  { name: 'Crit',     fmt: v => `+${v}% Crit`,     roll: m => Math.round((2 + Math.random() * 3) * m) },
  haste: { name: 'Haste',    fmt: v => `+${v}% Haste`,    roll: m => Math.round((2 + Math.random() * 3) * m) },
  cdr:   { name: 'Cooldown', fmt: v => `+${v}% Cooldown Rate`, roll: m => Math.round((2 + Math.random() * 2) * m) },
  speed: { name: 'Speed',    fmt: v => `+${v}% Move Speed`, roll: m => Math.round((2 + Math.random() * 2) * m) },
};

let idc = 0;
export function makeItem(slot, ilvl, rarityIdx) {
  const s = SLOTS[slot];
  const r = RARITIES[rarityIdx];
  const stats = {
    int: Math.max(1, Math.round(ilvl * s.int * r.mult * 0.5)),
    sta: Math.max(1, Math.round(ilvl * s.sta * r.mult * 0.5)),
  };
  const pool = Object.keys(AFFIXES).filter(a => !(a === 'speed' && slot !== 'feet' && Math.random() < 0.6));
  for (let i = 0; i < r.affixes && pool.length; i++) {
    const k = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
    stats[k] = AFFIXES[k].roll(r.mult);
  }
  const base = s.bases[Math.floor(Math.random() * s.bases.length)];
  let name = base;
  if (rarityIdx >= 1) name = PREFIX[Math.floor(Math.random() * PREFIX.length)] + ' ' + base;
  if (rarityIdx >= 3) name += ' ' + SUFFIX[Math.floor(Math.random() * SUFFIX.length)];
  return { id: Date.now().toString(36) + (idc++).toString(36) + Math.floor(Math.random() * 1e4).toString(36), slot, ilvl, rarity: rarityIdx, name, stats };
}

export function rollRarity(bonus = 0) {
  // bonus shifts odds upward (0..1+)
  const r = Math.random();
  const leg = 0.01 + bonus * 0.02, epi = 0.06 + bonus * 0.06, rar = 0.2 + bonus * 0.1, unc = 0.45;
  if (r < leg) return 4;
  if (r < leg + epi) return 3;
  if (r < leg + epi + rar) return 2;
  if (r < leg + epi + rar + unc) return 1;
  return 0;
}

export function randomSlot() {
  const k = Object.keys(SLOTS);
  return k[Math.floor(Math.random() * k.length)];
}

export function itemScore(it) {
  if (!it) return 0;
  const s = it.stats;
  return (s.int || 0) * 1.0 + (s.sta || 0) * 0.6 + ((s.crit || 0) + (s.haste || 0) + (s.cdr || 0)) * 1.2 + (s.speed || 0) * 0.6;
}
