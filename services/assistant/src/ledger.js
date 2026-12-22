// Budget rules over a small SQL store. Kept separate from the Durable Object
// so the rules can be tested against a real SQLite engine.
/** @typedef {typeof import('../config/assistant.config.json').budget} Budget */
/** @typedef {{ exec: (sql: string, ...values: any[]) => Iterable<any> }} Sql */
/** @typedef {{ ok: true, id: number } | { ok: false, code: 'visitor_limit' | 'busy' | 'daily_budget' | 'provider_down', retryAfterSeconds: number }} Reservation */

const DAY_MS = 86_400_000;

export class Ledger {
  /** @param {Sql} sql @param {Budget} budget @param {number} staleMs */
  constructor(sql, budget, staleMs) {
    this.sql = sql;
    this.budget = budget;
    this.staleMs = staleMs;
    this.#run('CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
    this.#run('CREATE TABLE IF NOT EXISTS usage (day INTEGER PRIMARY KEY, requests INTEGER NOT NULL, micro_usd INTEGER NOT NULL)');
    this.#run('CREATE TABLE IF NOT EXISTS holds (id INTEGER PRIMARY KEY AUTOINCREMENT, day INTEGER NOT NULL, micro_usd INTEGER NOT NULL, created INTEGER NOT NULL)');
    this.#run('CREATE TABLE IF NOT EXISTS visits (hold INTEGER PRIMARY KEY, visitor TEXT NOT NULL, micro_usd INTEGER NOT NULL, created INTEGER NOT NULL)');
    this.#run('CREATE INDEX IF NOT EXISTS visits_by_visitor ON visits (visitor, created)');
  }

