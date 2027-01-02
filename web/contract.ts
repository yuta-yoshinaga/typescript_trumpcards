import type { ActionLogResponse as EngineActionLogResponse, BlackJackResponse as EngineBlackJackResponse, CasinoWarResponse as EngineCasinoWarResponse } from '../engine/index.ts';
import type { ActionLogEntry, ActionLogResponse } from './go/frontend/src/types/common';
import type { BlackJackResponse as FrontendBlackJackResponse } from './go/frontend/src/types/games/blackjack';
import type { CasinoWarResponse as FrontendCasinoWarResponse } from './go/frontend/src/types/games/casinowar';

// Go currently sends player.cards as null, so compare that player without cards.
type EnginePlayerWithoutCards = Omit<EngineBlackJackResponse['player'], 'cards'>;
type FrontendPlayerWithoutCards = Omit<FrontendBlackJackResponse['player'], 'cards'>;
type EngineResponseWithoutPlayerCards = Omit<EngineBlackJackResponse, 'player'> & {
  player: EnginePlayerWithoutCards;
};
type FrontendResponseWithoutPlayerCards = Omit<FrontendBlackJackResponse, 'player'> & {
  player: FrontendPlayerWithoutCards;
};

declare const engineBlackjackResponse: EngineResponseWithoutPlayerCards;
const blackjackResponse: FrontendResponseWithoutPlayerCards = engineBlackjackResponse;
declare const engineCasinoWarResponse: EngineCasinoWarResponse;
const casinoWarResponse: FrontendCasinoWarResponse = engineCasinoWarResponse;
// Go sends detailCode in place of detail in action log entries.
type GoActionLogEntry = Omit<ActionLogEntry, 'detail'> & { detailCode: string };
type GoActionLogResponse = Omit<ActionLogResponse, 'entries'> & { entries: GoActionLogEntry[] };
declare const engineActionLogResponse: EngineActionLogResponse;
const actionLogResponse: GoActionLogResponse = engineActionLogResponse;
void blackjackResponse;
void casinoWarResponse;
void actionLogResponse;
