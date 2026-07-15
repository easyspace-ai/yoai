// Package projectdata defines the per-project data/ directory layout.
package projectdata

import (
	"encoding/json"
	"fmt"
	"io"
	"os"
	"path/filepath"
)

const (
	DataDirName      = "data"
	AppDBFileName    = "app.db"
	PlyDBConfigName  = "plydb.json"
	FilesSubdir      = "files"
	DashboardsSubdir = "dashboards"
	SemanticSubdir   = "semantic"
	MigrationsSubdir = "migrations"
)

// Root returns <projectBase>/<projectID>/data
func Root(projectBase, projectID string) string {
	return filepath.Join(projectBase, projectID, DataDirName)
}

// AppDBPath returns the transactional SQLite database path.
func AppDBPath(projectBase, projectID string) string {
	return filepath.Join(Root(projectBase, projectID), AppDBFileName)
}

// PlyDBConfigPath returns the PlyDB federation config path.
func PlyDBConfigPath(projectBase, projectID string) string {
	return filepath.Join(Root(projectBase, projectID), PlyDBConfigName)
}

// FilesDir returns data/files/
func FilesDir(projectBase, projectID string) string {
	return filepath.Join(Root(projectBase, projectID), FilesSubdir)
}

// DashboardsDir returns data/dashboards/
func DashboardsDir(projectBase, projectID string) string {
	return filepath.Join(Root(projectBase, projectID), DashboardsSubdir)
}

// SemanticDir returns data/semantic/
func SemanticDir(projectBase, projectID string) string {
	return filepath.Join(Root(projectBase, projectID), SemanticSubdir)
}

// ModelsJSONPath returns data/semantic/models.json
func ModelsJSONPath(projectBase, projectID string) string {
	return filepath.Join(SemanticDir(projectBase, projectID), "models.json")
}

// TransformsDir returns data/semantic/transforms/
func TransformsDir(projectBase, projectID string) string {
	return filepath.Join(SemanticDir(projectBase, projectID), "transforms")
}

// DefaultPlyDBConfig is written when scaffolding a new project data layout.
func DefaultPlyDBConfig() map[string]any {
	return map[string]any{
		"databases": map[string]any{
			"app": map[string]any{
				"type": "sqlite",
				"path": "./app.db",
				"metadata": map[string]any{
					"name":        "App Database",
					"description": "Built-in transactional SQLite store",
				},
			},
		},
	}
}

// EnsureLayout creates data/ subdirectories and default plydb.json if missing.
func EnsureLayout(projectBase, projectID string) error {
	root := Root(projectBase, projectID)
	for _, sub := range []string{FilesSubdir, DashboardsSubdir, SemanticSubdir, SemanticSubdir + "/transforms", MigrationsSubdir} {
		if err := os.MkdirAll(filepath.Join(root, sub), 0o755); err != nil {
			return fmt.Errorf("create %s: %w", sub, err)
		}
	}
	cfgPath := PlyDBConfigPath(projectBase, projectID)
	if _, err := os.Stat(cfgPath); os.IsNotExist(err) {
		raw, err := json.MarshalIndent(DefaultPlyDBConfig(), "", "  ")
		if err != nil {
			return err
		}
		if err := os.WriteFile(cfgPath, raw, 0o644); err != nil {
			return fmt.Errorf("write default plydb.json: %w", err)
		}
	}
	return nil
}

// MigrateLegacyDB copies ~/.luckable/data/<id>/data.db -> project/data/app.db once.
func MigrateLegacyDB(legacyBase, projectBase, projectID string) error {
	if legacyBase == "" {
		return nil
	}
	newPath := AppDBPath(projectBase, projectID)
	if _, err := os.Stat(newPath); err == nil {
		return nil
	}
	oldPath := filepath.Join(legacyBase, projectID, "data.db")
	oldInfo, err := os.Stat(oldPath)
	if err != nil {
		return nil
	}
	if oldInfo.IsDir() {
		return nil
	}
	if err := EnsureLayout(projectBase, projectID); err != nil {
		return err
	}
	return copyFileContents(oldPath, newPath)
}

func copyFileContents(src, dst string) error {
	in, err := os.Open(src)
	if err != nil {
		return err
	}
	defer func() { _ = in.Close() }()
	out, err := os.Create(dst)
	if err != nil {
		return err
	}
	defer func() { _ = out.Close() }()
	_, err = io.Copy(out, in)
	return err
}
