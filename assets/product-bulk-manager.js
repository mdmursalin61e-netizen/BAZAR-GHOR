"use strict";

/*
 * BAZAR GHOR PRODUCT BULK MANAGER
 *
 * Frontend CSV parsing and validation.
 * Does not connect to the production database.
 */

window.BazarGhorBulkProducts = (() => {

    const REQUIRED_FIELDS = [
        "name",
        "price",
        "stock",
        "category"
    ];

    const OPTIONAL_FIELDS = [
        "description",
        "image",
        "status"
    ];

    function clean(value) {
        return String(value ?? "").trim();
    }

    function parseCSVLine(line) {
        const result = [];
        let value = "";
        let insideQuotes = false;

        for (let i = 0; i < line.length; i++) {
            const char = line[i];

            if (char === '"') {
                if (insideQuotes && line[i + 1] === '"') {
                    value += '"';
                    i++;
                } else {
                    insideQuotes = !insideQuotes;
                }
            } else if (char === "," && !insideQuotes) {
                result.push(value);
                value = "";
            } else {
                value += char;
            }
        }

        if (insideQuotes) {
            throw new Error("CSV contains an unclosed quoted field.");
        }

        result.push(value);
        return result;
    }

    function parseCSV(text) {
        const lines = String(text)
            .replace(/^\uFEFF/, "")
            .split(/\r?\n/)
            .filter(line => line.trim() !== "");

        if (lines.length < 2) {
            throw new Error("CSV must contain a header and at least one product.");
        }

        const headers = parseCSVLine(lines[0]).map(
            header => clean(header).toLowerCase()
        );

        if (new Set(headers).size !== headers.length) {
            throw new Error("CSV contains duplicate column names.");
        }

        const missing = REQUIRED_FIELDS.filter(
            field => !headers.includes(field)
        );

        if (missing.length) {
            throw new Error(
                "Missing required columns: " + missing.join(", ")
            );
        }

        const allowed = [...REQUIRED_FIELDS, ...OPTIONAL_FIELDS];

        const unknown = headers.filter(
            header => !allowed.includes(header)
        );

        if (unknown.length) {
            throw new Error(
                "Unsupported columns: " + unknown.join(", ")
            );
        }

        return lines.slice(1).map((line, index) => {
            const values = parseCSVLine(line);

            if (values.length !== headers.length) {
                throw new Error(
                    "Column count mismatch on CSV row " + (index + 2)
                );
            }

            const product = {};

            headers.forEach((header, position) => {
                product[header] = clean(values[position]);
            });

            return product;
        });
    }

    function validateProduct(product, rowNumber) {
        const errors = [];

        if (!product.name) {
            errors.push("Product name is required.");
        }

        const price = Number(product.price);
        const stock = Number(product.stock);

        if (!Number.isFinite(price) || price < 0) {
            errors.push("Price must be a valid non-negative number.");
        }

        if (!Number.isSafeInteger(stock) || stock < 0) {
            errors.push("Stock must be a non-negative whole number.");
        }

        if (!product.category) {
            errors.push("Category is required.");
        }

        if (
            product.status &&
            !["active", "draft", "inactive"].includes(
                product.status.toLowerCase()
            )
        ) {
            errors.push("Status must be active, draft or inactive.");
        }

        if (product.image) {
            try {
                const imageURL = new URL(product.image);

                if (!["https:", "http:"].includes(imageURL.protocol)) {
                    errors.push("Image must use HTTP or HTTPS.");
                }
            } catch {
                errors.push("Image URL is invalid.");
            }
        }

        return {
            row: rowNumber,
            valid: errors.length === 0,
            errors,
            product: {
                name: product.name,
                price,
                stock,
                category: product.category,
                description: product.description || "",
                image: product.image || "",
                status: (product.status || "active").toLowerCase()
            }
        };
    }

    function validateCSV(text) {
        const rows = parseCSV(text);

        return rows.map((product, index) =>
            validateProduct(product, index + 2)
        );
    }

    function escapeCSV(value) {
        const text = String(value ?? "");
        return '"' + text.replace(/"/g, '""') + '"';
    }

    function exportCSV(products) {
        const fields = [
            "name",
            "price",
            "stock",
            "category",
            "description",
            "image",
            "status"
        ];

        const lines = [
            fields.map(escapeCSV).join(",")
        ];

        products.forEach(product => {
            lines.push(
                fields.map(field => escapeCSV(product[field])).join(",")
            );
        });

        return "\uFEFF" + lines.join("\r\n");
    }

    function downloadCSV(products, filename) {
        const csv = exportCSV(products);
        const blob = new Blob(
            [csv],
            { type: "text/csv;charset=utf-8;" }
        );

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download = filename || "bazar-ghor-products.csv";

        document.body.appendChild(link);
        link.click();
        link.remove();

        URL.revokeObjectURL(url);
    }

    return Object.freeze({
        parseCSV,
        validateCSV,
        exportCSV,
        downloadCSV
    });

})();