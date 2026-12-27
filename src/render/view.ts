import {
  AmbientLight, CanvasTexture, Color, DirectionalLight, Fog, HemisphereLight, Mesh, MeshBasicMaterial, PerspectiveCamera,
  PlaneGeometry, Scene, SpotLight, SRGBColorSpace, Vector3, type WebGLRenderer,
} from 'three';
import { BIOMES, BIOME_LENGTH, SPECIES, type SpeciesId } from '../sim/content';
import { EDGE, LOOP, gaitRate, moverX, type Lane, type Mover } from '../sim/lanes';
import { HEN_WARN, type DeathCause, type Dir, type Sim, type SimEvent } from '../sim/sim';
import { COATS } from './animals';
import { Batch } from './batch';
import type { ModelMap } from './models';
import { PALETTES, type Palette } from './palette';
import { Particles } from './particles';
import { vehicleById, type Vehicle } from './vehicles';

const YAW: Record<Dir, number> = { up: 0, left: Math.PI / 2, right: -Math.PI / 2, down: Math.PI };
const FOV = 24;
const CAMERA = new Vector3(0.3, 1.06, 0.72).normalize();
const FIELD_HALF = EDGE + 0.5;

interface Crash {
  cause: DeathCause;
  species: SpeciesId | null;
  t: number;
  vx: number;
  vy: number;
  vz: number;
  x: number;
  y: number;
  z: number;
  landed: boolean;
}

const smooth = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const easeOutBack = (k: number) => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2;
/** Stable pseudo-random value for scenery that is not part of the simulation. */
const hash = (a: number, b: number) => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

export type PopupTone = 'good' | 'warn' | 'corn';

export class View {
  readonly camera = new PerspectiveCamera(FOV, 1, 1, 160);
  onPopup: (text: string, x: number, y: number, tone: PopupTone) => void = () => {};
  reducedMotion = false;
  best = 0;
  /** On the title screen the car sits mid-screen, clear of the buttons. */
  resting = true;

  private scene = new Scene();
  private batch: Batch;
  private particles = new Particles();
  private sun = new DirectionalLight();
  private hemi = new HemisphereLight();
  private fill = new AmbientLight(0xffffff, 0.25);
  private headlight = new SpotLight(0xfff0c0, 0, 14, 0.5, 0.7, 1.1);
  private mix: { air: Color; sun: Color; sky: Color; bounce: Color; sunPower: number; skyPower: number; night: number };
  private decals = new Map<string, Mesh>();
  private vehicle: Vehicle = vehicleById('red');
  private yaw = 0;
  private squash = 0;
  private bumpT = 0;
  private bumpDir: Dir = 'up';
  private focus = new Vector3();
  private zoom = 1;
  private lead = 0;
  private shake = 0;
  private crash: Crash | null = null;
  private rescueT = 1;
  private rescueFrom = new Vector3();
  private honkT = 9;
  private honkAt = new Vector3();
  private clock = 0;
  private halfWidth = 12;
  private aspect = 1;
  private sim!: Sim;
  private car = { x: 0, y: 0, z: 0 };
  private scratch = new Vector3();
  private tmpColor = new Color();
  private henY = 30;
  /** While taking the photo: scenery this close in front of the subject is left out. */
  private clearing: { x: number; row: number } | null = null;

  constructor(private renderer: WebGLRenderer, models: ModelMap) {
    this.batch = new Batch(this.scene, models);
    this.scene.add(this.sun, this.sun.target, this.hemi, this.fill, this.headlight, this.headlight.target);
    this.sun.castShadow = true;
    const cam = this.sun.shadow.camera;
    cam.near = 1;
    cam.far = 60;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.radius = 2.5;
    this.scene.fog = new Fog(0xffffff, 30, 60);
    this.scene.background = new Color();
    const p = PALETTES[0];
    this.mix = {
      air: new Color(p.air), sun: new Color(p.sun), sky: new Color(p.sky), bounce: new Color(p.bounce),
      sunPower: p.sunPower, skyPower: p.skyPower, night: p.night,
    };
  }

  setShadows(size: number) {
    const { shadow } = this.sun;
    if (shadow.mapSize.x === size) return;
    shadow.mapSize.set(size, size);
    shadow.map?.dispose();
    shadow.map = null;
  }

  setVehicle(id: string) {
    this.vehicle = vehicleById(id);
  }

  setSim(sim: Sim) {
    this.sim = sim;
    this.crash = null;
    this.particles.list = [];
    this.yaw = 0;
    this.squash = 0;
    this.shake = 0;
    this.rescueT = 1;
    this.zoom = 1;
    this.henY = 30;
    const row = sim.player.row;
    this.focus.set(sim.player.x * 0.45, 0, -row - 0.5);
    this.blendAir(row, 1);
  }

  resize(width: number, height: number) {
    this.aspect = width / height;
    this.camera.aspect = this.aspect;
    this.camera.updateProjectionMatrix();
  }

  private distance(): number {
    const t = 2 * Math.tan((FOV * Math.PI) / 360);
    return Math.min(56, Math.max(11.5 / t, 8.9 / (t * this.aspect))) * this.zoom;
  }

  handle(events: SimEvent[]) {
    for (const e of events) this.on(e);
  }

