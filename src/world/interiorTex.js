// ============================================================================
// 室内程序贴图：水磨石、木地板、书架、黑板、展板、菜单、展陈画面等
// 全部用 Canvas 2D 现画，第一次调用时生成并缓存
// ============================================================================
import * as THREE from 'three';
import { createCanvas, makeCanvasTexture, roundRect, wrapText, makeRng } from './util.js';
import { CN_SERIF, CN_SANS, CN_KAI, makePlate } from './signs.js';

const CN_MONO = '"Cascadia Mono","Consolas","DejaVu Sans Mono",monospace';
const T = {};

function tex(w, h, draw, opts = {}) {
  const c = createCanvas(w, h);
  const g = c.getContext('2d');
  draw(g, w, h);
  return makeCanvasTexture(c, { repeat: opts.repeat === true, anisotropy: 8 });
}

/* ---------------------------------------------------------------- 地面 / 墙面 */
function terrazzo() {
  return tex(512, 512, (g, w, h) => {
    g.fillStyle = '#e7e1d5'; g.fillRect(0, 0, w, h);
    const rng = makeRng('terrazzo-v1');
    const cols = ['#cdc6b8', '#b3aa99', '#d9d3c6', '#9d9484', '#c2b29a', '#f1ece1', '#8d8476', '#bfb6a5', '#a89880'];
    for (let i = 0; i < 1700; i++) {
      const x = rng.range(0, w), y = rng.range(0, h), r = rng.range(1.6, 5.6);
      g.fillStyle = cols[rng.int(0, cols.length - 1)];
      g.globalAlpha = rng.range(0.45, 0.95);
      g.beginPath();
      const n = rng.int(3, 5);
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + rng.range(0, 1);
        const rr = r * rng.range(0.6, 1.2);
        const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
        if (k === 0) g.moveTo(px, py); else g.lineTo(px, py);
      }
      g.closePath(); g.fill();
    }
    g.globalAlpha = 1;
    // 铜条分格
    g.strokeStyle = '#b39557'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(0, 2); g.lineTo(w, 2); g.moveTo(2, 0); g.lineTo(2, h); g.stroke();
    g.strokeStyle = 'rgba(60,50,35,0.22)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, 7); g.lineTo(w, 7); g.moveTo(7, 0); g.lineTo(7, h); g.stroke();
  }, { repeat: true });
}

function stoneTile() {
  return tex(512, 512, (g, w, h) => {
    const rng = makeRng('stone-tile');
    const bases = ['#d9d0bf', '#d2c8b5', '#ddd5c5', '#cfc5b2'];
    for (let ty = 0; ty < 2; ty++) for (let tx = 0; tx < 2; tx++) {
      const x = tx * 256, y = ty * 256;
      g.fillStyle = bases[(tx + ty * 2) % 4]; g.fillRect(x, y, 256, 256);
      // 轻微色斑
      for (let i = 0; i < 26; i++) {
        const px = x + rng.range(0, 256), py = y + rng.range(0, 256), r = rng.range(14, 60);
        const gr = g.createRadialGradient(px, py, 0, px, py, r);
        gr.addColorStop(0, rng.chance(0.5) ? 'rgba(255,250,240,0.10)' : 'rgba(120,105,85,0.08)');
        gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.fillRect(px - r, py - r, r * 2, r * 2);
      }
    }
    g.strokeStyle = '#a39a8a'; g.lineWidth = 4;
    g.beginPath();
    g.moveTo(0, 2); g.lineTo(w, 2); g.moveTo(0, 256); g.lineTo(w, 256); g.moveTo(2, 0); g.lineTo(2, h); g.moveTo(256, 0); g.lineTo(256, h);
    g.stroke();
  }, { repeat: true });
}

function woodFloor() {
  return tex(512, 512, (g, w, h) => {
    const rng = makeRng('wood-floor');
    const bases = ['#a87c53', '#9d7049', '#b0855b', '#94673f', '#a5794f'];
    const rows = 8, rh = h / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * rh;
      g.fillStyle = bases[rng.int(0, bases.length - 1)]; g.fillRect(0, y, w, rh);
      // 木纹
      for (let i = 0; i < 26; i++) {
        const gy = y + rng.range(2, rh - 2);
        g.strokeStyle = rng.chance(0.6) ? `rgba(70,42,20,${rng.range(0.05, 0.16)})` : `rgba(255,225,180,${rng.range(0.04, 0.1)})`;
        g.lineWidth = rng.range(0.8, 2);
        g.beginPath(); g.moveTo(0, gy);
        const amp = rng.range(-2, 2);
        g.bezierCurveTo(w * 0.3, gy + amp, w * 0.6, gy - amp, w, gy + rng.range(-1.5, 1.5));
        g.stroke();
      }
      // 板缝
      g.fillStyle = 'rgba(45,26,12,0.55)'; g.fillRect(0, y + rh - 2.2, w, 2.2);
      const seam = rng.range(60, 420);
      g.fillRect(seam, y, 2.4, rh);
      g.fillStyle = 'rgba(255,230,190,0.08)'; g.fillRect(0, y, w, 1.5);
    }
  }, { repeat: true });
}

function darkStone() {
  return tex(512, 512, (g, w, h) => {
    const rng = makeRng('dark-stone');
    g.fillStyle = '#30343a'; g.fillRect(0, 0, w, h);
    for (let ty = 0; ty < 2; ty++) for (let tx = 0; tx < 2; tx++) {
      const x = tx * 256, y = ty * 256;
      g.fillStyle = ['#31353b', '#2c3036', '#353a40', '#2e3238'][(tx + ty * 2) % 4];
      g.fillRect(x, y, 256, 256);
      // 石纹
      for (let i = 0; i < 7; i++) {
        g.strokeStyle = `rgba(190,200,210,${rng.range(0.03, 0.09)})`;
        g.lineWidth = rng.range(1, 2.6);
        g.beginPath();
        let px = x + rng.range(0, 256), py = y + rng.range(0, 256);
        g.moveTo(px, py);
        for (let k = 0; k < 4; k++) { px += rng.range(-70, 70); py += rng.range(20, 60); g.lineTo(px, py); }
        g.stroke();
      }
    }
    g.strokeStyle = '#15171a'; g.lineWidth = 3;
    g.beginPath();
    g.moveTo(0, 1.5); g.lineTo(w, 1.5); g.moveTo(0, 256); g.lineTo(w, 256); g.moveTo(1.5, 0); g.lineTo(1.5, h); g.moveTo(256, 0); g.lineTo(256, h);
    g.stroke();
  }, { repeat: true });
}

function tileWhite() {
  return tex(256, 256, (g, w, h) => {
    g.fillStyle = '#eef0ee'; g.fillRect(0, 0, w, h);
    const rng = makeRng('tile-white');
    for (let ty = 0; ty < 4; ty++) for (let tx = 0; tx < 4; tx++) {
      g.fillStyle = rng.chance(0.5) ? '#f1f3f1' : '#eaedeb';
      g.fillRect(tx * 64 + 2, ty * 64 + 2, 60, 60);
      g.fillStyle = 'rgba(255,255,255,0.55)'; g.fillRect(tx * 64 + 2, ty * 64 + 2, 60, 5);
    }
    g.strokeStyle = '#c3cac8'; g.lineWidth = 2.5;
    for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, h); g.stroke(); g.beginPath(); g.moveTo(0, i * 64); g.lineTo(w, i * 64); g.stroke(); }
  }, { repeat: true });
}

