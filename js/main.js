// Boot, game loop, input, HUD and menu screens.
import { Game, BOSS_ROOM } from './game.js';
import { ABILITIES, MENTORS, TALENTS, RARITIES, SLOTS, AFFIXES, itemScore } from './data.js';
import {
  save, persist, resetSave, exportCode, importCode, addXp, xpForLevel, metaStats, gearIlvl,
  pointsAvailable, pointsSpent, canLearn, rank,
} from './save.js';
import { pickMentor, buildOffer, quip, applyTeaching, needsSlot, teachingById } from './mentors.js';

const $ = s => document.querySelector(s);
const canvas = $('#game');
const screen = $('#screen');
const hud = $('#hud');

// ---------------------------------------------------------------- fade overlay
const fadeEl = document.createElement('div');
Object.assign(fadeEl.style, { position: 'fixed', inset: '0', background: '#000', opacity: '0', pointerEvents: 'none', transition: 'opacity .25s' });
document.body.appendChild(fadeEl);
function fade(cb) {
  fadeEl.style.opacity = '1';
  setTimeout(() => { cb(); fadeEl.style.opacity = '0'; }, 260);
}

// ---------------------------------------------------------------- toast
let toastTimer = 0;
function toast(title, sub) {
  const el = $('#toast');
  el.innerHTML = `${title}${sub ? `<small>${sub}</small>` : ''}`;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 1600);
}

// ---------------------------------------------------------------- game
const game = new Game(canvas, {
  toast,
  fade,
  roomCleared: () => showMentor(),
  death: () => showDeath(),
  victory: () => showVictory(),
  hit: () => { if (navigator.vibrate) navigator.vibrate(30); },
});
window.addEventListener('resize', () => game.resize());
window.addEventListener('orientationchange', () => setTimeout(() => game.resize(), 200));

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  game.update(dt);
  game.render();
  if (game.run && !hud.classList.contains('hidden')) updateHud();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Pause when the app goes to the background.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.run && !game.paused && inRun()) showPause();
});
function inRun() { return game.run && ['fight', 'cleared', 'door'].includes(game.state); }

// ---------------------------------------------------------------- input: joystick
let joyId = null;
canvas.addEventListener('pointerdown', e => {
  if (joyId !== null || !game.run) return;
  joyId = e.pointerId;
  canvas.setPointerCapture(e.pointerId);
  game.joy = { ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY };
});
canvas.addEventListener('pointermove', e => {
  if (e.pointerId !== joyId || !game.joy) return;
  const j = game.joy, R = 56;
  let dx = e.clientX - j.ox, dy = e.clientY - j.oy;
  const d = Math.hypot(dx, dy);
  if (d > R) {
    // let the joystick base follow the thumb for comfort
    j.ox += dx - (dx / d) * R; j.oy += dy - (dy / d) * R;
    dx = e.clientX - j.ox; dy = e.clientY - j.oy;
  }
  j.x = e.clientX; j.y = e.clientY;
  game.move.x = dx / R; game.move.y = dy / R;
});
const endJoy = e => {
  if (e.pointerId !== joyId) return;
  joyId = null; game.joy = null; game.move.x = 0; game.move.y = 0;
};
canvas.addEventListener('pointerup', endJoy);
canvas.addEventListener('pointercancel', endJoy);

