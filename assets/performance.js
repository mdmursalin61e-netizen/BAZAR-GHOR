"use strict";

(() => {

    // ==========================================
    // BAZAR GHOR IMAGE OPTIMIZATION
    // ==========================================

    const processedImages = new WeakSet();

    const processedFrames = new WeakSet();

    let observer = null;


    // ==========================================
    // OPTIMIZE AN IMAGE
    // ==========================================

    function optimizeImage(image) {

        if (!(image instanceof HTMLImageElement)) {
            return;
        }

        if (processedImages.has(image)) {
            return;
        }

        processedImages.add(image);

        // Respect images explicitly excluded from lazy loading.
        if (image.dataset.noLazy === "true") {
            return;
        }

        // Async decoding reduces unnecessary main-thread blocking.
        image.decoding = "async";

        // Preserve explicit author-provided loading settings.
        if (!image.hasAttribute("loading")) {

            const rect = image.getBoundingClientRect();

            const aboveFold =
                rect.top >= 0 &&
                rect.top < window.innerHeight;

            image.loading = aboveFold ? "eager" : "lazy";

            if (!aboveFold) {

                if (!image.hasAttribute("fetchpriority")) {
                    image.fetchPriority = "low";
                }

            }

        }

        // Provide a safe empty alt attribute when absent.
        // Existing meaningful alt text is preserved.
        if (!image.hasAttribute("alt")) {
            image.setAttribute("alt", "");
        }

    }


    // ==========================================
    // OPTIMIZE PUBLIC EMBEDDED FRAMES
    // ==========================================

    function optimizeFrame(frame) {

        if (!(frame instanceof HTMLIFrameElement)) {
            return;
        }

        if (processedFrames.has(frame)) {
            return;
        }

        processedFrames.add(frame);

        if (frame.dataset.noLazy === "true") {
            return;
        }

        if (!frame.hasAttribute("loading")) {

            const rect = frame.getBoundingClientRect();

            if (rect.top >= window.innerHeight) {
                frame.loading = "lazy";
            }

        }

    }


    // ==========================================
    // PROCESS A DOM ELEMENT
    // ==========================================

    function optimizeElement(root) {

        if (!root || root.nodeType !== 1) {
            return;
        }

        if (root.matches?.("img")) {
            optimizeImage(root);
        }

        if (root.matches?.("iframe")) {
            optimizeFrame(root);
        }

        root.querySelectorAll?.("img").forEach(optimizeImage);

        root.querySelectorAll?.("iframe").forEach(optimizeFrame);

    }


    // ==========================================
    // START OPTIMIZATION
    // ==========================================

    function startOptimization() {

        optimizeElement(document.documentElement);

        // Observe dynamically generated Product Cards.
        if ("MutationObserver" in window) {

            observer = new MutationObserver(records => {

                for (const record of records) {

                    for (const node of record.addedNodes) {

                        if (node.nodeType === 1) {
                            optimizeElement(node);
                        }

                    }

                }

            });

            observer.observe(
                document.documentElement,
                {
                    childList: true,
                    subtree: true
                }
            );

        }

    }


    // ==========================================
    // INITIALIZE
    // ==========================================

    if (document.readyState === "loading") {

        document.addEventListener(
            "DOMContentLoaded",
            startOptimization,
            { once: true }
        );

    } else {

        startOptimization();

    }


    // ==========================================
    // PERFORMANCE DIAGNOSTICS
    // ==========================================

    window.BazarGhorPerformance = Object.freeze({

        getStatus() {

            return {
                imageOptimization: true,
                asynchronousDecoding: true,
                dynamicContentObservation: Boolean(observer),
                browserNativeLazyLoading:
                    "loading" in HTMLImageElement.prototype
            };

        }

    });

})();