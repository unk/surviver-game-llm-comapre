// =============================================================================
// Vampire Survivors Style - Canvas Performance Tech Demo
// =============================================================================

'use strict';

// -----------------------------------------------------------------------------
// 1. Constants & Configuration
// -----------------------------------------------------------------------------

const DPR_MAX = 2;
const PROFILER_INTERVAL = 250; // ms between profiler DOM updates

// --- Color Palette ---
const PALETTE = {
  // Player (cool tones)
  PLAYER_CYAN:   '#46d7ff',
  PLAYER_WHITE:  '#f2f7ff',
  PLAYER_GOLD:   '#ffd24a',
  // Enemies (warm tones)
  SLIME_RED:     '#e8413f',
  SLIME_DARK:    '#c1272d',
  BAT_PURPLE:    '#b15bff',
  BAT_DARK:      '#7a3dcc',
  GHOST_ORANGE:  '#ff9d4a',
  GHOST_DARK:    '#cc7722',
  DEMON_RED:     '#cc2233',
  DEMON_DARK:    '#8b1a2b',
  // Items
  PROJECTILE:    '#ffd24a',
  GEM_GREEN:     '#44ee66',
  GEM_DARK:      '#22aa44',
  // UI
  HP_BAR_BG:     '#333333',
  HP_BAR_FG:     '#44ff44',
  HP_BAR_LOW:    '#ff4444',
  HP_BAR_MED:    '#ffaa44',
};

// --- Entity Limits (browser crash prevention) ---
const MAX_ENEMIES    = 2000;
const MAX_PROJECTILES = 500;
const MAX_GEMS       = 800;
const MAX_PARTICLES  = 1500;

// --- Enemy Types ---
const ENEMY_TYPES = [
  { name: 'slime', hp: 2,  speed: 60,  damage: 5,  xp: 1, unlockTime: 0  },
  { name: 'bat',   hp: 3,  speed: 100, damage: 8,  xp: 2, unlockTime: 30 },
  { name: 'ghost', hp: 5,  speed: 75,  damage: 12, xp: 3, unlockTime: 60 },
  { name: 'demon', hp: 10, speed: 50,  damage: 20, xp: 5, unlockTime: 90 },
];

// --- Spawn Config ---
const SPAWN_INITIAL_INTERVAL = 1.0;   // seconds
const SPAWN_MIN_INTERVAL     = 0.12;  // seconds
const SPAWN_INTERVAL_RAMP    = 0.008; // decrease per second of survival
const SPAWN_BATCH_BASE       = 1;
const SPAWN_BATCH_INCREASE   = 12;    // seconds per +1 batch size

// --- Player Stats ---
const PLAYER_BASE = {
  radius:     8,
  speed:      160,
  maxHp:      100,
  fireRate:   0.8,    // shots per second
  projSpeed:  350,
  projDamage: 2,
  projCount:  1,
  magnetRange: 80,
};

// --- Level Up Bonuses ---
const LEVEL_BONUS = {
  fireRate:     0.08,  // +shots/sec per level
  projCount:    1,     // +1 projectile every N levels
  projCountEvery: 5,
  maxHp:        10,
  speed:        3,
  magnetRange:  5,
};

// --- XP Curve ---
const XP_BASE = 10;
function xpForLevel(n) { return Math.floor(XP_BASE * Math.pow(1.25, n - 1)); }

// --- Particle Config ---
const PARTICLE_COUNT_PER_KILL = 8;
const PARTICLE_SPEED = 120;
const PARTICLE_LIFE  = 0.4;

// -----------------------------------------------------------------------------
// 2. Sprite System (data-driven dot art)
// -----------------------------------------------------------------------------

/**
 * Convert a character grid + palette map → offscreen canvas sprite.
 * Grid is an array of strings, one per row. Each character maps to a color
 * via the palette map. '.' or ' ' = transparent.
 *
 * Returns an offscreen canvas at native pixel size (scale 1).
 */
function makeSprite(grid, paletteMap, scale = 1) {
  const h = grid.length;
  const w = grid[0].length;
  const canvas = document.createElement('canvas');
  canvas.width = w * scale;
  canvas.height = h * scale;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  for (let y = 0; y < h; y++) {
    const row = grid[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      const color = paletteMap[ch];
      if (color) {
        ctx.fillStyle = color;
        if (scale === 1) {
          ctx.fillRect(x, y, 1, 1);
        } else {
          ctx.fillRect(x * scale, y * scale, scale, scale);
        }
      }
    }
  }
  return canvas;
}