/* ---------------------------------------------------------------- 文字辅助 */
function arcText(g, text, cx, cy, radius, mid, spread, font, color, flip = false) {
  g.save();
  g.font = font; g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
  const chars = [...text];
  const n = chars.length;
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1);
    const a = flip ? mid + spread - 2 * spread * t : mid - spread + 2 * spread * t;
    g.save();
    g.translate(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius);
    g.rotate(a + (flip ? -Math.PI / 2 : Math.PI / 2));
    g.fillText(chars[i], 0, 0);
    g.restore();
  }
  g.restore();
}

/* ---------------------------------------------------------------- 主楼：地面拼花 */
function medallion() {
  return tex(1024, 1024, (g, w) => {
    const c = w / 2, rng = makeRng('medallion');
    g.fillStyle = '#e7e1d5'; g.fillRect(0, 0, w, w);
    const cols = ['#cdc6b8', '#b3aa99', '#d9d3c6', '#9d9484', '#c2b29a', '#f1ece1'];
    for (let i = 0; i < 900; i++) {
      g.fillStyle = cols[rng.int(0, cols.length - 1)]; g.globalAlpha = rng.range(0.4, 0.85);
      g.beginPath(); g.arc(rng.range(0, w), rng.range(0, w), rng.range(2, 6), 0, Math.PI * 2); g.fill();
    }
    g.globalAlpha = 1;
    const circle = (r, fill) => { g.beginPath(); g.arc(c, c, r, 0, Math.PI * 2); g.fillStyle = fill; g.fill(); };
    const ring = (r, lw, col) => { g.beginPath(); g.arc(c, c, r, 0, Math.PI * 2); g.strokeStyle = col; g.lineWidth = lw; g.stroke(); };
    circle(506, '#223c34');
    ring(492, 7, '#c9a050'); ring(452, 4, '#c9a050');
    circle(446, '#efe7d6');
    ring(440, 5, '#8a6a3a');
    // 环形文字
    arcText(g, '东北林业大学', c, c, 392, -Math.PI / 2, 0.72, `700 56px ${CN_SERIF}`, '#223c34');
    arcText(g, 'NORTHEAST FORESTRY UNIVERSITY', c, c, 392, Math.PI / 2, 0.78, `700 25px ${CN_SANS}`, '#5a4a30', true);
    // 内盘
    circle(352, '#223c34');
    ring(352, 6, '#c9a050');
    ring(320, 2.5, 'rgba(201,160,80,0.55)');
    // 八角星（罗盘）
    const star = (outer, inner, rot, fill, stroke) => {
      g.beginPath();
      for (let i = 0; i < 16; i++) {
        const rr = i % 2 === 0 ? outer : inner;
        const a = rot + (i * Math.PI) / 8;
        const x = c + Math.cos(a) * rr, y = c + Math.sin(a) * rr;
        if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.closePath(); g.fillStyle = fill; g.fill();
      if (stroke) { g.strokeStyle = stroke; g.lineWidth = 3; g.stroke(); }
    };
    star(300, 92, -Math.PI / 2, '#c9a050', '#8a6a3a');
    star(250, 80, -Math.PI / 2 + Math.PI / 8, '#b08a48', '#7a5c30');
    circle(86, '#223c34'); ring(86, 5, '#c9a050');
    g.fillStyle = '#e9c67e'; g.font = `700 58px ${CN_SERIF}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('1952', c, c + 3);
    // 四角小印
    for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + (k * Math.PI) / 2;
      g.save(); g.translate(c + Math.cos(a) * 404, c + Math.sin(a) * 404); g.rotate(a + Math.PI / 2);
      g.fillStyle = '#b43b2c'; roundRect(g, -30, -30, 60, 60, 6); g.fill();
      g.fillStyle = '#f4e8d2'; g.font = `700 26px ${CN_SERIF}`; g.fillText('东林', 0, 1);
      g.restore();
    }
  }, { repeat: false });
}

/* ---------------------------------------------------------------- 书架 / 黑板 */
function bookshelf() {
  return tex(1024, 512, (g, w, h) => {
    const rng = makeRng('bookshelf-v2');
    const shelves = 5, sh = h / shelves;
    const palette = ['#7c2f27', '#2f4560', '#2f5a45', '#b0863c', '#d9c9a8', '#5a3b2a', '#2a5f66', '#8f3b4a', '#4a5568', '#c46a3a', '#3a5a3a', '#e2d6bd', '#6b3b5a', '#334e68'];
    g.fillStyle = '#241811'; g.fillRect(0, 0, w, h);
    for (let s = 0; s < shelves; s++) {
      const y0 = s * sh, base = y0 + sh - 9;
      // 背板
      g.fillStyle = s % 2 ? '#2a1c13' : '#271a12'; g.fillRect(0, y0, w, sh);
      let x = 0;
      while (x < w) {
        const gap = rng.chance(0.07);
        if (gap) { x += rng.range(14, 46); continue; }
        const bw = rng.range(15, 34);
        const bh = rng.range(60, 88);
        const col = palette[rng.int(0, palette.length - 1)];
        // 书脊
        g.fillStyle = col; g.fillRect(x, base - bh, bw - 2, bh);
        g.fillStyle = 'rgba(255,255,255,0.16)'; g.fillRect(x, base - bh, 2.5, bh);
        g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(x + bw - 5, base - bh, 3, bh);
        // 书脊装饰
        const deco = rng.int(0, 2);
        if (deco === 0) { g.fillStyle = 'rgba(245,235,210,0.55)'; g.fillRect(x + 3, base - bh + 10, bw - 9, 3); g.fillRect(x + 3, base - bh + 16, bw - 9, 2); }
        else if (deco === 1) { g.fillStyle = 'rgba(20,15,10,0.45)'; g.fillRect(x + 2, base - bh * 0.45, bw - 6, bh * 0.18); g.fillStyle = 'rgba(240,220,170,0.6)'; g.fillRect(x + 4, base - bh * 0.4, bw - 10, 3); }
        else { g.fillStyle = 'rgba(245,235,210,0.4)'; g.fillRect(x + 3, base - bh + 8, bw - 9, 2); }
        x += bw;
      }
      // 层板
      g.fillStyle = '#4a3220'; g.fillRect(0, base, w, 9);
      g.fillStyle = 'rgba(255,220,170,0.18)'; g.fillRect(0, base, w, 2);
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, y0, w, 4);
    }
  }, { repeat: true });
}

function blackboardBase(subject, draw) {
  return tex(1024, 360, (g, w, h) => {
    g.fillStyle = '#1e3a2d'; g.fillRect(0, 0, w, h);
    const rng = makeRng('blackboard-' + subject);
    // 粉笔灰
    for (let i = 0; i < 26; i++) {
      const x = rng.range(0, w), y = rng.range(0, h), r = rng.range(40, 150);
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(255,255,255,0.035)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    g.textAlign = 'left'; g.textBaseline = 'middle';
    draw(g, w, h, rng);
    // 划痕
    g.strokeStyle = 'rgba(255,255,255,0.06)'; g.lineWidth = 1.5;
    for (let i = 0; i < 12; i++) { g.beginPath(); const y = rng.range(20, h - 20); g.moveTo(rng.range(0, 300), y); g.lineTo(rng.range(600, w), y + rng.range(-8, 8)); g.stroke(); }
  }, { repeat: false });
}

const CHALK = 'rgba(244,244,234,0.92)';
const CHALK_DIM = 'rgba(244,244,234,0.76)';
const CHALK_YELLOW = 'rgba(248,224,140,0.9)';
const CHALK_CYAN = 'rgba(150,220,235,0.88)';
const CHALK_PINK = 'rgba(245,170,165,0.86)';

function blackboardMath() {
  return blackboardBase('math', (g) => {
    const chalk = CHALK;
    g.fillStyle = chalk;
    g.font = `700 42px ${CN_KAI}`;
    g.fillText('《高等数学》 第一章  函数与极限', 46, 56);
    g.font = `500 30px ${CN_KAI}`;
    g.fillStyle = 'rgba(244,244,234,0.8)';
    g.fillText('一、映射与函数          二、数列的极限', 48, 118);
    g.fillText('三、函数的极限          四、无穷小与无穷大', 48, 166);
    g.fillText('lim  f(x) = A  ⇔  ∀ ε > 0,  ∃ δ > 0 …', 48, 226);
    g.font = `500 27px ${CN_KAI}`;
    g.fillStyle = 'rgba(244,244,234,0.72)';
    g.fillText('作业：P32 习题 1-3  第 2、5、8 题', 48, 300);
    // 右侧随手画：坐标轴 + 曲线
    g.strokeStyle = chalk; g.lineWidth = 3;
    g.beginPath(); g.moveTo(720, 270); g.lineTo(720, 90); g.stroke();
    g.beginPath(); g.moveTo(700, 250); g.lineTo(960, 250); g.stroke();
    g.beginPath(); g.moveTo(720, 250); g.bezierCurveTo(790, 250, 810, 110, 930, 112); g.stroke();
    g.font = `500 24px ${CN_KAI}`; g.fillText('y = f (x)', 870, 92);
  });
}

function blackboardCS() {
  return blackboardBase('cs', (g) => {
    g.fillStyle = CHALK; g.font = `700 42px ${CN_KAI}`;
    g.fillText('《数据结构与算法》 第 6 章  树与二叉树', 46, 54);
    g.font = `500 29px ${CN_KAI}`; g.fillStyle = CHALK_CYAN;
    g.fillText('一、二叉树的定义      二、先序 / 中序 / 后序遍历', 48, 108);
    g.fillStyle = CHALK_YELLOW; g.font = `500 28px ${CN_MONO}`;
    g.fillText('def inorder(node):', 56, 156);
    g.fillText('    if node:', 56, 190);
    g.fillText('        inorder(node.left)', 56, 224);
    g.fillText('        visit(node)', 56, 258);
    g.fillText('        inorder(node.right)', 56, 292);
    g.fillStyle = CHALK; g.font = `500 26px ${CN_KAI}`;
    g.fillText('时间复杂度 O(n) · 空间 O(h)', 58, 336);
    // 右侧：二叉树 + 遍历顺序
    const n = (x, y, label, col = CHALK) => {
      g.beginPath(); g.arc(x, y, 22, 0, Math.PI * 2); g.strokeStyle = col; g.lineWidth = 3; g.stroke();
      g.fillStyle = col; g.font = `600 24px ${CN_MONO}`; g.textAlign = 'center'; g.fillText(label, x, y + 1); g.textAlign = 'left';
    };
    const edge = (x1, y1, x2, y2) => { g.strokeStyle = CHALK_DIM; g.lineWidth = 2.5; g.beginPath(); g.moveTo(x1, y1 + 20); g.lineTo(x2, y2 - 20); g.stroke(); };
    edge(820, 92, 760, 168); edge(820, 92, 890, 168);
    edge(760, 168, 716, 246); edge(760, 168, 804, 246); edge(890, 168, 946, 246);
    n(820, 88, 'A', CHALK_YELLOW); n(756, 168, 'B', CHALK_CYAN); n(890, 168, 'C', CHALK_CYAN);
    n(712, 248, 'D', CHALK); n(800, 248, 'E', CHALK); n(948, 248, 'F', CHALK_PINK);
    g.fillStyle = CHALK_DIM; g.font = `500 25px ${CN_KAI}`;
    g.fillText('中序：D B E A C F', 690, 306);
    g.fillStyle = CHALK_PINK; g.font = `500 24px ${CN_KAI}`;
    g.fillText('思考：如何求树的高度？', 690, 342);
  });
}

function blackboardChem() {
  return blackboardBase('chem', (g) => {
    g.fillStyle = CHALK; g.font = `700 42px ${CN_KAI}`;
    g.fillText('《普通化学》 第 3 章  化学平衡', 46, 54);
    g.font = `500 29px ${CN_KAI}`; g.fillStyle = CHALK_CYAN;
    g.fillText('一、可逆反应      二、平衡常数 K      三、勒夏特列原理', 48, 108);
    g.fillStyle = CHALK_YELLOW; g.font = `500 30px ${CN_KAI}`;
    g.fillText('N₂(g) + 3H₂(g)  ⇌  2NH₃(g)    ΔH = −92.4 kJ·mol⁻¹', 56, 164);
    g.fillStyle = CHALK; g.fillText('K = [NH₃]² / ( [N₂] · [H₂]³ )', 56, 218);
    g.fillStyle = CHALK_DIM; g.font = `500 27px ${CN_KAI}`;
    g.fillText('升温 → 平衡向吸热方向移动；加压 → 向气体分子数减小的方向移动', 56, 272);
    g.fillText('实验：用 0.100 mol/L NaOH 滴定盐酸，记录 pH 变化曲线', 56, 318);
    // 右侧：锥形瓶 + 滴定管 + 曲线
    g.strokeStyle = CHALK_CYAN; g.lineWidth = 3;
    g.beginPath(); g.moveTo(820, 70); g.lineTo(820, 170); g.stroke();
    g.strokeRect(808, 70, 24, 100);
    g.beginPath(); g.moveTo(820, 176); g.lineTo(796, 252); g.lineTo(796, 286); g.lineTo(844, 286); g.lineTo(844, 252); g.closePath(); g.stroke();
    g.fillStyle = 'rgba(140,210,230,0.25)'; g.fill();
    g.fillStyle = CHALK_DIM; g.font = `500 22px ${CN_KAI}`; g.fillText('滴定实验', 786, 322);
    // 曲线
    g.strokeStyle = CHALK_YELLOW; g.lineWidth = 3;
    g.beginPath(); g.moveTo(890, 260); g.lineTo(890, 120); g.moveTo(886, 260); g.lineTo(1000, 260); g.stroke();
    g.beginPath(); g.moveTo(896, 244); g.bezierCurveTo(936, 240, 944, 232, 950, 186); g.bezierCurveTo(956, 142, 974, 138, 998, 136); g.stroke();
    g.fillStyle = CHALK_PINK; g.beginPath(); g.arc(950, 186, 5, 0, Math.PI * 2); g.fill();
    g.font = `500 20px ${CN_MONO}`; g.fillText('pH', 872, 124); g.fillText('V', 986, 282);
  });
}

function blackboardBio() {
  return blackboardBase('bio', (g) => {
    g.fillStyle = CHALK; g.font = `700 42px ${CN_KAI}`;
    g.fillText('《普通生物学》 第 4 章  细胞的结构与功能', 46, 54);
    g.font = `500 29px ${CN_KAI}`; g.fillStyle = CHALK_CYAN;
    g.fillText('一、细胞膜      二、细胞器      三、光合作用', 48, 108);
    g.fillStyle = CHALK_YELLOW; g.font = `500 29px ${CN_KAI}`;
    g.fillText('6CO₂ + 6H₂O  —光照/叶绿体→  C₆H₁₂O₆ + 6O₂', 56, 162);
    g.fillStyle = CHALK; g.font = `500 27px ${CN_KAI}`;
    g.fillText('• 细胞膜：磷脂双分子层，控制物质进出', 56, 218);
    g.fillText('• 线粒体：有氧呼吸的主要场所', 56, 258);
    g.fillText('• 叶绿体：光合作用的场所，含叶绿素', 56, 298);
    g.fillStyle = CHALK_PINK; g.font = `500 25px ${CN_KAI}`;
    g.fillText('观察：洋葱表皮细胞质壁分离实验', 56, 338);
    // 右侧：细胞简图
    g.strokeStyle = CHALK_CYAN; g.lineWidth = 3;
    g.beginPath(); g.ellipse(860, 190, 120, 92, 0, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = CHALK_DIM; g.lineWidth = 2.5;
    g.beginPath(); g.arc(840, 176, 36, 0, Math.PI * 2); g.stroke();          // 细胞核
    g.fillStyle = 'rgba(150,220,235,0.28)'; g.fill();
    g.fillStyle = CHALK_YELLOW;
    for (const [x, y, r] of [[760, 230, 13], [900, 242, 12], [930, 160, 11], [806, 128, 10]]) { g.beginPath(); g.ellipse(x, y, r * 1.5, r * 0.8, 0.5, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = CHALK; g.font = `500 22px ${CN_KAI}`;
    g.fillText('细胞核', 800, 152); g.fillText('叶绿体', 930, 262); g.fillText('细胞膜', 760, 112);
    g.strokeStyle = CHALK_DIM; g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(858, 152); g.lineTo(836, 168); g.moveTo(928, 252); g.lineTo(904, 238); g.moveTo(780, 118); g.lineTo(800, 132); g.stroke();
  });
}

function blackboardPhysics() {
  return blackboardBase('physics', (g) => {
    g.fillStyle = CHALK; g.font = `700 42px ${CN_KAI}`;
    g.fillText('《大学物理》 第 2 章  牛顿运动定律', 46, 54);
    g.font = `500 29px ${CN_KAI}`; g.fillStyle = CHALK_CYAN;
    g.fillText('一、牛顿三定律      二、动量守恒      三、机械能守恒', 48, 108);
    g.fillStyle = CHALK_YELLOW; g.font = `600 34px ${CN_MONO}`;
    g.fillText('F = m a', 56, 164);
    g.font = `500 29px ${CN_KAI}`;
    g.fillText('v = v₀ + a t        x = v₀ t + ½ a t²', 56, 216);
    g.fillStyle = CHALK; g.fillText('m₁v₁ + m₂v₂ = m₁v₁′ + m₂v₂′', 56, 266);
    g.fillStyle = CHALK_DIM; g.font = `500 26px ${CN_KAI}`;
    g.fillText('例题：质量为 m 的滑块沿倾角 θ 的斜面下滑，求加速度 a', 56, 316);
    g.fillStyle = CHALK_PINK; g.fillText('作业：P58 2-3、2-7', 56, 348);
    // 右侧：斜面受力图
    g.strokeStyle = CHALK; g.lineWidth = 3;
    g.beginPath(); g.moveTo(760, 300); g.lineTo(1010, 300); g.lineTo(1010, 170); g.closePath(); g.stroke();
    // 滑块
    g.save(); g.translate(900, 224); g.rotate(Math.atan2(-130, 250) * -1);
    g.strokeStyle = CHALK_YELLOW; g.lineWidth = 3; g.strokeRect(-26, -22, 52, 34); g.restore();
    // 受力箭头
    const arrow = (x1, y1, x2, y2, col) => { g.strokeStyle = col; g.lineWidth = 2.6; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); g.beginPath(); g.moveTo(x2, y2); g.lineTo(x2 - 8, y2 - 5); g.lineTo(x2 - 8, y2 + 5); g.closePath(); g.fillStyle = col; g.fill(); };
    arrow(900, 214, 900, 120, CHALK_CYAN); arrow(900, 214, 900, 296, CHALK_PINK); arrow(900, 214, 980, 214, CHALK_YELLOW);
    g.font = `500 22px ${CN_MONO}`; g.fillStyle = CHALK_CYAN; g.fillText('N', 908, 126);
    g.fillStyle = CHALK_PINK; g.fillText('mg', 908, 290); g.fillStyle = CHALK_YELLOW; g.fillText('f', 984, 208);
    g.fillStyle = CHALK; g.font = `500 22px ${CN_KAI}`; g.fillText('θ', 986, 292);
  });
}

function blackboard(subject = 'math') {
  switch (subject) {
    case 'cs': return blackboardCS();
    case 'chem': return blackboardChem();
    case 'bio': return blackboardBio();
    case 'physics': return blackboardPhysics();
    default: return blackboardMath();
  }
}

/* ---------------------------------------------------------------- 展板 / 海报 / 屏幕 */
function board(title, rows, opts = {}) {
  const W = 1024, H = 640;
  return tex(W, H, (g) => {
    const bg = opts.bg || '#16332c', gold = opts.gold || '#e2bd76', cream = '#f0e7d2';
    const gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, bg); gr.addColorStop(1, opts.bg2 || '#0f241f');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.strokeStyle = gold; g.lineWidth = 6; g.strokeRect(18, 18, W - 36, H - 36);
    g.strokeStyle = 'rgba(226,189,118,0.4)'; g.lineWidth = 2; g.strokeRect(30, 30, W - 60, H - 60);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = gold; g.font = `700 66px ${CN_SERIF}`;
    g.fillText(title, W / 2, 104);
    if (opts.sub) { g.fillStyle = 'rgba(240,231,210,0.66)'; g.font = `500 26px ${CN_SANS}`; g.fillText(opts.sub, W / 2, 158); }
    g.strokeStyle = 'rgba(226,189,118,0.5)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(120, 188); g.lineTo(W - 120, 188); g.stroke();
    const top = 226, step = Math.min(66, (H - top - 60) / rows.length);
    rows.forEach((r, i) => {
      const y = top + i * step + step * 0.3;
      g.textAlign = 'left'; g.font = `700 34px ${CN_SANS}`; g.fillStyle = opts.rowColor || cream;
      g.fillText(r[0], 76, y);
      g.textAlign = 'right'; g.font = `500 30px ${CN_SANS}`; g.fillStyle = gold;
      g.fillText(r[1], W - 76, y);
      g.strokeStyle = 'rgba(226,189,118,0.22)'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(70, y + step * 0.42); g.lineTo(W - 70, y + step * 0.42); g.stroke();
    });
    if (opts.foot) { g.textAlign = 'center'; g.font = `500 24px ${CN_SANS}`; g.fillStyle = 'rgba(240,231,210,0.55)'; g.fillText(opts.foot, W / 2, H - 56); }
  }, { repeat: false });
}

function screen() {
  const W = 1024, H = 576;
  return tex(W, H, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, '#0c1d33'); gr.addColorStop(1, '#12304f');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.fillStyle = '#e9c67e'; g.font = `700 46px ${CN_SERIF}`; g.textAlign = 'left'; g.textBaseline = 'middle';
    g.fillText('丹青楼 · 教室实时状态', 44, 56);
    g.textAlign = 'right'; g.font = `600 36px ${CN_SANS}`; g.fillStyle = '#f0e7d2'; g.fillText('15:40', W - 44, 56);
    g.strokeStyle = 'rgba(233,198,126,0.45)'; g.lineWidth = 2; g.beginPath(); g.moveTo(40, 96); g.lineTo(W - 40, 96); g.stroke();
    const rooms = [
      ['101', '空闲'], ['102', '上课中'], ['103', '空闲'], ['105', '上课中'],
      ['106', '空闲'], ['107', '空闲'], ['108', '上课中'], ['109', '空闲'],
      ['201', '上课中'], ['202', '空闲'], ['203', '上课中'], ['205', '空闲'],
    ];
    const cw = 222, ch = 128, gx = 44, gy = 120;
    rooms.forEach((r, i) => {
      const col = i % 4, row = Math.floor(i / 4);
      const x = gx + col * (cw + 14), y = gy + row * (ch + 14);
      const free = r[1] === '空闲';
      g.fillStyle = free ? 'rgba(46,110,84,0.55)' : 'rgba(120,72,34,0.55)';
      roundRect(g, x, y, cw, ch, 12); g.fill();
      g.strokeStyle = free ? 'rgba(120,220,160,0.55)' : 'rgba(240,180,110,0.55)'; g.lineWidth = 2; g.stroke();
      g.textAlign = 'left'; g.fillStyle = '#f4eedf'; g.font = `700 46px ${CN_SANS}`; g.fillText(r[0], x + 20, y + 46);
      g.font = `600 26px ${CN_SANS}`; g.fillStyle = free ? '#86e2ac' : '#f3b56a'; g.fillText(r[1], x + 20, y + 96);
      g.beginPath(); g.arc(x + cw - 30, y + 34, 9, 0, Math.PI * 2); g.fillStyle = free ? '#6fe29c' : '#f0a85a'; g.fill();
    });
    g.textAlign = 'left'; g.font = `500 22px ${CN_SANS}`; g.fillStyle = 'rgba(240,231,210,0.62)';
    g.fillText('没课的空教室可供同学自习 · 请保持安静', 46, H - 34);
  }, { repeat: false });
}

function poster(title, sub, body, opts = {}) {
  const W = 620, H = 900;
  return tex(W, H, (g) => {
    const paper = opts.paper || '#f1e9d8', ink = opts.ink || '#2b2a26', band = opts.band || '#1f4036', accent = opts.accent || '#c9a050';
    g.fillStyle = paper; g.fillRect(0, 0, W, H);
    // 纸纹
    const rng = makeRng('poster-' + title);
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(120,100,70,${rng.range(0.02, 0.05)})`; g.fillRect(rng.range(0, W), rng.range(0, H), rng.range(40, 160), 1.5); }
    g.fillStyle = band; g.fillRect(0, 0, W, 196);
    g.fillStyle = accent; g.fillRect(0, 196, W, 10);
    g.textAlign = 'left'; g.textBaseline = 'middle';
    g.fillStyle = opts.titleColor || '#f0d9a6'; g.font = `700 78px ${CN_SERIF}`;
    g.fillText(title, 44, 84);
    if (sub) { g.font = `500 30px ${CN_SANS}`; g.fillStyle = 'rgba(240,225,195,0.82)'; g.fillText(sub, 46, 152); }
    // 正文
    g.fillStyle = ink; g.font = `500 31px ${CN_SANS}`;
    let y = 268;
    for (const para of body) {
      if (para.startsWith('#')) { g.font = `700 36px ${CN_SERIF}`; g.fillStyle = opts.accentDark || '#8a3b2a'; g.fillText(para.slice(1), 46, y); y += 54; g.fillStyle = ink; g.font = `500 31px ${CN_SANS}`; continue; }
      const n = wrapText(g, para, 46, y, W - 92, 50, 8);
      y += n * 50 + 16;
    }
    // 印章
    g.save(); g.translate(W - 96, H - 96); g.rotate(-0.08);
    g.fillStyle = '#b43b2c'; roundRect(g, -40, -40, 80, 80, 8); g.fill();
    g.fillStyle = '#f6ead4'; g.font = `700 30px ${CN_SERIF}`; g.textAlign = 'center';
    g.fillText('东', 0, -13); g.fillText('林', 0, 19);
    g.restore();
    g.strokeStyle = 'rgba(60,45,25,0.35)'; g.lineWidth = 3; g.strokeRect(14, 14, W - 28, H - 28);
  }, { repeat: false });
}

