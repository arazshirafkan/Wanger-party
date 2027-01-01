import { useState } from 'react';
import {
  Crosshair,
  Crown,
  Dumbbell,
  Eye,
  Moon,
  Shield,
  Skull,
  Smile,
  Sun,
  User,
  VenetianMask,
  type LucideIcon,
} from 'lucide-react';
import { Avatar, Button, cx } from '@wanger/ui';
import { useT } from '../lib/i18n.ts';
import { Board, Note, Panel, Progressed, Secret, Stage, type GameProps } from './kit.tsx';

type Role = 'mafia' | 'godfather' | 'doctor' | 'detective' | 'sniper' | 'tough' | 'jester' | 'citizen';
interface View {
  role: Role;
  alive: string[];
  dead: boolean;
  /** The sniper's bullet or the tough one's extra life is used up. */
  spent: boolean;
  partners: string[];
  partnerChoices: Record<string, string>;
  findings: { target: string; mafia: boolean }[];
  myNight: string | null;
  myVote: string | null;
  blocked: string[];
  readyToVote: number;
  iAmReady: boolean;
  votes: Record<string, string> | null;
  log: { day: number; kind: string; player?: string; role?: Role }[];
  mafiaCount: number;
  roles: Record<string, Role> | null;
}
const ROLE: Record<Role, [LucideIcon, string]> = {
  mafia: [VenetianMask, 'bg-persimmon border-persimmon-deep'],
  godfather: [Crown, 'bg-persimmon border-persimmon-deep'],
  doctor: [Shield, 'bg-pool border-pool-deep'],
  detective: [Eye, 'bg-sky border-sky-deep'],
  sniper: [Crosshair, 'bg-plum border-plum-deep'],
  tough: [Dumbbell, 'bg-rose border-rose-deep'],
  jester: [Smile, 'bg-marigold border-marigold-deep'],
  citizen: [User, 'bg-lime border-lime-deep'],
};
function RoleCard({ role }: { role: Role }) {
  const { t } = useT();
  const [Icon, tone] = ROLE[role];
  return (
    <div
      data-testid="role"
      data-role={role}
      className={cx('grid w-64 justify-items-center gap-2 rounded-tile border-b-8 p-6 text-center text-night', tone)}
    >
      <Icon className="size-16" aria-hidden />
      <p className="font-display text-3xl">{t(`mafia.role.${role}`)}</p>
      <p>{t(`mafia.goal.${role}`)}</p>
    </div>
  );
}
const SKIP = 'skip';

