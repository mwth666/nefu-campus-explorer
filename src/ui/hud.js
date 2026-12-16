// 东林漫游 — UI 层：加载 / 开场 / HUD / 对话 / 打卡卡片 / 小地图 / 暂停设置 / 完成
import { STAMPS } from '../data/stamps.js';

const REF_FONT = '"Noto Serif SC","Source Han Serif SC","Songti SC","STSong","SimSun",serif';
const SANS = '"PingFang SC","Microsoft YaHei","Noto Sans SC",sans-serif';
const BASE = 1200; // 地图底图分辨率（方形，北朝上）

const LOAD_TIPS = [
  '初秋的东林，红松还是深绿，白桦已经金黄，五角枫染上了橙红。',
  '校园里有八处「东林印记」——走近它，按 E 盖下一枚印章。',
  '按 T 可以切换 午后 / 黄昏 / 夜晚，夜晚的主楼与图书馆会亮灯。',
  ' Shift 奔跑，空格跳跃，滚轮拉近拉远镜头，V 可切换第一人称。',
  '不知道往哪走？按 M 打开校园地图，发光的圆环就是打卡点。',
  '校园里散步的老师同学都可以聊两句，靠近他们按 E 就好。',
];

const ICON = {
  e: '<kbd>E</kbd>',
};

