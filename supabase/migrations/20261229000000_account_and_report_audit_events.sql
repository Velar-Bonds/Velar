-- Account and report actions were emitted by the API without a matching enum value,
-- so Postgres rejected the insert and the event was lost.

ALTER TYPE audit_event_type ADD VALUE IF NOT EXISTS 'auth_password_reset_requested';
ALTER TYPE audit_event_type ADD VALUE IF NOT EXISTS 'auth_password_reset_completed';
ALTER TYPE audit_event_type ADD VALUE IF NOT EXISTS 'auth_email_change_requested';
ALTER TYPE audit_event_type ADD VALUE IF NOT EXISTS 'auth_account_deactivated';
ALTER TYPE audit_event_type ADD VALUE IF NOT EXISTS 'auth_account_reactivated';
ALTER TYPE audit_event_type ADD VALUE IF NOT EXISTS 'user_role_changed';
ALTER TYPE audit_event_type ADD VALUE IF NOT EXISTS 'report_submitted';
ALTER TYPE audit_event_type ADD VALUE IF NOT EXISTS 'report_marked_reviewed';
