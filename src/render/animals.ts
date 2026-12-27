import type { SpeciesId } from '../sim/content';
import { Shape } from './shape';

const BLACK = 0x23202b;
const WHITE = 0xffffff;

interface Bird {
  body: number;
  wing: number;
  tail: number;
  beak: number;
  legs: number;
  comb?: number;
  head?: number;
  size: number;
  neck?: number;
  neckColor?: number;
}

function bird(o: Bird): Shape {
  const s = new Shape();
  const k = o.size;
  const neck = (o.neck ?? 0) * k;
  const legH = 0.16 * k;
  for (const side of [-1, 1]) {
    s.limb(legH + 0.05 * k, 0.02, side * 0.75, () => {
      s.box(side * 0.1 * k, 0.03, 0.03 * k, 0.05 * k, legH + 0.04 * k, 0.05 * k, o.legs, 0.01);
      s.box(side * 0.1 * k, 0, -0.03 * k, 0.12 * k, 0.05 * k, 0.17 * k, o.legs, 0.015);
    });
  }
  s.box(0, legH, 0.04 * k, 0.42 * k, 0.34 * k, 0.5 * k, o.body, 0.07 * k);
  s.box(0, legH + 0.17 * k, 0.3 * k, 0.24 * k, 0.28 * k, 0.16 * k, o.tail, 0.05 * k);
  for (const side of [-1, 1]) s.box(side * 0.225 * k, legH + 0.09 * k, 0.05 * k, 0.07 * k, 0.2 * k, 0.32 * k, o.wing, 0.03 * k);
  const headY = legH + 0.26 * k + neck;
  if (neck) s.box(0, legH + 0.2 * k, -0.17 * k, 0.15 * k, neck + 0.12 * k, 0.15 * k, o.neckColor ?? o.head ?? o.body, 0.03 * k);
  s.box(0, headY, -0.2 * k, 0.27 * k, 0.29 * k, 0.26 * k, o.head ?? o.body, 0.05 * k);
  s.box(0, headY + 0.08 * k, -0.37 * k, 0.12 * k, 0.08 * k, 0.12 * k, o.beak, 0.02 * k);
  for (const side of [-1, 1]) s.box(side * 0.132 * k, headY + 0.13 * k, -0.24 * k, 0.03 * k, 0.07 * k, 0.07 * k, BLACK, 0.01);
  if (o.comb !== undefined) {
    s.box(0, headY + 0.27 * k, -0.26 * k, 0.07 * k, 0.1 * k, 0.09 * k, o.comb, 0.02);
    s.box(0, headY + 0.27 * k, -0.16 * k, 0.07 * k, 0.13 * k, 0.09 * k, o.comb, 0.02);
    s.box(0, headY + 0.27 * k, -0.07 * k, 0.07 * k, 0.08 * k, 0.07 * k, o.comb, 0.02);
    s.box(0, headY - 0.03 * k, -0.35 * k, 0.07 * k, 0.1 * k, 0.05 * k, o.comb, 0.015);
  }
  return s;
}

interface Beast {
  coat: number;
  belly?: number;
  muzzle: number;
  legs: number;
  hoof: number;
  /** Body width, height, length and leg height. */
  w: number;
  h: number;
  len: number;
  leg: number;
  /** Head width, height, depth, and how far it rises above the back. */
  head: [number, number, number, number];
  headColor?: number;
  neck?: number;
  thick?: number;
  ears?: number;
  earSize?: [number, number];
  tail?: number;
}

