import { ApiError } from './api.ts';

/** Enough to notice a broken release; one broken page must not send hundreds of reports. */
const MAX_REPORTS = 5;
const sent = new Set<string>();

/** Tells the server about a crash. The address is sent without its query, which can hold a token. */
export function reportError(e: unknown): void {
  if (!import.meta.env.PROD || e instanceof ApiError) return;
  const error = e instanceof Error ? e : new Error(String(e));
  const message = error.message.slice(0, 1000) || error.name;
  if (sent.size >= MAX_REPORTS || sent.has(message)) return;
  sent.add(message);
  void fetch('/api/client-errors', {
    method: 'POST',
    keepalive: true,
    headers: { 'content-type': 'application/json', 'x-requested-with': 'wanger' },
    body: JSON.stringify({
      message,
      stack: (error.stack ?? '').slice(0, 6000),
      // Room and tournament codes are left out.
      where: '/' + (location.pathname.split('/')[1] ?? ''),
    }),
  }).catch(() => undefined);
}
export function watchErrors(): void {
  addEventListener('error', (e) => e.error && reportError(e.error));
  addEventListener('unhandledrejection', (e) => reportError(e.reason));
}
