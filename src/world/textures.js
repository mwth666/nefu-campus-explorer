import * as THREE from 'three';
import { TAU, createCanvas, makeCanvasTexture, makeRng, roundRect, clamp } from './util.js';

// ----------------------------------------------------------------------------- colour helpers
function shade(hex, amt) {
  const c = parseInt(hex.slice(1), 16);
  let r = (c >> 16) & 255;
  let g = (c >> 8) & 255;
  let b = c & 255;
  if (amt >= 0) {
    r = Math.round(r + (255 - r) * amt);
    g = Math.round(g + (255 - g) * amt);
    b = Math.round(b + (255 - b) * amt);
  } else {
    r = Math.round(r * (1 + amt));
    g = Math.round(g * (1 + amt));
    b = Math.round(b * (1 + amt));
  }
  return `rgb(${r},${g},${b})`;
}
function rgba(hex, a) {
  const c = parseInt(hex.slice(1), 16);
  return `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`;
}

/** Call drawFn with wrap-around copies so elements crossing the edge tile seamlessly. */
function wrapDraw(ctx, size, x, y, r, drawFn) {
  const xs = [0];
  const ys = [0];
  if (x < r) xs.push(size);
  if (x > size - r) xs.push(-size);
  if (y < r) ys.push(size);
  if (y > size - r) ys.push(-size);
  for (const ox of xs) for (const oy of ys) {
    ctx.save();
    ctx.translate(ox, oy);
    drawFn(x, y);
    ctx.restore();
  }
}

// ----------------------------------------------------------------------------- periodic noise (for water normals)
function periodicNoise(seed, period) {
  const rng = makeRng(seed);
  const grid = new Float32Array(period * period);
  for (let i = 0; i < grid.length; i++) grid[i] = rng();
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  return (x, y) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const x0 = ((xi % period) + period) % period;
    const x1 = (x0 + 1) % period;
    const y0 = ((yi % period) + period) % period;
    const y1 = (y0 + 1) % period;
    const u = fade(xf);
    const v = fade(yf);
    const a = grid[y0 * period + x0];
    const b = grid[y0 * period + x1];
    const c = grid[y1 * period + x0];
    const d = grid[y1 * period + x1];
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}

// ----------------------------------------------------------------------------- ground textures
function makeGrassTexture() {
  const S = 1024;
  const c = createCanvas(S, S);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#55743f';
  ctx.fillRect(0, 0, S, S);
  const rng = makeRng('grass-v3');
  // large tonal patches
  for (let i = 0; i < 90; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const r = rng.range(50, 190);
    const col = rng.pick(['#5f8047', '#4c6a38', '#69884a', '#728b4f', '#4f703c', '#7b8f4d']);
    wrapDraw(ctx, S, x, y, r, (px, py) => {
      const g = ctx.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, rgba(col, 0.34));
      g.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, TAU);
      ctx.fill();
    });
  }
  // fine soil / dry patches
  for (let i = 0; i < 2200; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const r = rng.range(1.2, 4.5);
    const col = rng.pick(['#3f5b31', '#365229', '#6d8b4d', '#839552', '#4f6d39', '#7c7f45']);
    wrapDraw(ctx, S, x, y, r, (px, py) => {
      ctx.fillStyle = rgba(col, rng.range(0.25, 0.6));
      ctx.beginPath();
      ctx.ellipse(px, py, r * 1.6, r, rng() * TAU, 0, TAU);
      ctx.fill();
    });
  }
  // grass blades
  for (let i = 0; i < 9000; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const len = rng.range(4, 12);
    const ang = rng.range(-0.6, 0.6) + (rng() < 0.5 ? 0 : Math.PI);
    const col = rng.pick(['#6c8c4d', '#7e9c57', '#48683a', '#8ea25c', '#5d7d44', '#9aa25a', '#3f5d33']);
    wrapDraw(ctx, S, x, y, len + 2, (px, py) => {
      ctx.strokeStyle = rgba(col, rng.range(0.35, 0.8));
      ctx.lineWidth = rng.range(0.7, 1.5);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.quadraticCurveTo(px + Math.cos(ang) * len * 0.5 + rng.range(-2, 2), py + Math.sin(ang) * len * 0.5, px + Math.cos(ang) * len, py + Math.sin(ang) * len);
      ctx.stroke();
    });
  }
  return makeCanvasTexture(c, { anisotropy: 16 });
}

function makeAsphaltTexture(seed = 'asphalt-v2', base = '#3c4043') {
  const S = 512;
  const c = createCanvas(S, S);
  const ctx = c.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, S, S);
  const rng = makeRng(seed);
  for (let i = 0; i < 90; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const r = rng.range(20, 90);
    wrapDraw(ctx, S, x, y, r, (px, py) => {
      const g = ctx.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, rng() < 0.5 ? 'rgba(20,22,24,0.18)' : 'rgba(115,120,124,0.10)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, TAU);
      ctx.fill();
    });
  }
  // aggregate speckles
  for (let i = 0; i < 9000; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const r = rng.range(0.4, 1.6);
    const col = rng.pick(['#6b7075', '#232629', '#8a8f93', '#4e5357', '#1c1e20', '#787d80']);
    wrapDraw(ctx, S, x, y, r + 1, (px, py) => {
      ctx.fillStyle = rgba(col, rng.range(0.25, 0.75));
      ctx.beginPath();
      ctx.arc(px, py, r, 0, TAU);
      ctx.fill();
    });
  }
  // a couple of faint cracks
  ctx.strokeStyle = 'rgba(15,16,18,0.28)';
  for (let k = 0; k < 3; k++) {
    let x = rng() * S;
    let y = rng() * S;
    ctx.lineWidth = rng.range(0.7, 1.2);
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 14; s++) {
      x += rng.range(-22, 22);
      y += rng.range(-6, 22);
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  return makeCanvasTexture(c, { anisotropy: 16 });
}

function makePavingTexture(seed = 'pave-v2', cols = ['#b9b1a3', '#ada595', '#c1b9ab', '#a69e90'], joint = '#857f74', warm = false) {
  const S = 512;
  const c = createCanvas(S, S);
  const ctx = c.getContext('2d');
  ctx.fillStyle = joint;
  ctx.fillRect(0, 0, S, S);
  const rng = makeRng(seed);
  const rows = 8;
  const colsN = 8;
  const ph = S / rows;
  const pw = S / colsN;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (pw / 2);
    for (let k = -1; k <= colsN; k++) {
      const x = k * pw + off;
      const y = r * ph;
      const col = warm ? rng.pick(['#c2b39b', '#b9a98f', '#c8baa3', '#b3a388', '#bcae96']) : rng.pick(cols);
      const pad = 1.6;
      ctx.fillStyle = col;
      ctx.fillRect(x + pad, y + pad, pw - pad * 2, ph - pad * 2);
      // per-paver shading
      const g = ctx.createLinearGradient(x, y, x + pw, y + ph);
      g.addColorStop(0, 'rgba(255,255,255,0.10)');
      g.addColorStop(0.5, 'rgba(255,255,255,0.0)');
      g.addColorStop(1, 'rgba(0,0,0,0.10)');
      ctx.fillStyle = g;
      ctx.fillRect(x + pad, y + pad, pw - pad * 2, ph - pad * 2);
      // speckle
      for (let n = 0; n < 14; n++) {
        ctx.fillStyle = rng() < 0.5 ? 'rgba(70,60,48,0.10)' : 'rgba(255,250,240,0.10)';
        ctx.fillRect(x + rng() * pw, y + rng() * ph, rng.range(1, 3), rng.range(1, 2.5));
      }
    }
  }
  // dirt speckles over everything
  for (let i = 0; i < 900; i++) {
    const x = rng() * S;
    const y = rng() * S;
    ctx.fillStyle = rng() < 0.5 ? 'rgba(50,40,30,0.10)' : 'rgba(255,255,255,0.06)';
    ctx.beginPath();
    ctx.arc(x, y, rng.range(0.5, 2), 0, TAU);
    ctx.fill();
  }
  return makeCanvasTexture(c, { anisotropy: 16 });
}

