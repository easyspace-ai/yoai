package datastore

import (
	"fmt"
	"io"
	"os"
	"path/filepath"
)

func ensureProjectLayout(projectBase, projectID string) error {
	root := filepath.Join(projectBase, projectID, "data")
	for _, sub := range []string{"files", "dashboards", "semantic", "semantic/transforms", "migrations"} {
		if err := os.MkdirAll(filepath.Join(root, sub), 0o755); err != nil {
			return fmt.Errorf("create %s: %w", sub, err)
		}
	}
	return nil
}

func migrateLegacyDB(legacyBase, projectBase, projectID string) error {
	if legacyBase == "" {
		return nil
	}
	newPath := filepath.Join(projectBase, projectID, "data", "app.db")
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
	if err := ensureProjectLayout(projectBase, projectID); err != nil {
		return err
	}
	return copyDBFile(oldPath, newPath)
}

func copyDBFile(src, dst string) error {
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
