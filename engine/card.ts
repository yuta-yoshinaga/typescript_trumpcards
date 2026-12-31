/** トランプのスートです。 */
export type Design = 'SPADE' | 'CLOVER' | 'HEART' | 'DIAMOND';

/** トランプのカードです。 */
export type Card = { design: Design; value: number };

/** 52枚のカードを作り、Fisher-Yates法で混ぜます。 */
export function newDeck(): Card[] {
	const cards: Card[] = [];
	for (const design of ['SPADE', 'CLOVER', 'HEART', 'DIAMOND'] as const) {
		for (let value = 1; value <= 13; value++) cards.push({ design, value });
	}
	for (let i = cards.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1));
		[cards[i], cards[j]] = [cards[j], cards[i]];
	}
	return cards;
}
