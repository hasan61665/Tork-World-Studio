import { mulberry32 } from './prng.js';

/**
 * @typedef {Object} Building
 * @property {number} x  Footprint center X, in meters.
 * @property {number} z  Footprint center Z, in meters.
 * @property {number} w  Footprint width (local X), in meters.
 * @property {number} d  Footprint depth (local Z), in meters.
 * @property {number} h  Height, in meters.
 * @property {number} yaw  Rotation about Y, in radians.
 * @property {number} floors
 * @property {boolean} isTower
 * @property {'school'|'temple'} [tag]  Special civic building type, if any.
 */

/**
 * @typedef {Object} Box
 * @property {number} x @property {number} z
 * @property {number} w @property {number} d @property {number} h
 * @property {number} yaw @property {number} baseY
 * @property {'pillar'|'station'} kind
 */

/**
 * @typedef {Object} Mrt
 * @property {{x:number,z:number}[]} stations
 * @property {Ribbon[]} tracks   Elevated track decks.
 * @property {Box[]} boxes       Support pillars and station platforms.
 */

/**
 * @typedef {Object} Tile
 * @property {number} x @property {number} z
 * @property {number} w @property {number} d @property {number} yaw
 */

/**
 * A flat ribbon following the (possibly curved) road: two warped edge polylines
 * the renderer triangulates into a smooth strip.
 *
 * @typedef {Object} Ribbon
 * @property {[number, number][]} left
 * @property {[number, number][]} right
 * @property {'arterial'|'lane'} [klass]
 * @property {'center'|'lane'} [kind]
 */

/**
 * @typedef {Object} GeomData
 * @property {number[]} positions  Flat [x,y,z,...] in world meters.
 * @property {number[]} indices
 */

/**
 * @typedef {Object} Terrain
 * @property {Ribbon|null} water     River band (world space, unwarped).
 * @property {GeomData|null} mountain Mountain-edge heightfield.
 */

/**
 * @typedef {Object} CityModel
 * @property {Building[]} buildings
 * @property {Ribbon[]} roads
 * @property {Ribbon[]} markings
 * @property {Tile[]} parks
 * @property {Mrt} mrt
 * @property {Terrain} terrain
 * @property {number} size
 * @property {number|string} seed
 */

/**
 * @typedef {Object} GenParams
 * @property {number|string} seed
 * @property {number} sizeKm
 * @property {number} arterialSpacing
 * @property {number} gridRegularity
 * @property {number} curviness
 * @property {number} blockMerge
 * @property {number} parcelSize
 * @property {number} coverage
 * @property {number} towerProb
 * @property {number} parkFrequency
 * @property {number} mrtLines      Number of MRT lines (0-3).
 * @property {number} schoolFreq    Probability a block becomes a school.
 * @property {number} templeFreq    Probability a subdivided block gets a temple.
 * @property {boolean} includeRiver
 * @property {boolean} includeMountain
 * @property {number} terrainCut    0..1, how aggressively terrain eats the area.
 */

/** @type {GenParams} */
export const DEFAULT_PARAMS = {
  seed: 'taipei',
  sizeKm: 1,
  arterialSpacing: 200,
  gridRegularity: 0.55,
  curviness: 0.25,
  blockMerge: 0.25,
  parcelSize: 34,
  coverage: 0.82,
  towerProb: 0.03,
  parkFrequency: 0.08,
  mrtLines: 2,
  schoolFreq: 0.02,
  templeFreq: 0.15,
  includeRiver: true,
  includeMountain: true,
  terrainCut: 0.35,
};

const ELEVATED_Y = 8; // MRT track deck height, in meters

const FLOOR_HEIGHT = 3.2;
const INSET = 11;
const ROAD_W = INSET * 2 - 2; // two-way main roads, ~20 m

/**
 * @param {number} size @param {number} spacing @param {number} regularity
 * @param {() => number} rand
 * @returns {number[]}
 */
