export const STAT_IDS = [
  'rows', 'corn', 'honks', 'startled', 'close', 'trails', 'rafts', 'herds', 'nitro', 'spares', 'runs', 'hatches', 'biomes', 'crashes',
] as const;
export type StatId = (typeof STAT_IDS)[number];
export type Stats = Record<StatId, number>;

export function noStats(): Stats {
  return Object.fromEntries(STAT_IDS.map((id) => [id, 0])) as Stats;
}

interface MissionKind {
  id: string;
  stat: StatId;
  /** `run`: in a single drive. `total`: adds up across drives. */
  span: 'run' | 'total';
  goals: number[];
  text: (n: number) => string;
}

const one = (n: number, single: string, plural: string) => (n === 1 ? single : plural.replace('#', String(n)));

export const MISSIONS: MissionKind[] = [
  { id: 'reach', stat: 'rows', span: 'run', goals: [15, 30, 45, 65, 90, 120], text: (n) => `Reach ${n} in one drive` },
  { id: 'distance', stat: 'rows', span: 'total', goals: [60, 150, 300, 600], text: (n) => `Drive ${n} rows in total` },
  { id: 'corn', stat: 'corn', span: 'total', goals: [10, 25, 50, 90], text: (n) => `Pick up ${n} corn` },
  { id: 'cornrun', stat: 'corn', span: 'run', goals: [5, 10, 16], text: (n) => `Pick up ${n} corn in one drive` },
  { id: 'startle', stat: 'startled', span: 'total', goals: [15, 40, 90], text: (n) => `Startle ${n} animals with your horn` },
  { id: 'close', stat: 'close', span: 'total', goals: [2, 6, 14], text: (n) => `Survive ${n} close calls` },
  { id: 'closerun', stat: 'close', span: 'run', goals: [2, 4], text: (n) => `Survive ${n} close calls in one drive` },
  { id: 'rafts', stat: 'rafts', span: 'total', goals: [3, 10, 25], text: (n) => `Hitch ${n} raft rides` },
  { id: 'herds', stat: 'herds', span: 'total', goals: [1, 4, 10], text: (n) => one(n, 'Cross a stampede lane', 'Cross # stampede lanes') },
  { id: 'trails', stat: 'trails', span: 'total', goals: [20, 60, 140], text: (n) => `Cross ${n} animal trails` },
  { id: 'nitro', stat: 'nitro', span: 'total', goals: [1, 3], text: (n) => one(n, 'Find a nitro bottle', 'Find # nitro bottles') },
  { id: 'biomes', stat: 'biomes', span: 'run', goals: [1, 2, 3], text: (n) => ['Reach Pumpkin Hollow', 'Reach Frostbite Flats', 'Reach Dusty Gulch'][n - 1] },
];

export interface ActiveMission {
  id: string;
  goal: number;
  progress: number;
  reward: number;
}

export function missionText(m: ActiveMission): string {
  return MISSIONS.find((k) => k.id === m.id)!.text(m.goal);
}

const RANKS = ['Learner', 'Sunday Driver', 'Farmhand', 'Road Regular', 'Trail Boss', 'Barn Racer', 'Stampede Scholar', 'Hen Whisperer', 'Honk Laureate', 'King of the Road'];

/** Every three missions is a rank, and every rank comes with a free egg. */
export const MISSIONS_PER_RANK = 3;

export function rankName(done: number): string {
  return RANKS[Math.min(RANKS.length - 1, Math.floor(done / MISSIONS_PER_RANK))];
}

/** Tops the list up to three, each a different kind, with goals that grow with experience. */
export function refillMissions(active: ActiveMission[], done: number, best: number, random = Math.random): ActiveMission[] {
  const out = [...active];
  // The first three teach the basics, always in the same order.
  const starters: [string, number][] = [['reach', 15], ['startle', 15], ['corn', 10]];
  for (const [id, goal] of starters.slice(done)) {
    if (done < 3 && out.length < 3 && !out.some((m) => m.id === id)) out.push(make(id, goal));
  }
  while (out.length < 3) {
    const options = MISSIONS.filter((k) => !out.some((m) => m.id === k.id));
    const kind = options[Math.floor(random() * options.length)];
    let step = Math.min(kind.goals.length - 1, Math.floor(done / 5 + random() * 1.5));
    if (kind.id === 'reach') while (step > 0 && kind.goals[step] > Math.max(30, best * 1.15)) step--;
    if (kind.id === 'biomes') while (step > 0 && (step + 1) * 40 > Math.max(40, best * 1.2)) step--;
    out.push(make(kind.id, kind.goals[step]));
  }
  return out;
}

function make(id: string, goal: number): ActiveMission {
  const kind = MISSIONS.find((k) => k.id === id)!;
  const step = Math.max(0, kind.goals.indexOf(goal));
  return { id, goal, progress: 0, reward: 20 + step * 10 };
}

/** Applies what happened since the last call. Returns missions completed by it. */
export function advanceMissions(active: ActiveMission[], run: Stats, delta: Stats): ActiveMission[] {
  const finished: ActiveMission[] = [];
  for (const m of active) {
    if (m.progress >= m.goal) continue;
    const kind = MISSIONS.find((k) => k.id === m.id)!;
    m.progress = Math.min(m.goal, kind.span === 'run' ? Math.max(m.progress, run[kind.stat]) : m.progress + delta[kind.stat]);
    if (m.progress >= m.goal) finished.push(m);
  }
  return finished;
}