  private on(e: SimEvent) {
    const { particles } = this;
    const { player } = this.sim;
    const z = -player.row;
    switch (e.type) {
      case 'hop':
        this.puff(3, 0.8);
        break;
      case 'land':
        this.squash = 1;
        if (e.lane.kind === 'river' || e.lane.kind === 'pads') {
          particles.burst(5, player.x, -0.1, z, 1.4, { tint: PALETTES[e.lane.biome].foam, size: 0.09, life: 0.4, floor: -1 });
        }
        break;
      case 'bump':
        this.bumpT = 1;
        this.bumpDir = e.dir;
        break;
      case 'corn':
        particles.burst(9, e.x, 0.3, -e.row, 2.2, { tints: [0xffd23f, 0xffb703, 0x6abf4b], size: 0.1, life: 0.5 });
        this.popup('+1', e.x, 0.8, -e.row, 'corn');
        break;
      case 'power':
        particles.burst(20, e.x, 0.4, -e.row, 3.4, { tints: e.kind === 'nitro' ? [0x5aa2ff, 0xffffff, 0xffd23f] : [0xff5d73, 0xffffff, 0x2b2830], size: 0.13, life: 0.8 });
        this.popup(e.kind === 'nitro' ? 'NITRO!' : 'SPARE TYRE!', e.x, 1.2, -e.row, 'good');
        break;
      case 'honk': {
        this.honkT = 0;
        this.honkAt.set(player.x, 0.3, z);
        this.squash = 0.8;
        if (e.stubborn) this.popup('HONK?!', player.x + 1, 1.6, z - 1, 'warn');
        break;
      }
      case 'close':
        this.popup('CLOSE CALL!', player.x, 1.4, z, 'good');
        break;
      case 'henWarn':
        this.henY = 26;
        break;
      case 'henAway':
        this.henY = 30;
        break;
      case 'nitroEnd':
        this.squash = 1.4;
        this.shake = Math.max(this.shake, 0.2);
        this.puff(12, 2);
        break;
      case 'rescue':
        this.rescueT = 0;
        this.rescueFrom.set(this.car.x, 0, this.car.z);
        this.crash = null;
        if (e.cause !== 'hit') this.splash(this.car.x, this.car.z);
        else particles.burst(14, this.car.x, 0.4, this.car.z, 3, { model: 'cube', tints: [0xff5d73, 0x2b2830, 0xffffff], size: 0.12 });
        break;
      case 'dead':
        this.startCrash(e.cause, e.species, e.side);
        break;
      default:
        break;
    }
  }

  private popup(text: string, x: number, y: number, z: number, tone: PopupTone) {
    this.scratch.set(x, y, z).project(this.camera);
    if (Math.abs(this.scratch.x) > 1.1 || Math.abs(this.scratch.y) > 1.1) return;
    this.onPopup(text, (this.scratch.x + 1) / 2, (1 - this.scratch.y) / 2, tone);
  }

  private puff(n: number, speed: number) {
    const { x, z } = this.car;
    const back = this.yaw;
    for (let i = 0; i < n; i++) {
      this.particles.add({
        x: x + Math.sin(back) * 0.45 + (Math.random() - 0.5) * 0.3, y: 0.1, z: z + Math.cos(back) * 0.45 + (Math.random() - 0.5) * 0.3,
        vx: Math.sin(back) * speed + (Math.random() - 0.5), vz: Math.cos(back) * speed + (Math.random() - 0.5), vy: 0.7 + Math.random() * 0.6,
        gravity: 0, size: 0.13, grow: 0.9, life: 0.4 + Math.random() * 0.25, tint: this.vehicle.puff, bounce: 0,
      });
    }
  }

  private splash(x: number, z: number) {
    const foam = this.paletteAt(-z).foam;
    this.particles.burst(34, x, -0.1, z, 3.6, { tints: [foam, 0xffffff, this.paletteAt(-z).water], size: 0.15, life: 0.8, floor: -1, bounce: 0 });
  }

  private startCrash(cause: DeathCause, species: SpeciesId | null, side: number) {
    const { x, z } = this.car;
    const heavy = this.sim.killer?.lane.kind === 'herd';
    const { player } = this.sim;
    this.crash = { cause, species, t: 0, x: player.x, y: 0, z: -player.row, vx: side * (heavy ? 5 : 1.8), vy: heavy ? 9 : 5.6, vz: 1.1, landed: false };
    if (cause === 'hit') {
      this.shake = heavy ? 1 : 0.6;
      const at = { x, y: 0.4, z };
      this.particles.burst(16, at.x, at.y, at.z, 3.4, { tints: [0xffffff, 0xced4da, 0xffc72c, 0xff8c42], size: 0.16, life: 1 });
      if (!this.vehicle.hover) {
        for (let i = 0; i < 4; i++) {
          this.particles.add({
            model: 'wheel', x, y: 0.4, z, vx: (Math.random() - 0.5) * 6, vz: (Math.random() - 0.2) * 5, vy: 4 + Math.random() * 3,
            size: 0.8, life: 2.6, bounce: 0.55, floor: 0.12, gravity: 11,
          });
        }
      }
    } else if (cause === 'hen') {
      this.shake = 1;
      this.particles.burst(36, x, 0.2, z, 5, { tints: [0xffffff, 0xfff3d6, 0xe9dcc0], size: 0.2, life: 1.1 });
    } else {
      this.splash(player.x, -player.row);
    }
  }

  /** Seconds since the crash, or null while driving. */
  get crashTime(): number | null {
    return this.crash?.t ?? null;
  }