function emblem() {
  return tex(512, 512, (g, w) => {
    const c = w / 2;
    g.clearRect(0, 0, w, w);
    g.beginPath(); g.arc(c, c, 248, 0, Math.PI * 2); g.fillStyle = '#1f3b33'; g.fill();
    g.lineWidth = 14; g.strokeStyle = '#c9a050'; g.stroke();
    g.beginPath(); g.arc(c, c, 206, 0, Math.PI * 2); g.lineWidth = 3; g.strokeStyle = 'rgba(201,160,80,0.6)'; g.stroke();
    arcText(g, '东北林业大学', c, c, 226, -Math.PI / 2, 0.62, `700 40px ${CN_SERIF}`, '#e9c67e');
    arcText(g, '1952', c, c, 226, Math.PI / 2, 0.22, `700 34px ${CN_SANS}`, '#e9c67e', true);
    // 树
    g.fillStyle = '#c9a050';
    const tree = (x, y, s) => { g.beginPath(); g.moveTo(x, y - 110 * s); g.lineTo(x + 62 * s, y); g.lineTo(x - 62 * s, y); g.closePath(); g.fill(); };
    tree(c, c + 86, 1.0); tree(c, c + 40, 0.78);
    g.fillRect(c - 10, c + 84, 20, 34);
    g.fillStyle = '#1f3b33';
    g.beginPath(); g.moveTo(c, c + 40); g.lineTo(c + 24, c + 86); g.lineTo(c - 24, c + 86); g.closePath(); g.fill();
    g.fillStyle = '#e9c67e'; g.beginPath(); g.arc(c, c + 78, 6, 0, Math.PI * 2); g.fill();
  }, { repeat: false });
}

