"use strict";
function getEmailConfig(env = process.env) {
  return { apiKey: String(env.RESEND_API_KEY || "").trim(), from: String(env.RESEND_FROM_EMAIL || "").trim(),
    configured: Boolean(String(env.RESEND_API_KEY || "").trim() && String(env.RESEND_FROM_EMAIL || "").trim()) };
}
function escapeHtml(value) {
  return String(value).replace(/[&<>"]/g, character => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;" })[character]);
}
async function sendPasswordResetEmail(options = {}) {
  const config = getEmailConfig(options.env || process.env);
  if (!config.configured) { const error = new Error("Password reset email delivery is not configured."); error.code = "EMAIL_NOT_CONFIGURED"; throw error; }
  const to = String(options.to || "").trim();
  const resetUrl = String(options.resetUrl || "").trim();
  const name = String(options.customerName || "Customer").trim().slice(0,120);
  if (!to || !resetUrl) throw new TypeError("Recipient and reset URL are required.");
  const response = await fetch("https://api.resend.com/emails", {
    method:"POST",
    headers:{ Authorization:"Bearer " + config.apiKey, "Content-Type":"application/json" },
    body:JSON.stringify({ from:config.from, to:[to], subject:"Reset your BAZAR GHOR password",
      html:"<p>Hello " + escapeHtml(name) + ",</p><p>We received a request to reset your BAZAR GHOR password.</p><p><a href=\"" + escapeHtml(resetUrl) + "\">Reset password</a></p><p>This link expires in 30 minutes and can only be used once. If you did not request this, you can ignore this email.</p>" }),
    signal:AbortSignal.timeout(10000)
  });
  if (!response.ok) { const error = new Error("Email provider returned HTTP " + response.status + "."); error.code = "EMAIL_PROVIDER_ERROR"; throw error; }
  return true;
}
module.exports = { getEmailConfig, sendPasswordResetEmail };
