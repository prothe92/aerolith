import * as THREE from 'three';
import { buildWorld, SHARD_TARGET, SHARD_TOTAL } from './level.js';
import { Player } from './player.js';
import { AudioEngine } from './audio.js';

/* ==========================================================================
   AEROLITH
   ========================================================================== */

const STEP = 1 / 60;
const canvas = document.getElementById('game');
const $ = (id) => document.getElementById(id);

const loadStatus = $('load-status');

/* ------------------------------------------------------------- renderer */

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.04;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.2, 760);

const world = buildWorld(scene);
const player = new Player(scene, world);
const audio = new AudioEngine();

/* --------------------------------------------------------------- state */

const state = {
  mode: 'title',
  shards: 0,
  hearts: 3,
  time: 0,
  falls: 0,
  checkpoint: world.spawn.clone(),
  checkpointIndex: -1,
  beaconAwake: false,
  lastPrompt: -10,
  prevGround: false,
};

let simTime = 0;
let started = false;
let testMode = false;
const keys = new Set();
let jumpEdge = false;
let touchInput = { x: 0, z: 0, active: false };
let touchJump = false;

/* --------------------------------------------------------------- camera */

const cam = {
  yaw: 0,
  pitch: 0.2,
  dist: 9.2,
  targetDist: 9.2,
  dragging: false,
  lastDrag: -10,
  pos: new THREE.Vector3(61, 30, -30),
  look: new THREE.Vector3(0, 46, -46),
  shake: 0,
  titleAngle: 0.9,
};

camera.position.copy(cam.pos);

function titleCamera(dt) {
  cam.titleAngle += dt * 0.038;
  const r = 78;
  const tx = 0 + Math.cos(cam.titleAngle) * r;
  const tz = -46 + Math.sin(cam.titleAngle) * r;
  const ty = 52 + Math.sin(cam.titleAngle * 0.7) * 9;
  cam.pos.set(tx, ty, tz);
  cam.look.set(0, 46, -46);
  camera.position.lerp(cam.pos, 1 - Math.exp(-dt * 2.4));
  camera.lookAt(cam.look);
}

const tmpForward = new THREE.Vector3();
const tmpRight = new THREE.Vector3();
const desired = new THREE.Vector3();
const probe = new THREE.Vector3();

function gameplayCamera(dt, snap = false) {
  const target = new THREE.Vector3(player.pos.x, player.pos.y + 0.85, player.pos.z);

  const pitch = cam.pitch;
  const dist = cam.targetDist;
  const cosP = Math.cos(pitch);
  tmpForward.set(-Math.sin(cam.yaw), 0, -Math.cos(cam.yaw));

  desired.copy(target).addScaledVector(tmpForward, -dist * cosP);
  desired.y = target.y + dist * Math.sin(pitch) + 0.5;

  // camera collision against level volumes
  let tHit = 1;
  const steps = 14;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    probe.lerpVectors(target, desired, t);
    if (pointInLevel(probe, 0.32)) {
      tHit = Math.max(0.12, (i - 1.2) / steps);
      break;
    }
  }
  desired.lerpVectors(target, desired, tHit);

  // keep the lens above the cloud sea
  desired.y = Math.max(desired.y, -18);

  const k = snap ? 1 : 1 - Math.exp(-dt * 9);
  camera.position.lerp(desired, k);

  cam.look.lerp(target, snap ? 1 : 1 - Math.exp(-dt * 12));
  camera.lookAt(cam.look);

  if (cam.shake > 0) {
    const s = cam.shake;
    camera.position.x += (Math.random() - 0.5) * s;
    camera.position.y += (Math.random() - 0.5) * s;
    camera.position.z += (Math.random() - 0.5) * s;
    cam.shake = Math.max(0, cam.shake - dt * 2.4);
  }
}

function pointInLevel(p, pad = 0) {
  const cols = world.colliders;
  for (let i = 0; i < cols.length; i++) {
    const c = cols[i];
    if (Math.abs(p.y - c.center.y) > c.half.y + pad) continue;
    const cos = Math.cos(c.yaw);
    const sin = Math.sin(c.yaw);
    const dx = p.x - c.center.x;
    const dz = p.z - c.center.z;
    const lx = dx * cos - dz * sin;
    const lz = dx * sin + dz * cos;
    if (Math.abs(lx) < c.half.x + pad && Math.abs(lz) < c.half.z + pad) return true;
  }
  return false;
}

