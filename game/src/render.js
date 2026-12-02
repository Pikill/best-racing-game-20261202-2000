// Everything the player sees, drawn on one canvas: the sunset circuit, the
// four cars, the skid marks and smoke they leave, the HUD that stays off the
// road, and the title, countdown and results screens. The whole track is
// always in frame, so its shape reads in a single screenshot.
import {
  CANVAS_HEIGHT, CANVAS_WIDTH, COUNTDOWN_LIGHTS, COUNTDOWN_STEP_SECONDS,
  SPEED_TO_KMH, TOTAL_LAPS, TRACK_HALF_WIDTH, TRACK_WIDTH,
} from './config.js';
import { mulberry32 } from './random.js';
import { pointAtDistance } from './track.js';
import { formatGap, formatTime, playerPosition, SCREEN_COUNTDOWN, SCREEN_FINISHED, SCREEN_RACING, SCREEN_TITLE } from './race.js';

// Decorations are placed once, from the race seed, and cached on the race so
// every frame draws the same trees, tyre stacks and grandstand.
function decorations(race) {
  if (race.decor) return race.decor;
  const random = mulberry32(race.seed ^ 0x9e3779b9);
  const trees = [];
  const stacks = [];
  const track = race.track;
  function clearOfTrack(x, y, margin) {
    for (let i = 0; i < track.count; i += 24) {
      const s = track.samples[i];
      if (Math.hypot(s.x - x, s.y - y) < TRACK_HALF_WIDTH + margin) return false;
    }
    return true;
  }
  for (let i = 0; i < 90; i += 1) {
    const x = 20 + random() * (CANVAS_WIDTH - 40);
    const y = 80 + random() * (CANVAS_HEIGHT - 100);
    if (clearOfTrack(x, y, 26)) trees.push({ x, y, r: 9 + random() * 9 });
  }
  for (const corner of track.corners) {
    const s = track.samples[corner.peakIndex];
    const nx = -Math.sin(s.angle);
    const ny = Math.cos(s.angle);
    const side = random() > 0.5 ? 1 : -1;
    const x = s.x + nx * side * (TRACK_HALF_WIDTH + 30);
    const y = s.y + ny * side * (TRACK_HALF_WIDTH + 30);
    if (x > 30 && x < CANVAS_WIDTH - 30 && y > 90 && y < CANVAS_HEIGHT - 30) {
      stacks.push({ x, y });
    }
  }
  race.decor = { trees, stacks };
  return race.decor;
}

function strokeCentreline(ctx, track, width, style, dash) {
  ctx.beginPath();
  const samples = track.samples;
  ctx.moveTo(samples[0].x, samples[0].y);
  for (let i = 1; i < samples.length; i += 1) ctx.lineTo(samples[i].x, samples[i].y);
  ctx.closePath();
  ctx.lineWidth = width;
  ctx.strokeStyle = style;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (dash) ctx.setLineDash(dash);
  ctx.stroke();
  ctx.setLineDash([]);
}

function edgeOffsetPoints(track, side, from, to) {
  const points = [];
  const n = track.count;
  const count = ((to - from) % n + n) % n;
  for (let k = 0; k <= count; k += 1) {
    const s = track.samples[(from + k) % n];
    points.push([s.x - Math.sin(s.angle) * side * TRACK_HALF_WIDTH, s.y + Math.cos(s.angle) * side * TRACK_HALF_WIDTH]);
  }
  return points;
}

function strokePoints(ctx, points, width, style, dash, dashOffset = 0) {
  if (points.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i][0], points[i][1]);
  ctx.lineWidth = width;
  ctx.strokeStyle = style;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'butt';
  if (dash) {
    ctx.setLineDash(dash);
    ctx.lineDashOffset = dashOffset;
  }
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.lineDashOffset = 0;
}