// ---------------------------------------------------------------- input: ability buttons
const AIM_DEAD = 16, AIM_FULL = 70;
document.querySelectorAll('.ab').forEach(btn => {
  const slot = btn.dataset.slot === 'dash' ? 'dash' : +btn.dataset.slot;
  let st = null;
  btn.addEventListener('pointerdown', e => {
    e.preventDefault();
    if (!game.run) return;
    if (slot === 'dash') { game.dash(); return; }
    btn.setPointerCapture(e.pointerId);
    const r = btn.getBoundingClientRect();
    st = { id: e.pointerId, cx: r.left + r.width / 2, cy: r.top + r.height / 2, aiming: false };
  });
  btn.addEventListener('pointermove', e => {
    if (!st || e.pointerId !== st.id) return;
    const ab = ABILITIES[game.run.slots[slot]];
    if (!ab.aim || game.cds[slot] > 0) return;
    const dx = e.clientX - st.cx, dy = e.clientY - st.cy, d = Math.hypot(dx, dy);
    if (d > AIM_DEAD) {
      st.aiming = true;
      btn.classList.add('aiming');
      const k = Math.min(1, (d - AIM_DEAD) / AIM_FULL);
      const p = game.player;
      game.aim = { slot, x: p.x + (dx / d) * ab.range * k, y: p.y + (dy / d) * ab.range * k };
    } else if (st.aiming) {
      game.aim = null; // dragged back to center: cancel
    }
  });
  const up = e => {
    if (!st || e.pointerId !== st.id) return;
    btn.classList.remove('aiming');
    if (st.aiming) { if (game.aim) game.cast(slot, { x: game.aim.x, y: game.aim.y }); }
    else game.cast(slot, null);
    game.aim = null;
    st = null;
  };
  btn.addEventListener('pointerup', up);
  btn.addEventListener('pointercancel', e => { btn.classList.remove('aiming'); game.aim = null; st = null; });
});

// ---------------------------------------------------------------- input: keyboard (desktop testing)
const keys = new Set();
window.addEventListener('keydown', e => {
  if (e.repeat) return;
  keys.add(e.key.toLowerCase());
  if (!game.run) return;
  if (e.key === ' ') game.dash();
  if (e.key === '1') game.cast(0); if (e.key === '2') game.cast(1); if (e.key === '3') game.cast(2);
  if (e.key === 'Escape' && inRun() && !game.paused) showPause();
  keyMove();
});
window.addEventListener('keyup', e => { keys.delete(e.key.toLowerCase()); keyMove(); });
function keyMove() {
  if (joyId !== null) return;
  const x = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
  const y = (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0);
  const l = Math.hypot(x, y) || 1;
  game.move.x = x / l; game.move.y = y / l;
}

// ---------------------------------------------------------------- HUD
const abBtns = [...document.querySelectorAll('.ab')];
function refreshAbilityIcons() {
  game.run.slots.forEach((id, i) => { abBtns[i].querySelector('.icon').textContent = ABILITIES[id].icon; });
}
function updateHud() {
  const p = game.player, st = game.stats;
  $('#hp-fill').style.width = (100 * p.hp / st.maxHp) + '%';
  const sh = (p.shield + p.bshield) / st.maxHp;
  $('#shield-fill').style.width = Math.min(100, sh * 100) + '%';
  $('#hp-text').textContent = `${Math.ceil(p.hp)} / ${st.maxHp}`;
  const room = game.run.room;
  $('#room-label').textContent = room === BOSS_ROOM ? `Boss · Tier ${game.run.startTier + 1}` : `Room ${room} / ${BOSS_ROOM - 1} · Tier ${game.run.startTier + 1}`;
  for (const b of abBtns) {
    const slot = b.dataset.slot === 'dash' ? 'dash' : +b.dataset.slot;
    const cd = game.cds[slot];
    let max;
    if (slot === 'dash') max = 3.2 * (1 - rank('blink') * 0.15) * (game.has('disengage') ? 0.6 : 1);
    else max = ABILITIES[game.run.slots[slot]].cd;
    b.querySelector('.cd').style.setProperty('--p', (cd > 0 ? 100 * cd / max : 0) + '%');
    b.querySelector('.cdt').textContent = cd > 0.05 ? (cd < 1 ? cd.toFixed(1) : Math.ceil(cd)) : '';
  }
  const boss = game.boss;
  $('#boss-bar').classList.toggle('hidden', !boss);
  if (boss) { $('#boss-name').textContent = 'Cinderheart, the Molten Warden'; $('#boss-fill').style.width = (100 * Math.max(0, boss.hp) / boss.maxHp) + '%'; }
}

