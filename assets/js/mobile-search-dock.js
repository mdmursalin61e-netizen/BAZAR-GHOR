/* BAZAR GHOR — mobile search filter dock and product modal home navigation */
(function () {
  "use strict";
  if (window.__bghMobileInteractionsV1) return;
  window.__bghMobileInteractionsV1 = true;

  const mobileQuery = window.matchMedia("(max-width: 650px)");
  const $ = (id) => document.getElementById(id);

  function initHomeSearchDock() {
    const root = $("bghMobileSearchTools");
    const toggle = $("bghSearchDockToggle");
    const panel = $("bghSearchDockPanel");
    const categories = $("bghSearchDockCategories");
    const sort = $("bghSearchDockSort");
    if (!root || !toggle || !panel || !categories || !sort) return;

    function refreshCategories() {
      const source = Array.from(document.querySelectorAll("#categoryButtons [data-category]"));
      const activeCategory = source.find((button) => button.classList.contains("active"))?.dataset.category || "All Products";
      categories.replaceChildren();

      source.forEach((sourceButton) => {
        const option = document.createElement("button");
        option.type = "button";
        option.textContent = sourceButton.dataset.category === "All Products"
          ? "সব পণ্য"
          : sourceButton.textContent.trim();
        option.dataset.category = sourceButton.dataset.category;
        option.classList.toggle("is-active", option.dataset.category === activeCategory);
        option.setAttribute("aria-pressed", option.dataset.category === activeCategory ? "true" : "false");
        categories.appendChild(option);
      });
    }

    function setOpen(open) {
      root.classList.toggle("is-open", open);
      root.setAttribute("aria-hidden", open ? "false" : "true");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      toggle.setAttribute("aria-label", open ? "ফিল্টার বন্ধ করুন" : "ফিল্টার ও সাজানোর অপশন খুলুন");
      toggle.querySelector(".bgh-arrow").textContent = open ? "⌄" : "⌃";
    }

    toggle.addEventListener("click", () => {
      refreshCategories();
      setOpen(!root.classList.contains("is-open"));
    });

    const closeButton = $("bghSearchDockClose");
    if (closeButton) closeButton.addEventListener("click", () => setOpen(false));

    categories.addEventListener("click", (event) => {
      const option = event.target.closest("[data-category]");
      if (!option) return;
      const target = Array.from(document.querySelectorAll("#categoryButtons [data-category]"))
        .find((button) => button.dataset.category === option.dataset.category);
      if (target) target.click();
      refreshCategories();
      setOpen(false);
    });

    sort.addEventListener("change", () => {
      window.BazarGhorSearchSort = sort.value;
      if (typeof window.renderProducts === "function") window.renderProducts();
    });

    document.addEventListener("click", (event) => {
      if (!root.contains(event.target)) setOpen(false);
    });

    const clearButton = $("clearSearchBtn");
    if (clearButton) {
      clearButton.addEventListener("click", () => {
        sort.value = "relevance";
        window.BazarGhorSearchSort = "relevance";
        setOpen(false);
      });
    }

    const source = $("categoryButtons");
    if (source && "MutationObserver" in window) {
      new MutationObserver(refreshCategories).observe(source, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["class"]
      });
    }

    if ("MutationObserver" in window) {
      new MutationObserver(() => {
        if (!document.body.classList.contains("search-results-mode")) setOpen(false);
      }).observe(document.body, { attributes: true, attributeFilter: ["class"] });
    }

    window.BazarGhorRefreshMobileCategories = refreshCategories;
    window.BazarGhorCloseMobileSearchDock = () => setOpen(false);
  }

  function initAdvancedSearchDrawer() {
    const layout = document.querySelector(".layout");
    const panel = layout && layout.querySelector(":scope > .panel");
    if (!panel || !$("searchButton") || $("bghMobileSearchTools")) return;

    panel.classList.add("bgh-advanced-filter-drawer");
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "bgh-mobile-filter-toggle";
    toggle.setAttribute("aria-expanded", "false");
    toggle.setAttribute("aria-controls", "bghAdvancedFilterDrawer");
    toggle.innerHTML = '<span>⚙ ফিল্টার</span><span class="bgh-arrow" aria-hidden="true">⌃</span>';
    panel.id = "bghAdvancedFilterDrawer";
    document.body.appendChild(toggle);

    function setOpen(open) {
      document.body.classList.toggle("bgh-filter-drawer-open", open);
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      toggle.querySelector(".bgh-arrow").textContent = open ? "⌄" : "⌃";
    }

    toggle.addEventListener("click", () => setOpen(!document.body.classList.contains("bgh-filter-drawer-open")));
    document.addEventListener("click", (event) => {
      if (!panel.contains(event.target) && !toggle.contains(event.target)) setOpen(false);
    });
    const searchButton = $("searchButton");
    searchButton.addEventListener("click", () => setOpen(false));
    const clearButton = $("clearFilters");
    if (clearButton) clearButton.addEventListener("click", () => setOpen(false));
  }

  function initProductNavigation() {
    const modal = $("productModal");
    const dock = $("bghProductMobileNav");
    const back = $("bghProductBack");
    const home = $("bghProductHome");
    if (!modal || !dock || !back || !home) return;

    function sync() {
      const isOpen = modal.classList.contains("open") && mobileQuery.matches;
      dock.hidden = !isOpen;
      document.body.classList.toggle("bgh-product-detail-open", isOpen);
      if (isOpen && window.BazarGhorCloseMobileSearchDock) window.BazarGhorCloseMobileSearchDock();
    }

    if ("MutationObserver" in window) {
      new MutationObserver(sync).observe(modal, { attributes: true, attributeFilter: ["class"] });
    }
    sync();

    back.addEventListener("click", () => {
      const close = $("closeProductModal");
      if (close) close.click();
      else modal.classList.remove("open");
    });

    home.addEventListener("click", () => {
      const close = $("closeProductModal");
      if (close) close.click();
      window.BazarGhorSearchSort = "relevance";
      const clearSearch = $("clearSearchBtn");
      if (clearSearch) clearSearch.click();
      if (window.BazarGhorRefreshMobileCategories) window.BazarGhorRefreshMobileCategories();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  function init() {
    if (!mobileQuery.matches) return;
    initHomeSearchDock();
    initAdvancedSearchDrawer();
    initProductNavigation();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }

  if (mobileQuery.addEventListener) {
    mobileQuery.addEventListener("change", () => {
      const dock = $("bghProductMobileNav");
      if (dock) dock.hidden = !(mobileQuery.matches && $("productModal")?.classList.contains("open"));
    });
  }
})();
