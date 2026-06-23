/* ══════════════════════════════════════════════════════════════
   Canvas Survivor · game.js
   단일 캔버스 / requestAnimationFrame / 순수 바닐라 ES2020.
   의도적으로 O(n²) 브루트포스 충돌을 사용해 객체 수 증가에 따른
   FPS 하락을 관찰하도록 설계된 테크 데모.
   ══════════════════════════════════════════════════════════════ */
(() => {
'use strict';

// ─────────────────────────────────────────────────────────────
// 1) 캔버스 / DPR / 리사이즈
// ─────────────────────────────────────────────────────────────
const canvas = document.getElementById('game');
const ctx    = canvas.getContext('2d', { alpha: false });

let DPR = 1;        // devicePixelRatio (≤2 클램프)
let W   = 0;        // 캔버스 backing width (CSS × DPR)
let H   = 0;

function resize() {
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = Math.floor(window.innerWidth  * DPR);
  H = Math.floor(window.innerHeight * DPR);
  canvas.width  = W;
  canvas.height = H;
  canvas.style.width  = window.innerWidth  + 'px';
  canvas.style.height = window.innerHeight + 'px';
  ctx.imageSmoothingEnabled = false;
  buildBackground();   // 배경 패턴 재생성
}
window.addEventListener('resize', resize);

// ─────────────────────────────────────────────────────────────
// 2) 팔레트 & 스프라이트 팩토리
//    문자 그리드 + 색상 맵 → 오프스크린 캔버스(1px 스케일)
// ─────────────────────────────────────────────────────────────
const PAL = {
  '.': null,
  'k': '#0b0b14',  // 거의 검정
  'K': '#1a1a2e',  // 짙은 남색
  'w': '#f2f7ff',  // 화이트
  'W': '#c7cde0',  // 어두운 흰색(음영)
  'c': '#46d7ff',  // 주인공 시안
  'C': '#2a9fc9',  // 시안 음영
  'g': '#ffd24a',  // 골드
  'G': '#c79a1f',  // 골드 음영
  'r': '#e8413f',  // 슬라임 레드
  'R': '#a02a2a',  // 레드 음영
  'p': '#b15bff',  // 박쥐 퍼플
  'P': '#7a3bbd',  // 퍼플 음영
  'o': '#ff9d4a',  // 유령 오렌지
  'O': '#c06a22',  // 오렌지 음영
  'd': '#8b1a2b',  // 데몬 다크레드
  'D': '#4e0d18',  // 데몬 음영
  'e': '#15151f',  // 눈동자
  'n': '#3ad17a',  // XP 젬 그린
  'N': '#229c58',  // 젬 음영
};

function makeSprite(grid) {
  const h = grid.length;
  const w = grid[0].length;
  const off = document.createElement('canvas');
  off.width = w; off.height = h;
  const c = off.getContext('2d');
  const img = c.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    const row = grid[y];
    for (let x = 0; x < w; x++) {
      const col = PAL[row[x]];
      const idx = (y * w + x) * 4;
      if (!col) { img.data[idx + 3] = 0; continue; }
      img.data[idx    ] = parseInt(col.slice(1, 3), 16);
      img.data[idx + 1] = parseInt(col.slice(3, 5), 16);
      img.data[idx + 2] = parseInt(col.slice(5, 7), 16);
      img.data[idx + 3] = 255;
    }
  }
  c.putImageData(img, 0, 0);
  return { canvas: off, w, h };
}

// ── 스프라이트 정의 ───────────────────────────────────────────
// 주인공: 뾰족 모자 마법사 (12 × 15)
const SPR_PLAYER = makeSprite([
  '.....g......',
  '....ggg.....',
  '...gwwwg....',
  '..gwwwwwg...',
  '.gwwwwwwwg..',
  '...wwww.....',
  '..wekwek....',
  '...wwww.....',
  '..cccccc....',
  '.ccgccgcc...',
  '.cccccccc...',
  '..cccccc....',
  '...cc.cc....',
  '...kk.kk....',
  '..kkk.kkk...',
]);

// T0 슬라임 (12 × 10)
const SPR_SLIME = makeSprite([
  '............',
  '....rrrr....',
  '...rrrrrr...',
  '..rrrrrrrr..',
  '.rrwekkewrr.',
  '.rrrrrrrrrr.',
  'rrrrrrrrrrrr',
  'rrRrrRRrrRrr',
  '.RRR..RR.RR.',
  '............',
]);

// T1 박쥐 (12 × 9)
const SPR_BAT = makeSprite([
  'p..........p',
  'pp........pp',
  'p.p..pp..p.p',
  'p.pppppppp.p',
  'pppweppweppp',
  '.pppppppppp.',
  '..pppppppp..',
  '...pp..pp...',
  '....p..p....',
]);

// T2 유령 (12 × 11)
const SPR_GHOST = makeSprite([
  '...ooooo....',
  '..ooooooo...',
  '.ooooooooo..',
  '.owekkoweko.',
  '.oooooooooo.',
  '.oooooooooo.',
  '.oooooooooo.',
  '.oooooooooo.',
  'oooooooooooo',
  'o.o.oo.oo.o.',
  '..o....o....',
]);

// T3 데몬 (12 × 11)
const SPR_DEMON = makeSprite([
  'd..........d',
  'dd........dd',
  'd.ddd..ddd.d',
  '..dddddddd..',
  '.ddekddekkd.',
  '.dddddddddd.',
  '..dddwdddd..',
  '..dddddddd..',
  '...dd..dd...',
  '..dDd..dDd..',
  '...D....D...',
]);

// 투사체: 골드 광탄 (5 × 5)
const SPR_SHOT = makeSprite([
  '..g..',
  '.ggg.',
  'ggggg',
  '.ggg.',
  '..g..',
]);

// XP 젬 (5 × 5)
const SPR_GEM = makeSprite([
  '..n..',
  '.nNn.',
  'nNnNn',
  '.NnN.',
  '..N..',
]);

// 파티클 공용 (3 × 3 밝은 점)
const SPR_DOT = makeSprite([
  '.w.',
  'www',
  '.w.',
]);
// 색상별 파티클 캔버스는 draw 시 globalAlpha + fillRect 로 대체하지 않고
// tint 용 오프스크린 캔버스를 만든다.
function makeColorDot(hex) {
  const off = document.createElement('canvas');
  off.width = 3; off.height = 3;
  const c = off.getContext('2d');
  c.fillStyle = hex;
  c.fillRect(0, 0, 3, 3);
  c.globalCompositeOperation = 'destination-in';
  c.fillRect(1, 0, 1, 1);
  c.fillRect(0, 1, 1, 1);
  c.fillRect(2, 1, 1, 1);
  c.fillRect(1, 2, 1, 1);
  return off;
}
const DOT_C = makeColorDot('#46d7ff');
const DOT_G = makeColorDot('#ffd24a');
const DOT_R = makeColorDot('#e8413f');
const DOT_P = makeColorDot('#b15bff');
const DOT_O = makeColorDot('#ff9d4a');
const DOT_D = makeColorDot('#8b1a2b');
const DOT_N = makeColorDot('#3ad17a');

// 적 타입 테이블
const ENEMY_TYPES = [
  { id: 0, spr: SPR_SLIME, hp:  3, spd: 58,  r: 13, dmg:  8, dot: DOT_R, xp: 1, firstAt: 0  },
  { id: 1, spr: SPR_BAT,   hp:  5, spd: 92,  r: 12, dmg: 10, dot: DOT_P, xp: 2, firstAt: 30 },
  { id: 2, spr: SPR_GHOST, hp: 10, spd: 66,  r: 14, dmg: 14, dot: DOT_O, xp: 3, firstAt: 60 },
  { id: 3, spr: SPR_DEMON, hp: 18, spd: 50,  r: 16, dmg: 22, dot: DOT_D, xp: 5, firstAt: 90 },
];

// ─────────────────────────────────────────────────────────────
// 3) 배경 타일(캔버스 패턴)
// ─────────────────────────────────────────────────────────────
let bgPattern = null;
function buildBackground() {
  const t = 8;
  const off = document.createElement('canvas');
  off.width = t; off.height = t;
  const c = off.getContext('2d');
  c.fillStyle = '#0a0a14';
  c.fillRect(0, 0, t, t);
  c.fillStyle = '#131326';
  c.fillRect(0, 0, 1, 1);       // 모서리 도트
  c.fillStyle = '#0f0f1c';
  c.fillRect(t / 2, t / 2, 1, 1);
  bgPattern = ctx.createPattern(off, 'repeat');
}

// ─────────────────────────────────────────────────────────────
// 4) 게임 상태
// ─────────────────────────────────────────────────────────────
const STATE = { IDLE: 0, PLAY: 1, OVER: 2 };
let state = STATE.IDLE;

const player = {
  x: 0, y: 0, r: 14,
  vx: 0, vy: 0,
  hp: 100, hpMax: 100,
  speed: 230,
  fireInterval: 0.55,
  fireCd: 0,
  shotCount: 1,
  shotSpeed: 640,
  shotDmg: 3,
  invuln: 0,
  xp: 0, level: 1, xpToNext: 5,
};

let enemies     = [];    // 적
let shots       = [];    // 투사체
let gems        = [];    // XP 젬
let particles   = [];    // 파티클
let floaters    = [];    // 데미지 숫자

let survival    = 0;     // 생존 시간(s)
let kills       = 0;
let spawnAcc    = 0;     // 스폰 타이머 누적
let spawnInterval = 1.0;
let spawnBatch    = 1;
let tierTimer     = 0;
let maxEnt        = 0;   // 최대 동시 객체 수(스코어보드)

const MAX_ENEMIES   = 1400;
const MAX_SHOTS     = 400;
const MAX_PARTICLES = 1200;
const MAX_GEMS      = 400;

function resetGame() {
  enemies.length = 0;
  shots.length   = 0;
  gems.length    = 0;
  particles.length = 0;
  floaters.length  = 0;
  survival = 0;
  kills    = 0;
  spawnAcc = 0;
  spawnInterval = 1.0;
  spawnBatch    = 1;
  tierTimer     = 0;
  maxEnt        = 0;

  player.x = W * 0.5;
  player.y = H * 0.5;
  player.hp = 100; player.hpMax = 100;
  player.speed = 230;
  player.fireInterval = 0.55;
  player.fireCd = 0;
  player.shotCount = 1;
  player.shotSpeed = 640;
  player.shotDmg = 3;
  player.invuln = 0;
  player.xp = 0; player.level = 1; player.xpToNext = 5;
}

// ─────────────────────────────────────────────────────────────
// 5) 포인터 입력 (마우스 / 터치 통합)
// ─────────────────────────────────────────────────────────────
const input = {
  x: 0, y: 0,
  down: false,
  kind: 'mouse',     // 'mouse' | 'touch' | 'pen'
  active: false,     // 최근 이벤트 وجود
};

function trackPointer(e) {
  const r = canvas.getBoundingClientRect();
  input.x  = (e.clientX - r.left) * DPR;
  input.y  = (e.clientY - r.top)  * DPR;
  input.kind = e.pointerType || 'mouse';
  input.active = true;
}

canvas.addEventListener('pointerdown', e => {
  input.down = true;
  trackPointer(e);
  canvas.setPointerCapture?.(e.pointerId);
});
canvas.addEventListener('pointermove', e => trackPointer(e));
canvas.addEventListener('pointerup',     () => { input.down = false; });
canvas.addEventListener('pointercancel', () => { input.down = false; });
canvas.addEventListener('pointerleave',  () => { input.active = false; });

// 핀치줌/더블탭줌 차단
['gesturestart','gesturechange','gestureend'].forEach(ev =>
  document.addEventListener(ev, e => e.preventDefault()));

// ─────────────────────────────────────────────────────────────
// 6) 유틸
// ─────────────────────────────────────────────────────────────
const rand  = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => (a + Math.random() * (b - a)) | 0;
function swapRemove(arr, i) {
  const last = arr.length - 1;
  if (i !== last) arr[i] = arr[last];
  arr.pop();
}
function drawSprite(spr, x, y, scale) {
  const w = spr.w * scale;
  const h = spr.h * scale;
  ctx.drawImage(spr.canvas, x - w * 0.5, y - h * 0.5, w, h);
}
function drawDot(dot, x, y, size) {
  ctx.drawImage(dot, x - size * 0.5, y - size * 0.5, size, size);
}

// ─────────────────────────────────────────────────────────────
// 7) 스폰
// ─────────────────────────────────────────────────────────────
function spawnEnemy() {
  if (enemies.length >= MAX_ENEMIES) return;

  // 화면 바깥 가장자리에서 스폰
  const margin = 40;
  let x, y;
  const side = randi(0, 4);
  if (side === 0) { x = rand(-margin, W + margin); y = -margin; }
  else if (side === 1) { x = W + margin; y = rand(-margin, H + margin); }
  else if (side === 2) { x = rand(-margin, W + margin); y = H + margin; }
  else { x = -margin; y = rand(-margin, H + margin); }

  // 현재 시각 기준으로 등장 가능한 티어 중 랜덤 가중 선택
  const pool = ENEMY_TYPES.filter(t => survival >= t.firstAt);
  // 최신 티어일수록 가중치 낮음(희귀)
  const w = pool.map((_, i) => Math.max(1, pool.length - i));
  const total = w.reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  let type = pool[0];
  for (let i = 0; i < pool.length; i++) {
    if (r < w[i]) { type = pool[i]; break; }
    r -= w[i];
  }

  enemies.push({
    x, y,
    r: type.r,
    hp: type.hp,
    hpMax: type.hp,
    speed: type.spd * rand(0.9, 1.1),
    dmg: type.dmg,
    type: type.id,
    spr: type.spr,
    dot: type.dot,
    xp: type.xp,
    hitFlash: 0,
  });
}

function spawnBurst() {
  const n = spawnBatch;
  for (let i = 0; i < n; i++) spawnEnemy();
}

// ─────────────────────────────────────────────────────────────
// 8) 발사 (자동 조준)
// ─────────────────────────────────────────────────────────────
function nearestEnemy(x, y) {
  let best = null, bestD2 = Infinity;
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    const dx = e.x - x, dy = e.y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) { bestD2 = d2; best = e; }
  }
  return best;
}

