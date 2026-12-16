import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  TAU, makeRng, clamp, roundRect, createCanvas, makeCanvasTexture,
} from './util.js';
import { pointInPolygon, closestPointOnPolygon } from './collision.js';
import {
  makeSignMesh, makeFingerpostTexture, makePillarPlaque, createTextTexture, CN_SERIF, CN_KAI, CN_SANS,
} from './signs.js';
import { buildGlowTexture, buildLightPoolTexture } from './textures.js';

const D2R = Math.PI / 180;

function mergeAll(geos, material, opts = {}) {
  if (!geos.length) return null;
  // unify to non-indexed
  const list = geos.map((g) => {
    if (g.index) { const n = g.toNonIndexed(); g.dispose(); return n; }
    return g;
  });
  const merged = mergeGeometries(list, false);
  for (const g of list) g.dispose();
  if (!merged) return null;
  const mesh = new THREE.Mesh(merged, material);
  mesh.castShadow = opts.cast !== false;
  mesh.receiveShadow = opts.receive !== false;
  if (opts.order !== undefined) mesh.renderOrder = opts.order;
  return mesh;
}

function pushBox(list, w, h, d, x, y, z, ry = 0, rx = 0, rz = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx) g.rotateX(rx);
  if (rz) g.rotateZ(rz);
  if (ry) g.rotateY(ry);
  g.translate(x, y, z);
  list.push(g);
}
function pushCyl(list, rt, rb, h, seg, x, y, z, rx = 0, rz = 0, ry = 0) {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg);
  if (rx) g.rotateX(rx);
  if (rz) g.rotateZ(rz);
  if (ry) g.rotateY(ry);
  g.translate(x, y, z);
  list.push(g);
}

// ============================================================================ lamps
function buildLamps(root, data, ctx) {
  const lamps = [];
  const boundary = data.playBoundary;
  const inside = (x, y) => pointInPolygon(x, y, boundary);
  const buildings = data.buildings.map((b) => b.obb);
  const nearObb = (x, y, o, pad) => {
    const a = o.a * D2R, dx = x - o.x, dy = y - o.y;
    const lx = dx * Math.cos(a) + dy * Math.sin(a), ly = -dx * Math.sin(a) + dy * Math.cos(a);
    return Math.abs(lx) <= o.w / 2 + pad && Math.abs(ly) <= o.d / 2 + pad;
  };
  const tryAdd = (x, y, yaw, opts = {}) => {
    if (lamps.length >= 130) return false;
    const { minDist = 11, check = true } = opts;
    for (const l of lamps) if (Math.hypot(l.x - x, l.y - y) < minDist) return false;
    if (check) {
      if (!inside(x, y)) return false;
      for (const o of buildings) if (nearObb(x, y, o, 1.8)) return false;
      // keep away from water & pitches
      for (const w of data.water) if (pointInPolygon(x, y, w.poly)) return false;
    }
    lamps.push({ x, y, yaw });
    return true;
  };
  // street lamps along named campus roads
  const named = new Set(['校园西路', '校园东路', '春华路', '夏馨路', '秋实路', '成栋路', '知行桥']);
  for (const r of data.roads) {
    if (!named.has(r.name) || r.kind !== 'veh') continue;
    const pts = r.pts;
    let total = 0;
    for (let i = 0; i < pts.length - 1; i++) total += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
    const spacing = 31, count = Math.floor(total / spacing);
    let k = 0;
    for (let s = spacing * 0.35; s < total; s += spacing) {
      // sample
      let d = s, x = pts[0][0], y = pts[0][1], dx = 1, dy = 0;
      for (let i = 0; i < pts.length - 1; i++) {
        const L = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
        if (d <= L) { const t = L > 0 ? d / L : 0; x = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t; y = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t; dx = (pts[i + 1][0] - pts[i][0]) / L; dy = (pts[i + 1][1] - pts[i][1]) / L; break; }
        d -= L;
      }
      const side = k % 2 === 0 ? 1 : -1; k++;
      const nx = dy * side, ny = -dx * side;
      const off = r.w / 2 + 1.35;
      const px = x + nx * off, py = y + ny * off;
      // arm points toward the road centre
      const yaw = Math.atan2(-dy * side, -dx * side) + 0; // local +X direction in map = (cos yaw, sin map?) -> arm toward road
      // our lamp arm extends along local +X. local +X in map coords = (cos(yaw), sin(yaw)); want direction (-nx,-ny) toward road
      const armYaw = Math.atan2(-ny * side, -nx * side); // map angle
      tryAdd(px, py, armYaw);
    }
  }
  // manual elegant lamps around fountain / main axis / library plaza / zhiyuan / museum
  const manual = [
    [15, -72, -2.5], [-8, -62, 2.4], [-44, -60, 0.7], [-22, -24, 0.2], [-58, -32, -0.4],
    [26, -108, -2.8], [-36, -122, 0.4], [-74, -108, -0.2], [56, -112, -3.1],
    [-282, -262, 2.6], [-274, -282, 0.6], [-300, -242, 1.9],
    [-6, -282, -1.2], [16, -300, -2.4], [-12, -344, 1.2], [22, -348, -0.4],
    [-500, -600, 0.4], [-512, -598, 2.8], [-560, -635, -0.9],
    [-58, -258, 0.2], [-230, -318, -0.7], [-232, -162, 0.5], [-156, 40, -2.1],
    [166, -198, 0.2], [152, -210, -0.8], [-446, -448, -0.4], [-444, -470, 2.6],
    [-478, -640, 2.4], [-496, -700, 1.6],
  ];
  for (const [x, y, yaw] of manual) tryAdd(x, y, yaw, { minDist: 8, check: false });

  const poleGeos = [], headGeos = [];
  const haloPositions = [];
  const poolCenters = [];
  lamps.forEach((l) => {
    const x = l.x, z = -l.y, yaw = l.yaw;
    const ca = Math.cos(yaw), sa = Math.sin(yaw);
    const addLocal = (list, geoFn) => {
      const g = geoFn();
      g.rotateY(yaw);
      g.translate(x, 0, z);
      list.push(g);
    };
    // base + pole + arm + cap
    pushCylWorld(poleGeos, 0.2, 0.26, 0.46, 10, x, 0.23, z);
    pushCylWorld(poleGeos, 0.065, 0.1, 4.85, 10, x, 2.88, z);
    pushCylWorld(poleGeos, 0.14, 0.16, 0.14, 10, x, 5.24, z);
    // arm: local X 0.55, y 5.02, z? -> world
    const armGeo = new THREE.BoxGeometry(1.25, 0.075, 0.075);
    armGeo.rotateY(yaw); armGeo.translate(x + 0.52 * ca, 5.02, z - 0.52 * sa);
    poleGeos.push(armGeo);
    // small scroll brace
    const braceGeo = new THREE.BoxGeometry(0.55, 0.05, 0.05);
    braceGeo.rotateZ(-0.55); braceGeo.rotateY(yaw); braceGeo.translate(x + 0.2 * ca, 4.78, z - 0.2 * sa);
    poleGeos.push(braceGeo);
    // lamp cap (local X=1.1)
    const capGeo = new THREE.BoxGeometry(0.72, 0.06, 0.36);
    capGeo.rotateY(yaw); capGeo.translate(x + 1.1 * ca, 5.1, z - 1.1 * sa);
    poleGeos.push(capGeo);
    // emissive lantern
    const lensGeo = new THREE.BoxGeometry(0.56, 0.16, 0.28);
    lensGeo.rotateY(yaw); lensGeo.translate(x + 1.1 * ca, 4.98, z - 1.1 * sa);
    headGeos.push(lensGeo);
    haloPositions.push(x + 1.1 * ca, 4.98, z - 1.1 * sa);
    poolCenters.push([x + 1.0 * ca, 2.6, z - 1.0 * sa]);
  });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x1f322d, roughness: 0.55, metalness: 0.55 });
  const lampHeadMat = new THREE.MeshStandardMaterial({ color: 0xfff1d4, roughness: 0.4, metalness: 0.0, emissive: 0xffc47a, emissiveIntensity: 0.25 });
  const poleMesh = mergeAll(poleGeos, metalMat, { cast: true, receive: false });
  if (poleMesh) root.add(poleMesh);
  const headMesh = mergeAll(headGeos, lampHeadMat, { cast: false, receive: false });
  if (headMesh) root.add(headMesh);
  return { lamps, haloPositions, poolCenters, lampHeadMat };
}
function pushCylWorld(list, rt, rb, h, seg, x, y, z) {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg);
  g.translate(x, y, z);
  list.push(g);
}

