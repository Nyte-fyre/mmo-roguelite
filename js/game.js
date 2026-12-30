// Core simulation + rendering for a run.
import { ABILITIES, makeItem, rollRarity, randomSlot, RARITIES } from './data.js';
import { metaStats, rank, save } from './save.js';

export const BOSS_ROOM = 9;

const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const norm = (x, y) => { const l = Math.hypot(x, y) || 1; return { x: x / l, y: y / l }; };

const ETYPES = {
  ghoul:  { name: 'Ghoul',  hp: 30, speed: 78,  r: 14, dmg: 10, color: '#7bd36b', xp: 3 },
  imp:    { name: 'Imp',    hp: 12, speed: 128, r: 10, dmg: 6,  color: '#ff8a3d', xp: 2 },
  archer: { name: 'Bone Archer', hp: 22, speed: 58, r: 13, dmg: 9, color: '#c77dff', xp: 4 },
  brute:  { name: 'Brute',  hp: 95, speed: 46,  r: 22, dmg: 22, color: '#c08552', xp: 8 },
};

const ROOM_THEMES = ['#141b33', '#13202b', '#1b1830', '#18202a', '#1d1a2a', '#132226', '#1f1b26', '#1a1d2e', '#2a1514'];

export class Game {
  constructor(canvas, hooks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.hooks = hooks;
    this.move = { x: 0, y: 0 };     // set by input (joystick/keys), magnitude 0..1
    this.joy = null;                // {ox,oy,x,y} screen-space for drawing
    this.aim = null;                // {slot, x, y} world-space aim preview
    this.paused = true;
    this.time = 0;
    this.resize();
  }

