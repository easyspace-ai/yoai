package projectdata

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"gopkg.in/yaml.v3"
)

const luckableManifestName = "luckable.yaml"

// Manifest is the minimal project entry contract for standalone Luckable exports.
type Manifest struct {
	Template            string    `yaml:"template"`
	DataDir             string    `yaml:"data_dir"`
	Serve               ServeSpec `yaml:"serve"`
	WhaleHome           string    `yaml:"whale_home"`
	DefaultAgentProfile string    `yaml:"default_agent_profile_id"`
	DefaultAgentSlug    string    `yaml:"default_agent_slug"`
	Jobs                []string  `yaml:"jobs"`
}

// ServeSpec describes the standalone static/API server.
type ServeSpec struct {
	Host string `yaml:"host"`
	Port int    `yaml:"port"`
}

// LoadManifest reads luckable.yaml from projectRoot.
func LoadManifest(projectRoot string) (*Manifest, error) {
	path := filepath.Join(projectRoot, luckableManifestName)
	raw, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("read luckable.yaml: %w", err)
	}
	var manifest Manifest
	if err := yaml.Unmarshal(raw, &manifest); err != nil {
		return nil, fmt.Errorf("parse luckable.yaml: %w", err)
	}
	manifest.applyDefaults()
	return &manifest, nil
}

// WriteManifest writes a new luckable.yaml for scaffolded projects.
func WriteManifest(projectRoot string, manifest Manifest) error {
	manifest.applyDefaults()
	raw, err := yaml.Marshal(manifest)
	if err != nil {
		return err
	}
	path := filepath.Join(projectRoot, luckableManifestName)
	return os.WriteFile(path, raw, 0o644)
}

func (m *Manifest) applyDefaults() {
	if strings.TrimSpace(m.DataDir) == "" {
		m.DataDir = DataDirName
	}
	if strings.TrimSpace(m.WhaleHome) == "" {
		m.WhaleHome = ".whale"
	}
	if m.Serve.Host == "" {
		m.Serve.Host = "127.0.0.1"
	}
	if m.Serve.Port == 0 {
		m.Serve.Port = 5173
	}
	if strings.TrimSpace(m.Template) == "" {
		m.Template = "vite-react"
	}
}

// ReadTemplateID returns the scaffold template id from .luckable/project.json or luckable.yaml.
func ReadTemplateID(projectPath string) string {
	metaPath := filepath.Join(projectPath, ".luckable", "project.json")
	if raw, err := os.ReadFile(metaPath); err == nil {
		var meta struct {
			TemplateID string `json:"templateId"`
		}
		if json.Unmarshal(raw, &meta) == nil && strings.TrimSpace(meta.TemplateID) != "" {
			return meta.TemplateID
		}
	}
	if manifest, err := LoadManifest(projectPath); err == nil && strings.TrimSpace(manifest.Template) != "" {
		return manifest.Template
	}
	return ""
}
