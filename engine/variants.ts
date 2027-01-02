import type { Card } from './card.js';
import type { Hand } from './hand.js';
import { doubleExposureAdvice, doubleExposureUnavailableSurrenderAdvice, spanish21Advice } from './variant-strategy.js';
import { Advice, basicStrategy, unavailableSurrenderAdvice } from './strategy.js';

/** 利用者が選ぶゲームの種類です。 */
export type VariantName = 'blackjack' | 'spanish21' | 'doubleexposure';

/** バリアントの追加配当です。 */
export type VariantBonus = {
	/** ボーナスの翻訳キー */
	key: string;
	/** 賭け金に対する配当倍率 */
	odds: number;
};

/** プレイヤー 21 の勝利メッセージです。 */
export type VariantMessage = {
	/** 表示する文 */
	message: string;
	/** 翻訳キー */
	messageCode: string;
};

/** バリアントごとのルールと助言です。 */
export type Variant = {
	/** 10 を山札に入れるか */
	withTens: boolean;
	/** プレイヤーの 21 がディーラーの 21 に必ず勝つか */
	player21AlwaysWins: boolean;
	/** ナチュラル同士の同点でプレイヤーが勝つか */
	playerNaturalWinsTie: boolean;
	/** ディーラーのカードを最初から表にするか */
	dealerCardsFaceUp: boolean;
	/** インシュランスを出すか */
	insuranceOffered: boolean;
	/** 同点をディーラーの勝ちにするか */
	dealerWinsTies: boolean;
	/** ナチュラルの配当倍率 */
	naturalOdds: 1.5 | 1;
	/** 手札の追加配当を返す */
	bonus?: (hand: Hand) => VariantBonus | undefined;
	/** 基本戦略を返す */
	advice: (hand: Hand, dealer: readonly Card[], hitsSoft17: boolean) => number;
	/** サレンダー不能時の代替操作を返す */
	unavailableSurrenderAdvice: (hand: Hand, dealer: readonly Card[]) => number;
	/** プレイヤー21とディーラー21が同時に成立したときの勝利メッセージ */
	player21Message?: VariantMessage;
};

/** 各ゲームのルールです。 */
export const variants: Readonly<Record<VariantName, Variant>> = {
	blackjack: {
		withTens: true,
		player21AlwaysWins: false,
		playerNaturalWinsTie: false,
		dealerCardsFaceUp: false,
		insuranceOffered: true,
		dealerWinsTies: false,
		naturalOdds: 1.5,
		advice: (hand, dealer, hitsSoft17) => basicStrategy(hand, dealer[0], hitsSoft17),
		unavailableSurrenderAdvice: (hand) => unavailableSurrenderAdvice(hand),
	},
	spanish21: {
		withTens: false,
		player21AlwaysWins: true,
		playerNaturalWinsTie: true,
		dealerCardsFaceUp: false,
		insuranceOffered: true,
		dealerWinsTies: false,
		naturalOdds: 1.5,
		bonus: spanish21Bonus,
		advice: spanish21Advice,
		unavailableSurrenderAdvice: () => Advice.hit,
		player21Message: { message: 'You win: in Spanish 21, a player 21 beats a dealer 21.', messageCode: 'spanish21.result.player21BeatsDealer21' },
	},
	doubleexposure: {
		withTens: true,
		player21AlwaysWins: false,
		playerNaturalWinsTie: true,
		dealerCardsFaceUp: true,
		insuranceOffered: false,
		dealerWinsTies: true,
		naturalOdds: 1,
		advice: doubleExposureAdvice,
		unavailableSurrenderAdvice: doubleExposureUnavailableSurrenderAdvice,
	},
};

/** Spanish 21 のボーナス配当を返します。 */
function spanish21Bonus(hand: Hand): VariantBonus | undefined {
	if (hand.score !== 21) return undefined;
	const cards = hand.cards;
	if (cards.length === 3 && cards.map(({ value }) => value).sort().join(',') === '6,7,8') return suitBonus('678', cards);
	if (cards.length === 3 && cards.every(({ value }) => value === 7)) return suitBonus('777', cards);
	if (cards.length === 5) return { key: 'spanish21.bonus.fivecard21', odds: 1.5 };
	if (cards.length === 6) return { key: 'spanish21.bonus.sixcard21', odds: 2 };
	if (cards.length >= 7) return { key: 'spanish21.bonus.sevencard21', odds: 3 };
	return undefined;
}

/** 678 と 777 のボーナス倍率をスートで決めます。 */
function suitBonus(kind: string, cards: Hand['cards']): VariantBonus {
	const suits = new Set(cards.map(({ design }) => design));
	const ending = suits.size > 1 ? 'mixed' : suits.has('SPADE') ? 'spade' : 'samesuit';
	return { key: `spanish21.bonus.${kind}.${ending}`, odds: ending === 'spade' ? 3 : ending === 'samesuit' ? 2 : 1.5 };
}