/* ---------------------------------------------------------------- input */

const DOWN = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);

window.addEventListener('keydown', (e) => {
  if (DOWN.has(e.code)) e.preventDefault();
  if (e.repeat) {
    keys.add(e.code);
    return;
  }
  keys.add(e.code);

  if (e.code === 'Space') {
    jumpEdge = true;
    if (state.mode === 'title') begin();
  }
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (state.mode === 'playing') pauseGame();
    else if (state.mode === 'paused') resumeGame();
  }
  if (e.code === 'KeyM') toggleMute();
  if (e.code === 'F3') {
    e.preventDefault();
    debugEl.classList.toggle('is-on');
  }
  if (e.code === 'KeyR' && state.mode === 'playing') respawn('You step back to the last light.');
});

window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());

canvas.addEventListener('pointerdown', (e) => {
  if (state.mode !== 'playing') return;
  cam.dragging = true;
  canvas.classList.add('dragging');
  canvas.setPointerCapture?.(e.pointerId);
});
window.addEventListener('pointerup', () => {
  cam.dragging = false;
  cam.lastDrag = simTime;
  canvas.classList.remove('dragging');
});
window.addEventListener('pointermove', (e) => {
  if (!cam.dragging || state.mode !== 'playing') return;
  const speed = e.pointerType === 'touch' ? 1.4 : 1;
  cam.yaw -= e.movementX * 0.0042 * speed;
  cam.pitch = THREE.MathUtils.clamp(cam.pitch + e.movementY * 0.0028 * speed, -0.12, 1.02);
  cam.lastDrag = simTime;
});

canvas.addEventListener(
  'wheel',
  (e) => {
    if (state.mode !== 'playing') return;
    e.preventDefault();
    cam.targetDist = THREE.MathUtils.clamp(cam.targetDist + e.deltaY * 0.006, 5.5, 15);
  },
  { passive: false }
);

/* ------------------------------------------------------------ touch UI */

const isCoarse = window.matchMedia('(hover: none) and (pointer: coarse)').matches;
const touchEl = $('touch');
if (isCoarse) touchEl.classList.add('is-active');

const stick = $('stick');
const knob = $('stick-knob');
let stickId = null;
const stickCenter = { x: 0, y: 0 };

function stickStart(e) {
  stickId = e.pointerId;
  const r = stick.getBoundingClientRect();
  stickCenter.x = r.left + r.width / 2;
  stickCenter.y = r.top + r.height / 2;
  stick.setPointerCapture?.(e.pointerId);
  stickMove(e);
}
function stickMove(e) {
  if (e.pointerId !== stickId) return;
  const dx = e.clientX - stickCenter.x;
  const dy = e.clientY - stickCenter.y;
  const max = 40;
  const len = Math.hypot(dx, dy) || 1;
  const cl = Math.min(len, max);
  const nx = (dx / len) * cl;
  const ny = (dy / len) * cl;
  knob.style.transform = `translate(${nx}px, ${ny}px)`;
  touchInput.x = nx / max;
  touchInput.z = -ny / max;
  touchInput.active = true;
}
function stickEnd(e) {
  if (e.pointerId !== stickId) return;
  stickId = null;
  knob.style.transform = '';
  touchInput.x = 0;
  touchInput.z = 0;
  touchInput.active = false;
}
stick.addEventListener('pointerdown', stickStart);
stick.addEventListener('pointermove', stickMove);
stick.addEventListener('pointerup', stickEnd);
stick.addEventListener('pointercancel', stickEnd);

const jumpBtn = $('jump-btn');
jumpBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  jumpEdge = true;
  touchJump = true;
});
jumpBtn.addEventListener('pointerup', () => (touchJump = false));

// swipe to look on the right half of the screen (mobile)
let lookId = null;
let lookX = 0;
let lookY = 0;
canvas.addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'touch' || state.mode !== 'playing') return;
  if (e.clientX < window.innerWidth * 0.42) return;
  lookId = e.pointerId;
  lookX = e.clientX;
  lookY = e.clientY;
});
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerId !== lookId) return;
  cam.yaw -= (e.clientX - lookX) * 0.006;
  cam.pitch = THREE.MathUtils.clamp(cam.pitch + (e.clientY - lookY) * 0.004, -0.12, 1.02);
  lookX = e.clientX;
  lookY = e.clientY;
  cam.lastDrag = simTime;
});
canvas.addEventListener('pointerup', (e) => {
  if (e.pointerId === lookId) lookId = null;
});

