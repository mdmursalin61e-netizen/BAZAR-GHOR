"use strict";

const ROLE_PERMISSIONS = Object.freeze({
    customer: Object.freeze([
        "profile:read", "profile:write", "order:create", "order:read-own",
        "review:create", "wishlist:write", "support:create"
    ]),
    seller: Object.freeze([
        "seller:dashboard", "store:write", "products:write-own",
        "orders:read-own", "orders:update-own", "payouts:read-own",
        "support:reply-own"
    ]),
    support: Object.freeze([
        "support:read", "support:reply", "orders:read-limited",
        "returns:read-limited", "customers:read-limited"
    ]),
    support_agent: Object.freeze([
        "support:read", "support:reply", "messages:read", "messages:reply",
        "account:password", "account:read"
    ]),
    order_staff: Object.freeze([
        "dashboard:read", "orders:read", "orders:write",
        "payments:read", "payments:verify", "returns:read", "returns:write",
        "customers:read", "account:password", "account:read"
    ]),
    manager: Object.freeze([
        "dashboard:read", "catalog:read", "catalog:write",
        "orders:read", "orders:write", "payments:read", "payments:verify",
        "returns:read", "returns:write", "customers:read", "customers:write",
        "support:read", "support:write", "messages:read", "messages:reply",
        "sellers:manage", "reviews:moderate", "marketing:manage",
        "settings:read", "settings:write", "reports:read", "reports:export",
        "account:password", "account:read"
    ]),
    admin: Object.freeze(["*"]),
    super_admin: Object.freeze(["*"])
});

const ADMIN_ROLE_LABELS = Object.freeze({
    admin: "Super Admin",
    super_admin: "Super Admin",
    manager: "Manager",
    order_staff: "Order Staff",
    support: "Support Agent",
    support_agent: "Support Agent"
});

function normalizeAdminRole(value) {
    const role = String(value || "").trim().toLowerCase();
    if (role === "admin" || role === "super_admin") return "super_admin";
    if (role === "support") return "support_agent";
    if (["manager", "order_staff", "support_agent"].includes(role)) return role;
    return null;
}

function isSuperAdmin(value) {
    return normalizeAdminRole(value) === "super_admin";
}

function hasPermission(role, permission) {
    const normalized = normalizeAdminRole(role) || String(role || "").trim().toLowerCase();
    const values = ROLE_PERMISSIONS[normalized];
    return Boolean(values && (values.includes("*") || values.includes(permission)));
}

// Every /api/admin route protected by requireAdmin is classified here.
// Unknown routes are full-admin-only by default; reduced roles never inherit access.
function getAdminApiPermission(method, requestPath) {
    const verb = String(method || "GET").toUpperCase();
    const path = String(requestPath || "").split("?")[0].replace(/\/+$/, "") || "/";

    if (path === "/api/admin/me") return "account:read";
    if (path === "/api/admin/dashboard-stats" ||
        path === "/api/admin/dashboard-overview") return "dashboard:read";
    if (path === "/api/admin/change-password") return "account:password";
    if (/^\/api\/admin\/team(?:\/|$)/.test(path)) return "team:manage";
    if (/^\/api\/admin\/(?:security-summary|audit-logs)(?:\/|$)/.test(path)) return "security:read";

    if (/^\/api\/admin\/(?:payments|payment-methods)(?:\/|$)/.test(path) ||
        /^\/api\/admin\/orders\/[^/]+\/(?:payment-history|payment-verification)(?:\/|$)/.test(path)) {
        return verb === "GET" || verb === "HEAD" ? "payments:read" : "payments:verify";
    }
    if (/^\/api\/admin\/(?:orders|supplier-order-handoffs|inventory\/order-stock-ledger)(?:\/|$)/.test(path) ||
        /^\/api\/admin\/orders\//.test(path)) {
        if (verb === "DELETE") return "admin:full";
        return verb === "GET" || verb === "HEAD" ? "orders:read" : "orders:write";
    }
    if (/^\/api\/admin\/returns(?:\/|$)/.test(path)) {
        return verb === "GET" || verb === "HEAD" ? "returns:read" : "returns:write";
    }
    if (/^\/api\/admin\/customers(?:\/|$)/.test(path) ||
        /^\/api\/admin\/business-accounts(?:\/|$)/.test(path)) {
        return verb === "GET" || verb === "HEAD" ? "customers:read" : "customers:write";
    }
    if (/^\/api\/admin\/(?:messages|support)(?:\/|$)/.test(path)) {
        if (verb === "DELETE") return "admin:full";
        return verb === "GET" || verb === "HEAD" ? "messages:read" : "messages:reply";
    }
    if (/^\/api\/admin\/(?:products|categories|inventory)(?:\/|$)/.test(path) ||
        /^\/api\/admin\/(?:upload|products\/3d-model\/upload|products\/360-frames\/upload)$/.test(path) ||
        /^\/api\/admin\/(?:links|product-links)(?:\/|$)/.test(path)) {
        if (verb === "DELETE") return "admin:full";
        return verb === "GET" || verb === "HEAD" ? "catalog:read" : "catalog:write";
    }
    if (/^\/api\/admin\/(?:suppliers|supplier-products|marketplace-sellers|marketplace\/sellers)(?:\/|$)/.test(path)) {
        return "sellers:manage";
    }
    if (/^\/api\/admin\/(?:product-reviews|product-qa|reviews)(?:\/|$)/.test(path)) {
        return "reviews:moderate";
    }
    if (/^\/api\/admin\/(?:settings|services|banners|banner-settings|coupons|notifications|push|customer-notifications|assistant)(?:\/|$)/.test(path)) {
        return verb === "GET" || verb === "HEAD" ? "settings:read" : "settings:write";
    }
    if (/^\/api\/admin\/(?:reports|analytics)(?:\/|$)/.test(path)) {
        return verb === "GET" || verb === "HEAD" ? "reports:read" : "reports:export";
    }
    return "admin:full";
}

