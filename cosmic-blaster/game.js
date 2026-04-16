// ─── Canvas Setup ─────────────────────────────────────────────────────────────
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
canvas.width = 480;
canvas.height = 640;

// ─── State ────────────────────────────────────────────────────────────────────
let state = 'menu'; // menu | playing | paused | gameover
let score = 0, lives = 3, wave = 1, hiScore = 0;
let player, bullets, enemies, particles, stars, powerups;
let keys = {};
let shootCooldown = 0;
let waveTimer = 0;
let waveClearing = false;
let animId;

// ─── Stars background ─────────────────────────────────────────────────────────
function makeStars() {
  stars = Array.from({ length: 120 }, () => ({
    x: Math.random() * canvas.width,
    y: Math.random() * canvas.height,
    r: Math.random() * 1.5 + 0.3,
    speed: Math.random() * 0.6 + 0.1,
    brightness: Math.random()
  }));
}

// ─── Player ───────────────────────────────────────────────────────────────────
function makePlayer() {
  return { x: canvas.width / 2, y: canvas.height - 70, w: 32, h: 36, speed: 4.5, invincible: 0, shieldFlash: 0 };
}

// ─── Enemy types ──────────────────────────────────────────────────────────────
const ENEMY_TYPES = [
  { color: '#f55', points: 10, hp: 1, size: 22, speed: 1.2, shape: 'drone' },
  { color: '#f90', points: 25, hp: 2, size: 26, speed: 0.9, shape: 'fighter' },
  { color: '#a5f', points: 50, hp: 3, size: 30, speed: 0.7, shape: 'cruiser' },
];

function makeEnemy(x, y, typeIdx) {
  const t = ENEMY_TYPES[typeIdx];
  return { x, y, ...t, maxHp: t.hp, dx: 0, dy: t.speed, age: 0 };
}

function spawnWave() {
  enemies = [];
  const cols = Math.min(3 + wave, 8);
  const rows = Math.min(1 + Math.floor(wave / 2), 4);
  const typeMax = Math.min(Math.floor((wave - 1) / 2), 2);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const typeIdx = Math.min(Math.floor(Math.random() * (typeMax + 1)), 2);
      const x = 50 + c * ((canvas.width - 100) / (cols - 1 || 1));
      const y = -60 - r * 60;
      enemies.push(makeEnemy(x, y, typeIdx));
    }
  }
}

// ─── Particles ────────────────────────────────────────────────────────────────
function burst(x, y, color, n = 12) {
  for (let i = 0; i < n; i++) {
    const angle = (Math.PI * 2 * i) / n + Math.random() * 0.4;
    const speed = Math.random() * 3 + 1;
    particles.push({
      x, y,
      dx: Math.cos(angle) * speed,
      dy: Math.sin(angle) * speed,
      life: 1,
      decay: Math.random() * 0.04 + 0.025,
      color,
      r: Math.random() * 3 + 1
    });
  }
}

function burstBig(x, y) {
  burst(x, y, '#ff0', 18);
  burst(x, y, '#f90', 10);
  burst(x, y, '#fff', 6);
}

// ─── Powerups ─────────────────────────────────────────────────────────────────
function maybeDropPowerup(x, y) {
  if (Math.random() < 0.12) {
    const types = ['shield', 'rapid', 'life'];
    const type = types[Math.floor(Math.random() * types.length)];
    powerups.push({ x, y, type, dy: 1.2, age: 0 });
  }
}

const POWERUP_COLORS = { shield: '#0ff', rapid: '#ff0', life: '#f66' };
const POWERUP_ICONS  = { shield: '🛡', rapid: '⚡', life: '❤️' };

let rapidFire = 0;

