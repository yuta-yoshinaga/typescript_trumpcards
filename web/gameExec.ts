import { BlackJackGame, type ActionLogResponse, type BlackJackResponse, type Command } from '../engine/index.ts';

export const sessionId = 'local';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
  ) {
    super(`HTTP error: ${status}`);
    this.name = 'ApiError';
  }
}

const games = {
  blackjack: new BlackJackGame(),
  spanish21: new BlackJackGame({ variant: 'spanish21' }),
  doubleexposure: new BlackJackGame({ variant: 'doubleexposure' }),
};

type GameResponse = BlackJackResponse | ActionLogResponse;

export function gameExec<T extends GameResponse>(name: string, body: { command: Command; amount?: number; [key: string]: unknown }): Promise<T>;
export function gameExec(name: string, body: { command: 'log' }): Promise<ActionLogResponse>;
export async function gameExec(
  name: string,
  body: { command: 'log' } | { command: Command; amount?: number; [key: string]: unknown },
): Promise<GameResponse> {
  if (!Object.hasOwn(games, name)) throw new ApiError(404);
  const game = games[name as keyof typeof games];
  if (body.command === 'log') return game.exec({ command: 'log' });
  return game.exec(body);
}
