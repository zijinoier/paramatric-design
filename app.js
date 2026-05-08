/* ═══════════════════════════════════════════════════════════
   app.js — Three.js 场景 + UI 事件处理
   ═══════════════════════════════════════════════════════════ */

// ── 默认参数 ───────────────────────────────────────────────
const DEFAULTS = {
  stool: {
    seat_radius:0.75, seat_thickness:0.10, seat_height:1.80,
    num_legs:3, leg_radius:0.060, leg_tilt_deg:8.0, leg_spread:0.25,
    seat_shape:'circle', leg_style:'flared',
    has_stretcher:false, stretcher_height:0.60, stretcher_radius:0.030,
  },
  egg: {
    egg_width:0.65, egg_depth:0.70, egg_tall:0.88, open_angle:110,
    pedestal_height:0.45, base_radius:0.46, seat_height:1.15, cushion_thickness:0.08,
  },
  windsor: {
    seat_radius:0.28, seat_height:1.10, seat_thickness:0.07,
    bow_height:0.55, bow_width:0.26, spindle_count:7, spindle_radius:0.012,
    leg_radius:0.022, leg_splay:0.14, stretcher_height:0.38,
  },
};

let curType   = 'stool';
let curParams = { ...DEFAULTS.stool };

// ── Three.js 初始化 ────────────────────────────────────────
const canvas   = document.getElementById('canvas');
const vp       = document.getElementById('viewport');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type    = THREE.PCFSoftShadowMap;
renderer.localClippingEnabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.35;
renderer.outputEncoding = THREE.sRGBEncoding;

const scene = new THREE.Scene();
scene.fog   = new THREE.FogExp2(0x06090f, 0.055);

const camera = new THREE.PerspectiveCamera(42, 1, 0.01, 60);
camera.position.set(2.8, 2.2, 2.8);

const controls = new THREE.OrbitControls(camera, renderer.domElement);
controls.enableDamping   = true;
controls.dampingFactor   = 0.06;
controls.minDistance     = 0.5;
controls.maxDistance     = 12;
controls.autoRotate      = true;
controls.autoRotateSpeed = 0.7;
controls.target.set(0, 0.9, 0);
controls.update();

