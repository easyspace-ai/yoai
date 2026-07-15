package app

import (
	"context"
	"fmt"
	"log"
	"path/filepath"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/jmoiron/sqlx"
	_ "github.com/mattn/go-sqlite3"
	"go.uber.org/zap"

	"github.com/leven/workbench/internal/agent"
	"github.com/leven/workbench/internal/common/logger"
	"github.com/leven/workbench/internal/db"
	"github.com/leven/workbench/internal/design"
	"github.com/leven/workbench/internal/design/jobs"
	designrepo "github.com/leven/workbench/internal/design/repository"
	"github.com/leven/workbench/internal/design/scaffold"
	designsvc "github.com/leven/workbench/internal/design/service"
	"github.com/leven/workbench/internal/feed"
	"github.com/leven/workbench/internal/kb"
	"github.com/leven/workbench/internal/session"
	"github.com/leven/workbench/internal/workflow"
	"github.com/leven/workbench/internal/writing"
	"github.com/leven/workbench/internal/ws"
)

// Config holds application configuration.
type Config struct {
	HomeDir   string
	DBPath    string
	VaultsDir string
	Logger    *logger.Logger
}

// App is the main application container.
type App struct {
	cfg       Config
	pool      *db.Pool
	hub       *ws.Hub
	log       *logger.Logger
	jobRunner *jobs.BackgroundRunner
}

// New creates a new App instance.
func New(cfg Config) (*App, error) {
	pool, err := db.NewPool(cfg.DBPath)
	if err != nil {
		return nil, fmt.Errorf("open database: %w", err)
	}

	if err := migrate(pool.Writer()); err != nil {
		pool.Close()
		return nil, fmt.Errorf("migrate database: %w", err)
	}

	hub := ws.NewHub()
	go hub.Run()

	log := cfg.Logger
	if log == nil {
		log = logger.Default()
	}

	return &App{
		cfg:  cfg,
		pool: pool,
		hub:  hub,
		log:  log,
	}, nil
}

// Close releases all resources.
func (a *App) Close() error {
	a.hub.Stop()
	if a.jobRunner != nil {
		a.jobRunner.Stop()
	}
	return a.pool.Close()
}

// DB returns the writer database connection.
func (a *App) DB() *db.Pool {
	return a.pool
}

// Hub returns the WebSocket hub.
func (a *App) Hub() *ws.Hub {
	return a.hub
}

// SetupRoutes configures all HTTP routes.
func (a *App) SetupRoutes(router *gin.Engine) {
	// Health check
	router.GET("/api/health", func(c *gin.Context) {
		c.JSON(200, gin.H{"status": "ok"})
	})

	eventBridge := session.NewEventBridge()

	api := router.Group("/api")
	{
		// Workspace (local directory browsing)
		wsHandler := kb.NewWorkspaceHandler()
		a.registerWorkspaceRoutes(api, wsHandler)

		// Knowledge base (legacy vault support)
		kbHandler := kb.NewHandler(a.pool.Writer(), a.cfg.VaultsDir)
		a.registerKBRoutes(api, kbHandler)

		// RSS Feed
		feedHandler := feed.NewHandler(a.pool.Writer())
		a.registerFeedRoutes(api, feedHandler)

		// Agent Management
		agentHandler := agent.NewHandler(a.pool.Writer())
		a.registerAgentRoutes(api, agentHandler)

		// Session Management (Chat)
		sessionHandler := session.NewHandler(a.pool.Writer(), eventBridge, feedHandler)
		a.registerSessionRoutes(api, sessionHandler)

		// AI Writing
		writingHandler := writing.NewHandler(a.pool.Writer())
		a.registerWritingRoutes(api, writingHandler)

		// Workflow Engine
		workflowHandler := workflow.NewHandler(a.pool.Writer())
		a.registerWorkflowRoutes(api, workflowHandler)

		// Design Workspace
		designProjectsDir := filepath.Join(a.cfg.HomeDir, "design-projects")
		templateDir := scaffold.ResolveTemplateDir(a.cfg.HomeDir)
		designRepo, err := designrepo.New(a.pool.Writer(), a.log)
		if err != nil {
			a.log.Error("Failed to create design repository", zap.Error(err))
		} else {
			designSvc := designsvc.NewService(designsvc.Options{
				Repo:        designRepo,
				ProjectBase: designProjectsDir,
				TemplateDir: templateDir,
				Log:         a.log,
			})
			designHandler := design.NewHandler(designSvc)
			designHandler.RegisterRoutes(api.Group("/design"))
		
			// Start background job runner for cron-based design routines.
			a.jobRunner = jobs.NewBackgroundRunner(
				time.Minute,
				func(ctx context.Context) ([]string, error) {
					return designSvc.ListProjectRoots(ctx)
				},
			)
			a.jobRunner.Start(context.Background())
		}
	}

	// WebSocket
	router.GET("/ws", func(c *gin.Context) {
		ws.ServeWs(a.hub, c.Writer, c.Request)
	})

	// Session event WebSocket
	router.GET("/api/sessions/:id/ws", func(c *gin.Context) {
		eventBridge.ServeWS(c)
	})

	// Fallback for unmatched routes
	router.NoRoute(func(c *gin.Context) {
		c.JSON(200, gin.H{"message": "Workbench API server. Frontend served separately in development."})
	})
}

