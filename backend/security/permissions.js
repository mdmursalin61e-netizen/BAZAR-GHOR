"use strict";
const ROLE_PERMISSIONS = Object.freeze({
  customer: Object.freeze(["profile:read","profile:write","order:create","order:read-own","review:create","wishlist:write","support:create"]),
  seller: Object.freeze(["seller:dashboard","store:write","products:write-own","orders:read-own","orders:update-own","payouts:read-own","support:reply-own"]),
  support: Object.freeze(["support:read","support:reply","orders:read-limited","returns:read-limited","customers:read-limited"]),
  admin: Object.freeze(["*"])
});
function getRequestRole(req) {
  if (req && req.admin) {
    const role = String(req.admin.role || "admin").trim().toLowerCase();
    if (role === "support") return "support";
    if (role === "admin" || role === "super_admin") return "admin";
    return null;
  }
  if (req && req.supplier && req.supplier.status === "active") return "seller";
  if (req && req.customer && !req.customer.is_archived) return "customer";
  return null;
}
function hasPermission(role, permission) {
  const values = ROLE_PERMISSIONS[role];
  return Boolean(values && (values.includes("*") || values.includes(permission)));
}
function authIdentity(req, role) {
  return {
    id: req.admin ? req.admin.id : (req.supplier ? req.supplier.id : req.customer.id),
    role
  };
}
function requirePermission(permission) {
  if (typeof permission !== "string" || !permission.trim()) throw new TypeError("A permission name is required.");
  return function permissionGuard(req, res, next) {
    const role = getRequestRole(req);
    if (!role) return res.status(401).json({ success: false, message: "Please login first." });
    if (!hasPermission(role, permission)) return res.status(403).json({ success: false, message: "You do not have permission to perform this action." });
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
    if (!allowed.has(role)) return res.status(403).json({ success: false, message: "This account role cannot access this resource." });
    req.auth = authIdentity(req, role);
    return next();
  };
}
module.exports = { ROLE_PERMISSIONS, getRequestRole, hasPermission, requirePermission, requireRole };
