"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { BoundedTtlCache } = require("../services/bounded-ttl-cache");

test("cache expires entries using the injected clock", () => {
    let now = 100;
    const cache = new BoundedTtlCache({ maxEntries: 3, defaultTtlMs: 50, now: () => now });

    cache.set("product-list", ["a", "b"]);
    assert.deepEqual(cache.get("product-list"), ["a", "b"]);

    now = 150;
    assert.equal(cache.get("product-list"), null);
    assert.equal(cache.size, 0);
});

test("cache evicts the least recently used entry at its capacity", () => {
    const cache = new BoundedTtlCache({ maxEntries: 2, defaultTtlMs: 1000, now: () => 1 });

    cache.set("first", 1).set("second", 2);
    assert.equal(cache.get("first"), 1); // first becomes most recently used
    cache.set("third", 3);

    assert.equal(cache.get("first"), 1);
    assert.equal(cache.get("second"), null);
    assert.equal(cache.get("third"), 3);
    assert.equal(cache.size, 2);
});

test("setting an existing key refreshes its value and recency", () => {
    const cache = new BoundedTtlCache({ maxEntries: 2, now: () => 10 });

    cache.set("a", "old").set("b", "keep").set("a", "new");
    cache.set("c", "new-entry");

    assert.equal(cache.get("a"), "new");
    assert.equal(cache.get("b"), null);
    assert.equal(cache.get("c"), "new-entry");
});

test("clear and delete remove entries without affecting other keys", () => {
    const cache = new BoundedTtlCache({ maxEntries: 3, now: () => 10 });

    cache.set("a", 1).set("b", 2);
    assert.equal(cache.delete("a"), true);
    assert.equal(cache.delete("missing"), false);
    assert.equal(cache.get("a"), null);
    assert.equal(cache.get("b"), 2);

    cache.clear();
    assert.equal(cache.size, 0);
});

test("cache rejects unsafe capacity and expiry settings", () => {
    assert.throws(() => new BoundedTtlCache({ maxEntries: 0 }), /maxEntries/);
    assert.throws(() => new BoundedTtlCache({ defaultTtlMs: 0 }), /defaultTtlMs/);

    const cache = new BoundedTtlCache({ now: () => 0 });
    assert.throws(() => cache.set("key", "value", 0), /ttlMs/);
});
