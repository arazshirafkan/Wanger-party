import { Card } from '@wanger/ui';
import { ButtonLink, Page } from '../components/common.tsx';
import { useT } from '../lib/i18n.ts';
import { useConfig } from '../lib/queries.ts';

export type InfoId = 'about' | 'help' | 'privacy' | 'terms' | 'contact';
/** Long-form copy lives in the translation files as sections of heading and paragraphs. */
export default function Info({ id }: { id: InfoId }) {
  const { t } = useT();
  const email = useConfig()?.contactEmail;
  const sections = t(`info.${id}.sections`, { returnObjects: true }) as { title: string; body: string[] }[];
  return (
    <Page title={t(`info.${id}.title`)} intro={t(`info.${id}.intro`)}>
      <div className="grid gap-4">
        {sections.map((s) => (
          <Card key={s.title}>
            <h2 className="mb-2 text-2xl">{s.title}</h2>
            <div className="max-w-prose space-y-2">
              {s.body.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </div>
          </Card>
        ))}
        {id === 'contact' &&
          (email ? (
            <a
              href={`mailto:${email}`}
              dir="ltr"
              className="justify-self-start text-lg font-semibold text-link underline"
            >
              {email}
            </a>
          ) : (
            <p className="text-muted">{t('info.contact.noEmail')}</p>
          ))}
        {id === 'help' && (
          <div className="flex flex-wrap gap-2">
            <ButtonLink to="/games">{t('home.browse')}</ButtonLink>
            <ButtonLink to="/tv" variant="secondary">
              {t('tv.title')}
            </ButtonLink>
          </div>
        )}
      </div>
    </Page>
  );
}
