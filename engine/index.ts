import {
	type BetOptions,
	BlackJack,
	DEFAULT_CHIPS,
	DEFAULT_RULES,
	Phase,
	RuleError,
	type SideBetResult,
	SurrenderRule,
	type TableRules,
} from './blackjack.js';
import type { Card } from './card.js';
import type { CpuSeat } from './cpu.js';
import { type Hand, isBlackJack, type Result, scoreOf } from './hand.js';
import type { VariantName } from './variants.js';

/** API で使うカード型を公開します。 */
export type { Card };

/** 手札 1 つの応答です。result と netChange は、ラウンドが終わると付きます。 */
export type HandResponse = {
	/** 21 を超えない範囲で A を 11 と数えた点数 */
	score: number;
	/** 手札のカード */
	cards: Card[];
	/** 手札の賭け金 */
	bet: number;
	/** 手札を止めたか */
	stood: boolean;
	/** ダブルダウン済みか */
	doubled: boolean;
	/** 点数が 21 を超えたか */
	busted: boolean;
	/** 最初の 2 枚で 21 か */
	isBlackJack: boolean;
	/** 同じ値の 2 枚を分けられるか */
	canSplit: boolean;
	/** サレンダー済みか */
	surrendered: boolean;
	/** 現在サレンダーできるか */
	canSurrender: boolean;
	/** ラウンド終了時の勝敗 */
	result?: Result;
	/** ラウンド終了時のチップ増減 */
	netChange?: number;
	/** ボーナスの翻訳キー */
	bonusKey: string;
	/** ボーナス額 */
	bonusAmount: number;
};

/** コンピューターの席の応答です。手札の勝敗は付きません。 */
export type CpuPlayerResponse = {
	/** チップ */
	chips: number;
	/** 手札 */
	hands: Omit<HandResponse, 'result' | 'netChange'>[];
	/** インシュランスの額 */
	insuranceBet: number;
};

/** go_trumpcards の BlackJackResponse と同じ形の応答です。 */
export type BlackJackResponse = {
	/** ディーラーの手札とチップ */
	dealer: {
		/** ディーラーの点数。終了前は伏せ札を含めないため 0 */
		score: number;
		/** ディーラーのカード。終了前は最初の 1 枚のみ */
		cards: Card[];
		/** API 互換用のディーラーチップ */
		chips: number;
	};
	/** API 互換用のプレイヤー情報 */
	player: {
		/** API 互換用の点数 */
		score: number;
		/** 現行応答では使わないため null */
		cards: null;
		/** プレイヤーのチップ */
		chips: number;
	};
	/** プレイヤーの各手札 */
	hands: HandResponse[];
	/** 現在操作中の手札の位置 */
	currentHandIdx: number;
	/** ゲームの進行段階 */
	phase: Phase;
	/** ダブルダウンできない理由 */
	doubleDownBlock: number;
	/** インシュランスの賭け金 */
	insuranceBet: number;
	/** インシュランスを選べるラウンドか */
	insuranceAvailable: boolean;
	/** 基本戦略の助言を表示する設定か */
	hintEnabled: boolean;
	/** 基本戦略が勧める操作 */
	suggestedAction: number;
	/** 使用するデッキ数 */
	deckCount: number;
	/** 最初に賭けた手札の数 */
	multiHandCount: number;
	/** Perfect Pairs の賭け金 */
	perfectPairsBet: number;
	/** 21+3 の賭け金 */
	twentyOnePlus3Bet: number;
	/** サイドベットの結果 */
	sideBetResults?: SideBetResult[];
	/** 操作拒否の理由、またはラウンド結果の文 */
	message: string;
	/** message に対応する翻訳キー */
	messageCode?: string;
	/** 山札を作ってから見えたカードのカウント */
	runningCount: number;
	/** 残りの山札 1 デッキあたりのカウント */
	trueCount: number;
	/** コンピューターの席。いなければ省きます。 */
	cpuPlayers?: CpuPlayerResponse[];
	/** Spanish 21 のボーナス翻訳キー */
	bonuses?: string[];
} & TableRules;

