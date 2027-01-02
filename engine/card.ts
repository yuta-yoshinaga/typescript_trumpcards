/** トランプのスートです。 */
export type Design = 'SPADE' | 'CLOVER' | 'HEART' | 'DIAMOND';

/** トランプのカードです。 */
export type Card = {
	/** スート */
	design: Design;
	/** 数字。A は 1、J・Q・K は 11・12・13 */
	value: number;
};

/** 52枚のカードを decks 組作り、まとめてFisher-Yates法で混ぜます。 */
export function newDeck(decks = 1): Card[] {
	const cards: Card[] = [];
	for (let deck = 0; deck < decks; deck++) {
		for (const design of ['SPADE', 'CLOVER', 'HEART', 'DIAMOND'] as const) {
			for (let value = 1; value <= 13; value++) {
				cards.push({ design, value });
			}
		}
	}
	for (let i = cards.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1));
		[cards[i], cards[j]] = [cards[j], cards[i]];
	}
	return cards;
}
