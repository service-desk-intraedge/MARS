-- 013_role_approver_checkbox.sql
-- Replace department workflow routing with Super Admin checkbox per user in the Approvers role
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_pass_approver boolean NOT NULL DEFAULT false;

UPDATE users
SET is_pass_approver = true
WHERE role_id = (SELECT id FROM roles WHERE code = 'approver');
