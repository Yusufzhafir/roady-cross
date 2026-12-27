import { missionText, rankName, MISSIONS_PER_RANK, type ActiveMission } from './missions';
import { DAILY_CORN, EGG_PRICE, type DailyGift, type SaveData } from './save';
import type { Vehicle } from './render/vehicles';

export type Screen = 'loading' | 'title' | 'play' | 'over' | 'garage' | 'hatch';

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

function restart(el: Element, name: string) {
  el.classList.remove(name);
  void (el as HTMLElement).offsetWidth;
  el.classList.add(name);
}

/** Thin layer over the page: takes values, touches the DOM, knows no game rules. */
export class Ui {
  screen: Screen = 'loading';
  private root = $('ui');
  private digits: HTMLElement[] = [];
  private hintTimer = 0;

  show(screen: Screen) {
    this.screen = screen;
    this.root.dataset.screen = screen;
    this.root.classList.add('ready');
    if (screen === 'play') return;
    this.hint(null);
    $('arrival').classList.remove('show');
  }

  say(text: string) {
    $('live').textContent = text;
  }

  score(n: number, animate = true) {
    const odo = $('score');
    const text = String(n).padStart(3, '0');
    while (this.digits.length < text.length) {
      const digit = document.createElement('span');
      digit.className = 'digit';
      digit.setAttribute('aria-hidden', 'true');
      digit.innerHTML = `<span class="reel">${[...'0123456789'].map((d) => `<b>${d}</b>`).join('')}</span>`;
      odo.prepend(digit);
      this.digits.unshift(digit.firstElementChild as HTMLElement);
    }
    this.digits.forEach((reel, i) => { reel.style.transform = `translateY(-${Number(text[i]) * 10}%)`; });
    odo.setAttribute('aria-label', `${n} ${n === 1 ? 'row' : 'rows'}`);
    if (animate) restart(odo, 'bump');
  }

  best(best: number, score: number) {
    const el = $('best');
    const beaten = best > 0 && score > best;
    el.textContent = beaten ? 'New best!' : best > 0 ? `Best ${best}` : '';
    el.classList.toggle('beaten', beaten);
  }

  corn(n: number, animate = false) {
    $('corn').textContent = String(n);
    if (animate) restart(document.querySelector('.corn-count')!, 'bump');
  }

  /** `left` runs from 1 right after honking to 0 when ready. */
  honk(left: number) {
    const button = $('honk');
    button.classList.toggle('cooling', left > 0);
    (button.querySelector('circle') as SVGCircleElement).style.strokeDashoffset = String(left > 0 ? 283 * left : 283);
  }

  popup(text: string, x: number, y: number, tone: string) {
    const el = document.createElement('span');
    el.className = `popup ${tone}`;
    el.textContent = text;
    el.style.left = `${Math.max(14, Math.min(86, x * 100))}%`;
    el.style.top = `${y * 100}%`;
    el.addEventListener('animationend', () => el.remove());
    $('popups').append(el);
  }

  hint(text: string | null, seconds = 0) {
    window.clearTimeout(this.hintTimer);
    const el = $('hint');
    el.hidden = !text;
    if (!text) return;
    el.textContent = text;
    if (seconds) this.hintTimer = window.setTimeout(() => { el.hidden = true; }, seconds * 1000);
  }

  arrival(name: string, tagline: string) {
    const el = $('arrival');
    el.querySelector('strong')!.textContent = name;
    el.querySelector('em')!.textContent = tagline;
    restart(el, 'show');
    this.say(`Now entering ${name}`);
  }

  title(save: SaveData, hasGift: boolean) {
    const { run } = save;
    $('start').textContent = run ? `Continue from ${run.maxRow}` : 'Drive';
    $('fresh').hidden = !run;
    $('tagline').textContent = save.best > 0 ? `${rankName(save.missionsDone)}. Best drive: ${save.best}` : 'You are the car. They are the traffic.';
    $('dot-daily').hidden = !hasGift;
    $('dot-garage').hidden = !(save.corn >= EGG_PRICE || save.freeEggs > 0 || save.fresh.length > 0);
  }

