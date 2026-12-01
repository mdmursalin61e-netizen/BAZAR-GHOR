"use strict";

/* BAZAR_GHOR_PWA_INSTALL_V5 */

(function () {

    const APP_LOGO = "/assets/brand/bazar-ghor-icon-512.webp?v=20261130-brand2";
    const APP_MANIFEST_URL = new URL("/manifest.webmanifest", window.location.origin).href;
    const APP_ID = window.location.origin + "/";

    const userAgent = navigator.userAgent || "";

    const isIOS =
        /iPad|iPhone|iPod/i.test(userAgent) ||
        (
            navigator.platform === "MacIntel" &&
            navigator.maxTouchPoints > 1
        );

    const isAndroid = /Android/i.test(userAgent);

    let deferredPrompt = null;
    let banner = null;
    let guide = null;
    let dismissedForThisPage = false;
    let appInstalledThisPage = false;
    let installAcceptedForThisPage = false;

    function supportsReliableRelatedAppCheck() {
        const ua = navigator.userAgent || "";
        const androidChrome = /Android/i.test(ua) && /Chrome\/(\d+)/i.test(ua) &&
            !/(EdgA|OPR|SamsungBrowser|CriOS)/i.test(ua);
        if (androidChrome) {
            const version = Number((ua.match(/Chrome\/(\d+)/i) || [])[1]);
            return Number.isFinite(version) && version >= 84;
        }
        const edgeVersion = Number((ua.match(/Edg\/(\d+)/i) || [])[1]);
        if (Number.isFinite(edgeVersion) && edgeVersion >= 140) return true;
        const chromeVersion = Number((ua.match(/Chrome\/(\d+)/i) || [])[1]);
        return !/Android|Edg|OPR|SamsungBrowser|CriOS/i.test(ua) &&
            Number.isFinite(chromeVersion) && chromeVersion >= 140;
    }

    function normalizeAppUrl(value, fallback) {
        if (!value) return fallback;
        try {
            const url = new URL(value, window.location.origin);
            url.search = "";
            url.hash = "";
            return url.href;
        } catch {
            return "";
        }
    }

    async function getInstallStatus() {
        if (navigator.standalone === true) return "installed";
        if (typeof window.matchMedia === "function") {
            const modes = [
                "(display-mode: standalone)",
                "(display-mode: minimal-ui)",
                "(display-mode: window-controls-overlay)",
                "(display-mode: tabbed)"
            ];
            if (modes.some(query => window.matchMedia(query).matches)) return "installed";
        }
        if (typeof navigator.getInstalledRelatedApps !== "function" || !supportsReliableRelatedAppCheck()) {
            return "unknown";
        }
        try {
            const apps = await navigator.getInstalledRelatedApps();
            const expectedManifest = new URL(APP_MANIFEST_URL);
            const expectedAppId = new URL(APP_ID);
            const installed = apps.some(app => {
                if (!app || app.platform !== "webapp") return false;
                if (!app.url && !app.id) return false;

                const appUrl = normalizeAppUrl(app.url, "");
                const appId = normalizeAppUrl(app.id, "");
                const appUrlObject = appUrl ? new URL(appUrl, window.location.origin) : null;
                const appIdObject = appId ? new URL(appId, window.location.origin) : null;

                const urlMatches = !app.url || Boolean(
                    appUrlObject &&
                    appUrlObject.origin === expectedManifest.origin &&
                    appUrlObject.pathname === expectedManifest.pathname
                );
                const idMatches = !app.id || Boolean(
                    appIdObject &&
                    appIdObject.origin === expectedAppId.origin &&
                    appIdObject.pathname === expectedAppId.pathname
                );

                return urlMatches && idMatches;
            });
            return installed ? "installed" : "not-installed";
        } catch (error) {
            console.info("Installed-app status is unavailable in this browser.", error);
            return "unknown";
        }
    }

    function hideBanner() {
        if (banner) {
            banner.remove();
            banner = null;
        }
    }

    function addStyles() {
        if (document.getElementById("bazarGhorPwaStyles")) return;

        const style = document.createElement("style");
        style.id = "bazarGhorPwaStyles";

        style.textContent = `
            #bazarGhorPwaBanner {
                position:fixed;
                z-index:99998;
                left:14px;
                right:14px;
                bottom:calc(14px + env(safe-area-inset-bottom));
                max-width:520px;
                margin:auto;
                display:flex;
                align-items:center;
                gap:12px;
                padding:13px;
                color:#fff;
                background:linear-gradient(125deg,#10243a,#174b78);
                border:1px solid rgba(255,255,255,.15);
                border-radius:15px;
                box-shadow:0 12px 38px rgba(0,0,0,.24);
                font-family:Arial,sans-serif;
            }

            #bazarGhorPwaBanner .bgh-pwa-icon {
                width:47px;
                height:47px;
                border-radius:11px;
                flex:0 0 47px;
                object-fit:cover;
                background:#fff;
            }

            #bazarGhorPwaBanner .bgh-pwa-copy {
                min-width:0;
                flex:1;
            }

            #bazarGhorPwaBanner .bgh-pwa-copy strong {
                display:block;
                font-size:14px;
                line-height:1.4;
            }

            #bazarGhorPwaBanner .bgh-pwa-copy small {
                display:block;
                color:#dbe8f7;
                font-size:11px;
                line-height:1.5;
                margin-top:3px;
            }

            #bazarGhorPwaBanner button {
                border:0;
                cursor:pointer;
                font-weight:700;
                border-radius:9px;
                touch-action:manipulation;
            }

            #bazarGhorPwaBanner .bgh-pwa-install {
                flex:0 0 auto;
                padding:11px 13px;
                background:#f3b63f;
                color:#10243a;
                font-size:12px;
            }

            #bazarGhorPwaBanner .bgh-pwa-install:disabled {
                background:#dceee4;
                color:#17623b;
                cursor:default;
            }

            #bazarGhorPwaBanner .bgh-pwa-close {
                width:31px;
                height:31px;
                flex:0 0 31px;
                background:rgba(255,255,255,.13);
                color:white;
                font-size:19px;
            }

            #bazarGhorPwaGuide {
                position:fixed;
                inset:0;
                z-index:99999;
                display:flex;
                align-items:center;
                justify-content:center;
                padding:18px;
                background:rgba(5,15,28,.72);
                font-family:Arial,sans-serif;
            }

            #bazarGhorPwaGuide .bgh-guide-card {
                width:100%;
                max-width:420px;
                max-height:85vh;
                overflow:auto;
                padding:22px;
                border-radius:17px;
                background:white;
                color:#192b3d;
                box-shadow:0 20px 65px rgba(0,0,0,.28);
            }

            #bazarGhorPwaGuide h3 {
                margin:0 0 10px;
                color:#10243a;
                font-size:20px;
            }

            #bazarGhorPwaGuide p,
            #bazarGhorPwaGuide li {
                font-size:13px;
                line-height:1.8;
            }

            #bazarGhorPwaGuide ol {
                padding-left:21px;
                margin:12px 0;
            }

            #bazarGhorPwaGuide .bgh-guide-note {
                padding:10px;
                border-radius:9px;
                background:#eef5fc;
                color:#24435f;
                font-size:12px;
                line-height:1.7;
            }

            #bazarGhorPwaGuide button {
                width:100%;
                margin-top:14px;
                padding:12px;
                border:0;
                border-radius:9px;
                background:#1769aa;
                color:#fff;
                font-weight:700;
                font-size:13px;
                cursor:pointer;
            }

            @media(max-width:420px) {
                #bazarGhorPwaBanner {
                    left:8px;
                    right:8px;
                    gap:8px;
                    padding:10px;
                }

                #bazarGhorPwaBanner .bgh-pwa-icon {
                    width:39px;
                    height:39px;
                    flex-basis:39px;
                }

                #bazarGhorPwaBanner .bgh-pwa-copy strong {
                    font-size:12px;
                }

                #bazarGhorPwaBanner .bgh-pwa-copy small {
                    font-size:10px;
                }

                #bazarGhorPwaBanner .bgh-pwa-install {
                    padding:10px 9px;
                    font-size:11px;
                }
            }
        `;

        document.head.appendChild(style);
    }

    function openGuide() {
        if (guide) return;

        const overlay = document.createElement("div");
        overlay.id = "bazarGhorPwaGuide";
        overlay.setAttribute("role", "dialog");
        overlay.setAttribute("aria-modal", "true");
        overlay.setAttribute("aria-label", "Install বাজার ঘর");

        let instructions = "";

        if (isIOS) {
            instructions = `
                <p>iPhone বা iPad-এ Home Screen-এ বাজার ঘর যোগ করতে:</p>
                <ol>
                    <li>Safari-তে বাজার ঘর ওয়েবসাইট খুলুন।</li>
                    <li>Share বাটনে চাপ দিন।</li>
                    <li>Add to Home Screen নির্বাচন করুন।</li>
                    <li>Add চাপ দিন।</li>
                </ol>
                <div class="bgh-guide-note">
                    iPhone-এ ওয়েবসাইট নিজে থেকে Install Prompt খুলতে পারে না।
                    এই ধাপগুলো অনুসরণ করতে হবে।
                </div>
            `;
        } else if (isAndroid) {
            instructions = `
                <p>Android ফোনে বাজার ঘর ইনস্টল করতে:</p>
                <ol>
                    <li>Chrome-এ বাজার ঘর ওয়েবসাইট খুলুন।</li>
                    <li>উপরের তিন ডট মেনুতে চাপ দিন।</li>
                    <li>Install app অথবা Add to Home Screen নির্বাচন করুন।</li>
                    <li>Install বা Add চাপ দিয়ে নিশ্চিত করুন।</li>
                </ol>
                <div class="bgh-guide-note">
                    উপযুক্ত ব্রাউজার ও Install সুবিধা পাওয়া গেলে
                    সরাসরি Install বাটন থেকেও ইনস্টল করা যাবে।
                </div>
            `;
        } else {
            instructions = `
                <p>কম্পিউটার বা অন্য ব্রাউজারে:</p>
                <ol>
                    <li>বাজার ঘর ওয়েবসাইট খুলুন।</li>
                    <li>Browser-এর Install App আইকন বা মেনু খুঁজুন।</li>
                    <li>Install নির্বাচন করে নিশ্চিত করুন।</li>
                </ol>
                <div class="bgh-guide-note">
                    Install সুবিধা ব্রাউজারভেদে আলাদা হতে পারে।
                </div>
            `;
        }

        overlay.innerHTML = `
            <div class="bgh-guide-card">
                <h3>Install বাজার ঘর</h3>
                ${instructions}
                <button type="button" id="bghGuideClose">ঠিক আছে</button>
            </div>
        `;

        document.body.appendChild(overlay);
        guide = overlay;

        overlay.querySelector("#bghGuideClose").addEventListener("click", function () {
            overlay.remove();
            guide = null;
        });

        overlay.addEventListener("click", function (event) {
            if (event.target === overlay) {
                overlay.remove();
                guide = null;
            }
        });
    }

    function createBanner() {
        if (banner) return;

        addStyles();

        const element = document.createElement("section");
        element.id = "bazarGhorPwaBanner";

        const actionText = isIOS
            ? "Install Steps"
            : deferredPrompt
                ? "Install App"
                : "Install";

        element.innerHTML = `
            <img class="bgh-pwa-icon"
                 src="${APP_LOGO}"
                 alt="বাজার ঘর App Icon">

            <div class="bgh-pwa-copy">
                <strong>Install বাজার ঘর</strong>
                <small>ফোনের Home Screen থেকে সহজে শপিং করুন।</small>
            </div>

            <button class="bgh-pwa-install" type="button">
                ${actionText}
            </button>

            <button class="bgh-pwa-close"
                    type="button"
                    aria-label="Close install invitation">
                ×
            </button>
        `;

        document.body.appendChild(element);
        banner = element;

        element.querySelector(".bgh-pwa-install").addEventListener(
            "click",
            installOrGuide
        );

        element.querySelector(".bgh-pwa-close").addEventListener(
            "click",
            function () {
                dismissedForThisPage = true;
                hideBanner();
            }
        );
    }

    async function installOrGuide() {
        if (!deferredPrompt) {
            openGuide();
            return;
        }
        const installEvent = deferredPrompt;
        deferredPrompt = null;
        const button = banner && banner.querySelector(".bgh-pwa-install");
        if (button) {
            button.disabled = true;
            button.textContent = "Opening…";
        }
        try {
            await installEvent.prompt();
            const result = await installEvent.userChoice;
            if (result && result.outcome === "accepted") {
                installAcceptedForThisPage = true;
                console.info("বাজার ঘর installation accepted; waiting for appinstalled.");
            } else {
                dismissedForThisPage = true;
            }
            hideBanner();
        } catch (error) {
            console.warn("বাজার ঘর install prompt:", error);
            if (button) button.disabled = false;
            openGuide();
        }
    }

    // Service Worker Registration
    if ("serviceWorker" in navigator && window.isSecureContext) {
        window.addEventListener("load", function () {
            navigator.serviceWorker.register(
                "/service-worker.js",
                { scope: "/" }
            ).then(function (registration) {
                console.info(
                    "বাজার ঘর PWA Service Worker ready.",
                    registration.scope
                );
            }).catch(function (error) {
                console.error(
                    "বাজার ঘর Service Worker registration failed:",
                    error
                );
            });
        });
    }

    // Native browser installation event: mainly Chromium browsers.
    window.addEventListener("beforeinstallprompt", function (event) {
        event.preventDefault();
        deferredPrompt = event;

        if (banner) {
            const button = banner.querySelector(".bgh-pwa-install");
            if (button) button.textContent = "Install App";
        }
    });

    window.addEventListener("appinstalled", function () {
        deferredPrompt = null;
        appInstalledThisPage = true;
        installAcceptedForThisPage = false;
        hideBanner();
    });

    // Never persist an "installed" flag: a stale flag can survive an uninstall.
    let installCheckPromise = null;
    let checkScheduled = false;

    async function startInstallInvitation() {
        if (dismissedForThisPage || installCheckPromise) return installCheckPromise;
        installCheckPromise = (async function () {
            const status = await getInstallStatus();
            if (status === "installed") {
                appInstalledThisPage = true;
                installAcceptedForThisPage = false;
                hideBanner();
                return;
            }
            if (status === "not-installed") {
                // A confirmed uninstall must re-enable the invitation on this still-open tab.
                appInstalledThisPage = false;
                installAcceptedForThisPage = false;
                if (!dismissedForThisPage) createBanner();
                return;
            }
            // Unknown is not proof of installation. If this page witnessed a successful install,
            // keep hiding the banner for this page; other unsupported browsers still get the invite.
            if (appInstalledThisPage || installAcceptedForThisPage) {
                hideBanner();
                return;
            }
            if (!dismissedForThisPage) createBanner();
        })();
        try {
            await installCheckPromise;
        } finally {
            installCheckPromise = null;
        }
    }

    function scheduleInstallCheck() {
        if (checkScheduled || dismissedForThisPage) return;
        checkScheduled = true;
        window.setTimeout(function () {
            checkScheduled = false;
            startInstallInvitation();
        }, 350);
    }

    // Re-check when the user returns to the browser after installing or uninstalling.
    window.addEventListener("pageshow", scheduleInstallCheck);
    window.addEventListener("focus", scheduleInstallCheck);
    document.addEventListener("visibilitychange", function () {
        if (document.visibilityState === "visible") scheduleInstallCheck();
    });

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            function () {
                window.setTimeout(scheduleInstallCheck, 1800);
            },
            { once: true }
        );
    } else {
        window.setTimeout(scheduleInstallCheck, 1800);
    }

})();