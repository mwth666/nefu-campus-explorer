// ============================================================================
// 室内空间：主楼大厅、图书馆、丹青楼、锦绣楼、俭德园、森林博物馆
// 所有几何都在建筑局部坐标系（与 buildings.js 的 HeroKit 相同）里搭建：
//   lx 横向、lz 朝向建筑正面（入口），y=0 为室内地面
// 同时把碰撞（墙段 / 家具 / 台阶高度）注册进 CollisionWorld 与高度场
// ============================================================================
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getInteriorTextures } from './interiorTex.js';
import { makeSignMesh, CN_SERIF, CN_SANS, CN_KAI } from './signs.js';

const D2R = Math.PI / 180;

export const ENTERABLE = ['main', 'libraryA', 'danqing', 'jinxiu', 'canteen', 'museum'];

/** 哪些建筑是「可以走进去的」——返回室内 id 或 null */
export function interiorKeyOf(b) {
  if (!b.hero) return null;
  if (b.hero === 'library') return b.name.includes('A') ? 'libraryA' : null;
  return ENTERABLE.includes(b.hero) ? b.hero : null;
}

/* ================================================================== 材质 */
function buildMats(T) {
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const basic = (color) => new THREE.MeshBasicMaterial({ color, toneMapped: false, fog: false });
  return {
    wall: std({ color: 0xe9e0cf, roughness: 0.94 }),
    wallWhite: std({ color: 0xf1ede4, roughness: 0.94 }),
    wallGreen: std({ color: 0x27483d, roughness: 0.9 }),
    wallDark: std({ color: 0x5c4e42, roughness: 0.92 }),
    wains: std({ color: 0x7a5a3c, roughness: 0.72 }),
    wainsDark: std({ color: 0x4b382a, roughness: 0.72 }),
    ceil: std({ color: 0xf3f0e9, roughness: 0.96 }),
    ceilDark: std({ color: 0x2f2a25, roughness: 0.95 }),
    woodDark: std({ color: 0x4e3624, roughness: 0.74 }),
    woodMid: std({ color: 0x84603f, roughness: 0.76 }),
    woodLight: std({ color: 0xb9905e, roughness: 0.7 }),
    deskTop: std({ color: 0xc9a878, roughness: 0.62 }),
    metal: std({ color: 0x3a3e44, roughness: 0.45, metalness: 0.6 }),
    steel: std({ color: 0xb4bac0, roughness: 0.3, metalness: 0.82, envMapIntensity: 1.1 }),
    brass: std({ color: 0xc9a050, roughness: 0.34, metalness: 0.85, envMapIntensity: 1.2 }),
    marble: std({ color: 0xe4dfd3, roughness: 0.34, metalness: 0.02, envMapIntensity: 0.9 }),
    marbleDark: std({ color: 0x3b3a37, roughness: 0.3, metalness: 0.05, envMapIntensity: 0.9 }),
    fabricGreen: std({ color: 0x2c5a45, roughness: 0.92 }),
    fabricRed: std({ color: 0x8f2f28, roughness: 0.92 }),
    black: std({ color: 0x1a1c1f, roughness: 0.55 }),
    white: std({ color: 0xf0efe9, roughness: 0.82 }),
    red: std({ color: 0xb43b2c, roughness: 0.7 }),
    green: std({ color: 0x4f7a4a, roughness: 0.85 }),
    leaf: std({ color: 0x3d6a3c, roughness: 0.88 }),
    leaf2: std({ color: 0x577f46, roughness: 0.88 }),
    pot: std({ color: 0x8a5a44, roughness: 0.86 }),
    soil: std({ color: 0x3a2c22, roughness: 1 }),
    bamboo: std({ color: 0x6f9a4e, roughness: 0.6 }),
    tiger: std({ color: 0xd98a2e, roughness: 0.8 }),
    tigerDark: std({ color: 0x2a221c, roughness: 0.8 }),
    cream: std({ color: 0xf2ead8, roughness: 0.85 }),
    stoneBeige: std({ color: 0xcdbb9a, roughness: 0.85 }),
    floorTerrazzo: std({ map: T.terrazzo, roughness: 0.42, envMapIntensity: 0.7 }),
    floorStone: std({ map: T.stoneTile, roughness: 0.55, envMapIntensity: 0.6 }),
    floorWood: std({ map: T.woodFloor, roughness: 0.58, envMapIntensity: 0.5 }),
    floorDark: std({ map: T.darkStone, roughness: 0.44, envMapIntensity: 0.55, metalness: 0.03 }),
    tileWhite: std({ map: T.tileWhite, roughness: 0.35, envMapIntensity: 0.7 }),
    glassPanel: std({ color: 0xcfe2e8, roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.4 }),
    emit: basic(0xfff0d2),
    emitWarm: basic(0xffd79a),
    emitCool: basic(0xbfe0ff),
    emitGreen: basic(0x8dffb0),
    emitAmber: basic(0xffc46b),
    liquidBlue: basic(0x3f9fd8),
    liquidGreen: basic(0x5fc07a),
    liquidAmber: basic(0xe0a13c),
    liquidPink: basic(0xd86a8a),
    glassBottle: std({ color: 0xd8eef2, roughness: 0.06, metalness: 0.05, transparent: true, opacity: 0.36, depthWrite: false, envMapIntensity: 1.3 }),
    paper: std({ color: 0xf1ead8, roughness: 0.92 }),
    petrifiedWood: std({ map: T.petrifiedWood, roughness: 0.82, envMapIntensity: 0.4 }),
    win: new THREE.MeshBasicMaterial({ map: T.windowView, toneMapped: false, fog: false }),
  };
}

/* ================================================================== 搭建工具 */
class Kit {
  constructor(mgr, spec, building) {
    this.mgr = mgr; this.spec = spec; this.T = mgr.T; this.mats = mgr.mats;
    this.obb = building.obb;
    const a = this.obb.a * D2R;
    this.ca = Math.cos(a); this.sa = Math.sin(a);
    this.group = new THREE.Group();
    this.group.name = 'interior-' + spec.id;
    this.group.position.set(this.obb.x, spec.floorY, -this.obb.y);
    this.group.rotation.y = a;
    this.buckets = new Map(); this.extras = []; this.lights = [];
    this.collision = mgr.collision;
  }
  /** 局部 → 地图坐标 */
  m(lx, lz) {
    return [this.obb.x + lx * this.ca + lz * this.sa, this.obb.y + lx * this.sa - lz * this.ca];
  }
  seg(lx0, lz0, lx1, lz1, r = 0.14) {
    const [ax, ay] = this.m(lx0, lz0), [bx, by] = this.m(lx1, lz1);
    return this.collision.addSegment(ax, ay, bx, by, r, this.spec.id);
  }
  circ(lx, lz, r) { const [x, y] = this.m(lx, lz); this.collision.addCircle(x, y, r, this.spec.id); }
  block(x0, x1, z0, z1, r = 0.1) {
    this.seg(x0, z0, x1, z0, r); this.seg(x1, z0, x1, z1, r); this.seg(x1, z1, x0, z1, r); this.seg(x0, z1, x0, z0, r);
  }
  blockL(ox, oz, ry, lx0, lx1, lz0, lz1, r = 0.1) {
    const c = Math.cos(ry), s = Math.sin(ry);
    const P = (lx, lz) => [ox + lx * c + lz * s, oz - lx * s + lz * c];
    const a = P(lx0, lz0), b = P(lx1, lz0), d = P(lx1, lz1), e = P(lx0, lz1);
    this.seg(a[0], a[1], b[0], b[1], r); this.seg(b[0], b[1], d[0], d[1], r); this.seg(d[0], d[1], e[0], e[1], r); this.seg(e[0], e[1], a[0], a[1], r);
  }
  add(mat, geo) {
    if (geo.index) { const n = geo.toNonIndexed(); geo.dispose(); geo = n; }
    let arr = this.buckets.get(mat);
    if (!arr) { arr = []; this.buckets.set(mat, arr); }
    arr.push(geo);
  }
  box(mat, x0, x1, y0, y1, z0, z1) {
    const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
    g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    this.add(mat, g);
  }
  /** 以 (cx, cz) 为中心、绕 Y 旋转 ry 的盒子 */
  boxC(mat, cx, cz, w, d, y0, y1, ry = 0) {
    const g = new THREE.BoxGeometry(w, y1 - y0, d);
    if (ry) g.rotateY(ry);
    g.translate(cx, (y0 + y1) / 2, cz);
    this.add(mat, g);
  }
  /** 局部坐标盒子：原点 (ox,oy,oz)，绕 Y 旋转 ry，盒心在局部 (lx,ly,lz) */
  boxL(mat, ox, oy, oz, ry, lx, ly, lz, w, h, d) {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(lx, ly, lz);
    if (ry) g.rotateY(ry);
    g.translate(ox, oy, oz);
    this.add(mat, g);
  }
  cyl(mat, x, z, y0, y1, rTop, rBot, seg = 14) {
    const g = new THREE.CylinderGeometry(rTop, rBot, y1 - y0, seg);
    g.translate(x, (y0 + y1) / 2, z);
    this.add(mat, g);
  }
  cylL(mat, ox, oy, oz, ry, lx, ly, lz, rTop, rBot, h, seg = 14, rx = 0, rz = 0) {
    const g = new THREE.CylinderGeometry(rTop, rBot, h, seg);
    if (rx) g.rotateX(rx);
    if (rz) g.rotateZ(rz);
    g.translate(lx, ly, lz);
    if (ry) g.rotateY(ry);
    g.translate(ox, oy, oz);
    this.add(mat, g);
  }
  sph(mat, x, y, z, r, sx = 1, sy = 1, sz = 1, seg = 14) {
    const g = new THREE.SphereGeometry(r, seg, Math.max(8, Math.round(seg * 0.7)));
    if (sx !== 1 || sy !== 1 || sz !== 1) g.scale(sx, sy, sz);
    g.translate(x, y, z);
    this.add(mat, g);
  }
  sphL(mat, ox, oy, oz, ry, lx, ly, lz, r, sx = 1, sy = 1, sz = 1, seg = 14, rx = 0, rz = 0) {
    const g = new THREE.SphereGeometry(r, seg, Math.max(8, Math.round(seg * 0.7)));
    if (sx !== 1 || sy !== 1 || sz !== 1) g.scale(sx, sy, sz);
    if (rx) g.rotateX(rx);
    if (rz) g.rotateZ(rz);
    g.translate(lx, ly, lz);
    if (ry) g.rotateY(ry);
    g.translate(ox, oy, oz);
    this.add(mat, g);
  }
  torus(mat, x, y, z, R, r, seg = 24, tube = 8, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    const g = new THREE.TorusGeometry(R, r, tube, seg);
    if (sx !== 1 || sy !== 1 || sz !== 1) g.scale(sx, sy, sz);
    if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz);
    g.translate(x, y, z);
    this.add(mat, g);
  }
  /** 水平四边形（地面 / 天花），tile>0 时 UV 按局部坐标平铺 */
  quad(mat, x0, x1, z0, z1, y, tile = 0, up = true) {
    // 室内地板抬高 3cm：建筑台基（baseStone）顶面正好在 y=0，避免共面闪烁
    if (up && y < 0.05) y += 0.03;
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array([x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1]);
    const nrm = new Float32Array(up ? [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0] : [0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0]);
    const t = tile || 1;
    const uv = tile ? new Float32Array([x0 / t, z0 / t, x1 / t, z0 / t, x1 / t, z1 / t, x0 / t, z1 / t]) : new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]);
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(up ? [0, 3, 2, 0, 2, 1] : [0, 1, 2, 0, 2, 3]);
    this.add(mat, g);
  }
  /** 竖向平铺四边形：位于 z 平面，facePlus=true 法线朝 +z */
  vquadX(mat, x0, x1, y0, y1, z, tile = 1, facePlus = true) {
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array([x0, y0, z, x1, y0, z, x1, y1, z, x0, y1, z]);
    const nz = facePlus ? 1 : -1;
    const nrm = new Float32Array([0, 0, nz, 0, 0, nz, 0, 0, nz, 0, 0, nz]);
    const uv = new Float32Array([x0 / tile, y0 / tile, x1 / tile, y0 / tile, x1 / tile, y1 / tile, x0 / tile, y1 / tile]);
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(facePlus ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]);
    this.add(mat, g);
  }
  /** 竖向平铺四边形：位于 x 平面，facePlus=true 法线朝 +x */
  vquadZ(mat, x, z0, z1, y0, y1, tile = 1, facePlus = true) {
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array([x, y0, z0, x, y0, z1, x, y1, z1, x, y1, z0]);
    const nx = facePlus ? 1 : -1;
    const nrm = new Float32Array([nx, 0, 0, nx, 0, 0, nx, 0, 0, nx, 0, 0]);
    const uv = new Float32Array([z0 / tile, y0 / tile, z1 / tile, y0 / tile, z1 / tile, y1 / tile, z0 / tile, y1 / tile]);
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(facePlus ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]);
    this.add(mat, g);
  }
  /** 墙：沿 X（z0===z1）或沿 Z（x0===x1），自动加护墙板与碰撞 */
  wall(mat, x0, z0, x1, z1, h, opts = {}) {
    const t = opts.t ?? 0.24;
    const wains = opts.wains !== false;
    const wm = opts.wainMat || 'wains';
    const wh = opts.wainH ?? 1.05;
    const wt = 0.04;
    const alongX = Math.abs(z1 - z0) < 1e-6;
    if (alongX) {
      const xa = Math.min(x0, x1), xb = Math.max(x0, x1);
      this.box(mat, xa, xb, 0, h, z0 - t / 2, z0 + t / 2);
      if (wains) {
        this.box(wm, xa, xb, 0, wh, z0 + t / 2, z0 + t / 2 + wt);
        this.box(wm, xa, xb, 0, wh, z0 - t / 2 - wt, z0 - t / 2);
        this.box('woodDark', xa, xb, wh, wh + 0.06, z0 + t / 2, z0 + t / 2 + wt + 0.03);
        this.box('woodDark', xa, xb, wh, wh + 0.06, z0 - t / 2 - wt - 0.03, z0 - t / 2);
      }
      if (opts.coll !== false) this.seg(xa, z0, xb, z0, opts.r ?? t / 2);
    } else {
      const za = Math.min(z0, z1), zb = Math.max(z0, z1);
      this.box(mat, x0 - t / 2, x0 + t / 2, 0, h, za, zb);
      if (wains) {
        this.box(wm, x0 + t / 2, x0 + t / 2 + wt, 0, wh, za, zb);
        this.box(wm, x0 - t / 2 - wt, x0 - t / 2, 0, wh, za, zb);
        this.box('woodDark', x0 + t / 2, x0 + t / 2 + wt + 0.03, wh, wh + 0.06, za, zb);
        this.box('woodDark', x0 - t / 2 - wt - 0.03, x0 - t / 2, wh, wh + 0.06, za, zb);
      }
      if (opts.coll !== false) this.seg(x0, za, x0, zb, opts.r ?? t / 2);
    }
  }
  /** 墙上的门洞过梁（无碰撞） */
  lintel(mat, x0, x1, y0, y1, z, t = 0.24) { this.box(mat, x0, x1, y0, y1, z - t / 2, z + t / 2); }
  lintelZ(mat, x, y0, y1, z0, z1, t = 0.24) { this.box(mat, x - t / 2, x + t / 2, y0, y1, z0, z1); }
  /** 挂贴图的面板（海报 / 展板 / 屏幕 / 黑板 / 书架面） */
  panel(tex, w, h, x, y, z, ry = 0, opts = {}) {
    let mat;
    if (opts.win) mat = this.mats.win;
    else if (opts.basic) mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: opts.toneMapped ?? false, fog: false, transparent: !!opts.transparent, depthWrite: !opts.transparent });
    else mat = new THREE.MeshStandardMaterial({ map: tex, roughness: opts.rough ?? 0.84, metalness: 0.02, transparent: !!opts.transparent, emissive: new THREE.Color(opts.emissive ?? 0x000000), emissiveIntensity: opts.emissiveIntensity ?? 0 });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.position.set(x, y, z); mesh.rotation.y = ry;
    this.extras.push(mesh);
    return mesh;
  }
  sign(opts, w, h, x, y, z, ry = 0) {
    const mesh = makeSignMesh(opts, w, h);
    mesh.position.set(x, y, z); mesh.rotation.y = ry;
    this.extras.push(mesh);
    return mesh;
  }
  /** 圆形地面拼花 */
  disc(tex, x, z, y, r, seg = 56, opts = {}) {
    if (y < 0.05) y += 0.03;
    const g = new THREE.CircleGeometry(r, seg);
    g.rotateX(-Math.PI / 2);
    const mat = opts.basic
      ? new THREE.MeshBasicMaterial({ map: tex, transparent: !!opts.transparent, toneMapped: false, fog: false, depthWrite: !opts.transparent })
      : new THREE.MeshStandardMaterial({ map: tex, roughness: opts.rough ?? 0.4, metalness: opts.metal ?? 0.02 });
    const m = new THREE.Mesh(g, mat);
    m.position.set(x, y, z);
    this.extras.push(m);
    return m;
  }
  light(x, z, y, color = 0xffe6c2, intensity = 26, distance = 26) {
    const l = new THREE.PointLight(color, 0, distance, 1.6);
    l.position.set(x, y, z);
    this.group.add(l);
    this.lights.push({ light: l, base: intensity });
  }
  /** 打开的玻璃门扇：铰链在 (hx,hz)，dir=+1 门扇沿 +x，dir=-1 沿 -x；向外（+z）开 openDeg 度 */
  glassDoor(hx, hz, dir, leafW, leafH, openDeg, frameMat = 'trimCream', glassMat = 'lobbyGlass') {
    const grp = new THREE.Group();
    const th = openDeg * D2R;
    grp.position.set(hx, 0, hz);
    grp.rotation.y = dir > 0 ? -th : Math.PI + th;
    const add = (geo, mat) => { const m = new THREE.Mesh(geo, this.mats[mat] || mat); grp.add(m); return m; };
    const x0 = 0.02, x1 = leafW - 0.02;
    const glass = new THREE.BoxGeometry(x1 - x0 - 0.1, leafH - 0.22, 0.035); glass.translate((x0 + x1) / 2, 0.11 + (leafH - 0.22) / 2, 0); add(glass, glassMat);
    for (const sx of [x0 + 0.035, x1 - 0.035]) { const g = new THREE.BoxGeometry(0.075, leafH, 0.075); g.translate(sx, leafH / 2, 0); add(g, frameMat); }
    for (const sy of [0.05, leafH - 0.05]) { const g = new THREE.BoxGeometry(x1 - x0, 0.1, 0.075); g.translate((x0 + x1) / 2, sy, 0); add(g, frameMat); }
    const mid = new THREE.BoxGeometry(x1 - x0, 0.06, 0.065); mid.translate((x0 + x1) / 2, leafH * 0.44, 0); add(mid, frameMat);
    const hg = new THREE.CylinderGeometry(0.024, 0.024, 0.62, 8); hg.translate(x1 - 0.13, Math.min(1.2, leafH * 0.36), 0.07); add(hg, 'gold');
    this.extras.push(grp);
  }
  /** 可交互的教室门：铰链在 (x, z0+0.08)，门扇沿 +z；关闭时挡住门洞，可向室内（x<0 向 -x，x>0 向 +x）打开 */
  classDoor(x, z0, z1, h, opts = {}) {
    const L = z1 - z0 - 0.16, H = h, t = 0.06;
    const grp = new THREE.Group();
    grp.position.set(x, 0, z0 + 0.08);
    const baseRot = -Math.PI / 2;
    grp.rotation.y = baseRot;
    const add = (geo, mat) => { const m = new THREE.Mesh(geo, this.mats[mat] || mat); m.castShadow = false; m.receiveShadow = true; grp.add(m); return m; };
    // 门扇（木门 + 上部玻璃窗）
    let g = new THREE.BoxGeometry(L - 0.04, H, t); g.translate(L / 2, H / 2, 0); add(g, opts.mat || 'woodMid');
    for (const yy of [0.12, H * 0.46]) { g = new THREE.BoxGeometry(L - 0.02, 0.09, t + 0.02); g.translate(L / 2, yy, 0); add(g, 'woodDark'); }
    const gw = L - 0.34, gh = Math.min(1.0, H * 0.36), gy = H - 0.32 - gh / 2;
    g = new THREE.BoxGeometry(gw, gh, t + 0.014); g.translate(L / 2, gy, 0); add(g, 'glassPanel');
    for (const sx of [L / 2 - gw / 2 - 0.05, L / 2 + gw / 2 + 0.05]) { g = new THREE.BoxGeometry(0.07, gh + 0.12, t + 0.03); g.translate(sx, gy, 0); add(g, 'woodDark'); }
    for (const sy of [gy - gh / 2 - 0.04, gy + gh / 2 + 0.04]) { g = new THREE.BoxGeometry(gw + 0.16, 0.07, t + 0.03); g.translate(L / 2, sy, 0); add(g, 'woodDark'); }
    // 把手（两侧）
    for (const sz of [-1, 1]) {
      const hg = new THREE.CylinderGeometry(0.022, 0.022, 0.5, 8); hg.translate(L - 0.2, 1.05, sz * 0.07); add(hg, 'gold');
      const pl = new THREE.BoxGeometry(0.05, 0.16, 0.02); pl.translate(L - 0.2, 1.05, sz * 0.045); add(pl, 'gold');
    }
    this.extras.push(grp);
    const segIdx = this.seg(x, z0 + 0.12, x, z1 - 0.12, 0.1);
    const door = {
      id: this.spec.id + ':' + (opts.id || 'door'),
      defId: this.spec.id, label: opts.label || '教室门', zone: opts.zone || opts.label || '',
      group: grp, baseRot, angle: 0, target: 0,
      openDelta: (opts.openDir ?? (x < 0 ? -1 : 1)) * 1.62,
      closedSeg: segIdx, center: this.m(x, (z0 + z1) / 2), x, z0, z1, h: H,
    };
    this.mgr.doors.push(door);
    return door;
  }
  /** 门洞过门石 + 地垫 + 门框（室内一侧） */
  doorway(x0, x1, z0, z1, floorMat, tile, h, mat = 'woodDark') {
    this.quad(floorMat, x0, x1, z0, z1, 0.004, tile);
    this.box('brass', x0, x1, 0.036, 0.052, z0, z0 + 0.12);
    this.box('brass', x0, x1, 0.036, 0.052, z1 - 0.12, z1);
    for (const x of [x0, x1]) this.box(mat, x - 0.06, x + 0.06, 0, h, z0 - 0.03, z1 + 0.03);
    this.box(mat, x0 - 0.1, x1 + 0.1, h, h + 0.1, z0 - 0.03, z1 + 0.03);
  }
  finish() {
    for (const [key, geos] of this.buckets) {
      if (!geos.length) continue;
      const merged = mergeGeometries(geos, false);
      for (const g of geos) g.dispose();
      if (!merged) continue;
      const mat = this.mats[key];
      if (!mat) { console.warn('[interior] missing material', key); continue; }
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = false; mesh.receiveShadow = true;
      if (key === 'glassPanel') mesh.renderOrder = 4;
      this.group.add(mesh);
    }
    for (const e of this.extras) this.group.add(e);
    this.mgr.root.add(this.group);
  }
}

