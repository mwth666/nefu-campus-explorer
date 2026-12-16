import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  TAU, ribbonGeometry, polygonGeometry, makeRng, clamp,
} from './util.js';

// ----------------------------------------------------------------------------- geometry helpers
function pushBox(list, w, h, d, x, y, z, rotY = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  const m = new THREE.Matrix4().makeRotationY(rotY);
  m.setPosition(x, y, z);
  g.applyMatrix4(m);
  list.push(g);
}

function convexHull(pts) {
  const p = pts.map((q) => [q[0], q[1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length <= 2) return p;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [];
  for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  const up = [];
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  lo.pop(); up.pop();
  return lo.concat(up);
}

function obbFromPoly(poly) {
  const h = convexHull(poly);
  const n = h.length;
  if (n < 3) return { cx: poly[0][0], cy: poly[0][1], w: 1, d: 1, ang: 0 };
  let best = null;
  for (let i = 0; i < n; i++) {
    const a = h[i], b = h[(i + 1) % n];
    const ex = b[0] - a[0], ey = b[1] - a[1];
    const L = Math.hypot(ex, ey);
    if (L < 1e-6) continue;
    const ux = ex / L, uy = ey / L, vx = -uy, vy = ux;
    let umin = Infinity, umax = -Infinity, vmin = Infinity, vmax = -Infinity;
    for (const q of h) {
      const u = q[0] * ux + q[1] * uy, v = q[0] * vx + q[1] * vy;
      if (u < umin) umin = u; if (u > umax) umax = u; if (v < vmin) vmin = v; if (v > vmax) vmax = v;
    }
    const area = (umax - umin) * (vmax - vmin);
    if (!best || area < best.area) best = { area, ux, uy, umin, umax, vmin, vmax };
  }
  const { ux, uy, umin, umax, vmin, vmax } = best;
  const vx = -uy, vy = ux;
  const cu = (umin + umax) / 2, cv = (vmin + vmax) / 2;
  const cx = cu * ux + cv * vx, cy = cu * uy + cv * vy;
  let w = umax - umin, d = vmax - vmin;
  let ang = Math.atan2(uy, ux);
  if (d > w) { const t = w; w = d; d = t; ang += Math.PI / 2; }
  return { cx, cy, w, d, ang };
}

function offsetPolyline(pts, d) {
  const n = pts.length;
  const out = [];
  for (let i = 0; i < n; i++) {
    const prev = i > 0 ? pts[i - 1] : null;
    const next = i < n - 1 ? pts[i + 1] : null;
    let n1 = null, n2 = null;
    if (prev) {
      const dx = pts[i][0] - prev[0], dy = pts[i][1] - prev[1], l = Math.hypot(dx, dy) || 1;
      n1 = [-dy / l, dx / l];
    }
    if (next) {
      const dx = next[0] - pts[i][0], dy = next[1] - pts[i][1], l = Math.hypot(dx, dy) || 1;
      n2 = [-dy / l, dx / l];
    }
    if (!n1) n1 = n2; if (!n2) n2 = n1;
    let nx = n1[0] + n2[0], ny = n1[1] + n2[1];
    const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
    const dot = nx * n1[0] + ny * n1[1];
    const miter = Math.min(1.8, 1 / Math.max(0.45, dot));
    out.push([pts[i][0] + nx * d * miter, pts[i][1] + ny * d * miter]);
  }
  return out;
}

function samplePolyline(pts, spacing) {
  const out = [];
  let carry = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const L = Math.hypot(dx, dy);
    if (L < 1e-4) continue;
    let s = spacing - carry;
    while (s <= L) {
      out.push([a[0] + (dx * s) / L, a[1] + (dy * s) / L, Math.atan2(dy, dx)]);
      s += spacing;
    }
    carry = (carry + L) % spacing;
  }
  return out;
}

function dashedPolyline(pts, period, dash) {
  // 按全局里程与每个虚线区间的交集来切分：步长恒为正，不会因浮点误差卡死
  const out = [];
  let dist = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const L = Math.hypot(dx, dy);
    if (L < 1e-4) continue;
    const g0 = dist, g1 = dist + L;
    let k = Math.max(0, Math.floor(g0 / period));
    for (; k * period < g1; k++) {
      const s0 = Math.max(g0, k * period);
      const s1 = Math.min(g1, k * period + dash);
      if (s1 - s0 > 0.35) {
        const t0 = (s0 - g0) / L, t1 = (s1 - g0) / L;
        out.push([[a[0] + dx * t0, a[1] + dy * t0], [a[0] + dx * t1, a[1] + dy * t1]]);
      }
    }
    dist = g1;
  }
  return out;
}

/** merge list of BufferGeometries, disposing sources */
function mergeAll(list) {
  if (!list.length) return null;
  const merged = mergeGeometries(list, false);
  for (const g of list) g.dispose();
  return merged;
}

