'use strict';

// Records the current rules. Hands and decks are set directly, so no test depends on
// the shuffle. Change an expected value only when the behavior is meant to change.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load.js');

const SPADE = 1;

function cards(g, values) {
  return values.map((value) => {
    const card = new g.Card();
    card.setType(SPADE);
    card.setValue(value);
    return card;
  });
}

function setHand(g, player, values) {
  player.setCards(cards(g, values));
  player.setCardsCnt(values.length);
}

function newGame(player, dealer, deck = []) {
  const g = load();
  const game = new g.BlackJack();
  setHand(g, game.player, player);
  setHand(g, game.dealer, dealer);
  game.trumpCards.deck = cards(g, deck);
  game.trumpCards.deckCnt = deck.length;
  game.trumpCards.deckDrowCnt = 0;
  return game;
}

const names = (deck) => Array.from(deck, (card) => `${card.getType()}-${card.getValue()}`);

function expectedNames(jokers) {
  const res = [];
  for (const type of [1, 2, 3, 4]) for (let value = 1; value <= 13; value++) res.push(`${type}-${value}`);
  for (let value = 1; value <= jokers; value++) res.push(`0-${value}`);
  return res;
}

for (const [hand, expected] of [
  [[], 0],
  [[2, 3], 5],
  [[10, 11], 20],
  [[12, 13], 20],
  [[10, 10, 2], 22],
  [[1], 11],
  [[1, 5], 16],
  [[1, 13], 21],
  [[1, 5, 10], 16],
  [[1, 10, 10], 21],
  [[1, 1], 12],
  [[1, 9, 1], 21],
  [[1, 1, 10], 12],
  [[1, 10, 10, 1], 22],
]) {
  test(`getScore of [${hand}] is ${expected}`, () => {
    const g = load();
    assert.equal(new g.BlackJack().getScore(cards(g, hand), hand.length), expected);
  });
}

test('getScore counts only the given number of cards', () => {
  const g = load();
  assert.equal(new g.BlackJack().getScore(cards(g, [2, 3, 10]), 2), 5);
});

// The last two rows differ: only the player's natural beats a drawn 21.
for (const [player, dealer, expected] of [
  [[10, 10, 2], [10, 10, 5], -1],
  [[10, 10, 2], [10, 10], -1],
  [[10, 2], [10, 6, 10], 1],
  [[10, 10], [10, 9], 1],
  [[10, 8], [10, 9], -1],
  [[10, 10], [11, 12], 0],
  [[7, 7, 7], [5, 6, 10], 0],
  [[1, 13], [1, 12], 0],
  [[1, 13], [7, 7, 7], 1],
  [[7, 7, 7], [1, 13], 0],
]) {
  test(`gameJudgment of [${player}] against [${dealer}] is ${expected}`, () => {
    assert.equal(newGame(player, dealer).gameJudgment(), expected);
  });
}

test('gameInit deals two cards each and restarts the game', () => {
  const g = load();
  const game = new g.BlackJack();
  game.playerStand();
  assert.equal(game.getGameEndFlag(), true);
  game.gameInit();
  assert.equal(game.getGameEndFlag(), false);
  assert.equal(game.getPlayerCardsCnt(), 2);
  assert.equal(game.getPlayerCards().length, 2);
  assert.equal(game.getDealerCardsCnt(), 2);
  assert.equal(game.getDealerCards().length, 2);
  assert.equal(game.trumpCards.getDeckDrowCnt(), 4);
});

test('playerHit adds one card and the game goes on', () => {
  const game = newGame([2, 3], [10, 7], [4, 5]);
  game.playerHit();
  assert.equal(game.getPlayerCardsCnt(), 3);
  assert.equal(game.getPlayerCards()[2].getValue(), 4);
  assert.equal(game.getGameEndFlag(), false);
});

test('playerHit to 21 does not end the game', () => {
  const game = newGame([10, 10], [10, 7], [1]);
  game.playerHit();
  assert.equal(game.getGameEndFlag(), false);
});

test('a bust ends the game', () => {
  const game = newGame([10, 10], [10, 7], [2]);
  game.playerHit();
  assert.equal(game.getGameEndFlag(), true);
  assert.equal(game.getDealerCardsCnt(), 2);
  assert.equal(game.gameJudgment(), -1);
});

test('playerHit after the end does nothing', () => {
  const game = newGame([2, 3], [10, 7], [4]);
  game.playerStand();
  game.playerHit();
  assert.equal(game.getPlayerCardsCnt(), 2);
});

for (const [dealer, expected] of [
  [[10, 7], 2],
  [[1, 6], 2],
  [[10, 6], 3],
  [[2, 3], 6],
]) {
  test(`the dealer holding [${dealer}] stops with ${expected} cards`, () => {
    const game = newGame([10, 10], dealer, [3, 4, 4, 2, 2, 2]);
    game.playerStand();
    assert.equal(game.getGameEndFlag(), true);
    assert.equal(game.getDealerCardsCnt(), expected);
  });
}

for (const jokers of [0, 2]) {
  test(`a new deck with ${jokers} jokers is in order`, () => {
    const g = load();
    assert.deepEqual(names(new g.TrumpCards(jokers).deck), expectedNames(jokers));
  });
}

test('drowCard deals in deck order until the deck is empty', () => {
  const g = load();
  const trumpCards = new g.TrumpCards(0);
  for (let i = 0; i < 52; i++) {
    const next = trumpCards.deck[i];
    assert.equal(next.getDrowFlag(), false);
    assert.equal(trumpCards.drowCard(), next);
    assert.equal(next.getDrowFlag(), true);
    assert.equal(trumpCards.getDeckDrowCnt(), i + 1);
  }
  assert.equal(trumpCards.drowCard(), null);
  assert.equal(trumpCards.getDeckDrowCnt(), 52);
});

test('shuffle keeps every card and resets the draws', () => {
  const g = load();
  const trumpCards = new g.TrumpCards(1);
  trumpCards.drowCard();
  trumpCards.shuffle();
  assert.equal(trumpCards.getDeckDrowCnt(), 0);
  assert.deepEqual(names(trumpCards.deck).sort(), expectedNames(1).sort());
  assert.ok(trumpCards.deck.every((card) => card.getDrowFlag() === false));
});

test('shuffle moves the cards that Math.random picks', () => {
  // Always picking index 0 moves the first card to the end and every other card up by one.
  const g = load(() => 0);
  const trumpCards = new g.TrumpCards(0);
  trumpCards.shuffle();
  const [first, ...rest] = expectedNames(0);
  assert.deepEqual(names(trumpCards.deck), [...rest, first]);
});

test('Card ignores a type or value outside its range', () => {
  const g = load();
  const card = new g.Card();
  card.setType(4);
  card.setValue(13);
  for (const bad of [-1, 5]) card.setType(bad);
  for (const bad of [-1, 14]) card.setValue(bad);
  assert.equal(card.getType(), 4);
  assert.equal(card.getValue(), 13);
});

test('OldMaid uses a deck with one joker', () => {
  const g = load();
  const game = new g.OldMaid(4);
  assert.equal(game.getPlayersCnt(), 4);
  assert.equal(game.getGameEndFlag(), false);
  assert.deepEqual(names(game.trumpCards.deck).sort(), expectedNames(1).sort());
});
