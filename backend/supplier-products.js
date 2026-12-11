function createSupplierProductsRouter({
    sql,
    requireAdmin,
    requireSupplier,
    requirePermission = () => (req, res, next) => next(),
    clearPublicCache = () => {}
}) {
    const express = require("express");
    const router = express.Router();

    const DELETED_BY_ADMIN = "Deleted by Admin";
    const DELETED_BY_SUPPLIER = "Deleted by Supplier";
    const LEGACY_DELETED_NOTE = "Deactivated by Admin";

    const MAX_PRODUCT_IMAGES = 4;
    const MAX_PRODUCT_LINKS = 25;

    const DELIVERY_STATUSES = [
        "preparing",
        "ready_for_dispatch",
        "shipped",
        "delivered"
    ];

    function validId(value) {
        return /^\d+$/.test(String(value)) && Number(value) > 0;
    }

    function money(value) {
        if (value === "" || value === null || value === undefined) {
            return null;
        }

        const n = Number(value);

        if (!Number.isFinite(n) || n < 0 || n > 9999999999.99) {
            return null;
        }

        return Math.round(n * 100) / 100;
    }

    function quantity(value) {
        const n = Number(value);

        if (!Number.isSafeInteger(n) || n < 0 || n > 2147483647) {
            return null;
        }

        return n;
    }

    function profitPercentage(value) {
        const n = Number(value);

        if (!Number.isFinite(n) || n < 0 || n > 100) {
            return null;
        }

        return Math.round(n * 100) / 100;
    }

    function isSafeImagePathOrUrl(raw) {
        const val = String(raw || "").trim();
        if (!val) return false;
        if (val.startsWith("/uploads/") || val.startsWith("/assets/")) return true;
        try {
            const parsed = new URL(val);
            return ["http:", "https:"].includes(parsed.protocol);
        } catch {
            return false;
        }
    }

    function isSafeLinkUrl(raw) {
        const val = String(raw || "").trim();
        if (!val) return false;
        try {
            const parsed = new URL(val);
            return ["http:", "https:"].includes(parsed.protocol);
        } catch {
            return false;
        }
    }

    function detectPlatform(url) {
        const lower = String(url || "").toLowerCase();
        if (lower.includes("youtube.com") || lower.includes("youtu.be")) return "youtube";
        if (lower.includes("facebook.com") || lower.includes("fb.watch")) return "facebook";
        if (lower.includes("instagram.com")) return "instagram";
        if (lower.includes("tiktok.com")) return "tiktok";
        return "website";
    }

    function validateImageUrls(body = {}) {
        let images;

        if (Array.isArray(body.image_urls)) {
            images = body.image_urls;
        } else if (typeof body.image_urls === "string" && body.image_urls.trim() !== "") {
            try {
                const parsed = JSON.parse(body.image_urls);
                images = Array.isArray(parsed) ? parsed : [body.image_urls];
            } catch {
                images = body.image_urls.split(",");
            }
        } else if (body.image_url) {
            images = [body.image_url];
        } else {
            images = [];
        }

        images = images
            .map(value => String(value || "").trim())
            .filter(Boolean);

        // Deduplicate while preserving order
        const uniqueImages = [];
        for (const img of images) {
            if (!uniqueImages.includes(img)) uniqueImages.push(img);
        }

        if (uniqueImages.length > MAX_PRODUCT_IMAGES) {
            return {
                error: `Maximum ${MAX_PRODUCT_IMAGES} product images are allowed.`
            };
        }

        for (const image of uniqueImages) {
            if (!isSafeImagePathOrUrl(image)) {
                return {
                    error: "Image URL must be a valid HTTP/HTTPS URL or uploaded image path."
                };
            }
        }

        return {
            data: {
                imageUrls: uniqueImages,
                imageUrl: uniqueImages[0] || null
            }
        };
    }

    function validateProductLinks(body = {}) {
        if (body.links === undefined) {
            return { data: null };
        }

        if (!Array.isArray(body.links)) {
            return { error: "Links must be provided as a list." };
        }

        if (body.links.length > MAX_PRODUCT_LINKS) {
            return {
                error: `Maximum ${MAX_PRODUCT_LINKS} links are allowed per product.`
            };
        }

        const normalized = [];
        for (let i = 0; i < body.links.length; i++) {
            const item = body.links[i];
            if (!item || typeof item !== "object") continue;

            const title = String(item.title || item.name || item.label || "Link")
                .trim()
                .slice(0, 120);
            const url = String(item.url || item.link || "")
                .trim()
                .slice(0, 1000);

            if (!url || !isSafeLinkUrl(url)) {
                return { error: `Invalid URL at link #${i + 1}. Must start with http:// or https://.` };
            }

            const visibility = String(
                item.visibility || (item.is_public === false ? "private" : "public")
            )
                .trim()
                .toLowerCase() === "private"
                ? "private"
                : "public";

            const platform = String(item.platform || detectPlatform(url))
                .trim()
                .slice(0, 50);

            normalized.push({
                title: title || "Link",
                url,
                platform,
                visibility,
                sortOrder: i
            });
        }

        return { data: normalized };
    }

    async function syncProductLinks(productId, linksArray, actorRole, actorId) {
        if (!Array.isArray(linksArray)) return;
        await sql`DELETE FROM product_links WHERE product_id = ${productId}`;
        for (const lk of linksArray) {
            await sql`
                INSERT INTO product_links (
                    product_id, title, url, platform, visibility, sort_order, created_by_role, created_by_id
                )
                VALUES (
                    ${productId}, ${lk.title}, ${lk.url}, ${lk.platform}, ${lk.visibility},
                    ${lk.sortOrder}, ${actorRole}, ${actorId}
                )
            `;
        }
    }

    function validate(body = {}) {
        const supplierId = Number(body.supplier_id);
        const productId = Number(body.product_id);

        const purchasePrice = money(
            body.purchase_price ?? body.supplier_cost
        );

        const sellingPrice = money(body.selling_price);
        const deliveryCost = money(body.delivery_cost ?? 0);
        const otherCost = money(body.other_cost ?? 0);

        const stock = quantity(
            body.supplier_stock_quantity ?? body.stock_available
        );

        if (!validId(body.supplier_id) || !validId(body.product_id)) {
            return { error: "Please select a valid supplier and product." };
        }

        if (
            purchasePrice === null ||
            deliveryCost === null ||
            otherCost === null
        ) {
            return { error: "Please enter valid cost amounts." };
        }

        if (stock === null) {
            return { error: "Please enter a valid supplier stock quantity." };
        }

        const linkValidation = validateProductLinks(body);
        if (linkValidation.error) {
            return { error: linkValidation.error };
        }

        return {
            data: {
                supplierId,
                productId,
                purchasePrice,
                sellingPrice,
                deliveryCost,
                otherCost,
                stock,
                sku: String(
                    body.supplier_sku ?? body.sku ?? ""
                ).trim().slice(0, 100),
                links: linkValidation.data
            }
        };
    }

    function validateSupplierProduct(body = {}) {
        const name = String(body.name || "").trim();
        const description = String(body.description || "").trim();
        const category = String(body.category || "").trim();
        const sku = String(body.supplier_sku || "").trim();
        const notes = String(body.notes || "").trim();

        const proposedPrice = money(body.proposed_selling_price ?? body.selling_price ?? body.price);
        const purchasePrice = money(body.purchase_price ?? body.supplier_cost ?? 0);
        const deliveryCost = money(body.delivery_cost ?? 0);
        const otherCost = money(body.other_cost ?? 0);
        const stock = quantity(body.supplier_stock_quantity ?? body.stock_quantity ?? 0);

        const imageValidation = validateImageUrls(body);
        if (imageValidation.error) {
            return { error: imageValidation.error };
        }

        const linkValidation = validateProductLinks(body);
        if (linkValidation.error) {
            return { error: linkValidation.error };
        }

        if (!name || name.length > 180) {
            return {
                error: "Product name is required (maximum 180 characters)."
            };
        }

        if (description.length > 10000) {
            return { error: "Description is too long." };
        }

        if (!category || category.length > 100) {
            return { error: "Please enter a valid product category." };
        }

        if (proposedPrice === null || proposedPrice <= 0) {
            return { error: "Please enter a valid proposed selling price." };
        }

        if (
            purchasePrice === null ||
            deliveryCost === null ||
            otherCost === null
        ) {
            return { error: "Please enter valid cost amounts." };
        }

        if (stock === null) {
            return { error: "Please enter a valid stock quantity." };
        }

        if (sku.length > 100 || notes.length > 5000) {
            return { error: "SKU or notes are too long." };
        }

        return {
            data: {
                name,
                description,
                category,
                sku,
                notes,
                proposedPrice,
                purchasePrice,
                deliveryCost,
                otherCost,
                stock,
                imageUrl: imageValidation.data.imageUrl,
                imageUrls: imageValidation.data.imageUrls,
                links: linkValidation.data
            }
        };
    }

    // =========================================================
    // ADMIN: GET ALL NON-DELETED SUPPLIER PRODUCTS
    // =========================================================

    router.get("/supplier-products", requireAdmin, async (req, res) => {
        try {
            const records = await sql`
                SELECT
                    sp.*,
                    s.supplier_name,
                    s.business_name,
                    s.status AS supplier_status,
                    p.name AS product_name,
                    p.price AS public_selling_price,
                    p.image_url AS product_image,
                    p.image_urls AS product_images,
                    COALESCE(p.category, '') AS category,
                    sp.supplier_cost AS purchase_price,
                    sp.stock_available AS supplier_stock_quantity,
                    sp.sku AS supplier_sku,
                    TRUE AS is_available,
                    p.is_active AS is_active,
                    NULL::text AS notes
                FROM supplier_products sp
                JOIN suppliers s ON s.id = sp.supplier_id
                JOIN products p ON p.id = sp.product_id
                WHERE COALESCE(sp.admin_approval_note, '') NOT IN (
                    ${DELETED_BY_ADMIN},
                    ${DELETED_BY_SUPPLIER},
                    ${LEGACY_DELETED_NOTE}
                )
                ORDER BY
                    CASE WHEN sp.approval_status = 'pending'
                    THEN 0 ELSE 1 END,
                    sp.id DESC
            `;

            const productIds = [...new Set(records.map(r => r.product_id).filter(Boolean))];
            const linksByProduct = new Map();
            if (productIds.length > 0) {
                const links = await sql`
                    SELECT * FROM product_links
                    WHERE product_id = ANY(${productIds})
                    ORDER BY sort_order ASC, id ASC
                `;
                for (const l of links) {
                    const key = String(l.product_id);
                    if (!linksByProduct.has(key)) linksByProduct.set(key, []);
                    linksByProduct.get(key).push(l);
                }
            }

            const enriched = records.map(r => ({
                ...r,
                links: linksByProduct.get(String(r.product_id)) || []
            }));

            res.setHeader("Cache-Control", "no-store");

            return res.json({
                success: true,
                supplier_products: enriched
            });
        } catch (error) {
            console.error("Supplier product list error:", error);

            return res.status(500).json({
                success: false,
                message: "Could not load supplier products."
            });
        }
    });

    // =========================================================
    // ADMIN: ADD EXISTING PRODUCT TO SUPPLIER
    // =========================================================

    router.post("/supplier-products", requireAdmin, async (req, res) => {
        try {
            const validation = validate(req.body);

            if (validation.error) {
                return res.status(400).json({
                    success: false,
                    message: validation.error
                });
            }

            const d = validation.data;
            const isMarketplaceSeller = Boolean(req.supplier.is_marketplace_seller);
            if (isMarketplaceSeller) {
                const current = await sql`
                    SELECT COUNT(*)::INTEGER AS total FROM supplier_products
                    WHERE supplier_id = ${req.supplier.id}
                      AND COALESCE(admin_approval_note, '') NOT IN (
                        ${DELETED_BY_ADMIN}, ${DELETED_BY_SUPPLIER}, ${LEGACY_DELETED_NOTE}
                      )
                `;
                if (Number(current[0]?.total || 0) >= 10) {
                    return res.status(403).json({
                        success: false,
                        code: "FREE_PLAN_LIMIT",
                        message: "ফ্রি প্ল্যানে সর্বোচ্চ ১০টি সক্রিয় পণ্য যোগ করা যাবে।"
                    });
                }
            }

            const suppliers = await sql`
                SELECT id FROM suppliers
                WHERE id = ${d.supplierId}
                AND status = 'active'
                LIMIT 1
            `;

            if (!suppliers.length) {
                return res.status(400).json({
                    success: false,
                    message: "Supplier not found or inactive."
                });
            }

            const products = await sql`
                SELECT id, price FROM products
                WHERE id = ${d.productId}
                LIMIT 1
            `;

            if (!products.length) {
                return res.status(404).json({
                    success: false,
                    message: "Product not found."
                });
            }

            const finalPrice =
                d.sellingPrice ?? Number(products[0].price);

            if (!Number.isFinite(finalPrice) || finalPrice <= 0) {
                return res.status(400).json({
                    success: false,
                    message: "Please enter a valid selling price."
                });
            }

            const result = await sql`
                INSERT INTO supplier_products (
                    supplier_id, product_id, supplier_cost,
                    selling_price, delivery_cost, other_cost,
                    stock_available, sku
                )
                VALUES (
                    ${d.supplierId}, ${d.productId},
                    ${d.purchasePrice}, ${finalPrice},
                    ${d.deliveryCost}, ${d.otherCost},
                    ${d.stock}, ${d.sku || null}
                )
                RETURNING id
            `;

            await sql`
                UPDATE products
                SET supplier_id = COALESCE(supplier_id, ${d.supplierId})
                WHERE id = ${d.productId}
            `;

            if (Array.isArray(d.links)) {
                await syncProductLinks(d.productId, d.links, "admin", req.admin?.id || null);
            }

            clearPublicCache();

            return res.status(201).json({
                success: true,
                message: "Supplier product added successfully.",
                id: result[0].id
            });
        } catch (error) {
            console.error("Add supplier product error:", error);

            if (error.code === "23505") {
                return res.status(409).json({
                    success: false,
                    message: "This supplier is already linked to this product."
                });
            }

            return res.status(500).json({
                success: false,
                message: "Could not add supplier product."
            });
        }
    });

    // =========================================================
    // ADMIN: UPDATE SUPPLIER PRODUCT
    // =========================================================

    router.put("/supplier-products/:id", requireAdmin, async (req, res) => {
        try {
            if (!validId(req.params.id)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid supplier product ID."
                });
            }

            const validation = validate(req.body);

            if (validation.error) {
                return res.status(400).json({
                    success: false,
                    message: validation.error
                });
            }

            const d = validation.data;

            const suppliers = await sql`
                SELECT id FROM suppliers
                WHERE id = ${d.supplierId}
                AND status = 'active'
                LIMIT 1
            `;

            if (!suppliers.length) {
                return res.status(400).json({
                    success: false,
                    message: "Supplier not found or inactive."
                });
            }

            const products = await sql`
                SELECT id, price FROM products
                WHERE id = ${d.productId}
                LIMIT 1
            `;

            if (!products.length) {
                return res.status(404).json({
                    success: false,
                    message: "Product not found."
                });
            }

            const finalPrice =
                d.sellingPrice ?? Number(products[0].price);

            if (!Number.isFinite(finalPrice) || finalPrice <= 0) {
                return res.status(400).json({
                    success: false,
                    message: "Please enter a valid selling price."
                });
            }

            const result = await sql`
                UPDATE supplier_products
                SET
                    supplier_id = ${d.supplierId},
                    product_id = ${d.productId},
                    supplier_cost = ${d.purchasePrice},
                    selling_price = ${finalPrice},
                    delivery_cost = ${d.deliveryCost},
                    other_cost = ${d.otherCost},
                    stock_available = ${d.stock},
                    sku = ${d.sku || null},
                    updated_at = NOW()
                WHERE id = ${req.params.id}
                AND COALESCE(admin_approval_note, '') NOT IN (
                    ${DELETED_BY_ADMIN},
                    ${DELETED_BY_SUPPLIER},
                    ${LEGACY_DELETED_NOTE}
                )
                RETURNING id, product_id
            `;

            if (!result.length) {
                return res.status(404).json({
                    success: false,
                    message: "Supplier product not found."
                });
            }

            if (Array.isArray(d.links)) {
                await syncProductLinks(result[0].product_id, d.links, "admin", req.admin?.id || null);
            }

            clearPublicCache();

            return res.json({
                success: true,
                message: "Supplier product updated successfully."
            });
        } catch (error) {
            console.error("Update supplier product error:", error);

            if (error.code === "23505") {
                return res.status(409).json({
                    success: false,
                    message: "This supplier already has this product."
                });
            }

            return res.status(500).json({
                success: false,
                message: "Could not update supplier product."
            });
        }
    });

    // =========================================================
    // ADMIN: APPROVE OR REJECT SUPPLIER PRODUCT
    // =========================================================

    router.patch("/supplier-products/:id/approval", requireAdmin, async (req, res) => {
        try {
            if (!validId(req.params.id)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid supplier product ID."
                });
            }

            const status = req.body.approval_status;
            const note = String(
                req.body.admin_approval_note || ""
            ).trim().slice(0, 3000);

            if (!["approved", "rejected"].includes(status)) {
                return res.status(400).json({
                    success: false,
                    message: "Approval status must be approved or rejected."
                });
            }

            let finalPrice = null;
            let profitPercent = null;

            if (status === "approved") {
                finalPrice = money(
                    req.body.final_selling_price ?? req.body.selling_price
                );

                if (finalPrice === null || finalPrice <= 0) {
                    return res.status(400).json({
                        success: false,
                        message: "A valid final selling price is required for approval."
                    });
                }

                const existing = await sql`
                    SELECT bazar_ghor_profit_percentage
                    FROM supplier_products
                    WHERE id = ${req.params.id}
                    AND COALESCE(admin_approval_note, '') NOT IN (
                        ${DELETED_BY_ADMIN},
                        ${DELETED_BY_SUPPLIER},
                        ${LEGACY_DELETED_NOTE}
                    )
                    LIMIT 1
                `;

                if (!existing.length) {
                    return res.status(404).json({
                        success: false,
                        message: "Supplier product not found."
                    });
                }

                profitPercent =
                    req.body.bazar_ghor_profit_percentage !== undefined
                        ? profitPercentage(
                            req.body.bazar_ghor_profit_percentage
                        )
                        : Number(
                            existing[0].bazar_ghor_profit_percentage || 0
                        );

                if (profitPercent === null) {
                    return res.status(400).json({
                        success: false,
                        message: "Profit percentage must be between 0 and 100."
                    });
                }
            }

            const records = await sql`
                WITH updated_link AS (
                    UPDATE supplier_products
                    SET
                        approval_status = ${status},
                        admin_approval_note = ${note || null},
                        selling_price = CASE
                            WHEN ${status} = 'approved'
                            THEN ${finalPrice}
                            ELSE selling_price
                        END,
                        bazar_ghor_profit_percentage = CASE
                            WHEN ${status} = 'approved'
                            THEN ${profitPercent}
                            ELSE bazar_ghor_profit_percentage
                        END,
                        updated_at = NOW()
                    WHERE id = ${req.params.id}
                    AND COALESCE(admin_approval_note, '') NOT IN (
                        ${DELETED_BY_ADMIN},
                        ${DELETED_BY_SUPPLIER},
                        ${LEGACY_DELETED_NOTE}
                    )
                    RETURNING
                        id, product_id, stock_available,
                        selling_price, approval_status
                ),
                updated_product AS (
                    UPDATE products p
                    SET
                        price = CASE
                            WHEN ul.approval_status = 'approved'
                            THEN ul.selling_price
                            ELSE p.price
                        END,
                        stock_quantity = CASE
                            WHEN ul.approval_status = 'approved'
                            THEN ul.stock_available
                            ELSE p.stock_quantity
                        END,
                        is_active = CASE
                            WHEN ul.approval_status = 'approved'
                            THEN TRUE
                            ELSE FALSE
                        END,
                        updated_at = NOW()
                    FROM updated_link ul
                    WHERE p.id = ul.product_id
                    AND (
                        ul.approval_status = 'approved'
                        OR NOT EXISTS (
                            SELECT 1
                            FROM supplier_products other_sp
                            WHERE other_sp.product_id = p.id
                            AND other_sp.id <> ul.id
                            AND other_sp.approval_status = 'approved'
                            AND COALESCE(
                                other_sp.admin_approval_note, ''
                            ) NOT IN (
                                ${DELETED_BY_ADMIN},
                                ${DELETED_BY_SUPPLIER},
                                ${LEGACY_DELETED_NOTE}
                            )
                        )
                    )
                    RETURNING p.id
                )
                SELECT id, product_id, approval_status
                FROM updated_link
            `;

            if (!records.length) {
                return res.status(404).json({
                    success: false,
                    message: "Supplier product not found."
                });
            }

            clearPublicCache();

            return res.json({
                success: true,
                message: status === "approved"
                    ? "Supplier product approved successfully."
                    : "Supplier product rejected.",
                approval_status: status,
                final_selling_price: finalPrice,
                bazar_ghor_profit_percentage: profitPercent
            });
        } catch (error) {
            console.error("Supplier product approval error:", error);

            return res.status(500).json({
                success: false,
                message: "Could not update product approval."
            });
        }
    });

    // =========================================================
    // SHARED SAFE DELETE FUNCTION
    // =========================================================

    async function safelyDeleteSupplierProduct(
        id,
        deletedNote,
        supplierId = null
    ) {
        const result = supplierId === null
            ? await sql`
                UPDATE supplier_products
                SET
                    approval_status = 'rejected',
                    admin_approval_note = ${deletedNote},
                    updated_at = NOW()
                WHERE id = ${id}
                AND COALESCE(admin_approval_note, '') NOT IN (
                    ${DELETED_BY_ADMIN},
                    ${DELETED_BY_SUPPLIER},
                    ${LEGACY_DELETED_NOTE}
                )
                RETURNING id, product_id
            `
            : await sql`
                UPDATE supplier_products
                SET
                    approval_status = 'rejected',
                    admin_approval_note = ${deletedNote},
                    updated_at = NOW()
                WHERE id = ${id}
                AND supplier_id = ${supplierId}
                AND COALESCE(admin_approval_note, '') NOT IN (
                    ${DELETED_BY_ADMIN},
                    ${DELETED_BY_SUPPLIER},
                    ${LEGACY_DELETED_NOTE}
                )
                RETURNING id, product_id
            `;

        if (!result.length) {
            return false;
        }

        await sql`
            UPDATE products
            SET
                is_active = FALSE,
                updated_at = NOW()
            WHERE id = ${result[0].product_id}
            AND NOT EXISTS (
                SELECT 1
                FROM supplier_products other_sp
                WHERE other_sp.product_id = products.id
                AND other_sp.id <> ${result[0].id}
                AND other_sp.approval_status = 'approved'
                AND COALESCE(other_sp.admin_approval_note, '') NOT IN (
                    ${DELETED_BY_ADMIN},
                    ${DELETED_BY_SUPPLIER},
                    ${LEGACY_DELETED_NOTE}
                )
            )
        `;

        clearPublicCache();

        return true;
    }

    // =========================================================
    // ADMIN: DELETE SUPPLIER PRODUCT
    // =========================================================

    router.delete("/supplier-products/:id", requireAdmin, async (req, res) => {
        try {
            if (!validId(req.params.id)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid supplier product ID."
                });
            }

            const deleted = await safelyDeleteSupplierProduct(
                req.params.id,
                DELETED_BY_ADMIN
            );

            if (!deleted) {
                return res.status(404).json({
                    success: false,
                    message: "Supplier product not found or already deleted."
                });
            }

            return res.json({
                success: true,
                message: "Supplier product deleted successfully."
            });
        } catch (error) {
            console.error("Admin delete supplier product error:", error);

            return res.status(500).json({
                success: false,
                message: "Could not delete supplier product."
            });
        }
    });

    // =========================================================
    // SUPPLIER: GET OWN NON-DELETED PRODUCTS
    // =========================================================

    router.get("/supplier/my-products", requireSupplier, requirePermission("products:write-own"), async (req, res) => {
        try {
            const records = await sql`
                SELECT
                    sp.id,
                    sp.product_id,
                    sp.supplier_cost AS purchase_price,
                    sp.selling_price,
                    sp.delivery_cost,
                    sp.other_cost,
                    sp.stock_available AS supplier_stock_quantity,
                    sp.sku AS supplier_sku,
                    sp.proposed_selling_price,
                    sp.approval_status,
                    sp.admin_approval_note,
                    sp.created_at,
                    p.name AS product_name,
                    p.description,
                    p.image_url,
                    p.image_urls,
                    p.price AS public_selling_price,
                    COALESCE(p.category, '') AS category,
                    NULL::text AS notes,
                    TRUE AS is_available,
                    p.is_active AS is_active
                FROM supplier_products sp
                JOIN products p ON p.id = sp.product_id
                WHERE sp.supplier_id = ${req.supplier.id}
                AND COALESCE(sp.admin_approval_note, '') NOT IN (
                    ${DELETED_BY_ADMIN},
                    ${DELETED_BY_SUPPLIER},
                    ${LEGACY_DELETED_NOTE}
                )
                ORDER BY sp.id DESC
            `;

            const productIds = [...new Set(records.map(r => r.product_id).filter(Boolean))];
            const linksByProduct = new Map();
            if (productIds.length > 0) {
                const links = await sql`
                    SELECT * FROM product_links
                    WHERE product_id = ANY(${productIds})
                    ORDER BY sort_order ASC, id ASC
                `;
                for (const l of links) {
                    const key = String(l.product_id);
                    if (!linksByProduct.has(key)) linksByProduct.set(key, []);
                    linksByProduct.get(key).push(l);
                }
            }

            const enriched = records.map(r => ({
                ...r,
                links: linksByProduct.get(String(r.product_id)) || []
            }));

            res.setHeader("Cache-Control", "no-store");

            return res.json({
                success: true,
                products: enriched
            });
        } catch (error) {
            console.error("Supplier own products error:", error);

            return res.status(500).json({
                success: false,
                message: "Could not load your products."
            });
        }
    });

    // =========================================================
    // SUPPLIER: DELETE OWN PRODUCT
    // =========================================================

    router.delete("/supplier/my-products/:id", requireSupplier, requirePermission("products:write-own"), async (req, res) => {
        try {
            if (!validId(req.params.id)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid product ID."
                });
            }

            const deleted = await safelyDeleteSupplierProduct(
                req.params.id,
                DELETED_BY_SUPPLIER,
                req.supplier.id
            );

            if (!deleted) {
                return res.status(404).json({
                    success: false,
                    message: "Product not found or you do not have permission to delete it."
                });
            }

            return res.json({
                success: true,
                message: "Your product has been deleted successfully."
            });
        } catch (error) {
            console.error("Supplier delete product error:", error);

            return res.status(500).json({
                success: false,
                message: "Could not delete your product."
            });
        }
    });

    // =========================================================
    // SUPPLIER: ADD NEW PRODUCT (Gallery max 4 + Links max 25)
    // =========================================================

    router.post("/supplier/my-products", requireSupplier, requirePermission("products:write-own"), async (req, res) => {
        try {
            const validation = validateSupplierProduct(req.body);

            if (validation.error) {
                return res.status(400).json({
                    success: false,
                    message: validation.error
                });
            }

            const d = validation.data;

            if (req.supplier.is_marketplace_seller) {
                const restrictedPattern = /\b(firearms?|guns?|ammunition|weapons?|switchblades?|tasers?|pepper\s*spray|narcotics?|recreational\s*drugs?|marijuana|cannabis|alcohol|liquor|tobacco|cigarettes?|vapes?|nicotine|gambling|betting|pornography|adult\s*products?)\b/i;
                if (restrictedPattern.test([d.name, d.category, d.description].join(" "))) {
                    return res.status(400).json({
                        success: false,
                        message: "This product type is not allowed on BAZAR GHOR."
                    });
                }
            }



            const result = await sql`
                WITH new_product AS (
                    INSERT INTO products (
                        name, description, price,
                        stock_quantity, image_url, image_urls, category, supplier_id, is_active
                    )
                    VALUES (
                        ${d.name},
                        ${d.description || null},
                        ${d.proposedPrice},
                        ${d.stock},
                        ${d.imageUrl},
                        ${JSON.stringify(d.imageUrls)}::jsonb,
                        ${d.category || null},
                        ${req.supplier.id},
                        FALSE
                    )
                    RETURNING id
                ),
                new_supplier_product AS (
                    INSERT INTO supplier_products (
                        supplier_id, product_id, supplier_cost,
                        selling_price, delivery_cost, other_cost,
                        stock_available, sku, proposed_selling_price,
                        approval_status, bazar_ghor_profit_percentage
                    )
                    SELECT
                        ${req.supplier.id},
                        id,
                        ${d.purchasePrice},
                        ${d.proposedPrice},
                        ${d.deliveryCost},
                        ${d.otherCost},
                        ${d.stock},
                        ${d.sku || null},
                        ${d.proposedPrice},
                        ${"pending"},
                        0
                    FROM new_product
                    RETURNING id, product_id
                )
                SELECT id, product_id
                FROM new_supplier_product
            `;

            if (Array.isArray(d.links)) {
                await syncProductLinks(result[0].product_id, d.links, "supplier", req.supplier.id);
            }

            await sql`INSERT INTO categories (name) VALUES (${d.category}) ON CONFLICT DO NOTHING`;
            clearPublicCache("categories");

            return res.status(201).json({
                success: true,
                message: "পণ্য জমা হয়েছে। Admin অনুমোদন করলে Business Store-এ প্রকাশ হবে।",
                id: result[0].id,
                product_id: result[0].product_id
            });
        } catch (error) {
            console.error("Supplier add product error:", error);

            return res.status(500).json({
                success: false,
                message: "Could not submit your product."
            });
        }
    });

    // =========================================================
    // SUPPLIER: UPDATE OWN PRODUCT
    // =========================================================

    router.put("/supplier/my-products/:id", requireSupplier, requirePermission("products:write-own"), async (req, res) => {
        try {
            if (!validId(req.params.id)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid product ID."
                });
            }

            const validation = validateSupplierProduct(req.body);

            if (validation.error) {
                return res.status(400).json({
                    success: false,
                    message: validation.error
                });
            }

            const existing = await sql`
                SELECT sp.id, sp.product_id, sp.approval_status
                FROM supplier_products sp
                WHERE sp.id = ${req.params.id}
                AND sp.supplier_id = ${req.supplier.id}
                AND COALESCE(sp.admin_approval_note, '') NOT IN (
                    ${DELETED_BY_ADMIN},
                    ${DELETED_BY_SUPPLIER},
                    ${LEGACY_DELETED_NOTE}
                )
                LIMIT 1
            `;

            if (!existing.length) {
                return res.status(404).json({
                    success: false,
                    message: "Product not found or you do not have permission to edit it."
                });
            }

            const d = validation.data;

            if (req.supplier.is_marketplace_seller) {
                const restrictedPattern = /\b(firearms?|guns?|ammunition|weapons?|switchblades?|tasers?|pepper\s*spray|narcotics?|recreational\s*drugs?|marijuana|cannabis|alcohol|liquor|tobacco|cigarettes?|vapes?|nicotine|gambling|betting|pornography|adult\s*products?)\b/i;
                if (restrictedPattern.test([d.name, d.category, d.description].join(" "))) {
                    return res.status(400).json({
                        success: false,
                        message: "This product type is not allowed on BAZAR GHOR."
                    });
                }
            }


            const target = existing[0];

            await sql`
                UPDATE supplier_products
                SET
                    supplier_cost = ${d.purchasePrice},
                    delivery_cost = ${d.deliveryCost},
                    other_cost = ${d.otherCost},
                    stock_available = ${d.stock},
                    sku = ${d.sku || null},
                    proposed_selling_price = ${d.proposedPrice},
                    selling_price = CASE
                        WHEN approval_status = 'approved' THEN selling_price
                        ELSE ${d.proposedPrice}
                    END,
                    updated_at = NOW()
                WHERE id = ${target.id}
            `;

            await sql`
                UPDATE products
                SET
                    name = ${d.name},
                    description = ${d.description || null},
                    category = ${d.category || null},
                    image_url = ${d.imageUrl},
                    image_urls = ${JSON.stringify(d.imageUrls)}::jsonb,
                    supplier_id = COALESCE(supplier_id, ${req.supplier.id}),
                    stock_quantity = CASE
                        WHEN ${target.approval_status} = 'approved' THEN ${d.stock}
                        ELSE stock_quantity
                    END,
                    updated_at = NOW()
                WHERE id = ${target.product_id}
            `;

            if (Array.isArray(d.links)) {
                await syncProductLinks(target.product_id, d.links, "supplier", req.supplier.id);
            }

            await sql`INSERT INTO categories (name) VALUES (${d.category}) ON CONFLICT DO NOTHING`;
            clearPublicCache();

            return res.json({
                success: true,
                message: "Your product has been updated successfully."
            });
        } catch (error) {
            console.error("Supplier update product error:", error);

            return res.status(500).json({
                success: false,
                message: "Could not update your product."
            });
        }
    });

    // =========================================================
    // SUPPLIER: UPDATE ORDER DELIVERY PROGRESS
    // =========================================================

    router.patch("/supplier/orders/:orderId/delivery-status", requireSupplier, requirePermission("orders:update-own"), async (req, res) => {
        try {
            if (!validId(req.params.orderId)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid order ID."
                });
            }

            const status = String(req.body?.delivery_status || req.body?.status || "")
                .trim()
                .toLowerCase();
            const note = String(req.body?.note || "").trim().slice(0, 1000);

            if (!DELIVERY_STATUSES.includes(status)) {
                return res.status(400).json({
                    success: false,
                    message: "Allowed statuses: preparing, ready_for_dispatch, shipped, delivered."
                });
            }

            const orders = await sql`
                SELECT o.id, o.supplier_id, o.approval_status, o.status,
                       o.delivery_status, o.supplier_progress
                FROM orders o
                WHERE o.id = ${req.params.orderId}
                  AND o.supplier_id = ${req.supplier.id}
                  AND NOT EXISTS (
                      SELECT 1
                      FROM order_items other_item
                      INNER JOIN products other_product ON other_product.id = other_item.product_id
                      WHERE other_item.order_id = o.id
                        AND other_product.supplier_id IS NOT NULL
                        AND other_product.supplier_id <> ${req.supplier.id}
                  )
                LIMIT 1
            `;

            if (!orders.length) {
                return res.status(404).json({
                    success: false,
                    message: "Order not found or not assigned to your supplier account."
                });
            }

            const order = orders[0];
            if (order.approval_status === "rejected" || order.status === "cancelled") {
                return res.status(400).json({
                    success: false,
                    message: "Cannot update a rejected or cancelled order."
                });
            }

            const updated = await sql`
                UPDATE orders
                SET
                    supplier_progress = ${status},
                    supplier_note = ${note || null},
                    supplier_updated_at = NOW(),
                    delivery_status = ${status === "preparing" ? "processing" : status},
                    delivery_updated_at = NOW(),
                    delivered_at = CASE
                        WHEN ${status} = 'delivered' THEN COALESCE(delivered_at, NOW())
                        ELSE delivered_at
                    END
                WHERE id = ${order.id}
                RETURNING id, order_number, status, approval_status, delivery_status, supplier_progress, supplier_note, supplier_updated_at, tracking_number
            `;

            await sql`
                INSERT INTO order_events (order_id, event_type, old_value, new_value, note, actor)
                VALUES (
                    ${order.id},
                    'supplier_delivery_progress',
                    ${order.supplier_progress || order.delivery_status},
                    ${status},
                    ${note || `Supplier updated status to ${status}`},
                    ${`supplier:${req.supplier.id}`}
                )
            `;

            return res.json({
                success: true,
                message: "Order delivery progress updated.",
                order: updated[0]
            });
        } catch (error) {
            console.error("Supplier order delivery status error:", error);

            return res.status(500).json({
                success: false,
                message: "Could not update order delivery progress."
            });
        }
    });

    return router;
}

module.exports = createSupplierProductsRouter;