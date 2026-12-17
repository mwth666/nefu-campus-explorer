// 室内空间自测：入口外观、按 E 走进、室内漫游、教室 / 展厅、碰撞与高度场
export async function run({ page, shot }) {
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const wait = (ms) => page.waitForTimeout(ms);
  const results = [];
  const check = (name, cond, extra = '') => {
    results.push(`${cond ? 'PASS' : 'FAIL'}  ${name} ${extra}`);
    console.log(`[indoor] ${cond ? 'PASS' : 'FAIL'}  ${name} ${extra}`);
  };
  const g = (expr) => ev(new Function('const g = window.__game; return ' + expr));
  // 把玩家放到某栋楼的局部坐标 (lx,lz)，面朝局部 -z（室内方向）或指定 camYaw
  const place = (id, lx, lz, camYawOff = 0) => ev(({ id, lx, lz, camYawOff }) => {
    const g = window.__game;
    const d = g.interiors.defs.find((x) => x.id === id);
    const mx = d.bx + lx * d.ca + lz * d.sa, my = d.by + lx * d.sa - lz * d.ca;
    let a = Math.atan2(d.sa, d.ca);
    g.px = mx; g.py = my;
    g.camYaw = a + camYawOff; g.camPitch = 0.1;
    g.yaw = a + Math.PI; g.zoom = 5.2; g.zoomCur = 5.2; g.camDistCur = 5.2;
    g.groundY = g.interiors.heightAt(mx, my); g.jumpY = 0; g.vy = 0; g.grounded = true;
    g.intro = null; g.sitting = false; g.photo = false;
    g.zoneTimer = 0;
  }, { id, lx, lz, camYawOff });
  const state = () => ev(() => {
    const g = window.__game;
    const ins = g.interiors.insideAt(g.px, g.py);
    const loc = ins ? g.interiors.local(ins, g.px, g.py) : null;
    return {
      zone: document.getElementById('zone-name')?.textContent,
      inside: ins ? ins.id : null, lx: loc ? +loc[0].toFixed(2) : null, lz: loc ? +loc[1].toFixed(2) : null,
      groundY: +g.groundY.toFixed(2), py: +g.player.root.position.y.toFixed(2),
      prompt: document.getElementById('prompt-text')?.textContent || '', promptKey: document.getElementById('prompt-key')?.textContent || '',
      promptShown: !document.getElementById('prompt')?.classList.contains('hidden'),
      active: g.interiors.defs.map((d) => +d.active.toFixed(2)),
      state: g.state,
    };
  });
  const defs = await ev(() => window.__game.interiors.defs.map((d) => ({ id: d.id, name: d.name, zone: d.zone, floorY: d.floorY, door: d.door })));
  console.log('[indoor] defs', JSON.stringify(defs.map((d) => d.id)));
  check('6 个可进入空间全部创建', defs.length === 6, defs.map((d) => d.id).join(','));

  // ---------- 0) 六栋楼的正立面外观（检查门洞与立面外壳）
  for (const d of defs) {
    await place(d.id, 0, d.door.lz + 30, 0);
    await ev(() => { const g = window.__game; g.camPitch = 0.02; });
    await wait(700);
    await shot(`05-ext-${d.id}`);
  }

  // ---------- 1) 主楼：入口外观 → 提示 → 按 E 走进 → 大厅内部
  await place('main', 0, 25.5);
  await wait(700);
  let s = await state();
  check('主楼门廊上 zone 仍为室外', s.zone !== '主楼 · 一层大厅', `zone=${s.zone} groundY=${s.groundY}`);
  await shot('10-main-entrance');

  await place('main', 0, 20.2);
  await wait(500);
  s = await state();
  check('站在主楼门前出现「走进」提示', /走进 · 主楼大厅/.test(s.prompt), `"${s.prompt}" shown=${s.promptShown}`);
  check('门廊平台高度 0.9', s.groundY === 0.9, `groundY=${s.groundY}`);
  await page.keyboard.press('KeyE');
  await wait(900);
  s = await state();
  check('E → 走进主楼大厅', s.inside === 'main', `inside=${s.inside} local=(${s.lx},${s.lz})`);
  check('室内 zone 更新为主楼大厅', s.zone === '主楼 · 一层大厅', `zone=${s.zone}`);
  check('玩家脚底贴室内地板 0.9', s.groundY === 0.9 && s.py === 0.9, `groundY=${s.groundY} y=${s.py}`);
  check('主楼室内灯已点亮', s.active[0] > 0.9, `active=${JSON.stringify(s.active)}`);
  await shot('11-main-inside');

  // 第三人称在室内看向大厅深处（校徽 + 校名）
  await place('main', 0, 12.5);
  await ev(() => { const g = window.__game; g.camPitch = 0.02; });
  await wait(900);
  await shot('12-main-lobby');

  // 左墙校史展板 & 右侧值班台
  await place('main', -6, 2, -0.85);
  await wait(700);
  await shot('13-main-history');
  await place('main', 2, -4, 0.9);
  await wait(700);
  await shot('14-main-desk');

  // ---------- 2) 物理走进去：从门廊一路按 W 穿过玻璃门
  await place('main', 0, 24.5);
  await wait(300);
  await page.keyboard.down('KeyW');
  await wait(4200);
  await page.keyboard.up('KeyW');
  await wait(500);
  s = await state();
  check('按住 W 可从门廊直接走进主楼（穿门洞无阻挡）', s.inside === 'main' && s.lz < 17.2, `inside=${s.inside} lz=${s.lz}`);
  await shot('15-main-walked-in');

  // 继续往前顶后墙：不应穿墙
  await page.keyboard.down('KeyW');
  await wait(10500);
  await page.keyboard.up('KeyW');
  await wait(300);
  s = await state();
  check('主楼后墙挡住玩家（不穿墙）', s.inside === 'main' && s.lz > -11.2 && s.lz < -9.5, `lz=${s.lz}`);
  await shot('16-main-backwall');

  // ---------- 3) 图书馆
  await place('libraryA', 0, 33.5);
  await wait(800);
  await shot('20-library-entrance');
  await place('libraryA', 0, 24.4);
  await wait(500);
  s = await state();
  check('图书馆门前出现「走进」提示', /走进 · 图书馆大厅/.test(s.prompt), `"${s.prompt}"`);
  await page.keyboard.press('KeyE');
  await wait(900);
  s = await state();
  check('E → 走进图书馆', s.inside === 'libraryA' && s.zone === '图书馆 · 一层阅览区', `inside=${s.inside} zone=${s.zone} groundY=${s.groundY}`);
  await shot('21-library-inside');
  await place('libraryA', 0, 8.5);
  await ev(() => { const g = window.__game; g.camPitch = 0.04; });
  await wait(800);
  await shot('22-library-reading');
  await place('libraryA', -6, 15.5, 0.55);
  await wait(700);
  await shot('23-library-desk');

  // ---------- 4) 丹青楼：十层外观 / 二层入口 / 201–204 教室
  const groundAt = (id, lx, lz) => ev(({ id, lx, lz }) => {
    const g = window.__game;
    const d = g.interiors.defs.find((x) => x.id === id);
    const mx = d.bx + lx * d.ca + lz * d.sa, my = d.by + lx * d.sa - lz * d.ca;
    return +g.interiors.heightAt(mx, my).toFixed(2);
  }, { id, lx, lz });
  const dqInfo = await ev(() => {
    const g = window.__game;
    const b = g.campus.buildings.find((x) => x.hero === 'danqing');
    const d = g.interiors.defs.find((x) => x.id === 'danqing');
    return {
      floorY: d.floorY, zone: d.zone, height: g.buildings.genericHeight.get(b?.id),
      rooms: d.rooms.map((r) => r.zone).filter(Boolean),
    };
  });
  check('丹青楼外立面按十层建模（36m）', dqInfo.height === 36, `height=${dqInfo.height}`);
  check('丹青楼入口抬到二层（4.6m）', dqInfo.floorY === 4.6, `floorY=${dqInfo.floorY}`);
  check('二层有 201–204 四间教室', ['201', '202', '203', '204'].every((n) => dqInfo.rooms.some((z) => z.includes(n))), dqInfo.rooms.join(' / '));
  await place('danqing', 0, 43.0);
  await ev(() => { const g = window.__game; g.camPitch = 0.02; });
  await wait(700);
  await shot('30-danqing-entrance');
  for (const [lz, lo, hi] of [[40, 0.3, 0.7], [33, 1.6, 2.1], [28.5, 2.2, 2.4], [24, 3.4, 3.9], [20, 4.5, 4.7]]) {
    const h = await groundAt('danqing', 0, lz);
    check(`二层台阶高度连续 lz=${lz}`, h >= lo && h <= hi, `groundY=${h}`);
  }
  await place('danqing', 0, 18.5);
  await wait(500);
  s = await state();
  check('丹青楼门口出现二层「走进」提示', /走进 · 丹青楼二层大厅/.test(s.prompt), `"${s.prompt}"`);
  await ev(() => { const g = window.__game; g.enterInterior(g.interiors.defs.find((d) => d.id === 'danqing')); });
  await wait(900);
  s = await state();
  check('走进丹青楼二层门厅', s.inside === 'danqing' && s.zone === '丹青楼 · 二层门厅' && s.groundY === 4.6, `inside=${s.inside} zone=${s.zone} groundY=${s.groundY}`);
  await shot('31-danqing-inside');
  // 学科内容：五块不同学科的黑板 + 元素周期表 + 物理课件
  const subj = await ev(() => {
    const g = window.__game, T = g.interiors.T;
    const img = (t) => (t && t.image ? t.image.width + 'x' + t.image.height : 'none');
    return {
      keys: Object.keys(T.blackboards || {}).sort().join(','),
      sizes: Object.fromEntries(Object.entries(T.blackboards || {}).map(([k, v]) => [k, img(v)])),
      periodic: img(T.periodicTable), slide: img(T.slidePhysics),
      doors: g.interiors.doors.map((d) => ({ id: d.id, defId: d.defId, label: d.label, target: +d.target.toFixed(2), angle: +d.angle.toFixed(2) })),
    };
  });
  check('黑板按学科分为 math/cs/chem/bio/physics 五块', subj.keys === 'bio,chem,cs,math,physics', JSON.stringify(subj.sizes));
  check('化学元素周期表 / 物理课件贴图已生成', subj.periodic === '1024x640' && subj.slide === '1024x576', `periodic=${subj.periodic} slide=${subj.slide}`);
  check('五间教室各有一扇可交互门（201–204 + 101）', subj.doors.length === 5 && ['201', '202', '203', '204', '101'].every((n) => subj.doors.some((d) => d.id.endsWith(':' + n))), JSON.stringify(subj.doors.map((d) => d.id)));
  check('教室门默认全部关闭', subj.doors.every((d) => d.target === 0 && Math.abs(d.angle) < 0.01), JSON.stringify(subj.doors.map((d) => [d.id, d.target, d.angle])));

  for (const [lx, lz, off, zone, name] of [
    [-26.5, -1.5, Math.PI / 2, '丹青楼 · 201 计算机教室', '32-danqing-class201'],
    [-16.5, 10.8, Math.PI / 2, '丹青楼 · 202 生物研讨室', '33-danqing-seminar202'],
    [16.5, -1.5, -Math.PI / 2, '丹青楼 · 203 化学教室', '34-danqing-class203'],
    [16.5, 10.8, -Math.PI / 2, '丹青楼 · 204 物理阶梯教室', '35-danqing-lecture204'],
  ]) {
    await place('danqing', lx, lz, off);
    await ev(() => { const g = window.__game; g.camPitch = 0.05; });
    await wait(750);
    s = await state();
    check(`走进 ${zone}`, s.inside === 'danqing' && s.zone === zone, `local=(${s.lx},${s.lz}) zone=${s.zone}`);
    await shot(name);
  }
  // ---- 教室门：关闭时挡人 → 按 E 打开 → 走进去 → 再按 E 关上 ----
  await place('danqing', -11.9, 9.7, Math.PI / 2);
  await wait(500);
  s = await state();
  check('站在 202 门前提示「打开 · 202 生物研讨室」', /打开 · 202 生物研讨室/.test(s.prompt), `"${s.prompt}"`);
  await page.keyboard.down('KeyW'); await wait(2000); await page.keyboard.up('KeyW'); await wait(300);
  s = await state();
  check('门关着时被门扇挡住（停在门厅）', s.inside === 'danqing' && s.zone === '丹青楼 · 二层门厅' && s.lx > -13.4, `local=(${s.lx},${s.lz}) zone=${s.zone}`);
  await page.keyboard.press('KeyE');
  await wait(800);
  const d202open = await ev(() => { const d = window.__game.interiors.doors.find((x) => x.id.endsWith(':202')); return { target: +d.target.toFixed(2), angle: +d.angle.toFixed(2) }; });
  check('按 E 打开 202 的门（门扇转开）', Math.abs(d202open.target) > 1.5 && Math.abs(d202open.angle) > 1.2, JSON.stringify(d202open));
  s = await state();
  check('开门后提示变为「关上 · 202 生物研讨室」', /关上 · 202 生物研讨室/.test(s.prompt), `"${s.prompt}"`);
  await page.keyboard.down('KeyW'); await wait(3200); await page.keyboard.up('KeyW'); await wait(300);
  s = await state();
  check('开门后能从门厅走进 202 生物研讨室', s.inside === 'danqing' && s.lx < -14 && s.zone === '丹青楼 · 202 生物研讨室', `local=(${s.lx},${s.lz}) zone=${s.zone}`);
  // 回到门厅一侧把门关上，再验证重新被挡
  await place('danqing', -12.0, 9.7, Math.PI / 2);
  await wait(500);
  await page.keyboard.press('KeyE');
  await wait(1000);
  const d202close = await ev(() => { const d = window.__game.interiors.doors.find((x) => x.id.endsWith(':202')); return { target: +d.target.toFixed(2), angle: +d.angle.toFixed(2) }; });
  check('再按 E 把 202 的门关上', d202close.target === 0 && Math.abs(d202close.angle) < 0.08, JSON.stringify(d202close));
  await page.keyboard.down('KeyW'); await wait(2000); await page.keyboard.up('KeyW'); await wait(300);
  s = await state();
  check('关门后重新被门扇挡住', s.zone === '丹青楼 · 二层门厅' && s.lx > -13.4, `local=(${s.lx},${s.lz}) zone=${s.zone}`);
  // 十层全景
  await place('danqing', 0, 72, 0);
  await ev(() => { const g = window.__game; g.camPitch = 0.1; g.zoom = 8; g.zoomCur = 8; g.camDistCur = 8; });
  await wait(700);
  await shot('36-danqing-10floors');

  // ---------- 5) 锦绣楼 + 101 教室
  await place('jinxiu', 0, 11.8);
  await wait(500);
  await shot('40-jinxiu-entrance');
  await ev(() => { const g = window.__game; g.enterInterior(g.interiors.defs.find((d) => d.id === 'jinxiu')); });
  await wait(900);
  s = await state();
  check('走进锦绣楼大厅', s.inside === 'jinxiu' && s.zone === '锦绣楼 · 一层大厅', `inside=${s.inside} zone=${s.zone}`);
  await shot('41-jinxiu-inside');
  // 101 教室门：先按 E 打开，再走进去
  await place('jinxiu', -10.3, 0.0, Math.PI / 2);
  await wait(500);
  s = await state();
  check('站在 101 门前提示「打开 · 101 数学教室」', /打开 · 101 数学教室/.test(s.prompt), `"${s.prompt}"`);
  await page.keyboard.press('KeyE');
  await wait(800);
  await page.keyboard.down('KeyW'); await wait(2600); await page.keyboard.up('KeyW'); await wait(300);
  s = await state();
  check('打开 101 的门后走进数学教室', s.inside === 'jinxiu' && s.lx < -11.7 && s.zone === '锦绣楼 · 101 数学教室', `local=(${s.lx},${s.lz}) zone=${s.zone}`);
  await place('jinxiu', -19.2, -1.6, Math.PI / 2);
  await ev(() => { const g = window.__game; g.camPitch = 0.05; });
  await wait(900);
  s = await state();
  check('进入锦绣楼 101 教室', s.inside === 'jinxiu' && s.lx < -11.7 && s.zone === '锦绣楼 · 101 数学教室', `local=(${s.lx},${s.lz}) zone=${s.zone}`);
  await shot('42-jinxiu-class101');

  // ---------- 5.5) 可交互人物：室内学科老师 / 图书管理员 / 食堂阿姨 / 讲解员
  const npcInfo = await ev(() => {
    const g = window.__game;
    return {
      total: g.npcObjs.length,
      names: g.npcObjs.map((n) => n.def.name),
      teachers: g.npcObjs.filter((n) => n.def.subject).map((n) => n.def.id + ':' + n.def.subject),
      li: (() => { const n = g.npcObjs.find((x) => x.def.id === 'li'); return n ? { y: +n.char.root.position.y.toFixed(2), x: +n.def.x.toFixed(1), yy: +n.def.y.toFixed(1) } : null; })(),
    };
  });
  check('场景中共有 18 位可交互人物', npcInfo.total === 18, `total=${npcInfo.total}`);
  check('201–204 与 101 配有学科老师（cs/bio/chem/physics/math）', ['cs', 'bio', 'chem', 'physics', 'math'].every((s) => npcInfo.teachers.some((t) => t.endsWith(':' + s))), npcInfo.teachers.join(','));
  check('室内 NPC 站在教室地板上（李老师 y=4.6）', npcInfo.li && Math.abs(npcInfo.li.y - 4.6) < 0.05, JSON.stringify(npcInfo.li));
  // 在 201 里靠近李老师交谈
  await place('danqing', -31.9, 3.0, Math.PI / 2);
  await wait(600);
  s = await state();
  check('靠近李老师出现「交谈 · 李老师」提示', /交谈 · 李老师/.test(s.prompt), `"${s.prompt}"`);
  await page.keyboard.press('KeyE');
  await wait(700);
  const dlg1 = await ev(() => {
    const g = window.__game;
    return { state: g.state, name: document.getElementById('dlg-name')?.textContent, role: document.getElementById('dlg-role')?.textContent, talking: g.talkingNpc?.def?.id };
  });
  check('E → 与李老师对话（学科角色与台词）', dlg1.state === 'dialogue' && dlg1.name === '李老师' && /计算机/.test(dlg1.role || ''), JSON.stringify(dlg1));
  await shot('43-danqing-npc-li');
  // 连续推进对话直到结束
  for (let i = 0; i < 14; i++) {
    await page.keyboard.press('KeyE');
    await wait(120);
    const st = await ev(() => window.__game.state);
    if (st === 'playing') break;
  }
  const afterDlg = await ev(() => window.__game.state);
  check('对话结束后回到漫游', afterDlg === 'playing', `state=${afterDlg}`);
  // 集齐四位学科老师的彩蛋
  await ev(() => {
    const g = window.__game;
    for (const id of ['wang', 'zhao', 'sun']) {
      const n = g.npcObjs.find((x) => x.def.id === id);
      if (n) g.startDialogue(n), g.endDialogue(false);
    }
  });
  await wait(400);
  const toastText = await ev(() => document.getElementById('toasts')?.textContent || '');
  check('和四位学科老师都聊过天触发彩蛋提示', /东林理科通/.test(toastText), `toast="${toastText.slice(0, 60)}"`);
  await ev(() => { const g = window.__game; g.hud.el.toasts.innerHTML = ''; });

  // ---------- 6) 俭德园
  await place('canteen', 0, 23.4);
  await wait(500);
  await shot('50-canteen-entrance');
  await ev(() => { const g = window.__game; g.enterInterior(g.interiors.defs.find((d) => d.id === 'canteen')); });
  await wait(900);
  s = await state();
  check('走进俭德园餐厅', s.inside === 'canteen' && s.zone === '俭德园 · 一楼餐厅', `inside=${s.inside} zone=${s.zone}`);
  await shot('51-canteen-inside');
  await place('canteen', 0, 6.5);
  await ev(() => { const g = window.__game; g.camPitch = 0.06; });
  await wait(800);
  await shot('52-canteen-hall');
  await place('canteen', 12, -8.5, 0.0);
  await wait(800);
  await shot('53-canteen-counter');

  // ---------- 7) 森林博物馆
  await place('museum', 0, 31.5);
  await wait(800);
  await shot('60-museum-entrance');
  await place('museum', 0, 24.0);
  await wait(500);
  s = await state();
  check('博物馆门前出现「走进」提示', /走进 · 森林博物馆序厅/.test(s.prompt), `"${s.prompt}"`);
  await page.keyboard.press('KeyE');
  await wait(900);
  s = await state();
  check('走进森林博物馆', s.inside === 'museum' && s.zone === '森林博物馆 · 主展厅' && s.groundY === 1.2, `inside=${s.inside} zone=${s.zone} groundY=${s.groundY}`);
  await shot('61-museum-inside');
  await place('museum', 0, 12.0);
  await ev(() => { const g = window.__game; g.camPitch = 0.03; });
  await wait(800);
  await shot('62-museum-petrified');
  await place('museum', -42.5, -5.1, Math.PI / 2);
  await wait(800);
  await shot('63-museum-fossil');
  await place('museum', -29.5, -3.2, 0.22);
  await wait(800);
  await shot('64-museum-tiger');
  await place('museum', 29.5, -3.2, -0.22);
  await wait(800);
  await shot('65-museum-panda');
  await place('museum', 44, 8.5, 1.1);
  await wait(800);
  await shot('66-museum-plants');

  // ---------- 8) 碰撞：室内家具 / 展台不可穿越；相机不穿天花板
  await place('museum', 0, 7.8);
  await ev(() => { const g = window.__game; g.camPitch = 0.9; g.zoom = 6; g.zoomCur = 6; g.camDistCur = 6; });
  await wait(900);
  const camY = await g('g.camera.position.y');
  const ceil = await g('g.interiors.ceilAt(g.px, g.py)');
  check('室内第三人称相机不穿天花板', camY < ceil - 0.2, `camY=${camY.toFixed(2)} ceil=${ceil.toFixed(2)} dist=${(await g('g.camDistCur')).toFixed(2)}`);
  await shot('67-museum-camera-high');

  // ---------- 7.5) 室外围合：台基 / 外墙挡人，不能从侧面钻进楼里
  await place('main', -30, 42, 0);
  await wait(300);
  await page.keyboard.down('KeyW'); await wait(5200); await page.keyboard.up('KeyW'); await wait(300);
  s = await state();
  const locMain = await ev(() => { const g = window.__game; const d = g.interiors.defs[0]; return g.interiors.local(d, g.px, g.py).map((v) => +v.toFixed(2)); });
  check('主楼侧前方被台基围栏挡住（没爬上 0.9m 台基）', locMain[1] > 30.6 && locMain[1] < 31.6 && s.groundY === 0 && s.inside === null, `local=${JSON.stringify(locMain)} groundY=${s.groundY}`);

  await place('museum', 42, 27, 0);
  await wait(300);
  await page.keyboard.down('KeyW'); await wait(3000); await page.keyboard.up('KeyW'); await wait(300);
  const locMus = await ev(() => { const g = window.__game; const d = g.interiors.defs.find((x) => x.id === 'museum'); return g.interiors.local(d, g.px, g.py).map((v) => +v.toFixed(2)); });
  s = await state();
  check('博物馆正面右侧被台基围栏挡住', locMus[1] > 22.7 && s.groundY === 0, `local=${JSON.stringify(locMus)} groundY=${s.groundY}`);

  // 主楼大厅：大理石柱与楼梯拦绳有碰撞
  await place('main', 9.2, 6.5, 0);
  await wait(300);
  await page.keyboard.down('KeyW'); await wait(2600); await page.keyboard.up('KeyW'); await wait(300);
  const locCol = await ev(() => { const g = window.__game; const d = g.interiors.defs[0]; return g.interiors.local(d, g.px, g.py).map((v) => +v.toFixed(2)); });
  check('主楼大厅大理石柱挡住玩家', locCol[1] > 2.2 && locCol[1] < 3.6, `local=${JSON.stringify(locCol)}`);

  // 图书馆：书架 / 阅览桌有碰撞
  await place('libraryA', -26, -1.0, 0);
  await wait(300);
  await page.keyboard.down('KeyW'); await wait(2400); await page.keyboard.up('KeyW'); await wait(300);
  const locLib = await ev(() => { const g = window.__game; const d = g.interiors.defs.find((x) => x.id === 'libraryA'); return g.interiors.local(d, g.px, g.py).map((v) => +v.toFixed(2)); });
  check('图书馆阅览桌挡住玩家', locLib[1] > -2.5 && locLib[1] < -1.0, `local=${JSON.stringify(locLib)}`);

  // 夜晚的博物馆与主楼
  await ev(() => { const g = window.__game; g.setTimeIndex(2); });
  await wait(1200);
  await place('museum', 0, 14.0);
  await ev(() => { const g = window.__game; g.camPitch = 0.05; });
  await wait(900);
  await shot('70-museum-night');
  await place('main', 0, 11.5);
  await ev(() => { const g = window.__game; g.camPitch = 0.03; });
  await wait(900);
  await shot('71-main-night');
  await ev(() => { const g = window.__game; g.setTimeIndex(0); });
  await wait(600);

  console.log('[indoor] summary:', results.filter((r) => r.startsWith('FAIL')).length, 'failed of', results.length);
}