// --- Sprite Grids ---

// Player: wizard with pointy hat, 12×15
const SPRITE_PLAYER_GRID = [
  '.....CC......',
  '....CCCC.....',
  '...CWCCWC....',
  '..CWWCCWWC...',
  '..CCCCCCCC...',
  '.CWWCCCCWWC..',
  '.CW.CCCC.WC..',
  '.CW.WWWW.WC..',
  '..C..WW..C..G',
  '..CC..WW.CC.G',
  '...C.WW..C...',
  '...CC.WWCC...',
  '....C.WC.....',
  '....CCCC.....',
  '.....CC......',
];

// Slime: amorphous blob, 12×10
const SPRITE_SLIME_GRID = [
  '.....RR......',
  '...RRRRRR....',
  '..RRRRRRRR...',
  '.RRrrrrrrRR..',
  '.RRrrrrrrRR..',
  '.RRrrrrrrRR..',
  '.RRrrrrrrRR..',
  '..RRRRRRRR...',
  '...RRRRRR....',
  '.....RR......',
];

// Bat: wings spread, 12×9
const SPRITE_BAT_GRID = [
  '...PP..PP....',
  '..PPPPPPPP...',
  '..PPPPPPPP...',
  '.PP.PPPP.PP..',
  'PPPPPPPPPPPP.',
  'PPPPPPPPPPPP.',
  '.PPPPPPPPPP..',
  '..PPPPPPPP...',
  '...PP..PP....',
];

// Ghost: wavy bottom, 12×11
const SPRITE_GHOST_GRID = [
  '.....OO......',
  '...OOOOOO....',
  '..OOOOOOOO...',
  '.OOO....OOO..',
  '.OOO....OOO..',
  '.OOOOOOOOOO..',
  '.OOOOOOOOOO..',
  '.OOO.OO.OOO..',
  '.OOO.OO.OOO..',
  '.OO.OO.OO.OO.',
  '..OO....OO...',
];

// Demon: horns + fangs, 12×11
const SPRITE_DEMON_GRID = [
  '...DD..DD....',
  '..DDDDDDDD...',
  '..DDDDDDDD...',
  '.DDDRRRRDDD..',
  '.DDRRRRRRDD..',
  '.DDRDRDRDDD..',
  '.DDRRRRRRDD..',
  '..DDRRRRDD...',
  '...DDDDDD....',
  '...DD..DD....',
  '...DD..DD....',
];

// Projectile: small star, 5×5
const SPRITE_PROJ_GRID = [
  '..G..',
  '.GGG.',
  'GGGGG',
  '.GGG.',
  '..G..',
];

// XP Gem: diamond, 5×5
const SPRITE_GEM_GRID = [
  '..g..',
  '.ggg.',
  'ggggg',
  '.ggg.',
  '..g..',
];

// --- Palette Maps ---
const PALETTE_PLAYER = {
  C: PALETTE.PLAYER_CYAN,
  W: PALETTE.PLAYER_WHITE,
  G: PALETTE.PLAYER_GOLD,
};
const PALETTE_SLIME = { R: PALETTE.SLIME_RED, r: PALETTE.SLIME_DARK };
const PALETTE_BAT   = { P: PALETTE.BAT_PURPLE, p: PALETTE.BAT_DARK };
const PALETTE_GHOST = { O: PALETTE.GHOST_ORANGE, o: PALETTE.GHOST_DARK };
const PALETTE_DEMON = { D: PALETTE.DEMON_RED, R: PALETTE.DEMON_DARK };
const PALETTE_PROJ  = { G: PALETTE.PROJECTILE };
const PALETTE_GEM   = { g: PALETTE.GEM_GREEN };

// --- Pre-rendered Sprites (set after canvas init) ---
let sprites = {};

