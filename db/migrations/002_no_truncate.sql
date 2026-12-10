-- The ledger and the audit log only grow: block TRUNCATE too (001 blocks UPDATE and DELETE row by row)
create trigger ledger_tx_no_truncate before truncate on ledger_tx
  for each statement execute function ledger_only_grows();
create trigger ledger_entries_no_truncate before truncate on ledger_entries
  for each statement execute function ledger_only_grows();
create trigger audit_log_no_truncate before truncate on audit_log
  for each statement execute function ledger_only_grows();