function makeTrackTexture() {
  const S = 256;
  const c = createCanvas(S, S);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#9a4333';
  ctx.fillRect(0, 0, S, S);
  const rng = makeRng('track-v1');
  for (let i = 0; i < 3800; i++) {
    ctx.fillStyle = rng.pick(['rgba(255,190,160,0.10)', 'rgba(60,20,15,0.18)', 'rgba(215,120,95,0.14)', 'rgba(30,15,12,0.12)']);
    ctx.beginPath();
    ctx.arc(rng() * S, rng() * S, rng.range(0.5, 1.8), 0, TAU);
    ctx.fill();
  }
  return makeCanvasTexture(c, { anisotropy: 8 });
}

function makeTurfTexture() {
  // mowing stripes run along V; repeat produces a classic pitch pattern
  const S = 512;
  const c = createCanvas(S, S);
  const ctx = c.getContext('2d');
  const stripeW = 64;
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#3f7a45' : '#47864c';
    ctx.fillRect(i * stripeW, 0, stripeW, S);
  }
  const rng = makeRng('turf-v1');
  for (let i = 0; i < 3200; i++) {
    ctx.fillStyle = rng.pick(['rgba(255,255,200,0.07)', 'rgba(15,45,20,0.12)', 'rgba(110,160,90,0.1)']);
    ctx.fillRect(rng() * S, rng() * S, 1, rng.range(2, 5));
  }
  return makeCanvasTexture(c, { anisotropy: 8 });
}

function makeWaterNormalTexture() {
  const S = 256;
  const n1 = periodicNoise('water-a', 8);
  const n2 = periodicNoise('water-b', 16);
  const n3 = periodicNoise('water-c', 32);
  const height = (x, y) => {
    const u = x / S;
    const v = y / S;
    return n1(u * 8, v * 8) * 0.55 + n2(u * 16, v * 16) * 0.3 + n3(u * 32, v * 32) * 0.15;
  };
  const data = new Uint8Array(S * S * 4);
  const eps = 1 / S;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const hL = height(x - 1, y);
      const hR = height(x + 1, y);
      const hD = height(x, y - 1);
      const hU = height(x, y + 1);
      const dx = (hL - hR) * 3.2;
      const dy = (hD - hU) * 3.2;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * S + x) * 4;
      data[i] = Math.round((dx / len * 0.5 + 0.5) * 255);
      data[i + 1] = Math.round((dy / len * 0.5 + 0.5) * 255);
      data[i + 2] = Math.round((1 / len * 0.5 + 0.5) * 255);
      data[i + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeBarkTexture(kind = 'brown') {
  const W = 64;
  const H = 256;
  const c = createCanvas(W, H);
  const ctx = c.getContext('2d');
  const rng = makeRng('bark-' + kind);
  if (kind === 'birch') {
    ctx.fillStyle = '#c8c0af';
    ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 14; i++) {
      ctx.fillStyle = `rgba(${rng.int(150, 175)},${rng.int(142, 165)},${rng.int(128, 150)},0.35)`;
      ctx.fillRect(rng() * W, 0, rng.range(2, 7), H);
    }
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = `rgba(${rng.int(120, 165)},${rng.int(115, 155)},${rng.int(105, 140)},0.22)`;
      ctx.fillRect(rng() * W, rng() * H, rng.range(8, 30), rng.range(1, 2.5));
    }
    for (let i = 0; i < 55; i++) {
      ctx.fillStyle = `rgba(35,30,26,${rng.range(0.45, 0.9)})`;
      ctx.fillRect(rng() * W, rng() * H, rng.range(4, 18), rng.range(1, 3));
    }
  } else {
    const base = kind === 'pine' ? '#5b3f2d' : '#4c3a2c';
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 90; i++) {
      ctx.strokeStyle = rng() < 0.5 ? 'rgba(20,12,8,0.32)' : 'rgba(130,100,75,0.25)';
      ctx.lineWidth = rng.range(1, 3);
      const x = rng() * W;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.bezierCurveTo(x + rng.range(-8, 8), H * 0.3, x + rng.range(-8, 8), H * 0.6, x + rng.range(-6, 6), H);
      ctx.stroke();
    }
  }
  return makeCanvasTexture(c, { repeat: true, anisotropy: 4 });
}

// ----------------------------------------------------------------------------- facade materials
const STYLE_SPECS = {
  cream: {
    label: '米黄石材', bayW: 4.0, floorH: 3.6, wall: '#d6c6aa', pier: '#e2d5bd', band: '#c3b292',
    joints: 'stone', win: { w: 108, h: 150, top: 42 }, frame: '#e9e1d0', frameW: 6,
    glass: ['#5a7389', '#3a4e61', '#1b2732'], lit: 0.42, ac: 0.08, sill: '#b9a786',
  },
  white: {
    label: '灰白涂料', bayW: 4.0, floorH: 3.6, wall: '#d3d3ce', pier: '#e1e1dd', band: '#b9bab6',
    joints: 'panel', win: { w: 98, h: 128, top: 52 }, frame: '#efeeea', frameW: 6,
    glass: ['#56718a', '#374b60', '#1b2732'], lit: 0.4, ac: 0.45, sill: '#b8b8b2',
  },
  redbrick: {
    label: '红砖', bayW: 4.0, floorH: 3.6, wall: '#95594a', pier: '#9d6050', band: '#d7cdbc',
    joints: 'brick', win: { w: 104, h: 140, top: 48 }, frame: '#eee7d9', frameW: 7,
    glass: ['#4c6478', '#314455', '#18222b'], lit: 0.44, ac: 0.2, sill: '#cfc4b1', quoin: true,
  },
  residential: {
    label: '家属楼', bayW: 3.9, floorH: 3.0, wall: '#bfb19d', pier: '#c9bca9', band: '#aa9d8a',
    joints: 'panel', win: { w: 110, h: 122, top: 40 }, frame: '#e7e1d5', frameW: 5,
    glass: ['#577086', '#384b5d', '#1c2630'], lit: 0.55, ac: 0.55, sill: '#a99c89', balcony: true,
  },
  modern: {
    label: '现代石材', bayW: 4.2, floorH: 3.8, wall: '#c5c6c1', pier: '#d2d3ce', band: '#a9aaa5',
    joints: 'bigpanel', win: { w: 172, h: 112, top: 62 }, frame: '#5e666c', frameW: 6,
    glass: ['#6787a3', '#3e5871', '#1c2a37'], lit: 0.48, ac: 0.05, sill: '#a8aaa5',
  },
  museumStone: {
    label: '博物馆石材', bayW: 4.0, floorH: 3.6, wall: '#cfc7b6', pier: '#c5bcaa', band: '#b6ad9b',
    joints: 'bigstone', win: { w: 86, h: 104, top: 72 }, frame: '#6e6353', frameW: 7,
    glass: ['#3c4d58', '#28343d', '#131a1f'], lit: 0.25, ac: 0.0, sill: '#a29884',
  },
  hospital: {
    label: '医院', bayW: 4.0, floorH: 3.6, wall: '#dcd9d1', pier: '#e7e4dd', band: '#5f9c98',
    joints: 'panel', win: { w: 112, h: 130, top: 50 }, frame: '#f1f0ec', frameW: 6,
    glass: ['#54728a', '#364d61', '#1a2630'], lit: 0.6, ac: 0.25, sill: '#b5b3ad',
  },
  gym: {
    label: '场馆', bayW: 4.0, floorH: 3.6, wall: '#b9bdbd', pier: '#c8cccc', band: '#8c9294',
    joints: 'bigpanel', win: { w: 140, h: 130, top: 50 }, frame: '#575f64', frameW: 6,
    glass: ['#5c7e98', '#37536a', '#1a2732'], lit: 0.5, ac: 0.0, sill: '#9da3a4',
  },
  glass: {
    label: '玻璃幕墙', bayW: 4.0, floorH: 3.8, wall: '#2c4350', glassOnly: true,
  },
};

