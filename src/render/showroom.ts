import { AmbientLight, Color, DirectionalLight, HemisphereLight, PerspectiveCamera, Scene, type WebGLRenderer } from 'three';
import { Batch } from './batch';
import type { ModelMap } from './models';
import { Particles } from './particles';
import { VEHICLES, type Rarity, type Vehicle } from './vehicles';

export const RARITY_COLOR: Record<Rarity, number> = { common: 0xffffff, rare: 0x4dabf7, epic: 0xc77dff, legendary: 0xffc72c };
const FLOOR = 0x0d6b50;
const SPACING = 1.75;

export type HatchPhase = 'eat' | 'lay' | 'egg' | 'reveal';

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const outBack = (k: number) => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2;

/** The garage turntable and the hen that hatches new vehicles. */
export class Showroom {
  mode: 'garage' | 'hatch' = 'garage';
  phase: HatchPhase = 'eat';
  taps = 0;
  onPhase: (phase: HatchPhase) => void = () => {};
  onPeck: () => void = () => {};

  private scene = new Scene();
  private camera = new PerspectiveCamera(26, 1, 0.1, 80);
  private batch: Batch;
  private particles = new Particles();
  private index = 0;
  private slide = 0;
  private spin = 0;
  private clock = 0;
  private t = 0;
  private prize: Vehicle = VEHICLES[0];
  private wobble = 0;
  private pecked = 0;
  private honkT = 9;
  /** Phones held sideways: the panel sits on the right, so the stage moves left. */
  private sideways = false;

  constructor(private renderer: WebGLRenderer, models: ModelMap) {
    this.batch = new Batch(this.scene, models);
    this.scene.background = new Color(FLOOR);
    const key = new DirectionalLight(0xfff0d2, 2.9);
    key.position.set(-4, 8, 6);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.normalBias = 0.02;
    key.shadow.radius = 3;
    const cam = key.shadow.camera;
    cam.left = -5; cam.right = 5; cam.top = 5; cam.bottom = -5; cam.far = 25;
    this.scene.add(key, new HemisphereLight(0xdff4ff, 0x2a7d5f, 1.7), new AmbientLight(0xffffff, 0.35));
  }

