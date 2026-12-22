import { DurableObject } from 'cloudflare:workers';
import settings from '../config/assistant.config.json' with { type: 'json' };
import { Ledger, visitorNetwork } from './ledger.js';

/** One instance holds the counters for the whole service, so limits are exact. */
export class BudgetObject extends DurableObject {
  /** @param {any} ctx @param {any} env */
  constructor(ctx, env) {
    super(ctx, env);
    this.ledger = new Ledger(ctx.storage.sql, settings.budget, settings.limits.totalTimeoutMs * 2);
  }

  /** @param {string} address @param {number} microUsd */
  async reserve(address, microUsd) {
    const salt = this.ledger.dailySalt(Date.now());
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}|${visitorNetwork(address)}`));
    const visitor = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
    return this.ledger.reserve(visitor, microUsd, Date.now());
  }

  /** @param {number} id @param {number} microUsd @param {boolean | null} providerDown null when this question says nothing about the provider */
  async settle(id, microUsd, providerDown) {
    this.ledger.settle(id, microUsd);
    if (providerDown !== null) this.ledger.recordProvider(providerDown, Date.now());
    return this.ledger.today(Date.now());
  }
}
