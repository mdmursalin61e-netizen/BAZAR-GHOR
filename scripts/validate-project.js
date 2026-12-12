"use strict";

const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { spawnSync } = require("node:child_process");

const ROOT = path.resolve(__dirname, "..");
const TEMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "ghorer-bazar-check-"));
let checkedScripts = 0;
let failures = 0;

function reportFailure(message, detail = "") {
    failures++;
    console.error("\n[FAIL] " + message);
    if (detail) console.error(detail);
}

function walk(directory, predicate, output = []) {
    if (!fs.existsSync(directory)) return output;

    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
        const fullPath = path.join(directory, entry.name);

        if (entry.isDirectory()) {
            if (["node_modules", ".git", "backup", "backups", "uploads"].includes(entry.name)) {
                continue;
            }
            walk(fullPath, predicate, output);
        } else if (entry.isFile() && predicate(fullPath)) {
            output.push(fullPath);
        }
    }

    return output;
}

function checkJavaScript(source, label, extension = ".js") {
    const file = path.join(TEMP_DIR, "inline-" + (++checkedScripts) + extension);
    fs.writeFileSync(file, source, "utf8");

    const result = spawnSync(process.execPath, ["--check", file], {
        cwd: ROOT,
        encoding: "utf8"
    });

    fs.rmSync(file, { force: true });

    if (result.status !== 0) {
        reportFailure("JavaScript syntax: " + label, result.stderr || result.stdout || "");
        return false;
    }

    return true;
}

