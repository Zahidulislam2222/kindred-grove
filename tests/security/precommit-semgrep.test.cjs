'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { buildInvocation, findWsl, loadConfig, run, toRelativeNames, validateConfig, BASH_SCRIPT } = require('../../scripts/ci/run-local-semgrep.cjs');

const WSL = 'C:\\Windows\\System32\\wsl.exe';

const config = {
  wslDistro: 'Ubuntu',
  executable: '$HOME/.local/bin/semgrep',
  ruleset: 'p/security-audit',
  timeoutSeconds: 300,
};

const hostileNames = [
  "a'b$(touch PWNED1)c.js",
  'd`touch PWNED2`e.js',
  'f;touch PWNED3;.js',
  'g"$(id)"h.js',
  'line\nbreak.js',
  'dir\\with\\backslashes.js',
];

test('file names never appear in the process arguments or the fixed bash script', () => {
  const { command, args } = buildInvocation(hostileNames, config, '/mnt/d/repo', WSL);
  assert.equal(command, WSL);
  assert.ok(args.includes('--exec'), 'WSL must bypass its default shell');
  assert.equal(args.indexOf('--exec') < args.indexOf('bash'), true);
  assert.equal(args[args.indexOf('bash') + 1], '-c');
  assert.equal(args[args.indexOf('bash') + 2], BASH_SCRIPT);
  for (const name of hostileNames) {
    for (const arg of args) assert.equal(arg.includes(name), false, `name leaked into argument: ${JSON.stringify(name)}`);
  }
  for (const fragment of ['PWNED', 'touch', '$(id)']) {
    assert.equal(BASH_SCRIPT.includes(fragment), false);
  }
});

test('file names travel on stdin as NUL-separated data', () => {
  const { calls } = runQuietly(hostileNames, { status: 0 });
  const received = calls[1].options.input.split('\0');
  assert.equal(received.pop(), '');
  assert.deepEqual(received, hostileNames.map((name) => name.replace(/\\/g, '/')));
});

test('repository root and settings are positional arguments, not interpolated script text', () => {
  const root = "/mnt/d/it's $(odd) root";
  const { args } = buildInvocation(['a.js'], config, root, WSL);
  const positional = args.slice(args.indexOf(BASH_SCRIPT) + 2);
  assert.deepEqual(positional, [root, config.executable, config.ruleset, String(config.timeoutSeconds)]);
  assert.equal(BASH_SCRIPT.includes(root), false);
});

test('the fixed script only passes on Semgrep success and bounds run time', () => {
  assert.match(BASH_SCRIPT, /exec timeout --kill-after=\d+ "\$4" "\$exe" scan/);
  assert.match(BASH_SCRIPT, /--error/);
  assert.match(BASH_SCRIPT, /--disable-nosem/, 'inline suppressions must be ignored');
  assert.match(BASH_SCRIPT, /cd -- "\$1" \|\| exit 90/);
  assert.match(BASH_SCRIPT, /exit 91/);
  assert.match(BASH_SCRIPT, /\|\| exit 92/);
  assert.equal(/exit 0/.test(BASH_SCRIPT), false, 'the script itself must never report success');
  assert.match(BASH_SCRIPT, /-- "\$\{targets\[@\]\}"/);
  assert.match(BASH_SCRIPT, /mapfile -d "" -t files/);
});

// A stand-in for the process launcher: answers the path lookup, then the scan.
function fakeSpawn(scanResult, lookupResult = { status: 0, stdout: '/mnt/d/repo\n' }) {
  const calls = [];
  const spawn = (command, args, options) => {
    calls.push({ command, args, options });
    return calls.length === 1 ? lookupResult : scanResult;
  };
  return { spawn, calls };
}

function runQuietly(files, scanResult, lookupResult, wsl = WSL) {
  const fake = fakeSpawn(scanResult, lookupResult);
  const original = console.error;
  console.error = () => {};
  try {
    return { code: run(files, config, { spawn: fake.spawn, cwd: 'D:\\repo', wsl }), calls: fake.calls };
  } finally {
    console.error = original;
  }
}

