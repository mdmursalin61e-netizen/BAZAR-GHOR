-- BAZAR GHOR verified customer review media support
-- Safe to run more than once.

CREATE TABLE IF NOT EXISTS product_reviews (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    product_id BIGINT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    customer_id BIGINT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    order_item_id BIGINT REFERENCES order_items(id) ON DELETE SET NULL,
    rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
    review_title VARCHAR(150),
    review_text TEXT NOT NULL,
    photo_url TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'approved', 'rejected')),
    is_verified_purchase BOOLEAN NOT NULL DEFAULT FALSE,
    admin_reply TEXT,
    replied_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (product_id, customer_id)
);

ALTER TABLE product_reviews
    ADD COLUMN IF NOT EXISTS photo_url TEXT;

ALTER TABLE product_reviews
    ADD COLUMN IF NOT EXISTS order_item_id BIGINT;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'product_reviews_order_item_id_fkey'
    ) THEN
        ALTER TABLE product_reviews
            ADD CONSTRAINT product_reviews_order_item_id_fkey
            FOREIGN KEY (order_item_id)
            REFERENCES order_items(id)
            ON DELETE SET NULL;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_product_reviews_product
    ON product_reviews(product_id);
CREATE INDEX IF NOT EXISTS idx_product_reviews_customer
    ON product_reviews(customer_id);
CREATE INDEX IF NOT EXISTS idx_product_reviews_status
    ON product_reviews(status);
CREATE INDEX IF NOT EXISTS idx_product_reviews_order_item
    ON product_reviews(order_item_id);
