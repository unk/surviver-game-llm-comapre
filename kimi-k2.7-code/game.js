/**
 * Pixel Survivor — Canvas 2D performance tech demo
 * Single-file, no dependencies.
 */

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

const TARGET_DT = 1 / 60;
const MAX_DT = 0.05;
const DPR_CLAMP = 2;

const MAX_ENEMIES = 2600;
const MAX_PROJECTILES = 2200;
const MAX_GEMS = 1500;
const MAX_PARTICLES = 3000;

const WORLD_MARGIN = 60;

const ENEMY_STATS = {
  t0: { hp: 18, speed: 70, radius: 14, xp: 2, color: '#e8413f' }, // slime red
  t1: { hp: 28, speed: 95, radius: 14, xp: 3, color: '#b15bff' }, // bat purple
  t2: { hp: 55, speed: 55, radius: 16, xp: 5, color: '#ff9d4a' }, // ghost orange
  t3: { hp: 120, speed: 45, radius: 18, xp: 10, color: '#8b1a2b' }, // demon dark red
};

const PLAYER = {
  radius: 13,
  baseSpeed: 220,
  baseFireInterval: 0.85,
  baseProjectileCount: 1,
  baseDamage: 10,
  projectileSpeed: 420,
  magnetRadius: 130,
  xpBase: 20,
};

// ---------------------------------------------------------------------------
// Palette & sprites (data-driven dot definition)
// ---------------------------------------------------------------------------

const PALETTE = {
  '.': null,
  c: '#46d7ff', // cyan (hero)
  w: '#f2f7ff', // white
  g: '#ffd24a', // gold accent
  r: '#e8413f', // slime red
  p: '#b15bff', // bat purple
  o: '#ff9d4a', // ghost orange
  d: '#8b1a2b', // demon dark red
  e: '#4aff88', // xp gem green
};

const SPRITE_DATA = {
  player: {
    w: 12, h: 15,
    map: [
      '....cccc....',
      '...cccccc...',
      '...ccwwcc...',
      '....cwcc....',
      '....cccc....',
      '....cggc....',
      '...wwwwww...',
      '...wwccww...',
      '...wcwwcw...',
      '...wcwwcw...',
      '...wwwwww...',
      '....wwww....',
      '....wwww....',
      '...ww..ww...',
      '..ww....ww..',
    ],
  },
  t0: {
    w: 12, h: 10,
    map: [
      '....rrrr....',
      '...rrrrrr...',
      '..rrrrrrrr..',
      '..rrwrrwrr..',
      '.rrrrrrrrrr.',
      '.rrrrrrrrrr.',
      '.rrrrrrrrr..',
      '..rrrrrrrr..',
      '...rr..rr...',
      '....rrrr....',
    ],
  },
  t1: {
    w: 12, h: 9,
    map: [
      '.r........r.',
      'rr........rr',
      'rrr......rrr',
      'rwrr...rrwr.',
      'rwrr...rrwr.',
      '.rr.....rr..',
      '..rrrrrrrr..',
      '...rrrrrr...',
      '....rrrr....',
    ],
  },
  t2: {
    w: 12, h: 11,
    map: [
      '..oooooo....',
      '.oooooooo...',
      'oooooooooo..',
      'oooowwoooo..',
      'oooowwoooo..',
      'oooooooooo..',
      'oooooooooo..',
      'oooooooooo..',
      'ooo....ooo..',
      'ooo....ooo..',
      '.ooo..ooo...',
    ],
  },
  t3: {
    w: 12, h: 11,
    map: [
      '.dd......dd.',
      '..d..dd..d..',
      '...dwwd.....',
      '..dwwwwd....',
      '.dwwwwwwd...',
      '.dwwwwwwd...',
      '..dwwwwd....',
      '..dwwwwd....',
      '.dwwwwwwd...',
      'dww....wwd..',
      'ww......ww..',
    ],
  },
  projectile: {
    w: 5, h: 5,
    map: [
      '..g..',
      '.ggg.',
      'ggggg',
      '.ggg.',
      '..g..',
    ],
  },
  gem: {
    w: 5, h: 5,
    map: [
      '..e..',
      '.eee.',
      'eeeee',
      '.eee.',
      '..e..',
    ],
  },
};