function gridLines(size, spacing, regularity, rand) {
  const positions = [0];
  const jitter = (1 - regularity) * spacing * 0.6;
  let pos = 0;
  while (pos < size - spacing * 0.3) {
    pos += Math.max(spacing * 0.4, spacing + (rand() * 2 - 1) * jitter);
    if (pos < size - spacing * 0.3) positions.push(pos);
  }
  positions.push(size);
  return positions;
}

/**
 * @param {() => number} rand @param {GenParams} p
 * @returns {number}
 */
function sampleFloors(rand, p) {
  if (rand() < p.towerProb) return Math.round(18 + rand() * 22);
  return Math.round(3 + Math.pow(rand(), 1.8) * 13);
}

/**
 * Gentle, low-frequency domain warp. Long wavelength keeps neighbouring road
 * samples nearly collinear, so curves stay smooth instead of zig-zagging.
 *
 * @param {number} size @param {number} curviness @param {() => number} rand
 * @returns {null | { point(x:number,z:number):[number,number], yaw(x:number,z:number):number }}
 */
function makeWarp(size, curviness, rand) {
  if (curviness <= 0) return null;
  const amp = curviness * size * 0.045;
  const k1 = (2 * Math.PI) / (size * (1.3 + rand() * 0.5));
  const k2 = (2 * Math.PI) / (size * (1.3 + rand() * 0.5));
  const p1 = rand() * Math.PI * 2;
  const p2 = rand() * Math.PI * 2;
  return {
    point(x, z) {
      return [x + amp * Math.sin(z * k1 + p1), z + amp * Math.sin(x * k2 + p2)];
    },
    yaw(x, z) {
      const dxdz = amp * k1 * Math.cos(z * k1 + p1);
      const dzdx = amp * k2 * Math.cos(x * k2 + p2);
      return 0.5 * (dzdx - dxdz);
    },
  };
}

/**
 * Sample a straight axis-aligned edge and warp every sample, yielding a smooth
 * polyline that hugs the curve exactly (no per-segment rotation artifacts).
 *
 * @param {'h'|'v'} orient  'h' varies X at fixed Z; 'v' varies Z at fixed X.
 * @param {number} fixed
 * @param {number} a0 @param {number} a1
 * @param {ReturnType<typeof makeWarp>} warp
 * @returns {[number, number][]}
 */
function sampleEdge(orient, fixed, a0, a1, warp) {
  const pts = [];
  const len = a1 - a0;
  const n = Math.max(1, Math.round(len / 14));
  for (let i = 0; i <= n; i += 1) {
    const a = a0 + (len * i) / n;
    const x = orient === 'h' ? a : fixed;
    const z = orient === 'h' ? fixed : a;
    pts.push(warp ? warp.point(x, z) : [x, z]);
  }
  return pts;
}

/**
 * Warp a small center-based rect into an oriented Tile (center + yaw). Only safe
 * for small tiles where the warp is locally near-affine.
 *
 * @param {{x:number,z:number,w:number,d:number}} t
 * @param {ReturnType<typeof makeWarp>} warp
 * @returns {Tile}
 */
function warpTile(t, warp) {
  if (!warp) return { x: t.x, z: t.z, w: t.w, d: t.d, yaw: 0 };
  const [x, z] = warp.point(t.x, t.z);
  return { x, z, w: t.w, d: t.d, yaw: warp.yaw(t.x, t.z) };
}

/**
 * Tessellate a large rect into a grid of small warped tiles so it follows the
 * curve without the offset a single big warped tile would show.
 *
 * @param {{x:number,z:number,w:number,d:number}} rect
 * @param {ReturnType<typeof makeWarp>} warp
 * @param {Tile[]} out
 */
function warpFill(rect, warp, out) {
  if (!warp) {
    out.push({ x: rect.x + rect.w / 2, z: rect.z + rect.d / 2, w: rect.w, d: rect.d, yaw: 0 });
    return;
  }
  const nxp = Math.max(1, Math.round(rect.w / 24));
  const nzp = Math.max(1, Math.round(rect.d / 24));
  const cw = rect.w / nxp;
  const cd = rect.d / nzp;
  for (let i = 0; i < nxp; i += 1) {
    for (let j = 0; j < nzp; j += 1) {
      out.push(warpTile(
        { x: rect.x + cw * (i + 0.5), z: rect.z + cd * (j + 0.5), w: cw * 1.04, d: cd * 1.04 },
        warp,
      ));
    }
  }
}

