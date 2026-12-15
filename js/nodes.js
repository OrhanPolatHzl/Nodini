/* ============================================================
   nodes.js — node type definitions
   ============================================================ */
import * as G from './geometry.js';

const rndDir = (spread = 0) => {
  const z = 1 - 2 * Math.random();
  const t = Math.random() * Math.PI * 2;
  const r = Math.sqrt(Math.max(0, 1 - z * z));
  return G.vnorm([
    r * Math.cos(t) + (Math.random() - 0.5) * spread,
    z + (Math.random() - 0.5) * spread,
    r * Math.sin(t) + (Math.random() - 0.5) * spread
  ]);
};

export const NODE_DEFS = {

  /* ===================== GENERATE ===================== */
  box: {
    label: 'Box', category: 'Generate', color: '#2f7d78',
    inputs: [],
    params: [{ name: 'size', label: 'Size', type: 'vec3', def: [1, 1, 1], step: 0.05 }],
    cook(inp, p) { return G.boxGeom(p.size[0], p.size[1], p.size[2]); }
  },

  sphere: {
    label: 'Sphere', category: 'Generate', color: '#2f7d78',
    inputs: [],
    params: [
      { name: 'radius', label: 'Radius', type: 'number', def: 1, step: 0.05 },
      { name: 'segU', label: 'Segments U', type: 'number', def: 24, step: 1, min: 3 },
      { name: 'segV', label: 'Segments V', type: 'number', def: 16, step: 1, min: 2 }
    ],
    cook(inp, p) { return G.sphereGeom(p.radius, p.segU, p.segV); }
  },

  grid: {
    label: 'Grid', category: 'Generate', color: '#2f7d78',
    inputs: [],
    params: [
      { name: 'sizeX', label: 'Size X', type: 'number', def: 3, step: 0.1 },
      { name: 'sizeZ', label: 'Size Z', type: 'number', def: 3, step: 0.1 },
      { name: 'divX', label: 'Divisions X', type: 'number', def: 10, step: 1, min: 1 },
      { name: 'divZ', label: 'Divisions Z', type: 'number', def: 10, step: 1, min: 1 }
    ],
    cook(inp, p) { return G.gridGeom(p.sizeX, p.sizeZ, p.divX, p.divZ); }
  },

  cylinder: {
    label: 'Cylinder', category: 'Generate', color: '#2f7d78',
    inputs: [],
    params: [
      { name: 'radius', label: 'Radius', type: 'number', def: 1, step: 0.05 },
      { name: 'height', label: 'Height', type: 'number', def: 2, step: 0.1 },
      { name: 'segments', label: 'Segments', type: 'number', def: 20, step: 1, min: 3 },
      { name: 'cap', label: 'Caps', type: 'bool', def: true }
    ],
    cook(inp, p) { return G.cylinderGeom(p.radius, p.height, p.segments, p.cap); }
  },

  torus: {
    label: 'Torus', category: 'Generate', color: '#2f7d78',
    inputs: [],
    params: [
      { name: 'radius', label: 'Radius', type: 'number', def: 1, step: 0.05 },
      { name: 'tube', label: 'Tube Radius', type: 'number', def: 0.35, step: 0.01 },
      { name: 'segU', label: 'Segments U', type: 'number', def: 32, step: 1, min: 3 },
      { name: 'segV', label: 'Segments V', type: 'number', def: 16, step: 1, min: 3 }
    ],
    cook(inp, p) { return G.torusGeom(p.radius, p.tube, p.segU, p.segV); }
  },

  circle: {
    label: 'Circle', category: 'Generate', color: '#2f7d78',
    inputs: [],
    params: [
      { name: 'radius', label: 'Radius', type: 'number', def: 1, step: 0.05 },
      { name: 'segments', label: 'Segments', type: 'number', def: 32, step: 1, min: 3 }
    ],
    cook(inp, p) { return G.circleGeom(p.radius, p.segments); }
  },

  point: {
    label: 'Point', category: 'Generate', color: '#2f7d78',
    inputs: [],
    params: [{ name: 'position', label: 'Position', type: 'vec3', def: [0, 0, 0], step: 0.05 }],
    cook(inp, p) {
      return { points: [[p.position[0], p.position[1], p.position[2]]], faces: [], colors: null, pointSize: 0.08 };
    }
  },

  /* ===================== MODIFY ===================== */
  transform: {
    label: 'Transform', category: 'Modify', color: '#a3682f',
    inputs: ['Geometry'],
    params: [
      { name: 'translate', label: 'Translate', type: 'vec3', def: [0, 0, 0], step: 0.05 },
      { name: 'rotate', label: 'Rotate (deg)', type: 'vec3', def: [0, 0, 0], step: 1 },
      { name: 'scale', label: 'Scale', type: 'vec3', def: [1, 1, 1], step: 0.05 },
      { name: 'pivot', label: 'Pivot', type: 'vec3', def: [0, 0, 0], step: 0.05 }
    ],
    cook(inp, p) {
      const g = inp[0]; if (!g) return null;
      return G.transformGeom(g, p.translate, p.rotate, p.scale, p.pivot);
    }
  },

  subdivide: {
    label: 'Subdivide', category: 'Modify', color: '#a3682f',
    inputs: ['Geometry'],
    params: [{ name: 'iterations', label: 'Iterations', type: 'number', def: 1, step: 1, min: 0, max: 4 }],
    cook(inp, p) {
      const g = inp[0]; if (!g) return null;
      const it = Math.max(0, Math.round(p.iterations));
      return it === 0 ? G.cloneGeom(g) : G.subdivideGeom(g, it);
    }
  },

  noise: {
    label: 'Noise Displace', category: 'Modify', color: '#a3682f',
    inputs: ['Geometry'],
    params: [
      { name: 'amplitude', label: 'Amplitude', type: 'number', def: 0.18, step: 0.01 },
      { name: 'frequency', label: 'Frequency', type: 'number', def: 2, step: 0.1 },
      { name: 'octaves', label: 'Octaves', type: 'number', def: 3, step: 1, min: 1, max: 8 },
      { name: 'seed', label: 'Seed', type: 'number', def: 0, step: 0.1 },
      { name: 'mode', label: 'Mode', type: 'select', def: 'radial', options: ['radial', 'xyz'] }
    ],
    cook(inp, p) {
      const g = inp[0]; if (!g) return null;
      return G.noiseDisplace(g, p.amplitude, p.frequency, p.octaves, p.seed, p.mode);
    }
  },

  twist: {
    label: 'Twist', category: 'Modify', color: '#a3682f',
    inputs: ['Geometry'],
    params: [
      { name: 'angle', label: 'Angle (deg)', type: 'number', def: 90, step: 5 },
      { name: 'axis', label: 'Axis', type: 'select', def: 'y', options: ['x', 'y', 'z'] }
    ],
    cook(inp, p) {
      const g = inp[0]; if (!g) return null;
      return G.twistGeom(g, p.angle, p.axis);
    }
  },

  bend: {
    label: 'Bend', category: 'Modify', color: '#a3682f',
    inputs: ['Geometry'],
    params: [
      { name: 'angle', label: 'Angle (deg)', type: 'number', def: 60, step: 5 },
      { name: 'axis', label: 'Axis', type: 'select', def: 'y', options: ['x', 'y', 'z'] }
    ],
    cook(inp, p) {
      const g = inp[0]; if (!g) return null;
      return G.bendGeom(g, p.angle, p.axis);
    }
  },

  wave: {
    label: 'Wave (Time)', category: 'Modify', color: '#a3682f',
    inputs: ['Geometry'],
    params: [
      { name: 'amplitude', label: 'Amplitude', type: 'number', def: 0.15, step: 0.01 },
      { name: 'frequency', label: 'Frequency', type: 'number', def: 2, step: 0.1 },
      { name: 'speed', label: 'Speed', type: 'number', def: 2, step: 0.1 }
    ],
    cook(inp, p, ctx) {
      const g = inp[0]; if (!g) return null;
      return G.waveGeom(g, p.amplitude, p.frequency, p.speed, ctx.time);
    }
  },

  mirror: {
    label: 'Mirror', category: 'Modify', color: '#a3682f',
    inputs: ['Geometry'],
    params: [
      { name: 'axis', label: 'Axis', type: 'select', def: 'x', options: ['x', 'y', 'z'] },
      { name: 'merge', label: 'Merge Original', type: 'bool', def: true }
    ],
    cook(inp, p) {
      const g = inp[0]; if (!g) return null;
      return G.mirrorGeom(g, p.axis, p.merge);
    }
  },

  color: {
    label: 'Color', category: 'Modify', color: '#a3682f',
    inputs: ['Geometry'],
    params: [
      { name: 'mode', label: 'Mode', type: 'select', def: 'height', options: ['uniform', 'height', 'random'] },
      { name: 'colorA', label: 'Color A', type: 'color', def: [0.25, 0.55, 0.95] },
      { name: 'colorB', label: 'Color B', type: 'color', def: [1.0, 0.55, 0.15] }
    ],
    cook(inp, p) {
      const g = inp[0]; if (!g) return null;
      const n = g.points.length;
      const colors = new Array(n);
      const A = p.colorA, B = p.colorB;

      if (p.mode === 'uniform') {
        for (let i = 0; i < n; i++) colors[i] = [A[0], A[1], A[2]];
      } else if (p.mode === 'random') {
        for (let i = 0; i < n; i++) {
          const r = Math.abs(Math.sin((i + 1) * 12.9898) * 43758.5453) % 1;
          colors[i] = [
            A[0] + (B[0] - A[0]) * r,
            A[1] + (B[1] - A[1]) * r,
            A[2] + (B[2] - A[2]) * r
          ];
        }
      } else {
        const { min, max } = G.bounds(g.points);
        const span = (max[1] - min[1]) || 1;
        for (let i = 0; i < n; i++) {
          const t = (g.points[i][1] - min[1]) / span;
          colors[i] = [
            A[0] + (B[0] - A[0]) * t,
            A[1] + (B[1] - A[1]) * t,
            A[2] + (B[2] - A[2]) * t
          ];
        }
      }
      return { points: g.points.map(q => q.slice()), faces: g.faces.map(f => f.slice()), colors };
    }
  },

  wrangle: {
    label: 'Point Wrangle', category: 'Modify', color: '#a3682f',
    inputs: ['Geometry'],
    params: [
      {
        name: 'code', label: 'Code (returns [x,y,z])', type: 'code',
        def: `// P = point [x,y,z], i = index, t = time, N = count
const r = Math.hypot(P[0], P[2]);
return [P[0], P[1] + Math.sin(r * 6 + t * 2) * 0.12, P[2]];`
      }
    ],
    cook(inp, p, ctx) {
      const g = inp[0]; if (!g) return null;
      let fn;
      try { fn = new Function('P', 'i', 't', 'N', p.code); }
      catch (e) { throw new Error('Wrangle syntax: ' + e.message); }

      const points = g.points.map((pt, i) => {
        try {
          const r = fn(pt, i, ctx.time, g.points.length);
          return (Array.isArray(r) && r.length === 3) ? [r[0], r[1], r[2]] : pt;
        } catch (e) { return pt; }
      });
      return {
        points,
        faces: g.faces.map(f => f.slice()),
        colors: g.colors ? g.colors.map(c => c.slice()) : null
      };
    }
  },

  filter: {
    label: 'Filter (Expr)', category: 'Modify', color: '#a3682f',
    inputs: ['Geometry'],
    params: [
      {
        name: 'expr', label: 'Keep if expression is true', type: 'string',
        def: 'P[1] > 0'
      }
    ],
    cook(inp, p) {
      const g = inp[0]; if (!g) return null;
      let fn;
      try { fn = new Function('P', 'i', 'N', 'return (' + p.expr + ');'); }
      catch (e) { throw new Error('Filter syntax: ' + e.message); }
      return G.filterGeom(g, (P, i, N) => fn(P, i, N));
    }
  },

  /* ===================== COMBINE ===================== */
  merge: {
    label: 'Merge', category: 'Combine', color: '#7a6ac0',
    inputs: ['Input A', 'Input B', 'Input C'],
    params: [],
    cook(inp) { return G.mergeGeoms(inp); }
  },

  switch: {
    label: 'Switch', category: 'Combine', color: '#7a6ac0',
    inputs: ['Input 0', 'Input 1', 'Input 2'],
    params: [{ name: 'index', label: 'Index', type: 'number', def: 0, step: 1, min: 0, max: 2 }],
    cook(inp, p) {
      const i = Math.max(0, Math.min(2, Math.round(p.index)));
      return inp[i] || null;
    }
  },

  copy: {
    label: 'Copy to Points', category: 'Combine', color: '#7a6ac0',
    inputs: ['Geometry', 'Target Points'],
    params: [
      { name: 'scale', label: 'Scale', type: 'number', def: 1, step: 0.05 },
      { name: 'randScale', label: 'Random Scale', type: 'number', def: 0, step: 0.05 },
      { name: 'seed', label: 'Seed', type: 'number', def: 1, step: 1 }
    ],
    cook(inp, p) {
      const base = inp[0], pts = inp[1];
      if (!base || !pts) return null;
      if (pts.points.length * base.points.length > 400000) {
        throw new Error('Copy would create too many points');
      }
      return G.copyToPoints(base, pts, p.scale, p.randScale, p.seed);
    }
  },

  /* ===================== SOLVE ===================== */
  particles: {
    label: 'Particle Solver', category: 'Solve', color: '#a03a5a',
    inputs: ['Emitter', 'Collider'],
    params: [
      { name: 'rate', label: 'Emit Rate /s', type: 'number', def: 250, step: 10 },
      { name: 'life', label: 'Life (s)', type: 'number', def: 2, step: 0.1 },
      { name: 'speed', label: 'Speed', type: 'number', def: 1.2, step: 0.05 },
      { name: 'spread', label: 'Spread', type: 'number', def: 0.4, step: 0.05 },
      { name: 'gravity', label: 'Gravity', type: 'vec3', def: [0, -2, 0], step: 0.1 },
      { name: 'maxCount', label: 'Max Count', type: 'number', def: 4000, step: 100 },
      { name: 'size', label: 'Point Size', type: 'number', def: 0.025, step: 0.005 }
    ],
    cook(inp, p, ctx, node) {
      const src = inp[0];
      if (!node.state) node.state = { parts: [], acc: 0 };
      const st = node.state;
      const dt = ctx.dt;

      if (dt > 0 && src && src.points.length) {
        st.acc += p.rate * dt;
        let guard = 0;
        while (st.acc >= 1 && st.parts.length < p.maxCount && guard++ < 5000) {
          st.acc -= 1;
          const pt = src.points[(Math.random() * src.points.length) | 0];
          const d = rndDir(p.spread);
          st.parts.push({
            p: [pt[0], pt[1], pt[2]],
            v: [d[0] * p.speed, d[1] * p.speed, d[2] * p.speed],
            life: 0,
            max: Math.max(0.1, p.life * (0.6 + 0.8 * Math.random()))
          });
        }
        if (st.acc > 2) st.acc = 2;

        const g = p.gravity;
        for (const q of st.parts) {
          q.v[0] += g[0] * dt;
          q.v[1] += g[1] * dt;
          q.v[2] += g[2] * dt;
          q.p[0] += q.v[0] * dt;
          q.p[1] += q.v[1] * dt;
          q.p[2] += q.v[2] * dt;
          q.life += dt;
        }
        if (st.parts.length) st.parts = st.parts.filter(q => q.life < q.max);
      }

      const points = [], colors = [];
      for (const q of st.parts) {
        points.push(q.p);
        const t = 1 - q.life / q.max;
        colors.push([1 - t * 0.85, 0.25 + t * 0.55, 0.15 + t * 0.85]);
      }
      return { points, faces: [], colors, pointSize: p.size };
    }
  },

  echo: {
    label: 'Echo / Trail', category: 'Solve', color: '#a03a5a',
    inputs: ['Geometry'],
    params: [
      { name: 'steps', label: 'Steps', type: 'number', def: 8, step: 1, min: 1, max: 64 },
      { name: 'fade', label: 'Fade', type: 'number', def: 0.8, step: 0.01, min: 0, max: 1 }
    ],
    cook(inp, p, ctx, node) {
      const g = inp[0];
      if (!node.state) node.state = { buf: [] };
      const st = node.state;
      const n = Math.max(1, Math.round(p.steps));

      if (ctx.dt > 0 && g) {
        st.buf.push(G.cloneGeom(g));
        while (st.buf.length > n) st.buf.shift();
      }
      if (!st.buf.length) return g;

      const list = [];
      for (let i = 0; i < st.buf.length; i++) {
        const age = (st.buf.length - 1 - i) / Math.max(1, st.buf.length - 1);
        const k = Math.pow(p.fade, age * 3);
        const gg = st.buf[i];
        list.push({
          points: gg.points,
          faces: gg.faces,
          colors: gg.points.map(() => [0.15 + k * 0.85, 0.35 + k * 0.55, 0.6 + k * 0.4])
        });
      }
      return G.mergeGeoms(list);
    }
  },

  /* ===================== OUTPUT ===================== */
  output: {
    label: 'Output', category: 'Output', color: '#3f8f4f',
    inputs: ['Geometry'],
    params: [],
    cook(inp) { return inp[0] || null; }
  }
};

/* category ordering for the palette */
export const CATEGORY_ORDER = ['Generate', 'Modify', 'Combine', 'Solve', 'Output'];