  private paletteAt(row: number): Palette {
    return PALETTES[Math.floor(Math.max(0, row) / BIOME_LENGTH) % PALETTES.length];
  }

  private blendAir(row: number, k: number) {
    const p = this.paletteAt(row + 4);
    const m = this.mix;
    m.air.lerp(this.tmpColor.set(p.air), k);
    m.sun.lerp(this.tmpColor.set(p.sun), k);
    m.sky.lerp(this.tmpColor.set(p.sky), k);
    m.bounce.lerp(this.tmpColor.set(p.bounce), k);
    m.sunPower += (p.sunPower - m.sunPower) * k;
    m.skyPower += (p.skyPower - m.skyPower) * k;
    m.night += (p.night - m.night) * k;
  }

  update(dt: number) {
    this.clock += dt;
    this.particles.update(dt);
    this.updateCar(dt);
    this.updateCamera(dt);
    this.blendAir(-this.focus.z, smooth(1.6, dt));
    this.honkT += dt;
    if (this.crash) this.updateCrash(this.crash, dt);
  }

  private updateCar(dt: number) {
    const { player, nitro } = this.sim;
    const target = nitro ? 0 : YAW[player.dir];
    const turn = Math.atan2(Math.sin(target - this.yaw), Math.cos(target - this.yaw));
    this.yaw += turn * smooth(26, dt);
    this.squash = Math.max(0, this.squash - dt * 6);
    this.bumpT = Math.max(0, this.bumpT - dt * 6);
    this.rescueT = Math.min(1, this.rescueT + dt * 1.9);
    const lift = player.hop ? Math.sin(player.hop * Math.PI) * (0.26 + this.mix.night * 0.42) : 0;
    const raft = player.raft ? this.bob(player.raft.lane, player.raft.mover) : 0;
    const hover = this.vehicle.hover ? 0.12 + Math.sin(this.clock * 4) * 0.04 : 0;
    this.car.x = player.x;
    this.car.y = lift + raft + hover;
    this.car.z = -player.row;
    if (nitro) {
      const rows = nitro.to - nitro.from;
      const k = (player.row - nitro.from) / rows;
      this.car.y = Math.min(1, k * 8, (1 - k) * 8) * 0.95 + Math.sin(this.clock * 30) * 0.03;
      for (let i = 0; i < 2; i++) {
        this.particles.add({
          model: 'glowcube', x: this.car.x + (Math.random() - 0.5) * 0.3, y: this.car.y + 0.25, z: this.car.z + 0.55, vz: 3 + Math.random() * 3, vx: (Math.random() - 0.5) * 1.5,
          vy: Math.random() - 0.3, gravity: 0, size: 0.2, life: 0.35, tint: [0x5aa2ff, 0xffffff, 0xffd23f, 0xff8c42][Math.floor(Math.random() * 4)], bounce: 0,
        });
      }
    }
    if (this.bumpT > 0) {
      const push = Math.sin(this.bumpT * Math.PI) * 0.16;
      this.car.x += this.bumpDir === 'left' ? -push : this.bumpDir === 'right' ? push : 0;
      this.car.z += this.bumpDir === 'up' ? -push : this.bumpDir === 'down' ? push : 0;
    }
    if (this.rescueT < 1) {
      const k = this.rescueT;
      this.car.x = this.rescueFrom.x + (this.car.x - this.rescueFrom.x) * k;
      this.car.z = this.rescueFrom.z + (this.car.z - this.rescueFrom.z) * k;
      this.car.y += Math.sin(k * Math.PI) * 2.4;
    }
  }

  private updateCrash(c: Crash, dt: number) {
    const before = c.t;
    c.t += dt;
    if (c.cause === 'hit') {
      if (c.landed) return;
      c.vy -= 14 * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.z += c.vz * dt;
      if (Math.random() < dt * 16) this.particles.add({ x: c.x, y: c.y + 0.3, z: c.z, vx: Math.random() - 0.5, gravity: -1.5, vy: 0.5, size: 0.15, grow: 1, life: 0.6, tint: 0xa8a3b0, bounce: 0 });
      if (c.y < 0.36 && c.vy < 0) {
        c.y = 0.36;
        c.landed = true;
        this.shake = Math.max(this.shake, 0.35);
        this.particles.burst(12, c.x, 0.1, c.z, 2.4, { tint: 0xe8dcc8, size: 0.18, life: 0.6 });
      }
    } else if (c.cause !== 'hen' && Math.floor(before * 9) !== Math.floor(c.t * 9) && c.t < 1.6) {
      this.particles.add({ x: this.car.x + (Math.random() - 0.5) * 0.5, y: -0.15, z: this.car.z + (Math.random() - 0.5) * 0.5, vy: 0.5, gravity: -0.5, size: 0.12, grow: 0.5, life: 0.6, tint: 0xffffff, bounce: 0 });
    }
  }

