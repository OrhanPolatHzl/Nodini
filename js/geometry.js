/* ============================================================
   geometry.js — procedural geometry kernel
   ============================================================ */

/* ---------- vector helpers ---------- */
export const vadd = (a,b)=>[a[0]+b[0], a[1]+b[1], a[2]+b[2]];
export const vsub = (a,b)=>[a[0]-b[0], a[1]-b[1], a[2]-b[2]];
export const vmul = (a,s)=>[a[0]*s, a[1]*s, a[2]*s];
export const vlen = a => Math.hypot(a[0], a[1], a[2]);
export const vnorm = a => { const l = vlen(a) || 1; return [a[0]/l, a[1]/l, a[2]/l]; };
export const vcross = (a,b)=>[
  a[1]*b[2] - a[2]*b[1],
  a[2]*b[0] - a[0]*b[2],
  a[0]*b[1] - a[1]*b[0]
];
export const vdot = (a,b)=> a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
export const vlerp = (a,b,t)=>[
  a[0] + (b[0]-a[0])*t,
  a[1] + (b[1]-a[1])*t,
  a[2] + (b[2]-a[2])*t
];

/* ---------- Perlin noise ---------- */
const PERM = new Uint8Array(512);
(function () {
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  let s = 1;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const t = p[i]; p[i] = p[j]; p[j] = t;
  }
  for (let i = 0; i < 512; i++) PERM[i] = p[i & 255];
})();

const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
const lerp = (a, b, t) => a + (b - a) * t;

function grad(hash, x, y, z) {
  const h = hash & 15;
  const u = h < 8 ? x : y;
  const v = h < 4 ? y : (h === 12 || h === 14 ? x : z);
  return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
}

export function noise3(x, y, z) {
  const X = Math.floor(x) & 255;
  const Y = Math.floor(y) & 255;
  const Z = Math.floor(z) & 255;
  x -= Math.floor(x); y -= Math.floor(y); z -= Math.floor(z);
  const u = fade(x), v = fade(y), w = fade(z);
  const A = PERM[X] + Y, AA = PERM[A] + Z, AB = PERM[A + 1] + Z;
  const B = PERM[X + 1] + Y, BA = PERM[B] + Z, BB = PERM[B + 1] + Z;
  return lerp(
    lerp(
      lerp(grad(PERM[AA], x, y, z), grad(PERM[BA], x - 1, y, z), u),
      lerp(grad(PERM[AB], x, y - 1, z), grad(PERM[BB], x - 1, y - 1, z), u), v
    ),
    lerp(
      lerp(grad(PERM[AA + 1], x, y, z - 1), grad(PERM[BA + 1], x - 1, y, z - 1), u),
      lerp(grad(PERM[AB + 1], x, y - 1, z - 1), grad(PERM[BB + 1], x - 1, y - 1, z - 1), u), v
    ),
    w
  );
}

export function fbm(x, y, z, octaves = 3, lac = 2.0, gain = 0.5) {
  let amp = 1, freq = 1, sum = 0, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise3(x * freq, y * freq, z * freq);
    norm += amp;
    amp *= gain;
    freq *= lac;
  }
  return sum / norm;
}

/* ---------- geometry container ---------- */
export function emptyGeom() {
  return { points: [], faces: [], colors: null };
}
export function cloneGeom(g) {
  return {
    points: g.points.map(p => [p[0], p[1], p[2]]),
    faces: g.faces.map(f => f.slice()),
    colors: g.colors ? g.colors.map(c => [c[0], c[1], c[2]]) : null,
    pointSize: g.pointSize
  };
}
export function centroid(points) {
  if (!points.length) return [0, 0, 0];
  let x = 0, y = 0, z = 0;
  for (const p of points) { x += p[0]; y += p[1]; z += p[2]; }
  const n = points.length;
  return [x / n, y / n, z / n];
}
export function bounds(points) {
  if (!points.length) return { min: [0, 0, 0], max: [0, 0, 0] };
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const p of points) {
    for (let i = 0; i < 3; i++) {
      if (p[i] < min[i]) min[i] = p[i];
      if (p[i] > max[i]) max[i] = p[i];
    }
  }
  return { min, max };
}

