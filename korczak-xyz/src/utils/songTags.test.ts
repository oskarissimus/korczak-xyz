import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const dir = new URL('../content/songs/pl/', import.meta.url);

describe('song tags', () => {
  it('tags every carol, so the carols button on the list shows all of them', () => {
    const carols = readdirSync(dir)
      .map(name => ({ name, text: readFileSync(new URL(encodeURIComponent(name), dir), 'utf8') }))
      .filter(({ text }) => /^author: Kolęda/m.test(text));
    expect(carols.length).toBeGreaterThan(0);
    const untagged = carols.filter(({ text }) => !/^tags: \[.*\bkoleda\b.*\]$/m.test(text));
    expect(untagged.map(({ name }) => name)).toEqual([]);
  });
});