// ============================================================================ benches
function buildBenches(root, collision) {
  const defs = [
    [-58, -72, 0.35], [34, -92, -0.5], [-62, -130, 0.25], [44, -130, 2.75], [-14, -172, 0.0], [74, -62, -1.2],
    [-18, -297, 1.1], [20, -300, -1.05], [9, -346, 0.05], [-26, -335, 1.5],
    [-282, -266, -0.7], [-270, -286, 0.55],
    [-520, -584, 0.65], [-505, -606, 0.5],
    [-404, -446, 0.55], [-460, -390, 1.35],
    [-236, -330, 0.7], [-52, -248, -0.9],
    [-584, -648, 0.15], [-628, -652, -0.25],
  ];
  const woodGeos = [], metalGeos = [];
  for (const [x, y, rot] of defs) {
    const wx = x, wz = -y;
    const push = (list, w, h, d, lx, ly, lz) => {
      const g = new THREE.BoxGeometry(w, h, d);
      g.rotateY(rot);
      // local +Z is front; convert local (lx, lz) to world
      const ca = Math.cos(rot), sa = Math.sin(rot);
      const tx = wx + lx * ca + lz * sa;
      const tz = wz - lx * sa + lz * ca;
      g.translate(tx, ly, tz);
      list.push(g);
    };
    // seat slats
    for (const lz of [-0.17, 0, 0.17]) push(woodGeos, 1.85, 0.055, 0.14, 0, 0.455, lz);
    // back slats
    for (const ly of [0.66, 0.84]) push(woodGeos, 1.85, 0.14, 0.05, 0, ly, -0.27);
    // frames
    for (const lx of [-0.82, 0.82]) {
      push(metalGeos, 0.06, 0.45, 0.52, lx, 0.225, 0);
      push(metalGeos, 0.06, 0.05, 0.56, lx, 0.62, -0.02);
      push(metalGeos, 0.06, 0.5, 0.055, lx, 0.7, -0.28);
      push(metalGeos, 0.06, 0.2, 0.055, lx, 0.56, 0.24);
    }
    push(metalGeos, 1.66, 0.05, 0.05, 0, 0.2, 0);
    // collisions
    const ca = Math.cos(rot), sa = Math.sin(rot);
    collision.addCircle(wx - 0.45 * ca, y + 0.45 * sa, 0.42, 'bench');
    collision.addCircle(wx + 0.45 * ca, y - 0.45 * sa, 0.42, 'bench');
  }
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x7a5638, roughness: 0.78, metalness: 0.02 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x252b2c, roughness: 0.5, metalness: 0.5 });
  const wm = mergeAll(woodGeos, woodMat, { cast: true, receive: true });
  if (wm) root.add(wm);
  const mm = mergeAll(metalGeos, metalMat, { cast: true, receive: true });
  if (mm) root.add(mm);
}

