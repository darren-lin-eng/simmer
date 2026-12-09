import type { Ingredient, Scaling } from './schema';
import { convertQty, formatQty, type UnitSystem } from './units';

export function scaleFactor(baseServings: number, targetServings: number): number {
  if (baseServings <= 0 || targetServings <= 0) return 1;
  return targetServings / baseServings;
}

/**
 * Effective multiplier for one ingredient.
 * Sublinear ingredients follow the main factor up to 2, then grow with the square root,
 * so the curve has no jump at 2: 2 · √(factor / 2).
 */
export function effectiveFactor(factor: number, scaling: Scaling): number {
  if (scaling === 'fixed') return 1;
  if (scaling === 'sublinear' && factor > 2) return 2 * Math.sqrt(factor / 2);
  return factor;
}

/** True when this ingredient was scaled by less than the rest of the recipe. */
export function isScaledLess(factor: number, scaling: Scaling): boolean {
  return scaling === 'sublinear' && factor > 2;
}

const SUBLINEAR = [
  /\bsalt\b/,
  /baking (powder|soda)/,
  /bicarbonate/,
  /\byeast\b/,
  /\bchil(l)?i/,
  /cayenne/,
  /\bpepper flakes?\b/,
  /chipotle/,
  /\bsaffron\b/,
  /\bcloves? \(spice\)|ground cloves?/,
  /\bfrying oil\b|oil for (deep[- ])?frying|\boil,? for frying/,
];

const FIXED = [/\bbay lea(f|ves)\b/, /\bpinch\b/, /\bstar anise\b/, /\bcinnamon stick\b/];

/** A sensible default scaling rule from the ingredient's name and unit. Editable per ingredient. */
export function defaultScaling(name: string, unit?: string): Scaling {
  const n = name.toLowerCase();
  const u = (unit ?? '').toLowerCase();
  if (u === 'pinch' || u === 'dash' || FIXED.some((re) => re.test(n))) return 'fixed';
  if (SUBLINEAR.some((re) => re.test(n))) return 'sublinear';
  return 'linear';
}

export type DisplayQty = {
  /** Formatted number, such as "1½" or "250". Empty when there is no quantity. */
  qty: string;
  unit: string | undefined;
  /** Original amount when a unit conversion was applied, such as "8 oz". */
  convertedFrom?: string;
  scaledLess: boolean;
};

/** Scales from the stored base quantity, converts units, then formats. Never scales a scaled value. */
export function displayIngredient(ing: Ingredient, factor: number, system: UnitSystem): DisplayQty {
  if (ing.qty === undefined) {
    return { qty: '', unit: ing.unit, scaledLess: false };
  }
  const scaled = ing.qty * effectiveFactor(factor, ing.scaling);
  const conv = convertQty(scaled, ing.unit, system);
  const out: DisplayQty = {
    qty: formatQty(conv.qty, conv.unit),
    unit: conv.unit,
    scaledLess: isScaledLess(factor, ing.scaling),
  };
  if (conv.from !== undefined) out.convertedFrom = conv.from;
  return out;
}

/** True when cooking times and pan sizes will not follow the scale. */
export function isExtremeFactor(factor: number): boolean {
  return factor > 3 || factor < 0.5;
}
