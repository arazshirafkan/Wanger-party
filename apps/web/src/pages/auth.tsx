import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router';
import { emailSchema, ERROR_CODES, passwordSchema, type Avatar } from '@wanger/shared';
import { Button, buttonClass, Card, Checkbox, TextField } from '@wanger/ui';
import { ButtonLink, Page } from '../components/common.tsx';
import { AvatarPicker, GuestFields, useGuest } from '../components/guest.tsx';
import { api } from '../lib/api.ts';
import { useT } from '../lib/i18n.ts';
import { queryClient, useConfig, useMe } from '../lib/queries.ts';

/** Only same-site paths: an absolute URL here would be an open redirect. */
export const safeNext = (next: string | null): string => (next && /^\/(?![/\\])/.test(next) ? next : '/');
const useNext = () => safeNext(useSearchParams()[0].get('next'));

function useSubmit(run: () => Promise<unknown>, onDone: () => void) {
  const { error } = useT();
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setProblem(null);
    setBusy(true);
    try {
      await run();
      onDone();
    } catch (err) {
      setProblem(error(err));
    } finally {
      setBusy(false);
    }
  };
  return { problem, busy, submit: (e: FormEvent) => void submit(e), setProblem };
}
function Form({
  onSubmit,
  problem,
  busy,
  button,
  children,
}: {
  onSubmit: (e: FormEvent) => void;
  problem: string | null;
  busy: boolean;
  button: string;
  children: ReactNode;
}) {
  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      {children}
      {problem && (
        <p role="alert" className="rounded-xl border-2 border-danger p-3 font-medium text-danger">
          {problem}
        </p>
      )}
      <Button type="submit" loading={busy}>
        {button}
      </Button>
    </form>
  );
}
function Google() {
  const { t } = useT();
  if (!useConfig()?.google) return null;
  return (
    <a href="/api/auth/google" className={buttonClass('secondary', 'md', 'w-full')}>
      {t('auth.google')}
    </a>
  );
}
const refreshMe = () => queryClient.resetQueries();
const Narrow = ({ children }: { children: ReactNode }) => <Card className="grid max-w-md gap-5">{children}</Card>;

export function SignIn() {
  const { t } = useT();
  const navigate = useNavigate();
  const next = useNext();
  const config = useConfig();
  const [params] = useSearchParams();
  const code = params.get('error');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const f = useSubmit(
    () => api('POST', '/api/auth/login', { email, password }),
    () => void refreshMe().then(() => navigate(next)),
  );
  const initial = ERROR_CODES.includes(code as never) ? t(`error.${code}`) : null;
  return (
    <Page title={t('auth.signIn')} intro={t('auth.signInIntro')}>
      <Narrow>
        <Form onSubmit={f.submit} problem={f.problem ?? initial} busy={f.busy} button={t('auth.signIn')}>
          <TextField
            label={t('auth.email')}
            type="email"
            autoComplete="email"
            dir="ltr"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <TextField
            label={t('auth.password')}
            type="password"
            autoComplete="current-password"
            dir="ltr"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Form>
        <Google />
        <div className="flex flex-wrap gap-x-5 gap-y-1">
          {config?.email && (
            <Link to="/forgot-password" className="inline-flex min-h-11 items-center font-medium text-link underline">
              {t('auth.forgot')}
            </Link>
          )}
          {config?.registration && (
            <Link to="/sign-up" className="inline-flex min-h-11 items-center font-medium text-link underline">
              {t('auth.signUp')}
            </Link>
          )}
          <Link
            to={`/guest?next=${encodeURIComponent(next)}`}
            className="inline-flex min-h-11 items-center font-medium text-link underline"
          >
            {t('auth.asGuest')}
          </Link>
        </div>
      </Narrow>
    </Page>
  );
}