const TEMPLATE = `
  <!-- 加载 -->
  <div id="loading">
    <div class="load-inner">
      <div class="load-mark">东林</div>
      <h1 class="load-title">东林漫游</h1>
      <p class="load-sub">NORTHEAST FORESTRY UNIVERSITY · CAMPUS WALK</p>
      <div class="load-bar"><i id="load-fill"></i></div>
      <p class="load-step" id="load-step">正在铺开东林的地图…</p>
      <p class="load-tip" id="load-tip"></p>
    </div>
  </div>

  <!-- 开场 -->
  <div id="start" class="hidden">
    <div class="start-inner">
      <p class="start-eyebrow">东北林业大学 · 3D 校园漫游</p>
      <h1 class="start-title">东林漫游</h1>
      <p class="start-en">WANDER THE FOREST CAMPUS</p>
      <p class="start-lead">初秋的午后，从主楼前草坪出发。穿过林荫、绕过喷泉，在八处「东林印记」盖下印章，和校园里散步的人聊上几句。主楼、图书馆、丹青楼、锦绣楼、俭德园与森林博物馆的门都开着——走到门前按 <kbd>E</kbd>，或者直接走进去看看。</p>
      <button id="btn-start" class="btn-primary"><span>开始漫游</span></button>
      <p class="start-resume" id="start-resume"></p>
      <div class="start-keys">
        <div><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 行走</div>
        <div><kbd>Shift</kbd> 奔跑 · <kbd>空格</kbd> 跳跃</div>
        <div><kbd>鼠标</kbd> 转动视角</div>
        <div><kbd>E</kbd> 打卡 / 对话 / 走进建筑</div>
        <div><kbd>T</kbd> 切换时段</div>
        <div><kbd>M</kbd> 校园地图</div>
        <div><kbd>V</kbd> 第一 / 第三人称</div>
        <div><kbd>F</kbd> 拍照模式 · <kbd>Esc</kbd> 暂停</div>
      </div>
    </div>
    <div class="start-foot">地图数据 © OpenStreetMap contributors · 非官方校园漫游作品</div>
  </div>

  <!-- HUD -->
  <div id="hud" class="hidden">
    <div class="hud-top">
      <div class="hud-zone" id="hud-zone">
        <span class="zone-dot"></span>
        <div><b id="zone-name">主楼前草坪</b><small>NEFU · CAMPUS</small></div>
      </div>
      <div class="hud-clock">
        <b id="clock-time">15:40</b>
        <div class="clock-meta"><b id="clock-label">午后</b><small id="clock-weather">晴 · 16°C</small></div>
      </div>
      <div class="hud-stamps">
        <div class="stamps-head"><span>东林印记</span><b id="stamps-count">0 / 8</b></div>
        <div class="stamps-row" id="stamps-row"></div>
      </div>
    </div>

    <div class="hud-hint">
      <span><kbd>WASD</kbd> 移动</span>
      <span><kbd>Shift</kbd> 奔跑</span>
      <span><kbd>空格</kbd> 跳跃</span>
      <span><kbd>E</kbd> 交互</span>
      <span><kbd>T</kbd> 时段</span>
      <span><kbd>V</kbd> 视角</span>
      <span><kbd>M</kbd> 地图</span>
      <span><kbd>F</kbd> 拍照</span>
      <span><kbd>Esc</kbd> 暂停</span>
    </div>

    <div class="minimap-wrap">
      <canvas id="minimap" width="440" height="440"></canvas>
      <div class="minimap-cap"><span id="mini-zone">主楼前草坪</span><em>M 放大地图</em></div>
    </div>

    <div class="prompt" id="prompt"><kbd id="prompt-key">E</kbd><span id="prompt-text"></span></div>
    <div class="toast-stack" id="toasts"></div>
  </div>

  <div class="crosshair" id="crosshair"></div>
  <div class="photo-tag">拍照模式 · 按 F 退出</div>

  <!-- 对话 -->
  <div id="dialogue" class="hidden">
    <div class="dlg-panel">
      <button class="dlg-close" id="dlg-close" title="结束对话">×</button>
      <div class="dlg-avatar" id="dlg-avatar">周</div>
      <div class="dlg-main">
        <div class="dlg-head"><b id="dlg-name">周老师</b><span id="dlg-role">退休教师 · 林学</span></div>
        <p class="dlg-text"><span id="dlg-text"></span><span class="caret hidden" id="dlg-caret"></span></p>
      </div>
      <div class="dlg-next" id="dlg-next"><kbd>E</kbd> 继续 <span id="dlg-count">1 / 4</span></div>
    </div>
  </div>

  <!-- 打卡卡片 -->
  <div id="card-overlay" class="overlay hidden">
    <article class="card" id="card">
      <div class="card-side">
        <div class="card-seal" id="card-seal"><span id="card-numeral">壹</span></div>
        <div class="side-label">东林印记</div>
        <div class="side-en">NEFU · IMPRESSION</div>
      </div>
      <div class="card-body">
        <p class="card-eyebrow"><span id="card-en">MAIN BUILDING</span><span class="card-new hidden" id="card-new">新印记</span></p>
        <h2 class="card-title" id="card-title">主楼</h2>
        <p class="card-sub" id="card-sub"></p>
        <div class="card-tags" id="card-tags"></div>
        <div class="card-text" id="card-text"></div>
        <div class="card-fact"><b>小知识</b><p id="card-fact"></p></div>
        <div class="card-way"><b>怎么走</b><p id="card-way"></p></div>
        <div class="card-actions">
          <span class="card-progress" id="card-progress"></span>
          <button class="btn-primary" id="btn-card-close">收下这枚印记 <kbd>E</kbd></button>
        </div>
      </div>
    </article>
  </div>

  <!-- 小地图大图 -->
  <div id="map-overlay" class="overlay hidden">
    <div class="map-panel">
      <header>
        <div><h2>校园地图</h2><p>东北林业大学 · 东林漫游 · 北朝上</p></div>
        <button class="btn-ghost" data-close="map">关闭 <kbd>M</kbd></button>
      </header>
      <div class="map-body"><canvas id="bigmap" width="1200" height="1200"></canvas></div>
      <footer>
        <span><i class="leg-dot me"></i>你在这里</span>
        <span><i class="leg-dot done"></i>已盖章</span>
        <span><i class="leg-dot todo"></i>待打卡的东林印记</span>
        <span><i class="leg-dot npc"></i>校园里的人</span>
        <span style="margin-left:auto;color:var(--ink-faint)">点击空白处或按 M 关闭</span>
      </footer>
    </div>
  </div>

  <!-- 暂停 / 设置 -->
  <div id="pause" class="overlay hidden">
    <div class="pause-panel">
      <div class="pause-head">
        <div><h2>暂停</h2><p>东林漫游 · 林荫、楼宇和风都在等你回来</p></div>
        <button class="btn-ghost" id="btn-resume-top">继续 <kbd>Esc</kbd></button>
      </div>
      <div class="pause-grid">
        <div class="set-card">
          <h3>时段 <small>也可以按 T 快速切换</small></h3>
          <div class="seg" id="seg-time">
            <button data-time="0">午后</button><button data-time="1">黄昏</button><button data-time="2">夜晚</button>
          </div>
        </div>
        <div class="set-card">
          <h3>视角</h3>
          <div class="seg" id="seg-view">
            <button data-view="third">第三人称</button><button data-view="first">第一人称</button>
          </div>
        </div>
        <div class="set-card">
          <h3>画质 <small>植被密度下次进入生效</small></h3>
          <div class="seg" id="seg-quality">
            <button data-quality="high">高</button><button data-quality="standard">标准</button>
          </div>
        </div>
        <div class="set-card">
          <h3>鼠标灵敏度 <small id="sens-val">1.0</small></h3>
          <input type="range" id="rng-sens" min="0.4" max="2.4" step="0.1" value="1.0" />
        </div>
        <div class="set-card wide">
          <h3>音量 <small id="vol-val">70%</small></h3>
          <input type="range" id="rng-vol" min="0" max="1" step="0.05" value="0.7" />
        </div>
        <div class="set-card wide">
          <h3>操作说明</h3>
          <div class="keys-grid">
            <div><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 行走</div>
            <div><kbd>Shift</kbd> 奔跑</div>
            <div><kbd>空格</kbd> 跳跃</div>
            <div><kbd>鼠标</kbd> 转动视角（点击画面锁定）</div>
            <div><kbd>滚轮</kbd> 拉近 / 拉远</div>
            <div><kbd>E</kbd> 打卡 / 对话 / 走进建筑 / 继续</div>
            <div><kbd>T</kbd> 午后 / 黄昏 / 夜晚</div>
            <div><kbd>M</kbd> 校园地图</div>
            <div><kbd>V</kbd> 第一 / 第三人称</div>
            <div><kbd>F</kbd> 拍照模式（隐藏界面）</div>
            <div><kbd>Esc</kbd> 暂停 / 释放鼠标</div>
            <div><kbd>R</kbd> 在草坪上坐一会儿 / 起身</div>
          </div>
        </div>
      </div>
      <div class="pause-actions">
        <button class="btn-primary" id="btn-resume">继续漫游</button>
        <button class="btn-ghost danger" id="btn-reset">重置漫游记录</button>
      </div>
    </div>
  </div>

  <!-- 完成 -->
  <div id="complete-overlay" class="overlay hidden">
    <div class="complete-panel">
      <p class="kicker">ALL EIGHT IMPRESSIONS COLLECTED</p>
      <h2>八枚印记，尽收囊中</h2>
      <p>从主楼到文博楼，从校训石到知园——你已经把东林的初秋走了一遍。校园里还有没去过的小路、没听完的故事，随时可以再出发。</p>
      <div class="complete-seals" id="complete-seals"></div>
      <button class="btn-primary" id="btn-complete-close">继续漫游</button>
    </div>
  </div>
`;