function buildSprites(scale) {
  sprites.player = makeSprite(SPRITE_PLAYER_GRID, PALETTE_PLAYER, scale);
  sprites.slime  = makeSprite(SPRITE_SLIME_GRID,  PALETTE_SLIME,  scale);
  sprites.bat    = makeSprite(SPRITE_BAT_GRID,    PALETTE_BAT,    scale);
  sprites.ghost  = makeSprite(SPRITE_GHOST_GRID,  PALETTE_GHOST,  scale);
  sprites.demon  = makeSprite(SPRITE_DEMON_GRID,  PALETTE_DEMON,  scale);
  sprites.proj   = makeSprite(SPRITE_PROJ_GRID,   PALETTE_PROJ,   scale);
  sprites.gem    = makeSprite(SPRITE_GEM_GRID,    PALETTE_GEM,    scale);
  sprites.enemy  = [sprites.slime, sprites.bat, sprites.ghost, sprites.demon];
}

// -----------------------------------------------------------------------------
// 3. Entity Factories
// -----------------------------------------------------------------------------

function createPlayer(x, y) {
  return {
    x, y,
    vx: 0, vy: 0,
    radius: PLAYER_BASE.radius,
    speed:  PLAYER_BASE.speed,
    hp:     PLAYER_BASE.maxHp,
    maxHp:  PLAYER_BASE.maxHp,
    fireRate:    PLAYER_BASE.fireRate,
    fireTimer:   0,
    projSpeed:   PLAYER_BASE.projSpeed,
    projDamage:  PLAYER_BASE.projDamage,
    projCount:   PLAYER_BASE.projCount,
    magnetRange: PLAYER_BASE.magnetRange,
    invulnTimer: 0,
  };
}

function createEnemy(type, x, y) {
  const t = ENEMY_TYPES[type];
  return {
    x, y,
    vx: 0, vy: 0,
    radius: 5 + type * 1.5,
    speed:  t.speed + (Math.random() - 0.5) * 30,
    hp:     t.hp,
    maxHp:  t.hp,
    damage: t.damage,
    xp:     t.xp,
    type,
  };
}

function createProjectile(x, y, vx, vy, damage) {
  return { x, y, vx, vy, radius: 3, damage };
}

function createGem(x, y, xpValue) {
  return {
    x, y,
    vx: (Math.random() - 0.5) * 40,
    vy: (Math.random() - 0.5) * 40,
    radius: 3,
    xpValue,
    life: 0.3, // brief "bounce" phase before magnet activates
  };
}

function createParticle(x, y, color) {
  const angle = Math.random() * Math.PI * 2;
  const speed = PARTICLE_SPEED * (0.5 + Math.random());
  return {
    x, y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    life:   PARTICLE_LIFE * (0.5 + Math.random() * 0.5),
    maxLife: PARTICLE_LIFE,
    color,
    radius: 1 + Math.random() * 1.5,
  };
}

// -----------------------------------------------------------------------------
// 4. Game State
// -----------------------------------------------------------------------------

const state = {
  // canvas
  canvas: null,
  ctx: null,
  w: 0, h: 0,
  dpr: 1,
  scale: 1, // sprite scale

  // entities
  player: null,
  enemies: [],
  projectiles: [],
  gems: [],
  particles: [],

  // input
  pointerX: 0,
  pointerY: 0,
  pointerActive: false,
  isTouch: false,

  // game
  running: false,
  gameOver: false,
  survivalTime: 0,
  kills: 0,
  level: 1,
  xp: 0,
  xpToNext: xpForLevel(1),

  // spawn
  spawnTimer: 0,
  spawnInterval: SPAWN_INITIAL_INTERVAL,
  batchSize: SPAWN_BATCH_BASE,

  // profiler
  profilerTimer: 0,
  frameTimes: [],
  frameTimeMin: Infinity,
  frameTimeMax: 0,
  lastFrameStamp: 0,
  fps: 60,

  // background pattern (cached)
  bgPattern: null,
};

// --- Swap-remove helpers (avoid splice for GC pressure) ---
function swapRemove(arr, i) {
  const last = arr.length - 1;
  if (i < last) arr[i] = arr[last];
  arr.length = last;
}

// -----------------------------------------------------------------------------
// 5. Initialization
// -----------------------------------------------------------------------------