export function SignUp() {
  const { t } = useT();
  const { me } = useMe();
  // Remounts once the guest's own name and avatar are known, so the form starts with them.
  return (
    <Page title={t('auth.signUp')} intro={t(me?.isGuest ? 'auth.upgradeIntro' : 'auth.signUpIntro')}>
      <SignUpForm key={me?.id ?? 'new'} name={me?.displayName ?? ''} avatar={me?.avatar ?? 'fox'} />
    </Page>
  );
}
function SignUpForm(initial: { name: string; avatar: Avatar }) {
  const { t, locale } = useT();
  const navigate = useNavigate();
  const next = useNext();
  const config = useConfig();
  const [displayName, setName] = useState(initial.name);
  const [avatar, setAvatar] = useState(initial.avatar);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [acceptedTerms, setAccepted] = useState(false);
  const [tried, setTried] = useState(false);
  const bad = {
    displayName: displayName.trim().length < 2,
    email: !emailSchema.safeParse(email).success,
    password: !passwordSchema.safeParse(password).success,
  };
  const f = useSubmit(
    () => api('POST', '/api/auth/register', { displayName, avatar, email, password, acceptedTerms, locale }),
    () => void refreshMe().then(() => navigate(next === '/' ? '/dashboard' : next)),
  );
  if (config && !config.registration) return <Card>{t('error.FEATURE_DISABLED')}</Card>;
  return (
    <Narrow>
      <Form
        onSubmit={(e) => {
          setTried(true);
          if (Object.values(bad).some(Boolean) || !acceptedTerms) return e.preventDefault();
          f.submit(e);
        }}
        problem={f.problem ?? (tried && !acceptedTerms ? t('invalid.acceptedTerms') : null)}
        busy={f.busy}
        button={t('auth.create')}
      >
        <TextField
          label={t('profile.name')}
          hint={t('profile.nameHint')}
          autoComplete="nickname"
          maxLength={24}
          value={displayName}
          onChange={(e) => setName(e.target.value)}
          error={tried && bad.displayName ? t('invalid.displayName') : null}
        />
        <TextField
          label={t('auth.email')}
          type="email"
          autoComplete="email"
          dir="ltr"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={tried && bad.email ? t('invalid.email') : null}
        />
        <TextField
          label={t('auth.password')}
          hint={t('auth.passwordHint')}
          type="password"
          autoComplete="new-password"
          dir="ltr"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={tried && bad.password ? t('invalid.password') : null}
        />
        <AvatarPicker value={avatar} onChange={setAvatar} />
        <Checkbox
          checked={acceptedTerms}
          onChange={(e) => setAccepted(e.target.checked)}
          label={
            <>
              {t('auth.accept')}{' '}
              <Link to="/terms" target="_blank" className="text-link underline">
                {t('nav.terms')}
              </Link>
            </>
          }
        />
      </Form>
      <Google />
      <Link to="/sign-in" className="inline-flex min-h-11 items-center font-medium text-link underline">
        {t('auth.haveAccount')}
      </Link>
    </Narrow>
  );
}

export function GuestEntry() {
  const { t } = useT();
  const { me } = useMe();
  const next = useNext();
  const navigate = useNavigate();
  const guest = useGuest();
  if (me) return <Navigate to={next} replace />;
  return (
    <Page title={t('guest.title')}>
      <Narrow>
        <form
          className="grid gap-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void guest.enter().then((ok) => ok && navigate(next));
          }}
        >
          <GuestFields guest={guest} />
          <Button type="submit" loading={guest.busy}>
            {t('guest.enter')}
          </Button>
        </form>
      </Narrow>
    </Page>
  );
}

export function ForgotPassword() {
  const { t } = useT();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const f = useSubmit(
    () => api('POST', '/api/auth/forgot-password', { email }),
    () => setSent(true),
  );
  return (
    <Page title={t('auth.forgot')}>
      <Narrow>
        {sent ? (
          <p role="status">{t('auth.resetSent')}</p>
        ) : (
          <Form onSubmit={f.submit} problem={f.problem} busy={f.busy} button={t('auth.sendLink')}>
            <p className="text-muted">{t('auth.forgotIntro')}</p>
            <TextField
              label={t('auth.email')}
              type="email"
              autoComplete="email"
              dir="ltr"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Form>
        )}
      </Narrow>
    </Page>
  );
}
/** Tokens travel in the URL fragment, which browsers never send to servers or in Referer. */
const useToken = () => useLocation().hash.slice(1);
export function ResetPassword() {
  const { t } = useT();
  const token = useToken();
  const [password, setPassword] = useState('');
  const [done, setDone] = useState(false);
  const f = useSubmit(
    () => api('POST', '/api/auth/reset-password', { token, password }),
    () => setDone(true),
  );
  return (
    <Page title={t('auth.reset')}>
      <Narrow>
        {done ? (
          <>
            <p role="status">{t('auth.resetDone')}</p>
            <ButtonLink to="/sign-in">{t('auth.signIn')}</ButtonLink>
          </>
        ) : (
          <Form onSubmit={f.submit} problem={f.problem} busy={f.busy} button={t('auth.savePassword')}>
            <TextField
              label={t('auth.newPassword')}
              hint={t('auth.passwordHint')}
              type="password"
              autoComplete="new-password"
              dir="ltr"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Form>
        )}
      </Narrow>
    </Page>
  );
}
export function VerifyEmail() {
  const { t, error } = useT();
  const token = useToken();
  const [state, setState] = useState<{ ok?: boolean; text: string }>({ text: '' });
  const confirm = () =>
    api('POST', '/api/auth/verify-email', { token }).then(
      () => {
        setState({ ok: true, text: t('auth.verified') });
        void queryClient.invalidateQueries({ queryKey: ['/api/me'] });
      },
      (e) => setState({ ok: false, text: error(e) }),
    );
  useEffect(() => {
    if (!token) setState({ ok: false, text: t('error.TOKEN_INVALID') });
  }, [token, t]);
  return (
    <Page title={t('auth.verify')}>
      <Narrow>
        {state.text ? (
          <p role="status">{state.text}</p>
        ) : (
          // A click, not page load, confirms: mail scanners open links on their own.
          <Button onClick={() => void confirm()}>{t('auth.verifyNow')}</Button>
        )}
        {state.text && <ButtonLink to="/">{t('notFound.home')}</ButtonLink>}
      </Narrow>
    </Page>
  );
}
