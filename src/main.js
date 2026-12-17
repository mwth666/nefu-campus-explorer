// ============================================================================
// 东林漫游 — 主入口：场景装配、玩家控制、交互、存档与主循环
// ============================================================================
import * as THREE from 'three';
import './style.css';
import { CAMPUS } from './data/campusData.js';
import { STAMPS, NPCS, WALKERS, START, ZONES } from './data/stamps.js';
import { clamp, damp, angleLerp, nextFrame, smoothstep } from './world/util.js';
import { buildGroundTextures, buildFacadeStyles, buildEnvironmentTexture } from './world/textures.js';
import { TimeSystem, TIME_PRESETS } from './world/sky.js';
import { CollisionWorld } from './world/collision.js';
import { buildTerrain } from './world/terrain.js';
import { buildBuildings } from './world/buildings.js';
import { buildInteriors } from './world/interiors.js';
import { buildVegetation } from './world/vegetation.js';
import { buildProps } from './world/props.js';
import { CharacterManager } from './world/characters.js';
import { AudioEngine } from './world/audio.js';
import { HUD } from './ui/hud.js';

const SAVE_KEY = 'nefu-roam-save-v1';
const ORIGIN = new THREE.Vector3(0, 0, 0);

function defaultSave() {
  return { stamps: [], timeIndex: 0, quality: 'high', volume: 0.7, sens: 1.0, firstPerson: false };
}

class Game {
  constructor() {
    this.canvas = document.getElementById('game');
    this.campus = CAMPUS;
    this.state = 'loading'; // loading | title | playing | dialogue | card | map | paused | complete
    this.save = this.loadSave();
    this.settings = () => ({
      timeIndex: this.save.timeIndex, firstPerson: this.firstPerson, quality: this.save.quality,
      volume: this.save.volume, sens: this.save.sens,
    });
    this.keys = new Set();
    this.audio = new AudioEngine(this.save.volume);
    this.collected = new Set(this.save.stamps.filter((id) => STAMPS.some((s) => s.id === id)));
    this.collectedArr = [...this.collected];

    // 玩家运动状态
    this.px = START.x; this.py = START.y;
    this.yaw = START.yaw;
    this.camYaw = 0; this.camPitch = 0.15;
    this.zoom = 5.8; this.zoomCur = 5.8; this.camDistCur = 5.8;
    this.jumpY = 0; this.vy = 0; this.grounded = true;
    this.groundY = 0; // 脚下地面高度（台基 / 门廊 / 台阶坡道 / 室内地板）
    this.speed = 0; this.animSpeed = 0;
    this.moveX = 0; this.moveY = 0;
    this.sitting = false;
    this.firstPerson = !!this.save.firstPerson;
    this.photo = false;
    this.locked = false;
    this.dragging = false;
    this.intro = null;
    this.interaction = null;
    this.talkingNpc = null;
    this.cardInfo = null;
    this.zoneTimer = 0;
    this.mapTimer = 0;
    this.frame = 0;
    this.t = 0;
    this.last = performance.now();
    this._jumpQueued = false;
    this._lockHintShown = false;

    // 复用对象
    this._pw = new THREE.Vector3();
    this._v1 = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
    this._e1 = new THREE.Euler();
    this._q1 = new THREE.Quaternion();
  }

