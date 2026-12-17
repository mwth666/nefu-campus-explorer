import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createCanvas, makeCanvasTexture } from './util.js';
import { makeSignMesh, CN_SERIF, CN_SANS, CN_KAI } from './signs.js';
import { interiorKeyOf } from './interiors.js';

const D2R = Math.PI / 180;

// ----------------------------------------------------------------------------- geometry helpers
function facadeBoxGeometry(w, h, d, tileW, tileH) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(0, h / 2, 0);
  const pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const nx = Math.abs(nor.getX(i)), ny = Math.abs(nor.getY(i)), nz = Math.abs(nor.getZ(i));
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    let u, v;
    if (nx >= ny && nx >= nz) { u = z / tileW; v = y / tileH; }
    else if (nz >= nx && nz >= ny) { u = x / tileW; v = y / tileH; }
    else { u = x / tileW; v = z / tileW; }
    uv.setXY(i, u, v);
  }
  return g;
}

function hipRoofGeometry(w, d, h, ridgeFrac = 0.62, ridgeDepth = 1.4) {
  const rw = (w * ridgeFrac) / 2, rd = ridgeDepth / 2;
  const hw = w / 2, hd = d / 2;
  const v = [
    [-hw, 0, -hd], [hw, 0, -hd], [hw, 0, hd], [-hw, 0, hd], // base
    [-rw, h, -rd], [rw, h, -rd], [rw, h, rd], [-rw, h, rd], // ridge
  ];
  const tris = [
    [3, 2, 6], [3, 6, 7], // front
    [1, 0, 4], [1, 4, 5], // back
    [2, 1, 5], [2, 5, 6], // right
    [0, 3, 7], [0, 7, 4], // left
    [7, 6, 5], [7, 5, 4], // top
  ];
  const arr = [];
  for (const t of tris) for (const idx of t) arr.push(...v[idx]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((arr.length / 3) * 2).map((_, i) => (i % 2) * 0.5), 2));
  g.computeVertexNormals();
  return g;
}

function gableRoofGeometry(w, d, h, thickness = 0.22) {
  const hw = w / 2, hd = d / 2;
  const ridge = h;
  // two slopes as thin slabs (box-like) to avoid backface issues
  const geos = [];
  const slopeLen = Math.hypot(hd, h);
  const angle = Math.atan2(h, hd);
  for (const side of [-1, 1]) {
    const g = new THREE.BoxGeometry(w, thickness, slopeLen + 0.15);
    g.rotateX(side * angle);
    g.translate(0, ridge / 2, (side * hd) / 2);
    geos.push(g);
  }
  // gable end triangles
  for (const side of [-1, 1]) {
    const shape = new THREE.Shape();
    shape.moveTo(-hd, 0); shape.lineTo(hd, 0); shape.lineTo(0, ridge); shape.closePath();
    const g = new THREE.ShapeGeometry(shape);
    g.rotateY(Math.PI / 2);
    g.translate((side * hw), 0, 0);
    geos.push(g);
  }
  return mergeGeometries(geos, false);
}

function starShape(outer = 1, inner = 0.42) {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

// ----------------------------------------------------------------------------- hero kit
class HeroKit {
  constructor(ctx, obb) {
    this.ctx = ctx;
    this.obb = obb;
    this.walls = new Map();
    this.roofs = [];
    this.plain = new Map();
    this.group = new THREE.Group();
    this.group.position.set(obb.x, 0, -obb.y);
    this.group.rotation.y = obb.a * D2R;
  }
  _push(map, key, geo) {
    // merging requires a uniform index layout: convert everything to non-indexed
    if (geo.index) {
      const ni = geo.toNonIndexed();
      geo.dispose();
      geo = ni;
    }
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(geo);
  }
  facade(styleKey, w, h, d, px = 0, baseY = 0, pz = 0, ry = 0) {
    const st = this.ctx.styles[styleKey] || this.ctx.styles.cream;
    const g = facadeBoxGeometry(w, h, d, st.tileW, st.tileH);
    if (ry) g.rotateY(ry);
    g.translate(px, baseY, pz);
    this._push(this.walls, styleKey, g);
    return g;
  }
  roof(w, h, d, px, baseY, pz, key = 'roofDark', ry = 0) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (ry) g.rotateY(ry);
    g.translate(px, baseY + h / 2, pz);
    this._push(this.plain, key, g);
  }
  box(key, w, h, d, px, py, pz, ry = 0, rx = 0, rz = 0) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (rx) g.rotateX(rx);
    if (rz) g.rotateZ(rz);
    if (ry) g.rotateY(ry);
    g.translate(px, py, pz);
    this._push(this.plain, key, g);
  }
  cyl(key, rTop, rBot, h, seg, px, py, pz, rz = 0, rx = 0) {
    const g = new THREE.CylinderGeometry(rTop, rBot, h, seg);
    if (rx) g.rotateX(rx);
    if (rz) g.rotateZ(rz);
    g.translate(px, py, pz);
    this._push(this.plain, key, g);
  }
  raw(key, geo, px = 0, py = 0, pz = 0) {
    geo.translate(px, py, pz);
    this._push(this.plain, key, geo);
  }
  // 局部坐标盒子：先按局部偏移平移，再绕 (ox,oy,oz) 旋转 ry，最后平移到 (ox,oy,oz)
  boxL(key, ox, oy, oz, ry, lx, ly, lz, w, h, d) {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(lx, ly, lz);
    if (ry) g.rotateY(ry);
    g.translate(ox, oy, oz);
    this._push(this.plain, key, g);
  }
  torus(key, px, py, pz, R, tube, seg = 24, tseg = 8, rx = 0) {
    const g = new THREE.TorusGeometry(R, tube, tseg, seg);
    if (rx) g.rotateX(rx);
    g.translate(px, py, pz);
    this._push(this.plain, key, g);
  }
  hipRoof(w, d, h, px, baseY, pz, key = 'roofSlate', ridgeFrac = 0.62, ridgeDepth = 1.4) {
    const g = hipRoofGeometry(w, d, h, ridgeFrac, ridgeDepth);
    g.translate(px, baseY, pz);
    this._push(this.plain, key, g);
  }
  addSign(opts, w, h, px, py, pz, ry = 0) {
    const mesh = makeSignMesh(opts, w, h);
    mesh.position.set(px, py, pz);
    mesh.rotation.y = ry;
    this.group.add(mesh);
    return mesh;
  }
  finish() {
    for (const [styleKey, geos] of this.walls) {
      if (!geos.length) continue;
      const merged = mergeGeometries(geos, false);
      for (const g of geos) g.dispose();
      const mesh = new THREE.Mesh(merged, this.ctx.styles[styleKey].material);
      mesh.castShadow = true; mesh.receiveShadow = true;
      this.group.add(mesh);
    }
    for (const [key, geos] of this.plain) {
      if (!geos.length) continue;
      const merged = mergeGeometries(geos, false);
      for (const g of geos) g.dispose();
      if (!merged) continue;
      const mat = this.ctx.mats[key] || this.ctx.mats.trimCream;
      const mesh = new THREE.Mesh(merged, mat);
      const noShadow = key === 'glass' || key === 'lobbyGlass' || key === 'glassWarm' || key === 'windowDark';
      mesh.castShadow = !noShadow; mesh.receiveShadow = true;
      this.group.add(mesh);
    }
    this.ctx.root.add(this.group);
    return this.group;
  }
}

// ----------------------------------------------------------------------------- hero builders
/**
 * 带门洞的立面盒子：把 facade 拆成 左 / 右 / 上 三块，中间留出可通行的门洞。
 * door = { w, h, y0? }：门洞宽、高与下沿高度（y0 相对 baseY，默认 0；用于二层入口）。
 */
function facadeWithDoor(k, style, w, h, d, px, baseY, pz, door) {
  if (!door) { k.facade(style, w, h, d, px, baseY, pz); return; }
  // 把实心立面盒子改成「空心外壳」：前墙留出门洞（真实厚度 0.4m），后 / 左右 / 顶用薄墙板围合，
  // 室内房间就藏在外壳里；这样从门外看进去是门洞，而不是贯穿整栋楼的隧道。
  const t = 0.4;
  const zF = pz + d / 2, zB = pz - d / 2;
  const xL = px - w / 2, xR = px + w / 2;
  const yB = baseY, yT = baseY + h;
  const dw = door.w, dh = door.h;
  const y0 = yB + (door.y0 || 0);
  // 前墙（门洞左右 + 下方 + 上方）
  const sideW = (w - dw) / 2;
  if (sideW > 0.01) {
    k.facade(style, sideW, h, t, xL + sideW / 2, yB, zF - t / 2);
    k.facade(style, sideW, h, t, xR - sideW / 2, yB, zF - t / 2);
  }
  if (y0 - yB > 0.01) k.facade(style, dw, y0 - yB, t, px, yB, zF - t / 2);
  if (yT - y0 - dh > 0.01) k.facade(style, dw, yT - y0 - dh, t, px, y0 + dh, zF - t / 2);
  // 后墙
  k.facade(style, w, h, t, px, yB, zB + t / 2);
  // 左右侧墙（夹在后墙与前墙之间）+ 顶板
  const midD = d - 2 * t;
  if (midD > 0.01) {
    k.facade(style, t, h, midD, xL + t / 2, yB, pz);
    k.facade(style, t, h, midD, xR - t / 2, yB, pz);
    k.facade(style, w - 2 * t, t, midD, px, yT - t, pz);
  }
}