/* ================================================================== 家具小件 */
function plant(k, x, z, s = 1) {
  k.cyl('pot', x, z, 0, 0.55 * s, 0.3 * s, 0.22 * s, 12);
  k.cyl('soil', x, z, 0.52 * s, 0.56 * s, 0.27 * s, 0.27 * s, 12);
  k.sph('leaf', x, 1.02 * s, z, 0.42 * s, 1, 1.15, 1);
  k.sph('leaf2', x + 0.18 * s, 1.28 * s, z - 0.08 * s, 0.3 * s, 1, 1.2, 1);
  k.sph('leaf', x - 0.2 * s, 1.24 * s, z + 0.1 * s, 0.28 * s, 1, 1.1, 1);
  k.sph('leaf2', x + 0.02 * s, 1.56 * s, z + 0.02 * s, 0.24 * s, 1, 1.3, 1);
  k.sph('leaf', x - 0.05 * s, 1.3 * s, z + 0.2 * s, 0.22 * s, 1, 1.1, 1);
  k.circ(x, z, 0.4 * s);
}
function chair(k, x, z, ry = 0, mat = 'woodMid', legMat = 'metal') {
  k.boxC(mat, x, z, 0.44, 0.44, 0.43, 0.48, ry);
  const c = Math.cos(ry), s = Math.sin(ry);
  const P = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
  let p = P(0, -0.2); k.boxC(mat, p[0], p[1], 0.44, 0.05, 0.48, 0.92, ry);
  for (const [lx, lz] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) { p = P(lx, lz); k.boxC(legMat, p[0], p[1], 0.035, 0.035, 0, 0.43, ry); }
}
function bench(k, x, z, len, ry = 0) {
  k.boxL('woodMid', x, 0, z, ry, 0, 0.44, 0, len, 0.07, 0.46);
  k.boxL('woodMid', x, 0, z, ry, 0, 0.78, -0.2, len, 0.36, 0.06);
  const c = Math.cos(ry), s = Math.sin(ry);
  const P = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
  for (const lx of [-len / 2 + 0.15, len / 2 - 0.15]) { const p = P(lx, 0); k.boxL('metal', p[0], 0, p[1], ry, 0, 0.22, 0, 0.07, 0.44, 0.44); }
  k.blockL(x, z, ry, -len / 2, len / 2, -0.28, 0.26, 0.08);
}
/** 学生课桌（双人）：学生面向局部 -z，椅子在 +z 侧 */
function studentDesk(k, ox, oz, ry, seats = 2) {
  const L = 1.5, D = 0.55;
  const B = (mat, lx, ly, lz, w, h, d) => k.boxL(mat, ox, 0, oz, ry, lx, ly, lz, w, h, d);
  B('deskTop', 0, 0.74, 0, L, 0.04, D);
  B('woodMid', 0, 0.52, -D / 2 + 0.03, L - 0.06, 0.4, 0.03);
  B('woodMid', 0, 0.62, 0.02, L - 0.1, 0.025, D - 0.14);
  for (const sx of [-1, 1]) B('metal', sx * (L / 2 - 0.07), 0.36, 0, 0.05, 0.72, D - 0.06);
  B('metal', 0, 0.15, 0, L - 0.2, 0.03, 0.04);
  const c = Math.cos(ry), s = Math.sin(ry);
  const P = (lx, lz) => [ox + lx * c + lz * s, oz - lx * s + lz * c];
  for (const sx of (seats === 2 ? [-0.38, 0.38] : [0])) { const p = P(sx, 0.68); chair(k, p[0], p[1], ry + Math.PI, 'woodMid', 'metal'); }
  k.blockL(ox, oz, ry, -L / 2 - 0.05, L / 2 + 0.05, -D / 2 - 0.05, 1.0, 0.08);
}
function readingTable(k, x, z) {
  const L = 6.2, D = 1.5;
  k.box('deskTop', x - L / 2, x + L / 2, 0.74, 0.78, z - D / 2, z + D / 2);
  k.box('woodMid', x - L / 2 + 0.05, x + L / 2 - 0.05, 0.7, 0.74, z - D / 2 + 0.05, z + D / 2 - 0.05);
  for (const sx of [-1, 1]) {
    const px = x + sx * (L / 2 - 0.45);
    k.box('woodDark', px - 0.07, px + 0.07, 0, 0.74, z - D / 2 + 0.12, z + D / 2 - 0.12);
  }
  k.box('woodMid', x - L / 2 + 0.2, x + L / 2 - 0.2, 0.78, 1.04, z - 0.04, z + 0.04);
  for (const lx of [-1.9, 0, 1.9]) {
    k.cyl('brass', x + lx, z, 1.04, 1.3, 0.018, 0.022, 8);
    k.box('fabricGreen', x + lx - 0.24, x + lx + 0.24, 1.3, 1.4, z - 0.11, z + 0.11);
    k.box('emit', x + lx - 0.2, x + lx + 0.2, 1.285, 1.3, z - 0.08, z + 0.08);
  }
  for (const sx of [-2.1, 0, 2.1]) { chair(k, x + sx, z + 0.98, Math.PI); chair(k, x + sx, z - 0.98, 0); }
  k.block(x - L / 2 - 0.15, x + L / 2 + 0.15, z - 1.36, z + 1.36, 0.08);
}
/** 书架单元（面朝 +z 局部方向），w 宽、h 高，背靠 z 处 */
function bookshelf(k, x, z, w, h, ry = 0, depth = 0.44) {
  const c = Math.cos(ry), s = Math.sin(ry);
  const B = (mat, lx, ly, lz, bw, bh, bd) => k.boxL(mat, x, 0, z, ry, lx, ly, lz, bw, bh, bd);
  B('woodDark', 0, h / 2, -depth / 2, w, h, depth);
  B('woodMid', 0, h + 0.07, -depth / 2 + 0.02, w + 0.1, 0.14, depth + 0.08);
  B('woodMid', 0, 0.06, -depth / 2 + 0.02, w + 0.06, 0.12, depth + 0.04);
  const pz = 0.012;
  k.panel(k.T.bookshelf, w - 0.08, h - 0.12, x + pz * s, h / 2 + 0.02, z + pz * c, ry, { rough: 0.8 });
  k.blockL(x, z, ry, -w / 2, w / 2, -depth - 0.02, 0.06, 0.08);
}
/** 窗户：平面 + 窗框 + 窗台，ry 为窗面朝向 */
function windowPane(k, x, y, z, w, h, ry = 0) {
  const c = Math.cos(ry), s = Math.sin(ry);
  const B = (mat, lx, ly, lz, bw, bh, bd) => k.boxL(mat, x, y, z, ry, lx, ly, lz, bw, bh, bd);
  k.panel(k.T.windowView, w, h, x + 0.03 * s, y, z + 0.03 * c, ry, { win: true });
  B('woodDark', 0, h / 2 + 0.05, 0.06, w + 0.22, 0.1, 0.1);
  B('woodDark', 0, -h / 2 - 0.04, 0.1, w + 0.32, 0.08, 0.28);
  for (const sx of [-1, 1]) B('woodDark', sx * (w / 2 + 0.05), 0, 0.06, 0.1, h, 0.1);
  B('woodDark', 0, 0, 0.065, 0.05, h, 0.06);
  B('woodDark', 0, h * 0.2, 0.065, w, 0.05, 0.06);
}
/** 展签立牌 */
function plaque(k, x, z, ry, lines) {
  k.cyl('brass', x, z, 0, 0.92, 0.024, 0.03, 8);
  k.cyl('brass', x, z, 0, 0.03, 0.16, 0.18, 12);
  k.boxC('brass', x, z, 0.9, 0.05, 0.92, 0.96, ry);
  const tex = k.T.plate(lines, { W: 640, H: 420 });
  k.panel(tex, 0.8, 0.53, x, 1.2, z, ry, { rough: 0.5 });
  k.circ(x, z, 0.2);
}

