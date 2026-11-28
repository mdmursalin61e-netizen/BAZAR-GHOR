"use strict";

(async function () {

    // Service Worker Registration
    if (
        "serviceWorker" in navigator &&
        window.isSecureContext
    ) {
        try {
            await navigator.serviceWorker.register(
                "/service-worker.js",
                { scope: "/" }
            );
        } catch (error) {
            console.error(
                "BAZAR GHOR Service Worker registration failed:",
                error
            );
        }
    }

    // App Installation
    let deferredPrompt = null;

    let installBanner = null;

    function createInstallBanner() {

        if (installBanner) return;

        installBanner = document.createElement("div");

        installBanner.id = "bazarGhorInstallBanner";

        installBanner.innerHTML = `
            <div style="
                position:fixed;
                left:16px;
                right:16px;
                bottom:16px;
                z-index:99999;
                max-width:500px;
                margin:auto;
                padding:15px;
                display:flex;
                align-items:center;
                justify-content:space-between;
                gap:12px;
                flex-wrap:wrap;
                background:#10243a;
                color:white;
                border-radius:12px;
                box-shadow:0 8px 30px rgba(0,0,0,.2);
                font-family:Arial,sans-serif;
            ">
                <div>
                    <strong>Install BAZAR GHOR</strong>
                    <div style="
                        margin-top:5px;
                        font-size:12px;
                        color:#d6e2f2;
                    ">
                        Add our shopping app to your device.
                    </div>
                </div>

                <div style="display:flex;gap:8px">

                    <button id="bazarGhorInstall"
                        style="
                            border:0;
                            padding:10px 14px;
                            border-radius:7px;
                            background:#2457d6;
                            color:white;
                            font-weight:bold;
                            cursor:pointer;
                        ">
                        Install
                    </button>

                    <button id="bazarGhorDismiss"
                        style="
                            border:0;
                            padding:10px;
                            border-radius:7px;
                            background:#33465f;
                            color:white;
                            cursor:pointer;
                        ">
                        ×
                    </button>

                </div>
            </div>
        `;

        document.body.appendChild(installBanner);

        document.getElementById(
            "bazarGhorInstall"
        ).addEventListener("click", installApplication);

        document.getElementById(
            "bazarGhorDismiss"
        ).addEventListener("click", () => {
            installBanner.remove();
            installBanner = null;

            try {
                sessionStorage.setItem(
                    "bazarGhorInstallDismissed",
                    "true"
                );
            } catch {}
        });
    }

    async function installApplication() {

        if (!deferredPrompt) return;

        deferredPrompt.prompt();

        await deferredPrompt.userChoice;

        deferredPrompt = null;

        if (installBanner) {
            installBanner.remove();
            installBanner = null;
        }
    }

    window.addEventListener(
        "beforeinstallprompt",
        event => {

            event.preventDefault();

            deferredPrompt = event;

            let dismissed = false;

            try {
                dismissed = sessionStorage.getItem(
                    "bazarGhorInstallDismissed"
                ) === "true";
            } catch {}

            if (!dismissed) {
                createInstallBanner();
            }
        }
    );

    window.addEventListener(
        "appinstalled",
        () => {
            deferredPrompt = null;

            if (installBanner) {
                installBanner.remove();
                installBanner = null;
            }
        }
    );

})();