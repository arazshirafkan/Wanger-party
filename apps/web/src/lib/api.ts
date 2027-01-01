import { ERROR_CODES, type ErrorCode } from '@wanger/shared';

export class ApiError extends Error {
  constructor(
    readonly code: ErrorCode | 'OFFLINE',
    readonly status: number,
    readonly params: Record<string, string | number> = {},
  ) {
    super(code);
  }
}
type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export async function api<T = void>(method: Method, url: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      credentials: 'same-origin',
      headers: { 'x-requested-with': 'wanger', ...(body !== undefined && { 'content-type': 'application/json' }) },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });
  } catch {
    throw new ApiError('OFFLINE', 0);
  }
  const isJson = res.headers.get('content-type')?.includes('json');
  const json = isJson ? ((await res.json()) as unknown) : undefined;
  if (!res.ok) {
    const e = (json as { error?: { code?: string; params?: Record<string, string | number> } } | undefined)?.error;
    const code = ERROR_CODES.includes(e?.code as ErrorCode) ? (e!.code as ErrorCode) : 'INTERNAL';
    throw new ApiError(code, res.status, e?.params);
  }
  return json as T;
}
