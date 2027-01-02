'use strict';

// scripts/go-screen.mjs copies the React screen of go_trumpcards into web/go at a pinned commit.
const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const script = path.join(__dirname, '..', 'scripts', 'go-screen.mjs');
const first = '1'.repeat(40);
const second = '2'.repeat(40);
const sound = Buffer.from([0, 255, 13, 10, 128]);
const sha256 = (data) => createHash('sha256').update(data).digest('hex');

let temp;
let root;
let source;
const write = (base, file, data) => {
  fs.mkdirSync(path.dirname(path.join(base, file)), { recursive: true });
  fs.writeFileSync(path.join(base, file), data);
};
const copied = (file) => path.join(root, 'web/go', file);
const manifest = () => JSON.parse(fs.readFileSync(path.join(root, 'web/go-screen.json'), 'utf8'));
const list = (commit, files) => write(root, 'web/go-screen.json', JSON.stringify({ commit, files }));
const run = (...args) => {
  const { status, stdout, stderr } = spawnSync(process.execPath, [script, ...args], {
    encoding: 'utf8',
    env: { ...process.env, GO_SCREEN_ROOT: root, GO_SCREEN_SOURCE: source },
  });
  return { status, output: stdout + stderr };
};
const accept = (...args) => {
  const { status, output } = run(...args);
  assert.equal(status, 0, output);
};
const refuse = (pattern, ...args) => {
  const { status, output } = run(...args);
  assert.equal(status, 1, output);
  assert.match(output, pattern);
};

beforeEach(() => {
  temp = fs.mkdtempSync(path.join(os.tmpdir(), 'go-screen-'));
  root = path.join(temp, 'root');
  source = path.join(temp, 'source');
  write(source, 'src/App.tsx', 'one\r\n');
  write(source, 'sounds/a.mp3', sound);
  write(source, 'src/Unlisted.tsx', 'unlisted');
  list(first, { 'src/App.tsx': '', 'sounds/a.mp3': '' });
});
afterEach(() => fs.rmSync(temp, { recursive: true, force: true }));

test('sync copies the listed files byte for byte and records them', () => {
  accept('sync', second);
  assert.deepEqual(fs.readFileSync(copied('src/App.tsx')), Buffer.from('one\r\n'));
  assert.deepEqual(fs.readFileSync(copied('sounds/a.mp3')), sound);
  assert.equal(fs.existsSync(copied('src/Unlisted.tsx')), false);
  assert.deepEqual(manifest(), { commit: second, files: { 'sounds/a.mp3': sha256(sound), 'src/App.tsx': sha256('one\r\n') } });
  assert.deepEqual(Object.keys(manifest().files), ['sounds/a.mp3', 'src/App.tsx']);
  accept('check');
});

test('check needs no source', () => {
  accept('sync', second);
  fs.rmSync(source, { recursive: true });
  accept('check');
});

test('sync removes a file that left the list, with its empty folder', () => {
  accept('sync', first);
  const { files } = manifest();
  delete files['sounds/a.mp3'];
  list(first, files);
  refuse(/sounds\/a\.mp3/, 'check');
  accept('sync', second);
  assert.equal(fs.existsSync(copied('sounds')), false);
  accept('check');
});

test('check names every changed, missing and extra file', () => {
  accept('sync', first);
  write(root, 'web/go/src/App.tsx', 'one\n');
  fs.rmSync(copied('sounds/a.mp3'));
  write(root, 'web/go/src/Extra.tsx', '');
  const { status, output } = run('check');
  assert.equal(status, 1);
  for (const name of ['src/App.tsx', 'sounds/a.mp3', 'src/Extra.tsx']) assert.ok(output.includes(name), output);
});

test('check refuses a link, even to the same bytes', () => {
  accept('sync', first);
  write(temp, 'same', 'one\r\n');
  fs.rmSync(copied('src/App.tsx'));
  fs.symlinkSync(path.join(temp, 'same'), copied('src/App.tsx'));
  refuse(/src\/App\.tsx/, 'check');
});

test('check refuses a file whose hash was never recorded', () => {
  write(root, 'web/go/src/App.tsx', 'one\r\n');
  write(root, 'web/go/sounds/a.mp3', sound);
  refuse(/src\/App\.tsx/, 'check');
});

test('a sync that cannot read one file changes nothing', () => {
  accept('sync', first);
  const before = fs.readFileSync(path.join(root, 'web/go-screen.json'), 'utf8');
  write(source, 'src/App.tsx', 'two');
  fs.rmSync(path.join(source, 'sounds/a.mp3'));
  refuse(/sounds\/a\.mp3/, 'sync', second);
  assert.equal(fs.readFileSync(path.join(root, 'web/go-screen.json'), 'utf8'), before);
  accept('check');
});

for (const bad of ['../outside', '/outside', 'src/../../outside', 'src\\outside', 'src//outside', './outside', '']) {
  test(`the path ${JSON.stringify(bad)} is refused`, () => {
    write(temp, 'outside', 'keep');
    list(first, { [bad]: '' });
    refuse(/path/i, 'sync', second);
    refuse(/path/i, 'check');
    assert.equal(fs.readFileSync(path.join(temp, 'outside'), 'utf8'), 'keep');
  });
}

test('sync does not write through a link to another folder', () => {
  const other = path.join(temp, 'other');
  fs.mkdirSync(other);
  fs.mkdirSync(path.join(root, 'web/go'), { recursive: true });
  fs.symlinkSync(other, copied('src'));
  run('sync', second);
  assert.deepEqual(fs.readdirSync(other), []);
});

for (const args of [[], ['sync'], ['sync', 'develop'], ['sync', '1234567'], ['check', 'more'], ['other']]) {
  test(`the arguments ${JSON.stringify(args)} are refused`, () => {
    refuse(/usage/i, ...args);
    assert.equal(fs.existsSync(path.join(root, 'web/go')), false);
  });
}