// ── 渐变背景穹顶 ──────────────────────────────────────────
const bgMesh = new THREE.Mesh(
  new THREE.SphereGeometry(28, 32, 16),
  new THREE.ShaderMaterial({
    uniforms: {
      topColor:    { value: new THREE.Color(0x03050b) },
      midColor:    { value: new THREE.Color(0x08101e) },
      bottomColor: { value: new THREE.Color(0x0c1628) },
    },
    vertexShader: `
      varying float vY;
      void main(){ vY = position.y; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }
    `,
    fragmentShader: `
      uniform vec3 topColor, midColor, bottomColor;
      varying float vY;
      void main(){
        float t = clamp(vY / 20.0, -1.0, 1.0);
        vec3 col = t > 0.0 ? mix(midColor, topColor, t) : mix(midColor, bottomColor, -t);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
  })
);
scene.add(bgMesh);

// ── 抛光地面（高金属感反射）──────────────────────────────
const floorMat = new THREE.MeshStandardMaterial({
  color: 0x070a11, roughness: 0.06, metalness: 0.90,
});
const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), floorMat);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

// 地面网格（悬浮一点点，避免 z-fighting）
const gridHelper = new THREE.GridHelper(10, 40, 0x182038, 0x0d1422);
gridHelper.position.y = 0.001;
scene.add(gridHelper);

// 聚光投影池（地面中心发光晕圈）
const poolMesh = new THREE.Mesh(
  new THREE.CircleGeometry(1.5, 64),
  new THREE.MeshBasicMaterial({ color: 0x1a2e50, transparent: true, opacity: 0.55, depthWrite: false })
);
poolMesh.rotation.x = -Math.PI / 2;
poolMesh.position.y = 0.003;
scene.add(poolMesh);

// 内圈高光晕
const innerPool = new THREE.Mesh(
  new THREE.CircleGeometry(0.55, 48),
  new THREE.MeshBasicMaterial({ color: 0x2a4870, transparent: true, opacity: 0.45, depthWrite: false })
);
innerPool.rotation.x = -Math.PI / 2;
innerPool.position.y = 0.004;
scene.add(innerPool);

// ── 灯光 ─────────────────────────────────────────────────
// 0. 暗环境光（极低，避免死黑）
scene.add(new THREE.AmbientLight(0x060c1a, 1.0));

// 1. 主 Spot（暖白，模拟摄影棚顶光，产生阴影）
const keySpot = new THREE.SpotLight(0xffeedd, 5.5);
keySpot.position.set(-3.5, 8.0, 3.0);
keySpot.target.position.set(0, 0.8, 0);
keySpot.angle       = 0.28;
keySpot.penumbra    = 0.55;
keySpot.decay       = 1.8;
keySpot.distance    = 22;
keySpot.castShadow  = true;
keySpot.shadow.mapSize.set(2048, 2048);
keySpot.shadow.bias = -0.0008;
keySpot.shadow.camera.near = 1; keySpot.shadow.camera.far = 25;
scene.add(keySpot, keySpot.target);

// 2. 辅助 Spot（冷蓝，右侧补光，无阴影）
const fillSpot = new THREE.SpotLight(0xb8ccff, 2.2);
fillSpot.position.set(4.5, 6.0, -0.5);
fillSpot.target.position.set(0, 0.9, 0);
fillSpot.angle    = 0.45;
fillSpot.penumbra = 0.80;
fillSpot.decay    = 2.0;
fillSpot.distance = 18;
scene.add(fillSpot, fillSpot.target);

// 3. 背面轮廓光（紫蓝色 Rim light）
const rimLight = new THREE.DirectionalLight(0x5560e8, 0.70);
rimLight.position.set(0.8, 3.5, -6);
scene.add(rimLight);

// 4. 地面暖反弹（橙色，模拟地板反射暖光）
const bounceLight = new THREE.PointLight(0xff5520, 0.55, 5.0, 2.2);
bounceLight.position.set(0.3, 0.08, 0.9);
scene.add(bounceLight);

// 5. 顶部轻柔蓝天光（补充天光氛围）
const skyFill = new THREE.DirectionalLight(0x304060, 0.35);
skyFill.position.set(0, 8, 0);
scene.add(skyFill);

// 家具组
let furnitureGroup = new THREE.Group();
scene.add(furnitureGroup);

// 机器人虚影 & 充电基座（Windsor 专用）
let robotGhostGroup = new THREE.Group();
let chargingDockGroup = new THREE.Group();
scene.add(robotGhostGroup);
scene.add(chargingDockGroup);

// 充电臂动画状态（0=折叠, 1=展开）
let armProgress    = 0;
let armTarget      = 0;
let dockArmGroup   = null;

// 走路→坐下动画
const _walkState = {
  phase: 'idle',  // 'idle' | 'walking' | 'sitting' | 'seated'
  walkT: 0,
  seatT: 0,
  startPos: new THREE.Vector3(1.8, 0, 0.1),
};

// 充电发光引用
let _ghostMats     = [];
let _ghostHandMat  = null;
let _ghostHandLight = null;

// Resize
function onResize() {
  const w = vp.clientWidth, h = vp.clientHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
new ResizeObserver(onResize).observe(vp);
onResize();

// Animate
let _lastT = performance.now();
(function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min((now - _lastT) / 1000, 0.1);
  _lastT = now;
  controls.update();
  _updateWalkAnim(dt);
  _updateArmAnim(dt);
  _updateChargeGlow();
  _updateWorkstationLabel();
  renderer.render(scene, camera);
})(performance.now());

function _updateWorkstationLabel() {
  const label = document.getElementById('workstation-label');
  if (!label) return;
  if (curType !== 'windsor') { label.style.display = 'none'; return; }
  const sh  = curParams.seat_height || 1.10;
  // 标签跟随充电桩位置（右侧），偏移到桩的右上方
  const pos = new THREE.Vector3(1.72, sh * 0.72, 0.05);
  pos.project(camera);
  if (pos.z > 1) { label.style.display = 'none'; return; }
  const vp   = document.getElementById('viewport');
  const vpW  = vp.clientWidth, vpH = vp.clientHeight;
  const rawX = (pos.x * 0.5 + 0.5) * vpW;
  const rawY = (-pos.y * 0.5 + 0.5) * vpH;
  // 防止标签超出视口边界
  const clampedX = Math.max(100, Math.min(vpW - 100, rawX));
  const clampedY = Math.max(80,  Math.min(vpH - 80,  rawY));
  label.style.display = 'block';
  label.style.left    = clampedX + 'px';
  label.style.top     = clampedY + 'px';
}

function _rebuildGhostPose(poseT) {
  const sh = curParams.seat_height || 1.10;
  robotGhostGroup.traverse(c => { if (c.geometry) c.geometry.dispose(); });
  robotGhostGroup.clear();
  const ghost = buildRobotGhostPose(sh, poseT);
  robotGhostGroup.add(ghost);
  _ghostMats      = ghost.userData.mats || [];
  _ghostHandMat   = ghost.userData.handMat || null;
  _ghostHandLight = ghost.userData.handLight || null;
  // 同步当前充电发光
  _updateChargeGlow();
}

function _updateWalkAnim(dt) {
  if (_walkState.phase === 'idle' || _walkState.phase === 'seated') return;

  if (_walkState.phase === 'walking') {
    _walkState.walkT = Math.min(1, _walkState.walkT + dt / 1.6);
    // ease-in-out
    const e = _walkState.walkT < 0.5
      ? 2 * _walkState.walkT * _walkState.walkT
      : 1 - Math.pow(-2 * _walkState.walkT + 2, 2) / 2;
    robotGhostGroup.position.lerpVectors(_walkState.startPos, new THREE.Vector3(0, 0, 0), e);
    // 走路上下起伏
    robotGhostGroup.position.y = Math.abs(Math.sin(_walkState.walkT * Math.PI * 3.5)) * 0.032;
    if (_walkState.walkT >= 1) {
      robotGhostGroup.position.set(0, 0, 0);
      _walkState.phase = 'sitting';
      _walkState.seatT = 0;
    }

  } else if (_walkState.phase === 'sitting') {
    _walkState.seatT = Math.min(1, _walkState.seatT + dt / 1.1);
    const e = 1 - Math.pow(1 - _walkState.seatT, 3); // ease-out-cubic
    _rebuildGhostPose(e);
    if (_walkState.seatT >= 1) {
      _walkState.phase = 'seated';
    }
  }
}

function _updateChargeGlow() {
  if (!_ghostMats.length && !_ghostHandMat) return;
  const tCharge = armProgress;
  const pulse   = tCharge > 0.05
    ? (0.07 + Math.sin(performance.now() / 210) * 0.055) * tCharge
    : 0;
  _ghostMats.forEach(m => {
    if (!m._emissiveInit) { m.emissive = new THREE.Color(0x3ec9bf); m._emissiveInit = true; }
    m.emissiveIntensity = pulse;
  });
  if (_ghostHandMat) {
    _ghostHandMat.emissiveIntensity = tCharge * 1.2 + Math.abs(Math.sin(performance.now() / 160)) * 0.5 * tCharge;
  }
  if (_ghostHandLight) {
    _ghostHandLight.intensity = tCharge * 2.0 + Math.abs(Math.sin(performance.now() / 145)) * 0.6 * tCharge;
  }
}

function _updateArmAnim(dt) {
  if (!dockArmGroup) return;
  if (armProgress === armTarget) return;
  const speed = 1.5;
  const diff  = armTarget - armProgress;
  armProgress = Math.max(0, Math.min(1, armProgress + Math.sign(diff) * Math.min(Math.abs(diff), speed * dt)));
  // extended(1) → rotation.z = 0（水平展开）; folded(0) → rotation.z = PI/2（收起向上）
  dockArmGroup.rotation.z = (1 - armProgress) * Math.PI / 2;
}

// ── 重建家具 ──────────────────────────────────────────────
function rebuildFurniture() {
  scene.remove(furnitureGroup);
  furnitureGroup.traverse(c => { if (c.geometry) c.geometry.dispose(); });
  furnitureGroup = new THREE.Group();

  let mesh;
  if      (curType === 'egg')     mesh = buildEgg(curParams);
  else if (curType === 'windsor') mesh = buildWindsor(curParams);
  else                            mesh = buildStool(curParams);

  mesh.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });
  furnitureGroup.add(mesh);
  scene.add(furnitureGroup);

  // 机器人虚影 & 充电基座（仅 Windsor）
  robotGhostGroup.traverse(c => { if (c.geometry) c.geometry.dispose(); });
  robotGhostGroup.clear();
  chargingDockGroup.traverse(c => { if (c.geometry) c.geometry.dispose(); });
  chargingDockGroup.clear();
  dockArmGroup = null;

  if (curType === 'windsor') {
    const sh = curParams.seat_height || 1.10;

    // 决定当前 pose：动画完成时用坐姿，否则用当前进度
    const poseT = _walkState.phase === 'seated' ? 1
                : _walkState.phase === 'sitting' ? _walkState.seatT
                : 0;
    const ghost = buildRobotGhostPose(sh, poseT);
    robotGhostGroup.add(ghost);
    _ghostMats      = ghost.userData.mats || [];
    _ghostHandMat   = ghost.userData.handMat || null;
    _ghostHandLight = ghost.userData.handLight || null;

    const dock = buildChargingDock(sh);
    dock.position.set(0.90, 0, 0.05);  // 对准机器人右手 Z 坐标
    chargingDockGroup.add(dock);
    dockArmGroup = dock.userData.armGroup;
    dockArmGroup.rotation.z = (1 - armProgress) * Math.PI / 2;
  }

  // 相机目标随座高调整
  const targetY = (curParams.seat_height || 1.1) * 0.45;
  controls.target.set(0, targetY, 0);
  controls.update();
}

let rebuildTimer = null;
function scheduleRebuild() {
  clearTimeout(rebuildTimer);
  rebuildTimer = setTimeout(rebuildFurniture, 60);
}

// ── 家具类型切换 ──────────────────────────────────────────
function switchType(type) {
  if (type !== 'windsor') {
    armProgress = 0; armTarget = 0;
    document.getElementById('toggleArm')?.classList.remove('active');
    _walkState.phase = 'idle';
    _ghostMats = []; _ghostHandMat = null; _ghostHandLight = null;
  } else {
    // 切换到温莎椅：重置走路动画
    _walkState.phase  = 'walking';
    _walkState.walkT  = 0;
    _walkState.seatT  = 0;
    robotGhostGroup.position.copy(_walkState.startPos);
  }
  curType   = type;
  curParams = { ...DEFAULTS[type] };
  document.querySelectorAll('.ftab').forEach(b => b.classList.toggle('active', b.dataset.type === type));
  document.querySelectorAll('.ctrl-panel').forEach(el => {
    el.style.display = el.dataset.panel === type ? 'block' : 'none';
  });
  // 更新 AI 面板标签
  const labels = OPT_CONFIG[type].labels;
  document.getElementById('wlabel0').textContent = labels[0];
  document.getElementById('wlabel1').textContent = labels[1];
  document.getElementById('wlabel2').textContent = labels[2];
  // 同步滑块显示值
  syncSlidersToParams(type);
  rebuildFurniture();
  document.getElementById('resultsGrid').classList.remove('visible');
}

// ── 同步滑块到 curParams ──────────────────────────────────
function syncSlidersToParams(type) {
  const p = DEFAULTS[type];
  Object.entries(p).forEach(([k, v]) => {
    const el = document.getElementById('s_' + k);
    if (!el || el.type !== 'range') return;
    el.value = v;
    const disp = document.getElementById('v_' + k);
    if (disp) disp.textContent = fmtVal(k, v);
  });
  // 按钮组
  ['seat_shape','leg_style'].forEach(k => {
    const grp = document.querySelector(`.btn-group[data-group="${k}"]`);
    if (!grp) return;
    grp.querySelectorAll('button').forEach(b => b.classList.toggle('active', b.dataset.val === p[k]));
  });
  // 横撑 toggle
  const ck = document.getElementById('s_has_stretcher');
  if (ck) {
    ck.checked = !!p.has_stretcher;
    document.getElementById('stretcher_sub').style.display = p.has_stretcher ? 'block' : 'none';
    document.getElementById('stretcher_txt').textContent   = p.has_stretcher ? '开启' : '关闭';
  }
}

// ── 格式化显示值 ──────────────────────────────────────────
const FMT = {
  seat_radius:0.2, seat_thickness:0.3, seat_height:0.2,
  leg_radius:0.3, leg_spread:0.2, leg_tilt_deg:1, stretcher_height:0.2, stretcher_radius:3,
  num_legs:0, spindle_count:0,
  egg_width:2, egg_depth:2, egg_tall:2, open_angle:0, pedestal_height:2, base_radius:2,
  cushion_thickness:3, bow_height:2, bow_width:2, spindle_radius:3, leg_splay:2, stretcher_height:2,
};
function fmtVal(k, v) {
  if (k === 'num_legs' || k === 'spindle_count') return String(Math.round(v));
  if (k === 'open_angle') return parseFloat(v).toFixed(0) + '°';
  if (k === 'leg_tilt_deg') return parseFloat(v).toFixed(1) + '°';
  const d = FMT[k] ?? 2;
  return parseFloat(v).toFixed(d) + ' m';
}

// ── 绑定滑块事件 ──────────────────────────────────────────
document.querySelectorAll('input[type=range][id^="s_"]').forEach(el => {
  const key = el.id.slice(2);
  el.addEventListener('input', () => {
    const v = key === 'num_legs' || key === 'spindle_count' ? Math.round(+el.value) : +el.value;
    curParams[key] = v;
    const disp = document.getElementById('v_' + key);
    if (disp) disp.textContent = fmtVal(key, v);
    scheduleRebuild();
  });
});

// 按钮组
document.querySelectorAll('.btn-group[data-group]').forEach(grp => {
  const key = grp.dataset.group;
  grp.querySelectorAll('button').forEach(btn => {
    btn.addEventListener('click', () => {
      grp.querySelectorAll('button').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      curParams[key] = btn.dataset.val;
      scheduleRebuild();
    });
  });
});

// 横撑 toggle
const stretcherCk = document.getElementById('s_has_stretcher');
if (stretcherCk) {
  stretcherCk.addEventListener('change', function() {
    curParams.has_stretcher = this.checked;
    document.getElementById('stretcher_sub').style.display    = this.checked ? 'block' : 'none';
    document.getElementById('stretcher_txt').textContent      = this.checked ? '开启' : '关闭';
    scheduleRebuild();
  });
}

// 家具类型标签
document.querySelectorAll('.ftab').forEach(btn => {
  btn.addEventListener('click', () => switchType(btn.dataset.type));
});

// 充电臂展开/收起
document.getElementById('toggleArm').addEventListener('click', () => {
  if (curType !== 'windsor') return;
  armTarget = armTarget < 0.5 ? 1 : 0;
  document.getElementById('toggleArm').classList.toggle('active', armTarget > 0.5);
});

// 权重滑块
const weightSliders = ['w_stability','w_aesthetics','w_material'];
weightSliders.forEach(id => {
  document.getElementById(id).addEventListener('input', updateWeightDisplay);
});
function updateWeightDisplay() {
  const ws = +document.getElementById('w_stability').value;
  const wa = +document.getElementById('w_aesthetics').value;
  const wm = +document.getElementById('w_material').value;
  const t  = ws + wa + wm || 1;
  document.getElementById('wv_stability').textContent  = Math.round(ws/t*100) + '%';
  document.getElementById('wv_aesthetics').textContent = Math.round(wa/t*100) + '%';
  document.getElementById('wv_material').textContent   = Math.round(wm/t*100) + '%';
}
updateWeightDisplay();

// 锁定状态
const lockState = {};
function toggleLock(key) {
  lockState[key] = !lockState[key];
  const btn = document.getElementById('lock_' + key);
  if (btn) btn.classList.toggle('locked', lockState[key]);
  renderLockChips();
}
function getLockedParams() {
  const out = {};
  Object.keys(lockState).forEach(k => {
    if (lockState[k]) out[k] = curParams[k];
  });
  return out;
}
function renderLockChips() {
  const box = document.getElementById('lockChips');
  const locked = Object.keys(lockState).filter(k => lockState[k]);
  box.innerHTML = locked.length
    ? locked.map(k => `<span class="lock-chip">${k.replace(/_/g,' ')}</span>`).join('')
    : '<span style="font-family:var(--font-mono);font-size:.62rem;color:var(--text3)">无（全部可优化）</span>';
}
window.toggleLock = toggleLock;

// ── AI 优化 ────────────────────────────────────────────────
document.getElementById('optBtn').addEventListener('click', () => {
  const btn = document.getElementById('optBtn');
  btn.disabled = true;
  btn.innerHTML = '<span class="btn-icon">⏳</span> 优化中… (80步)';

  const ws = +document.getElementById('w_stability').value;
  const wa = +document.getElementById('w_aesthetics').value;
  const wm = +document.getElementById('w_material').value;
  const t  = ws + wa + wm || 1;
  const weights = { stability:ws/t, aesthetics:wa/t, material:wm/t };

  // 用 setTimeout 让 UI 先更新
  setTimeout(() => {
    const { best, path, finalScore } = runOptimize(curParams, weights, getLockedParams(), curType);

    // 将优化结果写回滑块
    OPT_CONFIG[curType].keys.forEach(k => {
      if (k in getLockedParams()) return;
      if (best[k] == null) return;
      curParams[k] = best[k];
      const el = document.getElementById('s_' + k);
      if (el) el.value = best[k];
      const disp = document.getElementById('v_' + k);
      if (disp) disp.textContent = fmtVal(k, best[k]);
    });

    rebuildFurniture();

    // 显示分项得分
    const scores = calcScores(best, curType);
    ['stability','aesthetics','material'].forEach((k, i) => {
      const pct = Math.round(scores[i] * 100);
      document.getElementById('bar_' + k).style.width = pct + '%';
      document.getElementById('pct_' + k).textContent = pct + '%';
    });

    drawChart(path);
    document.getElementById('scoreDisplay').textContent =
      `${(finalScore*100).toFixed(1)}%  ·  ${path.length}步`;
    document.getElementById('resultsGrid').classList.add('visible');

    btn.disabled = false;
    btn.innerHTML = '<span class="btn-icon">▶</span> 重新优化';
  }, 30);
});

function drawChart(path) {
  const W=320, H=86, P=5;
  const scores = path.map(d => d.score);
  const n = scores.length;
  const pts = scores.map((s,i) => {
    const x = P + (W-P*2)*i/(n-1);
    const y = P + (H-P*2)*(1-s);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
  document.getElementById('pathLine').setAttribute('points', pts);
  const divX = (P + (W-P*2)*50/(n-1)).toFixed(1);
  document.getElementById('phaseDiv').setAttribute('x1', divX);
  document.getElementById('phaseDiv').setAttribute('x2', divX);
}

// 自动旋转切换
document.getElementById('toggleRotate').addEventListener('click', () => {
  controls.autoRotate = !controls.autoRotate;
  document.getElementById('toggleRotate').classList.toggle('active', controls.autoRotate);
});

// 相机复位
document.getElementById('resetCam').addEventListener('click', () => {
  camera.position.set(2.8, 2.2, 2.8);
  const ty = (curParams.seat_height || 1.1) * 0.45;
  controls.target.set(0, ty, 0);
  controls.update();
});

// 线框切换
let wireframe = false;
document.getElementById('toggleWire').addEventListener('click', () => {
  wireframe = !wireframe;
  furnitureGroup.traverse(c => {
    if (c.isMesh && c.material) c.material.wireframe = wireframe;
  });
  document.getElementById('toggleWire').classList.toggle('active', wireframe);
});

// 初始化
switchType('stool');
