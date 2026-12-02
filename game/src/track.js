// The circuit: a closed Catmull-Rom spline through the control points, sampled
// into a dense centreline. Everything the race needs — where a car is on the
// lap, how sharp the road ahead is, where to brake — is answered from the
// samples, so the track, the AI and the renderer all agree on one road.
// Distances are true distances along the lap: the samples are not evenly
// spaced (long spline segments spread them further apart), so every distance
// is read from the samples themselves, never from an average step.
import { SAMPLES_PER_SEGMENT, TRACK_HALF_WIDTH, TRACK_POINTS } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function wrapAngle(angle) {
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle < -Math.PI) angle += Math.PI * 2;
  return angle;
}

export function buildTrack(points = TRACK_POINTS) {
  const count = points.length;
  const samples = [];
  for (let i = 0; i < count; i += 1) {
    const p0 = points[(i - 1 + count) % count];
    const p1 = points[i];
    const p2 = points[(i + 1) % count];
    const p3 = points[(i + 2) % count];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s += 1) {
      const [x, y] = catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT);
      samples.push({ x, y, angle: 0, distance: 0 });
    }
  }
  const n = samples.length;
  let total = 0;
  for (let i = 0; i < n; i += 1) {
    const a = samples[i];
    const b = samples[(i + 1) % n];
    a.angle = Math.atan2(b.y - a.y, b.x - a.x);
    const step = Math.hypot(b.x - a.x, b.y - a.y);
    a.distance = total;
    total += step;
  }
  // Curvature at each sample: how fast the road turns, in radians per px,
  // smoothed over a short window so one wobble does not read as a corner.
  const curvature = new Array(n).fill(0);
  const window = 8;
  for (let i = 0; i < n; i += 1) {
    const before = samples[(i - window + n) % n];
    const after = samples[(i + window) % n];
    const span = after.distance - before.distance;
    const turn = wrapAngle(after.angle - before.angle);
    curvature[i] = Math.abs(turn) / Math.max(1, span < 0 ? span + total : span);
  }
  const corners = findCorners(curvature, n);
  return { samples, count: n, length: total, curvature, corners, halfWidth: TRACK_HALF_WIDTH };
}

function findCorners(curvature, n) {
  const threshold = 0.0022;
  const corners = [];
  let i = 0;
  while (i < n) {
    if (curvature[i] <= threshold) { i += 1; continue; }
    const start = i;
    let peak = curvature[i];
    let peakIndex = i;
    while (i < n && curvature[i] > threshold * 0.6) {
      if (curvature[i] > peak) { peak = curvature[i]; peakIndex = i; }
      i += 1;
    }
    const end = i - 1;
    if (end - start >= 6) {
      corners.push({ start, end, peakIndex, peak, direction: 1 });
    }
  }
  return corners;
}

// The nearest centreline sample to (x, y), searching a window around the last
// known index first (a car moves a few samples a step) and the whole loop
// only when the window finds nothing close.
export function nearestSample(track, x, y, hint) {
  const n = track.count;
  const samples = track.samples;
  let bestIndex = hint;
  let bestDistance = Infinity;
  const probe = (index) => {
    const s = samples[((index % n) + n) % n];
    const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d < bestDistance) { bestDistance = d; bestIndex = ((index % n) + n) % n; }
  };
  for (let offset = -70; offset <= 70; offset += 1) probe(hint + offset);
  if (bestDistance > 120 * 120) {
    for (let i = 0; i < n; i += 1) probe(i);
  }
  return { index: bestIndex, distance: Math.sqrt(bestDistance) };
}

// Centreline point at a distance along the lap (wraps), with its heading.
export function pointAtDistance(track, distance) {
  const n = track.count;
  const samples = track.samples;
  const d = ((distance % track.length) + track.length) % track.length;
  let low = 0;
  let high = n - 1;
  while (low < high) {
    const mid = (low + high + 1) >> 1;
    if (samples[mid].distance <= d) low = mid; else high = mid - 1;
  }
  const a = samples[low];
  const b = samples[(low + 1) % n];
  const span = b.distance - a.distance;
  const t = span > 0 ? (d - a.distance) / span : 0;
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    angle: a.angle,
    index: low,
  };
}

// How sharp the road is a given distance ahead of a sample: the largest
// curvature in the window, which is what sets the braking speed.
export function curvatureAhead(track, index, aheadPx) {
  const stepPx = track.length / track.count;
  const aheadSamples = Math.max(4, Math.round(aheadPx / stepPx));
  let worst = 0;
  for (let k = 0; k <= aheadSamples; k += 1) {
    const c = track.curvature[(index + k) % track.count];
    if (c > worst) worst = c;
  }
  return worst;
}

// Distance along the lap from sample `from` to sample `to`, going forward,
// read from the samples' own distances.
export function forwardDistance(track, from, to) {
  const samples = track.samples;
  let d = samples[((to % track.count) + track.count) % track.count].distance
    - samples[((from % track.count) + track.count) % track.count].distance;
  if (d < 0) d += track.length;
  return d;
}
