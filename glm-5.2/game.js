/* =========================================================
   Canvas Perf Demo — Vampire Survivors style
   순수 정적 파일 / Canvas 2D / 단일 rAF 루프
   ========================================================= */
'use strict';
(() => {

/* ---------- Config ---------- */
const TAU = Math.PI * 2;

// 브라우저 크래시 방지 상한 — 그 전까지는 자유롭게 누적(부하원)
const MAX_ENEMIES     = 1400;
const MAX_PROJECTILES = 900;
const MAX_GEMS        = 1600;
const MAX_PARTICLES   = 3500;

const PROJ_SPEED = 560;
const PROJ_LIFE  = 1.15;
const PROJ_DMG   = 2;

const PLAYER_SPEED = 230;
const PLAYER_MAX_HP = 100;

const SPAWN_MAX = 1.0;   // 시작 스폰 간격
const SPAWN_MIN = 0.12;  // 도달 하한 스폰 간격

/* ---------- Palettes (6.3 컬러 팔레트) ---------- */
const P = {
  player:{ '.':null, 'g':'#ffd24a','c':'#46d7ff','C':'#1b6f93','w':'#f2f7ff','d':'#16263a' },
  slime :{ '.':null, 'e':'#e8413f','h':'#ff9d9b','o':'#3a0d0d' },
  bat   :{ '.':null, 'p':'#b15bff','o':'#3a0d5b','h':'#d49aff' },
  ghost :{ '.':null, 'o':'#ff9d4a','h':'#ffce9b','e':'#3a1a00' },
  demon :{ '.':null, 'd':'#8b1a2b','r':'#e8413f','k':'#1a0205','w':'#f2f7ff','h':'#5a0f1a' },
  proj  :{ '.':null, 'g':'#ffd24a','y':'#fff3c4' },
  gem   :{ '.':null, 'm':'#3aff7a','l':'#9affb8' },
};

/* ---------- Data-driven dot sprite grids (6.6) ---------- */
// 각 행 = 1px 픽셀 행, 각 문자 = 팔레트 색 키. 그리드만 고치면 도트가 바뀜.
const G_PLAYER = [
  ".....g......",
  "....ggg.....",
  "...gggcc....",
  "..gcccccg...",
  "..gcccccc...",
  ".gcccccccc..",
  ".gcccccccc..",
  "gcccccccccc.",
  "...wwwwww...",
  "...wd..dw...",
  "...wwwwww...",
  "..cCCCCCCc..",
  "..cccccccc..",
  "..cc.cg.cc..",
  "...cc..cc...",
];
const G_SLIME = [
  "...eeeee....",
  "..ehhehee...",
  ".eeeeeeeee..",
  ".eeeoeoeeee.",
  "eeeeeeeeeee.",
  "eeeeeeeeeee.",
  "eeeeeeeeeee.",
  ".eeeeeeeee..",
  "..eee.eee...",
  "...e...e....",
];
const G_BAT = [
  "p..........p",
  "pp........pp",
  "ppp......ppp",
  ".ppp....ppp.",
  "..ppppppp...",
  "...ppppp....",
  "...popop....",
  "..p.ppp.p...",
  "...p...p....",
];
const G_GHOST = [
  "....ooo.....",
  "...ohhho....",
  "..ooooooo...",
  ".ooooooooo..",
  ".ooeooeooo..",
  ".ooooooooo..",
  "ooooooooooo.",
  "ooooooooooo.",
  ".ooooooooo..",
  "ooo.ooo.ooo.",
  ".o.o.o.o.o..",
];
const G_DEMON = [
  "..h.....h...",
  ".hh.....hh..",
  ".hhdddddhh..",
  ".ddddddddd..",
  "..dkddkdd...",
  "..ddddddd...",
  "..drrrrrd...",
  "..drwrwrd...",
  ".ddddddddd..",
  "..dd.d.dd...",
  "...d...d....",
];
const G_PROJ = [
  "..g..",
  ".gyg.",
  "gygyg",
  ".gyg.",
  "..g..",
];
const G_GEM = [
  "..m..",
  ".mlm.",
  "mlmlm",
  ".mlm.",
  "..m..",
];

/* ---------- Sprite pre-render (6.2) ----------
   1px 스케일 오프스크린 캔버스에 1회 프리렌더 → 매 프레임 drawImage 확대 */
function makeSprite(rows, pal){
  const w = rows[0].length, h = rows.length;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  for (let y = 0; y < h; y++){
    const row = rows[y];
    for (let x = 0; x < w; x++){
      const col = pal[row[x]];
      if (col){ g.fillStyle = col; g.fillRect(x, y, 1, 1); }
    }
  }
  return c;
}
const SP = {
  player: makeSprite(G_PLAYER, P.player),
  slime : makeSprite(G_SLIME , P.slime ),
  bat   : makeSprite(G_BAT   , P.bat   ),
  ghost : makeSprite(G_GHOST , P.ghost ),
  demon : makeSprite(G_DEMON , P.demon ),
  proj  : makeSprite(G_PROJ  , P.proj  ),
  gem   : makeSprite(G_GEM   , P.gem   ),
};

/* ---------- Enemy archetypes (6.4) ---------- */
const ENEMY_TYPES = [
  { sprite:'slime', hp:3 , speed:42 , dmg:6 , r:9 , xp:1, color:'#e8413f' }, // T0
  { sprite:'bat'  , hp:4 , speed:100, dmg:5 , r:8 , xp:1, color:'#b15bff' }, // T1 30s~
  { sprite:'ghost', hp:8 , speed:74 , dmg:9 , r:9 , xp:2, color:'#ff9d4a' }, // T2 60s~
  { sprite:'demon', hp:18, speed:54 , dmg:15, r:10, xp:3, color:'#e8413f' }, // T3 90s~
];

/* ---------- Canvas setup ---------- */
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d', { alpha:false });
let W = 0, H = 0, dpr = 1, PIXEL = 2.5;
let gridPattern = null;

function buildGrid(){
  const tile = 22;
  const c = document.createElement('canvas');
  c.width = tile; c.height = tile;
  const g = c.getContext('2d');
  g.fillStyle = '#070912'; g.fillRect(0, 0, tile, tile);
  g.fillStyle = '#0d1226';            // 미세 그리드 라인
  g.fillRect(0, 0, tile, 1);
  g.fillRect(0, 0, 1, tile);
  g.fillStyle = '#16264a';            // 중앙 도트
  g.fillRect(tile >> 1, tile >> 1, 1, 1);
  gridPattern = ctx.createPattern(c, 'repeat');
}

function resize(){
  dpr = Math.min(2, window.devicePixelRatio || 1);   // DPR 상한 2
  W = window.innerWidth;  H = window.innerHeight;
  canvas.style.width  = W + 'px';
  canvas.style.height = H + 'px';
  canvas.width  = Math.max(1, Math.floor(W * dpr));
  canvas.height = Math.max(1, Math.floor(H * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingEnabled = false;                 // nearest-neighbor 확대
  PIXEL = Math.max(2, Math.min(3.4, Math.min(W, H) / 230));
  buildGrid();
  if (player){
    player.x = Math.min(Math.max(player.x, 12), W - 12);
    player.y = Math.min(Math.max(player.y, 12), H - 12);
  }
}
window.addEventListener('resize', resize);

/* ---------- Game state ---------- */
let state = 'start';                       // 'start' | 'playing' | 'over'
let player = null;
let enemies = [], projectiles = [], gems = [], particles = [];
let time = 0, kills = 0, level = 1, xp = 0, xpNext = 8;
let peakEnt = 0;
let spawnTimer = 0, fireCd = 0;
let fireInterval = 0.55, projCount = 1;

function reset(){
  enemies.length = 0; projectiles.length = 0;
  gems.length = 0; particles.length = 0;
  time = 0; kills = 0; level = 1; xp = 0; xpNext = 8; peakEnt = 0;
  spawnTimer = 0; fireCd = 0;
  fireInterval = 0.55; projCount = 1;
  player = {
    x: W / 2, y: H / 2,
    hp: PLAYER_MAX_HP, maxHp: PLAYER_MAX_HP,
    speed: PLAYER_SPEED, r: 11, invuln: 0,
  };
}

/* ---------- Input (Pointer Events: 마우스·터치·펜 통합) ---------- */
const input = { x: 0, y: 0, follow: false };

function setPtr(e){
  const r = canvas.getBoundingClientRect();
  input.x = e.clientX - r.left;
  input.y = e.clientY - r.top;
}
canvas.addEventListener('pointermove' , e => { setPtr(e); input.follow = true; });
canvas.addEventListener('pointerdown' , e => { setPtr(e); input.follow = true; });
canvas.addEventListener('pointerup'   , e => { if (e.pointerType !== 'mouse') input.follow = false; });
canvas.addEventListener('pointercancel', e => { if (e.pointerType !== 'mouse') input.follow = false; });

/* ---------- Spawn (부하 증가 곡선) ---------- */
function spawnEnemy(){
  if (enemies.length >= MAX_ENEMIES) return;
  const maxTier = Math.min(3, Math.floor(time / 30));   // 30s 단위 티어 해금
  let tier = Math.floor(Math.random() * (maxTier + 1));
  if (Math.random() < 0.35) tier = maxTier;             // 가끔 최상위 티어
  const t = ENEMY_TYPES[tier];

  // 화면 바깥 원형 스폰(중앙 기준 대각선+마진 → 항상 화면 밋)
  const ang = Math.random() * TAU;
  const dist = Math.hypot(W, H) / 2 + 70;
  const hpScale = 1 + time / 80;

  enemies.push({
    x: W / 2 + Math.cos(ang) * dist,
    y: H / 2 + Math.sin(ang) * dist,
    type: t, tier, r: t.r,
    hp: t.hp * hpScale, maxHp: t.hp * hpScale,
    speed: t.speed * (0.9 + Math.random() * 0.2),
  });
}

function spawnTick(dt){
  const interval = Math.max(SPAWN_MIN, SPAWN_MAX - time * 0.0076);
  spawnTimer += dt;
  while (spawnTimer >= interval){
    spawnTimer -= interval;
    const batch = 1 + Math.floor(time / 12);            // 12s마다 배치 +1
    for (let i = 0; i < batch; i++) spawnEnemy();
  }
}

/* ---------- Update ---------- */
function update(dt){
  time += dt;
  spawnTick(dt);

  /* player move toward pointer */
  if (input.follow){
    const dx = input.x - player.x, dy = input.y - player.y;
    const d = Math.hypot(dx, dy);
    if (d > 2){
      const s = Math.min(1, d / 40);                    // 목표 근처 감속
      player.x += dx / d * player.speed * dt * s;
      player.y += dy / d * player.speed * dt * s;
    }
  }
  const m = player.r;
  if (player.x < m) player.x = m; else if (player.x > W - m) player.x = W - m;
  if (player.y < m) player.y = m; else if (player.y > H - m) player.y = H - m;
  if (player.invuln > 0) player.invuln -= dt;

  /* auto-fire at nearest enemy (multishot = fan) */
  fireCd -= dt;
  if (fireCd <= 0){
    let best = -1, bd = Infinity;
    for (let i = 0; i < enemies.length; i++){
      const e = enemies[i];
      const dx = e.x - player.x, dy = e.y - player.y;
      const d = dx * dx + dy * dy;
      if (d < bd){ bd = d; best = i; }
    }
    if (best >= 0){
      const e = enemies[best];
      const base = Math.atan2(e.y - player.y, e.x - player.x);
      const n = projCount;
      if (projectiles.length + n <= MAX_PROJECTILES){
        const dmg = PROJ_DMG + Math.floor(level / 3);
        for (let k = 0; k < n; k++){
          const a = base + (k - (n - 1) / 2) * 0.16;
          projectiles.push({
            x: player.x, y: player.y,
            vx: Math.cos(a) * PROJ_SPEED, vy: Math.sin(a) * PROJ_SPEED,
            life: PROJ_LIFE, r: 5, dmg,
          });
        }
      }
      fireCd = fireInterval;
    }
  }

  /* enemies approach + contact damage */
  for (let i = 0; i < enemies.length; i++){
    const e = enemies[i];
    const dx = player.x - e.x, dy = player.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    e.x += dx / d * e.speed * dt;
    e.y += dy / d * e.speed * dt;
    const rr = e.r + player.r;
    if (player.invuln <= 0 && dx * dx + dy * dy <= rr * rr){
      player.hp -= e.type.dmg * (0.4 + time / 200) * dt;
      player.invuln = 0.15;
    }
  }

  /* projectiles move + expire (swap-remove, splice 미사용) */
  for (let i = projectiles.length - 1; i >= 0; i--){
    const p = projectiles[i];
    p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
    if (p.life <= 0 || p.x < -40 || p.x > W + 40 || p.y < -40 || p.y > H + 40){
      projectiles[i] = projectiles[projectiles.length - 1]; projectiles.pop();
    }
  }

  /* collisions: projectile × enemy (의도적 브루트포스 → 부하원) */
  for (let i = projectiles.length - 1; i >= 0; i--){
    const p = projectiles[i];
    for (let j = 0; j < enemies.length; j++){
      const e = enemies[j];
      const rr = p.r + e.r;
      const dx = p.x - e.x, dy = p.y - e.y;
      if (dx * dx + dy * dy <= rr * rr){
        e.hp -= p.dmg;
        projectiles[i] = projectiles[projectiles.length - 1]; projectiles.pop();
        break;                                          // 투사체 1회 타격 후 소멸
      }
    }
  }

  /* remove dead enemies → drop gem + burst particles */
  for (let i = enemies.length - 1; i >= 0; i--){
    if (enemies[i].hp <= 0){
      killEnemy(enemies[i]);
      enemies[i] = enemies[enemies.length - 1]; enemies.pop();
    }
  }

  /* gems: magnet + pickup */
  const mag = 120;
  for (let i = gems.length - 1; i >= 0; i--){
    const g = gems[i];
    const dx = player.x - g.x, dy = player.y - g.y;
    const d2 = dx * dx + dy * dy;
    const rr = player.r + 5;
    if (d2 <= rr * rr){
      gainXp(g.value);
      gems[i] = gems[gems.length - 1]; gems.pop();
      continue;
    }
    if (d2 <= mag * mag){
      const d = Math.sqrt(d2) || 1;
      const pull = 420 * (1 - d / mag) + 130;
      g.x += dx / d * pull * dt; g.y += dy / d * pull * dt;
    }
  }

  /* particles */
  for (let i = particles.length - 1; i >= 0; i--){
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0){ particles[i] = particles[particles.length - 1]; particles.pop(); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vx *= 0.92; p.vy *= 0.92;
  }

  peakEnt = Math.max(peakEnt,
    enemies.length + projectiles.length + gems.length + particles.length);

  if (player.hp <= 0){ player.hp = 0; gameOver(); }
}

function killEnemy(e){
  kills++;
  if (gems.length < MAX_GEMS){
    gems.push({ x: e.x, y: e.y, value: e.type.xp });
  }
  const n = 5;
  for (let i = 0; i < n; i++){
    if (particles.length >= MAX_PARTICLES) break;
    const a = Math.random() * TAU, s = 40 + Math.random() * 130;
    particles.push({
      x: e.x, y: e.y,
      vx: Math.cos(a) * s, vy: Math.sin(a) * s,
      life: 0.35 + Math.random() * 0.25, max: 0.6, color: e.type.color,
    });
  }
}

function gainXp(v){
  xp += v;
  while (xp >= xpNext){
    xp -= xpNext; level++;
    xpNext = 6 + level * 5;
    fireInterval = Math.max(0.10, fireInterval * 0.94);
    projCount = Math.min(9, 1 + Math.floor(level / 2));
    player.maxHp += 4;
    player.hp = Math.min(player.maxHp, player.hp + 12);
    player.speed += 2;
  }
}

/* ---------- Render ---------- */
function drawSprite(img, x, y, scale){
  const w = img.width * scale, h = img.height * scale;
  ctx.drawImage(img, x - w / 2, y - h / 2, w, h);
}

function drawHpBar(x, y, frac, col){
  const w = 26, h = 3;
  ctx.fillStyle = 'rgba(0,0,0,.6)';   ctx.fillRect(x - w / 2 - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = 'rgba(255,255,255,.15)'; ctx.fillRect(x - w / 2, y, w, h);
  ctx.fillStyle = col;                ctx.fillRect(x - w / 2, y, w * Math.max(0, frac), h);
}

function render(){
  /* 배경: 작은 타일 패턴을 매 프레임 1회 fill */
  ctx.fillStyle = gridPattern || '#070912';
  ctx.fillRect(0, 0, W, H);

  if (state === 'start') return;     // 시작 화면은 그리드만

  const sc = PIXEL;

  /* XP gems */
  for (let i = 0; i < gems.length; i++) drawSprite(SP.gem, gems[i].x, gems[i].y, sc);

  /* particles (사각 점, 알파 페이드) */
  for (let i = 0; i < particles.length; i++){
    const p = particles[i];
    const a = p.life / p.max;
    ctx.globalAlpha = a < 0 ? 0 : a;
    ctx.fillStyle = p.color;
    const s = 1.5 * sc * a + 1;
    ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
  }
  ctx.globalAlpha = 1;

  /* enemies (HP 바 미출력 — 플레이어 전용 피드백 규칙) */
  for (let i = 0; i < enemies.length; i++){
    const e = enemies[i];
    drawSprite(SP[e.type.sprite], e.x, e.y, sc);
  }

  /* projectiles */
  for (let i = 0; i < projectiles.length; i++)
    drawSprite(SP.proj, projectiles[i].x, projectiles[i].y, sc);

  /* player + HP bar (주인공 전용) */
  drawSprite(SP.player, player.x, player.y, sc);
  drawHpBar(player.x, player.y - SP.player.height * sc * 0.5 - 7,
            player.hp / player.maxHp, '#46d7ff');

  /* XP progress bar (하단) */
  ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.fillRect(0, H - 5, W, 5);
  ctx.fillStyle = '#3aff7a';             ctx.fillRect(0, H - 5, W * Math.min(1, xp / xpNext), 5);
}

/* ---------- Profiler ---------- */
const $ = id => document.getElementById(id);
const pfEl = {
  fps:$('pf-fps'), ms:$('pf-ms'), ent:$('pf-ent'), brk:$('pf-brk'),
  time:$('pf-time'), lvkill:$('pf-lvkill'), res:$('pf-res'),
};
const pf = {
  frames:0, acc:0, workSum:0, workMin:Infinity, workMax:0,
  fps:0, msAvg:0, msMin:0, msMax:0,
};

function fmtTime(t){
  const m = Math.floor(t / 60), s = Math.floor(t % 60);
  return m + ':' + String(s).padStart(2, '0');
}

function profilerFrame(workMs, realDt){
  pf.frames++; pf.acc += realDt; pf.workSum += workMs;
  if (workMs < pf.workMin) pf.workMin = workMs;
  if (workMs > pf.workMax) pf.workMax = workMs;
  if (pf.acc >= 0.25){                               // 250ms 마다 DOM 갱신(리플로우 최소화)
    pf.fps = pf.frames / pf.acc;
    const c = pf.frames || 1;
    pf.msAvg = pf.workSum / c; pf.msMin = pf.workMin; pf.msMax = pf.workMax;
    pf.frames = 0; pf.acc = 0; pf.workSum = 0; pf.workMin = Infinity; pf.workMax = 0;
    paintProfiler();
  }
}

function paintProfiler(){
  pfEl.fps.textContent = Math.round(pf.fps);
  pfEl.fps.style.color = pf.fps >= 50 ? '#46d7ff' : pf.fps >= 30 ? '#ffd24a' : '#e8413f';
  pfEl.ms.textContent  = pf.msAvg.toFixed(1) + ' (' + pf.msMin.toFixed(1) + '-' + pf.msMax.toFixed(1) + ')';
  const tot = enemies.length + projectiles.length + gems.length + particles.length;
  pfEl.ent.textContent = String(tot);
  pfEl.brk.textContent = '적 ' + enemies.length + ' · 탄 ' + projectiles.length +
                         ' · 젬 ' + gems.length + ' · 파티클 ' + particles.length;
  pfEl.time.textContent = fmtTime(time);
  pfEl.lvkill.textContent = level + ' / ' + kills;
  pfEl.res.textContent = Math.round(W) + '×' + Math.round(H) + ' @' + dpr.toFixed(1);
}

/* ---------- Loop ---------- */
let last = 0;
function loop(t){
  const now = t / 1000;
  let dt = last ? now - last : 0; last = now;
  if (dt > 0.05) dt = 0.05;                          // 비활성 탭 대비 dt 클램프

  const w0 = performance.now();
  if (state === 'playing') update(dt);
  render();
  const work = performance.now() - w0;

  profilerFrame(work, dt || 0);
  requestAnimationFrame(loop);
}

/* ---------- Flow ---------- */
function hide(id){ $(id).classList.add('hidden'); }
function show(id){ $(id).classList.remove('hidden'); }

function startGame(){
  reset();
  state = 'playing';
  input.x = W / 2; input.y = H / 2; input.follow = true;
  hide('overlay-start'); hide('overlay-over');
}

function gameOver(){
  state = 'over';
  $('ov-time').textContent = fmtTime(time);
  $('ov-kill').textContent = kills;
  $('ov-lv').textContent   = level;
  $('ov-peak').textContent = peakEnt;
  show('overlay-over');
}

$('btn-start').addEventListener('click', startGame);
$('btn-restart').addEventListener('click', startGame);

window.addEventListener('keydown', e => {
  if ((e.code === 'Enter' || e.code === 'Space') && state !== 'playing'){
    e.preventDefault(); startGame();
  }
});

/* ---------- Boot ---------- */
resize();
player = {
  x: W / 2, y: H / 2,
  hp: PLAYER_MAX_HP, maxHp: PLAYER_MAX_HP,
  speed: PLAYER_SPEED, r: 11, invuln: 0,
};
requestAnimationFrame(loop);

})();
