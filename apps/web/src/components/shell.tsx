import { Suspense, useEffect, useRef } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import {
  DoorOpen,
  Gamepad2,
  Gauge,
  History,
  Languages,
  Layers,
  LogOut,
  Mail,
  Medal,
  Moon,
  PartyPopper,
  Settings,
  Sun,
  Trophy,
  User,
  Users,
} from 'lucide-react';
import { Avatar, Badge, buttonClass, cx, IconButton, Menu, menuItemClass, Spinner } from '@wanger/ui';
import { api } from '../lib/api.ts';
import { useT } from '../lib/i18n.ts';
import { usePrefs } from '../lib/prefs.ts';
import { queryClient, useConfig, useGet, useMe, useSend } from '../lib/queries.ts';
import { ButtonLink } from './common.tsx';

export const Logo = () => (
  <span className="inline-flex items-center gap-2 font-display text-2xl leading-none">
    <svg viewBox="0 0 64 64" className="size-9" aria-hidden>
      <rect width="64" height="64" rx="16" fill="#b93c1c" />
      <rect width="64" height="58" rx="16" fill="#ff7350" />
      <path
        d="M12 18l9 27 11-20 11 20 9-27"
        fill="none"
        stroke="#10222b"
        strokeWidth="8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="32" cy="13" r="5" fill="#ffc53d" />
    </svg>
    Wanger Party
  </span>
);

/** Signed-in people keep their settings across devices; guests keep them on this one. */
export function useSetPrefs() {
  const { me } = useMe();
  return (patch: Partial<ReturnType<typeof usePrefs.getState>>) => {
    usePrefs.setState(patch);
    if (me) void api('PATCH', '/api/me/preferences', patch).catch(() => undefined);
  };
}
export function LanguageButton() {
  const { locale } = useT();
  const set = useSetPrefs();
  const other = locale === 'fa' ? 'en' : 'fa';
  return (
    <button
      type="button"
      lang={other}
      onClick={() => set({ locale: other })}
      className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2.5 font-semibold hover:bg-sunken"
    >
      <Languages className="hidden size-5 sm:block" aria-hidden />
      {other === 'fa' ? 'فارسی' : 'English'}
    </button>
  );
}
export function ThemeButton() {
  const { t } = useT();
  const set = useSetPrefs();
  usePrefs((p) => p.theme);
  const dark = document.documentElement.dataset.theme === 'dark';
  return (
    <IconButton label={t(dark ? 'ui.useLight' : 'ui.useDark')} onClick={() => set({ theme: dark ? 'light' : 'dark' })}>
      {dark ? <Sun /> : <Moon />}
    </IconButton>
  );
}

function AccountMenu() {
  const { t, n } = useT();
  const { me } = useMe();
  const navigate = useNavigate();
  const invites = useGet<{ items: unknown[] }>('/api/invitations', Boolean(me && !me.isGuest), 30_000).data?.items;
  const logout = useSend(() => api('POST', '/api/auth/logout'), {
    onSuccess: () => {
      queryClient.clear();
      void navigate('/');
    },
  });
  if (!me)
    return (
      <ButtonLink to="/sign-in" size="sm">
        {t('auth.signIn')}
      </ButtonLink>
    );
  const items = [
    ['/dashboard', Gamepad2, 'nav.dashboard'],
    ['/profile', User, 'nav.profile'],
    ['/friends', Users, 'nav.friends'],
    ['/invitations', Mail, 'nav.invitations'],
    ['/history', History, 'nav.history'],
    ['/achievements', Medal, 'nav.achievements'],
    ...(me.isGuest ? [] : ([['/packs', Layers, 'packs.title']] as const)),
    ['/settings', Settings, 'nav.settings'],
    ...(me.role !== 'user' ? ([['/admin', Gauge, 'nav.admin']] as const) : []),
  ] as const;
  return (
    <Menu
      label={t('nav.account', { name: me.displayName })}
      trigger={
        <span className="relative">
          <Avatar id={me.avatar} size={36} />
          {Boolean(invites?.length) && (
            <span className="absolute -end-1 -top-1 size-3.5 rounded-full border-2 border-bg bg-persimmon" />
          )}
        </span>
      }
    >
      {items.map(([to, Icon, key]) => (
        <Link key={to} to={to} className={menuItemClass}>
          <Icon aria-hidden />
          {t(key)}
          {to === '/invitations' && Boolean(invites?.length) && (
            <Badge tone="bad" className="ms-auto">
              {n(invites!.length)}
            </Badge>
          )}
        </Link>
      ))}
      {me.isGuest ? (
        <Link to="/sign-up" className={buttonClass('primary', 'sm', 'mt-1')}>
          {t('auth.keepProgress')}
        </Link>
      ) : (
        <button type="button" className={menuItemClass} onClick={() => logout.mutate()}>
          <LogOut aria-hidden className="rtl:-scale-x-100" />
          {t('auth.signOut')}
        </button>
      )}
    </Menu>
  );
}

