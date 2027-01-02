import { BlackJackGame, CasinoWarGame, type ActionLogResponse, type BlackJackResponse, type CasinoWarResponse } from '../engine/index.ts';

export const sessionId = 'local';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
  ) {
    super(`HTTP error: ${status}`);
    this.name = 'ApiError';
  }
}

const games: Record<string, { exec(request: any): GameResponse }> = {
  blackjack: new BlackJackGame(),
  spanish21: new BlackJackGame({ variant: 'spanish21' }),
  doubleexposure: new BlackJackGame({ variant: 'doubleexposure' }),
  casinowar: new CasinoWarGame(),
};

type GameResponse = BlackJackResponse | CasinoWarResponse | ActionLogResponse;

export async function gameExec<T extends GameResponse>(name: string, body: { command: string; amount?: number; [key: string]: unknown }): Promise<T> {
  if (!Object.hasOwn(games, name)) throw new ApiError(404);
  return games[name].exec(body) as T;
}

/** Same as in Go's gameExec.ts. */
export function createBetAmountApi<Response, CommandName extends string>(gameName: string) {
  return {
    exec: (command: CommandName, amount?: number) => gameExec(gameName, { command, amount }) as Promise<Response>,
  };
}