function run() {
    const requiredFiles = [
        "index.html",
        "manifest.webmanifest",
        "service-worker.js",
        "pwa-install.js",
        "backend/server.js",
        "backend/db.js",
        "backend/customer-auth.js",
        "backend/supplier-auth.js",
        "backend/supplier-products.js",
        "package.json",
        ".env.example"
    ];

    for (const relative of requiredFiles) {
        if (!fs.existsSync(path.join(ROOT, relative))) {
            reportFailure("Required file is missing: " + relative);
        }
    }

    const liveScripts = [
        "backend/server.js",
        "backend/db.js",
        "backend/customer-auth.js",
        "backend/supplier-auth.js",
        "backend/supplier-products.js",
        "backend/setup-database.js",
        "backend/create-admin.js",
        "pwa-install.js",
        "service-worker.js"
    ];

    for (const relative of liveScripts) {
        const fullPath = path.join(ROOT, relative);
        if (!fs.existsSync(fullPath)) continue;
        const result = spawnSync(process.execPath, ["--check", fullPath], {
            cwd: ROOT,
            encoding: "utf8"
        });
        checkedScripts++;
        if (result.status !== 0) {
            reportFailure("JavaScript syntax: " + relative, result.stderr || result.stdout || "");
        }
    }

    const assetScripts = walk(
        path.join(ROOT, "assets"),
        file => file.endsWith(".js")
    );
    for (const fullPath of assetScripts) {
        const result = spawnSync(process.execPath, ["--check", fullPath], {
            cwd: ROOT,
            encoding: "utf8"
        });
        checkedScripts++;
        if (result.status !== 0) {
            reportFailure(
                "JavaScript syntax: " + path.relative(ROOT, fullPath),
                result.stderr || result.stdout || ""
            );
        }
    }

    const htmlFiles = [
        path.join(ROOT, "index.html"),
        ...walk(path.join(ROOT, "pages"), file => file.endsWith(".html"))
    ];

    for (const fullPath of htmlFiles) {
        const html = fs.readFileSync(fullPath, "utf8");
        const relative = path.relative(ROOT, fullPath);
        const scriptPattern = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi;

        for (const match of html.matchAll(scriptPattern)) {
            const attributes = match[1] || "";
            const source = match[2] || "";

            if (/\bsrc\s*=/i.test(attributes)) continue;
            if (/\btype\s*=\s*["']?application\/ld\+json/i.test(attributes)) continue;
            if (!source.trim()) continue;

            const extension = /\btype\s*=\s*["']module["']/i.test(attributes) ? ".mjs" : ".js";
            checkJavaScript(source, relative + " inline script", extension);
        }

        const localAssetPattern = /(?:href|src)\s*=\s*["'](\/(?:assets|pages)\/[^"'#?]+\.(?:html|css|js|svg|png|jpe?g|webp|ico))[^"']*["']/gi;
        for (const match of html.matchAll(localAssetPattern)) {
            const assetPath = path.join(ROOT, match[1].replace(/^\//, ""));
            if (!fs.existsSync(assetPath)) {
                reportFailure("Broken local asset/page link in " + relative, match[1]);
            }
        }
    }

    try {
        JSON.parse(fs.readFileSync(path.join(ROOT, "manifest.webmanifest"), "utf8"));
    } catch (error) {
        reportFailure("PWA manifest JSON is invalid", error.message);
    }

    try {
        const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
        for (const name of ["start", "dev", "check", "build"]) {
            if (!pkg.scripts || typeof pkg.scripts[name] !== "string") {
                reportFailure("Missing npm script: " + name);
            }
        }
    } catch (error) {
        reportFailure("package.json is invalid", error.message);
    }

    // Production Neon schema and health-monitor regression checks.
    const serverSource = fs.readFileSync(path.join(ROOT, "backend/server.js"), "utf8");
    const healthWorkflowPath = path.join(ROOT, ".github", "workflows", "database-keepalive.yml");
    const healthWorkflow = fs.existsSync(healthWorkflowPath)
        ? fs.readFileSync(healthWorkflowPath, "utf8")
        : "";

    if (!serverSource.includes("customers_account_status_updated_at_v1")) {
        reportFailure("Startup migration for customer account_status / updated_at is missing");
    }
    if (!serverSource.includes("return_requests_legacy_schema_compat_v2")) {
        reportFailure("Legacy return/refund schema compatibility migration is missing");
    }
    if (!serverSource.includes("refund_transaction_reference") ||
        !serverSource.includes("return_requests_status_check")) {
        reportFailure("Return/refund compatibility columns or status migration is missing");
    }
    if (!serverSource.includes('app.get("/healthz"')) {
        reportFailure("Render process health endpoint is missing");
    }
    if (!serverSource.includes('app.get("/api/health/db"')) {
        reportFailure("Database health endpoint is missing");
    }

    const indexSource = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
    if (!serverSource.includes("remove_old_hardcoded_whatsapp_fallback_v1")) {
        reportFailure("Legacy public phone cleanup must be a one-time migration");
    }
    if (!serverSource.includes("async function requireAdminPage") ||
        !serverSource.includes("ADMIN_ONLY_PAGES") ||
        !serverSource.includes('app.use("/pages", (req, res, next) =>')) {
        reportFailure("Admin HTML pages are not protected by a server-side session guard");
    }
    const envBasedMerchantGuard =
        serverSource.includes("BKASH_MERCHANT_NUMBER") &&
        serverSource.includes("NAGAD_MERCHANT_NUMBER") &&
        serverSource.includes("ONLINE_PAYMENT_NUMBERS[paymentMethod]");
    const settingsBasedMerchantGuard =
        serverSource.includes("async function getSettings") &&
        serverSource.includes('paymentSettings[paymentMethod + "_number"]') &&
        serverSource.includes('paymentSettings[paymentMethod + "_payment_enabled"]') &&
        serverSource.includes("Boolean(merchantNumber)");
    if (!envBasedMerchantGuard && !settingsBasedMerchantGuard) {
        reportFailure("Online payment must require an enabled official Merchant destination configuration");
    }
    if (/Personal Send Money/.test(indexSource)) {
        reportFailure("Storefront still contains a Personal Send Money instruction");
    }
    if (!indexSource.includes("bKash Merchant Payment") ||
        !indexSource.includes("Nagad Merchant Payment")) {
        reportFailure("Storefront Merchant payment labels are missing");
    }

    if (!healthWorkflow.includes('17 */6 * * *') ||
        !healthWorkflow.includes("/api/health/db") ||
        !healthWorkflow.includes("--max-time 120")) {
        reportFailure("Database health monitor must run every 6 hours and allow cold starts");
    }

    console.log("\nBAZAR GHOR validation");
    console.log("HTML pages checked: " + htmlFiles.length);
    console.log("JavaScript files/inline scripts checked: " + checkedScripts);

    fs.rmSync(TEMP_DIR, { recursive: true, force: true });

    if (failures > 0) {
        console.error("Validation failed with " + failures + " issue(s).");
        process.exitCode = 1;
    } else {
        console.log("All static validation checks passed.");
    }
}

run();
