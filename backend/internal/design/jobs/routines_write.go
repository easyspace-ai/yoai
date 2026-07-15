package jobs

import (
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"strings"

	"gopkg.in/yaml.v3"
)

var routineIDPattern = regexp.MustCompile(`^[a-z0-9][a-z0-9_-]{0,63}$`)

// WriteRoutine upserts a routine YAML under data/routines/<id>.yaml.
func WriteRoutine(projectRoot string, routine RoutineDefinition) error {
	if strings.TrimSpace(projectRoot) == "" {
		return fmt.Errorf("project root is required")
	}
	if routine.ID == "" {
		return fmt.Errorf("routine id is required")
	}
	if !routineIDPattern.MatchString(routine.ID) {
		return fmt.Errorf("invalid routine id %q", routine.ID)
	}
	cronExpr := strings.TrimSpace(routine.Cron)
	if cronExpr == "" {
		return fmt.Errorf("cron is required")
	}
	if strings.TrimSpace(routine.JobID) == "" {
		return fmt.Errorf("job_id is required")
	}
	dir := filepath.Join(projectRoot, "data", "routines")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return err
	}
	raw, err := yaml.Marshal(routine)
	if err != nil {
		return err
	}
	path := filepath.Join(dir, routine.ID+".yaml")
	return os.WriteFile(path, raw, 0o644)
}
