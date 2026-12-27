import '@fontsource/overpass/latin-700.css';
import '@fontsource/overpass/latin-800.css';
import '@fontsource/overpass/latin-900.css';
import './style.css';
import { PCFShadowMap, WebGLRenderer } from 'three';
import { Sound } from './audio';
import { gamepadPoller, listen, onSwipe } from './input';
import { MISSIONS_PER_RANK, advanceMissions, noStats, rankName, refillMissions, type ActiveMission, type StatId, type Stats } from './missions';
import { buildModels } from './render/models';
import { Showroom } from './render/showroom';
import { RARITY_WEIGHT, VEHICLES, vehicleById } from './render/vehicles';
import { View } from './render/view';
import { describeCrash, shareCard } from './report';
import { EGG_PRICE, REVIVE_PRICE, Store, dailyGift, dayStamp } from './save';
import { BIOMES, BIOME_LENGTH, type SpeciesId } from './sim/content';
import { HONK_COOLDOWN, Sim, type Dir, type SimEvent } from './sim/sim';
import { $, Ui } from './ui';

const TOUCH = matchMedia('(pointer: coarse)').matches;

class Game {
  sim: Sim;
  readonly store = new Store();
  readonly view: View;
  private renderer: WebGLRenderer;
  private showroom: Showroom;
  private sound = new Sound();
  private ui = new Ui();
  private pollPad: () => void;
  private last = 0;
  private paused = false;
  /** Totals for the current drive; survives closing the page. */
  private run: Stats = noStats();
  private finished: ActiveMission[] = [];
  private bestBefore = 0;
  private rankUp: string | null = null;
  private crash: { shades: boolean; photo: string; done: boolean; event: Extract<SimEvent, { type: 'dead' }> } | null = null;
  private garageIndex = 0;
  private incident = { verdict: '', score: 0, photo: '' };
  private frames = { n: 0, time: 0, scale: 1 };
  private nextVoice = 4;

  constructor() {
    const canvas = $<HTMLCanvasElement>('stage');
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    const models = buildModels();
    this.view = new View(this.renderer, models);
    this.view.setShadows(TOUCH ? 1024 : 2048);
    this.view.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.view.onPopup = (text, x, y, tone) => this.ui.popup(text, x, y, tone);
    this.showroom = new Showroom(this.renderer, models);
    this.sim = this.makeSim();
    const actions = {
      move: (dir: Dir) => this.move(dir), honk: () => this.honk(), confirm: () => this.confirm(), back: () => this.back(),
    };
    listen(canvas, actions);
    this.pollPad = gamepadPoller(actions);
    this.bind();
    this.resize();
    this.applySettings();
    this.title();
    requestAnimationFrame((t) => this.frame(t));
  }

  private get save() {
    return this.store.data;
  }

  // ---- Screens ----

  private makeSim(fresh = false): Sim {
    const { run } = this.save;
    const sim = run && !fresh ? Sim.resume(run) : new Sim(Math.floor(Math.random() * 2 ** 31));
    this.run = run && !fresh ? { ...run.stats } : noStats();
    this.view.setVehicle(this.save.vehicle);
    this.view.best = this.save.best;
    this.view.setSim(sim);
    return sim;
  }

  private replaceMissions() {
    const { save } = this;
    save.missions = refillMissions(save.missions.filter((m) => m.progress < m.goal), save.missionsDone, save.best);
  }

  private title() {
    this.replaceMissions();
    this.sim = this.makeSim();
    this.crash = null;
    this.paused = false;
    this.sound.duck(1);
    this.ui.corn(this.save.corn);
    this.view.resting = true;
    this.ui.title(this.save, dailyGift(this.save.daily) !== null);
    this.ui.show('title');
  }

  private play(fresh = false) {
    this.sound.unlock();
    if (fresh || !this.sim.alive) {
      if (fresh) this.save.run = null;
      this.sim = this.makeSim(fresh);
    }
    const { save } = this;
    this.replaceMissions();
    if (!save.run) {
      // Goals for a single drive start over with every drive.
      for (const m of save.missions) if (['reach', 'cornrun', 'closerun', 'biomes'].includes(m.id)) m.progress = 0;
      save.stats.runs++;
    }
    this.finished = [];
    this.rankUp = null;
    this.bestBefore = save.run ? save.run.bestBefore : save.best;
    this.view.best = this.bestBefore;
    this.crash = null;
    this.paused = false;
    this.view.resting = false;
    this.sound.duck(1);
    this.ui.score(this.sim.score, false);
    this.ui.best(this.bestBefore, this.sim.score);
    this.ui.honk(0);
    this.ui.show('play');
    if (!save.seen.drive) this.ui.hint(TOUCH ? 'Tap to drive. Swipe to steer.' : 'Press ↑ to drive, ← → to steer');
    this.store.touch();
  }

