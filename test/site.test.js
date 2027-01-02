'use strict';

// GitHub Pages serves what scripts/build-site.sh builds, so a file that the page needs
// but the script leaves out is missing on the site only.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const root = path.join(__dirname, '..');
let temp;
let site;
const build = () => execFileSync('bash', [path.join(root, 'scripts/build-site.sh'), site], { stdio: 'pipe' });
const inSite = (file) => fs.existsSync(path.join(site, file));

before(() => {
  temp = fs.mkdtempSync(path.join(os.tmpdir(), 'site-'));
  site = path.join(temp, 'out');
  // Files of an older build, and the API documentation, which another command writes.
  for (const file of ['assets/old.js', 'dst/BlackJack.js', 'js/func.js', 'css/style.css', 'docs/index.html']) {
    fs.mkdirSync(path.dirname(path.join(site, file)), { recursive: true });
    fs.writeFileSync(path.join(site, file), '');
  }
  build();
});
after(() => fs.rmSync(temp, { recursive: true, force: true }));

test('the site holds only what the page needs, and keeps the documentation', () => {
  assert.deepEqual(fs.readdirSync(site).sort(), ['assets', 'docs', 'images', 'index.html', 'sounds']);
  assert.equal(inSite('assets/old.js'), false);
  assert.equal(inSite('docs/index.html'), true);
});

test('index.html loads only files of the site, by relative paths', () => {
  const page = fs.readFileSync(path.join(site, 'index.html'), 'utf8');
  const refs = Array.from(page.matchAll(/(?:src|href)="([^"]+)"/g), (match) => match[1]).filter((ref) => !/^https:\/\/fonts\./.test(ref));
  assert.ok(refs.some((ref) => ref.endsWith('.js')) && refs.some((ref) => ref.endsWith('.css')));
  assert.deepEqual(refs.filter((ref) => !ref.startsWith('./') || !inSite(ref)), []);
});

test('no script asks for an image or a sound from the root of the server', () => {
  const scripts = fs.readdirSync(path.join(site, 'assets')).filter((name) => name.endsWith('.js'));
  assert.ok(scripts.length > 0);
  assert.deepEqual(scripts.filter((name) => /["'`]\/(images|sounds)\//.test(fs.readFileSync(path.join(site, 'assets', name), 'utf8'))), []);
});

test('every card image is in the site', () => {
  const images = ['z01'];
  for (const suit of ['s', 'c', 'h', 'd']) {
    for (let value = 1; value <= 13; value++) images.push(suit + String(value).padStart(2, '0'));
  }
  assert.deepEqual(images.filter((name) => !inSite(`images/${name}.png`)), []);
});

test('every sound that the page plays is in the site', () => {
  const provider = fs.readFileSync(path.join(root, 'web/go/frontend/src/providers/SoundProvider.tsx'), 'utf8');
  const sounds = Array.from(provider.matchAll(/'\/(sounds\/[^']+)'/g), (match) => match[1]);
  assert.equal(sounds.length, 20);
  assert.deepEqual(sounds.filter((file) => !inSite(file)), []);
});

// A wildcard in typedoc/typedoc.json fails with the patched minimatch, so the sources are listed there.
test('every source file is in the API documentation', () => {
  const sources = fs.readdirSync(path.join(root, 'engine')).filter((name) => name.endsWith('.ts'));
  const { entryPoints } = JSON.parse(fs.readFileSync(path.join(root, 'typedoc/typedoc.json'), 'utf8'));
  assert.deepEqual(entryPoints, sources.sort().map((name) => `../engine/${name}`));
});
