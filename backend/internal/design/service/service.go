// Package service orchestrates design project lifecycle.
package service

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/leven/workbench/internal/common/logger"
	"github.com/leven/workbench/internal/design/devserver"
	designmodels "github.com/leven/workbench/internal/design/models"
	designrepo "github.com/leven/workbench/internal/design/repository"
	"github.com/leven/workbench/internal/design/scaffold"
	"github.com/leven/workbench/internal/design/templates"
	"go.uber.org/zap"
)

// Service orchestrates design project lifecycle.
type Service struct {
	repo        *designrepo.Repository
	scaffold    *scaffold.Manager
	devMgr      *devserver.Manager
	projectBase string
	templateDir string
	log         *logger.Logger
}

// Options configures the design service.
type Options struct {
	Repo        *designrepo.Repository
	ProjectBase string
	TemplateDir string
	Log         *logger.Logger
}

// NewService constructs a design service.
func NewService(opts Options) *Service {
	log := opts.Log
	basePort := 5400
	devMgr := devserver.NewManager(basePort, 200, log)
	scaffoldMgr := scaffold.NewManager(opts.TemplateDir, log)
	return &Service{
		repo:        opts.Repo,
		scaffold:    scaffoldMgr,
		devMgr:      devMgr,
		projectBase: opts.ProjectBase,
		templateDir: opts.TemplateDir,
		log:         log,
	}
}

// DevManager exposes the Vite dev server manager.
func (s *Service) DevManager() *devserver.Manager { return s.devMgr }

// ProjectBase returns the on-disk root for design project workspaces.
func (s *Service) ProjectBase() string { return s.projectBase }

// ListProjectRoots returns all project directories under the project base.
func (s *Service) ListProjectRoots(ctx context.Context) ([]string, error) {
	var roots []string
	entries, err := os.ReadDir(s.projectBase)
	if err != nil {
		if os.IsNotExist(err) {
			return nil, nil
		}
		return nil, err
	}
	for _, wsEntry := range entries {
		if !wsEntry.IsDir() {
			continue
		}
		wsDir := filepath.Join(s.projectBase, wsEntry.Name())
		projEntries, err := os.ReadDir(wsDir)
		if err != nil {
			continue
		}
		for _, projEntry := range projEntries {
			if !projEntry.IsDir() {
				continue
			}
			roots = append(roots, filepath.Join(wsDir, projEntry.Name()))
		}
	}
	return roots, nil
}

// Repo returns the design repository.
func (s *Service) Repo() *designrepo.Repository { return s.repo }

// ListTemplates returns built-in scaffold templates.
func (s *Service) ListTemplates() []templates.Template {
	return templates.List()
}

// ListProjects lists design projects for a workspace.
func (s *Service) ListProjects(ctx context.Context, workspaceID string) ([]*designmodels.Project, error) {
	return s.repo.ListProjects(ctx, workspaceID)
}

// GetProject fetches a project by id.
func (s *Service) GetProject(ctx context.Context, workspaceID, projectID string) (*designmodels.Project, error) {
	return s.repo.GetProject(ctx, projectID, workspaceID)
}

// CreateProjectRequest holds project creation input.
type CreateProjectRequest struct {
	WorkspaceID string
	Name        string
	TemplateID  string
	Kind        designmodels.ProjectKind
	Prompt      string
}

// CreateProject scaffolds a project and starts the dev server.
func (s *Service) CreateProject(ctx context.Context, req CreateProjectRequest) (*designmodels.Project, error) {
	if req.WorkspaceID == "" {
		return nil, fmt.Errorf("workspace_id is required")
	}
	name := req.Name
	if name == "" {
		name = "Untitled Design Project"
	}
	templateID := req.TemplateID
	if templateID == "" {
		templateID = templates.DefaultID
	}
	if _, err := templates.Get(templateID); err != nil {
		return nil, err
	}
	kind := req.Kind
	if kind == "" {
		kind = designmodels.ProjectKindWebsite
	}

	id := uuid.New().String()
	projectPath := filepath.Join(s.projectBase, req.WorkspaceID, id)
	if err := os.MkdirAll(projectPath, 0o755); err != nil {
		return nil, fmt.Errorf("create project directory: %w", err)
	}

	project := &designmodels.Project{
		ID:          id,
		WorkspaceID: req.WorkspaceID,
		Name:        name,
		Kind:        kind,
		Template:    templateID,
		Status:      "creating",
		ProjectPath: projectPath,
	}
	if err := s.repo.CreateProject(ctx, project); err != nil {
		return nil, err
	}

	// Bootstrap in background: scaffold + npm install + start dev server
	go s.bootstrapProject(id, projectPath, templateID)

	return project, nil
}

func (s *Service) bootstrapProject(projectID, projectPath, templateID string) {
	bg := context.Background()
	if err := s.scaffold.InitProject(projectPath, templateID); err != nil {
		s.log.Error("design scaffold failed", zap.String("project_id", projectID), zap.Error(err))
		_ = s.repo.UpdateProjectStatus(bg, projectID, "stopped", err.Error(), 0)
		return
	}
	ds, err := s.devMgr.Start(projectID, projectPath)
	if err != nil {
		s.log.Error("design dev server start failed", zap.String("project_id", projectID), zap.Error(err))
		_ = s.repo.UpdateProjectStatus(bg, projectID, "idle", err.Error(), 0)
		return
	}
	if err := s.devMgr.WaitForReady(ds, 60*time.Second); err != nil {
		s.log.Error("design dev server not ready", zap.String("project_id", projectID), zap.Error(err))
		_ = s.repo.UpdateProjectStatus(bg, projectID, "idle", err.Error(), ds.Port)
		return
	}
	_ = s.repo.UpdateProjectStatus(bg, projectID, "running", "", ds.Port)
}

