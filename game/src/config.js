// Astra Drift: Comet Shepherd — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const PLAYER = {
  radius: 16,
  speed: 420,
  accel: 2600,
  friction: 0.86,
  fireInterval: 0.16,
  rapidInterval: 0.07,
  bulletSpeed: 720,
  invulnerable: 1.6,
  shieldTime: 8,
  rapidTime: 9,
};

export const LIVES = 3;
export const MAX_LIVES = 5;

export const ENEMY = {
  mite: { radius: 17, speed: 95, hp: 2, points: 100, wobble: 55 },
  darter: { radius: 13, speed: 235, hp: 1, points: 150, wobble: 20 },
  spitter: { radius: 20, speed: 70, hp: 4, points: 250, wobble: 30, shotInterval: 2.2, bulletSpeed: 260 },
  boss: { radius: 64, speed: 55, hp: 90, points: 3000, shotInterval: 1.1, bulletSpeed: 300 },
};

export const WAVE = {
  baseMites: 6,
  mitesPerWave: 2,
  dartersFrom: 2,
  spittersFrom: 3,
  bossEvery: 5,
  spawnInterval: 0.85,
  breakSeconds: 2.2,
};

export const COMET = {
  radius: 22,
  speed: 110,
  hp: 6,
  safeBonus: 800,
  interval: 26,
};

export const PICKUP = {
  radius: 15,
  lifeChance: 0.16,
  rapidChance: 0.34,
  shieldChance: 0.34,
  drift: 40,
  lifetime: 11,
};

export const COMBO = { window: 2.6, maxMultiplier: 8 };

export const POOL = { enemies: 48, bullets: 160, enemyBullets: 120, pickups: 24, particles: 320, stars: 170 };

export const PALETTE = {
  backdrop: '#05030f',
  deepSpace: '#0a0620',
  nebulaA: 'rgba(88, 40, 160, 0.35)',
  nebulaB: 'rgba(20, 120, 150, 0.30)',
  nebulaC: 'rgba(180, 60, 120, 0.22)',
  star: '#dfe9ff',
  shipBody: '#37e0ff',
  shipWing: '#1b7fd4',
  shipGlow: '#9df3ff',
  bullet: '#ffe66d',
  enemyBullet: '#ff5da2',
  mite: '#ff7847',
  miteCore: '#ffd166',
  darter: '#ff4d6d',
  spitter: '#b388ff',
  boss: '#ff3860',
  bossCore: '#ffe66d',
  comet: '#b8f7ff',
  cometTail: '#5ec8ff',
  pickupLife: '#5dff8f',
  pickupRapid: '#ffd166',
  pickupShield: '#6db3ff',
  panel: 'rgba(10, 8, 32, 0.86)',
  panelEdge: '#37e0ff',
  text: '#f2f6ff',
  muted: '#a7b4d6',
  accent: '#ffe66d',
  danger: '#ff3860',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'astra-drift.best';
