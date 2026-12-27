import { SPECIES, type SpeciesId } from './content';
import { EDGE, LaneGenerator, advanceLane, moverX, type Lane, type Mover, type PowerId } from './lanes';

export type Dir = 'up' | 'down' | 'left' | 'right';
export type DeathCause = 'hit' | 'drown' | 'swept' | 'hen';

export const HOP_TIME = 0.125;
export const HONK_COOLDOWN = 5;
export const HONK_FREEZE = 1.5;
export const HONK_REACH = 3;
export const HEN_IDLE = 9;
export const HEN_WARN = 1.8;
/** Half the car's width, slightly forgiving. */
const CAR_HALF = 0.34;
const NITRO_ROWS = 14;
const NITRO_ROW_TIME = 0.075;
const KEEP_BEHIND = 12;

export type SimEvent =
  | { type: 'hop'; dir: Dir; row: number }
  | { type: 'land'; row: number; lane: Lane; newBest: boolean }
  | { type: 'bump'; dir: Dir }
  | { type: 'corn'; x: number; row: number; bonus: boolean }
  | { type: 'power'; kind: PowerId; x: number; row: number }
  | { type: 'honk'; startled: { lane: Lane; mover: Mover; x: number }[]; stubborn: SpeciesId | null }
  | { type: 'close'; species: SpeciesId; row: number }
  | { type: 'warn'; lane: Lane }
  | { type: 'charge'; lane: Lane }
  | { type: 'survivedHerd'; row: number }
  | { type: 'biome'; index: number; row: number }
  | { type: 'henWarn' }
  | { type: 'henAway' }
  | { type: 'rescue'; cause: DeathCause; reason: 'spare' | 'revive' }
  | { type: 'nitroEnd' }
  | { type: 'dead'; cause: DeathCause; species: SpeciesId | null; side: number };

export interface Player {
  x: number;
  /** Continuous row position; the car faces up the field, towards higher rows. */
  row: number;
  /** 0 to 1 through the current hop, or 0 at rest. */
  hop: number;
  dir: Dir;
  raft: { lane: Lane; mover: Mover; slot: number } | null;
}

interface Hop {
  fromX: number;
  fromRow: number;
  toX: number;
  toRow: number;
  raft: Player['raft'];
  t: number;
  time: number;
}

/** Enough to rebuild a run after the browser was closed. */
export interface RunSnapshot {
  seed: number;
  row: number;
  col: number;
  maxRow: number;
  corn: number;
  spare: boolean;
  revives: number;
  taken: string[];
}

export class Sim {
  readonly seed: number;
  lanes = new Map<number, Lane>();
  player: Player = { x: 0, row: 0, hop: 0, dir: 'up', raft: null };
  maxRow = 0;
  corn = 0;
  alive = true;
  started = false;
  spare = false;
  revives = 0;
  honkCooldown = 0;
  /** Seconds of invincibility left after a rescue. */
  shield = 0;
  nitro: { from: number; to: number; t: number; fromX: number; toX: number } | null = null;
  hen: { phase: 'idle' | 'warn'; timer: number } = { phase: 'idle', timer: 0 };
  /** Trailing edge of the screen, in rows. Falling behind it brings the hen. */
  front = 0;
  time = 0;
  safe = { row: 0, col: 0 };
  killer: { lane: Lane; mover: Mover } | null = null;

  private gen: LaneGenerator;
  private newest = -8;
  private hop: Hop | null = null;
  private queue: Dir[] = [];
  private taken = new Set<string>();
  private closeRow = -1;
  private events: SimEvent[] = [];

  constructor(seed: number, private ahead = 30) {
    this.seed = seed;
    this.gen = new LaneGenerator(seed);
    this.fill();
  }

  static resume(s: RunSnapshot): Sim {
    const sim = new Sim(s.seed);
    sim.taken = new Set(s.taken);
    sim.player.x = s.col;
    sim.player.row = s.row;
    sim.maxRow = s.maxRow;
    sim.corn = s.corn;
    sim.spare = s.spare;
    sim.revives = s.revives;
    sim.front = s.row;
    sim.safe = { row: s.row, col: s.col };
    for (const lane of sim.lanes.values()) sim.applyTaken(lane);
    sim.fill();
    return sim;
  }

  snapshot(): RunSnapshot {
    return {
      seed: this.seed, row: this.safe.row, col: this.safe.col, maxRow: this.maxRow, corn: this.corn,
      spare: this.spare, revives: this.revives, taken: [...this.taken],
    };
  }

