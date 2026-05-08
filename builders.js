/* ═══════════════════════════════════════════════════════════
   builders.js — Three.js 家具几何体构建器
   Y-up 坐标系，单位：米（与 Blender 源码一致）
   ═══════════════════════════════════════════════════════════ */

function mkMat(hex, roughness = 0.75, metalness = 0) {
  return new THREE.MeshStandardMaterial({ color: hex, roughness, metalness, envMapIntensity: 1.0 });
}

/* 在两点间生成圆柱 Mesh */
function cylBetween(p1, p2, radius, mat) {
  const dir = new THREE.Vector3().subVectors(p2, p1);
  const len = dir.length();
  if (len < 1e-6) return null;
  const geo  = new THREE.CylinderGeometry(radius, radius, len, 10, 1);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.lerpVectors(p1, p2, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return mesh;
}

/* 二次贝塞尔插值 */
function bezQ(p0, p1, p2, t) {
  const r = 1 - t;
  return new THREE.Vector3(
    r*r*p0.x + 2*r*t*p1.x + t*t*p2.x,
    r*r*p0.y + 2*r*t*p1.y + t*t*p2.y,
    r*r*p0.z + 2*r*t*p1.z + t*t*p2.z
  );
}

/* ── 圆凳 ─────────────────────────────────────────────────── */
function buildStool(p) {
  const g = new THREE.Group();
  const sr = +p.seat_radius, st = +p.seat_thickness, sh = +p.seat_height;
  const lr = +p.leg_radius,  sp = +p.leg_spread;
  const n  = Math.max(2, Math.round(+p.num_legs));
  const ar = sr * 0.80;

  const matSeat = mkMat(0xb88040, 0.62, 0.06);
  const matLeg  = mkMat(0x7a4820, 0.74, 0.04);

  // 座面
  let seatGeo;
  if      (p.seat_shape === 'square')  seatGeo = new THREE.BoxGeometry(sr*2, st, sr*2);
  else if (p.seat_shape === 'hexagon') seatGeo = new THREE.CylinderGeometry(sr, sr, st, 6);
  else                                 seatGeo = new THREE.CylinderGeometry(sr, sr, st, 64);
  const seat = new THREE.Mesh(seatGeo, matSeat);
  seat.position.y = sh - st * 0.5;
  g.add(seat);

  // 腿
  for (let i = 0; i < n; i++) {
    const a  = 2 * Math.PI * i / n;
    const cx = Math.cos(a), cz = Math.sin(a);
    const top = new THREE.Vector3(ar*cx,      sh-st, ar*cz);
    const bot = new THREE.Vector3((ar+sp)*cx, 0,     (ar+sp)*cz);

    if (p.leg_style === 'straight') {
      const l = cylBetween(
        new THREE.Vector3(ar*cx, sh-st, ar*cz),
        new THREE.Vector3(ar*cx, 0,     ar*cz), lr, matLeg);
      if (l) g.add(l);
    } else if (p.leg_style === 'curved') {
      const ctrl = new THREE.Vector3((ar+sp*1.8)*cx, sh*0.48, (ar+sp*1.8)*cz);
      for (let j = 0; j < 4; j++) {
        const seg = cylBetween(bezQ(top,ctrl,bot,j/4), bezQ(top,ctrl,bot,(j+1)/4), lr, matLeg);
        if (seg) g.add(seg);
      }
    } else { // flared
      const l = cylBetween(top, bot, lr, matLeg);
      if (l) g.add(l);
    }
  }

  // 横撑
  if (p.has_stretcher) {
    const strH = +p.stretcher_height, strR = +p.stretcher_radius;
    const pts  = [];
    for (let i = 0; i < n; i++) {
      const a = 2 * Math.PI * i / n;
      const cx = Math.cos(a), cz = Math.sin(a);
      const top = new THREE.Vector3(ar*cx,      sh-st, ar*cz);
      const bot = new THREE.Vector3((ar+sp)*cx, 0,     (ar+sp)*cz);
      const t   = strH / Math.max(sh - st, 0.01);
      const pt  = new THREE.Vector3().lerpVectors(bot, top, t);
      pt.y = strH;
      pts.push(pt);
    }
    for (let i = 0; i < n; i++) {
      const seg = cylBetween(pts[i], pts[(i+1)%n], strR, matLeg);
      if (seg) g.add(seg);
    }
  }
  return g;
}

/* ── 蛋壳椅 ───────────────────────────────────────────────── */
function buildEgg(p) {
  const g = new THREE.Group();
  const ew = +p.egg_width, ed = +p.egg_depth, et = +p.egg_tall;
  const oa = +p.open_angle, sh = +p.seat_height, ct = +p.cushion_thickness;
  const br = +p.base_radius;

  // 壳体：椭球 + 裁剪平面切开口（朝 +Z 方向）
  const halfRad   = THREE.MathUtils.degToRad(oa / 2);
  const threshold = ed * Math.cos(halfRad);
  const shellMat  = new THREE.MeshStandardMaterial({
    color: 0xedeae0, roughness: 0.10, metalness: 0.02, side: THREE.DoubleSide,
    clippingPlanes: [new THREE.Plane(new THREE.Vector3(0, 0, -1), threshold)],
  });
  const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 28), shellMat);
  shell.scale.set(ew, et, ed);
  // 壳体中心抬高，使坐垫落在壳体下部内侧（坐垫 y=sh 相当于椭球中心下方 ~0.62*et）
  shell.position.y = sh + et * 0.62;
  g.add(shell);

  // 坐垫（半径匹配该高度处的椭球内壁，留少许间隙）
  const cushionR = ew * 0.76;
  const cushion = new THREE.Mesh(
    new THREE.CylinderGeometry(cushionR, cushionR, ct, 36),
    mkMat(0x2e1840, 0.92));
  cushion.position.y = sh - ct * 0.5;
  g.add(cushion);

  // 基座柱（下锥 + 上锥）
  const pedMat  = new THREE.MeshStandardMaterial({ color: 0xc8c8cd, roughness: 0.07, metalness: 0.92 });
  const waistH  = sh * 0.42, upperH = sh - waistH;
  const lower   = new THREE.Mesh(new THREE.CylinderGeometry(br*0.095, br*0.22, waistH, 22), pedMat);
  lower.position.y = waistH * 0.5;
  const upper   = new THREE.Mesh(new THREE.CylinderGeometry(br*0.16, br*0.095, upperH, 22), pedMat);
  upper.position.y = waistH + upperH * 0.5;
  g.add(lower, upper);

  // 底盘圆盘 + 五臂
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(br, br, 0.030, 56), pedMat);
  disc.position.y = 0.015;
  g.add(disc);
  for (let i = 0; i < 5; i++) {
    const a  = i * 72 * Math.PI / 180;
    const p1 = new THREE.Vector3(Math.cos(a)*0.06, 0.012, Math.sin(a)*0.06);
    const p2 = new THREE.Vector3(Math.cos(a)*br*0.90, 0.012, Math.sin(a)*br*0.90);
    const arm = cylBetween(p1, p2, 0.028, pedMat);
    if (arm) g.add(arm);
  }
  return g;
}