test('neither WSL call is started through a shell', () => {
  const { calls } = runQuietly(hostileNames, { status: 0 });
  assert.equal(calls.length, 2);
  for (const call of calls) {
    assert.equal(call.command, WSL);
    assert.ok(Array.isArray(call.args));
    assert.ok(call.args.includes('--exec'));
    assert.equal(Object.hasOwn(call.options, 'shell'), false, 'a shell option must never be set');
  }
  assert.equal(typeof calls[1].options.timeout, 'number');
  assert.ok(calls[1].options.timeout > config.timeoutSeconds * 1000);
});

test('only a completed clean Semgrep run passes', () => {
  assert.equal(runQuietly(['a.js'], { status: 0 }).code, 0);
  const blocked = [
    { status: 1 },
    { status: 2 },
    { status: 7 },
    { status: 91 },
    { status: 124 },
    { status: null, signal: 'SIGTERM' },
    { error: Object.assign(new Error('spawn wsl ENOENT'), { code: 'ENOENT' }) },
    { error: Object.assign(new Error('timed out'), { code: 'ETIMEDOUT' }), status: null },
  ];
  for (const result of blocked) {
    assert.equal(runQuietly(['a.js'], result).code, 2, `must block on ${JSON.stringify(result)}`);
  }
});

test('an unreachable WSL distribution or unusable path blocks before any scan', () => {
  const failures = [
    { status: 1, stdout: '' },
    { status: 0, stdout: '' },
    { status: 0, stdout: 'not-a-path\n' },
    { error: new Error('spawn wsl ENOENT') },
  ];
  for (const lookup of failures) {
    const { code, calls } = runQuietly(['a.js'], { status: 0 }, lookup);
    assert.equal(code, 2, `must block on lookup ${JSON.stringify(lookup)}`);
    assert.equal(calls.length, 1, 'the scan must not start');
  }
});

test('an empty file list passes without starting a process', () => {
  const { code, calls } = runQuietly([], { status: 1 });
  assert.equal(code, 0);
  assert.equal(calls.length, 0);
});

test('wsl.exe is only ever taken from the Windows system folder', () => {
  const present = (wanted) => (candidate) => candidate === wanted;
  const env = { SystemRoot: 'C:\\Windows' };
  assert.equal(findWsl(env, present(WSL)), WSL);
  assert.equal(findWsl(env, present('C:\\Windows\\Sysnative\\wsl.exe')), 'C:\\Windows\\Sysnative\\wsl.exe');
  assert.equal(findWsl(env, () => false), null);
  assert.equal(findWsl({}, () => true), null);
  assert.equal(findWsl({ SystemRoot: 'relative\\folder' }, () => true), null);

  const { code, calls } = runQuietly(['a.js'], { status: 0 }, undefined, null);
  assert.equal(code, 2);
  assert.equal(calls.length, 0);
});

test('names outside the repository or unusable names block before any process starts', () => {
  const cwd = 'D:\\repo';
  assert.deepEqual(toRelativeNames(['a.js', 'src\\b.js', 'D:\\repo\\src\\c.js'], cwd), ['a.js', 'src/b.js', 'src/c.js']);
  for (const bad of ['', '../x.js', 'src/../../x.js', 'C:\\other\\x.js', 'D:\\elsewhere\\x.js', 'D:\\repo', 'a\0b.js']) {
    assert.equal(toRelativeNames([bad], cwd), null, 'must reject ' + JSON.stringify(bad));
    const { code, calls } = runQuietly(['ok.js', bad], { status: 0 });
    assert.equal(code, 2);
    assert.equal(calls.length, 0);
  }
});

// The checks below run the fixed bash script for real inside WSL, with a stand-in
// for Semgrep, so a change to the script's behaviour is caught and not only its text.
function realWsl() {
  const wsl = findWsl();
  if (!wsl) return null;
  const probe = spawnSync(wsl, ['-d', config.wslDistro, '--exec', 'true'], { timeout: 30000 });
  return probe.status === 0 ? wsl : null;
}

