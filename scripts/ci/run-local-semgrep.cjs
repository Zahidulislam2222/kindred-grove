'use strict';

// Local pre-commit Semgrep gate (Windows host, Semgrep installed in WSL).
//
// Fails closed: only Semgrep exit 0 lets a commit through. Findings, a missing
// WSL distribution or Semgrep, a path-conversion failure, a timeout or any other
// exit code block the commit, because an unavailable scanner is an unverified
// gate, not a pass.
//
// Inline "nosemgrep" comments are ignored (--disable-nosem): a finding is fixed,
// not silenced.
//
// File names never pass through a shell. WSL is started with --exec (no default
// shell), the bash script below is a fixed string, and the repository root and
// settings are positional arguments. File names travel on stdin, NUL-separated,
// so quotes, $(...), backticks or newlines in a name are only ever data.
// Settings are owned by scripts/config/precommit.json.

const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const CONFIG_PATH = path.join(__dirname, '..', 'config', 'precommit.json');
const EXIT_PASS = 0;
const EXIT_FINDINGS = 1;
const EXIT_BLOCKED = 2;
const PATH_LOOKUP_TIMEOUT_MS = 30_000;
const KILL_GRACE_SECONDS = 10;
const SPAWN_MARGIN_SECONDS = 5;

// Fixed script. $1 = repository root (WSL path), $2 = Semgrep executable,
// $3 = ruleset, $4 = timeout in seconds. Reads NUL-separated relative paths on stdin.
const BASH_SCRIPT = [
  'set -u',
  'cd -- "$1" || exit 90',
  'exe="${2/#\\$HOME/$HOME}"',
  '[ -x "$exe" ] || { echo "semgrep executable not found or not executable" >&2; exit 91; }',
  'PATH="$(dirname -- "$exe"):$PATH"; export PATH',
  'mapfile -d "" -t files',
  '[ "${#files[@]}" -gt 0 ] || exit 92',
  'targets=()',
  'for f in "${files[@]}"; do targets+=("./$f"); done',
  `exec timeout --kill-after=${KILL_GRACE_SECONDS} "$4" "$exe" scan --quiet --error --disable-nosem --metrics=off --config "$3" -- "\${targets[@]}"`,
].join('\n');

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim() !== '' && !value.includes('\0');
}

// Returns the validated settings, or null when the settings cannot be trusted.
function validateConfig(raw) {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const { wslDistro, executable, ruleset, timeoutSeconds } = raw;
  if (!isNonEmptyString(wslDistro) || !isNonEmptyString(executable) || !isNonEmptyString(ruleset)) return null;
  if (!Number.isInteger(timeoutSeconds) || timeoutSeconds < 1 || timeoutSeconds > 3600) return null;
  return { wslDistro, executable, ruleset, timeoutSeconds };
}

function loadConfig(file = CONFIG_PATH) {
  try {
    return validateConfig(JSON.parse(fs.readFileSync(file, 'utf8')).semgrep);
  } catch {
    return null;
  }
}

// Turns each name into a forward-slash path relative to `cwd`.
// Returns null when a name is unusable or points outside `cwd`.
function toRelativeNames(files, cwd) {
  const names = [];
  for (const file of files) {
    const text = String(file);
    if (text === '' || text.includes('\0')) return null;
    const relative = path.win32.isAbsolute(text) ? path.win32.relative(cwd, text) : text;
    if (relative === '' || path.win32.isAbsolute(relative)) return null;
    const normalised = relative.replace(/\\/g, '/');
    if (normalised.split('/').includes('..')) return null;
    names.push(normalised);
  }
  return names;
}

// Absolute path to wsl.exe inside the Windows system folder. A bare "wsl" would be
// looked up in the current folder first, so a repository could supply its own.
function findWsl(env = process.env, exists = fs.existsSync) {
  const systemRoot = env.SystemRoot;
  if (typeof systemRoot !== 'string' || !path.win32.isAbsolute(systemRoot)) return null;
  for (const folder of ['System32', 'Sysnative']) {
    const candidate = path.win32.join(systemRoot, folder, 'wsl.exe');
    if (exists(candidate)) return candidate;
  }
  return null;
}

function buildInvocation(names, config, root, wsl) {
  return {
    command: wsl,
    args: ['-d', config.wslDistro, '--exec', 'bash', '-c', BASH_SCRIPT, 'semgrep-gate',
      root, config.executable, config.ruleset, String(config.timeoutSeconds)],
    input: names.join('\0') + '\0',
  };
}

function block(message) {
  console.error(`semgrep gate: ${message}; commit blocked.`);
  return EXIT_BLOCKED;
}

// Process options never enable a shell: both WSL calls receive an argument array.
function pathLookupOptions() {
  return { encoding: 'utf8', timeout: PATH_LOOKUP_TIMEOUT_MS };
}

function scanOptions(input, config) {
  return {
    input,
    stdio: ['pipe', 'inherit', 'inherit'],
    timeout: (config.timeoutSeconds + KILL_GRACE_SECONDS + SPAWN_MARGIN_SECONDS) * 1000,
  };
}

function wslRoot(cwd, config, spawn, wsl) {
  const result = spawn(wsl, ['-d', config.wslDistro, '--exec', 'wslpath', '-a', cwd.replace(/\\/g, '/')], pathLookupOptions());
  if (result.error || result.status !== 0) return null;
  const converted = String(result.stdout || '').replace(/\0/g, '').trim();
  return converted.startsWith('/') ? converted : null;
}

// `spawn`, `cwd` and `wsl` are parameters so the exit-code mapping can be tested without WSL.
function run(files, rawConfig = loadConfig(), { spawn = spawnSync, cwd = process.cwd(), wsl = findWsl() } = {}) {
  if (files.length === 0) return EXIT_PASS;
  const config = validateConfig(rawConfig);
  if (!config) return block(`settings are missing or invalid (${CONFIG_PATH})`);
  if (!wsl) return block('wsl.exe was not found in the Windows system folder');
  const names = toRelativeNames(files, cwd);
  if (!names) return block('a file name is empty or outside the repository (run from the repository root)');
  const root = wslRoot(cwd, config, spawn, wsl);
  if (!root) return block(`could not reach WSL distribution "${config.wslDistro}" or convert the repository path`);

  const { command, args, input } = buildInvocation(names, config, root, wsl);
  const result = spawn(command, args, scanOptions(input, config));
  if (result.error) return block(`Semgrep could not be run (${result.error.code || result.error.message})`);
  if (result.status === EXIT_PASS) return EXIT_PASS;
  if (result.status === EXIT_FINDINGS) return block('Semgrep reported findings');
  return block(`Semgrep did not complete (exit ${result.status === null ? 'signal ' + result.signal : result.status})`);
}

module.exports = { buildInvocation, findWsl, loadConfig, run, toRelativeNames, validateConfig, BASH_SCRIPT };

if (require.main === module) process.exit(run(process.argv.slice(2)));
