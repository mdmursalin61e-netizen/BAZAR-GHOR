-- =========================================================
-- BAZAR GHOR - INVENTORY & STOCK MANAGEMENT
-- PostgreSQL / Neon
-- =========================================================

-- Product inventory settings.
-- product_id intentionally has no FK until the actual
-- products table schema is verified.

CREATE TABLE IF NOT EXISTS product_inventory (
    id BIGSERIAL PRIMARY KEY,

    product_id BIGINT NOT NULL UNIQUE,

    available_quantity INTEGER NOT NULL DEFAULT 0,

    low_stock_threshold INTEGER NOT NULL DEFAULT 5,

    reserved_quantity INTEGER NOT NULL DEFAULT 0,

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT inventory_quantity_valid
        CHECK (available_quantity >= 0),

    CONSTRAINT inventory_threshold_valid
        CHECK (low_stock_threshold >= 0),

    CONSTRAINT inventory_reserved_valid
        CHECK (
            reserved_quantity >= 0
            AND reserved_quantity <= available_quantity
        )
);

CREATE INDEX IF NOT EXISTS idx_inventory_low_stock
ON product_inventory(available_quantity, low_stock_threshold);


-- =========================================================
-- STOCK MOVEMENT HISTORY
-- =========================================================

CREATE TABLE IF NOT EXISTS inventory_stock_movements (
    id BIGSERIAL PRIMARY KEY,

    product_id BIGINT NOT NULL,

    movement_type VARCHAR(30) NOT NULL,

    quantity_change INTEGER NOT NULL,

    quantity_before INTEGER NOT NULL,

    quantity_after INTEGER NOT NULL,

    reference_type VARCHAR(40),

    reference_id BIGINT,

    reason TEXT,

    performed_by BIGINT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT inventory_movement_type_valid
        CHECK (
            movement_type IN (
                'stock_in',
                'stock_out',
                'adjustment',
                'reservation',
                'reservation_release',
                'order_deduction',
                'return'
            )
        ),

    CONSTRAINT inventory_movement_quantity_valid
        CHECK (
            quantity_before >= 0
            AND quantity_after >= 0
            AND quantity_change = quantity_after - quantity_before
        )
);

CREATE INDEX IF NOT EXISTS idx_stock_movements_product
ON inventory_stock_movements(product_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_stock_movements_reference
ON inventory_stock_movements(reference_type, reference_id);


-- =========================================================
-- INVENTORY ALERT HISTORY
-- =========================================================

CREATE TABLE IF NOT EXISTS inventory_alerts (
    id BIGSERIAL PRIMARY KEY,

    product_id BIGINT NOT NULL,

    alert_type VARCHAR(30) NOT NULL,

    quantity_at_alert INTEGER NOT NULL,

    is_resolved BOOLEAN NOT NULL DEFAULT FALSE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    resolved_at TIMESTAMPTZ,

    CONSTRAINT inventory_alert_type_valid
        CHECK (
            alert_type IN (
                'low_stock',
                'out_of_stock',
                'restocked'
            )
        ),

    CONSTRAINT inventory_alert_quantity_valid
        CHECK (quantity_at_alert >= 0)
);

CREATE INDEX IF NOT EXISTS idx_inventory_alerts_product
ON inventory_alerts(product_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_inventory_alerts_open
ON inventory_alerts(is_resolved, alert_type);


-- =========================================================
-- LOW STOCK VIEW
-- =========================================================

CREATE OR REPLACE VIEW product_inventory_status AS
SELECT
    product_id,
    available_quantity,
    reserved_quantity,
    low_stock_threshold,

    CASE
        WHEN available_quantity = 0 THEN 'out_of_stock'
        WHEN available_quantity <= low_stock_threshold THEN 'low_stock'
        ELSE 'in_stock'
    END AS stock_status,

    updated_at

FROM product_inventory;


-- =========================================================
-- MIGRATION RECORD
-- =========================================================

CREATE TABLE IF NOT EXISTS bazar_ghor_inventory_migrations (
    migration_name VARCHAR(150) PRIMARY KEY,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO bazar_ghor_inventory_migrations(migration_name)
VALUES ('advanced-inventory-stock-management')
ON CONFLICT (migration_name) DO NOTHING;


-- IMPORTANT:
-- This migration has NOT been executed.
-- Match product_id to the existing products table first.
-- Existing product stock must be reconciled before integration.