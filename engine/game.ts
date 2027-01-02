import type { Card } from './card.js';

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

/** 棋譜の応答です。ラウンドが終わるまでは空です。 */
export type ActionLogResponse = {
	/** 終了したラウンドの操作履歴 */
	entries: LogEntry[];
};

/** 操作履歴を番号付きで追加します。 */
export class ActionLog {
	/** 棋譜の行 */
	readonly entries: LogEntry[] = [];

	/** 操作を棋譜に追加します。 */
	add(playerIdx: number, actionType: string, detailCode: string, extra: Pick<LogEntry, 'detailParams' | 'cards'> = {}): void {
		this.entries.push({ turnNumber: this.entries.length + 1, playerIdx, actionType, detailCode, ...extra });
	}
}

/** RuleError の文を返し、ほかの例外はそのまま投げます。 */
export function refusalOf(action: () => void): string | undefined {
	try {
		action();
	} catch (error) {
		if (error instanceof RuleError) return error.message;
		throw error;
	}
	return undefined;
}
