-- Migration 011: Factory Visit PPE and Checklist for Visitors
ALTER TABLE visitor_gate_passes
  ADD COLUMN IF NOT EXISTS visit_type text DEFAULT 'General Visit',
  ADD COLUMN IF NOT EXISTS shoe_size text,
  ADD COLUMN IF NOT EXISTS ppe_requirements jsonb,
  ADD COLUMN IF NOT EXISTS safety_checklist jsonb;