function makeFacadeMaterial(styleName, spec, renderer) {
  const W = 1024, H = 512;
  const c = createCanvas(W, H);
  const ctx = c.getContext('2d');
  const ec = createCanvas(W, H);
  const ectx = ec.getContext('2d');
  ectx.fillStyle = '#000';
  ectx.fillRect(0, 0, W, H);
  const rng = makeRng('facade-' + styleName + '-v4');
  const BAY = 256, FLR = 256;

  // ---- wall base
  ctx.fillStyle = spec.wall;
  ctx.fillRect(0, 0, W, H);

  if (spec.joints === 'brick') {
    // bricks
    const bh = 16, bw = 42;
    for (let r = 0; r < H / bh; r++) {
      for (let k = -1; k < W / bw + 1; k++) {
        const x = k * bw + (r % 2) * bw / 2;
        ctx.fillStyle = rng() < 0.5 ? `rgba(255,220,200,${rng.range(0.02, 0.09)})` : `rgba(45,15,10,${rng.range(0.03, 0.12)})`;
        ctx.fillRect(x + 1, r * bh + 1, bw - 2, bh - 2);
      }
    }
    ctx.strokeStyle = 'rgba(60,30,22,0.18)';
    ctx.lineWidth = 1;
    for (let r = 0; r <= H / bh; r++) {
      ctx.beginPath(); ctx.moveTo(0, r * bh); ctx.lineTo(W, r * bh); ctx.stroke();
    }
    for (let r = 0; r < H / bh; r++) {
      for (let k = 0; k < W / bw + 1; k++) {
        const x = k * bw + (r % 2) * bw / 2;
        ctx.beginPath(); ctx.moveTo(x, r * bh); ctx.lineTo(x, (r + 1) * bh); ctx.stroke();
      }
    }
  } else if (spec.joints === 'stone' || spec.joints === 'bigstone') {
    const bh = spec.joints === 'bigstone' ? 64 : 32;
    const bw = spec.joints === 'bigstone' ? 128 : 64;
    for (let r = 0; r < H / bh; r++) {
      for (let k = -1; k < W / bw + 1; k++) {
        const x = k * bw + (r % 2) * bw / 2;
        ctx.fillStyle = rng() < 0.5 ? `rgba(255,245,225,${rng.range(0.02, 0.07)})` : `rgba(60,45,30,${rng.range(0.02, 0.08)})`;
        ctx.fillRect(x + 1, r * bh + 1, bw - 2, bh - 2);
      }
    }
    ctx.strokeStyle = 'rgba(80,65,45,0.16)';
    ctx.lineWidth = 1.2;
    for (let r = 0; r <= H / bh; r++) {
      ctx.beginPath(); ctx.moveTo(0, r * bh); ctx.lineTo(W, r * bh); ctx.stroke();
    }
    for (let r = 0; r < H / bh; r++) {
      for (let k = 0; k <= W / bw; k++) {
        const x = k * bw + (r % 2) * bw / 2;
        ctx.beginPath(); ctx.moveTo(x, r * bh); ctx.lineTo(x, (r + 1) * bh); ctx.stroke();
      }
    }
  } else if (spec.joints === 'bigpanel') {
    ctx.strokeStyle = 'rgba(55,60,62,0.25)';
    ctx.lineWidth = 2.2;
    for (let x = 0; x <= W; x += 256) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    for (let y = 0; y <= H; y += 128) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = rng() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(50,55,58,0.06)';
      ctx.fillRect(Math.floor(rng() * 8) * 128, Math.floor(rng() * 4) * 128, 126, 126);
    }
  } else {
    // subtle panel joints
    ctx.strokeStyle = 'rgba(80,65,45,0.08)';
    ctx.lineWidth = 1.2;
    for (let x = 0; x <= W; x += 128) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
  }

  // weather staining and fine texture
  for (let i = 0; i < 240; i++) {
    const x = rng() * W, y = rng() * H, w = rng.range(2, 20), h = rng.range(8, 80);
    ctx.fillStyle = rng() < 0.55 ? `rgba(60,48,35,${rng.range(0.015, 0.06)})` : `rgba(255,250,240,${rng.range(0.015, 0.05)})`;
    ctx.fillRect(x, y, w, h);
  }
  for (let i = 0; i < 1800; i++) {
    ctx.fillStyle = rng() < 0.5 ? 'rgba(40,30,20,0.05)' : 'rgba(255,255,255,0.05)';
    ctx.fillRect(rng() * W, rng() * H, rng.range(0.8, 2.4), rng.range(0.8, 2.4));
  }

  // floor bands and piers
  for (let f = 0; f < 2; f++) {
    const yTop = f * FLR;
    if (spec.band) {
      ctx.fillStyle = rgba(spec.band.startsWith('#') ? spec.band : '#c3b292', 0.55);
      ctx.fillRect(0, yTop + FLR - 12, W, 7);
      ctx.fillStyle = 'rgba(30,22,14,0.22)';
      ctx.fillRect(0, yTop + FLR - 5, W, 5);
    }
    if (spec.pier) for (let b = 0; b <= 4; b++) {
      const x = b * BAY;
      ctx.fillStyle = rgba(spec.pier.startsWith('#') ? spec.pier : '#e2d5bd', 0.65);
      ctx.fillRect(x - 11, yTop, 22, FLR);
      ctx.fillStyle = 'rgba(40,30,20,0.10)';
      ctx.fillRect(x + 9, yTop, 4, FLR);
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(x - 11, yTop, 3, FLR);
    }
  }
  if (spec.quoin) {
    for (let f = 0; f < 2; f++) {
      ctx.fillStyle = 'rgba(226,215,197,0.7)';
      for (let k = 0; k < 5; k++) {
        const y = f * FLR + 14 + k * 44;
        ctx.fillRect(k % 2 === 0 ? 0 : 7, y, 26, 30);
      }
    }
  }

  // ---- windows
  if (spec.glassOnly) {
    // full curtain wall
    for (let f = 0; f < 2; f++) {
      for (let b = 0; b < 4; b++) {
        const x = b * BAY, y = f * FLR;
        const litHere = rng() < 0.55;
        const g = ctx.createLinearGradient(x, y, x + BAY * 0.6, y + FLR);
        g.addColorStop(0, '#5f8aa6');
        g.addColorStop(0.35, '#31536b');
        g.addColorStop(0.7, '#1e3444');
        g.addColorStop(1, '#162430');
        ctx.fillStyle = g;
        ctx.fillRect(x, y, BAY, FLR);
        // diagonal sky reflection
        ctx.save();
        ctx.beginPath(); ctx.rect(x + 4, y + 4, BAY - 8, FLR - 8); ctx.clip();
        ctx.fillStyle = 'rgba(200,225,240,0.12)';
        ctx.beginPath(); ctx.moveTo(x + BAY * 0.15, y); ctx.lineTo(x + BAY * 0.55, y); ctx.lineTo(x + BAY * 0.1, y + FLR); ctx.lineTo(x - BAY * 0.3, y + FLR); ctx.closePath(); ctx.fill();
        ctx.restore();
        // mullions
        ctx.strokeStyle = '#1c262e'; ctx.lineWidth = 9;
        ctx.strokeRect(x + 4, y + 4, BAY - 8, FLR - 8);
        ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(x + BAY / 2, y); ctx.lineTo(x + BAY / 2, y + FLR); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x, y + FLR * 0.62); ctx.lineTo(x + BAY, y + FLR * 0.62); ctx.stroke();
        if (litHere) {
          const eg = ectx.createLinearGradient(x, y + 10, x, y + FLR - 10);
          eg.addColorStop(0, 'rgba(255,224,165,0.92)');
          eg.addColorStop(1, 'rgba(240,170,95,0.75)');
          ectx.fillStyle = eg;
          ectx.fillRect(x + 8, y + 8, BAY - 16, FLR - 16);
          ectx.fillStyle = 'rgba(20,18,16,0.55)';
          ectx.fillRect(x + BAY / 2 - 3, y, 6, FLR);
          ectx.fillRect(x, y + FLR * 0.62 - 2, BAY, 5);
        }
      }
    }
    ctx.fillStyle = 'rgba(20,30,36,0.35)';
    ctx.fillRect(0, 0, W, 8);
    ctx.fillRect(0, H - 10, W, 10);
  } else {
    const w0 = spec.win;
    for (let f = 0; f < 2; f++) {
      for (let b = 0; b < 4; b++) {
        const wx = b * BAY + (BAY - w0.w) / 2;
        const wy = f * FLR + w0.top;
        const ww = w0.w, wh = w0.h;
        const litHere = rng() < spec.lit;
        const variant = rng();
        // recess shadow
        ctx.fillStyle = 'rgba(25,18,12,0.35)';
        ctx.fillRect(wx - 7, wy - 7, ww + 16, wh + 18);
        // frame
        ctx.fillStyle = spec.frame;
        ctx.fillRect(wx - spec.frameW, wy - spec.frameW, ww + spec.frameW * 2, wh + spec.frameW * 2);
        // glass
        const g = ctx.createLinearGradient(wx, wy, wx + ww * 0.35, wy + wh);
        g.addColorStop(0, spec.glass[0]);
        g.addColorStop(0.55, spec.glass[1]);
        g.addColorStop(1, spec.glass[2]);
        ctx.fillStyle = g;
        ctx.fillRect(wx, wy, ww, wh);
        // reflection streak
        ctx.save();
        ctx.beginPath(); ctx.rect(wx, wy, ww, wh); ctx.clip();
        ctx.fillStyle = 'rgba(210,230,245,0.14)';
        ctx.beginPath();
        ctx.moveTo(wx - 10 + variant * ww * 0.4, wy + wh);
        ctx.lineTo(wx + ww * 0.35 + variant * ww * 0.3, wy);
        ctx.lineTo(wx + ww * 0.55 + variant * ww * 0.3, wy);
        ctx.lineTo(wx + 10 + variant * ww * 0.4, wy + wh);
        ctx.closePath(); ctx.fill();
        ctx.restore();
        // blinds or curtain (interior)
        if (variant > 0.62) {
          const bh = wh * (0.22 + (variant - 0.62) * 1.2);
          ctx.fillStyle = 'rgba(225,216,198,0.55)';
          ctx.fillRect(wx + 2, wy + 2, ww - 4, bh);
          ctx.fillStyle = 'rgba(80,70,55,0.18)';
          for (let s = 6; s < bh; s += 9) ctx.fillRect(wx + 2, wy + s, ww - 4, 2);
        } else if (variant < 0.12) {
          ctx.fillStyle = 'rgba(192,180,160,0.35)';
          ctx.fillRect(wx, wy, ww * 0.22, wh);
          ctx.fillRect(wx + ww * 0.78, wy, ww * 0.22, wh);
        }
        // mullions
        ctx.fillStyle = spec.frame;
        if (ww > 100) {
          ctx.fillRect(wx + ww * 0.5 - 3, wy, 6, wh);
        }
        ctx.fillRect(wx, wy + wh * 0.36 - 2, ww, 4);
        // inner shadow from frame
        ctx.strokeStyle = 'rgba(10,12,14,0.35)'; ctx.lineWidth = 2;
        ctx.strokeRect(wx + 1, wy + 1, ww - 2, wh - 2);

        // sill
        ctx.fillStyle = spec.sill || '#b9a786';
        ctx.fillRect(wx - 14, wy + wh + spec.frameW, ww + 28, 11);
        ctx.fillStyle = 'rgba(20,15,10,0.28)';
        ctx.fillRect(wx - 14, wy + wh + spec.frameW + 11, ww + 28, 4);
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fillRect(wx - 14, wy + wh + spec.frameW, ww + 28, 2);

        // air conditioner unit
        if (rng() < spec.ac) {
          const ax = wx + ww + 18, ay = wy + wh - 26;
          ctx.fillStyle = '#dad9d4';
          ctx.fillRect(ax, ay, 42, 32);
          ctx.fillStyle = '#8e9092';
          ctx.fillRect(ax + 4, ay + 4, 34, 6);
          ctx.fillStyle = 'rgba(60,60,60,0.35)';
          for (let k = 0; k < 4; k++) ctx.fillRect(ax + 6, ay + 13 + k * 4, 30, 2);
          ctx.fillStyle = 'rgba(0,0,0,0.22)';
          ctx.fillRect(ax + 3, ay + 32, 40, 4);
        }

        // emissive (lit) window
        if (litHere) {
          const eg = ectx.createLinearGradient(wx, wy, wx, wy + wh);
          const warm = variant > 0.8 ? ['rgba(255,236,190,0.98)', 'rgba(255,204,130,0.96)'] : ['rgba(255,216,150,0.96)', 'rgba(232,164,88,0.92)'];
          eg.addColorStop(0, warm[0]);
          eg.addColorStop(1, warm[1]);
          ectx.fillStyle = eg;
          ectx.fillRect(wx, wy, ww, wh);
          // interior shapes: curtains, shelf, figure
          if (variant < 0.3) {
            ectx.fillStyle = 'rgba(60,35,15,0.5)';
            ectx.fillRect(wx, wy, ww * 0.25, wh);
            ectx.fillRect(wx + ww * 0.75, wy, ww * 0.25, wh);
          } else if (variant > 0.72) {
            ectx.fillStyle = 'rgba(60,35,15,0.55)';
            ectx.fillRect(wx, wy, ww, wh * 0.3);
          }
          if (variant > 0.5 && variant < 0.6) {
            ectx.fillStyle = 'rgba(50,60,80,0.45)';
            ectx.fillRect(wx + ww * 0.3, wy + wh * 0.55, ww * 0.4, wh * 0.45);
          }
          ectx.fillStyle = '#0a0806';
          if (ww > 100) ectx.fillRect(wx + ww * 0.5 - 3, wy, 6, wh);
          ectx.fillRect(wx, wy + wh * 0.36 - 2, ww, 4);
        }
      }
    }
  }

  // top cornice / bottom plinth shadow baked subtly
  ctx.fillStyle = 'rgba(255,250,235,0.10)';
  ctx.fillRect(0, 0, W, 6);
  ctx.fillStyle = 'rgba(20,15,10,0.14)';
  ctx.fillRect(0, H - 6, W, 6);

  const map = makeCanvasTexture(c, { anisotropy: 16 });
  const emap = makeCanvasTexture(ec, { anisotropy: 8 });
  const mat = new THREE.MeshStandardMaterial({
    map,
    emissiveMap: emap,
    emissive: new THREE.Color('#ffcf8e'),
    emissiveIntensity: 0,
    roughness: 0.86,
    metalness: 0.02,
    envMapIntensity: 0.35,
  });
  mat.userData.style = styleName;
  return {
    material: mat, map, emap, bayW: spec.bayW, floorH: spec.floorH,
    tileW: spec.bayW * 4, tileH: spec.floorH * 2, spec,
  };
}

