import { type Card, newDeck } from './card.js';
import { CountingSystem, countingValue, isBalanced } from './counting.js';
import { CpuSeat, type CpuTable } from './cpu.js';
import { BUST_OVER, Hand, isBlackJack, isSoft, type Result, scoreOf } from './hand.js';
import { perfectPairs, twentyOnePlus3 } from './side-bets.js';
import { Advice } from './strategy.js';
import { type Variant, variants, type VariantName } from './variants.js';

/** 進行の段階です。値は go_trumpcards と同じです。 */
export const Phase = {
	/** 賭けを受け付ける段階 */
	bet: 1,
	/** インシュランスを選ぶ段階 */
	insurance: 3,
	/** 手札を操作する段階 */
	action: 4,
	/** ラウンド終了後 */
	end: 5,
	/** アーリーサレンダーを選ぶ段階 */
	earlySurrender: 6,
} as const;
/** 進行の段階の値です。 */
export type Phase = (typeof Phase)[keyof typeof Phase];

/** サレンダーのルールです。値は go_trumpcards と同じです。 */
export const SurrenderRule = {
	/** ディーラーのブラックジャック確認後にサレンダーできる */
	late: 0,
	/** ディーラーのブラックジャック確認前にサレンダーできる */
	early: 1,
	/** サレンダーできない */
	none: 2,
} as const;

/** ダブルダウンできない理由です。値は go_trumpcards と同じです。 */
export const DoubleDownBlock = {
	/** ダブルダウンできる */
	none: 0,
	/** 操作段階ではない */
	wrongPhase: 1,
	/** 手札が 2 枚ではない */
	notTwoCards: 2,
	/** スプリット後のダブルダウンが禁止されている */
	afterSplit: 3,
	/** チップが足りない */
	insufficientChips: 5,
} as const;

/** 卓のルールです。項目名は go_trumpcards の応答と同じです。 */
export type TableRules = {
	/** ディーラーが、A を 11 と数えた 17 でも引くか */
	dealerHitsSoft17: boolean;
	/** スプリットした手札でダブルダウンできるか */
	doubleAfterSplit: boolean;
	/** 山札をこの割合(%)まで使ったら、次のリセットで作り直します。 */
	deckPenetration: number;
	/** サレンダーのルール */
	surrenderRule: number;
	/** 見えたカードを数えるか */
	countingEnabled: boolean;
	/** カードの数え方 */
	countingSystem: number;
	/** コンピューターの人数。次のリセットで席に着きます。 */
	cpuPlayerCount: number;
};

/** 最初の卓のルール */
export const DEFAULT_RULES: Readonly<TableRules> = {
	dealerHitsSoft17: false,
	doubleAfterSplit: true,
	deckPenetration: 75,
	surrenderRule: SurrenderRule.late,
	countingEnabled: false,
	countingSystem: CountingSystem.hiLo,
	cpuPlayerCount: 0,
};

/** 賭けるときに選べるものです。 */
export type BetOptions = {
	/** Perfect Pairs に賭ける額 */
	perfectPairsBet?: number;
	/** 21+3 に賭ける額 */
	twentyOnePlus3Bet?: number;
	/** 最初に賭ける手札の数 */
	handCount?: number;
};

/** サイドベットの結果です。betType の 1 は Perfect Pairs、2 は 21+3 です。payout は賭け金の払い戻しを含みません。 */
export type SideBetResult = {
	/** サイドベットの種類。1 は Perfect Pairs、2 は 21+3 */
	betType: number;
	/** 成立した役の番号 */
	resultType: number;
	/** 成立した役の名前 */
	resultName: string;
	/** 賭け金 */
	betAmount: number;
	/** 賭け金を除いた配当 */
	payout: number;
};

