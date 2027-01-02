'use strict';

// Replays what go_trumpcards answered to the same deck and commands.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const suits = { s: 'SPADE', c: 'CLOVER', h: 'HEART', d: 'DIAMOND' };

/** Cards by name, such as 's1' and 'h13'. */
const cards = (names) => names.map((name) => ({ design: suits[name[0]], value: Number(name.slice(1)) }));

/** The cards of a recorded deck, two letters each, such as "s1" and "hK". */
const deckOf = (text) => text.match(/../g).map(([suit, value]) => ({ design: suits[suit], value: ' A23456789TJQK'.indexOf(value) }));

/** Reads go-<name>.json. GO_RECORDINGS names a folder with larger recordings to replay instead. */
const readRecording = (name) => JSON.parse(fs.readFileSync(path.join(process.env.GO_RECORDINGS || path.join(__dirname, 'fixtures'), `go-${name}.json`), 'utf8'));

/** A function that gives `decks` in turn, the last one again and again, and the number of decks asked for in each call. */
function stackedDecks(decks) {
  const made = [];
  const newDeck = (deckCount) => {
    made.push(deckCount);
    return structuredClone(decks[Math.min(made.length, decks.length) - 1]);
  };
  return { made, newDeck };
}

/** Go sends its answer as JSON, so compare what would be sent. */
const asSent = (answer) => JSON.parse(JSON.stringify(answer));

/** One test per recorded game. `create` makes the game from the recorded settings and the function for its decks. */
function replay(name, { base, games }, create) {
  games.forEach(({ decks, steps, ...settings }, index) => {
    test(`${name} game ${index} answers as Go does`, () => {
      const { made, newDeck } = stackedDecks(decks.map(deckOf));
      const game = create({ ...settings, newDeck });
      let expected = base;
      steps.forEach(({ command, amount, options, out }, at) => {
        const step = `step ${at}: ${command} ${amount ?? ''} ${JSON.stringify(options ?? {})}`;
        const answer = asSent(game.exec({ command, amount, ...options }));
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
}

module.exports = { asSent, cards, readRecording, replay, stackedDecks };