export function buildFacadeStyles(renderer) {
  const styles = {};
  for (const name of Object.keys(STYLE_SPECS)) {
    styles[name] = makeFacadeMaterial(name, STYLE_SPECS[name], renderer);
  }
  return styles;
}

// ----------------------------------------------------------------------------- tree atlas
function leaf(ctx, x, y, size, rot, color, alpha = 1, elong = 1.9) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-size, 0);
  ctx.quadraticCurveTo(0, -size * elong * 0.55, size, 0);
  ctx.quadraticCurveTo(0, size * elong * 0.55, -size, 0);
  ctx.fill();
  ctx.restore();
}

function softBlob(ctx, x, y, r, color, alpha = 1) {
  const g = ctx.createRadialGradient(x - r * 0.25, y - r * 0.3, r * 0.1, x, y, r);
  g.addColorStop(0, rgba(color, alpha));
  g.addColorStop(0.65, rgba(color, alpha * 0.72));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

function drawConifer(ctx, cx, baseY, height, width, rng) {
  // 树干
  const trunkTop = baseY - height * 0.95;
  ctx.fillStyle = '#4a3527';
  ctx.beginPath();
  ctx.moveTo(cx - 13, baseY);
  ctx.lineTo(cx - 4, trunkTop);
  ctx.lineTo(cx + 4, trunkTop);
  ctx.lineTo(cx + 13, baseY);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(20,12,8,0.5)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 14; i++) {
    const y = baseY - rng() * height * 0.92;
    ctx.beginPath(); ctx.moveTo(cx + rng.range(-9, 9), y); ctx.lineTo(cx + rng.range(-9, 9), y - rng.range(8, 26)); ctx.stroke();
  }

  const greens = ['#16301f', '#1d3b28', '#274930', '#345a39', '#426a43', '#527b4e', '#648d5c', '#7aa070'];
  const layers = 17;
  ctx.lineCap = 'round';
  for (let l = 0; l < layers; l++) {
    const t = l / (layers - 1);
    const y = baseY - height * 0.1 - t * height * 0.82;
    const halfW = width * 0.48 * Math.pow(1 - t, 0.86) * (0.86 + 0.15 * Math.sin(l * 1.9 + 0.7));
    for (const side of [-1, 1]) {
      const nb = Math.max(2, Math.round(7 - t * 3));
      for (let b = 0; b < nb; b++) {
        const u = (b + 0.35 + rng() * 0.3) / nb;
        const bx = cx + side * halfW * u;
        const droop = u * height * 0.05 * (0.7 + rng() * 0.6);
        const by = y + droop;
        // 侧枝
        ctx.strokeStyle = 'rgba(40,27,18,0.7)';
        ctx.lineWidth = Math.max(1.2, 4.2 * (1 - u * 0.6) * (1 - t * 0.55));
        ctx.beginPath(); ctx.moveTo(cx + side * 2, y - 8); ctx.quadraticCurveTo((cx + bx) / 2, y - 4, bx, by); ctx.stroke();
        // 针叶簇：围绕侧枝的一团团松针
        const cr = width * 0.1 * (1 - t * 0.52) * (1.12 - u * 0.5);
        const nNeedles = 24 + Math.floor(rng() * 16);
        for (let k = 0; k < nNeedles; k++) {
          const px = bx + rng.range(-cr, cr) * 1.1;
          const py = by + rng.range(-cr, cr) * 0.62;
          const dirBase = (side > 0 ? 0.35 : Math.PI - 0.35) + rng.range(-1.05, 1.05);
          const len = cr * rng.range(0.8, 1.45);
          const shadeT = clamp(t * 0.5 + rng() * 0.52 - (py - y) * 0.004, 0, 0.99);
          const ci = clamp(Math.floor(shadeT * greens.length), 0, greens.length - 1);
          ctx.strokeStyle = rgba(greens[ci], rng.range(0.8, 0.98));
          ctx.lineWidth = rng.range(1.7, 3.4);
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.quadraticCurveTo(px + Math.cos(dirBase) * len * 0.5, py + Math.sin(dirBase) * len * 0.5 - len * 0.12, px + Math.cos(dirBase) * len, py + Math.sin(dirBase) * len + len * 0.16);
          ctx.stroke();
        }
        // 枝下阴影，增加层次
        ctx.fillStyle = 'rgba(8,20,14,0.22)';
        ctx.beginPath();
        ctx.ellipse(bx, by + cr * 0.45, cr * 1.0, cr * 0.4, 0, 0, TAU);
        ctx.fill();
      }
    }
  }
  // 树梢
  for (let i = 0; i < 46; i++) {
    const a = -Math.PI / 2 + rng.range(-0.55, 0.55);
    const len = rng.range(16, 42);
    const y0 = baseY - height * 0.9 + rng.range(0, 30);
    ctx.strokeStyle = rgba(greens[4 + Math.floor(rng() * 4)], 0.9);
    ctx.lineWidth = rng.range(1.7, 3.0);
    ctx.beginPath();
    ctx.moveTo(cx + rng.range(-6, 6), y0);
    ctx.lineTo(cx + rng.range(-6, 6) + Math.cos(a) * len, y0 + Math.sin(a) * len);
    ctx.stroke();
  }
}

