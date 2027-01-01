import { createStore, type StoreApi } from 'zustand/vanilla';
import type {
  ClientMessage,
  ErrorCode,
  GameEvent,
  GameSnapshot,
  Locale,
  Reaction,
  RoomCommand,
  RoomSnapshot,
  ServerMessage,
} from '@wanger/shared';
import { ApiError } from './api.ts';

export interface RoomState {
  status: 'connecting' | 'open' | 'reconnecting' | 'closed';
  room: RoomSnapshot | null;
  game: GameSnapshot | null;
  /** Server clock minus local clock. Countdown display only. */
  offset: number;
  closedReason: 'kicked' | 'left' | 'expired' | null;
}
const PING_MS = 15_000;
const SILENCE_MS = 35_000;
const REPLY_MS = 10_000;

interface SketchView {
  strokes?: { id: string; color: number; size: number; points: number[] }[];
  guesses?: { by: string; text: string }[];
}
/** Applies an increment to every seat's view, the way the server did to its own state. */
export function applyEvent(game: GameSnapshot, event: GameEvent): GameSnapshot {
  const views = Object.fromEntries(
    Object.entries(game.views).map(([seat, raw]) => {
      const v = raw as SketchView;
      const strokes = v.strokes ?? [];
      switch (event.kind) {
        case 'stroke': {
          const last = strokes.at(-1);
          const merged =
            last?.id === event.stroke.id
              ? [...strokes.slice(0, -1), { ...last, points: [...last.points, ...event.stroke.points] }]
              : [...strokes, event.stroke];
          return [seat, { ...v, strokes: merged }];
        }
        case 'undo':
          return [seat, { ...v, strokes: strokes.slice(0, -1) }];
        case 'clear':
          return [seat, { ...v, strokes: [] }];
        case 'guess':
          return [seat, { ...v, guesses: [...(v.guesses ?? []), { by: event.playerId, text: event.text }].slice(-60) }];
      }
    }),
  );
  return { ...game, views };
}

/** One socket per room, with automatic recovery. The server always re-sends full state on connect. */
export class RoomConnection {
  readonly store: StoreApi<RoomState> = createStore(() => ({
    status: 'connecting',
    room: null,
    game: null,
    offset: 0,
    closedReason: null,
  }));
  private reactionListeners = new Set<(seat: string, reaction: Reaction) => void>();
  private ws: WebSocket | null = null;
  private attempt = 0;
  private stopped = false;
  private retry: ReturnType<typeof setTimeout> | undefined;
  private ping: ReturnType<typeof setInterval> | undefined;
  private heardAt = 0;
  private waiting = new Map<
    string,
    { resolve: () => void; reject: (e: Error) => void; timer: ReturnType<typeof setTimeout> }
  >();

  constructor(private url: string) {
    addEventListener('online', this.wake);
    document.addEventListener('visibilitychange', this.wake);
    this.connect();
  }
  close(): void {
    this.stopped = true;
    clearTimeout(this.retry);
    clearInterval(this.ping);
    removeEventListener('online', this.wake);
    document.removeEventListener('visibilitychange', this.wake);
    this.ws?.close();
    this.failAll();
  }
  cmd = (cmd: RoomCommand): Promise<void> => this.request((id) => ({ t: 'cmd', id, cmd }));
  act = (as: string, action: { type: string; [k: string]: unknown }): Promise<void> => {
    const step = this.store.getState().game?.step ?? 0;
    return this.request((id) => ({ t: 'act', id, as, step, action }));
  };

  onReaction(listener: (seat: string, reaction: Reaction) => void): () => void {
    this.reactionListeners.add(listener);
    return () => void this.reactionListeners.delete(listener);
  }

  private request(make: (id: string) => ClientMessage): Promise<void> {
    if (this.ws?.readyState !== WebSocket.OPEN) return Promise.reject(new ApiError('OFFLINE', 0));
    const id = crypto.getRandomValues(new Uint32Array(4)).join('-');
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiting.delete(id);
        reject(new ApiError('OFFLINE', 0));
      }, REPLY_MS);
      this.waiting.set(id, { resolve, reject, timer });
      this.ws!.send(JSON.stringify(make(id)));
    });
  }
  private settle(id: string, error?: Error) {
    const w = this.waiting.get(id);
    if (!w) return;
    clearTimeout(w.timer);
    this.waiting.delete(id);
    if (error) w.reject(error);
    else w.resolve();
  }
  private failAll() {
    for (const id of [...this.waiting.keys()]) this.settle(id, new ApiError('OFFLINE', 0));
  }
  /** A phone that wakes up should not wait for the next back-off step. */
  private wake = () => {
    if (this.stopped || document.visibilityState === 'hidden') return;
    if (this.ws?.readyState === WebSocket.OPEN) return this.beat();
    if (this.ws?.readyState === WebSocket.CONNECTING) return;
    this.attempt = 0;
    clearTimeout(this.retry);
    this.connect();
  };
  private beat = () => {
    if (Date.now() - this.heardAt > SILENCE_MS) return this.ws?.close();
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify({ t: 'ping', at: Date.now() }));
  };
  private connect() {
    const ws = (this.ws = new WebSocket(this.url));
    ws.onopen = () => {
      this.attempt = 0;
      this.heardAt = Date.now();
      this.store.setState({ status: 'open' });
      clearInterval(this.ping);
      this.ping = setInterval(this.beat, PING_MS);
      this.beat();
    };
    ws.onmessage = (e) => {
      this.heardAt = Date.now();
      this.receive(JSON.parse(String(e.data)) as ServerMessage);
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      clearInterval(this.ping);
      this.failAll();
      if (this.stopped || this.store.getState().status === 'closed') return;
      this.store.setState({ status: 'reconnecting' });
      const delay = Math.min(8000, 400 * 2 ** this.attempt++) * (0.7 + Math.random() * 0.6);
      this.retry = setTimeout(() => this.connect(), delay);
    };
  }
  private receive(m: ServerMessage) {
    switch (m.t) {
      case 'pong': {
        const rtt = Date.now() - m.at;
        return this.store.setState({ offset: m.now + rtt / 2 - Date.now() });
      }
      case 'ok':
        return this.settle(m.id);
      case 'err':
        return m.id ? this.settle(m.id, new ApiError(m.code as ErrorCode, 400, m.params)) : undefined;
      case 'room':
        return this.store.setState({ room: m.room });
      case 'game':
        return this.store.setState({ game: m.game });
      case 'event':
        return this.store.setState((s) => (s.game ? { game: applyEvent(s.game, m.event) } : s));
      case 'reaction':
        return this.reactionListeners.forEach((l) => l(m.seat, m.reaction));
      case 'closed':
        return this.store.setState({ status: 'closed', closedReason: m.reason });
    }
  }
}
export const roomUrl = (code: string, screen = false): string =>
  `${location.origin.replace(/^http/, 'ws')}/ws?room=${encodeURIComponent(code)}${screen ? '&screen=1' : ''}`;
/** `l` picks the language of the link preview, and of the site for someone who has never been here. */
export const inviteUrl = (code: string, locale: Locale): string => `${location.origin}/room/${code}?l=${locale}`;