  private pause() {
    if (this.ui.screen !== 'play' || this.paused || !this.sim.alive) return;
    this.paused = true;
    this.sound.duck(0.35);
    this.sound.setRumble(0);
    this.saveRun();
    this.store.flush();
    this.ui.open('sheet-pause');
  }

  private garage(index = VEHICLES.findIndex((v) => v.id === this.save.vehicle)) {
    this.garageIndex = index;
    this.showroom.show(index, true);
    this.ui.corn(this.save.corn);
    this.ui.show('garage');
    this.refreshGarage();
  }

  private refreshGarage() {
    const v = VEHICLES[this.garageIndex];
    const { save } = this;
    const owned = save.owned.includes(v.id);
    if (save.fresh.includes(v.id)) {
      save.fresh = save.fresh.filter((id) => id !== v.id);
      this.store.touch();
    }
    this.showroom.show(this.garageIndex);
    this.ui.car(v, { owned, selected: save.vehicle === v.id, have: save.owned.length, total: VEHICLES.length, save });
  }

  private browse(step: number) {
    this.garageIndex = (this.garageIndex + step + VEHICLES.length) % VEHICLES.length;
    this.sound.click();
    this.refreshGarage();
  }

  private hatch() {
    const { save } = this;
    const locked = VEHICLES.filter((v) => !save.owned.includes(v.id));
    if (!locked.length) return;
    if (save.freeEggs > 0) save.freeEggs--;
    else if (save.corn >= EGG_PRICE) save.corn -= EGG_PRICE;
    else return this.sound.deny();
    let roll = Math.random() * locked.reduce((sum, v) => sum + RARITY_WEIGHT[v.rarity], 0);
    const prize = locked.find((v) => (roll -= RARITY_WEIGHT[v.rarity]) < 0) ?? locked[locked.length - 1];
    // Owned from this moment, so closing the page mid-animation loses nothing.
    save.owned.push(prize.id);
    save.fresh.push(prize.id);
    this.count('hatches', 1);
    this.store.flush();
    this.ui.corn(save.corn);
    $('prize').hidden = true;
    $('prize').dataset.id = prize.id;
    this.sound.unlock();
    this.sound.duck(0.4);
    this.ui.show('hatch');
    this.showroom.startHatch(prize);
  }

  private drivePrize(id: string) {
    this.save.vehicle = id;
    this.save.fresh = this.save.fresh.filter((f) => f !== id);
    this.store.touch();
    this.title();
    this.play();
  }

  // ---- Actions ----

  private move(dir: Dir) {
    this.sound.unlock();
    const { screen } = this.ui;
    if (this.ui.sheetOpen) return;
    if (screen === 'title') {
      this.play();
      if (dir !== 'down') this.sim.input(dir);
    } else if (screen === 'play' && !this.paused) this.sim.input(dir);
    else if (screen === 'garage' && (dir === 'left' || dir === 'right')) this.browse(dir === 'right' ? 1 : -1);
  }

  private honk() {
    this.sound.unlock();
    const { screen } = this.ui;
    if (screen === 'title') return this.play();
    if (screen === 'hatch') return this.knock();
    if (screen === 'garage') return this.tryHorn();
    if (screen === 'over') return this.again();
    if (screen !== 'play' || this.paused || !this.sim.alive) return;
    this.sim.honk();
  }

  private confirm() {
    const { screen } = this.ui;
    if (this.ui.sheetOpen) return;
    if (screen === 'title') this.play();
    else if (screen === 'over') this.again();
    else if (screen === 'hatch') this.knock();
    else if (screen === 'garage') $('pick').click();
  }

  private back() {
    const { screen } = this.ui;
    if (this.ui.sheetOpen) return;
    if (screen === 'play') this.pause();
    else if (screen === 'garage' || screen === 'over') this.title();
  }

