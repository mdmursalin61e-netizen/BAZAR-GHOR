"use strict";

/**
 * Small process-local LRU cache with per-entry expiry.
 *
 * This cache is intentionally bounded: it is suitable for short-lived public
 * response data, not sessions, payment state, inventory, or other durable data.
 */
class BoundedTtlCache {
    constructor({ maxEntries = 500, defaultTtlMs = 15_000, now = Date.now } = {}) {
        if (!Number.isSafeInteger(maxEntries) || maxEntries < 1) {
            throw new TypeError("maxEntries must be a positive safe integer.");
        }
        if (!Number.isFinite(defaultTtlMs) || defaultTtlMs <= 0) {
            throw new TypeError("defaultTtlMs must be a positive number.");
        }
        if (typeof now !== "function") {
            throw new TypeError("now must be a function.");
        }

        this.maxEntries = maxEntries;
        this.defaultTtlMs = defaultTtlMs;
        this.now = now;
        this.entries = new Map();
    }

    get(key) {
        const entry = this.entries.get(key);
        if (!entry) return null;

        if (this.now() >= entry.expiresAt) {
            this.entries.delete(key);
            return null;
        }

        // Reinsert to move the entry to the most-recently-used end.
        this.entries.delete(key);
        this.entries.set(key, entry);
        return entry.data;
    }

    set(key, data, ttlMs = this.defaultTtlMs) {
        if (!Number.isFinite(ttlMs) || ttlMs <= 0) {
            throw new TypeError("ttlMs must be a positive number.");
        }

        this.entries.delete(key);
        this.entries.set(key, {
            data,
            expiresAt: this.now() + ttlMs
        });

        this.pruneExpired();
        while (this.entries.size > this.maxEntries) {
            const oldestKey = this.entries.keys().next().value;
            this.entries.delete(oldestKey);
        }
        return this;
    }

    delete(key) {
        return this.entries.delete(key);
    }

    clear() {
        this.entries.clear();
    }

    pruneExpired() {
        const currentTime = this.now();
        for (const [key, entry] of this.entries) {
            if (currentTime >= entry.expiresAt) {
                this.entries.delete(key);
            }
        }
    }

    get size() {
        return this.entries.size;
    }
}

module.exports = { BoundedTtlCache };
