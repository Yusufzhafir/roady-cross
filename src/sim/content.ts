export type Gait = 'steady' | 'stopgo' | 'hop' | 'waddle';

export interface Species {
  /** Used in the incident report: "You were hit by a chicken". */
  name: string;
  plural: string;
  /** Half the body length along the direction of travel, in tiles. */
  half: number;
  speed: [number, number];
  gait: Gait;
  /** Animals per cluster and the spacing between them. */
  cluster: [number, number];
  spacing: number;
  /** Ignores the horn. */
  stubborn?: boolean;
  /** Leads a cluster with a different model, like a duck and her ducklings. */
  followers?: SpeciesId;
  /** Where the sunglasses go: height and forward offset. */
  face: [number, number];
  voice: 'cluck' | 'quack' | 'oink' | 'baa' | 'moo' | 'honk' | 'neigh' | 'squeak' | 'growl' | 'gobble' | 'warble';
}

export type SpeciesId =
  | 'chicken' | 'duck' | 'duckling' | 'pig' | 'sheep' | 'cow' | 'goose' | 'rabbit' | 'horse' | 'bull'
  | 'turkey' | 'fox' | 'deer' | 'penguin' | 'bear' | 'reindeer' | 'camel' | 'ostrich' | 'armadillo'
  | 'alien' | 'spacecow';

export const SPECIES: Record<SpeciesId, Species> = {
  chicken: { name: 'chicken', plural: 'chickens', half: 0.3, speed: [1.3, 2], gait: 'stopgo', cluster: [1, 2], spacing: 1, face: [0.62, 0.3], voice: 'cluck' },
  duck: { name: 'duck', plural: 'ducks', half: 0.28, speed: [1.2, 1.8], gait: 'waddle', cluster: [4, 5], spacing: 0.72, followers: 'duckling', face: [0.56, 0.3], voice: 'quack' },
  duckling: { name: 'duckling', plural: 'ducklings', half: 0.18, speed: [1.2, 1.8], gait: 'waddle', cluster: [1, 1], spacing: 1, face: [0.3, 0.16], voice: 'quack' },
  pig: { name: 'pig', plural: 'pigs', half: 0.42, speed: [2.2, 3.2], gait: 'steady', cluster: [1, 3], spacing: 1.15, face: [0.5, 0.5], voice: 'oink' },
  sheep: { name: 'sheep', plural: 'sheep', half: 0.45, speed: [1.4, 2.1], gait: 'steady', cluster: [2, 3], spacing: 1.15, face: [0.7, 0.55], voice: 'baa' },
  cow: { name: 'cow', plural: 'cows', half: 0.8, speed: [1, 1.7], gait: 'steady', cluster: [1, 1], spacing: 2, face: [0.98, 0.95], voice: 'moo' },
  goose: { name: 'goose', plural: 'geese', half: 0.32, speed: [2.4, 3.2], gait: 'steady', cluster: [1, 2], spacing: 1.1, stubborn: true, face: [0.86, 0.4], voice: 'honk' },
  rabbit: { name: 'rabbit', plural: 'rabbits', half: 0.27, speed: [2, 2.8], gait: 'hop', cluster: [1, 2], spacing: 1.2, face: [0.46, 0.32], voice: 'squeak' },
  horse: { name: 'horse', plural: 'horses', half: 0.72, speed: [3.4, 4.6], gait: 'steady', cluster: [1, 1], spacing: 2, face: [1.28, 0.85], voice: 'neigh' },
  bull: { name: 'stampede', plural: 'bulls', half: 0.8, speed: [19, 22], gait: 'steady', cluster: [1, 1], spacing: 2, stubborn: true, face: [0.92, 1], voice: 'moo' },
  turkey: { name: 'turkey', plural: 'turkeys', half: 0.34, speed: [1.6, 2.4], gait: 'stopgo', cluster: [1, 2], spacing: 1.15, face: [0.72, 0.36], voice: 'gobble' },
  fox: { name: 'fox', plural: 'foxes', half: 0.5, speed: [3.2, 4.2], gait: 'steady', cluster: [1, 1], spacing: 1.4, face: [0.55, 0.5], voice: 'squeak' },
  deer: { name: 'deer', plural: 'deer', half: 0.6, speed: [2.4, 3.4], gait: 'hop', cluster: [1, 1], spacing: 1.6, face: [1.12, 0.62], voice: 'neigh' },
  penguin: { name: 'penguin', plural: 'penguins', half: 0.26, speed: [1.2, 1.9], gait: 'waddle', cluster: [2, 4], spacing: 0.8, face: [0.66, 0.24], voice: 'honk' },
  bear: { name: 'polar bear', plural: 'polar bears', half: 0.85, speed: [1.2, 1.9], gait: 'steady', cluster: [1, 1], spacing: 2, face: [0.88, 1], voice: 'growl' },
  reindeer: { name: 'reindeer herd', plural: 'reindeer', half: 0.7, speed: [19, 22], gait: 'steady', cluster: [1, 1], spacing: 1.8, stubborn: true, face: [1.16, 0.75], voice: 'neigh' },
  camel: { name: 'camel', plural: 'camels', half: 0.8, speed: [1.2, 2], gait: 'steady', cluster: [1, 1], spacing: 2.1, face: [1.42, 1], voice: 'growl' },
  ostrich: { name: 'ostrich', plural: 'ostriches', half: 0.4, speed: [4, 5.2], gait: 'steady', cluster: [1, 1], spacing: 1.3, face: [1.36, 0.42], voice: 'honk' },
  armadillo: { name: 'armadillo', plural: 'armadillos', half: 0.3, speed: [2.6, 3.6], gait: 'stopgo', cluster: [1, 2], spacing: 1.1, face: [0.34, 0.42], voice: 'squeak' },
  alien: { name: 'space chicken', plural: 'space chickens', half: 0.3, speed: [1.8, 2.7], gait: 'hop', cluster: [1, 3], spacing: 1, face: [0.62, 0.3], voice: 'warble' },
  spacecow: { name: 'space cow', plural: 'space cows', half: 0.8, speed: [1.4, 2.2], gait: 'steady', cluster: [1, 1], spacing: 2.1, face: [0.98, 0.95], voice: 'moo' },
};

