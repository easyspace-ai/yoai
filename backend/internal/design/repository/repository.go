// Package repository provides SQLite storage for design projects.
package repository

import (
	"context"
	"database/sql"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jmoiron/sqlx"

	"github.com/leven/workbench/internal/common/logger"
	designmodels "github.com/leven/workbench/internal/design/models"
)

// Repository provides SQLite storage for design projects.
type Repository struct {
	db  *sqlx.DB
	log *logger.Logger
}

// New creates a design repository.
func New(db *sqlx.DB, log *logger.Logger) (*Repository, error) {
	repo := &Repository{db: db, log: log}
	if err := repo.initSchema(); err != nil {
		return nil, fmt.Errorf("init design schema: %w", err)
	}
	return repo, nil
}

func (r *Repository) initSchema() error {
	_, err := r.db.Exec(`
		CREATE TABLE IF NOT EXISTS design_projects (
			id TEXT PRIMARY KEY,
			workspace_id TEXT NOT NULL,
			task_id TEXT DEFAULT '',
			name TEXT NOT NULL,
			kind TEXT NOT NULL DEFAULT 'website',
			template TEXT NOT NULL DEFAULT 'blank',
			status TEXT NOT NULL DEFAULT 'creating',
			status_message TEXT DEFAULT '',
			project_path TEXT NOT NULL DEFAULT '',
			preview_port INTEGER DEFAULT 0,
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
		)
	`)
	if err != nil {
		return err
	}
	_, err = r.db.Exec(`CREATE INDEX IF NOT EXISTS idx_design_projects_workspace ON design_projects(workspace_id)`)
	return err
}

// CreateProject inserts a design project row.
func (r *Repository) CreateProject(ctx context.Context, project *designmodels.Project) error {
	if project.ID == "" {
		project.ID = uuid.New().String()
	}
	now := time.Now().UTC()
	project.CreatedAt = now
	project.UpdatedAt = now
	if project.Kind == "" {
		project.Kind = designmodels.ProjectKindWebsite
	}
	if project.Template == "" {
		project.Template = "blank"
	}
	if project.Status == "" {
		project.Status = "creating"
	}

	_, err := r.db.ExecContext(ctx,
		`INSERT INTO design_projects (
			id, workspace_id, task_id, name, kind, template, status, status_message,
			project_path, preview_port, created_at, updated_at
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		project.ID, project.WorkspaceID, project.TaskID, project.Name, string(project.Kind),
		project.Template, project.Status, project.StatusMessage, project.ProjectPath, project.PreviewPort,
		project.CreatedAt, project.UpdatedAt)
	return err
}

// GetProject returns a project by id scoped to workspace.
func (r *Repository) GetProject(ctx context.Context, id, workspaceID string) (*designmodels.Project, error) {
	query := `SELECT id, workspace_id, task_id, name, kind, template, status, status_message,
	       project_path, preview_port, created_at, updated_at
		FROM design_projects WHERE id = ?`
	args := []any{id}
	if workspaceID != "" {
		query += " AND workspace_id = ?"
		args = append(args, workspaceID)
	}
	row := r.db.QueryRowContext(ctx, query, args...)
	return scanProject(row)
}

// ListProjects returns projects for a workspace ordered by recency.
func (r *Repository) ListProjects(ctx context.Context, workspaceID string) ([]*designmodels.Project, error) {
	rows, err := r.db.QueryContext(ctx,
		`SELECT id, workspace_id, task_id, name, kind, template, status, status_message,
		       project_path, preview_port, created_at, updated_at
		FROM design_projects
		WHERE workspace_id = ?
		ORDER BY updated_at DESC`,
		workspaceID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var out []*designmodels.Project
	for rows.Next() {
		p, err := scanProject(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, p)
	}
	return out, rows.Err()
}

// UpdateProjectStatus updates status, optional message, and preview port.
func (r *Repository) UpdateProjectStatus(ctx context.Context, id, status, statusMessage string, previewPort int) error {
	now := time.Now().UTC()
	res, err := r.db.ExecContext(ctx,
		`UPDATE design_projects
		SET status = ?, status_message = ?, preview_port = ?, updated_at = ?
		WHERE id = ?`,
		status, statusMessage, previewPort, now, id)
	if err != nil {
		return err
	}
	n, _ := res.RowsAffected()
	if n == 0 {
		return fmt.Errorf("design project not found: %s", id)
	}
	return nil
}

// SetProjectTaskID binds a task to the design project.
func (r *Repository) SetProjectTaskID(ctx context.Context, id, taskID string) error {
	now := time.Now().UTC()
	_, err := r.db.ExecContext(ctx,
		`UPDATE design_projects SET task_id = ?, updated_at = ? WHERE id = ?`,
		taskID, now, id)
	return err
}

// DeleteProject removes a design project row.
func (r *Repository) DeleteProject(ctx context.Context, id, workspaceID string) error {
	query := `DELETE FROM design_projects WHERE id = ?`
	args := []any{id}
	if workspaceID != "" {
		query += " AND workspace_id = ?"
		args = append(args, workspaceID)
	}
	res, err := r.db.ExecContext(ctx, query, args...)
	if err != nil {
		return err
	}
	n, _ := res.RowsAffected()
	if n == 0 {
		return fmt.Errorf("design project not found: %s", id)
	}
	return nil
}

type projectScanner interface {
	Scan(dest ...any) error
}

func scanProject(row projectScanner) (*designmodels.Project, error) {
	p := &designmodels.Project{}
	var kind string
	if err := row.Scan(
		&p.ID, &p.WorkspaceID, &p.TaskID, &p.Name, &kind, &p.Template, &p.Status, &p.StatusMessage,
		&p.ProjectPath, &p.PreviewPort, &p.CreatedAt, &p.UpdatedAt,
	); err != nil {
		if err == sql.ErrNoRows {
			return nil, fmt.Errorf("design project not found")
		}
		return nil, err
	}
	p.Kind = designmodels.ProjectKind(kind)
	// Normalize empty strings for json serialization
	if p.TaskID == "" {
		p.TaskID = ""
	}
	if p.StatusMessage == "" {
		p.StatusMessage = ""
	}
	if strings.TrimSpace(p.ProjectPath) == "" {
		p.ProjectPath = ""
	}
	return p, nil
}