// ─── Drawing helpers ──────────────────────────────────────────────────────────
function drawPlayer(p) {
  ctx.save();
  ctx.translate(p.x, p.y);

  // Engine glow
  const grd = ctx.createRadialGradient(0, 14, 2, 0, 14, 18);
  grd.addColorStop(0, '#0ff');
  grd.addColorStop(1, 'transparent');
  ctx.fillStyle = grd;
  ctx.fillRect(-10, 8, 20, 20);

  // Engine flame
  const flame = 6 + Math.sin(Date.now() / 60) * 3;
  ctx.beginPath();
  ctx.moveTo(-6, 14);
  ctx.lineTo(6, 14);
  ctx.lineTo(0, 14 + flame);
  ctx.closePath();
  ctx.fillStyle = '#0af';
  ctx.fill();

  // Ship body
  ctx.beginPath();
  ctx.moveTo(0, -18);
  ctx.lineTo(14, 14);
  ctx.lineTo(6, 10);
  ctx.lineTo(0, 12);
  ctx.lineTo(-6, 10);
  ctx.lineTo(-14, 14);
  ctx.closePath();
  ctx.fillStyle = p.invincible > 0 && Math.floor(Date.now() / 80) % 2 === 0 ? '#888' : '#4cf';
  ctx.fill();
  ctx.strokeStyle = '#0ff';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Cockpit
  ctx.beginPath();
  ctx.ellipse(0, -2, 4, 6, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#0ef';
  ctx.fill();

  // Shield ring
  if (p.shieldFlash > 0) {
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(0,255,255,${p.shieldFlash})`;
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  ctx.restore();
}

function drawEnemy(e) {
  ctx.save();
  ctx.translate(e.x, e.y);

  if (e.shape === 'drone') {
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.lineTo(11, 11);
    ctx.lineTo(-11, 11);
    ctx.closePath();
    ctx.fillStyle = e.color;
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1;
    ctx.stroke();
  } else if (e.shape === 'fighter') {
    ctx.beginPath();
    ctx.moveTo(0, -13);
    ctx.lineTo(13, 8);
    ctx.lineTo(6, 13);
    ctx.lineTo(-6, 13);
    ctx.lineTo(-13, 8);
    ctx.closePath();
    ctx.fillStyle = e.color;
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fillStyle = '#ff0';
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(0, 0, e.size / 2, 0, Math.PI * 2);
    ctx.fillStyle = e.color;
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI * 2 * i) / 6;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 6, Math.sin(a) * 6);
      ctx.lineTo(Math.cos(a) * 15, Math.sin(a) * 15);
      ctx.strokeStyle = '#f0f';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  // HP bar
  if (e.maxHp > 1) {
    const bw = e.size;
    ctx.fillStyle = '#400';
    ctx.fillRect(-bw / 2, -e.size / 2 - 8, bw, 4);
    ctx.fillStyle = '#0f0';
    ctx.fillRect(-bw / 2, -e.size / 2 - 8, bw * (e.hp / e.maxHp), 4);
  }

  ctx.restore();
}

function drawBullet(b) {
  ctx.save();
  ctx.translate(b.x, b.y);
  const grad = ctx.createRadialGradient(0, 0, 1, 0, 0, 6);
  grad.addColorStop(0, '#fff');
  grad.addColorStop(0.4, '#0ff');
  grad.addColorStop(1, 'transparent');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPowerup(pu) {
  ctx.save();
  ctx.translate(pu.x, pu.y);
  ctx.beginPath();
  ctx.arc(0, 0, 12, 0, Math.PI * 2);
  ctx.fillStyle = POWERUP_COLORS[pu.type] + '44';
  ctx.fill();
  ctx.strokeStyle = POWERUP_COLORS[pu.type];
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.font = '14px serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(POWERUP_ICONS[pu.type], 0, 1);
  ctx.restore();
}

// ─── UI helpers ───────────────────────────────────────────────────────────────
function updateHUD() {
  document.getElementById('score').textContent = score;
  document.getElementById('level').textContent = wave;
  document.getElementById('hi-score').textContent = hiScore;
  const liveStr = '❤️'.repeat(Math.max(lives, 0));
  document.getElementById('lives').textContent = liveStr || '💀';
}

// ─── Collision ────────────────────────────────────────────────────────────────
function circle(ax, ay, ar, bx, by, br) {
  const dx = ax - bx, dy = ay - by;
  return dx * dx + dy * dy < (ar + br) * (ar + br);
}

// ─── Init ─────────────────────────────────────────────────────────────────────
function init() {
  score = 0; lives = 3; wave = 1; rapidFire = 0;
  player = makePlayer();
  bullets = []; enemies = []; particles = []; powerups = [];
  makeStars();
  spawnWave();
  waveClearing = false;
  waveTimer = 0;
  updateHUD();
}

// ─── Game Loop ────────────────────────────────────────────────────────────────
function update() {
  if (state !== 'playing') return;

  const speed = rapidFire > 0 ? player.speed * 1.1 : player.speed;

  // Player movement
  if (keys['ArrowLeft'] || keys['a'])  player.x = Math.max(20, player.x - speed);
  if (keys['ArrowRight'] || keys['d']) player.x = Math.min(canvas.width - 20, player.x + speed);

  // Shooting
  if (shootCooldown > 0) shootCooldown--;
  const cooldown = rapidFire > 0 ? 7 : 18;
  if ((keys[' '] || keys['ArrowUp'] || keys['w']) && shootCooldown === 0) {
    bullets.push({ x: player.x, y: player.y - 20, dy: -9 });
    if (rapidFire > 0) bullets.push({ x: player.x - 8, y: player.y - 10, dy: -9 });
    shootCooldown = cooldown;
  }

  // Bullets
  bullets = bullets.filter(b => {
    b.y += b.dy;
    return b.y > -10;
  });

  // Stars
  stars.forEach(s => {
    s.y += s.speed;
    if (s.y > canvas.height) { s.y = 0; s.x = Math.random() * canvas.width; }
  });

  // Particles
  particles = particles.filter(p => {
    p.x += p.dx; p.y += p.dy;
    p.dx *= 0.96; p.dy *= 0.96;
    p.life -= p.decay;
    return p.life > 0;
  });

  // Powerup timers
  if (rapidFire > 0) rapidFire--;
  if (player.invincible > 0) { player.invincible--; player.shieldFlash = Math.min(player.shieldFlash, 0.5); }
  else { player.shieldFlash = Math.max(0, player.shieldFlash - 0.05); }

  // Enemies
  const waveSpeed = 1 + (wave - 1) * 0.12;
  enemies.forEach(e => {
    e.age++;
    e.dy = e.speed * waveSpeed;
    e.x += Math.sin(e.age * 0.02 + e.y * 0.01) * 1.2;
    e.y += e.dy;
  });

  // Bullet ↔ Enemy
  bullets.forEach((b, bi) => {
    enemies.forEach((e, ei) => {
      if (circle(b.x, b.y, 5, e.x, e.y, e.size / 2)) {
        e.hp--;
        bullets.splice(bi, 1);
        burst(b.x, b.y, e.color, 6);
        if (e.hp <= 0) {
          score += e.points * wave;
          burstBig(e.x, e.y);
          maybeDropPowerup(e.x, e.y);
          enemies.splice(ei, 1);
        }
      }
    });
  });

  // Enemy ↔ Player
  if (player.invincible === 0) {
    enemies.forEach((e, ei) => {
      if (circle(e.x, e.y, e.size / 2, player.x, player.y, 14)) {
        lives--;
        burstBig(e.x, e.y);
        enemies.splice(ei, 1);
        player.invincible = 120;
        player.shieldFlash = 1;
        if (lives <= 0) endGame();
      }
    });
  }

  // Enemy reaches bottom
  enemies = enemies.filter(e => {
    if (e.y > canvas.height + 30) {
      if (player.invincible === 0) {
        lives--;
        player.invincible = 90;
        player.shieldFlash = 1;
        if (lives <= 0) { endGame(); return false; }
      }
      return false;
    }
    return true;
  });

  // Powerup ↔ Player
  powerups = powerups.filter(pu => {
    pu.y += pu.dy;
    pu.age++;
    if (circle(pu.x, pu.y, 12, player.x, player.y, 20)) {
      if (pu.type === 'shield') { player.invincible = 200; player.shieldFlash = 1; }
      if (pu.type === 'rapid')  { rapidFire = 300; }
      if (pu.type === 'life')   { lives = Math.min(lives + 1, 5); }
      burst(pu.x, pu.y, POWERUP_COLORS[pu.type], 10);
      return false;
    }
    return pu.y < canvas.height + 20;
  });

  // Next wave
  if (enemies.length === 0 && !waveClearing) {
    waveClearing = true;
    waveTimer = 90;
  }
  if (waveClearing) {
    waveTimer--;
    if (waveTimer <= 0) {
      wave++;
      spawnWave();
      waveClearing = false;
    }
  }

  if (score > hiScore) hiScore = score;
  updateHUD();
}

// ─── Draw ─────────────────────────────────────────────────────────────────────
function draw() {
  // Background
  ctx.fillStyle = '#000814';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Stars
  stars.forEach(s => {
    const t = (Math.sin(Date.now() / 800 + s.brightness * 10) + 1) / 2;
    ctx.fillStyle = `rgba(200,220,255,${0.3 + t * 0.7})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  });

  if (state === 'menu') return;

  // Particles
  particles.forEach(p => {
    ctx.save();
    ctx.globalAlpha = p.life;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  // Powerups
  powerups.forEach(drawPowerup);

  // Enemies
  enemies.forEach(drawEnemy);

  // Bullets
  bullets.forEach(drawBullet);

  // Player
  drawPlayer(player);

  // Wave clear banner
  if (waveClearing && waveTimer > 60) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, (waveTimer - 60) / 15);
    ctx.fillStyle = '#0ff';
    ctx.font = 'bold 28px Courier New';
    ctx.textAlign = 'center';
    ctx.shadowColor = '#0ff';
    ctx.shadowBlur = 20;
    ctx.fillText(`WAVE ${wave} CLEAR!`, canvas.width / 2, canvas.height / 2);
    ctx.restore();
  }

  // Rapid fire indicator
  if (rapidFire > 0) {
    ctx.save();
    ctx.fillStyle = '#ff0';
    ctx.font = '11px Courier New';
    ctx.textAlign = 'center';
    ctx.fillText('⚡ RAPID FIRE', canvas.width / 2, canvas.height - 10);
    ctx.restore();
  }
}

