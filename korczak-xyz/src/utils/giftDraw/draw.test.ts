import { describe, expect, it } from 'vitest';

import { checkNames, drawCycle, mintKey, parseNames } from './draw';

describe('drawCycle', () => {
  it('never gives anybody themselves, and gives everybody exactly one receiver', () => {
    for (let n = 2; n <= 12; n++) {
      for (let run = 0; run < 200; run++) {
        const receivers = drawCycle(n);
        expect(receivers.every((r, i) => r !== i)).toBe(true);
        expect(new Set(receivers).size).toBe(n);
      }
    }
  });

  it('is one cycle through everybody, so nobody is left out at the end', () => {
    for (let run = 0; run < 200; run++) {
      const receivers = drawCycle(7);
      let at = 0;
      const seen = new Set<number>();
      do {
        seen.add(at);
        at = receivers[at];
      } while (at !== 0);
      expect(seen.size).toBe(7);
    }
  });

  it('reaches every receiver for a given giver', () => {
    const hits = new Set<number>();
    for (let run = 0; run < 500; run++) hits.add(drawCycle(5)[0]);
    expect([...hits].sort()).toEqual([1, 2, 3, 4]);
  });
});

describe('names', () => {
  it('splits on lines and commas and drops blanks', () => {
    expect(parseNames('Anna\n  Bartek  ,Celina\n\n')).toEqual(['Anna', 'Bartek', 'Celina']);
  });

  it('refuses one name, and a duplicate however it is cased', () => {
    expect(checkNames(['Anna'])?.problem).toBe('too-few');
    expect(checkNames(['Anna', 'anna'])?.problem).toBe('duplicate');
    expect(checkNames(['Anna', 'Bartek'])).toBeNull();
  });
});

describe('mintKey', () => {
  it('passes the shape the rules ask for', () => {
    for (let i = 0; i < 50; i++) expect(mintKey()).toMatch(/^[A-Za-z0-9]{32,64}$/);
  });
});