export class HUD {
  constructor(campus, handlers = {}) {
    this.campus = campus;
    this.h = handlers;
    this.root = document.getElementById('ui');
    this.root.innerHTML = TEMPLATE;

    const $ = (id) => this.root.querySelector('#' + id);
    this.el = {
      loading: $('loading'), loadFill: $('load-fill'), loadStep: $('load-step'), loadTip: $('load-tip'),
      start: $('start'), btnStart: $('btn-start'), startResume: $('start-resume'),
      hud: $('hud'), hudZone: $('hud-zone'), zoneName: $('zone-name'), miniZone: $('mini-zone'),
      clockTime: $('clock-time'), clockLabel: $('clock-label'), clockWeather: $('clock-weather'),
      stampsCount: $('stamps-count'), stampsRow: $('stamps-row'),
      prompt: $('prompt'), promptText: $('prompt-text'), promptKey: $('prompt-key'), toasts: $('toasts'),
      dialogue: $('dialogue'), dlgAvatar: $('dlg-avatar'), dlgName: $('dlg-name'), dlgRole: $('dlg-role'),
      dlgText: $('dlg-text'), dlgCaret: $('dlg-caret'), dlgNext: $('dlg-next'), dlgCount: $('dlg-count'), dlgClose: $('dlg-close'),
      cardOverlay: $('card-overlay'), cardSeal: $('card-seal'), cardNumeral: $('card-numeral'), cardEn: $('card-en'),
      cardNew: $('card-new'), cardTitle: $('card-title'), cardSub: $('card-sub'), cardTags: $('card-tags'),
      cardText: $('card-text'), cardFact: $('card-fact'), cardWay: $('card-way'), cardProgress: $('card-progress'),
      btnCardClose: $('btn-card-close'), card: $('card'),
      mapOverlay: $('map-overlay'), minimap: $('minimap'), bigmap: $('bigmap'),
      pause: $('pause'), segTime: $('seg-time'), segView: $('seg-view'), segQuality: $('seg-quality'),
      rngSens: $('rng-sens'), rngVol: $('rng-vol'), sensVal: $('sens-val'), volVal: $('vol-val'),
      btnResume: $('btn-resume'), btnResumeTop: $('btn-resume-top'), btnReset: $('btn-reset'),
      completeOverlay: $('complete-overlay'), completeSeals: $('complete-seals'), btnCompleteClose: $('btn-complete-close'),
    };

    this.collected = new Set();
    this._zone = '';
    this._promptKey = null;
    this._resetArmed = 0;
    this._typeAcc = 0;
    this.dlg = null;
    this._tipIndex = Math.floor(Math.random() * LOAD_TIPS.length);
    this._tipTimer = setInterval(() => {
      if (this.el.loading.classList.contains('fade-out')) { clearInterval(this._tipTimer); return; }
      this._tipIndex = (this._tipIndex + 1) % LOAD_TIPS.length;
      this.el.loadTip.textContent = LOAD_TIPS[this._tipIndex];
    }, 3200);
    this.el.loadTip.textContent = LOAD_TIPS[this._tipIndex];

    this._buildStamps();
    this._bind();
    this._buildMapBase();
    this.miniCtx = this.el.minimap.getContext('2d');
    this.bigCtx = this.el.bigmap.getContext('2d');
  }

