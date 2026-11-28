-- =========================================================
-- BAZAR GHOR - ORDER TRACKING SYSTEM
-- PostgreSQL / Neon
--
-- IMPORTANT:
-- Review the existing orders table before connecting
-- these tables to real orders.
-- =========================================================

CREATE TABLE IF NOT EXISTS order_tracking_events (
    id BIGSERIAL PRIMARY KEY,

    order_id BIGINT NOT NULL,

    status VARCHAR(40) NOT NULL,

    description TEXT,

    location VARCHAR(180),

    event_time TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT tracking_status_valid
    CHECK (
        status IN (
            'pending',
            'confirmed',
            'processing',
            'packed',
            'shipped',
            'in_transit',
            'out_for_delivery',
            'delivered',
            'cancelled',
            'returned',
            'failed'
        )
    )
);

CREATE INDEX IF NOT EXISTS idx_tracking_events_order
ON order_tracking_events(order_id, event_time DESC);


-- =========================================================
-- CUSTOMER TRACKING LOOKUP RECORDS
-- =========================================================

CREATE TABLE IF NOT EXISTS order_tracking_details (
    id BIGSERIAL PRIMARY KEY,

    order_id BIGINT NOT NULL UNIQUE,

    tracking_number VARCHAR(180) UNIQUE,

    courier_name VARCHAR(120),

    estimated_delivery_date DATE,

    current_status VARCHAR(40) NOT NULL DEFAULT 'pending',

    last_updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT tracking_details_status_valid
    CHECK (
        current_status IN (
            'pending',
            'confirmed',
            'processing',
            'packed',
            'shipped',
            'in_transit',
            'out_for_delivery',
            'delivered',
            'cancelled',
            'returned',
            'failed'
        )
    )
);

CREATE INDEX IF NOT EXISTS idx_tracking_details_number
ON order_tracking_details(tracking_number);


-- =========================================================
-- MIGRATION RECORD
-- =========================================================

CREATE TABLE IF NOT EXISTS bazar_ghor_tracking_migrations (
    migration_name VARCHAR(150) PRIMARY KEY,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO bazar_ghor_tracking_migrations(migration_name)
VALUES ('advanced-order-tracking-system')
ON CONFLICT (migration_name) DO NOTHING;

-- Migration is not executed automatically.
-- No foreign key to orders until the real schema is verified.