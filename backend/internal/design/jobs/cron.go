package jobs

import (
	"fmt"
	"strconv"
	"strings"
	"time"
)

// CronDue reports whether a five-field cron expression is due at ref, given lastRun.
func CronDue(cronExpr string, ref, lastRun time.Time) (bool, error) {
	return cronDue(cronExpr, ref, lastRun)
}

// cronDue reports whether a five-field cron expression is due at ref, given lastRun.
// Supports *, ranges, steps, and comma lists for minute/hour/dom/month/dow.
func cronDue(cronExpr string, ref, lastRun time.Time) (bool, error) {
	cronExpr = strings.TrimSpace(cronExpr)
	if cronExpr == "" {
		return false, nil
	}
	fields := strings.Fields(cronExpr)
	if len(fields) != 5 {
		return false, fmt.Errorf("expected 5 cron fields, got %d", len(fields))
	}
	if !lastRun.IsZero() && ref.Sub(lastRun) < time.Minute {
		return false, nil
	}
	checks := []struct {
		field string
		value int
		max   int
	}{
		{fields[0], ref.Minute(), 59},
		{fields[1], ref.Hour(), 23},
		{fields[2], ref.Day(), 31},
		{fields[3], int(ref.Month()), 12},
		{fields[4], int(ref.Weekday()), 6},
	}
	for _, c := range checks {
		ok, err := cronFieldMatches(c.field, c.value, c.max)
		if err != nil {
			return false, err
		}
		if !ok {
			return false, nil
		}
	}
	if !lastRun.IsZero() && !ref.After(lastRun) {
		return false, nil
	}
	return true, nil
}

func cronFieldMatches(field string, value, max int) (bool, error) {
	if field == "*" {
		return true, nil
	}
	for _, part := range strings.Split(field, ",") {
		part = strings.TrimSpace(part)
		if part == "" {
			continue
		}
		if strings.Contains(part, "/") {
			base, stepStr, ok := strings.Cut(part, "/")
			if !ok {
				return false, fmt.Errorf("invalid step %q", part)
			}
			step, err := strconv.Atoi(stepStr)
			if err != nil || step <= 0 {
				return false, fmt.Errorf("invalid step %q", part)
			}
			if base == "*" {
				if value%step == 0 {
					return true, nil
				}
				continue
			}
		}
		if strings.Contains(part, "-") {
			loStr, hiStr, ok := strings.Cut(part, "-")
			if !ok {
				return false, fmt.Errorf("invalid range %q", part)
			}
			lo, err1 := strconv.Atoi(loStr)
			hi, err2 := strconv.Atoi(hiStr)
			if err1 != nil || err2 != nil {
				return false, fmt.Errorf("invalid range %q", part)
			}
			if value >= lo && value <= hi {
				return true, nil
			}
			continue
		}
		n, err := strconv.Atoi(part)
		if err != nil {
			return false, fmt.Errorf("invalid cron field %q", part)
		}
		if n == value {
			return true, nil
		}
		_ = max
	}
	return false, nil
}
