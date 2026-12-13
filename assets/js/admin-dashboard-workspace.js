"use strict";
(() => {
    const $ = id => document.getElementById(id);
    const money = value => "৳" + Number(value || 0).toLocaleString("en-BD", { maximumFractionDigits: 2 });
    const dateDhaka = date => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(date);
    const shiftDate = (value, days) => {
        const date = new Date(value + "T12:00:00+06:00");
        date.setDate(date.getDate() + days);
        return dateDhaka(date);
    };
    async function api(url, options = {}) {
        const response = await fetch(url, {
            method: options.method || "GET",
            credentials: "include",
            cache: "no-store",
            headers: { "Accept": "application/json", ...(options.headers || {}) }
        });
        const data = await response.json().catch(() => ({}));
        if (response.status === 401) {
            window.location.replace("/pages/admin.html");
            throw new Error("Admin session expired.");
        }
        if (!response.ok || data.success !== true) throw new Error(data.message || "Request failed.");
        return data;
    }
    function mountRangePanel() {
        if ($("dateRangeOverview")) return;
        const anchor = document.querySelector(".cards-secondary");
        if (!anchor) return;
        const panel = document.createElement("section");
        panel.id = "dateRangeOverview";
        panel.className = "admin-overview-panel";
        panel.innerHTML = `
          <div class="admin-overview-head"><div><h2>তারিখভিত্তিক ব্যবসার রিপোর্ট</h2><p id="overviewRangeLabel">ডেটাবেস থেকে রিপোর্ট লোড হচ্ছে…</p></div><button type="button" id="downloadOverviewCsv">CSV Export</button></div>
          <div class="admin-range-controls">
            <button type="button" data-range="today" class="active">আজ</button>
            <button type="button" data-range="7">৭ দিন</button>
            <button type="button" data-range="30">৩০ দিন</button>
            <button type="button" data-range="custom">নিজস্ব তারিখ</button>
            <input type="date" id="overviewFrom" aria-label="শুরুর তারিখ" hidden>
            <input type="date" id="overviewTo" aria-label="শেষের তারিখ" hidden>
            <button type="button" id="applyOverviewRange" hidden>রিপোর্ট দেখুন</button>
          </div>
          <div class="admin-overview-grid">
            <article><small>অর্ডার</small><strong id="ovOrders">—</strong></article>
            <article><small>বিক্রি</small><strong id="ovSales">—</strong></article>
            <article><small>Pending Orders</small><strong id="ovPendingOrders">—</strong></article>
            <article><small>Pending Payments</small><strong id="ovPendingPayments">—</strong></article>
            <article><small>নতুন কাস্টমার</small><strong id="ovNewCustomers">—</strong></article>
            <article><small>Active Products</small><strong id="ovActiveProducts">—</strong></article>
            <article><small>Low Stock</small><strong id="ovLowStock">—</strong></article>
            <article><small>Open Returns</small><strong id="ovReturns">—</strong></article>
            <article><small>Open Messages</small><strong id="ovMessages">—</strong></article>
            <article><small>Delivered Orders</small><strong id="ovDelivered">—</strong></article>
          </div>
          <div class="admin-overview-columns">
            <article class="admin-overview-card"><h3>দৈনিক বিক্রির চার্ট</h3><div id="overviewChart" class="admin-chart" role="img" aria-label="দৈনিক বিক্রির বার চার্ট">ডেটা লোড হচ্ছে…</div></article>
            <article class="admin-overview-card"><h3>সেরা বিক্রিত পণ্য</h3><div id="overviewBestSellers">ডেটা লোড হচ্ছে…</div></article>
          </div>
          <article class="admin-overview-card admin-recent-orders"><h3>সাম্প্রতিক অর্ডার</h3><div class="admin-table-wrap"><table><thead><tr><th>অর্ডার</th><th>কাস্টমার</th><th>পরিমাণ</th><th>অবস্থা</th><th>তারিখ</th></tr></thead><tbody id="overviewRecentOrders"><tr><td colspan="5">ডেটা লোড হচ্ছে…</td></tr></tbody></table></div></article>
          <p id="overviewError" role="status" aria-live="polite"></p>`;
        anchor.insertAdjacentElement("afterend", panel);
    }
    function applyRoleNavigation(role) {
        const visible = {
            super_admin: ["dashboard","products","inventory","orders","delivery-management","payments","order-management","customers","review-management","services","messages","security-center","categories","banner-editor","settings","assistant-management","admin-team","design-system","color-health","launch-checklist","seller-policy"],
            manager: ["dashboard","products","inventory","orders","delivery-management","payments","order-management","customers","review-management","services","messages","categories","banner-editor","settings","assistant-management"],
            order_staff: ["dashboard","orders","delivery-management","payments","order-management","customers"],
            support_agent: ["messages"]
        }[role] || ["dashboard"];
        document.querySelectorAll(".menu a").forEach(link => {
            const page = (link.getAttribute("href") || "").split("/").pop().replace(".html", "");
            link.hidden = !visible.includes(page);
        });
        if ($("adminTeamLink")) $("adminTeamLink").hidden = role !== "super_admin";
    }
    let currentOverview = null;
    function renderChart(rows) {
        const chart = $("overviewChart");
        chart.replaceChildren();
        if (!Array.isArray(rows) || !rows.length) {
            chart.textContent = "এই সময়সীমায় বিক্রির কোনো রেকর্ড নেই।";
            return;
        }
        const max = Math.max(1, ...rows.map(item => Number(item.sales) || 0));
        rows.slice(-21).forEach(item => {
            const column = document.createElement("div");
            column.className = "admin-chart-column";
            const bar = document.createElement("div");
            bar.className = "admin-chart-bar";
            bar.style.height = Math.max(2, (Number(item.sales) || 0) / max * 145) + "px";
            bar.title = item.date + " · " + money(item.sales);
            const label = document.createElement("small");
            label.textContent = String(item.date).slice(5);
            column.append(bar, label);
            chart.append(column);
        });
    }
    function renderOverview(data) {
        currentOverview = data;
        $("overviewRangeLabel").textContent = data.range.from + " → " + data.range.to + " · database report";
        const values = {
            ovOrders: data.orders, ovSales: money(data.sales), ovPendingOrders: data.pendingOrders,
            ovPendingPayments: data.pendingPayments, ovNewCustomers: data.newCustomers,
            ovActiveProducts: data.activeProducts, ovLowStock: data.lowStockProducts,
            ovReturns: data.returnsOpen, ovMessages: data.openMessages, ovDelivered: data.deliveredOrders
        };
        Object.entries(values).forEach(([id, value]) => { $(id).textContent = value ?? 0; });
        renderChart(data.dailySales);
        const best = $("overviewBestSellers");
        best.replaceChildren();
        if (!data.bestSellers?.length) best.textContent = "এই সময়সীমায় বিক্রির তথ্য নেই।";
        else data.bestSellers.forEach((item, index) => {
            const line = document.createElement("p");
            line.textContent = (index + 1) + ". " + item.product_name + " · " + item.quantity_sold + "টি · " + money(item.sales_amount);
            best.append(line);
        });
        const tbody = $("overviewRecentOrders");
        tbody.replaceChildren();
        if (!data.recentOrders?.length) {
            const row = document.createElement("tr");
            const cell = document.createElement("td");
            cell.colSpan = 5; cell.textContent = "এই সময়সীমায় কোনো অর্ডার নেই।";
            row.append(cell); tbody.append(row);
        } else data.recentOrders.forEach(order => {
            const row = document.createElement("tr");
            const cells = [
                ["অর্ডার", order.order_number || ("#" + order.id)],
                ["কাস্টমার", order.customer_name || order.customer_phone || "—"],
                ["পরিমাণ", money(order.total_amount)],
                ["অবস্থা", (order.status || "—") + " · " + (order.payment_status || "—")],
                ["তারিখ", order.created_at ? new Date(order.created_at).toLocaleDateString("bn-BD") : "—"]
            ];
            cells.forEach(([label, value]) => {
                const cell = document.createElement("td");
                cell.dataset.label = label; cell.textContent = value; row.append(cell);
            });
            tbody.append(row);
        });
    }
    async function loadOverview(from, to) {
        $("overviewError").textContent = "রিপোর্ট লোড হচ্ছে…";
        try {
            const query = new URLSearchParams({ from, to });
            const result = await api("/api/admin/dashboard-overview?" + query.toString());
            renderOverview(result.overview);
            $("overviewError").textContent = "";
        } catch (error) {
            $("overviewError").textContent = error.message;
            ["ovOrders","ovSales","ovPendingOrders","ovPendingPayments","ovNewCustomers","ovActiveProducts","ovLowStock","ovReturns","ovMessages","ovDelivered"].forEach(id => $(id).textContent = "—");
        }
    }
    function setRange(range) {
        document.querySelectorAll("[data-range]").forEach(button => button.classList.toggle("active", button.dataset.range === range));
        const custom = range === "custom";
        $("overviewFrom").hidden = !custom;
        $("overviewTo").hidden = !custom;
        $("applyOverviewRange").hidden = !custom;
        if (custom) {
            const today = dateDhaka(new Date());
            $("overviewFrom").value = $("overviewFrom").value || today;
            $("overviewTo").value = $("overviewTo").value || today;
            return;
        }
        const to = dateDhaka(new Date());
        const days = range === "today" ? 0 : Number(range) - 1;
        const from = shiftDate(to, -days);
        $("overviewFrom").value = from;
        $("overviewTo").value = to;
        loadOverview(from, to);
    }
    function exportCsv() {
        if (!currentOverview) { $("overviewError").textContent = "রিপোর্ট লোড হওয়ার পর Export করুন।"; return; }
        const rows = [["Date","Orders","Sales"], ...(currentOverview.dailySales || []).map(item => [item.date,item.orders,item.sales])];
        const csv = rows.map(row => row.map(value => '"' + String(value ?? "").replace(/"/g, '""') + '"').join(",")).join("\r\n");
        const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = "bazar-ghor-dashboard-" + currentOverview.range.from + "-to-" + currentOverview.range.to + ".csv";
        link.click();
        URL.revokeObjectURL(url);
    }
    async function loadDashboardWorkspace() {
        const status = $("dashboardStatus");
        try {
            const adminData = await api("/api/admin/me");
            const admin = adminData.admin;
            $("adminName").textContent = (admin.name || admin.email) + " · " + (admin.roleLabel || admin.role);
            applyRoleNavigation(admin.role);
            const statsData = await api("/api/admin/dashboard-stats");
            const stats = statsData.statistics || {};
            $("totalProducts").textContent = stats.totalProducts ?? 0;
            $("totalOrders").textContent = stats.totalOrders ?? 0;
            $("totalCustomers").textContent = stats.totalCustomers ?? 0;
            $("totalMessages").textContent = stats.totalMessages ?? 0;
            $("totalBusinessAccounts").textContent = stats.totalBusinessAccounts ?? 0;
            status.textContent = "ডেটাবেসের Admin dashboard সংযুক্ত।";
            status.className = "success";
            setRange("today");
        } catch (error) {
            status.textContent = "Error: " + error.message;
            status.className = "error";
        }
    }
    function mountMobileDrawer() {
        const topbar = document.querySelector(".topbar");
        const sidebar = document.querySelector(".sidebar");
        if (!topbar || !sidebar) return;
        const button = document.createElement("button");
        button.type = "button";
        button.className = "admin-mobile-menu";
        button.textContent = "☰";
        button.setAttribute("aria-label", "অ্যাডমিন মেনু খুলুন");
        button.setAttribute("aria-expanded", "false");
        topbar.prepend(button);
        const backdrop = document.createElement("div");
        backdrop.className = "admin-menu-backdrop";
        document.body.append(backdrop);
        const close = () => {
            sidebar.classList.remove("drawer-open");
            backdrop.classList.remove("visible");
            button.setAttribute("aria-expanded", "false");
        };
        button.addEventListener("click", () => {
            const open = !sidebar.classList.contains("drawer-open");
            sidebar.classList.toggle("drawer-open", open);
            backdrop.classList.toggle("visible", open);
            button.setAttribute("aria-expanded", String(open));
        });
        backdrop.addEventListener("click", close);
        sidebar.querySelectorAll("a").forEach(link => link.addEventListener("click", close));
    }
    function bindRangeControls() {
        document.querySelectorAll("[data-range]").forEach(button => button.addEventListener("click", () => setRange(button.dataset.range)));
        $("applyOverviewRange").addEventListener("click", () => {
            const from = $("overviewFrom").value;
            const to = $("overviewTo").value;
            if (!from || !to || from > to) {
                $("overviewError").textContent = "সঠিক শুরুর ও শেষের তারিখ দিন।";
                return;
            }
            loadOverview(from, to);
        });
        $("downloadOverviewCsv").addEventListener("click", exportCsv);
    }
    async function logout() {
        try {
            await api("/api/admin/logout", { method: "POST" });
            window.location.replace("/pages/admin.html");
        } catch (error) {
            alert(error.message || "Logout failed.");
        }
    }
    function init() {
        mountRangePanel();
        mountMobileDrawer();
        bindRangeControls();
        $("logoutBtn")?.addEventListener("click", logout);
        loadDashboardWorkspace();
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
    else init();
})();