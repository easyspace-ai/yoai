package datastore

import (
	"database/sql"
	"fmt"
	"os"
	"path/filepath"
	"sync"

	_ "github.com/mattn/go-sqlite3"
)

// Manager opens and caches SQLite connections per project under <project>/data/app.db.
type Manager struct {
	projectBase string
	legacyBase  string
	dbs         map[string]*sql.DB
	mu          sync.Mutex
}

// NewManager creates a datastore manager. projectBase is the projects root
// (e.g. ~/.luckable/projects). legacyBase is the old ~/.luckable/data path for one-time migration.
func NewManager(projectBase, legacyBase string) *Manager {
	return &Manager{
		projectBase: projectBase,
		legacyBase:  legacyBase,
		dbs:         make(map[string]*sql.DB),
	}
}

// DBPath returns the SQLite file path for a project.
func (m *Manager) DBPath(projectID string) string {
	return filepath.Join(m.projectBase, projectID, "data", "app.db")
}

// DataRoot returns the project data/ directory.
func (m *Manager) DataRoot(projectID string) string {
	return filepath.Join(m.projectBase, projectID, "data")
}

// ProjectBase returns the projects root directory.
func (m *Manager) ProjectBase() string {
	return m.projectBase
}

// Open returns a SQLite connection for the project, creating the database file if needed.
func (m *Manager) Open(projectID string) (*sql.DB, error) {
	m.mu.Lock()
	defer m.mu.Unlock()

	if db, ok := m.dbs[projectID]; ok {
		return db, nil
	}

	if err := ensureProjectLayout(m.projectBase, projectID); err != nil {
		return nil, fmt.Errorf("ensure data layout: %w", err)
	}
	if err := migrateLegacyDB(m.legacyBase, m.projectBase, projectID); err != nil {
		return nil, fmt.Errorf("migrate legacy db: %w", err)
	}

	path := m.DBPath(projectID)
	if err := os.MkdirAll(m.DataRoot(projectID), 0o755); err != nil {
		return nil, fmt.Errorf("create data dir: %w", err)
	}

	db, err := sql.Open("sqlite3", path+"?_foreign_keys=1&_journal_mode=WAL")
	if err != nil {
		return nil, fmt.Errorf("open sqlite: %w", err)
	}
	db.SetMaxOpenConns(1)

	if err := EnsureMeta(db); err != nil {
		_ = db.Close()
		return nil, err
	}

	m.dbs[projectID] = db
	return db, nil
}

// Close shuts down all cached connections.
func (m *Manager) Close() {
	m.mu.Lock()
	defer m.mu.Unlock()
	for id, db := range m.dbs {
		_ = db.Close()
		delete(m.dbs, id)
	}
}
