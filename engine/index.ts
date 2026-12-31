import { BlackJack, DECK_PENETRATION, DEFAULT_CHIPS, Phase, RuleError, SurrenderRule } from './blackjack.js';
import type { Card } from './card.js';
import { type Hand, isBlackJack, type Result, scoreOf } from './hand.js';

export type { Card };

/** 手札 1 つの応答です。result と netChange は、ラウンドが終わると付きます。 */
export type HandResponse = {
	score: number;
	cards: Card[];
	bet: number;
	stood: boolean;
	doubled: boolean;
	busted: boolean;
	isBlackJack: boolean;
	canSplit: boolean;
	surrendered: boolean;
	canSurrender: boolean;
	result?: Result;
	netChange?: number;
	bonusKey: string;
	bonusAmount: number;
};

/** go_trumpcards の BlackJackResponse と同じ形の応答です。 */
export type BlackJackResponse = {
	dealer: { score: number; cards: Card[]; chips: number };
	player: { score: number; cards: null; chips: number };
	hands: HandResponse[];
	currentHandIdx: number;
	phase: Phase;
	doubleDownBlock: number;
	insuranceBet: number;
	insuranceAvailable: boolean;
	surrenderRule: number;
	message: string;
	messageCode?: string;
} & typeof notYet;

/** 棋譜の応答です。ラウンドが終わるまでは空です。 */
export type ActionLogResponse = { entries: BlackJack['actionLog'] };

/** まだ作っていない機能の項目です。go_trumpcards の初期値を返します。 */
const notYet = {
	hintEnabled: false,
	suggestedAction: 0,
	deckCount: 1,
	deckPenetration: DECK_PENETRATION,
	dealerHitsSoft17: false,
	doubleAfterSplit: true,
	countingEnabled: false,
	countingSystem: 0,
	runningCount: 0,
	trueCount: 0,
	cpuPlayerCount: 0,
	multiHandCount: 1,
	perfectPairsBet: 0,
	twentyOnePlus3Bet: 0,
};

/** ラウンドの結果ごとの文と翻訳キーです。 */
const resultMessages = {
	1: { message: 'You are the winner.', messageCode: 'blackjack.result.win' },
	0: { message: 'It is a draw.', messageCode: 'blackjack.result.draw' },
	'-1': { message: 'It is your loss.', messageCode: 'blackjack.result.lose' },
};

/** コマンド名ごとの操作です。 */
const actions = {
	reset: (game: BlackJack) => game.reset(),
	bet: (game: BlackJack, amount: number) => game.bet(amount),
	hit: (game: BlackJack) => game.hit(),
	stand: (game: BlackJack) => game.stand(),
	doubledown: (game: BlackJack) => game.doubleDown(),
	split: (game: BlackJack) => game.split(),
	insurance: (game: BlackJack) => game.insurance(),
	declineinsurance: (game: BlackJack) => game.declineInsurance(),
	surrender: (game: BlackJack) => game.surrender(),
	earlysurrender: (game: BlackJack) => game.earlySurrender(),
	declineearlysurrender: (game: BlackJack) => game.declineEarlySurrender(),
	setsurrenderrule: (game: BlackJack, amount: number) => game.setSurrenderRule(amount),
};

/** ゲームを進めるコマンドです。名前は go_trumpcards と同じです。 */
export type Command = keyof typeof actions;

/** go_trumpcards のサーバーと同じコマンドを受け、同じ形で答えるブラックジャックです。 */
export class BlackJackGame {
	/** ルールと状態 */
	private readonly game: BlackJack;

	/** ゲームを作ります。newDeck を渡すと、その並びの山札を使います。 */
	constructor({ chips = DEFAULT_CHIPS, newDeck }: { chips?: number; newDeck?: () => Card[] } = {}) {
		this.game = new BlackJack(chips, newDeck);
	}

	/** 棋譜を返します。 */
	exec(request: { command: 'log' }): ActionLogResponse;
	/** ゲームを進めます。ルール上できない操作では状態を変えず、理由を message に入れて返します。 */
	exec(request: { command: Command; amount?: number }): BlackJackResponse;
	/** コマンドを実行します。返す値を書き換えても、ゲームには影響しません。 */
	exec({ command, amount = 0 }: { command: Command | 'log'; amount?: number }): ActionLogResponse | BlackJackResponse {
		if (command === 'log') return structuredClone({ entries: this.game.phase === Phase.end ? this.game.actionLog : [] });
		if (!Object.hasOwn(actions, command)) throw new Error(`Unknown command: ${command}`);
		let refusal: string | undefined;
		try {
			actions[command](this.game, amount);
		} catch (error) {
			if (!(error instanceof RuleError)) throw error;
			refusal = error.message;
		}
		return structuredClone(this.respond(refusal));
	}

	/** 今の状態を応答の形にします。 */
	private respond(refusal?: string): BlackJackResponse {
		const { game } = this;
		const ended = game.phase === Phase.end;
		return {
			...notYet,
			dealer: {
				score: ended ? scoreOf(game.dealer) : 0,
				cards: ended ? game.dealer : game.dealer.slice(0, 1),
				chips: DEFAULT_CHIPS,
			},
			player: { score: 0, cards: null, chips: game.chips },
			hands: game.hands.map((hand) => this.respondHand(hand, ended)),
			currentHandIdx: game.currentHandIdx,
			phase: game.phase,
			doubleDownBlock: game.doubleDownBlock,
			insuranceBet: game.insuranceBet,
			insuranceAvailable: game.insuranceAvailable,
			surrenderRule: game.surrenderRule,
			message: '',
			...(ended && resultMessages[game.roundResult]),
			...(refusal !== undefined && { message: refusal, messageCode: undefined }),
		};
	}

	/** 手札 1 つを応答の形にします。 */
	private respondHand(hand: Hand, ended: boolean): HandResponse {
		return {
			score: hand.score,
			cards: hand.cards,
			bet: hand.bet,
			stood: hand.stood,
			doubled: hand.doubled,
			busted: hand.busted,
			isBlackJack: isBlackJack(hand.cards),
			canSplit: hand.canSplit,
			surrendered: hand.surrendered,
			canSurrender: this.game.surrenderRule !== SurrenderRule.none && hand.canSurrender,
			...(ended && { result: hand.result, netChange: hand.netChange }),
			bonusKey: '',
			bonusAmount: 0,
		};
	}
}
