import { Fragment, StrictMode, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import './go/frontend/src/i18n';
import './index.css';
import { SoundToggle } from './go/frontend/src/components/SoundToggle';
import { NavLangToggle } from './go/frontend/src/components/nav/NavLangToggle';
import { QueryProvider } from './go/frontend/src/providers/QueryProvider';
import { SoundProvider } from './go/frontend/src/providers/SoundProvider';
import { GameNav } from './GameNav';
import { gameAt } from './games';

function subscribeToHash(callback: () => void): () => void {
  window.addEventListener('hashchange', callback);
  return () => window.removeEventListener('hashchange', callback);
}

function currentGame() {
  return gameAt(window.location.hash);
}

function useCurrentGame() {
  return useSyncExternalStore(subscribeToHash, currentGame, () => gameAt('#/'));
}

const root = document.getElementById('root');
if (!root) throw new Error('Root element not found');

function App() {
  const game = useCurrentGame();
  return (
    <QueryProvider>
      <SoundProvider>
        <div className="flex flex-col h-full">
          <header className="flex min-w-0 items-center gap-2 px-3 py-1 bg-ds-surface">
            <GameNav current={game} />
            <div className="flex shrink-0 items-center gap-2">
              <SoundToggle />
              <NavLangToggle />
            </div>
          </header>
          <main className="flex-1 flex flex-col min-h-0">
            <Fragment key={game.name}>{game.page}</Fragment>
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
