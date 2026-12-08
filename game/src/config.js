// Top Football 7v7 — configuration: pitch geometry, teams, players, tuning.
// Everything in the game reads its numbers from here so the feel can be
// tuned in one place.

// ---- view (canvas) size ----
export const VIEW_W = 1280;
export const VIEW_H = 720;

// ---- pitch (world units; the goals stand on the left and right lines) ----
export const PITCH_W = 1000;
export const PITCH_H = 620;
export const GOAL_WIDTH = 148;          // distance between the posts
export const GOAL_DEPTH = 30;           // net box behind each goal line
export const BOX_W = 150;               // penalty box depth
export const BOX_H = 340;               // penalty box width
export const SIX_W = 56;                // six-yard box depth
export const SIX_H = 190;               // six-yard box width
export const CENTER_R = 82;             // centre circle radius
export const CORNER_R = 14;             // corner arc radius
export const PEN_R = 62;                // penalty spot distance from the line

// ---- broadcast world: the stadium bowl around the pitch ----
// World coordinates keep the pitch at (0,0)-(PITCH_W,PITCH_H); the bowl
// extends beyond it on every side. The whole rectangle is exactly 16:9 so
// the broadcast camera can frame pitch + stadium in a single shot.
export const WORLD_X = -268;            // left edge of the bowl
export const WORLD_Y = -172;            // top edge of the bowl
export const WORLD_W = 1536;            // 268 of apron/stands on each side
export const WORLD_H = 864;             // 172 above the pitch, 72 below

// ---- players & ball ----
export const PLAYER_R = 13;
export const FIGURE_H = 40;              // drawn figure height, world units
export const BALL_R = 7;
export const WALK_SPEED = 148;          // units per second, regular AI pace
export const HUMAN_SPEED = 176;
export const SPRINT_MULT = 1.38;
export const PLAYER_ACCEL = 900;
export const BALL_FRICTION = 1.15;      // exponential damping per second
export const PASS_SPEED = 540;
export const SHOT_MIN = 600;
export const SHOT_MAX = 1060;
export const MAX_CHARGE = 0.9;          // seconds to a full-power shot

// ---- camera framing: how many world units span the screen width ----
// The wide shot frames the whole bowl (title, full time). In play the
// broadcast camera tracks the ball much closer — about 60% of the pitch
// width — tightening in the final third and opening out at kickoff.
export const CAM_VIEW_WIDE = 735;        // kickoff: a little more context
export const CAM_VIEW_PLAY = 640;        // open play
export const CAM_VIEW_TIGHT = 565;       // attacks in the final third

// ---- match ----
export const MATCH_LENGTHS = [3, 5, 7]; // minutes, selectable on the title screen
export const TEAM_HOME = 0;
export const TEAM_AWAY = 1;

// Formation for one team attacking to the right: x is depth from its own
// goal (0..1 of the pitch), y is height (0..1). Mirrored for the away team.
export const FORMATION = [
  { role: 'GK', x: 0.035, y: 0.50 },
  { role: 'DF', x: 0.22, y: 0.28 },
  { role: 'DF', x: 0.22, y: 0.72 },
  { role: 'MD', x: 0.45, y: 0.38 },
  { role: 'MD', x: 0.45, y: 0.64 },
  { role: 'FW', x: 0.68, y: 0.32 },
  { role: 'FW', x: 0.68, y: 0.62 },
];

export const TEAMS = [
  {
    name: 'Sahara Strikers',
    short: 'SSA',
    kit: '#f2b21b',        // gold shirt
    trim: '#17130a',       // black band
    shorts: '#17130a',
    socks: '#f2b21b',
    gkKit: '#ff7a1a',
    players: [
      { num: 1, name: 'OMAR HADDAD' },
      { num: 4, name: 'YUSUF KARIM' },
      { num: 5, name: 'BILAL NASSER' },
      { num: 8, name: 'TARIQ AZIZ' },
      { num: 10, name: 'KARIM BENALI' },
      { num: 7, name: 'SAMI RAHAL' },
      { num: 9, name: 'ADAM SERHAN' },
    ],
  },
  {
    name: 'Teal Waves',
    short: 'TWL',
    kit: '#0fa3a8',        // teal shirt
    trim: '#ffffff',       // white band
    shorts: '#ffffff',
    socks: '#0fa3a8',
    gkKit: '#8b46c7',
    players: [
      { num: 1, name: 'LEO MARINO' },
      { num: 3, name: 'NICO FERRER' },
      { num: 6, name: 'PAOLO VITTI' },
      { num: 8, name: 'MARCO LUND' },
      { num: 11, name: 'ENZO RIVA' },
      { num: 7, name: 'TOMAS KADE' },
      { num: 9, name: 'IVAN SOLER' },
    ],
  },
];

// ---- weather settings (title screen choice) ----
export const WEATHERS = [
  { id: 'day', label: 'DAY', sky: '#79c25f', dark: false, rain: false },
  { id: 'night', label: 'NIGHT', sky: '#1d3a24', dark: true, rain: false },
  { id: 'rain', label: 'RAIN', sky: '#5d7d68', dark: false, rain: true },
];

// ---- tiny seeded RNG (mulberry32) so staged scenes and tests reproduce ----
export function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const dist2 = (ax, ay, bx, by) => {
  const dx = bx - ax, dy = by - ay;
  return dx * dx + dy * dy;
};
