/**
 * Hero background: a slow fly-over of a DEM-style wireframe valley with an
 * block city along a river, swept periodically by a scan line. The relief is
 * hillshaded and contoured from the same height grid.
 * Plain Canvas 2D, no dependencies. Mounted into `section.hero-terrain`.
 *
 * Loaded with `async` from the page head, so it starts as soon as the section has
 * been parsed (see the end of this file) instead of waiting for the whole page.
 * On phones it draws one screen height at 30 fps and fades into plain ground below.
 */
function heroTerrain(section) {
  'use strict';

  const host = section.querySelector('.home-section-bg') || section;

  const canvas = document.createElement('canvas');
  canvas.className = 'hero-terrain__canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const veil = document.createElement('div');
  veil.className = 'hero-terrain__veil';
  host.append(veil); // the canvas joins it once there is something to draw

  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return;

  /* ---------------------------------------------------------------- World */

  const CELL = 1.25; // terrain grid spacing == city lot size (world units)
  const X_HALF = 75; // terrain half-width
  const NCOL = Math.round((2 * X_HALF) / CELL);
  const Z_NEAR = 2;
  const Z_FAR = 64;
  const CAM_Y = 10;
  const SPEED = 1.5; // fly-over speed, units per second
  const CITY = 10; // half-width of the flat valley floor
  const RIVER = 1.3; // river half-width
  const SCAN_PERIOD = 12; // seconds between scan sweeps
  const SCAN_SWEEP = 9; // seconds a sweep takes, far to near

  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const smooth = (v) => v * v * (3 - 2 * v);
  const lerp = (a, b, t) => a + (b - a) * t;

  // Seeded Perlin noise.
  const perm = new Uint8Array(512);
  {
    const p = Array.from({ length: 256 }, (_, i) => i);
    let s = 20240611;
    for (let i = 255; i > 0; i--) {
      s = (s * 16807) % 2147483647;
      const j = s % (i + 1);
      [p[i], p[j]] = [p[j], p[i]];
    }
    for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  }
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  function grad(h, x, y) {
    switch (h & 7) {
      case 0: return x + y;
      case 1: return -x + y;
      case 2: return x - y;
      case 3: return -x - y;
      case 4: return x;
      case 5: return -x;
      case 6: return y;
      default: return -y;
    }
  }
  function noise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const X = xi & 255, Y = yi & 255;
    const xf = x - xi, yf = y - yi;
    const u = fade(xf), v = fade(yf);
    const a = perm[X] + Y, b = perm[X + 1] + Y;
    return lerp(
      lerp(grad(perm[a], xf, yf), grad(perm[b], xf - 1, yf), u),
      lerp(grad(perm[a + 1], xf, yf - 1), grad(perm[b + 1], xf - 1, yf - 1), u),
      v,
    );
  }
  // Ridged multifractal: sharp crests, soft valleys.
  function ridged(x, y) {
    let sum = 0, amp = 0.5, freq = 1, prev = 1;
    for (let o = 0; o < 4; o++) {
      let n = 1 - Math.abs(noise(x * freq, y * freq));
      n *= n;
      sum += n * amp * prev;
      prev = n;
      freq *= 2.03;
      amp *= 0.5;
    }
    return sum;
  }
  function hash(a, b, c) {
    let h = (a * 374761393 + b * 668265263 + c * 2246822519) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }

  // The valley (and the river in it) meanders as we fly along +z.
  const valleyX = (z) => 8 * Math.sin(z * 0.028) + 3.5 * Math.sin(z * 0.071 + 1.3);

  function heightAt(x, z) {
    const d = Math.abs(x - valleyX(z)) - CITY;
    if (d <= 0) return 0;
    const m = d >= 16 ? 1 : smooth(d / 16);
    return m * (1 + 19 * ridged(x * 0.04, z * 0.04)) + m * m * 3;
  }

  // Terrain heights per world row, cached while the row is in view.
  const rowCache = new Map();
  function rowHeights(r) {
    let hs = rowCache.get(r);
    if (!hs) {
      hs = new Float32Array(NCOL + 1);
      const z = r * CELL;
      for (let j = 0; j <= NCOL; j++) hs[j] = heightAt(-X_HALF + j * CELL, z);
      rowCache.set(r, hs);
    }
    return hs;
  }

  // Hillshade class per terrain cell (light from the upper left), 255 on flat ground.
  const SHADES = 8;
  const shadeCache = new Map();
  function rowShade(r) {
    let sh = shadeCache.get(r);
    if (!sh) {
      sh = new Uint8Array(NCOL);
      const a = rowHeights(r), b = rowHeights(r + 1);
      for (let j = 0; j < NCOL; j++) {
        if (Math.max(a[j], a[j + 1], b[j], b[j + 1]) < 0.05) { sh[j] = 255; continue; }
        const gx = (a[j + 1] - a[j] + b[j + 1] - b[j]) / (2 * CELL);
        const gz = (b[j] - a[j] + b[j + 1] - a[j + 1]) / (2 * CELL);
        const lit = (0.62 * gx + 0.6 + 0.5 * gz) / Math.sqrt(gx * gx + gz * gz + 1);
        sh[j] = Math.min(SHADES - 1, Math.floor(clamp01(lit * 0.62 + 0.36) * SHADES));
      }
      shadeCache.set(r, sh);
    }
    return sh;
  }

  // Height of the drawn mesh (bilinear between grid nodes), so roads and houses sit on it.
  function meshHeight(x, z) {
    const u = (x + X_HALF) / CELL, w = z / CELL;
    const j = Math.max(0, Math.min(NCOL - 1, Math.floor(u))), r = Math.floor(w);
    const a = rowHeights(r), b = rowHeights(r + 1);
    return lerp(lerp(a[j], a[j + 1], u - j), lerp(b[j], b[j + 1], u - j), w - r);
  }

  // Hillslope roads, as distance from the valley axis: a contour road along the
  // foot of the slope, and one that winds uphill from it and back down.
  const HILL_ROAD = 0.17; // road half-width
  const hillRoads = [
    (z, side) => CITY + 2.4 + 0.8 * Math.sin(z * 0.13 + side),
    (z, side) => CITY + 2.4 + 0.8 * Math.sin(z * 0.13 + side) + 3.1 * (1 - Math.cos(z * 0.24 + 2 * side)),
  ];
  const roadX = (n, side, z) => valleyX(z) + side * hillRoads[n](z, side);
  const nearRoad = (x, z, gap) => {
    const side = x < valleyX(z) ? -1 : 1;
    return hillRoads.some((_, n) => Math.abs(x - roadX(n, side, z)) < gap);
  };

  // Houses and small apartment blocks along the hillslope roads, per row.
  const houseCache = new Map();
  function rowHouses(r) {
    let list = houseCache.get(r);
    if (list) return list;
    list = [];
    // Two plots along the road per row, and up to three plots deep on either bank.
    for (let c = 0; c < 48; c++) {
      const side = c & 1 ? 1 : -1, n = (c >> 1) & 1, bank = c & 4 ? 1 : -1;
      const plot = (c >> 3) & 1, tier = c >> 4;
      const z = (r + 0.27 + 0.46 * plot + 0.06 * (hash(c, r, 71) - 0.5)) * CELL;
      // Clustered into hamlets that thin out away from the road.
      if (hash(c, r, 72) > 0.62 - 0.14 * tier + 0.7 * noise(z * 0.09 + 7 * n, side * 3.7)) continue;
      const block = n === 0 && hash(c, r, 73) < 0.24;
      const hw = block ? 0.34 : 0.24 + 0.1 * hash(c, r, 74), hd = block ? 0.25 : 0.2;
      const x = roadX(n, side, z) + bank * (HILL_ROAD + hw + 0.12 + 0.95 * tier + 0.2 * hash(c, r, 75));
      if (Math.abs(x - valleyX(z)) < CITY + 0.2 || nearRoad(x, z, hw + HILL_ROAD + 0.04)) continue;
      if (list.some((o) => x + hw + 0.08 > o.x0 && x - hw - 0.08 < o.x1 && z + hd + 0.04 > o.z0 && z - hd - 0.04 < o.z1)) continue;
      const g = [meshHeight(x - hw, z - hd), meshHeight(x + hw, z - hd), meshHeight(x - hw, z + hd), meshHeight(x + hw, z + hd)];
      const lo = Math.min(...g), hi = Math.max(...g);
      if (hi - lo > 1.2) continue; // too steep to build on
      const h = (lo + hi) / 2 + (block ? 0.9 + 0.8 * hash(c, r, 76) : 0.36 + 0.14 * hash(c, r, 76));
      list.push({ i: 5000 + c, k: r, x0: x - hw, x1: x + hw, z0: z - hd, z1: z + hd, y0: lo, h: Math.max(h, hi + 0.15), gable: !block });
    }
    list.sort((a, b) => b.z0 - a.z0); // painted far to near
    houseCache.set(r, list);
    return list;
  }

  // Trees per row: groves on the lower slopes and a line along each river bank.
  const treeCache = new Map();
  function rowTrees(r) {
    let list = treeCache.get(r);
    if (list) return list;
    list = [];
    for (let j = 0; j < NCOL; j++) {
      for (let n = 0; n < 2; n++) {
        const x = -X_HALF + (j + hash(j, r, 21 + n)) * CELL;
        const z = (r + hash(j, r, 25 + n)) * CELL;
        const y = heightAt(x, z);
        if (y < 0.08 || y > 7.5 || nearRoad(x, z, 0.4)) continue;
        if (hash(j, r, 29 + n) > 0.35 + 0.9 * noise(x * 0.13, z * 0.13)) continue;
        if (rowHouses(r).some((b) => x > b.x0 - 0.2 && x < b.x1 + 0.2 && z > b.z0 - 0.3 && z < b.z1 + 0.2)) continue;
        list.push({ x, y, z, h: 0.45 + 0.45 * hash(j, r, 33 + n) });
      }
    }
    for (let n = 0; n < 4; n++) {
      const z = (r + (n >> 1) * 0.5 + 0.2) * CELL;
      if (hash(n, r, 37) < 0.25) continue;
      list.push({ x: valleyX(z) + (n & 1 ? 1 : -1) * (RIVER + 0.6), y: 0, z, h: 0.3 + 0.15 * hash(n, r, 41) });
    }
    treeCache.set(r, list);
    return list;
  }

  // Buildings per row of city lots (lot k sits between terrain rows k and k+1).
  const lotCache = new Map();
  function lotRow(k) {
    let list = lotCache.get(k);
    if (list) return list;
    list = [];
    const zc = (k + 0.5) * CELL;
    const c = valleyX(zc);
    const iLo = Math.floor((c - CITY + X_HALF) / CELL);
    const iHi = Math.floor((c + CITY + X_HALF) / CELL);
    for (let i = iLo; i <= iHi; i++) {
      const xc = -X_HALF + (i + 0.5) * CELL;
      const d = Math.abs(xc - c);
      if (d < RIVER + 0.9 || d > CITY - 0.7) continue;
      const u = (d - RIVER) / (CITY - RIVER); // 0 at the river, 1 at the foothills
      if (hash(i, k, 1) > 0.92 - 0.5 * u) continue;
      const hw = CELL * (0.27 + 0.13 * hash(i, k, 2));
      const hd = CELL * (0.27 + 0.13 * hash(i, k, 3));
      let h = 0.4 + 1.1 * hash(i, k, 4) + (1 - u) * (1 - u) * 5.5 * Math.pow(hash(i, k, 5), 1.6);
      if (hash(i, k, 6) < 0.05 * (1 - u)) h += 4 + 4 * hash(i, k, 7); // landmark towers
      // Rooftop: a setback storey on towers, a small plant room on some low blocks.
      let roof = null, mast = 0;
      if (h > 3 || hash(i, k, 8) < 0.45) {
        const tower = h > 3;
        const rw = hw * (tower ? 0.62 : 0.34), rd = hd * (tower ? 0.62 : 0.34);
        const rx = xc + (tower ? 0 : (hash(i, k, 10) - 0.5) * hw), top = h + (tower ? 0.16 * h : 0.13);
        roof = { i: i + 977, k, x0: rx - rw, x1: rx + rw, z0: zc - rd, z1: zc + rd, y0: h, h: top };
        if (h > 4.5) mast = top + 0.2 * h;
      }
      list.push({ i, k, x0: xc - hw, x1: xc + hw, z0: zc - hd, z1: zc + hd, y0: 0, h, roof, mast });
    }
    lotCache.set(k, list);
    return list;
  }

  /* --------------------------------------------------------------- Colour */

  const PALETTES = {
    light: {
      SKY_TOP: [206, 230, 249],
      SKY_HORIZON: [240, 248, 254],
      HAZE: [230, 242, 252],
      GROUND: [240, 247, 253],
      LINE: [
        [14, 165, 233], // valley floor  (sky-500)
        [14, 165, 233], // foothills
        [2, 132, 199], // slopes        (sky-600)
        [7, 89, 133], // crests         (sky-800)
      ],
      LINE_ALPHA: [0.16, 0.3, 0.36, 0.4],
      SCAN: [2, 132, 199], // sky-600
      SCAN_GLOW: [186, 230, 253],
      EDGE: [62, 142, 200],
      WATER: [170, 214, 245],
      WINDOW: [245, 158, 11], // amber-500
      FACE_FRONT: [220, 236, 250],
      FACE_SIDE: [196, 221, 242],
      FACE_TOP: [246, 251, 255],
      HEADLIGHT: [245, 158, 11],
      TAILLIGHT: [244, 63, 94],
      RIDGE_FILL: [[200, 225, 245], [212, 232, 248], [230, 242, 252]],
      SHADE_DARK: [92, 148, 198],
      SHADE_LIGHT: [255, 255, 255],
      SHADE_ALPHA: 0.55,
      CONTOUR: [12, 92, 152],
      CONTOUR_ALPHA: 0.5,
      TREE: [112, 172, 214],
      ROAD: [255, 255, 255],
      ROOF: [126, 182, 226],
      WINDOW_DIM: [120, 172, 214],
      CLOUD: [255, 255, 255],
      CLOUD_ALPHA: 0.85,
      GLOW: [255, 255, 255],
      GLOW_ALPHA: 0.35,
      STAR: [255, 255, 255],
    },
    dark: {
      SKY_TOP: [22, 58, 104],
      SKY_HORIZON: [38, 88, 142],
      HAZE: [28, 68, 114],
      GROUND: [20, 54, 98],
      LINE: [
        [56, 189, 248], // valley floor  (sky-400)
        [56, 189, 248], // foothills
        [125, 211, 252], // slopes        (sky-300)
        [224, 242, 254], // crests       (sky-100)
      ],
      LINE_ALPHA: [0.16, 0.42, 0.6, 0.78],
      SCAN: [103, 232, 249], // cyan-300
      SCAN_GLOW: [36, 114, 164],
      EDGE: [125, 211, 252], // sky-300
      WATER: [26, 88, 146],
      WINDOW: [253, 230, 138], // amber-200
      FACE_FRONT: [30, 72, 120],
      FACE_SIDE: [21, 54, 95],
      FACE_TOP: [44, 96, 150],
      HEADLIGHT: [254, 243, 199],
      TAILLIGHT: [251, 113, 133],
      RIDGE_FILL: [[40, 92, 146], [34, 80, 131], [28, 68, 114]],
      SHADE_DARK: [10, 32, 66],
      SHADE_LIGHT: [92, 156, 212],
      SHADE_ALPHA: 0.5,
      CONTOUR: [186, 230, 253],
      CONTOUR_ALPHA: 0.42,
      TREE: [58, 124, 178],
      ROAD: [120, 172, 216],
      ROOF: [84, 146, 202],
      WINDOW_DIM: [96, 160, 214],
      CLOUD: [148, 190, 230],
      CLOUD_ALPHA: 0.2,
      GLOW: [56, 189, 248],
      GLOW_ALPHA: 0.1,
      STAR: [230, 240, 255],
    },
  };
  const isDark = () => document.documentElement.classList.contains('dark');
  let SKY_TOP, SKY_HORIZON, HAZE, GROUND, LINE, LINE_ALPHA, SCAN, SCAN_GLOW, EDGE, WATER, WINDOW,
    FACE_FRONT, FACE_SIDE, FACE_TOP, HEADLIGHT, TAILLIGHT, RIDGE_FILL, GLOW, GLOW_ALPHA, STAR,
    SHADE_DARK, SHADE_LIGHT, SHADE_ALPHA, CONTOUR, CONTOUR_ALPHA, TREE, ROAD, ROOF, WINDOW_DIM, CLOUD, CLOUD_ALPHA;

  const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a.toFixed(3)})`;

  // Fog-level lookup for building colours, so the hot loop allocates no strings.
  const FOG_STEPS = 48;
  let buildingLUT = [];
  const makeBuildingLUT = () => Array.from({ length: FOG_STEPS + 1 }, (_, n) => {
    const fog = n / FOG_STEPS;
    return {
      front: rgba(mix(FACE_FRONT, HAZE, fog), 1),
      side: rgba(mix(FACE_SIDE, HAZE, fog), 1),
      top: rgba(mix(FACE_TOP, HAZE, fog), 1),
      edge: rgba(EDGE, 0.72 * (1 - fog)),
      window: rgba(WINDOW, 0.85 * (1 - fog)),
      dim: rgba(WINDOW_DIM, 0.6 * (1 - fog)),
      floor: rgba(EDGE, 0.26 * (1 - fog)),
    };
  });
  let shadeColors = [], cloudSprite = null;
  // One soft cumulus, drawn once and reused at different sizes.
  function makeCloud() {
    const c = document.createElement('canvas');
    c.width = 360;
    c.height = 130;
    const g = c.getContext('2d');
    for (let n = 0; n < 16; n++) {
      const u = (n + 0.5) / 16;
      const r = 18 + 34 * Math.sin(Math.PI * u) * (0.6 + 0.4 * hash(n, 3, 51));
      const x = 40 + 280 * u, y = 92 - r * 0.6 * hash(n, 5, 52);
      const fill = g.createRadialGradient(x, y, 0, x, y, r);
      fill.addColorStop(0, rgba(CLOUD, 0.5));
      fill.addColorStop(1, rgba(CLOUD, 0));
      g.fillStyle = fill;
      g.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    return c;
  }
  let darkMode = isDark();
  function applyPalette() {
    ({
      SKY_TOP, SKY_HORIZON, HAZE, GROUND, LINE, LINE_ALPHA, SCAN, SCAN_GLOW, EDGE, WATER, WINDOW,
      FACE_FRONT, FACE_SIDE, FACE_TOP, HEADLIGHT, TAILLIGHT, RIDGE_FILL, GLOW, GLOW_ALPHA, STAR,
    SHADE_DARK, SHADE_LIGHT, SHADE_ALPHA, CONTOUR, CONTOUR_ALPHA, TREE, ROAD, ROOF, WINDOW_DIM, CLOUD, CLOUD_ALPHA,
    } = PALETTES[darkMode ? 'dark' : 'light']);
    buildingLUT = makeBuildingLUT();
    shadeColors = Array.from({ length: SHADES }, (_, n) => mix(SHADE_DARK, SHADE_LIGHT, n / (SHADES - 1)));
    cloudSprite = makeCloud();
  }
  applyPalette();
  function nearBuildingColors(fog, nf) {
    const face = (c) => rgba(mix(GROUND, mix(c, HAZE, fog), nf), 1);
    return {
      front: face(FACE_FRONT),
      side: face(FACE_SIDE),
      top: face(FACE_TOP),
      edge: rgba(EDGE, 0.72 * (1 - fog) * (0.2 + 0.8 * nf)),
      window: rgba(WINDOW, 0.85 * (1 - fog) * nf),
      dim: rgba(WINDOW_DIM, 0.6 * (1 - fog) * nf),
      floor: rgba(EDGE, 0.26 * (1 - fog) * nf),
    };
  }

  /* ------------------------------------------------------------- Viewport */

  let W = 0, H = 0, dpr = 1, f = 1, cx = 0, cy0 = 0, lowRes = false;
  let skyGrad = null, glowGrad = null, fadeGrad = null;
  let frameMs = 0; // minimum time between frames, 0 = every display frame
  // Level of detail: strips beyond `batchDepth` are painted in one go; storey lines and
  // windows appear once a storey is this many pixels tall.
  let batchDepth = 30, floorLinePx = 2.6, windowPx = 4, contours = true;
  let stars = [];
  const RIDGES = [
    { depth: 190, base: 10, amp: 34, scale: 2.1, seed: 11, line: 0.16 },
    { depth: 130, base: 7, amp: 26, scale: 3.3, seed: 37, line: 0.2 },
    { depth: 90, base: 5, amp: 18, scale: 4.6, seed: 71, line: 0.24 },
  ];
  // Distant ridgelines are sampled once by azimuth and looked up per frame.
  const AZ_MIN = -2.2, AZ_STEP = 0.002;
  const AZ_N = Math.ceil(4.4 / AZ_STEP) + 1;
  for (const layer of RIDGES) {
    layer.profile = new Float32Array(AZ_N);
    for (let n = 0; n < AZ_N; n++) {
      const az = AZ_MIN + n * AZ_STEP;
      layer.profile[n] = layer.base + layer.amp * ridged(az * layer.scale + layer.seed, layer.seed * 0.37);
    }
  }

  let sizeKey = '';
  function resize() {
    const w = section.clientWidth, full = section.clientHeight;
    if (!w || !full) return;
    // The part of the section seen first; the scene is framed on it.
    const view = Math.min(full, Math.max(window.innerHeight || 800, 560));
    // On phones the section is several screens tall: draw the first one only.
    const small = w < 768, capped = small && full > view;
    const h = capped ? view : full;
    let ratio = Math.min(window.devicePixelRatio || 1, lowRes ? 1 : 1.5);
    if (w * h * ratio * ratio > 5e6) ratio = Math.max(1, Math.sqrt(5e6 / (w * h)));
    // The section grows while the page is still being parsed; the canvas often does not.
    const key = [w, h, ratio, capped, darkMode].join();
    if (key === sizeKey) return;
    sizeKey = key;
    W = w;
    H = h;
    dpr = ratio;
    frameMs = small ? 1000 / (verySlow ? 20 : 30) : 0;
    batchDepth = small ? 12 : 30;
    floorLinePx = small ? 4 : 2.6;
    windowPx = small ? 6 : 4;
    contours = !small && !lowRes; // too fine to read on a phone
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.height = capped ? `${H}px` : '';
    host.style.background = capped ? rgba(GROUND, 1) : '';

    cy0 = view * 0.44;
    f = Math.max(W * 0.5, view * 0.62);
    cx = W / 2;

    skyGrad = ctx.createLinearGradient(0, 0, 0, cy0 + 40);
    skyGrad.addColorStop(0, rgba(SKY_TOP, 1));
    skyGrad.addColorStop(0.65, rgba(mix(SKY_TOP, SKY_HORIZON, 0.45), 1));
    skyGrad.addColorStop(1, rgba(SKY_HORIZON, 1));
    glowGrad = ctx.createRadialGradient(cx, cy0, 0, cx, cy0, Math.max(W, view) * 0.6);
    glowGrad.addColorStop(0, rgba(GLOW, GLOW_ALPHA));
    glowGrad.addColorStop(1, rgba(GLOW, 0));
    fadeGrad = null;
    if (capped) {
      fadeGrad = ctx.createLinearGradient(0, H * 0.7, 0, H);
      fadeGrad.addColorStop(0, rgba(GROUND, 0));
      fadeGrad.addColorStop(1, rgba(GROUND, 1));
    }

    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const count = Math.round((W * cy0) / 6000);
    stars = Array.from({ length: count }, () => ({
      x: rand() * W,
      y: rand() * cy0 * 0.92,
      a: 0.12 + rand() * 0.5,
      p: rand() * Math.PI * 2,
      s: rand() < 0.15 ? 1.6 : 1,
    }));

    render(lastT);
  }

  /* -------------------------------------------------------------- Render */

  const MAX_ROWS = Math.ceil((Z_FAR - Z_NEAR) / CELL) + 3;
  const PX = new Float32Array(MAX_ROWS * (NCOL + 1));
  const PY = new Float32Array(MAX_ROWS * (NCOL + 1));
  const Q = new Float32Array(16); // projected building corners

  let camX = 0, camZ = 40, yaw = 0, cy = 0, cosY = 1, sinY = 0;
  let mouseX = 0, mouseY = 0, lookX = 0, lookY = 0;

  // Project a world point into Q[slot*2], Q[slot*2+1]; returns view depth.
  function proj(slot, x, y, z) {
    const dx = x - camX, dz = z - camZ;
    const rz = Math.max(0.5, dx * sinY + dz * cosY);
    const s = f / rz;
    Q[slot * 2] = cx + (dx * cosY - dz * sinY) * s;
    Q[slot * 2 + 1] = cy - (y - CAM_Y) * s;
    return rz;
  }

  // Scan sweep intensity at world z: sharp leading edge, fading trail behind it.
  function scanAt(z, scanZ) {
    const dz = z - scanZ;
    if (dz < -1.2 || dz > 8) return 0;
    return dz < 0 ? 1 + dz / 1.2 : (1 - dz / 8) * (1 - dz / 8);
  }

  function fogAt(depth) {
    return Math.pow(clamp01((depth - Z_NEAR) / (Z_FAR - Z_NEAR)), 1.35);
  }
  // The near field dissolves into plain ground so the lower half stays calm behind text.
  function nearFadeAt(depth) {
    return smooth(clamp01((depth - 6) / 16));
  }

  function drawSky(t) {
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, W, cy + 40);
    ctx.fillStyle = rgba(HAZE, 1);
    ctx.fillRect(0, cy + 40, W, H - cy - 40);
    ctx.fillStyle = glowGrad;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = rgba(STAR, 1);
    const shift = yaw * f;
    for (const st of stars) {
      let x = (st.x - shift) % W;
      if (x < 0) x += W;
      ctx.globalAlpha = st.a * (0.65 + 0.35 * Math.sin(t * 0.8 + st.p));
      ctx.fillRect(x, st.y + (cy - cy0), st.s, st.s);
    }
    ctx.globalAlpha = 1;
  }

  function drawClouds(t) {
    ctx.globalAlpha = CLOUD_ALPHA;
    for (let n = 0; n < 8; n++) {
      const w = (0.16 + 0.16 * hash(n, 1, 53)) * Math.max(W, 700);
      const span = W + 2 * w;
      let x = (hash(n, 2, 54) * span + t * (2 + 3 * hash(n, 3, 55)) - yaw * f * 0.6) % span;
      if (x < 0) x += span;
      ctx.drawImage(cloudSprite, x - w, cy * (0.08 + 0.09 * n) - w * 0.18, w, w * 0.36);
    }
    ctx.globalAlpha = 1;
  }

  function drawRidges() {
    for (const [n, layer] of RIDGES.entries()) {
      const k = f / layer.depth;
      ctx.beginPath();
      ctx.moveTo(-10, H);
      for (let sx = -10; sx <= W + 10; sx += 4) {
        const az = Math.atan((sx - cx) / f) + yaw + camX / layer.depth;
        const a = Math.min(AZ_N - 1, Math.max(0, Math.round((az - AZ_MIN) / AZ_STEP)));
        ctx.lineTo(sx, cy - (layer.profile[a] - CAM_Y) * k);
      }
      ctx.lineTo(W + 10, H);
      ctx.closePath();
      ctx.fillStyle = rgba(RIDGE_FILL[n], 1);
      ctx.fill();
      ctx.strokeStyle = rgba(EDGE, layer.line);
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  // Hillshade: cells of one strip, batched by shade class.
  function drawShade(r, near, far, jLo, jHi, a) {
    if (a < 0.02) return;
    const sh = rowShade(r);
    const paths = [];
    for (let j = jLo; j < jHi; j++) {
      const c = sh[j];
      if (c === 255) continue;
      const p = (paths[c] ||= new Path2D());
      p.moveTo(PX[near + j], PY[near + j]);
      p.lineTo(PX[near + j + 1], PY[near + j + 1]);
      p.lineTo(PX[far + j + 1], PY[far + j + 1]);
      p.lineTo(PX[far + j], PY[far + j]);
    }
    for (let c = 0; c < SHADES; c++) {
      if (!paths[c]) continue;
      ctx.fillStyle = rgba(shadeColors[c], a);
      ctx.fill(paths[c]);
    }
  }

  // Contour lines through one strip (marching squares), every fifth one heavier.
  const CONTOUR_STEP = 1.5;
  function drawContours(hsN, hsF, near, far, jLo, jHi, a) {
    if (a < 0.03) return;
    const minor = new Path2D(), index = new Path2D();
    const h = [0, 0, 0, 0], v = [0, 0, 0, 0];
    for (let j = jLo; j < jHi; j++) {
      h[0] = hsN[j]; h[1] = hsN[j + 1]; h[2] = hsF[j + 1]; h[3] = hsF[j];
      v[0] = near + j; v[1] = near + j + 1; v[2] = far + j + 1; v[3] = far + j;
      const hi = Math.max(h[0], h[1], h[2], h[3]);
      for (let n = Math.floor(Math.min(h[0], h[1], h[2], h[3]) / CONTOUR_STEP) + 1; n * CONTOUR_STEP < hi; n++) {
        const level = n * CONTOUR_STEP;
        const p = n % 5 ? minor : index;
        let pen = false;
        for (let e = 0; e < 4; e++) {
          const g = (e + 1) & 3;
          if (h[e] < level === h[g] < level) continue;
          const u = (level - h[e]) / (h[g] - h[e]);
          const x = lerp(PX[v[e]], PX[v[g]], u), y = lerp(PY[v[e]], PY[v[g]], u);
          if (pen) p.lineTo(x, y); else p.moveTo(x, y);
          pen = !pen;
        }
      }
    }
    ctx.strokeStyle = rgba(CONTOUR, a);
    ctx.lineWidth = 0.8;
    ctx.stroke(minor);
    ctx.lineWidth = 1.5;
    ctx.stroke(index);
  }

  function drawTrees(r, a) {
    if (a < 0.05) return;
    ctx.beginPath();
    for (const tr of rowTrees(r)) {
      const dx = tr.x - camX, dz = tr.z - camZ;
      const rz = dx * sinY + dz * cosY;
      if (rz < 3) continue;
      const k = f / rz;
      const x = cx + (dx * cosY - dz * sinY) * k;
      if (x < -20 || x > W + 20) continue;
      const y = cy - (tr.y - CAM_Y) * k, hh = tr.h * k, ww = hh * 0.3;
      if (hh < 1.5) continue;
      // Two stacked tiers read as a conifer once close enough.
      ctx.moveTo(x - ww, y);
      ctx.lineTo(x + ww, y);
      ctx.lineTo(x + ww * 0.4, y - hh * 0.5);
      ctx.lineTo(x + ww * 0.7, y - hh * 0.5);
      ctx.lineTo(x, y - hh);
      ctx.lineTo(x - ww * 0.7, y - hh * 0.5);
      ctx.lineTo(x - ww * 0.4, y - hh * 0.5);
    }
    ctx.fillStyle = rgba(TREE, a);
    ctx.fill();
  }

  // The stretch of each hillslope road that crosses one strip, draped on the mesh.
  function drawHillRoads(zNear, zFar, fog, nf, alpha) {
    const a = (1 - fog) * nf * alpha;
    if (a < 0.03) return;
    const STEPS = 3;
    const fill = new Path2D(), edge = new Path2D();
    for (const side of [-1, 1]) {
      for (let n = 0; n < 2; n++) {
        for (let q = 0; q <= STEPS; q++) {
          // Stay a hair inside the strip so both ends use its own two grid rows.
          const z = lerp(zNear + 1e-4, zFar - 1e-4, q / STEPS), x = roadX(n, side, z);
          proj(q * 2, x - HILL_ROAD, meshHeight(x - HILL_ROAD, z) + 0.03, z);
          proj(q * 2 + 1, x + HILL_ROAD, meshHeight(x + HILL_ROAD, z) + 0.03, z);
        }
        const last = STEPS * 2;
        if (Math.max(Q[0], Q[2], Q[last * 2]) < -20 || Math.min(Q[0], Q[2], Q[last * 2]) > W + 20) continue;
        for (let q = 0; q <= STEPS; q++) {
          const o = q * 4;
          if (q) { fill.lineTo(Q[o], Q[o + 1]); edge.lineTo(Q[o], Q[o + 1]); }
          else { fill.moveTo(Q[o], Q[o + 1]); edge.moveTo(Q[o], Q[o + 1]); }
        }
        for (let q = STEPS; q >= 0; q--) {
          const o = q * 4 + 2;
          fill.lineTo(Q[o], Q[o + 1]);
          if (q === STEPS) edge.moveTo(Q[o], Q[o + 1]); else edge.lineTo(Q[o], Q[o + 1]);
        }
        fill.closePath();
      }
    }
    ctx.fillStyle = rgba(ROAD, 0.95 * a);
    ctx.fill(fill);
    ctx.strokeStyle = rgba(EDGE, 0.8 * a);
    ctx.lineWidth = 1;
    ctx.stroke(edge);
  }

  // Gabled house: walls as a box, ridge parallel to the viewer.
  function addHouse(b) {
    addBox(b);
    const zMid = (b.z0 + b.z1) / 2, eave = 0.05, ridge = b.h + 0.24;
    proj(0, b.x0 - eave, b.h, b.z0 - eave);
    proj(1, b.x1 + eave, b.h, b.z0 - eave);
    if (Q[2] < -10 || Q[0] > W + 10 || Math.min(Q[1], Q[3]) > H + 60) return;
    proj(2, b.x1 + eave, ridge, zMid);
    proj(3, b.x0 - eave, ridge, zMid);
    proj(4, b.x0 - eave, b.h, b.z1 + eave);
    proj(5, b.x1 + eave, b.h, b.z1 + eave);
    const roof = layer('roof');
    if (camX < b.x0) addPoly(layer('side'), 0, 3, 4);
    if (camX > b.x1) addPoly(layer('side'), 1, 5, 2);
    addPoly(roof, 0, 1, 2, 3);
    roof.closePath();
  }

  // Cable-stayed bridge across the river.
  function drawBridge(z, fog, nf, alpha) {
    const c = valleyX(z), L = c - RIVER - 0.5, R = c + RIVER + 0.5;
    const face = (col) => rgba(mix(GROUND, mix(col, HAZE, fog), nf), alpha);
    proj(0, L, 0.16, z);
    proj(1, R, 0.16, z);
    proj(2, R, 0.16, z + 0.4);
    proj(3, L, 0.16, z + 0.4);
    ctx.beginPath();
    ctx.moveTo(Q[0], Q[1]);
    ctx.lineTo(Q[2], Q[3]);
    ctx.lineTo(Q[4], Q[5]);
    ctx.lineTo(Q[6], Q[7]);
    ctx.closePath();
    ctx.fillStyle = face(FACE_TOP);
    ctx.fill();
    for (const side of [-1, 1]) {
      const px = c + side * RIVER * 0.62;
      proj(4, px, 0, z);
      proj(5, px, 1.15, z);
      ctx.moveTo(Q[8], Q[9]);
      ctx.lineTo(Q[10], Q[11]);
      for (const reach of [-0.75, -0.4, 0.4, 0.75]) {
        proj(6, px + reach, 0.16, z);
        ctx.moveTo(Q[10], Q[11]);
        ctx.lineTo(Q[12], Q[13]);
      }
    }
    ctx.strokeStyle = rgba(EDGE, 0.85 * (1 - fog) * nf * alpha);
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function drawRiverAndTraffic(zNear, zFar, fog, nf, alpha, t) {
    const cN = valleyX(zNear), cF = valleyX(zFar);
    proj(0, cN - RIVER, 0, zNear);
    proj(1, cN + RIVER, 0, zNear);
    proj(2, cF + RIVER, 0, zFar);
    proj(3, cF - RIVER, 0, zFar);
    if (Math.max(Q[0], Q[6]) < -20 || Math.min(Q[2], Q[4]) > W + 20) return;

    ctx.beginPath();
    ctx.moveTo(Q[0], Q[1]);
    ctx.lineTo(Q[2], Q[3]);
    ctx.lineTo(Q[4], Q[5]);
    ctx.lineTo(Q[6], Q[7]);
    ctx.closePath();
    ctx.fillStyle = rgba(mix(GROUND, mix(WATER, HAZE, fog), 0.3 + 0.7 * nf), alpha);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(Q[0], Q[1]);
    ctx.lineTo(Q[6], Q[7]);
    ctx.moveTo(Q[2], Q[3]);
    ctx.lineTo(Q[4], Q[5]);
    ctx.strokeStyle = rgba(SCAN, 0.5 * (1 - fog) * nf * alpha);
    ctx.lineWidth = 1;
    ctx.stroke();

    // Ripples drifting downstream.
    ctx.beginPath();
    for (let n = 0; n < 3; n++) {
      const row = Math.round(zNear / CELL);
      const z = zNear + CELL * ((hash(row, n, 61) + t * 0.12) % 1);
      const x = valleyX(z) + (hash(row, n, 62) - 0.5) * 1.7 * RIVER, w = 0.12 + 0.2 * hash(row, n, 63);
      proj(4, x - w, 0, z);
      proj(5, x + w, 0, z);
      ctx.moveTo(Q[8], Q[9]);
      ctx.lineTo(Q[10], Q[11]);
    }
    ctx.strokeStyle = rgba(SCAN, 0.35 * (1 - fog) * nf * alpha);
    ctx.stroke();

    // Light trails on the riverside roads: oncoming on the left, outbound on the right.
    const depth = (zNear + zFar) / 2 - camZ;
    const width = Math.min(2.6, Math.max(0.7, (f / depth) * 0.05));
    const SP = 1.9;
    for (let lane = 0; lane < 2; lane++) {
      const dir = lane === 0 ? -1 : 1;
      const offset = (lane === 0 ? -1 : 1) * (RIVER + 0.25);
      const shift = dir * t * 2.6 + lane * 0.7;
      ctx.beginPath();
      for (let m = Math.ceil((zNear - shift) / SP); ; m++) {
        const z = m * SP + shift;
        if (z >= zFar) break;
        if (hash(m, lane, 13) > 0.6) continue;
        const tail = z - dir * 0.8;
        proj(0, valleyX(z) + offset, 0.05, z);
        proj(1, valleyX(tail) + offset, 0.05, tail);
        ctx.moveTo(Q[0], Q[1]);
        ctx.lineTo(Q[2], Q[3]);
      }
      ctx.strokeStyle = rgba(dir < 0 ? HEADLIGHT : TAILLIGHT, 0.85 * (1 - fog) * nf * alpha);
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.stroke();
    }
    ctx.lineCap = 'butt';
  }

  function drawBuilding(b, scan) {
    // The rooftop storey goes behind the parapet when seen from below, on top otherwise.
    const above = CAM_Y > b.h;
    if (!above) drawRoof(b, scan);
    drawBox(b, scan);
    if (above) drawRoof(b, scan);
  }

  function addMast(b) {
    const x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2;
    proj(0, x, b.roof.h, z);
    proj(1, x, b.mast, z);
    const edge = layer('edge');
    edge.moveTo(Q[0], Q[1]);
    edge.lineTo(Q[2], Q[3]);
  }

  function drawRoof(b, scan) {
    if (!b.roof) return;
    if (b.mast) addMast(b);
    drawBox(b.roof, scan);
  }

  // Boxes add their faces to `batch`; `flushBatch` paints them in one go. Away from the
  // camera a whole strip shares one batch, so hundreds of houses cost a handful of fills.
  let batch = {};
  const layer = (name) => (batch[name] ||= new Path2D());

  function flushBatch(zMid, scan) {
    const fog = fogAt(zMid), nf = nearFadeAt(zMid);
    const lut = nf < 1 ? nearBuildingColors(fog, nf) : buildingLUT[Math.round(fog * FOG_STEPS)];
    const { side, top, front, lines, dim, lit, edge, roof } = batch;
    batch = {};
    const fill = (path, color) => {
      if (!path) return;
      ctx.fillStyle = color;
      ctx.fill(path);
    };
    fill(side, lut.side);
    fill(top, lut.top);
    fill(front, lut.front);
    if (lines) {
      ctx.strokeStyle = lut.floor;
      ctx.lineWidth = 0.7;
      ctx.stroke(lines);
    }
    fill(dim, lut.dim);
    fill(lit, lut.window);
    if (edge) {
      ctx.strokeStyle = scan > 0 ? rgba(mix(EDGE, SCAN, scan), Math.max(0.72, scan) * (1 - fog) * nf) : lut.edge;
      ctx.lineWidth = zMid < 12 ? 1.2 : 1;
      ctx.stroke(edge);
    }
    if (roof) {
      fill(roof, rgba(mix(GROUND, mix(ROOF, HAZE, fog), nf), 1));
      ctx.strokeStyle = rgba(EDGE, 0.72 * (1 - fog) * (0.2 + 0.8 * nf));
      ctx.lineWidth = 1;
      ctx.stroke(roof);
    }
  }

  // Add the polygon through the given corners of Q to a path. Fills close by themselves,
  // so only a path that is also stroked (the roofs) needs `closePath`.
  function addPoly(path, a, b, c, d) {
    path.moveTo(Q[a * 2], Q[a * 2 + 1]);
    path.lineTo(Q[b * 2], Q[b * 2 + 1]);
    path.lineTo(Q[c * 2], Q[c * 2 + 1]);
    if (d !== undefined) path.lineTo(Q[d * 2], Q[d * 2 + 1]);
  }

  // Storey lines and windows of one wall. Corners: a/c bottom, d/e top, with a-d and c-e vertical.
  function addWall(b, a, c, d, e, width, salt, floors, tall, floorPx) {
    const ax = Q[a * 2], ay = Q[a * 2 + 1], bx = Q[c * 2] - ax, by = Q[c * 2 + 1] - ay;
    const dy = Q[d * 2 + 1] - ay, ey = Q[e * 2 + 1] - Q[c * 2 + 1] - dy;
    if (Math.abs(bx) < 4) return;
    const y = (u, v) => ay + by * u + (dy + ey * u) * v;
    const lines = layer('lines');
    const cols = Math.max(2, Math.round(width / 0.2));
    const du = 0.21 / cols, dv = (0.34 * 0.2) / tall;
    for (let fl = 0; fl < floors; fl++) {
      const v = (0.19 + fl * 0.34) / tall, vl = v + 0.17 / tall;
      lines.moveTo(ax, y(0, vl));
      lines.lineTo(ax + bx, y(1, vl));
      if (floorPx < windowPx) continue;
      for (let col = 0; col < cols; col++) {
        const pick = hash(b.i * 31 + col + salt, b.k * 17 + fl, 9);
        if (pick > 0.8) continue;
        const u0 = (col + 0.5) / cols - du, u1 = u0 + 2 * du, x0 = ax + bx * u0, x1 = ax + bx * u1;
        const p = layer(pick < 0.2 ? 'lit' : 'dim');
        p.moveTo(x0, y(u0, v - dv));
        p.lineTo(x1, y(u1, v - dv));
        p.lineTo(x1, y(u1, v + dv));
        p.lineTo(x0, y(u0, v + dv));
      }
    }
  }

  function addBox(b) {
    const y0 = b.y0;
    proj(0, b.x0, y0, b.z0); // A front-bottom-left
    proj(1, b.x1, y0, b.z0); // B front-bottom-right
    proj(2, b.x0, b.h, b.z0); // C front-top-left
    proj(3, b.x1, b.h, b.z0); // D front-top-right
    // Sideways or below the canvas: skip before projecting the back.
    if (Math.min(Q[5], Q[7]) > H + 60 || Math.max(Q[0], Q[2]) < -120 || Math.min(Q[0], Q[2]) > W + 120) return;
    proj(4, b.x0, b.h, b.z1); // E back-top-left
    proj(5, b.x1, b.h, b.z1); // F back-top-right
    proj(6, b.x0, y0, b.z1); // G back-bottom-left
    proj(7, b.x1, y0, b.z1); // H back-bottom-right
    let minX = Infinity, maxX = -Infinity, minY = Infinity;
    for (let n = 0; n < 16; n += 2) {
      if (Q[n] < minX) minX = Q[n];
      if (Q[n] > maxX) maxX = Q[n];
      if (Q[n + 1] < minY) minY = Q[n + 1];
    }
    if (maxX < -10 || minX > W + 10 || minY > H + 10) return;

    const showLeft = camX < b.x0, showRight = camX > b.x1, showTop = CAM_Y > b.h;
    if (showLeft) addPoly(layer('side'), 0, 2, 4, 6);
    if (showRight) addPoly(layer('side'), 1, 7, 5, 3);
    if (showTop && !b.gable) addPoly(layer('top'), 2, 3, 5, 4);
    addPoly(layer('front'), 0, 1, 3, 2);

    // Storey lines and windows on the visible walls of nearby buildings.
    const tall = b.h - y0;
    const floorPx = (Q[1] - Q[5]) / (tall / 0.34);
    if (floorPx > floorLinePx && tall > 0.3) {
      const floors = Math.max(1, Math.floor((tall - 0.12) / 0.34));
      addWall(b, 0, 1, 2, 3, b.x1 - b.x0, 0, floors, tall, floorPx);
      if (showLeft) addWall(b, 6, 0, 4, 2, b.z1 - b.z0, 101, floors, tall, floorPx);
      if (showRight) addWall(b, 1, 7, 3, 5, b.z1 - b.z0, 211, floors, tall, floorPx);
    }

    // Visible edges, each drawn once.
    const edge = layer('edge');
    const seg = (a, c) => {
      edge.moveTo(Q[a * 2], Q[a * 2 + 1]);
      edge.lineTo(Q[c * 2], Q[c * 2 + 1]);
    };
    seg(0, 1); seg(1, 3); seg(3, 2); seg(2, 0);
    if (showTop) { seg(2, 4); seg(4, 5); seg(5, 3); }
    if (showLeft) { seg(0, 6); seg(6, 4); if (!showTop) seg(2, 4); }
    if (showRight) { seg(1, 7); seg(7, 5); if (!showTop) seg(3, 5); }
  }

  function drawBox(b, scan) {
    addBox(b);
    flushBatch((b.z0 + b.z1) / 2 - camZ, scan);
  }

  // Houses and buildings of one strip, the ones nearest the camera axis last.
  const buildings = [];
  function drawStripBuildings(r, depth, alpha, scanZ) {
    if (depth <= 4) return;
    ctx.globalAlpha = alpha;
    const zMid = (r + 0.5) * CELL, scan = scanAt(zMid - 0.4, scanZ);
    if (depth > batchDepth) {
      for (const b of rowHouses(r)) if (b.gable) addHouse(b); else addBox(b);
      flushBatch(zMid - camZ, scan);
      for (const b of lotRow(r)) {
        addBox(b);
        if (b.roof) addBox(b.roof);
        if (b.mast) addMast(b);
      }
      flushBatch(zMid - camZ, scan);
      ctx.globalAlpha = 1;
      return;
    }
    for (const b of rowHouses(r)) {
      if (b.gable) addHouse(b); else addBox(b);
      flushBatch((b.z0 + b.z1) / 2 - camZ, scanAt(b.z0, scanZ));
    }
    buildings.length = 0;
    for (const b of lotRow(r)) buildings.push(b);
    buildings.sort((a, c) => Math.abs(c.x0 + c.x1 - 2 * camX) - Math.abs(a.x0 + a.x1 - 2 * camX));
    for (const b of buildings) drawBuilding(b, scanAt(b.z0, scanZ));
    ctx.globalAlpha = 1;
  }

  function render(t) {
    if (!W || !H) return;

    // Camera follows the valley, banking gently toward where it turns next.
    camZ = 40 + t * SPEED;
    camX = valleyX(camZ + 2);
    lookX += (mouseX - lookX) * 0.04;
    lookY += (mouseY - lookY) * 0.04;
    yaw = Math.atan2(valleyX(camZ + 16) - camX, 14) * 0.55 + lookX * 0.08;
    cosY = Math.cos(yaw);
    sinY = Math.sin(yaw);
    cy = cy0 + lookY * 24;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawSky(t);
    drawClouds(t);
    drawRidges();

    const r0 = Math.floor((camZ + Z_NEAR) / CELL);
    const r1 = Math.ceil((camZ + Z_FAR) / CELL);
    const nRows = Math.min(MAX_ROWS, r1 - r0 + 1);
    for (let i = 0; i < nRows; i++) {
      const hs = rowHeights(r0 + i);
      const dz = (r0 + i) * CELL - camZ;
      let o = i * (NCOL + 1);
      for (let j = 0; j <= NCOL; j++, o++) {
        const dx = -X_HALF + j * CELL - camX;
        const s = f / Math.max(0.5, dx * sinY + dz * cosY);
        PX[o] = cx + (dx * cosY - dz * sinY) * s;
        PY[o] = cy - (hs[j] - CAM_Y) * s;
      }
    }
    for (const r of rowCache.keys()) if (r < r0 - 1) rowCache.delete(r);
    for (const cache of [lotCache, shadeCache, treeCache, houseCache]) {
      for (const k of cache.keys()) if (k < r0 - 1) cache.delete(k);
    }

    const phase = (t % SCAN_PERIOD) / SCAN_SWEEP;
    const scanZ = reduceMotion.matches || phase > 1 ? -1e9 : camZ + lerp(Z_FAR, 5, phase);

    // Paint strips far to near: each strip's fill hides what lies behind it.
    for (let i = nRows - 2; i >= 0; i--) {
      const zNear = (r0 + i) * CELL, zFar = zNear + CELL;
      const depth = zFar - camZ;
      const fz = clamp01((depth - Z_NEAR) / (Z_FAR - Z_NEAR));
      const fog = Math.pow(fz, 1.35);
      const alpha = 1 - smooth(clamp01((fz - 0.82) / 0.18));
      const nf = nearFadeAt(depth);
      const lineA = (1 - fog) * alpha * (0.25 + 0.75 * nf);
      const near = i * (NCOL + 1), far = near + NCOL + 1;
      const hsN = rowHeights(r0 + i), hsF = rowHeights(r0 + i + 1);

      let jLo = 0, jHi = NCOL;
      while (jLo < NCOL - 1 && PX[near + jLo + 1] < -40 && PX[far + jLo + 1] < -40) jLo++;
      while (jHi > jLo + 1 && PX[near + jHi - 1] > W + 40 && PX[far + jHi - 1] > W + 40) jHi--;

      // Strips wholly below the canvas: only their buildings can still reach into view.
      let top = Infinity;
      for (let j = jLo; j <= jHi; j++) top = Math.min(top, PY[far + j], PY[near + j]);
      if (top > H + 4) {
        drawStripBuildings(r0 + i, depth, alpha, scanZ);
        continue;
      }

      ctx.beginPath();
      ctx.moveTo(PX[far + jLo], PY[far + jLo]);
      for (let j = jLo + 1; j <= jHi; j++) ctx.lineTo(PX[far + j], PY[far + j]);
      for (let j = jHi; j >= jLo; j--) ctx.lineTo(PX[near + j], PY[near + j]);
      ctx.closePath();
      const scan = scanAt(zFar, scanZ) * nf;
      ctx.fillStyle = rgba(mix(mix(GROUND, HAZE, fog), SCAN_GLOW, scan * (1 - fog) * 0.6), alpha);
      ctx.fill();

      const relief = (1 - fog) * alpha * nf;
      drawShade(r0 + i, near, far, jLo, jHi, SHADE_ALPHA * (0.35 + 0.65 * (1 - fog)) * alpha * (0.3 + 0.7 * nf));

      const strip = [new Path2D(), new Path2D(), new Path2D(), new Path2D()];
      const band = (h) => (h < 0.05 ? 0 : h < 4 ? 1 : h < 11 ? 2 : 3);
      for (let j = jLo; j <= jHi; j++) {
        if (j < jHi) {
          const p = strip[band((hsF[j] + hsF[j + 1]) / 2)];
          p.moveTo(PX[far + j], PY[far + j]);
          p.lineTo(PX[far + j + 1], PY[far + j + 1]);
        }
        const p = strip[band((hsN[j] + hsF[j]) / 2)];
        p.moveTo(PX[near + j], PY[near + j]);
        p.lineTo(PX[far + j], PY[far + j]);
      }
      ctx.lineWidth = 1 + scan * 0.6;
      for (let b = 0; b < 4; b++) {
        const a = LINE_ALPHA[b] * lineA;
        ctx.strokeStyle = scan > 0
          ? rgba(mix(LINE[b], SCAN, scan), Math.max(a, 0.95 * scan * (1 - fog) * alpha))
          : rgba(LINE[b], a);
        ctx.stroke(strip[b]);
      }

      if (contours) drawContours(hsN, hsF, near, far, jLo, jHi, CONTOUR_ALPHA * relief);
      drawRiverAndTraffic(zNear, zFar, fog, nf, alpha, t);
      if ((r0 + i) % 9 === 0 && depth > 5) drawBridge(zNear + 0.4, fog, nf, alpha);
      drawHillRoads(zNear, zFar, fog, nf, alpha);
      drawTrees(r0 + i, 0.8 * relief);
      drawStripBuildings(r0 + i, depth, alpha, scanZ);
    }

    if (fadeGrad) {
      ctx.fillStyle = fadeGrad;
      ctx.fillRect(0, H * 0.7, W, H * 0.3 + 1);
    }
  }

  /* ---------------------------------------------------------------- Loop */

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let running = false, visible = true, raf = 0, lastT = 30, lastNow = 0;
  let sampleFrames = 0, sampleTime = 0, verySlow = false;

  function tick(now) {
    raf = requestAnimationFrame(tick);
    if (frameMs && now - lastNow < frameMs - 4) return;
    const dt = Math.min(0.1, (now - lastNow) / 1000 || 0);
    lastNow = now;
    lastT += dt;
    // Slow device: drop to 1x resolution, then (on phones) to a lower frame rate,
    // each after a short sample.
    if (!lowRes ? dpr > 1 : frameMs && !verySlow) {
      const warmup = frameMs ? 15 : 30, last = frameMs ? 60 : 150;
      if (++sampleFrames > warmup) sampleTime += dt;
      if (sampleFrames === last) {
        if (sampleTime / (last - warmup) > (1.35 * (frameMs || 1000 / 54)) / 1000) {
          if (lowRes) verySlow = true; else lowRes = true;
          sampleFrames = sampleTime = 0;
          sizeKey = '';
          resize();
        }
      }
    }
    render(lastT);
  }
  function update() {
    const should = visible && !document.hidden && !reduceMotion.matches;
    if (should && !running) {
      running = true;
      lastNow = performance.now();
      raf = requestAnimationFrame(tick);
    } else if (!should && running) {
      running = false;
      cancelAnimationFrame(raf);
    }
    if (!running) render(lastT);
  }

  function start() {
    veil.before(canvas);
    new ResizeObserver(resize).observe(section);
    new IntersectionObserver((entries) => {
      visible = entries[entries.length - 1].isIntersecting;
      update();
    }).observe(canvas);
    document.addEventListener('visibilitychange', update);
    // Follow the site's light/dark toggle.
    new MutationObserver(() => {
      if (isDark() === darkMode) return;
      darkMode = isDark();
      applyPalette();
      resize();
    }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    reduceMotion.addEventListener?.('change', update);
    window.addEventListener(
      'pointermove',
      (e) => {
        mouseX = e.clientX / window.innerWidth - 0.5;
        mouseY = e.clientY / window.innerHeight - 0.5;
      },
      { passive: true },
    );

    resize();
    update();
  }

  // Build the rows for the first frame in short slices, so the page stays responsive meanwhile.
  camZ = 40 + lastT * SPEED;
  const lastRow = Math.ceil((camZ + Z_FAR) / CELL) + 1;
  (function warmUp(r) {
    const until = performance.now() + 10;
    while (r <= lastRow && performance.now() < until) {
      rowShade(r);
      rowTrees(r); // includes the houses
      lotRow(r);
      r++;
    }
    if (r <= lastRow) setTimeout(warmUp, 0, r); else start();
  })(Math.floor((camZ + Z_NEAR) / CELL));
}

// Mount once the section's content exists, which may be before the page has finished loading.
(() => {
  const mount = () => {
    const section = document.querySelector('.hero-terrain');
    // A following sibling means the section itself is complete.
    if (!section || (document.readyState === 'loading' && !section.nextElementSibling)) return false;
    heroTerrain(section);
    return true;
  };
  if (mount() || document.readyState !== 'loading') return;
  const observer = new MutationObserver(() => {
    if (mount()) observer.disconnect();
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('DOMContentLoaded', () => observer.disconnect());
})();
