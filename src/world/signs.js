import * as THREE from 'three';
import { createCanvas, makeCanvasTexture, roundRect, wrapText } from './util.js';

const CN_SERIF = '"STZhongsong","STSong","Source Han Serif SC","Noto Serif SC","SimSun",serif';
const CN_SANS = '"Microsoft YaHei","PingFang SC","Noto Sans SC",sans-serif';
const CN_KAI = '"STKaiti","KaiTi","Kaiti SC","STSong",serif';

export { CN_SERIF, CN_SANS, CN_KAI };

/** Create a crisp canvas texture containing (multi-line) text. */
export function createTextTexture(opts = {}) {
  const {
    text = '', sub = '', width = 1024, height = 256, bg = null, color = '#e2ba70',
    font = `700 140px ${CN_SANS}`, subFont = `500 34px ${CN_SANS}`, subColor = '#f1e7d3',
    stroke = 'rgba(20,15,8,0.55)', strokeWidth = 0, letterSpacing = 0,
    vertical = false, pad = 18, border = null, align = 'center', seal = null, subGap = 12,
    shadow = null, lineHeight = 1.22,
  } = opts;
  const c = createCanvas(width, height);
  const ctx = c.getContext('2d');
  if (bg) {
    if (Array.isArray(bg)) {
      const g = ctx.createLinearGradient(0, 0, 0, height);
      g.addColorStop(0, bg[0]); g.addColorStop(1, bg[1]);
      ctx.fillStyle = g;
    } else ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);
  }
  if (border) {
    ctx.strokeStyle = border.color || '#d8b36a';
    ctx.lineWidth = border.w || 6;
    roundRect(ctx, border.inset || 10, border.inset || 10, width - (border.inset || 10) * 2, height - (border.inset || 10) * 2, border.r ?? 8);
    ctx.stroke();
  }
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  const cx = align === 'center' ? width / 2 : align === 'left' ? pad : width - pad;
  try { ctx.letterSpacing = `${letterSpacing}px`; } catch (e) { /* older browsers */ }

  if (vertical) {
    const chars = [...text];
    const fs = parseFloat((font.match(/(\d+(\.\d+)?)px/) || [0, 80])[1]);
    const gap = fs * lineHeight;
    const total = gap * chars.length;
    let y = (height - total) / 2 + gap / 2;
    ctx.font = font;
    for (const ch of chars) {
      if (strokeWidth > 0) {
        ctx.strokeStyle = stroke; ctx.lineWidth = strokeWidth; ctx.lineJoin = 'round';
        ctx.strokeText(ch, cx, y);
      }
      ctx.fillStyle = color;
      ctx.fillText(ch, cx, y);
      y += gap;
    }
    return makeCanvasTexture(c, { repeat: false, anisotropy: 8 });
  }

  const lines = text.split('\n');
  const subLines = sub ? sub.split('\n') : [];
  // measure heights
  const parseFont = (f) => {
    const m = f.match(/(\d+(\.\d+)?)px/);
    return m ? parseFloat(m[1]) : 48;
  };
  const fs = parseFont(font);
  const sfs = parseFont(subFont);
  const mainH = lines.length * fs * lineHeight;
  const subH = subLines.length ? subGap + subLines.length * sfs * 1.35 : 0;
  const blockH = mainH + subH;
  let y = (height - blockH) / 2 + (fs * lineHeight) / 2 + (pad * 0.1);
  if (shadow) { ctx.shadowColor = shadow.color || 'rgba(0,0,0,0.5)'; ctx.shadowBlur = shadow.blur || 12; ctx.shadowOffsetY = shadow.y || 4; }
  ctx.font = font;
  for (const line of lines) {
    if (strokeWidth > 0) {
      ctx.strokeStyle = stroke; ctx.lineWidth = strokeWidth; ctx.lineJoin = 'round';
      ctx.strokeText(line, cx, y);
    }
    ctx.fillStyle = color;
    ctx.fillText(line, cx, y);
    y += fs * lineHeight;
  }
  if (subLines.length) {
    ctx.shadowColor = 'transparent';
    y += subGap - (fs * lineHeight - fs) / 2;
    ctx.font = subFont;
    for (const line of subLines) {
      if (strokeWidth > 0) {
        ctx.strokeStyle = stroke; ctx.lineWidth = strokeWidth * 0.45; ctx.lineJoin = 'round';
        ctx.strokeText(line, cx, y);
      }
      ctx.fillStyle = subColor;
      ctx.fillText(line, cx, y);
      y += sfs * 1.35;
    }
  }
  if (seal) {
    // small vermilion seal in the corner
    const s = seal.size || 64;
    const sx = width - s - (seal.margin ?? 28), sy = height - s - (seal.margin ?? 28);
    ctx.fillStyle = seal.color || '#b23b2c';
    roundRect(ctx, sx, sy, s, s, 6); ctx.fill();
    ctx.fillStyle = seal.textColor || '#f4e8d2';
    ctx.font = `700 ${s * 0.42}px ${CN_SERIF}`;
    ctx.textAlign = 'center';
    const chars = [...(seal.text || '东林')];
    if (chars.length <= 2) {
      chars.forEach((ch, i) => ctx.fillText(ch, sx + s / 2, sy + (s * (i + 0.5)) / chars.length));
    } else {
      ctx.fillText(chars.slice(0, 2).join(''), sx + s / 2, sy + s * 0.32);
      ctx.fillText(chars.slice(2, 4).join(''), sx + s / 2, sy + s * 0.72);
    }
  }
  return makeCanvasTexture(c, { repeat: false, anisotropy: 8 });
}

