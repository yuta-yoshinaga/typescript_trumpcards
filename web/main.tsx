import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './go/frontend/src/i18n';
import './index.css';
import { SoundToggle } from './go/frontend/src/components/SoundToggle';
import { NavLangToggle } from './go/frontend/src/components/nav/NavLangToggle';
import { BlackJackPage } from './go/frontend/src/pages/BlackJackPage';
import { QueryProvider } from './go/frontend/src/providers/QueryProvider';
import { SoundProvider } from './go/frontend/src/providers/SoundProvider';
const root = document.getElementById('root');
if (!root) throw new Error('Root element not found');

createRoot(root).render(
  <StrictMode>
    <QueryProvider>
      <SoundProvider>
        <div className="flex flex-col h-full">
          <header className="flex justify-end gap-2 px-3 py-1 bg-ds-surface">
            <SoundToggle />
            <NavLangToggle />
          </header>
          <main className="flex-1 flex flex-col min-h-0">
            <BlackJackPage />
          </main>
        </div>
      </SoundProvider>
    </QueryProvider>
  </StrictMode>,
);
