import { describe, expect, it } from 'vitest';
import {
  formatFraction,
  formatLarge,
  formatMetric,
  parseQty,
  qtyToInput,
} from '../../src/lib/fractions';

describe('parseQty', () => {
  const ok = (s: string, v: number | undefined) =>
    expect(parseQty(s)).toEqual({ ok: true, value: v });
  it('reads whole numbers, decimals and comma decimals', () => {
    ok('2', 2);
    ok('0.5', 0.5);
    ok('0,5', 0.5);
    ok('.25', 0.25);
  });
  it('reads slash fractions and mixed numbers', () => {
    ok('1/2', 0.5);
    ok('1 1/2', 1.5);
    ok('  3/4 ', 0.75);
  });
  it('reads unicode fractions, joined or spaced', () => {
    ok('½', 0.5);
    ok('1½', 1.5);
    ok('1 ½', 1.5);
    ok('2⅓', 2 + 1 / 3);
  });
  it('treats empty as to taste', () => ok('', undefined));
  it('rejects ranges with a message about the prep field', () => {
    const r = parseQty('1-2');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/prep/);
    expect(parseQty('1–2').ok).toBe(false);
    expect(parseQty('1 to 2').ok).toBe(false);
  });
  it('rejects nonsense, zero, division by zero and a whole number in second place', () => {
    for (const s of ['abc', '0', '1/0', '1 2', '1 1/2 1/4', '-1', '1..2']) {
      expect(parseQty(s).ok, s).toBe(false);
    }
  });
});

describe('formatFraction', () => {
  it.each([
    [0.5, '½'],
    [1.25, '1¼'],
    [1 / 3, '⅓'],
    [2 / 3, '⅔'],
    [2.5, '2½'],
    [0.125, '⅛'],
    [0.3333333, '⅓'],
    [0.36, '⅜'],
    [0.98, '1'],
    [1.95, '2'],
    [3, '3'],
    [0.01, '⅛'],
    [12.3, '12½'],
    [10.1, '10'],
    [23.6, '24'],
  ])('%s -> %s', (v, s) => expect(formatFraction(v)).toBe(s));
  it('never prints long decimals', () => {
    for (let v = 0.01; v < 20; v += 0.037) expect(formatFraction(v)).not.toMatch(/\.\d{2,}/);
  });
});

describe('formatMetric', () => {
  it.each([
    [250, '250'],
    [251, '250'],
    [253, '255'],
    [101, '100'],
    [99.6, '100'],
    [42.4, '42'],
    [7.25, '7.3'],
    [2, '2'],
    [0.01, '0.1'],
  ])('%s -> %s', (v, s) => expect(formatMetric(v)).toBe(s));
});

describe('formatLarge and qtyToInput', () => {
  it('keeps two decimals at most', () => {
    expect(formatLarge(1.2345)).toBe('1.23');
    expect(formatLarge(2)).toBe('2');
  });
  it('round-trips editor text', () => {
    expect(qtyToInput(1.5)).toBe('1 1/2');
    expect(qtyToInput(0.25)).toBe('1/4');
    expect(qtyToInput(1 / 3)).toBe('1/3');
    expect(qtyToInput(2)).toBe('2');
    expect(qtyToInput(undefined)).toBe('');
    expect(qtyToInput(0.3)).toBe('0.3');
  });
});
