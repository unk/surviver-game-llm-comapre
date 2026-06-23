'use strict';

/* =========================================================================
 * Canvas Survivors — 퍼포먼스 테크 데모
 * 단일 rAF 루프 / 바닐라 JS / 외부 의존성 없음
 * ========================================================================= */

const TAU = Math.PI * 2;

// 브라우저 크래시 방지용 상한(이 전까지는 자유롭게 누적되어 부하 측정)
const MAX_ENEMIES = 4000;
const MAX_PARTICLES = 3000;

// ===== 캔버스 & 해상도 =====
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d', { alpha: false });

let VW = 0, VH = 0, DPR = 1;
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2); // 픽셀 채움 부하 상한
  VW = window.innerWidth;
  VH = window.innerHeight;
  canvas.width = Math.floor(VW * DPR);
  canvas.height = Math.floor(VH * DPR);
  canvas.style.width = VW + 'px';
  canvas.style.height = VH + 'px';
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0); // 이후 모든 좌표는 CSS 픽셀 기준
  ctx.imageSmoothingEnabled = false;      // 도트 확대 시 nearest-neighbor 유지
}
window.addEventListener('resize', resize);
resize();

// ===== 입력 (Pointer Events: 마우스/터치 통합) =====
const pointer = { x: VW / 2, y: VH / 2, active: false };
function setTarget(e) {
  const r = canvas.getBoundingClientRect();
  pointer.x = e.clientX - r.left;
  pointer.y = e.clientY - r.top;
}
canvas.addEventListener('pointerdown', (e) => {
  setTarget(e);
  pointer.active = true;
  if (canvas.setPointerCapture) { try { canvas.setPointerCapture(e.pointerId); } catch (_) {} }
});
canvas.addEventListener('pointermove', (e) => {
  setTarget(e);
  if (e.pointerType === 'mouse') pointer.active = true; // 마우스는 항상 추종
});
canvas.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') pointer.active = false; });
canvas.addEventListener('pointercancel', () => { pointer.active = false; });
canvas.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'mouse') pointer.active = false; });

// ===== 도트 스프라이트 (데이터 주도: 문자 그리드 + 팔레트) =====
// 문자열 한 줄 = 픽셀 한 행, 문자 = 팔레트 색 키('.'/' ' = 투명).
// 1px 스케일 오프스크린 캔버스에 1회 프리렌더 → drawImage 로 확대(nearest-neighbor).
function makeSprite(rows, pal) {
  const h = rows.length;
  let w = 0;
  for (const r of rows) if (r.length > w) w = r.length;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  for (let y = 0; y < h; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const col = pal[row[x]];
      if (!col) continue;
      g.fillStyle = col;
      g.fillRect(x, y, 1, 1);
    }
  }
  return c;
}

// --- 주인공: 뾰족 모자 마법사 (쿨톤: 시안/화이트/골드) ---
const HERO = makeSprite([
  '.....k......',
  '....kSk.....',
  '....kHk.....',
  '...kHHHk....',
  '..kHHHHHk...',
  '.kHHHHHHHk..',
  'kHHHHHHHHHk.',
  '...kFFFk....',
  '...FFFFF....',
  '..kRRRRRk...',
  '.kRRRGGRRRk.',
  '.RRRRGGRRRR.',
  '.kRRRRRRRk..',
  '...BB.BB....',
  '..kBB.BBk...',
], { k: '#0b1830', H: '#46d7ff', F: '#ffd9a8', R: '#f2f7ff', G: '#ffd24a', S: '#ffd24a', B: '#23344a' });

