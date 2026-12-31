import { type Card, newDeck } from './card.js';
import { BUST_OVER, Hand, isBlackJack, type Result, scoreOf } from './hand.js';

/** 進行の段階です。値は go_trumpcards と同じです。 */
export const Phase = { bet: 1, insurance: 3, action: 4, end: 5, earlySurrender: 6 } as const;
/** 進行の段階の値です。 */
export type Phase = (typeof Phase)[keyof typeof Phase];

/** サレンダーのルールです。値は go_trumpcards と同じです。 */
export const SurrenderRule = { late: 0, early: 1, none: 2 } as const;

/** ダブルダウンできない理由です。値は go_trumpcards と同じです。3 はスプリット後の禁止で、まだ使いません。 */
export const DoubleDownBlock = { none: 0, wrongPhase: 1, notTwoCards: 2, insufficientChips: 5 } as const;

/** 最初のチップ */
export const DEFAULT_CHIPS = 1000;
/** 最低の賭け金。賭け金はこの倍数です。 */
const MIN_BET = 10;
/** 最高の賭け金 */
const MAX_BET = 10000;
/** スプリットで増やせる手札の上限 */
const MAX_HANDS = 4;
/** 山札をこの割合(%)まで使ったら、次のリセットで作り直します。 */
export const DECK_PENETRATION = 75;

/** ルール上できない操作です。操作前の状態は変わりません。message は go_trumpcards と同じ文です。 */
export class RuleError extends Error {}

/** 棋譜の 1 行です。playerIdx の -1 はディーラーと進行を表します。 */
export type LogEntry = {
	turnNumber: number;
	playerIdx: number;
	actionType: string;
	detailCode: string;
	detailParams?: Record<string, string>;
	cards?: Card[];
};

/** ブラックジャックのルールと状態です。ルールは go_trumpcards に合わせます。 */
export class BlackJack {
	/** 進行の段階 */
	phase: Phase = Phase.bet;
	/** プレイヤーのチップ */
	chips: number;
	/** プレイヤーの手札 */
	hands: Hand[] = [new Hand()];
	/** 操作中の手札の位置 */
	currentHandIdx = 0;
	/** ディーラーの手札。2 枚目は終わるまで伏せます。 */
	dealer: Card[] = [];
	/** インシュランスの額 */
	insuranceBet = 0;
	/** このラウンドでインシュランスを選べたか */
	insuranceAvailable = false;
	/** サレンダーのルール */
	surrenderRule: number = SurrenderRule.late;
	/** このラウンドの棋譜 */
	actionLog: LogEntry[] = [];
	/** 新しい山札を作る関数 */
	private readonly newDeck: () => Card[];
	/** 山札 */
	private deck: Card[];
	/** 山札から引いた枚数 */
	private drawn = 0;

	/** ゲームを作ります。newDeck を渡すと、その並びの山札を使います。 */
	constructor(chips: number = DEFAULT_CHIPS, makeDeck: () => Card[] = newDeck) {
		this.chips = chips;
		this.newDeck = makeDeck;
		this.deck = makeDeck();
	}

	/** 次のラウンドの賭けに戻します。チップが最低の賭け金より少なければ補充します。 */
	reset(): void {
		this.phase = Phase.bet;
		this.clearTable();
		this.insuranceBet = 0;
		this.insuranceAvailable = false;
		this.actionLog = [];
		if (this.chips < MIN_BET) this.chips = DEFAULT_CHIPS;
		const remaining = this.deck.length - this.drawn;
		if (remaining * 100 < this.deck.length * (100 - DECK_PENETRATION)) {
			this.deck = this.newDeck();
			this.drawn = 0;
		}
	}

	/** サレンダーのルールを変えます。 */
	setSurrenderRule(rule: number): void {
		if (this.phase !== Phase.bet) throw new RuleError('Config can only be changed during the bet phase.');
		if (!Object.values<number>(SurrenderRule).includes(rule)) throw new RuleError(`surrender rule must be 0-2, got ${rule}`);
		this.surrenderRule = rule;
	}

	/** 賭けて、2 枚ずつ配ります。 */
	bet(amount: number): void {
		if (this.phase !== Phase.bet) throw new RuleError('Bet is only allowed during the bet phase.');
		if (amount < MIN_BET || amount % MIN_BET !== 0 || amount > MAX_BET) throw new RuleError('Invalid bet amount.');
		if (this.chips < amount) throw new RuleError('Insufficient chips.');
		const hand = new Hand([], amount);
		this.hands = [hand];
		try {
			for (let i = 0; i < 2; i++) {
				hand.cards.push(this.draw());
				this.dealer.push(this.draw());
			}
		} catch (error) {
			this.clearTable();
			throw error;
		}
		this.chips -= amount;
		this.log(0, 'bet', 'bet', { detailParams: { amount: String(amount) } });
		if (this.dealer[0].value === 1) {
			this.insuranceAvailable = true;
			this.phase = Phase.insurance;
		} else {
			this.afterInsurance();
		}
	}

