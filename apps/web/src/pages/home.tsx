import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { ArrowRight } from 'lucide-react';
import { Button, buttonClass, TextField } from '@wanger/ui';
import { roomCodeSchema } from '@wanger/shared';
import { Async, ButtonLink, CategoryTile, GameGrid, useTitle } from '../components/common.tsx';
import { GameCover } from '../components/covers.tsx';
import { useT } from '../lib/i18n.ts';
import { useCatalog, useConfig, useGet, useMe } from '../lib/queries.ts';
import { CreateRoomButton } from '../components/create-room.tsx';

export function JoinForm({ compact }: { compact?: boolean }) {
  const { t } = useT();
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [bad, setBad] = useState(false);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const parsed = roomCodeSchema.safeParse(code.replace(/[\s-]/g, ''));
    setBad(!parsed.success);
    if (parsed.success) void navigate(`/room/${parsed.data}`);
  };
  return (
    <form onSubmit={submit} noValidate className={compact ? 'max-w-sm' : undefined}>
      <div className="flex items-start gap-2">
        <div className="flex-1">
          <TextField
            label={t('room.code')}
            hideLabel
            placeholder={t('room.codePlaceholder')}
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            error={bad ? t('room.codeInvalid') : null}
            dir="ltr"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            maxLength={8}
            className="font-display text-xl tracking-widest"
          />
        </div>
        <Button type="submit" variant="secondary">
          {t('room.join')}
        </Button>
      </div>
    </form>
  );
}

/** The first thing people see is a table full of games, not a slogan. */
function CoverWall() {
  const ids = [
    'mafia',
    'sketch-guess',
    'name-place-animal-thing',
    'five-second-challenge',
    'rock-paper-scissors',
    'mystery-mission',
  ];
  const turn = ['-rotate-3', 'rotate-2', 'rotate-3', '-rotate-2', '-rotate-2', 'rotate-3'];
  return (
    <div aria-hidden className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-2 lg:gap-4">
      {ids.map((id, i) => (
        <GameCover
          key={id}
          id={id}
          className={`aspect-[16/10] w-full rounded-tile border-b-6 border-edge shadow-float ${turn[i]} ${i > 3 ? 'hidden sm:block' : ''}`}
        />
      ))}
    </div>
  );
}

export default function Home() {
  const { t } = useT();
  const { me } = useMe();
  const config = useConfig();
  const catalog = useCatalog();
  const mine = useGet<{ items: { code: string; name: string; gameId: string | null }[] }>(
    '/api/rooms/mine',
    Boolean(me),
  );
  useTitle('Wanger Party');
  return (
    <>
      <section className="overflow-hidden bg-marigold text-night">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-10 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:py-16">
          <div className="grid gap-6">
            <h1 className="text-5xl sm:text-6xl lg:text-7xl">{t('home.title')}</h1>
            <p className="max-w-lg text-xl">{t('home.intro')}</p>
            <div className="flex flex-wrap gap-3">
              <CreateRoomButton size="lg" variant="night" />
              <ButtonLink to="/games" size="lg" variant="paper">
                {t('home.browse')}
              </ButtonLink>
            </div>
            <div className="max-w-md rounded-tile bg-surface p-4 text-ink">
              <p className="mb-2 font-semibold">{t('home.haveCode')}</p>
              <JoinForm />
            </div>
          </div>
          <CoverWall />
        </div>
      </section>
      <div className="mx-auto grid max-w-7xl gap-12 px-4 py-10 sm:px-6">
        {Boolean(mine.data?.items.length) && (
          <section>
            <h2 className="mb-4 text-3xl">{t('home.openRooms')}</h2>
            <ul className="flex flex-wrap gap-3">
              {mine.data!.items.map((r) => (
                <li key={r.code}>
                  <ButtonLink to={`/room/${r.code}`} variant="secondary">
                    <span dir="ltr" className="font-display tracking-widest">
                      {r.code}
                    </span>
                    {r.name || catalog.game(r.gameId)?.name}
                    <ArrowRight className="size-5 rtl:-scale-x-100" aria-hidden />
                  </ButtonLink>
                </li>
              ))}
            </ul>
          </section>
        )}
        <section>
          <h2 className="mb-4 text-3xl">{t('home.featured')}</h2>
          <Async query={catalog}>{({ games }) => <GameGrid games={games.filter((g) => g.featured)} />}</Async>
        </section>
        {config?.partyNight && (
          <section className="grid items-center gap-5 rounded-tile border-b-4 border-plum-deep bg-plum p-6 text-night sm:grid-cols-[1fr_auto] sm:p-8">
            <div>
              <h2 className="text-3xl">{t('party.title')}</h2>
              <p className="mt-1 max-w-xl text-lg">{t('party.intro')}</p>
            </div>
            <ButtonLink to="/party-night" className={buttonClass('primary', 'lg')}>
              {t('party.plan')}
            </ButtonLink>
          </section>
        )}
        <section>
          <h2 className="mb-4 text-3xl">{t('home.categories')}</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {catalog.categories.map((c) => (
              <CategoryTile key={c.id} category={c} />
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