// --- 몬스터 (웜톤) : 티어별로 형태·색이 확연히 다름 ---
const MON = [
  // T0 슬라임 (레드)
  makeSprite([
    '............',
    '....SSSS....',
    '..SSSSSSSS..',
    '.SSSSSSSSSS.',
    'SSwwSSSSwwSS',
    'SSwkSSSSkwSS',
    'SSSSSSSSSSSS',
    'SSSSSSSSSSSS',
    '.SSSSSSSSSS.',
    '.S.SS..SS.S.',
  ], { S: '#e8413f', w: '#ffffff', k: '#3a0a0a' }),
  // T1 박쥐 (퍼플)
  makeSprite([
    'P..P....P..P',
    'PPPP....PPPP',
    'PPPPPPPPPPPP',
    'PPwkPPPPkwPP',
    '.PPPPPPPPPP.',
    '..PPPffPPP..',
    '...PP..PP...',
    '...P....P...',
    '..P......P..',
  ], { P: '#b15bff', w: '#ffffff', k: '#1c0633', f: '#ffe27a' }),
  // T2 유령 (오렌지)
  makeSprite([
    '...gggggg...',
    '..gggggggg..',
    '.gggggggggg.',
    'gggggggggggg',
    'ggwkggggwkgg',
    'gggggggggggg',
    'gggggggggggg',
    'gggggggggggg',
    'gggggggggggg',
    'g.gg.gg.gg.g',
    '..g..gg..g..',
  ], { g: '#ff9d4a', w: '#ffffff', k: '#5a2a00' }),
  // T3 데몬 (다크레드 + 뿔/송곳니)
  makeSprite([
    'y..........y',
    'yy........yy',
    '.yyDDDDDDyy.',
    '..DDDDDDDD..',
    '.DDDDDDDDDD.',
    '.DDeeDDeeID.',
    '.DDeeDDeeID.',
    '.DDDDDDDDDD.',
    '.DwDwDwDwDwD',
    '..DDDDDDDD..',
    '...D.DD.D...',
  ], { D: '#8b1a2b', e: '#ffd14a', w: '#ffffff', y: '#c8412e', I: '#8b1a2b' }),
];
const MON_HUE = [0, 275, 32, 350]; // 처치 파티클 색상(티어별)

// --- 투사체(골드 광탄) / XP 젬(그린 다이아) ---
const PROJ = makeSprite([
  '..y..',
  '.yYy.',
  'yYYYy',
  '.yYy.',
  '..y..',
], { y: '#ffd24a', Y: '#fff7c0' });
const GEM = makeSprite([
  '..g..',
  '.ghg.',
  'ghhhg',
  '.ghg.',
  '..g..',
], { g: '#2bd66f', h: '#b6ffd0' });

// 스프라이트를 엔티티 중심(x,y)에 높이 size 로 확대 출력
function blit(spr, x, y, size) {
  const scale = size / spr.height;
  const w = Math.round(spr.width * scale);
  const h = Math.round(spr.height * scale);
  ctx.drawImage(spr, Math.round(x - w / 2), Math.round(y - h / 2), w, h);
}

// 배경: 픽셀 도트 그리드 타일 패턴(프레임당 1회 채움)
function makeBgPattern() {
  const t = document.createElement('canvas');
  t.width = t.height = 16;
  const g = t.getContext('2d');
  g.fillStyle = '#0a0a14'; g.fillRect(0, 0, 16, 16);
  g.fillStyle = '#15152c'; g.fillRect(0, 0, 1, 1); // 좌상단 점 → 그리드 느낌
  return ctx.createPattern(t, 'repeat');
}
const bgPattern = makeBgPattern();

// ===== 엔티티 컨테이너 =====
let enemies = [];
let projectiles = [];
let gems = [];
let particles = [];

// 핫 루프용: splice 대신 swap-remove
function swapRemove(arr, i) { arr[i] = arr[arr.length - 1]; arr.pop(); }

// ===== 플레이어 =====
const player = {
  x: 0, y: 0, r: 14, speed: 250,
  hp: 100, maxHp: 100,
  level: 1, xp: 0, xpNext: 5,
  fireTimer: 0, fireInterval: 0.5,
  projSpeed: 460, projDamage: 10, projCount: 1, projRadius: 5,
  pickup: 95, hurtCd: 0, kills: 0,
};

// ===== 게임 상태 =====
let state = 'menu'; // 'menu' | 'playing' | 'gameover'
let elapsed = 0;
let spawnTimer = 0;