/**
 * 玻璃幕墙 + 门洞：把一块玻璃盒子拆成 左 / 右 / 上 / 下 四块，中间留出入口。
 * w,h,d 与 k.box 相同（h 为总高、cy 为中心高度），openW 为门洞宽，openY0/openY1 为门洞上下沿。
 */
function glassPortal(k, key, w, h, d, cy, z, openW, openY0, openY1) {
  const y0 = cy - h / 2, y1 = cy + h / 2;
  const sideW = (w - openW) / 2;
  if (sideW > 0.02) {
    k.box(key, sideW, h, d, -(openW / 2 + sideW / 2), cy, z);
    k.box(key, sideW, h, d, openW / 2 + sideW / 2, cy, z);
  }
  const topH = y1 - openY1;
  if (topH > 0.02) k.box(key, openW, topH, d, 0, openY1 + topH / 2, z);
  const botH = openY0 - y0;
  if (botH > 0.02) k.box(key, openW, botH, d, 0, y0 + botH / 2, z);
}

function buildMain(k, obb) {
  const W = obb.w, D = obb.d;
  // podium
  k.box('baseStone', 154, 0.9, 52, 0, 0.45, 4);
  // portico podium extension and steps
  k.box('baseStone', 42, 0.9, 9, 0, 0.45, 26.5);
  for (let i = 0; i < 4; i++) {
    const h = 0.9 - (i + 1) * 0.18;
    k.box('baseStone', 38 - i * 0.8, h, 1.25, 0, h / 2, 31.2 + i * 1.25);
  }
  // main masses (6 floors of 3.6 m)
  // centre block（带入口门洞，可直接走进一层大厅）
  facadeWithDoor(k, 'cream', 40, 21.6, 30, 0, 0, 3, { w: 4.2, h: 4.5 });
  k.facade('cream', 34, 21.6, 20, -37, 0, -6);   // left wing
  k.facade('cream', 34, 21.6, 20, 37, 0, -6);    // right wing
  k.facade('cream', 22, 21.6, 34, -64, 0, 3);    // left pavilion
  k.facade('cream', 22, 21.6, 34, 64, 0, 3);     // right pavilion
  k.facade('cream', 124, 14.4, 16, 0, 0, -24.2); // rear block (4 floors)

  // roof slabs and cornices
  k.roof(42, 0.55, 32.4, 0, 21.6, 3);
  k.roof(36, 0.5, 22.4, -37, 21.6, -6);
  k.roof(36, 0.5, 22.4, 37, 21.6, -6);
  k.roof(24.2, 0.5, 36.4, -64, 21.6, 3);
  k.roof(24.2, 0.5, 36.4, 64, 21.6, 3);
  k.roof(126, 0.5, 17.6, 0, 14.4, -24.2);
  k.roof(118, 0.35, 1.2, 0, 21.9, -24.2, 'trimCream');
  // pavilion roof pavilions/attic storey
  k.box('trimCream', 18, 2.2, 26, -64, 23.9, 3);
  k.box('trimCream', 18, 2.2, 26, 64, 23.9, 3);
  k.roof(19.4, 0.4, 27.4, -64, 25.0, 3, 'roofSlate');
  k.roof(19.4, 0.4, 27.4, 64, 25.0, 3, 'roofSlate');
  // long horizontal cornice lines
  for (const x of [-37, 37]) {
    k.box('trimCream', 35, 0.55, 1.0, x, 21.45, 4.25);
    k.box('trimCream', 35, 0.4, 1.0, x, 14.5, 4.25);
    k.box('trimCream', 35, 0.4, 1.0, x, 7.2, 4.25);
  }
  k.box('trimCream', 41, 0.55, 1.0, 0, 21.45, 18.25);
  // vertical piers on the centre block and pavilions
  for (const x of [-19.2, -10, 10, 19.2]) k.box('trimCream', 1.7, 21.6, 0.7, x, 10.8, 17.9);
  for (const sx of [-64, 64]) {
    for (const dx of [-10, 10]) k.box('trimCream', 1.4, 21.6, 0.7, sx + dx, 10.8, 20.15);
    k.box('trimCream', 22.6, 0.6, 0.9, sx, 21.45, 20.15);
  }

  // grand entrance portico
  const colX = [-13, -7.8, -2.6, 2.6, 7.8, 13];
  for (const x of colX) {
    k.box('trimCream', 2.1, 0.45, 2.1, x, 1.12, 25.6);
    k.cyl('trimCream', 0.72, 0.82, 9.1, 14, x, 5.85, 25.6);
    k.box('trimCream', 2.0, 0.45, 2.0, x, 10.55, 25.6);
    // pilaster engaged to the wall
    k.box('trimCream', 1.6, 21.6, 1.0, x * 0.88, 10.8, 18.35);
  }
  // portico entablature + balcony
  k.box('trimCream', 32.5, 1.55, 9.4, 0, 11.55, 22.9);
  k.box('trimCream', 34.0, 0.35, 10.6, 0, 12.48, 22.9);
  k.box('trimCream', 31.0, 0.55, 0.8, 0, 10.75, 27.55);
  k.box('roofDark', 28, 0.45, 8.4, 0, 12.85, 23.2, 0, 0, 0);
  // lobby door wall behind columns（中间留出入口门洞）
  glassPortal(k, 'lobbyGlass', 11.5, 8.4, 0.4, 5.1, 18.25, 4.2, 0.9, 4.5);
  for (const x of [-5.8, -2.9, 2.9, 5.8]) k.box('trimCream', 0.28, 8.4, 0.55, x, 5.1, 18.3);
  k.box('trimCream', 4.34, 0.26, 0.62, 0, 4.63, 18.3);
  k.box('trimCream', 12.2, 0.4, 0.6, 0, 9.3, 18.3);
  k.addSign({
    text: '东北林业大学', width: 1280, height: 170, color: '#f0cd8a', font: `700 118px ${CN_SERIF}`,
    stroke: 'rgba(40,26,8,0.85)', strokeWidth: 14, letterSpacing: 14,
  }, 17.5, 2.32, 0, 13.9, 27.75);

  // stepped central tower
  k.facade('cream', 26, 7.2, 24, 0, 21.6, 5);
  k.roof(27.6, 0.55, 25.6, 0, 28.65, 5, 'trimCream');
  for (const x of [-12.2, 12.2]) {
    k.box('trimCream', 1.8, 7.2, 0.8, x, 25.2, 17.05);
    k.box('trimCream', 1.8, 7.2, 0.8, x, 25.2, -7.05);
  }
  // second tower stage
  k.facade('cream', 18, 7.2, 17, 0, 29.2, 5);
  k.roof(20.6, 0.6, 19.6, 0, 36.25, 5, 'trimCream');
  for (const x of [-8.2, 8.2]) {
    k.box('trimCream', 1.4, 7.2, 0.8, x, 32.8, 13.65);
    k.box('trimCream', 1.4, 7.2, 0.8, x, 32.8, -3.65);
  }
  // medallion on tower front
  const ring = new THREE.TorusGeometry(2.1, 0.32, 8, 28);
  k.raw('trimCream', ring, 0, 32.8, 13.85);
  const disc = new THREE.CylinderGeometry(1.95, 1.95, 0.25, 28);
  disc.rotateX(Math.PI / 2);
  k.raw('roofSlate', disc, 0, 32.8, 13.72);
  // clock-like mark
  k.box('trimCream', 0.22, 1.45, 0.18, 0, 33.15, 13.92);
  k.box('trimCream', 0.95, 0.2, 0.18, 0.32, 32.8, 13.92);
  // lantern stage
  k.box('trimCream', 12, 4.8, 11.5, 0, 38.9, 5);
  for (const x of [-3.2, 0, 3.2]) {
    k.box('windowDark', 1.3, 3.2, 0.18, x, 38.9, 10.82);
    k.box('windowDark', 1.2, 3.2, 0.18, x, 38.9, -0.82);
  }
  k.box('windowDark', 0.18, 3.2, 1.2, 6.06, 38.9, 3.4);
  k.box('windowDark', 0.18, 3.2, 1.2, 6.06, 38.9, 6.6);
  k.box('windowDark', 0.18, 3.2, 1.2, -6.06, 38.9, 3.4);
  k.box('windowDark', 0.18, 3.2, 1.2, -6.06, 38.9, 6.6);
  k.roof(14, 0.5, 13.5, 0, 41.3, 5, 'trimCream');
  // spire roof
  k.hipRoof(12.6, 12.0, 5.2, 0, 41.8, 5, 'roofSlate', 0.22, 0.8);
  k.cyl('gold', 0.32, 0.6, 1.1, 10, 0, 46.8, 5);
  k.cyl('gold', 0.06, 0.24, 6.8, 8, 0, 50.7, 5);
  const ball = new THREE.SphereGeometry(0.42, 14, 10);
  k.raw('gold', ball, 0, 54.2, 5);
  // red star emblem near the top (both faces)
  const starGeo = new THREE.ExtrudeGeometry(starShape(1.45, 0.62), { depth: 0.22, bevelEnabled: false });
  k.raw('redStar', starGeo, 0, 50.2, 5.1);
  const starGeo2 = new THREE.ExtrudeGeometry(starShape(1.45, 0.62), { depth: 0.22, bevelEnabled: false });
  starGeo2.rotateY(Math.PI);
  k.raw('redStar', starGeo2, 0, 50.2, 4.9);

  // rooftop details
  k.roof(6, 1.6, 4, -40, 21.6, -10, 'roofUnit');
  k.roof(5, 1.2, 3.4, 42, 21.6, -12, 'roofUnit');
  k.roof(4, 1.4, 3, -66, 26.2, 0, 'roofUnit');
  k.roof(4, 1.2, 3, 66, 26.2, 8, 'roofUnit');

  // warm facade uplights (sprite glows added in props)
  return {};
}