  // ------------------------------------------------------------ setup
  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.dpr = dpr;
    this.vw = window.innerWidth; this.vh = window.innerHeight;
    this.canvas.width = Math.round(this.vw * dpr);
    this.canvas.height = Math.round(this.vh * dpr);
    this.fitCamera();
  }

  fitCamera() {
    if (!this.W) return;
    this.scale = Math.min(this.vw / this.W, this.vh / this.H);
    this.offX = (this.vw - this.W * this.scale) / 2;
    this.offY = (this.vh - this.H * this.scale) / 2;
  }

  screenToWorld(sx, sy) { return { x: (sx - this.offX) / this.scale, y: (sy - this.offY) / this.scale }; }

  // Room dimensions follow the screen's current shape (portrait or landscape),
  // so each new room fills the phone however it is held.
  layoutRoom() {
    const ar = this.vh / this.vw;
    if (ar >= 1) { this.W = 480; this.H = Math.round(clamp(480 * ar, 640, 1100)); }
    else { this.H = 480; this.W = Math.round(clamp(480 / ar, 640, 1100)); }
    this.fitCamera();
  }

  startRun() {
    this.layoutRoom();

    this.run = {
      room: 0,
      teachings: [],
      mentorCounts: {},
      loot: [],
      slots: ['nova', 'blizzard', 'comet'],
      kills: 0,
      xp: 0,
      guardianUsed: false,
      bonusDmg: 0,
      bonusHp: 0,
      bloodfrost: false,
      vanishCrit: false,
      startTier: save.tier,
    };
    this.recalc();
    this.player = {
      x: this.W / 2, y: this.H - 120, r: 14, hp: this.stats.maxHp,
      face: { x: 0, y: -1 }, iframes: 0, invis: 0, immune: 0, tomb: false,
      dashT: 0, dashDir: null, dashHit: null, shield: 0, shieldT: 0, bshield: 0, bulwarkT: 0,
      hots: [], autoT: 0, flash: 0, moving: false,
    };
    this.cds = { 0: 0, 1: 0, 2: 0, dash: 0 };
    this.pet = null;
    this.shake = 0;
    this.startRoom(1);
    this.paused = false;
  }

  has(id) { return this.run.teachings.includes(id); }

  recalc() {
    const m = metaStats();
    const r = this.run;
    const has = id => r.teachings.includes(id);
    let hpMult = 1 + r.bonusHp + (has('ironhide') ? 0.25 : 0) - (has('pact') ? 0.15 : 0);
    const st = {
      spellPower: m.spellPower,
      maxHp: Math.round(m.maxHp * hpMult),
      crit: m.crit + (has('lethaledge') ? 0.15 : 0),
      critMult: 2 + (has('lethaledge') ? 0.5 : 0),
      haste: m.haste + (has('quickdraw') ? 0.25 : 0),
      cdr: clamp(m.cdr, 0, 0.6),
      speed: 190 * (1 + m.speed),
      dmgMult: m.dmgMult + r.bonusDmg + (has('pact') ? 0.3 : 0),
      dr: has('ironhide') ? 0.1 : 0,
    };
    if (this.player && this.stats) {
      const ratio = this.player.hp / this.stats.maxHp;
      this.player.hp = Math.max(1, Math.round(st.maxHp * ratio));
    }
    this.stats = st;
    if ((has('elemental') || has('f_shadowele')) && !this.pet && this.player) {
      this.pet = { x: this.player.x - 30, y: this.player.y + 20, t: 1, bob: 0 };
    }
  }

  startRoom(n) {
    this.run.room = n;
    save.stats.bestRoom = Math.max(save.stats.bestRoom, n);
    this.enemies = []; this.bolts = []; this.ebolts = []; this.zones = []; this.traps = [];
    this.tele = []; this.delayed = []; this.particles = []; this.texts = []; this.pickups = []; this.spawns = [];
    this.boss = null;
    this.door = null;
    this.state = 'fight';
    this.stateT = 0;
    this.layoutRoom();
    const p = this.player;
    p.x = this.W / 2; p.y = this.H - 110;
    if (this.pet) { this.pet.x = p.x - 30; this.pet.y = p.y + 24; }
    this.tier = this.run.startTier;
    this.scaleHp = 1.2 * (1 + 0.4 * this.tier) * (1 + 0.12 * (n - 1));
    this.scaleDmg = (1 + 0.25 * this.tier) * (1 + 0.08 * (n - 1));
    this.ilvl = 10 + this.tier * 8 + n;

    if (n === BOSS_ROOM) {
      this.waves = [];
      this.hooks.toast('Cinderheart', 'The Molten Warden awakens');
      this.delay(1.6, () => this.spawnBoss());
    } else {
      this.waves = this.buildWaves(n);
      this.hooks.toast(`Room ${n}`, n === BOSS_ROOM - 1 ? 'The air grows hot...' : '');
      this.waveDelay = 1.0;
    }
  }

  buildWaves(n) {
    const total = 6 + Math.round(n * 2.8);
    const nw = n < 3 ? 2 : 3;
    const types = ['ghoul', 'imp'];
    if (n >= 2) types.push('archer');
    if (n >= 3) types.push('brute');
    const waves = [];
    let left = total;
    for (let w = 0; w < nw; w++) {
      const count = w === nw - 1 ? left : Math.round(total / nw);
      left -= count;
      const list = [];
      let c = 0;
      while (c < count) {
        const t = types[Math.floor(Math.random() * types.length)];
        if (t === 'imp') { list.push({ t }, { t }, { t }); c += 2; }
        else list.push({ t, elite: n >= 3 && Math.random() < 0.07 });
        c++;
      }
      waves.push(list);
    }
    if (n >= 4) waves[waves.length - 1].push({ t: n >= 6 ? 'brute' : 'ghoul', elite: true });
    return waves;
  }

  delay(t, fn) { this.delayed.push({ t, fn }); }

  // ------------------------------------------------------------ spawning
  spawnWave(list) {
    for (const s of list) {
      let x, y, tries = 0;
      do {
        x = rand(40, this.W - 40); y = rand(40, this.H - 160);
        tries++;
      } while (Math.hypot(x - this.player.x, y - this.player.y) < 220 && tries < 30);
      this.spawns.push({ x, y, t: 0.8, type: s.t, elite: s.elite });
    }
  }

  makeEnemy(type, x, y, elite) {
    const d = ETYPES[type];
    const e = {
      type, x, y, elite: !!elite,
      r: d.r * (elite ? 1.35 : 1),
      maxHp: d.hp * this.scaleHp * (elite ? 3.5 : 1),
      speed: d.speed * rand(0.9, 1.1),
      dmg: d.dmg * this.scaleDmg * (elite ? 1.4 : 1),
      color: d.color, xp: d.xp * (elite ? 4 : 1),
      atkCd: rand(0.5, 1.5), frozen: 0, stun: 0, slowMul: 1, chill: 0, chillT: 0, dotAcc: 0,
      flash: 0, kb: { x: 0, y: 0 }, cast: 0, wander: null, ambushed: false,
    };
    e.hp = e.maxHp;
    this.enemies.push(e);
    return e;
  }

  spawnBoss() {
    const b = this.makeEnemy('brute', this.W / 2, this.H * 0.28, false);
    Object.assign(b, {
      type: 'boss', boss: true, r: 42, color: '#ff6a2a', speed: 55,
      maxHp: 1700 * (1 + 0.4 * this.tier), dmg: 15 * this.scaleDmg,
      atkT: 2.0, cycle: 0, phase: 1, charging: null, xp: 120,
    });
    b.hp = b.maxHp;
    this.boss = b;
    this.burst(b.x, b.y, '#ff8a3d', 40, 260);
    this.shake = 0.5;
  }

  // ------------------------------------------------------------ main update
  update(dt) {
    if (this.paused) return;
    this.time += dt;
    this.stateT += dt;
    const p = this.player;
    const st = this.stats;

    // delayed events
    for (let i = this.delayed.length - 1; i >= 0; i--) {
      const d = this.delayed[i];
      d.t -= dt;
      if (d.t <= 0) { this.delayed.splice(i, 1); d.fn(); }
    }

    // cooldowns
    const cdRate = 1 / (1 - st.cdr);
    for (const k of [0, 1, 2]) this.cds[k] = Math.max(0, this.cds[k] - dt * cdRate);
    this.cds.dash = Math.max(0, this.cds.dash - dt);

    this.updatePlayer(dt);
    if (this.state === 'dead') { this.updateFx(dt); return; }
    this.updatePet(dt);
    this.updateWaves(dt);
    this.updateEnemies(dt);
    this.updateBolts(dt);
    this.updateZones(dt);
    this.updateTele(dt);
    this.updatePickups(dt);
    this.updateFx(dt);
    this.checkRoomState();
  }

  updatePlayer(dt) {
    const p = this.player, st = this.stats;
    p.iframes = Math.max(0, p.iframes - dt);
    p.flash = Math.max(0, p.flash - dt);
    if (p.invis > 0) p.invis = Math.max(0, p.invis - dt);
    if (p.shieldT > 0) { p.shieldT -= dt; if (p.shieldT <= 0) p.shield = 0; }
    if (p.immune > 0) {
      p.immune -= dt;
      if (p.immune <= 0 && p.tomb) {
        p.tomb = false;
        this.areaFreeze(p.x, p.y, 150, 2, st.spellPower * 1.0, '#bfefff');
        this.heal(st.maxHp * 0.1);
      }
    }
    // Winter's Bulwark
    if (this.has('f_bulwark') && p.bshield <= 0) {
      p.bulwarkT += dt;
      if (p.bulwarkT >= 10) { p.bulwarkT = 0; p.bshield = st.maxHp * 0.12; this.text(p.x, p.y - 26, 'Bulwark', '#cfe9ff'); }
    }
    // heal over time
    for (let i = p.hots.length - 1; i >= 0; i--) {
      const h = p.hots[i];
      const step = Math.min(dt, h.t);
      this.heal(h.rate * step, true);
      h.t -= dt;
      if (h.t <= 0) p.hots.splice(i, 1);
    }

    if (this.state === 'dead') return;

    // movement
    if (p.dashT > 0) {
      p.dashT -= dt;
      const sp = 1150;
      p.x += p.dashDir.x * sp * dt; p.y += p.dashDir.y * sp * dt;
      if (Math.random() < 0.8) this.particles.push({ x: p.x, y: p.y, vx: 0, vy: 0, t: 0.3, max: 0.3, c: '#9fe3ff', s: 6 });
      if (this.has('glacialcharge') || this.has('cheapshot')) {
        for (const e of this.enemies) {
          if (e.dead || p.dashHit.has(e)) continue;
          if (dist(p, e) < e.r + p.r + 10) {
            p.dashHit.add(e);
            if (this.has('glacialcharge')) {
              this.hitEnemy(e, st.spellPower * 1.0, { ability: true });
              if (!e.boss) { e.kb.x += p.dashDir.x * 500; e.kb.y += p.dashDir.y * 500; }
            }
            if (this.has('cheapshot')) this.stunEnemy(e, 1.5);
          }
        }
      }
    } else if (!p.tomb) {
      const m = this.move;
      const mag = Math.min(1, Math.hypot(m.x, m.y));
      p.moving = mag > 0.15;
      if (p.moving) {
        const n = norm(m.x, m.y);
        p.face = n;
        p.x += n.x * st.speed * mag * dt; p.y += n.y * st.speed * mag * dt;
      }
    }
    p.x = clamp(p.x, p.r, this.W - p.r);
    p.y = clamp(p.y, p.r, this.H - p.r);

    // auto-attack
    if (!p.tomb && p.dashT <= 0) {
      const target = this.nearestEnemy(p, 500);
      let interval = 0.55 / (1 + st.haste);
      if (p.moving) interval *= this.has('quickdraw') ? 1.25 : 1.6;
      p.autoT -= dt;
      if (target && p.autoT <= 0) {
        p.autoT = interval;
        this.fireAuto(target);
      } else if (!target) p.autoT = Math.min(p.autoT, 0.1);
    }

    // door
    if (this.state === 'door' && this.door && dist(p, this.door) < 40) {
      this.state = 'transition';
      this.hooks.fade(() => this.startRoom(this.run.room + 1));
    }
  }

  fireAuto(target) {
    const p = this.player, st = this.stats;
    const ang = Math.atan2(target.y - p.y, target.x - p.x);
    const shots = this.has('frostdaggers') ? [-0.22, 0, 0.22] : [0];
    const dmg = st.spellPower * 0.8 * (this.has('frostdaggers') ? 0.6 : 1);
    for (const o of shots) {
      const a = ang + o;
      this.bolts.push({
        x: p.x, y: p.y, vx: Math.cos(a) * 560, vy: Math.sin(a) * 560, r: this.has('frostdaggers') ? 4 : 6,
        dmg, life: 1.0, bounce: this.has('smiteshards') ? 1 : 0, hit: new Set(), kind: this.has('frostdaggers') ? 'dagger' : 'bolt',
      });
    }
  }

  updatePet(dt) {
    const pet = this.pet; if (!pet) return;
    const p = this.player;
    const tx = p.x - p.face.x * 36 + 18, ty = p.y - p.face.y * 36 - 10;
    pet.x += (tx - pet.x) * Math.min(1, dt * 4);
    pet.y += (ty - pet.y) * Math.min(1, dt * 4);
    pet.bob += dt * 4;
    pet.t -= dt;
    if (pet.t <= 0) {
      const target = this.nearestEnemy(pet, 420);
      if (target) {
        pet.t = 1.25;
        const n = norm(target.x - pet.x, target.y - pet.y);
        this.bolts.push({ x: pet.x, y: pet.y, vx: n.x * 440, vy: n.y * 440, r: 7, dmg: this.stats.spellPower * 0.65, life: 1.2, bounce: 0, hit: new Set(), kind: 'water', pet: true });
      } else pet.t = 0.2;
    }
  }

  updateWaves(dt) {
    // pending spawn markers
    for (let i = this.spawns.length - 1; i >= 0; i--) {
      const s = this.spawns[i];
      s.t -= dt;
      if (s.t <= 0) { this.spawns.splice(i, 1); this.makeEnemy(s.type, s.x, s.y, s.elite); this.burst(s.x, s.y, '#8a6bff', 10, 120); }
    }
    if (this.waveDelay > 0) this.waveDelay -= dt;
    if (this.state !== 'fight' || !this.waves.length || this.waveDelay > 0) return;
    const alive = this.enemies.filter(e => !e.dead).length;
    if (alive <= 2 && this.spawns.length === 0) {
      this.spawnWave(this.waves.shift());
      this.waveDelay = 1.5;
    }
  }

  updateEnemies(dt) {
    const p = this.player;
    const targetable = p.invis <= 0;
    for (const e of this.enemies) {
      if (e.dead) continue;
      e.flash = Math.max(0, e.flash - dt);
      // knockback
      e.x += e.kb.x * dt; e.y += e.kb.y * dt;
      e.kb.x *= Math.pow(0.02, dt); e.kb.y *= Math.pow(0.02, dt);
      // frostbite DoT
      if (e.chill > 0) {
        e.chillT -= dt;
        e.dotAcc += e.chill * this.stats.spellPower * 0.1 * dt;
        if (e.dotAcc >= 1) { const d = e.dotAcc; e.dotAcc = 0; this.hitEnemy(e, d, { dot: true, quiet: d < 3 }); }
        if (e.chillT <= 0) e.chill = 0;
      }
      if (e.dead) continue;
      if (e.frozen > 0) { e.frozen -= dt; continue; }
      if (e.stun > 0) { e.stun -= dt; continue; }
      const spd = e.speed * e.slowMul;
      e.slowMul = 1; // re-applied each frame by zones
      e.atkCd -= dt;

      if (e.boss) { this.updateBoss(e, dt, spd); continue; }

      if (e.cast > 0) { e.cast -= dt; continue; }

      let tx = p.x, ty = p.y;
      if (!targetable) {
        if (!e.wander || Math.hypot(e.wander.x - e.x, e.wander.y - e.y) < 20) e.wander = { x: rand(40, this.W - 40), y: rand(40, this.H - 40) };
        tx = e.wander.x; ty = e.wander.y;
      }
      const d = Math.hypot(tx - e.x, ty - e.y);
      let dir = norm(tx - e.x, ty - e.y);

      if (e.type === 'archer' && targetable) {
        if (d < 210) dir = { x: -dir.x, y: -dir.y };
        else if (d < 300) dir = { x: -dir.y * 0.5, y: dir.x * 0.5 };
        if (e.atkCd <= 0 && d < 520) {
          e.atkCd = 2.3;
          e.cast = 0.35;
          const n = norm(p.x - e.x, p.y - e.y);
          this.delay(0.35, () => {
            if (e.dead || e.frozen > 0 || e.stun > 0) return;
            this.ebolts.push({ x: e.x, y: e.y, vx: n.x * 240, vy: n.y * 240, r: 6, dmg: e.dmg, life: 3, c: '#d59bff' });
          });
        }
      } else if (e.type === 'brute' && targetable && d < 105 && e.atkCd <= 0) {
        e.atkCd = 3.2;
        e.cast = 1.0;
        this.tele.push({ kind: 'circle', x: e.x, y: e.y, r: 85 * (e.elite ? 1.2 : 1), t: 0, dur: 0.95, dmg: e.dmg, owner: e });
        continue;
      }

      e.x += dir.x * spd * dt; e.y += dir.y * spd * dt;

      // contact damage
      if (targetable && e.type !== 'archer' && dist(p, e) < p.r + e.r && e.atkCd <= 0) {
        e.atkCd = 0.9;
        this.hurtPlayer(e.dmg);
      }
    }
    // separation
    const es = this.enemies;
    for (let i = 0; i < es.length; i++) {
      const a = es[i]; if (a.dead) continue;
      for (let j = i + 1; j < es.length; j++) {
        const b = es[j]; if (b.dead) continue;
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), m = a.r + b.r;
        if (d < m && d > 0.01) {
          const push = (m - d) / 2, nx = dx / d, ny = dy / d;
          const wa = a.boss ? 0 : 1, wb = b.boss ? 0 : 1;
          a.x -= nx * push * wa; a.y -= ny * push * wa;
          b.x += nx * push * wb; b.y += ny * push * wb;
        }
      }
      a.x = clamp(a.x, a.r, this.W - a.r); a.y = clamp(a.y, a.r, this.H - a.r);
    }
    this.enemies = this.enemies.filter(e => !e.dead || e.deathT > 0);
  }

  updateBoss(b, dt, spd) {
    const p = this.player;
    if (b.phase === 1 && b.hp < b.maxHp * 0.5) {
      b.phase = 2;
      this.hooks.toast('Cinderheart enrages!', 'Adds incoming');
      this.spawnWave([{ t: 'imp' }, { t: 'imp' }, { t: 'imp' }, { t: 'imp' }, { t: 'ghoul' }, { t: 'ghoul' }]);
      this.shake = 0.4;
    }
    if (b.charging) {
      const c = b.charging;
      c.t -= dt;
      b.x += c.dx * 950 * dt; b.y += c.dy * 950 * dt;
      b.x = clamp(b.x, b.r, this.W - b.r); b.y = clamp(b.y, b.r, this.H - b.r);
      if (!c.hit && dist(b, p) < b.r + p.r + 6) { c.hit = true; this.hurtPlayer(28 * this.scaleDmg); }
      if (Math.random() < 0.9) this.particles.push({ x: b.x, y: b.y, vx: rand(-40, 40), vy: rand(-40, 40), t: 0.5, max: 0.5, c: '#ff8a3d', s: 10 });
      if (c.t <= 0) b.charging = null;
      return;
    }
    if (b.cast > 0) { b.cast -= dt; return; }
    // drift to mid-range
    const d = dist(b, p);
    const dir = norm(p.x - b.x, p.y - b.y);
    const want = d > 230 ? 1 : d < 150 ? -0.6 : 0;
    b.x += dir.x * spd * want * dt; b.y += dir.y * spd * want * dt;
    if (d < b.r + p.r && b.atkCd <= 0 && p.invis <= 0) { b.atkCd = 1; this.hurtPlayer(b.dmg); }

    b.atkT -= dt;
    if (b.atkT > 0) return;
    const fast = b.phase === 2;
    b.atkT = fast ? 1.7 : 2.4;
    const attacks = ['circles', 'breath', 'ring', 'charge'];
    const a = attacks[b.cycle++ % attacks.length];
    const sd = this.scaleDmg;
    if (a === 'circles') {
      const n = fast ? 5 : 3;
      for (let i = 0; i < n; i++) {
        this.delay(i * 0.22, () => {
          const off = i === 0 ? { x: 0, y: 0 } : { x: rand(-140, 140), y: rand(-140, 140) };
          this.tele.push({ kind: 'circle', x: clamp(p.x + off.x, 20, this.W - 20), y: clamp(p.y + off.y, 20, this.H - 20), r: 72, t: 0, dur: 1.15, dmg: 24 * sd, fire: true });
        });
      }
      b.cast = 0.5;
    } else if (a === 'breath') {
      const ang = Math.atan2(p.y - b.y, p.x - b.x);
      this.tele.push({ kind: 'cone', x: b.x, y: b.y, ang, half: 0.5, r: 440, t: 0, dur: 1.0, dmg: 30 * sd, owner: b, fire: true });
      b.cast = 1.2;
    } else if (a === 'ring') {
      b.cast = 1.4;
      b.glow = 0.6;
      const ring = (off) => {
        const n = 18;
        for (let i = 0; i < n; i++) {
          const an = (i / n) * TAU + off;
          this.ebolts.push({ x: b.x, y: b.y, vx: Math.cos(an) * 175, vy: Math.sin(an) * 175, r: 8, dmg: 14 * sd, life: 5, c: '#ff9a3d' });
        }
      };
      this.delay(0.6, () => !b.dead && ring(0));
      this.delay(1.1, () => !b.dead && ring(Math.PI / 18));
    } else if (a === 'charge') {
      const n = norm(p.x - b.x, p.y - b.y);
      const len = 560;
      this.tele.push({ kind: 'line', x: b.x, y: b.y, dx: n.x, dy: n.y, len, w: 70, t: 0, dur: 0.9, dmg: 0, owner: b });
      b.cast = 0.9;
      this.delay(0.9, () => { if (!b.dead) b.charging = { dx: n.x, dy: n.y, t: len / 950, hit: false }; });
    }
  }

  updateBolts(dt) {
    for (const b of this.bolts) {
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      if (b.x < -20 || b.y < -20 || b.x > this.W + 20 || b.y > this.H + 20) b.life = 0;
      if (b.life <= 0) continue;
      for (const e of this.enemies) {
        if (e.dead || b.hit.has(e)) continue;
        if (Math.hypot(e.x - b.x, e.y - b.y) < e.r + b.r) {
          b.hit.add(e);
          this.hitEnemy(e, b.dmg, { auto: true, forceCrit: b.pet && this.has('f_shadowele') });
          this.burst(b.x, b.y, b.kind === 'water' ? '#4fc3ff' : '#bfefff', 4, 80);
          if (b.bounce > 0) {
            b.bounce--;
            let best = null, bd = 180;
            for (const o of this.enemies) { if (o.dead || b.hit.has(o)) continue; const d = dist(o, e); if (d < bd) { bd = d; best = o; } }
            if (best) {
              const n = norm(best.x - b.x, best.y - b.y);
              b.vx = n.x * 560; b.vy = n.y * 560; b.life = 0.6;
              break;
            }
          }
          b.life = 0;
          break;
        }
      }
    }
    this.bolts = this.bolts.filter(b => b.life > 0);

    const p = this.player;
    for (const b of this.ebolts) {
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      if (b.x < -20 || b.y < -20 || b.x > this.W + 20 || b.y > this.H + 20) b.life = 0;
      if (b.life > 0 && Math.hypot(p.x - b.x, p.y - b.y) < p.r + b.r - 2) {
        if (p.dashT <= 0 && p.iframes <= 0 && p.immune <= 0) { this.hurtPlayer(b.dmg); b.life = 0; }
      }
    }
    this.ebolts = this.ebolts.filter(b => b.life > 0);
  }

  updateZones(dt) {
    const p = this.player;
    for (const z of this.zones) {
      z.t -= dt;
      if (z.follow) { z.x = p.x; z.y = p.y; }
      z.tick -= dt;
      const doTick = z.tick <= 0;
      if (doTick) z.tick = 0.5;
      for (const e of this.enemies) {
        if (e.dead) continue;
        if (Math.hypot(e.x - z.x, e.y - z.y) < z.r + e.r * 0.5) {
          if (z.slow) e.slowMul = Math.min(e.slowMul, z.slow);
          if (doTick) this.hitEnemy(e, z.dmg, { ability: true, dot: z.dot, empowered: z.empowered, quiet: false });
        }
      }
      // ambient particles
      if (z.type === 'blizzard' && Math.random() < 0.9) {
        const a = rand(0, TAU), rr = Math.sqrt(Math.random()) * z.r;
        this.particles.push({ x: z.x + Math.cos(a) * rr, y: z.y + Math.sin(a) * rr - 20, vx: rand(-30, -10), vy: rand(60, 120), t: 0.5, max: 0.5, c: '#e8f8ff', s: 3 });
      }
    }
    this.zones = this.zones.filter(z => z.t > 0);

    // traps
    for (const t of this.traps) {
      t.arm -= dt;
      if (t.arm > 0 || t.done) continue;
      for (const e of this.enemies) {
        if (!e.dead && Math.hypot(e.x - t.x, e.y - t.y) < 34 + e.r) {
          t.done = true;
          this.areaFreeze(t.x, t.y, 110, 2.5, this.stats.spellPower * 1.2, '#7fe0ff');
          break;
        }
      }
    }
    this.traps = this.traps.filter(t => !t.done);
  }

  updateTele(dt) {
    const p = this.player;
    for (const t of this.tele) {
      if (t.owner && (t.owner.dead || (!t.owner.boss && (t.owner.frozen > 0 || t.owner.stun > 0)))) { t.cancel = true; continue; }
      t.t += dt;
      if (t.t >= t.dur) {
        t.done = true;
        let hit = false;
        if (t.kind === 'circle') hit = Math.hypot(p.x - t.x, p.y - t.y) < t.r + p.r * 0.5;
        else if (t.kind === 'cone') {
          const d = Math.hypot(p.x - t.x, p.y - t.y);
          let da = Math.atan2(p.y - t.y, p.x - t.x) - t.ang;
          da = Math.atan2(Math.sin(da), Math.cos(da));
          hit = d < t.r && Math.abs(da) < t.half;
        }
        if (hit && t.dmg > 0) this.hurtPlayer(t.dmg);
        if (t.kind === 'circle') this.burst(t.x, t.y, t.fire ? '#ff7a2a' : '#c08552', 18, 200);
        if (t.kind === 'cone') for (let i = 0; i < 30; i++) {
          const a = t.ang + rand(-t.half, t.half), sp = rand(150, 450);
          this.particles.push({ x: t.x, y: t.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: 0.6, max: 0.6, c: i % 2 ? '#ffb13d' : '#ff5a2a', s: 9 });
        }
        if (t.dmg > 0) this.shake = Math.max(this.shake, 0.15);
      }
    }
    this.tele = this.tele.filter(t => !t.done && !t.cancel);
  }

  updatePickups(dt) {
    const p = this.player;
    const magnet = this.state !== 'fight';
    for (const k of this.pickups) {
      k.t += dt;
      const d = dist(k, p);
      if (magnet || d < 110) {
        const n = norm(p.x - k.x, p.y - k.y);
        const sp = magnet ? 500 : 300;
        k.x += n.x * sp * dt; k.y += n.y * sp * dt;
      }
      if (d < p.r + 12) {
        k.got = true;
        this.run.loot.push(k.item);
        const r = RARITIES[k.item.rarity];
        this.text(p.x, p.y - 30, k.item.name, r.color, 15);
      }
    }
    this.pickups = this.pickups.filter(k => !k.got);
  }

  updateFx(dt) {
    for (const q of this.particles) { q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.94; q.vy *= 0.94; q.t -= dt; }
    this.particles = this.particles.filter(q => q.t > 0);
    if (this.particles.length > 600) this.particles.splice(0, this.particles.length - 600);
    for (const t of this.texts) { t.y -= 40 * dt; t.t -= dt; }
    this.texts = this.texts.filter(t => t.t > 0);
    for (const e of this.enemies) if (e.dead) e.deathT -= dt;
    this.shake = Math.max(0, this.shake - dt);
  }

  checkRoomState() {
    if (this.state !== 'fight') return;
    if (this.run.room === BOSS_ROOM) return; // boss death handled in kill
    const alive = this.enemies.some(e => !e.dead);
    if (!alive && !this.waves.length && !this.spawns.length && this.waveDelay <= 0.01 && this.stateT > 1) {
      this.state = 'cleared';
      this.ebolts = []; this.tele = [];
      const sw = rank('secondwind');
      if (sw) this.heal(this.stats.maxHp * 0.1 * sw);
      if (Math.random() < 0.4 + (rank('treasure') ? 0.2 : 0)) this.dropLoot(this.W / 2, this.H / 2, 0);
      this.hooks.toast('Room cleared', '');
      this.delay(1.2, () => this.hooks.roomCleared());
    }
  }

  openDoor() {
    this.state = 'door';
    this.door = { x: this.W / 2, y: 26 };
    this.paused = false;
  }

  // ------------------------------------------------------------ combat helpers
  nearestEnemy(from, range) {
    let best = null, bd = range;
    for (const e of this.enemies) {
      if (e.dead) continue;
      const d = Math.hypot(e.x - from.x, e.y - from.y);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  hitEnemy(e, base, o = {}) {
    if (e.dead) return;
    const p = this.player, st = this.stats;
    let dmg = base * st.dmgMult;
    let crit = false;
    if (!o.dot) {
      if (this.has('ambush') && !e.ambushed) { dmg *= 2; e.ambushed = true; }
      const d = dist(p, e);
      if (this.has('hawkeye')) dmg *= 1 + 0.4 * clamp((d - 80) / 300, 0, 1);
      if (rank('shatter') && (e.frozen > 0 || e.stun > 0)) dmg *= 1.5;
      if (o.empowered) dmg *= 1.6;
      crit = o.forceCrit || Math.random() < st.crit;
      if (this.run.vanishCrit) { crit = true; this.run.vanishCrit = false; }
      if (crit) {
        let m = st.critMult;
        if (this.has('f_sniper') && d > 260) m += 1;
        dmg *= m;
      }
    }
    e.hp -= dmg;
    e.flash = 0.08;
    if (!o.quiet) this.text(e.x + rand(-8, 8), e.y - e.r - 6, Math.round(dmg) + (crit ? '!' : ''), crit ? '#ffd24d' : o.dot ? '#a98bff' : '#ffffff', crit ? 17 : 13);
    if (this.has('frostbite') && !o.dot) {
      e.chill = Math.min(5, e.chill + (o.ability ? 2 : 1));
      e.chillT = 4;
    }
    if (o.dot && this.has('f_darkmend')) this.heal(dmg * 0.15, true);
    if (e.hp <= 0) this.killEnemy(e);
  }

  killEnemy(e) {
    e.dead = true; e.deathT = 0.25;
    this.burst(e.x, e.y, e.color, e.boss ? 80 : 14, e.boss ? 400 : 180);
    this.run.kills++;
    this.run.xp += e.xp;
    if (this.has('siphon')) this.heal(this.stats.maxHp * 0.03);
    const tb = rank('treasure') ? 0.5 : 0;
    if (e.boss) {
      this.boss = null;
      this.dropLoot(e.x - 30, e.y, 1.5 + tb);
      this.dropLoot(e.x + 30, e.y, 1.5 + tb);
      for (const o of this.enemies) if (!o.dead) { o.dead = true; o.deathT = 0.25; this.burst(o.x, o.y, o.color, 10, 150); }
      this.ebolts = []; this.tele = [];
      this.shake = 0.8;
      this.state = 'victory';
      this.hooks.toast('Victory!', 'Cinderheart has fallen');
      this.delay(2.4, () => this.hooks.victory());
    } else if (e.elite) {
      if (Math.random() < 0.6 + tb * 0.3) this.dropLoot(e.x, e.y, 0.5 + tb);
    } else if (Math.random() < 0.025 + tb * 0.03) this.dropLoot(e.x, e.y, tb);
  }

  dropLoot(x, y, bonus) {
    const item = makeItem(randomSlot(), this.ilvl, rollRarity(bonus));
    this.pickups.push({ x, y, item, t: 0 });
  }

  freezeEnemy(e, t) {
    if (e.boss) { e.slowMul = 0.5; return; }
    e.frozen = Math.max(e.frozen, t);
    e.cast = 0;
  }
  stunEnemy(e, t) {
    if (e.boss) return;
    e.stun = Math.max(e.stun, t);
    e.cast = 0;
  }

  areaFreeze(x, y, r, t, dmg, color, opts = {}) {
    for (const e of this.enemies) {
      if (e.dead) continue;
      if (Math.hypot(e.x - x, e.y - y) < r + e.r) {
        this.freezeEnemy(e, t);
        if (dmg) this.hitEnemy(e, dmg, { ability: true, empowered: opts.empowered });
      }
    }
    this.ring(x, y, r, color);
    for (let i = 0; i < 26; i++) {
      const a = rand(0, TAU), sp = rand(100, 340);
      this.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: 0.45, max: 0.45, c: color, s: 5 });
    }
  }

  hurtPlayer(dmg) {
    const p = this.player;
    if (this.state === 'dead' || this.state === 'victory') return;
    if (p.iframes > 0 || p.immune > 0 || p.dashT > 0) return;
    dmg *= 1 - this.stats.dr;
    if (p.bshield > 0) {
      const a = Math.min(p.bshield, dmg); p.bshield -= a; dmg -= a;
      if (p.bshield <= 0) { p.bshield = 0; this.castNova(true); }
    }
    if (p.shield > 0 && dmg > 0) { const a = Math.min(p.shield, dmg); p.shield -= a; dmg -= a; }
    p.iframes = 0.35;
    p.flash = 0.2;
    if (dmg <= 0) { this.text(p.x, p.y - 22, 'Absorbed', '#cfe9ff', 12); return; }
    p.hp -= dmg;
    this.text(p.x, p.y - 22, '-' + Math.round(dmg), '#ff6b6b', 15);
    this.shake = Math.max(this.shake, 0.18);
    if (this.has('bloodfrost')) this.run.bloodfrost = true;
    this.hooks.hit && this.hooks.hit();
    if (p.hp <= 0) {
      if (this.has('guardian') && !this.run.guardianUsed) {
        this.run.guardianUsed = true;
        p.hp = this.stats.maxHp * 0.3;
        p.iframes = 1.5;
        this.ring(p.x, p.y, 120, '#fff3c4');
        this.hooks.toast('Guardian Spirit!', 'Sister Aldyth saves you');
        return;
      }
      p.hp = 0;
      this.state = 'dead';
      this.burst(p.x, p.y, '#6fd3ff', 50, 260);
      this.delay(1.6, () => this.hooks.death());
    }
  }

  heal(amount, quiet) {
    const p = this.player;
    const before = p.hp;
    p.hp = Math.min(this.stats.maxHp, p.hp + amount);
    if (!quiet && p.hp - before >= 1) this.text(p.x, p.y - 26, '+' + Math.round(p.hp - before), '#5dff8a', 14);
  }

  // ------------------------------------------------------------ abilities
  canAct() { return !this.paused && (this.state === 'fight' || this.state === 'cleared' || this.state === 'door') && !this.player.tomb; }

  dash() {
    const p = this.player;
    if (!this.canAct() || this.cds.dash > 0) return;
    const m = this.move;
    const dir = Math.hypot(m.x, m.y) > 0.15 ? norm(m.x, m.y) : p.face;
    p.dashDir = dir; p.dashT = 0.15; p.iframes = Math.max(p.iframes, 0.3); p.dashHit = new Set();
    let cd = 3.2 * (1 - rank('blink') * 0.15);
    if (this.has('disengage')) cd *= 0.6;
    this.cds.dash = cd;
    if (this.has('renewal')) p.hots.push({ rate: this.stats.maxHp * 0.05 / 3, t: 3 });
    if (this.has('f_avalanche')) this.placeTrap(p.x, p.y, true);
  }

  // Smart target for aimable abilities when tapped.
  smartTarget(id) {
    const p = this.player;
    const range = ABILITIES[id].range || 300;
    const live = this.enemies.filter(e => !e.dead && dist(e, p) < range + 60);
    if (!live.length) return { x: clamp(p.x + p.face.x * 150, 20, this.W - 20), y: clamp(p.y + p.face.y * 150, 20, this.H - 20) };
    if (id === 'blizzard' || id === 'frosttrap') {
      let best = live[0], bc = -1;
      for (const e of live) {
        let c = 0; for (const o of live) if (Math.hypot(o.x - e.x, o.y - e.y) < 110) c++;
        if (c > bc || (c === bc && dist(e, p) < dist(best, p))) { bc = c; best = e; }
      }
      return { x: best.x, y: best.y };
    }
    // comet: toughest
    let best = live[0];
    for (const e of live) if (e.maxHp > best.maxHp || (e.maxHp === best.maxHp && dist(e, p) < dist(best, p))) best = e;
    return { x: best.x, y: best.y };
  }

  cast(slot, aimPoint) {
    if (!this.canAct() || this.cds[slot] > 0) return false;
    const id = this.run.slots[slot];
    const def = ABILITIES[id];
    const p = this.player;
    let pt = aimPoint;
    if (def.aim) {
      if (!pt) pt = this.smartTarget(id);
      const n = norm(pt.x - p.x, pt.y - p.y), d = Math.min(dist(pt, p), def.range);
      pt = { x: clamp(p.x + n.x * d, 10, this.W - 10), y: clamp(p.y + n.y * d, 10, this.H - 10) };
    }
    const emp = this.run.bloodfrost && ['nova', 'blizzard', 'comet'].includes(id);
    if (emp) this.run.bloodfrost = false;
    const sp = this.stats.spellPower;
    if (id === 'nova') this.castNova(false, emp);
    else if (id === 'blizzard') {
      const follow = this.has('eyestorm');
      const r = 105 * (1 + rank('winterreach') * 0.15) * (follow ? 0.9 : 1);
      this.zones.push({ type: 'blizzard', x: follow ? p.x : pt.x, y: follow ? p.y : pt.y, r, t: follow ? 9 : 6, max: follow ? 9 : 6, tick: 0.2, dmg: sp * 0.45, slow: 0.5, follow, empowered: emp });
    } else if (id === 'comet') {
      this.dropComet(pt.x, pt.y, sp * 5, 65, emp);
      if (this.has('multishot')) {
        const others = this.enemies.filter(e => !e.dead && Math.hypot(e.x - pt.x, e.y - pt.y) > 50 && Math.hypot(e.x - pt.x, e.y - pt.y) < 280)
          .sort((a, b) => Math.hypot(a.x - pt.x, a.y - pt.y) - Math.hypot(b.x - pt.x, b.y - pt.y)).slice(0, 2);
        for (let i = 0; i < 2; i++) {
          const t = others[i] || { x: pt.x + rand(-110, 110), y: pt.y + rand(-110, 110) };
          this.delay(0.12 * (i + 1), () => this.dropComet(t.x, t.y, sp * 2.5, 48, emp));
        }
      }
      if (rank('echo') && Math.random() < 0.25) this.delay(0.65, () => { this.text(pt.x, pt.y - 40, 'Echo!', '#c08bff', 14); this.dropComet(pt.x, pt.y, sp * 5, 65, false); });
    } else if (id === 'vanish') {
      p.invis = 3; this.run.vanishCrit = true;
      this.burst(p.x, p.y, '#55597a', 24, 160);
    } else if (id === 'icetomb') {
      p.immune = 2.5; p.tomb = true;
      this.burst(p.x, p.y, '#bfefff', 20, 120);
    } else if (id === 'barrier') {
      p.shield = this.stats.maxHp * 0.35; p.shieldT = 8;
      this.ring(p.x, p.y, 40, '#cfe9ff');
    } else if (id === 'frosttrap') {
      this.placeTrap(pt.x, pt.y, false);
    }
    this.cds[slot] = def.cd;
    return true;
  }

  castNova(free, emp) {
    const p = this.player;
    const t = 1.5 + rank('deepfreeze') * 0.5;
    this.areaFreeze(p.x, p.y, 135, t, this.stats.spellPower * 1.5, '#9fe8ff', { empowered: emp });
    if (this.has('holynova') && !free) this.heal(this.stats.maxHp * 0.08);
  }

  dropComet(x, y, dmg, r, emp) {
    this.tele.push({ kind: 'comet', x, y, r, t: 0, dur: 0.4, dmg: 0, friendly: true });
    this.delay(0.4, () => {
      for (const e of this.enemies) if (!e.dead && Math.hypot(e.x - x, e.y - y) < r + e.r) this.hitEnemy(e, dmg, { ability: true, empowered: emp });
      this.burst(x, y, '#bfefff', 28, 320);
      this.ring(x, y, r, '#e0f7ff');
      this.shake = Math.max(this.shake, 0.12);
      if (this.has('doomcomet')) this.zones.push({ type: 'pool', x, y, r: r * 0.9, t: 4, max: 4, tick: 0.5, dmg: this.stats.spellPower * 0.4, dot: true });
    });
  }

  placeTrap(x, y, free) {
    const own = this.traps.filter(t => !t.free);
    if (!free && own.length >= 2) this.traps.splice(this.traps.indexOf(own[0]), 1);
    if (free && this.traps.filter(t => t.free).length >= 3) this.traps.splice(this.traps.findIndex(t => t.free), 1);
    this.traps.push({ x, y, arm: 0.5, free });
  }

  // ------------------------------------------------------------ fx helpers
  burst(x, y, c, n, sp) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), s = rand(sp * 0.3, sp);
      this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: rand(0.3, 0.6), max: 0.6, c, s: rand(2, 5) });
    }
  }
  ring(x, y, r, c) { this.particles.push({ ring: true, x, y, r, t: 0.35, max: 0.35, c, vx: 0, vy: 0 }); }
  text(x, y, txt, c, size = 13) {
    if (this.texts.length > 80) this.texts.shift();
    this.texts.push({ x, y, txt, c, size, t: 0.8 });
  }

  // ------------------------------------------------------------ render
  render() {
    const ctx = this.ctx, dpr = this.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#05070f';
    ctx.fillRect(0, 0, this.vw, this.vh);
    if (!this.run) return;

    let sx = 0, sy = 0;
    if (this.shake > 0) { sx = rand(-6, 6) * this.shake * 3; sy = rand(-6, 6) * this.shake * 3; }
    ctx.setTransform(dpr * this.scale, 0, 0, dpr * this.scale, dpr * (this.offX + sx), dpr * (this.offY + sy));

    this.drawFloor(ctx);
    const t = this.time;

    // zones
    for (const z of this.zones) {
      const a = Math.min(1, z.t / 0.4) * Math.min(1, (z.max - z.t) / 0.2 + 0.3);
      if (z.type === 'blizzard') {
        const g = ctx.createRadialGradient(z.x, z.y, 0, z.x, z.y, z.r);
        g.addColorStop(0, `rgba(170,225,255,${0.28 * a})`); g.addColorStop(1, `rgba(120,190,255,${0.12 * a})`);
        ctx.fillStyle = g; circle(ctx, z.x, z.y, z.r); ctx.fill();
        ctx.strokeStyle = `rgba(200,240,255,${0.6 * a})`; ctx.lineWidth = 2; ctx.setLineDash([10, 8]); ctx.lineDashOffset = -t * 30;
        circle(ctx, z.x, z.y, z.r); ctx.stroke(); ctx.setLineDash([]);
      } else {
        ctx.fillStyle = `rgba(110,60,200,${0.3 * a})`; circle(ctx, z.x, z.y, z.r); ctx.fill();
        ctx.strokeStyle = `rgba(170,120,255,${0.6 * a})`; ctx.lineWidth = 2; circle(ctx, z.x, z.y, z.r); ctx.stroke();
      }
    }
    // traps
    for (const tr of this.traps) {
      ctx.globalAlpha = tr.arm > 0 ? 0.4 : 0.9;
      ctx.strokeStyle = '#7fe0ff'; ctx.lineWidth = 2;
      ctx.save(); ctx.translate(tr.x, tr.y); ctx.rotate(t);
      for (let i = 0; i < 6; i++) { ctx.rotate(TAU / 6); ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(18, 0); ctx.stroke(); }
      ctx.restore();
      ctx.fillStyle = '#7fe0ff33'; circle(ctx, tr.x, tr.y, 18); ctx.fill();
      ctx.globalAlpha = 1;
    }
    // telegraphs
    for (const tg of this.tele) {
      const k = tg.t / tg.dur;
      if (tg.kind === 'comet') {
        ctx.strokeStyle = '#bfefff'; ctx.lineWidth = 2; circle(ctx, tg.x, tg.y, tg.r); ctx.stroke();
        const h = (1 - k) * 260;
        ctx.fillStyle = '#e8f8ff'; circle(ctx, tg.x + h * 0.4, tg.y - h, 10 + k * 6); ctx.fill();
        ctx.fillStyle = '#8fd8ff55'; circle(ctx, tg.x, tg.y, tg.r * k); ctx.fill();
        continue;
      }
      const col = tg.fire ? '255,90,40' : '255,60,60';
      ctx.fillStyle = `rgba(${col},0.18)`; ctx.strokeStyle = `rgba(${col},0.8)`; ctx.lineWidth = 2;
      if (tg.kind === 'circle') {
        circle(ctx, tg.x, tg.y, tg.r); ctx.fill(); ctx.stroke();
        ctx.fillStyle = `rgba(${col},0.35)`; circle(ctx, tg.x, tg.y, tg.r * k); ctx.fill();
      } else if (tg.kind === 'cone') {
        const ox = tg.owner ? tg.owner.x : tg.x, oy = tg.owner ? tg.owner.y : tg.y;
        tg.x = ox; tg.y = oy;
        ctx.beginPath(); ctx.moveTo(ox, oy); ctx.arc(ox, oy, tg.r, tg.ang - tg.half, tg.ang + tg.half); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = `rgba(${col},0.35)`;
        ctx.beginPath(); ctx.moveTo(ox, oy); ctx.arc(ox, oy, tg.r * k, tg.ang - tg.half, tg.ang + tg.half); ctx.closePath(); ctx.fill();
      } else if (tg.kind === 'line') {
        ctx.save(); ctx.translate(tg.x, tg.y); ctx.rotate(Math.atan2(tg.dy, tg.dx));
        ctx.fillRect(0, -tg.w / 2, tg.len, tg.w); ctx.strokeRect(0, -tg.w / 2, tg.len, tg.w);
        ctx.fillStyle = `rgba(${col},0.35)`; ctx.fillRect(0, -tg.w / 2, tg.len * k, tg.w);
        ctx.restore();
      }
    }
    // spawn markers
    for (const s of this.spawns) {
      ctx.strokeStyle = '#8a6bff'; ctx.lineWidth = 2;
      circle(ctx, s.x, s.y, 8 + (0.8 - s.t) * 20); ctx.stroke();
    }
    // door
    if (this.door) {
      const d = this.door;
      const pulse = 0.6 + Math.sin(t * 4) * 0.2;
      const g = ctx.createRadialGradient(d.x, d.y, 4, d.x, d.y, 60);
      g.addColorStop(0, `rgba(140,220,255,${pulse})`); g.addColorStop(1, 'rgba(140,220,255,0)');
      ctx.fillStyle = g; circle(ctx, d.x, d.y, 60); ctx.fill();
      ctx.fillStyle = '#dff6ff'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(this.run.room + 1 === BOSS_ROOM ? 'BOSS ▲' : 'NEXT ▲', d.x, d.y + 50);
    }
    // pickups
    for (const k of this.pickups) {
      const c = RARITIES[k.item.rarity].color;
      const by = Math.sin(k.t * 5) * 3;
      ctx.fillStyle = c + '44'; circle(ctx, k.x, k.y + by, 16); ctx.fill();
      ctx.fillStyle = c; circle(ctx, k.x, k.y + by, 7); ctx.fill();
      if (k.item.rarity >= 2) { ctx.strokeStyle = c; ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.moveTo(k.x, k.y + by); ctx.lineTo(k.x, k.y - 60); ctx.lineWidth = 3; ctx.stroke(); ctx.globalAlpha = 1; }
    }
    // enemies
    for (const e of this.enemies) this.drawEnemy(ctx, e);
    // pet
    if (this.pet) {
      const pt = this.pet, by = Math.sin(pt.bob) * 3;
      const shadow = this.has('f_shadowele');
      ctx.fillStyle = shadow ? '#3a2a6a' : '#2a8fd6';
      ctx.beginPath(); ctx.moveTo(pt.x, pt.y - 16 + by); ctx.quadraticCurveTo(pt.x + 12, pt.y + by, pt.x, pt.y + 10 + by); ctx.quadraticCurveTo(pt.x - 12, pt.y + by, pt.x, pt.y - 16 + by); ctx.fill();
      ctx.fillStyle = shadow ? '#b46bff' : '#bff0ff'; circle(ctx, pt.x - 3, pt.y - 4 + by, 2); circle(ctx, pt.x + 3, pt.y - 4 + by, 2); ctx.fill();
    }
    this.drawPlayer(ctx);
    // bolts
    for (const b of this.bolts) {
      const c = b.kind === 'water' ? (this.has('f_shadowele') ? '#b46bff' : '#4fc3ff') : '#cdf3ff';
      ctx.fillStyle = c; ctx.shadowColor = c; ctx.shadowBlur = 10;
      if (b.kind === 'dagger') {
        ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(Math.atan2(b.vy, b.vx));
        ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-6, -3); ctx.lineTo(-6, 3); ctx.closePath(); ctx.fill(); ctx.restore();
      } else { circle(ctx, b.x, b.y, b.r); ctx.fill(); }
      ctx.shadowBlur = 0;
    }
    for (const b of this.ebolts) {
      ctx.fillStyle = b.c; ctx.shadowColor = b.c; ctx.shadowBlur = 8;
      circle(ctx, b.x, b.y, b.r); ctx.fill(); ctx.shadowBlur = 0;
      ctx.fillStyle = '#fff8'; circle(ctx, b.x, b.y, b.r * 0.45); ctx.fill();
    }
    // particles
    for (const q of this.particles) {
      const a = q.t / q.max;
      if (q.ring) {
        ctx.strokeStyle = q.c; ctx.globalAlpha = a; ctx.lineWidth = 3;
        circle(ctx, q.x, q.y, q.r * (1.1 - a * 0.3)); ctx.stroke();
      } else {
        ctx.globalAlpha = a; ctx.fillStyle = q.c;
        ctx.fillRect(q.x - q.s / 2, q.y - q.s / 2, q.s, q.s);
      }
    }
    ctx.globalAlpha = 1;
    // aim preview
    if (this.aim) {
      const p = this.player, id = this.run.slots[this.aim.slot], def = ABILITIES[id];
      ctx.strokeStyle = '#ffffff44'; ctx.lineWidth = 2; ctx.setLineDash([6, 6]);
      circle(ctx, p.x, p.y, def.range); ctx.stroke(); ctx.setLineDash([]);
      const r = id === 'blizzard' ? 105 * (1 + rank('winterreach') * 0.15) : id === 'comet' ? 65 : 110;
      ctx.fillStyle = '#ffd24d33'; ctx.strokeStyle = '#ffd24d'; circle(ctx, this.aim.x, this.aim.y, r); ctx.fill(); ctx.stroke();
    }
    // floating text
    ctx.textAlign = 'center';
    for (const tx of this.texts) {
      ctx.globalAlpha = Math.min(1, tx.t / 0.3);
      ctx.font = `bold ${tx.size}px sans-serif`;
      ctx.lineWidth = 3; ctx.strokeStyle = '#000a'; ctx.strokeText(tx.txt, tx.x, tx.y);
      ctx.fillStyle = tx.c; ctx.fillText(tx.txt, tx.x, tx.y);
    }
    ctx.globalAlpha = 1;

    // screen-space overlays
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (this.joy) {
      const j = this.joy;
      ctx.fillStyle = '#ffffff14'; ctx.strokeStyle = '#ffffff40'; ctx.lineWidth = 2;
      circle(ctx, j.ox, j.oy, 56); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffffff55'; circle(ctx, j.x, j.y, 24); ctx.fill();
    }
    if (this.player.flash > 0) {
      ctx.fillStyle = `rgba(255,0,0,${this.player.flash * 0.6})`;
      ctx.fillRect(0, 0, this.vw, this.vh);
    }
  }

  drawFloor(ctx) {
    const col = ROOM_THEMES[(this.run.room - 1) % ROOM_THEMES.length];
    ctx.fillStyle = col; ctx.fillRect(0, 0, this.W, this.H);
    ctx.strokeStyle = '#ffffff08'; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= this.W; x += 64) { ctx.moveTo(x, 0); ctx.lineTo(x, this.H); }
    for (let y = 0; y <= this.H; y += 64) { ctx.moveTo(0, y); ctx.lineTo(this.W, y); }
    ctx.stroke();
    ctx.strokeStyle = this.run.room === BOSS_ROOM ? '#ff6a2a88' : '#6fa4ff55'; ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, this.W - 4, this.H - 4);
  }

  drawEnemy(ctx, e) {
    const a = e.dead ? Math.max(0, e.deathT / 0.25) : 1;
    ctx.globalAlpha = a;
    const frozen = e.frozen > 0, stun = e.stun > 0;
    let c = e.flash > 0 ? '#ffffff' : e.color;
    if (e.boss) {
      const g = ctx.createRadialGradient(e.x, e.y, 4, e.x, e.y, e.r * 1.6);
      g.addColorStop(0, '#ffcf6b'); g.addColorStop(0.5, e.flash > 0 ? '#fff' : '#ff6a2a'); g.addColorStop(1, '#ff6a2a00');
      ctx.fillStyle = g; circle(ctx, e.x, e.y, e.r * 1.6); ctx.fill();
      ctx.fillStyle = e.flash > 0 ? '#fff' : '#5a1a0a'; circle(ctx, e.x, e.y, e.r); ctx.fill();
      ctx.strokeStyle = '#ffb13d'; ctx.lineWidth = 3; circle(ctx, e.x, e.y, e.r); ctx.stroke();
      // eyes
      ctx.fillStyle = '#ffe28a';
      circle(ctx, e.x - 12, e.y - 8, 5); ctx.fill(); circle(ctx, e.x + 12, e.y - 8, 5); ctx.fill();
      // horns
      ctx.fillStyle = '#2a0a04';
      ctx.beginPath(); ctx.moveTo(e.x - 26, e.y - 30); ctx.lineTo(e.x - 40, e.y - 62); ctx.lineTo(e.x - 14, e.y - 38); ctx.fill();
      ctx.beginPath(); ctx.moveTo(e.x + 26, e.y - 30); ctx.lineTo(e.x + 40, e.y - 62); ctx.lineTo(e.x + 14, e.y - 38); ctx.fill();
      ctx.globalAlpha = 1;
      return;
    }
    if (e.elite) { ctx.strokeStyle = '#ffcc4d'; ctx.lineWidth = 3; circle(ctx, e.x, e.y, e.r + 4); ctx.stroke(); }
    ctx.fillStyle = c;
    if (e.type === 'imp') {
      ctx.beginPath(); ctx.moveTo(e.x, e.y - e.r * 1.3); ctx.lineTo(e.x + e.r, e.y + e.r * 0.8); ctx.lineTo(e.x - e.r, e.y + e.r * 0.8); ctx.closePath(); ctx.fill();
    } else if (e.type === 'brute') {
      roundRect(ctx, e.x - e.r, e.y - e.r, e.r * 2, e.r * 2, 6); ctx.fill();
    } else if (e.type === 'archer') {
      ctx.beginPath();
      for (let i = 0; i < 4; i++) { const an = i * Math.PI / 2; ctx.lineTo(e.x + Math.cos(an) * e.r * 1.2, e.y + Math.sin(an) * e.r * 1.2); }
      ctx.closePath(); ctx.fill();
      if (e.cast > 0) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; circle(ctx, e.x, e.y, e.r + 6); ctx.stroke(); }
    } else { circle(ctx, e.x, e.y, e.r); ctx.fill(); }
    // eyes
    ctx.fillStyle = '#0008';
    circle(ctx, e.x - e.r * 0.35, e.y - e.r * 0.15, e.r * 0.16); ctx.fill();
    circle(ctx, e.x + e.r * 0.35, e.y - e.r * 0.15, e.r * 0.16); ctx.fill();
    if (frozen) { ctx.fillStyle = '#bfefff88'; ctx.strokeStyle = '#e8f8ff'; ctx.lineWidth = 2; roundRect(ctx, e.x - e.r - 4, e.y - e.r - 4, e.r * 2 + 8, e.r * 2 + 8, 4); ctx.fill(); ctx.stroke(); }
    if (stun) { ctx.fillStyle = '#ffd24d'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('★ ★', e.x, e.y - e.r - 10); }
    if (e.chill > 0) { ctx.fillStyle = '#a98bff'; for (let i = 0; i < e.chill; i++) { circle(ctx, e.x - 10 + i * 5, e.y + e.r + 6, 2); ctx.fill(); } }
    if (e.slowMul < 1) { ctx.strokeStyle = '#9fe3ff88'; ctx.lineWidth = 1.5; circle(ctx, e.x, e.y, e.r + 2); ctx.stroke(); }
    // hp bar
    if (e.hp < e.maxHp && !e.dead) {
      const w = e.r * 2;
      ctx.fillStyle = '#000a'; ctx.fillRect(e.x - w / 2, e.y - e.r - 8, w, 4);
      ctx.fillStyle = e.elite ? '#ffcc4d' : '#ff5a5a'; ctx.fillRect(e.x - w / 2, e.y - e.r - 8, w * Math.max(0, e.hp / e.maxHp), 4);
    }
    ctx.globalAlpha = 1;
  }

  drawPlayer(ctx) {
    const p = this.player;
    if (this.state === 'dead') return;
    const t = this.time;
    ctx.globalAlpha = p.invis > 0 ? 0.35 : (p.iframes > 0 && p.dashT <= 0 && Math.floor(t * 20) % 2 ? 0.6 : 1);
    // shadow
    ctx.fillStyle = '#0006'; ctx.beginPath(); ctx.ellipse(p.x, p.y + 12, 13, 5, 0, 0, TAU); ctx.fill();
    // robe
    ctx.fillStyle = '#2f6fe0';
    ctx.beginPath(); ctx.moveTo(p.x - 13, p.y + 12); ctx.lineTo(p.x + 13, p.y + 12); ctx.lineTo(p.x + 7, p.y - 6); ctx.lineTo(p.x - 7, p.y - 6); ctx.closePath(); ctx.fill();
    // head
    ctx.fillStyle = '#f2d6b8'; circle(ctx, p.x, p.y - 9, 6); ctx.fill();
    // hat
    ctx.fillStyle = '#1f4fb8';
    ctx.beginPath(); ctx.moveTo(p.x - 11, p.y - 11); ctx.lineTo(p.x + 11, p.y - 11); ctx.lineTo(p.x + 3 + p.face.x * 4, p.y - 32); ctx.closePath(); ctx.fill();
    // staff orb
    const ox = p.x + p.face.x * 14 + 8, oy = p.y + p.face.y * 6 - 6;
    ctx.strokeStyle = '#8a6a44'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ox - 2, oy + 20); ctx.stroke();
    ctx.fillStyle = '#9fe8ff'; ctx.shadowColor = '#9fe8ff'; ctx.shadowBlur = 12; circle(ctx, ox, oy, 4); ctx.fill(); ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
    if (p.tomb) {
      ctx.fillStyle = '#bfefff99'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
      roundRect(ctx, p.x - 18, p.y - 36, 36, 52, 6); ctx.fill(); ctx.stroke();
    }
    if (p.shield > 0 || p.bshield > 0) {
      ctx.strokeStyle = '#cfe9ffcc'; ctx.lineWidth = 3; ctx.fillStyle = '#cfe9ff22';
      circle(ctx, p.x, p.y - 6, 24); ctx.fill(); ctx.stroke();
    }
    if (this.run.bloodfrost) { ctx.fillStyle = '#ff4d6d'; circle(ctx, p.x + 14, p.y - 26, 3); ctx.fill(); }
  }
}

function circle(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, Math.max(0, r), 0, TAU); }
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
