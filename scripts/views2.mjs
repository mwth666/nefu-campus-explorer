export async function run({ page, shot }) {
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const CLOCKS = [
    { label: '午后', clock: '15:40', weather: '晴 · 16°C' },
    { label: '黄昏', clock: '17:35', weather: '晴 · 9°C' },
    { label: '夜晚', clock: '21:10', weather: '晴 · 4°C' },
  ];
  const view = async (name, o) => {
    await ev((o) => {
      const g = window.__game;
      if (o.time !== undefined) { g.time.setPreset(o.time, true); g.save.timeIndex = o.time; g.hud.setClock(o.clock); }
      if (g.firstPerson !== !!o.fp) g.setView(!!o.fp);
      g.debugTeleport(o.x, o.y, null, o.camYaw ?? 0);
      g.camPitch = o.pitch ?? 0.15; g.zoom = o.zoom ?? 6; g.zoomCur = o.zoom ?? 6; g.camDistCur = o.zoom ?? 6;
      if (o.yaw !== undefined) g.yaw = o.yaw;
    }, { ...o, clock: o.time !== undefined ? CLOCKS[o.time] : undefined });
    await page.waitForTimeout(o.wait ?? 900);
    await shot(name);
    console.log('[view]', name, JSON.stringify(await ev(() => ({ px: +window.__game.px.toFixed(1), py: +window.__game.py.toFixed(1) }))));
  };
  await view('60-gate-close', { x: -22, y: 106, camYaw: 0.0, yaw: 0, pitch: -0.12, zoom: 8, time: 0 });
  await view('61-museum-ese', { x: -522.7, y: -623.3, camYaw: 1.038, yaw: 1.038, pitch: 0.06, zoom: 10, time: 0 });
  await view('62-museum-wnw', { x: -634.7, y: -557.1, camYaw: -2.103, yaw: -2.103, pitch: 0.06, zoom: 10, time: 0 });
  await view('63-canteen-sw', { x: -0.438 * 0 + 184.1 - 0.438 * 55, y: -177.2 - 0.899 * 55, camYaw: -0.453, yaw: -0.453, pitch: 0.08, zoom: 10, time: 0 });
  await view('64-canteen-ne', { x: 184.1 + 0.438 * 55, y: -177.2 + 0.899 * 55, camYaw: 2.689, yaw: 2.689, pitch: 0.08, zoom: 10, time: 0 });
  await view('65-jinxiu-ese', { x: -246.3 + 0.902 * 42, y: 105.2 - 0.431 * 42, camYaw: 1.125, yaw: 1.125, pitch: 0.08, zoom: 10, time: 0 });
  await view('66-jinxiu-wnw', { x: -246.3 - 0.902 * 46, y: 105.2 + 0.431 * 46, camYaw: -2.017, yaw: -2.017, pitch: 0.08, zoom: 10, time: 0 });
  await view('67-redhouse', { x: -404, y: -452, camYaw: 1.05, yaw: 1.05, pitch: 0.05, zoom: 9, time: 0 });
  await view('68-sciencehall', { x: -250, y: -8, camYaw: 0.0, yaw: 0.0, pitch: 0.06, zoom: 9, time: 0 });
}
