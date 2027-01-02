export * from './go/frontend/src/api/games/blackjack';
import { createBlackJackLikeApi } from './go/frontend/src/api/games/blackjack';
import { gameExec } from './gameExec';

export const spanish21Api = createBlackJackLikeApi('spanish21');
export const doubleexposureApi = createBlackJackLikeApi('doubleexposure');
export const actionLogApi = { blackjack: () => gameExec('blackjack', { command: 'log' }) };
