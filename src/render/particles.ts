import type { Batch } from './batch';

export interface Particle {
  model: string;
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  size: number;
  /** Size change over its life: 1 grows from the start size, -1 shrinks to nothing. */
  grow: number;
  tint: number;
  gravity: number;
  bounce: number;
  spin: number;
  turn: number;
  life: number;
  age: number;
  floor: number;
}

const LIMIT = 420;

export class Particles {
  list: Particle[] = [];

  add(o: Partial<Particle> & { x: number; y: number; z: number }) {
    if (this.list.length >= LIMIT) this.list.shift();
    this.list.push({
      model: 'cube', vx: 0, vy: 0, vz: 0, size: 0.12, grow: -1, tint: 0xffffff, gravity: 9, bounce: 0.35,
      spin: (Math.random() - 0.5) * 12, turn: Math.random() * 6, life: 0.7, age: 0, floor: 0, ...o,
    });
  }

  burst(n: number, x: number, y: number, z: number, speed: number, o: Partial<Particle> & { tints?: number[] } = {}) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.4 + Math.random() * 0.6);
      this.add({
        x, y, z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: speed * (0.5 + Math.random() * 0.9), ...o,
        size: (o.size ?? 0.12) * (0.6 + Math.random() * 0.8),
        life: (o.life ?? 0.7) * (0.7 + Math.random() * 0.6),
        tint: o.tints ? o.tints[i % o.tints.length] : o.tint ?? 0xffffff,
      });
    }
  }

  update(dt: number) {
    for (const p of this.list) {
      p.age += dt;
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.turn += p.spin * dt;
      if (p.y < p.floor && p.vy < 0 && p.bounce > 0) {
        p.y = p.floor;
        p.vy *= -p.bounce;
        p.vx *= 0.7;
        p.vz *= 0.7;
        p.spin *= 0.6;
      }
    }
    this.list = this.list.filter((p) => p.age < p.life);
  }

  draw(batch: Batch) {
    for (const p of this.list) {
      const k = p.age / p.life;
      const size = p.grow < 0 ? p.size * Math.min(1, (1 - k) * 2.2) : p.size * (1 + p.grow * k) * Math.min(1, (1 - k) * 4);
      batch.put(p.model, p.x, p.y, p.z, p.turn, { pitch: p.turn * 0.7, scale: size, tint: p.tint });
    }
  }
}