  /* ------------------------------------------------------------------ 基础 UI */
  _buildStamps() {
    this.el.stampsRow.innerHTML = STAMPS.map((s) => `<span class="seal" data-id="${s.id}" title="${s.title}">${s.numeral}</span>`).join('');
    this.el.completeSeals.innerHTML = STAMPS.map((s) => `<span class="seal on">${s.numeral}</span>`).join('');
    this.sealEls = new Map();
    this.el.stampsRow.querySelectorAll('.seal').forEach((n) => this.sealEls.set(n.dataset.id, n));
  }

  _bind() {
    const on = (el, ev, fn) => el && el.addEventListener(ev, fn);
    on(this.el.btnStart, 'click', (e) => { e.stopPropagation(); this.h.onStart && this.h.onStart(); });
    on(this.el.btnCardClose, 'click', (e) => { e.stopPropagation(); this.h.onCardClose && this.h.onCardClose(); });
    on(this.el.dlgClose, 'click', (e) => { e.stopPropagation(); this.h.onDialogueAbort && this.h.onDialogueAbort(); });
    on(this.el.btnResume, 'click', () => this.h.onResume && this.h.onResume());
    on(this.el.btnResumeTop, 'click', () => this.h.onResume && this.h.onResume());
    on(this.el.btnCompleteClose, 'click', () => this.h.onCompleteClose && this.h.onCompleteClose());
    on(this.el.btnReset, 'click', () => {
      const now = performance.now();
      if (now - this._resetArmed < 3200) {
        this._resetArmed = 0;
        this.el.btnReset.innerHTML = '重置漫游记录';
        this.h.onReset && this.h.onReset();
      } else {
        this._resetArmed = now;
        this.el.btnReset.innerHTML = '再点一次，确认清空印记与足迹';
        setTimeout(() => { if (performance.now() - this._resetArmed >= 3100) this.el.btnReset.innerHTML = '重置漫游记录'; }, 3300);
      }
    });
    on(this.el.segTime, 'click', (e) => {
      const b = e.target.closest('button[data-time]');
      if (b) this.h.onTime && this.h.onTime(Number(b.dataset.time));
    });
    on(this.el.segView, 'click', (e) => {
      const b = e.target.closest('button[data-view]');
      if (b) this.h.onView && this.h.onView(b.dataset.view);
    });
    on(this.el.segQuality, 'click', (e) => {
      const b = e.target.closest('button[data-quality]');
      if (b) this.h.onQuality && this.h.onQuality(b.dataset.quality);
    });
    const rng = (el, fn) => {
      const apply = () => {
        const v = Number(el.value);
        const pct = ((v - Number(el.min)) / (Number(el.max) - Number(el.min))) * 100;
        el.style.setProperty('--pct', pct + '%');
        fn(v);
      };
      el.addEventListener('input', apply);
      apply();
    };
    rng(this.el.rngSens, (v) => { this.el.sensVal.textContent = v.toFixed(1); this.h.onSens && this.h.onSens(v); });
    rng(this.el.rngVol, (v) => { this.el.volVal.textContent = Math.round(v * 100) + '%'; this.h.onVolume && this.h.onVolume(v); });
    this.el.mapOverlay.addEventListener('click', (e) => {
      if (e.target === this.el.mapOverlay || e.target.closest('[data-close="map"]')) this.h.onMapClose && this.h.onMapClose();
    });
    // 阻止覆盖层点击穿透到 canvas
    for (const el of [this.el.cardOverlay, this.el.pause, this.el.completeOverlay]) {
      el.addEventListener('click', (e) => { if (e.target === el && el !== this.el.cardOverlay) { /* 点击空白不关闭，避免误触 */ } });
    }
  }

  /* ------------------------------------------------------------------ 加载 / 开场 */
  setProgress(frac, text) {
    this.el.loadFill.style.width = Math.round(Math.max(0, Math.min(1, frac)) * 100) + '%';
    if (text) this.el.loadStep.textContent = text;
  }
  finishLoading() {
    this.el.loading.classList.add('fade-out');
    setTimeout(() => { this.el.loading.classList.add('hidden'); }, 800);
  }
  showStart(resumeText) {
    if (resumeText) this.el.startResume.innerHTML = resumeText; else this.el.startResume.textContent = '';
    this.el.start.classList.remove('hidden');
  }
  hideStart() { this.el.start.classList.add('hidden'); }

  showHUD() { this.el.hud.classList.remove('hidden'); this.el.hud.classList.remove('dimmed'); }
  hideHUD() { this.el.hud.classList.add('hidden'); }
  dimHUD(v) { this.el.hud.classList.toggle('dimmed', !!v); }