// DeleteProject removes a project and stops its dev server.
func (s *Service) DeleteProject(ctx context.Context, workspaceID, projectID string) error {
	if _, err := s.repo.GetProject(ctx, projectID, workspaceID); err != nil {
		return err
	}
	s.devMgr.Stop(projectID)
	return s.repo.DeleteProject(ctx, projectID, workspaceID)
}

// RestartDevServer restarts the Vite process for a project.
func (s *Service) RestartDevServer(ctx context.Context, workspaceID, projectID string) error {
	project, err := s.repo.GetProject(ctx, projectID, workspaceID)
	if err != nil {
		return err
	}
	ds, err := s.devMgr.Restart(projectID, project.ProjectPath)
	if err != nil {
		return err
	}
	if err := s.devMgr.WaitForReady(ds, 60*time.Second); err != nil {
		_ = s.repo.UpdateProjectStatus(ctx, projectID, "idle", err.Error(), ds.Port)
		return err
	}
	return s.repo.UpdateProjectStatus(ctx, projectID, "running", "", ds.Port)
}

// StartDevServer starts (or returns) the Vite dev server for a project.
func (s *Service) StartDevServer(ctx context.Context, workspaceID, projectID string) (*devserver.DevServer, error) {
	project, err := s.repo.GetProject(ctx, projectID, workspaceID)
	if err != nil {
		return nil, err
	}
	if ds := s.devMgr.Get(projectID); ds != nil && s.devMgr.IsHealthy(ds) {
		return ds, nil
	}
	s.devMgr.Stop(projectID)
	ds, err := s.devMgr.Start(projectID, project.ProjectPath)
	if err != nil {
		return nil, err
	}
	if err := s.devMgr.WaitForReady(ds, 60*time.Second); err != nil {
		_ = s.repo.UpdateProjectStatus(ctx, projectID, "idle", err.Error(), ds.Port)
		return nil, err
	}
	if err := s.repo.UpdateProjectStatus(ctx, projectID, "running", "", ds.Port); err != nil {
		return ds, err
	}
	return ds, nil
}

// StopDevServer stops the Vite dev server for a project.
func (s *Service) StopDevServer(ctx context.Context, workspaceID, projectID string) error {
	if _, err := s.repo.GetProject(ctx, projectID, workspaceID); err != nil {
		return err
	}
	s.devMgr.Stop(projectID)
	return s.repo.UpdateProjectStatus(ctx, projectID, "idle", "", 0)
}

// DevServerStatus returns live dev server state.
func (s *Service) DevServerStatus(projectID string) devserver.DevServerStatus {
	return s.devMgr.Status(projectID)
}

// ReadProjectFile reads a file from a project.
func (s *Service) ReadProjectFile(ctx context.Context, workspaceID, projectID, relPath string) (string, error) {
	project, err := s.repo.GetProject(ctx, projectID, workspaceID)
	if err != nil {
		return "", err
	}
	full := filepath.Join(project.ProjectPath, relPath)
	if !strings.HasPrefix(filepath.Clean(full), filepath.Clean(project.ProjectPath)) {
		return "", fmt.Errorf("invalid path")
	}
	data, err := os.ReadFile(full)
	if err != nil {
		return "", err
	}
	return string(data), nil
}

// WriteProjectFile writes content to a project file.
func (s *Service) WriteProjectFile(ctx context.Context, workspaceID, projectID, relPath, content string) error {
	project, err := s.repo.GetProject(ctx, projectID, workspaceID)
	if err != nil {
		return err
	}
	full := filepath.Join(project.ProjectPath, relPath)
	if !strings.HasPrefix(filepath.Clean(full), filepath.Clean(project.ProjectPath)) {
		return fmt.Errorf("invalid path")
	}
	if err := os.MkdirAll(filepath.Dir(full), 0o755); err != nil {
		return err
	}
	return os.WriteFile(full, []byte(content), 0o644)
}

// ListProjectFiles returns all files in a project directory.
func (s *Service) ListProjectFiles(ctx context.Context, workspaceID, projectID string) ([]string, error) {
	project, err := s.repo.GetProject(ctx, projectID, workspaceID)
	if err != nil {
		return nil, err
	}
	entries := make(map[string]struct{})
	_ = filepath.Walk(project.ProjectPath, func(path string, info os.FileInfo, err error) error {
		if err != nil {
			return nil
		}
		rel, relErr := filepath.Rel(project.ProjectPath, path)
		if relErr != nil || rel == "." {
			return nil
		}
		rel = filepath.ToSlash(rel)
		for _, skip := range []string{"node_modules", ".git", "dist", ".cache"} {
			if rel == skip || strings.HasPrefix(rel, skip+"/") {
				if info.IsDir() {
					return filepath.SkipDir
				}
				return nil
			}
		}
		if info.IsDir() {
			entries[rel+"/"] = struct{}{}
		} else {
			entries[rel] = struct{}{}
		}
		return nil
	})
	out := make([]string, 0, len(entries))
	for p := range entries {
		out = append(out, p)
	}
	return out, nil
}
