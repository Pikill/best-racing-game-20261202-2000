// The screenshot scenes behind ?shot=cover|duel|finish|start. Each one plays
// the real race forward from a fresh grid, steered by the same autopilot the
// AI uses, and freezes on a frame the game actually reached — never a
// composite, never a mock. The search replays the race twice: once to find
// the best moment, once to land on it, so the same seed always gives the
// same frame.
import { DEFAULT_SEED, TOTAL_LAPS } from './config.js';
import { createRace, SCREEN_COUNTDOWN, SCREEN_FINISHED, SCREEN_RACING, STEP, startRace, stepRace, autopilotInput } from './race.js';
import { createEffects, addSkid, addSmoke, addSparks } from './effects.js';

function drainEvents(race, fx) {
  race.hooks.onEvent = (event) => {
    if (event.type === 'skid') addSkid(fx, event.x, event.y, event.heading);
    else if (event.type === 'smoke') addSmoke(fx, event.x, event.y, race.random);
    else if (event.type === 'spark') addSparks(fx, event.x, event.y, event.angle, race.random);
  };
  race.hooks.onCountdown = () => {};
  race.hooks.onFinish = () => {};
  race.hooks.onLap = () => {};
}

function fieldSpread(race) {
  let low = Infinity;
  let high = -Infinity;
  for (const car of race.cars) {
    if (car.progress < low) low = car.progress;
    if (car.progress > high) high = car.progress;
  }
  return high - low;
}

function playerInCorner(race) {
  const curvature = race.track.curvature[race.playerCar.sampleIndex];
  return curvature;
}

// Simulate forward in small hops, score each moment, and return the best
// time found for this scene's framing rule.
function findBestMoment(seed, scoreFrame, maxSeconds) {
  const race = createRace(seed);
  const fx = createEffects();
  drainEvents(race, fx);
  startRace(race);
  let bestTime = 0;
  let bestScore = -Infinity;
  let time = 0;
  const hop = 0.5;
  const stepsPerHop = Math.round(hop / STEP);
  while (time < maxSeconds && race.screen !== SCREEN_FINISHED) {
    for (let i = 0; i < stepsPerHop; i += 1) stepRace(race, autopilotInput(race), STEP);
    time += hop;
    if (race.screen !== SCREEN_RACING) continue;
    const score = scoreFrame(race);
    if (score > bestScore) {
      bestScore = score;
      bestTime = time;
    }
    if (race.playerCar.lap >= TOTAL_LAPS) break;
  }
  return { bestTime, bestScore };
}

function replayTo(seed, seconds) {
  const race = createRace(seed);
  const fx = createEffects();
  drainEvents(race, fx);
  startRace(race);
  let time = 0;
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    stepRace(race, autopilotInput(race), STEP);
    time += STEP;
    if (race.screen === SCREEN_FINISHED) break;
  }
  return { race, fx };
}

function replayUntilFinished(seed, maxSeconds) {
  const race = createRace(seed);
  const fx = createEffects();
  drainEvents(race, fx);
  startRace(race);
  let time = 0;
  const steps = Math.round(maxSeconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    stepRace(race, autopilotInput(race), STEP);
    time += STEP;
    if (race.screen === SCREEN_FINISHED) break;
  }
  return { race, fx };
}

// Stage `name` and return the frozen { race, fx } the renderer draws.
export function stageShot(name, seed = DEFAULT_SEED) {
  if (name === 'start') {
    const race = createRace(seed);
    const fx = createEffects();
    drainEvents(race, fx);
    startRace(race);
    // Two lights lit, cars on the grid, engines revving: the start itself.
    const steps = Math.round(1.7 / STEP);
    for (let i = 0; i < steps; i += 1) stepRace(race, { throttle: 0.4, brake: 0, steer: 0, drift: false }, STEP);
    return { race, fx };
  }
  if (name === 'finish') {
    return replayUntilFinished(seed, 240);
  }
  if (name === 'duel') {
    // Lap 3, on the main straight (samples wrap the line: the straight runs
    // from the last samples around to the first ones), the field still nose
    // to tail. The straight is samples 570-588 and 0-80; the final corner
    // ends at sample 569, so the window starts clear of it.
    const found = findBestMoment(seed, (race) => {
      if (race.playerCar.lap < 2) return -Infinity;
      const index = race.playerCar.sampleIndex;
      const onStraight = index < 80 || index > 575;
      if (!onStraight) return -Infinity;
      const spread = fieldSpread(race);
      return -spread + race.playerCar.progress * 0.001;
    }, 200);
    return replayTo(seed, found.bestTime);
  }
  // cover: mid-race, the player deep in a FAST corner with the field close.
  // The sweeper is the one corner taken flat out, so the speed readout reads
  // high and the speed lines show; slow corners make a dull cover.
  const found = findBestMoment(seed, (race) => {
    if (race.playerCar.lap < 1) return -Infinity;
    const speed = Math.abs(race.playerCar.forwardSpeed);
    if (speed < 200) return -Infinity;
    const corner = playerInCorner(race);
    if (corner < 0.004) return -Infinity;
    const spread = fieldSpread(race);
    return -spread + race.playerCar.progress * 0.001;
  }, 150);
  return replayTo(seed, found.bestTime);
}

export { SCREEN_COUNTDOWN, SCREEN_FINISHED, SCREEN_RACING };
