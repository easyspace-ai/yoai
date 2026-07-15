package jobs

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"gopkg.in/yaml.v3"
)

// StepType enumerates supported deterministic job steps.
type StepType string

const (
	StepHTTPFetch    StepType = "http_fetch"
	StepPlyDBUpsert  StepType = "plydb_upsert"
	StepSQLMigration StepType = "sql_migration"
	StepTransform    StepType = "transform"
)

// JobDefinition is a YAML job under data/jobs/*.yaml.
type JobDefinition struct {
	ID          string    `yaml:"id"`
	Description string    `yaml:"description"`
	Steps       []JobStep `yaml:"steps"`
}

// JobStep is one pipeline step.
type JobStep struct {
	Type   StepType               `yaml:"type"`
	Config map[string]interface{} `yaml:"config"`
}

// Executor runs data/jobs YAML pipelines without agent involvement.
type Executor struct {
	projectRoot string
	client      *http.Client
}

func NewExecutor(projectRoot string) *Executor {
	return &Executor{
		projectRoot: projectRoot,
		client:      &http.Client{Timeout: 30 * time.Second},
	}
}

// ListJobs returns job ids discovered under data/jobs.
func (e *Executor) ListJobs() ([]JobDefinition, error) {
	dir := filepath.Join(e.projectRoot, "data", "jobs")
	entries, err := os.ReadDir(dir)
	if err != nil {
		if os.IsNotExist(err) {
			return nil, nil
		}
		return nil, err
	}
	var jobs []JobDefinition
	for _, entry := range entries {
		if entry.IsDir() || !strings.HasSuffix(entry.Name(), ".yaml") {
			continue
		}
		job, err := e.loadJob(filepath.Join(dir, entry.Name()))
		if err != nil {
			return nil, err
		}
		jobs = append(jobs, job)
	}
	return jobs, nil
}

// Run executes a job by id.
func (e *Executor) Run(ctx context.Context, jobID string) error {
	jobs, err := e.ListJobs()
	if err != nil {
		return err
	}
	for _, job := range jobs {
		if job.ID == jobID {
			return e.runJob(ctx, job)
		}
	}
	return fmt.Errorf("job %q not found", jobID)
}

func (e *Executor) loadJob(path string) (JobDefinition, error) {
	raw, err := os.ReadFile(path)
	if err != nil {
		return JobDefinition{}, err
	}
	var job JobDefinition
	if err := yaml.Unmarshal(raw, &job); err != nil {
		return JobDefinition{}, err
	}
	if job.ID == "" {
		job.ID = strings.TrimSuffix(filepath.Base(path), filepath.Ext(path))
	}
	return job, nil
}

func (e *Executor) runJob(ctx context.Context, job JobDefinition) error {
	for i, step := range job.Steps {
		if err := e.runStep(ctx, step); err != nil {
			return fmt.Errorf("job %s step %d (%s): %w", job.ID, i, step.Type, err)
		}
	}
	return nil
}

func (e *Executor) runStep(ctx context.Context, step JobStep) error {
	switch step.Type {
	case StepHTTPFetch:
		return e.stepHTTPFetch(ctx, step.Config)
	case StepPlyDBUpsert:
		return e.stepPlyDBUpsert(step.Config)
	case StepSQLMigration, StepTransform:
		return nil
	default:
		return fmt.Errorf("unsupported step type %q", step.Type)
	}
}

func (e *Executor) stepHTTPFetch(ctx context.Context, cfg map[string]interface{}) error {
	url, _ := cfg["url"].(string)
	if strings.TrimSpace(url) == "" {
		return fmt.Errorf("http_fetch requires url")
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return err
	}
	resp, err := e.client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 400 {
		return fmt.Errorf("http_fetch status %d", resp.StatusCode)
	}
	outPath, _ := cfg["output"].(string)
	if outPath == "" {
		_, _ = io.Copy(io.Discard, resp.Body)
		return nil
	}
	abs := filepath.Join(e.projectRoot, outPath)
	if err := os.MkdirAll(filepath.Dir(abs), 0o755); err != nil {
		return err
	}
	f, err := os.Create(abs)
	if err != nil {
		return err
	}
	defer f.Close()
	_, err = io.Copy(f, resp.Body)
	return err
}

func (e *Executor) stepPlyDBUpsert(cfg map[string]interface{}) error {
	path := filepath.Join(e.projectRoot, "data", "plydb.json")
	payload, ok := cfg["document"].(map[string]interface{})
	if !ok {
		return fmt.Errorf("plydb_upsert requires document map")
	}
	var existing map[string]interface{}
	if raw, err := os.ReadFile(path); err == nil {
		_ = json.Unmarshal(raw, &existing)
	}
	if existing == nil {
		existing = map[string]interface{}{}
	}
	for k, v := range payload {
		existing[k] = v
	}
	raw, err := json.MarshalIndent(existing, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(path, append(raw, '\n'), 0o644)
}