function resetGame() {
  enemies = []; projectiles = []; gems = []; particles = [];
  elapsed = 0; spawnTimer = 0;
  player.x = VW / 2; player.y = VH / 2;
  player.r = 14; player.speed = 250;
  player.hp = player.maxHp = 100;
  player.level = 1; player.xp = 0; player.xpNext = 5;
  player.fireTimer = 0; player.fireInterval = 0.5;
  player.projSpeed = 460; player.projDamage = 10; player.projCount = 1; player.projRadius = 5;
  player.pickup = 95; player.hurtCd = 0; player.kills = 0;
}

// ===== 스폰 =====
function spawnInterval() {
  // 1.0s → 0.12s 로 점진 감소
  return Math.max(0.12, 1.0 - elapsed * 0.012);
}
function spawnBatch() {
  // 12초마다 한 마리씩 더
  return 1 + Math.floor(elapsed / 12);
}
function spawnEnemy() {
  if (enemies.length >= MAX_ENEMIES) return;
  const edge = (Math.random() * 4) | 0;
  const m = 30;
  let x, y;
  if (edge === 0) { x = Math.random() * VW; y = -m; }
  else if (edge === 1) { x = VW + m; y = Math.random() * VH; }
  else if (edge === 2) { x = Math.random() * VW; y = VH + m; }
  else { x = -m; y = Math.random() * VH; }

  const tier = Math.min(3, Math.floor(elapsed / 30)); // 시간에 따라 강한 적 등장
  const r = 9 + tier * 2 + Math.random() * 3;
  enemies.push({
    x, y, r, tier,
    speed: 55 + Math.random() * 35 + tier * 8,
    hp: (8 + tier * 10) * (1 + elapsed * 0.01),
    hue: MON_HUE[tier],
  });
}

// ===== 발사 =====
function fire() {
  // 가장 가까운 적 탐색
  let best = -1, bestD = Infinity;
  for (let i = 0; i < enemies.length; i++) {
    const dx = enemies[i].x - player.x, dy = enemies[i].y - player.y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  if (best < 0) return;
  const base = Math.atan2(enemies[best].y - player.y, enemies[best].x - player.x);
  const spread = 0.18;
  const n = player.projCount;
  for (let k = 0; k < n; k++) {
    const a = base + (k - (n - 1) / 2) * spread;
    projectiles.push({
      x: player.x, y: player.y,
      vx: Math.cos(a) * player.projSpeed,
      vy: Math.sin(a) * player.projSpeed,
      r: player.projRadius, dmg: player.projDamage, life: 1.3,
    });
  }
}

// ===== 파티클 / 젬 =====
function burst(x, y, hue, count) {
  for (let i = 0; i < count; i++) {
    if (particles.length >= MAX_PARTICLES) break;
    const a = Math.random() * TAU, sp = 40 + Math.random() * 160;
    particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.4 + Math.random() * 0.4, hue });
  }
}

// ===== 레벨업 =====
function gainXp(v) {
  player.xp += v;
  while (player.xp >= player.xpNext) {
    player.xp -= player.xpNext;
    player.level++;
    player.xpNext = Math.ceil(player.xpNext * 1.4);
    // 능력 강화 (객체 수 증가에도 기여)
    player.fireInterval = Math.max(0.08, player.fireInterval * 0.92);
    player.projDamage += 2;
    player.maxHp += 8;
    player.hp = Math.min(player.maxHp, player.hp + 20);
    player.speed += 4;
    if (player.level % 3 === 0 && player.projCount < 12) player.projCount++;
    burst(player.x, player.y, 190, 24);
  }
}