  /** Events since the last call. */
  drain(): SimEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  lane(row: number): Lane | undefined {
    return this.lanes.get(row);
  }

  get score(): number {
    return this.maxRow;
  }

  get busy(): boolean {
    return this.hop !== null || this.nitro !== null;
  }

  private fill() {
    const row = Math.round(this.player.row);
    while (this.newest < row + this.ahead) {
      const lane = this.gen.next();
      this.newest = lane.row;
      if (lane.row < row - KEEP_BEHIND) continue;
      this.applyTaken(lane);
      this.lanes.set(lane.row, lane);
    }
    for (const r of this.lanes.keys()) if (r < row - KEEP_BEHIND) this.lanes.delete(r);
    for (const key of this.taken) if (Number(key.split(':')[0]) < row - KEEP_BEHIND) this.taken.delete(key);
  }

  /** Pickups collected before a run was saved stay collected. */
  private applyTaken(lane: Lane) {
    for (const key of this.taken) {
      const [r, c] = key.split(':');
      if (Number(r) !== lane.row) continue;
      if (c === 'p') lane.power = null;
      else lane.corn.delete(Number(c));
    }
  }

  input(dir: Dir) {
    if (!this.alive || this.nitro) return;
    if (this.queue.length < 2) this.queue.push(dir);
    this.pump();
  }

  honk(): boolean {
    if (!this.alive || this.honkCooldown > 0) return false;
    this.honkCooldown = HONK_COOLDOWN;
    const here = Math.round(this.player.row);
    const startled: { lane: Lane; mover: Mover; x: number }[] = [];
    let stubborn: SpeciesId | null = null;
    for (let row = here; row <= here + HONK_REACH; row++) {
      const lane = this.lanes.get(row);
      if (!lane || lane.kind !== 'trail' || !lane.species) continue;
      if (SPECIES[lane.species].stubborn) {
        stubborn ??= lane.species;
        continue;
      }
      lane.frozen = HONK_FREEZE;
      for (const mover of lane.movers) startled.push({ lane, mover, x: moverX(lane, mover) });
    }
    this.events.push({ type: 'honk', startled, stubborn });
    return true;
  }

  private pump() {
    if (this.hop || this.nitro || !this.alive) return;
    const dir = this.queue.shift();
    if (dir) this.startHop(dir);
  }

  private startHop(dir: Dir) {
    const p = this.player;
    p.dir = dir;
    const row = Math.round(p.row);
    const dRow = dir === 'up' ? 1 : dir === 'down' ? -1 : 0;
    const dCol = dir === 'right' ? 1 : dir === 'left' ? -1 : 0;
    const lane = this.lanes.get(row + dRow);
    if (!lane) return this.bump(dir);

    let raft: Player['raft'] = null;
    let toX: number;
    if (lane.kind === 'river') {
      if (p.raft && dRow === 0) {
        // Shuffle along the same raft; stepping off its end means a swim.
        const slot = p.raft.slot + dCol;
        if (slot >= 0 && slot < p.raft.mover.half * 2) raft = { ...p.raft, slot };
      }
      toX = p.x + dCol;
      raft ??= this.findRaft(lane, toX);
      if (raft) toX = raftX(raft, HOP_TIME);
    } else {
      toX = Math.round(p.x) + dCol;
      if (Math.abs(toX) > EDGE) {
        if (Math.abs(toX) > EDGE + 1 || dCol !== 0) return this.bump(dir);
        toX = Math.sign(toX) * EDGE;
      }
      if (lane.blocked.has(toX)) {
        // Coming off a raft, accept the neighbouring column if the car is already leaning that way.
        const lean = p.raft ? Math.sign(p.x - toX) : 0;
        if (!lean || Math.abs(toX + lean) > EDGE || lane.blocked.has(toX + lean)) return this.bump(dir);
        toX += lean;
      }
    }
    this.started = true;
    this.checkClose(row, dir);
    this.hop = { fromX: p.x, fromRow: row, toX, toRow: row + dRow, raft, t: 0, time: HOP_TIME };
    p.raft = null;
    this.events.push({ type: 'hop', dir, row: row + dRow });
  }

  private bump(dir: Dir) {
    this.queue.length = 0;
    this.events.push({ type: 'bump', dir });
  }