/* ---------- primitives ---------- */
export function boxGeom(sx = 1, sy = 1, sz = 1) {
  const x = sx / 2, y = sy / 2, z = sz / 2;
  return {
    points: [
      [-x, -y, -z], [ x, -y, -z], [ x,  y, -z], [-x,  y, -z],
      [-x, -y,  z], [ x, -y,  z], [ x,  y,  z], [-x,  y,  z]
    ],
    faces: [
      [0, 1, 2, 3], [4, 7, 6, 5], [0, 4, 5, 1],
      [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]
    ],
    colors: null
  };
}

export function sphereGeom(r = 1, segU = 24, segV = 16) {
  segU = Math.max(3, Math.round(segU));
  segV = Math.max(2, Math.round(segV));
  const points = [], faces = [];
  for (let j = 0; j <= segV; j++) {
    const phi = Math.PI * j / segV;
    const y = Math.cos(phi) * r;
    const rr = Math.sin(phi) * r;
    for (let i = 0; i < segU; i++) {
      const th = 2 * Math.PI * i / segU;
      points.push([Math.cos(th) * rr, y, Math.sin(th) * rr]);
    }
  }
  const idx = (i, j) => j * segU + (i % segU);
  for (let j = 0; j < segV; j++) {
    for (let i = 0; i < segU; i++) {
      const a = idx(i, j), b = idx(i + 1, j);
      const c = idx(i + 1, j + 1), d = idx(i, j + 1);
      if (j === 0) faces.push([a, c, d]);
      else if (j === segV - 1) faces.push([a, b, c]);
      else faces.push([a, b, c, d]);
    }
  }
  return { points, faces, colors: null };
}

export function gridGeom(sx = 2, sz = 2, divX = 10, divZ = 10) {
  divX = Math.max(1, Math.round(divX));
  divZ = Math.max(1, Math.round(divZ));
  const points = [], faces = [];
  for (let j = 0; j <= divZ; j++) {
    for (let i = 0; i <= divX; i++) {
      const u = i / divX - 0.5;
      const v = j / divZ - 0.5;
      points.push([u * sx, 0, v * sz]);
    }
  }
  const idx = (i, j) => j * (divX + 1) + i;
  for (let j = 0; j < divZ; j++) {
    for (let i = 0; i < divX; i++) {
      faces.push([idx(i, j), idx(i + 1, j), idx(i + 1, j + 1), idx(i, j + 1)]);
    }
  }
  return { points, faces, colors: null };
}

export function cylinderGeom(r = 1, h = 2, seg = 20, cap = true) {
  seg = Math.max(3, Math.round(seg));
  const points = [], faces = [];
  for (let i = 0; i < seg; i++) {
    const th = 2 * Math.PI * i / seg;
    const x = Math.cos(th) * r, z = Math.sin(th) * r;
    points.push([x, -h / 2, z]);
  }
  for (let i = 0; i < seg; i++) {
    const th = 2 * Math.PI * i / seg;
    const x = Math.cos(th) * r, z = Math.sin(th) * r;
    points.push([x, h / 2, z]);
  }
  for (let i = 0; i < seg; i++) {
    const a = i, b = (i + 1) % seg;
    const c = seg + (i + 1) % seg, d = seg + i;
    faces.push([a, b, c, d]);
  }
  if (cap) {
    const bottom = points.length; points.push([0, -h / 2, 0]);
    const top = points.length; points.push([0, h / 2, 0]);
    for (let i = 0; i < seg; i++) {
      const a = i, b = (i + 1) % seg;
      faces.push([bottom, b, a]);
      faces.push([top, seg + a, seg + b]);
    }
  }
  return { points, faces, colors: null };
}

