import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Trash2 } from 'lucide-react';
import { CONTENT_KINDS, PACK_LIMITS, type ContentKind, type Locale, type MyPackItem } from '@wanger/shared';
import { Badge, Button, Card, Choices, EmptyState, IconButton, Select, TextArea, TextField } from '@wanger/ui';
import { Async, ButtonLink, Page } from '../components/common.tsx';
import { api } from '../lib/api.ts';
import { useT } from '../lib/i18n.ts';
import { useGet, useMe, useSend } from '../lib/queries.ts';

export interface PackSummary {
  id: string;
  name: string;
  kind: ContentKind;
  locale: Locale;
  items: number;
}
interface Pack extends Omit<PackSummary, 'items'> {
  items: (MyPackItem & { id: string })[];
}
const LANGUAGE: Record<Locale, string> = { en: 'English', fa: 'فارسی' };

export function MyPacks() {
  const { t, n, locale } = useT();
  const { me, loading } = useMe();
  const navigate = useNavigate();
  const signedIn = Boolean(me && !me.isGuest);
  const q = useGet<{ items: PackSummary[] }>('/api/packs', signedIn);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<ContentKind>('trivia');
  const [lang, setLang] = useState<Locale>(locale);
  const create = useSend(() => api<{ id: string }>('POST', '/api/packs', { name, kind, locale: lang }), {
    refresh: ['/api/packs'],
    onSuccess: ({ id }) => void navigate(`/packs/${id}`),
  });
  if (!loading && !signedIn)
    return (
      <Page title={t('packs.title')} intro={t('packs.intro')}>
        <EmptyState
          title={t('auth.accountNeeded')}
          action={<ButtonLink to="/sign-up?next=/packs">{t('auth.create')}</ButtonLink>}
        >
          {t('packs.account')}
        </EmptyState>
      </Page>
    );
  return (
    <Page title={t('packs.title')} intro={t('packs.intro')}>
      <div className="grid gap-6">
        <Async query={q}>
          {({ items }) =>
            items.length ? (
              <ul className="grid gap-3 sm:grid-cols-2">
                {items.map((p) => (
                  <li key={p.id}>
                    <Card className="flex h-full flex-wrap items-center gap-3">
                      <div className="grid min-w-0 flex-1 gap-1">
                        <h2 className="truncate text-2xl">{p.name}</h2>
                        <p className="text-sm text-muted">
                          {t(`admin.packKind.${p.kind}`)} · {LANGUAGE[p.locale]} ·{' '}
                          {t('packs.count', { count: p.items })}
                        </p>
                      </div>
                      <ButtonLink to={`/packs/${p.id}`} variant="secondary" size="sm">
                        {t('ui.edit')}
                      </ButtonLink>
                    </Card>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title={t('packs.none')}>{t('packs.noneHint')}</EmptyState>
            )
          }
        </Async>
        <Card>
          <form
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              create.mutate();
            }}
          >
            <h2 className="text-2xl">{t('packs.new')}</h2>
            <TextField
              label={t('packs.name')}
              dir="auto"
              maxLength={60}
              autoComplete="off"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Select
              label={t('packs.kind')}
              value={kind}
              onChange={(e) => setKind(e.target.value as ContentKind)}
              options={CONTENT_KINDS.map((k) => [k, t(`admin.packKind.${k}`)])}
            />
            <Choices
              label={t('packs.language')}
              value={lang}
              onChange={setLang}
              options={[
                ['en', LANGUAGE.en],
                ['fa', LANGUAGE.fa],
              ]}
            />
            <Button
              type="submit"
              className="justify-self-start"
              loading={create.isPending}
              disabled={!name.trim() || (q.data?.items.length ?? 0) >= PACK_LIMITS.packs}
            >
              {t('packs.create')}
            </Button>
            <p className="text-sm text-muted">
              {t('packs.limit', { packs: n(PACK_LIMITS.packs), items: n(PACK_LIMITS.items) })}
            </p>
          </form>
        </Card>
      </div>
    </Page>
  );
}

const lines = (s: string) =>
  s
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean);
/** Kinds that are nothing but a line of text, so many can be added at once. */
const ONE_LINE: ContentKind[] = ['act', 'five', 'draw', 'secret'];