function initCanvas() {
  const canvas = document.getElementById('game-canvas');
  state.canvas = canvas;
  state.ctx = canvas.getContext('2d');

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, DPR_MAX);
    const w = window.innerWidth;
    const h = window.innerHeight;
    state.w = w;
    state.h = h;
    state.dpr = dpr;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    state.ctx.setTransform(1, 0, 0, 1, 0, 0);
    state.ctx.scale(dpr, dpr);
    state.ctx.imageSmoothingEnabled = false;

    // Determine sprite scale: aim for ~3x on typical screens, max 4x
    const baseScale = Math.max(2, Math.min(4, Math.floor(Math.min(w, h) / 250)));
    state.scale = baseScale;
    buildSprites(baseScale);

    // Rebuild background pattern
    state.bgPattern = buildBgPattern();
  }

  window.addEventListener('resize', resize);
  resize();
}

function buildBgPattern() {
  // Pixel grid: 16×16 tile with subtle dot pattern
  const tileSize = 16;
  const c = document.createElement('canvas');
  c.width = tileSize;
  c.height = tileSize;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0a0a12';
  ctx.fillRect(0, 0, tileSize, tileSize);
  // Subtle grid dots
  ctx.fillStyle = 'rgba(30, 30, 60, 0.4)';
  for (let y = 0; y < tileSize; y += 4) {
    for (let x = 0; x < tileSize; x += 4) {
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return state.ctx.createPattern(c, 'repeat');
}

// -----------------------------------------------------------------------------
// 6. Input Handling
// -----------------------------------------------------------------------------

function initInput() {
  const canvas = state.canvas;

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    state.pointerActive = true;
    state.pointerX = e.clientX;
    state.pointerY = e.clientY;
    state.isTouch = e.pointerType === 'touch';
  });

  canvas.addEventListener('pointermove', (e) => {
    e.preventDefault();
    state.pointerX = e.clientX;
    state.pointerY = e.clientY;
  });

  canvas.addEventListener('pointerup', (e) => {
    e.preventDefault();
    if (state.isTouch) {
      state.pointerActive = false;
    }
  });

  canvas.addEventListener('pointerleave', () => {
    if (state.isTouch) {
      state.pointerActive = false;
    }
  });

  // Mouse: always track cursor (active even without click)
  canvas.addEventListener('pointerenter', (e) => {
    if (e.pointerType === 'mouse') {
      state.pointerActive = true;
    }
  });
}

// -----------------------------------------------------------------------------
// 7. Spawn System
// -----------------------------------------------------------------------------

function spawnEnemies(dt) {
  state.spawnTimer -= dt;
  if (state.spawnTimer > 0) return;

  // Update spawn interval (decreases over time)
  state.spawnInterval = Math.max(
    SPAWN_MIN_INTERVAL,
    SPAWN_INITIAL_INTERVAL - state.survivalTime * SPAWN_INTERVAL_RAMP
  );
  state.spawnTimer = state.spawnInterval;

  // Update batch size
  state.batchSize = SPAWN_BATCH_BASE + Math.floor(state.survivalTime / SPAWN_BATCH_INCREASE);

  for (let i = 0; i < state.batchSize; i++) {
    if (state.enemies.length >= MAX_ENEMIES) break;

    // Pick enemy type based on survival time
    let type = 0;
    for (let t = ENEMY_TYPES.length - 1; t >= 0; t--) {
      if (state.survivalTime >= ENEMY_TYPES[t].unlockTime) {
        type = t;
        // Weight: newer types appear less frequently at first
        if (t > 0 && Math.random() < 0.6) type = t - 1;
        break;
      }
    }

    // Spawn outside screen edges
    const margin = 40;
    let ex, ey;
    const edge = Math.floor(Math.random() * 4);
    switch (edge) {
      case 0: // top
        ex = Math.random() * (state.w + margin * 2) - margin;
        ey = -margin;
        break;
      case 1: // right
        ex = state.w + margin;
        ey = Math.random() * (state.h + margin * 2) - margin;
        break;
      case 2: // bottom
        ex = Math.random() * (state.w + margin * 2) - margin;
        ey = state.h + margin;
        break;
      case 3: // left
        ex = -margin;
        ey = Math.random() * (state.h + margin * 2) - margin;
        break;
    }

    state.enemies.push(createEnemy(type, ex, ey));
  }
}

// -----------------------------------------------------------------------------
// 8. Update Systems
// -----------------------------------------------------------------------------

