export interface Palette {
  field: [number, number];
  /** Painted lines, tufts and scattered flowers on field lanes. */
  tuft: number;
  flowers: number[];
  trail: [number, number];
  dash: number;
  herd: number;
  water: number;
  foam: number;
  /** Fog and background. */
  air: number;
  sun: number;
  sunPower: number;
  sky: number;
  bounce: number;
  skyPower: number;
  /** How strongly the headlights show, 0 to 1. */
  night: number;
  weather: 'pollen' | 'leaves' | 'snow' | 'dust' | 'stars';
}

/** Same order as BIOMES. */
export const PALETTES: Palette[] = [
  {
    field: [0x8fd45a, 0x86cb52], tuft: 0x6fb43f, flowers: [0xffffff, 0xffe066, 0xff9ecb], trail: [0xc99a66, 0xc2925e], dash: 0xf6e3bd,
    herd: 0x9a6b45, water: 0x4db8ea, foam: 0xd8f4ff, air: 0xa9e2f3, sun: 0xfff0d2, sunPower: 2.7, sky: 0xdff4ff, bounce: 0x9cc76a, skyPower: 1.75, night: 0, weather: 'pollen',
  },
  {
    field: [0xe0b04c, 0xd8a642], tuft: 0xb97f2a, flowers: [0xe4572e, 0xf4a259, 0xffe8b8], trail: [0x9c6a48, 0x946342], dash: 0xf3d19c,
    herd: 0x70452f, water: 0x3f8fae, foam: 0xf0dcb8, air: 0xf6c793, sun: 0xffc98a, sunPower: 2.8, sky: 0xffe2c0, bounce: 0xc98a4a, skyPower: 1.5, night: 0.15, weather: 'leaves',
  },
  {
    field: [0xf1f7fd, 0xe6eff9], tuft: 0xc8dcee, flowers: [0xffffff, 0xd5e8f7], trail: [0xb4c8dc, 0xabc0d6], dash: 0xffffff,
    herd: 0x8ba4bf, water: 0x3b8fc4, foam: 0xe9f7ff, air: 0xd3e8f8, sun: 0xfff4e4, sunPower: 2.1, sky: 0xdcecff, bounce: 0xb8d0ea, skyPower: 1.6, night: 0, weather: 'snow',
  },
  {
    field: [0xf2c879, 0xebbf6e], tuft: 0xb5a24a, flowers: [0xff6fae, 0xfff1c9], trail: [0xd18a52, 0xca824a], dash: 0xffe9bf,
    herd: 0xa35c38, water: 0x2fb5a8, foam: 0xd9fff6, air: 0xffd9a0, sun: 0xffe6b0, sunPower: 3.1, sky: 0xffefd0, bounce: 0xe0a060, skyPower: 1.5, night: 0, weather: 'dust',
  },
  {
    field: [0x7d83a3, 0x757b9b], tuft: 0x9aa0c0, flowers: [0xb388ff, 0x7bdff2], trail: [0x565b7a, 0x505573], dash: 0xb9c0e0,
    herd: 0x3f435f, water: 0xf3ecff, foam: 0xffffff, air: 0x1d1b3a, sun: 0xc4d0ff, sunPower: 2.5, sky: 0xa9a8f0, bounce: 0x5d5296, skyPower: 1.75, night: 1, weather: 'stars',
  },
];