  private findRaft(lane: Lane, x: number): Player['raft'] {
    let best: Player['raft'] = null;
    let bestGap = 0.42;
    for (const mover of lane.movers) {
      const mx = moverX(lane, mover, lane.speed * HOP_TIME);
      const gap = Math.abs(x - mx) - mover.half;
      if (gap < bestGap) {
        bestGap = gap;
        const slot = Math.max(0, Math.min(mover.half * 2 - 1, Math.floor(x - (mx - mover.half))));
        best = { lane, mover, slot };
      }
    }
    return best;
  }

  /** Leaving a trail with an animal right on the bumper earns a bonus. */
  private checkClose(row: number, dir: Dir) {
    const lane = this.lanes.get(row);
    if (!lane || lane.kind !== 'trail' || dir !== 'up' || this.closeRow >= row || lane.frozen > 0) return;
    for (const m of lane.movers) {
      const dx = this.player.x - moverX(lane, m);
      if (dx * lane.dir > 0 && Math.abs(dx) - m.half - CAR_HALF < 0.42) {
        this.closeRow = row;
        this.events.push({ type: 'close', species: m.species, row });
        return;
      }
    }
  }

  step(dt: number) {
    // Long frames are split so nothing can pass through anything else.
    let left = Math.min(dt, 0.25);
    while (left > 1e-6) {
      const slice = Math.min(left, 1 / 90);
      this.tick(slice);
      left -= slice;
    }
  }

  private tick(dt: number) {
    this.time += dt;
    this.honkCooldown = Math.max(0, this.honkCooldown - dt);
    this.shield = Math.max(0, this.shield - dt);
    for (const lane of this.lanes.values()) this.tickLane(lane, dt);
    if (!this.alive) return;
    if (this.nitro) this.tickNitro(dt);
    else this.tickHop(dt);
    if (!this.alive) return;
    this.checkHit();
    if (this.alive) this.tickHen(dt);
  }

  private tickLane(lane: Lane, dt: number) {
    // Whoever stopped the car stays to pose for the picture.
    if (this.killer?.lane === lane) return;
    const change = advanceLane(lane, dt);
    if (change === 'warn' || change === 'charge') this.events.push({ type: change, lane });
    else if (change === 'cleared' && Math.round(this.player.row) === lane.row + 1) {
      this.events.push({ type: 'survivedHerd', row: lane.row });
    }
  }

  private tickHop(dt: number) {
    const p = this.player;
    const h = this.hop;
    if (!h) {
      if (p.raft) {
        p.x = raftX(p.raft);
        if (Math.abs(p.x) > EDGE + 1.6) this.fail('swept');
      }
      return;
    }
    h.t += dt;
    const k = Math.min(1, h.t / h.time);
    const toX = h.raft ? raftX(h.raft, HOP_TIME * (1 - k)) : h.toX;
    p.x = h.fromX + (toX - h.fromX) * k;
    p.row = h.fromRow + (h.toRow - h.fromRow) * k;
    p.hop = k < 1 ? k : 0;
    if (k < 1) return;
    this.hop = null;
    p.row = h.toRow;
    p.raft = h.raft;
    this.land();
    this.pump();
  }

  private land() {
    const p = this.player;
    const lane = this.lanes.get(p.row)!;
    const col = Math.round(p.x);
    if ((lane.kind === 'river' && !p.raft) || (lane.kind === 'pads' && !lane.pads.has(col))) return this.fail('drown');
    this.arrive(lane);
    this.pickUp(lane, col);
  }

  /** Shared by hops and nitro: score, biome changes, new lanes. */
  private arrive(lane: Lane) {
    const p = this.player;
    const row = lane.row;
    if (lane.kind === 'field') this.safe = { row, col: Math.round(p.x) };
    const newBest = row > this.maxRow;
    if (newBest) {
      this.maxRow = row;
      if (this.hen.phase === 'warn') this.events.push({ type: 'henAway' });
      this.hen = { phase: 'idle', timer: 0 };
      const before = this.lanes.get(row - 1);
      if (before && before.biome !== lane.biome) this.events.push({ type: 'biome', index: lane.biome, row });
      this.fill();
    }
    this.events.push({ type: 'land', row, lane, newBest });
  }

  private pickUp(lane: Lane, col: number) {
    if (lane.corn.delete(col)) {
      this.taken.add(`${lane.row}:${col}`);
      this.corn++;
      this.events.push({ type: 'corn', x: col, row: lane.row, bonus: false });
    }
    if (lane.power?.col === col && !this.nitro) {
      const { kind } = lane.power;
      lane.power = null;
      this.taken.add(`${lane.row}:p`);
      this.events.push({ type: 'power', kind, x: col, row: lane.row });
      if (kind === 'spare') this.spare = true;
      else this.startNitro();
    }
  }