/** A flat text sign mesh (alpha-tested, slight self illumination). */
export function makeSignMesh(opts, planeW, planeH) {
  const tex = createTextTexture(opts);
  const mat = new THREE.MeshStandardMaterial({
    map: tex, transparent: false, alphaTest: 0.08, roughness: 0.72, metalness: 0.08,
    emissiveMap: tex, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.22,
    side: opts.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(planeW, planeH), mat);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.renderOrder = 3;
  return mesh;
}

/** Billboard-style label sprite. */
export function makeLabelSprite(text, opts = {}) {
  const {
    width = 640, height = 160, color = '#fff5df', bg = 'rgba(12,24,20,0.72)', fontSize = 62,
    border = 'rgba(226,186,112,0.55)', planeW = 4.6, sub = '', subSize = 26, icon = '',
  } = opts;
  const c = createCanvas(width, height);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = bg;
  roundRect(ctx, 8, 8, width - 16, height - 16, height / 2 - 8);
  ctx.fill();
  ctx.strokeStyle = border; ctx.lineWidth = 3;
  roundRect(ctx, 10, 10, width - 20, height - 20, height / 2 - 10);
  ctx.stroke();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `700 ${fontSize}px ${CN_SANS}`;
  ctx.fillStyle = color;
  const label = icon ? `${icon} ${text}` : text;
  ctx.fillText(label, width / 2, sub ? height * 0.42 : height * 0.52);
  if (sub) {
    ctx.font = `500 ${subSize}px ${CN_SANS}`;
    ctx.fillStyle = 'rgba(240,230,210,0.78)';
    ctx.fillText(sub, width / 2, height * 0.74);
  }
  const tex = makeCanvasTexture(c, { repeat: false, anisotropy: 4 });
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, toneMapped: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(planeW, planeW * (height / width), 1);
  sprite.center.set(0.5, 0);
  return sprite;
}

/** Wooden fingerpost plank texture with arrow. */
export function makeFingerpostTexture(lines, dir = 'right') {
  const W = 768, H = 128;
  const c = createCanvas(W, H);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, W, H);
  const r = 10;
  const arrow = 44;
  ctx.beginPath();
  if (dir === 'right') {
    ctx.moveTo(r, 6); ctx.lineTo(W - arrow - 4, 6); ctx.lineTo(W - 4, H / 2); ctx.lineTo(W - arrow - 4, H - 6); ctx.lineTo(r, H - 6);
    ctx.quadraticCurveTo(4, H - 6, 4, H - 6 - r); ctx.lineTo(4, 6 + r); ctx.quadraticCurveTo(4, 6, r, 6);
  } else {
    ctx.moveTo(arrow + 4, 6); ctx.lineTo(W - r, 6); ctx.quadraticCurveTo(W - 4, 6, W - 4, 6 + r); ctx.lineTo(W - 4, H - 6 - r); ctx.quadraticCurveTo(W - 4, H - 6, W - r, H - 6); ctx.lineTo(arrow + 4, H - 6); ctx.lineTo(4, H / 2);
  }
  ctx.closePath();
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#6f4d31'); g.addColorStop(0.5, '#5b3d27'); g.addColorStop(1, '#4a301d');
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = 'rgba(245,225,190,0.35)'; ctx.lineWidth = 3; ctx.stroke();
  // wood grain
  for (let i = 0; i < 16; i++) {
    ctx.strokeStyle = `rgba(30,18,8,${0.08 + (i % 3) * 0.03})`;
    ctx.lineWidth = 1.5;
    const y = 12 + (i * 7.3) % (H - 24);
    ctx.beginPath(); ctx.moveTo(14, y); ctx.lineTo(W - 20, y + ((i * 13) % 5) - 2); ctx.stroke();
  }
  ctx.fillStyle = '#f6ead4';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const t = Array.isArray(lines) ? lines : [lines];
  if (t.length === 1) {
    ctx.font = `700 58px ${CN_SERIF}`;
    ctx.fillText(t[0], W / 2, H / 2 + 3);
  } else {
    ctx.font = `700 44px ${CN_SERIF}`;
    ctx.fillText(t[0], W / 2, H * 0.37);
    ctx.font = `500 26px ${CN_SANS}`;
    ctx.fillStyle = 'rgba(246,234,212,0.8)';
    ctx.fillText(t[1], W / 2, H * 0.7);
  }
  return makeCanvasTexture(c, { repeat: false, anisotropy: 8 });
}