function drawBroadleaf(ctx, cx, baseY, height, width, rng, palette, opts = {}) {
  const {
    trunkColor = '#4d3b2e', trunkColorLight = '#6e5744', bark = 'brown', leafSize = [8, 15],
    topLimit = 0.06, trunkH = 0.46, spread = 0.62, lean = 0, dark = '#3a2618', highlights = [], density = 2500,
    branchColor = '#3d2d23', trunkW = 22, shape = 'round',
  } = opts;
  const topY = baseY - height * (1 - topLimit);
  const canopyBottom = baseY - height * trunkH;
  const canopyTop = topY + height * 0.02;
  const canopyH = canopyBottom - canopyTop;
  const canopyCX = cx + lean;
  // ---- branches
  ctx.lineCap = 'round';
  const drawBranch = (x, y, ang, len, w, depth) => {
    const ex = x + Math.cos(ang) * len;
    const ey = y + Math.sin(ang) * len;
    ctx.strokeStyle = branchColor;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + Math.cos(ang + 0.15) * len * 0.5, y + Math.sin(ang + 0.15) * len * 0.5 + len * 0.08, ex, ey);
    ctx.stroke();
    if (depth > 0) {
      const n = depth > 1 ? 2 : 3;
      for (let k = 0; k < n; k++) {
        const na = ang + (k - (n - 1) / 2) * rng.range(0.42, 0.75) + rng.range(-0.15, 0.15);
        drawBranch(ex, ey, na, len * rng.range(0.58, 0.74), Math.max(1.6, w * 0.55), depth - 1);
      }
    }
  };
  // trunk
  const tx = cx;
  const grad = ctx.createLinearGradient(tx - trunkW, 0, tx + trunkW, 0);
  grad.addColorStop(0, trunkColor);
  grad.addColorStop(0.45, trunkColorLight);
  grad.addColorStop(1, trunkColor);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(tx - trunkW, baseY);
  ctx.quadraticCurveTo(tx - trunkW * 0.62, baseY - height * 0.25, tx - trunkW * 0.5, canopyBottom + height * 0.08);
  ctx.lineTo(tx + trunkW * 0.5, canopyBottom + height * 0.08);
  ctx.quadraticCurveTo(tx + trunkW * 0.62, baseY - height * 0.25, tx + trunkW, baseY);
  ctx.closePath();
  ctx.fill();
  if (bark === 'birch') {
    for (let i = 0; i < 34; i++) {
      const yy = baseY - rng() * height * trunkH;
      const k = clamp(1 - (baseY - yy) / (height * trunkH), 0.08, 1);
      const ww = trunkW * (0.35 + 0.55 * k) * rng.range(0.25, 0.75);
      ctx.fillStyle = `rgba(35,30,26,${rng.range(0.35, 0.85)})`;
      ctx.fillRect(tx - trunkW * 0.45 * k + rng.range(-trunkW * 0.3, trunkW * 0.3), yy, ww, rng.range(1.8, 5));
    }
    // shading on right side
    ctx.fillStyle = 'rgba(60,50,40,0.22)';
    ctx.beginPath();
    ctx.moveTo(tx + trunkW * 0.25, baseY);
    ctx.quadraticCurveTo(tx + trunkW * 0.15, baseY - height * 0.25, tx + trunkW * 0.2, canopyBottom + height * 0.08);
    ctx.lineTo(tx + trunkW * 0.5, canopyBottom + height * 0.08);
    ctx.quadraticCurveTo(tx + trunkW * 0.62, baseY - height * 0.25, tx + trunkW, baseY);
    ctx.closePath();
    ctx.fill();
  } else {
    for (let i = 0; i < 16; i++) {
      ctx.strokeStyle = 'rgba(20,12,8,0.35)';
      ctx.lineWidth = rng.range(1.2, 3);
      const x0 = tx + rng.range(-trunkW * 0.6, trunkW * 0.6);
      ctx.beginPath(); ctx.moveTo(x0, baseY - rng.range(0, height * 0.12)); ctx.lineTo(x0 + rng.range(-6, 6), canopyBottom + rng.range(0, 40)); ctx.stroke();
    }
  }
  // main limbs
  const limbY = canopyBottom + height * 0.07;
  const limbCount = 5;
  for (let k = 0; k < limbCount; k++) {
    const ang = -Math.PI / 2 + (k - (limbCount - 1) / 2) * (spread * 0.86) + rng.range(-0.08, 0.08);
    drawBranch(tx + rng.range(-6, 6), limbY + rng.range(-8, 12), ang, canopyH * rng.range(0.36, 0.5), Math.max(4, trunkW * 0.4), 2);
  }

  // ---- foliage mass (painted back-to-front in clusters)
  // shadow blobs first
  const massCX = canopyCX;
  const massCY = canopyTop + canopyH * 0.5;
  const halfW = width * 0.46;
  const halfH = canopyH * 0.49;
  const blobs = [];
  const nClusters = 17;
  for (let i = 0; i < nClusters; i++) {
    const a = (i / nClusters) * TAU + rng.range(-0.2, 0.2);
    const rr = i === 0 ? 0 : rng.range(0.5, 0.98);
    let bx = massCX + Math.cos(a) * halfW * rr * (shape === 'wide' ? 1.05 : 0.92);
    let by = massCY + Math.sin(a) * halfH * rr * (shape === 'upright' ? 1.02 : 0.88);
    if (shape === 'wide') by = massCY + (by - massCY) * 0.82 - canopyH * 0.02;
    blobs.push({ x: bx, y: by, r: rng.range(0.24, 0.36) * width * 0.5 });
  }
  blobs.sort((a, b) => a.y - b.y);
  for (const bl of blobs) {
    // dark underside shadow
    softBlob(ctx, bl.x + bl.r * 0.1, bl.y + bl.r * 0.12, bl.r, dark, 0.82);
  }
  // mid-tone blobs
  for (const bl of blobs) {
    softBlob(ctx, bl.x - bl.r * 0.08, bl.y - bl.r * 0.1, bl.r * 0.9, palette[Math.floor(palette.length * 0.35)], 0.74);
  }
  // highlights blobs upper-left
  for (const bl of blobs) {
    if (rng() < 0.8) softBlob(ctx, bl.x - bl.r * 0.26, bl.y - bl.r * 0.3, bl.r * 0.58, palette[Math.floor(palette.length * 0.7)], 0.48);
  }

  // individual leaves, in several passes, leaving occasional gaps
  const passes = 4;
  let placed = 0;
  for (let pass = 0; pass < passes; pass++) {
    const count = Math.floor(density / passes);
    for (let i = 0; i < count; i++) {
      // choose a blob weighted by size, random within radius
      const bl = blobs[Math.floor(rng() * blobs.length)];
      const a = rng() * TAU;
      const rr = Math.pow(rng(), 0.62) * bl.r * 1.06;
      const x = bl.x + Math.cos(a) * rr;
      const y = bl.y + Math.sin(a) * rr * 0.9;
      // sparse gaps at outer edge
      if (rr > bl.r * 0.9 && rng() < 0.45) continue;
      const size = rng.range(leafSize[0], leafSize[1]);
      // colour depends on shading: upper-left brighter, lower-right darker
      const shadeBias = clamp(0.55 - (x - massCX) / (width * 1.1) * 0.45 - (y - massCY) / (canopyH * 1.15) * 0.5, 0, 0.99);
      let ci = Math.floor((shadeBias + rng.range(-0.28, 0.28)) * palette.length);
      ci = clamp(ci, 0, palette.length - 1);
      if (pass < 2) ci = clamp(ci - 1, 0, palette.length - 1);
      // shadow under leaf
      leaf(ctx, x + size * 0.32, y + size * 0.38, size, rng() * TAU, 'rgba(25,18,10,0.32)', 0.8);
      leaf(ctx, x, y, size, rng() * TAU, palette[ci], rng.range(0.76, 0.97));
      placed++;
    }
  }
  // crisp highlight leaves
  for (let i = 0; i < 170; i++) {
    const bl = blobs[Math.floor(rng() * blobs.length)];
    const a = rng() * TAU, rr = Math.pow(rng(), 0.7) * bl.r;
    const x = bl.x + Math.cos(a) * rr - bl.r * 0.15;
    const y = bl.y + Math.sin(a) * rr - bl.r * 0.18;
    const col = highlights.length ? rng.pick(highlights) : palette[palette.length - 1];
    leaf(ctx, x, y, rng.range(leafSize[0], leafSize[1] * 0.9), rng() * TAU, col, rng.range(0.6, 0.95));
  }
  // a few dangling twigs outside the canopy for a natural silhouette
  for (let i = 0; i < 7; i++) {
    const bl = rng.pick(blobs);
    const a = rng.range(0, TAU);
    const sx = bl.x + Math.cos(a) * bl.r * 0.5, sy = bl.y + Math.sin(a) * bl.r * 0.5;
    const ex = bl.x + Math.cos(a) * bl.r * 1.0, ey = bl.y + Math.sin(a) * bl.r * 1.0 + 10;
    ctx.strokeStyle = branchColor; ctx.lineWidth = rng.range(1.5, 3.2);
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo((sx + ex) / 2 + 8, (sy + ey) / 2 - 6, ex, ey); ctx.stroke();
    for (let k = 0; k < 22; k++) {
      const u = rng.range(0.35, 1);
      leaf(ctx, sx + (ex - sx) * u + rng.range(-16, 16), sy + (ey - sy) * u + rng.range(-14, 14), rng.range(7, 12), rng() * TAU, rng.pick(palette), rng.range(0.75, 0.95));
    }
  }
}