  car(v: Vehicle, o: { owned: boolean; selected: boolean; have: number; total: number; save: SaveData }) {
    $('car-name').textContent = o.owned ? v.name : '???';
    $('car-blurb').textContent = o.owned ? v.blurb : 'Still inside an egg somewhere.';
    const rarity = $('car-rarity');
    rarity.textContent = label(v.rarity);
    rarity.dataset.r = v.rarity;
    $('garage-count').textContent = `${o.have} of ${o.total}`;
    const pick = $<HTMLButtonElement>('pick');
    pick.disabled = !o.owned;
    pick.textContent = o.owned ? (o.selected ? 'Drive' : 'Drive this') : 'Locked';
    $<HTMLButtonElement>('try-horn').disabled = !o.owned;
    this.hatchButton(o.save, o.have === o.total);
  }

  private hatchButton(save: SaveData, complete: boolean) {
    const button = $<HTMLButtonElement>('hatch');
    button.hidden = complete;
    button.textContent = save.freeEggs > 0 ? `Hatch a free egg${save.freeEggs > 1 ? ` (${save.freeEggs})` : ''}`
      : save.corn >= EGG_PRICE ? `Hatch an egg: ${EGG_PRICE} corn` : `${EGG_PRICE - save.corn} more corn for an egg`;
    button.disabled = save.freeEggs === 0 && save.corn < EGG_PRICE;
  }

  prize(v: Vehicle) {
    $('prize-name').textContent = v.name;
    $('prize-blurb').textContent = v.blurb;
    const rarity = $('prize-rarity');
    rarity.textContent = label(v.rarity);
    rarity.dataset.r = v.rarity;
    $('prize').hidden = false;
    this.say(`You hatched ${v.name}`);
  }

  missions(save: SaveData) {
    const left = MISSIONS_PER_RANK - (save.missionsDone % MISSIONS_PER_RANK);
    $('rank').textContent = `${rankName(save.missionsDone)}. ${left} more ${left === 1 ? 'mission' : 'missions'} for a free egg.`;
    $('missions').replaceChildren(...save.missions.map((m) => {
      const li = document.createElement('li');
      li.innerHTML = '<div><span></span><b></b></div><div class="bar"><i></i></div>';
      li.querySelector('span')!.textContent = missionText(m);
      li.querySelector('b')!.textContent = `+${m.reward} corn`;
      li.querySelector('i')!.style.width = `${(m.progress / m.goal) * 100}%`;
      li.setAttribute('aria-label', `${missionText(m)}: ${m.progress} of ${m.goal}`);
      return li;
    }));
  }

  daily(gift: DailyGift | null, streak: number) {
    const day = gift ? gift.day : (streak - 1 + 7) % 7;
    $('daily-text').textContent = gift
      ? 'Come back tomorrow to keep the streak going. Day seven is a free egg.'
      : 'Today is collected. The next delivery arrives tomorrow.';
    $('week').replaceChildren(...DAILY_CORN.map((corn, i) => {
      const li = document.createElement('li');
      li.innerHTML = `<strong>${i === 6 ? 'Egg' : corn}</strong>Day ${i + 1}`;
      li.className = i < day || (!gift && i === day) ? 'got' : i === day ? 'now' : '';
      return li;
    }));
    $('claim').textContent = !gift ? 'Done' : gift.egg ? 'Collect the egg' : `Collect ${gift.corn} corn`;
  }