/** 棋譜の応答です。ラウンドが終わるまでは空です。 */
export type ActionLogResponse = {
	/** 終了したラウンドの操作履歴 */
	entries: BlackJack['actionLog'];
};

/** ラウンドの結果ごとの文と翻訳キーです。 */
const resultMessages = {
	1: { message: 'You are the winner.', messageCode: 'blackjack.result.win' },
	0: { message: 'It is a draw.', messageCode: 'blackjack.result.draw' },
	'-1': { message: 'It is your loss.', messageCode: 'blackjack.result.lose' },
};

/** コマンドに付ける値です。reset には卓のルール、bet には BetOptions の値を付けられます。 */
type CommandOptions = { amount?: number } & BetOptions & Partial<TableRules>;

/** リセットします。卓のルールを 1 つでも渡すと、渡さない項目は最初の値に戻します。値が誤りなら、リセットだけします。 */
function reset(game: BlackJack, options: CommandOptions): void {
	game.reset();
	const names = Object.keys(DEFAULT_RULES) as (keyof TableRules)[];
	const given = names.filter((name) => options[name] !== undefined);
	if (given.length === 0) return;
	game.setRules({ ...DEFAULT_RULES, ...Object.fromEntries(given.map((name) => [name, options[name]])) });
	game.reset();
}

/** コマンド名ごとの操作です。 */
const actions = {
	reset,
	bet: (game: BlackJack, { amount = 0, ...betOptions }: CommandOptions) => game.bet(amount, betOptions),
	hit: (game: BlackJack) => game.hit(),
	stand: (game: BlackJack) => game.stand(),
	doubledown: (game: BlackJack) => game.doubleDown(),
	split: (game: BlackJack) => game.split(),
	insurance: (game: BlackJack) => game.insurance(),
	declineinsurance: (game: BlackJack) => game.declineInsurance(),
	surrender: (game: BlackJack) => game.surrender(),
	earlysurrender: (game: BlackJack) => game.earlySurrender(),
	declineearlysurrender: (game: BlackJack) => game.declineEarlySurrender(),
	togglehint: (game: BlackJack) => {
		game.hintEnabled = !game.hintEnabled;
	},
	setdeckcount: (game: BlackJack, { amount = 0 }: CommandOptions) => game.setDeckCount(amount),
	setsurrenderrule: (game: BlackJack, { amount = 0 }: CommandOptions) => game.setRules({ surrenderRule: amount }),
	setpenetration: (game: BlackJack, { amount = 0 }: CommandOptions) => game.setRules({ deckPenetration: amount }),
	togglecounting: (game: BlackJack) => game.setRules({ countingEnabled: !game.rules.countingEnabled }),
	setcountingsystem: (game: BlackJack, { amount = 0 }: CommandOptions) => game.setRules({ countingSystem: amount }),
	setcpucount: (game: BlackJack, { amount = 0 }: CommandOptions) => game.setRules({ cpuPlayerCount: amount }),
	togglesoft17: (game: BlackJack) => game.setRules({ dealerHitsSoft17: !game.rules.dealerHitsSoft17 }),
	toggledas: (game: BlackJack) => game.setRules({ doubleAfterSplit: !game.rules.doubleAfterSplit }),
} satisfies Record<Command, (game: BlackJack, options: CommandOptions) => void>;

/** go_trumpcards と同じ API コマンド名です。 */
export type Command =
	| 'reset'
	| 'bet'
	| 'hit'
	| 'stand'
	| 'doubledown'
	| 'split'
	| 'insurance'
	| 'declineinsurance'
	| 'surrender'
	| 'earlysurrender'
	| 'declineearlysurrender'
	| 'togglehint'
	| 'setdeckcount'
	| 'setsurrenderrule'
	| 'setpenetration'
	| 'togglecounting'
	| 'setcountingsystem'
	| 'setcpucount'
	| 'togglesoft17'
	| 'toggledas';

