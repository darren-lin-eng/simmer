import { formatFraction, formatLarge, formatMetric } from './fractions';

export type UnitSystem = 'metric' | 'us';

const ALIASES: Record<string, string> = {
  g: 'g',
  gr: 'g',
  gram: 'g',
  grams: 'g',
  gramme: 'g',
  grammes: 'g',
  kg: 'kg',
  kilo: 'kg',
  kilos: 'kg',
  kilogram: 'kg',
  kilograms: 'kg',
  ml: 'ml',
  millilitre: 'ml',
  millilitres: 'ml',
  milliliter: 'ml',
  milliliters: 'ml',
  l: 'l',
  litre: 'l',
  litres: 'l',
  liter: 'l',
  liters: 'l',
  oz: 'oz',
  ounce: 'oz',
  ounces: 'oz',
  lb: 'lb',
  lbs: 'lb',
  pound: 'lb',
  pounds: 'lb',
  'fl oz': 'fl oz',
  'fl. oz': 'fl oz',
  'fl.oz': 'fl oz',
  floz: 'fl oz',
  'fluid ounce': 'fl oz',
  'fluid ounces': 'fl oz',
  cup: 'cup',
  cups: 'cup',
  tbsp: 'tbsp',
  tbs: 'tbsp',
  tablespoon: 'tbsp',
  tablespoons: 'tbsp',
  tsp: 'tsp',
  teaspoon: 'tsp',
  teaspoons: 'tsp',
};

/** Lower-cases and maps common spellings to one short form. Unknown units pass through. */
export function normalizeUnit(unit: string | undefined): string | undefined {
  if (unit === undefined) return undefined;
  const u = unit.trim().replace(/\s+/g, ' ');
  if (u === '') return undefined;
  return ALIASES[u.toLowerCase()] ?? u;
}

const GRAMS_PER_OZ = 28.349523125;
const ML_PER_FL_OZ = 29.5735295625;
/** US customary cup as used in recipes. */
export const ML_PER_CUP = 240;

/** Formats a quantity using the rounding rule for its unit. */
export function formatQty(qty: number, unit: string | undefined): string {
  const u = normalizeUnit(unit);
  if (u === 'g' || u === 'ml') return formatMetric(qty);
  if (u === 'kg' || u === 'l') return formatLarge(qty);
  return formatFraction(qty);
}

export type Converted = {
  qty: number;
  unit: string | undefined;
  /** Original text, such as "8 oz", when a conversion happened. */
  from?: string;
};

/**
 * Converts only between unambiguous pairs: g/oz, ml/fl oz, cup/ml.
 * Counted items and every other unit are returned unchanged.
 */
export function convertQty(qty: number, unit: string | undefined, system: UnitSystem): Converted {
  const u = normalizeUnit(unit);
  const shown = formatQty(qty, u);
  const from = `${shown}\u00a0${u ? unitText(u, shown) : ''}`.trim();
  if (system === 'metric') {
    if (u === 'oz') return { qty: qty * GRAMS_PER_OZ, unit: 'g', from };
    if (u === 'fl oz') return { qty: qty * ML_PER_FL_OZ, unit: 'ml', from };
    if (u === 'cup') return { qty: qty * ML_PER_CUP, unit: 'ml', from };
  } else {
    if (u === 'g') return { qty: qty / GRAMS_PER_OZ, unit: 'oz', from };
    if (u === 'ml') {
      if (qty >= 60) return { qty: qty / ML_PER_CUP, unit: 'cup', from };
      return { qty: qty / ML_PER_FL_OZ, unit: 'fl oz', from };
    }
  }
  return { qty, unit: unit === undefined ? undefined : (u ?? unit) };
}

export function cToF(c: number): number {
  return (c * 9) / 5 + 32;
}
export function fToC(f: number): number {
  return ((f - 32) * 5) / 9;
}

const TEMP_RE = /(-?\d{1,3})\s?°\s?([CF])\b/g;

/** Rewrites oven temperatures written with a degree sign, rounding to the nearest 5 degrees. */
export function convertTemperatures(
  text: string,
  system: UnitSystem,
): { text: string; count: number } {
  let count = 0;
  const out = text.replace(TEMP_RE, (match, num: string, scale: string) => {
    const n = Number(num);
    if (system === 'us' && scale === 'C') {
      count++;
      return `${Math.round(cToF(n) / 5) * 5}\u00a0°F`;
    }
    if (system === 'metric' && scale === 'F') {
      count++;
      return `${Math.round(fToC(n) / 5) * 5}\u00a0°C`;
    }
    return match;
  });
  return { text: out, count };
}

const COUNT_PLURALS: Record<string, string> = {
  clove: 'cloves',
  cup: 'cups',
  tin: 'tins',
  can: 'cans',
  bunch: 'bunches',
  sprig: 'sprigs',
  slice: 'slices',
  stick: 'sticks',
  handful: 'handfuls',
  pinch: 'pinches',
  sheet: 'sheets',
  head: 'heads',
  stalk: 'stalks',
  piece: 'pieces',
  packet: 'packets',
  jar: 'jars',
  rasher: 'rashers',
};

/** "2 cloves", "1 clove", "½ cup". Abbreviations such as g, tbsp and oz never change. */
export function unitText(unit: string, formattedQty: string): string {
  const plural = COUNT_PLURALS[unit.toLowerCase()];
  if (!plural) return unit;
  // "1" and a bare fraction such as "½" are singular; "1½", "2" and "12" are plural.
  const singular = formattedQty === '1' || !/^\d/.test(formattedQty);
  return singular ? unit : plural;
}
