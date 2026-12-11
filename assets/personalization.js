(function (root, factory) {
    const api = factory();
    if (typeof module === "object" && module.exports) {
        module.exports = api;
    } else {
        root.BazarGhorPersonalization = api;
    }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
    "use strict";

    const HISTORY_KEY = "bazarGhorRecentProductViewsV1";
    const OPT_OUT_KEY = "bazarGhorPersonalizationOptOutV1";
    const MAX_HISTORY_ITEMS = 20;
    const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

    function getStorage(storage) {
        if (storage) return storage;
        try {
            return typeof localStorage !== "undefined" ? localStorage : null;
        } catch {
            return null;
        }
    }

    function normalizeProductId(value) {
        const id = String(value ?? "").trim();
        return /^[1-9][0-9]{0,18}$/.test(id) ? id : "";
    }

    function readHistory(options = {}) {
        const storage = getStorage(options.storage);
        const now = Number.isFinite(options.now) ? options.now : Date.now();
        if (!storage) return [];

        try {
            const raw = storage.getItem(HISTORY_KEY);
            if (!raw) return [];
            const parsed = JSON.parse(raw);
            if (!Array.isArray(parsed)) return [];

            const seen = new Set();
            return parsed
                .filter(entry => entry && typeof entry === "object")
                .map(entry => ({
                    id: normalizeProductId(entry.id),
                    viewedAt: Number(entry.viewedAt)
                }))
                .filter(entry => {
                    if (!entry.id || !Number.isFinite(entry.viewedAt)) return false;
                    if (entry.viewedAt > now + 60_000 || now - entry.viewedAt > MAX_AGE_MS) return false;
                    if (seen.has(entry.id)) return false;
                    seen.add(entry.id);
                    return true;
                })
                .sort((a, b) => b.viewedAt - a.viewedAt)
                .slice(0, MAX_HISTORY_ITEMS);
        } catch {
            return [];
        }
    }

    function writeHistory(history, storage) {
        const target = getStorage(storage);
        if (!target) return false;
        try {
            target.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, MAX_HISTORY_ITEMS)));
            return true;
        } catch {
            return false;
        }
    }

    function isOptedOut(storage) {
        const target = getStorage(storage);
        if (!target) return false;
        try {
            return target.getItem(OPT_OUT_KEY) === "true";
        } catch {
            return false;
        }
    }

    function clearHistory(storage) {
        const target = getStorage(storage);
        if (!target) return false;
        try {
            target.removeItem(HISTORY_KEY);
            return true;
        } catch {
            return false;
        }
    }

    function setOptOut(optedOut, storage) {
        const target = getStorage(storage);
        if (!target) return false;
        try {
            target.setItem(OPT_OUT_KEY, optedOut ? "true" : "false");
            if (optedOut) clearHistory(target);
            return true;
        } catch {
            return false;
        }
    }

    function trackProductView(productId, options = {}) {
        if (options.enabled !== true) return false;
        const id = normalizeProductId(productId);
        if (!id) return false;

        const storage = getStorage(options.storage);
        if (!storage || isOptedOut(storage)) return false;

        const now = Number.isFinite(options.now) ? options.now : Date.now();
        const history = readHistory({ storage, now }).filter(entry => entry.id !== id);
        history.unshift({ id, viewedAt: now });
        return writeHistory(history, storage);
    }

    function getRecentlyViewed(products, options = {}) {
        if (!Array.isArray(products) || isOptedOut(options.storage)) return [];
        const byId = new Map(products.map(product => [normalizeProductId(product?.id), product]));
        return readHistory(options)
            .map(entry => byId.get(entry.id))
            .filter(Boolean)
            .slice(0, Math.max(0, Math.min(20, Number(options.limit) || 8)));
    }

    function getRecommendations(products, options = {}) {
        if (!Array.isArray(products) || isOptedOut(options.storage)) return [];
        const history = readHistory(options);
        if (!history.length) return [];

        const byId = new Map(products.map(product => [normalizeProductId(product?.id), product]));
        const categoryWeights = new Map();
        const viewedIds = new Set(history.map(entry => entry.id));

        history.forEach((entry, index) => {
            const product = byId.get(entry.id);
            const category = String(product?.category || "").trim().toLocaleLowerCase();
            if (!category) return;
            categoryWeights.set(category, (categoryWeights.get(category) || 0) + (history.length - index));
        });

        if (!categoryWeights.size) return [];

        const ranked = products
            .filter(product => {
                const id = normalizeProductId(product?.id);
                const category = String(product?.category || "").trim().toLocaleLowerCase();
                const stock = Number(product?.stock_quantity ?? product?.stock ?? 0);
                return id && !viewedIds.has(id) && categoryWeights.has(category) && stock > 0;
            })
            .map(product => {
                const category = String(product.category || "").trim().toLocaleLowerCase();
                return { product, weight: categoryWeights.get(category) || 0 };
            })
            .sort((a, b) => b.weight - a.weight || Number(b.product.id) - Number(a.product.id));

        return ranked
            .slice(0, Math.max(0, Math.min(12, Number(options.limit) || 6)))
            .map(item => item.product);
    }

    return Object.freeze({
        HISTORY_KEY,
        OPT_OUT_KEY,
        MAX_HISTORY_ITEMS,
        MAX_AGE_MS,
        normalizeProductId,
        readHistory,
        isOptedOut,
        setOptOut,
        clearHistory,
        trackProductView,
        getRecentlyViewed,
        getRecommendations
    });
});
