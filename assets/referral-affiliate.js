"use strict";

/*
 BAZAR GHOR REFERRAL ENGINE 2.0
 DEMO ONLY.
 Browser data is not verified referral attribution.
*/

window.BazarGhorReferral = (() => {

    const STORAGE_KEY = "bazar_ghor_referral_demo_v2";

    const COMMISSION_RATE = 5;

    const demoProfile = {
        affiliateId: "AFF-DEMO-001",
        name: "Demo Affiliate",
        referralCode: "BAZAR-DEMO25",
        createdAt: "2026-11-01T10:00:00.000Z",
        referrals: [
            {
                id: "REF-1001",
                customer: "Demo Customer A",
                orderAmount: 2500,
                commission: 125,
                status: "approved",
                date: "2026-11-05T10:00:00.000Z"
            },
            {
                id: "REF-1002",
                customer: "Demo Customer B",
                orderAmount: 1800,
                commission: 90,
                status: "pending",
                date: "2026-11-12T10:00:00.000Z"
            },
            {
                id: "REF-1003",
                customer: "Demo Customer C",
                orderAmount: 3200,
                commission: 160,
                status: "approved",
                date: "2026-11-18T10:00:00.000Z"
            }
        ]
    };

    const clone = value => JSON.parse(JSON.stringify(value));

    const read = () => {

        try {
            const saved = localStorage.getItem(STORAGE_KEY);

            if (!saved) return clone(demoProfile);

            const data = JSON.parse(saved);

            if (
                !data ||
                !Array.isArray(data.referrals) ||
                typeof data.referralCode !== "string"
            ) {
                return clone(demoProfile);
            }

            return data;

        } catch {
            return clone(demoProfile);
        }
    };

    const write = data => {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    };

    const calculateCommission = amount => {

        const value = Number(amount);

        if (!Number.isFinite(value) || value <= 0) {
            throw new Error("Enter a valid order amount.");
        }

        return Math.round(value * COMMISSION_RATE) / 100;
    };

    const generateCode = name => {

        const prefix = String(name || "BAZAR")
            .toUpperCase()
            .replace(/[^A-Z0-9]/g, "")
            .slice(0, 8) || "BAZAR";

        const suffix = Math.random()
            .toString(36)
            .slice(2, 7)
            .toUpperCase();

        return prefix + "-" + suffix;
    };

    const getProfile = () => clone(read());

    const getReferrals = () => clone(read().referrals);

    const addDemoReferral = ({
        customer,
        orderAmount,
        status = "pending"
    }) => {

        const name = String(customer || "").trim();

        if (!name || name.length > 80) {
            throw new Error("Enter a valid demo customer name.");
        }

        if (!["pending", "approved", "rejected"].includes(status)) {
            throw new Error("Invalid referral status.");
        }

        const amount = Number(orderAmount);
        const commission = calculateCommission(amount);

        const data = read();

        const record = {
            id: "REF-" + Date.now(),
            customer: name,
            orderAmount: amount,
            commission,
            status,
            date: new Date().toISOString()
        };

        data.referrals.unshift(record);
        write(data);

        return clone(record);
    };

    const updateStatus = (id, status) => {

        if (!["pending", "approved", "rejected"].includes(status)) {
            throw new Error("Invalid status.");
        }

        const data = read();
        const record = data.referrals.find(item => item.id === id);

        if (!record) {
            throw new Error("Referral record not found.");
        }

        record.status = status;
        write(data);

        return clone(record);
    };

    const updateProfile = name => {

        const cleanName = String(name || "").trim();

        if (!cleanName || cleanName.length > 80) {
            throw new Error("Enter a valid affiliate name.");
        }

        const data = read();
        data.name = cleanName;
        write(data);

        return clone(data);
    };

    const regenerateCode = () => {

        const data = read();
        data.referralCode = generateCode(data.name);
        write(data);

        return data.referralCode;
    };

    const getSummary = () => {

        const referrals = read().referrals;

        const approved = referrals.filter(
            item => item.status === "approved"
        );

        const pending = referrals.filter(
            item => item.status === "pending"
        );

        const rejected = referrals.filter(
            item => item.status === "rejected"
        );

        const sum = items => items.reduce(
            (total, item) => total + Number(item.commission || 0),
            0
        );

        return {
            totalReferrals: referrals.length,
            approvedCount: approved.length,
            pendingCount: pending.length,
            rejectedCount: rejected.length,
            totalSales: approved.reduce(
                (total, item) => total + Number(item.orderAmount || 0),
                0
            ),
            approvedCommission: sum(approved),
            pendingCommission: sum(pending),
            rejectedCommission: sum(rejected)
        };
    };

    const resetDemo = () => {
        localStorage.removeItem(STORAGE_KEY);
    };

    const exportCSV = () => {

        const rows = [
            ["Referral ID", "Customer", "Order Amount", "Commission", "Status", "Date"],
            ...read().referrals.map(item => [
                item.id,
                item.customer,
                item.orderAmount,
                item.commission,
                item.status,
                item.date
            ])
        ];

        const escape = value =>
            '"' + String(value ?? "").replace(/"/g, '""') + '"';

        return rows
            .map(row => row.map(escape).join(","))
            .join("\r\n");
    };

    return {
        getProfile,
        getReferrals,
        getSummary,
        calculateCommission,
        addDemoReferral,
        updateStatus,
        updateProfile,
        regenerateCode,
        resetDemo,
        exportCSV,
        commissionRate: COMMISSION_RATE
    };

})();