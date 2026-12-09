/** Parsing and kitchen-style formatting of quantities. */

const VULGAR: Record<string, number> = {
  '½': 1 / 2,
  '⅓': 1 / 3,
  '⅔': 2 / 3,
  '¼': 1 / 4,
  '¾': 3 / 4,
  '⅕': 1 / 5,
  '⅖': 2 / 5,
  '⅗': 3 / 5,
  '⅘': 4 / 5,
  '⅙': 1 / 6,
  '⅚': 5 / 6,
  '⅛': 1 / 8,
  '⅜': 3 / 8,
  '⅝': 5 / 8,
  '⅞': 7 / 8,
};

export type QtyParse = { ok: true; value: number | undefined } | { ok: false; message: string };

/**
 * Accepts "1/2", "1 1/2", "0.5", "0,5", "½", "1½", "1 ½".
 * Empty input means "to taste" (undefined). Ranges such as "1-2" are rejected.
 */
export function parseQty(input: string): QtyParse {
  const raw = input.trim();
  if (raw === '') return { ok: true, value: undefined };

  if (/^\d+(?:[.,]\d+)?\s*[-–—]\s*\d/.test(raw) || /\bto\b/i.test(raw)) {
    return {
      ok: false,
      message: 'Use one number. Put a range such as “1–2” in the prep field.',
    };
  }

  let s = raw.replace(/,/g, '.');
  // Split a trailing vulgar fraction off a whole number: "1½" -> "1 ½".
  s = s.replace(/(\d)([½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞])/g, '$1 $2');
  const parts = s.split(/\s+/);
  if (parts.length > 2) return invalid(raw);

  let total = 0;
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i] ?? '';
    const v = parsePart(p);
    if (v === undefined) return invalid(raw);
    // Only the first part may be a whole number; the second must be a fraction.
    if (i === 1 && !(p.includes('/') || p in VULGAR)) return invalid(raw);
    total += v;
  }
  if (!Number.isFinite(total) || total <= 0) {
    return {
      ok: false,
      message: 'Quantity must be more than zero. Leave it empty for “to taste”.',
    };
  }
  if (total > 100000) return { ok: false, message: 'Quantity is too large.' };
  return { ok: true, value: total };
}

function parsePart(p: string): number | undefined {
  if (p in VULGAR) return VULGAR[p];
  if (/^\d+(?:\.\d+)?$/.test(p) || /^\.\d+$/.test(p)) return Number(p);
  const m = /^(\d+)\/(\d+)$/.exec(p);
  if (m) {
    const d = Number(m[2]);
    if (d === 0) return undefined;
    return Number(m[1]) / d;
  }
  return undefined;
}

function invalid(raw: string): QtyParse {
  return {
    ok: false,
    message: `“${raw}” is not a quantity. Try 2, 0.5, 1/2 or 1 1/2.`,
  };
}

/** Candidate fractional parts: eighths plus thirds. */
const FRACTIONS: [number, string][] = [
  [0, ''],
  [1 / 8, '⅛'],
  [1 / 4, '¼'],
  [1 / 3, '⅓'],
  [3 / 8, '⅜'],
  [1 / 2, '½'],
  [5 / 8, '⅝'],
  [2 / 3, '⅔'],
  [3 / 4, '¾'],
  [7 / 8, '⅞'],
  [1, ''],
];

/**
 * Formats a count or volume as a kitchen number: ½, 1¼, ⅓, 2½.
 * Snaps to the nearest eighth, or to a third when that is closer.
 * Never returns "0" for a positive value.
 */
export function formatFraction(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0';
  if (value >= 20) return String(Math.round(value));
  if (value >= 10) {
    const h = Math.round(value * 2) / 2;
    return Number.isInteger(h) ? String(h) : `${Math.floor(h)}½`;
  }
  let whole = Math.floor(value);
  const frac = value - whole;
  let best = FRACTIONS[0] as [number, string];
  for (const f of FRACTIONS) {
    if (Math.abs(f[0] - frac) < Math.abs(best[0] - frac) - 1e-9) best = f;
  }
  if (best[0] === 1) {
    whole += 1;
    best = FRACTIONS[0] as [number, string];
  }
  if (whole === 0 && best[1] === '') return '⅛';
  if (whole === 0) return best[1];
  return `${whole}${best[1]}`;
}

/**
 * Formats a weight or liquid measure in grams or millilitres:
 * nearest 5 above 100, nearest 1 from 10 to 100, one decimal below 10.
 */
export function formatMetric(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0';
  if (value > 100) return String(Math.round(value / 5) * 5);
  if (value >= 10) return String(Math.round(value));
  const r = Math.round(value * 10) / 10;
  if (r === 0) return '0.1';
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
}

/** Kilograms and litres: up to two decimals, trailing zeros trimmed. */
export function formatLarge(value: number): string {
  const r = Math.round(value * 100) / 100;
  if (r === 0) return '0.01';
  return String(r);
}

/** Converts a stored number back into text for an editor field. */
export function qtyToInput(value: number | undefined): string {
  if (value === undefined) return '';
  if (Number.isInteger(value)) return String(value);
  const whole = Math.floor(value);
  const frac = value - whole;
  for (const [f, glyph] of FRACTIONS) {
    if (glyph && Math.abs(f - frac) < 1e-6)
      return whole ? `${whole} ${toSlash(glyph)}` : toSlash(glyph);
  }
  return String(Math.round(value * 1000) / 1000);
}

function toSlash(glyph: string): string {
  const map: Record<string, string> = {
    '⅛': '1/8',
    '¼': '1/4',
    '⅓': '1/3',
    '⅜': '3/8',
    '½': '1/2',
    '⅝': '5/8',
    '⅔': '2/3',
    '¾': '3/4',
    '⅞': '7/8',
  };
  return map[glyph] ?? glyph;
}
