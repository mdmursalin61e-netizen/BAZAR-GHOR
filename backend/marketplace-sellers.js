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

    const ADMIN_BUSINESS_BLOCK_NOTE = "BUSINESS_ACCOUNT_REMOVED_BY_ADMIN";
    const OWNER_ACCOUNT_SWITCH_NOTE = "ACCOUNT_TYPE_CHANGED_TO_CUSTOMER_BY_OWNER";
    async function activateBusinessStore(customerId, business) {
        const shopName = text(business.name);
        const slug = createSlug(shopName, customerId);
        const contactPhone = text(business.contactPhone);
        const managerName = text(business.managerName);
        const managerPhone = text(business.managerPhone);
        const notes = "BAZAR GHOR Business Account auto-activated for customer #" + String(customerId);

        const [profiles, suppliers, linked, accounts] = await sql.transaction([
            sql`
                INSERT INTO marketplace_seller_profiles (
                    customer_id, shop_name, slug, category, description,
                    district, address, contact_phone, adult_manager_confirmed,
                    adult_manager_name, adult_manager_phone, status, admin_note, plan_code
                )
                VALUES (
                    ${customerId}, ${shopName}, ${slug}, ${business.category},
                    ${business.description || null}, ${business.district},
                    ${business.address}, ${contactPhone}, TRUE, ${managerName},
                    ${managerPhone}, 'approved', NULL, 'free'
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
                    status = 'approved',
                    admin_note = NULL,
                    updated_at = NOW()
                RETURNING id
            `,
            sql`
                INSERT INTO suppliers (
                    supplier_name, business_name, phone, whatsapp,
                    district, address, status, notes, marketplace_seller_profile_id
                )
                SELECT
                    m.shop_name, m.shop_name, m.contact_phone, m.contact_phone,
                    m.district, m.address, 'active', ${notes}, m.id
                FROM marketplace_seller_profiles m
                WHERE m.customer_id = ${customerId}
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
                RETURNING id, marketplace_seller_profile_id
            `,
            sql`
                UPDATE marketplace_seller_profiles m
                SET supplier_id = s.id,
                    status = 'approved',
                    admin_note = NULL,
                    updated_at = NOW()
                FROM suppliers s
                WHERE m.customer_id = ${customerId}
                  AND s.marketplace_seller_profile_id = m.id
                RETURNING m.id, m.shop_name, m.slug, m.status, m.supplier_id
            `,
            sql`
                UPDATE customers
                SET account_type = 'business',
                    business_name = ${shopName}
                WHERE id = ${customerId}
                  AND COALESCE(is_archived, FALSE) = FALSE
                RETURNING id, account_type, business_name
            `,
            sql`
                UPDATE products p
                SET is_active = TRUE, updated_at = NOW()
                FROM marketplace_seller_profiles m
                INNER JOIN supplier_products sp ON sp.supplier_id = m.supplier_id
                WHERE m.customer_id = ${customerId}
                  AND m.status = 'approved'
                  AND COALESCE(p.is_archived, FALSE) = FALSE
                  AND sp.product_id = p.id
                  AND sp.approval_status = 'approved'
                  AND COALESCE(sp.admin_approval_note, '') NOT IN (
                      'Deleted by Admin', 'Deleted by Supplier', 'Deactivated by Admin'
                  )
            `
        ]);

        if (!profiles.length || !suppliers.length || !linked.length || !accounts.length) {
            throw new Error("Business Account and Store could not be activated.");
        }
        clearPublicCache("products");
        return linked[0];
    }

    router.get("/marketplace/seller/me", requireCustomer, async (req, res) => {
        try {
            let rows = await sql`
                SELECT
                    m.id, m.shop_name, m.slug, m.category, m.description,
                    m.district, m.address, m.status, m.admin_note, m.plan_code,
                    m.created_at, m.updated_at, m.supplier_id,
                    m.public_phone, m.show_public_phone, m.website_url,
                    m.adult_manager_name, m.adult_manager_phone,
                    m.moderation_action, m.moderation_reason, m.moderated_at,
                    m.reactivation_request_reason, m.reactivation_requested_at,
                    s.status AS supplier_status,
                    c.account_type, c.business_name
                FROM marketplace_seller_profiles m
                LEFT JOIN suppliers s ON s.id = m.supplier_id
                LEFT JOIN customers c ON c.id = m.customer_id
                WHERE m.customer_id = ${req.customer.id}
                LIMIT 1
            `;

            // Old applications are activated automatically on the next account visit.
            if (rows[0]?.status === "pending_review") {
                const pending = rows[0];
                await activateBusinessStore(req.customer.id, {
                    name: pending.shop_name,
                    category: pending.category,
                    description: pending.description,
                    district: pending.district,
                    address: pending.address,
                    contactPhone: req.customer.phone,
                    managerName: pending.adult_manager_name,
                    managerPhone: pending.adult_manager_phone
                });
                rows = await sql`
                    SELECT
                        m.id, m.shop_name, m.slug, m.category, m.description,
                        m.district, m.address, m.status, m.admin_note, m.plan_code,
                        m.created_at, m.updated_at, m.supplier_id,
                        m.public_phone, m.show_public_phone, m.website_url,
                        m.adult_manager_name, m.adult_manager_phone,
                        s.status AS supplier_status,
                        c.account_type, c.business_name
                    FROM marketplace_seller_profiles m
                    LEFT JOIN suppliers s ON s.id = m.supplier_id
                    LEFT JOIN customers c ON c.id = m.customer_id
                    WHERE m.customer_id = ${req.customer.id}
                    LIMIT 1
                `;
            }

            res.setHeader("Cache-Control", "no-store");
            return res.json({ success: true, seller: rows[0] || null });
        } catch (error) {
            console.error("Marketplace seller profile error:", error);
            return res.status(500).json({ success: false, message: "Business Account could not be loaded." });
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


    // Business owners can edit their Store profile without reapplying.
    router.put("/marketplace/business/profile", requireCustomer, async (req, res) => {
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

            if (req.customer.account_type !== "business") {
                return res.status(403).json({ success: false, message: "এটি Business Account নয়।" });
            }
            if (!shopName || shopName.length < 2 || shopName.length > 180) {
                return res.status(400).json({ success: false, message: "Store-এর নাম ২-১৮০ অক্ষরের মধ্যে লিখুন।" });
            }
            if (!category || category.length > 100) {
                return res.status(400).json({ success: false, message: "Business category নির্বাচন করুন।" });
            }
            if (!district || district.length > 100 || address.length < 5 || address.length > 500) {
                return res.status(400).json({ success: false, message: "জেলা ও সম্পূর্ণ Business address লিখুন।" });
            }
            if (description.length > 1500) {
                return res.status(400).json({ success: false, message: "Store description ১৫০০ অক্ষরের মধ্যে রাখুন।" });
            }
            if (!adultManagerName || adultManagerName.length > 160 ||
                digits.length < 10 || digits.length > 15 ||
                managerDigits.length < 10 || managerDigits.length > 15 ||
                managerDigits === digits ||
                body.adult_manager_confirmed !== true) {
                return res.status(400).json({ success: false, message: "প্রাপ্তবয়স্ক দায়িত্বশীল ব্যক্তি / অভিভাবকের নাম, আলাদা ফোন নম্বর ও সম্মতি নিশ্চিত করুন।" });
            }

            const profiles = await sql`
                SELECT m.id, m.supplier_id, m.status, m.admin_note,
                       s.status AS supplier_status, c.account_type
                FROM marketplace_seller_profiles m
                INNER JOIN customers c ON c.id = m.customer_id
                LEFT JOIN suppliers s ON s.id = m.supplier_id
                WHERE m.customer_id = ${req.customer.id}
                LIMIT 1
            `;
            if (!profiles.length || profiles[0].account_type !== "business" || profiles[0].status !== "approved" ||
                profiles[0].supplier_status !== "active" || !profiles[0].supplier_id) {
                return res.status(403).json({ success: false, message: "সক্রিয় Business Store পাওয়া যায়নি।" });
            }
            const adminNote = text(profiles[0].admin_note);
            if (adminNote.startsWith("ACCOUNT_DISABLED_BY_ADMIN:") ||
                adminNote === ADMIN_BUSINESS_BLOCK_NOTE) {
                return res.status(403).json({ success: false, message: "Admin এই Business Account বন্ধ করেছেন।" });
            }

            const slug = createSlug(shopName, req.customer.id);
            const [updatedProfile, updatedSupplier, updatedCustomer] = await sql.transaction([
                sql`
                    UPDATE marketplace_seller_profiles
                    SET shop_name = ${shopName},
                        slug = ${slug},
                        category = ${category},
                        description = ${description || null},
                        district = ${district},
                        address = ${address},
                        contact_phone = ${phone},
                        adult_manager_confirmed = TRUE,
                        adult_manager_name = ${adultManagerName},
                        adult_manager_phone = ${adultManagerPhone},
                        updated_at = NOW()
                    WHERE id = ${profiles[0].id}
                    RETURNING id, shop_name, slug, category, description, district,
                              address, adult_manager_name, adult_manager_phone
                `,
                sql`
                    UPDATE suppliers
                    SET supplier_name = ${shopName},
                        business_name = ${shopName},
                        phone = ${phone},
                        whatsapp = ${phone},
                        district = ${district},
                        address = ${address},
                        updated_at = NOW()
                    WHERE id = ${profiles[0].supplier_id}
                    RETURNING id
                `,
                sql`
                    UPDATE customers
                    SET business_name = ${shopName}
                    WHERE id = ${req.customer.id}
                      AND account_type = 'business'
                    RETURNING id
                `
            ]);

            if (!updatedProfile.length || !updatedSupplier.length || !updatedCustomer.length) {
                throw new Error("Business Store profile update was incomplete.");
            }
            clearPublicCache("products");
            res.setHeader("Cache-Control", "no-store");
            return res.json({
                success: true,
                message: "আপনার Business Account ও Store Profile আপডেট হয়েছে।",
                seller: updatedProfile[0]
            });
        } catch (error) {
            console.error("Business profile update error:", error);
            if (error.code === "23505") {
                return res.status(409).json({ success: false, message: "এই Store link আগে থেকেই আছে। অন্য Store নাম ব্যবহার করুন।" });
            }
            return res.status(500).json({ success: false, message: "Business Store Profile আপডেট করা যায়নি।" });
        }
    });


    // Business owner can request a review without creating a second account.
    router.post("/marketplace/business/reactivation-request", requireCustomer, async (req, res) => {
        try {
            const reason = text(req.body?.reason);
            if (reason.length < 10 || reason.length > 1000) {
                return res.status(400).json({ success: false, message: "আবার চালুর কারণ ১০-১০০০ অক্ষরের মধ্যে লিখুন।" });
            }
            const profiles = await sql`
                SELECT id, status, moderation_action, moderation_reason, reactivation_requested_at
                FROM marketplace_seller_profiles
                WHERE customer_id = ${req.customer.id}
                LIMIT 1
            `;
            if (!profiles.length) {
                return res.status(404).json({ success: false, message: "আপনার পুরোনো Business Store পাওয়া যায়নি।" });
            }
            const profile = profiles[0];
            if (!["banned", "deactivated"].includes(text(profile.moderation_action))) {
                return res.status(400).json({ success: false, message: "এই Business Account-এর জন্য পুনরায় চালুর অনুরোধ প্রয়োজন নেই।" });
            }
            if (profile.status !== "suspended") {
                return res.status(400).json({ success: false, message: "Business Store বর্তমানে পুনরায় চালুর অনুরোধ গ্রহণের অবস্থায় নেই।" });
            }
            if (profile.reactivation_requested_at) {
                return res.status(409).json({ success: false, message: "আপনার পুনরায় চালুর অনুরোধ ইতিমধ্যে Admin-এর কাছে পাঠানো হয়েছে।" });
            }
            await sql`
                UPDATE marketplace_seller_profiles
                SET reactivation_request_reason = ${reason},
                    reactivation_requested_at = NOW(),
                    updated_at = NOW()
                WHERE id = ${profile.id}
            `;
            res.setHeader("Cache-Control", "no-store");
            return res.json({
                success: true,
                message: "পুনরায় চালুর অনুরোধ Admin-এর কাছে পাঠানো হয়েছে। সিদ্ধান্ত না আসা পর্যন্ত আপনার Store বন্ধ থাকবে।"
            });
        } catch (error) {
            console.error("Business reactivation request error:", error);
            return res.status(500).json({ success: false, message: "পুনরায় চালুর অনুরোধ পাঠানো যায়নি।" });
        }
    });

    // Convert an existing Customer Account into an immediately active Business Account.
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

            if (!shopName || shopName.length < 2 || shopName.length > 180) {
                return res.status(400).json({ success: false, message: "দোকানের নাম ২-১৮০ অক্ষরের মধ্যে লিখুন।" });
            }
            if (!category || category.length > 100) {
                return res.status(400).json({ success: false, message: "একটি ব্যবসার ক্যাটাগরি নির্বাচন করুন।" });
            }
            if (!district || district.length > 100 || address.length < 5 || address.length > 500) {
                return res.status(400).json({ success: false, message: "ব্যবসার জেলা ও সম্পূর্ণ ঠিকানা লিখুন।" });
            }
            if (description.length > 1500) {
                return res.status(400).json({ success: false, message: "ব্যবসার বিবরণ ১৫০০ অক্ষরের মধ্যে রাখুন।" });
            }
            if (digits.length < 10 || digits.length > 15 || managerDigits.length < 10 || managerDigits.length > 15) {
                return res.status(400).json({ success: false, message: "Customer ও প্রাপ্তবয়স্ক দায়িত্বশীল ব্যক্তির সঠিক ফোন নম্বর দিন।" });
            }
            if (managerDigits === digits) {
                return res.status(400).json({ success: false, message: "দায়িত্বশীল প্রাপ্তবয়স্ক / অভিভাবকের আলাদা ফোন নম্বর দিন।" });
            }
            if (!adultManagerName || adultManagerName.length > 160) {
                return res.status(400).json({ success: false, message: "দায়িত্বশীল প্রাপ্তবয়স্ক / অভিভাবকের নাম লিখুন।" });
            }
            if (body.adult_manager_confirmed !== true) {
                return res.status(400).json({ success: false, message: "প্রাপ্তবয়স্ক ব্যক্তি / অভিভাবকের তত্ত্বাবধান নিশ্চিত করুন।" });
            }

            const existing = await sql`
                SELECT status, admin_note, moderation_action, moderation_reason
                FROM marketplace_seller_profiles
                WHERE customer_id = ${req.customer.id}
                LIMIT 1
            `;
            if (existing.length) {
                const note = text(existing[0].admin_note);
                if (["banned", "deactivated"].includes(text(existing[0].moderation_action))) {
                    return res.status(403).json({
                        success: false,
                        message: "আপনার Business Store Admin বন্ধ রেখেছেন। নিচে পুনরায় চালুর অনুরোধ পাঠাতে পারেন।",
                        moderation_reason: existing[0].moderation_reason || ""
                    });
                }
                if (note.startsWith("ACCOUNT_DISABLED_BY_ADMIN:") || note === ADMIN_BUSINESS_BLOCK_NOTE) {
                    return res.status(403).json({ success: false, message: "এই Business সুবিধা Admin বন্ধ করেছেন। Support-এর সঙ্গে যোগাযোগ করুন।" });
                }
                if (existing[0].status === "suspended" && note !== OWNER_ACCOUNT_SWITCH_NOTE) {
                    return res.status(403).json({ success: false, message: "এই Business Store Admin দ্বারা স্থগিত। Support-এর সঙ্গে যোগাযোগ করুন।" });
                }
            }

            const seller = await activateBusinessStore(req.customer.id, {
                name: shopName,
                category,
                district,
                address,
                description,
                contactPhone: phone,
                managerName: adultManagerName,
                managerPhone: adultManagerPhone
            });

            res.setHeader("Cache-Control", "no-store");
            return res.status(200).json({
                success: true,
                message: "আপনার Customer Account এখন Business Account হয়েছে। Business Store চালু! পণ্য প্রকাশের আগে Admin যাচাই করবেন।",
                seller,
                account_type: "business"
            });
        } catch (error) {
            console.error("Business account activation error:", error);
            if (error.code === "23505") {
                return res.status(409).json({ success: false, message: "এই Store URL আগে থেকেই ব্যবহৃত হচ্ছে। অন্য নাম দিয়ে চেষ্টা করুন।" });
            }
            return res.status(500).json({ success: false, message: "Business Account চালু করা যায়নি। আবার চেষ্টা করুন।" });
        }
    });

    // The owner can switch back to Customer Account without losing products or order history.
    router.patch("/marketplace/seller/account-type", requireCustomer, async (req, res) => {
        try {
            const profile = await sql`
                SELECT id, supplier_id, admin_note
                FROM marketplace_seller_profiles
                WHERE customer_id = ${req.customer.id}
                LIMIT 1
            `;
            if (!profile.length) {
                return res.status(400).json({ success: false, message: "এই অ্যাকাউন্টে Business Store নেই।" });
            }
            const note = text(profile[0].admin_note);
            if (note.startsWith("ACCOUNT_DISABLED_BY_ADMIN:") || note === ADMIN_BUSINESS_BLOCK_NOTE) {
                return res.status(403).json({ success: false, message: "Admin বন্ধ করা Business সুবিধা নিজে থেকে চালু বা পরিবর্তন করা যাবে না। Support-এ যোগাযোগ করুন।" });
            }

            const [accounts, profiles] = await sql.transaction([
                sql`
                    UPDATE customers
                    SET account_type = 'customer', business_name = NULL
                    WHERE id = ${req.customer.id}
                      AND COALESCE(is_archived, FALSE) = FALSE
                    RETURNING id, account_type
                `,
                sql`
                    UPDATE marketplace_seller_profiles
                    SET status = 'suspended',
                        admin_note = ${OWNER_ACCOUNT_SWITCH_NOTE},
                        updated_at = NOW()
                    WHERE customer_id = ${req.customer.id}
                    RETURNING id, supplier_id
                `,
                sql`
                    UPDATE suppliers
                    SET status = 'inactive', updated_at = NOW()
                    WHERE id = ${profile[0].supplier_id || 0}
                    RETURNING id
                `,
                sql`
                    UPDATE products p
                    SET is_active = FALSE, updated_at = NOW()
                    FROM marketplace_seller_profiles m
                    INNER JOIN supplier_products sp ON sp.supplier_id = m.supplier_id
                    WHERE m.customer_id = ${req.customer.id}
                      AND sp.product_id = p.id
                      AND NOT EXISTS (
                          SELECT 1
                          FROM supplier_products other_sp
                          INNER JOIN suppliers other_supplier ON other_supplier.id = other_sp.supplier_id
                          WHERE other_sp.product_id = p.id
                            AND other_sp.id <> sp.id
                            AND other_sp.approval_status = 'approved'
                            AND other_supplier.status = 'active'
                            AND COALESCE(other_sp.admin_approval_note, '') NOT IN (
                                'Deleted by Admin', 'Deleted by Supplier', 'Deactivated by Admin'
                            )
                      )
                `
            ]);
            if (!accounts.length || !profiles.length) {
                return res.status(404).json({ success: false, message: "অ্যাকাউন্ট পাওয়া যায়নি।" });
            }
            clearPublicCache("products");
            res.setHeader("Cache-Control", "no-store");
            return res.json({
                success: true,
                message: "আপনার অ্যাকাউন্ট এখন Customer Account। Store ও পণ্য লুকানো হয়েছে; পুরোনো পণ্য ও অর্ডার ইতিহাস সংরক্ষিত আছে।",
                account_type: "customer"
            });
        } catch (error) {
            console.error("Customer account switch error:", error);
            return res.status(500).json({ success: false, message: "Customer Account-এ পরিবর্তন করা যায়নি।" });
        }
    });

    // Admin product workspace for one Business Account.
    router.get("/admin/business-accounts/:customerId/products", requireAdmin, async (req, res) => {
        try {
            if (!validId(req.params.customerId)) return res.status(400).json({ success: false, message: "Invalid Business Account ID." });
            const products = await sql`
                SELECT
                    sp.id AS seller_product_id,
                    sp.product_id,
                    sp.selling_price,
                    sp.stock_available,
                    sp.approval_status,
                    sp.admin_approval_note,
                    p.name,
                    p.description,
                    p.category,
                    p.price,
                    p.stock_quantity,
                    p.image_url,
                    p.is_active
                FROM marketplace_seller_profiles m
                INNER JOIN suppliers s ON s.id = m.supplier_id
                INNER JOIN supplier_products sp ON sp.supplier_id = s.id
                INNER JOIN products p ON p.id = sp.product_id
                WHERE m.customer_id = ${req.params.customerId}
                  AND COALESCE(sp.admin_approval_note, '') NOT IN (
                      'Deleted by Admin', 'Deleted by Supplier', 'Deactivated by Admin'
                  )
                ORDER BY sp.created_at DESC, sp.id DESC
            `;
            res.setHeader("Cache-Control", "no-store");
            return res.json({ success: true, products });
        } catch (error) {
            console.error("Admin business products list error:", error);
            return res.status(500).json({ success: false, message: "Business Account-এর পণ্য লোড করা যায়নি।" });
        }
    });

    router.put("/admin/business-accounts/:customerId/products/:id", requireAdmin, async (req, res) => {
        try {
            if (!validId(req.params.customerId) || !validId(req.params.id)) {
                return res.status(400).json({ success: false, message: "Invalid Business Account or product ID." });
            }
            const body = req.body || {};
            const name = text(body.name);
            const description = text(body.description);
            const category = text(body.category);
            const sellingPrice = Number(body.selling_price);
            const stock = Number(body.stock_available);
            const approvalStatus = text(body.approval_status || "pending").toLowerCase();

            if (name.length < 2 || name.length > 200) return res.status(400).json({ success: false, message: "পণ্যের নাম ২-২০০ অক্ষরের মধ্যে দিন।" });
            if (description.length > 8000 || category.length > 100) return res.status(400).json({ success: false, message: "পণ্যের বিবরণ বা ক্যাটাগরি অনেক বড়।" });
            if (!Number.isFinite(sellingPrice) || sellingPrice < 0 || sellingPrice > 9999999999) return res.status(400).json({ success: false, message: "সঠিক বিক্রয়মূল্য লিখুন।" });
            if (!Number.isInteger(stock) || stock < 0 || stock > 1000000000) return res.status(400).json({ success: false, message: "সঠিক স্টক সংখ্যা লিখুন।" });
            if (!["pending", "approved", "rejected"].includes(approvalStatus)) return res.status(400).json({ success: false, message: "পণ্যের সঠিক Approval Status নির্বাচন করুন।" });
            if (approvalStatus === "approved" && sellingPrice <= 0) return res.status(400).json({ success: false, message: "পণ্য প্রকাশের আগে বিক্রয়মূল্য শূন্যের বেশি হতে হবে।" });

            const targets = await sql`
                SELECT sp.id, sp.product_id, sp.supplier_id
                FROM marketplace_seller_profiles m
                INNER JOIN supplier_products sp ON sp.supplier_id = m.supplier_id
                WHERE m.customer_id = ${req.params.customerId}
                  AND sp.id = ${req.params.id}
                  AND COALESCE(sp.admin_approval_note, '') NOT IN (
                      'Deleted by Admin', 'Deleted by Supplier', 'Deactivated by Admin'
                  )
                LIMIT 1
            `;
            if (!targets.length) return res.status(404).json({ success: false, message: "এই Business Account-এর পণ্য পাওয়া যায়নি।" });

            const target = targets[0];
            await sql.transaction([
                sql`
                    UPDATE supplier_products
                    SET selling_price = ${sellingPrice},
                        proposed_selling_price = ${sellingPrice},
                        stock_available = ${stock},
                        approval_status = ${approvalStatus},
                        admin_approval_note = CASE WHEN ${approvalStatus} = 'approved' THEN NULL ELSE admin_approval_note END,
                        updated_at = NOW()
                    WHERE id = ${target.id}
                `,
                sql`
                    UPDATE products
                    SET name = ${name},
                        description = ${description || null},
                        category = ${category || null},
                        price = ${sellingPrice},
                        stock_quantity = ${stock},
                        is_active = CASE
                            WHEN ${approvalStatus} = 'approved'
                              AND EXISTS (
                                  SELECT 1
                                  FROM marketplace_seller_profiles active_profile
                                  INNER JOIN suppliers active_supplier ON active_supplier.id = active_profile.supplier_id
                                  WHERE active_profile.customer_id = ${req.params.customerId}
                                    AND active_profile.status = 'approved'
                                    AND active_supplier.status = 'active'
                              ) THEN TRUE
                            WHEN EXISTS (
                                SELECT 1
                                FROM supplier_products other_sp
                                WHERE other_sp.product_id = products.id
                                  AND other_sp.id <> ${target.id}
                                  AND other_sp.approval_status = 'approved'
                                  AND COALESCE(other_sp.admin_approval_note, '') NOT IN (
                                      'Deleted by Admin', 'Deleted by Supplier', 'Deactivated by Admin'
                                  )
                            ) THEN is_active
                            ELSE FALSE
                        END,
                        updated_at = NOW()
                    WHERE id = ${target.product_id}
                `
            ]);
            clearPublicCache("products");
            return res.json({ success: true, message: approvalStatus === "approved" ? "পণ্য আপডেট ও প্রকাশ করা হয়েছে।" : "পণ্য আপডেট হয়েছে; Admin approval অনুযায়ী Store-এ দৃশ্যমান হবে।" });
        } catch (error) {
            console.error("Admin business product update error:", error);
            return res.status(500).json({ success: false, message: "Business product আপডেট করা যায়নি।" });
        }
    });

    router.delete("/admin/business-accounts/:customerId/products/:id", requireAdmin, async (req, res) => {
        try {
            if (!validId(req.params.customerId) || !validId(req.params.id)) {
                return res.status(400).json({ success: false, message: "Invalid Business Account or product ID." });
            }
            const removed = await sql`
                UPDATE supplier_products sp
                SET approval_status = 'rejected',
                    admin_approval_note = 'Deleted by Admin',
                    updated_at = NOW()
                FROM marketplace_seller_profiles m
                WHERE m.customer_id = ${req.params.customerId}
                  AND sp.supplier_id = m.supplier_id
                  AND sp.id = ${req.params.id}
                  AND COALESCE(sp.admin_approval_note, '') NOT IN (
                      'Deleted by Admin', 'Deleted by Supplier', 'Deactivated by Admin'
                  )
                RETURNING sp.id, sp.product_id
            `;
            if (!removed.length) return res.status(404).json({ success: false, message: "পণ্যটি পাওয়া যায়নি বা আগেই সরানো হয়েছে।" });
            await sql`
                UPDATE products p
                SET is_active = FALSE, updated_at = NOW()
                WHERE p.id = ${removed[0].product_id}
                  AND NOT EXISTS (
                      SELECT 1
                      FROM supplier_products other_sp
                      WHERE other_sp.product_id = p.id
                        AND other_sp.id <> ${removed[0].id}
                        AND other_sp.approval_status = 'approved'
                        AND COALESCE(other_sp.admin_approval_note, '') NOT IN (
                            'Deleted by Admin', 'Deleted by Supplier', 'Deactivated by Admin'
                        )
                  )
            `;
            clearPublicCache("products");
            return res.json({ success: true, message: "পণ্যটি এই Business Store থেকে সরানো হয়েছে। পুরোনো অর্ডার ইতিহাস রাখা হয়েছে।" });
        } catch (error) {
            console.error("Admin business product delete error:", error);
            return res.status(500).json({ success: false, message: "Business product সরানো যায়নি।" });
        }
    });


    // Business Account moderation is reversible. Never delete the customer or its history.
    router.patch("/admin/business-accounts/:customerId/status", requireAdmin, async (req, res) => {
        try {
            const customerId = req.params.customerId;
            if (!validId(customerId)) return res.status(400).json({ success: false, message: "Invalid Business Account ID." });

            const action = text(req.body?.action).toLowerCase();
            const reason = text(req.body?.reason);
            if (!["deactivate", "ban", "restore"].includes(action)) {
                return res.status(400).json({ success: false, message: "Deactivate, ban অথবা restore নির্বাচন করুন।" });
            }
            if (action !== "restore" && (reason.length < 5 || reason.length > 1000)) {
                return res.status(400).json({ success: false, message: "কারণ ৫-১০০০ অক্ষরের মধ্যে লিখুন।" });
            }

            const rows = await sql`
                SELECT m.id, m.supplier_id, m.shop_name, m.status,
                       c.account_type, c.is_archived
                FROM marketplace_seller_profiles m
                INNER JOIN customers c ON c.id = m.customer_id
                WHERE m.customer_id = ${customerId}
                LIMIT 1
            `;
            if (!rows.length) return res.status(404).json({ success: false, message: "Business Account পাওয়া যায়নি।" });
            const profile = rows[0];
            if (profile.is_archived) {
                return res.status(409).json({ success: false, message: "Customer login আলাদাভাবে archived আছে। আগে Customer Account restore করুন।" });
            }
            if (!profile.supplier_id) {
                return res.status(409).json({ success: false, message: "Business Store record অসম্পূর্ণ। Support-এর মাধ্যমে পরীক্ষা করুন।" });
            }

            if (action === "restore") {
                const [accounts, profiles, suppliers] = await sql.transaction([
                    sql`
                        UPDATE customers
                        SET account_type = 'business',
                            business_name = ${profile.shop_name}
                        WHERE id = ${customerId}
                          AND COALESCE(is_archived, FALSE) = FALSE
                        RETURNING id, account_type
                    `,
                    sql`
                        UPDATE marketplace_seller_profiles
                        SET status = 'approved',
                            moderation_action = 'active',
                            moderation_reason = '',
                            moderated_at = NOW(),
                            reactivation_request_reason = '',
                            reactivation_requested_at = NULL,
                            admin_note = NULL,
                            updated_at = NOW()
                        WHERE customer_id = ${customerId}
                        RETURNING id
                    `,
                    sql`
                        UPDATE suppliers
                        SET status = 'active',
                            updated_at = NOW()
                        WHERE id = ${profile.supplier_id}
                        RETURNING id
                    `,
                    sql`
                        UPDATE products p
                        SET is_active = TRUE,
                            updated_at = NOW()
                        FROM marketplace_seller_profiles m
                        INNER JOIN supplier_products sp ON sp.supplier_id = m.supplier_id
                        WHERE m.customer_id = ${customerId}
                          AND m.status = 'approved'
                          AND sp.product_id = p.id
                          AND sp.approval_status = 'approved'
                          AND COALESCE(sp.admin_approval_note, '') NOT IN (
                              'Deleted by Admin', 'Deleted by Supplier', 'Deactivated by Admin'
                          )
                          AND COALESCE(p.is_archived, FALSE) = FALSE
                    `
                ]);
                if (!accounts.length || !profiles.length || !suppliers.length) {
                    throw new Error("Business Store restore was incomplete.");
                }
                clearPublicCache("products");
                res.setHeader("Cache-Control", "no-store");
                return res.json({ success: true, message: "Business Account ও Store পুনরায় চালু হয়েছে। পুরোনো পণ্য ও অর্ডার ইতিহাস অক্ষত আছে।", moderation_action: "active" });
            }

            const actionLabel = action === "ban" ? "banned" : "deactivated";
            await sql.transaction([
                sql`
                    UPDATE marketplace_seller_profiles
                    SET status = 'suspended',
                        moderation_action = ${actionLabel},
                        moderation_reason = ${reason},
                        moderated_at = NOW(),
                        reactivation_request_reason = '',
                        reactivation_requested_at = NULL,
                        admin_note = ${"BUSINESS_ADMIN_" + actionLabel.toUpperCase() + ": " + reason},
                        updated_at = NOW()
                    WHERE customer_id = ${customerId}
                `,
                sql`
                    UPDATE suppliers
                    SET status = 'inactive', updated_at = NOW()
                    WHERE id = ${profile.supplier_id}
                `,
                sql`
                    UPDATE products p
                    SET is_active = FALSE, updated_at = NOW()
                    FROM marketplace_seller_profiles m
                    INNER JOIN supplier_products sp ON sp.supplier_id = m.supplier_id
                    WHERE m.customer_id = ${customerId}
                      AND sp.product_id = p.id
                      AND NOT EXISTS (
                          SELECT 1
                          FROM supplier_products other_sp
                          INNER JOIN suppliers other_supplier ON other_supplier.id = other_sp.supplier_id
                          WHERE other_sp.product_id = p.id
                            AND other_sp.id <> sp.id
                            AND other_sp.approval_status = 'approved'
                            AND other_supplier.status = 'active'
                            AND COALESCE(other_sp.admin_approval_note, '') NOT IN (
                                'Deleted by Admin', 'Deleted by Supplier', 'Deactivated by Admin'
                            )
                      )
                `
            ]);
            clearPublicCache("products");
            res.setHeader("Cache-Control", "no-store");
            return res.json({
                success: true,
                message: action === "ban"
                    ? "Business Account ব্যান করা হয়েছে। Login, পণ্য ও অর্ডার মুছে যায়নি; পরে Restore করা যাবে।"
                    : "Business Store Deactivate করা হয়েছে। Login, পণ্য ও অর্ডার অক্ষত আছে; পরে Restore করা যাবে।",
                moderation_action: actionLabel
            });
        } catch (error) {
            console.error("Admin Business Account moderation error:", error);
            return res.status(500).json({ success: false, message: "Business Account status পরিবর্তন করা যায়নি।" });
        }
    });

    // Keep old integrations safe: permanent Business deletion is disabled.
    router.delete("/admin/business-accounts/:customerId", requireAdmin, async (req, res) => {
        return res.status(405).json({
            success: false,
            message: "Business Account স্থায়ীভাবে Delete করা বন্ধ। Status থেকে Deactivate বা Ban করুন; পরে Restore করা যাবে।"
        });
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
