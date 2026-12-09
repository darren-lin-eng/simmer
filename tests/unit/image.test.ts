import { describe, expect, it } from 'vitest';
import { fitWithin } from '../../src/lib/image';

describe('fitWithin', () => {
  it('scales a landscape photo by its width', () => {
    expect(fitWithin(4032, 3024, 1280)).toEqual({ width: 1280, height: 960 });
  });

  it('scales a portrait photo by its height', () => {
    expect(fitWithin(3024, 4032, 1280)).toEqual({ width: 960, height: 1280 });
  });

  it('scales a square photo', () => {
    expect(fitWithin(2000, 2000, 1280)).toEqual({ width: 1280, height: 1280 });
  });

  it('never upscales a small photo', () => {
    expect(fitWithin(640, 480, 1280)).toEqual({ width: 640, height: 480 });
    expect(fitWithin(1280, 720, 1280)).toEqual({ width: 1280, height: 720 });
  });

  it('keeps very thin images at least one pixel wide', () => {
    expect(fitWithin(10000, 2, 1280)).toEqual({ width: 1280, height: 1 });
  });

  it('returns zero for sizes it cannot use', () => {
    expect(fitWithin(0, 100, 1280)).toEqual({ width: 0, height: 0 });
    expect(fitWithin(Number.NaN, 100, 1280)).toEqual({ width: 0, height: 0 });
  });
});
