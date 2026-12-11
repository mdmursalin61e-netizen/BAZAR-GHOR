"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const personalization = require("../../assets/personalization");

function createStorage() {
    const values = new Map();
    return {
        getItem(key) { return values.has(key) ? values.get(key) : null; },
        setItem(key, value) { values.set(key, String(value)); },
        removeItem(key) { values.delete(key); }
    };
}

const products = [
    { id: 1, name: "Rice", category: "Grocery", stock_quantity: 5 },
    { id: 2, name: "Lentils", category: "Grocery", stock_quantity: 3 },
    { id: 3, name: "Shirt", category: "Fashion", stock_quantity: 8 },
    { id: 4, name: "Rice OOS", category: "Grocery", stock_quantity: 0 }
];

test("view tracking stores only bounded product IDs and timestamps", () => {
    const storage = createStorage();
    assert.equal(personalization.trackProductView(1, { enabled: false, storage, now: 100 }), false);
    assert.equal(personalization.trackProductView(1, { enabled: true, storage, now: 100 }), true);
    assert.deepEqual(personalization.readHistory({ storage, now: 100 }), [{ id: "1", viewedAt: 100 }]);
});

test("repeated views move the item to the top without duplicate records", () => {
    const storage = createStorage();
    personalization.trackProductView(1, { enabled: true, storage, now: 100 });
    personalization.trackProductView(2, { enabled: true, storage, now: 200 });
    personalization.trackProductView(1, { enabled: true, storage, now: 300 });
    assert.deepEqual(personalization.readHistory({ storage, now: 300 }), [
        { id: "1", viewedAt: 300 },
        { id: "2", viewedAt: 200 }
    ]);
});

test("tracking does not write after the customer opts out", () => {
    const storage = createStorage();
    personalization.trackProductView(1, { enabled: true, storage, now: 100 });
    assert.equal(personalization.setOptOut(true, storage), true);
    assert.equal(personalization.isOptedOut(storage), true);
    assert.deepEqual(personalization.readHistory({ storage, now: 200 }), []);
    assert.equal(personalization.trackProductView(2, { enabled: true, storage, now: 300 }), false);
});

test("opt-in after opting out starts with a fresh local history", () => {
    const storage = createStorage();
    personalization.trackProductView(1, { enabled: true, storage, now: 100 });
    personalization.setOptOut(true, storage);
    personalization.setOptOut(false, storage);
    assert.equal(personalization.isOptedOut(storage), false);
    assert.deepEqual(personalization.readHistory({ storage, now: 200 }), []);
});

test("expired, future and malformed history entries are ignored", () => {
    const storage = createStorage();
    const now = personalization.MAX_AGE_MS + 1_000_000;
    storage.setItem(personalization.HISTORY_KEY, JSON.stringify([
        { id: "1", viewedAt: now - personalization.MAX_AGE_MS - 1 },
        { id: "2", viewedAt: now + 60_001 },
        { id: "bad-id", viewedAt: now },
        { id: "3", viewedAt: "invalid" }
    ]));
    assert.deepEqual(personalization.readHistory({ storage, now }), []);
});

test("recommendations use only real viewed categories and in-stock catalog products", () => {
    const storage = createStorage();
    personalization.trackProductView(1, { enabled: true, storage, now: 100 });
    const results = personalization.getRecommendations(products, { storage, now: 100 });
    assert.deepEqual(results.map(product => product.id), [2]);
    assert.equal(results.some(product => product.id === 4), false);
    assert.equal(results.some(product => product.id === 3), false);
});

test("recently viewed list resolves IDs against the current catalog only", () => {
    const storage = createStorage();
    personalization.trackProductView(999, { enabled: true, storage, now: 100 });
    personalization.trackProductView(1, { enabled: true, storage, now: 200 });
    assert.deepEqual(personalization.getRecentlyViewed(products, { storage, now: 200 }).map(p => p.id), [1]);
});

test("history is capped at twenty entries and product identifiers are validated", () => {
    const storage = createStorage();
    for (let id = 1; id <= 25; id++) {
        personalization.trackProductView(id, { enabled: true, storage, now: id * 100 });
    }
    assert.equal(personalization.readHistory({ storage, now: 2500 }).length, 20);
    assert.equal(personalization.trackProductView("../admin", { enabled: true, storage, now: 3000 }), false);
});
