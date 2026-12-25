// Which refrains of a song are repeats of one already printed, so the song page can fold them back
// to a single "Ref." line.
//
// The songs always carry every refrain in full (src/utils/refrains.test.ts holds that); folding is
// the reader's choice, made on the page. Only a refrain with the words and the chords of an earlier
// one folds: the first stays, and so does one that says something else (the last verse of `Barka`)
// or ends on another chord (`Jingle Bells`), because "Ref." in its place would send the reader to
// the wrong words or the wrong chord.

import { isChordLine } from './chords';

export interface RefrainRepeat {
  /** First line of the refrain, its label included. */
  start: number;
  /** First line under a label that has a line to itself (`Ref.:`), otherwise `start`. */
  textStart: number;
  /** One past its last line. */
  end: number;
  /** How many times it is sung: `Ref. 2x:`, or the same words written out twice. */
  times: number;
  /** Its first line of words, which tells two different refrains of one song apart. */
  hint: string;
}

interface Stanza {
  start: number;
  end: number;
  labelled: boolean;
  numbered: boolean;
  times: number;
  lyrics: string[];
  /** Words and chords, in the form two stanzas are compared in. */
  sung: string[];
}

const LABEL = /^\s*ref(?:ren)?(?![\p{L}])\.?\s*(?:(\d+)\s*x|x\s*(\d+))?\s*:?\s*/iu;
/** `[Przejście]`, `Outro:`, `/solo/` — names a part, is not sung. */
const PART_NAME = /^\s*(?:\[.*\]|\S+:|\/.*\/)\s*$/;

function normalize(line: string): string {
  return line.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function readStanza(lines: string[], start: number, end: number): Stanza {
  const stanza = lines.slice(start, end);
  const first = stanza.findIndex(line => !isChordLine(line));
  const label = first >= 0 ? stanza[first].match(LABEL) : null;
  if (label) stanza[first] = stanza[first].slice(label[0].length);
  const isSung = (line: string) => normalize(line) !== '' && !PART_NAME.test(line);
  const lyrics = stanza.filter(line => !isChordLine(line) && isSung(line));
  return {
    start,
    end,
    labelled: label !== null,
    numbered: first >= 0 && /^\s*\d+\./.test(stanza[first]),
    times: Number(label?.[1] ?? label?.[2] ?? 1),
    lyrics,
    sung: stanza
      .filter(line => isChordLine(line) || isSung(line))
      // A chord keeps its case, which is what makes it minor.
      .map(line => (isChordLine(line) ? `♪ ${line.trim().split(/\s+/).join(' ')}` : normalize(line))),
  };
}

function readStanzas(lines: string[]): Stanza[] {
  const stanzas: Stanza[] = [];
  let i = 0;
  while (i < lines.length) {
    if (lines[i].trim() === '') {
      i++;
      continue;
    }
    const start = i;
    while (i < lines.length && lines[i].trim() !== '') i++;
    stanzas.push(readStanza(lines, start, i));
  }
  return stanzas;
}

/** How many times over `stanza` says `original`, or 0 when it says something else. */
function timesOver({ lyrics, sung }: Stanza, original: Stanza): number {
  if (lyrics.length === 0 || original.lyrics.length === 0) return 0;
  if (sung.length % original.sung.length !== 0) return 0;
  const same = sung.every((line, i) => line === original.sung[i % original.sung.length]);
  return same ? sung.length / original.sung.length : 0;
}

/**
 * The refrains that repeat an earlier one, in order.
 *
 * Where a song labels its refrains, the label decides what is one. Most carols label nothing, and
 * there a refrain is an unnumbered stanza that comes back word for word.
 */
export function findRefrainRepeats(lines: string[]): RefrainRepeat[] {
  const stanzas = readStanzas(lines);
  const songLabels = stanzas.some(stanza => stanza.labelled);
  const originals: number[] = [];
  const repeats: RefrainRepeat[] = [];

  for (let i = 0; i < stanzas.length; i++) {
    const stanza = stanzas[i];
    if (stanza.numbered || (!songLabels && stanza.lyrics.length < 2)) continue;

    const original = originals.find(o => timesOver(stanza, stanzas[o]) > 0);
    if (original === undefined) {
      if (!songLabels || stanza.labelled) originals.push(i);
      continue;
    }

    const repeat = {
      start: stanza.start,
      textStart: stanza.start + (lines[stanza.start].replace(LABEL, '') === '' ? 1 : 0),
      end: stanza.end,
      times: stanza.times * timesOver(stanza, stanzas[original]),
      hint: stanza.lyrics[0].replace(/^[\s{]+/, '').trimEnd(),
    };
    // A labelled refrain may run past a blank line (`Sąsiedzi`): what followed the first one and
    // follows this one too belongs to it.
    for (let next = 1; songLabels && i + 1 < stanzas.length; next++) {
      const tail = stanzas[i + 1];
      const originalTail = stanzas[original + next];
      if (tail.labelled || tail.numbered || timesOver(tail, originalTail) !== 1) break;
      repeat.end = tail.end;
      i++;
    }
    repeats.push(repeat);
  }

  return repeats;
}

/** The fenced blocks of a song's source, which are what its page prints. */
export function songBlocks(body: string): string[][] {
  return [...body.matchAll(/^```.*\n([\s\S]*?)^```/gm)].map(match => match[1].split('\n'));
}

export function hasRefrainRepeats(body: string | undefined): boolean {
  return songBlocks(body ?? '').some(lines => findRefrainRepeats(lines).length > 0);
}
