'use strict';

// GitHub Pages serves what scripts/build-site.sh collects, so a file that the page needs
// but the script leaves out is missing on the site only.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { root } = require('./load.js');

let temp;
let site;
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const inSite = (file) => fs.existsSync(path.join(site, file));

before(() => {
  temp = fs.mkdtempSync(path.join(os.tmpdir(), 'site-'));
  site = path.join(temp, 'out');
  execFileSync('bash', [path.join(root, 'scripts/build-site.sh'), site]);
});
after(() => fs.rmSync(temp, { recursive: true, force: true }));

test('every file that index.html loads is in the site', () => {
  const page = fs.readFileSync(path.join(site, 'index.html'), 'utf8');
  const refs = Array.from(page.matchAll(/(?:src|href)="(\.\/[^"]+)"/g), (match) => match[1].trim());
  assert.ok(refs.includes('./dst/BlackJack.js'), 'the page must still load the game');
  assert.deepEqual(refs.filter((ref) => !inSite(ref)), []);
});

test('every theme that the menu offers is in the site', () => {
  const themes = Array.from(read('index.html').matchAll(/<input type="radio"[^>]*value="([^"]+)"/g), (match) => match[1]);
  assert.ok(themes.includes('Darkly'));
  assert.deepEqual(themes.filter((theme) => !inSite(`dst/lib/theme/${theme.toLowerCase()}/bootstrap.min.css`)), []);
});

test('every card image is in the site', () => {
  const images = ['z01'];
  for (const suit of ['s', 'c', 'h', 'd']) {
    for (let value = 1; value <= 13; value++) images.push(suit + String(value).padStart(2, '0'));
  }
  assert.deepEqual(images.filter((name) => !inSite(`images/${name}.png`)), []);
});

test('the site holds only what the page needs', () => {
  assert.deepEqual(fs.readdirSync(site).sort(), ['css', 'dst', 'images', 'index.html', 'js']);
  assert.deepEqual(fs.readdirSync(path.join(site, 'dst')).sort(), [
    'BlackJack.js', 'Card.js', 'Player.js', 'TrumpCards.js', 'lib',
  ]);
  assert.deepEqual(fs.readdirSync(path.join(site, 'dst', 'lib')).sort(), [
    'bootstrap.bundle.min.js', 'jquery.min.js', 'theme',
  ]);
  assert.deepEqual(fs.readdirSync(path.join(site, 'dst', 'lib', 'theme')).sort(), [
    'cerulean', 'cosmo', 'cyborg', 'darkly', 'flatly', 'journal', 'litera', 'lumen', 'materia', 'sandstone', 'simplex', 'slate', 'solar', 'spacelab', 'superhero', 'united', 'yeti',
  ]);
});

test('a second build leaves no old file behind', () => {
  const old = path.join(site, 'dst', 'Removed.js');
  fs.writeFileSync(old, '');
  execFileSync('bash', [path.join(root, 'scripts/build-site.sh'), site]);
  assert.equal(fs.existsSync(old), false);
});

// A wildcard in typedoc/typedoc.json fails with the patched minimatch, so the sources are listed there.
test('every source file is in the API documentation', () => {
  const sources = fs.readdirSync(path.join(root, 'src')).filter((name) => name.endsWith('.ts'));
  assert.deepEqual(JSON.parse(read('typedoc/typedoc.json')).entryPoints, sources.sort().map((name) => `../src/${name}`));
});
