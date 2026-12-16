export async function run({ page, shot }) {
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const CLOCKS = [
    { label: '午后', clock: '15:40', weather: '晴 · 16°C' },
    { label: '黄昏', clock: '17:35', weather: '晴 · 9°C' },
    { label: '夜晚', clock: '21:10', weather: '晴 · 4°C' },
  ];
  await shot('70-title');
  const view = async (name, o) => {
    await ev((o) => {
      const g = window.__game;
      if (o.time !== undefined) { g.time.setPreset(o.time, true); g.save.timeIndex = o.time; g.hud.setClock(o.clock); }
      if (g.firstPerson !== !!o.fp) g.setView(!!o.fp);
      g.debugTeleport(o.x, o.y, null, o.camYaw ?? 0);
      g.camPitch = o.pitch ?? 0.15; g.zoom = o.zoom ?? 6; g.zoomCur = o.zoom ?? 6; g.camDistCur = o.zoom ?? 6;
      if (o.yaw !== undefined) g.yaw = o.yaw;
      if (o.photo !== undefined && g.photo !== o.photo) g.togglePhoto();
    }, { ...o, clock: o.time !== undefined ? CLOCKS[o.time] : undefined });
    await page.waitForTimeout(o.wait ?? 900);
    await shot(name);
    console.log('[view]', name);
  };
  await ev(() => { window.__game.hud.el.toasts.innerHTML = ''; });
  await view('71-beacon-day', { x: -14, y: -54, camYaw: 0.12, yaw: 0.12, pitch: 0.12, zoom: 6, time: 0, wait: 1200 });
  await view('72-beacon-night', { x: -14, y: -54, camYaw: 0.12, yaw: 0.12, pitch: 0.12, zoom: 6, time: 2, wait: 2600 });
  await view('73-beacon-zhiyuan', { x: 6, y: -300, camYaw: 0.1, yaw: 0.1, pitch: 0.1, zoom: 5.5, time: 0, wait: 1500 });
  await view('74-beacon-dusk', { x: -196, y: -132, camYaw: 1.0, yaw: 1.0, pitch: 0.08, zoom: 6, time: 1, wait: 2600 });
  await view('75-title-clean', { x: -30, y: -75, camYaw: 0.05, yaw: 0.05, pitch: 0.0, zoom: 8.5, time: 0, wait: 1500, photo: true });
  await ev(() => { const g = window.__game; if (g.photo) g.togglePhoto(); g.time.setPreset(0, true); });
}
