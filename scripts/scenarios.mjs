// 场景截图 & 交互自测
export async function run({ page, shot }) {
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const log = (...a) => console.log('[scn]', ...a);
  const state = () => ev(() => ({ st: window.__game.state, px: +window.__game.px.toFixed(2), py: +window.__game.py.toFixed(2), zone: document.getElementById('zone-name').textContent }));
  const wait = (ms) => page.waitForTimeout(ms);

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
      g.yaw = (o.camYaw ?? 0) + Math.PI;
      if (o.fp !== undefined && g.firstPerson !== o.fp) g.setView(o.fp);
      if (o.sit !== undefined) g.sitting = o.sit;
    }, { ...o, clock: o.time !== undefined ? CLOCKS[o.time] : undefined });
    await wait(o.wait ?? 900);
    await shot(name);
    log(name, JSON.stringify(await state()));
  };

  // ---------- 1. 移动 / 碰撞 / 跳跃
  const p0 = await state();
  await page.keyboard.down('KeyW'); await wait(1200); await page.keyboard.up('KeyW');
  await page.keyboard.down('ShiftLeft'); await page.keyboard.down('KeyD'); await wait(900); await page.keyboard.up('KeyD'); await page.keyboard.up('ShiftLeft');
  const p1 = await state();
  log('move', JSON.stringify(p0), '->', JSON.stringify(p1), 'dist', Math.hypot(p1.px - p0.px, p1.py - p0.py).toFixed(2));
  await page.keyboard.press('Space'); await wait(250);
  log('jump', await ev(() => ({ jumpY: +window.__game.jumpY.toFixed(2), grounded: window.__game.grounded })));
  await wait(700);

  // ---------- 2. 时段（黄昏 / 夜晚）主楼视角
  const mainView = { x: -16, y: -74, camYaw: 0.08, pitch: 0.1, zoom: 7.5 };
  await view('10-day-main', { ...mainView, time: 0 });
  await view('11-dusk-main', { ...mainView, time: 1, wait: 2600 });
  await view('12-night-main', { ...mainView, time: 2, wait: 2600 });
  await view('13-night-plaza', { x: -34, y: -62, camYaw: -0.35, pitch: 0.03, zoom: 5.5, time: 2, wait: 1600 });

  // ---------- 3. 白天回到主楼，拍几张打卡卡片
  await ev(() => { const g = window.__game; g.time.setPreset(0, true); g.save.timeIndex = 0; });
  await view('14-day-fountain', { x: -18, y: -66, camYaw: 0.75, pitch: 0.1, zoom: 6.5, time: 0, wait: 1200 });
  await view('15-day-lawn-wide', { x: 10, y: -104, camYaw: -0.25, pitch: 0.22, zoom: 9, time: 0, wait: 1000 });

  // 打卡：走到主楼印记
  await view('16-stamp-prompt', { x: -19, y: -44, camYaw: 0.2, pitch: 0.1, zoom: 6, time: 0, wait: 700 });
  await page.keyboard.press('KeyE');
  await wait(900);
  await shot('17-card-main');
  log('after E', JSON.stringify(await state()));
  await page.keyboard.press('KeyE');
  await wait(600);
  log('card closed', JSON.stringify(await state()));

  // 重温（再次 E）然后关闭
  await wait(300);

  // ---------- 4. NPC 对话
  await view('18-npc-zhou', { x: -45.2, y: -22.2, camYaw: 0.55, pitch: 0.1, zoom: 4.6, time: 0, wait: 800 });
  log('interaction near zhou', JSON.stringify(await ev(() => { const g = window.__game; const it = g.findInteraction(); return it ? { type: it.type, name: it.type === 'npc' ? it.npc.def.name : it.stamp.title } : null; })));
  await page.keyboard.press('KeyE');
  await wait(1400);
  await shot('19-dialogue');
  log('dialogue state', JSON.stringify(await state()));
  for (let i = 0; i < 8; i++) {
    const st = await ev(() => window.__game.state);
    if (st !== 'dialogue') break;
    await page.keyboard.press('KeyE'); await wait(160);
    await page.keyboard.press('KeyE'); await wait(260);
  }
  log('after dialogue', JSON.stringify(await state()));

  // ---------- 5. 地图
  await page.keyboard.press('KeyM'); await wait(700);
  await shot('20-map');
  log('map', JSON.stringify(await state()));
  await page.keyboard.press('KeyM'); await wait(400);
  log('map closed', JSON.stringify(await state()));

  // ---------- 6. 图书馆 / 丹青楼 / 锦绣楼 / 体育场 / 知园 / 校训石
  await view('30-library', { x: -322, y: -332, camYaw: 0.5, pitch: 0.12, zoom: 9, time: 0, wait: 1000 });
  await view('31-danqing', { x: -316, y: -118, camYaw: -0.1, pitch: 0.1, zoom: 8, time: 0, wait: 1000 });
  await view('32-jinxiu', { x: -204, y: 96, camYaw: 1.46, pitch: 0.12, zoom: 9, time: 0, wait: 1000 });
  await view('33-stadium', { x: -140, y: -262, camYaw: 0.6, pitch: 0.18, zoom: 10, time: 0, wait: 1000 });
  await view('34-zhiyuan', { x: 6, y: -312, camYaw: -0.4, pitch: 0.1, zoom: 5, time: 0, wait: 1000 });
  await view('35-motto', { x: -183, y: -119, camYaw: 2.05, pitch: 0.04, zoom: 4.4, time: 0, wait: 1000 });
  await view('36-gate', { x: -22, y: 104, camYaw: 0.02, pitch: 0.1, zoom: 7.5, time: 0, wait: 1000 });
  await view('37-museum', { x: -543, y: -562, camYaw: 2.2, pitch: 0.14, zoom: 9, time: 0, wait: 1000 });
  await view('38-canteen', { x: 128, y: -158, camYaw: -1.75, pitch: 0.16, zoom: 9, time: 0, wait: 1000 });
  await view('39-firstperson', { x: -14, y: -58, camYaw: 0.1, pitch: 0.02, zoom: 5, time: 0, fp: true, wait: 900 });
  await ev(() => window.__game.setView(false));

  // ---------- 7. 暂停菜单
  await ev(() => window.__game.openPause()); await wait(600);
  await shot('40-pause');
  await ev(() => window.__game.resumeFromPause()); await wait(500);

  // ---------- 8. 全部收集后的完成画面
  await ev(() => {
    const g = window.__game;
    g.collected = new Set(g.STAMPS ? g.STAMPS.map((s) => s.id) : []);
  });
  await ev(() => {
    const g = window.__game;
    g.collectedArr = g.save.stamps = [];
    g.hud.setStamps([]);
    g.openComplete();
  });
  await wait(700);
  await shot('41-complete');
  await ev(() => window.__game.closeComplete()); await wait(300);
  log('end', JSON.stringify(await state()));
}