function updatePlayer(dt) {
  const p = state.player;
  if (!p) return;

  // Movement toward pointer
  if (state.pointerActive) {
    const dx = state.pointerX - p.x;
    const dy = state.pointerY - p.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist > 4) {
      p.vx = (dx / dist) * p.speed;
      p.vy = (dy / dist) * p.speed;
    } else {
      p.vx = 0; p.vy = 0;
    }
  } else {
    p.vx = 0; p.vy = 0;
  }

  p.x += p.vx * dt;
  p.y += p.vy * dt;

  // Clamp to screen
  p.x = Math.max(p.radius, Math.min(state.w - p.radius, p.x));
  p.y = Math.max(p.radius, Math.min(state.h - p.radius, p.y));

  // Invulnerability timer
  if (p.invulnTimer > 0) p.invulnTimer -= dt;

  // Auto-attack: find nearest enemy
  p.fireTimer -= dt;
  if (p.fireTimer <= 0 && state.enemies.length > 0) {
    p.fireTimer = 1 / p.fireRate;

    // Find nearest enemy
    let nearest = null;
    let nearestDist = Infinity;
    for (let i = 0; i < state.enemies.length; i++) {
      const e = state.enemies[i];
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      const d = dx * dx + dy * dy;
      if (d < nearestDist) {
        nearestDist = d;
        nearest = e;
      }
    }

    if (nearest) {
      const dx = nearest.x - p.x;
      const dy = nearest.y - p.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const nx = dx / dist;
      const ny = dy / dist;

      // Fire projectile(s)
      const count = p.projCount;
      const spreadAngle = count > 1 ? 0.15 : 0;

      for (let i = 0; i < count; i++) {
        if (state.projectiles.length >= MAX_PROJECTILES) break;

        let angle = Math.atan2(ny, nx);
        if (count > 1) {
          const offset = (i - (count - 1) / 2) * spreadAngle;
          angle += offset;
        }

        state.projectiles.push(createProjectile(
          p.x, p.y,
          Math.cos(angle) * PLAYER_BASE.projSpeed,
          Math.sin(angle) * PLAYER_BASE.projSpeed,
          p.projDamage
        ));
      }
    }
  }
}

function updateEnemies(dt) {
  const p = state.player;
  if (!p) return;

  for (let i = state.enemies.length - 1; i >= 0; i--) {
    const e = state.enemies[i];

    // Move toward player
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist > 0.1) {
      e.vx = (dx / dist) * e.speed;
      e.vy = (dy / dist) * e.speed;
    }
    e.x += e.vx * dt;
    e.y += e.vy * dt;
  }
}

function updateProjectiles(dt) {
  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const proj = state.projectiles[i];
    proj.x += proj.vx * dt;
    proj.y += proj.vy * dt;

    // Remove if off-screen
    if (proj.x < -50 || proj.x > state.w + 50 ||
        proj.y < -50 || proj.y > state.h + 50) {
      swapRemove(state.projectiles, i);
    }
  }
}

function updateGems(dt) {
  const p = state.player;
  if (!p) return;

  for (let i = state.gems.length - 1; i >= 0; i--) {
    const g = state.gems[i];

    // Brief initial scatter
    if (g.life > 0) {
      g.life -= dt;
      g.x += g.vx * dt;
      g.y += g.vy * dt;
      // slow down
      g.vx *= 0.95;
      g.vy *= 0.95;
    } else {
      // Magnet toward player
      const dx = p.x - g.x;
      const dy = p.y - g.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < p.magnetRange && dist > 2) {
        const speed = 300 + (1 - dist / p.magnetRange) * 400;
        g.x += (dx / dist) * speed * dt;
        g.y += (dy / dist) * speed * dt;
      } else {
        // Slow drift
        g.x += g.vx * dt;
        g.y += g.vy * dt;
      }

      // Collect if very close
      if (dist < 12) {
        collectGem(g);
        swapRemove(state.gems, i);
      }
    }

    // Remove if far off-screen
    if (g.x < -200 || g.x > state.w + 200 ||
        g.y < -200 || g.y > state.h + 200) {
      swapRemove(state.gems, i);
    }
  }
}

function collectGem(gem) {
  state.xp += gem.xpValue;
  // Check level up
  while (state.xp >= state.xpToNext) {
    state.xp -= state.xpToNext;
    levelUp();
  }
}

