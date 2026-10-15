-- Add support for multiple GSTINs with branch details per vendor
ALTER TABLE vendors ADD COLUMN IF NOT EXISTS gstin_list jsonb DEFAULT '[]'::jsonb;

-- Store specific chosen GSTIN on gate pass
ALTER TABLE gate_passes ADD COLUMN IF NOT EXISTS selected_gstin text;