// ─── Game Over ────────────────────────────────────────────────────────────────
function endGame() {
  state = 'gameover';
  const isNew = score >= hiScore;
  if (isNew) hiScore = score;
  localStorage.setItem('cosmicBlasterHi', hiScore);
  document.getElementById('final-score').textContent = `Score: ${score}`;
  const rec = document.getElementById('new-record');
  isNew && score > 0 ? rec.classList.remove('hidden') : rec.classList.add('hidden');
  document.getElementById('gameover-overlay').classList.remove('hidden');
}

// ─── Loop ─────────────────────────────────────────────────────────────────────
function loop() {
  update();
  draw();
  animId = requestAnimationFrame(loop);
}

// ─── Controls ─────────────────────────────────────────────────────────────────
window.addEventListener('keydown', e => {
  keys[e.key] = true;
  if (e.key === ' ') e.preventDefault();
  if ((e.key === 'p' || e.key === 'P') && state === 'playing') pause();
  else if ((e.key === 'p' || e.key === 'P') && state === 'paused') resume();
});
window.addEventListener('keyup', e => { keys[e.key] = false; });

document.getElementById('start-btn').addEventListener('click', startGame);
document.getElementById('restart-btn').addEventListener('click', () => {
  document.getElementById('gameover-overlay').classList.add('hidden');
  startGame();
});
document.getElementById('resume-btn').addEventListener('click', resume);