function levelUp() {
  state.level++;
  state.xpToNext = xpForLevel(state.level);

  const p = state.player;
  p.fireRate += LEVEL_BONUS.fireRate;
  if (state.level % LEVEL_BONUS.projCountEvery === 0) {
    p.projCount += LEVEL_BONUS.projCount;
  }
  p.maxHp += LEVEL_BONUS.maxHp;
  p.hp = Math.min(p.hp + LEVEL_BONUS.maxHp, p.maxHp); // heal on level up
  p.speed += LEVEL_BONUS.speed;
  p.magnetRange += LEVEL_BONUS.magnetRange;
}

function updateParticles(dt) {
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const pt = state.particles[i];
    pt.life -= dt;
    if (pt.life <= 0) {
      swapRemove(state.particles, i);
      continue;
    }
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vx *= 0.96;
    pt.vy *= 0.96;
  }
}

// -----------------------------------------------------------------------------
// 9. Collision Detection (brute-force)
// -----------------------------------------------------------------------------

function collideProjectilesVsEnemies() {
  for (let pi = state.projectiles.length - 1; pi >= 0; pi--) {
    const proj = state.projectiles[pi];
    let hit = false;

    for (let ei = state.enemies.length - 1; ei >= 0; ei--) {
      const e = state.enemies[ei];
      const dx = proj.x - e.x;
      const dy = proj.y - e.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const minDist = proj.radius + e.radius;

      if (dist < minDist) {
        // Hit!
        e.hp -= proj.damage;
        hit = true;

        if (e.hp <= 0) {
          killEnemy(ei);
        }
        break; // projectile hits one enemy only
      }
    }

    if (hit) {
      swapRemove(state.projectiles, pi);
    }
  }
}

function killEnemy(idx) {
  const e = state.enemies[idx];
  state.kills++;

  // Drop gem
  if (state.gems.length < MAX_GEMS) {
    state.gems.push(createGem(e.x, e.y, e.xp));
  }

  // Spawn particles
  const particleColors = [
    PALETTE.SLIME_RED, PALETTE.BAT_PURPLE,
    PALETTE.GHOST_ORANGE, PALETTE.DEMON_RED
  ];
  const color = particleColors[e.type] || PALETTE.SLIME_RED;
  for (let i = 0; i < PARTICLE_COUNT_PER_KILL; i++) {
    if (state.particles.length >= MAX_PARTICLES) break;
    state.particles.push(createParticle(e.x, e.y, color));
  }

  swapRemove(state.enemies, idx);
}

function collideEnemiesVsPlayer() {
  const p = state.player;
  if (!p || p.invulnTimer > 0) return;

  for (let i = state.enemies.length - 1; i >= 0; i--) {
    const e = state.enemies[i];
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const minDist = p.radius + e.radius;

    if (dist < minDist) {
      p.hp -= e.damage;
      p.invulnTimer = 0.15; // brief invulnerability

      // Knockback enemy
      const nx = dist > 0.1 ? dx / dist : 0;
      const ny = dist > 0.1 ? dy / dist : 0;
      e.x -= nx * 20;
      e.y -= ny * 20;

      if (p.hp <= 0) {
        p.hp = 0;
        endGame();
        return;
      }
    }
  }
}

// -----------------------------------------------------------------------------
// 10. Rendering
// -----------------------------------------------------------------------------

