/**
 * sfc32 with a 128-bit seed. The seed comes from the platform CSPRNG, so hidden
 * roles cannot be recovered by brute-forcing a small seed, while a saved game
 * still replays deterministically.
 */
export type RngState = [number, number, number, number];

export class Rng {
  constructor(private s: RngState) {}

  static seed(): RngState {
    const a = new Uint32Array(4);
    globalThis.crypto.getRandomValues(a);
    return [a[0]!, a[1]!, a[2]!, a[3]!];
  }
  /** Current state, for serialization. */
  get state(): RngState {
    return [...this.s];
  }
  next(): number {
    let [a, b, c, d] = this.s;
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) | 0;
    this.s = [a, b, c, d];
    return (t >>> 0) / 4294967296;
  }
  /** Integer in [0, n). */
  int(n: number): number {
    return Math.floor(this.next() * n);
  }
  pick<T>(items: readonly T[]): T {
    if (!items.length) throw new Error('pick from empty list');
    return items[this.int(items.length)]!;
  }
  shuffle<T>(items: readonly T[]): T[] {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i--) {
      const j = this.int(i + 1);
      [out[i], out[j]] = [out[j]!, out[i]!];
    }
    return out;
  }
  sample<T>(items: readonly T[], n: number): T[] {
    return this.shuffle(items).slice(0, n);
  }
}
