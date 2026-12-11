# BAZAR GHOR Shopping Assistant — Provider Setup

The storefront assistant uses an OpenAI-compatible Chat Completions endpoint. It is intentionally disabled unless all required server-side settings are present.

## Render environment variables

Add these in the BAZAR GHOR Render service environment settings. Never put the API key in Git, browser code, Admin text fields, or a public setting.

- \`SHOPPING_ASSISTANT_ENABLED=false\` — keep false until the provider is selected and tested.
- \`SHOPPING_ASSISTANT_API_KEY\` — secret provider key.
- \`SHOPPING_ASSISTANT_API_URL\` — HTTPS Chat Completions endpoint. Defaults to \`https://api.openai.com/v1/chat/completions\`.
- \`SHOPPING_ASSISTANT_MODEL\` — exact model identifier supported by the selected provider.

Only after a provider key, endpoint and model have been configured and tested should \`SHOPPING_ASSISTANT_ENABLED\` be changed to \`true\`.

## Data boundaries

- Public, active catalogue records are loaded from the current database at request time. Product price, discount and stock are supplied from the live product rows.
- Order context is NOT sent by default. Only when a signed-in customer explicitly checks “আমার নিজের অর্ডারের তথ্য ব্যবহার করুন” are that customer's latest five order summaries and up to ten item names/quantities per order passed to the provider.
- Customer name, email, phone, delivery address, payment reference, tracking number, other customers' records and credentials are not sent.
- Published FAQ, Shipping Policy and Return & Refund Policy page text is provided as context.
- The assistant is read-only. It cannot create or change an order, payment, refund, stock or customer account.
- The assistant must refer unclear or unfinished policy details to Support. It must not invent a return window, refund guarantee or delivery promise.
- Requests are rate-limited. Provider failures are shown as a generic error; provider response bodies and credentials are not returned to the browser.

## Verification before enabling

1. Configure a provider key only in Render's secret environment settings.
2. Configure the exact provider endpoint and model.
3. Test a product question against a real active product and confirm current price/stock.
4. Sign in as a test customer and verify only that account's order summary is referenced.
5. Verify a guest cannot retrieve any order information and that order context is omitted unless the signed-in customer checks the explicit consent box.
6. Ask about return eligibility and confirm the assistant directs the customer to Support because the published policy does not define all final terms.
7. Confirm rate limits and provider timeouts behave as expected.
8. Only then set \`SHOPPING_ASSISTANT_ENABLED=true\`.

The implementation is not active in production until those steps are completed. Provider credentials and a live provider test have not been supplied in this change.
