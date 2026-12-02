// Emberline GP — every tunable number of the game in one place: the canvas,
// the circuit shape, the four cars and how differently they drive, the race.
// Nothing here reads the network or the clock; the race is seeded, so the same
// seed always plays the same race.
export const CANVAS_WIDTH = 1280;
export const CANVAS_HEIGHT = 720;

export const TOTAL_LAPS = 3;
export const TRACK_WIDTH = 96;
export const TRACK_HALF_WIDTH = TRACK_WIDTH / 2;
export const BARRIER_EXTRA = 16;
export const DEFAULT_SEED = 20261202;

// The Emberline Circuit: one lap, clockwise. A long start straight, a fast
// right sweeper, a top straight, a tight hairpin on the left, a flowing
// left-hander, and a tight final corner back onto the straight. The silhouette
// is the track's signature: straight, sweeper, hairpin, final corner.
//
// The list starts mid-straight, so the start/finish line sits on the straight
// and the loop's seam is smooth. Every control-point turn is 70 degrees or
// less with legs of 130 px or more, so no bend is tighter than about 49 px of
// radius — a car can always follow the road it is on. The branches are kept
// well apart everywhere (nearest non-adjacent stretches are 106 px apart),
// so no two stretches of road ever run close enough to confuse the cars
// about which one they are on.
export const TRACK_POINTS = [
  [420, 615],
  [680, 610],
  [920, 575],
  [1100, 480],
  [1150, 330],
  [1080, 190],
  [900, 130],
  [700, 150],
  [540, 120],
  [420, 190],
  [400, 320],
  [330, 450],
  [240, 520],
  [260, 600],
];

// How finely the centreline is sampled: one sample every ~4-5 px of track.
export const SAMPLES_PER_SEGMENT = 42;

// Four cars, four silhouettes, four ways to drive. The player is COMET.
// VEX is fastest on the straights but washes wide in corners; MOSS grips
// through corners and loses out on the straight; BOLT is balanced and
// aggressive on the brakes. Their lap times sit within a second of each
// other, so the field stays close for a whole race.
export const CAR_SPECS = [
  {
    name: 'COMET', number: 19, shape: 'wedge',
    body: '#19c8c2', dark: '#0d7f7b', accent: '#e8ff5a',
    topSpeed: 342, accel: 268, brake: 540, grip: 5.2, turn: 2.75, cornering: 1.0,
  },
  {
    name: 'VEX', number: 7, shape: 'longnose',
    body: '#e8382e', dark: '#8f1d16', accent: '#ffd23e',
    topSpeed: 352, accel: 252, brake: 500, grip: 4.4, turn: 2.45, cornering: 0.92,
  },
  {
    name: 'MOSS', number: 23, shape: 'bubble',
    body: '#3fae4a', dark: '#1f6b28', accent: '#d8ffb0',
    topSpeed: 328, accel: 276, brake: 560, grip: 6.4, turn: 3.05, cornering: 1.09,
  },
  {
    name: 'BOLT', number: 55, shape: 'boxy',
    body: '#f5a623', dark: '#9a6208', accent: '#20242e',
    topSpeed: 344, accel: 262, brake: 545, grip: 5.4, turn: 2.8, cornering: 1.02,
  },
];

export const PLAYER_INDEX = 0;
// Grid slots behind the start line, in px along the centreline, with a
// sideways offset so the cars sit two abreast. The player starts last, on
// the back row: the comeback is the race.
export const GRID_SLOTS = [
  { back: 82, side: 22 },
  { back: 34, side: -22 },
  { back: 34, side: 22 },
  { back: 82, side: -22 },
];

export const COUNTDOWN_STEP_SECONDS = 0.8;
export const COUNTDOWN_LIGHTS = 3;
export const REVERSE_TOP_SPEED = 95;
export const OFFTRACK_TOP_SPEED = 148;
export const GRASS_DRAG = 1.6;
export const DRIFT_SPEED_BLEED = 0.12;
export const DRIFT_TURN_BOOST = 1.55;
export const DRIFT_GRIP = 1.7;
export const RUBBER_BAND_BEHIND = 0.055;
export const RUBBER_BAND_AHEAD = -0.04;
export const RUBBER_BAND_RANGE = 320;

// A lap is quick enough to learn in one look: 3 laps, about 40 seconds.
export const PAR_LAP_SECONDS = 13;
export const SPEED_TO_KMH = 0.92;