// ===== 업데이트 =====
function update(dt) {
  elapsed += dt;

  // 플레이어 이동 (포인터 추종)
  if (pointer.active) {
    const dx = pointer.x - player.x, dy = pointer.y - player.y;
    const d = Math.hypot(dx, dy);
    if (d > 1.5) {
      const step = Math.min(d, player.speed * dt);
      player.x += (dx / d) * step;
      player.y += (dy / d) * step;
    }
  }
  player.x = Math.max(player.r, Math.min(VW - player.r, player.x));
  player.y = Math.max(player.r, Math.min(VH - player.r, player.y));

  // 스폰
  spawnTimer -= dt;
  if (spawnTimer <= 0) {
    spawnTimer += spawnInterval();
    const b = spawnBatch();
    for (let i = 0; i < b; i++) spawnEnemy();
  }

  // 자동 발사
  player.fireTimer -= dt;
  if (player.fireTimer <= 0) { player.fireTimer += player.fireInterval; fire(); }

  // 적 이동 + 플레이어 접촉
  if (player.hurtCd > 0) player.hurtCd -= dt;
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    const dx = player.x - e.x, dy = player.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    e.x += (dx / d) * e.speed * dt;
    e.y += (dy / d) * e.speed * dt;
    if (d < e.r + player.r) {
      if (player.hurtCd <= 0) {
        player.hp -= 6;
        player.hurtCd = 0.5;
        if (player.hp <= 0) { gameOver(); return; }
      }
    }
  }

  // 투사체 이동 + 수명
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
    if (p.life <= 0 || p.x < -20 || p.x > VW + 20 || p.y < -20 || p.y > VH + 20) {
      swapRemove(projectiles, i);
    }
  }

  // 충돌: 투사체 × 적 (브루트포스 — 객체 수가 늘수록 부하 증가)
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    for (let j = enemies.length - 1; j >= 0; j--) {
      const e = enemies[j];
      const rr = p.r + e.r;
      const dx = p.x - e.x, dy = p.y - e.y;
      if (dx * dx + dy * dy <= rr * rr) {
        e.hp -= p.dmg;
        swapRemove(projectiles, i);
        if (e.hp <= 0) {
          burst(e.x, e.y, e.hue, 6 + ((e.r / 3) | 0));
          gems.push({ x: e.x, y: e.y, v: 1 });
          player.kills++;
          swapRemove(enemies, j);
        }
        break;
      }
    }
  }

  // 젬: 자석 흡입 + 수집
  for (let i = gems.length - 1; i >= 0; i--) {
    const g = gems[i];
    const dx = player.x - g.x, dy = player.y - g.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d < player.pickup) {
      const pull = Math.min(d, (520 - d) * dt * 4 + 60 * dt);
      g.x += (dx / d) * pull; g.y += (dy / d) * pull;
    }
    if (d < player.r + 6) { gainXp(g.v); swapRemove(gems, i); }
  }

  // 파티클
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) { swapRemove(particles, i); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vx *= 0.92; p.vy *= 0.92;
  }
}

// ===== 렌더 (도트 스프라이트) =====
function render() {
  // 배경: 픽셀 도트 그리드
  ctx.fillStyle = bgPattern;
  ctx.fillRect(0, 0, VW, VH);

  // 파티클 (블록 도트)
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    ctx.globalAlpha = Math.max(0, p.life * 1.6);
    ctx.fillStyle = `hsl(${p.hue},90%,65%)`;
    ctx.fillRect(Math.round(p.x) - 1, Math.round(p.y) - 1, 3, 3);
  }
  ctx.globalAlpha = 1;

  // 젬
  for (let i = 0; i < gems.length; i++) blit(GEM, gems[i].x, gems[i].y, 11);

  // 적 (티어별 몬스터 스프라이트 — 웜톤)
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    blit(MON[e.tier], e.x, e.y, e.r * 2.6);
  }

  // 투사체 (골드 광탄)
  for (let i = 0; i < projectiles.length; i++) {
    const p = projectiles[i];
    blit(PROJ, p.x, p.y, p.r * 3.2);
  }

  // 주인공 (쿨톤 마법사 — 몬스터와 색·실루엣으로 대비)
  blit(HERO, player.x, player.y, player.r * 2.8);

  // HUD: 주인공 머리 위 HP 바 (플레이어 전용 피드백)
  const hpRatio = Math.max(0, player.hp / player.maxHp);
  const bw = 26, bh = 4;
  const bx = Math.round(player.x - bw / 2);
  const by = Math.round(player.y - player.r - 16);
  ctx.fillStyle = '#000a'; ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
  ctx.fillStyle = '#33324a'; ctx.fillRect(bx, by, bw, bh);
  ctx.fillStyle = hpRatio > 0.3 ? '#5dff9b' : '#ff5d6c';
  ctx.fillRect(bx, by, Math.round(bw * hpRatio), bh);

  // HUD: 상단 XP 바
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(0, 0, VW, 4);
  ctx.fillStyle = '#46d7ff';
  ctx.fillRect(0, 0, Math.round(VW * (player.xp / player.xpNext)), 4);
}