/* ---------------------------------------------------------------- 学科道具 */
/** 桌面电脑：显示器朝 ry 方向（默认 +x），键盘在屏幕前方；y0 为桌面高度 */
function computer(k, x, z, ry = Math.PI / 2, y0 = 0.76) {
  const c = Math.cos(ry), s = Math.sin(ry);
  const P = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
  let p = P(0, 0);
  k.boxC('black', p[0], p[1], 0.24, 0.17, y0, y0 + 0.025, ry);
  p = P(0, -0.02);
  k.boxC('metal', p[0], p[1], 0.05, 0.05, y0 + 0.025, y0 + 0.14, ry);
  p = P(0, -0.03);
  k.boxC('black', p[0], p[1], 0.5, 0.045, y0 + 0.12, y0 + 0.44, ry);
  p = P(0, 0.002);
  k.boxC('emitCool', p[0], p[1], 0.43, 0.014, y0 + 0.16, y0 + 0.4, ry);
  p = P(0, 0.28);
  k.boxC('white', p[0], p[1], 0.33, 0.12, y0, y0 + 0.02, ry);
  p = P(0, 0.34);
  k.boxC('black', p[0], p[1], 0.12, 0.09, y0, y0 + 0.015, ry);
}
/** 显微镜：底座 + 镜臂 + 载物台 + 倾斜镜筒 + 目镜 */
function microscope(k, x, z, ry = 0) {
  const c = Math.cos(ry), s = Math.sin(ry);
  const P = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
  k.boxC('metal', x, z, 0.26, 0.34, 0.74, 0.78, ry);
  let p = P(0, -0.13);
  k.cyl('metal', p[0], p[1], 0.78, 1.12, 0.032, 0.042, 8);
  p = P(0, -0.01);
  k.boxC('black', p[0], p[1], 0.2, 0.2, 0.84, 0.875, ry);
  p = P(0, -0.02);
  k.cylL('steel', p[0], 0.98, p[1], 0, 0, 0.1, 0, 0.045, 0.035, 0.3, 10, 0.42, 0);
  p = P(0, 0.055);
  k.cylL('black', p[0], 1.13, p[1], 0, 0, 0.04, 0, 0.028, 0.032, 0.1, 8, 0.42, 0);
  p = P(0, 0.0);
  k.boxC('emitCool', p[0], p[1], 0.09, 0.09, 0.875, 0.89, ry);
}
/** 烧杯：玻璃杯 + 彩色液体 */
function beaker(k, x, z, r = 0.07, h = 0.2, liquid = 'liquidBlue', y0 = 0.78) {
  k.cyl('glassBottle', x, z, y0, y0 + h, r, r * 0.92, 12);
  k.cyl(liquid, x, z, y0 + 0.006, y0 + h * 0.6, r * 0.82, r * 0.78, 12);
}
/** 锥形瓶 */
function flask(k, x, z, liquid = 'liquidGreen', y0 = 0.78) {
  k.sph('glassBottle', x, y0 + 0.1, z, 0.115, 1, 0.95, 1, 12);
  k.cyl('glassBottle', x, z, y0 + 0.18, y0 + 0.34, 0.035, 0.045, 10);
  k.sph(liquid, x, y0 + 0.075, z, 0.088, 1, 0.7, 1, 10);
}
/** 试剂瓶（带瓶盖） */
function reagentBottle(k, x, z, liquid = 'liquidAmber', y0 = 0.78) {
  k.cyl('glassBottle', x, z, y0, y0 + 0.16, 0.055, 0.06, 10);
  k.cyl(liquid, x, z, y0 + 0.01, y0 + 0.1, 0.048, 0.05, 10);
  k.cyl('black', x, z, y0 + 0.16, y0 + 0.2, 0.035, 0.035, 10);
}
/** 试管架（6 支试管） */
function testTubes(k, x, z, ry = 0) {
  const c = Math.cos(ry), s = Math.sin(ry);
  const P = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
  let p = P(0, 0);
  k.boxC('woodMid', p[0], p[1], 0.42, 0.12, 0.78, 0.82, ry);
  k.boxC('woodMid', p[0], p[1], 0.42, 0.12, 0.9, 0.93, ry);
  const cols = ['liquidBlue', 'liquidGreen', 'liquidAmber', 'liquidPink', 'liquidBlue', 'liquidGreen'];
  for (let i = 0; i < 6; i++) {
    p = P(-0.16 + i * 0.064, 0);
    k.cyl('glassBottle', p[0], p[1], 0.8, 0.99, 0.018, 0.018, 8);
    k.cyl(cols[i], p[0], p[1], 0.805, 0.87, 0.013, 0.013, 8);
  }
}
/** 物理演示台：斜面 + 小车 + 滑轮 + 悬挂砝码 */
function physicsDemo(k, x, z, ry = 0) {
  const c = Math.cos(ry), s = Math.sin(ry);
  const P = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
  // 底座
  k.boxC('woodMid', x, z, 1.5, 0.7, 0, 0.8, ry);
  k.boxC('woodLight', x, z, 1.56, 0.76, 0.8, 0.86, ry);
  // 斜面（本地坐标里绕 z 倾斜）
  const slope = new THREE.BoxGeometry(1.0, 0.05, 0.46);
  slope.rotateZ(0.3); slope.rotateY(ry); slope.translate(x, 0.99, z);
  k.add('woodLight', slope);
  // 小车
  let p = P(-0.2, 0);
  k.boxC('fabricRed', p[0], p[1], 0.24, 0.2, 1.02, 1.12, ry);
  p = P(-0.2, 0.1); k.cyl('black', p[0], p[1], 1.0, 1.07, 0.035, 0.035, 8);
  p = P(-0.2, -0.1); k.cyl('black', p[0], p[1], 1.0, 1.07, 0.035, 0.035, 8);
  // 滑轮支架 + 细线 + 砝码
  p = P(0.62, 0);
  k.cyl('metal', p[0], p[1], 0.86, 1.28, 0.02, 0.025, 8);
  p = P(0.62, 0);
  k.torus('steel', p[0], 1.28, p[1], 0.07, 0.014, 16, 6, 0, ry);
  p = P(0.62, 0.12);
  k.boxC('fabricRed', p[0], p[1], 0.14, 0.14, 0.94, 1.12, ry);
  k.boxC('steel', p[0], p[1], 0.16, 0.16, 0.9, 0.94, ry);
}
/** 元素周期表（简化但可读） */
function periodicTable() {
  const W = 1024, H = 640;
  return tex(W, H, (g) => {
    g.fillStyle = '#10261f'; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#c9a050'; g.lineWidth = 5; g.strokeRect(12, 12, W - 24, H - 24);
    g.fillStyle = '#e9c67e'; g.font = `700 44px ${CN_SERIF}`; g.textAlign = 'left'; g.textBaseline = 'middle';
    g.fillText('元素周期表', 36, 46);
    g.font = `500 20px ${CN_SANS}`; g.fillStyle = 'rgba(240,231,210,0.7)';
    g.fillText('PERIODIC TABLE OF ELEMENTS', 290, 50);
    const cols = ['#3b6e8f', '#7a3b2a', '#5c7a3a', '#8a6a3a', '#4a5a7a', '#6a4a7a', '#3f7a6a', '#8a4a5a'];
    const rows = [
      ['H', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', 'He'],
      ['Li', 'Be', '', '', '', '', '', '', '', '', '', '', 'B', 'C', 'N', 'O', 'F', 'Ne'],
      ['Na', 'Mg', '', '', '', '', '', '', '', '', '', '', 'Al', 'Si', 'P', 'S', 'Cl', 'Ar'],
      ['K', 'Ca', 'Sc', 'Ti', 'V', 'Cr', 'Mn', 'Fe', 'Co', 'Ni', 'Cu', 'Zn', 'Ga', 'Ge', 'As', 'Se', 'Br', 'Kr'],
      ['Rb', 'Sr', 'Y', 'Zr', 'Nb', 'Mo', 'Tc', 'Ru', 'Rh', 'Pd', 'Ag', 'Cd', 'In', 'Sn', 'Sb', 'Te', 'I', 'Xe'],
      ['Cs', 'Ba', 'La', 'Hf', 'Ta', 'W', 'Re', 'Os', 'Ir', 'Pt', 'Au', 'Hg', 'Tl', 'Pb', 'Bi', 'Po', 'At', 'Rn'],
      ['Fr', 'Ra', 'Ac', 'Rf', 'Db', 'Sg', 'Bh', 'Hs', 'Mt', 'Ds', 'Rg', 'Cn', 'Nh', 'Fl', 'Mc', 'Lv', 'Ts', 'Og'],
    ];
    const x0 = 36, y0 = 86, cw = 52, ch = 70, gap = 3;
    rows.forEach((row, ri) => row.forEach((sym, ci) => {
      if (!sym) return;
      const x = x0 + ci * (cw + gap), y = y0 + ri * (ch + gap);
      const grp = (ci <= 1 && ri >= 3) || sym === 'H' ? 0 : ci >= 15 ? 5 : ci >= 12 ? 3 : ci >= 2 && ri >= 3 ? 2 : 1;
      g.fillStyle = cols[grp % cols.length]; g.fillRect(x, y, cw, ch);
      g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = 1; g.strokeRect(x + 0.5, y + 0.5, cw - 1, ch - 1);
      g.fillStyle = '#f4eedf'; g.font = `700 24px ${CN_SANS}`; g.textAlign = 'center'; g.fillText(sym, x + cw / 2, y + ch / 2 + 1);
    }));
    g.textAlign = 'left'; g.font = `500 20px ${CN_SANS}`; g.fillStyle = 'rgba(240,231,210,0.62)';
    g.fillText('氢氦锂铍硼 · 碳氮氧氟氖 · 钠镁铝硅磷 · 硫氯氩钾钙', 36, H - 34);
  }, { repeat: false });
}
/** 课堂幻灯片（深色投影幕） */
function slideTex(title, sub, lines) {
  const W = 1024, H = 576;
  return tex(W, H, (g) => {
    const gr = g.createLinearGradient(0, 0, W, H);
    gr.addColorStop(0, '#0d2138'); gr.addColorStop(1, '#153a57');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.fillStyle = '#e9c67e'; g.fillRect(0, 0, 14, H);
    g.textAlign = 'left'; g.textBaseline = 'middle';
    g.fillStyle = '#f4eedf'; g.font = `700 54px ${CN_SERIF}`; g.fillText(title, 62, 86);
    g.fillStyle = 'rgba(233,198,126,0.85)'; g.font = `500 28px ${CN_SANS}`; g.fillText(sub, 64, 146);
    g.strokeStyle = 'rgba(233,198,126,0.45)'; g.lineWidth = 2; g.beginPath(); g.moveTo(60, 180); g.lineTo(W - 60, 180); g.stroke();
    g.font = `500 34px ${CN_SANS}`;
    lines.forEach((ln, i) => {
      g.fillStyle = ln.startsWith('!') ? '#f0c06a' : '#e8e2d4';
      g.fillText(ln.replace(/^!/, ''), 70, 244 + i * 64);
    });
    g.fillStyle = 'rgba(240,231,210,0.5)'; g.font = `500 22px ${CN_SANS}`; g.fillText('东北林业大学 · 丹青楼', W - 330, H - 34);
  }, { repeat: false });
}

/* ================================================================== 室内定义 */
const SPECS = [];

/* ---------------------------------------------------------------- 主楼 · 一层大厅 */
SPECS.push({
  id: 'main', name: '主楼', zone: '主楼 · 一层大厅', floorY: 0.9,
  rooms: [{ x0: -19.2, x1: 19.2, z0: -11.2, z1: 17.2, ceil: 5.7 }],
  elev: [
    { x0: -77, x1: 77, z0: -22, z1: 30.6, h: 0.9 },
    { x0: -21, x1: 21, z0: 22, z1: 31, h: 0.9 },
    { x0: -19, x1: 19, z0: 30.6, z1: 35.6, ramp: [30.6, 35.6, 0.9, 0] },
  ],
  door: { lx: 0, lz: 18.9, label: '主楼大厅', sub: '直接走进去' },
  build(k) {
    const H = 5.7, X = 19.2;
    const T = k.T;
    // 地面 / 天花
    k.quad('floorTerrazzo', -X, X, -11.2, 17.2, 0, 2.4, true);
    k.disc(T.medallion, 0, 5.2, 0.012, 4.35, 64, { rough: 0.4 });
    k.quad('ceil', -X, X, -11.2, 17.2, H, 2.4, false);
    for (const z of [-6.2, 0.4, 7.0, 12.4]) k.box('wall', -X, X, H - 0.42, H, z - 0.2, z + 0.2);
    for (const z of [-2.9, 3.7, 9.7, 14.6]) k.box('emit', -10.5, 10.5, H - 0.07, H - 0.03, z - 0.5, z + 0.5);
    // 墙体
    k.wall('wall', -19.32, -11.44, -19.32, 17.44, H);
    k.wall('wall', 19.32, -11.44, 19.32, 17.44, H);
    k.wall('wall', -19.44, -11.32, 19.44, -11.32, H);
    k.wall('wall', -19.44, 17.32, -1.95, 17.32, H);
    k.wall('wall', 1.95, 17.32, 19.44, 17.32, H);
    k.lintel('wall', -1.95, 1.95, 3.5, H, 17.32);
    // 门洞
    k.doorway(-1.95, 1.95, 17.2, 18.55, 'floorTerrazzo', 2.4, 3.5);
    k.box('red', -1.35, 1.35, 0, 0.014, 18.6, 20.3);
    k.glassDoor(-1.86, 18.22, -1, 1.78, 3.36, 80, 'trimCream', 'lobbyGlass');
    k.glassDoor(1.86, 18.22, 1, 1.78, 3.36, 80, 'trimCream', 'lobbyGlass');

    // 四根大理石方柱
    for (const [cx, cz] of [[-9.2, 2.2], [9.2, 2.2], [-9.2, 10.2], [9.2, 10.2]]) {
      k.box('marble', cx - 0.58, cx + 0.58, 0, 0.3, cz - 0.58, cz + 0.58);
      k.box('marble', cx - 0.45, cx + 0.45, 0.3, H - 0.32, cz - 0.45, cz + 0.45);
      k.box('marble', cx - 0.58, cx + 0.58, H - 0.32, H - 0.04, cz - 0.58, cz + 0.58);
      k.box('brass', cx - 0.48, cx + 0.48, H - 0.36, H - 0.32, cz - 0.48, cz + 0.48);
      k.box('brass', cx - 0.48, cx + 0.48, 0.3, 0.34, cz - 0.48, cz + 0.48);
      k.circ(cx, cz, 0.66);
    }

    // 后墙主景：深色木饰面 + 校徽 + 校名
    k.box('woodDark', -6.4, 6.4, 1.15, 5.5, -11.2, -11.08);
    k.box('brass', -6.4, 6.4, 5.5, 5.56, -11.18, -11.06);
    k.panel(T.emblem, 2.2, 2.2, 0, 4.25, -11.04, 0, { basic: true, transparent: true });
    k.sign({
      text: '东北林业大学', sub: 'NORTHEAST FORESTRY UNIVERSITY · 1952', width: 1400, height: 300,
      color: '#f0d9a6', subColor: '#e2cfa6', font: `700 150px ${CN_SERIF}`, subFont: `600 40px ${CN_SANS}`,
      letterSpacing: 12, subGap: 10,
    }, 9.4, 2.02, 0, 2.25, -11.03);

    // 值班台
    k.box('woodMid', 6.6, 13.6, 0, 1.02, -9.5, -8.15);
    k.box('woodLight', 6.45, 13.75, 1.02, 1.09, -9.6, -8.0);
    k.box('woodDark', 6.75, 13.45, 0.1, 0.98, -8.15, -8.11);
    k.box('black', 8.2, 9.0, 1.09, 1.45, -9.0, -8.5);
    k.box('emitCool', 8.24, 8.96, 1.12, 1.42, -8.5, -8.48);
    k.box('black', 9.6, 10.4, 1.09, 1.45, -9.0, -8.5);
    k.box('emitCool', 9.64, 10.36, 1.12, 1.42, -8.5, -8.48);
    k.box('white', 11.2, 12.4, 1.09, 1.115, -9.0, -8.6);
    k.panel(T.poster('值班室', 'INFORMATION', ['有事请找值班老师', '失物招领 · 校园导览图 · 便民药箱'], { band: '#27483d' }), 1.5, 0.94, 10.1, 0.6, -8.1, 0, { rough: 0.7 });
    k.block(6.5, 13.7, -9.6, -8.0, 0.1);

    // 左墙：校史展板 4 幅
    const leftPosters = [
      ['1952', '建校 · 东北林学院', ['#1952 年，东北林学院在哈尔滨成立', '学校汇聚多方力量，开启了新中国林业高等教育的新篇章。'], '#27483d'],
      ['1956', '主楼落成', ['#1955 年 5 月 1 日，主楼破土动工', '1956 年落成启用。米黄色石材立面、层层收分的中央塔楼，成为一代代东林人的共同记忆。'], '#7a3b2a'],
      ['1985', '更名为东北林业大学', ['#1985 年，学校更名为东北林业大学', '学科从林业拓展到林学、工程、理学、经管、文法等多个门类。'], '#27483d'],
      ['2012', '建校六十周年', ['#六十载树木树人', '这一年，第一教学楼更名为“锦绣楼”，第二教学楼有了名字“丹青楼”——把国土绘成丹青，替山河妆成锦绣。'], '#7a3b2a'],
    ];
    leftPosters.forEach(([t, s, body, band], i) => {
      const z = -8.4 + i * 2.15;
      k.box('woodDark', -19.2, -19.14, 1.15, 3.5, z - 0.85, z + 0.85);
      k.panel(T.poster(t, s, body, { band }), 1.5, 2.18, -19.12, 2.33, z, Math.PI / 2, { rough: 0.8 });
    });
    // 右墙：校训 + 2 幅海报
    k.box('woodDark', 19.14, 19.2, 2.35, 4.25, -7.2, -1.4);
    k.sign({ text: '学参天地 · 德合自然', width: 1300, height: 220, color: '#f0d9a6', font: `700 128px ${CN_KAI}`, letterSpacing: 14 }, 5.4, 0.92, 19.12, 3.3, -4.3, -Math.PI / 2);
    const rightPosters = [
      ['东林精神', '树木树人 · 知山知水', ['#自 1952 年建校以来', '“学参天地，德合自然”的校训，把治学与做人写进了同一句话里：探究天地间的规律，让德行合乎自然。']],
      ['校园四季', '春华 · 秋实', ['#初秋的东林', '红松仍是深绿，白桦与枫树却已金黄、橙红。从主楼前草坪到知园小径，这是一年里颜色最丰富的时节。']],
    ];
    rightPosters.forEach(([t, s, body], i) => {
      const z = -9.2 + i * 6.2;
      k.box('woodDark', 19.14, 19.2, 1.15, 3.5, z - 0.85, z + 0.85);
      k.panel(T.poster(t, s, body, { band: '#27483d' }), 1.5, 2.18, 19.12, 2.33, z, -Math.PI / 2, { rough: 0.8 });
    });

    // 后墙左侧：通向二楼的楼梯（红绒绳拦起）
    {
      const sx0 = -17.0, sx1 = -6.6, zFoot = -5.55, steps = 9, rise = 0.18, tread = 0.32;
      for (let i = 0; i < steps; i++) {
        const z1 = zFoot - i * tread, z0 = z1 - tread;
        k.box(i % 2 ? 'marble' : 'baseStone', sx0, sx1, 0, (i + 1) * rise, z0, z1);
        k.box('brass', sx0, sx1, (i + 1) * rise - 0.02, (i + 1) * rise, z1 - 0.05, z1);
      }
      const topY = steps * rise, zTop = zFoot - steps * tread;
      k.box('marbleDark', sx0, sx1, 0, topY, -11.2, zTop);
      k.box('woodMid', sx0, sx1, topY, topY + 0.04, zTop, zTop + 0.12);
      // 扶手（斜梁 + 立柱）
      const run = zFoot - zTop, ang = Math.atan2(topY, run), len = Math.hypot(run, topY);
      for (const rx of [sx0 + 0.05, sx1 - 0.05]) {
        const g = new THREE.BoxGeometry(0.09, 0.09, len + 0.2);
        g.rotateX(-ang); g.translate(rx, topY / 2 + 0.92, (zFoot + zTop) / 2); k.add('woodDark', g);
        for (let i = 0; i <= 4; i++) {
          const t = i / 4, z = zFoot - t * run, y = t * topY;
          k.box('metal', rx - 0.03, rx + 0.03, y, y + 0.92, z - 0.03, z + 0.03);
        }
      }
      // 楼梯平台：窗与指示
      k.panel(T.windowView, 3.0, 2.3, -11.8, 3.35, -11.14, 0, { win: true });
      k.box('woodDark', -13.42, -10.18, 2.15, 2.23, -11.2, -11.12);
      // 拦绳
      k.cyl('brass', -16.7, -5.05, 0, 0.98, 0.035, 0.05, 10);
      k.cyl('brass', -6.9, -5.05, 0, 0.98, 0.035, 0.05, 10);
      k.cyl('brass', -16.7, -5.05, 0, 0.04, 0.16, 0.18, 12);
      k.cyl('brass', -6.9, -5.05, 0, 0.04, 0.16, 0.18, 12);
      const rope = new THREE.CylinderGeometry(0.035, 0.035, 9.6, 8); rope.rotateZ(Math.PI / 2); rope.translate(-11.8, 0.82, -5.05);
      k.add('fabricRed', rope);
      k.seg(-17.1, -5.05, -6.5, -5.05, 0.14);
      // 立牌
      k.cyl('brass', -11.8, -4.45, 0, 1.0, 0.02, 0.03, 8);
      k.cyl('brass', -11.8, -4.45, 0, 0.03, 0.18, 0.2, 12);
      k.panel(T.poster('温馨提示', 'STAIRS', ['二楼及以上为教学与办公区域', '参观请在一层大厅止步，谢谢配合。'], { band: '#7a3b2a', paper: '#f1e9d8' }), 0.62, 0.9, -11.8, 1.45, -4.42, 0, { rough: 0.7 });
      k.circ(-11.8, -4.45, 0.24);
    }

    // 楼层索引（门内右侧）
    k.panel(T.board('楼层索引', [
      ['一层', '大厅 · 值班室 · 校史展'], ['二层', '阶梯教室 · 实验室'], ['三层', '教室 · 教师办公室'],
      ['四层', '专业实验室'], ['五至六层', '研究用房 · 资料室'],
    ], { sub: 'MAIN BUILDING · FLOOR GUIDE', foot: '东北林业大学 · 主楼' }), 2.2, 1.375, 5.8, 1.85, 17.17, Math.PI, { rough: 0.75 });
    k.box('woodDark', 4.65, 6.95, 1.1, 2.6, 17.16, 17.2);

    // 绿植
    plant(k, -3.6, 15.6, 1.15); plant(k, 3.6, 15.6, 1.15);
    plant(k, -16.9, 13.8, 1.05); plant(k, 16.9, 13.8, 1.05);

    // 吊灯（环形）
    for (const [cx, cz] of [[-9.2, 6.2], [9.2, 6.2]]) {
      k.cyl('metal', cx, cz, H - 1.5, H, 0.025, 0.025, 6);
      k.torus('brass', cx, H - 1.5, cz, 1.15, 0.05, 28, 8, Math.PI / 2);
      k.torus('emitWarm', cx, H - 1.56, cz, 1.05, 0.055, 28, 6, Math.PI / 2);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; k.sph('emitWarm', cx + Math.cos(a) * 1.15, H - 1.68, cz + Math.sin(a) * 1.15, 0.085, 1, 1.25, 1, 10); }
    }

    k.light(-8.5, 6.0, 4.5, 0xffe4bc, 30, 26);
    k.light(8.5, 6.0, 4.5, 0xffe4bc, 30, 26);
  },
  ext(k) {
    // 台基围栏（台阶处留口）
    k.seg(-77, 30.6, -21, 30.6, 0.14); k.seg(21, 30.6, 77, 30.6, 0.14);
    k.seg(-21, 31, -19, 31, 0.14); k.seg(19, 31, 21, 31, 0.14);
    k.seg(-77, -22, -77, 30.6, 0.14); k.seg(77, -22, 77, 30.6, 0.14); k.seg(-77, -22, 77, -22, 0.14);
    // 门廊柱
    for (const x of [-13, -7.8, -2.6, 2.6, 7.8, 13]) k.circ(x, 25.6, 0.9);
    // 两翼、侧馆、中央体块侧面、后楼（不可进入的部分整块挡住）
    k.block(-54, -20, -16, 4); k.block(20, 54, -16, 4);
    k.block(-75, -53, -14, 20); k.block(53, 75, -14, 20);
    k.seg(-20, 4, -20, 18, 0.16); k.seg(20, 4, 20, 18, 0.16);
    k.block(-62, 62, -32.2, -16.2, 0.16);
  },
});

