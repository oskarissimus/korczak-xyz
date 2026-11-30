import { describe, expect, it } from 'vitest';

import { CODE_ALPHABET, CODE_LENGTH, isCode, isSafePath, mintCode, pathOf, shortUrl } from './code';

describe('short link codes', () => {
  it('mints codes of the fixed length from the alphabet only', () => {
    for (let i = 0; i < 200; i++) {
      const code = mintCode();
      expect(code).toHaveLength(CODE_LENGTH);
      expect([...code].every((c) => CODE_ALPHABET.includes(c))).toBe(true);
      expect(isCode(code)).toBe(true);
    }
  });

  it('never uses the characters that are misread: 0 o 1 l i', () => {
    expect(CODE_ALPHABET).not.toMatch(/[0o1li]/);
  });

  it('drops the bytes past the last whole multiple of the alphabet, so no character is favoured', () => {
    // 248 = 8 * 31 is the first byte rejected; 0 maps to the first character.
    const bytes = [255, 248, 0, 1, 2, 3, 4, 5];
    const code = mintCode(6, (count) => bytes.slice(0, count));
    expect(code).toBe(CODE_ALPHABET.slice(0, 6));
  });

  it('refuses anything that is not a code before it costs a read', () => {
    expect(isCode('')).toBe(false);
    expect(isCode('abc')).toBe(false);
    expect(isCode('ABCDEF')).toBe(false);
    expect(isCode('abc/de')).toBe(false);
  });
});

describe('the path a short link may lead to', () => {
  it('is a path on this site', () => {
    expect(isSafePath('/')).toBe(true);
    expect(isSafePath('/pl/apps/gift-draw/draw/?id=h19ShFfs37CiieR3Y9Dq')).toBe(true);
  });

  it('is never another host, however it is spelled', () => {
    expect(isSafePath('//evil.example/')).toBe(false);
    expect(isSafePath('/\\evil.example/')).toBe(false);
    expect(isSafePath('https://evil.example/')).toBe(false);
    expect(isSafePath('javascript:alert(1)')).toBe(false);
    expect(isSafePath('')).toBe(false);
    expect(isSafePath('/a\nb')).toBe(false);
  });

  it('is read off a URL on this origin, and refused for any other', () => {
    const origin = 'https://korczak.xyz';
    expect(pathOf('https://korczak.xyz/pl/apps/gift-draw/draw/?id=abc', origin)).toBe(
      '/pl/apps/gift-draw/draw/?id=abc'
    );
    expect(pathOf('https://evil.example/x', origin)).toBeNull();
    expect(shortUrl(origin, 'k7mq2x')).toBe('https://korczak.xyz/s/k7mq2x');
  });
});