  /* ================================================================== 存档 */
  loadSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return defaultSave();
      const o = JSON.parse(raw);
      const s = Object.assign(defaultSave(), o || {});
      if (!['high', 'standard'].includes(s.quality)) s.quality = 'high';
      if (!Array.isArray(s.stamps)) s.stamps = [];
      s.timeIndex = clamp(Number(s.timeIndex) || 0, 0, TIME_PRESETS.length - 1);
      s.volume = clamp(Number(s.volume) || 0, 0, 1);
      s.sens = clamp(Number(s.sens) || 1, 0.4, 2.4);
      return s;
    } catch (e) {
      return defaultSave();
    }
  }
  persist() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.save)); } catch (e) { /* 忽略隐私模式 */ }
  }

  /* ================================================================== 启动 */
  async boot() {
    const hud = (this.hud = new HUD(CAMPUS, {
      onStart: () => this.startGame(),
      onCardClose: () => this.closeCard(),
      onDialogueAbort: () => this.endDialogue(true),
      onResume: () => this.resumeFromPause(),
      onCompleteClose: () => this.closeComplete(),
      onReset: () => this.resetProgress(),
      onTime: (i) => this.setTimeIndex(i),
      onView: (v) => this.setView(v === 'first'),
      onQuality: (q) => this.setQuality(q),
      onSens: (v) => { this.save.sens = v; this.persist(); },
      onVolume: (v) => { this.save.volume = v; this.audio.setVolume(v); this.persist(); },
      onMapClose: () => this.closeMap(),
      onBlip: () => this.audio.blip(),
    }));

    const step = async (frac, text) => {
      this.hud.setProgress(frac, text);
      await nextFrame();
      await nextFrame();
    };
    await step(0.05, '正在铺开东林的地图…');

    // ---- 渲染器
    const renderer = (this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas, antialias: true, powerPreference: 'high-performance', stencil: false,
    }));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.applyQuality();

    // ---- 场景与相机
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.08, 4300);
    this.camera.position.set(-104, 20, 65);
    this.camera.lookAt(-5, 13, -6);

    // ---- 环境反射（PBR）
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = buildEnvironmentTexture();
    this.envRT = pmrem.fromEquirectangular(envTex);
    this.scene.environment = this.envRT.texture;
    pmrem.dispose();

    // ---- 程序贴图与立面材质
    await step(0.1, '正在调色：草地、沥青、红砖与秋叶…');
    const tex = (this.tex = buildGroundTextures());
    const styles = (this.styles = buildFacadeStyles(renderer));

    // ---- 昼夜系统
    this.time = new TimeSystem(this.scene, renderer, Object.values(styles).map((s) => s.material));
    this.time.setPreset(this.save.timeIndex, true);
    this.hud.setClock(TIME_PRESETS[this.save.timeIndex]);

    // ---- 碰撞世界
    this.collision = new CollisionWorld(CAMPUS.playBoundary);

    // ---- 地形：草地、道路、球场、河道、围栏、喷泉
    await step(0.18, '正在铺设道路、球场与马家沟河…');
    this.terrain = buildTerrain(this.scene, CAMPUS, tex, this.collision, {});

    // ---- 建筑
    await step(0.36, '正在砌起主楼、图书馆与森林博物馆…');
    this.buildings = buildBuildings(this.scene, CAMPUS, styles, this.collision);

    // ---- 室内空间：主楼、图书馆、丹青楼、锦绣楼、俭德园、森林博物馆（含入口门洞、台基与台阶高度场）
    await step(0.45, '正在布置大厅、教室、书架与博物馆展厅…');
    this.interiors = buildInteriors(this.scene, CAMPUS, { collision: this.collision, mats: this.buildings.mats });

    // ---- 植被
    await step(0.54, '正在种下红松、白桦、五角枫与榆树…');
    const exclusions = [];
    for (const n of NPCS) exclusions.push([n.x, n.y, 2.6]);
    for (const w of WALKERS) {
      if (w.route) for (const p of w.route) exclusions.push([p[0], p[1], 2.4]);
    }
    exclusions.push([START.x, START.y, 4.5]);
    this.veg = buildVegetation(this.scene, CAMPUS, tex, this.collision, {
      exclusions,
      quality: this.save.quality,
      density: this.save.quality === 'high' ? 1.0 : 0.62,
    });

    // ---- 道具：路灯、长椅、车辆、校门、校训石、指路牌
    await step(0.72, '正在点亮路灯、摆好长椅与校门牌坊…');
    this.props = buildProps(this.scene, CAMPUS, {
      tex, collision: this.collision, GATE: this.terrain.GATE, mats: this.buildings.mats,
    });

    // ---- 角色
    this.chars = new CharacterManager(this.scene, CAMPUS);
    this.chars.heightAt = (x, y) => this.interiors.heightAt(x, y);
    this.player = this.chars.addPlayer();
    this.player.onFootstep = (run) => this.audio.footstep(run);
    this.npcObjs = [];
    for (const def of NPCS) {
      const o = this.chars.addHeroNpc(def);
      o.char.root.position.y = this.interiors.heightAt(def.x, def.y);
      this.npcObjs.push(o);
      this.collision.addCircle(def.x, def.y, 0.42, 'npc');
    }
    this.chars.addWalkers(WALKERS);

    // ---- 东林印记的地面光柱标记
    this.buildBeacons();

    // 玩家起点（确认不与任何物体重叠）
    const r0 = this.collision.resolveMove(this.px, this.py, 0.4);
    this.px = r0.x; this.py = r0.y;
    this.groundY = this.interiors.heightAt(this.px, this.py);
    document.body.classList.toggle('fp', this.firstPerson);

    // ---- 首帧预热
    await step(0.9, '正在打第一束光…');
    this.hud.setStamps(this.collectedArr);
    this.hud.syncSettings(this.settings());
    this.titleCamera(0);
    this.time.update(0.016, ORIGIN, this.camera);
    this.veg.update(0.016, 0, ORIGIN);
    this.renderer.render(this.scene, this.camera);
    await step(1.0, '东林，到了。');

    this.bindEvents();
    window.__game = this;

    // ---- 进入标题画面
    this.state = 'title';
    this.last = performance.now();
    this.hud.finishLoading();
    const n = this.collected.size;
    this.hud.showStart(n > 0 ? `已收下 <b>${n} / ${STAMPS.length}</b> 枚东林印记 · 从主楼前草坪继续` : '');
    requestAnimationFrame(() => this.loop());
  }

  applyQuality() {
    const high = this.save.quality === 'high';
    const dpr = window.devicePixelRatio || 1;
    this.renderer.setPixelRatio(Math.min(dpr, high ? 1.75 : 1.15));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
  }

  /* ================================================================== 标题镜头 */
  titleCamera(t) {
    const ang = -0.98 + Math.sin(t * 0.05) * 0.3;
    const r = 128 + Math.sin(t * 0.037) * 10;
    const cx = -5, cy = 4;
    const ex = cx + Math.sin(ang) * r;
    const ey = cy - Math.cos(ang) * r;
    this.camera.position.set(ex, 19 + Math.sin(t * 0.06) * 2.2, -ey);
    this.camera.lookAt(cx, 13.5, -cy);
  }

  /* ================================================================== 事件绑定 */
  bindEvents() {
    window.addEventListener('resize', () => this.onResize());
    document.addEventListener('pointerlockchange', () => this.onPointerLockChange());
    document.addEventListener('pointerlockerror', () => { /* 忽略：退化为按住左键拖动 */ });
    window.addEventListener('keydown', (e) => this.onKeyDown(e));
    window.addEventListener('keyup', (e) => { this.keys.delete(e.code); });
    window.addEventListener('blur', () => { this.keys.clear(); this.dragging = false; });

    this.canvas.addEventListener('mousedown', (e) => {
      if (this.state !== 'playing') return;
      if (e.button === 0) {
        this.dragging = true;
        this.lastMX = e.clientX; this.lastMY = e.clientY;
        this.audio.init();
        if (!this.locked) this.lockPointer();
      }
    });
    window.addEventListener('mouseup', () => { this.dragging = false; });
    window.addEventListener('mousemove', (e) => this.onMouseMove(e));
    this.canvas.addEventListener('wheel', (e) => this.onWheel(e), { passive: false });
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.applyQuality();
  }

  lockPointer() {
    if (!this.canvas.requestPointerLock) return;
    try {
      const p = this.canvas.requestPointerLock();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (e) { /* 忽略 */ }
  }
  onPointerLockChange() {
    const locked = document.pointerLockElement === this.canvas;
    this.locked = locked;
    document.body.classList.toggle('locked', locked);
    if (!locked && this.state === 'playing') {
      // 玩家按下 Esc 释放鼠标 → 打开暂停菜单
      this.openPause();
    }
    if (!locked && this.state === 'playing' && !this._lockHintShown) {
      this._lockHintShown = true;
    }
  }
  _hintDragOnce() {
    if (this._lockHintShown) return;
    this._lockHintShown = true;
    this.hud.toast('按住<b>鼠标左键拖动</b>也能转动视角', 3600);
  }

  /* ================================================================== 输入 */
  onMouseMove(e) {
    if (this.state !== 'playing') return;
    if (this.locked) {
      const sens = this.save.sens * 0.0021;
      this.camYaw -= (e.movementX || 0) * sens;
      this.camPitch = clamp(this.camPitch + (e.movementY || 0) * sens * 0.95, this.firstPerson ? -1.15 : -0.3, this.firstPerson ? 1.15 : 1.08);
    } else if (this.dragging) {
      const sens = this.save.sens * 0.0042;
      this.camYaw -= (e.clientX - this.lastMX) * sens;
      this.camPitch = clamp(this.camPitch + (e.clientY - this.lastMY) * sens * 0.95, this.firstPerson ? -1.15 : -0.3, this.firstPerson ? 1.15 : 1.08);
      this.lastMX = e.clientX; this.lastMY = e.clientY;
    } else return;
    if (this.camYaw > Math.PI) this.camYaw -= Math.PI * 2;
    else if (this.camYaw < -Math.PI) this.camYaw += Math.PI * 2;
  }

  onWheel(e) {
    if (this.state !== 'playing') return;
    e.preventDefault();
    if (this.firstPerson) return;
    this.zoom = clamp(this.zoom + (e.deltaY || 0) * 0.0024, 2.4, 10.5);
  }

  onKeyDown(e) {
    const code = e.code;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) e.preventDefault();
    const moveKeys = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'];
    this.keys.add(code);
    if (e.repeat) return;

    switch (this.state) {
      case 'title':
        if (code === 'Enter' || code === 'Space') this.startGame();
        break;
      case 'playing':
        if (code === 'KeyE' || code === 'Enter') this.performInteract();
        else if (code === 'KeyT') this.cycleTime();
        else if (code === 'KeyV') this.setView(!this.firstPerson);
        else if (code === 'KeyM') this.openMap();
        else if (code === 'KeyF') this.togglePhoto();
        else if (code === 'KeyR') this.toggleSit();
        else if (code === 'Escape') this.openPause();
        else if (code === 'Space') { if (!this.photo) this._jumpQueued = true; }
        break;
      case 'dialogue':
        if (code === 'KeyE' || code === 'Space' || code === 'Enter') this.advanceDialogue();
        else if (code === 'Escape') this.endDialogue(false);
        break;
      case 'card':
        if (code === 'KeyE' || code === 'Enter' || code === 'Space' || code === 'Escape') this.closeCard();
        break;
      case 'map':
        if (code === 'KeyM' || code === 'Escape') this.closeMap();
        break;
      case 'paused':
        if (code === 'Escape') this.resumeFromPause();
        break;
      case 'complete':
        if (code === 'KeyE' || code === 'Enter' || code === 'Escape' || code === 'Space') this.closeComplete();
        break;
    }
  }
  _blur() { try { document.activeElement && document.activeElement.blur && document.activeElement.blur(); } catch (e) { /* */ } }

  /* ================================================================== 流程控制 */
  startGame() {
    if (this.state !== 'title') return;
    this.audio.init();
    this.audio.click();
    this._blur();
    this.hud.hideStart();
    this.hud.showHUD();
    this.hud.setStamps(this.collectedArr);
    this.hud.setClock(TIME_PRESETS[this.save.timeIndex]);
    this.intro = {
      t: 0, dur: 1.9,
      fromPos: this.camera.position.clone(),
      fromQuat: this.camera.quaternion.clone(),
    };
    this.state = 'playing';
    this.last = performance.now();
    this.lockPointer();
    this.updateZone(true);
    if (!this.save._welcomed) {
      this.save._welcomed = true;
      this.persist();
      setTimeout(() => {
        if (this.state === 'playing') this.hud.toast('欢迎来到东林 · 主楼、图书馆、丹青楼、锦绣楼、俭德园、森林博物馆都能走进去（门前按 <b>E</b> 或直接进）', 5200);
      }, 2200);
    }
    setTimeout(() => { if (this.state === 'playing' && !this.locked) this._hintDragOnce(); }, 900);
  }

  togglePhoto() {
    this.photo = !this.photo;
    this.hud.setPhotoMode(this.photo);
    if (this.photo) { this.hud.hidePrompt(); this.hud.toast('拍照模式 · 界面已隐藏，按 <b>F</b> 退出', 2200); }
    else this.updatePrompt();
  }
  toggleSit() {
    if (!this.grounded) return;
    const k = this.keys;
    const moving = k.has('KeyW') || k.has('KeyA') || k.has('KeyS') || k.has('KeyD') || k.has('ArrowUp') || k.has('ArrowDown') || k.has('ArrowLeft') || k.has('ArrowRight');
    if (moving) return;
    this.sitting = !this.sitting;
  }

  openPause() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.keys.clear();
    this.dragging = false;
    this.hud.hidePrompt();
    this.hud.syncSettings(this.settings());
    this.hud.showPause();
    this.audio.click();
    if (document.pointerLockElement) { try { document.exitPointerLock(); } catch (e) { /* */ } }
  }
  resumeFromPause() {
    if (this.state !== 'paused') return;
    this._blur();
    this.hud.hidePause();
    this.state = 'playing';
    this.last = performance.now();
    this.audio.click();
    this.lockPointer();
    this.updatePrompt();
  }
  openMap() {
    if (this.state !== 'playing') return;
    this.state = 'map';
    this.keys.clear();
    this.dragging = false;
    this.hud.hidePrompt();
    this.hud.openMap();
    this.mapTimer = 0;
    this.audio.click();
    if (document.pointerLockElement) { try { document.exitPointerLock(); } catch (e) { /* */ } }
  }
  closeMap() {
    if (this.state !== 'map') return;
    this.hud.closeMap();
    this.state = 'playing';
    this.last = performance.now();
    this.audio.click();
    this.lockPointer();
    this.updatePrompt();
  }
  openComplete() {
    this.state = 'complete';
    this.hud.hidePrompt();
    this.hud.showComplete();
    if (document.pointerLockElement) { try { document.exitPointerLock(); } catch (e) { /* */ } }
    this.audio.fanfare();
  }
  closeComplete() {
    if (this.state !== 'complete') return;
    this._blur();
    this.hud.hideComplete();
    this.state = 'playing';
    this.last = performance.now();
    this.audio.click();
    this.lockPointer();
    this.updatePrompt();
  }

  /* ================================================================== 设置 */
  setTimeIndex(i) {
    i = ((i % TIME_PRESETS.length) + TIME_PRESETS.length) % TIME_PRESETS.length;
    this.save.timeIndex = i;
    this.persist();
    this.time.setPreset(i, false);
    this.hud.setClock(TIME_PRESETS[i]);
    this.hud.syncSettings(this.settings());
    this.audio.whoosh();
    if (this.state === 'playing') {
      this.hud.toast(`时段 · <b>${TIME_PRESETS[i].label}</b> ${TIME_PRESETS[i].clock} · ${TIME_PRESETS[i].note}`);
    }
  }
  cycleTime() {
    this.setTimeIndex((this.save.timeIndex + 1) % TIME_PRESETS.length);
  }
  setQuality(q) {
    this.save.quality = q;
    this.persist();
    this.applyQuality();
    this.hud.syncSettings(this.settings());
    this.audio.click();
    this.hud.toast(q === 'high' ? '画质 · <b>高</b>（树木密度下次进入生效）' : '画质 · <b>标准</b>（树木密度下次进入生效）');
  }
  setView(first) {
    first = !!first;
    if (this.firstPerson === first) { this.hud.syncSettings(this.settings()); return; }
    this.firstPerson = first;
    this.save.firstPerson = first;
    this.persist();
    document.body.classList.toggle('fp', first);
    if (first) {
      this.camPitch = clamp(this.camPitch, -0.9, 0.9);
    } else {
      this.camPitch = clamp(this.camPitch, -0.3, 0.9);
      this.camDistCur = 1.1;
    }
    this.player.root.visible = !first;
    this.hud.syncSettings(this.settings());
    this.audio.click();
    this.hud.toast(first ? '视角 · <b>第一人称</b>' : '视角 · <b>第三人称</b>');
    if (this.state === 'playing') this.updatePrompt();
  }
  resetProgress() {
    const keep = { quality: this.save.quality, volume: this.save.volume, sens: this.save.sens, firstPerson: this.save.firstPerson, _welcomed: true };
    this.save = Object.assign(defaultSave(), keep);
    this.collected.clear();
    this.collectedArr = [];
    this.hud.setStamps([]);
    this.save.timeIndex = 0;
    this.time.setPreset(0, false);
    this.hud.setClock(TIME_PRESETS[0]);
    this.hud.syncSettings(this.settings());
    this.persist();
    this.placeAtStart();
    this.hud.hidePause();
    this.state = 'paused';
    this.resumeFromPause();
    this.hud.toast('漫游记录已重置 · 从主楼前草坪重新出发');
  }
  placeAtStart() {
    this.px = START.x; this.py = START.y;
    const r = this.collision.resolveMove(this.px, this.py, 0.4);
    this.px = r.x; this.py = r.y;
    this.yaw = START.yaw;
    this.camYaw = 0; this.camPitch = 0.15;
    this.zoom = 5.8; this.zoomCur = 5.8; this.camDistCur = 5.8;
    this.jumpY = 0; this.vy = 0; this.grounded = true;
    this.groundY = this.interiors.heightAt(this.px, this.py);
    this.speed = 0; this.animSpeed = 0; this.moveX = 0; this.moveY = 0;
    this.sitting = false; this._jumpQueued = false;
    this.intro = null;
  }

  /* ================================================================== 交互 */
  findInteraction() {
    let best = null, bestScore = Infinity;
    for (const st of STAMPS) {
      const d = Math.hypot(this.px - st.x, this.py - st.y);
      if (d < st.radius) {
        const score = d / st.radius;
        if (score < bestScore) { bestScore = score; best = { type: 'stamp', stamp: st, dist: d }; }
      }
    }
    for (const n of this.npcObjs) {
      const d = Math.hypot(this.px - n.def.x, this.py - n.def.y);
      if (d < 3.4) {
        const score = 0.3 + d / 11;
        if (score < bestScore) { bestScore = score; best = { type: 'npc', npc: n, dist: d }; }
      }
    }
    // 室内教室门：靠近时提示开关门
    const cdoor = this.interiors ? this.interiors.classDoorNear(this.px, this.py, 2.3) : null;
    if (cdoor) {
      const d = Math.hypot(this.px - cdoor.center[0], this.py - cdoor.center[1]);
      const score = 0.22 + d / 12;
      if (score < bestScore) { bestScore = score; best = { type: 'classdoor', door: cdoor, dist: d }; }
    }
    // 建筑入口：站在门外时提示「走进 · XX」
    const door = this.interiors ? this.interiors.doorNear(this.px, this.py, 4.0) : null;
    if (door) {
      const d = Math.hypot(this.px - door.doorMap[0], this.py - door.doorMap[1]);
      const score = 0.46 + d / 13;
      if (score < bestScore) { bestScore = score; best = { type: 'door', door, dist: d }; }
    }
    return best;
  }

  updatePrompt() {
    if (this.state !== 'playing' || this.photo) return;
    if (this.intro && this.intro.t < 0.8) return;
    const it = (this.interaction = this.findInteraction());
    if (!it) { this.hud.hidePrompt(); return; }
    if (it.type === 'stamp') {
      const st = it.stamp, has = this.collected.has(st.id);
      this.hud.setPrompt('E', has ? `重温 · ${st.title}` : `打卡 · ${st.title}`, `东林印记 ${st.order} / ${STAMPS.length}`);
    } else if (it.type === 'door') {
      const d = it.door;
      this.hud.setPrompt('E', `走进 · ${d.door.label}`, d.door.sub || '门开着，直接走进去也可以');
    } else if (it.type === 'classdoor') {
      const dr = it.door, open = dr.target !== 0;
      this.hud.setPrompt('E', `${open ? '关上' : '打开'} · ${dr.label}`, open ? '门开着，可以直接进出' : '门关着，按 E 打开');
    } else {
      const d = it.npc.def;
      this.hud.setPrompt('E', `交谈 · ${d.name}`, d.role || '');
    }
  }

  performInteract() {
    if (this.photo) return;
    const it = this.findInteraction();
    if (!it) return;
    if (it.type === 'door') { this.enterInterior(it.door); return; }
    if (it.type === 'classdoor') {
      const dr = it.door;
      const opening = this.interiors.toggleDoor(dr);
      if (opening) this.audio.whoosh(); else this.audio.click();
      this.hud.toast(`${opening ? '打开' : '关上'} <b>${dr.label}</b>`, 1500);
      this.updatePrompt();
      return;
    }
    if (it.type === 'stamp') {
      const st = it.stamp;
      const isNew = !this.collected.has(st.id);
      if (isNew) {
        this.collected.add(st.id);
        this.collectedArr = [...this.collected];
        this.save.stamps = this.collectedArr;
        this.persist();
        this.hud.setStamps(this.collectedArr, st.id);
        this.audio.chime();
      } else {
        this.audio.click();
      }
      this.openCard(st, isNew);
    } else if (it.type === 'npc') {
      this.startDialogue(it.npc);
    }
  }

  /** 按 E 走进建筑：把玩家放到门内一步、面朝室内（建筑局部 -z 方向） */
  enterInterior(def) {
    const ex = def.entryMap[0], ey = def.entryMap[1];
    this.px = ex; this.py = ey;
    let a = Math.atan2(def.sa, def.ca);
    if (a > Math.PI) a -= Math.PI * 2;
    this.camYaw = a;
    this.yaw = a + Math.PI;
    this.groundY = this.interiors.heightAt(this.px, this.py);
    this.jumpY = 0; this.vy = 0; this.grounded = true;
    this.speed = 0; this.animSpeed = 0; this.sitting = false;
    this.intro = null;
    this.audio.whoosh();
    const sub = def.zone.includes('·') ? def.zone.split('·')[1].trim() : '室内';
    this.hud.toast(`走进 <b>${def.name}</b> · ${sub}`, 2600);
    this.zoneTimer = 0;
    this.updateZone(true);
    this.updatePrompt();
  }

  openCard(st, isNew) {
    this.state = 'card';
    this.keys.clear();
    this.dragging = false;
    this.cardInfo = { isNew };
    this.hud.hidePrompt();
    if (document.pointerLockElement) { try { document.exitPointerLock(); } catch (e) { /* */ } }
    this.hud.showCard(st, { isNew, done: this.collected.size, total: STAMPS.length });
  }
  closeCard() {
    if (this.state !== 'card') return;
    this._blur();
    this.hud.hideCard();
    this.audio.click();
    this.state = 'playing';
    this.last = performance.now();
    const allDone = this.collected.size >= STAMPS.length;
    if (this.cardInfo && this.cardInfo.isNew && allDone) {
      this.openComplete();
    } else {
      this.lockPointer();
      this.updatePrompt();
    }
  }

  startDialogue(npcObj) {
    this.state = 'dialogue';
    this.keys.clear();
    this.dragging = false;
    this.talkingNpc = npcObj;
    npcObj.talking = true;
    this.hud.hidePrompt();
    if (document.pointerLockElement) { try { document.exitPointerLock(); } catch (e) { /* */ } }
    this.hud.startDialogue(npcObj.def);
    this.audio.blip();
    this.hud.drawMini(this._miniInfo());
    // 彩蛋：和 201–204 四位学科老师都聊过天后，结束时给一个小提示
    const def = npcObj.def;
    if (def.subject) {
      if (!this._metTeachers) this._metTeachers = new Set();
      if (!this._metTeachers.has(def.id)) {
        this._metTeachers.add(def.id);
        if (this._metTeachers.size >= 4 && !this._teacherDone) { this._teacherDone = true; this._teacherToast = true; }
      }
    }
  }
  advanceDialogue() {
    if (this.state !== 'dialogue') return;
    const r = this.hud.advanceDialogue();
    if (r === 'finished') this.endDialogue(false);
    else this.audio.blip();
  }
  endDialogue(relock) {
    if (this.state !== 'dialogue') return;
    this._blur();
    if (this.talkingNpc) this.talkingNpc.talking = false;
    this.talkingNpc = null;
    this.hud.endDialogue();
    this.audio.click();
    this.state = 'playing';
    this.last = performance.now();
    if (this._teacherToast) {
      this._teacherToast = false;
      this.audio.chime();
      this.hud.toast('已和四位学科老师聊过天 · <b>东林理科通</b>', 3400);
    }
    if (relock) this.lockPointer();
    this.updatePrompt();
  }

  /* ================================================================== 玩家更新 */
  updatePlayer(dt) {
    const k = this.keys;
    const f = ((k.has('KeyW') || k.has('ArrowUp')) ? 1 : 0) - ((k.has('KeyS') || k.has('ArrowDown')) ? 1 : 0);
    const s = ((k.has('KeyD') || k.has('ArrowRight')) ? 1 : 0) - ((k.has('KeyA') || k.has('ArrowLeft')) ? 1 : 0);
    const hasInput = f !== 0 || s !== 0;
    if (hasInput && this.sitting) this.sitting = false;
    const running = hasInput && (k.has('ShiftLeft') || k.has('ShiftRight'));
    const targetSpeed = (hasInput && !this.sitting) ? (running ? 7.0 : 2.6) : 0;
    this.speed = damp(this.speed, targetSpeed, hasInput ? 8.5 : 11, dt);
    if (this.speed < 0.015) this.speed = 0;

    if (this._jumpQueued) {
      if (this.grounded && !this.sitting) {
        this.vy = 5.2; this.grounded = false; this.audio.jump();
      }
      this._jumpQueued = false;
    }

    if (hasInput && !this.sitting) {
      const sy = Math.sin(this.camYaw), cy = Math.cos(this.camYaw);
      let mx = -sy * f + cy * s;
      let my = cy * f + sy * s;
      const l = Math.hypot(mx, my) || 1;
      mx /= l; my /= l;
      this.moveX = mx; this.moveY = my;
      if (this.firstPerson) this.yaw = angleLerp(this.yaw, this.camYaw + Math.PI, 1 - Math.exp(-15 * dt));
      else this.yaw = angleLerp(this.yaw, Math.atan2(mx, -my), 1 - Math.exp(-13 * dt));
    }

    let moved = 0;
    if (this.speed > 0.01 && !this.sitting) {
      const step = this.speed * dt;
      const ox = this.px, oy = this.py;
      const res = this.collision.resolveMove(ox + this.moveX * step, oy + this.moveY * step, 0.4);
      this.px = res.x; this.py = res.y;
      moved = Math.hypot(this.px - ox, this.py - oy);
    }
    this.animSpeed = damp(this.animSpeed, moved > 0 ? moved / Math.max(dt, 1e-4) : 0, 14, dt);
    if (this.animSpeed < 0.02) this.animSpeed = 0;

    // 地面高度场：台基 / 门廊 / 台阶坡道 / 室内地板
    const gy = this.interiors.heightAt(this.px, this.py);
    if (this.grounded) {
      if (gy > this.groundY) this.groundY = Math.min(gy, this.groundY + Math.max(dt * 7.5, 0.03));
      else this.groundY = Math.max(gy, this.groundY - Math.max(dt * 10, 0.03));
      if (Math.abs(this.groundY - gy) < 0.006) this.groundY = gy;
      this.jumpY = 0;
    } else {
      this.vy -= 15.5 * dt;
      this.jumpY += this.vy * dt;
      // 相对起跳地面的落点：往下跳台阶会多落一段，往上跳会提前着地
      const floor = gy - this.groundY;
      if (this.vy <= 0 && this.jumpY <= floor) {
        this.groundY = gy; this.jumpY = 0; this.vy = 0; this.grounded = true;
      }
    }
    this.updatePlayerVisual(dt);
  }

  updatePlayerVisual(dt) {
    const p = this.player;
    p.root.position.set(this.px, this.groundY + this.jumpY, -this.py);
    p.root.rotation.y = this.yaw;
    p.setSitting(this.sitting && this.grounded);
    p.update(dt, { speed: this.sitting ? 0 : this.animSpeed, grounded: this.grounded });
    p.root.visible = this.intro ? true : !this.firstPerson;
  }

  /* ================================================================== 相机更新 */
  updateCamera(dt) {
    const first = this.firstPerson;
    const dialog = this.state === 'dialogue' && !!this.talkingNpc;

    // 对话时镜头自动转向对方
    if (dialog) {
      const cam = this.camera.position;
      const nwx = this.talkingNpc.def.x, nwz = -this.talkingNpc.def.y;
      const dx = nwx - cam.x, dz = nwz - cam.z, dy = 1.42 - cam.y;
      const ty = Math.atan2(-dx, -dz);
      const tp = clamp(Math.atan2(-dy, Math.hypot(dx, dz)), first ? -1.0 : -0.22, first ? 1.0 : 0.95);
      this.camYaw = angleLerp(this.camYaw, ty, 1 - Math.exp(-3.6 * dt));
      this.camPitch = damp(this.camPitch, tp, 3.2, dt);
    }

    const camYaw = this.camYaw, pitch = this.camPitch;
    const sy = Math.sin(camYaw), cy = Math.cos(camYaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const lx = -sy * cp, ly = -sp, lz = -cy * cp; // 视线方向（世界）
    const dp = this._v1;

    const floorY = this.groundY + this.jumpY;
    if (first) {
      dp.set(this.px, floorY + 1.64, -this.py);
      this.camDistCur = 0;
    } else {
      this.zoomCur = damp(this.zoomCur, dialog ? Math.min(this.zoom, 4.7) : this.zoom, 6, dt);
      const want = this.zoomCur;
      const ox = dialog ? cy * 0.85 : 0;   // 对话时目标右移，让玩家偏在画面左侧
      const oz = dialog ? -sy * 0.85 : 0;
      const tx = this.px + ox, ty = floorY + 1.5, tz = -this.py + oz;
      const camFloor = this.groundY + 0.32;              // 相机不钻到脚下地面以下
      const camCeil = this.interiors.ceilAt(this.px, this.py); // 室内：相机不穿天花板
      const ceilLimit = camCeil - 0.26;
      let maxD = want;
      const steps = Math.max(4, Math.ceil(want / 0.28));
      for (let i = 1; i <= steps; i++) {
        const d = (i / steps) * want;
        const wx = tx - lx * d, wy = ty - ly * d, wz = tz - lz * d;
        if (wy < camFloor || wy > ceilLimit || this.collision.cameraBlocked(wx, -wz, wy, 0.3)) {
          maxD = Math.max(0.72, d - 0.34);
          break;
        }
      }
      if (maxD < this.camDistCur) this.camDistCur = maxD;
      else this.camDistCur = damp(this.camDistCur, maxD, 3.6, dt);
      const d = this.camDistCur;
      let cyPos = Math.max(camFloor + 0.02, ty - ly * d);
      if (ceilLimit < Infinity) cyPos = Math.min(cyPos, Math.max(camFloor + 0.02, ceilLimit));
      dp.set(tx - lx * d, cyPos, tz - lz * d);
    }

    if (!first && !this.intro) this.player.root.visible = this.camDistCur > 1.05;

    this._e1.set(-pitch, camYaw, 0, 'YXZ');
    const q = this._q1.setFromEuler(this._e1);

    if (this.intro) {
      this.intro.t += dt;
      const k = smoothstep(0, 1, clamp(this.intro.t / this.intro.dur, 0, 1));
      this.camera.position.lerpVectors(this.intro.fromPos, dp, k);
      this.camera.position.y += Math.sin(k * Math.PI) * 5.0;
      this.camera.quaternion.copy(this.intro.fromQuat).slerp(q, k);
      if (this.intro.t >= this.intro.dur) this.intro = null;
    } else {
      this.camera.position.copy(dp);
      this.camera.quaternion.copy(q);
    }
  }

  _miniInfo() {
    return { x: this.px, y: this.py, yaw: -this.camYaw };
  }
  npcMapList() {
    const out = [];
    for (const n of this.npcObjs) out.push({ x: n.def.x, y: n.def.y, name: n.def.name });
    return out;
  }

  updateZone(force = false) {
    // 室内优先显示室内区域名（教室显示教室名）
    const zone = this.interiors ? this.interiors.zoneAt(this.px, this.py) : null;
    if (zone) { this.hud.setZone(zone); return; }
    let best = null, bestV = Infinity;
    for (const z of ZONES) {
      const v = Math.hypot(this.px - z.x, this.py - z.y) / z.r;
      if (v < bestV) { bestV = v; best = z; }
    }
    const name = best && bestV < 1.7 ? best.name : '东林校园 · 漫步中';
    this.hud.setZone(name);
  }

  /* ================================================================== 主循环 */
  loop() {
    requestAnimationFrame(() => this.loop());
    const now = performance.now();
    let dt = (now - this.last) / 1000;
    this.last = now;
    if (!(dt > 0)) dt = 0.016;
    dt = Math.min(dt, 0.05);
    this.t += dt;
    this.frame++;

    try {
      this.update(dt);
      this.renderer.render(this.scene, this.camera);
    } catch (err) {
      // 避免单帧异常打断整个循环，但要在控制台里留下线索
      if (!this._errOnce) { this._errOnce = true; console.error('[loop]', err); }
    }
  }

  update(dt) {
    const st = this.state;

    if (st === 'title' || st === 'loading') {
      this.titleCamera(this.t);
      const ts = this.time.update(dt, ORIGIN, this.camera);
      this.audio.setNight(ts.window);
      this.interiors.update(dt, this.t, ts, this.px, this.py);
      this.props.update(dt, this.t, ts);
      this.terrain.update(dt, this.t);
      this.veg.update(dt, this.t, null);
      this.chars.update(dt, this.t, null, null);
      this.updateBeacons();
      return;
    }

    if (st === 'playing') {
      this.updatePlayer(dt);
    } else {
      this.speed = damp(this.speed, 0, 10, dt);
      this.animSpeed = damp(this.animSpeed, 0, 12, dt);
      if (!this.grounded) {
        this.vy -= 15.5 * dt;
        this.jumpY += this.vy * dt;
        if (this.jumpY <= 0) { this.jumpY = 0; this.vy = 0; this.grounded = true; }
      }
      this.updatePlayerVisual(dt);
    }

    this.updateCamera(dt);

    const pw = this._pw.set(this.px, 0, -this.py);
    const ts = this.time.update(dt, pw, this.camera);
    this.audio.setNight(ts.window);
    this.audio.update(dt);
    this.interiors.update(dt, this.t, ts, this.px, this.py);
    this.props.update(dt, this.t, ts);
    this.terrain.update(dt, this.t);
    this.veg.update(dt, this.t, pw);
    this.chars.update(dt, this.t, pw, this.talkingNpc ? this.talkingNpc.def.id : null);
    this.updateBeacons();
    this.hud.update(dt);

    if (st === 'playing') {
      if (!this.photo) this.updatePrompt();
      this.zoneTimer -= dt;
      if (this.zoneTimer <= 0) { this.zoneTimer = 0.25; this.updateZone(); }
    }

    const info = this._miniInfo();
    if (st !== 'map') this.hud.drawMini(info);
    if (st === 'map') {
      this.mapTimer -= dt;
      if (this.mapTimer <= 0) {
        this.mapTimer = 0.1;
        this.hud.drawBig(info, this.npcMapList());
      }
    }
  }

  /* ================================================================== 印记光柱 */
  buildBeacons() {
    // 柔光柱贴图：竖向渐隐 + 横向羽化
    const c = document.createElement('canvas');
    c.width = 64; c.height = 256;
    const g = c.getContext('2d');
    const lg = g.createLinearGradient(0, 256, 0, 0);
    lg.addColorStop(0, 'rgba(255,228,168,1)');
    lg.addColorStop(0.18, 'rgba(255,218,148,0.66)');
    lg.addColorStop(0.55, 'rgba(255,210,134,0.24)');
    lg.addColorStop(1, 'rgba(255,206,126,0)');
    g.fillStyle = lg; g.fillRect(0, 0, 64, 256);
    g.globalCompositeOperation = 'destination-in';
    const hg = g.createLinearGradient(0, 0, 64, 0);
    hg.addColorStop(0, 'rgba(0,0,0,0)');
    hg.addColorStop(0.38, 'rgba(0,0,0,0.55)');
    hg.addColorStop(0.5, 'rgba(0,0,0,1)');
    hg.addColorStop(0.62, 'rgba(0,0,0,0.55)');
    hg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = hg; g.fillRect(0, 0, 64, 256);
    const beamTex = new THREE.CanvasTexture(c);
    beamTex.colorSpace = THREE.SRGBColorSpace;

    // 地面柔光（俯视光晕）：白天也能一眼看出打卡点的位置
    const gc = document.createElement('canvas');
    gc.width = 128; gc.height = 128;
    const gg = gc.getContext('2d');
    const rg = gg.createRadialGradient(64, 64, 4, 64, 64, 62);
    rg.addColorStop(0, 'rgba(255,224,158,0.62)');
    rg.addColorStop(0.42, 'rgba(255,214,140,0.26)');
    rg.addColorStop(1, 'rgba(255,208,130,0)');
    gg.fillStyle = rg; gg.fillRect(0, 0, 128, 128);
    const glowTex = new THREE.CanvasTexture(gc);
    glowTex.colorSpace = THREE.SRGBColorSpace;

    const ringGeo = new THREE.RingGeometry(0.64, 0.78, 60); ringGeo.rotateX(-Math.PI / 2);
    const innerGeo = new THREE.CircleGeometry(0.64, 60); innerGeo.rotateX(-Math.PI / 2);
    const beamGeo = new THREE.PlaneGeometry(2.5, 10.5); beamGeo.translate(0, 5.25, 0);
    const glowGeo = new THREE.PlaneGeometry(6.0, 6.0); glowGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xf6cf80, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    const innerMat = new THREE.MeshBasicMaterial({ color: 0xf6cf80, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    const beamMat = new THREE.MeshBasicMaterial({ map: beamTex, color: 0xffcf88, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, opacity: 0.4, fog: false, toneMapped: false });
    const glowMat = new THREE.MeshBasicMaterial({ map: glowTex, color: 0xffcf88, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, opacity: 0.5, fog: false, toneMapped: false });

    const group = new THREE.Group();
    group.name = 'stampBeacons';
    this.scene.add(group);
    this.beacons = [];
    for (const st of STAMPS) {
      const gObj = new THREE.Group();
      gObj.position.set(st.x, this.interiors.heightAt(st.x, st.y) + 0.09, -st.y);
      const glow = new THREE.Mesh(glowGeo, glowMat); glow.position.y = 0.012; glow.renderOrder = 2; gObj.add(glow);
      const inner = new THREE.Mesh(innerGeo, innerMat); inner.renderOrder = 3; gObj.add(inner);
      const ring = new THREE.Mesh(ringGeo, ringMat); ring.renderOrder = 4; gObj.add(ring);
      const beam = new THREE.Mesh(beamGeo, beamMat); beam.position.y = 0.02; beam.renderOrder = 5; gObj.add(beam);
      group.add(gObj);
      const done = this.collected.has(st.id);
      gObj.visible = !done;
      this.beacons.push({ st, g: gObj, ring, inner, glow, beam, done });
    }
  }
  updateBeacons() {
    if (!this.beacons) return;
    const night = this.time.state ? this.time.state.lamp : 0;
    const bw = 2.5 + night * 0.6;
    for (let i = 0; i < this.beacons.length; i++) {
      const b = this.beacons[i];
      const done = this.collected.has(b.st.id);
      if (b.done !== done) { b.done = done; b.g.visible = !done; }
      if (done) continue;
      const p = 0.5 + 0.5 * Math.sin(this.t * 2.1 + i * 1.37);
      b.ring.scale.setScalar(1 + p * 0.1);
      b.glow.scale.setScalar(1 + p * 0.08);
      b.beam.rotation.y = this.camYaw;           // 面向相机
      b.beam.scale.x = bw * (1 + p * 0.08);
      b.beam.material.opacity = 0.46 + p * 0.16 + night * 0.26;
      b.glow.material.opacity = 0.42 + p * 0.14 + night * 0.16;
    }
  }

  /* ================================================================== 调试辅助 */
  debugTeleport(x, y, yawMapDeg = null, camYaw = null) {
    const r = this.collision.resolveMove(x, y, 0.4);
    this.px = r.x; this.py = r.y;
    if (yawMapDeg !== null) this.yaw = (yawMapDeg * Math.PI) / 180;
    if (camYaw !== null) this.camYaw = camYaw;
    this.intro = null;
    this.jumpY = 0; this.vy = 0; this.grounded = true;
    this.groundY = this.interiors.heightAt(this.px, this.py);
  }
}

// ---------------------------------------------------------------------------- 启动
const game = new Game();
window.addEventListener('error', (e) => { console.error('[window error]', e.message || e); });
game.boot().catch((err) => {
  console.error('[boot failed]', err);
  const step = document.getElementById('load-step');
  if (step) {
    step.textContent = '启动失败：' + (err && err.message ? err.message : err);
    step.style.color = '#f0a79d';
  }
});
