import { describe, expect, it } from 'vitest';
import { advanceMissions, noStats, refillMissions } from '../src/missions';
import { dailyGift, newSave, parseSave } from '../src/save';

describe('save data', () => {
  it('survives a round trip', () => {
    const save = newSave();
    save.corn = 77;
    save.owned = ['red', 'ufo'];
    save.vehicle = 'ufo';
    save.run = { seed: 4, row: 20, col: -2, maxRow: 22, corn: 5, spare: true, revives: 1, taken: ['21:3', '19:p'], stats: noStats(), bestBefore: 18 };
    expect(parseSave(JSON.stringify(save))).toEqual(save);
  });

  it('rejects junk and repairs partial damage', () => {
    expect(parseSave(null)).toBeNull();
    expect(parseSave('{oops')).toBeNull();
    expect(parseSave('[]')).toBeNull();
    const fixed = parseSave(JSON.stringify({ corn: -5, best: 'x', owned: ['nope', 'taxi'], vehicle: 'ufo', missions: [{ id: '?' }], run: { seed: 1, row: 90, col: 0, maxRow: 3 } }))!;
    expect(fixed.corn).toBe(0);
    expect(fixed.best).toBe(0);
    expect(fixed.owned).toEqual(['red', 'taxi']);
    expect(fixed.vehicle).toBe('red');
    expect(fixed.missions).toHaveLength(3);
    expect(fixed.run).toBeNull();
  });
});

describe('daily gift', () => {
  const at = (d: number) => new Date(2026, 11, d, 9);
  it('comes once a day and builds a streak', () => {
    expect(dailyGift({ last: '', streak: 0 }, at(26))!.day).toBe(0);
    expect(dailyGift({ last: '2026-12-26', streak: 1 }, at(26))).toBeNull();
    expect(dailyGift({ last: '2026-12-26', streak: 1 }, at(25))).toBeNull();
    expect(dailyGift({ last: '2026-12-26', streak: 1 }, at(27))!.day).toBe(1);
    expect(dailyGift({ last: '2026-12-26', streak: 6 }, at(27))!.egg).toBe(true);
    expect(dailyGift({ last: '2026-12-24', streak: 3 }, at(27))!.day).toBe(0);
  });
});

describe('missions', () => {
  it('always offers three different kinds', () => {
    for (let done = 0; done < 40; done++) {
      const list = refillMissions([], done, done * 5);
      expect(new Set(list.map((m) => m.id)).size).toBe(3);
    }
  });

  it('single-drive goals need one drive; totals add up', () => {
    const list = [
      { id: 'reach', goal: 15, progress: 0, reward: 20 },
      { id: 'corn', goal: 10, progress: 0, reward: 20 },
    ];
    const run = { ...noStats(), rows: 10, corn: 6 };
    expect(advanceMissions(list, run, run)).toHaveLength(0);
    expect(advanceMissions(list, { ...run, rows: 10 }, run).map((m) => m.id)).toEqual(['corn']);
    expect(advanceMissions(list, { ...run, rows: 15 }, noStats()).map((m) => m.id)).toEqual(['reach']);
  });
});
