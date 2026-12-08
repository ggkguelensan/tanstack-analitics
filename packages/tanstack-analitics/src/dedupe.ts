import { hashKey } from '@tanstack/query-core';
import type { AnalyticsEvent, AnalyticsEventKey } from './types';

interface DedupeEntry {
  mode: 'once' | 'value';
  valueHash?: string;
}

/**
 * Bounded event identity registry backed by `@tanstack/query-core`'s deterministic `hashKey`.
 *
 * Implements the three identity modes from the fact-driven analytics specification:
 * 1. No `key` -> always send ("every click").
 * 2. `key` without `value` -> send once per key hash ("once per visit / launch / entity").
 * 3. `key` + `value` (`Object.hasOwn(event, 'value')`) -> send only when `value` changes
 *    compared to the last reported `value` for that `key` (`A -> B -> A` sends all 3).
 *
 * Oldest keys are evicted FIFO/LRU when `maxKeys` is exceeded.
 */
export class EventIdentityRegistry {
  private readonly entries = new Map<string, DedupeEntry>();
  private readonly maxKeys: number;

  constructor(maxKeys = 1000) {
    this.maxKeys = Math.max(1, maxKeys);
  }

  get size(): number {
    return this.entries.size;
  }

  checkAndRecord(event: AnalyticsEvent): {
    allowed: boolean;
    reason?: 'deduped_once' | 'deduped_unchanged';
    keyHash?: string;
  } {
    if (event.key === undefined) {
      return { allowed: true };
    }

    const keyHash = serializeIdentityKey(event.key);
    const hasValue = Object.prototype.hasOwnProperty.call(event, 'value');
    const existing = this.entries.get(keyHash);

    if (!hasValue) {
      if (existing !== undefined) {
        // Refresh recency in LRU order
        this.entries.delete(keyHash);
        this.entries.set(keyHash, existing);
        return { allowed: false, reason: 'deduped_once', keyHash };
      }

      this.setBounded(keyHash, { mode: 'once' });
      return { allowed: true, keyHash };
    }

    const nextValueHash = hashKey([normalizeForHash(event.value)]);
    if (
      existing !== undefined &&
      existing.mode === 'value' &&
      existing.valueHash === nextValueHash
    ) {
      this.entries.delete(keyHash);
      this.entries.set(keyHash, existing);
      return { allowed: false, reason: 'deduped_unchanged', keyHash };
    }

    this.setBounded(keyHash, { mode: 'value', valueHash: nextValueHash });
    return { allowed: true, keyHash };
  }

  clear(): void {
    this.entries.clear();
  }

  private setBounded(keyHash: string, entry: DedupeEntry): void {
    if (this.entries.has(keyHash)) {
      this.entries.delete(keyHash);
    } else if (this.entries.size >= this.maxKeys) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey !== undefined) {
        this.entries.delete(oldestKey);
      }
    }
    this.entries.set(keyHash, entry);
  }
}

/**
 * Computes a deterministic string hash for an `AnalyticsEventKey` using `@tanstack/query-core`'s `hashKey`.
 * Preserves positional distinction between `undefined` and `null` inside arrays.
 */
export function serializeIdentityKey(key: AnalyticsEventKey): string {
  return hashKey(key.map(normalizeForHash));
}

const UNDEFINED_SENTINEL = '__tanstack_analitics_undefined__';

function normalizeForHash(value: unknown): unknown {
  if (value === undefined) {
    return UNDEFINED_SENTINEL;
  }
  if (Array.isArray(value)) {
    return value.map(normalizeForHash);
  }
  return value;
}
