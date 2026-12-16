import * as THREE from 'three';

export const TAU = Math.PI * 2;

export function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeRng(seed) {
  const r = mulberry32(typeof seed === 'string' ? hashString(seed) : seed);
  const f = () => r();
  f.range = (a, b) => a + (b - a) * r();
  f.int = (a, b) => Math.floor(a + (b - a + 1) * r());
  f.pick = (arr) => arr[Math.floor(r() * arr.length)];
  f.chance = (p) => r() < p;
  f.sign = () => (r() < 0.5 ? -1 : 1);
  return f;
}

export function createCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export function nextFrame() {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export function damp(current, target, lambda, dt) {
  return lerp(current, target, 1 - Math.exp(-lambda * dt));
}
export function angleLerp(a, b, t) {
  let d = ((b - a + Math.PI) % TAU + TAU) % TAU - Math.PI;
  return a + d * t;
}
export function angleDelta(from, to) {
  return ((to - from + Math.PI) % TAU + TAU) % TAU - Math.PI;
}

/** Map coords (meters east/north) -> world coords (x, 0, -y). */
export function mapToWorld(x, y, out = new THREE.Vector3()) {
  return out.set(x, 0, -y);
}
export function worldToMap(x, z) {
  return [x, -z];
}

/** Rotation around Y so local +X points along the map angle `deg` (map y = north). */
export function yawFromMapAngle(deg) {
  const r = (deg * Math.PI) / 180;
  return r;
}

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 6) {
  let line = '';
  let lines = 0;
  for (const ch of text) {
    if (ch === '\n') {
      ctx.fillText(line, x, y + lines * lineHeight);
      line = '';
      lines++;
      if (lines >= maxLines) return lines;
      continue;
    }
    const test = line + ch;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, y + lines * lineHeight);
      line = ch;
      lines++;
      if (lines >= maxLines) return lines;
    } else {
      line = test;
    }
  }
  if (line && lines < maxLines) {
    ctx.fillText(line, x, y + lines * lineHeight);
    lines++;
  }
  return lines;
}

export function makeCanvasTexture(canvas, opts = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  const {
    srgb = true,
    repeat = true,
    anisotropy = 8,
    minFilter = THREE.LinearMipmapLinearFilter,
    magFilter = THREE.LinearFilter,
    generateMipmaps = true,
  } = opts;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.anisotropy = anisotropy;
  tex.minFilter = minFilter;
  tex.magFilter = magFilter;
  tex.generateMipmaps = generateMipmaps;
  tex.needsUpdate = true;
  return tex;
}

/** Build a ribbon (flat mesh) along a 2D polyline in map coordinates. */
export function ribbonGeometry(pts, width, y = 0, closed = false, uvScale = 0.25) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const n = pts.length;
  if (n < 2) return null;
  const half = width / 2;
  let dist = 0;
  const segs = closed ? n : n - 1;
  // compute per-vertex normals (miter for inner joins)
  const normals = [];
  for (let i = 0; i < n; i++) {
    const prev = i > 0 ? pts[i - 1] : closed ? pts[n - 1] : null;
    const next = i < n - 1 ? pts[i + 1] : closed ? pts[0] : null;
    let n1 = null;
    let n2 = null;
    if (prev) {
      const dx = pts[i][0] - prev[0];
      const dy = pts[i][1] - prev[1];
      const l = Math.hypot(dx, dy) || 1;
      n1 = [-dy / l, dx / l];
    }
    if (next) {
      const dx = next[0] - pts[i][0];
      const dy = next[1] - pts[i][1];
      const l = Math.hypot(dx, dy) || 1;
      n2 = [-dy / l, dx / l];
    }
    if (!n1) n1 = n2;
    if (!n2) n2 = n1;
    let nx = n1[0] + n2[0];
    let ny = n1[1] + n2[1];
    const l = Math.hypot(nx, ny) || 1;
    nx /= l;
    ny /= l;
    const dot = nx * n1[0] + ny * n1[1];
    const miter = Math.min(2.2, 1 / Math.max(0.35, dot));
    normals.push([nx * miter, ny * miter]);
  }
  for (let i = 0; i < n; i++) {
    const [x, yMap] = pts[i];
    const [nx, ny] = normals[i];
    if (i > 0) dist += Math.hypot(x - pts[i - 1][0], yMap - pts[i - 1][1]);
    const lx = x + nx * half;
    const ly = yMap + ny * half;
    const rx = x - nx * half;
    const ry = yMap - ny * half;
    positions.push(lx, y, -ly, rx, y, -ry);
    const v = dist * uvScale;
    uvs.push(0, v, width * uvScale, v);
    if (i < segs) {
      const k = i * 2;
      indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
  if (closed) {
    // stitch last to first
    const k = (n - 1) * 2;
    indices.push(k, k + 1, 0, k + 1, 1, 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  // make sure normals point up (ribbon might be reversed)
  const norm = g.attributes.normal;
  if (norm.getY(0) < 0) {
    const idx = g.index.array;
    for (let i = 0; i < idx.length; i += 3) {
      const tmp = idx[i + 1];
      idx[i + 1] = idx[i + 2];
      idx[i + 2] = tmp;
    }
    g.computeVertexNormals();
  }
  return g;
}

/** 2D polygon (map coords) -> flat ShapeGeometry in world space at height y. */
export function polygonGeometry(poly, y = 0, uvScale = 0.1) {
  const shape = new THREE.Shape();
  poly.forEach(([x, ym], i) => {
    if (i === 0) shape.moveTo(x, -ym);
    else shape.lineTo(x, -ym);
  });
  shape.closePath();
  const g = new THREE.ShapeGeometry(shape);
  g.rotateX(-Math.PI / 2);
  // after rotateX(-90): shape (x, yShape) -> world (x, 0, -yShape)? verify: rotX(-90) maps (x,y,0)->(x,0,-y)
  // shape used yShape = -ym so world z = -yShape = ym... fix below by direct XY->XZ mapping instead.
  g.dispose();
  const g2 = new THREE.ShapeGeometry(shape);
  // Build manually in XZ from shape triangulation
  const pos = g2.attributes.position;
  const uv = g2.attributes.uv;
  const out = new Float32Array(pos.count * 3);
  const outUv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const sx = pos.getX(i);
    const sy = pos.getY(i); // = -ym
    out[i * 3] = sx;
    out[i * 3 + 1] = y;
    out[i * 3 + 2] = sy; // world z = -ym = sy
    outUv[i * 2] = sx * uvScale;
    outUv[i * 2 + 1] = sy * uvScale;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(out, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(outUv, 2));
  const idx = g2.index ? Array.from(g2.index.array) : null;
  if (idx) geo.setIndex(idx);
  else geo.setIndex([...Array(pos.count).keys()]);
  g2.dispose();
  // ShapeGeometry triangulation has CCW winding when viewed from +Z of shape plane; in XZ plane with y up,
  // we need triangles facing up. Check first triangle normal.
  geo.computeVertexNormals();
  const nrm = geo.attributes.normal;
  if (nrm.count > 0 && nrm.getY(0) < 0) {
    const arr = geo.index.array;
    for (let i = 0; i < arr.length; i += 3) {
      const t = arr[i + 1];
      arr[i + 1] = arr[i + 2];
      arr[i + 2] = t;
    }
    geo.index.needsUpdate = true;
    geo.computeVertexNormals();
  }
  return geo;
}

export function colorToCss(c) {
  return '#' + c.getHexString();
}
