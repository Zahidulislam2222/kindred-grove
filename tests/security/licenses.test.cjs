'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { isAllowed, review } = require('../../scripts/ci/licenses.cjs');
const policy = require('../../scripts/config/licenses.json');

test('license expressions are read strictly', () => {
  assert.equal(isAllowed('MIT', ['MIT']), true);
  assert.equal(isAllowed('(MIT OR GPL-3.0)', ['MIT']), true);
  assert.equal(isAllowed('MIT AND GPL-3.0', ['MIT']), false);
  assert.equal(isAllowed('(MIT OR GPL-3.0) AND LGPL-3.0', ['MIT']), false);
  assert.equal(isAllowed('MIT OR GPL-3.0 AND LGPL-3.0', ['MIT']), true);
  for (const broken of [undefined, '', '(MIT', 'MIT)', 'MIT ISC', 'MIT OR']) assert.equal(isAllowed(broken, ['MIT', 'ISC']), false, String(broken));
});

test('copyleft is accepted for tools, never for shipped code, and unknown licenses stop the check', () => {
  const packages = {
    '': {},
    'node_modules/app': { version: '1.0.0', license: 'MIT', dependencies: { inner: '1' } },
    'node_modules/inner': { version: '1.0.0', license: 'MPL-2.0' },
    'node_modules/tool': { version: '1.0.0', license: 'MPL-2.0' },
    'node_modules/odd': { version: '1.0.0' },
  };
  assert.deepEqual(review(packages, { ...policy, shipped: ['app'] }).problems, ['inner@1.0.0: MPL-2.0 (shipped)', 'odd@1.0.0: no license stated']);
});

test('every locked package has a reviewed license', () => {
  for (const file of policy.lockfiles) assert.deepEqual(review(require(`../../${file}`).packages, policy).problems, [], file);
});
