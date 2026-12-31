////////////////////////////////////////////////////////////////////////////////
///	@file			Player.ts
///	@brief			プレイヤークラス
///	@author			Yuta Yoshinaga
///	@date			2018.05.04
///	$Version:		$
///	$Revision:		$
///
/// (c) 2018 Yuta Yoshinaga.
///
/// - 本ソフトウェアの一部又は全てを無断で複写複製（コピー）することは、
///   著作権侵害にあたりますので、これを禁止します。
/// - 本製品の使用に起因する侵害または特許権その他権利の侵害に関しては
///   当方は一切その責任を負いません。
///
////////////////////////////////////////////////////////////////////////////////
/// <reference path="Card.ts" />

/**
 * プレイヤーの手札とスコアを管理します。
 */
class Player
{
	/** プレイヤーカード */
	private cards: Card[];
	/** プレイヤーカード枚数 */
	private cardsCnt: number;
	/** プレイヤースコア */
	private score: number;

	/**
	 * 空の手札と初期スコアでプレイヤーを作成します。
	 */
	public constructor()
	{
		this.cards = new Array();
		this.cardsCnt = 0;
		this.score = 0;
	}

	/**
	 * プレイヤーの手札を設定します。
	 * @param cards - 手札
	 */
	public setCards(cards: Card[]): void
	{
		this.cards = cards;
	}

	/**
	 * プレイヤーの手札を取得します。
	 * @returns プレイヤーの手札
	 */
	public getCards(): Card[]
	{
		return this.cards;
	}

	/**
	 * 手札の枚数を設定します。
	 * @param cardsCnt - 手札の枚数
	 */
	public setCardsCnt(cardsCnt: number): void
	{
		this.cardsCnt = cardsCnt;
	}
	
	/**
	 * 手札の枚数を取得します。
	 * @returns 手札の枚数
	 */
	public getCardsCnt(): number
	{
		return this.cardsCnt;
	}

	/**
	 * プレイヤーのスコアを設定します。
	 * @param score - スコア
	 */
	public setScore(score: number): void
	{
		this.score = score;
	}
	
	/**
	 * プレイヤーのスコアを取得します。
	 * @returns プレイヤーのスコア
	 */
	public getScore(): number
	{
		return this.score;
	}
}