/** 最初のチップ */
export const DEFAULT_CHIPS = 1000;
/** 最低の賭け金。賭け金はこの倍数です。 */
const MIN_BET = 10;
/** 最高の賭け金 */
const MAX_BET = 10000;
/** 一度に賭けられる手札の数の上限 */
const MAX_FIRST_HANDS = 3;
/** 1 つの手札から始めたとき、スプリットで増やせる上限 */
const MAX_HANDS = 4;
/** 複数の手札から始めたとき、スプリットで増やせる上限 */
const MAX_MULTI_HANDS = 8;
/** 選べるデッキ数 */
const DECK_COUNTS = [1, 2, 4, 6, 8];
/** コンピューターの人数の上限 */
const MAX_CPU_PLAYERS = 3;
/** コンピューターがインシュランスを選ぶカウント */
const INSURANCE_COUNT = 3;
/** 選べる deckPenetration */
const PENETRATIONS = [50, 75];

/** ルール上できない操作です。操作前の状態は変わりません。message は go_trumpcards と同じ文です。 */
export class RuleError extends Error {}

/** 棋譜の 1 行です。playerIdx の -1 はディーラーと進行を表します。 */
export type LogEntry = {
	/** ラウンド内の操作番号 */
	turnNumber: number;
	/** 操作した席。-1 はディーラーまたは進行 */
	playerIdx: number;
	/** 操作の分類 */
	actionType: string;
	/** 表示・翻訳用の操作コード */
	detailCode: string;
	/** 操作に付随する値 */
	detailParams?: Record<string, string>;
	/** 操作で引いたカード */
	cards?: Card[];
};

/** 値が 0 から max までの整数でなければ断ります。 */
function checkRange(name: string, value: number, max: number): void {
	if (!Number.isInteger(value) || value < 0 || value > max) throw new RuleError(`${name} must be 0-${max}, got ${value}`);
}

/** 賭け金の決まりに合う額かを返します。 */
function isValidBet(amount: number): boolean {
	return amount >= MIN_BET && amount <= MAX_BET && amount % MIN_BET === 0;
}

/** ブラックジャックのルールと状態です。ルールは go_trumpcards に合わせます。 */
export class BlackJack {
	/** ゲームのルール */
	readonly variant: Variant;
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
	/** 卓のルール */
	rules: Readonly<TableRules> = DEFAULT_RULES;
	/** デッキ数。変えると、次のリセットで山札を作り直します。 */
	deckCount: number;
	/** 基本戦略の助言を出すか */
	hintEnabled = false;
	/** このラウンドを始めた手札の数 */
	multiHandCount = 1;
	/** Perfect Pairs の賭け金 */
	perfectPairsBet = 0;
	/** 21+3 の賭け金 */
	twentyOnePlus3Bet = 0;
	/** サイドベットの結果 */
	sideBetResults: SideBetResult[] = [];
	/** コンピューターの席 */
	cpuSeats: CpuSeat[] = [];
	/** 山札を作ってから見えたカードのカウント */
	runningCount = 0;
	/** このラウンドの棋譜 */
	actionLog: LogEntry[] = [];
	/** 新しい山札を作る関数 */
	private readonly newDeck: (deckCount: number, withTens?: boolean) => Card[];
	/** 山札 */
	private deck: Card[];
	/** 山札から引いた枚数 */
	private drawn = 0;
	/** デッキ数を変えたので、山札を作り直す必要があるか */
	private deckOutdated = false;

	/** ゲームを作ります。makeDeck を渡すと、その並びの山札を使います。 */
	constructor(chips: number = DEFAULT_CHIPS, deckCount = 1, makeDeck: (deckCount: number, withTens?: boolean) => Card[] = newDeck, variant: VariantName = 'blackjack') {
		this.chips = chips;
		this.variant = variants[variant];
		this.deckCount = deckCount;
		this.newDeck = makeDeck;
		this.deck = makeDeck(deckCount, this.variant.withTens);
	}

	/** 次のラウンドの賭けに戻します。チップが最低の賭け金より少なければ補充します。 */
	reset(): void {
		this.phase = Phase.bet;
		this.clearTable();
		this.insuranceBet = 0;
		this.insuranceAvailable = false;
		this.multiHandCount = 1;
		this.perfectPairsBet = 0;
		this.twentyOnePlus3Bet = 0;
		this.sideBetResults = [];
		this.actionLog = [];
		if (this.chips < MIN_BET) this.chips = DEFAULT_CHIPS;
		if (this.cpuSeats.length !== this.rules.cpuPlayerCount) {
			this.cpuSeats = Array.from({ length: this.rules.cpuPlayerCount }, () => new CpuSeat());
		}
		for (const seat of this.cpuSeats) seat.reset();
		const remaining = this.deck.length - this.drawn;
		if (this.deckOutdated || remaining * 100 < this.deck.length * (100 - this.rules.deckPenetration)) {
			this.deck = this.newDeck(this.deckCount, this.variant.withTens);
			this.drawn = 0;
			this.runningCount = 0;
			this.deckOutdated = false;
		}
	}