// ============================================================================ bollards, bins, bike-ish props
function buildSmallProps(root, collision, gate, ctx) {
  // trash bins
  const bins = [[-42, -64], [28, -104], [-78, -292], [16, -308], [-286, -260], [160, -190], [-452, -444], [-508, -594], [-16, -150], [60, -196]];
  const binBody = [], binTop = [];
  for (const [x, y] of bins) {
    pushCyl(binBody, 0.26, 0.22, 0.78, 12, x, 0.42, -y);
    pushCyl(binTop, 0.3, 0.3, 0.08, 12, x, 0.85, -y);
    pushCyl(binTop, 0.18, 0.18, 0.06, 12, x, 0.92, -y);
  }
  const binMat = new THREE.MeshStandardMaterial({ color: 0x3c4a40, roughness: 0.65, metalness: 0.35 });
  const binMesh = mergeAll(binBody, binMat, { cast: true, receive: true });
  if (binMesh) root.add(binMesh);
  const binTopMesh = mergeAll(binTop, new THREE.MeshStandardMaterial({ color: 0x222a25, roughness: 0.6, metalness: 0.4 }), { cast: true });
  if (binTopMesh) root.add(binTopMesh);

  // stone bollards at the main plaza axis
  const bollards = [];
  for (let i = -3; i <= 3; i++) {
    if (i === 0) continue;
    const lx = i * 1.55;
    // placed across the plaza walkway in front of main building (close to the fountain plaza)
    bollards.push([-34 + lx * 0.9 + 2, -61.5 + lx * 0.44]);
  }
  const bolGeos = [];
  for (const [x, y] of bollards) {
    pushCyl(bolGeos, 0.15, 0.18, 0.62, 10, x, 0.31, -y);
    pushCyl(bolGeos, 0.1, 0.15, 0.1, 10, x, 0.67, -y);
  }
  const bolMesh = mergeAll(bolGeos, ctx.mats.baseStone, { cast: true, receive: true });
  if (bolMesh) root.add(bolMesh);

  // stadium floodlight masts
  const masts = [[-242, -158], [-50, -156], [-246, -292], [-46, -286]];
  const mastGeos = [], panelGeos = [], bulbGeos = [];
  const bulbPositions = [];
  for (const [x, y] of masts) {
    const wx = x, wz = -y;
    pushBox(mastGeos, 0.9, 0.6, 0.9, wx, 0.3, wz);
    pushCylWorld(mastGeos, 0.14, 0.24, 19, 10, wx, 9.5, wz);
    pushBox(mastGeos, 4.6, 0.22, 0.3, wx, 18.4, wz);
    pushBox(mastGeos, 0.22, 1.6, 0.3, wx, 18.0, wz);
    // panel aimed toward track centre (-146,-218)
    const cx = -146, cy = -218;
    const ang = Math.atan2(cx - x, -(cy - y)); // world rotY such that local +Z faces centre? local +Z maps (sin, cos) => atan2(dx, dz)
    const yaw = Math.atan2(cx - wx, -(cy) - wz);
    const dx = Math.cos(yaw), dz = Math.sin(yaw); // local +Z? rotation y maps local Z to (sin, cos). yaw=atan2(dx,dz)
    const py = 18.6;
    for (const ix of [-1.5, -0.5, 0.5, 1.5]) for (const iy of [0, 0.65]) {
      const g = new THREE.BoxGeometry(0.7, 0.4, 0.22);
      g.rotateY(yaw + Math.PI);
      const px = wx + ix * Math.cos(yaw) - iy * 0.1 * Math.sin(yaw) + Math.sin(yaw) * 0.2;
      const pz = wz - ix * Math.sin(yaw) + Math.cos(yaw) * 0.2;
      g.translate(px, py + iy, pz);
      bulbGeos.push(g);
      bulbPositions.push(px, py + iy, pz);
    }
  }
  const mastMat = new THREE.MeshStandardMaterial({ color: 0x4b545a, roughness: 0.6, metalness: 0.5 });
  const mm = mergeAll(mastGeos, mastMat, { cast: true, receive: false });
  if (mm) root.add(mm);
  const floodMat = new THREE.MeshStandardMaterial({ color: 0xfff4dc, roughness: 0.4, emissive: 0xffe2b0, emissiveIntensity: 0.3 });
  const fl = mergeAll(bulbGeos, floodMat, { cast: false, receive: false });
  if (fl) root.add(fl);
  for (const [x, y] of masts) collision.addCircle(x, y, 0.6, 'mast');
  return { floodMat, bulbPositions };
}