// ===== 프로파일러 =====
const profEl = document.getElementById('profiler');
let statStart = performance.now();
let statFrames = 0, statWork = 0, statMin = Infinity, statMax = 0;

function updateProfiler(now, workMs) {
  statFrames++;
  statWork += workMs;
  if (workMs < statMin) statMin = workMs;
  if (workMs > statMax) statMax = workMs;

  const span = now - statStart;
  if (span < 250) return;

  const fps = (statFrames * 1000) / span;
  const avg = statWork / statFrames;
  const ent = enemies.length + projectiles.length + gems.length + particles.length;
  const tSec = Math.floor(elapsed);
  const mm = String(Math.floor(tSec / 60)).padStart(2, '0');
  const ss = String(tSec % 60).padStart(2, '0');

  profEl.textContent =
    `FPS  ${fps.toFixed(0).padStart(3)}\n` +
    `ms   ${avg.toFixed(1)}  (${statMin.toFixed(1)}~${statMax.toFixed(1)})\n` +
    `ENT  ${ent}\n` +
    ` e:${enemies.length}  p:${projectiles.length}  g:${gems.length}  fx:${particles.length}\n` +
    `TIME ${mm}:${ss}\n` +
    `LV ${player.level}  KILL ${player.kills}\n` +
    `RES  ${VW}x${VH} @${DPR}x`;

  profEl.className = 'profiler' + (fps >= 50 ? '' : fps >= 30 ? ' warn' : ' bad');

  statStart = now; statFrames = 0; statWork = 0; statMin = Infinity; statMax = 0;
}

// ===== 메인 루프 =====
let last = performance.now();
function frame(now) {
  const t0 = now;
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.05) dt = 0.05; // 비활성 탭 등 대비 클램프

  if (state === 'playing') update(dt);
  render();

  const work = performance.now() - t0;
  updateProfiler(now, work);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ===== 오버레이 / 상태 전환 =====
const overlay = document.getElementById('overlay');
const titleEl = document.getElementById('title');
const subtitleEl = document.getElementById('subtitle');
const statsEl = document.getElementById('stats');
const actionBtn = document.getElementById('actionBtn');
const hintEl = document.getElementById('hint');

function showMenu() {
  state = 'menu';
  titleEl.innerHTML = 'CANVAS<span>·</span>SURVIVORS';
  subtitleEl.textContent = '퍼포먼스 테크 데모';
  statsEl.hidden = true;
  actionBtn.textContent = '시작';
  hintEl.hidden = false;
  overlay.classList.remove('hidden');
}

function startGame() {
  resetGame();
  state = 'playing';
  overlay.classList.add('hidden');
}

function gameOver() {
  state = 'gameover';
  const tSec = Math.floor(elapsed);
  const mm = String(Math.floor(tSec / 60)).padStart(2, '0');
  const ss = String(tSec % 60).padStart(2, '0');
  titleEl.innerHTML = 'GAME<span>·</span>OVER';
  subtitleEl.textContent = '결과';
  statsEl.hidden = false;
  statsEl.innerHTML =
    `생존 시간 &nbsp;<b>${mm}:${ss}</b><br>` +
    `처치 &nbsp;<b>${player.kills}</b><br>` +
    `레벨 &nbsp;<b>${player.level}</b>`;
  actionBtn.textContent = '다시하기';
  hintEl.hidden = true;
  overlay.classList.remove('hidden');
}

actionBtn.addEventListener('click', startGame);
showMenu();