export type PropId =
  | 'tree' | 'bush' | 'hay' | 'rock' | 'fence' | 'autumntree' | 'pumpkin' | 'scarecrow' | 'stump'
  | 'pine' | 'snowman' | 'icerock' | 'cactus' | 'redrock' | 'skull' | 'crater' | 'moonrock' | 'lander' | 'moonflag';

export interface Biome {
  id: string;
  name: string;
  tagline: string;
  /** Slowest and most common first; faster ones join as the run gets harder. */
  animals: [SpeciesId, number][];
  herd: SpeciesId;
  props: [PropId, number][];
  raft: 'log' | 'floe' | 'cookie';
  pad: 'lily' | 'floepad' | 'cookiepad';
}

export const BIOMES: Biome[] = [
  {
    id: 'farm', name: 'Clover Farm', tagline: 'Drivers yield to poultry',
    animals: [['chicken', 5], ['duck', 3], ['sheep', 3], ['pig', 3], ['cow', 3], ['goose', 2], ['rabbit', 2], ['horse', 1.5]],
    herd: 'bull', props: [['tree', 5], ['bush', 3], ['hay', 2], ['rock', 1.5], ['fence', 1]], raft: 'log', pad: 'lily',
  },
  {
    id: 'autumn', name: 'Pumpkin Hollow', tagline: 'Population: mostly turkeys',
    animals: [['turkey', 5], ['deer', 3], ['fox', 2.5], ['rabbit', 2], ['pig', 2], ['goose', 2], ['chicken', 1]],
    herd: 'bull', props: [['autumntree', 5], ['pumpkin', 4], ['stump', 2], ['scarecrow', 0.8], ['hay', 1.5]], raft: 'log', pad: 'lily',
  },
  {
    id: 'snow', name: 'Frostbite Flats', tagline: 'Penguins have right of way',
    animals: [['penguin', 5], ['bear', 3], ['fox', 2], ['rabbit', 3], ['goose', 2]],
    herd: 'reindeer', props: [['pine', 6], ['icerock', 3], ['snowman', 1], ['stump', 1]], raft: 'floe', pad: 'floepad',
  },
  {
    id: 'desert', name: 'Dusty Gulch', tagline: 'Next petrol: 900 camels',
    animals: [['armadillo', 4], ['camel', 4], ['ostrich', 3], ['horse', 2], ['chicken', 2]],
    herd: 'bull', props: [['cactus', 6], ['redrock', 4], ['skull', 1]], raft: 'log', pad: 'lily',
  },
  {
    id: 'moon', name: 'The Moo-n', tagline: 'One small hop for a car',
    animals: [['alien', 5], ['spacecow', 4], ['sheep', 1.5], ['goose', 1.5], ['ostrich', 1]],
    herd: 'spacecow', props: [['moonrock', 5], ['crater', 3], ['lander', 0.7], ['moonflag', 0.8]], raft: 'cookie', pad: 'cookiepad',
  },
];

export const BIOME_LENGTH = 40;

export function biomeIndexAt(row: number): number {
  return Math.floor(Math.max(0, row) / BIOME_LENGTH) % BIOMES.length;
}
