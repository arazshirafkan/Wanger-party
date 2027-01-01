import type { FastifyBaseLogger } from 'fastify';
import type { Metrics } from './metrics.ts';

export interface ErrorReport {
  /** Where it happened: an API request, a game rule, or a browser. */
  source: 'api' | 'game' | 'browser' | 'process';
  message: string;
  stack?: string;
  /** Route, game id or page path. Never a full address, which could hold a token. */
  where?: string;
}
const REPEAT_MS = 10 * 60_000;
const TIMEOUT_MS = 5000;

/**
 * One place every unexpected error passes through. It is always logged and
 * counted; with ERROR_WEBHOOK_URL set it is also posted there as JSON, which is
 * enough to connect an alerting or error-tracking service.
 */
export class ErrorReporter {
  private sent = new Map<string, number>();
  constructor(
    private log: FastifyBaseLogger,
    private metrics: Metrics,
    private webhook?: string,
  ) {}

  capture(source: ErrorReport['source'], error: unknown, where = ''): void {
    const e = error instanceof Error ? error : new Error(String(error));
    this.report({ source, message: e.message, stack: e.stack, where });
  }
  report(r: ErrorReport): void {
    const report = { ...r, message: scrub(r.message).slice(0, 300), stack: scrub(r.stack ?? '').slice(0, 3000) };
    this.metrics.track('error', r.source);
    this.log.error({ report }, 'unexpected error');
    if (!this.webhook || !this.fresh(`${r.source}|${report.message}|${r.where}`)) return;
    void fetch(this.webhook, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ app: 'wanger-party', at: new Date().toISOString(), ...report }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    }).then(
      (res) => void (res.ok || this.log.warn({ status: res.status }, 'error webhook refused a report')),
      () => this.log.warn('error webhook could not be reached'),
    );
  }
  /** The same error is forwarded once per ten minutes, so a fault in a loop does not flood the receiver. */
  private fresh(key: string): boolean {
    const now = Date.now();
    if (now - (this.sent.get(key) ?? 0) < REPEAT_MS) return false;
    this.sent.delete(key);
    this.sent.set(key, now);
    if (this.sent.size > 500) this.sent.delete(this.sent.keys().next().value!);
    return true;
  }
}
/** Removes what could identify a person or open an account: emails, query strings, long tokens. */
export const scrub = (s: string): string =>
  s
    .replace(/[^\s@/:"'<>()]+@[^\s@/"'<>()]+\.[a-z]{2,}/gi, '[email]')
    .replace(/\?[^\s:)"']+/g, '?…')
    .replace(/\b[\w-]{32,}\b/g, '[token]');
