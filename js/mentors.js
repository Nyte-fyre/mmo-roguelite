// Mentor selection, teaching offers, and applying choices to a run.
import { MENTORS, TEACHINGS, FUSIONS, FALLBACK_GIFTS } from './data.js';
import { rank } from './save.js';

const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

function available(run, mentorId) {
  const owned = new Set(run.teachings);
  return TEACHINGS.filter(t =>
    t.mentor === mentorId && !owned.has(t.id) &&
    (!t.req || run.slots.includes(t.req)) &&
    !(t.kind === 'ability' && run.slots.includes(t.ability)));
}

function fusionsFor(run, mentorId) {
  const owned = new Set(run.teachings);
  const c = run.mentorCounts;
  return FUSIONS.filter(f => f.pair.includes(mentorId) && !owned.has(f.id) && f.pair.every(m => (c[m] || 0) >= 1));
}

// Pick which mentor visits. Mentors you've learned from are more likely to return
// (lets you "commit" to a hybrid), but never the same one three times in a row.
export function pickMentor(run) {
  const ids = Object.keys(MENTORS).filter(m => available(run, m).length + fusionsFor(run, m).length > 0);
  if (!ids.length) return Object.keys(MENTORS)[Math.floor(Math.random() * 5)];
  const last2 = run.lastMentors || [];
  const weights = ids.map(m => {
    let w = 1 + 1.2 * (run.mentorCounts[m] || 0);
    if (last2.length === 2 && last2[0] === m && last2[1] === m) w = 0.01;
    return w;
  });
  let r = Math.random() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < ids.length; i++) { r -= weights[i]; if (r <= 0) return ids[i]; }
  return ids[ids.length - 1];
}

export function buildOffer(run, mentorId) {
  const n = rank('favor') ? 4 : 3;
  const offer = shuffle(available(run, mentorId)).slice(0, n);
  const fus = fusionsFor(run, mentorId);
  if (fus.length && Math.random() < 0.6) {
    const f = fus[Math.floor(Math.random() * fus.length)];
    if (offer.length >= n) offer[offer.length - 1] = f; else offer.push(f);
  }
  const gifts = shuffle([...FALLBACK_GIFTS]);
  while (offer.length < n && gifts.length) offer.push(gifts.pop());
  return offer;
}

export function quip(mentorId) {
  const q = MENTORS[mentorId].quips;
  return q[Math.floor(Math.random() * q.length)];
}

// Returns true if the teaching needs the player to choose a slot to replace.
export function needsSlot(t) { return t.kind === 'ability'; }

export function applyTeaching(game, t, mentorId, slot) {
  const run = game.run;
  run.lastMentors = [...(run.lastMentors || []), mentorId].slice(-2);
  if (t.kind === 'gift') {
    if (t.id === 'g_power') run.bonusDmg += 0.1;
    if (t.id === 'g_vigor') run.bonusHp += 0.1;
    if (t.id === 'g_heal') game.heal(game.stats.maxHp * 0.4);
    game.recalc();
    return;
  }
  run.teachings.push(t.id);
  if (t.mentor) run.mentorCounts[t.mentor] = (run.mentorCounts[t.mentor] || 0) + 1;
  if (t.kind === 'fusion') for (const m of t.pair) run.mentorCounts[m] = (run.mentorCounts[m] || 0) + 1;
  if (t.id === 'f_darkmend' && !run.teachings.includes('frostbite')) run.teachings.push('frostbite');
  if (t.kind === 'ability' && slot != null) { run.slots[slot] = t.ability; game.cds[slot] = 0; }
  game.recalc();
}

export function teachingById(id) {
  return TEACHINGS.find(t => t.id === id) || FUSIONS.find(f => f.id === id);
}