/* ------------------------------------------------------------- UI bits */

const hud = $('hud');
const titleScreen = $('title-screen');
const pauseScreen = $('pause-screen');
const winScreen = $('win-screen');
const toastEl = $('toast');
const heartsEl = $('hearts');
const timerEl = $('timer');
const shardCountEl = $('shard-count');
const shardGoalEl = $('shard-goal');
const debugEl = $('debug');

let toastTimer = null;
function toast(msg, ms = 2400) {
  toastEl.textContent = msg;
  toastEl.classList.add('is-active');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('is-active'), ms);
}

const heartEls = Array.from(heartsEl.querySelectorAll('.heart'));
function renderHearts() {
  heartEls.forEach((el, i) => {
    el.classList.toggle('is-empty', i >= state.hearts);
  });
}
function hitHeart() {
  const el = heartEls[Math.max(0, state.hearts)];
  if (!el) return;
  el.classList.remove('is-hit');
  void el.offsetWidth;
  el.classList.add('is-hit');
  setTimeout(() => el.classList.remove('is-hit'), 500);
}

function fmtTime(t) {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function renderHud() {
  shardCountEl.textContent = String(state.shards);
  shardGoalEl.textContent = `/ ${SHARD_TARGET}`;
  timerEl.textContent = fmtTime(state.time);
  renderHearts();
}

/* ----------------------------------------------------------- game flow */

function begin() {
  if (started) return;
  started = true;
  audio.start();
  audio.click();
  state.mode = 'playing';
  titleScreen.classList.remove('is-active');
  titleScreen.setAttribute('aria-hidden', 'true');
  hud.classList.add('is-live');
  hud.removeAttribute('aria-hidden');
  renderHud();
  cam.yaw = 0;
  cam.pitch = 0.22;
  cam.targetDist = 9.2;
  jumpEdge = false;
  cam.lastDrag = simTime;
  if (!isCoarse) setTimeout(() => $('hint').classList.add('is-hidden'), 9000);
  else $('hint').classList.add('is-hidden');
  toast('Climb toward the beacon', 3000);
}

function pauseGame() {
  if (state.mode !== 'playing') return;
  state.mode = 'paused';
  $('pause-shards').textContent = state.shards;
  $('pause-time').textContent = fmtTime(state.time);
  $('pause-falls').textContent = state.falls;
  pauseScreen.classList.add('is-active');
  pauseScreen.setAttribute('aria-hidden', 'false');
}

function resumeGame() {
  if (state.mode !== 'paused') return;
  state.mode = 'playing';
  pauseScreen.classList.remove('is-active');
  pauseScreen.setAttribute('aria-hidden', 'true');
  audio.click();
}

function toggleMute() {
  audio.init();
  audio.setMuted(!audio.muted);
  $('mute-btn').classList.toggle('is-muted', audio.muted);
  if (!audio.muted) audio.start();
}

function respawn(msg) {
  player.teleport(new THREE.Vector3(state.checkpoint.x, state.checkpoint.y + 1.4, state.checkpoint.z));
  cam.yaw = player.faceYaw + Math.PI;
  gameplayCamera(1, true);
  state.falls++;
  world.burst(state.checkpoint.clone().add(new THREE.Vector3(0, 1, 0)), 0xf5eddc, 18, 1.2);
  audio.fall();
  toast(msg, 2200);
}

function loseHeart(from) {
  state.hearts--;
  state.hearts = Math.max(0, state.hearts);
  hitHeart();
  renderHearts();
  cam.shake = 0.55;
  audio.hurt();
  world.burst(player.pos.clone(), 0xe8735a, 16, 1.2);
  if (state.hearts <= 0) {
    state.hearts = 3;
    renderHearts();
    setTimeout(() => respawn('The sky caught you. You are back at the light.'), 320);
  } else {
    toast('Drifter!', 1200);
  }
  return true;
}

function win() {
  state.mode = 'win';
  audio.win();
  world.burst(world.beacon.pos.clone().add(new THREE.Vector3(0, 2.6, 0)), 0xf2c46b, 60, 2.2);
  $('win-time').textContent = fmtTime(state.time);
  $('win-shards').textContent = state.shards;
  $('win-total').textContent = SHARD_TOTAL;
  $('win-falls').textContent = state.falls;
  $('win-line').textContent =
    state.shards >= SHARD_TOTAL
      ? 'Every shard found. The whole archipelago is lit.'
      : state.falls === 0
        ? 'Not one fall. The stones barely felt you pass.'
        : 'The archipelago answers, and the sky is a little warmer.';
  hud.classList.remove('is-live');
  winScreen.classList.add('is-active');
  winScreen.setAttribute('aria-hidden', 'false');
}

function restart() {
  world.reset();
  state.shards = 0;
  state.hearts = 3;
  state.time = 0;
  state.falls = 0;
  state.beaconAwake = false;
  state.checkpoint.copy(world.spawn);
  state.checkpointIndex = -1;
  player.teleport(world.spawn.clone());
  player.faceYaw = Math.PI;
  cam.yaw = 0;
  cam.pitch = 0.2;
  gameplayCamera(1, true);
  renderHud();
  winScreen.classList.remove('is-active');
  winScreen.setAttribute('aria-hidden', 'true');
  pauseScreen.classList.remove('is-active');
  pauseScreen.setAttribute('aria-hidden', 'true');
  hud.classList.add('is-live');
  state.mode = 'playing';
  audio.click();
  toast('From the shore again', 2200);
}

$('start-btn').addEventListener('click', begin);
$('resume-btn').addEventListener('click', resumeGame);
$('restart-btn').addEventListener('click', () => {
  restart();
  audio.start();
});
$('again-btn').addEventListener('click', () => {
  restart();
  audio.start();
});
$('mute-btn').addEventListener('click', (e) => {
  e.stopPropagation();
  toggleMute();
});
$('pause-btn').addEventListener('click', (e) => {
  e.stopPropagation();
  pauseGame();
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && state.mode === 'playing') pauseGame();
});