  /** Corn that did not come from a tile, such as a close call. */
  award(amount: number) {
    this.corn += amount;
  }

  private startNitro() {
    const from = this.player.row;
    // Always touch down on a field lane, on the free column closest to straight ahead.
    let to = from + NITRO_ROWS;
    while (this.lanes.get(to) && this.lanes.get(to)!.kind !== 'field') to++;
    const lane = this.lanes.get(to);
    if (!lane) return;
    const x = Math.round(this.player.x);
    const free = Array.from({ length: EDGE * 2 + 1 }, (_, i) => i - EDGE)
      .filter((c) => !lane.blocked.has(c))
      .sort((a, b) => Math.abs(a - x) - Math.abs(b - x));
    this.queue.length = 0;
    this.player.dir = 'up';
    this.nitro = { from, to, t: 0, fromX: x, toX: free[0] ?? x };
  }

  private tickNitro(dt: number) {
    const n = this.nitro!;
    const p = this.player;
    n.t += dt;
    const rows = n.to - n.from;
    const k = Math.min(1, n.t / (rows * NITRO_ROW_TIME));
    const before = Math.floor(p.row);
    p.row = n.from + rows * k;
    p.x = n.fromX + (n.toX - n.fromX) * k;
    for (let r = before + 1; r <= Math.floor(p.row + 1e-6); r++) {
      const lane = this.lanes.get(r);
      if (!lane) continue;
      for (const col of [...lane.corn]) if (Math.abs(col - p.x) < 2.2) this.pickUp(lane, col);
      if (r === n.to) {
        p.row = n.to;
        p.x = n.toX;
        this.nitro = null;
      }
      this.arrive(lane);
    }
    if (!this.nitro) {
      this.shield = 0.8;
      this.pickUp(this.lanes.get(n.to)!, n.toX);
      this.events.push({ type: 'nitroEnd' });
    }
  }

  private checkHit() {
    if (this.shield > 0 || this.nitro) return;
    const p = this.player;
    const lane = this.lanes.get(Math.round(p.row));
    if (!lane || (lane.kind !== 'trail' && lane.kind !== 'herd')) return;
    if (lane.kind === 'herd' && lane.herdPhase !== 'run') return;
    if (Math.abs(p.row - lane.row) > 0.4) return;
    for (const mover of lane.movers) {
      const dx = p.x - moverX(lane, mover);
      if (Math.abs(dx) < mover.half + CAR_HALF) {
        this.killer = { lane, mover };
        this.fail('hit', mover.species, Math.sign(dx) || lane.dir);
        return;
      }
    }
  }

  private tickHen(dt: number) {
    if (!this.started) return;
    const p = this.player;
    this.front = Math.max(this.front + dt * (0.32 + 0.4 * (this.maxRow / (this.maxRow + 150))), p.row - 0.5);
    this.hen.timer += dt;
    const lagging = p.row < this.front - 5;
    if (this.hen.phase === 'idle' && (this.hen.timer > HEN_IDLE || lagging)) {
      this.hen = { phase: 'warn', timer: 0 };
      this.events.push({ type: 'henWarn' });
    } else if (this.hen.phase === 'warn' && this.hen.timer > HEN_WARN && !this.busy) {
      this.fail('hen');
    }
  }

  private fail(cause: DeathCause, species: SpeciesId | null = null, side = 0) {
    this.hop = null;
    this.queue.length = 0;
    this.player.hop = 0;
    if (this.spare) {
      this.spare = false;
      this.rescue(cause, 'spare');
      return;
    }
    this.alive = false;
    this.events.push({ type: 'dead', cause, species, side });
  }

  /** Puts the car back on the last field tile it stood on. */
  rescue(cause: DeathCause, reason: 'spare' | 'revive') {
    if (reason === 'revive') this.revives++;
    this.alive = true;
    this.killer = null;
    this.shield = 2;
    this.nitro = null;
    this.hen = { phase: 'idle', timer: 0 };
    this.player = { x: this.safe.col, row: this.safe.row, hop: 0, dir: 'up', raft: null };
    this.front = this.safe.row - 1;
    this.events.push({ type: 'rescue', cause, reason });
  }
}

export function raftX(raft: NonNullable<Player['raft']>, ahead = 0): number {
  return moverX(raft.lane, raft.mover, raft.lane.speed * ahead) - raft.mover.half + 0.5 + raft.slot;
}
