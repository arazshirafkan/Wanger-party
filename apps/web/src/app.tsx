import { lazy, Suspense, useEffect, type ComponentType } from 'react';
import { createBrowserRouter, useRouteError } from 'react-router';
import { Button } from '@wanger/ui';
import { Page } from './components/common.tsx';
import { Shell } from './components/shell.tsx';
import { reportError } from './lib/errors.ts';
import { useT } from './lib/i18n.ts';
import Home from './pages/home.tsx';

/** Every page except the first is its own download. */
const page = <K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K) => {
  const C = lazy<ComponentType>(() => load().then((m) => ({ default: m[name] })));
  return <C />;
};
const games = () => import('./pages/games.tsx');
const auth = () => import('./pages/auth.tsx');
const account = () => import('./pages/account.tsx');
const social = () => import('./pages/social.tsx');
const cups = () => import('./pages/tournaments.tsx');
const admin = () => import('./pages/admin.tsx');
const packs = () => import('./pages/packs.tsx');
const Info = lazy(() => import('./pages/info.tsx'));
const PartyNight = lazy(() => import('./pages/party.tsx'));
const NotFound = lazy(() => import('./pages/not-found.tsx'));

function Crash() {
  const { t } = useT();
  const problem = useRouteError();
  useEffect(() => {
    console.error(problem);
    reportError(problem);
  }, [problem]);
  // A page that was never opened before is not on this device yet.
  const offline = !navigator.onLine;
  return (
    <Page title={t(offline ? 'ui.offline' : 'ui.crash')} intro={t(offline ? 'error.OFFLINE' : 'ui.crashHint')}>
      <Button onClick={() => location.reload()}>{t('ui.reload')}</Button>
    </Page>
  );
}

export const createRouter = () =>
  createBrowserRouter([
    // Without the usual header and footer: a television has nobody to tap them.
    {
      path: '/tv/:code?',
      element: <Suspense fallback={null}>{page(() => import('./pages/tv.tsx'), 'Tv')}</Suspense>,
      errorElement: <Crash />,
    },
    {
      element: <Shell />,
      errorElement: <Crash />,
      children: [
        { path: '/', element: <Home /> },
        { path: '/games', element: page(games, 'Discover') },
        { path: '/games/:id', element: page(games, 'GamePage') },
        { path: '/categories/:id', element: page(games, 'CategoryPage') },
        { path: '/rooms', element: page(social, 'PublicRooms') },
        { path: '/room/:code', element: page(() => import('./pages/room.tsx'), 'RoomPage') },
        { path: '/party-night', element: <PartyNight /> },
        { path: '/tournaments', element: page(cups, 'Tournaments') },
        { path: '/tournaments/:code', element: page(cups, 'TournamentPage') },
        ...(['about', 'help', 'privacy', 'terms', 'contact'] as const).map((id) => ({
          path: `/${id}`,
          element: <Info id={id} />,
        })),
        { path: '/sign-in', element: page(auth, 'SignIn') },
        { path: '/sign-up', element: page(auth, 'SignUp') },
        { path: '/guest', element: page(auth, 'GuestEntry') },
        { path: '/forgot-password', element: page(auth, 'ForgotPassword') },
        { path: '/reset-password', element: page(auth, 'ResetPassword') },
        { path: '/verify-email', element: page(auth, 'VerifyEmail') },
        { path: '/dashboard', element: page(account, 'Dashboard') },
        { path: '/library', element: page(account, 'Library') },
        { path: '/history', element: page(account, 'HistoryPage') },
        { path: '/results/:id', element: page(account, 'PastResult') },
        { path: '/achievements', element: page(account, 'Achievements') },
        { path: '/profile', element: page(account, 'Profile') },
        { path: '/packs', element: page(packs, 'MyPacks') },
        { path: '/packs/:id', element: page(packs, 'MyPack') },
        { path: '/settings', element: page(account, 'Settings') },
        { path: '/friends', element: page(social, 'Friends') },
        { path: '/groups/:id', element: page(social, 'GroupPage') },
        { path: '/invitations', element: page(social, 'Invitations') },
        { path: '/admin/:section?/:id?', element: page(admin, 'Admin') },
        { path: '*', element: <NotFound /> },
      ],
    },
  ]);
