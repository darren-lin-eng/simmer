import { describe, expect, it } from 'vitest';
import {
  convertQty,
  convertTemperatures,
  cToF,
  formatQty,
  fToC,
  normalizeUnit,
} from '../../src/lib/units';
import {
  defaultScaling,
  displayIngredient,
  effectiveFactor,
  isExtremeFactor,
  scaleFactor,
} from '../../src/lib/scale';
import type { Ingredient } from '../../src/lib/schema';

describe('normalizeUnit', () => {
  it('maps spellings', () => {
    expect(normalizeUnit('Grams')).toBe('g');
    expect(normalizeUnit('tablespoons')).toBe('tbsp');
    expect(normalizeUnit('fl. oz')).toBe('fl oz');
    expect(normalizeUnit('clove')).toBe('clove');
    expect(normalizeUnit('  ')).toBeUndefined();
  });
});

describe('convertQty', () => {
  it('g to oz and back', () => {
    const us = convertQty(250, 'g', 'us');
    expect(us.unit).toBe('oz');
    expect(us.qty).toBeCloseTo(8.818, 2);
    expect(us.from).toBe('250\u00a0g');
    const m = convertQty(8, 'oz', 'metric');
    expect(m.unit).toBe('g');
    expect(m.qty).toBeCloseTo(226.8, 1);
  });
  it('ml to cup above 60 ml, fl oz below', () => {
    expect(convertQty(240, 'ml', 'us')).toMatchObject({ qty: 1, unit: 'cup' });
    const small = convertQty(30, 'ml', 'us');
    expect(small.unit).toBe('fl oz');
    expect(small.qty).toBeCloseTo(1.01, 2);
  });
  it('cup and fl oz to ml', () => {
    expect(convertQty(0.5, 'cups', 'metric')).toMatchObject({ qty: 120, unit: 'ml' });
    expect(convertQty(2, 'fl oz', 'metric').qty).toBeCloseTo(59.15, 2);
  });
  it('never converts counts, spoons or unknown units', () => {
    for (const u of [undefined, 'clove', 'tbsp', 'tsp', 'kg', 'lb', 'tin']) {
      for (const sys of ['us', 'metric'] as const) {
        const c = convertQty(3, u, sys);
        expect(c.qty).toBe(3);
        expect(c.from).toBeUndefined();
      }
    }
  });
  it('leaves units already in the chosen system alone', () => {
    expect(convertQty(100, 'g', 'metric').from).toBeUndefined();
    expect(convertQty(1, 'cup', 'us').from).toBeUndefined();
  });
});

describe('temperatures', () => {
  it('converts both ways', () => {
    expect(cToF(100)).toBe(212);
    expect(fToC(32)).toBe(0);
  });
  it('rewrites degree-sign temperatures, rounding to 5', () => {
    expect(convertTemperatures('Bake at 200°C for 20 min.', 'us')).toEqual({
      text: 'Bake at 390\u00a0°F for 20 min.',
      count: 1,
    });
    expect(convertTemperatures('Heat to 350 °F.', 'metric').text).toBe('Heat to 175\u00a0°C.');
    expect(convertTemperatures('Bake at 200°C.', 'metric').count).toBe(0);
    expect(convertTemperatures('Use 2 eggs.', 'us').count).toBe(0);
  });
});

describe('formatQty by unit', () => {
  it('uses metric rounding for g and ml, fractions otherwise', () => {
    expect(formatQty(123, 'g')).toBe('125');
    expect(formatQty(0.333, 'cup')).toBe('⅓');
    expect(formatQty(1.5, undefined)).toBe('1½');
    expect(formatQty(1.234, 'kg')).toBe('1.23');
  });
});

describe('scaling', () => {
  const ing = (p: Partial<Ingredient>): Ingredient => ({
    id: 'i',
    name: 'x',
    scaling: 'linear',
    ...p,
  });
  it('factor is target over base', () => {
    expect(scaleFactor(4, 6)).toBe(1.5);
    expect(scaleFactor(0, 6)).toBe(1);
  });
  it('linear, sublinear and fixed', () => {
    expect(effectiveFactor(3, 'linear')).toBe(3);
    expect(effectiveFactor(3, 'fixed')).toBe(1);
    expect(effectiveFactor(0.5, 'fixed')).toBe(1);
    expect(effectiveFactor(2, 'sublinear')).toBe(2);
    expect(effectiveFactor(1.5, 'sublinear')).toBe(1.5);
    expect(effectiveFactor(8, 'sublinear')).toBe(4);
    expect(effectiveFactor(0.5, 'sublinear')).toBe(0.5);
  });
  it('sublinear is continuous at 2 and always below linear above it', () => {
    expect(effectiveFactor(2.0001, 'sublinear')).toBeCloseTo(2, 3);
    for (let f = 2.1; f < 20; f += 0.7) expect(effectiveFactor(f, 'sublinear')).toBeLessThan(f);
  });
  it('display scales from the base value every time', () => {
    const flour = ing({ qty: 200, unit: 'g' });
    expect(displayIngredient(flour, 1.5, 'metric').qty).toBe('300');
    expect(displayIngredient(flour, 1, 'metric').qty).toBe('200');
    const salt = ing({ qty: 1, unit: 'tsp', scaling: 'sublinear' });
    const d = displayIngredient(salt, 8, 'metric');
    expect(d.qty).toBe('4');
    expect(d.scaledLess).toBe(true);
    expect(displayIngredient(salt, 2, 'metric').scaledLess).toBe(false);
  });
  it('scales then converts then rounds', () => {
    const butter = ing({ qty: 4, unit: 'oz' });
    const d = displayIngredient(butter, 2, 'metric');
    expect(d).toMatchObject({ qty: '225', unit: 'g', convertedFrom: '8\u00a0oz' });
  });
  it('to-taste ingredients have no number', () => {
    expect(displayIngredient(ing({ name: 'pepper' }), 3, 'us').qty).toBe('');
  });
  it('flags extreme factors', () => {
    expect(isExtremeFactor(3.01)).toBe(true);
    expect(isExtremeFactor(0.49)).toBe(true);
    expect(isExtremeFactor(3)).toBe(false);
    expect(isExtremeFactor(0.5)).toBe(false);
  });
  it('guesses sensible defaults', () => {
    expect(defaultScaling('fine sea salt')).toBe('sublinear');
    expect(defaultScaling('baking powder')).toBe('sublinear');
    expect(defaultScaling('dried chilli flakes')).toBe('sublinear');
    expect(defaultScaling('bay leaf')).toBe('fixed');
    expect(defaultScaling('nutmeg', 'pinch')).toBe('fixed');
    expect(defaultScaling('plain flour')).toBe('linear');
    expect(defaultScaling('salted butter')).toBe('linear');
  });
});

import { unitText } from '../../src/lib/units';
describe('unitText', () => {
  it('pluralizes counted units only', () => {
    expect(unitText('clove', '2')).toBe('cloves');
    expect(unitText('clove', '1')).toBe('clove');
    expect(unitText('cup', '½')).toBe('cup');
    expect(unitText('cup', '1½')).toBe('cups');
    expect(unitText('cup', '12')).toBe('cups');
    expect(unitText('tbsp', '3')).toBe('tbsp');
    expect(unitText('g', '200')).toBe('g');
  });
});
