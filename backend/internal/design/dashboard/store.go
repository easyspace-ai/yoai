// Package dashboard reads and writes dashboard JSON specs under data/dashboards/.
package dashboard

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
)

// Store manages dashboard spec files for a design project on disk.
type Store struct {
	projectBase string
}

// NewStore creates a dashboard store rooted at the design projects directory.
func NewStore(projectBase string) *Store {
	return &Store{projectBase: projectBase}
}

func (s *Store) dir(projectPath string) string {
	return filepath.Join(projectPath, "data", "dashboards")
}

func (s *Store) path(projectPath, name string) (string, error) {
	name = strings.TrimSuffix(name, ".json")
	if name == "" || strings.Contains(name, "..") || strings.ContainsAny(name, "/\\") {
		return "", fmt.Errorf("invalid dashboard name")
	}
	return filepath.Join(s.dir(projectPath), name+".json"), nil
}

// List returns dashboard ids (without .json).
func (s *Store) List(projectPath string) ([]string, error) {
	dir := s.dir(projectPath)
	entries, err := os.ReadDir(dir)
	if err != nil {
		if os.IsNotExist(err) {
			return []string{}, nil
		}
		return nil, err
	}
	var names []string
	for _, e := range entries {
		if e.IsDir() || !strings.HasSuffix(e.Name(), ".json") {
			continue
		}
		names = append(names, strings.TrimSuffix(e.Name(), ".json"))
	}
	return names, nil
}

// Get reads a dashboard spec as raw JSON.
func (s *Store) Get(projectPath, name string) (json.RawMessage, error) {
	p, err := s.path(projectPath, name)
	if err != nil {
		return nil, err
	}
	raw, err := os.ReadFile(p)
	if err != nil {
		return nil, err
	}
	return json.RawMessage(raw), nil
}

// Put writes a dashboard spec.
func (s *Store) Put(projectPath, name string, spec json.RawMessage) error {
	if !json.Valid(spec) {
		return fmt.Errorf("invalid JSON")
	}
	dir := s.dir(projectPath)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return err
	}
	p, err := s.path(projectPath, name)
	if err != nil {
		return err
	}
	return os.WriteFile(p, spec, 0o644)
}
