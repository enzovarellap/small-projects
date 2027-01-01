/** Seeded generator (sfc32). State is four integers so a save resumes the exact same sequence. */
export class Rng {
  constructor(public s: number[]) {}
  static fromSeed(seed: number): Rng {
    let a = seed >>> 0;
    const next = () => { a = (a + 0x9e3779b9) | 0; let t = a ^ (a >>> 16); t = Math.imul(t, 0x21f0aaad); t ^= t >>> 15; t = Math.imul(t, 0x735a2d97); return (t ^ (t >>> 15)) >>> 0; };
    const r = new Rng([next(), next(), next(), 1]);
    for (let i = 0; i < 12; i++) r.next();
    return r;
  }
  /** [0, 1) */
  next(): number {
    const s = this.s; let a = s[0]! | 0; let b = s[1]! | 0; let c = s[2]! | 0; let d = s[3]! | 0;
    const t = (((a + b) | 0) + d) | 0; d = (d + 1) | 0; a = b ^ (b >>> 9); b = (c + (c << 3)) | 0; c = (c << 21) | (c >>> 11); c = (c + t) | 0;
    s[0] = a; s[1] = b; s[2] = c; s[3] = d;
    return (t >>> 0) / 4294967296;
  }
  /** integer, both ends included */
  int(lo: number, hi: number): number { return lo + Math.floor(this.next() * (hi - lo + 1)); }
  range(lo: number, hi: number): number { return lo + this.next() * (hi - lo); }
  chance(p: number): boolean { return this.next() < p; }
  pick<T>(a: readonly T[]): T { return a[Math.floor(this.next() * a.length)]!; }
  weighted<T>(items: readonly T[], w: (t: T, i: number) => number): T {
    let sum = 0; for (let i = 0; i < items.length; i++) sum += Math.max(0, w(items[i]!, i));
    let r = this.next() * sum;
    for (let i = 0; i < items.length; i++) { r -= Math.max(0, w(items[i]!, i)); if (r < 0) return items[i]!; }
    return items[items.length - 1]!;
  }
  normal(mean = 0, sd = 1): number { return mean + sd * Math.sqrt(-2 * Math.log(1 - this.next())) * Math.cos(2 * Math.PI * this.next()); }
  shuffle<T>(a: T[]): T[] { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.next() * (i + 1)); [a[i], a[j]] = [a[j]!, a[i]!]; } return a; }
}
