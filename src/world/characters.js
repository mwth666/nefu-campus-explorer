import * as THREE from 'three';
import { TAU, clamp, damp, angleLerp, angleDelta, makeRng } from './util.js';

// ----------------------------------------------------------------------------- shared geometries & materials
const G = {
  head: new THREE.SphereGeometry(0.15, 18, 14),
  hair: new THREE.SphereGeometry(0.157, 18, 12, 0, TAU, 0, Math.PI * 0.56),
  hairBack: new THREE.CapsuleGeometry(0.115, 0.25, 4, 10),
  eye: new THREE.SphereGeometry(0.016, 8, 6),
  nose: new THREE.SphereGeometry(0.022, 8, 6),
  mouth: new THREE.BoxGeometry(0.048, 0.011, 0.012),
  ear: new THREE.SphereGeometry(0.028, 8, 6),
  torso: new THREE.CapsuleGeometry(0.165, 0.32, 5, 12),
  hips: new THREE.CapsuleGeometry(0.15, 0.12, 4, 10),
  upperArm: new THREE.CapsuleGeometry(0.06, 0.24, 4, 8),
  lowerArm: new THREE.CapsuleGeometry(0.052, 0.24, 4, 8),
  hand: new THREE.SphereGeometry(0.055, 10, 8),
  upperLeg: new THREE.CapsuleGeometry(0.082, 0.3, 4, 10),
  lowerLeg: new THREE.CapsuleGeometry(0.062, 0.3, 4, 10),
  shoe: new THREE.BoxGeometry(0.115, 0.085, 0.27),
  sole: new THREE.BoxGeometry(0.12, 0.03, 0.275),
  backpack: new THREE.BoxGeometry(0.32, 0.4, 0.16),
  backpackPocket: new THREE.BoxGeometry(0.24, 0.16, 0.05),
  strap: new THREE.BoxGeometry(0.045, 0.42, 0.02),
  scarfRing: new THREE.TorusGeometry(0.115, 0.04, 8, 18),
  scarfTail: new THREE.BoxGeometry(0.085, 0.34, 0.035),
  collar: new THREE.TorusGeometry(0.105, 0.025, 6, 16),
  glasses: new THREE.TorusGeometry(0.038, 0.006, 6, 12),
  bridge: new THREE.BoxGeometry(0.035, 0.008, 0.008),
  badge: new THREE.BoxGeometry(0.07, 0.055, 0.012),
};

const matCache = new Map();
function mat(hex, rough = 0.86, metal = 0.0) {
  const key = `${hex}-${rough}-${metal}`;
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal, envMapIntensity: 0.3 }));
  return matCache.get(key);
}

function addPart(parent, geo, material, x, y, z, opts = {}) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  if (opts.sx !== undefined || opts.sy !== undefined || opts.sz !== undefined) m.scale.set(opts.sx ?? 1, opts.sy ?? 1, opts.sz ?? 1);
  if (opts.rx) m.rotation.x = opts.rx;
  if (opts.ry) m.rotation.y = opts.ry;
  if (opts.rz) m.rotation.z = opts.rz;
  m.castShadow = opts.shadow !== false;
  m.receiveShadow = false;
  parent.add(m);
  return m;
}