export const TREE_SPECIES = {
  conifer: {
    label: '红松 / 樟子松', height: [15, 22], widthRatio: 0.42, trunkR: 0.3, trunkH: 0.35, collision: 0.42,
    yawJitter: 0, tint: ['#ffffff', '#eef5ea', '#e2efe2'],
  },
  birch: {
    label: '白桦', height: [11, 16], widthRatio: 0.58, trunkR: 0.17, trunkH: 0.5, collision: 0.28,
    yawJitter: 1, tint: ['#ffffff', '#fff4dc', '#f6e9c9', '#ffe9b8'],
  },
  maple: {
    label: '五角枫', height: [9, 14], widthRatio: 0.7, trunkR: 0.2, trunkH: 0.42, collision: 0.3,
    yawJitter: 1, tint: ['#ffffff', '#ffe9d8', '#ffe1c4', '#f7dcc4'],
  },
  elm: {
    label: '榆树 / 杨树', height: [11, 17], widthRatio: 0.62, trunkR: 0.23, trunkH: 0.46, collision: 0.32,
    yawJitter: 1, tint: ['#ffffff', '#f3f7e4', '#eaf2d2', '#fff5d6'],
  },
};

export function buildTreeAtlas() {
  const S = 2048, CELL = 1024;
  const c = createCanvas(S, S);
  const ctx = c.getContext('2d');
  const order = ['conifer', 'birch', 'maple', 'elm'];
  const uv = {};
  order.forEach((name, idx) => {
    const col = idx % 2, row = Math.floor(idx / 2);
    const cx = col * CELL + CELL / 2, baseY = row * CELL + CELL - 14;
    ctx.save();
    ctx.beginPath();
    ctx.rect(col * CELL, row * CELL, CELL, CELL);
    ctx.clip();
    const rng = makeRng('tree-' + name + '-v8');
    if (name === 'conifer') {
      drawConifer(ctx, cx, baseY, CELL * 0.95, CELL * 0.72, rng);
    } else if (name === 'birch') {
      drawBroadleaf(ctx, cx, baseY, CELL * 0.96, CELL * 0.78, rng,
        ['#7c4c1c', '#a86a22', '#c8892a', '#dfa436', '#eebd4b', '#f5d264', '#fae08a'],
        {
          trunkColor: '#a29a89', trunkColorLight: '#c9c1b0', bark: 'birch', trunkW: 13, trunkH: 0.5, spread: 0.5, density: 2800,
          dark: '#3f2c14', leafSize: [7, 13], highlights: ['#fbe38d', '#f7d774', '#fff0b0'], branchColor: '#3a2c20', shape: 'upright', lean: 6,
        });
    } else if (name === 'maple') {
      drawBroadleaf(ctx, cx, baseY, CELL * 0.94, CELL * 0.86, rng,
        ['#6e2418', '#8f2c1c', '#ad3a21', '#c44a26', '#d75e28', '#e5782d', '#f0973d', '#f4b04d'],
        {
          trunkColor: '#43332a', trunkColorLight: '#66503f', bark: 'brown', trunkW: 24, trunkH: 0.4, spread: 0.72, density: 3000,
          dark: '#34190f', leafSize: [8, 15], highlights: ['#f5a94c', '#f7ba5c', '#e8752d'], branchColor: '#382a22', shape: 'wide', lean: -4,
        });
    } else {
      drawBroadleaf(ctx, cx, baseY, CELL * 0.96, CELL * 0.76, rng,
        ['#344f24', '#45632c', '#587735', '#6c8a3e', '#829d47', '#98ad55', '#aebd67', '#c7c778'],
        {
          trunkColor: '#4b3b2e', trunkColorLight: '#6e5945', bark: 'brown', trunkW: 26, trunkH: 0.46, spread: 0.62, density: 2800,
          dark: '#1f2f16', leafSize: [8, 15], highlights: ['#c2c878', '#d3cf80', '#a8b55c'], branchColor: '#3c2f25', shape: 'round', lean: 0,
        });
    }
    ctx.restore();
    uv[name] = {
      u0: col * 0.5, u1: (col + 1) * 0.5,
      v0: 1 - (row + 1) * 0.5, v1: 1 - row * 0.5,
    };
  });
  const texture = makeCanvasTexture(c, { repeat: false, anisotropy: 8, generateMipmaps: true });
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
  return { texture, uv, canvas: c };
}

