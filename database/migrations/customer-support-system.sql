-- =========================================================
-- BAZAR GHOR - CUSTOMER SUPPORT & TICKET SYSTEM
-- PostgreSQL / Neon
-- =========================================================

CREATE TABLE IF NOT EXISTS support_tickets (
    id BIGSERIAL PRIMARY KEY,

    ticket_number VARCHAR(40) NOT NULL UNIQUE,

    customer_id BIGINT NOT NULL,

    order_id BIGINT,

    subject VARCHAR(200) NOT NULL,

    category VARCHAR(40) NOT NULL DEFAULT 'general',

    priority VARCHAR(20) NOT NULL DEFAULT 'normal',

    status VARCHAR(30) NOT NULL DEFAULT 'open',

    assigned_admin_id BIGINT,

    last_message_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    resolved_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT support_category_valid
    CHECK (
        category IN (
            'order',
            'payment',
            'delivery',
            'product',
            'refund',
            'account',
            'general'
        )
    ),

    CONSTRAINT support_priority_valid
    CHECK (
        priority IN (
            'low',
            'normal',
            'high',
            'urgent'
        )
    ),

    CONSTRAINT support_status_valid
    CHECK (
        status IN (
            'open',
            'in_progress',
            'waiting',
            'resolved',
            'closed'
        )
    )
);

CREATE INDEX IF NOT EXISTS idx_support_tickets_customer
ON support_tickets(customer_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_support_tickets_status
ON support_tickets(status, priority);

CREATE INDEX IF NOT EXISTS idx_support_tickets_order
ON support_tickets(order_id);


-- =========================================================
-- SUPPORT CONVERSATION MESSAGES
-- =========================================================

CREATE TABLE IF NOT EXISTS support_ticket_messages (
    id BIGSERIAL PRIMARY KEY,

    ticket_id BIGINT NOT NULL
        REFERENCES support_tickets(id)
        ON DELETE CASCADE,

    sender_type VARCHAR(20) NOT NULL,

    sender_id BIGINT,

    message TEXT NOT NULL,

    is_internal BOOLEAN NOT NULL DEFAULT FALSE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT support_sender_valid
    CHECK (
        sender_type IN (
            'customer',
            'admin',
            'system'
        )
    ),

    CONSTRAINT internal_message_admin_only
    CHECK (
        is_internal = FALSE OR sender_type = 'admin'
    )
);

CREATE INDEX IF NOT EXISTS idx_support_messages_ticket
ON support_ticket_messages(ticket_id, created_at ASC);


-- =========================================================
-- SUPPORT TICKET ATTACHMENTS METADATA
-- Store file references only; validate and upload files
-- through a secure backend before enabling attachments.
-- =========================================================

CREATE TABLE IF NOT EXISTS support_ticket_attachments (
    id BIGSERIAL PRIMARY KEY,

    ticket_id BIGINT NOT NULL
        REFERENCES support_tickets(id)
        ON DELETE CASCADE,

    message_id BIGINT
        REFERENCES support_ticket_messages(id)
        ON DELETE CASCADE,

    file_name VARCHAR(255) NOT NULL,

    file_reference TEXT NOT NULL,

    mime_type VARCHAR(120),

    file_size_bytes BIGINT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT support_attachment_size_valid
    CHECK (
        file_size_bytes IS NULL OR file_size_bytes >= 0
    )
);

CREATE INDEX IF NOT EXISTS idx_support_attachments_ticket
ON support_ticket_attachments(ticket_id);


-- =========================================================
-- MIGRATION RECORD
-- =========================================================

CREATE TABLE IF NOT EXISTS bazar_ghor_support_migrations (
    migration_name VARCHAR(150) PRIMARY KEY,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO bazar_ghor_support_migrations(migration_name)
VALUES ('customer-support-ticket-system')
ON CONFLICT (migration_name) DO NOTHING;

-- IMPORTANT:
-- Migration has NOT been executed.
-- Customer/admin foreign keys must be matched to the
-- existing database schema before production integration.