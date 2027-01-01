import { useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { SlidersHorizontal } from 'lucide-react';
import { foldText } from '@wanger/shared';
import { Button, Card, EmptyState, Select, TextField, cx } from '@wanger/ui';
import { Async, ButtonLink, CategoryTile, FavoriteButton, GameFacts, GameGrid, Page } from '../components/common.tsx';
import { CATEGORY_STYLE, GameCover } from '../components/covers.tsx';
import { CreateRoomButton } from '../components/create-room.tsx';
import { useT } from '../lib/i18n.ts';
import { useCatalog, type CatalogGame, type Category } from '../lib/queries.ts';
import NotFound from './not-found.tsx';

/** Filters live in the URL, so a filtered list can be shared and survives going back. */
export function Discover() {
  const { t } = useT();
  const catalog = useCatalog();
  const [params, setParams] = useSearchParams();
  const get = (k: string) => params.get(k) ?? '';
  const set = (k: string, v: string) =>
    setParams(
      (p) => {
        if (v) p.set(k, v);
        else p.delete(k);
        return p;
      },
      { replace: true },
    );
  const selected = {
    q: get('q'),
    category: get('category'),
    players: get('players'),
    time: get('time'),
    play: get('play'),
    mode: get('mode'),
    age: get('age'),
  };
  const filtered = useMemo(
    () => catalog.games.filter((g) => matches(g, selected, catalog.category(g.categoryId))),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- recomputed from the URL and the catalog only
    [params, catalog.data],
  );
  const any = t('filter.any');
  const active = Object.entries(selected).filter(([k, v]) => k !== 'q' && v).length;
  const [open, setOpen] = useState(false);
  return (
    <Page title={t('nav.games')} intro={t('filter.intro')} wide>
      <Card className="mb-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex items-end gap-2 sm:col-span-2">
          <div className="flex-1">
            <TextField
              type="search"
              label={t('filter.search')}
              value={selected.q}
              onChange={(e) => set('q', e.target.value)}
              placeholder={t('filter.searchHint')}
            />
          </div>
          {/* On a phone the filters would push every game off the screen. */}
          <Button
            variant="secondary"
            className="sm:hidden"
            aria-expanded={open}
            aria-controls="filters"
            onClick={() => setOpen(!open)}
          >
            <SlidersHorizontal className="size-5" aria-hidden />
            {active ? t('filter.active', { count: active }) : t('filter.show')}
          </Button>
        </div>
        <div id="filters" className={cx('gap-4 sm:contents', open ? 'grid grid-cols-2' : 'hidden')}>
          <Select
            label={t('filter.category')}
            value={selected.category}
            onChange={(e) => set('category', e.target.value)}
            options={[['', any], ...catalog.categories.map((c) => [c.id, c.name] as const)]}
          />
          <Select
            label={t('filter.players')}
            value={selected.players}
            onChange={(e) => set('players', e.target.value)}
            options={[
              ['', any],
              ...[2, 3, 4, 6, 8, 12, 16].map((n) => [String(n), t('filter.playersN', { count: n })] as const),
            ]}
          />
          <Select
            label={t('filter.time')}
            value={selected.time}
            onChange={(e) => set('time', e.target.value)}
            options={[['', any], ...[10, 20, 30].map((n) => [String(n), t('filter.upTo', { count: n })] as const)]}
          />
          <Select
            label={t('filter.play')}
            value={selected.play}
            onChange={(e) => set('play', e.target.value)}
            options={[
              ['', any],
              ...(['individual', 'team', 'cooperative'] as const).map((x) => [x, t(`competition.${x}`)] as const),
            ]}
          />
          <Select
            label={t('filter.mode')}
            value={selected.mode}
            onChange={(e) => set('mode', e.target.value)}
            options={[['', any], ...(['online', 'shared-device'] as const).map((x) => [x, t(`mode.${x}`)] as const)]}
          />
          <Select
            label={t('filter.age')}
            value={selected.age}
            onChange={(e) => set('age', e.target.value)}
            options={[['', any], ...[6, 10, 13].map((n) => [String(n), t('filter.ageN', { count: n })] as const)]}
          />
        </div>
      </Card>
      <Async query={catalog}>
        {() => (
          <>
            <p role="status" className="mb-4 text-muted">
              {t('game.count', { count: filtered.length })}
            </p>
            {filtered.length ? (
              <GameGrid games={filtered} />
            ) : (
              <EmptyState
                title={t('filter.none')}
                action={<Button onClick={() => setParams({})}>{t('filter.clear')}</Button>}
              >
                {t('filter.noneHint')}
              </EmptyState>
            )}
          </>
        )}
      </Async>
    </Page>
  );
}
export function matches(
  g: Pick<
    CatalogGame,
    | 'name'
    | 'tagline'
    | 'tags'
    | 'categoryId'
    | 'minPlayers'
    | 'maxPlayers'
    | 'minutes'
    | 'competition'
    | 'teams'
    | 'modes'
    | 'minAge'
  >,
  f: { q: string; category: string; players: string; time: string; play: string; mode: string; age: string },
  category?: Pick<Category, 'name' | 'keywords'>,
): boolean {
  const hay = foldText([g.name, g.tagline, ...g.tags, category?.name ?? '', ...(category?.keywords ?? [])].join(' '));
  const players = Number(f.players);
  return (
    foldText(f.q)
      .split(/\s+/)
      .every((w) => hay.includes(w)) &&
    (!f.category || g.categoryId === f.category) &&
    (!players || (g.minPlayers <= players && g.maxPlayers >= players)) &&
    (!f.time || g.minutes <= Number(f.time)) &&
    (!f.play || g.competition === f.play || (f.play === 'team' && g.teams !== 'none')) &&
    (!f.mode || (g.modes as string[]).includes(f.mode)) &&
    (!f.age || g.minAge <= Number(f.age))
  );
}

export function CategoryPage() {
  const { t } = useT();
  const { id } = useParams();
  const catalog = useCatalog();
  const c = catalog.category(id);
  if (catalog.data && !c) return <NotFound />;
  const Icon = c && CATEGORY_STYLE[c.id].icon;
  return (
    <Page title={c?.name ?? t('ui.loading')} intro={c?.description} wide>
      <Async query={catalog}>
        {({ games, categories }) => {
          const own = games.filter((g) => g.categoryId === id);
          return (
            <div className="grid gap-10">
              {own.length ? (
                <GameGrid games={own} />
              ) : (
                <div className={cx('grid gap-2 rounded-tile border-b-4 p-8 text-night', CATEGORY_STYLE[c!.id].tile)}>
                  {Icon && <Icon className="size-12" aria-hidden />}
                  <h2 className="text-3xl">{t('game.emptyCategory')}</h2>
                  <p className="max-w-prose">{t('game.emptyCategoryHint')}</p>
                </div>
              )}
              <section>
                <h2 className="mb-4 text-2xl">{t('home.otherCategories')}</h2>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {categories
                    .filter((x) => x.id !== id && x.gameCount)
                    .slice(0, 8)
                    .map((x) => (
                      <CategoryTile key={x.id} category={x} />
                    ))}
                </div>
              </section>
            </div>
          );
        }}
      </Async>
    </Page>
  );
}

export function GamePage() {
  const { t } = useT();
  const { id } = useParams();
  const catalog = useCatalog();
  const game = catalog.game(id);
  if (catalog.data && !game) return <NotFound />;
  return (
    <Page
      title={game?.name ?? t('ui.loading')}
      intro={game?.tagline}
      wide
      actions={game && <FavoriteButton game={game} />}
    >
      <Async query={catalog}>
        {() => (
          <div className="grid items-start gap-8 lg:grid-cols-[1.2fr_1fr]">
            <div className="grid gap-5">
              <GameCover id={game!.id} className="aspect-[16/10] w-full rounded-tile border-b-6 border-edge" />
              <GameFacts game={game!} />
              <p className="text-muted">
                {[
                  t(`competition.${game!.competition}`),
                  ...(game!.teams === 'optional' ? [t('game.teamsOptional')] : []),
                  t('filter.ageN', { count: game!.minAge }),
                  catalog.category(game!.categoryId)?.name ?? '',
                ].join(' · ')}
              </p>
            </div>
            <div className="grid gap-5">
              <CreateRoomButton gameId={game!.id} size="lg" label={t('game.play')} />
              <Card>
                <h2 className="mb-3 text-2xl">{t('game.howTo')}</h2>
                <ol className="list-decimal space-y-2 ps-6 marker:font-display marker:text-lg">
                  {game!.rules.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ol>
                <h2 className="mt-5 mb-2 text-2xl">{t('game.scoring')}</h2>
                <p>{game!.scoring}</p>
              </Card>
              <ButtonLink to="/games" variant="quiet" className="justify-self-start">
                {t('game.all')}
              </ButtonLink>
            </div>
          </div>
        )}
      </Async>
    </Page>
  );
}
