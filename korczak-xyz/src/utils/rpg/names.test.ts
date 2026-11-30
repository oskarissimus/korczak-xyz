import { describe, expect, it } from 'vitest';

import { demoContext } from './demoLimits';
import { drawInitials, OVERUSED_NAMES, parseInitials } from './names';
import { beatPrompt, type BeatContext } from './quest';

const ctx: BeatContext = {
  lang: 'pl',
  index: 0,
  seed: 'an old debt',
  job: null,
  plan: [{ kind: 'collect', count: 2 }, { kind: 'talk', count: 0 }],
  title: null,
  history: [],
  chronicle: [],
  places: [],
  characters: [],
};

describe('names', () => {
  it('draws two different initials', () => {
    for (let i = 0; i < 200; i++) {
      const { npc, witness } = drawInitials();
      expect(npc).toMatch(/^[A-Z]$/);
      expect(witness).toMatch(/^[A-Z]$/);
      expect(npc).not.toBe(witness);
    }
    expect(drawInitials(() => 0.999999)).toEqual({ npc: 'Z', witness: 'W' });
  });

  it('reads initials back only when both are sane', () => {
    expect(parseInitials({ npc: 'r', witness: 'T' })).toEqual({ npc: 'R', witness: 'T' });
    expect(parseInitials({ npc: 'R' })).toBeNull();
    expect(parseInitials({ npc: 'RT', witness: 'T' })).toBeNull();
    expect(parseInitials({ npc: 'Q', witness: 'T' })).toBeNull();
    expect(parseInitials(null)).toBeNull();
  });

  it('bans the overused names and gives the style in every beat prompt', () => {
    const prompt = beatPrompt(ctx);
    expect(prompt).toContain('NAMES.');
    for (const name of ['Elara', 'Kaelen', 'Lyra', 'Thorne']) expect(OVERUSED_NAMES).toContain(name);
    expect(prompt).toContain(OVERUSED_NAMES.join(', '));
    expect(prompt).not.toContain('Drawn by the game: a NEW npc');
  });

  it('tells the drawn initials', () => {
    const prompt = beatPrompt({ ...ctx, initials: { npc: 'R', witness: 'T' } });
    expect(prompt).toContain('NEW npc’s given name starts with "R"');
    expect(prompt).toContain('NEW witness’s with\n"T"');
  });

  it('carries the initials through the demo context', () => {
    const raw = JSON.parse(JSON.stringify({ ...ctx, initials: { npc: 'B', witness: 'M' } }));
    expect(demoContext(raw).initials).toEqual({ npc: 'B', witness: 'M' });
  });

  it('keeps Elara out of the prompt’s own examples', () => {
    const prompt = beatPrompt(ctx).split('Never any of these')[0];
    expect(prompt).not.toMatch(/Elara|Kaelen/);
  });
});