/* ── 机器人虚影（支持站姿↔坐姿插值）──────────────────────── */
// t: 0 = 站姿, 1 = 坐姿
function buildRobotGhostPose(sh, t) {
  const g = new THREE.Group();

  const mainMat = new THREE.MeshStandardMaterial({
    color: 0x3ec9bf, roughness: 0.42, metalness: 0.22,
    transparent: true, opacity: 0.38, depthWrite: false,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x1a7a74, roughness: 0.48, metalness: 0.22,
    transparent: true, opacity: 0.46, depthWrite: false,
  });
  const handMat = new THREE.MeshStandardMaterial({
    color: 0x5af0e8, roughness: 0.28, metalness: 0.40,
    emissive: new THREE.Color(0x3ec9bf), emissiveIntensity: 0,
    transparent: true, opacity: 0.55, depthWrite: false,
  });

  g.userData.mats = [mainMat, darkMat]; // for emissive charge effect
  g.userData.handMat = handMat;

  const add = c => { if (c) g.add(c); };
  const lp  = (a, b) => a + (b - a) * t;
  const v3  = (ax,ay,az, bx,by,bz) => new THREE.Vector3(lp(ax,bx), lp(ay,by), lp(az,bz));

  // ── 躯干 ──
  // 站姿: 直立居中; 坐姿: 后倾 z=-0.07
  const torsoC = v3(0, sh+0.26, 0,   0, sh+0.26, -0.07);
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.16), mainMat);
  torso.position.copy(torsoC);
  g.add(torso);

  // ── 颈 ──
  add(cylBetween(
    v3(0, sh+0.43, 0,   0, sh+0.43, -0.06),
    v3(0, sh+0.49, 0,   0, sh+0.49, -0.04),
    0.047, darkMat));

  // ── 头 ──
  const headC = v3(0, sh+0.61, 0,   0, sh+0.61, -0.01);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.108, 20, 14), mainMat);
  head.scale.y = 1.10;
  head.position.copy(headC);
  g.add(head);

  // ── 左臂（搭在腿上）──
  // 站姿: 自然垂侧; 坐姿: 小臂搭在大腿上
  const lSh = v3(-0.148, sh+0.33, 0,   -0.148, sh+0.33, -0.05);
  const lEl = v3(-0.210, sh+0.14, 0,   -0.210, sh+0.16, -0.01);
  const lHd = v3(-0.175, sh-0.04, 0,   -0.175, sh+0.03,  0.05);
  add(cylBetween(lSh, lEl, 0.046, mainMat));
  add(cylBetween(lEl, lHd, 0.037, mainMat));
  const handL = new THREE.Mesh(new THREE.SphereGeometry(0.033, 14, 10), mainMat);
  handL.position.copy(lHd);
  g.add(handL);

  // ── 右臂（充电侧，手掌向充电桩）──
  const rSh = v3( 0.148, sh+0.33, 0,    0.148, sh+0.33, -0.05);
  const rEl = v3( 0.210, sh+0.14, 0,    0.210, sh+0.16, -0.01);
  // 坐姿时右手朝充电桩方向（+x）稍微伸出
  const rHd = v3( 0.175, sh-0.04, 0,    0.195, sh+0.02,  0.05);
  add(cylBetween(rSh, rEl, 0.046, mainMat));
  add(cylBetween(rEl, rHd, 0.037, mainMat));

  // 右手（充电接触点）— 用 handMat，可发光
  const handR = new THREE.Mesh(new THREE.SphereGeometry(0.040, 16, 12), handMat);
  handR.position.copy(rHd);
  handR.userData.isChargeHand = true;
  g.add(handR);
  g.userData.handRPos = rHd.clone();

  // 右手处的充电点光源（初始强度 0）
  const handLight = new THREE.PointLight(0x3ec9bf, 0, 0.65, 2.0);
  handLight.position.copy(rHd);
  g.add(handLight);
  g.userData.handLight = handLight;

  // ── 大腿 ──
  // 站姿: 垂直向下 (hip→knee 沿 -Y)
  // 坐姿: 水平向前 (hip→knee 沿 +Z)，高度在坐垫以上 8cm
  const thighY = sh + 0.082;   // 明确高于坐垫顶面 (Windsor seat top ≈ sh+0.053)
  const lHip  = v3(-0.105, sh+0.08, 0,   -0.105, thighY, 0.02);
  const lKnee = v3(-0.105, sh-0.44, 0,   -0.105, thighY, 0.25);
  const rHip  = v3( 0.105, sh+0.08, 0,    0.105, thighY, 0.02);
  const rKnee = v3( 0.105, sh-0.44, 0,    0.105, thighY, 0.25);
  add(cylBetween(lHip, lKnee, 0.054, mainMat));
  add(cylBetween(rHip, rKnee, 0.054, mainMat));

  // ── 小腿 ──
  // 站姿: knee 到 foot 垂直; 坐姿: 从膝关节垂直向下悬挂
  const lFoot = v3(-0.105, sh-0.84, 0,   -0.105, sh-0.33, 0.25);
  const rFoot = v3( 0.105, sh-0.84, 0,    0.105, sh-0.33, 0.25);
  add(cylBetween(lKnee, lFoot, 0.046, darkMat));
  add(cylBetween(rKnee, rFoot, 0.046, darkMat));

  // ── 足部 ──
  [[lFoot, -0.105],[rFoot, 0.105]].forEach(([fp, xs]) => {
    const fx = lp(xs,   xs);
    const fy = lp(fp.y - 0.022, fp.y - 0.022);
    const fz = lp(fp.z + 0.00, fp.z + 0.05);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.080, 0.050, 0.125), darkMat);
    foot.position.set(fp.x, fp.y - 0.022, fp.z + lp(0, 0.05));
    g.add(foot);
  });

  return g;
}

