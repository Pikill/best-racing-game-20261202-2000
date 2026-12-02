// The race itself: the state machine (title, countdown, racing, finished),
// the grid, the laps, the positions and the clock. It owns no drawing and no
// sound: it calls the hooks the game wires up (effects, audio) and the caller
// draws whatever state it is in. One fixed step (1/120 s) advances everything,
// so a replay of the same inputs is the same race.
import {
  CAR_SPECS, COUNTDOWN_LIGHTS, COUNTDOWN_STEP_SECONDS, DEFAULT_SEED,
  GRID_SLOTS, PLAYER_INDEX, TOTAL_LAPS,
} from './config.js';
import { mulberry32 } from './random.js';
import { buildTrack } from './track.js';
import { advanceProgress, createCar, placeOnGrid, resetProgress, stepCar } from './car.js';
import { decideInput } from './driver.js';

export const STEP = 1 / 120;
export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACING = 'racing';
export const SCREEN_FINISHED = 'finished';

const LINE_OFFSETS = [-14, 10, 18, -6];

export function createRace(seed = DEFAULT_SEED) {
  const random = mulberry32(seed);
  const track = buildTrack();
  const cars = CAR_SPECS.map((spec) => createCar(spec, 0, 0, 0));
  const race = {
    seed,
    track,
    cars,
    playerCar: cars[PLAYER_INDEX],
    screen: SCREEN_TITLE,
    time: 0,
    countdown: 0,
    lightsLit: 0,
    raceTime: 0,
    positions: [0, 1, 2, 3],
    lapTimes: [[], [], [], []],
    bestLap: 0,
    winner: null,
    random,
    hooks: { onEvent: () => {}, onCountdown: () => {}, onFinish: () => {}, onLap: () => {} },
  };
  resetGrid(race);
  return race;
}

export function resetGrid(race) {
  race.cars.forEach((car, i) => {
    const slot = GRID_SLOTS[i % GRID_SLOTS.length];
    placeOnGrid(car, race.track, slot.back, slot.side);
    resetProgress(car, race.track);
    car.lap = 0;
    car.finished = false;
    car.finishTime = 0;
    car.lapStartTime = 0;
    car.lastLapTime = 0;
    race.lapTimes[i] = [];
  });
  race.screen = SCREEN_TITLE;
  race.time = 0;
  race.countdown = 0;
  race.lightsLit = 0;
  race.raceTime = 0;
  race.bestLap = 0;
  race.winner = null;
  updatePositions(race);
}

export function startRace(race) {
  resetGrid(race);
  race.screen = SCREEN_COUNTDOWN;
  race.countdown = COUNTDOWN_STEP_SECONDS * (COUNTDOWN_LIGHTS + 1);
  race.lightsLit = 0;
  race.hooks.onCountdown(0);
}

// Positions: a finished car ranks by its finish time, ahead of every car
// still racing; the rest rank by how far along the lap they are.
function updatePositions(race) {
  const order = race.cars
    .map((car, index) => ({ index, finished: car.finished, finishTime: car.finishTime, progress: car.progress }))
    .sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    })
    .map((entry) => entry.index);
  race.positions = order;
}

function finishCar(race, car, index) {
  car.finished = true;
  car.finishTime = race.raceTime;
  if (race.winner === null) {
    race.winner = index;
    race.hooks.onFinish(index);
  }
}

// One fixed step of the race. `playerInput` is the keyboard state for the
// player car; the AI drives the rest. Returns nothing; effects and sounds go
// out through the hooks.
export function stepRace(race, playerInput, dt = STEP) {
  race.time += dt;
  if (race.screen === SCREEN_COUNTDOWN) {
    race.countdown -= dt;
    const total = COUNTDOWN_STEP_SECONDS * (COUNTDOWN_LIGHTS + 1);
    const elapsed = total - race.countdown;
    const lit = Math.min(COUNTDOWN_LIGHTS, Math.floor(elapsed / COUNTDOWN_STEP_SECONDS));
    if (lit !== race.lightsLit) {
      race.lightsLit = lit;
      race.hooks.onCountdown(lit);
    }
    if (race.countdown <= 0) {
      race.screen = SCREEN_RACING;
      race.raceTime = 0;
      race.cars.forEach((car) => { car.lapStartTime = 0; });
      race.hooks.onCountdown(-1);
    }
    return;
  }
  if (race.screen !== SCREEN_RACING) return;
  race.raceTime += dt;

  race.cars.forEach((car, index) => {
    if (car.finished) return;
    const input = index === PLAYER_INDEX
      ? playerInput
      : decideInput(car, race.track, race, LINE_OFFSETS[index]);
    const events = stepCar(car, input, dt, race.track);
    for (const event of events) race.hooks.onEvent(event, car);
    // A lap's clock starts when the car first crosses the line, not at the
    // green light: the grid sits behind the line.
    if (!car.lapStarted && car.progress >= 0) {
      car.lapStarted = true;
      car.lapStartTime = race.raceTime;
    }
    if (advanceProgress(car, race.track)) {
      const lapTime = race.raceTime - car.lapStartTime;
      car.lapStartTime = race.raceTime;
      car.lastLapTime = lapTime;
      race.lapTimes[index].push(lapTime);
      if (index === PLAYER_INDEX) {
        if (race.bestLap === 0 || lapTime < race.bestLap) race.bestLap = lapTime;
        race.hooks.onLap(car.lap, lapTime);
      }
      if (car.lap >= TOTAL_LAPS) finishCar(race, car, index);
    }
  });
  updatePositions(race);
  if (race.playerCar.finished && race.screen === SCREEN_RACING) {
    race.screen = SCREEN_FINISHED;
  }
}

// The autopilot's input for the player car: used by the screenshot scenes,
// never during a real race.
export function autopilotInput(race) {
  return decideInput(race.playerCar, race.track, race, 0);
}

export function playerPosition(race) {
  return race.positions.indexOf(PLAYER_INDEX) + 1;
}

export function formatTime(seconds) {
  if (!seconds || seconds <= 0) return '--:--.---';
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  const whole = Math.floor(rest);
  const millis = Math.floor((rest - whole) * 1000);
  return `${minutes}:${String(whole).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

export function formatGap(seconds) {
  if (!seconds || seconds <= 0) return '';
  return `+${seconds.toFixed(1)}s`;
}
