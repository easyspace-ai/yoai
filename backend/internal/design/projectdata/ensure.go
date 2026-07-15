package projectdata

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"github.com/leven/workbench/internal/design/datastore"
	_ "github.com/mattn/go-sqlite3"
)

// EnsureProjectData creates data/ layout, applies migrations, and seeds dashboard tables when needed.
func EnsureProjectData(projectPath string) error {
	if strings.TrimSpace(projectPath) == "" {
		return fmt.Errorf("project path is required")
	}
	if err := ensureProjectDataLayout(projectPath); err != nil {
		return err
	}
	if ReadTemplateID(projectPath) == DashboardTemplateID || dashboardSpecExists(projectPath) {
		return ensureDashboardSeed(projectPath)
	}
	return applyProjectMigrations(projectPath)
}

// EnsureDashboardSeed materializes dashboard migrations/spec and applies them idempotently.
func EnsureDashboardSeed(projectPath string) error {
	if strings.TrimSpace(projectPath) == "" {
		return fmt.Errorf("project path is required")
	}
	if err := ensureProjectDataLayout(projectPath); err != nil {
		return err
	}
	return ensureDashboardSeed(projectPath)
}

func ensureDashboardSeed(projectPath string) error {
	if err := materializeDashboardSeedFiles(projectPath); err != nil {
		return err
	}
	if err := ensureDashboardMigrationsForSpec(projectPath); err != nil {
		return err
	}
	return applyProjectMigrations(projectPath)
}

func dashboardSpecExists(projectPath string) bool {
	_, err := os.Stat(filepath.Join(projectPath, DataDirName, DashboardsSubdir, "main.json"))
	return err == nil
}

func applyProjectMigrations(projectPath string) error {
	db, err := OpenProjectDB(projectPath)
	if err != nil {
		return err
	}
	defer func() { _ = db.Close() }()

	migrationsDir := filepath.Join(projectPath, DataDirName, MigrationsSubdir)
	if _, err := datastore.ApplyMigrationsFromDir(context.Background(), db, migrationsDir); err != nil {
		return fmt.Errorf("apply migrations: %w", err)
	}
	return nil
}

func ensureProjectDataLayout(projectPath string) error {
	dataRoot := filepath.Join(projectPath, DataDirName)
	for _, sub := range []string{FilesSubdir, DashboardsSubdir, SemanticSubdir, SemanticSubdir + "/transforms", MigrationsSubdir, "jobs", "routines"} {
		if err := os.MkdirAll(filepath.Join(dataRoot, sub), 0o755); err != nil {
			return fmt.Errorf("create data/%s: %w", sub, err)
		}
	}
	cfgPath := filepath.Join(dataRoot, PlyDBConfigName)
	if _, err := os.Stat(cfgPath); os.IsNotExist(err) {
		raw, err := json.MarshalIndent(DefaultPlyDBConfig(), "", "  ")
		if err != nil {
			return err
		}
		if err := os.WriteFile(cfgPath, raw, 0o644); err != nil {
			return fmt.Errorf("write plydb.json: %w", err)
		}
	}
	gitignore := filepath.Join(dataRoot, ".gitignore")
	if _, err := os.Stat(gitignore); os.IsNotExist(err) {
		_ = os.WriteFile(gitignore, []byte("app.db\n*.duckdb\n"), 0o644)
	}
	return nil
}

// OpenProjectDB opens data/app.db, creating parent dirs and migration ledger metadata.
func OpenProjectDB(projectPath string) (*sql.DB, error) {
	if err := os.MkdirAll(filepath.Join(projectPath, DataDirName), 0o755); err != nil {
		return nil, fmt.Errorf("create data dir: %w", err)
	}
	dbPath := filepath.Join(projectPath, DataDirName, AppDBFileName)
	db, err := sql.Open("sqlite3", dbPath+"?_foreign_keys=1&_journal_mode=WAL")
	if err != nil {
		return nil, fmt.Errorf("open sqlite: %w", err)
	}
	if err := datastore.EnsureMeta(db); err != nil {
		_ = db.Close()
		return nil, fmt.Errorf("ensure migration ledger: %w", err)
	}
	return db, nil
}

func materializeDashboardSeedFiles(projectPath string) error {
	migrationPath := filepath.Join(projectPath, DataDirName, MigrationsSubdir, dashboardSeedMigrationFile)
	if _, err := os.Stat(migrationPath); os.IsNotExist(err) {
		if err := os.WriteFile(migrationPath, []byte(DashboardSeedMigrationSQL), 0o644); err != nil {
			return fmt.Errorf("write dashboard seed migration: %w", err)
		}
	}
	dashPath := filepath.Join(projectPath, DataDirName, DashboardsSubdir, "main.json")
	if _, err := os.Stat(dashPath); os.IsNotExist(err) {
		if err := os.WriteFile(dashPath, []byte(DashboardMainJSON), 0o644); err != nil {
			return fmt.Errorf("write dashboard main.json: %w", err)
		}
	}
	return nil
}
