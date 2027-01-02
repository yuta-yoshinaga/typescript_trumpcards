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

const game = new BlackJackGame();

type GameResponse = BlackJackResponse | ActionLogResponse;

export function gameExec<T extends GameResponse>(name: string, body: { command: Command; amount?: number; [key: string]: unknown }): Promise<T>;
export function gameExec(name: string, body: { command: 'log' }): Promise<ActionLogResponse>;
export async function gameExec(
  name: string,
  body: { command: 'log' } | { command: Command; amount?: number; [key: string]: unknown },
): Promise<GameResponse> {
  if (name !== 'blackjack') throw new ApiError(404);
  if (body.command === 'log') return game.exec({ command: 'log' });
  return game.exec(body);
}