	/** 卓のルールを変えます。渡さない項目は変わりません。deckPenetration の 0 は最初の値を表します。 */
	setRules(changes: Partial<TableRules>): void {
		if (this.phase !== Phase.bet) throw new RuleError('Config can only be changed during the bet phase.');
		const rules = { ...this.rules, ...changes };
		rules.deckPenetration ||= DEFAULT_RULES.deckPenetration;
		checkRange('CPU player count', rules.cpuPlayerCount, MAX_CPU_PLAYERS);
		checkRange('counting system', rules.countingSystem, CountingSystem.omegaII);
		checkRange('surrender rule', rules.surrenderRule, SurrenderRule.none);
		if (!PENETRATIONS.includes(rules.deckPenetration)) {
			throw new RuleError(`deck penetration must be 50 or 75, got ${rules.deckPenetration}`);
		}
		if (rules.countingSystem !== this.rules.countingSystem) this.runningCount = 0;
		this.rules = rules;
	}

	/** デッキ数を変えます。 */
	setDeckCount(count: number): void {
		if (this.phase !== Phase.bet) throw new RuleError('Deck count can only be changed during the bet phase.');
		if (!DECK_COUNTS.includes(count)) throw new RuleError('Invalid deck count. Use 1, 2, 4, 6, or 8.');
		if (count !== this.deckCount) this.deckOutdated = true;
		this.deckCount = count;
	}

	/** 賭けて、2 枚ずつ配ります。amount は手札 1 つの賭け金です。 */
	bet(amount: number, { perfectPairsBet = 0, twentyOnePlus3Bet = 0, handCount = 1 }: BetOptions = {}): void {
		const count = handCount || 1;
		if (this.phase !== Phase.bet) throw new RuleError('Bet is only allowed during the bet phase.');
		if (!isValidBet(amount)) throw new RuleError('Invalid bet amount.');
		if (count < 1 || count > MAX_FIRST_HANDS) throw new RuleError('Invalid hand count. Must be 1-3.');
		if (perfectPairsBet && !isValidBet(perfectPairsBet)) throw new RuleError('Invalid Perfect Pairs bet amount.');
		if (twentyOnePlus3Bet && !isValidBet(twentyOnePlus3Bet)) throw new RuleError('Invalid poker-hand side bet amount.');
		const cost = amount * count + perfectPairsBet + twentyOnePlus3Bet;
		if (this.chips < cost) throw new RuleError('Insufficient chips.');
		this.deal(amount, count);
		this.chips -= cost;
		this.multiHandCount = count;
		this.perfectPairsBet = perfectPairsBet;
		this.twentyOnePlus3Bet = twentyOnePlus3Bet;
		this.log(0, 'bet', 'bet', { detailParams: { amount: String(amount) } });
		this.settleSideBets();
		this.dealCpus();
		if (this.dealer[0].value === 1 && this.variant.insuranceOffered) {
			this.insuranceAvailable = true;
			this.phase = Phase.insurance;
			if (this.rules.countingEnabled && this.decisionCount >= INSURANCE_COUNT) {
				for (const seat of this.cpuSeats) seat.insure();
			}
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
		this.advanceEarlySurrender();
	}

	/** 降りずに続けます。 */
	declineEarlySurrender(): void {
		if (this.phase !== Phase.earlySurrender) throw new RuleError('Decline early surrender is not available now.');
		this.advanceEarlySurrender();
	}

	/** カードを 1 枚引きます。 */
	hit(): void {
		if (this.phase !== Phase.action) throw new RuleError('Hit is not allowed now.');
		const card = this.draw();
		this.currentHand.cards.push(card);
		this.count(card);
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
			case DoubleDownBlock.afterSplit:
				throw new RuleError('Double after split is not allowed.');
			case DoubleDownBlock.insufficientChips:
				throw new RuleError('Insufficient chips for double down.');
		}
		const card = this.draw();
		const hand = this.currentHand;
		this.chips -= hand.bet;
		hand.bet *= 2;
		hand.doubled = true;
		hand.cards.push(card);
		this.count(card);
		hand.stood = !hand.busted;
		this.log(0, 'doubledown', 'doubleDown', { cards: [card] });
		this.advance();
	}

