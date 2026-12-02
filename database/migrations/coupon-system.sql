-- ============================================
-- BAZAR GHOR COUPON MANAGEMENT SYSTEM
-- PostgreSQL / Neon
-- ============================================

BEGIN;

CREATE TABLE IF NOT EXISTS coupons (

    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    code VARCHAR(50) NOT NULL UNIQUE,

    description VARCHAR(255),

    discount_type VARCHAR(20) NOT NULL
        CHECK (discount_type IN ('percentage', 'fixed')),

    discount_value NUMERIC(12,2) NOT NULL
        CHECK (discount_value > 0),

    minimum_order_amount NUMERIC(12,2) NOT NULL DEFAULT 0
        CHECK (minimum_order_amount >= 0),

    maximum_discount NUMERIC(12,2),

    usage_limit INTEGER,

    usage_count INTEGER NOT NULL DEFAULT 0,

    starts_at TIMESTAMPTZ,

    expires_at TIMESTAMPTZ,

    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CHECK (
        maximum_discount IS NULL OR maximum_discount > 0
    ),

    CHECK (
        usage_limit IS NULL OR usage_limit > 0
    ),

    CHECK (
        usage_count >= 0
    ),

    CHECK (
        expires_at IS NULL
        OR starts_at IS NULL
        OR expires_at > starts_at
    ),

    CHECK (
        discount_type <> 'percentage'
        OR discount_value <= 100
    )

);

CREATE INDEX IF NOT EXISTS
idx_coupons_code
ON coupons(code);

CREATE INDEX IF NOT EXISTS
idx_coupons_active
ON coupons(is_active);

CREATE INDEX IF NOT EXISTS
idx_coupons_expiry
ON coupons(expires_at);

-- ============================================
-- COUPON REDEMPTION RECORDS
-- ============================================

CREATE TABLE IF NOT EXISTS coupon_redemptions (

    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    coupon_id BIGINT NOT NULL
        REFERENCES coupons(id)
        ON DELETE RESTRICT,

    customer_id BIGINT NOT NULL,

    order_id BIGINT NOT NULL,

    discount_amount NUMERIC(12,2) NOT NULL
        CHECK (discount_amount >= 0),

    status VARCHAR(20) NOT NULL DEFAULT 'applied'
        CHECK (status IN ('applied', 'cancelled', 'refunded')),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (coupon_id, order_id)

);

CREATE INDEX IF NOT EXISTS
idx_coupon_redemptions_customer
ON coupon_redemptions(customer_id);

CREATE INDEX IF NOT EXISTS
idx_coupon_redemptions_coupon
ON coupon_redemptions(coupon_id);

COMMIT;