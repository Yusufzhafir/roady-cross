import { describe, expect, it } from 'vitest';
import { planMove } from './bot';
import { EDGE, LaneGenerator } from '../src/sim/lanes';
import { HONK_FREEZE, Sim } from '../src/sim/sim';

function drive(sim: Sim, rows: number, seconds: number) {
  const dt = 1 / 60;
  for (let t = 0; t < seconds && sim.alive && sim.maxRow < rows; t += dt) {
    if (!sim.busy) {
      const dir = planMove(sim);
      if (dir) sim.input(dir);
    }
    sim.step(dt);
  }
  return sim;
}

describe('field', () => {
  it('is identical for the same seed', () => {
    const a = new LaneGenerator(99);
    const b = new LaneGenerator(99);
    for (let i = 0; i < 300; i++) expect(a.next()).toEqual(b.next());
  });

  it('always leaves a walkable route through static lanes', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const gen = new LaneGenerator(seed);
      let reach = new Set([0]);
      let afterRiver = false;
      for (let i = 0; i < 300; i++) {
        const lane = gen.next();
        if (lane.row < 0) continue;
        const all = Array.from({ length: EDGE * 2 + 1 }, (_, c) => c - EDGE);
        const open = (c: number) => !lane.blocked.has(c) && (lane.kind !== 'pads' || lane.pads.has(c));
        if (lane.kind === 'river') {
          reach = new Set(all);
          afterRiver = true;
          continue;
        }
        if (afterRiver && lane.kind === 'field') expect(lane.blocked.size).toBe(0);
        afterRiver = false;
        const next = new Set(all.filter((c) => reach.has(c) && open(c)));
        if (lane.kind !== 'pads') {
          for (const c of [...next]) for (const s of [-1, 1]) for (let x = c + s; Math.abs(x) <= EDGE && open(x); x += s) next.add(x);
        }
        expect(next.size, `seed ${seed} row ${lane.row}`).toBeGreaterThan(0);
        reach = next;
      }
    }
  });
});

describe('a run', () => {
  it('can be driven a long way by a careful driver', () => {
    const scores: number[] = [];
    for (let seed = 1; seed <= 12; seed++) scores.push(drive(new Sim(seed), 220, 400).maxRow);
    console.log('bot distances', scores.join(' '));
    const sorted = [...scores].sort((a, b) => a - b);
    expect(sorted[6]).toBe(220);
    // The driver is not perfect, but nearly every field has to be drivable.
    expect(scores.filter((s) => s >= 60).length).toBeGreaterThanOrEqual(10);
  }, 120_000);

  it('resumes on the same field with pickups still collected', () => {
    const sim = drive(new Sim(5), 60, 200);
    const copy = Sim.resume(JSON.parse(JSON.stringify(sim.snapshot())));
    expect(copy.maxRow).toBe(sim.maxRow);
    expect(copy.lane(copy.player.row)!.kind).toBe('field');
    expect(copy.lane(copy.player.row)!.blocked.has(copy.player.x)).toBe(false);
    for (const [row, lane] of copy.lanes) {
      const original = sim.lane(row);
      if (!original) continue;
      expect(lane.kind).toBe(original.kind);
      expect([...lane.corn]).toEqual([...original.corn]);
    }
  });

  it('ends when the car sits in a trail', () => {
    const sim = new Sim(3);
    for (let i = 0; i < 3; i++) {
      sim.lane(i + 1)!.blocked.clear();
      sim.input('up');
      sim.step(0.2);
    }
    expect(Math.round(sim.player.row)).toBe(3);
    for (let i = 0; i < 400 && sim.alive; i++) sim.step(0.05);
    expect(sim.alive).toBe(false);
  });

  it('honking freezes nearby animals, then they move on', () => {
    const sim = new Sim(3);
    expect(sim.honk()).toBe(true);
    expect(sim.honk()).toBe(false);
    const lane = sim.lane(3)!;
    const { offset } = lane;
    sim.step(0.25);
    expect(lane.offset).toBe(offset);
    for (let t = 0; t < HONK_FREEZE + 2; t += 0.25) sim.step(0.25);
    expect(lane.offset).toBeGreaterThan(offset);
  });

  it('a spare tyre saves the car once', () => {
    const sim = new Sim(3);
    sim.spare = true;
    sim.started = true;
    for (let i = 0; i < 400 && sim.spare; i++) sim.step(0.05);
    expect(sim.alive).toBe(true);
    for (let i = 0; i < 400 && sim.alive; i++) sim.step(0.05);
    expect(sim.alive).toBe(false);
  });
});
