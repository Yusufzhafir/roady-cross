import type { BufferGeometry } from 'three';
import { buildAnimals } from './animals';
import type { Finish } from './batch';
import { buildProps } from './props';
import { Shape } from './shape';
import { VEHICLES } from './vehicles';

export type ModelMap = Map<string, { geometry: BufferGeometry; finish: Finish }>;

export function buildModels(): ModelMap {
  const models: ModelMap = new Map();
  const add = (name: string, shape: Shape, finish: Finish = 'lit') => models.set(name, { geometry: shape.build(), finish });
  for (const [name, shape] of Object.entries(buildAnimals())) add(name, shape);
  for (const [name, shape] of Object.entries(buildProps())) add(name, shape);
  for (const v of VEHICLES) add(`car:${v.id}`, v.build());

  const flat = (build: (s: Shape) => void) => {
    const s = new Shape();
    build(s);
    return s;
  };
  add('glowcube', flat((s) => s.box(0, -0.5, 0, 1, 1, 1, 0xffffff, 0.12)), 'glow');
  add('lamp', flat((s) => s.ball(0, 0, 0, 0.1, 0xffffff)), 'glow');
  add('bang', flat((s) => s.box(0, 0.16, 0, 0.12, 0.32, 0.12, 0xffffff, 0.03).box(0, 0, 0, 0.12, 0.11, 0.12, 0xffffff, 0.03)), 'glow');
  add('shadow', flat((s) => s.cylinder(0, 0, 0, 0.5, 0.01, 0x101018, 28)), 'ghost');
  add('ring', flat((s) => s.lathe(0, 0, 0, [[0.86, 0], [1, 0], [1, 0.05], [0.86, 0.05], [0.86, 0]], 0xffffff, 40)), 'ghost');
  add('beam', buildProps().cone, 'ghost');
  add('ray', flat((s) => s.box(0, 0, 0, 0.5, 6, 0.02, 0xffffff, 0)), 'ghost');
  return models;
}