export function torusGeom(R = 1, r = 0.35, segU = 32, segV = 16) {
  segU = Math.max(3, Math.round(segU));
  segV = Math.max(3, Math.round(segV));
  const points = [], faces = [];
  for (let j = 0; j < segV; j++) {
    const v = 2 * Math.PI * j / segV;
    for (let i = 0; i < segU; i++) {
      const u = 2 * Math.PI * i / segU;
      const x = (R + r * Math.cos(v)) * Math.cos(u);
      const y = r * Math.sin(v);
      const z = (R + r * Math.cos(v)) * Math.sin(u);
      points.push([x, y, z]);
    }
  }
  const idx = (i, j) => (j % segV) * segU + (i % segU);
  for (let j = 0; j < segV; j++) {
    for (let i = 0; i < segU; i++) {
      faces.push([idx(i, j), idx(i + 1, j), idx(i + 1, j + 1), idx(i, j + 1)]);
    }
  }
  return { points, faces, colors: null };
}

export function circleGeom(r = 1, seg = 32) {
  seg = Math.max(3, Math.round(seg));
  const points = [];
  for (let i = 0; i < seg; i++) {
    const th = 2 * Math.PI * i / seg;
    points.push([Math.cos(th) * r, 0, Math.sin(th) * r]);
  }
  return { points, faces: [], colors: null, pointSize: 0.04 };
}

/* ---------- transforms ---------- */
export function transformGeom(g, t = [0, 0, 0], rot = [0, 0, 0], s = [1, 1, 1], pivot = [0, 0, 0]) {
  const rx = rot[0] * Math.PI / 180;
  const ry = rot[1] * Math.PI / 180;
  const rz = rot[2] * Math.PI / 180;
  const cx = Math.cos(rx), sx = Math.sin(rx);
  const cy = Math.cos(ry), sy = Math.sin(ry);
  const cz = Math.cos(rz), sz = Math.sin(rz);

  const points = g.points.map(p => {
    let x = (p[0] - pivot[0]) * s[0];
    let y = (p[1] - pivot[1]) * s[1];
    let z = (p[2] - pivot[2]) * s[2];
    const y1 = y * cx - z * sx;
    const z1 = y * sx + z * cx;
    const x2 = x * cy + z1 * sy;
    const z2 = -x * sy + z1 * cy;
    const x3 = x2 * cz - y1 * sz;
    const y3 = x2 * sz + y1 * cz;
    return [x3 + pivot[0] + t[0], y3 + pivot[1] + t[1], z2 + pivot[2] + t[2]];
  });

  return {
    points,
    faces: g.faces.map(f => f.slice()),
    colors: g.colors ? g.colors.map(c => [c[0], c[1], c[2]]) : null,
    pointSize: g.pointSize
  };
}