  private updateCamera(dt: number) {
    const { sim, focus } = this;
    const row = sim.player.row;
    let wantRow = Math.max(row, sim.front + 0.5);
    let wantX = sim.player.x * 0.45;
    let wantZoom = sim.nitro ? 1.12 : 1;
    if (this.crash) {
      wantRow = -this.crash.z - 0.6;
      wantX = this.crash.x * 0.75;
      wantZoom = 0.8;
    }
    focus.z += (-wantRow - focus.z) * smooth(sim.nitro ? 9 : 5.5, dt);
    focus.x += (wantX - focus.x) * smooth(4, dt);
    // In portrait there is a lot of field above the car, so it sits lower on the screen.
    const wantLead = this.resting ? 0.2 : this.aspect < 1 ? 3 : 1.6;
    this.lead += (wantLead - this.lead) * smooth(3.5, dt);
    this.zoom += (wantZoom - this.zoom) * smooth(3.5, dt);
    this.shake = Math.max(0, this.shake - dt * 1.9);
    const rumble = this.herdRumble() * 0.07;
    const amount = this.reducedMotion ? 0 : this.shake * this.shake * 0.45 + rumble;
    this.aim(this.distance(), (Math.random() - 0.5) * amount, (Math.random() - 0.5) * amount);
  }

  private aim(distance: number, jx = 0, jy = 0) {
    const { camera, focus } = this;
    const ahead = this.lead;
    // The view is turned slightly, so looking further up the field also means looking further left.
    const x = focus.x - (ahead * CAMERA.x) / CAMERA.z + jx;
    camera.position.set(x + CAMERA.x * distance, CAMERA.y * distance + jy, focus.z - ahead + CAMERA.z * distance);
    camera.lookAt(x, jy, focus.z - ahead);
    camera.updateMatrixWorld();
    this.halfWidth = Math.min(LOOP / 2, distance * Math.tan((FOV * Math.PI) / 360) * this.aspect * 1.25 + 3.5);
  }

  /** How strongly a nearby stampede shakes the ground, 0 to 1. */
  herdRumble(): number {
    let max = 0;
    for (const lane of this.sim.lanes.values()) {
      if (lane.kind !== 'herd' || lane.herdPhase === 'wait') continue;
      const near = clamp01(1 - Math.abs(lane.row - this.sim.player.row) / 9);
      max = Math.max(max, near * (lane.herdPhase === 'run' ? 1 : 0.35));
    }
    return max;
  }

  private bob(lane: Lane, m: Mover): number {
    return Math.sin(this.clock * 2.2 + m.tint * 20 + lane.row) * 0.025;
  }

  draw() {
    this.submit();
    this.renderer.render(this.scene, this.camera);
  }

  private submit() {
    const { batch, sim } = this;
    this.light();
    batch.begin();
    const base = this.paletteAt(sim.player.row);
    batch.put('ground', 0, -0.4, this.focus.z, 0, { scale: [120, 1, 120], tint: this.dim(base.field[0]) });
    const middle = -this.focus.z;
    const ahead = this.aspect < 1 ? 24 : 17;
    for (const lane of sim.lanes.values()) {
      if (lane.row > middle - 10 && lane.row < middle + ahead) this.drawLane(lane, sim.lane(lane.row - 1));
    }
    if (sim.lane(-3)) this.drawYard();
    this.drawCar();
    this.drawEffects();
    this.particles.draw(batch);
    this.drawWeather();
    batch.end();
    this.drawDecals();
  }

  private light() {
    const { mix: m, focus } = this;
    this.scene.background = m.air;
    const fog = this.scene.fog as Fog;
    fog.color.copy(m.air);
    const d = this.distance();
    fog.near = d + 5;
    fog.far = d + (this.aspect < 1 ? 19 : 15);
    this.sun.color.copy(m.sun);
    this.sun.intensity = m.sunPower;
    this.sun.position.set(focus.x - 9, 17, focus.z + 7);
    this.sun.target.position.set(focus.x, 0, focus.z - 3);
    const cam = this.sun.shadow.camera;
    const reach = Math.min(17, this.halfWidth + 3);
    if (cam.right !== reach) {
      cam.left = -reach;
      cam.right = reach;
      cam.top = 14;
      cam.bottom = -11;
      cam.updateProjectionMatrix();
    }
    this.hemi.color.copy(m.sky);
    this.hemi.groundColor.copy(m.bounce);
    this.hemi.intensity = m.skyPower;
    const { x, y, z } = this.car;
    const on = this.crash ? 0 : m.night;
    this.headlight.intensity = 40 * on;
    this.headlight.position.set(x - Math.sin(this.yaw) * 0.3, y + 0.8, z - Math.cos(this.yaw) * 0.3);
    this.headlight.target.position.set(x - Math.sin(this.yaw) * 6, -0.6, z - Math.cos(this.yaw) * 6);
  }

  /** Ground outside the playable columns is a shade darker. */
  private dim(color: number): number {
    return this.tmpColor.set(color).multiplyScalar(0.74).getHex();
  }

  private strip(z: number, y: number, color: number, dimSides = true) {
    const { batch } = this;
    batch.put('ground', 0, y, z, 0, { scale: [FIELD_HALF * 2, 0.6, 1], tint: color });
    const side = dimSides ? this.dim(color) : color;
    for (const s of [-1, 1]) batch.put('ground', s * (FIELD_HALF + 10), y, z, 0, { scale: [20, 0.6, 1], tint: side });
  }