/* ---------------------------------------------------------------- 图书馆 A 楼 · 一层 */
SPECS.push({
  id: 'libraryA', name: '图书馆', zone: '图书馆 · 一层阅览区', floorY: 1.1,
  rooms: [{ x0: -39.6, x1: 39.6, z0: -21.2, z1: 21.0, ceil: 4.6 }],
  elev: [
    { x0: -41.4, x1: 41.4, z0: -22.9, z1: 22.9, h: 1.1 },
    { x0: -15, x1: 15, z0: 22.9, z1: 30.56, h: 0.95 },
    { x0: -15.8, x1: 15.8, z0: 30.56, z1: 36.1, ramp: [30.56, 36.1, 0.95, 0] },
  ],
  door: { lx: 0, lz: 22.9, label: '图书馆大厅', sub: '直接走进去' },
  build(k) {
    const H = 4.6, X = 39.6, T = k.T;
    // 地面：门厅石材 + 阅览区木地板
    k.quad('floorStone', -X, X, -21.2, 21.0, 0, 2.4, true);
    k.quad('floorWood', -X, X, -21.2, 12.0, 0.004, 2.4, true);
    k.quad('ceil', -X, X, -21.2, 21.0, H, 2.4, false);
    for (const z of [-17.5, -11.5, -5.5, 0.5, 6.5, 12.5, 18.5]) k.box('wall', -X, X, H - 0.3, H, z - 0.16, z + 0.16);
    // 灯带
    for (const x of [-26, -9, 8, 25]) for (const z of [-3, -14]) k.box('emit', x - 3.2, x + 3.2, H - 0.055, H - 0.02, z - 0.2, z + 0.2);
    for (const z of [10.5, 16.5]) for (const x of [-24, 0, 24]) k.box('emit', x - 3.8, x + 3.8, H - 0.055, H - 0.02, z - 0.18, z + 0.18);

    // 墙体
    k.wall('wall', -39.72, -21.44, -39.72, 21.24, H);
    k.wall('wall', 39.72, -21.44, 39.72, 21.24, H);
    k.wall('wall', -39.84, -21.32, 39.84, -21.32, H);
    k.wall('wall', -39.84, 21.12, -2.1, 21.12, H);
    k.wall('wall', 2.1, 21.12, 39.84, 21.12, H);
    k.lintel('wall', -2.1, 2.1, 3.6, H, 21.12);
    k.doorway(-2.1, 2.1, 21.0, 22.5, 'floorStone', 2.4, 3.6);
    k.glassDoor(-2.0, 22.12, -1, 1.92, 3.42, 80, 'trimCream', 'lobbyGlass');
    k.glassDoor(2.0, 22.12, 1, 1.92, 3.42, 80, 'trimCream', 'lobbyGlass');

    // 侧墙高窗（大厅 2 + 阅览区 2，左右对称）
    for (const z of [-4.5, 1.5, 9.5, 15.5]) {
      windowPane(k, -39.56, 2.45, z, 3.0, 2.7, Math.PI / 2);
      windowPane(k, 39.56, 2.45, z, 3.0, 2.7, -Math.PI / 2);
    }

    // —— 门厅 ——
    // 借还书处
    k.box('woodMid', -15, -3, 0, 1.04, 7.0, 8.5);
    k.box('woodLight', -15.15, -2.85, 1.04, 1.11, 6.9, 8.62);
    k.box('woodDark', -14.85, -3.15, 0.12, 1.0, 8.5, 8.54);
    k.box('black', -11.6, -10.8, 1.11, 1.46, 7.5, 8.0); k.box('emitCool', -11.56, -10.84, 1.14, 1.43, 8.0, 8.02);
    k.box('black', -9.8, -9.0, 1.11, 1.46, 7.5, 8.0); k.box('emitCool', -9.76, -9.04, 1.14, 1.43, 8.0, 8.02);
    k.box('white', -6.4, -5.6, 1.11, 1.14, 7.4, 8.1);
    k.box('black', -13.4, -12.6, 1.11, 1.2, 7.6, 8.1);
    k.sign({ text: '借还书处', sub: 'CIRCULATION & REFERENCE', width: 1000, height: 280, bg: '#27483d', color: '#f0d9a6', subColor: '#d8c9a6', font: `700 120px ${CN_SERIF}`, subFont: `600 34px ${CN_SANS}`, letterSpacing: 10, border: { color: '#c9a050', w: 6, inset: 10, r: 8 } }, 3.6, 1.0, -9, 3.55, 7.75, 0);
    k.cyl('metal', -12.4, 7.75, 3.6, H, 0.02, 0.02, 6); k.cyl('metal', -5.6, 7.75, 3.6, H, 0.02, 0.02, 6);
    k.block(-15.1, -2.9, 6.9, 8.6, 0.1);

    // 馆藏检索 OPAC
    k.box('woodMid', 7, 15, 0, 0.76, 9.6, 10.8);
    k.box('deskTop', 6.9, 15.1, 0.76, 0.8, 9.5, 10.9);
    for (const cx of [8.2, 10.2, 12.2, 14.0]) {
      k.box('black', cx - 0.34, cx + 0.34, 0.8, 1.18, 10.35, 10.5);
      k.box('emitCool', cx - 0.31, cx + 0.31, 0.84, 1.15, 10.335, 10.35);
      k.box('metal', cx - 0.16, cx + 0.16, 0.8, 0.84, 10.38, 10.6);
    }
    k.panel(T.plate(['馆藏检索 OPAC', '输入书名、作者或关键词，查询馆藏位置与借阅状态'], { W: 900, H: 300 }), 1.9, 0.63, 11, 0.45, 9.58, Math.PI, { rough: 0.6 });
    k.block(6.9, 15.1, 9.5, 10.9, 0.1);

    // 新书推荐
    k.box('woodMid', 30, 37, 0, 0.55, 10.0, 11.2);
    k.box('woodDark', 30.1, 36.9, 0.55, 1.12, 10.05, 10.2);
    k.panel(T.bookshelf, 6.8, 0.52, 33.5, 0.83, 10.22, 0, { rough: 0.8 });
    k.box('woodLight', 29.9, 37.1, 1.12, 1.17, 9.95, 10.3);
    k.sign({ text: '新书推荐', width: 800, height: 180, bg: '#7a3b2a', color: '#ffe6b0', font: `700 108px ${CN_SERIF}`, letterSpacing: 10 }, 2.4, 0.54, 33.5, 1.55, 10.1, 0);
    k.block(29.9, 37.1, 9.95, 11.25, 0.1);

    // 防盗检测门
    for (const gx of [-1.5, 0, 1.5]) {
      k.box('steel', gx - 0.09, gx + 0.09, 0, 1.02, 18.9, 19.4);
      k.box('black', gx - 0.1, gx + 0.1, 1.02, 1.1, 18.88, 19.42);
      k.box('emitGreen', gx - 0.04, gx + 0.04, 0.98, 1.02, 19.39, 19.41);
      k.circ(gx, 19.15, 0.17);
    }
    plant(k, -4.4, 19.3, 1.05); plant(k, 4.4, 19.3, 1.05);
    // 门内两侧墙面
    k.sign({ text: '静', sub: '静以修身 · 学以广才', width: 800, height: 620, color: '#27483d', subColor: '#6b5a3e', font: `700 330px ${CN_KAI}`, subFont: `600 44px ${CN_SANS}` }, 2.2, 1.7, -11.5, 2.55, 20.96, Math.PI);
    k.panel(T.board('入馆须知', [
      ['一', '保持安静，请勿大声交谈'], ['二', '书刊阅后请放回原处或还书车'], ['三', '阅览区内请勿饮食'], ['四', '爱护公物，请勿涂画'],
    ], { sub: 'READER GUIDELINES', foot: '图书馆 · A 楼' }), 2.0, 1.25, 11.5, 2.2, 20.96, Math.PI, { rough: 0.75 });

    // —— 阅览区：8 张阅览桌 ——
    for (const tx of [-26, -9, 8, 25]) for (const tz of [-3, -14]) readingTable(k, tx, tz);

    // 后墙书架（中间留出壁龛）
    for (let i = 0; i < 7; i++) {
      bookshelf(k, -36.0 + i * 4.2, -20.72, 4.12, 3.3, 0);
      bookshelf(k, 36.0 - i * 4.2, -20.72, 4.12, 3.3, 0);
    }
    // 中央壁龛
    k.box('woodDark', -8.4, 8.4, 0, 3.95, -21.2, -20.86);
    k.box('brass', -8.4, 8.4, 3.95, 4.02, -21.18, -20.84);
    k.sign({ text: '图书馆', sub: 'LIBRARY · 森林文献信息中心', width: 1200, height: 360, color: '#f0d9a6', subColor: '#e0cfa8', font: `700 170px ${CN_SERIF}`, subFont: `600 44px ${CN_SANS}`, letterSpacing: 16, subGap: 8 }, 6.4, 1.92, 0, 2.85, -20.82);
    k.box('woodMid', -5, 5, 0, 0.92, -21.2, -20.62);
    k.box('woodLight', -5.1, 5.1, 0.92, 0.98, -21.24, -20.56);
    k.box('lobbyGlass', -4.8, 4.8, 0.98, 1.42, -20.95, -20.62);
    k.panel(T.bookshelf, 9.4, 0.8, 0, 0.5, -20.6, 0, { rough: 0.8 });
    k.block(-5.1, 5.1, -21.2, -20.56, 0.1);
    k.block(-8.5, -8.3, -21.2, -20.8, 0.1); k.block(8.3, 8.5, -21.2, -20.8, 0.1);
    plant(k, -6.9, -19.7, 1.05); plant(k, 6.9, -19.7, 1.05);

    // 阅览区两侧靠墙书架
    for (const z of [-18.0, -13.8, -9.6]) {
      bookshelf(k, -39.36, z, 4.1, 3.3, Math.PI / 2);
      bookshelf(k, 39.36, z, 4.1, 3.3, -Math.PI / 2);
    }
    // 还书车
    k.box('woodMid', 17.5, 19.3, 0.12, 0.72, -20.4, -19.9);
    k.box('woodMid', 17.5, 19.3, 0.3, 0.36, -20.4, -19.9);
    for (const wx of [17.6, 19.2]) for (const wz of [-20.32, -19.98]) k.cyl('black', wx, wz, 0, 0.12, 0.05, 0.05, 8);
    k.block(17.45, 19.35, -20.45, -19.85, 0.08);

    k.light(-14, -1, 4.0, 0xfff0d8, 28, 30);
    k.light(14, 6, 4.0, 0xfff0d8, 28, 30);
  },
  ext(k) {
    k.seg(-41.4, 22.9, -15, 22.9, 0.14); k.seg(15, 22.9, 41.4, 22.9, 0.14);
    k.seg(-41.4, -22.9, -41.4, 22.9, 0.14); k.seg(41.4, -22.9, 41.4, 22.9, 0.14); k.seg(-41.4, -22.9, 41.4, -22.9, 0.14);
    k.seg(-15, 22.9, -15, 30.56, 0.14); k.seg(15, 22.9, 15, 30.56, 0.14);
    k.block(-12.65, -10.35, 21.9, 26.5); k.block(10.35, 12.65, 21.9, 26.5);
  },
});