  private again() {
    if (this.ui.screen !== 'over') return;
    this.sound.click();
    this.play(true);
  }

  private tryHorn() {
    const v = VEHICLES[this.garageIndex];
    if (!this.save.owned.includes(v.id)) return this.sound.deny();
    this.sound.horn(v.horn);
    this.showroom.honk();
  }

  private knock() {
    if (!this.showroom.tapEgg()) return;
    this.sound.crack(this.showroom.taps);
    this.buzz(20);
  }

  private revive() {
    if (this.ui.screen !== 'over' || this.save.corn < REVIVE_PRICE || this.sim.alive) return;
    this.save.corn -= REVIVE_PRICE;
    this.sim.rescue(this.crash!.event.cause, 'revive');
    this.crash = null;
    this.finished = [];
    this.rankUp = null;
    this.saveRun();
    this.store.flush();
    this.sound.power();
    this.sound.duck(1);
    this.ui.corn(this.save.corn);
    this.ui.show('play');
  }

  private async share() {
    const { photo, verdict, score } = this.incident;
    const text = `${verdict} I drove ${score} rows in Roady Cross. The animals are fine.`;
    const url = location.protocol.startsWith('http') && location.hostname !== 'localhost' ? location.href : undefined;
    const button = $('share');
    try {
      const blob = await shareCard({ photo, verdict, score });
      const file = blob && new File([blob], 'roady-cross.jpg', { type: 'image/jpeg' });
      if (file && navigator.canShare?.({ files: [file] })) return await navigator.share({ files: [file], text, url });
      if (navigator.share) return await navigator.share({ text, url });
      if (blob) {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'roady-cross.jpg';
        a.click();
        window.setTimeout(() => URL.revokeObjectURL(a.href), 5000);
        button.textContent = 'Picture saved';
      }
    } catch (e) {
      // Closing the share sheet is not an error.
      if ((e as Error).name === 'AbortError') return;
      button.textContent = 'Could not share';
    }
    window.setTimeout(() => { button.textContent = 'Share'; }, 1800);
  }

  // ---- Progress ----

  private count(stat: StatId, n: number) {
    const { save } = this;
    const delta = { ...noStats(), [stat]: n };
    save.stats[stat] += n;
    // Hatching happens between drives.
    if (stat !== 'hatches') this.run[stat] += n;
    for (const m of advanceMissions(save.missions, this.run, delta)) {
      save.corn += m.reward;
      save.missionsDone++;
      this.finished.push(m);
      this.ui.corn(save.corn, true);
      this.ui.popup(`Mission done! +${m.reward}`, 0.5, 0.3, 'good');
      this.sound.fanfare();
      if (save.missionsDone % MISSIONS_PER_RANK === 0) {
        save.freeEggs++;
        this.rankUp = rankName(save.missionsDone);
      }
    }
    this.store.touch();
  }

  private earnCorn(n: number) {
    this.save.corn += n;
    this.count('corn', n);
    this.ui.corn(this.save.corn, true);
  }

  private saveRun() {
    if (!this.sim.alive || this.sim.maxRow < 1) return;
    this.save.run = { ...this.sim.snapshot(), stats: { ...this.run }, bestBefore: this.bestBefore };
    this.store.touch();
  }

  // ---- What happened in the field ----