  private drawLane(lane: Lane, below: Lane | undefined) {
    const { batch } = this;
    const { row } = lane;
    const z = -row;
    const p = PALETTES[lane.biome];
    const stripe = ((row % 2) + 2) % 2;
    const w = this.halfWidth;

    if (lane.kind === 'field') {
      this.strip(z, 0, p.field[stripe]);
      for (let i = 0; i < 7; i++) {
        const x = (hash(row, i) - 0.5) * 2 * Math.min(w, 13);
        const flower = hash(i, row + 9) > 0.62;
        batch.put(flower ? 'flower' : 'tuft', x, 0, z + (hash(row + 3, i) - 0.5) * 0.8, hash(i, row) * 6, {
          tint: flower ? p.flowers[Math.floor(hash(row, i + 40) * p.flowers.length)] : p.tuft,
        });
      }
      for (const d of lane.decor) if (Math.abs(d.x) < w && !this.inTheWay(d.x, row)) this.drawDecor(lane, d.x, d.kind, d.scale, d.turn);
    } else if (lane.kind === 'trail' || lane.kind === 'herd') {
      const herd = lane.kind === 'herd';
      const y = -0.05;
      this.strip(z, y, herd ? p.herd : p.trail[stripe]);
      if (below?.kind === 'trail' && !herd) {
        for (let x = -Math.floor(w / 2) * 2; x <= w; x += 2) batch.put('ground', x + 0.4, y + 0.012, z + 0.5, 0, { scale: [0.85, 0.02, 0.07], tint: p.dash });
      }
      if (herd) this.drawHerdMarks(lane, z, y, w);
      else for (let i = 0; i < 5; i++) batch.put('pebble', (hash(row, i + 5) - 0.5) * 2 * w, y, z + (hash(i + 2, row) - 0.5) * 0.7, i, { tint: p.trail[1 - stripe], scale: 0.8 + hash(i, row) });
      for (const m of lane.movers) this.drawAnimal(lane, m, y);
    } else {
      this.strip(z, -0.16, p.water);
      for (let i = 0; i < 9; i++) {
        // Foam drifts with the current so its direction is readable before a raft shows up.
        const drift = lane.kind === 'river' ? lane.offset * lane.dir * 0.92 : Math.sin(this.clock * 0.5 + i) * 0.3;
        const x = ((((hash(row, i) * LOOP + drift + LOOP / 2) % LOOP) + LOOP) % LOOP) - LOOP / 2;
        if (Math.abs(x) > w) continue;
        batch.put('ground', x, -0.15, z + (hash(i, row) - 0.5) * 0.8, 0, { scale: [0.3 + hash(i + 7, row) * 0.6, 0.02, 0.045], tint: p.foam });
      }
      const biome = BIOMES[lane.biome];
      for (const col of lane.pads) batch.put(biome.pad, col, -0.12 + Math.sin(this.clock * 1.8 + col * 2) * 0.012, z, col);
      if (lane.kind === 'river') {
        for (const m of lane.movers) {
          const x = moverX(lane, m);
          const y = -0.15 + this.bob(lane, m);
          for (let i = 0; i < m.half * 2; i++) {
            const px = x - m.half + 0.5 + i;
            if (Math.abs(px) < w) batch.put(biome.raft, px, y, z);
          }
        }
      }
    }

    const spin = this.clock * 2.4;
    for (const col of lane.corn) batch.put('corn', col, 0.12 + Math.sin(this.clock * 3 + col) * 0.05, z, spin + col, { scale: 1.12, roll: 0.22 });
    if (lane.power) {
      const y = 0.16 + Math.sin(this.clock * 3.4) * 0.07;
      batch.put(lane.power.kind, lane.power.col, y, z, spin, { scale: 1.15 });
      batch.put('ring', lane.power.col, 0.03, z, 0, { scale: 0.42 + Math.sin(this.clock * 4) * 0.05, tint: lane.power.kind === 'nitro' ? 0x2f80ed : 0xff5d73 });
    }
  }

  private inTheWay(x: number, row: number): boolean {
    const c = this.clearing;
    return c !== null && row <= c.row + 0.5 && row > c.row - 7 && Math.abs(x - c.x) < 3.4;
  }

  /** The barn the car has just left. */
  private drawYard() {
    const { batch } = this;
    const dirt = PALETTES[0].trail[0];
    batch.put('barn', -4.1, 0, 2.5, Math.PI / 2);
    batch.put('ground', -1.6, 0.012, 2.3, 0, { scale: [2.6, 0.02, 1.7], tint: dirt });
    batch.put('ground', 0, 0.014, 1.35, 0, { scale: [1.5, 0.02, 3.6], tint: dirt });
    batch.put('hay', -2.3, 0, 0.75, 0.5, { scale: 0.8 });
    batch.put('chicken', -2.1, 0, 3.6, -0.9 + Math.sin(this.clock * 0.7) * 0.5, { pitch: -Math.max(0, Math.sin(this.clock * 5)) * 0.4 });
  }

  private drawDecor(lane: Lane, x: number, kind: string, scale: number, turn: number) {
    const upright = kind === 'fence' || kind === 'scarecrow' || kind === 'snowman' || kind === 'moonflag' || kind === 'skull';
    const sway = kind === 'tree' || kind === 'autumntree' || kind === 'pine' ? Math.sin(this.clock * 1.3 + x + lane.row) * 0.018 : 0;
    const yaw = kind === 'fence' ? 0 : upright ? (turn - Math.PI) * 0.18 : Math.round(turn / (Math.PI / 2)) * (Math.PI / 2) + (scale - 1);
    this.batch.put(kind, x, 0, -lane.row, yaw, { scale: kind === 'fence' ? 1 : scale, roll: sway });
  }

