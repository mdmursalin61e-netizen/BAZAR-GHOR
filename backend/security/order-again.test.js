"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { buildReorderPlan } = require("../../assets/order-again");

const products = [
    { id: 10, name: "Rice", stock_quantity: 10, price: 80 },
    { id: 11, name: "Oil", stock_quantity: 0, price: 150 },
    { id: 12, name: "Soap", stock_quantity: 3, price: 45 }
];

test("reorder uses current catalogue IDs and current stock, not historical prices", () => {
    const plan = buildReorderPlan(
        [{ product_id: 10, quantity: 2, unit_price: 12, product_name: "Old price" }],
        products,
        []
    );
    assert.deepEqual(plan.items, [{ id: "10", qty: 2 }]);
    assert.deepEqual(plan.skipped, []);
});

test("unavailable and out-of-stock historical products are skipped", () => {
    const plan = buildReorderPlan(
        [
            { product_id: 99, quantity: 1 },
            { product_id: 11, quantity: 2 }
        ],
        products,
        []
    );
    assert.deepEqual(plan.items, []);
    assert.deepEqual(plan.skipped, [
        { id: "99", quantity: 1, reason: "unavailable" },
        { id: "11", quantity: 2, reason: "out_of_stock" }
    ]);
});

test("reorder never adds more than remaining stock after existing cart quantity", () => {
    const plan = buildReorderPlan(
        [{ product_id: 12, quantity: 3 }],
        products,
        [{ id: 12, qty: 2 }]
    );
    assert.deepEqual(plan.items, [{ id: "12", qty: 1 }]);
    assert.deepEqual(plan.skipped, [{ id: "12", quantity: 2, reason: "stock_limit" }]);
});

test("duplicate historical order lines are combined and capped by available stock", () => {
    const plan = buildReorderPlan(
        [
            { product_id: 10, quantity: 7 },
            { product_id: 10, quantity: 6 }
        ],
        products,
        []
    );
    assert.deepEqual(plan.items, [{ id: "10", qty: 10 }]);
    assert.deepEqual(plan.skipped, [{ id: "10", quantity: 3, reason: "stock_limit" }]);
});

test("invalid product identifiers and quantities are ignored", () => {
    const plan = buildReorderPlan(
        [
            { product_id: "../admin", quantity: 3 },
            { product_id: 10, quantity: -5 },
            { product_id: 10, quantity: 2.5 },
            { product_id: 10, quantity: 1 }
        ],
        products,
        []
    );
    assert.deepEqual(plan.items, [{ id: "10", qty: 1 }]);
    assert.deepEqual(plan.skipped, []);
});

test("cart already at stock limit prevents duplicate reorder additions", () => {
    const plan = buildReorderPlan(
        [{ product_id: 10, quantity: 3 }],
        products,
        [{ id: 10, qty: 10 }]
    );
    assert.deepEqual(plan.items, []);
    assert.deepEqual(plan.skipped, [{ id: "10", quantity: 3, reason: "cart_limit" }]);
});