/** ゲームを作るときに選べるものです。newDeck には、使う山札を返す関数を渡せます。 */
export type GameOptions = {
	/** ゲーム開始時のチップ */
	chips?: number;
	/** 使用するデッキ数 */
	deckCount?: number;
	/** 山札を作る関数。withTens は Spanish 21 では false になり、山札に 10 は含まれません。 */
	newDeck?: (deckCount: number, withTens?: boolean) => Card[];
	/** 遊ぶバリアント */
	variant?: VariantName;
};

/** go_trumpcards のサーバーと同じコマンドを受け、同じ形で答えるブラックジャックです。 */
export class BlackJackGame {
	/** ルールと状態 */
	private readonly game: BlackJack;

	/** ゲームを作ります。 */
	constructor({ chips = DEFAULT_CHIPS, deckCount = 1, newDeck, variant = 'blackjack' }: GameOptions = {}) {
		this.game = new BlackJack(chips, deckCount, newDeck, variant);
	}

	/** 棋譜を返します。 */
	exec(request: { command: 'log' }): ActionLogResponse;
	/** ゲームを進めます。ルール上できない操作では状態を変えず、理由を message に入れて返します。 */
	exec(request: { command: Command } & CommandOptions): BlackJackResponse;
	/** コマンドを実行します。返す値を書き換えても、ゲームには影響しません。 */
	exec({ command, ...options }: { command: Command | 'log' } & CommandOptions): ActionLogResponse | BlackJackResponse {
		if (command === 'log') return structuredClone({ entries: this.game.phase === Phase.end ? this.game.actionLog : [] });
		if (!Object.hasOwn(actions, command)) throw new Error(`Unknown command: ${command}`);
		let refusal: string | undefined;
		try {
			actions[command](this.game, options);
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
		const faceUp = ended || game.variant.dealerCardsFaceUp;
		const bonuses = game.hands.map(({ bonusKey }) => bonusKey).filter(Boolean);
		const message = game.variant.player21Message;
		return {
			dealer: {
				score: faceUp ? scoreOf(game.dealer) : 0,
				cards: faceUp ? game.dealer : game.dealer.slice(0, 1),
				chips: DEFAULT_CHIPS,
			},
			player: { score: 0, cards: null, chips: game.chips },
			hands: game.hands.map((hand) => this.respondHand(hand, ended)),
			currentHandIdx: game.currentHandIdx,
			phase: game.phase,
			doubleDownBlock: game.doubleDownBlock,
			insuranceBet: game.insuranceBet,
			insuranceAvailable: game.insuranceAvailable,
			...game.rules,
			hintEnabled: game.hintEnabled,
			suggestedAction: game.suggestedAction,
			deckCount: game.deckCount,
			multiHandCount: game.multiHandCount,
			runningCount: game.runningCount,
			trueCount: game.trueCount,
			...(game.cpuSeats.length > 0 && { cpuPlayers: game.cpuSeats.map((seat) => this.respondSeat(seat)) }),
			perfectPairsBet: game.perfectPairsBet,
			twentyOnePlus3Bet: game.twentyOnePlus3Bet,
			...(game.sideBetResults.length > 0 && { sideBetResults: game.sideBetResults }),
			...(bonuses.length > 0 && { bonuses }),
			message: '',
			...(ended && resultMessages[game.roundResult]),
			...(ended && game.roundResult === 1 && scoreOf(game.dealer) === 21 && message && message),
			...(refusal !== undefined && { message: refusal, messageCode: undefined }),
		};
	}

	/** コンピューターの席 1 つを応答の形にします。 */
	private respondSeat(seat: CpuSeat): CpuPlayerResponse {
		return {
			chips: seat.chips,
			// Go はコンピューターの手札にも '' と 0 を送ります。
			hands: seat.hands.map((hand) => ({ ...this.respondHand(hand, false), bonusKey: '', bonusAmount: 0 })),
			insuranceBet: seat.insuranceBet,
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
			canSurrender: this.game.rules.surrenderRule !== SurrenderRule.none && hand.canSurrender,
			...(ended && { result: hand.result, netChange: hand.netChange }),
			bonusKey: hand.bonusKey,
			bonusAmount: hand.bonusAmount,
		};
	}
}