/** A four-legged body; the caller adds horns, spots and wool. */
function beast(o: Beast): { s: Shape; headZ: number; headY: number; front: number } {
  const s = new Shape();
  const t = o.thick ?? 0.15;
  const legX = o.w / 2 - t / 2 - 0.01;
  const legZ = o.len / 2 - t / 2 - 0.03;
  for (const [x, z, sign] of [[-1, -1, 1], [1, -1, -1], [-1, 1, -1], [1, 1, 1]]) {
    s.limb(o.leg + 0.06, z * legZ, sign * 0.55, () => {
      s.box(x * legX, 0.05, z * legZ, t, o.leg + 0.06, t, o.legs, 0.025);
      s.box(x * legX, 0, z * legZ, t + 0.015, 0.09, t + 0.015, o.hoof, 0.02);
    });
  }
  s.box(0, o.leg, 0, o.w, o.h, o.len, o.coat, 0.07);
  if (o.belly !== undefined) s.box(0, o.leg - 0.015, 0, o.w * 0.8, 0.1, o.len * 0.8, o.belly, 0.03);
  const [hw, hh, hd, rise] = o.head;
  const headY = o.leg + o.h - hh + rise;
  const front = -o.len / 2;
  const headZ = front - hd / 2 + 0.1;
  if (o.neck) s.box(0, o.leg + o.h * 0.35, front + 0.08, hw * 0.72, rise + o.h * 0.55, 0.22, o.neck, 0.05);
  s.box(0, headY, headZ, hw, hh, hd, o.headColor ?? o.coat, 0.05);
  s.box(0, headY - 0.01, headZ - hd / 2 - 0.02, hw * 0.78, hh * 0.52, 0.13, o.muzzle, 0.035);
  for (const side of [-1, 1]) {
    s.box(side * (hw / 2 + 0.003), headY + hh * 0.52, headZ - hd * 0.18, 0.03, 0.09, 0.08, BLACK, 0.01);
    s.box(side * hw * 0.2, headY + hh * 0.22, headZ - hd / 2 - 0.09, 0.045, 0.05, 0.02, BLACK, 0.005);
    if (o.ears !== undefined) {
      const [ew, eh] = o.earSize ?? [0.12, 0.08];
      s.box(side * (hw / 2 + ew / 2 - 0.03), headY + hh - 0.08, headZ + hd * 0.22, ew, eh, 0.06, o.ears, 0.02);
    }
  }
  if (o.tail !== undefined) {
    s.box(0, o.leg + o.h * 0.3, o.len / 2 + 0.03, 0.06, o.h * 0.6, 0.06, o.coat, 0.02);
    s.box(0, o.leg + o.h * 0.16, o.len / 2 + 0.035, 0.1, 0.14, 0.09, o.tail, 0.03);
  }
  return { s, headZ, headY, front };
}

function horns(s: Shape, y: number, z: number, x: number, color: number, len: number, up: number) {
  for (const side of [-1, 1]) {
    s.box(side * (x + len / 2), y, z, len, 0.09, 0.09, color, 0.03);
    s.box(side * (x + len), y + 0.02, z, 0.08, up, 0.08, color, 0.03);
  }
}

function antlers(s: Shape, y: number, z: number, color: number) {
  for (const side of [-1, 1]) {
    s.box(side * 0.12, y, z, 0.05, 0.34, 0.05, color, 0.012);
    s.box(side * 0.2, y + 0.14, z, 0.17, 0.05, 0.05, color, 0.012);
    s.box(side * 0.27, y + 0.14, z, 0.05, 0.2, 0.05, color, 0.012);
    s.box(side * 0.12, y + 0.2, z - 0.08, 0.05, 0.05, 0.18, color, 0.012);
  }
}

function cow(): Shape {
  const { s, headY, headZ } = beast({
    coat: WHITE, belly: 0xf4b6b8, muzzle: 0xf2a7ad, legs: WHITE, hoof: 0x4a3b3b, w: 0.62, h: 0.56, len: 1.12, leg: 0.3,
    head: [0.42, 0.42, 0.36, 0.16], ears: 0x2f2a33, earSize: [0.18, 0.1], tail: 0x2f2a33, thick: 0.17,
  });
  const spot = 0x2f2a33;
  s.box(0.15, 0.6, 0.24, 0.36, 0.28, 0.4, spot, 0.05);
  s.box(-0.17, 0.5, -0.2, 0.32, 0.38, 0.34, spot, 0.05);
  s.box(0.24, 0.38, -0.34, 0.16, 0.3, 0.22, spot, 0.05);
  s.box(0.1, headY + 0.18, headZ + 0.06, 0.25, 0.26, 0.27, spot, 0.04);
  horns(s, headY + 0.37, headZ + 0.08, 0.1, 0xe9dcc0, 0.12, 0.13);
  s.box(0, 0.24, 0.3, 0.24, 0.1, 0.24, 0xf4a3a8, 0.04);
  s.box(0, headY - 0.1, headZ + 0.17, 0.14, 0.14, 0.1, 0xffc72c, 0.03);
  return s;
}

