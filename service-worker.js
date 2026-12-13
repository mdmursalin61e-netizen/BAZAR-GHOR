"use strict";

/* BAZAR_GHOR_PWA_INSTALL_V5 */

const CACHE_VERSION = "bazar-ghor-pwa-v90-form25-a11y-search";
const STATIC_CACHE = CACHE_VERSION + "-static";
const PAGE_CACHE = CACHE_VERSION + "-pages";

const APP_SHELL = [
    "/assets/css/universal-form-experience.css?v=20261208-form-1",
    "/assets/js/universal-form-experience.js?v=20261208-form-1",
    "/",
    "/offline.html",
    "/manifest.webmanifest",
    "/assets/css/page-transitions.css?v=20261202-slide-nav-2",
    "/assets/css/mobile-performance.css?v=20261211-mobile-lite-1",
    "/assets/css/storefront-clean-home.css?v=20261211-clean-home-1",
    "/assets/css/brand-system.css?v=20261213-form16-colors-1",
    "/assets/css/color-accessibility-system.css?v=20261213-form16-colors-1",
    "/assets/css/responsive-nav.css?v=20261213-form22-compact-nav-1",
    "/assets/css/storefront-interaction-polish.css?v=20261212-storefront-polish-1",
    "/assets/css/futuristic-motion-system.css?v=20261213-form15-motion-1",
    "/assets/js/futuristic-motion-system.js?v=20261213-form15-motion-1",
    "/assets/css/form15-performance-polish.css?v=20261213-form15-polish-1",
    "/assets/css/bgh-professional-grocery-refresh.css?v=20261213-form24-grocery-1",
    "/assets/js/home-hero-carousel.js?v=20261212-storefront-polish-1",
    "/assets/css/cart-bag-animation-v2.css?v=20261213-form24-grocery-1",
    "/assets/js/cart-bag-animation.js?v=20261213-form24-grocery-1",
    "/assets/css/assistant-widget.css?v=20261213-text-and-voice-chat-3",
    "/assets/js/assistant-widget.js?v=20261213-text-and-voice-chat-3",
    "/assets/js/assistant-loader.js?v=20261213-text-and-voice-chat-3",
    "/assets/assistant/assistant-avatar-128.webp",
    "/assets/js/responsive-primary-nav.js?v=20261213-form22-compact-nav-1",
    "/assets/css/mobile-search-dock.css?v=20261202-search-dock-1",
    "/assets/js/mobile-search-dock.js?v=20261202-search-dock-1",
    "/assets/js/page-transitions.js?v=20261202-slide-nav-1",
    "/assets/js/universal-3d-experience.js?v=20261211-language-only-1",
    "/assets/css/mobile-sticky-buybar.css?v=20261208-buybar-1",
    "/assets/brand/bazar-ghor-icon-192.webp?v=20261130-brand2",
    "/assets/brand/bazar-ghor-icon-512.webp?v=20261130-brand2",
    "/assets/brand/bazar-ghor-icon-maskable-512.webp?v=20261130-brand2",
    "/assets/brand/bazar-ghor-apple-touch.png",
    "/assets/brand/bazar-ghor-favicon-32.png"
];

const PUBLIC_PAGES = [
    "/",
    "/index.html",
    "/offline.html",
    "/pages/about.html",
    "/pages/faq.html",
    "/pages/privacy-policy.html",
    "/pages/terms.html",
    "/pages/shipping-policy.html",
    "/pages/return-refund-policy.html",
    "/pages/seller-store.html"
];

const PRIVATE_PATHS = [
    "/api/",
    "/pages/forgot-password",
    "/pages/password-reset",
    "/pages/admin",
    "/pages/dashboard",
    "/pages/customers",
    "/pages/messages",
    "/pages/orders",
    "/pages/my-account",
    "/pages/my-support-messages",
    "/pages/notifications",
    "/pages/notification-management",
    "/pages/admin-security",
    "/pages/products",
    "/pages/suppliers",
    "/pages/supplier-products",
    "/pages/review-management",
    "/pages/returns-management",
    "/pages/payments",
    "/pages/order-management",
    "/pages/services",
    "/pages/categories",
    "/pages/inventory",
    "/pages/shipping-management",
    "/pages/security-center",
    "/pages/settings",
    "/pages/supplier",
    "/pages/supplier-dashboard",
    "/pages/my-store",
    "/pages/marketplace-sellers",
    "/pages/checkout",
    "/pages/cart",
    "/pages/customer-support",
    "/pages/register",
    "/pages/login",
    "/pages/push-notification-settings",
    "/pages/design-system",
    "/pages/color-health",
];

