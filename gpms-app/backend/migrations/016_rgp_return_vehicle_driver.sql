-- Store vehicle and driver details per RGP return trip.
ALTER TABLE rgp_return_entries
  ADD COLUMN IF NOT EXISTS vehicle_no TEXT,
  ADD COLUMN IF NOT EXISTS driver_name TEXT;