  stats(save: SaveData, persistent: boolean) {
    const s = save.stats;
    const rows: [string, number][] = [
      ['Best drive', save.best], ['Drives', s.runs], ['Rows driven', s.rows], ['Corn collected', s.corn], ['Animals startled', s.startled],
      ['Close calls', s.close], ['Stampedes crossed', s.herds], ['Raft rides', s.rafts], ['Animals harmed', 0],
    ];
    $('stats').replaceChildren(...rows.flatMap(([name, value]) => {
      const dt = document.createElement('dt');
      const dd = document.createElement('dd');
      dt.textContent = name;
      dd.textContent = value.toLocaleString();
      return [dt, dd];
    }));
    $('save-note').textContent = persistent
      ? 'Progress is saved in this browser on this device.'
      : 'This browser is blocking storage, so progress will be lost when you close the page.';
  }

  over(o: {
    report: number; verdict: string; statement: string; score: number; best: number; isBest: boolean; photo: string;
    finished: ActiveMission[]; save: SaveData; canRevive: boolean; revivePrice: number; complete: boolean; rankUp: string | null;
  }) {
    $('report-no').textContent = `No. ${String(o.report).padStart(4, '0')}`;
    $('verdict').textContent = o.verdict;
    $('statement').textContent = o.statement;
    $('over-score').textContent = String(o.score);
    $('over-unit').textContent = o.score === 1 ? 'row' : 'rows';
    const best = $('over-best');
    best.textContent = o.isBest ? 'New best!' : `Best ${o.best}`;
    best.classList.toggle('new', o.isBest);
    $<HTMLImageElement>('photo').src = o.photo;
    const lines = o.finished.map((m) => [missionText(m), `+${m.reward} corn`]);
    if (o.rankUp) lines.push([`Promoted to ${o.rankUp}`, 'Free egg']);
    $('over-missions').replaceChildren(...lines.map(([text, reward]) => {
      const li = document.createElement('li');
      li.append(Object.assign(document.createElement('span'), { textContent: text }), Object.assign(document.createElement('b'), { textContent: reward }));
      return li;
    }));
    const { save } = o;
    const ready = save.freeEggs > 0 || save.corn >= EGG_PRICE;
    $('egg-progress').hidden = o.complete || ready;
    const bar = $('egg-progress').querySelector('i')!;
    bar.style.width = '0';
    requestAnimationFrame(() => { bar.style.width = `${Math.min(100, (save.corn / EGG_PRICE) * 100)}%`; });
    $('egg-progress').querySelector('span')!.textContent = `${EGG_PRICE - save.corn} more corn hatches a new vehicle`;
    $('over-hatch').hidden = o.complete || !ready;
    $('revive').hidden = !o.canRevive;
    $('revive').textContent = `Repair and go on: ${o.revivePrice} corn`;
    this.say(`${o.verdict} Distance: ${o.score}.`);
  }

  toggles(settings: SaveData['settings'], onChange: (key: keyof SaveData['settings']) => void) {
    const names: [keyof SaveData['settings'], string][] = [['music', 'Music'], ['sfx', 'Sounds']];
    // iOS has no vibration support, so the switch would do nothing there.
    if ('vibrate' in navigator && matchMedia('(pointer: coarse)').matches) names.push(['haptics', 'Vibration']);
    for (const box of document.querySelectorAll('[data-toggles]')) {
      box.replaceChildren(...names.map(([key, name]) => {
        const button = document.createElement('button');
        button.textContent = name;
        button.setAttribute('aria-pressed', String(settings[key]));
        button.onclick = () => onChange(key);
        return button;
      }));
    }
  }

  open(id: string) {
    const sheet = $<HTMLDialogElement>(id);
    if (sheet.open) return;
    sheet.showModal();
    // Focusing the main button may have scrolled a small screen past the heading.
    sheet.scrollTop = 0;
  }

  close(id: string) {
    $<HTMLDialogElement>(id).close();
  }

  get sheetOpen(): boolean {
    return document.querySelector('dialog[open]') !== null;
  }
}

const label = (s: string) => s[0].toUpperCase() + s.slice(1);