function fireAt(target) {
  if (!target || shots.length >= MAX_SHOTS) return;
  const dx = target.x - player.x;
  const dy = target.y - player.y;
  const d  = Math.hypot(dx, dy) || 1;
  const baseAng = Math.atan2(dy, dx);
  const n = player.shotCount;
  const spread = 0.14;          // rad per slot
  for (let i = 0; i < n; i++) {
    if (shots.length >= MAX_SHOTS) break;
    const off = (i - (n - 1) / 2) * spread;
    const ang = baseAng + off;
    shots.push({
      x: player.x, y: player.y,
      vx: Math.cos(ang) * player.shotSpeed,
      vy: Math.sin(ang) * player.shotSpeed,
      r: 5,
      life: 1.1,
      dmg: player.shotDmg,
    });
  }
}

// ─────────────────────────────────────────────────────────────
// 9) 업데이트
// ─────────────────────────────────────────────────────────────
function update(dt) {
  survival += dt;

  // ── 플레이어 이동 ─────────────────────────────────────
  // 마우스: 항상 추종. 터치/펜: 누른 동안만.
  const shouldMove =
    (input.kind === 'mouse' && input.active) || input.down;

  if (shouldMove) {
    const dx = input.x - player.x;
    const dy = input.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 1) {
      // 거리에 비례한 속도(근접 시 오버슛 방지)
      const t = Math.min(1, dist / 60);
      const sp = player.speed * t;
      player.vx = (dx / dist) * sp;
      player.vy = (dy / dist) * sp;
    } else {
      player.vx = player.vy = 0;
    }
  } else {
    player.vx *= 0.85;
    player.vy *= 0.85;
  }

  player.x += player.vx * dt;
  player.y += player.vy * dt;
  // 화면 내부 클램프
  player.x = Math.max(player.r, Math.min(W - player.r, player.x));
  player.y = Math.max(player.r, Math.min(H - player.r, player.y));

  player.invuln = Math.max(0, player.invuln - dt);

  // ── 자동 발사 ─────────────────────────────────────────
  player.fireCd -= dt;
  if (player.fireCd <= 0 && enemies.length > 0) {
    const t = nearestEnemy(player.x, player.y);
    if (t) {
      fireAt(t);
      player.fireCd = player.fireInterval;
    }
  }

  // ── 적 스폰 난이도 곡선 ─────────────────────────────────
  spawnAcc += dt;
  // 목표: 1.0s → 약 4분 후 0.12s 부근
  const targetInterval = Math.max(0.12, 1.0 * Math.pow(0.93, survival / 15));
  spawnInterval = targetInterval;
  if (spawnAcc >= spawnInterval) {
    spawnAcc -= spawnInterval;
    spawnBurst();
  }
  // 12초마다 배치 크기 +1
  const newBatch = 1 + Math.floor(survival / 12);
  spawnBatch = newBatch;

  // ── 적 업데이트 ───────────────────────────────────────
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    const dx = player.x - e.x;
    const dy = player.y - e.y;
    const d  = Math.hypot(dx, dy) || 1;
    e.x += (dx / d) * e.speed * dt;
    e.y += (dy / d) * e.speed * dt;
    if (e.hitFlash > 0) e.hitFlash -= dt;
  }

  // ── 투사체 업데이트 + 수명 종료 시 제거 ──────────────────
  for (let i = shots.length - 1; i >= 0; i--) {
    const s = shots[i];
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.life -= dt;
    if (s.life <= 0 ||
        s.x < -40 || s.x > W + 40 ||
        s.y < -40 || s.y > H + 40) {
      swapRemove(shots, i);
    }
  }

  // ── 투사체 × 적 충돌 (브루트포스) ─────────────────────
  for (let i = shots.length - 1; i >= 0; i--) {
    const s = shots[i];
    let hit = -1;
    let bestD2 = (s.r + 18) * (s.r + 18);
    for (let j = 0; j < enemies.length; j++) {
      const e = enemies[j];
      const dx = s.x - e.x, dy = s.y - e.y;
      const rr = s.r + e.r;
      const d2 = dx * dx + dy * dy;
      if (d2 < rr * rr && d2 < bestD2) {
        bestD2 = d2;
        hit = j;
      }
    }
    if (hit >= 0) {
      damageEnemy(hit, s.dmg);
      swapRemove(shots, i);
    }
  }

  // ── 적 × 플레이어 접촉 ─────────────────────────────────
  if (player.invuln <= 0) {
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      const dx = player.x - e.x, dy = player.y - e.y;
      const rr = player.r + e.r;
      if (dx * dx + dy * dy < rr * rr) {
        player.hp -= e.dmg;
        player.invuln = 0.6;
        // 넉백(적稍稍 밀어냄)
        const d = Math.hypot(dx, dy) || 1;
        player.x += (dx / d) * 18;
        player.y += (dy / d) * 18;
        pushFloater(player.x, player.y - 20, '-' + e.dmg, '#ff6b6b');
        spawnParticles(player.x, player.y, DOT_C, 6);
        if (player.hp <= 0) {
          player.hp = 0;
          gameOver();
          return;
        }
        break;
      }
    }
  }

  // ── XP 젬: 자석 + 흡수 ────────────────────────────────
  const MAGNET = 90;
  for (let i = gems.length - 1; i >= 0; i--) {
    const g = gems[i];
    const dx = player.x - g.x, dy = player.y - g.y;
    const d  = Math.hypot(dx, dy) || 1;
    if (d < MAGNET) {
      // 거리에 반비례 끌어당김
      const sp = 420 * (1 - d / MAGNET) + 120;
      g.vx = (dx / d) * sp;
      g.vy = (dy / d) * sp;
    } else {
      g.vx *= 0.9;
      g.vy *= 0.9;
    }
    g.x += g.vx * dt;
    g.y += g.vy * dt;
    g.life -= dt;

    if (d < player.r + g.r) {
      addXP(g.xp);
      swapRemove(gems, i);
    } else if (g.life <= 0) {
      swapRemove(gems, i);
    }
  }

  // ── 파티클 ────────────────────────────────────────────
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.94;
    p.vy *= 0.94;
    p.vy += 40 * dt;          // 약한 중력
    p.life -= dt;
    if (p.life <= 0) swapRemove(particles, i);
  }

  // ── 플로터(데미지 숫자) ────────────────────────────────
  for (let i = floaters.length - 1; i >= 0; i--) {
    const f = floaters[i];
    f.y -= 24 * dt;
    f.life -= dt;
    if (f.life <= 0) swapRemove(floaters, i);
  }

  // ── 최대 동시 객체 추적 ─────────────────────────────────
  const ent = totalEntCount();
  if (ent > maxEnt) maxEnt = ent;
}

