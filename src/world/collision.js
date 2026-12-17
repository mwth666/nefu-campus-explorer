// 2D collision in map coordinates (x = east meters, y = north meters)

export function pointInPolygon(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1];
    const xj = poly[j][0], yj = poly[j][1];
    if (((yi > y) !== (yj > y)) && (x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi)) inside = !inside;
  }
  return inside;
}

function closestOnSegment(px, py, ax, ay, bx, by) {
  const vx = bx - ax, vy = by - ay;
  const l2 = vx * vx + vy * vy;
  let t = l2 > 0 ? ((px - ax) * vx + (py - ay) * vy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return [ax + vx * t, ay + vy * t, t];
}

/** Closest point on polygon boundary and outward direction from that edge. */
export function closestPointOnPolygon(px, py, poly) {
  let best = null;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const [cx, cy] = closestOnSegment(px, py, a[0], a[1], b[0], b[1]);
    const d = Math.hypot(px - cx, py - cy);
    if (!best || d < best.d) {
      // edge normal candidates
      const ex = b[0] - a[0], ey = b[1] - a[1];
      const l = Math.hypot(ex, ey) || 1;
      best = { x: cx, y: cy, d, nx: ey / l, ny: -ex / l };
    }
  }
  return best;
}

export class CollisionWorld {
  constructor(boundary, opts = {}) {
    this.boundary = boundary;
    this.cell = opts.cell || 24;
    this.circleCell = opts.circleCell || 6;
    this.buildingBuckets = new Map();
    this.circleBuckets = new Map();
    this.segBuckets = new Map();
    this.segCell = opts.segCell || 8;
    this.buildings = [];
    this.circles = [];
    this.segments = [];
    this._stamp = 1;
  }

  _key(cx, cy, cell) { return cx * 73856093 ^ cy * 19349663; }

  addBuilding(poly, height, id = '') {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const [x, y] of poly) {
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
    const idx = this.buildings.length;
    this.buildings.push({ poly, height, id, minX, maxX, minY, maxY, stamp: 0 });
    const c = this.cell;
    for (let gx = Math.floor(minX / c); gx <= Math.floor(maxX / c); gx++) {
      for (let gy = Math.floor(minY / c); gy <= Math.floor(maxY / c); gy++) {
        const k = this._key(gx, gy, c);
        if (!this.buildingBuckets.has(k)) this.buildingBuckets.set(k, []);
        this.buildingBuckets.get(k).push(idx);
      }
    }
    return idx;
  }

  addCircle(x, y, r, tag = '') {
    if (r <= 0) return;
    const idx = this.circles.length;
    this.circles.push({ x, y, r, tag });
    const c = this.circleCell;
    for (let gx = Math.floor((x - r) / c); gx <= Math.floor((x + r) / c); gx++) {
      for (let gy = Math.floor((y - r) / c); gy <= Math.floor((y + r) / c); gy++) {
        const k = this._key(gx, gy, c);
        if (!this.circleBuckets.has(k)) this.circleBuckets.set(k, []);
        this.circleBuckets.get(k).push(idx);
      }
    }
  }

  /** 胶囊形墙段（两端点 + 半厚 r）：室内隔墙、外墙、台基围栏都用它；返回段索引（可用于开关门碰撞） */
  addSegment(ax, ay, bx, by, r = 0.16, tag = '') {
    const idx = this.segments.length;
    const minX = Math.min(ax, bx) - r, maxX = Math.max(ax, bx) + r;
    const minY = Math.min(ay, by) - r, maxY = Math.max(ay, by) + r;
    this.segments.push({ ax, ay, bx, by, r, minX, maxX, minY, maxY, stamp: 0, tag, disabled: false });
    const c = this.segCell, pad = r + 1.2;
    for (let gx = Math.floor((minX - pad) / c); gx <= Math.floor((maxX + pad) / c); gx++) {
      for (let gy = Math.floor((minY - pad) / c); gy <= Math.floor((maxY + pad) / c); gy++) {
        const k = this._key(gx, gy, c);
        if (!this.segBuckets.has(k)) this.segBuckets.set(k, []);
        this.segBuckets.get(k).push(idx);
      }
    }
    return idx;
  }

  /** 开 / 关某段碰撞（教室门用） */
  setSegmentEnabled(idx, on) {
    const sg = this.segments[idx];
    if (sg) sg.disabled = !on;
  }

  _nearSegments(x, y, r, stamp) {
    const c = this.segCell;
    const out = [];
    for (let gx = Math.floor((x - r) / c); gx <= Math.floor((x + r) / c); gx++) {
      for (let gy = Math.floor((y - r) / c); gy <= Math.floor((y + r) / c); gy++) {
        const b = this.segBuckets.get(this._key(gx, gy, c));
        if (!b) continue;
        for (const i of b) {
          const sg = this.segments[i];
          if (sg.stamp === stamp) continue;
          sg.stamp = stamp;
          if (sg.disabled) continue;
          if (x + r < sg.minX || x - r > sg.maxX || y + r < sg.minY || y - r > sg.maxY) continue;
          out.push(sg);
        }
      }
    }
    return out;
  }

  _nearBuildings(x, y, r, stamp) {
    const c = this.cell;
    const out = [];
    for (let gx = Math.floor((x - r) / c); gx <= Math.floor((x + r) / c); gx++) {
      for (let gy = Math.floor((y - r) / c); gy <= Math.floor((y + r) / c); gy++) {
        const b = this.buildingBuckets.get(this._key(gx, gy, c));
        if (!b) continue;
        for (const i of b) {
          const bl = this.buildings[i];
          if (bl.stamp === stamp) continue;
          bl.stamp = stamp;
          if (x + r < bl.minX || x - r > bl.maxX || y + r < bl.minY || y - r > bl.maxY) continue;
          out.push(bl);
        }
      }
    }
    return out;
  }

