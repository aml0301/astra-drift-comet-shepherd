// The game's rules and state, with no drawing and no browser in it: the
// shepherd ship, void mites, darters, spitters, the Maw boss, the comet to
// guard, bullets, pickups and particles. step() advances one fixed step and
// returns what happened as bit flags, so the caller can react (sound, screens)
// without the world knowing about them. Pools are allocated once at boot.
import { COMBO, COMET, ENEMY, FIELD, LIVES, MAX_LIVES, PICKUP, PLAYER, POOL, WAVE } from './config.js';
import { randomRange } from './random.js';

export const KIND_MITE = 'mite';
export const KIND_DARTER = 'darter';
export const KIND_SPITTER = 'spitter';
export const KIND_BOSS = 'boss';

export const PICKUP_LIFE = 'life';
export const PICKUP_RAPID = 'rapid';
export const PICKUP_SHIELD = 'shield';

export const EVENT_SHOOT = 1;
export const EVENT_ENEMY_HIT = 2;
export const EVENT_EXPLODE = 4;
export const EVENT_BOSS_EXPLODE = 8;
export const EVENT_PLAYER_HIT = 16;
export const EVENT_PICKUP = 32;
export const EVENT_COMET_SAFE = 64;
export const EVENT_WAVE_CLEAR = 128;
export const EVENT_GAME_OVER = 256;

