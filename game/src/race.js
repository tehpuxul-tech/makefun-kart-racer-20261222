// race.js — race state and simulation: eight karts on a grid, arcade kart
// physics with drift, AI rivals that drive the circuit, pick-up item boxes
// (boost mushroom, shield, banana, homing shell), laps, positions, finish.

import { SAMPLE_COUNT, TRACK_HALF_WIDTH, buildTrack, buildScenery, pointAt, nearestSample } from './track.js';

export const TOTAL_LAPS = 3;
export const ITEM_KINDS = ['mushroom', 'shield', 'banana', 'shell'];
export const ITEM_LABEL = { mushroom: 'BOOST', shield: 'SHIELD', banana: 'BANANA', shell: 'SHELL' };

const RACERS = [
  { name: 'YOU',    body: '#e63b2e', suit: '#ffd23e', skill: 1.0 },
  { name: 'MANGO',  body: '#ff8c1a', suit: '#2e7de6', skill: 0.985 },
  { name: 'PIPER',  body: '#2e7de6', suit: '#ffffff', skill: 0.975 },
  { name: 'COCO',   body: '#8b4de6', suit: '#ffd23e', skill: 0.965 },
  { name: 'BRUNO',  body: '#37b24d', suit: '#e63b2e', skill: 0.955 },
  { name: 'ZELDA',  body: '#f06595', suit: '#1864ab', skill: 0.945 },
  { name: 'OTTO',   body: '#fab005', suit: '#343a40', skill: 0.935 },
  { name: 'NINA',   body: '#12b5a5', suit: '#e63b2e', skill: 0.925 },
];

// Item box rows: sample index + lane offsets across the asphalt.
const ITEM_ROWS = [70, 185, 300, 415, 505, 590];
const BOOST_PADS = [128, 368, 588];

let seed = 987654321;
export function setSeed(s) { seed = s >>> 0 || 1; }
function rand() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }

export function createRace() {
  const track = buildTrack();
  const race = {
    track,
    scenery: buildScenery(track),
    phase: 'title',            // title -> countdown -> racing -> finished
    countdown: 3.999,
    time: 0,
    message: '',
    messageUntil: 0,
    karts: [],
    itemBoxes: [],
    bananas: [],
    shells: [],
    particles: [],
    results: [],
    playerFinishPlace: 0,
  };
  resetRace(race);
  return race;
}

