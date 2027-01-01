import { sql } from 'drizzle-orm';
import { schema, type Db } from '@wanger/database';

/** Counts kept in memory and flushed as daily totals. No identifiers are recorded. */
export class Metrics {
  private pending = new Map<string, { metric: string; dimension: string; count: number; total: number }>();
  private totals = new Map<string, number>();
  private latencies: number[] = [];

  track(metric: string, dimension = '', total = 0): void {
    const key = `${metric}|${dimension}`;
    const row = this.pending.get(key) ?? { metric, dimension, count: 0, total: 0 };
    row.count++;
    row.total += Math.round(total);
    this.pending.set(key, row);
    this.totals.set(key, (this.totals.get(key) ?? 0) + 1);
  }
  /** Time spent applying a game action, in milliseconds. */
  latency(ms: number): void {
    this.latencies.push(ms);
    if (this.latencies.length > 2000) this.latencies.splice(0, 1000);
  }
  percentile(p: number): number {
    if (!this.latencies.length) return 0;
    const s = [...this.latencies].sort((a, b) => a - b);
    return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))]!;
  }
  async flush(db: Db): Promise<void> {
    const rows = [...this.pending.values()];
    if (!rows.length) return;
    this.pending.clear();
    const t = schema.analyticsDaily;
    const day = new Date().toISOString().slice(0, 10);
    await db
      .insert(t)
      .values(rows.map((r) => ({ day, ...r })))
      .onConflictDoUpdate({
        target: [t.day, t.metric, t.dimension],
        set: { count: sql`${t.count} + excluded.count`, total: sql`${t.total} + excluded.total` },
      });
  }
  /** Prometheus text format. */
  render(gauges: Record<string, number>): string {
    const lines = Object.entries(gauges).map(([k, v]) => `wanger_${k} ${v}`);
    for (const p of [50, 95, 99]) lines.push(`wanger_action_ms{quantile="0.${p}"} ${this.percentile(p).toFixed(3)}`);
    for (const [key, n] of this.totals) {
      const [metric, dimension] = key.split('|');
      lines.push(`wanger_events_total{event="${metric}",dimension="${dimension}"} ${n}`);
    }
    return lines.join('\n') + '\n';
  }
}
