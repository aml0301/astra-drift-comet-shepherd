// Drawing only: the world's state and the current screen in, pixels out.
// The 1280x720 playfield is scaled to fit the window and centred. Everything
// is canvas-drawn: layered nebula, parallax stars, a shepherd ship with an
// engine trail, spiky void mites, darters, spitters, the Maw boss, the comet
// under escort, pickups, particles and a HUD with score, wave and lives.
import { COMET, FIELD, FONT, LIVES, PALETTE } from './config.js';
import { KIND_BOSS, KIND_DARTER, KIND_MITE, KIND_SPITTER, PICKUP_LIFE, PICKUP_RAPID, PICKUP_SHIELD } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) { value = next; text = prefix + next; }
    return text;
  };
}

export function createRenderer(canvas, random) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('SCORE ');
  const waveLabel = cachedLabel('WAVE ');
  const bestLabel = cachedLabel('BEST ');

  // Fixed starfield + nebula blobs, generated once from the seeded generator.
  const stars = [];
  for (let i = 0; i < 170; i += 1) {
    stars.push({ x: random() * FIELD.width, y: random() * FIELD.height, size: 0.6 + random() * 1.9, depth: 0.15 + random() * 0.85, twinkle: random() * Math.PI * 2 });
  }
  const nebulae = [
    { x: 300, y: 180, radius: 340, color: PALETTE.nebulaA },
    { x: 980, y: 520, radius: 380, color: PALETTE.nebulaB },
    { x: 1020, y: 140, radius: 260, color: PALETTE.nebulaC },
    { x: 180, y: 560, radius: 280, color: PALETTE.nebulaB },
    { x: 640, y: 380, radius: 300, color: PALETTE.nebulaA },
  ];

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight) {
    const key = `${weight || 400} ${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight || 400} ${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function drawBackdrop(state) {
    const gradient = context.createLinearGradient(0, 0, 0, FIELD.height);
    gradient.addColorStop(0, PALETTE.deepSpace);
    gradient.addColorStop(0.55, '#0d0a2e');
    gradient.addColorStop(1, '#05030f');
    context.fillStyle = gradient;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    for (const blob of nebulae) {
      const glow = context.createRadialGradient(blob.x, blob.y, 0, blob.x, blob.y, blob.radius);
      glow.addColorStop(0, blob.color);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      context.fillStyle = glow;
      context.fillRect(blob.x - blob.radius, blob.y - blob.radius, blob.radius * 2, blob.radius * 2);
    }
    // distant planet silhouette, top-right
    context.fillStyle = 'rgba(70, 60, 140, 0.55)';
    context.beginPath(); context.arc(1150, 110, 86, 0, Math.PI * 2); context.fill();
    context.fillStyle = 'rgba(120, 100, 200, 0.35)';
    context.beginPath(); context.arc(1124, 84, 62, 0, Math.PI * 2); context.fill();
    context.strokeStyle = 'rgba(160, 180, 255, 0.5)';
    context.lineWidth = 3;
    context.beginPath(); context.ellipse(1150, 110, 128, 30, -0.35, 0, Math.PI * 2); context.stroke();
    // parallax stars drift slowly with time
    const drift = state.elapsed * 6;
    for (const star of stars) {
      const sx = ((star.x - drift * star.depth) % FIELD.width + FIELD.width) % FIELD.width;
      const alpha = 0.45 + 0.4 * Math.sin(state.elapsed * 1.7 + star.twinkle);
      context.globalAlpha = Math.max(0.15, alpha);
      context.fillStyle = PALETTE.star;
      context.fillRect(sx, star.y, star.size, star.size);
    }
    context.globalAlpha = 1;
  }

  function drawShipShape(x, y, angle, scale, bodyColor, wingColor) {
    context.save();
    context.translate(x, y);
    context.rotate(angle);
    context.scale(scale, scale);
    // wings
    context.fillStyle = wingColor;
    context.beginPath();
    context.moveTo(-4, -6); context.lineTo(-16, -18); context.lineTo(-10, 2); context.closePath(); context.fill();
    context.beginPath();
    context.moveTo(-4, 6); context.lineTo(-16, 18); context.lineTo(-10, -2); context.closePath(); context.fill();
    // hull
    context.fillStyle = bodyColor;
    context.beginPath();
    context.moveTo(20, 0); context.lineTo(-8, -9); context.lineTo(-14, 0); context.lineTo(-8, 9); context.closePath(); context.fill();
    // canopy
    context.fillStyle = '#e8fbff';
    context.beginPath(); context.ellipse(4, 0, 7, 3.6, 0, 0, Math.PI * 2); context.fill();
    context.restore();
  }

  function drawPlayer(state) {
    const player = state.player;
    const blinking = player.invulnerable > 0 && Math.floor(player.invulnerable * 10) % 2 === 0 && state.lives > 0;
    // engine flame
    if (player.thrust > 0.1 && !blinking) {
      const flicker = 10 + Math.sin(state.elapsed * 40) * 4 + player.thrust * 14;
      context.save();
      context.translate(player.x, player.y);
      context.rotate(player.angle);
      const flame = context.createLinearGradient(-14, 0, -14 - flicker, 0);
      flame.addColorStop(0, 'rgba(157,243,255,0.95)');
      flame.addColorStop(0.5, 'rgba(94,200,255,0.55)');
      flame.addColorStop(1, 'rgba(94,200,255,0)');
      context.fillStyle = flame;
      context.beginPath();
      context.moveTo(-13, -4.5); context.lineTo(-14 - flicker, 0); context.lineTo(-13, 4.5); context.closePath(); context.fill();
      context.restore();
    }
    if (!blinking) drawShipShape(player.x, player.y, player.angle, 1, PALETTE.shipBody, PALETTE.shipWing);
    if (player.shield > 0) {
      context.strokeStyle = 'rgba(109,179,255,0.85)';
      context.lineWidth = 2.5;
      context.beginPath(); context.arc(player.x, player.y, player.radius + 10 + Math.sin(state.elapsed * 5) * 2, 0, Math.PI * 2); context.stroke();
      context.fillStyle = 'rgba(109,179,255,0.12)';
      context.beginPath(); context.arc(player.x, player.y, player.radius + 10, 0, Math.PI * 2); context.fill();
    }
    if (player.rapid > 0) {
      context.fillStyle = PALETTE.accent;
      context.fillRect(player.x - 18, player.y + player.radius + 12, 36 * Math.min(1, player.rapid / 9), 4);
    }
  }

  function drawMite(enemy, elapsed) {
    context.save();
    context.translate(enemy.x, enemy.y);
    context.rotate(enemy.phase * 0.7);
    const spikes = 8;
    context.fillStyle = enemy.flash > 0 ? '#ffffff' : PALETTE.mite;
    context.beginPath();
    for (let i = 0; i < spikes * 2; i += 1) {
      const radius = i % 2 === 0 ? enemy.radius : enemy.radius * 0.62;
      const angle = (i / (spikes * 2)) * Math.PI * 2;
      const px = Math.cos(angle) * radius; const py = Math.sin(angle) * radius;
      if (i === 0) context.moveTo(px, py); else context.lineTo(px, py);
    }
    context.closePath(); context.fill();
    context.fillStyle = PALETTE.miteCore;
    context.beginPath(); context.arc(0, 0, enemy.radius * 0.38 + Math.sin(elapsed * 6 + enemy.phase) * 1.5, 0, Math.PI * 2); context.fill();
    context.fillStyle = '#2a0a00';
    context.beginPath(); context.arc(0, 0, enemy.radius * 0.16, 0, Math.PI * 2); context.fill();
    context.restore();
  }

  function drawDarter(enemy) {
    const angle = Math.atan2(enemy.vy, enemy.vx);
    context.save();
    context.translate(enemy.x, enemy.y);
    context.rotate(angle);
    context.fillStyle = enemy.flash > 0 ? '#ffffff' : PALETTE.darter;
    context.beginPath();
    context.moveTo(enemy.radius + 6, 0); context.lineTo(-enemy.radius, -enemy.radius * 0.8); context.lineTo(-enemy.radius * 0.4, 0); context.lineTo(-enemy.radius, enemy.radius * 0.8); context.closePath(); context.fill();
    context.fillStyle = '#ffd6de';
    context.beginPath(); context.arc(2, 0, 3.5, 0, Math.PI * 2); context.fill();
    context.restore();
  }

  function drawSpitter(enemy, elapsed) {
    context.save();
    context.translate(enemy.x, enemy.y);
    context.fillStyle = enemy.flash > 0 ? '#ffffff' : PALETTE.spitter;
    context.beginPath(); context.arc(0, 0, enemy.radius, 0, Math.PI * 2); context.fill();
    for (let i = 0; i < 5; i += 1) {
      const angle = (i / 5) * Math.PI * 2 + elapsed * 1.4;
      context.beginPath();
      context.arc(Math.cos(angle) * enemy.radius * 0.85, Math.sin(angle) * enemy.radius * 0.85, 5.5, 0, Math.PI * 2);
      context.fill();
    }
    context.fillStyle = '#3d1a66';
    context.beginPath(); context.arc(0, 0, enemy.radius * 0.45, 0, Math.PI * 2); context.fill();
    context.fillStyle = PALETTE.enemyBullet;
    context.beginPath(); context.arc(0, 0, enemy.radius * 0.22 + Math.sin(elapsed * 5) * 1.5, 0, Math.PI * 2); context.fill();
    context.restore();
  }

  function drawBoss(enemy, elapsed) {
    context.save();
    context.translate(enemy.x, enemy.y);
    context.rotate(elapsed * 0.5);
    const teeth = 12;
    context.fillStyle = enemy.flash > 0 ? '#ffffff' : PALETTE.boss;
    context.beginPath();
    for (let i = 0; i < teeth * 2; i += 1) {
      const radius = i % 2 === 0 ? enemy.radius : enemy.radius * 0.72;
      const angle = (i / (teeth * 2)) * Math.PI * 2;
      const px = Math.cos(angle) * radius; const py = Math.sin(angle) * radius;
      if (i === 0) context.moveTo(px, py); else context.lineTo(px, py);
    }
    context.closePath(); context.fill();
    context.restore();
    context.save();
    context.translate(enemy.x, enemy.y);
    context.fillStyle = '#5c0a1e';
    context.beginPath(); context.arc(0, 0, enemy.radius * 0.52, 0, Math.PI * 2); context.fill();
    context.fillStyle = PALETTE.bossCore;
    context.beginPath(); context.arc(0, 0, enemy.radius * 0.3 + Math.sin(elapsed * 4) * 3, 0, Math.PI * 2); context.fill();
    context.fillStyle = '#7a2d00';
    context.beginPath(); context.arc(0, 0, enemy.radius * 0.13, 0, Math.PI * 2); context.fill();
    context.restore();
  }

  function drawEnemy(enemy, elapsed) {
    if (enemy.kind === KIND_MITE) drawMite(enemy, elapsed);
    else if (enemy.kind === KIND_DARTER) drawDarter(enemy);
    else if (enemy.kind === KIND_SPITTER) drawSpitter(enemy, elapsed);
    else drawBoss(enemy, elapsed);
    if (enemy.kind !== KIND_BOSS && enemy.maxHp > 1 && enemy.hp < enemy.maxHp) {
      context.fillStyle = 'rgba(0,0,0,0.55)';
      context.fillRect(enemy.x - 16, enemy.y - enemy.radius - 12, 32, 5);
      context.fillStyle = '#5dff8f';
      context.fillRect(enemy.x - 16, enemy.y - enemy.radius - 12, 32 * (enemy.hp / enemy.maxHp), 5);
    }
  }

  function drawComet(state) {
    const comet = state.comet;
    if (!comet.active) return;
    const tail = context.createLinearGradient(comet.x, comet.y, comet.x - comet.vx * 1.4, comet.y - comet.vy * 1.4);
    tail.addColorStop(0, 'rgba(184,247,255,0.85)');
    tail.addColorStop(1, 'rgba(94,200,255,0)');
    context.strokeStyle = tail;
    context.lineWidth = 16;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(comet.x, comet.y);
    context.lineTo(comet.x - comet.vx * 1.4, comet.y - comet.vy * 1.4);
    context.stroke();
    context.fillStyle = PALETTE.comet;
    context.beginPath(); context.arc(comet.x, comet.y, COMET.radius, 0, Math.PI * 2); context.fill();
    context.fillStyle = '#ffffff';
    context.beginPath(); context.arc(comet.x - 5, comet.y - 5, COMET.radius * 0.45, 0, Math.PI * 2); context.fill();
    context.fillStyle = 'rgba(0,0,0,0.55)';
    context.fillRect(comet.x - 24, comet.y - COMET.radius - 16, 48, 6);
    context.fillStyle = '#5ec8ff';
    context.fillRect(comet.x - 24, comet.y - COMET.radius - 16, 48 * Math.max(0, comet.hp / COMET.hp), 6);
    text('COMET', comet.x, comet.y - COMET.radius - 22, 13, PALETTE.comet, 'center', 700);
  }

  function drawPickup(pickup) {
    const blink = pickup.life < 2.5 && Math.floor(pickup.life * 6) % 2 === 0;
    if (blink) return;
    const color = pickup.kind === PICKUP_LIFE ? PALETTE.pickupLife : pickup.kind === PICKUP_RAPID ? PALETTE.pickupRapid : PALETTE.pickupShield;
    context.save();
    context.translate(pickup.x, pickup.y);
    context.rotate(pickup.spin);
    context.strokeStyle = color;
    context.lineWidth = 3;
    context.strokeRect(-11, -11, 22, 22);
    context.restore();
    context.save();
    context.translate(pickup.x, pickup.y);
    context.fillStyle = color;
    if (pickup.kind === PICKUP_LIFE) {
      context.fillRect(-3, -9, 6, 18); context.fillRect(-9, -3, 18, 6);
    } else if (pickup.kind === PICKUP_RAPID) {
      context.beginPath();
      context.moveTo(2, -11); context.lineTo(-6, 2); context.lineTo(-1, 2); context.lineTo(-2, 11); context.lineTo(6, -2); context.lineTo(1, -2); context.closePath(); context.fill();
    } else {
      context.lineWidth = 3; context.strokeStyle = color;
      context.beginPath(); context.arc(0, 0, 8, 0, Math.PI * 2); context.stroke();
      context.beginPath(); context.arc(0, 0, 3.5, 0, Math.PI * 2); context.fill();
    }
    context.restore();
  }

  function drawWorld(state) {
    drawBackdrop(state);
    drawComet(state);
    for (const pickup of state.pickups) if (pickup.active) drawPickup(pickup);
    for (const bullet of state.enemyBullets) {
      if (!bullet.active) continue;
      context.fillStyle = PALETTE.enemyBullet;
      context.beginPath(); context.arc(bullet.x, bullet.y, 6, 0, Math.PI * 2); context.fill();
      context.fillStyle = '#ffd6ec';
      context.beginPath(); context.arc(bullet.x, bullet.y, 2.5, 0, Math.PI * 2); context.fill();
    }
    for (const enemy of state.enemies) if (enemy.active) drawEnemy(enemy, state.elapsed);
    for (const bullet of state.bullets) {
      if (!bullet.active) continue;
      const angle = Math.atan2(bullet.vy, bullet.vx);
      context.save();
      context.translate(bullet.x, bullet.y);
      context.rotate(angle);
      context.fillStyle = PALETTE.bullet;
      context.fillRect(-9, -2.5, 18, 5);
      context.fillStyle = '#ffffff';
      context.fillRect(2, -1.5, 7, 3);
      context.restore();
    }
    for (const particle of state.particles) {
      if (!particle.active) continue;
      context.globalAlpha = Math.max(0, particle.life / particle.maxLife);
      context.fillStyle = particle.color;
      context.beginPath(); context.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2); context.fill();
    }
    context.globalAlpha = 1;
    if (state.lives > 0) drawPlayer(state);
  }

  function drawHud(state, best, screen) {
    context.textBaseline = 'top';
    text(scoreLabel(state.score), FIELD.width / 2, 16, 34, PALETTE.text, 'center', 800);
    if (state.multiplier > 1) {
      text(`x${state.multiplier} COMBO`, FIELD.width / 2, 54, 19, PALETTE.accent, 'center', 700);
    }
    text(waveLabel(state.wave), 24, 18, 26, PALETTE.shipGlow, 'left', 700);
    text(bestLabel(best), 24, 50, 16, PALETTE.muted, 'left', 600);
    // lives: little ships in the top-right corner
    text('LIVES', FIELD.width - 24, 18, 16, PALETTE.muted, 'right', 700);
    for (let i = 0; i < Math.max(LIVES, state.lives); i += 1) {
      const lx = FIELD.width - 34 - i * 34;
      if (i < state.lives) drawShipShape(lx, 58, -Math.PI / 2, 0.72, PALETTE.shipBody, PALETTE.shipWing);
      else drawShipShape(lx, 58, -Math.PI / 2, 0.72, 'rgba(90,100,130,0.5)', 'rgba(60,70,100,0.5)');
    }
    // boss health bar
    if (state.boss && state.boss.active) {
      const boss = state.boss;
      text('THE MAW', FIELD.width / 2, 84, 17, PALETTE.danger, 'center', 800);
      context.fillStyle = 'rgba(0,0,0,0.6)';
      context.fillRect(FIELD.width / 2 - 220, 108, 440, 12);
      context.fillStyle = PALETTE.danger;
      context.fillRect(FIELD.width / 2 - 220, 108, 440 * Math.max(0, boss.hp / boss.maxHp), 12);
      context.strokeStyle = PALETTE.text; context.lineWidth = 1.5;
      context.strokeRect(FIELD.width / 2 - 220, 108, 440, 12);
    }
    if (state.comet.active) {
      text('GUARD THE COMET!', FIELD.width / 2, FIELD.height - 40, 20, PALETTE.comet, 'center', 700);
    }
    if (screen === SCREEN_PLAY && state.waveBanner > 0) {
      context.globalAlpha = Math.min(1, state.waveBanner);
      text(waveLabel(state.wave), FIELD.width / 2, 200, 54, PALETTE.text, 'center', 800);
      if (state.wave % 5 === 0) text('THE MAW AWAKENS', FIELD.width / 2, 262, 22, PALETTE.danger, 'center', 700);
      context.globalAlpha = 1;
    }
    if (screen === SCREEN_PLAY && state.breakTimer > 0) {
      text('WAVE CLEARED!', FIELD.width / 2, 200, 40, PALETTE.pickupLife, 'center', 800);
    }
  }

  function drawPanel(title, titleColor, lines, prompt) {
    const width = 640;
    const lineHeight = 32;
    const height = 150 + lines.length * lineHeight + 64;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2.5;
    context.strokeRect(x, y, width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 74, 46, titleColor, 'center', 800);
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      text(line.text, FIELD.width / 2, y + 122 + i * lineHeight, line.size || 21, line.color || PALETTE.muted, 'center', line.weight || 400);
    }
    text(prompt, FIELD.width / 2, y + height - 30, 23, PALETTE.accent, 'center', 700);
  }

  function drawTitleArt(state) {
    // a hero ship and comet flanking the panel, purely decorative
    drawShipShape(190, 300, -0.5 + Math.sin(state.elapsed * 1.3) * 0.12, 2.1, PALETTE.shipBody, PALETTE.shipWing);
    drawShipShape(1090, 430, Math.PI + 0.4 + Math.cos(state.elapsed * 1.1) * 0.12, 1.6, PALETTE.shipBody, PALETTE.shipWing);
    context.fillStyle = PALETTE.comet;
    context.beginPath(); context.arc(1060, 230, 26, 0, Math.PI * 2); context.fill();
    context.fillStyle = '#ffffff';
    context.beginPath(); context.arc(1052, 222, 12, 0, Math.PI * 2); context.fill();
    context.strokeStyle = 'rgba(94,200,255,0.6)';
    context.lineWidth = 12; context.lineCap = 'round';
    context.beginPath(); context.moveTo(1060, 230); context.lineTo(1180, 150); context.stroke();
  }

  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    const shakeX = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;
    const shakeY = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;
    context.setTransform(view.scale, 0, 0, view.scale, view.x + shakeX * view.scale, view.y + shakeY * view.scale);
    drawWorld(state);
    if (screen === SCREEN_TITLE) {
      drawTitleArt(state);
      drawPanel('ASTRA DRIFT', PALETTE.shipGlow, [
        { text: 'C O M E T   S H E P H E R D', size: 24, color: PALETTE.accent, weight: 700 },
        { text: 'Guard the comet. Blast the void mites. Survive the waves.' },
        { text: 'Move: WASD / Arrows    Aim: Mouse    Fire: Space / Click' },
        { text: 'Pause: P / Esc    Mute: M' },
        { text: bestLabel(best), size: 20, color: PALETTE.text, weight: 700 },
      ], 'Press Space or click to launch');
      return;
    }
    drawHud(state, best, screen);
    if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', PALETTE.text, [{ text: 'The nebula holds its breath.' }], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      drawPanel('GAME OVER', PALETTE.danger, [
        { text: `FINAL SCORE  ${state.score}`, size: 32, color: PALETTE.accent, weight: 800 },
        { text: `Waves survived: ${state.wave}    Mites blasted: ${state.kills}` },
        { text: `Comets escorted home: ${state.cometsSaved}` },
        { text: bestLabel(best), size: 20, color: PALETTE.text, weight: 700 },
      ], 'Press Space or click to fly again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, view };
}
