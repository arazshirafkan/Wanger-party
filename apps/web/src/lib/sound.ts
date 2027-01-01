import { usePrefs } from './prefs.ts';

let audio: AudioContext | null = null;
const SEMITONE: Record<string, number> = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 };
/** "F#4" → Hz. */
export function frequency(note: string): number {
  const m = /^([A-G])([#b]?)(\d)$/.exec(note);
  if (!m) return 0;
  const semis = SEMITONE[m[1]!]! + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (Number(m[3]) - 4) * 12;
  return 440 * 2 ** (semis / 12);
}
function context(): AudioContext {
  audio ??= new AudioContext();
  void audio.resume();
  return audio;
}
function tone(ctx: AudioContext, hz: number, at: number, length: number, volume: number): OscillatorNode {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.value = hz;
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(volume, at + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  osc.connect(gain).connect(ctx.destination);
  osc.start(at);
  osc.stop(at + length);
  return osc;
}
/** Plays "C4:1 -:1 …" and returns a function that stops it. */
export function playMelody(notes: string, tempo: number, onEnd: () => void): () => void {
  const ctx = context();
  const beat = 60 / tempo;
  let at = ctx.currentTime + 0.08;
  const voices: OscillatorNode[] = [];
  for (const part of notes.split(/\s+/)) {
    const [note, beats] = part.split(':') as [string, string];
    const length = Number(beats) * beat;
    const hz = frequency(note);
    if (hz) voices.push(tone(ctx, hz, at, length * 0.95, 0.3));
    at += length;
  }
  const timer = setTimeout(onEnd, (at - ctx.currentTime) * 1000);
  return () => {
    clearTimeout(timer);
    for (const v of voices) v.stop();
  };
}
const CUES = {
  turn: { notes: ['G5'], buzz: [60] },
  win: { notes: ['C5', 'E5', 'G5', 'C6'], buzz: [40, 60, 40, 60, 120] },
  right: { notes: ['E5', 'A5'], buzz: [35] },
  wrong: { notes: ['E4', 'C4'], buzz: [120, 60, 120] },
  tick: { notes: ['C6'], buzz: [15] },
} satisfies Record<string, { notes: string[]; buzz: number[] }>;
export type Cue = keyof typeof CUES;
/** Short sound and buzz. Each can be turned off in Settings. */
export function cue(kind: Cue): void {
  const { sound, vibration } = usePrefs.getState();
  const { notes, buzz } = CUES[kind];
  // Not available on iPhones and most computers.
  if (vibration && typeof navigator.vibrate === 'function') navigator.vibrate(buzz);
  if (!sound) return;
  try {
    const ctx = context();
    const length = kind === 'tick' ? 0.07 : 0.25;
    notes.forEach((x, i) => tone(ctx, frequency(x), ctx.currentTime + i * 0.11, length, kind === 'tick' ? 0.05 : 0.12));
  } catch {
    // Browsers refuse audio before the first tap; a missed cue is harmless.
  }
}
