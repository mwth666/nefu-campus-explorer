// 第二组视角：用于检查场景（校训石、校门、博物馆、天空、人像）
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
      g.debugTeleport(o.x, o.y, null, o.camYaw ?? 0);
      g.camPitch = o.pitch ?? 0.15; g.zoom = o.zoom ?? 6; g.zoomCur = o.zoom ?? 6; g.camDistCur = o.zoom ?? 6;
      g.yaw = o.yaw ?? ((o.camYaw ?? 0) + Math.PI);
      if (o.fp !== undefined && g.firstPerson !== o.fp) g.setView(o.fp);
      if (o.photo !== undefined && g.photo !== o.photo) g.togglePhoto();
    }, { ...o, clock: o.time !== undefined ? CLOCKS[o.time] : undefined });
    await page.waitForTimeout(o.wait ?? 900);
    await shot(name);
    console.log('[view]', name, JSON.stringify(await ev(() => ({ px: +window.__game.px.toFixed(1), py: +window.__game.py.toFixed(1), st: window.__game.state }))));
  };
  // 校训石：站在石头正前方（rot = 1.22 → 面向地图 (0.94, -0.34)）
  await view('50-motto-front', { x: -183.6, y: -123.6, camYaw: 1.22, pitch: 0.02, zoom: 4.6, time: 0 });
  await view('51-motto-close', { x: -186.6, y: -124.6, camYaw: 1.22, pitch: 0.0, zoom: 3.4, time: 0, fp: true });
  // 校门远景
  await view('52-gate-wide', { x: -26, y: 98, camYaw: 0.1, pitch: 0.02, zoom: 11, time: 0 });
  // 天空：稍微抬头
  await view('53-sky-day', { x: -16, y: -74, camYaw: -0.6, pitch: -0.22, zoom: 4, time: 0 });
  await view('54-sky-dusk', { x: -40, y: -90, camYaw: 2.2, pitch: -0.16, zoom: 4, time: 1, wait: 2600 });
  // 博物馆：从北侧广场看
  await view('55-museum', { x: -552, y: -545, camYaw: 2.35, pitch: 0.12, zoom: 10, time: 0, wait: 1200 });
  // 俭德园：从西侧看
  await view('56-canteen', { x: 112, y: -140, camYaw: -1.42, pitch: 0.1, zoom: 10, time: 0, wait: 1000 });
  // 锦绣楼：从东南侧看
  await view('57-jinxiu', { x: -198, y: 78, camYaw: 1.0, pitch: 0.12, zoom: 10, time: 0, wait: 1000 });
  // 黄昏主楼正面（抬一点头）
  await view('58-dusk-fountain', { x: -30, y: -80, camYaw: 0.12, pitch: 0.0, zoom: 8.5, time: 1, wait: 2600 });
  // 夜晚长椅/人物近景
  await view('59-night-npc', { x: -45.2, y: -22.2, camYaw: 0.55, pitch: 0.08, zoom: 4.2, time: 2, wait: 2600 });
  await ev(() => window.__game.time.setPreset(0, true));
}
