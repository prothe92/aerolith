import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/* ==========================================================================
   The wanderer — a small limestone-and-moss climber.
   Kinematic capsule vs yaw-aligned boxes. Coyote time, jump buffer,
   double jump, platform carry.
   ========================================================================== */

const CFG = {
  halfW: 0.34,
  halfH: 0.78,
  speed: 7.4,
  accelGround: 62,
  accelAir: 30,
  friction: 46,
  gravity: 34,
  maxFall: 44,
  jump: 12.6,
  doubleJump: 11.2,
  coyote: 0.12,
  buffer: 0.15,
  cutMultiplier: 0.6,
};

const mat = (color, opts = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, flatShading: true, ...opts });

export class Player {
  constructor(scene, world) {
    this.world = world;
    this.pos = world.spawn.clone();
    this.vel = new THREE.Vector3();
    this.halfW = CFG.halfW;
    this.halfH = CFG.halfH;

    this.grounded = false;
    this.ground = null;
    this.coyote = 0;
    this.buffer = 0;
    this.jumps = 2;
    this.invuln = 0;
    this.landTimer = 0;
    this.runPhase = 0;
    this.airTime = 0;
    this.faceYaw = Math.PI;
    this.hurtFlash = 0;
    this.alive = true;
    this.jumpCut = false;

    this.root = new THREE.Group();
    this.visual = new THREE.Group();
    this.tilt = new THREE.Group();
    this.visual.add(this.tilt);
    this.root.add(this.visual);
    scene.add(this.root);
    this.build();
    this.sync(0);
  }

