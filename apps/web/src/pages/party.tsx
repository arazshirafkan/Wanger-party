import { useState } from 'react';
import { ArrowDown, ArrowUp, X } from 'lucide-react';
import { CATEGORY_IDS, type AudienceAge } from '@wanger/shared';
import { Button, Card, Choices, EmptyState, IconButton, MultiChoices, Stepper } from '@wanger/ui';
import { Page } from '../components/common.tsx';
import { GameCover } from '../components/covers.tsx';
import { CreateRoomButton } from '../components/create-room.tsx';
import { api } from '../lib/api.ts';
import { useT } from '../lib/i18n.ts';
import { useCatalog, useConfig, useSend } from '../lib/queries.ts';

export type Plan = { gameId: string; minutes: number }[];
const KEY = 'wanger.party';
/** Hands the plan to the room page, which starts it once the host is connected. */
export const takePlan = (): Plan | null => {
  const raw = sessionStorage.getItem(KEY);
  sessionStorage.removeItem(KEY);
  return raw ? (JSON.parse(raw) as Plan) : null;
};

export default function PartyNight() {
  const { t, n } = useT();
  const catalog = useCatalog();
  const config = useConfig();
  const [players, setPlayers] = useState(6);
  const [minutes, setMinutes] = useState(60);
  const [energy, setEnergy] = useState<'1' | '2' | '3'>('2');
  const [minAge, setAge] = useState<'6' | '10' | '13'>('10');
  const [competition, setCompetition] = useState<'any' | 'individual' | 'team' | 'cooperative'>('any');
  const [categories, setCategories] = useState<string[]>([]);
  const [plan, setPlan] = useState<Plan | null>(null);
  const make = useSend(
    () =>
      api<{ games: Plan }>('POST', '/api/party-night/plan', {
        players,
        minutes,
        competition,
        categories,
        energy: Number(energy),
        minAge: Number(minAge),
      }),
    { onSuccess: (r) => setPlan(r.games) },
  );
  const move = (i: number, by: number) =>
    setPlan((p) => {
      const next = [...p!];
      [next[i], next[i + by]] = [next[i + by]!, next[i]!];
      return next;
    });
  const labels = { less: t('ui.less'), more: t('ui.more') };
  const offered = catalog.categories.filter((c) => c.gameCount);
  if (config && !config.partyNight) return <Page title={t('party.title')} intro={t('error.FEATURE_DISABLED')} />;
  return (
    <Page title={t('party.title')} intro={t('party.intro')} wide>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Card className="grid gap-5">
          <Stepper
            label={t('party.players')}
            value={players}
            display={n(players)}
            min={2}
            max={20}
            onChange={setPlayers}
            labels={labels}
          />
          <Stepper
            label={t('party.minutes')}
            value={minutes}
            display={n(minutes)}
            min={10}
            max={240}
            step={10}
            onChange={setMinutes}
            labels={labels}
          />
          <Choices
            label={t('party.energy')}
            value={energy}
            onChange={setEnergy}
            options={[
              ['1', t('party.calm')],
              ['2', t('party.balanced')],
              ['3', t('party.lively')],
            ]}
          />
          <Choices
            label={t('party.youngest')}
            value={minAge}
            onChange={setAge}
            options={[
              ['6', t('filter.ageN', { count: 6 })],
              ['10', t('filter.ageN', { count: 10 })],
              ['13', t('filter.ageN', { count: 13 })],
            ]}
          />
          <Choices
            label={t('party.play')}
            value={competition}
            onChange={setCompetition}
            options={[
              ['any', t('filter.any')],
              ['individual', t('competition.individual')],
              ['team', t('competition.team')],
              ['cooperative', t('competition.cooperative')],
            ]}
          />
          <MultiChoices
            label={t('party.categories')}
            value={categories}
            onChange={setCategories}
            min={0}
            max={CATEGORY_IDS.length}
            options={offered.map((c) => [c.id, c.name])}
          />
          <Button size="lg" loading={make.isPending} onClick={() => make.mutate()}>
            {t(plan ? 'party.again' : 'party.make')}
          </Button>
        </Card>
        <section aria-live="polite">
          {plan === null ? (
            <EmptyState title={t('party.emptyTitle')}>{t('party.emptyHint')}</EmptyState>
          ) : plan.length === 0 ? (
            <EmptyState title={t('party.noneTitle')}>{t('party.noneHint')}</EmptyState>
          ) : (
            <div className="grid gap-3">
              <h2 className="text-2xl">{t('party.total', { count: plan.reduce((s, g) => s + g.minutes, 0) })}</h2>
              <ol className="grid gap-3">
                {plan.map((g, i) => {
                  const name = catalog.game(g.gameId)?.name ?? '';
                  return (
                    <li
                      key={g.gameId}
                      className="flex items-center gap-3 rounded-tile border-b-4 border-edge bg-surface p-2"
                    >
                      <GameCover id={g.gameId} className="h-16 w-24 rounded-xl" />
                      <div className="min-w-0 flex-1">
                        <p className="font-display text-xl">{name}</p>
                        <p className="text-sm text-muted">{t('game.minutes', { count: g.minutes })}</p>
                      </div>
                      <IconButton label={t('party.up', { name })} disabled={i === 0} onClick={() => move(i, -1)}>
                        <ArrowUp />
                      </IconButton>
                      <IconButton
                        label={t('party.down', { name })}
                        disabled={i === plan.length - 1}
                        onClick={() => move(i, 1)}
                      >
                        <ArrowDown />
                      </IconButton>
                      <IconButton
                        label={t('party.drop', { name })}
                        onClick={() => setPlan(plan.filter((x) => x !== g))}
                      >
                        <X />
                      </IconButton>
                    </li>
                  );
                })}
              </ol>
              <CreateRoomButton
                size="lg"
                label={t('party.start')}
                audienceAge={Number(minAge) as AudienceAge}
                before={() => sessionStorage.setItem(KEY, JSON.stringify(plan))}
              />
            </div>
          )}
        </section>
      </div>
    </Page>
  );
}
