package datastore

import (
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"fmt"
	"regexp"
	"strings"
)

// MigrationIDPattern matches safe migration slugs (NNNN_short_name style).
var MigrationIDPattern = regexp.MustCompile(`^[a-z0-9_-]{1,80}$`)

// MigrationResult is returned by ApplyMigration.
type MigrationResult struct {
	Applied        bool   `json:"applied"`
	Reason         string `json:"reason,omitempty"`
	MigrationID    string `json:"migration_id"`
	SQLHash        string `json:"sql_hash"`
	SQLHashMatches *bool  `json:"sql_hash_matches,omitempty"`
}

func sqlHash(sql string) string {
	sum := sha256.Sum256([]byte(sql))
	return hex.EncodeToString(sum[:])
}

func stripTrailingSemicolon(sql string) string {
	return strings.TrimRight(strings.TrimSpace(sql), ";")
}

// ApplyMigration runs a named migration idempotently against the project SQLite DB.
func ApplyMigration(ctx context.Context, db *sql.DB, migrationID, sqlText string) (*MigrationResult, error) {
	if !MigrationIDPattern.MatchString(migrationID) {
		return nil, fmt.Errorf("invalid migration_id: %q", migrationID)
	}
	sqlText = strings.TrimSpace(sqlText)
	if sqlText == "" {
		return nil, fmt.Errorf("sql is required")
	}
	if len(sqlText) > 65536 {
		return nil, fmt.Errorf("sql exceeds 65536 bytes")
	}

	hash := sqlHash(sqlText)

	var priorHash string
	err := db.QueryRowContext(ctx,
		`SELECT sql_hash FROM _luckable_migrations WHERE migration_id = ?`,
		migrationID,
	).Scan(&priorHash)
	if err == nil {
		matches := priorHash == hash
		return &MigrationResult{
			Applied:        false,
			Reason:         "already_applied",
			MigrationID:    migrationID,
			SQLHash:        hash,
			SQLHashMatches: &matches,
		}, nil
	}
	if err != sql.ErrNoRows {
		return nil, fmt.Errorf("ledger lookup: %w", err)
	}

	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback() }()

	if _, err := tx.ExecContext(ctx, stripTrailingSemicolon(sqlText)); err != nil {
		return nil, fmt.Errorf("migration body: %w", err)
	}
	if _, err := tx.ExecContext(ctx,
		`INSERT INTO _luckable_migrations (migration_id, sql_hash) VALUES (?, ?)`,
		migrationID, hash,
	); err != nil {
		return nil, fmt.Errorf("record migration: %w", err)
	}
	if err := tx.Commit(); err != nil {
		return nil, err
	}

	return &MigrationResult{
		Applied:     true,
		MigrationID: migrationID,
		SQLHash:     hash,
	}, nil
}