  build() {
    const bodyMat = mat(0xf2e8d3);
    const shadeMat = mat(0xe0d2b6);
    const mossMat = mat(0x6fa387);
    const scarfMat = mat(0xe8735a, { emissive: 0x3a0f08, emissiveIntensity: 0.25 });
    const inkMat = new THREE.MeshStandardMaterial({ color: 0x142c2b, roughness: 0.4, metalness: 0.1 });
    this.bodyMat = bodyMat;

    // body
    const body = new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.66, 0.5, 4, 0.17), bodyMat);
    body.position.y = 0.68;
    body.castShadow = true;
    body.receiveShadow = true;
    this.tilt.add(body);
    this.body = body;

    // head
    const head = new THREE.Mesh(new RoundedBoxGeometry(0.54, 0.44, 0.46, 4, 0.16), bodyMat);
    head.position.y = 1.12;
    head.castShadow = true;
    head.receiveShadow = true;
    this.tilt.add(head);
    this.head = head;

    // mossy cap
    const cap = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 0), mossMat);
    cap.scale.set(1.15, 0.55, 1.15);
    cap.position.set(0, 1.33, -0.03);
    cap.rotation.y = 0.6;
    cap.castShadow = true;
    this.tilt.add(cap);
    const sprout = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.26, 4), mossMat);
    sprout.position.set(0.07, 1.44, 0.02);
    sprout.rotation.z = -0.25;
    this.tilt.add(sprout);
    this.sprout = sprout;

    // eyes
    const eyeGeo = new THREE.SphereGeometry(0.055, 8, 6);
    const eyeL = new THREE.Mesh(eyeGeo, inkMat);
    eyeL.position.set(-0.12, 1.15, 0.235);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.12;
    this.tilt.add(eyeL, eyeR);
    this.eyes = [eyeL, eyeR];
    const glintGeo = new THREE.SphereGeometry(0.018, 5, 4);
    const glintMat = new THREE.MeshBasicMaterial({ color: 0xfff6e2 });
    [-0.1, 0.14].forEach((x, i) => {
      const gl = new THREE.Mesh(glintGeo, glintMat);
      gl.position.set(x, 1.175, 0.283);
      this.tilt.add(gl);
      i;
    });

    // scarf
    const scarf = new THREE.Mesh(new RoundedBoxGeometry(0.6, 0.14, 0.54, 3, 0.06), scarfMat);
    scarf.position.y = 0.97;
    scarf.castShadow = true;
    this.tilt.add(scarf);

    this.tail = [];
    let parent = this.tilt;
    for (let i = 0; i < 3; i++) {
      const pivot = new THREE.Group();
      pivot.position.set(0, i === 0 ? 0.97 : 0, i === 0 ? -0.24 : -0.21);
      const seg = new THREE.Mesh(new THREE.BoxGeometry(0.24 - i * 0.05, 0.055, 0.22), scarfMat);
      seg.position.z = -0.11;
      seg.castShadow = true;
      pivot.add(seg);
      parent.add(pivot);
      parent = pivot;
      this.tail.push(pivot);
    }

    // arms
    this.armL = new THREE.Group();
    this.armR = new THREE.Group();
    const armGeo = new RoundedBoxGeometry(0.14, 0.34, 0.16, 3, 0.06);
    [-1, 1].forEach((side) => {
      const arm = new THREE.Mesh(armGeo, shadeMat);
      arm.position.y = -0.16;
      arm.castShadow = true;
      const g = side < 0 ? this.armL : this.armR;
      g.add(arm);
      g.position.set(side * 0.36, 0.88, 0);
      this.tilt.add(g);
    });

    // legs
    this.legL = new THREE.Group();
    this.legR = new THREE.Group();
    const legGeo = new RoundedBoxGeometry(0.18, 0.26, 0.2, 3, 0.06);
    [-1, 1].forEach((side) => {
      const leg = new THREE.Mesh(legGeo, shadeMat);
      leg.position.y = -0.13;
      leg.castShadow = true;
      const g = side < 0 ? this.legL : this.legR;
      g.add(leg);
      g.position.set(side * 0.15, 0.34, 0);
      this.tilt.add(g);
    });

    // little lantern on the back
    const pack = new THREE.Mesh(new RoundedBoxGeometry(0.28, 0.26, 0.14, 3, 0.05), mat(0x8a6a4f));
    pack.position.set(0, 0.72, -0.28);
    pack.castShadow = true;
    this.tilt.add(pack);
    const lamp = new THREE.Mesh(new THREE.IcosahedronGeometry(0.075, 0), new THREE.MeshStandardMaterial({ color: 0xffd98f, emissive: 0xffb347, emissiveIntensity: 2 }));
    lamp.position.set(0, 0.79, -0.36);
    this.tilt.add(lamp);
    this.lamp = lamp;
    this.lampLight = new THREE.PointLight(0xffc46b, 0.7, 6, 2);
    this.lampLight.position.copy(lamp.position);
    this.tilt.add(this.lampLight);
  }

  /* --------------------------------------------------------------- input */

  /**
   * @param {number} dt fixed step
   * @param {{x:number,z:number,jump:boolean,jumpHeld:boolean,sprint:boolean}} input
   * @param {number} camYaw
   */
  update(dt, input, camYaw) {
    const w = this.world;

    // carried by a moving platform
    if (this.grounded && this.ground && this.ground.moving) {
      this.pos.add(this.ground.moving.delta);
    }

    // desired movement in world space
    const fx = -Math.sin(camYaw);
    const fz = -Math.cos(camYaw);
    const rx = Math.cos(camYaw);
    const rz = -Math.sin(camYaw);
    let ix = input.x;
    let iz = input.z;
    const len = Math.hypot(ix, iz);
    if (len > 1) {
      ix /= len;
      iz /= len;
    }
    const wishX = fx * iz + rx * ix;
    const wishZ = fz * iz + rz * ix;

    const maxSpeed = CFG.speed * (input.sprint ? 1.18 : 1);
    const accel = this.grounded ? CFG.accelGround : CFG.accelAir;

    if (len > 0.02) {
      this.vel.x += (wishX * maxSpeed - this.vel.x) * Math.min(1, accel * dt / maxSpeed);
      this.vel.z += (wishZ * maxSpeed - this.vel.z) * Math.min(1, accel * dt / maxSpeed);
    } else if (this.grounded) {
      const drop = CFG.friction * dt;
      const sp = Math.hypot(this.vel.x, this.vel.z);
      if (sp > 0) {
        const k = Math.max(0, sp - drop) / sp;
        this.vel.x *= k;
        this.vel.z *= k;
      }
    }

    // timers
    this.coyote = this.grounded ? CFG.coyote : Math.max(0, this.coyote - dt);
    this.buffer = Math.max(0, this.buffer - dt);
    if (input.jump) this.buffer = CFG.buffer;
    if (this.invuln > 0) this.invuln -= dt;
    if (this.landTimer > 0) this.landTimer -= dt;
    if (this.hurtFlash > 0) this.hurtFlash -= dt;

    // jumping
    if (this.buffer > 0) {
      if (this.coyote > 0) {
        this.vel.y = CFG.jump;
        this.grounded = false;
        this.ground = null;
        this.coyote = 0;
        this.buffer = 0;
        this.jumps = 1;
        this.landTimer = 0;
        this.jumpCut = false;
        this.onJump?.(1);
        w.burst(new THREE.Vector3(this.pos.x, this.pos.y - this.halfH + 0.1, this.pos.z), 0xf5eddc, 8, 0.6);
      } else if (this.jumps > 0) {
        this.vel.y = CFG.doubleJump;
        this.buffer = 0;
        this.jumps--;
        this.landTimer = 0;
        this.jumpCut = false;
        this.onJump?.(2);
        w.burst(new THREE.Vector3(this.pos.x, this.pos.y - this.halfH, this.pos.z), 0xf2c46b, 14, 0.9);
      }
    }

    // variable jump height — one clean cut on release, not a per-frame decay
    if (!input.jumpHeld && this.vel.y > 0 && !this.jumpCut) {
      this.vel.y *= CFG.cutMultiplier;
      this.jumpCut = true;
    }

    // gravity
    this.vel.y -= CFG.gravity * dt;
    if (this.vel.y < -CFG.maxFall) this.vel.y = -CFG.maxFall;

    if (!this.grounded) this.airTime += dt;
    else this.airTime = 0;

    this.moveHorizontal(dt);
    this.moveVertical(dt);

    // keep inside a generous world bound
    const b = w.bounds;
    this.pos.x = Math.max(b.minX - 20, Math.min(b.maxX + 20, this.pos.x));
    this.pos.z = Math.max(b.minZ - 20, Math.min(b.maxZ + 20, this.pos.z));

    this.animate(dt, wishX, wishZ, len);
    this.sync(dt);
  }

  /* ----------------------------------------------------------- collision */

  eachBox(cb) {
    const cols = this.world.colliders;
    for (let i = 0; i < cols.length; i++) cb(cols[i]);
  }

  localOf(c, px, pz) {
    const cos = Math.cos(c.yaw);
    const sin = Math.sin(c.yaw);
    const dx = px - c.center.x;
    const dz = pz - c.center.z;
    return { x: dx * cos - dz * sin, z: dx * sin + dz * cos };
  }

  moveHorizontal(dt) {
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;

    const feet = this.pos.y - this.halfH;
    const head = this.pos.y + this.halfH;

    this.eachBox((c) => {
      const top = c.center.y + c.half.y;
      const bottom = c.center.y - c.half.y;
      if (head <= bottom + 0.02 || feet >= top - 0.22) return; // above or standing
      const l = this.localOf(c, this.pos.x, this.pos.z);
      const ox = c.half.x + this.halfW - Math.abs(l.x);
      const oz = c.half.z + this.halfW - Math.abs(l.z);
      if (ox <= 0 || oz <= 0) return;

      const cos = Math.cos(c.yaw);
      const sin = Math.sin(c.yaw);
      let nx, nz, push;
      if (ox < oz) {
        const sign = Math.sign(l.x) || 1;
        nx = cos * sign;
        nz = -sin * sign;
        push = ox * sign;
        // local correction -> world
        const wx = push * cos;
        const wz = -push * sin;
        this.pos.x += wx;
        this.pos.z += wz;
      } else {
        const sign = Math.sign(l.z) || 1;
        nx = sin * sign;
        nz = cos * sign;
        push = oz * sign;
        const wx = push * sin;
        const wz = push * cos;
        this.pos.x += wx;
        this.pos.z += wz;
      }
      const vn = this.vel.x * nx + this.vel.z * nz;
      if (vn < 0) {
        this.vel.x -= nx * vn;
        this.vel.z -= nz * vn;
      }
    });
  }

  moveVertical(dt) {
    const feetOld = this.pos.y - this.halfH;
    const headOld = this.pos.y + this.halfH;
    this.pos.y += this.vel.y * dt;
    const feetNew = this.pos.y - this.halfH;
    const headNew = this.pos.y + this.halfH;

    this.grounded = false;
    let standing = null;

    this.eachBox((c) => {
      const top = c.center.y + c.half.y;
      const bottom = c.center.y - c.half.y;
      const l = this.localOf(c, this.pos.x, this.pos.z);
      if (Math.abs(l.x) > c.half.x + this.halfW - 0.02) return;
      if (Math.abs(l.z) > c.half.z + this.halfW - 0.02) return;

      if (this.vel.y <= 0 && feetOld >= top - 0.02 && feetNew <= top) {
        this.pos.y = top + this.halfH;
        this.vel.y = 0;
        this.grounded = true;
        this.jumps = 2;
        standing = c;
      } else if (this.vel.y > 0 && headOld <= bottom + 0.02 && headNew >= bottom) {
        this.pos.y = bottom - this.halfH;
        this.vel.y = 0;
      }
    });

    if (standing !== this.ground && standing && this.airTime > 0.18) {
      this.landTimer = 0.16;
      this.onLand?.(this.airTime);
    }
    this.ground = standing;
  }

  /* ------------------------------------------------------------ feedback */

  hurt(dir, power = 1) {
    if (this.invuln > 0) return false;
    this.invuln = 1.35;
    this.hurtFlash = 0.5;
    this.vel.x = dir.x * 9 * power;
    this.vel.z = dir.z * 9 * power;
    this.vel.y = 7.5;
    this.grounded = false;
    this.ground = null;
    return true;
  }

  teleport(p) {
    this.pos.copy(p);
    this.vel.set(0, 0, 0);
    this.grounded = false;
    this.ground = null;
    this.jumps = 2;
    this.sync(0);
  }

  /* ----------------------------------------------------------- animation */

  animate(dt, wishX, wishZ, inputLen) {
    const speed = Math.hypot(this.vel.x, this.vel.z);
    const moving = inputLen > 0.05 && this.grounded;
    this.runPhase += dt * (4 + speed * 1.05) * (moving ? 1 : 0.25);

    if (speed > 0.4) {
      const target = Math.atan2(this.vel.x, this.vel.z);
      let diff = target - this.faceYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.faceYaw += diff * Math.min(1, dt * 12);
    }
    this.visual.rotation.y = this.faceYaw;

    // squash & stretch
    const stretch = THREE.MathUtils.clamp(this.vel.y * 0.012, -0.12, 0.14);
    const landSquash = this.landTimer > 0 ? 0.16 * (this.landTimer / 0.16) : 0;
    const breathe = Math.sin(performance.now() * 0.0022) * 0.012;
    this.tilt.scale.set(1 - stretch * 0.6 + landSquash * 0.8, 1 + stretch - landSquash + breathe, 1 - stretch * 0.6 + landSquash * 0.8);

    // run bounce
    const bob = moving ? Math.abs(Math.sin(this.runPhase)) * 0.055 : 0;
    const idle = !this.grounded ? 0 : Math.sin(this.runPhase * 0.5) * 0.012;
    this.tilt.position.y = bob + idle + (this.grounded ? 0 : 0.02);

    // limbs
    const swing = moving ? Math.sin(this.runPhase) * 0.85 : 0;
    this.legL.rotation.x = swing;
    this.legR.rotation.x = -swing;
    this.armL.rotation.x = -swing * 0.75;
    this.armR.rotation.x = swing * 0.75;

    if (!this.grounded) {
      const tuck = THREE.MathUtils.clamp(-this.vel.y * 0.03, -0.4, 0.5);
      this.legL.rotation.x = -0.45 + tuck * 0.4;
      this.legR.rotation.x = 0.3 - tuck * 0.3;
      this.armL.rotation.x = -1.1;
      this.armR.rotation.x = -1.1;
      this.armL.rotation.z = 0.3;
      this.armR.rotation.z = -0.3;
    } else {
      this.armL.rotation.z = 0.08;
      this.armR.rotation.z = -0.08;
    }

    // lean into movement
    const localVx = Math.cos(-this.faceYaw) * this.vel.x - Math.sin(-this.faceYaw) * this.vel.z;
    this.tilt.rotation.x = THREE.MathUtils.lerp(this.tilt.rotation.x, THREE.MathUtils.clamp(localVx * 0.024, -0.22, 0.22), Math.min(1, dt * 8));
    this.tilt.rotation.z = THREE.MathUtils.lerp(this.tilt.rotation.z, THREE.MathUtils.clamp(-this.vel.x * 0.012, -0.15, 0.15), Math.min(1, dt * 6));

    // scarf trail
    const lag = THREE.MathUtils.clamp(speed * 0.09, 0, 0.7);
    for (let i = 0; i < this.tail.length; i++) {
      const t = performance.now() * 0.004 + i * 0.9;
      const target = (this.grounded ? 0.15 : 0.45) + lag + Math.sin(t) * 0.12;
      this.tail[i].rotation.x = THREE.MathUtils.lerp(this.tail[i].rotation.x, target, Math.min(1, dt * 9));
      this.tail[i].rotation.y = Math.sin(t * 0.8) * 0.12 * (i + 1);
    }

    // blink
    const blinkCycle = performance.now() % 4200;
    const blink = blinkCycle > 4090 ? 0.12 : 1;
    this.eyes[0].scale.y = blink;
    this.eyes[1].scale.y = blink;
    this.sprout.rotation.z = -0.25 + Math.sin(performance.now() * 0.002) * 0.12;

    // hurt blink
    if (this.invuln > 0) {
      this.visual.visible = Math.floor(this.invuln * 16) % 2 === 0;
    } else {
      this.visual.visible = true;
    }
    this.lamp.material.emissiveIntensity = 1.6 + Math.sin(performance.now() * 0.004) * 0.4;
    this.lampLight.intensity = 0.6 + Math.sin(performance.now() * 0.004) * 0.15;
  }

  sync() {
    this.root.position.set(this.pos.x, this.pos.y - this.halfH, this.pos.z);
  }

  dispose() {
    this.root.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
    });
    this.root.removeFromParent();
  }
}

export { CFG };
