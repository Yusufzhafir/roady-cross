import { BufferAttribute, BufferGeometry, Color } from 'three';

type V3 = [number, number, number];

/**
 * Collects chamfered boxes and lathed solids into one vertex-coloured mesh.
 * Models stand on y = 0 and face -z.
 */
export class Shape {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private swing: number[] = [];
  private pivot: V3 = [0, 0, 0];
  private tmp = new Color();

  /** Everything added inside `build` swings around the given hinge while the model walks. */
  limb(pivotY: number, pivotZ: number, amount: number, build: () => void): this {
    this.pivot = [pivotY, pivotZ, amount];
    build();
    this.pivot = [0, 0, 0];
    return this;
  }

  /** `x` and `z` are the centre, `y` is the bottom. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number, bevel = 0.035): this {
    const half: V3 = [w / 2, h / 2, d / 2];
    const mid: V3 = [x, y + h / 2, z];
    // Bevels this small are never visible in play, and a plain box is a quarter of the triangles.
    const c = bevel <= 0.015 ? 0 : Math.min(bevel, half[0] * 0.6, half[1] * 0.6, half[2] * 0.6);
    const at = (s: V3, axis: number): V3 =>
      [0, 1, 2].map((i) => mid[i] + s[i] * (half[i] - (i === axis ? 0 : c))) as V3;
    const signs = [-1, 1];
    for (let a = 0; a < 3; a++) {
      const b = (a + 1) % 3;
      const k = (a + 2) % 3;
      for (const sa of signs) {
        const corner = (sb: number, sk: number) => {
          const s: V3 = [0, 0, 0];
          s[a] = sa; s[b] = sb; s[k] = sk;
          return s;
        };
        this.quad(at(corner(-1, -1), a), at(corner(1, -1), a), at(corner(1, 1), a), at(corner(-1, 1), a), mid, color);
        for (const sb of signs) {
          this.quad(at(corner(sb, -1), a), at(corner(sb, 1), a), at(corner(sb, 1), b), at(corner(sb, -1), b), mid, color);
        }
      }
    }
    for (const sx of signs) for (const sy of signs) for (const sz of signs) {
      const s: V3 = [sx, sy, sz];
      this.tri(at(s, 0), at(s, 1), at(s, 2), mid, color);
    }
    return this;
  }

  /** Spins a [radius, height] profile around an axis through (x, y, z). */
  lathe(x: number, y: number, z: number, profile: [number, number][], color: number, sides = 10, axis: 'x' | 'y' | 'z' = 'y'): this {
    const heights = profile.map((p) => p[1]);
    const midH = (Math.min(...heights) + Math.max(...heights)) / 2;
    const place = (r: number, h: number, i: number): V3 => {
      const a = (i / sides) * Math.PI * 2;
      const u = Math.cos(a) * r;
      const v = Math.sin(a) * r;
      if (axis === 'y') return [x + u, y + h, z + v];
      return axis === 'x' ? [x + h, y + u, z + v] : [x + u, y + v, z + h];
    };
    const mid = place(0, midH, 0);
    for (let j = 0; j < profile.length - 1; j++) {
      const [r0, h0] = profile[j];
      const [r1, h1] = profile[j + 1];
      for (let i = 0; i < sides; i++) {
        const a = place(r0, h0, i);
        const b = place(r0, h0, i + 1);
        const c = place(r1, h1, i + 1);
        const d = place(r1, h1, i);
        if (r0 > 1e-4) this.tri(a, b, c, mid, color);
        if (r1 > 1e-4) this.tri(a, c, d, mid, color);
      }
    }
    return this;
  }

  cylinder(x: number, y: number, z: number, r: number, h: number, color: number, sides = 10, axis: 'x' | 'y' | 'z' = 'y'): this {
    const b = Math.min(r, h) * 0.18;
    return this.lathe(x, y, z, [[0, 0], [r - b, 0], [r, b], [r, h - b], [r - b, h], [0, h]], color, sides, axis);
  }

  ball(x: number, y: number, z: number, r: number, color: number, squash = 1, sides = 10): this {
    const profile = Array.from({ length: 7 }, (_, i): [number, number] => {
      const a = (i / 6) * Math.PI;
      return [Math.sin(a) * r, (1 - Math.cos(a)) * r * squash];
    });
    return this.lathe(x, y, z, profile, color, sides);
  }

  private quad(a: V3, b: V3, c: V3, d: V3, mid: V3, color: number) {
    this.tri(a, b, c, mid, color);
    this.tri(a, c, d, mid, color);
  }

  private tri(a: V3, b: V3, c: V3, mid: V3, color: number) {
    const u: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v: V3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const len = Math.hypot(...n);
    if (len < 1e-10) return;
    n = [n[0] / len, n[1] / len, n[2] / len];
    // Every solid here is convex, so outward simply means away from its middle.
    const out = n[0] * (a[0] - mid[0]) + n[1] * (a[1] - mid[1]) + n[2] * (a[2] - mid[2]);
    const pts = out >= 0 ? [a, b, c] : [a, c, b];
    if (out < 0) n = [-n[0], -n[1], -n[2]];
    this.tmp.set(color);
    for (const p of pts) {
      this.pos.push(...p);
      this.nor.push(...n);
      this.col.push(this.tmp.r, this.tmp.g, this.tmp.b);
      this.swing.push(...this.pivot);
    }
  }

  build(): BufferGeometry {
    // Fake contact shading: every model gets a little darker towards the ground.
    let top = 0;
    for (let i = 1; i < this.pos.length; i += 3) top = Math.max(top, this.pos[i]);
    for (let i = 0; i < this.pos.length; i += 3) {
      const k = 0.8 + 0.2 * Math.min(1, Math.max(0, this.pos[i + 1] / Math.max(0.35, top * 0.6)));
      for (let j = 0; j < 3; j++) this.col[i + j] *= k;
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
    geo.setAttribute('normal', new BufferAttribute(new Float32Array(this.nor), 3));
    geo.setAttribute('color', new BufferAttribute(new Float32Array(this.col), 3));
    geo.setAttribute('swing', new BufferAttribute(new Float32Array(this.swing), 3));
    return geo;
  }
}