// ============================================================================ cars
function carParts(colorHex) {
  const paint = [], glass = [], dark = [], rims = [], head = [], tail = [], plate = [];
  // body
  pushBox(paint, 1.82, 0.5, 4.35, 0, 0.66, 0);
  pushBox(paint, 1.74, 0.2, 1.25, 0, 0.97, 1.45);
  pushBox(paint, 1.74, 0.22, 0.95, 0, 0.98, -1.66);
  pushBox(paint, 1.56, 0.1, 1.95, 0, 1.46, -0.28);
  // A/B/C pillars
  for (const sx of [-1, 1]) {
    pushBox(paint, 0.06, 0.5, 0.1, sx * 0.8, 1.2, 0.62, 0, 0, 0.0);
    pushBox(paint, 0.06, 0.5, 0.1, sx * 0.8, 1.2, -1.2);
    pushBox(paint, 0.2, 0.12, 0.3, sx * 0.98, 1.05, 0.62);
  }
  // glass band
  pushBox(glass, 1.63, 0.46, 1.95, 0, 1.19, -0.28);
  // bumpers, grille, underbody
  pushBox(dark, 1.86, 0.2, 0.25, 0, 0.44, 2.15);
  pushBox(dark, 1.86, 0.2, 0.25, 0, 0.44, -2.15);
  pushBox(dark, 1.5, 0.16, 0.08, 0, 0.62, 2.19);
  pushBox(dark, 1.7, 0.18, 3.7, 0, 0.34, 0);
  // wheels
  for (const sx of [-0.82, 0.82]) for (const sz of [1.36, -1.38]) {
    pushCyl(dark, 0.34, 0.34, 0.25, 14, sx, 0.35, sz, 0, Math.PI / 2);
    pushCyl(rims, 0.19, 0.19, 0.27, 10, sx, 0.35, sz, 0, Math.PI / 2);
  }
  // lights
  for (const sx of [-0.58, 0.58]) {
    pushBox(head, 0.38, 0.13, 0.06, sx, 0.82, 2.18);
    pushBox(tail, 0.42, 0.12, 0.06, sx, 0.85, -2.19);
  }
  // plates (blue)
  pushBox(plate, 0.44, 0.13, 0.03, 0, 0.55, -2.29);
  pushBox(plate, 0.44, 0.13, 0.03, 0, 0.52, 2.29);
  // roof antenna
  pushBox(dark, 0.025, 0.22, 0.025, 0, 1.6, -1.15);
  return { paint, glass, dark, rims, head, tail, plate };
}