  resize(width: number, height: number) {
    this.sideways = width > height && height <= 560;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  show(index: number, instant = false) {
    this.mode = 'garage';
    this.index = index;
    if (instant) this.slide = index;
  }

  honk() {
    this.honkT = 0;
  }

  startHatch(prize: Vehicle) {
    this.mode = 'hatch';
    this.prize = prize;
    this.taps = 0;
    this.pecked = 0;
    this.particles.list = [];
    this.go('eat');
  }

  private go(phase: HatchPhase) {
    this.phase = phase;
    this.t = 0;
    this.onPhase(phase);
  }

  /** One knock on the shell. The third one opens it. */
  tapEgg(): boolean {
    if (this.phase !== 'egg' || this.t < 0.25) return false;
    this.taps++;
    this.wobble = 1;
    this.particles.burst(6 + this.taps * 4, 0, 1, 0.3, 2.2, { tint: 0xfff6e5, size: 0.09, life: 0.7, floor: 0.2 });
    if (this.taps >= 3) {
      this.particles.burst(46, 0, 0.8, 0, 4.6, { tint: 0xfff6e5, size: 0.17, life: 1.2, floor: 0 });
      this.particles.burst(60, 0, 1, 0, 5.4, { tints: [0xff6b6b, 0x4dabf7, 0xffd43b, 0x69db7c, RARITY_COLOR[this.prize.rarity]], size: 0.13, life: 1.9, gravity: 6, floor: 0 });
      this.go('reveal');
    }
    return true;
  }

  update(dt: number) {
    this.clock += dt;
    this.t += dt;
    this.honkT += dt;
    this.spin += dt * 0.7;
    this.slide += (this.index - this.slide) * (1 - Math.exp(-11 * dt));
    this.wobble = Math.max(0, this.wobble - dt * 2.4);
    this.particles.update(dt);
    if (this.mode !== 'hatch') return;
    if (this.phase === 'eat') {
      const pecks = Math.floor(this.t / 0.17);
      if (pecks > this.pecked && this.t < 1.1) {
        this.pecked = pecks;
        this.particles.burst(5, 0.1, 0.4, 1.25, 1.6, { tints: [0xffd23f, 0xffb703], size: 0.07, life: 0.45, floor: 0 });
        this.onPeck();
      }
      if (this.t > 1.35) this.go('lay');
    } else if (this.phase === 'lay' && this.t > 1) this.go('egg');
  }

  draw(owned: (id: string) => boolean) {
    const { batch, camera } = this;
    batch.begin();
    const portrait = camera.aspect < 1;
    const base = portrait ? Math.max(11, Math.min(17, 5.9 / camera.aspect)) : 8.6;
    const dist = this.mode === 'hatch' ? base * 1.22 : base;
    batch.put('ground', 0, -0.02, 0, 0, { scale: [60, 1, 60], tint: FLOOR });
    if (this.mode === 'garage') this.drawGarage(owned);
    else this.drawHatch();
    this.particles.draw(batch);
    batch.end();
    const x = this.sideways && (this.mode === 'garage' || this.phase === 'reveal') ? 1.75 : 0;
    camera.position.set(x, dist * 0.42, dist * 0.92);
    // Lift the subject above the panel at the bottom of the screen.
    camera.lookAt(x, portrait ? -0.45 : this.mode === 'hatch' ? 0.45 : 0.12, 0);
    this.renderer.render(this.scene, camera);
  }

  private drawGarage(owned: (id: string) => boolean) {
    const { batch } = this;
    VEHICLES.forEach((v, i) => {
      const off = i - this.slide;
      if (Math.abs(off) > 6) return;
      const near = clamp01(1 - Math.abs(off));
      const x = off * SPACING + Math.sign(off) * clamp01(Math.abs(off)) * 0.55;
      const size = 1 + near * 0.95;
      const z = -(1 - near) * 1.1;
      const mine = owned(v.id);
      batch.put('disc', x, 0, z, 0, { scale: [0.95 * size, 4, 0.95 * size], tint: mine ? 0xf3ead3 : 0x0a5540 });
      batch.put('disc', x, 0, z, 0, { scale: [1.06 * size, 2.4, 1.06 * size], tint: mine ? RARITY_COLOR[v.rarity] : 0x094a38 });
      const hop = near > 0.5 && this.honkT < 0.3 ? Math.sin((this.honkT / 0.3) * Math.PI) * 0.3 : 0;
      batch.put(`car:${v.id}`, x, 0.09 + hop, z, near > 0.02 ? 0.6 + this.spin * near + Math.PI : 0.6 + Math.PI, { scale: size * 0.86, tint: mine ? 0xffffff : 0x0b3b2f });
    });
  }

  private drawHatch() {
    const { batch, t, phase, prize } = this;
    batch.put('nest', 0, 0, 0, 0.2, { scale: 1.25 });
    const beat = this.clock * 6;
    if (phase === 'eat') {
      const dip = t < 1.1 ? Math.abs(Math.sin((t / 0.34) * Math.PI)) : 0;
      batch.put('chicken', 0, 0.28, 0, Math.PI, { scale: 2.3, pitch: -dip * 0.62 });
      for (let i = 0; i < 3; i++) if (t < 0.35 + i * 0.35) batch.put('corn', -0.42 + i * 0.42, 0, 1.55, i, { scale: 1.1, roll: 1.3 });
    } else if (phase === 'lay') {
      const strain = clamp01(t / 0.6);
      const shiver = Math.sin(this.clock * 60) * 0.04 * strain;
      const pop = t > 0.65 ? Math.sin(clamp01((t - 0.65) / 0.35) * Math.PI) * 1.3 : 0;
      batch.put('chicken', 0, 0.28 + pop, 0, Math.PI, { scale: [2.3 + strain * 0.35, 2.3 - strain * 0.4, 2.3 + strain * 0.35], roll: shiver });
      if (pop > 0.3) batch.put('egg', 0, 0.2, 0, 0.5, { scale: 1.1 });
    } else if (phase === 'egg') {
      const grow = outBack(clamp01(t / 0.35));
      const idle = Math.sin(this.clock * 3) * 0.05;
      batch.put('egg', 0, 0.18, 0, 0.5, { scale: 1.1 + grow * 0.6, roll: idle + Math.sin(this.clock * 42) * 0.22 * this.wobble, pitch: Math.cos(this.clock * 37) * 0.12 * this.wobble });
      batch.put('chicken', 1.7, 0, -0.5, Math.PI * 0.75, { scale: 1.35, pitch: -Math.max(0, Math.sin(beat)) * 0.12 });
    } else {
      const k = outBack(clamp01(t / 0.45));
      const color = RARITY_COLOR[prize.rarity];
      for (let i = 0; i < 10; i++) batch.put('ray', 0, 1.1, -1.4, 0, { roll: (i / 10) * Math.PI * 2 + this.clock * 0.35, scale: [1.1, 1.5, 1], tint: color });
      batch.put(`car:${prize.id}`, 0, 0.36 + Math.max(0, Math.sin(clamp01(t / 0.6) * Math.PI)) * 0.9, 0, Math.PI + 0.6 + t * 0.9 + (1 - clamp01(t / 0.7)) * 8, { scale: Math.max(0.01, k * 2) });
      batch.put('chicken', 1.75, Math.abs(Math.sin(beat)) * 0.2, -0.5, Math.PI * 0.75, { scale: 1.35 });
    }
  }
}
