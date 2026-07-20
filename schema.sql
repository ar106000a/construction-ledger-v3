-- Yard Ledger schema (v3) — run this once against your Neon database
-- (Neon SQL Editor, or `psql "$DATABASE_URL" -f schema.sql`)
--
-- v3 changes:
--   * New `products` catalog. Admin defines products once; batches and
--     sales both reference a product instead of a free-text item name.
--   * `inventory_batches` drops item_name/supplier, gains product_id and
--     a human-friendly sequential batch_no ("Batch #14") for FIFO overrides.
--   * `sales` is now product-level (no direct batch_id) — a sale is
--     recorded against a product, and the system decides which batch(es)
--     it draws from (FIFO by default, or a specific batch override).
--   * New `sale_batch_allocations` records exactly which batch(es) a sale
--     drew from, and how much quantity/cost/revenue came from each —
--     this is what keeps per-batch profit (Margins tab) working even
--     though sales are entered at the product level.

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

DO $$ BEGIN
  CREATE TYPE batch_status_enum AS ENUM ('active', 'sold_out');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS products (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(255) NOT NULL UNIQUE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Powers the human-friendly "Batch #14" label shown in the UI, since
-- picking a batch by UUID during a FIFO override would be unusable.
CREATE SEQUENCE IF NOT EXISTS batch_no_seq START 1;

CREATE TABLE IF NOT EXISTS inventory_batches (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  batch_no INT NOT NULL DEFAULT nextval('batch_no_seq'),
  product_id UUID NOT NULL REFERENCES products(id),
  total_cost NUMERIC(12, 2) NOT NULL CHECK (total_cost > 0),
  quantity_bought INT NOT NULL CHECK (quantity_bought > 0),
  quantity_remaining INT NOT NULL CHECK (quantity_remaining >= 0),
  status batch_status_enum DEFAULT 'active',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  -- v4: set the moment a sale brings quantity_remaining to 0, using that
  -- sale's (possibly backdated) date — not necessarily real "now()".
  closed_at TIMESTAMP WITH TIME ZONE NULL
);

CREATE TABLE IF NOT EXISTS sales (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  product_id UUID NOT NULL REFERENCES products(id),
  quantity_sold INT NOT NULL CHECK (quantity_sold > 0),
  total_amount_received NUMERIC(12, 2) NOT NULL CHECK (total_amount_received > 0),
  -- cost basis consumed by this sale, summed across whichever batch(es)
  -- it drew from. Drives the Hisab Kitab Khaata "held in stock" balance.
  cost_of_goods_sold NUMERIC(12, 2) NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS sale_batch_allocations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  sale_id UUID NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
  batch_id UUID NOT NULL REFERENCES inventory_batches(id) ON DELETE RESTRICT,
  quantity_allocated INT NOT NULL CHECK (quantity_allocated > 0),
  cost_allocated NUMERIC(12, 2) NOT NULL,
  amount_allocated NUMERIC(12, 2) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_batches_product_id ON inventory_batches(product_id);
CREATE INDEX IF NOT EXISTS idx_batches_status ON inventory_batches(status);
CREATE INDEX IF NOT EXISTS idx_sales_product_id ON sales(product_id);
CREATE INDEX IF NOT EXISTS idx_sales_created_at ON sales(created_at);
CREATE INDEX IF NOT EXISTS idx_allocations_sale_id ON sale_batch_allocations(sale_id);
CREATE INDEX IF NOT EXISTS idx_allocations_batch_id ON sale_batch_allocations(batch_id);

-- ---------------------------------------------------------------------
-- MIGRATING FROM A v2 DATABASE (item_name/supplier on batches, direct
-- batch_id + sale_price_per_unit on sales): there is no clean in-place
-- migration since sales move from batch-level to product-level and need
-- a products catalog first. Recommended path if you don't have
-- production data yet: drop and recreate.
--
--   DROP TABLE IF EXISTS sale_batch_allocations, sales, inventory_batches CASCADE;
--   DROP TABLE IF EXISTS products CASCADE;
--   DROP SEQUENCE IF EXISTS batch_no_seq;
--   -- then re-run this file from the top.
--
-- If you do have real historical data to preserve, migrate it manually:
-- create a product per distinct old item_name, backfill product_id on
-- inventory_batches, then for each old sale look up which batch_id it
-- pointed to and insert one sale_batch_allocations row per old sale.
-- ---------------------------------------------------------------------

-- ---------------------------------------------------------------------
-- UPGRADING FROM v3 (adds closed_at only — safe to run on an existing
-- v3 database, no data loss):
--
--   ALTER TABLE inventory_batches ADD COLUMN IF NOT EXISTS closed_at TIMESTAMP WITH TIME ZONE NULL;
--
--   -- Optional backfill: approximate closed_at for batches that are
--   -- already sold_out, using the latest sale that touched them.
--   UPDATE inventory_batches b
--   SET closed_at = sub.last_sale_at
--   FROM (
--     SELECT a.batch_id, MAX(s.created_at) AS last_sale_at
--     FROM sale_batch_allocations a
--     JOIN sales s ON s.id = a.sale_id
--     GROUP BY a.batch_id
--   ) sub
--   WHERE b.id = sub.batch_id AND b.status = 'sold_out' AND b.closed_at IS NULL;
-- ---------------------------------------------------------------------