func (a *App) registerWorkspaceRoutes(r *gin.RouterGroup, h *kb.WorkspaceHandler) {
	r.POST("/workspace/open", h.OpenWorkspace)
	r.GET("/workspace", h.GetWorkspace)
	r.GET("/workspace/tree", h.GetTree)
	r.GET("/workspace/file", h.GetFile)
	r.PUT("/workspace/file", h.SaveFile)
	r.DELETE("/workspace/file", h.DeleteFile)
	r.POST("/workspace/file", h.CreateFile)
	r.POST("/workspace/rename", h.RenameFile)
	r.GET("/workspace/search", h.Search)
}

func (a *App) registerKBRoutes(r *gin.RouterGroup, h *kb.Handler) {
	kb := r.Group("/kb")
	{
		kb.GET("/vaults", h.ListVaults)
		kb.POST("/vaults", h.CreateVault)
		kb.GET("/vaults/:vaultID/files", h.ListFiles)
		kb.GET("/vaults/:vaultID/files/*filePath", h.GetFile)
		kb.PUT("/vaults/:vaultID/files/*filePath", h.SaveFile)
		kb.DELETE("/vaults/:vaultID/files/*filePath", h.DeleteFile)
		kb.GET("/vaults/:vaultID/search", h.Search)
	}
}

func (a *App) registerFeedRoutes(r *gin.RouterGroup, h *feed.Handler) {
	f := r.Group("/feed")
	{
		// Sources
		f.GET("/sources", h.ListSources)
		f.POST("/sources", h.AddSource)
		f.PATCH("/sources/:sourceID", h.RenameSource)
		f.DELETE("/sources/:sourceID", h.DeleteSource)
		f.POST("/sources/:sourceID/refresh", h.RefreshSource)
		f.POST("/sources/import-opml", h.ImportOPML)

		// Articles
		f.GET("/sources/:sourceID/articles", h.ListArticles)
		f.GET("/articles", h.ListAllArticles)
		f.PUT("/articles/:articleID/read", h.MarkRead)
		f.PUT("/articles/:articleID/star", h.ToggleStar)

		// Content extraction
		f.GET("/fetch-content", h.FetchContent)
		f.GET("/favicon", h.Favicon)

		// Search
		f.GET("/articles/search", h.SearchArticlesHandler)

		// Settings
		f.GET("/settings", h.GetSettings)
		f.PATCH("/settings", h.UpdateSettings)
	}

	// Start background poller
	h.StartBackgroundJobs()
}

