// render.js — all drawing: the Tropic Bay circuit from a follow camera,
// karts with drivers, item boxes, scenery, HUD (lap, position, item, speed,
// minimap, standings), countdown, title and results screens.

import { SAMPLE_COUNT, TRACK_HALF_WIDTH, pointAt } from './track.js';
import { TOTAL_LAPS, ITEM_LABEL, formatTime } from './race.js';

const VIEW_W = 1280, VIEW_H = 720;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, alpha = 0.72) {
  ctx.fillStyle = `rgba(10, 26, 38, ${alpha})`;
  roundRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, str, x, y, size, color = '#fff', align = 'left', weight = 800, italic = false) {
  ctx.font = `${italic ? 'italic ' : ''}${weight} ${size}px "Segoe UI", system-ui, Arial, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillText(str, x + 2, y + 2);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

export function drawRace(ctx, race, camera) {
  const player = race.karts[0];
  ctx.save();
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  // Camera: follow the player, look slightly ahead of travel.
  const lookX = player.x + player.vx * 0.32;
  const lookY = player.y + player.vy * 0.32;
  if (!race.frozenCamera) {
    camera.x += (lookX - camera.x) * 0.12;
    camera.y += (lookY - camera.y) * 0.12;
  }
  const zoom = camera.zoom;
  ctx.translate(VIEW_W / 2, VIEW_H / 2);
  ctx.scale(zoom, zoom);
  ctx.translate(-camera.x, -camera.y);

  drawGround(ctx, race, camera, zoom);
  drawTrack(ctx, race);
  drawStartLine(ctx, race);
  drawBoostPads(ctx, race);
  drawItemBoxes(ctx, race);
  drawBananas(ctx, race);
  const drawables = [
    ...race.scenery.map((s) => ({ y: s.y, draw: () => drawScenery(ctx, s) })),
    ...race.karts.map((k) => ({ y: k.y + 14, draw: () => drawKart(ctx, race, k) })),
  ].sort((a, b) => a.y - b.y);
  for (const d of drawables) d.draw();
  drawShells(ctx, race);
  drawParticles(ctx, race);
  drawGantry(ctx, race);
  ctx.restore();

  drawHud(ctx, race);
  if (race.phase === 'title') drawTitle(ctx, race);
  if (race.phase === 'countdown') drawCountdown(ctx, race);
  if (race.phase === 'finished') drawResults(ctx, race);
  if (race.message && race.time < race.messageUntil && race.phase !== 'title') {
    const pop = 1 + Math.max(0, (race.messageUntil - race.time - 0.85)) * 0.9;
    text(ctx, race.message, VIEW_W / 2, 150, Math.round(64 * Math.min(1.35, pop)), '#ffd23e', 'center', 900, true);
  }
}

function drawGround(ctx, race, camera, zoom) {
  const halfW = VIEW_W / zoom / 2 + 80, halfH = VIEW_H / zoom / 2 + 80;
  const x0 = camera.x - halfW, y0 = camera.y - halfH;
  ctx.fillStyle = '#57a047';
  ctx.fillRect(x0, y0, halfW * 2, halfH * 2);
  // Mowing stripes.
  ctx.fillStyle = 'rgba(255,255,255,0.055)';
  const stripe = 150;
  for (let x = Math.floor(x0 / stripe) * stripe; x < x0 + halfW * 2; x += stripe * 2) {
    ctx.fillRect(x, y0, stripe, halfH * 2);
  }
  // Infield lake with a sandy shore.
  ctx.fillStyle = '#e8d28a';
  ctx.beginPath(); ctx.ellipse(-60, 60, 430, 265, -0.12, 0, Math.PI * 2); ctx.fill();
  const lake = ctx.createRadialGradient(-160, -10, 60, -60, 60, 430);
  lake.addColorStop(0, '#5fd4e6'); lake.addColorStop(1, '#1b8fb8');
  ctx.fillStyle = lake;
  ctx.beginPath(); ctx.ellipse(-60, 60, 392, 232, -0.12, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.ellipse(-60, 60, 120 + i * 62, 66 + i * 38, -0.12, 0.4 + i, 2.1 + i);
    ctx.stroke();
  }
  // Beach strip along the south shore.
  ctx.fillStyle = '#f0dc9c';
  ctx.beginPath(); ctx.ellipse(240, 920, 1250, 210, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2aa7c9';
  ctx.beginPath(); ctx.ellipse(240, 1010, 1300, 200, 0, 0, Math.PI * 2); ctx.fill();
}

function trackPath(ctx, race) {
  const samples = race.track.samples;
  ctx.beginPath();
  ctx.moveTo(samples[0].x, samples[0].y);
  for (let i = 1; i < SAMPLE_COUNT; i++) ctx.lineTo(samples[i].x, samples[i].y);
  ctx.closePath();
}

function drawTrack(ctx, race) {
  ctx.lineJoin = 'round';
  // Kerbs: red base with white dashes over it.
  trackPath(ctx, race);
  ctx.strokeStyle = '#d63a2f';
  ctx.lineWidth = TRACK_HALF_WIDTH * 2 + 26;
  ctx.stroke();
  trackPath(ctx, race);
  ctx.strokeStyle = '#f4f1e8';
  ctx.lineWidth = TRACK_HALF_WIDTH * 2 + 26;
  ctx.setLineDash([46, 46]);
  ctx.stroke();
  ctx.setLineDash([]);
  // Asphalt.
  trackPath(ctx, race);
  ctx.strokeStyle = '#3d4450';
  ctx.lineWidth = TRACK_HALF_WIDTH * 2;
  ctx.stroke();
  trackPath(ctx, race);
  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  ctx.lineWidth = TRACK_HALF_WIDTH * 2 - 46;
  ctx.stroke();
  // Edge lines.
  for (const side of [-1, 1]) {
    ctx.beginPath();
    for (let i = 0; i <= SAMPLE_COUNT; i++) {
      const p = pointAt(race.track, i % SAMPLE_COUNT, side * (TRACK_HALF_WIDTH - 9));
      if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  // Centre dashes.
  trackPath(ctx, race);
  ctx.strokeStyle = 'rgba(255, 210, 62, 0.55)';
  ctx.lineWidth = 5;
  ctx.setLineDash([30, 42]);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawStartLine(ctx, race) {
  const p = pointAt(race.track, 0, 0);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  const cell = 19, rows = 2, cols = Math.floor((TRACK_HALF_WIDTH * 2) / cell);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 ? '#14181d' : '#ffffff';
      ctx.fillRect(-cell / 2 + r * cell - cell / 2, -TRACK_HALF_WIDTH + c * cell, cell, cell);
    }
  }
  ctx.restore();
  // Grid slots.
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 3.5;
  for (let i = 0; i < 8; i++) {
    const row = Math.floor(i / 2), lane = i % 2 === 0 ? -42 : 42;
    const slot = pointAt(race.track, -14 - row * 11, lane);
    ctx.save();
    ctx.translate(slot.x, slot.y);
    ctx.rotate(slot.angle);
    ctx.strokeRect(-30, -24, 60, 48);
    ctx.restore();
  }
}

function drawGantry(ctx, race) {
  const p = pointAt(race.track, 2, 0);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  // Posts either side of the asphalt.
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#22303c';
    ctx.fillRect(-9, side * (TRACK_HALF_WIDTH + 34) - 9, 18, 18);
    ctx.fillStyle = '#ffd23e';
    ctx.fillRect(-9, side * (TRACK_HALF_WIDTH + 34) - 9, 18, 6);
  }
  // Banner beam across the track.
  const beamY = -(TRACK_HALF_WIDTH + 34), beamH = (TRACK_HALF_WIDTH + 34) * 2;
  ctx.fillStyle = '#123a5c';
  roundRect(ctx, -30, beamY, 60, beamH, 10);
  ctx.fill();
  ctx.strokeStyle = '#ffd23e';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.save();
  ctx.translate(0, 0);
  ctx.rotate(Math.PI / 2);
  text(ctx, '★ TURBO TROPIC GRAND PRIX ★', 0, 1, 30, '#ffffff', 'center', 900, true);
  ctx.restore();
  ctx.restore();
}

function drawBoostPads(ctx, race) {
  for (const pad of race.boostPads) {
    ctx.save();
    ctx.translate(pad.x, pad.y);
    ctx.rotate(pad.angle);
    const pulse = 0.75 + Math.sin(race.time * 6 + pad.sample) * 0.25;
    ctx.fillStyle = `rgba(255, 140, 26, ${0.85 * pulse})`;
    roundRect(ctx, -46, -62, 92, 124, 12);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 28 - 12, -34);
      ctx.lineTo(i * 28 + 14, 0);
      ctx.lineTo(i * 28 - 12, 34);
      ctx.lineTo(i * 28 - 2, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawItemBoxes(ctx, race) {
  for (const box of race.itemBoxes) {
    if (!box.active) continue;
    const bob = Math.sin(race.time * 3.2 + box.bob) * 5;
    ctx.save();
    ctx.translate(box.x, box.y + bob);
    ctx.rotate(Math.sin(race.time * 2.4 + box.bob) * 0.22);
    // Glow.
    const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 52);
    glow.addColorStop(0, 'rgba(255,210,62,0.55)');
    glow.addColorStop(1, 'rgba(255,210,62,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, 0, 52, 0, Math.PI * 2); ctx.fill();
    // Cube face with a question mark.
    const grad = ctx.createLinearGradient(-24, -24, 24, 24);
    grad.addColorStop(0, '#ffe066'); grad.addColorStop(0.55, '#ffb020'); grad.addColorStop(1, '#f08c00');
    ctx.fillStyle = grad;
    roundRect(ctx, -25, -25, 50, 50, 10);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(160,80,0,0.55)';
    ctx.lineWidth = 2;
    roundRect(ctx, -17, -17, 34, 34, 7);
    ctx.stroke();
    text(ctx, '?', 0, 2, 38, '#ffffff', 'center', 900);
    ctx.restore();
  }
}

function drawBananas(ctx, race) {
  for (const b of race.bananas) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(0, 8, 20, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffd23e';
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    for (const a of [-0.8, 0, 0.8]) {
      ctx.beginPath();
      ctx.moveTo(0, 6);
      ctx.quadraticCurveTo(Math.sin(a) * 22, -8, Math.sin(a) * 30, -20);
      ctx.stroke();
    }
    ctx.fillStyle = '#8a5a12';
    ctx.fillRect(-3, 2, 6, 9);
    ctx.restore();
  }
}

function drawShells(ctx, race) {
  for (const s of race.shells) {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(race.time * 14);
    ctx.fillStyle = '#37b24d';
    ctx.beginPath(); ctx.arc(0, 0, 19, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#d3f9d8';
    ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#2b8a3e';
    ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 10, Math.sin(a) * 10);
      ctx.lineTo(Math.cos(a) * 18, Math.sin(a) * 18);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawParticles(ctx, race) {
  for (const p of race.particles) {
    const alpha = Math.max(0, Math.min(1, p.life * 2.2));
    if (p.kind === 'flame') ctx.fillStyle = `rgba(255, ${120 + Math.floor(alpha * 110)}, 26, ${alpha})`;
    else if (p.kind === 'smoke') ctx.fillStyle = `rgba(235,238,240,${alpha * 0.55})`;
    else if (p.kind === 'grass') ctx.fillStyle = `rgba(84,140,52,${alpha})`;
    else if (p.kind === 'burst') ctx.fillStyle = p.color || '#ffd23e';
    else ctx.fillStyle = `rgba(255,224,102,${alpha})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (p.kind === 'smoke' ? 1.7 - alpha : 1), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawScenery(ctx, s) {
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.scale(s.size, s.size);
  if (s.kind === 'palm') {
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath(); ctx.ellipse(10, 16, 34, 12, 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#8a5a33';
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 14);
    ctx.quadraticCurveTo(s.lean * 30, -18, s.lean * 52, -44);
    ctx.stroke();
    const tx = s.lean * 52, ty = -44;
    ctx.strokeStyle = s.hue < 0.5 ? '#2f9e44' : '#37b24d';
    ctx.lineWidth = 7;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + s.hue;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.quadraticCurveTo(tx + Math.cos(a) * 34, ty + Math.sin(a) * 20 - 12, tx + Math.cos(a) * 56, ty + Math.sin(a) * 34 + 10);
      ctx.stroke();
    }
    ctx.fillStyle = '#6d4c1e';
    ctx.beginPath(); ctx.arc(tx - 6, ty + 5, 6, 0, Math.PI * 2); ctx.arc(tx + 7, ty + 6, 6, 0, Math.PI * 2); ctx.fill();
  } else if (s.kind === 'pine') {
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath(); ctx.ellipse(6, 14, 30, 11, 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#6d4c1e';
    ctx.fillRect(-4, 0, 8, 16);
    const greens = ['#1e6b34', '#25803f', '#2f9e44'];
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = greens[i];
      ctx.beginPath();
      ctx.moveTo(0, -62 + i * 24);
      ctx.lineTo(30 - i * 5, -8 + i * 16);
      ctx.lineTo(-30 + i * 5, -8 + i * 16);
      ctx.closePath();
      ctx.fill();
    }
  } else if (s.kind === 'rock') {
    ctx.fillStyle = '#868e96';
    ctx.beginPath();
    ctx.moveTo(-24, 12); ctx.lineTo(-14, -12); ctx.lineTo(6, -20); ctx.lineTo(24, -4); ctx.lineTo(20, 12);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#adb5bd';
    ctx.beginPath();
    ctx.moveTo(-14, -12); ctx.lineTo(6, -20); ctx.lineTo(12, -4); ctx.lineTo(-6, 0);
    ctx.closePath(); ctx.fill();
  } else if (s.kind === 'umbrella') {
    const colors = ['#e63b2e', '#2e7de6', '#ffd23e', '#f06595'];
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.ellipse(8, 12, 34, 11, 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#8a5a33'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, 12); ctx.lineTo(0, -16); ctx.stroke();
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 ? '#ffffff' : colors[Math.floor(s.hue * 4) % 4];
      ctx.beginPath();
      ctx.moveTo(0, -30);
      ctx.arc(0, -14, 38, Math.PI + (i / 6) * Math.PI, Math.PI + ((i + 1) / 6) * Math.PI);
      ctx.closePath(); ctx.fill();
    }
  } else if (s.kind === 'tires') {
    const colors = ['#e63b2e', '#f4f1e8', '#2e7de6'];
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = colors[(Math.floor(s.hue * 12) + i) % 3];
      ctx.beginPath(); ctx.ellipse(0, 10 - i * 13, 21, 12, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath(); ctx.ellipse(0, 10 - i * 13, 10, 5.5, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

function drawKart(ctx, race, kart) {
  ctx.save();
  ctx.translate(kart.x, kart.y);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath(); ctx.ellipse(4, 12, 34, 17, 0, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(kart.angle);
  const boosting = race.time < kart.boostUntil || race.time < kart.padUntil;
  if (boosting) {
    const flicker = 16 + Math.sin(race.time * 40 + kart.id) * 7;
    const flame = ctx.createLinearGradient(-30, 0, -30 - flicker - 22, 0);
    flame.addColorStop(0, 'rgba(255,224,102,0.95)');
    flame.addColorStop(0.5, 'rgba(255,140,26,0.8)');
    flame.addColorStop(1, 'rgba(255,60,26,0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(-28, -11); ctx.lineTo(-52 - flicker, 0); ctx.lineTo(-28, 11);
    ctx.closePath(); ctx.fill();
  }
  // Wheels.
  ctx.fillStyle = '#191d22';
  for (const [wx, wy] of [[19, -21], [19, 21], [-19, -22], [-19, 22]]) {
    roundRect(ctx, wx - 10, wy - 7, 20, 14, 5);
    ctx.fill();
    ctx.fillStyle = '#ced4da';
    ctx.beginPath(); ctx.arc(wx, wy, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#191d22';
  }
  // Body.
  const bodyGrad = ctx.createLinearGradient(-30, -20, 30, 20);
  bodyGrad.addColorStop(0, kart.body);
  bodyGrad.addColorStop(1, shade(kart.body, -38));
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(34, 0);
  ctx.quadraticCurveTo(34, -17, 14, -19);
  ctx.lineTo(-16, -20);
  ctx.quadraticCurveTo(-32, -18, -32, 0);
  ctx.quadraticCurveTo(-32, 18, -16, 20);
  ctx.lineTo(14, 19);
  ctx.quadraticCurveTo(34, 17, 34, 0);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Nose stripe + side pods.
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  ctx.moveTo(33, -5); ctx.lineTo(12, -6); ctx.lineTo(12, 6); ctx.lineTo(33, 5);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = shade(kart.body, -22);
  roundRect(ctx, -26, -24, 26, 9, 4); ctx.fill();
  roundRect(ctx, -26, 15, 26, 9, 4); ctx.fill();
  // Rear wing.
  ctx.fillStyle = shade(kart.body, -48);
  roundRect(ctx, -38, -24, 9, 48, 3); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(-38, -24, 9, 7);
  ctx.fillRect(-38, 17, 9, 7);
  // Seat + driver.
  ctx.fillStyle = '#22303c';
  roundRect(ctx, -20, -13, 26, 26, 8); ctx.fill();
  ctx.fillStyle = kart.suit;
  ctx.beginPath(); ctx.ellipse(-6, 0, 13, 12, 0, 0, Math.PI * 2); ctx.fill();
  // Arms to the wheel.
  ctx.strokeStyle = kart.suit;
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-2, -9); ctx.lineTo(9, -8); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-2, 9); ctx.lineTo(9, 8); ctx.stroke();
  // Steering wheel.
  ctx.strokeStyle = '#14181d';
  ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.ellipse(11, 0, 4.5, 9, 0, 0, Math.PI * 2); ctx.stroke();
  // Helmet with visor.
  ctx.fillStyle = kart.suit;
  ctx.beginPath(); ctx.arc(-8, 0, 11.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.3)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = kart.body;
  ctx.beginPath(); ctx.arc(-8, 0, 11.5, -0.7, 0.7); ctx.lineTo(-8, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#123a5c';
  ctx.beginPath(); ctx.ellipse(0, 0, 4.5, 8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  // Shield bubble.
  if (race.time < kart.shieldUntil) {
    ctx.save();
    ctx.translate(kart.x, kart.y);
    const pulse = 1 + Math.sin(race.time * 5) * 0.05;
    ctx.strokeStyle = 'rgba(77,171,247,0.9)';
    ctx.lineWidth = 3.5;
    ctx.fillStyle = 'rgba(77,171,247,0.16)';
    ctx.beginPath(); ctx.arc(0, 0, 46 * pulse, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.beginPath(); ctx.arc(0, 0, 46 * pulse, -2.4, -1.5); ctx.stroke();
    ctx.restore();
  }
  // Name tag + player marker.
  if (kart.isPlayer) {
    const bob = Math.sin(race.time * 5) * 4;
    ctx.fillStyle = '#ffd23e';
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(kart.x, kart.y - 52 + bob);
    ctx.lineTo(kart.x - 11, kart.y - 70 + bob);
    ctx.lineTo(kart.x + 11, kart.y - 70 + bob);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  text(ctx, kart.name, kart.x, kart.y - 40, 15, kart.isPlayer ? '#ffd23e' : '#ffffff', 'center', 900);
}

function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const clamp = (v) => Math.max(0, Math.min(255, v));
  const r = clamp((n >> 16) + amount), g = clamp(((n >> 8) & 255) + amount), b = clamp((n & 255) + amount);
  return `rgb(${r},${g},${b})`;
}

// ---- HUD ----

function drawHud(ctx, race) {
  const player = race.karts[0];
  // Lap + race clock, top left.
  panel(ctx, 18, 16, 252, 92);
  text(ctx, 'LAP', 38, 42, 21, '#9fd8ff', 'left', 800);
  text(ctx, `${Math.min(player.lap, TOTAL_LAPS)} / ${TOTAL_LAPS}`, 96, 44, 40, '#ffffff', 'left', 900, true);
  text(ctx, `TIME ${formatTime(race.time)}`, 38, 84, 19, '#e7f5ff', 'left', 700);
  if (player.bestLap) text(ctx, `BEST ${formatTime(player.bestLap)}`, 158, 84, 17, '#ffd23e', 'left', 700);

  // Position, top right.
  panel(ctx, VIEW_W - 218, 16, 200, 92);
  text(ctx, 'POS', VIEW_W - 196, 42, 21, '#9fd8ff', 'left', 800);
  const suffix = ['st', 'nd', 'rd'][player.place - 1] || 'th';
  text(ctx, `${player.place}${suffix}`, VIEW_W - 40, 46, 46, player.place === 1 ? '#ffd23e' : '#ffffff', 'right', 900, true);
  text(ctx, `of ${race.karts.length} karts`, VIEW_W - 40, 84, 17, '#e7f5ff', 'right', 700);

  // Live standings, left edge.
  panel(ctx, 18, 122, 168, 30 + race.karts.length * 27, 0.6);
  text(ctx, 'STANDINGS', 32, 140, 15, '#9fd8ff', 'left', 800);
  race.order.forEach((k, i) => {
    const y = 166 + i * 27;
    ctx.fillStyle = k.body;
    roundRect(ctx, 32, y - 9, 18, 18, 5); ctx.fill();
    text(ctx, `${i + 1}. ${k.name}`, 58, y, 17, k.isPlayer ? '#ffd23e' : '#ffffff', 'left', k.isPlayer ? 900 : 700);
    if (k.finished) text(ctx, '🏁', 168, y, 15, '#ffffff', 'right', 700);
  });

  // Item slot, bottom left.
  panel(ctx, 18, VIEW_H - 128, 196, 110);
  text(ctx, 'ITEM', 38, VIEW_H - 104, 16, '#9fd8ff', 'left', 800);
  if (player.item) {
    drawItemIcon(ctx, player.item, 72, VIEW_H - 58, 1.15);
    text(ctx, ITEM_LABEL[player.item], 116, VIEW_H - 66, 21, '#ffd23e', 'left', 900);
    text(ctx, 'SPACE', 116, VIEW_H - 40, 15, '#e7f5ff', 'left', 700);
  } else {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([7, 6]);
    roundRect(ctx, 44, VIEW_H - 84, 54, 54, 10);
    ctx.stroke();
    ctx.setLineDash([]);
    text(ctx, '?', 71, VIEW_H - 56, 30, 'rgba(255,255,255,0.5)', 'center', 900);
    text(ctx, 'grab a box!', 116, VIEW_H - 56, 16, '#e7f5ff', 'left', 700);
  }

  // Speedometer, bottom right beside the minimap.
  panel(ctx, VIEW_W - 452, VIEW_H - 110, 176, 92);
  text(ctx, `${player.speedKmh}`, VIEW_W - 364, VIEW_H - 72, 52, '#ffffff', 'center', 900, true);
  text(ctx, 'km/h', VIEW_W - 364, VIEW_H - 34, 16, '#9fd8ff', 'center', 700);

  drawMinimap(ctx, race);
}

function drawItemIcon(ctx, item, x, y, scale) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  if (item === 'mushroom') {
    ctx.fillStyle = '#fff3e0';
    roundRect(ctx, -10, 2, 20, 18, 6); ctx.fill();
    ctx.fillStyle = '#e63b2e';
    ctx.beginPath(); ctx.arc(0, 4, 24, Math.PI, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff';
    for (const [cx, cy, r] of [[-11, -8, 5.5], [3, -15, 6.5], [13, -5, 4.5]]) {
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    }
  } else if (item === 'shield') {
    ctx.fillStyle = 'rgba(77,171,247,0.35)';
    ctx.strokeStyle = '#4dabf7';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(0, 0, 23, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#dbeafe';
    ctx.beginPath();
    ctx.moveTo(0, -14); ctx.lineTo(11, -9); ctx.lineTo(11, 2);
    ctx.quadraticCurveTo(11, 12, 0, 17);
    ctx.quadraticCurveTo(-11, 12, -11, 2);
    ctx.lineTo(-11, -9);
    ctx.closePath(); ctx.fill();
  } else if (item === 'banana') {
    ctx.strokeStyle = '#ffd23e';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    for (const a of [-0.85, 0, 0.85]) {
      ctx.beginPath();
      ctx.moveTo(0, 14);
      ctx.quadraticCurveTo(Math.sin(a) * 24, -4, Math.sin(a) * 30, -20);
      ctx.stroke();
    }
    ctx.fillStyle = '#8a5a12';
    ctx.fillRect(-3, 10, 6, 10);
  } else if (item === 'shell') {
    ctx.fillStyle = '#37b24d';
    ctx.beginPath(); ctx.arc(0, 0, 23, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.stroke();
    ctx.fillStyle = '#d3f9d8';
    ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#2b8a3e'; ctx.lineWidth = 3.5;
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.5;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 12, Math.sin(a) * 12);
      ctx.lineTo(Math.cos(a) * 22, Math.sin(a) * 22);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawMinimap(ctx, race) {
  const w = 244, h = 172, x = VIEW_W - w - 18, y = VIEW_H - h - 18;
  panel(ctx, x, y, w, h, 0.66);
  // World bounds of the circuit.
  const minX = -1420, maxX = 1420, minY = -720, maxY = 820;
  const sx = (wx) => x + 16 + ((wx - minX) / (maxX - minX)) * (w - 32);
  const sy = (wy) => y + 14 + ((wy - minY) / (maxY - minY)) * (h - 28);
  ctx.beginPath();
  race.track.samples.forEach((s, i) => {
    if (i === 0) ctx.moveTo(sx(s.x), sy(s.y)); else ctx.lineTo(sx(s.x), sy(s.y));
  });
  ctx.closePath();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.strokeStyle = '#3d4450';
  ctx.lineWidth = 4.5;
  ctx.stroke();
  // Start tick.
  const start = race.track.samples[0];
  ctx.fillStyle = '#ffd23e';
  ctx.fillRect(sx(start.x) - 2, sy(start.y) - 7, 4, 14);
  for (const k of race.karts) {
    ctx.fillStyle = k.body;
    ctx.strokeStyle = k.isPlayer ? '#ffd23e' : 'rgba(0,0,0,0.55)';
    ctx.lineWidth = k.isPlayer ? 3 : 1.5;
    ctx.beginPath();
    ctx.arc(sx(k.x), sy(k.y), k.isPlayer ? 7 : 5.5, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
}

function drawCountdown(ctx, race) {
  const n = Math.ceil(race.countdown);
  const frac = race.countdown - Math.floor(race.countdown);
  const scale = 1 + (1 - frac) * 0.25;
  // Start lights.
  panel(ctx, VIEW_W / 2 - 128, 92, 256, 84, 0.8);
  for (let i = 0; i < 3; i++) {
    const lit = n <= 3 - i;
    ctx.fillStyle = lit ? '#e63b2e' : 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.arc(VIEW_W / 2 - 72 + i * 72, 134, 27, 0, Math.PI * 2);
    ctx.fill();
    if (lit) {
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath(); ctx.arc(VIEW_W / 2 - 82 + i * 72, 124, 9, 0, Math.PI * 2); ctx.fill();
    }
  }
  text(ctx, String(Math.max(1, n)), VIEW_W / 2, 300, Math.round(150 * scale), '#ffffff', 'center', 900, true);
  text(ctx, 'Hold ↑ / W to launch!', VIEW_W / 2, 410, 26, '#ffd23e', 'center', 800);
}

function drawTitle(ctx, race) {
  ctx.fillStyle = 'rgba(6, 24, 34, 0.42)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, VIEW_W / 2 - 430, 108, 860, 300, 0.82);
  text(ctx, 'TURBO TROPIC', VIEW_W / 2, 182, 84, '#ffd23e', 'center', 900, true);
  text(ctx, 'KART GRAND PRIX', VIEW_W / 2, 258, 58, '#ffffff', 'center', 900, true);
  text(ctx, '8 karts · 3 laps · item boxes, drift boosts & a finish to cross first', VIEW_W / 2, 322, 23, '#cfe9ff', 'center', 700);
  const pulse = 0.72 + Math.sin(performance.now() / 280) * 0.28;
  ctx.globalAlpha = pulse;
  text(ctx, 'PRESS ENTER TO RACE', VIEW_W / 2, 372, 30, '#7bf1a8', 'center', 900);
  ctx.globalAlpha = 1;
  panel(ctx, VIEW_W / 2 - 430, 432, 860, 128, 0.78);
  text(ctx, '↑ / W  accelerate      ↓ / S  brake & reverse      ← → / A D  steer', VIEW_W / 2, 466, 22, '#ffffff', 'center', 700);
  text(ctx, 'SHIFT  drift (slide, then slingshot)      SPACE / E  use item      R  restart', VIEW_W / 2, 502, 22, '#ffffff', 'center', 700);
  text(ctx, 'Grab the ? boxes: BOOST mushroom · SHIELD · BANANA · homing SHELL. Grass is slow — stay on the asphalt!', VIEW_W / 2, 538, 19, '#ffd23e', 'center', 700);
}

function drawResults(ctx, race) {
  const player = race.karts[0];
  const place = race.playerFinishPlace || player.place;
  panel(ctx, VIEW_W / 2 - 330, 96, 660, 452, 0.88);
  const headline = place === 1 ? '🏆 YOU WIN THE GRAND PRIX!' : place <= 3 ? `PODIUM — ${place}${['st', 'nd', 'rd'][place - 1]} PLACE!` : `${place}th PLACE`;
  text(ctx, headline, VIEW_W / 2, 150, 42, place === 1 ? '#ffd23e' : '#ffffff', 'center', 900, true);
  text(ctx, `Your time ${formatTime(player.finishTime)}   ·   Best lap ${formatTime(player.bestLap)}`, VIEW_W / 2, 196, 22, '#cfe9ff', 'center', 700);
  const rows = race.order;
  rows.forEach((k, i) => {
    const y = 244 + i * 34;
    if (k.isPlayer) {
      ctx.fillStyle = 'rgba(255,210,62,0.18)';
      roundRect(ctx, VIEW_W / 2 - 292, y - 15, 584, 30, 8);
      ctx.fill();
    }
    ctx.fillStyle = k.body;
    roundRect(ctx, VIEW_W / 2 - 272, y - 10, 20, 20, 5);
    ctx.fill();
    text(ctx, `${i + 1}.`, VIEW_W / 2 - 238, y, 21, '#ffffff', 'left', 900);
    text(ctx, k.name, VIEW_W / 2 - 196, y, 21, k.isPlayer ? '#ffd23e' : '#ffffff', 'left', k.isPlayer ? 900 : 700);
    const status = k.finished ? formatTime(k.finishTime) : `lap ${Math.min(k.lap, TOTAL_LAPS)} · still racing`;
    text(ctx, status, VIEW_W / 2 + 272, y, 19, '#cfe9ff', 'right', 700);
  });
  text(ctx, 'PRESS R OR ENTER TO RACE AGAIN', VIEW_W / 2, 516, 23, '#7bf1a8', 'center', 900);
}
