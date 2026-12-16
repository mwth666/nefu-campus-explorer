// 用 playwright-core + 本机 Chrome 跑一遍游戏并截图（开发自测用）
// 用法: node scripts/shot.mjs [url] [scenario]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const url = process.argv[2] || 'http://127.0.0.1:5173/';
const scenario = process.argv[3] || 'basic';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const outDir = path.resolve('shots');
fs.mkdirSync(outDir, { recursive: true });

const gl = process.env.SHOT_GL || 'd3d11';
const args = [
  '--ignore-gpu-blocklist', '--enable-gpu', `--use-angle=${gl}`, '--enable-unsafe-swiftshader',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--autoplay-policy=no-user-gesture-required',
];

const browser = await chromium.launch({ executablePath: CHROME, headless: true, args });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const logs = [];
page.on('console', (m) => {
  const t = m.type();
  const text = m.text();
  if (t === 'error' || t === 'warning') logs.push(`[${t}] ${text}`);
  if (process.env.SHOT_VERBOSE) console.log(`[console.${t}] ${text}`);
});
page.on('pageerror', (e) => { logs.push(`[pageerror] ${e.message}\n${e.stack || ''}`); console.log('[pageerror]', e.message); });
page.on('requestfailed', (r) => { if (!r.url().includes('favicon')) console.log('[requestfailed]', r.url(), r.failure()?.errorText); });

const t0 = Date.now();
await page.goto(url, { waitUntil: 'domcontentloaded' });
try {
  await page.waitForFunction(() => window.__game && window.__game.state === 'title', null, { timeout: 180000 });
} catch (e) {
  console.log('TIMEOUT waiting for title. load-step =', await page.evaluate(() => document.getElementById('load-step')?.textContent));
  await page.screenshot({ path: path.join(outDir, 'fail.png') });
  console.log(logs.join('\n'));
  await browser.close();
  process.exit(1);
}
console.log('boot ms:', Date.now() - t0);
await page.waitForTimeout(1200);

const shot = async (name) => {
  await page.screenshot({ path: path.join(outDir, name + '.png') });
  console.log('shot', name);
};
const info = await page.evaluate(() => {
  const g = window.__game;
  const gl = g.renderer.getContext();
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  return {
    gpu: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'n/a',
    trees: g.veg ? g.veg.treeStats : null,
    calls: g.renderer.info.render.calls,
    tris: g.renderer.info.render.triangles,
    geos: g.renderer.info.memory.geometries,
    tex: g.renderer.info.memory.textures,
    zone: document.getElementById('zone-name')?.textContent,
  };
});
console.log('info', JSON.stringify(info));

await shot('01-title');

// 进入游戏
await page.click('#btn-start');
await page.waitForTimeout(3500);
await shot('02-start-third');
console.log('state after start:', await page.evaluate(() => window.__game.state));
console.log('fps-estimate:', await page.evaluate(() => new Promise((res) => {
  let n = 0; const t = performance.now();
  const tick = () => { n++; if (performance.now() - t > 2000) res(n / 2); else requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
})));

if (scenario !== 'basic') {
  const mod = await import(`./${scenario}.mjs`);
  await mod.run({ page, shot, outDir });
}

console.log('--- console issues ---');
console.log(logs.slice(0, 40).join('\n') || '(none)');
await browser.close();