/* ---------------------------------------------------------------- 丹青楼 · 二层门厅与 201–204 教室（地上十层） */
SPECS.push({
  id: 'danqing', name: '丹青楼', zone: '丹青楼 · 二层门厅', floorY: 4.6,
  rooms: [
    { x0: -13.5, x1: 13.5, z0: -9.5, z1: 14.0, ceil: 4.8, zone: '丹青楼 · 二层门厅' },
    { x0: -37.0, x1: -13.74, z0: -9.5, z1: 6.5, ceil: 3.5, zone: '丹青楼 · 201 计算机教室' },
    { x0: -37.0, x1: -13.74, z0: 6.6, z1: 14.0, ceil: 3.5, zone: '丹青楼 · 202 生物研讨室' },
    { x0: 13.74, x1: 37.0, z0: -9.5, z1: 6.5, ceil: 3.5, zone: '丹青楼 · 203 化学教室' },
    { x0: 13.74, x1: 37.0, z0: 6.6, z1: 14.0, ceil: 3.5, zone: '丹青楼 · 204 物理阶梯教室' },
    { x0: -52.0, x1: -37.1, z0: -9.5, z1: 6.5, ceil: 3.5, zone: '丹青楼 · 西侧楼梯间' },
    { x0: 37.1, x1: 52.0, z0: -9.5, z1: 6.5, ceil: 3.5, zone: '丹青楼 · 教师办公室' },
  ],
  elev: [
    { x0: -105.9, x1: 105.9, z0: -15.6, z1: 15.6, h: 1.0 },
    { x0: -52, x1: 52, z0: -9.5, z1: 14.0, h: 4.6 },
    { x0: -14, x1: 14, z0: 14.0, z1: 21.5, h: 4.6 },
    { x0: -14, x1: 14, z0: 21.5, z1: 27.5, ramp: [21.5, 27.5, 4.6, 2.3] },
    { x0: -14, x1: 14, z0: 27.5, z1: 30.5, h: 2.3 },
    { x0: -14, x1: 14, z0: 30.5, z1: 42.5, ramp: [30.5, 42.5, 2.3, 0] },
  ],
  door: { lx: 0, lz: 15.2, label: '丹青楼二层大厅', sub: '沿台阶上到二层' },
  build(k) {
    const H = 4.8, HC = 3.5, T = k.T;
    const shell = (x0, x1, z0, z1, h, lit = true) => {
      k.quad('floorWood', x0, x1, z0, z1, 0, 2.4, true);
      k.quad('ceil', x0, x1, z0, z1, h, 2.4, false);
      if (lit) for (const lx of [x0 + 4, x1 - 4]) for (const lz of [z0 + 3.2, z1 - 3.2]) {
        k.box('emit', lx - 1.8, lx + 1.8, h - 0.055, h - 0.02, lz - 0.18, lz + 0.18);
      }
    };

    // ================= 二层门厅 / 走廊 =================
    k.quad('floorTerrazzo', -13.5, 13.5, -9.5, 14.0, 0, 2.4, true);
    k.quad('ceil', -13.5, 13.5, -9.5, 14.0, H, 2.4, false);
    for (const z of [-4.5, 2.5, 9.0]) k.box('wall', -13.5, 13.5, H - 0.32, H, z - 0.16, z + 0.16);
    for (const [lx, lz] of [[-6.6, 2.2], [6.6, 2.2], [-6.6, 8.6], [6.6, 8.6]]) k.box('emit', lx - 2.2, lx + 2.2, H - 0.055, H - 0.02, lz - 0.2, lz + 0.2);
    // 左右墙各留两个教室门洞
    k.wall('wall', -13.62, -9.62, -13.62, -1.1, H);
    k.lintelZ('wall', -13.62, 2.5, H, -1.1, 1.1);
    k.wall('wall', -13.62, 1.1, -13.62, 8.6, H);
    k.lintelZ('wall', -13.62, 2.5, H, 8.6, 10.8);
    k.wall('wall', -13.62, 10.8, -13.62, 14.12, H);
    k.wall('wall', 13.62, -9.62, 13.62, -1.1, H);
    k.lintelZ('wall', 13.62, 2.5, H, -1.1, 1.1);
    k.wall('wall', 13.62, 1.1, 13.62, 8.6, H);
    k.lintelZ('wall', 13.62, 2.5, H, 8.6, 10.8);
    k.wall('wall', 13.62, 10.8, 13.62, 14.12, H);
    k.wall('wall', -13.74, -9.62, 13.74, -9.62, H);
    k.wall('wall', -13.74, 14.12, -2.1, 14.12, H);
    k.wall('wall', 2.1, 14.12, 13.74, 14.12, H);
    k.lintel('wall', -2.1, 2.1, 3.4, H, 14.12);
    k.doorway(-2.1, 2.1, 14.0, 15.15, 'floorTerrazzo', 2.4, 3.4);
    for (const x of [-2, 2]) k.glassDoor(x, 14.86, x < 0 ? -1 : 1, 1.92, 3.3, 80, 'trimCream', 'lobbyGlass');
    k.box('red', -1.4, 1.4, 0, 0.014, 15.25, 16.6);
    for (const [xa, xb, za, zb] of [
      [-13.74, -13.5, -1.1, 1.1], [-13.74, -13.5, 8.6, 10.8],
      [13.5, 13.74, -1.1, 1.1], [13.5, 13.74, 8.6, 10.8],
    ]) k.doorway(xa, xb, za, zb, 'floorTerrazzo', 2.4, 2.5);
    // 四间教室的可交互门（默认关着，走近按 E 开关）
    k.classDoor(-13.62, -1.1, 1.1, 2.42, { id: '201', label: '201 计算机教室', zone: '丹青楼 · 201 计算机教室' });
    k.classDoor(-13.62, 8.6, 10.8, 2.42, { id: '202', label: '202 生物研讨室', zone: '丹青楼 · 202 生物研讨室' });
    k.classDoor(13.62, -1.1, 1.1, 2.42, { id: '203', label: '203 化学教室', zone: '丹青楼 · 203 化学教室' });
    k.classDoor(13.62, 8.6, 10.8, 2.42, { id: '204', label: '204 物理阶梯教室', zone: '丹青楼 · 204 物理阶梯教室' });
    // 门楣上的教室门牌（走廊侧）
    for (const [num, name, sub, side, z] of [
      ['201', '计算机教室', '程序设计 · 数据结构', 'L', 0],
      ['202', '生物研讨室', '细胞生物学 · 生态学', 'L', 9.7],
      ['203', '化学教室', '无机化学 · 化学实验', 'R', 0],
      ['204', '物理阶梯教室', '大学物理 · 力学演示', 'R', 9.7],
    ]) {
      const xb0 = side === 'L' ? -13.5 : 13.44, xb1 = side === 'L' ? -13.44 : 13.5;
      k.box('woodDark', xb0, xb1, 2.76, 3.2, z - 0.78, z + 0.78);
      k.panel(T.plate([`${num} · ${name}`, sub], { W: 900, H: 280 }), 1.36, 0.4,
        side === 'L' ? -13.42 : 13.42, 2.98, z, side === 'L' ? Math.PI / 2 : -Math.PI / 2, { rough: 0.6 });
    }

    // 门厅主墙、电子屏、上下楼导视
    k.box('woodDark', -4.6, 4.6, 1.5, 4.3, -9.5, -9.4);
    k.box('brass', -4.6, 4.6, 4.3, 4.36, -9.49, -9.38);
    k.sign({ text: '丹青楼', sub: 'DANQING BUILDING · 二层 · 把国土绘成丹青', width: 1200, height: 380, color: '#f0d9a6', subColor: '#e0cfa8', font: `700 190px ${CN_SERIF}`, subFont: `600 46px ${CN_SANS}`, letterSpacing: 22, subGap: 10 }, 6.2, 1.96, 0, 2.85, -9.36);
    k.box('black', 13.36, 13.5, 1.25, 3.35, 3.2, 7.8);
    k.panel(T.screen, 3.3, 1.86, 13.34, 2.3, 5.5, -Math.PI / 2, { basic: true });
    k.box('woodDark', 12.95, 13.5, 0, 0.68, 3.5, 7.5);
    k.box('woodLight', 12.9, 13.5, 0.68, 0.72, 3.45, 7.55);
    k.block(12.88, 13.5, 3.45, 7.55, 0.1);
    k.box('woodDark', -13.5, -13.44, 1.05, 2.75, 7.3, 10.2);
    k.panel(T.board('楼层导览', [
      ['一层', '大厅 · 校史展 · 教务窗口'], ['二层', '你在这里：门厅 · 201–204 教室'],
      ['三–五层', '多媒体教室 · 阶梯教室'], ['六–八层', '专业教室 · 实验室'], ['九–十层', '教师办公室 · 研讨室'],
    ], { sub: 'DANQING BUILDING · 10 FLOORS', foot: '第二教学楼 · 丹青楼' }), 2.4, 1.5, -13.42, 1.9, 8.75, Math.PI / 2, { rough: 0.75 });
    k.box('woodDark', -13.5, -13.44, 1.15, 3.45, 2.4, 4.0);
    k.panel(T.poster('把国土绘成丹青', '第二教学楼 · 丹青楼', ['#以山河为卷，以青春作笔', '丹青楼共十层，是东林的核心教学楼：阶梯教室、多媒体录播教室、沉浸式智慧教室都在这里。', '每层走廊尽头都有开水间与自习角——没课的空教室，随时可以进去自习。'], { band: '#27483d' }), 1.5, 2.18, -13.42, 2.3, 3.2, Math.PI / 2, { rough: 0.8 });
    // 门厅服务设施：开水机、自动售货机、失物招领柜、导视立牌
    k.box('metal', 11.0, 12.1, 0, 1.3, -8.9, -8.2); k.box('white', 11.1, 12.0, 1.3, 1.34, -8.92, -8.18);
    k.box('emitCool', 11.3, 11.8, 0.82, 1.18, -8.19, -8.17);
    k.block(10.95, 12.15, -8.95, -8.15, 0.08);
    k.box('fabricRed', 10.9, 12.2, 1.34, 1.9, -9.3, -8.8);
    k.box('white', 10.96, 12.14, 1.92, 1.95, -9.28, -8.82);
    for (const lx of [-9, -7.4, -5.8]) {
      k.box('metal', lx, lx + 1.35, 0, 1.85, 13.1, 13.75);
      for (const yy of [0.55, 1.1, 1.65]) k.box('woodMid', lx + 0.08, lx + 1.27, yy, yy + 0.06, 13.76, 13.79);
    }
    k.block(-9.1, -4.6, 13.05, 13.85, 0.07);
    plaque(k, 8.4, 11.8, Math.PI, ['二层导览', '201–204 教室', '楼梯 · 开水间 →']);
    bench(k, 12.4, 10.6, 2.6, -Math.PI / 2);
    bench(k, -12.4, 11.9, 2.6, Math.PI / 2);
    plant(k, -4.6, 12.6, 1.1); plant(k, 4.6, 12.6, 1.1);
    plant(k, -11.6, -8.2, 1.05); plant(k, 11.6, -8.2, 1.05);

    // ================= 201 智慧教室（西侧） =================
    shell(-37.0, -13.74, -9.5, 6.5, HC);
    k.wall('wall', -37.12, -9.62, -37.12, 14.12, HC);
    k.wall('wall', -37.24, -9.62, -13.5, -9.62, HC);
    k.wall('wall', -37.24, 6.62, -13.5, 6.62, HC);
    k.box('woodDark', -37.0, -36.93, 0.78, 2.86, -4.5, 1.3);
    k.panel(T.blackboards.cs, 5.6, 1.97, -36.92, 1.82, -1.6, Math.PI / 2, { rough: 0.9 });
    k.box('woodDark', -36.98, -36.78, 0.7, 0.78, -4.5, 1.3);
    k.box('white', -36.95, -36.87, 0.78, 0.82, -2.6, -2.5); k.box('red', -36.95, -36.87, 0.78, 0.82, -1.9, -1.8);
    k.sign({ text: '把国土绘成丹青', width: 1100, height: 190, color: '#7a3b2a', font: `700 118px ${CN_KAI}`, letterSpacing: 10 }, 4.6, 0.8, -36.96, 3.12, -1.6, Math.PI / 2);
    k.box('woodMid', -35.6, -34.3, 0, 0.98, -2.4, -0.8);
    k.box('woodLight', -35.7, -34.2, 0.98, 1.04, -2.5, -0.7);
    computer(k, -34.72, -1.6, Math.PI / 2, 1.04);
    k.panel(T.plate(['201 · 计算机教室', '程序设计 · 数据结构与算法'], { W: 900, H: 300 }), 1.2, 0.4, -34.29, 0.55, -1.6, Math.PI / 2, { rough: 0.6 });
    k.block(-35.72, -34.18, -2.52, -0.68, 0.1);
    chair(k, -34.0, -1.6, -Math.PI / 2, 'woodMid', 'metal');
    // 学生机位：5 列 × 4 排，每张桌上配显示器与键盘
    for (const dx of [-31.2, -27.9, -24.6, -21.3, -18.0]) for (const dz of [-6.2, -2.7, 0.9, 4.3]) {
      studentDesk(k, dx, dz, Math.PI / 2, 2);
      computer(k, dx + 0.12, dz, Math.PI / 2);
    }
    for (const wx of [-33.2, -29.6, -26.0, -22.4, -18.8]) windowPane(k, wx, 2.05, 6.46, 2.3, 1.65, Math.PI);
    k.panel(T.board('上机与答疑', [
      ['程序设计上机', '周二 19:00 · 201'], ['算法竞赛训练', '周四 19:00 · 204'], ['课程答疑', '周五 16:00 · 201'], ['在线题库', '校园网 · 程序设计'],
    ], { sub: 'PROGRAMMING LAB', foot: '丹青楼 · 201 计算机教室' }), 2.4, 1.5, -27.5, 2.15, -9.36, 0, { rough: 0.75 });
    k.panel(T.poster('程序设计', '计算机科学与技术 · 第一门课', ['#从一行代码开始', '把问题拆成步骤，再用 Python 讲给计算机听：循环、函数、列表、字典——每一章都对应一次上机实验。', '写不出来的时候，先把最小的例子跑通。'], { band: '#27483d' }), 1.2, 1.74, -22.4, 2.05, -9.36, 0, { rough: 0.8 });
    plant(k, -36.2, 5.7, 0.95);

    // ================= 202 生物研讨室（西侧北间） =================
    shell(-37.0, -13.74, 6.6, 14.0, HC);
    k.wall('wall', -37.24, 14.12, -13.5, 14.12, HC);
    k.panel(T.plate(['202 · 生物研讨室', '细胞生物学 · 生态学 · 小组讨论'], { W: 900, H: 280 }), 1.6, 0.5, -19.5, 1.9, 14.02, Math.PI, { rough: 0.6 });
    k.box('woodDark', -36.98, -36.88, 0.95, 2.5, 8.4, 12.6);
    k.panel(T.blackboards.bio, 3.4, 1.3, -36.86, 1.75, 10.5, Math.PI / 2, { rough: 0.9 });
    for (const cx of [-31.5, -25.5, -19.5]) {
      k.box('deskTop', cx - 2.2, cx + 2.2, 0.73, 0.78, 9.5, 11.0);
      for (const sx of [-1, 1]) k.box('metal', cx + sx * 2.0 - 0.05, cx + sx * 2.0 + 0.05, 0, 0.73, 9.6, 10.9);
      for (const sx of [-1.3, 0, 1.3]) { chair(k, cx + sx, 8.7, 0, 'woodMid', 'metal'); chair(k, cx + sx, 11.8, Math.PI, 'woodMid', 'metal'); }
      k.block(cx - 2.3, cx + 2.3, 9.4, 11.1, 0.08);
      // 每张桌上放两台显微镜 + 培养皿与标本盘
      microscope(k, cx - 1.45, 10.28, 0.35);
      microscope(k, cx + 1.35, 10.22, -0.3);
      k.cyl('glassBottle', cx - 0.2, 10.3, 0.78, 0.81, 0.09, 0.09, 12);
      k.cyl('liquidGreen', cx - 0.2, 10.3, 0.785, 0.8, 0.075, 0.075, 12);
      k.box('woodMid', cx + 0.35, cx + 1.0, 0.78, 0.81, 9.62, 9.95);
      k.box('paper', cx + 0.42, cx + 0.93, 0.81, 0.825, 9.68, 9.89);
      k.sph('leaf2', cx + 0.67, 0.85, 9.79, 0.09, 1.3, 0.35, 1.0, 8);
    }
    // 标本柜（北墙）：玻璃罐里的植物与昆虫标本
    k.box('woodMid', -35.2, -28.2, 0, 1.95, 13.3, 13.9);
    k.box('woodLight', -35.3, -28.1, 1.95, 2.02, 13.25, 13.95);
    for (const yy of [0.62, 1.18]) k.box('woodDark', -35.1, -28.3, yy, yy + 0.05, 13.92, 13.96);
    const jarCols = ['liquidGreen', 'liquidAmber', 'liquidBlue', 'liquidPink'];
    for (let i = 0; i < 7; i++) {
      const jx = -34.6 + i * 0.9;
      for (const yy of [0.67, 1.23]) {
        k.cyl('glassBottle', jx, 13.6, yy, yy + 0.34, 0.1, 0.1, 10);
        k.cyl(jarCols[(i + (yy > 1 ? 1 : 0)) % 4], jx, 13.6, yy + 0.01, yy + 0.2, 0.08, 0.08, 10);
        k.cyl('black', jx, 13.6, yy + 0.34, yy + 0.38, 0.09, 0.09, 10);
      }
    }
    k.block(-35.3, -28.1, 13.2, 13.98, 0.08);
    k.panel(T.poster('生物多样性', '生命科学 · 观察与记录', ['#从一片叶子开始', '校园里的每一棵树、每一只鸟，都是活的教材。带上放大镜和记录本，去知园走一圈，你会发现一个比课本更丰富的世界。'], { band: '#27483d' }), 1.1, 1.6, -16.6, 2.0, 14.02, Math.PI, { rough: 0.8 });
    for (const wx of [-33.5, -27.5, -21.5]) windowPane(k, wx, 2.1, 6.46, 2.2, 1.6, Math.PI);
    plant(k, -16.2, 12.9, 0.9);

    // ================= 203 化学教室（东侧南间，黑板在东墙） =================
    shell(13.74, 37.0, -9.5, 6.5, HC);
    k.wall('wall', 37.12, -9.62, 37.12, 14.12, HC);
    k.wall('wall', 13.5, -9.62, 37.24, -9.62, HC);
    k.wall('wall', 13.5, 6.62, 37.24, 6.62, HC);
    k.box('woodDark', 36.93, 37.0, 0.78, 2.86, -4.6, 1.4);
    k.panel(T.blackboards.chem, 5.4, 1.9, 36.91, 1.82, -1.6, -Math.PI / 2, { rough: 0.9 });
    // 元素周期表（东墙北段）
    k.box('woodDark', 36.92, 36.98, 1.12, 2.98, 3.4, 6.2);
    k.panel(T.periodicTable, 2.66, 1.66, 36.9, 2.05, 4.8, -Math.PI / 2, { rough: 0.8 });
    // 讲台 / 演示台
    k.box('woodMid', 33.8, 35.4, 0, 0.98, -2.5, -0.7);
    k.box('woodLight', 33.7, 35.5, 0.98, 1.04, -2.6, -0.6);
    k.panel(T.plate(['203 · 化学教室', '无机化学 · 化学平衡 · 滴定实验'], { W: 900, H: 300 }), 1.3, 0.4, 34.4, 0.55, -1.6, -Math.PI / 2, { rough: 0.6 });
    k.block(33.7, 35.5, -2.6, -0.6, 0.1);
    // 演示台上的玻璃仪器：烧杯、锥形瓶、试剂瓶、试管架
    beaker(k, 34.02, -2.16, 0.075, 0.22, 'liquidBlue', 1.04);
    beaker(k, 34.0, -1.62, 0.06, 0.17, 'liquidPink', 1.04);
    flask(k, 34.28, -2.28, 'liquidGreen', 1.04);
    reagentBottle(k, 34.7, -2.2, 'liquidAmber', 1.04);
    reagentBottle(k, 34.94, -2.02, 'liquidBlue', 1.04);
    testTubes(k, 34.75, -1.25, Math.PI / 2);
    // 学生实验桌：成排课桌 + 试管架与烧杯
    for (const dx of [18.5, 22, 25.5, 29, 32.5]) for (const dz of [-6.2, -2.7, 0.9, 4.3]) {
      studentDesk(k, dx, dz, -Math.PI / 2, 2);
      if (dz === -6.2 || dz === 4.3) {
        testTubes(k, dx, dz + 0.42, 0);
        beaker(k, dx, dz - 0.4, 0.05, 0.15, dz === -6.2 ? 'liquidBlue' : 'liquidGreen');
      }
    }
    // 试剂柜（北墙）：成排试剂瓶与洗瓶
    k.box('woodMid', 25.2, 31.4, 0, 1.9, -9.1, -8.5);
    k.box('woodLight', 25.1, 31.5, 1.9, 1.96, -9.15, -8.45);
    for (const yy of [0.62, 1.18]) k.box('woodDark', 25.3, 31.3, yy, yy + 0.05, -8.52, -8.48);
    const bottleCols = ['liquidBlue', 'liquidGreen', 'liquidAmber', 'liquidPink'];
    for (let i = 0; i < 6; i++) {
      const bx = 25.8 + i * 0.95;
      reagentBottle(k, bx, -8.8, bottleCols[i % 4], 0.67);
      reagentBottle(k, bx + 0.35, -8.8, bottleCols[(i + 2) % 4], 1.23);
    }
    k.block(25.1, 31.5, -9.15, -8.45, 0.08);
    for (const wx of [18, 22.5, 27, 31.5]) windowPane(k, wx, 2.05, 6.46, 2.2, 1.6, Math.PI);
    k.panel(T.poster('化学实验安全守则', '丹青楼 · 203 化学教室', ['#安全第一，规范操作', '1. 进入实验室必须穿实验服，戴护目镜；', '2. 闻气体用扇闻法，严禁直接对鼻；', '3. 加热试管时管口不对人；', '4. 废液倒入指定回收桶，不得倒入水槽。'], { band: '#7a3b2a' }), 1.3, 1.9, 20, 2.05, -9.36, 0, { rough: 0.8 });
    plant(k, 35.8, 5.6, 0.9);

    // ================= 204 阶梯教室（东侧北间） =================
    shell(13.74, 37.0, 6.6, 14.0, HC);
    k.wall('wall', 13.5, 14.12, 37.24, 14.12, HC);
    for (let tier = 0; tier < 3; tier++) {
      const x = 20 + tier * 4.6;
      k.box('floorWood', x, x + 4.4, 7.2, 13.5, tier * 0.2, tier * 0.2 + 0.16);
      for (const dz of [8.2, 10.2, 12.2]) {
        k.box('deskTop', x + 0.2, x + 3.6, tier * 0.2 + 0.74, tier * 0.2 + 0.78, dz - 0.4, dz + 0.4);
        k.box('metal', x + 0.4, x + 0.5, tier * 0.2, tier * 0.2 + 0.74, dz - 0.3, dz + 0.3);
        k.box('metal', x + 3.3, x + 3.4, tier * 0.2, tier * 0.2 + 0.74, dz - 0.3, dz + 0.3);
      }
    }
    k.box('black', 36.93, 37.0, 1.3, 3.1, 8.4, 12.6);
    k.panel(T.slidePhysics, 3.6, 1.8, 36.91, 2.2, 10.5, -Math.PI / 2, { basic: true });
    // 演示区（东侧前排）：斜面小车 + 滑轮 + 砝码
    physicsDemo(k, 35.35, 12.35, 0);
    k.block(34.5, 36.15, 11.9, 12.8, 0.08);
    k.panel(T.poster('大学物理', '力学 · 电磁学 · 光学', ['#从牛顿到爱因斯坦', '物理课不只是在纸上推公式。斜面小车、单摆、透镜成像——每个结论都要先在实验室里亲眼看见。'], { band: '#27483d' }), 1.2, 1.7, 29.8, 2.05, 14.02, Math.PI, { rough: 0.8 });
    for (const wx of [19, 24, 29, 34]) windowPane(k, wx, 2.1, 6.46, 2.2, 1.6, Math.PI);
    k.panel(T.plate(['204 · 物理阶梯教室', '大学物理 · 可容纳 120 人'], { W: 900, H: 280 }), 1.6, 0.5, 18.5, 2.2, 14.02, Math.PI, { rough: 0.6 });

    // ================= 西侧楼梯间（隔窗可见，井口封栏） =================
    shell(-52.0, -37.1, -9.5, 6.5, HC, false);
    k.wall('wall', -52.12, -9.62, -52.12, 6.62, HC);
    k.wall('wall', -52.24, -9.62, -37.24, -9.62, HC);
    k.wall('wall', -52.24, 6.62, -37.24, 6.62, HC);
    for (let i = 0; i < 10; i++) {
      const y = -0.26 * (i + 1);
      k.box('floorStone', -49.5, -45.5, y - 0.16, y, 5.2 - i * 0.95, 6.05 - i * 0.95);
    }
    k.box('metal', -49.8, -49.65, 0, 1.1, -4.2, 6.0);
    k.box('metal', -45.4, -45.25, 0, 1.1, -4.2, 6.0);
    for (const wz of [-6.8, -3.5]) windowPane(k, -37.02, 2.1, wz, 2.0, 1.5, Math.PI / 2);
    k.panel(T.plate(['1F ↑ 2F', '楼梯间 · 严禁堆放杂物'], { W: 900, H: 260 }), 1.5, 0.43, -44.8, 2.35, -9.4, 0, { rough: 0.6 });

    // ================= 教师办公室（东侧，隔墙内） =================
    shell(37.1, 52.0, -9.5, 6.5, HC, false);
    k.wall('wall', 52.12, -9.62, 52.12, 6.62, HC);
    k.wall('wall', 37.24, -9.62, 52.24, -9.62, HC);
    k.wall('wall', 37.24, 6.62, 52.24, 6.62, HC);
    for (const ox of [40, 46]) for (const oz of [-6.5, -2.5, 1.5]) {
      k.box('deskTop', ox - 1.1, ox + 1.1, 0.73, 0.77, oz - 0.55, oz + 0.55);
      k.box('metal', ox - 1.0, ox - 0.94, 0, 0.73, oz - 0.5, oz + 0.5);
      k.box('metal', ox + 0.94, ox + 1.0, 0, 0.73, oz - 0.5, oz + 0.5);
      chair(k, ox, oz + 1.0, Math.PI, 'woodMid', 'metal');
      k.box('black', ox - 0.5, ox + 0.5, 0.77, 1.12, oz - 0.4, oz + 0.1);
    }
    bookshelf(k, 50.5, -7.5, 3.4, 2.8, -Math.PI / 2);
    bookshelf(k, 50.5, -2.5, 3.4, 2.8, -Math.PI / 2);
    plant(k, 39.0, 5.2, 1.0);
    for (const wz of [-5, 0]) windowPane(k, 52.0, 2.1, wz, 2.4, 1.7, -Math.PI / 2);

    k.light(0, 4.0, 3.9, 0xffe8c6, 30, 26);
    k.light(-25.5, -1.5, 2.9, 0xfff0d8, 24, 22);
    k.light(25.5, -1.5, 2.9, 0xfff0d8, 24, 22);
    k.light(-25.5, 10.5, 2.9, 0xfff0d8, 18, 18);
    k.light(25.5, 10.5, 2.9, 0xfff0d8, 18, 18);
  },
  ext(k) {
    // 台基与台阶两侧护栏
    k.seg(-105.9, 15.6, -15.2, 15.6, 0.14); k.seg(15.2, 15.6, 105.9, 15.6, 0.14);
    k.seg(-15.2, 15.6, -15.2, 42.5, 0.16); k.seg(15.2, 15.6, 15.2, 42.5, 0.16);
    k.seg(-105.9, -15.6, -105.9, 15.6, 0.14); k.seg(105.9, -15.6, 105.9, 15.6, 0.14); k.seg(-105.9, -15.6, 105.9, -15.6, 0.14);
    // 立面外墙
    k.seg(-104.7, 14.5, -2.1, 14.5, 0.16); k.seg(2.1, 14.5, 104.7, 14.5, 0.16);
    k.seg(-104.7, -14.5, 104.7, -14.5, 0.16);
    k.seg(-104.7, -14.5, -104.7, 14.5, 0.16); k.seg(104.7, -14.5, 104.7, 14.5, 0.16);
  },
});

