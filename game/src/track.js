// track.js — the Tropic Bay circuit: a closed Catmull-Rom spline sampled into
// evenly spaced points, with helpers for progress, lanes and scenery placement.

export const TRACK_HALF_WIDTH = 95;      // asphalt half width, world units
export const SAMPLE_COUNT = 720;         // spline samples around one lap

// Control points of the circuit (world units). A long start straight along the
// south shore, a hairpin in the west, esses through the palms, and a fast
// sweeping bowl in the east before the run back to the line.
const CONTROL_POINTS = [
  [0, 620], [520, 620], [980, 560], [1260, 330], [1300, 40],
  [1120, -240], [760, -330], [470, -210], [300, -430], [40, -560],
  [-330, -540], [-560, -330], [-470, -80], [-700, 130], [-1080, 90],
  [-1300, 300], [-1180, 560], [-700, 660], [-330, 640],
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Build the sampled centreline: each sample carries position, heading angle,
// unit tangent/normal and a curvature estimate used by the AI braking model.
export function buildTrack() {
  const pts = CONTROL_POINTS;
  const n = pts.length;
  const raw = [];
  const perSegment = Math.ceil(SAMPLE_COUNT / n);
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    for (let j = 0; j < perSegment; j++) raw.push(catmullRom(p0, p1, p2, p3, j / perSegment));
  }
  // Resample to exactly SAMPLE_COUNT points, evenly by arc length, so sample
  // index is a clean measure of race progress.
  const lengths = [0];
  for (let i = 1; i <= raw.length; i++) {
    const a = raw[i - 1], b = raw[i % raw.length];
    lengths.push(lengths[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = lengths[raw.length];
  const samples = [];
  let seg = 1;
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const target = (i / SAMPLE_COUNT) * total;
    while (seg < raw.length && lengths[seg] < target) seg++;
    const a = raw[(seg - 1) % raw.length], b = raw[seg % raw.length];
    const span = lengths[seg] - lengths[seg - 1] || 1;
    const f = (target - lengths[seg - 1]) / span;
    samples.push({ x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f });
  }
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const prev = samples[(i - 1 + SAMPLE_COUNT) % SAMPLE_COUNT];
    const next = samples[(i + 1) % SAMPLE_COUNT];
    const dx = next.x - prev.x, dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    samples[i].tx = dx / len; samples[i].ty = dy / len;      // tangent
    samples[i].nx = -dy / len; samples[i].ny = dx / len;     // left normal
    samples[i].angle = Math.atan2(dy, dx);
  }
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const a = samples[i].angle;
    const b = samples[(i + 14) % SAMPLE_COUNT].angle;
    let d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    samples[i].curve = Math.abs(d); // heading change over the next stretch
  }
  return { samples, lapLength: total, sampleSpacing: total / SAMPLE_COUNT };
}

// World position at a fractional sample index, offset sideways by `lane`.
export function pointAt(track, index, lane = 0) {
  const n = SAMPLE_COUNT;
  const i = ((Math.floor(index) % n) + n) % n;
  const j = (i + 1) % n;
  const f = index - Math.floor(index);
  const a = track.samples[i], b = track.samples[j];
  return {
    x: a.x + (b.x - a.x) * f + a.nx * lane,
    y: a.y + (b.y - a.y) * f + a.ny * lane,
    angle: a.angle, nx: a.nx, ny: a.ny, tx: a.tx, ty: a.ty,
  };
}

// Nearest sample to (x, y), searching a window around a hint index so a kart
// can never teleport its progress across the infield.
export function nearestSample(track, x, y, hint) {
  const n = SAMPLE_COUNT;
  let best = hint, bestDist = Infinity;
  for (let k = -40; k <= 40; k++) {
    const i = (((hint + k) % n) + n) % n;
    const s = track.samples[i];
    const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d < bestDist) { bestDist = d; best = i; }
  }
  const s = track.samples[best];
  const lateral = (x - s.x) * s.nx + (y - s.y) * s.ny;
  return { index: best, lateral, distance: Math.sqrt(bestDist) };
}

// Deterministic scenery: palms, pines, rocks and beach umbrellas scattered
// off the asphalt with a seeded generator, so every run looks the same.
export function buildScenery(track) {
  let seed = 20261222;
  const rand = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const items = [];
  for (let i = 0; i < 340; i++) {
    const idx = Math.floor(rand() * SAMPLE_COUNT);
    const side = rand() < 0.5 ? -1 : 1;
    const lane = side * (TRACK_HALF_WIDTH + 55 + rand() * 420);
    const p = pointAt(track, idx, lane);
    const kindRoll = rand();
    const kind = kindRoll < 0.52 ? 'palm' : kindRoll < 0.78 ? 'pine' : kindRoll < 0.9 ? 'rock' : 'umbrella';
    items.push({ x: p.x, y: p.y, kind, size: 0.75 + rand() * 0.7, lean: (rand() - 0.5) * 0.5, hue: rand() });
  }
  // Tire stacks guarding the outside of the sharpest corners.
  for (let i = 0; i < SAMPLE_COUNT; i += 6) {
    const s = track.samples[i];
    if (s.curve > 0.55) {
      const side = Math.sign((track.samples[(i + 14) % SAMPLE_COUNT].angle - s.angle + Math.PI * 3) % (Math.PI * 2) - Math.PI) || 1;
      const p = pointAt(track, i, -side * (TRACK_HALF_WIDTH + 26));
      items.push({ x: p.x, y: p.y, kind: 'tires', size: 1, lean: 0, hue: (i % 12) / 12 });
    }
  }
  return items;
}
