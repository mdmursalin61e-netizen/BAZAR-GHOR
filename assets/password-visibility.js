/* BAZAR GHOR shared password visibility control */
(function () {
  "use strict";

  const eyeIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"></path><circle cx="12" cy="12" r="3"></circle></svg>';
  const eyeOffIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18"></path><path d="M10.6 10.6a2 2 0 0 0 2.8 2.8"></path><path d="M9.9 5.2A10.8 10.8 0 0 1 12 5c6.5 0 10 7 10 7a15.8 15.8 0 0 1-3.1 3.9"></path><path d="M6.2 6.2C3.5 8 2 12 2 12s3.5 7 10 7c1.4 0 2.7-.3 3.8-.8"></path></svg>';

  function decoratePasswordInput(input) {
    if (input.dataset.bghPasswordToggle === "ready" || !input.parentNode) return;
    const wrapper = document.createElement("span");
    wrapper.className = "bgh-password-field";
    input.parentNode.insertBefore(wrapper, input);
    wrapper.appendChild(input);

    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "bgh-password-toggle";
    toggle.innerHTML = eyeIcon;
    toggle.setAttribute("aria-label", "পাসওয়ার্ড দেখুন");
    toggle.setAttribute("aria-pressed", "false");
    toggle.title = "পাসওয়ার্ড দেখুন";
    if (input.id) toggle.setAttribute("aria-controls", input.id);

    function setVisibility(show) {
      input.type = show ? "text" : "password";
      toggle.innerHTML = show ? eyeOffIcon : eyeIcon;
      toggle.setAttribute("aria-label", show ? "পাসওয়ার্ড লুকান" : "পাসওয়ার্ড দেখুন");
      toggle.setAttribute("aria-pressed", String(show));
      toggle.title = show ? "পাসওয়ার্ড লুকান" : "পাসওয়ার্ড দেখুন";
    }

    toggle.addEventListener("click", function () {
      setVisibility(input.type === "password");
      input.focus({ preventScroll: true });
    });
    if (input.form) {
      input.form.addEventListener("reset", function () {
        window.setTimeout(function () { setVisibility(false); }, 0);
      });
    }
    wrapper.appendChild(toggle);
    input.dataset.bghPasswordToggle = "ready";
  }

  function scan(root) {
    if (root.matches && root.matches('input[type="password"]')) decoratePasswordInput(root);
    if (root.querySelectorAll) root.querySelectorAll('input[type="password"]').forEach(decoratePasswordInput);
  }

  function initialize() {
    const style = document.createElement("style");
    style.id = "bgh-password-visibility-style";
    style.textContent =
      ".bgh-password-field{position:relative!important;display:flex!important;align-items:center!important;width:100%!important;min-width:0!important}" +
      ".bgh-password-field>input{flex:1 1 auto!important;min-width:0!important;width:100%!important;box-sizing:border-box!important;padding-right:49px!important}" +
      ".bgh-password-toggle{position:absolute!important;right:6px!important;top:50%!important;transform:translateY(-50%)!important;z-index:5!important;display:inline-flex!important;align-items:center!important;justify-content:center!important;width:36px!important;min-width:36px!important;height:36px!important;min-height:36px!important;margin:0!important;padding:0!important;border:0!important;border-radius:8px!important;background:transparent!important;color:#536b84!important;box-shadow:none!important;cursor:pointer!important;touch-action:manipulation}" +
      ".bgh-password-toggle:hover{background:#edf3f8!important;color:#175b95!important}" +
      ".bgh-password-toggle:focus-visible{outline:2px solid #2872b9!important;outline-offset:1px!important}" +
      ".bgh-password-toggle svg{display:block!important;width:20px!important;height:20px!important;pointer-events:none}";
    document.head.appendChild(style);
    scan(document);
    if (window.MutationObserver && document.body) {
      const observer = new MutationObserver(function (records) {
        records.forEach(function (record) {
          record.addedNodes.forEach(function (node) {
            if (node.nodeType === 1) scan(node);
          });
        });
      });
      observer.observe(document.body, { childList: true, subtree: true });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialize, { once: true });
  } else {
    initialize();
  }
})();
