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
      html:"<div style=\"font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#172b43;line-height:1.6\"><div style=\"display:flex;align-items:center;gap:12px;border-bottom:1px solid #e4eaf1;padding-bottom:16px;margin-bottom:20px\"><img src=\"https://bazar-ghor.onrender.com/assets/bazar-ghor-logo.svg\" width=\"54\" height=\"54\" alt=\"BAZAR GHOR\" style=\"display:block;object-fit:contain\"><strong style=\"font-size:20px;color:#102d70\">বাজার ঘর · BAZAR GHOR</strong></div><p>Hello " + escapeHtml(name) + ",</p><p>We received a request to reset your BAZAR GHOR password.</p><p><a style=\"display:inline-block;padding:12px 18px;border-radius:8px;background:#b83b17;color:#fff;text-decoration:none;font-weight:700\" href=\"" + escapeHtml(resetUrl) + "\">Reset password</a></p><p>This link expires in 30 minutes and can only be used once. If you did not request this, you can ignore this email.</p><p style=\"margin-top:24px;border-top:1px solid #e4eaf1;padding-top:14px;color:#5b687a;font-size:12px\">BAZAR GHOR · Secure account support</p></div>" }),
    signal:AbortSignal.timeout(10000)
  });
  if (!response.ok) { const error = new Error("Email provider returned HTTP " + response.status + "."); error.code = "EMAIL_PROVIDER_ERROR"; throw error; }
  return true;
}
module.exports = { getEmailConfig, sendPasswordResetEmail };
