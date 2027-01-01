import '@fontsource-variable/figtree';
import '@fontsource-variable/vazirmatn';
import '@fontsource/lalezar';
import './styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router/dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from '@wanger/ui';
import { createRouter } from './app.tsx';
import { initI18n } from './lib/i18n.ts';
import { applyPrefs } from './lib/prefs.ts';
import { queryClient } from './lib/queries.ts';

applyPrefs();
await initI18n();
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <Toaster>
        <RouterProvider router={createRouter()} />
      </Toaster>
    </QueryClientProvider>
  </StrictMode>,
);
