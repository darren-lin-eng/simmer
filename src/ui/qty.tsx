import type { ComponentChildren } from 'preact';

const GLYPHS: Record<string, [string, string]> = {
  '½': ['1', '2'],
  '⅓': ['1', '3'],
  '⅔': ['2', '3'],
  '¼': ['1', '4'],
  '¾': ['3', '4'],
  '⅛': ['1', '8'],
  '⅜': ['3', '8'],
  '⅝': ['5', '8'],
  '⅞': ['7', '8'],
};

/**
 * Shows a kitchen number such as "1½" with the fraction set in Plex Mono digits,
 * because the self-hosted Latin subset has no ⅓ or ⅛ glyphs.
 * Screen readers get the plain character, which VoiceOver reads as "one and a half".
 */
export function Num({ value }: { value: string }) {
  const last = value.slice(-1);
  const g = GLYPHS[last];
  if (!g) return <>{value}</>;
  const whole = value.slice(0, -1);
  return (
    <>
      <span aria-hidden="true">
        {whole}
        <span class="frac">
          <sup>{g[0]}</sup>⁄<sub>{g[1]}</sub>
        </span>
      </span>
      <span class="sr-only">{value}</span>
    </>
  );
}

export function Time({
  ms,
  children,
  title,
}: {
  ms: number;
  children: ComponentChildren;
  title?: string;
}) {
  return (
    <time dateTime={new Date(ms).toISOString()} title={title}>
      {children}
    </time>
  );
}