function buildCars(root, data, collision, ctx) {
  const shared = {
    glass: new THREE.MeshStandardMaterial({ color: 0x17242f, roughness: 0.08, metalness: 0.75, envMapIntensity: 1.5 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x17191b, roughness: 0.72, metalness: 0.25 }),
    rims: new THREE.MeshStandardMaterial({ color: 0xb9bdc0, roughness: 0.3, metalness: 0.85, envMapIntensity: 1.2 }),
    head: new THREE.MeshStandardMaterial({ color: 0xfff6df, roughness: 0.3, emissive: 0xffe4b0, emissiveIntensity: 0.25 }),
    tail: new THREE.MeshStandardMaterial({ color: 0x8a1f1a, roughness: 0.4, emissive: 0xcc2b20, emissiveIntensity: 0.35 }),
    plate: new THREE.MeshStandardMaterial({ color: 0x2d59a6, roughness: 0.5, metalness: 0.15 }),
  };
  const paintMats = new Map();
  const getPaint = (hex) => {
    if (!paintMats.has(hex)) paintMats.set(hex, new THREE.MeshStandardMaterial({ color: hex, roughness: 0.28, metalness: 0.68, envMapIntensity: 1.25 }));
    return paintMats.get(hex);
  };
  const makeCar = (colorHex, cast = true) => {
    const parts = carParts(colorHex);
    const g = new THREE.Group();
    const add = (geos, mat, castShadow = cast) => {
      const m = mergeAll(geos, mat, { cast: castShadow, receive: false });
      if (m) g.add(m);
    };
    add(parts.paint, getPaint(colorHex), cast);
    add(parts.glass, shared.glass, false);
    add(parts.dark, shared.dark, cast);
    add(parts.rims, shared.rims, false);
    add(parts.head, shared.head, false);
    add(parts.tail, shared.tail, false);
    add(parts.plate, shared.plate, false);
    return g;
  };

  // -------- moving cars
  const sampleRoute = (pts, s) => {
    let total = 0;
    const lens = [];
    for (let i = 0; i < pts.length - 1; i++) { const L = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); lens.push(L); total += L; }
    let d = ((s % total) + total) % total;
    for (let i = 0; i < lens.length; i++) {
      if (d <= lens[i] || i === lens.length - 1) {
        const t = lens[i] > 0 ? Math.min(1, d / lens[i]) : 0;
        const a = pts[i], b = pts[i + 1];
        return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, dx: (b[0] - a[0]) / (lens[i] || 1), dy: (b[1] - a[1]) / (lens[i] || 1), total };
      }
      d -= lens[i];
    }
    return { x: pts[0][0], y: pts[0][1], dx: 1, dy: 0, total };
  };
  const routes = [
    {
      name: 'hexing-south', pts: [[-520, 377], [-424, 330], [-284, 260], [-206, 224], [-71, 158], [39, 104], [150, 50], [318, -33], [430, -95]], y: 0.055,
      cars: [{ s: 80, speed: 10.5, color: '#e2e0db' }, { s: 460, speed: 9.2, color: '#22262b' }, { s: 820, speed: 11.2, color: '#6f747a' }],
    },
    {
      name: 'hexing-north', pts: [[430, -42], [348, 2], [287, 30], [214, 66], [145, 99], [-80, 190], [-178, 255], [-273, 304], [-318, 325], [-470, 400]], y: 0.055,
      cars: [{ s: 120, speed: 9.8, color: '#f0eee9' }, { s: 540, speed: 11.0, color: '#3a2a2c' }, { s: 880, speed: 8.8, color: '#76838f' }],
    },
    {
      name: 'viaduct-north', pts: [[-570, -412], [-587, -419], [-216, 306], [-181, 379], [-130, 470]], y: 10.46,
      cars: [{ s: 60, speed: 11.5, color: '#d9d7d2' }, { s: 520, speed: 12.6, color: '#505a65' }],
    },
    {
      name: 'viaduct-south', pts: [[-130, 480], [-181, 379], [-216, 306], [-587, -419]], y: 10.46,
      cars: [{ s: 220, speed: 12.0, color: '#2f3439' }, { s: 660, speed: 13.2, color: '#7c2a25' }],
    },
  ];
  const moving = [];
  for (const r of routes) {
    const total = sampleRoute(r.pts, 0).total;
    for (const c of r.cars) {
      const g = makeCar(c.color, false);
      root.add(g);
      moving.push({ group: g, route: r, s: c.s % total, speed: c.speed, total });
    }
  }
  // -------- parked cars
  const parkedRoutes = [
    { pts: [[-148, 5], [-174, -48], [-209, -117], [-224, -147], [-237, -182], [-252, -228]], off: 4.25, cars: [[0.28, '#d8d6d0'], [0.52, '#202327'], [0.74, '#6c7278']] },
    { pts: [[-174, -48], [-106, -81], [-60, -102], [-20, -121], [48, -154]], off: 4.15, cars: [[0.22, '#762b26'], [0.46, '#e2e0db'], [0.7, '#2c3b52'], [0.86, '#8e877c']] },
    { pts: [[-90, 119], [-24, 86], [68, 42], [130, 11]], off: 4.15, cars: [[0.32, '#e8e6e1'], [0.62, '#252a2f']] },
    { pts: [[-469, -641], [-483, -680], [-498, -710], [-522, -747]], off: 4.1, cars: [[0.3, '#d9d7d2'], [0.62, '#5f6a76']] },
    { pts: [[74, -101], [48, -154], [33, -184], [-24, -298]], off: 4.2, cars: [[0.2, '#e4e2dd'], [0.42, '#3a3f47'], [0.64, '#7c2a25'], [0.86, '#b8b3a8']] },
  ];
  for (const r of parkedRoutes) {
    for (const [frac, color] of r.cars) {
      const p = sampleRoute(r.pts, frac * sampleRoute(r.pts, 0).total);
      // offset to the right side of travel direction
      const nx = p.dy, ny = -p.dx;
      const x = p.x + nx * r.off, y = p.y + ny * r.off;
      const g = makeCar(color, true);
      g.position.set(x, 0.055, -y);
      // car local +Z = front; align front with route tangent (map dx,dy)
      g.rotation.y = Math.atan2(p.dx, -p.dy);
      root.add(g);
      // collision (two circles along the car length)
      const ca = Math.cos(g.rotation.y), sa = Math.sin(g.rotation.y);
      // local +Z maps to world (sin, cos) -> z = -y
      collision.addCircle(x + sa * 1.1, y - (-ca * 1.1), 1.05, 'car'); // map dy = -world dz
      collision.addCircle(x - sa * 1.1, y + (-ca * 1.1) * -1, 1.05, 'car');
    }
  }
  return { moving, routes, sampleRoute, shared, headMat: shared.head, tailMat: shared.tail };
}