function setUsefulGeometry(mesh) {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// ----------------------------------------------------------------------------- terrain builder
export function buildTerrain(scene, data, tex, collision, opts = {}) {
  const root = new THREE.Group();
  root.name = 'terrain';
  scene.add(root);

  const rng = makeRng('terrain-v3');
  const GATE = { x: -22, y: 118.6 };
  const FENCE_GAP = 9.6;

  // ===== materials
  const baseMat = new THREE.MeshStandardMaterial({ map: tex.grass, color: 0xdde5d2, roughness: 1.0, metalness: 0 });
  baseMat.map = tex.grass.clone();
  baseMat.map.repeat.set(280, 280);
  baseMat.map.needsUpdate = true;

  const mkMat = (map, color = 0xffffff, extra = {}) => new THREE.MeshStandardMaterial({ map, color, roughness: 0.95, metalness: 0, ...extra });
  const matLawn = mkMat(tex.grass, 0xf2f6e6);
  const matGrass = mkMat(tex.grass, 0xffffff);
  const matWood = mkMat(tex.grass, 0xb2c3a0);
  const matAsphalt = mkMat(tex.asphalt, 0xffffff);
  const matPaving = mkMat(tex.paving, 0xf2efe8);
  const matWarm = mkMat(tex.pavingWarm, 0xffffff);
  const matPlaza = mkMat(tex.plaza, 0xffffff);
  const matTrack = mkMat(tex.track, 0xffffff);
  const matTurf = mkMat(tex.turf, 0xf2f7e2);
  const matConcrete = new THREE.MeshStandardMaterial({ color: 0xb3ada1, roughness: 0.9, metalness: 0.02 });
  const matConcreteDark = new THREE.MeshStandardMaterial({ color: 0x8f8b83, roughness: 0.92, metalness: 0.02 });
  const matFenceMetal = new THREE.MeshStandardMaterial({ color: 0x1f2f2a, roughness: 0.55, metalness: 0.55 });
  const matFenceStone = new THREE.MeshStandardMaterial({ color: 0xb8b1a2, roughness: 0.92, metalness: 0.02 });

  const matCourt = {
    basketball: new THREE.MeshStandardMaterial({ color: 0x3b6c88, roughness: 0.9, metalness: 0.02 }),
    tennis: new THREE.MeshStandardMaterial({ color: 0x3e7767, roughness: 0.9, metalness: 0.02 }),
    volleyball: new THREE.MeshStandardMaterial({ color: 0xb87a54, roughness: 0.92, metalness: 0.02 }),
    generic: new THREE.MeshStandardMaterial({ color: 0x7f6a56, roughness: 0.92, metalness: 0.02 }),
  };
  const matLines = new THREE.MeshStandardMaterial({ color: 0xf3f0e6, roughness: 0.75, metalness: 0.0, emissive: 0x222222, emissiveIntensity: 0.15 });
  const matYellowPaint = new THREE.MeshStandardMaterial({ color: 0xe7b93b, roughness: 0.8, metalness: 0.0 });

  // ===== base plane
  const base = new THREE.Mesh(new THREE.PlaneGeometry(3400, 3400), baseMat);
  base.rotation.x = -Math.PI / 2;
  base.position.y = -0.09;
  base.receiveShadow = true;
  root.add(base);

  // ===== green polygons
  const greenGroups = { wood: [], grass: [], lawn: [], meadow: [] };
  for (const gr of data.greens) {
    const geo = polygonGeometry(gr.poly, gr.kind === 'wood' ? 0.016 : 0.022, 1 / 9.5);
    if (!geo) continue;
    const k = gr.kind === 'wood' ? 'wood' : gr.kind === 'lawn' ? 'lawn' : gr.kind === 'meadow' ? 'meadow' : 'grass';
    greenGroups[k].push(geo);
  }
  for (const [k, geos] of Object.entries(greenGroups)) {
    const merged = mergeAll(geos);
    if (!merged) continue;
    const mat = k === 'wood' ? matWood : k === 'lawn' ? matLawn : k === 'meadow' ? matGrass : matGrass;
    const m = new THREE.Mesh(merged, mat);
    m.receiveShadow = true;
    root.add(m);
  }

  // ===== roads and paths
  const roadLayers = {
    asphalt: { geos: [], mat: matAsphalt, y: 0.045, uv: 1 / 6.5 },
    paving: { geos: [], mat: matPaving, y: 0.06, uv: 1 / 3.2 },
    warm: { geos: [], mat: matWarm, y: 0.068, uv: 1 / 3.2 },
    plaza: { geos: [], mat: matPlaza, y: 0.052, uv: 1 / 3.2 },
  };
  const whiteLines = []; // {pts, width} map coords
  const yellowLines = [];
  const elevatedRoads = [];
  const bridgeRailGeos = [];
  const buildingsForCheck = data.buildings;

  const campusMainNames = new Set(['校园西路', '校园东路', '夏馨路', '春华路', '秋实路', '成栋路', '知行桥', '桃李桥']);
  for (const r of data.roads) {
    const pts = r.pts;
    if (pts.length < 2) continue;
    if (r.el >= 2) { elevatedRoads.push(r); continue; }
    if (r.el === 1) { elevatedRoads.push(r); continue; }
    if (r.kind === 'veh') {
      let width = r.w;
      if (r.hw === 'service') width = 4.8;
      if (r.hw === 'residential') width = campusMainNames.has(r.name) ? 7.2 : 6.6;
      if (r.name === '知行桥') width = 6.4;
      const g = ribbonGeometry(pts, width, 0.045, false, 1 / 6.5);
      if (g) roadLayers.asphalt.geos.push(g);
      // lane paint for bigger roads on the ground
      if (['trunk', 'primary', 'secondary', 'tertiary'].includes(r.hw) && r.w >= 8) {
        // dashed centre line
        for (const seg of dashedPolyline(pts, 9.0, 3.2)) whiteLines.push({ pts: seg, w: 0.16 });
        if (r.w >= 12) {
          for (const side of [-1, 1]) {
            const edge = offsetPolyline(pts, side * (width / 2 - 0.55));
            whiteLines.push({ pts: edge, w: 0.15 });
          }
        }
      }
      if (r.name === '知行桥') {
        // stone balustrades on both sides
        for (const side of [-1, 1]) {
          const edge = offsetPolyline(pts, side * (width / 2 - 0.15));
          for (let i = 0; i < edge.length - 1; i++) {
            const a = edge[i], b = edge[i + 1];
            const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
            const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
            const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
            pushBox(bridgeRailGeos, L + 0.2, 0.95, 0.34, mx, 0.48, -my, ang);
            pushBox(bridgeRailGeos, L + 0.3, 0.14, 0.48, mx, 1.0, -my, ang);
          }
        }
      }
    } else if (r.hw === 'pedestrian') {
      const width = r.w + (r.name === '春华路' ? 1.2 : 0.4);
      const g = ribbonGeometry(pts, width, 0.06, false, 1 / 3.2);
      if (g) roadLayers.warm.geos.push(g);
    } else if (r.hw === 'steps') {
      const g = ribbonGeometry(pts, Math.max(3.2, r.w), 0.066, false, 1 / 3.2);
      if (g) roadLayers.warm.geos.push(g);
    } else {
      const width = r.hw === 'footway' ? 2.9 : 2.6;
      const matKey = (r.name === '桃李桥' || r.name === '') ? 'paving' : 'paving';
      const g = ribbonGeometry(pts, width, 0.062, false, 1 / 3.2);
      if (g) roadLayers[matKey].geos.push(g);
    }
  }
  // an elegant paved plaza in front of the main building + around fountain
  const plazaPolys = [
    { c: [-34, -46], rx: 17, ry: 15, y: 0.058 },
    { c: [-20, -34], rx: 23, ry: 9, rot: 0.46, y: 0.0585 },
  ];
  for (const p of plazaPolys) {
    const poly = [];
    const rot = p.rot || 0;
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * TAU;
      const x = p.rx * Math.cos(a), y = p.ry * Math.sin(a);
      poly.push([p.c[0] + x * Math.cos(rot) - y * Math.sin(rot), p.c[1] + x * Math.sin(rot) + y * Math.cos(rot)]);
    }
    const g = polygonGeometry(poly, p.y, 1 / 3.2);
    if (g) roadLayers.plaza.geos.push(g);
  }

  for (const layer of Object.values(roadLayers)) {
    if (layer === roadLayers.plaza) continue; // merged later together with the Taiji plaza
    const merged = mergeAll(layer.geos);
    if (!merged) continue;
    const m = new THREE.Mesh(merged, layer.mat);
    m.receiveShadow = true;
    root.add(m);
  }

  // ===== elevated viaduct (文昌高架桥)
  const deckGeos = [];
  const pierGeos = [];
  const barrierGeos = [];
  const elevLineGeos = [];
  for (const r of elevatedRoads) {
    const pts = r.pts;
    const deckW = r.hw === 'trunk' ? 9.6 : 7.6;
    const deckY = r.el >= 2 ? 10.4 : 8.2;
    const g = ribbonGeometry(pts, deckW, deckY, false, 1 / 6.5);
    if (g) deckGeos.push(g);
    // parapets
    for (const side of [-1, 1]) {
      const edge = offsetPolyline(pts, side * (deckW / 2 - 0.25));
      const pg = ribbonGeometry(edge, 0.55, deckY + 0.62, false, 1 / 2);
      if (pg) barrierGeos.push(pg);
      // barrier wall (vertical-ish) as tall ribbon lying at edge slightly above
      const bg = ribbonGeometry(edge, 0.3, deckY + 1.25, false, 1 / 2);
      if (bg) barrierGeos.push(bg);
    }
    // pillars
    const samples = samplePolyline(pts, 31);
    for (const s of samples) {
      const w = 2.5, d = 2.2;
      pushBox(pierGeos, w, deckY - 0.8, d, s[0], (deckY - 0.8) / 2 - 0.05, -s[1], s[2]);
      pushBox(pierGeos, deckW * 0.82, 1.0, 2.4, s[0], deckY - 0.55, -s[1], s[2]);
    }
    // lane line on deck
    for (const side of [-1, 1]) {
      const edge = offsetPolyline(pts, side * (deckW * 0.25));
      // dashed simplified: white continuous thin line
      const lg = ribbonGeometry(edge, 0.16, deckY + 0.03, false, 1);
      if (lg) elevLineGeos.push(lg);
    }
  }
  if (deckGeos.length) {
    const m = new THREE.Mesh(mergeAll(deckGeos), matAsphalt);
    m.castShadow = true; m.receiveShadow = true; root.add(m);
  }
  if (pierGeos.length) {
    const m = new THREE.Mesh(mergeAll(pierGeos), matConcrete);
    m.castShadow = true; m.receiveShadow = true; root.add(m);
  }
  if (barrierGeos.length) {
    const m = new THREE.Mesh(mergeAll(barrierGeos), matConcreteDark);
    m.castShadow = true; m.receiveShadow = true; root.add(m);
  }
  if (elevLineGeos.length) {
    const m = new THREE.Mesh(mergeAll(elevLineGeos), matLines);
    m.receiveShadow = true; root.add(m);
  }

  // ===== sports fields
  const skipIds = new Set([1328569154]);
  const sports = data.sports.filter((s) => !skipIds.has(s.id));
  const courtGeos = { basketball: [], tennis: [], volleyball: [], generic: [] };
  const turfs = [];
  const tracks = [];
  const lineGeos = [];
  const goalGeos = [];

  const toMap = (o, u, v) => [o.cx + o.ux * u - o.uy * v, o.cy + o.uy * u + o.ux * v];
  const addLinePts = (pts, w = 0.12, closed = false) => {
    if (closed) pts = pts.concat([pts[0]]);
    const g = ribbonGeometry(pts, w, 0.092, false, 1);
    if (g) lineGeos.push(g);
  };
  const rectPts = (o, u0, v0, u1, v1) => [toMap(o, u0, v0), toMap(o, u1, v0), toMap(o, u1, v1), toMap(o, u0, v1)];
  const addCircleLine = (o, cu, cv, r, w = 0.12, seg = 28, a0 = 0, a1 = TAU) => {
    const pts = [];
    for (let i = 0; i <= seg; i++) {
      const a = a0 + ((a1 - a0) * i) / seg;
      pts.push(toMap(o, cu + Math.cos(a) * r, cv + Math.sin(a) * r));
    }
    addLinePts(pts, w);
  };
  const addGoal = (o, u, side, goalW = 7.32, goalH = 2.44, goalD = 1.8) => {
    const c = toMap(o, u, 0);
    const dirAng = Math.atan2(o.ux, o.uy); // orientation of v axis? we need rotation for box aligned with o.ux
    const ang = o.ang || Math.atan2(o.uy, o.ux);
    // posts
    for (const s of [-1, 1]) {
      const p = toMap(o, u, (s * goalW) / 2);
      pushBox(goalGeos, 0.14, goalH, 0.14, p[0], goalH / 2, -p[1], ang);
    }
    // crossbar
    const p = toMap(o, u, 0);
    pushBox(goalGeos, 0.14, 0.14, goalW, p[0], goalH, -p[1], ang);
    // depth bars (back)
    const back = toMap(o, u + side * goalD, 0);
    pushBox(goalGeos, 0.1, 0.1, goalW, back[0], goalH - 0.05, -back[1], ang);
  };

  for (const s of sports) {
    const cx = s.c[0], cy = s.c[1];
    const ob = makeObb(s.poly);
    const o = { ...ob, ux: Math.cos(ob.ang), uy: Math.sin(ob.ang) };
    const isTrack = s.leisure === 'stadium' || s.name.includes('体育场') || s.name.includes('田径');
    const isTaiji = s.name.includes('太极');
    const sport = (s.sport || '').split(';')[0].trim();

    if (isTrack) {
      // running track surface
      const g = polygonGeometry(s.poly, 0.07, 1 / 4.2);
      if (g) tracks.push(g);
      // lane lines by shrinking the oval around its centroid
      for (const k of [0.994, 0.981, 0.968, 0.955, 0.942, 0.929, 0.916]) {
        const ring = s.poly.map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k]);
        addLinePts(ring, 0.125, true);
      }
      continue;
    }
    if (isTaiji) {
      // paved taiji plaza with concentric rings
      const g = polygonGeometry(s.poly, 0.064, 1 / 3.2);
      if (g) roadLayers.plaza.geos.push(g);
      const rr = Math.min(o.w, o.d) * 0.42;
      for (const k of [0.5, 1.0]) {
        const pts = [];
        for (let i = 0; i < 28; i++) { const a = (i / 28) * TAU; pts.push(toMap(o, Math.cos(a) * rr * k, Math.sin(a) * rr * k)); }
        addLinePts(pts, 0.12, true);
      }
      continue;
    }
    const hw = o.w / 2, hd = o.d / 2;
    const area = o.w * o.d;
    if (area < 60) continue;
    if (sport === 'soccer') {
      const g = polygonGeometry(s.poly, 0.07, 1 / 14.0);
      if (g) turfs.push(g);
      const b = Math.min(2.2, hw * 0.06, hd * 0.08);
      const W = hw - b, D = hd - b;
      addLinePts(rectPts(o, -W, -D, W, D), 0.14, true);
      addLinePts([toMap(o, 0, -D), toMap(o, 0, D)], 0.14);
      addCircleLine(o, 0, 0, Math.min(W, D) * 0.2, 0.14);
      addCircleLine(o, 0, 0, 0.35, 0.16, 10);
      for (const sgn of [-1, 1]) {
        const pbD = Math.min(16.5, W * 0.17), pbW = Math.min(20.16, D * 0.62);
        addLinePts(rectPts(o, sgn > 0 ? W - pbD : -W, -pbW, sgn > 0 ? W : -W + pbD, pbW), 0.14, true);
        const gbD = Math.min(5.5, W * 0.075), gbW = Math.min(9.16, D * 0.34);
        addLinePts(rectPts(o, sgn > 0 ? W - gbD : -W, -gbW, sgn > 0 ? W : -W + gbD, gbW), 0.14, true);
        addCircleLine(o, sgn * (W - Math.min(11, W * 0.14)), 0, 0.3, 0.14, 8);
        addGoal(o, sgn * (W + 0.6), sgn, Math.min(7.32, D * 0.45), Math.min(2.44, o.w * 0.035), 1.8);
      }
    } else if (sport === 'basketball') {
      const g = polygonGeometry(s.poly, 0.072, 1 / 4.2);
      if (g) courtGeos.basketball.push(g);
      const b = Math.min(0.9, hw * 0.08, hd * 0.08);
      const W = hw - b, D = hd - b;
      addLinePts(rectPts(o, -W, -D, W, D), 0.09, true);
      addLinePts([toMap(o, 0, -D), toMap(o, 0, D)], 0.09);
      addCircleLine(o, 0, 0, Math.min(W, D) * 0.18, 0.09);
      for (const sgn of [-1, 1]) {
        const keyD = Math.min(5.8, W * 0.32), keyW = Math.min(2.45, D * 0.3);
        addLinePts(rectPts(o, sgn > 0 ? W - keyD : -W, -keyW, sgn > 0 ? W : -W + keyD, keyW), 0.09, true);
        addCircleLine(o, sgn * (W - keyD), 0, Math.min(1.8, D * 0.22), 0.09);
        const r3 = Math.min(6.2, D * 0.66);
        const cu = sgn * (W - 1.6);
        const base = sgn > 0 ? Math.PI : 0;
        addCircleLine(o, cu, 0, r3, 0.09, 22, base - 1.15, base + 1.15);
      }
    } else if (sport === 'tennis') {
      const g = polygonGeometry(s.poly, 0.072, 1 / 4.2);
      if (g) courtGeos.tennis.push(g);
      const bW = Math.min(1.8, hw * 0.08), bD = Math.min(1.8, hd * 0.12);
      const W = hw - bW, D = hd - bD;
      addLinePts(rectPts(o, -W, -D, W, D), 0.09, true);
      addLinePts(rectPts(o, -W, -D * 0.72, W, D * 0.72), 0.08, true);
      addLinePts([toMap(o, 0, -D), toMap(o, 0, D)], 0.12);
      for (const sgn of [-1, 1]) {
        addLinePts([toMap(o, sgn * W * 0.42, -D * 0.72), toMap(o, sgn * W * 0.42, D * 0.72)], 0.08);
      }
      addLinePts([toMap(o, -W * 0.42, 0), toMap(o, W * 0.42, 0)], 0.08);
    } else if (sport === 'volleyball') {
      const g = polygonGeometry(s.poly, 0.072, 1 / 4.2);
      if (g) courtGeos.volleyball.push(g);
      const b = Math.min(1.2, hw * 0.1, hd * 0.1);
      const W = hw - b, D = hd - b;
      addLinePts(rectPts(o, -W, -D, W, D), 0.09, true);
      addLinePts([toMap(o, 0, -D), toMap(o, 0, D)], 0.1);
      for (const sgn of [-1, 1]) addLinePts([toMap(o, sgn * W * 0.34, -D), toMap(o, sgn * W * 0.34, D)], 0.08);
    } else {
      // generic small court
      const g = polygonGeometry(s.poly, 0.072, 1 / 4.2);
      if (g) courtGeos.generic.push(g);
    }
  }
  // floor layers added later (plaza polygons from taiji) — merge again to include them
  {
    const mergedPlaza = mergeAll(roadLayers.plaza.geos);
    if (mergedPlaza) { const m = new THREE.Mesh(mergedPlaza, matPlaza); m.receiveShadow = true; root.add(m); }
  }
  if (tracks.length) { const m = new THREE.Mesh(mergeAll(tracks), matTrack); m.receiveShadow = true; root.add(m); }
  if (turfs.length) { const m = new THREE.Mesh(mergeAll(turfs), matTurf); m.receiveShadow = true; root.add(m); }
  for (const [k, list] of Object.entries(courtGeos)) {
    if (!list.length) continue;
    const m = new THREE.Mesh(mergeAll(list), matCourt[k]);
    m.receiveShadow = true; root.add(m);
  }
  if (goalGeos.length) {
    const m = new THREE.Mesh(mergeAll(goalGeos), new THREE.MeshStandardMaterial({ color: 0xf1f0ea, roughness: 0.5, metalness: 0.25 }));
    m.castShadow = true; root.add(m);
  }

  // ===== white road markings helper (uses map coords)
  function lineMeshFromDefs(defs, y, mat, widthScale = 1, dashless = false) {
    const geos = [];
    for (const d of defs) {
      if (!d.pts || d.pts.length < 2) continue;
      const g = ribbonGeometry(d.pts, (d.w || 0.15) * widthScale, y, false, 1);
      if (g) geos.push(g);
    }
    if (!geos.length) return null;
    const m = new THREE.Mesh(mergeAll(geos), mat);
    m.receiveShadow = true;
    return m;
  }
  // dashes for roads were stored as separate two-point segments; each is drawn as its own ribbon (fine)
  const matWhitePaint = new THREE.MeshStandardMaterial({ color: 0xe9e6db, roughness: 0.8, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const groundLines = lineMeshFromDefs(whiteLines, 0.079, matWhitePaint, 1);
  if (groundLines) root.add(groundLines);
  if (lineGeos.length) {
    const merged = mergeAll(lineGeos);
    const m = new THREE.Mesh(merged, matLines);
    m.receiveShadow = true; root.add(m);
  }
  if (bridgeRailGeos.length) {
    const m = new THREE.Mesh(mergeAll(bridgeRailGeos), matFenceStone);
    m.castShadow = true; m.receiveShadow = true; root.add(m);
  }

  // ===== canal / water
  const waterNormal = tex.waterNormal;
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x25545a, roughness: 0.12, metalness: 0.35, transparent: true, opacity: 0.93,
    normalMap: waterNormal, normalScale: new THREE.Vector2(0.5, 0.5), envMapIntensity: 1.6,
  });
  for (const w of data.water) {
    const g = polygonGeometry(w.poly, -0.55, 1 / 9);
    if (!g) continue;
    const m = new THREE.Mesh(g, waterMat);
    m.receiveShadow = true;
    root.add(m);
    // stone coping around the canal edge (slightly raised ribbon)
    const cop = ribbonGeometry(w.poly, 1.0, 0.05, true, 1 / 2.0);
    if (cop) {
      const cm = new THREE.Mesh(cop, matConcrete);
      cm.receiveShadow = true;
      root.add(cm);
    }
    // inner bank wall, a slightly lower dark ribbon gives depth
    const inner = w.poly.map(([x, y]) => [w.poly[0][0] + (x - w.poly[0][0]) * 0.985, w.poly[0][1] + (y - w.poly[0][1]) * 0.985]);
    const wall = ribbonGeometry(inner, 1.6, -0.35, true, 1 / 2.0);
    if (wall) {
      const wm = new THREE.Mesh(wall, new THREE.MeshStandardMaterial({ color: 0x4e4a42, roughness: 0.95 }));
      root.add(wm);
    }
  }

  // ===== boundary fence
  const barGeos = [];
  const railGeos = [];
  const postGeos = [];
  const capGeos = [];
  const B = data.playBoundary;
  const n = B.length;
  let perim = 0;
  for (let i = 0; i < n; i++) {
    const a = B[i], b = B[(i + 1) % n];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const L = Math.hypot(dx, dy);
    const ux = dx / L, uy = dy / L;
    const ang = Math.atan2(dy, dx);
    perim += L;
    // bars
    for (let s = 0.21; s < L; s += 0.44) {
      const x = a[0] + ux * s, y = a[1] + uy * s;
      if (Math.hypot(x - GATE.x, y - GATE.y) < FENCE_GAP) continue;
      pushBox(barGeos, 0.045, 1.5, 0.045, x, 0.86, -y, ang);
    }
    // stone posts every 11.5m
    const nPosts = Math.max(1, Math.round(L / 11.5));
    for (let k = 0; k <= nPosts; k++) {
      const s = (k / nPosts) * L;
      const x = a[0] + ux * s, y = a[1] + uy * s;
      if (Math.hypot(x - GATE.x, y - GATE.y) < FENCE_GAP - 0.3) continue;
      pushBox(postGeos, 0.56, 2.0, 0.56, x, 1.0, -y, ang);
      pushBox(capGeos, 0.7, 0.14, 0.7, x, 2.07, -y, ang);
    }
    // rails broken into runs so the gate gap stays clear
    let runStart = null, runLen = 0;
    const flush = (endS) => {
      if (runStart !== null && endS - runStart > 0.6) {
        const mid = (runStart + endS) / 2;
        const mx = a[0] + ux * mid, my = a[1] + uy * mid;
        const len = endS - runStart;
        for (const yy of [0.22, 1.52]) pushBox(railGeos, len, 0.075, 0.085, mx, yy, -my, ang);
        // spear tips on top rail every 1.32m
        for (let s = runStart + 0.3; s < endS; s += 1.32) {
          const px = a[0] + ux * s, py = a[1] + uy * s;
          pushBox(barGeos, 0.09, 0.18, 0.035, px, 1.66, -py, ang + Math.PI / 4);
        }
      }
      runStart = null; runLen = 0;
    };
    for (let s = 0; s < L; s += 0.5) {
      const x = a[0] + ux * s, y = a[1] + uy * s;
      const inGap = Math.hypot(x - GATE.x, y - GATE.y) < FENCE_GAP;
      if (!inGap) {
        if (runStart === null) { runStart = s; runLen = 0; }
      } else {
        flush(s);
      }
    }
    flush(L);
  }
  if (barGeos.length) { const m = new THREE.Mesh(mergeAll(barGeos), matFenceMetal); m.castShadow = true; root.add(m); }
  if (railGeos.length) { const m = new THREE.Mesh(mergeAll(railGeos), matFenceMetal); m.castShadow = true; root.add(m); }
  if (postGeos.length) { const m = new THREE.Mesh(mergeAll(postGeos), matFenceStone); m.castShadow = true; m.receiveShadow = true; root.add(m); }
  if (capGeos.length) { const m = new THREE.Mesh(mergeAll(capGeos), matConcrete); m.castShadow = true; root.add(m); }

  // ===== fountain (main building lawn)
  const fData = data.fountains[0];
  const fountain = { center: [fData.x, fData.y], radius: 6.35 };
  if (fData) {
    const f = new THREE.Group();
    f.position.set(fData.x, 0, -fData.y);
    const stone = new THREE.MeshStandardMaterial({ color: 0xc9c0af, roughness: 0.78, metalness: 0.03 });
    const stoneDark = new THREE.MeshStandardMaterial({ color: 0x9a9283, roughness: 0.85 });
    const R = 6.2;
    const basinWall = new THREE.Mesh(new THREE.CylinderGeometry(R, R + 0.12, 0.62, 48, 1, true), stone);
    basinWall.position.y = 0.31; basinWall.castShadow = true; basinWall.receiveShadow = true; f.add(basinWall);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(R, 0.24, 12, 56), stone);
    rim.rotation.x = Math.PI / 2; rim.position.y = 0.62; rim.castShadow = true; rim.receiveShadow = true; f.add(rim);
    const innerDark = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.26, R - 0.26, 0.2, 40), stoneDark);
    innerDark.position.y = 0.2; f.add(innerDark);
    const fWaterMat = new THREE.MeshStandardMaterial({
      color: 0x2e6a6d, roughness: 0.08, metalness: 0.3, transparent: true, opacity: 0.88,
      normalMap: waterNormal, normalScale: new THREE.Vector2(0.4, 0.4), envMapIntensity: 1.6,
    });
    const disk = new THREE.Mesh(new THREE.CircleGeometry(R - 0.28, 44), fWaterMat);
    disk.rotation.x = -Math.PI / 2; disk.position.y = 0.5; disk.receiveShadow = true; f.add(disk);
    // centre pedestal and bowls
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.15, 1.05, 20), stone);
    ped.position.y = 0.98; ped.castShadow = true; f.add(ped);
    const bowl1 = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 0.55, 0.42, 32, 1, true), stone);
    bowl1.position.y = 1.62; bowl1.castShadow = true; f.add(bowl1);
    const bowl1Rim = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.1, 8, 36), stone);
    bowl1Rim.rotation.x = Math.PI / 2; bowl1Rim.position.y = 1.83; f.add(bowl1Rim);
    const b1water = new THREE.Mesh(new THREE.CircleGeometry(1.95, 30), fWaterMat);
    b1water.rotation.x = -Math.PI / 2; b1water.position.y = 1.81; f.add(b1water);
    const col2 = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.42, 1.25, 16), stone);
    col2.position.y = 2.42; col2.castShadow = true; f.add(col2);
    const bowl2 = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.28, 0.3, 26, 1, true), stone);
    bowl2.position.y = 3.05; bowl2.castShadow = true; f.add(bowl2);
    const bowl2rim = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.07, 8, 30), stone);
    bowl2rim.rotation.x = Math.PI / 2; bowl2rim.position.y = 3.2; f.add(bowl2rim);
    const col3 = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 0.8, 12), stone);
    col3.position.y = 3.55; f.add(col3);
    root.add(f);
    collision.addCircle(fData.x, fData.y, 6.75, 'fountain');

    // water jet particles
    const N = 460;
    const pos = new Float32Array(N * 3);
    const parts = [];
    const prng = makeRng('fountain-jet');
    for (let i = 0; i < N; i++) {
      const kind = i < 170 ? 0 : i < 300 ? 1 : 2;
      let angle, r0, vx, vy, vz, life, y0;
      if (kind === 0) { // central tall jet
        angle = prng() * TAU; r0 = prng.range(0, 0.08); const sp = prng.range(0.6, 1.2);
        vx = Math.cos(angle) * sp; vz = Math.sin(angle) * sp; vy = prng.range(6.5, 7.8); y0 = 3.95; life = prng.range(1.25, 1.55);
      } else if (kind === 1) { // upper bowl arcs
        angle = prng() * TAU; r0 = prng.range(0.05, 0.3); const sp = prng.range(1.2, 1.9);
        vx = Math.cos(angle) * sp; vz = Math.sin(angle) * sp; vy = prng.range(2.5, 3.4); y0 = 3.25; life = prng.range(1.0, 1.3);
      } else { // lower bowl arcs
        angle = prng() * TAU; r0 = prng.range(1.4, 2.0); const sp = prng.range(0.55, 0.95);
        vx = Math.cos(angle) * sp; vz = Math.sin(angle) * sp; vy = prng.range(1.0, 1.55); y0 = 1.86; life = prng.range(0.9, 1.2);
      }
      parts.push({ kind, angle, r0, vx, vy, vz, life, y0, off: prng() * life, ox: Math.cos(angle) * r0, oz: Math.sin(angle) * r0, floor: kind === 2 ? 0.52 : 1.83 });
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const dropTex = (() => {
      const cv = document.createElement('canvas'); cv.width = cv.height = 32; const cx = cv.getContext('2d');
      const gr = cx.createRadialGradient(16, 16, 0, 16, 16, 16);
      gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.35, 'rgba(220,240,250,0.55)'); gr.addColorStop(1, 'rgba(200,230,250,0)');
      cx.fillStyle = gr; cx.fillRect(0, 0, 32, 32);
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
    })();
    const pMat = new THREE.PointsMaterial({
      map: dropTex, size: 0.22, transparent: true, opacity: 0.85, depthWrite: false,
      blending: THREE.AdditiveBlending, sizeAttenuation: true, color: 0xd8f0ff,
    });
    const points = new THREE.Points(pGeo, pMat);
    points.frustumCulled = false;
    f.add(points);
    fountain.points = points; fountain.parts = parts; fountain.pos = pos; fountain.baseY = 0;
  }

  // ===== return object
  const api = {
    root, GATE, waterMat, fountain, matConcrete, matFenceMetal,
    update(dt, time) {
      // water ripple scroll
      if (waterNormal) {
        waterNormal.offset.x = (waterNormal.offset.x + dt * 0.018) % 1;
        waterNormal.offset.y = (waterNormal.offset.y + dt * 0.011) % 1;
      }
      if (fountain && fountain.points) {
        const { parts, pos } = fountain;
        for (let i = 0; i < parts.length; i++) {
          const p = parts[i];
          const t = ((time + p.off) % p.life);
          let x = p.ox + p.vx * t;
          let z = p.oz + p.vz * t;
          let y = p.y0 + p.vy * t - 4.9 * t * t;
          if (y < p.floor) { y = p.floor; }
          pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
        }
        fountain.points.geometry.attributes.position.needsUpdate = true;
        fountain.points.material.opacity = 0.8;
      }
    },
  };
  return api;
}

// helper: oriented bbox with angle in map coordinates (long side direction)
function obbDirection(poly) {
  const o = makeObb(poly);
  return { ux: Math.cos(o.ang), uy: Math.sin(o.ang) };
}
function makeObb(poly) {
  const o = obbFromPoly(poly);
  return { cx: o.cx, cy: o.cy, w: o.w, d: o.d, ang: o.ang };
}