/**
 * Build a road ribbon for a straight axis-aligned rect by sampling its two long
 * edges through the warp.
 *
 * @param {{x:number,z:number,w:number,d:number}} seg
 * @param {'arterial'|'lane'} klass
 * @param {ReturnType<typeof makeWarp>} warp
 * @returns {{ orient:'h'|'v', fixed:number, a0:number, a1:number, thick:number, ribbon:Ribbon }}
 */
function roadRibbon(seg, klass, warp) {
  const horizontal = seg.w >= seg.d;
  const orient = horizontal ? 'h' : 'v';
  const len = horizontal ? seg.w : seg.d;
  let thick = horizontal ? seg.d : seg.w;
  if (klass === 'lane') thick = Math.min(thick, 9);
  const fixed = horizontal ? seg.z : seg.x;
  const a0 = (horizontal ? seg.x : seg.z) - len / 2;
  const a1 = a0 + len;
  return {
    orient,
    fixed,
    a0,
    a1,
    thick,
    ribbon: {
      left: sampleEdge(orient, fixed - thick / 2, a0, a1, warp),
      right: sampleEdge(orient, fixed + thick / 2, a0, a1, warp),
      klass,
    },
  };
}

/**
 * Lay centre (double-yellow) and dashed white lane markings along an arterial,
 * trimmed back from both ends so intersections stay clean.
 *
 * @param {{ orient:'h'|'v', fixed:number, a0:number, a1:number, thick:number }} g
 * @param {ReturnType<typeof makeWarp>} warp
 * @param {Ribbon[]} out
 */
function emitMarkings(g, warp, out) {
  const { orient, fixed, a0, a1, thick } = g;
  const len = a1 - a0;
  const trim = Math.min(len * 0.42, thick);
  const m0 = a0 + trim;
  const m1 = a1 - trim;
  if (m1 <= m0) return;

  for (const off of [-0.5, 0.5]) {
    out.push({
      left: sampleEdge(orient, fixed + off - 0.15, m0, m1, warp),
      right: sampleEdge(orient, fixed + off + 0.15, m0, m1, warp),
      kind: 'center',
    });
  }
  const laneOff = thick * 0.25;
  const dash = 5;
  const gap = 4;
  for (const side of [-laneOff, laneOff]) {
    for (let s = m0; s < m1; s += dash + gap) {
      const e = Math.min(s + dash, m1);
      out.push({
        left: sampleEdge(orient, fixed + side - 0.2, s, e, warp),
        right: sampleEdge(orient, fixed + side + 0.2, s, e, warp),
        kind: 'lane',
      });
    }
  }
}

/**
 * @param {{x:number,z:number,w:number,d:number}} rect
 * @param {number} depth @param {() => number} rand @param {GenParams} p
 * @param {{x:number,z:number,w:number,d:number}[]} parcels
 * @param {{x:number,z:number,w:number,d:number}[]} lanes
 */
function subdivide(rect, depth, rand, p, parcels, lanes) {
  const { x, z, w, d } = rect;
  const target = p.parcelSize;
  const small = w <= target * (0.9 + rand() * 0.6) && d <= target * (0.9 + rand() * 0.6);
  if (small || depth > 9 || Math.min(w, d) < target * 0.7) {
    parcels.push(rect);
    return;
  }
  const splitX = w >= d;
  const len = splitX ? w : d;
  const gap = depth < 2 ? 16 : depth < 4 ? 8 : 4;
  const a = (len - gap) * (0.4 + rand() * 0.2);
  const b = len - gap - a;

  if (gap >= 8) {
    if (splitX) lanes.push({ x: x + a + gap / 2, z: z + d / 2, w: gap, d });
    else lanes.push({ x: x + w / 2, z: z + a + gap / 2, w, d: gap });
  }
  if (splitX) {
    subdivide({ x, z, w: a, d }, depth + 1, rand, p, parcels, lanes);
    subdivide({ x: x + a + gap, z, w: b, d }, depth + 1, rand, p, parcels, lanes);
  } else {
    subdivide({ x, z, w, d: a }, depth + 1, rand, p, parcels, lanes);
    subdivide({ x, z: z + a + gap, w, d: b }, depth + 1, rand, p, parcels, lanes);
  }
}

