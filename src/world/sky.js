import * as THREE from 'three';
import { clamp, damp, lerp } from './util.js';

const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
}
`;

const SKY_FRAG = /* glsl */ `
precision highp float;
varying vec3 vDir;
uniform vec3 uSunDir;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uGround;
uniform vec3 uSunColor;
uniform vec3 uCloudLit;
uniform vec3 uCloudDark;
uniform float uTime;
uniform float uCloudCover;
uniform float uCloudOpacity;
uniform float uStars;
uniform float uNight;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float fbm(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 5; i++) {
    s += a * noise(p);
    p = rot * p * 2.03 + 11.7;
    a *= 0.5;
  }
  return s;
}

void main() {
  vec3 dir = normalize(vDir);
  float up = dir.y;
  vec3 sunDir = normalize(uSunDir);
  float sd = max(dot(dir, sunDir), 0.0);

  // base sky gradient
  vec3 col = mix(uHorizon, uZenith, pow(clamp(up, 0.0, 1.0), 0.48));

  // warm/cool scattering around the sun
  col += uSunColor * (pow(sd, 5.0) * 0.10 + pow(sd, 28.0) * 0.32);
  col += uSunColor * smoothstep(0.99955, 0.99985, sd) * 5.0;
  col += uSunColor * pow(sd, 650.0) * 2.2;

  // horizon haze
  float haze = exp(-max(up, 0.0) * 7.5);
  col = mix(col, uHorizon * 1.05, haze * 0.5);

  // clouds projected on a virtual dome
  if (up > -0.01) {
    vec2 cuv = dir.xz / (max(up, 0.0) + 0.18);
    cuv = cuv * 0.5 + vec2(uTime * 0.0045, uTime * 0.0018);
    float n1 = fbm(cuv * 1.15);
    float n2 = fbm(cuv * 2.6 + 5.2);
    float n3 = fbm(cuv * 5.4 - 2.1);
    float f = n1 * 0.62 + n2 * 0.27 + n3 * 0.11;
    float cover = smoothstep(uCloudCover, uCloudCover + 0.2, f);
    float density = smoothstep(uCloudCover + 0.06, uCloudCover + 0.34, f);
    float sunSide = clamp(0.5 + 0.5 * dot(normalize(vec3(dir.x, 0.25, dir.z)), sunDir), 0.0, 1.0);
    float silver = pow(sd, 7.0) * 0.9;
    vec3 cloudCol = mix(uCloudDark, uCloudLit, clamp(0.35 + sunSide * 0.45 + density * 0.25, 0.0, 1.0));
    cloudCol = mix(cloudCol, cloudCol + uSunColor * 0.55, silver * (1.0 - density * 0.5));
    // self shadowed bottoms: darker where noise is low (edges)
    cloudCol = mix(cloudCol, uCloudDark * 0.86, (1.0 - density) * 0.45);
    float fade = smoothstep(0.0, 0.16, up);
    // avoid harsh horizon band
    cover *= mix(0.45, 1.0, smoothstep(0.02, 0.3, up));
    col = mix(col, cloudCol, cover * uCloudOpacity * fade);
  }

  // stars
  if (uStars > 0.001 && up > 0.0) {
    vec2 sp = dir.xz / (up + 0.32) * 120.0;
    vec2 id = floor(sp);
    vec2 fp = fract(sp) - 0.5;
    float h = hash(id);
    float twinkle = 0.65 + 0.35 * sin(uTime * 2.4 + h * 80.0);
    float star = step(0.982, h) * pow(max(0.0, 1.0 - length(fp) * 3.0), 2.0) * twinkle;
    col += vec3(0.82, 0.88, 1.0) * star * uStars * smoothstep(0.02, 0.25, up) * 2.6;
  }

  // below horizon
  col = mix(col, uGround, smoothstep(0.015, -0.10, up));

  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

function dirFromAzEl(azDeg, elDeg) {
  const az = (azDeg * Math.PI) / 180;
  const el = (elDeg * Math.PI) / 180;
  return new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();
}

export const TIME_PRESETS = [
  {
    id: 'day', label: '午后', clock: '15:40', weather: '晴 · 16°C', note: '初秋的日光穿过白桦林',
    sunAz: 226, sunEl: 33, sunColor: '#ffeccd', sunInt: 3.6,
    hemiSky: '#b9d4ff', hemiGround: '#8b7d66', hemiInt: 0.72,
    ambient: '#7d94b5', ambientInt: 0.20,
    fog: '#ccdbe8', fogNear: 130, fogFar: 980, exposure: 0.98, envInt: 0.72,
    zenith: '#2a5eb5', horizon: '#c8dcec', groundCol: '#8e9da4', cloudLit: '#ffffff', cloudDark: '#93a8bf',
    cloudCover: 0.455, cloudOpacity: 0.94, stars: 0, window: 0, lamp: 0,
  },
  {
    id: 'dusk', label: '黄昏', clock: '17:35', weather: '晴 · 9°C', note: '晚霞把主楼染成暖金色',
    sunAz: 258, sunEl: 7.5, sunColor: '#ff9d5c', sunInt: 3.3,
    hemiSky: '#ffcda5', hemiGround: '#51403c', hemiInt: 0.52,
    ambient: '#8f6c72', ambientInt: 0.16,
    fog: '#e0a17e', fogNear: 110, fogFar: 760, exposure: 1.0, envInt: 0.52,
    zenith: '#293b7c', horizon: '#f0a26f', groundCol: '#6d5e5e', cloudLit: '#ffc594', cloudDark: '#755a77',
    cloudCover: 0.455, cloudOpacity: 0.95, stars: 0.12, window: 0.55, lamp: 0.75,
  },
  {
    id: 'night', label: '夜晚', clock: '21:10', weather: '晴 · 4°C', note: '灯火与星光落在东林的夜里',
    sunAz: 152, sunEl: 46, sunColor: '#a9c3ff', sunInt: 0.62,
    hemiSky: '#2c426f', hemiGround: '#0b1016', hemiInt: 0.34,
    ambient: '#1b2c50', ambientInt: 0.24,
    fog: '#0c1626', fogNear: 70, fogFar: 560, exposure: 1.22, envInt: 0.2,
    zenith: '#040816', horizon: '#13233d', groundCol: '#0a111c', cloudLit: '#3a4a70', cloudDark: '#080d18',
    cloudCover: 0.5, cloudOpacity: 0.78, stars: 1.0, window: 0.95, lamp: 1.0,
  },
];

export class TimeSystem {
  constructor(scene, renderer, facadeMaterials) {
    this.scene = scene;
    this.renderer = renderer;
    this.facadeMaterials = facadeMaterials || [];
    this.index = 0;
    this.time = 0;

    const uniforms = {
      uSunDir: { value: new THREE.Vector3(0, 0.5, 0.5) },
      uZenith: { value: new THREE.Color('#2a5eb5') },
      uHorizon: { value: new THREE.Color('#c8dcec') },
      uGround: { value: new THREE.Color('#8e9da4') },
      uSunColor: { value: new THREE.Color('#ffeccd') },
      uCloudLit: { value: new THREE.Color('#ffffff') },
      uCloudDark: { value: new THREE.Color('#93a8bf') },
      uTime: { value: 0 },
      uCloudCover: { value: 0.5 },
      uCloudOpacity: { value: 0.9 },
      uStars: { value: 0 },
      uNight: { value: 0 },
    };
    this.uniforms = uniforms;
    const skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      uniforms,
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: true,
      fog: false,
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(3600, 48, 24), skyMat);
    sky.frustumCulled = false;
    sky.renderOrder = -20;
    sky.matrixAutoUpdate = true;
    scene.add(sky);
    this.skyMesh = sky;

    // lights
    const hemi = new THREE.HemisphereLight('#b9d4ff', '#8b7d66', 0.72);
    scene.add(hemi);
    const ambient = new THREE.AmbientLight('#7d94b5', 0.2);
    scene.add(ambient);
    const sun = new THREE.DirectionalLight('#ffeccd', 3.6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -92;
    sun.shadow.camera.right = 92;
    sun.shadow.camera.top = 92;
    sun.shadow.camera.bottom = -92;
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 420;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.055;
    sun.shadow.radius = 2.5;
    scene.add(sun);
    scene.add(sun.target);
    this.sun = sun;
    this.hemi = hemi;
    this.ambient = ambient;

    // current interpolated state
    this.cur = this._makeState(TIME_PRESETS[0]);
    this.target = this._makeState(TIME_PRESETS[0]);
    scene.fog = new THREE.Fog(this.cur.fog.clone(), this.cur.fogNear, this.cur.fogFar);
    this.applied = this._apply(this.cur, 0, true);
    this.state = this.applied;
  }

  _makeState(p) {
    return {
      sunDir: dirFromAzEl(p.sunAz, p.sunEl),
      sunColor: new THREE.Color(p.sunColor),
      sunInt: p.sunInt,
      hemiSky: new THREE.Color(p.hemiSky), hemiGround: new THREE.Color(p.hemiGround), hemiInt: p.hemiInt,
      ambient: new THREE.Color(p.ambient), ambientInt: p.ambientInt,
      fog: new THREE.Color(p.fog), fogNear: p.fogNear, fogFar: p.fogFar,
      exposure: p.exposure, envInt: p.envInt,
      zenith: new THREE.Color(p.zenith), horizon: new THREE.Color(p.horizon), groundCol: new THREE.Color(p.groundCol),
      cloudLit: new THREE.Color(p.cloudLit), cloudDark: new THREE.Color(p.cloudDark),
      cloudCover: p.cloudCover, cloudOpacity: p.cloudOpacity, stars: p.stars, window: p.window, lamp: p.lamp,
    };
  }

  setPreset(index, instant = false) {
    this.index = ((index % TIME_PRESETS.length) + TIME_PRESETS.length) % TIME_PRESETS.length;
    this.target = this._makeState(TIME_PRESETS[this.index]);
    if (instant) {
      this.cur = this._makeState(TIME_PRESETS[this.index]);
    }
    return TIME_PRESETS[this.index];
  }
  get preset() { return TIME_PRESETS[this.index]; }

  _apply(cur, t, instant) {
    const k = instant ? 1 : t;
    const s = this.uniforms;
    const u = s.uSunDir.value.copy(cur.sunDir);
    s.uZenith.value.copy(cur.zenith);
    s.uHorizon.value.copy(cur.horizon);
    s.uGround.value.copy(cur.groundCol);
    s.uSunColor.value.copy(cur.sunColor);
    s.uCloudLit.value.copy(cur.cloudLit);
    s.uCloudDark.value.copy(cur.cloudDark);
    s.uCloudCover.value = cur.cloudCover;
    s.uCloudOpacity.value = cur.cloudOpacity;
    s.uStars.value = cur.stars;
    s.uNight.value = cur.window;

    this.sun.color.copy(cur.sunColor);
    this.sun.intensity = cur.sunInt;
    this.hemi.color.copy(cur.hemiSky);
    this.hemi.groundColor.copy(cur.hemiGround);
    this.hemi.intensity = cur.hemiInt;
    this.ambient.color.copy(cur.ambient);
    this.ambient.intensity = cur.ambientInt;
    this.scene.fog.color.copy(cur.fog);
    this.scene.fog.near = cur.fogNear;
    this.scene.fog.far = cur.fogFar;
    this.renderer.toneMappingExposure = cur.exposure;
    this.scene.environmentIntensity = cur.envInt;
    for (const fm of this.facadeMaterials) {
      fm.emissiveIntensity = cur.window * 1.5;
    }
    return {
      sunDir: u, sunColor: cur.sunColor, sunInt: cur.sunInt, window: cur.window, lamp: cur.lamp,
      stars: cur.stars, exposure: cur.exposure, envInt: cur.envInt, fog: cur.fog,
    };
  }

  update(dt, playerPos, camera) {
    this.time += dt;
    this.uniforms.uTime.value = this.time;
    const rate = 1 - Math.exp(-2.8 * dt);
    const c = this.cur, tg = this.target;
    c.sunDir.lerp(tg.sunDir, rate);
    if (c.sunDir.lengthSq() < 1e-4) c.sunDir.copy(tg.sunDir);
    c.sunDir.normalize();
    c.sunColor.lerp(tg.sunColor, rate);
    c.sunInt = lerp(c.sunInt, tg.sunInt, rate);
    c.hemiSky.lerp(tg.hemiSky, rate); c.hemiGround.lerp(tg.hemiGround, rate);
    c.hemiInt = lerp(c.hemiInt, tg.hemiInt, rate);
    c.ambient.lerp(tg.ambient, rate); c.ambientInt = lerp(c.ambientInt, tg.ambientInt, rate);
    c.fog.lerp(tg.fog, rate); c.fogNear = lerp(c.fogNear, tg.fogNear, rate); c.fogFar = lerp(c.fogFar, tg.fogFar, rate);
    c.exposure = lerp(c.exposure, tg.exposure, rate); c.envInt = lerp(c.envInt, tg.envInt, rate);
    c.zenith.lerp(tg.zenith, rate); c.horizon.lerp(tg.horizon, rate); c.groundCol.lerp(tg.groundCol, rate);
    c.cloudLit.lerp(tg.cloudLit, rate); c.cloudDark.lerp(tg.cloudDark, rate);
    c.cloudCover = lerp(c.cloudCover, tg.cloudCover, rate); c.cloudOpacity = lerp(c.cloudOpacity, tg.cloudOpacity, rate);
    c.stars = lerp(c.stars, tg.stars, rate); c.window = lerp(c.window, tg.window, rate); c.lamp = lerp(c.lamp, tg.lamp, rate);

    this.state = this._apply(c, 0, false);
    // keep the sky centred on the camera
    this.skyMesh.position.copy(camera.position);
    // shadow frustum follows the player
    if (playerPos) {
      const d = c.sunDir;
      this.sun.target.position.set(playerPos.x, 0, playerPos.z);
      this.sun.position.set(playerPos.x + d.x * 190, d.y * 190, playerPos.z + d.z * 190);
      this.sun.target.updateMatrixWorld();
    }
    return this.state;
  }
}
