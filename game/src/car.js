// One racing car: a position, a heading and a forward speed, plus the sideways
// slide a drift leaves behind. The physics is one arcade bicycle model shared
// by the player and the AI, so a rival that out-brakes you does it by the same
// rules you drive under. stepCar returns the events the race turns into
// skid marks, smoke and sparks.
import {
  BARRIER_EXTRA, DRIFT_GRIP, DRIFT_SPEED_BLEED, DRIFT_TURN_BOOST,
  GRASS_DRAG, OFFTRACK_TOP_SPEED, REVERSE_TOP_SPEED, TRACK_HALF_WIDTH,
} from './config.js';
import { nearestSample } from './track.js';

export function createCar(spec, x, y, heading) {
  return {
    spec,
    x, y, heading,
    forwardSpeed: 0,
    slideSpeed: 0,
    steerAngle: 0,
    sampleIndex: 0,
    progressIndex: 0,
    offTrack: false,
    drifting: false,
    scraping: false,
    smokeTick: 0,
    lap: 0,
    lapStarted: false,
    progress: 0,
    lastLapTime: 0,
    lapStartTime: 0,
    finished: false,
    finishTime: 0,
  };
}

// Place a car on the grid: `back` px behind the start line, `side` px across.
export function placeOnGrid(car, track, back, side) {
  const start = track.samples[0];
  const ahead = track.samples[1];
  const angle = Math.atan2(ahead.y - start.y, ahead.x - start.x);
  const nx = -Math.sin(angle);
  const ny = Math.cos(angle);
  const bx = start.x - Math.cos(angle) * back;
  const by = start.y - Math.sin(angle) * back;
  car.x = bx + nx * side;
  car.y = by + ny * side;
  car.heading = angle;
  car.forwardSpeed = 0;
  car.slideSpeed = 0;
  car.sampleIndex = nearestSample(track, car.x, car.y, 0).index;
  car.progressIndex = car.sampleIndex;
  car.progress = -back;
}

