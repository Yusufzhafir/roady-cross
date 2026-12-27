import { Shape } from './shape';

export type HornId =
  | 'beep' | 'taxi' | 'siren' | 'truck' | 'jingle' | 'bus' | 'putt' | 'air' | 'race' | 'mariachi' | 'squeak'
  | 'bubbles' | 'boing' | 'quack' | 'ding' | 'cluck' | 'bells' | 'warble' | 'whistle' | 'rooster';
export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';

export interface Vehicle {
  id: string;
  name: string;
  blurb: string;
  rarity: Rarity;
  horn: HornId;
  /** Colour of the puffs it leaves behind. */
  puff: number;
  hover?: boolean;
  build(): Shape;
}

const GLASS = 0x9bd4f5;
const DARK = 0x2b2830;
const TYRE = 0x2b2830;
const CHROME = 0xe6eaf2;
const LAMP = 0xfff3b0;
const TAIL = 0xff4d4d;

function wheels(s: Shape, r = 0.15, x = 0.33, z = 0.27, w = 0.13, hub = CHROME) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    s.cylinder(sx * x - w / 2, r, sz * z, r, w, TYRE, 14, 'x');
    s.cylinder(sx * x - w / 2 - 0.008, r, sz * z, r * 0.55, w + 0.016, hub, 10, 'x');
  }
  return s;
}

function lamps(s: Shape, y: number, front: number, back: number, x = 0.24, size = 0.11) {
  for (const sx of [-1, 1]) {
    s.box(sx * x, y, front, size, size * 0.8, 0.04, LAMP, 0.015);
    s.box(sx * x, y, back, size, size * 0.7, 0.04, TAIL, 0.015);
  }
  return s;
}

function car(body: number, roof: number, trim = CHROME): Shape {
  const s = wheels(new Shape());
  s.box(0, 0.12, 0, 0.68, 0.26, 0.94, body, 0.07);
  s.box(0, 0.36, 0.06, 0.58, 0.26, 0.54, GLASS, 0.07);
  s.box(0, 0.58, 0.07, 0.56, 0.06, 0.48, roof, 0.03);
  for (const x of [-0.27, 0.27]) for (const z of [-0.15, 0.09, 0.29]) s.box(x, 0.36, z, 0.05, 0.25, 0.05, roof, 0.01);
  s.box(0, 0.11, -0.47, 0.6, 0.09, 0.07, trim, 0.025).box(0, 0.11, 0.47, 0.6, 0.09, 0.07, trim, 0.025);
  for (const x of [-0.37, 0.37]) s.box(x, 0.38, -0.17, 0.09, 0.08, 0.06, body, 0.02);
  return lamps(s, 0.24, -0.475, 0.475);
}

function van(body: number, stripe: number, h = 0.62): Shape {
  const s = wheels(new Shape());
  s.box(0, 0.12, 0.1, 0.7, h, 0.76, body, 0.06);
  s.box(0, 0.12, -0.32, 0.68, h * 0.8, 0.28, body, 0.07);
  s.box(0, 0.38, -0.44, 0.58, h * 0.38, 0.06, GLASS, 0.02);
  for (const x of [-0.335, 0.335]) s.box(x, 0.38, -0.31, 0.04, h * 0.36, 0.17, GLASS, 0.015);
  s.box(0, 0.25, 0.1, 0.715, 0.1, 0.72, stripe, 0.02);
  s.box(0, 0.1, -0.47, 0.62, 0.09, 0.06, CHROME, 0.02);
  return lamps(s, 0.24, -0.475, 0.49);
}

function lightbar(s: Shape, y: number, z: number, a: number, b: number) {
  return s.box(0, y, z, 0.4, 0.05, 0.13, DARK, 0.015).box(-0.11, y + 0.03, z, 0.16, 0.08, 0.11, a, 0.025).box(0.11, y + 0.03, z, 0.16, 0.08, 0.11, b, 0.025);
}