function rabbit(): Shape {
  const s = new Shape();
  const fur = 0xffffff;
  for (const side of [-1, 1]) {
    s.limb(0.1, 0.12, 0.6, () => s.box(side * 0.12, 0, 0.08, 0.1, 0.09, 0.26, fur, 0.03));
    s.limb(0.1, -0.14, -0.6, () => s.box(side * 0.09, 0, -0.15, 0.08, 0.12, 0.09, fur, 0.02));
    s.box(side * 0.07, 0.5, -0.14, 0.08, 0.3, 0.06, fur, 0.025);
    s.box(side * 0.07, 0.53, -0.175, 0.045, 0.22, 0.012, 0xf4a3b4, 0.005);
    s.box(side * 0.137, 0.37, -0.24, 0.02, 0.07, 0.07, BLACK, 0.01);
  }
  s.box(0, 0.07, 0.03, 0.32, 0.28, 0.42, fur, 0.08);
  s.box(0, 0.27, -0.2, 0.27, 0.25, 0.25, fur, 0.06);
  s.box(0, 0.33, -0.335, 0.06, 0.05, 0.03, 0xf4889a, 0.012);
  s.ball(0, 0.14, 0.26, 0.08, 0xffffff);
  return s;
}

function penguin(): Shape {
  const s = new Shape();
  const coat = 0x2b3350;
  for (const side of [-1, 1]) {
    s.limb(0.1, 0, side * 0.5, () => s.box(side * 0.1, 0, -0.04, 0.14, 0.07, 0.22, 0xff9f1c, 0.02));
    s.box(side * 0.245, 0.2, 0.02, 0.07, 0.32, 0.2, coat, 0.03);
    s.box(side * 0.155, 0.62, -0.12, 0.02, 0.07, 0.07, BLACK, 0.01);
  }
  s.box(0, 0.05, 0.02, 0.44, 0.5, 0.38, coat, 0.09);
  s.box(0, 0.09, -0.15, 0.32, 0.4, 0.09, WHITE, 0.04);
  s.box(0, 0.5, 0, 0.34, 0.3, 0.32, coat, 0.07);
  s.box(0, 0.53, -0.12, 0.31, 0.17, 0.11, WHITE, 0.04);
  s.box(0, 0.56, -0.22, 0.12, 0.07, 0.13, 0xff9f1c, 0.02);
  s.box(0, 0.46, 0.0, 0.38, 0.08, 0.36, 0xe5383b, 0.03);
  s.box(0.12, 0.28, -0.2, 0.09, 0.22, 0.05, 0xe5383b, 0.02);
  return s;
}

function ostrich(): Shape {
  const s = new Shape();
  const skin = 0xf0a58f;
  for (const side of [-1, 1]) {
    s.limb(0.5, 0.03, side * 0.6, () => {
      s.box(side * 0.12, 0.03, 0.03, 0.08, 0.5, 0.08, skin, 0.02);
      s.box(side * 0.12, 0, -0.03, 0.13, 0.06, 0.22, 0xd9806a, 0.02);
    });
    s.box(side * 0.26, 0.56, 0.08, 0.08, 0.26, 0.42, 0x3c3644, 0.04);
  }
  s.box(0, 0.48, 0.06, 0.48, 0.4, 0.62, 0x2b2733, 0.1);
  s.box(0, 0.66, 0.4, 0.32, 0.28, 0.18, WHITE, 0.07);
  s.box(0, 0.7, -0.24, 0.12, 0.58, 0.12, skin, 0.03);
  s.box(0, 1.2, -0.29, 0.2, 0.2, 0.24, skin, 0.05);
  s.box(0, 1.24, -0.45, 0.15, 0.08, 0.15, 0xffb74a, 0.02);
  s.box(0, 1.38, -0.24, 0.1, 0.07, 0.1, 0x2b2733, 0.02);
  for (const side of [-1, 1]) s.box(side * 0.1, 1.3, -0.31, 0.03, 0.08, 0.08, BLACK, 0.01);
  return s;
}

