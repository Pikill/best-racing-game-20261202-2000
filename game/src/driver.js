// The AI driver — and the autopilot that stages screenshots. It reads the road
// ahead the way a driver does: pick a point down the centreline, steer at it,
// and choose a speed the corner ahead allows. Corners reward braking early:
// the target speed comes from the sharpest bend in the lookahead window, not
// from the bend under the nose. Each car keeps its own racing line (a fixed
// sideways offset) and its own cornering courage, so the four cars genuinely
// drive differently. Rubber-banding keeps the field close: a rival behind the
// player finds a little extra pace, one ahead gives a little back.
import { RUBBER_BAND_AHEAD, RUBBER_BAND_BEHIND, RUBBER_BAND_RANGE } from './config.js';
import { curvatureAhead, forwardDistance, pointAtDistance } from './track.js';

function wrapAngle(angle) {
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle < -Math.PI) angle += Math.PI * 2;
  return angle;
}

// The fastest speed a bend of this curvature allows. Two limits bind, and
// the slower wins: the tyres' lateral grip, v = sqrt(grip / curvature), and
// the steering itself — at speed v the car turns at
// turn * (1 - 0.35 * v / topSpeed) rad/s, so a bend of radius R can only be
// followed at v <= turn*R / (1 + 0.35*turn*R/topSpeed). The hairpin
// (R ~ 81 px) allows about 180 px/s, so it demands a real lift; the sweeper
// (R ~ 163 px) allows about 290, nearly flat. A small margin keeps the car
// inside what it can follow instead of outrunning its own steering.
function cornerSpeed(spec, curvature) {
  if (curvature <= 0.0001) return spec.topSpeed;
  const radius = 1 / curvature;
  const gripSpeed = Math.sqrt(520 * spec.cornering * radius);
  const turnSpeed = (spec.turn * radius) / (1 + 0.35 * spec.turn * radius / spec.topSpeed);
  return Math.min(spec.topSpeed, gripSpeed, turnSpeed) * 0.92;
}

export function decideInput(car, track, race, lineOffset) {
  const spec = car.spec;
  const speed = Math.abs(car.forwardSpeed);
  // Off the road, aim close: the car steers back to the centreline first
  // instead of chasing a point far down a road it is not on.
  const lookaheadPx = car.offTrack ? 40 : 55 + speed * 0.55;

  const target = pointAtDistance(track, car.progress + lookaheadPx);
  const nx = -Math.sin(target.angle);
  const ny = Math.cos(target.angle);
  const aimX = target.x + nx * lineOffset;
  const aimY = target.y + ny * lineOffset;
  const wantAngle = Math.atan2(aimY - car.y, aimX - car.x);
  const angleError = wrapAngle(wantAngle - car.heading);
  let steer = Math.max(-1, Math.min(1, angleError * 2.4));
  if (speed < 30) steer = Math.max(-1, Math.min(1, angleError * 3.2));

  // Facing away from the road: stop driving into trouble. Brake, let the
  // steering swing the nose around, then go again.
  if (Math.abs(angleError) > 2.0) {
    return { throttle: 0, brake: speed > 30 ? 1 : 0, steer, drift: false };
  }

  // Brake early: the speed the sharpest bend ahead allows, with a margin for
  // the car's own braking distance.
  const ahead = curvatureAhead(track, car.sampleIndex, lookaheadPx + 60);
  let targetSpeed = cornerSpeed(spec, ahead);
  const bendDistance = forwardDistance(track, car.sampleIndex, target.index);
  if (bendDistance < 200 && ahead > 0.002) targetSpeed *= 0.92;

  // Rubber band: the field stays close for a whole race.
  if (race && race.playerCar && car !== race.playerCar) {
    const gap = race.playerCar.progress - car.progress;
    if (gap > 40) targetSpeed *= 1 + Math.min(1, gap / RUBBER_BAND_RANGE) * RUBBER_BAND_BEHIND;
    else if (gap < -40) targetSpeed *= 1 + Math.min(1, -gap / RUBBER_BAND_RANGE) * RUBBER_BAND_AHEAD;
  }

  let throttle = 0;
  let brake = 0;
  if (car.forwardSpeed < targetSpeed) throttle = 1;
  else if (car.forwardSpeed > targetSpeed + 12) brake = 1;
  else if (car.forwardSpeed > targetSpeed) throttle = 0.25;

  // Off the road, ease back on: full throttle on grass just digs in.
  if (car.offTrack) throttle = Math.min(throttle, 0.55);

  // A touch of drift through the tightest bends, for the cars that dare.
  const drift = ahead > 0.008 && speed > 200 && spec.cornering >= 1.0;
  return { throttle, brake, steer, drift };
}
