package main

import (
	"context"
	"fmt"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"syscall"
	"time"

	"github.com/gin-gonic/gin"
	"go.uber.org/zap"

	"github.com/leven/workbench/internal/app"
	"github.com/leven/workbench/internal/common/config"
	"github.com/leven/workbench/internal/common/logger"
)

func main() {
	// Load configuration via viper (env WORKBENCH_* + defaults)
	cfg, err := config.Load()
	if err != nil {
		fmt.Fprintf(os.Stderr, "failed to load config: %v\n", err)
		os.Exit(1)
	}

	// Initialize zap logger
	logCfg := logger.LoggingConfig{
		Level:      cfg.Logging.Level,
		Format:     cfg.Logging.Format,
		OutputPath: cfg.Logging.OutputPath,
	}
	logr, err := logger.NewLogger(logCfg)
	if err != nil {
		fmt.Fprintf(os.Stderr, "failed to initialize logger: %v\n", err)
		os.Exit(1)
	}
	defer logr.Sync()
	logger.SetDefault(logr)

	// Resolve paths
	homeDir := cfg.ResolvedHomeDir()
	dataDir := cfg.ResolvedDataDir()
	vaultsDir := filepath.Join(homeDir, "vaults")

	// Ensure data directories exist
	if err := os.MkdirAll(dataDir, 0755); err != nil {
		logr.Fatal("failed to create data directory", zap.Error(err))
	}
	if err := os.MkdirAll(vaultsDir, 0755); err != nil {
		logr.Fatal("failed to create vaults directory", zap.Error(err))
	}

	// Determine DB path
	dbPath := cfg.Database.Path
	if dbPath == "" {
		dbPath = filepath.Join(dataDir, "workbench.db")
	}

	// Initialize application
	a, err := app.New(app.Config{
		HomeDir:   homeDir,
		DBPath:    dbPath,
		VaultsDir: vaultsDir,
		Logger:    logr,
	})
	if err != nil {
		logr.Fatal("failed to initialize application", zap.Error(err))
	}
	defer a.Close()

	// Create Gin engine with middleware
	router := gin.New()
	router.Use(gin.Recovery())

	// Setup routes
	a.SetupRoutes(router)

	// Start HTTP server
	addr := fmt.Sprintf("%s:%d", cfg.Server.Host, cfg.Server.Port)
	srv := &http.Server{
		Addr:    addr,
		Handler: router,
	}

	// Graceful shutdown
	go func() {
		sigCh := make(chan os.Signal, 1)
		signal.Notify(sigCh, syscall.SIGINT, syscall.SIGTERM)
		<-sigCh
		logr.Info("shutting down...")
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		srv.Shutdown(ctx)
	}()

	logr.Info("Workbench server starting", zap.String("addr", addr))
	if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
		logr.Fatal("server error", zap.Error(err))
	}
}
