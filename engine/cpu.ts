import type { Card } from './card.js';
import { Hand } from './hand.js';
import { Advice, basicStrategy, unavailableSurrenderAdvice } from './strategy.js';

/** 席の最初のチップ */
const DEFAULT_CHIPS = 1000;
/** 最低の賭け金。賭け金はこの倍数です。 */
const MIN_BET = 10;
/** カウントを使わないときの賭け金 */
const BASE_BET = 50;
/** スプリットで増やせる手札の上限 */
const MAX_HANDS = 4;

/** コンピューターが操作するときの、卓のルールと山札です。 */
export type CpuTable = {
	/** ディーラーの見えているカード */
	dealerUp: Card;
	/** ディーラーが、A を 11 と数えた 17 でも引くか */
	hitsSoft17: boolean;
	/** スプリットした手札でダブルダウンできるか */
	doubleAfterSplit: boolean;
	/** サレンダーできるルールか */
	surrenderAllowed: boolean;
	/** 山札から 1 枚引きます。尽きていれば undefined を返します。 */
	draw: () => Card | undefined;
	/** 見えたカードを数えます。 */
	count: (card: Card) => void;
};

/** カウントに応じた賭け金を返します。count が 0 なら、いつもの額です。足りなければ、出せる額に下げます。 */
export function countingBet(count: number, chips: number): number {
	const multiplier = 2 ** Math.max(0, Math.min(Math.floor(count), 5) - 1);
	const bet = Math.min(BASE_BET * multiplier, chips);
	return bet - (bet % MIN_BET);
}

/** コンピューターが座る席です。基本戦略のとおりに操作します。 */
export class CpuSeat {
	/** チップ */
	chips = DEFAULT_CHIPS;
	/** 手札。このラウンドに賭けていなければ、空の手札が 1 つです。 */
	hands: Hand[] = [new Hand()];
	/** インシュランスの額 */
	insuranceBet = 0;

	/** 次のラウンドに備えます。チップが最低の賭け金より少なければ補充します。 */
	reset(): void {
		this.hands = [new Hand()];
		this.insuranceBet = 0;
		if (this.chips < MIN_BET) this.chips = DEFAULT_CHIPS;
	}

	/** カウントに応じて賭け、2 枚受け取ります。チップか山札が足りなければ、このラウンドは休みます。 */
	bet(count: number, draw: CpuTable['draw']): void {
		const amount = countingBet(count, this.chips);
		if (amount === 0) return;
		const [first, second] = [draw(), draw()];
		if (!first || !second) return;
		this.chips -= amount;
		this.hands = [new Hand([first, second], amount)];
	}

	/** 賭け金の半額で、ディーラーの最初の 2 枚が 21 のときに備えます。 */
	insure(): void {
		const cost = this.hands[0].bet / 2;
		if (this.chips < cost) return;
		this.chips -= cost;
		this.insuranceBet = cost;
	}

	/** ディーラーの 21 を確かめる前に、基本戦略が勧めるなら降ります。 */
	surrenderEarly({ dealerUp, hitsSoft17 }: CpuTable): void {
		const [hand] = this.hands;
		if (hand.canSurrender && basicStrategy(hand, dealerUp, hitsSoft17) === Advice.surrender) this.surrender(hand);
	}

	/** 全部の手札を、終わるまで操作します。 */
	play(table: CpuTable): void {
		// スプリットで増えた手札も、この繰り返しで順に操作します。
		for (const hand of this.hands) {
			while (hand.cards.length > 0 && !hand.isFinished) this.act(hand, table);
		}
	}

	/** 基本戦略の操作を 1 つします。できない操作は、ヒットかスタンドに替えます。 */
	private act(hand: Hand, table: CpuTable): void {
		const suggested = basicStrategy(hand, table.dealerUp, table.hitsSoft17);
		const advice = suggested === Advice.surrender && (!table.surrenderAllowed || !hand.canSurrender) ? unavailableSurrenderAdvice(hand) : suggested;
		const canDouble = hand.cards.length === 2 && this.chips >= hand.bet && (table.doubleAfterSplit || !hand.fromSplit);
		if ((advice === Advice.double || advice === Advice.doubleOrStand) && canDouble) {
			this.doubleDown(hand, table);
		} else if (advice === Advice.split && this.hands.length < MAX_HANDS && this.chips >= hand.bet) {
			this.split(hand, table);
		} else if (advice === Advice.surrender && table.surrenderAllowed && hand.canSurrender) {
			this.surrender(hand);
		} else if (advice === Advice.stand || advice === Advice.doubleOrStand) {
			hand.stood = true;
		} else {
			this.hit(hand, table);
		}
	}

	/** 1 枚引きます。山札が尽きていれば、そこで終えます。引けたかを返します。 */
	private hit(hand: Hand, { draw, count }: CpuTable): boolean {
		const card = draw();
		if (!card) {
			hand.stood = true;
			return false;
		}
		hand.cards.push(card);
		count(card);
		return true;
	}

	/** 賭け金を倍にし、1 枚だけ引いて終えます。山札が尽きていれば、賭け金はそのままです。 */
	private doubleDown(hand: Hand, table: CpuTable): void {
		if (!this.hit(hand, table)) return;
		this.chips -= hand.bet;
		hand.bet *= 2;
		hand.doubled = true;
		hand.stood = !hand.busted;
	}

	/** 2 つの手札に分け、1 枚ずつ引きます。山札が足りなければ、分けずに終えます。 */
	private split(hand: Hand, { draw, count }: CpuTable): void {
		const [first, second] = [draw(), draw()];
		if (!first || !second) {
			hand.stood = true;
			return;
		}
		const [kept, moved] = hand.cards;
		const added = new Hand([moved, second], hand.bet, true);
		hand.cards = [kept, first];
		hand.fromSplit = true;
		hand.stood = added.stood = kept.value === 1;
		this.chips -= hand.bet;
		this.hands.splice(this.hands.indexOf(hand) + 1, 0, added);
		count(first);
		count(second);
	}

	/** 降りて、賭け金の半額を受け取ります。 */
	private surrender(hand: Hand): void {
		this.chips += hand.bet / 2;
		hand.surrendered = true;
	}
}
