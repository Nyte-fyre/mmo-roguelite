// Persistent account data (gear, talents, xp) stored in localStorage.
import { makeItem, TALENTS, talentNode } from './data.js';

const KEY = 'mmo-roguelite-save-v1';

function fresh() {
  return {
    v: 1,
    xp: 0,
    level: 1,
    talents: {},
    gear: { weapon: makeItem('weapon', 8, 0), head: null, chest: makeItem('chest', 8, 0), feet: null, trinket: null },
    bag: [],
    tier: 0,      // current difficulty tier
    maxTier: 0,   // highest unlocked
    stats: { runs: 0, wins: 0, kills: 0, bestRoom: 0 },
  };
}

export let save = load();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return Object.assign(fresh(), JSON.parse(raw));
  } catch (e) { console.warn('save load failed', e); }
  return fresh();
}

export function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { console.warn('save failed', e); }
}

export function resetSave() {
  save = fresh();
  persist();
}

export function exportCode() {
  return btoa(unescape(encodeURIComponent(JSON.stringify(save))));
}

export function importCode(code) {
  const data = JSON.parse(decodeURIComponent(escape(atob(code.trim()))));
  if (!data || typeof data !== 'object' || !('gear' in data)) throw new Error('Not a valid save code');
  save = Object.assign(fresh(), data);
  persist();
}

// ---- XP / levels
export function xpForLevel(lvl) { return Math.round(80 * lvl + 20 * lvl * lvl); }

export function addXp(amount) {
  save.xp += amount;
  let gained = 0;
  while (save.xp >= xpForLevel(save.level)) {
    save.xp -= xpForLevel(save.level);
    save.level++;
    gained++;
  }
  return gained;
}

// ---- Talents
export function pointsSpent(branch) {
  let n = 0;
  for (const node of TALENTS[branch].nodes) n += save.talents[node.id] || 0;
  return n;
}
export function totalSpent() { return Object.values(save.talents).reduce((a, b) => a + b, 0); }
export function pointsAvailable() { return (save.level - 1) - totalSpent(); }
export function canLearn(branch, node) {
  const rank = save.talents[node.id] || 0;
  return rank < node.max && pointsAvailable() > 0 && pointsSpent(branch) >= node.tier * 3;
}
export function rank(id) { return save.talents[id] || 0; }

// ---- Derived stats from gear + talents
export function metaStats() {
  const s = { int: 0, sta: 0, crit: 0, haste: 0, cdr: 0, speed: 0 };
  for (const it of Object.values(save.gear)) {
    if (!it) continue;
    for (const [k, v] of Object.entries(it.stats)) s[k] = (s[k] || 0) + v;
  }
  return {
    spellPower: 20 + s.int,
    maxHp: Math.round((100 + s.sta * 3) * (1 + rank('frostarmor') * 0.08)),
    crit: 0.05 + s.crit / 100 + rank('focus') * 0.04,
    haste: s.haste / 100,
    cdr: s.cdr / 100 + rank('quickmind') * 0.05,
    speed: s.speed / 100,
    dmgMult: 1 + rank('bitingcold') * 0.05,
    raw: s,
  };
}

export function gearIlvl() {
  const items = Object.values(save.gear).filter(Boolean);
  if (!items.length) return 0;
  return Math.round(items.reduce((a, b) => a + b.ilvl, 0) / 5);
}

export { talentNode };
