import type { FastifyRequest } from 'fastify';
import { z } from 'zod';
import { AppError, hasPermission, type Permission, type Role } from '@wanger/shared';

export interface AuthUser {
  id: string;
  role: Role;
  isGuest: boolean;
  sessionId: string;
  displayName: string;
  avatar: string;
  suspendedUntil: Date | null;
}
declare module 'fastify' {
  interface FastifyRequest {
    user: AuthUser | null;
  }
}

/** Validates untrusted input and reports the first offending field, never the value. */
export function parse<T extends z.ZodType>(schema: T, input: unknown): z.output<T> {
  const result = schema.safeParse(input ?? {});
  if (result.success) return result.data;
  throw new AppError('VALIDATION', 400, { field: result.error.issues[0]?.path.join('.') ?? '' });
}
export function requireUser(req: FastifyRequest): AuthUser {
  if (!req.user) throw new AppError('UNAUTHENTICATED', 401);
  if (req.user.suspendedUntil && req.user.suspendedUntil > new Date()) throw new AppError('ACCOUNT_SUSPENDED', 403);
  return req.user;
}
/** For features that need a lasting identity, such as friends. */
export function requireAccount(req: FastifyRequest): AuthUser {
  const user = requireUser(req);
  if (user.isGuest) throw new AppError('ACCOUNT_REQUIRED', 403);
  return user;
}
/** Answers 404 to people without access, so the admin surface is not advertised. */
export function requirePermission(req: FastifyRequest, permission: Permission): AuthUser {
  const user = requireUser(req);
  if (!hasPermission(user.role, permission)) throw new AppError('NOT_FOUND', 404);
  return user;
}
export const uuidParam = (req: FastifyRequest, key = 'id'): string =>
  parse(z.object({ [key]: z.uuid() }), req.params)[key] as string;
export const pageQuery = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  q: z.string().trim().max(80).default(''),
  status: z.string().max(20).default(''),
});
export const PAGE_SIZE = 25;
