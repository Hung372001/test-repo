BEGIN;

CREATE TABLE IF NOT EXISTS inventory_receipts (
  id BIGSERIAL PRIMARY KEY,
  unit_name TEXT NOT NULL,
  department_name TEXT,
  receipt_no VARCHAR(50) NOT NULL UNIQUE,
  receipt_date DATE NOT NULL DEFAULT CURRENT_DATE,
  delivery_person TEXT NOT NULL,
  source_document_no TEXT,
  warehouse_name TEXT NOT NULL,
  warehouse_location TEXT,
  debit_account VARCHAR(30),
  credit_account VARCHAR(30),
  total_amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
  total_amount_words TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS inventory_receipt_items (
  id BIGSERIAL PRIMARY KEY,
  receipt_id BIGINT NOT NULL REFERENCES inventory_receipts(id) ON DELETE CASCADE,
  line_no INTEGER NOT NULL,
  product_name TEXT NOT NULL,
  product_code VARCHAR(60),
  unit TEXT NOT NULL,
  document_quantity NUMERIC(18, 3),
  actual_quantity NUMERIC(18, 3) NOT NULL CHECK (actual_quantity > 0),
  unit_price NUMERIC(18, 2) NOT NULL CHECK (unit_price >= 0),
  amount NUMERIC(18, 2) GENERATED ALWAYS AS (ROUND(actual_quantity * unit_price, 2)) STORED,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (receipt_id, line_no)
);

CREATE INDEX IF NOT EXISTS idx_inventory_receipts_receipt_date
  ON inventory_receipts(receipt_date DESC);

CREATE INDEX IF NOT EXISTS idx_inventory_receipt_items_receipt_id
  ON inventory_receipt_items(receipt_id);

CREATE OR REPLACE FUNCTION set_inventory_receipt_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_inventory_receipts_updated_at ON inventory_receipts;

CREATE TRIGGER trg_inventory_receipts_updated_at
BEFORE UPDATE ON inventory_receipts
FOR EACH ROW
EXECUTE FUNCTION set_inventory_receipt_updated_at();

COMMIT;
