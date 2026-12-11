"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const assistant = require("../services/shopping-assistant");

test("provider remains disabled until explicit enablement, API key and model exist", () => {
    assert.equal(assistant.getConfig({}).enabled, false);
    assert.equal(assistant.getConfig({
        SHOPPING_ASSISTANT_ENABLED: "true",
        SHOPPING_ASSISTANT_MODEL: "test-model"
    }).enabled, false);
    assert.equal(assistant.getConfig({
        SHOPPING_ASSISTANT_ENABLED: "true",
        SHOPPING_ASSISTANT_API_KEY: "secret",
        SHOPPING_ASSISTANT_MODEL: "test-model"
    }).enabled, true);
});

test("provider endpoint must be HTTPS and cannot include embedded credentials or fragments", () => {
    assert.equal(assistant.isSafeProviderUrl("https://api.example.com/v1/chat/completions"), true);
    assert.equal(assistant.isSafeProviderUrl("http://api.example.com/v1"), false);
    assert.equal(assistant.isSafeProviderUrl("https://user:pass@example.com/v1"), false);
    assert.equal(assistant.isSafeProviderUrl("https://api.example.com/v1#fragment"), false);
});

test("product context ranks matching real product records and strips markup", () => {
    const selected = assistant.selectRelevantProducts([
        { id: 1, name: "Apple", category: "Fruit", description: "<b>Fresh</b> apple", price: "45", stock_quantity: 4 },
        { id: 2, name: "Rice", category: "Grocery", description: "Premium rice", price: 80, stock_quantity: 10 }
    ], "apple price");
    assert.equal(selected.length, 1);
    assert.equal(selected[0].id, "1");
    assert.equal(selected[0].description, "Fresh apple");
    assert.equal(selected[0].stock_quantity, 4);
});

test("specific unmatched questions do not receive unrelated products", () => {
    const selected = assistant.selectRelevantProducts([
        { id: 1, name: "Apple", category: "Fruit", price: 45, stock_quantity: 4 }
    ], "wireless headphones");
    assert.deepEqual(selected, []);
});

test("generic discovery questions receive a bounded sample of actual products", () => {
    assert.deepEqual(assistant.tokenize("পণ্য দেখাও"), []);
    assert.deepEqual(assistant.tokenize("what products do you have?"), []);
    const products = Array.from({ length: 20 }, (_, i) => ({
        id: i + 1, name: "Product " + (i + 1), category: "General",
        price: 10, stock_quantity: 1
    }));
    assert.equal(assistant.selectRelevantProducts(products, "পণ্য দেখাও").length, 12);
    assert.equal(assistant.selectRelevantProducts(products, "what products do you have?").length, 12);
});

test("order summaries are restricted to non-identifying own-order fields", () => {
    const rows = assistant.sanitizeOrders([{
        order_number: "BG-100",
        status: "processing",
        payment_status: "paid",
        delivery_status: "shipped",
        created_at: "2026-12-11",
        phone: "01700000000",
        address: "private address",
        items: [{ product_name: "Rice", quantity: 2, unit_price: 80 }]
    }]);
    assert.deepEqual(rows[0], {
        order_number: "BG-100",
        status: "processing",
        payment_status: "paid",
        delivery_status: "shipped",
        created_at: "2026-12-11",
        items: [{ product_name: "Rice", quantity: 2 }]
    });
});

test("answer sends only bounded context to an OpenAI-compatible provider", async () => {
    let request;
    const fetchImpl = async (url, options) => {
        request = { url, options };
        return {
            ok: true,
            json: async () => ({ choices: [{ message: { content: "আপনার পণ্যটি পাওয়া যাচ্ছে।" } }] })
        };
    };
    const service = assistant.createShoppingAssistant({
        env: {
            SHOPPING_ASSISTANT_ENABLED: "true",
            SHOPPING_ASSISTANT_API_KEY: "test-secret",
            SHOPPING_ASSISTANT_MODEL: "test-model",
            SHOPPING_ASSISTANT_API_URL: "https://api.example.com/v1/chat/completions"
        },
        fetchImpl
    });
    const result = await service.answer({
        question: "Apple আছে?",
        products: [{ id: 1, name: "Apple", price: 45, stock_quantity: 4 }],
        orders: [{ order_number: "BG-100", phone: "01700000000", items: [] }],
        policyText: "Published store policy."
    });
    assert.equal(result, "আপনার পণ্যটি পাওয়া যাচ্ছে।");
    assert.equal(request.url, "https://api.example.com/v1/chat/completions");
    assert.equal(request.options.headers.Authorization, "Bearer test-secret");
    const body = JSON.parse(request.options.body);
    assert.equal(body.model, "test-model");
    assert.match(body.messages[1].content, /BG-100/);
    assert.doesNotMatch(body.messages[1].content, /01700000000/);
});

test("unconfigured provider is not called", async () => {
    let called = false;
    const service = assistant.createShoppingAssistant({
        env: {},
        fetchImpl: async () => { called = true; }
    });
    assert.equal(service.isConfigured(), false);
    await assert.rejects(
        service.answer({ question: "Hello" }),
        error => error.code === "NOT_CONFIGURED"
    );
    assert.equal(called, false);
});

test("provider failures return controlled errors without leaking response bodies", async () => {
    const service = assistant.createShoppingAssistant({
        env: {
            SHOPPING_ASSISTANT_ENABLED: "true",
            SHOPPING_ASSISTANT_API_KEY: "test-secret",
            SHOPPING_ASSISTANT_MODEL: "test-model"
        },
        fetchImpl: async () => ({ ok: false, status: 500, text: async () => "secret provider error" })
    });
    await assert.rejects(
        service.answer({ question: "Hello" }),
        error => error.code === "PROVIDER_RESPONSE_FAILED" && !error.message.includes("secret")
    );
});

test("question length is validated before provider invocation", async () => {
    let called = false;
    const service = assistant.createShoppingAssistant({
        env: {
            SHOPPING_ASSISTANT_ENABLED: "true",
            SHOPPING_ASSISTANT_API_KEY: "test-secret",
            SHOPPING_ASSISTANT_MODEL: "test-model"
        },
        fetchImpl: async () => { called = true; }
    });
    await assert.rejects(
        service.answer({ question: "x".repeat(1001) }),
        error => error.code === "INVALID_QUESTION"
    );
    assert.equal(called, false);
});
