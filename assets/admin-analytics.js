"use strict";

/*
 BAZAR GHOR ADMIN ANALYTICS ENGINE 2.0
 Demo analytics calculations.
 No live database connection.
*/

window.BazarGhorAnalytics = (() => {

    const safeNumber = (value) => {
        const number = Number(value);
        return Number.isFinite(number) ? number : 0;
    };

    const formatCurrency = (value) => {
        return new Intl.NumberFormat("en-BD", {
            style: "currency",
            currency: "BDT",
            maximumFractionDigits: 0
        }).format(safeNumber(value));
    };

    const summarizeOrders = (orders = []) => {

        const validOrders = Array.isArray(orders) ? orders : [];

        const totalOrders = validOrders.length;

        const revenue = validOrders.reduce((total, order) => {
            const status = String(order.status || "").toLowerCase();

            if (["cancelled", "canceled", "refunded"].includes(status)) {
                return total;
            }

            return total + Math.max(0, safeNumber(order.total));
        }, 0);

        const averageOrderValue = totalOrders
            ? revenue / totalOrders
            : 0;

        const statusCounts = {};

        validOrders.forEach(order => {
            const status = String(order.status || "pending").toLowerCase();

            statusCounts[status] = (statusCounts[status] || 0) + 1;
        });

        return {
            totalOrders,
            revenue,
            averageOrderValue,
            statusCounts
        };
    };

    const summarizeProducts = (products = []) => {

        const validProducts = Array.isArray(products) ? products : [];

        const lowStock = validProducts.filter(product => {
            return safeNumber(product.stock) <= 5;
        });

        const outOfStock = validProducts.filter(product => {
            return safeNumber(product.stock) <= 0;
        });

        return {
            totalProducts: validProducts.length,
            lowStockCount: lowStock.length,
            outOfStockCount: outOfStock.length,
            lowStockProducts: lowStock
        };
    };

    const monthlySales = (orders = []) => {

        const months = Array.from({ length: 12 }, (_, index) => ({
            month: new Date(2026, index, 1).toLocaleString("en", {
                month: "short"
            }),
            revenue: 0
        }));

        orders.forEach(order => {

            const status = String(order.status || "").toLowerCase();

            if (["cancelled", "canceled", "refunded"].includes(status)) {
                return;
            }

            const date = new Date(order.date);

            if (Number.isNaN(date.getTime()) || date.getFullYear() !== 2026) {
                return;
            }

            months[date.getMonth()].revenue += Math.max(
                0,
                safeNumber(order.total)
            );
        });

        return months;
    };

    const topProducts = (orders = []) => {

        const totals = {};

        orders.forEach(order => {

            const status = String(order.status || "").toLowerCase();

            if (["cancelled", "canceled", "refunded"].includes(status)) {
                return;
            }

            (Array.isArray(order.items) ? order.items : []).forEach(item => {

                const name = String(item.name || "Unknown Product");
                const quantity = Math.max(0, safeNumber(item.quantity));

                totals[name] = (totals[name] || 0) + quantity;
            });
        });

        return Object.entries(totals)
            .map(([name, quantity]) => ({ name, quantity }))
            .sort((a, b) => b.quantity - a.quantity)
            .slice(0, 5);
    };

    const filterOrders = (orders, from, to) => {

        return orders.filter(order => {

            const date = new Date(order.date);

            if (Number.isNaN(date.getTime())) {
                return false;
            }

            const start = from ? new Date(from + "T00:00:00") : null;
            const end = to ? new Date(to + "T23:59:59") : null;

            if (start && date < start) return false;
            if (end && date > end) return false;

            return true;
        });
    };

    return {
        formatCurrency,
        summarizeOrders,
        summarizeProducts,
        monthlySales,
        topProducts,
        filterOrders
    };

})();