  private on(e: SimEvent) {
    const { sound, sim, save } = this;
    const here = Math.round(sim.player.row);
    switch (e.type) {
      case 'hop':
        sound.hop();
        break;
      case 'land': {
        if (!e.newBest) break;
        this.ui.score(sim.score);
        this.ui.best(this.bestBefore, sim.score);
        if (sim.score > save.best) save.best = sim.score;
        this.count('rows', 1);
        const crossed = sim.lane(e.row - 1);
        if (crossed?.kind === 'trail') this.count('trails', 1);
        if (crossed?.kind === 'herd') this.count('herds', 1);
        if (e.lane.kind === 'river' && !sim.nitro) this.count('rafts', 1);
        if (e.lane.kind === 'field') this.saveRun();
        this.teach(e.row);
        break;
      }
      case 'bump':
        sound.bump();
        this.buzz(12);
        break;
      case 'corn':
        this.earnCorn(1);
        sound.corn();
        break;
      case 'close':
        sim.award(1);
        this.earnCorn(1);
        this.count('close', 1);
        sound.close();
        break;
      case 'power':
        sound.power();
        this.buzz(30);
        if (e.kind === 'nitro') {
          sound.nitro();
          this.count('nitro', 1);
        } else this.count('spares', 1);
        break;
      case 'honk': {
        sound.horn(vehicleById(save.vehicle).horn);
        this.buzz(25);
        this.count('honks', 1);
        const near = e.startled.filter((s) => Math.abs(s.x) < 6);
        if (near.length) this.count('startled', near.length);
        const voices = [...new Set(near.map((s) => s.mover.species))].slice(0, 3);
        voices.forEach((id, i) => sound.animal(id, 0.8, 0.2 + i * 0.16));
        if (e.stubborn) sound.animal(e.stubborn, 1.1, 0.45);
        if (!save.seen.honk) {
          save.seen.honk = true;
          this.ui.hint(null);
        }
        break;
      }
      case 'warn':
        if (e.lane.row >= here - 1 && e.lane.row <= here + 7) sound.warnBell();
        break;
      case 'charge':
        if (e.lane.row >= here - 1 && e.lane.row <= here + 7) sound.animal(e.lane.species!, 0.7);
        break;
      case 'biome': {
        const biome = BIOMES[e.index];
        this.ui.arrival(biome.name, biome.tagline);
        sound.fanfare();
        const reached = Math.floor(e.row / BIOME_LENGTH) - this.run.biomes;
        if (reached > 0) this.count('biomes', reached);
        break;
      }
      case 'henWarn':
        sound.henFall();
        sound.animal('chicken', 0.8);
        this.ui.hint('Mother hen! Drive on!', 1.7);
        break;
      case 'henAway':
        this.ui.hint(null);
        break;
      case 'rescue':
        if (e.cause === 'hit') sound.crash();
        else sound.splash();
        this.buzz([40, 40, 40]);
        if (e.reason === 'spare') this.ui.popup('Spare tyre used!', 0.5, 0.36, 'warn');
        break;
      case 'nitroEnd':
        sound.bump();
        break;
      case 'dead':
        this.die(e);
        break;
      default:
        break;
    }
  }

  private teach(row: number) {
    const { seen } = this.save;
    if (!seen.drive && row >= 2) {
      seen.drive = true;
      this.ui.hint(null);
    }
    if (!seen.honk && row === 2) this.ui.hint(TOUCH ? 'Chickens ahead! Tap HONK to freeze them.' : 'Chickens ahead! Press Space to honk and freeze them.', 9);
  }

  private die(event: Extract<SimEvent, { type: 'dead' }>) {
    const { sound, save, sim } = this;
    this.crash = { shades: false, photo: '', done: false, event };
    this.ui.hint(null);
    sound.setRumble(0);
    sound.duck(0.25);
    if (event.cause === 'hit') sound.crash(sim.killer?.lane.kind === 'herd');
    else if (event.cause === 'hen') sound.crash(true);
    else sound.splash();
    if (event.species) sound.animal(event.species, 1, 0.3);
    if (event.cause === 'hen') sound.animal('chicken', 1.3, 0.4);
    this.buzz([60, 40, 120]);
    this.count('crashes', 1);
    save.run = null;
    this.store.flush();
  }

  private finishCrash() {
    const { save, sim } = this;
    const c = this.crash!;
    c.done = true;
    const text = describeCrash(c.event.cause, c.event.species, vehicleById(save.vehicle).name, save.stats.crashes);
    this.incident = { verdict: text.verdict, score: sim.score, photo: c.photo };
    const isBest = this.bestBefore > 0 ? sim.score > this.bestBefore : sim.score > 0;
    if (isBest) this.sound.fanfare(true);
    this.ui.over({
      report: save.stats.crashes, ...text, score: sim.score, best: save.best, isBest, photo: c.photo, finished: this.finished, save,
      canRevive: sim.revives === 0 && save.corn >= REVIVE_PRICE && sim.score >= 10, revivePrice: REVIVE_PRICE,
      complete: save.owned.length === VEHICLES.length, rankUp: this.rankUp,
    });
    this.ui.show('over');
  }

  private tickCrash() {
    const c = this.crash;
    const t = this.view.crashTime;
    if (!c || c.done || t === null) return;
    const wet = c.event.cause === 'drown' || c.event.cause === 'swept';
    if (!c.shades && !wet && t > 0.72) {
      c.shades = true;
      this.sound.shades();
    }
    if (!c.photo && t > (wet ? 0.55 : 1.2)) {
      c.photo = this.view.photo();
      this.sound.shutter();
    }
    if (t > (wet ? 1.2 : 1.6)) this.finishCrash();
  }

