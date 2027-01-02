'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { CasinoWarGame } = require('../dst/engine/index.js');
const { RuleError, refusalOf } = require('../dst/engine/game.js');
const { asSent, cards, readRecording, replay, stackedDecks } = require('./replay.js');

const recording = readRecording('casinowar');
test('the recording of casinowar holds games', () => assert.ok(recording.games.length >= 5));
replay('casinowar', recording, (options) => new CasinoWarGame(options));

/** A game with this deck. Deal order: player, dealer, three burnt cards, player, dealer. */
function start(names, chips = 1000) {
  const { made, newDeck } = stackedDecks([cards(names)]);
  const game = new CasinoWarGame({ chips, newDeck });
  return { made, exec: (command, amount) => asSent(game.exec({ command, amount })) };
}
const burnt = ['s2', 's3', 's4'];
const rank = (value) => (value === 1 ? 14 : value);

test('every pair of first cards: the higher rank wins, an ace is the highest, and equal ranks tie', () => {
  for (let player = 1; player <= 13; player++) {
    for (let dealer = 1; dealer <= 13; dealer++) {
      const { phase, result, chips, totalPayout, netChange } = start([`s${player}`, `h${dealer}`]).exec('bet', 100);
      const expected = rank(player) > rank(dealer) ? [5, 1, 1100, 200, 100] : rank(player) < rank(dealer) ? [5, -1, 900, 0, -100] : [3, 0, 900, 0, -100];
      assert.deepEqual([phase, result, chips, totalPayout, netChange], expected, `${player} against ${dealer}`);
    }
  }
});

test('every pair of war cards: a tie wins as well, the ante comes back and the war bet pays 1 to 1', () => {
  for (let player = 1; player <= 13; player++) {
    for (let dealer = 1; dealer <= 13; dealer++) {
      const { exec } = start(['s9', 'h9', ...burnt, `c${player}`, `d${dealer}`]);
      exec('bet', 100);
      const { phase, result, chips, totalPayout, netChange, warBet, messageCode } = exec('war');
      const wins = rank(player) >= rank(dealer);
      const code = player === dealer ? 'warTieWin' : wins ? 'warWin' : 'warLoss';
      assert.deepEqual([phase, result, chips, totalPayout, netChange, warBet], wins ? [5, 1, 1100, 300, 100, 100] : [5, -1, 800, 0, -200, 100], `${player} against ${dealer}`);
      assert.equal(messageCode, `casinowar.result.${code}`);
    }
  }
});

test('surrender gives half of the ante back', () => {
  const { exec } = start(['s9', 'h9']);
  exec('bet', 50);
  const { chips, result, netChange, messageCode } = exec('surrender');
  assert.deepEqual([chips, result, netChange, messageCode], [975, -1, -25, 'casinowar.result.surrender']);
});

test('the limits of a bet', () => {
  for (const [amount, chips, message] of [
    [0, 1000, 'Invalid bet amount.'],
    [undefined, 1000, 'Invalid bet amount.'],
    [-10, 1000, 'Invalid bet amount.'],
    [15, 1000, 'Invalid bet amount.'],
    [10.5, 1000, 'Invalid bet amount.'],
    [Number.NaN, 1000, 'Invalid bet amount.'],
    [10, 1000, ''],
    [1000, 1000, ''],
    [1010, 1000, 'Insufficient chips.'],
    [10000, 20000, ''],
    [10010, 20000, 'Invalid bet amount.'],
  ]) {
    const answer = start(['s2', 'h3'], chips).exec('bet', amount);
    assert.equal(answer.message, message, String(amount));
    if (message) assert.deepEqual([answer.phase, answer.chips, answer.ante], [1, chips, 0]);
  }
});

test('a war that the chips cannot pay is refused, and surrender is still possible', () => {
  const { exec } = start(['s9', 'h9'], 190);
  exec('bet', 100);
  const refused = exec('war');
  assert.deepEqual([refused.message, refused.phase, refused.chips, refused.warBet], ['Insufficient chips for war bet.', 3, 90, 0]);
  assert.equal(exec('surrender').chips, 140);
});

test('a reset makes a new deck, and gives 1000 chips only to a player with less than 10', () => {
  for (const [chips, expected] of [[0, 1000], [9, 1000], [10, 10], [990, 990]]) {
    const { exec, made } = start(['s2', 'h3'], chips);
    assert.equal(exec('reset').chips, expected);
    assert.equal(made.length, 2);
  }
});

test('the log opens only after the round, and a reset empties it', () => {
  const { exec } = start(['s9', 'h9', ...burnt, 'c5', 'd4']);
  exec('bet', 100);
  assert.deepEqual(exec('log'), { entries: [] });
  exec('war');
  assert.deepEqual(exec('log').entries.map(({ turnNumber, playerIdx, actionType, detailCode }) => [turnNumber, playerIdx, actionType, detailCode]), [
    [1, 0, 'bet', 'casinowar.log.bet'],
    [2, -1, 'deal', 'casinowar.log.dealInitial'],
    [3, -1, 'tie', 'casinowar.log.tie'],
    [4, 0, 'war', 'casinowar.log.war'],
    [5, -1, 'deal', 'casinowar.log.dealWar'],
    [6, -1, 'result', 'casinowar.log.warWin'],
  ]);
  exec('reset');
  assert.deepEqual(exec('log'), { entries: [] });
});

test('the answer is a copy, and an unknown command is an error', () => {
  const game = new CasinoWarGame({ newDeck: () => cards(['s2', 'h3']) });
  game.exec({ command: 'bet', amount: 10 }).playerCard.value = 1;
  assert.equal(game.exec({ command: 'war' }).playerCard.value, 2);
  game.exec({ command: 'log' }).entries[0].actionType = 'changed';
  assert.equal(game.exec({ command: 'log' }).entries[0].actionType, 'bet');
  assert.throws(() => game.exec({ command: 'hit' }), /Unknown command: hit/);
  assert.throws(() => game.exec({ command: 'toString' }), /Unknown command/);
});

test('a game without options starts with 1000 chips', () => {
  const answer = asSent(new CasinoWarGame().exec({ command: 'reset' }));
  assert.deepEqual(answer, recording.base);
});

test('only a broken rule is a refusal; any other error is thrown on', () => {
  assert.equal(refusalOf(() => {}), undefined);
  assert.equal(refusalOf(() => { throw new RuleError('no'); }), 'no');
  assert.throws(() => refusalOf(() => { throw new TypeError('bug'); }), TypeError);
  // A deck without enough cards is a fault of the program, not of the player.
  assert.throws(() => start(['s2']).exec('bet', 10), /deck exhausted/);
});
