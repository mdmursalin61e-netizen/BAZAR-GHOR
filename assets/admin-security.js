"use strict";

/*
 BAZAR GHOR SECURITY & ACCESS CONTROL 2.0

 This module demonstrates permission rules.
 It does NOT authenticate users or secure backend APIs.
 Never trust browser-side role information for authorization.
*/

window.BazarGhorSecurity = (() => {

    const permissions = {
        dashboard_view: "View Dashboard",
        products_view: "View Products",
        products_manage: "Create and Manage Products",
        orders_view: "View Orders",
        orders_manage: "Manage Orders",
        customers_view: "View Customers",
        customers_manage: "Manage Customers",
        reports_view: "View Reports",
        coupons_manage: "Manage Coupons",
        shipping_manage: "Manage Shipping",
        support_manage: "Manage Support Tickets",
        staff_manage: "Manage Staff",
        settings_manage: "Manage Settings",
        security_manage: "Manage Security",
        audit_view: "View Audit Logs"
    };

    const defaultRoles = {
        super_admin: {
            label: "Super Admin",
            description: "Full administrative permissions",
            permissions: Object.keys(permissions)
        },

        manager: {
            label: "Manager",
            description: "Daily store and order management",
            permissions: [
                "dashboard_view",
                "products_view",
                "products_manage",
                "orders_view",
                "orders_manage",
                "customers_view",
                "reports_view",
                "coupons_manage",
                "shipping_manage",
                "support_manage",
                "audit_view"
            ]
        },

        inventory_staff: {
            label: "Inventory Staff",
            description: "Product and inventory management",
            permissions: [
                "dashboard_view",
                "products_view",
                "products_manage"
            ]
        },

        support_staff: {
            label: "Support Staff",
            description: "Customer support and order viewing",
            permissions: [
                "dashboard_view",
                "orders_view",
                "customers_view",
                "support_manage"
            ]
        },

        viewer: {
            label: "Read-only access",
            description: "View permitted dashboard information",
            permissions: [
                "dashboard_view",
                "products_view",
                "orders_view",
                "customers_view",
                "reports_view"
            ]
        }
    };

    const cloneRoles = () => JSON.parse(JSON.stringify(defaultRoles));

    const getRoles = () => cloneRoles();

    const getPermissions = () => ({ ...permissions });

    const hasPermission = (roleName, permission) => {

        const role = defaultRoles[roleName];

        if (!role || !Object.prototype.hasOwnProperty.call(permissions, permission)) {
            return false;
        }

        return role.permissions.includes(permission);
    };

    const checkAccess = (roleName, requiredPermissions = []) => {

        if (!Array.isArray(requiredPermissions)) {
            return false;
        }

        return requiredPermissions.every(permission =>
            hasPermission(roleName, permission)
        );
    };

    const getRoleSummary = () => {

        return Object.entries(defaultRoles).map(([key, role]) => ({
            key,
            label: role.label,
            description: role.description,
            permissionCount: role.permissions.length
        }));
    };

    const getSecurityPolicy = () => ({
        minimumPasswordLength: 12,
        requireHttps: true,
        secureCookies: true,
        httpOnlyCookies: true,
        sameSiteCookies: true,
        loginRateLimit: true,
        auditLogging: true,
        serverSideAuthorization: true,
        multiFactorAuthentication: "Recommended",
        sessionTimeoutMinutes: 30
    });

    return {
        getRoles,
        getPermissions,
        hasPermission,
        checkAccess,
        getRoleSummary,
        getSecurityPolicy
    };

})();