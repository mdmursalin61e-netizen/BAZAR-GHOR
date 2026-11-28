"use strict";

const CACHE_VERSION = "bazar-ghor-public-v1";
const STATIC_CACHE = CACHE_VERSION + "-static";
const PAGE_CACHE = CACHE_VERSION + "-pages";

const PUBLIC_PAGES = [
    "/",
    "/index.html",
    "/offline.html",
    "/pages/about.html",
    "/pages/faq.html",
    "/pages/privacy-policy.html",
    "/pages/terms.html",
    "/pages/shipping-policy.html",
    "/pages/return-refund-policy.html"
];

const PRIVATE_PATHS = [
    "/api/",
    "/pages/admin",
    "/pages/dashboard",
    "/pages/customers",
    "/pages/messages",
    "/pages/orders",
    "/pages/my-account",
    "/pages/admin-security",
    "/pages/supplier",
    "/pages/checkout",
    "/pages/cart"
];

self.addEventListener("install", event => {
    event.waitUntil(
        (async () => {
            const cache = await caches.open(PAGE_CACHE);

            await Promise.allSettled(
                PUBLIC_PAGES.map(path => cache.add(path))
            );

            await self.skipWaiting();
        })()
    );
});

self.addEventListener("activate", event => {
    event.waitUntil(
        (async () => {
            const keys = await caches.keys();

            await Promise.all(
                keys
                    .filter(key =>
                        key.startsWith("bazar-ghor-") &&
                        key !== STATIC_CACHE &&
                        key !== PAGE_CACHE
                    )
                    .map(key => caches.delete(key))
            );

            await self.clients.claim();
        })()
    );
});

self.addEventListener("fetch", event => {

    const request = event.request;

    if (request.method !== "GET") return;

    const url = new URL(request.url);

    if (url.origin !== self.location.origin) return;

    // Never cache APIs or private account pages.
    if (PRIVATE_PATHS.some(path =>
        url.pathname.startsWith(path)
    )) {
        return;
    }

    // Cache only approved public navigation pages.
    if (
        request.mode === "navigate" &&
        PUBLIC_PAGES.includes(url.pathname)
    ) {

        event.respondWith(
            (async () => {

                try {

                    const response = await fetch(request);

                    if (
                        response.ok &&
                        response.type === "basic"
                    ) {
                        const cache = await caches.open(PAGE_CACHE);

                        await cache.put(
                            request,
                            response.clone()
                        );
                    }

                    return response;

                } catch {

                    const cached = await caches.match(request);

                    if (cached) return cached;

                    return (
                        await caches.match("/offline.html")
                    ) || new Response(
                        "You are offline. Please reconnect.",
                        {
                            status: 503,
                            headers: {
                                "Content-Type": "text/plain"
                            }
                        }
                    );
                }

            })()
        );

        return;
    }

    // Cache public same-origin static files only.
    const isStaticAsset =
        url.pathname.startsWith("/assets/") ||
        /\.(css|js|svg|png|jpg|jpeg|webp|woff2)$/i.test(
            url.pathname
        );

    if (!isStaticAsset) return;

    event.respondWith(
        (async () => {

            const cache = await caches.open(STATIC_CACHE);

            const cached = await cache.match(request);

            const networkRequest = fetch(request)
                .then(async response => {

                    if (
                        response &&
                        response.ok &&
                        response.type === "basic"
                    ) {
                        await cache.put(
                            request,
                            response.clone()
                        );
                    }

                    return response;
                });

            if (cached) {
                event.waitUntil(
                    networkRequest.catch(() => null)
                );

                return cached;
            }

            try {
                return await networkRequest;
            } catch {
                return new Response(
                    "Static resource unavailable.",
                    { status: 503 }
                );
            }

        })()
    );

});