(function (root, factory) {
    const api = factory();
    if (typeof module === "object" && module.exports) {
        module.exports = api;
    } else {
        root.BazarGhorOrderAgain = api;
    }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
    "use strict";

    function safeId(value) {
        const id = String(value ?? "").trim();
        return /^[1-9][0-9]{0,18}$/.test(id) ? id : "";
    }

    function safeQuantity(value) {
        const number = Number(value);
        return Number.isSafeInteger(number) && number > 0 ? number : 0;
    }

    /**
     * Build a fresh-cart add plan from a customer's own historical order items.
     * Current catalogue availability and current stock are authoritative.
     * Historical price, image, title and stock values are deliberately ignored.
     */
    function buildReorderPlan(orderItems, products, cartItems) {
        const result = { items: [], skipped: [] };
        if (!Array.isArray(orderItems) || !Array.isArray(products)) return result;

        const productById = new Map();
        for (const product of products) {
            const id = safeId(product?.id);
            if (id) productById.set(id, product);
        }

        const currentCartQty = new Map();
        if (Array.isArray(cartItems)) {
            for (const line of cartItems) {
                const id = safeId(line?.id);
                const qty = safeQuantity(line?.qty);
                if (id && qty) currentCartQty.set(id, (currentCartQty.get(id) || 0) + qty);
            }
        }

        const requestedQty = new Map();
        for (const line of orderItems) {
            const id = safeId(line?.product_id);
            const qty = safeQuantity(line?.quantity);
            if (!id || !qty) continue;
            requestedQty.set(id, (requestedQty.get(id) || 0) + qty);
        }

        for (const [id, quantity] of requestedQty) {
            const product = productById.get(id);
            if (!product) {
                result.skipped.push({ id, quantity, reason: "unavailable" });
                continue;
            }

            const stock = Number(product.stock_quantity ?? product.stock);
            if (!Number.isSafeInteger(stock) || stock <= 0) {
                result.skipped.push({ id, quantity, reason: "out_of_stock" });
                continue;
            }

            const alreadyInCart = currentCartQty.get(id) || 0;
            const remaining = Math.max(0, stock - alreadyInCart);
            const addQty = Math.min(quantity, remaining);

            if (addQty > 0) result.items.push({ id, qty: addQty });
            if (addQty < quantity) {
                result.skipped.push({
                    id,
                    quantity: quantity - addQty,
                    reason: remaining === 0 ? "cart_limit" : "stock_limit"
                });
            }
        }

        return result;
    }

    return Object.freeze({ buildReorderPlan });
});