/* ── 充电基座（带可动机械臂）────────────────────────────────── */
function buildChargingDock(seatHeight) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x2e3a50, roughness: 0.28, metalness: 0.88 });
  const matAccent = new THREE.MeshStandardMaterial({ color: 0x3a4f6a, roughness: 0.35, metalness: 0.75 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0x3ec9bf, roughness: 0.20, metalness: 0.5,
    emissive: new THREE.Color(0x6cf6e8), emissiveIntensity: 1.3,
  });

  // 底盘
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.22, 0.055, 28), mat);
  base.position.y = 0.028;
  g.add(base);

  // 底盘装饰环
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.012, 8, 36), matAccent);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.058;
  g.add(ring);

  // 主立柱：顶端与机器人右手高度对齐（sh + 0.02）
  const poleH = Math.max(0.5, seatHeight - 0.04);
  const pole  = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.030, poleH, 14), mat);
  pole.position.y = 0.058 + poleH / 2;
  g.add(pole);

  // 立柱顶部关节球
  const joint = new THREE.Mesh(new THREE.SphereGeometry(0.038, 14, 10), matAccent);
  joint.position.y = 0.058 + poleH;
  g.add(joint);

  // ── 机械臂组（以立柱顶为轴）──
  const armGroup = new THREE.Group();
  armGroup.position.set(0, 0.058 + poleH, 0);
  armGroup.rotation.z = Math.PI / 2; // 初始：折叠收起（臂向上）

  const armLen = 0.58;
  // 臂段（横向，在 armGroup 局部坐标中指向 -X）
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, armLen, 10), mat);
  arm.rotation.z = Math.PI / 2;
  arm.position.x = -armLen / 2;
  armGroup.add(arm);

  // 臂端关节
  const armJoint = new THREE.Mesh(new THREE.SphereGeometry(0.025, 12, 8), matAccent);
  armJoint.position.x = -armLen;
  armGroup.add(armJoint);

  // 充电头：扁平耦合盘（金属质感，无发光）+ 短柄
  const stub = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.06, 8), matAccent);
  stub.rotation.z = Math.PI / 2;
  stub.position.x = -armLen - 0.04;
  armGroup.add(stub);

  const coilHead = new THREE.Mesh(
    new THREE.CylinderGeometry(0.058, 0.062, 0.014, 28),
    matAccent
  );
  coilHead.rotation.z = Math.PI / 2;
  coilHead.position.x = -armLen - 0.080;
  armGroup.add(coilHead);

  // 中心指示环（恒定柔和发光，瓶颈型 emission）
  const indicatorMat = new THREE.MeshStandardMaterial({
    color: 0x3ec9bf,
    emissive: new THREE.Color(0x3ec9bf), emissiveIntensity: 0.45,
    roughness: 0.4, metalness: 0.3,
    transparent: true, opacity: 0.92,
    side: THREE.DoubleSide,
  });
  const indicator = new THREE.Mesh(
    new THREE.RingGeometry(0.018, 0.026, 28),
    indicatorMat
  );
  indicator.position.x = -armLen - 0.0875;
  indicator.rotation.y = -Math.PI / 2;
  armGroup.add(indicator);

  // 三个脉冲环（动画驱动，普通 alpha 混合避免叠加爆光）
  const pulseRings = [];
  for (let i = 0; i < 3; i++) {
    const m = new THREE.MeshBasicMaterial({
      color: 0x3ec9bf, transparent: true, opacity: 0,
      side: THREE.DoubleSide, depthWrite: false,
    });
    const r = new THREE.Mesh(new THREE.RingGeometry(0.030, 0.034, 36), m);
    r.position.x = -armLen - 0.088;
    r.rotation.y = -Math.PI / 2;
    r.userData.phase = i / 3;
    pulseRings.push(r);
    armGroup.add(r);
  }
  armGroup.userData.pulseRings = pulseRings;
  armGroup.userData.indicatorMat = indicatorMat;
  armGroup.userData.tipLocal = new THREE.Vector3(-armLen - 0.088, 0, 0);

  g.add(armGroup);
  g.userData.armGroup = armGroup;
  return g;
}

