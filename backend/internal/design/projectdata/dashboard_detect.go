package projectdata

import (
	"encoding/json"
	"os"
	"path/filepath"
	"regexp"
	"strings"
)

var (
	socialMediaCoreTables = map[string]struct{}{
		"platform_stats": {},
		"daily_views":    {},
		"recent_posts":   {},
	}
	socialMediaFanTables = map[string]struct{}{
		"fan_age":    {},
		"fan_gender": {},
		"fan_region": {},
	}
	ecommerceTables = map[string]struct{}{
		"sales_metrics": {},
		"daily_stats":   {},
		"orders":        {},
	}
	sqlTableRefRe = regexp.MustCompile(`(?i)(?:from|join)\s+([a-z_][a-z0-9_]*)`)
)

type dashboardSpec struct {
	Title  string `json:"title"`
	Panels []struct {
		Query   string `json:"query"`
		Binding *struct {
			Query string `json:"query"`
		} `json:"binding"`
	} `json:"panels"`
}

func ensureDashboardMigrationsForSpec(projectPath string) error {
	spec, err := loadDashboardSpec(projectPath)
	if err != nil || spec == nil {
		return err
	}
	tables := tablesReferencedByDashboard(spec)
	title := strings.TrimSpace(spec.Title)
	if len(tables) == 0 && looksLikeSocialMediaDashboard(title) {
		return writeSocialMediaMigrationFiles(projectPath, true, true)
	}
	needCore := tableSetIntersects(tables, socialMediaCoreTables) || (looksLikeSocialMediaDashboard(title) && !tableSetIntersects(tables, ecommerceTables))
	needFan := tableSetIntersects(tables, socialMediaFanTables)
	if !needCore && !needFan {
		return nil
	}
	return writeSocialMediaMigrationFiles(projectPath, needCore, needFan)
}

func loadDashboardSpec(projectPath string) (*dashboardSpec, error) {
	dashPath := filepath.Join(projectPath, DataDirName, DashboardsSubdir, "main.json")
	raw, err := os.ReadFile(dashPath)
	if err != nil {
		if os.IsNotExist(err) {
			return nil, nil
		}
		return nil, err
	}
	var spec dashboardSpec
	if err := json.Unmarshal(raw, &spec); err != nil {
		return nil, err
	}
	return &spec, nil
}

func tablesReferencedByDashboard(spec *dashboardSpec) map[string]struct{} {
	found := map[string]struct{}{}
	for _, panel := range spec.Panels {
		for _, sql := range []string{panel.Query, bindingQuery(panel.Binding)} {
			for _, table := range extractSQLTableRefs(sql) {
				found[strings.ToLower(table)] = struct{}{}
			}
		}
	}
	return found
}

func bindingQuery(binding *struct {
	Query string `json:"query"`
}) string {
	if binding == nil {
		return ""
	}
	return binding.Query
}

func extractSQLTableRefs(sql string) []string {
	if strings.TrimSpace(sql) == "" {
		return nil
	}
	matches := sqlTableRefRe.FindAllStringSubmatch(sql, -1)
	out := make([]string, 0, len(matches))
	for _, m := range matches {
		if len(m) < 2 {
			continue
		}
		name := strings.ToLower(strings.TrimSpace(m[1]))
		if name == "" {
			continue
		}
		out = append(out, name)
	}
	return out
}

func tableSetIntersects(tables map[string]struct{}, want map[string]struct{}) bool {
	for table := range tables {
		if _, ok := want[table]; ok {
			return true
		}
	}
	return false
}

func looksLikeSocialMediaDashboard(title string) bool {
	title = strings.ToLower(title)
	for _, kw := range []string{
		"自媒体", "粉丝", "社交", "小红书", "抖音", "b站", "微博", "视频号", "运营数据", "内容运营", "头条号", "公众号",
	} {
		if strings.Contains(title, strings.ToLower(kw)) {
			return true
		}
	}
	return false
}

func writeSocialMediaMigrationFiles(projectPath string, needCore, needFan bool) error {
	migrationsDir := filepath.Join(projectPath, DataDirName, MigrationsSubdir)
	if err := os.MkdirAll(migrationsDir, 0o755); err != nil {
		return err
	}
	if needCore {
		if err := writeMigrationIfMissing(migrationsDir, socialMediaMigrationFile, SocialMediaDashboardMigrationSQL); err != nil {
			return err
		}
	}
	if needFan {
		if err := writeMigrationIfMissing(migrationsDir, fanDemographicsMigrationFile, FanDemographicsMigrationSQL); err != nil {
			return err
		}
	}
	return nil
}

func writeMigrationIfMissing(dir, filename, sql string) error {
	path := filepath.Join(dir, filename)
	if _, err := os.Stat(path); err == nil {
		return nil
	} else if !os.IsNotExist(err) {
		return err
	}
	return os.WriteFile(path, []byte(sql), 0o644)
}