  setPhotoMode(on) {
    document.body.classList.toggle('photo', !!on);
  }

  /* ------------------------------------------------------------------ HUD 数据更新 */
  setZone(name) {
    if (!name || name === this._zone) return;
    this._zone = name;
    this.el.zoneName.textContent = name;
    this.el.miniZone.textContent = name;
    this.el.hudZone.classList.remove('swap');
    // 重启动画
    void this.el.hudZone.offsetWidth;
    this.el.hudZone.classList.add('swap');
  }
  setClock(preset) {
    this.el.clockTime.textContent = preset.clock;
    this.el.clockLabel.textContent = preset.label;
    this.el.clockWeather.textContent = preset.weather;
  }
  setStamps(ids, popId = null) {
    this.collected = new Set(ids);
    for (const s of STAMPS) {
      const el = this.sealEls.get(s.id);
      if (!el) continue;
      const has = this.collected.has(s.id);
      el.classList.toggle('on', has);
      if (popId === s.id) {
        el.classList.remove('pop');
        void el.offsetWidth;
        el.classList.add('pop');
      }
    }
    this.el.stampsCount.textContent = `${this.collected.size} / ${STAMPS.length}`;
  }
  setPrompt(key, text, sub) {
    const k = key + '|' + text + '|' + (sub || '');
    if (this._promptKey === k) return;
    this._promptKey = k;
    this.el.promptKey.textContent = key;
    this.el.promptText.innerHTML = `${text}${sub ? ` <em>${sub}</em>` : ''}`;
    this.el.prompt.classList.add('show');
  }
  hidePrompt() {
    if (this._promptKey === null) return;
    this._promptKey = null;
    this.el.prompt.classList.remove('show');
  }
  toast(html, ms = 2800) {
    const t = document.createElement('div');
    t.className = 'toast';
    t.innerHTML = `<i></i><span>${html}</span>`;
    this.el.toasts.appendChild(t);
    while (this.el.toasts.children.length > 3) this.el.toasts.firstChild.remove();
    setTimeout(() => {
      t.classList.add('out');
      setTimeout(() => t.remove(), 480);
    }, ms);
  }

  /* ------------------------------------------------------------------ 对话 */
  startDialogue(npc) {
    this.dlg = { npc, i: 0, chars: 0, len: npc.lines[0].length, done: false, blipTimer: 0 };
    this.el.dlgAvatar.textContent = npc.name.slice(0, 1);
    this.el.dlgName.textContent = npc.name;
    this.el.dlgRole.textContent = npc.role || '';
    this.el.dlgCount.textContent = `1 / ${npc.lines.length}`;
    this.el.dlgText.textContent = '';
    this.el.dlgCaret.classList.remove('hidden');
    this.el.dlgNext.classList.remove('ready');
    this.el.dialogue.classList.remove('hidden');
    this.hidePrompt();
  }
  /** 返回 'none' | 'skipped' | 'next' | 'finished' */
  advanceDialogue() {
    const d = this.dlg;
    if (!d) return 'none';
    if (d.chars < d.len) { d.chars = d.len; this._renderDialogue(); return 'skipped'; }
    if (d.i < d.npc.lines.length - 1) {
      d.i++;
      d.len = d.npc.lines[d.i].length;
      d.chars = 0;
      this.el.dlgCount.textContent = `${d.i + 1} / ${d.npc.lines.length}`;
      this.el.dlgNext.classList.remove('ready');
      this._renderDialogue();
      return 'next';
    }
    return 'finished';
  }
  endDialogue() {
    this.dlg = null;
    this.el.dialogue.classList.add('hidden');
  }
  _renderDialogue() {
    const d = this.dlg;
    if (!d) return;
    const line = d.npc.lines[d.i];
    const n = Math.floor(d.chars);
    d.done = n >= d.len;
    this.el.dlgText.textContent = line.slice(0, n);
    this.el.dlgCaret.classList.toggle('hidden', d.done);
    this.el.dlgNext.classList.toggle('ready', d.done);
  }
  updateDialogue(dt) {
    const d = this.dlg;
    if (!d || d.done) return;
    const before = Math.floor(d.chars);
    d.chars = Math.min(d.len, d.chars + dt * 42);
    const after = Math.floor(d.chars);
    if (after !== before) {
      this._renderDialogue();
      d.blipTimer -= (after - before);
      if (d.blipTimer <= 0) {
        d.blipTimer = 3;
        this.h.onBlip && this.h.onBlip();
      }
    }
  }
  isDialogueOpen() { return !!this.dlg; }