function toWslPath(wsl, folder) {
  const out = spawnSync(wsl, ['-d', config.wslDistro, '--exec', 'wslpath', '-a', folder.replace(/\\/g, '/')], { encoding: 'utf8', timeout: 30000 });
  return String(out.stdout || '').replace(/\0/g, '').trim();
}

function runScript(wsl, root, exe, names) {
  return spawnSync(wsl, ['-d', config.wslDistro, '--exec', 'bash', '-c', BASH_SCRIPT, 'semgrep-gate', root, exe, 'p/test-ruleset', '30'], {
    input: names.length ? names.join('\0') + '\0' : '',
    encoding: 'utf8',
    timeout: 60000,
  });
}

test('the fixed bash script behaves as designed inside WSL', (t) => {
  const wsl = realWsl();
  if (!wsl) return t.skip('WSL is not available here');
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'semgrep-gate-wsl-'));
  try {
    const root = toWslPath(wsl, folder);
    assert.ok(root.startsWith('/'), 'the scratch folder must convert to a WSL path');
    const standIn = (code) => '#!/bin/bash\nprintf \'%s\\n\' "$@" > received.txt\nexit ' + code + '\n';
    fs.writeFileSync(path.join(folder, 'stand-in-pass'), standIn(0));
    fs.writeFileSync(path.join(folder, 'stand-in-findings'), standIn(1));
    const names = ['a.js', 'sub dir/b $(touch PWNED).js', '-c.js'];

    const pass = runScript(wsl, root, root + '/stand-in-pass', names);
    assert.equal(pass.status, 0, pass.stderr);
    assert.deepEqual(
      fs.readFileSync(path.join(folder, 'received.txt'), 'utf8').trim().split('\n'),
      ['scan', '--quiet', '--error', '--disable-nosem', '--metrics=off', '--config', 'p/test-ruleset', '--', ...names.map((name) => './' + name)],
      'every file must reach the scanner, each prefixed with ./',
    );
    assert.equal(fs.existsSync(path.join(folder, 'PWNED')), false, 'a file name must never run');

    assert.equal(runScript(wsl, root, root + '/stand-in-findings', names).status, 1, 'findings must pass through');
    assert.equal(runScript(wsl, root + '/no-such-folder', root + '/stand-in-pass', names).status, 90, 'a failed cd must stop the script');
    assert.equal(runScript(wsl, root, root + '/no-such-program', names).status, 91, 'a missing scanner must stop the script');
    assert.equal(runScript(wsl, root, root + '/stand-in-pass', []).status, 92, 'an empty list must not pass');
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});

test('missing or invalid settings block without starting a process', () => {
  const invalid = [
    null, [], {}, { ...config, wslDistro: '' }, { ...config, executable: 5 }, { ...config, ruleset: ' ' },
    { ...config, timeoutSeconds: 0 }, { ...config, timeoutSeconds: '300' }, { ...config, timeoutSeconds: 1.5 },
    { ...config, timeoutSeconds: 99999 },
  ];
  for (const raw of invalid) {
    assert.equal(validateConfig(raw), null, 'must reject ' + JSON.stringify(raw));
    const fake = fakeSpawn({ status: 0 });
    const original = console.error;
    console.error = () => {};
    try {
      assert.equal(run(['a.js'], raw, { spawn: fake.spawn, cwd: 'D:\\repo', wsl: WSL }), 2);
    } finally {
      console.error = original;
    }
    assert.equal(fake.calls.length, 0);
  }
  assert.deepEqual(validateConfig({ ...config, extra: 'ignored' }), config);
  assert.equal(loadConfig(path.join(os.tmpdir(), 'no-such-precommit-settings.json')), null);
  assert.notEqual(loadConfig(), null, 'the tracked settings file must be valid');
});

test('hosted CI ignores inline suppression comments, like the local gate', () => {
  const workflow = fs.readFileSync(path.join(__dirname, '..', '..', '.github', 'workflows', 'ci-security.yml'), 'utf8');
  assert.match(workflow, /semgrep scan\s+--error --disable-nosem/);
});