/* ---------------------------------------------------------------- 窗外景色 / 博物馆画面 */
function windowView() {
  return tex(512, 512, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#a9cdf0'); sky.addColorStop(0.55, '#d6e6f2'); sky.addColorStop(1, '#eef2e8');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    // 云
    const rng = makeRng('window-view');
    g.fillStyle = 'rgba(255,255,255,0.55)';
    for (let i = 0; i < 5; i++) { const x = rng.range(40, w - 40), y = rng.range(40, 190); for (let k = 0; k < 5; k++) { g.beginPath(); g.ellipse(x + rng.range(-50, 50), y + rng.range(-12, 12), rng.range(30, 58), rng.range(14, 24), 0, 0, Math.PI * 2); g.fill(); } }
    // 远处树冠（柔化）
    const blobs = (cx, cy, count, spread, cols, rMin, rMax) => {
      for (let i = 0; i < count; i++) {
        const x = cx + rng.range(-spread, spread), y = cy + rng.range(-spread * 0.45, spread * 0.45);
        const r = rng.range(rMin, rMax);
        const gr = g.createRadialGradient(x, y, r * 0.2, x, y, r);
        const col = cols[rng.int(0, cols.length - 1)];
        gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      }
    };
    blobs(90, 360, 26, 120, ['rgba(104,132,74,0.95)', 'rgba(126,150,84,0.9)', 'rgba(84,112,66,0.95)'], 40, 90);
    blobs(420, 380, 24, 120, ['rgba(206,150,62,0.92)', 'rgba(190,112,48,0.9)', 'rgba(120,144,78,0.92)', 'rgba(214,170,80,0.9)'], 40, 92);
    blobs(250, 420, 18, 160, ['rgba(96,126,70,0.92)', 'rgba(150,140,72,0.88)', 'rgba(176,110,52,0.86)'], 36, 80);
    // 树干
    g.strokeStyle = 'rgba(70,56,44,0.75)'; g.lineCap = 'round';
    for (const [x, lw] of [[110, 12], [150, 8], [390, 14], [440, 9]]) { g.lineWidth = lw; g.beginPath(); g.moveTo(x, 330); g.lineTo(x + (x % 20) - 10, 470); g.stroke(); }
    // 草地
    const gr2 = g.createLinearGradient(0, 440, 0, h);
    gr2.addColorStop(0, 'rgba(122,142,88,0.95)'); gr2.addColorStop(1, '#8ea06c');
    g.fillStyle = gr2; g.fillRect(0, 446, w, h - 446);
    // 柔光
    g.fillStyle = 'rgba(255,246,220,0.18)'; g.fillRect(0, 0, w, h);
  }, { repeat: false });
}