  private drawHerdMarks(lane: Lane, z: number, y: number, w: number) {
    const { batch } = this;
    for (let x = -Math.floor(w); x <= w; x++) {
      batch.put('ground', x, y + 0.012, z + 0.45, 0, { scale: [0.5, 0.02, 0.09], tint: 0xffc72c });
      batch.put('ground', x + 0.5, y + 0.012, z + 0.45, 0, { scale: [0.5, 0.02, 0.09], tint: 0x2b2830 });
      batch.put('pebble', x + hash(x, lane.row) * 0.8, y - 0.02, z - 0.1 + (hash(lane.row, x) - 0.5) * 0.5, x, { tint: 0x5a4336, scale: 1.3 });
    }
    const alarm = lane.herdPhase !== 'wait';
    const blink = Math.floor(this.clock * 7) % 2;
    for (const side of [-1, 1]) {
      const px = side * (EDGE + 0.72);
      batch.put('post', px, 0, z + 0.42, 0);
      for (const i of [0, 1]) {
        const on = alarm && blink === i;
        batch.put('lamp', px + (i ? 0.19 : -0.19), 1.01, z + 0.49, 0, { tint: on ? 0xff2d2d : 0x5c1a1f, scale: on ? 1.25 : 1 });
      }
    }
    if (alarm && lane.herdPhase === 'warn' && Math.random() < 0.5) {
      this.particles.add({ x: -lane.dir * (3 + Math.random() * 3), y: 0.1, z: z + (Math.random() - 0.5) * 0.6, vx: lane.dir * 2, vy: 1, gravity: 1, size: 0.16, grow: 0.8, life: 0.7, tint: 0xd9b48f, bounce: 0 });
    }
  }

  private drawAnimal(lane: Lane, m: Mover, ground: number) {
    const x = moverX(lane, m);
    if (Math.abs(x) > this.halfWidth + 1.5) return;
    if (lane.kind === 'herd' && lane.herdPhase !== 'run') return;
    const info = SPECIES[m.species];
    const z = -lane.row;
    let yaw = lane.dir === 1 ? -Math.PI / 2 : Math.PI / 2;
    let y = ground;
    let roll = 0;
    let pitch = 0;
    let stride = lane.frozen > 0 ? 0 : Math.min(1, gaitRate(m.species, lane.clock));
    const beat = lane.offset * (4.2 / (info.half + 0.25)) + m.tint * 6;
    const gone = this.crash !== null && this.sim.killer?.mover === m;

    if (gone) {
      this.drawKiller(lane, m, x, z, ground);
      return;
    }
    if (this.sim.killer?.lane === lane) {
      stride = 0;
    } else if (lane.frozen > 0) {
      // Startled: one big jump, then rooted to the spot and trembling.
      const t = 1.5 - lane.frozen;
      y += t < 0.32 ? Math.sin((t / 0.32) * Math.PI) * 0.42 : 0;
      roll = Math.sin(this.clock * 55 + m.tint * 9) * 0.03;
      const pop = clamp01(t * 7);
      if (lane.frozen > 0.25) this.batch.put('bang', x, y + info.face[0] + 0.42, z, Math.PI * 0.08, { scale: easeOutBack(pop) * 0.9, tint: 0xff3b3b });
    } else if (info.gait === 'hop') {
      const t = (lane.clock % 0.62) / 0.62;
      if (t < 0.6) {
        y += Math.sin((t / 0.6) * Math.PI) * 0.32;
        pitch = Math.cos((t / 0.6) * Math.PI) * 0.22;
      }
    } else if (info.gait === 'waddle') {
      roll = Math.sin(beat) * 0.13;
    } else if (info.gait === 'stopgo' && stride < 0.5) {
      // Pausing for a peck.
      pitch = -Math.max(0, Math.sin(lane.clock * 9 + m.tint * 4)) * 0.38;
      stride = 0;
    } else {
      y += Math.abs(Math.sin(beat)) * (lane.kind === 'herd' ? 0.2 : 0.05);
      if (lane.kind === 'herd') pitch = Math.sin(beat) * 0.13;
    }
    if (lane.kind === 'herd' && Math.random() < 0.2) {
      this.particles.add({ x: x - lane.dir * 0.7, y: 0.1, z: z + (Math.random() - 0.5) * 0.6, vy: 1 + Math.random(), gravity: 0.5, size: 0.24, grow: 1.2, life: 0.7, tint: PALETTES[lane.biome].trail[0], bounce: 0 });
    }
    const coats = COATS[m.species];
    const edge = lane.kind === 'herd' ? 1 : clamp01((LOOP / 2 - Math.abs(x)) * 1.5);
    this.batch.put(m.species, x, y, z, yaw, { pitch, roll, scale: edge, phase: beat, stride, tint: coats ? coats[Math.floor(m.tint * coats.length)] : 0xffffff });
  }

  /** The animal that won: unharmed, turns to the camera, puts its sunglasses on. */
  private drawKiller(lane: Lane, m: Mover, x: number, z: number, ground: number) {
    const t = this.crash!.t;
    const info = SPECIES[m.species];
    const from = lane.dir === 1 ? -Math.PI / 2 : Math.PI / 2;
    const to = lane.dir === 1 ? -Math.PI - 0.3 : Math.PI - 0.3;
    const k = clamp01((t - 0.15) / 0.3);
    const yaw = from + (to - from) * k;
    const nod = t > 0.85 ? Math.sin((t - 0.85) * 9) * 0.05 * clamp01(2 - t) : 0;
    const coats = COATS[m.species];
    const y = ground + Math.sin(k * Math.PI) * 0.25;
    this.batch.put(m.species, x, y, z, yaw, { pitch: nod, tint: coats ? coats[Math.floor(m.tint * coats.length)] : 0xffffff });
    this.drawShades(x, y, z, yaw, info.face, info.half > 0.6 ? 1.15 : 0.85, clamp01((t - 0.42) / 0.36));
  }

