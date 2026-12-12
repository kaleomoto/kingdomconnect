-- Agreeing to the Terms of Service, Privacy Policy and Community Guidelines when joining (file 27).
-- Each account keeps which version it agreed to and when, so a later change can ask members to agree again.
-- Accounts made before this have no record.
alter table accounts add column terms_version text;
alter table accounts add column terms_accepted_at timestamptz;
