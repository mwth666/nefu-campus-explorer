import * as THREE from 'three';
import { TAU, makeRng, clamp } from './util.js';
import { closestPointOnPolygon as closestBoundary, pointInPolygon as pip } from './collision.js';
import { TREE_SPECIES, buildTreeAtlas, buildBushTexture, buildGrassTexture, buildLeafParticleTexture } from './textures.js';

const D2R = Math.PI / 180;
const pointInPoly = (x, y, poly) => pip(x, y, poly);

function distPointSegment(px, py, ax, ay, bx, by) {
  const vx = bx - ax, vy = by - ay;
  const l2 = vx * vx + vy * vy;
  let t = l2 > 0 ? ((px - ax) * vx + (py - ay) * vy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + vx * t), py - (ay + vy * t));
}

function distToPolyEdge(x, y, poly) {
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const d = distPointSegment(x, y, a[0], a[1], b[0], b[1]);
    if (d < best) best = d;
  }
  return best;
}

function nearObb(x, y, o, pad = 0) {
  const a = o.a * D2R;
  const dx = x - o.x, dy = y - o.y;
  const lx = dx * Math.cos(a) + dy * Math.sin(a);
  const ly = -dx * Math.sin(a) + dy * Math.cos(a);
  return Math.abs(lx) <= o.w / 2 + pad && Math.abs(ly) <= o.d / 2 + pad;
}

function offsetLine(pts, d) {
  const out = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const prev = i > 0 ? pts[i - 1] : null;
    const next = i < n - 1 ? pts[i + 1] : null;
    let n1 = null, n2 = null;
    if (prev) { const dx = pts[i][0] - prev[0], dy = pts[i][1] - prev[1], l = Math.hypot(dx, dy) || 1; n1 = [-dy / l, dx / l]; }
    if (next) { const dx = next[0] - pts[i][0], dy = next[1] - pts[i][1], l = Math.hypot(dx, dy) || 1; n2 = [-dy / l, dx / l]; }
    if (!n1) n1 = n2; if (!n2) n2 = n1;
    let nx = n1[0] + n2[0], ny = n1[1] + n2[1];
    const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
    const dot = nx * n1[0] + ny * n1[1];
    const miter = Math.min(1.7, 1 / Math.max(0.45, dot));
    out.push([pts[i][0] + nx * d * miter, pts[i][1] + ny * d * miter]);
  }
  return out;
}

function sampleLine(pts, spacing, cb) {
  let acc = spacing * 0.5;
  let carry = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const L = Math.hypot(dx, dy);
    if (L < 1e-3) continue;
    let s = spacing - carry;
    while (s <= L) {
      cb(a[0] + (dx * s) / L, a[1] + (dy * s) / L, Math.atan2(dy, dx));
      s += spacing;
    }
    carry = (carry + L) % spacing;
  }
}

