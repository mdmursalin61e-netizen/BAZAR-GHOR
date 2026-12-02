"use strict";

/*
 BAZAR GHOR CUSTOMER LOYALTY ENGINE 2.0
 Demo-only loyalty points and rewards.
 No real customer or payment integration.
*/

window.BazarGhorLoyalty = (() => {

    const STORAGE_KEY = "bazar_ghor_loyalty_demo_v2";

    const POINTS_PER_100 = 1;

    const tiers = [
        { name: "Bronze", minimum: 0 },
        { name: "Silver", minimum: 1000 },
        { name: "Gold", minimum: 5000 },
        { name: "Platinum", minimum: 15000 }
    ];

    const rewards = [
        {
            id: "reward-100",
            name: "৳50 Demo Discount",
            points: 100,
            description: "Sample discount reward"
        },
        {
            id: "reward-250",
            name: "৳150 Demo Discount",
            points: 250,
            description: "Sample discount reward"
        },
        {
            id: "reward-500",
            name: "৳350 Demo Discount",
            points: 500,
            description: "Sample discount reward"
        },
        {
            id: "reward-shipping",
            name: "Free Shipping Demo",
            points: 150,
            description: "Sample shipping reward"
        }
    ];

    const demoCustomer = {
        id: "DEMO-CUSTOMER-001",
        name: "Demo Customer",
        points: 650,
        lifetimePoints: 650,
        transactions: [
            {
                id: "TX-001",
                type: "earned",
                points: 200,
                description: "Demo purchase reward",
                date: "2026-11-05T10:00:00.000Z"
            },
            {
                id: "TX-002",
                type: "earned",
                points: 300,
                description: "Demo purchase reward",
                date: "2026-11-12T10:00:00.000Z"
            },
            {
                id: "TX-003",
                type: "earned",
                points: 150,
                description: "Demo promotional bonus",
                date: "2026-11-20T10:00:00.000Z"
            }
        ]
    };

    const clone = value => JSON.parse(JSON.stringify(value));

    const read = () => {
        try {
            const saved = localStorage.getItem(STORAGE_KEY);

            if (!saved) return clone(demoCustomer);

            const parsed = JSON.parse(saved);

            if (
                !parsed ||
                typeof parsed !== "object" ||
                !Number.isFinite(parsed.points) ||
                !Array.isArray(parsed.transactions)
            ) {
                return clone(demoCustomer);
            }

            return parsed;

        } catch {
            return clone(demoCustomer);
        }
    };

    const write = customer => {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(customer));
    };

    const getTier = points => {

        const balance = Math.max(0, Number(points) || 0);

        return [...tiers]
            .reverse()
            .find(tier => balance >= tier.minimum) || tiers[0];
    };

    const getNextTier = points => {
        const balance = Math.max(0, Number(points) || 0);

        return tiers.find(tier => tier.minimum > balance) || null;
    };

    const calculatePoints = amount => {

        const value = Number(amount);

        if (!Number.isFinite(value) || value <= 0) {
            throw new Error("Enter a valid purchase amount.");
        }

        return Math.floor(value / 100) * POINTS_PER_100;
    };

    const earnPoints = (amount, description = "Demo purchase reward") => {

        const points = calculatePoints(amount);

        if (points <= 0) {
            throw new Error("This purchase does not qualify for points.");
        }

        const customer = read();

        customer.points += points;
        customer.lifetimePoints += points;

        customer.transactions.unshift({
            id: "TX-" + Date.now(),
            type: "earned",
            points,
            description: String(description).slice(0, 160),
            date: new Date().toISOString()
        });

        write(customer);

        return {
            earned: points,
            balance: customer.points,
            tier: getTier(customer.points).name
        };
    };

    const redeem = rewardId => {

        const reward = rewards.find(item => item.id === rewardId);

        if (!reward) {
            throw new Error("Reward not found.");
        }

        const customer = read();

        if (customer.points < reward.points) {
            throw new Error("Not enough points for this reward.");
        }

        customer.points -= reward.points;

        customer.transactions.unshift({
            id: "TX-" + Date.now(),
            type: "redeemed",
            points: reward.points,
            description: "Redeemed: " + reward.name,
            date: new Date().toISOString()
        });

        write(customer);

        return {
            reward: reward.name,
            balance: customer.points,
            tier: getTier(customer.points).name
        };
    };

    const getCustomer = () => clone(read());

    const getRewards = () => clone(rewards);

    const getTiers = () => clone(tiers);

    const getSummary = () => {

        const customer = read();

        const earned = customer.transactions
            .filter(item => item.type === "earned")
            .reduce((sum, item) => sum + item.points, 0);

        const redeemed = customer.transactions
            .filter(item => item.type === "redeemed")
            .reduce((sum, item) => sum + item.points, 0);

        const tier = getTier(customer.points);
        const nextTier = getNextTier(customer.points);

        return {
            points: customer.points,
            lifetimePoints: customer.lifetimePoints,
            earned,
            redeemed,
            tier: tier.name,
            nextTier: nextTier ? nextTier.name : null,
            pointsToNextTier: nextTier
                ? Math.max(0, nextTier.minimum - customer.points)
                : 0
        };
    };

    const resetDemo = () => {
        localStorage.removeItem(STORAGE_KEY);
    };

    const exportCSV = () => {

        const transactions = read().transactions;

        const escape = value =>
            '"' + String(value ?? "").replace(/"/g, '""') + '"';

        const rows = [
            ["Transaction ID", "Type", "Points", "Description", "Date"],
            ...transactions.map(item => [
                item.id,
                item.type,
                item.points,
                item.description,
                item.date
            ])
        ];

        return rows
            .map(row => row.map(escape).join(","))
            .join("\r\n");
    };

    return {
        getCustomer,
        getRewards,
        getTiers,
        getSummary,
        calculatePoints,
        earnPoints,
        redeem,
        resetDemo,
        exportCSV
    };

})();