/**
 * Stage 1 (boundary & terrain): carve a river band and a mountain edge out of
 * the buildable rectangle. Returns a `buildable` predicate (world space) plus
 * render geometry for water and the mountain heightfield.
 *
 * @param {number} size @param {GenParams} p @param {() => number} rand
 * @returns {{ buildable: (x:number,z:number)=>boolean, water: Ribbon|null, mountain: GeomData|null }}
 */
function makeTerrain(size, p, rand) {
  const river = !!p.includeRiver;
  const mountain = !!p.includeMountain;
  const cut = p.terrainCut;

  // River: meandering north-south band near the west edge (Tamsui-like).
  const riverBase = size * 0.16;
  const riverHalf = 40 + cut * 130;
  const rk = (2 * Math.PI) / (size * (0.7 + rand() * 0.4));
  const rph = rand() * Math.PI * 2;
  const riverX = (z) => riverBase + Math.sin(z * rk + rph) * size * 0.07;

  // Mountain: irregular front rising into the south-east corner.
  const mph = rand() * Math.PI * 2;
  const mph2 = rand() * Math.PI * 2;
  const reach = 0.4 + cut * 0.9;
  const front = 2 - reach;
  const maxH = size * 0.16;
  const mountField = (x, z) => {
    const nx = x / size;
    const nz = z / size;
    const m = nx + nz - front + 0.18 * Math.sin(nz * 8 + mph) + 0.14 * Math.sin(nx * 6 + mph2);
    return m > 0 ? m : 0;
  };
  const elev = (x, z) => mountField(x, z) * (maxH / Math.max(0.3, reach));

  const buildable = (x, z) => {
    if (river && Math.abs(x - riverX(z)) < riverHalf) return false;
    if (mountain && mountField(x, z) > 0) return false;
    return true;
  };

  /** @type {Ribbon|null} */
  let water = null;
  if (river) {
    const left = [];
    const right = [];
    const n = Math.max(2, Math.round(size / 20));
    for (let i = 0; i <= n; i += 1) {
      const z = (size * i) / n;
      left.push([riverX(z) - riverHalf, z]);
      right.push([riverX(z) + riverHalf, z]);
    }
    water = { left, right };
  }

  /** @type {GeomData|null} */
  let mountainGeom = null;
  if (mountain) {
    const N = 56;
    const step = size / N;
    const positions = [];
    const indices = [];
    for (let i = 0; i <= N; i += 1) {
      for (let j = 0; j <= N; j += 1) {
        const x = i * step;
        const z = j * step;
        positions.push(x, elev(x, z), z);
      }
    }
    const at = (i, j) => i * (N + 1) + j;
    for (let i = 0; i < N; i += 1) {
      for (let j = 0; j < N; j += 1) {
        if (positions[at(i, j) * 3 + 1] <= 0 && positions[at(i + 1, j) * 3 + 1] <= 0
          && positions[at(i, j + 1) * 3 + 1] <= 0 && positions[at(i + 1, j + 1) * 3 + 1] <= 0) continue;
        const a = at(i, j);
        const b = at(i + 1, j);
        const c = at(i, j + 1);
        const d = at(i + 1, j + 1);
        indices.push(a, c, b, b, c, d);
      }
    }
    if (indices.length) mountainGeom = { positions, indices };
  }

  return { buildable, water, mountain: mountainGeom };
}

/**
 * Build the MRT network: each line follows a major grid corridor with stations
 * spaced ~600 m. Runs before buildings so stations can drive a TOD height
 * gradient. Drawn as an elevated deck on pillars (cf. the Wenhu Line).
 * Pillars and stations are skipped on non-buildable terrain (track stays — it
 * bridges water/mountain).
 *
 * @param {number[]} xs @param {number[]} zs @param {number} size
 * @param {number} count @param {ReturnType<typeof makeWarp>} warp
 * @param {(x:number,z:number)=>boolean} buildable
 * @param {() => number} rand
 * @returns {Mrt}
 */