export function resetRace(race) {
  race.phase = 'title';
  race.countdown = 3.999;
  race.time = 0;
  race.message = '';
  race.results = [];
  race.playerFinishPlace = 0;
  race.bananas = [];
  race.shells = [];
  race.particles = [];
  race.karts = RACERS.map((r, i) => {
    // Two-wide starting grid behind the line (sample 0): pole on the left.
    const row = Math.floor(i / 2);
    const lane = i % 2 === 0 ? -42 : 42;
    const startIndex = -14 - row * 11;
    const p = pointAt(race.track, startIndex, lane);
    return {
      ...r, id: i, isPlayer: i === 0,
      x: p.x, y: p.y, angle: p.angle, vx: 0, vy: 0,
      sample: ((Math.round(startIndex) % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT,
      progress: startIndex,          // unwrapped sample progress; 0 = start line
      lap: 1, lapStart: 0, bestLap: 0, lastLap: 0,
      item: null, itemCooldown: 0,
      boostUntil: 0, shieldUntil: 0, spinUntil: 0, padUntil: 0,
      drift: 0, offTrack: false, finished: false, finishTime: 0, place: i + 1,
      laneSeed: rand() * Math.PI * 2, aiItemTimer: 2 + rand() * 4,
      speedKmh: 0, wheelSpin: 0,
    };
  });
  race.itemBoxes = [];
  for (const row of ITEM_ROWS) {
    for (const lane of [-58, 0, 58]) {
      const p = pointAt(race.track, row, lane);
      race.itemBoxes.push({ x: p.x, y: p.y, sample: row, lane, active: true, respawnAt: 0, bob: rand() * 6.28 });
    }
  }
  race.boostPads = BOOST_PADS.map((idx) => {
    const p = pointAt(race.track, idx, 0);
    return { x: p.x, y: p.y, angle: p.angle, sample: idx };
  });
  updatePlaces(race);
}

export function startCountdown(race) {
  if (race.phase !== 'title') return;
  race.phase = 'countdown';
  race.countdown = 3.999;
}

function updatePlaces(race) {
  const order = [...race.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  order.forEach((k, i) => { k.place = i + 1; });
  race.order = order;
}

function angleDelta(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// One simulation step. `input` is the player's controls:
// { throttle, brake, steer (-1..1), drift, useItem }.
export function stepRace(race, dt, input) {
  if (race.phase === 'countdown') {
    race.countdown -= dt;
    if (race.countdown <= 0) {
      race.phase = 'racing';
      race.message = 'GO!';
      race.messageUntil = race.time + 1.1;
      for (const k of race.karts) k.lapStart = 0;
    }
    return;
  }
  if (race.phase !== 'racing' && race.phase !== 'finished') return;
  race.time += dt;

  for (const kart of race.karts) {
    const controls = kart.isPlayer && race.phase === 'racing'
      ? input
      : aiControls(race, kart, dt);
    driveKart(race, kart, dt, controls);
    if (controls.useItem) useItem(race, kart);
    collectItems(race, kart);
  }
  stepShells(race, dt);
  stepBananas(race);
  collideKarts(race);
  for (const box of race.itemBoxes) {
    if (!box.active && race.time >= box.respawnAt) box.active = true;
  }
  race.particles = race.particles.filter((p) => (p.life -= dt) > 0);
  for (const p of race.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.92; p.vy *= 0.92; }
  updatePlaces(race);
}

function driveKart(race, kart, dt, c) {
  const now = race.time;
  const spinning = now < kart.spinUntil;
  const boosting = now < kart.boostUntil || now < kart.padUntil;
  const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
  let forwardSpeed = kart.vx * fx + kart.vy * fy;
  let lateralSpeed = -kart.vx * fy + kart.vy * fx;

  const near = nearestSample(race.track, kart.x, kart.y, kart.sample);
  kart.offTrack = Math.abs(near.lateral) > TRACK_HALF_WIDTH - 6;

  // Steering: sharper at speed, much sharper while drifting.
  const speedFactor = Math.min(1, Math.abs(forwardSpeed) / 190);
  const steerRate = (c.drift && Math.abs(forwardSpeed) > 120 ? 3.4 : 2.25) * speedFactor;
  if (!spinning) kart.angle += c.steer * steerRate * dt * (forwardSpeed < 0 ? -1 : 1);
  if (spinning) kart.angle += 9 * dt;

  const topSpeed = (kart.isPlayer ? 430 : 430 * kart.skill * (kart.rubberBand || 1)) * (boosting ? 1.42 : 1) * (kart.offTrack ? 0.52 : 1);
  if (!spinning && c.throttle) {
    forwardSpeed += (boosting ? 560 : kart.isPlayer ? 330 : 358) * dt;
  }
  if (!spinning && c.brake) {
    forwardSpeed -= (forwardSpeed > 30 ? 520 : 190) * dt;
  }
  // Rolling drag pulls speed toward the cap; grass drags much harder.
  const drag = kart.offTrack ? 1.5 : 0.32;
  forwardSpeed -= forwardSpeed * drag * dt * (Math.abs(forwardSpeed) > topSpeed ? 2.6 : 1);
  if (forwardSpeed > topSpeed) forwardSpeed = Math.max(topSpeed, forwardSpeed - 620 * dt);
  if (forwardSpeed < -130) forwardSpeed = -130;

  // Grip: lateral velocity bleeds off fast, slowly while drifting — that gap
  // is what makes the kart slide and then slingshot out of a drift.
  const grip = c.drift && Math.abs(forwardSpeed) > 120 ? 2.1 : 9.5;
  lateralSpeed *= Math.exp(-grip * dt);
  kart.drift = Math.abs(lateralSpeed) > 68 ? Math.sign(lateralSpeed) : 0;

  const nfx = Math.cos(kart.angle), nfy = Math.sin(kart.angle);
  kart.vx = nfx * forwardSpeed - nfy * lateralSpeed;
  kart.vy = nfy * forwardSpeed + nfx * lateralSpeed;
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  kart.speedKmh = Math.round(Math.abs(forwardSpeed) * 0.42);
  kart.wheelSpin += forwardSpeed * dt * 0.09;

  // Drift smoke / boost flames / grass spray.
  if (Math.abs(lateralSpeed) > 110 && !kart.offTrack) spawnParticle(race, kart, 'smoke');
  if (boosting && forwardSpeed > 200) spawnParticle(race, kart, 'flame');
  if (kart.offTrack && Math.abs(forwardSpeed) > 90) spawnParticle(race, kart, 'grass');

  // Progress: unwrap the nearest-sample movement into a running total.
  const after = nearestSample(race.track, kart.x, kart.y, kart.sample);
  let delta = after.index - kart.sample;
  if (delta > SAMPLE_COUNT / 2) delta -= SAMPLE_COUNT;
  if (delta < -SAMPLE_COUNT / 2) delta += SAMPLE_COUNT;
  // Project the leftover offset along the tangent for sub-sample smoothness.
  const s = race.track.samples[after.index];
  const along = ((kart.x - s.x) * s.tx + (kart.y - s.y) * s.ty) / race.track.sampleSpacing;
  kart.progress += delta;
  kart.sample = after.index;
  kart.progressFrac = kart.progress + Math.max(-0.5, Math.min(0.5, along));

  const newLap = Math.floor(Math.max(0, kart.progress) / SAMPLE_COUNT) + 1;
  if (newLap > kart.lap && !kart.finished) {
    kart.lastLap = now - kart.lapStart;
    if (!kart.bestLap || kart.lastLap < kart.bestLap) kart.bestLap = kart.lastLap;
    kart.lapStart = now;
    kart.lap = newLap;
    if (kart.isPlayer && newLap === TOTAL_LAPS) {
      race.message = 'FINAL LAP!';
      race.messageUntil = now + 1.6;
    }
  }
  if (!kart.finished && kart.progress >= TOTAL_LAPS * SAMPLE_COUNT) {
    kart.finished = true;
    kart.finishTime = now;
    race.results.push(kart);
    if (kart.isPlayer) {
      race.playerFinishPlace = race.results.length;
      race.phase = 'finished';
      race.message = race.playerFinishPlace === 1 ? 'YOU WIN!' : 'FINISH!';
      race.messageUntil = now + 3;
    }
  }
  // Boost pads.
  for (const pad of race.boostPads) {
    const d2 = (kart.x - pad.x) ** 2 + (kart.y - pad.y) ** 2;
    if (d2 < 62 * 62 && now >= kart.padUntil) kart.padUntil = now + 0.85;
  }
}

function aiControls(race, kart, dt) {
  const c = { throttle: true, brake: false, steer: 0, drift: false, useItem: false };
  if (kart.finished) { c.throttle = race.time % 2 < 1.4; }
  // Aim at a point up the road, weaving between lanes on a personal rhythm.
  const speed = Math.hypot(kart.vx, kart.vy);
  const lookAhead = 26 + speed * 0.085;
  const laneWave = Math.sin(race.time * 0.35 + kart.laneSeed) * 46;
  const target = pointAt(race.track, kart.sample + lookAhead, laneWave);
  const desired = Math.atan2(target.y - kart.y, target.x - kart.x);
  const err = angleDelta(desired, kart.angle);
  c.steer = Math.max(-1, Math.min(1, err * 2.4));
  c.drift = Math.abs(err) > 0.62 && speed > 250;
  // Brake for curvature ahead, scaled by skill; ease off if badly off line.
  const curveAhead = race.track.samples[(kart.sample + 30) % SAMPLE_COUNT].curve;
  const cornerSpeed = 430 * kart.skill * Math.max(0.55, 1.28 - curveAhead * 0.92);
  if (speed > cornerSpeed + 42) { c.throttle = false; c.brake = speed > cornerSpeed + 135; }
  if (kart.offTrack) c.throttle = true;
  // Mild rubber-banding keeps the pack honest but beatable.
  const player = race.karts[0];
  const gap = (kart.progress - player.progress) / SAMPLE_COUNT;
  kart.rubberBand = gap > 0.22 ? 0.95 : gap < -0.18 ? 1.07 : 1;
  if (kart.rubberBand < 1 && speed > 380) c.throttle = false;
  // Use held items after a personal delay.
  if (kart.item && race.phase === 'racing') {
    kart.aiItemTimer -= dt;
    if (kart.aiItemTimer <= 0) { c.useItem = true; kart.aiItemTimer = 2.5 + rand() * 4; }
  }
  return c;
}

function collectItems(race, kart) {
  if (kart.item || race.time < kart.itemCooldown) return;
  for (const box of race.itemBoxes) {
    if (!box.active) continue;
    const d2 = (kart.x - box.x) ** 2 + (kart.y - box.y) ** 2;
    if (d2 < 46 * 46) {
      box.active = false;
      box.respawnAt = race.time + 6;
      // Trailing karts draw stronger items, leaders draw bananas.
      const roll = rand();
      kart.item = kart.place <= 2
        ? (roll < 0.45 ? 'banana' : roll < 0.75 ? 'shield' : 'mushroom')
        : (roll < 0.4 ? 'mushroom' : roll < 0.65 ? 'shell' : roll < 0.85 ? 'shield' : 'banana');
      kart.aiItemTimer = 1.2 + rand() * 3.5;
      if (kart.isPlayer) {
        race.message = ITEM_LABEL[kart.item] + '!';
        race.messageUntil = race.time + 1.0;
      }
      spawnBurst(race, box.x, box.y, '#ffd23e');
      return;
    }
  }
}

export function useItem(race, kart) {
  if (!kart.item || race.phase !== 'racing') return;
  const item = kart.item;
  kart.item = null;
  kart.itemCooldown = race.time + 0.4;
  if (item === 'mushroom') {
    kart.boostUntil = race.time + 1.7;
  } else if (item === 'shield') {
    kart.shieldUntil = race.time + 7;
  } else if (item === 'banana') {
    const bx = kart.x - Math.cos(kart.angle) * 52;
    const by = kart.y - Math.sin(kart.angle) * 52;
    race.bananas.push({ x: bx, y: by, owner: kart.id, born: race.time });
  } else if (item === 'shell') {
    race.shells.push({
      x: kart.x + Math.cos(kart.angle) * 48, y: kart.y + Math.sin(kart.angle) * 48,
      angle: kart.angle, speed: 640, owner: kart.id, life: 6,
    });
  }
}

function hitKart(race, kart, source) {
  if (race.time < kart.shieldUntil) {
    kart.shieldUntil = 0;
    spawnBurst(race, kart.x, kart.y, '#4dabf7');
    if (kart.isPlayer) { race.message = 'SHIELD SAVED YOU!'; race.messageUntil = race.time + 1.2; }
    return;
  }
  kart.spinUntil = race.time + 1.25;
  kart.vx *= 0.25; kart.vy *= 0.25;
  spawnBurst(race, kart.x, kart.y, '#ffe066');
  if (kart.isPlayer) { race.message = source === 'banana' ? 'BANANA SLIP!' : 'SHELL HIT!'; race.messageUntil = race.time + 1.2; }
}

function stepShells(race, dt) {
  for (const shell of race.shells) {
    shell.life -= dt;
    // Gentle homing toward the nearest rival ahead of the owner.
    let target = null, best = Infinity;
    for (const k of race.karts) {
      if (k.id === shell.owner || k.finished) continue;
      const d = Math.hypot(k.x - shell.x, k.y - shell.y);
      if (d < best) { best = d; target = k; }
    }
    if (target && best < 520) {
      const desired = Math.atan2(target.y - shell.y, target.x - shell.x);
      shell.angle += Math.max(-2.6 * dt, Math.min(2.6 * dt, angleDelta(desired, shell.angle)));
    }
    shell.x += Math.cos(shell.angle) * shell.speed * dt;
    shell.y += Math.sin(shell.angle) * shell.speed * dt;
    if (target && best < 40) { hitKart(race, target, 'shell'); shell.life = 0; }
    if (Math.random() < 0.7) race.particles.push({ x: shell.x, y: shell.y, vx: 0, vy: 0, life: 0.3, kind: 'spark', size: 5 });
  }
  race.shells = race.shells.filter((s) => s.life > 0);
}

function stepBananas(race) {
  race.bananas = race.bananas.filter((banana) => {
    for (const k of race.karts) {
      if (k.id === banana.owner && race.time - banana.born < 1.2) continue;
      if (Math.hypot(k.x - banana.x, k.y - banana.y) < 34 && race.time >= k.spinUntil) {
        hitKart(race, k, 'banana');
        return false;
      }
    }
    return true;
  });
}

function collideKarts(race) {
  for (let i = 0; i < race.karts.length; i++) {
    for (let j = i + 1; j < race.karts.length; j++) {
      const a = race.karts[i], b = race.karts[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 0 && d < 52) {
        const push = (52 - d) / 2;
        const ux = dx / d, uy = dy / d;
        a.x -= ux * push; a.y -= uy * push;
        b.x += ux * push; b.y += uy * push;
        const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
        if (rel < 0) {
          a.vx += ux * rel * 0.55; a.vy += uy * rel * 0.55;
          b.vx -= ux * rel * 0.55; b.vy -= uy * rel * 0.55;
        }
      }
    }
  }
}

function spawnParticle(race, kart, kind) {
  const back = 30;
  race.particles.push({
    x: kart.x - Math.cos(kart.angle) * back + (Math.random() - 0.5) * 22,
    y: kart.y - Math.sin(kart.angle) * back + (Math.random() - 0.5) * 22,
    vx: -kart.vx * 0.12 + (Math.random() - 0.5) * 40,
    vy: -kart.vy * 0.12 + (Math.random() - 0.5) * 40,
    life: kind === 'flame' ? 0.28 : 0.55, kind, size: kind === 'flame' ? 13 : 10,
  });
  if (race.particles.length > 420) race.particles.splice(0, race.particles.length - 420);
}

function spawnBurst(race, x, y, color) {
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    race.particles.push({ x, y, vx: Math.cos(a) * 130, vy: Math.sin(a) * 130, life: 0.45, kind: 'burst', color, size: 6 });
  }
}

export function formatTime(seconds) {
  if (!seconds && seconds !== 0) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
