/**
 * The Aero scene behind the app: a lens-flared sun, drifting clouds, sparkles, a lake with
 * waves and goldfish, butterflies and rising bubbles. Purely decorative, drawn in SVG and CSS.
 */

const BUBBLES: [left: number, size: number, duration: number, delay: number][] = [
  [4, 46, 19, 0],
  [14, 18, 13, -6],
  [23, 70, 24, -14],
  [35, 26, 16, -3],
  [47, 34, 21, -11],
  [58, 14, 12, -8],
  [66, 58, 26, -2],
  [76, 22, 15, -12],
  [85, 40, 20, -5],
  [93, 16, 14, -9],
  [9, 28, 22, -17],
  [53, 50, 28, -20],
];

const SPARKLES: [x: number, y: number, s: number, delay: number][] = [
  [60, 90, 1, 0],
  [300, 150, 0.7, -0.8],
  [150, 40, 0.6, -1.6],
  [360, 260, 0.9, -0.4],
  [40, 330, 0.5, -2.1],
  [250, 380, 0.75, -1.2],
  [110, 210, 0.55, -2.6],
  [210, 120, 0.45, -0.2],
];

function Cloud({ x, y, s, cls }: { x: number; y: number; s: number; cls: string }) {
  return (
    <g class={cls}>
      <g transform={`translate(${x} ${y}) scale(${s})`}>
        <ellipse cx="0" cy="12" rx="62" ry="18" fill="url(#cloudShade)" />
        <circle cx="-28" cy="0" r="22" fill="url(#cloud)" />
        <circle cx="4" cy="-12" r="30" fill="url(#cloud)" />
        <circle cx="34" cy="2" r="20" fill="url(#cloud)" />
        <ellipse cx="2" cy="10" rx="58" ry="14" fill="url(#cloud)" />
      </g>
    </g>
  );
}

function Fish({ cls, hue }: { cls: string; hue: 'gold' | 'coral' | 'blue' }) {
  const body =
    hue === 'gold' ? 'url(#fishGold)' : hue === 'coral' ? 'url(#fishCoral)' : 'url(#fishBlue)';
  return (
    <g class={`fish ${cls}`}>
      <g class="fish-body">
        <path d="M-22 0 L-36 -11 L-32 0 L-36 11 Z" fill={body} opacity="0.9" class="fish-tail" />
        <ellipse cx="0" cy="0" rx="24" ry="12" fill={body} />
        <path d="M-6 -11 Q2 -22 12 -10 Z" fill={body} opacity="0.85" />
        <path d="M-2 -11 Q-6 0 -2 11" stroke="#fff" stroke-width="3" fill="none" opacity="0.85" />
        <ellipse cx="4" cy="-5" rx="14" ry="4" fill="#fff" opacity="0.45" />
        <circle cx="14" cy="-2" r="3.2" fill="#fff" />
        <circle cx="15" cy="-2" r="1.7" fill="#0b2b45" />
      </g>
    </g>
  );
}

function Butterfly({ cls }: { cls: string }) {
  return (
    <g class={`butterfly ${cls}`}>
      <g class="wing wing-l">
        <path d="M0 0 C-14 -20 -30 -12 -24 2 C-30 12 -16 20 0 4 Z" fill="url(#wing)" />
      </g>
      <g class="wing wing-r">
        <path d="M0 0 C14 -20 30 -12 24 2 C30 12 16 20 0 4 Z" fill="url(#wing)" />
      </g>
      <ellipse cx="0" cy="2" rx="2" ry="8" fill="#0b2b45" />
    </g>
  );
}