// ============================================================================ campus gate & motto stone & fingerposts
function buildGate(root, ctx) {
  const G = ctx.GATE;
  const yaw = Math.atan2(-54, 110); // fence tangent angle in map coords
  const g = new THREE.Group();
  g.position.set(G.x, 0, -G.y);
  g.rotation.y = yaw;
  const stoneGeos = [], trimGeos = [], metalGeos = [], lanternGeos = [], roofGeos = [];
  // pillars
  for (const sx of [-8.8, 8.8]) {
    pushBox(stoneGeos, 2.3, 8.2, 2.3, sx, 4.1, 0);
    pushBox(stoneGeos, 2.8, 0.55, 2.8, sx, 0.275, 0);
    pushBox(trimGeos, 2.65, 0.45, 2.65, sx, 8.35, 0);
    pushBox(trimGeos, 1.95, 0.35, 1.95, sx, 8.75, 0);
    // side decorative vertical grooves
    for (const dz of [-1.18, 1.18]) for (const dx of [-0.65, 0.65]) {
      pushBox(trimGeos, 0.24, 7.0, 0.12, sx + dx, 4.0, dz);
    }
  }
  // lintel + roofed cap
  pushBox(trimGeos, 19.9, 1.35, 1.5, 0, 8.55, 0);
  pushBox(roofGeos, 20.9, 0.3, 2.3, 0, 9.32, 0);
  pushBox(roofGeos, 20.3, 0.22, 1.7, 0, 9.58, 0);
  // gate leaves (closed)
  pushBox(metalGeos, 15.4, 0.14, 0.12, 0, 4.35, 0);
  pushBox(metalGeos, 15.4, 0.14, 0.12, 0, 0.35, 0);
  pushBox(metalGeos, 15.4, 0.12, 0.12, 0, 2.4, 0);
  for (let x = -7.65; x <= 7.66; x += 0.26) {
    pushBox(metalGeos, 0.052, 4.0, 0.052, x, 2.36, 0.02);
  }
  for (const sx of [-7.7, 0, 7.7]) {
    pushBox(metalGeos, 0.18, 4.35, 0.18, sx, 2.38, 0.02);
    if (sx !== 0) pushBox(metalGeos, 0.28, 0.28, 0.28, sx, 4.6, 0.02);
  }
  // lantern on each pillar (inside pillar top)
  for (const sx of [-8.8, 8.8]) {
    pushBox(metalGeos, 0.08, 1.2, 0.08, sx, 9.7, 0);
    pushBox(metalGeos, 0.85, 0.1, 0.85, sx, 10.36, 0);
    const lg = new THREE.CylinderGeometry(0.27, 0.33, 0.62, 8);
    lg.translate(sx, 10.0, 0);
    lanternGeos.push(lg);
  }
  const mStone = new THREE.MeshStandardMaterial({ color: 0xc9c0af, roughness: 0.86, metalness: 0.02 });
  const mTrim = new THREE.MeshStandardMaterial({ color: 0xded3be, roughness: 0.8, metalness: 0.02 });
  const mMetal = new THREE.MeshStandardMaterial({ color: 0x1c2a36, roughness: 0.48, metalness: 0.6 });
  const lanternMat = new THREE.MeshStandardMaterial({ color: 0xfff0cf, roughness: 0.4, emissive: 0xffc77a, emissiveIntensity: 0.3 });
  const add = (geos, mat) => { const m = mergeAll(geos, mat, { cast: true, receive: true }); if (m) g.add(m); };
  add(stoneGeos, mStone); add(trimGeos, mTrim); add(metalGeos, mMetal);
  add(roofGeos, ctx.mats.roofSlate); add(lanternGeos, lanternMat);
  // signs
  const signMain = makeSignMesh({
    text: '东北林业大学', sub: 'NORTHEAST FORESTRY UNIVERSITY', width: 1500, height: 230,
    color: '#f2d38f', subColor: '#f4e8d0', font: `700 152px ${CN_SERIF}`, subFont: `600 34px ${CN_SANS}`,
    stroke: 'rgba(35,22,10,0.9)', strokeWidth: 10, letterSpacing: 22, subGap: 6,
  }, 13.6, 2.08);
  signMain.position.set(0, 8.62, 0.78);
  g.add(signMain);
  const signMainBack = makeSignMesh({
    text: '东北林业大学', sub: 'NORTHEAST FORESTRY UNIVERSITY', width: 1500, height: 230,
    color: '#f2d38f', subColor: '#f4e8d0', font: `700 152px ${CN_SERIF}`, subFont: `600 34px ${CN_SANS}`,
    stroke: 'rgba(35,22,10,0.9)', strokeWidth: 10, letterSpacing: 22, subGap: 6,
  }, 13.6, 2.08);
  signMainBack.position.set(0, 8.62, -0.78);
  signMainBack.rotation.y = Math.PI;
  g.add(signMainBack);
  // vertical couplets on the campus-facing side
  const plaqueL = makeSignMesh({
    text: '学参天地', width: 180, height: 820, color: '#f3d591', font: `700 116px ${CN_KAI}`, bg: ['#8f3224', '#742217'],
    border: { color: '#d8b36a', w: 7, inset: 8, r: 6 }, vertical: true, letterSpacing: 0, lineHeight: 1.25,
  }, 0.62, 2.86);
  plaqueL.position.set(-8.8, 4.45, 1.17);
  g.add(plaqueL);
  const plaqueR = makeSignMesh({
    text: '德合自然', width: 180, height: 820, color: '#f3d591', font: `700 116px ${CN_KAI}`, bg: ['#8f3224', '#742217'],
    border: { color: '#d8b36a', w: 7, inset: 8, r: 6 }, vertical: true, letterSpacing: 0, lineHeight: 1.25,
  }, 0.62, 2.86);
  plaqueR.position.set(8.8, 4.45, 1.17);
  g.add(plaqueR);
  // outer side simple plaques
  const plaqueOutL = makeSignMesh({
    text: '学参天地', width: 180, height: 820, color: '#f3d591', font: `700 116px ${CN_KAI}`, bg: ['#8f3224', '#742217'],
    border: { color: '#d8b36a', w: 7, inset: 8, r: 6 }, vertical: true, lineHeight: 1.25,
  }, 0.62, 2.86);
  plaqueOutL.position.set(8.8, 4.45, -1.17); plaqueOutL.rotation.y = Math.PI; g.add(plaqueOutL);
  const plaqueOutR = makeSignMesh({
    text: '德合自然', width: 180, height: 820, color: '#f3d591', font: `700 116px ${CN_KAI}`, bg: ['#8f3224', '#742217'],
    border: { color: '#d8b36a', w: 7, inset: 8, r: 6 }, vertical: true, lineHeight: 1.25,
  }, 0.62, 2.86);
  plaqueOutR.position.set(-8.8, 4.45, -1.17); plaqueOutR.rotation.y = Math.PI; g.add(plaqueOutR);
  root.add(g);
  // lantern world positions for halo points
  const lanternWorld = [];
  for (const sx of [-8.8, 8.8]) {
    const lx = sx, lz = 0;
    const ca = Math.cos(yaw), sa = Math.sin(yaw);
    const wx = G.x + lx * ca + lz * sa;
    const wz = -G.y - lx * sa + lz * ca;
    lanternWorld.push(wx, 10.0, wz);
  }
  return { group: g, lanternMat, lanternWorld };
}

