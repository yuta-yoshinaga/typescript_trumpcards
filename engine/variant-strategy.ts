import type { Card } from './card.js';
import { Advice, dealerColumn, pairValue } from './strategy.js';
import { type Hand, isSoft, scoreOf } from './hand.js';

/** 行はハード 5..18、列はディーラーの 2..10,A です。 */
const spanishHard = [
	'1111111111',
	'1111111111',
	'1111111111',
	'1111111111',
	'1111311111',
	'3333333111',
	'3333333111',
	'1111111111',
	'1111111111',
	'1122211111',
	'2222211111',
	'2222211111',
	'2222222225',
	'2222222222',
];
/** 行はソフト 13..20、列はディーラーの 2..10,A です。 */
const spanishSoft = [
	'1111111111',
	'1111111111',
	'1111311111',
	'1113311111',
	'1133311111',
	'2277722111',
	'2222222222',
	'2222222222',
];
/** 行はペア値 1..10、列はディーラーの 2..10,A です。 */
const spanishPairs = [
	'4444444444',
	'4444444111',
	'4444444111',
	'1111111111',
	'3333333111',
	'1144411111',
	'4444441111',
	'4444444444',
	'2444424422',
	'2222222222',
];

/** Spanish 21 の基本戦略を返します。 */
export function spanish21Advice(hand: Hand, dealer: readonly Card[]): number {
	const column = dealerColumn(dealer[0]);
	const pair = pairValue(hand);
	if (pair !== undefined) return Number(spanishPairs[pair - 1][column]);
	if (isSoft(hand.cards)) return Number(spanishSoft[Math.min(7, hand.score - 13)][column]);
	return Number(spanishHard[Math.min(13, hand.score - 5)][column]);
}

/** 行はハード 5..20、列はディーラーのハード 4..20、次にソフト 12..20 です。 */
const exposureHard = [
	'11111111113331115111111115',
	'11111111113331115111111115',
	'11111111113331115111111115',
	'11111111333331115111111115',
	'13311111333331115111111115',
	'33333111333331115113331115',
	'33333311333331111133331111',
	'22211115222221115111121115',
	'22211155222221155112221155',
	'22211155222221155522221155',
	'22211555222221155522221155',
	'22215555222221155522221155',
	'22225555222221555522221555',
	'22222222222222555222222555',
	'22222222222222255222222255',
	'22222222222222225222222225',
];
/** 行はソフト 13..20、列はディーラーのハード 4..20、次にソフト 12..20 です。 */
const exposureSoft = [
	'11111111333331115111111115',
	'11111111333331115111111115',
	'11311111333331115111111115',
	'13311111333331115111111115',
	'13311111333331115111111115',
	'77721111333332115111112115',
	'22222222777772215222222215',
	'22222222277772225222222225',
];
/** 行はペア値 1..10、列はディーラーのハード 4..20、次にソフト 12..20 です。 */
const exposurePairs = [
	'44444444444444444444444444',
	'44411111444444115111114115',
	'44411111444444115111114115',
	'11111111444441115111111115',
	'33333111333341115113331115',
	'44411115444444115111124115',
	'44411155444444155522224155',
	'44444555444444155524444155',
	'44424222444442455222242455',
	'22222222244442225222222225',
];

/** Double Exposure の戦略を表から返します。 */
export function doubleExposureAdvice(hand: Hand, dealer: readonly Card[]): number {
	if (hand.score === 21) return Advice.stand;
	const total = scoreOf(dealer);
	const soft = isSoft(dealer);
	const column = soft ? 17 + Math.min(20, total) - 12 : total - 4;
	const pair = pairValue(hand);
	if (pair !== undefined) return Number(exposurePairs[pair - 1][column]);
	if (isSoft(hand.cards)) return Number(exposureSoft[hand.score - 13][column]);
	return Number(exposureHard[hand.score - 5][column]);
}

/** Double Exposure の表がサレンダーを勧める手札で、サレンダーできないときに代わりに選ぶ操作を返します。 */
export function doubleExposureUnavailableSurrenderAdvice(hand: Hand, dealer: readonly Card[]): number {
	const total = scoreOf(dealer);
	// スタンドを選ぶ最低の点数。ディーラーの合計が表になければ、いつもヒットします。
	const standFrom = isSoft(dealer) ? { 12: 15 }[total] : { 8: 16, 9: 16, 10: 15, 11: 14 }[total];
	return standFrom !== undefined && hand.score >= standFrom ? Advice.stand : Advice.hit;
}