function addHipBlock(k, obb, opts) {
  const { style = 'cream', floors = 6, D = 22, H: forceH = null, roofH = 4.0, overhang = 2.4, topRidge = 0.62, door = null } = opts;
  const st = k.ctx.styles[style];
  const H = forceH ?? floors * st.floorH;
  const W = obb.w - 2.0;
  // base and cornice
  k.box('baseStone', W + 2.4, 1.0, D + 2.2, 0, 0.5, 0);
  facadeWithDoor(k, style, W, H, D, 0, 0, 0, door);
  k.box('trimCream', W + 2.2, 0.55, D + 2.2, 0, H + 0.2, 0);
  if (opts.flatRoof) {
    // 现代平屋顶：深色挑檐底面 + 浅色檐口板 + 屋面设备
    const oh = opts.flatRoof.overhang ?? 4.6, slab = opts.flatRoof.slab ?? 0.55;
    k.box('roofDark', W + oh * 2, 0.26, D + oh * 2, 0, H + 0.46, 0);
    k.box('trimWhite', W + oh * 2 + 0.5, slab, D + oh * 2 + 0.5, 0, H + 0.59 + slab / 2, 0);
    k.box('roofSlate', W - 6, 0.32, D - 6, 0, H + 0.59 + slab + 0.16, 0);
    k.box('trimWhite', W * 0.4, 2.4, D * 0.48, 0, H + 0.59 + slab + 1.5, -2);
    k.box('roofDark', W * 0.4 + 0.7, 0.22, D * 0.48 + 0.7, 0, H + 0.59 + slab + 2.8, -2);
    for (const x of [-W * 0.3, W * 0.3]) k.box('roofUnit', 4.4, 1.3, 3.4, x, H + 0.59 + slab + 0.8, -6);
  } else {
    // hipped roof
    k.hipRoof(W + overhang * 2, D + overhang * 2, roofH, 0, H + 0.45, 0, 'roofSlate', topRidge, 1.5);
    // eave shadow strip
    k.box('trimCream', W + overhang * 2 + 0.2, 0.22, D + overhang * 2 + 0.2, 0, H + 0.5, 0);
  }
  return { W, H, D };
}

function buildJinxiu(k, obb) {
  const { W, H, D } = addHipBlock(k, obb, { style: 'cream', D: 22, roofH: 3.6, overhang: 2.2, topRidge: 0.64, door: { w: 4.1, h: 4.25 } });
  const fz = D / 2;
  // entrance portico
  k.box('trimCream', 21, 0.7, 6.0, 0, 7.3, fz + 2.7);
  k.box('trimCream', 23, 0.28, 7.0, 0, 7.78, fz + 2.7);
  for (const x of [-9.2, 9.2]) {
    k.box('trimCream', 1.0, 7.0, 1.0, x, 3.5, fz + 4.9);
    k.box('baseStone', 1.3, 0.5, 1.3, x, 0.25, fz + 4.9);
  }
  glassPortal(k, 'lobbyGlass', 12.5, 5.9, 0.5, 3.15, fz + 0.28, 4.1, 0.2, 4.25);
  for (const x of [-6.2, -3.1, 3.1, 6.2]) k.box('trimCream', 0.25, 5.9, 0.65, x, 3.15, fz + 0.32);
  k.box('trimCream', 4.24, 0.24, 0.62, 0, 4.37, fz + 0.32);
  for (let i = 0; i < 3; i++) {
    const h = 0.54 - i * 0.18;
    k.box('baseStone', 24 + i * 1.0, h, 1.3, 0, h / 2, fz + 6.2 + i * 1.25);
  }
  // facade vertical piers
  for (const x of [-44, -22, 22, 44]) k.box('trimCream', 1.5, H, 0.55, x, H / 2, fz + 0.1);
  // sign
  k.addSign({ text: '锦绣楼', width: 800, height: 200, color: '#f0cc88', font: `700 136px ${CN_SERIF}`, stroke: 'rgba(45,28,10,0.9)', strokeWidth: 12, letterSpacing: 10 },
    9.2, 2.3, 0, 11.4, fz + 0.45);
  // small roof dormers
  for (const x of [-38, 38]) {
    k.box('trimCream', 5.5, 2.2, 3.0, x, H + 2.0, 3.2);
    k.hipRoof(6.4, 3.6, 1.1, x, H + 3.1, 3.2, 'roofSlate', 0.4, 0.6);
    k.box('windowDark', 3.2, 1.1, 0.15, x, H + 2.0, 4.74);
  }
  // 屋顶中央圆形玻璃厅（实景图顶部标志性的圆筒形玻璃塔）
  {
    const rz = 1.5, b0 = H + 0.45, b1 = H + 0.95, t1 = H + 5.15;
    k.cyl('trimCream', 8.3, 8.6, b1 - b0, 28, 0, (b0 + b1) / 2, rz);
    k.cyl('lobbyGlass', 7.55, 7.7, t1 - b1, 28, 0, (b1 + t1) / 2, rz);
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      k.box('trimCream', 0.26, t1 - b1, 0.3, Math.cos(a) * 7.66, (b1 + t1) / 2, rz + Math.sin(a) * 7.66, -a);
    }
    k.cyl('trimCream', 8.45, 8.45, 0.55, 28, 0, t1 + 0.275, rz);
    k.torus('trimCream', 0, t1 + 1.0, rz, 7.85, 0.07, 36, 6, Math.PI / 2);
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      k.box('trimCream', 0.1, 0.45, 0.1, Math.cos(a) * 7.85, t1 + 0.78, rz + Math.sin(a) * 7.85, -a);
    }
    k.cyl('roofSlate', 0.5, 7.4, 1.2, 28, 0, t1 + 1.15, rz);
    k.cyl('gold', 0.08, 0.14, 1.3, 10, 0, t1 + 2.35, rz);
  }
  // 入口上方的圆形校徽
  k.torus('brass', 0, 9.3, fz + 0.38, 1.2, 0.11, 36, 8);
  {
    const d = new THREE.CylinderGeometry(1.08, 1.08, 0.14, 32);
    d.rotateX(Math.PI / 2);
    k.raw('lobbyGlass', d, 0, 9.3, fz + 0.36);
  }
}

