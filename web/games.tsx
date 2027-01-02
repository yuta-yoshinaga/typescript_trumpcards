import type { ReactNode } from 'react';
import { BlackJackPage } from './go/frontend/src/pages/BlackJackPage';
import { CasinoWarPage } from './go/frontend/src/pages/CasinoWarPage';

/** The supported games, their addresses, navigation labels, and pages. */
export const games = [
  { name: 'blackjack', hash: '#/', navKey: 'nav.blackjack', page: <BlackJackPage variant="blackjack" /> },
  { name: 'spanish21', hash: '#/spanish21', navKey: 'nav.spanish21', page: <BlackJackPage variant="spanish21" /> },
  { name: 'doubleexposure', hash: '#/doubleexposure', navKey: 'nav.doubleexposure', page: <BlackJackPage variant="doubleexposure" /> },
  { name: 'casinowar', hash: '#/casinowar', navKey: 'nav.casinowar', page: <CasinoWarPage /> },
] as const satisfies readonly { name: string; hash: string; navKey: string; page: ReactNode }[];

/** Returns the selected game, defaulting unknown addresses to Blackjack. */
export function gameAt(hash: string) {
  return games.find((game) => game.hash === hash) ?? games[0];
}
