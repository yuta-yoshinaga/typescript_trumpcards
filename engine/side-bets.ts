import type { Card } from './card.js';

/** サイドベットの役です。odds は賭け金に対する配当の倍率です。 */
export type SideBetOutcome = {
	/** 役の番号 */
	type: number;
	/** 役の英語名 */
	name: string;
	/** 賭け金に対する配当倍率 */
	odds: number;
};

/** 役がない結果です。 */
const noOutcome: SideBetOutcome = { type: 0, name: '', odds: 0 };

/** 赤いカードかを返します。 */
function isRed(card: Card): boolean {
	return card.design === 'HEART' || card.design === 'DIAMOND';
}

/** プレイヤーの最初の 2 枚が、同じ数字のペアかを調べます。 */
export function perfectPairs(first: Card, second: Card): SideBetOutcome {
	if (first.value !== second.value) return noOutcome;
	if (first.design === second.design) return { type: 3, name: 'Perfect Pair', odds: 25 };
	if (isRed(first) === isRed(second)) return { type: 2, name: 'Colored Pair', odds: 12 };
	return { type: 1, name: 'Mixed Pair', odds: 6 };
}

/** プレイヤーの最初の 2 枚とディーラーの見えている 1 枚で、ポーカーの役を調べます。 */
export function twentyOnePlus3(first: Card, second: Card, dealerUp: Card): SideBetOutcome {
	const cards = [first, second, dealerUp];
	const [low, middle, high] = cards.map((card) => card.value).sort((a, b) => a - b);
	const flush = cards.every((card) => card.design === first.design);
	const trips = low === high;
	// A は 2 の前にも K の後にも並びます。
	const straight = middle + 1 === high && (low + 1 === middle || (low === 1 && high === 13));
	if (trips && flush) return { type: 5, name: 'Suited Trips', odds: 100 };
	if (straight && flush) return { type: 4, name: 'Straight Flush', odds: 40 };
	if (trips) return { type: 3, name: 'Three of a Kind', odds: 30 };
	if (straight) return { type: 2, name: 'Straight', odds: 10 };
	if (flush) return { type: 1, name: 'Flush', odds: 5 };
	return noOutcome;
}