function armadillo(): Shape {
  const s = new Shape();
  const shell = [0xb08968, 0x9c7454];
  for (const [x, z, sign] of [[-1, -1, 1], [1, -1, -1], [-1, 1, -1], [1, 1, 1]]) {
    s.limb(0.1, z * 0.14, sign * 0.7, () => s.box(x * 0.13, 0, z * 0.14, 0.08, 0.13, 0.09, 0x7f5539, 0.02));
  }
  for (let i = 0; i < 5; i++) {
    const t = Math.sin(((i + 0.75) / 5.5) * Math.PI);
    s.box(0, 0.08, -0.2 + i * 0.11, 0.24 + t * 0.2, 0.14 + t * 0.2, 0.125, shell[i % 2], 0.04);
  }
  s.box(0, 0.1, -0.33, 0.17, 0.15, 0.17, 0xc9a27e, 0.04);
  s.box(0, 0.09, -0.45, 0.1, 0.09, 0.13, 0xc9a27e, 0.03);
  s.box(0, 0.1, 0.37, 0.07, 0.07, 0.2, 0x9c7454, 0.02);
  for (const side of [-1, 1]) {
    s.box(side * 0.09, 0.17, -0.36, 0.02, 0.05, 0.05, BLACK, 0.006);
    s.box(side * 0.06, 0.24, -0.28, 0.05, 0.1, 0.03, 0xc9a27e, 0.012);
  }
  return s;
}