  /* ------------------------------------------------------------------ 打卡卡片 */
  showCard(stamp, { isNew = true, done = 1, total = 8 } = {}) {
    const e = this.el;
    e.cardSeal.classList.remove('stamp');
    void e.cardSeal.offsetWidth;
    e.cardSeal.classList.add('stamp');
    e.cardNumeral.textContent = stamp.numeral;
    e.cardEn.textContent = stamp.en;
    e.cardNew.classList.toggle('hidden', !isNew);
    e.cardTitle.textContent = stamp.cardTitle || stamp.title;
    e.cardSub.textContent = stamp.cardSub || '';
    e.cardTags.innerHTML = (stamp.tags || []).map((t) => `<span>${t}</span>`).join('');
    e.cardText.innerHTML = (stamp.body || '').split(/\n+/).filter(Boolean).map((p) => `<p>${p}</p>`).join('');
    e.cardFact.textContent = stamp.fact || '';
    e.cardWay.textContent = stamp.wayfinding || '';
    e.cardProgress.innerHTML = isNew
      ? `已收集 <b>${done} / ${total}</b> 枚东林印记`
      : `这枚印记早已收下 · 共 <b>${done} / ${total}</b> 枚`;
    e.cardOverlay.classList.remove('hidden');
    e.card.style.animation = 'none';
    void e.card.offsetWidth;
    e.card.style.animation = '';
  }
  hideCard() { this.el.cardOverlay.classList.add('hidden'); }
  isCardOpen() { return !this.el.cardOverlay.classList.contains('hidden'); }

  /* ------------------------------------------------------------------ 大图 / 暂停 / 完成 */
  openMap() { this.el.mapOverlay.classList.remove('hidden'); }
  closeMap() { this.el.mapOverlay.classList.add('hidden'); }
  isMapOpen() { return !this.el.mapOverlay.classList.contains('hidden'); }

  showPause() { this.el.pause.classList.remove('hidden'); }
  hidePause() { this.el.pause.classList.add('hidden'); }
  isPauseOpen() { return !this.el.pause.classList.contains('hidden'); }

