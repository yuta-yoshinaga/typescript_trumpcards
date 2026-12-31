////////////////////////////////////////////////////////////////////////////////
///	@file			BlackJack.ts
///	@brief			ブラックジャッククラス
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
/// <reference path="TrumpCards.ts" />
/// <reference path="Player.ts" />

/** ゲーム開始時に山札をシャッフルする回数です。 */
var DEF_SHUFFLE_CNT = 10;

/**
 * ブラックジャックのゲーム状態と進行を管理します。
 */
class BlackJack
{
	/** トランプカード */
	private trumpCards: TrumpCards;
	/** プレイヤー */
	private player: Player;
	/** ディーラー */
	private dealer: Player;
	/** ゲーム終了フラグ */
	private gameEndFlag: boolean = false;
	/** テーマ */
	private theme: string;

	/**
	 * ゲームを初期化し、プレイヤーとディーラーにカードを配ります。
	 */
	public constructor()
	{
		this.trumpCards = new TrumpCards(0);
		this.player = new Player();
		this.dealer = new Player();
		this.theme = 'Darkly';
		this.gameInit();
	}

	/**
	 * ゲームを初期化し、山札をシャッフルして各プレイヤーに2枚配ります。
	 */
	public gameInit(): void
	{
		this.gameEndFlag = false;
		// *** 山札シャッフル *** //
		for(var i = 0; i < DEF_SHUFFLE_CNT; i++){
			this.trumpCards.shuffle();
		}
		// *** プレイヤー・ディーラー初期化 *** //
		this.player.setCards(new Array());
		this.player.setCardsCnt(0);
		this.dealer.setCards(new Array());
		this.dealer.setCardsCnt(0);
		// *** プレイヤー・ディーラー手札を2枚づつ配る *** //
		for(var i = 0; i < 2; i++){		
			this.player.getCards()[this.player.getCardsCnt()] = this.trumpCards.drowCard() as Card;
			this.player.setCardsCnt(this.player.getCardsCnt() + 1);
			this.dealer.getCards()[this.dealer.getCardsCnt()] = this.trumpCards.drowCard() as Card;
			this.dealer.setCardsCnt(this.dealer.getCardsCnt() + 1);
		}
	}

	/**
	 * プレイヤーにカードを1枚配ります。合計が22以上になるとスタンドします。
	 */
	public playerHit(): void
	{
		if(this.gameEndFlag == false){
			this.player.getCards()[this.player.getCardsCnt()] = this.trumpCards.drowCard() as Card;
			this.player.setCardsCnt(this.player.getCardsCnt() + 1);
			var score: number = this.getScore(this.player.getCards(),this.player.getCardsCnt());
			if(22 <= score) this.playerStand();					// バーストしたので強制終了
		}
	}

	/**
	 * プレイヤーのスタンドを処理し、ディーラーのターンを開始します。
	 */
	public playerStand(): void
	{
		this.dealerHit();
	}

	/**
	 * ディーラーが合計17以上になるまでカードを引きます。
	 */
	private dealerHit(): void
	{
		for(;;){
			var score: number = this.getScore(this.dealer.getCards(),this.dealer.getCardsCnt());
			if(score < 17){
				// *** ディーラーは自分の手持ちのカードの合計が「17」以上になるまで	  *** //
				// *** ヒットし続ける（カードを引き続ける）							*** //
				this.dealer.getCards()[this.dealer.getCardsCnt()] = this.trumpCards.drowCard() as Card;
				this.dealer.setCardsCnt(this.dealer.getCardsCnt() + 1);
			}else{
				// *** ディーラーは自分の手持ちカードの合計が「17」以上になったら	  *** //
				// *** ステイする（カードを引かない）。								*** //
				this.dealerStand();
				break;
			}
		}
	}

	/**
	 * ディーラーをスタンドさせ、ゲームを終了状態にします。
	 */
	private dealerStand(): void
	{
		this.gameEndFlag = true;
	}
	