export function MyPack() {
  const { t, n } = useT();
  const { id } = useParams();
  const navigate = useNavigate();
  const url = `/api/packs/${id}`;
  const q = useGet<Pack>(url);
  const refresh = { refresh: ['/api/packs'] };
  const add = useSend((items: Partial<MyPackItem>[]) => api('POST', `${url}/items`, { items }), {
    ...refresh,
    done: t('ui.saved'),
  });
  const drop = useSend((item: string) => api('DELETE', `${url}/items/${item}`), refresh);
  const remove = useSend(() => api('DELETE', url), { ...refresh, onSuccess: () => void navigate('/packs') });
  const [sure, setSure] = useState(false);
  return (
    <Page
      title={q.data?.name ?? t('packs.title')}
      intro={q.data && `${t(`admin.packKind.${q.data.kind}`)} · ${LANGUAGE[q.data.locale]}`}
      actions={
        <ButtonLink to="/packs" variant="quiet" size="sm">
          {t('packs.all')}
        </ButtonLink>
      }
    >
      <Async query={q}>
        {(p) => (
          <div className="grid gap-6">
            <Card>
              <AddItem
                // A new kind of pack starts with an empty form.
                key={p.kind}
                kind={p.kind}
                busy={add.isPending}
                onAdd={(items) =>
                  add.mutateAsync(items).then(
                    () => true,
                    () => false,
                  )
                }
              />
            </Card>
            <section>
              <h2 className="mb-3 text-2xl">{t('packs.count', { count: p.items.length })}</h2>
              <ul className="grid gap-2">
                {[...p.items].reverse().map((i) => (
                  <li key={i.id} className="flex items-center gap-3 rounded-2xl bg-surface p-3">
                    <div className="grid min-w-0 flex-1 gap-1">
                      <span dir="auto" className="font-semibold">
                        {i.text}
                      </span>
                      {p.kind !== 'dilemma' && (i.answers.length > 0 || i.options.length > 0) && (
                        <span className="flex flex-wrap gap-1.5">
                          {i.answers.map((a) => (
                            <Badge key={a} tone="good">
                              <bdi>{a}</bdi>
                            </Badge>
                          ))}
                          {i.options
                            .filter((o) => !i.answers.includes(o))
                            .map((o) => (
                              <Badge key={o}>
                                <bdi>{o}</bdi>
                              </Badge>
                            ))}
                        </span>
                      )}
                    </div>
                    <IconButton label={t('ui.removeItem', { name: i.text })} onClick={() => drop.mutate(i.id)}>
                      <Trash2 />
                    </IconButton>
                  </li>
                ))}
              </ul>
            </section>
            <Card className="grid gap-3">
              <p>{t('packs.use')}</p>
              <p className="text-sm text-muted">{t('packs.left', { left: n(PACK_LIMITS.items - p.items.length) })}</p>
              {sure ? (
                <div className="flex flex-wrap gap-2">
                  <Button variant="danger" loading={remove.isPending} onClick={() => remove.mutate()}>
                    {t('packs.deleteSure')}
                  </Button>
                  <Button variant="quiet" onClick={() => setSure(false)}>
                    {t('packs.keep')}
                  </Button>
                </div>
              ) : (
                <Button variant="quiet" className="justify-self-start" onClick={() => setSure(true)}>
                  {t('packs.delete')}
                </Button>
              )}
            </Card>
          </div>
        )}
      </Async>
    </Page>
  );
}

function AddItem({
  kind,
  busy,
  onAdd,
}: {
  kind: ContentKind;
  busy: boolean;
  onAdd: (items: Partial<MyPackItem>[]) => Promise<boolean>;
}) {
  const { t, n } = useT();
  const empty = ['', '', '', '', ''];
  const [v, setV] = useState(empty);
  const set = (i: number, x: string) => setV((old) => old.map((y, j) => (j === i ? x : y)));
  const many = lines(v[0]!);
  const field = (i: number, label: string, maxLength: number) => (
    <TextField
      label={label}
      dir="auto"
      autoComplete="off"
      maxLength={maxLength}
      value={v[i]}
      onChange={(e) => set(i, e.target.value)}
    />
  );
  const item = (): Partial<MyPackItem>[] => {
    if (ONE_LINE.includes(kind)) return many.slice(0, PACK_LIMITS.perRequest).map((text) => ({ text }));
    if (kind === 'trivia') return [{ text: v[0], answers: [v[1]!], options: [v[2]!, v[3]!, v[4]!] }];
    if (kind === 'dilemma') return [{ text: `${v[0]} / ${v[1]}`, options: [v[0]!, v[1]!] }];
    return [{ text: v[0], options: [v[1]!, v[2]!, v[3]!].filter((x) => x.trim()) }];
  };
  const required = ONE_LINE.includes(kind) ? 1 : kind === 'trivia' ? 5 : kind === 'dilemma' ? 2 : 1;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (await onAdd(item())) setV(empty);
  };
  return (
    <form className="grid gap-4" onSubmit={(e) => void submit(e)}>
      <h2 className="text-2xl">{t('packs.add')}</h2>
      {ONE_LINE.includes(kind) && (
        <TextArea
          label={t(`packs.line.${kind}`)}
          hint={t('packs.perLine')}
          dir="auto"
          rows={5}
          value={v[0]}
          onChange={(e) => set(0, e.target.value)}
        />
      )}
      {kind === 'trivia' && (
        <>
          {field(0, t('packs.question'), 200)}
          {field(1, t('packs.right'), 80)}
          <div className="grid gap-4 sm:grid-cols-3">
            {[2, 3, 4].map((i) => (
              <div key={i}>{field(i, t('packs.wrong', { index: n(i - 1) }), 120)}</div>
            ))}
          </div>
        </>
      )}
      {kind === 'dilemma' && (
        <div className="grid gap-4 sm:grid-cols-2">
          {field(0, t('packs.first'), 95)}
          {field(1, t('packs.second'), 95)}
        </div>
      )}
      {kind === 'character' && (
        <>
          {field(0, t('packs.character'), 60)}
          {[1, 2, 3].map((i) => (
            <div key={i}>{field(i, t('packs.clue', { index: n(i) }), 120)}</div>
          ))}
        </>
      )}
      <Button
        type="submit"
        className="justify-self-start"
        loading={busy}
        disabled={v.slice(0, required).some((x) => !x.trim())}
      >
        {many.length > 1 && ONE_LINE.includes(kind) ? t('packs.addMany', { count: many.length }) : t('ui.add')}
      </Button>
    </form>
  );
}