// ----------------------------------------------------------------------------- Character
export class Character {
  constructor(outfit = {}, opts = {}) {
    this.outfit = Object.assign({
      jacket: 0x2f5b4f, pants: 0x3a3f48, shoes: 0xe8e2d6, skin: 0xe8bf9e, hair: 0x231c18,
      backpack: 0x35495c, longHair: false, shorts: false, scarf: null, badge: false, glasses: false,
    }, outfit);
    const o = this.outfit;
    const hScale = opts.heightScale || 1.0;
    this.heightScale = hScale;
    this.root = new THREE.Group();
    this.rig = new THREE.Group();
    this.root.add(this.rig);
    this.root.scale.setScalar(hScale);

    // materials
    const mJacket = mat(o.jacket, 0.88);
    const mPants = mat(o.pants, 0.9);
    const mShoes = mat(o.shoes, 0.75);
    const mSkin = mat(o.skin, 0.65);
    const mHair = mat(o.hair, 0.62);
    const mSole = mat(0x2a2a2a, 0.9);
    this.materials = { mJacket, mPants, mShoes, mSkin, mHair };

    // ---- legs
    this.legL = new THREE.Group(); this.legL.position.set(-0.105, 0.93, 0); this.rig.add(this.legL);
    this.legR = new THREE.Group(); this.legR.position.set(0.105, 0.93, 0); this.rig.add(this.legR);
    const legUpperMat = mPants;
    const legLowerMat = o.shorts ? mSkin : mPants;
    for (const [pivot, side] of [[this.legL, -1], [this.legR, 1]]) {
      addPart(pivot, G.upperLeg, legUpperMat, 0, -0.22, 0, { sx: 1.04, sy: 1.02, sz: 1.04 });
      const knee = new THREE.Group(); knee.position.set(0, -0.44, 0); pivot.add(knee);
      addPart(knee, G.lowerLeg, legLowerMat, 0, -0.21, 0, { sx: 1.02, sy: 1.0, sz: 1.02 });
      if (o.shorts) {
        // sock cuff
        addPart(knee, G.lowerLeg, mat(0xe9e4d8), 0, -0.31, 0, { sx: 1.07, sy: 0.26, sz: 1.07 });
      }
      const foot = new THREE.Group(); foot.position.set(0, -0.405, 0); knee.add(foot);
      addPart(foot, G.shoe, mShoes, 0, -0.015, 0.06);
      addPart(foot, G.sole, mSole, 0, -0.05, 0.062, { shadow: false });
      pivot.userData.knee = knee; pivot.userData.foot = foot;
    }

    // ---- hips
    addPart(this.rig, G.hips, mPants, 0, 0.955, 0, { sx: 1.12, sy: 1.0, sz: 0.82 });

    // ---- torso group
    this.torso = new THREE.Group();
    this.torso.position.set(0, 1.0, 0);
    this.rig.add(this.torso);
    addPart(this.torso, G.torso, mJacket, 0, 0.285, 0, { sx: 1.12, sy: 1.0, sz: 0.74 });
    // zipper / front seam
    addPart(this.torso, new THREE.BoxGeometry(0.015, 0.42, 0.015), mat(0x1c2622, 0.7), 0, 0.29, 0.123, { shadow: false });
    // collar
    addPart(this.torso, G.collar, mJacket, 0, 0.555, 0, { rx: Math.PI / 2, sx: 1.05, sz: 0.9 });
    // badge
    if (o.badge) addPart(this.torso, G.badge, mat(0xd6b060, 0.4, 0.5), 0.105, 0.4, 0.122, { shadow: false });
    // scarf
    if (o.scarf !== null && o.scarf !== undefined) {
      const mScarf = mat(o.scarf, 0.9);
      addPart(this.torso, G.scarfRing, mScarf, 0, 0.545, 0.005, { rx: Math.PI / 2, sx: 1.02, sz: 0.95 });
      addPart(this.torso, G.scarfTail, mScarf, 0.055, 0.36, 0.135, { rx: 0.06, rz: -0.05 });
    }

    // ---- head
    this.head = new THREE.Group();
    this.head.position.set(0, 0.575, 0);
    this.torso.add(this.head);
    addPart(this.torso, new THREE.CylinderGeometry(0.052, 0.06, 0.1, 10), mSkin, 0, 0.565, 0);
    addPart(this.head, G.head, mSkin, 0, 0.105, 0, { sx: 0.94, sy: 1.1, sz: 0.97 });
    // hair cap
    addPart(this.head, G.hair, mHair, 0, 0.128, -0.004, { sx: 0.97, sy: 1.1, sz: 1.03, rx: -0.14 });
    // fringe
    addPart(this.head, new THREE.SphereGeometry(0.09, 10, 8), mHair, 0.0, 0.205, 0.09, { sx: 1.35, sy: 0.45, sz: 0.75, rx: 0.25 });
    if (o.longHair) {
      addPart(this.head, G.hairBack, mHair, 0, -0.02, -0.085, { sx: 1.12, sy: 1.05, sz: 0.56 });
      addPart(this.head, G.hairBack, mHair, -0.125, 0.01, 0.0, { sx: 0.45, sy: 1.15, sz: 0.55 });
      addPart(this.head, G.hairBack, mHair, 0.125, 0.01, 0.0, { sx: 0.45, sy: 1.15, sz: 0.55 });
    }
    // face
    const mEye = mat(0x1a1512, 0.35);
    addPart(this.head, G.eye, mEye, -0.054, 0.112, 0.1425, { shadow: false, sy: 1.15, sx: 0.95 });
    addPart(this.head, G.eye, mEye, 0.054, 0.112, 0.1425, { shadow: false, sy: 1.15, sx: 0.95 });
    addPart(this.head, G.nose, mat(o.skin, 0.58), 0, 0.082, 0.157, { shadow: false, sx: 0.85, sy: 1.05, sz: 1.15 });
    addPart(this.head, G.mouth, mat(0x8f4a45, 0.7), 0, 0.042, 0.1475, { shadow: false });
    addPart(this.head, G.ear, mSkin, -0.142, 0.09, 0.0, { shadow: false, sx: 0.5, sy: 1.0, sz: 0.8 });
    addPart(this.head, G.ear, mSkin, 0.142, 0.09, 0.0, { shadow: false, sx: 0.5, sy: 1.0, sz: 0.8 });
    // eyebrows
    addPart(this.head, new THREE.BoxGeometry(0.05, 0.011, 0.012), mHair, -0.054, 0.148, 0.1455, { shadow: false, rz: -0.08 });
    addPart(this.head, new THREE.BoxGeometry(0.05, 0.011, 0.012), mHair, 0.054, 0.148, 0.1455, { shadow: false, rz: 0.08 });
    if (o.glasses) {
      const mG = mat(0x1d1d1f, 0.4, 0.4);
      addPart(this.head, G.glasses, mG, -0.058, 0.11, 0.1535, { shadow: false, rz: 0 });
      addPart(this.head, G.glasses, mG, 0.058, 0.11, 0.1535, { shadow: false, rz: 0 });
      addPart(this.head, G.bridge, mG, 0, 0.114, 0.154, { shadow: false });
    }

    // ---- arms
    this.armL = new THREE.Group(); this.armL.position.set(-0.245, 0.445, 0); this.torso.add(this.armL);
    this.armR = new THREE.Group(); this.armR.position.set(0.245, 0.445, 0); this.torso.add(this.armR);
    for (const [pivot, side] of [[this.armL, -1], [this.armR, 1]]) {
      addPart(pivot, G.upperArm, mJacket, 0, -0.15, 0, { sx: 1.08, sy: 1.0, sz: 1.08 });
      const elbow = new THREE.Group(); elbow.position.set(0, -0.3, 0); pivot.add(elbow);
      addPart(elbow, G.lowerArm, mJacket, 0, -0.135, 0, { sx: 1.02, sy: 1.0, sz: 1.02 });
      addPart(elbow, G.hand, mSkin, 0, -0.295, 0.0, { sx: 0.9, sy: 1.15, sz: 0.72 });
      pivot.userData.elbow = elbow;
    }

    // ---- backpack
    if (o.backpack !== null && o.backpack !== undefined) {
      const mPack = mat(o.backpack, 0.92);
      const pack = new THREE.Group();
      pack.position.set(0, 0.29, -0.185);
      this.torso.add(pack);
      addPart(pack, G.backpack, mPack, 0, 0, 0, { sx: 1.0, sy: 1.0, sz: 1.0 });
      addPart(pack, G.backpackPocket, mat(new THREE.Color(o.backpack).multiplyScalar(0.82).getHex(), 0.92), 0, -0.1, -0.095, { sx: 1, sy: 1, sz: 1 });
      addPart(pack, new THREE.BoxGeometry(0.3, 0.028, 0.03), mat(0x1a1a1c, 0.6), 0, 0.16, -0.09, { shadow: false });
      // shoulder straps
      addPart(this.torso, G.strap, mPack, -0.14, 0.34, 0.115, { rx: 0.05, rz: -0.08, shadow: false });
      addPart(this.torso, G.strap, mPack, 0.14, 0.34, 0.115, { rx: 0.05, rz: 0.08, shadow: false });
      addPart(this.torso, G.strap, mPack, -0.14, 0.45, -0.1, { rx: -0.55, rz: -0.08, shadow: false });
      addPart(this.torso, G.strap, mPack, 0.14, 0.45, -0.1, { rx: -0.55, rz: 0.08, shadow: false });
    }

    // animation state
    this.phase = opts.phase || 0;
    this.speed = 0;
    this.moveBlend = 0;
    this.runBlend = 0;
    this.airBlend = 0;
    this.sitBlend = 0;
    this.t = (opts.phase || 0) * 3;
    this.wave = 0;
    this.lastFootPhase = 0;
    this.onFootstep = null;
    this.sitting = false;
    this.root.userData.character = this;
  }

