"use strict";

const express = require("express");

function createMarketplaceSellerRouter({ sql, requireCustomer, requireAdmin, clearPublicCache = () => {} }) {
    const router = express.Router();
    const text = value => String(value == null ? "" : value).trim();
    const validId = value => /^\d+$/.test(String(value)) && Number(value) > 0;

    function createSlug(name, customerId) {
        const base = String(name || "")
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "")
            .slice(0, 120);
        return (base || "bazar-ghor-shop") + "-" + String(customerId);
    }

    router.get("/marketplace/seller/me", requireCustomer, async (req, res) => {
        try {
            const rows = await sql`
                SELECT
                    m.id, m.shop_name, m.slug, m.category, m.description,
                    m.district, m.address, m.status, m.admin_note, m.plan_code,
                    m.created_at, m.updated_at, m.supplier_id,
                    m.public_phone, m.show_public_phone, m.website_url,
                    s.status AS supplier_status,
                    c.account_type, c.business_name
                FROM marketplace_seller_profiles m
                LEFT JOIN suppliers s ON s.id = m.supplier_id
                LEFT JOIN customers c ON c.id = m.customer_id
                WHERE m.customer_id = ${req.customer.id}
                LIMIT 1
            `;
            res.setHeader("Cache-Control", "no-store");
            return res.json({ success: true, seller: rows[0] || null });
        } catch (error) {
            console.error("Marketplace seller profile error:", error);
            return res.status(500).json({ success: false, message: "Seller profile could not be loaded." });
        }
    });


    router.put("/marketplace/seller/storefront", requireCustomer, async (req, res) => {
        try {
            const body = req.body || {};
            const publicPhone = text(body.public_phone).slice(0, 30);
            const showPublicPhone = body.show_public_phone === true;
            const websiteInput = text(body.website_url);

            if (publicPhone && !/^\+?[0-9\s()\-]{7,20}$/.test(publicPhone)) {
                return res.status(400).json({ success: false, message: "সঠিক Public Store ফোন নম্বর দিন।" });
            }
            if (showPublicPhone && !publicPhone) {
                return res.status(400).json({ success: false, message: "ফোন নম্বর প্রকাশ করতে চাইলে আগে নম্বর লিখুন।" });
            }
            if (websiteInput.length > 500) {
                return res.status(400).json({ success: false, message: "ওয়েবসাইট লিংক ৫০০ অক্ষরের মধ্যে রাখুন।" });
            }

            let websiteUrl = "";
            if (websiteInput) {
                try {
                    const parsed = new URL(websiteInput);
                    if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password) {
                        throw new Error("Invalid website URL.");
                    }
                    websiteUrl = parsed.toString();
                } catch {
                    return res.status(400).json({ success: false, message: "সঠিক https:// বা http:// ওয়েবসাইট লিংক দিন।" });
                }
            }

            const sellerRows = await sql`
                SELECT m.id, m.status, s.status AS supplier_status
                FROM marketplace_seller_profiles m
                LEFT JOIN suppliers s ON s.id = m.supplier_id
                WHERE m.customer_id = ${req.customer.id}
                LIMIT 1
            `;
            if (!sellerRows.length || sellerRows[0].status !== "approved" || sellerRows[0].supplier_status !== "active") {
                return res.status(403).json({ success: false, message: "Admin অনুমোদিত সক্রিয় Seller Account প্রয়োজন।" });
            }

            const updated = await sql`
                UPDATE marketplace_seller_profiles
                SET public_phone = ${publicPhone},
                    show_public_phone = ${showPublicPhone},
                    website_url = ${websiteUrl},
                    updated_at = NOW()
                WHERE id = ${sellerRows[0].id}
                RETURNING public_phone, show_public_phone, website_url
            `;
            res.setHeader("Cache-Control", "no-store");
            return res.json({
                success: true,
                message: "Public Store-এর যোগাযোগের তথ্য সেভ হয়েছে।",
                storefront: updated[0]
            });
        } catch (error) {
            console.error("Marketplace seller storefront settings error:", error);
            return res.status(500).json({ success: false, message: "Public Store-এর তথ্য সেভ করা যায়নি।" });
        }
    });

    router.post("/marketplace/seller/apply", requireCustomer, async (req, res) => {
        try {
            const body = req.body || {};
            const shopName = text(body.shop_name);
            const category = text(body.category);
            const district = text(body.district);
            const address = text(body.address);
            const description = text(body.description);
            const adultManagerName = text(body.adult_manager_name);
            const adultManagerPhone = text(body.adult_manager_phone);
            const phone = text(req.customer.phone);
            const digits = phone.replace(/\D/g, "");
            const managerDigits = adultManagerPhone.replace(/\D/g, "");

            if (!shopName || shopName.length > 160) {
                return res.status(400).json({ success: false, message: "দোকানের সঠিক নাম লিখুন (সর্বোচ্চ ১৬০ অক্ষর)।" });
            }
            if (!category || category.length > 100) {
                return res.status(400).json({ success: false, message: "একটি পণ্যের ক্যাটাগরি নির্বাচন করুন।" });
            }
            if (!district || district.length > 100 || !address || address.length > 500) {
                return res.status(400).json({ success: false, message: "দোকানের জেলা ও ঠিকানা লিখুন।" });
            }
            if (description.length > 1500) {
                return res.status(400).json({ success: false, message: "দোকানের বিবরণ ১৫০০ অক্ষরের মধ্যে রাখুন।" });
            }
            if (digits.length < 10 || digits.length > 15) {
                return res.status(400).json({ success: false, message: "আপনার Customer Profile-এ সঠিক ফোন নম্বর যোগ করুন।" });
            }
            if (!adultManagerName || adultManagerName.length > 160 || managerDigits.length < 10 || managerDigits.length > 15) {
                return res.status(400).json({ success: false, message: "দায়িত্বশীল প্রাপ্তবয়স্ক/অভিভাবকের নাম ও সঠিক ফোন নম্বর দিন।" });
            }
            if (body.adult_manager_confirmed !== true) {
                return res.status(400).json({ success: false, message: "দোকানটি প্রাপ্তবয়স্ক ব্যক্তি বা অভিভাবক পরিচালনা করবেন—এটি নিশ্চিত করুন।" });
            }

            const existing = await sql`
                SELECT id, status
                FROM marketplace_seller_profiles
                WHERE customer_id = ${req.customer.id}
                LIMIT 1
            `;
            if (existing.length && ["approved", "suspended"].includes(existing[0].status)) {
                return res.status(409).json({
                    success: false,
                    message: existing[0].status === "approved"
                        ? "আপনার Seller Store ইতিমধ্যে চালু আছে।"
                        : "এই Seller Store বর্তমানে বন্ধ আছে। Support-এর সঙ্গে যোগাযোগ করুন।"
                });
            }

            const slug = createSlug(shopName, req.customer.id);
            const saved = await sql`
                INSERT INTO marketplace_seller_profiles (
                    customer_id, shop_name, slug, category, description,
                    district, address, contact_phone, adult_manager_confirmed,
                    adult_manager_name, adult_manager_phone, status, admin_note, plan_code
                )
                VALUES (
                    ${req.customer.id}, ${shopName}, ${slug}, ${category},
                    ${description}, ${district}, ${address}, ${phone},
                    TRUE, ${adultManagerName}, ${adultManagerPhone},
                    'pending_review', NULL, 'free'
                )
                ON CONFLICT (customer_id)
                DO UPDATE SET
                    shop_name = EXCLUDED.shop_name,
                    slug = EXCLUDED.slug,
                    category = EXCLUDED.category,
                    description = EXCLUDED.description,
                    district = EXCLUDED.district,
                    address = EXCLUDED.address,
                    contact_phone = EXCLUDED.contact_phone,
                    adult_manager_confirmed = TRUE,
                    adult_manager_name = EXCLUDED.adult_manager_name,
                    adult_manager_phone = EXCLUDED.adult_manager_phone,
                    status = 'pending_review',
                    admin_note = NULL,
                    updated_at = NOW()
                RETURNING id, shop_name, slug, status, plan_code
            `;

            // Never create or activate a supplier on customer submission.
            // The Admin approval route provisions the supplier and unlocks Seller Center.
            res.setHeader("Cache-Control", "no-store");
            return res.status(201).json({
                success: true,
                message: "আপনার Seller আবেদন জমা হয়েছে। Admin যাচাই ও অনুমোদন করলে Seller Center চালু হবে।",
                seller: saved[0]
            });
        } catch (error) {
            console.error("Marketplace seller application error:", error);
            if (error.code === "23505") {
                return res.status(409).json({ success: false, message: "এই দোকানের URL আগে থেকেই ব্যবহৃত হচ্ছে। অন্য নাম দিয়ে চেষ্টা করুন।" });
            }
            return res.status(500).json({ success: false, message: "Seller application could not be submitted." });
        }
    });

    router.get("/marketplace/sellers/:slug", async (req, res) => {
        try {
            const slug = text(req.params.slug).toLowerCase();
            const rows = await sql`
                SELECT
                    m.id, m.shop_name, m.slug, m.category, m.description,
                    m.district, m.created_at, s.id AS supplier_id,
                    CASE WHEN m.show_public_phone THEN m.public_phone ELSE NULL END AS public_phone,
                    m.website_url
                FROM marketplace_seller_profiles m
                INNER JOIN suppliers s ON s.id = m.supplier_id
                WHERE m.slug = ${slug}
                  AND m.status = 'approved'
                  AND s.status = 'active'
                LIMIT 1
            `;
            if (!rows.length) {
                return res.status(404).json({ success: false, message: "এই Seller Store পাওয়া যায়নি।" });
            }
            const seller = rows[0];
            const products = await sql`
                SELECT
                    p.id, p.name, p.description, p.price, p.image_url,
                    p.image_urls, p.category, p.stock_quantity,
                    sp.selling_price, sp.stock_available
                FROM supplier_products sp
                INNER JOIN products p ON p.id = sp.product_id
                WHERE sp.supplier_id = ${seller.supplier_id}
                  AND sp.approval_status = 'approved'
                  AND p.is_active = TRUE
                  AND COALESCE(sp.admin_approval_note, '') NOT IN (
                      'Deleted by Admin',
                      'Deleted by Supplier',
                      'Deactivated by Admin'
                  )
                ORDER BY sp.id DESC
            `;
            res.setHeader("Cache-Control", "no-store");
            return res.json({ success: true, seller, products });
        } catch (error) {
            console.error("Public marketplace store error:", error);
            return res.status(500).json({ success: false, message: "Seller Store could not be loaded." });
        }
    });

    router.get("/admin/marketplace/sellers", requireAdmin, async (req, res) => {
        try {
            const sellers = await sql`
                SELECT
                    m.id, m.customer_id, m.shop_name, m.slug, m.category,
                    m.description, m.district, m.address, m.contact_phone,
                    m.status, m.admin_note, m.plan_code, m.created_at,
                    m.adult_manager_name, m.adult_manager_phone,
                    c.name AS customer_name, c.email AS customer_email,
                    s.id AS supplier_id, s.status AS supplier_status,
                    COALESCE((
                        SELECT COUNT(*)::INTEGER
                        FROM supplier_products sp
                        WHERE sp.supplier_id = m.supplier_id
                          AND COALESCE(sp.admin_approval_note, '') NOT IN (
                              'Deleted by Admin','Deleted by Supplier','Deactivated by Admin'
                          )
                    ), 0) AS product_count
                FROM marketplace_seller_profiles m
                INNER JOIN customers c ON c.id = m.customer_id
                LEFT JOIN suppliers s ON s.id = m.supplier_id
                ORDER BY
                    CASE m.status
                        WHEN 'pending_review' THEN 0
                        WHEN 'approved' THEN 1
                        WHEN 'rejected' THEN 2
                        ELSE 3
                    END,
                    m.created_at DESC
            `;
            res.setHeader("Cache-Control", "no-store");
            return res.json({ success: true, sellers });
        } catch (error) {
            console.error("Admin marketplace seller list error:", error);
            return res.status(500).json({ success: false, message: "Marketplace seller applications could not be loaded." });
        }
    });

    router.patch("/admin/marketplace/sellers/:id/status", requireAdmin, async (req, res) => {
        try {
            if (!validId(req.params.id)) {
                return res.status(400).json({ success: false, message: "Invalid seller application ID." });
            }
            const status = text(req.body && req.body.status).toLowerCase();
            const adminNote = text(req.body && req.body.admin_note).slice(0, 1500);
            if (!["approved", "rejected", "suspended"].includes(status)) {
                return res.status(400).json({ success: false, message: "Choose approved, rejected or suspended." });
            }

            const profiles = await sql`
                SELECT * FROM marketplace_seller_profiles
                WHERE id = ${req.params.id}
                LIMIT 1
            `;
            if (!profiles.length) {
                return res.status(404).json({ success: false, message: "Seller application not found." });
            }
            const profile = profiles[0];

            if (status === "approved") {
                const suppliers = await sql`
                    INSERT INTO suppliers (
                        supplier_name, business_name, phone, whatsapp,
                        district, address, status, notes, marketplace_seller_profile_id
                    )
                    VALUES (
                        ${profile.shop_name}, ${profile.shop_name},
                        ${profile.contact_phone}, ${profile.contact_phone},
                        ${profile.district}, ${profile.address}, 'active',
                        ${"BAZAR GHOR marketplace seller profile #" + profile.id},
                        ${profile.id}
                    )
                    ON CONFLICT (marketplace_seller_profile_id)
                    WHERE marketplace_seller_profile_id IS NOT NULL
                    DO UPDATE SET
                        supplier_name = EXCLUDED.supplier_name,
                        business_name = EXCLUDED.business_name,
                        phone = EXCLUDED.phone,
                        whatsapp = EXCLUDED.whatsapp,
                        district = EXCLUDED.district,
                        address = EXCLUDED.address,
                        status = 'active',
                        updated_at = NOW()
                    RETURNING id
                `;
                if (!suppliers.length) {
                    return res.status(500).json({ success: false, message: "Seller supplier profile could not be created." });
                }
                const updated = await sql`
                    UPDATE marketplace_seller_profiles
                    SET supplier_id = ${suppliers[0].id},
                        status = 'approved',
                        admin_note = ${adminNote || null},
                        updated_at = NOW()
                    WHERE id = ${req.params.id}
                    RETURNING id, shop_name, slug, status, supplier_id
                `;
                clearPublicCache("products");
                return res.json({ success: true, message: "Seller approved. Seller Center is now enabled.", seller: updated[0] });
            }

            const updated = await sql`
                UPDATE marketplace_seller_profiles
                SET status = ${status},
                    admin_note = ${adminNote || null},
                    updated_at = NOW()
                WHERE id = ${req.params.id}
                RETURNING id, shop_name, slug, status, supplier_id
            `;
            if (updated[0] && updated[0].supplier_id) {
                await sql`
                    UPDATE suppliers
                    SET status = 'inactive', updated_at = NOW()
                    WHERE id = ${updated[0].supplier_id}
                `;
            }
            clearPublicCache("products");
            return res.json({ success: true, message: status === "rejected" ? "Seller application rejected." : "Seller store suspended.", seller: updated[0] });
        } catch (error) {
            console.error("Admin marketplace seller status error:", error);
            return res.status(500).json({ success: false, message: "Seller status could not be updated." });
        }
    });

    return router;
}

module.exports = createMarketplaceSellerRouter;