// One fixed step. controls: { throttle 0..1, brake 0..1, steer -1..1,
// drift }. Returns events: { type: 'skid'|'smoke'|'spark'|'offtrack', ... }.
export function stepCar(car, controls, dt, track) {
  const events = [];
  const spec = car.spec;
  const speed = Math.abs(car.forwardSpeed);
  const speedRatio = Math.min(1, speed / spec.topSpeed);

  // Steering bites hardest at middling speed and fades gently near the top,
  // so the car stays controllable on the straight and nimble in the hairpin.
  // The fade is gentle on purpose: the driver caps corner speed to what this
  // turn rate can actually follow, so the car never outruns its own steering.
  const steerAuthority = 1 - 0.35 * speedRatio;
  const targetSteer = controls.steer * spec.turn * steerAuthority;
  car.steerAngle += (targetSteer - car.steerAngle) * Math.min(1, dt * 10);

  const drifting = controls.drift && speed > 90;
  car.drifting = drifting;
  const turnBoost = drifting ? DRIFT_TURN_BOOST : 1;
  car.heading += car.steerAngle * turnBoost * dt * (car.forwardSpeed >= 0 ? 1 : -1);

  // Forward drive: throttle, brakes, reverse, and drag. Grass caps the speed
  // hard, so cutting a corner never pays.
  if (controls.throttle > 0) car.forwardSpeed += spec.accel * controls.throttle * dt;
  if (controls.brake > 0) {
    if (car.forwardSpeed > 5) car.forwardSpeed -= spec.brake * controls.brake * dt;
    else car.forwardSpeed -= spec.accel * 0.55 * controls.brake * dt;
  }
  car.forwardSpeed -= car.forwardSpeed * 0.22 * dt;
  if (drifting) car.forwardSpeed *= Math.max(0, 1 - DRIFT_SPEED_BLEED * dt);
  if (car.forwardSpeed < -REVERSE_TOP_SPEED) car.forwardSpeed = -REVERSE_TOP_SPEED;

  const grip = drifting ? DRIFT_GRIP : spec.grip;
  car.slideSpeed *= Math.max(0, 1 - grip * dt);
  // Steering while sliding feeds the slide: that is what a drift is.
  car.slideSpeed += car.steerAngle * speed * 0.16 * dt * (drifting ? 2.2 : 1);

  const fx = Math.cos(car.heading);
  const fy = Math.sin(car.heading);
  const nx = -fy;
  const ny = fx;
  const vx = fx * car.forwardSpeed + nx * car.slideSpeed;
  const vy = fy * car.forwardSpeed + ny * car.slideSpeed;
  car.x += vx * dt;
  car.y += vy * dt;

  // Where the car sits on the road: distance from the centreline, and the
  // barrier that stops it leaving the circuit.
  const near = nearestSample(track, car.x, car.y, car.sampleIndex);
  car.sampleIndex = near.index;
  const wasOffTrack = car.offTrack;
  car.offTrack = near.distance > TRACK_HALF_WIDTH;
  car.scraping = false;
  if (car.offTrack) {
    car.forwardSpeed -= car.forwardSpeed * GRASS_DRAG * dt;
    if (car.forwardSpeed > OFFTRACK_TOP_SPEED) car.forwardSpeed = OFFTRACK_TOP_SPEED;
    if (!wasOffTrack) events.push({ type: 'offtrack', x: car.x, y: car.y });
  }
  const limit = TRACK_HALF_WIDTH + BARRIER_EXTRA;
  if (near.distance > limit) {
    const s = track.samples[near.index];
    const dx = car.x - s.x;
    const dy = car.y - s.y;
    const d = Math.hypot(dx, dy) || 1;
    car.x = s.x + (dx / d) * limit;
    car.y = s.y + (dy / d) * limit;
    car.forwardSpeed *= 0.62;
    car.slideSpeed *= 0.3;
    car.scraping = true;
    events.push({ type: 'spark', x: car.x, y: car.y, angle: Math.atan2(dy, dx) });
  }
  if (car.forwardSpeed > spec.topSpeed) car.forwardSpeed = spec.topSpeed;

  if (drifting && speed > 140) {
    events.push({ type: 'skid', x: car.x, y: car.y, heading: car.heading });
    // One smoke puff every third drift step, on a plain counter, so the
    // smoke stays a wisp behind the car instead of a cloud over it — and
    // the race stays deterministic, with no random draw anywhere.
    car.smokeTick = (car.smokeTick + 1) % 3;
    if (car.smokeTick === 0) events.push({ type: 'smoke', x: car.x, y: car.y });
  }
  return events;
}

// Lap progress from the centreline samples: the true distance between the
// last sample and this one, accumulated, so crossing the start line is one
// clean lap. The samples are not evenly spaced — long spline segments spread
// them further apart — so the delta is read from each sample's own distance
// along the lap, never from an average step. A lap counts only when it is
// completed: cars start behind the line with a negative progress, and the
// first crossing of the line is the lap starting, not a lap finished.
export function advanceProgress(car, track) {
  const samples = track.samples;
  let delta = samples[car.sampleIndex].distance - samples[car.progressIndex].distance;
  if (delta > track.length / 2) delta -= track.length;
  if (delta < -track.length / 2) delta += track.length;
  car.progress += delta;
  car.progressIndex = car.sampleIndex;
  const completed = Math.max(0, Math.floor(car.progress / track.length));
  if (completed !== car.lap) {
    car.lap = completed;
    return completed > 0;
  }
  return false;
}

// Reset only the progress tracking after a car is placed on the grid. The
// grid position itself (a negative progress behind the line) is kept.
export function resetProgress(car, track) {
  car.progressIndex = car.sampleIndex;
  car.lap = 0;
  car.lapStarted = false;
}
