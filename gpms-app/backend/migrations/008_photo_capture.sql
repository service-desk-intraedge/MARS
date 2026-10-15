-- Migration 008: Add photo/image capture support across all registers and major operations
BEGIN;

-- 1. Visitors photo
ALTER TABLE visitor_gate_passes ADD COLUMN IF NOT EXISTS photo text;

-- 2. Weighbridge weight slips / vehicle / scale photos
ALTER TABLE weighbridge_entries ADD COLUMN IF NOT EXISTS photo text;

-- 3. Gate Pass movement photos (vehicle, seal, goods at gate entry/exit) and pass request photo
ALTER TABLE gate_passes ADD COLUMN IF NOT EXISTS gate_photo text;
ALTER TABLE gate_passes ADD COLUMN IF NOT EXISTS photo text;

-- 4. Multi-gate Physical Registers photos
-- Gate 1
ALTER TABLE fg_outward_registers ADD COLUMN IF NOT EXISTS photo text;
ALTER TABLE inward_raw_material_registers ADD COLUMN IF NOT EXISTS photo text;
ALTER TABLE sample_reject_material_registers ADD COLUMN IF NOT EXISTS photo text;
ALTER TABLE finished_product_srdc_registers ADD COLUMN IF NOT EXISTS photo text;
ALTER TABLE finished_product_nrdc_registers ADD COLUMN IF NOT EXISTS photo text;
ALTER TABLE bulk_registers ADD COLUMN IF NOT EXISTS photo text;
ALTER TABLE main_gate_vehicle_movement_registers ADD COLUMN IF NOT EXISTS photo text;
ALTER TABLE vehicle_weighing_movement_registers ADD COLUMN IF NOT EXISTS photo text;
ALTER TABLE truck_driver_training_registers ADD COLUMN IF NOT EXISTS photo text;
ALTER TABLE biw_in_out_registers ADD COLUMN IF NOT EXISTS photo text;

-- Gate 2
ALTER TABLE associate_in_out_registers ADD COLUMN IF NOT EXISTS photo text;
ALTER TABLE v5_contract_associate_registers ADD COLUMN IF NOT EXISTS photo text;
ALTER TABLE visitors_registers ADD COLUMN IF NOT EXISTS photo text;
ALTER TABLE driver_in_out_registers ADD COLUMN IF NOT EXISTS photo text;
ALTER TABLE general_inward_registers ADD COLUMN IF NOT EXISTS photo text;
ALTER TABLE nrgp_registers ADD COLUMN IF NOT EXISTS photo text;
ALTER TABLE rgp_registers ADD COLUMN IF NOT EXISTS photo text;
ALTER TABLE sample_registers ADD COLUMN IF NOT EXISTS photo text;
ALTER TABLE alcohol_registers ADD COLUMN IF NOT EXISTS photo text;
ALTER TABLE trade_registers ADD COLUMN IF NOT EXISTS photo text;
ALTER TABLE sodexo_material_inward_registers ADD COLUMN IF NOT EXISTS photo text;
ALTER TABLE biw_material_inward_registers ADD COLUMN IF NOT EXISTS photo text;
ALTER TABLE scrap_outward_registers ADD COLUMN IF NOT EXISTS photo text;
ALTER TABLE vehicle_condition_forms ADD COLUMN IF NOT EXISTS photo text;
ALTER TABLE vendor_returnable_tools_slips ADD COLUMN IF NOT EXISTS photo text;
ALTER TABLE key_movement_registers ADD COLUMN IF NOT EXISTS photo text;
ALTER TABLE roof_access_loto_keys_registers ADD COLUMN IF NOT EXISTS photo text;
ALTER TABLE g4s_security_registers ADD COLUMN IF NOT EXISTS photo text;
ALTER TABLE g4s_training_registers ADD COLUMN IF NOT EXISTS photo text;
ALTER TABLE letter_entry_registers ADD COLUMN IF NOT EXISTS photo text;
ALTER TABLE laundry_in_out_registers ADD COLUMN IF NOT EXISTS photo text;
ALTER TABLE canteen_registers ADD COLUMN IF NOT EXISTS photo text;

-- Gate 3
ALTER TABLE biw_manpower_registers ADD COLUMN IF NOT EXISTS photo text;
ALTER TABLE kdl_manpower_registers ADD COLUMN IF NOT EXISTS photo text;
ALTER TABLE swift_manpower_registers ADD COLUMN IF NOT EXISTS photo text;
ALTER TABLE gl_manpower_registers ADD COLUMN IF NOT EXISTS photo text;
ALTER TABLE pci_staff_registers ADD COLUMN IF NOT EXISTS photo text;
ALTER TABLE sodexo_staff_registers ADD COLUMN IF NOT EXISTS photo text;

COMMIT;
