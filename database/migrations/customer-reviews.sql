-- =====================================================
-- BAZAR GHOR
-- CUSTOMER REVIEWS AND RATINGS SYSTEM
-- PostgreSQL / Neon
-- =====================================================

BEGIN;

-- -----------------------------------------------------
-- 1. PRODUCT REVIEWS
-- -----------------------------------------------------

CREATE TABLE IF NOT EXISTS product_reviews (

    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    product_id BIGINT NOT NULL,

    customer_id BIGINT NOT NULL,

    rating SMALLINT NOT NULL
        CHECK (rating BETWEEN 1 AND 5),

    review_title VARCHAR(150),

    review_text TEXT NOT NULL,

    status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'approved', 'rejected')),

    is_verified_purchase BOOLEAN NOT NULL DEFAULT FALSE,

    admin_reply TEXT,

    replied_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (product_id, customer_id)

);

-- -----------------------------------------------------
-- 2. REVIEW INDEXES
-- -----------------------------------------------------

CREATE INDEX IF NOT EXISTS
idx_product_reviews_product
ON product_reviews(product_id);

CREATE INDEX IF NOT EXISTS
idx_product_reviews_customer
ON product_reviews(customer_id);

CREATE INDEX IF NOT EXISTS
idx_product_reviews_status
ON product_reviews(status);

CREATE INDEX IF NOT EXISTS
idx_product_reviews_created
ON product_reviews(created_at DESC);

-- -----------------------------------------------------
-- 3. REVIEW REPORTS
-- -----------------------------------------------------

CREATE TABLE IF NOT EXISTS product_review_reports (

    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    review_id BIGINT NOT NULL
        REFERENCES product_reviews(id)
        ON DELETE CASCADE,

    customer_id BIGINT NOT NULL,

    reason VARCHAR(100) NOT NULL,

    details TEXT,

    status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'reviewed', 'dismissed')),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (review_id, customer_id)

);

CREATE INDEX IF NOT EXISTS
idx_review_reports_status
ON product_review_reports(status);

-- -----------------------------------------------------
-- 4. REVIEW HELPFUL VOTES
-- -----------------------------------------------------

CREATE TABLE IF NOT EXISTS product_review_votes (

    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    review_id BIGINT NOT NULL
        REFERENCES product_reviews(id)
        ON DELETE CASCADE,

    customer_id BIGINT NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (review_id, customer_id)

);

CREATE INDEX IF NOT EXISTS
idx_review_votes_review
ON product_review_votes(review_id);

-- -----------------------------------------------------
-- 5. REVIEW SUMMARY VIEW
-- Only approved reviews are included.
-- -----------------------------------------------------

CREATE OR REPLACE VIEW product_review_summary AS

SELECT

    product_id,

    COUNT(*) AS total_reviews,

    ROUND(AVG(rating)::NUMERIC, 2) AS average_rating,

    COUNT(*) FILTER (WHERE rating = 5) AS five_star,

    COUNT(*) FILTER (WHERE rating = 4) AS four_star,

    COUNT(*) FILTER (WHERE rating = 3) AS three_star,

    COUNT(*) FILTER (WHERE rating = 2) AS two_star,

    COUNT(*) FILTER (WHERE rating = 1) AS one_star

FROM product_reviews

WHERE status = 'approved'

GROUP BY product_id;

COMMIT;