// ----------------------------------------------------------------------------- crossed-card geometry
function makeCrossGeometry(uv, planes = 3, normalUp = true) {
  const positions = [], uvs = [], normals = [], sway = [], indices = [];
  const pad = 0.012; // tiny inset avoids texture bleeding between atlas cells
  const u0 = uv.u0 + pad, u1 = uv.u1 - pad, v0 = uv.v0 + pad * 0.5, v1 = uv.v1 - pad * 0.5;
  for (let k = 0; k < planes; k++) {
    const a = (k * Math.PI) / planes;
    const ca = Math.cos(a), sa = Math.sin(a);
    const corners = [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]];
    const uvc = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
    const base = positions.length / 3;
    for (let c = 0; c < 4; c++) {
      const [lx, ly] = corners[c];
      positions.push(lx * ca, ly, lx * sa);
      uvs.push(uvc[c][0], uvc[c][1]);
      normals.push(normalUp ? 0 : sa * 0.25, normalUp ? 1 : 0.95, normalUp ? 0 : ca * 0.25);
      sway.push(ly);
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.setAttribute('sway', new THREE.Float32BufferAttribute(sway, 1));
  g.setIndex(indices);
  g.computeBoundingSphere();
  g.boundingSphere.radius = 2.0;
  return g;
}

function withWindSway(material, windUniform, amp = 0.03) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windUniform;
    shader.vertexShader = 'uniform float uWindTime;\nattribute float sway;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      #ifdef USE_INSTANCING
        float windPh = instanceMatrix[3].x * 0.41 + instanceMatrix[3].z * 0.33;
      #else
        float windPh = 0.0;
      #endif
      float windAmt = sway * sway;
      transformed.x += (sin(uWindTime * 1.15 + windPh) + 0.4 * sin(uWindTime * 2.6 + windPh * 1.7)) * ${amp.toFixed(4)} * windAmt;
      transformed.z += cos(uWindTime * 0.95 + windPh * 1.3) * ${(amp * 0.65).toFixed(4)} * windAmt;
      `
    );
  };
  material.customProgramCacheKey = () => 'nefu-wind-' + amp;
  return material;
}

// 圆柱式公告板：树卡始终绕 Y 轴朝向相机，消除交叉卡片侧看时的“竖条”瑕疵
function withTreeBillboard(material, windUniform, amp = 0.027) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windUniform;
    shader.vertexShader = 'uniform float uWindTime;\nattribute float sway;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      `vec4 mvPosition = vec4( transformed, 1.0 );
      #ifdef USE_INSTANCING
        vec3 bbCenter = ( modelMatrix * instanceMatrix[ 3 ] ).xyz;
        float bbSx = length( instanceMatrix[ 0 ].xyz );
        float bbSy = length( instanceMatrix[ 1 ].xyz );
        vec3 bbToCam = cameraPosition - bbCenter;
        bbToCam.y = 0.0;
        float bbLen = length( bbToCam );
        vec3 bbFwd = bbLen > 0.0001 ? bbToCam / bbLen : vec3( 0.0, 0.0, 1.0 );
        vec3 bbRight = vec3( bbFwd.z, 0.0, -bbFwd.x );
        float windPh = instanceMatrix[ 3 ].x * 0.41 + instanceMatrix[ 3 ].z * 0.33;
        float swayAmt = sway * sway * ${amp.toFixed(4)};
        float swX = ( sin( uWindTime * 1.15 + windPh ) + 0.4 * sin( uWindTime * 2.6 + windPh * 1.7 ) ) * swayAmt;
        float swZ = cos( uWindTime * 0.95 + windPh * 1.3 ) * swayAmt * 0.65;
        vec3 bbWorld = bbCenter + bbRight * ( ( transformed.x + swX ) * bbSx ) + vec3( 0.0, 1.0, 0.0 ) * ( transformed.y * bbSy ) + bbFwd * ( swZ * bbSx );
        mvPosition = viewMatrix * vec4( bbWorld, 1.0 );
      #else
        mvPosition = modelViewMatrix * mvPosition;
      #endif
      gl_Position = projectionMatrix * mvPosition;`
    );
  };
  material.customProgramCacheKey = () => 'nefu-billboard-' + amp;
  return material;
}

// ----------------------------------------------------------------------------- main builder
export function buildVegetation(scene, data, tex, collision, opts = {}) {
  const { exclusions = [], density = 1.0, quality = 'high' } = opts;
  const root = new THREE.Group();
  root.name = 'vegetation';
  scene.add(root);
  const rng = makeRng('vegetation-v9');
  const boundary = data.playBoundary;
  const windUniform = { value: 0 };

  // ---- pre-process obstacle sets
  const buildingObbs = data.buildings.map((b) => b.obb);
  const waterPolys = data.water.map((w) => w.poly);
  const sportObbs = data.sports.map((s) => ({ poly: s.poly, c: s.c }));
  const fountain = data.fountains[0] || { x: -34, y: -46 };

  // road segments in a spatial grid
  const segs = [];
  for (const r of data.roads) {
    const half = r.w / 2;
    for (let i = 0; i < r.pts.length - 1; i++) {
      const a = r.pts[i], b = r.pts[i + 1];
      segs.push({ ax: a[0], ay: a[1], bx: b[0], by: b[1], half, hw: r.hw, name: r.name, el: r.el });
    }
  }
  const SCELL = 28;
  const segGrid = new Map();
  const gkey = (cx, cy) => cx * 92837111 ^ cy * 689287499;
  segs.forEach((s, idx) => {
    const minX = Math.min(s.ax, s.bx) - s.half - 8, maxX = Math.max(s.ax, s.bx) + s.half + 8;
    const minY = Math.min(s.ay, s.by) - s.half - 8, maxY = Math.max(s.ay, s.by) + s.half + 8;
    for (let gx = Math.floor(minX / SCELL); gx <= Math.floor(maxX / SCELL); gx++) {
      for (let gy = Math.floor(minY / SCELL); gy <= Math.floor(maxY / SCELL); gy++) {
        const k = gkey(gx, gy);
        if (!segGrid.has(k)) segGrid.set(k, []);
        segGrid.get(k).push(idx);
      }
    }
  });
  function nearSegments(x, y) {
    const out = [];
    const c = 1;
    for (let gx = Math.floor(x / SCELL) - c; gx <= Math.floor(x / SCELL) + c; gx++) {
      for (let gy = Math.floor(y / SCELL) - c; gy <= Math.floor(y / SCELL) + c; gy++) {
        const b = segGrid.get(gkey(gx, gy));
        if (b) for (const i of b) out.push(segs[i]);
      }
    }
    return out;
  }

  const insideBoundary = (x, y) => pointInPoly(x, y, boundary);
  function outsideDist(x, y) {
    if (insideBoundary(x, y)) return 0;
    const cp = closestBoundary(x, y, boundary);
    return cp ? cp.d : 999;
  }

  // ---- keep-out regions for trees (open lawns, view corridors, stamps, NPCs)
  const keepouts = [];
  for (const ex of exclusions) keepouts.push({ type: 'circle', x: ex[0], y: ex[1], r: ex[2] ?? 5.0 });
  // main lawn / axis view corridor (ellipse) —— 保留中轴视线，但边缘允许成排乔木
  keepouts.push({ type: 'ellipse', x: -8, y: -92, rx: 38, ry: 52 });
  // start viewpoint safety
  keepouts.push({ type: 'circle', x: 6, y: -86, r: 5 });
  // fountains
  keepouts.push({ type: 'circle', x: fountain.x, y: fountain.y, r: 10 });

  function inKeepout(x, y, pad = 0) {
    for (const k of keepouts) {
      if (k.type === 'circle') {
        if (Math.hypot(x - k.x, y - k.y) < k.r + pad) return true;
      } else {
        const dx = (x - k.x) / (k.rx + pad), dy = (y - k.y) / (k.ry + pad);
        if (dx * dx + dy * dy < 1) return true;
      }
    }
    return false;
  }

  function isClear(x, y, opt = {}) {
    const { allowOutside = 0, roadPad = 2.25, buildPad = 2.4, treeRadius = 0 } = opt;
    const od = outsideDist(x, y);
    if (!insideBoundary(x, y) && od > allowOutside) return false;
    // buildings
    for (const o of buildingObbs) if (nearObb(x, y, o, buildPad + treeRadius)) return false;
    // roads
    for (const s of nearSegments(x, y)) {
      if (s.el >= 2) continue;
      const pad = s.half + roadPad + treeRadius;
      if (distPointSegment(x, y, s.ax, s.ay, s.bx, s.by) < pad) return false;
    }
    // water
    for (const w of waterPolys) {
      if (pointInPoly(x, y, w) || distToPolyEdge(x, y, w) < 2.6 + treeRadius) return false;
    }
    // sports
    for (const sp of sportObbs) {
      if (pointInPoly(x, y, sp.poly) || distToPolyEdge(x, y, sp.poly) < 2.0 + treeRadius) return false;
    }
    if (Math.hypot(x - fountain.x, y - fountain.y) < 8.5 + treeRadius) return false;
    return true;
  }

  // ---- placed tree registry with spatial hashing for spacing
  const trees = [];
  const placedCell = 5;
  const placedMap = new Map();
  const pkey = (x, y) => Math.floor(x / placedCell) * 73856093 ^ Math.floor(y / placedCell) * 19349663;
  function tooClose(x, y, minDist) {
    const cx = Math.floor(x / placedCell), cy = Math.floor(y / placedCell);
    const r = Math.ceil(minDist / placedCell);
    for (let gx = cx - r; gx <= cx + r; gx++) {
      for (let gy = cy - r; gy <= cy + r; gy++) {
        const list = placedMap.get(gx * 73856093 ^ gy * 19349663);
        if (!list) continue;
        for (const i of list) {
          const t = trees[i];
          if (Math.hypot(t.x - x, t.y - y) < minDist) return true;
        }
      }
    }
    return false;
  }
  function registerTree(t) {
    const idx = trees.length;
    trees.push(t);
    const k = pkey(t.x, t.y);
    if (!placedMap.has(k)) placedMap.set(k, []);
    placedMap.get(k).push(idx);
  }
  const MAX_TREES = Math.round((quality === 'high' ? 2800 : 1600) * density);
  const speciesList = ['conifer', 'birch', 'maple', 'elm'];
  const speciesCounts = { conifer: 0, birch: 0, maple: 0, elm: 0 };

  function tryPlace(x, y, species, opt = {}) {
    if (trees.length >= MAX_TREES) return false;
    const { scale = 1, spacing = 3.1, allowOutside = 0, roadPad = 2.25, buildPad = 2.4, keepPad = 0, force = false, clearOverride = false } = opt;
    if (!force) {
      if (inKeepout(x, y, keepPad)) return false;
      if (tooClose(x, y, spacing)) return false;
      if (!clearOverride && !isClear(x, y, { allowOutside, roadPad, buildPad })) return false;
      // global inside/outside guard
      if (!insideBoundary(x, y) && outsideDist(x, y) > allowOutside) return false;
    }
    const sp = TREE_SPECIES[species];
    const h = rng.range(sp.height[0], sp.height[1]) * scale;
    const w = h * sp.widthRatio * rng.range(0.86, 1.1);
    const tint = new THREE.Color(rng.pick(sp.tint));
    // slight natural colour variation
    tint.multiplyScalar(rng.range(0.9, 1.0));
    const tree = {
      x, y, species, h, w, scaleFactor: scale,
      yaw: rng() * TAU, tint,
      trunkR: sp.trunkR * rng.range(0.86, 1.15) * clamp(scale, 0.8, 1.2),
      collision: sp.collision * rng.range(0.85, 1.05),
    };
    registerTree(tree);
    speciesCounts[species]++;
    return true;
  }

  // ============================================================ 1. OSM tree rows
  for (const row of data.treeRows) {
    let k = 0;
    sampleLine(row, 5.2, (x, y) => {
      const species = k++ % 4 === 0 ? 'elm' : k % 3 === 0 ? 'maple' : 'birch';
      tryPlace(x + rng.range(-0.7, 0.7), y + rng.range(-0.7, 0.7), species, { spacing: 3.0, allowOutside: 6, buildPad: 2.0 });
    });
  }

  // ============================================================ 2. street trees along campus roads
  const streetMix = {
    '校园西路': ['birch', 'birch', 'maple', 'birch', 'conifer'],
    '校园东路': ['elm', 'birch', 'elm', 'maple', 'elm'],
    '春华路': ['maple', 'birch', 'maple', 'elm'],
    '夏馨路': ['birch', 'maple', 'elm', 'birch'],
    '秋实路': ['elm', 'elm', 'birch', 'maple'],
    '成栋路': ['birch', 'maple', 'birch', 'elm'],
    '知行桥': ['birch', 'elm'],
    '桃李桥': ['birch', 'maple'],
  };
  const seenStreet = new Set();
  for (const r of data.roads) {
    if (r.kind !== 'veh' || !r.name || r.el > 0) continue;
    if (!['residential', 'unclassified', 'service', 'tertiary'].includes(r.hw)) continue;
    let mix = streetMix[r.name];
    let spacing = 8.0, pad = 2.5, allowOutside = 0;
    if (!mix) {
      // generic context streets: tree-lined too, at spacing 18m
      if (r.hw === 'residential' || r.hw === 'unclassified') { mix = ['elm', 'elm', 'birch', 'maple']; spacing = 13.5; allowOutside = 26; pad = 4.0; }
      else continue;
    }
    let k = 0;
    for (const side of [-1, 1]) {
      const isContext = allowOutside > 0;
      let inPlayCount = 0;
      // only both sides inside campus for named roads; context roads get trees near the campus edge
      for (const off of [side]) {
        const line = offsetLine(r.pts, off * (r.w / 2 + (isContext ? 3.3 : 2.7)));
        sampleLine(line, spacing, (x, y) => {
          if (isContext && insideBoundary(x, y)) { /* context roads can still have trees inside if clear */ }
          if (isContext && outsideDist(x, y) > 30) return;
          const species = mix[(k++ + (off > 0 ? 1 : 0)) % mix.length];
          tryPlace(x + rng.range(-0.5, 0.5), y + rng.range(-0.5, 0.5), species, { spacing: 4.2, allowOutside, roadPad: pad + (isContext ? 0.2 : 0), buildPad: 2.6, scale: 0.96 });
        });
      }
    }
  }

  // ============================================================ 3. hand-placed anchors for iconic views
  const anchors = [
    // main lawn flanks
    [-100, -92, 'birch', 1.08], [-106, -66, 'maple', 1.0], [-114, -128, 'birch', 1.12], [-126, -48, 'conifer', 1.02],
    [82, -92, 'birch', 1.06], [90, -62, 'maple', 1.04], [97, -126, 'birch', 1.1], [107, -46, 'conifer', 1.04],
    [-78, -30, 'maple', 0.98], [62, -28, 'birch', 1.0], [-104, -112, 'elm', 0.98], [86, -112, 'elm', 0.98],
    [-66, -166, 'birch', 1.0], [54, -166, 'maple', 1.0],
    // library & danqing
    [-280, -212, 'birch', 1.02], [-300, -320, 'maple', 1.02], [-398, -300, 'birch', 1.05], [-452, -262, 'conifer', 1.0],
    [-270, -282, 'birch', 1.0], [-292, -292, 'elm', 0.95],
    [-420, -185, 'birch', 1.02], [-448, -228, 'maple', 0.98], [-390, -180, 'elm', 0.98],
    // teaching buildings
    [-288, -108, 'birch', 1.02], [-302, -52, 'maple', 0.96], [-314, 8, 'birch', 1.0], [-246, -62, 'elm', 1.0],
    [-185, 60, 'birch', 1.02], [-204, 36, 'maple', 0.95], [-160, 168, 'birch', 1.04], [-300, 190, 'birch', 1.04],
    // sports field
    [-238, -166, 'conifer', 1.02], [-248, -198, 'birch', 1.0], [-36, -286, 'birch', 1.04], [-44, -252, 'conifer', 1.02],
    [-250, -316, 'conifer', 0.98], [-30, -330, 'maple', 0.96],
    // canteen / east
    [150, -240, 'elm', 1.0], [116, -150, 'birch', 1.04], [236, -132, 'birch', 1.0], [82, -260, 'maple', 1.0],
    [220, -292, 'birch', 1.0], [42, -190, 'elm', 1.0],
    // red house / canal / dorms
    [-452, -428, 'birch', 1.08], [-470, -492, 'birch', 1.06], [-398, -502, 'maple', 1.02], [-448, -520, 'conifer', 1.0],
    [-488, -410, 'birch', 1.04], [-360, -440, 'maple', 1.0], [-326, -480, 'birch', 1.0], [-270, -590, 'elm', 1.0],
    [-470, -300, 'birch', 1.03], [-456, -336, 'maple', 1.0], [-488, -355, 'birch', 1.05],
    // south campus (museum / chengdong)
    [-650, -628, 'maple', 0.98], [-620, -558, 'birch', 1.08], [-520, -646, 'birch', 1.12], [-500, -600, 'conifer', 1.04],
    [-546, -526, 'birch', 1.04], [-632, -540, 'birch', 1.04], [-662, -712, 'conifer', 1.02], [-504, -704, 'birch', 1.1],
    [-470, -624, 'birch', 1.06], [-658, -582, 'elm', 0.98], [-524, -626, 'maple', 1.04], [-602, -748, 'birch', 1.06],
    [-660, -660, 'birch', 1.05], [-486, -668, 'maple', 1.0], [-544, -742, 'birch', 1.08], [-670, -560, 'birch', 1.0],
  ];
  for (const [x, y, sp, sc] of anchors) tryPlace(x, y, sp, { scale: sc, spacing: 3.4, keepPad: -1.2 });
  // retry a few anchors without keepout if they conflicted with stamp buffer? (optional: keep stamps clear - no retry)

  // ============================================================ 4. forests, lawns & green patches
  const mixWood = [['conifer', 0.34], ['birch', 0.27], ['maple', 0.23], ['elm', 0.16]];
  const mixWoodZhi = [['conifer', 0.26], ['birch', 0.32], ['maple', 0.26], ['elm', 0.16]];
  const mixOpen = [['birch', 0.4], ['maple', 0.3], ['elm', 0.22], ['conifer', 0.08]];
  const pickWeighted = (mix) => {
    let r = rng(), acc = 0;
    for (const [sp, p] of mix) { acc += p; if (r <= acc) return sp; }
    return mix[0][0];
  };
  function bboxOf(poly) {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const [x, y] of poly) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
    return { minX, maxX, minY, maxY };
  }
  function polyArea(poly) {
    let s = 0;
    for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; s += a[0] * b[1] - b[0] * a[1]; }
    return Math.abs(s) * 0.5;
  }
  const greenOrder = [...data.greens].sort((a, b) => {
    const rank = { wood: 0, meadow: 1, grass: 2, lawn: 3 };
    return (rank[a.kind] ?? 2) - (rank[b.kind] ?? 2);
  });
  for (const g of greenOrder) {
    if (trees.length >= MAX_TREES) break;
    const area = polyArea(g.poly);
    if (area < 60) continue;
    const bb = bboxOf(g.poly);
    // skip greens far outside the playable area (context has enough from street trees)
    const cx = (bb.minX + bb.maxX) / 2, cy = (bb.minY + bb.maxY) / 2;
    if (cx < -740 || cx > 330 || cy < -880 || cy > 420) continue;
    let step, factor, mix, allowOutside = 6, roadPad = 2.25, spacing = 3.2;
    if (g.kind === 'wood') {
      const isZhi = g.name && g.name.includes('知园');
      const isMain = g.id === 514814542;
      step = isZhi ? 3.4 : isMain ? 3.9 : 4.1;
      factor = isZhi ? 0.98 : 0.92;
      mix = isZhi ? mixWoodZhi : mixWood;
      allowOutside = 5; spacing = 2.8;
    } else if (g.kind === 'lawn') {
      step = 7.4; factor = 0.5; mix = mixOpen; allowOutside = 0; spacing = 3.4; roadPad = 2.6;
    } else if (g.kind === 'meadow') {
      step = 6.4; factor = 0.6; mix = mixOpen; spacing = 3.0;
    } else {
      step = 6.2; factor = 0.58; mix = mixOpen; allowOutside = 3; spacing = 3.0;
    }
    const nx = Math.ceil((bb.maxX - bb.minX) / step);
    const ny = Math.ceil((bb.maxY - bb.minY) / step);
    const attempts = Math.ceil(nx * ny * factor);
    for (let k = 0; k < attempts; k++) {
      if (trees.length >= MAX_TREES) break;
      const x = bb.minX + rng() * (bb.maxX - bb.minX);
      const y = bb.minY + rng() * (bb.maxY - bb.minY);
      if (!pointInPoly(x, y, g.poly)) continue;
      const species = pickWeighted(mix);
      const scale = rng.range(0.88, 1.08);
      tryPlace(x, y, species, { scale, spacing, allowOutside, roadPad, buildPad: 2.2 });
    }
  }

  // ============================================================ 4b. 林下幼树：把乔木之间的空档补成有层次的林相
  const saplingTarget = Math.round(trees.length * (quality === 'high' ? 0.32 : 0.2));
  const greenHabitats = data.greens.filter((g) => g.kind === 'wood' || g.kind === 'meadow' || g.kind === 'grass');
  let saplings = 0, sapGuard = 0;
  while (saplings < saplingTarget && sapGuard < saplingTarget * 14 && trees.length < MAX_TREES && greenHabitats.length) {
    sapGuard++;
    const g = greenHabitats[Math.floor(rng() * greenHabitats.length)];
    const bb = bboxOf(g.poly);
    const x = bb.minX + rng() * (bb.maxX - bb.minX);
    const y = bb.minY + rng() * (bb.maxY - bb.minY);
    if (!pointInPoly(x, y, g.poly)) continue;
    let nearAdult = false;
    for (const t of trees) {
      if (t.scaleFactor >= 0.84 && Math.hypot(t.x - x, t.y - y) < 8) { nearAdult = true; break; }
    }
    if (!nearAdult) continue;
    const sp = pickWeighted(g.kind === 'wood' ? mixWood : mixOpen);
    if (tryPlace(x, y, sp, { scale: rng.range(0.48, 0.72), spacing: 2.5, roadPad: 1.5, buildPad: 1.5, allowOutside: 3, keepPad: 0.2 })) saplings++;
  }

  // ============================================================ 5. boundary greenery belt
  const B = boundary;
  for (let i = 0; i < B.length; i++) {
    const a = B[i], b = B[(i + 1) % B.length];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const nx = (b[1] - a[1]) / L, ny = -(b[0] - a[0]) / L; // right side = outside for clockwise? test both
    sampleLine([a, b], 10.5, (x, y) => {
      for (const side of [-1, 1]) {
        const ox = x + nx * side * 3.0, oy = y + ny * side * 3.0;
        const inside = insideBoundary(ox, oy);
        const allowOutside = inside ? 0 : 2.6;
        const species = rng.pick(['birch', 'elm', 'conifer', 'maple', 'birch']);
        tryPlace(ox + rng.range(-1.0, 1.0), oy + rng.range(-1.0, 1.0), species, { spacing: 4.8, allowOutside, buildPad: 3.0, roadPad: 2.6, scale: 0.95 });
      }
    });
  }

  // ============================================================ build instanced trees
  const atlas = buildTreeAtlas();
  const leafMat = new THREE.MeshStandardMaterial({
    map: atlas.texture, alphaTest: 0.36, side: THREE.DoubleSide, roughness: 0.92, metalness: 0.0,
    alphaToCoverage: true, envMapIntensity: 0.25,
  });
  withTreeBillboard(leafMat, windUniform, 0.027);
  const depthMat = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking, map: atlas.texture, alphaTest: 0.42, side: THREE.DoubleSide,
  });
  // 只负责投射阴影的静态十字卡片（主渲染通道不写颜色，不可见）
  const shadowMat = new THREE.MeshBasicMaterial({ map: atlas.texture, alphaTest: 0.42, side: THREE.DoubleSide, colorWrite: false, depthWrite: false });

  const dummy = new THREE.Object3D();
  const colorTmp = new THREE.Color();
  const bySpecies = { conifer: [], birch: [], maple: [], elm: [] };
  for (const t of trees) bySpecies[t.species].push(t);

  const treeStats = { total: trees.length, bySpecies: { ...speciesCounts } };
  let triCount = 0;
  for (const sp of speciesList) {
    const list = bySpecies[sp];
    if (!list.length) continue;
    const uv = atlas.uv[sp];
    const billGeo = makeCrossGeometry(uv, 1, true);
    const mesh = new THREE.InstancedMesh(billGeo, leafMat, list.length);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.frustumCulled = false;
    // 影子的静态十字卡片
    const crossGeo = makeCrossGeometry(uv, 3, true);
    const shadowMesh = new THREE.InstancedMesh(crossGeo, shadowMat, list.length);
    shadowMesh.customDepthMaterial = depthMat;
    shadowMesh.castShadow = true;
    shadowMesh.receiveShadow = false;
    shadowMesh.frustumCulled = false;
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      dummy.position.set(t.x, 0, -t.y);
      dummy.rotation.set(0, t.yaw, 0);
      dummy.scale.set(t.w, t.h, t.w);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, t.tint);
      shadowMesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    shadowMesh.instanceMatrix.needsUpdate = true;
    root.add(mesh);
    root.add(shadowMesh);
    triCount += list.length * 2;

    // trunk (3D) for deciduous species (the conifer card already paints a full trunk)
    if (sp !== 'conifer') {
      let trunkGeo = new THREE.CylinderGeometry(0.74, 1.0, 1, 12, 1);
      trunkGeo.translate(0, 0.5, 0);
      const barkMap = sp === 'birch' ? tex.barkBirch : tex.barkBrown;
      const barkMat = new THREE.MeshStandardMaterial({ map: barkMap, roughness: 0.95, metalness: 0.0, color: sp === 'birch' ? 0xffffff : 0xd8c6b0 });
      const trunks = new THREE.InstancedMesh(trunkGeo, barkMat, list.length);
      trunks.castShadow = true; trunks.receiveShadow = true; trunks.frustumCulled = false;
      const spInfo = TREE_SPECIES[sp];
      for (let i = 0; i < list.length; i++) {
        const t = list[i];
        const th = t.h * spInfo.trunkH + 0.35;
        dummy.position.set(t.x, 0, -t.y);
        dummy.rotation.set(0, t.yaw, 0);
        dummy.scale.set(t.trunkR * 2.05, th, t.trunkR * 2.05);
        dummy.updateMatrix();
        trunks.setMatrixAt(i, dummy.matrix);
      }
      trunks.instanceMatrix.needsUpdate = true;
      root.add(trunks);
      triCount += list.length * 28;
    }
  }
  treeStats.triangles = triCount;

  // ============================================================ collision circles for trees
  for (const t of trees) {
    if (insideBoundary(t.x, t.y) && outsideDist(t.x, t.y) > 0.6) {
      collision.addCircle(t.x, t.y, t.collision, 'tree');
    }
  }

  // ============================================================ shrubs / hedges
  const bushTex = buildBushTexture();
  const bushMat = new THREE.MeshStandardMaterial({ map: bushTex, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.95, metalness: 0, alphaToCoverage: true });
  withWindSway(bushMat, windUniform, 0.018);
  const bushDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: bushTex, alphaTest: 0.45, side: THREE.DoubleSide });
  const bushUv = { u0: 0, v0: 0, u1: 1, v1: 1 };
  const bushGeo = makeCrossGeometry(bushUv, 2, true);
  const bushes = [];
  const bushGrid = new Map();
  const MAX_BUSHES = Math.round((quality === 'high' ? 1300 : 780) * density);
  function tryBush(x, y, scale = 1, tint = null, allowOutside = 0) {
    if (bushes.length >= MAX_BUSHES) return false;
    const od = outsideDist(x, y);
    if (!insideBoundary(x, y) && od > allowOutside) return false;
    for (const o of buildingObbs) if (nearObb(x, y, o, 0.5)) return false;
    for (const s of nearSegments(x, y)) {
      if (s.el >= 2) continue;
      if (distPointSegment(x, y, s.ax, s.ay, s.bx, s.by) < s.half + 0.65) return false;
    }
    // spacing via grid
    const c = 1.4;
    const gx = Math.floor(x / c), gy = Math.floor(y / c);
    for (let ix = gx - 1; ix <= gx + 1; ix++) for (let iy = gy - 1; iy <= gy + 1; iy++) {
      const l = bushGrid.get(ix * 73856093 ^ iy * 19349663);
      if (l) for (const b of l) if (Math.hypot(b.x - x, b.y - y) < 1.35) return false;
    }
    const b = { x, y, s: scale * rng.range(0.85, 1.2), tint: tint || new THREE.Color().setHSL(rng.range(0.16, 0.28), rng.range(0.15, 0.4), rng.range(0.42, 0.56)) };
    bushes.push(b);
    const k = gx * 73856093 ^ gy * 19349663;
    if (!bushGrid.has(k)) bushGrid.set(k, []);
    bushGrid.get(k).push(b);
    return true;
  }
  // hedges along the inside of the boundary fence (lively but leave gaps at paths)
  for (let i = 0; i < B.length; i++) {
    const a = B[i], b = B[(i + 1) % B.length];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 2) continue;
    const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
    const nx = -uy, ny = ux;
    for (let s = 1.5; s < L; s += 2.6) {
      if (rng() < 0.28) continue; // gaps
      const bx = a[0] + ux * s, by = a[1] + uy * s;
      // try both sides; inside side
      const p1x = bx + nx * 1.55, p1y = by + ny * 1.55;
      const p2x = bx - nx * 1.55, p2y = by - ny * 1.55;
      const x = insideBoundary(p1x, p1y) ? p1x : p2x;
      const y = insideBoundary(p1x, p1y) ? p1y : p2y;
      tryBush(x, y, rng.range(0.85, 1.15));
    }
  }
  // foundation shrubs in front of campus buildings
  for (const b of data.buildings) {
    if (!b.inside || !b.name) continue;
    const o = b.obb; const a = o.a * D2R;
    const ca = Math.cos(a), sa = Math.sin(a);
    const front = o.d / 2 + 1.4;
    for (let lx = -o.w / 2 + 2.0; lx <= o.w / 2 - 2.0; lx += 3.4) {
      if (rng() < 0.25) continue;
      const lz = front + rng.range(-0.3, 0.4);
      const x = o.x + lx * ca + lz * sa;
      const y = o.y + lx * sa - lz * ca;
      if (inKeepout(x, y, 0.2)) continue;
      tryBush(x, y, rng.range(0.8, 1.15), null, 0);
    }
    // sides, sparse
    if (o.w > 26) {
      for (const sx of [-1, 1]) {
        for (let lz = -o.d / 2 + 2.5; lz <= o.d / 2 - 2.5; lz += 4.6) {
          if (rng() < 0.5) continue;
          const lx = sx * (o.w / 2 + 1.3);
          const x = o.x + lx * ca + lz * sa, y = o.y + lx * sa - lz * ca;
          if (inKeepout(x, y, 0.2)) continue;
          tryBush(x, y, rng.range(0.75, 1.05), null, 0);
        }
      }
    }
  }
  // natural shrub clumps in open green patches
  for (const g of data.greens) {
    if (g.kind === 'wood' || bushes.length > MAX_BUSHES * 0.85) continue;
    const bb = bboxOf(g.poly); const area = polyArea(g.poly);
    const n = Math.min(26, Math.floor(area / 150));
    for (let k = 0; k < n; k++) {
      const x = bb.minX + rng() * (bb.maxX - bb.minX), y = bb.minY + rng() * (bb.maxY - bb.minY);
      if (!pointInPoly(x, y, g.poly) || inKeepout(x, y, 1)) continue;
      tryBush(x, y, rng.range(0.75, 1.1), null, 0);
    }
  }
  // 行道树下的连贯灌木带：让路侧从「一根杆+一团叶」变成真正的绿化带
  for (const r of data.roads) {
    if (r.kind !== 'veh' || r.el > 0 || !r.name || bushes.length >= MAX_BUSHES) continue;
    for (const side of [-1, 1]) {
      const line = offsetLine(r.pts, side * (r.w / 2 + 1.9));
      sampleLine(line, 4.6, (x, y) => {
        if (rng() < 0.3) return;
        tryBush(x + rng.range(-0.4, 0.4), y + rng.range(-0.4, 0.4), rng.range(0.6, 1.0), null, 2);
      });
    }
  }
  if (bushes.length) {
    const mesh = new THREE.InstancedMesh(bushGeo, bushMat, bushes.length);
    mesh.customDepthMaterial = bushDepth;
    mesh.castShadow = true; mesh.frustumCulled = false;
    for (let i = 0; i < bushes.length; i++) {
      const b = bushes[i];
      dummy.position.set(b.x, 0, -b.y);
      dummy.rotation.set(0, rng() * TAU, 0);
      dummy.scale.set(b.s * 1.75, b.s * 1.15, b.s * 1.75);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, b.tint);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    root.add(mesh);
    treeStats.bushes = bushes.length;
  }

  // ============================================================ 近地草丛与野花
  const grassTarget = Math.round((quality === 'high' ? 7200 : 3800) * density);
  const grassTex = buildGrassTexture();
  const grassMat = new THREE.MeshStandardMaterial({
    map: grassTex, alphaTest: 0.34, side: THREE.DoubleSide, roughness: 0.96, metalness: 0,
    alphaToCoverage: true, envMapIntensity: 0.15,
  });
  withWindSway(grassMat, windUniform, 0.012);
  const grassGeo = makeCrossGeometry({ u0: 0, v0: 0, u1: 1, v1: 1 }, 2, true);
  const grassMesh = new THREE.InstancedMesh(grassGeo, grassMat, grassTarget);
  grassMesh.castShadow = false; grassMesh.receiveShadow = false; grassMesh.frustumCulled = false;
  const grassColors = ['#d9e2c8', '#c6d9b0', '#b3cf9e', '#e0d7ad', '#c9c99a', '#a9c28f'];
  const grassHabitats = data.greens.filter((g) => polyArea(g.poly) > 40);
  let gn = 0, grassGuard = 0;
  while (gn < grassTarget && grassGuard < grassTarget * 7) {
    grassGuard++;
    let x, y;
    if (grassHabitats.length && rng() < 0.74) {
      const g = grassHabitats[Math.floor(rng() * grassHabitats.length)];
      const bb = bboxOf(g.poly);
      x = bb.minX + rng() * (bb.maxX - bb.minX);
      y = bb.minY + rng() * (bb.maxY - bb.minY);
      if (!pointInPoly(x, y, g.poly)) continue;
    } else {
      const r = data.roads[Math.floor(rng() * data.roads.length)];
      if (!r || r.pts.length < 2) continue;
      const i = Math.floor(rng() * (r.pts.length - 1));
      const a = r.pts[i], b = r.pts[i + 1];
      const t = rng();
      const px = a[0] + (b[0] - a[0]) * t, py = a[1] + (b[1] - a[1]) * t;
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const side = rng() < 0.5 ? -1 : 1;
      x = px - ((b[1] - a[1]) / L) * side * (r.w / 2 + rng.range(1.1, 3.6));
      y = py + ((b[0] - a[0]) / L) * side * (r.w / 2 + rng.range(1.1, 3.6));
    }
    if (!isClear(x, y, { roadPad: 0.55, buildPad: 0.6, treeRadius: 0 })) continue;
    if (inKeepout(x, y, -5)) continue;
    dummy.position.set(x, 0.055 + rng() * 0.015, -y);
    dummy.rotation.set(0, rng() * TAU, 0);
    dummy.scale.set(rng.range(0.5, 1.0), rng.range(0.42, 0.78), rng.range(0.5, 1.0));
    dummy.updateMatrix();
    grassMesh.setMatrixAt(gn, dummy.matrix);
    colorTmp.set(rng.pick(grassColors)).multiplyScalar(rng.range(0.88, 1.06));
    grassMesh.setColorAt(gn, colorTmp);
    gn++;
  }
  grassMesh.count = gn;
  grassMesh.instanceMatrix.needsUpdate = true;
  if (grassMesh.instanceColor) grassMesh.instanceColor.needsUpdate = true;
  root.add(grassMesh);
  treeStats.grass = gn;

  // ============================================================ fallen leaves
  const leafCount = Math.round((quality === 'high' ? 3000 : 1700) * density);
  const leafGeo = new THREE.PlaneGeometry(0.17, 0.105);
  leafGeo.rotateX(-Math.PI / 2);
  const leafColors = ['#e8b145', '#d89431', '#c77726', '#b95a26', '#f0c35c', '#9c6c30', '#d9a53a', '#c9862d'];
  const fallenMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.2 });
  const decTrees = trees.filter((t) => t.species !== 'conifer');
  if (leafCount > 0 && decTrees.length) {
    const fall = new THREE.InstancedMesh(leafGeo, fallenMat, leafCount);
    fall.receiveShadow = false; fall.castShadow = false; fall.frustumCulled = false;
    let n = 0, guard = 0;
    const col = new THREE.Color();
    while (n < leafCount && guard < leafCount * 4) {
      guard++;
      const t = decTrees[Math.floor(rng() * decTrees.length)];
      const ang = rng() * TAU, rr = Math.pow(rng(), 0.7) * (2.5 + t.w * 0.46);
      const x = t.x + Math.cos(ang) * rr, y = t.y + Math.sin(ang) * rr;
      if (!insideBoundary(x, y) && outsideDist(x, y) > 1.5) continue;
      let insideB = false;
      for (const o of buildingObbs) if (nearObb(x, y, o, -0.2)) { insideB = true; break; }
      if (insideB) continue;
      dummy.position.set(x, 0.083 + rng() * 0.008, -y);
      dummy.rotation.set(0, rng() * TAU, 0);
      const sc = rng.range(0.65, 1.35);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      fall.setMatrixAt(n, dummy.matrix);
      col.set(rng.pick(leafColors)).multiplyScalar(rng.range(0.85, 1.08));
      fall.setColorAt(n, col);
      n++;
    }
    fall.count = n;
    fall.instanceMatrix.needsUpdate = true;
    if (fall.instanceColor) fall.instanceColor.needsUpdate = true;
    root.add(fall);
  }

  // ============================================================ drifting leaves near the player
  const driftCount = 70;
  const driftGeo = new THREE.BufferGeometry();
  const driftPos = new Float32Array(driftCount * 3);
  const driftSeeds = [];
  const drng = makeRng('leaf-drift');
  for (let i = 0; i < driftCount; i++) {
    driftSeeds.push({ x: drng.range(-16, 16), y: drng.range(0.2, 11), z: drng.range(-16, 16), vy: drng.range(0.32, 0.75), ph: drng() * TAU, sp: drng.range(0.4, 1.1), amp: drng.range(0.5, 1.4) });
  }
  driftGeo.setAttribute('position', new THREE.BufferAttribute(driftPos, 3));
  const driftMat = new THREE.PointsMaterial({
    map: buildLeafParticleTexture(), size: 0.3, transparent: true, alphaTest: 0.15, depthWrite: false,
    color: 0xe4a744, sizeAttenuation: true, opacity: 0.92,
  });
  const drift = new THREE.Points(driftGeo, driftMat);
  drift.frustumCulled = false;
  root.add(drift);

  let driftInit = false;
  const api = {
    root, trees, bushes, treeStats, windUniform,
    update(dt, time, playerPos) {
      windUniform.value = time;
      if (!driftInit && playerPos) {
        driftInit = true;
        for (let i = 0; i < driftCount; i++) {
          const s = driftSeeds[i];
          driftPos[i * 3] = playerPos.x + s.x;
          driftPos[i * 3 + 1] = s.y;
          driftPos[i * 3 + 2] = playerPos.z + s.z;
        }
      }
      if (playerPos) {
        for (let i = 0; i < driftCount; i++) {
          const s = driftSeeds[i];
          s.y -= s.vy * dt;
          if (s.y < 0.05) { s.y += 11.5; s.x = drng.range(-16, 16); s.z = drng.range(-16, 16); }
          const bx = playerPos.x + s.x + Math.sin(time * s.sp + s.ph) * s.amp;
          const bz = playerPos.z + s.z + Math.cos(time * s.sp * 0.7 + s.ph) * s.amp * 0.7;
          driftPos[i * 3] = bx;
          driftPos[i * 3 + 1] = s.y + Math.sin(time * 2.1 + s.ph) * 0.15;
          driftPos[i * 3 + 2] = bz;
        }
        driftGeo.attributes.position.needsUpdate = true;
      }
    },
  };
  return api;
}
