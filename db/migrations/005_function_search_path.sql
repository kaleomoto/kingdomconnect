-- Pin the ledger's trigger functions to the public schema, so a session's search_path can't change
-- which tables they check (flagged by Supabase's security advisor)
alter function ledger_only_grows() set search_path = public, pg_temp;
alter function ledger_entry_token_matches() set search_path = public, pg_temp;
alter function ledger_tx_adds_up() set search_path = public, pg_temp;