// ---------------------------------------------------------------- screens
function show(html, overlay = false) {
  screen.innerHTML = `<div class="wrap">${html}</div>`;
  screen.classList.toggle('overlay', overlay);
  screen.scrollTop = 0;
}
function closeScreen() { screen.innerHTML = ''; }
function on(sel, fn) { screen.querySelectorAll(sel).forEach(el => el.addEventListener('click', fn)); }

function rarityColor(it) { return RARITIES[it.rarity].color; }
function statLines(it, cmp) {
  const out = [];
  const keys = ['int', 'sta', ...Object.keys(AFFIXES)];
  for (const k of keys) {
    const v = it.stats[k] || 0, c = cmp ? (cmp.stats[k] || 0) : v;
    if (!v && !c) continue;
    const label = k === 'int' ? `+${v} Intellect` : k === 'sta' ? `+${v} Stamina` : v ? AFFIXES[k].fmt(v) : AFFIXES[k].fmt(0);
    let diff = '';
    if (cmp && v !== c) diff = ` <span class="${v > c ? 'up' : 'down'}">(${v > c ? '+' : ''}${v - c})</span>`;
    out.push(`<div class="statline">${label}${diff}</div>`);
  }
  return out.join('');
}
function itemRow(it, attrs = '') {
  if (!it) return '';
  return `<button class="item" ${attrs}>
    <div class="ic" style="border-color:${rarityColor(it)}">${SLOTS[it.slot].icon}</div>
    <div><div class="nm" style="color:${rarityColor(it)}">${it.name}</div>
    <div class="meta">${RARITIES[it.rarity].name} ${SLOTS[it.slot].name} · ilvl ${it.ilvl}</div></div></button>`;
}

// ---- Hub
function showHub() {
  hud.classList.add('hidden');
  game.run = null; game.paused = true;
  const need = xpForLevel(save.level);
  const pts = pointsAvailable();
  const m = metaStats();
  show(`
    <h1>Untitled Roguelite</h1>
    <p class="sub">A frost mage who learns from every class.</p>
    <div class="card">
      <div class="row"><div><b>Level ${save.level}</b> <span class="pill">ilvl ${gearIlvl()}</span>${pts ? `<span class="pill" style="color:var(--gold);border-color:var(--gold)">${pts} talent point${pts > 1 ? 's' : ''}!</span>` : ''}</div></div>
      <div class="xpbar"><div style="width:${100 * save.xp / need}%"></div></div>
      <div class="meta" style="font-size:12px;color:var(--dim);margin-top:4px">${save.xp} / ${need} XP</div>
      <div class="stats" style="margin-top:10px">
        <div>Spell Power <b>${m.spellPower}</b></div><div>Health <b>${m.maxHp}</b></div>
        <div>Crit <b>${(m.crit * 100).toFixed(0)}%</b></div><div>Haste <b>${(m.haste * 100).toFixed(0)}%</b></div>
      </div>
    </div>
    <div class="card">
      <div class="row"><div>Difficulty: <b>Tier ${save.tier + 1}</b> <span class="pill">max ${save.maxTier + 1}</span></div>
      <div style="flex:none"><button class="btn small" id="tier-dn" ${save.tier <= 0 ? 'disabled' : ''}>−</button><button class="btn small" id="tier-up" ${save.tier >= save.maxTier ? 'disabled' : ''}>+</button></div></div>
      <div style="font-size:12px;color:var(--dim)">Beat the boss to unlock the next tier. Higher tiers: tougher enemies, better loot.</div>
    </div>
    <button class="btn primary" id="play">⚔️ Start Run</button>
    <div class="row">
      <button class="btn" id="gear">🎒 Gear${save.bag.length ? ` (${save.bag.length})` : ''}</button>
      <button class="btn" id="talents">🌳 Talents${pts ? ' •' : ''}</button>
    </div>
    <div class="row">
      <button class="btn" id="howto">❔ How to Play</button>
      <button class="btn" id="settings">⚙️ Settings</button>
    </div>
    <p class="center" style="color:var(--dim);font-size:12px;margin-top:18px">Runs ${save.stats.runs} · Wins ${save.stats.wins} · Kills ${save.stats.kills}</p>
  `);
  on('#play', startRun);
  on('#gear', () => showGear());
  on('#talents', () => showTalents());
  on('#howto', showHowTo);
  on('#settings', showSettings);
  on('#tier-dn', () => { save.tier = Math.max(0, save.tier - 1); persist(); showHub(); });
  on('#tier-up', () => { save.tier = Math.min(save.maxTier, save.tier + 1); persist(); showHub(); });
}

