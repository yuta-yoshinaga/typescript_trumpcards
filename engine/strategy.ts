import type { Card } from './card.js';
import { cardValue, type Hand, isSoft } from './hand.js';

/** 基本戦略の助言です。 */
export const Advice = {
	/** 助言なし */
	none: 0,
	/** ヒット */
	hit: 1,
	/** スタンド */
	stand: 2,
	/** ダブルダウン。できない場合はヒット */
	double: 3,
	/** スプリット */
	split: 4,
	/** サレンダー。できない場合はヒット */
	surrender: 5,
	/** インシュランスを辞退 */
	declineInsurance: 6,
	/** ダブルダウン。できない場合はスタンド */
	doubleOrStand: 7,
} as const;

/** サレンダーできない手札で、代わりに選ぶ操作を返します。 */
export function unavailableSurrenderAdvice(hand: Hand): number {
	return hand.score >= 17 ? Advice.stand : Advice.hit;
}

/** 列はディーラーの 2,3,...,10,A、行はペア値 1..10 です。 */
const pairTable = [
	'4444444444',
	'4444441111',
	'4444441111',
	'1114411111',
	'3333333311',
	'4444411111',
	'4444441111',
	'4444444444',
	'4444424422',
	'2222222222',
];

/** 列はディーラーの 2,3,...,10,A、行はソフト 13..20 です。21 も最後の行です。 */
const softTable = [
	'1113311111',
	'1113311111',
	'1133311111',
	'1133311111',
	'1333311111',
	'7777722111',
	'2222222222',
	'2222222222',
];

/** 列はディーラーの 2,3,...,10,A、行はハード 5..17 です。17 より上も最後の行です。 */
const hardTable = [
	'1111111111',
	'1111111111',
	'1111111111',
	'1111111111',
	'1333311111',
	'3333333311',
	'3333333331',
	'1122211111',
	'2222211111',
	'2222211111',
	'2222211151',
	'2222211555',
	'2222222222',
];

/** 値の同じ 2 枚ならその値を、違えば undefined を返します。 */
export function pairValue({ cards }: Hand): number | undefined {
	return cards.length === 2 && cardValue(cards[0]) === cardValue(cards[1]) ? cardValue(cards[0]) : undefined;
}

/** ディーラーのカードを基本戦略表の列番号に変換します。 */
export function dealerColumn(card: Card): number {
	const value = cardValue(card);
	return value === 1 ? 9 : value - 2;
}

/** 基本戦略の助言を返します。hitsSoft17 は、ディーラーが A を 11 と数えた 17 でも引くルールかです。 */
export function basicStrategy(hand: Hand, dealerUp: Card, hitsSoft17: boolean): number {
	const dealer = cardValue(dealerUp);
	const column = dealerColumn(dealerUp);
	const pair = pairValue(hand);
	if (pair !== undefined) return Number(pairTable[pair - 1][column]);
	const { score } = hand;
	if (isSoft(hand.cards)) {
		if (hitsSoft17 && score === 19 && dealer === 6) return Advice.doubleOrStand;
		return Number(softTable[Math.min(score, 20) - 13][column]);
	}
	if (hitsSoft17 && dealer === 1) {
		if (score === 11) return Advice.double;
		if (score === 15 || score === 17) return Advice.surrender;
	}
	return Number(hardTable[Math.min(score, 17) - 5][column]);
}
