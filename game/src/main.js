// Emberline GP — the wiring: input, race, effects, sound and the frame loop.
// A real race runs on a fixed 120 Hz step with rendering decoupled from it.
// With ?shot=<name> in the URL the game stages one deterministic screenshot
// scene instead and holds that frame.
import { CANVAS_HEIGHT, CANVAS_WIDTH, DEFAULT_SEED } from './config.js';
import { createRace, SCREEN_FINISHED, SCREEN_RACING, SCREEN_TITLE, STEP, startRace, stepRace, autopilotInput } from './race.js';
import { createEffects, addSkid, addSmoke, addSparks, stepEffects } from './effects.js';
import { createInput, insideButton } from './input.js';
import { createSoundEngine } from './audio.js';
import { drawFrame } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed')) || DEFAULT_SEED;

const input = createInput(canvas);
const sound = createSoundEngine();
const view = { race: null, fx: null, frame: 0, sound, hoverStart: false, hoverRestart: false, startButton: null, restartButton: null };

function wireRace(race, fx) {
  race.hooks.onEvent = (event) => {
    if (event.type === 'skid') addSkid(fx, event.x, event.y, event.heading);
    else if (event.type === 'smoke') addSmoke(fx, event.x, event.y, race.random);
    else if (event.type === 'spark') addSparks(fx, event.x, event.y, event.angle, race.random);
  };
  race.hooks.onCountdown = (light) => sound.countdownBeep(light);
  race.hooks.onFinish = () => sound.fanfare();
  race.hooks.onLap = (lap, lapTime) => {
    status.textContent = `Lap ${lap} complete in ${lapTime.toFixed(1)} seconds.`;
  };
}

function announceScreen(race) {
  if (race.screen === SCREEN_TITLE) status.textContent = 'Emberline GP. Press Enter or click Start Race to begin.';
  else if (race.screen === SCREEN_RACING) status.textContent = 'Racing. Lap 1 of 3.';
  else if (race.screen === SCREEN_FINISHED) status.textContent = 'Race finished. See the results on screen.';
}

if (shotName) {
  // A screenshot scene: stage it, draw it once, and hold the frame.
  const staged = stageShot(shotName, seed);
  view.race = staged.race;
  view.fx = staged.fx;
  wireRace(view.race, view.fx);
  drawFrame(ctx, view);
} else {
  const race = createRace(seed);
  const fx = createEffects();
  view.race = race;
  view.fx = fx;
  wireRace(race, fx);
  announceScreen(race);
  let lastScreen = race.screen;
  let accumulator = 0;
  let lastTime = performance.now();

  function frame(now) {
    const dt = Math.min(0.1, (now - lastTime) / 1000);
    lastTime = now;
    view.frame += 1;
    const click = input.consumeClick();
    if (click) sound.ensure();
    if (input.pressed('Enter') && race.screen === SCREEN_TITLE) {
      sound.ensure();
      startRace(race);
      announceScreen(race);
    }
    if (input.pressed('KeyR') && race.screen !== SCREEN_TITLE) {
      startRace(race);
      announceScreen(race);
    }
    if (input.pressed('KeyM')) sound.setMuted(!sound.muted);
    view.hoverStart = race.screen === SCREEN_TITLE && view.startButton !== null
      && input.mouse.x >= view.startButton.x && input.mouse.x <= view.startButton.x + view.startButton.width
      && input.mouse.y >= view.startButton.y && input.mouse.y <= view.startButton.y + view.startButton.height;
    view.hoverRestart = race.screen === SCREEN_FINISHED && view.restartButton !== null
      && input.mouse.x >= view.restartButton.x && input.mouse.x <= view.restartButton.x + view.restartButton.width
      && input.mouse.y >= view.restartButton.y && input.mouse.y <= view.restartButton.y + view.restartButton.height;
    if (click) {
      if (race.screen === SCREEN_TITLE && view.startButton && insideButton(click, view.startButton)) {
        sound.ensure();
        startRace(race);
        announceScreen(race);
      } else if (race.screen === SCREEN_FINISHED && view.restartButton && insideButton(click, view.restartButton)) {
        startRace(race);
        announceScreen(race);
      }
    }
    accumulator += dt;
    let steps = 0;
    while (accumulator >= STEP && steps < 12) {
      const drive = race.screen === SCREEN_RACING ? input.drive() : { throttle: 0, brake: 0, steer: 0, drift: false };
      stepRace(race, drive, STEP);
      stepEffects(fx, STEP);
      accumulator -= STEP;
      steps += 1;
    }
    if (race.screen !== lastScreen) {
      lastScreen = race.screen;
      announceScreen(race);
    }
    const player = race.playerCar;
    const speedRatio = Math.abs(player.forwardSpeed) / player.spec.topSpeed;
    sound.setEngine(speedRatio, race.screen === SCREEN_RACING ? input.drive().throttle : 0, race.screen === SCREEN_RACING);
    sound.setSkid(player.drifting && race.screen === SCREEN_RACING);
    drawFrame(ctx, view);
    input.endFrame();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