/* --------------------------------------------------------------- sim */

const input = { x: 0, z: 0, jump: false, jumpHeld: false, sprint: false };

function readInput() {
  let x = 0;
  let z = 0;
  if (keys.has('KeyW')) z += 1;
  if (keys.has('KeyS')) z -= 1;
  if (keys.has('KeyA')) x -= 1;
  if (keys.has('KeyD')) x += 1;
  if (touchInput.active) {
    x += touchInput.x;
    z += touchInput.z;
  }
  if (window.__auto) {
    x = window.__auto.x;
    z = window.__auto.z;
    if (window.__auto.jump) jumpEdge = true;
  }
  const mag = Math.hypot(x, z);
  if (mag > 1) {
    x /= mag;
    z /= mag;
  }
  input.x = x;
  input.z = z;
  input.mag = Math.min(1, mag);
  input.jump = jumpEdge;
  input.jumpHeld = keys.has('Space') || touchJump || !!(window.__auto && window.__auto.hold);
  input.sprint = keys.has('ShiftLeft') || keys.has('ShiftRight') || !!(window.__auto && window.__auto.sprint);
  jumpEdge = false;
}

function update(dt) {
  simTime += dt;
  state.time += dt;

  readInput();
  player.update(dt, input, cam.yaw);
  world.update(dt, simTime);
  world.followSun(player.pos);

  // camera keys
  if (keys.has('ArrowLeft')) cam.yaw += dt * 1.9;
  if (keys.has('ArrowRight')) cam.yaw -= dt * 1.9;
  if (keys.has('ArrowUp')) cam.pitch = THREE.MathUtils.clamp(cam.pitch - dt * 1.1, -0.12, 1.02);
  if (keys.has('ArrowDown')) cam.pitch = THREE.MathUtils.clamp(cam.pitch + dt * 1.1, -0.12, 1.02);

  // gentle auto-align behind the player when running forward
  const idleDrag = simTime - cam.lastDrag > 2.2;
  if (idleDrag && !cam.dragging && input.z > 0.45 && Math.abs(input.x) < 0.45) {
    const target = player.faceYaw + Math.PI;
    let d = target - cam.yaw;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    cam.yaw += d * Math.min(1, dt * 1.1);
  }

  /* -------- shards */
  for (const s of world.shards) {
    if (s.collected) continue;
    if (player.pos.distanceTo(s.group.position) < 1.35) {
      s.collected = true;
      s.anim = 1;
      state.shards++;
      renderHud();
      audio.collect();
      world.burst(s.group.position.clone(), 0xf2c46b, 18, 1.1);
      if (state.shards >= SHARD_TARGET && !state.beaconAwake) {
        state.beaconAwake = true;
        world.setBeaconAwake(true);
        audio.wake();
        toast('The beacon wakes. Reach the summit.', 4200);
        world.burst(world.beacon.pos.clone().add(new THREE.Vector3(0, 2.6, 0)), 0xf2c46b, 40, 1.6);
      } else if (state.shards < SHARD_TARGET) {
        toast(`Shard ${state.shards} of ${SHARD_TARGET}`, 1100);
      }
    }
  }

  /* -------- checkpoints */
  for (const c of world.checkpoints) {
    const d = Math.hypot(player.pos.x - c.pos.x, player.pos.z - c.pos.z);
    if (d < 2.1 && Math.abs(player.pos.y - c.pos.y) < 3) {
      if (world.activateCheckpoint(c)) {
        state.checkpoint.set(c.pos.x, c.pos.y, c.pos.z);
        state.checkpointIndex = c.index;
        audio.check();
        toast('Checkpoint lit', 1700);
        world.burst(c.pos.clone().add(new THREE.Vector3(0, 1.2, 0)), 0xf2c46b, 24, 1);
      }
    }
  }

  /* -------- bounce pads */
  for (const p of world.pads) {
    if (p.cooldown > 0) continue;
    const d = Math.hypot(player.pos.x - p.x, player.pos.z - p.z);
    const feet = player.pos.y - player.halfH;
    if (d < p.radius && feet > p.top - 0.55 && feet < p.top + 0.7 && player.vel.y <= 0.2) {
      player.vel.y = 24;
      player.grounded = false;
      player.ground = null;
      player.jumps = 2;
      p.cooldown = 0.6;
      audio.bounce();
      cam.shake = 0.18;
      world.burst(new THREE.Vector3(p.x, p.top + 0.2, p.z), 0xe8735a, 16, 1.2);
    }
  }

  /* -------- drifter collisions */
  for (const e of world.enemies) {
    const dx = player.pos.x - e.group.position.x;
    const dy = player.pos.y - e.group.position.y;
    const dz = player.pos.z - e.group.position.z;
    if (Math.hypot(dx, dz) < 1.15 && Math.abs(dy) < 1.35) {
      if (player.invuln <= 0) {
        const n = Math.hypot(dx, dz) || 1;
        if (player.hurt(new THREE.Vector3(dx / n, 0, dz / n), 1)) {
          loseHeart();
        }
      }
    }
  }

  /* -------- beacon */
  const bd = Math.hypot(player.pos.x - world.beacon.pos.x, player.pos.z - world.beacon.pos.z);
  if (bd < 2.9 && Math.abs(player.pos.y - world.beacon.pos.y) < 4.5) {
    if (state.shards >= SHARD_TARGET) {
      if (state.mode === 'playing') win();
    } else if (simTime - state.lastPrompt > 4) {
      state.lastPrompt = simTime;
      toast(`The beacon needs ${SHARD_TARGET - state.shards} more shard${SHARD_TARGET - state.shards === 1 ? '' : 's'}`, 2600);
    }
  }

  /* -------- falling */
  if (player.pos.y < world.bounds.floor) {
    respawn('The sky caught you.');
  }

  /* -------- landing feedback */
  if (player.grounded && !state.prevGround) {
    audio.land(0.6);
  }
  state.prevGround = player.grounded;

  if (Math.floor(state.time) !== Math.floor(state.time - dt)) timerEl.textContent = fmtTime(state.time);
}

