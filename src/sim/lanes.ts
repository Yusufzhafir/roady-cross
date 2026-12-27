import { BIOMES, SPECIES, biomeIndexAt, type PropId, type SpeciesId } from './content';
import { Rng } from './rng';

/** The car can drive on columns -EDGE to EDGE. */
export const EDGE = 4;
/** Trails and rivers wrap around over this many tiles. */
export const LOOP = 38;

export type LaneKind = 'field' | 'trail' | 'herd' | 'river' | 'pads';
export type PowerId = 'nitro' | 'spare';

export interface Mover {
  x0: number;
  half: number;
  species: SpeciesId;
  /** Per-animal random value for colour and animation offsets. */
  tint: number;
}

export interface Decor {
  x: number;
  kind: PropId;
  scale: number;
  turn: number;
}

export interface Lane {
  row: number;
  kind: LaneKind;
  biome: number;
  /** Columns the car cannot enter (field lanes). */
  blocked: Set<number>;
  decor: Decor[];
  corn: Set<number>;
  power: { col: number; kind: PowerId } | null;
  /** Columns with a lily pad (pad lanes). */
  pads: Set<number>;
  movers: Mover[];
  species: SpeciesId | null;
  dir: 1 | -1;
  speed: number;
  offset: number;
  clock: number;
  /** Seconds left standing still after a honk. */
  frozen: number;
  /** Herd lanes: resting, flashing the warning lights, or charging through. */
  herdPhase: 'wait' | 'warn' | 'run';
  herdTimer: number;
}

export function difficulty(row: number): number {
  return 1 - Math.exp(-Math.max(0, row) / 110);
}

/** Speed multiplier for an animal's walk; averages about 1 over a cycle. */
export function gaitRate(species: SpeciesId, clock: number): number {
  switch (SPECIES[species].gait) {
    case 'stopgo': {
      const t = (clock % 2.6) / 2.6;
      return t < 0.7 ? 1.35 : 0.12;
    }
    case 'hop': {
      const t = (clock % 0.62) / 0.62;
      return t < 0.6 ? 1.6 : 0.1;
    }
    default:
      return 1;
  }
}

export function wrap(x: number): number {
  return ((((x + LOOP / 2) % LOOP) + LOOP) % LOOP) - LOOP / 2;
}

export const HERD_START = -24;

export function moverX(lane: Lane, m: Mover, ahead = 0): number {
  if (lane.kind === 'herd') return lane.dir * (HERD_START + lane.offset + ahead - m.x0);
  return wrap(m.x0 + lane.dir * (lane.offset + ahead));
}

export const WARN_TIME = 1.5;

/** Moves a lane's animals or rafts on by `dt` and reports a herd changing phase. */
export function advanceLane(lane: Lane, dt: number): 'warn' | 'charge' | 'cleared' | null {
  if (lane.frozen > 0) {
    lane.frozen = Math.max(0, lane.frozen - dt);
    return null;
  }
  lane.clock += dt;
  if (lane.kind === 'trail') lane.offset += lane.speed * gaitRate(lane.species!, lane.clock) * dt;
  else if (lane.kind === 'river') lane.offset += lane.speed * dt;
  if (lane.kind !== 'herd') return null;

  if (lane.herdPhase === 'run') {
    lane.offset += lane.speed * dt;
    const tail = HERD_START + lane.offset - lane.movers[lane.movers.length - 1].x0;
    if (tail <= -HERD_START) return null;
    lane.herdPhase = 'wait';
    lane.offset = 0;
    // Cheap deterministic variation, so each wait is a bit different.
    lane.herdTimer = 2.5 + ((lane.clock * 7.3) % 3);
    return 'cleared';
  }
  lane.herdTimer -= dt;
  if (lane.herdTimer > 0) return null;
  if (lane.herdPhase === 'wait') {
    lane.herdPhase = 'warn';
    lane.herdTimer = WARN_TIME;
    return 'warn';
  }
  lane.herdPhase = 'run';
  return 'charge';
}

/** Builds the endless field one lane at a time. Every lane keeps a guaranteed way through. */
export class LaneGenerator {
  private rng: Rng;
  private row: number;
  private path = 0;
  private plan: LaneKind[] = [];
  private sinceField = 0;
  private lastPower = 4;
  private lastDir: 1 | -1 = 1;
  private lastKind: LaneKind = 'field';

  constructor(seed: number, firstRow = -7) {
    this.rng = new Rng(seed);
    this.row = firstRow;
  }

  next(): Lane {
    const row = this.row++;
    const kind = this.kindFor(row);
    const lane = this.blank(row, kind);
    if (kind === 'field') this.buildField(lane);
    else if (kind === 'trail') this.buildTrail(lane);
    else if (kind === 'herd') this.buildHerd(lane);
    else if (kind === 'river') this.buildRiver(lane);
    else this.buildPads(lane);
    this.lastKind = kind;
    this.sinceField = kind === 'field' ? 0 : this.sinceField + 1;
    return lane;
  }

