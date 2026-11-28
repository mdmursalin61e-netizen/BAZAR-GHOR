"use strict";

/*
 BAZAR GHOR ACTIVITY AUDIT ENGINE 2.0
 Demo-only activity manager.
 Browser localStorage is not a secure audit database.
*/

window.BazarGhorAudit = (() => {

    const STORAGE_KEY = "bazar_ghor_audit_demo_v2";
    const MAX_RECORDS = 500;

    const allowedActions = [
        "login",
        "logout",
        "product_created",
        "product_updated",
        "product_deleted",
        "order_created",
        "order_updated",
        "order_cancelled",
        "settings_updated",
        "admin_action"
    ];

    const read = () => {
        try {
            const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
            return Array.isArray(value) ? value : [];
        } catch {
            return [];
        }
    };

    const write = (records) => {
        localStorage.setItem(
            STORAGE_KEY,
            JSON.stringify(records.slice(0, MAX_RECORDS))
        );
    };

    const createId = () => {
        if (window.crypto && typeof window.crypto.randomUUID === "function") {
            return window.crypto.randomUUID();
        }

        return "activity-" + Date.now() + "-" + Math.random().toString(16).slice(2);
    };

    const add = ({
        actor = "Demo Admin",
        action = "admin_action",
        target = "General",
        details = ""
    } = {}) => {

        if (!allowedActions.includes(action)) {
            throw new Error("Unsupported activity action.");
        }

        const record = {
            id: createId(),
            actor: String(actor).slice(0, 80),
            action,
            target: String(target).slice(0, 120),
            details: String(details).slice(0, 500),
            timestamp: new Date().toISOString()
        };

        const records = read();
        records.unshift(record);
        write(records);

        return record;
    };

    const getAll = () => read();

    const filter = ({
        search = "",
        action = "all",
        from = "",
        to = ""
    } = {}) => {

        const term = String(search).trim().toLowerCase();

        return read().filter(record => {

            const searchable = [
                record.actor,
                record.action,
                record.target,
                record.details
            ].join(" ").toLowerCase();

            if (term && !searchable.includes(term)) {
                return false;
            }

            if (action !== "all" && record.action !== action) {
                return false;
            }

            const date = new Date(record.timestamp);

            if (Number.isNaN(date.getTime())) {
                return false;
            }

            if (from && date < new Date(from + "T00:00:00")) {
                return false;
            }

            if (to && date > new Date(to + "T23:59:59")) {
                return false;
            }

            return true;
        });
    };

    const summary = (records = read()) => {

        const counts = {};

        records.forEach(record => {
            counts[record.action] = (counts[record.action] || 0) + 1;
        });

        return {
            total: records.length,
            loginCount: counts.login || 0,
            logoutCount: counts.logout || 0,
            productChanges:
                (counts.product_created || 0) +
                (counts.product_updated || 0) +
                (counts.product_deleted || 0),
            orderChanges:
                (counts.order_created || 0) +
                (counts.order_updated || 0) +
                (counts.order_cancelled || 0),
            counts
        };
    };

    const clear = () => {
        localStorage.removeItem(STORAGE_KEY);
    };

    const escapeCSV = value => {
        const text = String(value ?? "");
        return '"' + text.replace(/"/g, '""') + '"';
    };

    const exportCSV = (records = read()) => {

        const headers = [
            "ID",
            "Actor",
            "Action",
            "Target",
            "Details",
            "Timestamp"
        ];

        const rows = records.map(record => [
            record.id,
            record.actor,
            record.action,
            record.target,
            record.details,
            record.timestamp
        ]);

        return [
            headers,
            ...rows
        ].map(row => row.map(escapeCSV).join(",")).join("\r\n");
    };

    return {
        add,
        getAll,
        filter,
        summary,
        clear,
        exportCSV
    };

})();