/**
 * Builds the alarm used by native timer notifications: a 16-bit mono WAV of bursts of three
 * high beeps, repeated. iOS plays notification sounds up to 30 seconds long.
 */

export const ALARM_FILE = 'simmer-alarm.wav';

export function alarmWav(seconds = 28, sampleRate = 16000): Uint8Array {
  const n = Math.round(seconds * sampleRate);
  const bytes = new Uint8Array(44 + n * 2);
  const v = new DataView(bytes.buffer);
  const ascii = (at: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(at + i, s.charCodeAt(i));
  };
  ascii(0, 'RIFF');
  v.setUint32(4, 36 + n * 2, true);
  ascii(8, 'WAVE');
  ascii(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  ascii(36, 'data');
  v.setUint32(40, n * 2, true);

  // One burst every 1.3 s: beeps at 0, 0.22 and 0.44 s, the last one higher and longer.
  const beeps: [start: number, length: number, freq: number][] = [
    [0, 0.14, 1760],
    [0.22, 0.14, 1760],
    [0.44, 0.22, 2093],
  ];
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate;
    const inBurst = t % 1.3;
    let sample = 0;
    for (const [start, length, freq] of beeps) {
      const local = inBurst - start;
      if (local >= 0 && local < length) {
        const edge = Math.min(1, local / 0.01, (length - local) / 0.01);
        // A square-ish wave (sine plus odd harmonics) cuts through kitchen noise.
        const w = 2 * Math.PI * freq * local;
        sample = edge * 0.55 * (Math.sin(w) + Math.sin(3 * w) / 3 + Math.sin(5 * w) / 5);
      }
    }
    v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, sample)) * 32767, true);
  }
  return bytes;
}

export function toBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}
