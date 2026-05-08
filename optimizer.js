/* ═══════════════════════════════════════════════════════════
   optimizer.js — 纯客户端两阶段优化（随机采样 + 爬山搜索）
   ═══════════════════════════════════════════════════════════ */

const OPT_CONFIG = {
  stool: {
    keys:   ['seat_radius','seat_height','num_legs','leg_radius','leg_spread','seat_thickness'],
    bounds: {
      seat_radius:[0.45,1.20], seat_height:[1.00,2.60], num_legs:[3,6],
      leg_radius:[0.030,0.130], leg_spread:[0.00,0.55], seat_thickness:[0.06,0.22],
    },
    score: (p, w) => {
      const base_r    = p.seat_radius*0.8 + p.leg_spread;
      const stability  = Math.min(1,(base_r/p.seat_height)*1.8);
      const aesthetics = Math.max(0,1-Math.abs(p.seat_radius/p.seat_height-0.618)*3);
      const legVol     = p.num_legs*Math.PI*p.leg_radius**2*p.seat_height;
      const seatVol    = Math.PI*p.seat_radius**2*p.seat_thickness;
      const material   = 1/(1+(legVol+seatVol)*200);
      return _w(stability,aesthetics,material,w);
    },
    labels: ['稳定性','美　观','省　料'],
    dim3:   '省料',
  },
  egg: {
    keys:   ['egg_width','egg_tall','open_angle','pedestal_height','base_radius','seat_height'],
    bounds: {
      egg_width:[0.45,0.85], egg_tall:[0.60,1.10], open_angle:[80,140],
      pedestal_height:[0.30,0.70], base_radius:[0.30,0.60], seat_height:[0.90,1.40],
    },
    score: (p, w) => {
      const stability  = Math.min(1,(p.base_radius/(p.seat_height+p.egg_tall))*2.2);
      const aesthetics = Math.max(0,1-Math.abs(p.egg_width/p.egg_tall-0.72)*4);
      const wrap       = Math.max(0,1-Math.abs(p.open_angle-110)/40);
      return _w(stability,aesthetics,wrap,w);
    },
    labels: ['稳定性','美　观','包裹感'],
    dim3:   '包裹感',
  },
  windsor: {
    keys:   ['seat_radius','bow_height','bow_width','spindle_count','leg_splay','seat_height'],
    bounds: {
      seat_radius:[0.20,0.38], bow_height:[0.35,0.75], bow_width:[0.18,0.34],
      spindle_count:[5,11], leg_splay:[0.08,0.22], seat_height:[0.90,1.30],
    },
    score: (p, w) => {
      const stability  = Math.min(1,(p.seat_radius+p.leg_splay)/p.seat_height*2.1);
      const density    = p.spindle_count/(p.bow_width*2);
      const aesthetics = Math.max(0,1-Math.abs(density-12)/10);
      const craft      = Math.min(1,p.bow_height/(p.seat_height*0.50));
      return _w(stability,aesthetics,craft,w);
    },
    labels: ['稳定性','美　观','工　艺'],
    dim3:   '工艺',
  },
};

const INT_KEYS = new Set(['num_legs','spindle_count']);

function _w(s, a, m, w) {
  const t = (w.stability||0)+(w.aesthetics||0)+(w.material||0)||1;
  return (w.stability*s + w.aesthetics*a + w.material*m) / t;
}

function calcScores(p, ftype) {
  const cfg = OPT_CONFIG[ftype];
  // re-extract sub-scores manually
  if (ftype === 'stool') {
    const base_r    = p.seat_radius*0.8 + p.leg_spread;
    const stability  = Math.min(1,(base_r/p.seat_height)*1.8);
    const aesthetics = Math.max(0,1-Math.abs(p.seat_radius/p.seat_height-0.618)*3);
    const legVol     = p.num_legs*Math.PI*p.leg_radius**2*p.seat_height;
    const seatVol    = Math.PI*p.seat_radius**2*p.seat_thickness;
    const material   = 1/(1+(legVol+seatVol)*200);
    return [stability,aesthetics,material];
  }
  if (ftype === 'egg') {
    const stability  = Math.min(1,(p.base_radius/(p.seat_height+p.egg_tall))*2.2);
    const aesthetics = Math.max(0,1-Math.abs(p.egg_width/p.egg_tall-0.72)*4);
    const wrap       = Math.max(0,1-Math.abs(p.open_angle-110)/40);
    return [stability,aesthetics,wrap];
  }
  // windsor
  const stability  = Math.min(1,(p.seat_radius+p.leg_splay)/p.seat_height*2.1);
  const density    = p.spindle_count/(p.bow_width*2);
  const aesthetics = Math.max(0,1-Math.abs(density-12)/10);
  const craft      = Math.min(1,p.bow_height/(p.seat_height*0.50));
  return [stability,aesthetics,craft];
}

function runOptimize(baseParams, weights, locked, ftype) {
  const { keys, bounds, score } = OPT_CONFIG[ftype];
  const freeKeys = keys.filter(k => !(k in locked));
  let best = null, bestScore = -1;
  const path = [];

  const rand = () => {
    const p = { ...baseParams, ...locked };
    freeKeys.forEach(k => {
      const [lo,hi] = bounds[k];
      p[k] = INT_KEYS.has(k)
        ? Math.round(lo + Math.random()*(hi-lo))
        : lo + Math.random()*(hi-lo);
    });
    return p;
  };

  const perturb = p => {
    if (!freeKeys.length) return { ...p };
    const c = { ...p };
    const k = freeKeys[Math.floor(Math.random()*freeKeys.length)];
    const [lo,hi] = bounds[k];
    if (INT_KEYS.has(k)) c[k] = Math.max(lo,Math.min(hi, Math.round(c[k]+(Math.random()<.5?-1:1))));
    else c[k] = Math.max(lo,Math.min(hi, c[k]+(hi-lo)*(Math.random()*0.24-0.12)));
    return c;
  };

  for (let i = 0; i < 50; i++) {   // Phase 1: 随机采样
    const p = rand(), s = score(p, weights);
    if (s > bestScore) { bestScore = s; best = p; }
    path.push({ step: path.length, score: +bestScore.toFixed(4) });
  }
  for (let i = 0; i < 30; i++) {   // Phase 2: 爬山搜索
    const c = perturb(best), s = score(c, weights);
    if (s > bestScore) { bestScore = s; best = c; }
    path.push({ step: path.length, score: +bestScore.toFixed(4) });
  }
  return { best, path, finalScore: bestScore };
}
