// Package config provides configuration management for Workbench.
package config

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"github.com/spf13/viper"
)

const workbenchHomeSubdir = ".workbench"

// Config holds all configuration sections for Workbench.
type Config struct {
	HomeDir  string        `mapstructure:"homeDir"`
	Server   ServerConfig  `mapstructure:"server"`
	Database DatabaseConfig `mapstructure:"database"`
	Logging  LoggingConfig `mapstructure:"logging"`
	Features FeaturesConfig `mapstructure:"features"`
}

// ServerConfig holds HTTP server configuration.
type ServerConfig struct {
	Host string `mapstructure:"host"`
	Port int    `mapstructure:"port"`
}

// DatabaseConfig holds database connection configuration.
type DatabaseConfig struct {
	Driver string `mapstructure:"driver"`
	Path   string `mapstructure:"path"`
}

// LoggingConfig holds logging configuration.
type LoggingConfig struct {
	Level      string `mapstructure:"level"`
	Format     string `mapstructure:"format"`
	OutputPath string `mapstructure:"outputPath"`
}

// FeaturesConfig holds feature flags.
type FeaturesConfig struct {
	Design bool `mapstructure:"design" json:"design"`
}

// ResolvedHomeDir returns the Workbench root directory.
func (c *Config) ResolvedHomeDir() string {
	if c.HomeDir != "" {
		if strings.HasPrefix(c.HomeDir, "~/") {
			home, _ := os.UserHomeDir()
			return filepath.Join(home, c.HomeDir[2:])
		}
		return c.HomeDir
	}
	home, err := os.UserHomeDir()
	if err != nil {
		return workbenchHomeSubdir
	}
	return filepath.Join(home, workbenchHomeSubdir)
}

// ResolvedDataDir returns the base data directory.
func (c *Config) ResolvedDataDir() string {
	return filepath.Join(c.ResolvedHomeDir(), "data")
}

// Load reads configuration from environment variables, config file, and defaults.
func Load() (*Config, error) {
	v := viper.New()
	setDefaults(v)

	v.SetEnvPrefix("WORKBENCH")
	v.SetEnvKeyReplacer(strings.NewReplacer(".", "_"))
	v.AutomaticEnv()

	// Explicit bindings for common env vars
	_ = v.BindEnv("homeDir", "WORKBENCH_HOME_DIR")
	_ = v.BindEnv("server.port", "WORKBENCH_SERVER_PORT")
	_ = v.BindEnv("logging.level", "WORKBENCH_LOG_LEVEL")
	_ = v.BindEnv("features.design", "WORKBENCH_FEATURES_DESIGN")

	v.SetConfigName("config")
	v.SetConfigType("yaml")
	v.AddConfigPath(".")
	v.AddConfigPath("/etc/workbench/")

	if err := v.ReadInConfig(); err != nil {
		if _, ok := err.(viper.ConfigFileNotFoundError); !ok {
			return nil, fmt.Errorf("error reading config file: %w", err)
		}
	}

	var cfg Config
	if err := v.Unmarshal(&cfg); err != nil {
		return nil, fmt.Errorf("error unmarshaling config: %w", err)
	}

	return &cfg, nil
}

func setDefaults(v *viper.Viper) {
	v.SetDefault("server.host", "0.0.0.0")
	v.SetDefault("server.port", 38430)
	v.SetDefault("database.driver", "sqlite")
	v.SetDefault("database.path", "")
	v.SetDefault("logging.level", "info")
	v.SetDefault("logging.format", "text")
	v.SetDefault("logging.outputPath", "stdout")
	v.SetDefault("features.design", false)
}