self.addEventListener("install", function (event) {
    event.waitUntil(
        (async function () {
            const cache = await caches.open(PAGE_CACHE);

            await Promise.allSettled(
                APP_SHELL.map(function (url) {
                    return cache.add(url);
                })
            );

            await self.skipWaiting();
        })()
    );
});

self.addEventListener("activate", function (event) {
    event.waitUntil(
        (async function () {
            const keys = await caches.keys();

            await Promise.all(
                keys
                    .filter(function (key) {
                        return (
                            key.startsWith("bazar-ghor-") &&
                            key !== STATIC_CACHE &&
                            key !== PAGE_CACHE
                        );
                    })
                    .map(function (key) {
                        return caches.delete(key);
                    })
            );

            await self.clients.claim();
        })()
    );
});

self.addEventListener("fetch", function (event) {
    const request = event.request;

    if (request.method !== "GET") return;

    const url = new URL(request.url);

    if (url.origin !== self.location.origin) return;

    // Never intercept APIs or private pages.
    if (
        PRIVATE_PATHS.some(function (path) {
            return url.pathname.startsWith(path);
        })
    ) {
        return;
    }

    // Always fetch the latest service worker and installer script.
    if (
        url.pathname === "/service-worker.js" ||
        url.pathname === "/pwa-install.js"
    ) {
        return;
    }

    // Network-first navigation for approved public pages only.
    if (
        request.mode === "navigate" &&
        PUBLIC_PAGES.includes(url.pathname)
    ) {
        event.respondWith(
            (async function () {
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

                } catch (error) {
                    const cache = await caches.open(PAGE_CACHE);

                    const exactMatch = await cache.match(request);
                    if (exactMatch) return exactMatch;

                    const pathMatch = await cache.match(url.pathname);
                    if (pathMatch) return pathMatch;

                    const offlinePage = await cache.match("/offline.html");
                    if (offlinePage) return offlinePage;

                    return new Response(
                        "You are offline. Please reconnect.",
                        {
                            status: 503,
                            headers: {
                                "Content-Type": "text/plain; charset=utf-8"
                            }
                        }
                    );
                }
            })()
        );

        return;
    }

    // Cache local public assets only. Do not cache uploads or API results.
    if (url.pathname.startsWith("/assets/")) {
        event.respondWith(
            (async function () {
                const cache = await caches.open(STATIC_CACHE);
                const cached = await cache.match(request);

                const networkRequest = fetch(request).then(
                    async function (response) {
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
                    }
                );

                if (cached) {
                    event.waitUntil(
                        networkRequest.catch(function () {
                            return null;
                        })
                    );

                    return cached;
                }

                try {
                    return await networkRequest;
                } catch (error) {
                    return new Response(
                        "Public asset unavailable.",
                        { status: 503 }
                    );
                }
            })()
        );
    }
});
// BAZAR_GHOR_WEB_PUSH_V1

self.addEventListener("push", function (event) {
    let payload = {};

    try {
        payload = event.data ? event.data.json() : {};
    } catch (error) {
        payload = {
            body: event.data ? event.data.text() : ""
        };
    }

    const title = String(payload.title || "বাজার ঘর");
    const body = String(payload.body || "You have a new notification.");

    const options = {
        body: body,
        icon: "/assets/brand/bazar-ghor-icon-512.webp?v=20261130-brand2",
        badge: "/assets/brand/bazar-ghor-icon-192.webp?v=20261130-brand2",
        data: {
            url: "/pages/notifications.html"
        }
    };

    event.waitUntil(
        self.registration.showNotification(title, options)
    );
});

self.addEventListener("notificationclick", function (event) {
    event.notification.close();

    const target = new URL(
        "/pages/notifications.html",
        self.location.origin
    ).href;

    event.waitUntil(
        clients.openWindow(target)
    );
});