function useNav() {
  const config = useConfig();
  return [
    ['/games', Gamepad2, 'nav.games'],
    ...(config?.publicRooms ? ([['/rooms', DoorOpen, 'nav.rooms']] as const) : []),
    ...(config?.partyNight ? ([['/party-night', PartyPopper, 'nav.party']] as const) : []),
    ...(config?.tournaments ? ([['/tournaments', Trophy, 'nav.tournaments']] as const) : []),
  ] as const;
}

export function Shell() {
  const { t } = useT();
  const nav = useNav();
  const { pathname } = useLocation();
  // A room is its own place: no footer, and nothing near the thumb that leaves the game by accident.
  const inRoom = pathname.startsWith('/room/');
  const main = useRef<HTMLElement>(null);
  const first = useRef(true);
  // Screen readers announce the new page, and keyboard users start at its top.
  useEffect(() => {
    if (first.current) return void (first.current = false);
    scrollTo(0, 0);
    main.current?.focus({ preventScroll: true });
  }, [pathname]);
  return (
    <div className={cx('flex min-h-dvh flex-col', !inRoom && 'pb-20 md:pb-0')}>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-ink focus:px-4 focus:py-3 focus:text-bg"
      >
        {t('ui.skip')}
      </a>
      <header className="sticky top-0 z-20 border-b-2 border-line bg-bg">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-1 px-3 sm:px-6">
          <Link to="/" aria-label={`Wanger Party, ${t('nav.home')}`} className="me-auto rounded-xl md:me-5">
            <Logo />
          </Link>
          <nav aria-label={t('nav.main')} className="me-auto hidden gap-1 md:flex">
            {nav.map(([to, , key]) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  cx(
                    'inline-flex min-h-11 items-center rounded-xl px-3.5 font-semibold',
                    isActive ? 'bg-ink text-bg' : 'hover:bg-sunken',
                  )
                }
              >
                {t(key)}
              </NavLink>
            ))}
          </nav>
          <LanguageButton />
          <ThemeButton />
          <AccountMenu />
        </div>
      </header>
      <main id="main" ref={main} tabIndex={-1} className="flex-1 outline-none">
        <Suspense fallback={<Spinner label={t('ui.loading')} />}>
          <Outlet />
        </Suspense>
      </main>
      {!inRoom && <Footer />}
      {!inRoom && (
        <nav
          aria-label={t('nav.main')}
          className="fixed inset-x-0 bottom-0 z-20 flex border-t-2 border-line bg-bg pb-[env(safe-area-inset-bottom)] md:hidden"
        >
          {nav.map(([to, Icon, key]) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                cx(
                  'grid min-h-16 flex-1 place-items-center content-center gap-0.5 text-xs font-semibold',
                  isActive ? 'bg-ink text-bg' : '',
                )
              }
            >
              <Icon className="size-6" aria-hidden />
              {t(key)}
            </NavLink>
          ))}
        </nav>
      )}
    </div>
  );
}
function Footer() {
  const { t } = useT();
  return (
    <footer className="mt-12 border-t-2 border-line">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-5 gap-y-1 px-4 py-6 sm:px-6">
        {(['about', 'help', 'privacy', 'terms', 'contact'] as const).map((p) => (
          <Link key={p} to={`/${p}`} className="inline-flex min-h-11 items-center font-medium hover:underline">
            {t(`nav.${p}`)}
          </Link>
        ))}
      </div>
    </footer>
  );
}