function startRun() {
  closeScreen();
  fade(() => {
    game.resize();
    game.startRun();
    refreshAbilityIcons();
    hud.classList.remove('hidden');
    save.stats.runs++;
    persist();
  });
}

// ---- How to play
function showHowTo() {
  show(`
    <h1>How to Play</h1>
    <div class="card list-tight">
      <p>🕹️ <b>Move:</b> touch and drag anywhere on the left/middle of the screen.</p>
      <p>❄️ <b>Auto-attack:</b> you fire frostbolts automatically. Standing still fires faster.</p>
      <p>💨 <b>Dash:</b> big button. You're invulnerable mid-dash. Use it to escape red zones.</p>
      <p>🔘 <b>Abilities:</b> tap to auto-cast. For aimed spells, <b>hold and drag</b> the button to place them exactly. Drag back to the center to cancel.</p>
      <p>🔥 <b>Red zones</b> are incoming attacks. Get out before they fill up! Freezing an enemy interrupts its attack.</p>
      <p>🎓 <b>Mentors:</b> after each room, a mentor from another class teaches you one trick for this run. Learn from two mentors to unlock rare <span style="color:var(--gold)">fusions</span>.</p>
      <p>🎒 <b>Loot:</b> gear you find is yours if you win. If you die, you keep one item of your choice.</p>
      <p>🌳 <b>Talents:</b> earn XP every run, level up, and spend points on permanent upgrades.</p>
      <p>⌨️ Desktop: WASD to move, Space to dash, 1/2/3 for abilities.</p>
    </div>
    <button class="btn" id="back">Back</button>`);
  on('#back', showHub);
}

// ---- Settings
function showSettings() {
  show(`
    <h1>Settings</h1>
    <h2>Back up your save</h2>
    <p class="sub">iOS can occasionally clear web-app data. Copy this code somewhere safe (Notes, a message to yourself).</p>
    <textarea readonly id="exp">${exportCode()}</textarea>
    <button class="btn small" id="copy">Copy code</button>
    <h2>Restore a save</h2>
    <textarea id="imp" placeholder="Paste a save code here"></textarea>
    <button class="btn small" id="doimp">Import</button>
    <h2>Danger zone</h2>
    <button class="btn danger" id="reset">Reset all progress</button>
    <button class="btn" id="back">Back</button>`);
  on('#copy', async () => {
    const t = $('#exp');
    try { await navigator.clipboard.writeText(t.value); toastMenu('Copied!'); }
    catch { t.select(); document.execCommand('copy'); toastMenu('Copied!'); }
  });
  on('#doimp', () => {
    try { importCode($('#imp').value); toastMenu('Save restored'); showHub(); }
    catch (e) { alert('That code did not work: ' + e.message); }
  });
  on('#reset', () => { if (confirm('Erase all progress? This cannot be undone.')) { resetSave(); showHub(); } });
  on('#back', showHub);
}
function toastMenu(msg) {
  const el = document.createElement('div');
  el.textContent = msg;
  Object.assign(el.style, { position: 'fixed', left: '50%', bottom: '40px', transform: 'translateX(-50%)', background: '#000c', padding: '10px 18px', borderRadius: '20px', zIndex: 10 });
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 1400);
}