// ---------------------------------------------------------------------------
// Sprite factory
// ---------------------------------------------------------------------------

function makeSprite(def) {
  const c = document.createElement('canvas');
  c.width = def.w;
  c.height = def.h;
  const ctx = c.getContext('2d', { alpha: true });
  for (let y = 0; y < def.h; y++) {
    const row = def.map[y];
    for (let x = 0; x < def.w; x++) {
      const ch = row[x];
      const color = PALETTE[ch];
      if (color) {
        ctx.fillStyle = color;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  return c;
}

const SPRITES = {
  player: makeSprite(SPRITE_DATA.player),
  t0: makeSprite(SPRITE_DATA.t0),
  t1: makeSprite(SPRITE_DATA.t1),
  t2: makeSprite(SPRITE_DATA.t2),
  t3: makeSprite(SPRITE_DATA.t3),
  projectile: makeSprite(SPRITE_DATA.projectile),
  gem: makeSprite(SPRITE_DATA.gem),
};

// ---------------------------------------------------------------------------
// Canvas setup
// ---------------------------------------------------------------------------

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d', { alpha: false });

let dpr = 1;
let W = 0;
let H = 0;
let bgPattern = null;

function buildGridPattern() {
  const s = 32;
  const c2 = document.createElement('canvas');
  c2.width = s;
  c2.height = s;
  const c2x = c2.getContext('2d');
  c2x.fillStyle = '#0b0c15';
  c2x.fillRect(0, 0, s, s);
  c2x.fillStyle = 'rgba(70, 215, 255, 0.05)';
  c2x.fillRect(0, 0, s, 1);
  c2x.fillRect(0, 0, 1, s);
  c2x.fillStyle = 'rgba(70, 215, 255, 0.02)';
  c2x.fillRect(15, 15, 2, 2);
  return ctx.createPattern(c2, 'repeat');
}

function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, DPR_CLAMP);
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = Math.floor(W * dpr);
  canvas.height = Math.floor(H * dpr);
  canvas.style.width = `${W}px`;
  canvas.style.height = `${H}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingEnabled = false;
  bgPattern = buildGridPattern();
}

window.addEventListener('resize', resize);
resize();

// ---------------------------------------------------------------------------
// Game state
// ---------------------------------------------------------------------------

let running = false;
let isGameOver = false;
let lastTime = 0;
let survivalTime = 0;
let spawnTimer = 0;

let player = null;
let enemies = [];
let projectiles = [];
let gems = [];
let particles = [];

let input = {
  active: false,
  x: 0,
  y: 0,
};

// ---------------------------------------------------------------------------
// Profiler
// ---------------------------------------------------------------------------

const pf = {
  lastDomUpdate: 0,
  accWork: 0,
  workMin: Infinity,
  workMax: 0,
  frames: 0,
  fpsFrames: 0,
  lastFpsTime: 0,
  fps: 0,
};

const elFps = document.getElementById('pf-fps');
const elMs = document.getElementById('pf-ms');
const elEnt = document.getElementById('pf-ent');
const elTime = document.getElementById('pf-time');
const elLv = document.getElementById('pf-lv');
const elRes = document.getElementById('pf-res');

function resetProfiler() {
  pf.lastDomUpdate = performance.now();
  pf.accWork = 0;
  pf.workMin = Infinity;
  pf.workMax = 0;
  pf.frames = 0;
  pf.fpsFrames = 0;
  pf.lastFpsTime = performance.now();
  pf.fps = 0;
}

function formatTime(totalSeconds) {
  const m = Math.floor(totalSeconds / 60);
  const s = Math.floor(totalSeconds % 60);
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

function updateProfiler(now, workMs) {
  pf.accWork += workMs;
  pf.workMin = Math.min(pf.workMin, workMs);
  pf.workMax = Math.max(pf.workMax, workMs);
  pf.frames++;
  pf.fpsFrames++;

  const elapsed = now - pf.lastFpsTime;
  if (elapsed >= 250) {
    pf.fps = Math.round((pf.fpsFrames / elapsed) * 1000);
    pf.fpsFrames = 0;
    pf.lastFpsTime = now;

    const avg = pf.frames > 0 ? pf.accWork / pf.frames : 0;
    const mn = pf.workMin === Infinity ? 0 : pf.workMin;
    const mx = pf.workMax;

    elFps.textContent = pf.fps;
    elFps.className = 'profiler-value ' + (pf.fps >= 50 ? 'good' : pf.fps >= 30 ? 'warn' : 'bad');
    elMs.textContent = `${avg.toFixed(1)} [${mn.toFixed(1)}/${mx.toFixed(1)}]`;
    elEnt.textContent = `${enemies.length + projectiles.length + gems.length + particles.length}  E:${enemies.length} P:${projectiles.length} G:${gems.length} X:${particles.length}`;
    elTime.textContent = formatTime(survivalTime);
    elLv.textContent = `${player.level} / ${player.kills}`;
    elRes.textContent = `${Math.floor(W * dpr)}×${Math.floor(H * dpr)} @${dpr.toFixed(1)}`;

    pf.accWork = 0;
    pf.workMin = Infinity;
    pf.workMax = 0;
    pf.frames = 0;
    pf.lastDomUpdate = now;
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function rand(min, max) {
  return Math.random() * (max - min) + min;
}

function randInt(min, max) {
  return Math.floor(rand(min, max + 1));
}

function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

function angleBetween(ax, ay, bx, by) {
  return Math.atan2(by - ay, bx - ax);
}

function spawnAtEdge() {
  const side = randInt(0, 3);
  const margin = WORLD_MARGIN;
  let x, y;
  switch (side) {
    case 0: x = rand(-margin, W + margin); y = -margin; break;
    case 1: x = W + margin; y = rand(-margin, H + margin); break;
    case 2: x = rand(-margin, W + margin); y = H + margin; break;
    default: x = -margin; y = rand(-margin, H + margin); break;
  }
  return { x, y };
}

// ---------------------------------------------------------------------------
// Player
// ---------------------------------------------------------------------------

function createPlayer() {
  return {
    x: W * 0.5,
    y: H * 0.5,
    hp: 100,
    maxHp: 100,
    level: 1,
    xp: 0,
    xpNext: PLAYER.xpBase,
    speed: PLAYER.baseSpeed,
    fireInterval: PLAYER.baseFireInterval,
    fireCooldown: 0,
    projectileCount: PLAYER.baseProjectileCount,
    kills: 0,
    radius: PLAYER.radius,
    invulnTimer: 0,
  };
}

function gainXp(amount) {
  player.xp += amount;
  while (player.xp >= player.xpNext) {
    player.xp -= player.xpNext;
    levelUp();
  }
}

function levelUp() {
  player.level++;
  player.maxHp += 8;
  player.hp = player.maxHp;
  player.speed += 4;
  player.fireInterval = Math.max(player.fireInterval * 0.92, 0.12);
  if (player.level % 3 === 0) player.projectileCount++;
  player.xpNext = Math.floor(PLAYER.xpBase + (player.level - 1) * 12);

  // level-up burst particles
  for (let i = 0; i < 24; i++) {
    spawnParticle(
      player.x, player.y,
      Math.cos(rand(0, Math.PI * 2)) * rand(60, 180),
      Math.sin(rand(0, Math.PI * 2)) * rand(60, 180),
      0.8, PALETTE.c, rand(2, 5)
    );
  }
}

// ---------------------------------------------------------------------------
// Entities creation
// ---------------------------------------------------------------------------

function chooseEnemyType() {
  const t = survivalTime;
  const roll = Math.random();
  if (t >= 90 && roll > 0.55) return 't3';
  if (t >= 60 && roll > 0.70) return 't2';
  if (t >= 30 && roll > 0.80) return 't1';
  return 't0';
}

function spawnEnemy(type) {
  if (enemies.length >= MAX_ENEMIES) return;
  const stats = ENEMY_STATS[type];
  const pos = spawnAtEdge();
  const angle = angleBetween(pos.x, pos.y, player.x, player.y) + rand(-0.18, 0.18);
  enemies.push({
    x: pos.x,
    y: pos.y,
    vx: Math.cos(angle) * stats.speed,
    vy: Math.sin(angle) * stats.speed,
    type,
    hp: stats.hp,
    maxHp: stats.hp,
    radius: stats.radius,
    speed: stats.speed,
    xp: stats.xp,
    dead: false,
    flash: 0,
  });
}

function spawnProjectile(angle, damage) {
  if (projectiles.length >= MAX_PROJECTILES) return;
  const s = PLAYER.projectileSpeed;
  const spread = rand(-0.08, 0.08);
  const a = angle + spread;
  projectiles.push({
    x: player.x,
    y: player.y,
    vx: Math.cos(a) * s,
    vy: Math.sin(a) * s,
    life: 2.6,
    damage,
    dead: false,
  });
}

function fireAtNearest() {
  if (enemies.length === 0) return;

  let nearest = null;
  let best = Infinity;
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    const d2 = dist2(player.x, player.y, e.x, e.y);
    if (d2 < best) {
      best = d2;
      nearest = e;
    }
  }

  if (!nearest) return;
  const angle = angleBetween(player.x, player.y, nearest.x, nearest.y);
  const count = player.projectileCount;
  const damage = PLAYER.baseDamage + (player.level - 1) * 2;

  if (count === 1) {
    spawnProjectile(angle, damage);
  } else {
    const spreadArc = Math.min(0.45, count * 0.06);
    const start = angle - spreadArc * 0.5;
    const step = spreadArc / (count - 1);
    for (let i = 0; i < count; i++) {
      spawnProjectile(start + step * i, damage);
    }
  }
}

function dropGem(x, y, value) {
  if (gems.length >= MAX_GEMS) return;
  const angle = rand(0, Math.PI * 2);
  const speed = rand(20, 70);
  gems.push({
    x,
    y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    value,
    radius: 7,
    dead: false,
    age: 0,
  });
}

function spawnParticle(x, y, vx, vy, life, color, size) {
  if (particles.length >= MAX_PARTICLES) return;
  particles.push({
    x, y, vx, vy,
    life,
    maxLife: life,
    color,
    size,
    dead: false,
  });
}

function spawnExplosion(x, y, color, count) {
  for (let i = 0; i < count; i++) {
    const a = rand(0, Math.PI * 2);
    const s = rand(30, 130);
    spawnParticle(
      x, y,
      Math.cos(a) * s,
      Math.sin(a) * s,
      rand(0.25, 0.7),
      color,
      rand(1.5, 3.5)
    );
  }
}

// ---------------------------------------------------------------------------
// Spawning schedule
// ---------------------------------------------------------------------------

function getSpawnInterval() {
  // 1.0s -> 0.12s over 60s
  return clamp(1.0 - (survivalTime / 60) * 0.88, 0.12, 1.0);
}

function getBatchSize() {
  return 1 + Math.floor(survivalTime / 12);
}

function handleSpawning(dt) {
  spawnTimer += dt;
  const interval = getSpawnInterval();
  if (spawnTimer >= interval) {
    spawnTimer = 0;
    const batch = getBatchSize();
    for (let i = 0; i < batch; i++) {
      spawnEnemy(chooseEnemyType());
    }
  }
}

// ---------------------------------------------------------------------------
// Update
// ---------------------------------------------------------------------------

function updatePlayer(dt) {
  if (input.active) {
    const angle = angleBetween(player.x, player.y, input.x, input.y);
    const d2 = dist2(player.x, player.y, input.x, input.y);
    const speed = d2 > 25 ? player.speed : 0;
    player.x += Math.cos(angle) * speed * dt;
    player.y += Math.sin(angle) * speed * dt;
  }

  player.x = clamp(player.x, player.radius, W - player.radius);
  player.y = clamp(player.y, player.radius, H - player.radius);

  player.fireCooldown -= dt;
  if (player.fireCooldown <= 0) {
    fireAtNearest();
    player.fireCooldown = player.fireInterval;
  }

  if (player.invulnTimer > 0) player.invulnTimer -= dt;
}

function updateEnemies(dt) {
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    e.x += e.vx * dt;
    e.y += e.vy * dt;

    if (e.flash > 0) e.flash -= dt;

    // despawn if far off screen
    if (e.x < -WORLD_MARGIN * 3 || e.x > W + WORLD_MARGIN * 3 ||
        e.y < -WORLD_MARGIN * 3 || e.y > H + WORLD_MARGIN * 3) {
      e.dead = true;
    }

    if (e.dead) {
      enemies[i] = enemies[enemies.length - 1];
      enemies.length--;
    }
  }
}

function updateProjectiles(dt) {
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;

    if (p.life <= 0 ||
        p.x < -50 || p.x > W + 50 ||
        p.y < -50 || p.y > H + 50) {
      p.dead = true;
    }

    if (p.dead) {
      projectiles[i] = projectiles[projectiles.length - 1];
      projectiles.length--;
    }
  }
}

function updateGems(dt) {
  const magR2 = PLAYER.magnetRadius * PLAYER.magnetRadius;
  const damp = Math.pow(0.92, dt * 60);
  const accel = 2400;
  for (let i = gems.length - 1; i >= 0; i--) {
    const g = gems[i];
    g.age += dt;

    g.vx *= damp;
    g.vy *= damp;

    const d2 = dist2(g.x, g.y, player.x, player.y);
    if (d2 < magR2) {
      const angle = angleBetween(g.x, g.y, player.x, player.y);
      g.vx += Math.cos(angle) * accel * dt;
      g.vy += Math.sin(angle) * accel * dt;
    }

    g.x += g.vx * dt;
    g.y += g.vy * dt;

    if (d2 < (player.radius + g.radius) * (player.radius + g.radius)) {
      gainXp(g.value);
      g.dead = true;
    }

    if (g.dead) {
      gems[i] = gems[gems.length - 1];
      gems.length--;
    }
  }
}

function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.94;
    p.vy *= 0.94;
    p.life -= dt;

    if (p.life <= 0) {
      p.dead = true;
      particles[i] = particles[particles.length - 1];
      particles.length--;
    }
  }
}

function handleCollisions() {
  // Projectile vs Enemy (brute force O(p*e))
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    if (p.dead) continue;

    for (let j = enemies.length - 1; j >= 0; j--) {
      const e = enemies[j];
      if (e.dead) continue;

      const r = e.radius + 7; // projectile hitbox radius approx
      if (dist2(p.x, p.y, e.x, e.y) < r * r) {
        e.hp -= p.damage;
        e.flash = 0.08;
        p.dead = true;

        if (e.hp <= 0) {
          e.dead = true;
          player.kills++;
          dropGem(e.x, e.y, e.xp);
          spawnExplosion(e.x, e.y, ENEMY_STATS[e.type].color, randInt(3, 6));

          enemies[j] = enemies[enemies.length - 1];
          enemies.length--;
        }

        break;
      }
    }

    if (p.dead) {
      projectiles[i] = projectiles[projectiles.length - 1];
      projectiles.length--;
    }
  }

  // Enemy vs Player
  if (player.invulnTimer <= 0) {
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      const r = e.radius + player.radius;
      if (dist2(e.x, e.y, player.x, player.y) < r * r) {
        player.hp -= 15;
        player.invulnTimer = 0.35;
        spawnExplosion(player.x, player.y, PALETTE.w, 6);

        // knockback
        const angle = angleBetween(e.x, e.y, player.x, player.y);
        const kb = 40;
        player.x += Math.cos(angle) * kb;
        player.y += Math.sin(angle) * kb;

        if (player.hp <= 0) {
          player.hp = 0;
          endGame();
        }
        break; // one hit per frame invulnerability
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

function drawSprite(sprite, x, y, scale) {
  const w = sprite.width * scale;
  const h = sprite.height * scale;
  ctx.drawImage(sprite, x - w * 0.5, y - h * 0.5, w, h);
}

function drawHealthBar(x, y, hp, maxHp, w, h) {
  const ratio = clamp(hp / maxHp, 0, 1);
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.fillRect(x - w * 0.5, y - h * 0.5, w, h);
  ctx.fillStyle = ratio > 0.5 ? PALETTE.e : ratio > 0.25 ? PALETTE.g : PALETTE.r;
  ctx.fillRect(x - w * 0.5, y - h * 0.5, w * ratio, h);
}

function render() {
  // background
  ctx.fillStyle = bgPattern || '#0b0c15';
  ctx.fillRect(0, 0, W, H);
  if (!player) return;

  // draw entities with slight glow via shadowBlur? skip for perf.

  // gems
  for (let i = 0; i < gems.length; i++) {
    const g = gems[i];
    drawSprite(SPRITES.gem, g.x, g.y, 2 + Math.sin(g.age * 10) * 0.2);
  }

  // particles
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    const alpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
    ctx.globalAlpha = 1;
  }

  // enemies
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    const sprite = SPRITES[e.type];
    if (e.flash > 0) {
      // flash white using composite? expensive, instead draw a white rect over.
      ctx.globalAlpha = 0.2 + e.flash * 2;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(e.x - e.radius, e.y - e.radius, e.radius * 2, e.radius * 2);
      ctx.globalAlpha = 1;
    }
    drawSprite(sprite, e.x, e.y, 2.25);
  }

  // projectiles
  for (let i = 0; i < projectiles.length; i++) {
    const p = projectiles[i];
    drawSprite(SPRITES.projectile, p.x, p.y, 1.8);
  }

  // player
  if (!isGameOver) {
    if (player.invulnTimer > 0 && Math.floor(player.invulnTimer * 20) % 2 === 0) {
      ctx.globalAlpha = 0.5;
    }
    drawSprite(SPRITES.player, player.x, player.y, 2.5);
    ctx.globalAlpha = 1;

    // player HP bar
    drawHealthBar(player.x, player.y - 28, player.hp, player.maxHp, 28, 5);

    // XP bar under HP
    const xpRatio = clamp(player.xp / player.xpNext, 0, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(player.x - 14, player.y - 22, 28, 3);
    ctx.fillStyle = PALETTE.e;
    ctx.fillRect(player.x - 14, player.y - 22, 28 * xpRatio, 3);
  }
}

// ---------------------------------------------------------------------------
// Game loop
// ---------------------------------------------------------------------------

function resetGame() {
  player = createPlayer();
  enemies.length = 0;
  projectiles.length = 0;
  gems.length = 0;
  particles.length = 0;
  survivalTime = 0;
  spawnTimer = 0;
  isGameOver = false;
  running = true;
  input.active = false;
  resetProfiler();
}

function endGame() {
  isGameOver = true;
  running = false;
  document.getElementById('overlay-gameover').classList.remove('hidden');
  document.getElementById('go-survived').textContent = `생존: ${formatTime(survivalTime)}`;
  document.getElementById('go-kills').textContent = `처치: ${player.kills}`;
  document.getElementById('go-level').textContent = `레벨: ${player.level}`;
}

function update(dt) {
  survivalTime += dt;
  handleSpawning(dt);
  updatePlayer(dt);
  updateProjectiles(dt);
  updateGems(dt);
  updateParticles(dt);
  updateEnemies(dt);
  handleCollisions();
}

function frame(now) {
  if (!lastTime) lastTime = now;
  let dt = (now - lastTime) / 1000;
  lastTime = now;
  dt = Math.min(dt, MAX_DT);

  const t0 = performance.now();

  if (running && !isGameOver) {
    update(dt);
  }
  render();

  const workMs = performance.now() - t0;
  updateProfiler(now, workMs);

  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

function setPointerActive(active) {
  input.active = active;
}

function setPointerPos(x, y) {
  input.x = x;
  input.y = y;
}

canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  setPointerPos(e.clientX, e.clientY);
  if (e.pointerType !== 'mouse') {
    setPointerActive(true);
  }
}, { passive: false });

window.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'mouse') {
    setPointerActive(true);
    setPointerPos(e.clientX, e.clientY);
  } else if (input.active) {
    setPointerPos(e.clientX, e.clientY);
  }
});

window.addEventListener('pointerup', (e) => {
  if (e.pointerType !== 'mouse') {
    setPointerActive(false);
  }
});

window.addEventListener('pointercancel', () => {
  setPointerActive(false);
});

// ---------------------------------------------------------------------------
// UI bindings
// ---------------------------------------------------------------------------

document.getElementById('btn-start').addEventListener('click', () => {
  document.getElementById('overlay-start').classList.add('hidden');
  resetGame();
});

document.getElementById('btn-restart').addEventListener('click', () => {
  document.getElementById('overlay-gameover').classList.add('hidden');
  resetGame();
});

// Also allow clicking/tapping the canvas during start/gameover to start
// (handled via pointerdown on canvas if overlay covers it — pointer events are blocked by overlay)

// ---------------------------------------------------------------------------
// Start loop
// ---------------------------------------------------------------------------

function boot() {
  resize();
  player = createPlayer();
  resetProfiler();
  requestAnimationFrame(frame);
}

boot();