export default function Mafia(p: GameProps<View>) {
  const { t, n } = useT();
  const { v, game } = p;
  const [picked, setPicked] = useState<{ step: number; id: string } | null>(null);
  const target = picked?.step === game.step ? picked.id : null;
  const evil = v.role === 'mafia' || v.role === 'godfather';
  const nightly = evil || v.role === 'doctor' || v.role === 'detective' || (v.role === 'sniper' && !v.spent);
  const act = nightly ? t(`mafia.act.${evil ? 'mafia' : v.role}`) : '';
  // One night can take more than one player.
  const lastNight = v.log.filter((l) => l.day === game.round && ['killed', 'saved', 'quiet'].includes(l.kind));
  const logLine = (l: View['log'][number]) =>
    t(`mafia.log.${l.kind}`, { name: l.player ? p.name(l.player) : '', day: n(l.day) }) +
    (l.role ? ` ${t('mafia.wasRole', { role: t(`mafia.role.${l.role}`) })}` : '');
  const people = (ids: string[], label: string) => (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3" aria-label={label}>
      {ids.map((id) => (
        <li key={id}>
          <button
            type="button"
            aria-pressed={target === id}
            onClick={() => setPicked({ step: game.step, id })}
            className={cx(
              'flex min-h-16 w-full items-center gap-2 rounded-2xl border-b-4 px-3 text-start font-semibold',
              target === id
                ? 'border-marigold-deep bg-marigold text-night'
                : 'border-line bg-surface inset-ring-2 inset-ring-line hover:bg-sunken',
            )}
          >
            <Avatar id={p.avatar(id)} size={38} />
            <span className="min-w-0 truncate">{p.name(id)}</span>
            {Object.values(v.partnerChoices).includes(id) && (
              <span className="ms-auto text-sm">{t('mafia.partnerPick')}</span>
            )}
          </button>
        </li>
      ))}
    </ul>
  );
  const tally = Object.entries(
    Object.values(v.votes ?? {}).reduce<Record<string, number>>((m, x) => ({ ...m, [x]: (m[x] ?? 0) + 1 }), {}),
  ).sort((a, b) => b[1] - a[1]);

  return (
    <Board>
      {game.phase === 'roles' && (
        <>
          <Stage tone="bg-plum border-plum-deep">
            <h2 className="text-4xl">{t(p.screen ? 'mafia.rolesScreen' : 'mafia.rolesTitle')}</h2>
            <p>{t('mafia.composition', { count: v.mafiaCount, total: n(v.alive.length) })}</p>
          </Stage>
          <Secret label={t('mafia.showRole')}>
            <RoleCard role={v.role} />
          </Secret>
          {p.myTurn ? (
            <Button
              size="lg"
              className="justify-self-center"
              loading={p.busy}
              onClick={() => void p.act({ type: 'ack' })}
            >
              {t('mafia.understood')}
            </Button>
          ) : (
            !p.screen && <Note>{t('play.waitOthers')}</Note>
          )}
        </>
      )}

      {game.phase === 'night' && (
        <>
          <Stage tone="bg-night border-black !text-white">
            <Moon className="size-12 text-marigold" aria-hidden />
            <h2 className="text-4xl">{t('mafia.night', { day: n(game.round) })}</h2>
          </Stage>
          {p.screen ? null : v.dead ? (
            <Note>{t('mafia.youAreDead')}</Note>
          ) : v.myNight !== null ? (
            <Note>{t('mafia.asleep')}</Note>
          ) : nightly ? (
            <Panel title={act}>
              {v.partners.length > 0 && <p>{t('mafia.partners', { names: v.partners.map(p.name).join('، ') })}</p>}
              {people(
                v.alive.filter(
                  (id) =>
                    !v.blocked.includes(id) &&
                    !(evil && (id === p.me || v.partners.includes(id))) &&
                    !((v.role === 'detective' || v.role === 'sniper') && id === p.me),
                ),
                act,
              )}
              <div className="flex flex-wrap gap-2">
                <Button
                  size="lg"
                  disabled={!target}
                  loading={p.busy}
                  onClick={() => void p.act({ type: 'night', target })}
                >
                  {t('mafia.confirm')}
                </Button>
                <Button
                  size="lg"
                  variant="quiet"
                  disabled={p.busy}
                  onClick={() => void p.act({ type: 'night', target: SKIP })}
                >
                  {t('mafia.skipNight')}
                </Button>
              </div>
            </Panel>
          ) : (
            <Panel title={t('mafia.nothingTonight')}>
              <p className="text-muted">{t('mafia.sleepHint')}</p>
              <Button size="lg" loading={p.busy} onClick={() => void p.act({ type: 'night', target: SKIP })}>
                {t('mafia.sleep')}
              </Button>
            </Panel>
          )}
        </>
      )}

      {game.phase === 'day' && (
        <>
          <Stage tone="bg-marigold border-marigold-deep">
            <Sun className="size-12" aria-hidden />
            <h2 className="text-4xl">{t('mafia.day', { day: n(game.round) })}</h2>
            {lastNight.map((l, i) => (
              <p key={i} className="text-lg font-semibold">
                {logLine(l)}
              </p>
            ))}
            <p>{t('mafia.discuss')}</p>
          </Stage>
          {!v.dead && (
            <Button
              size="lg"
              className="justify-self-center"
              disabled={v.iAmReady}
              loading={p.busy}
              onClick={() => void p.act({ type: 'ready-to-vote' })}
            >
              {t('mafia.toVote', { ready: n(v.readyToVote), total: n(v.alive.length) })}
            </Button>
          )}
        </>
      )}

      {game.phase === 'vote' && (
        <>
          <Stage tone="bg-persimmon border-persimmon-deep">
            <h2 className="text-4xl">{t('mafia.voteTitle')}</h2>
          </Stage>
          {p.screen ? null : v.dead ? (
            <Note>{t('mafia.youAreDead')}</Note>
          ) : v.myVote !== null ? (
            <Note>{t('play.waitOthers')}</Note>
          ) : (
            <Panel>
              {people(
                v.alive.filter((id) => id !== p.me),
                t('mafia.voteTitle'),
              )}
              <div className="flex flex-wrap gap-2">
                <Button
                  size="lg"
                  disabled={!target}
                  loading={p.busy}
                  onClick={() => void p.act({ type: 'vote', target })}
                >
                  {t('mafia.castVote')}
                </Button>
                <Button
                  size="lg"
                  variant="quiet"
                  disabled={p.busy}
                  onClick={() => void p.act({ type: 'vote', target: SKIP })}
                >
                  {t('mafia.abstain')}
                </Button>
              </div>
            </Panel>
          )}
        </>
      )}

      {game.phase === 'verdict' && (
        <>
          <Stage tone="bg-sky border-sky-deep">
            <Skull className="size-12" aria-hidden />
            <h2 className="text-3xl">{v.log.at(-1) && logLine(v.log.at(-1)!)}</h2>
          </Stage>
          <Panel title={t('mafia.votes')}>
            <ul className="grid gap-1">
              {tally.map(([id, count]) => (
                <li key={id} className="flex gap-3">
                  <span>{id === SKIP ? t('mafia.abstained') : p.name(id)}</span>
                  <span className="ms-auto font-display text-xl">{n(count)}</span>
                </li>
              ))}
            </ul>
          </Panel>
          {p.isHost && !v.dead && (
            <Button
              size="lg"
              className="justify-self-center"
              loading={p.busy}
              onClick={() => void p.act({ type: 'continue' })}
            >
              {t('play.next')}
            </Button>
          )}
        </>
      )}

      {['night', 'vote', 'roles'].includes(game.phase) && (
        <Progressed p={p} ids={v.alive} done={v.alive.filter((id) => !game.pending.includes(id))} />
      )}
      {game.phase !== 'roles' && (
        <div className="grid items-start gap-4 md:grid-cols-2">
          {!p.screen && (
            <Panel title={t('mafia.secrets')}>
              <Secret label={t('mafia.showRole')}>
                <div className="grid justify-items-center gap-2">
                  <RoleCard role={v.role} />
                  {v.partners.length > 0 && <p>{t('mafia.partners', { names: v.partners.map(p.name).join('، ') })}</p>}
                  {v.spent && <p>{t(`mafia.spent.${v.role}`)}</p>}
                  {v.findings.map((f) => (
                    <p key={f.target}>{t(f.mafia ? 'mafia.isMafia' : 'mafia.notMafia', { name: p.name(f.target) })}</p>
                  ))}
                </div>
              </Secret>
            </Panel>
          )}
          {v.log.length > 0 && (
            <Panel title={t('mafia.story')}>
              <ol className="grid gap-1">
                {v.log.map((l, i) => (
                  <li key={i}>{logLine(l)}</li>
                ))}
              </ol>
            </Panel>
          )}
        </div>
      )}
    </Board>
  );
}