function buildMottoStone(root, collision, ctx) {
  const M = { x: -190.1, y: -121.2, rot: 1.22 };
  const g = new THREE.Group();
  g.position.set(M.x, 0, -M.y);
  g.rotation.y = M.rot;
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x8f8a80, roughness: 0.96, metalness: 0.0 });
  const rockDark = new THREE.MeshStandardMaterial({ color: 0x7a756c, roughness: 0.97 });
  // plinth of rough stones
  const base1 = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.3, 1.65), rockDark);
  base1.position.y = 0.15; base1.castShadow = true; base1.receiveShadow = true; g.add(base1);
  const base2 = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.28, 1.35), rockMat);
  base2.position.y = 0.44; base2.castShadow = true; base2.receiveShadow = true; g.add(base2);
  // main boulder
  const rockGeo = new THREE.DodecahedronGeometry(1.15, 2);
  // soften & roughen vertices deterministically
  const pos = rockGeo.attributes.position;
  const rng = makeRng('motto-rock');
  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i), ny = pos.getY(i), nz = pos.getZ(i);
    const k = 1 + (Math.sin(nx * 5.1 + ny * 3.3 + nz * 4.7) * 0.5 + (rng() - 0.5) * 0.5) * 0.055;
    // flatten front face (z>0) a bit for the inscription
    let z = nz * k;
    if (nz > 0.35) z = 0.45 + (nz - 0.35) * 0.22 + (rng() - 0.5) * 0.012;
    pos.setXYZ(i, nx * k * 1.55, ny * k * 1.02, z * 0.95);
  }
  rockGeo.computeVertexNormals();
  const rock = new THREE.Mesh(rockGeo, rockMat);
  rock.position.set(0, 1.28, 0);
  rock.castShadow = true; rock.receiveShadow = true; g.add(rock);
  // small flanking stones
  for (const [sx, s, sz, sc] of [[-2.05, 0.34, 0.25, 0.55], [2.1, 0.3, 0.15, 0.5], [1.85, 0.24, -0.55, 0.4]]) {
    const r = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), rockDark);
    r.position.set(sx, s * 0.7, sz); r.scale.set(sc * 1.3, sc * 0.85, sc); r.rotation.set(0.2, sx, 0.1);
    r.castShadow = true; g.add(r);
  }
  // inscription plane
  const tex = createTextTexture({
    text: '学参天地\n德合自然', width: 900, height: 520, color: '#963424',
    font: `700 168px ${CN_KAI}`, letterSpacing: 22, lineHeight: 1.25,
    shadow: { color: 'rgba(35,20,10,0.55)', blur: 4, y: 3 }, stroke: 'rgba(245,235,215,0.35)', strokeWidth: 4,
  });
  const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.06, roughness: 0.85, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(2.64, 1.52), mat);
  plane.position.set(0, 1.38, 0.645);
  plane.renderOrder = 2;
  g.add(plane);
  // small brass caption
  const capTex = createTextTexture({ text: '校训石 · 二〇〇六年六月', width: 900, height: 140, color: '#3a3227', font: `600 62px ${CN_SANS}`, letterSpacing: 5 });
  const capMat = new THREE.MeshStandardMaterial({ map: capTex, transparent: true, alphaTest: 0.06, roughness: 0.5, metalness: 0.4 });
  const cap = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.3), capMat);
  cap.position.set(0, 0.43, 0.7);
  g.add(cap);
  root.add(g);
  collision.addCircle(M.x, M.y, 1.85, 'motto');
  return { group: g, M, tex };
}