  syncSettings(s) {
    const setOn = (container, attr, val) => {
      container.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset[attr] === String(val)));
    };
    setOn(this.el.segTime, 'time', s.timeIndex);
    setOn(this.el.segView, 'view', s.firstPerson ? 'first' : 'third');
    setOn(this.el.segQuality, 'quality', s.quality);
    const setRange = (el, v) => {
      el.value = v;
      const pct = ((v - Number(el.min)) / (Number(el.max) - Number(el.min))) * 100;
      el.style.setProperty('--pct', pct + '%');
    };
    setRange(this.el.rngSens, s.sens);
    setRange(this.el.rngVol, s.volume);
    this.el.sensVal.textContent = Number(s.sens).toFixed(1);
    this.el.volVal.textContent = Math.round(s.volume * 100) + '%';
  }

  showComplete() { this.el.completeOverlay.classList.remove('hidden'); }
  hideComplete() { this.el.completeOverlay.classList.add('hidden'); }
  isCompleteOpen() { return !this.el.completeOverlay.classList.contains('hidden'); }

  update(dt) {
    this.updateDialogue(dt);
  }

  /* ================================================================== 地图绘制 */
  _buildMapBase() {
    const C = this.campus;
    // 计算范围（以可行走边界 + 建筑为准）
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    const acc = (x, y) => { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; };
    for (const [x, y] of C.playBoundary) acc(x, y);
    for (const b of C.buildings) for (const [x, y] of b.poly) { if (x > -820 && x < 320 && y > -860 && y < 470) acc(x, y); }
    for (const w of C.water) for (const [x, y] of w.poly) acc(x, y);
    const pad = 34;
    const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
    const span = Math.max(maxX - minX, maxY - minY) + pad * 2;
    const s = BASE / span;
    this.tf = { cx, cy, span, s };
    this.mx = (x) => BASE / 2 + (x - cx) * s;
    this.my = (y) => BASE / 2 - (y - cy) * s;

    const base = document.createElement('canvas');
    base.width = BASE; base.height = BASE;
    const g = base.getContext('2d');

    // 背景
    const bg = g.createLinearGradient(0, 0, BASE, BASE);
    bg.addColorStop(0, '#0c1713'); bg.addColorStop(0.55, '#0f1c17'); bg.addColorStop(1, '#0a1411');
    g.fillStyle = bg; g.fillRect(0, 0, BASE, BASE);

    // 之后全部使用地图坐标系（米）绘制
    g.setTransform(s, 0, 0, -s, BASE / 2 - cx * s, BASE / 2 + cy * s);
    const tracePoly = (poly) => {
      g.beginPath();
      g.moveTo(poly[0][0], poly[0][1]);
      for (let i = 1; i < poly.length; i++) g.lineTo(poly[i][0], poly[i][1]);
      g.closePath();
    };

    // 校园轮廓
    tracePoly(C.playBoundary);
    g.fillStyle = '#172a22'; g.fill();
    g.lineJoin = 'round';
    g.strokeStyle = 'rgba(217,181,109,0.42)'; g.lineWidth = 1.6; g.stroke();

    // 绿地
    const greenCol = { wood: 'rgba(30,58,43,0.95)', lawn: 'rgba(40,72,50,0.72)', grass: 'rgba(34,64,47,0.6)', meadow: 'rgba(44,74,50,0.7)' };
    for (const gr of C.greens) {
      tracePoly(gr.poly);
      g.fillStyle = greenCol[gr.kind] || 'rgba(34,64,47,0.6)';
      g.fill();
    }

    // 水面
    for (const w of C.water) {
      tracePoly(w.poly);
      g.fillStyle = '#1f4257'; g.fill();
      g.strokeStyle = 'rgba(110,170,200,0.45)'; g.lineWidth = 1.0; g.stroke();
    }

    // 运动场地
    const sportCol = { basketball: '#7a4a3b', tennis: '#356254', volleyball: '#7c5c40', soccer: '#3b7448' };
    for (const sp of C.sports) {
      tracePoly(sp.poly);
      const isTrack = /体育场/.test(sp.name || '') || (sp.leisure === 'pitch' && !sp.sport);
      g.fillStyle = isTrack ? '#7a3a30' : (sportCol[sp.sport] || '#3b7448');
      g.fill();
      g.strokeStyle = 'rgba(245,239,226,0.22)'; g.lineWidth = 0.8; g.stroke();
    }

    // 道路：先画深色描边，再画路面
    const kindCol = { veh: '#59616b', ped: '#93897a' };
    const sorted = [...C.roads].sort((a, b) => b.w - a.w);
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (const r of sorted) {
      if (!r.pts || r.pts.length < 2) continue;
      g.beginPath(); g.moveTo(r.pts[0][0], r.pts[0][1]);
      for (let i = 1; i < r.pts.length; i++) g.lineTo(r.pts[i][0], r.pts[i][1]);
      g.strokeStyle = 'rgba(8,14,12,0.85)'; g.lineWidth = r.w + 2.2; g.stroke();
    }
    for (const r of sorted) {
      if (!r.pts || r.pts.length < 2) continue;
      g.beginPath(); g.moveTo(r.pts[0][0], r.pts[0][1]);
      for (let i = 1; i < r.pts.length; i++) g.lineTo(r.pts[i][0], r.pts[i][1]);
      g.strokeStyle = r.name === '春华路' ? '#a3917a' : (kindCol[r.kind] || '#6b6f74');
      g.lineWidth = r.w * (r.kind === 'ped' ? 0.82 : 0.74); g.stroke();
    }

    // 建筑
    for (const b of C.buildings) {
      if (b.poly.length < 3) continue;
      tracePoly(b.poly);
      g.fillStyle = b.hero ? '#ead9b4' : (b.inside ? '#b6a98f' : '#5d5a52');
      g.fill();
      g.strokeStyle = b.hero ? '#fff3d8' : 'rgba(20,26,24,0.75)';
      g.lineWidth = b.hero ? 1.3 : 0.8;
      g.stroke();
    }

    this.base = base;
  }

  /** 把世界（地图米）坐标画到 canvas 上统一用 1200 空间 */
  _drawMarkers(ctx, player, opts = {}) {
    const C = this.campus, tf = this.tf;
    const tx = (x) => BASE / 2 + (x - tf.cx) * tf.s;
    const ty = (y) => BASE / 2 - (y - tf.cy) * tf.s;
    const big = !!opts.big;
    const now = performance.now() / 1000;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    // ---- NPC 小点（仅大图）
    if (big && opts.npcs) {
      for (const n of opts.npcs) {
        const x = tx(n.x), y = ty(n.y);
        ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2);
        ctx.fillStyle = '#7fd1c0'; ctx.fill();
        ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(9,20,17,0.9)'; ctx.stroke();
        if (opts.npcNames) {
          ctx.font = `600 17px ${SANS}`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
          ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(9,16,13,0.85)'; ctx.strokeText(n.name, x, y + 11);
          ctx.fillStyle = 'rgba(215,240,234,0.92)'; ctx.fillText(n.name, x, y + 11);
        }
      }
    }

    // ---- 打卡点
    for (const st of STAMPS) {
      const x = tx(st.x), y = ty(st.y);
      const has = this.collected.has(st.id);
      const R = big ? 25 : 44;
      if (has) {
        ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2);
        ctx.fillStyle = '#b43b2c'; ctx.fill();
        ctx.lineWidth = big ? 3 : 6; ctx.strokeStyle = 'rgba(255,236,214,0.85)'; ctx.stroke();
        ctx.fillStyle = '#fff3e0';
      } else {
        const pulse = 0.5 + 0.5 * Math.sin(now * 2.6 + st.order);
        ctx.beginPath(); ctx.arc(x, y, R + (big ? 9 : 16) * (0.4 + pulse * 0.6), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(217,181,109,${0.10 + pulse * 0.10})`; ctx.fill();
        ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(10,18,15,0.86)'; ctx.fill();
        ctx.setLineDash(big ? [8, 6] : [14, 10]);
        ctx.lineWidth = big ? 3.5 : 7; ctx.strokeStyle = '#e6c47f'; ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#f0d39a';
      }
      ctx.font = `700 ${big ? 24 : 44}px ${REF_FONT}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(st.numeral, x, y + (big ? 1 : 2));

      if (big && opts.labels) {
        const title = st.title;
        ctx.font = `700 22px ${REF_FONT}`;
        const right = x < BASE - 190;
        const lx = right ? x + R + 12 : x - R - 12;
        ctx.textAlign = right ? 'left' : 'right'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(8,14,12,0.9)';
        ctx.strokeText(title, lx, y);
        ctx.fillStyle = has ? '#f3d7a0' : '#f6efe0';
        ctx.fillText(title, lx, y);
      }
    }

    // ---- 玩家：视野扇形 + 箭头
    if (player) {
      const px = tx(player.x), py = ty(player.y);
      const fx = Math.sin(player.yaw), fy = Math.cos(player.yaw); // 地图坐标下的朝向
      const ang = Math.atan2(-fy, fx); // 屏幕空间角度（y 翻转）
      const cone = big ? 150 : 250;
      const grad = ctx.createRadialGradient(px, py, 6, px, py, cone);
      grad.addColorStop(0, 'rgba(243,216,159,0.34)');
      grad.addColorStop(1, 'rgba(243,216,159,0)');
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.arc(px, py, cone, ang - 0.52, ang + 0.52);
      ctx.closePath();
      ctx.fillStyle = grad; ctx.fill();

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(ang);
      const k = big ? 1 : 1.9;
      // 光晕
      ctx.beginPath(); ctx.arc(0, 0, 34 * k, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(243,216,159,0.16)'; ctx.fill();
      // 箭头
      ctx.beginPath();
      ctx.moveTo(26 * k, 0); ctx.lineTo(-16 * k, -17 * k); ctx.lineTo(-7 * k, 0); ctx.lineTo(-16 * k, 17 * k);
      ctx.closePath();
      ctx.fillStyle = '#fff3d6'; ctx.fill();
      ctx.lineWidth = 4.5 * (big ? 1 : 1.7); ctx.strokeStyle = '#1b1710'; ctx.lineJoin = 'round'; ctx.stroke();
      ctx.restore();
    }

    // ---- 指北针（大图）
    if (big) {
      const cx = BASE - 74, cy = 74;
      ctx.beginPath(); ctx.arc(cx, cy, 40, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(10,18,15,0.78)'; ctx.fill();
      ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(217,181,109,0.5)'; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx, cy - 26); ctx.lineTo(cx + 10, cy + 8); ctx.lineTo(cx, cy + 1); ctx.lineTo(cx - 10, cy + 8); ctx.closePath();
      ctx.fillStyle = '#f0d39a'; ctx.fill();
      ctx.font = `700 20px ${REF_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#f6efe0'; ctx.fillText('北', cx, cy + 21);
    }

    // ---- 比例尺（大图）
    if (big) {
      const lenM = 100, lenPx = lenM * tf.s;
      const x0 = 48, y0 = BASE - 46;
      ctx.strokeStyle = 'rgba(245,239,226,0.8)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x0, y0 - 8); ctx.lineTo(x0, y0); ctx.lineTo(x0 + lenPx, y0); ctx.lineTo(x0 + lenPx, y0 - 8); ctx.stroke();
      ctx.font = `600 19px ${SANS}`; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
      ctx.fillStyle = 'rgba(245,239,226,0.85)'; ctx.fillText('100 米', x0 + lenPx + 12, y0 + 2);
    }

    ctx.restore();
  }

  /** 每帧绘制小地图（画布 440×440，内部用 1200 空间坐标 + 缩放） */
  drawMini(player) {
    const ctx = this.miniCtx;
    const size = this.el.minimap.width;
    const k = size / BASE;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(this.base, 0, 0, size, size);
    ctx.setTransform(k, 0, 0, k, 0, 0);
    this._drawMarkers(ctx, player, { big: false });
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // 暗角
    const vg = ctx.createRadialGradient(size / 2, size / 2, size * 0.34, size / 2, size / 2, size * 0.72);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.34)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, size, size);
  }

  drawBig(player, npcs) {
    const ctx = this.bigCtx;
    const size = BASE;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(this.base, 0, 0);
    this._drawMarkers(ctx, player, { big: true, labels: true, npcs });
  }
}
