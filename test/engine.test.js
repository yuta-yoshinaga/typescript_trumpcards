'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { root } = require('./load.js');
const { BlackJackGame } = require('../dst/engine/index.js');

// What go_trumpcards 33bf1406c answers to the same deck and commands.
// GO_BLACKJACK names a larger recording to replay instead.
const recording = process.env.GO_BLACKJACK || path.join(root, 'test/fixtures/go-blackjack.json');
const { base, games } = JSON.parse(fs.readFileSync(recording, 'utf8'));

const suits = { s: 'SPADE', c: 'CLOVER', h: 'HEART', d: 'DIAMOND' };
const cards = (names) => names.map((name) => ({ design: suits[name[0]], value: Number(name.slice(1)) }));

/** A game whose every new deck is `names`, in the order: player, dealer, player, dealer, then draws. */
function start(names, chips = 1000) {
  const decks = { made: 0 };
  const game = new BlackJackGame({ chips, newDeck: () => { decks.made += 1; return cards(names); } });
  // Go sends its answer as JSON, so compare what would be sent.
  const exec = (command, amount) => JSON.parse(JSON.stringify(game.exec({ command, amount })));
  return { game, decks, exec };
}

test('the recording holds games', () => assert.ok(games.length >= 40));

games.forEach(({ deck, chips, steps }, index) => {
  test(`game ${index} answers as Go does`, () => {
    const { exec } = start(deck, chips);
    steps.forEach(({ command, amount, out }, at) => {
      const expected = command === 'log' ? out : { ...base, ...out };
      assert.deepEqual(exec(command, amount), expected, `step ${at}: ${command} ${amount ?? ''}`);
    });
  });
});

test('a natural pays 3 to 2', () => {
  const { exec } = start(['s1', 'h9', 's13', 'h8']);
  const end = exec('bet', 100);
  assert.equal(end.phase, 5);
  assert.equal(end.hands[0].netChange, 150);
  assert.equal(end.player.chips, 1150);
});

test('21 on a split hand pays even money', () => {
  const { exec } = start(['s1', 'h9', 'h1', 'h8', 's13', 'h5']);
  exec('bet', 100);
  const end = exec('split');
  assert.deepEqual(end.hands.map((hand) => [hand.score, hand.netChange]), [[21, 100], [16, -100]]);
  assert.equal(end.player.chips, 1000);
});

test('the hidden card of the dealer is not in the answer before the end', () => {
  const { exec } = start(['s5', 'h9', 's6', 'h8', 'd2', 'd3']);
  assert.deepEqual(exec('bet', 10).dealer, { score: 0, cards: cards(['h9']), chips: 1000 });
  assert.deepEqual(exec('stand').dealer, { score: 17, cards: cards(['h9', 'h8']), chips: 1000 });
});

test('changing an answer does not change the game', () => {
  const { game, exec } = start(['s5', 'h9', 's6', 'h8', 'd2']);
  const answer = game.exec({ command: 'bet', amount: 10 });
  answer.hands[0].cards[0].value = 13;
  answer.hands[0].cards.pop();
  answer.dealer.cards[0].value = 13;
  assert.deepEqual(exec('hit').hands[0].cards, cards(['s5', 's6', 'd2']));
  assert.deepEqual(exec('stand').dealer.cards, cards(['h9', 'h8']));
});

// 75 % of the deck may be used, so a reset with 25 % left keeps it.
for (const [size, made] of [[16, 1], [17, 1], [15, 2]]) {
  test(`after 12 of ${size} cards, ${made === 1 ? 'the deck stays' : 'a new deck comes'}`, () => {
    const deck = Array.from({ length: size }, (_, i) => (i % 2 ? 'h10' : 's10'));
    const { decks, exec } = start(deck);
    for (let round = 0; round < 3; round++) {
      exec('reset');
      exec('bet', 10);
      exec('stand');
    }
    assert.equal(decks.made, 1);
    exec('reset');
    assert.equal(decks.made, made);
  });
}

test('without options, a game deals from 52 different shuffled cards', () => {
  const deal = () => {
    const game = new BlackJackGame();
    const seen = [];
    // Two cards and one draw or more a round; the deck changes after 39 cards.
    for (let i = 0; i < 3; i++) {
      game.exec({ command: 'reset' });
      let answer = game.exec({ command: 'bet', amount: 10 });
      if (answer.phase === 3) answer = game.exec({ command: 'declineinsurance' });
      if (answer.phase === 4) answer = game.exec({ command: 'stand' });
      assert.equal(answer.phase, 5);
      seen.push(...answer.dealer.cards, ...answer.hands[0].cards);
    }
    return seen.map((card) => `${card.design} ${card.value}`);
  };
  const first = deal();
  assert.equal(new Set(first).size, first.length);
  assert.notDeepEqual(deal(), first);
});

test('a command that is not there yet is an error, not a silent no-op', () => {
  const { game } = start(['s5', 'h9', 's6', 'h8']);
  for (const command of ['togglehint', 'setdeckcount', 'nothing']) {
    assert.throws(() => game.exec({ command }), new RegExp(command));
  }
});
