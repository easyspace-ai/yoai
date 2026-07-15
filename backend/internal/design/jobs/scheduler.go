package jobs

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	"gopkg.in/yaml.v3"
)

// RoutineDefinition is a cron entry under data/routines/*.yaml.
type RoutineDefinition struct {
	ID     string `yaml:"id"`
	Cron   string `yaml:"cron"`
	JobID  string `yaml:"job_id"`
	Enable bool   `yaml:"enable"`
}

// Scheduler loads routines and runs due jobs on cron ticks.
type Scheduler struct {
	projectRoot string
	executor    *Executor
	lastTick    time.Time
	lastRunByID map[string]time.Time
}

func NewScheduler(projectRoot string) *Scheduler {
	return &Scheduler{
		projectRoot: projectRoot,
		executor:    NewExecutor(projectRoot),
		lastRunByID: make(map[string]time.Time),
	}
}

// ListRoutines scans data/routines/*.yaml.
func (s *Scheduler) ListRoutines() ([]RoutineDefinition, error) {
	dir := filepath.Join(s.projectRoot, "data", "routines")
	entries, err := os.ReadDir(dir)
	if err != nil {
		if os.IsNotExist(err) {
			return nil, nil
		}
		return nil, err
	}
	var routines []RoutineDefinition
	for _, entry := range entries {
		if entry.IsDir() || !strings.HasSuffix(entry.Name(), ".yaml") {
			continue
		}
		raw, err := os.ReadFile(filepath.Join(dir, entry.Name()))
		if err != nil {
			return nil, err
		}
		var routine RoutineDefinition
		if err := yaml.Unmarshal(raw, &routine); err != nil {
			return nil, err
		}
		if routine.ID == "" {
			routine.ID = strings.TrimSuffix(entry.Name(), filepath.Ext(entry.Name()))
		}
		routines = append(routines, routine)
	}
	return routines, nil
}

// TickDue runs enabled routines whose cron expression matches now (manual tick uses current time).
func (s *Scheduler) TickDue(ctx context.Context) error {
	return s.TickDueAt(ctx, time.Now().UTC())
}

// TickDueAt runs routines due at ref.
func (s *Scheduler) TickDueAt(ctx context.Context, ref time.Time) error {
	routines, err := s.ListRoutines()
	if err != nil {
		return err
	}
	s.lastTick = ref
	for _, routine := range routines {
		if !routine.Enable || strings.TrimSpace(routine.JobID) == "" {
			continue
		}
		cronExpr := strings.TrimSpace(routine.Cron)
		if cronExpr == "" {
			continue
		}
		lastRun := s.lastRunByID[routine.ID]
		due, err := cronDue(cronExpr, ref, lastRun)
		if err != nil {
			return fmt.Errorf("routine %q cron: %w", routine.ID, err)
		}
		if !due {
			continue
		}
		if err := s.executor.Run(ctx, routine.JobID); err != nil {
			return err
		}
		s.lastRunByID[routine.ID] = ref
	}
	return nil
}

func (s *Scheduler) LastTick() time.Time { return s.lastTick }
