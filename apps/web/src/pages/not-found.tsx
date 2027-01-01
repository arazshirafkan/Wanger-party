import { ButtonLink, Page } from '../components/common.tsx';
import { useT } from '../lib/i18n.ts';

export default function NotFound() {
  const { t } = useT();
  return (
    <Page title={t('notFound.title')} intro={t('notFound.hint')}>
      <ButtonLink to="/">{t('notFound.home')}</ButtonLink>
    </Page>
  );
}