/** Headline plaque with vertical couplet (for gate pillars). */
export function makePillarPlaque(text) {
  const W = 128, H = 768;
  const c = createCanvas(W, H);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, W, 0);
  g.addColorStop(0, '#7f2f22'); g.addColorStop(0.5, '#9c3c2a'); g.addColorStop(1, '#70271c');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#d9b36e'; ctx.lineWidth = 5; ctx.strokeRect(7, 7, W - 14, H - 14);
  ctx.fillStyle = '#f0cf8b'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `700 74px ${CN_KAI}`;
  const chars = [...text];
  const gap = (H - 80) / chars.length;
  chars.forEach((ch, i) => ctx.fillText(ch, W / 2, 40 + gap * (i + 0.5)));
  return makeCanvasTexture(c, { repeat: false, anisotropy: 8 });
}

export function makePlate(lines, opts = {}) {
  const { W = 768, H = 512, bg = '#2d2f2e', fg = '#efe6d4', accent = '#d9b36e' } = opts;
  const c = createCanvas(W, H);
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = accent; ctx.lineWidth = 8; ctx.strokeRect(14, 14, W - 28, H - 28);
  ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  let y = 58;
  lines.forEach((ln, i) => {
    ctx.fillStyle = i === 0 ? accent : fg;
    ctx.font = i === 0 ? `700 62px ${CN_SERIF}` : `500 36px ${CN_SANS}`;
    if (typeof ln === 'string') {
      ctx.fillText(ln, 54, y);
      y += i === 0 ? 96 : 58;
    } else {
      const n = wrapText(ctx, ln.text, 54, y, W - 100, 52, 4);
      y += n * 52 + 14;
    }
  });
  return makeCanvasTexture(c, { repeat: false, anisotropy: 8 });
}