export const VEHICLES: Vehicle[] = [
  {
    id: 'red', name: 'Little Red', blurb: 'One owner. Several chickens.', rarity: 'common', horn: 'beep', puff: 0xffffff,
    build: () => car(0xf0433a, 0xfff6e5).box(0, 0.385, -0.33, 0.16, 0.012, 0.26, 0xfff6e5, 0.004).box(0, 0.64, 0.16, 0.42, 0.06, 0.2, 0x8a5a2b, 0.02).box(0.02, 0.69, 0.16, 0.3, 0.13, 0.17, 0x2a9d8f, 0.03),
  },
  {
    id: 'taxi', name: 'Fare Enough', blurb: 'The meter is running. So are the sheep.', rarity: 'common', horn: 'taxi', puff: 0xffe08a,
    build: () => {
      const s = car(0xffc300, 0xffc300).box(0, 0.64, 0.05, 0.28, 0.12, 0.13, 0xffffff, 0.03).box(0, 0.67, 0.05, 0.2, 0.06, 0.14, DARK, 0.01);
      for (let i = 0; i < 7; i++) for (const x of [-0.342, 0.342]) s.box(x, i % 2 ? 0.2 : 0.25, -0.3 + i * 0.1, 0.012, 0.05, 0.1, DARK, 0.002);
      return s;
    },
  },
  {
    id: 'police', name: 'Cluck Patrol', blurb: 'Pulling over poultry since dawn.', rarity: 'common', horn: 'siren', puff: 0x9ec9ff,
    build: () => lightbar(car(0x27304d, 0xffffff), 0.63, 0.04, 0xff3b3b, 0x3b82ff).box(-0.343, 0.17, 0.02, 0.012, 0.18, 0.4, 0xffffff, 0.003).box(0.343, 0.17, 0.02, 0.012, 0.18, 0.4, 0xffffff, 0.003),
  },
  {
    id: 'pickup', name: 'Hay There', blurb: 'Delivers straw. Takes no advice.', rarity: 'common', horn: 'truck', puff: 0xe9c46a,
    build: () => {
      const s = lamps(wheels(new Shape(), 0.17, 0.34, 0.29), 0.27, -0.485, 0.485);
      s.box(0, 0.14, 0, 0.7, 0.22, 0.96, 0x3a86c8, 0.05).box(0, 0.34, -0.12, 0.6, 0.27, 0.34, GLASS, 0.05).box(0, 0.58, -0.11, 0.6, 0.06, 0.36, 0x3a86c8, 0.03);
      s.box(-0.32, 0.34, 0.27, 0.06, 0.12, 0.42, 0x3a86c8, 0.02).box(0.32, 0.34, 0.27, 0.06, 0.12, 0.42, 0x3a86c8, 0.02).box(0, 0.34, 0.46, 0.68, 0.12, 0.05, 0x3a86c8, 0.02);
      return s.box(-0.06, 0.34, 0.27, 0.44, 0.24, 0.3, 0xe9c46a, 0.04).box(0.06, 0.56, 0.25, 0.32, 0.18, 0.26, 0xf4d580, 0.04).box(0, 0.12, -0.48, 0.62, 0.1, 0.06, CHROME, 0.02);
    },
  },
  {
    id: 'bus', name: 'Late Slip', blurb: 'The ducklings ride free.', rarity: 'common', horn: 'bus', puff: 0xffd166,
    build: () => {
      const s = lamps(wheels(new Shape(), 0.16, 0.33, 0.28), 0.27, -0.5, 0.5);
      s.box(0, 0.13, 0.05, 0.7, 0.66, 0.88, 0xffb703, 0.06).box(0, 0.13, -0.42, 0.62, 0.28, 0.16, 0xffb703, 0.05).box(0, 0.27, 0.05, 0.715, 0.045, 0.85, DARK, 0.008);
      for (let i = 0; i < 4; i++) for (const x of [-0.345, 0.345]) s.box(x, 0.48, -0.24 + i * 0.19, 0.03, 0.18, 0.14, GLASS, 0.012);
      return s.box(0, 0.47, -0.39, 0.56, 0.22, 0.03, GLASS, 0.012).box(-0.41, 0.38, -0.1, 0.12, 0.14, 0.03, 0xe5383b, 0.02).box(0, 0.79, 0.05, 0.5, 0.03, 0.6, 0xffffff, 0.01);
    },
  },
  {
    id: 'ambulance', name: 'Wambulance', blurb: 'For drivers with hurt feelings.', rarity: 'common', horn: 'siren', puff: 0xffffff,
    build: () => {
      const s = lightbar(van(0xffffff, 0xe5383b), 0.74, -0.1, 0xff3b3b, 0xff3b3b);
      const heart: [number, number, number][] = [[0.4, 0, 0.06], [0.45, 0, 0.16], [0.5, 0, 0.26], [0.55, 0, 0.26], [0.6, -0.075, 0.11], [0.6, 0.075, 0.11]];
      for (const x of [-0.355, 0.355]) for (const [y, z, d] of heart) s.box(x, y, 0.16 + z, 0.014, 0.051, d, 0xe5383b, 0.001);
      return s;
    },
  },
  {
    id: 'tractor', name: 'Old MacDiesel', blurb: 'E-I-E-I-Oh no.', rarity: 'rare', horn: 'putt', puff: 0x8d99ae,
    build: () => {
      const s = new Shape();
      for (const x of [-1, 1]) {
        s.cylinder(x * 0.33 - 0.09, 0.27, 0.22, 0.27, 0.18, TYRE, 14, 'x').cylinder(x * 0.33 - 0.098, 0.27, 0.22, 0.15, 0.196, 0xffd23f, 10, 'x');
        s.cylinder(x * 0.27 - 0.06, 0.14, -0.33, 0.14, 0.12, TYRE, 12, 'x').cylinder(x * 0.27 - 0.066, 0.14, -0.33, 0.075, 0.132, 0xffd23f, 8, 'x');
        s.box(x * 0.33, 0.52, 0.2, 0.22, 0.06, 0.42, 0x3a9d4a, 0.02);
      }
      s.box(0, 0.2, -0.18, 0.36, 0.3, 0.6, 0x3a9d4a, 0.05).box(0, 0.24, -0.485, 0.28, 0.2, 0.03, DARK, 0.01).box(0, 0.22, 0.26, 0.42, 0.24, 0.36, 0x3a9d4a, 0.04);
      for (const x of [-0.2, 0.2]) for (const z of [0.06, 0.42]) s.box(x, 0.45, z, 0.04, 0.42, 0.04, DARK, 0.008);
      return s.box(0, 0.86, 0.24, 0.54, 0.06, 0.5, 0x3a9d4a, 0.03).box(0, 0.45, 0.33, 0.3, 0.2, 0.08, DARK, 0.03).box(0.1, 0.48, -0.26, 0.06, 0.28, 0.06, DARK, 0.01).box(0.1, 0.74, -0.26, 0.08, 0.04, 0.08, CHROME, 0.01);
    },
  },
  {
    id: 'fire', name: 'Hot Wings', blurb: 'Extra spicy response times.', rarity: 'rare', horn: 'siren', puff: 0xffa94d,
    build: () => {
      const s = lightbar(van(0xd62828, 0xffffff, 0.56), 0.6, -0.32, 0x3b82ff, 0x3b82ff);
      s.box(-0.13, 0.72, 0.1, 0.05, 0.05, 0.86, CHROME, 0.01).box(0.13, 0.72, 0.1, 0.05, 0.05, 0.86, CHROME, 0.01);
      for (let i = 0; i < 6; i++) s.box(0, 0.725, -0.25 + i * 0.14, 0.24, 0.035, 0.04, CHROME, 0.008);
      return s.cylinder(-0.37, 0.5, 0.2, 0.1, 0.04, 0xffd23f, 10, 'x').cylinder(0.33, 0.5, 0.2, 0.1, 0.04, 0xffd23f, 10, 'x');
    },
  },
  {
    id: 'icecream', name: 'Mister Drippy', blurb: 'Brakes for sprinkles only.', rarity: 'rare', horn: 'jingle', puff: 0xff9ecb,
    build: () => {
      const s = van(0xfff6e5, 0xff8fb8, 0.54);
      s.box(0.355, 0.4, 0.14, 0.02, 0.2, 0.36, 0x7bdff2, 0.006).box(0.42, 0.6, 0.14, 0.16, 0.035, 0.42, 0xff8fb8, 0.01).box(-0.355, 0.4, 0.14, 0.02, 0.2, 0.36, 0x7bdff2, 0.006);
      s.lathe(0, 0.64, 0.12, [[0, 0], [0.1, 0], [0.17, 0.24], [0, 0.24]], 0xd9a05b, 10);
      return s.ball(0, 0.82, 0.12, 0.19, 0xff8fb8, 0.75).ball(0, 0.99, 0.12, 0.14, 0xfff6e5, 0.8).ball(0, 1.17, 0.12, 0.055, 0xe5383b);
    },
  },
  {
    id: 'race', name: 'Lap Dog', blurb: 'Zero to barnyard in 3.2 seconds.', rarity: 'rare', horn: 'race', puff: 0xced4da,
    build: () => {
      const s = wheels(new Shape(), 0.15, 0.36, 0.3, 0.16, 0xffd23f);
      s.box(0, 0.08, 0.05, 0.44, 0.18, 0.84, 0x1b998b, 0.05).box(0, 0.1, -0.4, 0.24, 0.12, 0.26, 0x1b998b, 0.04).box(0, 0.06, -0.5, 0.78, 0.05, 0.13, 0xffffff, 0.015);
      s.box(0, 0.24, 0.24, 0.26, 0.18, 0.36, 0x1b998b, 0.06).ball(0, 0.24, -0.02, 0.11, 0xffd23f).box(0, 0.33, -0.11, 0.15, 0.06, 0.05, DARK, 0.015);
      return s.box(-0.3, 0.24, 0.46, 0.04, 0.24, 0.14, DARK, 0.01).box(0.3, 0.24, 0.46, 0.04, 0.24, 0.14, DARK, 0.01).box(0, 0.44, 0.46, 0.76, 0.045, 0.18, 0xffffff, 0.015).cylinder(0, 0.261, -0.32, 0.085, 0.01, 0xffffff, 12);
    },
  },
  {
    id: 'taco', name: 'Wrap Battle', blurb: 'Street food. Emphasis on street.', rarity: 'rare', horn: 'mariachi', puff: 0xffd166,
    build: () => {
      const s = van(0x2ec4b6, 0xff9f1c, 0.54);
      s.box(0.355, 0.4, 0.14, 0.02, 0.2, 0.4, 0xffe8b8, 0.006).box(0.43, 0.6, 0.14, 0.18, 0.035, 0.46, 0xe71d36, 0.01).box(-0.355, 0.4, 0.14, 0.02, 0.2, 0.4, 0xffe8b8, 0.006);
      s.cylinder(-0.13, 0.78, 0.1, 0.25, 0.07, 0xf4b942, 14, 'x').cylinder(0.06, 0.78, 0.1, 0.25, 0.07, 0xf4b942, 14, 'x').cylinder(-0.07, 0.8, 0.1, 0.24, 0.14, 0x70c24a, 10, 'x');
      return s.ball(0, 0.98, -0.02, 0.07, 0xe71d36).ball(0, 1, 0.16, 0.07, 0xe71d36).box(0, 1.01, 0.06, 0.09, 0.05, 0.08, 0xffe066, 0.015);
    },
  },
  {
    id: 'monster', name: 'Big Regret', blurb: 'Compensating for a tiny horn.', rarity: 'rare', horn: 'squeak', puff: 0x8a5a2b,
    build: () => {
      const s = wheels(new Shape(), 0.25, 0.36, 0.3, 0.22, 0xb5f44a);
      s.box(0, 0.24, 0, 0.36, 0.1, 0.8, DARK, 0.03).box(0, 0.4, 0, 0.66, 0.22, 0.98, 0x7b2cbf, 0.06).box(0, 0.6, 0.03, 0.54, 0.24, 0.42, GLASS, 0.05).box(0, 0.82, 0.03, 0.54, 0.05, 0.4, 0x7b2cbf, 0.025);
      for (const x of [-0.336, 0.336]) s.box(x, 0.46, -0.3, 0.012, 0.09, 0.26, 0xb5f44a, 0.003).box(x, 0.49, -0.02, 0.012, 0.06, 0.32, 0xb5f44a, 0.003);
      for (const x of [-0.17, 0, 0.17]) s.box(x, 0.87, -0.12, 0.11, 0.09, 0.07, LAMP, 0.025);
      return lamps(s, 0.48, -0.495, 0.495);
    },
  },
  {
    id: 'cart', name: 'Aisle Be Back', blurb: 'One wobbly wheel. It is always that one.', rarity: 'rare', horn: 'ding', puff: 0xced4da,
    build: () => {
      const s = wheels(new Shape(), 0.08, 0.24, 0.3, 0.07, 0xe5383b);
      s.box(0, 0.16, 0, 0.5, 0.04, 0.74, CHROME, 0.01);
      for (const y of [0.3, 0.42, 0.54]) s.box(0, y, -0.4, 0.6, 0.03, 0.03, CHROME, 0.006).box(0, y, 0.34, 0.6, 0.03, 0.03, CHROME, 0.006).box(-0.3, y, -0.03, 0.03, 0.03, 0.76, CHROME, 0.006).box(0.3, y, -0.03, 0.03, 0.03, 0.76, CHROME, 0.006);
      for (let i = 0; i < 6; i++) for (const x of [-0.3, 0.3]) s.box(x, 0.18, -0.4 + i * 0.148, 0.03, 0.38, 0.03, CHROME, 0.006);
      for (const x of [-0.15, 0, 0.15]) s.box(x, 0.18, -0.4, 0.03, 0.38, 0.03, CHROME, 0.006).box(x, 0.18, 0.34, 0.03, 0.38, 0.03, CHROME, 0.006);
      s.box(0, 0.62, 0.46, 0.6, 0.06, 0.06, 0xe5383b, 0.02).box(-0.27, 0.52, 0.42, 0.03, 0.12, 0.12, CHROME, 0.006).box(0.27, 0.52, 0.42, 0.03, 0.12, 0.12, CHROME, 0.006);
      return s.box(-0.12, 0.2, -0.16, 0.24, 0.46, 0.18, 0xffb703, 0.03).box(0.13, 0.2, -0.1, 0.18, 0.38, 0.18, 0x3a86c8, 0.04).ball(0.1, 0.2, 0.18, 0.15, 0x70c24a).box(-0.13, 0.2, 0.16, 0.08, 0.6, 0.08, 0xe0a458, 0.03);
    },
  },
  {
    id: 'hotdog', name: 'Frankly Fast', blurb: 'Relish every mile.', rarity: 'epic', horn: 'boing', puff: 0xffd23f,
    build: () => {
      const s = wheels(new Shape(), 0.14, 0.32, 0.28);
      s.box(-0.17, 0.12, 0, 0.3, 0.3, 0.88, 0xe8b468, 0.13).box(0.17, 0.12, 0, 0.3, 0.3, 0.88, 0xe8b468, 0.13);
      s.lathe(0, 0.4, 0, [[0, -0.56], [0.1, -0.53], [0.15, -0.44], [0.15, 0.44], [0.1, 0.53], [0, 0.56]], 0xc8553d, 10, 'z');
      for (let i = 0; i < 8; i++) s.box(i % 2 ? 0.045 : -0.045, 0.53, -0.38 + i * 0.108, 0.14, 0.05, 0.075, 0xffd23f, 0.02);
      return lamps(s, 0.24, -0.45, 0.45, 0.2, 0.1);
    },
  },
  {
    id: 'tub', name: 'Bubble Trouble', blurb: 'Clean driving record. Technically.', rarity: 'epic', horn: 'bubbles', puff: 0xbfe9ff,
    build: () => {
      const s = wheels(new Shape(), 0.1, 0.27, 0.28, 0.09, 0xffc72c);
      s.box(0, 0.14, 0, 0.62, 0.32, 0.92, 0xffffff, 0.12).box(0, 0.42, 0, 0.72, 0.07, 1.02, 0xf1f5fb, 0.035).box(0, 0.45, 0, 0.56, 0.06, 0.84, 0x8fd9ff, 0.03);
      s.box(0, 0.48, -0.46, 0.06, 0.2, 0.06, 0xffc72c, 0.02).box(0, 0.64, -0.39, 0.06, 0.05, 0.18, 0xffc72c, 0.02);
      for (const [x, z, r] of [[-0.14, 0.1, 0.13], [0.12, 0.22, 0.15], [0.02, -0.02, 0.1], [-0.16, 0.3, 0.1], [0.17, 0.02, 0.09]]) s.ball(x, 0.45, z, r, 0xffffff);
      return s.ball(-0.12, 0.49, -0.2, 0.1, 0xffd23f).ball(-0.12, 0.63, -0.23, 0.065, 0xffd23f).box(-0.12, 0.67, -0.3, 0.06, 0.03, 0.05, 0xff8c1a, 0.01);
    },
  },
  {
    id: 'toaster', name: 'Crumb Runner', blurb: 'Pops up when you least expect it.', rarity: 'epic', horn: 'ding', puff: 0xc68642,
    build: () => {
      const s = wheels(new Shape(), 0.11, 0.3, 0.27, 0.1);
      s.box(0, 0.12, 0, 0.62, 0.48, 0.9, 0xff6f59, 0.12).box(0, 0.12, 0, 0.64, 0.07, 0.92, DARK, 0.03).box(0, 0.58, 0, 0.42, 0.03, 0.68, DARK, 0.01);
      for (const x of [-0.11, 0.11]) s.box(x, 0.5, 0, 0.1, 0.3, 0.54, 0xe0a458, 0.04).box(x, 0.52, 0, 0.106, 0.23, 0.44, 0xf6d7a3, 0.02);
      return s.box(0, 0.36, 0.47, 0.16, 0.07, 0.08, DARK, 0.02).cylinder(0.18, 0.28, 0.45, 0.06, 0.03, CHROME, 10, 'z').box(-0.2, 0.3, -0.45, 0.1, 0.09, 0.03, LAMP, 0.02).box(0.2, 0.3, -0.45, 0.1, 0.09, 0.03, LAMP, 0.02);
    },
  },
  {
    id: 'banana', name: 'A-Peel', blurb: 'The defence rests on potassium.', rarity: 'epic', horn: 'boing', puff: 0xffe066,
    build: () => {
      const s = wheels(new Shape(), 0.14, 0.27, 0.24);
      for (let i = 0; i <= 12; i++) {
        const z = -0.54 + i * 0.09;
        const w = 0.14 + 0.29 * (1 - (z / 0.6) ** 2);
        s.box(0, 0.17 + z * z * 0.95, z, w, w * 0.82, 0.13, 0xffe135, 0.045);
      }
      s.box(0, 0.55, 0.53, 0.1, 0.2, 0.1, 0x7a5c1e, 0.03).box(0, 0.44, -0.6, 0.1, 0.1, 0.06, 0x7a5c1e, 0.02);
      return s.box(0, 0.44, 0.04, 0.28, 0.16, 0.26, DARK, 0.05).box(0, 0.53, -0.12, 0.26, 0.14, 0.03, GLASS, 0.01).box(-0.14, 0.34, -0.45, 0.07, 0.07, 0.04, LAMP, 0.02).box(0.14, 0.34, -0.45, 0.07, 0.07, 0.04, LAMP, 0.02);
    },
  },
  {
    id: 'duckcar', name: 'Quack of Dawn', blurb: 'Blends in perfectly. Nobody suspects.', rarity: 'epic', horn: 'quack', puff: 0xffe066,
    build: () => {
      const s = wheels(new Shape(), 0.12, 0.29, 0.26, 0.1, 0xff8c1a);
      s.box(0, 0.12, 0.06, 0.62, 0.36, 0.82, 0xffd23f, 0.15).box(0, 0.4, 0.44, 0.3, 0.18, 0.16, 0xffd23f, 0.06).ball(0, 0.42, -0.2, 0.24, 0xffd23f, 1, 12);
      s.box(0, 0.58, -0.47, 0.2, 0.07, 0.16, 0xff8c1a, 0.03);
      for (const x of [-1, 1]) s.box(x * 0.3, 0.26, 0.12, 0.08, 0.18, 0.4, 0xf5b700, 0.04).box(x * 0.17, 0.68, -0.36, 0.06, 0.09, 0.07, DARK, 0.02);
      return s.box(0, 0.86, -0.18, 0.3, 0.05, 0.28, 0x3a86c8, 0.02).box(0, 0.89, -0.16, 0.2, 0.12, 0.2, 0x3a86c8, 0.05);
    },
  },
  {
    id: 'eggcar', name: 'Egg-celerator', blurb: 'Which came first? This one. Every time.', rarity: 'epic', horn: 'cluck', puff: 0xfff6e5,
    build: () => {
      const s = wheels(new Shape(), 0.14, 0.31, 0.26, 0.12, 0xffd23f);
      s.lathe(0, 0.42, 0, [[0, -0.54], [0.12, -0.5], [0.25, -0.36], [0.33, -0.12], [0.34, 0.12], [0.27, 0.34], [0.14, 0.46], [0, 0.49]], 0xfff6e5, 14, 'z');
      s.box(0, 0.52, -0.14, 0.42, 0.2, 0.36, GLASS, 0.08).ball(0, 0.68, 0.14, 0.13, 0xffb703, 0.7);
      return lamps(s, 0.3, -0.44, 0.45, 0.13, 0.09);
    },
  },
  {
    id: 'sleigh', name: 'Ho Ho Go', blurb: 'Seasonal vehicle. Unseasonal speed.', rarity: 'legendary', horn: 'bells', puff: 0xffffff,
    build: () => {
      const s = new Shape();
      for (const x of [-0.28, 0.28]) s.box(x, 0, 0.02, 0.07, 0.06, 1, 0xffc72c, 0.02).box(x, 0.04, -0.5, 0.07, 0.2, 0.07, 0xffc72c, 0.02).box(x, 0.05, -0.2, 0.05, 0.14, 0.05, 0xffc72c, 0.01).box(x, 0.05, 0.24, 0.05, 0.14, 0.05, 0xffc72c, 0.01);
      s.box(0, 0.16, 0, 0.64, 0.24, 0.84, 0xc1121f, 0.07).box(0, 0.36, 0.32, 0.64, 0.32, 0.18, 0xc1121f, 0.06).box(0, 0.36, -0.38, 0.6, 0.12, 0.1, 0xc1121f, 0.04);
      s.box(0, 0.67, 0.32, 0.68, 0.06, 0.22, 0xffffff, 0.025).box(0, 0.38, 0, 0.665, 0.05, 0.86, 0xffc72c, 0.015);
      return s.box(-0.13, 0.4, 0.1, 0.24, 0.26, 0.22, 0x2a9d8f, 0.03).box(-0.13, 0.4, 0.1, 0.06, 0.27, 0.23, 0xffffff, 0.005).box(0.14, 0.4, 0.06, 0.2, 0.2, 0.2, 0x3a86c8, 0.03).box(0.14, 0.4, 0.06, 0.205, 0.205, 0.05, 0xffd23f, 0.005).box(0.02, 0.62, 0.1, 0.18, 0.15, 0.16, 0xff8fb8, 0.03);
    },
  },
  {
    id: 'ufo', name: 'Moo-FO', blurb: 'We come in peace. We leave with cows.', rarity: 'legendary', horn: 'warble', puff: 0xb5f44a, hover: true,
    build: () => {
      const s = new Shape().lathe(0, 0.2, 0, [[0, 0], [0.2, 0], [0.5, 0.12], [0.52, 0.17], [0.3, 0.29], [0, 0.29]], 0xb8c1d9, 18);
      s.lathe(0, 0.46, 0, [[0.27, 0], [0.25, 0.14], [0.15, 0.25], [0, 0.29]], GLASS, 14).cylinder(0, 0.12, 0, 0.17, 0.1, 0xb5f44a, 12);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        s.ball(Math.cos(a) * 0.44, 0.35, Math.sin(a) * 0.44, 0.05, i % 2 ? 0xff5dc8 : 0xffd23f);
      }
      return s;
    },
  },
  {
    id: 'coop', name: 'The Coop de Ville', blurb: 'Solid gold. The chickens are the chauffeurs now.', rarity: 'legendary', horn: 'rooster', puff: 0xffd23f,
    build: () => {
      const s = wheels(new Shape(), 0.15, 0.34, 0.3, 0.12, 0xffffff);
      s.box(0, 0.12, 0, 0.7, 0.22, 1.02, 0xf5b700, 0.06).box(0, 0.32, 0.04, 0.6, 0.05, 0.6, 0xc1121f, 0.02).box(0, 0.33, -0.18, 0.56, 0.18, 0.04, GLASS, 0.012);
      for (const x of [-0.3, 0.3]) s.box(x, 0.3, 0.38, 0.08, 0.2, 0.26, 0xf5b700, 0.03).box(x, 0.4, 0.5, 0.07, 0.07, 0.03, TAIL, 0.01);
      s.box(0, 0.36, 0.1, 0.26, 0.24, 0.3, 0xffffff, 0.05).box(0, 0.54, -0.02, 0.18, 0.2, 0.17, 0xffffff, 0.035).box(0, 0.6, -0.13, 0.08, 0.06, 0.08, 0xffa62b, 0.015).box(0, 0.73, -0.02, 0.05, 0.09, 0.14, 0xe5383b, 0.015).box(0, 0.5, 0.26, 0.14, 0.18, 0.08, 0xffffff, 0.03);
      for (const x of [-1, 1]) s.box(x * 0.093, 0.63, -0.05, 0.015, 0.05, 0.05, DARK, 0.004);
      return lamps(s, 0.22, -0.515, 0.515).box(0, 0.12, -0.52, 0.62, 0.08, 0.05, CHROME, 0.02).box(0, 0.35, -0.47, 0.05, 0.1, 0.1, CHROME, 0.02);
    },
  },
];

export const RARITY_WEIGHT: Record<Rarity, number> = { common: 10, rare: 6, epic: 3, legendary: 1.2 };

export function vehicleById(id: string): Vehicle {
  return VEHICLES.find((v) => v.id === id) ?? VEHICLES[0];
}
