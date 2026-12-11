"use strict";

const express = require("express");
const crypto = require("node:crypto");
const bcrypt = require("bcryptjs");
const rateLimit = require("express-rate-limit");
const { normalizeEmail, isValidEmail, validatePassword } = require("../security/validation");
const { sendPasswordResetEmail, getEmailConfig } = require("../services/email");

const BCRYPT_ROUNDS = 12;

function hashResetToken(token) {
    return crypto.createHash("sha256").update(String(token)).digest("hex");
}

function createPasswordResetRouter(options = {}) {
    if (!options.sql) throw new TypeError("Password reset router requires a database client.");
    const router = express.Router();
    const sql = options.sql;
    const enabled = options.enabled === true;
    const baseUrl = String(options.baseUrl || "https://bazar-ghor.onrender.com").replace(/\/+$/, "");

    const requestLimiter = rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: 5,
        standardHeaders: "draft-8",
        legacyHeaders: false,
        message: { success: false, message: "Too many password reset requests. Please try again later." }
    });
    const confirmLimiter = rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: 10,
        standardHeaders: "draft-8",
        legacyHeaders: false,
        message: { success: false, message: "Too many attempts. Please try again later." }
    });

    router.post("/password-reset/request", requestLimiter, async (req, res) => {
        if (!enabled || !getEmailConfig().configured) {
            return res.status(503).json({ success: false, message: "Password reset is temporarily unavailable." });
        }
        const email = normalizeEmail(req.body && req.body.email);
        if (!isValidEmail(email)) return res.status(400).json({ success: false, message: "Enter a valid email address." });

        try {
            const customers = await sql`SELECT id, name, email
                FROM customers
                WHERE LOWER(TRIM(email)) = ${email}
                  AND password_hash IS NOT NULL
                  AND COALESCE(is_archived, FALSE) = FALSE
                  AND COALESCE(account_status, 'active') = 'active'
                LIMIT 1`;

            if (customers.length) {
                const customer = customers[0];
                const token = crypto.randomBytes(32).toString("base64url");
                const tokenHash = hashResetToken(token);
                await sql`WITH retired AS (
                    UPDATE password_reset_tokens
                    SET used_at = NOW()
                    WHERE customer_id = ${customer.id} AND used_at IS NULL
                    RETURNING id
                )
                INSERT INTO password_reset_tokens (customer_id, token_hash, expires_at)
                VALUES (${customer.id}, ${tokenHash}, NOW() + INTERVAL '30 minutes')`;

                const resetUrl = baseUrl + "/pages/password-reset.html?token=" + encodeURIComponent(token);
                try {
                    await sendPasswordResetEmail({ to: customer.email, customerName: customer.name, resetUrl });
                } catch (emailError) {
                    await sql`UPDATE password_reset_tokens SET used_at = NOW()
                        WHERE token_hash = ${tokenHash} AND used_at IS NULL`;
                    console.error("Password reset email delivery failed:", emailError.code || emailError.message);
                    return res.status(503).json({ success: false, message: "Password reset email could not be sent. Please try again later." });
                }
            }

            res.setHeader("Cache-Control", "no-store");
            return res.status(202).json({
                success: true,
                message: "If an account exists for this email, password reset instructions have been sent."
            });
        } catch (error) {
            console.error("Password reset request failed:", error);
            return res.status(503).json({ success: false, message: "Password reset is temporarily unavailable." });
        }
    });

    router.post("/password-reset/confirm", confirmLimiter, async (req, res) => {
        if (!enabled) return res.status(503).json({ success: false, message: "Password reset is temporarily unavailable." });
        const token = typeof (req.body && req.body.token) === "string" ? req.body.token.trim() : "";
        const password = req.body && req.body.password;
        const confirmation = req.body && req.body.confirmPassword;
        if (!/^[A-Za-z0-9_-]{40,60}$/.test(token)) {
            return res.status(400).json({ success: false, message: "This reset link is invalid or expired." });
        }
        const validation = validatePassword(password, { minLength: 10, maxBytes: 72 });
        if (!validation.valid) return res.status(400).json({ success: false, message: validation.reason });
        if (password !== confirmation) return res.status(400).json({ success: false, message: "The passwords do not match." });

        try {
            const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
            const tokenHash = hashResetToken(token);
            const updated = await sql`WITH valid_token AS MATERIALIZED (
                    SELECT id, customer_id FROM password_reset_tokens
                    WHERE token_hash = ${tokenHash}
                      AND used_at IS NULL
                      AND expires_at > NOW()
                    FOR UPDATE
                ),
                changed_customer AS (
                    UPDATE customers c
                    SET password_hash = ${passwordHash},
                        token_version = COALESCE(c.token_version, 0) + 1,
                        updated_at = NOW()
                    FROM valid_token t
                    WHERE c.id = t.customer_id
                      AND COALESCE(c.is_archived, FALSE) = FALSE
                      AND COALESCE(c.account_status, 'active') = 'active'
                    RETURNING c.id
                ),
                consumed_token AS (
                    UPDATE password_reset_tokens t
                    SET used_at = NOW()
                    FROM changed_customer c
                    WHERE t.token_hash = ${tokenHash} AND t.customer_id = c.id
                    RETURNING t.customer_id
                )
                SELECT customer_id FROM consumed_token`;

            if (!updated.length) return res.status(400).json({ success: false, message: "This reset link is invalid or expired." });
            await sql`UPDATE password_reset_tokens SET used_at = NOW()
                WHERE customer_id = ${updated[0].customer_id} AND used_at IS NULL`;
            res.setHeader("Cache-Control", "no-store");
            return res.json({ success: true, message: "Your password has been reset. Please sign in again." });
        } catch (error) {
            console.error("Password reset confirmation failed:", error);
            return res.status(503).json({ success: false, message: "Password reset is temporarily unavailable." });
        }
    });

    return router;
}

module.exports = { createPasswordResetRouter, hashResetToken };
