// 逻辑自测：键位、视角、锁定回退、打卡与存档、暂停/重置、相机碰撞
export async function run({ page, shot }) {
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const wait = (ms) => page.waitForTimeout(ms);
  const results = [];
  const check = (name, cond, extra = '') => { results.push(`${cond ? 'PASS' : 'FAIL'}  ${name} ${extra}`); console.log(`[logic] ${cond ? 'PASS' : 'FAIL'}  ${name} ${extra}`); };
  const g = (expr) => ev(new Function('const g = window.__game; return ' + expr));

  // 1) 时段切换
  await page.keyboard.press('KeyT'); await wait(300);
  check('T → 黄昏', (await ev(() => document.getElementById('clock-label').textContent)) === '黄昏');
  await page.keyboard.press('KeyT'); await wait(300);
  check('T → 夜晚', (await ev(() => document.getElementById('clock-label').textContent)) === '夜晚');
  await page.keyboard.press('KeyT'); await wait(400);
  check('T → 午后', (await ev(() => document.getElementById('clock-label').textContent)) === '午后');

  // 2) 视角切换
  await page.keyboard.press('KeyV'); await wait(300);
  check('V → 第一人称', await ev(() => window.__game.firstPerson === true && document.body.classList.contains('fp') && window.__game.player.root.visible === false));
  await page.keyboard.press('KeyV'); await wait(300);
  check('V → 第三人称', await ev(() => window.__game.firstPerson === false && window.__game.player.root.visible === true));

  // 3) 拍照模式
  await page.keyboard.press('KeyF'); await wait(200);
  check('F → 拍照模式', await ev(() => document.body.classList.contains('photo')));
  await page.keyboard.press('KeyF'); await wait(200);
  check('F → 退出拍照', await ev(() => !document.body.classList.contains('photo')));

  // 4) 地图
  await page.keyboard.press('KeyM'); await wait(500);
  check('M → 地图打开', (await g('g.state')) === 'map');
  await wait(400);
  await page.keyboard.press('KeyM'); await wait(300);
  check('M → 地图关闭', (await g('g.state')) === 'playing');

  // 5) 鼠标拖动转视角（无指针锁定时的回退）
  const y0 = await g('g.camYaw');
  await page.mouse.move(700, 450);
  await page.mouse.down();
  await page.mouse.move(820, 470, { steps: 8 });
  await page.mouse.up();
  await wait(200);
  const y1 = await g('g.camYaw');
  check('鼠标拖动改变镜头朝向', Math.abs(y1 - y0) > 0.2, `Δ=${(y1 - y0).toFixed(3)} locked=${await g('g.locked')}`);
  await ev(() => { const g = window.__game; g.camYaw = 0; g.camPitch = 0.15; });

  // 6) 打卡：主楼印记
  await ev(() => window.__game.debugTeleport(-19, -44, null, 0.0));
  await wait(500);
  const promptTxt = await ev(() => document.getElementById('prompt-text').textContent);
  check('走近主楼印记出现打卡提示', /打卡 · 主楼/.test(promptTxt), `"${promptTxt}"`);
  await page.keyboard.press('KeyE'); await wait(700);
  check('E → 打开打卡卡片', (await g('g.state')) === 'card' && (await ev(() => !document.getElementById('card-overlay').classList.contains('hidden'))));
  check('卡片标题为 主楼', (await ev(() => document.getElementById('card-title').textContent)) === '主楼');
  const saved = await ev(() => JSON.parse(localStorage.getItem('nefu-roam-save-v1') || '{}'));
  check('进度已写入 localStorage', Array.isArray(saved.stamps) && saved.stamps.includes('main'), JSON.stringify(saved.stamps));
  check('HUD 计数更新为 1 / 8', (await ev(() => document.getElementById('stamps-count').textContent)) === '1 / 8');
  await page.keyboard.press('KeyE'); await wait(500);
  check('再按 E 关闭卡片', (await g('g.state')) === 'playing');
  const promptTxt2 = await ev(() => document.getElementById('prompt-text').textContent);
  check('已打卡后提示改为“重温”', /重温 · 主楼/.test(promptTxt2), `"${promptTxt2}"`);

  // 7) 对话：周老师
  await ev(() => window.__game.debugTeleport(-45.2, -22.2, null, 0.5));
  await wait(500);
  await page.keyboard.press('KeyE'); await wait(500);
  check('E → 进入对话', (await g('g.state')) === 'dialogue');
  const len1 = await ev(() => document.getElementById('dlg-text').textContent.length);
  await page.keyboard.press('KeyE'); await wait(150);
  const len2 = await ev(() => document.getElementById('dlg-text').textContent.length);
  check('打字机推进/跳过', len2 >= len1 && len2 > 0, `${len1} → ${len2}`);
  let guard = 0;
  while ((await g('g.state')) === 'dialogue' && guard++ < 20) { await page.keyboard.press('KeyE'); await wait(220); }
  check('对话结束回到漫游', (await g('g.state')) === 'playing', `guard=${guard}`);

  // 8) 暂停 & 继续
  await page.keyboard.press('Escape'); await wait(500);
  check('Esc → 暂停', (await g('g.state')) === 'paused' && (await ev(() => !document.getElementById('pause').classList.contains('hidden'))));
  await page.click('#btn-resume'); await wait(400);
  check('继续漫游', (await g('g.state')) === 'playing');

  // 9) 相机碰撞：把镜头转到大楼方向，应被拉近
  await ev(() => { const g = window.__game; g.debugTeleport(-19, 34, null, 3.14159); g.camPitch = 0.12; g.zoom = 9; g.zoomCur = 9; g.camDistCur = 9; });
  await wait(900);
  const cd = await g('g.camDistCur');
  check('相机被建筑遮挡时自动拉近', cd < 8.0, `camDist=${cd.toFixed(2)} at ${await g('g.px.toFixed(1)')},${await g('g.py.toFixed(1)')}`);

  // 10) 重载后读档
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__game && window.__game.state === 'title', null, { timeout: 120000 });
  await wait(600);
  const resumeTxt = await ev(() => document.getElementById('start-resume').textContent);
  check('重载后开始页显示进度', /1 \/ 8/.test(resumeTxt), `"${resumeTxt}"`);
  await page.click('#btn-start'); await wait(2600);
  check('重载后进入游戏保留印记', (await ev(() => document.getElementById('stamps-count').textContent)) === '1 / 8');

  // 11) 重置记录
  await ev(() => window.__game.openPause()); await wait(400);
  await page.click('#btn-reset'); await wait(200);
  const txt = await ev(() => document.getElementById('btn-reset').textContent);
  await page.click('#btn-reset'); await wait(500);
  check('暂停菜单二次确认重置', /确认/.test(txt) && (await ev(() => document.getElementById('stamps-count').textContent)) === '0 / 8' && (await g('g.state')) === 'playing', `"${txt}"`);

  console.log('[logic] summary:', results.filter((r) => r.startsWith('FAIL')).length, 'failed of', results.length);
}