export function buildAnimals(): Record<SpeciesId, Shape> {
  const duck = bird({ body: 0xffffff, wing: 0xeeeeee, tail: 0xffffff, beak: 0xff9f1c, legs: 0xff9f1c, size: 0.92 });
  const goose = bird({ body: 0xf6f3ea, wing: 0xe2dccb, tail: 0xf6f3ea, beak: 0xff8c1a, legs: 0xff8c1a, size: 0.98, neck: 0.3 });

  const turkey = bird({ body: 0x7a4a2b, wing: 0x5f381f, tail: 0x5f381f, beak: 0xffc145, legs: 0xf0932b, head: 0xc8443f, size: 1.05, neck: 0.12 });
  [0xa65a2a, 0xe08a3a, 0xf7c873].forEach((c, i) => turkey.box(0, 0.24 + i * 0.05, 0.36 + i * 0.035, 0.78 - i * 0.18, 0.62 - i * 0.1, 0.05, c, 0.02));

  const alien = bird({ body: 0x8be36b, wing: 0x5fbf4b, tail: 0x5fbf4b, beak: 0xffd23f, legs: 0xb388ff, comb: 0xb388ff, size: 1 });
  for (const side of [-1, 1]) {
    alien.box(side * 0.09, 0.68, -0.14, 0.03, 0.2, 0.03, 0x5fbf4b, 0.008);
    alien.ball(side * 0.09, 0.86, -0.14, 0.05, 0xff5dc8);
  }

  const pig = beast({
    coat: 0xf79aa9, muzzle: 0xe87589, legs: 0xf79aa9, hoof: 0xb85467, w: 0.46, h: 0.4, len: 0.7, leg: 0.15,
    head: [0.36, 0.33, 0.24, 0.05], ears: 0xe87589, earSize: [0.1, 0.12], thick: 0.13,
  }).s;
  pig.box(0, 0.38, 0.37, 0.06, 0.06, 0.08, 0xe87589, 0.02).box(0.04, 0.42, 0.42, 0.05, 0.06, 0.05, 0xe87589, 0.02);

  const sheepBase = beast({
    coat: 0xfff8ea, muzzle: 0x3b3340, legs: 0x3b3340, hoof: 0x26202b, w: 0.5, h: 0.42, len: 0.72, leg: 0.22,
    head: [0.27, 0.3, 0.26, 0.1], headColor: 0x3b3340, ears: 0x3b3340, earSize: [0.14, 0.07], thick: 0.1,
  });
  const sheep = sheepBase.s;
  for (const [x, y, z, r] of [[-0.18, 0.46, -0.2, 0.17], [0.18, 0.46, -0.18, 0.17], [-0.17, 0.46, 0.2, 0.18], [0.17, 0.46, 0.2, 0.18], [0, 0.5, 0, 0.2], [0, 0.3, 0.32, 0.16]]) {
    sheep.ball(x, y, z, r, 0xffffff, 0.8, 8);
  }
  sheep.ball(0, sheepBase.headY + 0.22, sheepBase.headZ + 0.05, 0.14, 0xffffff, 0.7, 8);
  for (const side of [-1, 1]) sheep.box(side * 0.142, sheepBase.headY + 0.15, sheepBase.headZ - 0.05, 0.015, 0.08, 0.08, WHITE, 0.004).box(side * 0.148, sheepBase.headY + 0.16, sheepBase.headZ - 0.07, 0.015, 0.05, 0.04, BLACK, 0.004);

  const horse = beast({
    coat: 0xb5713f, muzzle: 0xe8c9a5, legs: 0x8f5529, hoof: 0x3b2a22, w: 0.46, h: 0.42, len: 0.98, leg: 0.5,
    head: [0.26, 0.3, 0.42, 0.42], neck: 0xb5713f, ears: 0xb5713f, earSize: [0.06, 0.14], thick: 0.13,
  });
  horse.s.box(0, 0.8, horse.front + 0.16, 0.1, 0.62, 0.12, 0x3e2723, 0.03).box(0, 0.5, 0.54, 0.12, 0.45, 0.1, 0x3e2723, 0.04);
  horse.s.box(0, 0.93, 0.05, 0.4, 0.07, 0.34, 0xc1121f, 0.025).box(0, 0.98, 0.05, 0.28, 0.07, 0.26, 0x6b3a1e, 0.03);

  const bull = beast({
    coat: 0x5b3a2e, muzzle: 0xc99a80, legs: 0x47291f, hoof: 0x221512, w: 0.68, h: 0.62, len: 1.12, leg: 0.26,
    head: [0.42, 0.4, 0.34, 0.06], headColor: 0x47291f, ears: 0x47291f, earSize: [0.12, 0.09], tail: 0x221512, thick: 0.18,
  });
  bull.s.box(0, 0.62, -0.34, 0.6, 0.42, 0.44, 0x6e4738, 0.1);
  horns(bull.s, bull.headY + 0.3, bull.headZ + 0.05, 0.18, 0xf3ead3, 0.18, 0.2);
  bull.s.box(0, bull.headY + 0.02, bull.headZ - 0.29, 0.14, 0.12, 0.03, 0xffc72c, 0.01);

  const fox = beast({
    coat: 0xf3722c, belly: 0xfff1e0, muzzle: 0xfff1e0, legs: 0x4a2c2a, hoof: 0x2d1b1a, w: 0.32, h: 0.28, len: 0.58, leg: 0.18,
    head: [0.3, 0.26, 0.22, 0.12], ears: 0x4a2c2a, earSize: [0.08, 0.15], thick: 0.09,
  }).s;
  fox.box(0, 0.26, 0.42, 0.18, 0.18, 0.34, 0xf3722c, 0.06).box(0, 0.27, 0.62, 0.15, 0.15, 0.14, 0xfff1e0, 0.05);

  const deer = beast({
    coat: 0xc68642, belly: 0xf6e0c0, muzzle: 0xf6e0c0, legs: 0xa96f32, hoof: 0x3b2a22, w: 0.4, h: 0.36, len: 0.78, leg: 0.44,
    head: [0.25, 0.27, 0.3, 0.34], neck: 0xc68642, ears: 0xc68642, earSize: [0.16, 0.08], thick: 0.09,
  });
  antlers(deer.s, deer.headY + 0.24, deer.headZ + 0.08, 0xf2e2c4);
  deer.s.box(0, 0.66, 0.41, 0.12, 0.14, 0.08, WHITE, 0.03);
  for (const [x, z] of [[-0.1, 0.1], [0.1, 0.22], [0.08, -0.1], [-0.08, -0.22]]) deer.s.box(x, 0.78, z, 0.08, 0.03, 0.08, 0xf6e0c0, 0.01);

  const reindeer = beast({
    coat: 0x8a5a3c, belly: 0xe8d8c3, muzzle: 0xe8d8c3, legs: 0x6e452c, hoof: 0x2d1f18, w: 0.46, h: 0.42, len: 0.9, leg: 0.42,
    head: [0.28, 0.3, 0.32, 0.28], neck: 0xe8d8c3, ears: 0x8a5a3c, earSize: [0.14, 0.08], thick: 0.11,
  });
  antlers(reindeer.s, reindeer.headY + 0.27, reindeer.headZ + 0.1, 0xf2e2c4);
  reindeer.s.ball(0, reindeer.headY + 0.04, reindeer.headZ - 0.26, 0.07, 0xff2d3d);

  const bear = beast({
    coat: 0xf7f9fc, muzzle: 0xe2e6ee, legs: 0xf7f9fc, hoof: 0xd8deea, w: 0.74, h: 0.58, len: 1.24, leg: 0.24,
    head: [0.44, 0.4, 0.32, 0.12], ears: 0xe2e6ee, earSize: [0.13, 0.13], thick: 0.24,
  });
  bear.s.box(0, bear.headY + 0.15, bear.headZ - 0.255, 0.14, 0.08, 0.05, BLACK, 0.015);

  const camel = beast({
    coat: 0xdba45f, muzzle: 0xf0cd97, legs: 0xc98f4b, hoof: 0x8a5a2b, w: 0.5, h: 0.42, len: 1.05, leg: 0.52,
    head: [0.27, 0.28, 0.38, 0.52], neck: 0xdba45f, ears: 0xc98f4b, earSize: [0.09, 0.08], tail: 0x8a5a2b, thick: 0.13,
  });
  camel.s.ball(0, 0.78, -0.24, 0.24, 0xcf9650, 0.95, 8).ball(0, 0.78, 0.26, 0.24, 0xcf9650, 0.95, 8);
  camel.s.box(0, 0.9, 0.01, 0.56, 0.1, 0.24, 0xd62839, 0.03).box(0, 0.76, 0.01, 0.58, 0.12, 0.2, 0x2a9d8f, 0.03);

  const spacecow = cow();
  spacecow.box(0, 0.42, 0.18, 0.7, 0.36, 0.3, 0xdfe6f5, 0.06).box(0.18, 0.78, 0.2, 0.18, 0.2, 0.26, 0xff8c42, 0.05).box(-0.18, 0.78, 0.2, 0.18, 0.2, 0.26, 0xff8c42, 0.05);

  return {
    chicken: bird({ body: WHITE, wing: 0xefe7da, tail: WHITE, beak: 0xffa62b, legs: 0xffa62b, comb: 0xe5383b, size: 1 }),
    duck, goose, turkey, alien, pig, sheep, fox, armadillo: armadillo(), ostrich: ostrich(), penguin: penguin(), rabbit: rabbit(),
    duckling: bird({ body: 0xffd84d, wing: 0xf5c22e, tail: 0xffd84d, beak: 0xff8c1a, legs: 0xff8c1a, size: 0.56 }),
    cow: cow(), spacecow, horse: horse.s, bull: bull.s, deer: deer.s, reindeer: reindeer.s, bear: bear.s, camel: camel.s,
  };
}

/** Coat colours that multiply the white parts of a model. */
export const COATS: Partial<Record<SpeciesId, number[]>> = {
  chicken: [0xffffff, 0xffffff, 0xf0b27a, 0xc98a5a, 0xffe08a],
  duck: [0xffffff, 0xffffff, 0xcfe8b0],
  rabbit: [0xffffff, 0xd9b48f, 0xb9b4bd, 0xffe9d0],
  sheep: [0xffffff, 0xffffff, 0xe6d3bd],
  horse: [0xffffff, 0xffe0b8, 0xc9a08c],
};
