import { type Card, newDeck } from './card.js';
import { ActionLog, RuleError, type ActionLogResponse, refusalOf } from './game.js';

/** 最低の賭け金です。 */
const MIN_BET = 10;
/** 最高の賭け金です。 */
const MAX_BET = 10000;
/** 初期チップです。 */
const DEFAULT_CHIPS = 1000;

/** A を最上位にしたカードの強さを返します。 */
function rankOf(card: Card): number {
	return card.value === 1 ? 14 : card.value;
}

/** カジノウォーの進行段階です。 */
export const CasinoWarPhase = {
	/** ベット待ち */
	bet: 1,
	/** 初手が同値で選択待ち */
	tieDecision: 3,
	/** ラウンド終了 */
	end: 5,
} as const;
/** カジノウォーの進行段階の値です。 */
export type CasinoWarPhase = (typeof CasinoWarPhase)[keyof typeof CasinoWarPhase];

/** カジノウォーの操作です。 */
export type CasinoWarCommand = 'reset' | 'bet' | 'surrender' | 'war' | 'log';

/** カジノウォーの応答です。 */
export type CasinoWarResponse = {
	/** プレイヤーの初手 */
	playerCard?: Card;
	/** ディーラーの初手 */
	dealerCard?: Card;
	/** プレイヤーのウォーのカード */
	playerWarCard?: Card;
	/** ディーラーのウォーのカード */
	dealerWarCard?: Card;
	/** ウォーで焼いたカード */
	burnCards: Card[];
	/** 進行段階 */
	phase: CasinoWarPhase;
	/** プレイヤーのチップ */
	chips: number;
	/** アンテ */
	ante: number;
	/** ウォーの追加ベット */
	warBet: number;
	/** 結果。1 は勝ち、-1 は負け、0 は未決 */
	result: 1 | 0 | -1;
	/** 払い戻し */
	totalPayout: number;
	/** ラウンド中の差分 */
	netChange: number;
	/** 操作拒否の理由または空文字 */
	message: string;
	/** 結果の翻訳キー */
	messageCode?: string;
};

/** カジノウォーのルールと状態です。 */
export class CasinoWar {
	/** プレイヤーのチップ */
	chips: number;
	/** ゲームの進行段階 */
	phase: CasinoWarPhase = CasinoWarPhase.bet;
	/** アンテ */
	ante = 0;
	/** ウォーの追加ベット */
	warBet = 0;
	/** 結果 */
	result: 1 | 0 | -1 = 0;
	/** 払い戻し */
	totalPayout = 0;
	/** プレイヤーの初手 */
	playerCard?: Card;
	/** ディーラーの初手 */
	dealerCard?: Card;
	/** プレイヤーのウォーのカード */
	playerWarCard?: Card;
	/** ディーラーのウォーのカード */
	dealerWarCard?: Card;
	/** ウォーで焼いたカード */
	burnCards: Card[] = [];
	/** 操作履歴 */
	actionLog = new ActionLog();
	/** 結果の翻訳キー */
	messageCode?: string;
	/** 山札を作る関数 */
	private readonly makeDeck: () => Card[];
	/** 現在の山札 */
	private deck: Card[];

	/** ゲームを作り、最初の山札を用意します。 */
	constructor(chips = DEFAULT_CHIPS, makeDeck: () => Card[] = newDeck) {
		this.chips = chips;
		this.makeDeck = makeDeck;
		this.deck = makeDeck();
	}

	/** 次のラウンドを始め、新しい山札を用意します。 */
	reset(): void {
		if (this.chips < MIN_BET) this.chips = DEFAULT_CHIPS;
		this.phase = CasinoWarPhase.bet;
		this.ante = 0;
		this.warBet = 0;
		this.result = 0;
		this.totalPayout = 0;
		this.playerCard = undefined;
		this.dealerCard = undefined;
		this.playerWarCard = undefined;
		this.dealerWarCard = undefined;
		this.burnCards = [];
		this.actionLog = new ActionLog();
		this.messageCode = undefined;
		this.deck = this.makeDeck();
	}

	/** アンテを賭けて初手を比べます。 */
	bet(amount: number): void {
		if (this.phase !== CasinoWarPhase.bet) throw new RuleError('Bet is only allowed during the bet phase.');
		if (!Number.isInteger(amount) || amount < MIN_BET || amount > MAX_BET || amount % MIN_BET !== 0) throw new RuleError('Invalid bet amount.');
		if (this.chips < amount) throw new RuleError('Insufficient chips.');
		this.chips -= amount;
		this.ante = amount;
		this.actionLog.add(0, 'bet', 'casinowar.log.bet', { detailParams: { amount: String(amount) } });
		this.playerCard = this.draw();
		this.dealerCard = this.draw();
		this.actionLog.add(-1, 'deal', 'casinowar.log.dealInitial', { cards: [this.playerCard, this.dealerCard] });
		const playerRank = rankOf(this.playerCard);
		const dealerRank = rankOf(this.dealerCard);
		if (playerRank === dealerRank) {
			this.phase = CasinoWarPhase.tieDecision;
			this.actionLog.add(-1, 'tie', 'casinowar.log.tie');
			return;
		}
		if (playerRank > dealerRank) {
			this.actionLog.add(-1, 'result', 'casinowar.log.playerWins');
			this.finish('playerWins', true, this.ante * 2);
		} else {
			this.actionLog.add(-1, 'result', 'casinowar.log.playerLoses');
			this.finish('dealerWins', false, 0);
		}
	}

