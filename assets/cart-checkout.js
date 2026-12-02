"use strict";

/*
 * BAZAR GHOR CART ENGINE 2.0
 *
 * Demonstration cart using browser localStorage.
 * Does not create real orders or process payments.
 */

window.BazarGhorCart = (() => {

    const STORAGE_KEY = "bazar_ghor_cart_demo_v2";

    function readCart() {
        try {
            const data = JSON.parse(
                localStorage.getItem(STORAGE_KEY) || "[]"
            );

            return Array.isArray(data) ? data : [];
        } catch {
            return [];
        }
    }

    function saveCart(cart) {
        localStorage.setItem(
            STORAGE_KEY,
            JSON.stringify(cart)
        );

        return cart;
    }

    function normalizeProduct(product) {
        const id = String(product.id ?? "").trim();
        const name = String(product.name ?? "").trim();
        const price = Number(product.price);
        const stock = Number(product.stock);

        if (!id || !name) {
            throw new Error("Product ID and name are required.");
        }

        if (!Number.isFinite(price) || price < 0) {
            throw new Error("Invalid product price.");
        }

        if (!Number.isSafeInteger(stock) || stock < 0) {
            throw new Error("Invalid product stock.");
        }

        return {
            id,
            name,
            price,
            stock,
            image: String(product.image || "")
        };
    }

    function add(product, quantity = 1) {
        const item = normalizeProduct(product);
        const amount = Number(quantity);

        if (!Number.isSafeInteger(amount) || amount < 1) {
            throw new Error("Quantity must be a positive whole number.");
        }

        if (item.stock < 1) {
            throw new Error("This product is out of stock.");
        }

        const cart = readCart();
        const existing = cart.find(row => row.id === item.id);

        const newQuantity = existing
            ? existing.quantity + amount
            : amount;

        if (newQuantity > item.stock) {
            throw new Error("Requested quantity exceeds available stock.");
        }

        if (existing) {
            existing.quantity = newQuantity;
            existing.price = item.price;
            existing.stock = item.stock;
        } else {
            cart.push({
                ...item,
                quantity: amount
            });
        }

        saveCart(cart);
        return cart;
    }

    function remove(id) {
        return saveCart(
            readCart().filter(item => item.id !== String(id))
        );
    }

    function updateQuantity(id, quantity) {
        const amount = Number(quantity);

        if (!Number.isSafeInteger(amount) || amount < 1) {
            throw new Error("Quantity must be at least 1.");
        }

        const cart = readCart();
        const item = cart.find(row => row.id === String(id));

        if (!item) {
            throw new Error("Cart item not found.");
        }

        if (amount > item.stock) {
            throw new Error("Quantity exceeds available stock.");
        }

        item.quantity = amount;
        saveCart(cart);

        return cart;
    }

    function getAll() {
        return readCart();
    }

    function clear() {
        localStorage.removeItem(STORAGE_KEY);
        return [];
    }

    function getSubtotal() {
        return readCart().reduce(
            (total, item) => total + item.price * item.quantity,
            0
        );
    }

    function getCount() {
        return readCart().reduce(
            (total, item) => total + item.quantity,
            0
        );
    }

    function getSummary(shippingCharge = 0) {
        const subtotal = getSubtotal();
        const shipping = Math.max(0, Number(shippingCharge) || 0);

        return {
            itemCount: getCount(),
            subtotal,
            shipping,
            total: subtotal + shipping
        };
    }

    return Object.freeze({
        add,
        remove,
        updateQuantity,
        getAll,
        clear,
        getSubtotal,
        getCount,
        getSummary
    });

})();