// ---- Gear
function showGear(selId) {
  const m = metaStats();
  const sel = selId ? save.bag.find(i => i.id === selId) || Object.values(save.gear).find(i => i && i.id === selId) : null;
  const equippedSel = sel && save.gear[sel.slot] && save.gear[sel.slot].id === sel.id;
  let detail = '';
  if (sel) {
    const cur = save.gear[sel.slot];
    const cmp = equippedSel ? null : cur;
    detail = `<div class="card" style="border-color:${rarityColor(sel)}">
      <div class="nm" style="color:${rarityColor(sel)};font-weight:800">${sel.name}</div>
      <div style="font-size:12px;color:var(--dim);margin-bottom:6px">${RARITIES[sel.rarity].name} ${SLOTS[sel.slot].name} · ilvl ${sel.ilvl}${equippedSel ? ' · <b>Equipped</b>' : ''}</div>
      ${statLines(sel, cmp)}
      ${cmp ? `<div style="font-size:12px;color:var(--dim);margin-top:6px">Compared to: ${cur.name}</div>` : (!equippedSel ? `<div style="font-size:12px;color:var(--dim);margin-top:6px">Slot is empty</div>` : '')}
      ${equippedSel ? `<button class="btn small" id="unequip">Unequip</button>` : `<button class="btn small" id="equip">Equip</button><button class="btn small danger" id="discard">Discard</button>`}
    </div>`;
  }
  const slots = Object.keys(SLOTS).map(s => {
    const it = save.gear[s];
    if (!it) return `<div class="item empty"><div class="ic" style="border-color:#444">${SLOTS[s].icon}</div><div><div class="nm">${SLOTS[s].name}</div><div class="meta">Empty</div></div></div>`;
    return itemRow(it, `data-id="${it.id}"${it.id === selId ? ' style="outline:2px solid var(--gold)"' : ''}`);
  }).join('');
  const bag = [...save.bag].sort((a, b) => b.rarity - a.rarity || b.ilvl - a.ilvl)
    .map(it => {
      const better = itemScore(it) > itemScore(save.gear[it.slot]);
      return itemRow(it, `data-id="${it.id}"${it.id === selId ? ' style="outline:2px solid var(--gold)"' : ''}`).replace('</div></div></button>', `${better ? ' <span class="up">▲ upgrade</span>' : ''}</div></div></button>`);
    }).join('');
  show(`
    <div class="row"><h1 style="flex:1">Gear</h1><button class="btn small" id="back" style="flex:none">Done</button></div>
    <div class="card stats">
      <div>Spell Power <b>${m.spellPower}</b></div><div>Health <b>${m.maxHp}</b></div>
      <div>Crit <b>${(m.crit * 100).toFixed(0)}%</b></div><div>Haste <b>${(m.haste * 100).toFixed(0)}%</b></div>
      <div>Cooldowns <b>+${(m.cdr * 100).toFixed(0)}%</b></div><div>Speed <b>+${(m.speed * 100).toFixed(0)}%</b></div>
    </div>
    ${detail}
    <h2>Equipped</h2>${slots}
    <h2>Bag (${save.bag.length})</h2>
    ${bag || '<p class="sub">Empty. Go find some loot!</p>'}
    ${save.bag.length ? '<button class="btn small" id="autoequip">Equip best</button><button class="btn small danger" id="junk">Discard non-upgrades</button>' : ''}
  `);
  on('#back', showHub);
  on('.item[data-id]', e => showGear(e.currentTarget.dataset.id));
  on('#equip', () => {
    const cur = save.gear[sel.slot];
    save.bag = save.bag.filter(i => i.id !== sel.id);
    if (cur) save.bag.push(cur);
    save.gear[sel.slot] = sel;
    persist(); showGear(sel.id);
  });
  on('#unequip', () => { save.gear[sel.slot] = null; save.bag.push(sel); persist(); showGear(sel.id); });
  on('#discard', () => { save.bag = save.bag.filter(i => i.id !== sel.id); persist(); showGear(); });
  on('#autoequip', () => {
    for (const it of [...save.bag].sort((a, b) => itemScore(b) - itemScore(a))) {
      const cur = save.gear[it.slot];
      if (itemScore(it) > itemScore(cur)) {
        save.bag = save.bag.filter(i => i.id !== it.id);
        if (cur) save.bag.push(cur);
        save.gear[it.slot] = it;
      }
    }
    persist(); showGear();
  });
  on('#junk', () => {
    if (!confirm('Discard every bag item that is not an upgrade?')) return;
    save.bag = save.bag.filter(it => itemScore(it) > itemScore(save.gear[it.slot]));
    persist(); showGear();
  });
}