	/**
	 * 手札の合計点を計算します。
	 * @param cards - 手札
	 * @param cardsCnt - 数える枚数（cards の先頭から）
	 * @returns 合計点。Aは、21を超えない範囲で21に近くなるように1または11で数えます。2枚目以降のAは1、J・Q・Kは10です。
	 */
	public getScore(cards: Card[],cardsCnt: number): number
	{
		var res: number = 0;
		var aceFlag: boolean = false;
		for(var i = 0; i < cardsCnt; i++){
			if(2 <= cards[i].getValue() && cards[i].getValue() <= 10){
				// *** 2～10 *** //
				res += cards[i].getValue();
			}else if(11 <= cards[i].getValue() && cards[i].getValue() <= 13){
				// *** 11～13 *** //
				res += 10;
			}else{
				if(aceFlag){
					// *** 2枚目のエースは強制的に1で換算する*** //
					res += 1;
				}else{
					// *** エースは後ほど計算する *** //
					aceFlag = true;
				}
			}
		}
		if(aceFlag){
			// *** エース計算 *** //
			var tmpScore1 = res + 1;
			var tmpScore2 = res + 11;
			var diff1 = 21 - tmpScore1;
			var diff2 = 21 - tmpScore2;
			if((22 <= tmpScore1) && (22 <= tmpScore2)){
				// *** どちらもバーストしているならエースを1 *** //
				res = tmpScore1;
			}else if((22 <= tmpScore1) && (tmpScore2 <= 21)){
				// *** エースが1でバーストしているならエースを11 *** //
				res = tmpScore2;
			}else if((tmpScore1 <= 21) && (22 <= tmpScore2)){
				// *** エースが11でバーストしているならエースを1 *** //
				res = tmpScore1;
			}else{
				// *** どちらもバーストしていないなら21との差分が小さい方を採用 *** //
				if(diff1 < diff2)	res = tmpScore1;
				else				res = tmpScore2;
			}
		}
		return res;
	}

	/**
	 * プレイヤーとディーラーの手札を比べて勝敗を決めます。
	 * 21で並んだときは、最初の2枚だけで21の側が勝ちます。プレイヤーが21を超えたときは、ディーラーの手札に関係なくプレイヤーの負けです。
	 * @returns 1: プレイヤーの勝ち、0: 引き分け、-1: プレイヤーの負け
	 */
	public gameJudgment(): number
	{
		var res: number = 0;
		var score1: number = this.getScore(this.player.getCards(),this.player.getCardsCnt());
		var score2: number = this.getScore(this.dealer.getCards(),this.dealer.getCardsCnt());
		var diff1 = 21 - score1;
		var diff2 = 21 - score2;
		if(22 <= score1 && 22 <= score2){
			// *** プレイヤー・ディーラー共にバーストしているので負け *** //
			res = -1;
		}else if(22 <= score1 && score2 <= 21){
			// *** プレイヤーバーストしているので負け *** //
			res = -1;
		}else if(score1 <= 21 && 22 <= score2){
			// *** ディーラーバーストしているので勝ち *** //
			res = 1;
		}else{
			if(diff1 == diff2){
				// *** 同スコアなら引き分け *** //
				res = 0;
				if(score1 == 21 && this.player.getCardsCnt() == 2 && this.dealer.getCardsCnt() != 2){
					// *** プレイヤーのみがピュアブラックジャックならプレイヤーの勝ち *** //
					res = 1;
				}else if(score2 == 21 && this.dealer.getCardsCnt() == 2 && this.player.getCardsCnt() != 2){
					// *** ディーラーのみがピュアブラックジャックならプレイヤーの負け *** //
					res = -1;
				}
			}else if(diff1 < diff2){
				// *** プレイヤーの方が21に近いので勝ち *** //
				res = 1;
			}else{
				// *** ディーラーの方が21に近いので負け *** //
				res = -1;
			}
		}
		return res;
	}
	
	/**
	 * プレイヤーの手札を取得します。
	 * @returns プレイヤーの手札
	 */
	public getPlayerCards(): Card[]
	{
		return this.player.getCards();
	}

	/**
	 * プレイヤーの手札の枚数を取得します。
	 * @returns プレイヤーの手札の枚数
	 */
	public getPlayerCardsCnt(): number
	{
		return this.player.getCardsCnt();
	}
	
	/**
	 * ディーラーの手札を取得します。
	 * @returns ディーラーの手札
	 */
	public getDealerCards(): Card[]
	{
		return this.dealer.getCards();
	}

	/**
	 * ディーラーの手札の枚数を取得します。
	 * @returns ディーラーの手札の枚数
	 */
	public getDealerCardsCnt(): number
	{
		return this.dealer.getCardsCnt();
	}

	/**
	 * ゲーム終了フラグを取得します。
	 * @returns ゲーム終了フラグ
	 */
	public getGameEndFlag(): boolean
	{
		return this.gameEndFlag;
	}

	/**
	 * 画面表示に使うテーマを設定します。
	 * @param theme - テーマ
	 */
	public setTheme(theme: string): void
	{
		this.theme = theme;
	}

	/**
	 * 画面表示に使うテーマを取得します。
	 * @returns テーマ
	 */
	public getTheme(): string
	{
		return this.theme;
	}
}
