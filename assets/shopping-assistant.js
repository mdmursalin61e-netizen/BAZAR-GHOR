(function () {
    "use strict";

    const STATUS_URL = "/api/shopping-assistant/status";
    const CHAT_URL = "/api/shopping-assistant/chat";
    const TOKEN_KEY = "bazarGhorCustomerToken";

    function element(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    }

    function addMessage(list, text, kind) {
        const message = element("div", "bgh-assistant-message " + kind, text);
        list.appendChild(message);
        list.scrollTop = list.scrollHeight;
    }

    async function start() {
        let status;
        try {
            const response = await fetch(STATUS_URL, {
                credentials: "same-origin",
                cache: "no-store",
                headers: { "Accept": "application/json" }
            });
            if (!response.ok) return;
            status = await response.json();
        } catch {
            return;
        }
        if (!status || status.enabled !== true || !document.body) return;

        const launch = element("button", "bgh-assistant-launch", "🛍️ Shopping Help");
        launch.type = "button";
        launch.setAttribute("aria-expanded", "false");
        launch.setAttribute("aria-controls", "bgh-assistant-panel");

        const panel = element("section", "bgh-assistant-panel");
        panel.id = "bgh-assistant-panel";
        panel.hidden = true;
        panel.setAttribute("aria-label", "BAZAR GHOR Shopping Assistant");

        const header = element("div", "bgh-assistant-header");
        const title = element("div", "bgh-assistant-title", "BAZAR GHOR সহকারী");
        const subtitle = element("div", "bgh-assistant-subtitle",
            "বাস্তব পণ্য, আপনার নিজের অর্ডার ও প্রকাশিত নীতির তথ্য");
        const close = element("button", "bgh-assistant-close", "×");
        close.type = "button";
        close.setAttribute("aria-label", "Close assistant");
        header.append(title, subtitle, close);

        const messages = element("div", "bgh-assistant-messages");
        messages.setAttribute("aria-live", "polite");
        addMessage(messages,
            "আসসালামু আলাইকুম! পণ্য, বর্তমান স্টক, নিজের অর্ডার বা প্রকাশিত নীতির বিষয়ে প্রশ্ন করুন। আমি কোনো অর্ডার বা পেমেন্ট পরিবর্তন করতে পারি না।",
            "assistant");

        const form = element("form", "bgh-assistant-form");
        const input = element("textarea", "bgh-assistant-input");
        input.rows = 2;
        input.maxLength = 1000;
        input.placeholder = "আপনার প্রশ্ন লিখুন…";
        input.setAttribute("aria-label", "আপনার প্রশ্ন");
        const send = element("button", "bgh-assistant-send", "পাঠান");
        send.type = "submit";
        const orderConsent = element("label", "bgh-assistant-order-consent");
        const useMyOrders = element("input", "bgh-assistant-order-checkbox");
        useMyOrders.type = "checkbox";
        const orderConsentText = element("span", "", "আমার নিজের অর্ডারের তথ্য ব্যবহার করুন");
        orderConsent.append(useMyOrders, orderConsentText);
        const consentNote = element("small", "bgh-assistant-consent-note",
            "চালু করলে শুধু নিজের সর্বশেষ ৫টি অর্ডারের নম্বর, অবস্থা ও পণ্যের নাম/পরিমাণ ব্যবহার হবে; ফোন, ঠিকানা বা পেমেন্ট তথ্য নয়।");
        form.append(orderConsent, consentNote, input, send);

        const footer = element("div", "bgh-assistant-footer");
        const support = element("a", "", "মানুষের সহায়তা নিন");
        support.href = "/pages/customer-support.html";
        support.textContent = "মানুষের সহায়তা নিন";
        const contact = element("a", "", "Contact Us");
        contact.href = "/#contact";
        footer.append(support, contact);

        panel.append(header, messages, form, footer);
        document.body.append(launch, panel);

        function setOpen(open) {
            panel.hidden = !open;
            launch.setAttribute("aria-expanded", String(open));
            if (open) input.focus();
            else launch.focus();
        }
        launch.addEventListener("click", () => setOpen(panel.hidden));
        close.addEventListener("click", () => setOpen(false));

        form.addEventListener("submit", async event => {
            event.preventDefault();
            const question = input.value.trim();
            if (question.length < 2) {
                addMessage(messages, "কমপক্ষে ২ অক্ষরের প্রশ্ন লিখুন।", "assistant");
                return;
            }
            addMessage(messages, question, "customer");
            input.value = "";
            input.disabled = true;
            send.disabled = true;
            send.textContent = "…";
            try {
                const headers = {
                    "Content-Type": "application/json",
                    "Accept": "application/json"
                };
                try {
                    const token = localStorage.getItem(TOKEN_KEY) || "";
                    if (token) headers.Authorization = "Bearer " + token;
                } catch {}
                const response = await fetch(CHAT_URL, {
                    method: "POST",
                    credentials: "same-origin",
                    cache: "no-store",
                    headers,
                    body: JSON.stringify({ question, include_my_orders: useMyOrders.checked === true })
                });
                const data = await response.json().catch(() => ({}));
                if (!response.ok || data.success !== true) {
                    throw new Error(data.message || "সহকারী এখন উত্তর দিতে পারছে না।");
                }
                addMessage(messages, String(data.answer || ""), "assistant");
            } catch (error) {
                addMessage(messages,
                    (error && error.message) || "এখন উত্তর পাওয়া যাচ্ছে না। Contact Us ব্যবহার করুন।",
                    "assistant");
            } finally {
                input.disabled = false;
                send.disabled = false;
                send.textContent = "পাঠান";
                input.focus();
            }
        });
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", start, { once: true });
    } else {
        start();
    }
})();