func (a *App) registerAgentRoutes(r *gin.RouterGroup, h *agent.Handler) {
	ag := r.Group("/agents")
	{
		ag.GET("/", h.ListAgents)
		ag.POST("/", h.CreateAgent)
		ag.GET("/:id", h.GetAgent)
		ag.PATCH("/:id", h.UpdateAgent)
		ag.PATCH("/:id/status", h.UpdateAgentStatus)
		ag.DELETE("/:id", h.DeleteAgent)
		ag.GET("/:id/instructions", h.ListInstructions)
		ag.GET("/:id/instructions/:filename", h.GetInstruction)
		ag.PUT("/:id/instructions/:filename", h.UpsertInstruction)
		ag.DELETE("/:id/instructions/:filename", h.DeleteInstruction)
		ag.GET("/:id/skills", h.GetAgentSkills)
		ag.PUT("/:id/skills", h.BindSkills)
		ag.GET("/:id/memory", h.ListMemory)
		ag.PUT("/:id/memory", h.UpsertMemory)
		ag.DELETE("/:id/memory/:entryId", h.DeleteMemory)
		ag.DELETE("/:id/memory", h.ClearAllMemory)
		ag.GET("/:id/mcp", h.GetMcpConfig)
		ag.PUT("/:id/mcp", h.UpsertMcpConfig)
	}
	r.GET("/skills", h.ListSkills)
	r.POST("/skills", h.CreateSkill)
	r.PUT("/skills/:skillId", h.UpdateSkill)
	r.DELETE("/skills/:skillId", h.DeleteSkill)
}

func (a *App) registerSessionRoutes(r *gin.RouterGroup, h *session.Handler) {
	s := r.Group("/sessions")
	{
		s.GET("/", h.ListSessions)
		s.POST("/", h.CreateSession)
		s.GET("/:id", h.GetSession)
		s.PATCH("/:id", h.UpdateSession)
		s.DELETE("/:id", h.DeleteSession)
		s.GET("/:id/messages", h.ListMessages)
		s.POST("/:id/messages", h.SendMessage)
		s.POST("/:id/abort", h.AbortMessage)
		s.POST("/:id/compact", h.CompactSession)
		s.POST("/:id/permission", h.RespondToPermission)
		s.POST("/:id/tool-result", h.SendToolResult)
		s.GET("/:id/stream", h.StreamSession)
	}
}

func (a *App) registerWritingRoutes(r *gin.RouterGroup, h *writing.Handler) {
	w := r.Group("/writing")
	{
		w.GET("/templates", h.ListTemplates)
		w.POST("/generate", h.Generate)
		w.GET("/documents", h.ListDocuments)
		w.GET("/documents/:docID", h.GetDocument)
		w.PUT("/documents/:docID", h.SaveDocument)
	}
}

func (a *App) registerWorkflowRoutes(r *gin.RouterGroup, h *workflow.Handler) {
	r.GET("/workflow/palette", h.GetPalette)
	wf := r.Group("/workflow/workflows")
	{
		wf.GET("/", h.ListWorkflows)
		wf.POST("/", h.CreateWorkflow)
		wf.GET("/:id", h.GetWorkflow)
		wf.PATCH("/:id", h.UpdateWorkflow)
		wf.DELETE("/:id", h.DeleteWorkflow)
		wf.POST("/:id/run", h.RunWorkflow)
		wf.GET("/:id/executions", h.ListExecutions)
		wf.GET("/:id/executions/:execId", h.GetExecution)
	}
}