// ---- Talents
function showTalents(selId) {
  const pts = pointsAvailable();
  let detail = '<p class="sub">Tap a talent to see what it does.</p>';
  const cols = Object.entries(TALENTS).map(([bid, b]) => {
    const spent = pointsSpent(bid);
    const nodes = b.nodes.map(n => {
      const r = rank(n.id);
      const locked = spent < n.tier * 3;
      if (n.id === selId) {
        detail = `<div class="card"><b>${n.icon} ${n.name}</b> <span class="pill">${r}/${n.max}</span>
          <div style="font-size:14px;margin:6px 0">${r ? n.desc(r) : n.per}</div>
          ${r && r < n.max ? `<div style="font-size:12px;color:var(--dim)">Next rank: ${n.desc(r + 1)}</div>` : ''}
          ${locked ? `<div style="font-size:12px;color:var(--danger)">Requires ${n.tier * 3} points in ${b.name}</div>` : ''}
          <button class="btn small primary" id="learn" ${canLearn(bid, n) ? '' : 'disabled'}>Learn (1 point)</button></div>`;
      }
      return `<button class="tnode ${locked ? 'locked' : ''} ${r ? 'has' : ''} ${r >= n.max ? 'max' : ''} ${n.id === selId ? 'sel' : ''}" data-id="${n.id}" data-b="${bid}">
        <span class="ti">${n.icon}</span><span class="tr">${r}/${n.max}</span></button>`;
    }).join('');
    return `<div class="branch"><h3>${b.name} (${spent})</h3>${nodes}</div>`;
  }).join('');
  show(`
    <div class="row"><h1 style="flex:1">Talents</h1><button class="btn small" id="back" style="flex:none">Done</button></div>
    <p class="sub"><b style="color:var(--gold)">${pts}</b> point${pts === 1 ? '' : 's'} available · 1 point per level. Rows unlock after 3 / 6 points in a branch.</p>
    ${detail}
    <div class="tree">${cols}</div>
    <button class="btn small" id="respec">Reset talents (free)</button>
  `);
  on('#back', showHub);
  on('.tnode', e => showTalents(e.currentTarget.dataset.id));
  on('#learn', () => {
    save.talents[selId] = (save.talents[selId] || 0) + 1;
    persist(); showTalents(selId);
  });
  on('#respec', () => { save.talents = {}; persist(); showTalents(); });
}

// ---- Mentor choice (after each room)
function teachingCard(t, i) {
  const kindLabel = { ability: 'New ability', mod: 'Modifier', passive: 'Passive', fusion: 'Fusion', gift: 'Gift' }[t.kind];
  let extra = '';
  if (t.kind === 'fusion') extra = ` · ${t.pair.map(m => MENTORS[m].name).join(' + ')}`;
  return `<button class="teach ${t.kind === 'fusion' ? 'fusion' : ''}" data-i="${i}">
    <span class="t-name">${t.kind === 'ability' ? ABILITIES[t.ability].icon + ' ' : ''}${t.name}</span><span class="t-kind">${kindLabel}${extra}</span>
    <div class="t-desc">${t.desc}</div></button>`;
}

