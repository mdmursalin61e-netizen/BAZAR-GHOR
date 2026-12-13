require("dotenv").config({ path: require("path").resolve(__dirname, "../.env"), override: true });

const express = require("express");
const path = require("path");
const fs = require("fs");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const multer = require("multer");
const webpush = require("web-push");
const { sql, testConnection } = require("./db");
const createSupplierProductsRouter = require("./supplier-products");
const createSupplierAuth = require("./supplier-auth");
const createMarketplaceSellerRouter = require("./marketplace-sellers");
const { createPasswordResetRouter } = require("./routes/password-reset");
const { createAssistantRouters } = require("./routes/assistant");
const { requirePermission, canAccessAdminApi, canAccessAdminPage, normalizeAdminRole, isSuperAdmin, getAdminRoleLabel } = require("./security/permissions");
const objectStorage = require("./services/object-storage");

const app = express();
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET;
const TOKEN_COOKIE = "elite_admin_token";
const COOKIE_MAX_AGE = 8 * 60 * 60;
// Customer sessions use a rolling 30-day lifetime; /api/customer/me refreshes it.
const CUSTOMER_TOKEN_TTL = "30d";

if (!JWT_SECRET || JWT_SECRET.length < 32) {
    throw new Error("JWT_SECRET is missing or too short.");
}

// Used so login takes the same time even if the account does not exist
const DUMMY_PASSWORD_HASH = bcrypt.hashSync("dummy-password-for-timing", 10);
const BCRYPT_ROUNDS = 10;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/* BAZAR_GHOR_WEB_PUSH_V1 */

const VAPID_PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY || "";
const VAPID_PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY || "";
const VAPID_SUBJECT = process.env.VAPID_SUBJECT || "";

const WEB_PUSH_ENABLED = Boolean(
    VAPID_PUBLIC_KEY &&
    VAPID_PRIVATE_KEY &&
    VAPID_SUBJECT
);

if (WEB_PUSH_ENABLED) {
    webpush.setVapidDetails(
        VAPID_SUBJECT,
        VAPID_PUBLIC_KEY,
        VAPID_PRIVATE_KEY
    );
}


// =====================================
// STATUS DEFINITIONS & LIMITS (FORM RULES)
// =====================================

const MAX_PRODUCT_IMAGES = 4;
const MAX_PRODUCT_LINKS = 25;
const MAX_PRODUCT_360_IMAGES = 24;
const MIN_PRODUCT_360_IMAGES = 8;
const MAX_PRODUCT_3D_MODEL_BYTES = 20 * 1024 * 1024;
const MAX_PRODUCT_360_IMAGE_BYTES = 2 * 1024 * 1024;

const ORDER_STATUSES = [
    "pending",
    "approved",
    "confirmed",
    "processing",
    "shipped",
    "out_for_delivery",
    "delivered",
    "rejected",
    "cancelled"
];

const PAYMENT_STATUSES = ["unpaid", "pending_verification", "paid", "rejected", "refunded"];

const DELIVERY_STATUSES = [
    "pending",
    "order_confirmed",
    "approved",
    "processing",
    "ready_for_dispatch",
    "ready_for_delivery",
    "shipped",
    "out_for_delivery",
    "delivered",
    "delivery_failed",
    "returned"
];

// Supplier can update preparation & dispatch progress; Admin controls final delivery/exceptions
const SUPPLIER_DELIVERY_ALLOWED = [
    "processing",
    "ready_for_dispatch",
    "ready_for_delivery",
    "shipped",
    "out_for_delivery",
    "delivered"
];

const ONLINE_METHODS = ["bkash", "nagad"];
const ONLINE_PAYMENT_NUMBERS = Object.freeze({
    bkash: String(process.env.BKASH_MERCHANT_NUMBER || "").trim(),
    nagad: String(process.env.NAGAD_MERCHANT_NUMBER || "").trim()
});
const LEGACY_PAYMENT_MAP = { pending: "pending_verification", failed: "rejected" };

// =====================================
// SMALL HELPERS
// =====================================

function isValidId(value) {
    return typeof value === "string" && /^\d+$/.test(value) && Number(value) > 0;
}

function bad(res, message, status = 400) {
    return res.status(status).json({ success: false, message });
}

function str(value) {
    return typeof value === "string" ? value.trim() : "";
}

// 01XXXXXXXXX style; handles +880 / 880 prefixes, spaces and hyphens
function normalizePhone(value) {
    let p = str(value).replace(/[\s\-()]/g, "");
    if (p.startsWith("+880")) p = "0" + p.slice(4);
    else if (p.startsWith("880") && p.length >= 12) p = "0" + p.slice(3);
    return p;
}

function isValidPhone(p) {
    return /^\+?\d{7,15}$/.test(p);
}

// Match Bangladesh phone numbers stored as local (01...), national (1...),
// or international (8801...) formats without changing existing customer rows.
function getCustomerPhoneLookup(value) {
    const normalized = normalizePhone(value);
    const digits = normalized.replace(/\D/g, "");
    let local = digits;

    if (digits.startsWith("880") && digits.length === 13) {
        local = digits.slice(3);
    } else if (digits.startsWith("0") && digits.length === 11) {
        local = digits.slice(1);
    } else if (digits.length !== 10) {
        return {
            canonical: normalized,
            local: digits,
            international: digits
        };
    }

    return {
        canonical: "0" + local,
        local,
        international: "880" + local
    };
}

function isSafeHttpUrl(rawUrl) {
    const clean = str(rawUrl);
    if (!clean) return false;
    if (clean.startsWith("/")) return true;
    try {
        const parsed = new URL(clean);
        return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
        return false;
    }
}

function normalizeImageGallery(imageUrlsInput, fallbackImageUrl = "") {
    let list = [];
    if (Array.isArray(imageUrlsInput)) {
        list = imageUrlsInput;
    } else if (typeof imageUrlsInput === "string" && imageUrlsInput.trim() !== "") {
        try {
            const parsed = JSON.parse(imageUrlsInput);
            if (Array.isArray(parsed)) list = parsed;
            else list = [imageUrlsInput];
        } catch {
            list = imageUrlsInput.split(",").map(s => s.trim());
        }
    }

    const cleaned = [];
    for (const item of list) {
        const u = str(item);
        if (u && isSafeHttpUrl(u) && !cleaned.includes(u)) {
            cleaned.push(u);
        }
    }

    const fb = str(fallbackImageUrl);
    if (cleaned.length === 0 && fb && isSafeHttpUrl(fb)) {
        cleaned.push(fb);
    }

    return cleaned;
}

function normalizeProduct3DModelUrl(value) {
    const url = str(value);
    return /^\/uploads\/[A-Za-z0-9._-]+\.glb$/i.test(url) ? url : "";
}

function normalizeProduct360Images(input) {
    let list = [];
    if (Array.isArray(input)) list = input;
    else if (typeof input === "string" && input.trim()) {
        try {
            const parsed = JSON.parse(input);
            if (Array.isArray(parsed)) list = parsed;
        } catch {
            list = [];
        }
    }
    const cleaned = [];
    for (const item of list) {
        const url = str(item);
        if (/^\/uploads\/[A-Za-z0-9._-]+\.(?:jpg|jpeg|png|webp|gif)$/i.test(url) && !cleaned.includes(url)) {
            cleaned.push(url);
        }
    }
    return cleaned.slice(0, MAX_PRODUCT_360_IMAGES);
}

function normalizeLinksInput(linksInput) {
    if (!Array.isArray(linksInput)) return [];
    const normalized = [];
    for (const item of linksInput) {
        if (!item || typeof item !== "object") continue;
        const title = str(item.title || item.name || item.label || "Link");
        const url = str(item.url || item.link || "");
        if (!url || !isSafeHttpUrl(url)) continue;
        const visibility = str(item.visibility || (item.is_public === false ? "private" : "public")).toLowerCase() === "private"
            ? "private"
            : "public";
        const platform = str(item.platform || detectPlatformFromUrl(url));
        normalized.push({
            title: title.slice(0, 120),
            url: url.slice(0, 1000),
            platform: platform.slice(0, 50),
            visibility,
            is_public: visibility === "public"
        });
    }
    return normalized;
}

function detectPlatformFromUrl(url) {
    const lower = str(url).toLowerCase();
    if (lower.includes("youtube.com") || lower.includes("youtu.be")) return "youtube";
    if (lower.includes("facebook.com") || lower.includes("fb.watch")) return "facebook";
    if (lower.includes("instagram.com")) return "instagram";
    if (lower.includes("tiktok.com")) return "tiktok";
    return "website";
}

async function recordOrderEvent(orderId, eventType, oldValue, newValue, note = "", actor = "system", extra = {}) {
    try {
        await sql`
            INSERT INTO order_events (
                order_id, event_type, old_value, new_value, note, actor,
                delivery_location, tracking_number, courier_name, gps_lat, gps_lng
            )
            VALUES (
                ${orderId},
                ${eventType},
                ${oldValue ?? null},
                ${newValue ?? null},
                ${note || null},
                ${actor || "system"},
                ${extra.delivery_location ?? null},
                ${extra.tracking_number ?? null},
                ${extra.courier_name ?? null},
                ${extra.gps_lat ?? null},
                ${extra.gps_lng ?? null}
            )
        `;
    } catch (error) {
        console.error("Failed to record order event:", error.message);
    }
}

// =====================================
// PUBLIC DATA CACHE
// =====================================

const PUBLIC_CACHE_TTL = 15 * 1000;
const publicDataCache = new Map();

function getPublicCache(key) {
    const cached = publicDataCache.get(key);
    if (!cached) return null;
    if (Date.now() >= cached.expiresAt) {
        publicDataCache.delete(key);
        return null;
    }
    return cached.data;
}

function setPublicCache(key, data) {
    publicDataCache.set(key, { data, expiresAt: Date.now() + PUBLIC_CACHE_TTL });
}

function clearPublicCache(key) {
    if (key) {
        publicDataCache.delete(key);
    } else {
        publicDataCache.clear();
    }
}

function setPublicCacheHeaders(res) {
    res.setHeader("Cache-Control", "public, max-age=15, stale-while-revalidate=30");
}

// =====================================
// SECURITY CONFIGURATION
// =====================================

app.disable("x-powered-by");

if (process.env.NODE_ENV === "production") {
    app.set("trust proxy", 1);
}

app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true, limit: "250kb", parameterLimit: 200 }));

app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    next();
});

// =====================================
// IMAGE UPLOAD CONFIGURATION
// =====================================

const uploadDirectory = process.env.UPLOAD_DIR
    ? path.resolve(process.env.UPLOAD_DIR)
    : path.join(__dirname, "..", "uploads");

async function persistUploadedFile(key, buffer, contentType) {
    if (objectStorage.isConfigured()) {
        return objectStorage.putObject({ key, body: buffer, contentType });
    }
    fs.writeFileSync(path.join(uploadDirectory, key), buffer);
    return { key, url: "/uploads/" + key, provider: "local", bytes: buffer.length };
}

async function verifyUploadedImage(file) {
    const { fileTypeFromBuffer } = await import("file-type");
    const detected = await fileTypeFromBuffer(file.buffer);
    if (!detected || detected.mime !== file.mimetype) {
        throw new Error("The uploaded file content does not match its declared image type.");
    }
}

if (!fs.existsSync(uploadDirectory)) {
    fs.mkdirSync(uploadDirectory, { recursive: true });
}

const allowedImageTypes = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif"
};

const imageUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024, files: MAX_PRODUCT_IMAGES },
    fileFilter: (req, file, callback) => {
        if (!Object.keys(allowedImageTypes).includes(file.mimetype)) {
            return callback(new Error("Only JPG, PNG, WEBP and GIF images are allowed."));
        }
        callback(null, true);
    }
});

const product3DModelUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_PRODUCT_3D_MODEL_BYTES, files: 1 },
    fileFilter: (req, file, callback) => {
        if (path.extname(file.originalname || "").toLowerCase() !== ".glb") {
            return callback(new Error("Only binary .glb 3D model files are supported."));
        }
        callback(null, true);
    }
});

const product360FramesUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_PRODUCT_360_IMAGE_BYTES, files: MAX_PRODUCT_360_IMAGES },
    fileFilter: (req, file, callback) => {
        if (!Object.keys(allowedImageTypes).includes(file.mimetype)) {
            return callback(new Error("360° frames must be JPG, PNG, WEBP or GIF images."));
        }
        callback(null, true);
    }
});

// =====================================
// RATE LIMITERS
// =====================================

function makeLimiter(windowMs, limit, message, extra = {}) {
    return rateLimit({
        windowMs,
        limit,
        standardHeaders: "draft-8",
        legacyHeaders: false,
        message: { success: false, message },
        ...extra
    });
}

const adminLoginLimiter = makeLimiter(15 * 60 * 1000, 5,
    "Too many login attempts. Please try again after 15 minutes.", { skipSuccessfulRequests: true });
const customerLoginLimiter = makeLimiter(15 * 60 * 1000, 10,
    "Too many login attempts. Please try again after 15 minutes.", { skipSuccessfulRequests: true });
const registrationLimiter = makeLimiter(60 * 60 * 1000, 10,
    "Too many registration attempts. Please try again later.");
const contactLimiter = makeLimiter(15 * 60 * 1000, 10,
    "Too many messages submitted. Please try again later.");
const orderLimiter = makeLimiter(15 * 60 * 1000, 10,
    "Too many order attempts. Please try again later.");
const imageUploadLimiter = makeLimiter(15 * 60 * 1000, 30,
    "Too many image uploads. Please try again later.");
const publicTrackingLimiter = makeLimiter(15 * 60 * 1000, 10,
    "Too many tracking attempts. Please try again after 15 minutes.");

// =====================================
// ADMIN COOKIE HELPERS
// =====================================

function getAdminToken(req) {
    const cookies = (req.headers.cookie || "").split(";");
    const adminCookie = cookies.find(c => c.trim().startsWith(`${TOKEN_COOKIE}=`));
    if (!adminCookie) return null;
    try {
        return decodeURIComponent(adminCookie.trim().substring(TOKEN_COOKIE.length + 1));
    } catch {
        return null;
    }
}

function setAdminCookie(res, token) {
    let cookie = `${TOKEN_COOKIE}=${encodeURIComponent(token)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${COOKIE_MAX_AGE}`;
    if (process.env.NODE_ENV === "production") cookie += "; Secure";
    res.setHeader("Set-Cookie", cookie);
}

function clearAdminCookie(res) {
    let cookie = `${TOKEN_COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`;
    if (process.env.NODE_ENV === "production") cookie += "; Secure";
    res.setHeader("Set-Cookie", cookie);
}

// =====================================

// =====================================================
// ADMIN SECURITY & AUDIT HELPER
// =====================================================

async function writeAdminAudit({
    req,
    admin = null,
    action,
    statusCode = 200,
    details = {}
}) {
    try {

        const adminId = admin?.id || null;
        const adminEmail = admin?.email || null;

        const method = String(req?.method || "UNKNOWN").slice(0, 12);
        const requestPath = String(req?.path || "").slice(0, 500);

        // Store a keyed hash rather than the raw IP address.
        const ipHash = crypto
            .createHmac("sha256", JWT_SECRET)
            .update(String(req?.ip || "unknown"))
            .digest("hex");

        const userAgent = String(
            req?.headers?.["user-agent"] || ""
        ).slice(0, 300);

        const safeDetails = JSON.stringify(details || {});

        await sql`
            INSERT INTO admin_activity_logs (
                admin_id,
                admin_email,
                action,
                http_method,
                request_path,
                status_code,
                ip_hash,
                user_agent,
                details
            )
            VALUES (
                ${adminId},
                ${adminEmail},
                ${String(action).slice(0, 100)},
                ${method},
                ${requestPath},
                ${Number(statusCode)},
                ${ipHash},
                ${userAgent},
                ${safeDetails}::jsonb
            )
        `;

    } catch (error) {

        console.error(
            "Admin audit logging error:",
            error.message
        );

    }
}

// =====================================================
// END ADMIN SECURITY & AUDIT HELPER
// =====================================================

// ADMIN AUTHENTICATION
// =====================================

async function requireAdmin(req, res, next) {
    const token = getAdminToken(req);

    if (!token) return bad(res, "Please login first.", 401);

    let decoded;
    try {
        decoded = jwt.verify(token, JWT_SECRET, { algorithms: ["HS256"] });
    } catch (error) {
        clearAdminCookie(res);
        return bad(res, "Session expired. Please login again.", 401);
    }

    if (!decoded.sub || decoded.type !== "admin") {
        clearAdminCookie(res);
        return bad(res, "Invalid session.", 401);
    }

    try {
        const admins = await sql`
            SELECT id, name, email, role, is_active, updated_at
            FROM admins
            WHERE id = ${decoded.sub}
            LIMIT 1
        `;

        if (admins.length === 0 || !admins[0].is_active) {
            clearAdminCookie(res);
            return bad(res, "Admin account is inactive.", 401);
        }
        const adminRole = normalizeAdminRole(admins[0].role);
        if (!adminRole) {
            clearAdminCookie(res);
            return bad(res, "Administrator role is not configured.", 403);
        }
        const accountVersion = admins[0].updated_at ? new Date(admins[0].updated_at).getTime() : 0;
        if (Number(decoded.av || 0) !== accountVersion) {
            clearAdminCookie(res);
            return bad(res, "Administrator session was changed. Please login again.", 401);
        }

        req.admin = admins[0];
        if (!canAccessAdminApi(admins[0].role, req.method, (req.baseUrl || "") + req.path)) {
            void writeAdminAudit({
                req,
                admin: { id: admins[0].id, email: admins[0].email },
                action: "admin_permission_denied",
                statusCode: 403,
                details: { method: req.method, path: (req.baseUrl || "") + req.path, role: adminRole }
            });
            return bad(res, "এই কাজটি করার অনুমতি আপনার নেই।", 403);
        }

        // audit:admin-mutation
        if (["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) {

            const auditAdmin = {
                id: req.admin.id,
                email: req.admin.email
            };

            res.once("finish", () => {

                void writeAdminAudit({
                    req,
                    admin: auditAdmin,
                    action: "admin_api_mutation",
                    statusCode: res.statusCode,
                    details: {
                        method: req.method,
                        path: req.path
                    }
                });

            });

        }
        return next();
    } catch (error) {
        console.error("Admin authentication database error:", error);
        return bad(res, "Authentication service is temporarily unavailable.", 503);
    }
}

// =====================================

async function requireAdminPage(req, res, next) {
    const loginPath = "/pages/admin.html";
    const token = getAdminToken(req);
    if (!token) return res.redirect(302, loginPath);

    let decoded;
    try {
        decoded = jwt.verify(token, JWT_SECRET, { algorithms: ["HS256"] });
    } catch {
        clearAdminCookie(res);
        return res.redirect(302, loginPath);
    }

    if (!decoded.sub || decoded.type !== "admin") {
        clearAdminCookie(res);
        return res.redirect(302, loginPath);
    }

    try {
        const admins = await sql`
            SELECT id, name, email, role, is_active, updated_at
            FROM admins
            WHERE id = ${decoded.sub}
            LIMIT 1
        `;
        if (!admins.length || !admins[0].is_active) {
            clearAdminCookie(res);
            return res.redirect(302, loginPath);
        }
        const adminRole = normalizeAdminRole(admins[0].role);
        if (!adminRole) {
            clearAdminCookie(res);
            return res.status(403).type("text").send("Administrator role is not configured.");
        }
        const accountVersion = admins[0].updated_at ? new Date(admins[0].updated_at).getTime() : 0;
        if (Number(decoded.av || 0) !== accountVersion) {
            clearAdminCookie(res);
            return res.redirect(302, loginPath);
        }
        const requestedPage = path.basename(req.path || "").toLowerCase();
        if (!canAccessAdminPage(admins[0].role, requestedPage)) {
            void writeAdminAudit({
                req,
                admin: { id: admins[0].id, email: admins[0].email },
                action: "admin_page_permission_denied",
                statusCode: 403,
                details: { path: req.path, role: adminRole }
            });
            return res.status(403).type("text").send("এই Admin পেজটি দেখার অনুমতি আপনার নেই।");
        }
        req.admin = admins[0];
        res.setHeader("Cache-Control", "no-store, private");
        return next();
    } catch (error) {
        console.error("Admin page authentication error:", error.message);
        return res.status(503).type("text").send(
            "Admin authentication is temporarily unavailable. Please try again."
        );
    }
}

/* BAZAR_GHOR_ADMIN_BANNER_EDITOR_V1 */
// Banner images are stored as base64 in Postgres so they survive Render restarts/redeploys.
const BANNER_IMAGE_MAX_BYTES = 2.2 * 1024 * 1024;
const BANNER_FIT_MODES = new Set(["contain", "cover"]);
const BANNER_POSITIONS = new Set(["center center", "top center", "bottom center", "left center", "right center"]);

function normalizeBannerLink(value) {
    const raw = str(value);
    if (!raw) return "";
    if (raw.startsWith("/") && !raw.startsWith("//") && !raw.includes("\\") ) return raw.slice(0, 500);
    try {
        const parsed = new URL(raw);
        if (parsed.protocol === "https:") return parsed.toString().slice(0, 500);
    } catch (_) {}
    return null;
}

function bannerFieldsFromRequest(req) {
    const title = str(req.body?.title);
    const altText = str(req.body?.alt_text || title);
    const linkUrl = normalizeBannerLink(req.body?.link_url);
    const fitMode = str(req.body?.fit_mode || "contain");
    const positionMode = str(req.body?.position_mode || "center center");
    const backgroundColor = str(req.body?.background_color || "#102b2c");
    const rawOrder = req.body?.sort_order;
    const sortOrder = rawOrder === undefined || rawOrder === ""
        ? null
        : Number(rawOrder);
    if (!title || title.length > 120) return { error: "ব্যানারের নাম ১২০ অক্ষরের মধ্যে লিখুন।" };
    if (altText.length > 240) return { error: "ছবির বর্ণনা ২৪০ অক্ষরের মধ্যে রাখুন।" };
    if (linkUrl === null) return { error: "লিংক অবশ্যই / দিয়ে শুরু হতে হবে অথবা HTTPS URL হতে হবে।" };
    if (!BANNER_FIT_MODES.has(fitMode)) return { error: "ছবির Fit নির্বাচন সঠিক নয়।" };
    if (!BANNER_POSITIONS.has(positionMode)) return { error: "ছবির Position নির্বাচন সঠিক নয়।" };
    if (!/^#[0-9a-fA-F]{6}$/.test(backgroundColor)) return { error: "Background color সঠিক নয়।" };
    if (sortOrder !== null && (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 10000)) {
        return { error: "Slide order ০ থেকে ১০,০০০-এর মধ্যে হতে হবে।" };
    }
    const rawActive = req.body?.is_active;
    const isActive = rawActive === undefined
        ? true
        : ["true", "1", "on", "yes"].includes(String(rawActive).toLowerCase());
    return {
        value: { title, altText, linkUrl, fitMode, positionMode, backgroundColor, sortOrder, isActive }
    };
}

async function inspectBannerImage(file) {
    if (!file || !Buffer.isBuffer(file.buffer)) throw new Error("একটি ব্যানার ছবি নির্বাচন করুন।");
    if (file.size > BANNER_IMAGE_MAX_BYTES) {
        const error = new Error("ছবিটি ২.২ MB-এর বেশি। ছবিটি ছোট করে আবার আপলোড করুন।");
        error.statusCode = 413;
        throw error;
    }
    const { fileTypeFromBuffer } = await import("file-type");
    const detected = await fileTypeFromBuffer(file.buffer);
    const mimeType = detected?.mime || "";
    if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(mimeType)) {
        throw new Error("শুধু আসল JPG, PNG, WEBP অথবা GIF ছবি আপলোড করা যাবে।");
    }
    return {
        imageData: file.buffer.toString("base64"),
        mimeType,
        imageName: path.basename(String(file.originalname || "banner-image")).slice(0, 255)
    };
}

app.get("/api/public/banners", async (req, res) => {
    try {
        const settings = await sql`
            SELECT custom_enabled
            FROM hero_banner_settings
            WHERE id = 1
            LIMIT 1
        `;
        const customEnabled = Boolean(settings[0]?.custom_enabled);
        let banners = [];
        if (customEnabled) {
            banners = await sql`
                SELECT id, title, alt_text, link_url, fit_mode, position_mode,
                       background_color, sort_order, updated_at
                FROM hero_banners
                WHERE is_active = TRUE
                ORDER BY sort_order ASC, id ASC
                LIMIT 12
            `;
        }
        res.setHeader("Cache-Control", "no-store");
        return res.json({ success: true, custom_enabled: customEnabled, banners });
    } catch (error) {
        console.error("Public homepage banners error:", error);
        return bad(res, "Could not load homepage banners.", 500);
    }
});

app.get("/api/public/banners/:id/image", async (req, res) => {
    try {
        if (!isValidId(String(req.params.id))) return bad(res, "Invalid banner ID.", 400);
        const rows = await sql`
            SELECT image_data, mime_type, mobile_image_data, mobile_mime_type
            FROM hero_banners
            WHERE id = ${req.params.id}
            LIMIT 1
        `;
        if (!rows.length) return bad(res, "Banner image not found.", 404);
        const useMobile = req.query.variant === "mobile" && Boolean(rows[0].mobile_image_data);
        const selectedData = useMobile ? rows[0].mobile_image_data : rows[0].image_data;
        const selectedMime = useMobile ? rows[0].mobile_mime_type : rows[0].mime_type;
        const image = Buffer.from(selectedData, "base64");
        res.setHeader("Content-Type", selectedMime);
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Cache-Control", "public, max-age=300, stale-while-revalidate=60");
        return res.send(image);
    } catch (error) {
        console.error("Public banner image error:", error);
        return bad(res, "Could not load banner image.", 500);
    }
});

app.get("/api/admin/banners", requireAdmin, async (req, res) => {
    try {
        const settings = await sql`
            SELECT custom_enabled FROM hero_banner_settings WHERE id = 1 LIMIT 1
        `;
        const banners = await sql`
            SELECT id, title, alt_text, link_url, fit_mode, position_mode,
                   background_color, is_active, sort_order, image_name, mime_type,
                   created_at, updated_at
            FROM hero_banners
            ORDER BY sort_order ASC, id ASC
            LIMIT 12
        `;
        res.setHeader("Cache-Control", "no-store");
        return res.json({
            success: true,
            custom_enabled: Boolean(settings[0]?.custom_enabled),
            banners
        });
    } catch (error) {
        console.error("Admin banner list error:", error);
        return bad(res, "ব্যানারের তালিকা লোড করা যায়নি।", 500);
    }
});

app.post("/api/admin/banners", requireAdmin, imageUploadLimiter, (req, res) => {
    imageUpload.fields([
        { name: "image", maxCount: 1 },
        { name: "mobile_image", maxCount: 1 }
    ])(req, res, async (uploadError) => {
        if (uploadError) return bad(res, uploadError.message || "Banner upload failed.", uploadError.code === "LIMIT_FILE_SIZE" ? 413 : 400);
        try {
            const fields = bannerFieldsFromRequest(req);
            if (fields.error) return bad(res, fields.error, 400);
            const uploadedFiles = req.files || {};
            const desktopFile = uploadedFiles.image?.[0];
            const mobileFile = uploadedFiles.mobile_image?.[0] || desktopFile;
            if (!desktopFile) return bad(res, "ব্যানারের ছবি নির্বাচন করুন।", 400);
            const countRows = await sql`SELECT COUNT(*)::INTEGER AS total FROM hero_banners`;
            if (Number(countRows[0]?.total || 0) >= 12) return bad(res, "সর্বোচ্চ ১২টি স্লাইড রাখা যাবে। আগে একটি স্লাইড ডিলিট করুন।", 409);
            const image = await inspectBannerImage(desktopFile);
            const mobileImage = mobileFile === desktopFile ? image : await inspectBannerImage(mobileFile);
            let sortOrder = fields.value.sortOrder;
            if (sortOrder === null) {
                const maxRows = await sql`SELECT COALESCE(MAX(sort_order), 0)::INTEGER AS max_order FROM hero_banners`;
                sortOrder = Number(maxRows[0]?.max_order || 0) + 10;
            }
            const inserted = await sql`
                INSERT INTO hero_banners (
                    title, alt_text, link_url, image_data, mime_type, image_name,
                    mobile_image_data, mobile_mime_type, mobile_image_name,
                    fit_mode, position_mode, background_color, is_active, sort_order
                )
                VALUES (
                    ${fields.value.title}, ${fields.value.altText}, ${fields.value.linkUrl},
                    ${image.imageData}, ${image.mimeType}, ${image.imageName},
                    ${mobileImage.imageData}, ${mobileImage.mimeType}, ${mobileImage.imageName},
                    ${fields.value.fitMode}, ${fields.value.positionMode},
                    ${fields.value.backgroundColor}, ${fields.value.isActive}, ${sortOrder}
                )
                RETURNING id, title, alt_text, link_url, fit_mode, position_mode,
                          background_color, is_active, sort_order, image_name, mime_type,
                          created_at, updated_at
            `;
            await sql`
                UPDATE hero_banner_settings
                SET custom_enabled = TRUE, updated_at = NOW()
                WHERE id = 1
            `;
            return res.status(201).json({ success: true, banner: inserted[0], message: "ব্যানার সফলভাবে যোগ হয়েছে।" });
        } catch (error) {
            console.error("Admin create banner error:", error);
            return bad(res, error.message || "ব্যানার যোগ করা যায়নি।", error.statusCode || 500);
        }
    });
});

app.patch("/api/admin/banners/:id", requireAdmin, imageUploadLimiter, (req, res) => {
    if (!isValidId(String(req.params.id))) return bad(res, "Invalid banner ID.", 400);
    imageUpload.single("image")(req, res, async (uploadError) => {
        if (uploadError) return bad(res, uploadError.message || "Banner upload failed.", uploadError.code === "LIMIT_FILE_SIZE" ? 413 : 400);
        try {
            const fields = bannerFieldsFromRequest(req);
            if (fields.error) return bad(res, fields.error, 400);
            const image = req.file ? await inspectBannerImage(req.file) : null;
            const rows = await sql`
                UPDATE hero_banners
                SET title = ${fields.value.title},
                    alt_text = ${fields.value.altText},
                    link_url = ${fields.value.linkUrl},
                    fit_mode = ${fields.value.fitMode},
                    position_mode = ${fields.value.positionMode},
                    background_color = ${fields.value.backgroundColor},
                    is_active = ${fields.value.isActive},
                    sort_order = COALESCE(${fields.value.sortOrder}, sort_order),
                    image_data = COALESCE(${image ? image.imageData : null}, image_data),
                    mime_type = COALESCE(${image ? image.mimeType : null}, mime_type),
                    image_name = COALESCE(${image ? image.imageName : null}, image_name),
                    updated_at = NOW()
                WHERE id = ${req.params.id}
                RETURNING id, title, alt_text, link_url, fit_mode, position_mode,
                          background_color, is_active, sort_order, image_name, mime_type,
                          created_at, updated_at
            `;
            if (!rows.length) return bad(res, "ব্যানার পাওয়া যায়নি।", 404);
            return res.json({ success: true, banner: rows[0], message: "ব্যানার আপডেট হয়েছে।" });
        } catch (error) {
            console.error("Admin update banner error:", error);
            return bad(res, error.message || "ব্যানার আপডেট করা যায়নি।", error.statusCode || 500);
        }
    });
});

app.delete("/api/admin/banners/:id", requireAdmin, async (req, res) => {
    try {
        if (!isValidId(String(req.params.id))) return bad(res, "Invalid banner ID.", 400);
        const deleted = await sql`
            DELETE FROM hero_banners
            WHERE id = ${req.params.id}
            RETURNING id
        `;
        if (!deleted.length) return bad(res, "ব্যানার পাওয়া যায়নি।", 404);
        return res.json({ success: true, message: "ব্যানার ডিলিট হয়েছে।" });
    } catch (error) {
        console.error("Admin delete banner error:", error);
        return bad(res, "ব্যানার ডিলিট করা যায়নি।", 500);
    }
});

app.patch("/api/admin/banner-settings", requireAdmin, async (req, res) => {
    try {
        if (typeof req.body?.custom_enabled !== "boolean") {
            return bad(res, "Invalid banner display setting.", 400);
        }
        const rows = await sql`
            UPDATE hero_banner_settings
            SET custom_enabled = ${req.body.custom_enabled}, updated_at = NOW()
            WHERE id = 1
            RETURNING custom_enabled
        `;
        return res.json({
            success: true,
            custom_enabled: Boolean(rows[0]?.custom_enabled),
            message: req.body.custom_enabled
                ? "আপনার আপলোড করা ব্যানার চালু হয়েছে।"
                : "ওয়েবসাইটে আগের ডিফল্ট ব্যানার চালু হয়েছে।"
        });
    } catch (error) {
        console.error("Admin banner settings error:", error);
        return bad(res, "ব্যানার সেটিংস পরিবর্তন করা যায়নি।", 500);
    }
});
/* END BAZAR_GHOR_ADMIN_BANNER_EDITOR_V1 */

// CUSTOMER AUTHENTICATION (Bearer token)
// =====================================

function signCustomerToken(customer) {
    return jwt.sign(
        { type: "customer", tv: Number(customer.token_version) || 0 },
        JWT_SECRET,
        { subject: String(customer.id), expiresIn: CUSTOMER_TOKEN_TTL, algorithm: "HS256" }
    );
}

function publicCustomer(c) {
    return {
        id: c.id,
        name: c.name,
        email: c.email,
        phone: c.phone,
        account_type: c.account_type || "customer",
        business_name: c.business_name || "",
        address: c.address || "",
        avatar_data: c.avatar_data || "",
        created_at: c.created_at
    };
}

async function loadCustomerFromRequest(req) {
    const header = req.headers.authorization || "";
    if (!header.startsWith("Bearer ")) return null;

    let decoded;
    try {
        decoded = jwt.verify(header.slice(7), JWT_SECRET, { algorithms: ["HS256"] });
    } catch {
        return null;
    }

    if (!decoded.sub || decoded.type !== "customer") return null;

    const rows = await sql`
        SELECT id, name, email, phone, account_type, business_name,
               address, avatar_data, created_at, token_version, is_archived
        FROM customers
        WHERE id = ${decoded.sub}
          AND password_hash IS NOT NULL
        LIMIT 1
    `;

    if (!rows.length || rows[0].is_archived) return null;
    if (Number(rows[0].token_version) !== Number(decoded.tv)) return null;

    return rows[0];
}

async function requireCustomer(req, res, next) {
    try {
        const customer = await loadCustomerFromRequest(req);
        if (!customer) return bad(res, "Please login first.", 401);
        req.customer = customer;
        return next();
    } catch (error) {
        console.error("Customer authentication error:", error);
        return bad(res, "Authentication service is temporarily unavailable.", 503);
    }
}

async function optionalCustomer(req, res, next) {
    try {
        req.customer = await loadCustomerFromRequest(req);
    } catch (error) {
        console.error("Optional customer auth error:", error);
        req.customer = null;
    }
    next();
}

// =====================================

// =====================================================
// CUSTOMER NOTIFICATION CENTER
// =====================================================

// Create a notification without interrupting the main
// Order / Delivery operation if notification storage fails.

async function sendCustomerWebPush(customerId, title, message, orderId = null) {
    if (!WEB_PUSH_ENABLED || !customerId) {
        return { sent: 0, failed: 0 };
    }

    const subscriptions = await sql`
        SELECT id, endpoint, p256dh, auth
        FROM customer_push_subscriptions
        WHERE customer_id = ${customerId}
    `;

    let sent = 0;
    let failed = 0;

    const payload = JSON.stringify({
        title: String(title || "BAZAR GHOR").slice(0, 120),
        body: String(message || "You have a new notification.").slice(0, 240),
        icon: "/assets/pwa/icon-192.png",
        badge: "/assets/pwa/icon-192.png",
        data: {
            url: "/pages/notifications.html",
            order_id: orderId || null
        }
    });

    for (const sub of subscriptions) {
        try {
            await webpush.sendNotification(
                {
                    endpoint: sub.endpoint,
                    keys: {
                        p256dh: sub.p256dh,
                        auth: sub.auth
                    }
                },
                payload,
                { TTL: 3600, urgency: "normal" }
            );

            sent++;

        } catch (error) {
            failed++;

            const statusCode = Number(error.statusCode || error.status || 0);

            if (statusCode === 404 || statusCode === 410) {
                await sql`
                    DELETE FROM customer_push_subscriptions
                    WHERE id = ${sub.id}
                `.catch(() => null);
            } else {
                console.error(
                    "Web Push delivery failed:",
                    statusCode || "unknown status"
                );
            }
        }
    }

    return { sent, failed };
}
async function createCustomerNotification(
    customerId,
    orderId,
    title,
    message,
    notificationType = "general"
) {
    try {

        if (!customerId) return;

        const cleanTitle = str(title).slice(0, 160);
        const cleanMessage = str(message).slice(0, 2000);
        const cleanType = str(notificationType).slice(0, 40) || "general";

        if (!cleanTitle || !cleanMessage) return;

        await sql`
            INSERT INTO customer_notifications (
                customer_id,
                order_id,
                title,
                message,
                notification_type
            )
            VALUES (
                ${customerId},
                ${orderId || null},
                ${cleanTitle},
                ${cleanMessage},
                ${cleanType}
            )
        `;
        void sendCustomerWebPush(
            customerId,
            cleanTitle,
            cleanMessage,
            orderId || null
        ).catch(error => {
            console.error("Customer Web Push error:", error.message);
        });


    } catch (error) {

        console.error(
            "Customer notification creation error:",
            error.message
        );

    }
}


// GET CUSTOMER NOTIFICATIONS
app.get(
    "/api/customer/notifications",
    requireCustomer,
    async (req, res) => {

        try {

            const requestedLimit = Number(req.query.limit || 50);

            const limit = Number.isInteger(requestedLimit)
                ? Math.min(Math.max(requestedLimit, 1), 100)
                : 50;

            const notifications = await sql`
                SELECT
                    id,
                    order_id,
                    title,
                    message,
                    notification_type,
                    is_read,
                    created_at
                FROM customer_notifications
                WHERE customer_id = ${req.customer.id}
                ORDER BY created_at DESC, id DESC
                LIMIT ${limit}
            `;

            res.setHeader("Cache-Control", "no-store");

            return res.json({
                success: true,
                notifications
            });

        } catch (error) {

            console.error(
                "Customer notifications list error:",
                error
            );

            return bad(
                res,
                "Could not load notifications.",
                500
            );

        }

    }
);


// GET UNREAD NOTIFICATION COUNT
app.get(
    "/api/customer/notifications/unread-count",
    requireCustomer,
    async (req, res) => {

        try {

            const rows = await sql`
                SELECT COUNT(*)::int AS unread_count
                FROM customer_notifications
                WHERE customer_id = ${req.customer.id}
                  AND is_read = FALSE
            `;

            res.setHeader("Cache-Control", "no-store");

            return res.json({
                success: true,
                unread_count: Number(rows[0]?.unread_count || 0)
            });

        } catch (error) {

            console.error("Notification count error:", error);

            return bad(
                res,
                "Could not load notification count.",
                500
            );

        }

    }
);


// MARK ALL NOTIFICATIONS AS READ
app.patch(
    "/api/customer/notifications/read-all",
    requireCustomer,
    async (req, res) => {

        try {

            const rows = await sql`
                UPDATE customer_notifications
                SET is_read = TRUE
                WHERE customer_id = ${req.customer.id}
                  AND is_read = FALSE
                RETURNING id
            `;

            return res.json({
                success: true,
                updated_count: rows.length,
                message: "All notifications marked as read."
            });

        } catch (error) {

            console.error("Mark all notifications error:", error);

            return bad(
                res,
                "Could not update notifications.",
                500
            );

        }

    }
);


// MARK ONE NOTIFICATION AS READ
app.patch(
    "/api/customer/notifications/:id/read",
    requireCustomer,
    async (req, res) => {

        try {

            const id = String(req.params.id);

            if (!isValidId(id)) {
                return bad(res, "Invalid notification ID.");
            }

            const rows = await sql`
                UPDATE customer_notifications
                SET is_read = TRUE
                WHERE id = ${id}
                  AND customer_id = ${req.customer.id}
                RETURNING id
            `;

            if (!rows.length) {
                return bad(
                    res,
                    "Notification not found.",
                    404
                );
            }

            return res.json({
                success: true,
                message: "Notification marked as read."
            });

        } catch (error) {

            console.error("Mark notification read error:", error);

            return bad(
                res,
                "Could not update notification.",
                500
            );

        }

    }
);


// DELETE ONE NOTIFICATION
app.delete(
    "/api/customer/notifications/:id",
    requireCustomer,
    async (req, res) => {

        try {

            const id = String(req.params.id);

            if (!isValidId(id)) {
                return bad(res, "Invalid notification ID.");
            }

            const deleted = await sql`
                DELETE FROM customer_notifications
                WHERE id = ${id}
                  AND customer_id = ${req.customer.id}
                RETURNING id
            `;

            if (!deleted.length) {
                return bad(
                    res,
                    "Notification not found.",
                    404
                );
            }

            return res.json({
                success: true,
                message: "Notification deleted."
            });

        } catch (error) {

            console.error("Notification delete error:", error);

            return bad(
                res,
                "Could not delete notification.",
                500
            );

        }

    }
);

// =====================================================
// END CUSTOMER NOTIFICATION CENTER
// =====================================================


// =====================================================
// ADMIN REAL CUSTOMER NOTIFICATION MANAGEMENT
// =====================================================

// List actual, active customer accounts for the admin.
app.get(
    "/api/admin/notification-recipients",
    requireAdmin,
    async (req, res) => {
        try {
            const requestedLimit = Number(req.query.limit || 300);
            const limit = Number.isInteger(requestedLimit)
                ? Math.min(Math.max(requestedLimit, 1), 500)
                : 300;

            const customers = await sql`
                SELECT id, name, email, phone
                FROM customers
                WHERE is_archived = FALSE
                ORDER BY id DESC
                LIMIT ${limit}
            `;

            res.setHeader("Cache-Control", "no-store");

            return res.json({
                success: true,
                customers
            });
        } catch (error) {
            console.error("Admin notification recipients error:", error);
            return bad(res, "Could not load customer list.", 500);
        }
    }
);


// Admin notification history and single-record cleanup.
app.get("/api/admin/customer-notifications", requireAdmin, async (req, res) => {
    try {
        const requestedLimit = Number(req.query.limit || 100);
        const limit = Number.isInteger(requestedLimit)
            ? Math.min(Math.max(requestedLimit, 1), 200)
            : 100;

        const notifications = await sql`
            SELECT
                n.id,
                n.customer_id,
                c.name AS customer_name,
                n.title,
                n.message,
                n.notification_type,
                n.is_read,
                n.created_at
            FROM customer_notifications n
            LEFT JOIN customers c ON c.id = n.customer_id
            ORDER BY n.created_at DESC, n.id DESC
            LIMIT ${limit}
        `;

        res.setHeader("Cache-Control", "no-store");
        return res.json({ success: true, notifications });
    } catch (error) {
        console.error("Admin notification history error:", error);
        return bad(res, "Could not load notification history.", 500);
    }
});

app.delete("/api/admin/customer-notifications/:id", requireAdmin, async (req, res) => {
    try {
        if (!isValidId(req.params.id)) return bad(res, "Invalid notification ID.");

        const deleted = await sql`
            DELETE FROM customer_notifications
            WHERE id = ${req.params.id}
            RETURNING id
        `;
        if (!deleted.length) return bad(res, "Notification not found.", 404);

        return res.json({
            success: true,
            message: "Notification permanently deleted."
        });
    } catch (error) {
        console.error("Admin delete notification error:", error);
        return bad(res, "Could not delete notification.", 500);
    }
});

// Send a real in-app notification to one customer or all active customers.
app.post(
    "/api/admin/notifications/send",
    requireAdmin,
    async (req, res) => {
        try {
            const target = str(req.body?.target);
            const title = str(req.body?.title);
            const message = str(req.body?.message);
            const notificationType = str(
                req.body?.notification_type || "general"
            );

            const allowedTypes = [
                "general",
                "promotion",
                "order",
                "delivery",
                "payment_update"
            ];

            if (!["single", "all"].includes(target)) {
                return bad(res, "Choose a valid notification recipient.");
            }

            if (!title || title.length > 160) {
                return bad(res, "Title is required and must be within 160 characters.");
            }

            if (!message || message.length > 2000) {
                return bad(res, "Message is required and must be within 2000 characters.");
            }

            if (!allowedTypes.includes(notificationType)) {
                return bad(res, "Invalid notification type.");
            }

            let inserted;

            if (target === "single") {
                const customerId = String(req.body?.customer_id || "");

                if (!isValidId(customerId)) {
                    return bad(res, "Enter a valid customer ID.");
                }

                inserted = await sql`
                    INSERT INTO customer_notifications (
                        customer_id,
                        title,
                        message,
                        notification_type
                    )
                    SELECT
                        id,
                        ${title},
                        ${message},
                        ${notificationType}
                    FROM customers
                    WHERE id = ${customerId}
                      AND is_archived = FALSE
                    RETURNING id, customer_id, created_at
                `;

                if (!inserted.length) {
                    return bad(res, "Active customer not found.", 404);
                }
            } else {
                inserted = await sql`
                    INSERT INTO customer_notifications (
                        customer_id,
                        title,
                        message,
                        notification_type
                    )
                    SELECT
                        id,
                        ${title},
                        ${message},
                        ${notificationType}
                    FROM customers
                    WHERE is_archived = FALSE
                    RETURNING id, customer_id, created_at
                `;

                if (!inserted.length) {
                    return bad(res, "There are no active customers to notify.", 400);
                }
            }

            return res.status(201).json({
                success: true,
                message: "In-app notification saved successfully.",
                recipient_count: inserted.length,
                notifications: inserted
            });

        } catch (error) {
            console.error("Admin notification send error:", error);
            return bad(res, "Could not send notification.", 500);
        }
    }
);

// =====================================================
// END ADMIN REAL CUSTOMER NOTIFICATION MANAGEMENT
// =====================================================

// Password reset is disabled until a verified email provider is configured and the additive migration is applied.
app.use("/api/auth", createPasswordResetRouter({
    sql,
    enabled: String(process.env.PASSWORD_RESET_ENABLED || "").toLowerCase() === "true",
    baseUrl: process.env.APP_BASE_URL || "https://bazar-ghor.onrender.com"
}));

// SUPPLIER AUTHENTICATION + PRODUCT ROUTER
// =====================================

const supplierAuth = createSupplierAuth({ sql, requireAdmin, jwtSecret: JWT_SECRET });
app.use("/api", supplierAuth.router);

app.post("/api/supplier/upload-image", supplierAuth.requireSupplier, requirePermission("products:write-own"), imageUploadLimiter, (req, res) => {
    imageUpload.single("image")(req, res, async (error) => {
        if (error) return bad(res, error.message || "Seller image upload failed.");
        if (!req.file) return bad(res, "Please select an image file.");
        try {
            await verifyUploadedImage(req.file);
            const ext = allowedImageTypes[req.file.mimetype];
            const fileName = "seller-" + String(req.supplier.id) + "-" +
                Date.now() + "-" + crypto.randomBytes(6).toString("hex") + "." + ext;
            const stored = await persistUploadedFile(fileName, req.file.buffer, req.file.mimetype);
            return res.status(201).json({ success: true, url: stored.url });
        } catch (uploadError) {
            console.error("Seller image storage failed:", uploadError);
            return bad(res, "Seller image could not be saved. Check persistent storage configuration.", 503);
        }
    });
});

const marketplaceSellerRouter = createMarketplaceSellerRouter({
    sql,
    requireCustomer,
    requireAdmin,
    clearPublicCache
});
app.use("/api", marketplaceSellerRouter);

app.use(
    "/api/admin",
    createSupplierProductsRouter({
        sql,
        requireAdmin,
        requireSupplier: supplierAuth.requireSupplier,
        requirePermission,
        clearPublicCache
    })
);

app.use(
    "/api",
    createSupplierProductsRouter({
        sql,
        requireAdmin,
        requireSupplier: supplierAuth.requireSupplier,
        clearPublicCache
    })
);

const BAZAR_GHOR_CUSTOMER_PAGES = new Set(["about.html","faq.html","seller-policy.html","privacy-policy.html","terms.html","shipping-policy.html","return-refund-policy.html","store-categories.html","category-products.html","cart.html","notifications.html","my-account.html","wishlist.html","track-order.html","register.html","advanced-product-search.html","customer-support.html","my-support-messages.html","order-invoice.html","product-reviews.html","returns.html","compare-products.html","shop.html","apply-coupon.html","push-notification-settings.html"]);
function injectBazarGhorCustomerNavigation(html) {
    if (!html.includes("BAZAR_GHOR_RESPONSIVE_NAV_V2")) {
        const styleTag = '<link id="bgh-responsive-nav-css" rel="stylesheet" href="/assets/css/responsive-nav.css?v=20261213-form22-compact-nav-1">' +
            '<link id="bgh-brand-system-css" rel="stylesheet" href="/assets/css/brand-system.css?v=20261213-form16-colors-1">' +
            '<meta name="bgh-responsive-nav" content="BAZAR_GHOR_RESPONSIVE_NAV_V2">';
        const scriptTag = '<script src="/assets/js/responsive-primary-nav.js?v=20261213-form22-compact-nav-1" defer></script>';
        const headIndex = html.toLowerCase().lastIndexOf('</head>');
        if (headIndex >= 0) html = html.slice(0, headIndex) + styleTag + '\n' + html.slice(headIndex);
        const bodyIndex = html.toLowerCase().lastIndexOf('</body>');
        if (bodyIndex >= 0) html = html.slice(0, bodyIndex) + scriptTag + '\n' + html.slice(bodyIndex);
    }
    if (!html.includes("/assets/js/assistant-loader.js")) {
        const loader = '<script src="/assets/js/assistant-loader.js?v=20261213-text-and-voice-chat-3" defer></script>';
        const bodyIndex = html.toLowerCase().lastIndexOf('</body>');
        if (bodyIndex >= 0) html = html.slice(0, bodyIndex) + loader + '\n' + html.slice(bodyIndex);
    }
    html = html.replaceAll("brand-system.css?v=20261212-form11-fonts-1", "brand-system.css?v=20261213-form16-colors-1");
    html = html.replaceAll("responsive-nav.css?v=20261212-form9-1", "responsive-nav.css?v=20261213-form22-compact-nav-1");
    html = html.replaceAll("responsive-primary-nav.js?v=20261212-form9-1", "responsive-primary-nav.js?v=20261213-form22-compact-nav-1");
    // Append the latest lightweight visual layer after page-specific legacy CSS.
    if (!html.includes("form15-performance-polish.css")) {
        const link = '<link id="bgh-form15-performance" rel="stylesheet" href="/assets/css/form15-performance-polish.css?v=20261213-form15-polish-1">';
        const headIndex = html.toLowerCase().lastIndexOf("</head>");
        if (headIndex >= 0) html = html.slice(0, headIndex) + link + "\n" + html.slice(headIndex);
    }
    if (!html.includes("futuristic-motion-system.css")) {
        const link = '<link id="bgh-form15-motion-css" rel="stylesheet" href="/assets/css/futuristic-motion-system.css?v=20261213-form15-motion-1">';
        const headIndex = html.toLowerCase().lastIndexOf("</head>");
        if (headIndex >= 0) html = html.slice(0, headIndex) + link + "\n" + html.slice(headIndex);
    }
    if (!html.includes("futuristic-motion-system.js")) {
        const script = '<script src="/assets/js/futuristic-motion-system.js?v=20261213-form15-motion-1" defer></script>';
        const bodyIndex = html.toLowerCase().lastIndexOf("</body>");
        if (bodyIndex >= 0) html = html.slice(0, bodyIndex) + script + "\n" + html.slice(bodyIndex);
    }

    // FORM 24 — keep the grocery theme and lightweight packing animation on customer storefront pages.
    html = html.replace(/cart-bag-animation-v2\.css\?v=[^"'\s]+/g, "cart-bag-animation-v2.css?v=20261213-form24-grocery-1");
    html = html.replace(/cart-bag-animation\.js\?v=[^"'\s]+/g, "cart-bag-animation.js?v=20261213-form24-grocery-1");
    const customerStyleLinks = [
        '<link id="bgh-cart-bag-animation-css" rel="stylesheet" href="/assets/css/cart-bag-animation-v2.css?v=20261213-form24-grocery-1">',
        '<link id="bgh-professional-grocery-refresh-css" rel="stylesheet" href="/assets/css/bgh-professional-grocery-refresh.css?v=20261213-form24-grocery-1">'
    ];
    const customerHeadIndex = html.toLowerCase().lastIndexOf("</head>");
    if (customerHeadIndex >= 0) {
        const missingCustomerStyles = customerStyleLinks.filter(link => !html.includes(link.split(' href=')[1].split('>')[0].replace(/["']/g, "")));
        if (missingCustomerStyles.length) html = html.slice(0, customerHeadIndex) + missingCustomerStyles.join("\n") + "\n" + html.slice(customerHeadIndex);
    }
    if (!html.includes("/assets/js/cart-bag-animation.js")) {
        const bagScript = '<script src="/assets/js/cart-bag-animation.js?v=20261213-form24-grocery-1" defer></script>';
        const customerBodyIndex = html.toLowerCase().lastIndexOf("</body>");
        if (customerBodyIndex >= 0) html = html.slice(0, customerBodyIndex) + bagScript + "\n" + html.slice(customerBodyIndex);
    }

    const groceryThemeMeta = '<meta name="theme-color" content="#14532D">';
    const existingThemeMeta = /<meta\b(?=[^>]*\bname=["']theme-color["'])[^>]*>/i;
    if (existingThemeMeta.test(html)) {
        html = html.replace(existingThemeMeta, groceryThemeMeta);
    } else {
        const themeHeadIndex = html.toLowerCase().lastIndexOf("</head>");
        if (themeHeadIndex >= 0) html = html.slice(0, themeHeadIndex) + groceryThemeMeta + "\n" + html.slice(themeHeadIndex);
    }
    return html;
}
app.get('/pages/:fileName', (req, res, next) => {
    const fileName = path.basename(String(req.params.fileName || ''));
    if (!BAZAR_GHOR_CUSTOMER_PAGES.has(fileName)) return next();
    const pagePath = path.join(__dirname, '..', 'pages', fileName);
    fs.readFile(pagePath, 'utf8', (error, html) => {
        if (error) return next(error);
        res.setHeader('Cache-Control', 'no-cache');
        return res.type('html').send(injectBazarGhorCustomerNavigation(html));
    });
});
// =====================================
// STATIC ASSETS, PAGES AND UPLOADED IMAGES
// =====================================

app.use("/assets", express.static(path.join(__dirname, "..", "assets"), {
    maxAge: "1d",
    etag: true,
    lastModified: true
}));

const ADMIN_ONLY_PAGES = new Set([
    "admin-analytics-demo.html",
    "admin-audit-demo.html",
    "admin-security-demo.html",
    "admin-security.html",
    "admin-team.html",
    "design-system.html",
    "color-health.html",
    "analytics.html",
    "banner-editor.html",
    "coupon-management.html",
    "customers.html",
    "dashboard.html",
    "delivery-management.html",
    "inventory-management.html",
    "inventory.html",
    "launch-checklist.html",
    "marketplace-sellers.html",
    "messages.html",
    "notification-management.html",
    "orders.html",
    "products.html",
    "categories.html",
    "settings.html",
    "returns.html",
    "messages-pro.html",
    "order-management.html",
    "payments.html",
    "product-bulk-management.html",
    "product-qa-admin-demo.html",
    "product-seo-manager.html",
    "reports.html",
    "returns-management.html",
    "review-management.html",
    "security-center.html",
    "services.html",
    "shipping-management.html",
    "stock-movements.html",
    "suppliers.html",
    "support-management.html",
    "assistant-management.html",
    "tracking-management.html"
]);

app.use("/pages", (req, res, next) => {
    let requestedPage;
    try {
        requestedPage = path.basename(decodeURIComponent(req.path || "")).toLowerCase();
    } catch {
        return res.status(400).end();
    }
    if (!ADMIN_ONLY_PAGES.has(requestedPage)) return next();
    return requireAdminPage(req, res, next);
});

function injectBazarGhorAdminBrandSystem(html) {
    html = html.replace(/brand-system\.css\?v=[^"'\\s]+/g, "brand-system.css?v=20261213-form16-colors-1");
    const links = [
        '<link id="bgh-brand-system-css" rel="stylesheet" href="/assets/css/brand-system.css?v=20261213-form16-colors-1">',
        '<link id="bgh-form15-performance" rel="stylesheet" href="/assets/css/form15-performance-polish.css?v=20261213-form15-polish-1">'
    ];
    const headIndex = html.toLowerCase().lastIndexOf('</head>');
    if (headIndex >= 0) {
        const missing = links.filter(link => !html.includes(link.split(' href=')[1].split('>')[0].replace(/["']/g, '')));
        if (missing.length) html = html.slice(0, headIndex) + missing.join("\n") + "\n" + html.slice(headIndex);
    }
    return html;
}
app.get('/pages/:fileName', (req, res, next) => {
    const fileName = path.basename(String(req.params.fileName || '')).toLowerCase();
    if (!ADMIN_ONLY_PAGES.has(fileName)) return next();
    const pagePath = path.join(__dirname, '..', 'pages', fileName);
    fs.readFile(pagePath, 'utf8', (error, html) => {
        if (error) return next(error);
        res.setHeader('Cache-Control', 'no-cache');
        return res.type('html').send(injectBazarGhorAdminBrandSystem(html));
    });
});

// Public HTML pages
app.use("/pages", express.static(path.join(__dirname, "..", "pages"), {
    index: false,
    etag: true,
    lastModified: true
}));

app.use("/uploads", express.static(uploadDirectory, {
    dotfiles: "deny",
    index: false,
    maxAge: "7d",
    etag: true,
    lastModified: true
}));

/* BAZAR_GHOR_PWA_ROUTES_V2 */

// PWA Web App Manifest
app.get("/manifest.webmanifest", (req, res) => {
    res.setHeader("Content-Type", "application/manifest+json; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache");
    return res.sendFile(path.join(__dirname, "..", "manifest.webmanifest"));
});

// PWA install invitation script
app.get("/pwa-install.js", (req, res) => {
    res.setHeader("Content-Type", "application/javascript; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache");
    return res.sendFile(path.join(__dirname, "..", "pwa-install.js"));
});

// Root-scope service worker
app.get("/service-worker.js", (req, res) => {
    res.setHeader("Content-Type", "application/javascript; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Service-Worker-Allowed", "/");
    return res.sendFile(path.join(__dirname, "..", "service-worker.js"));
});

// Offline fallback page
app.get("/offline.html", (req, res) => {
    res.setHeader("Cache-Control", "no-cache");
    return res.sendFile(path.join(__dirname, "..", "offline.html"));
});

// Public SEO product pages and merchant feeds. All fields are sourced from active catalogue rows.
function getPublicBaseUrl() {
    const raw = str(process.env.APP_BASE_URL) || "https://bazar-ghor.onrender.com";
    try {
        const parsed = new URL(raw);
        if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
            return "https://bazar-ghor.onrender.com";
        }
        return parsed.origin;
    } catch {
        return "https://bazar-ghor.onrender.com";
    }
}

function escapeSeoHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[character]);
}

function escapeFeedXml(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;"
    })[character]);
}

function absolutePublicAssetUrl(value, baseUrl) {
    const clean = str(value);
    if (!clean) return "";
    try {
        const parsed = new URL(clean, baseUrl + "/");
        if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return "";
        return parsed.href;
    } catch {
        return "";
    }
}

async function getPublishedCatalogForFeeds(options = {}) {
    const requireImage = options.requireImage !== false;
    const rows = await sql`
        SELECT
            p.id,
            p.name,
            p.description,
            CASE
                WHEN p.discount_enabled = TRUE AND p.discount_percent > 0
                THEN ROUND(p.price * (1 - p.discount_percent / 100.0), 2)
                ELSE p.price
            END AS price,
            p.stock_quantity,
            p.image_url,
            p.image_urls
        FROM products p
        WHERE p.is_active = TRUE
          AND COALESCE(p.is_archived, FALSE) = FALSE
          AND NOT EXISTS (
              SELECT 1
              FROM suppliers marketplace_supplier
              INNER JOIN marketplace_seller_profiles marketplace_profile
                  ON marketplace_profile.id = marketplace_supplier.marketplace_seller_profile_id
              WHERE marketplace_supplier.id = p.supplier_id
                AND (
                    COALESCE(marketplace_profile.status, '') <> 'approved'
                    OR COALESCE(marketplace_supplier.status, '') <> 'active'
                )
          )
        ORDER BY p.id DESC
    `;
    const baseUrl = getPublicBaseUrl();
    return rows.map(row => {
        const gallery = normalizeImageGallery(row.image_urls, row.image_url);
        return {
            id: String(row.id),
            name: str(row.name),
            description: String(row.description || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim(),
            price: Number(row.price),
            stock: Math.max(0, Number(row.stock_quantity) || 0),
            imageUrl: absolutePublicAssetUrl(gallery[0] || row.image_url, baseUrl),
            link: baseUrl + "/product/" + encodeURIComponent(String(row.id))
        };
    }).filter(product => product.id && product.name && Number.isFinite(product.price) && product.price >= 0 && (!requireImage || product.imageUrl));
}

app.get("/product/:id", async (req, res, next) => {
    if (!isValidId(String(req.params.id || ""))) return res.status(404).type("text").send("Product not found.");
    try {
        const rows = await sql`
            SELECT
                p.id,
                p.name,
                p.description,
                CASE
                    WHEN p.discount_enabled = TRUE AND p.discount_percent > 0
                    THEN ROUND(p.price * (1 - p.discount_percent / 100.0), 2)
                    ELSE p.price
                END AS price,
                p.stock_quantity,
                p.image_url,
                p.image_urls
            FROM products p
            WHERE p.id = ${req.params.id}
              AND p.is_active = TRUE
              AND COALESCE(p.is_archived, FALSE) = FALSE
              AND NOT EXISTS (
                  SELECT 1
                  FROM suppliers marketplace_supplier
                  INNER JOIN marketplace_seller_profiles marketplace_profile
                      ON marketplace_profile.id = marketplace_supplier.marketplace_seller_profile_id
                  WHERE marketplace_supplier.id = p.supplier_id
                    AND (
                        COALESCE(marketplace_profile.status, '') <> 'approved'
                        OR COALESCE(marketplace_supplier.status, '') <> 'active'
                    )
              )
            LIMIT 1
        `;
        if (!rows.length) {
            res.setHeader("X-Robots-Tag", "noindex, nofollow");
            return res.status(404).type("text").send("Product not found.");
        }
        const product = rows[0];
        const baseUrl = getPublicBaseUrl();
        const canonicalUrl = baseUrl + "/product/" + encodeURIComponent(String(product.id));
        const gallery = normalizeImageGallery(product.image_urls, product.image_url);
        const imageUrl = absolutePublicAssetUrl(gallery[0] || product.image_url, baseUrl);
        const productName = str(product.name) || "BAZAR GHOR product";
        const description = String(product.description || productName).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 500);
        const price = Number(product.price);
        const inStock = Number(product.stock_quantity) > 0;
        const title = productName + " | BAZAR GHOR";
        const jsonLd = {
            "@context": "https://schema.org",
            "@type": "Product",
            name: productName,
            description: description,
            sku: String(product.id),
            ...(imageUrl ? { image: [imageUrl] } : {}),
            offers: {
                "@type": "Offer",
                url: canonicalUrl,
                priceCurrency: "BDT",
                price: Number.isFinite(price) ? price.toFixed(2) : "0.00",
                availability: inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock"
            }
        };
        const safeJsonLd = JSON.stringify(jsonLd).replace(/</g, "\\u003c");
        const htmlPath = path.join(__dirname, "..", "index.html");
        let html = await fs.promises.readFile(htmlPath, "utf8");
        const replacements = [
            [/<meta name="description"[^>]*>/i, '<meta name="description" content="' + escapeSeoHtml(description) + '">'],
            [/<title>[\s\S]*?<\/title>/i, "<title>" + escapeSeoHtml(title) + "</title>"],
            [/<meta property="og:type"[^>]*>/i, '<meta property="og:type" content="product">'],
            [/<meta property="og:title"[^>]*>/i, '<meta property="og:title" content="' + escapeSeoHtml(title) + '">'],
            [/<meta property="og:description"[^>]*>/i, '<meta property="og:description" content="' + escapeSeoHtml(description) + '">'],
            [/<meta property="og:url"[^>]*>/i, '<meta property="og:url" content="' + escapeSeoHtml(canonicalUrl) + '">'],
            [/<meta name="twitter:card"[^>]*>/i, '<meta name="twitter:card" content="' + (imageUrl ? "summary_large_image" : "summary") + '">'],
            [/<meta name="twitter:title"[^>]*>/i, '<meta name="twitter:title" content="' + escapeSeoHtml(title) + '">'],
            [/<meta name="twitter:description"[^>]*>/i, '<meta name="twitter:description" content="' + escapeSeoHtml(description) + '">'],
            [/<link rel="canonical"[^>]*>/i, '<link rel="canonical" href="' + escapeSeoHtml(canonicalUrl) + '">']
        ];
        for (const [pattern, replacement] of replacements) html = html.replace(pattern, replacement);
        const imageTags = imageUrl
            ? '<meta property="og:image" content="' + escapeSeoHtml(imageUrl) + '">' +
              '<meta name="twitter:image" content="' + escapeSeoHtml(imageUrl) + '">'
            : "";
        html = html.replace(/<meta property="og:url"[^>]*>/i, match => match + imageTags);
        html = html.replace("</head>", '<script id="bazar-product-jsonld" type="application/ld+json">' + safeJsonLd + '</script>\n</head>');
        res.setHeader("Cache-Control", "no-cache");
        return res.type("html").send(injectBazarGhorCustomerNavigation(html));
    } catch (error) {
        console.error("Public SEO product page error:", error.message);
        return next(error);
    }
});

app.get("/feeds/google-products.xml", async (req, res) => {
    try {
        const products = await getPublishedCatalogForFeeds();
        const baseUrl = getPublicBaseUrl();
        const items = products.map(product => {
            const availability = product.stock > 0 ? "in_stock" : "out_of_stock";
            return "<item>" +
                "<g:id>" + escapeFeedXml(product.id) + "</g:id>" +
                "<g:title>" + escapeFeedXml(product.name) + "</g:title>" +
                "<g:description>" + escapeFeedXml(product.description || product.name) + "</g:description>" +
                "<g:link>" + escapeFeedXml(product.link) + "</g:link>" +
                "<g:image_link>" + escapeFeedXml(product.imageUrl) + "</g:image_link>" +
                "<g:availability>" + availability + "</g:availability>" +
                "<g:price>" + product.price.toFixed(2) + " BDT</g:price>" +
                "</item>";
        }).join("");
        const xml = '<?xml version="1.0" encoding="UTF-8"?>' +
            '<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel>' +
            "<title>BAZAR GHOR Products</title>" +
            "<link>" + escapeFeedXml(baseUrl) + "</link>" +
            "<description>Live published products from BAZAR GHOR.</description>" +
            items + "</channel></rss>";
        res.setHeader("Cache-Control", "public, max-age=300, stale-while-revalidate=600");
        return res.type("application/rss+xml; charset=utf-8").send(xml);
    } catch (error) {
        console.error("Google product feed error:", error.message);
        return res.status(503).type("text").send("Product feed temporarily unavailable.");
    }
});

app.get("/feeds/facebook-products.csv", async (req, res) => {
    try {
        const products = await getPublishedCatalogForFeeds();
        const csvValue = value => '"' + String(value ?? "").replace(/"/g, '""') + '"';
        const rows = [["id", "title", "description", "availability", "price", "link", "image_link"]];
        for (const product of products) {
            rows.push([
                product.id,
                product.name,
                product.description || product.name,
                product.stock > 0 ? "in stock" : "out of stock",
                product.price.toFixed(2) + " BDT",
                product.link,
                product.imageUrl
            ]);
        }
        const csv = "\uFEFF" + rows.map(row => row.map(csvValue).join(",")).join("\r\n");
        res.setHeader("Cache-Control", "public, max-age=300, stale-while-revalidate=600");
        res.setHeader("Content-Disposition", 'inline; filename="bazar-ghor-facebook-products.csv"');
        return res.type("text/csv; charset=utf-8").send(csv);
    } catch (error) {
        console.error("Facebook product feed error:", error.message);
        return res.status(503).type("text").send("Product feed temporarily unavailable.");
    }
});

app.get("/sitemap.xml", async (req, res) => {
    try {
        const baseUrl = getPublicBaseUrl();
        const staticPaths = [
            "/", "/pages/about.html", "/pages/faq.html", "/pages/shop.html",
            "/pages/shipping-policy.html", "/pages/return-refund-policy.html",
            "/pages/privacy-policy.html", "/pages/terms.html", "/pages/store-categories.html"
        ];
        const products = await getPublishedCatalogForFeeds({ requireImage: false });
        const locations = [...new Set([
            ...staticPaths.map(route => baseUrl + route),
            ...products.map(product => product.link)
        ])];
        const xml = '<?xml version="1.0" encoding="UTF-8"?>' +
            '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
            locations.map(location => "<url><loc>" + escapeFeedXml(location) + "</loc></url>").join("") +
            "</urlset>";
        res.setHeader("Cache-Control", "public, max-age=300, stale-while-revalidate=600");
        return res.type("application/xml; charset=utf-8").send(xml);
    } catch (error) {
        console.error("Sitemap generation error:", error.message);
        return res.status(503).type("text").send("Sitemap temporarily unavailable.");
    }
});

app.get("/robots.txt", (req, res) => {
    const baseUrl = getPublicBaseUrl();
    const body = [
        "User-agent: *",
        "Allow: /",
        "",
        "# Private administration and customer account pages",
        "Disallow: /pages/admin.html",
        "Disallow: /pages/admin-security.html",
        "Disallow: /pages/dashboard.html",
        "Disallow: /pages/customers.html",
        "Disallow: /pages/messages.html",
        "Disallow: /pages/orders.html",
        "Disallow: /pages/supplier-login.html",
        "Disallow: /pages/supplier-dashboard.html",
        "Disallow: /api/",
        "",
        "Sitemap: " + baseUrl + "/sitemap.xml",
        ""
    ].join("\n");
    res.setHeader("Cache-Control", "public, max-age=300");
    return res.type("text/plain; charset=utf-8").send(body);
});

app.get("/", (req, res, next) => {
    res.setHeader("Cache-Control", "no-cache");
    const homePage = path.join(__dirname, "..", "index.html");
    fs.readFile(homePage, "utf8", (error, html) => {
        if (error) return next(error);
        return res.type("html").send(injectBazarGhorCustomerNavigation(html));
    });
});


// =====================================
// HEALTH CHECK
// =====================================

// Lightweight liveness endpoint for Render. It deliberately does not query Neon.
app.get("/healthz", (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).json({ status: "ok" });
});

app.get("/api/health", (req, res) => {
    res.json({ success: true, message: "Backend is running." });
});

app.get("/api/health/db", async (req, res) => {
    try {
        const time = await testConnection();
        res.json({ success: true, message: "Database connected.", database_time: time });
    } catch (error) {
        console.error("DB health check error:", error);
        bad(res, "Database connection failed.", 503);
    }
});

// =====================================
// DATABASE MIGRATIONS (safe to run on every start; old data is kept)
// =====================================

async function step(label, fn) {
    try {
        await fn();
    } catch (error) {
        console.error(`Migration step failed [${label}]:`, error);
        throw new Error(
            `Database migration step failed [${label}].`,
            { cause: error }
        );
    }
}

async function runOnce(name, fn) {
    try {
        const done = await sql`
            SELECT 1
            FROM schema_migrations
            WHERE name = ${name}
            LIMIT 1
        `;

        if (done.length) return;

        await fn();

        await sql`
            INSERT INTO schema_migrations (name)
            VALUES (${name})
            ON CONFLICT DO NOTHING
        `;
    } catch (error) {
        console.error(`One-time migration failed [${name}]:`, error);
        throw new Error(
            `One-time database migration failed [${name}].`,
            { cause: error }
        );
    }
}

async function runMigrations() {
    await step("schema_migrations", () => sql`
        CREATE TABLE IF NOT EXISTS schema_migrations (
            name TEXT PRIMARY KEY,
            applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )`);


    // ---- Persistent homepage banner editor (image bytes live in Neon, not the ephemeral web disk) ----
    await step("hero_banner_settings table", async () => {
        await sql`
            CREATE TABLE IF NOT EXISTS hero_banner_settings (
                id SMALLINT PRIMARY KEY CHECK (id = 1),
                custom_enabled BOOLEAN NOT NULL DEFAULT FALSE,
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            )
        `;
        await sql`
            INSERT INTO hero_banner_settings (id, custom_enabled)
            VALUES (1, FALSE)
            ON CONFLICT (id) DO NOTHING
        `;
    });

    await step("hero_banners table", () => sql`
        CREATE TABLE IF NOT EXISTS hero_banners (
            id BIGSERIAL PRIMARY KEY,
            title VARCHAR(120) NOT NULL,
            alt_text VARCHAR(240) NOT NULL DEFAULT '',
            link_url TEXT NOT NULL DEFAULT '',
            image_data TEXT NOT NULL,
            mime_type VARCHAR(40) NOT NULL,
            image_name VARCHAR(255) NOT NULL DEFAULT '',
            fit_mode VARCHAR(12) NOT NULL DEFAULT 'contain'
                CHECK (fit_mode IN ('contain', 'cover')),
            position_mode VARCHAR(24) NOT NULL DEFAULT 'center center'
                CHECK (position_mode IN ('center center', 'top center', 'bottom center', 'left center', 'right center')),
            background_color VARCHAR(7) NOT NULL DEFAULT '#102b2c',
            is_active BOOLEAN NOT NULL DEFAULT TRUE,
            sort_order INTEGER NOT NULL DEFAULT 0,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
    `);

    await step("hero_banners responsive image columns", async () => {
        await sql`ALTER TABLE hero_banners ADD COLUMN IF NOT EXISTS mobile_image_data TEXT`;
        await sql`ALTER TABLE hero_banners ADD COLUMN IF NOT EXISTS mobile_mime_type VARCHAR(40)`;
        await sql`ALTER TABLE hero_banners ADD COLUMN IF NOT EXISTS mobile_image_name VARCHAR(255)`;
    });

    await step("hero_banners sort index", () => sql`
        CREATE INDEX IF NOT EXISTS idx_hero_banners_active_order
        ON hero_banners(is_active, sort_order, id)
    `);

    // ---- admin_activity_logs table ----
    await step("admin_activity_logs table", () => sql`
        CREATE TABLE IF NOT EXISTS admin_activity_logs (
            id BIGSERIAL PRIMARY KEY,
            admin_id BIGINT,
            admin_email TEXT,
            action VARCHAR(100) NOT NULL,
            http_method VARCHAR(12),
            request_path TEXT,
            status_code INTEGER,
            ip_hash VARCHAR(128),
            user_agent TEXT,
            details JSONB NOT NULL DEFAULT '{}'::jsonb,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
    `);

    await step("admin_activity_logs date index", () => sql`
        CREATE INDEX IF NOT EXISTS idx_admin_audit_created
        ON admin_activity_logs(created_at DESC)
    `);

    await step("admin_activity_logs admin index", () => sql`
        CREATE INDEX IF NOT EXISTS idx_admin_audit_admin
        ON admin_activity_logs(admin_id, created_at DESC)
    `);

    await step("admin_activity_logs action index", () => sql`
        CREATE INDEX IF NOT EXISTS idx_admin_audit_action
        ON admin_activity_logs(action, created_at DESC)
    `);
// ---- customers: password login ----
    await step("customers.password_hash", () => sql`ALTER TABLE customers ADD COLUMN IF NOT EXISTS password_hash TEXT`);
    await step("customers.token_version", () => sql`ALTER TABLE customers ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 0`);
    await step("customers.address", () => sql`ALTER TABLE customers ADD COLUMN IF NOT EXISTS address TEXT`);
    await step("customers.avatar_data", () => sql`ALTER TABLE customers ADD COLUMN IF NOT EXISTS avatar_data TEXT`);
    await step("customer_wishlist table", () => sql`
        CREATE TABLE IF NOT EXISTS customer_wishlist (
            customer_id BIGINT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
            product_id BIGINT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            PRIMARY KEY (customer_id, product_id)
        )
    `);
    await step("customer_store_follows table", () => sql`
        CREATE TABLE IF NOT EXISTS customer_store_follows (
            customer_id BIGINT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
            seller_id BIGINT NOT NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            PRIMARY KEY (customer_id, seller_id)
        )
    `);
    await step("customers.last_login_at", () => sql`ALTER TABLE customers ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ`);

    // Customer multiple delivery addresses
    await step("customer_addresses table", () => sql`
        CREATE TABLE IF NOT EXISTS customer_addresses (
            id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
            customer_id BIGINT NOT NULL
                REFERENCES customers(id) ON DELETE CASCADE,
            label VARCHAR(50) NOT NULL DEFAULT 'Home',
            recipient_name VARCHAR(150) NOT NULL,
            phone VARCHAR(30) NOT NULL,
            address_line TEXT NOT NULL,
            is_default BOOLEAN NOT NULL DEFAULT FALSE,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
    `);

    await step("customer_addresses customer index", () => sql`
        CREATE INDEX IF NOT EXISTS idx_customer_addresses_customer
        ON customer_addresses(customer_id)
    `);

    await step("customer_addresses default index", () => sql`
        CREATE UNIQUE INDEX IF NOT EXISTS idx_customer_addresses_one_default
        ON customer_addresses(customer_id)
        WHERE is_default = TRUE
    `);
    await step("customers.is_archived", async () => {
        await sql`ALTER TABLE customers ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT FALSE`;
        await sql`UPDATE customers SET is_archived = FALSE WHERE is_archived IS NULL`;
        await sql`ALTER TABLE customers ALTER COLUMN is_archived SET DEFAULT FALSE`;
        await sql`ALTER TABLE customers ALTER COLUMN is_archived SET NOT NULL`;
    });
    await step("idx customers archived", () => sql`CREATE INDEX IF NOT EXISTS idx_customers_is_archived ON customers (is_archived)`);
    await step("idx customers email", () => sql`CREATE INDEX IF NOT EXISTS idx_customers_email_lower ON customers (LOWER(email))`);
    await step("idx customers phone", () => sql`CREATE INDEX IF NOT EXISTS idx_customers_phone ON customers (phone)`);
    await step("customers.account_type and business_name", async () => {
        await sql`ALTER TABLE customers ADD COLUMN IF NOT EXISTS account_type VARCHAR(20) NOT NULL DEFAULT 'customer'`;
        await sql`ALTER TABLE customers ADD COLUMN IF NOT EXISTS business_name VARCHAR(180)`;
        await sql`UPDATE customers SET account_type = 'customer' WHERE account_type IS NULL OR account_type NOT IN ('customer','business')`;
        // Account type is validated by the registration API. Keep this migration
        // compatible with Neon tagged-template execution (no dynamic DO block).
        await sql`CREATE INDEX IF NOT EXISTS idx_customers_account_type ON customers(account_type, is_archived)`;
    });


    await runOnce("customers_account_status_updated_at_v1", async () => {
        await sql`ALTER TABLE customers ADD COLUMN IF NOT EXISTS account_status VARCHAR(20)`;
        await sql`ALTER TABLE customers ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ`;
        await sql`UPDATE customers SET account_status = 'active' WHERE account_status IS NULL OR account_status NOT IN ('active','inactive','blocked')`;
        await sql`UPDATE customers SET updated_at = COALESCE(updated_at, created_at, NOW()) WHERE updated_at IS NULL`;
        await sql`ALTER TABLE customers ALTER COLUMN account_status SET DEFAULT 'active'`;
        await sql`ALTER TABLE customers ALTER COLUMN account_status SET NOT NULL`;
        await sql`ALTER TABLE customers ALTER COLUMN updated_at SET DEFAULT NOW()`;
        await sql`ALTER TABLE customers ALTER COLUMN updated_at SET NOT NULL`;
        await sql`ALTER TABLE customers DROP CONSTRAINT IF EXISTS customers_account_status_check`;
        await sql`ALTER TABLE customers ADD CONSTRAINT customers_account_status_check CHECK (account_status IN ('active','inactive','blocked'))`;
    });


    // ---- customer notifications ----
    await step("customer_notifications table", () => sql`
        CREATE TABLE IF NOT EXISTS customer_notifications (
            id BIGSERIAL PRIMARY KEY,
            customer_id BIGINT NOT NULL
                REFERENCES customers(id) ON DELETE CASCADE,
            order_id BIGINT
                REFERENCES orders(id) ON DELETE SET NULL,
            title VARCHAR(160) NOT NULL,
            message TEXT NOT NULL,
            notification_type VARCHAR(40) NOT NULL DEFAULT 'general',
            is_read BOOLEAN NOT NULL DEFAULT FALSE,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
    `);

    await step("customer_notifications customer index", () => sql`
        CREATE INDEX IF NOT EXISTS idx_customer_notifications_customer_date
        ON customer_notifications(customer_id, created_at DESC)
    `);

    await step("customer_notifications unread index", () => sql`
        CREATE INDEX IF NOT EXISTS idx_customer_notifications_unread
        ON customer_notifications(customer_id, is_read)
        WHERE is_read = FALSE
    `);

// BAZAR_GHOR_RETURN_REFUND_V1_MIGRATION
await step("return_requests table", () => sql`
    CREATE TABLE IF NOT EXISTS return_requests (
        id BIGSERIAL PRIMARY KEY,
        order_id BIGINT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
        order_item_id BIGINT NOT NULL REFERENCES order_items(id) ON DELETE CASCADE,
        customer_id BIGINT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
        product_id BIGINT,
        product_name TEXT NOT NULL,
        quantity INTEGER NOT NULL CHECK (quantity > 0),
        unit_price NUMERIC(12,2) NOT NULL CHECK (unit_price >= 0),
        requested_amount NUMERIC(12,2) NOT NULL CHECK (requested_amount >= 0),
        reason VARCHAR(60) NOT NULL,
        request_details TEXT,
        status VARCHAR(30) NOT NULL DEFAULT 'requested'
            CHECK (status IN (
                'requested',
                'under_review',
                'approved',
                'rejected',
                'item_received',
                'refund_pending',
                'refunded'
            )),
        admin_note TEXT,
        reviewed_by BIGINT,
        reviewed_at TIMESTAMPTZ,
        refund_method VARCHAR(40),
        refund_reference VARCHAR(160),
        refund_confirmed_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
`);

await step("return_requests open item index", () => sql`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_return_requests_open_item
    ON return_requests(order_item_id)
    WHERE status <> 'rejected'
`);

await step("return_requests customer index", () => sql`
    CREATE INDEX IF NOT EXISTS idx_return_requests_customer
    ON return_requests(customer_id, created_at DESC)
`);

await step("return_requests status index", () => sql`
    CREATE INDEX IF NOT EXISTS idx_return_requests_status
    ON return_requests(status, created_at DESC)
`);
// END BAZAR_GHOR_RETURN_REFUND_V1_MIGRATION

    // ---- customer web push subscriptions ----
    await step("customer_push_subscriptions table", () => sql`
        CREATE TABLE IF NOT EXISTS customer_push_subscriptions (
            id BIGSERIAL PRIMARY KEY,
            customer_id BIGINT NOT NULL
                REFERENCES customers(id) ON DELETE CASCADE,
            endpoint TEXT NOT NULL UNIQUE,
            p256dh TEXT NOT NULL,
            auth TEXT NOT NULL,
            user_agent TEXT,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            last_used_at TIMESTAMPTZ
        )
    `);

    await step("customer_push_subscriptions customer index", () => sql`
        CREATE INDEX IF NOT EXISTS idx_customer_push_subscriptions_customer
        ON customer_push_subscriptions(customer_id)
    `);
// Additive compatibility metadata for existing production orders.
    // This does not change order creation, checkout, payment status or gateway logic.
    await step("orders.updated_at", () => sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`);
    // ---- orders: approval + delivery + GPS/courier + payment verification ----
    await step("orders.approval_status", () => sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS approval_status TEXT NOT NULL DEFAULT 'pending'`);
    await step("orders.approval_note", () => sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS approval_note TEXT`);
    await step("orders.approved_at", () => sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ`);
    await step("orders.approved_by", () => sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS approved_by TEXT`);
    await step("orders.delivery_status", () => sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_status TEXT NOT NULL DEFAULT 'pending'`);
    await step("orders.delivery_charge", () => sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_charge NUMERIC(12,2) NOT NULL DEFAULT 0`);
    await step("orders.delivery_location", () => sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_location TEXT`);
    await step("orders.delivery_note", () => sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_note TEXT`);
    await step("orders.tracking_number", () => sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS tracking_number TEXT`);
    await step("orders.tracking_info", () => sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS tracking_info TEXT`);
    await step("orders.courier_name", () => sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS courier_name TEXT`);
    await step("orders.courier_api_ref", () => sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS courier_api_ref TEXT`);
    await step("orders.gps_lat", () => sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS gps_lat DOUBLE PRECISION`);
    await step("orders.gps_lng", () => sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS gps_lng DOUBLE PRECISION`);
    await step("orders.gps_updated_at", () => sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS gps_updated_at TIMESTAMPTZ`);
    await step("orders.delivered_at", () => sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMPTZ`);
    await step("orders.delivery_updated_at", () => sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_updated_at TIMESTAMPTZ`);
    await step("orders.delivery_name", () => sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_name TEXT`);
    await step("orders.delivery_phone", () => sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_phone TEXT`);
    await step("orders.supplier_id", () => sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS supplier_id BIGINT`);
    await step("orders.supplier_progress", () => sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS supplier_progress TEXT`);
    await step("orders.supplier_note", () => sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS supplier_note TEXT`);
    await step("orders.supplier_updated_at", () => sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS supplier_updated_at TIMESTAMPTZ`);
    await step("orders.payment_verified_at", () => sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_verified_at TIMESTAMPTZ`);
    await step("orders.payment_verified_by", () => sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_verified_by TEXT`);
    await step("orders.payment_note", () => sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_note TEXT`);
    await step("orders.is_archived", () => sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT FALSE`);
    await step("products archive and order hidden flags", async () => {
        await sql`ALTER TABLE products ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT FALSE`;
        await sql`ALTER TABLE products ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ`;
        await sql`ALTER TABLE products ADD COLUMN IF NOT EXISTS archived_by BIGINT`;

        await sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT FALSE`;
        await sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ`;
        await sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS deleted_by BIGINT`;
        await sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_history_hidden BOOLEAN NOT NULL DEFAULT FALSE`;
        await sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_history_hidden_at TIMESTAMPTZ`;
        await sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_history_hidden_by BIGINT`;

        // Products already inactive on the public store belong in the archive,
        // but remain recoverable from the admin panel.
        await sql`
            UPDATE products
            SET is_archived = TRUE,
                archived_at = COALESCE(archived_at, NOW())
            WHERE is_active = FALSE
              AND COALESCE(is_archived, FALSE) = FALSE
        `;
    });
    await step("idx products is_archived", () => sql`CREATE INDEX IF NOT EXISTS idx_products_is_archived ON products (is_archived)`);
    await step("idx orders is_deleted", () => sql`CREATE INDEX IF NOT EXISTS idx_orders_is_deleted ON orders (is_deleted)`);
    await step("idx orders payment history hidden", () => sql`CREATE INDEX IF NOT EXISTS idx_orders_payment_history_hidden ON orders (payment_history_hidden)`);
    await step("idx orders customer", () => sql`CREATE INDEX IF NOT EXISTS idx_orders_customer_id ON orders (customer_id)`);
    await step("idx orders tracking", () => sql`CREATE INDEX IF NOT EXISTS idx_orders_tracking_number ON orders (tracking_number)`);
    // ================================================
    // SUPPLIER ORDER MANAGEMENT - DATABASE MIGRATIONS
    // ================================================

    await step("orders core data columns", async () => {
        await sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS customer_name VARCHAR(150)`;
        await sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS customer_phone VARCHAR(30)`;
        await sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS customer_email VARCHAR(255)`;
        await sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS shipping_address TEXT`;
        await sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS subtotal NUMERIC(12,2) NOT NULL DEFAULT 0`;
        await sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_method VARCHAR(30) NOT NULL DEFAULT 'cod'`;
        await sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_reference TEXT`;
        await sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS note TEXT`;
        await sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT FALSE`;
    });

    await step("order_items base table", async () => {
        await sql`
            CREATE TABLE IF NOT EXISTS order_items (
                id BIGSERIAL PRIMARY KEY,
                order_id BIGINT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
                product_id BIGINT REFERENCES products(id) ON DELETE SET NULL,
                product_name VARCHAR(200),
                quantity INTEGER NOT NULL DEFAULT 1,
                unit_price NUMERIC(12,2) NOT NULL DEFAULT 0,
                line_total NUMERIC(12,2) NOT NULL DEFAULT 0,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            )
        `;

        await sql`ALTER TABLE order_items ADD COLUMN IF NOT EXISTS product_name VARCHAR(200)`;
        await sql`ALTER TABLE order_items ADD COLUMN IF NOT EXISTS quantity INTEGER NOT NULL DEFAULT 1`;
        await sql`ALTER TABLE order_items ADD COLUMN IF NOT EXISTS unit_price NUMERIC(12,2) NOT NULL DEFAULT 0`;
        await sql`ALTER TABLE order_items ADD COLUMN IF NOT EXISTS line_total NUMERIC(12,2) NOT NULL DEFAULT 0`;
        await sql`ALTER TABLE order_items ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`;
    });

    await step("order_items product image snapshot column", () => sql`
        ALTER TABLE order_items
        ADD COLUMN IF NOT EXISTS product_image_url TEXT
    `);

    await runOnce("order_item_product_image_snapshot_v1", async () => {
        await sql`
            UPDATE order_items oi
            SET product_image_url = NULLIF(p.image_url, '')
            FROM products p
            WHERE p.id = oi.product_id
              AND COALESCE(oi.product_image_url, '') = ''
        `;
    });

    await step("suppliers directory table", () => sql`
        CREATE TABLE IF NOT EXISTS suppliers (
            id BIGSERIAL PRIMARY KEY,
            supplier_name VARCHAR(150) NOT NULL,
            business_name VARCHAR(180),
            phone VARCHAR(30),
            whatsapp VARCHAR(30),
            district VARCHAR(100),
            address TEXT,
            status VARCHAR(20) NOT NULL DEFAULT 'active',
            notes TEXT,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
    `);

    await step("supplier_users table", () => sql`
        CREATE TABLE IF NOT EXISTS supplier_users (
            id BIGSERIAL PRIMARY KEY,
            supplier_id BIGINT NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
            username VARCHAR(100) NOT NULL UNIQUE,
            password_hash TEXT NOT NULL,
            is_active BOOLEAN NOT NULL DEFAULT TRUE,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
    `);

    await step("supplier_products table", () => sql`
        CREATE TABLE IF NOT EXISTS supplier_products (
            id BIGSERIAL PRIMARY KEY,
            supplier_id BIGINT NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
            product_id BIGINT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
            supplier_cost NUMERIC(12,2) NOT NULL DEFAULT 0,
            selling_price NUMERIC(12,2) NOT NULL DEFAULT 0,
            delivery_cost NUMERIC(12,2) NOT NULL DEFAULT 0,
            other_cost NUMERIC(12,2) NOT NULL DEFAULT 0,
            stock_available INTEGER NOT NULL DEFAULT 0,
            sku VARCHAR(100),
            proposed_selling_price NUMERIC(12,2),
            approval_status VARCHAR(30) NOT NULL DEFAULT 'pending',
            admin_approval_note TEXT,
            bazar_ghor_profit_percentage NUMERIC(6,2) NOT NULL DEFAULT 0,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            UNIQUE (supplier_id, product_id)
        )
    `);

    await step("supplier_products compatibility columns", async () => {
        await sql`ALTER TABLE supplier_products ADD COLUMN IF NOT EXISTS supplier_cost NUMERIC(12,2) NOT NULL DEFAULT 0`;
        await sql`ALTER TABLE supplier_products ADD COLUMN IF NOT EXISTS selling_price NUMERIC(12,2) NOT NULL DEFAULT 0`;
        await sql`ALTER TABLE supplier_products ADD COLUMN IF NOT EXISTS delivery_cost NUMERIC(12,2) NOT NULL DEFAULT 0`;
        await sql`ALTER TABLE supplier_products ADD COLUMN IF NOT EXISTS other_cost NUMERIC(12,2) NOT NULL DEFAULT 0`;
        await sql`ALTER TABLE supplier_products ADD COLUMN IF NOT EXISTS stock_available INTEGER NOT NULL DEFAULT 0`;
        await sql`ALTER TABLE supplier_products ADD COLUMN IF NOT EXISTS sku VARCHAR(100)`;
        await sql`ALTER TABLE supplier_products ADD COLUMN IF NOT EXISTS proposed_selling_price NUMERIC(12,2)`;
        await sql`ALTER TABLE supplier_products ADD COLUMN IF NOT EXISTS approval_status VARCHAR(30) NOT NULL DEFAULT 'pending'`;
        await sql`ALTER TABLE supplier_products ADD COLUMN IF NOT EXISTS admin_approval_note TEXT`;
        await sql`ALTER TABLE supplier_products ADD COLUMN IF NOT EXISTS bazar_ghor_profit_percentage NUMERIC(6,2) NOT NULL DEFAULT 0`;
        await sql`ALTER TABLE supplier_products ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`;
        await sql`ALTER TABLE supplier_products ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`;
    });

    await step("supplier_order_handoffs table", () => sql`
        CREATE TABLE IF NOT EXISTS supplier_order_handoffs (
            id BIGSERIAL PRIMARY KEY,
            order_id BIGINT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
            order_item_id BIGINT NOT NULL REFERENCES order_items(id) ON DELETE CASCADE,
            supplier_id BIGINT NOT NULL REFERENCES suppliers(id),
            supplier_product_id BIGINT NOT NULL REFERENCES supplier_products(id),
            quantity INTEGER NOT NULL CHECK (quantity > 0),
            unit_price NUMERIC(12,2) NOT NULL DEFAULT 0,
            subtotal NUMERIC(12,2) NOT NULL DEFAULT 0,
            status VARCHAR(30) NOT NULL DEFAULT 'sent',
            supplier_response_note TEXT,
            admin_note TEXT,
            delivery_status VARCHAR(40) NOT NULL DEFAULT 'not_started',
            delivery_note TEXT,
            sent_by_admin_id BIGINT,
            sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            responded_at TIMESTAMPTZ,
            reviewed_at TIMESTAMPTZ,
            delivery_updated_at TIMESTAMPTZ,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
    `);

    // Permit multiple historical handoffs, but only one active handoff per order item.
    await runOnce("supplier_handoff_reassignment_v1", async () => {
        // Create replacement indexes before dropping the old UNIQUE constraint.
        await sql`
            CREATE UNIQUE INDEX IF NOT EXISTS idx_supplier_handoffs_one_active_per_item
            ON supplier_order_handoffs(order_item_id)
            WHERE status IN ('sent', 'accepted', 'rejected', 'admin_approved')
        `;

        await sql`
            CREATE INDEX IF NOT EXISTS idx_supplier_handoffs_item_supplier_status
            ON supplier_order_handoffs(order_item_id, supplier_id, status)
        `;

        await sql`
            ALTER TABLE supplier_order_handoffs
            DROP CONSTRAINT IF EXISTS supplier_order_handoffs_order_item_id_key
        `;
    });

    // Add detail columns missing from older supplier handoff tables.
    await runOnce("supplier_handoff_detail_columns_v1", async () => {
        await sql`ALTER TABLE supplier_order_handoffs ADD COLUMN IF NOT EXISTS quantity INTEGER`;
        await sql`ALTER TABLE supplier_order_handoffs ADD COLUMN IF NOT EXISTS unit_price NUMERIC(12,2) NOT NULL DEFAULT 0`;
        await sql`ALTER TABLE supplier_order_handoffs ADD COLUMN IF NOT EXISTS subtotal NUMERIC(12,2) NOT NULL DEFAULT 0`;
        await sql`ALTER TABLE supplier_order_handoffs ADD COLUMN IF NOT EXISTS sent_by_admin_id BIGINT`;

        // Backfill existing handoffs from their original order items.
        await sql`
            UPDATE supplier_order_handoffs h
            SET quantity = oi.quantity,
                unit_price = oi.unit_price,
                subtotal = oi.line_total
            FROM order_items oi
            WHERE oi.id = h.order_item_id
        `;

        await sql`
            ALTER TABLE supplier_order_handoffs
                ALTER COLUMN quantity SET NOT NULL,
                ALTER COLUMN unit_price SET DEFAULT 0,
                ALTER COLUMN unit_price SET NOT NULL,
                ALTER COLUMN subtotal SET DEFAULT 0,
                ALTER COLUMN subtotal SET NOT NULL
        `;

        const quantityConstraint = await sql`
            SELECT 1
            FROM pg_constraint
            WHERE conname = 'supplier_order_handoffs_quantity_check'
              AND conrelid = 'public.supplier_order_handoffs'::regclass
            LIMIT 1
        `;

        if (!quantityConstraint.length) {
            await sql`
                ALTER TABLE supplier_order_handoffs
                ADD CONSTRAINT supplier_order_handoffs_quantity_check
                CHECK (quantity > 0)
            `;
        }
    });
    await step("supplier handoff indexes", async () => {
        await sql`
            CREATE INDEX IF NOT EXISTS idx_supplier_handoffs_supplier_status
            ON supplier_order_handoffs(supplier_id, status, sent_at DESC)
        `;

        await sql`
            CREATE INDEX IF NOT EXISTS idx_supplier_handoffs_order
            ON supplier_order_handoffs(order_id)
        `;

        await sql`
            CREATE INDEX IF NOT EXISTS idx_supplier_users_supplier
            ON supplier_users(supplier_id)
        `;
    });

    // END SUPPLIER ORDER MANAGEMENT MIGRATIONS

    // BAZAR GHOR RETURNS REFUNDS MODULE
    // Ensure order_items has a stable unique ID.
    await step("returns: order_items compatibility", async () => {

        await sql`
            CREATE TABLE IF NOT EXISTS order_items (
                id BIGSERIAL PRIMARY KEY,
                order_id BIGINT NOT NULL
                    REFERENCES orders(id) ON DELETE CASCADE,
                product_id BIGINT,
                product_name TEXT NOT NULL,
                quantity INTEGER NOT NULL CHECK (quantity > 0),
                unit_price NUMERIC(12,2) NOT NULL DEFAULT 0,
                line_total NUMERIC(12,2) NOT NULL DEFAULT 0,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            )
        `;

        await sql`
            ALTER TABLE order_items
            ADD COLUMN IF NOT EXISTS id BIGINT
            GENERATED BY DEFAULT AS IDENTITY
        `;

        await sql`
            CREATE UNIQUE INDEX IF NOT EXISTS idx_order_items_unique_id
            ON order_items(id)
        `;
    });

    // Customer return and refund requests.
    await step("returns: return_requests table", async () => {

        await sql`
            CREATE TABLE IF NOT EXISTS return_requests (
                id BIGSERIAL PRIMARY KEY,

                order_id BIGINT NOT NULL
                    REFERENCES orders(id) ON DELETE CASCADE,

                order_item_id BIGINT NOT NULL
                    REFERENCES order_items(id) ON DELETE CASCADE,

                customer_id BIGINT NOT NULL
                    REFERENCES customers(id) ON DELETE CASCADE,

                request_type VARCHAR(20) NOT NULL
                    CHECK (request_type IN ('return', 'refund')),

                requested_quantity INTEGER NOT NULL
                    CHECK (requested_quantity > 0),

                reason VARCHAR(250) NOT NULL,

                status VARCHAR(30) NOT NULL DEFAULT 'requested'
                    CHECK (
                        status IN (
                            'requested',
                            'approved',
                            'rejected',
                            'return_received',
                            'refund_pending',
                            'refunded'
                        )
                    ),

                admin_note TEXT,
                reviewed_by TEXT,
                reviewed_at TIMESTAMPTZ,

                refund_method VARCHAR(40),
                refund_transaction_reference VARCHAR(150),
                refund_amount NUMERIC(12,2),
                refunded_at TIMESTAMPTZ,

                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            )
        `;

        await sql`
            CREATE UNIQUE INDEX IF NOT EXISTS
                idx_return_requests_one_active_per_item
            ON return_requests(order_item_id)
            WHERE status <> 'rejected'
        `;

        await sql`
            CREATE INDEX IF NOT EXISTS idx_return_requests_customer
            ON return_requests(customer_id, created_at DESC)
        `;

        await sql`
            CREATE INDEX IF NOT EXISTS idx_return_requests_status
            ON return_requests(status, created_at DESC)
        `;
    });

    await runOnce("return_requests_legacy_schema_compat_v2", async () => {
        // Older deployments created a different return_requests shape first.
        // Keep existing rows and add the fields required by the current API.
        await sql`ALTER TABLE return_requests ADD COLUMN IF NOT EXISTS product_id BIGINT`;
        await sql`ALTER TABLE return_requests ADD COLUMN IF NOT EXISTS product_name TEXT`;
        await sql`ALTER TABLE return_requests ADD COLUMN IF NOT EXISTS quantity INTEGER`;
        await sql`ALTER TABLE return_requests ADD COLUMN IF NOT EXISTS unit_price NUMERIC(12,2)`;
        await sql`ALTER TABLE return_requests ADD COLUMN IF NOT EXISTS requested_amount NUMERIC(12,2)`;
        await sql`ALTER TABLE return_requests ADD COLUMN IF NOT EXISTS request_details TEXT`;
        await sql`ALTER TABLE return_requests ADD COLUMN IF NOT EXISTS request_type VARCHAR(20)`;
        await sql`ALTER TABLE return_requests ADD COLUMN IF NOT EXISTS requested_quantity INTEGER`;
        await sql`ALTER TABLE return_requests ADD COLUMN IF NOT EXISTS refund_reference VARCHAR(160)`;
        await sql`ALTER TABLE return_requests ADD COLUMN IF NOT EXISTS refund_confirmed_at TIMESTAMPTZ`;
        await sql`ALTER TABLE return_requests ADD COLUMN IF NOT EXISTS refund_transaction_reference VARCHAR(150)`;
        await sql`ALTER TABLE return_requests ADD COLUMN IF NOT EXISTS refund_amount NUMERIC(12,2)`;
        await sql`ALTER TABLE return_requests ADD COLUMN IF NOT EXISTS refunded_at TIMESTAMPTZ`;
        await sql`ALTER TABLE return_requests ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`;

        await sql`
            UPDATE return_requests rr
            SET
                product_id = COALESCE(rr.product_id, oi.product_id),
                product_name = COALESCE(NULLIF(rr.product_name, ''), oi.product_name, 'Return request'),
                quantity = COALESCE(rr.quantity, rr.requested_quantity, oi.quantity, 1),
                unit_price = COALESCE(rr.unit_price, oi.unit_price, 0),
                requested_quantity = COALESCE(rr.requested_quantity, rr.quantity, oi.quantity, 1),
                requested_amount = COALESCE(
                    rr.requested_amount,
                    oi.unit_price * COALESCE(rr.requested_quantity, rr.quantity, oi.quantity, 1)
                ),
                request_type = COALESCE(NULLIF(rr.request_type, ''), 'return'),
                refund_transaction_reference = COALESCE(rr.refund_transaction_reference, rr.refund_reference),
                refund_amount = COALESCE(rr.refund_amount, rr.requested_amount),
                refunded_at = COALESCE(rr.refunded_at, rr.refund_confirmed_at),
                updated_at = COALESCE(rr.updated_at, rr.created_at, NOW())
            FROM order_items oi
            WHERE oi.id = rr.order_item_id
        `;

        await sql`ALTER TABLE return_requests ALTER COLUMN product_name SET NOT NULL`;
        await sql`ALTER TABLE return_requests ALTER COLUMN quantity SET NOT NULL`;
        await sql`ALTER TABLE return_requests ALTER COLUMN unit_price SET NOT NULL`;
        await sql`ALTER TABLE return_requests ALTER COLUMN requested_amount SET NOT NULL`;
        await sql`ALTER TABLE return_requests ALTER COLUMN request_type SET DEFAULT 'return'`;
        await sql`ALTER TABLE return_requests ALTER COLUMN request_type SET NOT NULL`;
        await sql`ALTER TABLE return_requests ALTER COLUMN requested_quantity SET NOT NULL`;
        await sql`ALTER TABLE return_requests ALTER COLUMN updated_at SET DEFAULT NOW()`;
        await sql`ALTER TABLE return_requests ALTER COLUMN updated_at SET NOT NULL`;
        await sql`ALTER TABLE return_requests ALTER COLUMN reason TYPE VARCHAR(250)`;
        await sql`ALTER TABLE return_requests ALTER COLUMN reviewed_by TYPE TEXT USING reviewed_by::TEXT`;

        // Allow the status names used by both earlier and current return screens.
        await sql`ALTER TABLE return_requests DROP CONSTRAINT IF EXISTS return_requests_status_check`;
        await sql`
            ALTER TABLE return_requests
            ADD CONSTRAINT return_requests_status_check
            CHECK (status IN ('requested','under_review','approved','rejected','item_received','return_received','refund_pending','refunded'))
        `;
        await sql`ALTER TABLE return_requests DROP CONSTRAINT IF EXISTS return_requests_request_type_check`;
        await sql`
            ALTER TABLE return_requests
            ADD CONSTRAINT return_requests_request_type_check
            CHECK (request_type IN ('return','refund'))
        `;
        await sql`ALTER TABLE return_requests DROP CONSTRAINT IF EXISTS return_requests_requested_quantity_check`;
        await sql`
            ALTER TABLE return_requests
            ADD CONSTRAINT return_requests_requested_quantity_check
            CHECK (requested_quantity > 0)
        `;
    });

    await step("idx order_items order", () => sql`CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items (order_id)`);

// BAZAR_GHOR_ATOMIC_STOCK_V1_MIGRATION

await step("order_stock_ledger table", () => sql`
    CREATE TABLE IF NOT EXISTS order_stock_ledger (
        id BIGSERIAL PRIMARY KEY,
        order_id BIGINT NOT NULL
            REFERENCES orders(id) ON DELETE CASCADE,
        order_item_id BIGINT NOT NULL
            REFERENCES order_items(id) ON DELETE CASCADE,
        product_id BIGINT NOT NULL,
        quantity INTEGER NOT NULL CHECK (quantity > 0),
        movement_type VARCHAR(20) NOT NULL
            CHECK (movement_type IN ('deducted', 'restocked')),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (order_item_id, movement_type)
    )
`);

await step("order_stock_ledger order index", () => sql`
    CREATE INDEX IF NOT EXISTS idx_order_stock_ledger_order
    ON order_stock_ledger(order_id, created_at DESC)
`);

await step("order_stock_ledger product index", () => sql`
    CREATE INDEX IF NOT EXISTS idx_order_stock_ledger_product
    ON order_stock_ledger(product_id, created_at DESC)
`);

await step("order stock restoration function", () => sql`
    CREATE OR REPLACE FUNCTION bazar_ghor_restore_stock_on_cancel()
    RETURNS TRIGGER
    LANGUAGE plpgsql
    AS $bgh$
    BEGIN
        IF NEW.status IN ('cancelled', 'rejected')
           AND COALESCE(OLD.status, '') NOT IN ('cancelled', 'rejected')
        THEN

            WITH inserted_returns AS (
                INSERT INTO order_stock_ledger (
                    order_id,
                    order_item_id,
                    product_id,
                    quantity,
                    movement_type
                )
                SELECT
                    oi.order_id,
                    oi.id,
                    oi.product_id,
                    oi.quantity,
                    'restocked'
                FROM order_items oi
                INNER JOIN order_stock_ledger deducted
                    ON deducted.order_item_id = oi.id
                   AND deducted.movement_type = 'deducted'
                WHERE oi.order_id = NEW.id
                ON CONFLICT (order_item_id, movement_type)
                DO NOTHING
                RETURNING product_id, quantity
            ),
            quantities AS (
                SELECT
                    product_id,
                    SUM(quantity)::INTEGER AS quantity
                FROM inserted_returns
                GROUP BY product_id
            )
            UPDATE products p
            SET stock_quantity = p.stock_quantity + quantities.quantity
            FROM quantities
            WHERE p.id = quantities.product_id;

        END IF;

        RETURN NEW;
    END;
    $bgh$;
`);

await step("drop old order stock trigger", () => sql`
    DROP TRIGGER IF EXISTS trg_bazar_ghor_restore_stock
    ON orders
`);

await step("create order stock restoration trigger", () => sql`
    CREATE TRIGGER trg_bazar_ghor_restore_stock
    AFTER UPDATE OF status ON orders
    FOR EACH ROW
    EXECUTE FUNCTION bazar_ghor_restore_stock_on_cancel()
`);

// END BAZAR_GHOR_ATOMIC_STOCK_V1_MIGRATION



    // ---- products: category + multiple image gallery (max 4) + links (max 25) ----
    await step("products.category", () => sql`ALTER TABLE products ADD COLUMN IF NOT EXISTS category TEXT`);
    await step("products.supplier_id", () => sql`ALTER TABLE products ADD COLUMN IF NOT EXISTS supplier_id BIGINT`);

    await step("products.image_urls", async () => {
        await sql`
            ALTER TABLE products
            ADD COLUMN IF NOT EXISTS image_urls JSONB
            NOT NULL DEFAULT '[]'::jsonb
        `;

        await sql`
            UPDATE products
            SET image_urls = jsonb_build_array(image_url)
            WHERE COALESCE(TRIM(image_url), '') <> ''
              AND (
                  image_urls IS NULL
                  OR image_urls = '[]'::jsonb
              )
        `;
    });

    await step("products.interactive_3d_and_360_viewer", async () => {
        await sql`ALTER TABLE products ADD COLUMN IF NOT EXISTS model_3d_url TEXT`;
        await sql`ALTER TABLE products ADD COLUMN IF NOT EXISTS view_360_urls JSONB NOT NULL DEFAULT '[]'::jsonb`;
    });

    await step("product_links table", () => sql`
        CREATE TABLE IF NOT EXISTS product_links (
            id BIGSERIAL PRIMARY KEY,
            product_id BIGINT NOT NULL,
            title TEXT NOT NULL,
            url TEXT NOT NULL,
            platform TEXT NOT NULL DEFAULT 'website',
            visibility TEXT NOT NULL DEFAULT 'public',
            sort_order INTEGER NOT NULL DEFAULT 0,
            created_by_role TEXT NOT NULL DEFAULT 'admin',
            created_by_id BIGINT,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )`);
    await step("idx product_links product_id", () => sql`CREATE INDEX IF NOT EXISTS idx_product_links_product_id ON product_links (product_id)`);

    await step("categories table", () => sql`
        CREATE TABLE IF NOT EXISTS categories (
            id BIGSERIAL PRIMARY KEY,
            name TEXT NOT NULL,
            is_active BOOLEAN NOT NULL DEFAULT TRUE,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )`);
    await step("idx categories name", () => sql`CREATE UNIQUE INDEX IF NOT EXISTS idx_categories_name_lower ON categories (LOWER(name))`);

    // ---- inventory stock movement history ----
    await step("inventory_movements table", () => sql`
        CREATE TABLE IF NOT EXISTS inventory_movements (
            id BIGSERIAL PRIMARY KEY,
            product_id BIGINT REFERENCES products(id) ON DELETE SET NULL,
            adjustment INTEGER NOT NULL,
            before_quantity INTEGER NOT NULL CHECK (before_quantity >= 0),
            after_quantity INTEGER NOT NULL CHECK (after_quantity >= 0),
            reason TEXT NOT NULL,
            actor_admin_id BIGINT,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
    `);

    await step("idx inventory movements product", () => sql`
        CREATE INDEX IF NOT EXISTS idx_inventory_movements_product
        ON inventory_movements(product_id)
    `);

    await step("idx inventory movements date", () => sql`
        CREATE INDEX IF NOT EXISTS idx_inventory_movements_created
        ON inventory_movements(created_at DESC)
    `);


// BAZAR_GHOR_PRODUCT_STOCK_THRESHOLDS_V1

await step("product_stock_thresholds table", () => sql`
    CREATE TABLE IF NOT EXISTS product_stock_thresholds (
        product_id BIGINT PRIMARY KEY
            REFERENCES products(id) ON DELETE CASCADE,
        low_stock_threshold INTEGER NOT NULL DEFAULT 5
            CHECK (low_stock_threshold BETWEEN 0 AND 100000),
        updated_by BIGINT,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
`);

await step("product_stock_thresholds default records", () => sql`
    INSERT INTO product_stock_thresholds (
        product_id,
        low_stock_threshold
    )
    SELECT id, 5
    FROM products
    ON CONFLICT (product_id) DO NOTHING
`);

// END BAZAR_GHOR_PRODUCT_STOCK_THRESHOLDS_V1

// Additive metadata required by support ticket sorting and reply updates.
    await step("messages.updated_at", () => sql`ALTER TABLE messages ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`);
    // ---- messages: customer link + admin reply ----
    await step("messages.customer_id", () => sql`ALTER TABLE messages ADD COLUMN IF NOT EXISTS customer_id BIGINT`);
    await step("messages.order_id", () => sql`ALTER TABLE messages ADD COLUMN IF NOT EXISTS order_id BIGINT`);
    await step("messages.admin_reply", () => sql`ALTER TABLE messages ADD COLUMN IF NOT EXISTS admin_reply TEXT`);
    await step("messages.replied_at", () => sql`ALTER TABLE messages ADD COLUMN IF NOT EXISTS replied_at TIMESTAMPTZ`);
    // ================================================
    // REAL CUSTOMER SUPPORT TICKETS AND CONVERSATIONS
    // ================================================

    await step("messages.category", () => sql`
        ALTER TABLE messages
        ADD COLUMN IF NOT EXISTS category VARCHAR(40) NOT NULL DEFAULT 'general'
    `);

    await step("messages.priority", () => sql`
        ALTER TABLE messages
        ADD COLUMN IF NOT EXISTS priority VARCHAR(20) NOT NULL DEFAULT 'normal'
    `);

    await step("messages.ticket_number", () => sql`
        ALTER TABLE messages
        ADD COLUMN IF NOT EXISTS ticket_number VARCHAR(40)
    `);

    await step("messages.ticket_status", () => sql`
        ALTER TABLE messages
        ADD COLUMN IF NOT EXISTS ticket_status VARCHAR(30) NOT NULL DEFAULT 'open'
    `);

    await step("messages ticket number backfill", async () => {
        await sql`
            UPDATE messages
            SET ticket_number =
                'BGH-SUP-' || LPAD(id::TEXT, 8, '0')
            WHERE ticket_number IS NULL
               OR TRIM(ticket_number) = ''
        `;
    });

    await step("messages ticket number unique index", () => sql`
        CREATE UNIQUE INDEX IF NOT EXISTS idx_messages_ticket_number
        ON messages(ticket_number)
        WHERE ticket_number IS NOT NULL
    `);

    await step("messages ticket status index", () => sql`
        CREATE INDEX IF NOT EXISTS idx_messages_ticket_status
        ON messages(ticket_status, created_at DESC)
    `);

    await step("support_ticket_replies table", () => sql`
        CREATE TABLE IF NOT EXISTS support_ticket_replies (
            id BIGSERIAL PRIMARY KEY,
            ticket_id BIGINT NOT NULL
                REFERENCES messages(id) ON DELETE CASCADE,
            sender_role VARCHAR(20) NOT NULL
                CHECK (sender_role IN ('customer', 'admin')),
            sender_id BIGINT,
            message TEXT NOT NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
    `);

    await step("support ticket replies indexes", async () => {
        await sql`
            CREATE INDEX IF NOT EXISTS idx_support_replies_ticket
            ON support_ticket_replies(ticket_id, created_at ASC, id ASC)
        `;

        await sql`
            CREATE INDEX IF NOT EXISTS idx_support_replies_sender
            ON support_ticket_replies(sender_role, sender_id, created_at DESC)
        `;
    });

    // Preserve all replies that were stored before threaded support existed.
    await step("support legacy admin reply migration", () => sql`
        INSERT INTO support_ticket_replies (
            ticket_id,
            sender_role,
            sender_id,
            message,
            created_at
        )
        SELECT
            m.id,
            'admin',
            NULL,
            m.admin_reply,
            COALESCE(m.replied_at, NOW())
        FROM messages m
        WHERE COALESCE(TRIM(m.admin_reply), '') <> ''
          AND NOT EXISTS (
              SELECT 1
              FROM support_ticket_replies r
              WHERE r.ticket_id = m.id
                AND r.sender_role = 'admin'
                AND r.message = m.admin_reply
          )
    `);

    // END REAL CUSTOMER SUPPORT MIGRATIONS

    await step("idx messages customer", () => sql`CREATE INDEX IF NOT EXISTS idx_messages_customer_id ON messages (customer_id)`);

    // ---- settings, order events (timeline + GPS/courier), supplier messages ----
    await step("app_settings", () => sql`
        CREATE TABLE IF NOT EXISTS app_settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL DEFAULT '',
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )`);

    await step("order_events", () => sql`
        CREATE TABLE IF NOT EXISTS order_events (
            id BIGSERIAL PRIMARY KEY,
            order_id BIGINT NOT NULL,
            event_type TEXT NOT NULL,
            old_value TEXT,
            new_value TEXT,
            note TEXT,
            actor TEXT,
            delivery_location TEXT,
            tracking_number TEXT,
            courier_name TEXT,
            gps_lat DOUBLE PRECISION,
            gps_lng DOUBLE PRECISION,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )`);
    await step("order_events extra cols", async () => {
        await sql`ALTER TABLE order_events ADD COLUMN IF NOT EXISTS delivery_location TEXT`;
        await sql`ALTER TABLE order_events ADD COLUMN IF NOT EXISTS tracking_number TEXT`;
        await sql`ALTER TABLE order_events ADD COLUMN IF NOT EXISTS courier_name TEXT`;
        await sql`ALTER TABLE order_events ADD COLUMN IF NOT EXISTS gps_lat DOUBLE PRECISION`;
        await sql`ALTER TABLE order_events ADD COLUMN IF NOT EXISTS gps_lng DOUBLE PRECISION`;
    });
    await step("idx order_events", () => sql`CREATE INDEX IF NOT EXISTS idx_order_events_order_id ON order_events (order_id)`);

    await step("supplier_messages", () => sql`
        CREATE TABLE IF NOT EXISTS supplier_messages (
            id BIGSERIAL PRIMARY KEY,
            supplier_id BIGINT NOT NULL,
            sender TEXT NOT NULL,
            subject TEXT NOT NULL,
            message TEXT NOT NULL,
            is_read BOOLEAN NOT NULL DEFAULT FALSE,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )`);
    await step("idx supplier_messages", () => sql`CREATE INDEX IF NOT EXISTS idx_supplier_messages_supplier ON supplier_messages (supplier_id)`);

    // ---- one-time: relax old CHECK constraints so the new status values can be saved ----
    await runOnce("relax_order_status_constraints_v1", () => sql`
        DO $$
        DECLARE r RECORD;
        BEGIN
            FOR r IN
                SELECT conname FROM pg_constraint
                WHERE conrelid = 'orders'::regclass
                  AND contype = 'c'
                  AND pg_get_constraintdef(oid) ILIKE '%status%'
            LOOP
                EXECUTE format('ALTER TABLE orders DROP CONSTRAINT %I', r.conname);
            END LOOP;
        END $$;
    `);

    // ---- one-time: convert old order data to the new status model ----
    await runOnce("backfill_order_statuses_v1", async () => {
        await sql`UPDATE orders SET payment_status = 'rejected' WHERE payment_status = 'failed'`;
        await sql`UPDATE orders SET payment_status = 'pending_verification'
                  WHERE payment_status IN ('pending', 'unpaid')
                    AND payment_method IN ('bkash', 'nagad')
                    AND COALESCE(payment_reference, '') <> ''`;
        await sql`UPDATE orders SET payment_status = 'unpaid'
                  WHERE payment_status = 'pending' AND payment_method = 'cod'`;
        await sql`UPDATE orders SET delivery_status = CASE status
                      WHEN 'confirmed' THEN 'order_confirmed'
                      WHEN 'processing' THEN 'processing'
                      WHEN 'shipped' THEN 'shipped'
                      WHEN 'delivered' THEN 'delivered'
                      ELSE delivery_status END
                  WHERE status IN ('confirmed', 'processing', 'shipped', 'delivered')`;
        await sql`UPDATE orders SET approval_status = CASE
                      WHEN status = 'rejected' THEN 'rejected'
                      WHEN status IN ('confirmed', 'approved', 'processing', 'shipped', 'out_for_delivery', 'delivered') THEN 'approved'
                      ELSE 'pending' END
                  WHERE COALESCE(approval_status, '') = ''`;
        await sql`UPDATE orders SET delivered_at = COALESCE(delivered_at, created_at) WHERE status = 'delivered'`;
    });

        await step("cod_extra_fee_v1", async () => {
        // Store the COD fee separately from the product subtotal.
        await sql`
            ALTER TABLE orders
            ADD COLUMN IF NOT EXISTS cod_fee
            NUMERIC(12,2) NOT NULL DEFAULT 0
        `;

        // The database, not the browser, determines the final fee.
        await sql`
            CREATE OR REPLACE FUNCTION bazar_ghor_apply_cod_fee_v1()
            RETURNS TRIGGER AS $BODY$
            BEGIN
                NEW.cod_fee := CASE
                    WHEN LOWER(COALESCE(NEW.payment_method, 'cod')) = 'cod'
                    THEN 10.00
                    ELSE 0.00
                END;

                NEW.total_amount :=
                    COALESCE(
                        NULLIF(NEW.total_amount, 0),
                        COALESCE(NEW.subtotal, 0)
                        + COALESCE(NEW.delivery_charge, 0)
                    ) + NEW.cod_fee;

                RETURN NEW;
            END;
            $BODY$ LANGUAGE plpgsql
        `;

        await sql`
            DROP TRIGGER IF EXISTS bazar_ghor_cod_fee_before_insert_v1
            ON orders
        `;

        await sql`
            CREATE TRIGGER bazar_ghor_cod_fee_before_insert_v1
            BEFORE INSERT ON orders
            FOR EACH ROW
            EXECUTE FUNCTION bazar_ghor_apply_cod_fee_v1()
        `;
    });
// ---- default settings (only inserted if missing) ----
    await step("seed settings", () => {
        const defaults = {
            delivery_charge: String(Number(process.env.DEFAULT_DELIVERY_CHARGE) || 0),
            bkash_number: "",
            nagad_number: "",
            whatsapp_number: process.env.WHATSAPP_NUMBER || "",
            facebook_url: process.env.FACEBOOK_URL || "",
            courier_api_enabled: "false",
            courier_provider: "custom",
            courier_api_url: ""
        };
        return sql`
            INSERT INTO app_settings (key, value)
            SELECT key, value FROM jsonb_each_text(${JSON.stringify(defaults)}::jsonb)
            ON CONFLICT (key) DO NOTHING
        `;
    });

        // ---- disable legacy MFS payment destinations ----
    await step("disable legacy MFS payment destinations", () => sql`
        UPDATE app_settings
        SET value = ''
        WHERE key IN ('bkash_number', 'nagad_number')
    `);

    await runOnce("remove_old_hardcoded_whatsapp_fallback_v1", async () => {
        await sql`
            UPDATE app_settings
            SET value = ''
            WHERE key = 'whatsapp_number'
              AND value = '8801933018061'
        `;
    });
    // ---- categories from products that already have a category ----
    await step("seed categories", () => sql`
        INSERT INTO categories (name)
        SELECT DISTINCT TRIM(category) FROM products
        WHERE COALESCE(TRIM(category), '') <> ''
        ON CONFLICT DO NOTHING
    `);

    // ---- verified customer product reviews + moderation ----
    await runOnce("customer_product_reviews_media_v1", async () => {

        await sql`
            CREATE TABLE IF NOT EXISTS product_reviews (
                id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
                product_id BIGINT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
                customer_id BIGINT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
                order_item_id BIGINT REFERENCES order_items(id) ON DELETE SET NULL,
                rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
                review_title VARCHAR(150),
                review_text TEXT NOT NULL,
                photo_url TEXT,
                status VARCHAR(20) NOT NULL DEFAULT 'pending'
                    CHECK (status IN ('pending', 'approved', 'rejected')),
                is_verified_purchase BOOLEAN NOT NULL DEFAULT FALSE,
                admin_reply TEXT,
                replied_at TIMESTAMPTZ,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                UNIQUE (product_id, customer_id)
            )
        `;

        await sql`
            ALTER TABLE product_reviews
            ADD COLUMN IF NOT EXISTS photo_url TEXT
        `;

        await sql`
            ALTER TABLE product_reviews
            ADD COLUMN IF NOT EXISTS order_item_id BIGINT
        `;

        const orderItemForeignKey = await sql`
            SELECT 1
            FROM pg_constraint
            WHERE conname = 'product_reviews_order_item_id_fkey'
              AND conrelid = 'public.product_reviews'::regclass
            LIMIT 1
        `;

        if (!orderItemForeignKey.length) {
            await sql`
                ALTER TABLE product_reviews
                ADD CONSTRAINT product_reviews_order_item_id_fkey
                FOREIGN KEY (order_item_id)
                REFERENCES order_items(id)
                ON DELETE SET NULL
            `;
        }

        await sql`
            CREATE INDEX IF NOT EXISTS idx_product_reviews_product
            ON product_reviews(product_id)
        `;

        await sql`
            CREATE INDEX IF NOT EXISTS idx_product_reviews_customer
            ON product_reviews(customer_id)
        `;

        await sql`
            CREATE INDEX IF NOT EXISTS idx_product_reviews_status
            ON product_reviews(status)
        `;

        await sql`
            CREATE INDEX IF NOT EXISTS idx_product_reviews_order_item
            ON product_reviews(order_item_id)
        `;
    });
    await step("marketplace seller profiles", async () => {
        await sql`CREATE TABLE IF NOT EXISTS marketplace_seller_profiles (
            id BIGSERIAL PRIMARY KEY,
            customer_id BIGINT NOT NULL UNIQUE REFERENCES customers(id) ON DELETE CASCADE,
            supplier_id BIGINT UNIQUE REFERENCES suppliers(id) ON DELETE SET NULL,
            shop_name VARCHAR(160) NOT NULL,
            slug VARCHAR(190) NOT NULL UNIQUE,
            category VARCHAR(100) NOT NULL,
            description TEXT NOT NULL DEFAULT '',
            district VARCHAR(100) NOT NULL,
            address TEXT NOT NULL,
            contact_phone VARCHAR(30) NOT NULL,
            adult_manager_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
            adult_manager_name VARCHAR(160) NOT NULL DEFAULT '',
            adult_manager_phone VARCHAR(30) NOT NULL DEFAULT '',
            status VARCHAR(24) NOT NULL DEFAULT 'pending_review'
                CHECK (status IN ('pending_review','approved','rejected','suspended')),
            admin_note TEXT,
            plan_code VARCHAR(30) NOT NULL DEFAULT 'free',
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )`;
        await sql`ALTER TABLE marketplace_seller_profiles ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`;
        await sql`ALTER TABLE marketplace_seller_profiles ADD COLUMN IF NOT EXISTS adult_manager_name VARCHAR(160) NOT NULL DEFAULT ''`;
        await sql`ALTER TABLE marketplace_seller_profiles ADD COLUMN IF NOT EXISTS adult_manager_phone VARCHAR(30) NOT NULL DEFAULT ''`;
        await sql`ALTER TABLE marketplace_seller_profiles ADD COLUMN IF NOT EXISTS public_phone VARCHAR(30) NOT NULL DEFAULT ''`;
        await sql`ALTER TABLE marketplace_seller_profiles ADD COLUMN IF NOT EXISTS show_public_phone BOOLEAN NOT NULL DEFAULT FALSE`;
        await sql`ALTER TABLE marketplace_seller_profiles ADD COLUMN IF NOT EXISTS website_url TEXT NOT NULL DEFAULT ''`;
        await sql`ALTER TABLE marketplace_seller_profiles ADD COLUMN IF NOT EXISTS moderation_action VARCHAR(20) NOT NULL DEFAULT 'active'`;
        await sql`ALTER TABLE marketplace_seller_profiles ADD COLUMN IF NOT EXISTS moderation_reason TEXT NOT NULL DEFAULT ''`;
        await sql`ALTER TABLE marketplace_seller_profiles ADD COLUMN IF NOT EXISTS moderated_at TIMESTAMPTZ`;
        await sql`ALTER TABLE marketplace_seller_profiles ADD COLUMN IF NOT EXISTS reactivation_request_reason TEXT NOT NULL DEFAULT ''`;
        await sql`ALTER TABLE marketplace_seller_profiles ADD COLUMN IF NOT EXISTS reactivation_requested_at TIMESTAMPTZ`;
        await sql`ALTER TABLE suppliers ADD COLUMN IF NOT EXISTS marketplace_seller_profile_id BIGINT`;
        await sql`CREATE UNIQUE INDEX IF NOT EXISTS idx_suppliers_marketplace_profile
            ON suppliers(marketplace_seller_profile_id)
            WHERE marketplace_seller_profile_id IS NOT NULL`;
        await sql`CREATE INDEX IF NOT EXISTS idx_marketplace_seller_status
            ON marketplace_seller_profiles(status, created_at DESC)`;
        await sql`CREATE INDEX IF NOT EXISTS idx_marketplace_seller_slug
            ON marketplace_seller_profiles(slug)`;
    });

    await step("backfill existing marketplace business accounts", async () => {
        // Convert legacy Admin "remove" flags into reversible deactivation records.
        await sql`
            UPDATE marketplace_seller_profiles
            SET moderation_action = CASE
                    WHEN admin_note LIKE 'ACCOUNT_DISABLED_BY_ADMIN:%' THEN 'banned'
                    ELSE 'deactivated'
                END,
                moderation_reason = CASE
                    WHEN admin_note LIKE 'ACCOUNT_DISABLED_BY_ADMIN:%'
                        THEN BTRIM(SUBSTRING(admin_note FROM LENGTH('ACCOUNT_DISABLED_BY_ADMIN:') + 1))
                    ELSE 'পুরোনো Remove Business action-কে reversible Deactivate হিসেবে সংরক্ষণ করা হয়েছে।'
                END,
                status = 'suspended',
                moderated_at = COALESCE(moderated_at, updated_at, NOW())
            WHERE admin_note = 'BUSINESS_ACCOUNT_REMOVED_BY_ADMIN'
               OR admin_note LIKE 'ACCOUNT_DISABLED_BY_ADMIN:%'
        `;
        // Keep owner-selected Customer mode intact; restore old Admin-removed Business accounts.
        await sql`
            UPDATE customers c
            SET account_type = 'business',
                business_name = COALESCE(NULLIF(BTRIM(c.business_name), ''), m.shop_name)
            FROM marketplace_seller_profiles m
            WHERE m.customer_id = c.id
              AND COALESCE(m.admin_note, '') <> 'ACCOUNT_TYPE_CHANGED_TO_CUSTOMER_BY_OWNER'
        `;
    });

    console.log("Database migrations finished.");
}

// =====================================
// SETTINGS HELPERS
// =====================================

const SETTING_KEYS = [
    "delivery_charge",
    "whatsapp_number",
    "facebook_url",
    "courier_api_enabled",
    "courier_provider",
    "courier_api_url",
    "contact_email",
    "business_address",
    "business_hours",
    "bkash_number",
    "nagad_number",
    "bkash_payment_enabled",
    "nagad_payment_enabled"
];

async function getSettings(fresh = false) {
    if (!fresh) {
        const cached = getPublicCache("settings");
        if (cached) return cached;
    }

    const rows = await sql`SELECT key, value FROM app_settings`;
    const settings = {
        delivery_charge: 0,
        bkash_number: ONLINE_PAYMENT_NUMBERS.bkash,
        nagad_number: ONLINE_PAYMENT_NUMBERS.nagad,
        bkash_payment_enabled: ONLINE_PAYMENT_NUMBERS.bkash ? "true" : "false",
        nagad_payment_enabled: ONLINE_PAYMENT_NUMBERS.nagad ? "true" : "false",
        business_address: "",
        business_hours: "",
        whatsapp_number: "",
        contact_email: "",
        facebook_url: "",
        courier_api_enabled: "false",
        courier_provider: "custom",
        courier_api_url: ""
    };

    for (const row of rows) {
        if (SETTING_KEYS.includes(row.key)) settings[row.key] = row.value;
    }

    // Public business contact supplied by the store owner.
    // Keep it available on the storefront when no override is stored in Admin Settings.
    if (!String(settings.contact_email || "").trim()) {
        settings.contact_email = "bazarghoronrender@gmail.com";
    }

    settings.delivery_charge = Number(settings.delivery_charge) || 0;
    setPublicCache("settings", settings);
    return settings;
}

app.get(["/api/settings/public", "/api/settings"], async (req, res) => {
    try {
        const settings = await getSettings();

        setPublicCacheHeaders(res);

        res.json({
            success: true,
            settings: {
                delivery_charge: settings.delivery_charge,
                nagad_number: settings.nagad_number,
                bkash_number: settings.bkash_number,
                bkash_payment_enabled: String(settings.bkash_payment_enabled) === "true" && Boolean(settings.bkash_number),
                nagad_payment_enabled: String(settings.nagad_payment_enabled) === "true" && Boolean(settings.nagad_number),
                whatsapp_number: settings.whatsapp_number,
                contact_email: settings.contact_email,
                business_address: settings.business_address,
                business_hours: settings.business_hours,
                facebook_url: settings.facebook_url
            }
        });
    } catch (error) {
        console.error("Public settings error:", error);
        bad(res, "Could not load settings.", 500);
    }
});

// =====================================
// PUBLIC CATEGORIES / PRODUCTS / DETAILS / LINKS / SERVICES
// =====================================

app.get("/api/categories", async (req, res) => {
    try {
        let categories = getPublicCache("categories");
        if (!categories) {
            categories = await sql`
                SELECT id, name FROM categories
                WHERE is_active = TRUE
                ORDER BY name ASC
            `;
            setPublicCache("categories", categories);
        }
        setPublicCacheHeaders(res);
        res.json({ success: true, categories });
    } catch (error) {
        console.error("Public categories error:", error);
        bad(res, "Could not load categories.", 500);
    }
});


 // =====================================================
 // ADMIN CATEGORY MANAGEMENT
 // =====================================================
 app.get("/api/admin/categories", requireAdmin, async (req, res) => {
     try {
         const categories = await sql`
             SELECT c.id, c.name, c.is_active, c.created_at,
                    COUNT(p.id)::INTEGER AS product_count
             FROM categories c
             LEFT JOIN products p
               ON LOWER(TRIM(COALESCE(p.category, ''))) = LOWER(TRIM(c.name))
             GROUP BY c.id
             ORDER BY LOWER(c.name), c.id
         `;
         res.setHeader("Cache-Control", "no-store");
         return res.json({ success: true, categories });
     } catch (error) {
         console.error("Admin category list error:", error);
         return bad(res, "Could not load categories.", 500);
     }
 });

 app.post("/api/admin/categories", requireAdmin, async (req, res) => {
     try {
         const name = str(req.body?.name);
         if (name.length < 2 || name.length > 80) return bad(res, "Category name must be between 2 and 80 characters.");
         const inserted = await sql`
             INSERT INTO categories (name, is_active)
             VALUES (${name}, TRUE)
             RETURNING id, name, is_active, created_at
         `;
         clearPublicCache("categories");
         return res.status(201).json({ success: true, message: "Category created successfully.", category: inserted[0] });
     } catch (error) {
         if (error.code === "23505") return bad(res, "A category with this name already exists.", 409);
         console.error("Admin category create error:", error);
         return bad(res, "Could not create category.", 500);
     }
 });

 app.patch("/api/admin/categories/:id/status", requireAdmin, async (req, res) => {
     try {
         if (!isValidId(req.params.id)) return bad(res, "Invalid category ID.");
         if (typeof req.body?.is_active !== "boolean") return bad(res, "Please select a valid category status.");
         const updated = await sql`
             UPDATE categories SET is_active = ${req.body.is_active}
             WHERE id = ${req.params.id}
             RETURNING id, name, is_active
         `;
         if (!updated.length) return bad(res, "Category not found.", 404);
         clearPublicCache("categories");
         return res.json({
             success: true,
             message: req.body.is_active ? "Category activated." : "Category deactivated.",
             category: updated[0]
         });
     } catch (error) {
         console.error("Admin category status error:", error);
         return bad(res, "Could not update category status.", 500);
     }
 });

 app.delete("/api/admin/categories/:id", requireAdmin, async (req, res) => {
     try {
         if (!isValidId(req.params.id)) return bad(res, "Invalid category ID.");
         const deleted = await sql`
             DELETE FROM categories c
             WHERE c.id = ${req.params.id}
               AND NOT EXISTS (
                   SELECT 1 FROM products p
                   WHERE LOWER(TRIM(COALESCE(p.category, ''))) = LOWER(TRIM(c.name))
               )
             RETURNING c.id
         `;
         if (!deleted.length) {
             const existing = await sql`
                 SELECT c.id, c.name,
                     (SELECT COUNT(*)::INTEGER FROM products p
                      WHERE LOWER(TRIM(COALESCE(p.category, ''))) = LOWER(TRIM(c.name))) AS product_count
                 FROM categories c WHERE c.id = ${req.params.id} LIMIT 1
             `;
             if (!existing.length) return bad(res, "Category not found.", 404);
             return bad(res,
                 "This category is still assigned to " + existing[0].product_count +
                 " product(s). Reassign those products first, or deactivate this category.",
                 409
             );
         }
         clearPublicCache("categories");
         return res.json({ success: true, message: "Category permanently deleted." });
     } catch (error) {
         console.error("Admin category delete error:", error);
         return bad(res, "Could not delete category.", 500);
     }
 });
 // END ADMIN CATEGORY MANAGEMENT

app.get("/api/products", async (req, res) => {
    try {
        let products = getPublicCache("products");

        if (!products) {
            products = await sql`
                SELECT
                    p.id,
                    p.name,
                    p.description,
                    CASE
                        WHEN p.discount_enabled = TRUE AND p.discount_percent > 0
                        THEN ROUND(p.price * (1 - p.discount_percent / 100.0), 2)
                        ELSE p.price
                    END AS price,
                    p.price AS old_price,
                    CASE WHEN p.discount_enabled = TRUE THEN p.discount_percent ELSE 0 END AS discount_percent,
                    p.discount_enabled,
                    p.stock_quantity,
                    p.image_url,
                    p.image_urls,
                    p.category,
                    p.model_3d_url,
                    p.view_360_urls
                FROM products p
                WHERE p.is_active = TRUE
                  AND COALESCE(p.is_archived, FALSE) = FALSE
                  AND NOT EXISTS (
                      SELECT 1
                      FROM suppliers marketplace_supplier
                      INNER JOIN marketplace_seller_profiles marketplace_profile
                          ON marketplace_profile.id = marketplace_supplier.marketplace_seller_profile_id
                      WHERE marketplace_supplier.id = p.supplier_id
                        AND (
                            marketplace_profile.status <> 'approved'
                            OR marketplace_supplier.status <> 'active'
                        )
                  )
                ORDER BY p.id DESC
            `;

            const links = await sql`
                SELECT id, product_id, title, url, platform, sort_order
                FROM product_links
                WHERE visibility = 'public'
                ORDER BY sort_order ASC, id ASC
            `;

            const linksByProduct = new Map();
            for (const l of links) {
                if (!linksByProduct.has(String(l.product_id))) {
                    linksByProduct.set(String(l.product_id), []);
                }
                linksByProduct.get(String(l.product_id)).push(l);
            }

            products = products.map(p => {
                const gallery = normalizeImageGallery(p.image_urls, p.image_url).slice(0, MAX_PRODUCT_IMAGES);
                return {
                    ...p,
                    image_url: gallery[0] || p.image_url || "",
                    image_urls: gallery,
                    model_3d_url: normalizeProduct3DModelUrl(p.model_3d_url),
                    view_360_urls: normalizeProduct360Images(p.view_360_urls),
                    links: linksByProduct.get(String(p.id)) || []
                };
            });

            setPublicCache("products", products);
        }

        setPublicCacheHeaders(res);
        return res.json({ success: true, products });
    } catch (error) {
        console.error("Public products error:", error);
        return bad(res, "Could not load products.", 500);
    }
});

app.get("/api/products/rating-summary", async (req, res) => {

    try {

        const ratings = await sql`

            SELECT
                product_id,
                COUNT(*)::INTEGER AS review_count,
                COALESCE(
                    ROUND(AVG(rating)::NUMERIC, 1),
                    0
                ) AS average_rating

            FROM product_reviews

            WHERE status = 'approved'

            GROUP BY product_id

        `;

        res.setHeader("Cache-Control", "no-store");

        return res.json({
            success: true,
            ratings
        });

    } catch (error) {

        // Product browsing must still work if the optional
        // review migration has not been applied.

        console.error(
            "Product rating summary error:",
            error
        );

        return res.json({
            success: true,
            ratings: [],
            available: false
        });

    }

});
// BAZAR GHOR VERIFIED CUSTOMER PRODUCT REVIEWS
app.get("/api/products/:id/reviews", async (req, res) => {
    try {
        if (!isValidId(req.params.id)) return bad(res, "Invalid product ID.");
        const reviews = await sql`
            SELECT
                r.id, r.rating, r.review_title, r.review_text, r.photo_url,
                r.is_verified_purchase, r.admin_reply, r.replied_at, r.created_at,
                COALESCE(c.name, 'Verified customer') AS customer_name
            FROM product_reviews r
            LEFT JOIN customers c ON c.id = r.customer_id
            WHERE r.product_id = ${req.params.id}
              AND r.status = 'approved'
            ORDER BY r.created_at DESC, r.id DESC
            LIMIT 50
        `;
        const summary = await sql`

            SELECT

                COUNT(*)::INTEGER AS total_reviews,

                COALESCE(
                    ROUND(AVG(rating)::NUMERIC, 1),
                    0
                ) AS average_rating,

                COUNT(*) FILTER (
                    WHERE rating = 5
                )::INTEGER AS five_star,

                COUNT(*) FILTER (
                    WHERE rating = 4
                )::INTEGER AS four_star,

                COUNT(*) FILTER (
                    WHERE rating = 3
                )::INTEGER AS three_star,

                COUNT(*) FILTER (
                    WHERE rating = 2
                )::INTEGER AS two_star,

                COUNT(*) FILTER (
                    WHERE rating = 1
                )::INTEGER AS one_star

            FROM product_reviews

            WHERE product_id = ${req.params.id}
              AND status = 'approved'

        `;

        res.setHeader("Cache-Control", "no-store");
        return res.json({ success: true, reviews, summary: summary[0] || { total_reviews: 0, average_rating: 0 } });
    } catch (error) {
        console.error("Public product reviews error:", error);
        return bad(res, "Could not load product reviews.", 500);
    }
});

app.get("/api/customer/products/:id/review-eligibility", requireCustomer, async (req, res) => {
    try {
        if (!isValidId(req.params.id)) return bad(res, "Invalid product ID.");
        const eligible = await sql`
            SELECT oi.id AS order_item_id, o.id AS order_id
            FROM order_items oi
            INNER JOIN orders o ON o.id = oi.order_id
            WHERE oi.product_id = ${req.params.id}
              AND o.customer_id = ${req.customer.id}
              AND o.payment_status = 'paid'
              AND (LOWER(COALESCE(o.delivery_status, '')) = 'delivered'
                   OR LOWER(COALESCE(o.status, '')) = 'delivered')
              AND NOT EXISTS (
                  SELECT 1 FROM product_reviews r
                  WHERE r.product_id = oi.product_id
                    AND r.customer_id = ${req.customer.id}
              )
            ORDER BY o.created_at DESC, oi.id DESC
            LIMIT 1
        `;
        return res.json({ success: true, eligible: eligible.length > 0, order_item_id: eligible[0]?.order_item_id || null });
    } catch (error) {
        console.error("Review eligibility error:", error);
        return bad(res, "Could not check review eligibility.", 500);
    }
});

app.post("/api/customer/products/:id/reviews", requireCustomer, async (req, res) => {
    try {
        if (!isValidId(req.params.id)) return bad(res, "Invalid product ID.");
        const body = req.body || {};
        const rating = Number(body.rating);
        const title = str(body.review_title).slice(0, 150);
        const reviewText = str(body.review_text);
        const photoUrl = str(body.photo_url);

        if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
            return bad(res, "Please choose a rating from 1 to 5 stars.");
        }
        if (reviewText.length < 5 || reviewText.length > 2000) {
            return bad(res, "Review must be between 5 and 2000 characters.");
        }
        if (photoUrl && (!isSafeHttpUrl(photoUrl) || photoUrl.length > 1000)) {
            return bad(res, "Please enter a valid image URL.");
        }

        const eligible = await sql`
            SELECT oi.id AS order_item_id
            FROM order_items oi
            INNER JOIN orders o ON o.id = oi.order_id
            WHERE oi.product_id = ${req.params.id}
              AND o.customer_id = ${req.customer.id}
              AND o.payment_status = 'paid'
              AND (LOWER(COALESCE(o.delivery_status, '')) = 'delivered'
                   OR LOWER(COALESCE(o.status, '')) = 'delivered')
            ORDER BY o.created_at DESC, oi.id DESC
            LIMIT 1
        `;
        if (!eligible.length) {
            return bad(res, "শুধু পেমেন্ট সম্পন্ন ও ডেলিভারি পাওয়া ক্রেতারাই রিভিউ দিতে পারবেন।", 403);
        }

        const inserted = await sql`
            INSERT INTO product_reviews (
                product_id, customer_id, order_item_id, rating,
                review_title, review_text, photo_url,
                status, is_verified_purchase
            )
            VALUES (
                ${req.params.id}, ${req.customer.id}, ${eligible[0].order_item_id},
                ${rating}, ${title || null}, ${reviewText}, ${photoUrl || null},
                'pending', TRUE
            )
            ON CONFLICT (product_id, customer_id) DO NOTHING
            RETURNING id
        `;
        if (!inserted.length) return bad(res, "আপনি এই পণ্যের রিভিউ ইতিমধ্যে দিয়েছেন।", 409);
        return res.status(201).json({
            success: true,
            message: "Review submitted and is awaiting admin approval."
        });
    } catch (error) {
        console.error("Customer product review error:", error);
        return bad(res, "Could not submit your review.", 500);
    }
});
// END VERIFIED CUSTOMER PRODUCT REVIEWS


// =====================================================
// BAZAR GHOR - ADMIN PRODUCT REVIEW MODERATION
// All endpoints require existing administrator login.
// =====================================================

app.get("/api/admin/product-reviews", requireAdmin, async (req, res) => {
    try {
        const status = String(req.query.status || "pending")
            .trim()
            .toLowerCase();

        const allowedStatuses = [
            "pending",
            "approved",
            "rejected",
            "all"
        ];

        if (!allowedStatuses.includes(status)) {
            return bad(res, "Invalid review status.");
        }

        const countsRows = await sql`
            SELECT
                COUNT(*) FILTER (
                    WHERE status = 'pending'
                )::INTEGER AS pending,

                COUNT(*) FILTER (
                    WHERE status = 'approved'
                )::INTEGER AS approved,

                COUNT(*) FILTER (
                    WHERE status = 'rejected'
                )::INTEGER AS rejected

            FROM product_reviews
        `;

        let reviews;

        if (status === "all") {
            reviews = await sql`
                SELECT
                    r.id,
                    r.product_id,
                    r.customer_id,
                    r.order_item_id,
                    r.rating,
                    r.review_title,
                    r.review_text,
                    r.photo_url,
                    r.status,
                    r.is_verified_purchase,
                    r.admin_reply,
                    r.replied_at,
                    r.created_at,

                    COALESCE(
                        p.name,
                        'Deleted product'
                    ) AS product_name,

                    COALESCE(
                        c.name,
                        'Customer'
                    ) AS customer_name

                FROM product_reviews r

                LEFT JOIN products p
                    ON p.id = r.product_id

                LEFT JOIN customers c
                    ON c.id = r.customer_id

                ORDER BY r.created_at DESC, r.id DESC

                LIMIT 200
            `;
        } else {
            reviews = await sql`
                SELECT
                    r.id,
                    r.product_id,
                    r.customer_id,
                    r.order_item_id,
                    r.rating,
                    r.review_title,
                    r.review_text,
                    r.photo_url,
                    r.status,
                    r.is_verified_purchase,
                    r.admin_reply,
                    r.replied_at,
                    r.created_at,

                    COALESCE(
                        p.name,
                        'Deleted product'
                    ) AS product_name,

                    COALESCE(
                        c.name,
                        'Customer'
                    ) AS customer_name

                FROM product_reviews r

                LEFT JOIN products p
                    ON p.id = r.product_id

                LEFT JOIN customers c
                    ON c.id = r.customer_id

                WHERE r.status = ${status}

                ORDER BY r.created_at DESC, r.id DESC

                LIMIT 200
            `;
        }

        res.setHeader("Cache-Control", "no-store");

        return res.json({
            success: true,
            counts: countsRows[0] || {
                pending: 0,
                approved: 0,
                rejected: 0
            },
            reviews
        });

    } catch (error) {
        console.error("Admin review list error:", error);
        return bad(res, "Could not load customer reviews.", 500);
    }
});


// APPROVE CUSTOMER REVIEW

app.patch(
    "/api/admin/product-reviews/:id/approve",
    requireAdmin,
    async (req, res) => {
        try {
            if (!isValidId(req.params.id)) {
                return bad(res, "Invalid review ID.");
            }

            const updated = await sql`
                UPDATE product_reviews

                SET
                    status = 'approved',
                    updated_at = NOW()

                WHERE id = ${req.params.id}

                RETURNING id, status
            `;

            if (!updated.length) {
                return bad(res, "Review not found.", 404);
            }

            clearPublicCache("products");

            return res.json({
                success: true,
                message: "Review approved successfully.",
                review: updated[0]
            });

        } catch (error) {
            console.error("Approve review error:", error);
            return bad(res, "Could not approve review.", 500);
        }
    }
);


// REJECT CUSTOMER REVIEW

app.patch(
    "/api/admin/product-reviews/:id/reject",
    requireAdmin,
    async (req, res) => {
        try {
            if (!isValidId(req.params.id)) {
                return bad(res, "Invalid review ID.");
            }

            const updated = await sql`
                UPDATE product_reviews

                SET
                    status = 'rejected',
                    updated_at = NOW()

                WHERE id = ${req.params.id}

                RETURNING id, status
            `;

            if (!updated.length) {
                return bad(res, "Review not found.", 404);
            }

            clearPublicCache("products");

            return res.json({
                success: true,
                message: "Review rejected successfully.",
                review: updated[0]
            });

        } catch (error) {
            console.error("Reject review error:", error);
            return bad(res, "Could not reject review.", 500);
        }
    }
);



 app.delete("/api/admin/product-reviews/:id", requireAdmin, async (req, res) => {
     try {
         if (!isValidId(req.params.id)) return bad(res, "Invalid review ID.");
         const deleted = await sql`
             DELETE FROM product_reviews WHERE id = ${req.params.id}
             RETURNING id, product_id
         `;
         if (!deleted.length) return bad(res, "Review not found.", 404);
         clearPublicCache("products");
         return res.json({ success: true, message: "Review permanently deleted." });
     } catch (error) {
         console.error("Admin delete review error:", error);
         return bad(res, "Could not delete review.", 500);
     }
 });

// END ADMIN PRODUCT REVIEW MODERATION

// Product Details Page API (Gallery up to 4 images + Description + Public Links only)
app.get("/api/products/:id", async (req, res) => {
    try {
        if (!isValidId(req.params.id)) return bad(res, "Invalid product ID.");

        const rows = await sql`
            SELECT
                p.id,
                p.name,
                p.description,
                CASE
                    WHEN p.discount_enabled = TRUE AND p.discount_percent > 0
                    THEN ROUND(p.price * (1 - p.discount_percent / 100.0), 2)
                    ELSE p.price
                END AS price,
                p.price AS old_price,
                CASE WHEN p.discount_enabled = TRUE THEN p.discount_percent ELSE 0 END AS discount_percent,
                p.discount_enabled,
                p.stock_quantity,
                p.image_url,
                p.image_urls,
                p.category,
                p.model_3d_url,
                p.view_360_urls
            FROM products p
            WHERE p.id = ${req.params.id} AND p.is_active = TRUE
            LIMIT 1
        `;

        if (!rows.length) return bad(res, "Product not found.", 404);

        const p = rows[0];
        const gallery = normalizeImageGallery(p.image_urls, p.image_url).slice(0, MAX_PRODUCT_IMAGES);
        const publicLinks = await sql`
            SELECT id, product_id, title, url, platform, sort_order
            FROM product_links
            WHERE product_id = ${p.id} AND visibility = 'public'
            ORDER BY sort_order ASC, id ASC
        `;

        return res.json({
            success: true,
            product: {
                ...p,
                image_url: gallery[0] || p.image_url || "",
                image_urls: gallery,
                model_3d_url: normalizeProduct3DModelUrl(p.model_3d_url),
                view_360_urls: normalizeProduct360Images(p.view_360_urls),
                links: publicLinks
            }
        });
    } catch (error) {
        console.error("Product details error:", error);
        return bad(res, "Could not load product details.", 500);
    }
});

app.get("/api/products/:id/links", async (req, res) => {
    try {
        if (!isValidId(req.params.id)) return bad(res, "Invalid product ID.");
        const links = await sql`
            SELECT id, product_id, title, url, platform, sort_order
            FROM product_links
            WHERE product_id = ${req.params.id} AND visibility = 'public'
            ORDER BY sort_order ASC, id ASC
        `;
        return res.json({ success: true, links });
    } catch (error) {
        console.error("Public product links error:", error);
        return bad(res, "Could not load product links.", 500);
    }
});

app.get("/api/services", async (req, res) => {
    try {
        let services = getPublicCache("services");

        if (!services) {
            services = await sql`
                SELECT id, title, slug, description
                FROM services
                WHERE is_active = TRUE
                ORDER BY id DESC
            `;
            setPublicCache("services", services);
        }

        setPublicCacheHeaders(res);
        return res.json({ success: true, services });
    } catch (error) {
        console.error("Public services error:", error);
        return bad(res, "Could not load services.", 500);
    }
});

// =====================================

 // =====================================================
 // ADMIN SERVICE MANAGEMENT
 // =====================================================
 app.get("/api/admin/services", requireAdmin, async (req, res) => {
     try {
         const services = await sql`
             SELECT id, title, slug, description, is_active, created_at
             FROM services ORDER BY id DESC
         `;
         res.setHeader("Cache-Control", "no-store");
         return res.json({ success: true, services });
     } catch (error) {
         console.error("Admin services list error:", error);
         return bad(res, "Could not load services.", 500);
     }
 });

 app.post("/api/admin/services", requireAdmin, async (req, res) => {
     try {
         const title = str(req.body?.title);
         const slug = str(req.body?.slug).toLowerCase();
         const description = str(req.body?.description);
         const active = req.body?.is_active !== false;
         if (!title || title.length > 180) return bad(res, "Enter a service title (maximum 180 characters).");
         if (!/^[a-z0-9-]{2,180}$/.test(slug)) return bad(res, "Slug must use 2-180 lowercase letters, numbers or hyphens.");
         if (!description || description.length > 5000) return bad(res, "Enter a service description (maximum 5000 characters).");
         const inserted = await sql`
             INSERT INTO services (title, slug, description, is_active)
             VALUES (${title}, ${slug}, ${description}, ${active})
             RETURNING id, title, slug, description, is_active, created_at
         `;
         clearPublicCache("services");
         return res.status(201).json({ success: true, message: "Service created successfully.", service: inserted[0] });
     } catch (error) {
         if (error.code === "23505") return bad(res, "A service with this slug already exists.", 409);
         console.error("Admin create service error:", error);
         return bad(res, "Could not create service.", 500);
     }
 });

 app.put("/api/admin/services/:id", requireAdmin, async (req, res) => {
     try {
         if (!isValidId(req.params.id)) return bad(res, "Invalid service ID.");
         const title = str(req.body?.title);
         const slug = str(req.body?.slug).toLowerCase();
         const description = str(req.body?.description);
         const active = req.body?.is_active !== false;
         if (!title || title.length > 180) return bad(res, "Enter a service title (maximum 180 characters).");
         if (!/^[a-z0-9-]{2,180}$/.test(slug)) return bad(res, "Slug must use 2-180 lowercase letters, numbers or hyphens.");
         if (!description || description.length > 5000) return bad(res, "Enter a service description (maximum 5000 characters).");
         const updated = await sql`
             UPDATE services SET title = ${title}, slug = ${slug},
                 description = ${description}, is_active = ${active}
             WHERE id = ${req.params.id}
             RETURNING id, title, slug, description, is_active, created_at
         `;
         if (!updated.length) return bad(res, "Service not found.", 404);
         clearPublicCache("services");
         return res.json({ success: true, message: "Service updated successfully.", service: updated[0] });
     } catch (error) {
         if (error.code === "23505") return bad(res, "A service with this slug already exists.", 409);
         console.error("Admin update service error:", error);
         return bad(res, "Could not update service.", 500);
     }
 });

 app.delete("/api/admin/services/:id", requireAdmin, async (req, res) => {
     try {
         if (!isValidId(req.params.id)) return bad(res, "Invalid service ID.");
         const deleted = await sql`DELETE FROM services WHERE id = ${req.params.id} RETURNING id`;
         if (!deleted.length) return bad(res, "Service not found.", 404);
         clearPublicCache("services");
         return res.json({ success: true, message: "Service permanently deleted." });
     } catch (error) {
         console.error("Admin delete service error:", error);
         return bad(res, "Could not delete service.", 500);
     }
 });
 // END ADMIN SERVICE MANAGEMENT

async function provisionBusinessMarketplaceStore(customerId, business) {
    const slugBase = str(business.name)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 120);
    const slug = (slugBase || "bazar-ghor-shop") + "-" + String(customerId);
    const notes = "BAZAR GHOR business account auto-provisioned for customer #" + String(customerId);

    // Keep profile creation, supplier creation and their relationship atomic.
    // Each statement runs in the same Neon HTTP transaction; the profile row is
    // inserted once and linked in a later statement (not updated twice in one CTE).
    const [profiles, suppliers, linked] = await sql.transaction([
        sql`
            INSERT INTO marketplace_seller_profiles (
                customer_id, shop_name, slug, category, description,
                district, address, contact_phone, adult_manager_confirmed,
                adult_manager_name, adult_manager_phone, status, admin_note, plan_code
            )
            VALUES (
                ${customerId}, ${business.name}, ${slug}, ${business.category},
                ${business.description}, ${business.district}, ${business.address},
                ${business.contactPhone}, TRUE, ${business.managerName},
                ${business.managerPhone}, 'approved', NULL, 'free'
            )
            RETURNING id
        `,
        sql`
            INSERT INTO suppliers (
                supplier_name, business_name, phone, whatsapp,
                district, address, status, notes, marketplace_seller_profile_id
            )
            SELECT
                m.shop_name, m.shop_name, m.contact_phone, m.contact_phone,
                m.district, m.address, 'active', ${notes}, m.id
            FROM marketplace_seller_profiles m
            WHERE m.customer_id = ${customerId}
            RETURNING id, marketplace_seller_profile_id
        `,
        sql`
            UPDATE marketplace_seller_profiles m
            SET supplier_id = s.id,
                status = 'approved',
                admin_note = NULL,
                updated_at = NOW()
            FROM suppliers s
            WHERE m.customer_id = ${customerId}
              AND s.marketplace_seller_profile_id = m.id
            RETURNING m.id, m.shop_name, m.slug, m.status, m.supplier_id
        `
    ]);

    if (!profiles.length || !suppliers.length || !linked.length) {
        throw new Error("Business Store could not be provisioned.");
    }
    clearPublicCache("products");
    return linked[0];
}

// =====================================
// CUSTOMER REGISTRATION / LOGIN / PROFILE
// =====================================

async function handleCustomerRegister(req, res) {
    try {
        const body = req.body || {};
        const { name, email, phone, password } = body;

        const cleanName = str(name);
        const cleanEmail = str(email).toLowerCase();
        const phoneLookup = getCustomerPhoneLookup(phone);
        const cleanPhone = phoneLookup.canonical;
        const accountType = str(body.account_type || "customer").toLowerCase();
        const businessName = str(body.business_name);
        const businessCategory = str(body.business_category);
        const businessDistrict = str(body.business_district);
        const businessAddress = str(body.business_address);
        const businessDescription = str(body.business_description);
        const adultManagerName = str(body.adult_manager_name);
        const adultManagerPhoneLookup = getCustomerPhoneLookup(body.adult_manager_phone);
        const adultManagerPhone = adultManagerPhoneLookup.canonical;

        if (!cleanName || cleanName.length > 150) return bad(res, "Please enter a valid name.");
        if (!["customer", "business"].includes(accountType)) {
            return bad(res, "Choose Customer Account or Business Account.");
        }
        if (accountType === "business") {
            const managerPhoneDigits = adultManagerPhone.replace(/\D/g, "");
            if (businessName.length < 2 || businessName.length > 180) {
                return bad(res, "Enter a valid Business / Store name (2-180 characters).");
            }
            if (!businessCategory || businessCategory.length > 100) {
                return bad(res, "Choose or enter a business category.");
            }
            if (!businessDistrict || businessDistrict.length > 100 ||
                businessAddress.length < 5 || businessAddress.length > 500) {
                return bad(res, "Enter your business district and full address.");
            }
            if (businessDescription.length > 1500) {
                return bad(res, "Business description must be 1500 characters or less.");
            }
            if (!adultManagerName || adultManagerName.length > 160 ||
                managerPhoneDigits.length < 10 || managerPhoneDigits.length > 15 ||
                !isValidPhone(adultManagerPhone)) {
                return bad(res, "Enter the adult manager / guardian's name and a valid phone number.");
            }
            if (adultManagerPhone === cleanPhone) {
                return bad(res, "The adult manager / guardian must provide a separate contact number.");
            }
            if (body.adult_manager_confirmed !== true) {
                return bad(res, "Confirm that an adult manager or guardian will supervise and manage this business account.");
            }
        }
        if (!cleanEmail || cleanEmail.length > 255 || !EMAIL_REGEX.test(cleanEmail)) {
            return bad(res, "Please enter a valid email address.");
        }
        if (!isValidPhone(cleanPhone)) return bad(res, "Please enter a valid phone number.");
        if (
            typeof password !== "string" ||
            password.length < 6 ||
            Buffer.byteLength(password, "utf8") > 72
        ) {
            return bad(res, "Password must be at least 6 characters and no more than 72 UTF-8 bytes.");
        }

        const phoneTaken = await sql`
            SELECT id FROM customers
            WHERE (
                phone = ${cleanPhone}
                OR REGEXP_REPLACE(phone, '[^0-9]', '', 'g') = ${phoneLookup.canonical}
                OR REGEXP_REPLACE(phone, '[^0-9]', '', 'g') = ${phoneLookup.local}
                OR REGEXP_REPLACE(phone, '[^0-9]', '', 'g') = ${phoneLookup.international}
            )
              AND password_hash IS NOT NULL
            LIMIT 1
        `;

        const existing = await sql`
            SELECT id, phone, password_hash, is_archived
            FROM customers
            WHERE LOWER(TRIM(email)) = ${cleanEmail}
            LIMIT 1
        `;

        if (accountType === "business" && existing.length > 0) {
            const existingStore = await sql`
                SELECT id FROM marketplace_seller_profiles
                WHERE customer_id = ${existing[0].id}
                LIMIT 1
            `;
            if (existingStore.length) {
                return bad(res, "This account already has a Seller Store. Please log in to continue.", 409);
            }
        }

        const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
        let customer;

        if (existing.length > 0) {
            const old = existing[0];

            const oldPhoneLookup = getCustomerPhoneLookup(old.phone);
            const canClaim =
                !old.password_hash &&
                !old.is_archived &&
                oldPhoneLookup.canonical === cleanPhone;

            if (!canClaim) return bad(res, "This email is already registered.", 409);
            if (phoneTaken.length > 0 && String(phoneTaken[0].id) !== String(old.id)) {
                return bad(res, "This phone number is already registered.", 409);
            }

            const updated = await sql`
                UPDATE customers
                SET name = ${cleanName},
                    phone = ${cleanPhone},
                    password_hash = ${passwordHash},
                    account_type = ${accountType},
                    business_name = ${accountType === "business" ? businessName : null},
                    last_login_at = NOW()
                WHERE id = ${old.id} AND password_hash IS NULL
                RETURNING id, name, email, phone, account_type, business_name,
                          address, created_at, token_version
            `;

            if (!updated.length) return bad(res, "This email is already registered.", 409);
            customer = updated[0];
        } else {
            if (phoneTaken.length > 0) return bad(res, "This phone number is already registered.", 409);

            const inserted = await sql`
                INSERT INTO customers (
                    name, email, phone, password_hash, account_type, business_name, last_login_at
                )
                VALUES (
                    ${cleanName}, ${cleanEmail}, ${cleanPhone}, ${passwordHash},
                    ${accountType}, ${accountType === "business" ? businessName : null}, NOW()
                )
                RETURNING id, name, email, phone, account_type, business_name,
                          address, created_at, token_version
            `;
            customer = inserted[0];
        }

        let businessStore = null;
        if (accountType === "business") {
            businessStore = await provisionBusinessMarketplaceStore(customer.id, {
                name: businessName,
                category: businessCategory,
                district: businessDistrict,
                address: businessAddress,
                description: businessDescription,
                contactPhone: cleanPhone,
                managerName: adultManagerName,
                managerPhone: adultManagerPhone
            });
        }

        res.setHeader("Cache-Control", "no-store");

        return res.status(201).json({
            success: true,
            message: accountType === "business"
                ? "Business Account created. Your Business Store is active; submitted products still require Admin product approval."
                : "Registration successful.",
            token: signCustomerToken(customer),
            customer: publicCustomer(customer),
            business_store: businessStore
        });
    } catch (error) {
        console.error("Customer registration error:", error);
        if (error && error.code === "23505") {
            return bad(res, "An account with this email or phone already exists.", 409);
        }
        return bad(res, "Registration failed. Please try again.", 500);
    }
}

async function handleCustomerLogin(req, res) {
    try {
        const { email, phone, identifier, login, password } = req.body || {};
        if (typeof password !== "string" || !password || password.length > 128) {
            return bad(res, "Please enter your email/phone and password.");
        }

        // Accept the current UI field ("login") and legacy API field names.
        const rawId = str(login || identifier || email || phone);
        if (!rawId || rawId.length > 255) {
            return bad(res, "Please enter your email/phone and password.");
        }

        const isEmail = rawId.includes("@");
        const cleanEmail = isEmail ? rawId.toLowerCase() : "";
        const phoneLookup = !isEmail ? getCustomerPhoneLookup(rawId) : null;
        const cleanPhone = phoneLookup ? phoneLookup.canonical : "";

        if (!isEmail && !isValidPhone(cleanPhone)) {
            return bad(res, "Enter a valid email address or phone number.");
        }

        const rows = isEmail
            ? await sql`
                SELECT id, name, email, phone, account_type, business_name,
                       address, created_at, password_hash, token_version, is_archived
                FROM customers
                WHERE LOWER(TRIM(email)) = ${cleanEmail}
                LIMIT 1
              `
            : await sql`
                SELECT id, name, email, phone, account_type, business_name,
                       address, created_at, password_hash, token_version, is_archived
                FROM customers
                WHERE (
                    phone = ${cleanPhone}
                    OR REGEXP_REPLACE(phone, '[^0-9]', '', 'g') = ${phoneLookup.canonical}
                    OR REGEXP_REPLACE(phone, '[^0-9]', '', 'g') = ${phoneLookup.local}
                    OR REGEXP_REPLACE(phone, '[^0-9]', '', 'g') = ${phoneLookup.international}
                )
                LIMIT 1
              `;

        const candidate = rows[0] || null;
        const hashToCheck = candidate && candidate.password_hash ? candidate.password_hash : DUMMY_PASSWORD_HASH;
        const passwordMatch = await bcrypt.compare(password, hashToCheck);

        if (!candidate || !candidate.password_hash || candidate.is_archived || !passwordMatch) {
            return bad(res, "Invalid credentials.", 401);
        }

        const updated = await sql`
            UPDATE customers
            SET last_login_at = NOW()
            WHERE id = ${candidate.id}
            RETURNING id, name, email, phone, account_type, business_name,
                      address, created_at, token_version
        `;

        const customer = updated[0] || candidate;
        res.setHeader("Cache-Control", "no-store");

        return res.json({
            success: true,
            message: "Login successful.",
            token: signCustomerToken(customer),
            customer: publicCustomer(customer)
        });
    } catch (error) {
        console.error("Customer login error:", error);
        return bad(res, "Login failed. Please try again.", 500);
    }
}

app.post("/api/customer/register", registrationLimiter, handleCustomerRegister);
app.post("/api/customers/register", registrationLimiter, handleCustomerRegister);
app.post("/api/customer/login", customerLoginLimiter, handleCustomerLogin);
app.post("/api/customers/login", customerLoginLimiter, handleCustomerLogin);

app.get("/api/customer/me", requireCustomer, (req, res) => {
    res.setHeader("Cache-Control", "no-store");

    // Refresh the signed session whenever the existing customer session is valid.
    // The customer row remains in PostgreSQL; deployment never recreates or clears it.
    return res.json({
        success: true,
        token: signCustomerToken(req.customer),
        customer: publicCustomer(req.customer)
    });
});

// CUSTOMER CHANGE PASSWORD API
app.post("/api/customer/change-password", requireCustomer, customerLoginLimiter, async (req, res) => {
    try {
        const currentPassword = req.body?.currentPassword;
        const newPassword = req.body?.newPassword;
        const confirmPassword = req.body?.confirmPassword;
        if (typeof currentPassword !== "string" || !currentPassword) return bad(res, "বর্তমান পাসওয়ার্ড লিখুন।");
        if (typeof newPassword !== "string" || newPassword.length < 8 || newPassword.length > 128) {
            return bad(res, "নতুন পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।");
        }
        if (newPassword !== confirmPassword) return bad(res, "নতুন পাসওয়ার্ড দুটি মিলছে না।");
        const rows = await sql`
            SELECT id, password_hash
            FROM customers
            WHERE id = ${req.customer.id} AND password_hash IS NOT NULL
            LIMIT 1
        `;
        if (!rows.length) return bad(res, "Customer account পাওয়া যায়নি।", 404);
        const customer = rows[0];
        if (!await bcrypt.compare(currentPassword, customer.password_hash)) {
            return bad(res, "বর্তমান পাসওয়ার্ড সঠিক নয়।", 401);
        }
        if (await bcrypt.compare(newPassword, customer.password_hash)) return bad(res, "আগের পাসওয়ার্ডের বদলে নতুন পাসওয়ার্ড দিন।");
        const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
        const updated = await sql`
            UPDATE customers
            SET password_hash = ${passwordHash}, token_version = COALESCE(token_version, 0) + 1
            WHERE id = ${customer.id}
            RETURNING id, name, email, phone, address, avatar_data, created_at, token_version
        `;
        res.setHeader("Cache-Control", "no-store");
        return res.json({
            success: true,
            message: "পাসওয়ার্ড পরিবর্তন হয়েছে। এই ডিভাইসে আপনার লগইন চালু আছে।",
            token: signCustomerToken(updated[0])
        });
    } catch (error) {
        console.error("Customer password change error:", error);
        return bad(res, "পাসওয়ার্ড পরিবর্তন করা যায়নি।", 500);
    }
});

app.put("/api/customer/profile", requireCustomer, async (req, res) => {
    try {
        const { name, phone, address } = req.body || {};
        const cleanName = name !== undefined ? str(name) : req.customer.name;
        const cleanPhone = phone !== undefined
            ? getCustomerPhoneLookup(phone).canonical
            : req.customer.phone;
        const phoneLookup = getCustomerPhoneLookup(cleanPhone);
        const cleanAddress = address !== undefined ? str(address) : (req.customer.address || "");

        if (!cleanName || cleanName.length > 150) return bad(res, "Please enter a valid name.");
        if (!isValidPhone(cleanPhone)) return bad(res, "Please enter a valid phone number.");
        if (cleanAddress.length > 500) return bad(res, "Address is too long.");

        const phoneTaken = await sql`
            SELECT id FROM customers
            WHERE (
                phone = ${cleanPhone}
                OR REGEXP_REPLACE(phone, '[^0-9]', '', 'g') = ${phoneLookup.canonical}
                OR REGEXP_REPLACE(phone, '[^0-9]', '', 'g') = ${phoneLookup.local}
                OR REGEXP_REPLACE(phone, '[^0-9]', '', 'g') = ${phoneLookup.international}
            )
              AND id <> ${req.customer.id}
              AND password_hash IS NOT NULL
            LIMIT 1
        `;
        if (phoneTaken.length > 0) return bad(res, "This phone number is already in use.", 409);

        const updated = await sql`
            UPDATE customers
            SET name = ${cleanName}, phone = ${cleanPhone}, address = ${cleanAddress}
            WHERE id = ${req.customer.id}
            RETURNING id, name, email, phone, account_type, business_name,
                      address, created_at, token_version
        `;

        res.setHeader("Cache-Control", "no-store");
        return res.json({
            success: true,
            message: "Profile updated.",
            token: signCustomerToken(updated[0]),
            customer: publicCustomer(updated[0])
        });
    } catch (error) {
        console.error("Customer profile update error:", error);
        return bad(res, "Could not update profile.", 500);
    }
});

// =====================================

// =====================================================
// CUSTOMER PROFILE PHOTO (PostgreSQL storage survives app redeploys)
app.put("/api/customer/avatar", requireCustomer, async (req, res) => {
    try {
        const data = str(req.body && req.body.avatar_data);
        if (data && (!/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(data) || data.length > 1400000)) {
            return bad(res, "ছবিটি JPG, PNG বা WEBP হতে হবে এবং ১ MB-এর মধ্যে রাখতে হবে।");
        }
        const updated = await sql`
            UPDATE customers SET avatar_data = ${data || null}
            WHERE id = ${req.customer.id}
            RETURNING id, name, email, phone, address, avatar_data, created_at
        `;
        res.setHeader("Cache-Control", "no-store");
        return res.json({ success: true, customer: publicCustomer(updated[0]) });
    } catch (error) {
        console.error("Customer avatar update error:", error);
        return bad(res, "প্রোফাইল ছবি সংরক্ষণ করা যায়নি।", 500);
    }
});

app.get("/api/customer/wishlist", requireCustomer, async (req, res) => {
    try {
        const products = await sql`
            SELECT p.id, p.name, p.price, p.image_url, p.category, p.stock_quantity
            FROM customer_wishlist w JOIN products p ON p.id = w.product_id
            WHERE w.customer_id = ${req.customer.id} AND p.is_active = TRUE
            ORDER BY w.created_at DESC
        `;
        res.setHeader("Cache-Control", "no-store");
        return res.json({ success: true, products });
    } catch (error) {
        console.error("Customer wishlist error:", error);
        return bad(res, "Wishlist লোড করা যায়নি।", 500);
    }
});
app.post("/api/customer/wishlist/:productId", requireCustomer, async (req, res) => {
    try {
        if (!isValidId(String(req.params.productId))) return bad(res, "Invalid product.");
        const exists = await sql`SELECT id FROM products WHERE id = ${req.params.productId} AND is_active = TRUE LIMIT 1`;
        if (!exists.length) return bad(res, "পণ্যটি পাওয়া যায়নি।", 404);
        await sql`INSERT INTO customer_wishlist (customer_id, product_id) VALUES (${req.customer.id}, ${req.params.productId}) ON CONFLICT DO NOTHING`;
        return res.json({ success: true, message: "Wishlist-এ সেভ হয়েছে।" });
    } catch (error) {
        console.error("Wishlist save error:", error);
        return bad(res, "Wishlist-এ সেভ করা যায়নি।", 500);
    }
});
app.delete("/api/customer/wishlist/:productId", requireCustomer, async (req, res) => {
    try {
        await sql`DELETE FROM customer_wishlist WHERE customer_id = ${req.customer.id} AND product_id = ${req.params.productId}`;
        return res.json({ success: true });
    } catch (error) {
        console.error("Wishlist remove error:", error);
        return bad(res, "Wishlist থেকে সরানো যায়নি।", 500);
    }
});

app.get("/api/customer/followed-stores", requireCustomer, async (req, res) => {
    try {
        const stores = await sql`
            SELECT m.id, m.shop_name, m.slug, m.category, m.district, m.created_at
            FROM customer_store_follows f JOIN marketplace_seller_profiles m ON m.id = f.seller_id
            WHERE f.customer_id = ${req.customer.id} AND m.status = 'approved'
            ORDER BY f.created_at DESC
        `;
        res.setHeader("Cache-Control", "no-store");
        return res.json({ success: true, stores });
    } catch (error) {
        console.error("Followed stores error:", error);
        return bad(res, "Followed stores লোড করা যায়নি।", 500);
    }
});
app.post("/api/customer/followed-stores/:sellerId", requireCustomer, async (req, res) => {
    try {
        if (!isValidId(String(req.params.sellerId))) return bad(res, "Invalid store.");
        const exists = await sql`SELECT id FROM marketplace_seller_profiles WHERE id = ${req.params.sellerId} AND status = 'approved' LIMIT 1`;
        if (!exists.length) return bad(res, "Store পাওয়া যায়নি।", 404);
        await sql`INSERT INTO customer_store_follows (customer_id, seller_id) VALUES (${req.customer.id}, ${req.params.sellerId}) ON CONFLICT DO NOTHING`;
        return res.json({ success: true, message: "Store Follow করা হয়েছে।" });
    } catch (error) {
        console.error("Store follow error:", error);
        return bad(res, "Store Follow করা যায়নি।", 500);
    }
});
app.delete("/api/customer/followed-stores/:sellerId", requireCustomer, async (req, res) => {
    try {
        await sql`DELETE FROM customer_store_follows WHERE customer_id = ${req.customer.id} AND seller_id = ${req.params.sellerId}`;
        return res.json({ success: true });
    } catch (error) {
        console.error("Store unfollow error:", error);
        return bad(res, "Store Unfollow করা যায়নি।", 500);
    }
});

// CUSTOMER ADDRESS BOOK API
// =====================================================

// GET ALL CUSTOMER ADDRESSES
app.get("/api/customer/addresses", requireCustomer, async (req, res) => {
    try {
        const addresses = await sql`
            SELECT
                id, label, recipient_name, phone,
                address_line, is_default, created_at, updated_at
            FROM customer_addresses
            WHERE customer_id = ${req.customer.id}
            ORDER BY is_default DESC, created_at DESC, id DESC
        `;

        res.setHeader("Cache-Control", "no-store");

        return res.json({
            success: true,
            addresses
        });

    } catch (error) {
        console.error("Customer address list error:", error);
        return bad(res, "Could not load delivery addresses.", 500);
    }
});


// ADD NEW ADDRESS
app.post("/api/customer/addresses", requireCustomer, async (req, res) => {
    try {
        const body = req.body || {};

        const label = str(body.label || "Home");
        const recipientName = str(body.recipient_name);
        const phone = normalizePhone(body.phone);
        const addressLine = str(body.address_line);

        if (!label || label.length > 50) {
            return bad(res, "Please enter a valid address label.");
        }

        if (!recipientName || recipientName.length > 150) {
            return bad(res, "Please enter a valid recipient name.");
        }

        if (!isValidPhone(phone)) {
            return bad(res, "Please enter a valid phone number.");
        }

        if (addressLine.length < 8 || addressLine.length > 500) {
            return bad(res, "Address must be between 8 and 500 characters.");
        }

        const countRows = await sql`
            SELECT COUNT(*)::int AS total
            FROM customer_addresses
            WHERE customer_id = ${req.customer.id}
        `;

        const existingCount = Number(countRows[0]?.total || 0);

        if (existingCount >= 10) {
            return bad(res, "You can save a maximum of 10 addresses.", 409);
        }

        const makeDefault =
            body.is_default === true || existingCount === 0;

        let inserted;

        if (makeDefault) {
            inserted = await sql`
                WITH cleared AS (
                    UPDATE customer_addresses
                    SET is_default = FALSE, updated_at = NOW()
                    WHERE customer_id = ${req.customer.id}
                      AND is_default = TRUE
                    RETURNING id
                )
                INSERT INTO customer_addresses (
                    customer_id,
                    label,
                    recipient_name,
                    phone,
                    address_line,
                    is_default
                )
                VALUES (
                    ${req.customer.id},
                    ${label},
                    ${recipientName},
                    ${phone},
                    ${addressLine},
                    TRUE
                )
                RETURNING *
            `;
        } else {
            inserted = await sql`
                INSERT INTO customer_addresses (
                    customer_id,
                    label,
                    recipient_name,
                    phone,
                    address_line,
                    is_default
                )
                VALUES (
                    ${req.customer.id},
                    ${label},
                    ${recipientName},
                    ${phone},
                    ${addressLine},
                    FALSE
                )
                RETURNING *
            `;
        }

        return res.status(201).json({
            success: true,
            message: "Delivery address saved successfully.",
            address: inserted[0]
        });

    } catch (error) {
        console.error("Customer address create error:", error);
        return bad(res, "Could not save delivery address.", 500);
    }
});


// UPDATE EXISTING ADDRESS
app.put("/api/customer/addresses/:id", requireCustomer, async (req, res) => {
    try {
        const id = String(req.params.id);

        if (!isValidId(id)) {
            return bad(res, "Invalid address ID.");
        }

        const existing = await sql`
            SELECT *
            FROM customer_addresses
            WHERE id = ${id}
              AND customer_id = ${req.customer.id}
            LIMIT 1
        `;

        if (!existing.length) {
            return bad(res, "Address not found.", 404);
        }

        const body = req.body || {};
        const current = existing[0];

        const label = body.label !== undefined
            ? str(body.label)
            : current.label;

        const recipientName = body.recipient_name !== undefined
            ? str(body.recipient_name)
            : current.recipient_name;

        const phone = body.phone !== undefined
            ? normalizePhone(body.phone)
            : current.phone;

        const addressLine = body.address_line !== undefined
            ? str(body.address_line)
            : current.address_line;

        if (!label || label.length > 50) {
            return bad(res, "Please enter a valid address label.");
        }

        if (!recipientName || recipientName.length > 150) {
            return bad(res, "Please enter a valid recipient name.");
        }

        if (!isValidPhone(phone)) {
            return bad(res, "Please enter a valid phone number.");
        }

        if (addressLine.length < 8 || addressLine.length > 500) {
            return bad(res, "Address must be between 8 and 500 characters.");
        }

        const updated = await sql`
            UPDATE customer_addresses
            SET
                label = ${label},
                recipient_name = ${recipientName},
                phone = ${phone},
                address_line = ${addressLine},
                updated_at = NOW()
            WHERE id = ${id}
              AND customer_id = ${req.customer.id}
            RETURNING *
        `;

        return res.json({
            success: true,
            message: "Address updated successfully.",
            address: updated[0]
        });

    } catch (error) {
        console.error("Customer address update error:", error);
        return bad(res, "Could not update address.", 500);
    }
});


// SET DEFAULT ADDRESS
app.patch("/api/customer/addresses/:id/default", requireCustomer, async (req, res) => {
    try {
        const id = String(req.params.id);

        if (!isValidId(id)) {
            return bad(res, "Invalid address ID.");
        }

        const existing = await sql`
            SELECT id
            FROM customer_addresses
            WHERE id = ${id}
              AND customer_id = ${req.customer.id}
            LIMIT 1
        `;

        if (!existing.length) {
            return bad(res, "Address not found.", 404);
        }

        const updated = await sql`
            WITH cleared AS (
                UPDATE customer_addresses
                SET is_default = FALSE, updated_at = NOW()
                WHERE customer_id = ${req.customer.id}
                RETURNING id
            )
            UPDATE customer_addresses
            SET is_default = TRUE, updated_at = NOW()
            WHERE id = ${id}
              AND customer_id = ${req.customer.id}
            RETURNING *
        `;

        return res.json({
            success: true,
            message: "Default address updated.",
            address: updated[0]
        });

    } catch (error) {
        console.error("Customer default address error:", error);
        return bad(res, "Could not update default address.", 500);
    }
});


// DELETE ADDRESS
app.delete("/api/customer/addresses/:id", requireCustomer, async (req, res) => {
    try {
        const id = String(req.params.id);

        if (!isValidId(id)) {
            return bad(res, "Invalid address ID.");
        }

        const existing = await sql`
            SELECT id, is_default
            FROM customer_addresses
            WHERE id = ${id}
              AND customer_id = ${req.customer.id}
            LIMIT 1
        `;

        if (!existing.length) {
            return bad(res, "Address not found.", 404);
        }

        const wasDefault = existing[0].is_default === true;

        await sql`
            DELETE FROM customer_addresses
            WHERE id = ${id}
              AND customer_id = ${req.customer.id}
        `;

        if (wasDefault) {
            const nextAddress = await sql`
                SELECT id
                FROM customer_addresses
                WHERE customer_id = ${req.customer.id}
                ORDER BY created_at ASC, id ASC
                LIMIT 1
            `;

            if (nextAddress.length) {
                await sql`
                    UPDATE customer_addresses
                    SET is_default = TRUE, updated_at = NOW()
                    WHERE id = ${nextAddress[0].id}
                      AND customer_id = ${req.customer.id}
                `;
            }
        }

        return res.json({
            success: true,
            message: "Address deleted successfully."
        });

    } catch (error) {
        console.error("Customer address delete error:", error);
        return bad(res, "Could not delete address.", 500);
    }
});

// =====================================================
// END CUSTOMER ADDRESS BOOK API
// =====================================================

// CUSTOMER ORDERS & ORDER TRACKING TIMELINE
// =====================================

// BAZAR_GHOR_ATOMIC_STOCK_V1_ORDER_API

app.post("/api/orders", orderLimiter, optionalCustomer, async (req, res) => {
    try {
        const body = req.body || {};
        const items = Array.isArray(body.items) ? body.items : [];

        if (!items.length) {
            return bad(res, "Your cart is empty.");
        }

        if (items.length > 50) {
            return bad(res, "Too many different items in one order.");
        }

        const customerName = str(body.customer_name || (req.customer && req.customer.name));
        const customerPhone = normalizePhone(body.customer_phone || (req.customer && req.customer.phone));
        const customerEmail = str(body.customer_email || (req.customer && req.customer.email)).toLowerCase();
        const shippingAddress = str(body.shipping_address || body.address || (req.customer && req.customer.address));
        const paymentMethod = str(body.payment_method || "cod").toLowerCase();
        const paymentReference = str(body.payment_reference || "");
        const note = str(body.note || "");

        if (!customerName || customerName.length > 150) {
            return bad(res, "Please enter your name.");
        }

        if (!isValidPhone(customerPhone)) {
            return bad(res, "Please enter a valid phone number.");
        }

        if (customerEmail && (!EMAIL_REGEX.test(customerEmail) || customerEmail.length > 255)) {
            return bad(res, "Please enter a valid email address.");
        }

        if (!shippingAddress || shippingAddress.length > 500) {
            return bad(res, "Please enter a shipping address.");
        }

        if (note.length > 1000) {
            return bad(res, "Order note is too long.");
        }

        const allowedMethods = ["cod", ...ONLINE_METHODS];

        if (!allowedMethods.includes(paymentMethod)) {
            return bad(res, "Unsupported payment method.");
        }

        const paymentSettings = await getSettings();
        if (ONLINE_METHODS.includes(paymentMethod)) {
            const merchantNumber = str(paymentSettings[paymentMethod + "_number"]);
            const paymentEnabled = String(paymentSettings[paymentMethod + "_payment_enabled"]) === "true" && Boolean(merchantNumber);
            if (!paymentEnabled) {
                return bad(
                    res,
                    "এই পেমেন্ট পদ্ধতি এখন বন্ধ আছে। অফিসিয়াল Merchant নম্বর কনফিগার করা হয়নি। Cash on Delivery ব্যবহার করুন।",
                    503
                );
            }
            if (paymentReference.length < 3 || paymentReference.length > 100) {
                return bad(
                    res,
                    "Please enter a valid transaction reference (3-100 characters)."
                );
            }
            const duplicateReference = await sql`
                SELECT id
                FROM orders
                WHERE payment_method = ${paymentMethod}
                  AND LOWER(BTRIM(payment_reference)) = LOWER(BTRIM(${paymentReference}))
                  AND payment_status IN ('pending_verification', 'paid')
                LIMIT 1
            `;
            if (duplicateReference.length) {
                return bad(res, "এই Transaction Reference অন্য অর্ডারে ব্যবহার করা হয়েছে। সঠিক Transaction ID দিন।", 409);
            }
        } else if (paymentReference) {
            return bad(
                res,
                "Cash on Delivery orders must not include a payment reference."
            );
        }

        const initialPaymentStatus = ONLINE_METHODS.includes(paymentMethod)
            ? "pending_verification"
            : "unpaid";

        // Aggregate duplicate product IDs so the same product cannot
        // bypass stock validation by appearing multiple times in the cart.
        const requestedMap = new Map();

        for (const rawItem of items) {
            const productId = Number(rawItem && rawItem.product_id);
            const quantity = Number(rawItem && rawItem.quantity);

            if (
                !Number.isSafeInteger(productId) ||
                productId < 1 ||
                !Number.isSafeInteger(quantity) ||
                quantity < 1 ||
                quantity > 100
            ) {
                return bad(res, "Invalid item or quantity in cart.");
            }

            const totalQuantity = (requestedMap.get(productId) || 0) + quantity;

            if (totalQuantity > 100) {
                return bad(res, "Maximum quantity per product is 100.");
            }

            requestedMap.set(productId, totalQuantity);
        }

        const requestedItems = Array.from(requestedMap.entries()).map(
            ([productId, quantity]) => ({
                product_id: productId,
                quantity
            })
        );

        // Resolve customer account before creating the order.
        let customerId = req.customer ? req.customer.id : null;

        if (!customerId) {
            const existingCustomer = await sql`
                SELECT id
                FROM customers
                WHERE phone = ${customerPhone}
                LIMIT 1
            `;

            if (existingCustomer.length) {
                customerId = existingCustomer[0].id;
            } else {
                const createdCustomer = await sql`
                    INSERT INTO customers (name, email, phone, address)
                    VALUES (
                        ${customerName},
                        ${customerEmail || null},
                        ${customerPhone},
                        ${shippingAddress}
                    )
                    RETURNING id
                `;

                customerId = createdCustomer[0].id;
            }
        }

        const settings = paymentSettings;
        const deliveryCharge = Number(settings.delivery_charge) || 0;

        if (!Number.isFinite(deliveryCharge) || deliveryCharge < 0) {
            return bad(res, "Store delivery charge is not configured correctly.", 503);
        }

        const orderNumber = "BG-" + crypto.randomBytes(8).toString("hex").toUpperCase();
        const trackingNumber =
            "BG-" + crypto.randomBytes(4).toString("hex").toUpperCase();

        // One PostgreSQL statement:
        // 1. Aggregate requested quantities.
        // 2. Lock all matching product rows.
        // 3. Validate all products and stock.
        // 4. Deduct stock only when every requested item is available.
        // 5. Create the order and order items.
        // 6. Record every stock deduction.
        //
        // If any database operation fails, this statement is rolled back.

        const stockResult = await sql`
            WITH requested AS MATERIALIZED (
                SELECT product_id, quantity
                FROM jsonb_to_recordset(${JSON.stringify(requestedItems)}::jsonb)
                    AS request_item(product_id BIGINT, quantity INTEGER)
            ),

            requested_totals AS MATERIALIZED (
                SELECT
                    product_id,
                    SUM(quantity)::INTEGER AS quantity
                FROM requested
                GROUP BY product_id
            ),

            locked_products AS MATERIALIZED (
                SELECT
                    p.id,
                    p.name,
                    p.price,
                    p.discount_enabled,
                    p.discount_percent,
                    p.stock_quantity,
                    p.is_active,
                    p.supplier_id,
                    p.image_url,
                    requested_totals.quantity AS requested_quantity
                FROM products p
                INNER JOIN requested_totals
                    ON requested_totals.product_id = p.id
                ORDER BY p.id
                FOR UPDATE OF p
            ),

            validation AS MATERIALIZED (
                SELECT
                    (
                        (SELECT COUNT(*) FROM locked_products)
                        =
                        (SELECT COUNT(*) FROM requested_totals)
                    ) AS all_found,

                    COALESCE(
                        (
                            SELECT BOOL_AND(
                                is_active IS TRUE
                                AND stock_quantity >= requested_quantity
                            )
                            FROM locked_products
                        ),
                        FALSE
                    ) AS all_available
            ),

            priced AS MATERIALIZED (
                SELECT
                    id AS product_id,
                    name AS product_name,
                    supplier_id,
                    image_url,
                    requested_quantity AS quantity,

                    CASE
                        WHEN discount_enabled IS TRUE
                             AND COALESCE(discount_percent, 0) > 0
                        THEN ROUND(
                            price::numeric *
                            (1 - discount_percent::numeric / 100),
                            2
                        )
                        ELSE price::numeric
                    END AS unit_price

                FROM locked_products
            ),

            line_totals AS MATERIALIZED (
                SELECT
                    product_id,
                    product_name,
                    supplier_id,
                    image_url,
                    quantity,
                    unit_price,
                    ROUND(unit_price * quantity, 2) AS line_total
                FROM priced
            ),

            stock_updated AS (
                UPDATE products p
                SET stock_quantity = p.stock_quantity - line_totals.quantity
                FROM line_totals
                CROSS JOIN validation
                WHERE p.id = line_totals.product_id
                  AND validation.all_found
                  AND validation.all_available
                  AND p.stock_quantity >= line_totals.quantity
                RETURNING p.id
            ),

            stock_gate AS (
                SELECT COUNT(*)::INTEGER AS deducted_count
                FROM stock_updated
            ),

            order_summary AS (
                SELECT
                    COALESCE(SUM(line_total), 0)::NUMERIC(12,2) AS subtotal,
                    MIN(supplier_id) FILTER (
                        WHERE supplier_id IS NOT NULL
                    ) AS primary_supplier_id
                FROM line_totals
            ),

            created_order AS (
                INSERT INTO orders (
                    customer_id,
                    order_number,
                    customer_name,
                    customer_phone,
                    customer_email,
                    shipping_address,
                    subtotal,
                    delivery_charge,
                    total_amount,
                    payment_method,
                    payment_reference,
                    payment_status,
                    status,
                    approval_status,
                    delivery_status,
                    tracking_number,
                    note,
                    supplier_id
                )
                SELECT
                    ${customerId},
                    ${orderNumber},
                    ${customerName},
                    ${customerPhone},
                    ${customerEmail || null},
                    ${shippingAddress},
                    order_summary.subtotal,
                    ${deliveryCharge},
                    order_summary.subtotal + ${deliveryCharge},
                    ${paymentMethod},
                    ${paymentReference || null},
                    ${initialPaymentStatus},
                    'pending',
                    'pending',
                    'pending',
                    ${trackingNumber},
                    ${note || null},
                    order_summary.primary_supplier_id
                FROM order_summary
                CROSS JOIN validation
                CROSS JOIN stock_gate
                WHERE validation.all_found
                  AND validation.all_available
                  AND stock_gate.deducted_count =
                      (SELECT COUNT(*) FROM requested_totals)
                RETURNING *
            ),

            created_items AS (
                INSERT INTO order_items (
                    order_id,
                    product_id,
                    product_name,
                    product_image_url,
                    quantity,
                    unit_price,
                    subtotal,
                    line_total
                )
                SELECT
                    created_order.id,
                    line_totals.product_id,
                    line_totals.product_name,
                    line_totals.image_url,
                    line_totals.quantity,
                    line_totals.unit_price,
                    line_totals.line_total,
                    line_totals.line_total
                FROM created_order
                CROSS JOIN line_totals
                RETURNING
                    id,
                    order_id,
                    product_id,
                    product_name,
                    product_image_url,
                    quantity,
                    unit_price,
                    subtotal,
                    line_total
            ),
            created_handoffs AS (
                INSERT INTO supplier_order_handoffs (
                    order_id, order_item_id, supplier_id, supplier_product_id,
                    quantity, unit_price, subtotal, status, sent_at, updated_at
                )
                SELECT
                    ci.order_id,
                    ci.id,
                    p.supplier_id,
                    sp.id,
                    ci.quantity,
                    ci.unit_price,
                    ci.line_total,
                    'sent',
                    NOW(),
                    NOW()
                FROM created_items ci
                INNER JOIN products p ON p.id = ci.product_id
                INNER JOIN suppliers seller_supplier
                    ON seller_supplier.id = p.supplier_id
                   AND seller_supplier.status = 'active'
                INNER JOIN marketplace_seller_profiles seller_profile
                    ON seller_profile.supplier_id = p.supplier_id
                   AND seller_profile.status = 'approved'
                INNER JOIN supplier_products sp
                    ON sp.product_id = p.id
                   AND sp.supplier_id = p.supplier_id
                   AND sp.approval_status = 'approved'
                WHERE p.supplier_id IS NOT NULL
                  AND COALESCE(sp.admin_approval_note, '') NOT IN (
                      'Deleted by Admin',
                      'Deleted by Supplier',
                      'Deactivated by Admin'
                  )
                RETURNING id
            ),

            stock_ledger AS (
                INSERT INTO order_stock_ledger (
                    order_id,
                    order_item_id,
                    product_id,
                    quantity,
                    movement_type
                )
                SELECT
                    order_id,
                    id,
                    product_id,
                    quantity,
                    'deducted'
                FROM created_items
                RETURNING order_item_id
            )

            SELECT
                (
                    SELECT row_to_json(created_order)
                    FROM created_order
                ) AS order_data,

                COALESCE(
                    (
                        SELECT json_agg(row_to_json(created_items))
                        FROM created_items
                    ),
                    '[]'::json
                ) AS order_items,

                (SELECT all_found FROM validation) AS all_found,
                (SELECT all_available FROM validation) AS all_available,
                (SELECT COUNT(*) FROM stock_ledger) AS ledger_count,
                (SELECT COUNT(*) FROM created_handoffs) AS supplier_handoff_count
        `;

        const result = stockResult[0] || {};

        if (!result.order_data) {
            if (result.all_found === false) {
                return bad(
                    res,
                    "One or more products are unavailable. Please refresh your cart.",
                    409
                );
            }

            if (result.all_available === false) {
                return bad(
                    res,
                    "Insufficient stock for one or more products. Please update your cart.",
                    409
                );
            }

            return bad(
                res,
                "The order could not be created safely. Please try again.",
                409
            );
        }

        const order = typeof result.order_data === "string"
            ? JSON.parse(result.order_data)
            : result.order_data;

        const resolvedItems = typeof result.order_items === "string"
            ? JSON.parse(result.order_items)
            : (Array.isArray(result.order_items) ? result.order_items : []);

        if (Number(result.ledger_count) !== requestedItems.length) {
            console.error("Order stock ledger count mismatch:", {
                orderId: order.id,
                expected: requestedItems.length,
                actual: result.ledger_count
            });
        }

        clearPublicCache("products");

        await recordOrderEvent(
            order.id,
            "order_placed",
            null,
            "pending",
            note || "Order placed and awaiting admin approval.",
            `customer:${customerId}`,
            {
                delivery_location: shippingAddress,
                tracking_number: trackingNumber
            }
        );

        await createCustomerNotification(
            customerId,
            order.id,
            "Order received",
            "Your order " + String(order.order_number || order.id) +
                " has been received and is awaiting admin approval.",
            "order"
        );

        res.setHeader("Cache-Control", "no-store");

        return res.status(201).json({
            success: true,
            message: "Order placed successfully.",
            order: {
                ...order,
                items: resolvedItems
            }
        });

    } catch (error) {
        console.error("Atomic order creation error:", error);
        return bad(res, "Could not place order. Please try again.", 500);
    }
});

// END BAZAR_GHOR_ATOMIC_STOCK_V1_ORDER_API


app.get("/api/customer/orders", requireCustomer, async (req, res) => {
    try {
        const orders = await sql`
            SELECT *
            FROM orders
            WHERE customer_id = ${req.customer.id}
            ORDER BY id DESC
        `;

        const orderIds = orders.map(o => o.id);
        let eventsByOrder = new Map();
        let itemsByOrder = new Map();

        if (orderIds.length > 0) {
            const events = await sql`
                SELECT *
                FROM order_events
                WHERE order_id = ANY(${orderIds})
                ORDER BY created_at ASC, id ASC
            `;
            for (const ev of events) {
                if (!eventsByOrder.has(String(ev.order_id))) eventsByOrder.set(String(ev.order_id), []);
                eventsByOrder.get(String(ev.order_id)).push(ev);
            }

            const items = await sql`
                SELECT *
                FROM order_items
                WHERE order_id = ANY(${orderIds})
                ORDER BY id ASC
            `;
            for (const it of items) {
                if (!itemsByOrder.has(String(it.order_id))) itemsByOrder.set(String(it.order_id), []);
                itemsByOrder.get(String(it.order_id)).push(it);
            }
        }

        const enriched = orders.map(o => ({
            ...o,
            items: itemsByOrder.get(String(o.id)) || [],
            timeline: eventsByOrder.get(String(o.id)) || []
        }));

        res.setHeader("Cache-Control", "no-store");
        return res.json({ success: true, orders: enriched });
    } catch (error) {
        console.error("Customer orders error:", error);
        return bad(res, "Could not load your orders.", 500);
    }
});


// BAZAR_GHOR_RETURN_REFUND_V1_CUSTOMER_API

// Get delivered order items that can be submitted for return.
app.get("/api/customer/returns/eligible-items", requireCustomer, async (req, res) => {
    try {
        const items = await sql`
            SELECT
                oi.id AS order_item_id,
                oi.order_id,
                o.order_number,
                oi.product_name,
                oi.quantity,
                oi.unit_price,
                o.delivered_at
            FROM order_items oi
            INNER JOIN orders o ON o.id = oi.order_id
            WHERE o.customer_id = ${req.customer.id}
              AND (
                  LOWER(COALESCE(o.delivery_status, '')) = 'delivered'
                  OR LOWER(COALESCE(o.status, '')) = 'delivered'
              )
              AND NOT EXISTS (
                  SELECT 1
                  FROM return_requests rr
                  WHERE rr.order_item_id = oi.id
                    AND rr.status <> 'rejected'
              )
            ORDER BY COALESCE(o.delivered_at, o.created_at) DESC, oi.id DESC
        `;

        res.setHeader("Cache-Control", "no-store");
        return res.json({ success: true, items });

    } catch (error) {
        console.error("Eligible return items error:", error);
        return bad(res, "Could not load eligible order items.", 500);
    }
});


// Get the signed-in customer's return requests.
app.get("/api/customer/returns", requireCustomer, async (req, res) => {
    try {
        const requests = await sql`
            SELECT
                rr.*,
                o.order_number
            FROM return_requests rr
            INNER JOIN orders o ON o.id = rr.order_id
            WHERE rr.customer_id = ${req.customer.id}
            ORDER BY rr.created_at DESC, rr.id DESC
        `;

        res.setHeader("Cache-Control", "no-store");
        return res.json({ success: true, requests });

    } catch (error) {
        console.error("Customer returns list error:", error);
        return bad(res, "Could not load your return requests.", 500);
    }
});


// Submit a return request for an item from the customer's own delivered order.
app.post("/api/customer/returns", requireCustomer, async (req, res) => {
    try {
        const body = req.body || {};
        const itemId = String(body.order_item_id || "");
        const quantity = Number(body.quantity);
        const reason = str(body.reason).toLowerCase();
        const details = str(body.details);

        if (!isValidId(itemId)) {
            return bad(res, "Please select a valid order item.");
        }

        if (!Number.isSafeInteger(quantity) || quantity < 1) {
            return bad(res, "Please enter a valid return quantity.");
        }

        const allowedReasons = [
            "damaged",
            "wrong_item",
            "missing_parts",
            "not_as_described",
            "other"
        ];

        if (!allowedReasons.includes(reason)) {
            return bad(res, "Please select a valid return reason.");
        }

        if (details.length < 10 || details.length > 2000) {
            return bad(res, "Please describe the problem using 10 to 2000 characters.");
        }

        const orderItems = await sql`
            SELECT
                oi.id,
                oi.order_id,
                oi.product_id,
                oi.product_name,
                oi.quantity,
                oi.unit_price,
                o.customer_id,
                o.order_number,
                o.status,
                o.delivery_status
            FROM order_items oi
            INNER JOIN orders o ON o.id = oi.order_id
            WHERE oi.id = ${itemId}
              AND o.customer_id = ${req.customer.id}
            LIMIT 1
        `;

        if (!orderItems.length) {
            return bad(res, "Order item not found in your account.", 404);
        }

        const item = orderItems[0];

        const delivered =
            String(item.delivery_status || "").toLowerCase() === "delivered" ||
            String(item.status || "").toLowerCase() === "delivered";

        if (!delivered) {
            return bad(res, "Returns can only be requested for delivered orders.");
        }

        if (quantity > Number(item.quantity)) {
            return bad(res, "Return quantity cannot exceed the purchased quantity.");
        }

        const unitPrice = Number(item.unit_price);

        if (!Number.isFinite(unitPrice) || unitPrice < 0) {
            return bad(res, "The original order price could not be verified.", 409);
        }

        const requestedAmount = Number((unitPrice * quantity).toFixed(2));

        const created = await sql`
            INSERT INTO return_requests (
                order_id,
                order_item_id,
                customer_id,
                product_id,
                product_name,
                quantity,
                unit_price,
                requested_amount,
                reason,
                request_details
            )
            VALUES (
                ${item.order_id},
                ${item.id},
                ${req.customer.id},
                ${item.product_id || null},
                ${item.product_name},
                ${quantity},
                ${unitPrice},
                ${requestedAmount},
                ${reason},
                ${details}
            )
            RETURNING *
        `;

        res.setHeader("Cache-Control", "no-store");
        return res.status(201).json({
            success: true,
            message: "Your return request has been submitted for review.",
            request: created[0]
        });

    } catch (error) {
        if (
            error &&
            (
                error.code === "23505" ||
                String(error.message || "").includes("idx_return_requests_open_item")
            )
        ) {
            return bad(res, "A return request already exists for this order item.", 409);
        }

        console.error("Create return request error:", error);
        return bad(res, "Could not submit your return request.", 500);
    }
});

// END BAZAR_GHOR_RETURN_REFUND_V1_CUSTOMER_API



// BAZAR_GHOR_REAL_ORDER_INVOICE_V1

app.get(
    "/api/customer/orders/:id/invoice",
    requireCustomer,
    async (req, res) => {
        try {
            const orderId = String(req.params.id);

            if (!isValidId(orderId)) {
                return bad(res, "Invalid order ID.");
            }

            // The customer ID restriction prevents access to
            // another customer's private order information.
            const orders = await sql`
                SELECT
                    id,
                    order_number,
                    customer_id,
                    customer_name,
                    customer_phone,
                    customer_email,
                    shipping_address,
                    subtotal,
                    delivery_charge,
                    total_amount,
                    payment_method,
                    payment_status,
                    status,
                    delivery_status,
                    tracking_number,
                    created_at
                FROM orders
                WHERE id = ${orderId}
                  AND customer_id = ${req.customer.id}
                LIMIT 1
            `;

            if (!orders.length) {
                return bad(res, "Order not found in your account.", 404);
            }

            const order = orders[0];

            const items = await sql`
                SELECT
                    id,
                    product_id,
                    product_name,
                    product_image_url,
                    quantity,
                    unit_price,
                    line_total
                FROM order_items
                WHERE order_id = ${order.id}
                ORDER BY id ASC
            `;

            if (!items.length) {
                return bad(res, "Order invoice items could not be found.", 404);
            }

            res.setHeader("Cache-Control", "private, no-store, max-age=0");
            res.setHeader("Pragma", "no-cache");

            return res.json({
                success: true,
                invoice: {
                    order,
                    items
                }
            });

        } catch (error) {
            console.error("Customer invoice error:", error);
            return bad(res, "Could not load this order invoice.", 500);
        }
    }
);

// END BAZAR_GHOR_REAL_ORDER_INVOICE_V1


    // BAZAR GHOR RETURNS REFUNDS MODULE
    // CUSTOMER: VIEW OWN RETURN REQUESTS
    app.get("/api/customer/returns", requireCustomer, async (req, res) => {
        try {
            const requests = await sql`
                SELECT
                    rr.*,
                    o.order_number,
                    oi.product_name,
                    oi.quantity AS purchased_quantity,
                    oi.unit_price
                FROM return_requests rr
                INNER JOIN orders o ON o.id = rr.order_id
                INNER JOIN order_items oi ON oi.id = rr.order_item_id
                WHERE rr.customer_id = ${req.customer.id}
                ORDER BY rr.created_at DESC
            `;

            res.setHeader("Cache-Control", "no-store");

            return res.json({
                success: true,
                requests
            });

        } catch (error) {
            console.error("Customer returns list error:", error);
            return bad(res, "Could not load return requests.", 500);
        }
    });


    // CUSTOMER: CREATE RETURN OR REFUND REQUEST
    app.post(
        "/api/customer/orders/:id/return-requests",
        requireCustomer,
        async (req, res) => {

            try {
                const orderId = String(req.params.id);
                const itemId = String(req.body?.order_item_id || "");

                const quantity = Number(req.body?.quantity);
                const requestType = str(req.body?.request_type).toLowerCase();
                const reason = str(req.body?.reason);

                if (!isValidId(orderId) || !isValidId(itemId)) {
                    return bad(res, "Invalid order or product item ID.");
                }

                if (
                    !Number.isSafeInteger(quantity) ||
                    quantity < 1 ||
                    quantity > 100
                ) {
                    return bad(res, "Please provide a valid return quantity.");
                }

                if (!["return", "refund"].includes(requestType)) {
                    return bad(res, "Invalid return or refund request type.");
                }

                if (!reason || reason.length > 250) {
                    return bad(res, "Please provide a reason (maximum 250 characters).");
                }

                // Only the logged-in customer's delivered order is eligible.
                const eligibleItems = await sql`
                    SELECT
                        oi.id,
                        oi.order_id,
                        oi.quantity,
                        oi.product_id,
                        oi.product_name,
                        oi.unit_price,
                        o.customer_id,
                        o.order_number
                    FROM order_items oi
                    INNER JOIN orders o ON o.id = oi.order_id
                    WHERE oi.id = ${itemId}
                      AND oi.order_id = ${orderId}
                      AND o.customer_id = ${req.customer.id}
                      AND (
                          o.status = 'delivered'
                          OR o.delivery_status = 'delivered'
                      )
                    LIMIT 1
                `;

                if (!eligibleItems.length) {
                    return bad(
                        res,
                        "Only your own delivered order items can be returned.",
                        409
                    );
                }

                const item = eligibleItems[0];

                if (quantity > Number(item.quantity)) {
                    return bad(
                        res,
                        "Requested quantity cannot exceed the purchased quantity.",
                        409
                    );
                }

                const existing = await sql`
                    SELECT id
                    FROM return_requests
                    WHERE order_item_id = ${itemId}
                      AND status <> 'rejected'
                    LIMIT 1
                `;

                if (existing.length) {
                    return bad(
                        res,
                        "A return or refund request already exists for this product in this order.",
                        409
                    );
                }

                const requestedAmount = Number(item.unit_price || 0) * quantity;
                const created = await sql`
                    INSERT INTO return_requests (
                        order_id,
                        order_item_id,
                        customer_id,
                        product_id,
                        product_name,
                        quantity,
                        unit_price,
                        requested_amount,
                        request_details,
                        request_type,
                        requested_quantity,
                        reason,
                        status
                    )
                    VALUES (
                        ${orderId},
                        ${itemId},
                        ${req.customer.id},
                        ${item.product_id || null},
                        ${item.product_name || "Return request"},
                        ${quantity},
                        ${Number(item.unit_price || 0)},
                        ${requestedAmount},
                        ${reason},
                        ${requestType},
                        ${quantity},
                        ${reason},
                        'requested'
                    )
                    RETURNING *
                `;

                if (!created.length) {
                    return bad(res, "Could not create the request.", 500);
                }

                await recordOrderEvent(
                    orderId,
                    "return_refund_request",
                    null,
                    "requested",
                    reason,
                    `customer:${req.customer.id}`
                );

                await createCustomerNotification(
                    req.customer.id,
                    orderId,
                    "Return / Refund Request Received",
                    "Your return or refund request for order " +
                        String(item.order_number || orderId) +
                        " has been submitted for review.",
                    "order"
                );

                return res.status(201).json({
                    success: true,
                    message: "Your return/refund request was submitted.",
                    request: created[0]
                });

            } catch (error) {

                if (error && error.code === "23505") {
                    return bad(
                        res,
                        "A return/refund request already exists for this item.",
                        409
                    );
                }

                console.error("Customer return request error:", error);
                return bad(res, "Could not submit your return/refund request.", 500);
            }
        }
    );
// Public / Customer / Tracking Timeline endpoint (by order ID or tracking number)
app.get("/api/orders/track", publicTrackingLimiter, async (req, res) => {
    try {
        const trackingParam = str(
            req.query.tracking_number || req.query.tracking || ""
        ).toUpperCase();

        const phoneParam = normalizePhone(req.query.phone || "");

        // Do not permit order-ID-only public lookup.
        // Both tracking number and the customer's phone are required.
        if (!trackingParam || !phoneParam) {
            return bad(
                res,
                "Tracking number and customer phone are required."
            );
        }

        if (trackingParam.length > 120) {
            return bad(res, "Invalid tracking number.");
        }

        if (!isValidPhone(phoneParam)) {
            return bad(res, "Please enter a valid customer phone number.");
        }

        const rows = await sql`
            SELECT *
            FROM orders
            WHERE UPPER(tracking_number) = UPPER(${trackingParam})
            LIMIT 1
        `;

        if (!rows.length) {
            return bad(res, "Tracking details not found.", 404);
        }

        const order = rows[0];

        if (normalizePhone(order.customer_phone) !== phoneParam) {
            return bad(
                res,
                "Tracking details not found. Check your information.",
                403
            );
        }

        res.setHeader("Cache-Control", "no-store");
        const timeline = await sql`
            SELECT
                id,
                order_id,
                event_type,
                old_value,
                new_value,
                note,
                delivery_location,
                tracking_number,
                courier_name,
                created_at
            FROM order_events
            WHERE order_id = ${order.id}
            ORDER BY created_at ASC, id ASC
        `;

        return res.json({
            success: true,
            order: {
                id: order.id,
                tracking_number: order.tracking_number,
                status: order.status,
                approval_status: order.approval_status,
                delivery_status: order.delivery_status,
                supplier_progress: order.supplier_progress,
                delivery_location: order.delivery_location,
                delivery_note: order.delivery_note,
                courier_name: order.courier_name,
                delivered_at: order.delivered_at,
                delivery_updated_at: order.delivery_updated_at,
                created_at: order.created_at
            },
            timeline
        });
    } catch (error) {
        console.error("Order tracking error:", error);
        return bad(res, "Could not load tracking details.", 500);
    }
});

// =====================================
// =====================================
// CUSTOMER WEB PUSH API
// =====================================

app.get("/api/push/public-key", (req, res) => {
    res.setHeader("Cache-Control", "no-store");

    return res.json({
        success: true,
        enabled: WEB_PUSH_ENABLED,
        publicKey: WEB_PUSH_ENABLED ? VAPID_PUBLIC_KEY : null
    });
});

app.get("/api/customer/push-subscriptions/status", requireCustomer, async (req, res) => {
    try {
        const rows = await sql`
            SELECT COUNT(*)::int AS subscription_count
            FROM customer_push_subscriptions
            WHERE customer_id = ${req.customer.id}
        `;

        return res.json({
            success: true,
            enabled: WEB_PUSH_ENABLED,
            subscribed: Number(rows[0]?.subscription_count || 0) > 0,
            subscription_count: Number(rows[0]?.subscription_count || 0)
        });

    } catch (error) {
        console.error("Push status error:", error.message);
        return bad(res, "Could not load notification settings.", 500);
    }
});

app.post("/api/customer/push-subscriptions", requireCustomer, async (req, res) => {
    try {
        if (!WEB_PUSH_ENABLED) {
            return bad(res, "Push notifications are not configured.", 503);
        }

        const sub = req.body?.subscription || req.body || {};
        const endpoint = str(sub.endpoint);
        const p256dh = str(sub.keys?.p256dh);
        const auth = str(sub.keys?.auth);

        if (!endpoint || endpoint.length > 2048 || !p256dh || !auth) {
            return bad(res, "Invalid browser push subscription.");
        }

        let parsed;

        try {
            parsed = new URL(endpoint);
        } catch {
            return bad(res, "Invalid push endpoint.");
        }

        if (parsed.protocol !== "https:") {
            return bad(res, "Push endpoint must use HTTPS.");
        }

        const host = parsed.hostname.toLowerCase();

        const allowedPushHost =
            host === "fcm.googleapis.com" ||
            host === "updates.push.services.mozilla.com" ||
            host === "push.services.mozilla.com" ||
            host.endsWith(".push.services.mozilla.com") ||
            host === "web.push.apple.com" ||
            host.endsWith(".push.apple.com") ||
            host.endsWith(".notify.windows.com");

        if (!allowedPushHost) {
            return bad(res, "This browser push provider is not supported.");
        }

        if (p256dh.length > 500 || auth.length > 500) {
            return bad(res, "Invalid push encryption keys.");
        }

        await sql`
            INSERT INTO customer_push_subscriptions (
                customer_id,
                endpoint,
                p256dh,
                auth,
                user_agent,
                updated_at
            )
            VALUES (
                ${req.customer.id},
                ${endpoint},
                ${p256dh},
                ${auth},
                ${str(req.headers["user-agent"]).slice(0, 500)},
                NOW()
            )
            ON CONFLICT (endpoint)
            DO UPDATE SET
                customer_id = EXCLUDED.customer_id,
                p256dh = EXCLUDED.p256dh,
                auth = EXCLUDED.auth,
                user_agent = EXCLUDED.user_agent,
                updated_at = NOW()
        `;

        return res.status(201).json({
            success: true,
            message: "Push subscription saved."
        });

    } catch (error) {
        console.error("Save push subscription error:", error.message);
        return bad(res, "Could not save push subscription.", 500);
    }
});

app.delete("/api/customer/push-subscriptions", requireCustomer, async (req, res) => {
    try {
        const endpoint = str(req.body?.endpoint);

        if (!endpoint || endpoint.length > 2048) {
            return bad(res, "A valid subscription endpoint is required.");
        }

        await sql`
            DELETE FROM customer_push_subscriptions
            WHERE customer_id = ${req.customer.id}
              AND endpoint = ${endpoint}
        `;

        return res.json({
            success: true,
            message: "Push subscription removed."
        });

    } catch (error) {
        console.error("Remove push subscription error:", error.message);
        return bad(res, "Could not remove push subscription.", 500);
    }
});

app.post("/api/customer/push/test", requireCustomer, async (req, res) => {
    try {
        if (!WEB_PUSH_ENABLED) {
            return bad(res, "Push notifications are not configured.", 503);
        }

        const result = await sendCustomerWebPush(
            req.customer.id,
            "BAZAR GHOR Test Notification",
            "Push notifications are working on this device.",
            null
        );

        if (!result.sent) {
            return bad(res, "No active push subscription found.", 404);
        }

        return res.json({
            success: true,
            message: "Test notification submitted to the browser push service.",
            sent: result.sent,
            failed: result.failed
        });

    } catch (error) {
        console.error("Push test error:", error.message);
        return bad(res, "Could not send test notification.", 500);
    }
});

// CONTACT MESSAGES
// =====================================

app.post("/api/contact", contactLimiter, optionalCustomer, async (req, res) => {
    try {
        const { name, email, phone, subject, message, order_id } = req.body || {};
        const cleanName = str(name);
        const cleanEmail = str(email).toLowerCase();
        const cleanPhone = normalizePhone(phone || "");
        const cleanSubject = str(subject || "General Inquiry");
        const cleanMessage = str(message);
        const cleanOrderId = order_id && isValidId(String(order_id)) ? Number(order_id) : null;

        if (!cleanName || cleanName.length > 150) return bad(res, "Please enter your name.");
        if (!cleanEmail || !EMAIL_REGEX.test(cleanEmail) || cleanEmail.length > 255) {
            return bad(res, "Please enter a valid email address.");
        }
        if (!cleanMessage || cleanMessage.length > 2000) {
            return bad(res, "Please enter a message.");
        }

        const inserted = await sql`
            INSERT INTO messages (customer_id, order_id, name, email, phone, subject, message)
            VALUES (
                ${req.customer ? req.customer.id : null},
                ${cleanOrderId},
                ${cleanName},
                ${cleanEmail},
                ${cleanPhone || null},
                ${cleanSubject.slice(0, 200)},
                ${cleanMessage}
            )
            RETURNING *
        `;

        return res.status(201).json({ success: true, message: "Message sent successfully.", data: inserted[0] });
    } catch (error) {
        console.error("Contact error:", error);
        return bad(res, "Could not send message.", 500);
    }
});

// =====================================

// =====================================================
// REAL CUSTOMER SUPPORT TICKET API
// =====================================================

// CUSTOMER: LIST OWN TICKETS AND FULL CONVERSATIONS
app.get("/api/customer/messages", requireCustomer, async (req, res) => {
    try {
        const messages = await sql`
            SELECT
                m.id,
                m.ticket_number,
                m.order_id,
                m.subject,
                m.message,
                m.category,
                m.priority,
                m.status,
                m.ticket_status,
                m.admin_reply,
                m.replied_at,
                m.created_at,

                COALESCE(
                    (
                        SELECT json_agg(
                            json_build_object(
                                'id', r.id,
                                'sender_role', r.sender_role,
                                'message', r.message,
                                'created_at', r.created_at
                            )
                            ORDER BY r.created_at ASC, r.id ASC
                        )
                        FROM support_ticket_replies r
                        WHERE r.ticket_id = m.id
                    ),
                    '[]'::json
                ) AS replies

            FROM messages m
            WHERE m.customer_id = ${req.customer.id}
            ORDER BY m.created_at DESC, m.id DESC
            LIMIT 100
        `;

        res.setHeader("Cache-Control", "no-store");

        return res.json({
            success: true,
            messages
        });

    } catch (error) {
        console.error("Customer support list error:", error);
        return bad(res, "Could not load your support tickets.", 500);
    }
});

// CUSTOMER: CREATE A REAL SUPPORT TICKET
app.post("/api/customer/messages", requireCustomer, async (req, res) => {
    try {
        const body = req.body || {};

        const subject = str(body.subject);
        const message = str(body.message);
        const category = str(body.category || "general").toLowerCase();
        const priority = str(body.priority || "normal").toLowerCase();

        const allowedCategories = [
            "order",
            "payment",
            "delivery",
            "product",
            "refund",
            "account",
            "general"
        ];

        const allowedPriorities = [
            "low",
            "normal",
            "high"
        ];

        if (!subject || subject.length > 200) {
            return bad(res, "Please provide a valid ticket subject.");
        }

        if (!message || message.length < 5 || message.length > 5000) {
            return bad(res, "Message must contain 5 to 5000 characters.");
        }

        if (!allowedCategories.includes(category)) {
            return bad(res, "Invalid support category.");
        }

        if (!allowedPriorities.includes(priority)) {
            return bad(res, "Invalid support priority.");
        }

        let orderId = null;

        if (
            body.order_id !== undefined &&
            body.order_id !== null &&
            String(body.order_id).trim() !== ""
        ) {
            const rawOrderId = String(body.order_id).trim();

            if (!isValidId(rawOrderId)) {
                return bad(res, "Invalid order ID.");
            }

            const ownOrder = await sql`
                SELECT id
                FROM orders
                WHERE id = ${rawOrderId}
                  AND customer_id = ${req.customer.id}
                LIMIT 1
            `;

            if (!ownOrder.length) {
                return bad(
                    res,
                    "This order does not belong to your account.",
                    403
                );
            }

            orderId = ownOrder[0].id;
        }

        const ticketNumber =
            "BGH-SUP-" +
            crypto.randomBytes(5).toString("hex").toUpperCase();

        const inserted = await sql`
            INSERT INTO messages (
                customer_id,
                order_id,
                name,
                phone,
                email,
                subject,
                message,
                status,
                category,
                priority,
                ticket_number,
                ticket_status
            )
            VALUES (
                ${req.customer.id},
                ${orderId},
                ${req.customer.name},
                ${req.customer.phone},
                ${req.customer.email || null},
                ${subject},
                ${message},
                'unread',
                ${category},
                ${priority},
                ${ticketNumber},
                'open'
            )
            RETURNING
                id,
                ticket_number,
                subject,
                category,
                priority,
                ticket_status,
                created_at
        `;

        res.setHeader("Cache-Control", "no-store");

        return res.status(201).json({
            success: true,
            message: "Support ticket created successfully.",
            ticket: inserted[0]
        });

    } catch (error) {
        console.error("Create customer ticket error:", error);
        return bad(res, "Could not create your support ticket.", 500);
    }
});

// CUSTOMER: REPLY TO OWN TICKET
app.post(
    "/api/customer/messages/:id/replies",
    requireCustomer,
    async (req, res) => {
        try {
            const id = String(req.params.id);
            const message = str(req.body?.message);

            if (!isValidId(id)) {
                return bad(res, "Invalid support ticket ID.");
            }

            if (!message || message.length < 2 || message.length > 5000) {
                return bad(res, "Reply must contain 2 to 5000 characters.");
            }

            const result = await sql`
                WITH owned_ticket AS MATERIALIZED (
                    SELECT id
                    FROM messages
                    WHERE id = ${id}
                      AND customer_id = ${req.customer.id}
                    FOR UPDATE
                ),

                inserted_reply AS (
                    INSERT INTO support_ticket_replies (
                        ticket_id,
                        sender_role,
                        sender_id,
                        message
                    )
                    SELECT
                        id,
                        'customer',
                        ${req.customer.id},
                        ${message}
                    FROM owned_ticket
                    RETURNING ticket_id
                ),

                updated_ticket AS (
                    UPDATE messages
                    SET
                        status = 'unread',
                        ticket_status = 'open',
                        updated_at = NOW()
                    WHERE id IN (
                        SELECT ticket_id FROM inserted_reply
                    )
                    RETURNING id
                )

                SELECT id FROM updated_ticket
            `;

            if (!result.length) {
                return bad(res, "Support ticket not found.", 404);
            }

            return res.status(201).json({
                success: true,
                message: "Your reply was sent successfully."
            });

        } catch (error) {
            console.error("Customer ticket reply error:", error);
            return bad(res, "Could not send your reply.", 500);
        }
    }
);

// END REAL CUSTOMER SUPPORT TICKET API

// Single customer messages handler is defined in the ticket API above.

// ADMIN MESSAGES API ROUTES
// =====================================

// 1. GET ALL MESSAGES
app.get("/api/admin/messages", requireAdmin, async (req, res) => {
    try {
        const rows = await sql`
            SELECT
                m.*,

                COALESCE(
                    (
                        SELECT json_agg(
                            json_build_object(
                                'id', r.id,
                                'sender_role', r.sender_role,
                                'sender_id', r.sender_id,
                                'message', r.message,
                                'created_at', r.created_at
                            )
                            ORDER BY r.created_at ASC, r.id ASC
                        )
                        FROM support_ticket_replies r
                        WHERE r.ticket_id = m.id
                    ),
                    '[]'::json
                ) AS replies

            FROM messages m
            ORDER BY m.created_at DESC, m.id DESC
            LIMIT 500
        `;

        res.setHeader("Cache-Control", "no-store");

        return res.json({
            success: true,
            messages: rows
        });

    } catch (error) {
        console.error("Get admin messages error:", error);
        return bad(res, "Could not load messages.", 500);
    }
});

// 2. GET SINGLE MESSAGE
app.get("/api/admin/messages/:id", requireAdmin, async (req, res) => {
    try {
        const id = String(req.params.id);

        if (!isValidId(id)) {
            return bad(res, "Invalid message ID.", 400);
        }

        const rows = await sql`
            SELECT
                m.*,
                COALESCE(
                    (
                        SELECT json_agg(
                            json_build_object(
                                'id', r.id,
                                'sender_role', r.sender_role,
                                'sender_id', r.sender_id,
                                'message', r.message,
                                'created_at', r.created_at
                            )
                            ORDER BY r.created_at ASC, r.id ASC
                        )
                        FROM support_ticket_replies r
                        WHERE r.ticket_id = m.id
                    ),
                    '[]'::json
                ) AS replies
            FROM messages m
            WHERE m.id = ${Number(id)}
            LIMIT 1
        `;

        if (!rows.length) {
            return bad(res, "Message not found.", 404);
        }

        return res.json({
            success: true,
            message: rows[0]
        });

    } catch (error) {
        console.error("Get single admin message error:", error);
        return bad(res, "Could not load message.", 500);
    }
});

// 3. UPDATE MESSAGE STATUS
app.patch("/api/admin/messages/:id/status", requireAdmin, async (req, res) => {
    try {
        const id = String(req.params.id);
        const status = str(req.body?.status).toLowerCase();

        if (!isValidId(id)) {
            return bad(res, "Invalid message ID.", 400);
        }

        if (!["read", "unread"].includes(status)) {
            return bad(res, "Status must be read or unread.", 400);
        }

        const rows = await sql`
            UPDATE messages
            SET status = ${status}
            WHERE id = ${Number(id)}
            RETURNING *
        `;

        if (!rows.length) {
            return bad(res, "Message not found.", 404);
        }

        return res.json({
            success: true,
            message: "Message status updated.",
            data: rows[0]
        });
    } catch (error) {
        console.error("Update message status error:", error);
        return bad(res, "Could not update message status.", 500);
    }
});


// 4. DELETE MESSAGE

// ADMIN: UPDATE REAL SUPPORT TICKET STATUS
app.patch(
    "/api/admin/messages/:id/ticket-status",
    requireAdmin,
    async (req, res) => {
        try {
            const id = String(req.params.id);
            const status = str(req.body?.status).toLowerCase();

            if (!isValidId(id)) {
                return bad(res, "Invalid ticket ID.");
            }

            const allowed = [
                "open",
                "in_progress",
                "waiting_customer",
                "resolved",
                "closed"
            ];

            if (!allowed.includes(status)) {
                return bad(res, "Invalid ticket status.");
            }

            const updated = await sql`
                UPDATE messages
                SET
                    ticket_status = ${status},
                    updated_at = NOW()
                WHERE id = ${id}
                RETURNING id, ticket_number, ticket_status, customer_id
            `;

            if (!updated.length) {
                return bad(res, "Ticket not found.", 404);
            }

            if (updated[0].customer_id) {
                await createCustomerNotification(
                    updated[0].customer_id,
                    updated[0].id,
                    "Support ticket updated",
                    "Your ticket " +
                        String(updated[0].ticket_number || updated[0].id) +
                        " status is now " + status.replaceAll("_", " ") + ".",
                    "support"
                );
            }

            return res.json({
                success: true,
                message: "Ticket status updated.",
                ticket: updated[0]
            });

        } catch (error) {
            console.error("Admin ticket status error:", error);
            return bad(res, "Could not update ticket status.", 500);
        }
    }
);

app.delete("/api/admin/messages/:id", requireAdmin, async (req, res) => {
    try {
        const id = String(req.params.id);

        if (!isValidId(id)) {
            return bad(res, "Invalid message ID.", 400);
        }

        const rows = await sql`
            DELETE FROM messages
            WHERE id = ${Number(id)}
            RETURNING id
        `;

        if (!rows.length) {
            return bad(res, "Message not found.", 404);
        }

        return res.json({
            success: true,
            message: "Message deleted successfully."
        });
    } catch (error) {
        console.error("Delete message error:", error);
        return bad(res, "Could not delete message.", 500);
    }
});


// =====================================

// =====================================================
// ADMIN CUSTOMER SUPPORT - REPLY API
// =====================================================

app.patch(
    "/api/admin/messages/:id/reply",
    requireAdmin,
    async (req, res) => {
        try {
            const id = String(req.params.id);
            const reply = str(req.body?.reply);

            if (!isValidId(id)) {
                return bad(res, "Invalid message ID.");
            }

            if (!reply || reply.length < 2 || reply.length > 5000) {
                return bad(res, "Reply must contain 2 to 5000 characters.");
            }

            const updated = await sql`
                WITH changed_ticket AS (
                    UPDATE messages
                    SET
                        admin_reply = ${reply},
                        replied_at = NOW(),
                        status = 'read',
                        ticket_status = 'waiting_customer',
                        updated_at = NOW()
                    WHERE id = ${id}
                    RETURNING
                        id,
                        customer_id,
                        name,
                        email,
                        phone,
                        subject,
                        message,
                        status,
                        ticket_number,
                        ticket_status,
                        admin_reply,
                        replied_at,
                        created_at
                ),

                inserted_reply AS (
                    INSERT INTO support_ticket_replies (
                        ticket_id,
                        sender_role,
                        sender_id,
                        message
                    )
                    SELECT
                        id,
                        'admin',
                        ${req.admin.id},
                        ${reply}
                    FROM changed_ticket
                    RETURNING ticket_id
                )

                SELECT
                    changed_ticket.*,
                    (SELECT COUNT(*) FROM inserted_reply) AS reply_saved
                FROM changed_ticket
            `;

            if (!updated.length) {
                return bad(res, "Support ticket not found.", 404);
            }

            const ticket = updated[0];

            if (ticket.customer_id) {
                await createCustomerNotification(
                    ticket.customer_id,
                    ticket.id,
                    "New support reply",
                    "BAZAR GHOR Support replied to ticket " +
                        String(ticket.ticket_number || ticket.id) + ".",
                    "support"
                );
            }

            return res.json({
                success: true,
                message: "Admin reply saved successfully.",
                data: ticket
            });

        } catch (error) {
            console.error("Admin support reply error:", error);
            return bad(res, "Could not save support reply.", 500);
        }
    }
);
// =====================================================
// END CUSTOMER SUPPORT REPLY API
// =====================================================


// =====================================================
// AUTO IMPROVEMENT: SUPPLIER ORDER HANDOFF SYSTEM
// =====================================================

// ADMIN: LIST ALL SUPPLIER HANDOFFS
app.get("/api/admin/supplier-order-handoffs", requireAdmin, async (req, res) => {
    try {
        const handoffs = await sql`
            SELECT
                h.*,
                s.supplier_name,
                s.business_name,
                o.order_number,
                oi.product_name
            FROM supplier_order_handoffs h
            INNER JOIN suppliers s ON s.id = h.supplier_id
            INNER JOIN orders o ON o.id = h.order_id
            INNER JOIN order_items oi ON oi.id = h.order_item_id
            ORDER BY h.sent_at DESC, h.id DESC
        `;

        res.setHeader("Cache-Control", "no-store");
        return res.json({ success: true, handoffs });

    } catch (error) {
        console.error("Supplier handoff list error:", error);
        return bad(res, "Could not load supplier handoffs.", 500);
    }
});

// ADMIN: GET ORDER ITEMS
app.get("/api/admin/orders/:id/items", requireAdmin, async (req, res) => {
    try {
        if (!isValidId(String(req.params.id))) {
            return bad(res, "Invalid order ID.");
        }

        const items = await sql`
            SELECT
                id,
                order_id,
                product_id,
                product_name,
                product_image_url,
                quantity,
                unit_price,
                line_total,
                line_total AS subtotal
            FROM order_items
            WHERE order_id = ${req.params.id}
            ORDER BY id ASC
        `;

        return res.json({ success: true, items });

    } catch (error) {
        console.error("Admin order items error:", error);
        return bad(res, "Could not load order items.", 500);
    }
});

// ADMIN: GET ORDER TRACKING TIMELINE
app.get("/api/admin/orders/:id/tracking", requireAdmin, async (req, res) => {
    try {
        if (!isValidId(String(req.params.id))) {
            return bad(res, "Invalid order ID.");
        }

        const events = await sql`
            SELECT *
            FROM order_events
            WHERE order_id = ${req.params.id}
            ORDER BY created_at ASC, id ASC
        `;

        return res.json({ success: true, events });

    } catch (error) {
        console.error("Admin order tracking error:", error);
        return bad(res, "Could not load tracking information.", 500);
    }
});

// ADMIN: SUPPLIER OPTIONS FOR ONE ORDER ITEM
app.get(
    "/api/admin/orders/:orderId/items/:itemId/supplier-options",
    requireAdmin,
    async (req, res) => {
        try {
            const { orderId, itemId } = req.params;

            if (!isValidId(String(orderId)) || !isValidId(String(itemId))) {
                return bad(res, "Invalid order or item ID.");
            }

            const items = await sql`
                SELECT id, order_id, product_id, quantity
                FROM order_items
                WHERE id = ${itemId}
                  AND order_id = ${orderId}
                LIMIT 1
            `;

            if (!items.length) {
                return bad(res, "Order item not found.", 404);
            }

            const item = items[0];

            const suppliers = await sql`
                SELECT
                    sp.id AS supplier_product_id,
                    sp.supplier_id,
                    sp.product_id,
                    sp.stock_available,
                    s.supplier_name,
                    s.business_name
                FROM supplier_products sp
                INNER JOIN suppliers s ON s.id = sp.supplier_id
                WHERE sp.product_id = ${item.product_id}
                  AND sp.approval_status = 'approved'
                  AND sp.stock_available >= ${item.quantity}
                  AND s.status = 'active'
                  AND NOT EXISTS (
                      SELECT 1
                      FROM supplier_order_handoffs previous
                      WHERE previous.order_item_id = ${item.id}
                        AND previous.supplier_id = s.id
                        AND previous.status = 'admin_rejected'
                  )
                  AND COALESCE(sp.admin_approval_note, '') NOT IN (
                      'Deleted by Admin',
                      'Deleted by Supplier',
                      'Deactivated by Admin'
                  )
                ORDER BY sp.stock_available DESC, s.supplier_name ASC
            `;

            return res.json({ success: true, suppliers });

        } catch (error) {
            console.error("Supplier options error:", error);
            return bad(res, "Could not load supplier options.", 500);
        }
    }
);

// ADMIN: SEND ORDER ITEM TO SUPPLIER
app.post(
    "/api/admin/orders/:orderId/items/:itemId/handoff",
    requireAdmin,
    async (req, res) => {
        try {
            const { orderId, itemId } = req.params;
            const supplierProductId = String(
                req.body?.supplier_product_id || ""
            );

            if (
                !isValidId(String(orderId)) ||
                !isValidId(String(itemId)) ||
                !isValidId(supplierProductId)
            ) {
                return bad(res, "Invalid order, item, or supplier product.");
            }

            // Lock the order item and supplier stock while creating
            // a unique handoff. One item can only have one handoff.
            const inserted = await sql`
                WITH target AS MATERIALIZED (
                    SELECT
                        oi.id AS order_item_id,
                        oi.order_id,
                        oi.product_id,
                        oi.quantity,
                        oi.unit_price,
                        sp.id AS supplier_product_id,
                        sp.supplier_id
                    FROM order_items oi
                    INNER JOIN orders o ON o.id = oi.order_id
                    INNER JOIN supplier_products sp
                        ON sp.id = ${supplierProductId}
                       AND sp.product_id = oi.product_id
                    INNER JOIN suppliers s
                        ON s.id = sp.supplier_id
                    WHERE oi.id = ${itemId}
                      AND oi.order_id = ${orderId}
                      AND o.status NOT IN ('cancelled', 'rejected')
                      AND s.status = 'active'
                      AND NOT EXISTS (
                          SELECT 1
                          FROM supplier_order_handoffs previous
                          WHERE previous.order_item_id = oi.id
                            AND previous.supplier_id = s.id
                            AND previous.status = 'admin_rejected'
                      )
                      AND sp.approval_status = 'approved'
                      AND sp.stock_available >= oi.quantity
                      AND COALESCE(sp.admin_approval_note, '') NOT IN (
                          'Deleted by Admin',
                          'Deleted by Supplier',
                          'Deactivated by Admin'
                      )
                    FOR UPDATE OF oi, sp
                ),

                new_handoff AS (
                    INSERT INTO supplier_order_handoffs (
                        order_id,
                        order_item_id,
                        supplier_id,
                        supplier_product_id,
                        quantity,
                        unit_price,
                        subtotal,
                        status,
                        sent_by_admin_id
                    )
                    SELECT
                        order_id,
                        order_item_id,
                        supplier_id,
                        supplier_product_id,
                        quantity,
                        unit_price,
                        ROUND(unit_price * quantity, 2),
                        'sent',
                        ${req.admin.id}
                    FROM target
                    ON CONFLICT (order_item_id)
                    WHERE status IN ('sent', 'accepted', 'rejected', 'admin_approved')
                    DO NOTHING
                    RETURNING *
                )

                SELECT * FROM new_handoff
            `;

            if (!inserted.length) {
                return bad(
                    res,
                    "Handoff could not be created. Check supplier stock or whether this item was already assigned.",
                    409
                );
            }

            const handoff = inserted[0];

            await recordOrderEvent(
                handoff.order_id,
                "supplier_handoff_sent",
                null,
                "sent",
                "Order item sent to supplier #" + handoff.supplier_id,
                `admin:${req.admin.id}`
            );

            return res.status(201).json({
                success: true,
                message: "Order item sent to supplier successfully.",
                handoff
            });

        } catch (error) {
            console.error("Create supplier handoff error:", error);
            return bad(res, "Could not send order item to supplier.", 500);
        }
    }
);

// SUPPLIER: LIST ONLY OWN HANDOFFS
app.get(
    "/api/supplier/handoffs",
    supplierAuth.requireSupplier,
    async (req, res) => {
        try {
            const orders = await sql`
                SELECT
                    h.id,
                    h.id AS handoff_id,
                    h.order_id,
                    h.order_item_id,
                    h.supplier_id,
                    h.status,
                    h.status AS handoff_status,
                    h.quantity,
                    h.unit_price,
                    h.subtotal,
                    h.supplier_response_note,
                    h.admin_note,
                    h.delivery_status,
                    h.delivery_note AS supplier_note,
                    h.delivery_updated_at,
                    h.sent_at,
                    o.order_number,
                    oi.product_name,
                    oi.product_image_url,

                    CASE
                        WHEN h.status = 'admin_approved'
                        THEN o.customer_name
                        ELSE NULL
                    END AS customer_name,

                    CASE
                        WHEN h.status = 'admin_approved'
                        THEN o.customer_phone
                        ELSE NULL
                    END AS customer_phone,

                    CASE
                        WHEN h.status = 'admin_approved'
                        THEN o.shipping_address
                        ELSE NULL
                    END AS delivery_address

                FROM supplier_order_handoffs h
                INNER JOIN orders o ON o.id = h.order_id
                INNER JOIN order_items oi ON oi.id = h.order_item_id

                WHERE h.supplier_id = ${req.supplier.id}

                ORDER BY h.sent_at DESC, h.id DESC
            `;

            res.setHeader("Cache-Control", "no-store");
            return res.json({ success: true, orders });

        } catch (error) {
            console.error("Supplier handoff list error:", error);
            return bad(res, "Could not load your supplier orders.", 500);
        }
    }
);

// SUPPLIER: ACCEPT OR REJECT HANDOFF
app.patch(
    "/api/supplier/handoffs/:id/respond",
    supplierAuth.requireSupplier,
    async (req, res) => {
        try {
            const id = String(req.params.id);
            const decision = str(req.body?.decision).toLowerCase();
            const responseNote = str(req.body?.response_note).slice(0, 2000);

            if (!isValidId(id)) {
                return bad(res, "Invalid handoff ID.");
            }

            if (!["accepted", "rejected"].includes(decision)) {
                return bad(res, "Invalid supplier decision.");
            }

            if (decision === "rejected" && !responseNote) {
                return bad(res, "Please provide a rejection reason.");
            }

            const updated = await sql`
                UPDATE supplier_order_handoffs
                SET
                    status = ${decision},
                    supplier_response_note = ${responseNote || null},
                    responded_at = NOW(),
                    updated_at = NOW()
                WHERE id = ${id}
                  AND supplier_id = ${req.supplier.id}
                  AND status = 'sent'
                RETURNING *
            `;

            if (!updated.length) {
                return bad(
                    res,
                    "Handoff not found, already answered, or not assigned to your supplier account.",
                    404
                );
            }

            const handoff = updated[0];

            await recordOrderEvent(
                handoff.order_id,
                "supplier_response",
                "sent",
                decision,
                responseNote || "Supplier responded to the order.",
                `supplier:${req.supplier.id}`
            );

            return res.json({
                success: true,
                message: decision === "accepted"
                    ? "Order accepted. Waiting for Admin review."
                    : "Order rejected.",
                handoff
            });

        } catch (error) {
            console.error("Supplier response error:", error);
            return bad(res, "Could not save supplier response.", 500);
        }
    }
);

// ADMIN: FINAL REVIEW OF SUPPLIER RESPONSE
app.patch(
    "/api/admin/supplier-order-handoffs/:id/review",
    requireAdmin,
    async (req, res) => {
        try {
            const id = String(req.params.id);
            const decision = str(req.body?.decision).toLowerCase();
            const note = str(req.body?.note).slice(0, 1000);

            if (!isValidId(id)) {
                return bad(res, "Invalid handoff ID.");
            }

            if (!["approved", "rejected"].includes(decision)) {
                return bad(res, "Decision must be approved or rejected.");
            }

            let updated = [];

            if (decision === "approved") {
                // Stock is reserved exactly once when Admin approves.
                // A repeated approval cannot subtract stock again.
                updated = await sql`
                    WITH target AS MATERIALIZED (
                        SELECT
                            id,
                            order_id,
                            supplier_id,
                            supplier_product_id,
                            quantity
                        FROM supplier_order_handoffs
                        WHERE id = ${id}
                          AND status = 'accepted'
                        FOR UPDATE
                    ),

                    stock_change AS (
                        UPDATE supplier_products sp
                        SET
                            stock_available = sp.stock_available - target.quantity,
                            updated_at = NOW()
                        FROM target
                        WHERE sp.id = target.supplier_product_id
                          AND sp.supplier_id = target.supplier_id
                          AND sp.stock_available >= target.quantity
                        RETURNING sp.id
                    ),

                    changed AS (
                        UPDATE supplier_order_handoffs h
                        SET
                            status = 'admin_approved',
                            admin_note = ${note || null},
                            delivery_status = 'preparing',
                            reviewed_at = NOW(),
                            delivery_updated_at = NOW(),
                            updated_at = NOW()
                        FROM target
                        WHERE h.id = target.id
                          AND EXISTS (SELECT 1 FROM stock_change)
                        RETURNING h.*
                    )

                    SELECT * FROM changed
                `;

                if (!updated.length) {
                    return bad(
                        res,
                        "Approval failed. The supplier may no longer have enough stock, or this handoff was already reviewed.",
                        409
                    );
                }

            } else {
                updated = await sql`
                    UPDATE supplier_order_handoffs
                    SET
                        status = 'admin_rejected',
                        admin_note = ${note || null},
                        reviewed_at = NOW(),
                        updated_at = NOW()
                    WHERE id = ${id}
                      AND status = 'rejected'
                    RETURNING *
                `;

                if (!updated.length) {
                    return bad(
                        res,
                        "Only a supplier-rejected handoff can receive Final Reject.",
                        409
                    );
                }
            }

            const handoff = updated[0];

            await recordOrderEvent(
                handoff.order_id,
                "supplier_handoff_review",
                decision === "approved" ? "accepted" : "rejected",
                handoff.status,
                note || (
                    decision === "approved"
                        ? "Admin approved supplier handoff."
                        : "Admin rejected supplier handoff."
                ),
                `admin:${req.admin.id}`
            );

            const orderRows = await sql`
                SELECT customer_id
                FROM orders
                WHERE id = ${handoff.order_id}
                LIMIT 1
            `;

            if (orderRows.length && orderRows[0].customer_id) {
                await createCustomerNotification(
                    orderRows[0].customer_id,
                    handoff.order_id,
                    decision === "approved"
                        ? "Supplier confirmed your product"
                        : "Supplier update",
                    decision === "approved"
                        ? "The supplier has confirmed your ordered product. It is now being prepared."
                        : "The supplier could not fulfil an item in your order. The Admin has reviewed the response.",
                    "order"
                );
            }

            return res.json({
                success: true,
                message: decision === "approved"
                    ? "Supplier handoff approved. Supplier stock reserved."
                    : "Supplier rejection reviewed.",
                handoff
            });

        } catch (error) {
            console.error("Supplier handoff review error:", error);
            return bad(res, "Could not review supplier handoff.", 500);
        }
    }
);

// SUPPLIER: UPDATE DELIVERY STATUS FOR ONE APPROVED HANDOFF
app.patch(
    "/api/supplier/handoffs/:id/delivery-status",
    supplierAuth.requireSupplier,
    async (req, res) => {
        try {
            const id = String(req.params.id);
            const status = str(req.body?.delivery_status || req.body?.status).toLowerCase();
            const note = str(req.body?.note).slice(0, 1000);

            if (!isValidId(id)) {
                return bad(res, "Invalid handoff ID.");
            }

            const allowedStatuses = [
                "preparing",
                "ready_for_dispatch",
                "shipped",
                "delivered"
            ];

            if (!allowedStatuses.includes(status)) {
                return bad(res, "Invalid delivery status.");
            }

            const updated = await sql`
                UPDATE supplier_order_handoffs
                SET
                    delivery_status = ${status},
                    delivery_note = ${note || null},
                    delivery_updated_at = NOW(),
                    updated_at = NOW()
                WHERE id = ${id}
                  AND supplier_id = ${req.supplier.id}
                  AND status = 'admin_approved'
                RETURNING *
            `;

            if (!updated.length) {
                return bad(
                    res,
                    "This handoff is not approved or does not belong to your supplier account.",
                    404
                );
            }

            const handoff = updated[0];

            await recordOrderEvent(
                handoff.order_id,
                "supplier_item_delivery",
                null,
                status,
                note || "Supplier updated item delivery progress.",
                `supplier:${req.supplier.id}`
            );

            const orderRows = await sql`
                SELECT customer_id
                FROM orders
                WHERE id = ${handoff.order_id}
                LIMIT 1
            `;

            if (orderRows.length && orderRows[0].customer_id) {
                await createCustomerNotification(
                    orderRows[0].customer_id,
                    handoff.order_id,
                    "Product delivery update",
                    "A supplier updated the delivery progress of an item in your order to " +
                        status.replaceAll("_", " ") + ".",
                    "delivery"
                );
            }

            return res.json({
                success: true,
                message: "Delivery progress updated.",
                handoff
            });

        } catch (error) {
            console.error("Supplier item delivery error:", error);
            return bad(res, "Could not update delivery progress.", 500);
        }
    }
);

// END AUTO IMPROVEMENT: SUPPLIER ORDER HANDOFF SYSTEM

// SUPPLIER ORDER PROGRESS & PRODUCT LINKS ROUTES
// =====================================


app.get("/api/supplier/orders", supplierAuth.requireSupplier, requirePermission("orders:read-own"), async (req, res) => {
    try {
        const supplierId = req.supplier.id;
        const orders = await sql`
            SELECT
                o.id, o.order_number, o.customer_name, o.customer_phone,
                o.shipping_address, o.status, o.approval_status, o.delivery_status,
                o.tracking_number, o.supplier_progress, o.supplier_note,
                o.supplier_updated_at, o.created_at,
                COALESCE(SUM(oi.quantity), 0)::INTEGER AS seller_item_quantity,
                COALESCE(SUM(oi.line_total), 0)::NUMERIC(12,2) AS seller_subtotal,
                COALESCE(
                    JSONB_AGG(JSONB_BUILD_OBJECT(
                        'id', oi.id,
                        'product_id', oi.product_id,
                        'product_name', oi.product_name,
                        'product_image_url', oi.product_image_url,
                        'quantity', oi.quantity,
                        'unit_price', oi.unit_price,
                        'line_total', oi.line_total
                    ) ORDER BY oi.id) FILTER (WHERE oi.id IS NOT NULL),
                    '[]'::jsonb
                ) AS items
            FROM orders o
            INNER JOIN order_items oi ON oi.order_id = o.id
            INNER JOIN products p ON p.id = oi.product_id
            WHERE p.supplier_id = ${supplierId}
               OR (p.supplier_id IS NULL AND o.supplier_id = ${supplierId})
            GROUP BY o.id
            ORDER BY o.id DESC
        `;
        res.setHeader("Cache-Control", "no-store");
        return res.json({ success: true, orders });
    } catch (error) {
        console.error("Supplier orders error:", error);
        return bad(res, "Could not load supplier orders.", 500);
    }
});

app.patch("/api/supplier/orders/:id/progress", supplierAuth.requireSupplier, requirePermission("orders:update-own"), async (req, res) => {
    try {
        if (!isValidId(req.params.id)) return bad(res, "Invalid order ID.");

        const { progress_status, delivery_status, note } = req.body || {};
        const nextProgress = str(progress_status || delivery_status).toLowerCase();
        const cleanNote = str(note || "");

        const validSupplierStatuses = ["preparing", "ready_for_dispatch", "shipped", "delivered", ...SUPPLIER_DELIVERY_ALLOWED];
        if (!validSupplierStatuses.includes(nextProgress)) {
            return bad(res, "Invalid supplier progress status.");
        }

        const rows = await sql`
            SELECT
                o.id, o.order_number, o.customer_id, o.approval_status, o.status,
                o.delivery_status, o.supplier_progress, o.supplier_note,
                o.tracking_number, o.delivery_location
            FROM orders o
            WHERE o.id = ${req.params.id}
              AND o.supplier_id = ${req.supplier.id}
              AND NOT EXISTS (
                  SELECT 1
                  FROM order_items other_item
                  INNER JOIN products other_product ON other_product.id = other_item.product_id
                  WHERE other_item.order_id = o.id
                    AND other_product.supplier_id IS NOT NULL
                    AND other_product.supplier_id <> ${req.supplier.id}
              )
            LIMIT 1
        `;
        if (!rows.length) return bad(res, "Order not found or not assigned to you.", 404);

        const order = rows[0];
        if (order.approval_status === "rejected" || order.status === "cancelled") {
            return bad(res, "Cannot update progress for a rejected or cancelled order.", 400);
        }

        const mappedDeliveryStatus = nextProgress === "preparing" ? "processing" : nextProgress;
        const mappedOrderStatus = nextProgress === "delivered"
            ? "delivered"
            : (nextProgress === "shipped" ? "shipped" : "processing");

        const updated = await sql`
            UPDATE orders
            SET supplier_progress = ${nextProgress},
                supplier_note = ${cleanNote || order.supplier_note},
                supplier_updated_at = NOW(),
                delivery_status = ${mappedDeliveryStatus},
                status = CASE WHEN status IN ('rejected', 'cancelled') THEN status ELSE ${mappedOrderStatus} END,
                delivery_updated_at = NOW(),
                delivered_at = CASE WHEN ${nextProgress} = 'delivered' THEN COALESCE(delivered_at, NOW()) ELSE delivered_at END
            WHERE id = ${order.id}
            RETURNING id, order_number, status, approval_status, delivery_status,
                      supplier_progress, supplier_note, supplier_updated_at, tracking_number
        `;

        await recordOrderEvent(
            order.id,
            "supplier_progress",
            order.supplier_progress || order.delivery_status,
            nextProgress,
            cleanNote || `Supplier updated status to ${nextProgress}.`,
            `supplier:${req.supplier.id}`,
            { tracking_number: order.tracking_number, delivery_location: order.delivery_location }
        );

        // notify:supplier-progress
        if (order.customer_id && (order.supplier_progress || "") !== nextProgress) {

            await createCustomerNotification(
                order.customer_id,
                order.id,
                "Order preparation updated",
                "Your order #" + String(order.order_number || order.id) +
                    " preparation status is now " + nextProgress + ".",
                "delivery"
            );

        }

        return res.json({ success: true, message: "Supplier progress updated.", order: updated[0] });
    } catch (error) {
        console.error("Supplier order progress error:", error);
        return bad(res, "Could not update supplier progress.", 500);
    }
});

// Supplier product links management (up to 25 links per product)
app.get("/api/supplier/products/:productId/links", supplierAuth.requireSupplier, async (req, res) => {
    try {
        if (!isValidId(req.params.productId)) return bad(res, "Invalid product ID.");
        const prod = await sql`
            SELECT id FROM products WHERE id = ${req.params.productId} AND supplier_id = ${req.supplier.id} LIMIT 1
        `;
        if (!prod.length) return bad(res, "Product not found or access denied.", 404);

        const links = await sql`
            SELECT * FROM product_links WHERE product_id = ${req.params.productId} ORDER BY sort_order ASC, id ASC
        `;
        return res.json({ success: true, links });
    } catch (error) {
        console.error("Supplier product links list error:", error);
        return bad(res, "Could not load product links.", 500);
    }
});

app.post("/api/supplier/products/:productId/links", supplierAuth.requireSupplier, async (req, res) => {
    try {
        if (!isValidId(req.params.productId)) return bad(res, "Invalid product ID.");
        const prod = await sql`
            SELECT id FROM products WHERE id = ${req.params.productId} AND supplier_id = ${req.supplier.id} LIMIT 1
        `;
        if (!prod.length) return bad(res, "Product not found or access denied.", 404);

        const existingCount = await sql`
            SELECT COUNT(*)::int AS cnt FROM product_links WHERE product_id = ${req.params.productId}
        `;
        if ((existingCount[0]?.cnt || 0) >= MAX_PRODUCT_LINKS) {
            return bad(res, `Maximum ${MAX_PRODUCT_LINKS} links allowed per product.`);
        }

        const title = str(req.body?.title || req.body?.name || "Link").slice(0, 120);
        const url = str(req.body?.url || "");
        if (!url || !isSafeHttpUrl(url)) return bad(res, "Please provide a valid HTTP/HTTPS URL.");

        const platform = str(req.body?.platform || detectPlatformFromUrl(url)).slice(0, 50);

        const inserted = await sql`
            INSERT INTO product_links (product_id, title, url, platform, visibility, created_by_role, created_by_id)
            VALUES (${req.params.productId}, ${title}, ${url}, ${platform}, 'public', 'supplier', ${req.supplier.id})
            RETURNING *
        `;
        clearPublicCache("products");
        return res.status(201).json({ success: true, message: "Link added.", link: inserted[0] });
    } catch (error) {
        console.error("Supplier add link error:", error);
        return bad(res, "Could not add link.", 500);
    }
});

app.put("/api/supplier/links/:linkId", supplierAuth.requireSupplier, async (req, res) => {
    try {
        if (!isValidId(req.params.linkId)) return bad(res, "Invalid link ID.");
        const rows = await sql`
            SELECT pl.*
            FROM product_links pl
            JOIN products p ON p.id = pl.product_id
            WHERE pl.id = ${req.params.linkId} AND p.supplier_id = ${req.supplier.id}
            LIMIT 1
        `;
        if (!rows.length) return bad(res, "Link not found or access denied.", 404);

        const current = rows[0];
        const title = req.body?.title !== undefined ? str(req.body.title).slice(0, 120) : current.title;
        const url = req.body?.url !== undefined ? str(req.body.url) : current.url;
        if (!url || !isSafeHttpUrl(url)) return bad(res, "Please provide a valid HTTP/HTTPS URL.");

        const platform = req.body?.platform !== undefined ? str(req.body.platform).slice(0, 50) : detectPlatformFromUrl(url);

        const updated = await sql`
            UPDATE product_links
            SET title = ${title || "Link"}, url = ${url}, platform = ${platform}, updated_at = NOW()
            WHERE id = ${current.id}
            RETURNING *
        `;
        clearPublicCache("products");
        return res.json({ success: true, message: "Link updated.", link: updated[0] });
    } catch (error) {
        console.error("Supplier update link error:", error);
        return bad(res, "Could not update link.", 500);
    }
});

app.delete("/api/supplier/links/:linkId", supplierAuth.requireSupplier, async (req, res) => {
    try {
        if (!isValidId(req.params.linkId)) return bad(res, "Invalid link ID.");
        const deleted = await sql`
            DELETE FROM product_links pl
            USING products p
            WHERE pl.id = ${req.params.linkId}
              AND pl.product_id = p.id
              AND p.supplier_id = ${req.supplier.id}
            RETURNING pl.id
        `;
        if (!deleted.length) return bad(res, "Link not found or access denied.", 404);
        clearPublicCache("products");
        return res.json({ success: true, message: "Link deleted." });
    } catch (error) {
        console.error("Supplier delete link error:", error);
        return bad(res, "Could not delete link.", 500);
    }
});

// =====================================
// ADMIN AUTHENTICATION & DASHBOARD
// =====================================

app.post("/api/admin/login", adminLoginLimiter, async (req, res) => {
    try {
        const { email, password } = req.body || {};
        const cleanEmail = str(email).toLowerCase();
        if (!cleanEmail || typeof password !== "string" || !password) {
            return bad(res, "Please enter email and password.");
        }

        const rows = await sql`
            SELECT id, name, email, role, password_hash, is_active, updated_at
            FROM admins
            WHERE LOWER(email) = ${cleanEmail}
            LIMIT 1
        `;

        const admin = rows[0] || null;
        const hashToCheck = admin && admin.password_hash ? admin.password_hash : DUMMY_PASSWORD_HASH;
        const match = await bcrypt.compare(password, hashToCheck);

        if (!admin || !admin.is_active || !match || !normalizeAdminRole(admin.role)) {

            // audit:admin-login-failed
            await writeAdminAudit({
                req,
                admin: admin || null,
                action: "admin_login_failed",
                statusCode: 401,
                details: {
                    reason: !admin
                        ? "unknown_account"
                        : !admin.is_active
                            ? "inactive_account"
                            : "invalid_password"
                }
            });

            return bad(res, "Invalid admin credentials.", 401);
        }

                // audit:admin-login-success
        await writeAdminAudit({
            req,
            admin,
            action: "admin_login_success",
            statusCode: 200
        });
const token = jwt.sign(
            { type: "admin", role: normalizeAdminRole(admin.role), av: admin.updated_at ? new Date(admin.updated_at).getTime() : 0 },
            JWT_SECRET,
            { subject: String(admin.id), expiresIn: COOKIE_MAX_AGE, algorithm: "HS256" }
        );

        setAdminCookie(res, token);
        return res.json({
            success: true,
            message: "Admin login successful.",
            admin: { id: admin.id, name: admin.name, email: admin.email, role: normalizeAdminRole(admin.role), roleLabel: getAdminRoleLabel(admin.role), sessionExpiresInSeconds: COOKIE_MAX_AGE }
        });
    } catch (error) {
        console.error("Admin login error:", error);
        return bad(res, "Login failed.", 500);
    }
});

app.post("/api/admin/logout", (req, res) => {
    clearAdminCookie(res);
    return res.json({ success: true, message: "Logged out." });
});

app.get("/api/admin/me", requireAdmin, (req, res) => {
    return res.json({
        success: true,
        admin: {
            ...req.admin,
            role: normalizeAdminRole(req.admin.role),
            roleLabel: getAdminRoleLabel(req.admin.role),
            sessionExpiresInSeconds: COOKIE_MAX_AGE
        }
    });
});


function requireSuperAdmin(req, res, next) {
    if (!req.admin || !isSuperAdmin(req.admin.role)) {
        return bad(res, "Only a Super Admin can manage administrator accounts.", 403);
    }
    return next();
}

const ADMIN_MANAGED_ROLES = new Set(["super_admin", "manager", "order_staff", "support_agent"]);

// Administrator records use the existing admins table. Password hashes are never returned.
app.get("/api/admin/team", requireAdmin, requireSuperAdmin, async (req, res) => {
    try {
        const admins = await sql`
            SELECT id, name, email, role, is_active, created_at, updated_at
            FROM admins
            ORDER BY is_active DESC, created_at ASC, id ASC
        `;
        res.setHeader("Cache-Control", "no-store");
        return res.json({
            success: true,
            admins: admins.map(item => ({
                ...item,
                role: normalizeAdminRole(item.role),
                roleLabel: getAdminRoleLabel(item.role)
            }))
        });
    } catch (error) {
        console.error("Admin team list error:", error);
        return bad(res, "Could not load administrator accounts.", 500);
    }
});

app.post("/api/admin/team", requireAdmin, requireSuperAdmin, async (req, res) => {
    try {
        const name = str(req.body?.name);
        const email = str(req.body?.email).toLowerCase();
        const role = normalizeAdminRole(req.body?.role);
        const password = req.body?.password;
        const confirmPassword = req.body?.confirmPassword;
        const confirmSuperAdmin = req.body?.confirmSuperAdmin === true;

        if (name.length < 2 || name.length > 120) return bad(res, "নাম ২ থেকে ১২০ অক্ষরের মধ্যে লিখুন।");
        if (!EMAIL_REGEX.test(email) || email.length > 255) return bad(res, "সঠিক ইমেইল ঠিকানা লিখুন।");
        if (!role || !ADMIN_MANAGED_ROLES.has(role)) return bad(res, "সঠিক Admin role নির্বাচন করুন।");
        if (role === "super_admin" && !confirmSuperAdmin) return bad(res, "Super Admin account তৈরির জন্য আলাদা confirmation প্রয়োজন।");
        if (typeof password !== "string" || password.length < 12 || password.length > 128) {
            return bad(res, "পাসওয়ার্ড ১২ থেকে ১২৮ অক্ষরের মধ্যে হতে হবে।");
        }
        if (password !== confirmPassword) return bad(res, "দুইটি পাসওয়ার্ড মিলছে না।");

        const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
        const created = await sql`
            INSERT INTO admins (name, email, password_hash, role, is_active, updated_at)
            VALUES (${name}, ${email}, ${passwordHash}, ${role}, TRUE, NOW())
            RETURNING id, name, email, role, is_active, created_at, updated_at
        `;
        return res.status(201).json({
            success: true,
            message: "নতুন Admin account তৈরি হয়েছে।",
            admin: {
                ...created[0],
                role: normalizeAdminRole(created[0].role),
                roleLabel: getAdminRoleLabel(created[0].role)
            }
        });
    } catch (error) {
        if (error && error.code === "23505") return bad(res, "এই ইমেইল দিয়ে Admin account আগে থেকেই আছে।", 409);
        console.error("Admin team create error:", error);
        return bad(res, "Admin account তৈরি করা যায়নি।", 500);
    }
});

app.patch("/api/admin/team/:id", requireAdmin, requireSuperAdmin, async (req, res) => {
    try {
        if (!isValidId(String(req.params.id))) return bad(res, "Invalid administrator ID.");
        const rows = await sql`
            SELECT id, name, email, role, is_active
            FROM admins
            WHERE id = ${req.params.id}
            LIMIT 1
        `;
        if (!rows.length) return bad(res, "Administrator account not found.", 404);

        const existing = rows[0];
        const name = req.body?.name === undefined ? existing.name : str(req.body.name);
        const email = req.body?.email === undefined ? existing.email : str(req.body.email).toLowerCase();
        const role = req.body?.role === undefined ? normalizeAdminRole(existing.role) : normalizeAdminRole(req.body.role);
        const isActive = req.body?.is_active === undefined ? Boolean(existing.is_active) : req.body.is_active;

        if (name.length < 2 || name.length > 120) return bad(res, "নাম ২ থেকে ১২০ অক্ষরের মধ্যে লিখুন।");
        if (!EMAIL_REGEX.test(email) || email.length > 255) return bad(res, "সঠিক ইমেইল ঠিকানা লিখুন।");
        if (!role || !ADMIN_MANAGED_ROLES.has(role)) return bad(res, "সঠিক Admin role নির্বাচন করুন।");
        if (typeof isActive !== "boolean") return bad(res, "Account status must be true or false.");
        if (Number(existing.id) === Number(req.admin.id) && (!isActive || role !== normalizeAdminRole(existing.role))) {
            return bad(res, "নিজের Super Admin role বা active status এখান থেকে পরিবর্তন করা যাবে না।", 409);
        }
        if (isSuperAdmin(existing.role) && (role !== "super_admin" || !isActive)) {
            return bad(res, "Super Admin account এই পেজ থেকে demote বা deactivate করা যাবে না।", 409);
        }

        const updated = await sql`
            UPDATE admins
            SET name = ${name},
                email = ${email},
                role = ${role},
                is_active = ${isActive},
                updated_at = GREATEST(NOW(), updated_at + INTERVAL '1 millisecond')
            WHERE id = ${req.params.id}
            RETURNING id, name, email, role, is_active, created_at, updated_at
        `;
        return res.json({
            success: true,
            message: "Admin account update হয়েছে।",
            admin: {
                ...updated[0],
                role: normalizeAdminRole(updated[0].role),
                roleLabel: getAdminRoleLabel(updated[0].role)
            }
        });
    } catch (error) {
        if (error && error.code === "23505") return bad(res, "এই ইমেইল দিয়ে অন্য Admin account আছে।", 409);
        console.error("Admin team update error:", error);
        return bad(res, "Admin account update করা যায়নি।", 500);
    }
});

app.post("/api/admin/team/:id/reset-password", requireAdmin, requireSuperAdmin, async (req, res) => {
    try {
        if (!isValidId(String(req.params.id))) return bad(res, "Invalid administrator ID.");
        const password = req.body?.newPassword;
        const confirmPassword = req.body?.confirmPassword;
        if (typeof password !== "string" || password.length < 12 || password.length > 128) {
            return bad(res, "নতুন পাসওয়ার্ড ১২ থেকে ১২৮ অক্ষরের মধ্যে হতে হবে।");
        }
        if (password !== confirmPassword) return bad(res, "দুইটি পাসওয়ার্ড মিলছে না।");
        const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
        const updated = await sql`
            UPDATE admins
            SET password_hash = ${passwordHash},
                updated_at = GREATEST(NOW(), updated_at + INTERVAL '1 millisecond')
            WHERE id = ${req.params.id}
            RETURNING id
        `;
        if (!updated.length) return bad(res, "Administrator account not found.", 404);
        return res.json({
            success: true,
            message: "পাসওয়ার্ড পরিবর্তন হয়েছে। আগের session মেয়াদ শেষ হলে বা পরবর্তী request-এ invalid হবে।"
        });
    } catch (error) {
        console.error("Admin team password reset error:", error);
        return bad(res, "Admin password reset করা যায়নি।", 500);
    }
});


// =====================================
// ADMIN CHANGE PASSWORD API
// =====================================

app.post(
    "/api/admin/change-password",
    requireAdmin,
    adminLoginLimiter,
    async (req, res) => {
        try {
            const currentPassword = req.body?.currentPassword;
            const newPassword = req.body?.newPassword;
            const confirmPassword = req.body?.confirmPassword;

            if (
                typeof currentPassword !== "string" ||
                !currentPassword
            ) {
                return bad(res, "Enter your current password.");
            }

            if (
                typeof newPassword !== "string" ||
                newPassword.length < 12 ||
                newPassword.length > 128
            ) {
                return bad(
                    res,
                    "New password must be between 12 and 128 characters."
                );
            }

            if (newPassword !== confirmPassword) {
                return bad(res, "New passwords do not match.");
            }

            const rows = await sql`
                SELECT id, password_hash, is_active
                FROM admins
                WHERE id = ${req.admin.id}
                LIMIT 1
            `;

            if (!rows.length || !rows[0].is_active) {
                clearAdminCookie(res);
                return bad(res, "Admin account is unavailable.", 401);
            }

            const admin = rows[0];

            const valid = await bcrypt.compare(
                currentPassword,
                admin.password_hash
            );

            if (!valid) {
                return bad(res, "Current password is incorrect.", 401);
            }

            const samePassword = await bcrypt.compare(
                newPassword,
                admin.password_hash
            );

            if (samePassword) {
                return bad(
                    res,
                    "Choose a different password."
                );
            }

            const newHash = await bcrypt.hash(
                newPassword,
                BCRYPT_ROUNDS
            );

            await sql`
                UPDATE admins
                SET password_hash = ${newHash},
                    updated_at = GREATEST(NOW(), updated_at + INTERVAL '1 millisecond')
                WHERE id = ${admin.id}
            `;

            clearAdminCookie(res);

            return res.json({
                success: true,
                message: "Password changed successfully. Please login again."
            });

        } catch (error) {
            console.error("Admin password change error:", error);
            return bad(res, "Could not change password.", 500);
        }
    }
);

// =====================================
// END ADMIN CHANGE PASSWORD API
// =====================================

// =====================================

// =====================================================
// ADMIN SECURITY CENTER API
// =====================================================

// GET SECURITY SUMMARY
app.get(
    "/api/admin/security-summary",
    requireAdmin,
    async (req, res) => {

        try {

            const rows = await sql`
                SELECT
                    COUNT(*) FILTER (
                        WHERE created_at >= NOW() - INTERVAL '24 hours'
                    )::int AS events_24h,

                    COUNT(*) FILTER (
                        WHERE created_at >= NOW() - INTERVAL '7 days'
                    )::int AS events_7d,

                    COUNT(*) FILTER (
                        WHERE action = 'admin_login_failed'
                          AND created_at >= NOW() - INTERVAL '24 hours'
                    )::int AS failed_logins_24h,

                    COUNT(*) FILTER (
                        WHERE action = 'admin_login_success'
                          AND created_at >= NOW() - INTERVAL '24 hours'
                    )::int AS successful_logins_24h,

                    COUNT(*) FILTER (
                        WHERE action = 'admin_api_mutation'
                          AND created_at >= NOW() - INTERVAL '24 hours'
                    )::int AS admin_changes_24h

                FROM admin_activity_logs
            `;

            res.setHeader("Cache-Control", "no-store");

            return res.json({
                success: true,
                summary: rows[0]
            });

        } catch (error) {

            console.error("Admin security summary error:", error);

            return bad(
                res,
                "Could not load security summary.",
                500
            );

        }

    }
);


// GET ADMIN AUDIT LOGS
app.get(
    "/api/admin/audit-logs",
    requireAdmin,
    async (req, res) => {

        try {

            const requestedLimit = Number(req.query.limit || 100);

            const limit = Number.isInteger(requestedLimit)
                ? Math.min(Math.max(requestedLimit, 1), 200)
                : 100;

            const action = str(req.query.action || "").slice(0, 100);

            const logs = await sql`
                SELECT
                    id,
                    admin_id,
                    admin_email,
                    action,
                    http_method,
                    request_path,
                    status_code,
                    ip_hash,
                    user_agent,
                    details,
                    created_at
                FROM admin_activity_logs
                WHERE (
                    ${action} = ''
                    OR action = ${action}
                )
                ORDER BY created_at DESC, id DESC
                LIMIT ${limit}
            `;

            res.setHeader("Cache-Control", "no-store");

            return res.json({
                success: true,
                logs
            });

        } catch (error) {

            console.error("Admin audit list error:", error);

            return bad(
                res,
                "Could not load admin audit logs.",
                500
            );

        }

    }
);

// =====================================================
// END ADMIN SECURITY CENTER API
// =====================================================

// ADMIN DASHBOARD STATISTICS
// =====================================

app.get("/api/admin/dashboard-stats", requireAdmin, async (req, res) => {
    try {
        const rows = await sql`
            SELECT
                (SELECT COUNT(*)::int
                    FROM products
                    WHERE is_active = TRUE
                      AND COALESCE(is_archived, FALSE) = FALSE
                ) AS total_products,
                (SELECT COUNT(*)::int
                    FROM orders
                    WHERE COALESCE(is_archived, FALSE) = FALSE
                      AND COALESCE(is_deleted, FALSE) = FALSE
                ) AS total_orders,
                (SELECT COUNT(*)::int
                    FROM customers
                    WHERE COALESCE(is_archived, FALSE) = FALSE
                ) AS total_customers,
                (SELECT COUNT(*)::int FROM messages) AS total_messages,
                (SELECT COUNT(*)::int
                    FROM customers
                    WHERE COALESCE(is_archived, FALSE) = FALSE
                      AND account_type = 'business'
                ) AS total_business_accounts
        `;

        const stats = rows[0];

        return res.json({
            success: true,
            statistics: {
                totalProducts: stats.total_products,
                totalOrders: stats.total_orders,
                totalCustomers: stats.total_customers,
                totalBusinessAccounts: stats.total_business_accounts,
                totalMessages: stats.total_messages
            }
        });
    } catch (error) {
        console.error("Dashboard statistics error:", error);
        return bad(res, "Could not load dashboard statistics.", 500);
    }
});

// =====================================


app.get("/api/admin/dashboard-overview", requireAdmin, async (req, res) => {
    try {
        const isDate = value => typeof value === "string" &&
            /^\\d{4}-\\d{2}-\\d{2}$/.test(value) &&
            !Number.isNaN(Date.parse(value + "T00:00:00Z")) &&
            new Date(value + "T00:00:00Z").toISOString().slice(0, 10) === value;
        const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(new Date());
        const from = req.query.from === undefined ? today : String(req.query.from);
        const to = req.query.to === undefined ? today : String(req.query.to);
        if (!isDate(from) || !isDate(to) || from > to) {
            return bad(res, "সঠিক তারিখের সীমা নির্বাচন করুন।");
        }
        const daySpan = (Date.parse(to + "T00:00:00Z") - Date.parse(from + "T00:00:00Z")) / 86400000;
        if (daySpan > 366) return bad(res, "একবারে সর্বোচ্চ ৩৬৭ দিনের রিপোর্ট দেখা যাবে।");

        const [summaryRows, dailySales, recentOrders, bestSellers, counts, returnCounts, openMessages] = await Promise.all([
            sql`
                SELECT
                    COUNT(*)::INTEGER AS orders_count,
                    COALESCE(SUM(total_amount) FILTER (WHERE status NOT IN ('cancelled', 'rejected')), 0)::NUMERIC(14,2) AS sales_amount,
                    COUNT(*) FILTER (WHERE status = 'pending')::INTEGER AS pending_orders,
                    COUNT(*) FILTER (WHERE payment_status = 'pending_verification')::INTEGER AS pending_payments,
                    COUNT(*) FILTER (WHERE status = 'delivered')::INTEGER AS delivered_orders,
                    COUNT(*) FILTER (WHERE payment_status = 'paid')::INTEGER AS paid_orders
                FROM orders
                WHERE COALESCE(is_archived, FALSE) = FALSE
                  AND COALESCE(is_deleted, FALSE) = FALSE
                  AND created_at >= ${from}::date
                  AND created_at < (${to}::date + INTERVAL '1 day')
            `,
            sql`
                SELECT TO_CHAR(created_at::date, 'YYYY-MM-DD') AS date,
                       COUNT(*)::INTEGER AS orders,
                       COALESCE(SUM(total_amount) FILTER (WHERE status NOT IN ('cancelled', 'rejected')), 0)::NUMERIC(14,2) AS sales
                FROM orders
                WHERE COALESCE(is_archived, FALSE) = FALSE
                  AND COALESCE(is_deleted, FALSE) = FALSE
                  AND created_at >= ${from}::date
                  AND created_at < (${to}::date + INTERVAL '1 day')
                GROUP BY created_at::date
                ORDER BY created_at::date ASC
            `,
            sql`
                SELECT id, order_number, customer_name, customer_phone, total_amount,
                       status, payment_status, created_at
                FROM orders
                WHERE COALESCE(is_archived, FALSE) = FALSE
                  AND COALESCE(is_deleted, FALSE) = FALSE
                  AND created_at >= ${from}::date
                  AND created_at < (${to}::date + INTERVAL '1 day')
                ORDER BY created_at DESC, id DESC
                LIMIT 10
            `,
            sql`
                SELECT oi.product_id,
                       COALESCE(oi.product_name, p.name, 'Unknown product') AS product_name,
                       SUM(oi.quantity)::INTEGER AS quantity_sold,
                       COALESCE(SUM(oi.line_total), 0)::NUMERIC(14,2) AS sales_amount
                FROM order_items oi
                INNER JOIN orders o ON o.id = oi.order_id
                LEFT JOIN products p ON p.id = oi.product_id
                WHERE COALESCE(o.is_archived, FALSE) = FALSE
                  AND COALESCE(o.is_deleted, FALSE) = FALSE
                  AND o.status NOT IN ('cancelled', 'rejected')
                  AND o.created_at >= ${from}::date
                  AND o.created_at < (${to}::date + INTERVAL '1 day')
                GROUP BY oi.product_id, COALESCE(oi.product_name, p.name, 'Unknown product')
                ORDER BY quantity_sold DESC, sales_amount DESC
                LIMIT 5
            `,
            sql`
                SELECT
                    (SELECT COUNT(*)::INTEGER FROM products
                        WHERE is_active = TRUE AND COALESCE(is_archived, FALSE) = FALSE) AS active_products,
                    (SELECT COUNT(*)::INTEGER FROM products p
                        LEFT JOIN product_stock_thresholds t ON t.product_id = p.id
                        WHERE p.is_active = TRUE AND COALESCE(p.is_archived, FALSE) = FALSE
                          AND p.stock_quantity <= COALESCE(t.low_stock_threshold, 5)) AS low_stock_products,
                    (SELECT COUNT(*)::INTEGER FROM customers
                        WHERE COALESCE(is_archived, FALSE) = FALSE
                          AND created_at >= ${from}::date
                          AND created_at < (${to}::date + INTERVAL '1 day')) AS new_customers
            `,
            sql`
                SELECT
                    COUNT(*) FILTER (WHERE status NOT IN ('rejected', 'refunded'))::INTEGER AS open_returns,
                    COUNT(*) FILTER (WHERE status = 'requested')::INTEGER AS requested_returns
                FROM return_requests
                WHERE created_at >= ${from}::date
                  AND created_at < (${to}::date + INTERVAL '1 day')
            `,
            sql`
                SELECT COUNT(*)::INTEGER AS open_messages
                FROM messages
                WHERE ticket_status IN ('open', 'in_progress', 'waiting_customer')
                  AND created_at >= ${from}::date
                  AND created_at < (${to}::date + INTERVAL '1 day')
            `
        ]);

        const summary = summaryRows[0] || {};
        const extra = counts[0] || {};
        const returns = returnCounts[0] || {};
        const overview = {
            range: { from, to },
            orders: Number(summary.orders_count || 0),
            sales: Number(summary.sales_amount || 0),
            pendingOrders: Number(summary.pending_orders || 0),
            pendingPayments: Number(summary.pending_payments || 0),
            deliveredOrders: Number(summary.delivered_orders || 0),
            paidOrders: Number(summary.paid_orders || 0),
            returnsOpen: Number(returns.open_returns || 0),
            returnsRequested: Number(returns.requested_returns || 0),
            newCustomers: Number(extra.new_customers || 0),
            activeProducts: Number(extra.active_products || 0),
            lowStockProducts: Number(extra.low_stock_products || 0),
            openMessages: Number(openMessages[0]?.open_messages || 0),
            dailySales,
            recentOrders,
            bestSellers
        };
        res.setHeader("Cache-Control", "no-store");
        return res.json({ success: true, overview });
    } catch (error) {
        console.error("Admin dashboard overview error:", error);
        return bad(res, "ড্যাশবোর্ডের রিপোর্ট লোড করা যায়নি।", 500);
    }
});


// =====================================================
// ADMIN CUSTOMERS MANAGEMENT API
// =====================================================

// 1. LOAD ACTIVE / ARCHIVED CUSTOMERS
app.get("/api/admin/customers", requireAdmin, async (req, res) => {
    try {
        const archived =
            String(req.query.archived || "false").toLowerCase() === "true";

        const customers = await sql`
            SELECT
                c.id, c.name, c.email, c.phone, c.created_at, c.is_archived,
                c.account_type, c.business_name,
                m.shop_name, m.slug AS store_slug, m.status AS store_status,
                m.admin_note AS store_admin_note,
                m.moderation_action, m.moderation_reason, m.moderated_at,
                m.reactivation_request_reason, m.reactivation_requested_at,
                m.adult_manager_name, m.adult_manager_phone,
                COALESCE((
                    SELECT COUNT(*)::INTEGER
                    FROM supplier_products sp
                    WHERE sp.supplier_id = m.supplier_id
                      AND COALESCE(sp.admin_approval_note, '') NOT IN (
                          'Deleted by Admin', 'Deleted by Supplier', 'Deactivated by Admin'
                      )
                ), 0) AS business_product_count
            FROM customers c
            LEFT JOIN marketplace_seller_profiles m ON m.customer_id = c.id
            WHERE c.is_archived = ${archived}
            ORDER BY
                CASE WHEN c.account_type = 'business' THEN 0 ELSE 1 END,
                c.created_at DESC, c.id DESC
        `;

        res.setHeader("Cache-Control", "no-store");

        return res.json({
            success: true,
            customers
        });

    } catch (error) {
        console.error("Admin customers list error:", error);
        return bad(res, "Could not load customers.", 500);
    }
});


// 2. EXPORT CUSTOMERS CSV
app.get("/api/admin/customers/export.csv", requireAdmin, async (req, res) => {
    try {
        const archived =
            String(req.query.archived || "false").toLowerCase() === "true";

        const customers = await sql`
            SELECT
                c.id, c.name, c.email, c.phone, c.created_at,
                c.account_type, c.business_name, m.status AS store_status
            FROM customers c
            LEFT JOIN marketplace_seller_profiles m ON m.customer_id = c.id
            WHERE c.is_archived = ${archived}
            ORDER BY c.created_at DESC, c.id DESC
        `;

        const csvCell = value =>
            '"' + String(value ?? "").replace(/"/g, '""') + '"';

        const header = [
            "ID",
            "Customer Name",
            "Email",
            "Phone",
            "Account Type",
            "Business Name",
            "Store Status",
            "Created At"
        ];

        const rows = customers.map(customer => [
            customer.id,
            customer.name,
            customer.email,
            customer.phone,
            customer.account_type || "customer",
            customer.business_name || "",
            customer.store_status || "",
            customer.created_at
        ]);

        const csv = [
            header.map(csvCell).join(","),
            ...rows.map(row => row.map(csvCell).join(","))
        ].join("\r\n");

        res.setHeader("Content-Type", "text/csv; charset=utf-8");
        res.setHeader(
            "Content-Disposition",
            `attachment; filename="customers-${archived ? "archived" : "active"}.csv"`
        );

        return res.send("\uFEFF" + csv);

    } catch (error) {
        console.error("Customer CSV export error:", error);
        return bad(res, "Could not export customers.", 500);
    }
});


// 3. CUSTOMER DETAILS
app.get("/api/admin/customers/:id", requireAdmin, async (req, res) => {
    try {
        const id = String(req.params.id);

        if (!isValidId(id)) {
            return bad(res, "Invalid customer ID.");
        }

        const customers = await sql`
            SELECT
                c.id, c.name, c.email, c.phone, c.address,
                c.created_at, c.is_archived, c.account_type, c.business_name,
                m.shop_name, m.slug AS store_slug, m.category AS business_category,
                m.district AS business_district, m.address AS business_address,
                m.description AS business_description, m.status AS store_status,
                m.admin_note AS store_admin_note,
                m.moderation_action, m.moderation_reason, m.moderated_at,
                m.reactivation_request_reason, m.reactivation_requested_at,
                m.adult_manager_name, m.adult_manager_phone
            FROM customers c
            LEFT JOIN marketplace_seller_profiles m ON m.customer_id = c.id
            WHERE c.id = ${id}
            LIMIT 1
        `;

        if (!customers.length) {
            return bad(res, "Customer not found.", 404);
        }

        return res.json({
            success: true,
            customer: customers[0]
        });

    } catch (error) {
        console.error("Customer details error:", error);
        return bad(res, "Could not load customer details.", 500);
    }
});


// 4. CUSTOMER ORDER HISTORY
app.get("/api/admin/customers/:id/orders", requireAdmin, async (req, res) => {
    try {
        const id = String(req.params.id);

        if (!isValidId(id)) {
            return bad(res, "Invalid customer ID.");
        }

        const customer = await sql`
            SELECT id
            FROM customers
            WHERE id = ${id}
            LIMIT 1
        `;

        if (!customer.length) {
            return bad(res, "Customer not found.", 404);
        }

        const orders = await sql`
            SELECT
                id,
                id::text AS order_number,
                total_amount,
                status,
                payment_method,
                payment_status,
                created_at
            FROM orders
            WHERE customer_id = ${id}
            ORDER BY created_at DESC, id DESC
        `;

        return res.json({
            success: true,
            orders
        });

    } catch (error) {
        console.error("Customer order history error:", error);
        return bad(res, "Could not load customer orders.", 500);
    }
});


// 5. UPDATE CUSTOMER
app.put("/api/admin/customers/:id", requireAdmin, async (req, res) => {
    try {
        const id = String(req.params.id);

        if (!isValidId(id)) {
            return bad(res, "Invalid customer ID.");
        }

        const existing = await sql`
            SELECT id, name, email, phone
            FROM customers
            WHERE id = ${id}
            LIMIT 1
        `;

        if (!existing.length) {
            return bad(res, "Customer not found.", 404);
        }

        const body = req.body || {};
        const current = existing[0];

        const name = body.name !== undefined
            ? str(body.name)
            : current.name;

        const email = body.email !== undefined
            ? str(body.email).toLowerCase()
            : String(current.email || "").toLowerCase();

        const phone = body.phone !== undefined
            ? normalizePhone(body.phone)
            : normalizePhone(current.phone || "");

        if (!name || name.length > 150) {
            return bad(res, "Please enter a valid customer name.");
        }

        if (email && (
            email.length > 255 ||
            !EMAIL_REGEX.test(email)
        )) {
            return bad(res, "Please enter a valid email address.");
        }

        if (phone && !isValidPhone(phone)) {
            return bad(res, "Please enter a valid phone number.");
        }

        if (email) {
            const emailTaken = await sql`
                SELECT id
                FROM customers
                WHERE LOWER(email) = ${email}
                  AND id <> ${id}
                LIMIT 1
            `;

            if (emailTaken.length) {
                return bad(res, "This email is already used.", 409);
            }
        }

        if (phone) {
            const phoneTaken = await sql`
                SELECT id
                FROM customers
                WHERE phone = ${phone}
                  AND id <> ${id}
                LIMIT 1
            `;

            if (phoneTaken.length) {
                return bad(res, "This phone number is already used.", 409);
            }
        }

        const updated = await sql`
            UPDATE customers
            SET
                name = ${name},
                email = ${email || null},
                phone = ${phone || null}
            WHERE id = ${id}
            RETURNING
                id, name, email, phone, address,
                created_at, is_archived
        `;

        return res.json({
            success: true,
            message: "Customer updated successfully.",
            customer: updated[0]
        });

    } catch (error) {
        console.error("Customer update error:", error);
        return bad(res, "Could not update customer.", 500);
    }
});


// 6. ARCHIVE CUSTOMER
app.patch("/api/admin/customers/:id/archive", requireAdmin, async (req, res) => {
    try {
        const id = String(req.params.id);

        if (!isValidId(id)) {
            return bad(res, "Invalid customer ID.");
        }

        const reason = str(req.body?.reason).slice(0, 500) || "Admin moderation review";
        const disabledNote = "ACCOUNT_DISABLED_BY_ADMIN: " + reason;
        const updated = await sql`
            WITH archived AS (
                UPDATE customers
                SET is_archived = TRUE,
                    token_version = token_version + 1
                WHERE id = ${id}
                RETURNING id
            ),
            suspended_profiles AS (
                UPDATE marketplace_seller_profiles m
                SET status = CASE WHEN m.status = 'approved' THEN 'suspended' ELSE m.status END,
                    admin_note = CASE
                        WHEN m.status = 'approved' THEN ${disabledNote}
                        ELSE m.admin_note
                    END,
                    updated_at = NOW()
                FROM archived a
                WHERE m.customer_id = a.id
                RETURNING m.supplier_id
            ),
            disabled_suppliers AS (
                UPDATE suppliers s
                SET status = 'inactive', updated_at = NOW()
                FROM suspended_profiles p
                WHERE s.id = p.supplier_id
                RETURNING s.id
            )
            SELECT id FROM archived
        `;

        if (!updated.length) {
            return bad(res, "Customer or Business Account not found.", 404);
        }
        clearPublicCache("products");

        return res.json({
            success: true,
            message: "Account disabled and any Business Store hidden. Existing orders and account history were preserved."
        });

    } catch (error) {
        console.error("Customer archive error:", error);
        return bad(res, "Could not archive customer.", 500);
    }
});


// 7. RESTORE CUSTOMER
app.patch("/api/admin/customers/:id/restore", requireAdmin, async (req, res) => {
    try {
        const id = String(req.params.id);

        if (!isValidId(id)) {
            return bad(res, "Invalid customer ID.");
        }

        const updated = await sql`
            WITH restored AS (
                UPDATE customers
                SET is_archived = FALSE
                WHERE id = ${id}
                RETURNING id
            ),
            restored_profiles AS (
                UPDATE marketplace_seller_profiles m
                SET status = 'approved',
                    admin_note = NULL,
                    updated_at = NOW()
                FROM restored r
                WHERE m.customer_id = r.id
                  AND m.status = 'suspended'
                  AND m.admin_note LIKE 'ACCOUNT_DISABLED_BY_ADMIN:%'
                RETURNING m.supplier_id
            ),
            restored_suppliers AS (
                UPDATE suppliers s
                SET status = 'active', updated_at = NOW()
                FROM restored_profiles p
                WHERE s.id = p.supplier_id
                RETURNING s.id
            )
            SELECT id FROM restored
        `;

        if (!updated.length) {
            return bad(res, "Customer or Business Account not found.", 404);
        }
        clearPublicCache("products");

        return res.json({
            success: true,
            message: "Account restored. Business Store reactivated only if it was disabled by this Admin account action."
        });

    } catch (error) {
        console.error("Customer restore error:", error);
        return bad(res, "Could not restore customer.", 500);
    }
});


// 8. PERMANENT DELETE
// Clean accounts may be deleted directly; linked history is protected.
app.delete("/api/admin/customers/:id", requireAdmin, async (req, res) => {
    try {
        const id = String(req.params.id);

        if (!isValidId(id)) {
            return bad(res, "Invalid customer ID.");
        }

        const customer = await sql`
            SELECT id, is_archived, account_type
            FROM customers
            WHERE id = ${id}
            LIMIT 1
        `;

        if (!customer.length) {
            return bad(res, "Customer not found.", 404);
        }
        if (customer[0].account_type === "business") {
            return bad(
                res,
                "Business Accounts are disabled by archiving, not permanently deleted, so Seller Store, product and order history remain protected.",
                409
            );
        }

        const orders = await sql`
            SELECT id
            FROM orders
            WHERE customer_id = ${id}
            LIMIT 1
        `;

        if (orders.length) {
            return bad(
                res,
                "This customer has order history. Keep the account archived.",
                409
            );
        }

        const messages = await sql`
            SELECT id
            FROM messages
            WHERE customer_id = ${id}
            LIMIT 1
        `;

        if (messages.length) {
            return bad(
                res,
                "This customer has message history and cannot be deleted.",
                409
            );
        }

        const extraHistory = await sql`
            SELECT
                EXISTS(SELECT 1 FROM return_requests WHERE customer_id = ${id}) AS has_returns,
                EXISTS(SELECT 1 FROM product_reviews WHERE customer_id = ${id}) AS has_reviews
        `;
        if (extraHistory[0]?.has_returns || extraHistory[0]?.has_reviews) {
            return bad(res,
                "This customer has return/refund or review history. Keep the account archived to preserve those records.",
                409
            );
        }

        const deleted = await sql`
            DELETE FROM customers
            WHERE id = ${id}
            RETURNING id
        `;

        if (!deleted.length) {
            return bad(res, "Customer could not be deleted.", 404);
        }

        return res.json({
            success: true,
            message: "Customer permanently deleted."
        });

    } catch (error) {
        console.error("Customer delete error:", error);
        return bad(res, "Could not delete customer.", 500);
    }
});

// =====================================================
// END ADMIN CUSTOMERS MANAGEMENT API
// =====================================================


// =====================================================
// ADMIN INVENTORY MANAGEMENT API
// =====================================================


// BAZAR_GHOR_PRODUCT_STOCK_THRESHOLDS_V1_API

// Return saved low-stock thresholds for every product.
app.get(
    "/api/admin/inventory/thresholds",
    requireAdmin,
    async (req, res) => {
        try {
            const thresholds = await sql`
                SELECT
                    p.id AS product_id,
                    COALESCE(t.low_stock_threshold, 5)::INTEGER
                        AS low_stock_threshold,
                    t.updated_at
                FROM products p
                LEFT JOIN product_stock_thresholds t
                    ON t.product_id = p.id
                WHERE COALESCE(p.is_archived, FALSE) = FALSE
                ORDER BY p.id DESC
            `;

            res.setHeader("Cache-Control", "no-store");

            return res.json({
                success: true,
                thresholds
            });

        } catch (error) {
            console.error("Stock thresholds list error:", error);
            return bad(res, "Could not load stock alert thresholds.", 500);
        }
    }
);


// Save an individual product's low-stock alert threshold.
app.put(
    "/api/admin/products/:id/stock-threshold",
    requireAdmin,
    async (req, res) => {
        try {
            const productId = String(req.params.id);
            const threshold = Number(req.body?.low_stock_threshold);

            if (!isValidId(productId)) {
                return bad(res, "Invalid product ID.");
            }

            if (
                !Number.isSafeInteger(threshold) ||
                threshold < 0 ||
                threshold > 100000
            ) {
                return bad(
                    res,
                    "Threshold must be a whole number between 0 and 100000."
                );
            }

            const saved = await sql`
                INSERT INTO product_stock_thresholds (
                    product_id,
                    low_stock_threshold,
                    updated_by,
                    updated_at
                )
                SELECT
                    p.id,
                    ${threshold},
                    ${req.admin.id},
                    NOW()
                FROM products p
                WHERE p.id = ${productId}

                ON CONFLICT (product_id)
                DO UPDATE SET
                    low_stock_threshold = EXCLUDED.low_stock_threshold,
                    updated_by = EXCLUDED.updated_by,
                    updated_at = NOW()

                RETURNING
                    product_id,
                    low_stock_threshold,
                    updated_at
            `;

            if (!saved.length) {
                return bad(res, "Product not found.", 404);
            }

            res.setHeader("Cache-Control", "no-store");

            return res.json({
                success: true,
                message: "Product stock alert threshold saved.",
                threshold: saved[0]
            });

        } catch (error) {
            console.error("Stock threshold update error:", error);
            return bad(res, "Could not save stock alert threshold.", 500);
        }
    }
);

// END BAZAR_GHOR_PRODUCT_STOCK_THRESHOLDS_V1_API

// GET STOCK MOVEMENT HISTORY
app.get(
    "/api/admin/inventory/movements",
    requireAdmin,
    async (req, res) => {
        try {
            const requestedLimit = Number(req.query.limit || 50);

            const limit = Number.isInteger(requestedLimit)
                ? Math.min(Math.max(requestedLimit, 1), 100)
                : 50;

            const movements = await sql`
                SELECT
                    im.id,
                    im.product_id,
                    im.adjustment,
                    im.before_quantity,
                    im.after_quantity,
                    im.reason,
                    im.actor_admin_id,
                    im.created_at,
                    COALESCE(p.name, 'Deleted Product') AS product_name
                FROM inventory_movements im
                LEFT JOIN products p ON p.id = im.product_id
                WHERE p.id IS NULL OR COALESCE(p.is_archived, FALSE) = FALSE
                ORDER BY im.created_at DESC, im.id DESC
                LIMIT ${limit}
            `;

            res.setHeader("Cache-Control", "no-store");

            return res.json({
                success: true,
                movements
            });

        } catch (error) {
            console.error("Inventory movements error:", error);
            return bad(res, "Could not load inventory history.", 500);
        }
    }
);


// ADJUST PRODUCT STOCK AND RECORD HISTORY
app.post(
    "/api/admin/products/:id/stock-adjustments",
    requireAdmin,
    async (req, res) => {
        try {
            const id = String(req.params.id);
            const adjustment = Number(req.body?.adjustment);
            const reason = str(req.body?.reason).slice(0, 200);

            if (!isValidId(id)) {
                return bad(res, "Invalid product ID.");
            }

            if (
                !Number.isSafeInteger(adjustment) ||
                adjustment === 0 ||
                Math.abs(adjustment) > 1000000
            ) {
                return bad(
                    res,
                    "Stock adjustment must be a non-zero whole number."
                );
            }

            if (!reason || reason.length < 3) {
                return bad(res, "Please provide a valid adjustment reason.");
            }

            const existing = await sql`
                SELECT id, stock_quantity
                FROM products
                WHERE id = ${id}
                LIMIT 1
            `;

            if (!existing.length) {
                return bad(res, "Product not found.", 404);
            }

            // Single SQL statement keeps the stock update and
            // movement record consistent.
            const result = await sql`
                WITH updated AS (
                    UPDATE products
                    SET stock_quantity = stock_quantity + ${adjustment}
                    WHERE id = ${id}
                      AND stock_quantity + ${adjustment} >= 0
                      AND stock_quantity + ${adjustment} <= 2147483647
                    RETURNING
                        id,
                        (stock_quantity - ${adjustment})::INTEGER
                            AS before_quantity,
                        stock_quantity::INTEGER AS after_quantity
                ),
                logged AS (
                    INSERT INTO inventory_movements (
                        product_id,
                        adjustment,
                        before_quantity,
                        after_quantity,
                        reason,
                        actor_admin_id
                    )
                    SELECT
                        id,
                        ${adjustment},
                        before_quantity,
                        after_quantity,
                        ${reason},
                        ${req.admin.id}
                    FROM updated
                    RETURNING id
                )
                SELECT
                    updated.id,
                    updated.before_quantity,
                    updated.after_quantity,
                    logged.id AS movement_id
                FROM updated
                CROSS JOIN logged
            `;

            if (!result.length) {
                return bad(
                    res,
                    "Stock adjustment is invalid. Stock cannot become negative or exceed the allowed limit.",
                    409
                );
            }

            clearPublicCache("products");

            return res.json({
                success: true,
                message: "Product stock adjusted successfully.",
                movement: result[0]
            });

        } catch (error) {
            console.error("Inventory stock adjustment error:", error);
            return bad(res, "Could not adjust product stock.", 500);
        }
    }
);

// =====================================================
// END ADMIN INVENTORY MANAGEMENT API
// =====================================================

// ADMIN IMAGE UPLOAD (Single or up to 4 files)
// =====================================

app.post("/api/admin/upload", requireAdmin, imageUploadLimiter, (req, res) => {
    imageUpload.array("images", MAX_PRODUCT_IMAGES)(req, res, async (err) => {
        if (err) return bad(res, err.message || "Image upload failed.");
        const files = req.files || [];
        if (!files.length) return bad(res, "Please select an image file.");

        try {
            const urls = [];
            for (const file of files) {
                await verifyUploadedImage(file);
                const ext = allowedImageTypes[file.mimetype];
                const fileName = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}.${ext}`;
                const stored = await persistUploadedFile(fileName, file.buffer, file.mimetype);
                urls.push(stored.url);
            }
            return res.json({ success: true, url: urls[0], urls });
        } catch (error) {
            console.error("Product image storage failed:", error);
            return bad(res, "Image upload could not be saved. Check persistent storage configuration.", 503);
        }
    });
});

// =====================================
// ADMIN PRODUCT INTERACTIVE 3D / 360 ASSET UPLOADS
// =====================================

app.post("/api/admin/products/3d-model/upload", requireAdmin, imageUploadLimiter, (req, res) => {
    product3DModelUpload.single("model")(req, res, async (error) => {
        if (error) return bad(res, error.message || "3D model upload failed.");
        const file = req.file;
        if (!file) return bad(res, "Please select a .glb 3D model file.");
        const isGlb = file.buffer.length >= 12 &&
            file.buffer.toString("ascii", 0, 4) === "glTF" &&
            file.buffer.readUInt32LE(4) === 2 &&
            file.buffer.readUInt32LE(8) === file.buffer.length;
        if (!isGlb) return bad(res, "The selected file is not a valid GLB 2.0 model.");
        try {
            const fileName = `product-3d-${Date.now()}-${crypto.randomBytes(8).toString("hex")}.glb`;
            const stored = await persistUploadedFile(fileName, file.buffer, "model/gltf-binary");
            return res.json({ success: true, model_3d_url: stored.url });
        } catch (storageError) {
            console.error("3D model storage failed:", storageError);
            return bad(res, "3D model could not be saved. Check persistent storage configuration.", 503);
        }
    });
});

app.post("/api/admin/products/360-frames/upload", requireAdmin, imageUploadLimiter, (req, res) => {
    product360FramesUpload.array("frames", MAX_PRODUCT_360_IMAGES)(req, res, async (error) => {
        if (error) return bad(res, error.message || "360° image upload failed.");
        const files = req.files || [];
        if (!files.length) return bad(res, "Please select 360° product photos.");
        try {
            const urls = [];
            for (const file of files) {
                await verifyUploadedImage(file);
                const ext = allowedImageTypes[file.mimetype];
                const fileName = `product-360-${Date.now()}-${crypto.randomBytes(8).toString("hex")}.${ext}`;
                const stored = await persistUploadedFile(fileName, file.buffer, file.mimetype);
                urls.push(stored.url);
            }
            return res.json({ success: true, view_360_urls: urls });
        } catch (storageError) {
            console.error("360-frame storage failed:", storageError);
            return bad(res, "360° images could not be saved. Check persistent storage configuration.", 503);
        }
    });
});

// =====================================
// ADMIN PRODUCTS, GALLERY (MAX 4) & LINKS (MAX 25)
// =====================================

app.get("/api/admin/products", requireAdmin, async (req, res) => {
    try {
        const archived =
            String(req.query.archived || "false").toLowerCase() === "true";

        const products = await sql`
            SELECT *
            FROM products
            WHERE COALESCE(is_archived, FALSE) = ${archived}
            ORDER BY id DESC
        `;
        const links = await sql`SELECT * FROM product_links ORDER BY sort_order ASC, id ASC`;
        const linksMap = new Map();
        for (const l of links) {
            if (!linksMap.has(String(l.product_id))) linksMap.set(String(l.product_id), []);
            linksMap.get(String(l.product_id)).push(l);
        }

        const enriched = products.map(p => {
            const gallery = normalizeImageGallery(p.image_urls, p.image_url).slice(0, MAX_PRODUCT_IMAGES);
            return {
                ...p,
                image_url: gallery[0] || p.image_url || "",
                image_urls: gallery,
                links: linksMap.get(String(p.id)) || []
            };
        });

        return res.json({ success: true, products: enriched });
    } catch (error) {
        console.error("Admin products list error:", error);
        return bad(res, "Could not load products.", 500);
    }
});

app.post("/api/admin/products", requireAdmin, async (req, res) => {
    try {
        const body = req.body || {};
        const name = str(body.name);
        const description = str(body.description || "");
        const price = Number(body.price);
        const stockQuantity = body.stock_quantity !== undefined ? Number(body.stock_quantity) : 0;
        const category = str(body.category || "");
        const discountEnabled = Boolean(body.discount_enabled);
        const discountPercent = discountEnabled ? Number(body.discount_percent || 0) : 0;
        const isActive = body.is_active !== undefined ? Boolean(body.is_active) : true;
        const supplierId = body.supplier_id && isValidId(String(body.supplier_id)) ? Number(body.supplier_id) : null;

        if (!name || name.length > 200) return bad(res, "Please enter a valid product name.");
        if (!Number.isFinite(price) || price < 0) return bad(res, "Please enter a valid price.");
        if (!Number.isInteger(stockQuantity) || stockQuantity < 0) return bad(res, "Invalid stock quantity.");

        const gallery = normalizeImageGallery(body.image_urls, body.image_url);
        if (gallery.length > MAX_PRODUCT_IMAGES) {
            return bad(res, `Maximum ${MAX_PRODUCT_IMAGES} images are allowed per product.`);
        }
        const primaryImage = gallery[0] || str(body.image_url) || "";
        const model3DUrl = normalizeProduct3DModelUrl(body.model_3d_url);
        if (body.model_3d_url && !model3DUrl) return bad(res, "Invalid 3D model URL. Please upload a GLB model again.");
        const view360Urls = normalizeProduct360Images(body.view_360_urls);
        if (view360Urls.length > 0 && view360Urls.length < MIN_PRODUCT_360_IMAGES) return bad(res, `Please add at least ${MIN_PRODUCT_360_IMAGES} photos for a 360° view.`);

        const linksList = normalizeLinksInput(body.links);
        if (linksList.length > MAX_PRODUCT_LINKS) {
            return bad(res, `Maximum ${MAX_PRODUCT_LINKS} links are allowed per product.`);
        }

        const inserted = await sql`
            INSERT INTO products (
                name, description, price, discount_enabled, discount_percent,
                stock_quantity, image_url, image_urls, category, is_active, supplier_id,
                model_3d_url, view_360_urls
            )
            VALUES (
                ${name}, ${description}, ${price}, ${discountEnabled}, ${discountPercent},
                ${stockQuantity}, ${primaryImage}, ${JSON.stringify(gallery)}::jsonb,
                ${category || null}, ${isActive}, ${supplierId},
                ${model3DUrl || null}, ${JSON.stringify(view360Urls)}::jsonb
            )
            RETURNING *
        `;

        const product = inserted[0];
        const savedLinks = [];
        for (let i = 0; i < linksList.length; i++) {
            const lk = linksList[i];
            const row = await sql`
                INSERT INTO product_links (
                    product_id, title, url, platform, visibility, sort_order, created_by_role, created_by_id
                )
                VALUES (
                    ${product.id}, ${lk.title}, ${lk.url}, ${lk.platform}, ${lk.visibility}, ${i}, 'admin', ${req.admin.id}
                )
                RETURNING *
            `;
            savedLinks.push(row[0]);
        }

        if (category) {
            await sql`INSERT INTO categories (name) VALUES (${category}) ON CONFLICT DO NOTHING`;
            clearPublicCache("categories");
        }
        clearPublicCache("products");

        return res.status(201).json({
            success: true,
            message: "Product created.",
            product: { ...product, image_urls: gallery, links: savedLinks }
        });
    } catch (error) {
        console.error("Admin create product error:", error);
        return bad(res, "Could not create product.", 500);
    }
});

app.put("/api/admin/products/:id", requireAdmin, async (req, res) => {
    try {
        if (!isValidId(req.params.id)) return bad(res, "Invalid product ID.");
        const existingRows = await sql`SELECT * FROM products WHERE id = ${req.params.id} LIMIT 1`;
        if (!existingRows.length) return bad(res, "Product not found.", 404);
        const current = existingRows[0];

        const body = req.body || {};
        const name = body.name !== undefined ? str(body.name) : current.name;
        const description = body.description !== undefined ? str(body.description) : (current.description || "");
        const price = body.price !== undefined ? Number(body.price) : Number(current.price);
        const stockQuantity = body.stock_quantity !== undefined ? Number(body.stock_quantity) : Number(current.stock_quantity);
        const category = body.category !== undefined ? str(body.category) : (current.category || "");
        const discountEnabled = body.discount_enabled !== undefined ? Boolean(body.discount_enabled) : Boolean(current.discount_enabled);
        const discountPercent = discountEnabled
            ? Number(body.discount_percent !== undefined ? body.discount_percent : (current.discount_percent || 0))
            : 0;
        const isActive = body.is_active !== undefined ? Boolean(body.is_active) : Boolean(current.is_active);
        const supplierId = body.supplier_id !== undefined
            ? (body.supplier_id && isValidId(String(body.supplier_id)) ? Number(body.supplier_id) : null)
            : current.supplier_id;

        if (!name || name.length > 200) return bad(res, "Invalid product name.");
        if (!Number.isFinite(price) || price < 0) return bad(res, "Invalid product price.");
        if (!Number.isInteger(stockQuantity) || stockQuantity < 0) return bad(res, "Invalid stock quantity.");

        const currentGallery = normalizeImageGallery(current.image_urls, current.image_url);
        const gallery = (body.image_urls !== undefined || body.image_url !== undefined)
            ? normalizeImageGallery(body.image_urls !== undefined ? body.image_urls : currentGallery, body.image_url !== undefined ? body.image_url : current.image_url)
            : currentGallery;

        if (gallery.length > MAX_PRODUCT_IMAGES) {
            return bad(res, `Maximum ${MAX_PRODUCT_IMAGES} images are allowed per product.`);
        }
        const primaryImage = gallery[0] || "";
        const model3DUrl = body.model_3d_url !== undefined
            ? normalizeProduct3DModelUrl(body.model_3d_url)
            : normalizeProduct3DModelUrl(current.model_3d_url);
        if (body.model_3d_url && !model3DUrl) return bad(res, "Invalid 3D model URL. Please upload a GLB model again.");
        const view360Urls = body.view_360_urls !== undefined
            ? normalizeProduct360Images(body.view_360_urls)
            : normalizeProduct360Images(current.view_360_urls);
        if (view360Urls.length > 0 && view360Urls.length < MIN_PRODUCT_360_IMAGES) return bad(res, `Please add at least ${MIN_PRODUCT_360_IMAGES} photos for a 360° view.`);

        const updated = await sql`
            UPDATE products
            SET name = ${name},
                description = ${description},
                price = ${price},
                discount_enabled = ${discountEnabled},
                discount_percent = ${discountPercent},
                stock_quantity = ${stockQuantity},
                image_url = ${primaryImage},
                image_urls = ${JSON.stringify(gallery)}::jsonb,
                category = ${category || null},
                is_active = ${isActive},
                supplier_id = ${supplierId},
                model_3d_url = ${model3DUrl || null},
                view_360_urls = ${JSON.stringify(view360Urls)}::jsonb
            WHERE id = ${current.id}
            RETURNING *
        `;

        if (Array.isArray(body.links)) {
            const linksList = normalizeLinksInput(body.links);
            if (linksList.length > MAX_PRODUCT_LINKS) {
                return bad(res, `Maximum ${MAX_PRODUCT_LINKS} links are allowed per product.`);
            }
            await sql`DELETE FROM product_links WHERE product_id = ${current.id}`;
            for (let i = 0; i < linksList.length; i++) {
                const lk = linksList[i];
                await sql`
                    INSERT INTO product_links (
                        product_id, title, url, platform, visibility, sort_order, created_by_role, created_by_id
                    )
                    VALUES (
                        ${current.id}, ${lk.title}, ${lk.url}, ${lk.platform}, ${lk.visibility}, ${i}, 'admin', ${req.admin.id}
                    )
                `;
            }
        }

        if (category) {
            await sql`INSERT INTO categories (name) VALUES (${category}) ON CONFLICT DO NOTHING`;
            clearPublicCache("categories");
        }
        clearPublicCache("products");

        const links = await sql`SELECT * FROM product_links WHERE product_id = ${current.id} ORDER BY sort_order ASC, id ASC`;
        return res.json({
            success: true,
            message: "Product updated.",
            product: { ...updated[0], image_urls: gallery, links }
        });
    } catch (error) {
        console.error("Admin update product error:", error);
        return bad(res, "Could not update product.", 500);
    }
});

app.post("/api/admin/products/:id/duplicate", requireAdmin, async (req, res) => {
    try {
        if (!isValidId(String(req.params.id))) return bad(res, "Invalid product ID.");
        const rows = await sql`
            WITH source AS MATERIALIZED (
                SELECT *
                FROM products
                WHERE id = ${req.params.id}
                LIMIT 1
            ),
            new_product AS (
                INSERT INTO products (
                    name, description, price, discount_enabled, discount_percent,
                    stock_quantity, image_url, image_urls, category, is_active, supplier_id,
                    model_3d_url, view_360_urls
                )
                SELECT
                    LEFT(source.name || ' (Copy)', 200),
                    source.description,
                    source.price,
                    FALSE,
                    0,
                    0,
                    source.image_url,
                    source.image_urls,
                    source.category,
                    FALSE,
                    NULL,
                    NULL,
                    '[]'::jsonb
                FROM source
                RETURNING id, name, price, category, is_active, stock_quantity
            ),
            copied_links AS (
                INSERT INTO product_links (
                    product_id, title, url, platform, visibility, sort_order, created_by_role, created_by_id
                )
                SELECT
                    new_product.id,
                    original_link.title,
                    original_link.url,
                    original_link.platform,
                    original_link.visibility,
                    original_link.sort_order,
                    'admin',
                    ${req.admin.id}
                FROM product_links original_link
                CROSS JOIN new_product
                WHERE original_link.product_id = ${req.params.id}
                RETURNING id
            )
            SELECT new_product.*,
                   (SELECT COUNT(*)::INTEGER FROM copied_links) AS copied_link_count
            FROM new_product
        `;
        if (!rows.length) return bad(res, "Product not found.", 404);
        clearPublicCache("products");
        return res.status(201).json({
            success: true,
            message: "একটি inactive draft copy তৈরি হয়েছে। প্রকাশের আগে stock ও price যাচাই করুন।",
            product: rows[0]
        });
    } catch (error) {
        console.error("Admin duplicate product error:", error);
        return bad(res, "Could not duplicate product.", 500);
    }
});

app.patch("/api/admin/products/:id/archive", requireAdmin, async (req, res) => {
    try {
        if (!isValidId(req.params.id)) return bad(res, "Invalid product ID.");

        const rows = await sql`
            UPDATE products
            SET is_archived = TRUE,
                is_active = FALSE,
                archived_at = NOW(),
                archived_by = ${req.admin.id},
                updated_at = NOW()
            WHERE id = ${req.params.id}
              AND COALESCE(is_archived, FALSE) = FALSE
            RETURNING id
        `;

        if (!rows.length) {
            const exists = await sql`SELECT id FROM products WHERE id = ${req.params.id} LIMIT 1`;
            if (!exists.length) return bad(res, "Product not found.", 404);
            return bad(res, "Product is already archived.", 409);
        }

        clearPublicCache("products");
        clearPublicCache("categories");
        return res.json({
            success: true,
            message: "Product archived and removed from the public catalog. Historical records were preserved."
        });
    } catch (error) {
        console.error("Admin archive product error:", error);
        return bad(res, "Could not archive product.", 500);
    }
});

app.patch("/api/admin/products/:id/restore", requireAdmin, async (req, res) => {
    try {
        if (!isValidId(req.params.id)) return bad(res, "Invalid product ID.");

        const rows = await sql`
            UPDATE products
            SET is_archived = FALSE,
                is_active = TRUE,
                archived_at = NULL,
                archived_by = NULL,
                updated_at = NOW()
            WHERE id = ${req.params.id}
              AND COALESCE(is_archived, FALSE) = TRUE
            RETURNING id
        `;

        if (!rows.length) return bad(res, "Archived product not found.", 404);

        clearPublicCache("products");
        clearPublicCache("categories");
        return res.json({ success: true, message: "Product restored to the active catalog." });
    } catch (error) {
        console.error("Admin restore product error:", error);
        return bad(res, "Could not restore product.", 500);
    }
});


 // Permanently delete only an archived product with no historical references.
 app.delete("/api/admin/products/:id/permanent", requireAdmin, async (req, res) => {
     try {
         const id = String(req.params.id);
         if (!isValidId(id)) return bad(res, "Invalid product ID.");
         const product = await sql`
             SELECT id, is_archived FROM products WHERE id = ${id} LIMIT 1
         `;
         if (!product.length) return bad(res, "Product not found.", 404);
         if (!product[0].is_archived) return bad(res, "Archive the product before permanent deletion.", 409);

         const refs = await sql`
             SELECT
                 (SELECT COUNT(*)::INTEGER FROM order_items WHERE product_id = ${id}) AS order_items,
                 (SELECT COUNT(*)::INTEGER FROM product_reviews WHERE product_id = ${id}) AS reviews,
                 (SELECT COUNT(*)::INTEGER FROM supplier_products WHERE product_id = ${id}) AS supplier_products,
                 (SELECT COUNT(*)::INTEGER FROM inventory_movements WHERE product_id = ${id}) AS inventory_movements,
                 (SELECT COUNT(*)::INTEGER FROM order_stock_ledger WHERE product_id = ${id}) AS stock_ledger
         `;
         if (Object.values(refs[0] || {}).some(value => Number(value) > 0)) {
             return bad(res,
                 "This product has order, review, supplier or stock history. It cannot be permanently deleted; keep it archived so its history remains safe.",
                 409
             );
         }

         await sql`DELETE FROM product_links WHERE product_id = ${id}`;
         const deleted = await sql`
             DELETE FROM products
             WHERE id = ${id} AND COALESCE(is_archived, FALSE) = TRUE
             RETURNING id
         `;
         if (!deleted.length) return bad(res, "Product could not be deleted. Refresh and try again.", 409);
         clearPublicCache("products");
         clearPublicCache("categories");
         return res.json({ success: true, message: "Archived product permanently deleted." });
     } catch (error) {
         console.error("Permanent product delete error:", error);
         return bad(res, "Could not permanently delete this product.", 500);
     }
 });

// Compatibility for older admin pages: DELETE now means reversible archive.
// Product, order-item, inventory and supplier history is intentionally retained.
app.delete("/api/admin/products/:id", requireAdmin, async (req, res) => {
    try {
        if (!isValidId(req.params.id)) return bad(res, "Invalid product ID.");

        const rows = await sql`
            UPDATE products
            SET is_archived = TRUE,
                is_active = FALSE,
                archived_at = NOW(),
                archived_by = ${req.admin.id},
                updated_at = NOW()
            WHERE id = ${req.params.id}
            RETURNING id
        `;

        if (!rows.length) return bad(res, "Product not found.", 404);

        clearPublicCache("products");
        clearPublicCache("categories");
        return res.json({
            success: true,
            message: "Product archived. Order, review, supplier and inventory history was preserved."
        });
    } catch (error) {
        console.error("Admin archive product compatibility error:", error);
        return bad(res, "Could not archive product.", 500);
    }
});

// Admin dedicated Product Links CRUD (max 25, Public/Private visibility toggle)
app.get("/api/admin/products/:productId/links", requireAdmin, async (req, res) => {
    try {
        if (!isValidId(req.params.productId)) return bad(res, "Invalid product ID.");
        const links = await sql`
            SELECT * FROM product_links WHERE product_id = ${req.params.productId} ORDER BY sort_order ASC, id ASC
        `;
        return res.json({ success: true, links });
    } catch (error) {
        console.error("Admin get links error:", error);
        return bad(res, "Could not load links.", 500);
    }
});

app.post("/api/admin/products/:productId/links", requireAdmin, async (req, res) => {
    try {
        if (!isValidId(req.params.productId)) return bad(res, "Invalid product ID.");
        const prod = await sql`SELECT id FROM products WHERE id = ${req.params.productId} LIMIT 1`;
        if (!prod.length) return bad(res, "Product not found.", 404);

        const countRows = await sql`
            SELECT COUNT(*)::int AS cnt FROM product_links WHERE product_id = ${req.params.productId}
        `;
        if ((countRows[0]?.cnt || 0) >= MAX_PRODUCT_LINKS) {
            return bad(res, `Maximum ${MAX_PRODUCT_LINKS} links allowed per product.`);
        }

        const title = str(req.body?.title || req.body?.name || "Link").slice(0, 120);
        const url = str(req.body?.url || "");
        if (!url || !isSafeHttpUrl(url)) return bad(res, "Please provide a valid HTTP/HTTPS URL.");

        const visibility = str(req.body?.visibility || (req.body?.is_public === false ? "private" : "public")).toLowerCase() === "private"
            ? "private"
            : "public";
        const platform = str(req.body?.platform || detectPlatformFromUrl(url)).slice(0, 50);

        const inserted = await sql`
            INSERT INTO product_links (
                product_id, title, url, platform, visibility, created_by_role, created_by_id
            )
            VALUES (
                ${req.params.productId}, ${title}, ${url}, ${platform}, ${visibility}, 'admin', ${req.admin.id}
            )
            RETURNING *
        `;
        clearPublicCache("products");
        return res.status(201).json({ success: true, message: "Link added.", link: inserted[0] });
    } catch (error) {
        console.error("Admin add link error:", error);
        return bad(res, "Could not add link.", 500);
    }
});

app.put("/api/admin/links/:linkId", requireAdmin, async (req, res) => {
    try {
        if (!isValidId(req.params.linkId)) return bad(res, "Invalid link ID.");
        const rows = await sql`SELECT * FROM product_links WHERE id = ${req.params.linkId} LIMIT 1`;
        if (!rows.length) return bad(res, "Link not found.", 404);
        const cur = rows[0];

        const title = req.body?.title !== undefined ? str(req.body.title).slice(0, 120) : cur.title;
        const url = req.body?.url !== undefined ? str(req.body.url) : cur.url;
        if (!url || !isSafeHttpUrl(url)) return bad(res, "Please provide a valid HTTP/HTTPS URL.");

        const rawVis = req.body?.visibility !== undefined
            ? str(req.body.visibility).toLowerCase()
            : (req.body?.is_public !== undefined ? (req.body.is_public ? "public" : "private") : cur.visibility);
        const visibility = rawVis === "private" ? "private" : "public";
        const platform = req.body?.platform !== undefined ? str(req.body.platform).slice(0, 50) : detectPlatformFromUrl(url);

        const updated = await sql`
            UPDATE product_links
            SET title = ${title || "Link"}, url = ${url}, platform = ${platform}, visibility = ${visibility}, updated_at = NOW()
            WHERE id = ${cur.id}
            RETURNING *
        `;
        clearPublicCache("products");
        return res.json({ success: true, message: "Link updated.", link: updated[0] });
    } catch (error) {
        console.error("Admin update link error:", error);
        return bad(res, "Could not update link.", 500);
    }
});

app.delete("/api/admin/links/:linkId", requireAdmin, async (req, res) => {
    try {
        if (!isValidId(req.params.linkId)) return bad(res, "Invalid link ID.");
        const deleted = await sql`DELETE FROM product_links WHERE id = ${req.params.linkId} RETURNING id`;
        if (!deleted.length) return bad(res, "Link not found.", 404);
        clearPublicCache("products");
        return res.json({ success: true, message: "Link deleted." });
    } catch (error) {
        console.error("Admin delete link error:", error);
        return bad(res, "Could not delete link.", 500);
    }
});

// =====================================
    // BAZAR GHOR RETURNS REFUNDS MODULE
    // ADMIN: LIST ALL RETURN AND REFUND REQUESTS
    app.get("/api/admin/returns", requireAdmin, async (req, res) => {

        try {
            const requests = await sql`
                SELECT
                    rr.*,

                    o.order_number,
                    o.customer_name,
                    o.customer_phone,
                    o.payment_method,
                    o.payment_status,

                    oi.product_name,
                    oi.quantity AS purchased_quantity,
                    oi.unit_price,

                    (
                        oi.unit_price * rr.requested_quantity
                    )::numeric(12,2) AS request_amount

                FROM return_requests rr

                INNER JOIN orders o
                    ON o.id = rr.order_id

                INNER JOIN order_items oi
                    ON oi.id = rr.order_item_id

                ORDER BY
                    CASE
                        WHEN rr.status = 'requested' THEN 0
                        WHEN rr.status = 'refund_pending' THEN 1
                        ELSE 2
                    END,
                    rr.created_at DESC

                LIMIT 500
            `;

            res.setHeader("Cache-Control", "no-store");

            return res.json({
                success: true,
                requests
            });

        } catch (error) {
            console.error("Admin returns list error:", error);
            return bad(res, "Could not load return requests.", 500);
        }
    });


    // ADMIN: REVIEW RETURN / REFUND REQUEST
    app.patch(
        "/api/admin/returns/:id",
        requireAdmin,
        async (req, res) => {

            try {
                const id = String(req.params.id);

                if (!isValidId(id)) {
                    return bad(res, "Invalid return request ID.");
                }

                const action = str(req.body?.action).toLowerCase();
                const adminNote = str(req.body?.admin_note || "").slice(0, 500);

                const rows = await sql`
                    SELECT
                        rr.*,
                        o.order_number,
                        o.customer_name,
                        oi.product_name
                    FROM return_requests rr
                    INNER JOIN orders o ON o.id = rr.order_id
                    INNER JOIN order_items oi ON oi.id = rr.order_item_id
                    WHERE rr.id = ${id}
                    LIMIT 1
                `;

                if (!rows.length) {
                    return bad(res, "Return request not found.", 404);
                }

                const current = rows[0];

                let nextStatus = "";

                if (action === "approve") {

                    if (current.status !== "requested") {
                        return bad(res, "Only new requests can be approved.", 409);
                    }

                    nextStatus = "approved";

                } else if (action === "reject") {

                    if (current.status !== "requested") {
                        return bad(res, "Only new requests can be rejected.", 409);
                    }

                    nextStatus = "rejected";

                } else if (action === "mark_return_received") {

                    if (
                        current.request_type !== "return" ||
                        current.status !== "approved"
                    ) {
                        return bad(
                            res,
                            "Only an approved physical return can be marked received.",
                            409
                        );
                    }

                    nextStatus = "return_received";

                } else if (action === "start_refund") {

                    const eligible =
                        (
                            current.request_type === "refund" &&
                            current.status === "approved"
                        ) ||
                        (
                            current.request_type === "return" &&
                            current.status === "return_received"
                        );

                    if (!eligible) {
                        return bad(
                            res,
                            "This request is not ready for refund processing.",
                            409
                        );
                    }

                    nextStatus = "refund_pending";

                } else if (action === "confirm_refund") {

                    if (current.status !== "refund_pending") {
                        return bad(
                            res,
                            "Only pending refunds can be confirmed.",
                            409
                        );
                    }

                    if (req.body?.manual_confirmation !== true) {
                        return bad(
                            res,
                            "Please explicitly confirm that the actual refund transfer has been completed."
                        );
                    }

                    const refundMethod = str(req.body?.refund_method).toLowerCase();

                    const allowedMethods = [
                        "bkash",
                        "nagad",
                        "bank_transfer",
                        "cash"
                    ];

                    if (!allowedMethods.includes(refundMethod)) {
                        return bad(res, "Please select a valid refund method.");
                    }

                    const reference = str(
                        req.body?.refund_transaction_reference || ""
                    );

                    if (reference.length < 3 || reference.length > 150) {
                        return bad(
                            res,
                            "A valid refund transaction/reference number is required."
                        );
                    }

                    const updatedRefund = await sql`
                        UPDATE return_requests rr

                        SET
                            status = 'refunded',
                            admin_note = COALESCE(${adminNote || null}, admin_note),
                            reviewed_by = ${req.admin.email || req.admin.name || "admin"},
                            reviewed_at = NOW(),

                            refund_method = ${refundMethod},
                            refund_transaction_reference = ${reference},

                            refund_amount = (
                                SELECT
                                    oi.unit_price * rr.requested_quantity
                                FROM order_items oi
                                WHERE oi.id = rr.order_item_id
                            ),

                            refunded_at = NOW(),
                            updated_at = NOW()

                        WHERE rr.id = ${id}
                          AND rr.status = 'refund_pending'

                        RETURNING *
                    `;

                    if (!updatedRefund.length) {
                        return bad(
                            res,
                            "The request changed. Refresh and try again.",
                            409
                        );
                    }

                    nextStatus = "refunded";

                    await recordOrderEvent(
                        current.order_id,
                        "return_refund",
                        current.status,
                        nextStatus,
                        "Refund confirmed. Reference: " + reference,
                        `admin:${req.admin.id}`
                    );

                    await createCustomerNotification(
                        current.customer_id,
                        current.order_id,
                        "Refund Completed",
                        "Your refund for " + current.product_name +
                            " has been marked completed by the administrator.",
                        "order"
                    );

                    return res.json({
                        success: true,
                        message: "Refund completion recorded.",
                        request: updatedRefund[0]
                    });

                } else {

                    return bad(res, "Invalid return/refund action.");
                }

                const updated = await sql`
                    UPDATE return_requests
                    SET
                        status = ${nextStatus},
                        admin_note = COALESCE(${adminNote || null}, admin_note),
                        reviewed_by = ${req.admin.email || req.admin.name || "admin"},
                        reviewed_at = NOW(),
                        updated_at = NOW()

                    WHERE id = ${id}
                      AND status = ${current.status}

                    RETURNING *
                `;

                if (!updated.length) {
                    return bad(
                        res,
                        "The request was already changed by another administrator. Refresh the page.",
                        409
                    );
                }

                await recordOrderEvent(
                    current.order_id,
                    "return_refund",
                    current.status,
                    nextStatus,
                    adminNote || `Return/refund request updated to ${nextStatus}.`,
                    `admin:${req.admin.id}`
                );

                await createCustomerNotification(
                    current.customer_id,
                    current.order_id,
                    "Return / Refund Status Updated",
                    "Your request for " + current.product_name +
                        " is now " + nextStatus + ".",
                    "order"
                );

                return res.json({
                    success: true,
                    message: `Request status updated to ${nextStatus}.`,
                    request: updated[0]
                });

            } catch (error) {
                console.error("Admin return review error:", error);
                return bad(res, "Could not update the return/refund request.", 500);
            }
        }
    );
// ADMIN ORDER APPROVAL, DELIVERY & GPS / COURIER API
// =====================================

app.get("/api/admin/orders", requireAdmin, async (req, res) => {
    try {
        const archived = String(req.query.archived || "false").toLowerCase() === "true";
        const deleted = String(req.query.deleted || "false").toLowerCase() === "true";

        const orders = await sql`
            SELECT *
            FROM orders
            WHERE (
                ${deleted} = TRUE
                AND COALESCE(is_deleted, FALSE) = TRUE
            )
            OR (
                ${deleted} = FALSE
                AND COALESCE(is_deleted, FALSE) = FALSE
                AND COALESCE(is_archived, FALSE) = ${archived}
            )
            ORDER BY id DESC
        `;

        const orderIds = orders.map(o => o.id);
        let eventsByOrder = new Map();

        if (orderIds.length > 0) {
            const events = await sql`
                SELECT *
                FROM order_events
                WHERE order_id = ANY(${orderIds})
                ORDER BY created_at ASC, id ASC
            `;

            for (const ev of events) {
                if (!eventsByOrder.has(String(ev.order_id))) {
                    eventsByOrder.set(String(ev.order_id), []);
                }

                eventsByOrder.get(String(ev.order_id)).push(ev);
            }
        }

        const enriched = orders.map(o => ({
            ...o,
            timeline: eventsByOrder.get(String(o.id)) || []
        }));

        res.setHeader("Cache-Control", "no-store");

        return res.json({
            success: true,
            orders: enriched
        });

    } catch (error) {
        console.error("Admin orders list error:", error);
        return bad(res, "Could not load orders.", 500);
    }
});


// BAZAR_GHOR_RETURN_REFUND_V1_ADMIN_API

// Admin: list return requests.
app.get("/api/admin/returns", requireAdmin, async (req, res) => {
    try {
        const filterStatus = str(req.query.status).toLowerCase();

        const allowedFilters = [
            "",
            "requested",
            "under_review",
            "approved",
            "rejected",
            "item_received",
            "refund_pending",
            "refunded"
        ];

        if (!allowedFilters.includes(filterStatus)) {
            return bad(res, "Invalid return status filter.");
        }

        const requests = await sql`
            SELECT
                rr.*,
                o.order_number,
                o.payment_method,
                o.payment_status,
                c.name AS customer_name,
                c.phone AS customer_phone,
                oi.quantity AS purchased_quantity
            FROM return_requests rr
            INNER JOIN orders o ON o.id = rr.order_id
            INNER JOIN customers c ON c.id = rr.customer_id
            LEFT JOIN order_items oi ON oi.id = rr.order_item_id
            WHERE (${filterStatus || null}::text IS NULL OR rr.status = ${filterStatus})
            ORDER BY
                CASE WHEN rr.status = 'requested' THEN 0 ELSE 1 END,
                rr.created_at DESC,
                rr.id DESC
            LIMIT 500
        `;

        res.setHeader("Cache-Control", "no-store");
        return res.json({ success: true, requests });

    } catch (error) {
        console.error("Admin returns list error:", error);
        return bad(res, "Could not load return requests.", 500);
    }
});


// Admin: review a request and move it through the return/refund workflow.
app.patch("/api/admin/returns/:id", requireAdmin, async (req, res) => {
    try {
        if (!isValidId(req.params.id)) {
            return bad(res, "Invalid return request ID.");
        }

        const nextStatus = str(req.body?.status).toLowerCase();
        const note = str(req.body?.admin_note);

        const transitions = {
            requested: ["under_review", "approved", "rejected"],
            under_review: ["approved", "rejected"],
            approved: ["item_received", "refund_pending"],
            item_received: ["refund_pending"],
            refund_pending: ["refunded"],
            rejected: [],
            refunded: []
        };

        const rows = await sql`
            SELECT *
            FROM return_requests
            WHERE id = ${req.params.id}
            LIMIT 1
        `;

        if (!rows.length) {
            return bad(res, "Return request not found.", 404);
        }

        const current = rows[0].status;

        if (!transitions[current] || !transitions[current].includes(nextStatus)) {
            return bad(res, "This return status transition is not allowed.", 409);
        }

        if (note.length > 2000) {
            return bad(res, "Admin note is too long.");
        }

        if (nextStatus === "rejected" && note.length < 5) {
            return bad(res, "Please explain why this request is rejected.");
        }

        let refundMethod = null;
        let refundReference = null;

        if (nextStatus === "refunded") {
            if (req.body?.confirm_refund !== true) {
                return bad(res, "Confirm that the refund was actually sent before marking it refunded.");
            }

            refundMethod = str(req.body?.refund_method).toLowerCase();
            refundReference = str(req.body?.refund_reference);

            const allowedMethods = [
                "bkash",
                "nagad",
                "bank_transfer",
                "cash",
                "original_payment_method",
                "other"
            ];

            if (!allowedMethods.includes(refundMethod)) {
                return bad(res, "Select a valid refund method.");
            }

            if (refundReference.length < 3 || refundReference.length > 160) {
                return bad(res, "Enter the refund transaction reference or receipt number.");
            }
        }

        const updated = await sql`
            UPDATE return_requests
            SET
                status = ${nextStatus},
                admin_note = ${note || null},
                reviewed_by = ${req.admin.id},
                reviewed_at = NOW(),
                refund_method = CASE
                    WHEN ${nextStatus === "refunded"} THEN ${refundMethod}
                    ELSE refund_method
                END,
                refund_reference = CASE
                    WHEN ${nextStatus === "refunded"} THEN ${refundReference}
                    ELSE refund_reference
                END,
                refund_confirmed_at = CASE
                    WHEN ${nextStatus === "refunded"} THEN NOW()
                    ELSE refund_confirmed_at
                END,
                updated_at = NOW()
            WHERE id = ${req.params.id}
              AND status = ${current}
            RETURNING *
        `;

        if (!updated.length) {
            return bad(res, "This request was updated by another admin. Refresh and try again.", 409);
        }

        res.setHeader("Cache-Control", "no-store");
        return res.json({
            success: true,
            message: "Return request updated successfully.",
            request: updated[0]
        });

    } catch (error) {
        console.error("Admin return update error:", error);
        return bad(res, "Could not update the return request.", 500);
    }
});

// END BAZAR_GHOR_RETURN_REFUND_V1_ADMIN_API


// =====================================================

// AUTO FIX: ADMIN ORDER COMPATIBILITY

app.get("/api/admin/orders/:id/items", requireAdmin, async (req, res) => {
    try {
        if (!isValidId(String(req.params.id))) return bad(res, "Invalid order ID.");

        const items = await sql`
            SELECT
                id,
                order_id,
                product_id,
                product_name,
                product_image_url,
                quantity,
                unit_price,
                line_total,
                line_total AS subtotal
            FROM order_items
            WHERE order_id = ${req.params.id}
            ORDER BY id ASC
        `;

        return res.json({ success: true, items });

    } catch (error) {
        console.error("Admin order items error:", error);
        return bad(res, "Could not load order items.", 500);
    }
});

app.get("/api/admin/orders/:id/tracking", requireAdmin, async (req, res) => {
    try {
        if (!isValidId(String(req.params.id))) return bad(res, "Invalid order ID.");

        const events = await sql`
            SELECT *
            FROM order_events
            WHERE order_id = ${req.params.id}
            ORDER BY created_at ASC, id ASC
        `;

        return res.json({ success: true, events });

    } catch (error) {
        console.error("Admin order tracking error:", error);
        return bad(res, "Could not load order tracking.", 500);
    }
});

app.patch("/api/admin/orders/:id/archive", requireAdmin, async (req, res) => {
    try {
        if (!isValidId(String(req.params.id))) return bad(res, "Invalid order ID.");

        const rows = await sql`
            UPDATE orders
            SET is_archived = TRUE, updated_at = NOW()
            WHERE id = ${req.params.id}
              AND COALESCE(is_deleted, FALSE) = FALSE
            RETURNING id
        `;

        if (!rows.length) return bad(res, "Order not found or already hidden.", 404);

        return res.json({ success: true, message: "Order archived. Order and payment history were preserved." });

    } catch (error) {
        console.error("Archive order error:", error);
        return bad(res, "Could not archive order.", 500);
    }
});

app.patch("/api/admin/orders/:id/restore", requireAdmin, async (req, res) => {
    try {
        if (!isValidId(String(req.params.id))) return bad(res, "Invalid order ID.");

        const rows = await sql`
            UPDATE orders
            SET is_archived = FALSE,
                is_deleted = FALSE,
                deleted_at = NULL,
                deleted_by = NULL,
                updated_at = NOW()
            WHERE id = ${req.params.id}
            RETURNING id
        `;

        if (!rows.length) return bad(res, "Order not found.", 404);

        return res.json({ success: true, message: "Order restored successfully." });

    } catch (error) {
        console.error("Restore order error:", error);
        return bad(res, "Could not restore order.", 500);
    }
});

app.delete("/api/admin/orders/:id", requireAdmin, async (req, res) => {
    try {
        if (!isValidId(String(req.params.id))) return bad(res, "Invalid order ID.");

        const rows = await sql`
            UPDATE orders
            SET is_archived = TRUE,
                is_deleted = TRUE,
                deleted_at = NOW(),
                deleted_by = ${req.admin.id},
                updated_at = NOW()
            WHERE id = ${req.params.id}
            RETURNING id
        `;

        if (!rows.length) return bad(res, "Order not found.", 404);

        return res.json({
            success: true,
            message: "Order moved to Hidden Orders. Payment, delivery and audit history were preserved."
        });

    } catch (error) {
        console.error("Archive order error:", error);
        return bad(res, "Could not archive order.", 500);
    }
});

// END AUTO FIX: ADMIN ORDER COMPATIBILITY


// BAZAR_GHOR_ATOMIC_STOCK_V1_ADMIN_LEDGER_API

app.get("/api/admin/inventory/order-stock-ledger", requireAdmin, async (req, res) => {
    try {
        const movements = await sql`
            SELECT
                l.id,
                l.order_id,
                l.order_item_id,
                l.product_id,
                l.quantity,
                l.movement_type,
                l.created_at,
                oi.product_name,
                o.order_number,
                o.customer_name
            FROM order_stock_ledger l
            INNER JOIN orders o
                ON o.id = l.order_id
            INNER JOIN order_items oi
                ON oi.id = l.order_item_id
            ORDER BY l.created_at DESC, l.id DESC
            LIMIT 500
        `;

        res.setHeader("Cache-Control", "no-store");

        return res.json({
            success: true,
            movements
        });

    } catch (error) {
        console.error("Admin stock ledger error:", error);
        return bad(res, "Could not load stock movement history.", 500);
    }
});

// END BAZAR_GHOR_ATOMIC_STOCK_V1_ADMIN_LEDGER_API


// ADMIN PAYMENT MANAGEMENT & MANUAL VERIFICATION API
// =====================================================

// GET PAYMENT RECORDS
app.get("/api/admin/payments", requireAdmin, async (req, res) => {
    try {
        const hidden =
            String(req.query.hidden || "false").toLowerCase() === "true";

        const payments = await sql`
            SELECT
                id,
                customer_name,
                customer_phone,
                customer_email,
                total_amount,
                payment_method,
                payment_reference,
                payment_status,
                status,
                delivery_status,
                payment_verified_at,
                payment_verified_by,
                payment_note,
                is_archived,
                is_deleted,
                created_at
            FROM orders
            WHERE COALESCE(payment_history_hidden, FALSE) = ${hidden}
            ORDER BY created_at DESC, id DESC
            LIMIT 500
        `;

        res.setHeader("Cache-Control", "no-store");

        return res.json({
            success: true,
            payments
        });

    } catch (error) {
        console.error("Admin payment list error:", error);
        return bad(res, "Could not load payment records.", 500);
    }
});


// Hide a payment row from the active management list without deleting the ledger.
app.patch("/api/admin/orders/:id/payment-history/archive", requireAdmin, async (req, res) => {
    try {
        const id = String(req.params.id);
        if (!isValidId(id)) return bad(res, "Invalid order ID.");

        const rows = await sql`
            UPDATE orders
            SET payment_history_hidden = TRUE,
                payment_history_hidden_at = NOW(),
                payment_history_hidden_by = ${req.admin.id},
                updated_at = NOW()
            WHERE id = ${id}
              AND COALESCE(payment_history_hidden, FALSE) = FALSE
            RETURNING id
        `;

        if (!rows.length) {
            const exists = await sql`SELECT id FROM orders WHERE id = ${id} LIMIT 1`;
            if (!exists.length) return bad(res, "Payment record not found.", 404);
            return bad(res, "Payment record is already hidden.", 409);
        }

        return res.json({
            success: true,
            message: "Payment row hidden. Transaction, order and refund history were preserved."
        });
    } catch (error) {
        console.error("Hide payment record error:", error);
        return bad(res, "Could not hide payment record.", 500);
    }
});

app.patch("/api/admin/orders/:id/payment-history/restore", requireAdmin, async (req, res) => {
    try {
        const id = String(req.params.id);
        if (!isValidId(id)) return bad(res, "Invalid order ID.");

        const rows = await sql`
            UPDATE orders
            SET payment_history_hidden = FALSE,
                payment_history_hidden_at = NULL,
                payment_history_hidden_by = NULL,
                updated_at = NOW()
            WHERE id = ${id}
              AND COALESCE(payment_history_hidden, FALSE) = TRUE
            RETURNING id
        `;

        if (!rows.length) return bad(res, "Hidden payment record not found.", 404);

        return res.json({
            success: true,
            message: "Payment record restored to the active payment list."
        });
    } catch (error) {
        console.error("Restore payment record error:", error);
        return bad(res, "Could not restore payment record.", 500);
    }
});

// MANUAL PAYMENT REVIEW
app.post(
    "/api/admin/orders/:id/payment-verification",
    requireAdmin,
    async (req, res) => {
        try {
            const id = String(req.params.id);
            const action = str(req.body?.action).toLowerCase();
            const note = str(req.body?.note).slice(0, 500);

            if (!isValidId(id)) {
                return bad(res, "Invalid order ID.");
            }

            const allowedActions = [
                "verify_online",
                "reject_online",
                "cod_received"
            ];

            if (!allowedActions.includes(action)) {
                return bad(res, "Invalid payment review action.");
            }

            if (!note || note.length < 3) {
                return bad(res, "Please provide a payment review note.");
            }

            const rows = await sql`
                SELECT
                    id,
                    payment_method,
                    payment_reference,
                    payment_status,
                    status,
                    delivery_status
                FROM orders
                WHERE id = ${id}
                LIMIT 1
            `;

            if (!rows.length) {
                return bad(res, "Order not found.", 404);
            }

            const order = rows[0];
            let updated = [];

            // ONLINE PAYMENT: MANUAL MERCHANT PORTAL CHECK REQUIRED
            if (
                action === "verify_online" ||
                action === "reject_online"
            ) {
                if (!ONLINE_METHODS.includes(order.payment_method)) {
                    return bad(
                        res,
                        "This order does not use an online payment method.",
                        409
                    );
                }

                if (order.payment_status !== "pending_verification") {
                    return bad(
                        res,
                        "Only pending online payments can be reviewed.",
                        409
                    );
                }

                if (!order.payment_reference) {
                    return bad(
                        res,
                        "Transaction reference is missing.",
                        409
                    );
                }

                const duplicateReference = await sql`
                    SELECT id
                    FROM orders
                    WHERE id <> ${id}
                      AND payment_method = ${order.payment_method}
                      AND LOWER(BTRIM(payment_reference)) = LOWER(BTRIM(${order.payment_reference}))
                      AND payment_status IN ('pending_verification', 'paid')
                    LIMIT 1
                `;
                if (duplicateReference.length) {
                    return bad(res, "এই Transaction Reference অন্য অর্ডারে ব্যবহৃত হয়েছে। Payment approve করা যাবে না।", 409);
                }

                if (
                    action === "verify_online" &&
                    req.body?.manual_confirmation !== true
                ) {
                    return bad(
                        res,
                        "Explicit merchant portal verification confirmation is required."
                    );
                }

                if (action === "verify_online") {

                    updated = await sql`
                        UPDATE orders
                        SET
                            payment_status = 'paid',
                            payment_verified_at = NOW(),
                            payment_verified_by = ${req.admin.email || req.admin.name || "admin"},
                            payment_note = ${note}
                        WHERE id = ${id}
                          AND payment_status = 'pending_verification'
                        RETURNING *
                    `;

                } else {

                    updated = await sql`
                        UPDATE orders
                        SET
                            payment_status = 'rejected',
                            approval_status = CASE
                                WHEN status = 'pending' THEN 'rejected'
                                ELSE approval_status
                            END,
                            status = CASE
                                WHEN status = 'pending' THEN 'cancelled'
                                ELSE status
                            END,
                            payment_note = ${note}
                        WHERE id = ${id}
                          AND payment_status = 'pending_verification'
                        RETURNING *
                    `;
                }
            }

            // COD: CASH MAY ONLY BE CONFIRMED AFTER DELIVERY
            if (action === "cod_received") {

                if (order.payment_method !== "cod") {
                    return bad(res, "This order is not a COD order.", 409);
                }

                if (
                    order.status !== "delivered" &&
                    order.delivery_status !== "delivered"
                ) {
                    return bad(
                        res,
                        "COD collection can only be confirmed after delivery.",
                        409
                    );
                }

                if (order.payment_status === "paid") {
                    return bad(res, "This order is already marked as paid.", 409);
                }

                updated = await sql`
                    UPDATE orders
                    SET
                        payment_status = 'paid',
                        payment_verified_at = NOW(),
                        payment_verified_by = ${req.admin.email || req.admin.name || "admin"},
                        payment_note = ${note}
                    WHERE id = ${id}
                      AND payment_method = 'cod'
                      AND payment_status <> 'paid'
                      AND (
                          status = 'delivered'
                          OR delivery_status = 'delivered'
                      )
                    RETURNING *
                `;
            }

            if (!updated.length) {
                return bad(
                    res,
                    "Payment status changed or the order is no longer eligible. Refresh the payment list.",
                    409
                );
            }

            const newStatus = updated[0].payment_status;

            await recordOrderEvent(
                order.id,
                "payment_verification",
                order.payment_status,
                newStatus,
                note,
                `admin:${req.admin.id}`
            );

            return res.json({
                success: true,
                message: "Payment review saved successfully.",
                order: updated[0]
            });

        } catch (error) {
            console.error("Payment verification error:", error);
            return bad(res, "Could not update payment status.", 500);
        }
    }
);

// =====================================================
// END ADMIN PAYMENT MANAGEMENT API
// =====================================================

// Admin Order Approval / Rejection & Status Change
app.patch("/api/admin/orders/:id/approval", requireAdmin, async (req, res) => {
    try {
        if (!isValidId(req.params.id)) return bad(res, "Invalid order ID.");
        const rows = await sql`SELECT * FROM orders WHERE id = ${req.params.id} LIMIT 1`;
        if (!rows.length) return bad(res, "Order not found.", 404);
        const order = rows[0];

        const decision = str(req.body?.approval_status || req.body?.action || req.body?.status).toLowerCase();
        const note = str(req.body?.note || req.body?.approval_note || "");

        if (!["approved", "rejected", "pending"].includes(decision)) {
            return bad(res, "Invalid approval status. Use approved, rejected, or pending.");
        }

        if (
            decision === "approved" &&
            ONLINE_METHODS.includes(String(order.payment_method || "").toLowerCase()) &&
            order.payment_status !== "paid"
        ) {
            return bad(
                res,
                "Verify the online payment before approving this order.",
                409
            );
        }

        const nextOrderStatus = decision === "approved"
            ? (order.status === "pending" ? "confirmed" : order.status)
            : (decision === "rejected" ? "cancelled" : "pending");

        const nextDeliveryStatus = decision === "approved"
            ? (order.delivery_status === "pending" ? "order_confirmed" : order.delivery_status)
            : order.delivery_status;

        const updated = await sql`
            UPDATE orders
            SET approval_status = ${decision},
                approval_note = ${note || order.approval_note},
                approved_at = CASE WHEN ${decision} = 'approved' THEN NOW() ELSE approved_at END,
                approved_by = ${req.admin.email || req.admin.name || "admin"},
                status = ${nextOrderStatus},
                delivery_status = ${nextDeliveryStatus},
                delivery_updated_at = NOW()
            WHERE id = ${order.id}
            RETURNING *
        `;

        await recordOrderEvent(
            order.id,
            "order_approval",
            order.approval_status,
            decision,
            note || `Order ${decision} by admin.`,
            `admin:${req.admin.id}`,
            { tracking_number: order.tracking_number, delivery_location: order.delivery_location }
        );

        // notify:order-approval
        if (order.customer_id && decision !== order.approval_status) {

            await createCustomerNotification(
                order.customer_id,
                order.id,
                decision === "approved"
                    ? "Order approved"
                    : decision === "rejected"
                        ? "Order update"
                        : "Order status updated",
                "Your order #" + String(order.order_number || order.id) +
                    " status is now " + decision + ".",
                "order"
            );

        }

        return res.json({ success: true, message: `Order ${decision}.`, order: updated[0] });
    } catch (error) {
        console.error("Admin order approval error:", error);
        return bad(res, "Could not update order approval.", 500);
    }
});

app.patch("/api/admin/orders/:id/status", requireAdmin, async (req, res) => {
    try {
        if (!isValidId(req.params.id)) return bad(res, "Invalid order ID.");
        const rows = await sql`SELECT * FROM orders WHERE id = ${req.params.id} LIMIT 1`;
        if (!rows.length) return bad(res, "Order not found.", 404);
        const order = rows[0];

        const nextStatus = str(req.body?.status).toLowerCase();
        const note = str(req.body?.note || "");
        if (!ORDER_STATUSES.includes(nextStatus)) {
            return bad(res, "Invalid order status.");
        }

        const isFulfillmentStatus = [
            "approved",
            "confirmed",
            "processing",
            "shipped",
            "out_for_delivery",
            "delivered"
        ].includes(nextStatus);

        if (
            isFulfillmentStatus &&
            ONLINE_METHODS.includes(String(order.payment_method || "").toLowerCase()) &&
            order.payment_status !== "paid"
        ) {
            return bad(
                res,
                "Verify the online payment before moving this order forward.",
                409
            );
        }

        const nextApproval = nextStatus === "rejected"
            ? "rejected"
            : (["confirmed", "approved", "processing", "shipped", "out_for_delivery", "delivered"].includes(nextStatus)
                ? "approved"
                : order.approval_status);

        const updated = await sql`
            UPDATE orders
            SET status = ${nextStatus},
                approval_status = ${nextApproval},
                delivered_at = CASE WHEN ${nextStatus} = 'delivered' THEN COALESCE(delivered_at, NOW()) ELSE delivered_at END,
                delivery_updated_at = NOW()
            WHERE id = ${order.id}
            RETURNING *
        `;

        await recordOrderEvent(
            order.id,
            "order_status",
            order.status,
            nextStatus,
            note || `Order status changed to ${nextStatus}.`,
            `admin:${req.admin.id}`,
            { tracking_number: order.tracking_number, delivery_location: order.delivery_location }
        );

        // notify:order-status
        if (order.customer_id && order.status !== nextStatus) {

            await createCustomerNotification(
                order.customer_id,
                order.id,
                "Order status updated",
                "Your order #" + String(order.order_number || order.id) +
                    " status is now " + nextStatus + ".",
                "order"
            );

        }

        return res.json({ success: true, message: "Order status updated.", order: updated[0] });
    } catch (error) {
        console.error("Admin order status error:", error);
        return bad(res, "Could not update order status.", 500);
    }
});

// Admin Delivery Management (Delivery Status, Location, Note, Delivery Person, Tracking #, GPS & Courier API)
app.patch("/api/admin/orders/:id/delivery", requireAdmin, async (req, res) => {
    try {
        if (!isValidId(req.params.id)) return bad(res, "Invalid order ID.");
        const rows = await sql`SELECT * FROM orders WHERE id = ${req.params.id} LIMIT 1`;
        if (!rows.length) return bad(res, "Order not found.", 404);
        const order = rows[0];

        const body = req.body || {};
        const nextDeliveryStatus = body.delivery_status !== undefined
            ? str(body.delivery_status).toLowerCase()
            : order.delivery_status;

        if (!DELIVERY_STATUSES.includes(nextDeliveryStatus)) {
            return bad(res, "Invalid delivery status.");
        }

        const deliveryLocation = body.delivery_location !== undefined
            ? str(body.delivery_location)
            : (order.delivery_location || "");
        const deliveryNote = body.delivery_note !== undefined
            ? str(body.delivery_note)
            : (body.note !== undefined ? str(body.note) : (order.delivery_note || ""));
        const deliveryName = body.delivery_name !== undefined
            ? str(body.delivery_name)
            : (order.delivery_name || "");
        const deliveryPhone = body.delivery_phone !== undefined
            ? str(body.delivery_phone)
            : (order.delivery_phone || "");
        const trackingNumber = body.tracking_number !== undefined
            ? str(body.tracking_number)
            : (order.tracking_number || "");
        const courierName = body.courier_name !== undefined
            ? str(body.courier_name)
            : (order.courier_name || "");
        const courierApiRef = body.courier_api_ref !== undefined
            ? str(body.courier_api_ref)
            : (order.courier_api_ref || "");

        const gpsLat = (body.gps_lat !== undefined && body.gps_lat !== null && body.gps_lat !== "")
            ? Number(body.gps_lat)
            : order.gps_lat;
        const gpsLng = (body.gps_lng !== undefined && body.gps_lng !== null && body.gps_lng !== "")
            ? Number(body.gps_lng)
            : order.gps_lng;

        if (gpsLat !== null && gpsLat !== undefined && (!Number.isFinite(gpsLat) || gpsLat < -90 || gpsLat > 90)) {
            return bad(res, "Invalid GPS latitude.");
        }
        if (gpsLng !== null && gpsLng !== undefined && (!Number.isFinite(gpsLng) || gpsLng < -180 || gpsLng > 180)) {
            return bad(res, "Invalid GPS longitude.");
        }

        const gpsUpdated = (body.gps_lat !== undefined || body.gps_lng !== undefined);

        const mappedOrderStatus = nextDeliveryStatus === "delivered"
            ? "delivered"
            : (nextDeliveryStatus === "shipped"
                ? "shipped"
                : (nextDeliveryStatus === "out_for_delivery" ? "out_for_delivery" : order.status));

        const updated = await sql`
            UPDATE orders
            SET delivery_status = ${nextDeliveryStatus},
                delivery_location = ${deliveryLocation || null},
                delivery_note = ${deliveryNote || null},
                delivery_name = ${deliveryName || null},
                delivery_phone = ${deliveryPhone || null},
                tracking_number = ${trackingNumber || null},
                tracking_info = ${deliveryNote || deliveryLocation || order.tracking_info},
                courier_name = ${courierName || null},
                courier_api_ref = ${courierApiRef || null},
                gps_lat = ${gpsLat ?? null},
                gps_lng = ${gpsLng ?? null},
                gps_updated_at = CASE WHEN ${gpsUpdated} THEN NOW() ELSE gps_updated_at END,
                status = ${mappedOrderStatus},
                delivered_at = CASE WHEN ${nextDeliveryStatus} = 'delivered' THEN COALESCE(delivered_at, NOW()) ELSE delivered_at END,
                delivery_updated_at = NOW()
            WHERE id = ${order.id}
            RETURNING *
        `;

        await recordOrderEvent(
            order.id,
            "delivery_update",
            order.delivery_status,
            nextDeliveryStatus,
            deliveryNote || `Delivery updated: ${nextDeliveryStatus}${deliveryLocation ? ` (${deliveryLocation})` : ""}`,
            `admin:${req.admin.id}`,
            {
                delivery_location: deliveryLocation || null,
                tracking_number: trackingNumber || null,
                courier_name: courierName || null,
                gps_lat: gpsLat ?? null,
                gps_lng: gpsLng ?? null
            }
        );

        // notify:delivery-update
        if (
            order.customer_id &&
            (
                order.delivery_status !== nextDeliveryStatus ||
                order.tracking_number !== trackingNumber ||
                order.delivery_location !== deliveryLocation
            )
        ) {

            await createCustomerNotification(
                order.customer_id,
                order.id,
                "Delivery information updated",
                "Your order #" + String(order.order_number || order.id) +
                    " delivery status is now " + nextDeliveryStatus +
                    (courierName ? ". Courier: " + courierName : "") +
                    (trackingNumber ? ". Tracking: " + trackingNumber : "") +
                    (deliveryLocation ? ". Location: " + deliveryLocation : ""),
                "delivery"
            );

        }

        return res.json({ success: true, message: "Delivery information updated.", order: updated[0] });
    } catch (error) {
        console.error("Admin delivery update error:", error);
        return bad(res, "Could not update delivery details.", 500);
    }
});

// Future-ready Courier API Sync / Webhook endpoint for Admin
app.post("/api/admin/orders/:id/courier-sync", requireAdmin, async (req, res) => {
    try {
        if (!isValidId(req.params.id)) return bad(res, "Invalid order ID.");
        const rows = await sql`SELECT * FROM orders WHERE id = ${req.params.id} LIMIT 1`;
        if (!rows.length) return bad(res, "Order not found.", 404);
        const order = rows[0];

        const settings = await getSettings(true);
        const provider = str(req.body?.courier_provider || order.courier_name || settings.courier_provider || "custom");
        const trackingNumber = str(req.body?.tracking_number || order.tracking_number || "");
        const externalStatus = str(req.body?.external_status || order.delivery_status || "shipped").toLowerCase();
        const locationText = str(req.body?.location || order.delivery_location || "In transit via courier");
        const noteText = str(req.body?.note || `Synced from courier (${provider}).`);

        const normalizedStatus = DELIVERY_STATUSES.includes(externalStatus) ? externalStatus : "shipped";

        // If external courier API URL is configured in settings, attempt fetch safely
        let apiResponsePayload = null;
        if (settings.courier_api_enabled === "true" && settings.courier_api_url && trackingNumber && typeof fetch === "function") {
            try {
                const endpoint = new URL(settings.courier_api_url);
                endpoint.searchParams.set("tracking_number", trackingNumber);
                endpoint.searchParams.set("provider", provider);
                const resp = await fetch(endpoint.toString(), { signal: AbortSignal.timeout(5000) });
                if (resp.ok) {
                    apiResponsePayload = await resp.json().catch(() => null);
                }
            } catch (err) {
                console.warn("External courier API call skipped/failed:", err.message);
            }
        }

        const updated = await sql`
            UPDATE orders
            SET courier_name = ${provider},
                tracking_number = ${trackingNumber || order.tracking_number},
                delivery_status = ${normalizedStatus},
                delivery_location = ${locationText},
                delivery_note = ${noteText},
                delivery_updated_at = NOW(),
                delivered_at = CASE WHEN ${normalizedStatus} = 'delivered' THEN COALESCE(delivered_at, NOW()) ELSE delivered_at END
            WHERE id = ${order.id}
            RETURNING *
        `;

        await recordOrderEvent(
            order.id,
            "courier_sync",
            order.delivery_status,
            normalizedStatus,
            noteText,
            `admin:${req.admin.id}`,
            {
                delivery_location: locationText,
                tracking_number: trackingNumber || order.tracking_number,
                courier_name: provider
            }
        );

        // notify:courier-sync
        if (order.customer_id && order.delivery_status !== normalizedStatus) {

            await createCustomerNotification(
                order.customer_id,
                order.id,
                "Courier tracking updated",
                "Your order #" + String(order.order_number || order.id) +
                    " courier status is now " + normalizedStatus +
                    ". Courier: " + provider +
                    (trackingNumber ? ". Tracking: " + trackingNumber : "") +
                    ".",
                "delivery"
            );

        }

        return res.json({
            success: true,
            message: "Courier tracking synced.",
            order: updated[0],
            external_api_data: apiResponsePayload
        });
    } catch (error) {
        console.error("Courier sync error:", error);
        return bad(res, "Could not sync courier status.", 500);
    }
});

// =====================================
// ADMIN SETTINGS & CATEGORIES
// =====================================

app.get("/api/admin/settings", requireAdmin, async (req, res) => {
    try {
        const settings = await getSettings(true);
        return res.json({ success: true, settings });
    } catch (error) {
        console.error("Admin get settings error:", error);
        return bad(res, "Could not load settings.", 500);
    }
});

app.put("/api/admin/settings", requireAdmin, async (req, res) => {
    try {
        const body = req.body || {};
        const publicWhatsApp = String(body.whatsapp_number ?? "").trim();
        const publicWhatsAppDigits = publicWhatsApp.replace(/\D/g, "");
        if (
            body.whatsapp_number !== undefined &&
            publicWhatsApp &&
            (publicWhatsAppDigits.length < 10 || publicWhatsAppDigits.length > 15)
        ) {
            return bad(res, "Please enter a valid public business WhatsApp number.");
        }
        const publicEmail = String(body.contact_email ?? "").trim();
        if (
            body.contact_email !== undefined &&
            publicEmail &&
            (publicEmail.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(publicEmail))
        ) {
            return bad(res, "Please enter a valid public business email.");
        }
        const address = String(body.business_address ?? "").trim();
        if (body.business_address !== undefined && address.length > 500) return bad(res, "Business address must be 500 characters or fewer.");
        const hours = String(body.business_hours ?? "").trim();
        if (body.business_hours !== undefined && hours.length > 160) return bad(res, "Business hours must be 160 characters or fewer.");
        for (const field of ["bkash_number", "nagad_number"]) {
            if (body[field] !== undefined) {
                const value = String(body[field] || "").trim();
                const digits = value.replace(/\D/g, "");
                if (value && (digits.length < 10 || digits.length > 15)) {
                    return bad(res, "সঠিক "+field+" merchant number লিখুন।");
                }
            }
        }
        for (const field of ["bkash_payment_enabled", "nagad_payment_enabled"]) {
            if (body[field] !== undefined && !["true", "false"].includes(String(body[field]))) {
                return bad(res, "Payment method toggle value must be true or false.");
            }
        }
        for (const key of SETTING_KEYS) {
            if (body[key] !== undefined) {
                const val = String(body[key]);
                await sql`
                    INSERT INTO app_settings (key, value, updated_at)
                    VALUES (${key}, ${val}, NOW())
                    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
                `;
            }
        }
        clearPublicCache("settings");
        const updated = await getSettings(true);
        return res.json({ success: true, message: "Settings updated.", settings: updated });
    } catch (error) {
        console.error("Admin update settings error:", error);
        return bad(res, "Could not update settings.", 500);
    }
});

// FORM 10 — BAZAR GHOR Bangla AI shopping assistant.
// The schema is additive and uses IF NOT EXISTS / ON CONFLICT DO NOTHING.
const assistantRouters = createAssistantRouters({
    sql,
    requireCustomer,
    optionalCustomer,
    requireAdmin,
    rateLimit
});
app.use("/api/assistant", assistantRouters.publicRouter);
app.use("/api/admin/assistant", assistantRouters.adminRouter);

// =====================================
// GLOBAL ERROR HANDLER & STARTUP
// =====================================

app.use((err, req, res, next) => {
    console.error("Unhandled server error:", err);
    if (res.headersSent) return next(err);
    return res.status(500).json({ success: false, message: "Internal server error." });
});

async function startServer() {
    try {
        await testConnection();
        await runMigrations();
        await assistantRouters.ensureSchema();
        app.listen(PORT, () => {
            console.log(`BAZAR GHOR server running on port ${PORT}`);
        });
    } catch (error) {
        console.error("Failed to start server:", error);
        process.exit(1);
    }
}

startServer();