function makeMrt(xs, zs, size, count, warp, buildable, rand) {
  /** @type {{x:number,z:number}[]} */
  const stations = [];
  /** @type {Ribbon[]} */
  const tracks = [];
  /** @type {Box[]} */
  const boxes = [];

  for (let k = 0; k < count; k += 1) {
    const vertical = k % 2 === 0;
    const lines = vertical ? xs : zs;
    if (lines.length < 3) continue;
    const pos = lines[1 + Math.floor(rand() * (lines.length - 2))];
    const orient = vertical ? 'v' : 'h';
    const at = (a) => (warp
      ? warp.point(vertical ? pos : a, vertical ? a : pos)
      : [vertical ? pos : a, vertical ? a : pos]);

    tracks.push({
      left: sampleEdge(orient, pos - 3.5, 0, size, warp),
      right: sampleEdge(orient, pos + 3.5, 0, size, warp),
      kind: 'mrt',
    });

    for (let a = 25; a < size - 25; a += 45) {
      const [px, pz] = at(a);
      if (!buildable(px, pz)) continue;
      boxes.push({ x: px, z: pz, w: 3, d: 3, h: ELEVATED_Y, yaw: 0, baseY: 0, kind: 'pillar' });
    }

    for (let a = 320; a < size - 220; a += 620 + rand() * 180) {
      const [sx, sz] = at(a);
      if (!buildable(sx, sz)) continue;
      const yaw = (vertical ? Math.PI / 2 : 0)
        + (warp ? warp.yaw(vertical ? pos : a, vertical ? a : pos) : 0);
      stations.push({ x: sx, z: sz });
      boxes.push({ x: sx, z: sz, w: 46, d: 18, h: 5, yaw, baseY: ELEVATED_Y, kind: 'station' });
    }
  }
  return { stations, tracks, boxes };
}

/**
 * Transit-oriented-development multiplier: buildings within ~400 m of a station
 * get taller, falling off to 1 at the radius.
 *
 * @param {number} x @param {number} z
 * @param {{x:number,z:number}[]} stations
 * @returns {number}
 */
export function todFactor(x, z, stations) {
  if (stations.length === 0) return 1;
  const R = 400;
  let dmin = Infinity;
  for (const s of stations) {
    const d = Math.hypot(x - s.x, z - s.z);
    if (d < dmin) dmin = d;
  }
  return dmin >= R ? 1 : 1 + 1.5 * Math.pow(1 - dmin / R, 1.5);
}

/**
 * Emit a school: a green athletic field on ~55% of the block and a short row of
 * low buildings on the rest. A recognizable full-block civic footprint.
 *
 * @param {{x:number,z:number,w:number,d:number}} block
 * @param {ReturnType<typeof makeWarp>} warp
 * @param {Building[]} buildings
 * @param {Tile[]} parks
 * @param {() => number} rand
 */
function emitSchool(block, warp, buildings, parks, rand) {
  const horizontal = block.w >= block.d;
  const split = (horizontal ? block.w : block.d) * 0.55;
  const field = horizontal
    ? { x: block.x, z: block.z, w: split, d: block.d }
    : { x: block.x, z: block.z, w: block.w, d: split };
  const lot = horizontal
    ? { x: block.x + split, z: block.z, w: block.w - split, d: block.d }
    : { x: block.x, z: block.z + split, w: block.w, d: block.d - split };

  warpFill(field, warp, parks);

  const n = 2 + (rand() < 0.5 ? 1 : 0);
  const rowAlongX = lot.w >= lot.d;
  for (let i = 0; i < n; i += 1) {
    const cw = rowAlongX ? lot.w / n : lot.w;
    const cd = rowAlongX ? lot.d : lot.d / n;
    const cx = lot.x + (rowAlongX ? cw * (i + 0.5) : lot.w / 2);
    const cz = lot.z + (rowAlongX ? lot.d / 2 : cd * (i + 0.5));
    const w = Math.max(8, cw * 0.8);
    const dd = Math.max(8, cd * 0.8);
    const t = warpTile({ x: cx, z: cz, w, d: dd }, warp);
    const floors = 3 + Math.floor(rand() * 2);
    buildings.push({
      x: t.x, z: t.z, w: t.w, d: t.d, yaw: t.yaw,
      h: floors * FLOOR_HEIGHT, floors, isTower: false, tag: 'school',
    });
  }
}