/* -------------------------------------------------------------- debug */

const debug = {
  frames: 0,
  last: performance.now(),
  ft: [],
  prev: performance.now(),
  fps: 0,
  avg: 0,
  max: 0,
  update() {
    const now = performance.now();
    this.ft.push(now - this.prev);
    this.prev = now;
    this.frames++;
    if (now - this.last >= 700) {
      this.fps = (this.frames * 1000) / (now - this.last);
      this.avg = this.ft.reduce((a, b) => a + b, 0) / this.ft.length;
      this.max = Math.max(...this.ft);
      const i = renderer.info;
      const lines = [
        `AEROLITH  ${this.fps.toFixed(0)} fps  ${this.avg.toFixed(1)}ms (max ${this.max.toFixed(1)})`,
        `draw ${i.render.calls}  tri ${i.render.triangles}  geo ${i.memory.geometries}  tex ${i.memory.textures}`,
        `pos ${player.pos.x.toFixed(1)} ${player.pos.y.toFixed(1)} ${player.pos.z.toFixed(1)}  vel ${player.vel.y.toFixed(1)}  ${player.grounded ? 'ground' : 'air'}`,
        `shards ${state.shards}/${SHARD_TOTAL}  mode ${state.mode}  t ${state.time.toFixed(1)}`,
      ];
      debugEl.textContent = lines.join('\n');
      this.frames = 0;
      this.last = now;
      this.ft.length = 0;
    }
  },
};
debugEl.classList.add('is-on');