/* ---------------------------------------------------------------- 锦绣楼 · 一层大厅与 101 教室 */
SPECS.push({
  id: 'jinxiu', name: '锦绣楼', zone: '锦绣楼 · 一层大厅', floorY: 1.0,
  rooms: [
    { x0: -11.5, x1: 11.5, z0: -8.5, z1: 10.5, ceil: 4.4 },
    { x0: -35.0, x1: -11.74, z0: -8.5, z1: 4.5, ceil: 3.4, zone: '锦绣楼 · 101 数学教室' },
  ],
  elev: [
    { x0: -60.845, x1: 60.845, z0: -12.1, z1: 12.1, h: 1.0 },
    { x0: -11.5, x1: 11.5, z0: 12.1, z1: 16.5, ramp: [12.1, 16.5, 1.0, 0] },
  ],
  door: { lx: 0, lz: 11.7, label: '锦绣楼大厅', sub: '直接走进去' },
  build(k) {
    const H = 4.4, HC = 3.4, T = k.T;
    // 大厅
    k.quad('floorTerrazzo', -11.5, 11.5, -8.5, 10.5, 0, 2.4, true);
    k.quad('ceil', -11.5, 11.5, -8.5, 10.5, H, 2.4, false);
    for (const z of [-3.5, 3.0, 8.0]) k.box('wall', -11.5, 11.5, H - 0.3, H, z - 0.15, z + 0.15);
    for (const [lx, lz] of [[-5.4, 1.5], [5.4, 1.5], [-5.4, 6.5], [5.4, 6.5]]) k.box('emit', lx - 1.9, lx + 1.9, H - 0.055, H - 0.02, lz - 0.18, lz + 0.18);
    // 墙体
    k.wall('wall', -11.62, -8.62, -11.62, -1.0, H);
    k.wall('wall', -11.62, 1.0, -11.62, 10.62, H);
    k.lintelZ('wall', -11.62, 2.5, H, -1.0, 1.0);
    k.wall('wall', 11.62, -8.62, 11.62, 10.62, H);
    k.wall('wall', -11.74, -8.62, 11.74, -8.62, H);
    k.wall('wall', -11.74, 10.62, -1.9, 10.62, H);
    k.wall('wall', 1.9, 10.62, 11.74, 10.62, H);
    k.lintel('wall', -1.9, 1.9, 3.2, H, 10.62);
    k.doorway(-1.9, 1.9, 10.5, 11.62, 'floorTerrazzo', 2.4, 3.2);
    k.box('red', -1.3, 1.3, 0, 0.014, 11.7, 13.1);
    k.glassDoor(-1.8, 11.36, -1, 1.72, 3.1, 80, 'trimCream', 'lobbyGlass');
    k.glassDoor(1.8, 11.36, 1, 1.72, 3.1, 80, 'trimCream', 'lobbyGlass');
    k.doorway(-11.74, -11.5, -1.0, 1.0, 'floorTerrazzo', 2.4, 2.5);
    // 101 教室的可交互门（大厅侧有门牌）
    k.classDoor(-11.62, -1.0, 1.0, 2.42, { id: '101', label: '101 数学教室', zone: '锦绣楼 · 101 数学教室' });
    k.box('woodDark', -11.5, -11.44, 2.76, 3.2, -0.78, 0.78);
    k.panel(T.plate(['101 · 数学教室', '高等数学 · 线性代数'], { W: 900, H: 280 }), 1.36, 0.4, -11.42, 2.98, 0, Math.PI / 2, { rough: 0.6 });

    // 后墙：锦绣楼
    k.box('woodDark', -4.4, 4.4, 1.45, 4.05, -8.5, -8.4);
    k.box('brass', -4.4, 4.4, 4.05, 4.11, -8.49, -8.38);
    k.sign({ text: '锦绣楼', sub: 'JINXIU BUILDING · 替山河妆成锦绣', width: 1200, height: 380, color: '#f0d9a6', subColor: '#e0cfa8', font: `700 190px ${CN_SERIF}`, subFont: `600 46px ${CN_SANS}`, letterSpacing: 22, subGap: 10 }, 6.0, 1.9, 0, 2.72, -8.36);

    // 右墙：楼层导览 + 海报
    k.box('woodDark', 11.44, 11.5, 1.05, 2.55, -3.9, -1.6);
    k.panel(T.board('楼层导览', [
      ['一层', '大厅 · 101 教室 · 教师休息室'], ['二层', '阶梯教室 201–208'], ['三层', '公共基础课教室'],
      ['四层', '通识选修课教室'], ['五至六层', '研讨室 · 教师办公室'],
    ], { sub: 'JINXIU BUILDING · FLOOR GUIDE', foot: '第一教学楼 · 锦绣楼' }), 2.2, 1.375, 11.42, 1.8, -2.75, -Math.PI / 2, { rough: 0.75 });
    k.box('woodDark', 11.44, 11.5, 1.15, 3.45, 2.2, 3.8);
    k.panel(T.poster('替山河妆成锦绣', '第一教学楼 · 锦绣楼', ['#公共基础课的大本营', '锦绣楼承担着大量公共基础课与通识选修课。可移动组合桌椅既支持大班授课，也方便小组研讨；楼层两端的大型阶梯教室能容纳百人规模的课程与讲座。'], { band: '#7a3b2a' }), 1.5, 2.18, 11.42, 2.3, 3.0, -Math.PI / 2, { rough: 0.8 });
    k.box('woodDark', 11.44, 11.5, 1.15, 3.45, 5.2, 6.8);
    k.panel(T.poster('通识选修课', '选你所爱 · 学你所想', ['#从森林美学到插花艺术', '每学期数十门通识选修课在这里开出：葡萄酒鉴赏、插花艺术、摄影基础……下课铃响，抱着课本的学生从门廊涌出，是这里最日常的风景。'], { band: '#27483d' }), 1.5, 2.18, 11.42, 2.3, 6.0, -Math.PI / 2, { rough: 0.8 });

    bench(k, 10.75, 8.2, 2.4, -Math.PI / 2);
    bench(k, -10.75, 4.0, 2.4, Math.PI / 2);
    plant(k, -4.4, 9.7, 1.05); plant(k, 4.4, 9.7, 1.05);
    plant(k, -10.2, -7.4, 0.95); plant(k, 10.2, -7.4, 0.95);

    // ================= 101 教室（西侧） =================
    k.quad('floorWood', -35.0, -11.74, -8.5, 4.5, 0, 2.4, true);
    k.quad('ceil', -35.0, -11.74, -8.5, 4.5, HC, 2.4, false);
    for (const lx of [-29.5, -24, -18.5]) for (const lz of [-4.5, 1.5]) k.box('emit', lx - 1.8, lx + 1.8, HC - 0.055, HC - 0.02, lz - 0.16, lz + 0.16);
    k.wall('wall', -35.12, -8.62, -35.12, 4.62, HC);
    k.wall('wall', -35.24, -8.62, -11.5, -8.62, HC);
    k.wall('wall', -35.24, 4.62, -11.5, 4.62, HC);
    k.box('woodDark', -11.75, -11.49, 2.5, HC, -1.06, -1.0);
    k.box('woodDark', -11.75, -11.49, 2.5, HC, 1.0, 1.06);

    // 黑板（西墙）
    k.box('woodDark', -35.0, -34.93, 0.78, 2.72, -4.7, 0.7);
    k.panel(T.blackboards.math, 5.2, 1.83, -34.92, 1.76, -2.0, Math.PI / 2, { rough: 0.9 });
    k.box('woodDark', -34.98, -34.78, 0.7, 0.78, -4.7, 0.7);
    k.sign({ text: '替山河妆成锦绣', width: 1100, height: 190, color: '#7a3b2a', font: `700 118px ${CN_KAI}`, letterSpacing: 10 }, 4.4, 0.76, -34.96, 3.0, -2.0, Math.PI / 2);
    k.panel(T.poster('数学之美', '高等数学 · 线性代数', ['#公式背后是秩序', '从函数与极限到矩阵与特征值，数学教给我们的不只是计算，更是一种把复杂问题说清楚的方式。'], { band: '#27483d' }), 1.15, 1.62, -34.96, 2.0, 2.7, Math.PI / 2, { rough: 0.8 });

    // 讲台
    k.box('woodMid', -33.7, -32.5, 0, 0.98, -2.8, -1.2);
    k.box('woodLight', -33.8, -32.4, 0.98, 1.04, -2.9, -1.1);
    k.box('white', -33.3, -32.8, 1.04, 1.1, -2.3, -1.7);
    k.block(-33.82, -32.38, -2.92, -1.08, 0.1);
    chair(k, -32.2, -2.0, -Math.PI / 2, 'woodMid', 'metal');

    // 可移动组合课桌：4 列 × 3 排（每处两张双人桌并排 = 4 人一组）
    for (const dx of [-30.8, -27.0, -23.2, -19.4]) for (const dz of [-6.2, -2.2, 1.8]) {
      studentDesk(k, dx, dz - 0.8, Math.PI / 2, 2);
      studentDesk(k, dx, dz + 0.8, Math.PI / 2, 2);
    }
    // 北墙高窗 + 南墙高窗
    for (const wx of [-32.4, -28.6, -24.8, -21.0, -17.2]) windowPane(k, wx, 2.05, -8.46, 2.2, 1.5, 0);
    for (const wx of [-31.0, -26.5, -22.0, -17.5]) windowPane(k, wx, 2.05, 4.46, 2.4, 1.5, Math.PI);
    plant(k, -34.3, 3.8, 0.9);

    k.light(0, 3.0, 3.6, 0xffe8c6, 24, 20);
    k.light(-24.0, -1.5, 2.8, 0xfff0d8, 22, 20);
  },
  ext(k) {
    k.seg(-60.845, 12.1, -11.5, 12.1, 0.14); k.seg(11.5, 12.1, 60.845, 12.1, 0.14);
    k.seg(-60.845, -12.1, -60.845, 12.1, 0.14); k.seg(60.845, -12.1, 60.845, 12.1, 0.14); k.seg(-60.845, -12.1, 60.845, -12.1, 0.14);
    k.circ(-9.2, 15.9, 0.72); k.circ(9.2, 15.9, 0.72);
    k.seg(-59.645, 11, -1.9, 11, 0.16); k.seg(1.9, 11, 59.645, 11, 0.16);
    k.seg(-59.645, -11, 59.645, -11, 0.16);
    k.seg(-59.645, -11, -59.645, 11, 0.16); k.seg(59.645, -11, 59.645, 11, 0.16);
  },
});