function showMentor() {
  game.paused = true;
  const run = game.run;
  const mid = pickMentor(run);
  const m = MENTORS[mid];
  const offer = buildOffer(run, mid);
  const learned = run.mentorCounts[mid] || 0;
  show(`
    <div class="mentor-head">
      <div class="portrait" style="border-color:${m.color};background:${m.color}22">${m.icon}</div>
      <div><div style="font-weight:800;font-size:18px;color:${m.color}">${m.title}</div>
      <div style="font-size:12px;color:var(--dim)">${m.name} mentor${learned ? ` · taught you ${learned}×` : ''}</div></div>
    </div>
    <p class="quip">"${quip(mid)}"</p>
    <p class="sub" style="margin:4px 0 0">Choose one teaching:</p>
    ${offer.map(teachingCard).join('')}
  `, true);
  on('.teach', e => {
    const t = offer[+e.currentTarget.dataset.i];
    if (needsSlot(t)) return showSlotPick(t, mid);
    applyTeaching(game, t, mid);
    afterChoice();
  });
}

function showSlotPick(t, mid) {
  const ab = ABILITIES[t.ability];
  show(`
    <h2>${ab.icon} ${ab.name}</h2>
    <p class="sub">${ab.desc}</p>
    <p><b>Replace which ability?</b> Modifiers on the replaced ability stop working.</p>
    ${game.run.slots.map((id, i) => `<button class="teach" data-s="${i}"><span class="t-name">${ABILITIES[id].icon} ${ABILITIES[id].name}</span><div class="t-desc">${ABILITIES[id].desc}</div></button>`).join('')}
    <button class="btn" id="cancel">Back to choices</button>
  `, true);
  on('.teach', e => { applyTeaching(game, t, mid, +e.currentTarget.dataset.s); refreshAbilityIcons(); afterChoice(); });
  on('#cancel', () => { closeScreen(); showMentorAgain(t, mid); });
}
// re-open mentor screen without re-rolling: simplest is to re-roll a fresh offer from same mentor
function showMentorAgain(t, mid) {
  const run = game.run;
  const m = MENTORS[mid];
  const offer = buildOffer(run, mid);
  if (!offer.find(o => o.id === t.id)) offer[0] = t;
  show(`
    <div class="mentor-head"><div class="portrait" style="border-color:${m.color};background:${m.color}22">${m.icon}</div>
    <div><div style="font-weight:800;font-size:18px;color:${m.color}">${m.title}</div></div></div>
    <p class="sub">Choose one teaching:</p>${offer.map(teachingCard).join('')}`, true);
  on('.teach', e => {
    const tt = offer[+e.currentTarget.dataset.i];
    if (needsSlot(tt)) return showSlotPick(tt, mid);
    applyTeaching(game, tt, mid); afterChoice();
  });
}

function afterChoice() {
  closeScreen();
  game.openDoor();
  toast('The way forward opens', 'Walk to the top of the room');
}