function distanceSquared(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

function makePool(count, factory) {
  const pool = [];
  for (let i = 0; i < count; i += 1) pool.push(factory());
  return pool;
}

function freeSlot(pool) {
  for (const item of pool) if (!item.active) return item;
  return null;
}

export function createWorld(random) {
  const player = {
    x: FIELD.width / 2, y: FIELD.height / 2, vx: 0, vy: 0,
    angle: -Math.PI / 2, radius: PLAYER.radius,
    invulnerable: 0, shield: 0, rapid: 0, fireTimer: 0, thrust: 0,
  };
  const enemies = makePool(POOL.enemies, () => ({ active: false, kind: KIND_MITE, x: 0, y: 0, vx: 0, vy: 0, radius: 16, hp: 1, maxHp: 1, phase: 0, shotTimer: 0, flash: 0 }));
  const bullets = makePool(POOL.bullets, () => ({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0 }));
  const enemyBullets = makePool(POOL.enemyBullets, () => ({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0 }));
  const pickups = makePool(POOL.pickups, () => ({ active: false, kind: PICKUP_RAPID, x: 0, y: 0, vx: 0, vy: 0, life: 0, spin: 0 }));
  const particles = makePool(POOL.particles, () => ({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 3, color: '#ffffff' }));
  const comet = { active: false, x: 0, y: 0, vx: 0, vy: 0, hp: COMET.hp, timer: COMET.interval * 0.4 };

  const state = {
    player, enemies, bullets, enemyBullets, pickups, particles, comet,
    score: 0, lives: LIVES, wave: 1, elapsed: 0,
    combo: 0, comboTimer: 0, multiplier: 1,
    toSpawn: 0, spawnTimer: 0, breakTimer: 0, boss: null,
    kills: 0, cometsSaved: 0, shake: 0, waveBanner: 0,
  };

  function burst(x, y, count, color, speed, size, life) {
    for (let i = 0; i < count; i += 1) {
      const particle = freeSlot(particles);
      if (!particle) return;
      const angle = random() * Math.PI * 2;
      const velocity = randomRange(random, speed * 0.25, speed);
      particle.active = true;
      particle.x = x; particle.y = y;
      particle.vx = Math.cos(angle) * velocity;
      particle.vy = Math.sin(angle) * velocity;
      particle.maxLife = particle.life = randomRange(random, life * 0.4, life);
      particle.size = randomRange(random, size * 0.5, size);
      particle.color = color;
    }
  }

  function addScore(points) {
    state.score += points * state.multiplier;
  }

  function registerKill() {
    state.combo += 1;
    state.comboTimer = COMBO.window;
    state.multiplier = Math.min(COMBO.maxMultiplier, 1 + Math.floor(state.combo / 4));
    state.kills += 1;
  }

  function waveComposition(wave) {
    const list = [];
    if (wave % WAVE.bossEvery === 0) {
      list.push(KIND_BOSS);
      for (let i = 0; i < 4 + wave; i += 1) list.push(KIND_MITE);
      return list;
    }
    const mites = WAVE.baseMites + WAVE.mitesPerWave * (wave - 1);
    for (let i = 0; i < mites; i += 1) list.push(KIND_MITE);
    if (wave >= WAVE.dartersFrom) for (let i = 0; i < wave; i += 1) list.push(KIND_DARTER);
    if (wave >= WAVE.spittersFrom) for (let i = 0; i < Math.floor(wave / 2); i += 1) list.push(KIND_SPITTER);
    return list;
  }

  let spawnQueue = [];

  function startWave(wave) {
    state.wave = wave;
    spawnQueue = waveComposition(wave);
    state.toSpawn = spawnQueue.length;
    state.spawnTimer = 0.4;
    state.waveBanner = 2.4;
    state.boss = null;
  }

  function reset() {
    player.x = FIELD.width / 2; player.y = FIELD.height / 2;
    player.vx = 0; player.vy = 0; player.angle = -Math.PI / 2;
    player.invulnerable = 0; player.shield = 0; player.rapid = 0; player.fireTimer = 0;
    for (const pool of [enemies, bullets, enemyBullets, pickups, particles]) {
      for (const item of pool) item.active = false;
    }
    comet.active = false; comet.timer = COMET.interval * 0.4;
    state.score = 0; state.lives = LIVES; state.elapsed = 0;
    state.combo = 0; state.comboTimer = 0; state.multiplier = 1;
    state.kills = 0; state.cometsSaved = 0; state.shake = 0; state.breakTimer = 0;
    startWave(1);
  }

  function edgeSpawnPoint() {
    const side = Math.floor(random() * 4);
    if (side === 0) return { x: random() * FIELD.width, y: -30 };
    if (side === 1) return { x: random() * FIELD.width, y: FIELD.height + 30 };
    if (side === 2) return { x: -30, y: random() * FIELD.height };
    return { x: FIELD.width + 30, y: random() * FIELD.height };
  }

  function spawnEnemy(kind) {
    const enemy = freeSlot(enemies);
    if (!enemy) return;
    const spec = ENEMY[kind];
    const point = edgeSpawnPoint();
    enemy.active = true; enemy.kind = kind;
    enemy.x = point.x; enemy.y = point.y; enemy.vx = 0; enemy.vy = 0;
    enemy.radius = spec.radius;
    enemy.maxHp = enemy.hp = spec.hp + (kind === KIND_BOSS ? (state.wave / WAVE.bossEvery - 1) * 40 : 0);
    enemy.phase = random() * Math.PI * 2;
    enemy.shotTimer = randomRange(random, 0.8, 1.6);
    enemy.flash = 0;
    if (kind === KIND_BOSS) state.boss = enemy;
  }

  function spawnPickup(x, y) {
    const roll = random();
    const kind = roll < PICKUP.lifeChance ? PICKUP_LIFE
      : roll < PICKUP.lifeChance + PICKUP.rapidChance ? PICKUP_RAPID
      : roll < PICKUP.lifeChance + PICKUP.rapidChance + PICKUP.shieldChance ? PICKUP_SHIELD : null;
    if (!kind) return;
    const pickup = freeSlot(pickups);
    if (!pickup) return;
    pickup.active = true; pickup.kind = kind;
    pickup.x = x; pickup.y = y;
    pickup.vx = randomRange(random, -PICKUP.drift, PICKUP.drift);
    pickup.vy = randomRange(random, -PICKUP.drift, PICKUP.drift);
    pickup.life = PICKUP.lifetime; pickup.spin = random() * Math.PI * 2;
  }

  function fireBullet(angle) {
    const bullet = freeSlot(bullets);
    if (!bullet) return false;
    bullet.active = true;
    bullet.x = player.x + Math.cos(angle) * (player.radius + 4);
    bullet.y = player.y + Math.sin(angle) * (player.radius + 4);
    bullet.vx = Math.cos(angle) * PLAYER.bulletSpeed + player.vx * 0.35;
    bullet.vy = Math.sin(angle) * PLAYER.bulletSpeed + player.vy * 0.35;
    bullet.life = 1.1;
    return true;
  }

  function enemyShoot(enemy, targetX, targetY, speed) {
    const bullet = freeSlot(enemyBullets);
    if (!bullet) return;
    const angle = Math.atan2(targetY - enemy.y, targetX - enemy.x);
    bullet.active = true;
    bullet.x = enemy.x; bullet.y = enemy.y;
    bullet.vx = Math.cos(angle) * speed;
    bullet.vy = Math.sin(angle) * speed;
    bullet.life = 4;
  }

  function hurtPlayer(events) {
    if (player.invulnerable > 0) return events;
    if (player.shield > 0) {
      player.shield = 0;
      player.invulnerable = PLAYER.invulnerable;
      burst(player.x, player.y, 18, '#6db3ff', 260, 4, 0.5);
      return events | EVENT_PLAYER_HIT;
    }
    state.lives -= 1;
    state.combo = 0; state.multiplier = 1;
    state.shake = 14;
    player.invulnerable = PLAYER.invulnerable;
    burst(player.x, player.y, 26, '#37e0ff', 320, 5, 0.7);
    events |= EVENT_PLAYER_HIT;
    if (state.lives <= 0) {
      burst(player.x, player.y, 60, '#ffe66d', 420, 6, 1.1);
      burst(player.x, player.y, 40, '#ff7847', 300, 5, 0.9);
      state.shake = 22;
      events |= EVENT_GAME_OVER;
    }
    return events;
  }

  function killEnemy(enemy, events) {
    enemy.active = false;
    const spec = ENEMY[enemy.kind];
    addScore(spec.points);
    registerKill();
    const color = enemy.kind === KIND_MITE ? '#ff7847' : enemy.kind === KIND_DARTER ? '#ff4d6d' : enemy.kind === KIND_SPITTER ? '#b388ff' : '#ff3860';
    burst(enemy.x, enemy.y, enemy.kind === KIND_BOSS ? 70 : 16, color, enemy.kind === KIND_BOSS ? 460 : 280, enemy.kind === KIND_BOSS ? 7 : 4, enemy.kind === KIND_BOSS ? 1.2 : 0.6);
    burst(enemy.x, enemy.y, 8, '#ffe66d', 200, 3, 0.4);
    spawnPickup(enemy.x, enemy.y);
    if (enemy.kind === KIND_BOSS) {
      state.boss = null;
      state.shake = 18;
      events |= EVENT_BOSS_EXPLODE;
    } else {
      events |= EVENT_EXPLODE;
    }
    return events;
  }

  /**
   * One fixed step. `control` is { moveX, moveY, aimX, aimY, firing } in field
   * coordinates. With `harmless` set (the title screen's backdrop) enemies
   * drift but nothing shoots, collides or scores.
   */
  function step(dt, control, harmless) {
    let events = 0;
    state.elapsed += dt;
    if (state.waveBanner > 0) state.waveBanner = Math.max(0, state.waveBanner - dt);
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 30);
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) { state.combo = 0; state.multiplier = 1; }
    }

    // --- ship movement: accelerate toward the steering direction, glide otherwise
    const moveLength = Math.hypot(control.moveX, control.moveY) || 1;
    const wantX = (control.moveX / moveLength) * PLAYER.speed;
    const wantY = (control.moveY / moveLength) * PLAYER.speed;
    const steering = control.moveX !== 0 || control.moveY !== 0;
    if (steering) {
      player.vx += (wantX - player.vx) * Math.min(1, (PLAYER.accel / PLAYER.speed) * dt);
      player.vy += (wantY - player.vy) * Math.min(1, (PLAYER.accel / PLAYER.speed) * dt);
    } else {
      const keep = Math.pow(PLAYER.friction, dt * 60);
      player.vx *= keep; player.vy *= keep;
    }
    player.x = Math.min(FIELD.width - player.radius, Math.max(player.radius, player.x + player.vx * dt));
    player.y = Math.min(FIELD.height - player.radius, Math.max(player.radius, player.y + player.vy * dt));
    player.thrust = Math.min(1, Math.hypot(player.vx, player.vy) / PLAYER.speed);
    if (control.aimX !== null && control.aimX !== undefined) {
      player.angle = Math.atan2(control.aimY - player.y, control.aimX - player.x);
    } else if (steering) {
      player.angle = Math.atan2(player.vy, player.vx);
    }
    if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);
    if (player.shield > 0) player.shield = Math.max(0, player.shield - dt);
    if (player.rapid > 0) player.rapid = Math.max(0, player.rapid - dt);

    // engine trail
    if (player.thrust > 0.15 && random() < 0.75) {
      const particle = freeSlot(particles);
      if (particle) {
        particle.active = true;
        particle.x = player.x - Math.cos(player.angle) * player.radius;
        particle.y = player.y - Math.sin(player.angle) * player.radius;
        particle.vx = -Math.cos(player.angle) * 90 + randomRange(random, -25, 25);
        particle.vy = -Math.sin(player.angle) * 90 + randomRange(random, -25, 25);
        particle.maxLife = particle.life = randomRange(random, 0.25, 0.5);
        particle.size = randomRange(random, 2.5, 4.5);
        particle.color = '#5ec8ff';
      }
    }

    // --- firing
    player.fireTimer -= dt;
    if (!harmless && control.firing && player.fireTimer <= 0) {
      if (fireBullet(player.angle)) events |= EVENT_SHOOT;
      player.fireTimer = player.rapid > 0 ? PLAYER.rapidInterval : PLAYER.fireInterval;
    }

    // --- wave spawning
    if (state.breakTimer > 0) {
      state.breakTimer -= dt;
      if (state.breakTimer <= 0) startWave(state.wave + 1);
    } else if (spawnQueue.length > 0) {
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0) {
        spawnEnemy(spawnQueue.shift());
        state.toSpawn = spawnQueue.length;
        state.spawnTimer = WAVE.spawnInterval * randomRange(random, 0.6, 1.3);
      }
    }

    // --- comet escort: crosses the field; guard it for a bonus
    if (!comet.active && !harmless) {
      comet.timer -= dt;
      if (comet.timer <= 0) {
        comet.active = true;
        comet.hp = COMET.hp;
        const fromLeft = random() < 0.5;
        comet.x = fromLeft ? -40 : FIELD.width + 40;
        comet.y = randomRange(random, 140, FIELD.height - 140);
        comet.vx = (fromLeft ? 1 : -1) * COMET.speed;
        comet.vy = randomRange(random, -28, 28);
      }
    }
    if (comet.active) {
      comet.x += comet.vx * dt;
      comet.y += comet.vy * dt;
      const tail = freeSlot(particles);
      if (tail) {
        tail.active = true;
        tail.x = comet.x - comet.vx * 0.12 + randomRange(random, -8, 8);
        tail.y = comet.y - comet.vy * 0.12 + randomRange(random, -8, 8);
        tail.vx = -comet.vx * 0.3; tail.vy = -comet.vy * 0.3;
        tail.maxLife = tail.life = randomRange(random, 0.4, 0.9);
        tail.size = randomRange(random, 3, 6);
        tail.color = '#5ec8ff';
      }
      if (comet.x < -60 || comet.x > FIELD.width + 60) {
        comet.active = false;
        comet.timer = COMET.interval;
        if (!harmless) {
          addScore(COMET.safeBonus);
          state.cometsSaved += 1;
          events |= EVENT_COMET_SAFE;
        }
      }
    }

    // --- enemies chase the ship (or the comet, for mites near it)
    let alive = 0;
    for (const enemy of enemies) {
      if (!enemy.active) continue;
      alive += 1;
      const spec = ENEMY[enemy.kind];
      enemy.phase += dt * 3;
      if (enemy.flash > 0) enemy.flash = Math.max(0, enemy.flash - dt * 6);
      let targetX = player.x; let targetY = player.y;
      if (comet.active && enemy.kind === KIND_MITE && distanceSquared(enemy.x, enemy.y, comet.x, comet.y) < 320 * 320) {
        targetX = comet.x; targetY = comet.y;
      }
      const dx = targetX - enemy.x; const dy = targetY - enemy.y;
      const dist = Math.hypot(dx, dy) || 1;
      const wobbleX = Math.cos(enemy.phase) * (spec.wobble || 0);
      const wobbleY = Math.sin(enemy.phase * 1.3) * (spec.wobble || 0);
      const speedScale = enemy.kind === KIND_BOSS ? 1 : 1 + (state.wave - 1) * 0.05;
      const keepDistance = enemy.kind === KIND_SPITTER ? 240 : enemy.kind === KIND_BOSS ? 210 : 0;
      const approach = dist > keepDistance ? 1 : -0.4;
      enemy.vx = (dx / dist) * spec.speed * speedScale * approach + wobbleX;
      enemy.vy = (dy / dist) * spec.speed * speedScale * approach + wobbleY;
      enemy.x += enemy.vx * dt;
      enemy.y += enemy.vy * dt;
      if (!harmless && (enemy.kind === KIND_SPITTER || enemy.kind === KIND_BOSS)) {
        enemy.shotTimer -= dt;
        if (enemy.shotTimer <= 0) {
          enemyShoot(enemy, player.x, player.y, spec.bulletSpeed);
          if (enemy.kind === KIND_BOSS) {
            enemyShoot(enemy, player.x + 60, player.y - 40, spec.bulletSpeed);
            enemyShoot(enemy, player.x - 60, player.y + 40, spec.bulletSpeed);
          }
          enemy.shotTimer = spec.shotInterval * randomRange(random, 0.8, 1.25);
        }
      }
      // comet contact: mites gnaw the comet
      if (!harmless && comet.active && distanceSquared(enemy.x, enemy.y, comet.x, comet.y) < (enemy.radius + COMET.radius) ** 2) {
        comet.hp -= 1;
        enemy.active = false;
        burst(comet.x, comet.y, 10, '#b8f7ff', 220, 4, 0.5);
        if (comet.hp <= 0) {
          comet.active = false;
          comet.timer = COMET.interval;
          burst(comet.x, comet.y, 40, '#5ec8ff', 340, 5, 0.9);
          events |= EVENT_EXPLODE;
        }
      }
      // ship contact
      if (!harmless && enemy.active && distanceSquared(enemy.x, enemy.y, player.x, player.y) < (enemy.radius + player.radius) ** 2) {
        enemy.active = false;
        burst(enemy.x, enemy.y, 14, '#ff7847', 260, 4, 0.5);
        events = hurtPlayer(events);
        if (events & EVENT_GAME_OVER) return events;
      }
    }

    // --- bullets
    for (const bullet of bullets) {
      if (!bullet.active) continue;
      bullet.x += bullet.vx * dt;
      bullet.y += bullet.vy * dt;
      bullet.life -= dt;
      if (bullet.life <= 0 || bullet.x < -20 || bullet.x > FIELD.width + 20 || bullet.y < -20 || bullet.y > FIELD.height + 20) {
        bullet.active = false;
        continue;
      }
      for (const enemy of enemies) {
        if (!enemy.active) continue;
        if (distanceSquared(bullet.x, bullet.y, enemy.x, enemy.y) < (enemy.radius + 5) ** 2) {
          bullet.active = false;
          enemy.hp -= 1;
          enemy.flash = 1;
          events |= EVENT_ENEMY_HIT;
          burst(bullet.x, bullet.y, 3, '#ffe66d', 150, 2.5, 0.3);
          if (enemy.hp <= 0) events = killEnemy(enemy, events);
          break;
        }
      }
    }
    for (const bullet of enemyBullets) {
      if (!bullet.active) continue;
      bullet.x += bullet.vx * dt;
      bullet.y += bullet.vy * dt;
      bullet.life -= dt;
      if (bullet.life <= 0 || bullet.x < -20 || bullet.x > FIELD.width + 20 || bullet.y < -20 || bullet.y > FIELD.height + 20) {
        bullet.active = false;
        continue;
      }
      if (!harmless && distanceSquared(bullet.x, bullet.y, player.x, player.y) < (player.radius + 5) ** 2) {
        bullet.active = false;
        events = hurtPlayer(events);
        if (events & EVENT_GAME_OVER) return events;
      }
    }

    // --- pickups drift, sparkle, and apply on touch
    for (const pickup of pickups) {
      if (!pickup.active) continue;
      pickup.x += pickup.vx * dt;
      pickup.y += pickup.vy * dt;
      pickup.spin += dt * 2.4;
      pickup.life -= dt;
      if (pickup.life <= 0) { pickup.active = false; continue; }
      if (!harmless && distanceSquared(pickup.x, pickup.y, player.x, player.y) < (PICKUP.radius + player.radius + 4) ** 2) {
        pickup.active = false;
        if (pickup.kind === PICKUP_LIFE) state.lives = Math.min(MAX_LIVES, state.lives + 1);
        else if (pickup.kind === PICKUP_RAPID) player.rapid = PLAYER.rapidTime;
        else player.shield = PLAYER.shieldTime;
        burst(pickup.x, pickup.y, 12, '#ffffff', 180, 3, 0.45);
        events |= EVENT_PICKUP;
      }
    }

    // --- particles
    for (const particle of particles) {
      if (!particle.active) continue;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vx *= 0.985; particle.vy *= 0.985;
      particle.life -= dt;
      if (particle.life <= 0) particle.active = false;
    }

    // --- wave cleared?
    if (!harmless && state.breakTimer <= 0 && spawnQueue.length === 0 && alive === 0 && state.lives > 0) {
      addScore(200 + state.wave * 50);
      state.breakTimer = WAVE.breakSeconds;
      events |= EVENT_WAVE_CLEAR;
    }

    return events;
  }

  reset();
  return { state, reset, step };
}
