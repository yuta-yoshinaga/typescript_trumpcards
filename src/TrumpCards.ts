////////////////////////////////////////////////////////////////////////////////
///	@file			TrumpCards.ts
///	@brief			トランプカードクラス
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

/** ジョーカーを除く山札のカード枚数です。 */
var DEF_CARD_CNT = (13 * 4);

/**
 * トランプの山札と配布状態を管理します。
 */
class TrumpCards
{
	/** 山札 */
	private deck: Card[] = [];
	/** 山札配った枚数 */
	private deckDrowCnt: number = 0;
	/** 山札枚数 */
	private deckCnt: number;

	/**
	 * 指定されたジョーカー数で山札を作成します。
	 * @param jokerCnt - 山札に加えるジョーカーの枚数
	 */
	public constructor(jokerCnt: number)
	{
		this.deckCnt = DEF_CARD_CNT + jokerCnt;
		this.cardsInit();
		this.deckInit();
	}

	/**
	 * 山札のカードを初期化します。
	 */
	private cardsInit(): void
	{
		this.deck = new Array();
		for(var i = 0; i < this.deckCnt; i++){
			this.deck[i] = new Card();
			this.deck[i].setDrowFlag(false);
			if(0 <= i && i <= 12){
				// *** スペード *** //
				this.deck[i].setType(DEF_CARD_TYPE_SPADE);
				this.deck[i].setValue(i + 1);
			}else if(13 <= i && i <= 25){
				// *** クローバー *** //
				this.deck[i].setType(DEF_CARD_TYPE_CLOVER);
				this.deck[i].setValue((i- 13) + 1);
			}else if(26 <= i && i <= 38){
				// *** ハート *** //
				this.deck[i].setType(DEF_CARD_TYPE_HEART);
				this.deck[i].setValue((i - 26) + 1);
			}else if(39 <= i && i <= 51){
				// *** ダイアモンド *** //
				this.deck[i].setType(DEF_CARD_TYPE_DIAMOND);
				this.deck[i].setValue((i - 39) + 1);
			}else{
				// *** ジョーカー *** //
				this.deck[i].setType(DEF_CARD_TYPE_JOKER);
				this.deck[i].setValue((i - 52) + 1);
			}
		}
	}
	
	/**
	 * 山札の配布状態と配布枚数を初期化します。
	 */
	private deckInit(): void
	{
		this.deckDrowFlagInit();
		this.deckDrowCnt = 0;
	}

	/**
	 * すべてのカードを未配布状態にします。
	 */
	private deckDrowFlagInit(): void
	{
		for(var i = 0; i < this.deckCnt; i++){
			this.deck[i].setDrowFlag(false);
		}
	}

	/**
	 * 配列の要素をランダムに並べ替えます。
	 * @param array - 渡した配列そのもの
	 * @returns 渡した配列そのもの
	 */
	private shuffleLocal(array: any): any
	{
		var n = array.length, t, i; 
		while (n) {
		  i = Math.floor(Math.random() * n--);
		  t = array[n];
		  array[n] = array[i];
		  array[i] = t;
		}
		return array;
	}
	
	/**
	 * 山札をシャッフルし、配布状態を初期化します。
	 */
	public shuffle(): void
	{
		this.deck = this.shuffleLocal(this.deck);
		this.deckDrowFlagInit();
		this.deckDrowCnt = 0;
	}

	/**
	 * 山札からカードを1枚配ります。山札が尽きている場合はnullを返します。
	 * @returns 配ったカード。山札が尽きているときは null。
	 */
	public drowCard(): Card | null
	{
		var res: Card | null = null;
		if(this.deckDrowCnt < this.deckCnt){
			this.deck[this.deckDrowCnt].setDrowFlag(true);
			res = this.deck[this.deckDrowCnt++];
		}
		return res;
	}

	/**
	 * 山札から配ったカードの枚数を返します。
	 * @returns 山札から配ったカードの枚数
	 */
	public getDeckDrowCnt(): number
	{
		return this.deckDrowCnt;
	}
}