function render() {
  const ctx = state.ctx;
  const p = state.player;
  const s = state.scale;

  // --- Clear ---
  ctx.fillStyle = '#080812';
  ctx.fillRect(0, 0, state.w, state.h);

  // --- Background grid ---
  if (state.bgPattern) {
    ctx.fillStyle = state.bgPattern;
    ctx.fillRect(0, 0, state.w, state.h);
  }

  // --- Gems (render below enemies) ---
  for (let i = 0; i < state.gems.length; i++) {
    const g = state.gems[i];
    const sw = sprites.gem.width;
    const sh = sprites.gem.height;
    ctx.drawImage(sprites.gem, g.x - sw / 2, g.y - sh / 2, sw, sh);
  }

  // --- Enemies ---
  for (let i = 0; i < state.enemies.length; i++) {
    const e = state.enemies[i];
    const spr = sprites.enemy[e.type] || sprites.slime;
    const sw = spr.width;
    const sh = spr.height;
    ctx.drawImage(spr, e.x - sw / 2, e.y - sh / 2, sw, sh);

    // HP bar (only if damaged)
    if (e.hp < e.maxHp) {
      const bw = sw;
      const bh = 2;
      const by = e.y - sh / 2 - 4;
      const ratio = e.hp / e.maxHp;
      ctx.fillStyle = PALETTE.HP_BAR_BG;
      ctx.fillRect(e.x - bw / 2, by, bw, bh);
      ctx.fillStyle = ratio > 0.5 ? PALETTE.HP_BAR_FG :
                      ratio > 0.25 ? PALETTE.HP_BAR_MED : PALETTE.HP_BAR_LOW;
      ctx.fillRect(e.x - bw / 2, by, bw * ratio, bh);
    }
  }

  // --- Player ---
  if (p) {
    // Invulnerability flicker
    if (p.invulnTimer <= 0 || Math.floor(p.invulnTimer * 30) % 2 === 0) {
      const spr = sprites.player;
      const sw = spr.width;
      const sh = spr.height;
      ctx.drawImage(spr, p.x - sw / 2, p.y - sh / 2, sw, sh);
    }

    // HP bar
    const bw = 30;
    const bh = 3;
    const by = p.y - sprites.player.height / 2 - 6;
    const ratio = p.hp / p.maxHp;
    ctx.fillStyle = PALETTE.HP_BAR_BG;
    ctx.fillRect(p.x - bw / 2, by, bw, bh);
    ctx.fillStyle = ratio > 0.5 ? PALETTE.HP_BAR_FG :
                    ratio > 0.25 ? PALETTE.HP_BAR_MED : PALETTE.HP_BAR_LOW;
    ctx.fillRect(p.x - bw / 2, by, bw * ratio, bh);
  }

  // --- Projectiles ---
  for (let i = 0; i < state.projectiles.length; i++) {
    const proj = state.projectiles[i];
    const sw = sprites.proj.width;
    const sh = sprites.proj.height;
    ctx.drawImage(sprites.proj, proj.x - sw / 2, proj.y - sh / 2, sw, sh);
  }

  // --- Particles ---
  for (let i = 0; i < state.particles.length; i++) {
    const pt = state.particles[i];
    const alpha = Math.max(0, pt.life / pt.maxLife);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = pt.color;
    ctx.fillRect(pt.x - pt.radius, pt.y - pt.radius, pt.radius * 2, pt.radius * 2);
  }
  ctx.globalAlpha = 1;

  // --- CRT scanline overlay ---
  ctx.fillStyle = 'rgba(0, 0, 0, 0.04)';
  for (let y = 0; y < state.h; y += 3) {
    ctx.fillRect(0, y, state.w, 1);
  }
}

// -----------------------------------------------------------------------------
// 11. Profiler
// -----------------------------------------------------------------------------

function updateProfiler(dt, frameMs) {
  state.profilerTimer -= dt * 1000; // dt is in seconds, profilerTimer in ms
  state.frameTimes.push(frameMs);
  if (frameMs < state.frameTimeMin) state.frameTimeMin = frameMs;
  if (frameMs > state.frameTimeMax) state.frameTimeMax = frameMs;

  if (state.profilerTimer > 0) return;
  state.profilerTimer = PROFILER_INTERVAL;

  // Calculate average FPS over the window
  const windowFrames = state.frameTimes.length;
  const avgMs = windowFrames > 0
    ? state.frameTimes.reduce((a, b) => a + b, 0) / windowFrames
    : frameMs;
  const fps = avgMs > 0 ? 1000 / avgMs : 60;
  state.fps = fps;

  // Reset
  state.frameTimes.length = 0;
  state.frameTimeMin = Infinity;
  state.frameTimeMax = 0;

  // Update DOM
  const totalEnts = state.enemies.length + state.projectiles.length +
                    state.gems.length + state.particles.length + 1;

  const fpsEl = document.getElementById('prof-fps');
  const msEl  = document.getElementById('prof-ms');
  const entEl = document.getElementById('prof-ent');
  const timeEl = document.getElementById('prof-time');
  const lvEl   = document.getElementById('prof-lv');
  const resEl  = document.getElementById('prof-res');

  if (fpsEl) {
    fpsEl.textContent = fps.toFixed(0);
    fpsEl.style.color = fps >= 50 ? '#44ff44' : fps >= 30 ? '#ffaa44' : '#ff4444';
  }
  if (msEl) {
    msEl.textContent = `${avgMs.toFixed(1)} [${state.frameTimeMin.toFixed(1)}–${state.frameTimeMax.toFixed(1)}]`;
  }
  if (entEl) {
    entEl.textContent =
      `T:${totalEnts} E:${state.enemies.length} P:${state.projectiles.length} G:${state.gems.length} X:${state.particles.length}`;
  }
  if (timeEl) {
    const t = state.survivalTime;
    const m = Math.floor(t / 60);
    const s = Math.floor(t % 60);
    timeEl.textContent = `${m}:${s.toString().padStart(2, '0')}`;
  }
  if (lvEl) {
    lvEl.textContent = `${state.level} / ${state.kills}`;
  }
  if (resEl) {
    resEl.textContent = `${state.canvas.width}x${state.canvas.height} @${state.dpr}x`;
  }
}