function fishFossil() {
  return tex(1024, 640, (g, w, h) => {
    const rng = makeRng('fish-fossil');
    g.fillStyle = '#cdb994'; g.fillRect(0, 0, w, h);
    // 岩层
    for (let i = 0; i < 22; i++) {
      const y = rng.range(0, h), th = rng.range(8, 44);
      g.fillStyle = rng.chance(0.5) ? `rgba(110,86,58,${rng.range(0.06, 0.2)})` : `rgba(244,232,206,${rng.range(0.06, 0.18)})`;
      g.beginPath(); g.moveTo(0, y);
      for (let x = 0; x <= w; x += 64) g.lineTo(x, y + Math.sin(x * 0.01 + i) * 10 + rng.range(-4, 4));
      g.lineTo(w, y + th); g.lineTo(0, y + th); g.closePath(); g.fill();
    }
    // 裂纹
    g.strokeStyle = 'rgba(70,52,32,0.35)'; g.lineWidth = 2;
    for (let i = 0; i < 9; i++) { let x = rng.range(0, w), y = rng.range(0, h); g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += rng.range(-60, 60); y += rng.range(-30, 50); g.lineTo(x, y); } g.stroke(); }
    // 鱼
    const fish = (cx, cy, len, ang, alpha) => {
      g.save(); g.translate(cx, cy); g.rotate(ang); g.globalAlpha = alpha;
      g.fillStyle = '#4a3a26';
      g.beginPath(); g.ellipse(0, 0, len * 0.5, len * 0.17, 0, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.moveTo(-len * 0.44, 0); g.lineTo(-len * 0.72, -len * 0.17); g.lineTo(-len * 0.66, 0); g.lineTo(-len * 0.72, len * 0.17); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(len * 0.05, -len * 0.14); g.lineTo(len * 0.2, -len * 0.27); g.lineTo(len * 0.22, -len * 0.1); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(len * 0.02, len * 0.14); g.lineTo(len * 0.16, len * 0.26); g.lineTo(len * 0.2, len * 0.1); g.closePath(); g.fill();
      g.fillStyle = '#d8c6a2'; g.beginPath(); g.arc(len * 0.32, -len * 0.03, len * 0.035, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(30,22,12,0.55)'; g.lineWidth = len * 0.02;
      for (let k = -3; k <= 3; k++) { g.beginPath(); g.moveTo(k * len * 0.08, -len * 0.14); g.quadraticCurveTo(k * len * 0.08 + len * 0.03, 0, k * len * 0.08, len * 0.14); g.stroke(); }
      g.restore();
    };
    fish(420, 300, 430, -0.16, 0.9);
    fish(690, 420, 250, 0.22, 0.82);
    fish(250, 470, 190, 0.3, 0.78);
    // 高光
    const gl = g.createLinearGradient(0, 0, w, h);
    gl.addColorStop(0, 'rgba(255,250,235,0.12)'); gl.addColorStop(0.5, 'rgba(255,250,235,0)'); gl.addColorStop(1, 'rgba(0,0,0,0.18)');
    g.fillStyle = gl; g.fillRect(0, 0, w, h);
  }, { repeat: false });
}

function forestBackdrop(mode) {
  const W = 1024, H = 640;
  return tex(W, H, (g) => {
    const rng = makeRng('backdrop-' + mode);
    if (mode === 'tiger') {
      const sky = g.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#f6d08e'); sky.addColorStop(0.5, '#e9a45e'); sky.addColorStop(1, '#8f6a48');
      g.fillStyle = sky; g.fillRect(0, 0, W, H);
      // 远山
      g.fillStyle = 'rgba(120,96,74,0.55)';
      g.beginPath(); g.moveTo(0, 400); for (let x = 0; x <= W; x += 64) g.lineTo(x, 380 - Math.sin(x * 0.006) * 50 - rng.range(0, 18)); g.lineTo(W, H); g.lineTo(0, H); g.fill();
      // 远树
      for (let i = 0; i < 46; i++) { const x = rng.range(0, W), y = rng.range(330, 420), r = rng.range(24, 54); g.fillStyle = `rgba(${rng.int(70, 96)},${rng.int(82, 100)},${rng.int(54, 70)},0.75)`; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
      // 近景树干
      for (let i = 0; i < 9; i++) { const x = rng.range(30, W - 30), lw = rng.range(14, 40); g.fillStyle = 'rgba(52,38,28,0.85)'; g.fillRect(x, 0, lw, H); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x + lw * 0.6, 0, lw * 0.4, H); }
      // 地面
      const gr = g.createLinearGradient(0, 470, 0, H);
      gr.addColorStop(0, '#6f5a3c'); gr.addColorStop(1, '#4a3a28');
      g.fillStyle = gr; g.fillRect(0, 480, W, H - 480);
      for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(${rng.int(110, 150)},${rng.int(84, 110)},${rng.int(40, 60)},0.4)`; g.fillRect(rng.range(0, W), rng.range(486, H), rng.range(8, 26), 3); }
      // 光晕
      const rg = g.createRadialGradient(W * 0.55, 240, 20, W * 0.55, 240, 420);
      rg.addColorStop(0, 'rgba(255,236,190,0.55)'); rg.addColorStop(1, 'rgba(255,236,190,0)');
      g.fillStyle = rg; g.fillRect(0, 0, W, H);
    } else {
      // 竹林
      const bg = g.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#e6efd2'); bg.addColorStop(0.6, '#b9d09a'); bg.addColorStop(1, '#7f9a62');
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 40; i++) {
        const x = rng.range(0, W), lw = rng.range(7, 20), col = `rgba(${rng.int(70, 120)},${rng.int(120, 160)},${rng.int(60, 90)},${rng.range(0.35, 0.85)})`;
        g.fillStyle = col; g.fillRect(x, 0, lw, H);
        g.fillStyle = 'rgba(240,250,220,0.25)'; g.fillRect(x, 0, lw * 0.25, H);
        g.fillStyle = 'rgba(40,70,40,0.35)';
        for (let y = 30; y < H; y += rng.range(70, 110)) g.fillRect(x - 2, y, lw + 4, 4);
      }
      // 竹叶
      for (let i = 0; i < 220; i++) {
        const x = rng.range(0, W), y = rng.range(0, H * 0.8), a = rng.range(-0.9, 0.9), l = rng.range(26, 54);
        g.save(); g.translate(x, y); g.rotate(a);
        g.fillStyle = `rgba(${rng.int(64, 110)},${rng.int(120, 160)},${rng.int(58, 86)},${rng.range(0.45, 0.85)})`;
        g.beginPath(); g.ellipse(0, 0, l, l * 0.16, 0, 0, Math.PI * 2); g.fill(); g.restore();
      }
      // 柔光
      const rg = g.createRadialGradient(W * 0.5, 180, 20, W * 0.5, 180, 460);
      rg.addColorStop(0, 'rgba(255,255,235,0.6)'); rg.addColorStop(1, 'rgba(255,255,235,0)');
      g.fillStyle = rg; g.fillRect(0, 0, W, H);
      g.fillStyle = 'rgba(110,132,84,0.9)'; g.fillRect(0, H - 70, W, 70);
    }
  }, { repeat: false });
}

function petrifiedWood() {
  return tex(512, 256, (g, w, h) => {
    const rng = makeRng('petrified-wood');
    const cols = ['#7a5a3a', '#9a7a55', '#5c4630', '#b08a5a', '#6e6154', '#8f6a45', '#a8825a', '#54402c'];
    g.fillStyle = '#7a5a3a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      const x = rng.range(0, w), lw = rng.range(3, 22);
      g.fillStyle = cols[rng.int(0, cols.length - 1)]; g.globalAlpha = rng.range(0.35, 0.8);
      g.beginPath(); g.moveTo(x, 0);
      g.bezierCurveTo(x + rng.range(-10, 10), h * 0.3, x + rng.range(-10, 10), h * 0.7, x + rng.range(-6, 6), h);
      g.lineTo(x + lw, h); g.bezierCurveTo(x + lw + rng.range(-10, 10), h * 0.7, x + lw + rng.range(-10, 10), h * 0.3, x + lw, 0);
      g.closePath(); g.fill();
    }
    g.globalAlpha = 1;
    // 裂纹
    g.strokeStyle = 'rgba(30,20,10,0.5)'; g.lineWidth = 2;
    for (let i = 0; i < 14; i++) { const x = rng.range(0, w); g.beginPath(); g.moveTo(x, rng.range(0, 40)); g.lineTo(x + rng.range(-8, 8), rng.range(80, 250)); g.stroke(); }
  }, { repeat: true });
}

function treeRings() {
  return tex(512, 512, (g, w) => {
    const c = w / 2, rng = makeRng('tree-rings');
    g.fillStyle = '#c49a64'; g.fillRect(0, 0, w, w);
    for (let r = 246; r > 4; r -= rng.range(9, 20)) {
      g.beginPath();
      for (let a = 0; a <= 64; a++) {
        const th = (a / 64) * Math.PI * 2;
        const rr = r + Math.sin(th * 3 + r) * 2.4 + rng.range(-1.2, 1.2);
        const x = c + Math.cos(th) * rr, y = c + Math.sin(th) * rr;
        if (a === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.closePath(); g.strokeStyle = `rgba(92,60,30,${rng.range(0.3, 0.6)})`; g.lineWidth = rng.range(1.4, 3.2); g.stroke();
    }
    // 放射裂纹
    for (let i = 0; i < 4; i++) { const a = rng.range(0, Math.PI * 2); g.strokeStyle = 'rgba(60,36,16,0.55)'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(c + Math.cos(a) * 30, c + Math.sin(a) * 30); g.lineTo(c + Math.cos(a + 0.04) * 240, c + Math.sin(a + 0.04) * 240); g.stroke(); }
  }, { repeat: false });
}

function introWall() {
  return tex(1024, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, h);
    gr.addColorStop(0, '#12261f'); gr.addColorStop(1, '#1f3d31');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const rng = makeRng('intro-wall');
    // 叶影
    for (let i = 0; i < 30; i++) {
      const x = rng.range(0, w), y = rng.range(0, h), l = rng.range(40, 120), a = rng.range(0, Math.PI);
      g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = `rgba(160,200,140,${rng.range(0.03, 0.08)})`;
      g.beginPath(); g.ellipse(0, 0, l, l * 0.28, 0, 0, Math.PI * 2); g.fill(); g.restore();
    }
    g.textAlign = 'left'; g.textBaseline = 'middle';
    g.fillStyle = '#e9c67e'; g.font = `700 92px ${CN_SERIF}`; g.fillText('走进森林', 70, 132);
    g.fillStyle = 'rgba(240,231,210,0.85)'; g.font = `500 34px ${CN_SANS}`; g.fillText('森林与自然界 · 森林与人类 · 生态文明', 74, 214);
    g.strokeStyle = 'rgba(233,198,126,0.55)'; g.lineWidth = 3; g.beginPath(); g.moveTo(74, 250); g.lineTo(560, 250); g.stroke();
    g.fillStyle = 'rgba(240,231,210,0.75)'; g.font = `500 29px ${CN_SANS}`;
    g.fillText('一亿年的绿色史诗，从一棵树开始。', 74, 304);
    g.fillText('从硅化木到华南虎，从红松到巨龙竹，', 74, 352);
    g.fillText('在这里，走过一片森林的起源、演替与未来。', 74, 400);
    g.fillStyle = 'rgba(233,198,126,0.8)'; g.font = `600 24px ${CN_SANS}`; g.fillText('中国（哈尔滨）森林博物馆 · 序厅', 74, 462);
  }, { repeat: false });
}

function menuBoard(title, items, accent = '#a8332a') {
  const W = 900, H = 320;
  return tex(W, H, (g) => {
    g.fillStyle = '#2a1712'; g.fillRect(0, 0, W, H);
    g.fillStyle = accent; g.fillRect(0, 0, W, 74);
    g.fillStyle = '#ffe6a8'; g.font = `700 46px ${CN_KAI}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(title, W / 2, 39);
    g.font = `600 30px ${CN_SANS}`;
    const colW = (W - 70) / 2;
    items.forEach((it, i) => {
      const col = i % 2, row = Math.floor(i / 2);
      const x = 40 + col * (colW + 10), y = 118 + row * 56;
      g.textAlign = 'left'; g.fillStyle = '#f4e8d2'; g.fillText(it[0], x, y);
      g.textAlign = 'right'; g.fillStyle = '#f0c06a'; g.fillText(it[1], x + colW - 10, y);
      g.strokeStyle = 'rgba(240,220,180,0.16)'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(x, y + 26); g.lineTo(x + colW - 10, y + 26); g.stroke();
    });
  }, { repeat: false });
}

/* ---------------------------------------------------------------- 元素周期表 / 课件幻灯片 */
function periodicTable() {
  const W = 1024, H = 640;
  return tex(W, H, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, '#10253a'); gr.addColorStop(1, '#0b1a29');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.textAlign = 'left'; g.textBaseline = 'middle';
    g.fillStyle = '#e9c67e'; g.font = `700 40px ${CN_SERIF}`;
    g.fillText('元素周期表', 44, 52);
    g.fillStyle = 'rgba(240,231,210,0.6)'; g.font = `500 22px ${CN_SANS}`;
    g.fillText('Periodic Table of the Elements', 250, 56);
    g.textAlign = 'right'; g.fillStyle = 'rgba(240,231,210,0.5)'; g.font = `500 20px ${CN_SANS}`;
    g.fillText('丹青楼 · 203 化学教室', W - 44, 56);
    g.strokeStyle = 'rgba(233,198,126,0.45)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(40, 86); g.lineTo(W - 40, 86); g.stroke();

    const rows = [
      ['H', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', 'He'],
      ['Li', 'Be', '', '', '', '', '', '', '', '', '', '', 'B', 'C', 'N', 'O', 'F', 'Ne'],
      ['Na', 'Mg', '', '', '', '', '', '', '', '', '', '', 'Al', 'Si', 'P', 'S', 'Cl', 'Ar'],
      ['K', 'Ca', 'Sc', 'Ti', 'V', 'Cr', 'Mn', 'Fe', 'Co', 'Ni', 'Cu', 'Zn', 'Ga', 'Ge', 'As', 'Se', 'Br', 'Kr'],
      ['Rb', 'Sr', 'Y', 'Zr', 'Nb', 'Mo', 'Tc', 'Ru', 'Rh', 'Pd', 'Ag', 'Cd', 'In', 'Sn', 'Sb', 'Te', 'I', 'Xe'],
      ['Cs', 'Ba', 'La', 'Hf', 'Ta', 'W', 'Re', 'Os', 'Ir', 'Pt', 'Au', 'Hg', 'Tl', 'Pb', 'Bi', 'Po', 'At', 'Rn'],
      ['Fr', 'Ra', 'Ac', 'Rf', 'Db', 'Sg', 'Bh', 'Hs', 'Mt', 'Ds', 'Rg', 'Cn', 'Nh', 'Fl', 'Mc', 'Lv', 'Ts', 'Og'],
    ];
    const cols = ['#c9846a', '#d9a06a', '#d98a8a', '#b98fc0', '#8fa8d8', '#7fc4a0', '#6fb7c9'];
    const x0 = 44, y0 = 104, cw = (W - 88) / 18, ch = 60, gap = 4;
    g.textAlign = 'center';
    rows.forEach((row, r) => {
      row.forEach((sym, c) => {
        if (!sym) return;
        const x = x0 + c * cw, y = y0 + r * (ch + gap);
        const col = r === 0 ? '#7fc4a0' : r === 1 ? (c < 2 ? '#d9a06a' : c > 11 ? '#7fc4a0' : '#d98a8a')
          : r === 2 ? (c < 2 ? '#d9a06a' : c > 11 ? '#7fc4a0' : '#d98a8a')
          : c < 2 ? '#c9846a' : c < 12 ? '#d98a8a' : c > 12 ? '#7fc4a0' : '#d9a06a';
        g.fillStyle = col; g.globalAlpha = 0.82;
        roundRect(g, x + 1.5, y, cw - gap, ch, 5); g.fill();
        g.globalAlpha = 1;
        g.fillStyle = '#14202c';
        g.font = `700 ${sym.length > 1 ? 19 : 22}px ${CN_SANS}`;
        g.fillText(sym, x + cw / 2, y + ch / 2 + 1);
      });
    });
    // 镧系 / 锕系占位
    g.fillStyle = 'rgba(240,231,210,0.55)'; g.font = `500 18px ${CN_SANS}`; g.textAlign = 'left';
    g.fillText('La* 镧系：La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu', 44, H - 86);
    g.fillText('Ac* 锕系：Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr', 44, H - 60);
    g.fillStyle = '#e9c67e'; g.font = `600 22px ${CN_SANS}`;
    g.fillText('口诀：氢氦锂铍硼，碳氮氧氟氖，钠镁铝硅磷，硫氯氩钾钙', 44, H - 26);
    void cols;
  }, { repeat: false });
}

function slideTex(title, sub, lines) {
  const W = 1024, H = 576;
  return tex(W, H, (g) => {
    const gr = g.createLinearGradient(0, 0, W, H);
    gr.addColorStop(0, '#0d2340'); gr.addColorStop(0.6, '#14365c'); gr.addColorStop(1, '#0a1a2e');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    // 顶部金色竖条 + 标题
    g.fillStyle = '#e2bd76'; g.fillRect(64, 56, 8, 96);
    g.textAlign = 'left'; g.textBaseline = 'middle';
    g.fillStyle = '#f4eedf'; g.font = `700 50px ${CN_SERIF}`;
    g.fillText(title, 92, 84);
    if (sub) { g.fillStyle = 'rgba(233,198,126,0.85)'; g.font = `500 24px ${CN_SANS}`; g.fillText(sub, 94, 136); }
    g.strokeStyle = 'rgba(233,198,126,0.35)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(64, 178); g.lineTo(W - 64, 178); g.stroke();
    // 正文
    let y = 240;
    for (const raw of lines) {
      const hi = raw.startsWith('!');
      const text = hi ? raw.slice(1) : raw;
      if (hi) {
        g.fillStyle = 'rgba(233,198,126,0.14)';
        roundRect(g, 64, y - 28, W - 128, 56, 10); g.fill();
      }
      g.fillStyle = hi ? '#f3cf86' : '#e6eef8';
      g.font = `${hi ? '700' : '500'} 34px ${CN_SANS}`;
      g.fillText(text, 88, y);
      y += 68;
    }
    // 页脚
    g.fillStyle = 'rgba(240,231,210,0.4)'; g.font = `500 20px ${CN_SANS}`;
    g.fillText('东北林业大学 · 大学物理', 64, H - 36);
    g.textAlign = 'right'; g.fillText('2026 秋季学期', W - 64, H - 36);
  }, { repeat: false });
}

/* ---------------------------------------------------------------- 对外接口 */
export function getInteriorTextures() {
  if (T.ready) return T;
  T.ready = true;
  T.terrazzo = terrazzo();
  T.stoneTile = stoneTile();
  T.woodFloor = woodFloor();
  T.darkStone = darkStone();
  T.tileWhite = tileWhite();
  T.medallion = medallion();
  T.bookshelf = bookshelf();
  T.blackboard = blackboard('math');
  T.blackboards = { math: T.blackboard, cs: blackboard('cs'), chem: blackboard('chem'), bio: blackboard('bio'), physics: blackboard('physics') };
  T.periodicTable = periodicTable();
  T.slidePhysics = slideTex('大学物理 · 牛顿运动定律', '第 2 章 · 力学', [
    '• 牛顿第二定律：F = m a',
    '• 匀变速直线运动：v = v₀ + a t',
    '• 动量守恒：m₁v₁ + m₂v₂ = 常量',
    '!例：斜面滑块 a = g (sinθ − μ cosθ)',
    '实验：斜面小车 + 打点计时器',
  ]);
  T.screen = screen();
  T.emblem = emblem();
  T.windowView = windowView();
  T.fishFossil = fishFossil();
  T.tiger = forestBackdrop('tiger');
  T.panda = forestBackdrop('panda');
  T.petrifiedWood = petrifiedWood();
  T.treeRings = treeRings();
  T.introWall = introWall();
  T.board = (title, rows, opts) => board(title, rows, opts);
  T.poster = (title, sub, body, opts) => poster(title, sub, body, opts);
  T.menu = (title, items, accent) => menuBoard(title, items, accent);
  T.plate = (lines, opts) => makePlate(lines, opts);
  return T;
}

/** 释放时把每张贴图的 repeat 复位（面板与地砖共用时不需要，各自独立材质） */
export function cloneRepeat(tex, rx, ry) {
  const t = tex.clone();
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.needsUpdate = true;
  return t;
}