function drawGrass(ctx, race) {
  ctx.fillStyle = '#2f6b33';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  // Mow stripes: wide diagonal bands, slightly different greens.
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  ctx.clip();
  for (let i = -8; i < 20; i += 1) {
    if (i % 2 === 0) continue;
    ctx.fillStyle = 'rgba(255,255,255,0.045)';
    ctx.beginPath();
    ctx.moveTo(i * 140, 0);
    ctx.lineTo(i * 140 + 70, 0);
    ctx.lineTo(i * 140 + 70 - CANVAS_HEIGHT, CANVAS_HEIGHT);
    ctx.lineTo(i * 140 - CANVAS_HEIGHT, CANVAS_HEIGHT);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  // A still pond in the top-left field, and the warm sunset wash.
  ctx.fillStyle = '#3d7f8e';
  ctx.beginPath();
  ctx.ellipse(150, 92, 52, 30, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath();
  ctx.ellipse(138, 84, 26, 10, -0.3, 0, Math.PI * 2);
  ctx.fill();
  const wash = ctx.createLinearGradient(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  wash.addColorStop(0, 'rgba(255,150,60,0.07)');
  wash.addColorStop(0.6, 'rgba(255,150,60,0.0)');
  wash.addColorStop(1, 'rgba(20,20,60,0.08)');
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
}

function drawTrack(ctx, race) {
  const track = race.track;
  // Asphalt ribbon, then its pale edge lines and the dashed centre line.
  strokeCentreline(ctx, track, TRACK_WIDTH, '#3b3e47', null);
  strokeCentreline(ctx, track, TRACK_WIDTH - 8, '#43464f', null);
  strokeCentreline(ctx, track, 3, 'rgba(255,255,255,0.4)', [26, 30]);
  // Red/white kerbs on the corners: the same edge line twice, dashed red and
  // dashed white, half a dash apart.
  for (const corner of track.corners) {
    const from = corner.start - 6;
    const to = corner.end + 6;
    for (const side of [-1, 1]) {
      const edge = edgeOffsetPoints(track, side, from, to);
      strokePoints(ctx, edge, 7, '#d23b2e', [16, 16], 0);
      strokePoints(ctx, edge, 7, '#f2ede2', [16, 16], 16);
    }
  }
  // Braking chevrons before each corner: three amber arrows on the asphalt,
  // closing in on the bend, so the braking zone reads before the corner does.
  // The distances are true distances along the lap, read from the corner's
  // own first sample.
  for (const corner of track.corners) {
    const cornerDistance = track.samples[corner.start].distance;
    for (let k = 1; k <= 3; k += 1) {
      const p = pointAtDistance(track, cornerDistance - k * 46);
      drawChevron(ctx, p.x, p.y, p.angle, 15 - k * 2);
    }
  }
  drawStartLine(ctx, track);
  drawCornerNames(ctx);
}

function drawChevron(ctx, x, y, angle, size) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = 'rgba(255,190,40,0.9)';
  ctx.beginPath();
  ctx.moveTo(size, 0);
  ctx.lineTo(-size * 0.6, -size * 0.75);
  ctx.lineTo(-size * 0.1, 0);
  ctx.lineTo(-size * 0.6, size * 0.75);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawStartLine(ctx, track) {
  const s = track.samples[0];
  const angle = s.angle;
  const cols = 8;
  const rows = 2;
  const cellW = TRACK_WIDTH / cols;
  const cellH = 12;
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(angle);
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#f5f2e8' : '#15161a';
      ctx.fillRect(-TRACK_HALF_WIDTH + c * cellW, -cellH + r * cellH, cellW, cellH);
    }
  }
  ctx.restore();
}

function drawCornerNames(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('HAIRPIN', 500, 250);
  ctx.fillText('SWEEPER', 1010, 420);
  ctx.restore();
}

function drawDecor(ctx, race) {
  const decor = decorations(race);
  // Grandstand below the main straight's right half, with a crowd of dots.
  // It sits clear of the road (the straight runs at y ~610), of the speed
  // readout (which starts at x 1090) and of the controls hint (bottom left).
  ctx.fillStyle = '#5d4a68';
  ctx.fillRect(740, 672, 320, 30);
  ctx.fillStyle = '#7a6390';
  ctx.fillRect(740, 672, 320, 9);
  const crowd = mulberry32(race.seed ^ 0x51ab);
  for (let i = 0; i < 100; i += 1) {
    ctx.fillStyle = `hsl(${Math.floor(crowd() * 360)}, 70%, ${55 + crowd() * 25}%)`;
    ctx.fillRect(746 + crowd() * 308, 676 + crowd() * 22, 3, 3);
  }
  for (const stack of decor.stacks) {
    ctx.fillStyle = '#1d1f24';
    ctx.beginPath();
    ctx.arc(stack.x, stack.y, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3a3d44';
    ctx.beginPath();
    ctx.arc(stack.x, stack.y, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#15161a';
    ctx.beginPath();
    ctx.arc(stack.x, stack.y, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const tree of decor.trees) {
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.ellipse(tree.x + 3, tree.y + 4, tree.r, tree.r * 0.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#256b2a';
    ctx.beginPath();
    ctx.arc(tree.x, tree.y, tree.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3d8a3f';
    ctx.beginPath();
    ctx.arc(tree.x - tree.r * 0.25, tree.y - tree.r * 0.25, tree.r * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSkidsAndSmoke(ctx, fx) {
  for (const mark of fx.skids) {
    ctx.save();
    ctx.translate(mark.x, mark.y);
    ctx.rotate(mark.heading);
    ctx.strokeStyle = `rgba(15,15,18,${0.5 * mark.life})`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-8, -7);
    ctx.lineTo(8, -7);
    ctx.moveTo(-8, 7);
    ctx.lineTo(8, 7);
    ctx.stroke();
    ctx.restore();
  }
  for (const puff of fx.smoke) {
    ctx.fillStyle = `rgba(235,235,230,${0.28 * puff.life})`;
    ctx.beginPath();
    ctx.arc(puff.x, puff.y, puff.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const spark of fx.sparks) {
    ctx.strokeStyle = `rgba(255,190,60,${spark.life})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(spark.x, spark.y);
    ctx.lineTo(spark.x - spark.vx * 0.03, spark.y - spark.vy * 0.03);
    ctx.stroke();
  }
}

function carBodyPath(ctx, shape) {
  ctx.beginPath();
  if (shape === 'wedge') {
    ctx.moveTo(18, 0);
    ctx.lineTo(10, -8);
    ctx.lineTo(-12, -9);
    ctx.lineTo(-17, -6);
    ctx.lineTo(-17, 6);
    ctx.lineTo(-12, 9);
    ctx.lineTo(10, 8);
  } else if (shape === 'longnose') {
    ctx.moveTo(19, -3);
    ctx.lineTo(19, 3);
    ctx.lineTo(6, 8);
    ctx.lineTo(-13, 8);
    ctx.lineTo(-17, 5);
    ctx.lineTo(-17, -5);
    ctx.lineTo(-13, -8);
    ctx.lineTo(6, -8);
  } else if (shape === 'bubble') {
    ctx.moveTo(14, -4);
    ctx.quadraticCurveTo(18, 0, 14, 4);
    ctx.quadraticCurveTo(8, 9, -2, 9);
    ctx.quadraticCurveTo(-15, 9, -16, 3);
    ctx.lineTo(-16, -3);
    ctx.quadraticCurveTo(-15, -9, -2, -9);
    ctx.quadraticCurveTo(8, -9, 14, -4);
  } else {
    ctx.moveTo(17, -7);
    ctx.lineTo(17, 7);
    ctx.lineTo(-15, 8);
    ctx.lineTo(-17, 5);
    ctx.lineTo(-17, -5);
    ctx.lineTo(-15, -8);
  }
  ctx.closePath();
}

function drawCar(ctx, car) {
  const spec = car.spec;
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(1, 3, 18, 10, car.heading, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(car.heading);
  // Wheels: the front pair turns with the steering.
  ctx.fillStyle = '#141519';
  const wheel = (wx, wy, steer) => {
    ctx.save();
    ctx.translate(wx, wy);
    ctx.rotate(steer);
    ctx.fillRect(-5, -2.5, 10, 5);
    ctx.restore();
  };
  wheel(11, -9, car.steerAngle * 0.5);
  wheel(11, 9, car.steerAngle * 0.5);
  wheel(-11, -9, 0);
  wheel(-11, 9, 0);
  carBodyPath(ctx, spec.shape);
  ctx.fillStyle = spec.body;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = spec.dark;
  ctx.stroke();
  // Nose stripe and cockpit, then the rear wing in the accent colour.
  ctx.fillStyle = spec.accent;
  ctx.fillRect(8, -2, 8, 4);
  ctx.fillStyle = '#1c2430';
  ctx.beginPath();
  ctx.ellipse(0, 0, 6.5, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = spec.accent;
  ctx.fillRect(-19, -9, 4, 18);
  ctx.fillStyle = '#fff';
  ctx.font = '700 9px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(spec.number), -1, 0.5);
  ctx.restore();
}

function drawSpeedLines(ctx, race, frame) {
  const player = race.playerCar;
  const speed = Math.abs(player.forwardSpeed);
  if (speed < 250 || race.screen !== SCREEN_RACING) return;
  const strength = (speed - 250) / 100;
  ctx.save();
  ctx.strokeStyle = `rgba(255,255,255,${0.35 * strength})`;
  ctx.lineWidth = 2;
  for (let i = 0; i < 10; i += 1) {
    const seed = (frame * 7 + i * 131) % 997;
    const x = (seed * 37) % CANVAS_WIDTH;
    const y = (seed * 91) % CANVAS_HEIGHT;
    const len = 18 + ((seed * 13) % 30);
    const dx = -Math.cos(player.heading) * len;
    const dy = -Math.sin(player.heading) * len;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + dx, y + dy);
    ctx.stroke();
  }
  ctx.restore();
}

function drawHud(ctx, race, sound) {
  const player = race.playerCar;
  const lap = Math.min(TOTAL_LAPS, player.lap + 1);
  const pos = playerPosition(race);
  // Top bar: lap, position, clock — kept above the top straight, off the road.
  ctx.fillStyle = 'rgba(12,16,12,0.72)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, 62);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = '700 26px system-ui, sans-serif';
  ctx.fillText(`LAP ${lap}/${TOTAL_LAPS}`, 18, 40);
  ctx.fillStyle = pos === 1 ? '#ffd23e' : '#fff';
  ctx.font = '800 30px system-ui, sans-serif';
  ctx.fillText(`P${pos}/4`, 168, 42);
  ctx.fillStyle = '#fff';
  ctx.font = '600 20px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`TIME ${formatTime(race.raceTime)}`, 640, 38);
  ctx.fillText(`BEST ${formatTime(race.bestLap)}`, 640, 58);
  ctx.textAlign = 'right';
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText(sound.muted ? 'M: SOUND OFF' : 'M: SOUND ON', CANVAS_WIDTH - 18, 40);
  // Position tower, top left on the grass below the pond: wide enough that
  // the gap to the leader never runs off its edge.
  ctx.textAlign = 'left';
  const leaderProgress = race.cars[race.positions[0]].progress;
  race.positions.forEach((carIndex, rank) => {
    const car = race.cars[carIndex];
    const y = 130 + rank * 30;
    ctx.fillStyle = carIndex === 0 ? 'rgba(25,200,194,0.9)' : 'rgba(12,16,12,0.66)';
    ctx.fillRect(18, y, 150, 26);
    ctx.fillStyle = '#fff';
    ctx.font = '700 16px system-ui, sans-serif';
    ctx.fillText(`P${rank + 1}  ${car.spec.name}`, 26, y + 19);
    if (rank > 0) {
      const gapSeconds = Math.max(0, (leaderProgress - car.progress) / 300);
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.font = '600 13px system-ui, sans-serif';
      ctx.fillText(formatGap(gapSeconds), 130, y + 18);
    }
  });
  // Speed readout, bottom right on the grass: big enough to read at a glance.
  const kmh = Math.round(Math.abs(player.forwardSpeed) * SPEED_TO_KMH);
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(12,16,12,0.72)';
  ctx.fillRect(1090, 636, 172, 66);
  ctx.fillStyle = '#ffd23e';
  ctx.font = '800 40px system-ui, sans-serif';
  ctx.fillText(String(kmh), 1196, 678);
  ctx.fillStyle = '#fff';
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.fillText('km/h', 1252, 678);
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillText(player.drifting ? 'DRIFT!' : (player.offTrack ? 'OFF TRACK' : 'EMBERLINE CIRCUIT'), 1252, 696);
  // Controls hint, bottom left on the grass.
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillText('Arrows / WASD drive · SPACE drift · R restart · M sound', 18, 700);
}

function drawCountdownLights(ctx, race) {
  const total = COUNTDOWN_STEP_SECONDS * (COUNTDOWN_LIGHTS + 1);
  const elapsed = total - race.countdown;
  const lit = Math.min(COUNTDOWN_LIGHTS, Math.floor(elapsed / COUNTDOWN_STEP_SECONDS));
  const go = race.countdown <= 0 && race.screen === SCREEN_RACING && race.raceTime < 0.7;
  ctx.save();
  ctx.fillStyle = 'rgba(12,16,12,0.55)';
  const boxW = COUNTDOWN_LIGHTS * 64 + 32;
  ctx.fillRect((CANVAS_WIDTH - boxW) / 2, 96, boxW, 84);
  for (let i = 0; i < COUNTDOWN_LIGHTS; i += 1) {
    const x = (CANVAS_WIDTH - boxW) / 2 + 32 + i * 64 + 16;
    const on = i < lit;
    ctx.beginPath();
    ctx.arc(x, 138, 22, 0, Math.PI * 2);
    ctx.fillStyle = on ? '#ff2e1f' : '#3a1512';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#1a0d0b';
    ctx.stroke();
    if (on) {
      ctx.fillStyle = 'rgba(255,80,60,0.35)';
      ctx.beginPath();
      ctx.arc(x, 138, 28, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (go) {
    ctx.fillStyle = '#37e05a';
    ctx.font = '800 64px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('GO!', CANVAS_WIDTH / 2, 300);
  }
  ctx.restore();
}

function drawTitle(ctx, race, hoverStart) {
  ctx.fillStyle = 'rgba(8,12,10,0.62)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = '800 76px system-ui, sans-serif';
  ctx.fillText('EMBERLINE GP', CANVAS_WIDTH / 2, 210);
  ctx.fillStyle = '#fff';
  ctx.font = '600 26px system-ui, sans-serif';
  ctx.fillText('Sunset Circuit Sprint — 3 laps, 4 cars, one hairpin', CANVAS_WIDTH / 2, 252);
  // The four cars, lined up so their silhouettes read before the race does.
  race.cars.forEach((car, i) => {
    const x = CANVAS_WIDTH / 2 - 210 + i * 140;
    drawCar(ctx, { spec: car.spec, x, y: 330, heading: 0, steerAngle: 0 });
    ctx.fillStyle = '#fff';
    ctx.font = '700 18px system-ui, sans-serif';
    ctx.fillText(car.spec.name, x, 372);
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.font = '600 14px system-ui, sans-serif';
    ctx.fillText(i === 0 ? 'YOU · balanced' : i === 1 ? 'fast straights' : i === 2 ? 'corner grip' : 'late braker', x, 394);
  });
  ctx.fillStyle = '#fff';
  ctx.font = '600 20px system-ui, sans-serif';
  ctx.fillText('Arrows / WASD to drive · SPACE to drift · brake early for the hairpin', CANVAS_WIDTH / 2, 448);
  const button = { x: CANVAS_WIDTH / 2 - 110, y: 486, width: 220, height: 62 };
  ctx.fillStyle = hoverStart ? '#ffd23e' : '#f5a623';
  ctx.fillRect(button.x, button.y, button.width, button.height);
  ctx.fillStyle = '#20160a';
  ctx.font = '800 28px system-ui, sans-serif';
  ctx.fillText('START RACE', CANVAS_WIDTH / 2, button.y + 41);
  return button;
}

function drawResults(ctx, race, hoverRestart) {
  ctx.fillStyle = 'rgba(8,12,10,0.66)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  const player = race.playerCar;
  const pos = playerPosition(race);
  const panel = { x: 330, y: 110, width: 620, height: 460 };
  ctx.fillStyle = '#141a15';
  ctx.fillRect(panel.x, panel.y, panel.width, panel.height);
  ctx.strokeStyle = '#ffd23e';
  ctx.lineWidth = 3;
  ctx.strokeRect(panel.x, panel.y, panel.width, panel.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = pos === 1 ? '#ffd23e' : '#fff';
  ctx.font = '800 52px system-ui, sans-serif';
  ctx.fillText(pos === 1 ? 'YOU WIN!' : `FINISHED P${pos}`, CANVAS_WIDTH / 2, panel.y + 66);
  ctx.fillStyle = '#fff';
  ctx.font = '600 22px system-ui, sans-serif';
  ctx.fillText(`Final time ${formatTime(player.finishTime)}   ·   Best lap ${formatTime(race.bestLap)}`, CANVAS_WIDTH / 2, panel.y + 104);
  // The full classification, winner first.
  ctx.textAlign = 'left';
  race.positions.forEach((carIndex, rank) => {
    const car = race.cars[carIndex];
    const y = panel.y + 150 + rank * 40;
    ctx.fillStyle = carIndex === 0 ? 'rgba(25,200,194,0.25)' : 'rgba(255,255,255,0.05)';
    ctx.fillRect(panel.x + 24, y - 24, panel.width - 48, 32);
    ctx.fillStyle = '#fff';
    ctx.font = '700 20px system-ui, sans-serif';
    const gap = rank === 0 ? formatTime(car.finishTime) : formatGap(car.finishTime - race.cars[race.positions[0]].finishTime);
    ctx.fillText(`P${rank + 1}  ${car.spec.name}  #${car.spec.number}`, panel.x + 40, y);
    ctx.textAlign = 'right';
    ctx.fillText(gap, panel.x + panel.width - 40, y);
    ctx.textAlign = 'left';
  });
  const button = { x: CANVAS_WIDTH / 2 - 110, y: panel.y + 330, width: 220, height: 56 };
  ctx.fillStyle = hoverRestart ? '#ffd23e' : '#f5a623';
  ctx.fillRect(button.x, button.y, button.width, button.height);
  ctx.fillStyle = '#20160a';
  ctx.font = '800 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('RACE AGAIN', CANVAS_WIDTH / 2, button.y + 38);
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillText('or press R', CANVAS_WIDTH / 2, button.y + 82);
  return button;
}

export function drawFrame(ctx, view) {
  const { race, fx, frame } = view;
  drawGrass(ctx, race);
  drawTrack(ctx, race);
  drawDecor(ctx, race);
  drawSkidsAndSmoke(ctx, fx);
  const order = [...race.cars].sort((a, b) => a.y - b.y);
  for (const car of order) drawCar(ctx, car);
  drawSpeedLines(ctx, race, frame);
  if (race.screen === SCREEN_RACING || race.screen === SCREEN_FINISHED) drawHud(ctx, race, view.sound);
  if (race.screen === SCREEN_COUNTDOWN) {
    drawHud(ctx, race, view.sound);
    drawCountdownLights(ctx, race);
  }
  if (race.screen === SCREEN_TITLE) {
    view.startButton = drawTitle(ctx, race, view.hoverStart);
  } else {
    view.startButton = null;
  }
  if (race.screen === SCREEN_FINISHED) {
    view.restartButton = drawResults(ctx, race, view.hoverRestart);
  } else {
    view.restartButton = null;
  }
}
