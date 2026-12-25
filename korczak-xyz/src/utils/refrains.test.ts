import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isChordLine } from './chords';
import { findRefrainRepeats, hasRefrainRepeats, songBlocks } from './refrains';

const dir = new URL('../content/songs/pl/', import.meta.url);
const read = (name: string) => readFileSync(new URL(encodeURIComponent(name), dir), 'utf8');

/** The folded refrains of a song, as `2x hint`. */
const folded = (name: string) =>
  songBlocks(read(name)).flatMap(findRefrainRepeats).map(r => `${r.times}x ${r.hint}`);

describe('refrains', () => {
  it('are written out in every song, never just named', () => {
    const bare = readdirSync(dir).flatMap(name =>
      songBlocks(read(name)).flatMap(lines =>
        lines.flatMap((line, i) => {
          const named = /^\s*ref(ren)?\.?\s*(\d+\s*x|x\s*\d+)?\s*:?\s*$/i.test(line);
          const abbreviated = /^\s*\S.*\s\.\.\.\s*$/.test(line) && !lines[i - 1]?.trim() && !lines[i + 1]?.trim();
          return (named && !lines[i + 1]?.trim()) || abbreviated ? [`${name}: ${line.trim()}`] : [];
        })
      )
    );
    expect(bare).toEqual([]);
  });

  it('are labelled one way: `Ref.:` or `Ref. 2x:`, on a line of its own', () => {
    const odd = readdirSync(dir).flatMap(name =>
      songBlocks(read(name)).flatMap(lines => [
        ...lines
          .filter(line => /^\s*(ref|refren|chorus)(?![\p{L}])/iu.test(line) && !/^Ref\.(?: \d+x)?:$/.test(line))
          .map(line => `${name}: ${line}`),
        // Every repeat that folds carries the label too.
        ...findRefrainRepeats(lines)
          .filter(({ start }) => !lines[start].startsWith('Ref.'))
          .map(({ hint }) => `${name}: ${hint}`),
      ])
    );
    expect(odd).toEqual([]);
  });

  it('fold when they repeat an earlier one, and the first stays', () => {
    expect(folded('here comes the sun.mdx')).toEqual([
      '1x Here comes the sun, here comes the sun,',
      '1x Here comes the sun, here comes the sun,',
      '2x Here comes the sun, here comes the sun,',
    ]);
    expect(folded('morskie opowiesci.mdx')).toHaveLength(10);
  });

  it('stay when the words or the chords differ', () => {
    // Six refrains: the last two are about somebody else.
    expect(folded('barka.mdx')).toHaveLength(3);
    expect(folded('mother.md')).toEqual([]);
    expect(folded('jingle bells.mdx')).toEqual([]);
    expect(folded('wsrod nocnej ciszy.mdx')).toEqual([]);
  });

  it('count a refrain written out twice', () => {
    expect(folded('warszawa.md').map(r => r.slice(0, 2))).toEqual(['2x', '2x']);
  });

  it('fold where a carol or a song had none labelled', () => {
    expect(folded('gdy sie chrystus rodzi.mdx')).toHaveLength(6);
    expect(folded('pieski male dwa.md')).toHaveLength(5);
    expect(folded('bog sie rodzi.mdx')).toHaveLength(4);
    expect(folded('gdy sliczna panna.mdx')).toHaveLength(6);
    expect(folded('i love you.md')).toHaveLength(2);
  });

  it('are found without a label, in a song that labels nothing', () => {
    const lines = ['a', 'One', 'C', 'Two', '', '1. Verse', '', 'a', 'One', 'C', 'Two'];
    expect(findRefrainRepeats(lines)).toMatchObject([{ start: 7, end: 11, times: 1, hint: 'One' }]);
  });

  it('do not include a repeated verse where the song labels its refrains', () => {
    expect(folded('nie zabieraj mi strun.mdx')).toEqual([
      '2x Nie zabieraj mi strun',
      '2x Nie zabieraj mi strun',
      '4x Nie zabieraj mi strun',
    ]);
    expect(folded('dzieci.mdx')).toHaveLength(2);
  });

  it('take the part after a blank line with them', () => {
    const [lines] = songBlocks(read('sasiedzi.mdx'));
    const repeats = findRefrainRepeats(lines);
    expect(repeats).toHaveLength(2);
    for (const { end } of repeats) expect(lines[end - 1]).toBe('Sąsiedzi');
  });

  it('never start or end on a blank line, or fold chords alone', () => {
    for (const name of readdirSync(dir)) {
      for (const lines of songBlocks(read(name))) {
        for (const { start, end } of findRefrainRepeats(lines)) {
          expect(lines[start].trim()).not.toBe('');
          expect(lines[end - 1].trim()).not.toBe('');
          expect(lines.slice(start, end).every(isChordLine)).toBe(false);
        }
      }
    }
  });

  it('give no button to a song with nothing to fold', () => {
    expect(hasRefrainRepeats(read('sto lat.mdx'))).toBe(false);
    expect(hasRefrainRepeats(undefined)).toBe(false);
  });
});