  setSitting(v) { this.sitting = v; }

  /**
   * @param {number} dt
   * @param {{speed?:number, grounded?:boolean, sitting?:boolean|null}} state
   */
  update(dt, state = {}) {
    const speed = state.speed ?? this.speed;
    const grounded = state.grounded ?? true;
    const sitting = state.sitting ?? this.sitting;
    this.speed = speed;
    this.t += dt;
    const moving = speed > 0.15;
    const runW = clamp((speed - 4.6) / 1.8, 0, 1);
    const jogW = clamp(speed / 3.6, 0, 1) * (1 - runW);
    this.moveBlend = damp(this.moveBlend, moving ? 1 : 0, 10, dt);
    this.runBlend = damp(this.runBlend, moving ? Math.max(runW, jogW * 0.55) : 0, 8, dt);
    this.airBlend = damp(this.airBlend, grounded ? 0 : 1, 12, dt);
    this.sitBlend = damp(this.sitBlend, sitting ? 1 : 0, 9, dt);

    // stride phase
    if (moving) {
      const strideRate = speed * (1.95 - this.runBlend * 0.42);
      const prev = this.phase;
      this.phase += dt * strideRate;
      // footstep trigger at each half stride
      const p0 = Math.floor(prev / Math.PI), p1 = Math.floor(this.phase / Math.PI);
      if (p1 !== p0 && grounded && this.onFootstep) this.onFootstep(speed > 4.6);
    } else {
      // ease legs back when stopping
      this.phase += dt * 0.0;
    }

    const mb = this.moveBlend, rb = this.runBlend, ab = this.airBlend, sb = this.sitBlend;
    const amp = (0.52 + rb * 0.38) * mb * (1 - ab) * (1 - sb);
    const sw = Math.sin(this.phase), cw = Math.cos(this.phase);

    // rig bobbing / lean / sitting drop
    const bob = Math.abs(Math.sin(this.phase)) * (0.028 + rb * 0.03) * mb * (1 - ab) * (1 - sb);
    const breath = Math.sin(this.t * 1.6) * 0.004 * (1 - mb);
    this.rig.position.y = -0.455 * sb + bob + breath + ab * 0.02;
    this.rig.rotation.x = (0.025 * mb + rb * 0.09 * mb) * (1 - sb) + ab * 0.05;
    this.rig.rotation.z = sw * 0.025 * mb * (1 - ab) * (1 - sb);

    // ---- legs
    const hipL = sw * amp * 0.95 + ab * -0.38 + sb * -1.42;
    const hipR = -sw * amp * 0.95 + ab * 0.22 + sb * -1.42;
    let kneeL = (0.08 + Math.max(0, -Math.sin(this.phase - 0.35)) * (0.62 + rb * 0.62)) * mb * (1 - ab) * (1 - sb) + ab * 0.72 + sb * 1.45 + 0.04;
    let kneeR = (0.08 + Math.max(0, Math.sin(this.phase - 0.35)) * (0.62 + rb * 0.62)) * mb * (1 - ab) * (1 - sb) + ab * 0.5 + sb * 1.45 + 0.04;
    this.legL.rotation.x = hipL; this.legL.rotation.z = -0.015;
    this.legR.rotation.x = hipR; this.legR.rotation.z = 0.015;
    this.legL.userData.knee.rotation.x = kneeL;
    this.legR.userData.knee.rotation.x = kneeR;
    this.legL.userData.foot.rotation.x = -(hipL + kneeL) * 0.55 + 0.02;
    this.legR.userData.foot.rotation.x = -(hipR + kneeR) * 0.55 + 0.02;
    // sitting: separate knees slightly
    this.legL.rotation.z = -0.015 - sb * 0.06;
    this.legR.rotation.z = 0.015 + sb * 0.06;

    // ---- arms
    const armSwing = amp * (0.85 + rb * 0.25);
    const armIdle = Math.sin(this.t * 1.3) * 0.025 * (1 - mb);
    const elbowBend = -(0.16 + rb * 1.0 * mb + ab * 0.45 + sb * 0.5);
    this.armL.rotation.x = -sw * armSwing * 0.82 + armIdle - 0.03 - sb * 0.35;
    this.armR.rotation.x = sw * armSwing * 0.82 - armIdle - 0.03 - sb * 0.35 + this.wave * 0.25;
    this.armL.rotation.z = -0.065 - rb * 0.05 - ab * 0.35;
    this.armR.rotation.z = 0.065 + rb * 0.05 + ab * 0.35 + this.wave * 1.85;
    this.armL.userData.elbow.rotation.x = elbowBend - ab * 0.15;
    this.armR.userData.elbow.rotation.x = elbowBend - ab * 0.15 - this.wave * 0.7;

    // ---- torso & head subtle motion
    this.torso.rotation.x = rb * 0.07 * mb - sb * 0.05;
    this.torso.rotation.y = -sw * 0.09 * mb * (1 - sb);
    this.torso.rotation.z = sw * 0.015 * mb;
    this.head.rotation.y = this.lookYaw || 0;
    this.head.rotation.x = Math.sin(this.t * 0.9) * 0.015 - rb * 0.04 * mb;
  }
}

