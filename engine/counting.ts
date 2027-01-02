import type { Card } from './card.js';
import { cardValue } from './hand.js';

/** カードの数え方です。値は go_trumpcards と同じです。 */
export const CountingSystem = {
	/** 10 と A を -1、2 から 6 を +1 とする平衡法 */
	hiLo: 0,
	/** 10 と A を -1、2 から 7 を +1 とする非平衡法 */
	ko: 1,
	/** 小さい数字ほど重く数える平衡法 */
	zen: 2,
	/** A を 0 とし、2 から 6 を重く数える平衡法 */
	omegaII: 3,
} as const;

/** 数え方ごとの、A,2,...,10 のカードの値です。J・Q・K は 10 と同じです。 */
const cardCounts: Readonly<Record<number, readonly number[]>> = {
	[CountingSystem.hiLo]: [-1, 1, 1, 1, 1, 1, 0, 0, 0, -1],
	[CountingSystem.ko]: [-1, 1, 1, 1, 1, 1, 1, 0, 0, -1],
	[CountingSystem.zen]: [-1, 1, 1, 2, 2, 2, 1, 0, -1, -2],
	[CountingSystem.omegaII]: [0, 1, 1, 2, 2, 2, 1, 0, -1, -2],
};

/** カードを見たときに、カウントに足す値を返します。 */
export function countingValue(card: Card, system: number): number {
	return cardCounts[system][cardValue(card) - 1];
}

/** 全部のカードを数えると 0 に戻る数え方かを返します。戻らない KO では、残りのデッキ数で割りません。 */
export function isBalanced(system: number): boolean {
	return system !== CountingSystem.ko;
}