export function AeroScene() {
  return (
    <div class="scene" aria-hidden="true">
      <svg class="scene-sky" viewBox="0 0 400 800" preserveAspectRatio="xMidYMid slice">
        <defs>
          <radialGradient id="flare" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stop-color="#ffffff" stop-opacity="1" />
            <stop offset="0.25" stop-color="#fffbe0" stop-opacity="0.9" />
            <stop offset="1" stop-color="#ffffff" stop-opacity="0" />
          </radialGradient>
          <radialGradient id="ring" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0.7" stop-color="#ffffff" stop-opacity="0" />
            <stop offset="0.88" stop-color="#bff3ff" stop-opacity="0.55" />
            <stop offset="1" stop-color="#ffffff" stop-opacity="0" />
          </radialGradient>
          <radialGradient id="ghost" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stop-color="#a6ff8a" stop-opacity="0.35" />
            <stop offset="1" stop-color="#5cd6ff" stop-opacity="0" />
          </radialGradient>
          <radialGradient id="cloud" cx="0.45" cy="0.3" r="0.75">
            <stop offset="0" stop-color="#ffffff" />
            <stop offset="0.7" stop-color="#f4fbff" />
            <stop offset="1" stop-color="#d6efff" />
          </radialGradient>
          <radialGradient id="cloudShade" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stop-color="#7cc7f0" stop-opacity="0.45" />
            <stop offset="1" stop-color="#7cc7f0" stop-opacity="0" />
          </radialGradient>
          <linearGradient id="wing" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#9ff3ff" />
            <stop offset="0.5" stop-color="#2fa9ff" />
            <stop offset="1" stop-color="#7a5cff" />
          </linearGradient>
          <radialGradient id="sparkle" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stop-color="#ffffff" />
            <stop offset="1" stop-color="#ffffff" stop-opacity="0" />
          </radialGradient>
        </defs>

        <g class="flare">
          <circle cx="352" cy="36" r="120" fill="url(#flare)" />
          <circle cx="352" cy="36" r="60" fill="url(#ring)" />
          <circle cx="290" cy="110" r="16" fill="url(#ghost)" />
          <circle cx="240" cy="172" r="7" fill="url(#ghost)" />
          <circle cx="190" cy="232" r="26" fill="url(#ghost)" />
          <polygon
            points="120,300 132,293 144,300 144,314 132,321 120,314"
            fill="#c8f6ff"
            opacity="0.25"
          />
        </g>

        <Cloud x={70} y={120} s={0.9} cls="cloud cloud-a" />
        <Cloud x={260} y={200} s={0.65} cls="cloud cloud-b" />
        <Cloud x={130} y={300} s={0.5} cls="cloud cloud-c" />

        {SPARKLES.map(([x, y, s, d], i) => (
          <g key={i} transform={`translate(${x} ${y}) scale(${s})`}>
            <g class="sparkle" style={`animation-delay:${d}s`}>
              <circle r="10" fill="url(#sparkle)" opacity="0.7" />
              <path d="M0 -18 L3 -3 L18 0 L3 3 L0 18 L-3 3 L-18 0 L-3 -3 Z" fill="#ffffff" />
            </g>
          </g>
        ))}

        <g transform="translate(90 420)">
          <Butterfly cls="bf-a" />
        </g>
        <g transform="translate(320 360) scale(0.7)">
          <Butterfly cls="bf-b" />
        </g>
      </svg>

      <svg class="scene-lake" viewBox="0 0 400 140" preserveAspectRatio="none">
        <defs>
          <linearGradient id="water" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#5fe0ff" stop-opacity="0.85" />
            <stop offset="0.5" stop-color="#14a8e8" stop-opacity="0.9" />
            <stop offset="1" stop-color="#0a6fb8" />
          </linearGradient>
        </defs>
        <rect x="0" y="22" width="400" height="118" fill="url(#water)" />
        <g class="wave wave-back">
          <path
            d="M0 26 Q25 14 50 26 T100 26 T150 26 T200 26 T250 26 T300 26 T350 26 T400 26 T450 26 T500 26 T550 26 T600 26 T650 26 T700 26 T750 26 T800 26 V40 H0 Z"
            fill="#9bf0ff"
            opacity="0.6"
          />
        </g>
        <g class="wave wave-front">
          <path
            d="M0 24 Q25 34 50 24 T100 24 T150 24 T200 24 T250 24 T300 24 T350 24 T400 24 T450 24 T500 24 T550 24 T600 24 T650 24 T700 24 T750 24 T800 24 V30 H0 Z"
            fill="#ffffff"
            opacity="0.75"
          />
        </g>
        <path
          d="M30 70 Q60 64 90 70 M160 96 Q200 88 240 96 M300 62 Q330 56 360 62"
          stroke="#ffffff"
          stroke-width="2"
          opacity="0.35"
          fill="none"
        />
      </svg>

      <svg class="scene-fish" viewBox="0 0 400 140" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="fishGold" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#ffd35c" />
            <stop offset="1" stop-color="#ff7a1a" />
          </linearGradient>
          <linearGradient id="fishCoral" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#ff9ab0" />
            <stop offset="1" stop-color="#ff3d6e" />
          </linearGradient>
          <linearGradient id="fishBlue" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#9ff3ff" />
            <stop offset="1" stop-color="#1c8fe0" />
          </linearGradient>
        </defs>
        <g transform="translate(0 70)">
          <Fish cls="fish-a" hue="gold" />
        </g>
        <g transform="translate(0 104) scale(0.7)">
          <Fish cls="fish-b" hue="coral" />
        </g>
        <g transform="translate(0 86) scale(0.55)">
          <Fish cls="fish-c" hue="blue" />
        </g>
      </svg>

      <div class="bubbles">
        {BUBBLES.map(([left, size, duration, delay], i) => (
          <span key={i} style={`--x:${left}vw;--d:${size}px;--t:${duration}s;--w:${delay}s`} />
        ))}
      </div>
    </div>
  );
}
