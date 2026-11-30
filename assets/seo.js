"use strict";

(() => {

    const SITE_NAME = "ঘরের বাজার (Ghorer Bazar)";

    const DEFAULT_DESCRIPTION =
        "Shop trusted everyday products with Ghorer Bazar in Bangladesh. Discover useful products, clear prices and convenient delivery.";

    const currentUrl = window.location.href.split("#")[0];

    const pagePath = window.location.pathname.toLowerCase();


    // ========================================
    // META TAG HELPER
    // ========================================

    function setMeta(attribute, key, content) {

        if (!content) return;

        let element = document.querySelector(
            `meta[${attribute}="${key}"]`
        );

        if (!element) {

            element = document.createElement("meta");

            element.setAttribute(attribute, key);

            document.head.appendChild(element);

        }

        element.setAttribute("content", content);

    }


    // ========================================
    // PAGE TITLE
    // ========================================

    const pageTitle =
        document.querySelector("[data-seo-title]")
            ?.getAttribute("data-seo-title")
        || document.title
        || SITE_NAME + " | Bangladesh Online Shopping";

    document.title = pageTitle;


    // ========================================
    // META DESCRIPTION
    // ========================================

    const existingDescription =
        document.querySelector('meta[name="description"]')
            ?.getAttribute("content");

    const pageDescription =
        document.querySelector("[data-seo-description]")
            ?.getAttribute("data-seo-description")
        || existingDescription
        || DEFAULT_DESCRIPTION;

    setMeta("name", "description", pageDescription);


    // ========================================
    // SEARCH ENGINE ROBOTS
    // ========================================

    const privatePage =
        /(^|\/)(admin|login|dashboard)(\.html)?$/.test(pagePath)
        || pagePath.includes("/admin/")
        || pagePath.includes("/login/");

    if (privatePage) {

        setMeta("name", "robots", "noindex, nofollow");

    } else {

        const existingRobots =
            document.querySelector('meta[name="robots"]');

        if (!existingRobots) {
            setMeta("name", "robots", "index, follow");
        }

    }


    // ========================================
    // OPEN GRAPH
    // ========================================

    setMeta("property", "og:site_name", SITE_NAME);

    setMeta("property", "og:type", "website");

    setMeta("property", "og:title", pageTitle);

    setMeta("property", "og:description", pageDescription);

    setMeta("property", "og:url", currentUrl);


    // ========================================
    // TWITTER CARD
    // ========================================

    setMeta("name", "twitter:card", "summary");

    setMeta("name", "twitter:title", pageTitle);

    setMeta("name", "twitter:description", pageDescription);


    // ========================================
    // CANONICAL URL
    // ========================================

    let canonical = document.querySelector(
        'link[rel="canonical"]'
    );

    if (!canonical && window.location.hostname === "bazar-ghor.onrender.com") {

        canonical = document.createElement("link");

        canonical.rel = "canonical";

        document.head.appendChild(canonical);

    }

    if (canonical) {
        canonical.href = currentUrl;
    }


    // ========================================
    // STRUCTURED DATA - JSON-LD
    // ========================================

    if (!document.querySelector(
        'script[data-bazar-ghor-schema="true"]'
    )) {

        const schema = {

            "@context": "https://schema.org",

            "@graph": [

                {

                    "@type": "Organization",

                    "@id": window.location.origin + "/#organization",

                    "name": SITE_NAME,

                    "url": window.location.origin,

                    "description": DEFAULT_DESCRIPTION

                },

                {

                    "@type": "WebSite",

                    "@id": window.location.origin + "/#website",

                    "name": SITE_NAME,

                    "url": window.location.origin,

                    "publisher": {

                        "@id": window.location.origin + "/#organization"

                    }

                }

            ]

        };

        const schemaScript = document.createElement("script");

        schemaScript.type = "application/ld+json";

        schemaScript.dataset.bazarGhorSchema = "true";

        schemaScript.textContent = JSON.stringify(schema);

        document.head.appendChild(schemaScript);

    }


    // ========================================
    // SEO STATUS
    // ========================================

    window.BazarGhorSEO = Object.freeze({

        getStatus() {

            return {

                title: document.title,

                description: pageDescription,

                openGraph: true,

                twitterCard: true,

                structuredData: true,

                privatePage: privatePage,

                canonical:
                    document.querySelector(
                        'link[rel="canonical"]'
                    )?.href || null

            };

        }

    });

})();