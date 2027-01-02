import { StrictMode, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import './go/frontend/src/i18n';
import './index.css';
import { SoundToggle } from './go/frontend/src/components/SoundToggle';
import { NavLangToggle } from './go/frontend/src/components/nav/NavLangToggle';
import { BlackJackPage, type BlackJackVariant } from './go/frontend/src/pages/BlackJackPage';
import { QueryProvider } from './go/frontend/src/providers/QueryProvider';
import { SoundProvider } from './go/frontend/src/providers/SoundProvider';
import { GameNav } from './GameNav';

function subscribeToHash(callback: () => void): () => void {
  window.addEventListener('hashchange', callback);
  return () => window.removeEventListener('hashchange', callback);
}

function currentVariant(): BlackJackVariant {
  if (window.location.hash === '#/spanish21') return 'spanish21';
  if (window.location.hash === '#/doubleexposure') return 'doubleexposure';
  return 'blackjack';
}

function useGameVariant(): BlackJackVariant {
  return useSyncExternalStore(subscribeToHash, currentVariant, () => 'blackjack');
}

const root = document.getElementById('root');
if (!root) throw new Error('Root element not found');

function App() {
  const variant = useGameVariant();
  return (
    <QueryProvider>
      <SoundProvider>
        <div className="flex flex-col h-full">
          <header className="flex min-w-0 items-center gap-2 px-3 py-1 bg-ds-surface">
            <GameNav variant={variant} />
            <div className="flex shrink-0 items-center gap-2">
              <SoundToggle />
              <NavLangToggle />
            </div>
          </header>
          <main className="flex-1 flex flex-col min-h-0">
            <BlackJackPage key={variant} variant={variant} />
          </main>
        </div>
      </SoundProvider>
    </QueryProvider>
  );
}

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