  private buzz(pattern: number | number[]) {
    if (this.save.settings.haptics && TOUCH) navigator.vibrate?.(pattern);
  }

  // ---- Page ----

  private applySettings() {
    const { settings } = this.save;
    this.sound.configure(settings.sfx, settings.music);
    this.ui.toggles(settings, (key) => {
      settings[key] = !settings[key];
      this.applySettings();
      this.sound.click();
      this.store.touch();
    });
  }

  private bind() {
    const { ui, sound } = this;
    const click = (id: string, run: () => void, quiet = false) => $(id).addEventListener('click', () => {
      sound.unlock();
      if (!quiet) sound.click();
      run();
    });
    click('start', () => this.play());
    click('fresh', () => this.play(true));
    click('open-garage', () => this.garage());
    click('open-missions', () => { ui.missions(this.save); ui.open('sheet-missions'); });
    click('open-daily', () => this.openDaily());
    click('open-settings', () => { ui.stats(this.save, this.store.persistent); ui.open('sheet-settings'); });
    click('claim', () => this.claimDaily());
    click('pause', () => this.pause());
    click('resume', () => ui.close('sheet-pause'));
    click('quit', () => { ui.close('sheet-pause'); this.title(); });
    click('again', () => this.again(), true);
    click('revive', () => this.revive());
    click('over-home', () => this.title());
    click('over-hatch', () => this.hatch());
    click('share', () => void this.share());
    click('garage-back', () => this.title());
    click('prev', () => this.browse(-1), true);
    click('next', () => this.browse(1), true);
    click('try-horn', () => this.tryHorn(), true);
    click('hatch', () => this.hatch());
    click('egg-tap', () => this.knock(), true);
    click('pick', () => {
      const v = VEHICLES[this.garageIndex];
      if (this.save.owned.includes(v.id)) this.drivePrize(v.id);
    });
    click('prize-drive', () => this.drivePrize($('prize').dataset.id!));
    click('prize-keep', () => this.garage(VEHICLES.findIndex((v) => v.id === $('prize').dataset.id)));
    click('reset', () => {
      if (!window.confirm('Erase your corn, vehicles, missions and best distance? This cannot be undone.')) return;
      this.store.reset();
      this.applySettings();
      ui.close('sheet-settings');
      this.title();
    });
    // The horn reacts on touch, not on release: half a second matters here.
    $('honk').addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.honk();
    });
    $('honk').addEventListener('click', (e) => { if (e.detail === 0) this.honk(); });
    for (const b of document.querySelectorAll<HTMLElement>('[data-close]')) b.addEventListener('click', () => { sound.click(); b.closest('dialog')!.close(); });
    $('sheet-pause').addEventListener('close', () => {
      if (ui.screen !== 'play') return;
      this.paused = false;
      sound.duck(1);
    });
    onSwipe(document.querySelector<HTMLElement>('.garage')!, (dir) => {
      if (dir === 'left' || dir === 'right') this.browse(dir === 'left' ? 1 : -1);
    });

    this.showroom.onPeck = () => sound.peck();
    this.showroom.onPhase = (phase) => {
      $('hatch-hint').textContent = phase === 'egg' ? 'Tap the egg!' : '';
      if (phase === 'lay') sound.animal('chicken', 1.2, 0.25);
      if (phase === 'reveal') {
        const v = vehicleById($('prize').dataset.id!);
        sound.fanfare(true);
        window.setTimeout(() => sound.horn(v.horn), 900);
        ui.prize(v);
      }
    };

    window.addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => {
      sound.suspend(document.hidden);
      if (!document.hidden) return;
      this.pause();
      this.store.flush();
    });
    window.addEventListener('pagehide', () => {
      if (ui.screen === 'play') this.saveRun();
      this.store.flush();
    });
    window.addEventListener('blur', () => this.pause());
    window.addEventListener('storage', () => {
      if (ui.screen !== 'title' || ui.sheetOpen) return;
      this.store.reload();
      this.title();
    });
    $('stage').addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.pause();
    });
  }

  private openDaily() {
    this.ui.daily(dailyGift(this.save.daily), this.save.daily.streak);
    this.ui.open('sheet-daily');
  }

  private claimDaily() {
    const gift = dailyGift(this.save.daily);
    this.ui.close('sheet-daily');
    if (!gift) return;
    const { save } = this;
    save.daily = { last: dayStamp(), streak: gift.day + 1 };
    save.corn += gift.corn;
    if (gift.egg) save.freeEggs++;
    this.store.flush();
    this.sound.fanfare(gift.egg);
    this.ui.corn(save.corn, true);
    this.ui.popup(gift.egg ? 'Free egg!' : `+${gift.corn} corn`, 0.5, 0.45, 'good');
    this.ui.title(save, false);
  }

  private resize() {
    const { innerWidth: w, innerHeight: h } = window;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2) * this.frames.scale);
    this.renderer.setSize(w, h, false);
    this.view.resize(w, h);
    this.showroom.resize(w, h);
  }

  /** Trades resolution for smoothness on devices that cannot keep up. */
  private watchSpeed(ms: number) {
    const f = this.frames;
    if (ms > 200) return;
    f.n++;
    f.time += ms;
    if (f.n < 90) return;
    const average = f.time / f.n;
    f.n = f.time = 0;
    if (average < 23 || f.scale <= 0.5) return;
    f.scale = Math.max(0.5, f.scale * 0.8);
    this.view.setShadows(1024);
    this.resize();
  }

  /** Farm noises from whatever is wandering nearby. */
  private ambience(dt: number) {
    this.nextVoice -= dt;
    if (this.nextVoice > 0) return;
    this.nextVoice = 2.5 + Math.random() * 4;
    const here = Math.round(this.sim.player.row);
    const near: SpeciesId[] = [];
    for (let r = here; r < here + 8; r++) {
      const lane = this.sim.lane(r);
      if (lane?.kind === 'trail') near.push(lane.species!);
    }
    if (near.length) this.sound.animal(near[Math.floor(Math.random() * near.length)], 0.28);
  }

  private frame(now: number) {
    requestAnimationFrame((t) => this.frame(t));
    const ms = now - this.last;
    this.last = now;
    if (document.hidden) return;
    this.advance(Math.min(0.1, ms / 1000));
    this.watchSpeed(ms);
  }

  /** One frame of the whole game. */
  advance(dt: number) {
    this.pollPad();
    const { screen } = this.ui;
    if (screen === 'garage' || screen === 'hatch') {
      this.showroom.update(dt);
      this.showroom.draw((id) => this.save.owned.includes(id));
      return;
    }
    if (!this.paused) {
      const t = this.view.crashTime;
      // A beat of slow motion right after impact.
      const speed = t !== null && t < 0.16 ? 0.3 : 1;
      this.sim.step(dt * speed);
      const events = this.sim.drain();
      this.view.handle(events);
      if (screen === 'play') for (const e of events) this.on(e);
      this.view.update(dt * speed);
      if (screen === 'play') {
        this.ui.honk(this.sim.honkCooldown / HONK_COOLDOWN);
        this.sound.setRumble(this.sim.alive ? this.view.herdRumble() : 0);
        this.ambience(dt);
      }
    }
    this.view.draw();
    this.tickCrash();
  }
}

function boot() {
  try {
    const game = new Game();
    // Lets a playtest drive the real page: see test/bot.ts.
    if (import.meta.env.DEV) Object.assign(window, { game });
    // The game asked for its frame first, so by now the farm has been drawn behind the loading screen.
    requestAnimationFrame(() => {
      const loading = $('loading');
      loading.addEventListener('transitionend', () => loading.remove());
      loading.classList.add('gone');
    });
  } catch (e) {
    console.error(e);
    document.body.innerHTML = '<p style="padding:3rem 1.5rem;text-align:center;font-size:1.2rem">Roady Cross needs WebGL 2. Please update your browser or turn on hardware acceleration, then reload.</p>';
    return;
  }
  if (import.meta.env.PROD && 'serviceWorker' in navigator) void navigator.serviceWorker.register('./sw.js').catch(() => {});
}

// Road markings are drawn to a canvas, so the typeface has to be there first, but never wait long for it.
void Promise.race([document.fonts?.load('900 40px Overpass') ?? Promise.resolve(), new Promise((r) => setTimeout(r, 1200))]).then(boot, boot);
