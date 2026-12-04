-- Ensure Super Admin always has gate pass approver access by default.
UPDATE users
SET is_pass_approver = true
WHERE role_id IN (SELECT id FROM roles WHERE code = 'admin');
