import type { Card } from './card.js';

/** この点数を超えるとバーストです。 */
export const BUST_OVER = 21;

/** ブラックジャックでのカードの値を返します。J・Q・K は 10、A は 1 です。 */
export function cardValue(card: Card): number {
	return Math.min(card.value, 10);
}

/** A をすべて 1 と数えた点数を計算します。 */
function hardScoreOf(cards: readonly Card[]): number {
	return cards.reduce((sum, card) => sum + cardValue(card), 0);
}

/** 手札の点数を計算します。A は、バーストしない限り 1 枚だけ 11 と数えます。 */
export function scoreOf(cards: readonly Card[]): number {
	return hardScoreOf(cards) + (isSoft(cards) ? 10 : 0);
}

/** A を 11 と数えている手札かを返します。 */
export function isSoft(cards: readonly Card[]): boolean {
	return cards.some((card) => card.value === 1) && hardScoreOf(cards) + 10 <= BUST_OVER;
}

/** 最初の 2 枚だけで 21 かを返します。 */
export function isBlackJack(cards: readonly Card[]): boolean {
	return cards.length === 2 && scoreOf(cards) === BUST_OVER;
}

/** 勝敗です。1 は勝ち、0 は引き分け、-1 は負けです。 */
export type Result = 1 | 0 | -1;

/** プレイヤーの手札 1 つと、その賭け金や状態です。スプリットすると増えます。 */
export class Hand {
	/** 手札のカード */
	cards: Card[];
	/** 賭け金 */
	bet: number;
	/** スプリットでできた手札か。21 でも 3:2 の配当になりません。 */
	fromSplit: boolean;
	/** スタンドしたか */
	stood = false;
	/** ダブルダウンしたか */
	doubled = false;
	/** サレンダーしたか */
	surrendered = false;
	/** 精算後の勝敗 */
	result: Result = 0;
	/** 精算後のチップの増減 */
	netChange = 0;
	/** ボーナスの翻訳キー */
	bonusKey = '';
	/** ボーナス額 */
	bonusAmount = 0;

	/** 手札を作ります。 */
	constructor(cards: Card[] = [], bet = 0, fromSplit = false) {
		this.cards = cards;
		this.bet = bet;
		this.fromSplit = fromSplit;
	}

	/** 点数 */
	get score(): number {
		return scoreOf(this.cards);
	}

	/** バーストしたか */
	get busted(): boolean {
		return this.score > BUST_OVER;
	}

	/** 配られた 2 枚だけで 21 か。スプリットでできた手札は含みません。 */
	get isNatural(): boolean {
		return isBlackJack(this.cards) && !this.fromSplit;
	}

	/** 操作が終わったか */
	get isFinished(): boolean {
		return this.stood || this.busted || this.surrendered;
	}

	/** 値の同じ 2 枚で、分けられるか */
	get canSplit(): boolean {
		return this.cards.length === 2 && cardValue(this.cards[0]) === cardValue(this.cards[1]);
	}

	/** 最初の 2 枚のまま、まだ降りられるか */
	get canSurrender(): boolean {
		return this.cards.length === 2 && !this.isFinished;
	}
}
