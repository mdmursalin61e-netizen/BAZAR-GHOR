"use strict";

/*
 * BAZAR GHOR ADVANCED PRODUCT SEARCH ENGINE
 *
 * Frontend filtering engine.
 * Supply real products from the backend API.
 */

window.BazarGhorSearch = (() => {

    function normalize(value) {
        return String(value ?? "")
            .toLowerCase()
            .normalize("NFKC")
            .trim();
    }

    function search(products, filters = {}) {

        let results = [...products];

        const query = normalize(filters.query);

        if (query) {
            results = results.filter(product => {

                const searchable = [
                    product.name,
                    product.description,
                    product.category,
                    product.brand,
                    product.sku
                ].map(normalize).join(" ");

                return searchable.includes(query);
            });
        }

        if (filters.category) {
            const category = normalize(filters.category);

            results = results.filter(product =>
                normalize(product.category) === category
            );
        }

        if (filters.minPrice !== "" && filters.minPrice != null) {
            const minimum = Number(filters.minPrice);

            if (Number.isFinite(minimum)) {
                results = results.filter(product =>
                    Number(product.price) >= minimum
                );
            }
        }

        if (filters.maxPrice !== "" && filters.maxPrice != null) {
            const maximum = Number(filters.maxPrice);

            if (Number.isFinite(maximum)) {
                results = results.filter(product =>
                    Number(product.price) <= maximum
                );
            }
        }

        if (filters.stock === "available") {
            results = results.filter(product =>
                Number(product.stock) > 0
            );
        }

        if (filters.stock === "unavailable") {
            results = results.filter(product =>
                Number(product.stock) <= 0
            );
        }

        switch (filters.sort) {

            case "price-low":
                results.sort((a, b) =>
                    Number(a.price) - Number(b.price)
                );
                break;

            case "price-high":
                results.sort((a, b) =>
                    Number(b.price) - Number(a.price)
                );
                break;

            case "name-asc":
                results.sort((a, b) =>
                    normalize(a.name).localeCompare(normalize(b.name))
                );
                break;

            case "newest":
                results.sort((a, b) =>
                    new Date(b.createdAt || 0) -
                    new Date(a.createdAt || 0)
                );
                break;
        }

        return results;
    }

    function getCategories(products) {
        return [...new Set(
            products
                .map(product => String(product.category || "").trim())
                .filter(Boolean)
        )].sort((a, b) => a.localeCompare(b));
    }

    function suggestions(products, query, limit = 6) {
        const term = normalize(query);

        if (!term) return [];

        const matches = products.filter(product =>
            normalize(product.name).includes(term)
        );

        return matches.slice(0, Math.max(0, limit));
    }

    function clearFilters() {
        return {
            query: "",
            category: "",
            minPrice: "",
            maxPrice: "",
            stock: "all",
            sort: "newest"
        };
    }

    return Object.freeze({
        search,
        getCategories,
        suggestions,
        clearFilters
    });

})();