// migrate creates the initial database schema.
func migrate(db *sqlx.DB) error {
	schema := `
	CREATE TABLE IF NOT EXISTS vaults (
		id TEXT PRIMARY KEY,
		name TEXT NOT NULL,
		path TEXT NOT NULL UNIQUE,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
	);

	CREATE TABLE IF NOT EXISTS feed_sources (
		id TEXT PRIMARY KEY,
		title TEXT NOT NULL,
		url TEXT NOT NULL UNIQUE,
		folder TEXT DEFAULT '',
		fetch_interval INTEGER DEFAULT 3600,
		last_fetched_at DATETIME,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP
	);

	CREATE TABLE IF NOT EXISTS feed_articles (
		id TEXT PRIMARY KEY,
		source_id TEXT NOT NULL REFERENCES feed_sources(id) ON DELETE CASCADE,
		title TEXT NOT NULL,
		url TEXT NOT NULL,
		author TEXT DEFAULT '',
		summary TEXT DEFAULT '',
		content TEXT DEFAULT '',
		published_at DATETIME,
		pub_ts INTEGER,
		is_read INTEGER DEFAULT 0,
		is_starred INTEGER DEFAULT 0,
		starred_at INTEGER,
		audio_url TEXT DEFAULT '',
		audio_duration TEXT DEFAULT '',
		content_updated_at INTEGER,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP
	);

	CREATE INDEX IF NOT EXISTS idx_feed_articles_source ON feed_articles(source_id);
	CREATE INDEX IF NOT EXISTS idx_feed_articles_published ON feed_articles(published_at);

	CREATE TABLE IF NOT EXISTS feed_settings (
		key TEXT PRIMARY KEY,
		value TEXT NOT NULL
	);

	CREATE TABLE IF NOT EXISTS documents (
		id TEXT PRIMARY KEY,
		title TEXT NOT NULL,
		content TEXT DEFAULT '',
		outline TEXT DEFAULT '[]',
		template_id TEXT DEFAULT '',
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
	);

	CREATE TABLE IF NOT EXISTS writing_templates (
		id TEXT PRIMARY KEY,
		name TEXT NOT NULL,
		description TEXT DEFAULT '',
		prompt TEXT NOT NULL,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP
	);

	CREATE TABLE IF NOT EXISTS agent_profiles (
		id TEXT PRIMARY KEY,
		name TEXT NOT NULL,
		agent_id TEXT DEFAULT '',
		agent_display_name TEXT DEFAULT '',
		specialist_type TEXT DEFAULT '',
		role TEXT NOT NULL DEFAULT 'worker',
		icon TEXT DEFAULT '',
		reports_to TEXT DEFAULT '',
		model TEXT DEFAULT '',
		mode TEXT DEFAULT '',
		billing_type TEXT DEFAULT '',
		auto_approve INTEGER DEFAULT 0,
		cli_passthrough INTEGER DEFAULT 0,
		permissions TEXT DEFAULT '{}',
		settings TEXT DEFAULT '{}',
		max_concurrent_sessions INTEGER DEFAULT 3,
		cooldown_sec INTEGER DEFAULT 0,
		skip_idle_runs INTEGER DEFAULT 0,
		failure_threshold INTEGER,
		consecutive_failures INTEGER DEFAULT 0,
		budget_monthly_cents INTEGER DEFAULT 0,
		status TEXT NOT NULL DEFAULT 'idle',
		pause_reason TEXT DEFAULT '',
		last_run_finished_at DATETIME,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
	);

	CREATE TABLE IF NOT EXISTS agent_instructions (
		id TEXT PRIMARY KEY,
		agent_profile_id TEXT NOT NULL REFERENCES agent_profiles(id) ON DELETE CASCADE,
		filename TEXT NOT NULL,
		content TEXT NOT NULL DEFAULT '',
		is_entry INTEGER DEFAULT 0
	);
	CREATE INDEX IF NOT EXISTS idx_agent_instructions_profile ON agent_instructions(agent_profile_id);

	CREATE TABLE IF NOT EXISTS agent_memories (
		id TEXT PRIMARY KEY,
		agent_profile_id TEXT NOT NULL REFERENCES agent_profiles(id) ON DELETE CASCADE,
		layer TEXT NOT NULL DEFAULT 'operating',
		key TEXT NOT NULL,
		content TEXT NOT NULL DEFAULT '',
		metadata TEXT DEFAULT '',
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
	);
	CREATE INDEX IF NOT EXISTS idx_agent_memories_profile ON agent_memories(agent_profile_id);
	CREATE UNIQUE INDEX IF NOT EXISTS idx_agent_memories_key ON agent_memories(agent_profile_id, layer, key);

	CREATE TABLE IF NOT EXISTS agent_mcp_configs (
		id TEXT PRIMARY KEY,
		profile_id TEXT NOT NULL UNIQUE REFERENCES agent_profiles(id) ON DELETE CASCADE,
		enabled INTEGER DEFAULT 0,
		servers TEXT DEFAULT '{}',
		meta TEXT DEFAULT '{}'
	);

	CREATE TABLE IF NOT EXISTS skills (
		id TEXT PRIMARY KEY,
		slug TEXT NOT NULL UNIQUE,
		name TEXT NOT NULL,
		description TEXT DEFAULT '',
		content TEXT NOT NULL DEFAULT '',
		is_system INTEGER DEFAULT 0,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP
	);

	CREATE TABLE IF NOT EXISTS agent_skills (
		agent_id TEXT NOT NULL REFERENCES agent_profiles(id) ON DELETE CASCADE,
		skill_id TEXT NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
		PRIMARY KEY (agent_id, skill_id)
	);

	CREATE TABLE IF NOT EXISTS sessions (
		id TEXT PRIMARY KEY,
		title TEXT NOT NULL DEFAULT 'New Chat',
		agent_id TEXT NOT NULL REFERENCES agent_profiles(id) ON DELETE CASCADE,
		status TEXT NOT NULL DEFAULT 'active',
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
	);
	CREATE INDEX IF NOT EXISTS idx_sessions_agent ON sessions(agent_id);
	CREATE INDEX IF NOT EXISTS idx_sessions_updated ON sessions(updated_at);

	CREATE TABLE IF NOT EXISTS messages (
		id TEXT PRIMARY KEY,
		session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
		role TEXT NOT NULL DEFAULT 'user',
		content TEXT NOT NULL DEFAULT '',
		metadata TEXT DEFAULT '',
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP
	);
	CREATE INDEX IF NOT EXISTS idx_messages_session ON messages(session_id);

	CREATE TABLE IF NOT EXISTS workflows (
		id TEXT PRIMARY KEY,
		name TEXT NOT NULL,
		description TEXT DEFAULT '',
		nodes TEXT DEFAULT '[]',
		edges TEXT DEFAULT '[]',
		cron_expression TEXT DEFAULT '',
		enabled INTEGER DEFAULT 0,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
	);

	CREATE TABLE IF NOT EXISTS workflow_executions (
		id TEXT PRIMARY KEY,
		workflow_id TEXT NOT NULL REFERENCES workflows(id) ON DELETE CASCADE,
		status TEXT NOT NULL DEFAULT 'running',
		started_at DATETIME NOT NULL,
		finished_at DATETIME,
		logs TEXT DEFAULT '',
		node_results TEXT DEFAULT '{}'
	);
	CREATE INDEX IF NOT EXISTS idx_wf_exec_workflow ON workflow_executions(workflow_id);
	CREATE INDEX IF NOT EXISTS idx_wf_exec_started ON workflow_executions(started_at);
	`
	_, err := db.Exec(schema)
	if err != nil {
		return fmt.Errorf("create schema: %w", err)
	}

	// Migrate: add columns that may be missing from older databases.
	// SQLite ALTER TABLE ADD COLUMN does not support IF NOT EXISTS,
	// so we ignore "duplicate column" errors.
	migrations := []string{
		"ALTER TABLE agent_profiles ADD COLUMN specialist_type TEXT DEFAULT '';",
		"ALTER TABLE agent_profiles ADD COLUMN agent_id TEXT DEFAULT '';",
		"ALTER TABLE agent_profiles ADD COLUMN agent_display_name TEXT DEFAULT '';",
		"ALTER TABLE agent_profiles ADD COLUMN billing_type TEXT DEFAULT '';",
		"ALTER TABLE agent_profiles ADD COLUMN cli_passthrough INTEGER DEFAULT 0;",
		"ALTER TABLE agent_profiles ADD COLUMN skip_idle_runs INTEGER DEFAULT 0;",
		"ALTER TABLE agent_profiles ADD COLUMN cooldown_sec INTEGER DEFAULT 0;",
		"ALTER TABLE agent_profiles ADD COLUMN failure_threshold INTEGER;",
		"ALTER TABLE agent_profiles ADD COLUMN consecutive_failures INTEGER DEFAULT 0;",
		"ALTER TABLE agent_profiles ADD COLUMN pause_reason TEXT DEFAULT '';",
		"ALTER TABLE agent_profiles ADD COLUMN last_run_finished_at DATETIME;",
	}
	// Feed article schema migrations
	feedMigrations := []string{
		"ALTER TABLE feed_articles ADD COLUMN pub_ts INTEGER;",
		"ALTER TABLE feed_articles ADD COLUMN starred_at INTEGER;",
		"ALTER TABLE feed_articles ADD COLUMN audio_url TEXT DEFAULT '';",
		"ALTER TABLE feed_articles ADD COLUMN audio_duration TEXT DEFAULT '';",
		"ALTER TABLE feed_articles ADD COLUMN content_updated_at INTEGER;",
	}
	for _, m := range migrations {
		db.Exec(m) // ignore duplicate column error
	}
	for _, m := range feedMigrations {
		db.Exec(m) // ignore duplicate column error
	}

	// Backfill starred_at for existing starred rows
	db.Exec(`UPDATE feed_articles SET starred_at = CAST(strftime('%s', created_at) AS INTEGER) * 1000 WHERE is_starred = 1 AND starred_at IS NULL`)

	// Create conditional indexes after migrations ensure columns exist
	db.Exec(`CREATE INDEX IF NOT EXISTS idx_feed_articles_starred ON feed_articles(starred_at DESC) WHERE is_starred = 1`)
	db.Exec(`CREATE INDEX IF NOT EXISTS idx_feed_articles_podcast ON feed_articles(published_at DESC) WHERE audio_url IS NOT NULL AND audio_url != ''`)

	// Seed default feed settings
	db.Exec(`INSERT OR IGNORE INTO feed_settings (key, value) VALUES ('rsshub_base_url', 'http://localhost:1200')`)

	// Initialize FTS5 search index (non-fatal on macOS where sqlite3 lacks FTS5)
	if err := feed.InitFTS(db); err != nil {
		log.Println("WARN: FTS5 search unavailable, falling back to LIKE queries:", err)
	}

	seedTemplates(db)

	return nil
}

