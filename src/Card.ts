////////////////////////////////////////////////////////////////////////////////
///	@file			Card.ts
///	@brief			カードクラス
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

/** ジョーカーの種類を表す値です。 */
var DEF_CARD_TYPE_JOKER = 0;
/** スペードの種類を表す値です。 */
var DEF_CARD_TYPE_SPADE = 1;
/** クローバーの種類を表す値です。 */
var DEF_CARD_TYPE_CLOVER = 2;
/** ハートの種類を表す値です。 */
var DEF_CARD_TYPE_HEART = 3;
/** ダイヤの種類を表す値です。 */
var DEF_CARD_TYPE_DIAMOND = 4;
/** カード種類の最小値です。 */
var DEF_CARD_TYPE_MIN = DEF_CARD_TYPE_JOKER;
/** カード種類の最大値です。 */
var DEF_CARD_TYPE_MAX = DEF_CARD_TYPE_DIAMOND;

/** ジョーカーの値です。 */
var DEF_CARD_VALUE_JOKER = 0;
/** カード値の最小値です。 */
var DEF_CARD_VALUE_MIN = 0;
/** カード値の最大値です。 */
var DEF_CARD_VALUE_MAX = 13;

/**
 * トランプのカード1枚を表します。
 */
class Card
{
	/** カード種類 */
	private type: number;
	/** カード値 */
	private value: number;
	/** カード払い出しフラグ */
	private drowFlag: boolean;
	/** カード拡張情報など(カード別にメッセージを出す場合など) */
	private ext: string;

	/**
	 * カードを初期値で作成します。
	 */
	public constructor()
	{
		this.type = DEF_CARD_TYPE_JOKER;
		this.value = DEF_CARD_VALUE_JOKER;
		this.drowFlag = false;
		this.ext = "";
	}

	/**
	 * カードの種類を設定します。範囲外の値は無視します。
	 * @param type - カード種類
	 */
	public setType(type: number): void
	{
		if(DEF_CARD_TYPE_MIN <= type && type <= DEF_CARD_TYPE_MAX){
			this.type = type;
		}
	}

	/**
	 * カードの種類を取得します。
	 * @returns カード種類
	 */
	public getType(): number
	{
		return this.type;
	}

	/**
	 * カードの値を設定します。範囲外の値は無視します。
	 * @param value - カード値
	 */
	public setValue(value: number): void
	{
		if(DEF_CARD_VALUE_MIN <= value && value <= DEF_CARD_VALUE_MAX){
			this.value = value;
		}
	}

	/**
	 * カードの値を取得します。
	 * @returns カード値
	 */
	public getValue(): number
	{
		return this.value;
	}

	/**
	 * カードを配布済みにするかどうかを設定します。
	 * @param drowFlag - 配布済みなら true
	 */
	public setDrowFlag(drowFlag: boolean): void
	{
		this.drowFlag = drowFlag;
	}

	/**
	 * カードが山札から配られたかを取得します。
	 * @returns 配布済みフラグ
	 */
	public getDrowFlag(): boolean
	{
		return this.drowFlag;
	}
	
	/**
	 * カードに付加する情報を設定します。
	 * @param ext - カードに付加する情報
	 */
	public setExt(ext: string): void
	{
		this.ext = ext;
	}

	/**
	 * カードに付加された情報を取得します。
	 * @returns カードに付加された情報
	 */
	public getExt(): string
	{
		return this.ext;
	}
}
