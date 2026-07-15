package models

import "time"

// ProjectKind distinguishes design project types.
type ProjectKind string

const (
	ProjectKindWebsite ProjectKind = "website"
	ProjectKindPPT     ProjectKind = "ppt"
)

// Project is a design workspace project.
type Project struct {
	ID            string      `json:"id"`
	WorkspaceID   string      `json:"workspace_id"`
	TaskID        string      `json:"task_id,omitempty"`
	Name          string      `json:"name"`
	Kind          ProjectKind `json:"kind"`
	Template      string      `json:"template"`
	Status        string      `json:"status"`
	StatusMessage string      `json:"status_message,omitempty"`
	ProjectPath   string      `json:"project_path"`
	PreviewPort   int         `json:"preview_port,omitempty"`
	CreatedAt     time.Time   `json:"created_at"`
	UpdatedAt     time.Time   `json:"updated_at"`
}

// PreviewURL returns the API-relative preview path for the project.
func (p *Project) PreviewURL() string {
	if p == nil || p.ID == "" {
		return ""
	}
	return "/api/design/projects/" + p.ID + "/preview/"
}