	/** 同値で降参し、アンテの半額を返します。 */
	surrender(): void {
		if (this.phase !== CasinoWarPhase.tieDecision) throw new RuleError('Surrender is only allowed during the tie decision phase.');
		const refund = this.ante / 2;
		this.actionLog.add(0, 'surrender', 'casinowar.log.surrender', { detailParams: { refund: String(refund) } });
		this.finish('surrender', false, refund);
	}

	/** 同値でウォーを行います。 */
	war(): void {
		if (this.phase !== CasinoWarPhase.tieDecision) throw new RuleError('War is only allowed during the tie decision phase.');
		if (this.chips < this.ante) throw new RuleError('Insufficient chips for war bet.');
		this.chips -= this.ante;
		this.warBet = this.ante;
		this.actionLog.add(0, 'war', 'casinowar.log.war', { detailParams: { warBet: String(this.warBet) } });
		this.burnCards = [this.draw(), this.draw(), this.draw()];
		this.playerWarCard = this.draw();
		this.dealerWarCard = this.draw();
		this.actionLog.add(-1, 'deal', 'casinowar.log.dealWar', { cards: [this.playerWarCard, this.dealerWarCard] });
		const playerRank = rankOf(this.playerWarCard);
		const dealerRank = rankOf(this.dealerWarCard);
		const win = playerRank >= dealerRank;
		let outcome: 'warWin' | 'warTieWin' | 'warLoss';
		if (playerRank < dealerRank) outcome = 'warLoss';
		else if (playerRank === dealerRank) outcome = 'warTieWin';
		else outcome = 'warWin';
		this.actionLog.add(-1, 'result', `casinowar.log.${outcome}`);
		this.finish(outcome, win, win ? this.ante + this.warBet * 2 : 0);
	}

	/** 山札の次のカードを引きます。 */
	private draw(): Card {
		const card = this.deck.shift();
		if (!card) throw new Error('deck exhausted');
		return card;
	}

	/** 勝敗と払い戻しを確定します。 */
	private finish(outcome: 'playerWins' | 'dealerWins' | 'warWin' | 'warTieWin' | 'warLoss' | 'surrender', win: boolean, payout: number): void {
		this.result = win ? 1 : -1;
		this.totalPayout = payout;
		this.chips += payout;
		this.phase = CasinoWarPhase.end;
		this.messageCode = `casinowar.result.${outcome}`;
	}
}

/** コマンド名ごとの操作です。 */
const actions = {
	reset: (game) => game.reset(),
	bet: (game, amount) => game.bet(amount),
	surrender: (game) => game.surrender(),
	war: (game) => game.war(),
} satisfies Record<Exclude<CasinoWarCommand, 'log'>, (game: CasinoWar, amount: number) => void>;

/** go_trumpcards と同じコマンド形式でカジノウォーを操作します。 */
export class CasinoWarGame {
	/** ルールとゲーム状態 */
	private readonly game: CasinoWar;

	/** 初期チップと山札生成関数を指定できます。 */
	constructor({ chips = DEFAULT_CHIPS, newDeck: makeDeck }: { chips?: number; newDeck?: () => Card[] } = {}) {
		this.game = new CasinoWar(chips, makeDeck);
	}

	/** 終了したラウンドの棋譜を返します。 */
	exec(request: { command: 'log' }): ActionLogResponse;
	/** カジノウォーの操作を実行します。 */
	exec(request: { command: Exclude<CasinoWarCommand, 'log'>; amount?: number }): CasinoWarResponse;
	/** コマンドを実行し、ゲーム状態の複製を返します。 */
	exec({ command, amount = 0 }: { command: CasinoWarCommand; amount?: number }): ActionLogResponse | CasinoWarResponse {
		if (command === 'log') return structuredClone({ entries: this.game.phase === CasinoWarPhase.end ? this.game.actionLog.entries : [] });
		if (!Object.hasOwn(actions, command)) throw new Error(`Unknown command: ${command}`);
		const refusal = refusalOf(() => actions[command](this.game, amount));
		return structuredClone(this.respond(refusal));
	}

	/** 現在の状態を API 応答に変換します。 */
	private respond(refusal?: string): CasinoWarResponse {
		const g = this.game;
		return {
			...(g.playerCard && { playerCard: g.playerCard }),
			...(g.dealerCard && { dealerCard: g.dealerCard }),
			...(g.playerWarCard && { playerWarCard: g.playerWarCard }),
			...(g.dealerWarCard && { dealerWarCard: g.dealerWarCard }),
			burnCards: g.burnCards,
			phase: g.phase,
			chips: g.chips,
			ante: g.ante,
			warBet: g.warBet,
			result: g.result,
			totalPayout: g.totalPayout,
			netChange: g.totalPayout - g.ante - g.warBet,
			message: refusal ?? '',
			...(refusal === undefined && g.messageCode && { messageCode: g.messageCode }),
		};
	}
}