  private kindFor(row: number): LaneKind {
    if (row < 3) return 'field';
    // The opening is hand-set: one chicken trail, a breather, then two more.
    const opening: LaneKind[] = ['trail', 'field', 'field', 'trail', 'trail', 'field'];
    if (row < 3 + opening.length) return opening[row - 3];
    if (this.plan.length === 0) this.planSection(row);
    return this.plan.shift()!;
  }

  private planSection(row: number) {
    const { rng } = this;
    const d = difficulty(row);
    const kind = rng.weighted<'trail' | 'river' | 'herd'>([
      ['trail', 6],
      ['river', row > 13 ? 3 : 0],
      ['herd', row > 20 ? 1.2 + d : 0],
    ]);
    if (kind === 'trail') {
      const count = rng.int(1, 2 + Math.round(d * 3));
      for (let i = 0; i < count; i++) this.plan.push('trail');
      if (row > 60 && rng.chance(d * 0.35)) this.plan.push('herd');
    } else if (kind === 'river') {
      const count = rng.int(1, 2 + Math.round(d * 2));
      let pads = false;
      for (let i = 0; i < count; i++) {
        // Never two pad lanes in a row, so a raft can always line you up.
        const usePads: boolean = !pads && rng.chance(0.3);
        this.plan.push(usePads ? 'pads' : 'river');
        pads = usePads;
      }
    } else {
      this.plan.push('herd');
      if (rng.chance(d * 0.4)) this.plan.push('herd');
    }
    const rest = rng.chance(0.35 + 0.35 * d) ? 1 : rng.int(1, 3);
    for (let i = 0; i < rest; i++) this.plan.push('field');
  }

  private blank(row: number, kind: LaneKind): Lane {
    return {
      row, kind, biome: biomeIndexAt(row), blocked: new Set(), decor: [], corn: new Set(), power: null,
      pads: new Set(), movers: [], species: null, dir: 1, speed: 0, offset: 0, clock: this.rng.range(0, 5),
      frozen: 0, herdPhase: 'wait', herdTimer: 0,
    };
  }

  /** Moves the guaranteed route sideways and returns every column it crosses. */
  private shiftPath(maxStep: number): Set<number> {
    const from = this.path;
    const to = Math.max(-EDGE + 1, Math.min(EDGE - 1, from + this.rng.int(-maxStep, maxStep)));
    this.path = to;
    const open = new Set<number>();
    for (let c = Math.min(from, to); c <= Math.max(from, to); c++) open.add(c);
    return open;
  }

  private buildField(lane: Lane) {
    const { rng } = this;
    const { row } = lane;
    const props = BIOMES[lane.biome].props;
    const place = (col: number, kind = rng.weighted(props)) => {
      lane.decor.push({ x: col, kind, scale: rng.range(0.88, 1.12), turn: rng.next() * Math.PI * 2 });
    };
    if (row < 0) {
      // Behind the start line: a solid hedge, so there is only one way to go.
      for (let col = -13; col <= 13; col++) {
        // The barn stands here; the view draws it.
        const barn = row >= -4 && col >= -6 && col <= -2;
        if (row < -1 || Math.abs(col) > 1) {
          if (Math.abs(col) <= EDGE) lane.blocked.add(col);
          if (!barn && (row > -5 || rng.chance(0.6))) place(col, rng.chance(0.75) ? 'tree' : 'bush');
        }
      }
      return;
    }
    const open = row === 0 ? new Set([0]) : this.shiftPath(row < 9 ? 1 : 3);
    // Rafts arrive at any column, so the bank stays clear or a car could land in a walled-off pocket.
    const bank = this.lastKind === 'river';
    const density = bank ? 0 : row < 3 ? 0.12 : 0.2 + 0.14 * difficulty(row);
    for (let col = -EDGE; col <= EDGE; col++) {
      if (open.has(col) || !rng.chance(density)) continue;
      lane.blocked.add(col);
      place(col);
    }
    for (let col = EDGE + 1; col <= 14; col++) {
      if (rng.chance(col === EDGE + 1 ? 0.7 : 0.42)) place(col);
      if (rng.chance(col === EDGE + 1 ? 0.7 : 0.42)) place(-col);
    }
    this.scatterCorn(lane, 0.45, (col) => !lane.blocked.has(col));
    if (row - this.lastPower > 18 && rng.chance(0.3)) {
      const cols = this.columns().filter((c) => !lane.blocked.has(c) && !lane.corn.has(c));
      if (cols.length) {
        this.lastPower = row;
        lane.power = { col: rng.pick(cols), kind: rng.chance(0.5) ? 'nitro' : 'spare' };
      }
    }
  }

