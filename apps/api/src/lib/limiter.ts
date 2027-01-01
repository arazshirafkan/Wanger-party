/**
 * Fixed-window counter for rules the HTTP plugin cannot express, such as
 * "failed room lookups". The interface is async-friendly so a shared store can
 * replace it if the API is ever scaled out.
 */
export class Limiter {
  private hits = new Map<string, { count: number; resetAt: number }>();
  constructor(
    private max: number,
    private windowMs: number,
  ) {}
  blocked(key: string): boolean {
    const h = this.hits.get(key);
    return h !== undefined && h.resetAt > Date.now() && h.count >= this.max;
  }
  hit(key: string): void {
    const now = Date.now();
    const h = this.hits.get(key);
    if (h && h.resetAt > now) h.count++;
    else this.hits.set(key, { count: 1, resetAt: now + this.windowMs });
    if (this.hits.size > 50_000) this.prune(now);
  }
  clear(key: string): void {
    this.hits.delete(key);
  }
  private prune(now: number) {
    for (const [k, v] of this.hits) if (v.resetAt <= now) this.hits.delete(k);
  }
}