// On-screen buttons — hold to move/fire, tap to pause
function bindHoldBtn(id, key) {
  const el = document.getElementById(id);
  const press = e => { e.preventDefault(); keys[key] = true; el.classList.add('pressed'); };
  const release = () => { keys[key] = false; el.classList.remove('pressed'); };
  el.addEventListener('touchstart',  press,   { passive: false });
  el.addEventListener('touchend',    release, { passive: true });
  el.addEventListener('touchcancel', release, { passive: true });
  el.addEventListener('mousedown',   press);
  el.addEventListener('mouseup',     release);
  el.addEventListener('mouseleave',  release);
}
bindHoldBtn('btn-left',  'ArrowLeft');
bindHoldBtn('btn-right', 'ArrowRight');
bindHoldBtn('btn-fire',  ' ');

document.getElementById('btn-pause').addEventListener('click', () => {
  if (state === 'playing') pause();
  else if (state === 'paused') resume();
});

function pause() {
  state = 'paused';
  document.getElementById('pause-overlay').classList.remove('hidden');
}
function resume() {
  state = 'playing';
  document.getElementById('pause-overlay').classList.add('hidden');
}

function startGame() {
  document.getElementById('overlay').classList.add('hidden');
  init();
  state = 'playing';
  if (!animId) loop();
}

// ─── Boot ─────────────────────────────────────────────────────────────────────
hiScore = parseInt(localStorage.getItem('cosmicBlasterHi') || '0');
document.getElementById('hi-score-display').textContent = hiScore > 0 ? `Best: ${hiScore}` : '';
makeStars();
loop(); // draw stars on menu
