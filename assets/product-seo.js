"use strict";

/*
 * BAZAR GHOR PRODUCT SEO ENGINE
 * Generates metadata and Product JSON-LD.
 * Connect real product data through the backend before production.
 */

window.BazarGhorProductSEO = (() => {

    const DEFAULTS = {
        siteName: "BAZAR GHOR",
        siteUrl: "https://bazar-ghor.onrender.com",
        currency: "BDT"
    };

    function clean(value) {
        return String(value ?? "").trim();
    }

    function absoluteURL(value) {
        try {
            const url = new URL(value, DEFAULTS.siteUrl);

            if (!["https:", "http:"].includes(url.protocol)) {
                return "";
            }

            return url.href;
        } catch {
            return "";
        }
    }

    function createSlug(value) {
        return clean(value)
            .toLowerCase()
            .normalize("NFKD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "")
            .slice(0, 90);
    }

    function createMetadata(product) {
        const name = clean(product.name);
        const description = clean(product.description);
        const price = Number(product.price);

        const title = clean(product.seoTitle) ||
            (name ? `${name} | ${DEFAULTS.siteName}` : DEFAULTS.siteName);

        const metaDescription = (
            clean(product.seoDescription) ||
            description ||
            `Explore ${name} at ${DEFAULTS.siteName}.`
        ).slice(0, 160);

        const slug = createSlug(product.slug || name);

        const canonical = absoluteURL(
            product.url || `/products/${slug}`
        );

        const image = absoluteURL(product.image);

        return {
            title: title.slice(0, 70),
            description: metaDescription,
            canonical,
            image,
            robots: product.noIndex
                ? "noindex,nofollow"
                : "index,follow"
        };
    }

    function createProductSchema(product) {
        const name = clean(product.name);
        const price = Number(product.price);

        if (!name || !Number.isFinite(price) || price < 0) {
            throw new Error("Valid product name and price are required.");
        }

        const metadata = createMetadata(product);

        const schema = {
            "@context": "https://schema.org",
            "@type": "Product",
            "name": name,
            "description": clean(product.description).slice(0, 1000),
            "brand": {
                "@type": "Brand",
                "name": clean(product.brand) || DEFAULTS.siteName
            },
            "offers": {
                "@type": "Offer",
                "url": metadata.canonical || DEFAULTS.siteUrl,
                "priceCurrency": DEFAULTS.currency,
                "price": price.toFixed(2),
                "availability": Number(product.stock) > 0
                    ? "https://schema.org/InStock"
                    : "https://schema.org/OutOfStock",
                "itemCondition": "https://schema.org/NewCondition"
            }
        };

        if (metadata.image) {
            schema.image = [metadata.image];
        }

        return schema;
    }

    function applyMetadata(product) {
        const metadata = createMetadata(product);

        document.title = metadata.title;

        function setMeta(attribute, key, content) {
            if (!content) return;

            let element = document.head.querySelector(
                `meta[${attribute}="${key}"]`
            );

            if (!element) {
                element = document.createElement("meta");
                element.setAttribute(attribute, key);
                document.head.appendChild(element);
            }

            element.content = content;
        }

        setMeta("name", "description", metadata.description);
        setMeta("name", "robots", metadata.robots);

        setMeta("property", "og:type", "product");
        setMeta("property", "og:title", metadata.title);
        setMeta("property", "og:description", metadata.description);
        setMeta("property", "og:image", metadata.image);
        setMeta("property", "og:url", metadata.canonical);

        setMeta("name", "twitter:card", "summary_large_image");
        setMeta("name", "twitter:title", metadata.title);
        setMeta("name", "twitter:description", metadata.description);
        setMeta("name", "twitter:image", metadata.image);

        if (metadata.canonical) {
            let canonical = document.querySelector(
                'link[rel="canonical"]'
            );

            if (!canonical) {
                canonical = document.createElement("link");
                canonical.rel = "canonical";
                document.head.appendChild(canonical);
            }

            canonical.href = metadata.canonical;
        }

        return metadata;
    }

    function applyProductSchema(product) {
        const schema = createProductSchema(product);

        let script = document.getElementById(
            "bazar-ghor-product-schema"
        );

        if (!script) {
            script = document.createElement("script");
            script.type = "application/ld+json";
            script.id = "bazar-ghor-product-schema";
            document.head.appendChild(script);
        }

        script.textContent = JSON.stringify(schema);

        return schema;
    }

    function generate(product) {
        const metadata = applyMetadata(product);
        const schema = applyProductSchema(product);

        return {
            metadata,
            schema
        };
    }

    return Object.freeze({
        createSlug,
        createMetadata,
        createProductSchema,
        applyMetadata,
        applyProductSchema,
        generate
    });

})();