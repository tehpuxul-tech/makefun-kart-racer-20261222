// main.js — boot, keyboard input, the fixed-step game loop, engine sound,
// and staged screenshot scenes (?shot=grid|race|items|finish) that place the
// real simulation into photogenic race moments for the entry screenshots.

import { createRace, resetRace, startCountdown, stepRace, setSeed, TOTAL_LAPS } from './race.js';
import { drawRace } from './render.js';
import { SAMPLE_COUNT, pointAt } from './track.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
setSeed(parseInt(params.get('seed') || '20261222', 10));

const race = createRace();
const camera = { x: race.karts[0].x, y: race.karts[0].y, zoom: 0.92 };
const keys = new Set();
let itemQueued = false;

addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  if (e.repeat) return;
  keys.add(k);
  if (k === ' ' || k === 'e') itemQueued = true;
  if (k === 'enter') {
    if (race.phase === 'title') { startCountdown(race); beep(440, 0.12); }
    else if (race.phase === 'finished') restart();
  }
  if (k === 'r' && race.phase !== 'title') restart();
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
canvas.addEventListener('pointerdown', () => {
  if (race.phase === 'title') startCountdown(race);
  else if (race.phase === 'finished') restart();
  else itemQueued = true;
});

function restart() {
  resetRace(race);
  startCountdown(race);
  camera.x = race.karts[0].x;
  camera.y = race.karts[0].y;
}

function readInput() {
  const steer = (keys.has('arrowleft') || keys.has('a') ? -1 : 0)
              + (keys.has('arrowright') || keys.has('d') ? 1 : 0);
  const input = {
    throttle: keys.has('arrowup') || keys.has('w'),
    brake: keys.has('arrowdown') || keys.has('s'),
    steer,
    drift: keys.has('shift'),
    useItem: itemQueued,
  };
  itemQueued = false;
  return input;
}

// Tiny WebAudio engine hum + countdown beeps; starts on first interaction.
let audio = null, engineOsc = null, engineGain = null;
function ensureAudio() {
  if (audio || params.has('shot')) return;
  try {
    audio = new (window.AudioContext || window.webkitAudioContext)();
    engineOsc = audio.createOscillator();
    engineGain = audio.createGain();
    engineOsc.type = 'sawtooth';
    engineGain.gain.value = 0;
    const filter = audio.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    engineOsc.connect(filter).connect(engineGain).connect(audio.destination);
    engineOsc.start();
  } catch { audio = null; }
}
function beep(freq, dur) {
  ensureAudio();
  if (!audio) return;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.12, audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + dur);
  osc.connect(gain).connect(audio.destination);
  osc.start();
  osc.stop(audio.currentTime + dur);
}
addEventListener('keydown', ensureAudio, { once: true });
addEventListener('pointerdown', ensureAudio, { once: true });

let lastCountdownSecond = 4;
let last = performance.now();
let accumulator = 0;
const STEP = 1 / 120;

function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (params.has('shot')) dt = 0; // staged scenes hold still for the camera
  accumulator += dt;
  while (accumulator >= STEP) {
    const before = race.phase;
    stepRace(race, STEP, readInput());
    if (race.phase === 'countdown') {
      const second = Math.ceil(race.countdown);
      if (second !== lastCountdownSecond && second >= 1) { lastCountdownSecond = second; beep(440, 0.14); }
    }
    if (before === 'countdown' && race.phase === 'racing') { beep(880, 0.35); lastCountdownSecond = 4; }
    accumulator -= STEP;
  }
  // Zoom out a touch on the grid, settle in for racing.
  if (!params.has('shot')) {
    const targetZoom = race.phase === 'title' || race.phase === 'countdown' ? 0.78 : 0.92;
    camera.zoom += (targetZoom - camera.zoom) * 0.04;
  }
  if (engineOsc && audio) {
    const speed = race.karts[0].speedKmh;
    engineOsc.frequency.value = 55 + speed * 1.15;
    engineGain.gain.value = race.phase === 'racing' ? 0.035 : 0.012;
  }
  drawRace(ctx, race, camera);
}

// ---- staged screenshot scenes (real simulation state, held still) ----

