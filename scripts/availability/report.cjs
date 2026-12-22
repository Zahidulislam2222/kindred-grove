'use strict';

// Turns recorded observations into availability, coverage and error-budget
// figures. A missing observation is unknown: it is never counted as good.
// Usage: node scripts/availability/report.cjs [observations.ndjson ...] [--assistant worker-logs.ndjson]

const fs = require('node:fs');
const path = require('node:path');
const { loadConfig } = require('./probe.cjs');

const HOUR = 3_600_000;
const round = (value, digits = 4) => (value === null ? null : Number(value.toFixed(digits)));

/** @param {{ at: string, indicator: string, good: boolean, category: string }[]} observations @param {number} now */
function reportAvailability(observations, config, now) {
  const slot = config.intervalMinutes * 60_000;
  const inWindow = (name, hours) => {
    // One result per scheduled slot, so extra manual runs cannot hide a gap.
    // Within a slot a failure outranks a success.
    const slots = new Map();
    for (const item of observations) {
      const time = Date.parse(item.at);
      if (item.indicator !== name || !Number.isFinite(time) || typeof item.good !== 'boolean' || time > now || time <= now - hours * HOUR) continue;
      const key = Math.floor((now - time) / slot);
      if (!slots.has(key) || !item.good) slots.set(key, item);
    }
    const seen = [...slots.values()];
    const expected = Math.round((hours * HOUR) / slot);
    const bad = seen.filter((item) => !item.good);
    return { expected, observed: seen.length, bad: bad.length, coverage: seen.length / expected, sli: seen.length ? 1 - bad.length / seen.length : null, failures: bad };
  };
  const allowed = 1 - config.target;
  const indicators = Object.keys(config.indicators).map((name) => {
    const window = inWindow(name, config.windowDays * 24);
    const measured = window.coverage >= config.coverageFloor;
    const spent = window.sli === null ? null : window.bad / (window.expected * allowed);
    const alerts = config.alerts.filter((alert) => alert.windowsHours.every((hours) => {
      const part = inWindow(name, hours);
      return part.observed >= alert.minimumObservations && (1 - part.sli) / allowed > alert.burn;
    }));
    const categories = {};
    for (const item of window.failures) categories[item.category] = (categories[item.category] || 0) + 1;
    return {
      indicator: name,
      meaning: config.indicators[name].meaning,
      // Without enough observations the honest answer is "unknown", good or bad.
      state: !measured ? 'unknown' : window.sli >= config.target ? 'met' : 'missed',
      observedRatio: round(window.sli),
      observations: window.observed,
      expected: window.expected,
      missing: window.expected - window.observed,
      coverage: round(window.coverage),
      budgetSpent: round(spent),
      failures: categories,
      alerts: alerts.map(({ name: alert, action }) => ({ alert, action })),
      response: config.budgetResponses.find((entry) => spent !== null && spent >= entry.spent)?.action ?? null,
    };
  });
  return {
    label: 'OBSERVED_NOT_AN_SLA',
    windowDays: config.windowDays,
    target: config.target,
    // A time allowance for a continuous measurement, not a count of failed checks.
    allowedUnavailableMinutes: round(config.windowDays * 24 * 60 * allowed, 1),
    indicators,
  };
}

const percentile = (values, fraction) => (values.length ? [...values].sort((a, b) => a - b)[Math.max(0, Math.ceil(values.length * fraction) - 1)] : null);

/** @param {any[]} entries the assistant Worker's own log lines */
function reportAssistant(entries, config) {
  const chats = entries.filter((entry) => entry?.event === 'chat');
  const asked = chats.filter((entry) => typeof entry.steps === 'number' && entry.outcome !== 'cancelled');
  // Turned away by the service itself. One visitor's own limit and a deliberate switch-off are not failures.
  const turnedAway = chats.filter((entry) => entry.outcome === 'unavailable' && entry.steps === undefined && entry.reason !== 'switched_off');
  // A service with a broken configuration answers nobody and logs only that.
  turnedAway.push(...entries.filter((entry) => entry?.event === 'config' && entry.outcome === 'invalid').map(() => ({ reason: 'invalid_configuration' })));
  const total = asked.length + turnedAway.length;
  const originRefused = chats.filter((entry) => entry.outcome === 'origin_refused').length;
  const share = (list, of) => (of ? round(list.length / of) : null);
  const limits = config.assistant;
  const figures = {
    questions: total,
    answeredShare: share(asked.filter((entry) => entry.outcome === 'answered'), total),
    p95FirstTextMs: percentile(asked.map((entry) => entry.firstTextMs).filter(Number.isFinite), 0.95),
    lookupErrorShare: share(asked.filter((entry) => entry.toolErrors > 0), asked.length),
    // Sentences removed by the safety filter. Not a measure of wrong answers: that needs the evaluation.
    filteredReplyShare: share(asked.filter((entry) => entry.flags?.some((/** @type {string} */ flag) => flag.endsWith('_removed'))), asked.length),
    turnedAway: turnedAway.reduce((counts, { reason = 'unknown' }) => ({ ...counts, [reason]: (counts[reason] || 0) + 1 }), {}),
    // Other websites, or the shop's own address missing from the allowed list.
    originRefused,
    visitorLimited: chats.filter((entry) => entry.outcome === 'visitor_limit').length,
    costUsd: round(asked.reduce((sum, entry) => sum + (entry.microUsd || 0), 0) / 1e6),
  };
  // Mostly refused origins could mean the shop itself is locked out, so nothing is claimed.
  const enough = total >= limits.minimumQuestions && originRefused <= total;
  const breaches = !enough ? [] : [
    figures.answeredShare < limits.answeredFloor && 'answeredShare',
    figures.p95FirstTextMs > limits.p95FirstTextMs && 'p95FirstTextMs',
    figures.lookupErrorShare > limits.lookupErrorCeiling && 'lookupErrorShare',
    figures.filteredReplyShare > limits.filteredReplyCeiling && 'filteredReplyShare',
  ].filter(Boolean);
  return { ...figures, state: !enough ? 'unknown' : breaches.length ? 'missed' : 'met', breaches };
}

const readLines = (file) => fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean).map((line, index) => {
  try {
    return JSON.parse(line);
  } catch {
    throw new Error(`${path.basename(file)} line ${index + 1} is not JSON.`);
  }
});

function main(args) {
  const config = loadConfig();
  const at = args.indexOf('--assistant');
  const assistantFile = at >= 0 ? args[at + 1] : null;
  const files = at >= 0 ? args.filter((_value, index) => index !== at && index !== at + 1) : args;
  const folder = path.resolve(__dirname, '../..', config.dataFolder);
  const sources = files.length ? files : fs.existsSync(folder) ? fs.readdirSync(folder).filter((name) => name.endsWith('.ndjson')).map((name) => path.join(folder, name)) : [];
  const result = reportAvailability(sources.flatMap(readLines), config, Date.now());
  console.log(JSON.stringify(assistantFile ? { ...result, assistant: reportAssistant(readLines(assistantFile), config) } : result, null, 2));
}

if (require.main === module) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
module.exports = { reportAssistant, reportAvailability };
