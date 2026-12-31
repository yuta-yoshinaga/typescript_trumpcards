'use strict';

// The sources are global scripts, not modules, because index.html loads them with
// <script> tags. Run the compiled files in one fresh context, in the page's order.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { pathToFileURL } = require('node:url');

const root = path.join(__dirname, '..');
const buildDir = path.join(root, 'dst');
const files = ['Card.js', 'TrumpCards.js', 'Player.js', 'BlackJack.js'];

/** Returns the globals of a new context. `random` replaces Math.random in that context only. */
function load(random) {
  const context = vm.createContext({});
  if (random) vm.runInContext('Math', context).random = random;
  for (const file of files) {
    const full = path.join(buildDir, file);
    // Node only reports coverage for scripts whose name is a file URL.
    vm.runInContext(fs.readFileSync(full, 'utf8'), context, { filename: pathToFileURL(full).href });
  }
  // ES2022 classes are lexical bindings, so expose them on the VM context for tests.
  vm.runInContext('this.Card = Card; this.TrumpCards = TrumpCards; this.Player = Player; this.BlackJack = BlackJack;', context);
  return context;
}

module.exports = { load, root, buildDir, files };