  private drawShades(x: number, y: number, z: number, yaw: number, [height, ahead]: [number, number], scale: number, k: number) {
    if (k <= 0) return;
    const drop = (1 - k) * (1 - k) * 2.2;
    this.batch.put('shades', x - Math.sin(yaw) * ahead, y + height + drop, z - Math.cos(yaw) * ahead, yaw + (1 - k) * 7, { scale });
  }

  private drawCar() {
    const { batch, crash, sim } = this;
    const name = `car:${this.vehicle.id}`;
    const { x, y, z } = this.car;
    if (!crash) {
      const { player, nitro } = sim;
      const wheelie = player.hop ? Math.cos(player.hop * Math.PI) * 0.2 : 0;
      const s = this.squash * 0.2;
      // Blink while invincible after a rescue.
      if (sim.shield > 0 && !nitro && this.rescueT >= 1 && Math.floor(this.clock * 14) % 2) return;
      const idle = !sim.busy && !this.reducedMotion ? Math.sin(this.clock * 26) * 0.008 : 0;
      batch.put(name, x, y, z, this.yaw + (this.rescueT < 1 ? this.rescueT * Math.PI * 2 : 0), {
        pitch: nitro ? 0.14 : wheelie, scale: [1 + s, 1 - s + idle, 1 + s * 0.6], roll: nitro ? Math.sin(this.clock * 12) * 0.08 : 0,
      });
      if (y > 0.3) batch.put('shadow', x, 0.02, z, 0, { scale: 0.9 });
      if (sim.spare) batch.put('spare', x, y + 0.92 + Math.sin(this.clock * 3) * 0.04, z, this.clock * 2, { scale: 0.5 });
      if (this.mix.night > 0.5) {
        for (const s2 of [-1, 1]) batch.put('beam', x + Math.cos(this.yaw) * 0.22 * s2 - Math.sin(this.yaw) * 0.45, y + 0.28, z - Math.sin(this.yaw) * 0.22 * s2 - Math.cos(this.yaw) * 0.45, this.yaw, { scale: [0.62, 0.36, 0.95], pitch: -0.04, tint: 0xfff0c0 });
      }
      return;
    }
    if (crash.cause === 'hit') {
      const spin = crash.landed ? Math.PI : Math.min(Math.PI, crash.t * 5.4);
      const settle = crash.landed ? Math.sin(crash.t * 22) * 0.12 * clamp01(1.6 - crash.t) : 0;
      batch.put(name, crash.x, crash.y + (crash.landed ? 0.26 : 0), crash.z, this.yaw + crash.t * (crash.landed ? 0 : 3) + (crash.landed ? 0.7 : 0), { roll: spin + settle, scale: [1, 0.86, 1] });
    } else if (crash.cause === 'hen') {
      batch.put(name, x, 0, z, this.yaw, { scale: [1.35, 0.16, 1.3] });
    } else {
      const drift = crash.cause === 'swept' && sim.player.raft ? 0 : clamp01(crash.t * 1.3);
      batch.put(name, x, y - drift * 1.1, z, this.yaw, { pitch: drift * 0.6, roll: drift * 0.4 });
    }
  }

  private drawEffects() {
    const { batch, sim, crash } = this;
    if (this.honkT < 0.45) {
      for (const delay of [0, 0.09]) {
        const k = clamp01((this.honkT - delay) / 0.36);
        if (k > 0 && k < 1) batch.put('ring', this.honkAt.x, 0.25, this.honkAt.z - k * 1.4, 0, { scale: [0.5 + k * 4.4, 1, 0.5 + k * 3], tint: k < 0.7 ? 0xfff3b0 : 0xffffff });
      }
    }
    const { player } = sim;
    if (sim.hen.phase === 'warn' && !crash) {
      const k = clamp01(sim.hen.timer / HEN_WARN);
      batch.put('shadow', player.x, 0.03, -player.row, 0, { scale: 1 + k * 3.4 });
      this.henY = 26 * (1 - k ** 3);
      if (k > 0.45) this.drawHen(player.x, this.henY + 0.2, -player.row, 0, 0.1 * Math.sin(this.clock * 30));
    } else if (crash?.cause === 'hen') {
      const t = crash.t;
      const bounce = t < 0.35 ? Math.sin((t / 0.35) * Math.PI) * 0.5 : 0;
      const turn = clamp01((t - 0.35) / 0.35);
      const squash = t < 0.3 ? 1 - Math.sin((t / 0.3) * Math.PI) * 0.22 : 1;
      this.drawHen(player.x, 0.12 + bounce, -player.row, turn, 0, squash);
    }
  }

  /** The mother of all hens, who objects to loitering. */
  private drawHen(x: number, y: number, z: number, turn: number, roll: number, squash = 1) {
    const size = 4.4;
    const yaw = Math.PI * (0.25 + turn * 0.65);
    this.batch.put('chicken', x, y, z, yaw, { scale: [size, size * squash, size], roll });
    if (this.crash) {
      const [h, f] = SPECIES.chicken.face;
      this.drawShades(x, y, z, yaw, [h * size - 0.12, f * size + 0.08], 3, clamp01((this.crash.t - 0.5) / 0.36));
    }
  }