export function buildBushTexture() {
  const S = 512;
  const c = createCanvas(S, S);
  const ctx = c.getContext('2d');
  const rng = makeRng('bush-v3');
  const cx = S / 2, baseY = S - 12;
  // stems
  ctx.strokeStyle = '#3c2e20';
  for (let i = 0; i < 14; i++) {
    ctx.lineWidth = rng.range(2, 5);
    ctx.beginPath(); ctx.moveTo(cx + rng.range(-24, 24), baseY); ctx.quadraticCurveTo(cx + rng.range(-90, 90), baseY - 120, cx + rng.range(-180, 180), baseY - rng.range(130, 280)); ctx.stroke();
  }
  const blobs = [];
  for (let i = 0; i < 16; i++) {
    const bx = cx + rng.range(-160, 160);
    const by = baseY - 40 - Math.pow(rng(), 0.7) * 300;
    const r = rng.range(45, 92);
    blobs.push({ x: bx, y: by, r });
  }
  blobs.sort((a, b) => a.y - b.y);
  const palette = ['#253d20', '#335127', '#44662f', '#587d38', '#6e9142', '#88a24d', '#a6b35a', '#c5bd62'];
  for (const bl of blobs) softBlob(ctx, bl.x + 8, bl.y + 10, bl.r, '#1a2a14', 0.9);
  for (const bl of blobs) softBlob(ctx, bl.x - 6, bl.y - 8, bl.r * 0.9, '#4c6f35', 0.9);
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < 750; i++) {
      const bl = blobs[Math.floor(rng() * blobs.length)];
      const a = rng() * TAU, rr = Math.pow(rng(), 0.6) * bl.r * 1.05;
      const x = bl.x + Math.cos(a) * rr, y = bl.y + Math.sin(a) * rr * 0.85;
      const bias = clamp(0.55 - (y - (baseY - 160)) / 500 + (cx - x) / 700, 0, 0.99);
      let ci = clamp(Math.floor((bias + rng.range(-0.25, 0.25)) * palette.length), 0, palette.length - 1);
      if (pass === 0) ci = clamp(ci - 1, 0, palette.length - 1);
      leaf(ctx, x + 2, y + 3, rng.range(9, 16), rng() * TAU, 'rgba(15,20,8,0.3)');
      leaf(ctx, x, y, rng.range(9, 17), rng() * TAU, palette[ci], rng.range(0.8, 0.97), 2.0);
    }
  }
  // flower dots for a few hydrangea-like accents
  for (let i = 0; i < 60; i++) {
    const bl = rng.pick(blobs);
    const x = bl.x + rng.range(-bl.r * 0.6, bl.r * 0.6), y = bl.y + rng.range(-bl.r * 0.5, bl.r * 0.5);
    ctx.fillStyle = rng.pick(['rgba(240,225,180,0.8)', 'rgba(225,160,95,0.75)', 'rgba(250,240,220,0.75)']);
    ctx.beginPath(); ctx.arc(x, y, rng.range(2.5, 5), 0, TAU); ctx.fill();
  }
  const texture = makeCanvasTexture(c, { repeat: false, anisotropy: 8 });
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
  return texture;
}

