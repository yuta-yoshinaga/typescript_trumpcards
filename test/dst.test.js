'use strict';

// Ensure the published JavaScript matches the current TypeScript sources.
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { root, buildDir, files } = require('./load.js');

function normalize(source) {
  return source.replace(/\r\n/g, '\n').replace(/\/\*\* @class \*\/ /g, '');
}

for (const file of files) {
  test(`${file} in dst matches the compiled source`, () => {
    const build = normalize(fs.readFileSync(path.join(buildDir, file), 'utf8'));
    const dst = normalize(fs.readFileSync(path.join(root, 'dst', file), 'utf8'));
    assert.notEqual(build, '', 'compiled and published files must not be empty');
    assert.notEqual(dst, '', 'compiled and published files must not be empty');
    assert.equal(dst, build, 'run "npm run build" and commit dst/');
  });
}
