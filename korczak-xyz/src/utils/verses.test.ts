import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isChordLine } from './chords';
import { songBlocks } from './refrains';

const dir = new URL('../content/songs/pl/', import.meta.url);
const songs = readdirSync(dir).map(name => ({
  name,
  lines: songBlocks(readFileSync(new URL(encodeURIComponent(name), dir), 'utf8')).flat(),
}));

/** One verse, or none: nothing to count. */
const UNNUMBERED = [
  'ciasto.md',
  'jingle bells.mdx',
  'never going back again.mdx',
  'papaja markauja mango ananas.mdx',
  'sto lat.mdx',
];

const numberOf = (line: string) => Number(line.match(/^\s*(\d+)\s*[.)]/)?.[1] ?? 0);

describe('verse numbers', () => {
  it('are in every song with more than one verse', () => {
    const without = songs.filter(({ lines }) => !lines.some(numberOf)).map(({ name }) => name);
    expect(without.sort()).toEqual(UNNUMBERED);
  });

  it('run from 1 without a gap, written `1. `', () => {
    const odd = songs.flatMap(({ name, lines }) =>
      lines
        .filter(line => numberOf(line) > 0)
        .filter((line, i) => numberOf(line) !== i + 1 || !/^\d+\. \S/.test(line))
        .map(line => `${name}: ${line}`)
    );
    expect(odd).toEqual([]);
  });

  it('open a stanza, with no chord drawn over the number', () => {
    const odd = songs.flatMap(({ name, lines }) =>
      lines.flatMap((line, i) => {
        if (numberOf(line) === 0) return [];
        const chords = i > 0 && isChordLine(lines[i - 1]) ? lines[i - 1] : null;
        const before = lines[i - (chords === null ? 1 : 2)] ?? '';
        const over = chords !== null && chords.search(/\S/) < line.search(/\s/) + 1;
        return before.trim() !== '' || over ? [`${name}: ${line}`] : [];
      })
    );
    expect(odd).toEqual([]);
  });
});