  /** @param {string} statement @param {...any} values @returns {any[]} */
  #run(statement, ...values) {
    return [...this.sql.exec(statement, ...values)];
  }

  /**
   * A random value that changes every day. Visitor addresses are hashed with it
   * and yesterday's value and rows are deleted, so counts cannot be linked across days.
   * @param {number} now
   */
  dailySalt(now) {
    const day = Math.floor(now / DAY_MS);
    const row = this.#run('SELECT value FROM meta WHERE key = ?', 'salt')[0];
    if (row?.value.startsWith(`${day}:`)) return row.value;
    const salt = `${day}:${crypto.randomUUID()}${crypto.randomUUID()}`;
    this.#run('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', 'salt', salt);
    this.#run('DELETE FROM visits');
    return salt;
  }

  /** @param {string} visitor @param {number} microUsd @param {number} now @returns {Reservation} */
  reserve(visitor, microUsd, now) {
    const { budget } = this;
    const day = Math.floor(now / DAY_MS);
    const untilTomorrow = Math.ceil(((day + 1) * DAY_MS - now) / 1000);
    // A hold that was never settled (crash, lost connection) is counted as spent.
    this.#run('INSERT OR IGNORE INTO usage (day, requests, micro_usd) VALUES (?, 0, 0)', day);
    for (const hold of this.#run('SELECT id, day, micro_usd FROM holds WHERE created <= ?', now - this.staleMs)) this.settle(hold.id, hold.micro_usd);

    const recent = this.#run('SELECT COUNT(*) AS n, MIN(created) AS oldest FROM visits WHERE visitor = ? AND created > ?', visitor, now - budget.visitorWindowMs)[0];
    if (recent.n >= budget.visitorRequestsPerWindow) {
      return { ok: false, code: 'visitor_limit', retryAfterSeconds: Math.max(1, Math.ceil((recent.oldest + budget.visitorWindowMs - now) / 1000)) };
    }
    // One visitor may use only part of the day's money, whatever the questions cost.
    const own = this.#run('SELECT COUNT(*) AS n, COALESCE(SUM(micro_usd), 0) AS micro_usd FROM visits WHERE visitor = ?', visitor)[0];
    if (own.n >= budget.visitorRequestsPerDay || own.micro_usd + microUsd > budget.visitorDailyUsd * 1_000_000) {
      return { ok: false, code: 'visitor_limit', retryAfterSeconds: untilTomorrow };
    }
    const used = this.#run('SELECT requests, micro_usd FROM usage WHERE day = ?', day)[0];
    const held = this.#run('SELECT COUNT(*) AS n, COALESCE(SUM(micro_usd), 0) AS micro_usd FROM holds')[0];
    const cap = budget.dailyUsd * 1_000_000;
    if (used.requests >= budget.dailyRequests || used.micro_usd + microUsd > cap) {
      return { ok: false, code: 'daily_budget', retryAfterSeconds: untilTomorrow };
    }
    const outage = this.#outage();
    if (outage.until > now) return { ok: false, code: 'provider_down', retryAfterSeconds: Math.ceil((outage.until - now) / 1000) };
    // After a pause one question tries the provider; the rest wait for its result.
    if (outage.failures >= budget.outageFailures && held.n > 0) return { ok: false, code: 'provider_down', retryAfterSeconds: 10 };
    if (held.n >= budget.maxConcurrent || used.micro_usd + held.micro_usd + microUsd > cap) {
      return { ok: false, code: 'busy', retryAfterSeconds: 10 };
    }
    this.#run('UPDATE usage SET requests = requests + 1 WHERE day = ?', day);
    const { id } = this.#run('INSERT INTO holds (day, micro_usd, created) VALUES (?, ?, ?) RETURNING id', day, microUsd, now)[0];
    this.#run('INSERT INTO visits (hold, visitor, micro_usd, created) VALUES (?, ?, ?, ?)', id, visitor, microUsd, now);
    return { ok: true, id };
  }

  /** @returns {{ failures: number, until: number }} */
  #outage() {
    const [failures, until] = (this.#run('SELECT value FROM meta WHERE key = ?', 'outage')[0]?.value ?? '0:0').split(':').map(Number);
    return { failures, until };
  }

  /**
   * Counts provider failures in a row. Each one may be billed, so after a few
   * the service pauses, twice as long each time, instead of spending the day.
   * @param {boolean} down @param {number} now
   */
  recordProvider(down, now) {
    const { outageFailures, outagePauseMs, outageMaxPauseMs } = this.budget;
    const failures = down ? this.#outage().failures + 1 : 0;
    const until = failures < outageFailures ? 0 : now + Math.min(outageMaxPauseMs, outagePauseMs * 2 ** (failures - outageFailures));
    this.#run('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', 'outage', `${failures}:${until}`);
  }

  /** Replaces a hold with the real cost. Settling twice has no effect. @param {number} id @param {number} microUsd */
  settle(id, microUsd) {
    const hold = this.#run('DELETE FROM holds WHERE id = ? RETURNING day', id)[0];
    if (!hold) return;
    const cost = Math.max(0, Math.ceil(microUsd));
    this.#run('UPDATE usage SET micro_usd = micro_usd + ? WHERE day = ?', cost, hold.day);
    this.#run('UPDATE visits SET micro_usd = ? WHERE hold = ?', cost, id);
    this.#run('DELETE FROM usage WHERE day < ?', hold.day - 35);
  }

  /** @param {number} now */
  today(now) {
    return this.#run('SELECT requests, micro_usd FROM usage WHERE day = ?', Math.floor(now / DAY_MS))[0] ?? { requests: 0, micro_usd: 0 };
  }
}

/** One household or phone usually controls a whole IPv6 /64, so count it once. @param {string} address */
export function visitorNetwork(address) {
  if (!address.includes(':')) return address;
  const [head, tail] = address.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const missing = address.includes('::') ? Math.max(0, 8 - left.length - right.length) : 0;
  return [...left, ...Array(missing).fill('0'), ...right].slice(0, 4).map((part) => part.replace(/^0+(?=.)/, '').toLowerCase()).join(':');
}
