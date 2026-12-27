# Roady Cross

You are the car. The chickens are the traffic.

A 3D endless hopper for the browser that turns the classic road-crossing game around: drive a toy car across a farm without being flattened by poultry. No animals are harmed. They put on sunglasses.

## Play

```sh
npm install
npm run dev
```

| | Keyboard | Touch | Gamepad |
| --- | --- | --- | --- |
| Drive on | ↑ / W | Tap | D-pad / stick |
| Steer | ← ↓ → / A S D | Swipe | D-pad / stick |
| Honk (freezes animals ahead for 1.5 s) | Space / H | HONK button | B / X |
| Pause | Esc / P | Pause button | Start |

Geese ignore the horn. So do stampedes.

## Build and publish

`npm run build` writes a static site to `dist/`. It uses relative paths, so any static host or subfolder works. Serve it over HTTPS and it can be installed to the home screen and played offline.

It needs WebGL 2: Chrome and Edge 88+, Firefox 98+, Safari 15.4+.

## Saving

Everything lives in `localStorage` under `roady-cross:save`, with a previous copy in `roady-cross:backup`. A drive is saved at every field row, so closing the tab mid-drive offers "Continue from N" next time, on the same field. Crashing ends the drive. `src/save.ts` validates each field on load, so an old or damaged save keeps what is still usable.

## Code

- `src/sim/`: the game rules. Seeded, no rendering, no DOM.
- `src/render/`: Three.js view. All models are built in code (`shape.ts`) and drawn instanced (`batch.ts`).
- `src/audio.ts`: every sound and the music, synthesised.
- `src/main.ts`: screens and progress. `src/ui.ts` only touches the DOM.
- `src/sw.js`: offline cache, filled in by `vite.config.ts` at build time.
- `test/bot.ts`: an autopilot that proves fields can be crossed. In dev, `window.game` lets it drive the real page.

`npm test` runs the simulation, save and mission tests.

To add a vehicle, append to `VEHICLES` in `src/render/vehicles.ts`. To add an animal, add it to `SPECIES` in `src/sim/content.ts`, give it a model in `src/render/animals.ts` and a verdict in `src/report.ts`, then list it in a biome.

## License

[MIT](LICENSE)