function damageEnemy(i, dmg) {
  const e = enemies[i];
  e.hp -= dmg;
  e.hitFlash = 0.08;
  if (e.hp <= 0) {
    kills++;
    // 젬 드랍
    if (gems.length < MAX_GEMS) {
      gems.push({
        x: e.x, y: e.y,
        vx: rand(-40, 40), vy: rand(-70, -20),
        r: 6, xp: e.xp, life: 18,
      });
    }
    spawnParticles(e.x, e.y, e.dot, 10);
    pushFloater(e.x, e.y - e.r - 4, '+1', '#ffd24a');
    swapRemove(enemies, i);
  }
}

function addXP(n) {
  player.xp += n;
  while (player.xp >= player.xpToNext) {
    player.xp -= player.xpToNext;
    player.level++;
    player.xpToNext = Math.floor(player.xpToNext * 1.35 + 2);
    levelUp();
  }
}

function levelUp() {
  // 레이블: 부하도 함께 올라가도록 설계
  player.fireInterval = Math.max(0.08, player.fireInterval * 0.92);
  if (player.level % 3 === 0) player.shotCount = Math.min(7, player.shotCount + 1);
  if (player.level % 2 === 0) player.shotDmg  += 1;
  player.shotSpeed   += 12;
  player.hpMax       += 5;
  player.hp          = Math.min(player.hpMax, player.hp + 10);
  player.speed       += 6;
  pushFloater(player.x, player.y - 30, 'LV UP!', '#46d7ff');
  spawnParticles(player.x, player.y, DOT_C, 18);
}