// ----------------------------------------------------------------------------- ambient NPCs & runners
function locateOnPolyline(route, s) {
  let total = 0;
  const lens = [];
  for (let i = 0; i < route.length - 1; i++) {
    const L = Math.hypot(route[i + 1][0] - route[i][0], route[i + 1][1] - route[i][1]);
    lens.push(L); total += L;
  }
  let d = ((s % total) + total) % total;
  for (let i = 0; i < lens.length; i++) {
    if (d <= lens[i] || i === lens.length - 1) {
      const t = lens[i] > 0 ? Math.min(1, d / lens[i]) : 0;
      const a = route[i], b = route[i + 1];
      return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, dx: b[0] - a[0], dy: b[1] - a[1] };
    }
    d -= lens[i];
  }
  return { x: route[0][0], y: route[0][1], dx: 1, dy: 0 };
}
function routeLength(route) {
  let total = 0;
  for (let i = 0; i < route.length - 1; i++) total += Math.hypot(route[i + 1][0] - route[i][0], route[i + 1][1] - route[i][1]);
  return total;
}

export class CharacterManager {
  constructor(scene, data) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'characters';
    scene.add(this.group);
    this.npcs = [];
    this.walkers = [];
    this.all = [];
    this.heightAt = null; // 地面高度函数（台基 / 台阶 / 室内地板），由 Game 注入
  }
  _gy(x, y) { return this.heightAt ? this.heightAt(x, y) : 0; }

  addPlayer(outfit) {
    const c = new Character(outfit || {
      jacket: 0x2c5a4e, pants: 0xbfb39d, shoes: 0xece7dc, skin: 0xecc3a2, hair: 0x231b16,
      backpack: 0x2f4258, longHair: false, shorts: false, scarf: 0xd8c49b,
    }, { phase: 0.4 });
    this.group.add(c.root);
    this.player = c;
    this.all.push(c);
    return c;
  }

  addHeroNpc(def) {
    const c = new Character(def.outfit, { phase: Math.random() * 6 });
    c.root.position.set(def.x, this._gy(def.x, def.y), -def.y);
    c.baseHeading = def.facing ?? 0;
    c.root.rotation.y = c.baseHeading;
    c.def = def;
    this.group.add(c.root);
    const npc = { def, char: c, baseHeading: c.baseHeading, talking: false };
    this.npcs.push(npc);
    this.all.push(c);
    return npc;
  }

  addWalkers(defs) {
    for (const d of defs) {
      const c = new Character(d.outfit, { phase: (d.startFrac || 0) * 10, heightScale: d.mode === 'jog' ? 1.02 : 1.0 });
      this.group.add(c.root);
      let w;
      if (d.mode === 'jog' && d.track) {
        w = { def: d, char: c, jog: true, theta: (d.startFrac || 0) * TAU, len: 0, s: 0 };
      } else {
        w = { def: d, char: c, jog: false, s: (d.startFrac || 0) * routeLength(d.route), dir: 1, len: routeLength(d.route) };
      }
      this.walkers.push(w);
      this.all.push(c);
    }
  }

  update(dt, time, playerPos, talkingId = null) {
    const pp = playerPos;
    for (const c of this.all) {
      // breathing/wave decay defaults; player updated by Game
      if (c !== this.player) {
        if (c.wave > 0) c.wave = Math.max(0, c.wave - dt * 1.2);
      }
    }
    // hero NPCs
    for (const n of this.npcs) {
      const c = n.char;
      let target = n.baseHeading;
      if (pp) {
        const dx = pp.x - n.def.x, dz = pp.z + n.def.y; // world z of npc = -def.y
        const dist = Math.hypot(dx, dz);
        if (dist < 7.5) {
          target = Math.atan2(dx, dz);
          if (!n.greeted) { n.greeted = true; c.wave = 1.0; }
        } else if (dist > 9.5) {
          n.greeted = false;
        }
      }
      if (n.talking) target = Math.atan2(pp.x - n.def.x, pp.z + n.def.y);
      c.root.rotation.y = angleLerp(c.root.rotation.y, target, 1 - Math.exp(-4 * dt));
      // head looks slightly toward player when near
      if (pp) {
        const dx = pp.x - n.def.x, dz = pp.z + n.def.y;
        const dist = Math.hypot(dx, dz);
        if (dist < 6) {
          const angTo = Math.atan2(dx, dz);
          const rel = angleDelta(c.root.rotation.y, angTo);
          c.lookYaw = damp(c.lookYaw || 0, clamp(rel, -0.6, 0.6), 5, dt);
        } else c.lookYaw = damp(c.lookYaw || 0, 0, 4, dt);
      }
      c.update(dt, { speed: 0, grounded: true });
    }
    // walkers & joggers
    for (const w of this.walkers) {
      const c = w.char, d = w.def;
      if (w.jog) {
        const tr = d.track;
        const rAvg = (tr.rx + tr.ry) / 2;
        w.theta += (d.speed / rAvg) * tr.dir * dt;
        const x = tr.cx + Math.cos(w.theta) * tr.rx;
        const y = tr.cy + Math.sin(w.theta) * tr.ry;
        const dx = -Math.sin(w.theta) * tr.rx * tr.dir;
        const dy = Math.cos(w.theta) * tr.ry * tr.dir;
        c.root.position.set(x, this._gy(x, y), -y);
        const heading = Math.atan2(dx, -dy);
        c.root.rotation.y = angleLerp(c.root.rotation.y, heading, 1 - Math.exp(-8 * dt));
        c.update(dt, { speed: d.speed, grounded: true });
      } else {
        w.s += d.speed * w.dir * dt;
        if (d.loop) {
          w.s = ((w.s % w.len) + w.len) % w.len;
        } else if (w.s > w.len) { w.s = w.len; w.dir = -1; }
        else if (w.s < 0) { w.s = 0; w.dir = 1; }
        const p = locateOnPolyline(d.route, w.s);
        const dx = p.dx * w.dir, dy = p.dy * w.dir;
        c.root.position.set(p.x, this._gy(p.x, p.y), -p.y);
        const heading = Math.atan2(dx, -dy);
        c.root.rotation.y = angleLerp(c.root.rotation.y, heading, 1 - Math.exp(-6 * dt));
        c.update(dt, { speed: d.speed, grounded: true });
      }
    }
  }
}
