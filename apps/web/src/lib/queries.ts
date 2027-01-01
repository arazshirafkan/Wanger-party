import { QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@wanger/ui';
import type { Avatar, CategoryId, Role } from '@wanger/shared';
import type { AnyGame, ConfigFields } from '@wanger/game-engine';
import { api, ApiError } from './api.ts';
import { useT } from './i18n.ts';
import type { Prefs } from './prefs.ts';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: (n, e) => n < 2 && e instanceof ApiError && (e.status === 0 || e.status >= 500),
    },
  },
});

export interface Me {
  id: string;
  role: Role;
  isGuest: boolean;
  email: string | null;
  emailVerified: boolean;
  displayName: string;
  avatar: Avatar;
  bio: string;
  friendCode: string;
  createdAt: string;
  preferences: Prefs & { profileVisibility: 'private' | 'friends'; allowFriendRequests: boolean };
  favorites: string[];
  providers: string[];
}
export interface CatalogGame extends Pick<
  AnyGame,
  'id' | 'categoryId' | 'tags' | 'minPlayers' | 'maxPlayers' | 'teams' | 'competition' | 'modes' | 'minAge' | 'energy'
> {
  subcategoryId: string | null;
  featured: boolean;
  name: string;
  tagline: string;
  rules: string[];
  scoring: string;
  fields: ConfigFields;
  minutes: number;
}
export interface Category {
  id: CategoryId;
  icon: string;
  name: string;
  description: string;
  keywords: string[];
  gameCount: number;
  subcategories: { id: string; name: string }[];
}
export interface AppConfig {
  google: boolean;
  email: boolean;
  registration: boolean;
  publicRooms: boolean;
  tournaments: boolean;
  partyNight: boolean;
  contactEmail: string | null;
}
export interface Person {
  id: string;
  name: string;
  avatar: Avatar;
}
export interface RoomCard {
  code: string;
  name: string;
  gameId: string | null;
  locale: string;
  players: number;
  capacity: number;
  playing: boolean;
  locked: boolean;
}

export const useGet = <T>(url: string, enabled = true, refetchInterval?: number) =>
  useQuery({ queryKey: [url], queryFn: () => api<T>('GET', url), enabled, refetchInterval });
export const useMe = () => {
  const q = useGet<{ user: Me | null }>('/api/me');
  return { me: q.data?.user ?? null, loading: q.isPending, error: q.error };
};
export const useConfig = () => useGet<AppConfig>('/api/config').data;
export function useCatalog() {
  const { locale } = useT();
  const q = useQuery({
    queryKey: ['catalog', locale],
    queryFn: () => api<{ categories: Category[]; games: CatalogGame[] }>('GET', `/api/catalog?locale=${locale}`),
    staleTime: 300_000,
  });
  const games = q.data?.games ?? [];
  const categories = q.data?.categories ?? [];
  return {
    ...q,
    games,
    categories,
    game: (id: string | null | undefined) => games.find((g) => g.id === id),
    category: (id: string | null | undefined) => categories.find((c) => c.id === id),
  };
}

/** A write that reports its own failure and refreshes what it changed. */
export function useSend<T = void, V = void>(
  send: (v: V) => Promise<T>,
  o: { refresh?: string[]; done?: string; onSuccess?: (r: T, v: V) => void; quiet?: boolean } = {},
) {
  const client = useQueryClient();
  const toast = useToast();
  const { error } = useT();
  return useMutation({
    mutationFn: send,
    onSuccess: (r, v) => {
      for (const prefix of o.refresh ?? [])
        void client.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith(prefix) });
      if (o.done) toast(o.done);
      o.onSuccess?.(r, v);
    },
    onError: (e) => void (o.quiet || toast(error(e), 'bad')),
  });
}