	/** 値の同じ 2 枚を 2 つの手札に分け、1 枚ずつ引きます。A を分けたときは、そこで終えます。 */
	split(): void {
		if (this.phase !== Phase.action) throw new RuleError('Split is not allowed now.');
		if (this.hands.length >= (this.multiHandCount > 1 ? MAX_MULTI_HANDS : MAX_HANDS)) throw new RuleError('Maximum number of hands reached.');
		const { cards, bet, canSplit } = this.currentHand;
		if (!canSplit) throw new RuleError('Split is not allowed for this hand.');
		if (this.chips < bet) throw new RuleError('Insufficient chips for split.');
		const drawn = [this.draw(), this.draw()];
		for (const card of drawn) this.count(card);
		const pair = drawn.map((card, i) => new Hand([cards[i], card], bet, true));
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
		if (this.rules.surrenderRule === SurrenderRule.none) throw new RuleError('Surrender is disabled.');
		if (!this.currentHand.canSurrender) throw new RuleError('Surrender is not allowed for this hand.');
		this.giveUp('surrender');
		this.advance();
	}

	/** ダブルダウンできない理由。できるときは 0 です。 */
	get doubleDownBlock(): number {
		if (this.phase !== Phase.action) return DoubleDownBlock.wrongPhase;
		if (this.currentHand.cards.length !== 2) return DoubleDownBlock.notTwoCards;
		if (this.currentHand.fromSplit && !this.rules.doubleAfterSplit) return DoubleDownBlock.afterSplit;
		if (this.chips < this.currentHand.bet) return DoubleDownBlock.insufficientChips;
		return DoubleDownBlock.none;
	}

	/** 残りの山札 1 デッキあたりのカウント。残りが 1 デッキより少なければ 1 デッキと見ます。KO では 0 です。 */
	get trueCount(): number {
		if (!isBalanced(this.rules.countingSystem)) return 0;
		return this.runningCount / Math.max(1, (this.deck.length - this.drawn) / 52);
	}

	/** 今の場面での助言。助言を出さない設定のときと、選ぶ操作がないときは Advice.none です。 */
	get suggestedAction(): number {
		if (!this.hintEnabled) return Advice.none;
		if (this.phase === Phase.insurance) return Advice.declineInsurance;
		if (this.phase !== Phase.action && this.phase !== Phase.earlySurrender) return Advice.none;
		const advice = this.variant.advice(this.currentHand, this.dealer, this.rules.dealerHitsSoft17);
		// アーリーサレンダーで選べるのは、降りるか続けるかだけです。続けるときは go_trumpcards と同じく stand を返します。
		if (this.phase === Phase.earlySurrender) return advice === Advice.surrender ? advice : Advice.stand;
		if (advice === Advice.surrender && (this.rules.surrenderRule === SurrenderRule.none || !this.currentHand.canSurrender)) {
			return this.variant.unavailableSurrenderAdvice(this.currentHand, this.dealer);
		}
		return advice;
	}

	/**
	 * ラウンド全体の結果。最初の手札の点数だけで決まります。
	 * 最初の手札がサレンダー済みなら負けです。
	 */
	get roundResult(): Result {
		return this.hands[0].surrendered ? -1 : this.judge(this.hands[0]);
	}

	/** コンピューターが判断に使うカウント */
	private get decisionCount(): number {
		return isBalanced(this.rules.countingSystem) ? this.trueCount : this.runningCount;
	}

