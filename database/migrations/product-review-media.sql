-- BAZAR GHOR verified customer review media support
-- Safe to run more than once.

ALTER TABLE product_reviews
    ADD COLUMN IF NOT EXISTS photo_url TEXT;

ALTER TABLE product_reviews
    ADD COLUMN IF NOT EXISTS order_item_id BIGINT;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'product_reviews_order_item_id_fkey'
    ) THEN
        ALTER TABLE product_reviews
            ADD CONSTRAINT product_reviews_order_item_id_fkey
            FOREIGN KEY (order_item_id)
            REFERENCES order_items(id)
            ON DELETE SET NULL;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_product_reviews_order_item
    ON product_reviews(order_item_id);
