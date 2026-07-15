package datastore

import "database/sql"

// EnsureMeta creates the migration ledger table if missing.
func EnsureMeta(db *sql.DB) error {
	_, err := db.Exec(`
		CREATE TABLE IF NOT EXISTS _luckable_migrations (
			migration_id TEXT PRIMARY KEY,
			sql_hash     TEXT NOT NULL,
			applied_at   TEXT NOT NULL DEFAULT (datetime('now'))
		)
	`)
	return err
}