function buildDanqing(k, obb) {
  // 真实楼层：地上十层，每层 3.6m；正门开在二层（台基 1.0m + 一个层高 = 4.6m）
  const FH = 3.6, LAND_Y = 1.0 + FH;
  const { W, H, D } = addHipBlock(k, obb, {
    style: 'cream', D: 29, floors: 10,
    flatRoof: { overhang: 5.4, slab: 0.6 },
    door: { w: 4.2, h: 4.45, y0: LAND_Y },
  });
  const fz = D / 2;
  // 十层的水平腰线（只贴外墙面，不穿过室内）
  for (let y = FH; y < H - 0.2; y += FH) {
    k.box('trimCream', W + 0.5, 0.18, 0.34, 0, y, fz + 0.12);
    k.box('trimCream', W + 0.5, 0.18, 0.34, 0, y, -fz - 0.12);
    k.box('trimCream', 0.34, 0.18, D + 0.5, -W / 2 - 0.12, y, 0);
    k.box('trimCream', 0.34, 0.18, D + 0.5, W / 2 + 0.12, y, 0);
  }
  // pilasters along the long facade
  for (let x = -96; x <= 96; x += 19.2) {
    if (Math.abs(x) < 15) continue;
    k.box('trimCream', 1.5, H, 0.55, x, H / 2, fz + 0.12);
  }
  k.box('trimCream', W + 0.6, 0.55, D + 0.6, 0, H / 2 + 1.8, 0);
  // 通高玻璃中庭（二层门廊之上，对应实景图中央的竖向玻璃幕墙）
  {
    const gy0 = LAND_Y + 5.35, gy1 = H - 0.45;
    k.box('glassWarm', 14, gy1 - gy0, 0.24, 0, (gy0 + gy1) / 2, fz + 0.13);
    for (const x of [-7, -3.5, 0, 3.5, 7]) k.box('trimCream', 0.34, gy1 - gy0, 0.36, x, (gy0 + gy1) / 2, fz + 0.2);
    for (let y = gy0 + 3.6; y < gy1 - 0.5; y += 3.6) k.box('trimCream', 14.4, 0.2, 0.4, 0, y, fz + 0.2);
  }
  // 门廊上方的红色条幅（实景图入口处的红底横幅）
  k.box('redSign', 17.2, 2.9, 0.24, 0, 10.9, fz + 6.55);
  k.addSign({
    text: '把国土绘成丹青', width: 1300, height: 190, color: '#ffe6a8',
    font: `700 118px ${CN_SERIF}`, stroke: 'rgba(70,18,10,0.9)', strokeWidth: 8, letterSpacing: 8,
  }, 16.4, 2.4, 0, 10.9, fz + 6.72);

  // ---- 二层大台阶：下段 8 级 → 中间平台 → 上段 8 级 → 门廊平台
  const STEP_H = LAND_Y / 16;
  k.box('baseStone', 30, LAND_Y, 6.0, 0, LAND_Y / 2, fz + 4.0);          // 门廊平台 z 15.5–21.5
  k.box('trimCream', 30.6, 0.2, 6.2, 0, LAND_Y + 0.1, fz + 4.0);
  for (let i = 0; i < 8; i++) {                                          // 上段 z 21.5–27.5
    const top = 2.3 + (i + 1) * STEP_H;
    k.box('baseStone', 30 - i * 0.2, top, 0.76, 0, top / 2, 27.5 - (i + 0.5) * 0.75);
  }
  k.box('baseStone', 28.6, 2.3, 3.0, 0, 1.15, 29.0);                      // 中间平台
  k.box('trimCream', 29.2, 0.18, 3.1, 0, 2.39, 29.0);
  for (let i = 0; i < 8; i++) {                                          // 下段 z 30.5–42.5
    const top = (i + 1) * STEP_H;
    k.box('baseStone', 34 - i * 0.5, top, 1.52, 0, top / 2, 42.5 - (i + 0.5) * 1.5);
  }
  // 台阶两侧扶手与栏柱
  const rail = (x, za, ya, zb, yb) => {
    const dz = zb - za, dy = ya - yb;
    k.box('trimCream', 0.16, 0.16, Math.hypot(dz, dy), x, (ya + yb) / 2 + 1.02, (za + zb) / 2, 0, Math.atan2(dy, dz));
    for (let s = 0; s <= 8; s++) {
      const t = s / 8;
      k.cyl('trimCream', 0.075, 0.095, 1.0, 8, x, ya + (yb - ya) * t + 0.5, za + dz * t);
    }
  };
  for (const x of [-15.2, 15.2]) {
    k.box('trimCream', 0.16, 0.16, 6.0, x, LAND_Y + 1.02, fz + 4.0);
    rail(x, 21.5, LAND_Y, 27.5, 2.3);
    k.box('trimCream', 0.16, 0.16, 3.0, x, 3.32, 29.0);
    rail(x, 30.5, 2.3, 42.5, 0);
  }

  // ---- 门廊：立柱落在二层平台上
  k.box('trimCream', 27, 0.8, 7.2, 0, 9.4, fz + 3.2);
  k.box('trimCream', 29, 0.3, 8.4, 0, 9.95, fz + 3.2);
  for (const x of [-12, -6.1, 6.1, 12]) {
    k.cyl('trimCream', 0.6, 0.68, 4.6, 14, x, LAND_Y + 2.3, fz + 5.8);
    k.box('baseStone', 1.45, 0.5, 1.45, x, LAND_Y + 0.25, fz + 5.8);
    k.box('trimCream', 1.35, 0.35, 1.35, x, 9.0, fz + 5.8);
  }
  glassPortal(k, 'lobbyGlass', 17, 5.2, 0.55, LAND_Y + 2.6, fz + 0.32, 4.2, LAND_Y, LAND_Y + 4.45);
  for (const x of [-8.5, -5.6, -2.8, 2.8, 5.6, 8.5]) k.box('trimCream', 0.28, 5.2, 0.7, x, LAND_Y + 2.6, fz + 0.36);
  k.box('trimCream', 4.34, 0.24, 0.68, 0, LAND_Y + 4.57, fz + 0.36);
  k.box('trimCream', 17.6, 0.45, 0.75, 0, LAND_Y + 5.05, fz + 0.36);
  // 东侧翼楼的二层侧门（装饰性门廊）
  k.box('trimCream', 16, 0.65, 5.4, 62, 9.35, fz + 2.4);
  for (const x of [56, 68]) {
    k.cyl('trimCream', 0.42, 0.5, 4.5, 12, x, LAND_Y + 2.25, fz + 4.3);
    k.box('baseStone', 1.1, 0.4, 1.1, x, LAND_Y + 0.2, fz + 4.3);
  }
  k.box('lobbyGlass', 10, 4.6, 0.45, 62, LAND_Y + 2.3, fz + 0.3);
  // signs
  k.addSign({ text: '丹青楼', width: 880, height: 220, color: '#f0cc88', font: `700 146px ${CN_SERIF}`, stroke: 'rgba(45,28,10,0.9)', strokeWidth: 12, letterSpacing: 10 },
    10.5, 2.6, 0, 14.4, fz + 0.55);
  // roof vents（落在平屋顶上）
  for (const x of [-64, 0, 64]) {
    k.box('trimCream', 4.2, 1.8, 3.2, x, H + 2.55, -4.5);
    k.box('roofDark', 4.6, 0.25, 3.6, x, H + 3.55, -4.5);
  }
  return { W, H, D };
}