/* ---------------------------------------------------------------- loop */

let last = performance.now();
let acc = 0;
let elapsed = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  elapsed += dt;

  if (testMode) {
    debug.update();
    return;
  }

  if (state.mode === 'playing') {
    acc += dt;
    let guard = 0;
    while (acc >= STEP && guard < 8) {
      update(STEP);
      acc -= STEP;
      guard++;
    }
    if (guard === 8) acc = 0;
    gameplayCamera(dt);
  } else if (state.mode === 'paused' || state.mode === 'win') {
    acc = 0;
    gameplayCamera(dt);
  } else {
    titleCamera(dt);
    world.update(dt, (simTime += dt));
  }

  renderer.info.reset();
  renderer.render(scene, camera);
  debug.update();
}
requestAnimationFrame(frame);

/* --------------------------------------------------------------- resize */

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

/* ---------------------------------------------------- test / debug hooks */

window.setTestMode = (v) => {
  testMode = !!v;
  last = performance.now();
  acc = 0;
};

window.advanceTime = (ms) => {
  const steps = Math.max(1, Math.round(ms / (1000 / 60)));
  for (let i = 0; i < steps; i++) {
    if (state.mode === 'playing') update(1 / 60);
    else world.update(1 / 60, (simTime += 1 / 60));
  }
  if (state.mode === 'playing') gameplayCamera(1, true);
  renderer.render(scene, camera);
};

window.stepSim = (frames = 1) => {
  for (let i = 0; i < frames; i++) {
    if (state.mode === 'playing') update(1 / 60);
    else world.update(1 / 60, (simTime += 1 / 60));
  }
};

window.render_game_to_text = () => {
  const near = world.shards
    .filter((s) => !s.collected)
    .map((s) => ({ x: +s.group.position.x.toFixed(1), y: +s.group.position.y.toFixed(1), z: +s.group.position.z.toFixed(1) }))
    .slice(0, 6);
  return JSON.stringify({
    coord: 'y up; +x east; -z north/forward; origin at the starting island',
    mode: state.mode,
    player: {
      x: +player.pos.x.toFixed(2),
      y: +player.pos.y.toFixed(2),
      z: +player.pos.z.toFixed(2),
      vy: +player.vel.y.toFixed(2),
      grounded: player.grounded,
      jumps: player.jumps,
    },
    shards: state.shards,
    shardTarget: SHARD_TARGET,
    shardTotal: SHARD_TOTAL,
    hearts: state.hearts,
    time: +state.time.toFixed(1),
    falls: state.falls,
    beaconAwake: state.beaconAwake,
    checkpoint: state.checkpointIndex,
    beacon: { x: world.beacon.pos.x, y: +world.beacon.pos.y.toFixed(1), z: world.beacon.pos.z },
    enemies: world.enemies.map((e) => ({ x: +e.group.position.x.toFixed(1), y: +e.group.position.y.toFixed(1), z: +e.group.position.z.toFixed(1) })),
    nearest: near,
  });
};

window.game = { scene, world, player, camera, renderer, state, begin, restart };

player.onJump = (n) => (n === 1 ? audio.jump() : audio.doubleJump());
player.onLand = (air) => {
  if (air > 0.45) audio.land(Math.min(1, air / 1.2));
};

// first frame visual
renderHud();
loadStatus.textContent = 'The sky is awake';
loadStatus.classList.add('is-ready');
