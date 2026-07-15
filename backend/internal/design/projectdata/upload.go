package projectdata

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"strings"
)

var uploadCatalogSanitizer = regexp.MustCompile(`[^a-z0-9_]+`)

// RegisterUploadedFile adds or updates a plydb.json catalog entry for a file in data/files/.
func RegisterUploadedFile(projectBase, projectID, filename string) (catalog string, err error) {
	ext := strings.ToLower(filepath.Ext(filename))
	switch ext {
	case ".csv", ".json", ".parquet", ".duckdb":
	default:
		return "", fmt.Errorf("unsupported file type %q (allowed: .csv, .json, .parquet, .duckdb)", ext)
	}

	if err := EnsureLayout(projectBase, projectID); err != nil {
		return "", err
	}

	cfgPath := PlyDBConfigPath(projectBase, projectID)
	raw, err := os.ReadFile(cfgPath)
	if err != nil {
		return "", err
	}

	var cfg map[string]any
	if err := json.Unmarshal(raw, &cfg); err != nil {
		return "", fmt.Errorf("parse plydb.json: %w", err)
	}
	databases, ok := cfg["databases"].(map[string]any)
	if !ok || databases == nil {
		databases = map[string]any{}
		cfg["databases"] = databases
	}

	relPath := "./files/" + filename
	catalog = catalogNameFromFilename(filename)
	if existing, ok := databases[catalog].(map[string]any); ok {
		if existingPath, _ := existing["path"].(string); existingPath != relPath {
			catalog = uniqueCatalogName(databases, catalog)
		}
	} else if _, exists := databases[catalog]; exists {
		catalog = uniqueCatalogName(databases, catalog)
	}
	databases[catalog] = map[string]any{
		"type": "file",
		"path": relPath,
		"metadata": map[string]any{
			"name":        filename,
			"description": fmt.Sprintf("Uploaded %s file", strings.TrimPrefix(ext, ".")),
		},
	}

	out, err := json.MarshalIndent(cfg, "", "  ")
	if err != nil {
		return "", err
	}
	if err := os.WriteFile(cfgPath, out, 0o644); err != nil {
		return "", err
	}
	return catalog, nil
}

func catalogNameFromFilename(filename string) string {
	stem := strings.TrimSuffix(filename, filepath.Ext(filename))
	stem = strings.ToLower(stem)
	stem = uploadCatalogSanitizer.ReplaceAllString(stem, "_")
	stem = strings.Trim(stem, "_")
	if stem == "" {
		return "upload"
	}
	return stem
}

func uniqueCatalogName(databases map[string]any, base string) string {
	if _, exists := databases[base]; !exists {
		return base
	}
	for i := 2; ; i++ {
		candidate := fmt.Sprintf("%s_%d", base, i)
		if _, exists := databases[candidate]; !exists {
			return candidate
		}
	}
}