function canAccessAdminApi(role, method, requestPath) {
    const normalized = normalizeAdminRole(role);
    if (normalized === "super_admin") return true;
    if (!normalized) return false;
    return hasPermission(normalized, getAdminApiPermission(method, requestPath));
}

function getAdminPagePermission(fileName) {
    const page = String(fileName || "").split("/").pop().toLowerCase();
    if (["dashboard.html"].includes(page)) return "dashboard:read";
    if (["admin-team.html"].includes(page)) return "team:manage";
    if (["security-center.html", "admin-audit-demo.html", "admin-security.html"].includes(page)) return "security:read";
    if (["messages.html", "messages-pro.html", "support-management.html", "customer-support.html"].includes(page)) return "messages:read";
    if (["orders.html", "order-management.html", "order-invoice.html", "tracking-management.html",
        "delivery-management.html"].includes(page)) return "orders:read";
    if (["payments.html"].includes(page)) return "payments:read";
    if (["returns.html", "returns-management.html"].includes(page)) return "returns:read";
    if (["customers.html"].includes(page)) return "customers:read";
    if (["products.html", "product-bulk-management.html", "product-seo-manager.html",
        "categories.html", "inventory.html", "inventory-management.html", "stock-movements.html"].includes(page)) return "catalog:read";
    if (["marketplace-sellers.html", "suppliers.html", "supplier-center.html"].includes(page)) return "sellers:manage";
    if (["review-management.html", "product-reviews.html", "product-qa-admin-demo.html"].includes(page)) return "reviews:moderate";
    if (["settings.html", "assistant-management.html"].includes(page)) return "settings:read";
    if (["services.html"].includes(page)) return "settings:write";
    if (["banner-editor.html", "coupon-management.html", "notification-management.html",
        "push-notification-settings.html", "shipping-management.html"].includes(page)) return "settings:write";
    if (["analytics.html", "reports.html"].includes(page)) return "reports:read";
    return "admin:full";
}

function canAccessAdminPage(role, fileName) {
    const normalized = normalizeAdminRole(role);
    if (normalized === "super_admin") return true;
    if (!normalized) return false;
    return hasPermission(normalized, getAdminPagePermission(fileName));
}

function getAdminRoleLabel(role) {
    const normalized = normalizeAdminRole(role);
    return normalized ? (ADMIN_ROLE_LABELS[normalized] || normalized) : "Unknown";
}

function getRequestRole(req) {
    if (req && req.admin) return normalizeAdminRole(req.admin.role) || null;
    if (req && req.supplier && req.supplier.status === "active") return "seller";
    if (req && req.customer && !req.customer.is_archived) return "customer";
    return null;
}

function authIdentity(req, role) {
    return {
        id: req.admin ? req.admin.id : (req.supplier ? req.supplier.id : req.customer.id),
        role
    };
}

function requirePermission(permission) {
    if (typeof permission !== "string" || !permission.trim()) {
        throw new TypeError("A permission name is required.");
    }
    return function permissionGuard(req, res, next) {
        const role = getRequestRole(req);
        if (!role) return res.status(401).json({ success: false, message: "Please login first." });
        if (!hasPermission(role, permission)) {
            return res.status(403).json({ success: false, message: "You do not have permission to perform this action." });
        }
        req.auth = authIdentity(req, role);
        return next();
    };
}

function requireRole() {
    const allowed = new Set(Array.from(arguments).filter(value => typeof value === "string"));
    if (!allowed.size) throw new TypeError("At least one role is required.");
    return function roleGuard(req, res, next) {
        const role = getRequestRole(req);
        if (!role) return res.status(401).json({ success: false, message: "Please login first." });
        if (!allowed.has(role)) {
            return res.status(403).json({ success: false, message: "This account role cannot access this resource." });
        }
        req.auth = authIdentity(req, role);
        return next();
    };
}

module.exports = {
    ROLE_PERMISSIONS,
    ADMIN_ROLE_LABELS,
    normalizeAdminRole,
    isSuperAdmin,
    hasPermission,
    getAdminApiPermission,
    canAccessAdminApi,
    getAdminPagePermission,
    canAccessAdminPage,
    getAdminRoleLabel,
    getRequestRole,
    requirePermission,
    requireRole
};