/* ---------- subdivision (linear / Catmull-Clark topology) ---------- */
export function subdivideGeom(g, iterations = 1) {
  let points = g.points.map(p => [p[0], p[1], p[2]]);
  let faces = g.faces.map(f => f.slice());
  let colors = g.colors ? g.colors.map(c => [c[0], c[1], c[2]]) : null;

  // normalise to tris & quads
  const norm = [];
  for (const f of faces) {
    if (f.length <= 4) norm.push(f);
    else for (let i = 1; i < f.length - 1; i++) norm.push([f[0], f[i], f[i + 1]]);
  }
  faces = norm;

  for (let it = 0; it < iterations; it++) {
    const newPoints = points.map(p => p.slice());
    const newColors = colors ? colors.map(c => c.slice()) : null;
    const midCache = new Map();

    const getMid = (a, b) => {
      const key = a < b ? `${a}_${b}` : `${b}_${a}`;
      if (midCache.has(key)) return midCache.get(key);
      const pa = points[a], pb = points[b];
      const idx = newPoints.length;
      newPoints.push([(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2, (pa[2] + pb[2]) / 2]);
      if (newColors) {
        const ca = colors[a], cb = colors[b];
        newColors.push([(ca[0] + cb[0]) / 2, (ca[1] + cb[1]) / 2, (ca[2] + cb[2]) / 2]);
      }
      midCache.set(key, idx);
      return idx;
    };

    const newFaces = [];
    for (const f of faces) {
      if (f.length === 3) {
        const [a, b, c] = f;
        const ab = getMid(a, b), bc = getMid(b, c), ca = getMid(c, a);
        newFaces.push([a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]);
      } else if (f.length === 4) {
        const [a, b, c, d] = f;
        const ab = getMid(a, b), bc = getMid(b, c), cd = getMid(c, d), da = getMid(d, a);
        const ci = newPoints.length;
        newPoints.push([
          (points[a][0] + points[b][0] + points[c][0] + points[d][0]) / 4,
          (points[a][1] + points[b][1] + points[c][1] + points[d][1]) / 4,
          (points[a][2] + points[b][2] + points[c][2] + points[d][2]) / 4
        ]);
        if (newColors) {
          newColors.push([
            (colors[a][0] + colors[b][0] + colors[c][0] + colors[d][0]) / 4,
            (colors[a][1] + colors[b][1] + colors[c][1] + colors[d][1]) / 4,
            (colors[a][2] + colors[b][2] + colors[c][2] + colors[d][2]) / 4
          ]);
        }
        newFaces.push([a, ab, ci, da], [ab, b, bc, ci], [ci, bc, c, cd], [da, ci, cd, d]);
      } else {
        newFaces.push(f);
      }
    }
    points = newPoints;
    faces = newFaces;
    colors = newColors;
  }

  return { points, faces, colors, pointSize: g.pointSize };
}

/* ---------- merge ---------- */
export function mergeGeoms(list) {
  const points = [], faces = [];
  let hasColor = list.some(g => g && g.colors && g.colors.length);
  const colors = hasColor ? [] : null;
  let pointSize = undefined;

  for (const g of list) {
    if (!g) continue;
    if (g.pointSize) pointSize = g.pointSize;
    const off = points.length;
    for (const p of g.points) points.push([p[0], p[1], p[2]]);
    for (const f of g.faces) faces.push(f.map(i => i + off));
    if (hasColor) {
      for (let i = 0; i < g.points.length; i++) {
        colors.push(g.colors && g.colors[i]
          ? [g.colors[i][0], g.colors[i][1], g.colors[i][2]]
          : [0.78, 0.80, 0.85]);
      }
    }
  }
  return { points, faces, colors, pointSize };
}

/* ---------- noise displacement ---------- */
export function noiseDisplace(g, amplitude, frequency, octaves, seed, mode = 'radial') {
  const c = centroid(g.points);
  const pts = g.points.map(p => {
    const n = fbm(
      p[0] * frequency + seed * 13.1,
      p[1] * frequency + seed * 7.7,
      p[2] * frequency + seed * 3.3,
      Math.max(1, Math.round(octaves))
    );
    const d = n * amplitude;
    if (mode === 'radial') {
      const dir = vnorm(vsub(p, c));
      return [p[0] + dir[0] * d, p[1] + dir[1] * d, p[2] + dir[2] * d];
    }
    return [p[0] + d, p[1] + d, p[2] + d];
  });
  return {
    points: pts,
    faces: g.faces.map(f => f.slice()),
    colors: g.colors ? g.colors.map(c2 => [c2[0], c2[1], c2[2]]) : null,
    pointSize: g.pointSize
  };
}

/* ---------- twist ---------- */
export function twistGeom(g, angle, axis = 'y') {
  const a = angle * Math.PI / 180;
  const { min, max } = bounds(g.points);
  const lo = min[axis === 'y' ? 1 : axis === 'x' ? 0 : 2];
  const hi = max[axis === 'y' ? 1 : axis === 'x' ? 0 : 2];
  const span = (hi - lo) || 1;

  const points = g.points.map(p => {
    const t = ((p[axis === 'y' ? 1 : axis === 'x' ? 0 : 2] - lo) / span) - 0.5;
    const ang = a * t;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    if (axis === 'y') return [p[0] * ca - p[2] * sa, p[1], p[0] * sa + p[2] * ca];
    if (axis === 'x') return [p[0], p[1] * ca - p[2] * sa, p[1] * sa + p[2] * ca];
    return [p[0] * ca - p[1] * sa, p[0] * sa + p[1] * ca, p[2]];
  });

  return { points, faces: g.faces.map(f => f.slice()), colors: g.colors ? g.colors.map(c => c.slice()) : null };
}

/* ---------- bend ---------- */
export function bendGeom(g, angle, axis = 'y') {
  const a = angle * Math.PI / 180;
  const { min, max } = bounds(g.points);
  const ai = axis === 'y' ? 1 : axis === 'x' ? 0 : 2;
  const lo = min[ai], hi = max[ai];
  const span = (hi - lo) || 1;

  const points = g.points.map(p => {
    const t = (p[ai] - lo) / span;
    const ang = a * (t - 0.5);
    const ca = Math.cos(ang), sa = Math.sin(ang);
    if (axis === 'y') {
      const rad = p[0];
      return [rad * ca, p[1], p[2] + rad * sa];
    }
    if (axis === 'x') return [p[0], p[1] * ca, p[2] + p[1] * sa];
    return [p[0] + p[1] * sa, p[1] * ca, p[2]];
  });

  return { points, faces: g.faces.map(f => f.slice()), colors: g.colors ? g.colors.map(c => c.slice()) : null };
}

/* ---------- wave deform (time driven) ---------- */
export function waveGeom(g, amp, freq, speed, time) {
  const points = g.points.map(p => {
    const d = Math.sin(p[0] * freq + p[2] * freq + time * speed) * amp;
    return [p[0], p[1] + d, p[2]];
  });
  return { points, faces: g.faces.map(f => f.slice()), colors: g.colors ? g.colors.map(c => c.slice()) : null };
}

/* ---------- copy to points ---------- */
export function copyToPoints(base, pts, scale = 1, randScale = 0, seed = 1) {
  if (!base || !pts) return null;
  const points = [], faces = [];
  let hasColor = !!base.colors;
  const colors = hasColor ? [] : null;

  for (let k = 0; k < pts.points.length; k++) {
    const q = pts.points[k];
    // deterministic pseudo random
    const r = Math.abs(Math.sin((k + 1) * 12.9898 + seed * 78.233) * 43758.5453) % 1;
    const s = scale * (1 + (r * 2 - 1) * randScale);
    const off = points.length;
    for (const p of base.points) {
      points.push([p[0] * s + q[0], p[1] * s + q[1], p[2] * s + q[2]]);
    }
    for (const f of base.faces) faces.push(f.map(i => i + off));
    if (hasColor) {
      for (let i = 0; i < base.points.length; i++) {
        colors.push(base.colors[i] ? base.colors[i].slice() : [0.8, 0.8, 0.8]);
      }
    }
  }
  return { points, faces, colors };
}

/* ---------- mirror ---------- */
export function mirrorGeom(g, axis = 'x', merge = true) {
  const m = g.points.map(p => {
    const q = [p[0], p[1], p[2]];
    if (axis === 'x') q[0] = -q[0];
    else if (axis === 'y') q[1] = -q[1];
    else q[2] = -q[2];
    return q;
  });
  const mirrored = {
    points: m,
    faces: g.faces.map(f => f.slice()),
    colors: g.colors ? g.colors.map(c => c.slice()) : null
  };
  return merge ? mergeGeoms([g, mirrored]) : mirrored;
}

/* ---------- filter by expression ---------- */
export function filterGeom(g, keepFn) {
  const keep = new Array(g.points.length);
  for (let i = 0; i < g.points.length; i++) {
    try { keep[i] = !!keepFn(g.points[i], i, g.points.length); }
    catch (e) { keep[i] = true; }
  }
  const remap = new Map();
  const points = [], colors = g.colors ? [] : null;
  for (let i = 0; i < g.points.length; i++) {
    if (!keep[i]) continue;
    remap.set(i, points.length);
    points.push(g.points[i].slice());
    if (colors) colors.push(g.colors[i].slice());
  }
  const faces = [];
  for (const f of g.faces) {
    if (!f.every(i => keep[i])) continue;
    faces.push(f.map(i => remap.get(i)));
  }
  return { points, faces, colors };
}