export function buildGrassTexture() {
  const S = 256;
  const c = createCanvas(S, S);
  const ctx = c.getContext('2d');
  const rng = makeRng('grass-tuft-v1');
  const base = S - 10;
  ctx.lineCap = 'round';
  const greens = ['#2f5227', '#3d6a30', '#4c7d37', '#659344', '#7ca04a', '#93a955', '#b0ad5a'];
  for (let i = 0; i < 44; i++) {
    const bx = S / 2 + rng.range(-96, 96);
    const tipX = bx + rng.range(-52, 52);
    const tipY = base - rng.range(80, 206);
    const mx = (bx + tipX) / 2 + rng.range(-18, 18);
    const my = (base + tipY) / 2;
    ctx.strokeStyle = greens[Math.floor(rng() * greens.length)];
    ctx.lineWidth = rng.range(1.4, 3.8);
    ctx.beginPath();
    ctx.moveTo(bx, base);
    ctx.quadraticCurveTo(mx, my, tipX, tipY);
    ctx.stroke();
  }
  // 少量野花，让草地近看不那么单调
  for (let i = 0; i < 7; i++) {
    const fx = S / 2 + rng.range(-86, 86), fy = base - rng.range(90, 170);
    const color = rng.pick(['rgba(246,236,170,0.95)', 'rgba(242,188,116,0.95)', 'rgba(222,226,246,0.9)', 'rgba(238,150,156,0.92)']);
    ctx.fillStyle = color;
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * TAU;
      ctx.beginPath(); ctx.arc(fx + Math.cos(a) * 3.2, fy + Math.sin(a) * 3.2, 2.1, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = 'rgba(190,150,60,0.95)';
    ctx.beginPath(); ctx.arc(fx, fy, 1.6, 0, TAU); ctx.fill();
  }
  const texture = makeCanvasTexture(c, { repeat: false, anisotropy: 8 });
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
  return texture;
}

// ----------------------------------------------------------------------------- small particle / sprite textures
export function buildGlowTexture() {
  const S = 128;
  const c = createCanvas(S, S);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.18, 'rgba(255,240,205,0.85)');
  g.addColorStop(0.45, 'rgba(255,205,130,0.28)');
  g.addColorStop(1, 'rgba(255,190,100,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  return makeCanvasTexture(c, { repeat: false, srgb: true });
}

export function buildLeafParticleTexture() {
  const S = 64;
  const c = createCanvas(S, S);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, S, S);
  ctx.translate(S / 2, S / 2);
  ctx.rotate(0.5);
  const g = ctx.createLinearGradient(-20, -20, 20, 20);
  g.addColorStop(0, '#f7d774');
  g.addColorStop(0.5, '#e5a53b');
  g.addColorStop(1, '#c67825');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-22, 0); ctx.quadraticCurveTo(0, -22, 22, 0); ctx.quadraticCurveTo(0, 22, -22, 0); ctx.fill();
  ctx.strokeStyle = 'rgba(110,65,20,0.6)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(-20, 0); ctx.lineTo(20, 0); ctx.stroke();
  return makeCanvasTexture(c, { repeat: false, srgb: true });
}

export function buildLightPoolTexture() {
  const S = 128;
  const c = createCanvas(S, S);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(255,214,150,0.9)');
  g.addColorStop(0.45, 'rgba(255,188,110,0.35)');
  g.addColorStop(1, 'rgba(255,170,80,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  return makeCanvasTexture(c, { repeat: false });
}

// ----------------------------------------------------------------------------- environment map & ground texture bundle
export function buildGroundTextures() {
  return {
    grass: makeGrassTexture(),
    asphalt: makeAsphaltTexture(),
    paving: makePavingTexture(),
    pavingWarm: makePavingTexture('pave-warm', [], '#8c8070', true),
    plaza: makePavingTexture('plaza-v2', ['#b7b1a6', '#aaa498', '#c2bcb0', '#9f998e'], '#7f7a70'),
    track: makeTrackTexture(),
    turf: makeTurfTexture(),
    waterNormal: makeWaterNormalTexture(),
    barkBirch: makeBarkTexture('birch'),
    barkBrown: makeBarkTexture('brown'),
    barkPine: makeBarkTexture('pine'),
  };
}

export function buildEnvironmentTexture() {
  // simple equirect sky / ground for PBR reflections
  const W = 512, H = 256;
  const c = createCanvas(W, H);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0.0, '#2f61ad');
  g.addColorStop(0.32, '#7fa8d8');
  g.addColorStop(0.48, '#dbe6ee');
  g.addColorStop(0.5, '#d7dccf');
  g.addColorStop(0.62, '#7d8768');
  g.addColorStop(1.0, '#49533d');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // sun glow
  const sx = W * 0.68, sy = H * 0.3;
  const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, 70);
  sg.addColorStop(0, 'rgba(255,250,235,1)');
  sg.addColorStop(0.12, 'rgba(255,236,200,0.85)');
  sg.addColorStop(0.4, 'rgba(255,220,170,0.22)');
  sg.addColorStop(1, 'rgba(255,220,170,0)');
  ctx.fillStyle = sg;
  ctx.fillRect(0, 0, W, H);
  // soft clouds
  const rng = makeRng('env-clouds');
  for (let i = 0; i < 26; i++) {
    const x = rng() * W, y = H * (0.2 + rng() * 0.24), r = rng.range(16, 46);
    const cg = ctx.createRadialGradient(x, y, 0, x, y, r);
    cg.addColorStop(0, 'rgba(255,255,255,0.35)');
    cg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = cg;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export { STYLE_SPECS };
