/**
 * Alarm sound generated with an oscillator, so no audio file is needed.
 * iOS only allows sound after a tap, so unlockAudio() must run inside a tap handler.
 */

type Listener = () => void;

let ctx: AudioContext | undefined;
let loop: ReturnType<typeof setInterval> | undefined;
const listeners = new Set<Listener>();

function emit() {
  for (const l of listeners) l();
}

export function onSoundChange(l: Listener): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function soundOn(): boolean {
  return ctx?.state === 'running';
}

/** Creates or resumes the audio context. Call from a tap or key handler. */
export function unlockAudio(): void {
  try {
    if (!ctx) {
      const AC =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      ctx.addEventListener('statechange', emit);
    }
    if (ctx.state !== 'running') {
      // Playing a silent buffer inside the gesture is what actually unlocks iOS Safari.
      const buf = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.start(0);
      ctx.resume().then(emit, emit);
    }
  } catch {
    // Audio is a nice-to-have; the screen flash and title still signal a finished timer.
  }
  emit();
}

function beep(at: number, freq: number, length: number) {
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'square';
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(0.35, at + 0.01);
  gain.gain.setValueAtTime(0.35, at + length - 0.03);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  osc.connect(gain).connect(ctx.destination);
  osc.start(at);
  osc.stop(at + length + 0.02);
}

/** One burst: three short high beeps. */
export function playBurst(): void {
  if (!ctx || ctx.state !== 'running') return;
  const t = ctx.currentTime + 0.02;
  beep(t, 1760, 0.14);
  beep(t + 0.22, 1760, 0.14);
  beep(t + 0.44, 2093, 0.22);
}

export function startAlarm(): void {
  if (loop !== undefined) return;
  playBurst();
  loop = setInterval(playBurst, 1300);
}

export function stopAlarm(): void {
  if (loop !== undefined) clearInterval(loop);
  loop = undefined;
}

export function alarmPlaying(): boolean {
  return loop !== undefined;
}
