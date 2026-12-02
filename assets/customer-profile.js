"use strict";

/*
 * BAZAR GHOR CUSTOMER PROFILE MODULE
 *
 * Frontend demonstration only.
 * No real customer information is transmitted or persisted.
 */

window.BazarGhorCustomerProfile = (() => {

    const demoProfile = {
        name: "Demo Customer",
        email: "customer@example.com",
        phone: "01XXXXXXXXX",
        memberSince: "November 2026",
        addresses: [
            {
                id: "address-1",
                label: "Home",
                address: "Demo Address, Bangladesh"
            }
        ],
        orders: [
            {
                id: "BG-DEMO-1001",
                date: "2026-11-20",
                total: 1800,
                status: "Delivered"
            },
            {
                id: "BG-DEMO-1002",
                date: "2026-11-24",
                total: 950,
                status: "Processing"
            }
        ]
    };

    let profile = structuredClone(demoProfile);

    function getProfile() {
        return structuredClone(profile);
    }

    function updateProfile(data) {
        const name = String(data.name || "").trim();
        const email = String(data.email || "").trim();
        const phone = String(data.phone || "").trim();

        if (!name || name.length > 100) {
            throw new Error("Enter a valid customer name.");
        }

        if (
            !email ||
            email.length > 150 ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        ) {
            throw new Error("Enter a valid email address.");
        }

        if (!phone || phone.length > 20) {
            throw new Error("Enter a valid phone number.");
        }

        profile = {
            ...profile,
            name,
            email,
            phone
        };

        return getProfile();
    }

    function addAddress(label, address) {
        label = String(label || "").trim();
        address = String(address || "").trim();

        if (!label || !address) {
            throw new Error("Address label and address are required.");
        }

        if (label.length > 40 || address.length > 500) {
            throw new Error("Address information is too long.");
        }

        const item = {
            id: "demo-address-" + (profile.addresses.length + 1),
            label,
            address
        };

        profile.addresses.push(item);

        return getProfile();
    }

    function removeAddress(id) {
        profile.addresses = profile.addresses.filter(
            item => item.id !== String(id)
        );

        return getProfile();
    }

    function getOrders() {
        return structuredClone(profile.orders);
    }

    function getSummary() {
        const orders = profile.orders;

        return {
            totalOrders: orders.length,
            deliveredOrders: orders.filter(
                order => order.status === "Delivered"
            ).length,
            pendingOrders: orders.filter(
                order => order.status === "Processing"
            ).length,
            totalSpent: orders.reduce(
                (total, order) => total + Number(order.total),
                0
            )
        };
    }

    function resetDemo() {
        profile = structuredClone(demoProfile);
        return getProfile();
    }

    return Object.freeze({
        getProfile,
        updateProfile,
        addAddress,
        removeAddress,
        getOrders,
        getSummary,
        resetDemo
    });

})();