function placeKart(kart, sampleIndex, lane, speed) {
  const p = pointAt(race.track, sampleIndex, lane);
  kart.x = p.x; kart.y = p.y; kart.angle = p.angle;
  kart.vx = Math.cos(p.angle) * speed;
  kart.vy = Math.sin(p.angle) * speed;
  kart.sample = ((Math.round(sampleIndex) % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT;
  kart.progress = sampleIndex;
  kart.speedKmh = Math.round(speed * 0.42);
}

function stageShot(name) {
  race.frozenCamera = true;
  race.phase = 'racing';
  race.time = 74.2;
  if (name === 'grid') {
    race.phase = 'countdown';
    race.countdown = 2.4;
    race.time = 0;
    camera.zoom = 0.7;
    camera.x = race.karts[3].x - 150;
    camera.y = race.karts[3].y - 30;
  } else if (name === 'race') {
    // Lap 2, running second through the eastern bowl, boost lit, pack close.
    const base = SAMPLE_COUNT + 96;
    const lanes = [-30, 34, -52, 8, 58, -8, 44, -64];
    const gaps = [0, 17, -15, -34, -52, -70, -88, -106];
    race.karts.forEach((k, i) => {
      placeKart(k, base + gaps[i], lanes[i], 405 - i * 6);
      k.lap = 2; k.lapStart = 41.5; k.bestLap = 36.8;
    });
    race.karts[0].item = 'shell';
    race.karts[0].boostUntil = race.time + 1.2;
    race.karts[2].item = 'mushroom';
    race.message = 'CHASE MANGO!';
    race.messageUntil = race.time + 2;
    camera.zoom = 0.92;
    camera.x = race.karts[0].x + 60;
    camera.y = race.karts[0].y;
  } else if (name === 'items') {
    // Approaching an item-box row on lap 2 with a shield up and a banana out.
    const base = SAMPLE_COUNT + 268;
    const lanes = [0, -44, 48, -20, 30, -62, 62, 12];
    const gaps = [0, 26, -18, -40, -63, -85, -104, -124];
    race.karts.forEach((k, i) => {
      placeKart(k, base + gaps[i], lanes[i], 388 - i * 5);
      k.lap = 2; k.lapStart = 44.1; k.bestLap = 37.4;
    });
    race.karts[0].item = 'mushroom';
    race.karts[0].shieldUntil = race.time + 5;
    const bp = pointAt(race.track, base - 9, -34);
    race.bananas.push({ x: bp.x, y: bp.y, owner: 2, born: race.time - 3 });
    const sp = pointAt(race.track, base + 15, 20);
    race.shells.push({ x: sp.x, y: sp.y, angle: sp.angle, speed: 640, owner: 0, life: 5 });
    race.message = 'ITEM BOXES AHEAD!';
    race.messageUntil = race.time + 2;
    camera.zoom = 0.9;
    camera.x = race.karts[0].x + 90;
    camera.y = race.karts[0].y - 10;
  } else if (name === 'finish') {
    // Crossing the line first at the end of lap 3, results on screen.
    const base = TOTAL_LAPS * SAMPLE_COUNT + 6;
    const lanes = [-24, 38, -54, 6, 60, -10, 46, -66];
    const gaps = [0, -22, -47, -71, -96, -118, -139, -160];
    race.karts.forEach((k, i) => {
      placeKart(k, base + gaps[i], lanes[i], 398 - i * 7);
      k.lap = TOTAL_LAPS; k.bestLap = 35.9 + i * 0.8;
    });
    const player = race.karts[0];
    player.finished = true;
    player.finishTime = 108.4;
    race.results = [player];
    race.playerFinishPlace = 1;
    race.phase = 'finished';
    race.time = 108.4;
    camera.zoom = 0.85;
    camera.x = player.x + 520;
    camera.y = player.y;
  }
  // One frozen step so places/standings settle without moving anyone.
  stepRace(race, 0.0001, { throttle: false, brake: false, steer: 0, drift: false, useItem: false });
  if (name === 'finish') { race.phase = 'finished'; race.playerFinishPlace = 1; }
  if (name === 'grid') race.phase = 'countdown';
}

const shot = params.get('shot');
if (shot) stageShot(shot);

// Exposed for automated play-testing.
window.__kartGame = { race, startCountdown, resetRace, stepRace, camera };

requestAnimationFrame(frame);