function buildLibraryA(k, obb, isA = true) {
  const W = obb.w - 1.8, D = obb.d - 3.0, H = 21.6, style = 'cream';
  const fz = D / 2;
  // base and main volume
  k.box('baseStone', W + 2.6, 1.1, D + 2.6, 0, 0.55, 0);
  facadeWithDoor(k, style, W, H, D, 0, 0, 0, isA ? { w: 4.3, h: 4.75 } : null);
  // horizontal string courses
  k.box('trimCream', W + 1.8, 0.55, D + 1.8, 0, H + 0.25, 0);
  k.box('trimCream', W + 0.35, 0.45, D + 0.35, 0, 12.2, 0);
  // roof & set-back attic
  k.roof(W, 0.45, D, 0, H + 0.55, 0, 'roofDark');
  k.facade(style, W * 0.56, 7.2, D * 0.61, 0, H + 0.55, -0.6);
  k.roof(W * 0.56 + 2.2, 0.45, D * 0.61 + 2.2, 0, H + 7.75, -0.6, 'trimCream');
  k.roof(W * 0.56 + 0.8, 0.4, D * 0.61 + 0.8, 0, H + 8.2, -0.6, 'roofSlate');
  // vertical brick-toned piers
  for (let x = -W / 2 + 6; x <= W / 2 - 6; x += 11.5) {
    if (isA && Math.abs(x) < 14) continue;
    k.box('trimCream', 1.25, H, 0.5, x, H / 2, fz + 0.1);
  }

  if (isA) {
    // grand recessed portal
    k.box('baseStone', 30, 0.95, 9.5, 0, 0.475, fz + 4.2);
    for (let i = 0; i < 5; i++) {
      const h = 0.95 - (i + 1) * 0.19;
      if (h <= 0.02) continue;
      k.box('baseStone', 32 + i * 1.1, h, 1.5, 0, h / 2, fz + 9.6 + i * 1.42);
    }
    // two massive piers
    for (const x of [-11.5, 11.5]) {
      k.box('trimCream', 2.3, 17.2, 4.6, x, 9.55, fz + 2.6);
      k.box('baseStone', 2.8, 1.0, 5.2, x, 0.5, fz + 2.6);
      k.box('trimCream', 2.7, 0.55, 5.0, x, 18.35, fz + 2.6);
    }
    // lintel & top
    k.box('trimCream', 27.5, 2.35, 5.4, 0, 19.1, fz + 2.6);
    k.box('trimCream', 29.5, 0.4, 6.6, 0, 20.45, fz + 2.6);
    // glass lobby wall（中间留出入口门洞）
    glassPortal(k, 'lobbyGlass', 18.6, 16.6, 0.5, 9.1, fz + 0.45, 4.3, 0.8, 4.75);
    for (const x of [-9.3, -6.2, -3.1, 3.1, 6.2, 9.3]) k.box('trimCream', 0.35, 16.6, 0.8, x, 9.1, fz + 0.5);
    k.box('trimCream', 4.44, 0.26, 0.66, 0, 4.88, fz + 0.5);
    k.box('trimCream', 19.2, 0.4, 0.85, 0, 13.2, fz + 0.52);
    k.box('trimCream', 19.2, 0.4, 0.85, 0, 17.0, fz + 0.52);
    // sign on the lintel
    k.addSign({ text: '图书馆', width: 900, height: 200, color: '#f2d48f', font: `700 146px ${CN_SERIF}`, stroke: 'rgba(40,25,10,0.9)', strokeWidth: 12, letterSpacing: 14 },
      11.5, 2.55, 0, 19.2, fz + 5.38);
    // side wings of lobby glass
    k.box('lobbyGlass', 4.2, 14.5, 0.35, -17.5, 8.2, fz + 0.18);
    k.box('lobbyGlass', 4.2, 14.5, 0.35, 17.5, 8.2, fz + 0.18);
  } else {
    // simpler secondary entrance
    k.box('trimCream', 19, 0.65, 5.2, 0, 7.1, fz + 2.3);
    for (const x of [-7.6, 7.6]) k.box('trimCream', 1.1, 6.8, 1.1, x, 3.4, fz + 4.0);
    k.box('lobbyGlass', 12.5, 6.2, 0.45, 0, 3.45, fz + 0.3);
    for (const x of [-6.2, -3.1, 0, 3.1, 6.2]) k.box('trimCream', 0.3, 6.2, 0.65, x, 3.45, fz + 0.34);
    k.addSign({ text: '图书馆', width: 760, height: 190, color: '#f2d48f', font: `700 132px ${CN_SERIF}`, stroke: 'rgba(40,25,10,0.9)', strokeWidth: 11, letterSpacing: 12 },
      8.0, 2.0, 0, 10.8, fz + 0.45);
  }
  // side glass strip (reading room)
  k.box('lobbyGlass', 0.25, 14.2, D * 0.52, -W / 2 - 0.08, 8.6, 0);
  k.box('lobbyGlass', 0.25, 14.2, D * 0.52, W / 2 + 0.08, 8.6, 0);
  for (let z = -D * 0.26; z <= D * 0.26; z += 3.4) {
    k.box('trimCream', 0.4, 14.2, 0.3, -W / 2 - 0.14, 8.6, z);
    k.box('trimCream', 0.4, 14.2, 0.3, W / 2 + 0.14, 8.6, z);
  }
  // roof units
  k.roof(6, 1.5, 4, -22, H + 4.5, -4, 'roofUnit');
  k.roof(5, 1.4, 4, 22, H + 4.5, -4, 'roofUnit');
}

function buildScienceHall(k, obb) {
  const W = obb.w - 3, D = 29, H = 15.2, style = 'modern';
  const fz = D / 2;
  k.box('baseStone', W + 3.5, 1.1, D + 3.2, 0, 0.55, 0);
  k.facade(style, W, H, D, 0, 0, 0);
  // huge floating roof
  k.box('roofSlate', W + 8.5, 1.05, D + 10.5, 0, H + 0.75, 1.2);
  k.box('trimWhite', W + 8.5, 0.28, D + 10.5, 0, H + 0.22, 1.2);
  k.box('trimWhite', W + 8.5, 0.22, D + 10.5, 0, H + 1.32, 1.2);
  k.roof(W - 8, 0.5, D - 6, 0, H + 1.4, 0, 'roofDark');
  // glass foyer
  k.box('lobbyGlass', 33, 11.8, 2.2, 0, 6.1, fz + 1.1);
  k.box('trimWhite', 35, 0.55, 3.0, 0, 12.2, fz + 1.2);
  for (let x = -15; x <= 15; x += 5) k.box('trimWhite', 0.42, 11.8, 2.5, x, 6.1, fz + 1.25);
  for (const x of [-17, 17]) k.box('trimWhite', 1.1, 12.2, 2.8, x, 6.1, fz + 1.2);
  // steps
  for (let i = 0; i < 4; i++) {
    const h = 0.72 - i * 0.18;
    k.box('baseStone', 35 + i * 1.1, h, 1.3, 0, h / 2, fz + 4.4 + i * 1.25);
  }
  k.addSign({ text: '科学会堂', width: 960, height: 190, color: '#f1cf8a', font: `700 132px ${CN_SERIF}`, stroke: 'rgba(20,24,26,0.9)', strokeWidth: 11, letterSpacing: 10 },
    10.8, 2.15, 0, 16.35, fz + 5.9);
  // side fins
  for (const sx of [-1, 1]) {
    for (let z = -10; z <= 10; z += 5) {
      k.box('trimWhite', 1.6, H, 0.45, sx * (W / 2 + 0.2), H / 2, z);
    }
  }
  k.roof(7, 1.6, 4, -18, H + 1.8, -3, 'roofUnit');
  k.roof(6, 1.3, 4, 16, H + 1.8, -4, 'roofUnit');
}