// ---- Pause
function showPause() {
  game.paused = true;
  game.joy = null; joyId = null; game.move.x = game.move.y = 0;
  const run = game.run;
  const tl = run.teachings.map(id => teachingById(id)).filter(Boolean)
    .map(t => `<div class="card" style="padding:8px 12px;margin:6px 0"><b>${t.name}</b> <span class="pill">${t.kind === 'fusion' ? 'Fusion' : MENTORS[t.mentor].name}</span><div style="font-size:13px;color:#c8d2f0">${t.desc}</div></div>`).join('');
  show(`
    <h1>Paused</h1>
    <p class="sub">Room ${Math.min(run.room, BOSS_ROOM)} · ${run.kills} kills · ${run.loot.length} item${run.loot.length === 1 ? '' : 's'} found</p>
    <button class="btn primary" id="resume">Resume</button>
    <h2>Abilities</h2>
    ${run.slots.map(id => `<div class="card" style="padding:8px 12px;margin:6px 0"><b>${ABILITIES[id].icon} ${ABILITIES[id].name}</b><div style="font-size:13px;color:#c8d2f0">${ABILITIES[id].desc}</div></div>`).join('')}
    <h2>Teachings this run</h2>
    ${tl || '<p class="sub">None yet. Clear a room to meet a mentor.</p>'}
    <button class="btn danger" id="abandon">Abandon run</button>
  `, true);
  on('#resume', () => { closeScreen(); game.paused = false; });
  on('#abandon', () => {
    if (!confirm('Abandon this run? You will keep XP but choose only one item, like a death.')) return;
    closeScreen();
    game.state = 'dead';
    showDeath(true);
  });
}

// ---- End of run
function grantXp(amount) {
  const lv = addXp(amount);
  return lv ? `<p style="color:var(--gold);font-weight:800">Level up! You are now level ${save.level} (+${lv} talent point${lv > 1 ? 's' : ''})</p>` : '';
}

function showDeath(abandoned) {
  game.paused = true;
  hud.classList.add('hidden');
  const run = game.run;
  const xp = Math.round(run.xp + (run.room - 1) * 10);
  save.stats.kills += run.kills;
  const lvl = grantXp(xp);
  persist();
  const loot = run.loot;
  let pick = null;
  const render = () => {
    show(`
      <h1>${abandoned ? 'Run abandoned' : 'You have fallen'}</h1>
      <p class="sub">Reached room ${run.room} · ${run.kills} kills · +${xp} XP</p>
      ${lvl}
      ${loot.length ? `<h2>Keep one item</h2><p class="sub">The rest is lost to the dungeon.</p>
        ${loot.map(it => itemRow(it, `data-id="${it.id}"`).replace('class="item"', `class="item${pick === it.id ? ' selected' : ''}"`)).join('')}`
        : '<p class="sub">No loot found this run.</p>'}
      <button class="btn primary" id="cont">${loot.length ? (pick ? 'Keep it & continue' : 'Continue without an item') : 'Continue'}</button>
    `);
    on('.item[data-id]', e => { pick = e.currentTarget.dataset.id; render(); });
    on('#cont', () => {
      const it = loot.find(i => i.id === pick);
      if (it) save.bag.push(it);
      persist();
      showHub();
    });
  };
  render();
}

function showVictory() {
  game.paused = true;
  hud.classList.add('hidden');
  const run = game.run;
  const xp = Math.round(run.xp + 150 + run.startTier * 50);
  save.stats.kills += run.kills;
  save.stats.wins++;
  let unlock = '';
  if (run.startTier >= save.maxTier) { save.maxTier = run.startTier + 1; save.tier = save.maxTier; unlock = `<p style="color:var(--frost);font-weight:800">Tier ${save.maxTier + 1} unlocked!</p>`; }
  const lvl = grantXp(xp);
  save.bag.push(...run.loot);
  persist();
  show(`
    <h1>Victory!</h1>
    <p class="sub">Cinderheart is defeated · ${run.kills} kills · +${xp} XP</p>
    ${lvl}${unlock}
    <h2>Loot (${run.loot.length})</h2>
    ${run.loot.map(it => itemRow(it)).join('') || '<p class="sub">No items this time.</p>'}
    <button class="btn primary" id="gear">Check gear</button>
    <button class="btn" id="hub">Continue</button>
  `);
  on('#gear', () => showGear());
  on('#hub', showHub);
}

// ---------------------------------------------------------------- boot
$('#pause-btn').addEventListener('click', () => { if (inRun() && !game.paused) showPause(); });
showHub();

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(e => console.warn('SW failed', e));
}

// expose for debugging/tests
window.__game = game;