/* ── 温莎椅 ───────────────────────────────────────────────── */
function buildWindsor(p) {
  const g = new THREE.Group();
  const sr   = +p.seat_radius, sh = +p.seat_height, st = +p.seat_thickness;
  const bh   = +p.bow_height,  bw = +p.bow_width;
  const spinR = +p.spindle_radius, lr = +p.leg_radius, sp = +p.leg_splay;
  const strH  = +p.stretcher_height;
  let   sc    = Math.max(3, Math.round(+p.spindle_count));
  if (sc % 2 === 0) sc++;   // 保持奇数

  const matSeat = mkMat(0x6e3d12, 0.74, 0.08);
  const matBow  = mkMat(0x8a5220, 0.70, 0.06);
  const matSpin = mkMat(0x7a4818, 0.74, 0.06);
  const matLeg  = mkMat(0x724015, 0.76, 0.06);

  // 马鞍座面（压扁球体）
  const seatMesh = new THREE.Mesh(new THREE.SphereGeometry(sr, 26, 16), matSeat);
  seatMesh.position.y = sh;
  seatMesh.scale.y    = st / sr * 0.75;
  g.add(seatMesh);

  // 弓背：单根流畅半椭圆弧（正宗 Windsor bow-back 造型）
  const bowR  = lr * 1.6;
  const bowZ0 = -sr * 0.48;  // 弓脚 Z 位置（靠背侧）
  // 弓弧：θ 从 π(左) 到 0(右)，带轻微后倾
  const BOW_SEG = 20;
  const getBowPt = (u) => {
    const theta = Math.PI * (1 - u);
    return new THREE.Vector3(
      bw * Math.cos(theta),
      sh + bh * Math.sin(theta),
      bowZ0 - Math.sin(theta) * sr * 0.10
    );
  };
  for (let j = 0; j < BOW_SEG; j++) {
    const seg = cylBetween(getBowPt(j/BOW_SEG), getBowPt((j+1)/BOW_SEG), bowR, matBow);
    if (seg) g.add(seg);
  }

  // 条撑（spindles）— 均匀连接座面后部到弓弧
  for (let i = 0; i < sc; i++) {
    const u      = sc > 1 ? i / (sc - 1) : 0.5;
    const bowPt  = getBowPt(u);
    const x      = -bw * 0.85 + 1.70 * bw * u;
    const zSeat  = bowZ0 - (1 - (2*u-1)**2) * sr * 0.08;
    const seatPt = new THREE.Vector3(x, sh, zSeat);
    const spin   = cylBetween(seatPt, bowPt, spinR, matSpin);
    if (spin) g.add(spin);
  }

  // 四条腿
  const seatAnchors = [
    new THREE.Vector3(-sr*0.70, sh,  sr*0.58),
    new THREE.Vector3( sr*0.70, sh,  sr*0.58),
    new THREE.Vector3(-sr*0.65, sh, -sr*0.58),
    new THREE.Vector3( sr*0.65, sh, -sr*0.58),
  ];
  const legDirs = [
    new THREE.Vector3(-1, 0,  0.9).normalize(),
    new THREE.Vector3( 1, 0,  0.9).normalize(),
    new THREE.Vector3(-0.9, 0, -1).normalize(),
    new THREE.Vector3( 0.9, 0, -1).normalize(),
  ];
  const footPts = seatAnchors.map((top, i) => {
    const d = legDirs[i].clone().multiplyScalar(sp);
    return new THREE.Vector3(top.x + d.x, 0, top.z + d.z);
  });
  seatAnchors.forEach((top, i) => {
    const l = cylBetween(top, footPts[i], lr, matLeg);
    if (l) g.add(l);
  });

  // H 形横撑
  const srR = lr * 0.75;
  const atH = (top, bot, h) => {
    const t = Math.max(0, Math.min(1, 1 - h / sh));
    const pt = new THREE.Vector3().lerpVectors(top, bot, t);
    pt.y = h; return pt;
  };
  [[0,2],[1,3]].forEach(([a,b]) => {
    const s = cylBetween(atH(seatAnchors[a],footPts[a],strH), atH(seatAnchors[b],footPts[b],strH), srR, matLeg);
    if (s) g.add(s);
  });
  const sMid = cylBetween(atH(seatAnchors[0],footPts[0],strH*0.68), atH(seatAnchors[1],footPts[1],strH*0.68), srR, matLeg);
  if (sMid) g.add(sMid);

  return g;
}