	/** コンピューターに渡す、卓のルールと山札 */
	private get cpuTable(): CpuTable {
		return {
			dealerUp: this.dealer[0],
			hitsSoft17: this.rules.dealerHitsSoft17,
			doubleAfterSplit: this.rules.doubleAfterSplit,
			surrenderAllowed: this.rules.surrenderRule !== SurrenderRule.none,
			draw: () => this.tryDraw(),
			count: (card) => this.count(card),
		};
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

	/** 手札とディーラーに 1 枚ずつ 2 回配ります。山札が足りなければ、手札を片付けて断ります。 */
	private deal(amount: number, count: number): void {
		this.hands = Array.from({ length: count }, () => new Hand([], amount));
		try {
			for (let i = 0; i < 2; i++) {
				for (const hand of this.hands) hand.cards.push(this.draw());
				this.dealer.push(this.draw());
			}
		} catch (error) {
			this.clearTable();
			throw error;
		}
	}

	/** 最初の手札とディーラーの見えているカードで、サイドベットを精算します。 */
	private settleSideBets(): void {
		const [first, second] = this.hands[0].cards;
		const bets = [
			{ betType: 1, betAmount: this.perfectPairsBet, outcome: perfectPairs(first, second) },
			{ betType: 2, betAmount: this.twentyOnePlus3Bet, outcome: twentyOnePlus3(first, second, this.dealer[0]) },
		];
		for (const { betType, betAmount, outcome } of bets) {
			if (betAmount === 0) continue;
			const payout = betAmount * outcome.odds;
			if (payout > 0) this.chips += betAmount + payout;
			this.sideBetResults.push({ betType, resultType: outcome.type, resultName: outcome.name, betAmount, payout });
		}
	}

	/** コンピューターが賭けて 2 枚ずつ受け取り、その後で、見えているカードを数えます。 */
	private dealCpus(): void {
		for (const seat of this.cpuSeats) seat.bet(this.rules.countingEnabled ? this.decisionCount : 0, () => this.tryDraw());
		const hands = [...this.hands, ...this.cpuSeats.flatMap((seat) => seat.hands)];
		for (const card of [this.dealer[0], ...hands.flatMap((hand) => hand.cards)]) this.count(card);
	}

	/** 山札から 1 枚引きます。尽きていれば undefined を返します。 */
	private tryDraw(): Card | undefined {
		return this.drawn < this.deck.length ? this.deck[this.drawn++] : undefined;
	}

	/** 山札から 1 枚引きます。尽きていれば断ります。 */
	private draw(): Card {
		const card = this.tryDraw();
		if (!card) throw new RuleError('deck exhausted');
		return card;
	}

	/** 見えたカードを数えます。 */
	private count(card: Card): void {
		if (this.rules.countingEnabled) this.runningCount += countingValue(card, this.rules.countingSystem);
	}

	/** 棋譜に 1 行足します。 */
	private log(playerIdx: number, actionType: string, detail: string, extra: Pick<LogEntry, 'detailParams' | 'cards'> = {}): void {
		this.logDetail(playerIdx, actionType, `blackjack.log.${detail}`, extra);
	}

	/** 完全な詳細コードで棋譜に 1 行足します。 */
	private logDetail(playerIdx: number, actionType: string, detailCode: string, extra: Pick<LogEntry, 'detailParams' | 'cards'> = {}): void {
		this.actionLog.push({ turnNumber: this.actionLog.length + 1, playerIdx, actionType, detailCode, ...extra });
	}

	/** インシュランスの後、アーリーサレンダーか操作に進みます。 */
	private afterInsurance(): void {
		if (this.rules.surrenderRule === SurrenderRule.early) {
			this.phase = Phase.earlySurrender;
			for (const seat of this.cpuSeats) seat.surrenderEarly(this.cpuTable);
		} else {
			this.startAction();
		}
	}

	/** 次の手札のアーリーサレンダーに進みます。残っていなければ操作に進みます。 */
	private advanceEarlySurrender(): void {
		if (this.currentHandIdx + 1 < this.hands.length) this.currentHandIdx++;
		else this.startAction();
	}

	/** 操作に進みます。ディーラーか全部の手札が最初の 2 枚で 21 なら、操作せずに終わります。 */
	private startAction(): void {
		this.phase = Phase.action;
		this.currentHandIdx = 0;
		if (isBlackJack(this.dealer) || this.hands.every((hand) => hand.isNatural)) {
			this.finish();
			return;
		}
		for (const hand of this.hands) hand.stood = hand.isNatural;
		this.advance();
	}

	/** 操作中の手札で降ります。 */
	private giveUp(detail: string): void {
		this.chips += this.currentHand.bet / 2;
		this.currentHand.surrendered = true;
		this.log(0, 'surrender', detail);
	}

	/** 次の手札に進みます。残っていなければ、コンピューターとディーラーが引いて精算します。 */
	private advance(): void {
		const next = this.hands.findIndex((hand) => !hand.isFinished);
		if (next >= 0) {
			this.currentHandIdx = next;
			return;
		}
		for (const seat of this.cpuSeats) seat.play(this.cpuTable);
		this.count(this.dealer[1]);
		const hands = [...this.hands, ...this.cpuSeats.flatMap((seat) => seat.hands)];
		if (hands.some((hand) => !hand.busted && !hand.surrendered)) this.playDealer();
		this.finish();
	}

	/** ディーラーがもう 1 枚引く決まりかを返します。 */
	private get dealerMustHit(): boolean {
		const score = scoreOf(this.dealer);
		return score < 17 || (score === 17 && this.rules.dealerHitsSoft17 && isSoft(this.dealer));
	}

	/** ディーラーが決まりに従って引きます。山札が尽きたら、そこで止めます。 */
	private playDealer(): void {
		while (this.dealerMustHit && this.drawn < this.deck.length) {
			const card = this.draw();
			this.dealer.push(card);
			this.count(card);
			this.log(-1, 'dealerhit', 'dealerHit', { cards: [card] });
		}
		this.log(-1, 'dealerstand', 'dealerStand');
	}

	/** 手札とディーラーを比べ、バリアントの 21 とナチュラルの決まりを適用します。 */
	private judge(hand: Hand): Result {
		const dealerScore = scoreOf(this.dealer);
		if (hand.busted) return -1;
		if (dealerScore > BUST_OVER) return 1;
		if (hand.score === BUST_OVER && this.variant.player21AlwaysWins) return 1;
		if (hand.score !== dealerScore) return hand.score > dealerScore ? 1 : -1;
		const dealerNatural = isBlackJack(this.dealer);
		if (hand.isNatural !== dealerNatural) return hand.isNatural ? 1 : -1;
		if (hand.isNatural && this.variant.playerNaturalWinsTie) return 1;
		return this.variant.dealerWinsTies ? -1 : 0;
	}

	/** 精算してラウンドを終えます。 */
	private finish(): void {
		for (const [seatIndex, player] of [this, ...this.cpuSeats].entries()) {
			if (isBlackJack(this.dealer)) player.chips += player.insuranceBet * 3;
			for (const [handIndex, hand] of player.hands.entries()) player.chips += this.settle(hand, seatIndex === 0 ? handIndex : seatIndex);
		}
		this.phase = Phase.end;
		this.log(-1, 'result', { 1: 'resultWin', 0: 'resultDraw', '-1': 'resultLose' }[this.roundResult]);
	}

	/** 手札 1 つの勝敗を決め、受け取るチップを返します。賭け金は先に引いてあり、サレンダーの半額は返してあります。 */
	private settle(hand: Hand, logIdx: number): number {
		if (hand.surrendered) {
			hand.result = -1;
			hand.netChange = -hand.bet / 2;
			return 0;
		}
		hand.result = this.judge(hand);
		const bonus = hand.result === 1 && !hand.isNatural && !hand.doubled ? this.variant.bonus?.(hand) : undefined;
		if (bonus) {
			hand.netChange = hand.bet * bonus.odds;
			hand.bonusKey = bonus.key;
			hand.bonusAmount = hand.netChange - hand.bet;
			this.logDetail(logIdx, 'bonus', bonus.key);
		} else {
			hand.netChange = hand.result * hand.bet * (hand.result === 1 && hand.isNatural ? this.variant.naturalOdds : 1);
		}
		return hand.bet + hand.netChange;
	}
}