	/** 賭け金の半額で、ディーラーの最初の 2 枚が 21 のときに備えます。 */
	insurance(): void {
		if (this.phase !== Phase.insurance) throw new RuleError('Insurance is not available now.');
		const cost = this.hands[0].bet / 2;
		if (this.chips < cost) throw new RuleError('Insufficient chips for insurance.');
		this.chips -= cost;
		this.insuranceBet = cost;
		this.log(0, 'insurance', 'insurance');
		this.afterInsurance();
	}

	/** インシュランスを断ります。 */
	declineInsurance(): void {
		if (this.phase !== Phase.insurance) throw new RuleError('Insurance decline is not available now.');
		this.log(0, 'insurance', 'declineInsurance');
		this.afterInsurance();
	}

	/** ディーラーの 21 を確かめる前に降り、賭け金の半額を受け取ります。 */
	earlySurrender(): void {
		if (this.phase !== Phase.earlySurrender) throw new RuleError('Early surrender is not available now.');
		this.giveUp('earlySurrender');
		this.startAction();
	}

	/** 降りずに続けます。 */
	declineEarlySurrender(): void {
		if (this.phase !== Phase.earlySurrender) throw new RuleError('Decline early surrender is not available now.');
		this.startAction();
	}

	/** カードを 1 枚引きます。 */
	hit(): void {
		if (this.phase !== Phase.action) throw new RuleError('Hit is not allowed now.');
		const card = this.draw();
		this.currentHand.cards.push(card);
		this.log(0, 'hit', 'hit', { cards: [card] });
		if (this.currentHand.busted) this.advance();
	}

	/** カードを引かずに終えます。 */
	stand(): void {
		if (this.phase !== Phase.action) throw new RuleError('Stand is not allowed now.');
		this.currentHand.stood = true;
		this.log(0, 'stand', 'stand');
		this.advance();
	}

	/** 賭け金を倍にし、1 枚だけ引いて終えます。 */
	doubleDown(): void {
		switch (this.doubleDownBlock) {
			case DoubleDownBlock.wrongPhase:
				throw new RuleError('Double down is not allowed now.');
			case DoubleDownBlock.notTwoCards:
				throw new RuleError('Double down is only allowed with 2 cards.');
			case DoubleDownBlock.insufficientChips:
				throw new RuleError('Insufficient chips for double down.');
		}
		const card = this.draw();
		const hand = this.currentHand;
		this.chips -= hand.bet;
		hand.bet *= 2;
		hand.doubled = true;
		hand.cards.push(card);
		hand.stood = !hand.busted;
		this.log(0, 'doubledown', 'doubleDown', { cards: [card] });
		this.advance();
	}

	/** 値の同じ 2 枚を 2 つの手札に分け、1 枚ずつ引きます。A を分けたときは、そこで終えます。 */
	split(): void {
		if (this.phase !== Phase.action) throw new RuleError('Split is not allowed now.');
		if (this.hands.length >= MAX_HANDS) throw new RuleError('Maximum number of hands reached.');
		const { cards, bet, canSplit } = this.currentHand;
		if (!canSplit) throw new RuleError('Split is not allowed for this hand.');
		if (this.chips < bet) throw new RuleError('Insufficient chips for split.');
		const pair = [this.draw(), this.draw()].map((card, i) => new Hand([cards[i], card], bet, true));
		this.chips -= bet;
		this.hands.splice(this.currentHandIdx, 1, ...pair);
		this.log(0, 'split', 'split');
		if (cards[0].value === 1) {
			for (const hand of pair) hand.stood = true;
			this.advance();
		}
	}

	/** 最初の 2 枚で降り、賭け金の半額を受け取ります。 */
	surrender(): void {
		if (this.phase !== Phase.action) throw new RuleError('Surrender is not allowed now.');
		if (this.surrenderRule === SurrenderRule.none) throw new RuleError('Surrender is disabled.');
		if (!this.currentHand.canSurrender) throw new RuleError('Surrender is not allowed for this hand.');
		this.giveUp('surrender');
		this.advance();
	}