  private drawWeather() {
    const { batch, clock, focus } = this;
    const { weather } = this.paletteAt(-focus.z + 2);
    const look = {
      pollen: { n: 16, size: 0.05, fall: -0.12, drift: 0.35, tints: [0xffffff, 0xfff3b0] },
      leaves: { n: 26, size: 0.13, fall: 0.8, drift: 0.9, tints: [0xe4572e, 0xf4a259, 0xffd166] },
      snow: { n: 70, size: 0.09, fall: 1.5, drift: 0.5, tints: [0xffffff] },
      dust: { n: 26, size: 0.07, fall: 0.1, drift: 2.6, tints: [0xffe9bf, 0xe0a060] },
      stars: { n: 34, size: 0.06, fall: -0.1, drift: 0.12, tints: [0xffffff, 0xb388ff, 0x7bdff2] },
    }[weather];
    const w = Math.min(14, this.halfWidth);
    const mod = (v: number, m: number) => ((v % m) + m) % m;
    for (let i = 0; i < look.n; i++) {
      const x = mod(hash(i, 1) * w * 2 + clock * look.drift * (0.6 + hash(i, 5) * 0.8) - focus.x, w * 2) - w + focus.x;
      const y = mod(hash(i, 2) * 7 - clock * look.fall * (0.7 + hash(i, 6) * 0.6), 7);
      const depth = mod(hash(i, 3) * 22 - focus.z, 22);
      batch.put(weather === 'stars' || weather === 'pollen' ? 'glowcube' : 'cube', x + Math.sin(clock + i) * 0.3, y, focus.z + 6 - depth, clock + i, {
        scale: weather === 'leaves' ? [look.size, 0.02, look.size] : look.size * (0.6 + hash(i, 4) * 0.8), pitch: clock * 1.5 + i, tint: look.tints[i % look.tints.length],
      });
    }
  }

  /** Distances and biome names painted onto the field like road markings. */
  private drawDecals() {
    const wanted = new Map<string, number>();
    const row = Math.round(this.sim.player.row);
    for (let r = Math.max(5, row - 9); r <= row + 24; r++) {
      if (r === this.best && r > 4) wanted.set('BEST', r);
      else if (r % 25 === 0) wanted.set(String(r), r);
      else if (r % BIOME_LENGTH === 1) wanted.set(BIOMES[Math.floor(r / BIOME_LENGTH) % BIOMES.length].name.toUpperCase(), r);
    }
    for (const [text, mesh] of this.decals) if (!wanted.has(text)) mesh.visible = false;
    for (const [text, r] of wanted) {
      let mesh = this.decals.get(text);
      if (!mesh) {
        mesh = makeDecal(text);
        this.decals.set(text, mesh);
        this.scene.add(mesh);
      }
      mesh.visible = true;
      mesh.position.set(0, 0.012, -r);
    }
  }

  /** Renders the crash up close and returns it as a JPEG for the incident report. */
  photo(size = 640): string {
    const canvas = this.renderer.domElement;
    const c = this.crash;
    if (!c) return '';
    const killer = this.sim.killer;
    const kx = killer ? moverX(killer.lane, killer.mover) : c.x;
    const mid = c.cause === 'hen' ? 1.7 : 0.5;
    const cam = new PerspectiveCamera(26, canvas.width / canvas.height, 0.5, 80);
    const target = new Vector3(c.cause === 'hen' ? this.car.x : (kx + c.x) / 2, mid, c.cause === 'hit' ? (c.z - this.sim.player.row) / 2 : this.car.z);
    const spread = Math.abs(kx - c.x);
    // The picture is cropped square from the middle, so fit the shorter side.
    const fit = Math.max(1, canvas.height / canvas.width);
    const dist = (c.cause === 'hen' ? 15 : Math.min(16, 6.6 + spread * 1.35)) * fit;
    cam.position.set(target.x + dist * 0.2, target.y + dist * 0.4, target.z + dist * 0.9);
    cam.lookAt(target);
    const fog = this.scene.fog as Fog;
    this.clearing = { x: target.x, row: -target.z };
    this.submit();
    this.clearing = null;
    fog.near = dist + 8;
    fog.far = dist + 40;
    this.renderer.render(this.scene, cam);
    const out = document.createElement('canvas');
    out.width = size;
    out.height = size;
    const side = Math.min(canvas.width, canvas.height);
    out.getContext('2d')!.drawImage(canvas, (canvas.width - side) / 2, (canvas.height - side) / 2, side, side, 0, 0, size, size);
    this.draw();
    return out.toDataURL('image/jpeg', 0.86);
  }
}

function makeDecal(text: string): Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 104px Overpass, "Arial Black", sans-serif';
  ctx.fillStyle = '#fff';
  ctx.fillText(text, 512, 72, 1000);
  if (text === 'BEST') {
    for (const side of [0, 1]) for (let i = 0; i < 12; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) ctx.fillRect(side ? 700 + i * 26 : 12 + i * 26, 12 + j * 26, 26, 26);
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  const mesh = new Mesh(new PlaneGeometry(8, 1), new MeshBasicMaterial({ map, transparent: true, opacity: 0.62, depthWrite: false }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = 1;
  return mesh;
}
