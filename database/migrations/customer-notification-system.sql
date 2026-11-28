-- =========================================================
-- BAZAR GHOR - CUSTOMER NOTIFICATION SYSTEM
-- PostgreSQL / Neon
-- =========================================================

CREATE TABLE IF NOT EXISTS customer_notifications (
    id BIGSERIAL PRIMARY KEY,

    customer_id BIGINT NOT NULL,

    order_id BIGINT,

    notification_type VARCHAR(50) NOT NULL,

    title VARCHAR(200) NOT NULL,

    message TEXT NOT NULL,

    channel VARCHAR(30) NOT NULL DEFAULT 'in_app',

    is_read BOOLEAN NOT NULL DEFAULT FALSE,

    sent_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT notification_type_valid
    CHECK (
        notification_type IN (
            'order_confirmation',
            'order_processing',
            'order_shipped',
            'order_delivered',
            'order_cancelled',
            'payment_update',
            'promotion',
            'general'
        )
    ),

    CONSTRAINT notification_channel_valid
    CHECK (
        channel IN (
            'in_app',
            'email',
            'sms',
            'whatsapp'
        )
    )
);

CREATE INDEX IF NOT EXISTS idx_customer_notifications_customer
ON customer_notifications(customer_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_customer_notifications_unread
ON customer_notifications(customer_id, is_read);

CREATE INDEX IF NOT EXISTS idx_customer_notifications_order
ON customer_notifications(order_id);


-- =========================================================
-- NOTIFICATION DELIVERY ATTEMPTS
-- =========================================================

CREATE TABLE IF NOT EXISTS notification_delivery_logs (
    id BIGSERIAL PRIMARY KEY,

    notification_id BIGINT NOT NULL
        REFERENCES customer_notifications(id)
        ON DELETE CASCADE,

    delivery_channel VARCHAR(30) NOT NULL,

    delivery_status VARCHAR(30) NOT NULL DEFAULT 'pending',

    provider_reference VARCHAR(180),

    error_message TEXT,

    attempted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT delivery_channel_valid
    CHECK (
        delivery_channel IN (
            'email',
            'sms',
            'whatsapp'
        )
    ),

    CONSTRAINT delivery_status_valid
    CHECK (
        delivery_status IN (
            'pending',
            'sent',
            'delivered',
            'failed'
        )
    )
);

CREATE INDEX IF NOT EXISTS idx_notification_delivery_logs
ON notification_delivery_logs(notification_id, attempted_at DESC);


-- =========================================================
-- MIGRATION RECORD
-- =========================================================

CREATE TABLE IF NOT EXISTS bazar_ghor_notification_migrations (
    migration_name VARCHAR(150) PRIMARY KEY,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO bazar_ghor_notification_migrations(migration_name)
VALUES ('customer-notification-system')
ON CONFLICT (migration_name) DO NOTHING;

-- IMPORTANT:
-- Migration has NOT been executed.
-- Connect customer_id to the real customer table only
-- after verifying its existing schema.