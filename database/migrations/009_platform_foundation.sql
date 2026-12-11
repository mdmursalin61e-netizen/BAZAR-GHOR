-- BAZAR GHOR Phase 1: platform roles, password reset, and media metadata.
-- Additive only. Never drops, truncates, or resets production records.
-- Take and verify a Neon backup before running this file against production.
BEGIN;

CREATE TABLE IF NOT EXISTS platform_roles (
    role_code VARCHAR(30) PRIMARY KEY,
    description VARCHAR(255) NOT NULL
);
INSERT INTO platform_roles (role_code, description)
VALUES
    ('customer', 'Customer storefront permissions'),
    ('seller', 'Approved marketplace seller permissions'),
    ('support', 'Restricted customer support permissions'),
    ('admin', 'Full platform administration permissions')
ON CONFLICT (role_code) DO NOTHING;

CREATE TABLE IF NOT EXISTS customer_role_assignments (
    customer_id BIGINT NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
    role_code VARCHAR(30) NOT NULL REFERENCES platform_roles(role_code) ON DELETE RESTRICT,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (customer_id, role_code),
    CONSTRAINT customer_role_assignment_allowed CHECK (role_code IN ('customer', 'seller'))
);
CREATE INDEX IF NOT EXISTS idx_customer_roles_role
    ON customer_role_assignments (role_code, customer_id);

CREATE TABLE IF NOT EXISTS admin_role_assignments (
    admin_id BIGINT NOT NULL REFERENCES admins(id) ON DELETE RESTRICT,
    role_code VARCHAR(30) NOT NULL REFERENCES platform_roles(role_code) ON DELETE RESTRICT,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (admin_id, role_code),
    CONSTRAINT admin_role_assignment_allowed CHECK (role_code IN ('support', 'admin'))
);
CREATE INDEX IF NOT EXISTS idx_admin_roles_role
    ON admin_role_assignments (role_code, admin_id);

-- Assign the base role without modifying existing customer records.
INSERT INTO customer_role_assignments (customer_id, role_code)
SELECT id, 'customer' FROM customers
ON CONFLICT (customer_id, role_code) DO NOTHING;

-- Only currently approved and linked marketplace sellers receive the seller role.
INSERT INTO customer_role_assignments (customer_id, role_code)
SELECT customer_id, 'seller'
FROM marketplace_seller_profiles
WHERE status = 'approved' AND supplier_id IS NOT NULL
ON CONFLICT (customer_id, role_code) DO NOTHING;

INSERT INTO admin_role_assignments (admin_id, role_code)
SELECT id, CASE WHEN LOWER(COALESCE(role, 'admin')) = 'support' THEN 'support' ELSE 'admin' END
FROM admins
WHERE is_active = TRUE
ON CONFLICT (admin_id, role_code) DO NOTHING;

CREATE TABLE IF NOT EXISTS password_reset_tokens (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    customer_id BIGINT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    token_hash CHAR(64) NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_password_reset_customer_active
    ON password_reset_tokens (customer_id, expires_at DESC)
    WHERE used_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_password_reset_expiry
    ON password_reset_tokens (expires_at);

CREATE TABLE IF NOT EXISTS media_assets (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    storage_provider VARCHAR(40) NOT NULL,
    storage_key TEXT NOT NULL UNIQUE,
    public_url TEXT NOT NULL,
    owner_type VARCHAR(30) NOT NULL,
    owner_id BIGINT,
    original_filename VARCHAR(255),
    content_type VARCHAR(120) NOT NULL,
    byte_size BIGINT NOT NULL CHECK (byte_size >= 0),
    checksum_sha256 CHAR(64),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT media_asset_owner_type_allowed
        CHECK (owner_type IN ('product', 'seller', 'customer', 'banner', 'support', 'other'))
);
CREATE INDEX IF NOT EXISTS idx_media_assets_owner
    ON media_assets (owner_type, owner_id, created_at DESC);
COMMIT;