  private columns(): number[] {
    return Array.from({ length: EDGE * 2 + 1 }, (_, i) => i - EDGE);
  }

  private scatterCorn(lane: Lane, p: number, ok: (col: number) => boolean) {
    const { rng } = this;
    if (lane.row < 1 || !rng.chance(p)) return;
    const cols = this.columns().filter(ok);
    if (!cols.length) return;
    const col = rng.pick(cols);
    lane.corn.add(col);
    if (rng.chance(0.35) && ok(col + 1) && col + 1 <= EDGE) lane.corn.add(col + 1);
  }

  private flipDir(): 1 | -1 {
    this.lastDir = this.rng.chance(0.75) ? (-this.lastDir as 1 | -1) : this.lastDir;
    return this.lastDir;
  }

  private buildTrail(lane: Lane) {
    const { rng } = this;
    const d = difficulty(lane.row);
    const biome = BIOMES[lane.biome];
    const species: SpeciesId = lane.row < 9
      ? (lane.row === 3 || lane.row === 6 ? 'chicken' : 'sheep')
      : rng.weighted(biome.animals.map(([id, w]) => {
        // Quick animals are rare early on and common later.
        const quick = SPECIES[id].speed[1] > 3 ? 0.25 + 1.2 * d : 1;
        return [id, w * quick] as const;
      }));
    const info = SPECIES[species];
    lane.species = species;
    lane.dir = this.flipDir();
    const [lo, hi] = info.speed;
    lane.speed = (lo + (hi - lo) * rng.next()) * (0.82 + 0.5 * d);
    if (lane.row < 9) lane.speed = lo * 0.85;

    const size = rng.int(...info.cluster);
    const span = (size - 1) * info.spacing + info.half * 2;
    // Enough room for a car to slip through at this lane's speed.
    const minGap = 1.5 + lane.speed * 0.42 + (1 - d) * 1.1;
    const avgGap = minGap + rng.range(1, 2.4) + (1 - d) * 1.6;
    this.fillLoop(span, minGap, avgGap, (start) => {
      for (let i = 0; i < size; i++) {
        const id = i > 0 && info.followers ? info.followers : species;
        const back = info.half + i * info.spacing;
        lane.movers.push({
          x0: start + (lane.dir === 1 ? span - back : back),
          half: SPECIES[id].half, species: id, tint: rng.next(),
        });
      }
    });
    this.scatterCorn(lane, 0.32, () => true);
  }

  /** Spreads groups of `span` around the loop with random gaps, none below `minGap`. */
  private fillLoop(span: number, minGap: number, avgGap: number, put: (start: number) => void) {
    const { rng } = this;
    const groups = Math.max(2, Math.floor(LOOP / (span + avgGap)));
    const slack = LOOP - groups * (span + minGap);
    const weights = Array.from({ length: groups }, () => rng.range(0.3, 1));
    const total = weights.reduce((a, b) => a + b, 0);
    let x = rng.range(0, LOOP);
    for (const w of weights) {
      put(x);
      x += span + minGap + (slack * w) / total;
    }
  }

  private buildHerd(lane: Lane) {
    const { rng } = this;
    const species = BIOMES[lane.biome].herd;
    lane.species = species;
    lane.dir = this.flipDir();
    lane.speed = rng.range(...SPECIES.bull.speed);
    lane.herdTimer = rng.range(0.5, 4);
    const size = rng.int(5, 8);
    for (let i = 0; i < size; i++) {
      lane.movers.push({ x0: i * 1.75, half: SPECIES[species].half, species, tint: rng.next() });
    }
    this.scatterCorn(lane, 0.3, () => true);
  }

  private buildRiver(lane: Lane) {
    const { rng } = this;
    const d = difficulty(lane.row);
    // Neighbouring currents always run against each other, otherwise rafts can stay out of reach.
    this.lastDir = -this.lastDir as 1 | -1;
    lane.dir = this.lastDir;
    lane.speed = rng.range(0.8, 1.5) * (0.9 + 0.7 * d);
    const len = rng.chance(0.25 + 0.4 * d) ? 2 : rng.int(3, 4);
    this.fillLoop(len, 1.1, rng.range(1.6, 2.5) + d * 0.6, (start) => {
      lane.movers.push({ x0: start + len / 2, half: len / 2, species: 'chicken', tint: rng.next() });
    });
    // A raft delivers the car anywhere, so the route can restart from the middle.
    this.path = 0;
  }

  private buildPads(lane: Lane) {
    const { rng } = this;
    const open = this.sinceField === 0 ? new Set([this.path]) : this.shiftPath(2);
    for (const col of open) lane.pads.add(col);
    for (let col = -EDGE; col <= EDGE; col++) if (rng.chance(0.34)) lane.pads.add(col);
    this.scatterCorn(lane, 0.45, (col) => lane.pads.has(col));
  }
}