/**
 * Generate a city model. Pure and deterministic.
 *
 * @param {GenParams} params
 * @returns {CityModel}
 */
export function generateCity(params) {
  const p = { ...DEFAULT_PARAMS, ...params };
  const rand = mulberry32(p.seed);
  const size = p.sizeKm * 1000;
  const warp = makeWarp(size, p.curviness, rand);
  const terrain = makeTerrain(size, p, rand);
  /** Warp a grid-space point into world space (identity if no warp). */
  const wp = (x, z) => (warp ? warp.point(x, z) : [x, z]);

  const spacing = Math.min(p.arterialSpacing, size * 0.55);
  const xs = gridLines(size, spacing, p.gridRegularity, rand);
  const zs = gridLines(size, spacing, p.gridRegularity, rand);
  const nx = xs.length - 1;
  const nz = zs.length - 1;

  /** @type {{x:number,z:number,w:number,d:number}[]} */
  const blockCells = [];
  const merged = new Set();
  const vRemoved = new Set();
  const hRemoved = new Set();
  for (let i = 0; i < nx; i += 1) {
    for (let j = 0; j < nz; j += 1) {
      if (merged.has(`${i},${j}`)) continue;
      const x = xs[i];
      const z = zs[j];
      let w = xs[i + 1] - x;
      let d = zs[j + 1] - z;
      if (rand() < p.blockMerge && i < nx - 1 && !merged.has(`${i + 1},${j}`)) {
        w = xs[i + 2] - x;
        merged.add(`${i + 1},${j}`);
        vRemoved.add(`${i + 1}|${j}`);
      } else if (rand() < p.blockMerge && j < nz - 1 && !merged.has(`${i},${j + 1}`)) {
        d = zs[j + 2] - z;
        merged.add(`${i},${j + 1}`);
        hRemoved.add(`${i}|${j + 1}`);
      }
      blockCells.push({ x: x + INSET, z: z + INSET, w: w - INSET * 2, d: d - INSET * 2 });
    }
  }

  /** @type {{x:number,z:number,w:number,d:number}[]} */
  const arterials = [];
  for (let a = 1; a < nx; a += 1) {
    for (let j = 0; j < nz; j += 1) {
      if (vRemoved.has(`${a}|${j}`)) continue;
      arterials.push({ x: xs[a], z: (zs[j] + zs[j + 1]) / 2, w: ROAD_W, d: zs[j + 1] - zs[j] });
    }
  }
  for (let b = 1; b < nz; b += 1) {
    for (let i = 0; i < nx; i += 1) {
      if (hRemoved.has(`${i}|${b}`)) continue;
      arterials.push({ x: (xs[i] + xs[i + 1]) / 2, z: zs[b], w: xs[i + 1] - xs[i], d: ROAD_W });
    }
  }

  // Transit stage: stations are placed first so they can attract density.
  const mrt = makeMrt(xs, zs, size, Math.round(p.mrtLines), warp, terrain.buildable, rand);

  /** @type {Building[]} */
  const buildings = [];
  /** @type {Tile[]} */
  const parks = [];
  /** @type {{x:number,z:number,w:number,d:number}[]} */
  const lanesRaw = [];
  const blockParkProb = Math.min(0.25, p.parkFrequency * 1.5);

  for (const block of blockCells) {
    if (block.w < 12 || block.d < 12) continue;
    const [bcx, bcz] = wp(block.x + block.w / 2, block.z + block.d / 2);
    if (!terrain.buildable(bcx, bcz)) continue; // block sits in water/mountain

    // Schools override normal subdivision (full-block civic footprint).
    if (rand() < p.schoolFreq && Math.min(block.w, block.d) > 70) {
      emitSchool(block, warp, buildings, parks, rand);
      continue;
    }

    if (rand() < blockParkProb) {
      warpFill(block, warp, parks); // large park: tessellated to follow the curve
      continue;
    }

    /** @type {{x:number,z:number,w:number,d:number}[]} */
    const parcels = [];
    subdivide(block, 0, rand, p, parcels, lanesRaw);

    // At most one temple per block, on a randomly chosen parcel.
    const templeIdx = rand() < p.templeFreq && parcels.length > 0
      ? Math.floor(rand() * parcels.length)
      : -1;

    for (let pi = 0; pi < parcels.length; pi += 1) {
      const parcel = parcels[pi];
      const setback = (1 - p.coverage) * 0.5;
      const w = parcel.w * (1 - setback * 2);
      const dd = parcel.d * (1 - setback * 2);
      if (w < 6 || dd < 6) continue;
      const center = { x: parcel.x + parcel.w / 2, z: parcel.z + parcel.d / 2, w, d: dd };

      if (pi === templeIdx) {
        const t = warpTile({ x: center.x, z: center.z, w: Math.min(w, 18), d: Math.min(dd, 18) }, warp);
        buildings.push({
          x: t.x, z: t.z, w: t.w, d: t.d, yaw: t.yaw,
          h: 2 * FLOOR_HEIGHT * 1.6, floors: 2, isTower: false, tag: 'temple',
        });
        continue;
      }

      const t = warpTile(center, warp);
      if (!terrain.buildable(t.x, t.z)) continue; // trim ragged edge along terrain

      if (rand() < p.parkFrequency) {
        parks.push({ x: t.x, z: t.z, w: t.w, d: t.d, yaw: t.yaw });
        continue;
      }
      const floors = Math.max(1, Math.round(sampleFloors(rand, p) * todFactor(t.x, t.z, mrt.stations)));
      buildings.push({
        x: t.x, z: t.z, w: t.w, d: t.d, yaw: t.yaw,
        h: floors * FLOOR_HEIGHT, floors, isTower: floors >= 18,
      });
    }
  }

  if (p.parkFrequency > 0 && parks.length === 0 && buildings.length > 0) {
    const b = buildings.pop();
    parks.push({ x: b.x, z: b.z, w: b.w, d: b.d, yaw: b.yaw });
  }

  /** @type {Ribbon[]} */
  const roads = [];
  /** @type {Ribbon[]} */
  const markings = [];
  for (const seg of arterials) {
    const [mx, mz] = wp(seg.x, seg.z);
    if (!terrain.buildable(mx, mz)) continue;
    const g = roadRibbon(seg, 'arterial', warp);
    roads.push(g.ribbon);
    emitMarkings(g, warp, markings);
  }
  for (const seg of lanesRaw) {
    const [mx, mz] = wp(seg.x, seg.z);
    if (!terrain.buildable(mx, mz)) continue;
    roads.push(roadRibbon(seg, 'lane', warp).ribbon);
  }

  return {
    buildings,
    roads,
    markings,
    parks,
    mrt,
    terrain: { water: terrain.water, mountain: terrain.mountain },
    size,
    seed: p.seed,
  };
}

/**
 * @param {CityModel} model
 * @returns {{ buildingCount: number, towerCount: number, schoolCount: number, templeCount: number, stationCount: number, avgFloors: number }}
 */
export function cityStats(model) {
  const n = model.buildings.length;
  const totalFloors = model.buildings.reduce((sum, b) => sum + b.floors, 0);
  return {
    buildingCount: n,
    towerCount: model.buildings.filter((b) => b.isTower).length,
    schoolCount: model.buildings.filter((b) => b.tag === 'school').length,
    templeCount: model.buildings.filter((b) => b.tag === 'temple').length,
    stationCount: model.mrt.stations.length,
    avgFloors: n ? totalFloors / n : 0,
  };
}
