import { EDGE, advanceLane, moverX, type Lane } from '../src/sim/lanes';
import { HOP_TIME, type Dir, type Sim } from '../src/sim/sim';

const STEPS = 22;
const SIGHT = 9;

interface Node {
  row: number;
  /** Column on solid ground, or mover index * 10 + slot on a raft. */
  spot: number;
  first: Dir | null;
  /** Rows summed over time, so equal plans favour moving now over moving later. */
  gain: number;
}

/**
 * Plans a few seconds ahead with a breadth-first search over (time, place).
 * Proves in tests that the field can be crossed, and playtests the real game in the browser.
 */
export function planMove(sim: Sim): Dir | null {
  const here = Math.round(sim.player.row);
  const future = new Map<number, Lane[]>();
  for (let row = here - 1; row <= here + SIGHT; row++) {
    const lane = sim.lane(row);
    if (!lane) continue;
    // Two samples per hop: halfway across and touchdown.
    const copy: Lane = { ...lane };
    const samples = [{ ...copy }];
    for (let i = 0; i < STEPS * 2 + 4; i++) {
      for (let k = 0; k < 4; k++) advanceLane(copy, HOP_TIME / 8);
      samples.push({ ...copy });
    }
    future.set(row, samples);
  }

  const at = (row: number, half: number) => future.get(row)?.[half];
  const clear = (row: number, x: number, half: number): boolean => {
    const lane = at(row, half);
    if (!lane) return false;
    if (lane.kind !== 'trail' && lane.kind !== 'herd') return true;
    if (lane.kind === 'herd' && lane.herdPhase === 'wait') return true;
    if (lane.kind === 'herd' && lane.herdPhase === 'warn') return lane.herdTimer > 0.3;
    const margin = 0.46 + (lane.speed * 1.6 * HOP_TIME) / 4;
    return lane.movers.every((m) => Math.abs(x - moverX(lane, m)) > m.half + margin);
  };
  const xOf = (row: number, spot: number, half: number): number => {
    const lane = at(row, half)!;
    if (lane.kind !== 'river') return spot;
    const m = lane.movers[Math.floor(spot / 10)];
    return moverX(lane, m) - m.half + 0.5 + (spot % 10);
  };
  const landing = (row: number, x: number, half: number): number | null => {
    const lane = at(row, half);
    if (!lane) return null;
    if (lane.kind === 'river') {
      for (let i = 0; i < lane.movers.length; i++) {
        const m = lane.movers[i];
        const mx = moverX(lane, m);
        if (Math.abs(x - mx) > m.half + 0.25) continue;
        const slot = Math.max(0, Math.min(m.half * 2 - 1, Math.floor(x - (mx - m.half))));
        return i * 10 + slot;
      }
      return null;
    }
    const col = Math.round(x);
    if (Math.abs(col) > EDGE || lane.blocked.has(col)) return null;
    if (lane.kind === 'pads' && !lane.pads.has(col)) return null;
    return col;
  };

  const { raft } = sim.player;
  const start = raft ? raft.lane.movers.indexOf(raft.mover) * 10 + raft.slot : Math.round(sim.player.x);
  let layer: Node[] = [{ row: here, spot: start, first: null, gain: 0 }];
  for (let step = 0; step < STEPS && layer.length; step++) {
    const nextLayer = new Map<string, Node>();
    for (const node of layer) {
      const now = step * 2;
      for (const dir of ['up', null, 'left', 'right', 'down'] as const) {
        const row = node.row + (dir === 'up' ? 1 : dir === 'down' ? -1 : 0);
        const dx = dir === 'left' ? -1 : dir === 'right' ? 1 : 0;
        if (row > here + SIGHT - 1 || row < here - 1) continue;
        const x = xOf(node.row, node.spot, now);
        let spot: number | null;
        if (dir === null) spot = node.spot;
        else if (dx && at(node.row, now)!.kind === 'river') {
          const slot = (node.spot % 10) + dx;
          const m = at(node.row, now)!.movers[Math.floor(node.spot / 10)];
          spot = slot >= 0 && slot < m.half * 2 ? node.spot + dx : null;
        } else spot = landing(row, x + dx, now + 2);
        if (spot === null) continue;
        const tx = xOf(row, spot, now + 2);
        if (Math.abs(tx) > EDGE + 0.6) continue;
        if (!clear(node.row, x, now) || !clear(row, (x + tx) / 2, now + 1) || !clear(row, tx, now + 2)) continue;
        if (row !== node.row && !clear(node.row, x, now + 1)) continue;
        const key = `${row}:${spot}`;
        const gain = node.gain + row;
        if ((nextLayer.get(key)?.gain ?? -Infinity) >= gain) continue;
        nextLayer.set(key, { row, spot, first: step === 0 ? dir : node.first, gain });
      }
    }
    if (nextLayer.size === 0) break;
    layer = [...nextLayer.values()];
  }
  return layer.reduce((a, b) => (b.row > a.row || (b.row === a.row && b.gain > a.gain) ? b : a)).first;
}
