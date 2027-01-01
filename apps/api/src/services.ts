import type { Db } from '@wanger/database';
import type { Env } from './config/env.ts';
import type { ContentService } from './lib/content.ts';
import type { Mailer } from './lib/mailer.ts';
import type { Metrics } from './lib/metrics.ts';
import type { ErrorReporter } from './lib/reporter.ts';
import type { RoomManager } from './realtime/manager.ts';

/** Shared dependencies, passed explicitly so tests can build isolated apps. */
export interface Services {
  env: Env;
  db: Db;
  mailer: Mailer;
  metrics: Metrics;
  reporter: ErrorReporter;
  content: ContentService;
  rooms: RoomManager;
}
