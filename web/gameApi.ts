export * from './go/frontend/src/api/games/blackjack';
export { spanish21Api } from './go/frontend/src/api/games/spanish21';
export { doubleexposureApi } from './go/frontend/src/api/games/doubleexposure';
export { casinowarApi } from './go/frontend/src/api/games/casinowar';
import { gameExec } from './gameExec';

export const actionLogApi = {
  blackjack: () => gameExec('blackjack', { command: 'log' }),
  spanish21: () => gameExec('spanish21', { command: 'log' }),
  doubleexposure: () => gameExec('doubleexposure', { command: 'log' }),
  casinowar: () => gameExec('casinowar', { command: 'log' }),
};