/* ---------------------------------------------------------------- 俭德园 · 一楼餐厅 */
SPECS.push({
  id: 'canteen', name: '俭德园', zone: '俭德园 · 一楼餐厅', floorY: 1.0,
  rooms: [{ x0: -40, x1: 40, z0: -18, z1: 22.0, ceil: 4.6 }],
  elev: [
    { x0: -54.9, x1: 54.9, z0: -24, z1: 24, h: 1.0 },
    { x0: -26.5, x1: 26.5, z0: 24, z1: 28.4, ramp: [24, 28.4, 1.0, 0] },
  ],
  door: { lx: 0, lz: 23.3, label: '俭德园餐厅', sub: '直接走进去' },
  build(k) {
    const H = 4.6, X = 40, Z0 = -18, Z1 = 22.0, T = k.T;
    k.quad('floorStone', -X, X, Z0, Z1, 0, 2.4, true);
    k.quad('floorTerrazzo', -6.5, 6.5, Z0, Z1, 0.004, 2.4, true);
    k.quad('ceil', -X, X, Z0, Z1, H, 2.4, false);
    for (const z of [-14, -8, -2, 4, 10, 16]) k.box('wall', -X, X, H - 0.34, H, z - 0.17, z + 0.17);
    // 墙体
    k.wall('wall', -40.12, -18.12, -40.12, 22.12, H);
    k.wall('wall', 40.12, -18.12, 40.12, 22.12, H);
    k.wall('wall', -40.24, -18.12, 40.24, -18.12, H);
    k.wall('wall', -40.24, 22.12, -2.3, 22.12, H);
    k.wall('wall', 2.3, 22.12, 40.24, 22.12, H);
    k.lintel('wall', -2.3, 2.3, 3.3, H, 22.12);
    k.doorway(-2.3, 2.3, 22.0, 23.6, 'floorStone', 2.4, 3.3);
    k.box('red', -1.6, 1.6, 0, 0.014, 23.7, 25.4);
    k.glassDoor(-2.2, 23.35, -1, 2.1, 3.22, 80, 'trimCream', 'lobbyGlass');
    k.glassDoor(2.2, 23.35, 1, 2.1, 3.22, 80, 'trimCream', 'lobbyGlass');

    // 门内上方店招
    k.sign({ text: '俭德园', sub: '学生餐厅 · 一楼', width: 1200, height: 320, bg: '#7a2f22', color: '#ffe6a8', subColor: '#f0d0a0', font: `700 170px ${CN_KAI}`, subFont: `600 46px ${CN_SANS}`, letterSpacing: 20, subGap: 8 }, 5.4, 1.44, 0, 3.72, 21.98, Math.PI);

    // 前墙内侧假窗
    for (const wx of [-14, 14, -26, 26]) windowPane(k, wx, 2.45, 21.96, 4.4, 2.1, Math.PI);

    // ================= 售饭窗口（后墙） =================
    // 厨房瓷砖墙
    k.vquadX('tileWhite', -39.8, 39.8, 0, 2.55, -17.97, 1.2, true);
    k.box('wall', -40, 40, 2.55, 2.62, -18.0, -17.94);
    // 后厨门洞（装饰）
    for (const dx of [-36.0, 36.0]) { k.box('steel', dx - 0.65, dx + 0.65, 0, 2.2, -17.99, -17.95); k.box('black', dx - 0.55, dx - 0.02, 0.05, 2.15, -17.94, -17.9); k.box('black', dx + 0.02, dx + 0.55, 0.05, 2.15, -17.94, -17.9); }
    // 台面
    k.box('steel', -36, 36, 0, 0.95, -17.7, -15.8);
    k.box('steel', -36.1, 36.1, 0.95, 1.01, -17.76, -15.62);
    k.box('woodMid', -36, 36, 0.72, 0.95, -15.8, -15.74);
    k.box('metal', -36, 36, 0, 0.1, -15.8, -15.72);
    // 防飞沫玻璃
    k.box('glassPanel', -36, 36, 1.01, 1.02, -16.0, -15.86);
    k.box('glassPanel', -36, 36, 1.02, 1.78, -15.88, -15.9);
    k.box('steel', -36, 36, 1.78, 1.84, -15.94, -15.84);
    // 保温灯
    for (let b = 0; b < 6; b++) {
      const bx = -30 + b * 12;
      for (const dx of [-2.2, 2.2]) k.box('emitWarm', bx + dx - 0.7, bx + dx + 0.7, 2.02, 2.07, -16.6, -16.25);
      // 不锈钢托盘
      for (let t = 0; t < 5; t++) k.box('steel', bx - 4.4 + t * 1.8, bx - 3.2 + t * 1.8, 1.01, 1.07, -16.9, -16.2);
    }
    k.block(-36.1, 36.1, -18.0, -15.6, 0.12);

    const menus = [
      ['一楼 · 大众快餐', '#a8332a', [['红烧肉', '¥12'], ['宫保鸡丁', '¥10'], ['西红柿炒蛋', '¥7'], ['麻婆豆腐', '¥6'], ['时令青菜', '¥4'], ['米饭', '¥1']]],
      ['面食档', '#8a4a1e', [['牛肉拉面', '¥12'], ['刀削面', '¥10'], ['炸酱面', '¥9'], ['馄饨', '¥8'], ['水饺（12只）', '¥10'], ['葱油饼', '¥4']]],
      ['麻辣香锅', '#a8332a', [['自选香锅', '¥16起'], ['麻辣拌', '¥12'], ['干锅千叶豆腐', '¥14'], ['酸菜鱼', '¥18'], ['冒菜', '¥12'], ['加米饭', '¥1']]],
      ['铁板 · 盖饭', '#8a4a1e', [['铁板牛肉饭', '¥15'], ['黑椒鸡排饭', '¥13'], ['咖喱饭', '¥12'], ['鱼香肉丝盖饭', '¥11'], ['蛋炒饭', '¥8'], ['例汤', '免费']]],
      ['粥 · 饼 · 早餐', '#a8332a', [['皮蛋瘦肉粥', '¥5'], ['小米粥', '¥2'], ['豆浆', '¥2'], ['鸡蛋灌饼', '¥6'], ['手抓饼', '¥5'], ['包子（2个）', '¥3']]],
      ['饮品 · 水果', '#8a4a1e', [['鲜榨橙汁', '¥8'], ['珍珠奶茶', '¥9'], ['水果捞', '¥12'], ['酸奶', '¥5'], ['果切拼盘', '¥10'], ['冰镇酸梅汤', '¥4']]],
    ];
    menus.forEach(([title, accent, items], i) => {
      const bx = -30 + i * 12;
      k.box('black', bx - 3.3, bx + 3.3, 2.16, 4.08, -17.99, -17.93);
      k.panel(T.menu(title, items, accent), 6.4, 1.8, bx, 3.12, -17.92, 0, { basic: true });
      // 窗口号牌
      k.box('brass', bx - 0.45, bx + 0.45, 1.86, 2.12, -15.95, -15.9);
      k.panel(T.plate([`窗口 ${i + 1}`, title], { W: 640, H: 220, bg: '#3a1a14', accent: '#e9c67e' }), 0.86, 0.24, bx, 1.99, -15.89, 0, { rough: 0.5 });
    });

    // ================= 餐桌（6 列 × 3 排，中间留出主通道） =================
    for (const tx of [-31, -22, -13, 13, 22, 31]) for (const tz of [-9.5, -1.5, 6.5]) {
      k.box('deskTop', tx - 1.3, tx + 1.3, 0.72, 0.77, tz - 0.48, tz + 0.48);
      k.box('metal', tx - 1.2, tx + 1.2, 0.69, 0.72, tz - 0.4, tz + 0.4);
      for (const sx of [-0.7, 0.7]) k.box('steel', tx + sx - 0.04, tx + sx + 0.04, 0, 0.72, tz - 0.06, tz + 0.06);
      k.box('steel', tx - 0.7, tx + 0.7, 0.12, 0.17, tz - 0.04, tz + 0.04);
      for (const sx of [-0.86, 0.86]) for (const sz of [-0.62, 0.62]) {
        k.cyl('steel', tx + sx, tz + sz, 0, 0.42, 0.04, 0.05, 8);
        k.cyl('red', tx + sx, tz + sz, 0.42, 0.47, 0.17, 0.17, 14);
      }
      k.block(tx - 1.38, tx + 1.38, tz - 0.86, tz + 0.86, 0.08);
    }
    // 吊灯
    for (const tz of [-9.5, -1.5, 6.5]) for (const px of [-22, 22]) {
      k.box('emitWarm', px - 4.2, px + 4.2, 3.2, 3.32, tz - 0.17, tz + 0.17);
      k.box('metal', px - 4.3, px + 4.3, 3.32, 3.37, tz - 0.2, tz + 0.2);
      for (const sx of [-3.4, 3.4]) k.cyl('metal', px + sx, tz, 3.37, H, 0.016, 0.016, 6);
    }
    // 售饭区上方灯带
    for (const px of [-24, 0, 24]) k.box('emit', px - 4.5, px + 4.5, H - 0.06, H - 0.02, -12.6, -12.25);

    // 餐盘回收处（门内右侧）
    k.box('steel', 10.5, 16.5, 0, 0.9, 17.4, 19.6);
    k.box('steel', 10.4, 16.6, 0.9, 0.96, 17.3, 19.7);
    k.box('black', 11.2, 15.8, 0.96, 1.02, 17.7, 19.3);
    for (let i = 0; i < 6; i++) k.box(i % 2 ? 'red' : 'woodMid', 11.4, 12.6, 1.02 + i * 0.03, 1.05 + i * 0.03, 17.9, 19.1);
    k.box('steel', 13.4, 13.46, 0.96, 1.4, 17.42, 17.48); k.box('steel', 15.4, 15.46, 0.96, 1.4, 17.42, 17.48);
    k.sign({ text: '餐盘回收处', sub: '请将餐盘与餐具分类放置', width: 1000, height: 320, bg: '#27483d', color: '#f0d9a6', subColor: '#d8c9a6', font: `700 116px ${CN_SERIF}`, subFont: `600 36px ${CN_SANS}`, letterSpacing: 8, subGap: 8 }, 3.4, 1.09, 13.5, 1.98, 17.42, Math.PI);
    k.block(10.4, 16.6, 17.3, 19.7, 0.1);

    // 墙面海报
    k.box('woodDark', -40.0, -39.94, 1.2, 3.5, -6.8, -5.2);
    k.panel(T.poster('俭以养德', '俭德园 · 一粥一饭', ['#一粥一饭，当思来处不易', '俭德园是东林人的“老食堂”。一楼窗口最多、口味最全，下课高峰时排起的长队，也是校园里最热闹的风景。'], { band: '#7a3b2a' }), 1.5, 2.18, -39.92, 2.35, -6.0, Math.PI / 2, { rough: 0.8 });
    k.box('woodDark', -40.0, -39.94, 1.2, 3.5, 0.2, 1.8);
    k.panel(T.poster('光盘行动', '拒绝浪费 · 从我做起', ['#按需取餐，少量多次', '米饭可以免费加，但请不要剩下。每一粒粮食，都值得被认真对待。'], { band: '#27483d' }), 1.5, 2.18, -39.92, 2.35, 1.0, Math.PI / 2, { rough: 0.8 });
    k.box('woodDark', 39.94, 40.0, 1.2, 3.5, -1.8, -0.2);
    k.panel(T.poster('东林味道', '舌尖上的俭德园', ['#从早餐到夜宵', '清晨的豆浆油条、中午的大众快餐、傍晚的铁板饭——总有一个窗口，能接住你一天的疲惫。'], { band: '#7a3b2a' }), 1.5, 2.18, 39.92, 2.35, -1.0, -Math.PI / 2, { rough: 0.8 });

    plant(k, -5.6, 20.6, 1.15); plant(k, 5.6, 20.6, 1.15);
    plant(k, -37.8, -15.6, 1.0); plant(k, 37.8, -15.6, 1.0);

    k.light(-18, -2, 3.5, 0xffe8c4, 30, 30);
    k.light(18, -2, 3.5, 0xffe8c4, 30, 30);
  },
  ext(k) {
    k.seg(-54.9, 24, -26.5, 24, 0.14); k.seg(26.5, 24, 54.9, 24, 0.14);
    k.seg(-54.9, -24, -54.9, 24, 0.14); k.seg(54.9, -24, 54.9, 24, 0.14); k.seg(-54.9, -24, 54.9, -24, 0.14);
    k.circ(-20, 26.7, 0.72); k.circ(20, 26.7, 0.72);
    k.seg(-53.5, 22.5, -2.3, 22.5, 0.16); k.seg(2.3, 22.5, 53.5, 22.5, 0.16);
    k.seg(-53.5, -22.5, 53.5, -22.5, 0.16);
    k.seg(-53.5, -22.5, -53.5, 22.5, 0.16); k.seg(53.5, -22.5, 53.5, 22.5, 0.16);
  },
});

