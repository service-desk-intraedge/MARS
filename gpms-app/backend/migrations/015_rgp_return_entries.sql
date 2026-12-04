-- Track individual RGP return trips and quantity verification against outward quantity.
CREATE TABLE IF NOT EXISTS rgp_return_entries (
  id              BIGSERIAL PRIMARY KEY,
  gate_pass_id    BIGINT NOT NULL REFERENCES gate_passes(id) ON DELETE CASCADE,
  trip_no         INT NOT NULL,
  returned_qty    NUMERIC(12,3) NOT NULL CHECK (returned_qty > 0),
  total_outward_qty NUMERIC(12,3) NOT NULL,
  cumulative_qty  NUMERIC(12,3) NOT NULL,
  balance_qty     NUMERIC(12,3) NOT NULL,
  variance_status TEXT NOT NULL CHECK (variance_status IN ('LESS', 'EXACT', 'MORE')),
  remarks         TEXT,
  recorded_by     BIGINT REFERENCES users(id),
  recorded_by_name TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_rgp_return_entries_pass ON rgp_return_entries (gate_pass_id, trip_no);
