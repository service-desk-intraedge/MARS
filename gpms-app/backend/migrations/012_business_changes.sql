-- 012_business_changes.sql
-- 1. Allow 'Not Applicable' for freight_terms and insurance, and add insurance_details free-text column
ALTER TABLE gate_passes DROP CONSTRAINT IF EXISTS gate_passes_freight_terms_check;
ALTER TABLE gate_passes ADD CONSTRAINT gate_passes_freight_terms_check CHECK (freight_terms IN ('Paid', 'To Pay', 'Not Applicable'));

ALTER TABLE gate_passes DROP CONSTRAINT IF EXISTS gate_passes_insurance_check;
ALTER TABLE gate_passes ADD CONSTRAINT gate_passes_insurance_check CHECK (insurance IN ('Arranged', 'To be arranged', 'Not Applicable'));

ALTER TABLE gate_passes ADD COLUMN IF NOT EXISTS insurance_details text;

-- 2. Departments & Configurable Department Approval Workflows
CREATE TABLE IF NOT EXISTS departments (
  id          bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  name        text NOT NULL UNIQUE,
  description text,
  is_active   boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS department_workflows (
  id            bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  department    text NOT NULL UNIQUE,
  approver_ids  bigint[] NOT NULL DEFAULT '{}',
  approval_mode text NOT NULL DEFAULT 'ANY' CHECK (approval_mode IN ('ANY', 'ALL', 'AUTO_APPROVE')),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

-- 3. Visitor Gate Pass Enhancements (Host email mapping, visitor email, induction quiz)
ALTER TABLE visitor_gate_passes ADD COLUMN IF NOT EXISTS host_email text;
ALTER TABLE visitor_gate_passes ADD COLUMN IF NOT EXISTS visitor_email text;
ALTER TABLE visitor_gate_passes ADD COLUMN IF NOT EXISTS quiz_passed boolean NOT NULL DEFAULT false;

-- 4. Approval Workflows Screen & Store Person Role Scoping
INSERT INTO screens (code, name, group_name, sort_order)
VALUES ('workflows', 'Approval Workflows', 'Admin', 18)
ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name, group_name = EXCLUDED.group_name, sort_order = EXCLUDED.sort_order;

INSERT INTO role_permissions (role_id, screen_code)
SELECT id, 'workflows' FROM roles WHERE code = 'admin'
ON CONFLICT DO NOTHING;

-- Store Person role: remove approver access and limit to Exit Pass creation (NRGP/RGP/SCRAP) + Material Master + Dashboard
DELETE FROM role_permissions
WHERE role_id = (SELECT id FROM roles WHERE code = 'store')
  AND screen_code NOT IN ('dashboard', 'NRGP', 'RGP', 'SCRAP', 'masters');