function buildMuseum(k, obb) {
  const W = 110, D = 42, H = 33.6, style = 'museumStone';
  const fz = D / 2;
  k.box('baseStone', W + 3.2, 1.2, D + 3.4, 0, 0.6, 0);
  facadeWithDoor(k, style, W, H, D, 0, 0, 0, { w: 4.6, h: 4.75 });
  // dark recessed bands
  for (const y of [7.45, 14.65, 21.45, 28.65]) {
    k.box('bronze', W + 1.1, 0.55, D + 1.1, 0, y, 0);
  }
  // stone pilasters
  for (let x = -W / 2 + 5; x <= W / 2 - 5; x += 15) {
    if (Math.abs(x) < 15) continue;
    k.box('trimWhite', 1.5, H, 0.55, x, H / 2, fz + 0.15);
    k.box('trimWhite', 1.5, H, 0.55, x, H / 2, -fz - 0.15);
  }
  // roof
  k.box('trimWhite', W + 2.8, 0.6, D + 2.8, 0, H + 0.3, 0);
  k.roof(W - 2, 0.45, D - 2, 0, H + 0.6, 0, 'roofDark');
  k.box('trimWhite', W * 0.56, 2.8, D * 0.5, 0, H + 2.25, -3);
  k.roof(W * 0.56 + 1.4, 0.4, D * 0.5 + 1.4, 0, H + 3.65, -3, 'roofSlate');
  // 正面两角的楼梯塔（实景图里高耸的白色竖向体量）
  for (const sx of [-1, 1]) {
    const tx = sx * (W / 2 + 2.6);
    k.facade(style, 6.6, H + 6.4, 10.5, tx, 0, fz - 3.2);
    k.box('trimWhite', 7.4, 0.55, 11.3, tx, H + 6.7, fz - 3.2);
    k.roof(7.0, 0.32, 10.9, tx, H + 7.0, fz - 3.2, 'roofDark');
    for (let y = 4.6; y < H + 5.2; y += 3.6) k.box('windowDark', 2.2, 1.9, 0.16, tx, y, fz + 2.07);
  }

  // grand entrance on the front (+Z, toward the bridge)
  k.box('baseStone', 34, 1.0, 9.0, 0, 0.5, fz + 4.0);
  for (let i = 0; i < 5; i++) {
    const h = 1.0 - (i + 1) * 0.2;
    k.box('baseStone', 36 + i * 1.2, h, 1.5, 0, h / 2, fz + 9.1 + i * 1.42);
  }
  // dark portal（中间留出 4.6m 宽、4.75m 高的入口）
  k.box('bronze', 9.95, 11.6, 0.9, -7.275, 6.8, fz + 0.42);
  k.box('bronze', 9.95, 11.6, 0.9, 7.275, 6.8, fz + 0.42);
  k.box('bronze', 4.6, 7.85, 0.9, 0, 8.675, fz + 0.42);
  glassPortal(k, 'lobbyGlass', 21.5, 9.8, 0.5, 6.0, fz + 0.6, 4.6, 1.1, 4.75);
  for (const x of [-8, -4, 4, 8]) k.box('bronze', 0.32, 9.8, 0.8, x, 6.0, fz + 0.64);
  k.box('bronze', 4.74, 0.28, 0.86, 0, 4.89, fz + 0.64);
  for (const x of [-12.8, 12.8]) {
    k.box('bronze', 1.7, 11.6, 1.5, x, 6.8, fz + 0.72);
    k.box('trimWhite', 2.1, 0.35, 1.8, x, 12.7, fz + 0.72);
  }
  // floating canopy above entrance
  k.box('trimWhite', 31, 1.0, 8.6, 0, 12.8, fz + 3.9);
  k.box('bronze', 31.4, 0.35, 9.0, 0, 12.15, fz + 3.9);
  for (const x of [-13.2, 13.2]) k.box('trimWhite', 1.4, 11.3, 1.8, x, 6.65, fz + 7.2);
  // main sign front
  k.addSign({
    text: '中国（哈尔滨）森林博物馆', sub: 'CHINA (HARBIN) FOREST MUSEUM', width: 1700, height: 258,
    color: '#e8c37a', subColor: '#f1e4c9', font: `700 132px ${CN_SERIF}`, subFont: `600 36px ${CN_SANS}`,
    stroke: 'rgba(28,22,14,0.92)', strokeWidth: 12, letterSpacing: 5, subGap: 10,
  }, 33.5, 5.08, 0, 18.25, fz + 0.5);
  // secondary sign on the rear facade (seen from the south campus road)
  k.addSign({
    text: '文博楼', sub: '中国（哈尔滨）森林博物馆', width: 1100, height: 280,
    color: '#e8c37a', subColor: '#f1e4c9', font: `700 134px ${CN_SERIF}`, subFont: `600 48px ${CN_SANS}`,
    stroke: 'rgba(28,22,14,0.92)', strokeWidth: 12, letterSpacing: 10, subGap: 12,
  }, 16.5, 4.2, 0, 10.8, -fz - 0.55, Math.PI);
  // side sign (visible when arriving from the east)
  k.addSign({
    text: '森林博物馆', sub: 'FOREST MUSEUM', width: 1200, height: 300,
    color: '#e8c37a', subColor: '#f1e4c9', font: `700 156px ${CN_SERIF}`, subFont: `600 44px ${CN_SANS}`,
    stroke: 'rgba(28,22,14,0.92)', strokeWidth: 13, letterSpacing: 8, subGap: 12,
  }, 15.0, 3.75, W / 2 + 0.55, 17.8, -4, Math.PI / 2);
  k.roof(6, 1.5, 4, -28, H + 3.8, -3, 'roofUnit');
  k.roof(5, 1.2, 4, 28, H + 3.8, -3, 'roofUnit');
  // 馆前广场两侧的铜鹿雕塑（实景图广场上的鹿群）
  const deer = (x, z, ry, s = 1, y0 = 0.18) => {
    const B = (lx, ly, lz, w, h, d) => k.boxL('bronze', x, y0, z, ry, lx * s, ly * s, lz * s, w * s, h * s, d * s);
    B(0, 0.95, 0, 1.35, 0.62, 0.5);
    B(0.66, 1.26, 0, 0.3, 0.66, 0.28);
    B(0.86, 1.62, 0, 0.48, 0.3, 0.26);
    B(0.98, 1.84, 0.13, 0.09, 0.34, 0.09); B(0.98, 1.84, -0.13, 0.09, 0.34, 0.09);
    B(1.06, 1.7, 0, 0.2, 0.16, 0.2);
    for (const [lx, lz] of [[-0.44, 0.16], [-0.44, -0.16], [0.42, 0.16], [0.42, -0.16]]) B(lx, 0.36, lz, 0.1, 0.72, 0.1);
  };
  k.box('baseStone', 17, 0.18, 5.6, -25, 0.09, fz + 10.5);
  k.box('baseStone', 17, 0.18, 5.6, 25, 0.09, fz + 10.5);
  deer(-25.5, fz + 10.4, 0.35, 1.15);
  deer(-23.2, fz + 11.4, -0.25, 0.95);
  deer(25.4, fz + 10.6, Math.PI - 0.3, 1.1);
  deer(27.6, fz + 11.3, Math.PI + 0.4, 0.92);
}

function buildChengdong(k, obb) {
  const W = 152, D = 43, H = 22.8, style = 'modern';
  const fz = D / 2;
  k.box('baseStone', W + 3, 1.1, D + 3.2, 0, 0.55, 0);
  k.facade(style, W, H, D, 0, 0, 0);
  k.box('trimWhite', W + 3.2, 0.6, D + 3.2, 0, H + 0.3, 0);
  k.roof(W, 0.45, D, 0, H + 0.6, 0, 'roofDark');
  // glass atrium entrance
  k.box('lobbyGlass', 32, H - 0.8, 4.6, 0, (H - 0.8) / 2 + 0.4, fz + 2.0);
  k.box('trimWhite', 34, 0.7, 5.6, 0, H - 0.05, fz + 2.1);
  for (let x = -14; x <= 14; x += 4.66) k.box('trimWhite', 0.4, H - 0.8, 5.2, x, (H - 0.8) / 2 + 0.4, fz + 2.15);
  k.box('trimWhite', 34.4, 0.5, 5.8, 0, 7.8, fz + 2.15);
  for (let i = 0; i < 4; i++) {
    const h = 0.78 - i * 0.19;
    k.box('baseStone', 38 + i * 1.2, h, 1.35, 0, h / 2, fz + 5.6 + i * 1.28);
  }
  // side accent vertical fins
  for (let x = -W / 2 + 9; x <= W / 2 - 9; x += 15.2) {
    if (Math.abs(x) < 18) continue;
    k.box('trimWhite', 1.3, H, 0.5, x, H / 2, fz + 0.12);
  }
  k.addSign({ text: '成栋楼', width: 900, height: 220, color: '#f0cd8a', font: `700 148px ${CN_SERIF}`, stroke: 'rgba(20,26,30,0.92)', strokeWidth: 12, letterSpacing: 12 },
    10.6, 2.6, 0, H + 1.95, fz + 1.8);
  // big roof monitor
  k.box('trimWhite', 42, 2.6, 12, 0, H + 1.9, -4);
  k.roof(44, 0.35, 14, 0, H + 3.2, -4, 'roofSlate');
  k.roof(7, 1.6, 4.5, -42, H + 0.8, -6, 'roofUnit');
  k.roof(6, 1.3, 4.5, 42, H + 0.8, -6, 'roofUnit');
}

function buildCanteen(k, obb) {
  const W = 107, D = 45, H = 14.4, style = 'cream';
  const fz = D / 2;
  k.box('baseStone', W + 2.8, 1.0, D + 3.0, 0, 0.5, 0);
  facadeWithDoor(k, style, W, H, D, 0, 0, 0, { w: 4.6, h: 4.35 });
  k.box('trimCream', W + 2.8, 0.55, D + 2.8, 0, H + 0.25, 0);
  k.roof(W, 0.4, D, 0, H + 0.55, 0, 'roofDark');
  k.box('trimCream', W * 0.48, 2.4, D * 0.55, 0, H + 1.75, -2);
  k.roof(W * 0.48 + 1.4, 0.35, D * 0.55 + 1.4, 0, H + 2.95, -2, 'roofSlate');
  // glazed front
  const fz2 = fz + 0.35;
  glassPortal(k, 'lobbyGlass', 48, 8.0, 1.3, 5.1, fz2, 4.6, 1.1, 4.35);
  k.box('trimCream', 51, 0.75, 4.8, 0, 9.25, fz + 2.1);
  k.box('trimCream', 52, 0.22, 5.4, 0, 9.72, fz + 2.1);
  for (const x of [-24.4, -12.2, 12.2, 24.4]) k.box('trimCream', 0.55, 8.0, 1.5, x, 5.1, fz2 + 0.05);
  k.box('trimCream', 4.74, 0.28, 1.62, 0, 4.48, fz2 + 0.05);
  for (const x of [-20, 20]) k.box('trimCream', 1.1, 8.7, 1.1, x, 4.35, fz + 4.2);
  for (let i = 0; i < 3; i++) {
    const h = 0.54 - i * 0.18;
    k.box('baseStone', 53 + i * 1.2, h, 1.3, 0, h / 2, fz + 5.6 + i * 1.25);
  }
  // big roof sign with red panel backing
  k.box('redSign', 26, 6.4, 0.55, 0, H + 4.65, fz - 3.2);
  for (const x of [-10, 10]) k.box('roofDark', 0.35, 1.8, 0.35, x, H + 1.35, fz - 3.4);
  k.addSign({ text: '俭德园', width: 1000, height: 260, color: '#ffe6a8', font: `700 186px ${CN_KAI}`, stroke: 'rgba(70,18,10,0.9)', strokeWidth: 8, letterSpacing: 18 },
    23.0, 5.98, 0, H + 4.65, fz - 2.87);
  k.addSign({ text: '俭德园', width: 860, height: 200, color: '#f0cc88', font: `700 138px ${CN_SERIF}`, stroke: 'rgba(45,28,10,0.9)', strokeWidth: 11, letterSpacing: 12 },
    9.8, 2.3, 0, 11.95, fz + 0.5);
}