// seedTemplates inserts default writing templates if the table is empty.
func seedTemplates(db *sqlx.DB) {
	var count int
	db.QueryRow("SELECT COUNT(*) FROM writing_templates").Scan(&count)
	if count > 0 {
		return
	}

	type tpl struct {
		id, name, desc, prompt string
	}
	templates := []tpl{
		{
			"tpl-blog", "Blog Post",
			"SEO-optimized blog post with headings and call-to-action",
			"Write a comprehensive blog post about the given topic. Include an attention-grabbing title, introduction, well-structured sections with H2/H3 headings, practical examples, and a strong conclusion with a call-to-action.",
		},
		{
			"tpl-tech", "Technical Article",
			"In-depth technical article with code examples and explanations",
			"Write a detailed technical article explaining the concept clearly. Include code snippets where relevant, break down complex ideas into digestible sections, provide practical use cases, and end with best practices or gotchas.",
		},
		{
			"tpl-paper", "Research Summary",
			"Academic-style paper summary with abstract and methodology",
			"Summarize the research findings in an academic style. Structure with: Abstract, Introduction, Methodology, Key Findings, Discussion, and Conclusion. Maintain an objective and precise tone.",
		},
		{
			"tpl-email", "Newsletter",
			"Engaging email newsletter with personal touch",
			"Draft a friendly email newsletter. Start with a warm greeting, share the main content in a conversational tone, include bullet points for key takeaways, and end with a personal note and call-to-action.",
		},
		{
			"tpl-report", "Report",
			"Structured business or project report with executive summary",
			"Create a professional report. Include: Executive Summary, Background, Analysis, Key Findings, Recommendations, and Next Steps. Use clear, concise language suitable for stakeholders.",
		},
	}

	for _, t := range templates {
		db.Exec(
			"INSERT OR IGNORE INTO writing_templates (id, name, description, prompt) VALUES (?, ?, ?, ?)",
			t.id, t.name, t.desc, t.prompt,
		)
	}
}
