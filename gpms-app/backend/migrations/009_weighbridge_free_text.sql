-- Migration: Add optional party_name and material columns for unlinked weighbridge entries
ALTER TABLE weighbridge_entries ADD COLUMN IF NOT EXISTS party_name text;
ALTER TABLE weighbridge_entries ADD COLUMN IF NOT EXISTS material text;