// -----------------------------------------------------------------------------
// 12. Game Flow
// -----------------------------------------------------------------------------

function startGame() {
  // Reset state
  state.enemies.length = 0;
  state.projectiles.length = 0;
  state.gems.length = 0;
  state.particles.length = 0;
  state.frameTimes.length = 0;
  state.frameTimeMin = Infinity;
  state.frameTimeMax = 0;
  state.survivalTime = 0;
  state.kills = 0;
  state.level = 1;
  state.xp = 0;
  state.xpToNext = xpForLevel(1);
  state.spawnTimer = 0.5; // small delay before first spawn
  state.spawnInterval = SPAWN_INITIAL_INTERVAL;
  state.batchSize = SPAWN_BATCH_BASE;
  state.profilerTimer = 0;
  state.fps = 60;
  state.running = true;
  state.gameOver = false;
  state.lastFrameStamp = 0;

  // Create player at center
  state.player = createPlayer(state.w / 2, state.h / 2);

  // Hide overlays
  document.getElementById('overlay-start').classList.add('hidden');
  document.getElementById('overlay-gameover').classList.add('hidden');
  document.getElementById('profiler').classList.remove('hidden');

  // Start loop
  requestAnimationFrame(gameLoop);
}

function endGame() {
  state.running = false;
  state.gameOver = true;
  state.player = null;

  document.getElementById('overlay-gameover').classList.remove('hidden');
  document.getElementById('go-time').textContent =
    `${Math.floor(state.survivalTime / 60)}m ${Math.floor(state.survivalTime % 60)}s`;
  document.getElementById('go-kills').textContent = state.kills;
  document.getElementById('go-level').textContent = state.level;
}

// -----------------------------------------------------------------------------
// 13. Main Game Loop
// -----------------------------------------------------------------------------

function gameLoop(timestamp) {
  if (!state.running) return;

  // Calculate dt
  if (state.lastFrameStamp === 0) state.lastFrameStamp = timestamp;
  let dt = (timestamp - state.lastFrameStamp) / 1000;
  state.lastFrameStamp = timestamp;

  // Clamp dt (prevent spiral of death on tab switch)
  dt = Math.min(dt, 0.05);
  if (dt <= 0) { requestAnimationFrame(gameLoop); return; }

  const t0 = performance.now();

  // --- Update ---
  state.survivalTime += dt;

  spawnEnemies(dt);
  updatePlayer(dt);
  updateEnemies(dt);
  updateProjectiles(dt);
  updateGems(dt);
  updateParticles(dt);

  // Collision (brute-force)
  collideProjectilesVsEnemies();
  collideEnemiesVsPlayer();

  // --- Render ---
  render();

  const t1 = performance.now();
  const frameMs = t1 - t0;

  // --- Profiler ---
  updateProfiler(dt, frameMs);

  requestAnimationFrame(gameLoop);
}

// -----------------------------------------------------------------------------
// 14. Bootstrap
// -----------------------------------------------------------------------------

function init() {
  initCanvas();
  initInput();

  // Button handlers
  document.getElementById('btn-start').addEventListener('click', startGame);
  document.getElementById('btn-restart').addEventListener('click', startGame);

  // Keyboard: Space to start/restart
  document.addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
      e.preventDefault();
      if (!state.running || state.gameOver) {
        startGame();
      }
    }
  });

  // Start immediately on load (auto-start, but overlay shown)
  // Actually, wait for user click per spec: start overlay shown first
}

// Run on DOM ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}