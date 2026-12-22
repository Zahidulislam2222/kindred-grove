'use strict';

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const tool = path.join(__dirname, '../../scripts/release/manifest.cjs');
const run = (...args) => spawnSync(process.execPath, [tool, ...args], { encoding: 'utf8' });

test('a release that changed after review is refused', (t) => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'kg-release-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const theme = path.join(base, 'theme');
  const put = (name, text) => { const file = path.join(theme, name); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); };
  put('assets/a.js', 'one');
  put('layout/theme.liquid', 'layout');
  put('config/settings_data.json', '{}');
  put('notes/private.md', 'not part of a theme');
  const manifest = path.join(base, 'manifest.json');

  assert.match(run('create', theme, manifest).stdout, /^3 files/);
  assert.equal(run('check', theme, manifest).status, 0);
  assert.match(JSON.parse(fs.readFileSync(manifest, 'utf8')).files[0], /^[0-9a-f]{64} {2}assets\/a\.js$/, 'hash first, so a file name never reads as the name of a secret');
  assert.equal(run('create', theme, manifest).status, 2, 'a reviewed manifest is never overwritten');

  put('config/settings_data.json', '{"saved":1}');
  let result = run('check', theme, manifest);
  assert.equal(result.status, 1);
  assert.deepEqual(JSON.parse(result.stdout).changedMerchantFiles, ['config/settings_data.json']);

  put('assets/a.js', 'two');
  put('assets/b.js', 'extra');
  fs.rmSync(path.join(theme, 'layout/theme.liquid'));
  result = run('check', theme, manifest);
  assert.deepEqual(JSON.parse(result.stdout), { matching: 0, changed: ['assets/a.js'], changedMerchantFiles: ['config/settings_data.json'], missing: ['layout/theme.liquid'], added: ['assets/b.js'], identical: false });
  assert.equal(run('check', path.join(base, 'empty'), manifest).status, 2);
  assert.equal(run('publish', theme, manifest).status, 2);
});