  _nearCircles(x, y, r, stamp) {
    const c = this.circleCell;
    const out = [];
    for (let gx = Math.floor((x - r) / c); gx <= Math.floor((x + r) / c); gx++) {
      for (let gy = Math.floor((y - r) / c); gy <= Math.floor((y + r) / c); gy++) {
        const b = this.circleBuckets.get(this._key(gx, gy, c));
        if (!b) continue;
        for (const i of b) {
          const cl = this.circles[i];
          if (cl.stamp === stamp) continue;
          cl.stamp = stamp;
          out.push(cl);
        }
      }
    }
    return out;
  }

  _pushInsideBoundary(x, y, margin) {
    if (pointInPolygon(x, y, this.boundary)) {
      // still check distance to boundary; we only clamp when really close to avoid glitches at fence posts
      const cp = closestPointOnPolygon(x, y, this.boundary);
      if (cp && cp.d < margin * 0.55) {
        // push inward: determine inside direction by testing which side the centre is
        // since point is inside, push away from edge in the direction that stays inside
        const n1x = x - cp.x, n1y = y - cp.y;
        const l = Math.hypot(n1x, n1y) || 1;
        return [cp.x + (n1x / l) * margin, cp.y + (n1y / l) * margin];
      }
      return [x, y];
    }
    const cp = closestPointOnPolygon(x, y, this.boundary);
    if (!cp) return [x, y];
    // push to closest boundary point plus inward normal; find inward direction by sampling
    const nx = -cp.nx, ny = -cp.ny;
    let tx = cp.x + nx * margin, ty = cp.y + ny * margin;
    if (!pointInPolygon(tx, ty, this.boundary)) {
      tx = cp.x - nx * margin; ty = cp.y - ny * margin;
    }
    return [tx, ty];
  }

  /** Resolve a movement step for a circle of `radius`. Returns resolved {x, y, hit}. */
  resolveMove(x, y, radius = 0.42) {
    let px = x, py = y, hit = false;
    for (let iter = 0; iter < 3; iter++) {
      this._stamp++;
      // circles
      const nearC = this._nearCircles(px, py, radius + 1.2, this._stamp);
      for (const cl of nearC) {
        const dx = px - cl.x, dy = py - cl.y;
        const minD = radius + cl.r;
        const d2 = dx * dx + dy * dy;
        if (d2 < minD * minD) {
          const d = Math.sqrt(d2) || 0.0001;
          px = cl.x + (dx / d) * minD;
          py = cl.y + (dy / d) * minD;
          hit = true;
        }
      }
      // segments (walls & furniture)
      this._stamp++;
      const nearS = this._nearSegments(px, py, radius + 0.2, this._stamp);
      for (const sg of nearS) {
        const [cx, cy] = closestOnSegment(px, py, sg.ax, sg.ay, sg.bx, sg.by);
        const dx = px - cx, dy = py - cy;
        const minD = radius + sg.r;
        const d2 = dx * dx + dy * dy;
        if (d2 < minD * minD) {
          const d = Math.sqrt(d2) || 0.0001;
          px = cx + (dx / d) * minD;
          py = cy + (dy / d) * minD;
          hit = true;
        }
      }
      // buildings
      this._stamp++;
      const nearB = this._nearBuildings(px, py, radius + 0.5, this._stamp);
      for (const bl of nearB) {
        const inside = pointInPolygon(px, py, bl.poly);
        if (inside) {
          const cp = closestPointOnPolygon(px, py, bl.poly);
          if (cp) {
            // push from closest edge point away inside
            let dx = px - cp.x, dy = py - cp.y;
            let d = Math.hypot(dx, dy);
            if (d < 1e-4) { dx = cp.nx; dy = cp.ny; d = 1; }
            px = cp.x + (dx / d) * (radius + 0.02);
            py = cp.y + (dy / d) * (radius + 0.02);
            hit = true;
          }
        } else {
          const cp = closestPointOnPolygon(px, py, bl.poly);
          if (cp && cp.d < radius) {
            let dx = px - cp.x, dy = py - cp.y;
            let d = Math.hypot(dx, dy);
            if (d < 1e-4) { dx = cp.nx; dy = cp.ny; d = 1; }
            px = cp.x + (dx / d) * radius;
            py = cp.y + (dy / d) * radius;
            hit = true;
          }
        }
      }
      // boundary
      const [bx, by] = this._pushInsideBoundary(px, py, radius + 0.35);
      if (Math.abs(bx - px) > 1e-4 || Math.abs(by - py) > 1e-4) hit = true;
      px = bx; py = by;
    }
    return { x: px, y: py, hit };
  }

  /** True when a camera point (with height) is blocked. */
  cameraBlocked(x, y, yWorld, radius = 0.4) {
    this._stamp++;
    const nearB = this._nearBuildings(x, y, radius + 0.2, this._stamp);
    for (const bl of nearB) {
      if (yWorld > bl.height + 1.5) continue;
      if (pointInPolygon(x, y, bl.poly)) return true;
      const cp = closestPointOnPolygon(x, y, bl.poly);
      if (cp && cp.d < radius) return true;
    }
    this._stamp++;
    const nearS = this._nearSegments(x, y, radius + 0.2, this._stamp);
    for (const sg of nearS) {
      const [cx, cy] = closestOnSegment(x, y, sg.ax, sg.ay, sg.bx, sg.by);
      const dx = x - cx, dy = y - cy;
      const minD = radius + sg.r;
      if (dx * dx + dy * dy < minD * minD) return true;
    }
    return false;
  }

  insideBoundary(x, y) {
    return pointInPolygon(x, y, this.boundary);
  }
}