	/** ダブルダウンできない理由。できるときは 0 です。 */
	get doubleDownBlock(): number {
		if (this.phase !== Phase.action) return DoubleDownBlock.wrongPhase;
		if (this.currentHand.cards.length !== 2) return DoubleDownBlock.notTwoCards;
		if (this.chips < this.currentHand.bet) return DoubleDownBlock.insufficientChips;
		return DoubleDownBlock.none;
	}

	/**
	 * ラウンド全体の結果。最初の手札の点数だけで決まります。
	 * go_trumpcards に合わせ、サレンダーした手札も点数で比べます。
	 */
	get roundResult(): Result {
		return this.judge(this.hands[0]);
	}

	/** 操作中の手札。操作の段階では、いつも終わっていない手札です。 */
	private get currentHand(): Hand {
		return this.hands[this.currentHandIdx];
	}

	/** 手札を片付けます。 */
	private clearTable(): void {
		this.hands = [new Hand()];
		this.currentHandIdx = 0;
		this.dealer = [];
	}

	/** 山札から 1 枚引きます。 */
	private draw(): Card {
		if (this.drawn >= this.deck.length) throw new RuleError('deck exhausted');
		return this.deck[this.drawn++];
	}

	/** 棋譜に 1 行足します。 */
	private log(playerIdx: number, actionType: string, detail: string, extra: Pick<LogEntry, 'detailParams' | 'cards'> = {}): void {
		this.actionLog.push({ turnNumber: this.actionLog.length + 1, playerIdx, actionType, detailCode: `blackjack.log.${detail}`, ...extra });
	}

	/** インシュランスの後、アーリーサレンダーか操作に進みます。 */
	private afterInsurance(): void {
		if (this.surrenderRule === SurrenderRule.early) this.phase = Phase.earlySurrender;
		else this.startAction();
	}

	/** 操作に進みます。最初の 2 枚で 21 があれば、操作せずに終わります。 */
	private startAction(): void {
		this.phase = Phase.action;
		if (isBlackJack(this.dealer) || this.hands.every((hand) => hand.isNatural)) this.finish();
		else this.advance();
	}

	/** 操作中の手札で降ります。 */
	private giveUp(detail: string): void {
		this.chips += this.currentHand.bet / 2;
		this.currentHand.surrendered = true;
		this.log(0, 'surrender', detail);
	}

	/** 次の手札に進みます。残っていなければ、ディーラーが引いて精算します。 */
	private advance(): void {
		const next = this.hands.findIndex((hand) => !hand.isFinished);
		if (next >= 0) {
			this.currentHandIdx = next;
			return;
		}
		if (this.hands.some((hand) => hand.stood)) this.playDealer();
		this.finish();
	}

	/** ディーラーが 17 以上になるまで引きます。山札が尽きたら、そこで止めます。 */
	private playDealer(): void {
		while (scoreOf(this.dealer) < 17 && this.drawn < this.deck.length) {
			const card = this.draw();
			this.dealer.push(card);
			this.log(-1, 'dealerhit', 'dealerHit', { cards: [card] });
		}
		this.log(-1, 'dealerstand', 'dealerStand');
	}

	/** 手札とディーラーを比べます。21 で並んだら、最初の 2 枚で 21 の側が勝ちます。 */
	private judge(hand: Hand): Result {
		const dealerScore = scoreOf(this.dealer);
		if (hand.busted) return -1;
		if (dealerScore > BUST_OVER || hand.score > dealerScore) return 1;
		if (hand.score < dealerScore) return -1;
		const dealerNatural = isBlackJack(this.dealer);
		if (hand.isNatural === dealerNatural) return 0;
		return hand.isNatural ? 1 : -1;
	}

	/** 精算してラウンドを終えます。 */
	private finish(): void {
		if (isBlackJack(this.dealer)) this.chips += this.insuranceBet * 3;
		for (const hand of this.hands) this.settle(hand);
		this.phase = Phase.end;
		this.log(-1, 'result', { 1: 'resultWin', 0: 'resultDraw', '-1': 'resultLose' }[this.roundResult]);
	}

	/** 手札 1 つを精算します。賭け金は先に引いてあります。 */
	private settle(hand: Hand): void {
		if (hand.surrendered) {
			hand.result = -1;
			hand.netChange = -hand.bet / 2;
			return;
		}
		hand.result = this.judge(hand);
		hand.netChange = hand.result * hand.bet * (hand.result === 1 && hand.isNatural ? 1.5 : 1);
		if (hand.result !== -1) this.chips += hand.bet + hand.netChange;
	}
}
