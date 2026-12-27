import type { DeathCause } from './sim/sim';
import { SPECIES, type SpeciesId } from './sim/content';

const VERDICTS: Record<SpeciesId, string> = {
  chicken: 'Clucked!', duck: 'Quacked up!', duckling: 'Out-duckled!', pig: 'Road hogged!', sheep: 'Baa-d luck!', cow: 'Moo-ved aside!',
  goose: 'Goosed!', rabbit: 'Hopped on!', horse: 'Neigh chance!', bull: 'Trampled!', turkey: 'Gobbled!', fox: 'Outfoxed!', deer: 'Oh, deer!',
  penguin: 'Iced!', bear: 'Bear-ly made it!', reindeer: 'Sleighed!', camel: 'Over the hump!', ostrich: 'Outrun!', armadillo: 'Rolled over!',
  alien: 'Beamed up!', spacecow: 'To the Moo-n!',
};

const AFTER_HIT = [
  (car: string, who: string) => `${car} met ${who}. The other party is fine.`,
  (car: string, who: string) => `${car} did not yield to ${who}. Witnesses sided with the animal.`,
  (car: string, who: string) => `${car} lost an argument with ${who}. No apology was offered.`,
  (car: string, who: string) => `${car} was stopped by ${who}, who did not look up.`,
];

const OTHERS: Record<Exclude<DeathCause, 'hit'>, [string, string[]]> = {
  drown: ['Car wash!', ['drove into the river. The ducks gave it a six.', 'is not a boat. This has now been confirmed.']],
  swept: ['Swept away!', ['stayed on the raft too long and is now at sea.', 'missed its stop. The raft sends its regards.']],
  hen: ['Sat on!', ['was parked for too long. The hen thought it was an egg.', 'has been claimed as a nest. The hen will not be moved.']],
};

const article = (name: string) => (/^[aeiou]/.test(name) ? 'an ' : 'a ') + name;

export function describeCrash(cause: DeathCause, species: SpeciesId | null, car: string, seed: number): { verdict: string; statement: string } {
  if (cause === 'hit') {
    const id = species ?? 'chicken';
    return { verdict: VERDICTS[id], statement: AFTER_HIT[seed % AFTER_HIT.length](car, article(SPECIES[id].name)) };
  }
  const [verdict, lines] = OTHERS[cause];
  return { verdict, statement: `${car} ${lines[seed % lines.length]}` };
}

const load = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = reject;
  img.src = src;
});

/** A square picture of the incident, ready to post. */
export async function shareCard(o: { photo: string; verdict: string; score: number }): Promise<Blob | null> {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1080;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0d6b50';
  ctx.fillRect(0, 0, 1080, 1080);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.roundRect?.(28, 28, 1024, 1024, 44);
  ctx.stroke();
  if (o.photo) {
    ctx.save();
    ctx.translate(540, 410);
    ctx.rotate(-0.035);
    ctx.fillStyle = '#fff';
    ctx.fillRect(-340, -310, 680, 640);
    ctx.drawImage(await load(o.photo), 0, 40, 640, 560, -320, -290, 640, 560);
    ctx.restore();
  }
  const font = (size: number) => `900 ${size}px Overpass, "Arial Black", sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffc72c';
  ctx.font = font(104);
  ctx.fillText(o.verdict, 540, 862, 940);
  ctx.fillStyle = '#fff';
  ctx.font = font(50);
  ctx.fillText(`${o.score} rows in Roady Cross. The animals are fine.`, 540, 945, 940);
  ctx.font = font(36);
  ctx.fillText('You are the car. They are the traffic.', 540, 1002, 940);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
}
