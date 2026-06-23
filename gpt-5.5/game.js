(() => {
  "use strict";

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d", { alpha: false });

  const ui = {
    startOverlay: document.getElementById("startOverlay"),
    gameOverOverlay: document.getElementById("gameOverOverlay"),
    startButton: document.getElementById("startButton"),
    restartButton: document.getElementById("restartButton"),
    finalStats: document.getElementById("finalStats"),
    fps: document.getElementById("statFps"),
    ms: document.getElementById("statMs"),
    ent: document.getElementById("statEnt"),
    time: document.getElementById("statTime"),
    level: document.getElementById("statLevel"),
    res: document.getElementById("statRes"),
  };

  const MAX_ENEMIES = 2600;
  const MAX_PROJECTILES = 900;
  const MAX_GEMS = 1600;
  const MAX_PARTICLES = 3200;

  const TWO_PI = Math.PI * 2;
  const COLORS = {
    cyan: "#46d7ff",
    white: "#f2f7ff",
    gold: "#ffd24a",
    green: "#62f08e",
    bg: "#05070d",
    bg2: "#07111c",
    grid: "#0f2536",
    red: "#e8413f",
    purple: "#b15bff",
    orange: "#ff9d4a",
    darkRed: "#8b1a2b",
  };

  let viewW = 0;
  let viewH = 0;
  let dpr = 1;
  let bgPattern = null;
  let sprites = null;
  let enemyTypes = null;
  let lastFrameTs = 0;
  const safeArea = {
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  };

  const enemies = [];
  const projectiles = [];
  const gems = [];
  const particles = [];

  const input = {
    x: 0,
    y: 0,
    active: false,
    pointerId: null,
    pointerType: "mouse",
  };

  const profile = {
    lastTs: 0,
    frames: 0,
    workSum: 0,
    workMin: Infinity,
    workMax: 0,
  };

  let player = null;
  let game = null;

  function makeSprite(grid, palette) {
    const width = Math.max(...grid.map((row) => row.length));
    const height = grid.length;
    const sprite = document.createElement("canvas");
    const sctx = sprite.getContext("2d");
    sprite.width = width;
    sprite.height = height;
    sctx.imageSmoothingEnabled = false;

    for (let y = 0; y < height; y += 1) {
      const row = grid[y];
      for (let x = 0; x < width; x += 1) {
        const color = palette[row[x]];
        if (!color) continue;
        sctx.fillStyle = color;
        sctx.fillRect(x, y, 1, 1);
      }
    }

    return { canvas: sprite, width, height };
  }

  function buildSprites() {
    const heroPalette = {
      c: COLORS.cyan,
      w: COLORS.white,
      g: COLORS.gold,
      b: "#142640",
      s: "#f2b27b",
    };
    const redPalette = { r: COLORS.red, d: COLORS.darkRed, w: COLORS.white };
    const batPalette = { p: COLORS.purple, d: "#3b175f", w: COLORS.white };
    const ghostPalette = { o: COLORS.orange, d: "#9f4f23", w: COLORS.white };
    const demonPalette = {
      d: COLORS.darkRed,
      r: "#d92d36",
      f: COLORS.white,
      w: COLORS.gold,
    };
    const goldPalette = { g: COLORS.gold, w: COLORS.white };
    const gemPalette = { x: COLORS.green, w: COLORS.white };

    return {
      player: makeSprite(
        [
          ".....g......",
          "....ccc.....",
          "...ccwcc....",
          "..ccccc.....",
          "...bbbw.....",
          "..bwswb.....",
          "..bcccb.....",
          "...bbb......",
          "..cbbbc.....",
          ".ccbbbcc....",
          ".c.bbb.c....",
          "...b.b......",
          "..bb.bb.....",
          "..w...w.....",
          ".ww...ww....",
        ],
        heroPalette,
      ),
      slime: makeSprite(
        [
          "............",
          "...rrrr.....",
          "..rrrrrr....",
          ".rrrwwrr....",
          ".rrrrrrr....",
          "rrrrrrrrr...",
          "rrdrrdrrr...",
          ".rrrrrrr....",
          "..r..r......",
          "............",
        ],
        redPalette,
      ),
      bat: makeSprite(
        [
          "............",
          "p..p..p..p..",
          "pp.pppp.pp..",
          ".pppwwppp...",
          "..ppddpp....",
          ".pppwwppp...",
          "ppp....ppp..",
          "p........p..",
          "............",
        ],
        batPalette,
      ),
      ghost: makeSprite(
        [
          "....oooo....",
          "...oooooo...",
          "..oowwoo....",
          "..oooooo....",
          "..oooooo....",
          "..oooooo....",
          "..oooooo....",
          "..oo..oo....",
          "..o.o.o.....",
          "..o...o.....",
          "............",
        ],
        ghostPalette,
      ),
      demon: makeSprite(
        [
          "d..d....d..d",
          ".dddddddddd.",
          ".ddrddddrdd.",
          ".dddddddddd.",
          "..ddwwwwdd..",
          "..ddffffdd..",
          ".dddddddddd.",
          "..ddrrrrdd..",
          "..d......d..",
          ".dd......dd.",
          "............",
        ],
        demonPalette,
      ),
      projectile: makeSprite(
        [
          "..g..",
          ".ggg.",
          "ggwgg",
          ".ggg.",
          "..g..",
        ],
        goldPalette,
      ),
      gem: makeSprite(
        [
          "..x..",
          ".xxx.",
          "xxwxx",
          ".xxx.",
          "..x..",
        ],
        gemPalette,
      ),
    };
  }

  function buildEnemyTypes() {
    return [
      {
        sprite: sprites.slime,
        color: COLORS.red,
        hp: 12,
        speed: 42,
        radius: 15,
        scale: 3.2,
        xp: 3,
        contact: 7,
      },
      {
        sprite: sprites.bat,
        color: COLORS.purple,
        hp: 18,
        speed: 68,
        radius: 15,
        scale: 3.3,
        xp: 4,
        contact: 9,
      },
      {
        sprite: sprites.ghost,
        color: COLORS.orange,
        hp: 30,
        speed: 50,
        radius: 18,
        scale: 3.4,
        xp: 7,
        contact: 12,
      },
      {
        sprite: sprites.demon,
        color: COLORS.darkRed,
        hp: 48,
        speed: 58,
        radius: 20,
        scale: 3.8,
        xp: 11,
        contact: 16,
      },
    ];
  }

  function createBackgroundPattern() {
    const tile = document.createElement("canvas");
    const tctx = tile.getContext("2d");
    tile.width = 32;
    tile.height = 32;
    tctx.imageSmoothingEnabled = false;
    tctx.fillStyle = COLORS.bg2;
    tctx.fillRect(0, 0, tile.width, tile.height);
    tctx.fillStyle = "#0b1b2a";
    tctx.fillRect(0, 0, tile.width, 1);
    tctx.fillRect(0, 0, 1, tile.height);
    tctx.fillStyle = COLORS.grid;
    tctx.fillRect(8, 8, 2, 2);
    tctx.fillRect(24, 18, 1, 1);
    return ctx.createPattern(tile, "repeat");
  }

  function resetState() {
    enemies.length = 0;
    projectiles.length = 0;
    gems.length = 0;
    particles.length = 0;

    player = {
      x: viewW / 2,
      y: viewH / 2,
      radius: 18,
      hp: 100,
      maxHp: 100,
      speed: 235,
      level: 1,
      xp: 0,
      nextXp: 12,
      fireTimer: 0.2,
      fireInterval: 0.46,
      shots: 1,
      damage: 10,
      magnet: 92,
      scale: 4,
    };

    game = {
      running: false,
      over: false,
      time: 0,
      kills: 0,
      spawnTimer: 0.15,
    };

    input.x = player.x;
    input.y = player.y;
    input.active = false;
    input.pointerId = null;
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    viewW = Math.max(320, window.innerWidth);
    viewH = Math.max(240, window.innerHeight);
    updateSafeArea();
    canvas.width = Math.floor(viewW * dpr);
    canvas.height = Math.floor(viewH * dpr);
    canvas.style.width = `${viewW}px`;
    canvas.style.height = `${viewH}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    bgPattern = createBackgroundPattern();

    if (!player) return;
    player.x = clamp(player.x, player.radius, viewW - player.radius);
    player.y = clamp(player.y, player.radius, viewH - player.radius);
    input.x = clamp(input.x, 0, viewW);
    input.y = clamp(input.y, 0, viewH);
  }

  function updateSafeArea() {
    const styles = getComputedStyle(document.documentElement);
    safeArea.top = readPx(styles.getPropertyValue("--safe-top"));
    safeArea.right = readPx(styles.getPropertyValue("--safe-right"));
    safeArea.bottom = readPx(styles.getPropertyValue("--safe-bottom"));
    safeArea.left = readPx(styles.getPropertyValue("--safe-left"));
  }

  function readPx(value) {
    const parsed = Number.parseFloat(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function removeAt(list, index) {
    const last = list.length - 1;
    list[index] = list[last];
    list.pop();
  }

  function pointerPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: clamp(event.clientX - rect.left, 0, viewW),
      y: clamp(event.clientY - rect.top, 0, viewH),
    };
  }

  function setPointer(event, active) {
    const point = pointerPoint(event);
    input.x = point.x;
    input.y = point.y;
    input.pointerType = event.pointerType || "mouse";
    input.active = active;
  }

  function onPointerDown(event) {
    if (!game.running) return;
    canvas.setPointerCapture?.(event.pointerId);
    input.pointerId = event.pointerId;
    setPointer(event, true);
    event.preventDefault();
  }

  function onPointerMove(event) {
    if (!game.running) return;
    if (event.pointerType === "mouse") {
      setPointer(event, true);
      return;
    }
    if (input.pointerId === event.pointerId) {
      setPointer(event, true);
      event.preventDefault();
    }
  }

  function onPointerUp(event) {
    if (input.pointerId === event.pointerId) {
      input.pointerId = null;
      if (event.pointerType !== "mouse") {
        input.active = false;
      }
    }
  }

  function startGame() {
    resetState();
    game.running = true;
    game.over = false;
    ui.startOverlay.classList.add("overlay--hidden");
    ui.gameOverOverlay.classList.add("overlay--hidden");
    lastFrameTs = performance.now();
  }

  function endGame() {
    game.running = false;
    game.over = true;
    ui.finalStats.textContent = [
      `TIME ${formatTime(game.time)}`,
      `LV ${player.level} / KILL ${game.kills}`,
      `ENT ${countEntities()}`,
    ].join("\n");
    ui.gameOverOverlay.classList.remove("overlay--hidden");
  }

  function update(dt) {
    game.time += dt;
    updatePlayer(dt);
    updateSpawning(dt);
    updateEnemies(dt);
    updateProjectiles(dt);
    updateGems(dt);
    updateParticles(dt);

    if (player.hp <= 0 && game.running) {
      player.hp = 0;
      endGame();
    }
  }

  function updatePlayer(dt) {
    if (input.active) {
      const dx = input.x - player.x;
      const dy = input.y - player.y;
      const distSq = dx * dx + dy * dy;
      if (distSq > 9) {
        const dist = Math.sqrt(distSq);
        const step = Math.min(player.speed * dt, dist);
        player.x += (dx / dist) * step;
        player.y += (dy / dist) * step;
      }
    }

    player.x = clamp(player.x, player.radius, viewW - player.radius);
    player.y = clamp(player.y, player.radius, viewH - player.radius);

    player.fireTimer -= dt;
    if (player.fireTimer <= 0) {
      player.fireTimer += player.fireInterval;
      fireAtNearestEnemy();
    }
  }

  function updateSpawning(dt) {
    game.spawnTimer -= dt;
    if (game.spawnTimer > 0) return;

    const spawnInterval = Math.max(0.12, 1 - game.time * 0.0055);
    game.spawnTimer += spawnInterval;

    const batchSize = 1 + Math.floor(game.time / 12);
    for (let i = 0; i < batchSize && enemies.length < MAX_ENEMIES; i += 1) {
      spawnEnemy();
    }
  }

  function spawnEnemy() {
    const typeIndex = pickEnemyType();
    const type = enemyTypes[typeIndex];
    const margin = 44;
    const edge = Math.floor(Math.random() * 4);
    let x = 0;
    let y = 0;

    if (edge === 0) {
      x = Math.random() * viewW;
      y = -margin;
    } else if (edge === 1) {
      x = viewW + margin;
      y = Math.random() * viewH;
    } else if (edge === 2) {
      x = Math.random() * viewW;
      y = viewH + margin;
    } else {
      x = -margin;
      y = Math.random() * viewH;
    }

    const hpGrowth = 1 + Math.min(2.8, game.time * 0.014);
    const speedGrowth = 1 + Math.min(0.7, game.time * 0.0025);
    enemies.push({
      x,
      y,
      type: typeIndex,
      sprite: type.sprite,
      color: type.color,
      hp: type.hp * hpGrowth,
      maxHp: type.hp * hpGrowth,
      speed: type.speed * speedGrowth,
      radius: type.radius,
      scale: type.scale,
      xp: type.xp,
      contact: type.contact,
      flash: 0,
    });
  }

  function pickEnemyType() {
    const t = game.time;
    const r = Math.random();
    if (t < 30) return 0;
    if (t < 60) return r < 0.7 ? 0 : 1;
    if (t < 90) return r < 0.42 ? 0 : r < 0.75 ? 1 : 2;
    return r < 0.24 ? 0 : r < 0.54 ? 1 : r < 0.8 ? 2 : 3;
  }

  function updateEnemies(dt) {
    for (let i = enemies.length - 1; i >= 0; i -= 1) {
      const enemy = enemies[i];
      const dx = player.x - enemy.x;
      const dy = player.y - enemy.y;
      const distSq = dx * dx + dy * dy;
      const dist = Math.sqrt(distSq) || 1;
      enemy.x += (dx / dist) * enemy.speed * dt;
      enemy.y += (dy / dist) * enemy.speed * dt;
      enemy.flash = Math.max(0, enemy.flash - dt);

      const hitRadius = enemy.radius + player.radius;
      if (distSq < hitRadius * hitRadius) {
        player.hp -= enemy.contact * dt;
      }
    }
  }

  function fireAtNearestEnemy() {
    if (enemies.length === 0 || projectiles.length >= MAX_PROJECTILES) return;

    let nearest = null;
    let nearestDist = Infinity;
    for (let i = 0; i < enemies.length; i += 1) {
      const enemy = enemies[i];
      const dx = enemy.x - player.x;
      const dy = enemy.y - player.y;
      const distSq = dx * dx + dy * dy;
      if (distSq < nearestDist) {
        nearestDist = distSq;
        nearest = enemy;
      }
    }

    if (!nearest) return;
    const baseAngle = Math.atan2(nearest.y - player.y, nearest.x - player.x);
    const spread = Math.min(0.58, 0.15 * (player.shots - 1));
    const start = baseAngle - spread / 2;
    const step = player.shots > 1 ? spread / (player.shots - 1) : 0;

    for (let i = 0; i < player.shots && projectiles.length < MAX_PROJECTILES; i += 1) {
      const angle = start + step * i;
      const vx = Math.cos(angle) * 455;
      const vy = Math.sin(angle) * 455;
      projectiles.push({
        x: player.x + Math.cos(angle) * 22,
        y: player.y + Math.sin(angle) * 22,
        vx,
        vy,
        radius: 8,
        damage: player.damage,
        life: 1.55,
      });
    }
  }

  function updateProjectiles(dt) {
    for (let i = projectiles.length - 1; i >= 0; i -= 1) {
      const projectile = projectiles[i];
      projectile.x += projectile.vx * dt;
      projectile.y += projectile.vy * dt;
      projectile.life -= dt;

      if (
        projectile.life <= 0 ||
        projectile.x < -80 ||
        projectile.x > viewW + 80 ||
        projectile.y < -80 ||
        projectile.y > viewH + 80
      ) {
        removeAt(projectiles, i);
        continue;
      }

      let consumed = false;
      for (let j = enemies.length - 1; j >= 0; j -= 1) {
        const enemy = enemies[j];
        const dx = enemy.x - projectile.x;
        const dy = enemy.y - projectile.y;
        const radius = enemy.radius + projectile.radius;
        if (dx * dx + dy * dy > radius * radius) continue;

        enemy.hp -= projectile.damage;
        enemy.flash = 0.08;
        spawnParticles(projectile.x, projectile.y, enemy.color, 2);
        removeAt(projectiles, i);
        consumed = true;

        if (enemy.hp <= 0) {
          killEnemy(j);
        }
        break;
      }

      if (consumed) continue;
    }
  }

  function killEnemy(index) {
    const enemy = enemies[index];
    game.kills += 1;
    spawnGem(enemy.x, enemy.y, enemy.xp);
    spawnParticles(enemy.x, enemy.y, enemy.color, 10 + enemy.type * 4);
    removeAt(enemies, index);
  }

  function spawnGem(x, y, value) {
    if (gems.length >= MAX_GEMS) return;
    gems.push({
      x,
      y,
      value,
      radius: 9,
      wobble: Math.random() * TWO_PI,
    });
  }

  function updateGems(dt) {
    const magnetRadius = player.magnet + player.level * 5;
    const magnetSq = magnetRadius * magnetRadius;
    const collectRadius = player.radius + 10;
    const collectSq = collectRadius * collectRadius;

    for (let i = gems.length - 1; i >= 0; i -= 1) {
      const gem = gems[i];
      gem.wobble += dt * 5;
      const dx = player.x - gem.x;
      const dy = player.y - gem.y;
      const distSq = dx * dx + dy * dy;

      if (distSq < collectSq) {
        gainXp(gem.value);
        removeAt(gems, i);
        continue;
      }

      if (distSq < magnetSq) {
        const dist = Math.sqrt(distSq) || 1;
        const speed = 185 + player.level * 13 + (1 - dist / magnetRadius) * 280;
        gem.x += (dx / dist) * speed * dt;
        gem.y += (dy / dist) * speed * dt;
      }
    }
  }

  function gainXp(amount) {
    player.xp += amount;
    while (player.xp >= player.nextXp) {
      player.xp -= player.nextXp;
      player.level += 1;
      player.nextXp = Math.floor(player.nextXp * 1.22 + 10);
      player.maxHp += 4;
      player.hp = Math.min(player.maxHp, player.hp + 10);
      player.speed += 5;
      player.fireInterval = Math.max(0.12, player.fireInterval * 0.93);
      player.shots = Math.min(9, 1 + Math.floor(player.level / 3));
      player.damage += 1.2;
      player.magnet += 3;
      spawnParticles(player.x, player.y, COLORS.cyan, 26);
    }
  }

  function spawnParticles(x, y, color, count) {
    const available = MAX_PARTICLES - particles.length;
    const actual = Math.min(available, count);
    for (let i = 0; i < actual; i += 1) {
      const angle = Math.random() * TWO_PI;
      const speed = 35 + Math.random() * 130;
      const life = 0.35 + Math.random() * 0.75;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        color,
        size: 2 + Math.floor(Math.random() * 3),
        life,
        maxLife: life,
      });
    }
  }

  function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const particle = particles[i];
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vx *= 1 - dt * 2.4;
      particle.vy *= 1 - dt * 2.4;
      particle.life -= dt;
      if (particle.life <= 0) {
        removeAt(particles, i);
      }
    }
  }

  function render() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, viewW, viewH);
    ctx.fillStyle = bgPattern || COLORS.bg;
    ctx.fillRect(0, 0, viewW, viewH);

    for (let i = 0; i < gems.length; i += 1) {
      const gem = gems[i];
      drawSprite(sprites.gem, gem.x, gem.y + Math.sin(gem.wobble) * 2, 3);
    }

    renderParticles();

    for (let i = 0; i < projectiles.length; i += 1) {
      const projectile = projectiles[i];
      drawSprite(sprites.projectile, projectile.x, projectile.y, 3);
    }

    for (let i = 0; i < enemies.length; i += 1) {
      drawEnemy(enemies[i]);
    }

    drawPlayer();
    drawXpStrip();
  }

  function renderParticles() {
    for (let i = 0; i < particles.length; i += 1) {
      const particle = particles[i];
      const alpha = Math.max(0, particle.life / particle.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = particle.color;
      ctx.fillRect(
        Math.round(particle.x),
        Math.round(particle.y),
        particle.size,
        particle.size,
      );
    }
    ctx.globalAlpha = 1;
  }

  function drawEnemy(enemy) {
    drawSprite(enemy.sprite, enemy.x, enemy.y, enemy.scale);
    if (enemy.flash > 0) {
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = COLORS.white;
      ctx.fillRect(
        Math.round(enemy.x - enemy.radius),
        Math.round(enemy.y - enemy.radius),
        enemy.radius * 2,
        enemy.radius * 2,
      );
      ctx.globalAlpha = 1;
    }

    if (enemy.hp < enemy.maxHp || enemy.type >= 2) {
      const width = enemy.radius * 2;
      const x = Math.round(enemy.x - width / 2);
      const y = Math.round(enemy.y - enemy.radius - 9);
      ctx.fillStyle = "rgba(0, 0, 0, 0.68)";
      ctx.fillRect(x, y, width, 4);
      ctx.fillStyle = enemy.color;
      ctx.fillRect(x, y, Math.max(1, width * (enemy.hp / enemy.maxHp)), 4);
    }
  }

  function drawPlayer() {
    drawSprite(sprites.player, player.x, player.y - 4, player.scale);

    const barW = 56;
    const barX = Math.round(player.x - barW / 2);
    const barY = Math.round(player.y - player.radius - 17);
    ctx.fillStyle = "rgba(0, 0, 0, 0.72)";
    ctx.fillRect(barX, barY, barW, 6);
    ctx.fillStyle = COLORS.red;
    ctx.fillRect(barX + 1, barY + 1, barW - 2, 4);
    ctx.fillStyle = COLORS.cyan;
    ctx.fillRect(barX + 1, barY + 1, Math.max(0, (barW - 2) * (player.hp / player.maxHp)), 4);
  }

  function drawXpStrip() {
    const margin = 10;
    const stripH = 5;
    const x = margin + safeArea.left;
    const y = viewH - stripH - margin - safeArea.bottom;
    const w = Math.max(20, viewW - x - margin - safeArea.right);
    const ratio = player.nextXp > 0 ? player.xp / player.nextXp : 0;
    ctx.fillStyle = "rgba(0, 0, 0, 0.62)";
    ctx.fillRect(x, y, w, stripH);
    ctx.fillStyle = COLORS.green;
    ctx.fillRect(x, y, Math.min(w, w * ratio), stripH);
  }

  function drawSprite(sprite, centerX, centerY, scale) {
    const width = sprite.width * scale;
    const height = sprite.height * scale;
    ctx.drawImage(
      sprite.canvas,
      Math.round(centerX - width / 2),
      Math.round(centerY - height / 2),
      width,
      height,
    );
  }

  function updateProfiler(ts, workMs) {
    profile.frames += 1;
    profile.workSum += workMs;
    profile.workMin = Math.min(profile.workMin, workMs);
    profile.workMax = Math.max(profile.workMax, workMs);

    if (!profile.lastTs) {
      profile.lastTs = ts;
      return;
    }

    const elapsed = ts - profile.lastTs;
    if (elapsed < 250) return;

    const fps = (profile.frames * 1000) / elapsed;
    const avg = profile.workSum / profile.frames;
    ui.fps.textContent = fps.toFixed(0);
    ui.fps.className = fps >= 50 ? "fps-good" : fps >= 30 ? "fps-warn" : "fps-bad";
    ui.ms.textContent = `${avg.toFixed(2)} / ${profile.workMin.toFixed(2)}-${profile.workMax.toFixed(2)}`;
    ui.ent.textContent =
      `${countEntities()} E${enemies.length} P${projectiles.length} G${gems.length} Fx${particles.length}`;
    ui.time.textContent = formatTime(game.time);
    ui.level.textContent = `${player.level} / ${game.kills}`;
    ui.res.textContent = `${Math.round(viewW)}x${Math.round(viewH)} @${dpr.toFixed(1)}`;

    profile.lastTs = ts;
    profile.frames = 0;
    profile.workSum = 0;
    profile.workMin = Infinity;
    profile.workMax = 0;
  }

  function countEntities() {
    return enemies.length + projectiles.length + gems.length + particles.length;
  }

  function formatTime(seconds) {
    const safeSeconds = Math.max(0, Math.floor(seconds));
    const minutes = Math.floor(safeSeconds / 60);
    const rest = safeSeconds % 60;
    return `${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
  }

  function frame(ts) {
    if (!lastFrameTs) lastFrameTs = ts;
    const dt = Math.min(0.05, (ts - lastFrameTs) / 1000);
    lastFrameTs = ts;

    const workStart = performance.now();
    if (game.running) {
      update(dt);
    }
    render();
    const workMs = performance.now() - workStart;
    updateProfiler(ts, workMs);

    requestAnimationFrame(frame);
  }

  window.addEventListener("resize", resize);
  window.addEventListener("contextmenu", (event) => event.preventDefault());
  canvas.addEventListener("pointerdown", onPointerDown, { passive: false });
  canvas.addEventListener("pointermove", onPointerMove, { passive: false });
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);
  ui.startButton.addEventListener("click", startGame);
  ui.restartButton.addEventListener("click", startGame);

  sprites = buildSprites();
  enemyTypes = buildEnemyTypes();
  resize();
  resetState();
  requestAnimationFrame(frame);
})();
