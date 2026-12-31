'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { root } = require('./load.js');
const { BlackJackGame } = require('../dst/engine/index.js');
const { basicStrategy } = require('../dst/engine/strategy.js');
const { perfectPairs, twentyOnePlus3 } = require('../dst/engine/side-bets.js');
const { newDeck } = require('../dst/engine/card.js');
const { Hand } = require('../dst/engine/hand.js');

// What go_trumpcards 33bf1406c answers to the same deck and commands.
// GO_BLACKJACK names a larger recording to replay instead.
const recording = process.env.GO_BLACKJACK || path.join(root, 'test/fixtures/go-blackjack.json');
const { base, strategy, games } = JSON.parse(fs.readFileSync(recording, 'utf8'));

const suits = { s: 'SPADE', c: 'CLOVER', h: 'HEART', d: 'DIAMOND' };
const cards = (names) => names.map((name) => ({ design: suits[name[0]], value: Number(name.slice(1)) }));

/** The cards of a recorded deck, two letters each, such as "s1" and "hK". */
const deckOf = (text) => text.match(/../g).map(([suit, value]) => ({ design: suits[suit], value: ' A23456789TJQK'.indexOf(value) }));

/** A game whose new decks are `decks` in turn, the last one again and again. Deal order: player, dealer, player, dealer. */
function play(decks, options = {}) {
  const made = [];
  const newDeck = (count) => {
    made.push(count);
    return structuredClone(decks[Math.min(made.length, decks.length) - 1]);
  };
  const game = new BlackJackGame({ ...options, newDeck });
  // Go sends its answer as JSON, so compare what would be sent.
  const exec = (command, amount, more) => JSON.parse(JSON.stringify(game.exec({ command, amount, ...more })));
  return { game, made, exec };
}
const start = (names, chips = 1000) => play([cards(names)], { chips });

test('the recording holds games', () => assert.ok(games.length >= 40));

games.forEach(({ decks, deckCount, chips, steps }, index) => {
  test(`game ${index} answers as Go does`, () => {
    const { exec, made } = play(decks.map(deckOf), { chips, deckCount });
    let expected = base;
    steps.forEach(({ command, amount, options, out }, at) => {
      const step = `step ${at}: ${command} ${amount ?? ''} ${JSON.stringify(options ?? {})}`;
      const answer = exec(command, amount, options);
      if (command === 'log') {
        assert.deepEqual(answer, out, step);
        return;
      }
      // A step holds only what changed; null marks a field that is gone.
      expected = Object.fromEntries(Object.entries({ ...expected, ...out }).filter(([, value]) => value !== null));
      assert.deepEqual(answer, expected, step);
    });
    assert.equal(made.length, decks.length);
  });
});

for (const [rule, rows] of Object.entries(strategy)) {
  test(`the advice of ${rule} is that of Go for every kind of hand`, () => {
    assert.ok(Object.keys(rows).length > 35);
    for (const [name, row] of Object.entries(rows)) {
      const hand = new Hand(name.split(' ').map((value) => ({ design: 'SPADE', value: Number(value) })));
      const advice = [2, 3, 4, 5, 6, 7, 8, 9, 10, 1].map((value) => basicStrategy(hand, { design: 'HEART', value }, rule === 'H17'));
      assert.equal(advice.join(''), row, name);
    }
    for (const value of [11, 12, 13]) {
      const hand = new Hand(cards(['s10', 's6']));
      assert.equal(basicStrategy(hand, { design: 'HEART', value }, rule === 'H17'), 5);
    }
  });
}

for (const [names, type, name, odds] of [
  ['s7 h8', 0, '', 0],
  ['s12 s13', 0, '', 0],
  ['s7 h7', 1, 'Mixed Pair', 6],
  ['c13 d13', 1, 'Mixed Pair', 6],
  ['s7 c7', 2, 'Colored Pair', 12],
  ['h1 d1', 2, 'Colored Pair', 12],
  ['h7 h7', 3, 'Perfect Pair', 25],
]) {
  test(`Perfect Pairs: ${names}`, () => assert.deepEqual(perfectPairs(...cards(names.split(' '))), { type, name, odds }));
}

for (const [names, type, name, odds] of [
  ['s7 h8 s10', 0, '', 0],
  ['s13 h1 s2', 0, '', 0],
  ['s7 h7 s8', 0, '', 0],
  ['s2 s9 s13', 1, 'Flush', 5],
  ['s13 s1 s2', 1, 'Flush', 5],
  ['h3 s1 s2', 2, 'Straight', 10],
  ['s1 h12 s13', 2, 'Straight', 10],
  ['s13 h11 s12', 2, 'Straight', 10],
  ['s7 h7 s7', 3, 'Three of a Kind', 30],
  ['s9 s7 s8', 4, 'Straight Flush', 40],
  ['d12 d1 d13', 4, 'Straight Flush', 40],
  ['s7 s7 s7', 5, 'Suited Trips', 100],
]) {
  test(`21+3: ${names}`, () => assert.deepEqual(twentyOnePlus3(...cards(names.split(' '))), { type, name, odds }));
}

test('a new deck of several decks holds each card that many times', () => {
  const counts = {};
  for (const { design, value } of newDeck(6)) counts[`${design} ${value}`] = (counts[`${design} ${value}`] ?? 0) + 1;
  assert.equal(Object.keys(counts).length, 52);
  assert.deepEqual([...new Set(Object.values(counts))], [6]);
  assert.equal(newDeck().length, 52);
});

// Go stays on the finished hand here, and then refuses every action.
test('after splitting aces, the next hand can play', () => {
  const { exec } = start(['s1', 's13', 'h10', 'h1', 'h12', 'd9', 'd9', 'd2', 'h2']);
  exec('bet', 10, { handCount: 2 });
  const split = exec('split');
  assert.deepEqual(split.hands.map((hand) => [hand.score, hand.stood]), [[20, true], [13, true], [20, false]]);
  assert.equal(split.currentHandIdx, 2);
  const end = exec('stand');
  assert.equal(end.phase, 5);
  assert.deepEqual(end.hands.map((hand) => hand.netChange), [10, -10, 10]);
});

test('a hint tells to surrender, and the hint setting outlives a reset', () => {
  const { exec } = start(['s10', 'h10', 's6', 'h8']);
  assert.equal(exec('togglehint').hintEnabled, true);
  assert.equal(exec('bet', 10).suggestedAction, 5);
  exec('surrender');
  assert.equal(exec('reset').hintEnabled, true);
  assert.equal(exec('togglehint').hintEnabled, false);
  assert.equal(exec('bet', 10).suggestedAction, 0);
});

test('changing the number of decks brings a new deck at the next reset', () => {
  const { exec, made } = start(['s10', 'h10', 's6', 'h8']);
  assert.equal(exec('setdeckcount', 6).deckCount, 6);
  assert.deepEqual(made, [1]);
  exec('reset');
  exec('reset');
  assert.deepEqual(made, [1, 6]);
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
    const { made: decks, exec } = start(deck);
    for (let round = 0; round < 3; round++) {
      exec('reset');
      exec('bet', 10);
      exec('stand');
    }
    assert.equal(decks.length, 1);
    exec('reset');
    assert.equal(decks.length, made);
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
  for (const command of ['togglecounting', 'setcpucount', 'nothing']) {
    assert.throws(() => game.exec({ command }), new RegExp(command));
  }
});
