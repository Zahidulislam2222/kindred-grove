'use strict';

// Reads the committed lockfiles and refuses a license nobody has reviewed.
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const read = (file) => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));

/** True when an SPDX expression can be met with allowed licenses only. AND binds tighter than OR. */
function isAllowed(expression, allowed) {
  if (typeof expression !== 'string') return false;
  const tokens = expression.match(/[()]|[^\s()]+/g) ?? [];
  let at = 0;
  const single = () => {
    if (tokens[at] !== '(') return allowed.includes(tokens[at++]);
    at += 1;
    const inner = either();
    return tokens[at++] === ')' && inner;
  };
  const all = () => {
    let result = single();
    while (tokens[at] === 'AND') { at += 1; result = single() && result; }
    return result;
  };
  const either = () => {
    let result = all();
    while (tokens[at] === 'OR') { at += 1; result = all() || result; }
    return result;
  };
  const result = either();
  return at === tokens.length && result;
}

/** Names reachable from the shipped packages, following the lockfile's own dependency lists. */
function shippedNames(packages, roots) {
  const names = new Set();
  const queue = [...roots];
  while (queue.length) {
    const name = queue.pop();
    if (names.has(name)) continue;
    names.add(name);
    for (const [location, entry] of Object.entries(packages)) {
      if (location.endsWith(`node_modules/${name}`)) queue.push(...Object.keys({ ...entry.dependencies, ...entry.optionalDependencies }));
    }
  }
  return names;
}

function review(packages, { allowed, developmentOnly, shipped, readByHand }) {
  const problems = [];
  const counts = {};
  const released = shippedNames(packages, shipped);
  for (const [location, entry] of Object.entries(packages)) {
    if (!location || entry.link) continue;
    const name = entry.name ?? location.slice(location.lastIndexOf('node_modules/') + 'node_modules/'.length);
    // Two old packages state their license only in a retired field.
    const license = entry.license ?? readByHand[`${name}@${entry.version}`];
    counts[license ?? 'none'] = (counts[license ?? 'none'] || 0) + 1;
    const accepted = released.has(name) ? allowed : [...allowed, ...developmentOnly.licenses];
    if (!isAllowed(license, accepted)) problems.push(`${name}@${entry.version}: ${license ?? 'no license stated'}${released.has(name) ? ' (shipped)' : ''}`);
  }
  return { counts, problems };
}

if (require.main === module) {
  const policy = read('scripts/config/licenses.json');
  for (const file of policy.lockfiles) {
    const { counts, problems } = review(read(file).packages, policy);
    console.log(file, JSON.stringify(counts));
    for (const problem of problems) console.error(`  not reviewed: ${problem}`);
    if (problems.length) process.exitCode = 1;
  }
}
module.exports = { isAllowed, review };