function buildFingerposts(root, collision) {
  const defs = [
    {
      x: 10.5, y: -82.5, entries: [
        { label: '主楼', sub: 'MAIN BUILDING', tx: -19, ty: -39 },
        { label: '图书馆', sub: 'LIBRARY', tx: -308, ty: -270 },
        { label: '体育场', sub: 'STADIUM', tx: -68, ty: -300 },
        { label: '知园', sub: 'ZHIYUAN GARDEN', tx: 2, ty: -310 },
      ],
    },
    {
      x: -280.5, y: -258.5, entries: [
        { label: '图书馆', sub: 'LIBRARY', tx: -308, ty: -270 },
        { label: '丹青楼', sub: 'DANQING', tx: -315, ty: -83 },
        { label: '校训石', sub: 'MOTTO STONE', tx: -188, ty: -122 },
        { label: '森林博物馆', sub: 'FOREST MUSEUM', tx: -543, ty: -611 },
      ],
    },
    {
      x: -472.5, y: -646, entries: [
        { label: '森林博物馆', sub: 'FOREST MUSEUM', tx: -543, ty: -611 },
        { label: '成栋楼', sub: 'CHENGDONG', tx: -587, ty: -700 },
        { label: '红房子', sub: 'RED HOUSE', tx: -425, ty: -461 },
      ],
    },
  ];
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x543b28, roughness: 0.85, metalness: 0.02 });
  for (const d of defs) {
    const g = new THREE.Group();
    g.position.set(d.x, 0, -d.y);
    const poleH = 3.75;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.1, poleH, 8), woodMat);
    pole.position.y = poleH / 2; pole.castShadow = true; g.add(pole);
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), woodMat);
    finial.position.y = poleH + 0.06; g.add(finial);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.22, 10), ctxStoneMat);
    base.position.y = 0.11; g.add(base);
    let h = 3.3;
    for (const e of d.entries) {
      const ang = Math.atan2(e.ty - d.y, e.tx - d.x);
      const tex = makeFingerpostTexture([e.label, e.sub], 'right');
      const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: false, alphaTest: 0.08, roughness: 0.8, metalness: 0.05, side: THREE.DoubleSide, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.12 });
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(2.25, 0.375), mat);
      const ca = Math.cos(ang), sa = Math.sin(ang);
      pl.position.set(ca * 1.25, h, -sa * 1.25);
      pl.rotation.y = ang;
      pl.castShadow = false;
      g.add(pl);
      h -= 0.44;
    }
    root.add(g);
    collision.addCircle(d.x, d.y, 0.3, 'sign');
  }
}
const ctxStoneMat = new THREE.MeshStandardMaterial({ color: 0xa9a294, roughness: 0.9 });

// ============================================================================ main builder
export function buildProps(scene, data, ctx) {
  const { tex, collision, GATE, mats } = ctx;
  const root = new THREE.Group();
  root.name = 'props';
  scene.add(root);

  const lampInfo = buildLamps(root, data, ctx);
  buildBenches(root, collision);
  const small = buildSmallProps(root, collision, GATE, ctx);
  const cars = buildCars(root, data, collision, ctx);
  const gate = buildGate(root, { GATE, mats });
  const motto = buildMottoStone(root, collision, ctx);
  buildFingerposts(root, collision);

  // ---- glow halos (lamps, gate lanterns, floodlights)
  const glowTex = buildGlowTexture();
  const haloPos = [...lampInfo.haloPositions, ...gate.lanternWorld, ...small.bulbPositions];
  const haloGeo = new THREE.BufferGeometry();
  haloGeo.setAttribute('position', new THREE.Float32BufferAttribute(haloPos, 3));
  const haloMat = new THREE.PointsMaterial({
    map: glowTex, size: 3.4, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
    color: 0xffd8a2, sizeAttenuation: true, alphaTest: 0.01,
  });
  const halos = new THREE.Points(haloGeo, haloMat);
  halos.frustumCulled = false;
  halos.renderOrder = 6;
  root.add(halos);

  // ---- warm pools of light on the ground (instanced additive planes)
  const poolTex = buildLightPoolTexture();
  const poolMat = new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffd2a0, toneMapped: true, polygonOffset: true, polygonOffsetFactor: -2 });
  const poolGeo = new THREE.PlaneGeometry(1, 1);
  poolGeo.rotateX(-Math.PI / 2);
  const pools = new THREE.InstancedMesh(poolGeo, poolMat, lampInfo.poolCenters.length + gate.lanternWorld.length / 3);
  const dummy = new THREE.Object3D();
  let pi = 0;
  for (const [x, s, z] of lampInfo.poolCenters) {
    dummy.position.set(x, 0.115, z); dummy.rotation.set(0, 0, 0); dummy.scale.set(s * 2, 1, s * 2); dummy.updateMatrix();
    pools.setMatrixAt(pi++, dummy.matrix);
  }
  for (let i = 0; i < gate.lanternWorld.length; i += 3) {
    dummy.position.set(gate.lanternWorld[i], 0.115, gate.lanternWorld[i + 2]); dummy.scale.set(13, 1, 13); dummy.updateMatrix();
    pools.setMatrixAt(pi++, dummy.matrix);
  }
  pools.count = pi;
  pools.renderOrder = 4;
  pools.frustumCulled = false;
  root.add(pools);

  // ---- update
  const api = {
    root, lampInfo, cars, gate, motto,
    update(dt, time, timeState) {
      const lamp = timeState ? timeState.lamp : 0;
      lampInfo.lampHeadMat.emissiveIntensity = 0.15 + lamp * 4.2;
      gate.lanternMat.emissiveIntensity = 0.2 + lamp * 3.8;
      small.floodMat.emissiveIntensity = 0.2 + lamp * 4.5;
      haloMat.opacity = lamp * 0.78;
      poolMat.opacity = lamp * 0.32;
      cars.headMat.emissiveIntensity = 0.25 + lamp * 3.2;
      cars.tailMat.emissiveIntensity = 0.4 + lamp * 2.4;
      // moving cars
      for (const m of cars.moving) {
        m.s += m.speed * dt;
        const p = cars.sampleRoute(m.route.pts, m.s);
        m.group.position.set(p.x, m.route.y, -p.y);
        // car +Z front along tangent
        const yaw = Math.atan2(p.dx, -p.dy);
        m.group.rotation.y = yaw;
      }
    },
  };
  return api;
}
