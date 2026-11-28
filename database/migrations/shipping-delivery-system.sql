-- =========================================================
-- BAZAR GHOR - SHIPPING & DELIVERY SYSTEM
-- PostgreSQL / Neon
-- Review schema before executing this migration.
-- =========================================================

CREATE TABLE IF NOT EXISTS shipping_zones (
    id BIGSERIAL PRIMARY KEY,
    zone_name VARCHAR(120) NOT NULL,
    country VARCHAR(80) NOT NULL DEFAULT 'Bangladesh',
    city VARCHAR(120) NOT NULL,
    area VARCHAR(150),
    shipping_charge NUMERIC(12,2) NOT NULL DEFAULT 0,
    free_delivery_minimum NUMERIC(12,2),
    estimated_min_days INTEGER NOT NULL DEFAULT 2,
    estimated_max_days INTEGER NOT NULL DEFAULT 5,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT shipping_charge_nonnegative
        CHECK (shipping_charge >= 0),

    CONSTRAINT shipping_minimum_nonnegative
        CHECK (
            free_delivery_minimum IS NULL
            OR free_delivery_minimum >= 0
        ),

    CONSTRAINT shipping_days_valid
        CHECK (
            estimated_min_days >= 0
            AND estimated_max_days >= estimated_min_days
        )
);

CREATE INDEX IF NOT EXISTS idx_shipping_zones_city
ON shipping_zones(city);

CREATE INDEX IF NOT EXISTS idx_shipping_zones_active
ON shipping_zones(is_active);


-- =========================================================
-- COURIER SERVICES
-- =========================================================

CREATE TABLE IF NOT EXISTS shipping_couriers (
    id BIGSERIAL PRIMARY KEY,
    courier_name VARCHAR(120) NOT NULL,
    tracking_url_template TEXT,
    support_phone VARCHAR(40),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- =========================================================
-- ORDER SHIPMENTS
-- No foreign key to orders until the actual order schema
-- has been checked and matched.
-- =========================================================

CREATE TABLE IF NOT EXISTS order_shipments (
    id BIGSERIAL PRIMARY KEY,
    order_id BIGINT NOT NULL,
    courier_id BIGINT REFERENCES shipping_couriers(id)
        ON DELETE SET NULL,
    tracking_number VARCHAR(180),
    shipment_status VARCHAR(30) NOT NULL DEFAULT 'pending',
    shipped_at TIMESTAMPTZ,
    delivered_at TIMESTAMPTZ,
    delivery_note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT shipment_status_valid
        CHECK (
            shipment_status IN (
                'pending',
                'processing',
                'shipped',
                'in_transit',
                'out_for_delivery',
                'delivered',
                'failed',
                'returned',
                'cancelled'
            )
        )
);

CREATE INDEX IF NOT EXISTS idx_shipments_order
ON order_shipments(order_id);

CREATE INDEX IF NOT EXISTS idx_shipments_status
ON order_shipments(shipment_status);

CREATE INDEX IF NOT EXISTS idx_shipments_tracking
ON order_shipments(tracking_number);


-- =========================================================
-- MIGRATION RECORD
-- =========================================================

CREATE TABLE IF NOT EXISTS bazar_ghor_shipping_migrations (
    migration_name VARCHAR(150) PRIMARY KEY,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO bazar_ghor_shipping_migrations (migration_name)
VALUES ('shipping-delivery-system')
ON CONFLICT (migration_name) DO NOTHING;

-- IMPORTANT:
-- This file has NOT been executed automatically.