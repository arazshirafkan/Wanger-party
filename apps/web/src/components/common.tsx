import { useEffect, useState, type ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router';
import { Clock, Heart, Smartphone, Users, Wifi } from 'lucide-react';
import { Badge, Button, buttonClass, cx, EmptyState, IconButton, Spinner } from '@wanger/ui';
import { api } from '../lib/api.ts';
import { useT } from '../lib/i18n.ts';
import { useMe, useSend, type CatalogGame, type Category } from '../lib/queries.ts';
import { CATEGORY_STYLE, GameCover } from './covers.tsx';

export function ButtonLink({
  variant,
  size,
  className,
  ...rest
}: LinkProps & { variant?: Parameters<typeof buttonClass>[0]; size?: Parameters<typeof buttonClass>[1] }) {
  return <Link {...rest} className={buttonClass(variant, size, className as string)} />;
}

/** Sets the document title and gives every page one heading and a consistent width. */
export function Page({
  title,
  intro,
  actions,
  wide,
  children,
}: {
  title: string;
  intro?: ReactNode;
  actions?: ReactNode;
  wide?: boolean;
  children?: ReactNode;
}) {
  useTitle(title);
  return (
    <div className={cx('mx-auto w-full px-4 py-8 sm:px-6 sm:py-10', wide ? 'max-w-7xl' : 'max-w-4xl')}>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div className="grid min-w-0 gap-1">
          <h1 className="text-4xl sm:text-5xl">{title}</h1>
          {intro && <p className="max-w-prose text-lg text-muted">{intro}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      {children}
    </div>
  );
}
export function useTitle(title: string) {
  useEffect(() => {
    document.title = title === 'Wanger Party' ? title : `${title} · Wanger Party`;
  }, [title]);
}

/** Changes every few seconds, so a waiting screen teaches the rules while people arrive. */
export function useRotation(count: number, ms = 6000): number {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (count < 2) return;
    const timer = setInterval(() => setI((x) => x + 1), ms);
    return () => clearInterval(timer);
  }, [count, ms]);
  return count ? i % count : 0;
}

/** One place for loading, failure and retry, so no page forgets a state. */
export function Async<T>({
  query,
  children,
}: {
  query: { data: T | undefined; isPending: boolean; error: unknown; refetch: () => unknown };
  children: (data: T) => ReactNode;
}) {
  const { t, error } = useT();
  if (query.data !== undefined) return <>{children(query.data)}</>;
  if (query.isPending) return <Spinner label={t('ui.loading')} />;
  return (
    <EmptyState title={t('ui.failed')} action={<Button onClick={() => void query.refetch()}>{t('ui.retry')}</Button>}>
      {error(query.error)}
    </EmptyState>
  );
}

export function Pager({
  page,
  total,
  pageSize,
  onPage,
}: {
  page: number;
  total: number;
  pageSize: number;
  onPage: (p: number) => void;
}) {
  const { t } = useT();
  const pages = Math.ceil(total / pageSize);
  if (pages < 2) return null;
  return (
    <nav aria-label={t('ui.pages')} className="mt-6 flex items-center justify-center gap-3">
      <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        {t('ui.previous')}
      </Button>
      <span>{t('ui.pageOf', { page, pages })}</span>
      <Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>
        {t('ui.next')}
      </Button>
    </nav>
  );
}

export function FavoriteButton({ game }: { game: CatalogGame }) {
  const { t } = useT();
  const { me } = useMe();
  const on = me?.favorites.includes(game.id) ?? false;
  const send = useSend(() => api(on ? 'DELETE' : 'PUT', `/api/me/favorites/${game.id}`), { refresh: ['/api/me'] });
  if (!me) return null;
  return (
    <IconButton
      label={t(on ? 'game.unfavorite' : 'game.favorite', { name: game.name })}
      aria-pressed={on}
      disabled={send.isPending}
      onClick={() => send.mutate()}
      className="bg-surface"
    >
      <Heart className={on ? 'fill-persimmon text-persimmon-deep' : ''} />
    </IconButton>
  );
}

