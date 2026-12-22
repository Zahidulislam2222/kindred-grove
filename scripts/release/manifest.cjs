'use strict';

// Fingerprints theme files so a reviewed release can be proven unchanged.
// It only reads local folders; it never contacts a store.
//   node scripts/release/manifest.cjs create <theme folder> <manifest.json>
//   node scripts/release/manifest.cjs check <theme folder> <manifest.json>
// "check" exits 1 on any added, missing or changed file.

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const THEME_FOLDERS = ['assets', 'blocks', 'config', 'layout', 'locales', 'sections', 'snippets', 'templates'];
// Shopify rewrites these when a merchant saves settings, so they are reported apart.
const MERCHANT_FILES = /^(?:config\/settings_data\.json|(?:templates|sections)\/.+\.json|locales\/.+\.json)$/;

function fingerprint(folder) {
  const files = {};
  for (const top of THEME_FOLDERS) {
    const start = path.join(folder, top);
    if (!fs.existsSync(start)) continue;
    for (const entry of fs.readdirSync(start, { recursive: true, withFileTypes: true })) {
      if (entry.isSymbolicLink()) throw new Error(`Links are not allowed in a theme: ${entry.name}`);
      if (!entry.isFile() || entry.name.startsWith('.')) continue;
      const full = path.join(entry.parentPath, entry.name);
      files[path.relative(folder, full).split(path.sep).join('/')] = crypto.createHash('sha256').update(fs.readFileSync(full)).digest('hex');
    }
  }
  if (Object.keys(files).length === 0) throw new Error('No theme files were found in that folder.');
  return Object.fromEntries(Object.entries(files).sort(([a], [b]) => (a < b ? -1 : 1)));
}

// One "<hash>  <file>" line per file. The hash comes first because a secret scanner
// reads `"password.liquid": "<hash>"` as a leaked password.
const toLines = (files) => Object.entries(files).map(([name, hash]) => `${hash}  ${name}`);
const fromLines = (lines) => Object.fromEntries(lines.map((line) => {
  const match = /^([0-9a-f]{64}) {2}(\S.*)$/.exec(line);
  if (!match) throw new Error('That is not a release manifest.');
  return [match[2], match[1]];
}));

/** @param {Record<string, string>} expected @param {Record<string, string>} actual */
function compare(expected, actual) {
  const changed = Object.keys(expected).filter((name) => actual[name] && actual[name] !== expected[name]);
  const result = {
    matching: Object.keys(expected).filter((name) => actual[name] === expected[name]).length,
    changed: changed.filter((name) => !MERCHANT_FILES.test(name)),
    changedMerchantFiles: changed.filter((name) => MERCHANT_FILES.test(name)),
    missing: Object.keys(expected).filter((name) => !actual[name]),
    added: Object.keys(actual).filter((name) => !expected[name]),
  };
  return { ...result, identical: changed.length + result.missing.length + result.added.length === 0 };
}

function main([command, folder, file, ...rest]) {
  if (!['create', 'check'].includes(command) || !folder || !file || rest.length) throw new Error('Usage: manifest.cjs <create|check> <theme folder> <manifest.json>');
  const files = fingerprint(folder);
  if (command === 'create') {
    fs.writeFileSync(file, `${JSON.stringify({ schemaVersion: 2, files: toLines(files) }, null, 2)}\n`, { flag: 'wx' });
    console.log(`${Object.keys(files).length} files recorded.`);
    return;
  }
  const manifest = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (manifest.schemaVersion !== 2 || !Array.isArray(manifest.files)) throw new Error('That is not a release manifest.');
  const result = compare(fromLines(manifest.files), files);
  console.log(JSON.stringify(result, null, 2));
  if (!result.identical) process.exitCode = 1;
}

if (require.main === module) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
module.exports = { compare, fingerprint };