/* ---------------------------------------------------------------- 森林博物馆 · 序厅与主展厅 */
SPECS.push({
  id: 'museum', name: '森林博物馆', zone: '森林博物馆 · 主展厅', floorY: 1.2,
  rooms: [{ x0: -52, x1: 52, z0: -19.6, z1: 20.2, ceil: 6.2 }],
  elev: [
    { x0: -56.6, x1: 56.6, z0: -22.7, z1: 22.7, h: 1.2 },
    { x0: -17, x1: 17, z0: 22.7, z1: 29.5, h: 1.0 },
    { x0: -17.5, x1: 17.5, z0: 29.5, z1: 35.4, ramp: [29.5, 35.4, 1.0, 0] },
  ],
  door: { lx: 0, lz: 23.2, label: '森林博物馆序厅', sub: '直接走进去' },
  build(k) {
    const H = 6.2, X = 52, Z0 = -19.6, Z1 = 20.2, T = k.T;
    // 地面 / 天花
    k.quad('floorDark', -X, X, Z0, Z1, 0, 2.4, true);
    k.disc(T.treeRings, 0, 4.2, 0.012, 4.5, 72, { rough: 0.38, metal: 0.02 });
    k.torus('brass', 0, 0.046, 4.2, 4.66, 0.035, 64, 6, Math.PI / 2);
    k.quad('ceilDark', -X, X, Z0, Z1, H, 2.4, false);
    for (const z of [-14, -7, 0, 7, 14]) {
      k.box('wallDark', -X, X, H - 0.55, H, z - 0.18, z + 0.18);
      k.box('emitWarm', -X + 1, X - 1, H - 0.6, H - 0.575, z - 0.03, z + 0.03);
      // 轨道射灯
      for (let x = -45; x <= 45; x += 9) { k.cyl('metal', x, z + 0.28, H - 0.82, H - 0.58, 0.06, 0.075, 10); k.sph('emitWarm', x, H - 0.83, z + 0.28, 0.045, 1, 1, 1, 8); }
    }
    // 墙体
    k.wall('wallDark', -52.12, -19.72, -52.12, 20.32, H, { wainMat: 'wainsDark', wainH: 1.15 });
    k.wall('wallDark', 52.12, -19.72, 52.12, 20.32, H, { wainMat: 'wainsDark', wainH: 1.15 });
    k.wall('wallDark', -52.24, -19.72, 52.24, -19.72, H, { wainMat: 'wainsDark', wainH: 1.15 });
    k.wall('wallDark', -52.24, 20.32, -2.2, 20.32, H, { wainMat: 'wainsDark', wainH: 1.15 });
    k.wall('wallDark', 2.2, 20.32, 52.24, 20.32, H, { wainMat: 'wainsDark', wainH: 1.15 });
    k.lintel('wallDark', -2.2, 2.2, 3.5, H, 20.32);
    k.doorway(-2.2, 2.2, 20.2, 21.95, 'floorDark', 2.4, 3.5, 'bronze');
    k.glassDoor(-2.1, 21.62, -1, 2.0, 3.42, 78, 'bronze', 'lobbyGlass');
    k.glassDoor(2.1, 21.62, 1, 2.0, 3.42, 78, 'bronze', 'lobbyGlass');

    // 门内：馆名 + 序厅主题墙 + 导览
    k.sign({ text: '中国（哈尔滨）森林博物馆', sub: 'CHINA (HARBIN) FOREST MUSEUM', width: 1700, height: 320, color: '#e8c37a', subColor: '#efe2c6', font: `700 126px ${CN_SERIF}`, subFont: `600 40px ${CN_SANS}`, letterSpacing: 8, subGap: 8 }, 9.6, 1.8, 0, 4.75, 20.18, Math.PI);
    k.box('bronze', -21.2, -12.8, 0.7, 5.5, 20.18, 20.24);
    k.panel(T.introWall, 8.2, 4.1, -17, 3.1, 20.16, Math.PI, { basic: true });
    k.box('bronze', 17.9, 22.5, 1.2, 4.9, 20.18, 20.24);
    k.panel(T.board('参观导览', [
      ['序厅', '走进森林'], ['第一单元', '森林的起源 · 硅化木与古鱼化石'], ['第二单元', '森林的演替 · 红松与巨龙竹'], ['第三单元', '森林与人类 · 华南虎与大熊猫'], ['尾厅', '生态文明 · 树木树人'],
    ], { sub: 'VISITOR GUIDE', foot: '免费预约参观 · 开放安排以馆方公告为准' }), 4.4, 2.75, 20.2, 3.05, 20.16, Math.PI, { rough: 0.7 });

    // 服务台（门内左侧）
    k.box('woodDark', -19.5, -11.5, 0, 1.02, 15.0, 16.3);
    k.box('brass', -19.65, -11.35, 1.02, 1.08, 14.9, 16.4);
    k.box('woodMid', -19.35, -11.65, 0.1, 0.98, 16.3, 16.34);
    k.panel(T.plate(['服务台 · 咨询 / 讲解预约', '馆内免费参观，讲解服务请在此登记'], { W: 900, H: 300 }), 2.1, 0.7, -15.5, 0.55, 16.36, 0);
    k.box('black', -14.2, -13.5, 1.08, 1.38, 15.4, 15.9); k.box('emitCool', -14.16, -13.54, 1.11, 1.35, 15.9, 15.92);
    k.block(-19.65, -11.35, 14.9, 16.4, 0.1);
    plant(k, -5.6, 18.6, 1.2); plant(k, 5.6, 18.6, 1.2);

    // ============ 中央：硅化木 ============
    {
      const cx = 0, cz = 4.2;
      k.cyl('marbleDark', cx, cz, 0, 0.5, 2.1, 2.2, 28);
      k.cyl('marble', cx, cz, 0.5, 0.56, 2.0, 2.0, 28);
      // 树干（沿 X 轴横卧）
      k.cylL('petrifiedWood', cx, 0.56 + 0.62, cz, 0, 0, 0, 0, 0.52, 0.58, 5.4, 18, 0, Math.PI / 2 + 0.04);
      // 端面年轮
      for (const sx of [-1, 1]) {
        const g = new THREE.CircleGeometry(0.5, 28); g.rotateY(sx > 0 ? Math.PI / 2 : -Math.PI / 2); g.translate(cx + sx * 2.66, 0.56 + 0.62 + sx * 0.1, cz);
        const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: T.treeRings, roughness: 0.5 })); k.extras.push(m);
      }
      for (const sx of [-1.5, 1.5]) { k.box('metal', cx + sx - 0.12, cx + sx + 0.12, 0.56, 0.92, cz - 0.5, cz + 0.5); }
      // 围栏立柱 + 红绳
      const R = 3.2, N = 10;
      for (let i = 0; i < N; i++) {
        const a = (i / N) * Math.PI * 2;
        const px = cx + Math.cos(a) * R, pz = cz + Math.sin(a) * R;
        k.cyl('brass', px, pz, 0, 0.95, 0.035, 0.045, 8);
        k.sph('brass', px, 0.98, pz, 0.06, 1, 1, 1, 8);
      }
      for (let i = 0; i < N; i++) {
        const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2;
        const x0 = cx + Math.cos(a0) * R, z0 = cz + Math.sin(a0) * R, x1 = cx + Math.cos(a1) * R, z1 = cz + Math.sin(a1) * R;
        const len = Math.hypot(x1 - x0, z1 - z0), ry = Math.atan2(-(z1 - z0), x1 - x0);
        const g = new THREE.CylinderGeometry(0.028, 0.028, len, 6); g.rotateZ(Math.PI / 2); g.rotateY(ry); g.translate((x0 + x1) / 2, 0.82, (z0 + z1) / 2);
        k.add('fabricRed', g);
      }
      k.circ(cx, cz, R + 0.12);
      plaque(k, 2.75, 7.6, 0.42, ['硅化木', '亿年前的树木', { text: '树木被埋入地下后，木质逐渐被二氧化硅交代，仍保留着年轮与纹理。' }]);
    }

    // ============ 西墙：古鱼化石 ============
    k.box('stoneBeige', -52.0, -51.66, 1.05, 3.95, -7.5, -2.7);
    k.box('bronze', -51.7, -51.64, 0.95, 4.05, -7.62, -2.58);
    k.panel(T.fishFossil, 4.6, 2.78, -51.63, 2.5, -5.1, Math.PI / 2, { basic: true });
    for (const lz of [-6.6, -5.1, -3.6]) { k.cyl('metal', -50.6, lz, 5.55, 5.85, 0.06, 0.08, 8); k.sph('emitWarm', -50.6, 5.54, lz, 0.05, 1, 1, 1, 8); }
    plaque(k, -50.5, -2.2, Math.PI / 2 + 0.55, ['古鱼化石', '狼鳍鱼 · 中生代', { text: '狼鳍鱼是中生代淡水鱼类的代表，化石常见于我国北方侏罗纪—白垩纪地层。' }]);

    // ============ 西北：华南虎 ============
    {
      const px = -30, pz = -11.5;
      k.box('woodDark', -33.5, -26.5, 0, 0.34, -13.7, -9.3);
      k.box('brass', -33.5, -26.5, 0.34, 0.37, -9.36, -9.3);
      k.box('bronze', -33.3, -26.7, 0.34, 3.9, -13.66, -13.56);
      k.panel(T.tiger, 6.5, 3.48, -30, 2.13, -13.55, 0, { basic: true });
      // 虎（站立，面向入口方向 +z）
      const ox = -30.2, oy = 0.34, oz = -11.3;
      k.sph('tiger', ox, oy + 1.18, oz, 1, 0.44, 0.48, 0.98, 18);            // 躯干
      k.sph('cream', ox, oy + 0.96, oz + 0.05, 1, 0.33, 0.3, 0.82, 14);       // 腹部
      for (const [tz, ts] of [[-0.62, 1.0], [-0.32, 1.04], [0.0, 1.06], [0.32, 1.04], [0.62, 1.0]]) {
        k.torus('tigerDark', ox, oy + 1.18, oz + tz, 0.455, 0.035, 20, 6, 0, 0, 0, ts, 1.08, 1);
      }
      k.sph('tiger', ox, oy + 1.46, oz + 0.98, 0.36, 1, 0.95, 1, 16);         // 头
      k.sph('cream', ox, oy + 1.36, oz + 1.24, 0.17, 1, 0.8, 0.9, 12);        // 吻部
      k.sph('tigerDark', ox, oy + 1.42, oz + 1.39, 0.055, 1, 0.8, 0.8, 8);    // 鼻
      for (const sx of [-1, 1]) {
        k.sph('tiger', ox + sx * 0.22, oy + 1.74, oz + 0.9, 0.1, 1, 1, 0.7, 10);
        k.sph('tigerDark', ox + sx * 0.13, oy + 1.52, oz + 1.31, 0.035, 1.2, 0.8, 0.8, 8);
        for (const lz of [-0.66, 0.62]) {                                     // 四肢
          const lx = sx * 0.27;
          k.cyl('tiger', ox + lx, oz + lz, oy, oy + 0.86, 0.1, 0.12, 10);
          k.sph('tiger', ox + lx, oy + 0.05, oz + lz + 0.06, 0.13, 1.1, 0.55, 1.35, 10);
        }
      }
      // 尾巴
      k.cylL('tiger', ox, oy, oz, 0, -0.02, 1.3, -1.02, 0.06, 0.075, 0.72, 8, -0.85, 0);
      k.cylL('tiger', ox, oy, oz, 0, -0.02, 1.68, -1.38, 0.045, 0.06, 0.6, 8, -1.35, 0);
      k.sph('tigerDark', ox - 0.02, oy + 1.9, oz - 1.62, 0.07, 1, 1, 1, 8);
      k.block(-33.5, -26.5, -13.7, -9.3, 0.12);
      plaque(k, -25.9, -9.0, 0.5, ['华南虎', 'Panthera tigris amoyensis', { text: '中国特有的虎亚种，被列为极危。这是按资料复原的形态展示。' }]);
    }

    // ============ 东北：大熊猫 ============
    {
      const px = 30, pz = -11.5;
      k.box('woodDark', 26.5, 33.5, 0, 0.34, -13.7, -9.3);
      k.box('brass', 26.5, 33.5, 0.34, 0.37, -9.36, -9.3);
      k.box('bronze', 26.7, 33.3, 0.34, 3.9, -13.66, -13.56);
      k.panel(T.panda, 6.5, 3.48, 30, 2.13, -13.55, 0, { basic: true });
      const ox = 30.2, oy = 0.34, oz = -11.6;
      k.sph('white', ox, oy + 0.86, oz, 1, 0.56, 0.58, 0.52, 18);              // 身体
      k.sph('white', ox, oy + 1.56, oz + 0.08, 0.4, 1, 0.96, 1, 18);           // 头
      for (const sx of [-1, 1]) {
        k.sph('black', ox + sx * 0.3, oy + 1.9, oz + 0.02, 0.13, 1, 1, 0.6, 12);
        k.sph('black', ox + sx * 0.15, oy + 1.6, oz + 0.42, 0.1, 1.1, 1.3, 0.5, 10, 0, 0);
        k.sph('white', ox + sx * 0.15, oy + 1.62, oz + 0.47, 0.03, 1, 1, 1, 8);
        k.sph('black', ox + sx * 0.34, oy + 0.95, oz + 0.34, 0.17, 0.9, 1.35, 0.95, 12);  // 前肢
        k.sph('black', ox + sx * 0.4, oy + 0.22, oz + 0.42, 0.19, 1.05, 0.7, 1.45, 12);    // 后肢
      }
      k.sph('black', ox, oy + 1.5, oz + 0.46, 0.07, 1.2, 0.8, 0.8, 10);
      k.sph('black', ox, oy + 1.36, oz + 0.4, 0.09, 1.2, 0.7, 0.6, 8);
      // 竹子
      for (const [bx, tilt] of [[0.42, 0.18], [0.5, 0.3]]) k.cylL('bamboo', ox, oy, oz, 0, bx, 0.72, 0.56, 0.035, 0.04, 1.3, 8, 0.4, tilt);
      k.block(26.5, 33.5, -13.7, -9.3, 0.12);
      plaque(k, 34.2, -9.0, -0.5, ['大熊猫', 'Ailuropoda melanoleuca', { text: '中国特有的珍稀动物，被誉为“活化石”和“中国国宝”。这是按资料复原的形态展示。' }]);
    }

    // ============ 东侧：红松与巨龙竹 ============
    {
      k.box('woodDark', 40, 48, 0, 0.45, -6.2, 1.8);
      k.box('brass', 40, 48, 0.45, 0.48, -6.2, 1.8);
      k.box('soil', 40.25, 47.75, 0.42, 0.5, -5.95, 1.55);
      // 红松：树干 + 层叠的圆锥形树冠
      k.cyl('woodMid', 42.0, -2.4, 0.45, 5.4, 0.22, 0.36, 12);
      [[1.95, 1.35, 0.0], [2.65, 1.22, 0.1], [3.35, 1.05, -0.08], [4.05, 0.86, 0.06], [4.75, 0.66, 0.0], [5.35, 0.42, 0.0]].forEach(([yy, rr, dz], i) => {
        k.cylL(i % 2 ? 'leaf2' : 'leaf', 42.0, 0, -2.4 + dz, 0, 0, yy, 0, 0.05, rr, 1.0, 16);
      });
      k.sph('woodDark', 42.3, 1.75, -1.7, 0.17, 0.8, 1.35, 0.8, 10);          // 松塔
      // 巨龙竹
      for (const [bx, bz, h, tilt] of [[45.2, -3.4, 5.2, 0.03], [45.9, -2.6, 4.8, -0.04], [46.5, -3.8, 5.5, 0.05], [45.5, -1.2, 4.4, -0.03], [46.3, -0.6, 4.9, 0.04]]) {
        k.cylL('bamboo', bx, 0.45, bz, 0, 0, h / 2, 0, 0.07, 0.095, h, 10, 0, tilt);
        for (let y = 0.9; y < h; y += 0.62) k.torus('leaf', bx + (y / h) * tilt * h * -0.0, 0.45 + y, bz, 0.085, 0.018, 12, 5, Math.PI / 2);
        for (let i = 0; i < 5; i++) k.sph('leaf', bx + (i - 2) * 0.22, 0.45 + h - 0.5 - i * 0.35, bz + ((i % 2) ? 0.3 : -0.28), 0.34, 1.5, 0.12, 0.5, 8);
      }
      k.block(40, 48, -6.2, 1.8, 0.12);
      plaque(k, 38.6, 2.8, -0.6, ['红松 · 巨龙竹', '东北的松，西南的竹', { text: '红松是小兴安岭林区的建群树种；巨龙竹是世界上已知最粗大的竹子之一。' }]);
    }

    // ============ 西墙南段：森林的演替 ============
    k.box('bronze', -52.06, -51.98, 1.2, 4.4, 4.2, 9.4);
    k.panel(T.board('森林的演替', [
      ['裸地阶段', '地衣、苔藓最先定居'], ['草本阶段', '一年生、多年生草本'], ['灌木阶段', '喜光灌木与幼树'], ['乔木阶段', '先锋树种成林'], ['顶极群落', '红松阔叶混交林'],
    ], { sub: 'FOREST SUCCESSION', foot: '一片森林，从裸地开始要走上数百年' }), 5.0, 3.12, -51.96, 2.8, 6.8, Math.PI / 2, { rough: 0.75 });
    // 东墙南段：森林与人类
    k.box('bronze', 51.98, 52.06, 1.2, 4.4, 4.2, 9.4);
    k.panel(T.poster('森林与人类', '森林与人类 · 第三单元', ['#森林是陆地生态系统的主体', '从一根原木、一张纸，到一杯茶、一味药，森林滋养着人类的生活。', '从砍伐到保护，从利用到反哺——如何与森林相处，是每一代人都要回答的问题。'], { band: '#27483d', paper: '#efe7d4' }), 1.5, 2.18, 51.9, 2.8, 5.2, -Math.PI / 2, { rough: 0.8 });
    k.disc(T.treeRings, 51.86, 7.6, 2.8, 1.25, 40, { rough: 0.5 });
    // 东墙北段：木材标本
    k.box('bronze', 51.98, 52.06, 1.2, 3.6, -6.6, -1.8);
    k.panel(T.plate(['木材标本', '红松 · 水曲柳 · 胡桃楸 · 黄菠萝', { text: '东北林区的代表性用材树种。不同树种的年轮、纹理与颜色各不相同。' }], { W: 900, H: 520 }), 4.2, 2.4, 51.9, 2.42, -4.2, -Math.PI / 2, { rough: 0.7 });

    k.light(-14, 0, 5.0, 0xfff0dc, 44, 44);
    k.light(14, 0, 5.0, 0xfff0dc, 44, 44);
    k.light(0, -8, 4.6, 0xfff0dc, 26, 34);
  },
  ext(k) {
    k.seg(-56.6, 22.7, -17, 22.7, 0.14); k.seg(17, 22.7, 56.6, 22.7, 0.14);
    k.seg(-56.6, -22.7, -56.6, 22.7, 0.14); k.seg(56.6, -22.7, 56.6, 22.7, 0.14); k.seg(-56.6, -22.7, 56.6, -22.7, 0.14);
    k.seg(-17, 22.7, -17, 29.5, 0.14); k.seg(17, 22.7, 17, 29.5, 0.14);
    k.circ(-13.2, 28.2, 0.98); k.circ(13.2, 28.2, 0.98);
    // 立面外墙（室内墙体比立面略小；正面留出入口门洞）
    k.seg(-55, 21, -2.3, 21, 0.16); k.seg(2.3, 21, 55, 21, 0.16);
    k.seg(-55, -21, -55, 21, 0.16); k.seg(55, -21, 55, 21, 0.16); k.seg(-55, -21, 55, -21, 0.16);
  },
});

/* ================================================================== 管理器 */
export class InteriorManager {
  constructor(scene, campus, ctx) {
    this.collision = ctx.collision;
    this.T = getInteriorTextures();
    // 室内材质 + 建筑外立面材质（玻璃门框 trimCream / 玻璃 lobbyGlass / 铜 bronze / gold 等）
    this.mats = Object.assign(buildMats(this.T), ctx.mats || {});
    this.root = new THREE.Group();
    this.root.name = 'interiors';
    scene.add(this.root);
    this.defs = [];
    this.doors = [];
    for (const spec of SPECS) {
      const b = campus.buildings.find((x) => interiorKeyOf(x) === spec.id);
      if (!b) { console.warn('[interior] building not found for', spec.id); continue; }
      const kit = new Kit(this, spec, b);
      spec.build(kit);
      if (spec.ext) spec.ext(kit);
      kit.finish();
      const a = b.obb.a * D2R, ca = Math.cos(a), sa = Math.sin(a);
      // 按 E「走进」后的落点：门内约 1.2m，且至少离房间前墙 1.6m
      let roomZ1 = -Infinity;
      for (const r of spec.rooms) if (spec.door.lx >= r.x0 && spec.door.lx <= r.x1) roomZ1 = Math.max(roomZ1, r.z1);
      if (!isFinite(roomZ1)) roomZ1 = spec.rooms[0].z1;
      const entryZ = Math.min(spec.door.lz - 1.2, roomZ1 - 1.6);
      const def = {
        id: spec.id, name: spec.name, zone: spec.zone, floorY: spec.floorY,
        bx: b.obb.x, by: b.obb.y, ca, sa, rooms: spec.rooms, elev: spec.elev || [],
        door: spec.door, doorMap: kit.m(spec.door.lx, spec.door.lz), entryMap: kit.m(spec.door.lx, entryZ),
        lights: kit.lights, active: 0,
      };
      def.doors = this.doors.filter((dr) => dr.defId === spec.id);
      this.defs.push(def);
      spec.def = def;
    }
  }
  local(def, mx, my) {
    const dx = mx - def.bx, dy = my - def.by;
    return [dx * def.ca + dy * def.sa, dx * def.sa - dy * def.ca];
  }
  /** 地面高度（含建筑台基、门廊平台与台阶坡道） */
  heightAt(mx, my) {
    let best = 0;
    for (const d of this.defs) {
      const e = d.elev;
      if (!e.length) continue;
      const dx = mx - d.bx, dy = my - d.by;
      const lx = dx * d.ca + dy * d.sa, lz = dx * d.sa - dy * d.ca;
      for (let i = 0; i < e.length; i++) {
        const z = e[i];
        if (lx < z.x0 || lx > z.x1 || lz < z.z0 || lz > z.z1) continue;
        let h;
        if (z.ramp) {
          const r = z.ramp, t = Math.max(0, Math.min(1, (lz - r[0]) / (r[1] - r[0])));
          h = r[2] + (r[3] - r[2]) * t;
        } else h = z.h;
        if (h > best) best = h;
      }
    }
    return best;
  }
  /** 玩家当前所在的室内空间（不在任何室内返回 null） */
  insideAt(mx, my) {
    for (const d of this.defs) {
      const dx = mx - d.bx, dy = my - d.by;
      const lx = dx * d.ca + dy * d.sa, lz = dx * d.sa - dy * d.ca;
      const r = d.rooms;
      for (let i = 0; i < r.length; i++) {
        if (lx >= r[i].x0 && lx <= r[i].x1 && lz >= r[i].z0 && lz <= r[i].z1) return d;
      }
    }
    return null;
  }
  /** 所在位置的区域名：教室等房间有自己的名字，其余返回建筑室内名；室外返回 null */
  zoneAt(mx, my) {
    for (const d of this.defs) {
      const dx = mx - d.bx, dy = my - d.by;
      const lx = dx * d.ca + dy * d.sa, lz = dx * d.sa - dy * d.ca;
      const r = d.rooms;
      for (let i = 0; i < r.length; i++) {
        if (lx >= r[i].x0 && lx <= r[i].x1 && lz >= r[i].z0 && lz <= r[i].z1) return r[i].zone || d.zone;
      }
    }
    return null;
  }
  /** 指定位置上方最近的天花板高度（世界 y），不在室内返回 Infinity */
  ceilAt(mx, my) {
    let best = Infinity;
    for (const d of this.defs) {
      const dx = mx - d.bx, dy = my - d.by;
      const lx = dx * d.ca + dy * d.sa, lz = dx * d.sa - dy * d.ca;
      const r = d.rooms;
      for (let i = 0; i < r.length; i++) {
        if (lx >= r[i].x0 && lx <= r[i].x1 && lz >= r[i].z0 && lz <= r[i].z1) {
          const y = d.floorY + r[i].ceil;
          if (y < best) best = y;
        }
      }
    }
    return best;
  }
  /** 站在室外、靠近某个入口时返回该室内定义（用于「直接走进去」提示） */
  doorNear(mx, my, maxD = 3.6) {
    if (this.insideAt(mx, my)) return null;
    let best = null, bd = maxD;
    for (const d of this.defs) {
      const dist = Math.hypot(mx - d.doorMap[0], my - d.doorMap[1]);
      if (dist < bd) { bd = dist; best = d; }
    }
    return best;
  }
  /** 室内、靠近某间教室的门（可交互开关） */
  classDoorNear(mx, my, maxD = 2.3) {
    const ins = this.insideAt(mx, my);
    if (!ins) return null;
    let best = null, bd = maxD;
    for (const dr of this.doors) {
      if (dr.defId !== ins.id) continue;
      const d = Math.hypot(mx - dr.center[0], my - dr.center[1]);
      if (d < bd) { bd = d; best = dr; }
    }
    return best;
  }
  /** 开关教室门：返回 true 表示这次是开门 */
  toggleDoor(dr) {
    const opening = dr.target === 0;
    dr.target = opening ? dr.openDelta : 0;
    if (opening) this.collision.setSegmentEnabled(dr.closedSeg, false);
    return opening;
  }
  update(dt, t, ts, px, py) {
    // 教室门开合动画 + 碰撞切换
    for (const dr of this.doors) {
      if (Math.abs(dr.angle - dr.target) > 0.0005) {
        dr.angle += (dr.target - dr.angle) * Math.min(1, dt * 7.5);
        if (Math.abs(dr.angle - dr.target) < 0.004) dr.angle = dr.target;
        dr.group.rotation.y = dr.baseRot + dr.angle;
        if (dr.target === 0 && Math.abs(dr.angle) < 0.07) this.collision.setSegmentEnabled(dr.closedSeg, true);
      }
    }
    const w = ts && typeof ts.window === 'number' ? ts.window : 0;
    // 窗外天色
    const c = this.mats.win.color;
    if (w <= 0.55) { const k = Math.max(0, w) / 0.55; c.setRGB(1, 1 - 0.22 * k, 1 - 0.4 * k); }
    else { const k = Math.min(1, (w - 0.55) / 0.4); c.setRGB(1 - 0.86 * k, 0.78 - 0.58 * k, 0.6 - 0.24 * k); }
    const inside = this.insideAt(px, py);
    for (const d of this.defs) {
      const near = inside === d || Math.hypot(px - d.doorMap[0], py - d.doorMap[1]) < 32;
      const target = near ? 1 : 0;
      d.active += (target - d.active) * Math.min(1, dt * 3.0);
      if (Math.abs(d.active - target) < 0.004) d.active = target;
      const k = d.active * (0.85 + w * 0.45);
      for (const L of d.lights) L.light.intensity = L.base * k;
    }
  }
}

export function buildInteriors(scene, campus, ctx) {
  return new InteriorManager(scene, campus, ctx);
}
