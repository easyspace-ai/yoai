package datastore

import (
	"context"
	"database/sql"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
)

// ApplyMigrationsFromDir applies *.sql files in dir in lexicographic order.
// The migration id is the filename without the .sql extension.
func ApplyMigrationsFromDir(ctx context.Context, db *sql.DB, dir string) (int, error) {
	entries, err := os.ReadDir(dir)
	if err != nil {
		if os.IsNotExist(err) {
			return 0, nil
		}
		return 0, err
	}

	var files []string
	for _, entry := range entries {
		if entry.IsDir() || !strings.HasSuffix(entry.Name(), ".sql") {
			continue
		}
		files = append(files, entry.Name())
	}
	sort.Strings(files)

	applied := 0
	for _, name := range files {
		raw, err := os.ReadFile(filepath.Join(dir, name))
		if err != nil {
			return applied, fmt.Errorf("read migration %s: %w", name, err)
		}
		migrationID := strings.TrimSuffix(name, ".sql")
		result, err := ApplyMigration(ctx, db, migrationID, string(raw))
		if err != nil {
			return applied, fmt.Errorf("apply migration %s: %w", migrationID, err)
		}
		if result.Applied {
			applied++
		}
	}
	return applied, nil
}
