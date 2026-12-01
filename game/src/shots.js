// The screenshot scenes behind ?shot=start|play|end. Each one plays the real
// rules forward from a fresh world for a fixed number of steps, steered by an
// autopilot that hunts the nearest enemy, keeps a fighting distance, dodges
// enemy fire and grabs pickups — so the frame is what a real game looks like
// and the same seed always gives the same frame. The end scene's pilot stops
// dodging, so the mites eventually overwhelm it, as they do a tired player.
import { FIELD, STEP } from './config.js';
import { EVENT_GAME_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 6;
const PLAY_MIN_SECONDS = 9;
const PLAY_LIMIT_SECONDS = 45;
const PLAY_MIN_ENEMIES = 4;
const END_LIMIT_SECONDS = 300;

function nearestActive(list, x, y) {
  let best = null;
  let bestDistance = Infinity;
  for (const item of list) {
    if (!item.active) continue;
    const dx = item.x - x; const dy = item.y - y;
    const distance = dx * dx + dy * dy;
    if (distance < bestDistance) { bestDistance = distance; best = item; }
  }
  return best;
}

/** Autopilot control for one step: hunt, keep distance, dodge, collect. */
function autopilotControl(state, dodge) {
  const player = state.player;
  const enemy = nearestActive(state.enemies, player.x, player.y);
  const pickup = nearestActive(state.pickups, player.x, player.y);
  let moveX = 0; let moveY = 0;
  let aimX = player.x + Math.cos(player.angle) * 200;
  let aimY = player.y + Math.sin(player.angle) * 200;

  if (enemy) {
    aimX = enemy.x + enemy.vx * 0.18;
    aimY = enemy.y + enemy.vy * 0.18;
    const dx = enemy.x - player.x; const dy = enemy.y - player.y;
    const distance = Math.hypot(dx, dy) || 1;
    const preferred = 250;
    if (distance > preferred + 40) { moveX = dx / distance; moveY = dy / distance; }
    else if (distance < preferred - 60) { moveX = -dx / distance; moveY = -dy / distance; }
    else { moveX = -dy / distance; moveY = dx / distance; } // strafe around the target
  }
  if (pickup && (!enemy || Math.hypot(pickup.x - player.x, pickup.y - player.y) < 260)) {
    moveX = pickup.x - player.x; moveY = pickup.y - player.y;
  }
  if (state.comet.active) {
    // stay near the comet while it crosses
    const dx = state.comet.x - player.x; const dy = state.comet.y - player.y;
    if (Math.hypot(dx, dy) > 300) { moveX = dx; moveY = dy; }
  }
  if (dodge) {
    for (const bullet of state.enemyBullets) {
      if (!bullet.active) continue;
      const dx = bullet.x - player.x; const dy = bullet.y - player.y;
      const distance = Math.hypot(dx, dy);
      if (distance < 130) {
        moveX += -dy / (distance || 1) * 2;
        moveY += dx / (distance || 1) * 2;
      }
    }
    for (const foe of state.enemies) {
      if (!foe.active) continue;
      const dx = foe.x - player.x; const dy = foe.y - player.y;
      const distance = Math.hypot(dx, dy);
      if (distance < foe.radius + 90) {
        moveX -= dx / (distance || 1) * 1.6;
        moveY -= dy / (distance || 1) * 1.6;
      }
    }
  }
  // stay away from the walls
  if (player.x < 110) moveX += 1.4;
  if (player.x > FIELD.width - 110) moveX -= 1.4;
  if (player.y < 110) moveY += 1.4;
  if (player.y > FIELD.height - 110) moveY -= 1.4;

  const length = Math.hypot(moveX, moveY);
  if (length > 1) { moveX /= length; moveY /= length; }
  return { moveX, moveY, aimX, aimY, firing: true };
}

const IDLE_CONTROL = { moveX: 0, moveY: 0, aimX: null, aimY: null, firing: false };

/** Count the enemies currently alive, for picking a busy play frame. */
function activeEnemies(state) {
  let count = 0;
  for (const enemy of state.enemies) if (enemy.active) count += 1;
  return count;
}

/**
 * The end scene's pilot: a tired player who stops firing and drifts into the
 * nearest mite, so the run really ends and the game-over screen shows.
 */
function exhaustedControl(state) {
  const player = state.player;
  const enemy = nearestActive(state.enemies, player.x, player.y);
  if (!enemy) return IDLE_CONTROL;
  const dx = enemy.x - player.x; const dy = enemy.y - player.y;
  const length = Math.hypot(dx, dy) || 1;
  return { moveX: dx / length, moveY: dy / length, aimX: enemy.x, aimY: enemy.y, firing: false };
}

/**
 * Set `world` to the named scene (start, play or end; any other name is
 * start) and return the screen to draw over it and the best score to show.
 * The play scene stops at the first busy moment (several enemies alive once
 * the run is under way) so the frame shows the game in full swing; the end
 * scene plays competently for a while, then the exhausted pilot gives up.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) world.step(STEP, IDLE_CONTROL, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    for (let i = 0; i < PLAY_LIMIT_SECONDS / STEP; i += 1) {
      if (world.step(STEP, autopilotControl(world.state, true), false) & EVENT_GAME_OVER) break;
      const state = world.state;
      const busy = state.elapsed >= PLAY_MIN_SECONDS && activeEnemies(state) >= PLAY_MIN_ENEMIES;
      const showcase = state.elapsed >= 12 && state.comet.active && activeEnemies(state) >= 3;
      if (showcase || (busy && state.elapsed >= 30)) break;
    }
  } else {
    for (let i = 0; i < END_LIMIT_SECONDS / STEP; i += 1) {
      const control = world.state.elapsed < 14
        ? autopilotControl(world.state, false)
        : exhaustedControl(world.state);
      if (world.step(STEP, control, false) & EVENT_GAME_OVER) break;
    }
  }
  const over = world.state.lives <= 0;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}