function buildRedHouse(k, obb) {
  const W = 15.4, D = 12.6, H = 7.2;
  k.box('baseStone', W + 1.4, 0.55, D + 1.4, 0, 0.275, 0);
  k.facade('redbrick', W, H, D, 0, 0, 0);
  // white corner boards and cornice
  k.box('trimWhite', W + 0.6, 0.42, D + 0.6, 0, H + 0.2, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('trimWhite', 0.4, H, 0.4, sx * (W / 2 - 0.05), H / 2, sz * (D / 2 - 0.05));
  // gable roof (ridge along X)
  const roof = gableRoofGeometry(W + 1.8, D + 1.6, 4.3, 0.24);
  k.raw('roofTile', roof, 0, H + 0.4, 0);
  // gable triangles walls (red brick)
  // chimney
  k.box('trimWhite', 1.4, 3.4, 1.4, 4.8, H + 3.8, -1.2);
  k.box('roofDark', 1.8, 0.25, 1.8, 4.8, H + 5.6, -1.2);
  // porch on front (+Z)
  k.box('trimWhite', 7.0, 0.35, 3.6, 0, 4.38, D / 2 + 1.6);
  k.box('roofSlate', 7.5, 0.22, 4.0, 0, 4.65, D / 2 + 1.6, 0, 0.14, 0);
  for (const x of [-3.0, 3.0]) {
    k.box('trimWhite', 0.3, 4.2, 0.3, x, 2.1, D / 2 + 2.9);
    k.cyl('trimWhite', 0.14, 0.16, 4.0, 8, x - 0.45, 2.1, D / 2 + 2.9);
    k.cyl('trimWhite', 0.14, 0.16, 4.0, 8, x + 0.45, 2.1, D / 2 + 2.9);
  }
  k.box('lobbyGlass', 3.8, 3.1, 0.4, 0, 1.9, D / 2 + 0.25);
  for (let i = 0; i < 2; i++) {
    const h = 0.36 - i * 0.18;
    k.box('baseStone', 7.6 + i, h, 1.2, 0, h / 2, D / 2 + 3.4 + i * 1.2);
  }
  k.addSign({ text: '红房子', width: 720, height: 190, color: '#fff1d8', font: `700 130px ${CN_KAI}`, stroke: 'rgba(80,20,12,0.9)', strokeWidth: 10, letterSpacing: 8 },
    4.9, 1.3, 0, 5.7, D / 2 + 0.32);
}

function buildGym(k, obb) {
  // big domed sports hall (outside the walkable boundary, seen across the canal)
  const rx = 55, rz = 50;
  const wallGeo = new THREE.CylinderGeometry(1, 1.03, 1, 44, 1, true);
  wallGeo.scale(rx, 15, rz);
  wallGeo.translate(0, 7.5, 0);
  k.raw('gymWall', wallGeo);
  // glass belt
  const glassGeo = new THREE.CylinderGeometry(1.012, 1.012, 1, 44, 1, true);
  glassGeo.scale(rx, 4.0, rz);
  glassGeo.translate(0, 8.2, 0);
  k.raw('glassBelt', glassGeo);
  // dome
  const dome = new THREE.SphereGeometry(1, 44, 18, 0, Math.PI * 2, 0, Math.PI / 2);
  dome.scale(rx + 1.5, 15.5, rz + 1.5);
  dome.translate(0, 15, 0);
  k.raw('roofSilver', dome);
  // entrance canopy facing campus (+Z)
  k.box('trimWhite', 30, 1.2, 9, 0, 11.5, rz - 1.5);
  k.box('lobbyGlass', 22, 11, 2.0, 0, 5.5, rz + 0.6);
  for (let x = -9; x <= 9; x += 4.5) k.box('trimWhite', 0.45, 11, 2.2, x, 5.5, rz + 0.7);
  for (let i = 0; i < 4; i++) {
    const h = 0.72 - i * 0.18;
    k.box('baseStone', 30 + i * 1.2, h, 1.3, 0, h / 2, rz + 3.8 + i * 1.3);
  }
  k.addSign({ text: '体育馆', width: 860, height: 190, color: '#f1cf8a', font: `700 132px ${CN_SERIF}`, stroke: 'rgba(20,24,26,0.9)', strokeWidth: 11, letterSpacing: 8 },
    10.0, 2.2, 0, 13.1, rz + 3.15);
}

function buildGymSmall(k, obb) {
  const W = 34, D = 30, H = 14.4, style = 'gym';
  const fz = D / 2;
  k.box('baseStone', W + 2, 0.8, D + 2, 0, 0.4, 0);
  k.facade(style, W, H, D, 0, 0, 0);
  k.box('trimWhite', W + 2.4, 0.5, D + 2.4, 0, H + 0.25, 0);
  // low domed roof
  k.box('roofDark', W + 1.8, 2.2, D + 1.8, 0, H + 1.35, 0);
  k.hipRoof(W + 3.0, D + 3.0, 2.8, 0, H + 2.45, 0, 'roofSlate', 0.74, 2.2);
  k.box('lobbyGlass', 14, 7.6, 0.7, 0, 4.2, fz + 0.35);
  for (const x of [-5, 0, 5]) k.box('trimWhite', 0.35, 7.6, 0.9, x, 4.2, fz + 0.4);
  k.box('trimWhite', 18, 0.55, 4.2, 0, 8.7, fz + 2.0);
  for (const x of [-8, 8]) k.box('trimWhite', 0.8, 8.3, 0.8, x, 4.15, fz + 3.6);
  k.addSign({ text: '羽毛球馆', width: 880, height: 190, color: '#f1cf8a', font: `700 132px ${CN_SERIF}`, stroke: 'rgba(20,24,26,0.9)', strokeWidth: 11, letterSpacing: 8 },
    9.4, 2.0, 0, 11.3, fz + 0.5);
}

// ----------------------------------------------------------------------------- generic buildings
const GENERIC_SIGNS = {
  '奥林学院': '奥林学院', '理学实验楼': '理学实验楼', '理学楼': '理学楼', '野生动物与自然保护地学院': '野生动物与自然保护地学院',
  '文法楼': '文法楼', '专家公寓': '专家公寓', '逸夫教学楼': '逸夫教学楼', '逸夫实验楼': '逸夫实验楼',
  '工程楼': '工程楼', '土木与交通学院': '土木与交通学院', '行政楼': '行政楼', '交通楼2': '交通楼',
  '第九学生公寓': '第九学生公寓', '第十一学生公寓': '第十一学生公寓', '第十二学生公寓': '第十二学生公寓',
  '第十三学生公寓': '第十三学生公寓', '研究生公寓8号楼': '研究生公寓', '木制品实验教学示范中心': '木制品实验中心',
  '锦侨楼': '锦侨楼', '汽车工程技术中心': '汽车工程技术中心', '家居与艺术设计学院': '家居与艺术设计学院',
  '教学实验楼': '教学实验楼', '黑龙江中医药大学': '黑龙江中医药大学', '黑龙江中医药大学体育馆': '中医药大学体育馆',
  '东北林业大学校医院': '校医院', '黑龙江省红十字(森工总)医院': '森工总医院',
};

export function buildBuildings(scene, data, styles, collision) {
  const root = new THREE.Group();
  root.name = 'buildings';
  scene.add(root);

  const mats = {
    trimCream: new THREE.MeshStandardMaterial({ color: 0xe3d7c0, roughness: 0.86, metalness: 0.02 }),
    trimWhite: new THREE.MeshStandardMaterial({ color: 0xe6e4dd, roughness: 0.84, metalness: 0.02 }),
    baseStone: new THREE.MeshStandardMaterial({ color: 0xb8ae9d, roughness: 0.92, metalness: 0.02 }),
    roofDark: new THREE.MeshStandardMaterial({ color: 0x4a5053, roughness: 0.72, metalness: 0.18 }),
    roofSlate: new THREE.MeshStandardMaterial({ color: 0x4d555b, roughness: 0.55, metalness: 0.32 }),
    roofTile: new THREE.MeshStandardMaterial({ color: 0x5a3b31, roughness: 0.8, metalness: 0.05, side: THREE.DoubleSide }),
    roofSilver: new THREE.MeshStandardMaterial({ color: 0xb9c0c4, roughness: 0.32, metalness: 0.72, envMapIntensity: 1.1 }),
    roofUnit: new THREE.MeshStandardMaterial({ color: 0x8a8e8e, roughness: 0.85, metalness: 0.08 }),
    gymWall: new THREE.MeshStandardMaterial({ color: 0xc5c9c8, roughness: 0.7, metalness: 0.15 }),
    glassBelt: new THREE.MeshStandardMaterial({ color: 0x2f5366, roughness: 0.1, metalness: 0.65, envMapIntensity: 1.5, transparent: true, opacity: 0.92, side: THREE.DoubleSide }),
    glass: new THREE.MeshStandardMaterial({ color: 0x274656, roughness: 0.08, metalness: 0.68, envMapIntensity: 1.6, emissive: 0xffb466, emissiveIntensity: 0 }),
    lobbyGlass: new THREE.MeshStandardMaterial({ color: 0x2c4c5d, roughness: 0.09, metalness: 0.62, envMapIntensity: 1.55, emissive: 0xffb25e, emissiveIntensity: 0 }),
    glassWarm: new THREE.MeshStandardMaterial({ color: 0x9a8b68, roughness: 0.14, metalness: 0.58, envMapIntensity: 1.45, emissive: 0xffb25e, emissiveIntensity: 0 }),
    windowDark: new THREE.MeshStandardMaterial({ color: 0x1c2a33, roughness: 0.22, metalness: 0.5, envMapIntensity: 1.2 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xc9a050, roughness: 0.32, metalness: 0.85, envMapIntensity: 1.3 }),
    bronze: new THREE.MeshStandardMaterial({ color: 0x49443b, roughness: 0.5, metalness: 0.45 }),
    redStar: new THREE.MeshStandardMaterial({ color: 0xb02a22, roughness: 0.45, metalness: 0.3, emissive: 0x4a0b06, emissiveIntensity: 0.35 }),
    redSign: new THREE.MeshStandardMaterial({ color: 0x8f2c20, roughness: 0.6, metalness: 0.12 }),
  };
  const ctx = { root, styles, mats };

  const genericRoofGeos = [];
  const genericWallGeos = new Map();
  const genericRoofUnitGeos = [];
  const genericPlinthGeos = [];

  const genericHeight = new Map();
  const heroBuilders = {
    main: buildMain, jinxiu: buildJinxiu, danqing: buildDanqing, scienceHall: buildScienceHall,
    museum: buildMuseum, chengdong: buildChengdong, canteen: buildCanteen, redhouse: buildRedHouse,
    gym: buildGym, gymSmall: buildGymSmall,
  };

  for (const b of data.buildings) {
    const obb = b.obb;
    if (b.hero === 'library') {
      const k = new HeroKit(ctx, obb);
      const isA = b.name.includes('A');
      buildLibraryA(k, obb, isA);
      k.finish();
      genericHeight.set(b.id, 26);
      // 可进入的 6 栋建筑不用整块 poly 碰撞：改由 interiors.js 的墙体段 / 台基围栏精确围合
      if (b.inside && !interiorKeyOf(b)) collision.addBuilding(b.poly, 26, b.id);
      continue;
    }
    if (b.hero && heroBuilders[b.hero]) {
      const k = new HeroKit(ctx, obb);
      const built = heroBuilders[b.hero](k, obb, b);
      k.finish();
      genericHeight.set(b.id, built?.H ?? b.h);
      if (b.inside && !interiorKeyOf(b)) collision.addBuilding(b.poly, b.h, b.id);
      continue;
    }
    // generic facade box
    const st = styles[b.style] || styles.cream;
    const w = Math.max(3, obb.w - 0.6);
    let d = Math.max(3, obb.d - 0.6);
    const floorH = st.floorH;
    const floors = Math.max(2, b.floors + (b.floors % 2));
    const h = floors * floorH;
    const tileW = st.tileW, tileH = st.tileH;
    // wall
    const g = facadeBoxGeometry(w, h, d, tileW, tileH);
    g.rotateY(obb.a * D2R);
    g.translate(obb.x, 0, -obb.y);
    if (!genericWallGeos.has(b.style)) genericWallGeos.set(b.style, []);
    genericWallGeos.get(b.style).push(g);
    // roof slab with small overhang
    const over = b.style === 'residential' || b.style === 'redbrick' ? 0.35 : 0.55;
    const rg = new THREE.BoxGeometry(w + over * 2, 0.34, d + over * 2);
    rg.rotateY(obb.a * D2R);
    rg.translate(obb.x, h + 0.17, -obb.y);
    genericRoofGeos.push(rg);
    // roof units on larger roofs
    const rng = makeLocalRng(b.id);
    if (w * d > 330) {
      const nU = w * d > 700 ? 2 : 1;
      for (let i = 0; i < nU; i++) {
        const uw = rng.range(2.2, 4.8), uh = rng.range(1.1, 2.4), ud = rng.range(2.0, 3.8);
        const lx = rng.range(-w * 0.25, w * 0.25), lz = rng.range(-d * 0.22, d * 0.22);
        const ug = new THREE.BoxGeometry(uw, uh, ud);
        ug.rotateY(obb.a * D2R);
        const ca = Math.cos(obb.a * D2R), sa = Math.sin(obb.a * D2R);
        // local (x=lateral along local Z?, z along local X) -> apply in local rotated frame: use translate in rotated local coords
        const wx = obb.x + lx * ca + lz * sa; // local x -> (ca, -sa) in world x,z; local z -> (sa, ca)
        const wz = -obb.y - lx * sa + lz * ca;
        ug.translate(wx, h + 0.34 + uh / 2, wz);
        genericRoofUnitGeos.push(ug);
      }
    }
    // plinth for larger buildings
    if (w > 16 && d > 10) {
      const pg = new THREE.BoxGeometry(w + 0.9, 0.55, d + 0.9);
      pg.rotateY(obb.a * D2R);
      pg.translate(obb.x, 0.275, -obb.y);
      genericPlinthGeos.push(pg);
    }
    if (b.inside && !interiorKeyOf(b)) collision.addBuilding(b.poly, h, b.id);
    genericHeight.set(b.id, h);

    // signs for selected campus buildings
    const signText = GENERIC_SIGNS[b.name];
    if (b.inside && signText && w > 16) {
      const sw = Math.min(12.5, Math.max(5.5, signText.length * 1.65));
      // 名称较长（如「野生动物与自然保护地学院」）时按字数缩小字号，避免画布裁切
      const fpx = Math.min(134, Math.floor(900 / (signText.length + 0.4)));
      const mesh = makeSignMesh({
        text: signText, width: 1024, height: 190, color: '#e6c17c',
        font: `700 ${fpx}px ${CN_SERIF}`, stroke: 'rgba(30,22,12,0.9)', strokeWidth: Math.max(5, Math.round(11 * fpx / 134)), letterSpacing: Math.min(6, Math.round(fpx * 0.045)),
      }, sw, sw * 0.185);
      const rot = obb.a * D2R;
      mesh.position.set(obb.x + Math.sin(rot) * (d / 2 + 0.32), Math.min(h * 0.82, h - 1.6), -obb.y + Math.cos(rot) * (d / 2 + 0.32));
      mesh.rotation.y = rot;
      root.add(mesh);
    }
  }

  // merge generic walls by style
  for (const [styleKey, geos] of genericWallGeos) {
    if (!geos.length) continue;
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    const mesh = new THREE.Mesh(merged, styles[styleKey].material);
    mesh.castShadow = true; mesh.receiveShadow = true;
    root.add(mesh);
  }
  const mergeInto = (geos, material) => {
    const valid = geos.filter(Boolean);
    if (!valid.length) return null;
    const merged = mergeGeometries(valid, false);
    for (const g of valid) g.dispose();
    const mesh = new THREE.Mesh(merged, material);
    mesh.castShadow = true; mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  };
  mergeInto(genericRoofGeos, mats.roofDark);
  mergeInto(genericRoofUnitGeos, mats.roofUnit);
  mergeInto(genericPlinthGeos, mats.baseStone);

  return {
    root, mats, genericHeight,
    extraEmissive: [mats.glass, mats.lobbyGlass, mats.glassWarm],
    hours: null,
  };
}

function makeLocalRng(seed) {
  let s = (seed % 2147483647) || 7;
  return {
    next() { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; },
    range(a, b) { return a + (b - a) * this.next(); },
  };
}