function spawnParticles(x, y, dot, n) {
  for (let i = 0; i < n; i++) {
    if (particles.length >= MAX_PARTICLES) break;
    const ang = Math.random() * Math.PI * 2;
    const sp  = rand(60, 260);
    particles.push({
      x, y,
      vx: Math.cos(ang) * sp,
      vy: Math.sin(ang) * sp - 40,
      life: rand(0.35, 0.8),
      lifeMax: 0.8,
      dot,
      size: rand(2, 4) * DPR,
    });
  }
}

function pushFloater(x, y, text, color) {
  floaters.push({ x, y, text, color, life: 0.9, lifeMax: 0.9 });
}

function totalEntCount() {
  return enemies.length + shots.length + gems.length + particles.length;
}

// ─────────────────────────────────────────────────────────────
// 10) 렌더
// ─────────────────────────────────────────────────────────────
const SCALE = 3;    // 스프라이트 화면 표시 배율

function render() {
  // ── 배경 ───────────────────────────────────────────────
  if (bgPattern) {
    ctx.fillStyle = bgPattern;
    ctx.fillRect(0, 0, W, H);
  } else {
    ctx.fillStyle = '#0a0a14';
    ctx.fillRect(0, 0, W, H);
  }

  // ── 젬 ─────────────────────────────────────────────────
  for (let i = 0; i < gems.length; i++) {
    const g = gems[i];
    drawSprite(SPR_GEM, g.x, g.y, SCALE);
  }

  // ── 적 ─────────────────────────────────────────────────
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (e.hitFlash > 0) {
      ctx.globalCompositeOperation = 'lighter';
    }
    drawSprite(e.spr, e.x, e.y, SCALE);
    if (e.hitFlash > 0) {
      ctx.globalCompositeOperation = 'source-over';
    }

    // HP 바 (피격당한 적만)
    if (e.hp < e.hpMax) {
      const bw = e.r * 2;
      const bh = 3 * DPR;
      const x  = e.x - bw * 0.5;
      const y  = e.y - e.r * SCALE * 0.55 - 6 * DPR;
      ctx.fillStyle = '#1a1a2e';
      ctx.fillRect(x, y, bw, bh);
      ctx.fillStyle = '#ff6b6b';
      ctx.fillRect(x, y, bw * (e.hp / e.hpMax), bh);
    }
  }

  // ── 투사체 ─────────────────────────────────────────────
  for (let i = 0; i < shots.length; i++) {
    const s = shots[i];
    drawSprite(SPR_SHOT, s.x, s.y, SCALE);
  }

  // ── 플레이어 ───────────────────────────────────────────
  // 피격 시 깜빡임
  if (!(player.invuln > 0 && Math.floor(performance.now() / 60) % 2 === 0)) {
    drawSprite(SPR_PLAYER, player.x, player.y, SCALE);
  }

  // ── 플레이어 HP 바 ────────────────────────────────────
  {
    const bw = 40 * DPR;
    const bh = 4 * DPR;
    const x = player.x - bw * 0.5;
    const y = player.y + SPR_PLAYER.h * SCALE * 0.55 + 4 * DPR;
    ctx.fillStyle = '#1a1a2e';
    ctx.fillRect(x, y, bw, bh);
    ctx.fillStyle = '#46d7ff';
    ctx.fillRect(x, y, bw * (player.hp / player.hpMax), bh);
  }

  // ── XP 바 (화면 하단 전체) ────────────────────────────
  {
    const bh = 4 * DPR;
    const y  = H - bh - 6 * DPR;
    ctx.fillStyle = 'rgba(20, 22, 40, 0.8)';
    ctx.fillRect(0, y, W, bh);
    ctx.fillStyle = '#3ad17a';
    ctx.fillRect(0, y, W * (player.xp / player.xpToNext), bh);
  }

  // ── 파티클 ─────────────────────────────────────────────
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    const a = Math.max(0, p.life / p.lifeMax);
    ctx.globalAlpha = a;
    drawDot(p.dot, p.x, p.y, p.size);
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';

  // ── 플로터 ─────────────────────────────────────────────
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `${10 * DPR}px ${getComputedStyle(document.body).fontFamily}`;
  for (let i = 0; i < floaters.length; i++) {
    const f = floaters[i];
    const a = Math.max(0, f.life / f.lifeMax);
    ctx.globalAlpha = a;
    ctx.fillStyle = '#000';
    ctx.fillText(f.text, f.x + 1 * DPR, f.y + 1 * DPR);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

// ─────────────────────────────────────────────────────────────
// 11) 프로파일러 (DOM 업데이트 250ms 쓰로틀)
// ─────────────────────────────────────────────────────────────
const prof = {
  fps:   document.getElementById('p-fps'),
  ms:    document.getElementById('p-ms'),
  ent:   document.getElementById('p-ent'),
  time:  document.getElementById('p-time'),
  lv:    document.getElementById('p-lv'),
  res:   document.getElementById('p-res'),
};
const frameTimes = [];    // 최근 프레임 ms (업데이트+렌더 CPU 시간)
const FPS_WINDOW = 250;   // ms
let   lastProfUpdate = 0;

function updateProfiler(now) {
  if (now - lastProfUpdate < FPS_WINDOW) return;
  lastProfUpdate = now;

  const n = frameTimes.length;
  const sum = frameTimes.reduce((a, b) => a + b, 0);
  const avg = n ? sum / n : 0;
  const mn  = n ? Math.min(...frameTimes) : 0;
  const mx  = n ? Math.max(...frameTimes) : 0;
  frameTimes.length = 0;

  const fps = avg > 0 ? 1000 / avg : 0;
  prof.fps.textContent = fps.toFixed(0);
  prof.fps.className = 'val ' +
    (fps >= 50 ? 'good' : fps >= 30 ? 'mid' : 'bad');

  prof.ms.textContent =
    `${avg.toFixed(2)} (${mn.toFixed(1)}–${mx.toFixed(1)})`;

  const e = enemies.length, s = shots.length,
        g = gems.length,   p = particles.length;
  prof.ent.textContent =
    `${totalEntCount()} (e${e} s${s} g${g} p${p})`;

  prof.time.textContent = formatTime(survival);
  prof.lv.textContent   = `${player.level} / ${kills}`;
  prof.res.textContent  =
    `${canvas.width}×${canvas.height} @${DPR.toFixed(2)}x`;
}

function formatTime(s) {
  const m = (s / 60) | 0;
  const sec = (s - m * 60) | 0;
  return `${m}:${sec.toString().padStart(2, '0')}`;
}

// ─────────────────────────────────────────────────────────────
// 12) 오버레이 / 상태 머신
// ─────────────────────────────────────────────────────────────
const startOverlay = document.getElementById('overlay-start');
const endOverlay   = document.getElementById('overlay-end');
const btnStart     = document.getElementById('btn-start');
const btnRetry     = document.getElementById('btn-retry');

function showStart() {
  startOverlay.hidden = false;
  startOverlay.setAttribute('aria-hidden', 'false');
  endOverlay.hidden = true;
  btnStart.focus();
}
function hideStart() {
  startOverlay.hidden = true;
  startOverlay.setAttribute('aria-hidden', 'true');
}
function showGameOver() {
  endOverlay.hidden = false;
  endOverlay.setAttribute('aria-hidden', 'false');
  document.getElementById('s-time').textContent = formatTime(survival);
  document.getElementById('s-kill').textContent = kills;
  document.getElementById('s-lv').textContent   = player.level;
  document.getElementById('s-ent').textContent  = maxEnt;
  document.getElementById('s-fps').textContent  = lastAvgFps.toFixed(0);
  btnRetry.focus();
}

let lastAvgFps = 60;

function startGame() {
  hideStart();
  endOverlay.hidden = true;
  resetGame();
  input.x = W * 0.5; input.y = H * 0.5;
  state = STATE.PLAY;
}
function gameOver() {
  state = STATE.OVER;
  // 마지막 평균 FPS 샘플
  const n = fpsSamples.length;
  lastAvgFps = n
    ? fpsSamples.reduce((a, b) => a + b, 0) / n
    : 60;
  showGameOver();
}

btnStart.addEventListener('click', startGame);
btnRetry.addEventListener('click', startGame);
window.addEventListener('keydown', e => {
  if (e.key === 'Enter' || e.key === ' ') {
    if (state === STATE.IDLE || state === STATE.OVER) {
      e.preventDefault();
      startGame();
    }
  }
});

// ─────────────────────────────────────────────────────────────
// 13) 메인 루프
// ─────────────────────────────────────────────────────────────
let lastT = performance.now();
const fpsSamples = [];     // 최근 FPS 샘플(게임 오버 집계용)

function loop(now) {
  const frameStart = performance.now();

  // dt (초) + 비활성 탭 복귀 대비 클램프
  let dt = (now - lastT) / 1000;
  lastT = now;
  if (dt > 0.05) dt = 0.05;
  if (dt < 0) dt = 0;

  if (state === STATE.PLAY) {
    update(dt);
    render();
  } else if (state === STATE.IDLE) {
    // 대기 화면: 배경만 조용히 렌더
    if (bgPattern) {
      ctx.fillStyle = bgPattern;
      ctx.fillRect(0, 0, W, H);
    } else {
      ctx.fillStyle = '#0a0a14';
      ctx.fillRect(0, 0, W, H);
    }
  }

  const frameEnd = performance.now();
  frameTimes.push(frameEnd - frameStart);

  // FPS 샘플(250ms 윈도 평균) 업데이트
  const dtMs = frameEnd - frameStart;
  const instantaneousFps = dt > 0 ? 1 / dt : 60;
  fpsSamples.push(instantaneousFps);
  if (fpsSamples.length > 60) fpsSamples.shift();

  updateProfiler(frameEnd);

  requestAnimationFrame(loop);
}

// ─────────────────────────────────────────────────────────────
// 14) 부트스트랩
// ─────────────────────────────────────────────────────────────
resize();
showStart();
requestAnimationFrame(loop);

})();