export function GameFacts({ game }: { game: CatalogGame }) {
  const { t, n } = useT();
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted [&_svg]:size-4 [&>li]:flex [&>li]:items-center [&>li]:gap-1.5">
      <li>
        <Users aria-hidden />
        {t('game.players', { min: n(game.minPlayers), max: n(game.maxPlayers) })}
      </li>
      <li>
        <Clock aria-hidden />
        {t('game.minutes', { count: game.minutes })}
      </li>
      {game.modes.map((m) => (
        <li key={m}>
          {m === 'online' ? <Wifi aria-hidden /> : <Smartphone aria-hidden />}
          {t(`mode.${m}`)}
        </li>
      ))}
    </ul>
  );
}

export function GameCard({ game }: { game: CatalogGame }) {
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-tile border-b-4 border-edge bg-surface transition hover:-translate-y-1">
      <GameCover id={game.id} className="aspect-[16/10] w-full" />
      <div className="absolute end-2 top-2 z-10">
        <FavoriteButton game={game} />
      </div>
      <div className="grid flex-1 content-start gap-2 p-4">
        <h3 className="text-2xl">
          <Link to={`/games/${game.id}`} className="after:absolute after:inset-0">
            {game.name}
          </Link>
        </h3>
        <p className="text-muted">{game.tagline}</p>
        <div className="mt-auto pt-1">
          <GameFacts game={game} />
        </div>
      </div>
    </article>
  );
}
export const GameGrid = ({ games }: { games: CatalogGame[] }) => (
  <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
    {games.map((g) => (
      <GameCard key={g.id} game={g} />
    ))}
  </div>
);

export function CategoryTile({ category }: { category: Category }) {
  const { t } = useT();
  const { icon: Icon, tile } = CATEGORY_STYLE[category.id];
  return (
    <Link
      to={`/categories/${category.id}`}
      className={cx(
        'flex min-h-24 items-center gap-3 rounded-tile border-b-4 p-4 text-night transition hover:-translate-y-0.5',
        tile,
      )}
    >
      <Icon className="size-8 shrink-0" aria-hidden />
      <span className="grid min-w-0">
        <span className="font-display text-xl leading-tight">{category.name}</span>
        <span className="text-sm">
          {category.gameCount ? t('game.count', { count: category.gameCount }) : t('game.soon')}
        </span>
      </span>
    </Link>
  );
}

export function CopyButton({ value, label }: { value: string; label: string }) {
  const { t } = useT();
  const [state, setState] = useState<'idle' | 'done' | 'failed'>('idle');
  useEffect(() => {
    if (state === 'idle') return;
    const timer = setTimeout(() => setState('idle'), 2500);
    return () => clearTimeout(timer);
  }, [state]);
  return (
    <Button
      variant="secondary"
      onClick={() =>
        void navigator.clipboard.writeText(value).then(
          () => setState('done'),
          () => setState('failed'),
        )
      }
    >
      <span aria-live="polite">
        {state === 'done' ? t('ui.copied') : state === 'failed' ? t('ui.copyFailed') : label}
      </span>
    </Button>
  );
}

/** Explains why a page needs more than a guest, and offers the way forward. */
export function AccountGate({ children }: { children: ReactNode }) {
  const { t } = useT();
  const { me, loading } = useMe();
  if (loading) return <Spinner label={t('ui.loading')} />;
  if (me && !me.isGuest) return <>{children}</>;
  return (
    <EmptyState
      title={t('auth.accountNeeded')}
      action={
        <div className="flex flex-wrap gap-2">
          <ButtonLink to="/sign-up">{t('auth.signUp')}</ButtonLink>
          <ButtonLink to="/sign-in" variant="secondary">
            {t('auth.signIn')}
          </ButtonLink>
        </div>
      }
    >
      {t('auth.accountNeededWhy')}
    </EmptyState>
  );
}
export const GuestTag = () => {
  const { t } = useT();
  return <Badge>{t('auth.guest')}</Badge>;
};
